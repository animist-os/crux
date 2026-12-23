// Key contexts: X k K. The interpreter carries a key on each pip of X; tools/key-lane.js
// turns keys into inflections. Home scale C major unless a test says otherwise.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../src/index.js';
import '../src/fold/trace.js';
import { applyKeyLane } from '../tools/key-lane.js';
import { programBits } from '../src/refactor/cost.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const josquin = path.join(here, '..', 'examples', 'survey', 'josquin');

const interp = code => globalThis.golden.crux_interp(code).sections;
// Keys as text: the area's name and the frame shift, or '-' for no key.
const keys = code => interp(code).map(s => s.values.map(p => (p.key ? `${p.key.area.name}${p.key.base ? '@' + p.key.base : ''}` : '-')));
const steps = code => interp(code).map(s => s.values.map(p => (p.tag === 'r' ? 'r' : p.step)));
// Pitches in semitones above the tonic, rests left out.
const pitches = code => applyKeyLane(code).map(v => v.filter(p => p.tag !== 'r').map(p => p.pitch));

test('k: a mot-form context keys every note of its figure', () => {
  assert.deepEqual(keys('[0, 1, 2] k [0]'), [['0', '0', '0']]);
  assert.deepEqual(steps('[0, 1, 2] k [0]'), [[0, 1, 2]]);
});

test('k: rests stay unkeyed, and a rest in the key leaves that stretch to the enclosing context', () => {
  assert.deepEqual(keys('([0, 2] . <x, r, x>) k [V]'), [['V', '-', 'V']]);
  assert.deepEqual(keys('[0, 1, 2, 3] k ([0, 4] . <x | 2, r, x>)'), [['0', '0', '-', '4']]);
  assert.deepEqual(keys('[0, 1, 2, 3] k [I | 2, r | 1, vi~]'), [['I', 'I', '-', 'vi~']]);
});

test('k: key paths are in the figure\'s own time', () => {
  assert.deepEqual(keys('[0 | 2, 1 | 1/2, 2 | 1/2, 3] k [I | 2, V]'), [['I', 'V', 'V', 'V']]);
  assert.deepEqual(keys('[0, 1, 2, 3] k [I | /2, ii | 3/2, V]'), [['I', 'ii', 'V', 'V']]);
  // The last key holds to the end.
  assert.deepEqual(keys('[0, 1, 2, 3] k [V]'), [['V', 'V', 'V', 'V']]);
});

test('k: the innermost context wins', () => {
  assert.deepEqual(keys('([0, 1] k [ii]), [2] k [V]'), [['ii', 'ii', 'V']]);
  assert.deepEqual(keys('(([0, 1] k [ii]), [2]) k [V]'), [['ii', 'ii', 'V']]);
  assert.deepEqual(keys('([0, 1] k [r, ii]) k [V]'), [['V', 'ii']]);
});

test('k: the context travels with its figure through transposition, repeats and definitions', () => {
  assert.deepEqual(keys('([0, 1] k [0]) * [0, 3]'), [['0', '0', '0@3', '0@3']]);
  assert.deepEqual(steps('([0, 1] k [0]) * [0, 3]'), [[0, 1, 3, 4]]);
  assert.deepEqual(keys('([0, 1] k [0]) : 2'), [['0', '0', '0', '0']]);
  assert.deepEqual(keys('M = [1, 0] k [0]\nN = (M * [-1]), [5]\nN * [2]'), [['0@1', '0@1', '-']]);
  assert.deepEqual(keys('M = [1, 0] k [0]\n[M, 4]'), [['0', '0', '-']]);
  // A context on the transposition path (the right side of *) stays where it is.
  assert.deepEqual(keys('[0, 1] * ([0, 3] k [V])'), [['V', 'V', 'V', 'V']]);
  // Augmentation and other operators keep the key.
  assert.deepEqual(keys('([0, 1] k [I, V]) || [2]'), [['I', 'V']]);
  assert.deepEqual(keys('([0, 3] k [V]) ^ [-1]'), [['V', 'V']]);
});

test('k: a tie does not merge two notes under different keys', () => {
  assert.deepEqual(steps('(([3] k [V]), [3]) t'), [[3, 3]]);
  assert.deepEqual(steps('(([3] k [V]), ([3] k [V])) t').length, 1);
});

test('k: c is the chromatic context, and V, ii and the rest are numerals, not names', () => {
  assert.deepEqual(keys('[0, 1] k c'), [['c', 'c']]);
  assert.deepEqual(keys('V = [0]\n[0] k [V]'), [['V']]);
  // A name stays a name outside a key path and as the whole key.
  assert.deepEqual(keys('K = [4]\n[0] k K'), [['4']]);
  assert.deepEqual(steps('k = [1]\nkey = [2]\n[0] * k, key'), [[1, 2]]);
});

test('k: bad keys are errors', () => {
  assert.throws(() => interp('[0] k [IV+]'), /lower case only/);
  assert.throws(() => interp('[0] k [1/2]'), /integer degrees/);
  assert.throws(() => interp('[0] k []'), /empty/);
});

test('key contexts give inflections: numerals, the mode rule and tonal transposition', () => {
  // G major on the figure's 0: F-sharp.
  assert.deepEqual(pitches('[0, 3, 6] k [V]'), [[0, 6, 11]]);
  // A mot-form degree takes the lane's mode rule where it lands: on D, D harmonic minor.
  assert.deepEqual(pitches('([3, 5, 6, 7] k [0]) * [1]'), [[7, 10, 13, 14]]);
  // A written mode stays fixed: I on D is D major, so F-sharp.
  assert.deepEqual(pitches('([2] k [I]) * [1]'), [[6]]);
  assert.deepEqual(pitches('([2] k [0]) * [1]'), [[5]]);
  // ~ keys follow the voice's line: A minor rising and falling.
  assert.deepEqual(pitches('[2, 3, 4, 5, 4, 3, 2] k [vi~]'), [[4, 6, 8, 9, 7, 5, 4]]);
  // Local time: a path follows its figure when the figure is stretched.
  assert.deepEqual(pitches('[0, 3, 3, 0] k [I | 2, V]'), [[0, 5, 6, 0]]);
  assert.deepEqual(pitches('([0, 3, 3, 0] k [I | 2, V]) || [3]'), [[0, 5, 6, 0]]);
  // The innermost context wins.
  assert.deepEqual(pitches('([3] k [IV]) k [V]'), [[5]]);
  assert.deepEqual(pitches('([3] k [V]) k [IV]'), [[6]]);
});

test('key contexts: k c reads steps as half steps above the scale note on its anchor', () => {
  const out = applyKeyLane('[0, 1, 2, 3] k c')[0];
  assert.deepEqual(out.map(p => p.pitch), [0, 1, 2, 3]);
  assert.deepEqual(out.map(p => p.step), [0, 0.5, 1, 1.5]);
  // Transposed by a scale step, the anchor moves to D and the run stays chromatic.
  assert.deepEqual(pitches('([0, 1, 2, 3] k c) * [1]'), [[2, 3, 4, 5]]);
  assert.deepEqual(pitches('([0, 1, 2, 3] k c) * [2]'), [[4, 5, 6, 7]]);
});

test('key contexts and the lane: the lane is the outermost context', () => {
  const lane = '// #keyLane 1 V\n';
  // Unkeyed notes take the lane, keyed notes their context.
  assert.deepEqual(pitches(lane + '[3, ([3] k [0]), 3]'), [[6, 5, 6]]);
  // A program with contexts needs no lane.
  assert.deepEqual(pitches('[3, ([3] k [V])]'), [[5, 6]]);
  assert.throws(() => applyKeyLane('[3]'), /No "\/\/ #keyLane" directive or key context/);
});

test('key contexts: a cross-relation, two voices on one degree at once', () => {
  // Under the lane's G major, a voice with a context on C keeps F natural while the other
  // voice has F-sharp at the same moment. The lane alone cannot write this.
  const code = '// #keyLane 1 V\n[3 | 2, 4] k [0]\n!\n[0, 3, 4]';
  assert.deepEqual(pitches(code), [[5, 7], [0, 6, 7]]);
});

test('key contexts: a note mark binds only to notes outside contexts', () => {
  // Without the context the mark would land on voice 1, the first F at or after bar 1.
  const code = '// #keyLane 1 I, 1 #4\n[3] k [0]\n!\n[3] . <r, x>';
  assert.deepEqual(pitches(code), [[5], [6]]);
  assert.deepEqual(pitches('// #keyLane 1 I, 1 #4\n[3]\n!\n[3] . <r, x>'), [[6], [5]]);
});

test('key contexts: Josquin, En l\'ombre, the Altus cross-relation', () => {
  const read = name => fs.readFileSync(path.join(josquin, `en-lombre.${name}.crux`), 'utf8');
  const home = [0, 2, 4, 5, 7, 9, 11];
  const scale = s => 12 * Math.floor(s / 7) + home[((s % 7) + 7) % 7];
  const halfPitch = s => scale(Math.floor(s)) + Math.round((s - Math.floor(s)) * 2);
  const truth = interp(read('halfstep')).map(s => s.values.filter(p => p.tag !== 'r').map(p => halfPitch(p.step)));
  const wrong = name => {
    const got = applyKeyLane(read(name)).map(v => v.filter(p => p.tag !== 'r').map(p => p.pitch));
    let n = 0;
    truth.forEach((v, i) => v.forEach((pitch, j) => { if (got[i][j] !== pitch) n++; }));
    return n;
  };
  // The lane gives the Altus the Superius' F-sharp in bar 16. The context on the cadence
  // figure gets every note, with one lane key instead of five keys and two marks.
  assert.equal(wrong('keylane'), 1);
  assert.equal(wrong('keycontext'), 0);
  const altus = applyKeyLane(read('keycontext'))[1].filter(p => p.tag !== 'r');
  assert.equal(altus[50].pitch, 5);
  assert.equal(altus[50].key, 'IV');
});

test('key contexts: trace keeps origins through k', () => {
  const code = 'M = [1, 0] k [0]\n(M * [2]), [4]';
  const tr = globalThis.golden.crux_trace(code);
  assert.deepEqual(tr.sections[0].values.map(p => p.step), [3, 2, 4]);
  const names = p => globalThis.golden.crux_trace_frames(p).filter(f => f.kind === 'ref').map(f => f.name);
  assert.deepEqual(names(tr.sections[0].values[0]), ['M']);
  assert.ok(tr.sections[0].values[0].key);
});

test('key contexts: cost', () => {
  // k is an operator letter (4 bits). k [0] costs 7 bits: the letter, the brackets and a 0.
  const base = programBits('M = [1, 0]\nM').bits;
  assert.equal(programBits('M = [1, 0] k [0]\nM').bits - base, 7);
  // A numeral in a key path is 5 bits, like a key in the lane.
  assert.equal(programBits('[0] k [V]').breakdown.keys, 5);
  assert.equal(programBits('[0] k [I | 2, bVI, ii~, r]').breakdown.keys, 15);
  assert.equal(programBits('[0] k c').breakdown.operators, 8);
});

test('applyKeyLane: fractional steps are rounded as Golden rounds them (nearest, .5 down)', () => {
  const code = '// #keyLane 1 I\n[0,4,2,1] ^ (0.49), [0.5, 1.5, -0.5, 2.51]';
  assert.deepEqual(applyKeyLane(code)[0].map(p => p.step), [0, 2, 1, 0, 0, 1, -1, 3]);
});
