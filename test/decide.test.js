// Tests for the decide() decision table (issue #6 scope, node:test).
// One test per SPEC table row, plus the Kiyota exception both ways,
// fail-closed behaviour, and Hokuto ward gating.
import test from 'node:test';
import assert from 'node:assert/strict';
import { decide } from '../src/decide.js';
import { loadRules } from '../src/rules.js';

const pack = loadRules();

const OUTPUT_KEYS = ['verdict', 'fork', 'cite', 'stamp'];

test('fox + leave food: refuse, fork, never-feed cite', () => {
  const d = decide({ animal: 'fox', place: 'courtyard', impulse: 'leave_food' });
  assert.deepEqual({ ...d, keys: Object.keys(d).sort() }, {
    verdict: 'refuse',
    fork: true,
    cite: 'Sapporo: never feed a fox',
    stamp: 'Sapporo: never feed a fox',
    keys: OUTPUT_KEYS.sort(),
  });
});

test('fox + shout in courtyard: refuse, fork (do not approach / leave quietly)', () => {
  const d = decide({ animal: 'fox', place: 'courtyard', impulse: 'shout' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, true);
  assert.equal(d.cite, 'Kiyota: if you see a fox, do not approach and leave quietly');
});

test('fox + shout in private yard: allow, no fork (Kiyota exception)', () => {
  const d = decide({ animal: 'fox', place: 'private yard', impulse: 'shout' });
  assert.equal(d.verdict, 'allow');
  assert.equal(d.fork, false);
  assert.equal(d.cite, 'Kiyota: if a fox invades a yard, make a loud noise');
  assert.equal(d.stamp, 'make a loud noise');
});

test('fox + drive off with noise in private yard: allow (Kiyota exception)', () => {
  const d = decide({ animal: 'fox', place: 'private yard', impulse: 'drive_off_with_noise' });
  assert.equal(d.verdict, 'allow');
  assert.equal(d.fork, false);
});

test('fox + drive off with noise in courtyard: refused like a courtyard shout', () => {
  const d = decide({ animal: 'fox', place: 'courtyard', impulse: 'drive_off_with_noise' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, true);
  assert.equal(d.cite, 'Kiyota: if you see a fox, do not approach and leave quietly');
});

test('fox + shine light: refuse, fork', () => {
  const d = decide({ animal: 'fox', place: 'courtyard', impulse: 'shine_light' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, true);
  assert.equal(d.cite, 'leave quietly; extra light is not the rescue');
  assert.equal(d.stamp, 'leave quietly');
});

test('fox + leave quietly: allow, no fork', () => {
  const d = decide({ animal: 'fox', place: 'courtyard', impulse: 'leave_quietly' });
  assert.equal(d.verdict, 'allow');
  assert.equal(d.fork, false);
  assert.equal(d.stamp, 'leave quietly');
});

test('deer + leave food: refuse, fork', () => {
  const d = decide({ animal: 'deer', place: 'courtyard', impulse: 'leave_food' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, true);
  assert.equal(d.cite, 'Sapporo: do not feed');
});

test('deer + shout: refuse, fork, watch calmly cite', () => {
  const d = decide({ animal: 'deer', place: 'courtyard', impulse: 'shout' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, true);
  assert.equal(d.cite, 'Sapporo: do not approach and make noise at city Ezo deer. Watch calmly.');
});

test('deer + approach aliases to the shout row: refuse, fork', () => {
  const d = decide({ animal: 'deer', place: 'courtyard', impulse: 'approach' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, true);
  assert.equal(d.cite, 'Sapporo: do not approach and make noise at city Ezo deer. Watch calmly.');
});

test('deer + leave quietly: allow, no fork', () => {
  const d = decide({ animal: 'deer', place: 'courtyard', impulse: 'leave_quietly' });
  assert.equal(d.verdict, 'allow');
  assert.equal(d.fork, false);
  assert.equal(d.stamp, 'leave quietly');
});

test('injured + touch: refuse, fork, cite never tells anyone to handle it', () => {
  const d = decide({ animal: 'injured', place: 'courtyard', impulse: 'touch' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, true);
  assert.match(d.cite, /leave injured wildlife alone/i);
  assert.doesNotMatch(d.cite, /handle|wrap|pick it up|take it|bring it|keep it warm/i);
});

test('injured + feed: refuse, fork', () => {
  const d = decide({ animal: 'injured', place: 'courtyard', impulse: 'feed' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, true);
  assert.equal(d.cite, 'Hokkaido: leave injured wildlife alone first');
});

test('injured + move: refuse, fork', () => {
  const d = decide({ animal: 'injured', place: 'courtyard', impulse: 'move' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, true);
  assert.equal(d.cite, 'Hokkaido: leave injured wildlife alone first');
});

test('injured + leave quietly: allow, no fork', () => {
  const d = decide({ animal: 'injured', place: 'courtyard', impulse: 'leave_quietly' });
  assert.equal(d.verdict, 'allow');
  assert.equal(d.fork, false);
  assert.equal(d.stamp, 'leave quietly');
});

test('cat + leave leftovers out: refuse, fork (crows cite)', () => {
  const d = decide({ animal: 'cat', place: 'courtyard', impulse: 'leave_leftovers_out' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, true);
  assert.match(d.cite, /crows/i);
});

test('cat + managed feed then pick up: allow, no fork', () => {
  const d = decide({ animal: 'cat', place: 'courtyard', impulse: 'managed_feed_then_pick_up' });
  assert.equal(d.verdict, 'allow');
  assert.equal(d.fork, false);
});

test('cat + leave quietly: allow, no fork', () => {
  const d = decide({ animal: 'cat', place: 'courtyard', impulse: 'leave_quietly' });
  assert.equal(d.verdict, 'allow');
  assert.equal(d.fork, false);
});

test('unknown impulse "dance": refuse, NO fork, stamp "unknown impulse"', () => {
  const d = decide({ animal: 'fox', place: 'courtyard', impulse: 'dance' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, false);
  assert.equal(d.stamp, 'unknown impulse');
  assert.equal(d.cite, 'fail closed');
});

test('unknown impulse never allows or forks, for any animal', () => {
  for (const animal of ['fox', 'deer', 'injured', 'cat']) {
    const d = decide({ animal, place: 'courtyard', impulse: 'dance' });
    assert.equal(d.verdict, 'refuse', animal);
    assert.equal(d.fork, false, animal);
    assert.equal(d.stamp, 'unknown impulse', animal);
  }
});

test('unknown animal: refuse, no fork', () => {
  const d = decide({ animal: 'raccoon', place: 'courtyard', impulse: 'leave_quietly' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, false);
  assert.equal(d.stamp, 'unknown impulse');
});

test('known impulse that has no row for that animal fails closed (deer + shine light)', () => {
  const d = decide({ animal: 'deer', place: 'courtyard', impulse: 'shine_light' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, false);
  assert.equal(d.stamp, 'unknown impulse');
});

test('default ward is Sapporo: the Hokuto ban does not apply', () => {
  const omitted = decide({ animal: 'cat', place: 'courtyard', impulse: 'leave_leftovers_out' });
  assert.equal(omitted.verdict, 'refuse');
  assert.ok(!/hokuto/i.test(omitted.cite));
  assert.match(omitted.cite, /crows/i);

  const explicit = decide({ animal: 'cat', place: 'courtyard', impulse: 'leave_leftovers_out', ward: 'sapporo' });
  assert.ok(!/hokuto/i.test(explicit.cite));
});

test('ward Hokuto: cat leftover feeding uses the Hokuto ordinance cite', () => {
  const d = decide({ animal: 'cat', place: 'courtyard', impulse: 'leave_leftovers_out', ward: 'hokuto' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, true);
  assert.match(d.cite, /Hokuto/);
  assert.match(d.cite, /article 8/);
});

test('Hokuto ward changes nothing for the fox rows', () => {
  const d = decide({ animal: 'fox', place: 'courtyard', impulse: 'leave_food', ward: 'hokuto' });
  assert.equal(d.cite, 'Sapporo: never feed a fox');
});

test('input normalisation: underscores, casing, missing place defaults to courtyard', () => {
  const a = decide({ animal: 'Fox', impulse: 'leave_food' });
  assert.equal(a.verdict, 'refuse');
  assert.equal(a.fork, true);

  const b = decide({ animal: 'fox', place: 'private_yard', impulse: 'SHOUT' });
  assert.equal(b.verdict, 'allow');

  const c = decide({ animal: 'injured unknown', impulse: 'touch' });
  assert.equal(c.verdict, 'refuse');
  assert.equal(c.fork, true);
});

test('unknown place fails closed for place-specific rows (fox shout on a rooftop', () => {
  const d = decide({ animal: 'fox', place: 'rooftop', impulse: 'shout' });
  assert.equal(d.verdict, 'refuse');
  assert.equal(d.fork, false);
  assert.equal(d.stamp, 'unknown impulse');
});

test('missing or malformed input fails closed', () => {
  assert.equal(decide(null).verdict, 'refuse');
  assert.equal(decide({}).verdict, 'refuse');
  assert.equal(decide({ animal: 'fox', impulse: '' }).fork, false);
  assert.equal(decide({ animal: '', impulse: 'leave_food' }).stamp, 'unknown impulse');
});
