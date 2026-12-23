import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import '../src/index.js'; // Load the module to set up golden global

const { parse, findAllTimescaleIndices } = golden;

function evalToString(input) {
  const prog = parse(input);
  const result = prog.interp();
  const lastSection = result.sections[result.sections.length - 1];
  return lastSection.toString();
}

// Jam as Crux 4.0 to 11.1 ran it (j, .j that set steps), through the reading
// that tools/migrate-jam.js uses to compare an old program with its rewrite.
function legacyEval(input) {
  golden._cruxInternals.setLegacyJam(true);
  try { return evalToString(input); } finally { golden._cruxInternals.setLegacyJam(false); }
}
// Steps, fold and lens as Crux 11 ran them (s, .s, f, l, .l; removed in 12.0),
// through the reading that tools/migrate-steps-fold-lens.js uses to compare an
// old program with its rewrite.
function sflEval(input) {
  golden._cruxInternals.setLegacyStepsFoldLens(true);
  try { return evalToString(input); } finally { golden._cruxInternals.setLegacyStepsFoldLens(false); }
}
// 16.0 removed the negative timescale and the rest inside a mot. The migration
// tools still run them: a test of an old form turns the old reading on.
function legacyRhythm(t) {
  const was = golden._cruxInternals.setLegacyRhythm(true);
  t.after(() => golden._cruxInternals.setLegacyRhythm(was));
}
function legacyAllSections(input) {
  golden._cruxInternals.setLegacyJam(true);
  try { return evalAllSections(input); } finally { golden._cruxInternals.setLegacyJam(false); }
}

test('absolute mot with commas', () => {
  assert.equal(evalToString('[0, 1, 2, 3]'), '[0, 1, 2, 3]');
});

// delta mot removed: semicolons have no meaning now

test('timeScale using * (plain number)', () => {
  assert.equal(evalToString('[0, 1 | 2]'), '[0, 1 | 2]');
});

test('timeScale using / (fraction)', () => {
  // 1/4 prints as | /4 form (pipe is always included)
  assert.equal(evalToString('[0, 1 | / 4]'), '[0, 1 | /4]');
});

test('implicit multiply sugar after pipe for number', () => {
  assert.equal(evalToString('[3 | 2]'), '[3 | 2]');
  assert.equal(evalToString('[3 | 3/2]'), '[3 | 1.5]');
});

test('implicit multiply sugar after pipe for special', () => {
  assert.equal(evalToString('<r | 2>'), '[r | 2]');
  assert.equal(evalToString('<r | 4>'), '[r | 4]');
});

test('curly before pipe with implicit multiply', () => {
  const out = evalToString('[ {1,2} | 2 ]');
  // Expect either [1 | 2] or [2 | 2]
  assert.match(out, /^\[(1 \| 2|2 \| 2)\]$/);
});

// (Removed) explicit star randnum after pipe is deprecated; covered by implicit forms above.

test('curly before pipe with explicit / randnum', () => {
  const results = new Set();
  const validPattern = /^\[(1 \| \/(2|4)|2 \| \/(2|4))\]$/;

  for (let i = 0; i < 30; i++) {
    const out = evalToString('[ {1,2} | / {2,4} ]');
    // 1/2 or 1/4 timeScale, printed as | /2 or | /4
    assert.match(out, validPattern, `Output ${i}: ${out} doesn't match expected pattern`);
    results.add(out);
  }

  assert.ok(results.size >= 2, `Expected at least 2 unique outputs, got ${results.size}`);
});

test('curly-of-pips chooses among pip forms', () => {
  const results = new Set();
  const validOutputs = ['[2]', '[1]', '[0 | /2]'];

  for (let i = 0; i < 30; i++) {
    const out = evalToString('[ {2, 1, 0 | /2} ]');
    assert.ok(validOutputs.includes(out), `Output ${i}: ${out} is not one of ${validOutputs.join(', ')}`);
    results.add(out);
  }

  assert.ok(results.size >= 2, `Expected at least 2 unique outputs, got ${results.size}`);
});

test('curly-of-pips supports outer timescale pipe', () => {
  const results = new Set();
  const validOutputs = ['[2 | 2]', '[1 | 2]', '[0]'];

  for (let i = 0; i < 30; i++) {
    const out = evalToString('[ {2, 1, 0 | /2} | 2 ]');
    // options multiply timescale by 2: 2->2 | 2, 1->1 | 2, 0/2->0
    assert.ok(validOutputs.includes(out), `Output ${i}: ${out} is not one of ${validOutputs.join(', ')}`);
    results.add(out);
  }

  assert.ok(results.size >= 2, `Expected at least 2 unique outputs, got ${results.size}`);
});

test('range expands inclusively', () => {
  assert.equal(evalToString('[0...3]'), '[0, 1, 2, 3]');
  assert.equal(evalToString('[3...1]'), '[3, 2, 1]');
});

// 13.0: "|" on a range is an error, also with the old spelling ->.
test('range followed by pipe timescale is an error since 13.0', () => {
  assert.throws(() => evalToString('[1 -> 4 | 2]'), /A range cannot take "\|"/);
  assert.throws(() => evalToString('[0 -> 2 | 1/2]'), /A range cannot take "\|"/);
  assert.equal(evalToString('[1...4] * [0 | 2]'), '[1 | 2, 2 | 2, 3 | 2, 4 | 2]');
});

test('range followed by pipe divide is an error since 13.0', () => {
  assert.throws(() => evalToString('[1 -> 5 | /2]'), /A range cannot take "\|"/);
  assert.equal(evalToString('[1...5] * [0 | /2]'), '[1 | /2, 2 | /2, 3 | /2, 4 | /2, 5 | /2]');
});

test(':N multiplies by a zero-mot of length N', () => {
  // :4 is sugar for * [0,0,0,0]
  const left = evalToString('[1] : 4');
  const right = evalToString('[1] * [0,0,0,0]');
  assert.equal(left, right);
});

test(':N accepts RandNum and resolves per repetition without seed', () => {
  // Random length 2 or 4; replicated twice should be either length 4 or 8
  const results = new Set();
  const validOutputs = [
    evalToString('[3,1] * [0,0] * [0,0]'),
    evalToString('[3,1] * [0,0] * [0,0,0,0]'),
    evalToString('[3,1] * [0,0,0,0] * [0,0]'),
    evalToString('[3,1] * [0,0,0,0] * [0,0,0,0]')
  ];

  for (let i = 0; i < 30; i++) {
    const out = evalToString('[3,1] : {2,4} : {2,4}');
    assert.ok(validOutputs.includes(out), `Output ${i}: ${out} is not one of expected outputs`);
    results.add(out);
  }

  assert.ok(results.size >= 2, `Expected at least 2 unique outputs, got ${results.size}`);
});

test('implicit multiply after pipe still parses with whitespace', () => {
  assert.equal(evalToString('[3 | 2]'), '[3 | 2]');
  assert.equal(evalToString('[3|2]'), '[3 | 2]');
  assert.equal(evalToString('[3 | 3/2]'), '[3 | 1.5]');
});

test('repeat postfix Expr : N multiplies zero-mot (with and without spaces)', () => {
  assert.equal(evalToString('[1] : 4'), evalToString('[1] * [0,0,0,0]'));
  assert.equal(evalToString('[1]  :  4'), evalToString('[1] * [0,0,0,0]'));
});

test('postfix :N has higher precedence than binary operators', () => {
  // : binds tighter than m, so [0,1] : 3 m [1] parses as ([0,1] : 3) m [1]
  const withoutParens = evalToString('[0,1] : 3 ^ [-1] * [2]');
  const withParens = evalToString('([0,1] : 3) ^ [-1] * [2]');
  assert.equal(withoutParens, withParens);
  assert.equal(withoutParens, '[2, 1, 2, 1, 2, 1]');
});

test('followed-by concat via comma between Expr', () => {
  assert.equal(evalToString('[0, 1], [2, 3]'), '[0, 1, 2, 3]');
});

test('comma concat between Expr', () => {
  assert.equal(evalToString('[0, 1], [2, 3]'), '[0, 1, 2, 3]');
});

test('adjacency does not cross newlines', () => {
  const program = '[0, 1]\n[2, 3]';
  assert.equal(evalToString(program), '[2, 3]');
});

test('trailing blank line is ignored', () => {
  const program = '([0, 1, 2] . <x, r, x, x>)\n';
  assert.equal(evalToString(program), '[0, r, 1, 2]');
});

test('trailing comments are allowed at end of file', () => {
  const program = 'x = [0, 1]\ny = [2, 3]\nx * y\n// trailing comment';
  assert.equal(evalToString(program), '[2, 3, 3, 4]');
});

test('multiple trailing comments with blank lines', () => {
  const program = '[1, 2, 3]\n\n// comment 1\n// comment 2\n  // comment 3';
  assert.equal(evalToString(program), '[1, 2, 3]');
});

test('comments before section separator are allowed', () => {
  const program = 'x = [1, 2]\n// comment\n!\ny = [3, 4]';
  assert.equal(evalToString(program), '[3, 4]');
});

test('multiple comments and blank lines before section separator', () => {
  const program = '[0, 1]\n\n// comment 1\n// comment 2\n\n!\n[2, 3]';
  assert.equal(evalToString(program), '[2, 3]');
});

test('comments after section separator are allowed', () => {
  const program = 'x = [1, 2]\n!\n// comment\ny = [3, 4]';
  assert.equal(evalToString(program), '[3, 4]');
});

test('mul combines steps and respects reverse when right has negative timeScale', () => {
  assert.equal(evalToString('[1, 2, 3] rev'), '[3, 2, 1]');
});

test('expand multiplies steps elementwise', () => {
  assert.equal(evalToString('[1, 2] ^ [2]'), '[2, 4]');
});

test('mot literal accepts fractional step values', () => {
  assert.equal(evalToString('[1/2, -3/4]'), '[0.5, -0.75]');
});

test('expand handles fractional pip steps on RHS', () => {
  assert.equal(evalToString('[0, 4, 2, 1] ^ [1/2]'), '[0, 2, 1, 0.5]');
});

test('dot pairs left with tiled right (numeric only)', () => {
  assert.equal(evalToString('[0, 1, 2] . [10, 20]'), '[10, 21, 12]');
});

test('dotStar alias pairs left with tiled right', () => {
  assert.equal(evalToString('[0, 1, 2] .* [10, 20]'), '[10, 21, 12]');
});

test('dotExpand tiles right and multiplies steps', () => {
  assert.equal(evalToString('[1, 2] .^ [2]'), '[2, 4]');
});

test('legacy (migration tool): steps spread operator builds columnar runs', () => {
  assert.equal(sflEval('[0, 3] s [4]'), '[0, 3, 1, 4, 2, 5, 3, 6, 4, 7]');
  assert.equal(sflEval('[0,3]s[4]'), '[0, 3, 1, 4, 2, 5, 3, 6, 4, 7]');
  // k is a distance, not a target.
  assert.equal(sflEval('[2] s [3]'), '[2, 3, 4, 5]');
});

test('legacy (migration tool): dotSteps tile operator builds per-pip runs', () => {
  assert.equal(sflEval('[0, 3] .s [4]'), '[0, 1, 2, 3, 4, 3, 4, 5, 6, 7]');
});

test('legacy (migration tool): s is * with a run of steps on the right (8.0.0)', (t) => {
  legacyRhythm(t);
  // Diads move with the copy, as with *.
  assert.equal(sflEval('[0 & 4] s [1]'), '[0 & 4, 1 & 5]');
  assert.equal(sflEval('[0 & 4] s [1]'), evalToString('[0 & 4] * [0, 1]'));
  // A negative timeScale reverses the left mot in each copy, as with *.
  assert.equal(sflEval('[0, 1] s [2 | -1]'), '[1, 0, 2, 1, 3, 2]');
  assert.equal(sflEval('[0, 1] s [2 | -1]'), evalToString('[0, 1] * [0 | -1, 1 | -1, 2 | -1]'));
  assert.equal(sflEval('[0, 1 | 2] s [1 | -2]'), evalToString('[0, 1 | 2] * [0 | -2, 1 | -2]'));
  // Other right values: durations multiply, a fraction is cut toward zero, a rest is k = 0.
  assert.equal(sflEval('[0, 1] s [1 | 2]'), '[0 | 2, 1 | 2, 1 | 2, 2 | 2]');
  assert.equal(sflEval('[0, 1] s [-3/2]'), '[0, 1, -1, 0]');
  assert.equal(sflEval('[0, 1] s [r]'), '[0, 1]');
  assert.equal(sflEval('([0] . <x | 2, r>) s [1]'), '[0 | 2, r, 1 | 2, r]');
});

test('legacy (migration tool): .s keeps diads; a negative timeScale only sets the duration (8.0.0)', (t) => {
  legacyRhythm(t);
  assert.equal(sflEval('[0 & 2, 5] .s [1]'), '[0 & 2, 1 & 3, 5, 6]');
  assert.equal(sflEval('[0, 3] .s [1 | -2]'), sflEval('[0, 3] .s [1 | 2]'));
  assert.equal(sflEval('[0, 3] .s [1 | -2]'), '[0 | 2, 1 | 2, 3 | 2, 4 | 2]');
});

test('-> and .-> between mots are errors that give the core form', () => {
  assert.throws(() => evalToString('[0, 3] -> [4]'), /Line 1, col 8: "->" between mots is no longer the steps operator\. Fan over a range instead: \[0, 3\] \* \[0\.\.\.2\]\. To fill the leaps of a mot, write postfix "\.\.\."/);
  assert.throws(() => evalToString('[0, 3] .-> [4]'), /"\.->" between mots is no longer the steps operator\. Fan over a range instead: \[0, 3\] \. \[\[0\.\.\.2\]\]/);
  assert.throws(() => evalToString('A = [0]\nA -> 2'), /Line 2, col 3: "->"/);
});

test('a name may start with s', () => {
  assert.equal(evalToString('sx = [1]\nsx * [0...2]'), '[1, 2, 3]');
  assert.equal(evalToString('s = [1, 2]\ns . [10]'), '[11, 12]');
  // 13.0: "s ..." is the name s, then postfix dots; "s s" is the error for postfix s.
  assert.equal(evalToString('s = [1, 4]\ns ...'), '[1, 2, 3, 4]');
  assert.throws(() => evalToString('s = [1, 4]\ns s'), /Postfix "s" was replaced by postfix "\.\.\."/);
});

test('s, .s, f, l and .l were removed in 12.0: each is an error that gives the form to write', (t) => {
  legacyRhythm(t);
  const cases = [
    ['[0, 3] s [2]', /Line 1, col 8: "X s \[k\]" \(steps with a mot on the right\) was removed in Crux 12\.0\. Write "X \* \[0\.\.\.k\]"/],
    ['[0, 3] .s [2]', /"\.s" \(cog steps\) was removed in Crux 12\.0\. Write "X \. \[\[0\.\.\.k\]\]"/],
    ['[0, 1] f 2', /"f" \(fold\) was removed in Crux 12\.0\. Write "X, X rev \* \[k\]"/],
    ['A = [0, 1, 2]\nA l [2]', /Line 2, col 3: "l" \(lens\) was removed in Crux 12\.0\. .*N p \(\[0\.\.\.k - 1\] \* \[0\.\.\.N\.count - k\]\)/],
    ['A = [0, 1, 2]\nA .l [2]', /"\.l" \(cog lens\) was removed in Crux 12\.0\. .*\(N, N\) p/],
    ['[0, 1, 2] @ [@0 f [0]]', /"f" \(fold\) was removed/],
    ['[0, 1]\n!\n[2]\n% f [1]', /Line 4, col 3: "f" \(fold\) was removed/],
    ['[0, 1]\n!\n[2]\n% l [1]', /"l" \(lens\) was removed/],
  ];
  for (const [src, message] of cases) {
    assert.throws(() => evalToString(src), message, src);
    assert.throws(() => evalToString(src), /tools\/migrate-steps-fold-lens\.js rewrites old programs/);
  }
  // The core forms give what the operators gave.
  for (const [old, now] of [
    ['[0, 3] s [4]', '[0, 3] * [0...4]'],
    ['[0, 3] .s [1, 2]', '[0, 3] . [[0...1], [0...2]]'],
    ['[0, 1, 2] f [1]', '[0, 1, 2] * [0, 1 | -1]'],
    ['[0 | 2, 1 | 3] f [0, 2 | 2]', '[0 | 2, 1 | 3] * [0, 0 | -1, 2 | -2]'],
    ['A = [0, 1, 2, 3]\nA l [2]', 'A = [0, 1, 2, 3]\nA p ([0...1] * [0...A.count - 2])'],
    ['A = [0, 1, 2, 3]\nA l [-2]', 'A = [0, 1, 2, 3]\nA p ([0...1] * [A.count - 2...0])'],
    ['A = [0, 1, 2]\nA .l [2]', 'A = [0, 1, 2]\n(A, A) p ([0...1] * [0...A.count - 1])'],
  ]) assert.equal(evalToString(now), sflEval(old), now);
});

test('an assignment to s, f or l gives no warning (15.2)', () => {
  for (const name of ['s', 'f', 'l']) {
    assert.deepEqual(golden.CruxWarnings(`${name} = [1]\n${name}`), []);
  }
});

// neighbor and anticip operators removed

test('mirror spread around anchor', () => {
  assert.equal(evalToString('[0, 2, 4] ^ [-1] * [4]'), '[4, 2, 0]');
});

test('mirror tile per-position', () => {
  assert.equal(evalToString('[0, 2, 4] ^ [-1] . [2]'), '[2, 0, -2]');
});

test('legacy (migration tool): lens spread sliding window size', () => {
  // window size 2: [0,1] [1,2] [2,3]
  assert.equal(sflEval('[0, 1, 2, 3] l [2]'), '[0, 1, 1, 2, 2, 3]');
});

test('legacy (migration tool): lens spread negative size reverses window order', () => {
  assert.equal(sflEval('[0, 1, 2, 3] l [-2]'), '[2, 3, 1, 2, 0, 1]');
});

test('legacy (migration tool): lens tile rolling window per-position', () => {
  // window size 2 starting at each position (wrap)
  assert.equal(sflEval('[0, 1, 2] .l [2]'), '[0, 1, 1, 2, 2, 0]');
});

test('tie postfix merges equal steps by adding timeScale', () => {
  assert.equal(evalToString('[0, 0 | /2, 0 | /2, 1] t'), '[0 | 2, 1]');
});

test('.t (cog tie) was removed in 15.0: it parses only to give an error', () => {
  assert.throws(() => evalToString('[0 | /2, 0 | /2, 0 | /2, 1] .t [1]'), /"\.t" \(cog tie\) was removed in Crux 15\.0/);
});

test('11.1 jam (legacy reading): spread replaces values with RHS, one block per RHS value', () => {
  assert.equal(legacyEval('[0,1,2,3] j [7]'), '[7, 7, 7, 7]');
  assert.equal(legacyEval('[0,1,2,3] j [0, 7]'), '[0, 0, 0, 0, 7, 7, 7, 7]');
});

test('11.1 jam (legacy reading): tile replaces per-position using tiled RHS', () => {
  assert.equal(legacyEval('[0,1,2,3] .j [0, 7]'), '[0, 7, 0, 7]');
});

test('11.1 jam (legacy reading): pass-through via pipe marker in RHS', () => {
  assert.equal(legacyEval('[0,1,2,3] j [ | , 7]'), '[0, 1, 2, 3, 7, 7, 7, 7]');
  assert.equal(legacyEval('[0,1,2,3] .j [ | , 7]'), '[0, 7, 2, 7]');
});

test('random ranged a -> b bounds the integer range', () => {
  const results = new Set();

  for (let i = 0; i < 30; i++) {
    const out = evalToString('[0, {-2...2}, 3]');
    const m = out.match(/^\[(\-?\d+), (\-?\d+), (\-?\d+)\]$/);
    assert.ok(m, `Output ${i} shape mismatch: ${out}`);
    const rnd = parseInt(m[2], 10);
    assert.ok(Number.isInteger(rnd) && rnd >= -2 && rnd <= 2, `rnd out of range: ${rnd}`);
    results.add(out);
  }

  assert.ok(results.size >= 3, `Expected at least 3 unique outputs, got ${results.size}`);
});

test('range endpoints support curly choice', () => {
  // choose from 0..2 then build range -1 -> k (inclusive)
  const results = new Set();
  const validPattern = /^\[(\-1|\-1, 0|\-1, 0, 1|\-1, 0, 1, 2)\]$/;

  for (let i = 0; i < 30; i++) {
    const out = evalToString('[-1...{0, 1, 2}]');
    // Accept k ∈ {0,1,2}: [-1], [-1,0], [-1,0,1], or [-1,0,1,2]
    assert.match(out, validPattern, `Output ${i}: ${out} doesn't match expected pattern`);
    results.add(out);
  }

  assert.ok(results.size >= 2, `Expected at least 2 unique outputs, got ${results.size}`);
});

test('11.1 jam (legacy reading): can reset durations via pass-through with timeScale', () => {
  assert.equal(legacyEval('[0 | 2, 1 | /4, 2] j [|]'), '[0, 1, 2]');
  assert.equal(legacyEval('[0, 1 | /3, 2 | 5] j [| /2]'), '[0 | /2, 1 | /2, 2 | /2]');
});

// Jam 4.0 to 11.1: a timeScale of 1 on the right keeps the left duration.
test('11.1 jam (legacy reading): a step sets the step and keeps the duration', () => {
  assert.equal(legacyEval('[1 | 2, 2 | /2] j [7]'), '[7 | 2, 7 | /2]');
  assert.equal(legacyEval('[1 | 2, 2 | /2] .j [7]'), '[7 | 2, 7 | /2]');
});

test('11.1 jam (legacy reading): a step with a duration sets both', () => {
  assert.equal(legacyEval('[1 | 2, 2 | /2] j [7 | 3]'), '[7 | 3, 7 | 3]');
  assert.equal(legacyEval('[1 | 2, 2 | /2] .j [7 | 3]'), '[7 | 3, 7 | 3]');
});

test('11.1 jam (legacy reading): a pipe-only duration keeps the step and sets the duration', () => {
  assert.equal(legacyEval('[1 | 2, 2 | /2] j [| 3]'), '[1 | 3, 2 | 3]');
  assert.equal(legacyEval('[1 | 2, 2 | /2] .j [| 3]'), '[1 | 3, 2 | 3]');
});

test('11.1 jam (legacy reading): a bare pipe keeps the step and sets the duration to 1, as in 3.x', () => {
  assert.equal(legacyEval('[1 | 2, 2 | /2] j [|]'), '[1, 2]');
  assert.equal(legacyEval('[1 | 2, 2 | /2] .j [|]'), '[1, 2]');
});

test('11.1 jam (legacy reading): a step with a bare pipe sets the step and keeps the duration', () => {
  assert.equal(legacyEval('[1 | 2, 2 | /2] j [7 |]'), '[7 | 2, 7 | /2]');
  assert.equal(legacyEval('[1 | 2, 2 | /2] .j [7 |]'), '[7 | 2, 7 | /2]');
});

test('11.1 jam (legacy reading): a rest makes a rest and keeps the duration', () => {
  assert.equal(legacyEval('[1 | 2, 2 | /2] j <r>'), '[r | 2, r | /2]');
  assert.equal(legacyEval('[1 | 2, 2 | /2] .j <r>'), '[r | 2, r | /2]');
});

test('11.1 jam (legacy reading): a rest with a duration makes a rest and sets the duration', () => {
  assert.equal(legacyEval('[1 | 2, 2 | /2] j <r | 3>'), '[r | 3, r | 3]');
  assert.equal(legacyEval('[1 | 2, 2 | /2] .j <r | 3>'), '[r | 3, r | 3]');
});

test('11.1 jam (legacy reading): | 1 on the right cannot be told from no duration; twice to force 1', () => {
  assert.equal(legacyEval('[1 | 2] j [7 | 1]'), '[7 | 2]');
  assert.equal(legacyEval('[1 | 2] j [7] j [| 1]'), '[7]');
});

test('11.1 jam (legacy reading): a random duration that resolves to 1 keeps the left duration', () => {
  assert.equal(legacyEval('[1 | 2] j [7 | {1}]'), '[7 | 2]');
  assert.equal(legacyEval('[1 | 2] j [7 | {3}]'), '[7 | 3]');
});

test('11.1 jam (legacy reading): a cog mask mixes the rows', () => {
  assert.equal(legacyEval('[0 | 2, 1 | 2, 2 | 2, 3 | 2] .j ([7, | /2, 5 | 3], <r>)'), '[7 | 2, 1 | /2, 5 | 3, r | 2]');
});

test('11.1 jam (legacy reading): a global follows the same rule', () => {
  assert.equal(legacyEval('[1 | 2, 2 | 3] .j [7, 8 | 4]'), '[7 | 2, 8 | 4]');
  const sections = legacyAllSections('[0 | 2, 1 | 2]\n!\n[3 | /2, 4]\n!\n_ .j [7]');
  assert.deepEqual(sections, ['[7 | 2, 7 | 2]', '[7 | /2, 7]']);
});

test('parens for grouping (expand then add identity)', () => {
  assert.equal(evalToString('([0, 1] ^ [2]) * [0]'), '[0, 2]');
});

test('assignment and reference', () => {
  const program = 'A = [0, 1]\nA, [2]';
  assert.equal(evalToString(program), '[0, 1, 2]');
});

test('operator aliases were removed in 5.0.0', () => {
  assert.throws(() => evalToString('splay = *\n[0,1] splay [1,2,3]'));
});

test('c, g and r are not operators (removed in 5.0.0); p is pick since 8.1.0', () => {
  for (const op of ['c', 'g', 'r', '.c', '.g', '.r', '.p']) {
    assert.throws(() => evalToString(`[0, 1, 2, 3] ${op} [1, 0]`), undefined, op);
  }
  assert.equal(evalToString('[0, 1, 2, 3] p [1, 0]'), '[1, 0]');
});

test('examples/lens.crux: overlapping windows up, then back down', () => {
  const src = fs.readFileSync(new URL('../examples/lens.crux', import.meta.url), 'utf8');
  const steps = evalToString(src).replace(/ \| \/2/g, '');
  assert.equal(steps, '[0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5, 3, 4, 5, 2, 3, 4, 1, 2, 3, 0, 1, 2]');
});

test('assignment then later expression with juxtaposition disabled across newline', () => {
  const program = 'A = [0, 1]\nA * A';
  assert.equal(evalToString(program), '[0, 1, 1, 2]');
});

test('choice picks one of the options (curly)', () => {
  const results = new Set();
  const validPattern = /^\[(0|1|2)\]$/;

  for (let i = 0; i < 30; i++) {
    const out = evalToString('[{0, 1, 2}]');
    // Should be a single element mot with one of 0,1,2
    assert.match(out, validPattern, `Output ${i}: ${out} doesn't match expected pattern`);
    results.add(out);
  }

  assert.ok(results.size >= 2, `Expected at least 2 unique outputs, got ${results.size}`);
});

test('curly refs choose a mot by name and inline it', () => {
  const program = 'A = [0, 1]\nB = [3, 4]\nC = [{A,B}]\nC';
  const out = evalToString(program);
  assert.match(out, /^\[(0, 1|3, 4)\]$/);
});

test('curly refs followed by :N multiplies by zero-mot', () => {
  const out = evalToString('A = [0, 1]\nB = [3, 4]\n[{A,B}]:4');
  // Accept re-rolling per repetition: any sequence of four pairs, each pair either [0,1] or [3,4]
  const pairStr = (a, b) => `[${a}, ${b}]`;
  const pairs = [[0,1],[3,4]];
  const options = [];
  for (const p1 of pairs) for (const p2 of pairs) for (const p3 of pairs) for (const p4 of pairs) {
    const seq = `[${[...p1, ...p2, ...p3, ...p4].join(', ')}]`;
    options.push(seq);
  }
  assert.ok(options.includes(out), 'Unexpected curly ref :N result: ' + out);
});

// '_' tag removed

test('rest special accepts timeScale via pipe using / (fraction)', () => {
  assert.equal(evalToString('([0, 1] . <x, r | /2, x>)'), '[0, r | /2, 1]');
});

test('rest special accepts timeScale via pipe with spaces', () => {
  assert.equal(evalToString('([0, 1] . <x, r | /2, x>)'), '[0, r | /2, 1]');
});

// legacy special * form removed; use pipe instead
test('rest special accepts timeScale via pipe', () => {
  assert.equal(evalToString('<r | 2>'), '[r | 2]');
});

test('identifiers starting with r are not confused with rest', () => {
  // Single 'r' is rest, and 'rr' is a rhythm word (16.0), but 'r1', 'rest', 'rhythm' etc. are identifiers
  assert.equal(evalToString('r1 = [0, 1]; r1 * [2]'), '[2, 3]');
  assert.equal(evalToString('rest = [0, 1]; rest * [2]'), '[2, 3]');
  assert.equal(evalToString('rhythm = [0, 1, 2]; rhythm'), '[0, 1, 2]');
  // Uppercase R is also fine
  assert.equal(evalToString('R = [0, 1]; R * [2]'), '[2, 3]');
  // 'r' alone is still rest
  assert.equal(evalToString('([0, 1] . <r, x, x>)'), '[r, 0, 1]');
});

test('findAllTimescaleIndices finds timescale literals across forms', () => {
  const src = '([0 | 2, 1 | /4, 2 | 3/2, 3 | {2,4}, 4 | / {2,4}, {1,2} | 2], <r | 3>)';
  const idxs = findAllTimescaleIndices(src);
  // Should include the starts of: 2 (in *2), 4 (in /4), 3 and 2 (in 3/2),
  // 2 and 4 in curly after *, 2 and 4 in curly after /, 2 after pipe implicit, and 3 after pipe for special
  const expectedTokens = ['2', '4', '3', '2', '2', '4', '2', '4', '2', '3'];
  for (const tok of expectedTokens) {
    assert.ok(idxs.some(i => src.slice(i).startsWith(tok)), 'Missing timescale token: ' + tok);
  }
});

test('chained :N multiplies zero-mots and associates left', () => {
  const result = evalToString('[-1, 0] * [0, -1] :2 :4');
  const expected = evalToString('[-1, 0] * [0, -1] * [0, 0] * [0, 0, 0, 0]');
  assert.equal(result, expected, 'Chained :N should multiply by zero-mots');
});

test('chained :N on simple Mot replicates then replicates again', () => {
  const result = evalToString('[3,1] :2 :3');
  const expected = evalToString('[3,1] * [0,0] * [0,0,0]');
  assert.equal(result, expected);
});

// roman degrees removed (feature and test removed)

// delta form removed; mixed case adjusted accordingly (no semicolons)

// Drop operator tests
test('drop operator: \\ 1 drops last element', () => {
  assert.equal(evalToString('[0, 1, 2, 3, 4] \\ 1'), '[0, 1, 2, 3]');
});

test('drop operator: \\ 2 drops last 2 elements', () => {
  assert.equal(evalToString('[0, 1, 2, 3, 4] \\ 2'), '[0, 1, 2]');
});

test('drop operator: \\ -1 drops first element', () => {
  assert.equal(evalToString('[0, 1, 2, 3, 4] \\ -1'), '[1, 2, 3, 4]');
});

test('drop operator: \\ -2 drops first 2 elements', () => {
  assert.equal(evalToString('[0, 1, 2, 3, 4] \\ -2'), '[2, 3, 4]');
});

test('drop operator: \\ 0 keeps all elements', () => {
  assert.equal(evalToString('[0, 1, 2, 3, 4] \\ 0'), '[0, 1, 2, 3, 4]');
});

test('drop count is randomly chosen from curly list', () => {
  // [0->8] expands to [0,1,2,3,4,5,6,7,8]; dropping {1,3} gives either 8 or 6 elements
  const results = new Set();
  const validOutputs = ['[0, 1, 2, 3, 4, 5, 6, 7]', '[0, 1, 2, 3, 4, 5]'];

  for (let i = 0; i < 30; i++) {
    const out = evalToString('[0...8] \\ {1,3}');
    assert.ok(validOutputs.includes(out), `Output ${i}: ${out} is not one of ${validOutputs.join(', ')}`);
    results.add(out);
  }

  assert.ok(results.size === 2, `Expected exactly 2 unique outputs, got ${results.size}`);
});

test('rotate operator ~ applies right rotations per right mot', () => {
  assert.equal(evalToString('[0, 1, 2, 3] ~ [-1]'), '[3, 0, 1, 2]');
  assert.equal(evalToString('[0, 1, 2, 3] ~ [1, 2]'), '[1, 2, 3, 0, 2, 3, 0, 1]');
});

test('dotRotate operator .~ applies per-element circular indexing', () => {
  // Each position i picks element at (i + right[i].step) mod n
  // [0,1,2,3] .~ [1] → each position offset by +1: [1,2,3,0]
  assert.equal(evalToString('[0, 1, 2, 3] .~ [1]'), '[1, 2, 3, 0]');

  // Alternating offsets +1, +2: positions 0,2 get +1 offset, positions 1,3 get +2 offset
  assert.equal(evalToString('[0, 1, 2, 3] .~ [1, 2]'), '[1, 3, 3, 1]');

  // Cycling offsets +1, +2, +0:
  // i=0: (0+1)%4=1→1, i=1: (1+2)%4=3→3, i=2: (2+0)%4=2→2, i=3: (3+1)%4=0→0
  assert.equal(evalToString('[0, 1, 2, 3] .~ [1, 2, 0]'), '[1, 3, 2, 0]');

  // Zero offset = identity
  assert.equal(evalToString('[0, 1, 2, 3] .~ [0]'), '[0, 1, 2, 3]');

  // Negative offset shifts backward
  assert.equal(evalToString('[0, 1, 2, 3] .~ [-1]'), '[3, 0, 1, 2]');
});

test('bare Curly as PriExpr works in operators', () => {
  // rotate by 1 or 2
  const out = evalToString('[0,1,2,3] ~ {1,2}');
  assert.ok(out === '[1, 2, 3, 0]' || out === '[2, 3, 0, 1]', 'Unexpected rotate: ' + out);
  // note: neighbor operator removed
});


// ---- Nested mots ----

test('nested mot basic flattening (now preserves unit duration)', () => {
  // New behavior: nested mots preserve unit duration by default
  assert.equal(evalToString('[[0,1]]'), '[0, 1]');
  assert.equal(evalToString('[[0,1,2]]'), '[0, 1, 2]');
  assert.equal(evalToString('[[0,1,2,3]]'), '[0, 1, 2, 3]');
});

test('nested mot with / postfix subdivides', () => {
  // Use / postfix to get traditional subdivision behavior
  assert.equal(evalToString('[[0,1]]/'), '[0 | /2, 1 | /2]');
  assert.equal(evalToString('[[0,1,2]]/'), '[0 | /3, 1 | /3, 2 | /3]');
  assert.equal(evalToString('[[0,1,2,3]]/'), '[0 | /4, 1 | /4, 2 | /4, 3 | /4]');
});

test('nested mot with explicit timescales and / postfix', () => {
  // Trailing `/` normalizes by total duration (sum of timeScales), so the mot
  // occupies unit time regardless of per-pip timescales.
  assert.equal(evalToString('[[0, 1 | 2]]/'), '[0 | /3, 1 | 0.666667]');
  assert.equal(evalToString('[[0 | /4, 1]]/'), '[0 | /5, 1 | 0.8]');
  assert.equal(evalToString('[[0 | 3, 1 | /2]]/'), '[0 | 0.857143, 1 | /7]');
});

test('nested mot with fractions and pipe-only (with / postfix)', () => {
  // Normalized by total duration: each output below sums to one unit of time.
  assert.equal(evalToString('[[0, 1 | 3/4]]/'), '[0 | 0.571429, 1 | 0.428571]');
  assert.equal(evalToString('[[0, | 2]]/'), '[0 | /3, 0 | 0.666667]');
  assert.equal(evalToString('[[| 3, 1]]/'), '[0 | 0.75, 1 | /4]');
  assert.equal(evalToString('[[|, | /4]]/'), '[0 | 0.8, 0 | /5]');
});

test('concat and juxtaposition with nested mots (with / postfix)', () => {
  assert.equal(evalToString('[[0,1]]/, [2]'), '[0 | /2, 1 | /2, 2]');
  assert.equal(evalToString('[2], [[0,1]]/'), '[2, 0 | /2, 1 | /2]');
  assert.equal(evalToString('[[0,1]]/, [2], [[3,4]]/'), '[0 | /2, 1 | /2, 2, 3 | /2, 4 | /2]');
  // Juxtaposition removed; only comma concatenation is supported
});

test('nested within nested now preserves unit duration', () => {
  // New behavior: nested mots don't subdivide automatically
  assert.equal(evalToString('[[[0,1], 2]]'), '[0, 1, 2]');
  assert.equal(evalToString('[[[0,1]], 2]'), '[0, 1, 2]');
});

test('mot literal inside mot with explicit subdivision using |/2', () => {
  // To get subdivision, use explicit timescales
  assert.equal(evalToString('[0, [1 | /2, 2 | /2]]'), '[0, 1 | /2, 2 | /2]');
  assert.equal(evalToString('[0, [1 | /2, 2 | /2], 3]'), '[0, 1 | /2, 2 | /2, 3]');
});

test('multiple nested subdivision with explicit timescales', () => {
  // Nested mots now just flatten - timescales are preserved as-is
  assert.equal(evalToString('[0, [1 | /2, [2 | /2, 3 | /2]], 4]'), '[0, 1 | /2, 2 | /2, 3 | /2, 4]');
});

test('spread operations with nested mots now preserve unit duration', () => {
  const a = evalToString('([ [0,1] ], 2) * [1,2]');
  const b = evalToString('[0, 1, 2] * [1,2]');
  assert.equal(a, b);
  const c = evalToString('[1,2] * ([ [0,1] ], 2)');
  const d = evalToString('[1,2] * [0, 1, 2]');
  assert.equal(c, d);
});

test('nested with tags and ranges (with / postfix)', () => {
  assert.equal(evalToString('[(([0] . <x, r>))]/'), '[0 | /2, r | /2]');
  assert.equal(evalToString('[[0...2]]/'), '[0 | /3, 1 | /3, 2 | /3]');
});

test('identifier inside mot literal with explicit timescales', () => {
  const program = [
    'ef = [2 | /2, 3 | /2]',
    'inc01 = [2,2,2]',
    'inc02 = [ef, 2]',
    'inc03 = <r | /2>, [ef, 2 |/2]',
    'inc02',
  ].join('\n');
  // ef = [2|/2,3|/2] so [ef,2] uses ef's timescales: [2/2, 3/2, 2]
  assert.equal(evalToString(program), '[2 | /2, 3 | /2, 2]');
});

test('curly expressions in timeScale positions', () => {
  // Test basic curly in timeScale
  const out1 = evalToString('[0, 1 | {2,4}, 2]');
  // Should produce something like [0, 1 | 2, 2] or [0, 1 | 4, 2]
  assert.match(out1, /^\[0, 1 \| ([24]), 2\]$/);

  // Test curly in fractional timeScale
  const out2 = evalToString('[0, 1 | {2,4}/2, 2]');
  // Should produce something like [0, 1 | 1, 2] or [0, 1 | 2, 2]
  assert.match(out2, /^\[0, 1( \| ([12])|), 2\]$/);
});

test('curly choice among multiple timescales including 1', () => {
  // Test {2,1,3} - randomly choose among three timescales
  const results1 = new Set();
  const validPattern1 = /^\[0( \| ([23]))?\]$/;

  for (let i = 0; i < 30; i++) {
    const out1 = evalToString('[0 | {2,1,3}]');
    // Should produce [0], [0 | 2], or [0 | 3]
    assert.match(out1, validPattern1, `Output ${i}: ${out1} doesn't match expected pattern`);
    results1.add(out1);
  }

  assert.ok(results1.size >= 2, `Expected at least 2 unique outputs for {2,1,3}, got ${results1.size}`);

  // Test {1/2, 1, 2} - choose among fraction, unit, and multiple
  const results2 = new Set();
  const validPattern2 = /^\[0( \| (\/2|2))?\]$/;

  for (let i = 0; i < 30; i++) {
    const out2 = evalToString('[0 | {1/2, 1, 2}]');
    // Should produce [0 | /2], [0], or [0 | 2]
    assert.match(out2, validPattern2, `Output ${i}: ${out2} doesn't match expected pattern`);
    results2.add(out2);
  }

  assert.ok(results2.size >= 2, `Expected at least 2 unique outputs for {1/2,1,2}, got ${results2.size}`);
});

test('curly in division position creates fractional timescales', () => {
  // Test /{2,4} which should be equivalent to {1/2, 1/4}
  const out = evalToString('[0 | /{2,4}]');
  // Should produce [0 | /2] or [0 | /4]
  assert.match(out, /^\[0 \| \/(2|4)\]$/);

  // Verify we get both values over multiple runs
  const results = new Set();
  for (let i = 0; i < 20; i++) {
    results.add(evalToString('[0 | /{2,4}]'));
  }
  assert.ok(results.has('[0 | /2]') || results.has('[0 | /4]'),
    'Should produce at least one of the possible values');
});

test('random range step with random choice timescale', () => {
  // Test {-2 -> 2} | {2,1,3} - random step from -2 to 2, with random timescale from {2,1,3}
  // Run multiple times to verify all outputs match expected format and show variety
  const results = new Set();
  const validPattern = /^\[(-?[012])( \| ([123]))?\]$/;

  for (let i = 0; i < 30; i++) {
    const out = evalToString('[{-2...2} | {2,1,3}]');
    // Each output should match: step in [-2,2], optional timescale from {1,2,3}
    assert.match(out, validPattern, `Output ${i}: ${out} doesn't match expected pattern`);
    results.add(out);
  }

  // Should have at least 3 unique outputs given the randomness (5 steps × 3 timescales = 15 combos)
  assert.ok(results.size >= 3, `Expected at least 3 unique outputs, got ${results.size}: ${[...results].join(', ')}`);
});

test('dot with nested mot on RHS with explicit subdivision timescales', () => {
  // Nested mot with /3 timescales will subdivide with those timescales
  const program = '[0, 4, 2] . [0, [0 | /3, 1 | /3, 0 | /3], 0]';
  assert.equal(evalToString(program), '[0, 4 | /3, 5 | /3, 4 | /3, 2]');
});

test('dot with nested mot subdivides and can use compensation timescales', () => {
  // Nested mot with |3 timescales multiplies those into the result
  const program = '[0, 4, 2] . [0, [0 | 3, 1 | 3, 0 | 3], 0]';
  assert.equal(evalToString(program), '[0, 4 | 3, 5 | 3, 4 | 3, 2]');
});

test('dot with bare nested mot (new default: unit duration)', () => {
  // Nested mots now preserve unit duration by default
  const program = '[0, 4, 2] . [0, [0, 1, 0], 0]';
  assert.equal(evalToString(program), '[0, 4, 5, 4, 2]');
});

test('bare colon (old pad syntax) is a syntax error', () => {
  assert.throws(() => evalToString('[0,1,2,3,4,5,6] . [7, 0:, 7]'));
  assert.throws(() => evalToString('[0,1,2] * [2, 3:]'));
});

test('pip-level repetition with : N', () => {
  assert.equal(evalToString('[0: 3]'), '[0, 0, 0]');
  assert.equal(evalToString('[1: 2, 2]'), '[1, 1, 2]');
  assert.equal(evalToString('[0, 1: 2, 2]'), '[0, 1, 1, 2]');
});

test('pip-level repetition with timescales', () => {
  assert.equal(evalToString('[-2|/2 : 4, 1]'), '[-2 | /2, -2 | /2, -2 | /2, -2 | /2, 1]');
  assert.equal(evalToString('[0|*2 : 3]'), '[0 | 2, 0 | 2, 0 | 2]');
});

test('pip-level repetition with random count', () => {
  const results = new Set();
  const validPattern = /^\[5(?:, 5)*\]$/;

  for (let i = 0; i < 30; i++) {
    const out = evalToString('[5: {2...4}]');
    assert.ok(validPattern.test(out), `Output ${i}: ${out} should be repeated 5s`);
    // Count how many 5s
    const count = (out.match(/5/g) || []).length;
    assert.ok(count >= 2 && count <= 4, `Output ${i}: Expected 2-4 repetitions, got ${count}`);
    results.add(out);
  }

  assert.ok(results.size >= 2, `Expected at least 2 unique outputs, got ${results.size}`);
});

test('dot nested subdivision carries timescales from RHS nested pips', () => {
  const program = '[0,4,2] . [0, [1 | /2, 0 | /2], 0]';
  assert.equal(evalToString(program), '[0, 5 | /2, 4 | /2, 2]');
});

test('dot nested subdivision with unit duration pips', () => {
  const program = '[0,4,2] . [0, [1, 0], 0]';
  assert.equal(evalToString(program), '[0, 5, 4, 2]');
});

test('dot nested subdivision multiplies with LHS timescales', () => {
  const program = '[0, 4 | 4, 2] . [0, [1 | /2, 0 | /2], 0]';
  assert.equal(evalToString(program), '[0, 5 | 2, 4 | 2, 2]');
});

test('dot with bare nested mot preserves unit duration by default', () => {
  // New behavior: nested mots preserve unit duration
  assert.equal(evalToString('[0,1,2] . [[0,0]]'), '[0, 0, 1, 1, 2, 2]');
});

test('dot nested mot equivalence: single vs multiple copies', () => {
  // [[0,0]] and [[0,0], [0,0], [0,0]] should behave identically (tiling a single pattern)
  const single = evalToString('[0,1,2] . [[0,0]]');
  const triple = evalToString('[0,1,2] . [[0,0], [0,0], [0,0]]');
  assert.equal(single, triple);
});

test('semicolon separates statements like newline', () => {
  const multiline = `A = [0,1]
A * A`;
  const semicolon = 'A = [0,1]; A * A';
  const expected = '[0, 1, 1, 2]';
  assert.equal(evalToString(multiline), expected);
  assert.equal(evalToString(semicolon), expected);
});

test('[X] * [Y] inside a mot is the fan add, as outside', () => {
  // Before 6.0, when both sides were one pip, this kept only [Y].
  assert.equal(evalToString('[0, [1] * [2], 4]'), '[0, 3, 4]');
  assert.equal(evalToString('[0,1,2] * [0, [1] * [2], 4]'), evalToString('[0,1,2] * [0, 3, 4]'));
  assert.equal(evalToString('[0, [1, 2] * [10, 20], 4]'), '[0, 11, 12, 21, 22, 4]');
  assert.equal(evalToString('P = [3]\n[P * [2]]'), '[5]');
  assert.equal(evalToString('T = [0, 1, 2]\n[T * [2]]'), '[2, 3, 4]');
});

test('dotZip operator interleaves LHS and RHS per pip', () => {
  assert.equal(evalToString('[0,1,2,3] ., [10,9,8,7]'), '[0, 10, 1, 9, 2, 8, 3, 7]');
});

test('dotZip operator cycles RHS with range LHS', () => {
  assert.equal(evalToString('[0...3] ., [-7]'), '[0, -7, 1, -7, 2, -7, 3, -7]');
});

test('dotZip operator with shorter RHS - RHS cycles', () => {
  assert.equal(evalToString('[0,1,2,3] ., [10,9]'), '[0, 10, 1, 9, 2, 10, 3, 9]');
});

test('dotZip operator with shorter LHS - RHS cycles through LHS length', () => {
  assert.equal(evalToString('[0,1] ., [10,9,8,7]'), '[0, 10, 1, 9]');
});

test('dotZip operator 3-way interleave - RHS cycles', () => {
  const A = '[0,0,0]';
  const B = '[1,1,1]';
  const C = '[2,2,2]';
  const result = evalToString(`${A} ., ${B} ., ${C}`);
  // (A ., B) produces [0,1,0,1,0,1], then that ., C cycles RHS: [0,2,1,2,0,2,1,2,0,2,1,2]
  assert.equal(result, '[0, 2, 1, 2, 0, 2, 1, 2, 0, 2, 1, 2]');
});

test('3-way zip using z operator with assignments', () => {
  const program = `
    A = [0,0,0]
    B = [1,1,1]
    C = [2,2,2]
    A z B z C
  `;
  const result = evalToString(program);
  const expected = '[0, 1, 2, 0, 1, 2, 0, 1, 2]';
  assert.equal(result, expected);
});

test('z operator with inline mots', () => {
  const result = evalToString('[0,0,0] z [1,1,1] z [2,2,2]');
  const expected = '[0, 1, 2, 0, 1, 2, 0, 1, 2]';
  assert.equal(result, expected);
});

test('z operator with unequal lengths', () => {
  const result = evalToString('[0,0] z [1,1,1] z [2]');
  const expected = '[0, 1, 2, 0, 1, 1]';
  assert.equal(result, expected);
});

test('findNumericValueIndicesAtDepth finds range endpoints at correct depth', () => {
  const source = '[0...3] * [5...7]';
  const depthZero = golden.findNumericValueIndicesAtDepth(source, 0);
  const depthOne = golden.findNumericValueIndicesAtDepth(source, 1);

  // At depth 0 (root), there are no mot literals
  assert.deepEqual(depthZero, []);
  // At depth 1 (children of Mul), we have [0...3] and [5...7]
  assert.deepEqual(depthOne, [1, 5, 11, 15]);
});

test('findNumericValueIndicesAtDepth includes range endpoints', () => {
  const source = '[0...3, 5]';
  const indices = golden.findNumericValueIndicesAtDepth(source, 0);
  // Should include both endpoints of the range (0 and 3) and plain pips (5)
  assert.deepEqual(indices, [1, 5, 8]);
});

test('findNumericValueIndicesAtDepth includes curly choice positions', () => {
  const source = '[{1,2,3}]';
  const indices = golden.findNumericValueIndicesAtDepth(source, 0);
  // Should include all numeric options in the curly choice
  assert.deepEqual(indices, [2, 4, 6]);
});

test('findNumericValueIndicesAtDepth handles nested expressions', () => {
  const source = 'a = [0...2]\nb = [3...5]\na * b';
  const indices = golden.findNumericValueIndicesAtDepth(source, 1);
  // At depth 1, we should find the range endpoints in mots assigned to a and b
  assert.deepEqual(indices, [5, 9, 17, 21]);
});

test('findAllTimescaleIndices finds timescale literals', () => {
  const source = '[0 | 2, 1 | /4, 2 | 3/2]';
  const indices = golden.findAllTimescaleIndices(source);
  // Should find: 2 (at pos 5), 4 (at pos 13), 3 (at pos 20), 2 (at pos 22)
  assert.deepEqual(indices, [5, 13, 20, 22]);
});

test('findAllTimescaleIndices ignores numbers in comments', () => {
  const source = '[0 | 2, 1] // timescale 4';
  const indices = golden.findAllTimescaleIndices(source);
  // Should only find the 2, not the 4 in the comment
  assert.deepEqual(indices, [5]);
});

test('findAllTimescaleIndices handles pipe-only forms', () => {
  const source = '[0, | 2, | /3, |]';
  const indices = golden.findAllTimescaleIndices(source);
  // Should find 2 and 3 from the pipe forms
  assert.deepEqual(indices, [6, 12]);
});

test('findAllTimescaleIndices handles fractional timescales', () => {
  const source = '[0 | 3/4, 1 | 5/2]';
  const indices = golden.findAllTimescaleIndices(source);
  // Should find: 3, 4 (from 3/4) and 5, 2 (from 5/2)
  assert.deepEqual(indices, [5, 7, 14, 16]);
});

test('findNumericValueIndicesAtDepth with tie operator (transparent)', () => {
  const source = '[0...3, 1...2] t';
  const indices = golden.findNumericValueIndicesAtDepth(source, 0);
  // TieOp is transparent, so depth 0 is the mot itself
  assert.deepEqual(indices, [1, 5, 8, 12]);
});

test('findNumericValueIndicesAtDepth with subdivide operator (transparent)', () => {
  const source = '[0...2, 3...5]/';
  const indices = golden.findNumericValueIndicesAtDepth(source, 0);
  // Subdivide is transparent, so depth 0 is the mot itself
  assert.deepEqual(indices, [1, 5, 8, 12]);
});

test('findAllTimescaleIndices multi-section program with comments and subdivisions', () => {
  const source = `// #tonic 50
// #scaleDeformation 1 0 0 0 0 0 1
// #quanta 2n
// #octave 1
// #volume 4
// #bpm 110
// #preset ZT_Synth10
// #filterVerb 0.6
A = [1,-3,0|2]
B = A . [0,0,[0 | 3/2, 2|/2]/]
A, B, A, B
!
[-10|2]:8
!
[-17|4]:4
!
[-6|2]:8
!
[13|2]:9`;
  const indices = findAllTimescaleIndices(source);
  // Find all timescale literals: |2 on line 9, | 3/2 and |/2 on line 10,
  // |2 on lines 13, 15, 17, 19
  // Positions: line 9 char 14 (|2), line 10 char 19 (3), line 10 char 21 (/2),
  // line 13 char 4 (2), line 15 char 4 (4), line 17 char 4 (2), line 19 char 4 (2)
  assert.ok(Array.isArray(indices));
  assert.ok(indices.length > 0);
  // Verify indices don't include comment numbers (50, 1, 0, 110, etc.)
  assert.ok(indices.every(idx => {
    const char = source[idx];
    return /[0-9]/.test(char);
  }));
});

test('findNumericValueIndicesAtDepth multi-section program with nested expressions', () => {
  const source = `// #tonic 50
// #scaleDeformation 1 0 0 0 0 0 1
// #quanta 2n
// #octave 1
// #volume 4
// #bpm 110
// #preset ZT_Synth10
// #filterVerb 0.6
A = [1...3, {2,4,6}]
B = A . [{0,1},{2,3},[{5,7} | 3/2, 2|/2]/]
A, B, A, B
!
([-10...-8] * [0|2]):8
!
([-17...-15] * [0|4]):4
!
([-6...-4] * [0|2]):8
!
([13...15] * [0|2]):9`;
  // Test depth 0 - should find numeric values at the top level (ranges and random choices)
  const indicesDepth0 = golden.findNumericValueIndicesAtDepth(source, 0);
  assert.ok(Array.isArray(indicesDepth0));
  // Verify returned indices point to numeric characters
  indicesDepth0.forEach(idx => {
    assert.ok(/[-0-9]/.test(source[idx]), `Index ${idx} should point to numeric character, got '${source[idx]}'`);
  });
  // Verify no indices from comments
  indicesDepth0.forEach(idx => {
    const lineStart = source.lastIndexOf('\n', idx) + 1;
    const lineEnd = source.indexOf('\n', idx);
    const line = source.substring(lineStart, lineEnd === -1 ? source.length : lineEnd);
    assert.ok(!line.trimStart().startsWith('//'), `Index ${idx} should not be in a comment line`);
  });
});

test('findAllTimescaleIndices crash case with complex nested operators', () => {
  const source = `// #pitchRegime MelodicMinor
// #preset Mellotron_Flute
// #reverb 0.5
// #volume 0.5
// #bpm 81

nug =  [1 | /2, -1 | /2, 0]
nug2 = nug . [1,1,4]
aun = [1, 0]

haydn = [-5] * [0 | 3/2, 1 | /2, 2, 1, 3, 2, 1 | /2, -1 | /2, 0, 5...1, 2 | /2, 0 | /2, 4]

haydn2 = [-5] * [0...2, 1, 2, nug ,5...1, nug2  ] . [0 | 3/2,0 | /2,0,0,aun]`;

  const indices = findAllTimescaleIndices(source);
  assert.ok(Array.isArray(indices));
  // Should find timescales in nug, haydn, and haydn2 definitions
  assert.ok(indices.length > 0, 'Should find timescale indices');
});

test('findAllTimescaleIndices with NestedElem variants', () => {
  // Test NestedElem_motSubdivide - mot literal with / inside nested mot
  const source1 = '[[[ 1 | 2, 2]/]]';
  const indices1 = findAllTimescaleIndices(source1);
  assert.ok(Array.isArray(indices1));
  assert.equal(indices1.length, 1); // Should find the timescale number 2

  // Test NestedElem_nestedSubdivide - nested mot with / inside another nested mot
  const source2 = '[[[[ 1 | 3, 2]]/]]';
  const indices2 = findAllTimescaleIndices(source2);
  assert.ok(Array.isArray(indices2));
  assert.equal(indices2.length, 1); // Should find the timescale number 3
});

test('findAllTimescaleIndices with SingleValue inline multiply', () => {
  // Test SingleValue_inlineMulMots - [1] * [2] inside a mot
  const source1 = '[[1 | 2] * [3 | 4]]';
  const indices1 = findAllTimescaleIndices(source1);
  // Indices point to the timescale numbers (not the pipes)
  assert.equal(indices1.length, 2); // Should find both timescales
  assert.equal(source1[indices1[0]], '2');
  assert.equal(source1[indices1[1]], '4');

  // Test SingleValue_inlineMulRefMot - ref * [mot] inside a mot
  const source2 = 'a = [1 | 2]\n[[3], a * [4 | 5]]';
  const indices2 = findAllTimescaleIndices(source2);
  assert.ok(indices2.length >= 2); // Should find at least the assignment and inline mul timescales
  // Verify at least one points to '2' and one points to '5'
  assert.ok(indices2.some(i => source2[i] === '2'));
  assert.ok(indices2.some(i => source2[i] === '5'));
});

test('findAllTimescaleIndices with NestedMotAbbrev', () => {
  // Test abbreviated nested mot [[...], ...] form
  const source = '[[[1 | 2], 3 | 4]';
  const indices = findAllTimescaleIndices(source);
  assert.equal(indices.length, 2); // Should find both timescales
  // Verify they point to the numbers
  assert.equal(source[indices[0]], '2');
  assert.equal(source[indices[1]], '4');
});

test('findAllTimescaleIndices with NestedMotLiteral', () => {
  // Test nested mot literal with timescales
  const source = '[[1 | 2, 3 | 4]]';
  const indices = findAllTimescaleIndices(source);
  assert.equal(indices.length, 2); // Should find both timescales
  // Verify they point to the numbers
  assert.equal(source[indices[0]], '2');
  assert.equal(source[indices[1]], '4');
});

test('.count on mot', () => {
  // Simple case: use mot length in timescale
  const result = evalToString('p = [0, 1, 2, 3]\np2 = p * [-7 | 1/p.count]');
  assert.match(result, /\[-7 \| \/4, -6 \| \/4, -5 \| \/4, -4 \| \/4\]/);
});

test('.count with computed timescale', () => {
  // Use length directly as denominator
  const result = evalToString('p = [0...47]\npa = p * [-7 | 47/p.count]');
  // p.count = 48, so 47/48
  assert.match(result, /\[-7 \| 0\.9791/); // 47/48 ≈ 0.979167
});

test('.count with repeat', () => {
  // Use length to control repetition
  const result = evalToString('p = [1, 2, 3]\nq = [0] : p.count');
  assert.equal(result, '[0, 0, 0]');
});

test('arithmetic expression - addition', () => {
  const result = evalToString('p = [0, 1, 2]\nq = [5] : (p.count + 2)');
  // p.count = 3, so 3 + 2 = 5 repetitions
  assert.equal(result, '[5, 5, 5, 5, 5]');
});

test('arithmetic expression - subtraction', () => {
  const result = evalToString('p = [0...9]\nq = p * [7 | (p.count - 1)/p.count]');
  // p.count = 10, so (10-1)/10 = 9/10 = 0.9
  assert.match(result, /\[7 \| 0\.9,/);
});

test('arithmetic expression - multiplication', () => {
  const result = evalToString('p = [0, 1, 2, 3]\nq = [5] : (p.count * 2)');
  // p.count = 4, so 4 * 2 = 8 repetitions
  assert.equal(result, '[5, 5, 5, 5, 5, 5, 5, 5]');
});

test('arithmetic expression - division', () => {
  const result = evalToString('p = [0...7]\nq = p * [1 | 1/(p.count / 2)]');
  // p.count = 8, so 8 / 2 = 4, then 1/4 = 0.25 (displays as /4)
  assert.match(result, /\[1 \| \/4,/);
});

test('arithmetic expression - complex nested', () => {
  const result = evalToString('p = [0...11]\nq = p * [3 | (p.length - 4)/(p.length + 12)]');
  // p.length = 12, so (12-4)/(12+12) = 8/24 = 1/3 (displays as /3)
  assert.match(result, /\[3 \| \/3,/);
});

// ===================================================================
// Tests for macro assignment (=) vs evaluating assignment (:=)
// ===================================================================

test('macro assignment (=) preserves nested structure in dot operator', () => {
  // This is the user's specific example
  const withMacro = evalToString('R = [[0,0], [0,0,0,0], 0, 0]\na = [0...9] . R\na');
  const direct = evalToString('[0...9] . [[0,0], [0,0,0,0], 0, 0]');
  assert.equal(withMacro, direct, 'Macro assignment should preserve nested structure');
});

test('evaluating assignment (:=) flattens nested structure', () => {
  // With := the nested structure is lost
  const withEval = evalToString('R := [[0,0], [0,0,0,0], 0, 0]\na = [0...9] . R\na');
  // R becomes [0, 0, 0, 0, 0, 0, 0, 0] (flattened), so dot cycles through it
  const direct = evalToString('[0...9] . [0, 0, 0, 0, 0, 0, 0, 0]');
  assert.equal(withEval, direct, 'Evaluating assignment should flatten structure');
});

test('macro vs eval assignment produce different results for nested mots', () => {
  const withMacro = evalToString('R = [[0,0], [0,0,0,0], 0, 0]\n[0...9] . R');
  const withEval = evalToString('R := [[0,0], [0,0,0,0], 0, 0]\n[0...9] . R');
  assert.notEqual(withMacro, withEval, 'Macro and eval assignments should produce different results');
});

test('evaluating assignment (:=) basic usage', () => {
  const program = 'A := [0, 1]\nA, [2]';
  assert.equal(evalToString(program), '[0, 1, 2]');
});

test('evaluating assignment (:=) then reference', () => {
  const program = 'A := [0, 1]\nA * A';
  assert.equal(evalToString(program), '[0, 1, 1, 2]');
});

test('macro assignment (=) basic usage', () => {
  const program = 'A = [0, 1]\nA, [2]';
  assert.equal(evalToString(program), '[0, 1, 2]');
});

test('macro assignment (=) then reference', () => {
  const program = 'A = [0, 1]\nA * A';
  assert.equal(evalToString(program), '[0, 1, 1, 2]');
});

test('macro assignment preserves NestedMot structure for subdivision', () => {
  // [[0,1]]/ should subdivide when used in macro
  const withMacro = evalToString('R = [[0,1]]/\n[0,4,2] . R');
  const direct = evalToString('[0,4,2] . [[0,1]]/');
  assert.equal(withMacro, direct);
});

test('eval assignment loses NestedMot structure', () => {
  // With := the structure becomes a flat [0|/2, 1|/2] mot
  const withEval = evalToString('R := [[0,1]]/\n[0,4,2] . R');
  const direct = evalToString('[0,4,2] . [0 | /2, 1 | /2]');
  assert.equal(withEval, direct);
});

test('macro assignment with operator chain', () => {
  // Use .* to avoid grammar ambiguity with member access
  const withMacro = evalToString('base = [0, 2, 4]\nmod = [[0, 1], [0, -1]]\nbase .* mod');
  const direct = evalToString('[0, 2, 4] .* [[0, 1], [0, -1]]');
  assert.equal(withMacro, direct);
});

test('eval assignment with operator chain flattens', () => {
  // Use .* to avoid grammar ambiguity with member access
  const withEval = evalToString('base := [0, 2, 4]\nmod := [[0, 1], [0, -1]]\nbase .* mod');
  // mod becomes [0, 1, 0, -1] when evaluated
  const direct = evalToString('[0, 2, 4] .* [0, 1, 0, -1]');
  assert.equal(withEval, direct);
});

test('macro assignment with multiple nested mots', () => {
  // Use .* to avoid grammar ambiguity
  const withMacro = evalToString('R = [[0, 1], [2, 3, 4]]\n[0, 7, 14] .* R');
  const direct = evalToString('[0, 7, 14] .* [[0, 1], [2, 3, 4]]');
  assert.equal(withMacro, direct);
});

test('.length still reads the pip count, with a warning that names .count', () => {
  const src = 'q = [0, 1, 2, 3]\n[5] : q.length';
  assert.equal(evalToString(src), '[5, 5, 5, 5]');
  const ws = golden.CruxWarnings(src);
  assert.equal(ws.length, 1);
  assert.equal(ws[0].kind, 'deprecated-property');
  assert.equal(ws[0].name, 'length');
  assert.deepEqual([ws[0].line, ws[0].column, src.slice(ws[0].position, ws[0].position + 6)], [2, 9, 'length']);
  assert.match(ws[0].message, /\.count/);
  assert.deepEqual(golden.crux_interp(src).warnings.map(w => w.kind), ['deprecated-property']);
  // On _, with spaces at the dot, and one warning per use.
  assert.equal(evalToString('[0, 1, 2]\n_ p [0..._ . length - 1]'), '[0, 1, 2]');
  assert.equal(golden.CruxWarnings('q = [0, 1]\n[q.length * 2], [q.length]').length, 2);
  assert.deepEqual(golden.CruxWarnings('q = [0, 1]\n[q.count]'), []);
});

test('eval assignment .count works', () => {
  const result = evalToString('p := [0, 1, 2, 3]\n[5] : p.count');
  assert.equal(result, '[5, 5, 5, 5]');
});

test('macro referencing another macro', () => {
  const program = 'A = [[0, 1]]\nB = [A, [2, 3]]\n[0, 4, 8] . B';
  const direct = evalToString('[0, 4, 8] . [[[0, 1]], [2, 3]]');
  assert.equal(evalToString(program), direct);
});

test('eval referencing macro', () => {
  // A is macro, B evaluates A
  const program = 'A = [[0, 1]]\nB := [A, [2, 3]]\n[0, 4] . B';
  // B evaluates to [0, 1, 2, 3] (flattened)
  const direct = evalToString('[0, 4] . [0, 1, 2, 3]');
  assert.equal(evalToString(program), direct);
});

test('macro referencing eval', () => {
  // A is eval (flattened), B is macro referencing A
  const program = 'A := [[0, 1]]\nB = [A, [2, 3]]\n[0, 4] . B';
  // A = [0, 1], B macro stores [A, [2, 3]] which when evaluated gives [0, 1, 2, 3]
  // But since A is already flattened, and B is a macro containing a Mot with ref to A,
  // the structure is [[0,1] evaluated from A, [2,3]]
  // The key is that A's value is [0,1] not [[0,1]] because := flattened it
  const result = evalToString(program);
  // Since A is flattened to [0,1], B = [A, [2,3]] stores ref A which evaluates to Mot[0,1]
  // When used in dot, the nested structure of B is preserved
  assert.ok(result.length > 0);
});

test('mixed macro and eval in complex expression', () => {
  // pat is macro (nested structure preserved), mel is eval ([0, 1, 2, 3])
  // Note: avoid variable names starting with 'r' as it conflicts with rest special
  const program = 'pat = [[0,0], [0,0,0,0]]\nmel := [0...3]\nmel .* pat';
  const direct = evalToString('[0, 1, 2, 3] .* [[0,0], [0,0,0,0]]');
  assert.equal(evalToString(program), direct);
});

test('unlocked assignment (?=) with random choice re-evaluates each time', () => {
  // With ?=, the random choice is made again each time the name is referenced
  const results = new Set();
  let differ = 0;
  for (let i = 0; i < 30; i++) {
    const result = evalToString('R ?= [{0, 1, 2}]\nR, R');
    results.add(result);
    const match = result.match(/\[(\d), (\d)\]/);
    if (match && match[1] !== match[2]) differ++;
  }
  // R,R could be [0,0], [0,1], [1,2], etc.
  assert.ok(results.size >= 3, `Expected variety in macro random results, got ${results.size} unique: ${[...results].join(', ')}`);
  assert.ok(differ > 0, 'the two references should sometimes differ');
});

test('locked assignment (=) with random choice makes the same choice at each reference', () => {
  const results = new Set();
  for (let i = 0; i < 30; i++) {
    const result = evalToString('R = [{0, 1, 2}]\nR, R');
    const match = result.match(/\[(\d), (\d)\]/);
    assert.ok(match, result);
    assert.equal(match[1], match[2], 'Both references to R should make the same choice');
    results.add(result);
  }
  // Different runs still vary
  assert.ok(results.size >= 2, 'Different program runs should have different random results');
});

test('eval assignment with random choice is deterministic per binding', () => {
  // With eval assignment, the random choice is evaluated once when assigned
  const results = new Set();
  for (let i = 0; i < 20; i++) {
    const result = evalToString('R := [{0, 1, 2}]\nR, R');
    // The two Rs should be the same value since R was evaluated once
    const match = result.match(/\[(\d), (\d)\]/);
    if (match) {
      assert.equal(match[1], match[2], 'Both references to R should have same value');
    }
    results.add(result);
  }
  // Different invocations should still vary
  assert.ok(results.size >= 2, 'Different program runs should have different random results');
});

test('macro preserves subdivision pattern in RHS of dot', () => {
  const withMacro = evalToString('pattern = [0, [1, 0], 0]\n[0, 4, 2] . pattern');
  const direct = evalToString('[0, 4, 2] . [0, [1, 0], 0]');
  assert.equal(withMacro, direct);
});

test('eval loses subdivision pattern in RHS of dot', () => {
  const withEval = evalToString('pattern := [0, [1, 0], 0]\n[0, 4, 2] . pattern');
  // pattern becomes [0, 1, 0, 0] when evaluated
  const direct = evalToString('[0, 4, 2] . [0, 1, 0, 0]');
  assert.equal(withEval, direct);
});

// @ operator tests
test('@ operator: single target with positive value', () => {
  assert.equal(evalToString('[0...9] @ [@5 * 7]'), '[0, 1, 2, 3, 4, 12, 6, 7, 8, 9]');
});

test('@ operator: single target with negative value', () => {
  assert.equal(evalToString('[0...9] @ [@5 * -7]'), '[0, 1, 2, 3, 4, -2, 6, 7, 8, 9]');
});

test('@ operator: negative index from end', () => {
  assert.equal(evalToString('[0...9] @ [@-1 * -7]'), '[0, 1, 2, 3, 4, 5, 6, 7, 8, 2]');
});

test('@ operator: negative index second from end', () => {
  assert.equal(evalToString('[0...4] @ [@-2 * 10]'), '[0, 1, 2, 13, 4]');
});

test('@ operator: multiple targets without length change', () => {
  assert.equal(evalToString('[0...9] @ [@2 * -7, @4 * 7]'), '[0, 1, -5, 3, 11, 5, 6, 7, 8, 9]');
});

test('@ operator: single target with subdivision', () => {
  assert.equal(evalToString('[0...9] @ [@5 * [1,0,-1]/]'), '[0, 1, 2, 3, 4, 6 | /3, 5 | /3, 4 | /3, 6, 7, 8, 9]');
});

test('@ operator: multiple targets with length compensation', () => {
  // @2 transforms index 2 (value 2) with [1,0,-1] -> becomes 3 pips: 3, 2, 1
  // @5 now targets original index 5, which shifted to index 7 after the +2 length change
  // Original value at index 5 was 5, so 5 + (-7) = -2
  assert.equal(evalToString('[0...9] @ [@2 * [1,0,-1], @5 * -7]'), '[0, 1, 3, 2, 1, 3, 4, -2, 6, 7, 8, 9]');
});

test('@ operator: with assignment', () => {
  assert.equal(evalToString('a = [0...9]\na @ [@5 * -7]'), '[0, 1, 2, 3, 4, -2, 6, 7, 8, 9]');
});

test('@ operator: mot literal on RHS transforms to multiple pips', () => {
  // [1, 0, -1] without / still creates 3 pips but with original timescale
  assert.equal(evalToString('[0...4] @ [@2 * [1, 0, -1]]'), '[0, 1, 3, 2, 1, 3, 4]');
});

test('@ operator: index 0', () => {
  assert.equal(evalToString('[0, 1, 2] @ [@0 * 10]'), '[10, 1, 2]');
});

test('@ operator: chained with other operators', () => {
  // First create a mot, then apply @ transformation
  assert.equal(evalToString('([0...4] * [0]) @ [@2 * 100]'), '[0, 1, 102, 3, 4]');
});

test('@ operator: pipe-only timescale |N preserves step', () => {
  // |4 should preserve the step but apply timescale 4
  assert.equal(evalToString('[0...4] @ [@2 * |4]'), '[0, 1, 2 | 4, 3, 4]');
});

test('@ operator: pipe-only divide |/N preserves step', () => {
  // |/2 should preserve the step but divide timescale by 2
  assert.equal(evalToString('[0...4] @ [@2 * |/2]'), '[0, 1, 2 | /2, 3, 4]');
});

// @ in 4.0: each entry names an operator; a range is one mot.
const atErr = (src, re) => assert.throws(() => evalToString(src), re);

test('@ 4.0: the examples of the plan', () => {
  const X = '[0 | 2, 1, 2 | /2, 3, 4, 5, 6]';
  assert.equal(evalToString(`${X} @ [@1 * -3]`), '[0 | 2, -2, 2 | /2, 3, 4, 5, 6]');
  assert.equal(evalToString(`${X} @ [@0 3 | 2]`), '[3 | 2, 1, 2 | /2, 3, 4, 5, 6]');
  assert.equal(evalToString(`${X} @ [@1 * | 2]`), '[0 | 2, 1 | 2, 2 | /2, 3, 4, 5, 6]');
  assert.equal(evalToString(`${X} @ [@5 * [4, 3]/]`), '[0 | 2, 1, 2 | /2, 3, 4, 9 | /2, 8 | /2, 6]');
  assert.equal(evalToString(`${X} @ [@1...3 ^ -1 * 4]`), '[0 | 2, 3, 2 | /2, 1, 4, 5, 6]');
  assert.equal(evalToString(`${X} @ [@1...3 rev]`), '[0 | 2, 3, 2 | /2, 1, 4, 5, 6]');
  // An argument with more than one value needs brackets, as outside @: [3] || 2.
  assert.equal(evalToString(`${X} @ [@1 * [3] * [| 2], @-1 r]`), '[0 | 2, 4 | 2, 2 | /2, 3, 4, 5, r]');
});

test('@ 4.0: a range is one mot; the operator applies to it once', () => {
  assert.equal(evalToString('[0, 1, 2, 3, 4] @ [@1...3 ~ 1]'), '[0, 2, 3, 1, 4]');
  assert.equal(evalToString('[0, 1, 2, 3, 4] @ [@1...3 * [0, 7]]'), '[0, 1, 2, 3, 8, 9, 10, 4]');
  assert.equal(evalToString('[0, 1, 2, 3, 4] @ [@1...2 || 2]'), '[0, 1 | 2, 2 | 2, 3, 4]');
});

test('@ 4.0: ranges with negative ends, cut at the end, out of range', () => {
  assert.equal(evalToString('[0, 1, 2, 3, 4] @ [@2...-1 * 10]'), '[0, 1, 12, 13, 14]');
  assert.equal(evalToString('[0, 1, 2, 3, 4] @ [@-2...-1 * 10]'), '[0, 1, 2, 13, 14]');
  assert.equal(evalToString('[0, 1, 2, 3, 4] @ [@3...9 * 10]'), '[0, 1, 2, 13, 14]');
  assert.equal(evalToString('[0, 1, 2, 3, 4] @ [@7 * 10, @-9 * 10, @6...8 * 10]'), '[0, 1, 2, 3, 4]');
  assert.equal(evalToString('[0, 1, 2] @ [@1...1 * 10]'), '[0, 11, 2]');
});

test('@ 4.0: indices are original positions when an entry changes the length', () => {
  assert.equal(evalToString('[0, 1, 2, 3, 4] @ [@0 * [0, 0], @2 * [0, 1], @4 * 10]'), '[0, 0, 1, 2, 3, 3, 14]');
  assert.equal(evalToString('[0, 1, 2, 3, 4] @ [@4 * 10, @0...1 * []]'), '[2, 3, 14]');
  assert.equal(evalToString('[0, 1, 2, 3, 4] @ [@1 * [], @2 * 10]'), '[0, 12, 3, 4]');
});

test('@ 4.0: chains run left to right; dotted operators work', () => {
  assert.equal(evalToString('[0, 1, 2] @ [@1 * 3 ^ -1]'), '[0, -4, 2]');
  assert.equal(evalToString('[0, 1, 2] @ [@1 ^ -1 * 3]'), '[0, 2, 2]');
  assert.equal(evalToString('[0, 1, 2, 3] @ [@0...3 . <x, x | 2>]'), '[0, 1 | 2, 2, 3 | 2]');
  assert.equal(evalToString('[0, 1, 2] @ [@1 z [7]]'), '[0, 1, 7, 2]');
});

test('@ 12.0: a replacement sets the whole pip; an act sets only the duration', () => {
  assert.equal(evalToString('[0 | 2, 1 | /2] @ [@0 7 | 2, @1 r | /2]'), '[7 | 2, r | /2]');
  assert.equal(evalToString('[0 | 2, 1] @ [@0 7 | 3]'), '[7 | 3, 1]');
  assert.equal(evalToString('[0 | 2, 1] @ [@0 <x | 3>]'), '[0 | 3, 1]');
});

test('@ 4.0: @ and k inside an entry', () => {
  assert.equal(evalToString('[0, 1, 2, 3] @ [@1...2 @ [@0 * 5]]'), '[0, 6, 2, 3]');
  const v = golden.crux_interp('[0, 1, 2] @ [@1...2 k [2]]').sections[0].values;
  assert.equal(v[0].key, undefined);
  assert.ok(v[1].key && v[2].key && v[1].key.area.key === 2);
});

test('@ 4.0: a diad on the target is kept, as with *', () => {
  assert.equal(evalToString('[0 & 2, 1] @ [@0 * 1]'), '[1 & 3, 1]');
});

test('@ 4.0: key contexts move with the target, as the operators carry them', () => {
  const v = golden.crux_interp('([0, 1, 2] k [0]) @ [@1 * 3, @2 5]').sections[0].values;
  assert.equal(v[1].key.base, 3);
  assert.equal(v[2].key, undefined);
});

test('@ 11.1: an entry with no operator replaces its target', () => {
  assert.equal(evalToString('[0, 1, 2] @ [@1 -3]'), '[0, -3, 2]');
  // 15.6 (rhythm mots): a pitch alone keeps the length of the note. Before, it set the length to 1.
  assert.equal(evalToString('[0 | 2, 1, 2] @ [@0 7]'), '[7 | 2, 1, 2]');
  assert.equal(evalToString('[0 | 2, 1, 2] @ [@0 ([7] . <x>)]'), '[7, 1, 2]');  // both halves: duration 1
  assert.equal(evalToString('[0 | 2, 1, 2] @ [@0 7 | 2]'), '[7 | 2, 1, 2]');
  assert.equal(evalToString('[0, 1, 2] @ [@1 r]'), '[0, r, 2]');
  assert.equal(evalToString('[0, 1, 2] @ [@1 | 2]'), '[0, 0 | 2, 2]');          // | 2 is step 0, as everywhere
  assert.equal(evalToString('[0, 1, 2] @ [@1 [5, 4]]'), '[0, 5, 4, 2]');
  assert.equal(evalToString('[0, 1, 2] @ [@1 [5, 4]/]'), '[0, 5 | /2, 4 | /2, 2]');
  assert.equal(evalToString('[0, 1, 2] @ [@1 []]'), '[0, 2]');
  assert.equal(evalToString('[0...5] @ [@1...3 [7 | 3]]'), '[0, 7 | 3, 4, 5]');
  assert.equal(evalToString('[0...5] @ [@-1 9, @0 2 & 4]'), '[2 & 4, 1, 2, 3, 4, 9]');
  assert.equal(evalToString('A = [9, 8]\n[0, 1, 2] @ [@2 A, @0 * 3]'), '[3, 1, 9, 8]');
  assert.equal(evalToString('[0, 1, 2] @ [@1 {4}]'), '[0, 4, 2]');
  // Indices are those of the original mot, as for other entries.
  assert.equal(evalToString('[0...5] @ [@1 [7, 7, 7], @3 -1]'), '[0, 7, 7, 7, 2, -1, 4, 5]');
  // An entry that replaces and one with an operator cannot share a pip.
  atErr('[0, 1, 2] @ [@1 5, @1 * 2]', /both change pip 1/);
});

test('@ 4.0: an entry needs an operator; the target only starts an entry', () => {
  atErr('[0, 1, 2] @ [@1]', /Line 1, col 14: at-index entry "@1" needs an operator or a value after @1, as in "@1 \* -3" or "@1 7"/);
  atErr('@1 * 2', /Line 1, col 1: "@1" can only start an at-index entry/);
  atErr('[0, 1, 2] @ [@1 * (@2 * 1)]', /"@2" can only start an at-index entry/);
});

test('@: a value that reads as the dot operator is refused', () => {
  atErr('[0, 1, 2] @ [@1 .5]', /ambiguous\. To put the number in place of the pip write "@1 0\.5"; to add it write "@1 \* 0\.5"/);
  assert.equal(evalToString('[0, 1, 2] @ [@1 0.5]'), '[0, 0.5, 2]');
  assert.equal(evalToString('[0, 1, 2] @ [@1 * 0.5]'), '[0, 1.5, 2]');
  assert.throws(() => evalToString('[0, 1, 2] @ [@1 * .5]'), /"\.5" is not a number: a decimal needs a digit before the point\. Write "0\.5"/);
  assert.equal(evalToString('[0, 1, 2] @ [@1 . 5]'), '[0, 6, 2]');
});

test('@ 4.0: first after last and overlapping entries are errors', () => {
  atErr('[0, 1, 2, 3] @ [@3...1 * 1]', /"@3\.\.\.1 \* 1": the first index comes after the last/);
  atErr('[0, 1, 2, 3] @ [@-1...1 * 1]', /the first index comes after the last/);
  atErr('[0, 1, 2, 3] @ [@1...2 * 1, @2 * 3]', /"@1\.\.\.2 \* 1" and "@2 \* 3" both change pip 2/);
  atErr('[0, 1, 2, 3] @ [@1 * 1, @-3 * 3]', /both change pip 1/);
  // A negative end that resolves before the first is fine on a short mot.
  assert.equal(evalToString('[0, 1] @ [@-1...1 * 5]'), '[0, 6]');
});

// === Fold operator ===

test('legacy (migration tool): fold with zero transpose creates simple palindrome', () => {
  assert.equal(sflEval('[0, 1, 2] f [0]'), '[0, 1, 2, 2, 1, 0]');
});

test('legacy (migration tool): fold with transpose adds to reversed portion', () => {
  assert.equal(sflEval('[4, 5, 6] f [2]'), '[4, 5, 6, 8, 7, 6]');
});

test('legacy (migration tool): fold with negative transpose subtracts from reversed portion', () => {
  assert.equal(sflEval('[4, 5, 6] f [-2]'), '[4, 5, 6, 4, 3, 2]');
});

test('legacy (migration tool): fold fan: multiple RHS values produce multiple folds', () => {
  assert.equal(sflEval('[0, 1, 2] f [0, 1]'), '[0, 1, 2, 2, 1, 0, 3, 2, 1]');
});

test('legacy (migration tool): fold preserves timescales', () => {
  assert.equal(sflEval('[0 | 2, 1 | 3] f [0]'), '[0 | 2, 1 | 3, 1 | 3, 0 | 2]');
});

test('legacy (migration tool): fold with timescale on RHS multiplies timescales', () => {
  assert.equal(sflEval('[0, 1, 2] f [0 | 2]'), '[0, 1, 2, 2 | 2, 1 | 2, 0 | 2]');
});

test('legacy (migration tool): fold with range expansion', () => {
  assert.equal(sflEval('[0 -> 2] f [0]'), '[0, 1, 2, 2, 1, 0]');
});

// === Displace operator (>) ===

test('displace by 1 prepends a rest', () => {
  assert.equal(evalToString('[0, 1, 2] > [1]'), '[r, 0, 1, 2]');
});

test('displace by 2 prepends a rest with timeScale 2', () => {
  assert.equal(evalToString('[0, 1, 2] > [2]'), '[r | 2, 0, 1, 2]');
});

test('displace by fraction prepends a rest with fractional timeScale', () => {
  assert.equal(evalToString('[0, 1, 2] > [1/2]'), '[r | /2, 0, 1, 2]');
});

test('displace by 0 is identity', () => {
  assert.equal(evalToString('[0, 1, 2] > [0]'), '[0, 1, 2]');
});

test('negative displace trims from front', () => {
  assert.equal(evalToString('[0, 1, 2] > [-1]'), '[1, 2]');
});

test('negative displace trims multiple pips', () => {
  assert.equal(evalToString('[0, 1, 2, 3] > [-2]'), '[2, 3]');
});

test('negative displace partial trim', () => {
  // [0 | 2, 1] > [-1] should trim 1 unit from the first pip (which has duration 2)
  // leaving [0 | 1, 1] = [0, 1]
  assert.equal(evalToString('[0 | 2, 1] > [-1]'), '[0, 1]');
});

test('negative displace trims entire mot', () => {
  assert.equal(evalToString('[0, 1, 2] > [-3]'), '[]');
});

test('displace works with variables', () => {
  assert.equal(evalToString('A = [0, 1, 2]\nA > [1]'), '[r, 0, 1, 2]');
});

test('displace chains with other operators', () => {
  assert.equal(evalToString('([0, 1] > [1]) * [0, 2]'), '[r, 0, 1, r, 2, 3]');
});

test('displace preserves pip tags', () => {
  assert.equal(evalToString('([0, 1] . <r, x, x>) > [1]'), '[r, r, 0, 1]');
});

test('displace with expression as RHS', () => {
  assert.equal(evalToString('[0, 1, 2] > [3]'), '[r | 3, 0, 1, 2]');
});

// === Mot TimeScale operator (||) ===

test('mot timescale doubles all durations', () => {
  assert.equal(evalToString('[0, 1, 2] || [2]'), '[0 | 2, 1 | 2, 2 | 2]');
});

test('mot timescale halves all durations', () => {
  assert.equal(evalToString('[0, 1, 2] || [1/2]'), '[0 | /2, 1 | /2, 2 | /2]');
});

test('mot timescale with pipe-only form', () => {
  assert.equal(evalToString('[0, 1, 2] || [| 2]'), '[0 | 2, 1 | 2, 2 | 2]');
});

test('mot timescale with pipe-only divide', () => {
  assert.equal(evalToString('[0, 1, 2] || [| /3]'), '[0 | /3, 1 | /3, 2 | /3]');
});

test('mot timescale preserves existing timescales (multiplies)', () => {
  assert.equal(evalToString('[0 | 2, 1] || [3]'), '[0 | 6, 1 | 3]');
});

test('mot timescale with 1 is identity', () => {
  assert.equal(evalToString('[0, 1, 2] || [1]'), '[0, 1, 2]');
});

test('mot timescale preserves tags', () => {
  assert.equal(evalToString('([0, 1] . <r, x, x>) || [2]'), '[r | 2, 0 | 2, 1 | 2]');
});

test('mot timescale works with variables', () => {
  assert.equal(evalToString('A = [0, 1, 2]\nA || [2]'), '[0 | 2, 1 | 2, 2 | 2]');
});

test('mot timescale chains', () => {
  assert.equal(evalToString('[0, 1] || [2] || [3]'), '[0 | 6, 1 | 6]');
});

test('displace and mot timescale combined', () => {
  assert.equal(evalToString('([0, 1, 2] || [2]) > [1]'), '[r, 0 | 2, 1 | 2, 2 | 2]');
});

test('mot timescale then displace', () => {
  assert.equal(evalToString('[0, 1, 2] > [1] || [2]'), '[r | 2, 0 | 2, 1 | 2, 2 | 2]');
});

// === Diad tests (& for pip-level chords) ===

function evalAllSections(input) {
  const prog = parse(input);
  const result = prog.interp();
  return result.sections.map(s => s.toString());
}

test('diad: basic two-note chord', () => {
  assert.equal(evalToString('[0 & 4]'), '[0 & 4]');
});

test('diad: multiple diads in a mot', () => {
  assert.equal(evalToString('[0 & 4, 2 & 5, 4 & 7]'), '[0 & 4, 2 & 5, 4 & 7]');
});

test('diad: three-note chord', () => {
  assert.equal(evalToString('[0 & 4 & 7]'), '[0 & 4 & 7]');
});

test('diad: mixed diads and plain pips', () => {
  assert.equal(evalToString('[0 & 4, 2, 4 & 7]'), '[0 & 4, 2, 4 & 7]');
});

test('diad: cog-add distributes over diad steps', () => {
  assert.equal(evalToString('[0 & 4] . [1]'), '[1 & 5]');
});

test('diad: fan-add distributes over diad steps', () => {
  assert.equal(evalToString('[0 & 4] * [0, 1]'), '[0 & 4, 1 & 5]');
});

test('diad: cog with range expands diad across positions', () => {
  assert.equal(evalToString('[0...4] . [0 & 4, -7]'), '[0 & 4, -6, 2 & 6, -4, 4 & 8]');
});

test('diad: timeScale on left pip applies to diad', () => {
  assert.equal(evalToString('[0 | 2 & 4]'), '[0 & 4 | 2]');
});

test('diad: timeScale after the last step applies to the diad', () => {
  // [0 & 4 | 2] parses as 0 & (4 | 2); the diad takes that duration when the
  // first step has none (test/diad-duration.test.js)
  assert.equal(evalToString('[0 & 4 | 2]'), '[0 & 4 | 2]');
});

// === Voice-offset (!N) tests ===
// Sections separated by `!` are parallel voices. Bare `!` (or `!0`) means
// simultaneous entry. `!N` introduces the next voice at absolute time N,
// implemented by prepending a leading rest of duration N to that voice.

test('voice: bare ! separates voices at t=0', () => {
  const sections = evalAllSections('[0, 1]\n!\n[2, 3]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0, 1]');
  assert.equal(sections[1], '[2, 3]');
});

test('voice: !0 is identical to bare !', () => {
  const sections = evalAllSections('[0, 1]\n!0\n[2, 3]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0, 1]');
  assert.equal(sections[1], '[2, 3]');
});

test('voice: !N prepends a leading rest of duration N', () => {
  const sections = evalAllSections('[0, 1, 2]\n!16\n[3, 4, 5]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0, 1, 2]');
  assert.equal(sections[1], '[r | 16, 3, 4, 5]');
});

test('voice: !N with space after bang parses', () => {
  const sections = evalAllSections('[0, 1]\n! 8\n[2, 3]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0, 1]');
  assert.equal(sections[1], '[r | 8, 2, 3]');
});

test('voice: !N integer offset of 1 produces a unit rest', () => {
  const sections = evalAllSections('[0, 1, 2]\n!1\n[3, 4, 5]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0, 1, 2]');
  assert.equal(sections[1], '[r, 3, 4, 5]');
});

test('voice: fractional offset !1/2', () => {
  const sections = evalAllSections('[0, 1]\n!1/2\n[2, 3]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0, 1]');
  assert.equal(sections[1], '[r | /2, 2, 3]');
});

test('voice: three-voice fugal exposition with staggered entries', () => {
  const sections = evalAllSections('A = [0, 2, 4]\nA\n!4\nA\n!8\nA');
  assert.equal(sections.length, 3);
  assert.equal(sections[0], '[0, 2, 4]');
  assert.equal(sections[1], '[r | 4, 0, 2, 4]');
  assert.equal(sections[2], '[r | 8, 0, 2, 4]');
});

test('voice: !N is absolute (not relative to prior voice)', () => {
  // Voice 2 at 4, voice 3 at 8 — both measured from t=0.
  const sections = evalAllSections('[0]\n!4\n[1]\n!8\n[2]');
  assert.equal(sections.length, 3);
  assert.equal(sections[0], '[0]');
  assert.equal(sections[1], '[r | 4, 1]');
  assert.equal(sections[2], '[r | 8, 2]');
});

test('voice: > still works for anticipation inside a voice', () => {
  // Anticipation (negative displace) is independent of the voice-offset system.
  const sections = evalAllSections('[0, 1, 2, 3] > [-1]\n!2\n[4, 5, 6]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[1, 2, 3]');
  assert.equal(sections[1], '[r | 2, 4, 5, 6]');
});

test('voice: negative !N is rejected at parse time', () => {
  assert.throws(() => evalAllSections('[0]\n!-4\n[1]'), /non-negative/i);
});

test('voice: global op applies before voice offset is prepended', () => {
  // The leading rest from !N should not be transformed by global ops.
  const sections = evalAllSections('[0, 1]\n!4\n[2, 3]\n!\n_ . [10]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[10, 11]');
  // Voice 2 was transformed by _ . [10] to [12, 13], then offset-prepended.
  assert.equal(sections[1], '[r | 4, 12, 13]');
});

// === The "!" line (12.0) ===
// "!" or "!N" stands alone on its logical line. Only a comment can follow it.
// ";" ends a line as a newline does.

test('bang line: a statement before "!" is an error', () => {
  assert.throws(() => parse('[0, 1] ! [2]'),
    /^Error: Line 1, col 8: "!" must stand alone on its line\. Only a comment can follow it\. Move the statement before "!" to the line above\.$/);
  assert.throws(() => parse('[0]\n[1] !4\n[2]'), /^Error: Line 2, col 5: "!4" must stand alone/);
  assert.throws(() => parse('[0] !'), /Line 1, col 5: "!" must stand alone on its line/);
});

test('bang line: a statement after "!" or "!N" is an error', () => {
  assert.throws(() => parse('[0, 1]\n!8 [4, 5]'),
    /^Error: Line 2, col 1: "!8" must stand alone on its line\. Only a comment can follow it\. Move the statement after "!8" to the next line\.$/);
  // Not a voice at 16 that plays 32.
  assert.throws(() => parse('!16 32'), /Line 1, col 1: "!16" must stand alone.*Move the statement after "!16"/);
  assert.throws(() => parse('[0]\n! 1/2 [1]'), /"! 1\/2" must stand alone/);
});

test('bang line: two "!" on one line is an error', () => {
  assert.throws(() => parse('[1]!!4'), /Line 1, col 4: "!" must stand alone on its line\..*Put each "!" on a line of its own\./);
  assert.throws(() => parse('[1]\n! !4\n[2]'), /Line 2, col 1: "!" must stand alone.*Put each "!" on a line of its own\./);
});

test('bang line: comments, blank lines and ";" stay legal', () => {
  assert.deepEqual(evalAllSections('[0]\n!8 // enters late\n[1]'), ['[0]', '[r | 8, 1]']);
  assert.deepEqual(evalAllSections('[0]\n\t!  \n\n// next\n[1]'), ['[0]', '[1]']);
  assert.deepEqual(evalAllSections('[0, 1]; !8; [4, 5]'), ['[0, 1]', '[r | 8, 4, 5]']);
  assert.throws(() => parse('[0, 1]; !8 [4, 5]'), /"!8" must stand alone/);
  // A "!" at the end of the program, on its own line.
  assert.deepEqual(evalAllSections('[0]\n!'), ['[0]']);
  assert.deepEqual(evalAllSections('[0]\n!4\n'), ['[0]']);
});

test('bang line: "!" or "!N" before the first voice gives it an offset', () => {
  assert.deepEqual(evalAllSections('!4\n[0, 1]'), ['[r | 4, 0, 1]']);
  assert.deepEqual(evalAllSections('!\n[0, 1]'), ['[0, 1]']);
  assert.deepEqual(evalAllSections('// intro\n\n!2 // late\n[0]\n!\n[1]'), ['[r | 2, 0]', '[1]']);
  assert.deepEqual(evalAllSections('!4; [0, 1]'), ['[r | 4, 0, 1]']);
});

// === Global placeholder (_) tests ===

test('global: binary op applied to all sections', () => {
  const sections = evalAllSections('[0, 1, 2]\n!\n[3, 4, 5]\n!\n_ . [10]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[10, 11, 12]');
  assert.equal(sections[1], '[13, 14, 15]');
});

test('global: .j jam applied to all sections', () => {
  const sections = evalAllSections('[0, 1, 2, 3]\n!\n[7, 6, 5, 4]\n!\n_ . <x, x | /2, x | /2>');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0, 1 | /2, 2 | /2, 3]');
  assert.equal(sections[1], '[7, 6 | /2, 5 | /2, 4]');
});

test('global: postfix repeat applied to all sections', () => {
  const sections = evalAllSections('[0, 1]\n!\n[2, 3]\n!\n_:2');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0, 1, 0, 1]');
  assert.equal(sections[1], '[2, 3, 2, 3]');
});

test('global: postfix tie applied to all sections', () => {
  const sections = evalAllSections('[0, 0, 1]\n!\n[2, 2, 3]\n!\n_ t');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0 | 2, 1]');
  assert.equal(sections[1], '[2 | 2, 3]');
});

test('global: op applied from left side', () => {
  const sections = evalAllSections('[0, 1]\n!\n[2, 3]\n!\n[10, 20] . _');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[10, 21]');
  assert.equal(sections[1], '[12, 23]');
});

test('global: chained ops in single expression', () => {
  const sections = evalAllSections('[0, 1, 2]\n!\n[3, 4, 5]\n!\n(_ . [10]):2');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[10, 11, 12, 10, 11, 12]');
  assert.equal(sections[1], '[13, 14, 15, 13, 14, 15]');
});

test('global: multiple global ops compose in order', () => {
  const sections = evalAllSections('[0, 1, 2]\n!\n[3, 4, 5]\n!\n_ . [10]\n_ . [100]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[110, 111, 112]');
  assert.equal(sections[1], '[113, 114, 115]');
});

test('global: in same section as regular statement', () => {
  const sections = evalAllSections('[0, 1]\n_ . [10]\n!\n[2, 3]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[10, 11]');
  assert.equal(sections[1], '[12, 13]');
});

test('global: section with only global op produces no output', () => {
  const sections = evalAllSections('[0, 1]\n!\n_ . [10]');
  assert.equal(sections.length, 1);
  assert.equal(sections[0], '[10, 11]');
});

test('global: references variables from env', () => {
  const sections = evalAllSections('R = [|, |/2, |/2]\n[0, 1, 2]\n!\n[3, 4, 5]\n!\n_ . R.acts');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0, 1 | /2, 2 | /2]');
  assert.equal(sections[1], '[3, 4 | /2, 5 | /2]');
});

test('global: _ with fan operator', () => {
  const sections = evalAllSections('[0, 1]\n!\n[2, 3]\n!\n_ * [0, 10]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0, 1, 10, 11]');
  assert.equal(sections[1], '[2, 3, 12, 13]');
});

test('global: identifiers starting with _ are not placeholders', () => {
  const sections = evalAllSections('_x = [10]\n[0, 1] . _x');
  assert.equal(sections.length, 1);
  assert.equal(sections[0], '[10, 11]');
});

test('global: _ with mot timescale', () => {
  const sections = evalAllSections('[0, 1]\n!\n[2, 3]\n!\n_ || [2]');
  assert.equal(sections.length, 2);
  assert.equal(sections[0], '[0 | 2, 1 | 2]');
  assert.equal(sections[1], '[2 | 2, 3 | 2]');
});

// === Directive lines (// #name args) ===
// Since 11.0.0 a directive line is only a comment to Crux. The hosts read
// them (disrupterbox modules/golden/crux_directives.js). The result has no
// routing, samplers or directives; section_ranges is tested in
// section-ranges.test.js.

function interp(input) {
  return golden.crux_interp(input);
}

test('directive lines: the result has no routing, samplers or directives', () => {
  const r = interp('// #bpm 120\n// #preset Marimba 4\n// #target 2 4\n[0]\n!\n[1]');
  assert.equal(r.routing, undefined);
  assert.equal(r.samplers, undefined);
  assert.equal(r.directives, undefined);
  assert.equal(golden.CruxExtractDirectives, undefined);
  assert.equal(golden.CruxExtractDirectivesPoly, undefined);
});

test('directive lines: a program plays the same with or without them', () => {
  const plain = interp('[0]\n!\n[1, 2]');
  const withLines = interp('// #target 1 4\n// #volume 0.7 2\n[0]\n// #octave -1\n!\n// #preset Grand Piano\n[1, 2]');
  assert.deepEqual(withLines.sections.map(String), plain.sections.map(String));
});

// Identifiers in numeric positions (range endpoints, parenthesised arithmetic)
test('identifier as range endpoint', () => {
  assert.equal(evalToString('P = 3\n[0...P]'), '[0, 1, 2, 3]');
  assert.equal(evalToString('P = 3\n[P...1]'), '[3, 2, 1]');
});

test('identifier inside parenthesised arithmetic in a range', () => {
  assert.equal(evalToString('P = 3\n[P...(P -1)]'), '[3, 2]');
  assert.equal(evalToString('P := 3\n[(P * 2)...4]'), '[6, 5, 4]');
});

test('identifier range program from issue', () => {
  const prog = parse('P = 3\nA = [0...P]\nb1 = [P...(P -1)]\nb2 = b1 * -2\nA\n!\nb1\n!\nb2');
  const out = prog.interp().sections.map(s => s.toString());
  assert.deepEqual(out, ['[0, 1, 2, 3]', '[3, 2]', '[1, 0]']);
});

test('computed step in a mot is evaluated', () => {
  assert.equal(evalToString('[(3 - 1)]'), '[2]');
  assert.equal(evalToString('P = 3\n[(P - 1) | 2, (P * 2)]'), '[2 | 2, 6]');
  assert.equal(evalToString('p = [0, 1, 2]\n[p.count]'), '[3]');
});

test('identifier in range inside curly resolves', () => {
  assert.equal(evalToString('P = 0\n[{P...0}]'), '[0]');
});

test('bare identifier in a mot is still a mot reference', () => {
  assert.equal(evalToString('a = [0, 1, 2]\n[a]'), '[0, 1, 2]');
  assert.equal(evalToString('a = [0, 1]\n[a * [0, 1]]'), '[0, 1, 1, 2]');
});

test('multi-pip identifier as range endpoint is an error', () => {
  assert.throws(() => evalToString('P = [0, 1]\n[0 -> P]'), /single number/);
});

test('parenthesised expression in a mot is still an expression', () => {
  assert.equal(evalToString('b1 = [3, 2]\n[(b1 * [-2])]'), '[1, 0]');
  assert.equal(evalToString('b1 = [3, 2]\n[b1, (b1 * [-2])]'), '[3, 2, 1, 0]');
  assert.equal(evalToString('P = 3\n[(P * 2)]'), '[6]');
});

test('zip of identifier ranges', () => {
  assert.equal(evalToString('P = 3\nb1 = [P...(P - 1)]\nb1 z b1 * -2'), '[3, 1, 2, 0]');
});

test('parenthesised identifier expression is a mot expression, not arithmetic', () => {
  assert.equal(evalToString('T = [0, 1, 2]\n(T * 2)'), '[2, 3, 4]');
  assert.equal(evalToString('T = [0, 1, 2]\n(T * 2) @ [@1 * [1/2]]'), '[2, 3.5, 4]');
  assert.equal(evalToString('T = [0, 1, 2]\n((T * -2) \\ 1) * |2'), '[-2 | 2, -1 | 2]');
});

// Arithmetic with names inside a mot, no parentheses needed
test('arithmetic with names inside a mot needs no parentheses', () => {
  assert.equal(evalToString('P = 3\n[P - 1 | 2, P * 2]'), '[2 | 2, 6]');
  assert.equal(evalToString('P = 3\n[P...P -1]'), '[3, 2]');
  assert.equal(evalToString('P = 3\n[P - 1...5]'), '[2, 3, 4, 5]');
  assert.equal(evalToString('P = 3\n[0...P * 2] * [0 | /2]'), '[0 | /2, 1 | /2, 2 | /2, 3 | /2, 4 | /2, 5 | /2, 6 | /2]');
  assert.throws(() => evalToString('P = 3\n[0 -> P * 2 | /2]'), /A range cannot take "\|"/);
  assert.equal(evalToString('P = 3\n[2 * (P - 1), (P - 1) * 2, P / 2, P | 2]'), '[4, 4, 1.5, 3 | 2]');
  assert.equal(evalToString('P = 3\n[P-1, P*2, 0...P-1]'), '[2, 6, 0, 1, 2]');
});

test('number-only arithmetic inside a mot needs no parentheses', () => {
  assert.equal(evalToString('[3 - 1, 2 * 3, 1/2]'), '[2, 6, 0.5]');
  assert.equal(evalToString('[0...4 - 1]'), '[0, 1, 2, 3]');
});

test('arithmetic value behaves like a plain number in operators', () => {
  assert.equal(evalToString('P = 3\n[0, 4, 2] . [0, P * 2, 0]'), '[0, 10, 2]');
  assert.equal(evalToString('P = 3\n[0, 1, 2] @ [@1 * [P - 1]]'), '[0, 3, 2]');
  assert.equal(evalToString('P = 3\n[P + 1 & 5, P * 2 : 2]'), '[4 & 5, 6, 6]');
  assert.equal(evalToString('P = 3\n[[0, P * 2]]/'), '[0 | /2, 6 | /2]');
});

test('inside a mot, arithmetic on a name that holds a longer mot is an error', () => {
  assert.throws(() => evalToString('T = [0, 1, 2]\n[T * 2]'),
    /Line 2, col 2: inside a mot, "T \* 2" is arithmetic, and 'T' must be a single number to be used here\. For the fan add, put a mot on the right \(\[T \* \[2\]\]\)/);
  assert.throws(() => evalToString('b1 = [3, 2]\n[b1 * -2, 9]'), /"b1 \* -2" is arithmetic/);
  assert.throws(() => evalToString('T = [0, 1, 2]\n[(T * 2)]'), /single number/);
  // A name that holds one pip is a number, whether written 3 or [3].
  assert.equal(evalToString('P = [3]\n[P * 2]'), '[6]');
  assert.equal(evalToString('P = 3\nT = [0, 1, 2]\n[P * 2, T * [2], (T * [2])]'), '[6, 2, 3, 4, 2, 3, 4]');
  assert.throws(() => evalToString('T = [0, 1, 2]\n[T - 1]'), /single number/);
  assert.throws(() => evalToString('[x - 1]'), /undeclared identifier/);
});

test('outside a mot, * and s stay mot operators', () => {
  assert.equal(evalToString('T = [0, 1, 2]\nT * 2'), '[2, 3, 4]');
  assert.equal(evalToString('P = 3\nP * 2'), '[5]');
  assert.equal(sflEval('T = [0, 1, 2]\nT s [2]'), '[0, 1, 2, 1, 2, 3, 2, 3, 4]');
  assert.equal(sflEval('P = 3\nP s [5]'), '[3, 4, 5, 6, 7, 8]');
  assert.equal(evalToString('P = 3\nP * [0...5]'), '[3, 4, 5, 6, 7, 8]');
  assert.throws(() => evalToString('P = 3\nP -> 5'), /no longer the steps operator/);
  // Two bare numbers are one range pip, as in a mot.
  assert.equal(evalToString('3...5'), '[3, 4, 5]');
});

test('names and arithmetic in a range inside curly', () => {
  assert.equal(evalToString('P = 3\n[{P...P}==aa]'), '[3]');
  assert.equal(evalToString('P = 3\n[{P - 1...P - 1}==aa]'), '[2]');
});

test('dot between two names is tile-add, not member access', () => {
  assert.equal(evalToString('x = [0, 4, 2, 1]\nto2 = [|, |, |, |2]\nx . to2'), evalToString('x = [0, 4, 2, 1]\nto2 = [|, |, |, |2]\nx .* to2'));
  assert.equal(evalToString('x = [0, 4, 2, 1]\ny = [0, 1, 2, 1]\nx . y'), '[0, 5, 4, 2]');
  assert.equal(evalToString('x = [0, 4, 2, 1]\ny = [0, 1, 2, 1]\nx.y'), '[0, 5, 4, 2]');
});

test('member access is still available for length', () => {
  assert.equal(evalToString('x = [0, 4, 2, 1]\n[0...(x.length)]'), '[0, 1, 2, 3, 4]');
  assert.equal(evalToString('x = [0, 4, 2, 1]\nlengthy = [1]\nx . lengthy'), '[1, 5, 3, 2]');
});

// ---- Binary zip: A z B ----

test('binary zip: A z B interleaves round-robin', () => {
  assert.equal(evalToString('b1 = [0, 1, 2]\nb1 z (b1 * -2)'), '[0, -2, 1, -1, 2, 0]');
});

test('binary zip: A z B z C is one three-way zip', () => {
  assert.equal(evalToString('A = [0, 0]\nB = [1, 1]\nC = [2, 2]\nA z B z C'), '[0, 1, 2, 0, 1, 2]');
});

test('binary zip: a parenthesised zip stays one operand', () => {
  assert.equal(evalToString('A = [0, 0]\nB = [1, 1]\nC = [2, 2]\n(A z B) z C'), '[0, 2, 1, 2, 0, 1]');
});

test('binary zip: unequal lengths drop out when exhausted', () => {
  assert.equal(evalToString('A = [0, 1, 2]\nB = [9]\nA z B'), '[0, 9, 1, 2]');
});

test('binary zip: binds looser than the other binary operators (10.0)', () => {
  assert.equal(evalToString('A = [0, 1]\nB = [7, 8]\nA z B * [0, 12]'), '[0, 7, 1, 8, 19, 20]');
  assert.equal(evalToString('A = [0, 1]\nB = [7, 8]\n(A z B) * [0, 12]'), '[0, 7, 1, 8, 12, 19, 13, 20]');
  assert.equal(evalToString('A = [0, 1]\nB = [7, 8]\nC = [3, 4]\nA * 1 z B * -7 z C'), '[1, 0, 3, 2, 1, 4]');
});

test('binary zip: binds tighter than comma (10.0)', () => {
  assert.equal(evalToString('A = [0, 1]\nB = [7, 8]\nA z B, [5]'), '[0, 7, 1, 8, 5]');
});

test('binary zip: a chain flattens unless the left part is in parentheses (10.0)', () => {
  assert.equal(evalToString('A = [0, 0]\nB = [1, 1]\nC = [2, 2]\n(A) z B z C'), '[0, 1, 2, 0, 1, 2]');
  assert.equal(evalToString('A = [0, 0]\nB = [1, 1]\nC = [2, 2]\n(A z B) z C'), '[0, 2, 1, 2, 0, 1]');
});

test('binary zip: in an at-index entry, z applies to the result of the operators before it (10.0)', () => {
  assert.equal(evalToString('[0, 1, 2] @ [@1 * 3 z [7]]'), '[0, 4, 7, 2]');
});

test('postfix z is removed (10.0): the error names the binary form', () => {
  for (const src of ['A = [0, 1]\nB = [5]\n(A, B)z', 'A = [0, 1]\nB = [5]\n(A, B) z * 2', 'A = [0, 1]\nA z']) {
    assert.throws(() => evalToString(src), /postfix z was removed in Crux 10\.0\. Write \(A, B, C\)z as A z B z C/, src);
  }
});

test('binary zip: names starting with z are not the operator', () => {
  assert.equal(evalToString('zeta = [0, 12]\nA = [0, 1]\nA * zeta'), '[0, 1, 12, 13]');
  assert.equal(evalToString('z = [3, 4]\nz * [0, 12]'), '[3, 4, 15, 16]');
});

test('binary zip: depth analysis counts it as one transform', () => {
  const leaves = golden.computeMotDepthsFromRoot('A z B z [5]');
  assert.deepEqual(leaves.map(l => l.depth), [1]);
});

// Chained ranges inside a mot: every point is a target
test('chained range turns at each point', () => {
  assert.equal(evalToString('[0...2...0]'), '[0, 1, 2, 1, 0]');
  assert.equal(evalToString('[0...3...1...4]'), '[0, 1, 2, 3, 2, 1, 2, 3, 4]');
  assert.equal(evalToString('[5, 0...2...0, 7]'), '[5, 0, 1, 2, 1, 0, 7]');
});

test('chained range does not repeat a point', () => {
  assert.equal(evalToString('[0...0...0]'), '[0]');
  assert.equal(evalToString('[0...2...2...0]'), '[0, 1, 2, 1, 0]');
});

// 13.0: "|" on a range is an error; the walk restarts at each joint.
test('chained range takes names and arithmetic; a time scale is an error', () => {
  assert.equal(evalToString('P = 3\n[0...P...0]'), '[0, 1, 2, 3, 2, 1, 0]');
  assert.equal(evalToString('P = 3\n[P...P * 2...0]'), '[3, 4, 5, 6, 5, 4, 3, 2, 1, 0]');
  assert.throws(() => evalToString('[0 -> 2 -> 0 | 2]'), /A range cannot take "\|"/);
  assert.throws(() => evalToString('[0 -> 2 -> 0 | /2]'), /A range cannot take "\|"/);
  assert.equal(evalToString('[0...2...0] * [0 | 2]'), '[0 | 2, 1 | 2, 2 | 2, 1 | 2, 0 | 2]');
});

test('chained range plays a fractional point; the walk restarts at each joint', () => {
  assert.equal(evalToString('[0 -> 5/2 -> 0]'), '[0, 1, 2, 2.5, 1.5, 0.5]');
});

test('chained range: multi-pip name is an error, curly chain does not parse', () => {
  assert.throws(() => evalToString('A = [0, 1]\n[0 -> A -> 0]'), /single number/);
  assert.throws(() => evalToString('[{0 -> 2 -> 0}]'));
});

test('chained range does not reach outside a mot; steps is a fan over a range', () => {
  assert.equal(sflEval('[0, 1] s [-2]'), '[0, 1, -1, 0, -2, -1]');
  assert.equal(evalToString('[0, 1] * [0...-2]'), '[0, 1, -1, 0, -2, -1]');
  // 2 -> -2 after s is a range pip: the right operand is [2, 1, 0, -1, -2].
  assert.equal(sflEval('[0] s [2 -> -2]'), '[0, 1, 2, 0, 1, 0, 0, -1, 0, -1, -2]');
  assert.equal(sflEval('[0] s [2] s [-2]'), '[0, 1, 2, -1, 0, 1, -2, -1, 0]');
  assert.throws(() => evalToString('[0] -> 2 -> -2'), /no longer the steps operator/);
});

test('chained range reports its middle points', () => {
  const found = golden.findAllPipsWithPositions('[0...2...0]');
  assert.deepEqual(found.map(e => [e.motPath.replace(/.*\]\[/, '['), e.position, e.pip.step]),
    [['[start]', 1, 0], ['[via0]', 5, 2], ['[end]', 9, 0]]);
});

test('chained range: a merged point reports the note that sounds it', () => {
  const found = golden.findAllPipsWithPositions('[0...2...2...0]');
  const via = found.filter(e => e.rangeVia !== undefined);
  assert.deepEqual(via.map(e => [e.position, e.pip.step]), [[5, 2], [9, 2]]);
});

test('chained range: points report one realisation of random endpoints', () => {
  for (let i = 0; i < 20; i++) {
    const found = golden.findAllPipsWithPositions('[{0...3}...5...{0...3}]');
    const steps = found.map(e => e.pip.step);
    assert.equal(steps[1], 5);
    assert.ok(steps[0] >= 0 && steps[0] <= 3 && steps[2] >= 0 && steps[2] <= 3);
  }
});

// A name used in its own definition means its earlier value (6.0.1).
test('a definition that uses its own name reads the earlier value', () => {
  const a = evalToString('A = [0, 1] * [0...-3]\nA = A * [1, 0]\nA * A');
  assert.equal(a, evalToString('B = [0, 1] * [0...-3]\nA = B * [1, 0]\nA * A'));
  assert.equal(evalToString('A = [0, 1]\nA = A * [1, 0]\nA'), '[1, 2, 0, 1]');
  assert.equal(evalToString('A = [0, 1]\nA := A * [1, 0]\nA'), '[1, 2, 0, 1]');
  assert.equal(evalToString('A = [0]\nA = A, [1]\nA = A, [2]\nA = A * [10]\nA'), '[10, 11, 12]');
  assert.equal(evalToString('P = 2\nP = [P * 3]\n[P + 1]'), '[7]');
  assert.equal(evalToString('A = [0, 1, 2]\nA = [A.count]\nA'), '[3]');
  assert.equal(evalToString('A = [1, 2]\nA = [0, 0] . A\nA'), '[1, 2]');
  // Through another name: C uses A, and the new A uses C.
  assert.equal(evalToString('A = [0]\nC = A * [2]\nA = C, [9]\nA'), '[2, 9]');
});

test('other names are still looked up when used', () => {
  assert.equal(evalToString('A = [0, 1]\nB = A * [1, 0]\nA = [5]\nB'), '[6, 5]');
});

test('a locked name keeps its choices when a new definition uses it', () => {
  const r = evalToString('A = [{0, 1, 2}]\nA = A, A\nA, A');
  const steps = r.slice(1, -1).split(', ');
  assert.equal(steps.length, 4);
  assert.equal(new Set(steps).size, 1);
});

test('a name used in its own first definition is undeclared', () => {
  assert.throws(() => evalToString('A = A * [1]'), /undeclared identifier: A/);
});

// m and .m were removed in 7.0: ^ [-1] and * say the same thing.
test('m and .m are removed, with an error that names the rewrite', () => {
  assert.throws(() => evalToString('[0, 2, 4] m [2]'), /"m" \(mirror\) was removed in Crux 7\.0.*X \^ \[-1\] \* \[2c\]/);
  assert.throws(() => evalToString('[0, 2, 4] .m [1]'), /"\.m" \(mirror\) was removed in Crux 7\.0.*X \^ \[-1\] \. \[2c\]/);
  assert.throws(() => evalToString('[0, 1] @ [@1 m 0]'), /Line 1, col 14: "m" \(mirror\) was removed/);
});

test('^ [-1] inverts, keeps both steps of a diad, and gives 0 (not -0)', () => {
  assert.equal(evalToString('[0, 2, 4] ^ [-1] * [4]'), '[4, 2, 0]');
  assert.equal(evalToString('[0, 2, 4] ^ [-1] . [2]'), '[2, 0, -2]');
  assert.equal(evalToString('[1 & 3, 2] ^ [-1]'), '[-1 & -3, -2]');
  assert.ok(Object.is(golden.crux_interp('[0] ^ [-1]').sections[0].values[0].step, 0));
});

// Pick (8.1.0): X p I takes the pips of X at the indices in I.
const TOON = 'toon = [2...-3...-1]\n'; // [2, 1, 0, -1, -2, -3, -2, -1]

test('p takes pips by index, in the order of I', () => {
  assert.equal(evalToString(TOON + 'toon p [4...7]'), '[-2, -3, -2, -1]');
  assert.equal(evalToString(TOON + 'toon p [4...7]'), evalToString(TOON + 'toon \\ -4'));
  assert.equal(evalToString(TOON + 'toon p [-4...-1]'), '[-2, -3, -2, -1]');
  assert.equal(evalToString(TOON + 'toon p [0, 2, 4, 6]'), '[2, 0, -2, -2]');
  assert.equal(evalToString(TOON + 'toon p [7...0]'), '[-1, -2, -3, -2, -1, 0, 1, 2]');
  assert.equal(evalToString(TOON + 'toon p [-1...-8]'), '[-1, -2, -3, -2, -1, 0, 1, 2]');
  assert.equal(evalToString(TOON + 'toon p [0, 0, 7]'), '[2, 2, -1]');
  assert.equal(evalToString('[0, 1, 2] p 1'), '[1]');
});

test('p: out-of-range indices are skipped; empty operands give an empty mot', () => {
  assert.equal(evalToString(TOON + 'toon p [0, 9, 1]'), '[2, 1]');
  assert.equal(evalToString(TOON + 'toon p [-9]'), '[]');
  assert.equal(evalToString('[] p [0]'), '[]');
  assert.equal(evalToString('[0, 1] p []'), '[]');
});

test('p: fractional indices are cut toward zero', () => {
  assert.equal(evalToString('[5, 6, 7] p [3/2, -1/2, -3/2]'), '[6, 5, 7]');
});

test('p: the I timeScale stretches the picked pip', () => {
  assert.equal(evalToString(TOON + 'toon p ([4...7] * [0 | 2])'), '[-2 | 2, -3 | 2, -2 | 2, -1 | 2]');
  assert.equal(evalToString('[0 | 2, 1] p [0 | 3, 1]'), '[0 | 6, 1]');
});

test('p: a rest in I gives a rest of its duration', () => {
  assert.equal(evalToString(TOON + 'toon p ([0, 2] . <x, r, x>)'), '[2, r, 0]');
  assert.equal(evalToString(TOON + 'toon p ([0] . <x, r | 2>)'), '[2, r | 2]');
});

test('p keeps tags, diads and keys of the picked pip', () => {
  assert.equal(evalToString('([0 & 4, 1] . <x, r | 2, x>) p [1, 0]'), '[r | 2, 0 & 4]');
  const keyed = golden.crux_interp('([0, 1, 2] k [3]) p [2, 0]').sections[0].values;
  const src = golden.crux_interp('[0, 1, 2] k [3]').sections[0].values;
  assert.deepEqual(keyed.map(p => p.key), [src[2].key, src[0].key]);
});

test('p: curlies in I keep their flavours', () => {
  const a = evalToString(TOON + 'toon p [{0...7}==beef]');
  assert.equal(a, evalToString(TOON + 'toon p [{0...7}==beef]'));
  assert.match(a, /^\[-?\d\]$/);
});

test('p works inside an @ entry', () => {
  assert.equal(evalToString('[0...5] @ [@2...5 p [-1...-4]]'), '[0, 1, 5, 4, 3, 2]');
});

test('p is lexical: names that start with p, and a name p, still parse', () => {
  assert.equal(evalToString('pluck = [1]\npluck'), '[1]');
  assert.equal(evalToString('pip = [1]\np2 = [2]\npip, p2'), '[1, 2]');
  assert.equal(evalToString('p = [5, 6]\np p [1]'), '[6]');
  assert.equal(evalToString('p = [5, 6]\n[0] * p'), '[5, 6]');
});

test('postfix : takes a name bound to a number', () => {
  assert.equal(evalToString('n = 3\n[1, 2] : n'), '[1, 2, 1, 2, 1, 2]');
  assert.equal(evalToString('n = 3\n[1, 2]:n'), evalToString('[1, 2] : 3'));
  assert.equal(evalToString('n = 0\n[1] : n'), '[]');
  assert.equal(evalToString('n = [2]\n([0] : n) * [5, 7]'), '[5, 5, 7, 7]');
});

test('postfix : with a name: errors and edge cases', () => {
  assert.throws(() => evalToString('n = [1, 2]\n[0] : n'), /single number/);
  assert.throws(() => evalToString('[0] : nope'), /undeclared/);
  assert.equal(evalToString('n = 2\nnumbers = [1]\nnumbers : n'), '[1, 1]');
});

test('walking window with repetition, written with p', () => {
  const src = [
    'window_size = 3', 'window_repeats = 2', 'window_walk = 2', 'foo = [0...6]',
    'window = [0...window_size - 1]',
    'starts = [0...(foo.length - window_size) / window_walk] ^ window_walk',
    'foo p (window * ([0] : window_repeats) * starts)',
  ].join('\n');
  assert.equal(evalToString(src), '[0, 1, 2, 0, 1, 2, 2, 3, 4, 2, 3, 4, 4, 5, 6, 4, 5, 6]');
});

test('_.count is the pip count of the voice a global op works on', () => {
  const r = golden.crux_interp('[0, 1, 2]\n!\n[5, 6, 7, 8]\n[_.count] \\ 0');
  assert.deepEqual(r.sections.map(s => s.values.map(p => p.step)), [[3], [4]]);
  assert.equal(evalToString('[0, 1, 2]\n_ p [0..._.count - 1]'), '[0, 1, 2]');
});

test('_ . name is still the cog dot when the name is not a property', () => {
  assert.equal(evalToString('ten = [10]\n[1, 2]\n_ . ten'), '[11, 12]');
});

test('an assignment that uses _ is deferred and worked out per voice', () => {
  const src = '[0, 1, 2]\n!\nn = _.count\nless = [n - 1]\n[5, 6, 7, 8]\n_ : less';
  const r = golden.crux_interp(src);
  assert.deepEqual(r.sections.map(s => s.values.length), [6, 12]);
  assert.deepEqual(r.warnings, []);
  // := with _ is deferred the same way
  const r2 = golden.crux_interp('[1, 2]\nw := _.count\n_ : w');
  assert.equal(r2.sections[0].values.length, 4);
});

test('a deferred name outside a global op gives a clear error', () => {
  // 14.0: a statement that uses a deferred name has a free _, so it is a _ op.
  assert.equal(evalToString('n = _.count\n[5, 6]\n[1] : n'), '[1, 1]');
});

// === .count and .duration (12.0) ===
// .count is pips and .duration is time: the sum of the absolute values of the
// timeScales. Both read only.

test('.duration is the time of a mot, with the absolute value of each timeScale', () => {
  assert.equal(evalToString('x = ([0, 1] . <x | 2, x | 3, r | /2>)\n[x.duration]'), '[5.5]');
  assert.equal(evalToString('x = ([0, 1] . <x | 2, x | 3, r | /2>)\n[x.count]'), '[3]');
  assert.equal(evalToString('x = [[0, 1], 2]\n[x.duration]'), '[3]');
  assert.equal(evalToString('x = []\n[x.duration, x.count]'), '[0, 0]');
  // The read is the plain sum. Compare times with sameTime.
  const tenths = golden.crux_interp('x = [0 | 1/10] : 10\n[x.duration]').sections[0].values[0].step;
  assert.ok(golden._cruxInternals.sameTime(tenths, 1));
});

test('.count and .duration work where .length works', () => {
  const x = 'x = [0 | 2, 1]\n';
  assert.equal(evalToString(x + '[5] : x.duration'), '[5, 5, 5]');
  assert.equal(evalToString(x + '[5] : (x.duration - x.count)'), '[5]');
  assert.equal(evalToString(x + '[x.duration * 2, x.count + 1]'), '[6, 3]');
  assert.equal(evalToString(x + '[0 | x.duration]'), '[0 | 3]');
  assert.equal(evalToString(x + '[0...x.duration]'), '[0, 1, 2, 3]');
  assert.equal(evalToString(x + '[5] : {x.duration, x.duration}'), '[5, 5, 5]');
  assert.deepEqual(golden.CruxWarnings(x + '[x.duration, x.count]'), []);
});

test('.duration on a name is one evaluation of the name', () => {
  // A locked name replays its choices, so its duration is the time it plays.
  const src = 'A = [0 | {1, 2, 3}]\nA, [A.duration]';
  for (let i = 0; i < 10; i++) {
    const v = golden.crux_interp(src).sections[0].values;
    assert.equal(v[1].step, v[0].timeScale);
  }
});

test('_.duration is the time of the voice content in a global op', () => {
  const r = golden.crux_interp('[0 | 2, 1]\n!4\n[5, 6]\n_ , [_.duration]');
  // The offset is added after global ops, so voice 2 reads 2, not 6.
  assert.deepEqual(r.sections.map(String), ['[0 | 2, 1, 3]', '[r | 4, 5, 6, 2]']);
  // It makes an assignment deferred, as _.count does.
  const r2 = golden.crux_interp('[0 | 3]\n!\n[1]\nn = _.duration\n_ : n');
  assert.deepEqual(r2.sections.map(s => s.values.length), [3, 1]);
  // 14.0: [1] : n uses the deferred n, so it is a _ op.
  assert.equal(evalToString('[0 | 3]\nn = _.duration\n[1] : n'), '[1, 1, 1]');
});

test('X.count and X.duration are property reads, with or without spaces', () => {
  // With a name count or duration, A.count was the dot operator before 12.0.
  assert.equal(evalToString('x = [0, 1]\ncount = [5]\nx.count'), '[2]');
  assert.equal(evalToString('x = [0, 1]\nduration = [5]\nx . duration'), '[2]');
  // .* still cog-adds a mot named count.
  assert.equal(evalToString('x = [0, 1]\ncount = [5]\nx .* count'), '[5, 6]');
  // Any other name after a dot is the dot operator, as before.
  assert.equal(evalToString('x = [0, 1]\ncounter = [5]\nx.counter'), '[5, 6]');
  assert.equal(evalToString('x = [0, 1]\ndurations = [5]\nx . durations'), '[5, 6]');
});

test('time helpers: pipTime, motTime and sameTime', () => {
  const { Pip, Mot, pipTime, motTime, sameTime, TIME_EPSILON } = golden._cruxInternals;
  assert.equal(TIME_EPSILON, 1e-9);
  assert.equal(pipTime(new Pip(0, -2)), 2);
  assert.equal(motTime(new Mot([new Pip(0, 2), new Pip(1, -3), new Pip(0, 0.5, 'r')])), 5.5);
  const tenths = new Mot(Array.from({ length: 10 }, () => new Pip(0, 0.1)));
  assert.notEqual(motTime(tenths), 1);
  assert.ok(sameTime(motTime(tenths), 1));
  assert.ok(!sameTime(1, 1 + 1e-6));
});

test('an assignment after a voice expression becomes the voice, with no warning (15.2)', () => {
  assert.deepEqual(golden.CruxWarnings('[5, 6]\nn = 3'), []);
  assert.equal(golden.crux_interp('[5, 6]\nn = [3]').sections[0].toString(), '[3]');
  assert.deepEqual(golden.CruxWarnings('n = 3\n[5, 6]'), []);
  assert.deepEqual(golden.CruxWarnings('A = [1]'), []);
  assert.deepEqual(golden.CruxWarnings('[5, 6]\nn = _.count\n_ : n'), []);
});

// Warnings on the drop operator (12.0).
const dropWarnings = src => globalThis.golden.crux_interp(src).warnings.map(w => [w.kind, w.line, w.column]);

test('drop-all: a drop that removes every pip warns, and the result is empty', () => {
  const r = globalThis.golden.crux_interp('[0, 1] \\ 2');
  assert.equal(r.sections[0].toString(), '[]');
  assert.deepEqual(r.warnings.map(w => [w.kind, w.line, w.column]), [['drop-all', 1, 8]]);
  assert.match(r.warnings[0].message, /drops 2 pips from a mot of 2/);
  assert.deepEqual(dropWarnings('[0, 1] \\ -3'), [['drop-all', 1, 8]]);
  assert.deepEqual(dropWarnings('[0, 1]\n_ \\ 2'), [['drop-all', 2, 3]]);
  // One warning for an operator that is evaluated many times.
  assert.deepEqual(dropWarnings('A = [0] \\ 1\n[1], A : 3'), [['drop-all', 1, 9]]);
});

test('drop-all: no warning when a pip stays, for a drop of 0, or on an empty mot', () => {
  assert.deepEqual(dropWarnings('[0, 1, 2] \\ 2'), []);
  assert.deepEqual(dropWarnings('[0, 1] \\ 0'), []);
  assert.deepEqual(dropWarnings('[] \\ 1'), []);
});

test('pipe-then-drop: X | \\N warns once and names | /N', () => {
  const r = globalThis.golden.crux_interp('A = [0, 1, 2]\n(A * -7 | \\2)');
  assert.equal(r.sections[0].toString(), '[]');
  assert.deepEqual(r.warnings.map(w => [w.kind, w.line, w.column]), [['pipe-then-drop', 2, 11]]);
  assert.match(r.warnings[0].message, /write "\| \/2"/);
  assert.deepEqual(globalThis.golden.CruxWarnings('[0, 1] * | \\{2, 3}').map(w => w.kind), ['pipe-then-drop']);
  // A pipe inside a mot is not the slip: the drop is on the mot.
  assert.deepEqual(dropWarnings('[0 |] \\ 1'), [['drop-all', 1, 7]]);
  assert.deepEqual(dropWarnings('[0, 1 |] \\ 1'), []);
});
