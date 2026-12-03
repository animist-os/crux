#!/usr/bin/env node
// Rewrite the mirror operators m and .m with ^ and * (Crux 7.0). Text in, text out.
//
//   node tools/migrate-mirror.js file...              print the changes
//   node tools/migrate-mirror.js --write file...      rewrite the files in place
//   node tools/migrate-mirror.js --json file...       rewrite the string fields of
//                                                     JSON files that hold programs
//   node tools/migrate-mirror.js --json --keys code,program file...
//                                                     only strings under these property names
//
// In --json mode a string is taken for a program only if it contains a mot ([)
// and parses: "bwv385.mxl" parses as bwv385 .m xl. Each change is printed with
// its JSON path, so check a dry run before --write, or name the fields with --keys.
//   node tools/migrate-mirror.js < in.crux > out.crux
//
// Crux 7.0 removed m and .m. X m [c] reflects X about c, which is
// X ^ [-1] * [2c]. The rewrite:
//
//   X m [0]            X ^ [-1]
//   X m 0              X ^ -1
//   X m [3/2]          X ^ [-1] * [3]
//   X m [0, 1 | 2]     X ^ [-1] * [0, 2 | 2]
//   X m Y              X ^ [-1] * (Y ^ [2])      Y not a mot of numbers
//   X .m [1]           X ^ [-1] . [2]
//   X .m Y             X ^ [-1] . (Y ^ [2])
//
// m, ^, * and . have the same precedence and associate to the left, so X
// never needs new parentheses. Only operators that the grammar reads as m or
// .m change, so names, the letter m in comments and other text stay as they
// are. A second run changes nothing. A program that does not parse is left
// alone and reported.
//
// The new text gives the same pips, with two exceptions where the old m was
// wrong: m dropped the second step of a diad, and m did not reverse on a
// negative timeScale. With an interpreter that still has m (Crux 6.x), the CLI
// runs each program before and after and reports any difference.
//
// Module API: migrateMirror(text) -> { text, edits, failed }, where each edit is
// { offset, line, before, after } with offset and line in the input text.
import fs from 'node:fs';
import { g } from '../src/grammar.js';
import '../src/index.js';

const { preprocessSource } = golden._cruxInternals;

// An exact rational from a number token: '3/2', '-1', '0.5'.
function rational(text) {
  const t = text.trim();
  let m = /^([+-]?\d+)\s*\/\s*(\d+)$/.exec(t);
  if (m) return [Number(m[1]), Number(m[2])];
  m = /^([+-]?)(\d*)\.(\d+)$/.exec(t);
  if (m) return [Number(`${m[1]}${m[2] || 0}${m[3]}`), 10 ** m[3].length];
  if (/^[+-]?\d+$/.test(t)) return [Number(t), 1];
  return null;
}
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
function twice([p, q]) {
  const d = gcd(2 * p, q);
  const n = (2 * p) / d, m = q / d;
  return m === 1 ? String(n) : `${n}/${m}`;
}

// The doubled steps of a mot of plain numbers ([0, 1 | 2, 3/2]), or null.
// Returns { zero, text }: zero when the mot is one pip, step 0, no duration.
// [0, 0] is not zero: under m it made two copies.
function doubledMot(text) {
  const m = /^\[([^[\]{}()&:@]*)\]$/.exec(text.trim());
  if (!m) return null;
  const items = m[1].split(',');
  const out = [];
  let zero = true;
  for (const item of items) {
    const [step, ...dur] = item.split('|');
    const r = rational(step);
    if (!r) return null;
    if (r[0] !== 0 || dur.length) zero = false;
    out.push(twice(r) + (dur.length ? ' |' + dur.join('|').replace(/\s+$/, '') : ''));
  }
  return { zero: zero && items.length === 1, text: `[${out.join(', ')}]` };
}

const sem = g.createSemantics().addOperation('mirrors', {
  _nonterminal(...children) { return children.flatMap(c => c.mirrors()); },
  _iter(...children) { return children.flatMap(c => c.mirrors()); },
  _terminal() { return []; },
  MulExpr_mirror(x, op, y) { return [...x.mirrors(), { op, y, cog: false }, ...y.mirrors()]; },
  MulExpr_dotMirror(x, op, y) { return [...x.mirrors(), { op, y, cog: true }, ...y.mirrors()]; },
});

// The replacement for the operator and its argument. A literal argument is one
// edit over both; any other argument keeps its text (inner rewrites included)
// and gets a prefix and a suffix.
function replacement(text, opStart, yStart, yEnd, cog) {
  const y = text.slice(yStart, yEnd);
  const join = cog ? '.' : '*';
  const bare = rational(y);
  if (bare) {
    const inv = '^ -1';
    if (bare[0] === 0) return [{ start: opStart, end: yEnd, now: inv }];
    return [{ start: opStart, end: yEnd, now: `${inv} ${join} ${twice(bare)}` }];
  }
  const mot = doubledMot(y);
  if (mot) {
    // Under .m an all-zero mot of any length adds nothing (the cog keeps the
    // left length), so . [0, 0] can go too.
    if (mot.zero || (cog && /^\[[\s0,]*\]$/.test(y.trim()))) return [{ start: opStart, end: yEnd, now: '^ [-1]' }];
    return [{ start: opStart, end: yEnd, now: `^ [-1] ${join} ${mot.text}` }];
  }
  return [
    { start: opStart, end: yStart, now: `^ [-1] ${join} (` },
    { start: yEnd, end: yEnd, now: ' ^ [2])' },
  ];
}

export function migrateMirror(input) {
  const text = String(input);
  if (!/m/.test(text)) return { text, edits: [], failed: false };
  const { source, positionMap } = preprocessSource(text);
  const match = g.match(source);
  if (match.failed()) return { text, edits: [], failed: true };
  const at = i => positionMap[i];
  const after = i => positionMap[i - 1] + 1;
  const found = sem(match).mirrors();
  if (found.length === 0) return { text, edits: [], failed: false };
  const parts = [];
  for (const f of found) {
    const opStart = at(f.op.source.startIdx);
    const yStart = at(f.y.source.startIdx);
    const yEnd = after(f.y.source.endIdx);
    const reps = replacement(text, opStart, yStart, yEnd, f.cog);
    // A space before the operator where it had none: ]m[ becomes ] ^ [-1].
    if (!/\s/.test(text[opStart - 1] || ' ')) reps[0].now = ' ' + reps[0].now;
    // Old m did not reverse on a negative timeScale; ^ and * do. The output
    // differs there, and for an argument the tool cannot see into.
    const y = text.slice(yStart, yEnd);
    const review = /\|\s*-/.test(y) ? 'negative timeScale on the right: the new text reverses, old m did not'
      : (!rational(y) && !doubledMot(y)) ? 'argument is not a literal: check its durations' : null;
    parts.push({ opStart, yEnd, reps, review });
  }
  const pieces = parts.flatMap(p => p.reps).sort((a, b) => a.start - b.start || a.end - b.end);
  let out = '';
  let cur = 0;
  for (const p of pieces) {
    out += text.slice(cur, p.start) + p.now;
    cur = p.end;
  }
  out += text.slice(cur);
  // The report: each operator with up to 30 characters of context, before and after.
  const edits = parts.map(p => {
    const lineStart = text.lastIndexOf('\n', p.opStart - 1) + 1;
    const from = Math.max(lineStart, p.opStart - 30);
    const local = p.reps.map(r => ({ ...r, start: r.start - from, end: r.end - from }));
    const lineEnd = text.indexOf('\n', p.yEnd) < 0 ? text.length : text.indexOf('\n', p.yEnd);
    const seg = text.slice(from, Math.min(lineEnd, p.yEnd + 10));
    let now = '', c = 0;
    for (const r of local) { now += seg.slice(c, r.start) + r.now; c = r.end; }
    now += seg.slice(c);
    return { offset: p.opStart, line: text.slice(0, p.opStart).split('\n').length, before: seg.trim(), after: now.trim(), review: p.review };
  });
  return { text: out, edits, failed: false };
}

export default migrateMirror;

// The pips of every voice, as a string, or null if the program does not run.
// Seeded so that programs with random choices compare.
export function outputOf(text) {
  const saved = golden.CRUX_SEED;
  golden.CRUX_SEED = 'migrate-mirror';
  try {
    const r = golden.crux_interp(text);
    return JSON.stringify(r.sections.map(s => s.values.map(p =>
      [p.step, p.timeScale, p.tag ?? null, p.diad ?? null])));
  } catch (e) {
    return null;
  } finally {
    golden.CRUX_SEED = saved;
  }
}

// One program: the rewrite, and whether its output changed. `changed` is null
// when the old text does not run here (for example after m was removed).
export function migrateAndCheck(input) {
  const res = migrateMirror(input);
  if (!res.edits.length) return { ...res, changed: false, runs: true };
  const before = outputOf(input);
  const now = outputOf(res.text);
  return { ...res, runs: now !== null, changed: before === null ? null : before !== now };
}

// Every string in a JSON value that holds a program with m or .m. A string
// with no mot ([) is not taken for a program: a file name such as
// "bwv385.mxl" parses as bwv385 .m xl.
// With keys (a Set), only strings under one of those property names. Each
// report entry has the JSON path of its string.
function rewriteJson(value, report, keys = null, path = '', key = null) {
  if (typeof value === 'string') {
    if (!/m/.test(value) || !value.includes('[')) return value;
    if (keys && !keys.has(key)) return value;
    const r = migrateAndCheck(value);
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
  const quiet = args.includes('--quiet');
  const keysAt = args.indexOf('--keys');
  const keys = keysAt >= 0 ? new Set(String(args[keysAt + 1] || '').split(',').filter(Boolean)) : null;
  const files = args.filter((a, i) => !a.startsWith('--') && !(keysAt >= 0 && i === keysAt + 1));
  if (files.length === 0) {
    process.stdout.write(migrateMirror(fs.readFileSync(0, 'utf8')).text);
  } else {
    let changedFiles = 0, operators = 0, differ = 0, broken = 0, unparsed = 0, notCompared = 0, review = 0;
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
        results = r.edits.length ? [r] : [];
        text = r.text;
      }
      if (!results.length) continue;
      changedFiles++;
      for (const r of results) {
        operators += r.edits.length;
        for (const e of r.edits) {
          if (!quiet) console.log(`${file}${r.path ? ' ' + r.path : ''}:${e.line}: ${e.before}  ->  ${e.after}`);
          if (e.review) { review++; console.log(`${file}${r.path ? ' ' + r.path : ''}:${e.line}: REVIEW: ${e.review}`); }
        }
        if (r.changed) { differ++; console.log(`${file}${r.path ? ' ' + r.path : ''}: OUTPUT CHANGED (a diad or a negative timeScale under m)`); }
        if (r.changed === null) notCompared++;
        if (!r.runs) { broken++; console.log(`${file}: the new text does not run`); }
      }
      if (write) fs.writeFileSync(file, text);
    }
    console.log(`${changedFiles} file(s) ${write ? 'rewritten' : 'would change'}, ${operators} operator(s)` +
      `, ${differ} program(s) with changed output, ${broken} that do not run, ${unparsed} not parsed.`);
    if (review) console.log(`${review} rewrite(s) to review by ear (see REVIEW lines).`);
    if (notCompared) console.log(`${notCompared} program(s) not compared: the old text does not run in Crux ${golden.cruxVersion || '7'}. ` +
      'To compare outputs, run this tool from a Crux 6.x checkout.');
  }
}
