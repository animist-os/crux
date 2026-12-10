import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateLength, outputOf } from '../tools/migrate-length.js';

const text = src => migrateLength(src).text;

test('migrate-length: .length becomes .count, on names and on _', () => {
  assert.equal(text('A = [0, 1]\n[0] : A.length'), 'A = [0, 1]\n[0] : A.count');
  assert.equal(text('[0, 1, 2]\n_ p [0 -> _.length - 1]'), '[0, 1, 2]\n_ p [0 -> _.count - 1]');
  assert.equal(text('A = [0, 1]\n[0] : A . length'), 'A = [0, 1]\n[0] : A . count');
  assert.equal(text('A = [0, 1]\n[A.length * 2, {A.length, A.length}]; [0] : (A.length + 1)'),
    'A = [0, 1]\n[A.count * 2, {A.count, A.count}]; [0] : (A.count + 1)');
});

test('migrate-length: the edits give the line before and after', () => {
  const r = migrateLength('A = [0, 1]\n[0] : A.length, [A.length]');
  assert.equal(r.edits.length, 2);
  assert.deepEqual(r.edits.map(e => e.line), [2, 2]);
  assert.equal(r.edits[0].before, '[0] : A.length, [A.length]');
  assert.equal(r.edits[1].after, '[0] : A.count, [A.count]');
  assert.equal(r.failed, false);
});

test('migrate-length: comments, other names and text that is not a property stay', () => {
  for (const src of [
    'A = [0, 1]  // A.length is 2\nA',
    'lengthy = [1]\nx = [0, 4]\nx . lengthy',
    'length2 = [1]\nlength2',
    '[0, 1]',
  ]) assert.equal(text(src), src);
});

test('migrate-length: a program that does not parse is left and reported', () => {
  const r = migrateLength('A.length [');
  assert.equal(r.failed, true);
  assert.equal(r.text, 'A.length [');
});

test('migrate-length: the notes do not change, and a second run changes nothing', () => {
  const src = 'A = [0, {3, 5}] : {1, 2}\nn = A.length\nA, [0] : n\n!\n[1, 2]\n_ : _.length';
  const once = migrateLength(src);
  assert.equal(outputOf(once.text), outputOf(src));
  assert.equal(once.edits.length, 2);
  assert.deepEqual(migrateLength(once.text).edits, []);
  assert.equal(migrateLength(once.text).text, once.text);
});
