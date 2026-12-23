// A diad has one duration: on the first step or after the last.
//
// Run from the crux root:  node --test test/diad-duration.test.js

import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const golden = globalThis.golden;
const run = src => golden.crux_interp(src);
const pips = src => String(run(src).sections.at(-1));

test('a duration after the last step of a diad is the duration of the diad', () => {
  assert.equal(pips('[12 & 15 & 19 | 4]'), '[12 & 15 & 19 | 4]');
  assert.equal(pips('[12 & 15 | /2, 3]'), '[12 & 15 | /2, 3]');
  assert.equal(pips('([0 & 4, 2] . <x | 2, r | 2, x | 2>)'), '[0 & 4 | 2, r | 2, 2 | 2]');
});

test('a duration on the first step still works, and wins when both are written', () => {
  assert.equal(pips('[12 | 4 & 15 & 19]'), '[12 & 15 & 19 | 4]');
  assert.equal(pips('[12 | 2 & 15 | 4]'), '[12 & 15 | 2]');
});

test('a diad prints as text that gives the same diad', () => {
  for (const src of ['[12 & 15 & 19 | 4]', '[0 & 7 | /3, 2 & 4]', '[1 & 3 | 3/2]']) {
    const once = pips(src);
    assert.equal(pips(once), once);
  }
  const p = run('[12 & 15 & 19 | 4]').sections.at(-1).values[0];
  assert.deepEqual([p.step, p.diad, p.timeScale], [12, [15, 19], 4]);
});

test('|| keeps the diad (deprecated operator, 11.1)', () => {
  assert.equal(pips('[12 & 15 & 19] || [4]'), '[12 & 15 & 19 | 4]');
  assert.equal(pips('[12 & 15 & 19] || 4'), '[12 & 15 & 19 | 4]');
  assert.equal(pips('[0, 1 & 3] || [| /2]'), '[0 | /2, 1 & 3 | /2]');
  const keyed = run('([0 & 2, 1] k [V]) || 2').sections[0].values;
  assert.ok(keyed.every(v => v.key));
  assert.deepEqual(keyed[0].diad, [2]);
});
