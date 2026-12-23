// Rhythm mots, step 5 of docs/plans/rhythmic-mots.md: rev (retrograde as a
// primitive postfix word) and the fan R * P. The examples of the plan are
// here with its results.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const { parse } = golden;
const { setKeepActs } = golden._cruxInternals;

function value(src) {
  const was = setKeepActs(true);
  try {
    return parse(src).interp().sections.at(-1).toString();
  } finally {
    setKeepActs(was);
  }
}
const steps = src => parse(src).interp().sections.at(-1).values.map(p => (p.tag === 'r' ? 'r' : p.step)).join(' ');
const fails = (src, re) => assert.throws(() => parse(src).interp(), re);

test('rev: melody, rhythm, or the sound backward', () => {
  assert.equal(value('[4, 2] rev . <x, o, o, x>'), '[2, 2, 2, 4]');
  assert.equal(value('[4, 2] . (<x, o, o, x> rev)'), '[4, 2, 2, 2]');
  assert.equal(value('([4, 2] . <x, o, o, x>) rev'), '[2, 4, 4, 4]');
});

test('rev of a pitch mot', () => {
  assert.equal(value('[4, 2, 7] rev'), '[7, 2, 4]');
  assert.equal(value('[] rev'), '[]');
  // An ornament turns around too.
  assert.equal(value('[[1, 0]/, 0] rev'), '[0, 0 | /2, 1 | /2]');
  assert.equal(value('([[1, 0]/, 0] rev) . <x, x | 2>'), '[0, 0, 1]');
});

test('rev of a rhythm: the first attack of each group is the x', () => {
  assert.equal(value('<x, o, o, x> rev'), '<x, x, o, o>');
  assert.equal(value('<x | 2, r, o | 3, x> rev'), '<x, x | 3, r, o | 2>');
  // A first o acts as an x, and comes back as one.
  assert.equal(value('<o, o, x> rev rev'), '<x, o, x>');
  assert.equal(value('<x, r, r> rev'), '<r, r, x>');
  assert.equal(value('<r | 2> rev'), '<r | 2>');
});

test('rev of a bon: equal pitches can belong to different groups', () => {
  assert.equal(value('A = ([4, 4] . <x, o, x>) rev\nA.acts'), '<x, x, o>');
  assert.equal(value('A = ([4, 4] . <x, o, x>) rev\nB = A rev\nB.acts'), '<x, o, x>');
  assert.equal(value('A = ([4, 2] . <x, r, o, x | 3>) rev\nA'), '[2 | 3, 4, r, 4]');
  assert.equal(value('A = ([4, 2] . <x, r, o, x | 3>) rev\nA.acts'), '<x | 3, x, r, o>');
  // A mot with durations and no acts: each note is its own attack.
  assert.equal(value('([4, 2] . <x | 3, r, x>) rev'), '[2, r, 4 | 3]');
});

test('rev: ornaments turn around inside their act', () => {
  assert.equal(value('([[1, 0]/, 0] . <x, x>) rev'), '[0, 0 | /2, 1 | /2]');
  assert.equal(value('([[1, 0]/, 0] . <x, o, x>) rev'), '[0, 0, 0 | /2, 1 | /2]');
  // The o now comes before its ornament, so each of them is an x.
  assert.equal(value('W = ([[1, 0]/, 0] . <x, o, x>) rev\nW.acts'), '<x, x, x>');
  assert.equal(value('([[2 | 3, 1, 0]/] . <x | 5>) rev'), '[0, 1, 2 | 3]');
});

test('why rev is a primitive: p picks a whole act, rev reaches inside it', () => {
  const T = 'T = [[1, 0]/] . <x | 2>\n';
  assert.equal(value(T + '[T.count]'), '[1]');
  assert.equal(value(T + 'T p [0]'), '[1, 0]');
  assert.equal(value(T + 'T rev'), '[0, 1]');
});

test('T rev rev sounds as T, and with no ornaments is T, marks and all', () => {
  const T = 'T = [4, 2] . <x, o, o, x | 8>\n';
  assert.equal(value(T + 'T rev rev'), '[4, 4, 4, 2 | 8]');
  assert.equal(value(T + 'W = T rev rev\nW.acts'), '<x, o, o, x | 8>');
  assert.equal(value(T + 'W = T rev rev\nW.pips'), '[4, 2]');
  const O = 'O = [[1, 0]/, 3] . <x | 2, o, r, x>\n';
  assert.equal(value(O + 'O rev rev'), value(O + 'O'));
});

test('rev is the sound backward', () => {
  const back = src => {
    const fwd = parse(src).interp().sections.at(-1).values.map(p => `${p.tag === 'r' ? 'r' : p.step}|${p.timeScale}`);
    const rev = parse(`(${src}) rev`).interp().sections.at(-1).values.map(p => `${p.tag === 'r' ? 'r' : p.step}|${p.timeScale}`);
    assert.deepEqual(rev, fwd.reverse(), src);
  };
  ['[4, 2] . <x, o, o, x | 8>', '[[1, 0]/, 3] . <x | 2, o, r, x>', '[0...5] . [[1, 0]/, 0] . <x | 3, x>',
    '<x, o, r | 2, x> * [0, 3, 5]', '[4 & 7, 2] . <x, o, x>', '[0, [1, 2, 3]/, 4]'].forEach(back);
});

test('fold of rhythm.crux, and a score that defines its own rev', () => {
  assert.equal(value('fold = _, _ rev * $\n[4, 2] fold 1'), '[4, 2, 3, 5]');
  assert.equal(value('rev = _ * 2\n[4, 2] rev'), '[6, 4]');
  assert.equal(value('rev = _ p [_.count - 1...0]\n[4, 2, 7] rev'), '[7, 2, 4]');
});

test('R * P: the fan starts the rhythm at each pitch in turn', () => {
  assert.equal(steps('P = [0, 1, 2]\nR = <x, o, o, x>\nR * P'), '0 0 0 1 1 1 1 2 2 2 2');
  assert.equal(parse('<x, o, o, x> * [0, 1, 2]').interp().duration, 11);
  assert.equal(value('W = <x, o, o, x> * [0, 1, 2]\nW.acts'), '<x, o, o, x, x, o, o, x, x, o, o>');
  assert.equal(steps('<r, x> * [0, 1]'), 'r 0 r 1');
  assert.equal(value('<x, x> * [[1, 0]/, 5, 6]'), '[1 | /2, 0 | /2, 5, 5, 6, 6]');
  assert.equal(value('<x, o> * []'), '[]');
});

test('R * [4], R * 4|2 and R * |2', () => {
  // One starting pitch: the copy stops before a second pitch.
  assert.equal(value('<x, o, o, x> * [4]'), '[4, 4, 4]');
  // A pitch with a time starts the rhythm there and scales it.
  assert.equal(value('<x, o, o, x> * 4|2'), '[4 | 2, 4 | 2, 4 | 2]');
  assert.equal(value('<x, o> * 0|2'), '[0 | 2, 0 | 2]');
  // A time alone scales the rhythm, and it stays a rhythm.
  assert.equal(value('<x, o> * |2'), '<x | 2, o | 2>');
  assert.equal(value('slow = |2\n<x, o> * slow'), '<x | 2, o | 2>');
  assert.equal(value('<x, o> : 2'), '<x, o, x, o>');
});

test('the result of a fan is a bon', () => {
  assert.equal(value('(<x, o> * [0, 1]) . [0, 7]'), '[0, 7, 1, 8]');
  fails('(<x, o> * [0, 1]) . <x>', /already has a rhythm/);
});

test('fan errors', () => {
  fails('[0, 1, 2] * <x, o, o, x>', /"\*" with a rhythm on the right has no meaning yet.*put the rhythm on the left: R \* P/);
  fails('<x, o> * <x>', /two rhythms has no meaning/);
  fails('<x, o> * ([0] . <x, r>)', /cannot hold a rest/);
});
