// Postfix steps (12.1): X s and X s k fill each leap of X with steps.
// Plan: docs/plans/steps-postfix.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const { parse } = golden;
function ev(src) {
  const r = parse(src).interp();
  return r.sections[r.sections.length - 1].toString();
}

test('steps: fills every leap, step 1 by default', () => {
  assert.equal(ev('[0, 1, 4, 3] s'), '[0, 1, 2, 3, 4, 3]');
  assert.equal(ev('[0, 4, 0] s'), '[0, 1, 2, 3, 4, 3, 2, 1, 0]');
  assert.equal(ev('[3, -1] s'), '[3, 2, 1, 0, -1]');
  assert.equal(ev('[0, 0, 1, 2] s'), '[0, 0, 1, 2]');
  assert.equal(ev('[] s'), '[]');
  assert.equal(ev('[5] s'), '[5]');
});

test('steps: a step size; stops short; the sign is ignored', () => {
  assert.equal(ev('[1, 4] s 2'), '[1, 3, 4]');
  assert.equal(ev('[0, 6] s 2'), '[0, 2, 4, 6]');
  assert.equal(ev('[0, 4] s -1'), '[0, 1, 2, 3, 4]');
  assert.equal(ev('[0, 2] s 3'), '[0, 2]');
  assert.equal(ev('[0, 3] s 3'), '[0, 3]');
  assert.throws(() => ev('[0, 4] s 0'), /cannot be 0/);
});

test('steps: fractional steps and step sizes', () => {
  assert.equal(ev('[0, 2] s 1/2'), ev('[0, 2] s 0.5'));
  assert.equal(ev('[0, 2] s (1/2)'), ev('[0, 2] s 0.5'));
  assert.equal(ev('[0, 2] s 1/2'), ev('[0, 1/2, 1, 3/2, 2]'));
  assert.equal(ev('[0, 1/2, 3] s'), ev('[0, 1/2, 3/2, 5/2, 3]'));
});

test('steps: a name or a curly as the step size', () => {
  assert.equal(ev('n = 2\n[0, 5] s n'), '[0, 2, 4, 5]');
  assert.equal(ev('[0, 5] s {2}'), '[0, 2, 4, 5]');
});

test('steps: time is not divided; a new pip copies the left pip', () => {
  assert.equal(ev('[0 | 2, 4] s'), '[0 | 2, 1 | 2, 2 | 2, 3 | 2, 4]');
  assert.equal(ev('[0, 3 | 1/2, 0] s'), ev('[0, 1, 2, 3 | 1/2, 2 | 1/2, 1 | 1/2, 0]'));
});

test('steps: rests are not filled across; diads are not copied', () => {
  assert.equal(ev('[0, r, 4] s'), '[0, r, 4]');
  assert.equal(ev('[4, 0 & 4, 2] s'), '[4, 3, 2, 1, 0 & 4, 1, 2]');
});

test('steps: binds as a postfix', () => {
  assert.equal(ev('[0, 3] s * [3]'), '[3, 4, 5, 6]');
  assert.equal(ev('[0, 3] s 2 * [3]'), '[3, 5, 6]');
  assert.equal(ev('[0, 3] s t'), '[0, 1, 2, 3]');
  assert.equal(ev('A = [0, 3]\nB = [9]\nA s z B'), '[0, 9, 1, 2, 3]');
  assert.equal(ev('[0, 3] s\n[5]'), '[5]');
  assert.equal(ev('([0, 2] * [0, 4]) s'), '[0, 1, 2, 3, 4, 5, 6]');
});

test('steps: in an @ entry, a range fills one leap', () => {
  assert.equal(ev('R = [0, 1, 4, 3]\nR @ [@1..2 s]'), '[0, 1, 2, 3, 4, 3]');
  assert.equal(ev('[0, 4, 0] @ [@1..2 s]'), '[0, 4, 3, 2, 1, 0]');
  assert.equal(ev('[0, 7] @ [@0..1 s 3 * [1]]'), '[1, 4, 7, 8]');
  assert.equal(ev('[0, 4, 9, 5] @ [@-2..-1 s 2]'), '[0, 4, 9, 7, 5]');
});

test('@ (12.1): any postfix may follow the target', () => {
  assert.equal(ev('[0, 1, 2] @ [@1 t * 2]'), '[0, 3, 2]');
  assert.equal(ev('[0, 0, 1] @ [@0..1 t]'), '[0 | 2, 1]');
  assert.equal(ev('[0, 1, 2] @ [@1 : 2]'), '[0, 1, 1, 2]');
});

test('steps: the bracketed 12.0 form and .s stay errors', () => {
  assert.throws(() => ev('[0, 3] s [2]'), /"X s \[k\]" \(steps with a mot on the right\) was removed in Crux 12\.0.*Since 12\.1, "X s" with no bracket/);
  assert.throws(() => ev('[0, 3] .s [2]'), /"\.s" \(cog steps\) was removed/);
});

test('steps: not on the frame', () => {
  assert.throws(() => ev('%.duration = 8\n[0, 4]\n% s'), /"s" cannot work on the frame/);
});

test('steps: an assignment to s still warns', () => {
  const r = golden.crux_interp('s = [0, 2]\ns s');
  assert.equal(String(r.sections[0]), '[0, 1, 2]');
  assert.ok((r.warnings || []).some(w => /steps operator/.test(w.message)));
});

test('review: never past the right pip; names after s', () => {
  assert.equal(ev('[0, 3000000001] s 1000000000.5'), '[0, 1000000000.5, 2000000001, 3000000001]');
  assert.equal(ev('[3000000001, 0] s 1000000000.5'), '[3000000001, 2000000000.5, 1000000000, 0]');
  assert.equal(ev('g = 2\n[0, 4] s g'), '[0, 2, 4]');
  assert.equal(ev('c = 2\n[0, 4] s c'), '[0, 2, 4]');
  assert.equal(ev('s = [9]\n[0, 4] @ [@0 s]'), '[0, 4]');
  assert.equal(ev('s = [9]\n[0, 4] @ [@0 [s]]'), '[9, 4]');
});
