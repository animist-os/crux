// Postfix steps: X s and X s k (12.1) filled each leap of X with steps. Since
// 13.0 the postfix form is X ... (and X .., only the notes between), and s is
// an error. These are the 12.1 tests of s, written with "...".
// Plans: docs/plans/steps-postfix.md, docs/plans/dotdot-range.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const { parse } = golden;
function ev(src) {
  const r = parse(src).interp();
  return r.sections[r.sections.length - 1].toString();
}
// The steps, each rounded to the nearest whole number, and the timeScales.
const notes = src => parse(src).interp().sections.at(-1).values
  .map(p => p.tag === 'r' ? `r|${p.timeScale}` : `${Math.round(p.step)}${p.diad ? '&' + p.diad.join('&') : ''}|${p.timeScale}`);

test('postfix ...: fills every leap with steps of 1', () => {
  assert.equal(ev('[0, 1, 4, 3] ...'), '[0, 1, 2, 3, 4, 3]');
  assert.equal(ev('[0, 4, 0] ...'), '[0, 1, 2, 3, 4, 3, 2, 1, 0]');
  assert.equal(ev('[3, -1] ...'), '[3, 2, 1, 0, -1]');
  assert.equal(ev('[0, 0, 1, 2] ...'), '[0, 0, 1, 2]');
  assert.equal(ev('[2, 2] ...'), '[2, 2]');
  assert.equal(ev('[] ...'), '[]');
  assert.equal(ev('[5] ...'), '[5]');
});

test('postfix ...: fractional steps keep the fraction of the left pip', () => {
  assert.equal(ev('[0, 1/2, 3] ...'), ev('[0, 1/2, 3/2, 5/2, 3]'));
});

test('postfix ...: time is not divided; a new pip copies the left pip', () => {
  assert.equal(ev('[0 | 2, 4] ...'), '[0 | 2, 1 | 2, 2 | 2, 3 | 2, 4]');
  assert.equal(ev('[0, 3 | 1/2, 0] ...'), ev('[0, 1, 2, 3 | 1/2, 2 | 1/2, 1 | 1/2, 0]'));
});

test('postfix ...: rests are not filled across; diads are not copied', () => {
  assert.equal(ev('[0, r, 4] ...'), '[0, r, 4]');
  assert.equal(ev('[4, 0 & 4, 2] ...'), '[4, 3, 2, 1, 0 & 4, 1, 2]');
});

test('postfix ...: binds as a postfix', () => {
  assert.equal(ev('[0, 3] ... * [3]'), '[3, 4, 5, 6]');
  assert.equal(ev('[0, 3] ... t'), '[0, 1, 2, 3]');
  assert.equal(ev('A = [0, 3]\nB = [9]\nA ... z B'), '[0, 9, 1, 2, 3]');
  assert.equal(ev('[0, 3] ...\n[5]'), '[5]');
  assert.equal(ev('([0, 2] * [0, 4]) ...'), '[0, 1, 2, 3, 4, 5, 6]');
});

test('postfix ...: in an @ entry, a range fills one leap', () => {
  assert.equal(ev('R = [0, 1, 4, 3]\nR @ [@1...2 ...]'), '[0, 1, 2, 3, 4, 3]');
  assert.equal(ev('[0, 4, 0] @ [@1...2 ...]'), '[0, 4, 3, 2, 1, 0]');
  assert.equal(ev('[0, 7] @ [@0...1 ... * [1]]'), '[1, 2, 3, 4, 5, 6, 7, 8]');
  assert.equal(ev('[0, 4, 9, 5] @ [@-2...-1 ...]'), '[0, 4, 9, 8, 7, 6, 5]');
});

test('@ (12.1): any postfix may follow the target', () => {
  assert.equal(ev('[0, 1, 2] @ [@1 t * 2]'), '[0, 3, 2]');
  assert.equal(ev('[0, 0, 1] @ [@0...1 t]'), '[0 | 2, 1]');
  assert.equal(ev('[0, 1, 2] @ [@1 : 2]'), '[0, 1, 1, 2]');
});

test('the bracketed 12.0 form and .s stay errors', () => {
  assert.throws(() => ev('[0, 3] s [2]'), /"X s \[k\]" \(steps with a mot on the right\) was removed in Crux 12\.0.*Since 13\.0, postfix "X \.\.\." fills/);
  assert.throws(() => ev('[0, 3] .s [2]'), /"\.s" \(cog steps\) was removed/);
});

test('postfix dots: not on the frame', () => {
  assert.throws(() => ev('%.duration = 8\n[0, 4]\n% ...'), /"\.\.\." cannot work on the frame/);
  assert.throws(() => ev('%.duration = 8\n[0, 4]\n% ..'), /"\.\." cannot work on the frame/);
});

test('an assignment to s still warns; s ... is the name, then postfix dots', () => {
  const r = golden.crux_interp('s = [0, 2]\ns ...');
  assert.equal(String(r.sections[0]), '[0, 1, 2]');
  assert.ok((r.warnings || []).some(w => /removed postfix steps operator/.test(w.message)));
  assert.equal(ev('s = [9]\n[0, 4] @ [@0 [s]]'), '[9, 4]');
});

test('13.0: X s and X s k are errors that name X ... and the compound form', () => {
  assert.throws(() => ev('[0, 4] s'), /Line 1, col 8: Postfix "s" was replaced by postfix "\.\.\." in Crux 13\.0\. Write "\[0, 4\] \.\.\."/);
  assert.throws(() => ev('[1, 4] s 2'), /Write "\(\[1, 4\] \^ 1\/2\) \.\.\. \^ 2" for steps of 2/);
  assert.throws(() => ev('n = 2\n[0, 5] s n'), /Write "\(\[0, 5\] \^ 1\/n\) \.\.\. \^ n"/);
  assert.throws(() => ev('s = [9]\n[0, 4] @ [@0 s]'), /Postfix "s" was replaced/);
  assert.throws(() => ev('[0, 4] @ [@0...1 s]'), /Postfix "s" was replaced/);
  // s stays an operator letter, so it is not the argument of d.
  assert.throws(() => ev('A = [0, 4]\nA d s'), /Postfix "s" was replaced/);
});

// The 12.2.0 results of X s k, against the compound form (X ^ 1/k) ... ^ k:
// an uneven gap, durations, rests and diads. The steps can differ in floating
// point; the notes (rounded steps) and timeScales are the same.
test('13.0: (X ^ 1/k) ... ^ k gives the notes of the 12.2.0 X s k', () => {
  const cases = [
    ['([1, 4] ^ 1/2) ... ^ 2', '[1, 3, 4]'],
    ['([0, 6] ^ 1/2) ... ^ 2', '[0, 2, 4, 6]'],
    ['([0, 2] ^ 1/3) ... ^ 3', '[0, 2]'],
    ['([0, 3] ^ 1/3) ... ^ 3', '[0, 3]'],
    ['([0 | 2, 5 | /2, 1] ^ 1/2) ... ^ 2', '[0 | 2, 2 | 2, 4 | 2, 5 | /2, 3 | /2, 1]'],
    ['([0, r, 4, 0] ^ 1/2) ... ^ 2', '[0, r, 4, 2, 0]'],
    ['([4, 0 & 4, 2] ^ 1/2) ... ^ 2', '[4, 2, 0 & 4, 2]'],
    ['([0, 7, 0] ^ 1/3) ... ^ 3', '[0, 3, 6, 7, 4, 1, 0]'],
    ['([0, 2] ^ 2) ... ^ 1/2', '[0, 0.5, 1, 1.5, 2]'],
  ];
  for (const [now, was] of cases) {
    if (/\.5/.test(was)) assert.equal(ev(now), was, now);
    else assert.deepEqual(notes(now), notes(was), now);
  }
  // Not exact in floating point: the same notes, not the same steps.
  assert.equal(ev('([0, 7, 0] ^ 1/3) ... ^ 3'), '[0, 3, 6, 6.999999999999999, 3.999999999999999, 0.9999999999999991, 0]');
  // A step that is not a whole number can round to the other note.
  assert.notDeepEqual(notes('([3.5, 0] ^ 1/3) ... ^ 3'), notes('[3.5, 0.5, 0]'));
});

test('review: never past the right pip; large steps', () => {
  assert.equal(ev('[0, 3] ...'), '[0, 1, 2, 3]');
  assert.equal(ev('[3000000001, 3000000004] ...'), '[3000000001, 3000000002, 3000000003, 3000000004]');
  // The tolerance of between: 1.2000000000000002 counts as 1.2.
  assert.equal(ev('([1, 6] ^ 1/5) ...'), '[0.2, 1.2000000000000002]');
});
