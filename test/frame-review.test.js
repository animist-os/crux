import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import '../src/index.js';
import '../src/fold/trace.js';
import '../src/fold/model.js';
import { programMetrics } from '../src/fold/metrics.js';
import { migrateLength, migrateAndCheck } from '../tools/migrate-length.js';

// Fixes from the independent review of 12.0 steps 1 to 5.

const golden = globalThis.golden;
const { motTime, sameTime } = golden._cruxInternals;
const run = (src, options) => golden.crux_interp(src, undefined, options);
const strs = (src, options) => run(src, options).sections.map(String);
const NOT_KNOWN = /The frame duration is not known here/;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('review 1: the env keys of the frame are not names', () => {
  const env = golden.crux_env('__frameDuration__ := [7]');
  assert.deepEqual(golden.crux_interp('__frameDuration__', env).sections.map(String), ['[7]']);
  assert.deepEqual(golden.crux_interp('__frameDuration__', env, { frameDuration: 3 }).sections.map(String), ['[7]']);
  assert.deepEqual(strs('__frameDuration__ = [4, 5]\n[__frameDuration__.count]'), ['[2]']);
  assert.deepEqual(strs('%.duration = 2\n__frameDuration__ = [4, 5]\n[__frameDuration__.count, %.duration]'), ['[2, 2]']);
  assert.deepEqual(strs('__frameVoice__ = [9]\n[0]\n% , __frameVoice__'), ['[0, 9]']);
  assert.equal(typeof golden._cruxInternals.FRAME_KEY, 'symbol');
  assert.equal(typeof golden._cruxInternals.FRAME_VOICE_KEY, 'symbol');
});

test('review 2: a placed voice holds positive time (legacy: 16.0 removed the negative timescale)', () => {
  golden._cruxInternals.setLegacyRhythm(true);
  try { review2(); } finally { golden._cruxInternals.setLegacyRhythm(false); }
});
function review2() {
  for (const op of ['% /', '% t', '% > [-1]']) {
    const r = run(`[0, 0 | -1]\n!\n[1, 2]\n${op}`);
    const times = r.sections.map(motTime);
    assert.ok(times.every(t => sameTime(t, times[0])), op);
  }
  assert.deepEqual(strs('[0, 0 | -1]\n!\n[1, 2]\n% t'), ['[0 | 2]', '[1, 2]']);
  assert.ok(run('%.duration = 2\n[0, 1 | -1]').sections[0].values.every(p => p.timeScale > 0));
  // Not placed: the sign stays, as before 12.0.
  assert.equal(run('[0, 1 | -1]').sections[0].values[1].timeScale, -1);
}

test('review 3: a voice that ends within the tolerance of F ends on F', () => {
  const r = run('%.duration = 1\n[0 | 0.9999999992]\n!\n[10]\n% : 3');
  assert.deepEqual(r.sections.map(motTime), [3, 3]);
  assert.equal(run('%.duration = 1\n[0 | 0.9999999992]').sections[0].values[0].timeScale, 1);
  for (let i = 0; i < 20; i++) {
    const v = run('%.duration = 1\n[0 | 0.9999999992]\n!\n[10]\n((% * [{1...9}]) : | 4) , [{20...99}]').sections;
    assert.deepEqual(v[1].values.map(p => p.step), v[0].values.map((p, k) => (k < 4 ? p.step + 10 : p.step)));
  }
});

test('review 4: a random count or fill time on % follows the run seed', () => {
  for (const src of ['[0]\n!\n[10]\n% : {2, 3, 4, 5}', '[0]\n!\n[10]\n% : | {1, 3, 5}', '[0]\n!\n[10]\n(% * [1]) : {2, 3, 4}']) {
    const seen = new Set();
    for (let i = 0; i < 8; i++) {
      golden.CRUX_SEED = 'review';
      try {
        const a = golden.crux_interp(src).sections.map(String).join(';');
        const t = golden.crux_trace(src);
        assert.equal(t.unseededRandom, false, src);
        seen.add(a + ' ' + t.sections.map(String).join(';') + ' ' + golden.crux_fold(src).notes.length);
      } finally {
        golden.CRUX_SEED = undefined;
      }
    }
    assert.equal(seen.size, 1, src);
  }
});

test('review 5: crux_env knows the declared frame duration', () => {
  const env = golden.crux_env('%.duration = 7\nF := %.duration\nG = %.duration');
  assert.deepEqual([...env.keys()], ['F', 'G']);
  assert.deepEqual(golden.crux_interp('F', env).sections.map(String), ['[7]']);
  // G is read where it is used: it needs a frame there.
  assert.deepEqual(golden.crux_interp('G', env, { frameDuration: 3 }).sections.map(String), ['[3]']);
});

test('review 6: the metrics replay keeps the declared frame duration', () => {
  const a = programMetrics('%.duration = 4\nA = [0, 1] : %\nA', { core: 'A' });
  const b = programMetrics('%.duration = 4\nA = [0, 1] : | 4\nA', { core: 'A' });
  assert.equal(a.coreRaw, 4);
  assert.equal(a.coreRaw, b.coreRaw);
  // The declaration wins over the host value, as in a run.
  assert.equal(programMetrics('%.duration = 4\nA = [0, 1] : %\nA', { core: 'A', frameDuration: 6 }).coreRaw, 4);
});

test('review 7: a property read as a timeScale, in every position', () => {
  const host = { frameDuration: 4 };
  const cases = [
    ['[0 | %.duration, 1 | %.duration]', '[0 | 4, 1 | 4]'],
    ['[0 | {%.duration, %.duration}]', '[0 | 4]'],
    ['[{0 | 2, 1 | 2} | %.duration]', '[0 | 8]', '[1 | 8]'],
    ['[0 | / %.duration]', '[0 | /4]'],
    ['[0 | / %.duration, 1 | / %.duration]', '[0 | /4, 1 | /4]'],
    ['r | / %.duration', '[r | /4]'],
    ['[0] : | {%.duration, %.duration}/2', '[0, 0]'],
    ['[0, 1, 2, 3] \\ %.duration', '[]'],
  ];
  for (const [src, ...want] of cases) {
    assert.ok(want.includes(strs(src, host)[0]), src);
    assert.throws(() => run(src), NOT_KNOWN, src);
  }
  // The same with .count and .duration on a name.
  assert.deepEqual(strs('B = [0 | 2, 1 | 2]\n[0 | B.duration, 1 | B.duration, 2 | {B.count, B.count}, 3 | / B.count]'),
    ['[0 | 4, 1 | 4, 2 | 2, 3 | /2]']);
  assert.deepEqual(strs('A = 2\n[0] : | {A, A}'), ['[0, 0]']);
  // A subdivide inside a mot runs at parse time: a plain error, never NaN.
  assert.throws(() => golden.parse('[[0 | %.duration]/]'),
    /^Error: Line 1, col 2: A subdivide inside a mot needs timeScales that are numbers, and "\[0 \| %\.duration\]\/" has a property read after a pipe\. Write the subdivide after the mot: "\[0 \| %\.duration\] \/"\.$/);
  assert.throws(() => golden.parse('B = [1]\n[[0 | B.count]/, 1]'), /A subdivide inside a mot needs timeScales that are numbers/);
  // A subdivide after a mot runs at eval and reads the name.
  assert.deepEqual(strs('B = [2, 3]\n[[0 | B.count, 1]]/'), ['[0 | 0.666667, 1 | /3]']);
  assert.deepEqual(strs('[0 | %.duration] /', host), ['[0]']);
});

test('review 8: a fill that would make too many pips stops at the cap', () => {
  assert.throws(() => run('[0...150000] : | 150001'), /^Error: Fill: more than 100000 pips \(MAX_FILL_PIPS\) to fill 150001$/);
  assert.equal(run('[0...99999] : | 100000').sections[0].values.length, 100000);
});

test('review 9: a pip count read from .duration warns', () => {
  const ws = golden.CruxWarnings('A = [0 | 2]\n[0 : A.duration]');
  assert.deepEqual(ws.map(w => [w.kind, w.line, w.column]), [['count-from-duration', 2, 6]]);
  assert.equal(ws[0].message, '": A.duration" is a count: it repeats the pip A.duration times. There is no fill inside a mot. To repeat a mot until it lasts that time, write ": | A.duration" after the mot.');
  assert.match(golden.CruxWarnings('[0 : %.duration]')[0].message, /write ": %" after the mot/);
  assert.deepEqual(golden.CruxWarnings('A = [0 | 2]\n[0 : A.count]'), []);
});

test('review 10: migrate-length, one edit per offset', () => {
  assert.equal(migrateLength('A=[0,1]; n=2; [A.length * n]').text, 'A=[0,1]; n=2; [A.count * n]');
  const lib = 'foo = [0...9]\nwindow_size = 3\nwindow_walk = 2\nw = [0...(foo.length - window_size) / window_walk]\nw';
  assert.equal(migrateLength(lib).text, lib.replace('foo.length', 'foo.count'));
  assert.equal(migrateLength(lib).edits.length, 1);
});

test('review 10: migrate-length, stdin is checked as a file is', () => {
  const src = 'A=[0,1]; [A.length, {0...99}==s]';
  assert.equal(migrateAndCheck(src).changed, true);
  const cli = path.join(root, 'tools/migrate-length.js');
  const left = spawnSync(process.execPath, [cli], { input: src, encoding: 'utf8' });
  assert.equal(left.stdout, src);
  assert.match(left.stderr, /changed notes: left alone/);
  const done = spawnSync(process.execPath, [cli], { input: 'A=[0,1]\n[0] : A.length', encoding: 'utf8' });
  assert.equal(done.stdout, 'A=[0,1]\n[0] : A.count');
});

test('review 10: migrate-length --json keeps every key, and honors --keys', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'migrate-length-'));
  const file = path.join(dir, 'programs.json');
  fs.writeFileSync(file, '{"__proto__": {"code": "A=[0]; [A.length]"}, "code": "A=1; A.length", "other": "A=1; A.length"}\n');
  const cli = path.join(root, 'tools/migrate-length.js');
  spawnSync(process.execPath, [cli, '--json', '--write', file], { encoding: 'utf8' });
  const once = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(Object.prototype.hasOwnProperty.call(once, '__proto__'));
  assert.equal(once.__proto__.code, 'A=[0]; [A.count]');
  assert.equal(once.code, 'A=1; A.length', 'no mot and no --keys: not taken for a program');
  spawnSync(process.execPath, [cli, '--json', '--keys', 'code', '--write', file], { encoding: 'utf8' });
  const twice = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.equal(twice.code, 'A=1; A.count');
  assert.equal(twice.other, 'A=1; A.length');
  fs.rmSync(dir, { recursive: true });
});

test('review 11: a rest that placement added keeps no origin through frame ops', () => {
  for (const op of ['%', '% /', '% : {2, 2}', '% * [0, 7]', '% : | 4']) {
    const t = golden.crux_trace(`%.duration = 2\n[0]\n!1\n[5]\n${op}`);
    for (const v of t.sections) {
      for (const p of v.values) {
        if (p.tag === 'r') assert.equal(p.origin, undefined, op);
        else assert.equal(golden.crux_trace_frames(p)[0].kind, 'lit', op);
      }
    }
  }
});

test('duration in the result is time, with the frame in use or not', () => {
  assert.equal(run('[0 | 3] : | 2').duration, 2);
  assert.equal(run('[0 | 3, 1 | 2]').duration, 5);
  assert.equal(run('[0 | 3, 1 | 2]').quanta_count, 5);
  assert.equal(run('[0, 1]\n!4\n[2]').duration, 5);
  assert.equal(run('%.duration = 1\n[0 | 1/10] : 10').duration, 1);
});
