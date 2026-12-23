// Postfix delay (d) and anticipation (a), 12.2. Plan: docs/plans/delay-anticipation.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const { parse } = golden;
const ev = src => { const r = parse(src).interp(); return r.sections[r.sections.length - 1].toString(); };
const same = (a, b) => assert.equal(ev(a), ev(b), `${a}  vs  ${b}`);
const time = src => parse(src).interp().sections.at(-1).values.reduce((t, p) => t + Math.abs(p.timeScale), 0);

test('delay and anticipation on one boundary, with @ and a range', () => {
  same('R = [0, 1, 2, 3]\nR @ [@0...1 d]', '[0 | 3/2, 1 | /2, 2, 3]');
  same('[0, 1, 2, 3] @ [@0...1 d 1]', '[0 | 3/2, 1 | /2, 2, 3]');
  same('[0, 1, 2, 3] @ [@0...1 d 2]', '[0 | 7/4, 1 | /4, 2, 3]');
  same('[0, 1, 2, 3] @ [@0...1 a]', '[0 | /2, 1 | 3/2, 2, 3]');
  same('[0, 1, 2, 3] @ [@0...1 a 1]', '[0 | /2, 1 | 3/2, 2, 3]');
  same('[0, 1, 2, 3] @ [@0...1 a 2]', '[0 | /4, 1 | 7/4, 2, 3]');
  same('[0, 1, 2, 3] @ [@-2...-1 a 2]', '[0, 1, 2 | /4, 3 | 7/4]');
});

test('on a whole mot, every inner boundary moves; total time is kept', () => {
  same('[0, 1, 2, 3] d', '[0 | 3/2, 1, 2, 3 | /2]');
  same('[0, 1, 2, 3] a', '[0 | /2, 1, 2, 3 | 3/2]');
  same('[0 | 2, 1, 2 | /2] d', '[0 | 5/2, 1 | 3/4, 2 | /4]');
  same('[0 | 2, 1, 2 | /2] a', '[0, 1 | 3/2, 2]');
  assert.equal(time('[0 | 2, 1, 2 | /2] d 3'), 3.5);
  assert.equal(time('[0 | 2, 1, 2 | /2] a 3'), 3.5);
});

test('n: 0 changes nothing, larger n moves further, names and curlies work', () => {
  same('[0, 1, 2] d 0', '[0, 1, 2]');
  same('[0, 1, 2] a 0', '[0, 1, 2]');
  same('[0, 1] d 3', '[0 | 15/8, 1 | /8]');
  same('n = 2\n[0, 1] d n', '[0 | 7/4, 1 | /4]');
  same('[0, 1] a {2}', '[0 | /4, 1 | 7/4]');
  assert.throws(() => ev('[0, 1] d -1'), /cannot be negative/);
});

test('rests, diads, one pip, no pips', () => {
  same('([0] . <r, x>) d', '([0] . <r | 3/2, x | /2>)');
  same('[0 & 4, 1] d', '[0 & 4 | 3/2, 1 | /2]');
  same('[5] d', '[5]');
  assert.equal(ev('[] a'), '[]');
});

test('@: d or a right on a single pip is an error that names the range', () => {
  assert.throws(() => ev('[0, 1, 2] @ [@1 d]'), /must be a range\. Write "@0\.\.\.1 d"/);
  assert.throws(() => ev('[0, 1, 2] @ [@2 a 2]'), /Write "@1\.\.\.2 a 2"/);
  assert.throws(() => ev('[0, 1, 2] @ [@-1 d]'), /Write "@-2\.\.\.-1 d"/);
  // After an operator that makes more than one pip, it is fine.
  same('[0, 1, 2] @ [@1 * [0, 2] d]', '[0, 1 | 3/2, 3 | /2, 2]');
  same('[0, 1, 2] @ [@1...2 d * [2]]', '[0, 3 | 3/2, 4 | /2]');
});

test('binding and names', () => {
  same('[0, 1] d * [| 2]', '[0 | 3, 1]');
  same('[0, 1] d t', '[0 | 3/2, 1 | /2]');
  same('a = [1]\na * [2]', '[3]');
  same('[0, 4] ... a', '[0 | /2, 1, 2, 3, 4 | 3/2]');
  // An assignment to an operator letter gives no warning (15.2).
  assert.deepEqual(golden.CruxWarnings('a = [1]\na'), []);
});

test('old forms keep their errors; not on the frame', () => {
  assert.throws(() => ev('X = [0, 3]\nX d [1]'), /"X d \[\.\.\]" was the Crux 11\.1 name of jam/);
  assert.throws(() => ev('[0, 1] .d [1]'), /"\.d" was the Crux 11\.1 name of jam/);
  assert.throws(() => ev('%.duration = 4\n[0, 1]\n% d'), /"d" cannot work on the frame/);
  assert.throws(() => ev('%.duration = 4\n[0, 1]\n% a'), /"a" cannot work on the frame/);
});

