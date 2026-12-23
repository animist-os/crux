// Rhythm mots, step 4 of docs/plans/rhythmic-mots.md: the two halves of a bon
// (.pips and .acts), unpack, R . S, and @ on a bon. The examples of the plan
// are here with its results.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const { parse } = golden;
const { setKeepActs } = golden._cruxInternals;

// The last voice as written, with the acts of a rhythm kept.
function value(src) {
  const was = setKeepActs(true);
  try {
    return parse(src).interp().sections.at(-1).toString();
  } finally {
    setKeepActs(was);
  }
}
const fails = (src, re) => assert.throws(() => parse(src).interp(), re);

const T = 'T = [4, 2] . <x, o, o, x | 8>\n';
const RETIME = 'retime = _.pips . (_.acts . $)\n';

test('reading the halves', () => {
  assert.equal(value(T + 'T.pips'), '[4, 2]');
  assert.equal(value(T + 'T.acts'), '<x, o, o, x | 8>');
  assert.equal(value(T + 'T.pips . T.acts'), '[4, 4, 4, 2 | 8]');
  // Change one attack, or change its source.
  assert.equal(value(T + 'T @ [@0 7]'), '[7, 4, 4, 2 | 8]');
  assert.equal(value(T + '(T.pips @ [@0 7]) . T.acts'), '[7, 7, 7, 2 | 8]');
});

test('two bons can sound the same and develop differently', () => {
  const A = 'A = [4, 2] . <x, o, o, x | 8>\nB = [4, 4, 4, 2] . <x, x, x, x | 8>\n';
  assert.equal(value(A + 'A'), value(A + 'B'));
  assert.equal(value(A + '(A.pips . [0, 1]) . A.acts'), '[4, 4, 4, 3 | 8]');
  assert.equal(value(A + '(B.pips . [0, 1]) . B.acts'), '[4, 5, 4, 3 | 8]');
  // A unpack gives B.
  assert.equal(value(A + 'C = A unpack\nC.pips'), '[4, 4, 4, 2]');
  assert.equal(value(A + 'C = A unpack\nC.acts'), '<x, x, x, x | 8>');
});

test('the halves describe the realized acts', () => {
  assert.equal(value('U = <x, x, x, x> . [4, 2]\nU.pips'), '[4, 2, 4, 2]');
  assert.equal(value('U = <x, x, x, x> . [4, 2]\nU.acts'), '<x, x, x, x>');
  const V = 'V = ([4] . <x, r>) \\ -1\n';
  assert.equal(value(V + 'V.pips'), '[]');
  assert.equal(value(V + 'V.acts'), '<r>');
  assert.equal(parse(V + 'V.pips . V.acts').interp().duration, 1);
});

test('an o that an edit left without its pitch reads as an x', () => {
  // The first note went, so the o that repeated it is now the first attack.
  assert.equal(value(T + 'W = T \\ -1\nW.acts'), '<x, o, x | 8>');
  assert.equal(value(T + 'W = T \\ -1\nW.pips'), '[4, 2]');
  // Every note changed, so each is an attack of its own.
  assert.equal(value(T + 'W = T . [0, 1]\nW.acts'), '<x, x, x, x | 8>');
  assert.equal(value(T + 'W = T . [0, 1]\nW.pips'), '[4, 5, 4, 3]');
  // One attack changed: the o after it has a new pitch before it.
  assert.equal(value(T + 'W = T @ [@0 7]\nW.acts'), '<x, x, o, x | 8>');
  assert.equal(value(T + 'W = T @ [@0 7]\nW.pips'), '[7, 4, 2]');
  // An explicit x stays an x when two pitches are the same.
  assert.equal(value('B = [4, 4] . <x, x>\nB.acts'), '<x, x>');
  // A transposition keeps every o.
  assert.equal(value(T + 'W = T * 3\nW.acts'), '<x, o, o, x | 8>');
});

test('the halves of a pitch mot, a rhythm and an old timed mot', () => {
  assert.equal(value('P = [4, 2]\nP.pips'), '[4, 2]');
  assert.equal(value('P = [[1, 0]/, 0]\nP.acts'), '<x, x>');
  assert.equal(value('R = <x, o>\nR.acts'), '<x, o>');
  fails('R = <x, o>\nR.pips', /R\.pips: a rhythm has no pitches/);
  // [4 | 3, 2] is a short spelling of [4, 2] . <x | 3, x>.
  assert.equal(value('L = [4, 2] . <x | 3, r, x>\nL.pips'), '[4, 2]');
  assert.equal(value('L = [4, 2] . <x | 3, r, x>\nL.acts'), '<x | 3, r, x>');
});

test('the halves of a bon with an ornament', () => {
  const A = 'A = [[1, 0]/, 0] . <x | 2, o | 2, x>\n';
  assert.equal(value(A + 'A.pips'), '[1 | /2, 0 | /2, 0]');
  assert.equal(value(A + 'A.acts'), '<x | 2, o | 2, x>');
  assert.equal(value(A + 'A.pips . A.acts'), '[1, 0, 0 | 2, 0]');
  assert.equal(value('A = [[1 | 3, 0]/] . <x | 4>\nA.pips . <x | 8>'), '[1 | 6, 0 | 2]');
});

test('T.pips . T.acts is T after an edit', () => {
  const same = edit => assert.equal(value(T + `W = ${edit}\nW.pips . W.acts`), value(T + edit), edit);
  ['T', 'T \\ -1', 'T \\ 1', 'T ~ 1', 'T : 2', 'T * 3', 'T . [0, 1]', 'T @ [@0 7]', 'T @ [@1 <r>]', 'T unpack',
    '([[1, 0]/, 0] . <x | 2, o, r, x>) ~ 2', 'T, T \\ 2'].forEach(same);
});

test('unpack makes every attack independent', () => {
  assert.equal(value(T + 'F = T unpack\nF.pips'), '[4, 4, 4, 2]');
  assert.equal(value(T + 'F = T unpack\nF.acts'), '<x, x, x, x | 8>');
  assert.equal(value(T + 'F = T unpack\nF.pips . <x | 3, x>'), '[4 | 3, 4, 4 | 3, 2]');
  const A = 'A = [[1, 0]/, 0] . <x | 2, o | 2, x>\nB = A unpack\n';
  assert.equal(value(A + 'B'), '[1, 0, 0 | 2, 0]');
  assert.equal(value(A + 'B.pips'), '[1, 0, 0, 0]');
  assert.equal(value(A + 'B.acts'), '<x, x, x | 2, x>');
  assert.equal(value(T + 'T unpack unpack'), value(T + 'T unpack'));
  assert.equal(value('([4 & 7, 2] . <x, o, r, x>) unpack'), '[4 & 7, 4 & 7, r, 2]');
});

test('unpack on a pitch mot: an ornament becomes notes of their own', () => {
  const P = 'P = [[1, 0]/, 0]\nU = P unpack\n';
  assert.equal(value(P + 'U'), '[1 | /2, 0 | /2, 0]');
  assert.equal(value(P + 'U.pips'), '[1, 0, 0]');
  assert.equal(value(P + 'U.acts'), '<x | /2, x | /2, x>');
  // Three pitches now, where P had two slots.
  assert.equal(value(P + 'P . <x, o>'), '[1 | /2, 0 | /2, 0, 0, 0]');
  assert.equal(value(P + 'U.pips . <x, o>'), '[1, 1, 0, 0, 0, 0]');
  assert.equal(value('[4, 2] unpack'), '[4, 2]');
  assert.equal(value('U = [4, 2] unpack\nU.acts'), '<x, x>');
});

test('unpack: not on a rhythm, and a score can define its own', () => {
  fails('<x, o> unpack', /a rhythm alone has no pitches to unpack/);
  assert.equal(value('unpack = _ * 2\n[4, 2] unpack'), '[6, 4]');
  assert.equal(value('unpack = [9]\n[4, 2], unpack'), '[4, 2, 9]');
});

test('R . S: the durations multiply and S repeats', () => {
  assert.equal(value('<x, o, o, x> . <x | 3, x>'), '<x | 3, o, o | 3, x>');
  assert.equal(value('<x, r, o> . <x | 2, x>'), '<x | 2, r, o | 2>');
  assert.equal(value('<x, o, o, x | 8> . <x | 2>'), '<x | 2, o | 2, o | 2, x | 16>');
  assert.equal(value('R = <x, o, r>\nS = <x | /2>\nR . S'), '<x | /2, o | /2, r | /2>');
});

test('R . S: the letters combine in the order x, o, r', () => {
  assert.equal(value('<x, x, x, x> . <x, o>'), '<x, o, x, o>');
  assert.equal(value('<x, o, o, x> . <x, x, x, r>'), '<x, o, o, r>');
  assert.equal(value('<x, r, o, x> . <o>'), '<o, r, o, o>');
  // All nine pairs.
  assert.equal(value('<x, x, x, o, o, o, r, r, r> . <x, o, r>'), '<x, o, r, o, o, r, r, r, r>');
  // <x> changes nothing.
  assert.equal(value('<x | 2, o, r | /2> . <x>'), '<x | 2, o, r | /2>');
  // An empty mot has no kind, so an empty S reads as no pitches: R . [].
  fails('E = <x> \\ 1\n<x, o> . E', /no pitch for it/);
  // Chained, when the length of the last divides the length of the middle one.
  assert.equal(value('(<x, x, x, x> . <x | 2, o>) . <x | 3>'), value('<x, x, x, x> . (<x | 2, o> . <x | 3>)'));
});

test('R * S is an error', () => {
  fails('<x, o> * <x>', /"\*" with two rhythms has no meaning\. To scale a rhythm by a rhythm, write R \. S\./);
});

test('a bon changes through its halves', () => {
  const K = 'K = [4, 2] . <x, o, o, x>\nS = <x | 3, x | 2>\n';
  assert.equal(value(K + 'K.pips . S'), '[4 | 3, 2 | 2]');
  assert.equal(value(K + 'K.pips . (K.acts . S)'), '[4 | 3, 4 | 2, 4 | 3, 2 | 2]');
  assert.equal(value(RETIME + K + 'K retime S'), '[4 | 3, 4 | 2, 4 | 3, 2 | 2]');
  assert.equal(value(RETIME + '([4] . <x, o, r>) retime (<x | 2>)'), '[4 | 2, 4 | 2, r | 2]');
  // On a pitch mot too.
  assert.equal(value(RETIME + '[4, 2] retime (<x | 2>)'), '[4 | 2, 2 | 2]');
  // With o or r in S the acts need fewer pitches, so the rhythm repeats.
  assert.equal(value(RETIME + K + 'K retime (<x, r>)'), '[4, r, 4, r, 2, r, 2, r]');
  fails(K + 'K . S', /already has a rhythm/);
});

test('@ replaces the half you name', () => {
  assert.equal(value(T + 'T @ [@-1 <x | 4>]'), '[4, 4, 4, 2 | 4]');
  assert.equal(value(T + 'T @ [@-1 7]'), '[4, 4, 4, 7 | 8]');
  assert.equal(value(T + 'T @ [@-1 ([7] . <x | 4>)]'), '[4, 4, 4, 7 | 4]');
  assert.equal(value(T + 'T @ [@-1 []]'), '[4, 4, 4]');
  assert.equal(value(T + 'T @ [@-1 * |4]'), '[4, 4, 4, 2 | 32]');
});

test('@ with an act on a bon changes only that act', () => {
  // <x | 4> on an o gives the same pitch its own slot.
  assert.equal(value(T + 'W = T @ [@1 <x | 4>]\nW'), '[4, 4 | 4, 4, 2 | 8]');
  assert.equal(value(T + 'W = T @ [@1 <x | 4>]\nW.pips'), '[4, 4, 2]');
  // <o> on an x repeats the pitch before it, and its own pitch leaves .pips.
  assert.equal(value(T + 'W = T @ [@3 <o>]\nW'), '[4, 4, 4, 4]');
  assert.equal(value(T + 'W = T @ [@3 <o>]\nW.pips'), '[4]');
  // <r> on a note makes a rest; the o after it becomes an x.
  assert.equal(value(T + 'T @ [@1 <r>]'), '[4, r, 4, 2 | 8]');
  assert.equal(value(T + 'W = T @ [@0 <r>]\nW.acts'), '<r, x, o, x | 8>');
  // Several acts: one x at most.
  assert.equal(value(T + 'T @ [@0 <x, o | 2, r>]'), '[4, 4 | 2, r, 4, 4, 2 | 8]');
  fails(T + 'T @ [@0 <x, x>]', /can hold one x at most/);
  fails(T + 'T @ [@0...1 <x>]', /a rhythm replaces one act of a bon at a time/);
});

test('@ on a rest of a bon', () => {
  const Z = 'Z = [4] . <x, r | 2>\n';
  assert.equal(value(Z + 'Z @ [@-1 <x | 4>]'), '[4, r | 4]');
  assert.equal(value(Z + 'Z @ [@-1 7]'), '[4, 7 | 2]');
  assert.equal(value(Z + 'Z @ [@-1 * |2]'), '[4, r | 4]');
});

test('@ with a pitch keeps the length of the note (new in 15.6)', () => {
  assert.equal(value('[4 | 3, 2 | 8] @ [@-1 7]'), '[4 | 3, 7 | 8]');
  // To set both halves, write both.
  assert.equal(value('[4 | 3, 2 | 8] @ [@-1 ([7] . <x>)]'), '[4 | 3, 7]');
  assert.equal(value('[4 | 3, 2 | 8] @ [@-1 7 | 2]'), '[4 | 3, 7 | 2]');
  // One pitch for each target keeps the acts; any other count replaces both halves.
  assert.equal(value('[4 | 3, 2 | 8] @ [@0...1 [5, 6]]'), '[5 | 3, 6 | 8]');
  assert.equal(value('[4 | 3, 2 | 8] @ [@0 [5, 6]]'), '[5, 6, 2 | 8]');
  // A pitch mot is as before.
  assert.equal(value('[4, 2] @ [@-1 7]'), '[4, 7]');
  assert.equal(value('[4, 2] @ [@0 [5, 6]]'), '[5, 6, 2]');
});

test('errors: a rhythm has no pitches', () => {
  fails('<x, o> ...', /A rhythm has no pitches/);
  fails('<x, o> ^ -1', /A rhythm has no pitches/);
});

test('A.pips reads the property; A . pips with spaces is Cog with a name', () => {
  const src = 'pips = [1, 2]\nA = [1, 2]\n';
  assert.equal(value(src + 'A . pips'), '[2, 4]');
  assert.equal(value(src + 'A.pips'), '[1, 2]');
});

test('hold and lean on a bon', () => {
  const lib = 'hold = _ @ [@-1 * $]\nlean = _ @ [@0 * $]\n';
  assert.equal(value(lib + '([4, 2] . <x, o, o, x>) hold |8'), '[4, 4, 4, 2 | 8]');
  assert.equal(value(lib + '([4, 2] . <x, r>) hold |4'), '[4, r, 2, r | 4]');
  assert.equal(value(lib + '[4, 2] lean |3'), '[4 | 3, 2]');
});
