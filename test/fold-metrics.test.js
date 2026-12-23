import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { reductionMetrics, programMetrics } from '../src/fold/metrics.js';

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
const hostMetrics = src => programMetrics(src, { core: coreOf(src) });

test('direct repetition scores zero structural derivation and zero shapes', () => {
  const src = [
    '// #core verse',
    'verse = [0, 4, 2, 1, 5, 3, 2, 0]',
    'verse : 4',
  ].join('\n');
  const m = hostMetrics(src);
  assert.equal(m.notes, 32);
  assert.equal(m.struct, 0);
  assert.equal(m.small, 0);
  assert.equal(m.rep, 32);
  assert.equal(m.lit, 0);
  assert.equal(m.shapes, 0);
  assert.equal(m.maxGen, 0);
  assert.equal(m.fidelity, 0);
  assert.equal(m.coreStruct, 0);
  assert.equal(m.coreShapes, 0);
});

test('transposition sits in the smaller tier below structural ops', () => {
  const src = [
    '// #core m',
    'm = [0, 4, 2, 1]',
    'm, m * 1, m * 2, m * 3',
  ].join('\n');
  const m = hostMetrics(src);
  assert.equal(m.notes, 16);
  assert.equal(m.struct, 0);
  assert.equal(m.small, 12);
  assert.equal(m.rep, 4);
  assert.equal(m.lit, 0);
  assert.equal(m.shapes, 0);
  assert.equal(m.coreStruct, 0);
  assert.equal(m.coreSmall, 12);
  assert.equal(m.coreRaw, 4);
});

test('postfix ... is a structural op, as postfix s was in 12.1', () => {
  const m = hostMetrics('A = [0, 4, 1, 5]\nB = A ...\nA, B');
  assert.equal(m.notes, 16);
  assert.equal(m.struct, 4);
  assert.equal(m.rep, 4);
  assert.equal(m.lit, 8);
  assert.equal(m.shapes, 1);
});

test('trivial 1-note core A = [0] earns zero structural or core credit', () => {
  const whole = [
    '// #core A',
    'A = [0]',
    'A * [0, 4, 2, 1, 5, 3, 2, 0]',
  ].join('\n');
  const m = hostMetrics(whole);
  assert.equal(m.notes, 8);
  assert.equal(m.struct, 0);
  assert.equal(m.small, 0);
  assert.equal(m.lit, 8);
  assert.equal(m.coreStruct, 0);
  assert.equal(m.coreShapes, 0);

  // Even when a real hierarchy sits above A = [0], A itself gets zero core credit.
  const wrapped = [
    '// #core A',
    'A = [0]',
    'nug = A * [0, 4, 2, 1]',
    'nugb = (nug rev) ~ -1 @[@3 * -3]',
    'nug, nugb, nugb * 2',
  ].join('\n');
  const w = hostMetrics(wrapped);
  assert.equal(w.coreStruct, 0);
  assert.equal(w.coreSmall, 0);
  assert.equal(w.coreRaw, 0);
  assert.equal(w.coreShapes, 0);
  assert.equal(w.struct, 8);
});

test('constant-pitch pedal mot (hold = [0 : 4]) is placed in the smaller tier when zipped, but rejects melody smuggling', () => {
  const honest = [
    '// #core nug',
    'nug = [0, 4, 2, 1]',
    'hold = [0 : 4]',
    'ped = nug rev z hold * 4',
    'ped, ped * 2',
  ].join('\n');
  const h = hostMetrics(honest);
  assert.equal(h.notes, 16);
  assert.equal(h.struct, 8);
  assert.equal(h.small, 8);
  assert.equal(h.lit, 0);
  assert.equal(h.coreStruct, 8);

  const smuggled = [
    '// #core H',
    'H = [0 : 4]',
    'mel = H . [0, 4, 2, 1]',
    'mel, mel * 2',
  ].join('\n');
  const s = hostMetrics(smuggled);
  assert.equal(s.struct, 0);
  assert.equal(s.coreStruct + s.coreSmall + s.coreRaw, 0);
  // The melody is mel's own. H earns nothing, on either side of the dot (16.1.3).
  assert.deepEqual(s, hostMetrics(smuggled.replace('H . [0, 4, 2, 1]', '[0, 4, 2, 1] . H')));
});

test('per-hop fidelity gate rejects heavy @ rewrites and rewards faithful chains', () => {
  const smuggle = [
    '// #core nug',
    'nug = [0, 4, 2, 1]',
    'bad = nug @[@0 * 3, @1 * -2, @2 * 5, @3 * -1]',
    'nug, bad, bad * 2',
  ].join('\n');
  const m = hostMetrics(smuggle);
  assert.equal(m.struct, 0);
  assert.equal(m.coreStruct, 0);
  assert.equal(m.shapes, 0);

  // Even on a 2-note mot repeated 5x, editing 1 of 2 notes leaves only 1 kept slot (< 2).
  const twoNoteBad = [
    '// #core bug',
    'bug = [0, 2]',
    'bad = bug @[@1 * 5]',
    'bad : 5',
  ].join('\n');
  const tb = hostMetrics(twoNoteBad);
  assert.equal(tb.struct, 0);
  assert.equal(tb.coreStruct, 0);

  // Faithful multi-hop chain (1 bend of 4 per hop): each hop keeps 3/4 = 0.75.
  const chain = [
    '// #core nug',
    'nug = [0, 4, 2, 1]',
    'nugb = (nug rev) ~ -1 @[@3 * -3]',
    'nugd = nugb * 1 ~ 2 @[@3 * -2]',
    'nugf = nugb ~ -1',
    'nugb, nugd, nugf',
  ].join('\n');
  const c = hostMetrics(chain);
  assert.equal(c.struct, 12);
  assert.equal(c.coreStruct, 12);
  assert.equal(c.coreMaxGen, 2);
  assert.equal(c.coreShapes, 3);
  // nugb: 0.75, nugd: (0.75+0.75)/2 = 0.75, nugf: (0.75+1.0)/2 = 0.875 -> mean = 0.792
  assert.ok(c.coreFidelity > 0.75 && c.coreFidelity < 0.85, `expected ~0.792, got ${c.coreFidelity}`);
});

test('rhythm-only . sits in the smaller tier while pitched . sits in structural', () => {
  const rhythmOnly = [
    '// #core a',
    'a = [0, 4, 2, 1]',
    'ar = a . [|2, |2, |3, |]',
    'ar, ar * 2',
  ].join('\n');
  const r = hostMetrics(rhythmOnly);
  assert.equal(r.struct, 0);
  assert.equal(r.small, 8);
  assert.equal(r.coreSmall, 8);

  const pitched = [
    '// #core a',
    'a = [0, 4, 2, 1]',
    'ap = a . [0, -2, 0, -2]',
    'ap, ap * 2',
  ].join('\n');
  const p = hostMetrics(pitched);
  assert.equal(p.struct, 8);
  assert.equal(p.coreStruct, 8);
  assert.equal(p.coreShapes, 1);
});

test('2-note melodic core bug = [0, 2] works with pitched split dot and scaling', () => {
  const src = [
    '// #pitchRegime Major',
    '// #core bug',
    'bug = [0,2]',
    'nug = bug * 2 . [[0,1]/,[0,0]], r',
    'phrase1 = nug, nug * 3, nug, (nug ^ -1) * 7',
    'phrase2 = bug * 2, bug, bug * 1,r,(bug * -2) ^ 0.5, r | 2,  (bug ^ -1.5)',
    'phrase1, phrase2',
  ].join('\n');
  const m = hostMetrics(src);
  assert.equal(m.notes, 26);
  assert.equal(m.struct + m.small + m.rep + m.lit, m.notes);
  assert.equal(m.coreStruct, 20);
  assert.equal(m.coreSmall, 4);
  assert.equal(m.coreRaw, 2);
  assert.equal(m.coreShapes, 4);
  assert.equal(m.coreMaxGen, 2);
  assert.equal(m.coreFidelity, 1);
});

test('one structural op repeated 25x has high reach but only 1 derived shape and depth 1', () => {
  const src = [
    '// #core nug',
    'nug = [0, 4, 2, 1]',
    'b = nug ^ -1',
    'b : 25',
  ].join('\n');
  const m = hostMetrics(src);
  assert.equal(m.coreStruct, 100);
  assert.equal(m.coreShapes, 1);
  assert.equal(m.coreMaxGen, 1);
});

test('BWV 578 hand reduction shows deep, diverse, faithful derivation from nug', () => {
  const src = fs.readFileSync(path.join(here, '../examples/bach-bwv578.keylane.crux'), 'utf8');
  const m = hostMetrics('// #core nug\n' + src);
  assert.equal(m.notes, 1669);
  assert.equal(m.struct + m.small + m.rep + m.lit, m.notes);
  assert.ok(m.coreStruct / m.notes > 0.5, `coreStruct ratio ${m.coreStruct / m.notes}`);
  assert.ok(m.coreShapes >= 20, `coreShapes ${m.coreShapes}`);
  assert.ok(m.coreMaxGen >= 4, `coreMaxGen ${m.coreMaxGen}`);
  assert.ok(m.coreMeanGen >= 2, `coreMeanGen ${m.coreMeanGen}`);
  assert.ok(m.coreFidelity >= 0.75 && m.coreFidelity <= 1, `coreFidelity ${m.coreFidelity}`);

  // Precomputed trace path matches programMetrics.
  const trace = globalThis.golden.crux_trace('// #core nug\n' + src);
  assert.deepEqual(reductionMetrics(trace, '// #core nug\n' + src, { core: 'nug' }), m);
});

test('the metrics take the core from options.core and do not read a #core line', () => {
  const src = ['// #core nug', 'nug = [0, 4, 2, 1]', 'b = nug ^ -1', 'b : 25'].join('\n');
  const own = programMetrics(src);
  assert.equal(own.coreStruct, undefined);
  assert.deepEqual(own, programMetrics(src.replace('// #core nug\n', '')));
  const trace = globalThis.golden.crux_trace(src);
  const parsed = globalThis.golden.crux_read_core('nug', ['nug', 'b']);
  assert.deepEqual(reductionMetrics(trace, src, { core: parsed }), programMetrics(src, { core: 'nug' }));
});

test('X rev is a retrograde: structural, as an operand, a definition or a voice', () => {
  for (const src of ['nug = [0, 4, 2, 1]\nnug, nug rev', 'nug = [0, 4, 2, 1]\nb = nug rev\nnug, b', 'nug = [0, 4, 2, 1]\nnug\n!\nnug rev * 2']) {
    const m = hostMetrics(`// #core nug\n${src}`);
    assert.equal(m.struct, 4, src);
    assert.equal(m.rep, 4, src);
    assert.equal(m.shapes, 1, src);
    assert.equal(m.fidelity, 1, src);
    assert.equal(m.coreStruct, 4, src);
  }
});

test('rev of a palindrome is a repetition; a longer duration at one end is not a palindrome', () => {
  assert.equal(hostMetrics('A = [0, 2, 5, 2, 0]\nA, A rev').struct, 0);
  assert.equal(hostMetrics('A = [0, 2, 5, 2, 0 | 2]\nA, A rev').struct, 5);
  // The end that would break the palindrome is dropped after the rev.
  assert.equal(hostMetrics('A = [0, 1, 0, 2]\nA, A rev \\ 1').struct, 3);
});

test('a score that defines its own rev gets no credit by the name', () => {
  assert.equal(hostMetrics('rev = _\nA = [0, 4, 2, 1]\nA, A rev').struct, 0);
});

test('two operands, two lines of descent: a fan scores the same from either side', () => {
  const defs = ['n = [0, 4, 2, 1]', 'q = [0, 1, 3]', 'h = [0, 0, 0]', 'k = [0 | 2, 0]'];
  const terms = ['n', 'q', 'h', 'k', 'n rev', 'n ^ -1', 'n ~ 1', 'n <> n rev', 'q @ [@1 * 2]', '[0, 7]', '[0, 2, 1]', '(n rev) * 2', 'n * q'];
  const of = expr => hostMetrics(['// #core n', ...defs, expr].join('\n'));
  for (const op of ['*', '^']) {
    for (let i = 0; i < terms.length; i++) {
      for (let j = i + 1; j < terms.length; j++) {
        const { shapes: a, coreShapes: b, ...x } = of(`(${terms[i]}) ${op} (${terms[j]})`);
        const { shapes: c, coreShapes: d, ...y } = of(`(${terms[j]}) ${op} (${terms[i]})`);
        assert.deepEqual(x, y, `${terms[i]} ${op} ${terms[j]}`);
        if (op === '*') assert.deepEqual([a, b], [c, d], `shapes of ${terms[i]} * ${terms[j]}`);
      }
    }
  }
});

test('La Folia: the mirror on the right of the fan is structure', () => {
  const src = cell => [
    'X = [0, -1, 0, 1, 2]',
    'Arch = X <> X rev <> X',
    'Cell = [0 | 2, 0 | 3, 0]',
    cell,
  ].join('\n');
  const m = hostMetrics(src('Cell * Arch'));
  assert.equal(m.notes, 39);
  assert.equal(m.struct, 12); // the four bars of X rev after the shared one
  assert.equal(m.shapes, 1);
  assert.deepEqual(hostMetrics(src('Arch * Cell')), m);
});

test('a right side that gives only time, or one step, is no line of descent', () => {
  const defs = 'n = [0, 4, 2, 1]\nR = n rev\n';
  assert.equal(programMetrics(`${defs}n . R.acts`).struct, 0);
  assert.equal(programMetrics(`${defs}n . xoox`).struct, 0);
  assert.equal(programMetrics(`${defs}n * |2`).struct, 0);
  assert.equal(programMetrics(`${defs}[0, 3, 1] * 5`).lit, 3);
});
