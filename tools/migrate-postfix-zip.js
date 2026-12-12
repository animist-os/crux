#!/usr/bin/env node
// Rewrite postfix zip (A, B, C)z as binary zip A z B z C (Crux 10.0). Text in, text out.
//
//   node tools/migrate-postfix-zip.js file...              print the changes
//   node tools/migrate-postfix-zip.js --write file...      rewrite the files in place
//   node tools/migrate-postfix-zip.js --json file...       rewrite the string fields of
//                                                          JSON files that hold programs
//   node tools/migrate-postfix-zip.js --json --keys code,program file...
//                                                          only strings under these property names
//   node tools/migrate-postfix-zip.js < in.crux > out.crux
//
// Crux 10.0 removed postfix z. Binary z binds looser than the other binary
// operators and tighter than ",", so the parts of a postfix zip need no
// parentheses of their own. The rewrite:
//
//   (A, B, C)z                       A z B z C
//   X = (A * 1, A)z                  X = A * 1 z A
//   (A, B * 2)z * |/2                (A z B * 2) * |/2
//   ((A, B)z, C)z                    (A z B) z C        the inner zip stays one part
//   (A z B, C)z                      (A z B) z C        a part that is a zip keeps parentheses
//   (A)z                             (A)                one part: zip does nothing
//
// The zip keeps parentheses when an operator follows it or when it is a part of
// another zip, and loses them when it is a whole expression or a comma part.
// A part that is a comma list in parentheses keeps them: ((A, B), C)z zips the
// concatenation of A and B with C, and so does (A, B) z C.
//
// Only zips that the grammar reads as postfix z change, so names, the letter z
// in comments and other text stay as they are. A second run changes nothing.
// A program that does not parse is left alone and reported.
//
// The new text gives the same pips. To compare, run the old text in Crux 9.x
// and the new text in 10.0 (the CLI compares only when the old text still runs).
//
// Module API: migratePostfixZip(text) -> { text, edits, failed }, where each edit
// is { offset, line, before, after } with offset and line in the input text.
import fs from 'node:fs';
import { g } from '../src/grammar.js';
import '../src/index.js';

const { preprocessSource } = golden._cruxInternals;

// Find postfix zips and the spans where a zip can stand without parentheses.
const sem = g.createSemantics().addOperation('zips', {
  _nonterminal(...children) {
    const out = { zips: [], bare: [] };
    // A ZipExpr directly under a FollowedByExpr is a whole expression or a
    // comma part: a zip there needs no parentheses.
    if (this.ctorName === 'FollowedByExpr' && children.length === 1 && children[0].ctorName === 'ZipExpr') {
      out.bare.push([this.source.startIdx, this.source.endIdx]);
    }
    for (const c of children) { const r = c.zips(); out.zips.push(...r.zips); out.bare.push(...r.bare); }
    return out;
  },
  _iter(...children) {
    const out = { zips: [], bare: [] };
    for (const c of children) { const r = c.zips(); out.zips.push(...r.zips); out.bare.push(...r.bare); }
    return out;
  },
  _terminal() { return { zips: [], bare: [] }; },
  FollowedByExpr_fby(x, _comma, y) {
    const a = x.zips(), b = y.zips();
    return { zips: [...a.zips, ...b.zips], bare: [...a.bare, ...b.bare, [y.source.startIdx, y.source.endIdx]] };
  },
  // A comma before an elision (14.x): the elision is a comma part.
  FollowedByExpr_fbyElided(x, _comma, y) {
    const a = x.zips(), b = y.zips();
    return { zips: [...a.zips, ...b.zips], bare: [...a.bare, ...b.bare, [y.source.startIdx, y.source.endIdx]] };
  },
  // An operand of an elision is a ZipExpr: a zip there needs no parentheses.
  Elided(x, _ops, ys) {
    const out = { zips: [], bare: [] };
    for (const c of [x, ...ys.children]) {
      const r = c.zips();
      out.zips.push(...r.zips);
      out.bare.push(...r.bare, [c.source.startIdx, c.source.endIdx]);
    }
    return out;
  },
  PostfixExpr_zipColumns(expr, z) {
    const inner = expr.zips();
    return { zips: [...inner.zips, { node: this, expr, z }], bare: inner.bare };
  },
});

// The parts of a postfix zip operand: the comma parts inside one pair of
// parentheses, or the operand itself.
function partsOf(expr) {
  let n = expr;
  while (n.numChildren === 1 && ['PostfixExpr', 'PriExpr'].includes(n.ctorName)) n = n.child(0);
  if (n.ctorName !== 'PriExpr_parens') return null;
  const parts = [];
  let f = n.child(1); // Expr
  while (f.ctorName === 'Expr' || (f.ctorName === 'FollowedByExpr' && f.numChildren === 1 && f.child(0).ctorName !== 'ZipExpr')) f = f.child(0);
  const comma = n => n.ctorName === 'FollowedByExpr_fby' || n.ctorName === 'FollowedByExpr_fbyElided';
  const walk = (node) => {
    if (node.ctorName === 'FollowedByExpr') {
      const c = node.child(0);
      if (comma(c)) { walk(c.child(0)); parts.push(c.child(2)); } else parts.push(c);
    } else if (comma(node)) { walk(node.child(0)); parts.push(node.child(2)); }
    else parts.push(node);
  };
  walk(f);
  return parts;
}

// True when a part is itself a binary zip with no parentheses around it.
function isBareZip(part) {
  let n = part;
  while (n.numChildren === 1 && n.ctorName === 'ZipExpr') n = n.child(0);
  return n.ctorName === 'ZipExpr_zip';
}

// One pass: rewrite the innermost postfix zips (those with no postfix zip
// inside). Returns null when there is nothing left to rewrite.
function onePass(text) {
  const { source, positionMap } = preprocessSource(text);
  const match = g.match(source);
  if (match.failed()) return { failed: true };
  const at = i => positionMap[i];
  const after = i => positionMap[i - 1] + 1;
  const { zips, bare } = sem(match).zips();
  if (!zips.length) return null;
  const inner = zips.filter(z => !zips.some(o => o !== z && o.node.source.startIdx >= z.node.source.startIdx
    && o.node.source.endIdx <= z.node.source.endIdx));
  const reps = [];
  for (const zp of inner) {
    const s = zp.node.source.startIdx, e = zp.node.source.endIdx;
    const parts = partsOf(zp.expr);
    let body;
    if (!parts || parts.length === 1) {
      body = text.slice(at(zp.expr.source.startIdx), after(zp.expr.source.endIdx)).trim();
    } else {
      body = parts.map(p => {
        const t = text.slice(at(p.source.startIdx), after(p.source.endIdx)).trim();
        // An elision binds looser than z: (A <> B, C)z is (A <> B) z C.
        return isBareZip(p) || p.ctorName === 'Elided' ? `(${t})` : t;
      }).join(' z ');
    }
    const standsAlone = bare.some(([bs, be]) => bs === s && be === e);
    const single = !parts || parts.length === 1;
    const now = (standsAlone || single) ? body : `(${body})`;
    reps.push({ start: at(s), end: after(e), now });
  }
  reps.sort((a, b) => a.start - b.start);
  let out = '', cur = 0;
  for (const r of reps) { out += text.slice(cur, r.start) + r.now; cur = r.end; }
  out += text.slice(cur);
  return { text: out, reps };
}

export function migratePostfixZip(input) {
  const text = String(input);
  if (!/z/.test(text)) return { text, edits: [], failed: false };
  const edits = [];
  let cur = text;
  for (let pass = 0; pass < 20; pass++) {
    const r = onePass(cur);
    if (r === null) break;
    if (r.failed) {
      if (pass === 0) return { text, edits: [], failed: true };
      break;
    }
    for (const rep of r.reps) {
      const lineStart = cur.lastIndexOf('\n', rep.start - 1) + 1;
      const lineEnd = cur.indexOf('\n', rep.end) < 0 ? cur.length : cur.indexOf('\n', rep.end);
      edits.push({
        offset: rep.start,
        line: cur.slice(0, rep.start).split('\n').length,
        before: cur.slice(lineStart, lineEnd).trim(),
        after: (cur.slice(lineStart, rep.start) + rep.now + cur.slice(rep.end, lineEnd)).trim(),
      });
    }
    cur = r.text;
  }
  return { text: cur, edits, failed: false };
}

export default migratePostfixZip;

// The pips of every voice, as a string, or null if the program does not run.
// Seeded so that programs with random choices compare.
export function outputOf(text) {
  const saved = golden.CRUX_SEED;
  golden.CRUX_SEED = 'migrate-postfix-zip';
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
// when the old text does not run here (postfix z is an error in 10.0).
export function migrateAndCheck(input) {
  const res = migratePostfixZip(input);
  if (!res.edits.length) return { ...res, changed: false, runs: true };
  const before = outputOf(input);
  const now = outputOf(res.text);
  return { ...res, runs: now !== null, changed: before === null ? null : before !== now };
}

// Every string in a JSON value that holds a program with postfix z. A string
// with no mot ([) or no parenthesis is not taken for a program.
function rewriteJson(value, report, keys = null, path = '', key = null) {
  if (typeof value === 'string') {
    if (!/z/.test(value) || !value.includes('[') || !value.includes(')')) return value;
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
    process.stdout.write(migratePostfixZip(fs.readFileSync(0, 'utf8')).text);
  } else {
    let changedFiles = 0, zips = 0, differ = 0, broken = 0, unparsed = 0, notCompared = 0;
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
        zips += r.edits.length;
        for (const e of r.edits) {
          if (!quiet) console.log(`${file}${r.path ? ' ' + r.path : ''}:${e.line}: ${e.before}  ->  ${e.after}`);
        }
        if (r.changed) { differ++; console.log(`${file}${r.path ? ' ' + r.path : ''}: OUTPUT CHANGED`); }
        if (r.changed === null) notCompared++;
        if (!r.runs) { broken++; console.log(`${file}${r.path ? ' ' + r.path : ''}: the new text does not run`); }
      }
      if (write) fs.writeFileSync(file, text);
    }
    console.log(`${changedFiles} file(s) ${write ? 'rewritten' : 'would change'}, ${zips} zip(s)` +
      `, ${differ} program(s) with changed output, ${broken} that do not run, ${unparsed} not parsed.`);
    if (notCompared) console.log(`${notCompared} program(s) not compared: the old text does not run in Crux ${golden.cruxVersion || '10'}. ` +
      'To compare outputs, run the old text in a Crux 9.x checkout.');
  }
}
