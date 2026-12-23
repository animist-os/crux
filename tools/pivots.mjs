#!/usr/bin/env node
// Pivots (prototype): elisions where a phrase meets a form of itself on one shared note.
//
//   node tools/pivots.mjs KERN_DIR... [--match REGEX] [--fakes 20] [--seed 1] [--min 4] [--top 6] [--out OUT.json]
//
// For a note of a voice, X is the phrase that ends on it and Y the phrase of the same length that
// starts on it, so the line is X <> Y. The kinds of Y:
//   mirror   X backward                        X <> X rev
//   flip     X upside down                     X <> X ^ -1 * k
//   turn     X backward and upside down        X <> (X ^ -1) rev * k
//   again    X from its own last note          X <> X * k, where k is the distance X travels
//   grow     the intervals doubled, any of the four above. shrink: squashed
// Y can also be slower or faster: all its onset distances are those of X times 2 or 1/2.
// Lines are integer scale steps. `exact` says that the accidentals agree too (for a squash: that there are none).
// The fakes keep the rhythm and draw the intervals from the pairs of intervals in the same music.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { face, snap } from './sparks.mjs';

export const VERSION = '0.1.0';
const MAX = 16;
const same = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-9);
const rel = s => s.map(x => x - s[0]);
const signs = s => s.slice(1).map((x, i) => Math.sign(x - s[i])).join();
const ways = { mirror: s => s.slice().reverse(), flip: s => s.map(x => -x), turn: s => s.slice().reverse().map(x => -x), again: s => s };

/** The pivots of one voice: [{ at, kind, size, len, speed }], the longest of each kind for each note. */
export function pivots(steps, onsets = null, { min = 4, plainFace = 0.6 } = {}) {
  const out = [], n = steps.length, iv = steps.slice(1).map((x, i) => x - steps[i]);
  const faces = new Map();
  const faceOf = X => { const key = X.join(); let f = faces.get(key); if (f === undefined) faces.set(key, (f = face(X))); return f; };
  for (let k = min - 1; k <= n - min; k++) {
    const best = new Map();
    for (let L = min; L <= MAX && k - L + 1 >= 0 && k + L <= n; L++) {
      // The interval of X that the first interval of Y answers, and its direction.
      const last = iv[k - 1], first = iv[k - L + 1], y = iv[k];
      let X = null, Y = null;
      for (const [kind, from] of [['mirror', -last], ['flip', -first], ['turn', last], ['again', first]]) {
        if (Math.sign(from) !== Math.sign(y)) continue;
        for (const [size, f] of [['same', 1], ['grow', 2], ['shrink', 0.49]]) {
          if (f !== 0.49 && Math.abs(from * f - y) > 1e-9) continue;
          if (f === 0.49 && Math.abs(from * f - y) > 1) continue;
          X ??= rel(steps.slice(k - L + 1, k + 1)); Y ??= rel(steps.slice(k, k + L));
          const Z = f === 1 ? X : X.map(x => snap(x * f));
          if (!same(rel(ways[kind](Z)), Y) || (f !== 1 && signs(Z) !== signs(X)) || faceOf(X) < plainFace) continue;
          let speed = 1;
          if (onsets) {
            const d = a => a.slice(1).map((t, i) => t - a[i]);
            const dx = d(onsets.slice(k - L + 1, k + 1)), dy = d(onsets.slice(k, k + L));
            if (kind === 'mirror' || kind === 'turn') dx.reverse();
            const r = dy[0] / dx[0]; speed = dx.every((t, i) => Math.abs(dy[i] - t * r) < 1e-6) ? r : null;
          }
          best.set(`${kind} ${size}`, { at: k, kind, size, len: L, speed });
        }
      }
    }
    out.push(...best.values());
  }
  return out;
}

/** The pivot as Crux text. X starts on 0, so a squashed second phrase can share a whole step. */
export function pivotText(steps, p) {
  const base = steps[p.at - p.len + 1], X = rel(steps.slice(p.at - p.len + 1, p.at + 1)), f = { same: 1, grow: 2, shrink: 0.49 }[p.size];
  const n = x => (Number.isInteger(x) ? x : `${x * 2}/2`), end = X.at(-1), wrap = t => `X = [${X.map(n).join(', ')}]\n(${t})${base ? ` * ${n(base)}` : ''}`;
  const back = p.kind === 'mirror' || p.kind === 'turn';
  // A squashed phrase played backward starts on a fraction, which <> cannot share: its notes are written out.
  if (f === 0.49 && back) return wrap(`X <> [${steps.slice(p.at, p.at + p.len).map(x => n(x - base)).join(', ')}]`);
  const by = (p.kind === 'flip' || p.kind === 'turn' ? -1 : 1) * f, body = `X${by === 1 ? '' : ` ^ ${by}`}`;
  const k = end - (back ? end * by : 0);
  return wrap(`X <> ((${body})${back ? ' rev' : ''}${k ? ` * ${n(k)}` : ''})`);
}

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2), opt = { fakes: 20, seed: 1, min: 4, top: 6, match: '.' }, dirs = [];
  for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const v = argv[++i]; opt[argv[i - 1].slice(2)] = isNaN(Number(v)) ? v : Number(v); } else dirs.push(argv[i]);
  if (!dirs.length) { console.error('Usage: node tools/pivots.mjs KERN_DIR... [--match REGEX]'); process.exit(2); }
  await import('../src/index.js'); const { parseKernFile } = await import('./survey-kern.js');
  const segs = [], skipped = [];
  for (const dir of dirs) for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.krn') && new RegExp(opt.match).test(x)).sort()) {
    let k; try { k = parseKernFile(path.join(dir, f)); } catch (e) { skipped.push(f); continue; }
    const m = /^\*M(\d+)\/(\d+)/m.exec(fs.readFileSync(path.join(dir, f), 'utf8')), bar = m ? m[1] * 4 / m[2] : 4;
    k.voicesInt.forEach((v, vi) => { let t = 0, cur = []; const flush = () => { if (cur.length >= 8) segs.push({ id: f.replace('.krn', ''), voice: vi, bar, notes: cur }); cur = []; };
      v.forEach((p, i) => { if (p.tag === 'r') { if (p.timeScale >= 1) flush(); } else cur.push([+t.toFixed(6), p.step, k.voicesHalf[vi][i].step]); t += p.timeScale; }); flush(); });
  }
  const rand = rng(opt.seed), pairs = new Map(), bag = [];
  for (const s of segs) { let prev = null; s.notes.forEach((n, i) => { if (!i) return; const d = n[1] - s.notes[i - 1][1]; bag.push(d); if (prev !== null) { if (!pairs.has(prev)) pairs.set(prev, []); pairs.get(prev).push(d); } prev = d; }); }
  const fake = n => { const s = [0]; let p = null; while (s.length < n) { const b = (p !== null && pairs.get(p)) || bag, d = b[Math.floor(rand() * b.length)]; s.push(s.at(-1) + d); p = d; } return s; };
  const real = {}, fakes = {}, all = [];
  const labels = p => { const l = [`${p.kind}${p.size === 'same' ? '' : ` ${p.size}`}`]; if (p.speed === 2) l.push('slower x2'); if (p.speed === 0.5) l.push('faster x2'); return l.flatMap(x => [4, 5, 6, 8].filter(c => p.len >= c).map(c => `${x}|${c}`)); };
  for (const s of segs) {
    const on = s.notes.map(n => n[0]), st = s.notes.map(n => n[1]), half = s.notes.map(n => n[2]);
    for (const p of pivots(st, on, opt)) { labels(p).forEach(l => { real[l] = (real[l] || 0) + 1; }); const own = half.slice(p.at - p.len + 1, p.at + p.len); const exact = p.size === 'shrink' ? own.every(Number.isInteger) : pivots(own, null, { min: p.len, plainFace: 0 }).some(q => q.kind === p.kind && q.size === p.size); all.push({ id: s.id, voice: s.voice, bar: Math.floor(on[p.at] / s.bar + 1e-6) + 1, exact, line: st.slice(p.at - p.len + 1, p.at + p.len), face: face(rel(st.slice(p.at - p.len + 1, p.at + 1))), text: pivotText(exact ? half : st, p), ...p }); }
    for (let j = 0; j < opt.fakes; j++) for (const p of pivots(fake(st.length), on, opt)) labels(p).forEach(l => { fakes[l] = (fakes[l] || 0) + 1 / opt.fakes; });
  }
  if (opt.out) fs.writeFileSync(opt.out, JSON.stringify({ tool: 'pivots', version: VERSION, options: opt, real, fakes, all }, null, 1));
  console.log(`${new Set(segs.map(s => s.id)).size} pieces, ${segs.reduce((n, s) => n + s.notes.length, 0)} notes${skipped.length ? `, skipped ${skipped.join(' ')}` : ''}. Phrase length in notes, real / fake:`);
  for (const l of [...new Set(Object.keys({ ...real, ...fakes }).map(x => x.split('|')[0]))].sort()) console.log(`  ${l.padEnd(16)}${[4, 5, 6, 8].map(c => `${c}+: ${real[`${l}|${c}`] || 0} / ${(fakes[`${l}|${c}`] || 0).toFixed(1)}`.padEnd(20)).join('')}`);
  for (const l of [...new Set(all.map(p => `${p.kind} ${p.size}`))].sort()) { console.log(`== ${l}`); const seen = new Set(); let n = 0;
    for (const p of all.filter(p => `${p.kind} ${p.size}` === l).sort((a, b) => b.exact - a.exact || b.len * b.face - a.len * a.face)) { const key = rel(p.line).join(); if (seen.has(key)) continue; seen.add(key); console.log(`  ${p.id} voice ${p.voice} bar ${p.bar} len ${p.len}${p.exact ? ' exact' : ''} speed ${p.speed ?? '-'} | ${p.line.map((x, i) => (i === p.len - 1 ? `*${x}*` : x)).join(' ')}`); if (++n >= opt.top) break; } }
}
