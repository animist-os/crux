#!/usr/bin/env node
// Sparks (prototype): where does a line follow a short motif with forms of that motif?
//
//   node tools/sparks.mjs LINES.json [--out OUT.json] [--scrambles 300] [--seed 1]
//        [--minL 3] [--maxL 8] [--top 20]
//        [--plain 1]   one operator in a form (a trim is still allowed)
//        [--anchor 1]  only chains that begin at the first note
//        [--gap 0]     connecting notes allowed between two forms. They stay literal
//   node tools/sparks.mjs --openings KERN_DIR... --write LINES.json
//
// LINES.json is [{ id, steps: [scale steps] }]. --openings makes such a file from **kern scores:
// the voice that starts alone, up to the entry of the second voice (at least 8 notes, at most 24).
// Durations are dropped and repeated neighbours become one note.
//
// It is a reverse dictionary. A motif (a run of 3 to 8 notes of the line) is put through the small
// set of operators below, and the results are the keys of a table. The notes before and after the
// motif are then looked up in the table, so that the motif and its forms make one chain. With --gap
// a few connecting notes may stand between two forms.
//
// IDEAS holds Andy's gut-level numbers of 2026-12-23, as a rough order and not as data. `stretch`
// has no number from him. The value of a chain is its best idea, half of each other idea, and a
// little for each derived note, less a little for each
// extra operator in one form, times the face of the motif. The scrambles say how often the same
// intervals in a random order give a chain at least as good.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VERSION = '0.2.0';
export const IDEAS = { again: 2, move: 3, sequence: 8, rotate: 7, invert: 9, reverse: 9, stretch: 9, elide: 10, squash: 16 };
const TRIM = 0.8;       // a form that lost a note
const PER_NOTE = 0.25;  // for each derived note
const EXTRA = 1.5;      // taken off for each operator after the first in one form, a trim too
const LOOSE = 1;        // taken off for each connecting note
const MIN_FORM = 3;

// As Golden plays a fractional step: a fraction up to a half goes down.
export const snap = x => { const f = Math.floor(x + 1e-9); return x - f <= 0.5 + 1e-9 ? f : f + 1; };
const rel = s => s.map(x => x - s[0]);
const signs = s => s.slice(1).map((x, i) => Math.sign(x - s[i])).join('');

/** The forms of a motif (first step 0): Map from the relative steps to the plainest way to make them. */
export function formsOf(motif, { plain = false, rotate = true } = {}) {
  const table = new Map();
  const add = (steps, text, ideas) => {
    if (plain && ideas.length > 1) return;
    const put = (s, t, trimmed) => {
      if (s.length < MIN_FORM) return;
      const key = rel(s).join(',');
      const cost = ideas.reduce((n, i) => n + IDEAS[i], 0) + (trimmed ? 0.5 : 0);
      const old = table.get(key);
      if (!old || cost < old.cost) table.set(key, { len: s.length, first: s[0], text: t, ideas, trimmed, cost });
    };
    put(steps, text, false);
    put(steps.slice(0, -1), `(${text}) \\ 1`, true);
    put(steps.slice(1), `(${text}) \\ -1`, true);
  };
  const sizes = [[1, null, 'n'], [0.49, 'squash', 'n ^ 0.49'], [1.49, 'stretch', 'n ^ 1.49'], [2, 'stretch', 'n ^ 2']];
  for (const [k, idea, text] of sizes) {
    const s = motif.map(x => snap(x * k));
    if (idea && signs(s) !== signs(motif)) continue; // a new size keeps the contour
    const own = idea ? [idea] : [];
    const inv = s.map(x => -x + 0), back = s.slice().reverse();
    add(s, text, own);
    add(inv, `(${text}) ^ -1`, [...own, 'invert']);
    add(back, `(${text}) rev`, [...own, 'reverse']);
    add(inv.slice().reverse(), `((${text}) ^ -1) rev`, [...own, 'invert', 'reverse']);
  }
  for (let r = 1; rotate && r < motif.length; r++) add([...motif.slice(r), ...motif.slice(0, r)], `n ~ ${r}`, ['rotate']);
  return table;
}

/** How much shape a motif has, 0 to 1: a scale run or two alternating notes has little. */
export function face(motif) {
  const iv = motif.slice(1).map((x, i) => x - motif[i]);
  const kinds = new Set(iv).size, turns = iv.slice(1).filter((x, i) => Math.sign(x) !== Math.sign(iv[i])).length;
  if (kinds === 1 || new Set(motif).size < 3) return 0.3;
  let f = motif.length === 3 ? 0.7 : 1;
  if (!turns && iv.every(x => Math.abs(x) <= 1)) f *= 0.5;
  if (iv.every(x => Math.abs(x) === 1)) f *= 0.7;
  return f;
}

function valueOf(ideas, notes, extra, faceOf) {
  const v = [...ideas].map(([i, w]) => IDEAS[i] * w).sort((a, b) => b - a);
  if (!v.length) return 0;
  return faceOf * (v[0] + v.slice(1).reduce((n, x) => n + x / 2, 0) + PER_NOTE * notes - EXTRA * extra);
}

/** The best chain of one line, or null. With `keep`, a list of the best chains, one for each motif place and set of ideas. */
export function bestChain(steps, { minL = 3, maxL = 8, plain = false, anchor = false, gap = 0, keep = 0 } = {}) {
  let best = null; const kept = new Map();
  const n = steps.length;
  const keys = new Map(); // start -> [ [len, key] ]
  for (let a = 0; a < n; a++) {
    const list = [];
    for (let L = MIN_FORM; L <= maxL && a + L <= n; L++) list.push([L, rel(steps.slice(a, a + L)).join(',')]);
    keys.set(a, list);
  }
  const cache = new Map();
  for (let L = minL; L <= maxL; L++) for (let a = 0; a + L <= n; a++) {
    const motif = rel(steps.slice(a, a + L)), mk = motif.join(',');
    const f = face(motif);
    let table = cache.get(mk); if (!table) cache.set(mk, (table = formsOf(motif, { plain })));
    const at = Array.from({ length: n }, (_, p) => keys.get(p).filter(([, k]) => table.has(k)).map(([len, k]) => ({ start: p, len, form: table.get(k) })));
    // Chains to the right of the motif and to its left. A beam keeps this small.
    const grow = (from, right) => {
      const done = [{ links: [], pos: from }]; let open = done.slice();
      while (open.length) {
        const next = [];
        for (const c of open) {
          const links = [];
          for (let g = 0; g <= gap; g++) links.push(...(right ? (at[c.pos + g] || []) : at.flatMap(x => x.filter(h => h.start + h.len === c.pos - g))));
          for (const h of links) next.push({ links: right ? [...c.links, h] : [h, ...c.links], pos: right ? h.start + h.len : h.start });
        }
        next.sort((x, y) => score(y.links) - score(x.links));
        open = next.slice(0, 60); done.push(...open);
      }
      return done.sort((x, y) => score(y.links) - score(x.links)).slice(0, 25);
    };
    const describe = links => {
      const ideas = new Map(); let notes = 0, extra = 0;
      const plain = [{ start: a, k: 0 }];
      for (const h of links) {
        const k = steps[h.start] - h.form.first - steps[a];
        notes += h.len; extra += Math.max(0, h.form.ideas.length + (h.form.trimmed ? 1 : 0) - 1);
        const list = h.form.ideas.length ? h.form.ideas : [k === 0 ? 'again' : 'move'];
        if (!h.form.ideas.length && !h.form.trimmed) plain.push({ start: h.start, k });
        for (const i of list) ideas.set(i, Math.max(ideas.get(i) || 0, h.form.trimmed ? TRIM : 1));
      }
      plain.sort((x, y) => x.start - y.start);
      for (let i = 2; i < plain.length; i++) {
        const d = plain[i].k - plain[i - 1].k;
        if (d !== 0 && d === plain[i - 1].k - plain[i - 2].k && plain[i].start - plain[i - 1].start === L && plain[i - 1].start - plain[i - 2].start === L) ideas.set('sequence', 1);
      }
      if (ideas.has('sequence')) ideas.delete('move');
      const spots = [...links.map(h => [h.start, h.len]), [a, L]].sort((x, y) => x[0] - y[0]);
      const loose = spots.slice(1).reduce((m, x, i) => m + x[0] - spots[i][0] - spots[i][1], 0);
      return { ideas, notes, extra, loose };
    };
    const score = links => { const d = describe(links); return valueOf(d.ideas, d.notes, d.extra, f) - LOOSE * d.loose; };
    const R = grow(a + L, true), Q = grow(a, false);
    for (const r of R) for (const q of Q) {
      const links = [...q.links, ...r.links]; if (!links.length) continue;
      const d = describe(links), value = valueOf(d.ideas, d.notes, d.extra, f) - LOOSE * d.loose;
      const from = q.pos, to = r.pos;
      if (anchor && from !== 0) continue;
      const slot = keep ? `${mk}|${[...d.ideas.keys()].sort()}` : '';
      const old = keep ? kept.get(slot) : best;
      if (!old || value > old.value + 1e-9 || (value > old.value - 1e-9 && to - from > old.to - old.from)) {
        best = { value, motif, at: a, from, to, face: f, ideas: [...d.ideas.keys()], links: links.map(h => ({ start: h.start, len: h.len, text: h.form.text, k: steps[h.start] - h.form.first - steps[a], trimmed: h.form.trimmed, ideas: h.form.ideas })), loose: d.loose };
        if (keep) kept.set(slot, best);
      }
    }
  }
  return keep ? [...kept.values()].sort((x, y) => y.value - x.value).slice(0, keep) : best;
}

/** The chain as Crux text. It plays steps from..to when each step is snapped. */
export function chainText(steps, c) {
  const parts = [...c.links.map(h => ({ start: h.start, t: h.text === 'n' ? 'n' : `(${h.text})`, k: h.k })), { start: c.at, t: 'n', k: 0 }].sort((x, y) => x.start - y.start);
  const base = steps[c.at];
  const spots = [...c.links.map(h => [h.start, h.len]), [c.at, c.motif.length]].sort((x, y) => x[0] - y[0]);
  return `n = [${c.motif.join(', ')}]\n` + parts.map((p, i) => {
    const end = i ? spots[i - 1][0] + spots[i - 1][1] : p.start;
    const loose = end < p.start ? `[${steps.slice(end, p.start).join(', ')}], ` : '';
    return loose + (p.k + base ? `${p.t} * ${p.k + base}` : p.t);
  }).join(', ');
}

export const merge = s => s.filter((x, i) => i === 0 || x !== s[i - 1]);
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function scramble(steps, rand) {
  const iv = steps.slice(1).map((x, i) => x - steps[i]);
  for (let i = iv.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [iv[i], iv[j]] = [iv[j], iv[i]]; }
  const out = [steps[0]]; for (const d of iv) out.push(out[out.length - 1] + d);
  return out;
}

async function openings(dirs) {
  const { parseKernFile } = await import('./survey-kern.js');
  const out = [];
  for (const dir of dirs) for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.krn')).sort()) {
    let k, keyless = false;
    try { k = parseKernFile(path.join(dir, f)); } catch (e) {
      if (e.message !== 'no key') throw e;
      // Step 0 is C. That moves every step by the same amount.
      const tmp = path.join(os.tmpdir(), f), text = fs.readFileSync(path.join(dir, f), 'utf8');
      fs.writeFileSync(tmp, text.replace(/^\*\*.*$/m, m => `${m}\n${m.split('\t').map(x => (x === '**kern' ? '*C:' : '*')).join('\t')}`));
      k = parseKernFile(tmp); keyless = true;
    }
    const voices = k.voicesInt.map(v => { let t = 0; return v.flatMap(p => { const s = t; t += p.timeScale; return p.tag === 'r' ? [] : [{ t: s, step: p.step }]; }); }).filter(v => v.length);
    // Of voices that start together, the highest one.
    voices.sort((a, b) => a[0].t - b[0].t || b[0].step - a[0].step);
    const entry = voices[1] ? voices[1][0].t : Infinity;
    const alone = voices[0].filter(n => n.t <= entry + 1e-9).length;
    const together = alone < 8;
    const steps = merge(voices[0].slice(0, together ? 16 : Math.min(alone, 24)).map(n => n.step));
    out.push({ id: f.replace('.krn', ''), steps, together, keyless });
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2), opt = { scrambles: 300, seed: 1, minL: 3, maxL: 8, top: 20 }, files = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--openings') opt.openings = true;
    else if (argv[i].startsWith('--')) { const v = argv[++i]; opt[argv[i - 1].slice(2)] = isNaN(Number(v)) ? v : Number(v); }
    else files.push(argv[i]);
  }
  if (!files.length) { console.error('Usage: node tools/sparks.mjs LINES.json | --openings KERN_DIR... --write LINES.json'); process.exit(2); }
  if (opt.openings) {
    const lines = await openings(files); fs.writeFileSync(opt.write, JSON.stringify(lines)); console.log(`${lines.length} openings -> ${opt.write}`);
  } else {
    await import('../src/index.js');
    const lines = JSON.parse(fs.readFileSync(files[0], 'utf8')), rows = [];
    for (const line of lines) {
      const c = bestChain(line.steps, opt); const rand = rng(opt.seed);
      const nulls = Array.from({ length: opt.scrambles }, () => bestChain(scramble(line.steps, rand), opt)?.value ?? 0);
      const value = c ? c.value : 0;
      const row = { id: line.id, notes: line.steps.length, steps: line.steps, together: line.together, value, asGood: nulls.filter(x => x >= value - 1e-9).length / Math.max(1, nulls.length), chance: nulls.reduce((a, b) => a + b, 0) / Math.max(1, nulls.length) };
      if (c) {
        row.chain = c; row.crux = chainText(line.steps, c);
        const played = golden.crux_interp(row.crux).sections[0].values.map(p => snap(p.step));
        row.verified = played.join() === line.steps.slice(c.from, c.to).join();
      }
      rows.push(row);
    }
    rows.sort((a, b) => b.value - a.value);
    if (opt.out) fs.writeFileSync(opt.out, JSON.stringify({ tool: 'sparks', version: VERSION, options: opt, rows }, null, 1));
    const mean = f => rows.reduce((n, r) => n + f(r), 0) / rows.length;
    console.log(`${rows.length} lines. mean value ${mean(r => r.value).toFixed(2)}, scrambled ${mean(r => r.chance).toFixed(2)}. ${rows.filter(r => r.asGood <= 0.05).length} lines beat 95% of their scrambles. not verified: ${rows.filter(r => r.chain && !r.verified).map(r => r.id).join(' ') || 'none'}`);
    for (const r of rows.slice(0, opt.top)) console.log(`${r.id}  value ${r.value.toFixed(1)}  as good by chance ${(100 * r.asGood).toFixed(0)}%  notes ${r.chain ? `${r.chain.from + 1}-${r.chain.to}` : '-'} of ${r.notes}  [${r.chain?.ideas.join(', ') ?? ''}]\n   ${r.steps.join(' ')}\n   ${(r.crux || '').replace('\n', '\n   ')}`);
  }
}
