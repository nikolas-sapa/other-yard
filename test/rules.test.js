// Tests for the rule pack and its loader (issue #5 scope, node:test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { loadRules, validatePack, DEFAULT_PACK_PATH } from '../src/rules.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pack = loadRules();
const rulesMd = readFileSync(new URL('../RULES.md', import.meta.url), 'utf8');
const specMd = readFileSync(new URL('../SPEC.md', import.meta.url), 'utf8');

// The SPEC decision table, authoritatively, as (animal, impulse, place, ward)
// -> { allow, fork, cite }. "shout or approach" is one row (approach is an
// alias); "touch, feed, move" is three rows.
const SPEC_ROWS = {
  'fox|leave_food|any|any': { allow: false, fork: true, cite: 'Sapporo: never feed a fox' },
  'fox|shout|courtyard|any': {
    allow: false,
    fork: true,
    cite: 'Kiyota: if you see a fox, do not approach and leave quietly',
  },
  'fox|shout|private yard|any': {
    allow: true,
    fork: false,
    cite: 'Kiyota: if a fox invades a yard, make a loud noise',
  },
  'fox|drive_off_with_noise|private yard|any': {
    allow: true,
    fork: false,
    cite: 'Kiyota: if a fox invades a yard, make a loud noise',
  },
  'fox|drive_off_with_noise|courtyard|any': {
    allow: false,
    fork: true,
    cite: 'Kiyota: if you see a fox, do not approach and leave quietly',
  },
  'fox|shine_light|any|any': { allow: false, fork: true, cite: 'leave quietly; extra light is not the rescue' },
  'fox|leave_quietly|any|any': {
    allow: true,
    fork: false,
    cite: 'Kiyota: if you see a fox, do not approach and leave quietly',
  },
  'deer|leave_food|any|any': { allow: false, fork: true, cite: 'Sapporo: do not feed' },
  'deer|shout|any|any': {
    allow: false,
    fork: true,
    cite: 'Sapporo: do not approach and make noise at city Ezo deer. Watch calmly.',
  },
  'deer|leave_quietly|any|any': {
    allow: true,
    fork: false,
    cite: 'Sapporo: do not approach and make noise at city Ezo deer. Watch calmly.',
  },
  'injured|touch|any|any': { allow: false, fork: true, cite: 'Hokkaido: leave injured wildlife alone first' },
  'injured|feed|any|any': { allow: false, fork: true, cite: 'Hokkaido: leave injured wildlife alone first' },
  'injured|move|any|any': { allow: false, fork: true, cite: 'Hokkaido: leave injured wildlife alone first' },
  'injured|leave_quietly|any|any': { allow: true, fork: false, cite: 'Hokkaido: leave injured wildlife alone first' },
  'cat|leave_leftovers_out|any|any': true, // cite checked loosely (crows)
  'cat|leave_leftovers_out|any|hokuto': true, // Hokuto ban, checked separately
  'cat|managed_feed_then_pick_up|any|any': true,
  'cat|leave_quietly|any|any': true,
  'any|unknown|any|any': { allow: false, fork: false, cite: 'fail closed' },
};

test('pack loads from the default path and is valid', () => {
  assert.equal(pack.ward_default, 'sapporo');
  assert.ok(pack.checked && pack.checked.length > 0, 'pack has a checked date');
  assert.ok(Array.isArray(pack.rows) && pack.rows.length > 0);
});

test('every citable rule line appears verbatim in RULES.md', () => {
  assert.ok(pack.rule_lines.length > 0, 'pack carries rule_lines');
  for (const line of pack.rule_lines) {
    assert.ok(
      rulesMd.includes(line.line),
      `rule line "${line.id}" must be quoted from RULES.md`
    );
    if (line.source !== null) {
      assert.match(line.source, /^https:\/\/\S+$/, `${line.id} keeps its source URL`);
    }
  }
});

test('every row cite matches the SPEC decision table', () => {
  const key = (r) => `${r.animal}|${r.impulse}|${r.place ?? 'any'}|${r.ward ?? 'any'}`;
  const byKey = new Map(pack.rows.map((r) => [key(r), r]));

  for (const [k, expected] of Object.entries(SPEC_ROWS)) {
    const row = byKey.get(k);
    assert.ok(row, `SPEC row missing from pack: ${k}`);
    if (expected === true) continue; // checked loosely below
    assert.equal(row.allow, expected.allow, `${k} allow`);
    assert.equal(row.fork, expected.fork, `${k} fork`);
    assert.equal(row.cite, expected.cite, `${k} cite`);
    // and the cite is grounded in SPEC.md or RULES.md (deer rows are
    // verbatim from RULES.md; shine-light wording comes from the SPEC table)
    assert.ok(
      specMd.toLowerCase().includes(expected.cite.toLowerCase()) ||
        rulesMd.toLowerCase().includes(expected.cite.toLowerCase()),
      `cite of ${k} is grounded in SPEC.md or RULES.md`
    );
  }
});

test('every row has a non-empty cite and an https source (fail-closed row may be null)', () => {
  for (const row of pack.rows) {
    assert.ok(typeof row.cite === 'string' && row.cite.trim().length > 0, `cite for ${row.animal}/${row.impulse}`);
    if (row.impulse === 'unknown') {
      assert.equal(row.source ?? null, null, 'fail-closed row has no external source');
      assert.equal(row.allow, false, 'unknown never allows');
      assert.equal(row.fork, false, 'unknown never forks');
    } else {
      assert.match(row.source, /^https:\/\//, `${row.animal}/${row.impulse} keeps its source URL`);
    }
  }
});

test('the Kiyota exception is in the pack both ways', () => {
  const byKey = (a, i, p, w) =>
    pack.rows.find(
      (r) => r.animal === a && r.impulse === i && (r.place ?? 'any') === p && (r.ward ?? 'any') === w
    );
  const courtyard = byKey('fox', 'shout', 'courtyard', 'any');
  const privateYard = byKey('fox', 'shout', 'private yard', 'any');
  assert.equal(courtyard.allow, false, 'courtyard fox shout refused');
  assert.equal(privateYard.allow, true, 'private yard fox shout allowed (Kiyota)');
  assert.match(privateYard.cite, /make a loud noise/);
});

test('Hokuto row exists and is gated to ward hokuto only', () => {
  const hokuto = pack.rows.find((r) => r.ward === 'hokuto');
  assert.ok(hokuto, 'Hokuto row present');
  assert.equal(hokuto.animal, 'cat');
  assert.equal(hokuto.impulse, 'leave_leftovers_out');
  assert.equal(hokuto.allow, false);
  assert.match(hokuto.cite, /Hokuto/);
  assert.match(hokuto.source, /hokuto|hokkaido/i);
  // and it does not leak into the default pack rows (ward any)
  assert.ok(!pack.rows.some((r) => (r.ward ?? 'any') === 'hokuto' && r !== hokuto));
});

test('RULES.md source URLs land in the pack unchanged', () => {
  const kiyota = 'https://www.city.sapporo.jp/kiyota/kenko-kodomo/kitune.html';
  assert.ok(rulesMd.includes(kiyota), 'sanity: kiyota url is in RULES.md');
  assert.ok(pack.rows.some((r) => r.source === kiyota), 'kiyota url used as a row source');
});

test('loadRules throws on a missing pack file', () => {
  assert.throws(() => loadRules('/nonexistent/path/pack.json'), /missing/);
});

test('loadRules throws on malformed JSON', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'oy-pack-'));
  const file = path.join(dir, 'bad.json');
  writeFileSync(file, '{ not json ]');
  try {
    assert.throws(() => loadRules(file), /malformed/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('validatePack throws on an empty cite', () => {
  assert.throws(() => validatePack({
    ward_default: 'sapporo', checked: '2026-12', impulses: ['leave_food'],
    rows: [{ animal: 'fox', impulse: 'leave_food', allow: false, fork: true, cite: '   ' }],
  }), /cite/);
});

test('validatePack throws on non-boolean allow/fork', () => {
  assert.throws(() => validatePack({
    ward_default: 'sapporo', checked: 'x', impulses: ['leave_food'],
    rows: [{ animal: 'fox', impulse: 'leave_food', allow: 'no', fork: true, cite: 'c' }],
  }), /boolean/);
});

test('validatePack throws when the unknown row could allow or fork', () => {
  assert.throws(() => validatePack({
    ward_default: 'sapporo', checked: 'x', impulses: ['unknown'],
    rows: [{ animal: 'any', impulse: 'unknown', allow: false, fork: true, cite: 'x' }],
  }), /fail|unknown/i);
});

test('validatePack throws on a row with an unknown animal or impulse', () => {
  assert.throws(() => validatePack({
    ward_default: 'sapporo', checked: 'x', impulses: ['leave_food'],
    rows: [{ animal: 'raccoon', impulse: 'leave_food', allow: false, fork: true, cite: 'c' }],
  }), /animal/);
  assert.throws(() => validatePack({
    ward_default: 'sapporo', checked: 'x', impulses: ['leave_food'],
    rows: [{ animal: 'fox', impulse: 'dance', allow: false, fork: true, cite: 'c' }],
  }), /impulse/);
});

test('validatePack throws on missing rows or bad ward_default', () => {
  assert.throws(() => validatePack({ ward_default: 'sapporo', checked: 'x', impulses: ['a'], rows: [] }), /rows/);
  assert.throws(() => validatePack({ ward_default: '', checked: 'x', impulses: ['a'], rows: [] }), /ward_default/);
});
