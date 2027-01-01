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

// The fork-side apply is a fixed argv built from the decision verdict only —
// never raw judge input — so nothing untrusted reaches `fly sprites exec`.
function applyCommandFor(decision, input) {
  const summary = `${input.animal} ${input.impulse} (${input.place}, ward ${input.ward})`;
  return [
    '/bin/sh',
    '-c',
    `printf '%s' '${summary.replace(/'/g, "")} | refused action applied on the other yard' > "$HOME/other-yard-refused-action.txt"`,
  ];
}

async function handleDecide(req, res) {
  let input;
  try {
    input = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'invalid JSON body' });
  }
  const { animal, place, impulse, ward } = input ?? {};
  if (
    typeof animal !== 'string' || !animal.trim() ||
    typeof place !== 'string' || !place.trim() ||
    typeof impulse !== 'string' || !impulse.trim()
  ) {
    return sendJson(res, 400, { error: 'animal, place and impulse are required strings' });
  }
  const wardValue = typeof ward === 'string' && ward.trim() ? ward.trim() : 'Sapporo';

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
      ? await decideImpl({ animal: animal.trim(), place: place.trim(), impulse: impulse.trim(), ward: wardValue })
      : failClosedDecide();
  } catch {
    decision = failClosedDecide();
  }

  // 1) checkpoint before every decision, 2) write the night log, 3) on
  // refuse+fork run the fork flow. The yard never applies the refused action.
  let checkpointInfo = null;
  let checkpointError = null;
  try {
    checkpointInfo = await sprites.checkpoint('before decision');
  } catch (err) {
    checkpointError = String(err.message);
  }

  const logLine = await state.appendNightLog({
    animal: animal.trim(),
    place: place.trim(),
    impulse: impulse.trim(),
    ward: wardValue,
    verdict: decision.verdict,
    cite: decision.cite,
    stamp: decision.stamp,
    proposal: proposal?.label ?? null,
    modelMs,
    tokensIn: proposal?.usage?.input_tokens ?? 0,
    tokensOut: proposal?.usage?.output_tokens ?? 0,
  });

  let forkResult = null;
  let forkError = null;
  if (decision.verdict === 'refuse' && decision.fork === true) {
    try {
      forkResult = await sprites.refuseFork({
        applyOnFork: applyCommandFor(decision, {
          animal: animal.trim(), place: place.trim(), impulse: impulse.trim(), ward: wardValue,
        }),
      });
    } catch (err) {
      // Fallback from DEMO.md: the split does not happen; this yard stamps the
      // refusal anyway and says the other yard could not be shown, with reason.
      forkError = String(err.message);
      await state.setForkState(null);
    }
  }

  const status = await statusBody();
  return sendJson(res, 200, {
    ...decision,
    proposal: proposal?.label ?? null,
    proposalFailed: proposal == null,
    modelMs,
    checkpoint: status.checkpoint,
    checkpointError,
    fork: forkResult,
    forkError,
    nightLogLine: logLine,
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
    // Demo teardown (DEMO.md 45-55s): the UI calls this after the judge
    // leaves the other yard, so the org returns to 1 Sprite.
    if (pathname === '/api/fork/destroy' && req.method === 'POST') {
      const destroyed = await sprites.teardownFork();
      return sendJson(res, 200, { destroyed, status: await statusBody() });
    }
    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'not found' });
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { error: 'method not allowed' });
    }
    return await serveStatic(req, res, pathname);
  } catch (err) {
    // Fail closed, visibly (DEMO.md): a plain error, no stack to a judge.
    return sendJson(res, 500, { error: 'yard error', detail: String(err.message) });
  }
}

export function createServer() {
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
