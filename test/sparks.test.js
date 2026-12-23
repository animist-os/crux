import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { bestChain, chainText, formsOf, scramble, snap } from '../tools/sparks.mjs';

const plays = text => golden.crux_interp(text).sections[0].values.map(p => snap(p.step));

test('sparks: the subject of BWV 578 is a motif, its squash and its retrograde', () => {
  const steps = [0, 4, 2, 1, 0, 2, 1, 0, -1, 1, -3];
  const c = bestChain(steps);
  assert.deepEqual(c.motif, [0, 4, 2, 1]);
  assert.deepEqual([c.from, c.to], [0, 11]);
  assert.deepEqual(c.links.map(h => h.ideas), [['squash'], ['reverse']]);
  assert.deepEqual(plays(chainText(steps, c)), steps);
});

test('sparks: each form in the table plays what the table says', () => {
  for (const motif of [[0, 4, 2, 1], [0, -2, 3], [0, 1, -3, 2, 5]]) for (const [key, f] of formsOf(motif)) {
    const steps = plays(`n = [${motif.join(', ')}]\n${f.text}`);
    assert.equal(steps.map(x => x - steps[0]).join(), key, f.text);
    assert.equal(steps[0], f.first, f.text);
  }
});

test('sparks: the plainest explanation wins, and a new size keeps the contour', () => {
  assert.deepEqual(formsOf([0, 1, 2]).get('0,1,2').ideas, []);
  assert.ok(![...formsOf([0, 1, 0, -1]).values()].some(f => f.ideas.includes('squash')));
});

test('sparks: a scramble keeps the intervals', () => {
  const s = [0, 4, 2, 1, 5], t = scramble(s, () => 0.3), iv = x => x.slice(1).map((v, i) => v - x[i]).sort().join();
  assert.equal(iv(t), iv(s));
});

test('sparks: with --gap, connecting notes stand between the forms and stay literal', () => {
  const steps = [0, 4, 2, 1, 7, 9, 0, 2, 1, 0];
  const none = bestChain(steps, { minL: 4, plain: true }), some = bestChain(steps, { minL: 4, plain: true, gap: 2 });
  assert.ok(!none || !none.ideas.includes('squash'));
  assert.deepEqual([some.motif, some.ideas, some.loose], [[0, 4, 2, 1], ['squash'], 2]);
  assert.match(chainText(steps, some), /\[7, 9\]/);
  assert.deepEqual(plays(chainText(steps, some)), steps);
});
