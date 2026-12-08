import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCore, tierNotes, tiers, programTiers } from '../src/fold/tiers.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// Crux does not read comments (11.0.0). As a host does, the tests read the
// last `// #core` line of a program and pass its text as options.core.
const coreOf = src => {
  let core;
  for (const line of src.split('\n')) {
    const m = /^\s*\/\/\s*#core\s+(.+?)\s*$/.exec(line);
    if (m) core = m[1];
  }
  return core;
};
const hostTiers = src => programTiers(src, { core: coreOf(src) });

test('readCore: the core, written levels and missing names', () => {
  const names = ['h', 'g', 'k'];
  assert.equal(readCore('', names), null);
  assert.equal(readCore(null, names), null);
  assert.deepEqual(readCore('h', names), { names: ['h'], levels: [], missing: [] });
  // Without `/` nothing is derived: all the names are the core.
  assert.deepEqual(readCore('h g', names), { names: ['h', 'g'], levels: [], missing: [] });
  assert.deepEqual(readCore('k g / h', names), { names: ['h'], levels: [['k', 'g']], missing: [] });
  assert.deepEqual(readCore('/ h', names), { names: ['h'], levels: [], missing: [] });
  assert.deepEqual(readCore('g / h nope', names), { names: ['h'], levels: [['g']], missing: ['nope'] });
  assert.deepEqual(readCore('nope', names), { names: [], levels: [], missing: ['nope'] });
});

test('tiers: core, levels and the rest', () => {
  const code = [
    '// #core y / h',
    'h = [0, 1, 2]',
    'y = [3], h',
    'x = [5, 5]',
    'y, x, [7], [r]',
  ].join('\n');
  const notes = tierNotes(globalThis.golden.crux_trace(code), code);
  assert.equal(notes.length, 7); // the rest is not a note
  assert.deepEqual(notes[0], { refs: ['y'], home: 'y' });
  assert.deepEqual(notes[1], { refs: ['h', 'y'], home: 'h' });
  assert.deepEqual(notes[6], { refs: [], home: null });
  const t = tiers(notes, readCore('y / h', ['h', 'y', 'x']));
  assert.deepEqual(t, { via: 3, own: 3, levelVia: 1, levelAll: 4, rest: 3, restRoots: ['x', '(voice)'], restCounts: [2, 1] });
  // With no levels, everything off the core is the rest.
  const u = tiers(notes, readCore('h', ['h', 'y', 'x']));
  assert.deepEqual(u, { via: 3, own: 3, levelVia: 0, levelAll: 0, rest: 4, restRoots: ['x', '(voice)', 'y'], restCounts: [2, 1, 1] });
  // programTiers takes the core from options.core and does not read the
  // `// #core` line itself.
  assert.equal(programTiers(code), null);
  const p = hostTiers(code);
  assert.equal(p.notes, 7);
  assert.deepEqual(p.core, { names: ['h'], levels: [['y']], missing: [] });
  assert.equal(p.levelAll, 4);
  assert.equal(hostTiers(code.replace('// #core y / h\n', '')), null);
});

test('tiers: Invention 8 with levels X Y', () => {
  const src = fs.readFileSync(path.join(here, '../examples/bach-invention08.keylane.crux'), 'utf8');
  const p = hostTiers('// #core X Y / a b c\n' + src);
  assert.equal(p.notes, 598);
  assert.equal(p.via, 137);
  assert.equal(p.levelVia, 30);
  assert.equal(p.levelAll, 30);
  assert.equal(p.rest, 431);
  assert.deepEqual(p.restRoots.slice(0, 3), ['D', 'q4', 'rn']);
  // X and Y as inversions of c: the same notes, so the same shares, but
  // their notes now reach the core too.
  const rew = src
    .replace(/^X  = .*$/m, 'X  = (c ^ [-1]) @ [@4 * 1]')
    .replace(/^Y  = .*$/m, 'Y  = (c ^ [-1]) @ [@4 * 1, @5 * 4]');
  const q = hostTiers('// #core X Y / a b c\n' + rew);
  assert.equal(q.via + q.levelVia, p.via + p.levelVia);
  assert.equal(q.levelVia, 0);
  assert.equal(q.levelAll, 30);
});

test('tiers: notes split by a dot still pass through the core', () => {
  const src = '// #core bug\nbug = [0, 2]\nnug = bug * 2 . [[0, 1]/, [0, 0]], r\nnug, nug * 3, bug';
  const t = hostTiers(src);
  assert.equal(t.notes, 10);
  assert.equal(t.via, 10);
  assert.equal(t.own, 10);
  assert.equal(t.rest, 0);
});
