#!/usr/bin/env node
// Rewrite jam (j, .j), d, .d and || in the forms of Crux 12.0. Text in, text out.
//
//   node tools/migrate-jam.js file...              print the changes
//   node tools/migrate-jam.js --write file...      rewrite the files in place
//   node tools/migrate-jam.js --json file...       rewrite the string fields of
//                                                  JSON files that hold programs
//   node tools/migrate-jam.js --json --keys code,program file...
//                                                  only strings under these property names
//   node tools/migrate-jam.js < in.crux > out.crux
//
// Crux 12.0 jam is .j only: X .j R sets the timeScales of X from those of R
// and keeps the steps. Before 12.0, .j set steps too, and j was its fan form.
// Crux 11.1 called the new jam .d and d. || is deprecated. The rewrite:
//
//   X .j [|, | /2]         X .j [|, | /2]     no change when the notes stay the same
//   X j [| 2]              X .j [| 2]         one pip on the right
//   X @ [@3 j 7]           X @ [@3 7]         an entry with no operator replaces
//   X @ [@3 j 7]           X @ [@3 7 | 2]     ... with the old duration, when it was not 1
//   X @ [@-1 j | 4]        X @ [@-1 .j | 4]
//   X .d R, X d R          X .j R             the 11.1 names
//   X || 2                 X * [| 2]          also || [2], || [| 2], || [| /2], || 1/2
//
// The old text is run as Crux 11.1 ran it and the new text as Crux 12.0 runs
// it, with a fixed run seed. A rewrite is kept only when the pips stay the
// same: steps, durations, rests, diads and key contexts. An operator that
// cannot be rewritten that way is left as written and reported. A .j left as
// written changes its meaning in 12.0, and a j left as written does not
// parse: both need a hand edit. Examples: old jam dropped diads and took the
// key from the right; || with a factor of 0 does nothing and * [| 0] does
// not; || on a name cannot be rewritten as text. A seeded curly chooses from
// its place in the text, so a rewrite before it on the same line can change
// its choice: that is reported too. A second run changes nothing.
//
// Module API: migrateJam(text) -> { text, edits, left, failed, changed }.
// Each edit is { line, before, after }; each entry of `left` is { offset,
// line, op, text, reason }. changed is true when the new text, run as 12.0,
// gives other pips than the old text run as 11.1.
import fs from 'node:fs';
import { g } from '../src/grammar.js';
import '../src/index.js';

// The interpreter of this checkout, kept at import: a bundle loaded later
// (crux/dist/crux.cjs) puts its own functions on the same golden object.
const G = globalThis.golden;
const { preprocessSource, LegacyJamOp, setLegacyJam } = G._cruxInternals;
// This tool reads and writes the Crux of its time, which has .j, the negative
// timescale and the rest inside a mot. Crux 16.0 removed them: run its output
// through tools/migrate-rhythm.js. The switch lets this process run both.
G._cruxInternals.setLegacyRhythm?.(true);
const interp = G.crux_interp;

const OPS = { MulExpr_jam: 'j', MulExpr_dotJam: '.j', MulExpr_motTimeScale: '||', MulExpr_dur: 'd', MulExpr_dotDur: '.d' };

// Run fn with j, .j, d and .d read as in Crux 11.1. Calls nest.
let legacyDepth = 0;
function legacy(fn) {
  legacyDepth++;
  setLegacyJam(true);
  try { return fn(); } finally { if (--legacyDepth === 0) setLegacyJam(false); }
}

// The operators to rewrite, with the source spans of their parts (in the
// preprocessed source).
const sem = g.createSemantics().addOperation('jams', {
  _nonterminal(...children) {
    const out = [];
    if (OPS[this.ctorName]) {
      const [x, op, y] = children;
      out.push({ op: OPS[this.ctorName], x, opNode: op, y, node: this });
    }
    for (const c of children) out.push(...c.jams());
    return out;
  },
  _iter(...children) { return children.flatMap(c => c.jams()); },
  _terminal() { return []; },
});

// True when node (a MulExpr operand) is only an at-index target, as in the
// "@3" of "@3 j 7".
function isAtTarget(n) {
  for (;;) {
    if (n.ctorName === 'PriExpr_atTarget') return true;
    if (['MulExpr', 'PostfixExpr', 'PriExpr', 'ZipExpr'].includes(n.ctorName) && n.numChildren === 1) { n = n.child(0); continue; }
    return false;
  }
}

// The text of the factor of "X || k" as a duration entry, or null.
function factorEntry(k) {
  const t = k.trim();
  const num = '-?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:\\s*/\\s*\\d+)?';
  let m = new RegExp(`^(${num})$`).exec(t);
  if (m) return `[| ${m[1]}]`;
  m = new RegExp(`^\\[\\s*(${num})\\s*\\]$`).exec(t);
  if (m) return `[| ${m[1]}]`;
  if (/^\[\s*\|[^,\]]*\]$/.test(t)) return t;
  return null;
}

// The pips of every voice, as a string, or null if the program does not run.
// Seeded so that programs with random choices compare.
export function outputOf(text, asLegacy = false) {
  if (asLegacy) return legacy(() => outputOf(text));
  const saved = G.CRUX_SEED;
  G.CRUX_SEED = 'migrate-jam';
  try {
    const r = interp(text);
    // The key context too: jam took it from the right pip, .d keeps the left one.
    const key = k => (k ? [k.ctx ?? null, k.area ?? null, k.base ?? null] : null);
    return JSON.stringify(r.sections.map(s => s.values.map(p =>
      [p.step, p.timeScale, p.tag ?? null, p.diad ?? null, key(p.key)])));
  } catch (e) {
    return null;
  } finally {
    G.CRUX_SEED = saved;
  }
}

// The durations of the target pips of each "@i j v", by the position of its j
// in the preprocessed source: one list per evaluation.
function targetDurations(text) {
  const seen = new Map();
  const orig = LegacyJamOp.prototype.eval;
  LegacyJamOp.prototype.eval = function (env) {
    if (this.opPos != null) {
      const left = this.x.eval(env);
      const list = seen.get(this.opPos) || [];
      list.push(left.values.map(p => p.timeScale));
      seen.set(this.opPos, list);
    }
    return orig.call(this, env);
  };
  try { outputOf(text, true); } finally { LegacyJamOp.prototype.eval = orig; }
  return seen;
}

// The candidate rewrites of one operator, in order of preference. Each is a
// list of { start, end, now } in the original text.
function candidates(j, text, at, after, durations) {
  const opStart = at(j.opNode.source.startIdx), opEnd = after(j.opNode.source.endIdx);
  const yStart = at(j.y.source.startIdx), yEnd = after(j.y.source.endIdx);
  const yText = text.slice(yStart, yEnd);
  // .d and d are the 11.1 jam: already the target (renamed .j at the end).
  if (j.op === '.d' || j.op === 'd') return [[]];
  // Old .j becomes .d here (the 12.0 jam, in 11.1 terms), renamed at the end.
  if (j.op === '.j') return [[{ start: opStart, end: opEnd, now: '.d' }]];
  if (j.op === '||') {
    const entry = factorEntry(yText);
    if (!entry) return [];
    return [[{ start: opStart, end: opEnd, now: '*' }, { start: yStart, end: yEnd, now: entry }]];
  }
  // j
  const out = [];
  const pipeOnly = /^\s*\[?\s*\|/.test(yText);
  if (isAtTarget(j.x) && !pipeOnly) {
    // "@3 j 7" -> "@3 7", or "@3 7 | t" with the old duration t.
    const drop = { start: after(j.x.source.endIdx), end: yStart, now: ' ' };
    out.push([drop]);
    // The target durations, when every evaluation saw the same ones.
    const evals = durations.get(j.opNode.source.startIdx) || [];
    const same = evals.length > 0 && evals.every(e => JSON.stringify(e) === JSON.stringify(evals[0]));
    const ds = same ? evals[0] : [];
    const t = ds[0];
    const bareValue = !/\|/.test(yText) && !/^\s*\[/.test(yText);
    const tText = d => typeof d === 'number' && d > 0 && d < 1 && Number.isInteger(1 / d) ? `/${1 / d}` : String(d);
    if (bareValue && ds.length && ds.every(d => d === t) && t !== 1) {
      out.push([drop, { start: yEnd, end: yEnd, now: ` | ${tText(t)}` }]);
    }
    // A range: one pip per target pip, each with its old duration,
    // "@14..15 j -3" -> "@14..15 [-3 | 3/2, -3]".
    if (bareValue && ds.length > 1) {
      const v = yText.trim();
      out.push([drop, { start: yStart, end: yEnd, now: '[' + ds.map(d => d === 1 ? v : `${v} | ${tText(d)}`).join(', ') + ']' }]);
    }
  }
  out.push([{ start: opStart, end: opEnd, now: 'd' }]);
  return out;
}

function apply(text, reps) {
  const sorted = [...reps].sort((a, b) => b.start - a.start);
  let out = text;
  for (const r of sorted) out = out.slice(0, r.start) + r.now + out.slice(r.end);
  return out;
}

function lineOf(text, offset) {
  return text.slice(0, offset).split('\n').length;
}

function lineAround(text, offset) {
  const s = text.lastIndexOf('\n', offset - 1) + 1;
  const e = text.indexOf('\n', offset) < 0 ? text.length : text.indexOf('\n', offset);
  return text.slice(s, e).trim();
}

// The search runs with the 11.1 reading, where the new jam is .d: each
// operator becomes .d, d, an @ replacement or * [| k] when the pips stay the
// same. Then every d and .d becomes .j, and the result is run as 12.0 and
// compared with the old text run as 11.1.
function search(text) {
  const { source, positionMap } = preprocessSource(text);
  const match = g.match(source);
  if (match.failed()) return { text, left: [], failed: true };
  const at = i => positionMap[i];
  const after = i => positionMap[i - 1] + 1;
  const jams = sem(match).jams();
  if (!jams.length) return { text, left: [], failed: false };
  const want = outputOf(text);
  const durations = targetDurations(text);

  // Try each operator's candidates on the text with the rewrites kept so far,
  // from the last operator to the first so that earlier offsets stay valid.
  jams.sort((a, b) => b.opNode.source.startIdx - a.opNode.source.startIdx);
  let cur = text;
  const left = [];
  for (const j of jams) {
    const opOffset = at(j.opNode.source.startIdx);
    const tries = candidates(j, text, at, after, durations);
    let done = false;
    for (const reps of tries) {
      const next = apply(cur, reps);
      if (want !== null && outputOf(next) === want) {
        cur = next;
        done = true;
        break;
      }
    }
    if (!done) {
      let reason;
      if (want === null) reason = 'the program does not run';
      else if (!tries.length) reason = `the right side of || is not a number: write "* [| k]" by hand`;
      else if (j.op === '.j') reason = 'in 12.0 .j sets only timeScales, and this one also set steps, dropped diads or took a key: rewrite it by hand';
      else if (j.op === 'j') reason = 'j does not parse in 12.0, and no rewrite gives the same pips: rewrite it by hand';
      else reason = 'the new form gives other pips (diads, a factor of 0, or a seeded choice that moved)';
      left.push({ offset: opOffset, line: lineOf(text, opOffset), op: j.op, text: lineAround(text, opOffset), reason });
    }
  }
  return { text: cur, left, failed: false };
}

// Every d and .d operator in text becomes .j.
function renameDurations(text) {
  const { source, positionMap } = preprocessSource(text);
  const match = g.match(source);
  if (match.failed()) return text;
  const reps = sem(match).jams().filter(j => j.op === 'd' || j.op === '.d').map(j => ({
    start: positionMap[j.opNode.source.startIdx], end: positionMap[j.opNode.source.endIdx - 1] + 1, now: '.j',
  }));
  return apply(text, reps);
}

export function migrateJam(input) {
  const text = String(input);
  if (!/j|d|\|\|/.test(text)) return { text, edits: [], left: [], failed: false, changed: false };
  const found = legacy(() => search(text));
  if (found.failed) return { text, edits: [], left: [], failed: true, changed: false };
  const out = legacy(() => renameDurations(found.text));
  const left = found.left.sort((a, b) => a.offset - b.offset);
  // The edits, line by line (no rewrite adds or removes a line).
  const a = text.split('\n'), b = out.split('\n');
  const edits = [];
  if (a.length === b.length) {
    a.forEach((line, i) => { if (line !== b[i]) edits.push({ line: i + 1, before: line.trim(), after: b[i].trim() }); });
  } else if (out !== text) {
    edits.push({ line: 1, before: '(whole text)', after: '(see file)' });
  }
  const before = outputOf(text, true);
  const now = outputOf(out);
  const changed = before !== null && before !== now;
  return { text: out, edits, left, failed: false, changed };
}

export default migrateJam;

// One program: the rewrite, and whether its notes changed: the old text run
// as 11.1 against the new text run as 12.0. A .j or j left as written makes
// changed true or the new text not run.
export function migrateAndCheck(input) {
  const res = migrateJam(input);
  if (!res.edits.length && !res.left.length) return { ...res, runs: true };
  const before = outputOf(input, true);
  const now = outputOf(res.text);
  return { ...res, runs: now !== null, changed: before === null ? null : before !== now };
}

// Every string in a JSON value that holds a program with j, .j or ||. A string
// with no mot ([) is not taken for a program.
function rewriteJson(value, report, keys = null, path = '', key = null) {
  if (typeof value === 'string') {
    if (!/j|d|\|\|/.test(value) || !value.includes('[')) return value;
    if (keys && !keys.has(key)) return value;
    const r = migrateAndCheck(value);
    if (!r.edits.length && !r.left.length) return value;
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
    process.stdout.write(migrateJam(fs.readFileSync(0, 'utf8')).text);
  } else {
    let changedFiles = 0, count = 0, leftCount = 0, differ = 0, broken = 0, unparsed = 0;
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
        results = r.edits.length || r.left.length ? [r] : [];
        text = r.text;
      }
      if (!results.length) continue;
      if (results.some(r => r.edits.length)) changedFiles++;
      for (const r of results) {
        count += r.edits.length;
        leftCount += r.left.length;
        const where = `${file}${r.path ? ' ' + r.path : ''}`;
        if (!quiet) for (const e of r.edits) console.log(`${where}:${e.line}: ${e.before}  ->  ${e.after ?? '(see file)'}`);
        for (const l of r.left) console.log(`${where}:${l.line}: LEFT ${l.op}: ${l.text}  (${l.reason})`);
        if (r.changed) { differ++; console.log(`${where}: OUTPUT CHANGED`); }
        if (!r.runs) { broken++; console.log(`${where}: the new text does not run`); }
      }
      if (write) fs.writeFileSync(file, text);
    }
    console.log(`${changedFiles} file(s) ${write ? 'rewritten' : 'would change'}, ${count} operator(s) rewritten, ` +
      `${leftCount} left as they are, ${differ} program(s) with changed output, ${broken} that do not run, ${unparsed} not parsed.`);
  }
}
