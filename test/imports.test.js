import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCruxFile, runCruxFile } from '../src/files.js';
import '../src/fold/trace.js';
import '../src/fold/model.js';

const golden = globalThis.golden;
const study = fileURLToPath(new URL('../examples/libraries/ornament-study.crux', import.meta.url));
const notes = run => run.sections[0].values.map(p => p.step);

test('ornaments decorate each step and keep the length of the phrase', () => {
  const { source, seedEnv } = readCruxFile(study);
  const run = runCruxFile(study);
  assert.deepEqual(notes(run), [0,2,4,3,2,1,0, -1,0, 3,2, 4,5,4, 3,2,3, 3,2,1,2, 0,1,2,1, 0,1,0,1,0]);
  assert.ok(Math.abs(run.duration - 16) < 1e-9);
  for (const name of seedEnv.keys()) {
    // trills takes a count on its right. Every other ornament is a postfix.
    const r = golden.crux_interp('[0|2,2|3] ' + name + (name === 'trills' ? ' 3' : ''), seedEnv);
    assert.ok(Math.abs(r.duration - 5) < 1e-9, name);
  }
  assert.deepEqual(notes(golden.crux_trace(source, { seedEnv })), notes(run));
  assert.equal(golden.crux_fold(source, { seedEnv }).counts.notes, 30);
  assert.deepEqual(golden.CruxWarnings(source, seedEnv), []);
  assert.equal(golden.CruxSectionRanges(source, seedEnv)[0].voice, 1);
  assert.throws(() => golden.crux_interp(source), /al/);
});

test('imports layer dependencies once, in order, with local and seed bindings', () => {
  const libs = new Map([
    ['base', 'up = _ * [1]\nstart = [2]'],
    ['first', '// #import base\ntwice = _ up up\nstart = [6]'],
    ['second', '// #import base\nadd = _ * $'],
  ]);
  const src = '  // #import first // comment\r\n//#import second\n// #import base\nstart twice add offset';
  const seedEnv = golden.crux_env('offset = [3]');
  const env = golden.crux_imports(src, libs, { seedEnv });
  assert.deepEqual(notes(golden.crux_interp(src, env)), [11]);
  assert.deepEqual(notes(golden.crux_interp('start = [8]\nstart twice', env)), [10]);
  assert.deepEqual([...seedEnv.keys()], ['offset']);
  assert.equal(golden.crux_imports('[1] // #import missing', libs, { seedEnv }), seedEnv);
  assert.equal(golden.crux_imports('// #important thing\n[0]', libs), undefined);
});

test('import errors include the score line and the dependency chain', () => {
  const libs = new Map([['a', '// #import b'], ['b', '// #import a']]);
  const load = () => golden.crux_imports('\n// #import a', libs);
  assert.throws(load, e => e.importLine === 2 && /Circular import: a -> b -> a/.test(e.message));
  libs.delete('b');
  assert.throws(load, /#import a .*#import b .*not found/);
  libs.set('b', 'x = [0]\n! 4\ny = [1]');
  assert.throws(load, /section separator/);
  libs.set('b', 'bad = [');
  assert.throws(load, /#import b .*Line 1/);
  for (const bad of ['[0]', '%.duration = 8', '_ * [3]']) {
    libs.set('b', bad);
    assert.throws(load, /only definitions/);
  }
  assert.throws(() => golden.crux_imports('// #import', libs), /Write/);
});

test('Node rereads nested files relative to their importer and checks real paths', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crux-imports-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = name => path.join(dir, name);
  const write = (name, text) => fs.writeFileSync(file(name), text);
  fs.mkdirSync(file('piece/lib'), { recursive: true });
  const run = () => runCruxFile(file('piece/score.crux'));
  write('piece/score.crux', '// #import lib/main.crux\n[0] jump');
  write('piece/lib/main.crux', '// #import ../shared.crux\njump = _ shift');
  write('piece/shared.crux', 'shift = _ * [2]');
  assert.deepEqual(notes(run()), [2]);
  write('piece/shared.crux', 'shift = _ * [5]');
  assert.deepEqual(notes(run()), [5]);
  write('piece/shared.crux', '// #import ./score.crux');
  assert.throws(run, /Circular import/);
  write('outside.crux', 'shift = _');
  fs.symlinkSync(file('outside.crux'), file('piece/link.crux'));
  write('piece/shared.crux', '// #import link.crux');
  assert.throws(run, /inside the library root/);
  assert.deepEqual(notes(runCruxFile(file('piece/score.crux'), { root: dir })), [0]);
});

test('ornaments 15.2: graces, slide, the turn after, trill variants and short mordent names', () => {
  const { seedEnv } = readCruxFile(study);
  const pips = code => golden.crux_interp(code, seedEnv).sections[0].values.map(p => [p.step, p.timeScale]);
  assert.deepEqual(pips('[4|2] mu'), pips('[4|2] mordent_upper'));
  assert.deepEqual(pips('[4] ml'), pips('[4] mordent_lower'));
  assert.deepEqual(pips('[4] grace_upper'), [[5, 0.25], [4, 0.75]]);
  assert.deepEqual(pips('[4] grace_lower'), [[3, 0.25], [4, 0.75]]);
  assert.deepEqual(pips('[4] slide'), [[2, 0.25], [3, 0.25], [4, 0.5]]);
  assert.deepEqual(pips('[4|2] turn_after'), [[4, 1], [5, 0.25], [4, 0.25], [3, 0.25], [4, 0.25]]);
  assert.deepEqual(pips('[4] trill_upper'), [[5, 0.25], [4, 0.25], [5, 0.25], [4, 0.25]]);
  assert.deepEqual(pips('[4|2] trill_turn').map(p => p[0]), [4, 5, 4, 5, 4, 3, 4]);
  assert.deepEqual(pips('[4|2] trills 2'), pips('[4|2] trill'));
  assert.deepEqual(pips('[4|2] trills 4').map(p => p[0]), [4, 5, 4, 5, 4, 5, 4, 5, 4]);
  assert.deepEqual(pips('[4] trills 0'), [[4, 1]]);
  // Each pip of a phrase is decorated, and the phrase keeps its time.
  const run = golden.crux_interp('[0, 2|2] trills 3', seedEnv);
  assert.equal(run.sections[0].values.length, 14);
  assert.ok(Math.abs(run.duration - 3) < 1e-9);
});
