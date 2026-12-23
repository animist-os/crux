// Crux 16.0 removed three old forms. Each still parses and gives an error that
// names the form to write (docs/plans/rhythmic-mots.md, step 8).
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { restLiteral, restsToRhythms } from '../src/rhythm-write.js';

const golden = globalThis.golden;
const run = src => golden.crux_interp(src);
const str = src => run(src).sections.map(String);
const fails = (src, re) => assert.throws(() => run(src), re, src);

test('.j is an error that names the join', () => {
  fails('[0, 1] .j [| 2]', /^Error: Line 1, col 8: "\.j" was removed in Crux 16\.0\. Join a rhythm to the pitches: "\[4, 2\] \. <x \| 3, x>"\./);
  fails('A = [0, 1]\nA @ [@-1 .j |3]', /"\.j" was removed in Crux 16\.0/);
  fails('swing = _ .j $\n[0, 1] swing [|2]', /tools\/migrate-rhythm\.js rewrites old programs\./);
  assert.deepEqual(str('[0, 1] . <x | 2>'), ['[0 | 2, 1 | 2]']);
});

test('a negative timescale is an error that names rev', () => {
  fails('[0, 1] * [0, 0 | -1]', /^Error: Line 1, col 18: A negative timescale was removed in Crux 16\.0\. To play a mot backward write "X rev"/);
  fails('[0, 1] * |-1', /A negative timescale was removed/);
  fails('[0 | -2, 1]', /A negative timescale was removed/);
  fails('[0, 1] ^ [1 | -1/2]', /A negative timescale was removed/);
  // The deprecated || takes its factor from a step, so it has its own check.
  fails('[0, 1] || -1', /^Error: Line 1, col 11: A negative timescale was removed in Crux 16\.0/);
  fails('[0, 1] || [-2]', /A negative timescale was removed/);
  fails('[0, 1] || {-1, -2}', /A negative timescale was removed/);
  fails('n = -1\n[0, 1] || n', /^Error: Line 2, col 11: A negative timescale was removed/);
  assert.deepEqual(str('[0, 1] || 2'), ['[0 | 2, 1 | 2]']);
  assert.deepEqual(str('A = [0, 1]\nA, A rev'), ['[0, 1, 1, 0]']);
  // A fill time is not a timescale: its own message stays.
  fails('[0, 1] : | -1', /Fill time must be a finite number of 0 or more, got -1/);
  // A negative pitch and a negative index are as before.
  assert.deepEqual(str('[0, -1] * [-2]'), ['[-2, -3]']);
});

test('a rest inside a pitch mot is an error that names the rhythm', () => {
  fails('[4, r, 2]', /^Error: Line 1, col 5: A rest inside a pitch mot was removed in Crux 16\.0\. Put the rest in a rhythm: "\[4, 2\] \. <x, r, x>"/);
  fails('[r | 8]', /"<r \| 8>" for "\[r \| 8\]"/);
  fails('[r: 3]', /A rest inside a pitch mot was removed/);
  fails('[[0, r]/, 1]', /A rest inside a pitch mot was removed/);
  fails('[0, 1] * [0, r]', /A rest inside a pitch mot was removed/);
  assert.deepEqual(str('[4, 2] . <x, r, x>'), ['[4, r, 2]']);
  assert.deepEqual(str('<r | 8>'), ['[r | 8]']);
});

test('what stays: a rest alone, a rest as an @ entry, a voice offset, an identifier that starts with r', () => {
  assert.deepEqual(str('A = [0, 1]\nA, r, A, r | 4'), ['[0, 1, r, 0, 1, r | 4]']);
  assert.deepEqual(str('[0, 1, 2] @ [@0 r | 4]'), ['[r | 4, 1, 2]']);
  assert.deepEqual(str('[0]\n!2\n[1]'), ['[0]', '[r | 2, 1]']);
  assert.deepEqual(str('rest = [3]\n[0, rest]'), ['[0, 3]']);
});

test('the old reading runs only for the migration tool', () => {
  const { setLegacyRhythm } = golden._cruxInternals;
  assert.equal(setLegacyRhythm(true), false);
  try {
    assert.deepEqual(str('[0, 1] .j [| 2]'), ['[0 | 2, 1 | 2]']);
    assert.deepEqual(str('[0, 1] * [0, 0 | -1]'), ['[0, 1, 1, 0]']);
    assert.deepEqual(str('[4, r, 2]'), ['[4, r, 2]']);
  } finally {
    assert.equal(setLegacyRhythm(false), true);
  }
  fails('[4, r, 2]', /removed in Crux 16\.0/);
});

test('rhythm-write: the text of a mot with rests as 16.0 text', () => {
  assert.equal(restLiteral('4 | 3, r, 2'), '([4, 2] . <x | 3, r, x>)');
  assert.equal(restLiteral('r | 2, r'), '<r | 2, r>');
  assert.equal(restLiteral('0, 1'), '[0, 1]');
  // An item that is not a plain pitch: the runs of notes between the rests.
  assert.equal(restLiteral('0, A, r, 2...4'), '([0, A], <r>, [2...4])');
  assert.equal(restLiteral('0, r: 3'), '([0], (<r> : 3))');
  // A rest in a mot inside the mot.
  assert.equal(restLiteral('[0, r]/, 1'), '[(([0] . <x, r>)/), 1]');
  // A time that a rhythm cannot write.
  assert.equal(restLiteral('0, r | (A.duration)'), null);
  const text = 'A = [0 | 2, r]\n// [r] in a comment stays\nA @ [@0 r | 4], [5]';
  assert.equal(restsToRhythms(text), 'A = ([0] . <x | 2, r>)\n// [r] in a comment stays\nA @ [@0 r | 4], [5]');
  for (const [old, now] of [['[4 | 3, r, 2]', restLiteral('4 | 3, r, 2')], ['[0, 9, r, 2...4]', restLiteral('0, 9, r, 2...4')], ['[[0, r]/, 1]', restLiteral('[0, r]/, 1')], ['[0, r: 3]', restLiteral('0, r: 3')]]) {
    const { setLegacyRhythm } = golden._cruxInternals;
    setLegacyRhythm(true);
    let want;
    try { want = str(old); } finally { setLegacyRhythm(false); }
    assert.deepEqual(str(now), want, old);
  }
});
