// Phrase elision (docs/plans/phrase-elision.md): A <> B, A <n> B, A <?> B and
// A <n?> B. The syntax is in development: the parse refuses it unless
// _cruxInternals.setElision is on. This file turns it on for its own process.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { g, g13, gNoCalls, gNoCalls14 } from '../src/grammar.js';
import '../src/index.js';

const golden = globalThis.golden;
const I = golden._cruxInternals;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
I.setElision(true);

const parseErr = src => { try { golden.parse(src); } catch (e) { return e.message; } return null; };

// The grouping of a parsed expression: (op left right) for each join and
// comma, a name for a reference, the class for anything else.
function shape(n) {
  if (n instanceof I.Elision) return `(${n.token} ${shape(n.x)} ${shape(n.y)})`;
  if (n instanceof I.FollowedBy) return `(, ${shape(n.x)} ${shape(n.y)})`;
  if (n && n.constructor && n.constructor.name === 'Ref') return n.name;
  if (n && n.constructor && n.constructor.name === 'Call') return `(${n.name} ${shape(n.left)}${n.right ? ' ' + shape(n.right) : ''})`;
  if (n && 'x' in n && 'y' in n) return `(${n.constructor.name} ${shape(n.x)} ${shape(n.y)})`;
  return n && n.constructor ? n.constructor.name : String(n);
}
const grouped = src => {
  const stmts = golden.parse(src).sections.flat();
  const last = stmts[stmts.length - 1];
  return shape(last.expr && !(last instanceof I.Elision) ? last.expr : last);
};

// ---- PR 1: grammar and trees ----

test('the grouping table of the plan', () => {
  assert.equal(grouped('A <> B * |-1'), '(<> A (Mul B Mot))');
  assert.equal(grouped('A z B <> C z D'), '(<> ZipInfix ZipInfix)');
  assert.equal(grouped('I, A <> B, C'), '(, (, I (<> A B)) C)');
  assert.equal(grouped('A <> B <?> C'), '(<?> (<> A B) C)');
  assert.equal(grouped('A <> (B <?> C)'), '(<> A (<?> B C))');
  assert.equal(grouped('A <2> B <3?> C <> D'), '(<> (<3?> (<2> A B) C) D)');
  assert.equal(grouped('mirror = _ ^ [-1]\nA mirror <> B'), '(<> (mirror A) B)');
  assert.equal(grouped('pair = _ * $\nA pair B <> C'), '(<> (pair A B) C)');
  assert.equal(grouped('[(A <> B), 0]'), 'Mot');
  assert.equal(grouped('R @ [@1 (A <> B)]'), '(AtIndexOp R AtIndexMot)');
});

test('join = _ <> $ is a strict binary user operator', () => {
  const ast = golden.parse('join = _ <> $\nA join B');
  const def = ast.sections[0][0];
  assert.equal(shape(def.expr), '(<> GlobalPlaceholder $)');
  assert.equal(def.expr.optional, false);
  assert.equal(grouped('join = _ <> $\nA join B'), '(join A B)');
  assert.deepEqual(I.callSummary('A join B <> C', { join: 'bin' }), ['(join A B)']);
});

test('the four forms: mode, width, token and place', () => {
  const at = src => { const e = golden.parse(src).sections[0][0]; return [e.token, e.width, e.optional]; };
  assert.deepEqual(at('A <> B'), ['<>', 1, false]);
  assert.deepEqual(at('A <1> B'), ['<1>', 1, false]);
  assert.deepEqual(at('A <3> B'), ['<3>', 3, false]);
  assert.deepEqual(at('A <?> B'), ['<?>', 1, true]);
  assert.deepEqual(at('A <1?> B'), ['<1?>', 1, true]);
  assert.deepEqual(at('A <12?> B'), ['<12?>', 12, true]);
  assert.deepEqual(at('A<>B'), ['<>', 1, false]);
  assert.deepEqual(at(`A <${Number.MAX_SAFE_INTEGER}> B`), [`<${Number.MAX_SAFE_INTEGER}>`, Number.MAX_SAFE_INTEGER, false]);
  // The place of the operator, in the source as given (";" ends a line).
  const src = 'A = [0]; B = [0]\nA  <3?>  B';
  const ast = golden.parse(src);
  const e = ast.sections[0][2];
  const map = i => (ast.positionMap ? (ast.positionMap[i] ?? i) : i);
  assert.equal(map(e.pos), src.indexOf('<'));
  assert.equal(map(e.end - 1) + 1, src.indexOf('>') + 1);
  assert.equal(e.where, 'line 2, col 4');
});

test('a malformed width is an error at the operator', () => {
  for (const tok of ['<0>', '<00>', '<03>', '<-1>', '<+1>', '< 3>', '<3 >', '<1.5>', '<3 ?>', '< >', '<1/2>', '<0?>']) {
    assert.match(parseErr(`A ${tok} B`), new RegExp(`^Line 1, col 3: "${tok.replace(/[?+.]/g, '\\$&')}": the width of an elision is a whole number above 0`), tok);
  }
  assert.match(parseErr('A <9007199254740992> B'), /^Line 1, col 3: "<9007199254740992>": the width of an elision is at most 9007199254740991/);
  assert.match(parseErr('A <99999999999999999999?> B'), /is at most/);
  // Anything else in angle brackets does not parse.
  assert.ok(parseErr('A <x> B'));
  assert.ok(parseErr('A < B'));
  assert.ok(parseErr('A <> '));
  assert.ok(parseErr('<> B'));
});

test('with elision off the parse refuses it at the operator, and old messages stay', () => {
  const was = I.setElision(false);
  try {
    assert.match(parseErr('[0] <> [0]'), /^Line 1, col 5: "<>" \(phrase elision\) is in development and not turned on\./);
    assert.match(parseErr('[0], [1] <3?> [0]'), /^Line 1, col 10: "<3\?>" \(phrase elision\)/);
    // A program that does not parse gets the message of 14.0.
    for (const src of ['[0, 1', 'A * * B', '[0] ]', 'A = \n[0]']) {
      const m = parseErr(src);
      assert.ok(m && !m.includes('"<"'), m);
      assert.ok(m.startsWith(gNoCalls14.match(I.preprocessSource(src).source).message.split('\n')[0]), m);
    }
    assert.deepEqual(golden.crux_interp('[0, 1], [2]').sections[0].values.map(p => p.step), [0, 1, 2]);
  } finally {
    I.setElision(was);
  }
});

// A summary of an Ohm parse tree, as in test/call-grammar.test.js.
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
  return out;
}

// test/call-grammar.test.js compares g with g13 on the same programs.
test('old programs keep their trees under the message grammar', () => {
  let compared = 0;
  for (const [name, text] of programs()) {
    const { source } = I.preprocessSource(text);
    const before = treeOf(gNoCalls14, source);
    if (before === null) continue;
    assert.equal(treeOf(gNoCalls, source), before, name);
    compared++;
  }
  assert.ok(compared > 150, `compared ${compared}`);
  for (const src of ['A, B', 'A, B, C', 'A z B, C', '(A, B) z C', '[0], [1] * [0, 2]']) {
    assert.equal(treeOf(g, src), treeOf(g13, src), src);
  }
});
