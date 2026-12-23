// tools/migrate-rhythm-words.js (docs/plans/compact-rhythm-words.md, step 1):
// a name that 16.1 reads as a rhythm gets a plain name, with every use of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrateRhythmWords, rewriteJsonText } from '../tools/migrate-rhythm-words.js';

const run = (src, libs) => migrateRhythmWords(src, { libraries: libs && new Map(Object.entries(libs)) });

test('a definition and every kind of use get the new name', () => {
  const src = [
    'xoox = [0, 1]',
    'rr := [2]',
    'ox ?= [3]',
    'xo = _ * $',
    'ro = <x, o>',
    'nn = 2',
    'xoox, rr, ox // xoox in a comment stays',
    'xoox xo 3',
    '[4] xo xoox',
    '[xoox.count, rr * 2, 1]',
    '(xoox * rr) : rr',
    '[5, 6] . <ro, x | rr, x>',
    '[1, 2, 3] @ [@1 xoox, @2 * rr]',
    '[9, 0, 1] <xoox> [0, 1, 4]',
  ].join('\n');
  const r = run(src);
  assert.equal(r.status, 'rewritten', JSON.stringify(r.reports));
  assert.equal(r.text, src
    .replace(/\bxoox\b(?! in a comment)/g, 'foo').replace(/\brr\b/g, 'wut').replace(/\box\b/g, 'bar')
    .replace(/\bxo\b/g, 'baz').replace(/\bro\b/g, 'qux'));
  assert.deepEqual(r.reports, []);
  assert.deepEqual(new Set(r.edits.map(e => e.kind)), new Set(['definition', 'reference', 'operator call', 'property read', 'rhythm', 'elision']));
  assert.deepEqual(r.edits[0], { line: 1, col: 1, kind: 'definition', before: 'xoox', after: 'foo' });
  assert.equal(run(r.text).status, 'unchanged');
});

test('acts, division, seed names and other names are not touched', () => {
  for (const src of [
    'x = 6\no = 2\n[x/o]', '[4, 2] . <x, o, o, x>', 'rest = [1]\nrest', 'xor1 = [1]\nxor1',
    '[{0, 1}==xo, {0...9}?rr]', '[1] // xoox = [2]', 'Knock = <x, o, o, x>\n[4, 2] . Knock\n',
  ]) {
    const r = run(src);
    assert.equal(r.text, src);
    assert.equal(r.status, 'unchanged', src);
    assert.deepEqual(r.reports, [], src);
  }
});

test('the new name is free, and text with a semicolon keeps its places', () => {
  assert.equal(run('xo = [1]; foo = [2]; xo, foo').text, 'wut = [1]; foo = [2]; wut, foo');
  const all = ['foo', 'wut', 'bar', 'baz', 'qux', 'zip', 'zap', 'bop'].map(n => `${n} = [2]`).join('; ');
  assert.equal(run(`${all}; xo = [1]; xo`).text, `${all}; foo2 = [1]; foo2`);
});

test('a reserved name with capitals is renamed too, and left where a host defines it', () => {
  assert.equal(run('Xoox = [1]\nR = [2]\nXoox, R').text, 'foo = [1]\nR = [2]\nfoo, R');
  const host = run('[4, 2] . RO');
  assert.equal(host.status, 'unchanged');
  assert.deepEqual(host.reports, []);
});

test('a program whose seeded draw moves with the new name is left', () => {
  const src = 'xo = [1]\nxo, [{0...99}==beef, {0...99}?beef]';
  const r = run(src);
  assert.equal(r.status, 'left');
  assert.equal(r.text, src);
  assert.match(r.reports[0].reason, /the notes change/);
});

test('an imported definition: the score and the library get the same name', () => {
  const lib = 'xo = [7]\nox = _ * xo';
  const score = '// #import lib.crux\n[1] ox, xo';
  assert.equal(run(lib).text, 'foo = [7]\nwut = _ * foo');
  const r = run(score, { 'lib.crux': lib });
  assert.equal(r.status, 'rewritten', JSON.stringify(r.reports));
  assert.equal(r.text, '// #import lib.crux\n[1] wut, foo');
  // The score has a name that the library would now take.
  const clash = run('// #import lib.crux\nfoo = [3]\nxo, foo', { 'lib.crux': lib });
  assert.equal(clash.status, 'left');
  assert.match(clash.reports[0].reason, /has a foo of its own/);
  // A name of the score must not hide one of the library.
  assert.equal(run('// #import b.crux\nxo = [3]\nxo, foo', { 'b.crux': 'foo = [7]' }).text, '// #import b.crux\nwut = [3]\nwut, foo');
  // Two libraries that would each give a name of theirs the new name foo.
  const two = run('// #import a.crux\n// #import b.crux\nxx, xo', { 'a.crux': 'xx = [1]', 'b.crux': 'xo = [2]' });
  assert.equal(two.status, 'left');
  assert.match(two.reports[0].reason, /Rename it by hand/);
});

test('a name with no definition is left for review', () => {
  const r = run('[4, 2] . xoox');
  assert.equal(r.status, 'unchanged');
  assert.equal(r.text, '[4, 2] . xoox');
  assert.deepEqual([r.reports[0].line, r.reports[0].col, r.reports[0].blocking], [1, 10, false]);
  assert.match(r.reports[0].reason, /no definition/);
  assert.match(run('// #import gone.crux\nxoox', {}).reports[0].reason, /import gone\.crux was not found/);
  // Text that is already in the new form.
  assert.equal(run('[4, 2] . x__x/xx').status, 'unchanged');
});

test('a program that does not run on its own is left, or renamed with unchecked', () => {
  const src = 'xx = [1]\nxx, Missing';
  const r = run(src);
  assert.equal(r.status, 'left');
  assert.equal(r.text, src);
  assert.match(r.reports[0].reason, /does not run on its own: undeclared identifier: Missing/);
  const forced = migrateRhythmWords(src, { unchecked: true });
  assert.equal(forced.text, 'foo = [1]\nfoo, Missing');
  assert.match(forced.reports[0].reason, /not compared/);
});

test('libraries can be a function of the name and the importer, as for crux_imports', () => {
  const files = { 'drums/main': '// #import common.crux\nox = xx', 'bass/main': '// #import common.crux\nro = xx', 'drums/common': 'xx = [1]', 'bass/common': 'xx = [2]\nfoo = [3]' };
  const libraries = (name, importer) => {
    const id = name === 'common.crux' ? importer.replace('main', 'common') : name.replace('.crux', '');
    return files[id] && { id, source: files[id] };
  };
  const one = migrateRhythmWords('// #import drums/main.crux\nox, xx', { libraries, id: 'score' });
  assert.equal(one.text, '// #import drums/main.crux\nwut, foo', JSON.stringify(one.reports));
  // The two common.crux give xx two new names.
  const both = migrateRhythmWords('// #import drums/main.crux\n// #import bass/main.crux\nxx', { libraries, id: 'score' });
  assert.equal(both.status, 'left');
  assert.match(both.reports[0].reason, /not the same in every imported library/);
});

test('--write reads every file before it changes one, and a later run reports the old name', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rhythm-words-'));
  const file = name => path.join(dir, name);
  fs.writeFileSync(file('L.crux'), 'xx = [7]\n');
  fs.writeFileSync(file('score.crux'), '// #import L.crux\nxx\n');
  fs.writeFileSync(file('late.crux'), '// #import L.crux\nxx\n');
  const tool = fileURLToPath(new URL('../tools/migrate-rhythm-words.js', import.meta.url));
  const cli = (...args) => spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8' });
  const dry = cli(file('L.crux'), file('score.crux'));
  assert.match(dry.stdout, /would rewrite 2 programs in 2 files/);
  assert.equal(fs.readFileSync(file('L.crux'), 'utf8'), 'xx = [7]\n');
  const done = cli('--write', file('L.crux'), file('score.crux'));
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal(fs.readFileSync(file('L.crux'), 'utf8'), 'foo = [7]\n');
  assert.equal(fs.readFileSync(file('score.crux'), 'utf8'), '// #import L.crux\nfoo\n');
  const late = cli('--write', file('late.crux'));
  assert.match(late.stdout, /REVIEW: xx: no definition in the program or its imports/);
  assert.match(cli('--write', file('L.crux'), file('score.crux')).stdout, /rewrote 0 programs in 0 files; 0 to review/);
  fs.rmSync(dir, { recursive: true });
});

test('a division by a name with "_" after an @ target is left', () => {
  const r = run('x = 6\n_x = 2\n[1] @ [@0 x/_x]');
  assert.equal(r.status, 'left');
  assert.match(r.reports[0].reason, /Put a division in parentheses/);
  assert.equal(run('x = 6\n_x = 2\n[1] @ [@0 (x/_x)]').status, 'unchanged');
});

test('a program of Crux 15 is compared with the forms of 15', () => {
  const r = run('xo = [4, r, 2]\nxo .j [| 2]');
  assert.equal(r.status, 'rewritten');
  assert.deepEqual(r.reports, []);
});

test('JSON: only the program strings with such a name change', () => {
  const src = '{ "n": 1.50, "code": "xo = [1]\\nxo", "title": "xo = [1]" }';
  const r = rewriteJsonText(src, new Set(['code']));
  assert.equal(r.text, '{ "n": 1.50, "code": "foo = [1]\\nfoo", "title": "xo = [1]" }');
  assert.equal(r.results.length, 1);
  const imports = rewriteJsonText('{"code":"// #import L.crux\\nxx.count"}', null, { libraries: new Map([['L.crux', 'xx = [7]']]) });
  assert.equal(imports.text, '{"code":"// #import L.crux\\nfoo.count"}');
});

test('no example uses a reserved name', () => {
  const root = fileURLToPath(new URL('../examples', import.meta.url));
  const files = fs.readdirSync(root, { recursive: true }).filter(f => String(f).endsWith('.crux'));
  assert.ok(files.length > 200);
  for (const name of files) {
    const f = path.join(root, name);
    const text = fs.readFileSync(f, 'utf8');
    const r = migrateRhythmWords(text);
    assert.equal(r.text, text, f);
    assert.ok(!r.reports.some(x => x.blocking), f);
  }
});
