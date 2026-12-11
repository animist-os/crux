import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { migrateSteps } from '../tools/migrate-steps.js';
import { migrateStepsFoldLens } from '../tools/migrate-steps-fold-lens.js';

const rw = text => migrateSteps(text).text;
const run = src => golden.parse(src).interp().sections.map(s => s.toString()).join(' ! ');

test('migrate steps: -> and .-> between mots become s and .s', () => {
  assert.equal(rw('[0, 3] -> [2]'), '[0, 3] s [2]');
  assert.equal(rw('[0, 3] .-> [2]'), '[0, 3] .s [2]');
  assert.equal(rw('A = [0,3]->2'), 'A = [0,3] s 2');
  assert.equal(rw('[0].->[1]'), '[0] .s [1]');
  // The second arrow is a range pip, 2 -> -2, so it stays.
  assert.equal(rw('[0] -> 2 -> -2'), '[0] s 2 -> -2');
  assert.equal(rw('M1 = [(([1] -> [-3])/), 0 | 1/4]'), 'M1 = [(([1] s [-3])/), 0 | 1/4]');
});

test('migrate steps: ranges, curlies and comments do not change', () => {
  for (const t of ['[0 -> 3]', '[0->2->0]', '[{0 -> 2} -> 4]', '[{1 -> 6}$c0de]', 'P = 3\n[P -> P - 1]',
    '3 -> 5', '[0] // [1] -> [2]', '[0]; [1 -> 2]']) {
    assert.equal(rw(t), t, t);
  }
  assert.equal(rw('[0 -> 3] -> [1] // [1] -> [2]'), '[0 -> 3] s [1] // [1] -> [2]');
});

test('migrate steps: semicolons keep their positions', () => {
  assert.equal(rw('A = [0]; A -> 2; [1 -> 2] .-> [1]'), 'A = [0]; A s 2; [1 -> 2] .s [1]');
});

test('migrate steps: the rewritten text runs, and a second run changes nothing', () => {
  const src = 'A = [0, 1] -> [-3] * [1, 0]\nA, ([4] -> [-5]), [0, 3] .-> [2]';
  const once = rw(src);
  const notes = '[1, 2, 0, 1, -1, 0, -2, -1, 0, 1, -1, 0, -2, -1, -3, -2, 4, 3, 2, 1, 0, -1, 0, 1, 2, 3, 4, 5]';
  // The 6.0 form s was removed in 12.0: it runs only as the migration tools read it.
  golden._cruxInternals.setLegacyStepsFoldLens(true);
  try { assert.equal(run(once), notes); } finally { golden._cruxInternals.setLegacyStepsFoldLens(false); }
  assert.equal(rw(once), once);
  assert.deepEqual(migrateSteps(once).edits, []);
  // tools/migrate-steps-fold-lens.js then gives the 12.0 form, with the same notes.
  assert.equal(run(migrateStepsFoldLens(once).text), notes);
});

test('migrate steps: a program that does not parse is left alone', () => {
  const r = migrateSteps('[0 -> ');
  assert.equal(r.failed, true);
  assert.equal(r.text, '[0 -> ');
});
