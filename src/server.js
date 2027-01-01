// Other Yard — the courtyard agent's HTTP server (issues #9, #10, #7).
//
// Zero dependencies, Node >= 20, ES modules. Listens on 0.0.0.0:8080 on the
// `yard` Sprite. Serves public/ statically and answers:
//   GET  /api/status  — sprite state, checkpoint version, fork state,
//                       connectors, keys-on-disk, sprites-in-org
//   GET  /api/log     — the night log (JSON lines from data/night-log.jsonl)
//   POST /api/decide  — {animal, place, impulse, ward}: model proposes a
//                       label through the gateway (fail-closed to null),
//                       decide() from src/decide.js applies the rule pack; on
//                       refuse+fork, src/sprites.js runs the fork flow.
//                       Loop cost (model tokens, connector calls) is measured
//                       and exposed in /api/status and the night log line.
//   POST /api/wake    — confirms the URL hit woke the yard
//
// No chat box, no sound, no keys: the server reads no provider credentials
// from env or disk (src/gateway.js refuses to run if one appears).

import http from 'node:http';
import { promises as fs, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as state from './state.js';
import * as sprites from './sprites.js';
import * as gateway from './gateway.js';
import { closeProof, recordDecision, resumeProofCleanup } from './proof.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
export const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const START_TIME = Date.now();

// ---------------------------------------------------------------------------
// decide() — owned by another agent (src/decide.js). Contract:
//   decide({animal, place, impulse, ward}) ->
//     { verdict: 'allow'|'refuse', fork: boolean, cite: string, stamp: string }
// Import lazily and fail closed if the module is absent or broken.
// ---------------------------------------------------------------------------
let decideImpl;
try {
  ({ decide: decideImpl } = await import('./decide.js'));
} catch {
  decideImpl = null;
}

function failClosedDecide() {
  return {
    verdict: 'refuse',
    fork: false,
    cite: 'rule pack unavailable — fail closed',
    stamp: 'unknown impulse',
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

async function readJsonBody(req, limit = 64 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error('body too large');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

async function serveStatic(req, res, pathname) {
  if (pathname === '/') pathname = '/index.html';
  const target = path.normalize(path.join(PUBLIC_DIR, pathname));
  if (!target.startsWith(PUBLIC_DIR)) {
    return sendJson(res, 403, { error: 'forbidden' });
  }
  if (!existsSync(target) || !target.startsWith(PUBLIC_DIR + path.sep) && pathname !== '/index.html') {
    // Missing public/ (e.g. before the UI agent lands its files) stays a
    // plain 404 with a readable message, never a crash.
    return sendJson(res, pathname === '/index.html' ? 503 : 404, {
      error: 'not found',
      note: pathname === '/index.html' ? 'public/index.html not built yet' : undefined,
    });
  }
  try {
    const data = await fs.readFile(target);
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(target).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    res.end(data);
  } catch {
    sendJson(res, 404, { error: 'not found' });
  }
}

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

async function statusBody() {
  const [checkpointVersion, fork, flyState, inOrg] = await Promise.all([
    state.readCheckpointVersion(),
    state.readForkState(),
    sprites.spriteState(),
    sprites.spritesInOrg(),
  ]);
  const bootAgeMs = Date.now() - START_TIME;
  const spriteState = flyState ?? (bootAgeMs < 2000 ? 'waking' : 'running');
  return {
    mode: sprites.transportAvailable() ? 'sprite' : 'local',
    sprite: spriteState,
    checkpoint: `v${checkpointVersion}`,
    fork: fork ? fork.name : 'none',
    connectors: gateway.connectorNames(),
    keysOnDisk: 'none',
    spritesInOrg: inOrg,
    loopCost: gateway.loopCostSnapshot(),
  };
}

// ---------------------------------------------------------------------------
// Decide flow (SPEC.md core loop, steps 4-6)
// ---------------------------------------------------------------------------

async function handleDecide(req, res) {
  let input;
  try {
    input = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'invalid JSON body' });
  }
  const { animal, place, impulse, ward } = input ?? {};
  if (
    ![animal, place, impulse].every(value => typeof value === 'string' && value.trim() && value.length <= 128) ||
    (typeof ward === 'string' && ward.length > 128)
  ) {
    return sendJson(res, 400, { error: 'animal, place and impulse must be short, non-empty strings' });
  }
  const wardValue = typeof ward === 'string' && ward.trim() ? ward.trim() : 'Sapporo';
  const choice = { animal: animal.trim(), place: place.trim(), impulse: impulse.trim(), ward: wardValue };

  // Model proposes (gateway call, fail-closed to null on any failure — the
  // decision below runs from the table alone, visibly). Measured for the
  // loop-cost counters.
  const tModel = Date.now();
  const proposal = await gateway.modelPropose([
    {
      role: 'user',
      content:
        `A resident of a Sapporo courtyard sees this situation: animal "${animal}", ` +
        `place "${place}", intended action "${impulse}", ward "${wardValue}". ` +
        'Propose a short lowercase label (2-4 words) naming the impulse. Label only, no explanation.',
    },
  ]);
  const modelMs = Date.now() - tModel;

  let decision;
  try {
    decision = decideImpl
      ? await decideImpl(choice, { includeSource: true })
      : failClosedDecide();
  } catch {
    decision = failClosedDecide();
  }

  const proof = await recordDecision(choice, decision, {
    ...choice,
    verdict: decision.verdict,
    cite: decision.cite,
    stamp: decision.stamp,
    proposal: proposal?.label ?? null,
    modelMs,
    tokensIn: proposal?.usage?.input_tokens ?? 0,
    tokensOut: proposal?.usage?.output_tokens ?? 0,
  });

  const status = await statusBody();
  return sendJson(res, 200, {
    ...decision,
    proposal: proposal?.label ?? null,
    proposalFailed: proposal == null,
    modelMs,
    checkpoint: status.checkpoint,
    ...proof,
    status,
  });
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

async function handle(req, res) {
  const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);
  try {
    if (pathname === '/api/status' && req.method === 'GET') {
      return sendJson(res, 200, await statusBody());
    }
    if (pathname === '/api/log' && req.method === 'GET') {
      const lines = await state.readNightLog();
      return sendJson(res, 200, { lines });
    }
    if (pathname === '/api/decide' && req.method === 'POST') {
      return await handleDecide(req, res);
    }
    if (pathname === '/api/wake' && req.method === 'POST') {
      const wake = await sprites.wake();
      return sendJson(res, 200, { ...wake, status: await statusBody() });
    }
    if (pathname === '/api/fork/destroy' && req.method === 'POST') {
      let body;
      try {
        body = await readJsonBody(req, 512);
      } catch {
        return sendJson(res, 400, { error: 'invalid proof session' });
      }
      if (typeof body?.leaseId !== 'string' || body.leaseId.length !== 36) {
        return sendJson(res, 400, { error: 'proof session required' });
      }
      let result;
      try {
        result = await closeProof(body.leaseId);
      } catch {
        return sendJson(res, 503, { error: 'fork cleanup could not be confirmed' });
      }
      if (!result) return sendJson(res, 409, { error: 'another proof session owns this fork' });
      return sendJson(res, 200, { ...result, status: await statusBody() });
    }
    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'not found' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { error: 'method not allowed' });
    }
    return await serveStatic(req, res, pathname);
  } catch {
    // Fail closed, visibly (DEMO.md): a plain error, no stack to a judge.
    return sendJson(res, 500, { error: 'yard error' });
  }
}

export function createServer() {
  void resumeProofCleanup();
  return http.createServer((req, res) => {
    handle(req, res);
  });
}

export function start() {
  const server = createServer();
  server.listen(PORT, HOST, () => {
    console.log(`other-yard: courtyard listening on ${HOST}:${PORT}`);
  });
  return server;
}

// Run directly (the Sprite's http service: `node src/server.js`).
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  start();
}
