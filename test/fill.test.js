import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import '../src/fold/trace.js';
import { foldModel } from '../src/fold/model.js';
import { programBits } from '../src/refactor/cost.js';

// Fill (12.0): X : | T repeats X until the result lasts exactly T, and cuts
// the last pass short. See docs/plans/whole-frame.md, "Fill".

const golden = globalThis.golden;
const I = golden._cruxInternals;
const voice = src => golden.crux_interp(src).sections[0];
const str = src => voice(src).toString();
const pips = (src, seed) => {
  golden.CRUX_SEED = seed;
  try {
    return golden.crux_interp(src).sections[0].values.map(p => [p.step, p.timeScale, p.tag ?? null, p.diad ?? null]);
  } finally {
    golden.CRUX_SEED = undefined;
  }
};

test('fill: repeats X until it lasts T, and cuts the last pass', () => {
  assert.equal(str('[0, 2, 4] : | 16'), '[0, 2, 4, 0, 2, 4, 0, 2, 4, 0, 2, 4, 0, 2, 4, 0]');
  assert.equal(I.motTime(voice('[0, 2, 4] : | 16')), 16);
  assert.equal(str('[0, 1] : | 4'), '[0, 1, 0, 1]');
  // X : 3 is still a count.
  assert.equal(str('[0, 1] : 3'), '[0, 1, 0, 1, 0, 1]');
});

test('fill: a T shorter than one pass cuts the mot', () => {
  assert.equal(str('[0 -> 7] : | 3'), '[0, 1, 2]');
  assert.equal(str('[0 | 2, 1 | 2] : | 3'), '[0 | 2, 1]');
});

test('fill: the cut pip keeps its step, tag, diad, key and the sign of its timeScale', () => {
  const v = voice('[0, 4 & 7 | 2] : | 2').values;
  assert.deepEqual([v[1].step, v[1].diad, v[1].timeScale], [4, [7], 1]);
  assert.deepEqual(voice('[0, r | 3] : | 2').values.map(p => [p.tag ?? null, p.timeScale]), [[null, 1], ['r', 1]]);
  assert.deepEqual(voice('[0 | -3] : | 2').values.map(p => p.timeScale), [-2]);
  const keyed = voice('([0 | 3] k [V]) : | 2').values[0];
  assert.deepEqual(keyed.key, voice('[0 | 3] k [V]').values[0].key);
  assert.equal(keyed.timeScale, 2);
});

test('fill: a nested mot that crosses the end is cut inside', () => {
  const { Pip, Mot, cutAtTime, motTime } = I;
  const nested = new Mot([new Pip(0, 1), new Pip(1, 1)]);
  const { values, time, cut } = cutAtTime([new Pip(5, 1), nested], 1.5);
  assert.equal(time, 1.5);
  assert.equal(cut, true);
  assert.equal(values.length, 2);
  assert.deepEqual(values[1].values.map(p => [p.step, p.timeScale]), [[0, 0.5]]);
  assert.equal(motTime(nested), 2, 'the operand is not changed');
});

test('fill: the forms of T', () => {
  assert.equal(str('[0, 1] : | 3/2'), '[0, 1 | /2]');
  assert.equal(str('[0] : | 17/2'), '[0, 0, 0, 0, 0, 0, 0, 0, 0 | /2]');
  assert.equal(str('n = 3\n[0, 1] : | n'), '[0, 1, 0]');
  assert.equal(str('A = [0 | 3]\n[0] : | A.duration'), '[0, 0, 0]');
  assert.equal(str('A = [0 | 3]\n[0] : | (A.duration - 1)'), '[0, 0]');
  assert.equal(str('[0] : | (2 * 2)'), '[0, 0, 0, 0]');
  assert.equal(str('[0] : | {2, 2}'), '[0, 0]');
  // A fill and then a subdivide.
  assert.equal(str('[0, 1] : | 3 /'), voice('([0, 1] : | 3) /').toString());
  assert.equal(voice('[0, 1] : | 3 /').values.length, 3);
});

test('fill: the modifier forms of a pipe are not targets', () => {
  for (const src of ['[0, 1] : | * 2', '[0, 1] : | / 2', '[0, 1] : |']) {
    assert.throws(() => golden.parse(src), /Line 1/, src);
  }
});

test('fill: T of 0 is empty, and a negative T is an error', () => {
  assert.equal(str('[0, 1] : | 0'), '[]');
  assert.equal(str('[] : | 0'), '[]');
  assert.throws(() => str('[0, 1] : | -1'), /Fill time must be a finite number of 0 or more, got -1/);
  assert.throws(() => str('[0, 1] : | (1 / 0)'), /Division by zero/);
});

test('fill: a pass that lasts 0 is an error when T is more than 0', () => {
  assert.throws(() => str('[] : | 2'), /one pass of the mot lasts 0/);
  assert.throws(() => str('[0 | 0] : | 2'), /one pass of the mot lasts 0/);
});

test('fill: times within 1e-9 are the same time', () => {
  // Ten pips of 1/10 fill 1: no eleventh pip and no sliver.
  assert.equal(voice('[0 | 1/10] : | 1').values.length, 10);
  assert.equal(voice('[0 | 1/3] : | 1').values.length, 3);
  // A last piece shorter than the tolerance is dropped.
  const { values } = I.cutAtTime([new I.Pip(0, 1), new I.Pip(1, 1)], 1 + 1e-10);
  assert.equal(values.length, 1);
  assert.equal(I.TIME_EPSILON, 1e-9);
});

test('fill: a fill that makes too many pips stops with an error', () => {
  assert.equal(I.MAX_FILL_PIPS, 100000);
  assert.throws(() => str('[0 | 1/1000000] : | 1'), /more than 100000 pips \(MAX_FILL_PIPS\)/);
});

test('fill: X is evaluated once for each pass', () => {
  // A literal curly chooses again in each pass. A locked name replays.
  const fresh = new Set();
  for (let i = 0; i < 10; i++) fresh.add(new Set(voice('[{0 -> 99}] : | 8').values.map(p => p.step)).size);
  assert.ok([...fresh].some(n => n > 1));
  for (let i = 0; i < 10; i++) {
    assert.equal(new Set(voice('X = [{0 -> 99}]\nX : | 8').values.map(p => p.step)).size, 1);
  }
});

test('fill: the same choices as X : n for the n passes it makes', () => {
  // Cut the output of X : n at T, with n the first count that reaches T.
  const cutAt = (values, T) => {
    let t = 0;
    const out = [];
    for (const p of values) {
      if (t >= T - 1e-9) break;
      const d = Math.abs(p[1]);
      if (t + d <= T + 1e-9) { out.push(p); t += d; } else { out.push([p[0], Math.sign(p[1]) * (T - t), p[2], p[3]]); t = T; }
    }
    return { out, t };
  };
  const cases = [
    ['', '[{0 -> 9}]', 8],
    ['X = [{0 -> 9}]\n', 'X', 8],
    ['X ?= [{0 -> 9}, 1]\n', 'X', 7],
    ['', '[{0 -> 9}$, {0 -> 9}?s]', 6],
    ['', '([{0 -> 9}], [5 | {1, 2}])', 9],
    ['', '[0 | {1, 2, 3}, {0 -> 4}]', 7.5],
  ];
  for (const [head, x, T] of cases) {
    for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const fill = pips(`${head}${x} : | ${T}`, seed);
      let n = 1;
      let cut = cutAt(pips(`${head}${x} : ${n}`, seed), T);
      while (cut.t < T - 1e-9) cut = cutAt(pips(`${head}${x} : ${++n}`, seed), T);
      assert.deepEqual(fill, cut.out, `${x} : | ${T}, seed ${seed}`);
    }
  }
});

test('fill: postfix, as :', () => {
  // A * B : | 8 fills B only.
  assert.equal(str('[0] * [0, 10] : | 3'), '[0, 10, 0]');
  assert.equal(str('([0] * [0, 10]) : | 3'), '[0, 10, 0]');
  assert.equal(str('[0, 1] * [0] : | 3'), '[0, 1, 0, 1, 0, 1]');
});

test('fill: not after an @ target, and not inside a mot', () => {
  assert.throws(() => golden.parse('[0, 1] @ [@0 : | 2]'), /at-index entry "@0 : \| 2" needs an operator/);
  assert.throws(() => golden.parse('[0 : | 4]'), /Line 1, col 6/);
});

test('fill: _.duration as T in a global op', () => {
  const r = golden.crux_interp('[0 | 2, 1]\n!\n[5]\n_ : | (_.duration * 2)');
  assert.deepEqual(r.sections.map(String), ['[0 | 2, 1, 0 | 2, 1]', '[5, 5]']);
  // An assignment that uses it is deferred.
  const r2 = golden.crux_interp('[0 | 2]\n!\n[5]\nn = _.duration + 1\n_ : | n');
  assert.deepEqual(r2.sections.map(String), ['[0 | 2, 0]', '[5, 5]']);
});

test('count-from-duration: a : whose count is a direct .duration read warns', () => {
  const ws = golden.CruxWarnings('A = [0 | 2]\n[0] : A.duration');
  assert.equal(ws.length, 1);
  assert.equal(ws[0].kind, 'count-from-duration');
  assert.equal(ws[0].name, 'A.duration');
  assert.deepEqual([ws[0].line, ws[0].column], [2, 7]);
  assert.match(ws[0].message, /": \| A\.duration"/);
  assert.equal(str('A = [0 | 2]\n[0] : A.duration'), '[0, 0]');
  assert.equal(golden.CruxWarnings('[0 | 2]\n_ : _.duration')[0].kind, 'count-from-duration');
  // Not through a name, not in arithmetic, not .count, not a fill.
  for (const src of ['A = [0 | 2]\nn = A.duration\n[0] : n', 'A = [0 | 2]\n[0] : (A.duration)',
    'A = [0 | 2]\n[0] : (A.duration + 1)', 'A = [0 | 2]\n[0] : A.count', 'A = [0 | 2]\n[0] : | A.duration']) {
    assert.deepEqual(golden.CruxWarnings(src), [], src);
  }
});

test('fill: trace maps each pip to its source pip and marks the cut', () => {
  const r = golden.crux_trace('A = [0 | 2, 1 | 2]\nA : | 5');
  const frames = r.sections[0].values.map(p => golden.crux_trace_frames(p));
  const fill = frames.map(fr => fr[fr.length - 1]);
  assert.deepEqual(fill.map(f => [f.op, f.copy, f.index, f.arg.ts, f.cut ?? false]),
    [[':', 0, 0, 1, false], [':', 0, 1, 1, false], [':', 1, 0, 0.5, true]]);
  for (const fr of frames) assert.equal(fr[0].kind, 'lit');
  assert.deepEqual(frames.map(fr => fr[1].name), ['A', 'A', 'A']);
  // Each pass is its own use of A.
  assert.notEqual(frames[0][1].use, frames[2][1].use);
  assert.equal(golden.crux_trace('[0, 1] : | 0').sections[0].values.length, 0);
});

test('fill: the fold model reads a fill as a repeat with a cut', () => {
  const m = foldModel(golden.crux_trace('A = [0 | 2, 1 | 2]\nA : | 5\n!\nA : 2'));
  assert.equal(m.notes.length, 7);
  assert.deepEqual(m.notes.slice(0, 3).map(n => n.owner), ['A', 'A', 'A']);
});

test('fill: the cost model counts ": |" as one operator', () => {
  assert.equal(programBits('[0, 1] : | 4').bits, programBits('[0, 1] : 4').bits);
  assert.equal(programBits('[0, 1] :| 4').bits, programBits('[0, 1] : 4').bits);
});

test('fill: the AST utilities accept a fill', () => {
  const src = 'A = [0, 1 | 2]\nA : | 5, [7 | 3] : | 1';
  const info = golden.CruxProgramInfo(src);
  assert.equal(typeof info.pip_count, 'number');
  assert.equal(golden.computeHeightFromLeaves('[0, 1] : | 5'), golden.computeHeightFromLeaves('[0, 1]'));
  assert.deepEqual(golden.findAllPipsWithPositions('[0, 1] : | 5').map(p => p.position), [1, 4]);
  assert.deepEqual(golden.findAllTimescaleIndices('[0 | 2] : | 5'), [5, 12]);
  assert.ok(Array.isArray(golden.findNumericValueIndicesAtDepth('[0, 1] : | 5', 0)));
  assert.ok(Array.isArray(golden.CruxSectionRanges(src)));
  assert.equal(I.FillOp.name, 'FillOp');
});
