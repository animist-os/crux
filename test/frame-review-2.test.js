import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import '../src/fold/trace.js';

// Follow-up fixes from the independent review of 12.0 (step 8).

const golden = globalThis.golden;
const { motTime, sameTime } = golden._cruxInternals;
const run = (src, options) => golden.crux_interp(src, undefined, options);
const strs = (src, options) => run(src, options).sections.map(String);

// A range with "|" on it, an error since 13.0.
const RANGE_PIPE = /->[^,\]]*\|/;

// Programs with a curly or a number in each timeScale and count position that
// 12.0 touched, each followed by another curly so that a shifted draw shows.
// The outputs were made with the 11.1.0 bundle (git show 814d741:dist/crux.cjs)
// under the seeds a, b and c. A program with no property read and no % must
// make the same draws in the same order as 11.1.0, NaN included.
const PINNED = [
  ["A := [0 -> 1 | {1,2}]\n[{0 -> 99}]", "[26]", "[20]", "[7]"],
  ["A = [0 -> 3 | {1, 2}]\nA, [{0 -> 99}]", "[0 | NaN, 1 | NaN, 2 | NaN, 3 | NaN, 26]", "[0 | NaN, 1 | NaN, 2 | NaN, 3 | NaN, 20]", "[0 | NaN, 1 | NaN, 2 | NaN, 3 | NaN, 7]"],
  ["[0 | {1, 2}, {0 -> 99}]", "[0, 15]", "[0, 91]", "[0, 47]"],
  ["[0 | * {2, 3}, {0 -> 99}]", "[0 | 2, 15]", "[0 | 2, 91]", "[0 | 2, 47]"],
  ["[0 | / {2, 4}, {0 -> 99}]", "[0 | /2, 15]", "[0 | /2, 91]", "[0 | /2, 47]"],
  ["[| {1, 2}, {0 -> 99}]", "[0, 15]", "[0, 91]", "[0, 47]"],
  ["[| * {1, 2}, {0 -> 99}]", "[0, 15]", "[0, 91]", "[0, 47]"],
  ["[| / {2, 4}, {0 -> 99}]", "[0 | /2, 15]", "[0 | /2, 91]", "[0 | /2, 47]"],
  ["[r | / {2, 4}, {0 -> 99}]", "[r | /2, 15]", "[r | /2, 91]", "[r | /2, 47]"],
  ["[{0, 1} | {1, 2}, {0 -> 99}]", "[0, 73]", "[0 | 2, 63]", "[0, 27]"],
  ["[{0, 1} | / {2, 4}, {0 -> 99}]", "[0 | /2, 73]", "[0 | /4, 63]", "[0 | /2, 27]"],
  ["[{0 | 2, 1 | 3} | {1, 2}, {0 -> 99}]", "ERR Unsupported RandNum", "ERR Unsupported RandNum", "ERR Unsupported RandNum"],
  ["[{0 | 2, 1 | 3} | / {1, 2}, {0 -> 99}]", "[0 | 2, 73]", "[0, 63]", "[0 | 2, 27]"],
  ["[0 | {1, 3}/{2, 4}, {0 -> 99}]", "[0 | /2, 73]", "[0 | /4, 63]", "[0 | /2, 27]"],
  ["[[0 | {1, 2}, 1]/, {0 -> 99}]", "[0 | NaN, 1 | NaN, 26]", "[0 | NaN, 1 | NaN, 20]", "[0 | NaN, 1 | NaN, 7]"],
  ["[0 -> 3] \\ {1, 2}, [{0 -> 99}]", "[0, 1, 2, 15]", "[0, 1, 2, 91]", "[0, 1, 2, 47]"],
  ["[0, 1] : {1, 2}, [{0 -> 99}]", "[0, 1, 15]", "[0, 1, 91]", "[0, 1, 47]"],
  ["[0 : {1, 2}, {0 -> 99}]", "[0, 15]", "[0, 91]", "[0, 47]"],
  ["A ?= [0 -> 1 | / {2, 4}]\nA, A, [{0 -> 99}]", "[0 | /2, 1 | /2, 0 | /4, 1 | /4, 77]", "[0 | /4, 1 | /4, 0 | /4, 1 | /4, 31]", "[0 | /2, 1 | /2, 0 | /2, 1 | /2, 70]"],
  ["[0 -> 2 | / {2, 4}, {0 -> 99}]", "[0 | /2, 1 | /2, 2 | /2, 15]", "[0 | /2, 1 | /2, 2 | /2, 91]", "[0 | /2, 1 | /2, 2 | /2, 47]"],
  ["[0 | 2/{1, 2}, {0 -> 99}]", "[0 | 2, 15]", "[0 | 2, 91]", "[0 | 2, 47]"],
  ["A = [0 | {1, 2}]\nB ?= [{0 -> 9}]\nA, B, A, B, [{0 -> 99}]", "[0, 7, 0, 7, 56]", "[0, 6, 0, 3, 62]", "[0, 2, 0, 7, 7]"],
];

test('step 8.1: no property read and no %: the draws of 11.1.0', () => {
  for (const [src, ...want] of PINNED) {
    ['a', 'b', 'c'].forEach((seed, i) => {
      golden.CRUX_SEED = seed;
      let got;
      try {
        got = golden.crux_interp(src).sections.map(String).join(' ; ');
      } catch (e) {
        got = 'ERR ' + e.message.split('\n')[0];
      } finally {
        golden.CRUX_SEED = undefined;
      }
      // 13.0: "|" on a range is an error, so a row whose range takes "|"
      // gives that error, unless it failed to parse in 11.1.0 too.
      if (RANGE_PIPE.test(src) && !/^ERR Line \d+, col \d+:$/.test(want[i])) {
        assert.match(got, /^ERR Line \d+, col \d+: .*A range cannot take "\|"/, `${JSON.stringify(src)} under ${seed}`);
        return;
      }
      assert.equal(got, want[i], `${JSON.stringify(src)} under ${seed}`);
    });
  }
});

test('step 8.2: ending on F never makes negative time', () => {
  const v = run('%.duration = 1\n[0 | 1.0000000008, 1 | 0]').sections[0].values;
  assert.ok(v.every(p => p.timeScale >= 0));
  assert.ok(sameTime(motTime({ values: v }), 1));
  assert.equal(v[1].timeScale, 0);
});

test('step 8.3: a cut voice ends on F too', () => {
  const r = run('%.duration = 1\n[0 | 0.9999999992, 1 | 6]\n!\n[2]\n% : 3');
  assert.deepEqual(r.sections.map(motTime), [3, 3]);
  assert.deepEqual(r.warnings.map(w => w.kind), ['voice-cut']);
});

test('step 8.4: a frame op cannot bring signed time back', () => {
  assert.deepEqual(strs('[0]\n!\n[1]\n% , [0 | -1]\n% t'), ['[0 | 2]', '[1, 0]']);
  assert.deepEqual(strs('[0]\n!\n[1]\n% , [0 | -1]\n% /'), ['[0 | /2, 0 | /2]', '[1 | /2, 0 | /2]']);
  assert.ok(run('[0]\n!\n[1]\n% , [0 | -1]').sections.every(v => v.values.every(p => p.timeScale > 0)));
});

test('step 8.5: the pipe-only forms take a property read', () => {
  const host = { frameDuration: 4 };
  assert.deepEqual(strs('[| / %.duration, | * %.duration, | %.duration]', host), ['[0 | /4, 0 | 4, 0 | 4]']);
  assert.throws(() => run('[| / %.duration]'), /The frame duration is not known here/);
});

test('step 8.6: the subdivide check inside a mot sees ranges and curlies', () => {
  const msg = /A subdivide inside a mot needs timeScales that are numbers/;
  // 13.0: "|" on a range is an error before the subdivide check.
  assert.throws(() => golden.parse('[[0 -> 1 | %.duration]/]'), /A range cannot take "\|"/);
  for (const src of ['[[{0, 1} | %.duration]/]', '[[{0 | 2, 1} | %.duration]/]',
    '[[0 | / %.duration]/]', '[[0 & 4 | %.duration]/]', '[[0 | %.duration : 2]/]']) {
    assert.throws(() => golden.parse(src), msg, src);
  }
  // A curly gives what it gave in 11.1, not this error.
  assert.doesNotThrow(() => golden.parse('[[0 | {1, 2}]/]'));
});

test('step 8.7: steps keep a rest that placement added without an origin', () => {
  for (const op of ['% * [0 -> 1]', '% ^ [2]', '% , [0]']) {
    const t = golden.crux_trace(`%.duration = 2\n[0]\n${op}`);
    for (const p of t.sections[0].values) if (p.tag === 'r') assert.equal(p.origin, undefined, op);
  }
});
