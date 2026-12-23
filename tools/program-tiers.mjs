#!/usr/bin/env node
// Tier score of an existing Crux program (prototype, companion to root-first.mjs).
// It reads how the program itself derives each note (crux_trace) and scores that
// derivation with the root-first rules, so a hand or bot program can be compared
// with a root-first cover of the same notes.
//
//   node tools/program-tiers.mjs FILE.crux... [--json OUT.json]
//
// Rules (the same as root-first, on the program's own forms):
//   - a note's root is the nearest named mot it comes from. A form is one use of a root.
//   - a root counts only if it has two or more forms that are not repeats.
//   - top tier (4 per bit): inversion, retrograde, rotation, timescale, fold. Second tier (1 per bit): the rest.
//   - a form with e edited notes (@) out of L is multiplied by (1 - 2e/L).
//   - a form with the same notes and durations as an earlier form of its root is a repeat:
//     it earns 0 and its notes leave the denominator.
//   - bits = surprise of the form's interval run under a first-order Markov model of the piece.
import fs from 'fs';
import { readCruxFile } from '../src/files.js';
import path from 'path';
import { fileURLToPath } from 'url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
await import(path.join(HERE, '..', 'src', 'fold', 'trace.js'));
const golden = globalThis.golden;
const VERSION = '0.1.1'; // 0.1.1: X rev is a retrograde
const W_ELITE = 4, W_BASE = 1;

function makeBits(seqs) { // same model as root-first.mjs makeModel
  const uni = new Map(), bi = new Map(); let n = 0;
  for (const s of seqs) for (let i = 1; i < s.length; i++) { const d = s[i] - s[i - 1]; uni.set(d, (uni.get(d) || 0) + 1); n++;
    if (i > 1) { const k = (s[i - 1] - s[i - 2]) + '>' + d; bi.set(k, (bi.get(k) || 0) + 1); } }
  const V = uni.size + 1, pU = d => ((uni.get(d) || 0) + 0.5) / (n + 0.5 * V);
  return steps => { let b = 0, prev = null;
    for (let i = 1; i < steps.length; i++) { const d = steps[i] - steps[i - 1];
      const p = prev === null ? pU(d) : ((bi.get(prev + '>' + d) || 0) + pU(d)) / ((uni.get(prev) || 0) + 1);
      b -= Math.log2(p); prev = d; }
    return b; };
}
function chain(origin) { const out = []; let f = origin; while (f) { out.push(f); if (!f.next && f.from) { f = f.from.origin; continue; } f = f.next; } return out.reverse(); }

export function scoreProgram(src, seedEnv) {
  const r = golden.crux_trace(src, { seedEnv });
  const bits = makeBits(r.sections.map(s => s.values.filter(p => p.tag !== 'r').map(p => p.step)));
  const ownRev = /^\s*rev\s*:?=/m.test(src); // a score can define its own rev
  const primitive = f => f.kind === 'ref' && f.call && (f.name === 'unpack' || (f.name === 'rev' && !ownRev));
  const inst = new Map(); let N = 0;
  r.sections.forEach((s, vi) => { let t = 0; for (const p of s.values) {
    const dur = Math.abs(p.timeScale), t0 = t; t += dur; if (p.tag === 'r') continue; N++;
    const ch = chain(p.origin), i0 = ch.findIndex(f => f.kind === 'ref' && !primitive(f)); if (i0 < 0) continue;
    const root = ch[i0]; const cls = new Set(); let edited = false; const copies = [];
    for (const f of ch.slice(i0 + 1)) {
      if (primitive(f) && f.name === 'rev') cls.add('retrograde');
      if (f.kind !== 'op') continue;
      copies.push(f.app + '.' + (f.copy ?? 0));
      if (f.op === ',' || f.op === '_') continue;
      const a = f.arg;
      if (f.op === '*' || f.op === 's') { if (f.reverse || (a && a.ts < 0)) cls.add('retrograde'); if (a && a.step !== 0) cls.add('transposition'); if (a && Math.abs(a.ts) !== 1) cls.add('timescale'); }
      else if (f.op === '||') cls.add('timescale');
      else if (f.op === '^') { const k = a ? a.step : 1; if (k < 0) cls.add('inversion'); if (Math.abs(k) !== 1) cls.add('scale'); }
      else if (f.op === '~' || f.op === '.~') cls.add('rotation');
      else if (f.op === 'f') cls.add('fold');
      else if (f.op === '\\') cls.add('truncation');
      else if (f.op === '@') { if (f.kept === false) edited = true; }
      else if (f.op === '.') { if (a && a.step !== 0) cls.add('cog step'); if (a && Math.abs(a.ts) !== 1) cls.add('cog rhythm'); }
      else cls.add('other ' + f.op);
    }
    const key = root.use + '|' + copies.join(',');
    let I = inst.get(key); if (!I) inst.set(key, (I = { root: root.name, voice: vi, onset: t0, steps: [], durs: [], e: 0, cls: new Set() }));
    I.steps.push(p.step); I.durs.push(dur); if (edited) I.e++; for (const c of cls) I.cls.add(c);
  } });
  const list = [...inst.values()].sort((a, b) => a.onset - b.onset || a.voice - b.voice);
  const seen = new Set(), perRoot = new Map();
  for (const I of list) { const k = I.root + '|' + I.steps.join(',') + '|' + I.durs.join(','); I.repeat = seen.has(k); seen.add(k);
    const R = perRoot.get(I.root) || { forms: 0 }; if (!I.repeat) R.forms++; perRoot.set(I.root, R); }
  const ELITE = ['inversion', 'retrograde', 'rotation', 'timescale', 'fold'];
  let credit = 0, repeatNotes = 0, covered = 0, edited = 0, forms = 0, eliteForms = 0; const ops = {}; const roots = new Map();
  for (const I of list) {
    if (perRoot.get(I.root).forms < 2) continue;            // a root with one form is a passage, not a root
    const L = I.steps.length;
    if (I.repeat) { repeatNotes += L; continue; }
    const elite = ELITE.some(c => I.cls.has(c)); const fac = Math.max(0, 1 - (2 * I.e) / L);
    const w = (elite ? W_ELITE : W_BASE) * fac * bits(I.steps);
    credit += w; covered += L - I.e; edited += I.e; forms++; if (elite) eliteForms++;
    for (const c of I.cls) ops[c] = (ops[c] || 0) + 1; if (I.e) ops.edited = (ops.edited || 0) + 1;
    const R = roots.get(I.root) || { forms: 0, notes: 0, credit: 0, size: L }; R.forms++; R.notes += L - I.e; R.credit += w; R.size = Math.max(R.size, L); roots.set(I.root, R);
  }
  const nEff = N - repeatNotes;
  return { notes: N, nEff, repeatNotes, score: credit / nEff, coverage: covered / nEff, edited, forms, eliteForms, ops,
    roots: [...roots].sort((a, b) => b[1].credit - a[1].credit).map(([name, v]) => ({ name, ...v })) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2); const ji = args.indexOf('--json'); const out = ji >= 0 ? args.splice(ji, 2)[1] : null; const rows = [];
  for (const f of args) {
    try { const { source, seedEnv } = readCruxFile(f); const s = scoreProgram(source, seedEnv); rows.push({ file: f, ...s });
      console.log(`${path.basename(f).padEnd(44)} score ${s.score.toFixed(2)}  coverage ${(100 * s.coverage).toFixed(0)}%  roots ${s.roots.length}  forms ${s.forms} (${s.eliteForms} top tier)  edited notes ${s.edited}  repeat notes ${s.repeatNotes}`);
    } catch (e) { console.log(`${path.basename(f)}: ERROR ${e.message.split('\n')[0]}`); }
  }
  if (out) fs.writeFileSync(out, JSON.stringify({ tool: 'program-tiers', version: VERSION, rows }, null, 1));
}
