// User operators, PR 1a (14.0 plan, docs/plans/user-operators.md): the
// grammar reads a call word and a flat tail after it, and resolveCall groups
// the tail. Calls are not in this version: each is a parse error, with the
// message of the 13.0 grammar. Every program that parses under 13.0 gives the
// same parse tree under the new grammar.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { g, g13 } from '../src/grammar.js';
import '../src/index.js';

const golden = globalThis.golden;
const I = golden._cruxInternals;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

// nb takes only a left operand; win, op and pair take two.
const SHAPES = { nb: 'post', win: 'bin', op: 'bin', pair: 'bin', first: 'post' };
const grouped = src => I.callSummary(src, SHAPES);

test('a call groups as the binary operators do, left to right', () => {
  assert.deepEqual(grouped('A nb win 3'), ['(win (nb A) 3)']);
  assert.deepEqual(grouped('A nb t'), ['(t (nb A))']);
  assert.deepEqual(grouped('A win B t'), ['(win A (t B))']);
  assert.deepEqual(grouped('A win 3 * B'), ['(* (win A 3) B)']);
  assert.deepEqual(grouped('A z B win 3, C'), ['(win B 3)']);
  // A postfix call takes all of its left side; the left side is shown as written.
  assert.deepEqual(grouped('A * B nb'), ['(nb A * B)']);
  assert.deepEqual(grouped('X k c nb'), ['(nb X k c)']);
});

test('a postfix after a call applies to the call; after the right operand, to that operand', () => {
  assert.deepEqual(grouped('A nb : 3'), ['(: (nb A) 3)']);
  assert.deepEqual(grouped('A nb d 1/2'), ['(d (nb A) 1/2)']);
  assert.deepEqual(grouped('A nb \\ 2'), ['(\\ (nb A) 2)']);
  assert.deepEqual(grouped('A nb : | 4'), ['(: | (nb A) 4)']);
  assert.deepEqual(grouped('A win cnt t'), ['(win A (t cnt))']);
  assert.deepEqual(grouped('A win [0] /'), ['(win A (/ [0]))']);
});

test('a name after d or a is its argument; a call after d needs parentheses', () => {
  assert.deepEqual(grouped('A = [0, 1]\nA d nb'), []);
  assert.deepEqual(grouped('cnt = 1\n[0, 2] a cnt'), []);
  assert.deepEqual(grouped('(A d) nb'), ['(nb (A d))']);
});

test('operands of a call: a name, a negative number, a range of an @ entry', () => {
  assert.deepEqual(grouped('[9] pair first'), ['(pair [9] first)']);
  assert.deepEqual(grouped('X op -3'), ['(op X -3)']);
  assert.deepEqual(grouped('R @ [@0...1 win 2]'), ['(win @0...1 2)']);
  assert.deepEqual(grouped('[(A win 2), 9]'), ['(win A 2)']);
});

test('the errors of grouping', () => {
  assert.throws(() => grouped('A nb win t'), /"win" takes a right operand/);
  assert.throws(() => grouped('A nb [1]'), /"nb" takes no right operand, so "\[1\]" after "A nb" has no operator before it/);
  assert.throws(() => grouped('A zz 3'), /"zz" stands where an operator goes/);
});

test('@N name with a closed name is the replace of 13.0; an open name is a call (14.0)', () => {
  const r = golden.crux_interp('qq = [5]\n[1, 2, 3] @ [@1 qq]');
  assert.deepEqual(r.sections[0].values.map(p => p.step), [1, 5, 3]);
  const k = golden.crux_interp('keep = _\n[1, 2, 3]\n_ @ [@1 keep]');
  assert.deepEqual(k.sections[0].values.map(p => p.step), [1, 2, 3]);
  const w = golden.crux_interp('keep = _\n[1, 2, 3]\n_ @ [@1 [keep]]');
  assert.deepEqual(w.sections[0].values.map(p => p.step), [1, 1, 2, 3, 3]);
});

test('a word in the place of an operator that cannot be called is an error that says why', () => {
  const err = src => { try { golden.parse(src); } catch (e) { return e.message; } return null; };
  assert.match(err('win = [1]\n[1] win 2'), /"win" stands where an operator goes, but its definition has no _/);
  assert.match(err('The one reads the file'), /"one" stands where an operator goes, but no name "one" is defined above/);
  // A word that starts with an operator letter and is not a name: the
  // glued-operator text of 9.0.
  assert.match(err('x = [0]\nx tie').split('\n').pop(), /^"t" is an operator and must not touch what follows it/);
  // The statement above is parsed first, as for any error in a statement.
  assert.match(err('A l [3]\n[1] foo 2'), /^Line 1, col 3: "l" \(lens\) was removed/);
});

// A summary of an Ohm parse tree: rule names and terminals. The 14.0
// replaceWord entry is the 13.0 replace entry, read first.
const treeSemantics = new Map();
function treeOf(grammar, src) {
  if (!treeSemantics.has(grammar)) treeSemantics.set(grammar, grammar.createSemantics().addOperation('tree', {
    _nonterminal(...children) {
      let name = this.ctorName;
      let kids = children;
      if (name === 'AtIndexEntry_replaceWord') { name = 'AtIndexEntry_replace'; kids = children.slice(3); }
      return name + '(' + kids.map(c => c.tree()).join(',') + ')';
    },
    _terminal() { return this.sourceString; },
    _iter(...children) { return '[' + children.map(c => c.tree()).join(',') + ']'; },
  }));
  const m = grammar.match(src);
  return m.failed() ? null : treeSemantics.get(grammar)(m).tree();
}

function programs() {
  const out = [];
  const walk = dir => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) walk(p);
      else if (f.name.endsWith('.crux')) out.push([path.relative(root, p), fs.readFileSync(p, 'utf8')]);
    }
  };
  walk(path.join(root, 'examples'));
  walk(path.join(root, 'test/fixtures'));
  const lib = JSON.parse(fs.readFileSync(path.join(root, 'test/fixtures/library-steps-fold-lens.json'), 'utf8'));
  for (const r of lib.rows) out.push([`library ${r.name}`, r.program]);
  return out;
}

// Names that start with an operator letter or r, then _ or a letter or a
// digit: a call word never starts inside them.
const SPLIT_NAMES = ['r_key', 'a_b', 'd2x', 'k_1', 'p_q', 't_x', 'z_9', 's_x', 'f_x', 'j_x', 'l_x', 'm_x', 'rkey', 'r2', 'a2'];
const splitPrograms = () => SPLIT_NAMES.flatMap(n => [
  `${n} = 4\n[${n} * 2]`, `${n} = 4\n[${n} - 1, 2]`, `${n} = 4\n[0...${n} - 1]`, `${n} = 4\n[2 * ${n} | 2]`,
  `${n} = [1, 2]\n${n}`, `${n} = [1, 2]\n[${n}]`, `${n} = [1]\n[0] * ${n}`, `${n} = [1]\n${n} t`,
  `${n} = [1]\n${n} * [0, 2], ${n}`, `${n} = [1]\n[0, 1] @ [@0 ${n}]`, `${n} = 2\n[0] : ${n}`,
]);

test('a name that starts with an operator letter or r is never split into a call', () => {
  let parsed = 0;
  for (const src of splitPrograms()) {
    const before = treeOf(g13, src);
    if (before !== null) {
      assert.equal(treeOf(g, src), before, src);
      parsed++;
    } else {
      // 13.0 reads r in r_key as a rest in some places, so these do not
      // parse (as [0, 1] @ [@0 r_key]). They stay errors.
      assert.throws(() => golden.parse(src), undefined, src);
    }
  }
  assert.ok(parsed > 100, `parsed ${parsed}`);
  assert.deepEqual(golden.crux_interp('r_key = 4\n[r_key * 2]').sections[0].values.map(p => p.step), [8]);
  assert.deepEqual(golden.crux_interp('d2x = 3\n[d2x * 2, 1]').sections[0].values.map(p => p.step), [6, 1]);
});

test('every program of examples/ and the fixtures parses to the same tree as under 13.0', () => {
  let compared = 0;
  for (const [name, text] of programs()) {
    const { source } = I.preprocessSource(text);
    // 13.0 reads a rhythm word (16.1) as a name.
    if (/\brhythmWord\b/.test(treeOf(g, source) ?? '')) continue;
    const before = treeOf(g13, source);
    if (before === null) continue;
    assert.equal(treeOf(g, source), before, name);
    compared++;
  }
  // Since 16.0 most examples hold rhythm mots, which 13.0 does not parse.
  assert.ok(compared > 40, `compared ${compared}`);
});
