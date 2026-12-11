// tools/migrate-user-operators.js (14.0 plan, PR 2): the pin of a curly is
// "==", and an open name alone in an @ entry is written [name].
import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateUserOperators, oldOutput, newOutput, SEEDS, rewriteJsonText, rewriteJsPins } from '../tools/migrate-user-operators.js';
import '../src/index.js';

const golden = globalThis.golden;
const I = golden._cruxInternals;
const text = src => migrateUserOperators(src).text;

test('the pin $ becomes ==, also with a space before it', () => {
  assert.equal(text('[{0, 1}$, {0...9}?x]'), '[{0, 1}==, {0...9}?x]');
  assert.equal(text('[{0, 1} $] * [0, 1]'), '[{0, 1}==] * [0, 1]');
  assert.equal(text('[{0...9}$beef]'), '[{0...9}==beef]');
  assert.equal(text('[{0 | 2, 1}$]'), '[{0 | 2, 1}==]');
  assert.equal(text('// {0, 1}$ in a comment\n[{0, 1}$]'), '// {0, 1}$ in a comment\n[{0, 1}==]');
  for (const src of ['[{0, 1}$, {0...9}?x]', '[{0, 1} $] * [0, 1]']) {
    const out = text(src);
    for (const seed of SEEDS) assert.equal(newOutput(out, seed), oldOutput(src, seed), `${src} ${seed}`);
  }
});

test('a seeded draw after a pin that moved the text is reported, and the rewrite kept', () => {
  const r = migrateUserOperators('[{0, 1}$, {0...9}$beef]');
  assert.equal(r.status, 'rewritten');
  assert.equal(r.text, '[{0, 1}==, {0...9}==beef]');
  assert.equal(r.seededDrawMoved, true);
  assert.match(r.reports.at(-1).reason, /seeded draw moved/);
  // A space before the pin: the text does not move, so the draw stays.
  const same = migrateUserOperators('[{0, 1} $, {0...9} $beef]');
  assert.equal(same.text, '[{0, 1}==, {0...9}==beef]');
  assert.equal(same.seededDrawMoved, false);
});

test('an open name alone in an entry is written [name]; other open entries are reported', () => {
  const r = migrateUserOperators('keep = _\n[1, 2, 3]\n_ @ [@1 keep]');
  assert.equal(r.text, 'keep = _\n[1, 2, 3]\n_ @ [@1 [keep]]');
  assert.equal(r.status, 'rewritten');
  const other = migrateUserOperators('keep = _\n[1, 2, 3]\n_ @ [@1 keep * [2]]');
  // In 14.0 it is a call, so its notes change: left as written, reported.
  assert.equal(other.status, 'left');
  assert.match(other.reports[0].reason, /"keep" is open, so this entry is a call in 14.0/);
  assert.match(other.reports.at(-1).reason, /pips change/);
  assert.equal(text('keep = [5]\n[1, 2, 3] @ [@1 keep]'), 'keep = [5]\n[1, 2, 3] @ [@1 keep]');
});

test('14.0 text is left alone, so a second run changes nothing', () => {
  for (const src of ['[{0, 1}$, {0...9}$beef]', 'keep = _\n[1]\n_ @ [@0 keep]']) {
    const once = text(src);
    const twice = migrateUserOperators(once);
    assert.equal(twice.status, once.includes('==') ? 'current' : 'unchanged');
    assert.equal(twice.text, once);
  }
  assert.equal(migrateUserOperators('[1] *').status, 'failed');
});

test('$ after a curly is an error that names ==; the tool switch reads it as before', () => {
  assert.throws(() => golden.parse('[{0, 1}$beef]'), /The pin of a curly is "==" since Crux 14.0: write "==beef", not "\$beef"/);
  assert.throws(() => golden.parse('[{0, 1} $]'), /write "==", not "\$"/);
  const was = I.setLegacyPins(true);
  try {
    assert.deepEqual(golden.crux_interp('[{0...99}$beef]').sections[0].values.map(p => p.step),
      golden.crux_interp('[{0...99}==beef]').sections[0].values.map(p => p.step));
  } finally {
    I.setLegacyPins(was);
  }
  // == touches the curly's seed name; ?name is as before.
  assert.equal(golden.crux_interp('[{0...99}==beef]').random, false);
  assert.equal(golden.crux_interp('[{0...99}==]').random, true);
});

test('--json rewrites the program strings; --js rewrites pins in string literals only', () => {
  const src = '{"rows": [{"program": "[{0, 1}$]", "name": "a {b}$"}]}\n';
  assert.equal(rewriteJsonText(src, new Set(['program'])).text, src.replace('[{0, 1}$]', '[{0, 1}==]'));
  const js = "run('[{0, 1}$]');\nconst re = /\\}$/;\nconst t = `${a}$`;\nconst u = `[{0, 1}$] ${x}`;\n";
  const r = rewriteJsPins(js);
  assert.equal(r.text, js.replace("'[{0, 1}$]'", "'[{0, 1}==]'"));
  assert.equal(r.count, 1);
  assert.equal(r.skipped, 2);
});
