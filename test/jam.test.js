import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

// Crux 16.0 removed .j (test/rhythm-removed.test.js). tools/migrate-rhythm.js
// still runs it, to compare an old program with its rewrite: these tests hold
// that reading in place.
globalThis.golden._cruxInternals.setLegacyRhythm(true);

const golden = globalThis.golden;
const run = src => golden.crux_interp(src);
const pips = src => String(run(src).sections.at(-1));
const kinds = src => run(src).warnings.map(w => w.kind);

test('.j sets timeScales from the right side, and keeps the steps', () => {
  assert.equal(pips('[0...3] .j [|, | /2]'), '[0, 1 | /2, 2, 3 | /2]');
  assert.equal(pips('[0 | 2, 1 | 3] .j [|]'), '[0, 1]');
  assert.equal(pips('[0, 1, 2] .j [| 2]'), '[0 | 2, 1 | 2, 2 | 2]');
  // The steps on the right are not read: the rhythm of any mot can be used.
  assert.equal(pips('[0, 2, 4, 5, 7] .j [3 | 2, 1 | /2, 0 | /2]'), '[0 | 2, 2 | /2, 4 | /2, 5 | 2, 7 | /2]');
  assert.equal(pips('F = [5 | 2, 9 | /2]\n[0, 1, 2] .j F'), '[0 | 2, 1 | /2, 2 | 2]');
  assert.deepEqual(kinds('[0 -> 3] .j [|, | /2]'), []); // -> is the old spelling of ...; no warning (15.2)
  assert.deepEqual(kinds('[0...3] .j [|, | /2]'), []);
});

test('.j: a rest on the right sets the timeScale only; the sign is ignored', () => {
  assert.equal(pips('[0, 1] .j [r | 2, | /2]'), '[0 | 2, 1 | /2]');
  assert.equal(pips('[0, 1] .j [| -2]'), '[0 | 2, 1 | 2]');
});

test('.j keeps rests, diads and the key of the left pips', () => {
  assert.equal(pips('[0 & 4, r, 2] .j [| 2]'), '[0 & 4 | 2, r | 2, 2 | 2]');
  const keyed = run('([0, 1] k [V]) .j [| 2]').sections[0].values;
  assert.ok(keyed.every(p => p.key));
  assert.equal(pips('[0 | 2, 1] .j []'), '[0 | 2, 1]');
});

test('.j on one pip of an @ entry', () => {
  assert.equal(pips('[0...5] @ [@-1 .j | 4]'), '[0, 1, 2, 3, 4, 5 | 4]');
});

test('j, d and .d are parse errors that name .j', () => {
  assert.throws(() => run('[0, 1] j [| 2]'), /"j" has no fan form since Crux 12\.0\. To set timeScales write "A \.j R"/);
  assert.throws(() => run('[0, 1] @ [@1 j 5]'), /"j" has no fan form/);
  assert.throws(() => run('[0, 1] .d [| 2]'), /"\.d" was the Crux 11\.1 name of jam\. Write "\.j"/);
  assert.throws(() => run('[0, 1] d [| 2]'), /"X d \[\.\.\]" was the Crux 11\.1 name of jam/);
});

test('d is a name (an operator letter again since 12.2); jam and other names that start with j or d stay names', () => {
  assert.equal(pips('d = [7]\n[0], d'), '[0, 7]');
  assert.deepEqual(kinds('d = [7]\n[0], d'), []);
  assert.equal(pips('jam = [| 2]\n[0, 1] .j jam'), '[0 | 2, 1 | 2]');
  assert.equal(pips('dd = [1]\n[0, 1] . dd'), '[1, 2]');
});

test('|| still runs, with no warning (15.2)', () => {
  const r = run('[0, 1] || 2');
  assert.equal(String(r.sections[0]), '[0 | 2, 1 | 2]');
  assert.deepEqual(r.warnings, []);
  assert.equal(pips('[0 | 2, 1, 2] * [| 2]'), pips('[0 | 2, 1, 2] || 2'));
});
