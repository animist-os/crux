#!/usr/bin/env node
// Rename the names that Crux 16.0 reads as rhythms (see
// docs/plans/compact-rhythm-words.md). Text in, text out.
//
//   node tools/migrate-rhythm-words.js file...           print the changes, write nothing
//   node tools/migrate-rhythm-words.js --write file...   rewrite the files in place
//   node tools/migrate-rhythm-words.js --json file...    read the string fields of JSON
//                                                        files that hold programs
//   node tools/migrate-rhythm-words.js --json --keys code,program file...
//                                                        only strings under these property names
//   node tools/migrate-rhythm-words.js --libraries dir ...
//                                                        where the imports are (repeat it for
//                                                        more; default examples/libraries, then
//                                                        the folder of the file)
//   node tools/migrate-rhythm-words.js --unchecked ...   also rename in a program that does
//                                                        not run on its own
//   node tools/migrate-rhythm-words.js --old bundle.cjs ...
//                                                        read the old bundle from this file
//   node tools/migrate-rhythm-words.js < in.crux > out.crux
//
// A name of two or more characters with only x, o, r and _, that starts with
// a letter (xoox, rr, x_), is a rhythm since 16.0. With capitals (Xoox, RO) it
// is reserved, and a definition of it is an error. The tool gives each such
// name a plain one that the program does not use: foo, wut, bar, and so on.
// Comments are not touched. A seeded curly draws from its place in the text, so
// a new name of another length can move its draw. The notes change then, and
// the program is left.
//
// Every use is renamed with its definition: a reference, an operator call, a
// property read, a phrase in an elision, a group or a time in a rhythm. A name
// that an imported library defines gets the name that this tool gives it in
// that library, so migrate the library too.
//
// A name that neither the program nor an import defines is reported and left:
// a host can define it. With no definition the old program was an error, and
// in 16.0 the word is a rhythm. The same report comes for a score whose library
// was migrated in an earlier run, so give the score and its libraries together.
//
// Run this tool before migrate-rhythm.js and the other migration tools. They
// read a program with the current grammar, which has no such names.
//
// The program is run before and after, under four run seeds. The notes must
// stay the same, or the program is left as it was and reported. A program that
// does not run on its own (it needs a host, or an import is missing) cannot be
// compared, so it is left too. --unchecked rewrites it without the check.
//
// @0 x/_x divided x by a name _x before 16.0, and is a rhythm now. The tool
// leaves such a program for you: write @0 (x/_x).
//
// Old semantics: the 16.0.0 bundle from before the rhythm words (dist/crux.cjs
// of commit 163a243), read from git history or from the file given with --old
// (or the environment variable CRUX_NAMES_BUNDLE), in a vm context of its own.
//
// Module API: migrateRhythmWords(text, { libraries, id, unchecked }) -> { text, edits,
// reports, status }. libraries is what golden.crux_imports takes: a Map(name ->
// text), or a function(name, importer) -> text or { id, source }. id is the
// importer that the text itself is.
// status is 'rewritten', 'unchanged', 'left' (reported and not rewritten) or
// 'failed' (the old grammar does not read it). Each edit is { line, col, kind,
// before, after }; each report is { line, col, text, reason, blocking }.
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

const OLD_REF = '163a243';
let oldBundlePath = process.env.CRUX_NAMES_BUNDLE || null;
let OLD = null;
export function setOldBundle(file) { oldBundlePath = file; OLD = null; }

const RESERVED = /^[xorXOR][xorXOR_]+$/;
const IS_RHYTHM = /^[xor][xor_]+$/;
const IMPORT = /^[ \t]*\/\/[ \t]*#import\b(.*)$/gm;

function old() {
  if (OLD) return OLD;
  const code = oldBundlePath
    ? fs.readFileSync(oldBundlePath, 'utf8')
    : execFileSync('git', ['-C', ROOT, 'show', `${OLD_REF}:dist/crux.cjs`],
      { encoding: 'utf8', maxBuffer: 64 << 20, env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' } });
  const ctx = vm.createContext({ require: createRequire(path.join(ROOT, 'package.json')), console });
  vm.runInContext(code, ctx, { filename: 'crux-before-rhythm-words.cjs' });
  const golden = vm.runInContext('golden', ctx);
  // The old grammar reads xoox as a name.
  if (golden.cruxVersion !== '16.0.0' || golden._cruxInternals.isRhythmWord) {
    throw new Error('migrate-rhythm-words: the old bundle must be the 16.0.0 of before the rhythm words');
  }
  const g = vm.runInContext('g', ctx);
  // The names in a parse tree, each with the rule it stands in.
  const names = g.createSemantics().addOperation('names(rule)', {
    _nonterminal(...children) {
      const name = this.ctorName;
      if (name === 'ident' || name === 'callWord') {
        return [{ name: this.sourceString, start: this.source.startIdx, rule: name === 'callWord' ? name : this.args.rule }];
      }
      // The case (ident_single) and the plain rule wrappers keep the rule above.
      const rule = name === 'NumRef' ? this.args.rule : name;
      return children.flatMap((c, i) => c.names(/AssignStmt$/.test(name) && i === 0 ? 'definition' : rule));
    },
    _iter(...children) { return children.flatMap(c => c.names(this.args.rule)); },
    _terminal() { return []; },
  });
  OLD = { golden, g, names, math: vm.runInContext('Math', ctx) };
  return OLD;
}

const KINDS = [
  [/^definition$/, 'definition'], [/^callWord$/, 'operator call'], [/^(MemberAccess|halfRead)/, 'property read'],
  [/^elisionOp/, 'elision'], [/^rhythm/, 'rhythm'],
];
const kindOf = rule => (KINDS.find(([re]) => re.test(rule)) || [null, 'reference'])[1];

// Every name of a program as the old grammar reads it, in the order of the
// text, or null. Offsets are in the text as given.
function namesIn(text) {
  const { g, names, golden } = old();
  const { source, positionMap } = golden._cruxInternals.preprocessSource(text);
  const match = g.match(source);
  if (match.failed()) {
    // Ohm cannot write the message of every failure of this grammar.
    try { return { error: String(match.shortMessage) }; } catch (e) { return { error: 'syntax error' }; }
  }
  const byStart = new Map();
  for (const n of names(match).names('Prog')) {
    // A lookahead reads a name twice. Keep the more exact kind.
    const had = byStart.get(n.start);
    if (!had || kindOf(had.rule) === 'reference') byStart.set(n.start, n);
  }
  return {
    names: [...byStart.values()].sort((a, b) => a.start - b.start)
      .map(n => ({ name: n.name, kind: kindOf(n.rule), start: positionMap ? (positionMap[n.start] ?? n.start) : n.start })),
  };
}

// The new names, in the order they are given out. After the last one: foo2.
const PLAIN = ['foo', 'wut', 'bar', 'baz', 'qux', 'zip', 'zap', 'bop'];
function freshName(taken) {
  for (let n = 1; ; n++) {
    for (const name of PLAIN) {
      const out = n === 1 ? name : name + n;
      if (!taken.has(out)) return out;
    }
  }
}

const importsOf = text => [...text.matchAll(IMPORT)].map(m => m[1].split('//', 1)[0].trim()).filter(Boolean);

// libraries as a function(name, importer) -> { id, source } or null.
function reader(libraries) {
  return (name, importer) => {
    const entry = typeof libraries === 'function' ? libraries(name, importer) : libraries?.get(name);
    if (typeof entry === 'string') return { id: name, source: entry };
    return entry && entry.id && typeof entry.source === 'string' ? entry : null;
  };
}

// What to rename in a program. found: its names. own: the new names of the
// names it defines. imported: the new names that its imports bring in, through
// imports of imports. all: every name that the imports define. missing: each
// import with no text. clash: each name that two libraries rename in two ways,
// or whose new name another library has.
function planFor(text, id, read, seen = new Set(id ? [id] : [])) {
  const { names: found = null, error } = namesIn(text);
  const plan = { found, error, own: new Map(), imported: new Map(), all: new Set(), missing: [], clash: new Set() };
  for (const name of importsOf(text)) {
    const entry = read(name, id);
    if (!entry) { plan.missing.push(name); continue; }
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const inner = planFor(entry.source, entry.id, read, seen);
    plan.missing.push(...inner.missing);
    for (const c of inner.clash) plan.clash.add(c);
    const defined = [...inner.all, ...(inner.found || []).filter(n => n.kind === 'definition').map(n => n.name)];
    const renamed = [...inner.imported, ...inner.own];
    for (const [from, to] of renamed) {
      const other = [...plan.imported].some(([a, b]) => (a === from ? b !== to : b === to));
      if (other || plan.all.has(to)) plan.clash.add(from);
    }
    for (const [from, to] of plan.imported) if (defined.includes(to)) plan.clash.add(from);
    for (const [from, to] of renamed) plan.imported.set(from, to);
    for (const n of defined) plan.all.add(n);
  }
  const taken = new Set([...(found || []).map(n => n.name), ...plan.all, ...plan.imported.values()]);
  for (const n of found || []) {
    if (n.kind !== 'definition' || !RESERVED.test(n.name) || plan.own.has(n.name) || plan.imported.has(n.name)) continue;
    const now = freshName(taken);
    taken.add(now);
    plan.own.set(n.name, now);
  }
  return plan;
}

export const SEEDS = ['rw-1', 'rw-2', 'rw-3', 'rw-4'];
function seededRandom(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let x = h >>> 0 || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}

// The pips of every voice under a seed, or the error. The forms that 16.0
// removed run as in 15, so that an older program can be compared too.
function outputOf(golden, math, text, { libraries, id }, seed) {
  const savedSeed = golden.CRUX_SEED;
  const random = math.random;
  const legacy = golden._cruxInternals.setLegacyRhythm(true);
  const keep = golden._cruxInternals.setKeepActs(true);
  golden.CRUX_SEED = seed;
  math.random = seededRandom(seed);
  try {
    const env = importsOf(text).length ? golden.crux_imports(text, libraries || new Map(), { id }) : undefined;
    const r = golden.crux_interp(text, env);
    const key = k => (k ? [k.ctx ?? null, k.area ?? null, k.base ?? null] : null);
    const pip = p => [p.step, p.timeScale, p.tag ?? null, p._act ?? null, p.diad ?? null, key(p.key)];
    return { out: JSON.stringify([r.sections.map(s => s.values.map(pip)), r.duration]) };
  } catch (e) {
    return { out: null, error: String(e && e.message || e).split('\n').pop() };
  } finally {
    math.random = random;
    golden.CRUX_SEED = savedSeed;
    golden._cruxInternals.setLegacyRhythm(legacy);
    golden._cruxInternals.setKeepActs(keep);
  }
}

function placeOf(text, offset) {
  const before = text.slice(0, offset).split('\n');
  return { line: before.length, col: before[before.length - 1].length + 1 };
}

function rename(text, found, renames) {
  let out = '';
  let at = 0;
  for (const n of found) {
    const now = renames.get(n.name);
    if (!now) continue;
    out += text.slice(at, n.start) + now;
    at = n.start + n.name.length;
  }
  return out + text.slice(at);
}

// A name with a "/" and a hold after it, in the text as 16.0 reads it.
const HELD_DIVISION = /@[^,\]]*[^A-Za-z0-9_][xor]\/_[xor_]*(?![A-Za-z0-9_])/;

export function migrateRhythmWords(text, options = {}) {
  const { libraries = null, id = null, unchecked = false } = options;
  const base = { text, edits: [], reports: [] };
  // Most programs have no such name.
  const heldDivision = HELD_DIVISION.test(text);
  if (!heldDivision && !/(^|[^A-Za-z0-9_])[xorXOR][xorXOR_]+(?![A-Za-z0-9_])/m.test(text)) return { ...base, status: 'unchanged' };
  const read = reader(libraries);
  const plan = planFor(text, id, read);
  const { found } = plan;
  if (!found) {
    // A slash inside a word (x_/xx) is text of the new grammar.
    try { G.parse(text); return { ...base, status: 'unchanged' }; } catch (e) { /* neither reads it */ }
    return { ...base, status: 'failed', error: plan.error };
  }
  const uses = found.filter(n => RESERVED.test(n.name));
  if (!uses.length && !heldDivision) return { ...base, status: 'unchanged' };

  const reports = [];
  const report = (n, reason, blocking) => reports.push({ ...placeOf(text, n.start), text: n.name, reason, blocking });
  const mine = new Set(found.map(n => n.name));
  const renames = new Map();
  for (const n of uses) {
    if (renames.has(n.name)) continue;
    if (plan.imported.has(n.name)) {
      const now = plan.imported.get(n.name);
      if (plan.clash.has(n.name)) report(n, 'its new name is not the same in every imported library, or another library has it. Rename it by hand', true);
      else if (mine.has(now)) report(n, `an imported library renames it to ${now}, and this program has a ${now} of its own`, true);
      else renames.set(n.name, now);
    } else if (plan.own.has(n.name)) {
      renames.set(n.name, plan.own.get(n.name));
    } else if (IS_RHYTHM.test(n.name)) {
      // With capitals, a name that a host defines still works.
      const why = plan.missing.length ? `the import ${plan.missing.join(', ')} was not found`
        : 'no definition in the program or its imports';
      report(n, `${why}. In 16.0 it is a rhythm. Rename it if a host defines it`, false);
    }
  }
  if (reports.some(r => r.blocking)) return { ...base, reports, status: 'left' };
  if (!renames.size && !heldDivision) return { ...base, reports, status: 'unchanged' };

  const out = rename(text, found, renames);
  const migrated = (name, importer) => {
    const entry = read(name, importer);
    return entry && { id: entry.id, source: migrateRhythmWords(entry.source, { libraries, id: entry.id, unchecked }).text };
  };
  const { golden, math } = old();
  const stop = (reason, status = 'left') => ({ ...base, reports: [...reports, { line: 1, col: 1, text: '', reason, blocking: status === 'left' }], status });
  for (const seed of SEEDS) {
    const before = outputOf(golden, math, text, { libraries, id }, seed);
    if (before.out === null) {
      if (!renames.size) return { ...base, reports, status: 'unchanged' };
      if (!unchecked) return stop(`cannot be compared, because it does not run on its own: ${before.error}`);
      reports.push({ line: 1, col: 1, text: '', reason: `not compared: it does not run on its own (${before.error})`, blocking: false });
      break;
    }
    const after = outputOf(G, Math, out, { libraries: migrated, id }, seed);
    if (after.out !== before.out) {
      const slash = heldDivision ? '. "x/_x" after an @ target is a rhythm in 16.0. Put a division in parentheses' : '';
      return stop((after.out === null ? `the program does not run in 16.0: ${after.error}` : `the notes change (seed ${seed})`) + slash);
    }
  }
  if (!renames.size) return { ...base, reports, status: 'unchanged' };
  const edits = uses.filter(n => renames.has(n.name)).map(n => ({ ...placeOf(text, n.start), kind: n.kind, before: n.name, after: renames.get(n.name) }));
  return { text: out, edits, reports, status: 'rewritten' };
}

export default migrateRhythmWords;

// Every string in a JSON text that holds a program: under one of `keys`, or,
// with no keys, any string with a mot ([), a definition or an import. Only the
// rewritten strings change.
export function rewriteJsonText(src, keys = null, options = {}) {
  const results = [];
  let text = src;
  for (const t of jsonStrings(src).reverse()) {
    if (keys ? !keys.has(t.key) : !/\[|=|#import/.test(t.value)) continue;
    const r = migrateRhythmWords(t.value, options);
    if (r.status === 'unchanged' && !r.reports.length) continue;
    results.unshift({ ...r, path: t.path });
    if (r.status === 'rewritten') text = text.slice(0, t.start) + JSON.stringify(r.text) + text.slice(t.end);
  }
  return { text, results };
}

function parseArgs(args) {
  const opts = { write: false, json: false, unchecked: false, keys: null, old: null, libraries: [], files: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--write') opts.write = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--unchecked') opts.unchecked = true;
    else if (a === '--keys' || a === '--old' || a === '--libraries') {
      if (i + 1 >= args.length) throw new Error(`${a} needs a value`);
      const v = args[++i];
      if (a === '--keys') opts.keys = new Set(v.split(',').filter(Boolean));
      else if (a === '--old') opts.old = v;
      else opts.libraries.push(v);
    } else if (a.startsWith('--')) throw new Error(`unknown option ${a}`);
    else opts.files.push(a);
  }
  return opts;
}

const realArg = () => { try { return fs.realpathSync(path.resolve(process.argv[1])); } catch (e) { return null; } };
if (process.argv[1] && fs.realpathSync(fileURLToPath(import.meta.url)) === realArg()) {
  let opts;
  try { opts = parseArgs(process.argv.slice(2)); } catch (e) { console.error('migrate-rhythm-words: ' + e.message); process.exit(2); }
  if (opts.old) setOldBundle(opts.old);
  const dirs = opts.libraries.length ? opts.libraries : [path.join(ROOT, 'examples/libraries')];
  // Every file as it was at the start: --write must not change a library
  // before the scores that import it are read.
  const texts = new Map();
  const textOf = file => {
    const at = path.resolve(file);
    if (!texts.has(at)) texts.set(at, fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : null);
    return texts.get(at);
  };
  opts.files.forEach(textOf);
  const librariesFor = file => name => {
    for (const dir of [...dirs, ...(file ? [path.dirname(file)] : [])]) {
      const at = path.resolve(dir, name);
      const source = textOf(at);
      if (source !== null) return { id: at, source };
    }
    return undefined;
  };
  const show = (say, where, r) => {
    for (const e of r.edits) say(`${where}:${e.line}:${e.col}: ${e.kind}: ${e.before}  ->  ${e.after}`);
    for (const f of r.reports) say(`${where}:${f.line}:${f.col}: ${f.blocking ? 'LEFT' : 'REVIEW'}: ${f.text ? f.text + ': ' : ''}${f.reason}`);
    if (r.status === 'failed') say(`${where}: does not parse, left alone: ${r.error}`);
  };
  if (!opts.files.length && (opts.json || opts.write)) {
    console.error('migrate-rhythm-words: --json and --write need file names');
    process.exitCode = 2;
  } else if (!opts.files.length) {
    const r = migrateRhythmWords(fs.readFileSync(0, 'utf8'), { libraries: librariesFor(null), unchecked: opts.unchecked });
    process.stdout.write(r.text);
    show(line => console.error(line), 'stdin', r);
    if (r.status === 'left' || r.status === 'failed') process.exitCode = 1;
  } else {
    const count = { files: 0, programs: 0, left: 0, failed: 0, review: 0 };
    for (const file of opts.files) {
      const before = textOf(file);
      if (before === null) { console.error(`migrate-rhythm-words: no file ${file}`); process.exitCode = 2; continue; }
      const options = { libraries: librariesFor(file), id: path.resolve(file), unchecked: opts.unchecked };
      let text, results;
      if (opts.json) ({ text, results } = rewriteJsonText(before, opts.keys, options));
      else {
        const r = migrateRhythmWords(before, options);
        text = r.text;
        results = [r];
      }
      for (const r of results) {
        show(line => console.log(line), `${file}${r.path ? ' ' + r.path : ''}`, r);
        if (r.status === 'rewritten') count.programs++;
        if (r.status === 'left') count.left++;
        if (r.status === 'failed') count.failed++;
        if (r.reports.some(f => !f.blocking)) count.review++;
      }
      if (text !== before) {
        count.files++;
        if (opts.write) writeAtomic(file, text);
      }
    }
    console.log(`migrate-rhythm-words: ${opts.write ? 'rewrote' : 'would rewrite'} ${count.programs} program${count.programs === 1 ? '' : 's'} in ${count.files} file${count.files === 1 ? '' : 's'}; ${count.review} to review, ${count.left} left, ${count.failed} that do not parse`);
    if (count.left || count.failed) process.exitCode = 1;
  }
}
