// Ranges with ... and .. (13.0): a...b is inclusive, a..b is only the notes
// between. Postfix dots replace postfix s, @a..b selects the pips between, and
// -> still reads as ..., with a warning. Plan: docs/plans/dotdot-range.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const golden = globalThis.golden;
const run = src => golden.crux_interp(src);
const ev = src => String(run(src).sections.at(-1));
const kinds = src => run(src).warnings.map(w => w.kind);
const pips = src => run(src).sections.at(-1).values;
const PIPE = /A range cannot take "\|"\. Write the durations one of these ways: "\[0\.\.\.3\] \* \[0\|2\]" for every pip, "\[0 \| 2, 0\.\.3, 3 \| 2\]" for the two ends only, "\[0\.\.\.3\] @ \[@3 3\|2\]" for only the last pip\./;

test('the examples at the top of the plan', () => {
  assert.equal(ev('[0...3]'), '[0, 1, 2, 3]');
  assert.equal(ev('[3...1]'), '[3, 2, 1]');
  assert.equal(ev('[0..5]'), '[1, 2, 3, 4]');
  assert.equal(ev('[0...2...0]'), '[0, 1, 2, 1, 0]');
  assert.equal(ev('[0...2..0]'), '[0, 1, 2, 1]');
  assert.equal(ev('[0...2..0, 0]'), '[0, 1, 2, 1, 0]');
  assert.equal(ev('[0, 3...5, 9]'), '[0, 3, 4, 5, 9]');
  assert.equal(ev('[0 | 2, 0..4, 4 | 3]'), '[0 | 2, 1, 2, 3, 4 | 3]');
  assert.equal(ev('P = 2\n[P...P + 2]'), '[2, 3, 4]');
  assert.equal(ev('[0, 4, 1] ...'), '[0, 1, 2, 3, 4, 3, 2, 1]');
  assert.equal(ev('[0, 4, 1] ..'), '[1, 2, 3, 3, 2]');
  assert.equal(ev('A = [0, 1, 4, 3]\nA @ [@2...3 ...]'), '[0, 1, 4, 3]');
  assert.equal(ev('A = [0, 1, 4, 7]\nA @ [@2...3 ...]'), '[0, 1, 4, 5, 6, 7]');
  assert.equal(ev('N = [5, 6, 7]\nN.indexes'), '[0, 1, 2]');
  for (const seed of ['a', 'b', 'c', 'd']) {
    golden.CRUX_SEED = seed;
    try {
      const i = pips('{0...7}')[0].step;
      assert.ok(Number.isInteger(i) && i >= 0 && i <= 7, `{0...7} gave ${i}`);
      const j = pips('{0..7}')[0].step;
      assert.ok(Number.isInteger(j) && j >= 1 && j <= 6, `{0..7} gave ${j}`);
    } finally { golden.CRUX_SEED = undefined; }
  }
});

test('the chain table: a point is given once if a ... touches it', () => {
  assert.equal(ev('[0...2...0]'), '[0, 1, 2, 1, 0]');
  assert.equal(ev('[0...2..0]'), '[0, 1, 2, 1]');
  assert.equal(ev('[0..2...0]'), '[1, 2, 1, 0]');
  assert.equal(ev('[0..2..0]'), '[1, 1]');
  assert.equal(ev('[0...0...0]'), '[0]');
  // Equal neighbouring given points are one pip.
  assert.equal(ev('[0...2...2...0]'), '[0, 1, 2, 1, 0]');
  assert.equal(ev('[2...2]'), '[2]');
  assert.equal(ev('[2..2]'), '[]');
});

test('between: ascending, descending, empty, equal ends, fractional ends', () => {
  const between = src => ev(`[${src}]`);
  assert.equal(between('0..4'), '[1, 2, 3]');
  assert.equal(between('4..0'), '[3, 2, 1]');
  assert.equal(between('0..1'), '[]');
  assert.equal(between('2..2'), '[]');
  assert.equal(between('0..3/2'), '[1]');
  assert.equal(between('1/2..3'), '[1.5, 2.5]');
  assert.equal(between('1/2...3'), '[0.5, 1.5, 2.5]');
  // A value within 1e-9 of the end counts as the end.
  assert.equal(between('0.2..1.2000000000000002'), '[]');
  assert.equal(between('0.2...1.2000000000000002'), '[0.2, 1.2000000000000002]');
});

test('names, arithmetic and RandNum as ends; a curly joint is drawn one time', () => {
  assert.equal(ev('P = 1\nQ = 4\n[P...Q]'), '[1, 2, 3, 4]');
  assert.equal(ev('P = 1\n[P * 2..P + 4]'), '[3, 4]');
  assert.equal(ev('[3...-2]'), '[3, 2, 1, 0, -1, -2]');
  assert.equal(ev('P = 1\n[3...0 - P]'), '[3, 2, 1, 0, -1]');
  assert.equal(ev('[{4}...2]'), '[4, 3, 2]');
  assert.equal(ev('[(1 + 1)...4]'), '[2, 3, 4]');
  const seen = new Set();
  for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) {
    golden.CRUX_SEED = seed;
    try {
      const got = ev('[0...{1, 3}..0]');
      assert.ok(got === '[0, 1]' || got === '[0, 1, 2, 3, 2, 1]', got);
      seen.add(got);
    } finally { golden.CRUX_SEED = undefined; }
  }
  assert.equal(seen.size, 2);
});

test('an empty range; a mot that is only an empty range', () => {
  assert.equal(ev('[0..1]'), '[]');
  assert.equal(ev('[3, 0..1, 4]'), '[3, 4]');
  assert.equal(ev('[0..1] * [5]'), '[]');
});

test('ranges repeat with ":"', () => {
  assert.equal(ev('[0...2] : 2'), '[0, 1, 2, 0, 1, 2]');
  assert.equal(ev('A = 0\nB = 2\n[A...B..A] : 2'), '[0, 1, 2, 1, 0, 1, 2, 1]');
});

test('"|" on any end of a range is an error in both forms; the message names the three forms', () => {
  for (const src of ['[0...3|2]', '[0..3|2]', '[0...3|/2]', '[0..3 | /2]', '[0|2...3]', '[0|2..3]', '[0|/2...3]',
    'P = 3\n[0...P | 2]', 'P = 3\n[0..P | /2]', 'P = 1\n[P|2...3]', '[0...2...0 | 2]', '0...3 | 2', '0..3 | /2',
    '[0 -> 3 | 2]', '[{0, 1}...3 | 2]', 'N = 2\n[0...1 | N]', '[0...3 | * 2]', '[0 | {1,2}...3]']) {
    assert.throws(() => ev(src), PIPE, src);
  }
  // The three forms.
  assert.equal(ev('[0...3] * [0|2]'), '[0 | 2, 1 | 2, 2 | 2, 3 | 2]');
  assert.equal(ev('[0 | 2, 0..3, 3 | 2]'), '[0 | 2, 1, 2, 3 | 2]');
  assert.equal(ev('[0...3] @ [@3 3|2]'), '[0, 1, 2, 3 | 2]');
});

test('curlies: {0...7} and {0..7} with each seed suffix', () => {
  for (const suffix of ['', '?beef', '==', '==beef']) {
    for (const seed of ['a', 'b', 'c']) {
      golden.CRUX_SEED = seed;
      try {
        const a = pips(`[{0...7}${suffix}, {0...7}${suffix}]`).map(p => p.step);
        const b = pips(`[{0..7}${suffix}, {0..7}${suffix}]`).map(p => p.step);
        assert.ok(a.every(x => Number.isInteger(x) && x >= 0 && x <= 7), `${suffix} ${a}`);
        assert.ok(b.every(x => Number.isInteger(x) && x >= 1 && x <= 6), `${suffix} ${b}`);
      } finally { golden.CRUX_SEED = undefined; }
    }
  }
  // An inclusive curly draws as {a -> b} did.
  golden.CRUX_SEED = 'a';
  try {
    const now = ev('[{0...99}, {3...9}]');
    golden.CRUX_SEED = 'a';
    assert.equal(ev('[{0 -> 99}, {3 -> 9}]'), now);
  } finally { golden.CRUX_SEED = undefined; }
  assert.equal(ev('[{3..5}]'), '[4]');
  assert.equal(ev('[{5..3}]'), '[4]');
});

test('curlies: a fractional end, {0..1} and {0...3...1} are errors', () => {
  assert.throws(() => ev('{0...5/2}'), /Line 1, col 2: A range in curlies picks a whole number, so its ends must be whole numbers: "\{0\.\.\.5\/2\}" has the ends 0 and 2\.5\./);
  assert.throws(() => ev('[{0.5...3}]'), /must be whole numbers/);
  assert.throws(() => ev('{0 -> 5/2}'), /must be whole numbers/);
  assert.throws(() => ev('{0..1}'), /"\{0\.\.1\}" has no whole number between its ends, so there is nothing to choose from\. Write "\{0\.\.\.1\}" to include the ends\./);
  assert.throws(() => ev('{2..2}'), /no whole number between/);
  // With names the error comes at evaluation and depends on the values.
  assert.throws(() => ev('P = 3\nQ = 4\n{P..Q}'), /"\{3\.\.4\}" has no whole number between/);
  assert.equal(ev('P = 3\nQ = 5\n{P..Q}'), '[4]');
  assert.throws(() => ev('P = 1/2\n{P...3}'), /must be whole numbers/);
  assert.throws(() => ev('{0...3...1}'), /A range in curlies has two points/);
  // RandNum positions take the curly forms too.
  assert.equal(ev('[0] : {3...3}'), '[0, 0, 0]');
  assert.equal(ev('[0 | {2..4}]'), '[0 | 3]');
});

test('@: inclusive index ranges, postfix dots on the target, negative indices, clipping, a reversed range', () => {
  const X = '[0, 1, 4, 3]';
  assert.equal(ev(`${X} @ [@1...2 * 7]`), '[0, 8, 11, 3]');
  assert.equal(ev(`${X} @ [@1...2 ...]`), '[0, 1, 2, 3, 4, 3]');
  assert.equal(ev(`${X} @ [@1...2 ..]`), '[0, 2, 3, 3]');
  assert.equal(ev('[0, 1, 4, 0] @ [@2...3 ... * 7]'), '[0, 1, 11, 10, 9, 8, 7]');
  assert.equal(ev(`${X} @ [@2...3 7]`), '[0, 1, 7]');
  assert.equal(ev(`${X} @ [@-2...-1 * 7]`), '[0, 1, 11, 10]');
  assert.equal(ev(`${X} @ [@2...9 * 7]`), '[0, 1, 11, 10]');
  assert.throws(() => ev(`${X} @ [@2...1 * 7]`), /the first index comes after the last/);
  assert.throws(() => ev(`${X} @ [@2..1 * 7]`), /the first index comes after the last/);
});

test('@a..b: the pips strictly between, after negative indices are resolved', () => {
  assert.equal(ev('[0, 1, 4, 3] @ [@0..-1 * 7]'), '[0, 8, 11, 3]');
  assert.equal(ev('[5, 6, 7] @ [@0..-1 * 7]'), '[5, 13, 7]');
  assert.equal(ev('[5, 6, 7] @ [@0..2 * 7]'), '[5, 13, 7]');
  assert.equal(ev('[5, 6, 7] @ [@-5..2 * 7]'), '[12, 13, 7]');
  // On mots of 1 and 2 pips, @0..-1 selects nothing: skipped with a warning.
  for (const [src, out] of [['[5] @ [@0..-1 * 7]', '[5]'], ['[8, 9] @ [@0..-1 * 7]', '[8, 9]']]) {
    const r = run(src);
    assert.equal(String(r.sections[0]), out);
    assert.deepEqual(r.warnings.map(w => w.kind), ['empty-between-selection'], src);
  }
});

test('@a..b that selects no pip is skipped with a warning that names the ... form', () => {
  for (const t of ['@1..2', '@1..1', '@-2..-1', '@0..-1']) {
    const r = run(`[8, 9] @ [${t} * 7]`);
    assert.equal(String(r.sections[0]), '[8, 9]', t);
    assert.equal(r.warnings.length, 1, t);
    const w = r.warnings[0];
    assert.equal(w.kind, 'empty-between-selection');
    assert.equal(w.name, t);
    assert.equal(w.column, 11);
    assert.match(w.message, new RegExp(`selects no pip, so it is skipped.*write "${t.replace('..', '...').replace(/\./g, '\\.')}"`));
  }
  // An entry wholly outside the mot is skipped with no warning, as before.
  const r = run('[8, 9] @ [@4...6 * 7]');
  assert.equal(String(r.sections[0]), '[8, 9]');
  assert.deepEqual(r.warnings, []);
  // @2..3 ... selects nothing.
  const s = run('[0, 1, 4, 3] @ [@2..3 ...]');
  assert.equal(String(s.sections[0]), '[0, 1, 4, 3]');
  assert.deepEqual(s.warnings.map(w => w.kind), ['empty-between-selection']);
  // @0 [] still removes a pip.
  assert.equal(ev('[0, 1, 2] @ [@0 []]'), '[1, 2]');
});

test('@: an entry that is only a target is an error; a value cannot follow postfix dots', () => {
  assert.throws(() => ev('[0, 1, 2, 3] @ [@2 ... 3]'), /at-index entry "@2 \.\.\. 3" is the index range @2\.\.\.3 with no operator and no value/);
  assert.throws(() => ev('[0, 1, 2, 3] @ [@-1 ... -1]'), /is the index range @-1\.\.\.-1 with no operator and no value/);
  assert.throws(() => ev('[0, 1, 2, 3] @ [@1...2]'), /at-index entry "@1\.\.\.2" needs an operator or a value after @1\.\.\.2/);
  assert.throws(() => ev('[0, 1, 2, 3] @ [@2...3 ... 7]'), /Postfix "\.\.\." takes no value after it/);
});

test('bare ranges outside brackets', () => {
  assert.equal(ev('0...3'), '[0, 1, 2, 3]');
  assert.equal(ev('0..3'), '[1, 2]');
  assert.equal(ev('(0...3)'), '[0, 1, 2, 3]');
  assert.equal(ev('0..3 ...'), '[1, 2]');
  assert.equal(ev('B = [0, 10]\n0...3 .* B'), '[0, 11, 2, 13]');
  assert.equal(ev('B = [0, 10]\nB .^ 0..3'), '[0, 20]');
  assert.equal(ev('0...(1 + 2)'), '[0, 1, 2, 3]');
  assert.equal(ev('N = [4, 5]\n0...N.count'), '[0, 1, 2]');
  assert.throws(() => ev('A = [0]\nA...5'), /Postfix "\.\.\." takes no value after it/);
  assert.throws(() => ev('A = [0]\nA ...5'), /Postfix "\.\.\." takes no value after it/);
  assert.throws(() => ev('A = [0, 1]\nA ... 5'), /Line 2, col 6:[\s\S]*Postfix "\.\.\." takes no value after it/);
  assert.throws(() => ev('X = [0]\nY = [1]\nX ... Y'));
  assert.throws(() => ev('X = [0]\nY = [1]\nX -> Y'), /"->" between mots is no longer the steps operator\. Fan over a range instead: \[0, 3\] \* \[0\.\.\.2\]\. To fill the leaps of a mot, write postfix "\.\.\."/);
  assert.throws(() => ev('0...3 | 2'), PIPE);
});

test('diads with a range', () => {
  assert.equal(ev('[0 & 2...4]'), '[0 & 2 & 3 & 4]');
  assert.equal(ev('[0 & 2..5]'), '[0 & 3 & 4]');
  assert.equal(ev('[0 & 2...4 | 2]'), '[0 & 2 & 3 & 4 | 2]');
  assert.equal(ev('[0 & 2..5 | /2]'), '[0 & 3 & 4 | /2]');
  assert.equal(ev('[0 | 2 & 2...4]'), '[0 & 2 & 3 & 4 | 2]');
});

test('.indexes: the indices of a mot; the one-number rule where one number is needed', () => {
  assert.equal(ev('N = [5, 6, 7]\nN.indexes'), '[0, 1, 2]');
  assert.equal(ev('N = [5, 6, 7]\n[N.indexes]'), '[0, 1, 2]');
  assert.equal(ev('N = [5, 6, 7]\n[9, N.indexes | 2]'), '[9, 0 | 2, 1 | 2, 2 | 2]');
  assert.equal(ev('N = [5, 6, 7]\nN p N.indexes'), '[5, 6, 7]');
  assert.equal(ev('N = [5, 6, 7]\nN . indexes'), '[0, 1, 2]');
  assert.equal(ev('E = []\nE.indexes'), '[]');
  assert.equal(ev('E = []\n[E.indexes, 9]'), '[9]');
  assert.equal(ev('N = [4]\n[0...N.indexes]'), '[0]');
  assert.throws(() => ev('N = [4, 5, 6]\n[0...N.indexes]'), /'N\.indexes' must be a single number to be used here, but N has 3 pips\./);
  assert.throws(() => ev('[0]\n%.indexes'), /The frame has no pip count, so "%\.indexes" is an error/);
  // _.indexes is deferred as _.count is.
  assert.deepEqual(run('[5, 6, 7]\n!\n[8, 9]\n_ , _.indexes').sections.map(String), ['[5, 6, 7, 0, 1, 2]', '[8, 9, 0, 1]']);
  assert.deepEqual(run('A = [5, 6]\nI = _.indexes\n[1, 2, 3]\n_ p I').sections.map(String), ['[1, 2, 3]']);
  // A name indexes warns, as count and duration do.
  assert.deepEqual(kinds('indexes = [0]\n[1]'), ['reserved-name']);
});

test('.indexes against the old [0 -> N.count - 1]', () => {
  assert.equal(ev('N = [5, 6, 7]\nN.indexes'), ev('N = [5, 6, 7]\n[0...N.count - 1]'));
  assert.equal(ev('N = []\n[0...N.count - 1]'), '[0, -1]');
  assert.equal(ev('N = []\nN.indexes'), '[]');
});

test('postfix dots: X .. and the rules of X ...', () => {
  assert.equal(ev('[0, 4, 1] ..'), '[1, 2, 3, 3, 2]');
  assert.equal(ev('[2, 2] ..'), '[]');
  assert.equal(ev('[0, 1] ..'), '[]');
  assert.equal(ev('[5] ..'), '[]');
  assert.equal(ev('[] ..'), '[]');
  assert.equal(ev('[0 | 2, 3, r, 5] ..'), '[1 | 2, 2 | 2]');
  assert.equal(ev('[0, 4 & 7, 2] ..'), '[1, 2, 3, 3]');
  assert.equal(ev('[2, 2] ...'), '[2, 2]');
  assert.equal(ev('A = [0, 2]\nA ... ^ 2'), '[0, 2, 4]');
  assert.equal(ev('A = [0, 2]\n[(A ...), 3]'), '[0, 1, 2, 3]');
  assert.equal(ev('P = 0\n[P... -3]'), '[0, -1, -2, -3]');
  assert.throws(() => ev('P = 2\n[P..., 3]'), /Line 2, col 6:[\s\S]*A range needs an end after "\.\.\.", as in \[P\.\.\.3\]/);
  assert.throws(() => ev('[0, 2]\n%.duration = 4'));
  assert.throws(() => ev('%.duration = 4\n[0, 2]\n% ...'), /"\.\.\." cannot work on the frame/);
});

test('the range-or-postfix table, each parse', () => {
  assert.equal(ev('0...3'), '[0, 1, 2, 3]');
  assert.equal(ev('A = [0, 2]\nA ...'), '[0, 1, 2]');
  assert.equal(ev('A = [0, 2]\nA ... ^ 2'), '[0, 2, 4]');
  assert.throws(() => ev('A = [0, 2]\nA ... 5'), /Postfix "\.\.\." takes no value/);
  assert.equal(ev('P = 1\n[P...3]'), '[1, 2, 3]');
  assert.equal(ev('P = 1\n[P... -3]'), '[1, 0, -1, -2, -3]');
  assert.equal(ev('N = [0, 0, 0]\n0...N.count'), '[0, 1, 2, 3]');
  assert.equal(ev('A = [0, 2, 2]\nA ...t'), '[0, 1, 2 | 2]');
  assert.equal(ev('A = [0, 3]\nB = [0, 0, 10]\nA .. .j B'), '[1, 2]');
  assert.equal(ev('A = [0, 1, 4, 3]\nA @ [@2...3 ...]'), '[0, 1, 4, 3]');
  assert.equal(ev('[0, 1, 4, 0] @ [@2...3 ... * 7]'), '[0, 1, 11, 10, 9, 8, 7]');
  assert.equal(ev('[0, 1, 4, 0] @ [@2...3 7]'), '[0, 1, 7]');
  assert.throws(() => ev('[0, 1, 4, 0] @ [@2 ... 3]'), /is the index range @2\.\.\.3 with no operator and no value/);
  assert.throws(() => ev('[0, 1, 4, 0] @ [@2...3 ... 7]'), /takes no value/);
  // A line break ends the statement.
  assert.equal(ev('A = [0, 2]\nA ...\n5'), '[5]');
});

test('dots lex as one token, longest first', () => {
  assert.throws(() => ev('A = [0]\nA...5'), /takes no value/);
  assert.throws(() => ev('A = [0]\nA ...5'), /takes no value/);
  assert.equal(ev('A = [0, 2]\nA ... ...'), '[0, 1, 2]');
  assert.equal(ev('A = [0, 3]\nA .. ...'), '[1, 2]');
  assert.equal(ev('A = [0, 2]\nA t ...'), '[0, 1, 2]');
  assert.equal(ev('A = [0, 2]\nB = [10]\nA ....* B'), '[10, 11, 12]');
  assert.equal(ev('0...(1 + 2)'), '[0, 1, 2, 3]');
  // A..5 was A . .5 before 13.0; .5 is not a number now.
  assert.throws(() => ev('A = [0]\nA..5'), /"\.5" is not a number/);
  assert.equal(ev('A = [0]\n[A..5]'), '[1, 2, 3, 4]');
  assert.equal(ev('0...5'), '[0, 1, 2, 3, 4, 5]');
});

test('no leading-dot decimals; the other dot forms do not change', () => {
  assert.throws(() => ev('[.5]'), /Line 1, col 2: "\.5" is not a number: a decimal needs a digit before the point\. Write "0\.5"\./);
  assert.throws(() => ev('[-.5]'), /"-\.5" is not a number: .*Write "-0\.5"/);
  assert.throws(() => ev('.5'), /Write "0\.5"/);
  assert.throws(() => ev('[0 | .5]'), /Write "0\.5"/);
  assert.throws(() => ev('[0 .. .5]'), /Write "0\.5"/);
  assert.equal(ev('[0.5, -0.5]'), '[0.5, -0.5]');
  assert.throws(() => ev('[0, 1, 2, 3] @ [@3 .5]'), /at-index entry "@3 \.5" is ambiguous/);
  assert.throws(() => ev('A = [0]\n[A...^2]'));
  assert.equal(ev('[1, 2]\n_ * [0..._.count]'), '[1, 2, 2, 3, 3, 4]');
  const A = 'A = [0, 1]\nB = [10, 20]\n';
  assert.equal(ev(A + 'A .* B'), '[10, 21]');
  assert.equal(ev(A + 'A .^ B'), '[0, 20]');
  assert.equal(ev(A + 'A .j B'), '[0, 1]');
  assert.throws(() => ev(A + 'A .t B'), /"\.t" \(cog tie\) was removed in Crux 15\.0/);
  assert.equal(ev(A + 'A ., B'), '[0, 10, 1, 20]');
  assert.equal(ev(A + 'A .~ B'), '[0, 1]');
  assert.equal(ev(A + 'A . 5'), '[5, 6]');
  assert.equal(ev(A + 'A .5'), '[5, 6]');
});

test('the no-progress error for a very large end; fractional chains', () => {
  assert.throws(() => ev('[100000000000000000...100000000000000100]'), /cannot be walked in steps of 1/);
  assert.equal(ev('[0...1.5...0]'), '[0, 1, 1.5, 0.5]');
  // A ... count gives its right point only when it lands on it.
  assert.equal(ev('[0...11/3]'), '[0, 1, 2, 3]');
  assert.equal(ev('[3...0.5]'), '[3, 2, 1]');
  assert.equal(ev('[0.5...2.5]'), '[0.5, 1.5, 2.5]');
  assert.equal(ev('[0...1.5..0]'), '[0, 1, 0.5]');
  assert.equal(ev('[0, 1.5] ...'), '[0, 1, 1.5]');
  assert.equal(ev('[1.5..0]'), '[0.5]');
});

test('-> in each old place gives the ... result and a warning', () => {
  const cases = [
    ['[0 -> 3]', '[0...3]'],
    ['[0 -> 2 -> 0]', '[0...2...0]'],
    ['P = 2\n[P -> P + 2]', 'P = 2\n[P...P + 2]'],
    ['[{3 -> 3}]', '[{3...3}]'],
    ['[0] : {2 -> 2}', '[0] : {2...2}'],
    ['[0 & 2 -> 4]', '[0 & 2...4]'],
    ['0 -> 3', '0...3'],
    ['[1/2 -> 3]', '[1/2...3]'],
  ];
  for (const [old, now] of cases) {
    assert.equal(ev(old), ev(now), old);
    const r = run(old);
    const w = r.warnings.filter(x => x.kind === 'deprecated-operator');
    assert.equal(w.length, old.match(/->/g).length, old);
    assert.equal(w[0].name, '->');
    assert.match(w[0].message, /"->" is deprecated as a range\. Write "\.\.\."/);
    assert.deepEqual(kinds(now), [], now);
  }
  // The warning keeps the spelling, not every old result.
  assert.equal(ev('[1/2 -> 3]'), '[0.5, 1.5, 2.5]');
  assert.throws(() => ev('{0 -> 5/2}'), /must be whole numbers/);
  // One warning for each ->, at its place.
  const r = run('[0 -> 2, 5 -> 3]');
  assert.deepEqual(r.warnings.map(w => w.column), [4, 12]);
});
