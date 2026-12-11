// tools/migrate-steps-fold-lens.js: s, .s, f, l and .l rewritten with the core
// operators (Crux 12.0). See docs/plans/remove-steps-fold-lens.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrateStepsFoldLens, migrateAndCheck } from '../tools/migrate-steps-fold-lens.js';
import { programBits } from '../src/refactor/cost.js';

const here = path.dirname(fileURLToPath(import.meta.url));

// [old, new]. Each keeps its notes under every seed of the tool.
const RULES = [
  ['A = [0, 2, 3]\nA s [3]', 'A = [0, 2, 3]\nA * [0 -> 3]'],
  ['A = [0, 2, 3]\nA s [-2]', 'A = [0, 2, 3]\nA * [0 -> -2]'],
  ['[0, 1] s [-3/2]', '[0, 1] * [0 -> -3/2]'],
  ['[0, -2] s [4, -2]', '[0, -2] * [0 -> 4, 0 -> -2]'],
  ['[0 & 4] s [1]', '[0 & 4] * [0 -> 1]'],
  ['A = [0, 2, 3]\nA .s [1, 2]', 'A = [0, 2, 3]\nA . [[0 -> 1], [0 -> 2]]'],
  ['A = [0, 2, 3]\nA f [2]', 'A = [0, 2, 3]\nA * [0, 2 | -1]'],
  ['A = [0, 2, 3]\nA f 7', 'A = [0, 2, 3]\nA * [0, 7 | -1]'],
  ['A = [0, 2, 3]\nA f -1', 'A = [0, 2, 3]\nA * [0, -1 | -1]'],
  ['A = [0, 2, 3]\nA f [1 | 2]', 'A = [0, 2, 3]\nA * [0, 1 | -2]'],
  ['A = [0, 2, 3]\nA f [1, 4]', 'A = [0, 2, 3]\nA * [0, 1 | -1, 4 | -1]'],
  ['A = [0, 2, 3]\nA f [1 | /2]', 'A = [0, 2, 3]\nA * [0, 1 | -1/2]'],
  ['A = [0 -> 3] f 0 f 1\nA', 'A = [0 -> 3] * [0, 0 | -1] * [0, 1 | -1]\nA'],
  ['A = ([0, 2, 4, 7] f 0):2\nA', 'A = ([0, 2, 4, 7] * [0, 0 | -1]):2\nA'],
  ['[0, 1, 2, 3] @ [@1 f 2]', '[0, 1, 2, 3] @ [@1 * [0, 2 | -1]]'],
  ['[0, 2, 3]\n!\n[5, 6]\n% f [1]', '[0, 2, 3]\n!\n[5, 6]\n% * [0, 1 | -1]'],
  ['A = [0, 1, 2, 3, 4]\nA l [2]', 'A = [0, 1, 2, 3, 4]\nA p ([0 -> 1] * [0 -> A.count - 2])'],
  ['A = [0, 1, 2, 3, 4]\nA l [-2]', 'A = [0, 1, 2, 3, 4]\nA p ([0 -> 1] * [A.count - 2 -> 0])'],
  ['A = [0, 1, 2, 3, 4]\nA l [2, 3]', 'A = [0, 1, 2, 3, 4]\nA p ([0 -> 1] * [0 -> A.count - 2], [0 -> 2] * [0 -> A.count - 3])'],
  ['A = [0, 1, 2, 3, 4]\nA l [2 | /2]', 'A = [0, 1, 2, 3, 4]\nA p ([0 -> 1] * [0 -> A.count - 2]) * [| /2]'],
  ['A = [0, 1, 2, 3, 4]\nA .l [3]', 'A = [0, 1, 2, 3, 4]\n(A, A) p ([0 -> 2] * [0 -> A.count - 1])'],
  ['nug = [0, 1, 3, 2]\nA = nug l 3 f 0\nA', 'nug = [0, 1, 3, 2]\nA = nug p ([0 -> 2] * [0 -> nug.count - 3]) * [0, 0 | -1]\nA'],
  ['nug = [0, 1, 3, 2]\nD = nug * [-7 | -2] l 3\nD', 'nug = [0, 1, 3, 2]\nW1 = nug * [-7 | -2]\nD = W1 p ([0 -> 2] * [0 -> W1.count - 3])\nD'],
  ['B = [2, 1]\n  (B * B) l [3]', 'B = [2, 1]\n  W1 = B * B\n  W1 p ([0 -> 2] * [0 -> W1.count - 3])'],
  ['W1 = [2, 1]\n(W1 * [0, 4]) l 2', 'W1 = [2, 1]\nW2 = W1 * [0, 4]\nW2 p ([0 -> 1] * [0 -> W2.count - 2])'],
  ['[0, 1, 2]\n!\n[3, 4, 5, 6]\n_ l 2', '[0, 1, 2]\n!\n[3, 4, 5, 6]\n_ p ([0 -> 1] * [0 -> _.count - 2])'],
  ['[0, 2]\n!\n[1, 2]\n_ s [6]', '[0, 2]\n!\n[1, 2]\n_ * [0 -> 6]'],
];

// The tool writes 12.0 text. Under 13.0 these rewrites no longer keep the
// notes: "|" on a range is an error, and a fractional end of -> is kept.
// The range migration of 13.0 (PR 2) reports such programs.
const RULES_BEFORE_13 = [
  ['A = [0, 2, 3]\nA s [2 | /2]', 'A = [0, 2, 3]\nA * [0 -> 2 | /2]'],
  ['A = [0 | 2, 2, 3]\nA .s [2 | /2]', 'A = [0 | 2, 2, 3]\nA . [[0 -> 2 | /2]]'],
];

test('rewrites whose text no longer keeps the notes under 13.0', () => {
  for (const [before, after] of RULES_BEFORE_13) {
    const r = migrateAndCheck(before);
    assert.equal(r.text, after);
    assert.ok(!r.runs || r.changed, before);
  }
});

for (const [before, after] of RULES) {
  test(`rewrite keeps the notes: ${JSON.stringify(before)}`, () => {
    const r = migrateAndCheck(before);
    assert.equal(r.text, after);
    assert.equal(r.flagged.length, 0);
    assert.equal(r.runs, true);
    assert.equal(r.changed, false);
    assert.equal(migrateStepsFoldLens(r.text).edits.length, 0, 'a second run changes nothing');
  });
}

test('names, comments and other letters stay as they are', () => {
  for (const src of ['sx = [0]\nsx * [1]', '// A s [3] f 2 l 4\n[0]', 'lens = [0, 1]\nlens', 'fold = [1]\nfold p [0]']) {
    assert.equal(migrateStepsFoldLens(src).text, src);
  }
});

test('operators with no exact rewrite are left as written and listed', () => {
  const cases = [
    ['A = [0, 1, 2]\nA f [1 | -1]', /negative timeScale on the right of f/],
    ['A = [0, 1, 2]\nA .s [1 | -1]', /negative timeScale on the right of \.s/],
    ['A = [0, 1, 2]\nA s [r]', /a rest on the right of s/],
    ['A = [0, 1, 2]\nA l [0]', /window of 0/],
    ['A = [0, 1, 2]\nA l [{1, 2}]', /not a whole number/],
    ['A = [0, 1, 2]\nA .l [1, 2]', /more than one window/],
    ['A = [0, 1, 2] @ [@0...1 l 2]\nA', /at-index target/],
    ['[0, 1, 2]\n!\n[3, 4, 5, 6]\n(_ * [0, 1]) l 3', /expression with _/],
    ['A = [0, 1]; (A * A) l 2', /does not start its line/],
    ['[0, 1]\n!\n[2]\n(% * [0, 1]) l 2', /lens on the frame/],
  ];
  for (const [src, reason] of cases) {
    const r = migrateStepsFoldLens(src);
    assert.equal(r.flagged.length, 1, src);
    assert.match(r.flagged[0].reason, reason);
    assert.equal(r.text, src);
  }
});

test('review fixes: arguments the reader cannot use, repeats on .s, unlocked names', () => {
  // A list in parentheses is not a step: listed, and the other operators go on.
  let r = migrateStepsFoldLens('A = [0, 1]\nA f [(1, 2)], A s [1]');
  assert.equal(r.text, 'A = [0, 1]\nA f [(1, 2)], A * [0 -> 1]');
  assert.equal(r.flagged.length, 1);
  assert.match(r.flagged[0].reason, /not a mot of numbers/);
  r = migrateStepsFoldLens('A = [0, 1]\nA .s [1, 2]:2');
  assert.match(r.flagged[0].reason, /repeat on the argument of \.s/);
  r = migrateStepsFoldLens('A ?= [{0, 1}, 2, 3]\nA .l 2');
  assert.match(r.flagged[0].reason, /unlocked name \(A \?=\)/);
  r = migrateStepsFoldLens('B = [0, 1]\nA ?= (B * [0, 2]) l 2\nA');
  assert.match(r.flagged[0].reason, /unlocked statement/);
});

test('review fixes: lines in the report are lines of the input after a binding', () => {
  const r = migrateStepsFoldLens('B = [0, 1]\n(B * [0, 2]) l 2\nB f 1\nB s [r]');
  assert.deepEqual(r.edits.map(e => e.line), [2, 3]);
  assert.deepEqual(r.flagged.map(f => f.line), [4]);
});

test('review fixes: the legacy switch is put back as it was', () => {
  const { setLegacyStepsFoldLens } = golden._cruxInternals;
  setLegacyStepsFoldLens(true);
  try {
    migrateAndCheck('A = [0, 1]\nA f 1');
    assert.equal(setLegacyStepsFoldLens(true), true);
  } finally {
    setLegacyStepsFoldLens(false);
  }
  assert.equal(setLegacyStepsFoldLens(false), false);
});

test('review fixes: --write and --json keep what changes notes, and keep __proto__ data', async () => {
  const { execFileSync } = await import('node:child_process');
  const os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfl-cli-'));
  const tool = path.join(here, '..', 'tools', 'migrate-steps-fold-lens.js');
  const bad = path.join(dir, 'bad.crux');
  fs.writeFileSync(bad, 'A = [0 & 2, 3]\nA f [1]');
  assert.throws(() => execFileSync(process.execPath, [tool, '--write', bad], { stdio: 'pipe' }));
  assert.equal(fs.readFileSync(bad, 'utf8'), 'A = [0 & 2, 3]\nA f [1]');
  const json = path.join(dir, 'p.json');
  fs.writeFileSync(json, '{"__proto__": {"x": 1}, "a": {"code": "A = [0, 1]\\nA f 1"}, "b": {"code": "A = [0 & 2, 3]\\nA f [1]"}}');
  try { execFileSync(process.execPath, [tool, '--json', '--write', json], { stdio: 'pipe' }); } catch (e) { /* exit 1: one string changes notes */ }
  const out = JSON.parse(fs.readFileSync(json, 'utf8'));
  assert.ok(Object.prototype.hasOwnProperty.call(out, '__proto__'));
  assert.equal(out.a.code, 'A = [0, 1]\nA * [0, 1 | -1]');
  assert.equal(out.b.code, 'A = [0 & 2, 3]\nA f [1]');
  // stdin: the input back, and a nonzero exit, when the notes change.
  let status = 0, stdout = '';
  try { stdout = execFileSync(process.execPath, [tool], { input: 'A = [0 & 2, 3]\nA f [1]', stdio: 'pipe' }).toString(); } catch (e) { status = e.status; stdout = e.stdout.toString(); }
  assert.equal(status, 1);
  assert.equal(stdout, 'A = [0 & 2, 3]\nA f [1]');
});

test('third review: many rewrites in one program, a path with spaces, --json on stdin, no write when nothing changes', async () => {
  // The number of passes is bounded by the input, not by a fixed cap.
  const many = Array.from({ length: 150 }, () => '[0] s [1]').join('\n');
  assert.equal(migrateStepsFoldLens(many).edits.length, 150);
  const { execFileSync } = await import('node:child_process');
  const os = await import('node:os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfl space '));
  const tool = path.join(here, '..', 'tools', 'migrate-steps-fold-lens.js');
  // The CLI also runs when its path has a space: a symlink to the repo.
  const link = path.join(dir, 'crux repo');
  fs.symlinkSync(path.join(here, '..'), link);
  const out = execFileSync(process.execPath, [path.join(link, 'tools', 'migrate-steps-fold-lens.js')], { input: '[0] s [1]' }).toString();
  assert.equal(out, '[0] * [0 -> 1]');
  assert.throws(() => execFileSync(process.execPath, [tool, '--json'], { input: '{"code": "[0] s [1]"}', stdio: 'pipe' }), /--json needs file names/);
  const json = path.join(dir, 'only-flagged.json');
  const text = '{ "code": "[0] l [0]" }';
  fs.writeFileSync(json, text);
  const before = fs.statSync(json).mtimeMs;
  try { execFileSync(process.execPath, [tool, '--json', '--write', json], { stdio: 'pipe' }); } catch (e) { /* exit 1: one operator left */ }
  assert.equal(fs.readFileSync(json, 'utf8'), text);
  assert.equal(fs.statSync(json).mtimeMs, before);
});

test('the old f and l dropped diads: the rewrite keeps them, so the notes change', () => {
  assert.equal(migrateAndCheck('A = [0 & 2, 3]\nA f [1]').changed, true);
  assert.equal(migrateAndCheck('A = [0 & 2, 3, 4]\nA l [2]').changed, true);
});

test('a lens wider than its mot gave the mot unchanged: the p form does not', () => {
  const r = migrateAndCheck('A = [0, 1, 2]\nA l [6]');
  assert.equal(r.changed, true);
});

test('a program that does not parse is left alone', () => {
  const r = migrateStepsFoldLens('[0, 1 s [2]');
  assert.equal(r.failed, true);
});

// The 15 rows of the library on unet.run that used s, f or l (2026-12-10).
const LIBRARY = JSON.parse(fs.readFileSync(path.join(here, 'fixtures', 'library-steps-fold-lens.json'), 'utf8')).rows;
// Andy accepted these two: Multi Choice Fill makes the same notes for every
// fixed choice but its random draws land differently; the lens of Super
// Minimal Walking got 4 pips and a window of 6, so it did nothing, and is
// dropped by hand (scripts/migrate_crux_steps_fold_lens.cjs in disrupterbox).
const CHANGES = new Set(['Multi Choice Fill', 'Super Minimal Walking']);

test('library: every row is rewritten, runs, and keeps its notes except the two accepted rows', () => {
  assert.equal(LIBRARY.length, 15);
  for (const row of LIBRARY) {
    const r = migrateAndCheck(row.program);
    assert.ok(r.edits.length > 0, row.name);
    assert.equal(r.flagged.length, 0, row.name);
    assert.equal(r.runs, true, row.name);
    assert.equal(r.changed, CHANGES.has(row.name), row.name);
    assert.doesNotMatch(r.text.split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n'),
      /(^|[\])\w%])\s+\.?[sfl]\s+[\[\d({-]/m, row.name);
  }
});

test('library: Multi Choice Fill keeps its notes for every fixed choice', () => {
  const row = LIBRARY.find(r => r.name === 'Multi Choice Fill');
  const now = migrateStepsFoldLens(row.program).text;
  for (const a of [0, 1]) for (const c of [3, 4]) for (const ks of [[5, 5, 5, 5], [5, 8, 11, 6], [11, 7, 9, 10]]) {
    const fix = s => s.replace('{0, 1}', a).replace('{3 -> 4}', c)
      .replace('[{5 -> 11}] : 4', `[${ks.join(', ')}]`)
      .replace('[0 -> {5 -> 11}] : 4', `[${ks.map(k => `0 -> ${k}`).join(', ')}]`);
    assert.equal(migrateAndCheck(fix(row.program)).changed, false);
    assert.equal(fix(now), migrateStepsFoldLens(fix(row.program)).text);
  }
});

test('cost: the fold form costs what f [k] cost, and a property read is one operator', () => {
  assert.equal(programBits('A = [0]\nA * [0, 2 | -1]').bits, 16);
  assert.equal(programBits('A = [0]\nA * [0, -3 | -1]').bits, programBits('A = [0]\nA * [0, 3 | -1]').bits);
  // Only the exact form is free: a timeScale of -2 is not the fold.
  assert.ok(programBits('A = [0]\nA * [0, 2 | -2]').bits > 16);
  assert.equal(programBits('A = [0]\nA * [A.count]').bits - programBits('A = [0]\nA * [A]').bits, 4);
});

// Last in this file: it loads the bundle, which puts its own functions on the
// shared golden object (as scripts in disrupterbox do). The tool keeps the
// interpreter of this checkout, so it still runs the old text and still sees
// a change in the notes.
test('a bundle loaded after the tool does not change what the tool compares', async () => {
  const { createRequire } = await import('node:module');
  createRequire(import.meta.url)('../dist/crux.cjs');
  assert.equal(migrateAndCheck('A = [0 & 2, 3]\nA f [1]').changed, true);
  assert.equal(migrateAndCheck('A = [0, 2, 3]\nA f [1]').changed, false);
});
