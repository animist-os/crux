import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import '../src/fold/tiers.js';
import { directive } from '../tools/key-lane.js';
import { outputOf } from '../tools/migrate-rhythm.js';

const root = new URL('../examples/', import.meta.url);
const read = file => readFileSync(new URL(file, root), 'utf8');
const sources = read('reductions/sources.tsv').trimEnd().split('\n').slice(1).map(row => row.split('\t'));
const reduction = name => read('reductions/' + name + '.crux');

// Preserve voice order, one row per pip. A silent rest can be transposed.
// Round tuplet arithmetic only after evaluation. A diad carries all its pitches.
const round = n => Math.round(n * 1e8) / 1e8;
function music(code) {
  const { sections, warnings } = golden.crux_interp(code);
  const voices = sections.map(section => section.values.map(p => [
    p.tag === 'r' ? null : round(p.step), round(p.timeScale),
    p.tag ?? null, p.diad ?? null, p.key ?? null
  ]));
  return { warnings, voices, settings: [
    directive(code, 'pitchRegime') || 'Major', Number(directive(code, 'tonic') || 0),
    directive(code, 'meter') || '4/4', directive(code, 'quanta') || '8n',
    directive(code, 'keyLane') || ''
  ] };
}

test('each library reading has one reference', () => {
  const files = readdirSync(new URL('reductions/', root)).filter(f => f.endsWith('.crux'));
  assert.deepEqual(sources.map(([name]) => name + '.crux').sort(), files.sort());
});

for (const [name, id, version, reference] of sources) {
  test('library reading — ' + name, () => {
    const code = reduction(name);
    const actual = music(code);
    assert.deepEqual(actual.warnings ?? [], []);
    const names = [...code.matchAll(/^(\w+)\s*:?=/gm)].map(m => m[1]);
    const core = golden.crux_read_core(directive(code, 'core'), names);
    assert.ok(core?.names.length);
    assert.deepEqual(core.missing, []);
    if (reference.startsWith('sha256:')) {
      // The edition in the dated Golden export has no exact local counterpart.
      const data = JSON.stringify([...actual.settings, actual.voices]);
      const digest = createHash('sha256').update(data).digest('hex');
      assert.equal('sha256:' + digest, reference, id + ' at ' + version);
      return;
    }
    const original = read(reference);
    if (name === 'blues') {
      const old = outputOf(original, 'swing', true);
      assert.ok(old);
      assert.equal(outputOf(code, 'swing', false), old);
      return;
    }
    if (name === 'passion-chorale') {
      checkChorales(original, actual);
      return;
    }
    const expected = music(original);
    // The original MIDI conversion measures time in quarters, with no quanta directive.
    if (name === 'bwv847') expected.settings[3] = '4n';
    assert.deepEqual(actual.settings, expected.settings);
    assert.equal(actual.voices.length, expected.voices.length);
    actual.voices.forEach((voice, i) => assert.deepEqual(voice, expected.voices[i], 'voice ' + (i + 1)));
  });
}

function checkChorales(original, actual) {
  // The semicolon in the first comment ends a statement before the parser sees it.
  const old = outputOf(original.replace(';', ','), 'passion', true);
  assert.ok(old);
  const [sections] = JSON.parse(old);
  assert.equal(sections.length, 32);
  const shifts = [0, 0, -3, -3, -2, 0, -3, -3]; // D, D, A, A, B, D, A, A
  assert.deepEqual(actual.settings, ['Major', 2, '4/4', '4n', '1 I, 13 i-, 25 v-, 49 vi-, 61 I, 73 v-']);
  assert.equal(actual.voices.length, 4);
  actual.voices.forEach((voice, i) => {
    const line = shifts.flatMap((shift, n) => {
      const part = sections[n * 4 + i];
      if (n) assert.deepEqual(part[0], ['r', 48 * n]);
      return part.slice(n ? 1 : 0).map(([step, time, tag, chord]) => step === 'r'
        ? [null, time, 'r', null, null]
        : [step + shift, time, tag, chord, null]);
    });
    assert.deepEqual(voice, line, 'SATB voice ' + (i + 1));
  });
}

test('BWV 578 — the two documented variants also recover the local Nordberg reading', () => {
  const nordberg = reduction('bwv578')
    .replace(/^Small = .+$/m, 'Small = [0,2,1,0]')
    .replace(', 3|2, (Curl', ', [3|3/2,2|/4,3|/4], (Curl');
  assert.deepEqual(music(nordberg).voices, music(read('bach-bwv578.keylane.crux')).voices);
});

// The same sound can survive a rewrite that loses the point of the reading.
// Check the shared attacks and the paths back to the figures as well.
function traced(name) {
  return golden.crux_trace(reduction(name)).sections.map(({ values }) => {
    let at = 0;
    const attacks = [];
    for (const p of values) {
      const length = Math.abs(p.timeScale);
      if (p.tag !== 'r') {
        const paths = golden.crux_trace_paths(p);
        assert.ok(!paths.truncated);
        const frames = paths.flat();
        const refs = new Set(frames.filter(f => f.kind === 'ref').map(f => f.name));
        const joins = new Set(frames.filter(f => f.shared).map(f => f.elision.token));
        attacks.push({ at: round(at), step: p.step, length: round(length), refs, joins });
      }
      at += length;
    }
    return attacks;
  });
}

test('BWV 846 — one attack closes each phrase and starts the next', () => {
  const soprano = traced('bwv846')[1];
  for (const [at, left, right] of [[340, 'Subject', 'Arch'], [352, 'Arch', 'Lift']]) {
    const shared = soprano.filter(p => p.at === at);
    assert.equal(shared.length, 1);
    assert.equal(shared[0].step, 6);
    assert.ok(shared[0].refs.has(left) && shared[0].refs.has(right));
  }
});

test('BWV 866 — nine of the 21 shared bass notes also belong to Sweep', () => {
  const parts = traced('bwv866');
  const shared = parts[2].filter(p => p.joins.has('<Pair>'));
  assert.equal(shared.length, 21);
  assert.equal(shared[0].at, 328);
  assert.ok(shared.every(p => p.refs.has('entry') && p.refs.has('Cascade')));
  assert.deepEqual(shared.filter(p => p.joins.has('<Sweep>')).map(p => p.at),
    [340, 341, 342, 343, 344, 345, 346, 347, 348]);
  assert.equal(parts.flat().filter(p => p.refs.has('Curl')).length, 44 * 7);
});

test('Ricercar a 3 — the upper parts trade lines 49 bars later', () => {
  const [top, middle, bass] = traced('bwv1079-ricercar-a3');
  const figure = (v, key) => v.filter(p => p.refs.has(key));
  const shift = (v, steps, delay) => v.map(p => [round(p.at + delay), p.step + steps, p.length]);
  const relay = figure(top, 'Relay');
  assert.equal(relay.length, 49);
  assert.deepEqual(shift(figure(middle, 'Relay'), 0, 0), shift(relay, -7, 49 * 4));
  const walk = figure(bass, 'Walk');
  assert.equal(walk.length, 44 + 42);
  assert.deepEqual(shift(walk.slice(44), 0, 0), shift(walk.slice(0, 42), 5, 49 * 4));
  const first = figure(middle, 'counter').map(p => p.step);
  assert.equal(first.length, 42);
  const later = first.map((p, i) => p + (i >= 12 && i < 20 ? -7 : 5));
  later.splice(20, 2, first[21], first[20]);
  assert.deepEqual(figure(top, 'counter').map(p => p.step), later);
});

test('Op. 25 No. 12 — the sustained line picks simultaneous attacks from Right', () => {
  const [, right, held] = traced('chopin-op25-12');
  const keys = new Map(right.map(p => [p.at, p.step]));
  assert.equal(held.length, 39);
  for (const note of held) {
    assert.ok(note.refs.has('Right'));
    assert.equal(note.step, keys.get(note.at));
  }
});
