import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateJam, outputOf } from '../tools/migrate-jam.js';

const text = src => migrateJam(src).text;

test('migrate-jam: .j with | entries stays, j becomes .j, || becomes * [| k]', () => {
  assert.equal(text('[0 -> 7] .j [|, | /2]'), '[0 -> 7] .j [|, | /2]');
  assert.equal(text('A = [0, 1]\nA || 2'), 'A = [0, 1]\nA * [| 2]');
  assert.equal(text('[0, 1] || [1/2]'), '[0, 1] * [| 1/2]');
  assert.equal(text('[0, 1] || [| /4]'), '[0, 1] * [| /4]');
  assert.equal(text('[0, 1] j [| 2]'), '[0, 1] .j [| 2]');
});

test('migrate-jam: the 11.1 names d and .d become .j', () => {
  assert.equal(text('[0 -> 3] .d [|, | /2]'), '[0 -> 3] .j [|, | /2]');
  assert.equal(text('[0 -> 5] @ [@-1 d | 4]'), '[0 -> 5] @ [@-1 .j | 4]');
  assert.equal(text('d = [7]\n[0], d'), 'd = [7]\n[0], d');
});

test('migrate-jam: an @ entry with j becomes a replacement, with the old duration', () => {
  assert.equal(text('[0 -> 5] @ [@3 * -1, @4 j 7]'), '[0 -> 5] @ [@3 * -1, @4 7]');
  // Since 15.6 a pitch alone keeps the length of the note, so the tool no
  // longer needs to write the old duration.
  assert.equal(text('[0 | 2, 1] @ [@0 j 7]'), '[0 | 2, 1] @ [@0 7]');
  assert.equal(text('[0 | /2, 1] @ [@0 j 7]'), '[0 | /2, 1] @ [@0 7]');
  assert.equal(text('[0 -> 5] @ [@1...2 j -3]'), '[0 -> 5] @ [@1...2 [-3, -3]]');
  assert.equal(text('[0 -> 5] @ [@-1 j | 4]'), '[0 -> 5] @ [@-1 .j | 4]');
  assert.equal(text('[0 -> 5] @ [@1 j [4 | 3/2]]'), '[0 -> 5] @ [@1 [4 | 3/2]]');
});

test('migrate-jam: an old .j or j whose notes would change is left and reported', () => {
  // Old jam set steps: [0, 1] .j [7] was [7, 7]. In 12.0 it is [0, 1].
  const s = migrateJam('[0, 1] .j [7]');
  assert.equal(s.text, '[0, 1] .j [7]');
  assert.equal(s.left[0].op, '.j');
  assert.match(s.left[0].reason, /rewrite it by hand/);
  assert.equal(s.changed, true);
  // Old jam dropped diads; the 12.0 .j keeps them.
  assert.equal(migrateJam('[0 & 4, 1] .j [| 2]').left.length, 1);
  // Old jam took the key context from the right pip.
  assert.equal(migrateJam('B = [0, 1] k [IV]\n[0, 1] .j B').left.length, 1);
  // A fan with two pips on the right made two copies.
  const f = migrateJam('[0, 1] j [| 2, | 3]');
  assert.equal(f.left[0].op, 'j');
  // || on a name cannot be rewritten as text.
  const n = migrateJam('k = [2]\n[0, 1] || k');
  assert.equal(n.text, 'k = [2]\n[0, 1] || k');
  assert.match(n.left[0].reason, /not a number/);
});

test('migrate-jam: the notes do not change (old text as 11.1, new text as 12.0)', () => {
  const src = 'R = [|, | /2]\nA = ([0 -> 3] .j R) || 2\nA @ [@0 j 9], A @ [@1...2 j 4], A @ [@-1 j | 3]';
  const once = migrateJam(src);
  assert.equal(once.changed, false);
  assert.equal(outputOf(once.text), outputOf(src, true));
  assert.deepEqual(once.left, []);
  assert.ok(once.edits.length >= 2);
});

test('migrate-jam: names, comments and text without these operators stay', () => {
  const src = 'jam = [0, 1]  // j || .j .d\njam, [2]';
  assert.equal(text(src), src);
});
