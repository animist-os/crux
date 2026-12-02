import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { migrateAtEntries } from '../tools/migrate-at-entries.js';

const rw = text => migrateAtEntries(text).text;
const run = src => golden.parse(src).interp().sections.map(s => s.toString()).join(' ! ');

test('migrate @: the rows of the conversion table', () => {
  assert.equal(rw('X @ [@3 -3]'), 'X @ [@3 * -3]');
  assert.equal(rw('X @ [@3 5 | 2]'), 'X @ [@3 * [5 | 2]]');
  assert.equal(rw('X @ [@3 r]'), 'X @ [@3 * [r]]');
  assert.equal(rw('X @ [@3 | 2]'), 'X @ [@3 j | 2]');
  assert.equal(rw('X @ [@3 |]'), 'X @ [@3 j |]');
  assert.equal(rw('X @ [@3 5 |]'), 'X @ [@3 * 0]');
  assert.equal(rw('X @ [@5 [4, 3]/]'), 'X @ [@5 * [4, 3]/]');
  assert.equal(rw('X @ [@5 [4, 3]]'), 'X @ [@5 * [4, 3]]');
  assert.equal(rw('X @ [@5 [[4, 3]]]'), 'X @ [@5 * [[4, 3]]]');
});

test('migrate @: values that need brackets', () => {
  assert.equal(rw('X @ [@1 {1, 2}, @2 2->4, @3 0 & 4, @4 A, @5 1/2, @6 P - 1, @7 (P), @8 r | 2]'),
    'X @ [@1 * [{1, 2}], @2 * [2->4], @3 * [0 & 4], @4 * [A], @5 * [1/2], @6 * [P - 1], @7 * [(P)], @8 * [r | 2]]');
  assert.equal(rw('X @ [@1 .5, @2 +2, @3 -0.5]'), 'X @ [@1 * .5, @2 * +2, @3 * -0.5]');
});

test('migrate @: the rewritten text gives the 3.x pips', () => {
  const L = '[0 | 2, 1 | /2, 2, 3 | 3, r | 2, 5]';
  const cases = [
    [`${L} @ [@1 -3]`, '[0 | 2, -2 | /2, 2, 3 | 3, r | 2, 5]'],
    [`${L} @ [@1 5 | 2]`, '[0 | 2, 6, 2, 3 | 3, r | 2, 5]'],
    [`${L} @ [@0 r]`, '[r | 2, 1 | /2, 2, 3 | 3, r | 2, 5]'],
    [`${L} @ [@3 | 2]`, '[0 | 2, 1 | /2, 2, 3 | 2, r | 2, 5]'],
    [`${L} @ [@3 |]`, '[0 | 2, 1 | /2, 2, 3, r | 2, 5]'],
    [`${L} @ [@-1 [4, 3]/, @0 2]`, '[2 | 2, 1 | /2, 2, 3 | 3, r | 2, 9 | /2, 8 | /2]'],
  ];
  for (const [old, want] of cases) assert.equal(run(rw(old)), want, old);
});

test('migrate @: comments, spacing and other text stay as they are', () => {
  const src = [
    '// Bend: X @ [@1 -3]',
    'A = [0, 1, 2]   // a motif',
    'A @ [@1  -3,  @-1 [0, 2]/]  // two edits; then [@2 4]',
    'B = A @[ @0 2 ]',
  ].join('\n');
  const want = [
    '// Bend: X @ [@1 * -3]',
    'A = [0, 1, 2]   // a motif',
    'A @ [@1 * -3,  @-1 * [0, 2]/]  // two edits; then [@2 * 4]',
    'B = A @[ @0 * 2 ]',
  ].join('\n');
  assert.equal(rw(src), want);
});

test('migrate @: text already in the 4.0 form does not change; a second run changes nothing', () => {
  const src = 'X @ [@1 * -3, @2..4 m 2, @5 * [4, 3]/, @-1 j r, @1 * 3 || 2]\nY @ [@0 * ([0] @ [@0 * 1])]';
  assert.equal(rw(src), src);
  const old = 'X @ [@1 -3, @2 r, @3 | 2, @5 [4, 3]/]';
  const once = rw(old);
  assert.equal(rw(once), once);
  assert.deepEqual(migrateAtEntries(once).edits, []);
});

test('migrate @: an @ that is not an at-index entry is left alone', () => {
  const src = 'email a@b.com, [@param x], [@3], @1 2, `[@1 2` and [@1 2\n3]; [@1 2;';
  assert.equal(rw(src), src);
});

test('migrate @: the 3.x values that read as 4.0 operators are taken as values', () => {
  assert.equal(rw('X @ [@1 r | 2, @2 r | /2]'), 'X @ [@1 * [r | 2], @2 * [r | /2]]');
});

test('migrate @: edits report the line and both forms', () => {
  const { edits } = migrateAtEntries('A = [0]\nA @ [@0 -3, @1 r]');
  assert.deepEqual(edits.map(e => [e.line, e.before, e.after]), [[2, '@0 -3', '@0 * -3'], [2, '@1 r', '@1 * [r]']]);
});

test('migrate @: JSON and JS string text keeps its quoting', () => {
  const json = JSON.stringify({ program: 'A = [0, 1]\nA @ [@1 -3]' });
  const out = rw(json);
  assert.equal(JSON.parse(out).program, 'A = [0, 1]\nA @ [@1 * -3]');
});
