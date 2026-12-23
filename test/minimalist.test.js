import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const golden = createRequire(import.meta.url)('../dist/crux.cjs');
const read = file => readFileSync(new URL('../examples/libraries/' + file, import.meta.url), 'utf8');
const study = read('minimalist-study.crux');
const libraries = golden.cruxExampleLibraries;
const seedEnv = golden.crux_imports(study, libraries);
const play = code => golden.crux_interp(code, seedEnv).sections[0].values;
const steps = code => play(code).map(p => p.tag === 'r' ? null : p.step);

test('bundled libraries match the files and the study plays two parts of 12 bars', () => {
  for (const file of ['minimalist.crux', 'ornaments.crux']) {
    assert.equal(libraries.get(file), read(file).replace(/\r\n/g, '\n'));
  }
  const run = golden.crux_interp(study, seedEnv);
  assert.deepEqual(run.warnings, []);
  assert.deepEqual(run.sections.map(s => s.values.reduce((t, p) => t + p.timeScale, 0)), [96, 96]);
  const trace = golden.crux_trace(study, { seedEnv });
  assert.deepEqual(trace.sections.map(String), run.sections.map(String));
  assert.equal(golden.crux_fold(study, { seedEnv }).counts.notes, 132);
});

test('lens walks complete windows in either direction and lens_wrap circles the join', () => {
  const cell = [0, 4, 2, 5];
  for (const width of [0, 1, 2, 3, 4, 5, -1, -2, -3, -4, -5]) {
    const size = Math.min(cell.length, Math.abs(width) || 1);
    const windows = cell.map((_, i) => cell.slice(i, i + size)).filter(w => w.length === size);
    if (width < 0) windows.reverse();
    assert.deepEqual(steps('[' + cell + '] lens ' + width), windows.flat());
    assert.deepEqual(steps('[' + cell + '] lens_wrap ' + width),
      cell.flatMap((_, i) => cell.concat(cell).slice(i, i + size)));
  }
  assert.deepEqual(steps('[0,2,4] lens [2]'), [0,2,2,4]);
  assert.deepEqual(steps('[0,2,4] lens 2, [0,2,4] lens 3'), [0,2,2,4,0,2,4]);
  assert.deepEqual(steps('[] lens 2'), []);
});

test('lens keeps diads and rests, scaling the original durations by the width pip', () => {
  const pips = play('([0 & 4 | 2], <r>, [5]) lens [2 | 1/2]');
  assert.deepEqual(pips.map(p => p.timeScale), [1, 0.5, 0.5, 0.5]);
  assert.deepEqual(pips[0].diad, play('[0 & 4]')[0].diad);
  assert.equal(pips[1].tag, 'r');
  assert.equal(pips[2].tag, 'r');
});

test('phase repeats each rotation and pendulum turns without doubling the ends', () => {
  assert.deepEqual(steps('[0,2,4] phase 2'), [0,2,4, 0,2,4, 2,4,0, 2,4,0, 4,0,2, 4,0,2]);
  assert.deepEqual(steps('[0,2,4] pendulum'), [0,2,4,2]);
  assert.deepEqual(steps('[5] pendulum'), [5]);
});

test('grow and shed change length while build and thin keep each slot’s time', () => {
  assert.deepEqual(steps('[0,2,4] grow'), [0, 0,2, 0,2,4]);
  assert.deepEqual(steps('[0,2,4] shed'), [0,2,4, 2,4, 4]);
  assert.deepEqual(steps('[0,2,4] build'), [0,null,null, 0,2,null, 0,2,4]);
  assert.deepEqual(steps('[0,2,4] thin'), [0,2,4, 0,2,null, 0,null,null]);
  for (const op of ['build', 'thin']) {
    assert.deepEqual(play('[0|2,2|1/2,4] ' + op).map(p => p.timeScale), [2,0.5,1, 2,0.5,1, 2,0.5,1]);
  }
});
