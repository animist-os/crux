#!/usr/bin/env node
// Rewrite ranges, @ index ranges and postfix steps in the forms of Crux 13.0.
// Text in, text out.
//
//   node tools/migrate-range.js file...              print the changes
//   node tools/migrate-range.js --write file...      rewrite the files in place
//   node tools/migrate-range.js --json file...       rewrite the string fields of
//                                                    JSON files that hold programs
//   node tools/migrate-range.js --json --keys code,program file...
//                                                    only strings under these property names
//   node tools/migrate-range.js --old bundle.cjs ... read the 12.2.0 bundle from this file
//   node tools/migrate-range.js < in.crux > out.crux
//
// The input is read as Crux 12.2.0. The rewrite (see docs/plans/dotdot-range.md):
//
//   [0 -> 3]           [0...3]           also chains, curlies, RandNum ranges and diads
//   X @ [@1..2 * 7]    X @ [@1...2 * 7]  the old inclusive index range
//   X s                X ...
//   X s k              (X ^ 1/k) ... ^ k
//   X s k ^ 2          ((X ^ 1/k) ... ^ k) ^ 2
//   [0, .5]            [0, 0.5]
//
// Each program is run as 12.2.0 before and as 13.0 after, under four run
// seeds (Math.random seeded too), and the pips must stay the same: steps, timeScales, rests, diads and
// key contexts. For X s k the rewrite is checked on its own, on 12.2.0, by the
// count, time and rounded pitch of each note, because (X ^ 1/k) ... ^ k can
// differ from X s k in the last bits of a step.
//
// A program is left as written, and reported, when its pips change, when it
// does not run as 12.2.0, when the new text does not run, when a range has |
// on an end (13.0 gives an error), or when X s k has a curly or an unlocked
// name (K ?= ...) as k (each factor of the compound form would draw again).
// Also reported, but rewritten: a range in a curly with an end that the tool
// cannot prove whole (13.0 gives an error for a fractional end there), and a
// name `indexes` (A . indexes reads the new property).
//
// A text that does not parse as 12.2.0 but parses as 13.0 is taken for 13.0
// text and left alone, so a second run changes nothing. Comments are not
// touched. The count of @a..b entries is reported: 13.0 reads an old @1..3 as
// pip 2 only.
//
// Old semantics: the tool runs the 12.2.0 bundle (dist/crux.cjs of commit
// cd63e35) in a separate vm context, read from git history, or from the file
// given with --old (or the environment variable CRUX_12_BUNDLE). The bundle is
// never copied into the repo.
//
// Module API: migrateRange(text) -> { text, edits, reports, atRanges, status }.
// status is 'rewritten', 'unchanged', 'current' (13.0 text), 'left' (reported
// and not rewritten) or 'failed' (does not run as 12.2.0; error in `error`).
// Each edit is { line, before, after }; each report is { line, text, reason,
// blocking }.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { g as newGrammar } from '../src/grammar.js';
import '../src/index.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

// The interpreter of this checkout, kept at import.
const G = globalThis.golden;
const newPreprocess = G._cruxInternals.preprocessSource;

// The 12.2.0 commit, whose dist/crux.cjs is the old bundle.
const OLD_REF = 'cd63e35';
let oldBundlePath = process.env.CRUX_12_BUNDLE || null;
let OLD = null;

export function setOldBundle(file) { oldBundlePath = file; OLD = null; }

// The 12.2.0 interpreter and grammar, in a vm context of their own so that
// they do not touch this checkout's golden object.
function old() {
  if (OLD) return OLD;
  const code = oldBundlePath
    ? fs.readFileSync(oldBundlePath, 'utf8')
    : execFileSync('git', ['-C', ROOT, 'show', `${OLD_REF}:dist/crux.cjs`], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const ctx = vm.createContext({ require: createRequire(path.join(ROOT, 'package.json')), console });
  vm.runInContext(code, ctx, { filename: 'crux-12.2.0.cjs' });
  const golden = vm.runInContext('golden', ctx);
  if (!/^12\.2\./.test(golden.cruxVersion || '')) throw new Error(`migrate-range: the old bundle is ${golden.cruxVersion}, not 12.2.x`);
  OLD = { golden, g: vm.runInContext('g', ctx), preprocess: golden._cruxInternals.preprocessSource, math: vm.runInContext('Math', ctx) };
  return OLD;
}

export const SEEDS = ['range-1', 'range-2', 'range-3', 'range-4'];

const round = (x, d = 1e6) => (typeof x === 'number' ? Math.round(x * d) / d : x);
const deep = (v, f) => (Array.isArray(v) ? v.map(x => deep(x, f)) : f(v));

// A generator for Math.random, from the seed. Some draws do not use the run
// seed (a repeat count on a mot that has no generator of its own draws from
// Math.random), so both versions get the same stand-in for it.
function seededRandom(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let x = h >>> 0 || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}

// The pips of every voice under a seed, as a string, or null with the error.
// loose: rounded steps and times, for X s k.
function outputOf(golden, text, seed, loose = false) {
  const saved = golden.CRUX_SEED;
  const math = golden === G ? Math : old().math;
  const random = math.random;
  golden.CRUX_SEED = seed;
  math.random = seededRandom(seed);
  try {
    const r = golden.crux_interp(text);
    const key = k => (k ? [k.ctx ?? null, k.area ?? null, k.base ?? null] : null);
    const pip = p => loose
      ? [round(p.step, 1), round(p.timeScale), p.tag ?? null, deep(p.diad ?? null, x => round(x, 1))]
      : [p.step, p.timeScale, p.tag ?? null, p.diad ?? null, key(p.key)];
    return { out: JSON.stringify([r.sections.map(s => s.values.map(pip)), loose ? round(r.duration) : r.duration]) };
  } catch (e) {
    return { out: null, error: String(e && e.message || e).split('\n')[0] };
  } finally {
    golden.CRUX_SEED = saved;
    math.random = random;
  }
}
export const oldOutput = (text, seed = SEEDS[0]) => outputOf(old().golden, text, seed).out;
export const newOutput = (text, seed = SEEDS[0]) => outputOf(G, text, seed).out;

function lineOf(text, offset) { return text.slice(0, offset).split('\n').length; }
function lineAround(text, offset) {
  const s = text.lastIndexOf('\n', offset - 1) + 1;
  const e = text.indexOf('\n', offset) < 0 ? text.length : text.indexOf('\n', offset);
  return text.slice(s, e).trim();
}

// ---- Whole-number proof for a range end in a curly ----

function bindingOf(name, text) {
  const m = new RegExp(`(?:^|[\\n;])[ \\t]*${name}[ \\t]*(\\?=|=)[ \\t]*([^\\n;]*)`).exec(text);
  return m ? { locked: m[1] === '=', rhs: m[2].replace(/\/\/.*$/, '').trim() } : null;
}

function provablyWhole(t, text, depth = 0) {
  t = t.trim();
  if (depth > 8) return false;
  if (/^[+-]?\d+$/.test(t)) return true;
  if (/^\[[^\[\],|]*\]$/.test(t)) return provablyWhole(t.slice(1, -1), text, depth + 1);
  if (/^\{[^{}]*\}[$?\w]*$/.test(t)) {
    const body = t.slice(1, t.indexOf('}'));
    return body.split(',').every(e => e.split('->').every(x => provablyWhole(x, text, depth + 1)));
  }
  if (/[/]|\d\.\d|\.duration/.test(t)) return false;
  // Arithmetic with + - * on whole numbers, counts and names bound to them.
  const parts = t.replace(/\b[A-Za-z_]\w*\.(count|length|indexes)\b/g, '0').split(/[-+*()\s]+/).filter(Boolean);
  if (!parts.length) return false;
  return parts.every(p => {
    if (/^\d+$/.test(p)) return true;
    if (!/^[A-Za-z_]\w*$/.test(p)) return false;
    const b = bindingOf(p, text);
    return !!b && provablyWhole(b.rhs, text, depth + 1);
  });
}

// ---- The edits ----

const PIPE_ON_RANGE = new Set([
  'MotNum_rangeWithTimeMulPipeImplicit', 'MotNum_rangeWithTimeDivPipe',
  'Pip_rangeWithTimeMulPipeImplicit', 'Pip_rangeWithTimeDivPipe',
]);
const ARROW_RULES = new Set(['Range_inclusive', 'RefRange', 'MotRange']);

// Walk the 12.2.0 tree of text. Returns { edits, reports, atRanges } with
// offsets in text. An edit is { start, end, now, old?, order }: `old` is the
// text the edit has in the 12.2.0 form of the program (only X s k has one).
function collect(text, match, positionMap) {
  const at = i => positionMap[i];
  const after = i => positionMap[i - 1] + 1;
  const edits = [], reports = [];
  let atRanges = 0;
  const report = (offset, reason, blocking) => reports.push({ offset, line: lineOf(text, offset), text: lineAround(text, offset), reason, blocking });

  function walk(node, stack, inDiad) {
    if (node.isTerminal()) return;
    const name = node.ctorName;
    if (name === '_iter') { for (const c of node.children) walk(c, stack, inDiad); return; }
    const kids = node.children;

    if (ARROW_RULES.has(name)) {
      // The "->" of a chain sit in an _iter node. Spaces around one go.
      const arrows = kids.flatMap(k => (k.ctorName === '_iter' ? k.children : [k]))
        .filter(k => k.isTerminal() && k.sourceString === '->');
      for (const k of arrows) {
        let s = at(k.source.startIdx), e = after(k.source.endIdx);
        while (s > 0 && /[ \t]/.test(text[s - 1])) s--;
        while (e < text.length && /[ \t]/.test(text[e])) e++;
        edits.push({ start: s, end: e, now: '...', order: 1 });
      }
      if (name === 'RefRange' && stack.some(a => a.ctorName === 'CurlyEntry_range')) {
        for (const end of kids.filter(k => k.ctorName === 'RefRangeEnd')) {
          if (!provablyWhole(end.sourceString, text)) {
            report(at(end.source.startIdx), `a range end in a curly that the tool cannot prove whole (${end.sourceString.trim()}): 13.0 gives an error for a fractional end there`, false);
          }
        }
      }
    }

    if (PIPE_ON_RANGE.has(name) && !inDiad) {
      report(at(node.source.startIdx), 'a range with | on an end: 13.0 gives an error. Write [a...b] * [0|t], or [a | t, a..b, b | t]', true);
    }

    if (name === 'AtTarget_range') {
      atRanges++;
      const dots = kids.find(k => k.isTerminal() && k.sourceString === '..');
      edits.push({ start: at(dots.source.startIdx), end: after(dots.source.endIdx), now: '...', order: 1 });
    }

    if (name === 'PostfixExpr_stepsBare') {
      const op = kids[1];
      edits.push({ start: at(op.source.startIdx), end: after(op.source.endIdx), now: '...', old: 's', order: 1 });
    }

    if (name === 'PostfixExpr_stepsArg') {
      const [x, , arg] = kids;
      const k = arg.sourceString.trim();
      const xStart = at(x.source.startIdx), xEnd = after(x.source.endIdx), end = after(node.source.endIdx);
      const kind = arg.children[0].ctorName;
      let inv = null, why = null;
      if (kind === 'PostfixArg_frac') {
        const [a, b] = k.split('/').map(t => t.trim());
        inv = a === '1' ? b : /^\d+$/.test(a) ? `${b}/${a}` : `[${b}/${a}]`;
      } else if (kind === 'PostfixArg_name' || /^[A-Za-z_]/.test(k)) {
        const nm = /^[A-Za-z_]\w*/.exec(k)[0];
        const b = bindingOf(nm, text);
        if (nm === '_') why = `the step size ${k} reads the voice`;
        else if (!b) why = `the step size ${k} is not bound in the program`;
        else if (!b.locked) why = `the step size ${k} is an unlocked name (${nm} ?=): bind it with = first`;
        else inv = `[1/${k}]`;
      } else if (/\{/.test(k)) {
        why = `the step size ${k} is a curly: bind it to a locked name first (K = ${k})`;
      } else {
        inv = /^\d+$/.test(k) ? `1/${k}` : `[1/${k}]`;
      }
      if (why) {
        report(at(node.source.startIdx), `X s k not rewritten: ${why}, then write (X ^ [1/K]) ... ^ K`, true);
      } else {
        // Parentheses around the whole form unless it is the whole expression.
        const expr = [...stack].reverse().find(a => a.ctorName === 'Expr');
        const whole = expr && expr.sourceString.trim() === node.sourceString.trim();
        const open = whole ? '(' : '((';
        const close = whole ? '' : ')';
        edits.push({ start: xStart, end: xStart, now: open, old: open, order: 0 });
        edits.push({ start: xEnd, end, now: ` ^ ${inv}) ... ^ ${k}${close}`, old: ` ^ ${inv}) s ^ ${k}${close}`, order: 1 });
      }
    }

    if (name === 'number' && /^[+-]?\./.test(node.sourceString)) {
      const s = at(node.source.startIdx) + (/^[+-]/.test(node.sourceString) ? 1 : 0);
      edits.push({ start: s, end: s, now: text[s - 1] === '.' ? ' 0' : '0', order: 2 });
    }

    if (name === 'ident' && node.sourceString === 'indexes') {
      report(at(node.source.startIdx), 'a name indexes: in 13.0 A . indexes reads the property, not the name', false);
    }

    const next = [...stack, node];
    kids.forEach((c, i) => walk(c, next, inDiad || (name === 'SingleValue_diad' && i === kids.length - 1)));
  }
  // A semantics wrapper of the root gives children, ctorName and source.
  const root = OLD.g.createSemantics().addOperation('node', { _nonterminal() { return this; } })(match).node();
  walk(root, [], false);
  return { edits, reports, atRanges };
}

// Apply edits from the end; at one offset the lower order comes first.
function apply(text, edits, useOld) {
  const sorted = [...edits].sort((a, b) => b.start - a.start || b.order - a.order);
  let out = text;
  for (const e of sorted) out = out.slice(0, e.start) + (useOld ? e.old ?? text.slice(e.start, e.end) : e.now) + out.slice(e.end);
  return out;
}

function lineEdits(a, b) {
  const x = a.split('\n'), y = b.split('\n');
  const edits = [];
  if (x.length === y.length) x.forEach((l, i) => { if (l !== y[i]) edits.push({ line: i + 1, before: l.trim(), after: y[i].trim() }); });
  else if (a !== b) edits.push({ line: 1, before: '(whole text)', after: '(see file)' });
  return edits;
}

// Compare two runs under each seed: { same, seed, oldError, newError }.
function compare(runA, runB, loose) {
  for (const seed of SEEDS) {
    const a = runA(seed, loose), b = runB(seed, loose);
    if (a.out === null) return { same: false, oldError: a.error };
    if (b.out === null) return { same: false, newError: b.error };
    if (a.out !== b.out) return { same: false, seed };
  }
  return { same: true };
}

export function migrateRange(input) {
  const text = String(input);
  const base = { text, edits: [], reports: [], atRanges: 0 };
  const O = old();
  const { source, positionMap } = O.preprocess(text);
  const match = O.g.match(source);
  if (match.failed()) {
    if (newGrammar.match(newPreprocess(text).source).succeeded()) return { ...base, status: 'current' };
    return { ...base, status: 'failed', error: match.shortMessage || match.message.split('\n')[0] };
  }
  const { edits, reports, atRanges } = collect(text, match, positionMap);
  const before = outputOf(O.golden, text, SEEDS[0]);
  if (before.out === null) return { ...base, reports, atRanges, status: 'failed', error: before.error };
  if (reports.some(r => r.blocking)) return { ...base, reports, atRanges, status: 'left' };
  if (!edits.length) return { ...base, reports, atRanges, status: 'unchanged' };

  const leave = (reason) => ({ ...base, reports: [...reports, { line: 1, text: '', reason, blocking: true }], atRanges, status: 'left' });

  // X s k first, on 12.2.0: X s k against (X ^ 1/k) s ^ k, loosely.
  const mid = apply(text, edits, true);
  if (mid !== text) {
    const c = compare((s, l) => outputOf(O.golden, text, s, l), (s, l) => outputOf(O.golden, mid, s, l), true);
    if (!c.same) return leave(c.newError ? `the compound form for X s k does not run: ${c.newError}` : `the compound form for X s k gives other notes (seed ${c.seed})`);
  }
  // Then the whole rewrite: the 12.2.0 text on 12.2.0 against the new text on 13.0.
  const out = apply(text, edits, false);
  const c = compare(s => outputOf(O.golden, mid, s), s => outputOf(G, out, s));
  if (!c.same) {
    if (c.oldError) return { ...base, reports, atRanges, status: 'failed', error: c.oldError };
    if (c.newError) return leave(`the new text does not run: ${c.newError}`);
    // A seeded curly draws from its place in the text, and the rewrite moved it.
    const seeded = /\}[$?][A-Za-z0-9_]/.test(text) ? ': a seeded curly ({...}$name or ?name) draws from its place in the text, and the rewrite moved it' : '';
    return leave(`the pips change (seed ${c.seed})${seeded}`);
  }
  return { text: out, edits: lineEdits(text, out), reports, atRanges, status: 'rewritten' };
}

export default migrateRange;

// Every string in a JSON value that holds a program. A string with no mot ([)
// is not taken for a program.
function rewriteJson(value, report, keys = null, p = '', key = null) {
  if (typeof value === 'string') {
    if (!value.includes('[')) return value;
    if (keys && !keys.has(key)) return value;
    const r = migrateRange(value);
    if (r.status === 'unchanged' && !r.reports.length && !r.atRanges) return value;
    if (r.status === 'current') return value;
    report.push({ ...r, path: p || '$' });
    return r.text;
  }
  if (Array.isArray(value)) return value.map((v, i) => rewriteJson(v, report, keys, `${p}[${i}]`, key));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewriteJson(v, report, keys, `${p}.${k}`, k)]));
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
  const oldAt = args.indexOf('--old');
  if (oldAt >= 0) setOldBundle(args[oldAt + 1]);
  const keys = keysAt >= 0 ? new Set(String(args[keysAt + 1] || '').split(',').filter(Boolean)) : null;
  const files = args.filter((a, i) => !a.startsWith('--') && i !== keysAt + 1 && i !== oldAt + 1);
  if (files.length === 0 && json) {
    console.error('migrate-range: --json needs file names');
    process.exitCode = 2;
  } else if (files.length === 0) {
    const input = fs.readFileSync(0, 'utf8');
    const r = migrateRange(input);
    process.stdout.write(r.text);
    for (const f of r.reports) console.error(`line ${f.line}: ${f.blocking ? 'LEFT' : 'NOTE'}: ${f.text}  (${f.reason})`);
    if (r.status === 'failed') console.error(`migrate-range: does not run as 12.2.0: ${r.error}`);
    if (r.atRanges) console.error(`${r.atRanges} @a..b entr${r.atRanges === 1 ? 'y' : 'ies'}`);
    if (r.status === 'left' || r.status === 'failed') process.exitCode = 1;
  } else {
    let changedFiles = 0, programs = 0, left = 0, failed = 0, notes = 0, atRanges = 0;
    for (const file of files) {
      const before = fs.readFileSync(file, 'utf8');
      let results, text;
      if (json) {
        results = [];
        const indent = /^[[{]\s*\n( +)/.exec(before)?.[1].length;
        text = JSON.stringify(rewriteJson(JSON.parse(before), results, keys), null, indent) + (before.endsWith('\n') ? '\n' : '');
      } else {
        const r = migrateRange(before);
        results = r.status === 'unchanged' && !r.reports.length && !r.atRanges || r.status === 'current' ? [] : [r];
        text = r.text;
      }
      for (const r of results) {
        const where = `${file}${r.path ? ' ' + r.path : ''}`;
        atRanges += r.atRanges;
        if (r.status === 'rewritten') programs++;
        if (!quiet) for (const e of r.edits) console.log(`${where}:${e.line}: ${e.before}  ->  ${e.after}`);
        for (const f of r.reports) {
          if (f.blocking) console.log(`${where}:${f.line}: LEFT: ${f.text}  (${f.reason})`);
          else { notes++; console.log(`${where}:${f.line}: NOTE: ${f.text}  (${f.reason})`); }
        }
        if (r.status === 'left') left++;
        if (r.status === 'failed') { failed++; console.log(`${where}: does not run as 12.2.0; left alone: ${r.error}`); }
        if (r.atRanges) console.log(`${where}: ${r.atRanges} @a..b entr${r.atRanges === 1 ? 'y' : 'ies'}`);
      }
      if (text !== before) {
        changedFiles++;
        if (write) fs.writeFileSync(file, text);
      }
    }
    console.log(`${changedFiles} file(s) ${write ? 'rewritten' : 'would change'}, ${programs} program(s) rewritten, ` +
      `${left} left as written, ${failed} that do not run as 12.2.0, ${notes} note(s), ${atRanges} @a..b entr${atRanges === 1 ? 'y' : 'ies'}.`);
    if (left || failed) process.exitCode = 1;
  }
}
