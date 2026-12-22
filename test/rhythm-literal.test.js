// Rhythm mots, step 2 of docs/plans/rhythmic-mots.md: the literal, groups,
// scales, comma, repeat, counts, and how the literal sits beside elisions and
// calls. Joining a rhythm with pitches comes in step 3.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const { parse } = golden;
const { setKeepActs, motKind } = golden._cruxInternals;

// The last voice as written, with its acts kept.
function acts(src) {
  const was = setKeepActs(true);
  try {
    return parse(src).interp().sections.at(-1).toString();
  } finally {
    setKeepActs(was);
  }
}
// The last voice as a host gets it.
const plays = src => parse(src).interp().sections.at(-1).toString();
const fails = (src, re) => assert.throws(() => parse(src).interp(), re);

test('literal: acts and durations', () => {
  assert.equal(acts('<x, o, o, x>'), '<x, o, o, x>');
  assert.equal(acts('<x,o,o,x|8>'), '<x, o, o, x | 8>');
  assert.equal(acts('<x , o,r | 2>'), '<x, o, r | 2>');
  assert.equal(acts('<x | 3, x | /2, x | 3/2, x | 1.5>'), '<x | 3, x | /2, x | 1.5, x | 1.5>');
  assert.equal(acts('<r>'), '[r]');
});

test('literal: a scale can be a name or the right hole', () => {
  assert.equal(acts('n = 8\n<x, o | n>'), '<x, o | 8>');
  assert.equal(acts('long = _ @ [@-1 <x | $>]\n<x, o> long 4'), '<x, x | 4>');
});

test('literal: a group expands in place, and with / takes one unit', () => {
  assert.equal(acts('<<x, o>, x, x | 4, x>'), '<x, o, x, x | 4, x>');
  assert.equal(acts('<<x, x>/, x>'), '<x | /2, x | /2, x>');
  assert.equal(acts('<<x, x>/ | 3, x>'), '<x | 1.5, x | 1.5, x>');
  assert.equal(acts('<<x, <x, x>/>/, r>'), '<x | /2, x | /4, x | /4, r>');
});

test('literal: a name can supply the group', () => {
  assert.equal(acts('pair = <x, o>\n<pair, x>'), '<x, o, x>');
  assert.equal(acts('pair = <x, o>\n<pair/, x>'), '<x | /2, o | /2, x>');
  // The slash divides the group in proportion to its durations.
  assert.equal(acts('pair = <x | 3, o>\n<pair/, x | /2>'), '<x | 0.75, o | /4, x | /2>');
  assert.equal(acts('pair = <x, o>\n<pair | 2>'), '<x | 2, o | 2>');
});

test('literal: x, o and r are acts inside a rhythm, also when the score names them', () => {
  assert.equal(acts('x = -2\no = [5]\n<x, o>'), '<x, o>');
  assert.equal(plays('x = -2\n[0, x]'), '[0, -2]');
});

test('literal: errors', () => {
  fails('<x | 0>', /above zero/);
  fails('<x | /0>', /divided by zero/);
  fails('<>', /Line 1, col 2/);
  fails('<x-->', /Line 1, col 3/);
  fails('<xoox>', /"xoox" in a rhythm is not a name that the score defines\. To write acts, put commas between them: <x, o, o, x>\./);
  fails('<pear>', /"pear" in a rhythm is not a name that the score defines\.$/);
  fails('P = [0, 1]\n<P, x>', /"P" in a rhythm must be a rhythm/);
  fails('n = [2]\n<x | n, x | m>', /undeclared identifier: m/);
});

test('a rhythm alone is silent and takes its time', () => {
  assert.equal(plays('<x, o, o, x>'), '[r, r, r, r]');
  assert.equal(plays('<x | 2, r, o | /2>'), '[r | 2, r, r | /2]');
  assert.equal(parse('<x, o, o, x | 8>').interp().duration, 11);
  // A second voice is not changed.
  const r = parse('<x, o>\n!\n[0, 1]').interp();
  assert.deepEqual(r.sections.map(String), ['[r, r]', '[0, 1]']);
});

test('count and duration', () => {
  assert.equal(plays('R = <x, o, o, x | 8>\n[R.count, R.duration]'), '[4, 11]');
  // A group counts after it expands.
  assert.equal(plays('R = <<x, x>/, x>\n[R.count, R.duration]'), '[3, 2]');
});

test('comma and repeat', () => {
  assert.equal(acts('<x, o>, <r | 2>, <x>'), '<x, o, r | 2, x>');
  assert.equal(acts('<x, o> : 2'), '<x, o, x, o>');
  assert.equal(acts('R = <x, o>\nn = 3\nR : n'), '<x, o, x, o, x, o>');
  assert.equal(acts('<x, r>, r, <o>'), '<x, r, r, o>');
});

test('comma: rests join pitches, an attack does not', () => {
  assert.equal(plays('<r | 8>, [0, 1]'), '[r | 8, 0, 1]');
  assert.equal(plays('[0, 1], <r>, [4]'), '[0, 1, r, 4]');
  assert.equal(plays('T = [0]\nT, r, T, r:4'), '[0, r, 0, r, r, r, r]');
  fails('[0, 1], <x>', /A rhythm cannot join pitches with a comma, unless it is only rests/);
  fails('<x, r>, [0, 1]', /A rhythm cannot join pitches with a comma/);
});

test('operators that move acts or scale time work on a rhythm', () => {
  assert.equal(acts('<x, o, o, x> \\ 1'), '<x, o, o>');
  assert.equal(acts('<x, o, r> ~ 1'), '<o, r, x>');
  assert.equal(acts('<x, o, o, x> p [3, 0]'), '<x, x>');
  assert.equal(acts('<x, o, o, x> * |2'), '<x | 2, o | 2, o | 2, x | 2>');
  assert.equal(acts('slow = |2\n<x, o> * slow'), '<x | 2, o | 2>');
  assert.equal(acts('<x, o>/'), '<x | /2, o | /2>');
});

test('@ replaces acts, and scales one act', () => {
  assert.equal(acts('<x, o, o, x> @ [@2 <x>]'), '<x, o, x, x>');
  assert.equal(acts('<x, o, o, x> @ [@-1 <x | 4>]'), '<x, o, o, x | 4>');
  assert.equal(acts('<x, o, o, x> @ [@1...2 <r>]'), '<x, r, x>');
  assert.equal(acts('<x, o, o, x> @ [@0 <x, o>, @-1 <r | 2>]'), '<x, o, o, o, r | 2>');
  assert.equal(acts('<x, r> @ [@-1 * |4]'), '<x, r | 4>');
});

test('hold and lean of rhythm.crux scale one act of a rhythm', () => {
  const lib = 'hold = _ @ [@-1 * $]\nlean = _ @ [@0 * $]\n';
  assert.equal(acts(lib + '<x, o, o> hold |4'), '<x, o, o | 4>');
  assert.equal(acts(lib + '<x, r> hold |4'), '<x, r | 4>');
  assert.equal(acts(lib + '<x, o> lean |3'), '<x | 3, o>');
  // The Beethoven rhythms of the plan.
  const knock = lib + 'knock = <x, o, o, x>\nmoving = knock @ [@2 <x>]\n';
  assert.equal(acts(knock + 'knock hold |8'), '<x, o, o, x | 8>');
  assert.equal(acts(knock + '(moving hold |4), <x>'), '<x, o, x, x | 4, x>');
});

test('what is not built yet says so, and ^ is an error for good', () => {
  fails('[4, 2] . <x, o>', /"\." with a rhythm is not built yet/);
  fails('<x, o> . [4, 2]', /"\." with a rhythm is not built yet/);
  fails('<x, o> . <x | 2>', /"\." with a rhythm is not built yet/);
  fails('R = <x, o>\n[4, 2] . R', /"\." with a rhythm is not built yet/);
  fails('<x, o> * [4]', /"\*" with a rhythm is not built yet/);
  fails('<x, o> * [0 | 2]', /"\*" with a rhythm is not built yet/);
  fails('[4] * <x, o>', /"\*" with a rhythm is not built yet/);
  fails('<x, o> ^ -1', /A rhythm has no pitches/);
});

test('between two operands angle brackets are still an elision', () => {
  assert.equal(plays('A = [0, 1]\nB = [1, 2]\nA <> B'), '[0, 1, 2]');
  assert.equal(plays('A = [0, 1]\nB = [1, 2]\nA <1> B'), '[0, 1, 2]');
  assert.equal(plays('A = [0, 1]\nB = [1, 2]\nA <?> B'), '[0, 1, 2]');
  // <x> names the phrase x, not a rhythm.
  assert.equal(plays('A = [0, 1]\nx = [1]\nB = [1, 2]\nA <x> B'), '[0, 1, 2]');
  fails('A = [0, 1]\nB = [1, 2]\nA <x, o> B', /an elision takes a count or a name/);
});

test('after a user operator a rhythm stands in parentheses', () => {
  // A call tail does not read "<": A up <x> B stays an elision.
  assert.equal(plays('up = _ * $\nx = [3]\nA = [0, 1]\nB = [3, 5]\nA up 2 <x> B'), '[2, 3, 5]');
  assert.equal(acts('twice = _, $\n<x> twice (<o>)'), '<x, o>');
});

test('motKind', () => {
  const v = src => parse(src).interp().sections.at(-1).values;
  const was = setKeepActs(true);
  try {
    assert.equal(motKind(v('<x, r>')), 'rhythm');
    assert.equal(motKind(v('<r, o>')), 'rhythm');
    assert.equal(motKind(v('[0, r]')), 'pitch');
    assert.equal(motKind(v('<r, r | 2>')), '');
    assert.equal(motKind(v('[]')), '');
  } finally {
    setKeepActs(was);
  }
});
