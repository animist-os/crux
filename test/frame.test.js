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
  assert.deepEqual(r.sections.map(String), ['[0, r | 3]']);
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
  assert.deepEqual(strs('%.duration = 4\n[%.duration, %.duration / 2]'), ['[4, 2, r | 2]']);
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

// === Placement (step 5 of a run, frame in use) ===

const { motTime, sameTime } = golden._cruxInternals;
const kinds = r => r.warnings.map(w => w.kind);

test('placement: a voice that ends before F gets one rest, an empty voice is one rest', () => {
  assert.deepEqual(strs('%.duration = 12\n[0 -> 7]'), ['[0, 1, 2, 3, 4, 5, 6, 7, r | 4]']);
  assert.deepEqual(strs('A = [0, 1]\n%.duration = 4\nA'), ['[0, 1, r | 2]']);
  assert.deepEqual(strs('%.duration = 4\n[]'), ['[r | 4]']);
  assert.deepEqual(strs('%.duration = 4\n!2\n[]'), ['[r | 4]']);
  // The offset is a leading rest.
  assert.deepEqual(strs('%.duration = 8\n[0]\n!4\n[1]'), ['[0, r | 7]', '[r | 4, 1, r | 3]']);
  // A section that is not a voice stays not a voice.
  assert.deepEqual(strs('%.duration = 4\n[0, 1]\n!\nw = _.count\n_ : w'), ['[0, 1, 0, 1]']);
  assert.equal(run('%.duration = 4\n[0]').duration, 4);
});

test('placement: a voice that ends within 1e-9 of F is left alone', () => {
  const r = run('%.duration = 1\n[0 | 1/10] : 10');
  assert.equal(r.sections[0].values.length, 10);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.duration, 1);
});

test('placement: a voice that goes past F is cut, with a voice-cut warning', () => {
  const r = run('%.duration = 3\n[0]\n!\n[0 | 2, 1 | 2]');
  assert.deepEqual(r.sections.map(String), ['[0, r | 2]', '[0 | 2, 1]']);
  assert.equal(r.warnings.length, 1);
  const w = r.warnings[0];
  assert.deepEqual([w.kind, w.name, w.voice, w.lost, w.line], ['voice-cut', 'voice 2', 2, 1, 3]);
  assert.equal(w.message, 'Voice 2 lasts 4, past the end of the frame at 3. It is cut at 3. Time lost: 1.');
  // The cut pip keeps its step and diad. A placed voice holds positive time.
  const v = run('%.duration = 3\n[0 | 2, 4 & 7 | -2]').sections[0].values;
  assert.deepEqual([v[1].step, v[1].diad, v[1].timeScale], [4, [7], 1]);
});

test('placement: a voice that enters at or after F is one rest of F', () => {
  const r = run('%.duration = 4\n[0]\n!4\n[1, 2]\n!6\n[]');
  assert.deepEqual(r.sections.map(String), ['[0, r | 3]', '[r | 4]', '[r | 4]']);
  assert.deepEqual(r.warnings.map(w => [w.kind, w.voice, w.lost]), [['voice-cut', 2, 2], ['voice-cut', 3, 0]]);
  assert.equal(r.warnings[0].message, 'Voice 2 enters at 4, at or after the end of the frame at 4, so it is one rest of 4. Time lost: 2.');
  // The voice number is the one in section_ranges.
  const s = run('%.duration = 2\n!\n[0]\n!\n_ : 2\n!3\n[1]');
  assert.equal(s.warnings[0].voice, 2);
  assert.equal(s.section_ranges.find(x => x.voice === 2).line_start, s.warnings[0].line);
});

test('placement: every voice lasts F', () => {
  for (const src of [
    '%.duration = 7\n[0 -> 9]\n!2\n[0 | 3]\n!\n[]\n!6.5\n[1, 2]',
    '%.duration = 17/2\n[0, 1] : %\n!1/3\n[0 | 1/3] : 30\n!8\n[0]',
    '%.duration = 5\n[{0 -> 9} | {1, 2}] : 4\n!\n[0 | 1/10] : 49\n!\n_ , [0]',
    '%.duration = 3\n[0 | -2, 1 | 2] : 3',
  ]) {
    golden.CRUX_SEED = 'place';
    try {
      const r = run(src);
      for (const v of r.sections) assert.ok(sameTime(motTime(v), r.frame.duration), `${src}: ${v}`);
      assert.equal(r.duration, r.frame.duration);
    } finally { golden.CRUX_SEED = undefined; }
  }
});

test('placement: only when the frame is in use', () => {
  // A host duration or a read does not place the voices.
  assert.deepEqual(strs('[0, 1]\n!4\n[2]', { frameDuration: 3 }), ['[0, 1]', '[r | 4, 2]']);
  assert.deepEqual(strs('[0, 1] : | %.duration\n!\n[2]', { frameDuration: 3 }), ['[0, 1, 0]', '[2]']);
  // 13.0: -> warns that it is deprecated; nothing else.
  assert.deepEqual(run('[0 -> 7]', { frameDuration: 2 }).warnings.map(w => w.kind), ['deprecated-operator']);
  // The declaration wins over the host.
  assert.deepEqual(strs('%.duration = 3\n[0]', { frameDuration: 100 }), ['[0, r | 2]']);
});

test('plan examples that need no frame op', () => {
  // [0, 2, 4] : % in a frame of 16: five passes and a 0.
  assert.deepEqual(strs('%.duration = 16\n[0, 2, 4] : %'), ['[0, 2, 4, 0, 2, 4, 0, 2, 4, 0, 2, 4, 0, 2, 4, 0]']);
  assert.deepEqual(strs('[0 -> 7] : | 3'), ['[0, 1, 2]']);
  assert.deepEqual(strs('[0 | 2, 1 | 2] : | 3'), ['[0 | 2, 1]']);
  // _ * [3, 0] has no %: it runs as before 12.0, and nothing is padded.
  const u = run('[0, 1, 2, 3]\n!8\n[4, 5]\n!\n_ * [3, 0]');
  assert.deepEqual(u.sections.map(String), ['[3, 4, 5, 6, 0, 1, 2, 3]', '[r | 8, 7, 8, 4, 5]']);
  assert.equal(u.frame.used, false);
  // Three voices in 32: a fill to the frame, a fill to 8 and 24 of rest, a
  // voice at 16 that lasts 2 and gets 14 of rest.
  const a = run('%.duration = 32\n[0, 1, 2, 3] : %\n!\n[7, 6] : | 8\n!16\n[0, 4] ^ 2');
  assert.equal(a.sections[0].values.length, 32);
  assert.equal(a.sections[1].toString(), '[7, 6, 7, 6, 7, 6, 7, 6, r | 24]');
  assert.equal(a.sections[2].toString(), '[r | 16, 0, 8, r | 14]');
  // A voice at 16 that fills to the end of the frame.
  const b = run('%.duration = 32\n[0 -> 7] : %\n!16\n[7, 6] : | (%.duration - 16)');
  assert.equal(b.sections[1].values.length, 17);
  assert.ok(sameTime(motTime(b.sections[1]), 32));
  // [0 -> 7] in a frame of 12: 8 long and 4 of rest.
  assert.deepEqual(strs('%.duration = 12\n[0 -> 7]'), ['[0, 1, 2, 3, 4, 5, 6, 7, r | 4]']);
});

test('placement: the trace maps the pips, and marks a pip that placement cut', () => {
  const t = golden.crux_trace('%.duration = 3\nA = [0 | 2, 1 | 2]\nA\n!1\nA');
  const [v1, v2] = t.sections;
  assert.equal(v1.values[1].origin.op, 'place');
  assert.equal(v1.values[1].origin.cut, true);
  assert.equal(v1.values[1].origin.arg.ts, 0.5);
  assert.equal(golden.crux_trace_frames(v1.values[1])[0].kind, 'lit');
  // Rests that placement adds have no origin, as the rest of an offset.
  assert.equal(v2.values[0].origin, undefined);
  assert.equal(golden.crux_trace('%.duration = 5\n[0]').sections[0].values[1].origin, undefined);
  // The fold reads the placed program.
  assert.ok(golden.crux_fold('%.duration = 3\nA = [0 | 2, 1 | 2]\nA\n!1\nA').notes.length >= 3);
});
