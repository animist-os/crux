import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';

// section_ranges on the crux_interp result, and golden.CruxSectionRanges
// (11.0.0). One entry per section: { start, end, line_start, line_end, voice }.
// A section after the first starts at its "!".

const ranges = src => golden.crux_interp(src).section_ranges;
const texts = src => ranges(src).map(r => src.slice(r.start, r.end));

// The ranges cover the source in order, with no gap and no overlap.
function assertCovers(src) {
  const rs = ranges(src);
  assert.equal(rs[0].start, 0);
  rs.forEach((r, i) => {
    assert.ok(r.end >= r.start);
    if (i > 0) assert.equal(r.start, rs[i - 1].end);
  });
  assert.equal(rs[rs.length - 1].end, src.length);
}

test('section_ranges: one section is the whole source', () => {
  assert.deepEqual(ranges('[0, 1]'), [{ start: 0, end: 6, line_start: 1, line_end: 1, voice: 1 }]);
  assert.deepEqual(ranges('[0, 1]\n'), [{ start: 0, end: 7, line_start: 1, line_end: 1, voice: 1 }]);
  assert.deepEqual(ranges('[0, 1]\n\n'), [{ start: 0, end: 8, line_start: 1, line_end: 2, voice: 1 }]);
});

test('section_ranges: several sections, each from its "!"', () => {
  const src = '[0]\n!\n[1]\n!\n[2]';
  assert.deepEqual(ranges(src), [
    { start: 0, end: 4, line_start: 1, line_end: 1, voice: 1 },
    { start: 4, end: 10, line_start: 2, line_end: 3, voice: 2 },
    { start: 10, end: 15, line_start: 4, line_end: 5, voice: 3 },
  ]);
  assert.deepEqual(texts(src), ['[0]\n', '!\n[1]\n', '!\n[2]']);
  assertCovers(src);
});

test('section_ranges: an offset belongs to the section it begins', () => {
  const src = '[0, 1]\n!2\n[2]\n! 1/2\n[3]\n';
  assert.deepEqual(texts(src), ['[0, 1]\n', '!2\n[2]\n', '! 1/2\n[3]\n']);
  assert.deepEqual(ranges(src).map(r => [r.line_start, r.line_end]), [[1, 1], [2, 3], [4, 5]]);
  assertCovers(src);
});

test('section_ranges: a "!" in a comment starts no section', () => {
  const src = '// a comment! with a bang\n[0] // and ! here\n!\n// #preset A ! B\n[1]';
  const rs = ranges(src);
  assert.equal(rs.length, 2);
  assert.equal(rs[1].start, src.indexOf('\n!\n') + 1);
  assert.deepEqual(rs.map(r => [r.line_start, r.line_end]), [[1, 2], [3, 5]]);
  assertCovers(src);
});

test('section_ranges: comment lines go to the section around them', () => {
  // Leading comments are in section 1. A comment between the last statement
  // and the "!" is in the section it follows; one after the "!" is in the next.
  const src = '// #bpm 90\n\n// #volume 0.7\n[0]\n// #reverb 0.2\n!\n// #volume 0.5\n[1]\n';
  const rs = ranges(src);
  const sectionOf = text => rs.findIndex(r => src.indexOf(text) >= r.start && src.indexOf(text) < r.end) + 1;
  assert.equal(sectionOf('// #bpm'), 1);
  assert.equal(sectionOf('// #volume 0.7'), 1);
  assert.equal(sectionOf('// #reverb'), 1);
  assert.equal(sectionOf('// #volume 0.5'), 2);
  assert.deepEqual(rs.map(r => [r.line_start, r.line_end]), [[1, 5], [6, 8]]);
});

test('section_ranges: offsets are in the source as given (trim, semicolons)', () => {
  // The parse trims the source and reads ";" as a new line; the ranges still
  // index the original text.
  const src = '\n\n  a = [0]; a\n!\n  [1];[2]\n\n';
  const rs = ranges(src);
  assert.equal(rs.length, 2);
  assert.equal(src[rs[1].start], '!');
  assert.equal(rs[0].start, 0);
  assert.equal(rs[1].end, src.length);
  // line_end is the line of the last character, the final "\n" (line 6).
  assert.deepEqual(rs.map(r => [r.line_start, r.line_end]), [[1, 3], [4, 6]]);
});

test('section_ranges: CRLF line endings', () => {
  const src = '// #volume 0.7\r\n[0]\r\n!\r\n[1]\r\n';
  const rs = ranges(src);
  assert.deepEqual(texts(src), ['// #volume 0.7\r\n[0]\r\n', '!\r\n[1]\r\n']);
  assert.deepEqual(rs.map(r => [r.line_start, r.line_end]), [[1, 2], [3, 4]]);
  assertCovers(src);
});

test('section_ranges: "!" on its own line between two statements', () => {
  // 12.0: "!" stands alone on its line, so no line is in two sections.
  const src = '[0]\n!\n[1]';
  assert.deepEqual(ranges(src), [
    { start: 0, end: 4, line_start: 1, line_end: 1, voice: 1 },
    { start: 4, end: 9, line_start: 2, line_end: 3, voice: 2 },
  ]);
});

test('section_ranges: a "!" or "!N" before the first voice', () => {
  // The first section is empty and plays nothing. The voice starts at the "!".
  assert.deepEqual(ranges('!4\n[0, 1]'), [
    { start: 0, end: 0, line_start: 1, line_end: 1, voice: null },
    { start: 0, end: 9, line_start: 1, line_end: 2, voice: 1 },
  ]);
  assert.deepEqual(golden.crux_interp('!4\n[0, 1]').sections.map(String), ['[r | 4, 0, 1]']);
  // Comment lines before the "!" stay in the empty first section.
  const src = '// #bpm 90\n!2\n[0]\n!\n[1]';
  assert.deepEqual(ranges(src).map(r => [r.line_start, r.line_end, r.voice]), [[1, 1, null], [2, 3, 1], [4, 5, 2]]);
  assertCovers(src);
});

test('section_ranges: ";" ends a line before and after "!"', () => {
  const src = '[0, 1]; !8; [4, 5]';
  const rs = ranges(src);
  assert.equal(rs.length, 2);
  assert.equal(src[rs[1].start], '!');
  assert.deepEqual(rs.map(r => r.voice), [1, 2]);
  assertCovers(src);
});

test('section_ranges: a section that plays nothing has voice null', () => {
  // An empty section and a section of global ops play nothing: the result
  // has fewer sections than section_ranges. voice maps one to the other.
  const src = 'a = [0]\n!\n!\na\n!\n_ * [1]\n!\n[5]';
  const r = golden.crux_interp(src);
  assert.equal(r.section_ranges.length, 5);
  assert.equal(r.sections.length, 3);
  assert.deepEqual(r.section_ranges.map(x => x.voice), [1, null, 2, null, 3]);
  assertCovers(src);
  // A program that starts with "!" has an empty first section.
  assert.deepEqual(ranges('!\n[0]'), [
    { start: 0, end: 0, line_start: 1, line_end: 1, voice: null },
    { start: 0, end: 5, line_start: 1, line_end: 2, voice: 1 },
  ]);
});

test('CruxSectionRanges: the same ranges without a run', () => {
  const src = '// #voice 1 Sampler\n[0]\n!\n[{0, 1}]\n';
  assert.deepEqual(golden.CruxSectionRanges(src), ranges(src));
  // It does not evaluate: a name that is not defined does not throw.
  assert.deepEqual(golden.CruxSectionRanges('[0]\n!\nnope').map(r => r.voice), [1, 2]);
  assert.throws(() => golden.CruxSectionRanges('[0'));
  // A source with no statement is one empty section that plays nothing.
  assert.deepEqual(golden.CruxSectionRanges(''), [{ start: 0, end: 0, line_start: 1, line_end: 1, voice: null }]);
  assert.deepEqual(golden.CruxSectionRanges('// only a comment\n'), [{ start: 0, end: 18, line_start: 1, line_end: 1, voice: null }]);
});
