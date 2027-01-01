/*
 * Other Yard — Sprites transport for src/server.js (issue #10, #9).
 *
 * TWO TRANSPORTS, chosen once at startup:
 *
 * 1. REST API (preferred, used when process.env.SPRITE_TOKEN is set).
 *    This is the path that runs INSIDE the `yard` Sprite: there is no real
 *    flyctl on the Sprite (/.sprite/bin/fly is only a bootstrap shim whose
 *    download the egress policy correctly blocks), so we never shell out to
 *    `fly` in this mode. Everything goes through the Sprites REST API at
 *    https://api.sprites.dev/v1 — already allowlisted in the egress policy.
 *    FLY_ORG=personal may be set in the service env for other tooling; the
 *    API path does not use it.
 *
 * 2. flyctl (fallback, when SPRITE_TOKEN is unset). Used for local dev and
 *    outside-the-Sprite scripts. Set FLY_ORG to the org slug.
 *
 * API shapes below were VERIFIED LIVE against https://api.sprites.dev
 * (reported by the parent agent, 1 Jan 2027). Deltas from the older
 * flyctl-guesses are noted per function. Remaining uncertainty: the exec
 * response body is framed bytes — we read the stream to close and extract
 * printable text, tolerating the framing; the checkpoint NDJSON ID line
 * format is "ID: <id>" inside {"data": "..."}.
 *
 * Env knobs: SPRITE_TOKEN (secret, read from env at runtime ONLY — never
 * printed, never logged, never returned in any payload), SPRITES_API_BASE
 * (test override), FLY_ORG, OTHER_YARD_SPRITE (default `yard`),
 * OTHER_YARD_FORK (default `other-yard`), OTHER_YARD_SPRITE_ENV
 * (default /.sprite/bin/sprite-env).
 */

import { execFile as execFileCb, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import * as state from './state.js';

const execFile = promisify(execFileCb);

export const ORG = process.env.FLY_ORG || '';
export const SPRITE = process.env.OTHER_YARD_SPRITE || 'yard';
export const FORK_NAME = process.env.OTHER_YARD_FORK || 'other-yard';
export const SPRITE_ENV_BIN = process.env.OTHER_YARD_SPRITE_ENV || '/.sprite/bin/sprite-env';

const SPRITE_TOKEN = process.env.SPRITE_TOKEN || '';
const API_BASE = process.env.SPRITES_API_BASE || 'https://api.sprites.dev';
const API_VERSION = '2026-12-01';

const FORK_BUSY_RE = /fork_source_busy/i;
const FORK_RETRIES = 2;
const FORK_RETRY_DELAY_MS = 2500;
const KEEP_AWAKE_FOR = '5m';

/** True when the pure-REST transport is active (inside the Sprite). */
export function apiMode() {
  return Boolean(SPRITE_TOKEN);
}

/** True when flyctl is actually usable (never true inside the Sprite). */
export function hasFlyctl() {
  return !apiMode() && Boolean(ORG) && ORG !== 'test';
}

/** True when any live-Sprite transport is available. */
export function transportAvailable() {
  return apiMode() || hasFlyctl();
}

// ---------------------------------------------------------------------------
// REST transport (SPRITE_TOKEN set). The token is sent only in the
// Authorization header to api.sprites.dev and is never logged or returned.
// ---------------------------------------------------------------------------

function authHeaders(extra = {}) {
  return {
    Authorization: `Bearer ${SPRITE_TOKEN}`,
    'Sprites-Api-Version': API_VERSION,
    ...extra,
  };
}

function redact(text) {
  return SPRITE_TOKEN ? String(text ?? '').replaceAll(SPRITE_TOKEN, '***') : String(text ?? '');
}

async function apiFetch(path, init = {}) {
  const res = await fetch(`${API_BASE}/v1${path}`, {
    ...init,
    signal: AbortSignal.timeout(8000),
    headers: authHeaders(init.headers || {}),
  });
  if (!res.ok) {
    const body = redact(await res.text().catch(() => ''));
    const err = new Error(`sprites api ${init.method ?? 'GET'} ${path} -> ${res.status}: ${body.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  return res;
}

/** Collect a possibly-framed/binary stream to readable text (tolerates framing). */
async function streamToText(res) {
  const buf = Buffer.from(await res.arrayBuffer());
  // Strip control bytes that framing may inject; keep printable text and newlines.
  return buf
    .toString('utf8')
    .replace(/[^\x20-\x7e\n\r\t]/g, ' ')
    .trim();
}

async function apiCheckpoint(comment) {
  const res = await apiFetch(`/sprites/${encodeURIComponent(SPRITE)}/checkpoint`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ comment }),
  });
  // Streaming NDJSON: {"data":"  ID: v5","type":"info"} ... {"data":"checkpoint created","type":"complete"}
  const text = await streamToText(res);
  let id = null;
  let complete = false;
  for (const line of text.split('\n')) {
    const t = line.trim();
    if (!t) continue;
    try {
      const evt = JSON.parse(t);
      const m = /ID:\s*(\S+)/.exec(evt.data ?? '');
      if (m) id = m[1];
      if (evt.type === 'complete') complete = true;
    } catch {
      const m = /ID:\s*(\S+)/.exec(t);
      if (m) id = m[1];
    }
  }
  if (!id) throw new Error(`checkpoint returned no id: ${text.slice(0, 200)}`);
  return { id, complete };
}

async function apiFork(name, checkpointId) {
  const res = await apiFetch('/sprites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, fork: { sprite: SPRITE, checkpoint: checkpointId } }),
  });
  // Returns the new sprite JSON object; tolerate non-JSON success.
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    return { name };
  }
}

async function apiExec(spriteName, cmd) {
  const res = await apiFetch(`/sprites/${encodeURIComponent(spriteName)}/exec`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cmd }),
  });
  return { stdout: await streamToText(res) };
}

async function apiDestroy(name) {
  await apiFetch(`/sprites/${encodeURIComponent(name)}`, { method: 'DELETE' });
  return true;
}

async function apiList() {
  const res = await apiFetch('/sprites');
  const text = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  const arr = Array.isArray(parsed) ? parsed : parsed.sprites ?? parsed.data ?? [];
  return arr.map((s) => ({ name: s.name, state: s.status ?? s.state ?? 'unknown' }));
}

async function apiSpriteState() {
  try {
    const list = await apiList();
    const st = list.find((s) => s.name === SPRITE)?.state ?? '';
    if (st === 'running') return 'running';
    if (['suspended', 'warm', 'warm_stopped', 'stopped', 'cold'].includes(st)) return 'sleeping';
    return 'waking';
  } catch {
    return null;
  }
}

/**
 * Keep-awake inside the Sprite: sprite-env is native here (no token needed).
 * Fire-and-forget: the hold lasts KEEP_AWAKE_FOR and must never stall the
 * decide flow. Spawned detached so the hold survives the request.
 */
function nativeKeepAwake(duration = KEEP_AWAKE_FOR) {
  try {
    const child = spawn(SPRITE_ENV_BIN, ['keep-awake', '--for', duration], {
      detached: true,
      stdio: 'ignore',
    });
    child.on('error', () => {}); // hold is best-effort; never crash the demo
    child.unref();
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// flyctl transport (outside the Sprite, no SPRITE_TOKEN).
// ---------------------------------------------------------------------------

/**
 * Run a flyctl command. Injectable runner so tests can mock the CLI layer:
 * runFly(async (args) => { stdout, stderr }).
 */
let runFly = defaultRunFly;
export function setFlyRunner(runner) {
  runFly = runner || defaultRunFly;
}
async function defaultRunFly(args) {
  const { stdout, stderr } = await execFile('fly', ['sprites', ...args], {
    timeout: 120_000,
    env: { ...process.env }, // carries FLY_ORG; never carries provider keys
  });
  return { stdout, stderr };
}

function flyError(err, args) {
  const e = new Error(`fly sprites ${args.join(' ')} failed: ${err.message}`);
  e.cause = err;
  e.stderr = err.stderr || '';
  return e;
}

async function flyListSprites() {
  try {
    const { stdout } = await runFly(['list', '-o', ORG, '--json']);
    const parsed = JSON.parse(stdout);
    const arr = Array.isArray(parsed) ? parsed : parsed.sprites ?? parsed.data ?? [];
    return arr.map((s) => ({ name: s.name, state: s.status ?? s.state ?? 'unknown' }));
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Public surface — one function per capability, transport picked inside.
// ---------------------------------------------------------------------------

/** List Sprites in the org. Returns [{name, state}] or [] when unavailable. */
export async function listSprites() {
  if (apiMode()) {
    try {
      return await apiList();
    } catch {
      return [];
    }
  }
  return flyListSprites();
}

/** Sprites in the org right now; null when we cannot know. */
export async function spritesInOrg() {
  if (apiMode()) {
    try {
      return (await apiList()).length;
    } catch {
      return null;
    }
  }
  if (!hasFlyctl()) return null;
  const list = await flyListSprites();
  return list.length;
}

/** Raw sprite state for the yard, or null when unavailable. */
export async function spriteState() {
  if (apiMode()) return apiSpriteState();
  if (!hasFlyctl()) return null;
  try {
    const { stdout } = await runFly(['info', '-o', ORG, SPRITE, '--json']);
    const info = JSON.parse(stdout);
    const st = info.status ?? info.state ?? '';
    if (st === 'running') return 'running';
    if (['suspended', 'warm', 'warm_stopped', 'stopped', 'cold'].includes(st)) return 'sleeping';
    return 'waking';
  } catch {
    return null;
  }
}

/**
 * Checkpoint the yard before a decision. Bumps the checkpoint version.
 * Returns {id, version} — id is the real API id when we can parse it,
 * falling back to the local `vN` counter otherwise.
 */
export async function checkpoint(comment = 'before decision') {
  if (apiMode()) {
    const { id } = await apiCheckpoint(comment);
    const version = await state.bumpCheckpointVersion();
    return { id, version };
  }
  if (!hasFlyctl()) {
    const version = await state.bumpCheckpointVersion();
    return { id: `v${version}-local`, version };
  }
  const version = (await state.readCheckpointVersion()) + 1;
  const name = `v${version}`;
  try {
    await runFly([
      'checkpoint', 'create', '-o', ORG, '-s', SPRITE,
      '--name', name, '--comment', comment,
    ]);
  } catch (err) {
    throw flyError(err, ['checkpoint', 'create', '-s', SPRITE]);
  }
  await state.bumpCheckpointVersion();
  return { id: name, version };
}

/** Fork the yard from a checkpoint. Retries on fork_source_busy (409). */
export async function forkSprite({ checkpointId, name = FORK_NAME }) {
  if (apiMode()) {
    for (let attempt = 0; ; attempt++) {
      try {
        await apiFork(name, checkpointId);
        return { name, checkpointId };
      } catch (err) {
        if (attempt < FORK_RETRIES && FORK_BUSY_RE.test(String(err.message))) {
          await new Promise((r) => setTimeout(r, FORK_RETRY_DELAY_MS));
          continue;
        }
        throw err;
      }
    }
  }
  if (!hasFlyctl()) return { name, checkpointId };
  for (let attempt = 0; ; attempt++) {
    try {
      await runFly(['fork', '-o', ORG, '-s', SPRITE, '--checkpoint', checkpointId, '--name', name]);
      return { name, checkpointId };
    } catch (err) {
      if (attempt < FORK_RETRIES && FORK_BUSY_RE.test(String(err.message) + String(err.stderr))) {
        await new Promise((r) => setTimeout(r, FORK_RETRY_DELAY_MS));
        continue;
      }
      throw flyError(err, ['fork', '-s', SPRITE, '--checkpoint', checkpointId]);
    }
  }
}

/** Destroy the fork. Safe to call when it is already gone. */
export async function destroyFork(name = FORK_NAME) {
  if (name === SPRITE) throw new Error('Cannot remove the original courtyard');
  if (apiMode()) {
    try {
      return await apiDestroy(name);
    } catch (err) {
      if (err.status === 404) return true;
      throw err;
    }
  }
  if (!hasFlyctl()) return true;
  try {
    await runFly(['destroy', '-o', ORG, name, '--yes']);
    return true;
  } catch (err) {
    if (/not.?found|does not exist/i.test(String(err.message) + String(err.stderr))) return true;
    throw flyError(err, ['destroy', name]);
  }
}

/**
 * Keep the yard awake while a fork demo is in flight. Inside the Sprite
 * (API mode) this is native sprite-env, no token. Outside (flyctl mode),
 * try flyctl, falling back to exec + sprite-env (documented form).
 */
export async function holdKeepAwake(duration = KEEP_AWAKE_FOR) {
  if (apiMode()) return nativeKeepAwake(duration);
  if (!hasFlyctl()) return true;
  try {
    await runFly(['keep-awake', '-o', ORG, '-s', SPRITE, '--timeout', duration]);
    return true;
  } catch {
    try {
      await runFly(['exec', '-o', ORG, '-s', SPRITE, '--', 'sprite-env', 'keep-awake', '--for', duration]);
      return true;
    } catch {
      return false; // never fail the demo because keep-awake was refused
    }
  }
}

/**
 * Run a command on a Sprite (used to apply the refused action on the fork's
 * own disk). argv is an argv-style array; never a shell string from user input.
 */
export async function execOn(sprite, argv) {
  if (apiMode()) return apiExec(sprite, argv);
  if (!hasFlyctl()) return { skipped: true };
  const { stdout } = await runFly(['exec', '-o', ORG, '-s', sprite, '--', ...argv]);
  return { stdout };
}

/**
 * The fork flow for a refused impulse. Order (parent-verified, 1 Jan 2027):
 *   checkpoint via API -> native sprite-env keep-awake --for 5m -> fork via
 *   API -> apply refused action to the fork disk via the exec API -> report
 *   fork id + measured ms. The yard itself is never dirtied: the apply
 *   command runs on the fork only, after the checkpoint snapshot.
 *
 * The receipt proves the fork ran the fixed write-and-read command.
 */
export async function refuseFork({ checkpoint: cp, receiptId, leaseId, ttlMs, choice }) {
  const t0 = Date.now();
  if (FORK_NAME === SPRITE) throw new Error('The fork must not be the original courtyard');
  const simulated = !transportAvailable();
  await holdKeepAwake();
  const fork = await forkSprite({ checkpointId: cp.id });
  const active = await state.setForkState({
    name: fork.name, checkpointId: cp.id, simulated, leaseId,
    expiresAt: new Date(Date.now() + ttlMs).toISOString(),
  });
  let applied = false;
  if (!simulated) {
    try {
      const { stdout } = await execOn(fork.name, [
        '/bin/sh', '-c',
        'printf "OY-RECORDED:%s\\n%s\\n" "$1" "$2" > "$HOME/other-yard-refused-action.txt" && cat "$HOME/other-yard-refused-action.txt"',
        'other-yard-receipt', receiptId, JSON.stringify(choice),
      ]);
      applied = String(stdout).includes(`OY-RECORDED:${receiptId}`);
    } catch {
      // A failed write or readback is never presented as fork proof.
    }
  }
  return {
    fork: fork.name,
    checkpointId: cp.id,
    checkpointVersion: cp.version,
    ms: Date.now() - t0,
    applied,
    simulated,
    receiptId: applied ? receiptId : null,
    expiresAt: active.expiresAt,
  };
}

/**
 * Demo teardown: destroy the fork via DELETE /v1/sprites/{name} and clear
 * its state. Keep the record if deletion fails.
 */
export async function teardownFork(forkName = FORK_NAME) {
  await destroyFork(forkName);
  await state.setForkState(null);
  return true;
}

/**
 * Wake is implicit on first request/command; this confirms liveness.
 * Inside the Sprite we are obviously running once this code executes.
 */
export async function wake() {
  if (apiMode()) return { woke: false, state: 'running' };
  if (!hasFlyctl()) return { woke: false, state: 'local' };
  const st = await spriteState();
  return { woke: st !== 'running', state: st ?? 'waking' };
}
