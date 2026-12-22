import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

const golden = globalThis.golden;

test('assigning to r gives a warning, and the program still runs', () => {
  const ws = golden.CruxWarnings('r = [0...-2]\n[1, 2]');
  assert.equal(ws.length, 1);
  assert.equal(ws[0].kind, 'reserved-name');
  assert.equal(ws[0].name, 'r');
  assert.equal(ws[0].line, 1);
  assert.equal(ws[0].column, 1);
  assert.match(ws[0].message, /rest/);

  const result = golden.crux_interp('r = [0...-2]\n[1, 2]');
  const rw = result.warnings;
  assert.equal(rw.length, 1);
  assert.equal(rw[0].name, 'r');
});

test('r warns in each assignment form; an operator letter does not (15.2)', () => {
  for (const op of ['=', ':=', '?=']) {
    const ws = golden.CruxWarnings(`r ${op} [0]\n[1]`);
    assert.equal(ws.length, 1, `r ${op}`);
    assert.equal(ws[0].name, 'r');
    for (const name of ['a', 'd', 'k', 'p', 's', 'z', 'j', 'l', 'f', 't', 'm']) {
      assert.deepEqual(golden.CruxWarnings(`${name} ${op} [0]\n[1]`), [], `${name} ${op}`);
    }
  }
  // The name reads as the name where an operand stands.
  assert.equal(golden.crux_interp('m = 4\nn = 2\n[m : 3, n]').sections[0].toString(), '[4, 4, 4, 2]');
});

test('assigning to count, duration or length warns, and the program still runs', () => {
  for (const name of ['count', 'duration', 'length']) {
    for (const op of ['=', ':=', '?=']) {
      const ws = golden.CruxWarnings(`${name} ${op} [0]\n[1]`);
      assert.equal(ws.length, 1, `${name} ${op}`);
      assert.equal(ws[0].kind, 'reserved-name');
      assert.equal(ws[0].name, name);
      assert.match(ws[0].message, /property/);
    }
  }
  assert.equal(golden.crux_interp('count = [3]\ncount').sections[0].toString(), '[3]');
  // Names that start with one do not warn.
  assert.deepEqual(golden.CruxWarnings('counter = [0]\ncounter'), []);
});

test('positions are in the original source, across semicolons and lines', () => {
  const src = 'x = [0]\n  r := [1]; count ?= [2]\nx';
  const ws = golden.CruxWarnings(src);
  assert.deepEqual(ws.map(w => [w.name, w.line, w.column]), [['r', 2, 3], ['count', 2, 13]]);
  assert.equal(src[ws[0].position], 'r');
  assert.equal(src[ws[1].position], 'c');
});

test('ordinary names, and names that start with an operator letter, do not warn', () => {
  for (const src of ['x = [0...-2]\nx', 'rr = [0]\nrr', 'rest = [0]\nrest', 'key = [0]\nkey',
    'pip = [0]\npip', 'steps = [0]\nsteps', 'zeta = [0]\nzeta', 'jam = [0]\njam', 'lens = [0]\nlens', 'fold = [0]\nfold', 'tie = [0]\ntie', 'mm = [0]\nmm', 'c = [0]\nc', '[r, 1, 2]']) {
    assert.deepEqual(golden.CruxWarnings(src), [], src);
  }
  assert.deepEqual(golden.crux_interp('[0, 1]').warnings, []);
});

test('a source that does not parse gives no warnings', () => {
  assert.deepEqual(golden.CruxWarnings('r = [0 ->'), []);
});

test('warnings do not carry over from one parse to the next', () => {
  golden.CruxWarnings('r = [0]\n[1]');
  assert.deepEqual(golden.CruxWarnings('x = [0]\nx'), []);
});
