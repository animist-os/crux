// Phrase elision (docs/plans/phrase-elision.md): A <> B, A <n> B, A <?> B and
// A <n?> B. The syntax is on by default. _cruxInternals.setElision(false)
// turns it off: the parse then refuses it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { g, g13, gNoCalls } from '../src/grammar.js';
import '../src/index.js';
import '../src/fold/trace.js';
import { foldSelect } from '../src/fold/model.js';
import '../src/fold/metrics.js';
import '../src/fold/tiers.js';

const golden = globalThis.golden;
const I = golden._cruxInternals;
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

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
  assert.equal(grouped('A <> B rev'), '(<> A (rev B))');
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
  // A name is the named form (14.1). Any other text in angle brackets is an error.
  assert.equal(parseErr('A <x> B'), null);
  assert.ok(parseErr('A < B'));
  assert.ok(parseErr('A <> '));
  assert.ok(parseErr('<> B'));
});

test('elision is on by default; turned off, the parse refuses it at the operator', () => {
  const was = I.setElision(false);
  assert.equal(was, true);
  try {
    assert.match(parseErr('[0] <> [0]'), /^Line 1, col 5: "<>" \(phrase elision\) is turned off\./);
    assert.match(parseErr('[0], [1] <3?> [0]'), /^Line 1, col 10: "<3\?>" \(phrase elision\)/);
    assert.deepEqual(golden.crux_interp('[0, 1], [2]').sections[0].values.map(p => p.step), [0, 1, 2]);
  } finally {
    I.setElision(was);
  }
  // Old messages of a program that does not parse.
  assert.match(parseErr('[0] ]'), /Expected end of input$/);
  assert.match(parseErr('[0, 1'), /Expected "\]"$/);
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
    // 13.0 reads a rhythm word (16.1) as a name.
    if (/\brhythmWord\b/.test(treeOf(g, source) ?? '')) continue;
    const before = treeOf(g13, source);
    // The pin of a curly changed in 14.0.
    if (before === null || before.includes('seedSuffix')) continue;
    assert.equal(treeOf(gNoCalls, source), before, name);
    compared++;
  }
  // Since 16.0 most examples hold rhythm mots, which 13.0 does not parse.
  assert.ok(compared > 25, `compared ${compared}`);
  for (const src of ['A, B', 'A, B, C', 'A z B, C', '(A, B) z C', '[0], [1] * [0, 2]']) {
    assert.equal(treeOf(g, src), treeOf(g13, src), src);
  }
});

// ---- PR 2: evaluation ----

const values = (src, seed) => {
  const old = golden.CRUX_SEED;
  if (seed !== undefined) golden.CRUX_SEED = seed;
  try {
    return golden.crux_interp(src).sections.map(s => s.values);
  } finally { golden.CRUX_SEED = old; }
};
const text = (src, seed) => values(src, seed).map(v => v.map(p => p.toString()).join(', '));
const runErr = (src, seed) => { try { values(src, seed); } catch (e) { return e.message; } return null; };
const duration = v => v.reduce((t, p) => t + Math.abs(p.timeScale), 0);

test('a shared pip is played once', () => {
  assert.deepEqual(text('A = [0...5]\nA <> A rev'), ['0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0']);
  assert.deepEqual(text('A = [0...5]\nA, A rev'), ['0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0']);
  assert.deepEqual(text('[0, 0, 1] <> [1, 2, 2]'), ['0, 0, 1, 2, 2']);
  assert.deepEqual(text('[0, 1] <1> [1, 2]'), ['0, 1, 2']);
  // The count is left + right - n, the time is left plus the unshared right.
  const [v] = values('[0 | 2, 1 | 3] <> [1 | 3, 2 | 1/2]');
  assert.equal(v.length, 3);
  assert.equal(duration(v), 5.5);
});

test('an exact width: n pips, in order', () => {
  assert.deepEqual(text('[0, 1, 2, 3] <3> [1, 2, 3, 4]'), ['0, 1, 2, 3, 4']);
  assert.deepEqual(text('[0, 1, 2] <2> [1, 2, 3, 4]'), ['0, 1, 2, 3, 4']);
  assert.match(runErr('[0, 1, 2] <2> [2, 1, 3]'), /^Line 1, col 11: <2> needs two shared pips\. left\[1\] is 1 and right\[0\] is 2\./);
  assert.match(runErr('[0, 1, 2] <2> [1, 3]'), /left\[2\] is 2 and right\[1\] is 3\./);
});

test('a complete overlap can take all of either side', () => {
  assert.deepEqual(text('[0, 1] <2> [0, 1, 2]'), ['0, 1, 2']);
  assert.deepEqual(text('[5, 0, 1] <2> [0, 1]'), ['5, 0, 1']);
  assert.deepEqual(text('[0, 1] <2> [0, 1]'), ['0, 1']);
  assert.deepEqual(text('[0] <> [0] <> [0]'), ['0']);
});

test('[0] <> [0] <> [0]: one pip from three uses, two joins', () => {
  const [e] = golden.parse('[0] <> [0] <> [0]').sections[0];
  const outer = e.eval(new Map());
  const inner = e.x.eval(new Map());
  assert.equal(outer.values.length, 1);
  for (const r of [outer.elision, inner.elision]) {
    assert.equal(r.joined, true);
    assert.equal(r.shared, 1);
    assert.equal(r.mismatch, null);
  }
  assert.deepEqual([inner.elision.leftCount, inner.elision.rightCount, outer.elision.leftCount, outer.elision.rightCount], [1, 1, 1, 1]);
});

test('optional: a miss plays both phrases, and one width is tried', () => {
  assert.deepEqual(text('[0, 1, 2] <2?> [2, 3]'), ['0, 1, 2, 2, 3']);
  assert.deepEqual(text('[0, 1, 2] <3?> [1, 2, 3]'), ['0, 1, 2, 1, 2, 3']);
  assert.deepEqual(text('[0, 1] <?> [1, 2]'), ['0, 1, 2']);
  assert.deepEqual(text('[0, 1] <?> [3, 2]'), ['0, 1, 3, 2']);
  assert.deepEqual(text('[0, 1] <1?> [3, 2]'), ['0, 1, 3, 2']);
  const [e] = golden.parse('[0, 1, 2] <2?> [2, 3]').sections[0];
  const out = e.eval(new Map());
  assert.equal(out.elision.joined, false);
  assert.equal(out.elision.shared, 0);
  assert.deepEqual(out.elision.mismatch, { kind: 'pitch', pair: 0, left: 1, right: 0 });
  assert.deepEqual([out.elision.width, out.elision.optional, out.elision.token, out.elision.pos], [2, true, '<2?>', 10]);
  // Only an overlap mismatch falls back: other errors still stop the run.
  assert.match(runErr('[0] <?> Q'), /undeclared identifier: Q/);
  assert.match(runErr('[0] <?> ([0] <> [1])'), /<> needs one shared pip/);
});

test('the message of a strict miss', () => {
  assert.equal(runErr('A = [0...4]\nB = [5...0]\nA <> B'),
    'Line 3, col 3: <> needs one shared pip. A[4] ends on 4 and B[0] starts on 5.\nUse <?> to keep both phrases when the boundary differs.');
  assert.match(runErr('[0, 1] <3> [1, 2]'), /^Line 1, col 8: <3> needs three shared pips\. left has two pips and right has two pips\.\nUse <3\?> to keep/);
  assert.match(runErr('[0 | 2] <> [0]'), /left\[0\] and right\[0\] are both 0, but their lengths differ: 2 and 1\.\nUse <\?>/);
  assert.match(runErr('[0] <1> [0 | 1/3]'), /lengths differ: 1 and 1\/3\.\nUse <1\?>/);
  // A message never suggests drawing again.
  assert.doesNotMatch(runErr('A = [0...4]\nB = [5...0]\nA <> B'), /seed|again|retry/i);
});

test('short and empty sides', () => {
  assert.match(runErr('[] <> []'), /<> needs one shared pip\. left has zero pips and right has zero pips\./);
  assert.match(runErr('[0] <> []'), /left has one pip and right has zero pips/);
  assert.match(runErr('[0, 1] <12> [1]'), /<12> needs 12 shared pips\. left has two pips and right has one pip\./);
  assert.deepEqual(text('[] <?> []'), ['']);
  assert.deepEqual(text('[0] <?> []'), ['0']);
  assert.deepEqual(text('[] <?> [0]'), ['0']);
  // A huge width is read against the counts first.
  assert.deepEqual(text(`[0] <${Number.MAX_SAFE_INTEGER}?> [0]`), ['0, 0']);
  // The decision of a join of two empty phrases is recorded.
  const [e] = golden.parse('[] <?> []').sections[0];
  const r = e.eval(new Map()).elision;
  assert.deepEqual([r.joined, r.shared, r.leftCount, r.rightCount, r.mismatch.kind], [false, 0, 0, 0, 'short']);
});

test('rests compare by time; a rest and a note differ', () => {
  assert.deepEqual(text('([0] . <x, r | 2>) <> ([3] . <r | 2, x>)'), ['0, r | 2, 3']);
  // The step of a rest is not heard.
  assert.deepEqual(text('(([0] . <x, r>) * [5]) <> ([3] . <r, x>)'), ['5, r, 3']);
  assert.match(runErr('([0] . <x, r>) <> <r | 2>'), /lengths differ: 1 and 2/);
  assert.match(runErr('([0] . <x, r>) <> [0]'), /left\[1\] ends on r and right\[0\] starts on 0\./);
  assert.match(runErr('[0] <> <r>'), /ends on 0 and right\[0\] starts on r\./);
});

test('diads compare every step, in order', () => {
  assert.deepEqual(text('[1, 0 & 4 & 7] <> [0 & 4 & 7, 2]'), ['1, 0 & 4 & 7, 2']);
  assert.match(runErr('[0 & 4] <> [0 & 5]'), /ends on 0 & 4 and right\[0\] starts on 0 & 5\./);
  assert.match(runErr('[0 & 4 & 7] <> [0 & 7 & 4]'), /starts on 0 & 7 & 4/);
  assert.match(runErr('[0 & 4] <> [0]'), /ends on 0 & 4 and right\[0\] starts on 0\./);
  assert.match(runErr('[4 & 0] <> [0 & 4]'), /needs one shared pip/);
});

test('key contexts compare by sound, not by the k that made them', () => {
  const v = values('X := [0, 1, 2] k [I]\nX p [0, 1] <> X p [1, 2]')[0];
  assert.equal(v.length, 3);
  assert.deepEqual(text('A := [0...3] k [I]\nA <> A rev'), ['0, 1, 2, 3, 2, 1, 0']);
  assert.deepEqual(text('([0, 1] <> [1, 2]) k [I]'), ['0, 1, 2']);
  // Two evaluations of k [I] give the same key; the left pip is kept.
  const [w] = values('A = [0...3] k [I]\nA <> A rev');
  assert.deepEqual(w.map(p => p.step), [0, 1, 2, 3, 2, 1, 0]);
  assert.ok(w.every(p => p.key && p.key.area.name === 'I'));
  assert.deepEqual(text('([0, 1] k [ii~]) <> ([1, 2] k [ii~])'), ['0, 1, 2']);
  assert.deepEqual(text('([0, 1] k [4]) <> ([1, 2] k [4])'), ['0, 1, 2']);
  // A different area, flavor or frame shift differs.
  assert.match(runErr('([0, 1] k [I]) <> ([1, 2] k [V])'), /left\[1\] and right\[0\] are both 1, but under different keys\./);
  assert.match(runErr('([0, 1] k [ii]) <> ([1, 2] k [ii+])'), /different keys/);
  assert.match(runErr('([0, 1] k [I]) <> ([1, 2] k [bI])'), /different keys/);
  assert.match(runErr('([0, 1] k [I]) <> (([0, 1] k [I]) * [1])'), /different keys/);
  assert.match(runErr('[0, 1] <> ([1, 2] k [I])'), /different keys/);
  assert.deepEqual(text('([0, 1] k [I]) <?> ([1, 2] k [V])'), ['0, 1, 1, 2']);
});

test('keys compare by sound: the same pitches under every home scale', () => {
  const joins = src => { try { golden.crux_interp(src); return true; } catch (e) { if (/different keys/.test(e.message)) return false; throw e; } };
  // A numeral: its degree after transposition, alter, mode and ~.
  assert.ok(joins('([0] k [V]) <> (([-4] k [I]) * [4])'));       // I moved up 4 is V
  assert.ok(joins('([0] k [I]) <> (([-7] k [I]) * [7])'));       // an octave up
  assert.ok(joins('([0] k [ii]) <> (([-1] k [i]) * [1])'));      // case only names the mode
  assert.ok(!joins('([0] k [ii]) <> ([0] k [ii~])'));
  assert.ok(!joins('([0] k [ii-]) <> ([0] k [ii])'));
  assert.ok(!joins('([0] k [V]) <> ([0] k [bV])'));
  // A degree (mot form): its degree after transposition, mod 7.
  assert.ok(joins('([0] k [0]) <> ([0] k [7])'));
  assert.ok(joins('([0] k [3]) <> (([-1] k [2]) * [1])'));
  assert.ok(!joins('([0] k [3]) <> ([0] k [2])'));
  // A degree and a numeral depend on the home scale: k [0] is k [I] only
  // under Major, so they differ.
  assert.ok(!joins('([0] k [I]) <> ([0] k [0])'));
  // c: its anchor exactly.
  assert.ok(joins('([0] k c) <> ([0] k c)'));
  assert.ok(!joins('([0] k c) <> (([-7] k c) * [7])'));
  // Keyed and unkeyed differ; rests ignore keys.
  assert.ok(!joins('[0] <> ([0] k [0])'));
  assert.ok(joins('(<r> k [V]) <> (<r> k [I])'));
});

test('fractional times agree within the tolerance; the left value is kept', () => {
  assert.deepEqual(text('[0 | 1/3] <> [0 | 1/3, 1]'), ['0 | /3, 1']);
  const [v] = values('[0 | 1/3] <> [0 | 0.3333333333]');
  assert.equal(v.length, 1);
  assert.equal(v[0].timeScale, 1 / 3);
  assert.match(runErr('[0 | 1/3] <> [0 | 0.33]'), /lengths differ: 1\/3 and 0\.33/);
  const [w] = values('[0, 1 | 1/2] <> [1 | 2/4, 0 | 1/2]');
  assert.equal(duration(w), 2);
});

test('a group or an x marker at the join is an error in both modes', () => {
  const lit = vals => ({ eval: () => new I.Mot(vals) });
  const x = new I.Pip(0, 1, 'x');
  const group = new I.NestedMot([new I.Pip(0), new I.Pip(1)]);
  for (const optional of [false, true]) {
    const tok = optional ? '<?>' : '<>';
    assert.throws(() => new I.Elision(lit([new I.Pip(0), x]), lit([new I.Pip(0)]), 1, optional, tok, 0, 2, 'line 1, col 1').eval(new Map()),
      new RegExp(`Line 1, col 1: "${tok.replace('?', '\\?')}" cannot compare left\\[1\\]: it is an x marker\\.`));
    assert.throws(() => new I.Elision(lit([new I.Pip(0)]), lit([group]), 1, optional, tok, 0, 2, 'line 1, col 1').eval(new Map()),
      /cannot compare right\[0\]: it is not a single pip\./);
  }
  // Away from the join they are not read.
  const out = new I.Elision(lit([x, new I.Pip(0)]), lit([new I.Pip(0), group]), 1, false, '<>', 0, 2, '').eval(new Map());
  assert.equal(out.values.length, 3);
});

test('a frame mark on either side is refused, through a helper too', () => {
  const refused = /"<>" cannot work on the frame: voices could lose different amounts of time\. Join each voice with _ before it is placed\./;
  assert.match(runErr('%.duration = 4\n[0, 1]\n!\n[2]\n% <> [0]'), refused);
  assert.match(runErr('%.duration = 4\n[0, 1]\n[0] <> %'), refused);
  assert.match(runErr('hh = _ * [0]\n%.duration = 4\n[0, 1]\n% hh <> [0]'), refused);
  assert.match(runErr('jj = _ <> [0]\n%.duration = 4\n[0, 1]\n% jj'), refused);
  assert.match(runErr('%.duration = 4\n[0, 1]\n(% * [0]) <?> [0]'), /"<\?>" cannot work on the frame/);
  // A join inside a frame op that does not read % is an ordinary mot.
  assert.deepEqual(text('%.duration = 4\n[0, 1]\n% * ([0] <> [0, 1])'), ['0, 1, r | 2, 1, 2, r | 2']);
  // Each voice joined with _ before placement.
  assert.deepEqual(text('[0, 1]\n!\n[2, 1]\n_ <?> [1, 0]'), ['0, 1, 0', '2, 1, 0']);
});

test('a user operator: join = _ <> $', () => {
  assert.deepEqual(text('join = _ <> $\n[0, 1] join [1, 2]'), ['0, 1, 2']);
  assert.deepEqual(text('join = _ <> $\nA = [0...5]\nA join (A rev)'), ['0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0']);
  assert.equal(runErr('join = _ <> $\n[0, 1] join [2]'),
    'Line 1, col 10: <> needs one shared pip. _[1] ends on 1 and $[0] starts on 2.\nUse <?> to keep both phrases when the boundary differs.\nIn the body of "join" (defined at line 1, col 1), called at line 2, col 8.');
});

test('the inputs are unchanged after a join', () => {
  assert.deepEqual(text('A := [0, 0, 1]\nB := [1, 2, 2]\nA <> B\n!\nA\n!\nB'), ['0, 0, 1, 2, 2', '0, 0, 1', '1, 2, 2']);
  const env = golden.crux_env('A := [0, 0, 1]\nB := [1, 2, 2]');
  const a = env.get('A'), b = env.get('B');
  const before = [a.values.slice(), b.values.slice(), JSON.stringify(a.values), JSON.stringify(b.values)];
  const out = golden.crux_interp('A <> B', env).sections[0].values;
  assert.equal(out.length, 5);
  assert.deepEqual([a.values, b.values, JSON.stringify(a.values), JSON.stringify(b.values)], before);
  assert.equal(out[2], a.values[2]);
});

// ---- Acceptance scores ----

const BACH = `hold = _ @ [@-1 * $]
R = [0, 1, 4, 3]
T = R ...
F = (T rev) ~ -1
Leap = F p [0, 1]
Tail = F p [2...5] * 1
H = [|2 : 3, |3]
Flick = [|/2 : 2]
Body = (T, Leap * [2, 1]) . ((H, Flick, H)).acts
Subject = Body, Tail
ThreeFourths = Tail * [0, -2, -4] hold |2
`;

test('Bach, BWV 846: the subject and the sequence share the tail', () => {
  const [joined] = values(BACH + 'Subject <4> ThreeFourths');
  const [control] = values(BACH + 'Body, ThreeFourths');
  assert.equal(joined.length, 22);
  assert.equal(duration(joined), 32);
  assert.deepEqual(joined.map(p => p.toString()), control.map(p => p.toString()));
  const [subject] = values(BACH + 'Subject');
  const [three] = values(BACH + 'ThreeFourths');
  // Output pips 10 to 13 are the last four of the subject and the first four of the sequence.
  assert.equal(subject.length, 14);
  for (let i = 0; i < 4; i++) {
    assert.equal(joined[10 + i].toString(), subject[10 + i].toString());
    assert.equal(joined[10 + i].toString(), three[i].toString());
  }
});

// The source of the join and of its comma control have the same length, so
// that every choice keeps its place in the text.
const PEAK = 'A = [0...{5,4}]\nB = [5...0]\n';
const LATER = '\n!\n[{0...999}, {0...999}]';
const seedsFor = (src, want) => {
  const found = {};
  for (let i = 0; i < 400 && want.some(k => !(k in found)); i++) {
    const seed = `el${i}`;
    const last = values(src, seed)[0];
    found[last.length === 12 ? 'five' : 'four'] ??= seed;
  }
  return found;
};

test('one sound, two analyses: <?> against a comma control', () => {
  const seeds = seedsFor(PEAK + 'A  ,  B' + LATER, ['five', 'four']);
  assert.ok(seeds.five && seeds.four, JSON.stringify(seeds));
  for (const [outcome, seed] of Object.entries(seeds)) {
    const [joined, laterJ] = text(PEAK + 'A <?> B' + LATER, seed);
    const [control, laterC] = text(PEAK + 'A  ,  B' + LATER, seed);
    // The later draw is the same: the join drew nothing more.
    assert.equal(laterJ, laterC, outcome);
    if (outcome === 'five') {
      assert.equal(control, '0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0');
      assert.equal(joined, '0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0');
    } else {
      assert.equal(control, '0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0');
      assert.equal(joined, control);
    }
    // Strict: the draw of 4 fails at the join, and nothing is drawn again.
    const strict = PEAK + 'A <>  B' + LATER;
    if (outcome === 'five') {
      assert.deepEqual(text(strict, seed), [joined, laterC]);
    } else {
      assert.equal(runErr(strict, seed), 'Line 3, col 3: <> needs one shared pip. A[4] ends on 4 and B[0] starts on 5.\nUse <?> to keep both phrases when the boundary differs.');
    }
  }
});

test('a locked choice shared by both phrases always joins', () => {
  for (let i = 0; i < 24; i++) {
    const seed = `lk${i}`;
    const [v] = values('Peak = {4,5}\nA = [0...Peak]\nB = [Peak...0]\nA <> B', seed);
    const peak = Math.max(...v.map(p => p.step));
    assert.equal(v.length, 2 * peak + 1, seed);
    const [w] = values('A = [0...{5,4}]\nA <> A rev', seed);
    assert.equal(w.length, 2 * Math.max(...w.map(p => p.step)) + 1, seed);
  }
});

// ---- PR 3: source tools ----

test('height and leaf depths: an elision counts as a comma', () => {
  for (const [join, comma] of [['[0] * [1] <> [2] * [3] * [4]', '[0] * [1], [2] * [3] * [4]'], ['A = [0] * [1]\nA <?> A', 'A = [0] * [1]\nA, A']]) {
    assert.equal(golden.computeHeightFromLeaves(join), golden.computeHeightFromLeaves(comma), join);
    const depths = src => golden.computeMotDepthsFromRoot(src).map(x => [x.depth, x.mot.values.length]);
    assert.deepEqual(depths(join), depths(comma), join);
  }
  assert.equal(golden.computeHeightFromLeaves('[0] * [1] <> [2]', { excludeConcat: false }), golden.computeHeightFromLeaves('[0] * [1], [2]', { excludeConcat: false }));
});

test('pip positions are found on both sides', () => {
  const src = '[0, 1] <> [1, 2]';
  assert.deepEqual(golden.findAllPipsWithPositions(src).map(x => [x.position, x.motPath]),
    [[1, 'sections[0][0].x.values[0]'], [4, 'sections[0][0].x.values[1]'], [11, 'sections[0][0].y.values[0]'], [14, 'sections[0][0].y.values[1]']]);
  assert.equal(golden.findPipAtPosition(src, 11).motPath, 'sections[0][0].y.values[0]');
});

test('repeat rewrites and time scales read both sides', () => {
  assert.equal(golden.CruxDesugarRepeats('[0] : 2 <> [0] : 3'), '[0] * [0, 0] <> [0] * [0, 0, 0]');
  assert.equal(golden.CruxDesugarRepeats('[1], [0] : 2 <?> [0] : 3'), '[1], [0] * [0, 0] <?> [0] * [0, 0, 0]');
  assert.deepEqual(golden.findAllTimescaleIndices('[0 | 2] <> [0 | 2, 1 | 3]'), [5, 16, 23]);
  assert.deepEqual(golden.findAllTimescaleIndices('[1 | 4], [0 | 2] <3?> [0 | 2]'), [5, 14, 27]);
});

test('names on either side are uses', () => {
  assert.deepEqual(text('A = [0]\nA = A <> [0, 1]\nA'), ['0, 1']);
  assert.deepEqual(text('A = [1, 2]\nB = [0, 1] <> A\nB'), ['0, 1, 2']);
  assert.match(parseErr('join = _ <> $\n[0] join'), /takes a right operand/);
});

test('cost: one operator, and an explicit width as a number', async () => {
  const { programBits, integerBits } = await import('../src/refactor/cost.js');
  const bits = src => programBits(src).bits;
  const comma = bits('A = [0]\nA, A');
  assert.equal(comma, 8);
  assert.equal(bits('A = [0]\nA <> A'), comma - 1 + 4);
  assert.equal(bits('A = [0]\nA <?> A'), comma - 1 + 4);
  assert.equal(bits('A = [0]\nA <3> A'), comma - 1 + 4 + integerBits(3));
  assert.equal(bits('A = [0]\nA <3?> A'), comma - 1 + 4 + integerBits(3));
  assert.equal(bits('A = [0]\nA <1> A'), comma - 1 + 4 + integerBits(1));
  assert.deepEqual(programBits('A = [0]\nA <12> A').breakdown.operators, 4);
});

// ---- PR 4: trace ----

const traced = (src, seed) => {
  const old = golden.CRUX_SEED;
  if (seed !== undefined) golden.CRUX_SEED = seed;
  try { return golden.crux_trace(src).sections.map(s => s.values); } finally { golden.CRUX_SEED = old; }
};
// A frame as a short text: lit@pos, ref name[index], or op copy[index], with
// S on a shared pip.
const frameText = f => (f.kind === 'lit' ? `lit@${f.pos}` : f.kind === 'ref' ? `${f.name}[${f.index}]` : `${f.op}${f.copy}[${f.index}]${f.shared ? 'S' : ''}`);
const pathsOf = p => golden.crux_trace_paths(p).map(path => path.map(frameText).join(' > '));

test('trace: a shared pip has the left path as next and the right path as a branch', () => {
  const v = traced('A = [0...3]\nB = [3...0]\nA <> B')[0];
  assert.deepEqual(v.map(p => p.step), [0, 1, 2, 3, 2, 1, 0]);
  assert.deepEqual(pathsOf(v[3]), ['lit@9 > A[3] > <>0[3]S', 'lit@17 > B[0] > <>1[0]S']);
  assert.deepEqual(golden.crux_trace_frames(v[3]).map(frameText), ['lit@9', 'A[3]', '<>0[3]S']);
  assert.deepEqual(pathsOf(v[2]), ['lit@5 > A[2] > <>0[2]']);
  assert.deepEqual(pathsOf(v[4]), ['lit@17 > B[1] > <>1[1]']);
  const f = v[3].origin;
  assert.deepEqual(f.branches.map(b => [b.copy, b.index]), [[1, 0]]);
  assert.deepEqual([f.elision.token, f.elision.width, f.elision.joined, f.elision.shared, f.elision.leftCount, f.elision.rightCount, f.elision.pos, f.elision.end],
    ['<>', 1, true, 1, 4, 4, 26, 28]);
  // One decision for the whole application.
  assert.ok(v.every(p => p.origin.elision === f.elision));
});

test('trace: repeated values keep their own indices', () => {
  const v = traced('[0, 0, 1] <> [1, 2, 2]')[0];
  assert.deepEqual(v.map(p => pathsOf(p)), [
    ['lit@1 > <>0[0]'], ['lit@4 > <>0[1]'], ['lit@7 > <>0[2]S', 'lit@14 > <>1[0]S'], ['lit@17 > <>1[1]'], ['lit@20 > <>1[2]'],
  ]);
});

test('trace: nested joins keep the earlier branches', () => {
  const [v] = traced('[0] <> [0] <> [0]');
  assert.equal(v.length, 1);
  assert.deepEqual(pathsOf(v[0]).sort(), ['lit@1 > <>0[0]S > <>0[0]S', 'lit@15 > <>1[0]S', 'lit@8 > <>1[0]S > <>0[0]S'].sort());
  // The outer join's frame is above the inner one's; each has its own decision.
  const outer = v[0].origin, inner = outer.next;
  assert.ok(outer.shared && inner.shared && outer.elision !== inner.elision);
  // Two uses of one definition are two paths each.
  const [w] = traced('A := [0] <> [0]\nA <> A');
  assert.equal(golden.crux_trace_paths(w[0]).length, 4);
  assert.deepEqual(new Set(golden.crux_trace_paths(w[0]).map(p => p.find(f => f.kind === 'ref').use)).size, 2);
  // A join on the right: the branch has the inner branches below it.
  const [u] = traced('[1, 0] <> ([0] <> [0, 2])');
  assert.deepEqual(u.map(p => golden.crux_trace_paths(p).length), [1, 3, 1]);
});

test('trace: a fallback is a comma, with one owner per pip', () => {
  const v = traced('[0, 1] <?> [3, 2]')[0];
  assert.deepEqual(v.map(p => pathsOf(p)), [['lit@1 > <?>0[0]'], ['lit@4 > <?>0[1]'], ['lit@12 > <?>1[0]'], ['lit@15 > <?>1[1]']]);
  const d = v[0].origin.elision;
  assert.deepEqual([d.joined, d.shared, d.mismatch], [false, 0, { kind: 'pitch', pair: 0, left: 1, right: 0 }]);
  assert.ok(v.every(p => !p.origin.branches));
  // Empty sides.
  assert.deepEqual(traced('[] <?> []'), [[]]);
  assert.deepEqual(traced('[0] <?> []')[0].map(pathsOf), [['lit@1 > <?>0[0]']]);
  assert.deepEqual(traced('[] <?> [0]')[0].map(pathsOf), [['lit@8 > <?>1[0]']]);
});

test('trace: the source pips are not changed', () => {
  const [joined, x] = traced('X := [0, 1]\nY := [1, 2]\nX <> Y\n!\nX');
  assert.equal(joined.length, 3);
  assert.ok(golden.crux_trace_frames(x[1]).every(f => !f.branches && !f.shared));
  assert.equal(golden.crux_trace_paths(x[1]).length, 1);
});

test('trace: the same pips as the run, and the same later draws as a comma control', () => {
  const join = PEAK + 'A <?> B' + LATER;
  const comma = PEAK + 'A  ,  B' + LATER;
  const seeds = seedsFor(comma, ['five', 'four']);
  for (const [outcome, seed] of Object.entries(seeds)) {
    const t = traced(join, seed), c = traced(comma, seed);
    assert.deepEqual(t.map(v => v.map(p => p.toString())), text(join, seed).map(s => (s ? s.split(', ') : [])), outcome);
    assert.deepEqual(t[1].map(p => p.step), c[1].map(p => p.step), outcome);
    // The peak: two owners when the phrases share it, one (B) when they do not.
    const peak = t[0][5];
    assert.equal(peak.step, 5);
    const owners = golden.crux_trace_paths(peak).map(p => p.find(f => f.kind === 'ref').name);
    assert.deepEqual(owners, outcome === 'five' ? ['A', 'B'] : ['B'], outcome);
  }
});

test('trace: the Bach tail belongs to both phrases', () => {
  const [v] = traced(BACH + 'Subject <4> ThreeFourths');
  assert.equal(v.length, 22);
  v.forEach((p, k) => {
    const owners = golden.crux_trace_paths(p).map(path => path.filter(f => f.kind === 'ref').pop().name);
    assert.deepEqual(owners, k >= 10 && k <= 13 ? ['Subject', 'ThreeFourths'] : [k < 10 ? 'Subject' : 'ThreeFourths'], `pip ${k}`);
  });
});

test('trace paths: a cut at the limit is marked', () => {
  const [v] = traced('[0] <> [0] <> [0] <> [0]');
  assert.equal(golden.crux_trace_paths(v[0]).length, 4);
  assert.equal(golden.crux_trace_paths(v[0]).truncated, undefined);
  const cut = golden.crux_trace_paths(v[0], { limit: 2 });
  assert.equal(cut.length, 2);
  assert.equal(cut.truncated, true);
});

// ---- PR 5: Fold ----

const fold = (src, seed) => {
  const old = golden.CRUX_SEED;
  if (seed !== undefined) golden.CRUX_SEED = seed;
  try { return golden.crux_fold(src); } finally { golden.CRUX_SEED = old; }
};
const useNames = sel => sel.uses.map(u => u.name);

test('fold: a shared note is one attack with two memberships', () => {
  const m = fold('A = [0...3]\nB = [3...0]\nA <> B');
  assert.equal(m.counts.notes, 7);
  assert.deepEqual(m.memberships.counts, { attacks: 1, memberships: 2 });
  assert.deepEqual(m.memberships.uses.map(u => [u.name, u.notes]), [['A', [0, 1, 2, 3]], ['B', [3, 4, 5, 6]]]);
  const [J] = m.memberships.joins;
  assert.deepEqual([J.token, J.joined, J.shared, J.pos, J.notes], ['<>', true, 1, 26, [3]]);
  // The shared note has its left phrase as owner, and both uses beside it.
  assert.equal(m.notes[3].owner, 'A');
  assert.deepEqual(m.notes[3].uses.map(u => [u.owner, u.joins.map(j => j.side)]), [['A', [0]], ['B', [1]]]);
  assert.ok(m.notes.every((n, k) => k === 3 ? n.uses : !n.uses));
  // The instance tree keeps one owner per note.
  assert.deepEqual(m.instances[0].children.map(c => [c.name, c.first, c.last]), [['A', 0, 3], ['B', 4, 6]]);
});

test('fold: selection from either phrase or the shared note shows both uses', () => {
  const m = fold('A = [0...3]\nB = [3...0]\nA <> B');
  const shared = [{ note: 3, uses: [{ use: 1, name: 'A' }, { use: 2, name: 'B' }] }];
  assert.deepEqual(foldSelect(m, { note: 3 }), { uses: [{ use: 1, name: 'A' }, { use: 2, name: 'B' }], notes: [0, 1, 2, 3, 4, 5, 6], shared });
  assert.deepEqual(foldSelect(m, { note: 1 }), { uses: [{ use: 1, name: 'A' }], notes: [0, 1, 2, 3], shared });
  assert.deepEqual(foldSelect(m, { note: 5 }), { uses: [{ use: 2, name: 'B' }], notes: [3, 4, 5, 6], shared });
  assert.deepEqual(foldSelect(m, { use: 2 }).notes, [3, 4, 5, 6]);
  assert.equal(golden.crux_fold_select, foldSelect);
});

test('fold: metrics and tiers count a shared note once', () => {
  const join = 'A = [0...3]\nB = [3...0]\nA <> B';
  const comma = 'A = [0...3]\nB = [2...0]\nA, B';
  assert.deepEqual(golden.crux_program_metrics(join), golden.crux_program_metrics(comma));
  assert.equal(golden.crux_program_metrics(join).notes, 7);
  const ta = golden.crux_program_tiers(join, { core: 'A' }), tb = golden.crux_program_tiers(join, { core: 'B' });
  assert.deepEqual([ta.notes, ta.via, tb.notes, tb.via], [7, 4, 7, 3]);
  // The fold's counts are those of seven notes.
  const m = fold(join), c = fold(comma);
  assert.equal(m.counts.notes, c.counts.notes);
});

test('fold: [0] <> [0] <> [0] is one note in three phrases', () => {
  const m = fold('[0] <> [0] <> [0]');
  assert.equal(m.counts.notes, 1);
  assert.equal(m.notes[0].uses.length, 3);
  assert.deepEqual(m.memberships.counts, { attacks: 1, memberships: 3 });
  assert.equal(m.memberships.joins.length, 2);
  assert.ok(m.memberships.joins.every(j => j.joined && j.notes.length === 1));
});

test('fold: Bach, the tail notes belong to the subject and the sequence', () => {
  const m = fold(BACH + 'Subject <4> ThreeFourths');
  assert.equal(m.counts.notes, 22);
  assert.deepEqual(m.memberships.counts, { attacks: 4, memberships: 8 });
  for (let k = 0; k < 22; k++) {
    const sel = foldSelect(m, { note: k });
    const outer = m.notes[k].uses ? m.notes[k].uses.map(u => u.refs[0].name) : null;
    if (k >= 10 && k <= 13) {
      assert.deepEqual(outer, ['Subject', 'ThreeFourths'], `note ${k}`);
      assert.equal(sel.uses.length, 2, `note ${k}`);
      assert.ok(sel.shared.some(x => x.note === k), `note ${k}`);
    } else assert.equal(outer, null, `note ${k}`);
  }
  const subject = m.memberships.uses.find(u => u.name === 'Subject');
  const three = m.memberships.uses.find(u => u.name === 'ThreeFourths');
  assert.deepEqual(subject.notes, [...Array(14).keys()]);
  assert.deepEqual(three.notes, [...Array(12).keys()].map(i => i + 10));
  // Selecting either phrase shows the four shared notes with both uses.
  for (const u of [subject, three]) {
    const sel = foldSelect(m, { use: u.use });
    assert.deepEqual(sel.shared.map(x => x.note), [10, 11, 12, 13], u.name);
    assert.ok(sel.shared.every(x => x.uses.length === 2), u.name);
  }
});

test('fold: one sound, two analyses', () => {
  const seeds = seedsFor(PEAK + 'A  ,  B' + LATER, ['five', 'four']);
  for (const [outcome, seed] of Object.entries(seeds)) {
    const m = fold(PEAK + 'A <?> B' + LATER, seed);
    const peak = m.notes.find(n => n.voice === 0 && n.step === 5);
    const sel = foldSelect(m, { note: peak.id });
    const [J] = m.memberships.joins;
    if (outcome === 'five') {
      assert.deepEqual(useNames(sel), ['A', 'B']);
      assert.deepEqual([J.joined, J.notes], [true, [peak.id]]);
      assert.deepEqual(m.memberships.counts, { attacks: 1, memberships: 2 });
    } else {
      // Two independent histories: the peak is B's alone.
      assert.deepEqual(useNames(sel), ['B']);
      assert.equal(peak.owner, 'B');
      assert.deepEqual([J.joined, J.notes, J.mismatch.kind], [false, [], 'pitch']);
      assert.deepEqual(m.memberships.counts, { attacks: 0, memberships: 0 });
      assert.ok(m.notes.every(n => !n.uses));
    }
    assert.equal(m.counts.notes, 11 + 2);
  }
});

// ---- Review fixes ----

test('review: a rest compares no key', () => {
  const v = golden.crux_interp('(<r> k [V]) <> <r>').sections[0].values;
  assert.deepEqual(v.map(p => [p.tag, p.timeScale]), [['r', 1]]);
  // Since 16.0 a rest comes from a rhythm and holds no key.
  assert.equal(v[0].key, undefined);
  // A note still compares its key.
  assert.match(runErr('([0] k [V]) <> [0]'), /under different keys/);
});

test('review: equal infinite times are the same', () => {
  // An infinite time is not an error elsewhere.
  assert.equal(golden.crux_interp('[0 | /0], [0]').sections[0].values.length, 2);
  const v = golden.crux_interp('[0 | /0] <> [0 | /0]').sections[0].values;
  assert.deepEqual(v.map(p => [p.step, p.timeScale]), [[0, Infinity]]);
  assert.match(runErr('[0 | /0] <> [0]'), /lengths differ: Infinity and 1/);
});

test('review: the dictionary builds a phrase from all its pips', () => {
  const dict = src => fold(src).dictionary.map(e => [e.id, e.count, e.pips]);
  assert.deepEqual(dict('A = [0...3]\nB = [3...0]\nA <> B\n!\nB'), [['A', 1, 4], ['B', 2, 4]]);
  assert.deepEqual(dict('A = [0...3]\nB = [3...0]\nA <> B\n!\nA'), [['A', 2, 4], ['B', 1, 4]]);
  assert.deepEqual(dict('A = [0, 1, 0]\nA <> A'), [['A', 2, 3]]);
  assert.deepEqual(dict('B = [0]\nA = [5, 0]\nA <> B'), [['B', 1, 1], ['A', 1, 2]]);
  // Notes keep one owner: no note is counted twice.
  const m = fold('A = [0, 1, 0]\nA <> A');
  assert.equal(m.counts.notes, 5);
  assert.deepEqual(m.notes.map(n => n.owner), ['A', 'A', 'A', 'A', 'A']);
  assert.deepEqual(m.notes.map(n => n.pos[3].t), [0, 1, 2, 3, 4]);
  assert.equal(golden.crux_program_metrics('A = [0, 1, 0]\nA <> A').notes, 5);
  // Bach: the Subject's tail is one more statement of Tail's R and T.
  const b = fold(BACH + 'Subject <4> ThreeFourths'), c = fold(BACH + 'Body, ThreeFourths');
  const counts = M => Object.fromEntries(M.dictionary.map(e => [e.id, [e.count, e.pips]]));
  assert.deepEqual(counts(b), { ...counts(c), 'R#3': [3, 2], T: [5, 2] });
  assert.equal(b.counts.notes, c.counts.notes);
});

test('review: a join that made no pips is recorded', () => {
  const t = golden.crux_trace('[] <?> []');
  assert.equal(t.elisions.length, 1);
  const m = fold('[] <?> []');
  assert.equal(m.counts.notes, 0);
  assert.deepEqual(m.memberships.joins.map(j => [j.token, j.joined, j.voice, j.notes, j.mismatch.kind]), [['<?>', false, null, [], 'short']]);
  // Every evaluation is one join, in the order of evaluation.
  const k = fold('A = [0]\n[1] <?> A, A <> A, [] <?> []');
  assert.deepEqual(k.memberships.joins.map(j => [j.token, j.joined, j.voice]), [['<?>', false, 0], ['<>', true, 0], ['<?>', false, null]]);
  assert.equal(golden.crux_trace('[0] <> [0] <> [0]').elisions.length, 2);
});

// ---- PR 7: named elision ----


test('named: <Tail> shares the whole value of Tail', () => {
  const [named] = values(BACH + 'Subject <Tail> ThreeFourths');
  const [numeric] = values(BACH + 'Subject <4> ThreeFourths');
  assert.equal(named.length, 22);
  assert.equal(duration(named), 32);
  assert.deepEqual(named.map(p => p.toString()), numeric.map(p => p.toString()));
  assert.deepEqual(text('T = [1, 2]\n[0, 1, 2] <T> [1, 2, 3]'), ['0, 1, 2, 3']);
  assert.deepEqual(text('T = [0]\n[0] <T> [0] <T> [0]'), ['0']);
  assert.deepEqual(text('T = [1]\nA = [0, 1]\nB = [1, 2]\nA <T> B'), ['0, 1, 2']);
  // A numeric binding is a one-pip mot. Digits are a count.
  assert.deepEqual(text('n = 3\n[0, 3] <n> [3, 4]'), ['0, 3, 4']);
  assert.deepEqual(text('[0, 3, 4] <2> [3, 4, 5]'), ['0, 3, 4, 5']);
  // A user operator body can name a phrase.
  assert.deepEqual(text('T = [1]\njoinT = _ <T> $\n[0, 1] joinT [1, 2]'), ['0, 1, 2']);
  // The tree: the witness is a Ref beside the two operands.
  const ast = golden.parse('T = [1]\nA <T> B').sections[0][1];
  const e = ast.expr || ast;
  assert.equal(shape(e), '(<T> A B)');
  assert.equal(e.witness.name, 'T');
  assert.equal(e.width, null);
});

test('named: both sides must be the phrase, and must agree', () => {
  // Both sides agree, but they are not T.
  assert.match(runErr('T = [1, 2]\n[0, 1, 5] <T> [1, 5, 3]'),
    /^Line 2, col 11: <T> needs the two pips of T at the end of left and the start of right\. left\[2\] is 5 and T\[1\] is 2\.$/);
  assert.match(runErr('T = [1, 2]\n[0, 1, 2] <T> [1, 3]'), /right\[1\] is 3 and T\[1\] is 2\.$/);
  assert.match(runErr('T = [1, 2]\n[2] <T> [1, 2]'), /T has two pips and left has one pip\.$/);
  assert.match(runErr('T = [1 | 2]\nA = [1]\nA <T> [1 | 2]'), /A\[0\] and T\[0\] are both 1, but their lengths differ: 1 and 2\./);
  assert.match(runErr('T = [0] k [V]\n[0] <T> [0]'), /left\[0\] and T\[0\] are both 0, but under different keys\./);
  // The four-note phrase with the wrong pitches fails, though the sides agree.
  const wrong = BACH.replace('Tail = F p [2...5] * 1', 'Tail = F p [2...5] * 1\nWrong = Tail * [1]');
  assert.match(runErr(wrong + 'Subject <Wrong> ThreeFourths'), /<Wrong> needs the four pips of Wrong at the end of Subject and the start of ThreeFourths\. Subject\[10\] is 5 and Wrong\[0\] is 6\./);
  // Rests ignore keys, as in the numeric forms.
  assert.deepEqual(text('T = <r>\n(<r> k [V]) <T> <r>'), ['r']);
});

test('named: what the brackets can hold', () => {
  assert.match(parseErr('T = [0]\n[0] <T?> [0]'), /^Line 2, col 5: "<T\?>": a named elision has no optional form yet\./);
  assert.match(parseErr('T = [0]\n[0] <T * 2> [0]'), /^Line 2, col 5: "<T \* 2>": an elision takes a count or a name in its brackets/);
  assert.match(parseErr('[0] <(T)> [0]'), /an elision takes a count or a name/);
  assert.match(parseErr('[0] <[0]> [0]'), /an elision takes a count or a name/);
  assert.match(parseErr('w = _ * [0, 7]\n[0] <w> [0]'), /^Line 2, col 5: "<w>": w is a user operator \(it has a free _\)\./);
  assert.match(parseErr('h = $ p [0]\n[0] <h> [0]'), /h is a user operator \(it has a free \$\)/);
  assert.match(runErr('E = []\n[0] <E> [0]'), /^Line 2, col 5: "<E>": E is empty\./);
  assert.match(runErr('[0] <Q> [0]'), /undeclared identifier: Q/);
  assert.match(runErr('%.duration = 2\n[0]\n!\n[0]\nP = %\n_ <P> [0]'), /user operator|frame/);
  // Old programs that use < and > keep their trees: -> and > still parse.
  assert.equal(grouped('A > [1]'), '(DisplaceOp A Mot)');
});

test('named: the witness follows lock rules and draws as a reference there would', () => {
  // The witness runs after both sides. A control names it in the same place.
  for (const seed of ['n1', 'n2', 'n3']) {
    assert.deepEqual(text('W ?= [{5, 5}]\nW <W> W' + LATER, seed)[1], text('W ?= [{5, 5}]\nW, W, W' + LATER, seed)[1]);
    assert.notDeepEqual(text('W ?= [{5, 5}]\nW, W' + LATER, seed)[1], text('W ?= [{5, 5}]\nW, W, W' + LATER, seed)[1]);
    // A locked name is the same value in all three places.
    const [j, later] = text('W = [{0...9}]\nW <W> W' + LATER, seed);
    const [c, laterC] = text('W = [{0...9}]\nW, W, W' + LATER, seed);
    assert.equal(c, [j, j, j].join(', '));
    assert.equal(later, laterC);
  }
});

test('named: cost is one operator and the name', async () => {
  const { programBits } = await import('../src/refactor/cost.js');
  const b = src => programBits(src);
  const named = b('T = [1]\nA = [0, 1]\nA <T> A'), numeric = b('T = [1]\nA = [0, 1]\nA <1> A');
  assert.equal(named.breakdown.operators, 4);
  assert.equal(named.breakdown.names, numeric.breakdown.names + Math.log2(named.names + 1));
});

test('named: the witness is evidence in the trace and the fold, not a membership', () => {
  const src = BACH + 'Subject <Tail> ThreeFourths';
  const t = golden.crux_trace(src);
  assert.equal(t.elisions.length, 1);
  const [d] = t.elisions;
  assert.deepEqual([d.token, d.width, d.shared, d.joined, d.witness.name, d.witness.count, d.witness.pos], ['<Tail>', 4, 4, true, 'Tail', 4, src.lastIndexOf('<Tail>') + 1]);
  assert.ok(Number.isInteger(d.witness.use));
  const v = t.sections[0].values;
  for (let k = 10; k < 14; k++) {
    assert.equal(golden.crux_trace_paths(v[k]).length, 2);
    assert.equal(golden.crux_trace_frames(v[k]).at(-1).elision.witness, d.witness);
  }
  const m = fold(src);
  assert.equal(m.counts.notes, 22);
  assert.deepEqual(m.memberships.counts, { attacks: 4, memberships: 8 });
  assert.deepEqual(m.memberships.joins.map(j => [j.token, j.notes, j.witness.name]), [['<Tail>', [10, 11, 12, 13], 'Tail']]);
  // The witness's own use is not a membership.
  assert.ok(!m.memberships.uses.some(u => u.use === d.witness.use));
  for (let k = 10; k < 14; k++) {
    assert.deepEqual(m.notes[k].uses.map(u => u.refs[0].name), ['Subject', 'ThreeFourths']);
    assert.deepEqual(m.notes[k].uses.map(u => u.joins[0].witness), ['Tail', 'Tail']);
  }
});
