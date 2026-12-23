#!/usr/bin/env node
// Rewrite steps (s, .s), fold (f) and lens (l, .l) with the core operators
// (Crux 12.0). Text in, text out.
//
//   node tools/migrate-steps-fold-lens.js file...              print the changes
//   node tools/migrate-steps-fold-lens.js --write file...      rewrite the files in place
//   node tools/migrate-steps-fold-lens.js --json file...       rewrite the string fields of
//                                                              JSON files that hold programs
//   node tools/migrate-steps-fold-lens.js --json --keys code,program file...
//                                                              only strings under these property names
//   node tools/migrate-steps-fold-lens.js < in.crux > out.crux
//
// The rewrite (see docs/plans/remove-steps-fold-lens.md):
//
//   X s [k]            X * [0 -> k]
//   X s [k | t]        X * [0 -> k | t]
//   X s [a, b]         X * [0 -> a, 0 -> b]
//   X .s [a, b]        X . [[0 -> a], [0 -> b]]
//   X f [k]            X * [0, k | -1]
//   X f [k | t]        X * [0, k | -t]
//   X f [a, b]         X * [0, a | -1, b | -1]
//   N l [k]            N p ([0 -> k - 1] * [0 -> N.count - k])
//   N l [-k]           N p ([0 -> k - 1] * [N.count - k -> 0])
//   N l [k | t]        N p (...) * [| t]
//   N .l [k]           (N, N) p ([0 -> k - 1] * [0 -> N.count - 1])
//
// A bare argument (f 7, l 3) is read as a mot of one pip. N is a name or _.
// When the left side of a lens is any other expression, the tool binds it to
// a new name (W1, W2, ...) on a line of its own just before the statement:
//
//   (B * A) l [3]      W1 = (B * A)
//                      W1 p ([0 -> 2] * [0 -> W1.count - 3])
//
// The name is locked (=), so a random left side makes the same choices at both
// reads. These operators, p, * and . have the same precedence and associate to
// the left, so the left side never needs new parentheses.
//
// The tool leaves an operator as written, and lists it, when it has no exact
// rewrite: an argument that is not a mot of numbers or curlies, a negative
// timeScale on the right (old f, l and .s ignored or kept the sign), a rest on
// the right of s or l, a lens of window 0 or with a curly window, .l with more
// than one window, a lens on an at-index target, a lens on an expression
// with _, or a lens whose statement does not start its line.
//
// Each rewritten program is run before and after, under four run seeds, and a
// change in its notes is reported. --write leaves a file (or, with --json, a
// string) alone when a rewrite in it changes the notes or does not run. Old f and l dropped the diads they copied
// and * and p keep them, so a program with diads there changes, to the correct
// notes. A lens whose window is wider than its mot returned the mot unchanged;
// the p form does not, so such a program changes too.
//
// The old operators are removed in Crux 12.0. The bundle keeps them behind
// golden._cruxInternals.setLegacyStepsFoldLens for this tool, which turns it
// on to run the old text.
//
// Module API: migrateStepsFoldLens(text) -> { text, edits, flagged, failed },
// where each edit is { line, before, after } and each flagged entry is
// { line, text, reason }, lines in the input text.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { g } from '../src/grammar.js';
import '../src/index.js';

// The interpreter of this checkout, kept at import: a bundle loaded later
// (crux/dist/crux.cjs) puts its own functions on the same golden object, and
// the legacy switch below is this checkout's.
const G = globalThis.golden;
const { preprocessSource, setLegacyStepsFoldLens } = G._cruxInternals;
// This tool reads and writes the Crux of its time, which has .j, the negative
// timescale and the rest inside a mot. Crux 16.0 removed them: run its output
// through tools/migrate-rhythm.js. The switch lets this process run both.
G._cruxInternals.setLegacyRhythm?.(true);
const interp = G.crux_interp;

// Run fn with the old operators on, and put the switch back as it was.
function withLegacy(fn) {
  if (!setLegacyStepsFoldLens) return fn();
  const was = setLegacyStepsFoldLens(true);
  try { return fn(); } finally { setLegacyStepsFoldLens(was); }
}

const KIND = { MulExpr_steps: 's', MulExpr_dotSteps: '.s', MulExpr_fold: 'f', MulExpr_lens: 'l', MulExpr_dotLens: '.l' };

// Each binary rule of the five operators: the operator, its sides, and the
// operators inside them. A statement records where it starts.
const actions = {
  _nonterminal(...children) { return children.flatMap(c => c.sfl()); },
  _iter(...children) { return children.flatMap(c => c.sfl()); },
  _terminal() { return []; },
  Stmt(s) {
    const found = s.sfl();
    for (const f of found) if (f.stmtStart === undefined) f.stmtStart = this.source.startIdx;
    return found;
  },
};
for (const [rule, kind] of Object.entries(KIND)) {
  actions[rule] = function (x, op, y) {
    return [...x.sfl(), ...y.sfl(), { kind, x, op, y, node: this }];
  };
}
const sem = g.createSemantics().addOperation('sfl', actions);

// Split at the commas (or bars) that are not inside brackets, braces or
// parentheses.
function splitTop(text, sep) {
  const out = [];
  let depth = 0, cur = '';
  for (const c of text) {
    if ('[({'.includes(c)) depth++;
    else if ('])}'.includes(c)) depth--;
    if (c === sep && depth === 0) { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out;
}

// The argument as items { step, ts } (ts null when absent), and a postfix
// repeat that follows a literal mot (`[k] : 4`), or null when the argument is
// not a literal the tool can read.
function readArgument(text) {
  let t = text.trim();
  let suffix = '';
  const rep = /^(\[[\s\S]*\])(\s*:\s*\d+)$/.exec(t);
  if (rep) { t = rep[1]; suffix = rep[2]; }
  let body;
  if (/^\[[\s\S]*\]$/.test(t) && splitTop(t.slice(1, -1), ']').length === 1) body = t.slice(1, -1);
  else if (/^-?\d+(\.\d+)?(\/\d+)?$/.test(t) || /^\{[^{}]*\}[$?\w]*$/.test(t)) body = t;
  else return null;
  if (!body.trim()) return null;
  const items = [];
  for (const raw of splitTop(body, ',')) {
    const parts = splitTop(raw, '|');
    if (parts.length > 2) return null;
    const step = parts[0].trim();
    const ts = parts.length === 2 ? parts[1].trim() : null;
    // A step is a number, a name, a curly or arithmetic: nothing that is a
    // list or a range once it is inside [0 -> step].
    if (!step || /->|&|@|\[|:|,|;/.test(step.replace(/\{[^{}]*\}/g, '{}'))) return null;
    if (ts !== null && /->|&|@|\[|:|,|;/.test(ts.replace(/\{[^{}]*\}/g, '{}'))) return null;
    items.push({ step, ts });
  }
  return { items, suffix };
}

const isRest = s => s === 'r';
const negativeTs = ts => ts !== null && /^-/.test(ts);
// -t for a timeScale: 2 -> -2, /2 -> -1/2, 1/2 -> -1/2.
function negate(ts) {
  if (ts === null) return '-1';
  if (/^\/\d+$/.test(ts)) return '-1' + ts;
  if (/^\d+(\.\d+)?(\/\d+)?$/.test(ts)) return '-' + ts;
  return null;
}
// (B * A) -> B * A, when the parentheses enclose the whole text.
function unwrap(t) {
  if (!/^\(.*\)$/s.test(t)) return t;
  let depth = 0;
  for (let i = 0; i < t.length - 1; i++) {
    if (t[i] === '(') depth++;
    else if (t[i] === ')') depth--;
    if (depth === 0) return t;
  }
  return t.slice(1, -1).trim();
}
const isName = s => /^[A-Za-z_]\w*$/.test(s) && s !== 'r';

// The new text of one operator: { start, end, now } over the input, plus an
// optional binding line, or { reason } when it has no exact rewrite.
function rewriteOne(text, f, at, after, newName) {
  const xStart = at(f.x.source.startIdx), xEnd = after(f.x.source.endIdx);
  const opStart = at(f.op.source.startIdx);
  const yStart = at(f.y.source.startIdx), yEnd = after(f.y.source.endIdx);
  const xText = text.slice(xStart, xEnd);
  const arg = readArgument(text.slice(yStart, yEnd));
  if (!arg) return { reason: 'the argument is not a mot of numbers or curlies' };
  const { items, suffix } = arg;
  const sp = /\s/.test(text[opStart - 1] || ' ') ? '' : ' ';
  switch (f.kind) {
    case 's': case '.s': {
      if (items.some(i => isRest(i.step))) return { reason: 'a rest on the right of ' + f.kind };
      // On .s a repeat would repeat the nested runs, which the cog reads
      // differently (s keeps it: the runs of a fan simply repeat).
      if (f.kind === '.s' && suffix) return { reason: 'a repeat on the argument of .s' };
      if (f.kind === '.s' && items.some(i => negativeTs(i.ts))) return { reason: 'a negative timeScale on the right of .s (old .s ignored its sign)' };
      const ranges = items.map(i => `0 -> ${i.step}` + (i.ts !== null ? ` | ${i.ts}` : ''));
      const now = f.kind === 's'
        ? `* [${ranges.join(', ')}]${suffix}`
        : `. [${ranges.map(r => `[${r}]`).join(', ')}]${suffix}`;
      return { start: opStart, end: yEnd, now: sp + now };
    }
    case 'f': {
      if (suffix) return { reason: 'a repeat on the argument of f' };
      if (items.some(i => negativeTs(i.ts))) return { reason: 'a negative timeScale on the right of f (old f kept it on the copy)' };
      const parts = ['0'];
      for (const i of items) {
        const ts = negate(i.ts);
        if (ts === null) return { reason: 'a timeScale on the right of f that the tool cannot negate' };
        parts.push(`${isRest(i.step) ? '0' : i.step} | ${ts}`);
      }
      return { start: opStart, end: yEnd, now: sp + `* [${parts.join(', ')}]` };
    }
    case 'l': case '.l': {
      if (suffix) return { reason: 'a repeat on the argument of ' + f.kind };
      if (/^\s*@/.test(xText)) return { reason: 'a lens on an at-index target' };
      if (f.kind === '.l' && items.length > 1) return { reason: '.l with more than one window' };
      const ts = items[0].ts;
      for (const i of items) {
        if (isRest(i.step)) return { reason: 'a rest on the right of ' + f.kind };
        if (!/^-?\d+$/.test(i.step)) return { reason: 'a window that is not a whole number' };
        if (Number(i.step) === 0) return { reason: 'a window of 0 (the lens did nothing)' };
        if (negativeTs(i.ts)) return { reason: 'a negative timeScale on the right of ' + f.kind };
        if (i.ts !== ts) return { reason: 'windows with different timeScales' };
      }
      let name = xText.trim(), binding = null;
      // An unlocked name (?=) makes its choices again at each read, and the
      // p form reads it two or three times.
      if (isName(name) && new RegExp(`(^|[\\n;])\\s*${name}\\s*\\?=`).test(text)) return { reason: `a lens on an unlocked name (${name} ?=)` };
      if (!isName(name) && name !== '_') {
        if (f.stmtStart === undefined) return { reason: 'a lens outside a statement' };
        // A binding of an expression with _ is deferred, and the statement that
        // reads it no longer holds _, so it would not be a _ op.
        if (/(^|[^A-Za-z0-9_.])_(?![A-Za-z0-9_])/.test(xText)) return { reason: 'a lens on an expression with _ (bind it by hand)' };
        if (xText.includes('%')) return { reason: 'a lens on the frame (%)' };
        const sStart = at(f.stmtStart);
        const lineStart = text.lastIndexOf('\n', sStart - 1) + 1;
        if (text.slice(lineStart, sStart).trim()) return { reason: 'a lens whose statement does not start its line' };
        // A locked binding in an unlocked statement would freeze its choices.
        if (/^[A-Za-z_]\w*\s*\?=/.test(text.slice(sStart))) return { reason: 'a lens on an expression in an unlocked statement (?=)' };
        name = newName();
        binding = { at: lineStart, text: `${text.slice(lineStart, sStart)}${name} = ${unwrap(xText.trim())}\n` };
      }
      const groups = items.map(i => {
        const k = Math.abs(Number(i.step));
        const starts = f.kind === '.l' ? `[0 -> ${name}.count - 1]`
          : Number(i.step) > 0 ? `[0 -> ${name}.count - ${k}]` : `[${name}.count - ${k} -> 0]`;
        return `[0 -> ${k - 1}] * ${starts}`;
      });
      const source = f.kind === '.l' ? `(${name}, ${name})` : name;
      const now = `${source} p (${groups.join(', ')})` + (ts !== null ? ` * [| ${ts}]` : '');
      return { start: xStart, end: yEnd, now, binding, xStart };
    }
  }
  return { reason: 'unknown operator' };
}

function lineOf(text, offset) { return text.slice(0, offset).split('\n').length; }

// One pass: rewrite the first operator that has no rewritable operator
// inside it. Returns null when nothing is left to rewrite.
function passOnce(text, state) {
  const { source, positionMap } = preprocessSource(text);
  const match = g.match(source);
  if (match.failed()) return { failed: true };
  const at = i => positionMap[i];
  const after = i => positionMap[i - 1] + 1;
  const found = sem(match).sfl();
  const used = new Set((text.match(/[A-Za-z_]\w*/g) || []));
  const newName = () => { let n = state.next; while (used.has('W' + n)) n++; state.next = n + 1; return 'W' + n; };
  const key = f => f.kind + '\u0000' + text.slice(at(f.x.source.startIdx), after(f.y.source.endIdx));
  const tries = found.map(f => ({ f, r: state.skip.has(key(f)) ? { reason: 'the rewrite does not parse' } : rewriteOne(text, f, at, after, () => 'W?') }));
  const flagged = tries.filter(t => t.r.reason);
  const inside = (a, b) => a.f.node.source.startIdx <= b.f.node.source.startIdx && b.f.node.source.endIdx <= a.f.node.source.endIdx && a !== b;
  const next = tries.find(t => !t.r.reason && !tries.some(o => !o.r.reason && inside(t, o)));
  if (!next) return { done: true, flagged };
  const saved = state.next;
  const r = rewriteOne(text, next.f, at, after, newName);
  const before = text.slice(r.start, r.end);
  let out = text.slice(0, r.start) + r.now + text.slice(r.end);
  if (r.binding) out = out.slice(0, r.binding.at) + r.binding.text + out.slice(r.binding.at);
  // A rewrite that does not parse (an argument the reader let through) is
  // not made: the operator is listed, and the other operators go on.
  if (g.match(preprocessSource(out).source).failed()) {
    state.skip.add(key(next.f));
    state.next = saved;
    return { text, again: true };
  }
  const line = lineOf(text, r.start);
  if (r.binding) {
    const at = lineOf(text, r.binding.at);
    state.bindings = state.bindings.map(b => (b >= at ? b + 1 : b));
    state.bindings.push(at);
  }
  return { text: out, edit: { line, before: before.trim(), after: (r.binding ? r.binding.text.trim() + ' ; ' : '') + r.now.trim() } };
}

export function migrateStepsFoldLens(input) {
  const text = String(input);
  if (!/(^|[^A-Za-z0-9_])\.?[sfl]([^A-Za-z0-9_]|$)/.test(text)) return { text, edits: [], flagged: [], failed: false };
  // bindings: the lines (in the text being rewritten) of the name bindings
  // added so far, so that every report gives a line of the input.
  const state = { next: 1, skip: new Set(), bindings: [] };
  const inputLine = line => line - state.bindings.filter(b => b < line).length;
  let cur = text;
  const edits = [];
  // Each pass rewrites one operator or skips one, so the passes are bounded by
  // the operators of the input (a rewrite adds none of the five).
  const limit = 2 * ((text.match(/[sfl]/g) || []).length + 1);
  for (let n = 0; n <= limit; n++) {
    const r = passOnce(cur, state);
    if (r.failed) return { text, edits: [], flagged: [], failed: true };
    if (r.again) continue;
    if (r.done) {
      const map = preprocessSource(cur).positionMap;
      const flagged = r.flagged.map(t => ({
        line: inputLine(lineOf(cur, map[t.f.op.source.startIdx])),
        text: cur.slice(map[t.f.x.source.startIdx], map[t.f.y.source.endIdx - 1] + 1).trim(),
        reason: t.r.reason,
      }));
      return { text: cur, edits, flagged, failed: false };
    }
    edits.push({ line: inputLine(r.edit.line), before: r.edit.before, after: r.edit.after });
    cur = r.text;
  }
  throw new Error('migrate-steps-fold-lens: too many rewrites');
}

export default migrateStepsFoldLens;

export const SEEDS = ['sfl-1', 'sfl-2', 'sfl-3', 'sfl-4'];

// The pips of every voice under a seed, as a string, or null if the program
// does not run.
export function outputOf(text, seed, legacy = false) {
  const saved = G.CRUX_SEED;
  G.CRUX_SEED = seed;
  try {
    const run = () => interp(text);
    const r = legacy ? withLegacy(run) : run();
    return JSON.stringify([r.sections.map(s => s.values.map(p =>
      [p.step, p.timeScale, p.tag ?? null, p.diad ?? null])), r.duration]);
  } catch (e) {
    return null;
  } finally {
    G.CRUX_SEED = saved;
  }
}

// One program: the rewrite, whether the new text runs, and whether its notes
// changed under any of the seeds. `changed` is null when the old text does
// not run.
export function migrateAndCheck(input) {
  const res = migrateStepsFoldLens(input);
  if (!res.edits.length) return { ...res, changed: false, runs: true };
  let changed = false, runs = true, compared = true;
  for (const seed of SEEDS) {
    const before = outputOf(input, seed, true);
    const now = outputOf(res.text, seed, false);
    if (now === null) runs = false;
    if (before === null) compared = false;
    else if (before !== now) changed = true;
  }
  return { ...res, runs, changed: compared ? changed : null };
}

// Every string in a JSON value that holds a program with one of the five
// operators. A string with no mot ([) is not taken for a program.
function rewriteJson(value, report, keys = null, path = '', key = null) {
  if (typeof value === 'string') {
    if (!value.includes('[')) return value;
    if (keys && !keys.has(key)) return value;
    const r = migrateAndCheck(value);
    if (!r.edits.length && !r.flagged.length) return value;
    report.push({ ...r, path: path || '$' });
    // A rewrite that changes the notes or does not run is reported, not kept.
    return r.changed || !r.runs ? value : r.text;
  }
  if (Array.isArray(value)) return value.map((v, i) => rewriteJson(v, report, keys, `${path}[${i}]`, key));
  if (value && typeof value === 'object') {
    // fromEntries defines each key, so an own key __proto__ is kept as data.
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewriteJson(v, report, keys, `${path}.${k}`, k)]));
  }
  return value;
}

// Run as a script: compare real paths, so that spaces (URL-encoded in
// import.meta.url) and symlinks do not hide the CLI.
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
    console.error('migrate-steps-fold-lens: --json needs file names');
    process.exitCode = 2;
  } else if (files.length === 0) {
    // stdin: the rewrite only when it keeps the notes and runs; otherwise the
    // input as it is, a message, and a nonzero exit.
    const input = fs.readFileSync(0, 'utf8');
    const r = migrateAndCheck(input);
    const bad = r.failed ? 'does not parse' : r.changed ? 'the notes change' : !r.runs ? 'the new text does not run' : null;
    process.stdout.write(bad ? input : r.text);
    if (bad) console.error('migrate-steps-fold-lens: not rewritten: ' + bad);
    if (bad || r.flagged.length) process.exitCode = 1;
    for (const f of r.flagged) console.error(`line ${f.line}: LEFT AS WRITTEN: ${f.text}  (${f.reason})`);
  } else {
    let changedFiles = 0, operators = 0, differ = 0, broken = 0, unparsed = 0, notCompared = 0, left = 0;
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
        results = r.edits.length || r.flagged.length ? [r] : [];
        text = r.text;
      }
      if (!results.length) continue;
      if (results.some(r => r.edits.length)) changedFiles++;
      for (const r of results) {
        const where = `${file}${r.path ? ' ' + r.path : ''}`;
        operators += r.edits.length;
        if (!quiet) for (const e of r.edits) console.log(`${where}:${e.line}: ${e.before}  ->  ${e.after}`);
        for (const f of r.flagged) { left++; console.log(`${where}:${f.line}: LEFT AS WRITTEN: ${f.text}  (${f.reason})`); }
        if (r.changed) { differ++; console.log(`${where}: NOTES CHANGED`); }
        if (r.changed === null) notCompared++;
        if (!r.runs) { broken++; console.log(`${where}: the new text does not run`); }
      }
      // A file is written only when every rewrite in it keeps the notes and
      // runs (in --json mode such strings were kept as they were).
      if (write && !json && results.some(r => r.changed || !r.runs)) console.log(`${file}: NOT WRITTEN`);
      // Only when a rewrite was kept: --json writes the whole document again.
      else if (write && (json ? results.some(r => r.edits.length && !r.changed && r.runs) : text !== before)) fs.writeFileSync(file, text);
    }
    console.log(`${changedFiles} file(s) ${write ? 'rewritten' : 'would change'}, ${operators} operator(s)` +
      `, ${differ} program(s) with changed notes, ${broken} that do not run, ${unparsed} not parsed, ${left} operator(s) left as written.`);
    if (notCompared) console.log(`${notCompared} program(s) not compared: the old text does not run.`);
    if (differ || broken || left) process.exitCode = 1;
  }
}
