#!/usr/bin/env node
// Rewrite the property .length as .count (Crux 12.0). Text in, text out.
//
//   node tools/migrate-length.js file...              print the changes
//   node tools/migrate-length.js --write file...      rewrite the files in place
//   node tools/migrate-length.js --json file...       rewrite the string fields of
//                                                     JSON files that hold programs
//   node tools/migrate-length.js --json --keys code,program file...
//                                                     only strings under these property names
//   node tools/migrate-length.js < in.crux > out.crux
//
// Crux 12.0 renames the property .length to .count. .length still runs, with
// a deprecated-property warning. The rewrite:
//
//   [0] : A.length         [0] : A.count
//   _ p [0 -> _.length - 1]   _ p [0 -> _.count - 1]
//   A . length             A . count
//
// The parse finds the property reads, so comments, names such as lengthy, and
// text that is not a property read stay as they are. Each rewrite is kept only
// when the program gives the same pips as before (with a fixed run seed). A
// second run changes nothing.
//
// Module API: migrateLength(text) -> { text, edits, failed }. Each edit is
// { offset, line, before, after }, with offset and line in the input text.
import fs from 'node:fs';
import { g } from '../src/grammar.js';
import '../src/index.js';

// The interpreter of this checkout, kept at import: a bundle loaded later
// (crux/dist/crux.cjs) puts its own functions on the same golden object.
const G = globalThis.golden;
const { preprocessSource } = G._cruxInternals;
const interp = G.crux_interp;

// The "length" of each property read, as nodes of the preprocessed source.
const sem = g.createSemantics().addOperation('lengths', {
  _nonterminal(...children) {
    if (this.ctorName === 'memberProp') return this.sourceString === 'length' ? [this] : [];
    return children.flatMap(c => c.lengths());
  },
  _iter(...children) { return children.flatMap(c => c.lengths()); },
  _terminal() { return []; },
});

// The pips of every voice, as a string, or null if the program does not run.
// Seeded so that programs with random choices compare.
export function outputOf(text) {
  const saved = G.CRUX_SEED;
  G.CRUX_SEED = 'migrate-length';
  try {
    const r = interp(text);
    return JSON.stringify(r.sections.map(s => s.values.map(p => [p.step, p.timeScale, p.tag ?? null, p.diad ?? null])));
  } catch (e) {
    return null;
  } finally {
    G.CRUX_SEED = saved;
  }
}

function lineAround(text, offset) {
  const s = text.lastIndexOf('\n', offset - 1) + 1;
  const e = text.indexOf('\n', offset) < 0 ? text.length : text.indexOf('\n', offset);
  return text.slice(s, e).trim();
}

export function migrateLength(input) {
  const text = String(input);
  if (!text.includes('length')) return { text, edits: [], failed: false };
  const { source, positionMap } = preprocessSource(text);
  const match = g.match(source);
  if (match.failed()) return { text, edits: [], failed: true };
  // A node can be read twice (a step inside a mot is tried as arithmetic and
  // as a mot), so one edit per offset.
  const offsets = [...new Set(sem(match).lengths().map(n => positionMap[n.source.startIdx]))].sort((a, b) => a - b);
  if (!offsets.length) return { text, edits: [], failed: false };
  let out = '', cur = 0;
  for (const o of offsets) { out += text.slice(cur, o) + 'count'; cur = o + 'length'.length; }
  out += text.slice(cur);
  // Each "length" becomes "count", one character shorter: offset o in text is
  // o - k in out, after k rewrites.
  const edits = offsets.map((o, k) => ({
    offset: o,
    line: text.slice(0, o).split('\n').length,
    before: lineAround(text, o),
    after: lineAround(out, o - k),
  }));
  return { text: out, edits, failed: false };
}

export default migrateLength;

// One program: the rewrite, and whether its output changed. A rewrite that
// changes the output is not kept.
export function migrateAndCheck(input) {
  const res = migrateLength(input);
  if (!res.edits.length) return { ...res, changed: false, runs: true };
  const before = outputOf(input);
  const now = outputOf(res.text);
  if (before !== null && before !== now) return { text: String(input), edits: [], failed: false, changed: true, runs: now !== null, left: res.edits };
  return { ...res, runs: now !== null, changed: before === null ? null : false };
}

// Every string in a JSON value that holds a program with .length. A string
// with no mot ([) is not taken for a program, unless its key is one of keys.
function rewriteJson(value, report, keys = null, path = '', key = null) {
  if (typeof value === 'string') {
    if (!value.includes('length')) return value;
    if (keys ? !keys.has(key) : !value.includes('[')) return value;
    const r = migrateAndCheck(value);
    if (!r.edits.length && !r.changed) return value;
    report.push({ ...r, path: path || '$' });
    return r.text;
  }
  if (Array.isArray(value)) return value.map((v, i) => rewriteJson(v, report, keys, `${path}[${i}]`, key));
  if (value && typeof value === 'object') {
    // defineProperty, so that a key such as __proto__ is kept as a key.
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      Object.defineProperty(out, k, { value: rewriteJson(v, report, keys, `${path}.${k}`, k), enumerable: true, writable: true, configurable: true });
    }
    return out;
  }
  return value;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const json = args.includes('--json');
  const quiet = args.includes('--quiet');
  const keysAt = args.indexOf('--keys');
  const keys = keysAt >= 0 ? new Set(String(args[keysAt + 1] || '').split(',').filter(Boolean)) : null;
  const files = args.filter((a, i) => !a.startsWith('--') && !(keysAt >= 0 && i === keysAt + 1));
  if (files.length === 0) {
    // The same check as for a file: a rewrite that changes the notes is left.
    const r = migrateAndCheck(fs.readFileSync(0, 'utf8'));
    if (r.changed) console.error('stdin: changed notes: left alone');
    process.stdout.write(r.text);
  } else {
    let changedFiles = 0, count = 0, differ = 0, broken = 0, unparsed = 0;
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
        results = r.edits.length || r.changed ? [r] : [];
        text = r.text;
      }
      if (!results.length) continue;
      if (results.some(r => r.edits.length)) changedFiles++;
      for (const r of results) {
        count += r.edits.length;
        const where = `${file}${r.path ? ' ' + r.path : ''}`;
        if (!quiet) for (const e of r.edits) console.log(`${where}:${e.line}: ${e.before}  ->  ${e.after}`);
        if (r.changed) { differ++; console.log(`${where}: changed notes: left alone`); }
        if (!r.runs) { broken++; console.log(`${where}: the program does not run`); }
      }
      if (write) fs.writeFileSync(file, text);
    }
    console.log(`${changedFiles} file(s) ${write ? 'rewritten' : 'would change'}, ${count} property read(s) rewritten, ` +
      `${differ} left because the pips would change, ${broken} that do not run, ${unparsed} not parsed.`);
  }
}
