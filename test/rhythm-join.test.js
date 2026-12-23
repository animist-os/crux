// Rhythm mots, step 3 of docs/plans/rhythmic-mots.md: joining a pitch mot and
// a rhythm into a bon. The examples of the plan are here with its results.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const { parse } = golden;
const { hasRhythm } = golden._cruxInternals;

const last = src => parse(src).interp().sections.at(-1);
const plays = src => last(src).toString();
// The steps alone, as the plan writes them: "0001 222".
const steps = src => last(src).values.map(p => (p.tag === 'r' ? 'r' : p.step)).join(' ');
// x or o for each note, r for each rest.
const marks = src => last(src).values.map(p => (p.tag === 'r' ? 'r' : p._act ?? '-')).join('');
const fails = (src, re) => assert.throws(() => parse(src).interp(), re);

test('P . R: the first example of the plan', () => {
  assert.equal(plays('P = [4, 2]\nR = <x, o, o, x | 8>\nT = P . R\nT'), '[4, 4, 4, 2 | 8]');
  assert.equal(marks('[4, 2] . <x, o, o, x | 8>'), 'xoox');
});

test('P . R fits the rhythm to the pitches: it repeats and stops', () => {
  // Stops at an x that would read past the last pitch.
  assert.equal(steps('[0, 1, 2] . <x, o, o, x>'), '0 0 0 1 2 2 2');
  assert.equal(last('[0, 1, 2] . <x, o, o, x>').values.length, 7);
  // Stops at the end of the pass that used the last pitch.
  assert.equal(steps('[0, 1, 2] . <r, x>'), 'r 0 r 1 r 2');
  assert.equal(steps('[0...4] . <x, r>'), '0 r 1 r 2 r 3 r 4 r');
  assert.equal(steps('[0, 1, 4] . <x, x, r, x>'), '0 1 r 4');
});

test('R . P fits the pitches to the rhythm: it plays once, the pitches repeat', () => {
  assert.equal(steps('<x, o, o, x> . [0, 1, 2]'), '0 0 0 1');
  assert.equal(steps('(<x, o, o, x> : 4) . [0, 1, 2]'), '0 0 0 1 2 2 2 0 1 1 1 2 0 0 0 1');
  assert.equal(steps('(<x, x, x, r, x, x, r> : 2) . [0]'), '0 0 0 r 0 0 r 0 0 0 r 0 0 r');
  assert.equal(steps('<o> . [0, 1, 2]'), '0');
});

test('acts: a rest keeps the place, the first o acts as an x', () => {
  assert.equal(plays('<x | 2, r | 2, o, x> . [4, 2]'), '[4 | 2, r | 2, 4, 2]');
  assert.equal(plays('[4] . <o, o, o>'), '[4, 4, 4]');
  assert.equal(marks('[4] . <o, o, o>'), 'xoo');
  assert.equal(plays('[4, 2] . <x | 3, x | /2>'), '[4 | 3, 2 | /2]');
});

test('a diad takes one x, and an o repeats the whole diad', () => {
  assert.equal(plays('[4 & 7, 2] . <x, o, x>'), '[4 & 7, 4 & 7, 2]');
});

test('nesting in the rhythm', () => {
  assert.equal(plays('[4, 2, 0] . <<x, x>/, x>'), '[4 | /2, 2 | /2, 0]');
  assert.equal(plays('[11, 10, 9, 8] . <<x, o>, x, x | 4, x>'), '[11, 11, 10, 9 | 4, 8]');
  const r = parse('[1, 0, 1, 3, 2, 3, 5, 4, 5] . <<x, x>/ | 3, x>').interp();
  assert.equal(r.duration, 12);
  assert.equal(r.sections[0].toString(), '[1 | 1.5, 0 | 1.5, 1, 3 | 1.5, 2 | 1.5, 3, 5 | 1.5, 4 | 1.5, 5]');
  assert.equal(plays('pair = <x, o>\n[4, 2] . <pair/, x>'), '[4 | /2, 4 | /2, 2]');
});

test('one x plays a whole ornament, and an o plays the note it landed on', () => {
  assert.equal(plays('[[1, 0]/, 0] . <x | 2, o | 2, x>'), '[1, 0, 0 | 2, 0]');
  const r = parse('[0...5] . [[1, 0]/, 0] . <x | 3, x>').interp();
  assert.equal(r.duration, 12);
  assert.equal(r.sections[0].toString(), '[1 | 1.5, 0 | 1.5, 1, 3 | 1.5, 2 | 1.5, 3, 5 | 1.5, 4 | 1.5, 5]');
  // An ornament of unequal notes keeps its proportions.
  assert.equal(plays('[[1 | 3, 0]/] . <x | 4>'), '[1 | 3, 0]');
});

test('a bon counts its acts and moves an ornament whole', () => {
  // Pitch mot, as before: the cog counts the notes of the ornament.
  assert.equal(plays('[[1, 0]/, 0] . [0, 3]'), '[1 | /2, 3 | /2, 0]');
  // Bon: the ornament is one act.
  assert.equal(plays('[[1, 0]/, 0] . <x, x> . [0, 3]'), '[1 | /2, 0 | /2, 3]');
  assert.equal(plays('A = [[1, 0]/, 0] . <x, o, x>\n[A.count]'), '[3]');
  assert.equal(plays('A = [[1, 0]/, 0] . <x, x>\nA * 4'), '[5 | /2, 4 | /2, 4]');
  assert.equal(plays('A = [[1, 0]/, 0] . <x, x>\nA ^ 2'), '[2 | /2, 0 | /2, 0]');
  assert.equal(plays('A = [[1, 0]/, 0] . <x, x>\nA ~ 1'), '[0, 1 | /2, 0 | /2]');
  assert.equal(plays('A = [[1, 0]/, 0] . <x | 2, x>\nA : 2'), '[1, 0, 0, 1, 0, 0]');
});

test('operations on a bon: each finds its half', () => {
  const T = 'T = [4, 2] . <x, o, o, x | 8>\n';
  assert.equal(plays(T + '[T.count, T.duration]'), '[4, 11]');
  assert.equal(plays(T + 'T . [0, 1]'), '[4, 5, 4, 3 | 8]');
  assert.equal(plays(T + 'T \\ -1'), '[4, 4, 2 | 8]');
  assert.equal(plays(T + 'T * 4'), '[8, 8, 8, 6 | 8]');
  assert.equal(plays(T + 'T * |2'), '[4 | 2, 4 | 2, 4 | 2, 2 | 16]');
  assert.equal(plays(T + 'T * 4|2'), '[8 | 2, 8 | 2, 8 | 2, 6 | 16]');
  assert.equal(plays(T + 'T ^ -1'), '[-4, -4, -4, -2 | 8]');
  assert.equal(plays(T + 'T, T \\ 2'), '[4, 4, 4, 2 | 8, 4, 4]');
});

test('bound or late: the name decides', () => {
  assert.equal(steps('A = [0...5] . <x, x, o, x>\nA'), '0 1 1 2 3 4 4 5');
  assert.equal(steps('A = [0...5] . <x, x, o, x>\nA \\ -1'), '1 1 2 3 4 4 5');
  assert.equal(steps('groove = _ . <x, x, o, x>\n[0...5] \\ -1 groove'), '1 2 2 3 4 5 5');
  // On a line of its own, for the whole voice.
  assert.equal(steps('[0, 1]\n_ . <x, o>'), '0 0 1 1');
});

test('P, T is legal: the pitch mot takes one unit for each pitch', () => {
  assert.equal(plays('P = [4, 2]\nT = P . <x, o>\nP, T'), '[4, 2, 4, 4, 2, 2]');
});

test('a rhythm must be able to finish', () => {
  fails('[0, 1, 2] . <o>', /never leaves the first pitch/);
  fails('[4] . <r>', /rests alone never plays the pitches/);
  fails('R = <r, r>\n[4] . R', /rests alone never plays the pitches/);
});

test('empty inputs', () => {
  const r = parse('[] . <r | 2>').interp();
  assert.equal(r.duration, 2);
  assert.equal(plays('[] . <x>'), '[]');
  assert.equal(plays('[] . <r, x, r>'), '[r]');
  fails('<x> . []', /no pitch for it/);
  assert.equal(plays('<r | 3> . []'), '[r | 3]');
  // An empty mot has no kind: the left side stays as it is, as with X . [].
  assert.equal(plays('E = <x> \\ 1\n[0, 1] . E'), '[0, 1]');
});

test('a second rhythm is an error that names the way out', () => {
  const way = /already has a rhythm\. Use T\.pips \. <x, o> to replace it\. Use T\.pips \. \(T\.acts \. <x \| 2>\) to scale its durations\./;
  fails('T = [4, 2] . <x, o>\nT . <x, o>', way);
  fails('T = [4, 2] . <x, o>\n<x, o> . T', way);
  fails('[4 | 3, 2] . <x, o>', way);
  fails('([0, 2] . <x, r, x>) . <x, x>', way);
});

test('hasRhythm tells a bon from a pitch mot', () => {
  const v = src => last(src).values;
  assert.equal(hasRhythm(v('[4, 2]')), false);
  assert.equal(hasRhythm(v('[[1, 0]/, 0]')), false);
  assert.equal(hasRhythm(v('[[1, 0]/, 0] p [0, 2]')), false);
  assert.equal(hasRhythm(v('[4 | 3, 2]')), true);
  assert.equal(hasRhythm(v('[4 | /2, 2]')), true);
  assert.equal(hasRhythm(v('[0] . <x, r>')), true);
  assert.equal(hasRhythm(v('[4, 2] . <x, x>')), true);
});

test('a host gets plain pips: no acts, the ornament as notes', () => {
  const v = last('[[1, 0]/, 0] . <x | 2, r, o, x>').values;
  assert.deepEqual(v.map(p => [p.step, p.timeScale, p.tag]), [[1, 1, null], [0, 1, null], [0, 1, 'r'], [0, 1, null], [0, 1, null]]);
  assert.ok(v.every(p => !JSON.stringify(p).includes('_act') && !JSON.stringify(p).includes('_notes')));
});

test('the key of a pitch goes with its notes', () => {
  const v = last('([0, 1] k [V]) . <x, o, x>').values;
  assert.equal(v.length, 3);
  assert.ok(v.every(p => p.key));
  // An ornament too.
  const w = last('([[1, 0]/] k [V]) . <x | 2, o>').values;
  assert.equal(w.length, 3);
  assert.ok(w.every(p => p.key));
});
