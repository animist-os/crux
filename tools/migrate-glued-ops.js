#!/usr/bin/env node
// Put a space between an operator letter and what follows it (Crux 9.0).
// Text in, text out.
//
//   node tools/migrate-glued-ops.js file...              print the changes
//   node tools/migrate-glued-ops.js --write file...      rewrite the files in place
//   node tools/migrate-glued-ops.js --json file...       rewrite the string fields of
//                                                        JSON files that hold programs
//   node tools/migrate-glued-ops.js --json --keys code,program file...
//                                                        only strings under these property names
//   node tools/migrate-glued-ops.js < in.crux > out.crux
//
// Before 9.0 the letters j, l, f, t and m (and .j, .l, .t, .m) were read as
// operators wherever they stood, so "B l3" was lens 3 and "[2] jam" was
// [2] j am. In 9.0 they are lexical like k, s, p and z: the letter must not
// touch a letter, digit or _ after it. The rewrite puts a space after each
// such letter, which is how the old grammar read it:
//
//   B l3 f 1        B l 3 f 1
//   [2] jam         [2] j am
//
//   x .j3           x .j 3
//
// .j, .l, .t and .m that touch a letter, digit or _ get their space first
// (outside // comments): in 9.0 ".j3" parses as the dot operator and a name,
// so the parse would not find it. Then it parses with the 9.0 grammar. Each
// time the parse fails at a glued operator, it adds the space and parses again. A program that still does not
// parse is left alone and reported. A second run changes nothing.
//
// Module API: migrateGluedOps(text) -> { text, edits, failed }, where each edit
// is { offset, line, before, after } with offset and line in the input text.
import fs from 'node:fs';
// The 13.0 grammar: this tool reads where a parse fails, and the 14.0 grammar
// reads a glued word as a call.
import { g13 as g } from '../src/grammar.js';
import '../src/index.js';

const { preprocessSource } = golden._cruxInternals;
// This tool writes the Crux of its time, which has .j (removed in 16.0): run
// its output through tools/migrate-rhythm.js.
golden._cruxInternals.setLegacyRhythm?.(true);

const GLUED_OP_REASON = 'Expected not (an alpha-numeric character or "_")';
const MAX_EDITS = 500;

// The offsets in `text` where a space goes, or null when the text does not
// parse for some other reason. [] when it parses as it is.
function gluedOffsets(text) {
  const offsets = [];
  let cur = text;
  // orig[i]: the offset in text of character i of cur (null for an added space).
  const orig = Array.from({ length: text.length + 1 }, (_, i) => i);
  for (let n = 0; n <= MAX_EDITS; n++) {
    const { source, positionMap } = preprocessSource(cur);
    const match = g.match(source);
    if (match.succeeded()) return offsets;
    if (!match.message.endsWith(GLUED_OP_REASON)) return null;
    const pos = match.getRightmostFailurePosition();
    if (pos < 1 || !/[a-z]/.test(source[pos - 1])) return null;
    // The space goes after the letter: source[pos - 1] is the letter.
    const at = positionMap[pos - 1] + 1;
    offsets.push(orig[at]);
    cur = cur.slice(0, at) + ' ' + cur.slice(at);
    orig.splice(at, 0, null);
  }
  return null;
}

// The dot forms need a first pass: in 9.0 ".j3" no longer fails, it parses as
// the dot operator and a name j3. The old grammar read .j, .l, .t and .m before
// it, so each one that touches a letter, digit or _ gets its space here.
// Comments (// to the end of the line) and .length (the member) are left alone.
function dotOffsets(text) {
  const out = [];
  const re = /\/\/[^\n]*|\.(?!length(?![A-Za-z0-9_]))([jltm])(?=[A-Za-z0-9_])/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m[1]) out.push(m.index + 2);
  }
  return out;
}

function withSpaces(text, offsets) {
  let out = '', cur = 0;
  for (const o of offsets) { out += text.slice(cur, o) + ' '; cur = o; }
  return out + text.slice(cur);
}

export function migrateGluedOps(input) {
  const text = String(input);
  const dots = dotOffsets(text);
  const first = withSpaces(text, dots);
  const rest = gluedOffsets(first);
  if (rest === null) return { text, edits: [], failed: true };
  // Offsets of the second pass are in `first`. The i-th space of the first
  // pass sits at dots[i] + i there; take each offset back to `text`.
  const back = o => o - dots.filter((d, i) => d + i < o).length;
  const offsets = [...dots, ...rest.map(back)];
  if (!offsets.length) return { text, edits: [], failed: false };
  const sorted = [...new Set(offsets)].sort((a, b) => a - b);
  const out = withSpaces(text, sorted);
  const edits = sorted.map(o => {
    const lineStart = text.lastIndexOf('\n', o - 1) + 1;
    const lineEnd = text.indexOf('\n', o) < 0 ? text.length : text.indexOf('\n', o);
    const from = Math.max(lineStart, o - 30);
    const to = Math.min(lineEnd, o + 30);
    const seg = text.slice(from, to);
    return {
      offset: o - 1,
      line: text.slice(0, o).split('\n').length,
      before: seg.trim(),
      after: (seg.slice(0, o - from) + ' ' + seg.slice(o - from)).trim(),
    };
  });
  return { text: out, edits, failed: false };
}

export default migrateGluedOps;

// Every string in a JSON value that holds a program with a glued operator. A
// string with no mot ([) is not taken for a program. With keys (a Set), only
// strings under one of those property names. Each report entry has the JSON
// path of its string.
function rewriteJson(value, report, keys = null, path = '', key = null) {
  if (typeof value === 'string') {
    if (!value.includes('[')) return value;
    if (keys && !keys.has(key)) return value;
    const r = migrateGluedOps(value);
    if (!r.edits.length) return value;
    report.push({ ...r, path: path || '$' });
    return r.text;
  }
  if (Array.isArray(value)) return value.map((v, i) => rewriteJson(v, report, keys, `${path}[${i}]`, key));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = rewriteJson(v, report, keys, `${path}.${k}`, k);
    return out;
  }
  return value;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const json = args.includes('--json');
  const keysAt = args.indexOf('--keys');
  const keys = keysAt >= 0 ? new Set(String(args[keysAt + 1] || '').split(',').filter(Boolean)) : null;
  const files = args.filter((a, i) => !a.startsWith('--') && !(keysAt >= 0 && i === keysAt + 1));
  if (files.length === 0) {
    process.stdout.write(migrateGluedOps(fs.readFileSync(0, 'utf8')).text);
  } else {
    let changedFiles = 0, operators = 0, unparsed = 0;
    for (const file of files) {
      const before = fs.readFileSync(file, 'utf8');
      let results, text;
      if (json) {
        results = [];
        const indent = /^[[{]\s*\n( +)/.exec(before)?.[1].length;
        text = JSON.stringify(rewriteJson(JSON.parse(before), results, keys), null, indent) + (before.endsWith('\n') ? '\n' : '');
      } else {
        const r = migrateGluedOps(before);
        if (r.failed) { unparsed++; console.log(`${file}: does not parse; left alone.`); }
        results = r.edits.length ? [r] : [];
        text = r.text;
      }
      if (!results.length) continue;
      changedFiles++;
      for (const r of results) {
        operators += r.edits.length;
        for (const e of r.edits) console.log(`${file}${r.path ? ' ' + r.path : ''}:${e.line}: ${e.before}  ->  ${e.after}`);
      }
      if (write) fs.writeFileSync(file, text);
    }
    console.log(`${changedFiles} file(s) ${write ? 'rewritten' : 'would change'}, ${operators} operator(s), ${unparsed} not parsed.`);
  }
}
