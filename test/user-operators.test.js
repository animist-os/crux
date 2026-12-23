// User operators (14.0, docs/plans/user-operators.md): a definition with
// holes is called between two operands (X name Y) or after one (X name).
// Each example is checked against the substitution written out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import '../src/fold/trace.js';

const golden = globalThis.golden;
const I = golden._cruxInternals;
const SEEDS = ['u1', 'u2', 'u3', 'u4'];
const pips = (src, seed = 'u1', env) => {
  const old = golden.CRUX_SEED;
  golden.CRUX_SEED = seed;
  try {
    return golden.crux_interp(src, env).sections.map(s => s.values.map(p => [p.step, p.timeScale, p.tag ?? null, p.diad ?? null]));
  } finally { golden.CRUX_SEED = old; }
};
const steps = (src, env) => golden.crux_interp(src, env).sections.map(s => s.values.map(p => p.step));
// The call and the written form give the same pips under each seed.
const same = (call, written) => { for (const seed of SEEDS) assert.deepEqual(pips(call, seed), pips(written, seed), `${call}\n--- vs ---\n${written}`); };
const err = src => { try { golden.crux_interp(src); } catch (e) { return e.message; } return null; };

const WIN = 'win = _ p ([0...$ - 1] * [0..._.count - $])\n';

test('win is the windows form, on several mots and sizes', () => {
  for (const mot of ['[0...5]', '[3, 1, 4, 1, 5, 9, 2]', '([0, 1, 2, 4] . <x | 2, x, x | 1/2, r, x>)', '[7, 8]']) {
    for (const k of [1, 2, 3]) {
      same(`${WIN}run = ${mot}\nrun win ${k}`, `run = ${mot}\nrun p ([0...${k} - 1] * [0...run.count - ${k}])`);
    }
  }
  assert.deepEqual(steps(`${WIN}run = [0...5]\nrun win 3`), [[0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]]);
  // The left side is any expression.
  same(`${WIN}A = [0, 1]\nB = [0, 4]\n(B * A) win 2`, 'A = [0, 1]\nB = [0, 4]\nT = B * A\nT p ([0...1] * [0...T.count - 2])');
});

test('helper names give two values in one right operand (winr)', () => {
  const defs = 'size = $ p [0]\nreps = $ p [1]\nwinr = _ p (([0...size - 1] : reps) * [0..._.count - size])\n';
  same(`${defs}run = [0...5]\nrun winr [3, 2]`, 'run = [0...5]\nrun p (([0...2] : 2) * [0...run.count - 3])');
  assert.deepEqual(steps(`${defs}run = [0...5]\nrun winr [3, 2]`)[0].slice(0, 9), [0, 1, 2, 0, 1, 2, 1, 2, 3]);
});

test('a call with its right operand filled is postfix (win3)', () => {
  same(`${WIN}win3 = _ win 3\n[0...5] win3`, 'R = [0...5]\nR p ([0...2] * [0...R.count - 3])');
  assert.deepEqual(I.callSummary(`${WIN}win3 = _ win 3\n[0...5] win3`), ['(win _ 3)', '(win3 [0...5])']);
});

test('an operand reads the holes of the caller (outer)', () => {
  assert.deepEqual(steps('first = _ p [0]\npair = _, $\nouter = [9] pair first\n[4, 5] outer'), [[9, 4]]);
});

test('an operand keeps its nested structure: _ . $ is the written dot', () => {
  same('shape = _ . $\n[0...9] shape [[0, 0], [0, 0, 0, 0], 0, 0]', '[0...9] . [[0, 0], [0, 0, 0, 0], 0, 0]');
  same('shape = _ . $\nB = [[0, 0], [0, 0, 0, 0], 0, 0]\n[0...9] shape B', 'B = [[0, 0], [0, 0, 0, 0], 0, 0]\n[0...9] . B');
});

test('properties of an operand: _.count, _.duration, _.indexes, $.count', () => {
  same('cnt = [_.count, $.count]\nc2 = _ * [0], cnt\n[4, 5, 6] c2 [1, 2]', 'X = [4, 5, 6]\nX * [0], [3, 2]');
  same('ix = _ p _.indexes\n[5, 6, 7] ix', '[5, 6, 7] p [0, 1, 2]');
  same('du = [0 | _.duration]\nd2 = _, du\n[1 | 2, 2] d2', '[1 | 2, 2], [0 | 3]');
  same('mm = _ * [$.duration]\n[0] mm [1 | 2, 1]', '[0] * [3]');
});

test('$ in a mot stands where a name can: ranges, arithmetic, curlies, [$]', () => {
  same('up = _, [0...$ - 1]\n[9] up 3', '[9], [0...2]');
  same('up = _, [$ * 2, $ | 2]\n[9] up 3', '[9], [6, 3 | 2]');
  same('up = _, [{$, $}]\n[9] up 3', '[9], [3]');
  same('up = _, [$]\n[9] up [1, 2]', 'Q = [1, 2]\n[9], [Q]');
  same('up = _, [$ & 4]\n[9] up 0', '[9], [0 & 4]');
  same('up = _, ([$] * [0, 1])\n[9] up 3', '[9], ([3] * [0, 1])');
});

test('the precedence of calls', () => {
  const defs = `${WIN}nb = _ * [0, 1, 0]\nA = [0, 1, 2, 3]\nB = [5]\nC = [9]\n`;
  const g = src => I.callSummary(defs + src);
  assert.deepEqual(g('A nb win 3'), ['(win (nb A) 3)']);
  assert.deepEqual(g('A nb t'), ['(t (nb A))']);
  assert.deepEqual(g('A win B t'), ['(win A (t B))']);
  assert.deepEqual(g('A win 3 * B'), ['(* (win A 3) B)']);
  assert.deepEqual(g('A z B win 3, C'), ['(win B 3)']);
  same(defs + 'A nb win 3', defs + 'T = A * [0, 1, 0]\nT p ([0...2] * [0...T.count - 3])');
  same(defs + '(A d) nb', defs + '(A d) * [0, 1, 0]');
  same(defs + 'A * B nb', defs + '(A * B) * [0, 1, 0]');
  // A name after d or a is its argument, as before.
  same('cnt = 1\nnb = _ * [0, 1, 0]\n[0, 2] a cnt', 'cnt = 1\n[0, 2] a 1');
  // Mot arithmetic keeps its two readings.
  assert.deepEqual(steps('A = [3]\n[A * 2, A * [2]]'), [[6, 5]]);
  same(`${defs}[(A win 2), 9]`, `${defs}[(A p ([0...1] * [0...A.count - 2])), 9]`);
  // A property read is an operand before a name is a call word.
  same(`${WIN}food = [1, 2, 3]\n[0...5] win food.count`, '[0...5] p ([0...2] * [0...3])');
  same('pair = _, $\n[1] pair r', '[1], r');
  same('count = _ * [2]\n[1] count', '[1] * [2]');
});

test('free holes: postfix, binary, helpers', () => {
  const defs = 'size = $ p [0]\ntake = _ p size\npost = _, size\n';
  same(`${defs}[5, 6, 7] take [2, 9]`, '[5, 6, 7] p [2]');
  same(`${defs}[5] post [7, 8]`, '[5], [7]');
  assert.match(err(`${defs}[5] post`), /"post" takes a right operand, as in "X post 3"/);
  assert.match(err(`${defs}[5] size`), /"size" has \$ but no _, so it cannot be called: it is a helper/);
  assert.match(err('beat = [1]\n[0] beat'), /"beat" stands where an operator goes, but its definition has no _/);
  assert.match(err('[0] wow 2'), /"wow" stands where an operator goes, but no name "wow" is defined above/);
  assert.match(err('[0] p [$]'), /"\$" is the right operand of a user operator, and no call fills it here/);
  assert.match(err('size = $ p [0]\n[0] p size'), /"\$" is the right operand of a user operator/);
  assert.match(err('nb = _ * [0, 1]\n[1] nb [2]'), /"nb" takes no right operand, so "\[2\]" after "\[1\] nb" has no operator before it/);
});

test('the shape of a call is fixed where it is written', () => {
  assert.match(err('op = _\nwrap = _ op\nop = _, $\n[1] wrap'),
    /^Line 2, col 10: "op" took no right operand where "wrap" calls it, but it takes a right operand now\.[^]*In the body of "wrap" \(defined at line 2, col 1\), called at line 4, col 5\./);
  // A name in its own definition means its earlier value, in a call too.
  assert.deepEqual(steps('op = _\nop = (_ op), [7]\n[2] op'), [[2, 7]]);
});

test('an error in a body names the call', () => {
  assert.match(err('nb = _ * [0, 1, 0]\n(B * A) nb'), /undeclared identifier: B\nIn the body of "nb" \(defined at line 1, col 1\), called at line 2, col 9\./);
  assert.match(err('bad = _ p QQ\ntwo = _ bad\n[1] two'), /undeclared identifier: QQ\nIn the body of "bad" \(defined at line 1, col 1\), called at line 2, col 9\.\nIn the body of "two" \(defined at line 2, col 1\), called at line 3, col 5\./);
});

test('locks: one record per locked definition, one per operand of a call', () => {
  for (const seed of SEEDS) {
    // The middle note is the same in both calls; each call repeats its own outer note.
    const [r] = pips('op = _, [{0, 1}], _\n[{10, 11}] op, [{20, 21}] op', seed);
    assert.equal(r[1][0], r[4][0]);
    assert.equal(r[0][0], r[2][0]);
    assert.equal(r[3][0], r[5][0]);
    // An operand chooses once for the call.
    const [t] = pips('twice = _, _\n[{0...99}] twice', seed);
    assert.equal(t[0][0], t[1][0]);
    // = replays the same choices at every call; ?= chooses again.
    const [s] = pips('shove = _ * [{0...7}]\n[0] shove, [10] shove', seed);
    assert.equal(s[1][0] - s[0][0], 10);
  }
  const moves = SEEDS.map(seed => { const [u] = pips('shove ?= _ * [{0...99}]\n[0] shove, [0] shove, [0] shove, [0] shove', seed); return new Set(u.map(p => p[0])).size; });
  assert.ok(moves.some(n => n > 1), 'a ?= operator chooses again');
  // A locked helper inside a ?= operator keeps its record.
  for (const seed of SEEDS) {
    const [h] = pips('jit = [{0...99}]\nshake ?= _ * jit, [{0...99}]\n[0] shake, [0] shake', seed);
    assert.equal(h[0][0], h[2][0]);
  }
  // An operand that is a locked name keeps the record of that name.
  for (const seed of SEEDS) {
    const [k] = pips('N = [{0...99}]\ntwice = _, _\nN twice, N', seed);
    assert.equal(k[0][0], k[2][0]);
  }
  // := with a hole acts as =.
  assert.deepEqual(steps('hold := _\n[1, 2]\n_, hold'), [[1, 2, 1, 2]]);
});

test('calls in a _ op, on each voice', () => {
  same(`${WIN}[0...4]\n!\n[3, 4, 5]\n_ win 2`, '[0...4]\n!\n[3, 4, 5]\n_ p ([0...1] * [0..._.count - 2])');
  same('nb = _ * [0, 1, 0]\n[1, 2]\n!\n[5]\n_ nb', '[1, 2]\n!\n[5]\n_ * [0, 1, 0]');
});

test('an operator from a host prelude (seedEnv)', () => {
  const prelude = golden.crux_env(WIN + 'nb = _ * [0, 1, 0]');
  assert.deepEqual(steps('[0...5] win 3', prelude), [[0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]]);
  const t = golden.crux_trace('[0, 2] nb', { seedEnv: prelude });
  assert.deepEqual(t.sections[0].values.map(p => p.step), [0, 2, 1, 3, 0, 2]);
  assert.deepEqual(golden.CruxWarnings('[0...5] win 3\n[1]', prelude).map(w => w.kind), []);
  assert.deepEqual(golden.CruxSectionRanges('[0...5] win 3\n!\n[1] nb', prelude).map(r => r.voice), [1, 2]);
  assert.throws(() => golden.parse('[0...5] win 3'), /"win" stands where an operator goes, but no name "win" is defined above/);
  // A local name shadows the prelude's.
  assert.deepEqual(steps('nb = _, [7]\n[1] nb', prelude), [[1, 7]]);
  // A layered crux_env keeps the operators.
  const more = golden.crux_env('nb2 = _ nb', prelude);
  assert.deepEqual(steps('[1] nb2', more), [[1, 2, 1]]);
});

test('calls in @ entries: the target is _, as a mot', () => {
  const defs = `${WIN}nb = _ * [0, 1, 0]\nR = [0, 1, 4, 3]\n`;
  same(defs + 'R @ [@1 nb]', 'R = [0, 1, 4, 3]\nR @ [@1 * [0, 1, 0]]');
  same(defs + 'R @ [@1 nb * [0, 7]]', 'R = [0, 1, 4, 3]\nR @ [@1 * [0, 1, 0] * [0, 7]]');
  same(defs + 'R @ [@1 nb * 2]', 'R = [0, 1, 4, 3]\nR @ [@1 * [0, 1, 0] * [2]]');
  same(defs + 'R @ [@0...2 win 2]', 'R = [0, 1, 4, 3]\nR @ [@0...2 p ([0...1] * [0...1])]');
  same(defs + 'R @ [@1 nb win 2]', 'R = [0, 1, 4, 3]\nR @ [@1 * [0, 1, 0] p ([0...1] * [0...1])]');
  same(defs + 'R @ [@-1 nb, @0 nb]', 'R = [0, 1, 4, 3]\nR @ [@-1 * [0, 1, 0], @0 * [0, 1, 0]]');
  // A closed name still replaces the target.
  same('A = [7]\nbeat = [5]\n[1, 2, 3] @ [@1 A, @2 beat * [2]]', '[1, 2, 3] @ [@1 [7], @2 [5] * [2]]');
  // The replace by the voice is written [keep] from 14.0.
  same('keep = _\n[1, 2, 3]\n_ @ [@1 [keep]]', '[1, 2, 3]\n_ @ [@1 [_ p [0, 1, 2]]]'.replace('[_ p [0, 1, 2]]', '[1, 2, 3]'));
  assert.deepEqual(steps('keep = _\n[1, 2, 3]\n_ @ [@1 keep]'), [[1, 2, 3]]);
  assert.match(err(defs + 'R @ [@1 nb | 2]'), /at-index entry "@1 nb \| 2": "nb" is a user operator, so the entry calls it on @1, and "\| 2" cannot follow the call here\. To put the value of nb in place of the pip, write "@1 \[nb\]"/);
  assert.match(err(defs + 'R @ [@1 win]'), /at-index entry "@1 win": "win" takes a right operand, as in "@1 win 2"/);
});

test('a statement with a free _ is a _ op', () => {
  same('w = _ * [0, 7]\n[1]\n!\n[2]\nw', '[1]\n!\n[2]\n_ * [0, 7]');
  same(`${WIN}win3 = _ win 3\n[0...5]\n!\n[3, 4, 5, 6]\nwin3`, '[0...5]\n!\n[3, 4, 5, 6]\n_ p ([0...2] * [0..._.count - 3])');
  same(`${WIN}[0...5]\n_ win 3`, '[0...5]\n_ p ([0...2] * [0..._.count - 3])');
  // A _ op adds no voice.
  assert.deepEqual(golden.CruxSectionRanges('w = _ * [0, 7]\n[1]\n!\nw').map(r => r.voice), [1, null]);
  assert.match(err('[1]\n% * [0]\nw = _ * [2]\nw'), /This _ op is written after a frame op/);
});

test('a call in a mot stands in parentheses', () => {
  assert.match(err(`${WIN}A = [0, 1, 2]\n[A win 2, 9]`), /Inside a mot, a call stands in parentheses: write "\(A win 2\)" for "A win 2"/);
  same(`${WIN}A = [0, 1, 2]\n[(A win 2), 9]`, 'A = [0, 1, 2]\n[(A p ([0...1] * [0...1])), 9]');
});

test('the source helpers read programs with calls', () => {
  const src = `${WIN}nb = _ * [0, 1 | 2, 0]\nA = [0, 1, 2, 3]\nA nb win 3`;
  const info = golden.CruxProgramInfo(src);
  assert.equal(typeof info.pip_depth, 'number');
  assert.ok(golden.computeMotDepthsFromRoot(src).length > 0);
  assert.equal(typeof golden.computeHeightFromLeaves(src), 'number');
  assert.ok(Array.isArray(golden.findNumericValueIndicesAtDepth(src, 0)));
  assert.ok(golden.findAllPipsWithPositions(src).length > 0);
  assert.ok(golden.findAllTimescaleIndices(src).length > 0);
  assert.deepEqual(golden.CruxWarnings(src), []);
  const r = golden.crux_interp(src);
  assert.equal(typeof r.pip_depth, 'number');
  const t = golden.crux_trace(src);
  assert.deepEqual(t.sections[0].values.map(p => p.step), r.sections[0].values.map(p => p.step));
});

// Review of PR 3 (2026-12-11).

test('reading an operand twice replays the choices of the calls inside it', () => {
  for (const seed of SEEDS) {
    const [r] = pips('hold = _\ntwice = _, _\n([{0...99}] hold) twice', seed);
    assert.equal(r[0][0], r[1][0], seed);
  }
  // A separate evaluation of the whole call still chooses again.
  same('hold = _\n([{0...99}] hold) * [0, 0, 0, 0]', '[{0...99}] * [0, 0, 0, 0]');
});

test('the dot reads a named operand in the caller scope and inside the operand lock', () => {
  assert.deepEqual(steps('mask = [_.count]\nshape = _ . $\nouter = [0] shape mask\n[1, 2, 3] outer'), [[3]]);
  for (const seed of SEEDS) {
    const [r] = pips('mask ?= [{0...99}]\nshape ?= (_ . $), (_ . $)\n[0] shape mask', seed);
    assert.equal(r[0][0], r[1][0], seed);
  }
});

test('a previous self reached through a call is not recursion', () => {
  assert.deepEqual(steps('op = _\nwrap = _ op\nwrap = (_ wrap), [7]\nop = _ wrap\n[2] op'), [[2, 7]]);
});

test('a frame statement with a name defined with _ is the error of 13.0, but a call fills the _ of its name', () => {
  assert.match(err('nb = _\n[1]\n% * nb'), /A statement cannot have both _ and % as operands, or a name defined with _ and a % operand/);
  // A call fills _, so the frame op runs (14.0): @0 nb calls nb on [8].
  assert.deepEqual(steps('nb = _\n[1]\n% * ([8] @ [@0 nb])'), [[9]]);
});

test('a defined one-letter name is the right operand of a binary call', () => {
  for (const letter of ['a', 'd', 'k', 'p', 't', 'z']) {
    assert.deepEqual(steps(`pair = _, $\n${letter} = [7]\n[1] pair ${letter}`), [[1, 7]], letter);
  }
  same('pair = _, $\n[1] pair r', '[1], <r>');
});

test('a helper in an @ entry is the helper error', () => {
  assert.match(err('hh = $\nop = _, ([0] @ [@0 hh])\n[1] op 7'), /"hh" has \$ but no _, so it cannot be called: it is a helper/);
});

test('a name glued to an @ target keeps the replace reading', () => {
  assert.deepEqual(steps('hi = _\n[1, 2]\n_ @ [@1hi]'), [[1, 1, 2]]);
});

test('holes worked out at run time do not change the host binding', () => {
  const env = golden.crux_env('helper = _\nop = helper');
  delete env.get('op').holes;
  assert.deepEqual(steps('[3] op', env), [[3]]);
  assert.equal('holes' in env.get('op'), false);
  const other = new Map(env);
  other.set('helper', golden.crux_env('helper = _, $').get('helper'));
  assert.deepEqual(steps('[3] op [4]', other), [[3, 4]]);
});

test('errors point at the right place', () => {
  assert.match(err('nb = _\n[1] nb\n[3'), /^Line 3, col 3:/);
  assert.match(err('op = _; wrap = _ op; op = _, $; [1] wrap'), /^Line 1, col 18: "op" took no right operand where "wrap" calls it[^]*In the body of "wrap" \(defined at line 1, col 9\), called at line 1, col 37\./);
});

test('messages near a user operator', () => {
  assert.match(err('A = _; [1] A'), /a user operator's name has two or more characters, so "A" cannot be called/);
  assert.match(err('nb = _; [1]nb'), /A call word needs a space before it: write "\[1\] nb", not "\[1\]nb"\./);
  assert.match(err('A = [3]; A $'), /"\$" is the right operand of a user operator, and an operator is missing before it/);
  assert.match(err('nb = _; [1 nb]'), /Inside a mot, a call stands in parentheses: write "\(1 nb\)"/);
});

test('a statement that uses a name with a free _ is a _ op (for the CHANGELOG)', () => {
  // 13.0 gave [8] and [9]: the entry @9 is out of range. In 14.0 the
  // statement uses nb, which has a free _, so it runs as a _ op on [8].
  assert.deepEqual(steps('nb = _\n[8]\n!\n[9] @ [@9 * nb]'), [[9]]);
});

// ---- PR 4: trace, fold, cost (14.0) ----

const CALL_PROGRAMS = [
  `${WIN}run = [0...5]\nrun win 3`,
  `${WIN}win3 = _ win 3\n[0...5] win3`,
  'size = $ p [0]\nreps = $ p [1]\nwinr = _ p (([0...size - 1] : reps) * [0..._.count - size])\nrun = [0...5]\nrun winr [3, 2]',
  'first = _ p [0]\npair = _, $\nouter = [9] pair first\n[4, 5] outer',
  'twice = _, _\n[4] twice',
  'twice = _, _\n[{0...99}] twice, [{0, 1 | 2}] twice',
  'op = _, [{0, 1}], _\n[{10, 11}] op, [{20, 21}] op',
  'shove ?= _ * [{0...7}]\n[0] shove, [10] shove',
  'shape = _ . $\n[0...9] shape [[0, 0], [0, 0, 0, 0], 0, 0]',
  'op = _\nop = (_ op), [7]\n[2] op',
  `${WIN}nb = _ * [0, 1, 0]\nR = [0, 1, 4, 3]\nR @ [@1 nb, @2 nb * [0, 7]], R @ [@0...2 win 2]`,
  `${WIN}[0...4]\n!\n[3, 4, 5]\n_ win 2`,
  'w = _ * [0, 7]\n[1]\n!\n[2]\nw',
  'nb = _ * [0, 1, 0]; A = [0, 1] . <x, x | 2, r>; A nb t, (A d) nb',
];

test('the trace of a program with calls gives the pips of the run, with origins in the source', () => {
  const check = (src, seedEnv) => {
    for (const seed of SEEDS) {
      const old = golden.CRUX_SEED;
      golden.CRUX_SEED = seed;
      try {
        const run = golden.crux_interp(src, seedEnv);
        const t = golden.crux_trace(src, seedEnv ? { seedEnv } : undefined);
        const shape = r => r.sections.map(s => s.values.map(p => [p.step, p.timeScale, p.tag ?? null]));
        assert.deepEqual(shape(t), shape(run), `${src} ${seed}`);
        for (const p of t.sections.flatMap(s => s.values)) {
          for (const f of golden.crux_trace_frames(p)) {
            if (f.pos === undefined || f.pos === null) {
              // A pip chosen from a curly of pips has no literal place (as in 13.0).
              if (f.kind === 'ref') assert.ok(f.external, `${src}: ${f.kind} with no place`);
              continue;
            }
            assert.ok(f.pos >= 0 && f.pos < src.length, `${src}: ${f.kind} at ${f.pos}`);
          }
        }
      } finally { golden.CRUX_SEED = old; }
    }
  };
  for (const src of CALL_PROGRAMS) check(src);
  const prelude = golden.crux_env(WIN + 'nb = _ * [0, 1, 0]\nhold = _ nb');
  for (const src of ['[0...5] win 3', '[0, 2] nb', '[1] hold, [5] nb win 2']) check(src, prelude);
});

test('a call is a use of a definition in the trace; each read of an operand is a use', () => {
  const t = golden.crux_trace('twice = _, _\n[4] twice');
  const chains = t.sections[0].values.map(p => golden.crux_trace_frames(p));
  for (const fr of chains) {
    assert.equal(fr[0].kind, 'lit');
    assert.equal(fr[0].pos, 14);
    const call = fr.at(-1);
    assert.deepEqual([call.kind, call.name, call.call, call.pos], ['ref', 'twice', true, 17]);
  }
  const reads = chains.map(fr => fr.find(f => f.op === '_'));
  assert.notEqual(reads[0].use, reads[1].use);
  assert.equal(chains[0].at(-1).use, chains[1].at(-1).use);
  // A call in a prelude has no place in the traced source.
  const prelude = golden.crux_env('hold = _ * [0]\nnb = _ hold');
  const p = golden.crux_trace('[3] nb', { seedEnv: prelude }).sections[0].values[0];
  const refs = golden.crux_trace_frames(p).filter(f => f.kind === 'ref');
  assert.deepEqual(refs.map(f => [f.name, f.pos, !!f.external]), [['hold', null, true], ['nb', 4, false]]);
});

test('the fold shows a call as a reference to its definition, over its operands', async () => {
  const { foldModel } = await import('../src/fold/model.js');
  const brief = i => [i.kind, i.name ?? null, (i.children || []).map(brief)];
  const m = foldModel(golden.crux_trace(`${WIN}run = [0...3]\nrun win 3`));
  assert.deepEqual(m.instances.map(brief), [['voice', null, [['ref', 'win', [['op', null, [['ref', 'run', [['lit', null, []]]]]]]]]]]);
  const twice = foldModel(golden.crux_trace('twice = _, _\n[4] twice'));
  assert.deepEqual(twice.notes.map(n => n.owner), ['twice', 'twice']);
  // The fold still refuses an unseeded random choice.
  assert.throws(() => foldModel(golden.crux_trace('twice = _, _\n[{1, 2}] twice')), /seed/);
});

test('cost: holes, calls, and the sign of a number after a name', async () => {
  const { programBits } = await import('../src/refactor/cost.js');
  const b = src => programBits(src);
  assert.deepEqual(b('op = _ * $\n[2] op -3').breakdown, { numbers: 8, names: 2, operators: 12, structure: 3, durations: 0, rests: 0, keys: 0 });
  // Inside a mot "-3" after a name is a subtraction.
  assert.deepEqual(b('P = [1]\n[P -3]').breakdown, { numbers: 6, names: 2, operators: 4, structure: 5, durations: 0, rests: 0, keys: 0 });
  // A _ op and a frame op cost their hole as an operator symbol.
  assert.deepEqual(b('[1, 2]\n_ * [0, 7]').breakdown, { numbers: 13, names: 0, operators: 8, structure: 6, durations: 0, rests: 0, keys: 0 });
  assert.deepEqual(b('[1, 2]\n% * [0, 7]').breakdown, { numbers: 13, names: 0, operators: 8, structure: 6, durations: 0, rests: 0, keys: 0 });
  // The definition is paid once; three calls cost less than three written windows.
  const mots = 'A = [0, 2, 4, 5, 7]\nB = [1, 3, 5]\nC = [7, 5, 4, 2, 0, 1]\n';
  const calls = b(`${WIN}${mots}A win 3, B win 2, C win 4`);
  const written = b(`${mots}A p ([0...3 - 1] * [0...A.count - 3]), B p ([0...2 - 1] * [0...B.count - 2]), C p ([0...4 - 1] * [0...C.count - 4])`);
  assert.deepEqual({ ...calls.breakdown, names: Number(calls.breakdown.names.toFixed(6)) }, { numbers: 78, names: Number((10 * Math.log2(5)).toFixed(6)), operators: 44, structure: 29, durations: 0, rests: 0, keys: 0 });
  assert.equal(written.bits, 242);
  assert.ok(calls.bits < written.bits);
  // ';' ends a statement, as a newline does.
  assert.deepEqual(b('op = _ * $; [2] op -3'), b('op = _ * $\n[2] op -3'));
});

test('the fold entry points pass the host prelude on to the trace', async () => {
  await import('../src/fold/model.js');
  await import('../src/fold/metrics.js');
  await import('../src/fold/tiers.js');
  const prelude = golden.crux_env(WIN + 'nb = _ * [0, 1, 0]');
  const old = golden.CRUX_SEED;
  golden.CRUX_SEED = 'u1';
  try {
    for (const src of ['[0, 2] nb', 'A = [0...5] win 3\nA nb']) {
      assert.doesNotThrow(() => golden.crux_fold(src, { seedEnv: prelude }), src);
      assert.doesNotThrow(() => golden.crux_program_metrics(src, { seedEnv: prelude }), src);
      assert.doesNotThrow(() => golden.crux_program_tiers(src, { seedEnv: prelude }), src);
      assert.throws(() => golden.crux_fold(src), src);
    }
  } finally { golden.CRUX_SEED = old; }
});

test('the fold tools read a program with calls', async () => {
  const { programMetrics } = await import('../src/fold/metrics.js');
  const { programTiers } = await import('../src/fold/tiers.js');
  const { foldModel } = await import('../src/fold/model.js');
  const { programBits } = await import('../src/refactor/cost.js');
  const old = golden.CRUX_SEED;
  golden.CRUX_SEED = 'u1';
  try {
    for (const src of CALL_PROGRAMS.filter(s => !/\{/.test(s))) {
      assert.doesNotThrow(() => programMetrics(src), src);
      assert.doesNotThrow(() => programTiers(src), src);
      assert.doesNotThrow(() => foldModel(golden.crux_trace(src)), src);
      assert.doesNotThrow(() => programBits(src), src);
    }
  } finally { golden.CRUX_SEED = old; }
});

// 15.2.1: the operands of a call inside a locked name keep their records from
// one use of the name to the next.
test('a locked name replays the choices made in the operands of its calls', () => {
  const up = 'up ?= [0], _ * [{0...9}]\n';
  const programs = {
    'a chain': `${up}w = [0] up up up\nw\n!\nw\n!\nw`,
    'a choice on the right': 'mv ?= _ * $\nw = [0] mv [{0...9}] mv [{0...9}]\nw\n!\nw',
    'a locked name in a locked name': `${up}a1 = [0] up up\nw = a1 up up, a1\nw\n!\nw`,
    'the inner name, used outside too': `${up}a1 = [0] up up\nw = a1, [99]\nw\n!\na1, [99]`,
    'through an unlocked name': `${up}a1 ?= [0] up up\nw = a1, a1\nw\n!\nw`,
    'in the body of a locked operator': `${up}op = _, ([0] up up)\n[5] op\n!\n[5] op`,
    'under a repeat': `${up}w = ([0] up up) : 3\nw\n!\nw`,
    'in an @ entry': `${up}w = [0, 1, 2] @ [@1 up up]\nw\n!\nw`,
    'in a mot': `${up}w = [0, ([0] up up), 3]\nw\n!\nw`,
  };
  for (const [name, src] of Object.entries(programs)) {
    for (const seed of SEEDS) {
      const voices = pips(src, seed);
      for (const v of voices) assert.deepEqual(v, voices[0], `${name}, seed ${seed}`);
    }
  }
  // The same in a frame op, for two uses and for two voices.
  for (const seed of SEEDS) {
    const voices = pips(`${up}w = [0] up up\n[0, 0]\n!\n[0, 0]\n!\n% * w, % * w`, seed);
    assert.deepEqual(voices[1], voices[0], seed);
    const half = voices[0].length / 2;
    assert.deepEqual(voices[0].slice(half), voices[0].slice(0, half), seed);
  }
  // What chose again before still does.
  const varies = (src, f) => SEEDS.some(seed => { const v = pips(src, seed); return JSON.stringify(f(v)[0]) !== JSON.stringify(f(v)[1]); });
  assert.ok(varies(`${up}w ?= [0] up up\nw\n!\nw`, v => v), 'two uses of a ?= name');
  assert.ok(varies(`${up}w = ([0] up up) : 2\nw`, ([v]) => [v.slice(0, 3), v.slice(3)]), 'two passes in one use');
});
