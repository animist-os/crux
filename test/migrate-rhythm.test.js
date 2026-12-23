// tools/migrate-rhythm.js: rewrite a program for Crux 16.0 (step 7 of
// docs/plans/rhythmic-mots.md). Every rewrite is kept only when the notes are
// those of the input, so each test also runs both texts.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { migrateRhythm, migrateAndCheck, outputOf, SEEDS } from '../tools/migrate-rhythm.js';

const text = src => migrateRhythm(src).text;
// The rewrite, checked: it has no old form left and plays the same notes.
function moved(src, want) {
  const r = migrateAndCheck(src);
  assert.equal(r.text, want);
  assert.deepEqual(r.flagged, [], src);
  assert.equal(r.changed, false, src);
  for (const seed of SEEDS) assert.equal(outputOf(r.text, seed), outputOf(src, seed), src);
  assert.ok(!/\.j(?![A-Za-z0-9_])|\|\s*-/.test(r.text), r.text);
}

test('.j with a mask: the rhythm as a rhythm mot', () => {
  moved('[0...5] .j [|3, |]', '[0...5] . <x | 3, x>');
  moved('[0, 1, 2, 3] .j [| /2]', '[0, 1, 2, 3] . <x | /2>');
  moved('A = [0, 1]\nA * [0, 2] .j [|2, |]', 'A = [0, 1]\nA * [0, 2] . <x | 2, x>');
});

test('.j with a name: its acts', () => {
  moved('rhythm = [|, |/2, |/2]\n[0, 1, 2, 3] .j rhythm', 'rhythm = [|, |/2, |/2]\n[0, 1, 2, 3] . rhythm.acts');
});

test('.j on a mot that has durations: its pitches, then the rhythm', () => {
  moved('A = [0 | 2, 1, 2]\nA .j [|3, |]', 'A = [0 | 2, 1, 2]\nA.pips . <x | 3, x>');
  moved('[0, 1] .j [|2] .j [|3]', '([0, 1] . <x | 2>).pips . <x | 3>');
});

test('.j on a mot with rests: the rests go into the rhythm and keep their places', () => {
  moved('[0, r, 2] .j [|2, |]', '[0, 2] . <x | 2, r, x | 2>');
  moved('A = [0, 1 | 2, r]\nA .j [|3]', 'A = ([0, 1] . <x, x | 2, r>)\nA.pips . <x | 3, x | 3, r | 3>');
});

test('.j inside an at-index entry', () => {
  moved('[0...5] @ [@-1 .j |4]', '[0...5] @ [@-1 * |4]');
  moved('[0 | 2, 1] @ [@0 .j |4]', '[0 | 2, 1] @ [@0 <x | 4>]');
  // On a rest: its length is set.
  moved('pluck = [0, r] * [| 2]\n(pluck * [0, -1]) @ [@-1 .j | 4]', 'pluck = ([0] . <x, r>) * [| 2]\n(pluck * [0, -1]) @ [@-1 <x | 4>]');
});

test('hold with .j $: the definition and its calls', () => {
  moved('hold = _ @ [@-1 .j $]\nA = [0, 1 | 2] hold |4\nA, [3] hold |2',
    'hold = _ @ [@-1 <x | $>]\nA = [0, 1 | 2] hold 4\nA, [3] hold 2');
  // On notes of length 1 the shorter form does.
  moved('lean = _ @ [@0 .j $]\n[3, 1] lean |2', 'lean = _ @ [@0 * $]\n[3, 1] lean |2');
});

test('negative timescale: rev', () => {
  moved('[0, 1, 2] * [3 | -1]', '([0, 1, 2] rev) * [3]');
  moved('[0, 1 | 2] * [| -1]', '[0, 1 | 2] rev');
  moved('[0, 1, 2] * [2 | -2]', '([0, 1, 2] rev) * [2 | 2]');
  moved('A = [0, 1, 2]\nA * [0, 7 | -1]', 'A = [0, 1, 2]\n(A, (A rev) * [7])');
  moved('[0, 1] * [0, 7 | -1] * [0, 12]', 'fold = _, _ rev * $\n([0, 1] fold 7) * [0, 12]');
  moved('A = [0, 1]\n(A, A * 2) * [5 | -1]', 'A = [0, 1]\n((A, A * 2) rev) * [5]');
});

test('the fold: a call of the user operator fold, defined once at the top', () => {
  // Written out, a chain of folds doubles at each one.
  moved('// a comment\nnug = [0, 3]\nnug * [0, 1 | -1] * [0, -1 | -1]', '// a comment\nfold = _, _ rev * $\nnug = [0, 3]\n((nug fold 1) fold [-1])');
  // One fold of a name is written out.
  moved('A = [0, 1, 2]\nA * [0, 0 | -1]', 'A = [0, 1, 2]\n(A, A rev)');
  // A score with a fold of its own keeps it: the fold is written out.
  moved('fold = _ ^ 2\n[0, 1] * [0, 2] * [0, 1 | -1]', 'fold = _ ^ 2\n([0, 1] * [0, 2], (([0, 1] * [0, 2]) rev) * [1])');
});

test('a rest in a pitch mot: a rhythm', () => {
  moved('[r | 8], [0, 1]', '<r | 8>, [0, 1]');
  moved('[0, 1], [r], [4]', '[0, 1], <r>, [4]');
  moved('[0, r, 2 | 2]', '([0, 2] . <x, r, x | 2>)');
  moved('A = [0, 1, r]\nA * [0, 2]', 'A = ([0, 1] . <x, x, r>)\nA * [0, 2]');
});

test('a rest in a mot with fractions, ranges or odd times: the rhythm as the mot gives it', () => {
  moved('[0, 1, 2, 7/2, 4 | 2, r | 2]', '([0, 1, 2, 7/2, 4] . <x, x, x, x, x | 2, r | 2>)');
  moved('[r, 3...1]', '([3...1] . <r, x, x, x>)');
  moved('[r | 2, -9 | 2, -10...-13, -12 | 4]', '([-9, -10...-13, -12] . <r | 2, x | 2, x, x, x, x, x | 4>)');
  moved('[-1/2 | 2/3, -7 | 4, r, 0]', '([-1/2, -7, 0] . <x | 2/3, x | 4, r, x>)');
});

test('the plain rest r, and a program with nothing old, stay as they are', () => {
  assert.equal(text('T = [0]\nT, r, T, r:4'), 'T = [0]\nT, r, T, r:4');
  assert.equal(text('[4, 2] . <x, o, r | 2>'), '[4, 2] . <x, o, r | 2>');
  assert.deepEqual(migrateRhythm('[0, 1] * 3').edits, []);
});

test('what it cannot move is left and listed', () => {
  // A rest in a mot inside a mot moves with the whole literal.
  const nested = migrateRhythm('[[0, r]/, 1]');
  assert.equal(nested.text, '[(([0] . <x, r>)/), 1]');
  assert.equal(nested.flagged.length, 0);
  // Items that are not plain pitches: the runs of notes between the rests.
  assert.equal(migrateRhythm('A = [5]\n[0, A, r, 2...4]').text, 'A = [5]\n([0, A, 2...4] . <x, x, r, x, x, x>)');
  const formula = migrateRhythm('P = [1]\nH = [2 | 3]\n[r | (P.duration + H.duration)]');
  assert.equal(formula.flagged.length, 0);
  assert.equal(formula.text.split('\n')[2], '(<r> * |(P.duration + H.duration))');
  const mixed = migrateRhythm('P = [1]\n[0, r | (P.duration + 1)]');
  assert.equal(mixed.flagged.length, 1);
  assert.equal(mixed.flagged[0].line, 2);
  const named = migrateRhythm('fb = [0, |-1]\n[0, 1] * fb');
  assert.match(named.flagged[0].reason, /negative timescale that the tool does not reach/);
});

test('a program that does not run is left alone', () => {
  const r = migrateRhythm('[0, 1] .j nothing');
  assert.equal(r.text, '[0, 1] .j nothing');
  assert.match(r.flagged[0].reason, /does not run/);
  // A text that does not parse.
  assert.equal(migrateRhythm('[0, 1 .j [|2]').failed, true);
});

test('notes about names', () => {
  assert.match(migrateRhythm('rev = _ * 2\n[0] rev').notes[0], /defines "rev"/);
  assert.match(migrateRhythm('pips = [1, 2]\nA = [0]\nA.pips').notes[0], /defines "pips" and writes X\.pips/);
  assert.deepEqual(migrateRhythm('A = [0]\nA.pips').notes, []);
});

test('a program with choices is checked under every seed', () => {
  moved('[{0, 1}, 2, {3, 4}] .j [|2, |]', '[{0, 1}, 2, {3, 4}] . <x | 2, x>');
});
