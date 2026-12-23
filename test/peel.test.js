import test from 'node:test';
import assert from 'node:assert/strict';
import { meetings, peel, relate, slowVoices } from '../tools/peel.mjs';

// A made-up line: a slow voice 5 4 3 every 5 quarters, and a turn between its notes, last upside down.
const line = [5, 7, 6, 7, 8, 4, 7, 6, 7, 8, 3, 4, 5, 4, 3].map((s, i) => [i, s]);

test('peel: finds a slow voice and the figure between its notes', () => {
  const notes = line.map(([t, s]) => [t * 0.4, s]); // one slot every 2 quarters
  const p = peel(notes);
  assert.deepEqual([p.period, p.steps], [2, [5, 4, 3]]);
  assert.deepEqual(p.links.map(l => l.how), ['same', 'invert']);
  assert.equal(p.together, false);
});

test('peel: an empty slot, a turn back or a plain scale is not a slow voice', () => {
  assert.equal(slowVoices([[0, 0], [1, 5], [2, 1], [3, 5], [4.5, 2], [6, 3]]).length, 0);
  assert.equal(slowVoices([[0, 0], [1, 5], [2, 1], [3, 5], [4, 0]]).length, 0);
  assert.equal(slowVoices([[0, 0], [1, 1], [2, 2], [3, 3]]).length, 0);
});

test('peel: one note may change in a cell of four or more', () => {
  assert.deepEqual([relate([7, 6, 7, 4], [7, 6, 7, 8]).how, relate([7, 6, 7, 4], [7, 6, 7, 8]).edits], ['same', 1]);
  assert.equal(relate([0, 1, 5], [0, 1, 6]), null);
});

test('peel: loosened, the slow voice may turn back, miss a slot, and stop early', () => {
  const beat = (steps, tail = []) => [...steps.flatMap((s, i) => [[i * 2, s], [i * 2 + 0.5, 20 + (i % 2) * 5], [i * 2 + 1, 30]]), ...tail];
  const turn = beat([0, 1, 1, 0]), gap = beat([0, 1, 9, 2, 3]), early = beat([0, 1, 2, 3, 12, -5]);
  assert.ok(!slowVoices(turn).some(v => v.steps.join() === '0,1,1,0'));
  assert.ok(slowVoices(turn, { turns: 1 }).some(v => v.steps.join() === '0,1,1,0' && v.turned === 2));
  assert.ok(slowVoices(gap, { skips: 1 }).some(v => v.steps.join() === '0,1,2,3' && v.skipped === 1));
  assert.ok(!slowVoices(early).some(v => v.steps.join() === '0,1,2,3'));
  assert.ok(slowVoices(early, { ends: 1 }).some(v => v.steps.join() === '0,1,2,3'));
});

test('peel: an elision is one note that ends a slow voice and a run against it', () => {
  // BWV 892, the subject: 0 1 2 climbs in half-bar units, 7 6 5 4 3 2 falls to the same 2.
  const notes = [[0, 0], [2, 2], [4, 5], [6, 3], [8, 1], [10, 6], [12, 7], [13, 6], [13.5, 5], [14, 4], [15, 3], [16, 2]];
  const [m, ...more] = meetings(notes);
  assert.equal(more.length, 0);
  assert.deepEqual([m.at, m.slow.map(i => notes[i][1]), m.run.map(i => notes[i][1])], [11, [0, 1, 2], [7, 6, 5, 4, 3, 2]]);
});
