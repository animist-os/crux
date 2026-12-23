import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../src/index.js';
import '../src/fold/trace.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const examplesDir = path.join(here, '..', 'examples');

function crux(file) {
  const out = [];
  for (const e of fs.readdirSync(file, { withFileTypes: true })) {
    const p = path.join(file, e.name);
    if (e.isDirectory()) out.push(...crux(p));
    else if (e.name.endsWith('.crux')) out.push(p);
  }
  return out.sort();
}

const plain = p => ({ step: p.step, timeScale: p.timeScale, tag: p.tag ?? null, diad: p.diad ?? null });
const plainSections = r => r.sections.map(m => m.values.map(plain));
const frames = p => golden.crux_trace_frames(p);
const label = f => (f.kind === 'lit' ? `lit@${f.pos}` : f.kind === 'ref' ? `${f.name}[${f.index}]` : `${f.op}${f.exact ? '' : '?'}`);
const chain = p => frames(p).map(label).join(' > ');

test('trace: pips equal crux_interp for every example without unseeded random choices', (t) => {
  let compared = 0, skipped = 0, rights = 0;
  for (const file of crux(examplesDir)) {
    const src = fs.readFileSync(file, 'utf8');
    let interp;
    try { interp = golden.crux_interp(src); } catch { skipped++; continue; } // not a runnable program
    const traced = golden.crux_trace(src);
    if (traced.unseededRandom) { skipped++; continue; }
    assert.deepEqual(plainSections(traced), plainSections(interp), path.basename(file));
    for (const m of traced.sections) {
      for (const p of m.values) {
        if (p.tag === 'r' && !p.origin) continue; // voice entry rest added after evaluation
        assert.ok(p.origin, `${path.basename(file)}: pip without origin`);
        // A chain ends at a literal, or at a non-exact operator that made a new pip.
        const inner = frames(p)[0];
        assert.ok(inner.kind === 'lit' || (inner.kind === 'op' && !inner.exact && inner.next === null),
          `${path.basename(file)}: chain ends at ${inner.kind} ${inner.op}`);
        // The right operand of an operator is a pip with the step that applied (15.3).
        for (const f of frames(p)) {
          const o = f.right && f.right.origin;
          // The right of a bon frame is its act, which has no step.
          if (!o || o.kind !== 'lit' || f.bon) continue;
          assert.ok(Math.abs(o.step - f.arg.step) < 1e-9, `${path.basename(file)}: ${f.op} ${o.step} for ${f.arg.step}`);
          rights++;
        }
      }
    }
    compared++;
  }
  t.diagnostic(`compared ${compared}, skipped ${skipped}`);
  assert.ok(compared >= 10, `compared ${compared}, skipped ${skipped}`);
  assert.ok(rights > 1000, `${rights} right operands`);
});

test('trace: .pips and .acts are the operand, not the mot they are read from', () => {
  const ops = (src, op) => golden.crux_trace(src).sections[0].values.map(p => frames(p).filter(f => f.op === op).at(-1));
  // The acts of W have step 0, so a second rhythm adds no pitch shift.
  assert.deepEqual(ops('W = [5, 3, 4] . xxx\nW.acts . rxr', '.').map(f => f.arg.step), [0, 0, 0]);
  // The index is the place of the pitch in W.pips.
  const W = 'W = [5, 3, 4] . xoxx\n';
  assert.deepEqual(ops(W + 'W.pips . xxx', '.').map(f => f.index), [0, 1, 2]);
  assert.deepEqual(ops('S = xox\n[5, 3] . S.acts', '.').map(f => f.right.index), [0, 1, 2]);
  // Pips that an at-index entry does not reach are kept.
  assert.deepEqual(ops(W + 'W.pips @ [@1 7]', '@').map(f => f.kept), [true, false, true]);
  // Each chain still ends at the pitch as written.
  assert.deepEqual(golden.crux_trace(W + 'W.pips . xxx').sections[0].values.map(p => frames(p)[0].step), [5, 3, 4]);
  assert.deepEqual(golden.crux_trace('P = [5, 3]\nP.acts . xr').sections[0].values.map(p => frames(p)[0].kind), ['lit', 'lit']);
});

test('trace: crux_interp result is unchanged after a trace', () => {
  const src = 'H = [0, 1, 2] || [1/2]\nH * [0, 4]';
  const before = golden.crux_interp(src);
  golden.crux_trace(src);
  const after = golden.crux_interp(src);
  assert.deepEqual(plainSections(after), plainSections(before));
  for (const p of after.sections[0].values) assert.equal('origin' in p, false);
  assert.deepEqual(Object.keys(after).sort(), Object.keys(before).sort());
  assert.equal(golden._cruxInternals.Mul.prototype.eval, before.constructor && golden._cruxInternals.Mul.prototype.eval);
});

test('trace: result carries the crux_interp fields', () => {
  const src = '[0, 1]\n!\n[2, 3, 4]';
  const t = golden.crux_trace(src);
  const r = golden.crux_interp(src);
  for (const k of Object.keys(r)) assert.ok(k in t, k);
  assert.equal(t.trace, true);
  assert.equal(t.unseededRandom, false);
});

test('trace: literal and nested references', () => {
  const src = 'A = [0, 1]\nB = A, [5]\nB';
  const t = golden.crux_trace(src);
  const v = t.sections[0].values;
  assert.equal(chain(v[0]), `lit@${src.indexOf('0, 1')} > A[0] > , > B[0]`);
  assert.equal(chain(v[1]), `lit@${src.indexOf('1]')} > A[1] > , > B[1]`);
  assert.equal(chain(v[2]), `lit@${src.indexOf('5')} > , > B[2]`);
  const refB = frames(v[0])[3];
  assert.equal(refB.kind, 'ref');
  assert.equal(refB.name, 'B');
  assert.equal(refB.pos, src.lastIndexOf('B'));
  const refA = frames(v[0])[1];
  assert.equal(refA.pos, src.indexOf('A, [5]'));
});

test('trace: a macro used twice gives two use ids', () => {
  const t = golden.crux_trace('H = [0, 1]\nH, (H * [3])');
  const v = t.sections[0].values;
  const uses = v.map(p => frames(p).find(f => f.kind === 'ref').use);
  assert.equal(uses[0], uses[1]);
  assert.equal(uses[2], uses[3]);
  assert.notEqual(uses[0], uses[2]);
  const mul = frames(v[2]).find(f => f.op === '*');
  assert.deepEqual(mul.arg, { step: 3, ts: 1 });
  assert.equal(mul.exact, true);
});

test('trace: fan with two operands, one reversed (legacy: 16.0 removed the negative timescale)', () => {
  // tools/migrate-rhythm.js still runs the old form; the trace of a reversed copy stays right.
  const was = golden._cruxInternals.setLegacyRhythm(true);
  let t;
  try { t = golden.crux_trace('[0, 1, 2] * [4, 7 | -1]'); } finally { golden._cruxInternals.setLegacyRhythm(was); }
  const v = t.sections[0].values;
  assert.deepEqual(v.map(p => p.step), [4, 5, 6, 9, 8, 7]);
  const ops = v.map(p => frames(p).find(f => f.op === '*'));
  assert.deepEqual(ops.map(f => f.copy), [0, 0, 0, 1, 1, 1]);
  assert.deepEqual(ops.map(f => f.index), [0, 1, 2, 2, 1, 0]);
  assert.deepEqual(ops.map(f => !!f.reverse), [false, false, false, true, true, true]);
  assert.equal(ops[0].app, ops[5].app);
  // The literal under a reversed copy is the one at the recorded index.
  assert.equal(frames(v[3])[0].step, 2);
});

test('trace: the inversion ^ [-1] records its argument', () => {
  const t = golden.crux_trace('[0, 1, 3] ^ [-1]');
  const v = t.sections[0].values;
  assert.deepEqual(v.map(p => p.step), [0, -1, -3]);
  const f = frames(v[2]).find(x => x.op === '^');
  assert.deepEqual(f.arg, { step: -1, ts: 1 });
  assert.equal(f.index, 2);
  assert.equal(f.exact, true);
});

test('trace: dot, stretch, expand and repeat are exact', () => {
  const v = golden.crux_trace('(([0, 1] . [2, 3]) || [2]) ^ [2]').sections[0].values;
  assert.deepEqual(v.map(p => [p.step, p.timeScale]), [[4, 2], [8, 2]]);
  assert.equal(chain(v[1]), `lit@6 > . > || > ^`);
  assert.deepEqual(frames(v[1])[1].arg, { step: 3, ts: 1 });
  assert.deepEqual(frames(v[1])[2].arg, { step: 0, ts: 2 });
  const r = golden.crux_trace('[0, 1] : 3').sections[0].values;
  assert.equal(r.length, 6);
  // `: 3` with a number parses as `* [0, 0, 0]`: one copy per repeat.
  assert.deepEqual(r.map(p => frames(p).find(f => f.op === '*').copy), [0, 0, 1, 1, 2, 2]);
  assert.ok(r.every(p => frames(p).filter(f => f.kind === 'op').length === 1), 'repeat writes one frame, not two');
});

test('trace: a non-exact operator writes one frame with exact false', () => {
  const v = golden.crux_trace('[0, 1, 2, 3] @ [@2 * 5]').sections[0].values;
  const ops = v.map(p => frames(p).filter(f => f.kind === 'op'));
  assert.ok(ops.every(o => o.length === 1 && o[0].op === '@' && o[0].exact === false));
  assert.deepEqual(ops.map(o => !!o[0].kept), [true, true, false, true]);
  assert.deepEqual(ops[2][0].out, { step: v[2].step, ts: v[2].timeScale });
  assert.equal(frames(v[2])[0].kind, 'lit');
});

test('trace: new @ pips in the place of one operand pip carry from', () => {
  const src = '[0, 1, 2, 3] @ [@2 * [0, 2]/]';
  const v = golden.crux_trace(src).sections[0].values;
  assert.deepEqual(v.map(p => [p.step, p.timeScale]), [[0, 1], [1, 1], [2, 0.5], [4, 0.5], [3, 1]]);
  // The frames are as before: one `@` frame, index -1, no next.
  assert.deepEqual(v.map(chain), [`lit@1 > @?`, `lit@4 > @?`, '@?', '@?', `lit@10 > @?`]);
  const [a, b] = [v[2].origin, v[3].origin];
  for (const f of [a, b]) {
    assert.equal(f.index, -1);
    assert.equal(f.next, null);
    assert.deepEqual(Object.keys(f).sort(), ['app', 'arg', 'copy', 'exact', 'from', 'index', 'kept', 'kind', 'next', 'op', 'out']);
  }
  assert.deepEqual([a.from.index, a.from.part, a.from.parts], [2, 0, 2]);
  assert.deepEqual([b.from.index, b.from.part, b.from.parts], [2, 1, 2]);
  assert.equal(a.from.origin, b.from.origin);
  const replaced = golden.crux_trace_frames({ origin: a.from.origin });
  assert.equal(replaced.length, 1);
  assert.deepEqual([replaced[0].kind, replaced[0].step, replaced[0].pos], ['lit', 2, src.indexOf('2,')]);
  // Kept pips have no from.
  assert.ok(!('from' in v[0].origin) && !('from' in v[4].origin));
});

test('trace: operators inside an @ entry add no frames of their own', () => {
  // A range entry with a chain: each pip of the entry gets one `@` frame only,
  // and the operators inside use up no app numbers: the apps are those of an
  // entry with one operator.
  const apps = src => golden.crux_trace(src).sections[0].values.map(p => frames(p).filter(f => f.kind === 'op').map(f => `${f.op}${f.app}`).join(' '));
  const v = golden.crux_trace('([0, 1, 2, 3] @ [@1...2 ~ 1 ^ -1 * [0, 1]]) * [0]').sections[0].values;
  assert.deepEqual(v.map(p => p.step), [0, -2, -1, -1, 0, 3]);
  assert.deepEqual(v.map(chain), ['lit@2 > @? > *', '@? > *', '@? > *', '@? > *', '@? > *', 'lit@11 > @? > *']);
  const one = apps('([0, 1, 2, 3] @ [@1 * -2]) * [0]')[0];
  assert.ok(apps('([0, 1, 2, 3] @ [@1...2 ~ 1 ^ -1 * [0, 1]]) * [0]').every(a => a === one), one);
  // Four pips replaced two operand pips: no from.
  assert.ok(v.every(p => !('from' in frames(p).find(f => f.op === '@'))));
});

test('trace: a nested @ inside an entry adds no frames; a key context in an entry neither', () => {
  // The length is kept, so the bent pip links to its operand, as in 3.x.
  const v = golden.crux_trace('[0, 1, 2] @ [@1 k [0] @ [@0 * 2]]').sections[0].values;
  assert.deepEqual(v.map(p => p.step), [0, 3, 2]);
  assert.deepEqual(v.map(chain), ['lit@1 > @?', 'lit@4 > @?', 'lit@7 > @?']);
  assert.deepEqual(v.map(p => p.origin.kept), [true, false, true]);
  assert.ok(v[1].key);
});

test('trace: a run of new @ pips over two operand pips has no from', () => {
  const v = golden.crux_trace('[0, 1, 2, 3] @ [@1 * [0, 2]/, @2 * [0, 1]/]').sections[0].values;
  assert.equal(v.length, 6);
  assert.ok(v.every(p => !('from' in p.origin)));
});

test('trace: global statements add one outer frame per voice', () => {
  const t = golden.crux_trace('[0, 1]\n!\n[2]\n_ * [7]');
  for (const m of t.sections) {
    for (const p of m.values) {
      const ops = frames(p).filter(f => f.kind === 'op').map(f => f.op);
      assert.deepEqual(ops, ['_', '*']);
    }
  }
});

test('trace: unseeded random choice is flagged, seeded is not', () => {
  assert.equal(golden.crux_trace('[{1, 2, 3}]').unseededRandom, true);
  assert.equal(golden.crux_trace('[0, 1, 2]').unseededRandom, false);
});

test('trace: pick is exact and records the index it took', () => {
  const v = golden.crux_trace('[5, 6, 7] p ([2, 0, 9] . <x, r | 2, x | 3, x>)').sections[0].values;
  assert.deepEqual(v.map(p => [p.tag ?? p.step, p.timeScale]), [[7, 1], ['r', 2], [5, 3]]);
  const ops = v.map(p => frames(p).find(f => f.op === 'p'));
  assert.deepEqual(ops.map(f => [f.exact, f.index]), [[true, 2], [false, -1], [true, 0]]);
  assert.deepEqual(ops[0].arg, { step: 0, ts: 1 });
  assert.deepEqual(ops[2].arg, { step: 0, ts: 3 });
  assert.equal(chain(v[0]), 'lit@7 > p');
  assert.equal(ops[0].app, ops[2].app);
});

test('trace: a definition picked from a theme folds onto the theme', async () => {
  const { foldModel } = await import('../src/fold/model.js');
  const src = ['// #core / toon', 'toon = [2...-3...-1]', 'turn = toon p [4...7]', 'toon, turn'].join('\n');
  // Crux does not read the `// #core` line (11.0.0); a host passes it.
  const m = foldModel(golden.crux_trace(src), { core: '/ toon' });
  assert.equal(m.stops.at(-1), 'toon');
  assert.equal(m.counts.core.hidden, 0);
  const turn = m.notes.slice(8);
  assert.deepEqual(turn.map(n => [n.focus[0].kind, n.pos[9].t, n.pos[9].step]),
    [['core', 4, -2], ['core', 5, -3], ['core', 6, -2], ['core', 7, -1]]);
});

test('trace: a dot whose right side splits pips keeps the left pip lineage', () => {
  // `.` with a nested mot on the right turns one left pip into several. Each
  // part reaches the left pip (and the definition it came from), and gets the
  // split frame that `@` gives its parts.
  const src = 'bug = [0, 2]\nnug = bug * 2 . [[0, 1]/, [0, 0]]\nnug';
  const traced = golden.crux_trace(src);
  const ps = traced.sections[0].values;
  assert.deepEqual(ps.map(p => p.step), [2, 3, 4, 4]);
  for (const p of ps) {
    assert.ok(frames(p).some(f => f.kind === 'ref' && f.name === 'bug'), chain(p));
    assert.equal(frames(p)[0].kind, 'lit', chain(p));
  }
  const dots = ps.map(p => frames(p).find(f => f.kind === 'op' && f.op === '.'));
  assert.deepEqual(dots.map(f => [f.exact, f.index, f.from.part, f.from.parts]),
    [[false, 0, 0, 2], [false, 0, 1, 2], [false, 1, 0, 2], [false, 1, 1, 2]]);
  // A group of one stays an exact frame.
  const one = golden.crux_trace('a = [0, 2]\na . [[0, 1]/, 3]').sections[0].values;
  assert.deepEqual(one.map(p => p.step), [0, 1, 5]);
  const f2 = frames(one[2]).find(f => f.kind === 'op' && f.op === '.');
  assert.equal(f2.exact, true);
  assert.deepEqual(f2.arg, { step: 3, ts: 1 });
});

// 15.3: the origin of the right operand.
const rightNames = f => {
  const out = [];
  for (let o = f.right && f.right.origin; o; o = o.next) if (o.kind === 'ref') out.push(o.name);
  return out;
};

test('trace: a fan keeps the lineage of its right operand', () => {
  const v = golden.crux_trace('toon = [2, 1, 0]\ndesc = toon \\ 1\nzz = [0, -7]\nzz * desc').sections[0].values;
  assert.deepEqual(v.map(p => p.step), [2, -5, 1, -6]);
  const ops = v.map(p => frames(p).find(f => f.op === '*'));
  assert.deepEqual(v.map(p => frames(p).filter(f => f.kind === 'ref').map(f => f.name)), v.map(() => ['zz']));
  assert.deepEqual(ops.map(rightNames), v.map(() => ['desc', 'toon']));
  assert.deepEqual(ops.map(f => f.right.index), [0, 0, 1, 1]);
  assert.deepEqual(ops[2].arg, { step: 1, ts: 1 });
});

test('trace: a cog keeps the lineage of its right operand, by position', () => {
  const v = golden.crux_trace('R = [0 | 2, 3]\n[0, 1, 2] . R').sections[0].values;
  const ops = v.map(p => frames(p).find(f => f.op === '.'));
  assert.deepEqual(ops.map(f => f.right.index), [0, 1, 0]);
  assert.deepEqual(ops.map(rightNames), [['R'], ['R'], ['R']]);
});

test('trace: the right side of a cog, written, named, computed and through a second name', () => {
  const src = 'a = [1]\nR = [0, 3]\nS = R\n';
  const right = expr => {
    const v = golden.crux_trace(src + '[0, 1, 2] . ' + expr).sections[0].values;
    const ops = v.map(p => frames(p).find(f => f.op === '.'));
    return ops.map(f => `${f.right.index}:${rightNames(f).join('<')}`);
  };
  assert.deepEqual(right('[0, 3]'), ['0:', '1:', '0:']);
  assert.deepEqual(right('[a, 3]'), ['0:a', '1:', '0:a']);
  assert.deepEqual(right('(R * a)'), ['0:R', '1:R', '0:R']);
  assert.deepEqual(right('S'), ['0:S<R', '1:S<R', '0:S<R']);
  // One use of the name for the whole cog.
  const v = golden.crux_trace(src + '[0, 1, 2] . R').sections[0].values;
  const uses = v.map(p => frames(p).find(f => f.op === '.').right.origin.use);
  assert.equal(new Set(uses).size, 1);
});

test('trace: ^ keeps the lineage of its right operand', () => {
  const v = golden.crux_trace('flip = [-1]\n[0, 1] ^ flip').sections[0].values;
  assert.deepEqual(rightNames(frames(v[1]).find(f => f.op === '^')), ['flip']);
});
