#!/usr/bin/env node
// Peel (prototype): find a slow voice hidden in one line, lift it out, and look at what is left.
//
//   node tools/peel.mjs LINES.json [--out OUT.json] [--scrambles 500] [--seed 1] [--minSlots 3] [--top 20]
//        [--turns 1] [--skips 1] [--ends 1] [--least 2]   loosen the slow voice (see slowVoices)
//   node tools/peel.mjs --openings KERN_DIR... --write LINES.json
//
// LINES.json is [{ id, notes: [[onset, step], ...] }], onsets in quarter notes. --openings takes the
// voice that starts alone, up to the entry of the second voice.
//
// The slow voice is constrained before anything is explained. In the strict setting it has one note every P quarters, with
// no slot empty, from its first note (inside the first period) to the end of the line. Each note is
// one step from the last, always the same way. What stands between two slots is a cell. The cells are
// then compared: the same figure moved, inverted, reversed or squashed, with at most one note changed.
// When the cells move along with the slow voice, the line is a plain sequence. When they do not, it
// is two voices. The scrambles keep the rhythm and put the intervals in a random order.
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formsOf, scramble } from './sparks.mjs';

export const VERSION = '0.2.0';
const PERIODS = [0.5, 1, 1.5, 2, 3, 4, 6, 8];
const TURN = 0.5; // taken off for each hold or turn back
const SKIP = 1;   // and for each empty slot

/**
 * Every slow voice of a line: [{ period, slots: [note index], steps, dir, turns, skips }].
 * The strict voice always steps the same way, fills each slot and lasts from the first period to the end.
 *   turns  it may hold or turn back (it still moves by one step at most, and moves at least twice)
 *   skips  how many slots may be empty. A slot next to an empty one is never empty
 *   ends   it may begin late or stop early
 * `least` is the least number of notes between two slots, on average.
 */
export function slowVoices(notes, { minSlots = 3, turns = 0, skips = 0, ends = 0, least = 0, still = false } = {}) {
  const out = [], end = notes.at(-1)[0], at = new Map(notes.map((n, i) => [Math.round(n[0] * 960), i]));
  for (const P of PERIODS) for (let i = 0; i < notes.length; i++) {
    if (!ends && notes[i][0] >= notes[0][0] + P - 1e-6) break;
    const slots = [i]; let dir = 0, moves = 0, turned = 0, skipped = 0, gap = false, whole = true;
    for (let t = notes[i][0] + P; t <= end + 1e-6; t += P) {
      const k = at.get(Math.round(t * 960));
      const d = k === undefined ? null : notes[k][1] - notes[slots.at(-1)][1];
      const good = d !== null && Math.abs(d) <= 1 && (turns || (d !== 0 && (!dir || d === dir)));
      if (!good) {
        // An empty slot, or one whose note is not a step away: the slow voice is silent there.
        if (skipped < skips && !gap) { skipped++; gap = true; continue; }
        whole = false; break;
      }
      gap = false;
      if (d === 0) turned++; else { if (dir && d !== dir) turned++; dir = d; moves++; }
      slots.push(k);
    }
    if (gap) skipped--; // an empty slot at the end is the end
    if (!ends && (!whole || gap)) continue;
    if (slots.length < minSlots || (!still && moves < 2)) continue;
    const between = slots.at(-1) - slots[0] - (slots.length - 1);
    if (between === 0 || between < least * (slots.length - 1)) continue;
    const steps = slots.map(k => notes[k][1]);
    out.push({ period: P, slots, steps, dir: moves ? Math.sign(steps.at(-1) - steps[0]) || dir : 0, turned, skipped });
  }
  return out;
}

/** How cell b comes from cell a: { how, edits, move } or null. */
export function relate(a, b) {
  if (a.length < 3 || b.length < 3) return null;
  const rel = s => s.map(x => x - s[0]);
  let best = null;
  if (a.length === b.length) for (const f of formsOf(rel(a), { plain: true, rotate: false }).entries()) {
    const [key, form] = f; if (form.len !== a.length || form.trimmed) continue;
    const s = key.split(',').map(Number);
    // The offset that most notes agree on.
    const offs = b.map((x, i) => x - s[i]), counts = new Map(); for (const o of offs) counts.set(o, (counts.get(o) || 0) + 1);
    const [o, n] = [...counts].sort((x, y) => y[1] - x[1])[0], edits = b.length - n;
    if (edits > (b.length >= 4 ? 1 : 0)) continue;
    const how = form.ideas[0] ?? 'same', rank = edits * 10 + (how === 'same' ? 0 : 1);
    if (!best || rank < best.rank) best = { how, edits, move: o - a[0], rank };
  }
  return best;
}

/**
 * Elisions between voices: one note that ends two voices at once. A slow voice of 3 or more notes comes
 * to note `at` from one side. From the other side a run of `run` or more notes comes to it by step, with
 * no slow note in it. [{ at, period, slow: [index], run: [index] }], the longest for each place.
 */
export function meetings(notes, { run = 3, least = 2 } = {}) {
  const best = new Map();
  for (const v of slowVoices(notes, { least, ends: 1, minSlots: 3 })) for (let j = 2; j < v.slots.length; j++) {
    const k = v.slots[j], own = new Set(v.slots), line = [k];
    for (let i = k - 1; i >= 0; i--) {
      if (own.has(i)) continue;
      if (notes[i][1] - notes[line.at(-1)][1] !== v.dir) break; // it comes from beyond the slow voice's goal
      line.push(i);
    }
    if (line.length < run + 1) continue;
    // The two voices sound together: the run starts after the slow voice does.
    if (line.at(-1) < v.slots[0]) line.length = line.findIndex(i => i < v.slots[0]);
    if (line.length < run + 1) continue;
    const m = { at: k, period: v.period, slow: v.slots.slice(0, j + 1), run: line.reverse() };
    const size = x => x.slow.length + x.run.length, old = best.get(k);
    if (!old || size(m) > size(old)) best.set(k, m);
  }
  return [...best.values()].sort((a, b) => a.at - b.at);
}

/** The other slow voices that sound with a voice: the same slots' period, at another place in it. A held note counts. */
export function companions(notes, voice, opt = {}) {
  const from = notes[voice.slots[0]][0], to = notes[voice.slots.at(-1)][0];
  return slowVoices(notes, { ...opt, turns: 1, ends: 1, still: true, minSlots: voice.slots.length - 1 })
    .filter(v => v.period === voice.period && v.slots[0] !== voice.slots[0] && Math.abs(notes[v.slots[0]][0] - from) < voice.period && notes[v.slots.at(-1)][0] > to - voice.period
      && (v.slots[0] > voice.slots[0] ? v.slots.length <= voice.slots.length : true))
    .map(v => ({ after: notes[v.slots[0]][0] - from, steps: v.steps }));
}

/** The best reading of a line: its slow voice, the cells and how each cell comes from an earlier one. */
export function peel(notes, opt = {}) {
  let best = null;
  for (const v of slowVoices(notes, opt)) {
    const cells = []; let from = 0;
    for (const k of [...v.slots, notes.length]) { cells.push(notes.slice(from, k).map(n => n[1])); from = k + 1; }
    const links = [];
    for (let j = 1; j < cells.length; j++) {
      let link = null;
      for (let i = j - 1; i >= 0; i--) { const r = relate(cells[i], cells[j]); if (r && (!link || r.rank < link.rank)) link = { from: i, to: j, ...r }; }
      if (link) links.push(link);
    }
    // A plain sequence: every related cell is the same figure and moves with the slow voice.
    const together = links.length > 0 && links.every(l => l.how === 'same' && l.edits === 0 && l.move === (l.to - l.from) * v.dir);
    const inner = cells.filter(c => c.length >= 3).length;
    const value = v.steps.length - TURN * v.turned - SKIP * v.skipped + 2 * links.length;
    if (!best || value > best.value) best = { ...v, cells, links, together, inner, value };
  }
  return best;
}

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

async function openings(dirs) {
  const { parseKernFile } = await import('./survey-kern.js');
  const out = [];
  for (const dir of dirs) for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.krn')).sort()) {
    let k;
    try { k = parseKernFile(path.join(dir, f)); } catch (e) {
      if (e.message !== 'no key') throw e;
      const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'peel-')), f), text = fs.readFileSync(path.join(dir, f), 'utf8');
      fs.writeFileSync(tmp, text.replace(/^\*\*.*$/m, m => `${m}\n${m.split('\t').map(x => (x === '**kern' ? '*C:' : '*')).join('\t')}`));
      k = parseKernFile(tmp);
    }
    const voices = k.voicesInt.map(v => { let t = 0; return v.flatMap(p => { const s = t; t += p.timeScale; return p.tag === 'r' ? [] : [[+s.toFixed(6), p.step]]; }); }).filter(v => v.length);
    voices.sort((a, b) => a[0][0] - b[0][0] || b[0][1] - a[0][1]);
    const entry = voices[1] ? voices[1][0][0] : Infinity;
    let notes = voices[0].filter(n => n[0] <= entry + 1e-6);
    const together = notes.length < 8; if (together) notes = voices[0].slice(0, 16);
    out.push({ id: f.replace('.krn', ''), notes, together });
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2), opt = { scrambles: 500, seed: 1, minSlots: 3, top: 20 }, files = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--openings') opt.openings = true;
    else if (argv[i].startsWith('--')) { const v = argv[++i]; opt[argv[i - 1].slice(2)] = isNaN(Number(v)) ? v : Number(v); }
    else files.push(argv[i]);
  }
  if (!files.length) { console.error('Usage: node tools/peel.mjs LINES.json | --openings KERN_DIR... --write LINES.json'); process.exit(2); }
  if (opt.openings) { const l = await openings(files); fs.writeFileSync(opt.write, JSON.stringify(l)); console.log(`${l.length} openings -> ${opt.write}`); } else {
    const lines = JSON.parse(fs.readFileSync(files[0], 'utf8')), rand = rng(opt.seed), rows = [];
    let clear = 0; const tally = { any: [0, 0], linked: [0, 0], 'two voices': [0, 0], sequence: [0, 0], '4+ slots': [0, 0] };
    const count = (p, i, w) => { if (!p) return; tally.any[i] += w; if (p.links.length) tally.linked[i] += w; if (p.links.length && !p.together) tally['two voices'][i] += w; if (p.together) tally.sequence[i] += w; if (p.steps.length >= 4) tally['4+ slots'][i] += w; };
    for (const l of lines) {
      const p = peel(l.notes, opt); count(p, 0, 1); let good = 0;
      for (let k = 0; k < opt.scrambles; k++) {
        const s = scramble(l.notes.map(n => n[1]), rand), q = peel(l.notes.map((n, i) => [n[0], s[i]]), opt);
        count(q, 1, 1 / opt.scrambles); if (p && q && q.value >= p.value) good++;
      }
      if (p && good / opt.scrambles <= 0.05) clear++;
      if (p) rows.push({ id: l.id, line: l.notes.map(n => n[1]), notes: l.notes, asGood: good / opt.scrambles, ...p });
    }
    rows.sort((a, b) => b.value - a.value || a.asGood - b.asGood);
    if (opt.out) fs.writeFileSync(opt.out, JSON.stringify({ tool: 'peel', version: VERSION, options: opt, tally, rows }, null, 1));
    console.log(`${lines.length} lines, ${clear} beat 95% of their scrambles (about ${(lines.length * 0.05).toFixed(0)} expected by luck). ` + Object.entries(tally).map(([k, [a, b]]) => `${k}: ${a} (scrambled ${b.toFixed(1)})`).join(', '));
    for (const r of rows.slice(0, opt.top)) console.log(`${r.id}  value ${r.value}  chance ${(100 * r.asGood).toFixed(1)}%  ${r.together ? 'sequence' : 'two voices'}\n   slow, every ${r.period} quarters: ${r.steps.join(' ')}\n   cells: ${r.cells.map(c => c.join(' ') || '-').join(' | ')}\n   ${r.links.map(l => `${l.from + 1}->${l.to + 1} ${l.how}${l.edits ? ' (1 changed)' : ''}`).join(', ')}`);
  }
}
