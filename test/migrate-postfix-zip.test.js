import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { migratePostfixZip } from '../tools/migrate-postfix-zip.js';

const golden = globalThis.golden;
const mig = (s) => migratePostfixZip(s).text;
const pips = (s) => {
  const r = golden.crux_interp(s);
  return JSON.stringify(r.sections.map(sec => sec.values.map(p => [p.tag ?? p.step, p.timeScale])));
};
const D = 'A = [0, 1, 2]\nB = [10, 11]\nC = [20, 21, 22, 23]\n';

test('postfix zip: a whole expression loses its parentheses', () => {
  assert.equal(mig(D + '(A, B, C)z'), D + 'A z B z C');
  assert.equal(mig(D + 'X = (A * 1, A)z'), D + 'X = A * 1 z A');
  assert.equal(mig(D + 'D = (A, B, C ) z'), D + 'D = A z B z C');
});

test('postfix zip: parentheses stay when an operator follows', () => {
  assert.equal(mig(D + '(A, B * 2)z * |/2'), D + '(A z B * 2) * |/2');
  assert.equal(mig(D + '((A, B) z) || [1/2]'), D + '(A z B) || [1/2]');
});

test('postfix zip: a comma part needs no parentheses', () => {
  assert.equal(mig(D + 'C, (A, B)z'), D + 'C, A z B');
});

test('postfix zip: nested zips keep their grouping', () => {
  assert.equal(mig(D + '((A, B)z, C)z'), D + '(A z B) z C');
  assert.equal(mig(D + '(A z B, C)z'), D + '(A z B) z C');
  assert.equal(mig(D + '((A, B), C)z'), D + '(A, B) z C');
});

test('postfix zip: one part is left as it was', () => {
  assert.equal(mig(D + '(A)z'), D + '(A)');
});

test('postfix zip: names, comments and binary zips do not change', () => {
  const src = 'zeta = [1]\n// (A, B)z in a comment\nA = [0]\nA z zeta';
  assert.deepEqual(migratePostfixZip(src).edits, []);
  assert.equal(mig(src), src);
});

test('postfix zip: a second run changes nothing', () => {
  const once = mig(D + '((A, B)z, C)z * 2');
  assert.equal(mig(once), once);
});

test('postfix zip: the rewrite runs in 10.0', () => {
  for (const s of ['(A, B, C)z', '(A, B * 2)z * |/2', '((A, B)z, C)z', '((A, B), C)z', 'C, (A, B)z']) {
    assert.doesNotThrow(() => pips(mig(D + s)), s);
  }
  assert.equal(pips(mig(D + '(A, B, C)z')), pips(D + 'A z B z C'));
});

test('postfix zip: an elision (14.x) is a comma part and an operand that binds looser than z', () => {
  const D3 = 'A = [0, 1, 2]\nB = [2, 11]\nC = [20, 21, 22, 23]\n';
  const was = golden._cruxInternals.setElision(true);
  try {
    const cases = [
      ['(A, B)z <?> C', 'A z B <?> C'],
      ['X = (A, B)z <?> C\nX', 'X = A z B <?> C\nX'],
      ['C, (A, B)z <?> C', 'C, A z B <?> C'],
      ['(A <?> B, C)z', '(A <?> B) z C'],
      ['(A, B <?> C)z', 'A z (B <?> C)'],
      ['(C, A <> B)z', 'C z (A <> B)'],
      ['T = [2]\n(C, A <T> B)z', 'T = [2]\nC z (A <T> B)'],
    ];
    for (const [before, after] of cases) {
      assert.equal(mig(D3 + before), D3 + after, before);
      // The rewrite plays as binary z with the parts written out.
      const written = before.replace(/\(([^()]*)\)z/, (_, inner) => `(${inner.split(/,(?![^(]*\))/).map(p => `(${p.trim()})`).join(' z ')})`);
      assert.equal(pips(D3 + after), pips(D3 + written), before);
    }
  } finally {
    golden._cruxInternals.setElision(was);
  }
});
