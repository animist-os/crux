// Tests for the storyboard -> timeline step and the notation. No browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { buildTimeline, evalExpr } from '../lib/keyframes.js';
import { toMei, keySignature } from '../lib/score.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const sb = YAML.parse(fs.readFileSync(path.join(HERE, '../videos/nug-578/storyboard.yaml'), 'utf8'));
const tl = buildTimeline(sb);
const beat = expr => tl.beats.find(b => sb.beats[b.i].expr === expr);

test('beat expressions give the expected steps', () => {
  const steps = e => evalExpr(sb.program, e, 'nug').map(p => p.step);
  assert.deepEqual(steps('nug ^ (0.49)'), [0, 1.96, 0.98, 0.49]);
  assert.deepEqual(steps('(nug \\1) * -3 | -1'), [-1, 1, -3]);
  assert.deepEqual(steps('(nug * |-1) ~ -1'), [0, 1, 2, 4]);
  assert.deepEqual(steps('nugb ., [-3]'), [0, -3, 1, -3, 2, -3, 1, -3]);
});

test('pip identity follows the root pip through the operators', () => {
  const turned = evalExpr(sb.program, '(nug \\1) * -3 | -1', 'nug');
  assert.deepEqual(turned.map(p => p.key), ['2', '1', '0']);
  assert.ok(turned.every(p => p.reversed));
});

test('pip identity: literal pips count in order, split parts keep the key of the pip they replaced', () => {
  const keys = e => evalExpr(sb.program, e, 'nug').map(p => p.key);
  assert.deepEqual(keys('nugb ., [-3]'), ['0', 'L-3', '3', 'L-3.1', '2', 'L-3.2', '1', 'L-3.3']);
  assert.deepEqual(keys('b @[@5 * [4,3]/]'), ['0', 'L-3', '3', 'L-3.1', '2', 'L-3.2/0', 'L-3.2/1', '1', 'L-3.3']);
  assert.deepEqual(keys('nugc'), ['0', 'L-3/0', 'L-3/1', '3', 'L-3.1/0', 'L-3.1/1', '2', 'L-3.2/0', 'L-3.2/1', '1/0', '1/1']);
});

test('score notes: pitches of bars 1 to 4, rounded steps, and the pip each came from', () => {
  assert.deepEqual(tl.notes.map(n => n.midi), [
    67, 74, 70, 69, 67, 70, 69, 67, 66, 69, 62,
    67, 62, 69, 62, 70, 69, 67, 69, 62,
    67, 62, 67, 69, 62, 69, 70, 69, 67, 69, 62, 74, 72,
  ]);
  assert.equal(tl.notes.reduce((s, n) => s + n.units, 0), 32);
  assert.deepEqual(tl.notes.slice(4, 8).map(n => n.pip), ['nug_squashed:0', 'nug_squashed:1', 'nug_squashed:2', 'nug_squashed:3']);
  assert.equal(tl.notes[17].pip, 'br:L-3.2/1');
  assert.equal(tl.notes[29].pip, 'nugc:1/0');
  assert.deepEqual(tl.notes.slice(31).map(n => n.pip), [null, null]); // d, not built in this video
  assert.deepEqual(tl.notes.filter(n => n.semitones).map(n => n.i), [8]);
});

test('motions: squash, drop, flip, rotate, interleave and split are found from the trace', () => {
  assert.deepEqual(beat('nug ^ (0.49)').ops, ['^']);
  assert.equal(beat('nug \\1').verbs['nug_turned:3'].kind, 'fade');
  const flip = beat('(nug \\1) * -3 | -1');
  assert.ok(Object.values(flip.verbs).every(v => v.kind === 'flip'));
  assert.equal(flip.flipCenter, tl.copies.nug_turned.offset + 1.5);
  const rot = beat('(nug * |-1) ~ -1');
  assert.deepEqual(Object.keys(rot.verbs).filter(k => rot.verbs[k].arc), ['br:0']);
  const inter = beat('nugb ., [-3]');
  assert.deepEqual(Object.keys(inter.verbs).filter(k => inter.verbs[k].kind === 'appear'), ['br:L-3', 'br:L-3.1', 'br:L-3.2', 'br:L-3.3']);
  const split = beat('b @[@5 * [4,3]/]');
  assert.deepEqual(split.verbs['br:L-3.2/1'], { kind: 'split', src: 'br:L-3.2', part: 1, parts: 2, emphasis: true });
  assert.equal(split.verbs['br:L-3.2'].kind, 'hide');
});

test('every pip of a slot ends linked to its note', () => {
  const last = tl.snapshots.at(-1);
  for (const n of tl.notes) if (n.pip) assert.equal(last.lines[n.pip], 1, n.pip);
});

test('MEI: G minor signature, F sharp spelled as a sharp, sixteenths beamed by beat', () => {
  assert.equal(keySignature(67, true).fifths, -2);
  const mei = toMei(tl.notes, sb.program);
  assert.match(mei, /key.sig="2f"/);
  assert.match(mei, /xml:id="n8" pname="f" oct="4" dur="8" accid="s"/);
  assert.match(mei, /xml:id="n16" pname="a" oct="4" dur="16"/);
  assert.equal((mei.match(/<measure /g) || []).length, 4);
  const bar4 = mei.split('<measure n="4">')[1];
  assert.equal((bar4.match(/<beam>/g) || []).length, 4);
});
