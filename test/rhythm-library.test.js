// examples/libraries/rhythm.crux: hold, lean, fold and retime (step 7 of
// docs/plans/rhythmic-mots.md), through the import mechanism, from the bundle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const golden = createRequire(import.meta.url)('../dist/crux.cjs');
const read = file => readFileSync(new URL('../examples/libraries/' + file, import.meta.url), 'utf8');
const libraries = golden.cruxExampleLibraries;
const play = score => {
  const src = '// #import rhythm.crux\n' + score;
  return golden.crux_interp(src, golden.crux_imports(src, libraries)).sections.at(-1).toString();
};

test('the bundle holds rhythm.crux as the file has it', () => {
  assert.equal(libraries.get('rhythm.crux'), read('rhythm.crux').replace(/\r\n/g, '\n'));
});

test('hold and lean scale one act', () => {
  assert.equal(play('[4, 2] . (<x, o, o, x> hold |8)'), '[4, 4, 4, 2 | 8]');
  assert.equal(play('([4] . <x, r>) hold |4'), '[4, r | 4]');
  assert.equal(play('[4, 2] lean |3'), '[4 | 3, 2]');
  // Without the pipe the right side is a pitch.
  assert.equal(play('[4, 2] hold 4'), '[4, 6]');
});

test('fold: the phrase, then the phrase backward and moved', () => {
  assert.equal(play('[4, 2] fold 1'), '[4, 2, 3, 5]');
  assert.equal(play('([4, 2] . <x | 2, x>) fold 0'), '[4 | 2, 2, 2, 4 | 2]');
});

test('retime scales the durations of a bon and keeps its acts', () => {
  assert.equal(play('K = [4, 2] . <x, o, o, x>\nK retime (<x | 3, x | 2>)'), '[4 | 3, 4 | 2, 4 | 3, 2 | 2]');
  assert.equal(play('([4] . <x, o, r>) retime (<x | 2>)'), '[4 | 2, 4 | 2, r | 2]');
  assert.equal(play('[4, 2] retime (<x | 2>)'), '[4 | 2, 2 | 2]');
});

test('the Beethoven rhythms of the plan, from one knock', () => {
  const lib = 'knock = <x, o, o, x>\nopening = knock hold |8\nmoving = knock @ [@2 <x>]\nD_rhythm = (moving hold |4), <x>\n';
  assert.equal(play(lib + '[4, 2] . opening'), '[4, 4, 4, 2 | 8]');
  assert.equal(play(lib + '(knock : 3) . [4, 2, 5, 4, 9, 7]'), '[4, 4, 4, 2, 5, 5, 5, 4, 9, 9, 9, 7]');
  assert.equal(play(lib + '[11, 10, 9, 8] . D_rhythm'), '[11, 11, 10, 9 | 4, 8]');
});

test('a score that defines the same name has the last word', () => {
  assert.equal(play('hold = _ * 2\n[4, 2] hold'), '[6, 4]');
});
