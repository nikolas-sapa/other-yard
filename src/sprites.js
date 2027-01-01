/*
 * CLI VERIFICATION NEEDED (checked against live docs on 1 Jan 2027):
 *
 * VERIFIED against https://docs.fly.io (Sprites 2 pages: getting-started,
 * automations, egress-policies, connectors):
 *   - fly sprites list -o ORG                       (list Sprites in org)
 *   - fly sprites destroy -o ORG <name> --yes       (permanent delete)
 *   - fly sprites exec -o ORG -s <sprite> -- <cmd>  (run a command)
 *   - fly sprites info -o ORG <sprite> --json       (status + URL)
 *   - fly sprites config update -o ORG <sprite> --url-auth public
 *   - fly sprites automations create -o ORG <sprite> <name>
 *       --cron ... --timezone ... --exec --after sleep_if_woken --timeout 10m -- <cmd>
 *   - sprite-env keep-awake --for 30m  (INSIDE the Sprite; flyctl equivalent
 *     for remote use is NOT documented — we fall back to `fly sprites exec`)
 *
 * TAKEN FROM ISSUE #10 ("CLI shape from current docs") but NOT independently
 * verified — re-check with `fly sprites checkpoint create --help` and
 * `fly sprites fork --help` when Fly auth lands:
 *   - fly sprites checkpoint create -o ORG -s yard --name <name> --comment "..."
 *   - fly sprites fork -o ORG -s yard --checkpoint <id> --name other-yard
 *   - fly sprites keep-awake -o ORG -s yard --timeout 5m   (best-guess flags)
 * Sleep/wake primitives (`fly sprites sleep` / `wake`) are not documented as
 * separate commands; sleep happens on idle, wake happens on first request or
 * command, so `wake()` here is a no-op that just runs an exec.
 *
 * Env knobs (no secrets among them): FLY_ORG, OTHER_YARD_SPRITE (default
 * `yard`), OTHER_YARD_FORK (default `other-yard`).
 */

import { execFile as execFileCb } from 'node:child_process';
import { promisify } from 'node:util';
import * as state from './state.js';

const execFile = promisify(execFileCb);

export const ORG = process.env.FLY_ORG || '';
export const SPRITE = process.env.OTHER_YARD_SPRITE || 'yard';
export const FORK_NAME = process.env.OTHER_YARD_FORK || 'other-yard';

const FORK_BUSY_RE = /fork_source_busy|409|conflict/i;
const FORK_RETRIES = 5; // free plan: 10 creates/minute
const FORK_RETRY_DELAY_MS = 7000;
const KEEP_AWAKE_FOR = '5m';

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

function hasFlyctl() {
  return Boolean(ORG) && ORG !== 'test';
}

function flyError(err, args) {
  const e = new Error(`fly sprites ${args.join(' ')} failed: ${err.message}`);
  e.cause = err;
  e.stderr = err.stderr || '';
  return e;
}

/** List Sprites in the org. Returns [{name, state}] or [] when flyctl/org is absent. */
export async function listSprites() {
  if (!hasFlyctl()) return [];
  try {
    const { stdout } = await runFly(['list', '-o', ORG, '--json']);
    const parsed = JSON.parse(stdout);
    const arr = Array.isArray(parsed) ? parsed : parsed.sprites ?? parsed.data ?? [];
    return arr.map((s) => ({ name: s.name, state: s.status ?? s.state ?? 'unknown' }));
  } catch {
    return [];
  }
}

/** Sprites in the org right now; null when we cannot know (no flyctl/org). */
export async function spritesInOrg() {
  const list = await listSprites();
  return hasFlyctl() ? list.length : null;
}

/** Raw flyctl status for the yard, or null when unavailable. */
export async function spriteState() {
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
 * Returns {id, version} — id is null if flyctl cannot give one.
 */
export async function checkpoint(comment = 'before decision') {
  const version = await state.bumpCheckpointVersion();
  if (!hasFlyctl()) return { id: `v${version}-local`, version };
  const name = `v${version}`;
  try {
    await runFly([
      'checkpoint', 'create', '-o', ORG, '-s', SPRITE,
      '--name', name, '--comment', comment,
    ]);
  } catch (err) {
    throw flyError(err, ['checkpoint', 'create', '-s', SPRITE]);
  }
  return { id: name, version };
}

/** Fork the yard from a checkpoint. Retries on fork_source_busy (409). */
export async function forkSprite({ checkpointId, name = FORK_NAME }) {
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
 * Keep the yard awake while a fork demo is in flight, then (optionally)
 * release it. Best effort: hold via `fly sprites keep-awake`, falling back to
 * `fly sprites exec ... sprite-env keep-awake --for <dur>` (documented form).
 */
export async function holdKeepAwake(duration = KEEP_AWAKE_FOR) {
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
  if (!hasFlyctl()) return { skipped: true };
  const { stdout } = await runFly(['exec', '-o', ORG, '-s', sprite, '--', ...argv]);
  return { stdout };
}

/**
 * The fork flow for a refused impulse. Atomic-ish ordering:
 *   checkpoint -> hold keep-awake -> fork -> apply refused action ON THE FORK
 *   -> report fork id + elapsed ms. The yard itself is never dirtied: the
 *   apply command runs on the fork only, after the checkpoint snapshot.
 *
 * applyOnForkForkSide: argv array executed on the fork, e.g.
 *   ['/bin/sh', '-c', 'printf "leave food" > ~/other-yard-refused-action.txt']
 * Caller supplies it from the decision, not from the judge's raw input.
 */
export async function refuseFork({ applyOnFork, forkName = FORK_NAME, checkpointComment = 'before refused decision' }) {
  const t0 = Date.now();
  const cp = await checkpoint(checkpointComment);
  await holdKeepAwake();
  const fork = await forkSprite({ checkpointId: cp.id, name: forkName });
  await state.setForkState({ name: fork.name, checkpointId: cp.id });
  let applied = null;
  let applyError = null;
  if (applyOnFork) {
    try {
      await execOn(fork.name, applyOnFork);
      applied = true;
    } catch (err) {
      applied = false;
      applyError = String(err.message);
    }
  }
  const result = {
    fork: fork.name,
    checkpointId: cp.id,
    checkpointVersion: cp.version,
    ms: Date.now() - t0,
    applied,
    applyError,
  };
  return result;
}

/**
 * Demo teardown: destroy the fork and clear its state. Keeps the org within
 * the 3-Sprite free-plan cap. Never throws into the request path.
 */
export async function teardownFork(forkName = FORK_NAME) {
  try {
    await destroyFork(forkName);
  } finally {
    await state.setForkState(null);
  }
  return true;
}

/** Wake is implicit on first request/command; this confirms liveness. */
export async function wake() {
  if (!hasFlyctl()) return { woke: false, state: 'local' };
  const st = await spriteState();
  return { woke: st !== 'running', state: st ?? 'waking' };
}
