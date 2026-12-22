// Groundwork for rhythm mots (step 1 of docs/plans/rhythmic-mots.md). Nothing
// here changes what a program plays.
// - Ornament marks: `/` marks the notes of one ornament, and motSlots reads
//   the pitch slots of a pitch mot from the marks and the times.
// - The time-only mark (_pipeOnly) of a pip written with no step, as in `|2`,
//   stays on through names, calls, repeat, pick and products of time-only pips.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const { parse } = golden;
const { motSlots } = golden._cruxInternals;
const last = src => parse(src).interp().sections.at(-1);

// The slots of the last section, as "(1 0) (0)".
function slots(src) {
  const v = last(src).values;
  return motSlots(v).map(([a, b]) => '(' + v.slice(a, b).map(p => (p.tag === 'r' ? 'r' : p.step)).join(' ') + ')').join(' ');
}
// One letter for each pip: P with the time-only mark, - without.
const marks = src => last(src).values.map(p => (p._pipeOnly ? 'P' : '-')).join('');

test('slots: a plain pip is one slot, an ornament is one slot', () => {
  assert.equal(slots('[0, 1, 2]'), '(0) (1) (2)');
  assert.equal(slots('[[1, 0]/, 0]'), '(1 0) (0)');
  assert.equal(slots('[0, [1, 0]/, [2, 3, 4]/]'), '(0) (1 0) (2 3 4)');
  assert.equal(slots('[[1 | 2, 0]/]'), '(1 0)');
  assert.equal(slots('[]'), '');
});

test('slots: postfix / and a name make the same slots', () => {
  assert.equal(slots('[1, 0]/'), '(1 0)');
  assert.equal(slots('A = [1, 0]/\n[A, 0]'), '(1 0) (0)');
});

test('slots: each copy of an ornament is a slot of its own', () => {
  assert.equal(slots('[0...5] . [[1, 0]/, 0]'), '(1 0) (1) (3 2) (3) (5 4) (5)');
  assert.equal(slots('[1, 0]/ : 2'), '(1 0) (1 0)');
  assert.equal(slots('A = [1, 0]/\nA, A'), '(1 0) (1 0)');
  assert.equal(slots('[[1, 0]/, 0] * [0, 2]'), '(1 0) (0) (3 2) (2)');
});

test('slots: an ornament on a note of an ornament stays in the outer slot', () => {
  // The example of manual chapter 7: the mordent falls on each resolution.
  assert.equal(slots('mid = [4, 2] . [[1, 0]/]\nmid . [0, [0, -1, 0 | 2]/]'), '(5 4 3 4) (3 2 1 2)');
});

test('slots: pitch operations keep the notes of an ornament together', () => {
  assert.equal(slots('[[1, 0]/, 0] . [0, 3]'), '(1 3) (0)');
  assert.equal(slots('[[1, 0]/, 0] ^ -1 * 3'), '(2 3) (3)');
  assert.equal(slots('[[1, 0]/, [3, 2]/] ~ 2'), '(3 2) (1 0)');
});

test('slots: notes that no longer stand together are separate slots', () => {
  assert.equal(slots('[[1, 0]/, 0] p [0, 2]'), '(1) (0)');
  assert.equal(slots('[[1, 0]/, 0] z [[5, 6]/, 7]'), '(1) (5) (0) (6) (0) (7)');
  // A rotation by one note splits the first ornament and keeps the second.
  assert.equal(slots('[[1, 0]/, [3, 2]/] ~ 1'), '(0) (3 2) (1)');
  // What is left of a cut ornament is one slot.
  assert.equal(slots('[[1, 0, 2]/] \\ 1'), '(1 0)');
});

test('slots: two ornaments do not join when a note between them goes', () => {
  // Without the marks the times alone would pair 0 with 3.
  const v = last('[[1, 0]/, [3, 2]/]').values;
  const cut = [v[1], v[2], v[3]];
  assert.deepEqual(motSlots(cut), [[0, 1], [1, 3]]);
});

test('slots: with no marks the times alone decide', () => {
  assert.equal(slots('[0 | /2, 1 | /2, 2 | /2, 3 | /2]'), '(0 1) (2 3)');
  assert.equal(slots('[0 | /2, 1]'), '(0) (1)');
});

test('the ornament mark does not show in a copy, a compare or JSON', () => {
  const [a] = last('[1, 0]/').values;
  const [b] = last('[1 | /2]').values;
  assert.notEqual(a._orn, undefined);
  assert.equal(b._orn, undefined);
  assert.ok(!Object.keys(a).includes('_orn'));
  assert.ok(!('_orn' in { ...a }));
  assert.ok(!JSON.stringify(a).includes('_orn'));
  assert.deepEqual(Object.keys(a), Object.keys(b));
});

test('time-only mark: set by a pip with no step, not by a written step', () => {
  assert.equal(marks('[|2]'), 'P');
  assert.equal(marks('[|, |/2]'), 'PP');
  assert.equal(marks('[0 | 2]'), '-');
  assert.equal(marks('[0]'), '-');
});

test('time-only mark: stays through names, parentheses and calls', () => {
  assert.equal(marks('slow = |2\nslow'), 'P');
  assert.equal(marks('slow = [|2]\nfast = slow\nfast'), 'P');
  assert.equal(marks('([|2])'), 'P');
  assert.equal(marks('id = _, $\n[] id |2'), 'P');
});

test('time-only mark: stays through operations that keep a pip time-only', () => {
  assert.equal(marks('[|2] : 3'), 'PPP');
  assert.equal(marks('n = 3\n[|2] : n'), 'PPP');
  assert.equal(marks('[|2, |3] ~ 1'), 'PP');
  assert.equal(marks('[|2, |3] \\ 1'), 'P');
  assert.equal(marks('[|2], [|3]'), 'PP');
  assert.equal(marks('[|2] p [0]'), 'P');
  assert.equal(marks('[[|2, |]]'), 'PP');
  assert.equal(marks('[|2] * |3'), 'P');
  assert.equal(marks('[|2] @ [@0 * |2]'), 'P');
});

test('time-only mark: a product with a pitch is not time-only', () => {
  assert.equal(marks('[0] * [|2]'), '-');
  assert.equal(marks('[|2] * [0]'), '-');
  assert.equal(marks('[|2] . [4]'), '-');
  assert.equal(marks('pass = _ * $\n[0] pass |2'), '-');
  assert.equal(marks('[0, 1] : 2'), '----');
  assert.equal(marks('[0, 1] p [1, 0]'), '--');
});
