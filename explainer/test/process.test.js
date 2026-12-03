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

test('Piano Phase: the pattern, both voices, and pb gaining one note per round', () => {
  const tl = buildProcess(load('piano-phase'));
  assert.equal(tl.cycle, 12);
  assert.deepEqual(tl.pattern.map(p => p.midi), [64, 66, 71, 73, 74, 66, 64, 73, 71, 66, 74, 73]);
  assert.equal(tl.voices[0].length, 1212);
  assert.ok(Math.abs(tl.voices[1].length - 1212) < 1e-6);
  const v2 = tl.voices[1].pips.filter(p => !p.rest);
  assert.equal(v2[0].as, 'p');
  const firstPb = v2.find(p => p.as === 'pb');
  assert.ok(Math.abs(firstPb.t - 72) < 1e-9);
  assert.ok(Math.abs(firstPb.w - 47 / 48) < 1e-9);
  // after one round of p and pb, piano 2 starts its pattern one eighth early against piano 1
  const starts = v2.filter(p => p.pos === 0).map(p => +p.t.toFixed(3));
  assert.deepEqual(starts.slice(4, 9), [72, 83.75, 95.5, 107.25, 119]);
  assert.equal(tl.notesCount, 2412);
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
