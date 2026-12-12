import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import '../src/fold/trace.js';
import '../src/fold/model.js';
import { programMetrics } from '../src/fold/metrics.js';
import { migrateLength } from '../tools/migrate-length.js';

// Frame ops (12.0): a statement with a % operand runs on each placed voice.
// See docs/plans/whole-frame.md, "Operations on the frame".

const golden = globalThis.golden;
const { motTime, sameTime } = golden._cruxInternals;
const run = (src, options) => golden.crux_interp(src, undefined, options);
const strs = (src, options) => run(src, options).sections.map(String);
const err = text => new RegExp(`^Error: Line \\d+, col \\d+: ${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const USE = ' Use _, which has no such limit.';

test('frame op: plan example, % * [3, 0] on a frame of 10', () => {
  const r = run('[0, 1, 2, 3]\n!8\n[4, 5]\n!\n% * [3, 0]');
  assert.deepEqual(r.frame, { duration: 10, source: 'voice 2', used: true });
  // Voice 2 enters at 8 and again at 18. The output lasts 20.
  assert.deepEqual(r.sections.map(String), ['[3, 4, 5, 6, r | 6, 0, 1, 2, 3, r | 6]', '[r | 8, 7, 8, r | 8, 4, 5]']);
  assert.equal(r.duration, 20);
  assert.deepEqual(r.section_ranges.map(x => x.voice), [1, 2, null]);
});

test('frame op: the _ twin of the plan example runs as before 12.0', () => {
  const r = run('[0, 1, 2, 3]\n!8\n[4, 5]\n!\n_ * [3, 0]');
  assert.deepEqual(r.sections.map(String), ['[3, 4, 5, 6, 0, 1, 2, 3]', '[r | 8, 7, 8, 4, 5]']);
  assert.equal(r.frame.used, false);
  assert.equal(r.duration, 12);
});

test('frame op: the whole frame backward, and one key path over all voices', () => {
  assert.deepEqual(strs('%.duration = 4\n[0, 1]\n!\n[5]\n% * [0 | -1]'), ['[r | 2, 1, 0]', '[r | 3, 5]']);
  const k = run('%.duration = 4\n[0, 1, 2, 3]\n!\n[4, 5 | 3]\n% k [I | 2, V | 2]');
  const names = v => v.values.map(p => p.key.area.name);
  assert.deepEqual(k.sections.map(names), [['I', 'I', 'V', 'V'], ['I', 'I']]);
});

test('frame op: each allowed operator keeps the voices the same length', () => {
  const voices = '%.duration = 6\n[0, 1 | 2]\n!2\n[5, 6, 7 | /2]\n';
  for (const op of ['% * [3, 0]', '% ^ [1, -1]', '% * [0...2]', '% * [0, 0 | -1, 1 | -1]', '% > [1]', '% > [-1]', '% k [I | 3, V | 3]',
    '% , [0 | 2]', '% : 3', '% : {2, 3}', 'n = 2\n% : n', '% : | 9', '% : %', '% : | %.duration', '% /', '% t',
    '(% * [3, 0]) : 2', '%']) {
    const r = run(voices + op);
    const times = r.sections.map(motTime);
    assert.ok(times.every(t => sameTime(t, times[0])), `${op}: ${times}`);
    assert.equal(r.frame.duration, 6, op);
    assert.ok(sameTime(r.duration, times[0]), op);
  }
  // Shorter and longer outputs; %.duration stays the frame duration.
  assert.equal(run(voices + '% > [-1]').duration, 5);
  assert.equal(run(voices + '% /').duration, 1);
  assert.equal(run(voices + '% * [0, 0]\n% : | (%.duration * 3)').duration, 18);
});

test('frame op: frame ops compose in the order written', () => {
  assert.deepEqual(strs('%.duration = 2\n[0]\n% * [1]\n% * [0, 10]'), ['[1, r, 11, r]']);
  assert.deepEqual(strs('%.duration = 2\n[0]\n% * [0, 10]\n% * [1]'), ['[1, r, 11, r]']);
  assert.deepEqual(strs('%.duration = 2\n[0]\n% : 2\n% , [9]'), ['[0, r, 0, r, 9]']);
});

test('frame op: a section of frame ops is not a voice, and a bare % changes nothing', () => {
  const r = run('[0, 1]\n!\n% * [2]\n% , [7]');
  assert.deepEqual(r.sections.map(String), ['[2, 3, 7]']);
  assert.deepEqual(r.section_ranges.map(x => x.voice), [1, null]);
  assert.deepEqual(strs('[0, 1]\n!\n[2]\n%'), ['[0, 1]', '[2, r]']);
});

test('frame op: in use with no declaration, at the duration from the voices', () => {
  assert.deepEqual(run('[0]\n!\n[1, 2]\n%').frame, { duration: 2, source: 'voice 2', used: true });
  assert.deepEqual(run('[0]\n%', { frameDuration: 3 }).frame, { duration: 3, source: 'host', used: true });
  assert.deepEqual(strs('[0]\n%', { frameDuration: 3 }), ['[0, r | 2]']);
});

test('frame op: the right side chooses once for all voices', () => {
  for (let i = 0; i < 20; i++) {
    const r = run('[0]\n!\n[10]\n!\n[20, 21]\n% * [{0...9}]');
    const [a, b, c] = r.sections.map(v => v.values[0].step);
    assert.deepEqual([b - a, c - a], [10, 20]);
    const t = run('[0]\n!\n[1]\n% * [0 | {1, 2}]');
    assert.ok(sameTime(motTime(t.sections[0]), motTime(t.sections[1])));
  }
  // A _ op still chooses again for each voice.
  let differ = 0;
  for (let i = 0; i < 20; i++) {
    const [a, b] = run('[0]\n!\n[0]\n_ * [{0...99}]').sections.map(v => v.values[0].step);
    if (a !== b) differ++;
  }
  assert.ok(differ > 0);
  // A locked name on the right replays as it does elsewhere.
  for (let i = 0; i < 10; i++) {
    // Voice 1 is X, and X on the right replays the same choice: 2x and x.
    const r = run('X = [{0...99}]\nX\n!\n[0]\n% * X');
    const [a, b] = r.sections.map(v => v.values[0].step);
    assert.equal(a, 2 * b);
  }
});

test('frame op: % is the leftmost operand, and on no right side', () => {
  assert.throws(() => golden.parse('[0]\n[1] * %'), err('"%" can only be the leftmost operand of a frame op, not on the right of "*".' + USE));
  assert.throws(() => golden.parse('[0]\n% * [1] , %'), err('"%" can only be the leftmost operand of a frame op, not on the right of ",".' + USE));
  assert.throws(() => golden.parse('[0]\n[(% * 2)]'), err('"%" must be the leftmost operand of a frame op, as in "% * [3, 0]".' + USE));
  assert.throws(() => golden.parse('[0]\n[%]'), /Line 2, col 3/);
  assert.equal(golden.parse('[0]\n(% * [3, 0]) : 2').sections[0].length, 2);
});

test('frame op: refused operators, each with its reason, from the run (14.0)', () => {
  const cases = {
    '.': 'it would give voices of different lengths', '.*': 'it would give voices of different lengths',
    '.^': 'it would give voices of different lengths',
    '.j': 'it would give voices of different lengths',
    '.t': 'it would give voices of different lengths', '.,': 'it would give voices of different lengths',
    p: 'it would give voices of different lengths',
    '@': 'it would give voices of different lengths',
    '~': 'it moves notes by the pad rests of each voice', '.~': 'it moves notes by the pad rests of each voice',
    z: 'it moves notes by the pad rests of each voice',
    '||': 'it is deprecated',
  };
  for (const [op, why] of Object.entries(cases)) {
    const rhs = op === '@' ? '[@0 * 2]' : '[1]';
    assert.throws(() => run(`[0]\n% ${op} ${rhs}`), err(`"${op}" cannot work on the frame: ${why}.${USE}`), op);
  }
  assert.throws(() => run('[0]\n% \\ 1'), err(`"\\" cannot work on the frame: it would give voices of different lengths.${USE}`));
  assert.throws(() => run('[0]\n% * [1] ~ [1]'), /"~" cannot work on the frame/);
  // With no call the parse refuses, as in 13.0, before any other error.
  const P = `"p" cannot work on the frame: it would give voices of different lengths.${USE}`;
  assert.throws(() => golden.parse('[0]\n% p [0]'), err(P));
  assert.throws(() => run('% p [0]'), { message: `Line 1, col 1: ${P}` });
  assert.throws(() => run('[missing]\n% p [0]'), { message: `Line 2, col 1: ${P}` });
  assert.throws(() => run('[0]\n(% * missing) p [0]'), { message: `Line 2, col 1: ${P}` });
  assert.throws(() => run('[0]\n% p [0]\n% s'), { message: `Line 2, col 1: ${P}` });
  assert.throws(() => run('[0]\n% p [0] ~ [1]'), err(`"~" cannot work on the frame: it moves notes by the pad rests of each voice.${USE}`));
  assert.throws(() => run('[0]\n([0] * %) p [1]'), err(`"p" cannot work on the frame: it would give voices of different lengths.${USE}`));
  // The operators removed in 12.0 give their own error on % too.
  for (const op of ['s', '.s', 'f', 'l', '.l']) {
    assert.throws(() => golden.parse(`[0]\n% ${op} [1]`), /was removed in Crux 12\.0/, op);
  }
});

test('frame op: _ and % do not mix, and _ ops come first', () => {
  const MIX = 'A statement cannot have both _ and % as operands, or a name defined with _ and a % operand. Write the _ op and the frame op as two statements.';
  assert.throws(() => golden.parse('[0]\n% * _'), err(MIX));
  assert.throws(() => golden.parse('[0]\n% : _.count'), err(MIX));
  assert.throws(() => golden.parse('[0]\nw = _.count\n% : w'), err(MIX));
  assert.throws(() => golden.parse('[0]\n% * [3]\n!\n_ * [1]'),
    err('This _ op is written after a frame op, but every _ op runs before the voices are placed in the frame. Move it above the frame ops.'));
  // A read of % is not an operand.
  assert.deepEqual(strs('[0, 1]\n_ : %', { frameDuration: 3 }), ['[0, 1, 0]']);
  assert.deepEqual(strs('[0, 1]\n_ : | %.duration', { frameDuration: 3 }), ['[0, 1, 0]']);
  assert.equal(run('[0, 1]\n_ : %', { frameDuration: 3 }).frame.used, false);
  assert.deepEqual(strs('%.duration = 3\n[0, 1]\n% : | %.duration'), ['[0, 1, r]']);
  // A _ op above the frame ops is fine.
  assert.deepEqual(strs('[0]\n_ * [1]\n% * [0, 2]'), ['[1, 3]']);
});

test('frame op: % cannot be an operand in an assignment', () => {
  for (const [src, name] of [['A = %\n[0]', 'A'], ['B ?= % * [3, 0]\n[0]', 'B'], ['C := %\n[0]', 'C']]) {
    assert.throws(() => golden.parse(src), err(`"%" cannot be an operand in an assignment, so "${name}" cannot hold a frame op. Write the frame op as a statement, as in "% * [3, 0]".`));
  }
  // A read binds an ordinary name, read at its statement.
  assert.throws(() => run('F = %.duration\n[0]\n% : | F'), /The frame duration is not known here/);
  assert.deepEqual(strs('[0]\n% : | (%.duration * 2)'), ['[0, 0]']);
});

test('frame op: %.duration in a frame op is the frame duration', () => {
  // The frame came from the voices: a read in a frame op still works.
  assert.deepEqual(strs('[0, 1, 2]\n!\n[5]\n% , [%.duration]'), ['[0, 1, 2, 3]', '[5, r | 2, 3]']);
  // j, d and .d are errors before the frame is looked at.
  assert.throws(() => golden.parse('[0]\n% j [1]'), /"j" has no fan form/);
  assert.throws(() => golden.parse('[0]\n% .d [1]'), /"\.d" was the Crux 11\.1 name of jam/);
  // After an op that changes the length it is still F.
  assert.deepEqual(strs('[0, 1]\n% : 2\n% , [%.duration]'), ['[0, 1, 0, 1, 2]']);
});

test('frame op: the invariant is checked after each op', () => {
  // No allowed form breaks it. A hole would throw this error, so test the
  // check itself by running a frame op the parse would refuse.
  const prog = golden.parse('[0 | 2]\n!\n[1, 2]\n%');
  const op = prog.sections.flat().find(st => st instanceof golden._cruxInternals.FrameOpStmt);
  op.expr = golden.parse('[0]\n_ .j [| 1]').sections[0][1].expr;
  const fakeEnv = new Map();
  assert.throws(() => {
    // _ is not bound in a frame op, so bind the voice to it for this test.
    const orig = golden._cruxInternals.GlobalPlaceholder.prototype.eval;
    golden._cruxInternals.GlobalPlaceholder.prototype.eval = env => env.get(golden._cruxInternals.FRAME_VOICE_KEY);
    try { prog.interp(fakeEnv); } finally { golden._cruxInternals.GlobalPlaceholder.prototype.eval = orig; }
  }, /^Error: The frame op "%" made voices of different lengths \(1, 2\)\. A frame op must keep the voices the same length\.$/);
});

test('frame-random: the frame follows random choices', () => {
  const ws = run('[0, {1, 2}] : {1, 2}\n!\n[3]\n% * [0]').warnings;
  assert.deepEqual(ws.map(w => w.kind), ['frame-random']);
  assert.equal(ws[0].message, 'The frame duration follows random choices, so it can change from run to run. Set %.duration to fix it.');
  assert.equal(ws[0].line, 4);
  // Not with a declaration, a host duration, no frame op, a seeded choice, or
  // a choice on the right of the frame op only.
  for (const [src, options] of [
    ['%.duration = 3\n[{0, 1}]\n% * [0]'], ['[{0, 1}]\n% * [0]', { frameDuration: 2 }], ['[{0, 1}]\n!\n[1]'],
    ['[{0, 1}?s]\n% * [0]'], ['[0]\n% * [{0, 1}]'],
  ]) assert.deepEqual(run(src, options).warnings.map(w => w.kind), [], src);
  // A frozen choice counts, as for run.random.
  assert.deepEqual(run('[{0, 1}==]\n% * [0]').warnings.map(w => w.kind), ['frame-random']);
});

test('frame op: trace maps output pips back through the op, rests have no origin', () => {
  const src = 'A = [0, 1]\nA\n!2\n[4]\n!\n% * [3, 0]';
  const t = golden.crux_trace(src);
  const [v1, v2] = t.sections;
  const ops = p => golden.crux_trace_frames(p).map(f => f.op ?? f.kind);
  assert.deepEqual(ops(v1.values[0]), ['lit', 'ref', '%', '*']);
  assert.equal(golden.crux_trace_frames(v1.values[0])[1].name, 'A');
  assert.equal(v1.values[2].tag, 'r');
  assert.equal(v1.values[2].origin, undefined);
  assert.equal(v2.values[0].origin, undefined);
  assert.deepEqual(ops(v2.values[1]), ['lit', '%', '*']);
  // The fold view runs and shows the frame op's copies as operator nodes.
  const m = golden.crux_fold(src);
  const kids = m.instances[0].children.filter(c => c.kind === 'op');
  assert.deepEqual(kids.map(c => [c.op, c.copy]), [['*', 0], ['*', 1]]);
  assert.equal(programMetrics(src).notes, 6);
});

test('frame op: the AST utilities accept frame ops', () => {
  const src = '[0, 1 | 2]\n!\n[3]\n% * [3, 0]\n% : %';
  assert.equal(typeof golden.CruxProgramInfo(src).pip_count, 'number');
  assert.equal(typeof golden.computeHeightFromLeaves(src), 'number');
  assert.ok(Array.isArray(golden.findAllPipsWithPositions(src)));
  assert.deepEqual(golden.findAllTimescaleIndices(src), [src.indexOf('| 2') + 2]);
  assert.ok(Array.isArray(golden.findNumericValueIndicesAtDepth(src, 0)));
  assert.deepEqual(golden.CruxSectionRanges(src).map(x => x.voice), [1, 2]);
  assert.deepEqual(golden.CruxWarnings(src), []);
  assert.equal(migrateLength(src).text, src);
});

// The mark (14.0, PR 5a): the check that keeps % from a refusing operator
// runs at the run, so that it holds inside a call.
const IN = (name, def, call) => `\nIn the body of "${name}" (defined at line ${def}, col 1), called at line ${call}, col 3.`;

test('frame mark: a call on % is a frame op, and its result keeps the voices the same length', () => {
  const r = run('echo2 = _, _\n%.duration = 2\n[0, 1]\n!\n[5]\n% echo2');
  assert.deepEqual(r.sections.map(String), ['[0, 1, 0, 1]', '[5, r, 5, r]']);
  assert.equal(r.duration, 4);
  // A call in a chain, and a call in a call.
  assert.deepEqual(strs('nb = _ * [0, 1]\n[0]\n!\n[3]\n% * [1] nb'), ['[1, 2]', '[4, 5]']);
  assert.deepEqual(strs('echo2 = _, _\nsh = _ echo2 * [0, 7]\n[0]\n% sh'), ['[0, 0, 7, 7]']);
  // % stays out of the right operand of a call.
  assert.throws(() => golden.parse('pair = _, $\n[0]\n[1] pair %'),
    err('"%" can only be the leftmost operand of a frame op, not on the right of "pair".' + USE));
});

test('frame mark: an operator in the body of a call refuses the frame on its left', () => {
  const P = `"p" cannot work on the frame: it would give voices of different lengths.${USE}`;
  assert.throws(() => run('win = _ p ([0...$ - 1] * [0...(_.count - $)])\n[0, 1, 2]\n% win 2'),
    { message: `Line 1, col 7: ${P}${IN('win', 1, 3)}` });
  // Through a name the body uses: the mark travels with the value of _.
  assert.throws(() => run('sz = _ p [0]\npk = _ , sz\n[0]\n% pk'), { message: `Line 1, col 6: ${P}${IN('pk', 2, 4)}` });
  // After the call, at the statement.
  assert.throws(() => run('echo2 = _, _\n[0]\n% echo2 p [0]'), { message: `Line 3, col 1: ${P}` });
  // A refusal in a body keeps its place and its call under an outer refusal.
  assert.throws(() => run('aa = _ p [0]\n[0]\n% aa ~ [1]'), { message: `Line 1, col 6: ${P}${IN('aa', 1, 3)}` });
  // A host binding that runs Crux inside the frame op does not end the check.
  const { Mot, Pip } = golden._cruxInternals;
  class HostMot extends Mot {
    eval(env) {
      golden.crux_interp('%.duration = 1\n[7]');
      return super.eval(env);
    }
  }
  const seedEnv = new Map([['host', new HostMot([new Pip(0, 1)])]]);
  assert.throws(() => golden.crux_interp('aa = (_ * [host.duration]), (_ p [0])\n[0, 1]\n% aa', seedEnv),
    { message: `Line 1, col 30: ${P}${IN('aa', 1, 3)}` });
  // The left operand decides: a mark on the right is not refused by p.
  assert.deepEqual(strs('take = [5, 6] p _\n[0]\n% take'), ['[5]']);
  // A refusing operator whose left has no mark runs, as in 13.0.
  assert.deepEqual(strs('[0, 1]\n% * ([3, 4] p [1])'), ['[4, 5]']);
});

test('frame mark: .count of a marked operand is the error of %.count, .duration is its time', () => {
  assert.throws(() => run('cnt = [_.count]\n[0]\n% cnt'),
    { message: `Line 1, col 8: The frame has no pip count, so "%.count" is an error. %.duration is the frame duration.${IN('cnt', 1, 3)}` });
  for (const src of ['ix = [0..._.indexes]\n[0]\n% ix', 'ix = [0..._.indexes]\n[0, 1]\n% ix', 'ix = [0 | _.indexes]\n[0, 1]\n% ix']) {
    assert.throws(() => run(src), /^Error: Line 1, col \d+: The frame has no pip count, so "%\.indexes" is an error/, src);
  }
  // _.duration is the time of the operand; %.duration stays the frame duration.
  assert.deepEqual(strs('len = _, [r | _.duration], [7 | %.duration]\n%.duration = 2\n[0, 1]\n% : 2\n% len'), ['[0, 1, 0, 1, r | 4, 7 | 2]']);
});

test('frame mark: a marked result has no negative time when the next operator reads it', () => {
  const src = '%.duration = 4\n[0, 1]\n!\n[5]\n';
  assert.deepEqual(strs('bk = _ , [0 | -1]\n' + src + '% bk t'), strs(src + '(% , [0 | -1]) t'));
  assert.deepEqual(strs('bk = _ * [0 | -1]\n' + src + '% bk , [9]'), strs(src + '% * [0 | -1] , [9]'));
});

test('frame mark: a fill on the frame keeps its exact trace', () => {
  const t = golden.crux_trace('[0, 1]\n% : | 4.5');
  const fill = t.sections[0].values.map(p => golden.crux_trace_frames(p).at(-1)).map(f => [f.op, f.exact, f.index, f.copy, f.cut]);
  assert.deepEqual(fill, [[':', true, 0, 0, undefined], [':', true, 1, 0, undefined], [':', true, 0, 1, undefined],
    [':', true, 1, 1, undefined], [':', true, 0, 2, true]]);
});
