import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { migrateMirror } from '../tools/migrate-mirror.js';

const rw = text => migrateMirror(text).text;
const steps = src => golden.crux_interp(src).sections.map(s => s.values.map(p => p.step));

test('migrate m: the rows of the conversion table', () => {
  assert.equal(rw('X m [0]'), 'X ^ [-1]');
  assert.equal(rw('X m 0'), 'X ^ -1');
  assert.equal(rw('X m [3/2]'), 'X ^ [-1] * [3]');
  assert.equal(rw('X m [1/3]'), 'X ^ [-1] * [2/3]');
  assert.equal(rw('X m [0.25]'), 'X ^ [-1] * [1/2]');
  assert.equal(rw('X m -2'), 'X ^ -1 * -4');
  assert.equal(rw('X m [0, 1 | 2]'), 'X ^ [-1] * [0, 2 | 2]');
  assert.equal(rw('X m [0 | 2]'), 'X ^ [-1] * [0 | 2]');
  assert.equal(rw('X m Y'), 'X ^ [-1] * (Y ^ [2])');
  assert.equal(rw('X m (Y \\ 1)'), 'X ^ [-1] * ((Y \\ 1) ^ [2])');
  assert.equal(rw('X .m [1, 2]'), 'X ^ [-1] . [2, 4]');
  assert.equal(rw('X .m [0]'), 'X ^ [-1]');
  assert.equal(rw('X .m Y'), 'X ^ [-1] . (Y ^ [2])');
  // A fan with two zeros made two copies; a cog of zeros adds nothing.
  assert.equal(rw('X m [0, 0]'), 'X ^ [-1] * [0, 0]');
  assert.equal(rw('X .m [0, 0]'), 'X ^ [-1]');
});

test('migrate m: inside @ entries, nested, and with no spaces', () => {
  assert.equal(rw('[0 -> 5] @ [@1...2 m 0, @4 m [1/2]]'), '[0 -> 5] @ [@1...2 ^ -1, @4 ^ [-1] * [1]]');
  assert.equal(rw('(A m [0]) * [3] m [1]'), '(A ^ [-1]) * [3] ^ [-1] * [2]');
  assert.equal(rw('A m ([0] m [1])'), 'A ^ [-1] * (([0] ^ [-1] * [2]) ^ [2])');
  assert.equal(rw('[0, 1]m[2]'), '[0, 1] ^ [-1] * [4]');
});

test('migrate m: names, comments and other text do not change', () => {
  const src = 'Mm = [0, 1]\nmot = Mm // Mm m [0] stays\nmot';
  assert.equal(rw(src), src);
  assert.deepEqual(migrateMirror(src).edits, []);
});

test('migrate m: a second run changes nothing', () => {
  const once = rw('A = [0, 2]\nA m [0], A m [3/2], A .m [1]');
  assert.equal(rw(once), once);
});

test('migrate m: a program that does not parse is left alone', () => {
  const r = migrateMirror('A m [0');
  assert.equal(r.failed, true);
  assert.equal(r.text, 'A m [0');
});

test('migrate m: the new text gives the mirrored pips', () => {
  const M1 = 'M1 = [-1, 0, 1, 0, -1]\n';
  assert.deepEqual(steps(M1 + rw('M1 m [3/2], [0]')), [[4, 3, 2, 3, 4, 0]]);
  assert.deepEqual(steps(M1 + rw('M1 m [0, 1]')), [[1, 0, -1, 0, 1, 3, 2, 1, 2, 3]]);
  assert.deepEqual(steps(M1 + rw('M1 .m [1, 2]')), [[3, 4, 1, 4, 3]]);
  assert.deepEqual(steps(rw('[0 -> 5] @ [@1...2 m 0]')), [[0, -1, -2, 3, 4, 5]]);
});

test('migrate m: the edit report names the line', () => {
  const { edits } = migrateMirror('A = [0]\nA m [0]');
  assert.equal(edits.length, 1);
  assert.equal(edits[0].line, 2);
  assert.equal(edits[0].before, 'A m [0]');
  assert.equal(edits[0].after, 'A ^ [-1]');
});
