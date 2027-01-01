import { randomUUID } from 'node:crypto';
import * as state from './state.js';
import * as sprites from './sprites.js';

const configuredTtl = Number(process.env.OTHER_YARD_PROOF_TTL_MS);
const TTL = Number.isFinite(configuredTtl) && configuredTtl > 0 ? configuredTtl : 45_000;
const RETRY_MS = 5000;
let tail = Promise.resolve();
let cleanupTimer;

function serial(run) {
  const result = tail.then(run);
  tail = result.catch(() => {});
  return result;
}

function managed(fork) {
  return fork?.name === sprites.FORK_NAME && fork.name !== sprites.SPRITE;
}

function expiry(fork) {
  return Date.parse(fork.expiresAt) || (Date.parse(fork.createdAt) || 0) + TTL;
}

function schedule(fork, delay) {
  clearTimeout(cleanupTimer);
  if (!managed(fork)) return;
  cleanupTimer = setTimeout(() => {
    void serial(async () => {
      const current = await state.readForkState();
      if (!managed(current) || current.leaseId !== fork.leaseId || current.createdAt !== fork.createdAt) return;
      if (expiry(current) > Date.now()) {
        schedule(current);
        return;
      }
      try {
        await sprites.teardownFork(current.name);
      } catch {
        schedule(current, RETRY_MS);
      }
    });
  }, delay ?? Math.max(0, expiry(fork) - Date.now()));
  cleanupTimer.unref();
}

export function resumeProofCleanup() {
  return serial(async () => schedule(await state.readForkState()));
}

export function recordDecision(choice, decision, log) {
  return serial(async () => {
    const active = decision.fork ? await state.readForkState() : null;
    const busy = managed(active);
    let checkpoint = null;
    let checkpointError = null;
    if (!busy) {
      try {
        checkpoint = await sprites.checkpoint('before decision');
      } catch {
        checkpointError = 'Checkpoint could not be confirmed.';
      }
    }

    const nightLogLine = await state.appendNightLog(log);
    let fork = null;
    let forkError = null;
    let leaseId = null;
    if (decision.fork) {
      if (busy) forkError = 'busy';
      else if (!checkpoint) forkError = 'checkpoint';
      else {
        const lease = randomUUID();
        try {
          fork = await sprites.refuseFork({
            checkpoint, choice, receiptId: randomUUID(), leaseId: lease, ttlMs: TTL,
          });
          if (fork.applied || fork.simulated) leaseId = lease;
          else forkError = 'receipt';
        } catch {
          forkError = 'fork';
        }
        schedule(await state.readForkState());
      }
    }
    return { checkpointInfo: checkpoint, checkpointError, nightLogLine, fork, forkError, leaseId };
  });
}

export function closeProof(leaseId) {
  return serial(async () => {
    const fork = await state.readForkState();
    if (!managed(fork)) return { closed: true, destroyed: false };
    if (!fork.leaseId || fork.leaseId !== leaseId) return null;
    await sprites.teardownFork(fork.name);
    clearTimeout(cleanupTimer);
    return { closed: true, destroyed: !fork.simulated, simulated: !!fork.simulated };
  });
}
