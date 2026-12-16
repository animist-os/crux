// The reference manual (docs/manual/): every example runs, every error
// example fails, and every link inside the manual has a target. The build
// itself is tools/manual/build.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildManual } from '../tools/manual/build.mjs';
import { parseBlocks, inline, slug } from '../tools/manual/markdown.js';
import { frac, fractions } from '../tools/manual/shared.js';

test('every manual example runs and every link has a target', () => {
  const result = buildManual();
  assert.deepEqual(result.errors, []);
  assert.ok(result.examples > 100, `only ${result.examples} examples`);
  assert.ok(result.chapters.length >= 10);
});

test('the resolved manual writes the outputs in', () => {
  const { md } = buildManual();
  assert.match(md, /\[0, 1, 2\] <T> \[1, 2, 3\]\s+\/\/ => \[0, 1, 2, 3\]/);
  assert.match(md, /\/\/ error: .*Library not found/);
});

test('a | inside backticks does not split a table cell', () => {
  const [table] = parseBlocks('| a | b |\n|---|---|\n| `1 | 2` | x \\| y |\n');
  assert.deepEqual(table.rows, [['`1 | 2`', 'x | y']]);
});

test('* is not italic, and code is escaped', () => {
  assert.equal(inline('`A <> B` and A * B * C'), '<code>A &lt;&gt; B</code> and A * B * C');
});

test('headings take an id and classes', () => {
  const [h] = parseBlocks('# Appendix: examples {.new-page} {#appendix}\n');
  assert.equal(h.id, 'appendix');
  assert.deepEqual(h.classes, ['new-page']);
  assert.equal(slug('The `_` op'), 'the-op');
});

test('timescales print as fractions', () => {
  assert.equal(frac(2 / 3), '2/3');
  assert.equal(frac(0.5), '/2');
  assert.equal(frac(-0.25), '-/4');
  assert.equal(fractions('[0 | 0.666667]'), '[0 | 2/3]');
});
