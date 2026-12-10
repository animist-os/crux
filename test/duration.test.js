import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const golden = globalThis.golden;
const run = src => golden.crux_interp(src);
const pips = src => String(run(src).sections.at(-1));
const kinds = src => run(src).warnings.map(w => w.kind);

test('.d sets durations from the timeScales on the right, and keeps the steps', () => {
  assert.equal(pips('[0 -> 3] .d [|, | /2]'), '[0, 1 | /2, 2, 3 | /2]');
  assert.equal(pips('[0 | 2, 1 | 3] .d [|]'), '[0, 1]');
  // The steps on the right are not read: the rhythm of any mot can be used.
  assert.equal(pips('[0, 2, 4, 5, 7] .d [3 | 2, 1 | /2, 0 | /2]'), '[0 | 2, 2 | /2, 4 | /2, 5 | 2, 7 | /2]');
  assert.equal(pips('F = [5 | 2, 9 | /2]\n[0, 1, 2] .d F'), '[0 | 2, 1 | /2, 2 | 2]');
});

test('.d: a rest on the right sets the duration only; the sign is ignored', () => {
  assert.equal(pips('[0, 1] .d [r | 2, | /2]'), '[0 | 2, 1 | /2]');
  assert.equal(pips('[0, 1] .d [| -2]'), '[0 | 2, 1 | 2]');
  assert.equal(pips('[0, 1, 2] .d [| -1]'), '[0, 1, 2]');
});

test('.d keeps rests, diads and the key of the left pips', () => {
  assert.equal(pips('[0 & 4, r, 2] .d [| 2]'), '[0 & 4 | 2, r | 2, 2 | 2]');
  const keyed = run('([0, 1] k [V]) .d [| 2]').sections[0].values;
  assert.ok(keyed.every(p => p.key));
});

test('.d with an empty right side leaves the mot as it is', () => {
  assert.equal(pips('[0 | 2, 1] .d []'), '[0 | 2, 1]');
});

test('d with one pip on the right sets every duration, with no warning', () => {
  assert.equal(pips('[0, 1, 2] d [| 2]'), '[0 | 2, 1 | 2, 2 | 2]');
  assert.deepEqual(kinds('[0, 1, 2] d [| 2]'), []);
  assert.equal(pips('[0 -> 5] @ [@-1 d | 4]'), '[0, 1, 2, 3, 4, 5 | 4]');
  assert.deepEqual(kinds('[0 -> 5] @ [@-1 d | 4]'), []);
});

test('d with more pips on the right runs as .d and warns once', () => {
  const r = run('R = [|, | /2]\nA = [0 -> 3] d R\nA, A');
  assert.equal(String(r.sections[0]), '[0, 1 | /2, 2, 3 | /2, 0, 1 | /2, 2, 3 | /2]');
  const ws = r.warnings.filter(w => w.kind === 'fan-duration');
  assert.equal(ws.length, 1);
  assert.equal(ws[0].line, 2);
  assert.equal(ws[0].column, 14);
  assert.match(ws[0].message, /\.d/);
});

test('d and .d are lexical: names that start with d stay names', () => {
  assert.equal(pips('dur = [| 2]\n[0, 1] .d dur'), '[0 | 2, 1 | 2]');
  assert.equal(pips('d2 = [7]\n[0], d2'), '[0, 7]');
  assert.equal(pips('dd = [1]\n[0, 1] . dd'), '[1, 2]');
});

test('j, .j and || still run, with a warning that gives the new form', () => {
  const cases = [
    ['[0, 1] .j [|, | /2]', '[0, 1 | /2]', '.j', /\.d \[\|, \| \/2\]/],
    ['[0, 1] j [| 2]', '[0 | 2, 1 | 2]', 'j', /A d R/],
    ['[0, 1] @ [@1 j 5]', '[0, 5]', 'j', /@ \[@i value\]/],
    ['[0, 1] || 2', '[0 | 2, 1 | 2]', '||', /\* \[\| k\]/],
  ];
  for (const [src, out, op, re] of cases) {
    const r = run(src);
    assert.equal(String(r.sections[0]), out, src);
    assert.equal(r.warnings.length, 1, src);
    assert.equal(r.warnings[0].kind, 'deprecated-operator');
    assert.equal(r.warnings[0].name, op);
    assert.match(r.warnings[0].message, re);
    assert.deepEqual(golden.CruxWarnings(src).map(w => w.name), [op]);
  }
});

test('the new forms give the notes of the old ones', () => {
  const same = (a, b) => assert.equal(pips(a), pips(b), `${a} vs ${b}`);
  same('[0 -> 7] .d [|, | /2]', '[0 -> 7] .j [|, | /2]');
  same('[0 | 2, 1, 2] * [| 2]', '[0 | 2, 1, 2] || 2');
  same('[0 | 2, 1, 2] * [| /2]', '[0 | 2, 1, 2] || [| /2]');
  same('[0 -> 5] @ [@-1 d | 4]', '[0 -> 5] @ [@-1 j | 4]');
  same('[0 -> 5] @ [@2 7]', '[0 -> 5] @ [@2 j 7]');
  same('[0 | 2, 1] @ [@0 7 | 2]', '[0 | 2, 1] @ [@0 j 7]');
});
