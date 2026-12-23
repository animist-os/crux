// Rhythm mots, step 6 of docs/plans/rhythmic-mots.md: the tools read rhythms
// and bons. The trace leads each note to its pitch and its act, the fold
// model, the metrics and the tiers run, the cost model prices a rhythm, and
// crux_env and CruxDesugarRepeats know the new forms.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { cruxTrace, traceFrames } from '../src/fold/trace.js';
import { foldModel } from '../src/fold/model.js';
import { reductionMetrics, programMetrics } from '../src/fold/metrics.js';
import { programTiers, tierNotes } from '../src/fold/tiers.js';
import { programBits, tokenize } from '../src/refactor/cost.js';

const { crux_interp, crux_env, CruxDesugarRepeats } = golden;

const PROGRAMS = {
  join: 'nug = [0, -2]\nknock = <x, o, o, x | 8>\nA = nug * 4 . knock\nA, A * -1, <r | 4>, A rev',
  ornament: 'P = [0...5] . [[1, 0]/, 0]\nR = <x | 3, x>\nT = P . R\nT, T unpack, T.pips . (T.acts . <x | 2>)',
  fan: 'R = <x, o, r, x>\nR * [0, 2, 4], R . [7, 5]',
  rhythmVoice: 'R = <x, o, r | 2>\nR, R rev, R . <x | 2>',
  edit: 'T = [4, 2] . <x, o, o, x | 8>\nT @ [@-1 <x | 4>, @0 7], T \\ -1',
  userOps: 'fold = _, _ rev * $\ngroove = _ . <x, x, o, x>\n[0...5] \\ -1 groove, [4, 2] fold 1',
};
const notes = r => r.sections.map(s => s.values.map(p => [p.tag === 'r' ? 'r' : p.step, p.timeScale]));

test('trace: a traced run plays the same notes as a plain run', () => {
  for (const [name, src] of Object.entries(PROGRAMS)) {
    assert.deepEqual(notes(cruxTrace(src)), notes(crux_interp(src)), name);
  }
});

test('trace: each note of a bon leads to its pitch, and says its act', () => {
  const src = '[4, 2] . <x, o, o, x | 8>';
  const pips = cruxTrace(src).sections[0].values;
  const frames = pips.map(p => traceFrames(p));
  // Innermost first: the literal pitch, then the join.
  assert.deepEqual(frames.map(f => f[0].kind), ['lit', 'lit', 'lit', 'lit']);
  assert.deepEqual(frames.map(f => src[f[0].pos]), ['4', '4', '4', '2']);
  assert.deepEqual(frames.map(f => f[1].op), ['.', '.', '.', '.']);
  assert.deepEqual(frames.map(f => f[1].act), ['x', 'o', 'o', 'x']);
  assert.ok(frames.every(f => f[1].bon === true));
  // The act: `right` leads to the letter in the rhythm.
  assert.deepEqual(frames.map(f => src[f[1].right.origin.pos]), ['x', 'o', 'o', 'x']);
});

test('trace: a pitch played once is exact; an x and its o acts are the parts of a split', () => {
  const frames = cruxTrace('[4, 2] . <x, o, o, x | 8>').sections[0].values.map(p => traceFrames(p)[1]);
  assert.deepEqual(frames.map(f => f.exact), [false, false, false, true]);
  assert.deepEqual(frames.slice(0, 3).map(f => [f.from.index, f.from.part, f.from.parts]), [[0, 0, 3], [0, 1, 3], [0, 2, 3]]);
  assert.deepEqual(frames[3].arg, { step: 0, ts: 8 });
  assert.equal(frames[3].index, 1);
});

test('trace: an o after a rest, and the rest', () => {
  const src = '[4, 2] . <x, r, o, x>';
  const frames = cruxTrace(src).sections[0].values.map(p => traceFrames(p));
  assert.deepEqual(frames.map(f => f.at(-1).act), ['x', 'r', 'o', 'x']);
  // The o leads to the pitch that the x took.
  assert.equal(src[frames[2][0].pos], '4');
  // The rest is a new pip, and leads to its act.
  assert.equal(frames[1].at(-1).exact, false);
  assert.equal(src[frames[1][0].pos], 'r');
});

test('trace: R . P and the fan lead to the pitches too', () => {
  const dot = '<x, o, o, x> . [0, 1, 2]';
  assert.deepEqual(cruxTrace(dot).sections[0].values.map(p => dot[traceFrames(p)[0].pos]), ['0', '0', '0', '1']);
  const fan = '<x, o> * [5, 7]';
  const pips = cruxTrace(fan).sections[0].values;
  assert.deepEqual(pips.map(p => fan[traceFrames(p)[0].pos]), ['5', '5', '7', '7']);
  assert.deepEqual(pips.map(p => traceFrames(p).at(-1).op), ['*', '*', '*', '*']);
});

test('trace: each note of an ornament leads to its own pitch', () => {
  const src = 'P = [3, 5] . [[1, 0]/]\nP . <x | 2, x>';
  const pips = cruxTrace(src).sections[0].values;
  assert.deepEqual(pips.map(p => [p.step, p.timeScale]), [[4, 1], [3, 1], [6, 0.5], [5, 0.5]]);
  // Through the join, the name P and the cog, to the literal 3 or 5.
  const paths = pips.map(p => traceFrames(p));
  assert.deepEqual(paths.map(f => src[f[0].pos]), ['3', '3', '5', '5']);
  assert.ok(paths.every(f => f.some(x => x.bon)));
  assert.ok(paths.every(f => f.some(x => x.kind === 'ref' && x.name === 'P')));
});

test('trace: the halves, rev and unpack keep the path of each note', () => {
  const src = 'T = [4, 2] . <x, o>\nT.pips . T.acts, T rev, T unpack';
  const pips = cruxTrace(src).sections[0].values;
  assert.equal(pips.length, 12);
  assert.ok(pips.every(p => traceFrames(p)[0].kind === 'lit'));
  assert.deepEqual(pips.map(p => src[traceFrames(p)[0].pos]).join(''), '4422' + '2244' + '4422');
});

test('trace: a rhythm voice has the origins of its acts', () => {
  const src = '<x, o, r | 2>';
  const pips = cruxTrace(src).sections[0].values;
  assert.deepEqual(pips.map(p => p.tag), ['r', 'r', 'r']);
  assert.deepEqual(pips.map(p => src[traceFrames(p)[0].pos]), ['x', 'o', 'r']);
});

test('fold model, metrics and tiers run on rhythms and bons', () => {
  for (const [name, src] of Object.entries(PROGRAMS)) {
    const trace = cruxTrace(src);
    assert.ok(foldModel(trace), name);
    assert.ok(reductionMetrics(trace, src), name);
    assert.ok(Array.isArray(tierNotes(trace, src)), name);
    assert.ok(programMetrics(src), name);
    assert.doesNotThrow(() => programTiers(src), name); // null with no #core
  }
});

test('fold model: a voice with no sounding note (fixed in 15.8)', () => {
  assert.ok(foldModel(cruxTrace('A = <r, r | 2>\nA, A')));
  assert.ok(foldModel(cruxTrace('R = <x, o>\nR')));
});

test('tiers: a rest of a rhythm is not a note', () => {
  const sounding = tierNotes(cruxTrace('[4, 2] . <x, r, o, x>'), '[4, 2] . <x, r, o, x>');
  assert.equal(sounding.length, 3);
});

test('cost: a rhythm literal', () => {
  const bits = src => programBits(src);
  const r = bits('<x, o, o, x | 8>');
  // < > and three commas: 5. Four acts: 4 * log2(3). | and 8: 1 + 8.
  assert.equal(r.breakdown.structure, 5);
  assert.ok(Math.abs(r.breakdown.acts - 4 * Math.log2(3)) < 1e-9);
  assert.equal(r.breakdown.durations, 1);
  assert.equal(r.breakdown.numbers, 8);
  // A named group is a reference; the letters x, o and r are acts also when the score names them.
  assert.ok(Math.abs(bits('x = [1]\n<x, o>').breakdown.acts - 2 * Math.log2(3)) < 1e-9);
  assert.equal(bits('pair = <x, o>\n<pair/, r>').breakdown.names, 2);
});

test('cost: a rhythm or an elision, by where it stands', () => {
  const kinds = src => tokenize(src).map(t => t.type + (t.text ? ':' + t.text : '')).join(' ');
  assert.match(kinds('A = [0]\nA . <x>'), /op:\. struct:< act:x struct:>$/);
  assert.match(kinds('A = [0]\nx = [1]\nA <x> A'), /id:A id:x op:<> id:A$/);
  assert.match(kinds('A = [0]\nA <> A'), /id:A op:<> id:A$/);
  assert.match(kinds('A = [0]\nA @ [@0 <r>, @1...2 <x>]'), /num:0 struct:< act:r struct:> .* num:2 struct:< act:x struct:>/);
  assert.match(kinds('(<x> : 2), <o>'), /^struct:\( struct:< act:x struct:> .* struct:, struct:< act:o struct:>$/);
  // > outside a rhythm is still displace.
  assert.match(kinds('[0] > 2'), /op:> num:2$/);
});

test('cost: .pips, .acts, rev and unpack', () => {
  const ops = src => programBits(src).breakdown.operators;
  assert.equal(ops('T = [4]\nT.pips'), 4);
  assert.equal(ops('T = [4]\nT.acts'), 4);
  assert.equal(ops('T = [4]\nT rev'), 4);
  assert.equal(ops('T = [4]\nT unpack'), 4);
  // A score that defines rev pays for a name.
  const own = programBits('rev = _ * 2\n[4] rev');
  assert.equal(own.names, 1);
  for (const src of Object.values(PROGRAMS)) assert.ok(programBits(src).bits > 0);
});

test('crux_env: a source that uses rev or unpack; the primitives are not returned', () => {
  const env = crux_env('fold = _, _ rev * $\nA = [0, 1] fold 2\nB = ([4] . <x, o>) unpack');
  assert.deepEqual([...env.keys()], ['fold', 'A', 'B']);
  // The bindings work as a seed for another program.
  assert.equal(crux_interp('[4, 2] fold 1', env).sections[0].toString(), '[4, 2, 3, 5]');
  // A source that defines its own rev returns it.
  assert.deepEqual([...crux_env('rev = _ * 2').keys()], ['rev']);
});

test('CruxDesugarRepeats leaves the repeat of a rhythm literal', () => {
  assert.equal(CruxDesugarRepeats('<x, o> : 2'), '<x, o> : 2');
  assert.equal(CruxDesugarRepeats('(<x, o>) : 3, [1] : 2'), '(<x, o>) : 3, [1] * [0, 0]');
});

test('cost: a rhythm word', () => {
  const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, m);
  const five = Math.log2(5);
  for (const w of ['xoox', 'x__o', 'xx/', 'x__x/xxx/x', 'x/_x/', 'x/xx/', 'rr']) {
    assert.ok(golden._cruxInternals.isRhythmWord(w), w);
    const b = programBits(w);
    near(b.breakdown.acts, five * w.length, w);
    assert.equal(b.breakdown.structure, 1, w);
  }
  const words = src => tokenize(src).filter(t => t.type === 'word').map(t => t.text);
  // Names are never split, and one letter is not a word.
  assert.deepEqual(words('rest = [1]\nxor1 = [2]\nrest, xor1'), []);
  assert.deepEqual(words('xx/xor1'), ['xx/']);
  assert.deepEqual(words('[0] . <x>, r, r | 8'), []);
  // A group, an at-index entry, a property, and a cog that touches the word.
  assert.deepEqual(words('A = [0, 1]\nA . <xoox, x | 2>, A @ [@1 xo], A : xoox.count, A .rx'), ['xoox', 'xo', 'xoox', 'rx']);
  // Between square brackets x/o divides two names.
  assert.deepEqual(words('x = 4\no = 2\n[x/o]'), []);
  assert.doesNotThrow(() => programBits('x = 4\no = 2\n[x/o]'));
});

test('cost: every example program has a price', async () => {
  const { readCruxFile } = await import('../src/files.js');
  const { reductionScore } = await import('../tools/reduction-score.js');
  for (const f of ['bach-invention14.urline', 'bach-invention08.urline', 'bach-bwv1079/06-per-augmentationem']) {
    const { source, seedEnv } = readCruxFile(new URL(`../examples/${f}.crux`, import.meta.url).pathname);
    assert.ok(reductionScore(source, seedEnv).saving > 0, f);
  }
});
