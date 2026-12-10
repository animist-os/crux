import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateJam, outputOf } from '../tools/migrate-jam.js';

const text = src => migrateJam(src).text;

test('migrate-jam: .j becomes .d, and || becomes * [| k]', () => {
  assert.equal(text('[0 -> 7] .j [|, | /2]'), '[0 -> 7] .d [|, | /2]');
  assert.equal(text('A = [0, 1]\nA || 2'), 'A = [0, 1]\nA * [| 2]');
  assert.equal(text('[0, 1] || [1/2]'), '[0, 1] * [| 1/2]');
  assert.equal(text('[0, 1] || [| /4]'), '[0, 1] * [| /4]');
  assert.equal(text('[0, 1] j [| 2]'), '[0, 1] d [| 2]');
});

test('migrate-jam: an @ entry with j becomes a replacement, with the old duration', () => {
  assert.equal(text('[0 -> 5] @ [@3 * -1, @4 j 7]'), '[0 -> 5] @ [@3 * -1, @4 7]');
  assert.equal(text('[0 | 2, 1] @ [@0 j 7]'), '[0 | 2, 1] @ [@0 7 | 2]');
  assert.equal(text('[0 | /2, 1] @ [@0 j 7]'), '[0 | /2, 1] @ [@0 7 | /2]');
  assert.equal(text('[0 -> 5] @ [@1..2 j -3]'), '[0 -> 5] @ [@1..2 [-3, -3]]');
  assert.equal(text('[0 -> 5] @ [@-1 j | 4]'), '[0 -> 5] @ [@-1 d | 4]');
  assert.equal(text('[0 -> 5] @ [@1 j [4 | 3/2]]'), '[0 -> 5] @ [@1 [4 | 3/2]]');
});

test('migrate-jam: a rewrite that would change the notes is left and reported', () => {
  // Jam drops diads; .d keeps them.
  const r = migrateJam('[0 & 4, 1] .j [| 2]');
  assert.equal(r.text, '[0 & 4, 1] .j [| 2]');
  assert.equal(r.left.length, 1);
  assert.equal(r.left[0].op, '.j');
  // || on a name cannot be rewritten as text.
  const n = migrateJam('k = [2]\n[0, 1] || k');
  assert.equal(n.text, 'k = [2]\n[0, 1] || k');
  assert.match(n.left[0].reason, /not a number/);
  // Jam took the key context from the right pip; .d keeps the left one.
  const k = migrateJam('B = [0, 1] k [IV]\n[0, 1] .j B');
  assert.equal(k.text, 'B = [0, 1] k [IV]\n[0, 1] .j B');
  assert.equal(k.left.length, 1);
});

test('migrate-jam: the notes do not change, and a second run changes nothing', () => {
  const src = 'R = [|, | /2]\nA = ([0 -> 3] .j R) || 2\nA @ [@0 j 9], A @ [@1..2 j 4]';
  const once = migrateJam(src);
  assert.equal(outputOf(once.text), outputOf(src));
  assert.ok(once.edits.length >= 4);
  assert.deepEqual(migrateJam(once.text).edits, []);
});

test('migrate-jam: names, comments and text without these operators stay', () => {
  const src = 'jam = [0, 1]  // j || .j\njam, [2]';
  assert.equal(text(src), src);
});
