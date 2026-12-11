#!/usr/bin/env node
// Rewrite the pre-6.0 steps operator to the 6.0 form. Text in, text out.
//
//   node tools/migrate-steps.js file...            print the changes
//   node tools/migrate-steps.js --write file...    rewrite the files in place
//   node tools/migrate-steps.js < in.crux > out.crux
//
// Before 6.0, -> between mots was the steps operator and .-> its cog form.
// In 6.0 they are s and .s, and -> means only a range inside a mot:
//
//   [0, 3] -> [2]       [0, 3] s [2]
//   [0, 3] .-> [2]      [0, 3] .s [2]
//   [0 -> 3]            [0 -> 3]          (a range: not changed)
//   [{0 -> 2} -> 4]     [{0 -> 2} -> 4]   (a range: not changed)
//
// Only operators that the grammar reads as steps are rewritten, so ranges,
// curlies and text in `//` comments stay as they are. The operator gets a
// space on each side where it has none, because s next to a letter or digit
// would read as part of a name. A second run changes nothing. A program that
// does not parse is left alone and reported.
//
// Crux 12.0 removed s and .s. Run tools/migrate-steps-fold-lens.js on the
// output of this tool for the 12.0 forms, [0, 3] * [0 -> 2] and
// [0, 3] . [[0 -> 2]].
//
// Module API: migrateSteps(text) -> { text, edits, failed }, where each edit is
// { offset, line, before, after } with offset and line in the input text.
import fs from 'node:fs';
import { g } from '../src/grammar.js';
import '../src/index.js';

const { preprocessSource } = golden._cruxInternals;

const sem = g.createSemantics().addOperation('stepArrows', {
  _nonterminal(...children) { return children.flatMap(c => c.stepArrows()); },
  _iter(...children) { return children.flatMap(c => c.stepArrows()); },
  _terminal() { return []; },
  MulExpr_oldSteps(x, arrow, y) {
    return [...x.stepArrows(), { start: arrow.source.startIdx, end: arrow.source.endIdx, now: 's' }, ...y.stepArrows()];
  },
  MulExpr_oldDotSteps(x, arrow, y) {
    return [...x.stepArrows(), { start: arrow.source.startIdx, end: arrow.source.endIdx, now: '.s' }, ...y.stepArrows()];
  },
});

export function migrateSteps(input) {
  const text = String(input);
  if (!/->/.test(text)) return { text, edits: [], failed: false };
  const { source, positionMap } = preprocessSource(text);
  const match = g.match(source);
  if (match.failed()) return { text, edits: [], failed: true };
  const arrows = sem(match).stepArrows()
    .map(a => ({ start: positionMap[a.start], end: positionMap[a.end - 1] + 1, now: a.now }))
    .sort((a, b) => a.start - b.start);
  if (arrows.length === 0) return { text, edits: [], failed: false };
  let out = '';
  let cur = 0;
  const edits = [];
  for (const a of arrows) {
    const before = /\s/.test(text[a.start - 1] || ' ') ? '' : ' ';
    const after = /\s/.test(text[a.end] || ' ') ? '' : ' ';
    const lineStart = text.lastIndexOf('\n', a.start - 1) + 1;
    const lineEnd = text.indexOf('\n', a.end) < 0 ? text.length : text.indexOf('\n', a.end);
    // Up to 30 characters each side of the operator, for the report.
    const from = Math.max(lineStart, a.start - 30);
    const to = Math.min(lineEnd, a.end + 30);
    const left = (from > lineStart ? '…' : '') + text.slice(from, a.start);
    const right = text.slice(a.end, to) + (to < lineEnd ? '…' : '');
    edits.push({
      offset: a.start,
      line: text.slice(0, a.start).split('\n').length,
      before: (left + text.slice(a.start, a.end) + right).trim(),
      after: (left + before + a.now + after + right).trim(),
    });
    out += text.slice(cur, a.start) + before + a.now + after;
    cur = a.end;
  }
  out += text.slice(cur);
  return { text: out, edits, failed: false };
}

export default migrateSteps;

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const write = args.includes('--write');
  const files = args.filter(a => a !== '--write');
  if (files.length === 0) {
    process.stdout.write(migrateSteps(fs.readFileSync(0, 'utf8')).text);
  } else {
    let changed = 0;
    for (const file of files) {
      const before = fs.readFileSync(file, 'utf8');
      const { text, edits, failed } = migrateSteps(before);
      if (failed) console.log(`${file}: does not parse; left alone.`);
      if (!edits.length) continue;
      changed++;
      for (const e of edits) console.log(`${file}:${e.line}: ${e.before}  ->  ${e.after}`);
      if (write) fs.writeFileSync(file, text);
    }
    console.log(`${changed} file(s) ${write ? 'rewritten' : 'would change'}.`);
  }
}
