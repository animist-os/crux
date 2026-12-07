#!/usr/bin/env node
// Root-first search (prototype). Reads the notes of a Crux program and looks for
// up to three root mots whose transformed forms cover the piece.
//
//   node tools/root-first.mjs PROGRAM.crux [--surrogates 5] [--seed 1] [--roots 3]
//        [--root 0,4,2,1]... [--random 200] [--out report.json]
//        [--editFrac 0.5]  most edited notes allowed, as a share of the form's length
//        [--keep 0]        least share of the root a truncated form must keep
//        [--rot 1]         0 turns rotation off
//        [--surprise 1]    0 gives every note the flat tier weight
//        [--elab 1]        0 turns elaboration off. Elaboration: a form of a root of up to four notes
//                          may have its leaps filled with passing steps (top tier) and one note repeated
//        [--corpus FILE]   learn the null model from the melodies in a corpus yaml (melodies: [{crux}])
//                          and not from the piece. Use it for fragments
//        [--weave K]       split each voice into up to K register streams before the search (0 = off).
//                          A note joins the stream whose last note is nearest; a leap of more than
//                          --leap steps (default 2) opens a new stream. Surrogates are split the same way
//        [--both K]        run the surface reading and the woven reading (K streams) and report both
//        [--model FILE]    the same, from a saved model: { uni: {interval: count}, bi: {'prev>interval': count} }.
//                          corpora/cut-windows.mjs writes one per corpus
//        [--minL 3]        shortest root and shortest form, in notes (2 for small pieces)
//
// It does not write a Crux program yet. It reports a cover and a score.
//
// Score (see the bottom of this comment for the rules, all provisional):
//   - with --surprise 1 (default) a form's credit is its tier weight times the surprise of the
//     notes it covers: -log2 of the chance of that interval run under a first-order Markov
//     model of the piece's own intervals. Common shapes earn little, rare ones a lot.
//     The per-note weights below are then per bit.
//   - a form in the top tier (inversion, retrograde, rotation, uniform timescale) earns 4 per note
//   - identity, transposition, truncation and interval scaling earn 1 per note
//   - a form with e edited notes out of L is multiplied by (1 - 2e/L); the edited notes earn 0
//   - a form that already sounded with the same notes and durations is a repeat: it earns 0
//     and its notes leave the denominator
//   - score = credit / (notes - repeat notes); excess = score - mean score on Markov surrogates
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
await import(path.join(HERE, '..', 'src', 'index.js'));
const golden = globalThis.golden;

const VERSION = '0.1.2'; // raise when the search or the scoring rules change
const W_ELITE = 4, W_BASE = 1, MAX_L = 6, MAX_WIN = 8;
let MIN_L = 3;
const editFactor = (e, L) => Math.max(0, 1 - (2 * e) / L);

// ---------- args ----------
const argv = process.argv.slice(2);
const opt = { surrogates: 5, seed: 1, roots: 3, random: 200, root: [], out: null, top: 15, editFrac: 0.5, keep: 0, rot: 1, surprise: 1, minL: 3, elab: 1, weave: 0, leap: 2, both: 0 };
let file = null;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--root') opt.root.push(argv[++i].split(',').map(Number));
  else if (a.startsWith('--')) opt[a.slice(2)] = isNaN(Number(argv[i + 1])) ? argv[++i] : Number(argv[++i]);
  else file = a;
}
MIN_L = opt.minL;
if (!file) { console.error('usage: node tools/root-first.mjs PROGRAM.crux [options]'); process.exit(1); }

function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// --both K: run this tool twice, surface then woven, and print the two results side by side
if (opt.both) {
  const { spawnSync } = await import('child_process'); const os = await import('os');
  const self = fileURLToPath(import.meta.url); const base = [];
  for (let i = 0; i < argv.length; i++) { if (['--both', '--weave', '--out'].includes(argv[i])) { i++; continue; } base.push(argv[i]); }
  const res = {};
  for (const [name, extra] of [['surface', []], ['woven', ['--weave', String(opt.both)]]]) {
    const tmp = path.join(os.tmpdir(), `root-first-${process.pid}-${name}.json`);
    console.log(`\n================ ${name} reading ================`);
    const r = spawnSync(process.execPath, [self, ...base, ...extra, '--out', tmp], { stdio: 'inherit' });
    if (r.status !== 0) process.exit(r.status || 1);
    res[name] = JSON.parse(fs.readFileSync(tmp, 'utf8'));
  }
  console.log('\n================ both readings ================');
  console.log('reading   roots'.padEnd(64) + 'score   surrogate  spread  excess  coverage');
  for (const name of ['surface', 'woven']) {
    const x = res[name], q = x.setResult;
    console.log((name.padEnd(10) + x.set.map(r => '[' + r.join(',') + ']').join(' + ')).padEnd(64) + `${q.score.toFixed(2).padEnd(8)}${q.surrogate.toFixed(2).padEnd(11)}${q.spread.toFixed(2).padEnd(8)}${q.excess.toFixed(2).padEnd(8)}${(100 * q.coverage).toFixed(0)}%`);
  }
  console.log('The two excess values are not on one scale: surprise is measured on the surface in one and on the streams in the other.');
  if (opt.out) { fs.writeFileSync(opt.out, JSON.stringify(res, null, 1)); console.log('wrote', opt.out); }
  process.exit(0);
}

// ---------- piece ----------
// voices: [{ steps:[], durs:[], rest:[] }]. A piece is cut into segments at rests.
function loadVoices(src) {
  const r = golden.crux_interp(src);
  return r.sections.map(s => s.values.map(p => ({ step: p.step, dur: Math.abs(p.timeScale), rest: p.tag === 'r' })));
}
function makePiece(voices) {
  const segs = []; let N = 0;
  voices.forEach((v, vi) => {
    let t = 0, cur = null;
    v.forEach((p, k) => {
      if (p.rest) { cur = null; } else {
        if (!cur) { cur = { voice: vi, steps: [], durs: [], onsets: [], idx: [] }; segs.push(cur); }
        cur.steps.push(p.step); cur.durs.push(p.dur); cur.onsets.push(p.onset ?? t); cur.idx.push(k); N++;
      }
      t += p.dur;
    });
  });
  const types = {};
  for (let L = MIN_L; L <= MAX_WIN; L++) {
    const m = (types[L] = new Map());
    segs.forEach((s, si) => {
      for (let a = 0; a + L <= s.steps.length; a++) {
        const rel = []; for (let i = 0; i < L; i++) rel.push(s.steps[a + i] - s.steps[a]);
        const key = rel.join(',');
        let t = m.get(key); if (!t) m.set(key, (t = { rel, key, occ: [] }));
        t.occ.push(si, a);
      }
    });
  }
  return { voices, segs, N, types };
}

// first-order Markov model of the piece's intervals: bits(rel) = surprise of an interval run
function makeModel(seqs, counts) {
  const uni = new Map(), bi = new Map(), trans = new Map(), bag = []; let n = 0;
  if (counts) { // a saved model: { uni: { interval: count }, bi: { 'prev>interval': count } }
    for (const [d, c] of Object.entries(counts.uni)) { uni.set(Number(d), c); n += c; for (let i = 0; i < c; i++) bag.push(Number(d)); }
    for (const [k, c] of Object.entries(counts.bi)) { bi.set(k, c); const [prev, d] = k.split('>').map(Number); if (!trans.has(prev)) trans.set(prev, []); const t = trans.get(prev); for (let i = 0; i < c; i++) t.push(d); }
    seqs = [];
  }
  for (const s of seqs) {
    for (let i = 1; i < s.length; i++) { const d = s[i] - s[i - 1]; uni.set(d, (uni.get(d) || 0) + 1); n++; bag.push(d);
      if (i > 1) { const prev = s[i - 1] - s[i - 2], k = prev + '>' + d; bi.set(k, (bi.get(k) || 0) + 1);
        if (!trans.has(prev)) trans.set(prev, []); trans.get(prev).push(d); } } }
  const V = uni.size + 1, pU = d => ((uni.get(d) || 0) + 0.5) / (n + 0.5 * V);
  const cache = new Map();
  const bits = rel => { const key = rel.join(','); let b = cache.get(key); if (b !== undefined) return b;
    b = 0; let prev = null;
    for (let i = 1; i < rel.length; i++) { const d = rel[i] - rel[i - 1];
      const p = prev === null ? pU(d) : ((bi.get(prev + '>' + d) || 0) + pU(d)) / ((uni.get(prev) || 0) + 1);
      b -= Math.log2(p); prev = d; }
    cache.set(key, b); return b; };
  return { bits, trans, uni: bag, notes: n + seqs.length };
}

// first-order Markov surrogate on intervals, per voice; rhythm and rests kept
function surrogate(voices, rand, model) {
  const { trans, uni } = model;
  const seqs = voices.map(v => v.filter(p => !p.rest).map(p => p.step));
  return voices.map((v, vi) => {
    const s = seqs[vi]; const out = []; let k = 0, cur = s[0], prev = null;
    return v.map(p => {
      if (p.rest) return p;
      if (k > 0) {
        let d;
        if (k === 1) d = (opt.corpus || opt.model) ? uni[Math.floor(rand() * uni.length)] : s[1] - s[0];
        else { const bag = trans.get(prev) || uni; d = bag[Math.floor(rand() * bag.length)]; }
        cur += d; prev = d;
      }
      k++;
      return { step: cur, dur: p.dur, rest: false };
    });
  });
}

// weave: one voice -> register streams. Each stream becomes a voice of its own.
function weave(voices, K, maxLeap) {
  const out = [];
  for (const v of voices) {
    const lanes = []; let t = 0;
    for (const p of v) {
      if (!p.rest) {
        let best = -1, bd = Infinity;
        lanes.forEach((l, i) => { const d = Math.abs(p.step - l[l.length - 1].step); if (d < bd) { bd = d; best = i; } });
        if (best < 0 || (bd > maxLeap && lanes.length < K)) { lanes.push([]); best = lanes.length - 1; }
        lanes[best].push({ step: p.step, dur: p.dur, rest: false, onset: t });
      }
      t += p.dur;
    }
    out.push(...lanes);
  }
  return out;
}

// ---------- roots and forms ----------
function makeRoot(steps, refDur, label) {
  const s0 = steps[0]; steps = steps.map(x => x - s0);
  const n = steps.length; const forms = {};
  const add = (st, perm, ops) => {
    const L = st.length; const rel = st.map(x => x - st[0]); const key = rel.join(',');
    const elite = !!(ops.I || ops.R || ops.rot || ops.fill);
    const rank = (elite ? 100 : 0) + (ops.scale !== 1 ? 10 : 0) + (ops.trunc ? 1 : 0) + (ops.I + ops.R + (ops.rot ? 1 : 0)) * 0.1 + (ops.fill ? 0.3 : 0) + (ops.rep ? 0.05 : 0);
    const m = (forms[L] ||= new Map()); const old = m.get(key);
    if (!old || rank < old.rank) m.set(key, { rel, perm, ops, elite, rank, key });
  };
  for (const scale of [1, 2, 0.5, 1.5]) for (const I of [0, 1]) for (const R of [0, 1]) for (let rot = 0; rot < (opt.rot ? n : 1); rot++) {
    let s = steps.map(x => x * scale * (I ? -1 : 1));
    if (s.some(x => !Number.isInteger(x))) continue;
    let perm = steps.map((_, i) => i);
    if (R) { s = s.slice().reverse(); perm = perm.slice().reverse(); }
    if (rot) { s = s.slice(rot).concat(s.slice(0, rot)); perm = perm.slice(rot).concat(perm.slice(0, rot)); }
    const minKeep = Math.max(MIN_L, Math.ceil(n * opt.keep));
    for (let a = 0; a <= n - minKeep; a++) for (let b = 0; a + b <= n - minKeep; b++)
      add(s.slice(a, n - b), perm.slice(a, n - b), { I, R, rot, scale, trunc: a + b > 0 });
  }
  if (opt.elab && n <= 4) {
    const base = []; for (const L in forms) for (const f of forms[L].values()) base.push(f);
    for (const f of base) {
      const m = f.rel.length, gaps = [];
      for (let i = 0; i < m - 1; i++) { const d = f.rel[i + 1] - f.rel[i]; if (Number.isInteger(d) && Math.abs(d) >= 2) gaps.push(i); }
      for (let mask = 0; mask < (1 << gaps.length); mask++) for (let rp = -1; rp < m; rp++) {
        if (mask === 0 && rp === -1) continue;
        const st = [], pm = [];
        for (let i = 0; i < m; i++) {
          st.push(f.rel[i]); pm.push(f.perm[i]);
          if (rp === i) { st.push(f.rel[i]); pm.push(-1); }
          const gi = gaps.indexOf(i);
          if (gi >= 0 && ((mask >> gi) & 1)) { const sg = Math.sign(f.rel[i + 1] - f.rel[i]); for (let x = f.rel[i] + sg; x !== f.rel[i + 1]; x += sg) { st.push(x); pm.push(-1); } }
        }
        if (st.length > MAX_WIN) continue;
        add(st, pm, { ...f.ops, fill: mask ? 1 : 0, rep: rp >= 0 ? 1 : 0 });
      }
    }
  }
  const formList = {}; for (const L in forms) formList[L] = [...forms[L].values()];
  return { steps, refDur: refDur || steps.map(() => 1), forms: formList, label: label || '[' + steps.join(',') + ']' };
}
// one key for a root and its inversion, retrograde and rotations
function orbitKey(rel) {
  const n = rel.length; let best = null;
  for (const I of [1, -1]) for (const R of [0, 1]) for (let rot = 0; rot < n; rot++) {
    let s = rel.map(x => x * I); if (R) s = s.slice().reverse();
    s = s.slice(rot).concat(s.slice(0, rot)); const k = s.map(x => x - s[0]).join(',');
    if (best === null || k < best) best = k;
  }
  return best;
}
function candidates(piece) {
  const seen = new Map();
  for (let L = MIN_L; L <= MAX_L; L++) for (const t of piece.types[L].values()) {
    if (t.rel.every(x => x === 0)) continue;
    const seg = piece.segs[t.occ[0]], a = t.occ[1];
    const onset = seg.onsets[a], k = orbitKey(t.rel);
    const old = seen.get(k);
    if (!old || onset < old.onset) seen.set(k, { rel: t.rel, onset, dur: seg.durs.slice(a, a + L), count: (old ? old.count : 0) + t.occ.length / 2 });
    else old.count += t.occ.length / 2;
  }
  return [...seen.values()].map(c => Object.assign(makeRoot(c.rel, c.dur), { firstOnset: c.onset }));
}

// ---------- match and cover ----------
// For each window type, the best form of the root: fewest edits first, then the simplest derivation.
function matchRoot(root, piece, rootId) {
  const occs = [];
  for (const Ls in root.forms) {
    const L = +Ls, forms = root.forms[L], tmap = piece.types[L]; if (!tmap) continue;
    for (const t of tmap.values()) {
      let best = null;
      for (const f of forms) {
        let cnt = 0, dBest = 0;
        for (let i = 0; i < L; i++) {
          const d = t.rel[i] - f.rel[i]; let c = 0;
          for (let j = 0; j < L; j++) if (t.rel[j] - f.rel[j] === d) c++;
          if (c > cnt) { cnt = c; dBest = d; }
        }
        const e = L - cnt; if (2 * e >= L || e > L * opt.editFrac) continue;
        if (!best || e < best.e || (e === best.e && f.rank < best.f.rank)) best = { f, e, d: dBest };
      }
      if (!best) continue;
      const mask = t.rel.map((x, i) => x - best.f.rel[i] === best.d);
      const bits = bitsOf(t.rel);
      for (let k = 0; k < t.occ.length; k += 2) occs.push({ root: rootId, seg: t.occ[k], start: t.occ[k + 1], L, f: best.f, e: best.e, mask, bits });
    }
  }
  return occs;
}
function weigh(o, piece, roots) {
  const seg = piece.segs[o.seg], ref = roots[o.root].refDur; let ratio = null, uniform = true;
  for (let i = 0; i < o.L; i++) { if (o.f.perm[i] < 0) { uniform = false; break; } const q = seg.durs[o.start + i] / ref[o.f.perm[i]]; if (ratio === null) ratio = q; else if (Math.abs(q - ratio) > 1e-9) uniform = false; }
  o.ts = uniform ? ratio : null;
  o.elite = o.f.elite || (uniform && Math.abs(ratio - 1) > 1e-9);
  o.perNote = (o.elite ? W_ELITE : W_BASE) * editFactor(o.e, o.L);
  o.w = opt.surprise ? (o.elite ? W_ELITE : W_BASE) * editFactor(o.e, o.L) * o.bits : o.perNote * (o.L - o.e);
}
function cover(piece, roots, occLists) {
  const bySeg = piece.segs.map(() => []);
  for (const list of occLists) for (const o of list) { if (o.w === undefined) weigh(o, piece, roots); bySeg[o.seg].push(o); }
  const chosen = [];
  piece.segs.forEach((seg, si) => {
    const n = seg.steps.length, ends = Array.from({ length: n + 1 }, () => []);
    for (const o of bySeg[si]) ends[o.start + o.L].push(o);
    const best = new Float64Array(n + 1), pick = new Array(n + 1).fill(null);
    for (let i = 1; i <= n; i++) {
      best[i] = best[i - 1];
      for (const o of ends[i]) { const v = best[o.start] + o.w + 1e-6 * o.L; if (v > best[i]) { best[i] = v; pick[i] = o; } }
    }
    for (let i = n; i > 0;) { const o = pick[i]; if (o) { chosen.push(o); i = o.start; } else i--; }
  });
  // repeats, in the order the notes sound
  chosen.sort((a, b) => piece.segs[a.seg].onsets[a.start] - piece.segs[b.seg].onsets[b.start] || a.seg - b.seg);
  const seen = new Set(); let credit = 0, repeatNotes = 0, covered = 0, edited = 0, eliteNotes = 0, baseNotes = 0;
  const perRoot = roots.map(() => ({ credit: 0, notes: 0, forms: 0, repeats: 0 }));
  const ops = { fill: 0, repeatedNote: 0, truncation: 0, scale: 0, inversion: 0, retrograde: 0, rotation: 0, timescale: 0, edited: 0 };
  // profile: where the credit comes from. kinds are exclusive, transforms are not.
  //   return    = the same root at the same pitches as an earlier form, with another rhythm
  //   top       = a top-tier form (inversion, retrograde, rotation, fill, timescale)
  //   statement = the first plain statement of a root
  //   second    = the rest (transposition, truncation, interval scaling, a repeated note)
  const mk = () => ({ forms: 0, notes: 0, credit: 0 });
  const prof = { kinds: { return: mk(), top: mk(), statement: mk(), second: mk() },
    transforms: { inversion: mk(), retrograde: mk(), rotation: mk(), fill: mk(), timescale: mk(), truncation: mk(), scale: mk(), repeatedNote: mk(), edited: mk() } };
  const pitchSeen = new Set(), stated = new Set();
  const bump = (b, o) => { b.forms++; b.notes += o.L - o.e; b.credit += o.w; };
  for (const o of chosen) {
    const seg = piece.segs[o.seg];
    const pk = o.root + '|' + seg.steps.slice(o.start, o.start + o.L).join(',');
    const key = pk + '|' + seg.durs.slice(o.start, o.start + o.L).join(',');
    o.repeat = seen.has(key); seen.add(key);
    const isReturn = pitchSeen.has(pk); pitchSeen.add(pk);
    if (o.repeat) { repeatNotes += o.L; perRoot[o.root].repeats++; continue; }
    credit += o.w; covered += o.L - o.e; edited += o.e;
    if (o.elite) eliteNotes += o.L - o.e; else baseNotes += o.L - o.e;
    perRoot[o.root].credit += o.w; perRoot[o.root].notes += o.L - o.e; perRoot[o.root].forms++;
    const p = o.f.ops; const tsNew = o.ts !== null && Math.abs(o.ts - 1) > 1e-9;
    if (p.I) ops.inversion++; if (p.R) ops.retrograde++; if (p.rot) ops.rotation++; if (tsNew) ops.timescale++;
    if (p.fill) ops.fill++; if (p.rep) ops.repeatedNote++; if (p.trunc) ops.truncation++; if (p.scale !== 1) ops.scale++; if (o.e) ops.edited++;
    const plain = !o.elite && !p.trunc && p.scale === 1 && !p.rep && !o.e;
    const kind = isReturn ? 'return' : o.elite ? 'top' : plain && !stated.has(o.root) ? 'statement' : 'second';
    if (plain) stated.add(o.root);
    bump(prof.kinds[kind], o);
    const T = prof.transforms;
    if (p.I) bump(T.inversion, o); if (p.R) bump(T.retrograde, o); if (p.rot) bump(T.rotation, o); if (p.fill) bump(T.fill, o); if (tsNew) bump(T.timescale, o);
    if (p.trunc) bump(T.truncation, o); if (p.scale !== 1) bump(T.scale, o); if (p.rep) bump(T.repeatedNote, o); if (o.e) bump(T.edited, o);
  }
  // longest run of notes covered by forms (repeats included) inside one segment
  let longest = 0;
  piece.segs.forEach((seg, si) => {
    const c = new Uint8Array(seg.steps.length);
    for (const o of chosen) if (o.seg === si) c.fill(1, o.start, o.start + o.L);
    let run = 0; for (const x of c) { run = x ? run + 1 : 0; if (run > longest) longest = run; }
  });
  const nEff = piece.N - repeatNotes;
  prof.forms = chosen.filter(o => !o.repeat).length; prof.nEff = nEff;
  return { profile: prof, score: credit / nEff, credit, nEff, repeatNotes, coverage: covered / nEff, covered, edited, eliteNotes, baseNotes, longest, forms: chosen.length, perRoot, ops, chosen };
}

// ---------- run ----------
const src = fs.readFileSync(file, 'utf8');
const voices = loadVoices(src);
const view = v => (opt.weave ? weave(v, opt.weave, opt.leap) : v);
const real = makePiece(view(voices));
// the null model: the piece's own intervals, or with --corpus the melodies of a corpus file
const YAML = opt.corpus ? (await import('yaml')).default : null;
function corpusSeqs(f) {
  const out = [];
  for (const m of YAML.parse(fs.readFileSync(f, 'utf8')).melodies || []) {
    try { for (const sec of golden.crux_interp(m.crux).sections) out.push(sec.values.filter(p => p.tag !== 'r').map(p => p.step)); } catch (e) { console.error('corpus: skipped', m.id, e.message.split('\n')[0]); }
  }
  return out;
}
const model = opt.model ? makeModel([], JSON.parse(fs.readFileSync(opt.model, 'utf8')))
  : makeModel(opt.corpus ? corpusSeqs(opt.corpus) : voices.map(v => v.filter(p => !p.rest).map(p => p.step)));
let bitsOf = model.bits;
const rand = rng(opt.seed);
const surrVoices = Array.from({ length: opt.surrogates }, () => view(surrogate(voices, rand, model)));
// with --weave the surprise of a form is its rarity in the streams of the surrogates, so that the
// piece and its surrogates are weighed by the same chance model
if (opt.weave && opt.surrogates) bitsOf = makeModel(surrVoices.flat().map(v => v.map(p => p.step))).bits;
const surr = surrVoices.map(makePiece);
const pieces = [real, ...surr];

function evalRoots(roots) { // roots: array -> {real, surrMean, excess}
  const res = pieces.map(p => cover(p, roots, roots.map((r, i) => matchRoot(r, p, i))));
  const sm = res.slice(1).reduce((a, r) => a + r.score, 0) / Math.max(1, surr.length);
  const sd = Math.sqrt(res.slice(1).reduce((a, r) => a + (r.score - sm) ** 2, 0) / Math.max(1, surr.length - 1));
  // rates per kind and per transform, for the piece and as a mean over the surrogates:
  //   formShare = share of the non-repeat forms, noteRate = notes in such forms per note, creditRate = credit per note
  const rates = P => { const out = {}; for (const grp of ['kinds', 'transforms']) { out[grp] = {}; for (const [k, b] of Object.entries(P[grp])) out[grp][k] = { formShare: P.forms ? b.forms / P.forms : 0, noteRate: b.notes / P.nEff, creditRate: b.credit / P.nEff }; } return out; };
  const realRates = rates(res[0].profile), surrRates = res.slice(1).map(r => rates(r.profile)), meanRates = {};
  for (const grp of ['kinds', 'transforms']) { meanRates[grp] = {}; for (const k of Object.keys(realRates[grp])) { meanRates[grp][k] = {}; for (const f of ['formShare', 'noteRate', 'creditRate']) meanRates[grp][k][f] = surrRates.length ? surrRates.reduce((a, r) => a + r[grp][k][f], 0) / surrRates.length : 0; } }
  return { profile: { piece: realRates, surrogate: meanRates, pieceForms: res[0].profile.forms }, real: res[0], surrMean: sm, surrSd: sd, excess: res[0].score - sm, surrCoverage: res.slice(1).reduce((a, r) => a + r.coverage, 0) / Math.max(1, surr.length) };
}
const fmt = x => x.toFixed(3);
const line = (r, ev) => `${r.label.padEnd(22)} score ${fmt(ev.real.score)}  surrogate ${fmt(ev.surrMean)}  excess ${fmt(ev.excess)}  coverage ${(100 * ev.real.coverage).toFixed(0)}% (surr ${(100 * ev.surrCoverage).toFixed(0)}%)  longest run ${ev.real.longest}`;

console.log(`root-first ${VERSION}`);
console.log(`${path.basename(file)}: ${real.N} notes, ${voices.length} voices, ${opt.surrogates} Markov surrogates, seed ${opt.seed}, null model from ${opt.model ? path.basename(opt.model) : opt.corpus ? path.basename(opt.corpus) + ' (' + model.notes + ' notes)' : 'the piece'}`);
if (opt.weave) view(voices).forEach((l, i) => console.log(`  stream ${i + 1}: ${l.length} notes: ${l.slice(0, 16).map(p => p.step).join(' ')}${l.length > 16 ? ' ...' : ''}`));
const t0 = Date.now();
const cands = candidates(real);
const solo = cands.map(r => ({ r, ev: evalRoots([r]) }));
solo.sort((a, b) => b.ev.excess - a.ev.excess);
if (!solo.length) {
  // nothing to search: one repeated pitch, or no run of MIN_L notes between rests
  console.log('no candidate root: the piece has no run of notes with a changing pitch');
  if (opt.out) fs.writeFileSync(opt.out, JSON.stringify({ tool: 'root-first', version: VERSION, file, notes: real.N, options: opt, noRoot: true, solo: [], set: [], setResult: null }, null, 1));
  process.exit(0);
}
console.log(`${cands.length} candidate roots (windows of ${MIN_L} to ${MAX_L} notes, one per orbit), ${((Date.now() - t0) / 1000).toFixed(0)} s`);
console.log(`\nTop ${opt.top} single roots by excess`);
solo.slice(0, opt.top).forEach((x, i) => console.log(String(i + 1).padStart(3), line(x.r, x.ev)));

const named = opt.root.map(st => makeRoot(st));
if (named.length) {
  console.log('\nNamed roots');
  for (const r of named) {
    const ev = evalRoots([r]); const k = orbitKey(r.steps);
    const rank = solo.findIndex(x => orbitKey(x.r.steps) === k);
    console.log('   ', line(r, ev), rank >= 0 ? ` rank ${rank + 1} of ${solo.length}` : ' (not a candidate)');
  }
  if (named.length > 1) { const ev = evalRoots(named); console.log('    together:', line({ label: named.map(r => r.label).join(' + ') }, ev)); }
}

// random roots of four notes drawn from the piece's interval mix
let randomEx = [];
if (opt.random) {
  const ints = []; for (const s of real.segs) for (let i = 1; i < s.steps.length; i++) ints.push(s.steps[i] - s.steps[i - 1]);
  for (let k = 0; k < opt.random; k++) {
    const st = [0]; for (let i = 0; i < 3; i++) st.push(st[i] + ints[Math.floor(rand() * ints.length)]);
    if (st.every(x => x === 0)) continue;
    randomEx.push(evalRoots([makeRoot(st)]).excess);
  }
  randomEx.sort((a, b) => a - b);
  const q = p => randomEx[Math.min(randomEx.length - 1, Math.floor(p * randomEx.length))];
  console.log(`\nRandom four-note roots (${randomEx.length}): excess median ${fmt(q(0.5))}, 95th ${fmt(q(0.95))}, max ${fmt(randomEx[randomEx.length - 1])}`);
}

// greedy root set
const set = [solo[0].r]; let cur = solo[0].ev; const steps = [{ label: solo[0].r.label, excess: cur.excess }];
const pool = solo.slice(1, 41).map(x => x.r);
while (set.length < opt.roots) {
  let best = null;
  for (const r of pool) { if (set.includes(r)) continue; const ev = evalRoots([...set, r]); if (!best || ev.excess > best.ev.excess) best = { r, ev }; }
  if (!best || best.ev.excess - cur.excess < 0.02) break;
  set.push(best.r); cur = best.ev; steps.push({ label: best.r.label, excess: cur.excess });
}
console.log(`\nRoot set (greedy, stops when a root adds less than 0.02)`);
steps.forEach((s, i) => console.log(`   ${i + 1}. ${s.label}  excess with this root ${fmt(s.excess)}`));
const R = cur.real;
console.log(`   score ${fmt(R.score)} (surrogate ${fmt(cur.surrMean)} sd ${fmt(cur.surrSd)}), coverage ${(100 * R.coverage).toFixed(0)}% of ${R.nEff} notes after ${R.repeatNotes} repeat notes removed`);
console.log(`   top-tier notes ${R.eliteNotes}, second-tier notes ${R.baseNotes}, edited notes ${R.edited}, forms ${R.forms}, longest run ${R.longest}`);
console.log(`   forms using: ` + Object.entries(R.ops).map(([k, v]) => `${k} ${v}`).join(', '));
R.perRoot.forEach((p, i) => console.log(`   ${set[i].label}: ${p.forms} forms, ${p.notes} notes, ${p.repeats} repeats, share of credit ${(100 * p.credit / R.credit).toFixed(0)}%`));

if (opt.out) {
  const slim = ev => ({ score: ev.real.score, surrogate: ev.surrMean, spread: ev.surrSd, excess: ev.excess, coverage: ev.real.coverage, longest: ev.real.longest });
  fs.writeFileSync(opt.out, JSON.stringify({ tool: 'root-first', version: VERSION, file, notes: real.N, options: opt, solo: solo.map(x => ({ root: x.r.steps, ...slim(x.ev) })), randomExcess: randomEx,
    set: set.map(r => r.steps), setResult: { ...slim(cur), profile: cur.profile, ops: R.ops, perRoot: R.perRoot,
      cover: R.chosen.map(o => ({ root: o.root, voice: real.segs[o.seg].voice, onset: real.segs[o.seg].onsets[o.start], notes: o.L, edits: o.e, ops: o.f.ops, timescale: o.ts, repeat: o.repeat })) } }, null, 1));
  console.log('\nwrote', opt.out);
}
