// Random choices under a run seed (golden.CRUX_SEED): mots share one
// generator, and the `$H` marker (long form `$heisenberg`) means "never
// pinned": chosen again at each evaluation and for each golden.CRUX_LOOP.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import { foldModel } from '../src/fold/model.js';

const golden = globalThis.golden;
const steps = (r) => r.sections[r.sections.length - 1].values.map(p => p.step);
function run(code, seed, loop) {
  const oldSeed = golden.CRUX_SEED, oldLoop = golden.CRUX_LOOP;
  golden.CRUX_SEED = seed;
  golden.CRUX_LOOP = loop;
  try { return golden.crux_interp(code); } finally { golden.CRUX_SEED = oldSeed; golden.CRUX_LOOP = oldLoop; }
}
const SEEDS = ['a1', 'b2', 'c3', 'd4', 'e5', 'f6', '0a', '1b'];
const eight = (x) => Array(8).fill(x).join(', ');

test('separate mots under a run seed do not all pick alike', () => {
  const mixed = SEEDS.filter(seed => new Set(steps(run(eight('[{0, 1}]'), seed))).size === 2);
  assert.ok(mixed.length >= SEEDS.length - 1, `mixed for ${mixed.length} of ${SEEDS.length} seeds`);
});

test('a run seed gives the same result each time', () => {
  const code = 'A = [{0 -> 9}]\n' + eight('[{0, 1}]') + ', A:4, [{0 -> 9}$H]:4';
  for (const seed of SEEDS) assert.deepEqual(steps(run(code, seed)), steps(run(code, seed)));
});

test('a plain seed still pins a choice at every reference', () => {
  for (const seed of SEEDS) assert.equal(new Set(steps(run('A = {0 -> 9}$beef\nA:8', seed))).size, 1);
  assert.deepEqual(steps(run('A = {0 -> 9}$beef\nA:8', 'a1')), steps(run('A = {0 -> 9}$beef\nA:8', 'b2')));
});

test('$H and $heisenberg are chosen again at each reference', () => {
  for (const mark of ['$H', '$heisenberg']) {
    const mixed = SEEDS.filter(seed => new Set(steps(run(`A = {0 -> 9}${mark}\nA:8`, seed))).size > 1);
    assert.equal(mixed.length, SEEDS.length, mark);
  }
  // with no run seed too
  assert.ok(new Set(steps(run('A = {0 -> 99}$H\nA:8', undefined))).size > 1);
});

test('$H works in each kind of curly', () => {
  const kinds = ['[{0, 1, 2, 3}$H]', '[{0 -> 9}$H]', '[{0 | 2, 1 | 2, 2, 3}$H]', '[0 | {1, 2, 3, 4}$H]', 'P = [0]\nQ = [1]\nR = [2]\n[{P, Q, R}$H]'];
  for (const k of kinds) {
    const lines = k.split('\n');
    const expr = lines.pop();
    const code = [...lines, 'A = ' + expr, 'A:12'].join('\n');
    const seen = new Set(SEEDS.map(seed => JSON.stringify(run(code, seed).sections[0].values.map(p => [p.step, p.timeScale]))));
    assert.ok(seen.size > 1, k);
    assert.equal(run(code, 'a1').heisenberg, true, k);
  }
});

test('golden.CRUX_LOOP changes $H choices only', () => {
  const code = '[{0 -> 99}, {0 -> 99}$H, {0 -> 99}, {0 -> 99}$H, {0 -> 99}$beef], [{0 -> 99}, {0 -> 99}$H]';
  const plain = [0, 2, 4, 5], marked = [1, 3, 6];
  const base = steps(run(code, 'a1', 0));
  assert.deepEqual(steps(run(code, 'a1', undefined)), base, 'no loop count is loop 0');
  const seen = new Set();
  for (let loop = 1; loop <= 8; loop++) {
    const s = steps(run(code, 'a1', loop));
    assert.deepEqual(plain.map(i => s[i]), plain.map(i => base[i]), 'loop ' + loop);
    assert.deepEqual(s, steps(run(code, 'a1', loop)), 'repeatable, loop ' + loop);
    seen.add(marked.map(i => s[i]).join(' '));
  }
  assert.ok(seen.size >= 6, `${seen.size} different sets of $H choices in 8 loops`);
});

test('crux_interp reports heisenberg', () => {
  assert.equal(run('[{0, 1}$H]', 'a1').heisenberg, true);
  assert.equal(run('[{0, 1}]', 'a1').heisenberg, false);
  assert.equal(run('[{0, 1}$beef]', 'a1').heisenberg, false);
  assert.equal(run('[0, 1]', undefined).heisenberg, false);
  // met in a host binding, not written in the program
  const env = golden.crux_env('A = [{0, 1}$H]');
  const oldSeed = golden.CRUX_SEED;
  golden.CRUX_SEED = 'a1';
  try { assert.equal(golden.crux_interp('A, A', env).heisenberg, true); } finally { golden.CRUX_SEED = oldSeed; }
});

test('$H is unseeded for the trace, so the fold refuses it', () => {
  assert.equal(golden.crux_trace('[{1, 2, 3}$H]').unseededRandom, true);
  assert.throws(() => foldModel(golden.crux_trace('[{1, 2, 3}$H, 2]')), /seed/);
});

test('freeze seeds leaves $H and seeded curlies alone', () => {
  const out = golden.CruxRewriteCurlySeeds('[{0, 1}$H, {0, 1}$heisenberg, {0, 1}$beef, {0, 1}]');
  assert.match(out, /^\[\{0, 1\}\$H, \{0, 1\}\$heisenberg, \{0, 1\}\$beef, \{0, 1\}\$[0-9a-f]{4}\]$/);
});

test(':= still evaluates a $H choice once', () => {
  for (const seed of SEEDS) assert.equal(new Set(steps(run('A := [{0 -> 99}$H]\n' + eight('A'), seed))).size, 1);
});
