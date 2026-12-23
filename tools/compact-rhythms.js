#!/usr/bin/env node
// Write the bracket rhythms of a program as rhythm words (16.1, see
// docs/plans/compact-rhythm-words.md). Text in, text out. The bracket form
// stays valid: this is a rewrite for reading, not a migration.
//
//   node tools/compact-rhythms.js file...           print the changes, write nothing
//   node tools/compact-rhythms.js --write file...   rewrite the files in place
//   node tools/compact-rhythms.js < in.crux > out.crux
//
//   <x,o,o,x>              xoox
//   <x|3/2, x|/2>          x/_x/
//   <x | 2>                x_
//   (<x, o>)               xo
//   <x, o, o, x | 12>      <xoo, x | 12>
//   <Tap, x, x, r>         <Tap, xxr>
//
// A mot of times alone, the older way to give a line a rhythm, becomes a rhythm:
//
//   A . [|2, |, |, |6]     A . x_xxx_____
//
// This changes what it is, not only how it is written: A . x_x is a joined mot
// (a bon), with .acts, and it takes no second rhythm. So each such list is tried
// alone. It is kept as it was when the notes change, when the line already has a
// rhythm, when it is joined to notes with a comma, and when it is not heard, so
// that nothing can be compared.
//
// What stays in brackets: one act of one unit (<x>), a name or a hole ($), an
// act longer than 8 units, a rhythm that ends inside a beat, a beat that is
// all hold in the middle of a rhythm (x/_/_x/), and a beat in more than 8 parts.
// A rhythm longer than one readable word becomes a list of words of up to 8
// units, cut at 4 units where it can be.
//
// The program is run before and after, under four run seeds. The notes and the
// acts must stay the same, or the program is left as it was. A program that does
// not run on its own is left too. Comments are not changed, and comments that
// stand in a column stay in it.
//
// Module API: compactRhythms(text, { libraries, id }) -> { text, edits, status,
// reason }. status is 'rewritten', 'unchanged' or 'left'. Each edit is { line,
// before, after }. libraries is what golden.crux_imports takes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { g } from '../src/grammar.js';
import '../src/index.js';
import { writeAtomic } from './migrate-range.js';

const G = globalThis.golden;
const I = G._cruxInternals;

const MAX_WORD = 16;    // characters in one word
const MAX_PLAIN = 12;   // places in one word with no slash
const MAX_CHUNK = 8;    // units in one word of a list
const MAX_HOLD = 8;     // units of one act
const MAX_PARTS = 8;    // parts of one beat

// ---- Times as fractions [n, d] ----
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const frac = (n, d) => { const k = gcd(n, d); return [n / k, d / k]; };
const add = (a, b) => frac(a[0] * b[1] + b[0] * a[1], a[1] * b[1]);
const mul = (a, b) => frac(a[0] * b[0], a[1] * b[1]);
const totalOf = acts => acts.reduce((t, a) => add(t, a.time), [0, 1]);
const timeText = ([n, d]) => (d === 1 ? String(n) : n === 1 ? `/${d}` : `${n}/${d}`);

// A written timescale as a fraction, or null for a name or a hole.
function readScale(text) {
  const t = text.replace(/\s+/g, '');
  let m = /^(\d*)\/(\d+)$/.exec(t);
  if (m) return frac(m[1] === '' ? 1 : Number(m[1]), Number(m[2]));
  m = /^(\d+)(?:\.(\d+))?$/.exec(t);
  return m ? frac(Number(m[1] + (m[2] || '')), 10 ** (m[2] || '').length) : null;
}

// An entry of a mot that is a time alone (|, |2, |/2), as an act of a
// rhythm, or null.
function readTime(entry) {
  const m = /^\|\s*([^:|*{}-]*?)$/.exec(entry.trim());
  if (!m) return null;
  const time = m[1] === '' ? [1, 1] : readScale(m[1]);
  return time && time[0] > 0 ? { act: 'x', time, text: null } : null;
}

// ---- Reading the tree ----
// Each literal that is not inside another one, and each pair of parentheses.
const sites = g.createSemantics().addOperation('rhythmSites', {
  rhythmLiteral(_lt, _h1, _first, _h2, _comma, _h3, _rest, _h4, _gt) {
    return [{ kind: 'literal', node: this, start: this.source.startIdx, end: this.source.endIdx }];
  },
  PriExpr_mot(open, body, close) {
    const entries = body.child(0).asIteration().children.map(c => c.sourceString);
    const times = entries.map(readTime);
    const here = entries.length > 1 && times.every(Boolean)
      ? [{ kind: 'times', items: times, start: open.source.startIdx, end: close.source.endIdx }] : [];
    return [...here, ...body.rhythmSites()];
  },
  PriExpr_parens(open, e, close) {
    return [{ kind: 'parens', start: open.source.startIdx, end: close.source.endIdx, inner: e.sourceString.trim() }, ...e.rhythmSites()];
  },
  _nonterminal(...children) { return children.flatMap(c => c.rhythmSites()); },
  _iter(...children) { return children.flatMap(c => c.rhythmSites()); },
  _terminal() { return []; },
}).addOperation('rhythmItems', {
  rhythmLiteral(_lt, _h1, first, _h2, _comma, _h3, rest, _h4, _gt) {
    return [first, ...rest.children].flatMap(c => c.rhythmItems());
  },
  // An item is a list of acts { act, time, text }, or { text } alone for what
  // cannot go into a word.
  rhythmPip(body, _h1, _pipe, _h2, scale) {
    const written = scale.children[0] ? scale.children[0].sourceString : null;
    const by = written === null ? [1, 1] : readScale(written);
    const text = this.sourceString.trim();
    const kind = body.ctorName;
    if (kind === 'rhythmAct') return by ? [{ act: body.sourceString, time: by, text }] : [{ text }];
    const node = body.child(0);
    const slash = body.child(2).children.length > 0;
    if (node.ctorName === 'ident') return [{ text }];
    if (node.ctorName === 'rhythmWord') {
      if (slash || written !== null) return [{ text }];
      return node.rhythmItems();
    }
    const inner = node.rhythmItems();
    const total = totalOf(inner.filter(a => a.act));
    if (written === null && inner.every(a => a.act)) {
      return slash ? inner.map(a => { const time = mul(a.time, [total[1], total[0]]); return { act: a.act, time, text: null }; }) : inner;
    }
    // A scaled group, or one with a name in it: only its inside changes.
    const out = render(inner, node.sourceString);
    const group = slash ? (out.includes('/') && !out.startsWith('<') ? `${out} /` : `${out}/`) : out;
    return [{ text: written === null ? group : `${group}${this.sourceString.includes(' |') ? ' | ' : '|'}${written}` }];
  },
  rhythmWord(_start, _first, _slashes, _rest) {
    const items = [];
    const beats = this.sourceString.split('/');
    beats.forEach((beat, b) => {
      for (const ch of beat) {
        const share = [1, b < beats.length - 1 ? beat.length : 1];
        if (ch === '_') items[items.length - 1].time = add(items[items.length - 1].time, share);
        else items.push({ act: ch, time: share, text: null });
      }
    });
    return items;
  },
});

// ---- Writing ----
// The word of a list of acts, or null when it has none that is easy to read.
function wordOf(acts) {
  const total = totalOf(acts);
  if (total[1] !== 1 || total[0] < 1 || acts.some(a => a.time[0] / a.time[1] > MAX_HOLD)) return null;
  const den = acts.reduce((l, a) => l * a.time[1] / gcd(l, a.time[1]), 1);
  const onsets = new Map();
  let t = 0;
  for (const a of acts) { onsets.set(t, a.act); t += a.time[0] * den / a.time[1]; }
  const beats = [];
  for (let b = 0; b < t; b += den) {
    let step = den;
    for (const at of onsets.keys()) if (at >= b && at < b + den) step = gcd(step, at - b);
    if (den / step > MAX_PARTS) return null;
    let beat = '';
    for (let at = b; at < b + den; at += step) beat += onsets.get(at) ?? '_';
    beats.push(beat);
  }
  // The beats after the last divided one are whole units: they need no slash.
  let divided = beats.length;
  while (divided > 0 && beats[divided - 1].length === 1) divided--;
  if (beats.slice(0, divided).includes('_')) return null;
  const word = beats.slice(0, divided).map(b => b + '/').join('') + beats.slice(divided).join('');
  return word.replace(/\//g, '').length >= 2 ? word : null;
}

// The new text of a rhythm: a word, a list of words and items, or as it was.
function render(items, before) {
  const spaced = /, /.test(before) || !before.includes(',');
  const textOf = a => a.text ?? (a.time[0] === a.time[1] ? a.act : `${a.act}${spaced ? ' | ' : '|'}${timeText(a.time)}`);
  if (items.every(a => a.act)) {
    const word = wordOf(items);
    if (word && word.length <= (word.includes('/') ? MAX_WORD : MAX_PLAIN)) return word;
  }
  // The shortest list, from the end. A cut costs less at a multiple of 4 units.
  const at = [[0, 1]];
  for (const a of items) at.push(a.act ? add(at[at.length - 1], a.time) : [0, 1]);
  const cut = i => (i === items.length || !items[i - 1]?.act || !items[i]?.act ? 0 : at[i][1] === 1 && at[i][0] % 4 === 0 ? 0 : 1.5);
  const best = Array(items.length + 1).fill(null);
  best[items.length] = { cost: 0, parts: [] };
  for (let i = items.length - 1; i >= 0; i--) {
    const tries = [{ text: textOf(items[i]), to: i + 1 }];
    for (let j = i + 1; j <= items.length && items[j - 1].act; j++) {
      const acts = items.slice(i, j);
      const total = totalOf(acts);
      if (total[0] / total[1] > MAX_CHUNK) break;
      const word = wordOf(acts);
      if (word && word.length <= MAX_WORD) tries.push({ text: word, to: j });
    }
    for (const { text, to } of tries) {
      const cost = text.length + 4 + cut(to) + best[to].cost;
      if (!best[i] || cost < best[i].cost) best[i] = { cost, parts: [text, ...best[to].parts] };
    }
  }
  const { parts } = best[0];
  const out = `<${parts.join(spaced ? ', ' : ',')}>`;
  // One word that a list of its own would hold is that word.
  if (parts.length === 1 && items.length > 1) return parts[0];
  const changed = out.replace(/\s+/g, '') !== before.replace(/\s+/g, '');
  return changed && out.replace(/\s+/g, '').length < before.replace(/\s+/g, '').length ? out : before;
}

export const SEEDS = ['cr-1', 'cr-2', 'cr-3', 'cr-4'];
// acts: compare the hidden x and o of each note too.
function outputOf(text, libraries, id, seed, acts = true) {
  const saved = [G.CRUX_SEED, Math.random];
  const keep = I.setKeepActs(true);
  let x = [...seed].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0 || 1;
  Math.random = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  G.CRUX_SEED = seed;
  try {
    const env = G.crux_has_imports(text) ? G.crux_imports(text, libraries || new Map(), { id }) : undefined;
    const r = G.crux_interp(text, env);
    const key = k => (k ? [k.ctx ?? null, k.area ?? null, k.base ?? null] : null);
    const time = t => Math.round(t * 1e9) / 1e9;
    const pip = p => [p.step, time(p.timeScale), p.tag ?? null, acts ? p._act ?? null : null, p.diad ?? null, key(p.key)];
    return { out: JSON.stringify([time(r.duration ?? 0), r.sections.map(s => s.values.map(pip))]) };
  } catch (e) {
    return { out: null, error: String(e && e.message || e).split('\n').pop() };
  } finally {
    [G.CRUX_SEED, Math.random] = saved;
    I.setKeepActs(keep);
  }
}

// The column of the comment after code on a line, or -1.
const commentAt = line => { const i = line.indexOf('//'); return i > 0 && line.slice(0, i).trim() ? i : -1; };

// The text with the edits, line by line, so that the comments can keep their
// column.
function applyEdits(text, unsorted) {
  const edits = [...unsorted].sort((a, b) => a.start - b.start);
  const lines = text.split('\n');
  let offset = 0;
  let k = 0;
  return lines.map((line, n) => {
    const here = [];
    while (k < edits.length && edits[k].start < offset + line.length) here.push(edits[k++]);
    let now = line;
    for (const e of [...here].reverse()) now = now.slice(0, e.start - offset) + e.after + now.slice(e.end - offset);
    const col = here.length ? commentAt(line) : -1;
    if (col > 0) {
      const code = now.slice(0, now.length - (line.length - col)).trimEnd();
      const inColumn = [lines[n - 1], lines[n + 1]].some(l => l !== undefined && commentAt(l) === col);
      const gap = col - line.slice(0, col).trimEnd().length;
      now = code.padEnd(inColumn ? col : code.length + gap).padEnd(code.length + 1) + line.slice(col);
    }
    offset += line.length + 1;
    return now;
  }).join('\n');
}

export function compactRhythms(text, { libraries = null, id = null } = {}) {
  const same = { text, edits: [], status: 'unchanged' };
  const { source, positionMap } = I.preprocessSource(text);
  const match = g.match(source);
  if (match.failed()) return /<[^>]*[xor][^>]*>/.test(text) ? { ...same, status: 'left', reason: 'does not parse' } : same;
  const place = i => (positionMap ? (positionMap[i] ?? i) : i);
  const all = sites(match).rhythmSites();
  const parens = new Map(all.filter(s => s.kind === 'parens').map(s => [s.inner + '@' + s.end, s]));
  const byStart = new Map();
  for (const s of all) if (s.kind === 'literal') byStart.set(s.start, s);
  // The edit that puts a rhythm in place of source[start, end).
  const editFor = (start, end, before, after) => {
    if (!after.startsWith('<')) {
      // (<x, o>) needs no parentheses as a word, but for a fit (.../) of a
      // word that has a slash of its own.
      const close = /^\s*\)/.exec(source.slice(end));
      const around = close && parens.get(before + '@' + (end + close[0].length));
      const fits = e => /^[ \t]*\/(?!\/)/.test(source.slice(e));
      if (around && !(after.includes('/') && fits(around.end))) ({ start, end } = around);
      else if (!around && after.includes('/') && fits(end)) after = `(${after})`;
      if (/[A-Za-z0-9_]/.test(source[start - 1] || '')) after = ' ' + after;
      if (/[A-Za-z0-9_]/.test(source[end] || '')) after += ' ';
    }
    return { start: place(start), end: place(end - 1) + 1, after };
  };
  const spelled = [];
  for (const s of byStart.values()) {
    const before = source.slice(s.start, s.end);
    const after = render(s.node.rhythmItems(), before);
    if (after !== before) spelled.push(editFor(s.start, s.end, before, after));
  }
  const lists = new Map(all.filter(s => s.kind === 'times').map(s => [s.start, s]));
  if (!spelled.length && !lists.size) return same;

  const play = (src, acts) => SEEDS.map(seed => outputOf(src, libraries, id, seed, acts));
  const equal = (a, b) => a.every((x, i) => x.out !== null && x.out === b[i].out);
  const old = play(text, true);
  if (old[0].out === null) {
    return spelled.length ? { ...same, status: 'left', reason: `does not run on its own: ${old[0].error}` } : same;
  }
  let edits = spelled;
  if (spelled.length) {
    const now = play(applyEdits(text, spelled), true);
    if (!equal(old, now)) {
      return { ...same, status: 'left', reason: now[0].error ? `the new text does not run: ${now[0].error}` : 'the notes change' };
    }
  }
  // The lists of times, one at a time on top of the edits so far.
  const notes = lists.size ? play(text, false) : null;
  for (const s of lists.values()) {
    const before = source.slice(s.start, s.end);
    const gap = /, /.test(before) || !before.includes(',') ? ', ' : ',';
    const bar = gap === ', ' ? ' | ' : '|';
    const brackets = `<${s.items.map(a => (a.time[0] === a.time[1] ? 'x' : `x${bar}${timeText(a.time)}`)).join(gap)}>`;
    const after = render(s.items, brackets);
    // Heard: another rhythm in its place gives other notes or an error.
    const other = play(applyEdits(text, [...edits, { ...editFor(s.start, s.end, before, before), after: '[|7/5, |11/5]' }]), false);
    if (equal(notes, other)) continue;
    // A bracket rhythm after a user operator needs parentheses.
    for (const text2 of after.startsWith('<') ? [after, `(${after})`] : [after]) {
      const next = [...edits, text2 === after ? editFor(s.start, s.end, before, after) : { ...editFor(s.start, s.end, before, before), after: text2 }];
      if (equal(notes, play(applyEdits(text, next), false))) { edits = next; break; }
    }
  }
  if (!edits.length) return same;
  const result = applyEdits(text, edits);
  const [was, now] = [text.split('\n'), result.split('\n')];
  const changed = was.map((l, i) => ({ line: i + 1, before: l, after: now[i] })).filter(e => e.before !== e.after);
  return { text: result, edits: changed, status: 'rewritten' };
}

export default compactRhythms;

const realArg = () => { try { return fs.realpathSync(path.resolve(process.argv[1])); } catch (e) { return null; } };
if (process.argv[1] && fs.realpathSync(fileURLToPath(import.meta.url)) === realArg()) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const bad = args.find(a => a.startsWith('--') && a !== '--write');
  const files = args.filter(a => !a.startsWith('--'));
  const LIBRARIES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../examples/libraries');
  const librariesFor = dir => name => {
    const at = [LIBRARIES, dir].map(d => path.join(d, name)).find(f => fs.existsSync(f));
    return at && { id: at, source: fs.readFileSync(at, 'utf8') };
  };
  if (bad || (write && !files.length)) {
    console.error('compact-rhythms: ' + (bad ? `unknown option ${bad}` : '--write needs file names'));
    process.exitCode = 2;
  } else if (!files.length) {
    const r = compactRhythms(fs.readFileSync(0, 'utf8'), { libraries: librariesFor('.') });
    process.stdout.write(r.text);
    if (r.status === 'left') { console.error('compact-rhythms: left as it was: ' + r.reason); process.exitCode = 1; }
  } else {
    let changed = 0;
    let left = 0;
    for (const file of files) {
      const r = compactRhythms(fs.readFileSync(file, 'utf8'), { libraries: librariesFor(path.dirname(file)), id: path.resolve(file) });
      for (const e of r.edits) console.log(`${file}:${e.line}:\n  - ${e.before.trim()}\n  + ${e.after.trim()}`);
      if (r.status === 'left') { left++; console.log(`${file}: LEFT: ${r.reason}`); }
      if (r.status === 'rewritten') { changed++; if (write) writeAtomic(file, r.text); }
    }
    console.log(`compact-rhythms: ${write ? 'rewrote' : 'would rewrite'} ${changed} of ${files.length} files; ${left} left`);
  }
}
