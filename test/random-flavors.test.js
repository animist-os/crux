// Random flavors of a curly and locked assignment (3.0.0).
//
//   {0, 1}        open: chosen at each evaluation, from the run
//   {0, 1}?name   seeded: chosen at each evaluation, a sequence set by the seed
//   {0, 1}==      frozen: chosen once per run, from the run (14.0; $ before)
//   {0, 1}==name  frozen-seeded: chosen once, from the seed
//
//   A = expr      locked: every use of A in a run makes the same choices
//   A ?= expr     unlocked: every use of A chooses again
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { foldModel } from '../src/fold/model.js';

const golden = globalThis.golden;
const SEEDS = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', '0a', '1b'];
const steps = (r) => r.sections[r.sections.length - 1].values.map(p => p.step);
const sig = (mot) => JSON.stringify(mot.values.map(p => [p.step, p.timeScale]));
function withSeed(seed, fn) {
  const old = golden.CRUX_SEED;
  golden.CRUX_SEED = seed;
  try { return fn(); } finally { golden.CRUX_SEED = old; }
}
const run = (code, seed) => withSeed(seed, () => golden.crux_interp(code));

// Each curly form in each position. `X` stands for the flavor suffix.
const DEFS = 'aa = [0]\nbb = [0, 1]\ncc = [0, 1, 2]\nP = [0]\nQ = [1]\nR = [2]\nS = [3]\n';
const CASES = [
  ['number list, step', '[{0, 1, 2, 3, 4, 5}X]'],
  ['range, step', '[{0...99}X]'],
  ['named mots', '[{P, Q, R, S}X]'],
  ['member values, repeat count', '[0]:{aa.length, bb.length, cc.length}X'],
  ['whole pips', '[{0 | 2, 1 | 2, 2, 3 | 1/2}X]'],
  ['timescale', '[0 | {1, 2, 3, 4}X]'],
  ['repeat count', '[0]:{1, 2, 3, 4}X'],
  ['drop count', '[0, 1, 2, 3, 4, 5, 6, 7]\\{1, 2, 3, 4}X'],
  ['range endpoint', '[0...{3, 4, 5, 6}X]'],
  ['bare curly expression', '{0...99}X'],
];
const USES = 12;
// One run: the expression is evaluated USES times, once per section, through
// an unlocked name, so only the flavor decides.
function uses(expr, suffix, seed) {
  const body = expr.replace('X', suffix);
  const code = DEFS + 'E ?= ' + body + '\nE' + '\n!\nE'.repeat(USES - 1);
  return run(code, seed).sections.map(sig);
}
const distinct = (xs) => new Set(xs).size;

for (const [name, expr] of CASES) {
  test(`open: ${name} varies in a run and between runs`, () => {
    const runs = SEEDS.map(seed => uses(expr, '', seed));
    assert.ok(runs.every(u => distinct(u) > 1), 'varies in a run');
    assert.ok(distinct(runs.map(u => u.join())) > 1, 'varies between runs');
  });
  test(`seeded: ${name} varies in a run, the same sequence in every run`, () => {
    const runs = [...SEEDS, undefined].map(seed => uses(expr, '?beef', seed));
    assert.ok(distinct(runs[0]) > 1, 'varies in a run');
    assert.equal(distinct(runs.map(u => u.join())), 1, 'same in every run');
  });
  test(`frozen: ${name} is fixed in a run, varies between runs`, () => {
    const runs = SEEDS.map(seed => uses(expr, '==', seed));
    assert.ok(runs.every(u => distinct(u) === 1), 'fixed in a run');
    assert.ok(distinct(runs.map(u => u[0])) > 1, 'varies between runs');
  });
  test(`frozen-seeded: ${name} is the same everywhere`, () => {
    const runs = [...SEEDS, undefined].map(seed => uses(expr, '==beef', seed));
    assert.ok(runs.every(u => distinct(u) === 1), 'fixed in a run');
    assert.equal(distinct(runs.map(u => u[0])), 1, 'same in every run');
  });
}

test('a run seed gives the same result each time, for every flavor', () => {
  const code = 'A = [{0...9}]\nB ?= [{0...9}]\n[{0, 1}], A:4, B:4, [{0...9}==]:4, [{0...9}?x]:4';
  for (const seed of SEEDS) assert.deepEqual(steps(run(code, seed)), steps(run(code, seed)));
});

test('the first choice of ?name is the choice of $name', () => {
  for (const seed of SEEDS) {
    assert.equal(steps(run('[{0...99}?beef]', seed))[0], steps(run('[{0...99}==beef]', seed))[0]);
  }
});

test('separate curlies with one ?name each have their own sequence', () => {
  const a = steps(run('A ?= [{0...99}?beef]\n' + Array(8).fill('A').join(', '), 'a1'));
  const b = steps(run('A ?= [{0...99}?beef]\nB ?= [{0...99}?beef]\n' + Array(8).fill('A, B').join(', '), 'a1'));
  assert.deepEqual(b.filter((_, i) => i % 2 === 0), a);
});

test('a seed name must touch its sigil', () => {
  assert.throws(() => golden.crux_interp('[{0, 1}? beef]'));
  assert.throws(() => golden.crux_interp('[{0, 1}?]'));
  // a bare $ then the mirror operator, not the seed "m"
  const r = run('[{0...9}== ] ^ [-1] * [0, 2]', 'a1');
  assert.equal(steps(r).length, 2);
});

test('==H and ==heisenberg are plain seeds again', () => {
  for (const mark of ['==H', '==heisenberg']) {
    const firsts = SEEDS.map(seed => steps(run(`A = [{0...99}${mark}]\nA, A`, seed))[0]);
    assert.equal(distinct(firsts), 1, mark);
  }
});

test('crux_interp reports random', () => {
  assert.equal(run('[{0, 1}]', 'a1').random, true);
  assert.equal(run('[{0, 1}==]', 'a1').random, true);
  assert.equal(run('[{0, 1}]', undefined).random, true);
  assert.equal(run('[{0, 1}?beef]', 'a1').random, false);
  assert.equal(run('[{0, 1}==beef]', 'a1').random, false);
  assert.equal(run('[0, 1]', 'a1').random, false);
  assert.equal(run('A = [{0, 1}]\nA, A', 'a1').random, true);
  // met in a host binding, not written in the program
  const env = withSeed('a1', () => golden.crux_env('A = [{0, 1}]'));
  assert.equal(withSeed('a1', () => golden.crux_interp('A, A', env)).random, true);
});

test('only open and frozen choices are unseeded for the trace', () => {
  assert.equal(golden.crux_trace('[{1, 2, 3}]').unseededRandom, true);
  assert.equal(golden.crux_trace('[{1, 2, 3}==]').unseededRandom, true);
  assert.equal(golden.crux_trace('[{1, 2, 3}?beef]').unseededRandom, false);
  assert.equal(golden.crux_trace('[{1, 2, 3}==beef]').unseededRandom, false);
  assert.throws(() => foldModel(golden.crux_trace('[{1, 2, 3}==, 2]')), /seed/);
});

test('freeze seeds keeps each flavor and leaves seeded curlies alone', () => {
  const out = golden.CruxRewriteCurlySeeds('[{0, 1}, {0, 1}==, {0, 1}==beef, {0, 1}?cafe] ^ [{0, 1}== ]');
  assert.match(out, /^\[\{0, 1\}\?[0-9a-f]{4}, \{0, 1\}==[0-9a-f]{4}, \{0, 1\}==beef, \{0, 1\}\?cafe\] \^ \[\{0, 1\}==[0-9a-f]{4} \]$/);
  // The rewritten program plays the same kind of thing: seeded curlies vary,
  // frozen-seeded ones do not.
  const frozen = golden.CruxRewriteCurlySeeds('A ?= [{0...99}==]\nA, A, A, A');
  assert.equal(distinct(steps(run(frozen, 'a1'))), 1);
  const open = golden.CruxRewriteCurlySeeds('A ?= [{0...99}]\nA, A, A, A');
  assert.ok(distinct(steps(run(open, 'a1'))) > 1);
});

// ---- Locked assignment ----

test('= locks: every use makes the same choices; ?= chooses again', () => {
  for (const seed of SEEDS) {
    assert.equal(distinct(steps(run('A = [{0...99}]\nA, A, A, A, A, A', seed))), 1, seed);
  }
  const unlocked = SEEDS.filter(seed => distinct(steps(run('A ?= [{0...99}]\nA, A, A, A, A, A', seed))) > 1);
  assert.equal(unlocked.length, SEEDS.length);
  // a new run makes new choices
  assert.ok(distinct(SEEDS.map(seed => steps(run('A = [{0...99}]\nA', seed))[0])) > 1);
});

test('a locked name records choices made inside an unlocked name', () => {
  // A ?= [{0, 1}]; B = A, A; B, B: two separate choices, the same pair twice
  const code = 'A ?= [{0...99}]\nB = A, A\nB, B';
  let differ = 0;
  for (const seed of SEEDS) {
    const s = steps(run(code, seed));
    assert.deepEqual(s.slice(2), s.slice(0, 2), seed);
    if (s[0] !== s[1]) differ++;
  }
  assert.ok(differ > SEEDS.length / 2, 'the two uses of A choose separately');
});

test('an unlocked name replays a locked name inside it', () => {
  // A = [{0, 1}]; B ?= A, [{0, 1}]; B, B
  const code = 'A = [{0...99}]\nB ?= A, [{0...99}]\nB, B';
  let differ = 0;
  for (const seed of SEEDS) {
    const s = steps(run(code, seed));
    assert.equal(s[2], s[0], seed);
    if (s[1] !== s[3]) differ++;
  }
  assert.ok(differ > SEEDS.length / 2, 'the curly outside A chooses again');
});

test('a repeat inside a locked name varies, and the name gives the same values at each use', () => {
  for (const seed of SEEDS) {
    const s = steps(run('A = [{0...99}]:4\nA, A', seed));
    assert.ok(distinct(s.slice(0, 4)) > 1, seed);
    assert.deepEqual(s.slice(4), s.slice(0, 4), seed);
  }
});

test('a replay that runs out makes new choices and adds them to the record', () => {
  // X is unlocked, so its choices are recorded by A. Redefined with more
  // curlies, A asks for more choices than its record has.
  const code = 'X ?= [5]\nA = X, [{0...99}]\nA\n!\nX ?= [{0...99}], [{0...99}]\nA, A';
  let fresh = 0;
  for (const seed of SEEDS) {
    const r = run(code, seed);
    const [first, second] = r.sections.map(m => m.values.map(p => p.step));
    assert.equal(first[0], 5);
    assert.equal(second.length, 6);
    assert.equal(second[0], first[1], 'the recorded choice is replayed first');
    assert.deepEqual(second.slice(3), second.slice(0, 3), 'the added choices are replayed too');
    if (second[1] !== first[1] || second[2] !== first[1]) fresh++;
  }
  assert.ok(fresh > 0);
});

test('the . operator replays a locked mask and still sees its nesting', () => {
  for (const seed of SEEDS) {
    const s = steps(run('M = [[0, {0...99}], {0...99}]\n[0, 0] . M, M', seed));
    assert.equal(s.length, 6, 'the nested pair subdivides the first pip');
    assert.deepEqual(s.slice(0, 3), s.slice(3), seed);
  }
  const unlocked = SEEDS.filter(seed => {
    const s = steps(run('M ?= [[0, {0...99}], {0...99}]\n[0, 0] . M, M', seed));
    return s.slice(0, 3).join() !== s.slice(3).join();
  });
  assert.ok(unlocked.length > SEEDS.length / 2);
});

test('locked names from crux_env keep their kind; the record starts empty in each run', () => {
  const env = golden.crux_env('A = [{0...99}]\nU ?= [{0...99}]');
  const firsts = [];
  for (const seed of SEEDS) {
    const a = withSeed(seed, () => golden.crux_interp('A, A, A, A', env));
    assert.equal(distinct(steps(a)), 1, seed);
    assert.deepEqual(steps(withSeed(seed, () => golden.crux_interp('A, A, A, A', env))), steps(a), 'repeatable');
    firsts.push(steps(a)[0]);
    const u = withSeed(seed, () => golden.crux_interp('U, U, U, U', env));
    assert.ok(distinct(steps(u)) > 1, seed);
  }
  assert.ok(distinct(firsts) > 1, 'each run chooses again');
});

test('crux_trace gives the same pips as crux_interp with locked names', () => {
  const code = 'A = [{0...9}, {0...9}]\nB ?= A, [{0...9}?x]\nM = [[0, {0...9}==], 0]\n(B, A, B) . M, A:2, [{0...9}==]';
  for (const seed of SEEDS) {
    const plain = withSeed(seed, () => golden.crux_interp(code));
    const traced = withSeed(seed, () => golden.crux_trace(code));
    assert.deepEqual(traced.sections.map(sig), plain.sections.map(sig), seed);
  }
});

test(':= still parses and evaluates once', () => {
  for (const seed of SEEDS) assert.equal(distinct(steps(run('A := [{0...99}]\nA, A, A, A', seed))), 1);
});

test('cost model: seeds, a bare $ and ?=', async () => {
  const { programBits } = await import('../src/refactor/cost.js');
  const open = programBits('[{0, 1}]').bits;
  assert.equal(programBits('[{0, 1}==]').bits, open + 4);
  assert.equal(programBits('[{0, 1}==beef]').bits, open + 4 + 16);
  assert.equal(programBits('[{0, 1}?beef]').bits, open + 4 + 16);
  assert.equal(programBits('A ?= [0]\nA').bits, programBits('A = [0]\nA').bits + 1);
});
