import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateRange, oldOutput, newOutput, SEEDS } from '../tools/migrate-range.js';

const text = src => migrateRange(src).text;

test('migrate-range: -> becomes ... in mots, chains, curlies, RandNum ranges and diads', () => {
  assert.equal(text('[0 -> 3]'), '[0...3]');
  assert.equal(text('[0 -> 2 -> 0]'), '[0...2...0]');
  assert.equal(text('[3 -> -2], [0, 3 -> 5, 9]'), '[3...-2], [0, 3...5, 9]');
  assert.equal(text('P = 2\n[P -> P + 2]'), 'P = 2\n[P...P + 2]');
  assert.equal(text('[{0 -> 7}]'), '[{0...7}]');
  assert.equal(text('[{0, 4} -> 2]'), '[{0, 4}...2]');
  assert.equal(text('[0 & 2 -> 4 | 2]'), '[0 & 2...4 | 2]');
  assert.equal(text('0 -> 3'), '0...3');
});

test('migrate-range: @a..b becomes @a...b and is counted', () => {
  const r = migrateRange('[0, 1, 2, 3] @ [@1..2 * 7, @-1 * 2]');
  assert.equal(r.text, '[0, 1, 2, 3] @ [@1...2 * 7, @-1 * 2]');
  assert.equal(r.atRanges, 1);
  assert.equal(migrateRange('[0, 1, 2, 3, 4] @ [@0..1 d, @3..4 [7]]').atRanges, 2);
});

test('migrate-range: postfix s becomes ..., and X s k the compound form', () => {
  assert.equal(text('[0, 4, 1] s'), '[0, 4, 1] ...');
  assert.equal(text('A = [0, 4]\nA s ^ 2'), 'A = [0, 4]\nA ... ^ 2');
  assert.equal(text('[0, 1, 4, 3] @ [@1..2 s]'), '[0, 1, 4, 3] @ [@1...2 ...]');
  assert.equal(text('[1, 4] s 2'), '([1, 4] ^ 1/2) ... ^ 2');
  assert.equal(text('[1, 4] s 1/2'), '([1, 4] ^ 2) ... ^ 1/2');
  assert.equal(text('K = 2\n[1, 4] s K'), 'K = 2\n([1, 4] ^ [1/K]) ... ^ K');
  // Parentheses around the whole form when something follows or comes before it.
  assert.equal(text('[0, 4] s 2 : 2'), '(([0, 4] ^ 1/2) ... ^ 2) : 2');
  assert.equal(text('B = [0]\nB * [1, 4] s 2'), 'B = [0]\nB * (([1, 4] ^ 1/2) ... ^ 2)');
  // Uneven gap, durations, rests and diads: the same notes.
  for (const src of ['[0, 2, 5] s 3', '[0 | 2, r, 4 | /2, 7] s 2', '[0 & 4, 3] s 2', '[1, 6] s 5']) {
    assert.equal(migrateRange(src).status, 'rewritten', src);
  }
});

test('migrate-range: a leading-dot decimal gets its 0', () => {
  assert.equal(text('[0, .5, -.25]'), '[0, 0.5, -0.25]');
});

test('migrate-range: the pips do not change (12.2.0 against 13.0, every seed)', () => {
  const src = 'A = [0 -> 3, {0 -> 4}]\nB = A @ [@1..2 * 7]\n(A, B) s, [.5 -> 3], [1, 4] s 2';
  const r = migrateRange(src);
  assert.equal(r.status, 'rewritten');
  for (const seed of SEEDS) assert.equal(newOutput(r.text, seed), oldOutput(src, seed));
});

test('migrate-range: a second run changes nothing', () => {
  for (const src of ['[0 -> 3] @ [@1..2 s]', '[1, 4] s 2', '[0, .5]', 'A = [{0 -> 7}]\nA s']) {
    const once = migrateRange(src).text;
    const twice = migrateRange(once);
    assert.equal(twice.text, once, src);
    assert.ok(['current', 'unchanged'].includes(twice.status), src);
  }
});

test('migrate-range: comments, names and text with nothing to change stay', () => {
  assert.equal(text('// [0 -> 3] and @1..2 s\n[0 -> 1]'), '// [0 -> 3] and @1..2 s\n[0...1]');
  assert.equal(text('sx = [1]\ns = [2]\nsx, s'), 'sx = [1]\ns = [2]\nsx, s');
  assert.equal(migrateRange('[0, 1] * [2]').status, 'unchanged');
});

test('migrate-range: | on a range end is reported and not rewritten', () => {
  const r = migrateRange('[0 -> 3 | 2], [0 -> 1]');
  assert.equal(r.status, 'left');
  assert.equal(r.text, '[0 -> 3 | 2], [0 -> 1]');
  assert.match(r.reports[0].reason, /\| on an end/);
  // The duration of a diad is not a | on a range.
  assert.equal(migrateRange('[0 & 2 -> 4 | 2]').status, 'rewritten');
});

test('migrate-range: X s k with a curly or an unlocked name is reported and not rewritten', () => {
  const c = migrateRange('[1, 4] s {2, 3}');
  assert.equal(c.status, 'left');
  assert.match(c.reports[0].reason, /curly/);
  const u = migrateRange('K ?= 2\n[1, 4] s K');
  assert.equal(u.status, 'left');
  assert.match(u.reports[0].reason, /unlocked/);
  // [3.5] s 3 and (([3.5] ^ 1/3) ... ^ 3) round to other notes.
  assert.equal(migrateRange('[3.5, 5] s 3').status, 'left');
});

test('migrate-range: a curly range end that is not proved whole is reported', () => {
  const r = migrateRange('P = 1/2\n[{0 -> P}]');
  assert.ok(r.reports.some(x => /cannot prove whole/.test(x.reason)));
  assert.equal(r.status, 'left'); // 13.0 refuses the fractional end
  // Whole ends: numbers, names bound to them, counts.
  const w = migrateRange('N = 3\nA = [0, 1]\n[{0 -> N}, {1 -> A.count + 1}]');
  assert.deepEqual(w.reports, []);
  assert.equal(w.status, 'rewritten');
});

test('migrate-range: a chain with a fractional joint changes its pips and is left', () => {
  const r = migrateRange('[0 -> 5/2 -> 0]');
  assert.equal(r.status, 'left');
  assert.match(r.reports.at(-1).reason, /pips change/);
});

test('migrate-range: a name indexes is reported', () => {
  const r = migrateRange('indexes = [1]\n[0 -> 2] . indexes');
  assert.ok(r.reports.some(x => /indexes/.test(x.reason)));
});

test('migrate-range: a program that does not run as 12.2.0 is left with the error', () => {
  const r = migrateRange('A = [0, 1] j [2]\n[0 -> 3]');
  assert.equal(r.status, 'failed');
  assert.match(r.error, /"j" has no fan form/);
  assert.equal(r.text, 'A = [0, 1] j [2]\n[0 -> 3]');
});
