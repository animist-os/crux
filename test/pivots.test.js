import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { pivots, pivotText } from '../tools/pivots.mjs';
import { snap } from '../tools/sparks.mjs';

const plays = s => golden.crux_interp(s).sections[0].values.map(p => snap(p.step));
const A = 'A = [0, 4, 2, 1]\n';
for (const [name, src, kind, size] of [
  ['mirror', 'A <> A rev', 'mirror', 'same'], ['flip', 'A <> (A ^ -1 * 1)', 'flip', 'same'],
  ['squash', 'A <> [1, 3, 2, 1]', 'again', 'shrink'], ['squashed flip', 'A <> [1, -1, 0, 1]', 'flip', 'shrink'],
  ['again', 'A <> (A * 1)', 'again', 'same'], ['grow', 'A <> ((A ^ 2) * 1)', 'again', 'grow'],
]) test(`pivots: finds ${name}, and its text plays the line`, () => {
  const line = plays(A + src), p = pivots(line).find(x => x.at === 3 && x.kind === kind && x.size === size);
  assert.ok(p && p.len === 4, line.join(' '));
  assert.deepEqual(plays(pivotText(line, p)).slice(0, 7), line);
});
test('pivots: a second phrase at half speed is slower x2', () => {
  assert.equal(pivots([0, 4, 2, 1, -3, -1, 0], [0, 1, 2, 3, 5, 7, 9]).find(p => p.kind === 'flip').speed, 2);
});
