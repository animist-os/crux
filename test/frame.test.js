import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import '../src/fold/trace.js';
import '../src/fold/model.js';
import { programMetrics } from '../src/fold/metrics.js';
import { migrateLength } from '../tools/migrate-length.js';

// The frame (12.0): %.duration = N, the host frame duration, %.duration
// reads, X : % and frame in the run result. See docs/plans/whole-frame.md.

const golden = globalThis.golden;
const run = (src, options) => golden.crux_interp(src, undefined, options);
const strs = (src, options) => run(src, options).sections.map(String);
const NOT_KNOWN = /The frame duration is not known here\. .*"%\.duration = N"/;

test('frame declaration: a number, a fraction or arithmetic on numbers', () => {
  assert.equal(run('%.duration = 16\n[0]').frame.duration, 16);
  assert.equal(run('%.duration = 17/2\n[0]').frame.duration, 8.5);
  assert.equal(run('%.duration = 16 * 4 // four bars\n[0]').frame.duration, 64);
  assert.equal(run('%.duration = (2 + 2) * 4\n[0]').frame.duration, 16);
  assert.equal(run('% . duration = 3\n[0]').frame.duration, 3);
  assert.deepEqual(run('%.duration = 16\n[0]').frame, { duration: 16, source: 'declared', used: true });
});

test('frame declaration: names, curlies, property reads and mots are errors', () => {
  const msg = what => new RegExp(`^Error: Line 1, col 1: The frame duration takes a number, a fraction or arithmetic on numbers, such as "%\\.duration = 16 \\* 4"\\. It takes no ${what}\\.$`);
  assert.throws(() => golden.parse('%.duration = n\n[0]'), msg('name'));
  assert.throws(() => golden.parse('%.duration = 16 * n\n[0]'), msg('name'));
  assert.throws(() => golden.parse('%.duration = {8, 16}\n[0]'), msg('curly'));
  assert.throws(() => golden.parse('A = [0]\n%.duration = A.duration\nA'), /Line 2, col 1: .* It takes no property read\./);
  assert.throws(() => golden.parse('%.duration = [4]\n[0]'), msg('mot'));
});

test('frame declaration: N above 0, one per program, above the first expression', () => {
  assert.throws(() => golden.parse('%.duration = 0\n[0]'), /^Error: Line 1, col 1: The frame duration must be a number above 0, got 0\.$/);
  assert.throws(() => golden.parse('%.duration = -2\n[0]'), /must be a number above 0, got -2/);
  assert.throws(() => golden.parse('%.duration = 4\n%.duration = 5\n[0]'),
    /^Error: Line 2, col 1: A program has one frame declaration\. Remove the second "%\.duration = N"\.$/);
  assert.throws(() => golden.parse('[0]\n%.duration = 4'),
    /^Error: Line 2, col 1: The frame declaration "%\.duration = N" must stand above the first expression of the program\. Move it to the top\. Definitions can come before it\.$/);
  assert.throws(() => golden.parse('[0]\n!\n%.duration = 4\n[1]'), /must stand above the first expression/);
  // Definitions, deferred ones too, and a leading "!" can come before it.
  assert.equal(run('A = [0]\nw = _.count\n%.duration = 4\nA').frame.duration, 4);
  assert.equal(run('!4\n%.duration = 8\n[0]').frame.duration, 8);
});

test('frame declaration: not a statement of a voice', () => {
  // No voice of its own, no assignment-after-output warning, voice null.
  const r = run('%.duration = 4\n!\n[0]');
  assert.deepEqual(r.sections.map(String), ['[0]']);
  assert.deepEqual(r.section_ranges.map(x => x.voice), [null, 1]);
  assert.deepEqual(golden.CruxWarnings('A = [0]\n%.duration = 4\nA'), []);
  assert.deepEqual(run('%.duration = 3').sections, []);
});

test('frame duration: declared, else host, else the longest voice', () => {
  assert.deepEqual(run('%.duration = 16\n[0]', { frameDuration: 8 }).frame, { duration: 16, source: 'declared', used: true });
  assert.deepEqual(run('[0]', { frameDuration: 8 }).frame, { duration: 8, source: 'host', used: false });
  // Offset included, after the _ ops, measured as time.
  assert.deepEqual(run('[0, 1, 2, 3]\n!8\n[4, 5]').frame, { duration: 10, source: 'voice 2', used: false });
  assert.deepEqual(run('[0, 1]\n!\n[4]\n_ : 3').frame, { duration: 6, source: 'voice 1', used: false });
  assert.deepEqual(run('[0 | -3]\n!\n[1]').frame, { duration: 3, source: 'voice 1', used: false });
  // A tie goes to the first voice, within 1e-9.
  assert.equal(run('[0 | 1/10] : 10\n!\n[1]').frame.source, 'voice 1');
  assert.equal(run('[0]\n!\n[1 | 1/3] : 3').frame.source, 'voice 1');
  // No voices and no declared or host duration.
  assert.deepEqual(run('// only a comment').frame, { duration: 0, source: 'none', used: false });
  assert.deepEqual(run('w = _.count\n_ : w').frame, { duration: 0, source: 'none', used: false });
});

test('frame duration: the host option must be a finite number above 0', () => {
  for (const bad of [0, -1, Infinity, NaN, '8']) {
    assert.throws(() => run('[0]', { frameDuration: bad }), /^Error: crux_interp: options\.frameDuration must be a finite number above 0, got /);
  }
  assert.equal(run('[0]', {}).frame.source, 'voice 1');
  assert.equal(run('[0]', { frameDuration: null }).frame.source, 'voice 1');
  // The second argument is still the bindings map.
  const env = golden.crux_env('A = [5]');
  assert.deepEqual(golden.crux_interp('A : %', env, { frameDuration: 2 }).sections.map(String), ['[5, 5]']);
});

test('%.duration reads the frame duration where Crux knows it', () => {
  assert.deepEqual(strs('%.duration = 4\n[%.duration, %.duration / 2]'), ['[4, 2]']);
  assert.deepEqual(strs('[0] : | (%.duration - 1)', { frameDuration: 3 }), ['[0, 0]']);
  assert.deepEqual(strs('[0, 1]\n!\n[2]\n_ : | %.duration', { frameDuration: 3 }), ['[0, 1, 0]', '[2, 2, 2]']);
  // Without a declared or host duration a read in a voice or a _ op is an error.
  assert.throws(() => run('[%.duration]'), NOT_KNOWN);
  assert.throws(() => run('[0]\n!\n_ : | %.duration'), NOT_KNOWN);
  assert.throws(() => run('F := %.duration\n[0]'), NOT_KNOWN);
});

test('%.duration in a definition is an ordinary read, not deferred', () => {
  // F is evaluated at its statement (a definition plays as a preview) and where it is used.
  assert.deepEqual(strs('F = %.duration\n[0] : | F', { frameDuration: 3 }), ['[0, 0, 0]']);
  assert.throws(() => run('F = %.duration\n[0]'), NOT_KNOWN);
  assert.deepEqual(golden.CruxWarnings('F = %.duration\n[0] : | F'), []);
  // Not deferred: the section plays.
  assert.deepEqual(golden.CruxSectionRanges('F = %.duration\n[0]').map(x => x.voice), [1]);
});

test('%.count and %.length are errors: the frame has no pip count', () => {
  assert.throws(() => golden.parse('[%.count]'), /^Error: Line 1, col 2: The frame has no pip count, so "%\.count" is an error\. %\.duration is the frame duration\.$/);
  assert.throws(() => golden.parse('[0] : %.length'), /The frame has no pip count, so "%\.length" is an error/);
});

test('X : % fills to the frame duration', () => {
  assert.deepEqual(strs('%.duration = 16\n[0, 2, 4] : %'), ['[0, 2, 4, 0, 2, 4, 0, 2, 4, 0, 2, 4, 0, 2, 4, 0]']);
  assert.deepEqual(strs('[0, 1] : %', { frameDuration: 3 }), ['[0, 1, 0]']);
  assert.deepEqual(strs('%.duration = 5\n[0, 1] : %'), strs('%.duration = 5\n[0, 1] : | %.duration'));
  assert.throws(() => run('[0, 1] : %'), NOT_KNOWN);
  assert.throws(() => golden.parse('[0 : %]'), /Line 1, col 7/);
  // A count that reads %.duration warns and names ": %".
  const ws = golden.CruxWarnings('[0] : %.duration');
  assert.equal(ws.length, 1);
  assert.equal(ws[0].kind, 'count-from-duration');
  assert.match(ws[0].message, /write ": %"/);
  assert.deepEqual(golden.CruxWarnings('[0] : %'), []);
});

test('plan example: no declaration, a fill under a host', () => {
  // [0, 2] : % then [0 -> 7]: under a host of 16 voice 1 fills 16 and voice 2
  // stays 8 long. Nothing is placed. With no host it is frame-not-known.
  const src = '[0, 2] : %\n!\n[0 -> 7]';
  const r = run(src, { frameDuration: 16 });
  assert.equal(golden._cruxInternals.motTime(r.sections[0]), 16);
  assert.equal(r.sections[1].toString(), '[0, 1, 2, 3, 4, 5, 6, 7]');
  assert.equal(r.frame.used, false);
  assert.throws(() => run(src), NOT_KNOWN);
});

test('frame: trace and the fold entry points take the run option', () => {
  const src = '[0, 1] : %\n!\n[2]';
  assert.throws(() => golden.crux_trace(src), NOT_KNOWN);
  const t = golden.crux_trace(src, { frameDuration: 3 });
  assert.deepEqual(t.sections.map(String), ['[0, 1, 0]', '[2]']);
  assert.ok(t.sections[0].values.every(p => p.origin));
  assert.equal(golden.crux_fold(src, { frameDuration: 3 }).notes.length, 4);
  assert.equal(programMetrics(src, { frameDuration: 3 }).notes, 4);
});

test('frame: the AST utilities accept a declaration, a read and a short fill', () => {
  const src = '%.duration = 8\nA = [0, 1 | 2]\nA : %, [%.duration] : | 1\n!\n[0] : %.duration';
  assert.equal(typeof golden.CruxProgramInfo(src).pip_count, 'number');
  assert.equal(typeof golden.computeHeightFromLeaves(src), 'number');
  assert.ok(Array.isArray(golden.findAllPipsWithPositions(src)));
  assert.deepEqual(golden.findAllTimescaleIndices(src), [src.indexOf('| 2') + 2, src.lastIndexOf('| 1') + 2]);
  assert.ok(Array.isArray(golden.findNumericValueIndicesAtDepth(src, 0)));
  assert.equal(golden.CruxSectionRanges(src).length, 2);
  assert.equal(migrateLength(src).text, src);
  // crux_env does not carry the frame to the programs that use its bindings.
  const env = golden.crux_env('%.duration = 4\nA = [1]');
  assert.ok(![...env.keys()].some(k => /frame/i.test(k)));
});
