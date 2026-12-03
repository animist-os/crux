// The other storyboards: notes, pip keys and motions found from the trace.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { buildTimeline, evalExpr } from '../lib/keyframes.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const load = name => YAML.parse(fs.readFileSync(path.join(HERE, '../videos', name, 'storyboard.yaml'), 'utf8'));
const verbsOf = (tl, sb, expr) => tl.beats.find(b => sb.beats[b.i].expr === expr).verbs;

test('Invention 1: bars 1 and 2, with the tail in eighths', () => {
  const sb = load('invention-1'), tl = buildTimeline(sb);
  assert.deepEqual(tl.notes.map(n => (n.rest ? 'r' : n.midi)), [
    'r', 60, 62, 64, 65, 62, 64, 60, 67, 72, 71, 72, 74,
    67, 69, 71, 72, 69, 71, 67, 74, 79, 77, 79,
  ]);
  // sixteenths for the head, eighths for the tail after * |2
  assert.deepEqual(tl.notes.slice(1, 13).map(n => n.units), [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, 1, 1, 0.5]);
  assert.equal(tl.notes.reduce((s, n) => s + n.units, 0), 16);
  assert.ok(tl.notes.filter(n => !n.rest).every(n => n.pip));
});

test('Invention 1: two uses of b1 keep their keys when B \\ -1 drops a pip', () => {
  const sb = load('invention-1');
  const keys = e => evalExpr(sb.program, e, 'A').map(p => p.key);
  assert.deepEqual(keys('A, b1 z (b1 * -2)'), ['0', '1', '2', '3', 'L3', 'L3~1', 'L2', 'L2~1']);
  assert.deepEqual(keys('T'), ['0', '1', '2', '3', 'L3~1', 'L2', 'L2~1']);
  const tl = buildTimeline(sb);
  assert.equal(verbsOf(tl, sb, 'T')['T:L3'].kind, 'fade');
});

test('Invention 1: * |2 doubles the widths of the tail', () => {
  const sb = load('invention-1');
  const w = e => evalExpr(sb.program, e, 'A').map(p => p.w);
  assert.deepEqual(w('C'), [1, 1, 1, 1, 0.5]);
  assert.deepEqual(w('C * |2'), [2, 2, 2, 2, 1]);
});

test('Invention 14: three bars, the turn in thirty-seconds, A flats from the key lane', () => {
  const sb = load('invention-14'), tl = buildTimeline(sb);
  assert.equal(tl.notes.reduce((s, n) => s + n.units, 0), 24);
  assert.deepEqual(tl.notes.slice(1, 11).map(n => n.midi), [70, 72, 74, 72, 70, 77, 74, 82, 77, 74]);
  assert.deepEqual(tl.notes.slice(1, 6).map(n => n.units), [0.25, 0.25, 0.25, 0.25, 0.5]);
  assert.deepEqual(tl.notes.filter(n => n.semitones).map(n => n.midi), [68, 68, 68]);
  assert.ok(tl.notes.filter(n => !n.rest).every(n => n.pip));
});

test('Invention 14: || [1/8] shrinks the turn; .j sets two pips to sixteenths', () => {
  const sb = load('invention-14');
  const w = e => evalExpr(sb.program, e, 'h').map(p => p.w);
  assert.deepEqual(w('h'), [1, 1, 1, 1, 2]);
  assert.deepEqual(w('H'), [0.125, 0.125, 0.125, 0.125, 0.25]);
  assert.deepEqual(w('Hi, (tt \\ 1) ^ -1, (H \\ -3) * -6').slice(-2), [0.125, 0.25]);
  assert.deepEqual(w('A').slice(-2), [0.25, 0.25]);
});

test('Lift a rhythm: M takes the durations of T', () => {
  const sb = load('lift-a-rhythm'), tl = buildTimeline(sb);
  assert.deepEqual(tl.notes.map(n => n.midi), [60, 62, 64, 67, 64, 69, 71, 72, 67, 65]);
  assert.deepEqual(tl.notes.slice(0, 5).map(n => n.units), tl.notes.slice(5).map(n => n.units));
  assert.deepEqual(Object.values(verbsOf(tl, sb, 'M')).map(v => v.kind), ['move', 'move', 'move', 'move', 'move']);
});

test('Lift a rhythm: T and M are heard in T\'s rhythm, M is first heard in even eighths', () => {
  const sb = load('lift-a-rhythm'), tl = buildTimeline(sb);
  const gaps = beat => beat.links ? beat.links.map(l => l.t0) : beat.sounds.map(s => s.t0);
  const steps = ts => ts.slice(1).map((x, k) => +(x - ts[k]).toFixed(3));
  const [linkT, sound, linkM] = ['link', 'sound', 'link'].map((d, k) => tl.beats.filter(b => b.do === d)[k === 2 ? 1 : 0]);
  const e = sb.eighth;
  assert.deepEqual(steps(gaps(linkT)), [2 * e, e, e, 2 * e].map(x => +x.toFixed(3)));
  assert.deepEqual(steps(gaps(sound)), [e, e, e, e].map(x => +x.toFixed(3)));
  assert.deepEqual(steps(gaps(linkM)), steps(gaps(linkT)));
});
