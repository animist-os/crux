// Process mode: pattern positions from the trace, phase and rotation.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { buildProcess, stepToMidi, modeOf } from '../lib/process.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const load = name => YAML.parse(fs.readFileSync(path.join(HERE, '../videos', name, 'storyboard.yaml'), 'utf8'));

test('Lydian steps from D', () => {
  const mode = modeOf('// #pitchRegime Lydian');
  assert.deepEqual([1, 2, 5, 6, 7].map(s => stepToMidi(s, 62, mode)), [64, 66, 71, 73, 74]);
});

test('Piano Phase: the pattern, both voices, and p_faster gaining one note per round', () => {
  const tl = buildProcess(load('piano-phase'));
  assert.equal(tl.cycle, 12);
  assert.deepEqual(tl.pattern.map(p => p.midi), [64, 66, 71, 73, 74, 66, 64, 73, 71, 66, 74, 73]);
  // 16n: a note is half an eighth
  assert.equal(tl.voices[0].length, 606);
  assert.ok(Math.abs(tl.voices[1].length - 606) < 1e-6);
  const v2 = tl.voices[1].pips.filter(p => !p.rest);
  assert.equal(v2[0].as, 'p');
  const firstPb = v2.find(p => p.as === 'p_faster');
  assert.ok(Math.abs(firstPb.t - 36) < 1e-9);
  assert.ok(Math.abs(firstPb.w - 47 / 96) < 1e-9);
  // after one round of p and p_faster, piano 2 starts its pattern one sixteenth early against piano 1
  const starts = v2.filter(p => p.pos === 0).map(p => +p.t.toFixed(4));
  assert.deepEqual(starts.slice(4, 9), [36, 41.875, 47.75, 53.625, 59.5]);
  const pans = new Set(tl.events.map(e => e.pan));
  assert.deepEqual([...pans].sort(), [-0.3, 0.3]);
  assert.equal(tl.notesCount, 2412);
  // both parts at the same pitch
  assert.deepEqual(v2.slice(0, 12).map(p => p.midi), tl.pattern.map(p => p.midi));
});

test('Clapping Music: thirteen rotations, read from the trace', () => {
  const tl = buildProcess(load('clapping-music'));
  assert.equal(tl.cycle, 12);
  assert.deepEqual(tl.pattern.map(p => (p.rest ? 'r' : 'x')).join(''), 'xxxrxxrxrxxr');
  const v2 = tl.voices[1].pips;
  // section k starts k places into the pattern
  for (let k = 0; k <= 12; k++) assert.equal(v2[48 * k].pos, k % 12, `section ${k}`);
  assert.equal(tl.notesCount, 832);
  assert.equal(tl.voices[1].length, 624);
  // the two clappers are panned apart
  const pans = new Set(tl.events.map(e => e.pan));
  assert.deepEqual([...pans].sort(), [-0.7, 0.7]);
});
