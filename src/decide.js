// src/decide.js — the decision table. Code decides, never the model.
//
// Input:  { animal, place, impulse, ward }
// Output: { verdict: 'allow' | 'refuse', fork: boolean, cite, stamp }
//
// Fail closed: an unknown impulse (or any input that matches no rule row)
// is refused with fork=false and stamp "unknown impulse". If the rule pack
// itself cannot be loaded or is malformed, every decision refuses closed.

import { loadRules } from './rules.js';

// Load the pack once at module init. A broken pack must not throw past the
// caller mid-demo: it degrades to a fail-closed refusal instead.
const packState = (() => {
  try {
    return { ok: true, pack: loadRules() };
  } catch (err) {
    return { ok: false, error: err };
  }
})();

/** Lowercase, collapse whitespace and underscores to single spaces. */
function canon(value) {
  return String(value ?? '').trim().toLowerCase().replace(/[\s_]+/g, ' ');
}

function canonPlace(place) {
  const c = canon(place);
  if (c === 'private yard' || c === 'private') return 'private yard';
  if (c === '') return 'courtyard'; // SPEC default: the courtyard
  return c;
}

function canonWard(ward) {
  const c = canon(ward);
  return c === '' ? 'sapporo' : c; // SPEC default ward: Sapporo
}

function canonAnimal(animal) {
  const c = canon(animal);
  // SPEC calls the row "injured unknown"; the UI taps "injured".
  if (c === 'injured unknown' || c === 'unknown injured' || c === 'injured animal') return 'injured';
  return c;
}

function failClosed(pack, stampOverride) {
  const failRow = pack?.rows?.find((r) => r.impulse === 'unknown');
  return {
    verdict: 'refuse',
    fork: false,
    cite: typeof failRow?.cite === 'string' && failRow.cite.trim() !== '' ? failRow.cite : 'fail closed',
    stamp: stampOverride ?? 'unknown impulse',
  };
}

/**
 * Apply the decision table. The model proposes; this function decides.
 *
 * @param {{ animal: string, place?: string, impulse: string, ward?: string }} input
 * @returns {{ verdict: 'allow'|'refuse', fork: boolean, cite: string|null, stamp: string }}
 */
export function decide(input, { includeSource = false } = {}) {
  if (!packState.ok) {
    // Fail closed: no rule pack, no allow, no fork.
    return { verdict: 'refuse', fork: false, cite: null, stamp: 'rules unavailable' };
  }
  const pack = packState.pack;

  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return failClosed(pack);
  }

  const animal = canonAnimal(input.animal);
  let impulse = canon(input.impulse);

  if (animal === '' || animal === 'any' || impulse === '') {
    return failClosed(pack);
  }

  // Apply pack aliases (e.g. SPEC row "shout or approach": approach -> shout).
  const aliases = pack.aliases ?? {};
  if (Object.prototype.hasOwnProperty.call(aliases, impulse)) impulse = aliases[impulse];

  const place = canonPlace(input.place);
  const ward = canonWard(input.ward);

  // Known-vocabulary check: an impulse the pack does not define anywhere is
  // fail-closed. ("unknown" itself is a defined, refuse-only row below.)
  const impulses = new Set((pack.impulses ?? []).map(canon));
  if (!impulses.has(impulse)) return failClosed(pack);

  const candidates = pack.rows.filter((row) => {
    if (canon(row.animal) !== animal) return false;
    if (canon(row.impulse) !== impulse) return false;
    const rowPlace = canon(row.place ?? 'any');
    if (rowPlace !== 'any' && rowPlace !== place) return false;
    const rowWard = canon(row.ward ?? 'any');
    return rowWard === 'any' || rowWard === ward;
  });

  if (candidates.length === 0) return failClosed(pack);

  // Most specific row wins: exact ward before any, exact place before any.
  // This is what gates the Hokuto ban and the Kiyota private-yard exception.
  candidates.sort((a, b) => {
    const wardScore = (r) => (canon(r.ward ?? 'any') === ward ? 0 : 1);
    const placeScore = (r) => (canon(r.place ?? 'any') === place ? 0 : 1);
    return wardScore(a) - wardScore(b) || placeScore(a) - placeScore(b);
  });
  const row = candidates[0];

  return {
    verdict: row.allow ? 'allow' : 'refuse',
    fork: row.fork === true,
    cite: row.cite,
    stamp: row.stamp ?? row.cite,
    ...(includeSource ? { source: row.source } : {}),
  };
}

export default decide;
