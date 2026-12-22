#!/usr/bin/env node
// Check that a change to Crux leaves the library's notes as they were.
//
//   node tools/library-notes.mjs dump --library <file or URL> --out <file>
//   node tools/library-notes.mjs compare <before.json> <after.json>
//
// dump runs every program of a library with this checkout's src/index.js and
// writes what each one plays: for each section, the step, timeScale, tag, diad
// and key of each pip, or the error text. Math.random is seeded again before
// each program, so a program with open choices makes the same draws in both
// dumps as long as the change does not move a draw.
// compare prints the programs whose notes differ and exits 1 if there are any.
//
// The library is the JSON of /golden/crux_programs/list ({ programs: [...] })
// or a plain array of { name, program }. The dumps are generated data: write
// them outside the repo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function keyOf(pip) {
  const k = pip.key;
  if (!k) return null;
  return [k.base ?? null, (k.area && k.area.name) ?? null];
}

function pipRecord(p) {
  if (p && Array.isArray(p.values)) return p.values.map(pipRecord);
  return [p.step, Number(p.timeScale), p.tag ?? null, p.diad ?? null, keyOf(p)];
}

async function readLibrary(source) {
  let text;
  if (/^https?:\/\//.test(source)) {
    const res = await fetch(source);
    if (!res.ok) throw new Error(`${source}: HTTP ${res.status}`);
    text = await res.text();
  } else {
    text = fs.readFileSync(source, 'utf8');
  }
  const data = JSON.parse(text);
  const rows = Array.isArray(data) ? data : data.programs;
  if (!Array.isArray(rows)) throw new Error('The library has no list of programs.');
  return rows;
}

async function dump(args) {
  const library = args['--library'];
  const out = args['--out'];
  if (!library || !out) throw new Error('dump needs --library and --out.');
  await import(pathToFileURL(path.join(here, '..', 'src', 'index.js')).href);
  const g = globalThis.golden;
  const rows = await readLibrary(library);
  const result = {};
  const realRandom = Math.random;
  let failed = 0;
  for (const [i, row] of rows.entries()) {
    const id = `${row.id ?? i} ${row.name ?? ''}`.trim();
    Math.random = seededRandom(1 + i);
    try {
      const r = g.crux_interp(row.program ?? '');
      result[id] = { sections: r.sections.map(s => s.values.map(pipRecord)) };
    } catch (e) {
      failed++;
      result[id] = { error: String(e && e.message).split('\n')[0] };
    } finally {
      Math.random = realRandom;
    }
  }
  fs.writeFileSync(out, JSON.stringify(result));
  console.log(`${rows.length} programs, ${failed} with an error. Wrote ${out}.`);
}

function compare(a, b) {
  const before = JSON.parse(fs.readFileSync(a, 'utf8'));
  const after = JSON.parse(fs.readFileSync(b, 'utf8'));
  const ids = new Set([...Object.keys(before), ...Object.keys(after)]);
  let differ = 0;
  for (const id of ids) {
    const x = JSON.stringify(before[id]);
    const y = JSON.stringify(after[id]);
    if (x === y) continue;
    differ++;
    const why = !before[id] ? 'only in the second dump'
      : !after[id] ? 'only in the first dump'
      : before[id].error || after[id].error ? `error: ${before[id].error ?? 'none'} -> ${after[id].error ?? 'none'}`
      : 'notes differ';
    console.log(`DIFFERENT  ${id}  (${why})`);
  }
  console.log(`${ids.size} programs compared, ${differ} different.`);
  return differ === 0;
}

const [mode, ...rest] = process.argv.slice(2);
try {
  if (mode === 'dump') {
    const args = {};
    for (let i = 0; i < rest.length; i += 2) args[rest[i]] = rest[i + 1];
    await dump(args);
  } else if (mode === 'compare' && rest.length === 2) {
    process.exit(compare(rest[0], rest[1]) ? 0 : 1);
  } else {
    console.error('Usage: library-notes.mjs dump --library <file or URL> --out <file> | compare <before.json> <after.json>');
    process.exit(2);
  }
} catch (e) {
  console.error(String(e && e.message));
  process.exit(2);
}
