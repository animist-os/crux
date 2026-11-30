#!/usr/bin/env node
// Find Crux library programs that no longer parse because they use removed syntax,
// and optionally delete them.
//
//   node tools/find-deprecated-programs.js                 report only (default)
//   node tools/find-deprecated-programs.js --json out.json write the report as JSON too
//   node tools/find-deprecated-programs.js --delete        delete the deprecated ones
//
// Every program is run through the live parser in ../src. A program that fails is
// sorted into one of these:
//
//   slice  the `_` slice operator (`A 0 _ 16`, `{0 -> 4} _ {5, 6, 7}`).
//          Became `…` in 959b4f1 (2025-11-18), removed in 39d477e (2025-11-27).
//   poly   the `&&` polyphony operator. Removed in 055d123 (2026-05-11); use `!` sections.
//   other  any other parse error (a typo, say). Reported, never deleted.
//
// Deleting needs the library's delete route, which lives in
// modules/golden/golden_crux_programs_server.js. Set it before using --delete:
//
//   CRUX_PROGRAMS_DELETE_URL='https://unet.run/golden/crux_programs/<route>/{id}'
//   CRUX_PROGRAMS_DELETE_METHOD=DELETE        (default DELETE)
//   CRUX_PROGRAMS_AUTH='Bearer ...'           (optional Authorization header)

import fs from 'node:fs';
import '../src/index.js';

const LIST_URL = process.env.CRUX_PROGRAMS_LIST_URL || 'https://unet.run/golden/crux_programs/list';

const args = process.argv.slice(2);
const doDelete = args.includes('--delete');
const jsonOut = args.includes('--json') ? args[args.indexOf('--json') + 1] : null;

// Code with `//` comments removed, so removed syntax mentioned in a comment doesn't count.
const code = (src) => src.split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');

// `_` as a binary or postfix slice: an index (number or curly) on at least one side.
// A bare `_` (global placeholder) has an operator or bracket on both sides instead.
const SLICE = /(?:\d|\}|\]|\))\s*_\s*(?:-?\d|\{)|(?:^|[\s(,])\{[^}]*\}\s*_|\b-?\d+\s*_(?![\w])/;
const POLY = /&&/;

function classify(src) {
  const c = code(src);
  if (POLY.test(c)) return 'poly';
  if (SLICE.test(c)) return 'slice';
  return 'other';
}

function check(src) {
  try {
    golden.parse(src).interp();
    return null;
  } catch (e) {
    return e.message.split('\n')[0];
  }
}

async function deleteProgram(id) {
  const tmpl = process.env.CRUX_PROGRAMS_DELETE_URL;
  if (!tmpl) throw new Error('CRUX_PROGRAMS_DELETE_URL is not set (see the header of this file)');
  const headers = {};
  if (process.env.CRUX_PROGRAMS_AUTH) headers.Authorization = process.env.CRUX_PROGRAMS_AUTH;
  const res = await fetch(tmpl.replace('{id}', encodeURIComponent(id)), {
    method: process.env.CRUX_PROGRAMS_DELETE_METHOD || 'DELETE',
    headers,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${await res.text()}`);
}

const { programs } = await (await fetch(LIST_URL)).json();

const failed = [];
for (const p of programs) {
  const err = check(p.program);
  if (err) failed.push({ id: p.id, order: p.order, name: p.name, tags: p.tags, kind: classify(p.program), error: err, program: p.program });
}

const deprecated = failed.filter((f) => f.kind !== 'other');
const other = failed.filter((f) => f.kind === 'other');

console.log(`${programs.length} programs, ${failed.length} fail to parse\n`);
console.log(`Deprecated syntax (${deprecated.length}):`);
for (const f of deprecated) console.log(`  [${f.kind}] ${f.order} ${f.name} (${f.id})`);
console.log(`\nOther errors, not touched (${other.length}):`);
for (const f of other) console.log(`  ${f.order} ${f.name} (${f.id}): ${f.error}`);

if (jsonOut) {
  fs.writeFileSync(jsonOut, JSON.stringify({ listUrl: LIST_URL, checkedAt: new Date().toISOString(), deprecated, other }, null, 2));
  console.log(`\nWrote ${jsonOut}`);
}

if (!doDelete) {
  if (deprecated.length) console.log('\nDry run. Pass --delete to remove the deprecated programs.');
  process.exit(0);
}

// Keep a copy of everything we delete next to the script's working directory.
const backup = `deleted-crux-programs-${Date.now()}.json`;
fs.writeFileSync(backup, JSON.stringify(deprecated, null, 2));
console.log(`\nBacked up ${deprecated.length} programs to ${backup}`);

let failures = 0;
for (const f of deprecated) {
  try {
    await deleteProgram(f.id);
    console.log(`  deleted ${f.order} ${f.name}`);
  } catch (e) {
    failures++;
    console.log(`  FAILED ${f.order} ${f.name}: ${e.message}`);
  }
}
process.exit(failures ? 1 : 0);
