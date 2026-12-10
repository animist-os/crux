import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import '../src/index.js';

// The rule for old programs (12.0): a program with no % outside its comments
// returns the same voices and the same duration whatever frame duration the
// host passes, and its frame is not in use. One host duration (7) is enough:
// a program with no % never reads it. Every program in examples/ and
// test/fixtures/, with a fixed run seed.

const golden = globalThis.golden;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

function crux(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...crux(p));
    else if (e.name.endsWith('.crux')) out.push(p);
  }
  return out;
}

const withoutComments = src => src.split('\n').map(l => (l.includes('//') ? l.slice(0, l.indexOf('//')) : l)).join('\n');

function outcome(src, options) {
  golden.CRUX_SEED = 'old-programs';
  try {
    const r = golden.crux_interp(src, undefined, options);
    return { voices: r.sections.map(String), duration: r.duration, used: r.frame.used };
  } catch (e) {
    return { error: e.message };
  } finally {
    golden.CRUX_SEED = undefined;
  }
}

test('old programs: the same voices and duration under any host frame duration', () => {
  const files = [...crux(path.join(root, 'examples')), ...crux(path.join(root, 'test/fixtures'))];
  let checked = 0;
  for (const file of files) {
    const src = fs.readFileSync(file, 'utf8');
    if (withoutComments(src).includes('%')) continue;
    const none = outcome(src);
    if (none.error) continue;
    assert.equal(none.used, false, file);
    assert.deepEqual(outcome(src, { frameDuration: 7 }), none, `${path.relative(root, file)} under 7`);
    checked++;
  }
  assert.ok(checked > 150, `checked ${checked}`);
});
