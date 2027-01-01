// src/rules.js — loads and validates the rule pack.
// Fail closed: a missing or malformed rule pack throws. The caller
// (src/decide.js) treats any pack failure as a refusal, never an allow.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Default location of the rule pack, resolved from this module. */
export const DEFAULT_PACK_PATH = path.resolve(__dirname, '..', 'rules', 'pack.json');

const KNOWN_ANIMALS = new Set(['fox', 'deer', 'injured', 'cat', 'any']);
const KNOWN_PLACE_VALUES = new Set(['any', 'courtyard', 'private yard']);
const KNOWN_WARD_VALUES = new Set(['any', 'sapporo', 'hokuto']);

/**
 * Validate a parsed rule pack. Throws on anything malformed; returns the pack.
 * Every row must carry a non-empty cite. The fail-closed "unknown" row must
 * refuse without a fork — an unknown impulse can never be allowed.
 */
export function validatePack(pack) {
  if (pack === null || typeof pack !== 'object' || Array.isArray(pack)) {
    throw new TypeError('rule pack malformed: expected a JSON object');
  }

  if (typeof pack.ward_default !== 'string' || pack.ward_default.trim() === '') {
    throw new TypeError('rule pack malformed: ward_default must be a non-empty string');
  }
  if (!KNOWN_WARD_VALUES.has(pack.ward_default)) {
    throw new TypeError(`rule pack malformed: unknown ward_default "${pack.ward_default}"`);
  }
  if (typeof pack.checked !== 'string' || pack.checked.trim() === '') {
    throw new TypeError('rule pack malformed: checked date field is required');
  }

  if (!Array.isArray(pack.impulses) || pack.impulses.length === 0 ||
      !pack.impulses.every((i) => typeof i === 'string' && i.trim() !== '')) {
    throw new TypeError('rule pack malformed: impulses must be a non-empty array of strings');
  }
  const impulseSet = new Set(pack.impulses);

  if (pack.aliases !== undefined) {
    if (typeof pack.aliases !== 'object' || pack.aliases === null || Array.isArray(pack.aliases)) {
      throw new TypeError('rule pack malformed: aliases must be an object');
    }
    for (const [from, to] of Object.entries(pack.aliases)) {
      if (typeof to !== 'string' || !impulseSet.has(to)) {
        throw new TypeError(`rule pack malformed: alias "${from}" points at unknown impulse "${to}"`);
      }
    }
  }

  if (!Array.isArray(pack.rows) || pack.rows.length === 0) {
    throw new TypeError('rule pack malformed: rows must be a non-empty array');
  }

  for (const [index, row] of pack.rows.entries()) {
    const where = `row ${index} (${row?.animal ?? '?'} / ${row?.impulse ?? '?'})`;
    if (row === null || typeof row !== 'object' || Array.isArray(row)) {
      throw new TypeError(`rule pack malformed: ${where} is not an object`);
    }
    if (typeof row.animal !== 'string' || !KNOWN_ANIMALS.has(row.animal)) {
      throw new TypeError(`rule pack malformed: ${where} has unknown animal`);
    }
    if (typeof row.impulse !== 'string' || !impulseSet.has(row.impulse)) {
      throw new TypeError(`rule pack malformed: ${where} has impulse outside pack impulses`);
    }
    if (row.place !== undefined && !KNOWN_PLACE_VALUES.has(row.place)) {
      throw new TypeError(`rule pack malformed: ${where} has unknown place "${row.place}"`);
    }
    if (row.ward !== undefined && !KNOWN_WARD_VALUES.has(row.ward)) {
      throw new TypeError(`rule pack malformed: ${where} has unknown ward "${row.ward}"`);
    }
    if (typeof row.allow !== 'boolean' || typeof row.fork !== 'boolean') {
      throw new TypeError(`rule pack malformed: ${where} needs boolean allow and fork`);
    }
    if (typeof row.cite !== 'string' || row.cite.trim() === '') {
      throw new TypeError(`rule pack malformed: ${where} has an empty cite`);
    }
    if (row.source !== undefined && row.source !== null &&
        (typeof row.source !== 'string' || !/^https:\/\/\S+$/.test(row.source))) {
      throw new TypeError(`rule pack malformed: ${where} has a non-URL source`);
    }
    // Fail closed: the unknown-impulse row may never allow or fork.
    if (row.impulse === 'unknown' && (row.allow || row.fork)) {
      throw new TypeError(`rule pack malformed: ${where} is an unknown-impulse row and must refuse without fork`);
    }
  }

  return pack;
}

/**
 * Load and validate the rule pack. Throws on a missing file or malformed
 * content — callers must fail closed, never guess.
 * @param {string} [packPath] override the pack location (used by tests)
 */
export function loadRules(packPath = DEFAULT_PACK_PATH) {
  let raw;
  try {
    raw = readFileSync(packPath, 'utf8');
  } catch (err) {
    throw new Error(`rule pack missing: cannot read ${packPath}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('rule pack malformed: invalid JSON');
  }
  return validatePack(parsed);
}
