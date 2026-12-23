#!/usr/bin/env node
// Rewrite a program for Crux 16.0 (docs/plans/rhythmic-mots.md): no .j, no
// negative timescale, no rest inside a pitch mot. Text in, text out.
//
//   node tools/migrate-rhythm.js file...              print the changes
//   node tools/migrate-rhythm.js --write file...      rewrite the files in place
//   node tools/migrate-rhythm.js --json file...       rewrite the string fields of
//                                                     JSON files that hold programs
//   node tools/migrate-rhythm.js --json --keys code,program file...
//                                                     only strings under these property names
//   node tools/migrate-rhythm.js < in.crux > out.crux
//
// What it rewrites:
//
//   X .j [|3, |]         X . <x | 3, x>                 the left side is a pitch mot
//   X .j Y               X . Y.acts                     Y holds the durations
//                        X.pips . <x | 3, x>            X has durations, and no rests
//                        X.pips . (X.acts . <x | 3, x>) X has rests: they keep their places
//   @-1 .j |4            @-1 * |4                       on a note of length 1
//                        @-1 <x | 4>                    on a note with a length
//   X * [k | -1]         X rev * [k]
//   X * [0, k | -1]      (X, X rev * [k])
//   [r | 8]              <r | 8>
//   [0, r, 2 | 2]        ([0, 2] . <x, r, x | 2>)
//
// An X or Y that is not a name goes in parentheses: (A, B).pips.
//
// The tool does not prove a rewrite. For each old form it tries the forms
// above in order, runs the whole program under four run seeds, and keeps the
// first form whose notes are those of the input. A form that no rewrite
// reproduces is left as written and listed, to fix by hand. A program that
// does not run before the rewrite is left alone.
//
// It lists, and does not change, a score that defines one of the names pips,
// acts, rev or unpack: A.pips reads a property since 15.6, and rev and unpack
// are primitive words that a definition replaces.
//
// Module API: migrateRhythm(text) -> { text, edits, flagged, notes, failed },
// where each edit is { line, before, after }, each flagged entry is
// { line, text, reason }, and notes are the warnings about names.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { g } from '../src/grammar.js';
import '../src/index.js';
import { restLiteral, hasRest as hasRestDeep } from '../src/rhythm-write.js';

const G = globalThis.golden;
const { preprocessSource, setKeepActs, setLegacyRhythm } = G._cruxInternals;
const interp = G.crux_interp;

export const SEEDS = ['rhythm-1', 'rhythm-2', 'rhythm-3', 'rhythm-4'];

// The pips of every voice under a seed, as a string, or null if the program
// does not run.
// `legacy` runs the forms that 16.0 removed, as Crux 15 did.
export function outputOf(text, seed, legacy = true) {
  const wasLegacy = setLegacyRhythm(legacy);
  const saved = G.CRUX_SEED;
  const savedRandom = Math.random;
  G.CRUX_SEED = seed;
  // Some draws do not read CRUX_SEED (a repeat count on a voice, for example).
  // A fixed Math.random makes two runs of one text agree.
  let h = 2166136261;
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  Math.random = () => {
    h = (h + 0x6D2B79F5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  try {
    const r = interp(text);
    // A rest has no pitch: its step is not compared.
    return JSON.stringify([r.sections.map(s => s.values.map(p =>
      (p.tag === 'r' ? ['r', p.timeScale] : [p.step, p.timeScale, p.tag ?? null, p.diad ?? null]))), r.duration]);
  } catch (e) {
    return null;
  } finally {
    Math.random = savedRandom;
    setLegacyRhythm(wasLegacy);
    G.CRUX_SEED = saved;
  }
}
// A program with no curly makes no choice: one run tells its notes.
const outputs = (text, legacy = true) => (text.includes('{') ? SEEDS : SEEDS.slice(0, 1)).map(seed => outputOf(text, seed, legacy));
const same = (a, b) => a.every((x, i) => x !== null && x === b[i]);

// The old forms of a program, each with the place of its text.
const sem = g.createSemantics().addOperation('old', {
  _nonterminal(...children) { return children.flatMap(c => c.old()); },
  _iter(...children) { return children.flatMap(c => c.old()); },
  _terminal() { return []; },
  MulExpr_dotJam(x, op, y) {
    return [...x.old(), ...y.old(), { kind: 'jam', x, y, node: this }];
  },
  MulExpr_mul(x, op, y) {
    const found = [...x.old(), ...y.old()];
    if (/\|\s*-/.test(y.sourceString)) found.push({ kind: 'neg', op: '*', x, y, node: this });
    return found;
  },
  MulExpr_expand(x, op, y) {
    const found = [...x.old(), ...y.old()];
    if (/\|\s*-/.test(y.sourceString)) found.push({ kind: 'neg', op: '^', x, y, node: this });
    return found;
  },
  PriExpr_mot(_open, body, _close) {
    const found = body.old();
    if (hasRestItem(body.sourceString)) found.push({ kind: 'rest', node: this });
    // A rest only in a mot inside this one: the whole literal moves at once.
    else if (hasRestDeep(body.sourceString, true)) found.push({ kind: 'rest', deep: true, node: this });
    return found;
  },
  // A mot inside a mot: the tool does not rewrite a rest there.
  MotLiteral(_open, body, _close) {
    const found = body.old();
    if (hasRestItem(body.sourceString)) found.push({ kind: 'rest', inner: true, node: this });
    return found;
  },
  NestedMotLiteral(_open, body, _close) {
    const found = body.old();
    if (hasRestItem(body.sourceString)) found.push({ kind: 'rest', inner: true, node: this });
    return found;
  },
  NestedMotAbbrev(_open, body, _close) {
    const found = body.old();
    if (hasRestItem(body.sourceString)) found.push({ kind: 'rest', inner: true, node: this });
    return found;
  },
});

// Split at the commas that are not inside brackets, braces, parentheses or
// angle brackets.
function splitTop(text) {
  const out = [];
  let depth = 0, cur = '';
  for (const c of text) {
    if ('[({<'.includes(c)) depth++;
    else if ('])}>'.includes(c)) depth--;
    if (c === ',' && depth === 0) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out.map(s => s.trim());
}

const REST_ITEM = /^r(?![A-Za-z0-9_])\s*(\|\s*([^:]+?))?\s*(:\s*(.+))?$/;
const hasRestItem = body => splitTop(body).some(item => REST_ITEM.test(item));
const NAME = /^[A-Za-z_]\w*$/;
// X as the object of a property read: a name as it is, anything else in parentheses.
const atom = text => (NAME.test(text) ? text : `(${text})`);
// X before a postfix word: a name or one literal as it is.
// True when the text is one pair of parentheses around the rest.
function wrapped(text) {
  if (!text.startsWith('(') || !text.endsWith(')')) return false;
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')' && --depth === 0) return i === text.length - 1;
  }
  return false;
}
const wordAtom = text => (NAME.test(text) || /^\[[^\[\]]*\]$/.test(text) || wrapped(text) ? text : `(${text})`);
// "3", "/2", "3/2", "1.5": a time as a rhythm writes it, or null.
const timeText = t => (/^(\d+(\.\d+)?|\d*\s*\/\s*\d+)$/.test(t) ? t.replace(/\s+/g, '') : null);
const actText = (letter, time) => (time === null || time === '' || time === '1' ? letter : `${letter} | ${time}`);

// [|3, |], |4 or [| /2] as a rhythm of x acts, or null.
function maskRhythm(text) {
  let t = text.trim();
  if (t.startsWith('[') && t.endsWith(']')) t = t.slice(1, -1);
  else if (!t.startsWith('|')) return null;
  const acts = [];
  for (const item of splitTop(t)) {
    const m = /^\|\s*(.*)$/.exec(item);
    if (!m) return null;
    const time = m[1].trim() === '' ? '' : timeText(m[1].trim());
    if (time === null) return null;
    acts.push(actText('x', time));
  }
  return acts.length ? { text: `<${acts.join(', ')}>`, single: acts.length === 1 ? acts[0] : null, times: acts.map(a => a.replace(/^x( \| )?/, '')) } : null;
}

// A literal of numbers and rests with no durations, as { pitches, letters }, or null.
function plainLiteral(text) {
  const t = text.trim();
  if (!/^\[[^\[\]]*\]$/.test(t)) return null;
  const pitches = [], letters = [];
  for (const item of splitTop(t.slice(1, -1))) {
    if (item === 'r') { letters.push('r'); continue; }
    if (!/^-?\d+(\.\d+)?$/.test(item)) return null;
    pitches.push(item);
    letters.push('x');
  }
  return { pitches, letters };
}

// Letters with the times of a mask, the mask repeated: a rhythm written out,
// or its period when it has one that ends on a whole pass.
function writtenRhythm(letters, times) {
  const acts = letters.map((l, i) => actText(l, times[i % times.length]));
  const n = acts.length;
  for (let p = 1; p < n; p++) {
    if (n % p === 0 && acts.slice(0, p).some(a => a.startsWith('x')) && acts.every((a, i) => a === acts[i % p])) {
      return `<${acts.slice(0, p).join(', ')}>`;
    }
  }
  return `<${acts.join(', ')}>`;
}

// The acts of an expression, read in the final bindings of the program, as
// { letter, time }, or null. Only a hint: every rewrite is checked by its notes.
function probeActs(program, expr) {
  const was = setKeepActs(true);
  const wasLegacy = setLegacyRhythm(true);
  try {
    const env = G.crux_env(program);
    const r = interp(`(${expr}).acts`, env);
    const acts = r.sections[r.sections.length - 1].values;
    if (!acts.length || !acts.every(a => ['x', 'o', 'r'].includes(a.tag))) return null;
    return acts.map(a => ({ letter: a.tag === 'r' ? 'r' : 'x', time: Math.abs(Number(a.timeScale)) }));
  } catch (e) {
    return null;
  } finally {
    setLegacyRhythm(wasLegacy);
    setKeepActs(was);
  }
}
const probeLetters = (program, expr) => {
  const acts = probeActs(program, expr);
  return acts && acts.map(a => a.letter);
};

// A time as a rhythm writes it: 3, /2, 3/2 or a decimal. Null when it has no
// exact short form.
function writtenTime(t) {
  if (!(t > 0) || !Number.isFinite(t)) return null;
  if (Number.isInteger(t)) return String(t);
  for (let q = 2; q <= 96; q++) {
    const p = Math.round(t * q);
    if (Math.abs(p / q - t) < 1e-9) return p === 1 ? `/${q}` : `${p}/${q}`;
  }
  const d = String(+t.toFixed(9));
  return /^\d+\.\d+$/.test(d) && Math.abs(Number(d) - t) < 1e-9 ? d : null;
}

// The part of a mot item before its "|", when the "|" is not inside brackets.
function beforePipe(item) {
  let depth = 0;
  for (let i = 0; i < item.length; i++) {
    const c = item[i];
    if ('[({<'.includes(c)) depth++;
    else if ('])}>'.includes(c)) depth--;
    else if (c === '|' && depth === 0) return item.slice(0, i).trim();
  }
  return item.trim();
}

// The forms to try for one old form, best first. Each is the new text of the
// node.
function* candidates(f, src, program) {
  const text = n => src(n).trim();
  if (f.inner) return;
  if (f.deep) {
    const moved = restLiteral(text(f.node).slice(1, -1));
    if (moved !== null) yield moved;
    return;
  }
  if (f.kind === 'jam') {
    const x = text(f.x), y = text(f.y);
    const mask = maskRhythm(y);
    if (x.startsWith('@')) {
      // One act of an at-index entry.
      yield `${x} * ${y}`;
      if (mask && mask.single) yield `${x} <${mask.single}>`;
      // hold = _ @ [@-1 .j $], called as hold |4: the definition sets the
      // length with <x | $>, and each call passes the number, hold 4.
      if (y === '$') {
        const start = f.node.source.startIdx, end = f.node.source.endIdx;
        const lineStart = program.lastIndexOf('\n', f.at(start)) + 1;
        const def = /^[ \t]*([A-Za-z_]\w*)[ \t]*\??=/.exec(program.slice(lineStart));
        if (def) {
          const name = def[1];
          const withDef = program.slice(0, f.at(start)) + `${x} <x | $>` + program.slice(f.after(end));
          const calls = new RegExp(`(^|[^A-Za-z0-9_])(${name})[ \\t]+\\|[ \\t]*(\\d+(?:\\.\\d+)?)(?![\\d/.])`, 'g');
          yield { program: withDef.replace(calls, '$1$2 $3'), after: `${x} <x | $>, and each call of ${name} passes a number` };
        }
      }
      return;
    }
    const rhythm = mask ? mask.text : `${atom(y)}.acts`;
    yield `${x} . ${rhythm}`;
    // A literal with rests: its pitches, and the rests in the rhythm.
    const lit = mask ? plainLiteral(x) : null;
    if (lit && lit.pitches.length) yield `[${lit.pitches.join(', ')}] . ${writtenRhythm(lit.letters, mask.times)}`;
    yield `${atom(x)}.pips . ${rhythm}`;
    // The rests of X keep their places: the rhythm written out.
    const letters = mask ? probeLetters(program, x) : null;
    if (letters) yield `${atom(x)}.pips . ${writtenRhythm(letters, mask.times)}`;
    yield `${atom(x)}.pips . (${atom(x)}.acts . ${rhythm})`;
    return;
  }
  if (f.kind === 'neg') {
    const x = text(f.x);
    let y = text(f.y);
    const bare = !y.startsWith('[');
    if (!bare && !y.endsWith(']')) return;
    const items = splitTop(bare ? y : y.slice(1, -1));
    const parts = [];
    for (const item of items) {
      const m = /^(.*?)\s*\|\s*-\s*(.+)$/.exec(item);
      if (!m) { parts.push({ rev: false, arg: item }); continue; }
      const time = timeText(m[2].trim());
      if (time === null) return;
      const step = m[1].trim() === '' ? '0' : m[1].trim();
      parts.push({ rev: true, arg: time === '1' ? step : `${step} | ${time}` });
    }
    const one = p => {
      const left = p.rev ? `${wordAtom(x)} rev` : x;
      // (X rev) before an operator: the next rewrite then finds its left side.
      return p.arg === '0' ? left : `${p.rev ? `(${left})` : left} ${f.op} [${p.arg}]`;
    };
    // The fold X * [0, k | -1]: X, then X backward and k steps up. Written out
    // it names X twice, and a chain of folds doubles at each one. Where X is
    // not a name, or the program folds more than once, call the user operator
    // fold (the one of rhythm.crux), defined at the top of the program.
    const FOLD_DEF = 'fold = _, _ rev * $';
    const isFold = f.op === '*' && parts.length === 2 && !parts[0].rev && parts[0].arg === '0' && parts[1].rev && /^-?\d+(\/\d+)?$/.test(parts[1].arg);
    const ownFold = /^[ \t]*fold[ \t]*:?\??=/m.test(program) && !program.includes(FOLD_DEF);
    const folds = (program.match(/\[\s*0\s*,[^\]|]*\|\s*-\s*1\s*\]/g) || []).length;
    if (isFold && !ownFold && f.at && (!NAME.test(x) || folds > 1 || program.includes(FOLD_DEF))) {
      const k = parts[1].arg;
      // In parentheses: a call takes all that follows it as its right side.
      const call = `(${wordAtom(x)} fold ${/^\d+$/.test(k) ? k : `[${k}]`})`;
      let next = program.slice(0, f.at(f.node.source.startIdx)) + call + program.slice(f.after(f.node.source.endIdx));
      if (!program.includes(FOLD_DEF)) {
        // Before the first line of code: after the comments at the top.
        const lines = next.split('\n');
        let i = 0;
        while (i < lines.length && (lines[i].trim() === '' || /^\s*\/\//.test(lines[i]))) i++;
        lines.splice(i, 0, FOLD_DEF);
        next = lines.join('\n');
      }
      yield { program: next, after: `${call}, with ${FOLD_DEF}` };
    }
    yield parts.length === 1 ? one(parts[0]) : `(${parts.map(one).join(', ')})`;
    return;
  }
  if (f.kind === 'rest') {
    const body = text(f.node).slice(1, -1);
    // The runs of notes between the rests, joined by commas: it holds any item.
    const moved = restLiteral(body);
    // A counted rest ("r: 23") reads best as a repeated rest: that form first.
    const counted = splitTop(body).some(item => { const m = REST_ITEM.exec(item); return m && m[4] !== undefined; });
    if (counted && moved !== null) yield moved;
    yield* restCandidates(body, program);
    if (!counted && moved !== null) yield moved;
  }
}

function* restCandidates(body, program) {
  const pitches = [], acts = [];
  for (const item of splitTop(body)) {
    const rest = REST_ITEM.exec(item);
    if (rest) {
      // A counted rest ("r: 3"): the chain form of the caller writes it.
      if (rest[4] !== undefined) return;
      const time = rest[2] === undefined ? '' : timeText(rest[2].trim());
      if (time === null) {
        // One rest with a computed time: a rhythm takes no expression, so
        // scale one rest by the time.
        if (splitTop(body).length === 1) yield `(<r> * |${rest[2].trim()})`;
        return;
      }
      acts.push(actText('r', time));
      continue;
    }
    const m = /^(-?\d+(?:\.\d+)?)\s*(?:\|\s*(.+))?$/.exec(item);
    const time = !m ? null : m[2] === undefined ? '' : timeText(m[2].trim());
    if (time === null) { yield* evaluatedRest(body, program); return; }
    pitches.push(m[1]);
    acts.push(actText('x', time));
  }
  yield pitches.length === 0 ? `<${acts.join(', ')}>` : `([${pitches.join(', ')}] . <${acts.join(', ')}>)`;
}

// A mot with rests whose items are not plain numbers (fractions, ranges,
// names): its pitch items with their times taken off, and the rhythm as the
// mot gives it when it runs.
function* evaluatedRest(body, program) {
  const items = splitTop(body);
  const pitches = [];
  for (const item of items) {
    const rest = REST_ITEM.exec(item);
    if (rest) {
      if (rest[2] !== undefined && timeText(rest[2].trim()) === null) return;
      continue;
    }
    pitches.push(beforePipe(item));
  }
  const acts = probeActs(program, `[${body}]`);
  if (!acts || !pitches.length) return;
  const written = acts.map(a => { const t = writtenTime(a.time); return t === null ? null : actText(a.letter, t); });
  if (written.includes(null)) return;
  yield `([${pitches.join(', ')}] . <${written.join(', ')}>)`;
}

const WHY = {
  jam: 'no rewrite of this .j gives the same notes',
  neg: 'no rewrite of this negative timescale gives the same notes',
  rest: 'this mot with a rest has no rewrite that gives the same notes: move the rests into a rhythm by hand',
};
// Old forms are rewritten in this order, so that a .j meets the mot as it
// was written and can take its rests into the rhythm.
const ORDER = { jam: 0, neg: 1, rest: 2 };

// Old forms that the parse search does not reach (a .j in the tail of a
// call, a negative timescale that is not on the right of * or ^).
function leftovers(text, flagged) {
  const out = [];
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/\/\/.*$/, '');
    const has = flagged.some(f => f.line === i + 1);
    if (has) return;
    if (/\.j(?![A-Za-z0-9_])/.test(line)) out.push({ line: i + 1, text: line.trim(), reason: 'a .j that the tool does not reach: rewrite it by hand' });
    else if (/\|\s*-\s*[\d/]/.test(line)) out.push({ line: i + 1, text: line.trim(), reason: 'a negative timescale that the tool does not reach: use rev' });
  });
  return out;
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

// A defined name that the new grammar reads another way.
function nameNotes(text) {
  const notes = [];
  const defined = name => new RegExp(`^[ \\t]*${name}[ \\t]*(\\?=|:=|=)`, 'm').test(text);
  for (const name of ['pips', 'acts']) {
    if (defined(name) && new RegExp(`[A-Za-z0-9_)$]\\.${name}(?![A-Za-z0-9_])`).test(text)) {
      notes.push(`The score defines "${name}" and writes X.${name} with no space: since 15.6 that reads the property. Write X . ${name} for Cog.`);
    }
  }
  for (const name of ['rev', 'unpack']) {
    if (defined(name)) notes.push(`The score defines "${name}", so its own definition is used, not the primitive word.`);
  }
  return notes;
}

export function migrateRhythm(input) {
  const original = String(input);
  const notes = nameNotes(original);
  if (!/\.j(?![A-Za-z0-9_])|\|\s*-|(^|[^A-Za-z0-9_])r(?![A-Za-z0-9_])/.test(original)) {
    return { text: original, edits: [], flagged: [], notes, failed: false };
  }
  const want = outputs(original);
  const runs = want.every(o => o !== null);
  let text = original;
  const edits = [];
  const skipped = new Map(); // the text of an old form that has no rewrite -> its kind
  // Each pass rewrites one old form or gives one up.
  for (let pass = 0; pass < 2000; pass++) {
    const { source, positionMap } = preprocessSource(text);
    const match = g.match(source);
    if (match.failed()) return { text: original, edits: [], flagged: [], notes, failed: true };
    const at = i => positionMap[i];
    const after = i => positionMap[i - 1] + 1;
    const src = n => text.slice(at(n.source.startIdx), after(n.source.endIdx));
    const found = sem(match).old();
    const keyOf = f => f.kind + '\u0000' + src(f.node);
    for (const f of found) { f.at = at; f.after = after; }
    const open = found.filter(f => !skipped.has(keyOf(f)));
    if (!open.length) {
      const flagged = found.map(f => ({ line: lineOf(text, at(f.node.source.startIdx)), text: src(f.node).trim(), reason: !runs ? 'the program does not run, so no rewrite could be checked' : f.inner ? 'a rest in a mot inside a mot: move it into a rhythm by hand' : WHY[f.kind] }));
      flagged.push(...leftovers(text, flagged));
      return { text, edits, flagged, notes, failed: false };
    }
    // Innermost first: an old form inside another is rewritten before it.
    const inside = (a, b) => b.node.source.startIdx <= a.node.source.startIdx && a.node.source.endIdx <= b.node.source.endIdx && a !== b;
    const first = Math.min(...open.map(a => ORDER[a.kind]));
    const kind = open.filter(a => ORDER[a.kind] === first);
    const inner = kind.filter(a => !kind.some(b => inside(b, a)));
    const range = f => [at(f.node.source.startIdx), after(f.node.source.endIdx)];
    const check = next => !g.match(preprocessSource(next).source).failed() && same(want, outputs(next));
    if (!runs) { for (const f of inner) skipped.set(keyOf(f), f.kind); continue; }
    // All of them at once with the first form of each: one run when it works.
    if (inner.length > 1) {
      const firsts = inner.map(f => ({ f, now: candidates(f, src, text).next().value })).filter(c => typeof c.now === 'string')
        .sort((a, b) => range(b.f)[0] - range(a.f)[0]);
      if (firsts.length > 1) {
        let next = text;
        for (const c of firsts) { const [s0, e0] = range(c.f); next = next.slice(0, s0) + c.now + next.slice(e0); }
        if (check(next)) {
          for (const c of [...firsts].reverse()) { const [s0, e0] = range(c.f); edits.push({ line: lineOf(text, s0), before: text.slice(s0, e0).trim(), after: c.now }); }
          text = next;
          continue;
        }
      }
    }
    // One at a time: the first form that keeps the notes.
    const f = inner[0];
    const [start, end] = range(f);
    let done = false;
    for (const now of candidates(f, src, text)) {
      // A form is the new text of the node, or a whole new program.
      const next = typeof now === 'string' ? text.slice(0, start) + now + text.slice(end) : now.program;
      if (!check(next)) continue;
      edits.push({ line: lineOf(text, start), before: text.slice(start, end).trim(), after: typeof now === 'string' ? now : now.after });
      text = next;
      done = true;
      break;
    }
    if (!done) skipped.set(keyOf(f), f.kind);
  }
  throw new Error('migrate-rhythm: too many rewrites');
}

export default migrateRhythm;

// One program: the rewrite and whether its notes are those of the input.
// Every kept rewrite was checked, so `changed` is false unless a later
// rewrite undid an earlier check.
export function migrateAndCheck(input) {
  const res = migrateRhythm(input);
  if (!res.edits.length) return { ...res, changed: false, runs: true };
  // With nothing left as written, the result must run in Crux 16 as it is.
  const before = outputs(String(input)), now = outputs(res.text, res.flagged.length > 0);
  return { ...res, runs: now.every(o => o !== null), changed: !same(before, now) };
}

// Every string in a JSON value that holds a program. A string with no mot
// ([) and no rhythm (<) is not taken for a program.
function rewriteJson(value, report, keys = null, where = '', key = null) {
  if (typeof value === 'string') {
    if (!value.includes('[') && !value.includes('<')) return value;
    if (keys && !keys.has(key)) return value;
    const r = migrateAndCheck(value);
    if (!r.edits.length && !r.flagged.length && !r.notes.length) return value;
    report.push({ ...r, path: where || '$' });
    return r.changed || !r.runs ? value : r.text;
  }
  if (Array.isArray(value)) return value.map((v, i) => rewriteJson(v, report, keys, `${where}[${i}]`, key));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewriteJson(v, report, keys, `${where}.${k}`, k)]));
  }
  return value;
}

const realArg = () => { try { return fs.realpathSync(path.resolve(process.argv[1])); } catch (e) { return null; } };
if (process.argv[1] && fileURLToPath(import.meta.url) === realArg()) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const json = args.includes('--json');
  const quiet = args.includes('--quiet');
  const keysAt = args.indexOf('--keys');
  const keys = keysAt >= 0 ? new Set(String(args[keysAt + 1] || '').split(',').filter(Boolean)) : null;
  const files = args.filter((a, i) => !a.startsWith('--') && !(keysAt >= 0 && i === keysAt + 1));
  if (files.length === 0 && json) {
    console.error('migrate-rhythm: --json needs file names');
    process.exitCode = 2;
  } else if (files.length === 0) {
    const input = fs.readFileSync(0, 'utf8');
    const r = migrateAndCheck(input);
    const bad = r.failed ? 'does not parse' : r.changed ? 'the notes change' : !r.runs ? 'the new text does not run' : null;
    process.stdout.write(bad ? input : r.text);
    if (bad) console.error('migrate-rhythm: not rewritten: ' + bad);
    if (bad || r.flagged.length) process.exitCode = 1;
    for (const f of r.flagged) console.error(`line ${f.line}: LEFT AS WRITTEN: ${f.text}  (${f.reason})`);
    for (const n of r.notes) console.error(`NOTE: ${n}`);
  } else {
    let changedFiles = 0, forms = 0, differ = 0, broken = 0, unparsed = 0, left = 0, programsLeft = 0;
    for (const file of files) {
      const before = fs.readFileSync(file, 'utf8');
      let results, text;
      if (json) {
        results = [];
        const indent = /^[[{]\s*\n( +)/.exec(before)?.[1].length;
        text = JSON.stringify(rewriteJson(JSON.parse(before), results, keys), null, indent) + (before.endsWith('\n') ? '\n' : '');
      } else {
        const r = migrateAndCheck(before);
        if (r.failed) { unparsed++; console.log(`${file}: does not parse; left alone.`); }
        results = r.edits.length || r.flagged.length || r.notes.length ? [r] : [];
        text = r.text;
      }
      if (!results.length) continue;
      if (results.some(r => r.edits.length)) changedFiles++;
      for (const r of results) {
        const where = `${file}${r.path ? ' ' + r.path : ''}`;
        forms += r.edits.length;
        if (!quiet) for (const e of r.edits) console.log(`${where}:${e.line}: ${e.before}  ->  ${e.after}`);
        for (const f of r.flagged) { left++; console.log(`${where}:${f.line}: LEFT AS WRITTEN: ${f.text}  (${f.reason})`); }
        if (r.flagged.length) programsLeft++;
        for (const n of r.notes) console.log(`${where}: NOTE: ${n}`);
        if (r.changed) { differ++; console.log(`${where}: NOTES CHANGED`); }
        if (!r.runs) { broken++; console.log(`${where}: the new text does not run`); }
      }
      if (write && !json && results.some(r => r.changed || !r.runs)) console.log(`${file}: NOT WRITTEN`);
      else if (write && (json ? results.some(r => r.edits.length && !r.changed && r.runs) : text !== before)) fs.writeFileSync(file, text);
    }
    console.log(`${changedFiles} file(s) ${write ? 'rewritten' : 'would change'}, ${forms} old form(s) rewritten` +
      `, ${differ} program(s) with changed notes, ${broken} that do not run, ${unparsed} not parsed, ` +
      `${left} old form(s) left as written in ${programsLeft} program(s).`);
    if (differ || broken || left) process.exitCode = 1;
  }
}
