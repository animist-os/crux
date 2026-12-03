// Assembly mode: splitting voice lines into figures, finding copies, the score.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { buildAssembly, expandItem, splitTop } from '../lib/assembly.js';
import { toMeiStaves } from '../lib/score.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(HERE, '../videos/bwv578-16');
const sb = YAML.parse(fs.readFileSync(path.join(dir, 'storyboard.yaml'), 'utf8'));
const tl = buildAssembly(sb, dir);

test('splitTop and expandItem open names and whole-number transpositions', () => {
  assert.deepEqual(splitTop('a, (b, c) * 2, [1, 2]'), ['a', '(b, c) * 2', '[1, 2]']);
  const defs = { subject: 'ar, br', cs: 'tail, turn' };
  const open = new Set(['subject', 'cs']);
  assert.deepEqual(expandItem('(subject, link) * -3', defs, open), ['ar * -3', 'br * -3', 'link * -3']);
  assert.deepEqual(expandItem('cs * 4', defs, open), ['tail * 4', 'turn * 4']);
  assert.deepEqual(expandItem('nugf * 2 * |/2', defs, open), ['nugf * 2 * |/2']);
});

test('sixteen bars in three voices', () => {
  assert.deepEqual(tl.voices.map(v => v.name), ['Soprano', 'Alto', 'Tenor']);
  for (const v of tl.voices) assert.equal(v.notes.reduce((s, n) => s + n.units, 0), 128);
  assert.deepEqual(tl.voices[0].notes.slice(0, 4).map(n => n.midi), [67, 74, 70, 69]);
  // the alto answer is in D minor: E natural and C sharp from the key lane
  const alto = tl.voices[1].notes.filter(n => !n.rest).slice(0, 12).map(n => n.midi);
  assert.deepEqual(alto, [62, 69, 65, 64, 62, 65, 64, 62, 61, 64, 57, 62]);
});

test('the alto and tenor subject entries are found as copies', () => {
  const fig = (voice, label) => tl.figures.find(f => tl.voices[f.voice].name === voice && f.label === label);
  const a = fig('Alto', 'ar * -3'), t = fig('Tenor', 'ar * -7');
  assert.equal(tl.figures[a.copyOf].label, 'ar');
  assert.equal(a.dy, -3);
  assert.equal(tl.figures[t.copyOf].label, 'ar * -3');
  assert.equal(t.dy, -4);
  assert.equal(tl.figures[fig('Alto', 'crest').copyOf].label, 'crest * 4');
  assert.equal(fig('Soprano', 'tail * 4').copyOf, undefined);
});

test('MEI: three staves, sixteen bars, ties across bar lines', () => {
  const mei = toMeiStaves(tl.voices, tl.program, { bars: 16 });
  assert.equal((mei.match(/<measure /g) || []).length, 16);
  assert.equal((mei.match(/<staffDef /g) || []).length, 3);
  assert.match(mei, /clef.shape="F"/);
  assert.match(mei, /<mRest\/>/);
});

test('MEI: a note across a bar line is split and tied, a long rest is split by bar', () => {
  const program = '// #pitchRegime Minor\n// #tonic 67';
  const voices = [{ clef: 'G', notes: [
    { i: 0, rest: true, onset: 0, units: 10 },
    { i: 1, onset: 10, units: 8, step: 0, semitones: 0, midi: 67 },
  ] }];
  const mei = toMeiStaves(voices, program, { bars: 3 });
  assert.match(mei, /xml:id="v0n1" pname="g" oct="4" dur="2" dots="1" tie="i"/);
  assert.match(mei, /xml:id="v0n1p1" pname="g" oct="4" dur="4" tie="t"/);
  assert.match(mei, /<measure n="1"><staff n="1"><layer n="1"><mRest\/>/);
});
