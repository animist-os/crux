// Rhythm words (docs/plans/compact-rhythm-words.md): xoox is <x, o, o, x>. The
// parse action builds the RhythmLit of the bracket form, so most tests here
// compare the two spellings.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { g, gNoCalls } from '../src/grammar.js';
import '../src/index.js';
import '../src/fold/trace.js';

const { parse } = golden;
const I = golden._cruxInternals;

const last = src => parse(src).interp().sections.at(-1);
const steps = src => last(src).values.map(p => p.step);
// Every pip with its hidden act, as numbers that can be compared.
function pips(src) {
  const was = I.setKeepActs(true);
  try {
    return last(src).values.map(p => [p.step, Math.round(p.timeScale * 1e9) / 1e9, p.tag ?? null, p._act ?? null]);
  } finally { I.setKeepActs(was); }
}
const same = (a, b) => assert.deepEqual(pips(a), pips(b), `${a}   ${b}`);
const fails = (src, re) => assert.throws(() => parse(src).interp(), re, src);
// The literal of a statement, before evaluation.
function literal(src) {
  const found = parse(src).sections.at(-1).at(-1);
  assert.ok(found instanceof I.RhythmLit, src);
  return found;
}

const WORDS = [
  ['xoox', '<x, o, o, x>'],
  ['xxoxxxrx', '<x, x, o, x, x, x, r, x>'],
  ['x__o', '<x | 3, o>'],
  ['r_______', '<r | 8>'],
  ['r_', '<r | 2>'],
  ['xx/', '<x | /2, x | /2>'],
  ['x__x/', '<x | 3/4, x | /4>'],
  ['x__x/xxx/x', '<x | 3/4, x | /4, x | /3, x | /3, x | /3, x>'],
  ['x/_x/', '<x | 3/2, x | /2>'],
  ['xx/_x/', '<x | /2, x, x | /2>'],
  ['x/_/_x/', '<x | 5/2, x | /2>'],
  ['x/_x_/', '<x | 4/3, x | 2/3>'],
  ['x/o', '<x, o>'],
  ['x/_', '<x | 2>'],
  ['x/xr/_x/', '<x, x | /2, r, x | /2>'],
];

test('a word has the acts and the scales of its bracket form, before evaluation', () => {
  for (const [word, brackets] of WORDS) {
    const shape = src => literal(src).items.map(i => [i.act, i.scale ?? 1]);
    assert.deepEqual(shape(word), shape(brackets), word);
    same(word, brackets);
  }
  // A unit is implicit, as in a literal with no "|".
  assert.deepEqual(literal('xx/_x/').items.map(i => i.scale), [0.5, null, 0.5]);
});

test('every pair of the plan and of its examples gives the same pips', () => {
  // The two lines of a block differ only in the spelling of their rhythms: what
  // stands in place of each <...> of the first line is a rhythm of the second.
  const text = fs.readFileSync(new URL('../docs/plans/compact-rhythm-examples.md', import.meta.url), 'utf8');
  const quote = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let compared = 0;
  for (const [, block] of text.matchAll(/```crux\n([\s\S]*?)```/g)) {
    const [a, b] = block.trim().split('\n');
    const brackets = a.match(/<[^>]*>/g);
    const words = new RegExp(`^${a.split(/<[^>]*>/).map(quote).join('(.+?)')}$`).exec(b);
    assert.ok(words, b);
    brackets.forEach((r, i) => {
      same(r, words[i + 1]);
      if (/x/.test(r)) same(`[0...9] . (${r})`, `[0...9] . (${words[i + 1]})`);
    });
    compared++;
  }
  assert.equal(compared, 27);
});

test('an act keeps its place in the score, and the literal keeps its text', () => {
  const src = '[0, 1]\n  x/_x/';
  const lit = literal(src);
  assert.equal(lit.text, 'x/_x/');
  assert.equal(String(lit), 'x/_x/');
  assert.deepEqual(lit.items.map(i => i.pos), [src.indexOf('x'), src.indexOf('x') + 3]);
  assert.deepEqual(lit.items.map(i => i.where), ['Line 2, col 3: ', 'Line 2, col 6: ']);
  // The trace leads each rest and note of a rhythm to its own letter.
  const traced = golden.crux_trace('P = [4, 2]\nP . x_rx');
  const rest = traced.sections[0].values.find(p => p.tag === 'r');
  assert.equal(golden.crux_trace_frames(rest)[0].pos, 'P = [4, 2]\nP . x_'.length);
});

test('a word replaces the act of an at-index entry', () => {
  same('[4, 2, 1] @ [@1 xo]', '[4, 2, 1] @ [@1 <x, o>]');
  same('[4, 2, 1] @ [@1 x_o/, @2 r_]', '[4, 2, 1] @ [@1 <x | 2/3, o | /3>, @2 <r | 2>]');
});

test('a word under every operator gives what its bracket form gives', () => {
  const uses = [
    '[0...5] . @', '@ . [4, 2]', '[4, 2] . @ * |2', '[4, 2] . (@ * |/4)', '@ * [0, 1] . [5]', '[0...5] . (@ ~ 1)',
    '[0...5] . (@ : 2)', '[0...5] . (@ \\ 1)', '[0...5] . (@ p [0, 1])', '[0...5] . ((@) rev)', '[0...5] . (@, <x>)',
    '[4, 2] . (@ . <x | 3, x>)', '[4, 2, 1] @ [@1 ([5...10] . (@@))]', '[0...5] . (@ :| 7)', 'R = @\n[0...5] . R',
    'R = @\n[0...5] . <R | 2, x>', 'R = @\n[R.count, R.duration]', 'T = [0...5] . @\nT.pips . <x>', 'T = [0...5] . @\n[7...12] . T.acts',
    '[0...5] . (@)/', '[4, 2]\n_ . @', '[0...5] . @ :2',
  ];
  for (const [word, brackets] of WORDS.filter(([w]) => w.includes('x'))) {
    for (const use of uses) {
      const put = r => use.replace('@@', '#').replace(use.includes('@@') ? '#' : '@', r);
      same(put(word), put(brackets));
    }
  }
});

test('a word as a group of a bracket rhythm', () => {
  same('[0...5] . <xoox, x | 2>', '[0...5] . <x, o, o, x, x | 2>');
  same('[0...5] . <xoox | 2>', '[0...5] . <x | 2, o | 2, o | 2, x | 2>');
  same('[0...5] . <xoox/, x>', '[0...5] . <x | /4, o | /4, o | /4, x | /4, x>');
  same('[0...5] . <x/_x/>', '[0...5] . <x | 3/2, x | /2>');
  same('[0...5] . <x/_x/ | 2>', '[0...5] . <x | 3, x>');
  same('[0...5] . <xx/xx /, x>', '[0...5] . <x | /6, x | /6, x | /3, x | /3, x>');
  same('<r_>', '<r | 2>');
  same('[0...5] . < xo , r_ | /2 , x >', '[0...5] . <x, o, r, x>');
});

test('spaces, slashes and comments', () => {
  const time = src => last(src).values.reduce((t, p) => t + p.timeScale, 0).toFixed(9);
  assert.equal(time('xx/xx/'), '2.000000000');
  assert.equal(time('xx/xx'), '3.000000000');
  assert.equal(time('(xx/xx)/'), '1.000000000');
  assert.equal(time('xx/xx /'), '1.000000000');
  assert.equal(time('xxx/xxxxx/x'), '3.000000000');
  same('xx/xx /', '<x | /6, x | /6, x | /3, x | /3>');
  same('xx// note', '<x, x>');
  same('xx/ // note', '<x | /2, x | /2>');
  same('xx // note', '<x, x>');
  same('xx/x// note', '<x | /2, x | /2, x>');
});

test('a word after a user operator is its operand, with no parentheses', () => {
  same('join = _ . $\n[4, 2] join xoox', '[4, 2] . <x, o, o, x>');
  same('join = _ . $\n[4, 2] join x/_x/ * |2', '[4, 2] . <x | 3, x>');
  same('knock = xoox\n[4, 2] . (knock rev)', '[4, 2] . (<x, o, o, x> rev)');
});

test('a property of a word is read from the word', () => {
  assert.deepEqual(steps('xoox.count'), [4]);
  assert.deepEqual(steps('x/_x/.count'), [2]);
  assert.deepEqual(steps('x/_x/.duration'), [2]);
  assert.deepEqual(steps('xoox.indexes'), [0, 1, 2, 3]);
  assert.deepEqual(steps('xoox.length'), [4]);
  assert.deepEqual(steps('[4, 2] * xoox.count'), [8, 6]);
  assert.deepEqual(steps('[(xoox.count), 9]'), [4, 9]);
  assert.equal(parse('xoox.length').warnings.length, parse('R = <x>\nR.length').warnings.length);
});

test('single letters, division and longer names keep their meaning', () => {
  assert.deepEqual(steps('x = -2\n[4, 2] * x'), [2, 0]);
  assert.deepEqual(steps('x = 6\no = 2\n[x/o]'), [3]);
  assert.deepEqual(steps('x = 6\no = 2\n[(x/o)]'), [3]);
  assert.deepEqual(steps('x = 6\no = [1, 2]\n[x/o.count]'), [3]);
  assert.deepEqual(steps('x = 6\no = [1, 2]\n[(x/o.count)]'), [3]);
  assert.deepEqual(steps('x = 6\no = [1, 2]\n[x/o.duration]'), [3]);
  // After an @ target too. As a rhythm, x/o is xo.
  assert.deepEqual(steps('x = 6\no = 2\n[1] @ [@0 x/o]'), [3]);
  assert.deepEqual(steps('x = 6\no = 2\n[1] @ [@0 x/o * 2]'), [6]);
  assert.deepEqual(steps('x = 6\no = [1, 2]\n[1] @ [@0 x/o.count]'), [3]);
  assert.equal(last('x = 6\no = 2\n[1] @ [@0 x/o | 2]').toString(), '[3 | 2]');
  same('[4, 2] @ [@1 x/_/]', '[4, 2] @ [@1 <x | 2>]');
  same('[4, 2] @ [@1 x/o/_o/]', '[4, 2] @ [@1 <x, o | 3/2, o | /2>]');
  // No fallback to a rhythm when a name is not one number.
  fails('x = 6\no = [1, 2]\n[x/o]', /'o' must be a single number/);
  fails('x = 6\no = [1, 2]\n[(x/o)]', /'o' must be a single number/);
  assert.equal(last('x = [1, 2]\nx/').toString(), '[1 | /2, 2 | /2]');
  assert.deepEqual(steps('rest = [1]\nrest'), [1]);
  assert.deepEqual(steps('xor1 = [1]\nxor1'), [1]);
  assert.deepEqual(steps('ox2 = 3\n[1] * ox2'), [4]);
  assert.equal(last('r').toString(), '[r]');
  assert.equal(last('r | 4').toString(), '[r | 4]');
  // A seed name is not a name of the score.
  assert.equal(last('{0...9}==xoox').values.length, 1);
});

test('a definition binds the name on its left, and a word is never a name', () => {
  const env = golden.crux_env('Knock = xoox');
  assert.deepEqual([...env.keys()], ['Knock']);
  for (const op of ['=', ':=', '?=']) {
    fails(`xoox ${op} [1]`, /^Error: Line 1, col 1: "xoox" is a rhythm and cannot be a name\./);
    fails(`[1]\n  xx/x ${op} [1]`, /Line 2, col 3: "xx\/x" is a rhythm and cannot be a name\./);
  }
  // The place is in the text as given, also after a semicolon.
  fails('[1]; xx = [2]', /Line 1, col 6: "xx" is a rhythm/);
  // Before the general message, where a use of the name does not parse.
  fails('xx = 3\n[1 + xx]', /Line 1, col 1: "xx" is a rhythm and cannot be a name\./);
  // Not a definition.
  assert.deepEqual(steps('// xoox = [1]\n[2]'), [2]);
  // A binding of the host does not change a word.
  const seeded = golden.crux_interp('[4, 2] . xoox', new Map([['xoox', parse('[9]').interp().sections[0]]]));
  assert.deepEqual(seeded.sections[0].values.map(p => p.step), [4, 4, 4, 2]);
});

test('the same letters with capitals are reserved, and one capital is a name', () => {
  for (const name of ['Xoox', 'XO', 'xO', 'Ro', 'R_', 'xoxX']) {
    for (const op of ['=', ':=', '?=']) {
      fails(`[1]; ${name} ${op} [1]`, new RegExp(`Line 1, col 6: "${name}" is reserved for rhythms and cannot be a name\\.`));
    }
    // It has no meaning yet.
    fails(`[4, 2] . ${name}`, new RegExp(`undeclared identifier: ${name}`));
  }
  for (const name of ['X', 'O', 'R', 'R2', 'Root', 'XY', 'Xo1', '_X']) assert.deepEqual(steps(`${name} = [3]\n${name}`), [3], name);
});

test('errors', () => {
  const D = 'A = [4, 2]\nB = [2, 4]\n';
  fails(`${D}A xoox B`, /Line 3, col 3: "xoox" is a rhythm, and it follows "A" with no operator between them\. .*"A \. xoox"/);
  fails(`${D}A xoox`, /"A \. xoox"/);
  fails(`${D}A <xoox> B`, /Line 3, col 3: "<xoox>": between two phrases, angle brackets are an elision and take the name of a phrase\./);
  fails(`${D}A <x/_x/> B`, /between two phrases, angle brackets are an elision/);
  fails('[xoox]', /Line 1, col 2: "xoox" is a rhythm, and a pitch mot cannot hold a rhythm\. .*"\[4, 2\] \. xoox"/);
  fails('[1, xoox | 2]', /Line 1, col 5: "xoox" is a rhythm, and a pitch mot cannot hold a rhythm/);
  fails('[[0, xoox]]', /a pitch mot cannot hold a rhythm/);
  fails('[xoox.count]', /write "\(xoox\.count\)" for "xoox\.count"/);
  // The general message still comes for the rest.
  fails('nb = _\n[1]nb', /A call word needs a space before it/);
});

test('both grammars read words', () => {
  for (const src of ['[4, 2] . xoox', 'x/_x/', 'r_', '<x/_x/ | 2>', 'xoox.count', '[1] @ [@0 xo]']) {
    assert.ok(g.match(src).succeeded(), src);
    assert.ok(gNoCalls.match(src).succeeded(), src);
  }
});

test('long words add their times exactly', () => {
  // Seven places of 1/7 over many beats: no drift.
  const word = 'x______/'.repeat(1) + '_______/'.repeat(500) + 'x';
  assert.deepEqual(literal(word).items.map(i => i.scale), [501, null]);
});
