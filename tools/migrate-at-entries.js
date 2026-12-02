#!/usr/bin/env node
// Rewrite 3.x at-index entries to the 4.0 form. Text in, text out.
//
//   node tools/migrate-at-entries.js file...            print the changes
//   node tools/migrate-at-entries.js --write file...    rewrite the files in place
//   node tools/migrate-at-entries.js < in.crux > out.crux
//
// In 3.x an entry was an index and a value: [@3 -3]. In 4.0 an entry names an
// operator: [@3 * -3]. The rewrite gives the same pips:
//
//   @3 -3          @3 * -3          a plain number
//   @5 [4, 3]/     @5 * [4, 3]/     a mot (also nested, or subdivided)
//   @3 5 | 2       @3 * [5 | 2]     anything else: rest, curly, range, name,
//   @3 r           @3 * [r]           diad, arithmetic, a value with a duration
//   @3 | 2         @3 j | 2         pipe-only: set the duration
//   @3 |           @3 j |           (3.x sets the duration to 1, so does 4.0)
//   @3 5 |         @3 * 0           3.x left the pip as it was
//
// Comments, spacing and all other text stay as they are. Text that is already
// in the 4.0 form does not change, so a second run changes nothing. Entries in
// `//` comments are rewritten too. An `[@` that does not parse as an at-index
// list is left alone.
//
// Module API: migrateAtEntries(text) -> { text, edits }, where each edit is
// { offset, line, before, after } with offset and line in the input text.
import fs from 'node:fs';
import { g } from '../src/grammar.js';

const NUMBER = /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/;

// The end of the bracket group that opens at text[i], or -1.
function groupEnd(text, i) {
  const close = { '[': ']', '(': ')', '{': '}' };
  const stack = [];
  for (let k = i; k < text.length; k++) {
    const c = text[k];
    if (c === '\n' || c === '\r' || c === ';') return -1; // a statement ends here
    if (close[c]) stack.push(close[c]);
    else if (c === ']' || c === ')' || c === '}') {
      if (stack.pop() !== c) return -1;
      if (stack.length === 0) return k;
    }
  }
  return -1;
}

// The 4.0 text for a 3.x value.
function convert(value) {
  const v = value.trim();
  if (/^\|/.test(v)) return `j ${v}`;
  if (/^[^|]*\|$/.test(v)) return '* 0';
  if (NUMBER.test(v)) return `* ${v}`;
  if (v[0] === '[') {
    const end = groupEnd(v, 0);
    const rest = end < 0 ? null : v.slice(end + 1).trim();
    if (rest === '' || rest === '/') return `* ${v}`;
  }
  return `* [${v}]`;
}

const sem = g.createSemantics().addOperation('atEdits', {
  _nonterminal(...children) { return children.flatMap(c => c.atEdits()); },
  _iter(...children) { return children.flatMap(c => c.atEdits()); },
  _terminal() { return []; },
  AtIndexEntry_bare(_at, _h1, index, _h2, value) {
    const start = index.source.endIdx;
    const end = value.source.endIdx;
    return [{ start, end, text: ' ' + convert(value.sourceString) }];
  },
  AtIndexEntry_chain(_at, expr, _end) {
    // Two 3.x values parse as 4.0 operators: "@2 .5" (the number .5, not the
    // dot operator) and "@2 r | 3" (a rest, not the reich operator). 4.0
    // refuses both shapes, so they are always the 3.x values.
    const m = /^(@[ \t]*[+-]?\d+)[ \t]*(\.\d+|r[ \t]*\|.*)$/.exec(expr.sourceString.trim());
    if (m) {
      const start = expr.source.startIdx + expr.sourceString.indexOf(m[1]) + m[1].length;
      return [{ start, end: expr.source.endIdx, text: ' ' + convert(m[2]) }];
    }
    return expr.atEdits();
  },
});

export function migrateAtEntries(input) {
  const text = String(input);
  const edits = [];
  const open = /\[[ \t]*@[ \t]*[+-]?\d/g;
  let m;
  while ((m = open.exec(text))) {
    const start = m.index;
    const end = groupEnd(text, start);
    if (end < 0) continue;
    const list = text.slice(start, end + 1);
    const match = g.match(list, 'PriExpr');
    if (match.failed()) continue;
    for (const e of sem(match).atEdits()) edits.push({ start: start + e.start, end: start + e.end, text: e.text });
    open.lastIndex = end + 1;
  }
  if (edits.length === 0) return { text, edits: [] };
  edits.sort((a, b) => a.start - b.start);
  let out = '';
  let cur = 0;
  const report = [];
  for (const e of edits) {
    // The entry from its @ to the end of the value, for the report.
    const at = text.lastIndexOf('@', e.start);
    const before = text.slice(at, e.end);
    const after = text.slice(at, e.start) + e.text;
    report.push({ offset: at, line: text.slice(0, at).split('\n').length, before, after });
    out += text.slice(cur, e.start) + e.text;
    cur = e.end;
  }
  out += text.slice(cur);
  return { text: out, edits: report };
}

export default migrateAtEntries;

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const files = args.filter(a => a !== '--write');
  if (files.length === 0) {
    process.stdout.write(migrateAtEntries(fs.readFileSync(0, 'utf8')).text);
  } else {
    let changed = 0;
    for (const file of files) {
      const before = fs.readFileSync(file, 'utf8');
      const { text, edits } = migrateAtEntries(before);
      if (!edits.length) continue;
      changed++;
      for (const e of edits) console.log(`${file}:${e.line}: ${e.before}  ->  ${e.after}`);
      if (write) fs.writeFileSync(file, text);
    }
    console.log(`${changed} file(s) ${write ? 'rewritten' : 'would change'}.`);
  }
}
