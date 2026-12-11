#!/usr/bin/env node
// Rewrite Crux 13.0 programs in the forms of Crux 14.0 (user operators, see
// docs/plans/user-operators.md). Text in, text out.
//
//   node tools/migrate-user-operators.js file...          print the changes
//   node tools/migrate-user-operators.js --write file...  rewrite the files in place
//   node tools/migrate-user-operators.js --json file...   rewrite the string fields of
//                                                          JSON files that hold programs
//   node tools/migrate-user-operators.js --json --keys code,program file...
//                                                          only strings under these property names
//   node tools/migrate-user-operators.js --js file...     rewrite only the pins in the
//                                                          string literals of JavaScript
//                                                          files (tests); nothing is run
//   node tools/migrate-user-operators.js --old bundle.cjs ...  read the 13.0.0 bundle from this file
//   node tools/migrate-user-operators.js < in.crux > out.crux
//
// The input is read as Crux 13.0. The rewrite:
//
//   {0, 1}$         {0, 1}==         the pin of a curly (frozen)
//   {0, 1}$beef     {0, 1}==beef     frozen-seeded
//   {0, 1} $        {0, 1}==         a space before the pin goes
//   X @ [@1 keep]   X @ [@1 [keep]]  keep is open (it has a free _): in 14.0
//                                    an open name in an entry is a call
//
// An entry whose value starts with an open name but is more than the name
// (@1 keep * [2]) is not rewritten. It is reported: in 14.0 it is a call.
//
// Every program that runs as 13.0 is run as 14.0 too, rewritten or not, under
// four run seeds (Math.random seeded too): the original text on 13.0 against
// the new text on 14.0. The pips must stay the same: steps, timeScales,
// rests, diads and key contexts.
//
// A seeded curly ({...}?name, {...}==name) draws from its place in the text.
// "==" is one character longer than "$" and "[keep]" two longer than "keep",
// so a seeded draw after such a rewrite can change. When the pips change and
// a seeded curly stands after an edit that moved the text, the rewrite is
// kept and reported as "seeded draw moved": the new text gives its new notes
// on every run. Any other change of the pips leaves the program as written,
// reported.
//
// A text that does not parse as 13.0 but parses as 14.0 is taken for 14.0
// text and left alone, so a second run changes nothing. Comments are not
// touched.
//
// Old semantics: the tool runs the 13.0.0 bundle (dist/crux.cjs of commit
// 1e872e7) in a separate vm context, read from git history, or from the file
// given with --old (or the environment variable CRUX_13_BUNDLE). The bundle is
// never copied into the repo.
//
// Module API: migrateUserOperators(text) -> { text, edits, reports, status }.
// status is 'rewritten', 'unchanged', 'current' (14.0 text), 'left' (reported
// and not rewritten) or 'failed' (does not run as 13.0, or 14.0 text that
// does not run as 14.0: `failedIn` and `error`). Each edit is { line, before,
// after }; each report is { line, text, reason, blocking }; seededDrawMoved
// is true when a rewritten program changed its notes that way.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import '../src/index.js';
import { jsonStrings, writeAtomic } from './migrate-range.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const G = globalThis.golden;
const I = G._cruxInternals;

// The 13.0.0 bundle: the last commit of 13.0.
const OLD_REF = '1e872e7';
let oldBundlePath = process.env.CRUX_13_BUNDLE || null;
let OLD = null;
export function setOldBundle(file) { oldBundlePath = file; OLD = null; }

// The 13.0.0 interpreter and grammar, in a vm context of their own so that
// they do not touch this checkout's golden object.
function old() {
  if (OLD) return OLD;
  const code = oldBundlePath
    ? fs.readFileSync(oldBundlePath, 'utf8')
    : execFileSync('git', ['-C', ROOT, 'show', `${OLD_REF}:dist/crux.cjs`],
      { encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } });
  const ctx = vm.createContext({ require: createRequire(path.join(ROOT, 'package.json')), console });
  vm.runInContext(code, ctx, { filename: 'crux-13.0.0.cjs' });
  const golden = vm.runInContext('golden', ctx);
  if (golden.cruxVersion !== '13.0.0') throw new Error(`migrate-user-operators: the old bundle is version ${golden.cruxVersion}; the baseline is 13.0.0`);
  OLD = { golden, g: vm.runInContext('g', ctx), preprocess: golden._cruxInternals.preprocessSource, math: vm.runInContext('Math', ctx) };
  return OLD;
}

export const SEEDS = ['uo-1', 'uo-2', 'uo-3', 'uo-4'];

// A generator for Math.random, from the seed, as in tools/migrate-range.js.
function seededRandom(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let x = h >>> 0 || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}

// The pips of every voice under a seed, as a string, or null with the error.
function outputOf(golden, text, seed) {
  const saved = golden.CRUX_SEED;
  const math = golden === G ? Math : old().math;
  const random = math.random;
  golden.CRUX_SEED = seed;
  math.random = seededRandom(seed);
  try {
    const r = golden.crux_interp(text);
    const key = k => (k ? [k.ctx ?? null, k.area ?? null, k.base ?? null] : null);
    const pip = p => [p.step, p.timeScale, p.tag ?? null, p.diad ?? null, key(p.key)];
    return { out: JSON.stringify([r.sections.map(s => s.values.map(pip)), r.duration]) };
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

// Apply edits from the end.
function apply(text, edits) {
  let out = text;
  for (const e of [...edits].sort((a, b) => b.start - a.start)) out = out.slice(0, e.start) + e.now + out.slice(e.end);
  return out;
}

function lineEdits(a, b) {
  const x = a.split('\n'), y = b.split('\n');
  const edits = [];
  if (x.length === y.length) x.forEach((l, i) => { if (l !== y[i]) edits.push({ line: i + 1, before: l.trim(), after: y[i].trim() }); });
  else if (a !== b) edits.push({ line: 1, before: '(whole text)', after: '(see file)' });
  return edits;
}

// The edits for a 13.0 text, and the reports for what is not rewritten.
function collect(text) {
  const sites = I.migrationSites(text);
  const edits = [];
  const reports = [];
  if (!sites) return null;
  for (const pin of sites.pins) {
    // The "$" and any space or tab between it and the "}".
    let a = pin.start;
    while (a > 0 && /[ \t]/.test(text[a - 1])) a--;
    if (text[a - 1] !== '}' || text[pin.start] !== '$') {
      reports.push({ line: lineOf(text, pin.start), text: text.slice(pin.start, pin.end), reason: 'a pin the tool cannot place', blocking: true });
      continue;
    }
    edits.push({ start: a, end: pin.start + 1, now: '==' });
  }
  for (const e of sites.entries) {
    if (e.lone) edits.push({ start: e.start, end: e.end, now: `[${e.name}]` });
    else reports.push({ line: lineOf(text, e.start), text: text.slice(e.start, e.end), reason: `"${e.name}" is open, so this entry is a call in 14.0; it is not rewritten`, blocking: false });
  }
  return { edits, reports };
}

// Compare two runs under each seed: { same, seed, oldError, newError }.
function compare(runA, runB) {
  for (const seed of SEEDS) {
    const a = runA(seed), b = runB(seed);
    if (a.out === null) return { same: false, oldError: a.error };
    if (b.out === null) return { same: false, newError: b.error };
    if (a.out !== b.out) return { same: false, seed };
  }
  return { same: true };
}

// True when a seeded curly stands after an edit that changed the length of
// the text: its draw can move.
function seededAfterMove(text, edits) {
  const moved = edits.filter(e => e.now.length !== e.end - e.start).map(e => e.start);
  if (!moved.length) return false;
  const first = Math.min(...moved);
  return /\}\s*(\$|\?)[A-Za-z0-9_]/.test(text.slice(first));
}

// The rewrite alone, with no run and no compare: the new text, or the text
// as it is when it does not parse.
export function rewriteText(input) {
  const text = String(input);
  const found = collect(text);
  return found ? apply(text, found.edits) : text;
}

export function migrateUserOperators(input) {
  const text = String(input);
  const base = { text, edits: [], reports: [] };
  const O = old();
  const match = O.g.match(O.preprocess(text).source);
  if (match.failed()) {
    let current = true;
    try { G.parse(text); } catch (e) { current = false; }
    if (!current) {
      return { ...base, status: 'failed', failedIn: '13.0', error: match.shortMessage || match.message.split('\n')[0] };
    }
    for (const seed of SEEDS) {
      const r = outputOf(G, text, seed);
      if (r.out === null) return { ...base, status: 'failed', failedIn: '14.0', error: r.error };
    }
    return { ...base, status: 'current' };
  }
  const before = outputOf(O.golden, text, SEEDS[0]);
  if (before.out === null) return { ...base, status: 'failed', failedIn: '13.0', error: before.error };
  const found = collect(text);
  if (!found) return { ...base, status: 'failed', failedIn: '13.0', error: 'the 14.0 parse does not read it' };
  const { edits, reports } = found;
  if (reports.some(r => r.blocking)) return { ...base, reports, status: 'left' };
  const leave = reason => ({ ...base, reports: [...reports, { line: 1, text: '', reason, blocking: true }], status: 'left' });
  const out = apply(text, edits);
  const c = compare(s => outputOf(O.golden, text, s), s => outputOf(G, out, s));
  let seededDrawMoved = false;
  if (!c.same) {
    if (c.oldError) return { ...base, reports, status: 'failed', failedIn: '13.0', error: c.oldError };
    const what = edits.length ? 'the new text' : 'the text, which needs no rewrite,';
    if (c.newError) return leave(`${what} does not run as 14.0: ${c.newError}`);
    if (!seededAfterMove(text, edits)) return leave(`${edits.length ? 'the pips change' : 'the pips change under 14.0 with no rewrite'} (seed ${c.seed})`);
    seededDrawMoved = true;
    reports.push({ line: 1, text: '', reason: `seeded draw moved (seed ${c.seed}): a seeded curly stands after a rewrite that moved the text`, blocking: false });
  }
  if (!edits.length) return { ...base, reports, status: 'unchanged' };
  return { text: out, edits: lineEdits(text, out), reports, status: 'rewritten', seededDrawMoved };
}

export default migrateUserOperators;

// Every string in a JSON text that holds a program: under one of `keys`, or,
// with no keys, any string with a mot ([). Only the rewritten program strings
// change in the text.
export function rewriteJsonText(src, keys = null) {
  const results = [];
  let text = src;
  for (const t of jsonStrings(src).reverse()) {
    if (keys ? !keys.has(t.key) : !t.value.includes('[')) continue;
    const r = migrateUserOperators(t.value);
    if (r.status === 'current' || (r.status === 'unchanged' && !r.reports.length)) continue;
    results.unshift({ ...r, path: t.path });
    if (r.status === 'rewritten') text = text.slice(0, t.start) + JSON.stringify(r.text) + text.slice(t.end);
  }
  return { text, results };
}

// The pins in the string literals of a JavaScript file (a test source): "$"
// after a "}", with any space or tab between, becomes "==". A template
// literal with a placeholder is left alone and counted in `skipped`: there a
// "}" can close the placeholder. Nothing is run: the tests that hold the
// programs check them.
export function rewriteJsPins(src) {
  let count = 0, skipped = 0;
  const literal = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
  const text = src.replace(literal, lit => {
    if (lit[0] === '`' && lit.includes('${')) {
      if (/\}[ \t]*\$(?!\{)/.test(lit)) skipped++;
      return lit;
    }
    return lit.replace(/\}[ \t]*\$/g, () => { count++; return '}=='; });
  });
  return { text, count, skipped };
}

function parseArgs(args) {
  const opts = { write: false, json: false, js: false, quiet: false, keys: null, old: null, files: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--write') opts.write = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--js') opts.js = true;
    else if (a === '--quiet') opts.quiet = true;
    else if (a === '--keys' || a === '--old') {
      if (i + 1 >= args.length) throw new Error(`${a} needs a value`);
      const v = args[++i];
      if (a === '--keys') opts.keys = new Set(v.split(',').filter(Boolean));
      else opts.old = v;
    } else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else opts.files.push(a);
  }
  return opts;
}

const failText = r => `does not run as ${r.failedIn}; left alone: ${r.error}`;

const realArg = () => { try { return fs.realpathSync(path.resolve(process.argv[1])); } catch (e) { return null; } };
if (process.argv[1] && fileURLToPath(import.meta.url) === realArg()) {
  let opts;
  try { opts = parseArgs(process.argv.slice(2)); } catch (e) { console.error('migrate-user-operators: ' + e.message); process.exit(2); }
  const { write, json, js, quiet, keys, files } = opts;
  if (opts.old) setOldBundle(opts.old);
  if (files.length === 0 && (json || js)) {
    console.error('migrate-user-operators: --json and --js need file names');
    process.exitCode = 2;
  } else if (files.length === 0) {
    const r = migrateUserOperators(fs.readFileSync(0, 'utf8'));
    process.stdout.write(r.text);
    for (const f of r.reports) console.error(`line ${f.line}: ${f.blocking ? 'LEFT' : 'NOTE'}: ${f.text}  (${f.reason})`);
    if (r.status === 'failed') console.error('migrate-user-operators: ' + failText(r));
    if (r.status === 'left' || r.status === 'failed') process.exitCode = 1;
  } else {
    let changedFiles = 0, programs = 0, left = 0, failed = 0, moved = 0, pins = 0;
    for (const file of files) {
      const before = fs.readFileSync(file, 'utf8');
      let results = [], text;
      if (js) {
        const r = rewriteJsPins(before);
        text = r.text;
        pins += r.count;
        if (r.count && !quiet) console.log(`${file}: ${r.count} pin${r.count === 1 ? '' : 's'}`);
        if (r.skipped) console.log(`${file}: ${r.skipped} template literal${r.skipped === 1 ? '' : 's'} with a placeholder and a "}$" left alone: check by hand`);
      } else if (json) {
        ({ text, results } = rewriteJsonText(before, keys));
      } else {
        const r = migrateUserOperators(before);
        results = (r.status === 'unchanged' && !r.reports.length) || r.status === 'current' ? [] : [r];
        text = r.text;
      }
      for (const r of results) {
        const where = `${file}${r.path ? ' ' + r.path : ''}`;
        if (r.status === 'rewritten') programs++;
        if (r.seededDrawMoved) moved++;
        if (!quiet) for (const e of r.edits) console.log(`${where}:${e.line}: ${e.before}  ->  ${e.after}`);
        for (const f of r.reports) console.log(`${where}:${f.line}: ${f.blocking ? 'LEFT' : 'NOTE'}: ${f.text}  (${f.reason})`);
        if (r.status === 'left') left++;
        if (r.status === 'failed') { failed++; console.log(`${where}: ${failText(r)}`); }
      }
      if (text !== before) {
        changedFiles++;
        if (write) writeAtomic(file, text);
      }
    }
    const verb = write ? 'rewrote' : 'would rewrite';
    console.log(js
      ? `migrate-user-operators: ${verb} ${pins} pin${pins === 1 ? '' : 's'} in ${changedFiles} file${changedFiles === 1 ? '' : 's'}`
      : `migrate-user-operators: ${verb} ${programs} program${programs === 1 ? '' : 's'} in ${changedFiles} file${changedFiles === 1 ? '' : 's'}; ${moved} with a seeded draw moved, ${left} left, ${failed} that do not run`);
    if (left || failed) process.exitCode = 1;
  }
}
