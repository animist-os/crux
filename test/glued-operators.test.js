import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { migrateGluedOps } from '../tools/migrate-glued-ops.js';

const golden = globalThis.golden;

// l, .l and f were removed in 12.0. The migration tools still read them.
function withRemovedOps(fn) {
  golden._cruxInternals.setLegacyStepsFoldLens(true);
  try { return fn(); } finally { golden._cruxInternals.setLegacyStepsFoldLens(false); }
}

function parseError(src) {
  try { golden.parse(src); } catch (e) { return e.message; }
  return null;
}

test('an operator letter that touches what follows it does not parse (9.0)', () => {
  for (const src of ['x = [0]\nx l3', 'x = [0]\nx j2', 'x = [0]\nx f1', 'x = [0]\nx m1', 'x = [0]\nx s2',
    'x = [0]\nam = [7]\n[2] jam', 'x = [0]\nx tie']) {
    assert.ok(parseError(src), src);
  }
});

test('the error names the operator and the fix', () => {
  const last = parseError('B = [0]\nA = B l3 f 1').split('\n').pop();
  assert.equal(last, '"l" is an operator and must not touch what follows it. Write "l 3", not "l3", or use another name if "l3" is a name.');
  assert.match(parseError('x = [0]\nam = [7]\n[2] jam'), /"j" is an operator.*"j am", not "jam"/);
});

test('with a space, or before a bracket, the operators parse as before', () => {
  for (const src of ['x = [0]\nx p [0]', 'x = [0]\nx .j[1]', 'x = [0]\nx t',
    'x = [0]\nx t, x', 'x = [0]\nx .j [1]', 'x = [0]\nx .t [1]']) {
    assert.equal(parseError(src), null, src);
  }
  withRemovedOps(() => {
    for (const src of ['x = [0]\nx l 3', 'x = [0]\nx f 1', 'x = [0]\nx .l[2]']) assert.equal(parseError(src), null, src);
  });
});

test('names that start with an operator letter are names', () => {
  const r = golden.crux_interp('jam = [1]\nlens = [2]\nfold = [3]\ntie = [4]\nmm = [5]\njam, lens, fold, tie, mm');
  assert.deepEqual(r.sections[0].values.map(p => p.step), [1, 2, 3, 4, 5]);
});

test('migrateGluedOps puts the space where the old grammar read the operator', () => {
  const cases = [
    ['nug = [0 -> 7]\nB = nug l3 f 1 f 1 f 1\nB', 'nug = [0 -> 7]\nB = nug l 3 f 1 f 1 f 1\nB'],
    ['x = [0]\nam = [7]\n[2] .jam', 'x = [0]\nam = [7]\n[2] .j am'],
    ['x = [0]\nx l3 .j2; x f1', 'x = [0]\nx l 3 .j 2; x f 1'],
    ['x = [0, 1]\nx .j3', 'x = [0, 1]\nx .j 3'],
    ['x = [0, 1]\nx .t2 .l3', 'x = [0, 1]\nx .t 2 .l 3'],
  ];
  for (const [before, after] of cases) withRemovedOps(() => {
    const r = migrateGluedOps(before);
    assert.equal(r.text, after, before);
    assert.equal(r.failed, false);
    assert.equal(golden.parse(after) !== null, true);
    assert.deepEqual(migrateGluedOps(after).edits, [], 'a second run changes nothing');
  });
});

test('migrateGluedOps leaves comments, .length and correct programs alone', () => {
  for (const src of ['x = [0, 1]\nx.length', '// x .j3 l3\n[0]', 'x = [0]\nx l 3', 'jam = [1]\njam']) {
    const r = migrateGluedOps(src);
    assert.equal(r.text, src, src);
    assert.deepEqual(r.edits, []);
  }
});

test('migrateGluedOps reports a program that does not parse for another reason', () => {
  const r = migrateGluedOps('x = [0\n');
  assert.equal(r.failed, true);
  assert.equal(r.text, 'x = [0\n');
});

test('the edit report gives the line and the text before and after', () => {
  const r = migrateGluedOps('x = [0]\n\nA = x l3');
  assert.deepEqual(r.edits.map(e => [e.line, e.before, e.after]), [[3, 'A = x l3', 'A = x l 3']]);
});
