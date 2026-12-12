// User operators, PR 1b (14.0 plan, docs/plans/user-operators.md): the parse
// keeps a table of the free holes of each name, from the host's bindings
// (seedEnv) and the program's own definitions. A name with a free hole is
// open (deferred). The phase of a statement still comes from the holes
// written in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import '../src/fold/trace.js';

const golden = globalThis.golden;
const I = golden._cruxInternals;
const steps = r => r.sections.map(s => s.values.map(p => p.step));
const assigns = prog => prog.sections.flat().filter(st => st && st.name !== undefined && 'holes' in st);
const holesOf = (prog, name) => [...assigns(prog).filter(st => st.name === name).pop().holes].sort();

test('a definition records its free holes, also through other names', () => {
  const prog = golden.parse('wl = _.count\nn = [wl - 1]\nk = [3]\nw = _ * [0, 7]\nv = w, k');
  assert.deepEqual(holesOf(prog, 'wl'), ['_']);
  assert.deepEqual(holesOf(prog, 'n'), ['_']);
  assert.deepEqual(holesOf(prog, 'k'), []);
  assert.deepEqual(holesOf(prog, 'v'), ['_']);
  for (const name of ['wl', 'n', 'w', 'v']) assert.equal(assigns(prog).find(st => st.name === name).deferred, true, name);
  assert.equal(assigns(prog).find(st => st.name === 'k').deferred, false);
});

test('a redefinition replaces the holes of a name', () => {
  const prog = golden.parse('w = _ * [2]\nw = [1]\nx = w * [1]\nw');
  assert.deepEqual(holesOf(prog, 'x'), []);
  assert.deepEqual(steps(golden.crux_interp('w = _ * [2]\nw = [1]\nx = w * [1]\nx')), [[2]]);
  // A name in its own definition means its earlier value: still open.
  assert.deepEqual(holesOf(golden.parse('w = _ * [2]\nw = w, [1]'), 'w'), ['_']);
});

test('%.duration and X : % are reads, not holes', () => {
  const prog = golden.parse('%.duration = 4\nd = [0] * [| %.duration]\nf = [0, 1] : %\nd, f');
  assert.deepEqual(holesOf(prog, 'd'), []);
  assert.deepEqual(holesOf(prog, 'f'), []);
});

test('the phase of a statement comes from its free holes (14.0)', () => {
  // An open name alone is a _ op.
  assert.deepEqual(steps(golden.crux_interp('w = _ * [0, 7]\n[1]\nw')), [[1, 8]]);
  assert.deepEqual(steps(golden.crux_interp('w = _ * [0, 7]\n[1]\n_ p [0], w')), [[1, 1, 8]]);
  // % with a name that has a free _ is the same error as before.
  assert.throws(() => golden.crux_interp('w = _ * [0, 7]\n[1]\n% * w'), /cannot have both _ and % as operands, or a name defined with _ and a % operand/);
  // A name defined with % has a free % (14.0): the statement A is a frame op.
  assert.deepEqual(steps(golden.crux_interp('A = % * [3, 0]\n[1]\nA')), [[4, 1]]);
});

test('crux_env gives each binding its holes', () => {
  const env = golden.crux_env('starts = [0..._.count - 3]\nk = [1]\nn := 2');
  assert.deepEqual([...env.get('starts').holes], ['_']);
  assert.deepEqual([...env.get('k').holes], []);
});

test('a deferred name from seedEnv makes the names defined with it deferred', () => {
  const env = golden.crux_env('starts = [0..._.count - 3]');
  const src = 'B = starts * [1]\n[0...5]\n_ p ([0...2] * B)';
  // Without the host's bindings the parse cannot know that starts is open.
  assert.deepEqual(holesOf(golden.parse(src), 'B'), []);
  assert.deepEqual(holesOf(golden.parse(src, env), 'B'), ['_']);
  assert.deepEqual(steps(golden.crux_interp(src, env)), [[1, 2, 3, 2, 3, 4, 3, 4, 5, 4, 5]]);
  // A binding made by a host, with no holes on it: the parse works them out.
  const bare = new Map(env);
  const b = bare.get('starts');
  const copy = Object.assign(Object.create(Object.getPrototypeOf(b)), b);
  delete copy.holes;
  bare.set('starts', copy);
  assert.deepEqual(holesOf(golden.parse(src, bare), 'B'), ['_']);
  // Layered: a crux_env on top of another keeps the holes.
  const env2 = golden.crux_env('C = B', golden.crux_env('B = starts * [1]', env));
  assert.deepEqual([...env2.get('C').holes], ['_']);
});

test('the host bindings reach CruxSectionRanges, CruxWarnings and crux_trace', () => {
  const env = golden.crux_env('starts = [0..._.count - 3]');
  const src = '[0...5]\n!\nB = starts * [1]';
  assert.deepEqual(golden.CruxSectionRanges(src).map(r => r.voice), [1, 2]);
  assert.deepEqual(golden.CruxSectionRanges(src, env).map(r => r.voice), [1, null]);
  const warned = '[0...5]\nB = starts * [1]';
  assert.ok(golden.CruxWarnings(warned).some(w => w.kind === 'assignment-after-output'));
  assert.ok(!golden.CruxWarnings(warned, env).some(w => w.kind === 'assignment-after-output'));
  const r = golden.crux_trace('[0...5]\n_ p ([0...2] * starts)', { seedEnv: env });
  assert.deepEqual(steps(r), [[0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]]);
  assert.ok(r.sections[0].values.every(p => p.origin));
});

test('the shape of a call comes from the table', () => {
  assert.deepEqual(I.callSummary('nb = _ * [0, 1, 0]\n[1] nb'), ['(nb [1])']);
  const env = golden.crux_env('nb = _ * [0, 1, 0]');
  assert.deepEqual(I.callSummary('[1] nb t', null, env), ['(t (nb [1]))']);
  assert.throws(() => I.callSummary('k = [1]\n[1] ww'), /"ww" stands where an operator goes/);
});

// Review findings on PR 1 (2026-12-11).

test('a hole written in a mot that the parse folds still makes the name deferred', () => {
  const r = golden.crux_interp('[4]\nxx = [[_.count | 0]/]');
  assert.deepEqual(steps(r), [[4]]);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(holesOf(golden.parse('[4]\nxx = [[_.count | 0]/]'), 'xx'), ['_']);
});

test('a name spelled as the key of _ is a name', () => {
  assert.deepEqual(steps(golden.crux_interp('__globalPlaceholder__ = [5, 6]\nnn = __globalPlaceholder__.count\nnn')), [[2]]);
  assert.deepEqual(steps(golden.crux_interp('__globalPlaceholder__ = [5, 6]\nnn = __globalPlaceholder__.count')), [[2]]);
});

test('a seed binding with no holes is worked out against the whole seed', () => {
  const env = golden.crux_env('alias = [1]\nbase = _\nalias = base');
  delete env.get('alias').holes;
  assert.deepEqual(steps(golden.crux_interp('probe = alias\n[2]\n_, probe', env)), [[2, 2]]);
  // A name in its own definition means the binding it had before.
  const self = golden.crux_env('w = _\nw = w, [1]');
  delete self.get('w').holes;
  assert.deepEqual(holesOf(golden.parse('v = w', self), 'v'), ['_']);
  // A cycle adds no holes and does not hang.
  const proto = Object.getPrototypeOf(env.get('base'));
  const bound = (name, src) => Object.assign(Object.create(proto),
    { expr: golden.parse(src).sections[0][0].expr, locked: true, self: null, name });
  const cyc = new Map([['a1', bound('a1', 'a1 = b1')], ['b1', bound('b1', 'b1 = a1, _')]]);
  assert.deepEqual(holesOf(golden.parse('v = a1', cyc), 'v'), ['_']);
  const loop = new Map([['a1', bound('a1', 'a1 = b1')], ['b1', bound('b1', 'b1 = a1')]]);
  assert.deepEqual(holesOf(golden.parse('v = a1', loop), 'v'), []);
});

test('a one-shot seed iterable reaches the run', () => {
  const env = golden.crux_env('A := [7]');
  assert.deepEqual(steps(golden.crux_interp('B = A', env.entries())), [[7]]);
  assert.deepEqual([...golden.crux_env('B = A', env.entries()).keys()], ['A', 'B']);
});

test('the source helpers read a program with calls', () => {
  assert.deepEqual(golden.findAllTimescaleIndices('nb = _ * [0, 1]\n[1 | 2] nb'), [21]);
  assert.equal(golden.CruxDesugarRepeats('nb = _ * [0, 1]\n[1] : 2 nb'), 'nb = _ * [0, 1]\n[1] * [0, 0] nb');
  assert.deepEqual(golden.findAllTimescaleIndices('[1 | 2]'), [5]);
  assert.equal(golden.CruxDesugarRepeats('[1] : 2'), '[1] * [0, 0]');
});

test('a pip from a seed binding has no place in the traced source', () => {
  for (const env of [golden.crux_env('A = [7]'), golden.crux_env('A := [7]')]) {
    const r = golden.crux_trace('A', { seedEnv: env });
    const lit = golden.crux_trace_frames(r.sections[0].values[0])[0];
    assert.equal(lit.kind, 'lit');
    assert.equal(lit.pos, null);
    assert.equal(lit.external, true);
  }
  const own = golden.crux_trace('B = [7]\nB', { seedEnv: golden.crux_env('A = [7]') });
  assert.equal(golden.crux_trace_frames(own.sections[0].values[0])[0].pos, 5);
});
