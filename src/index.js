import * as ohm from 'ohm-js';
import { g } from './grammar.js';

// this just makes the code portable to golden
const golden = globalThis.golden || {};
globalThis.golden = golden;


golden._crux_uuid_cnt = 1;
golden.getCruxUUID = function() {
  return '' + golden._crux_uuid_cnt++;
}


// Grammar is now imported from grammar.js

// Helper to wrap primitive values for arithmetic expressions
function wrapArithNode(node) {
  if (typeof node === 'number') {
    return new ArithNumber(node);
  }
  return node;
}

let _hasGlobalPlaceholder = false;

const s = g.createSemantics().addOperation('parse', {
  Prog_empty(_leadingNls, _trailingNls) {
    return new Prog([], []);
  },

  Prog_withContent(_leadingNls, firstSection, rests, _trailingNls) {
    const sections = [firstSection.parse()];
    const offsets = [0];
    for (const r of rests.children) {
      const { offset, stmts } = r.parse();
      sections.push(stmts);
      offsets.push(offset);
    }
    return new Prog(sections, offsets);
  },

  ProgRest(sep, section) {
    return { offset: sep.parse(), stmts: section.parse() };
  },

  SectionSep(_pre, _bang, offsetOpt, _post) {
    // offsetOpt is an iteration of zero or one SectionOffset
    if (offsetOpt.numChildren === 0) return 0;
    return offsetOpt.child(0).parse();
  },

  SectionOffset_num(_h, num) {
    const n = Number(num.sourceString);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`Section offset must be a non-negative finite number, got ${num.sourceString}`);
    }
    return n;
  },

  SectionOffset_frac(_h1, num, _h2, _slash, _h3, denom) {
    const a = Number(num.sourceString);
    const b = Number(denom.sourceString);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 0 || b <= 0) {
      throw new Error(`Section offset must be a non-negative finite number, got ${num.sourceString}/${denom.sourceString}`);
    }
    return a / b;
  },

  Section(_leadingNls, stmts) {
    return stmts.parse();
  },

  EvalAssignStmt(name, _colonEquals, expr) {
    return new EvalAssign(name.sourceString, expr.parse());
  },

  MacroAssignStmt(name, _equals, expr) {
    return new MacroAssign(name.sourceString, expr.parse());
  },

  UnlockedAssignStmt(name, _equals, expr) {
    return new MacroAssign(name.sourceString, expr.parse(), false);
  },

  OpAliasStmt(name, _equals, op) {
    return new OpAliasAssign(name.sourceString, op.parse());
  },

  ExprStmt(expr) {
    _hasGlobalPlaceholder = false;
    const parsed = expr.parse();
    if (_hasGlobalPlaceholder) {
      _hasGlobalPlaceholder = false;
      return new GlobalOpStmt(parsed);
    }
    return parsed;
  },

  FollowedByExpr_fby(x, _comma, y) {
    return new FollowedBy(x.parse(), y.parse());
  },

  PostfixExpr_drop(expr, _h1, _backslash, _h2, n) {
    return new DropTransform(expr.parse(), Number(n.sourceString));
  },

  PostfixExpr_dropRand(expr, _h1, _backslash, _h2, rn) {
    return new DropTransform(expr.parse(), rn.parse());
  },

  PostfixExpr_subdivide(expr, _slash) {
    const x = expr.parse();
    return new Subdivide(x);
  },

  PostfixExpr_tiePostfix(expr, _t) {
    const x = expr.parse();
    return new TieOp(x);
  },

  PostfixExpr_zipColumns(expr, _z) {
    const x = expr.parse();
    return new ZipColumns(x);
  },

  // Binary zip: A z B is (A, B)z. A z B z C is one three-way zip.
  // A parenthesised zip on the left, (A z B) z C, stays a single operand.
  MulExpr_zip(x, _z, y) {
    const left = x.parse();
    const right = y.parse();
    const leftIsBareZip = left instanceof ZipInfix && x.sourceString.trim()[0] !== '(';
    return new ZipInfix(leftIsBareZip ? [...left.parts, right] : [left, right]);
  },

  PostfixExpr_repeatPost(expr, _h1, _colon, _h2, n) {
    const parsedExpr = expr.parse();
    const count = n.parse();

    // Multiply by a zero-mot of length N
    const zeroMot = new Mot(Array(count).fill(new Pip(0, 1)));
    return new Mul(parsedExpr, zeroMot);
  },

  PostfixExpr_repeatPostRand(expr, _h1, _colon, _h2, rn) {
    const parsedExpr = expr.parse();
    const randSpec = rn.parse(); // number or RandomRange/RandomChoice
    // If the randSpec parsed to a plain number, behave like numeric repeat
    if (typeof randSpec === 'number') {
      const zeroMot = new Mot(Array(randSpec).fill(new Pip(0, 1)));
      return new Mul(parsedExpr, zeroMot);
    }
    return new RepeatByCount(parsedExpr, randSpec);
  },

  MulExpr_mul(x, _times, y) {
    return new Mul(x.parse(), y.parse());
  },

  MulExpr_expand(x, _hat, y) {
    return new Expand(x.parse(), y.parse());
  },

  MulExpr_dotStar(x, _dotStar, y) {
    return new Dot(x.parse(), y.parse());
  },

  MulExpr_dotExpand(x, _dotHat, y) {
    return new DotExpand(x.parse(), y.parse());
  },

  MulExpr_jam(x, _j, y) {
    return new JamOp(x.parse(), y.parse());
  },

  MulExpr_dotJam(x, _dj, y) {
    return new DotJam(x.parse(), y.parse());
  },

  MulExpr_steps(x, _arrow, y) {
    return new Steps(x.parse(), y.parse());
  },

  MulExpr_dotSteps(x, _dotArrow, y) {
    return new DotSteps(x.parse(), y.parse());
  },

  

  MulExpr_mirror(x, _m, y) {
    return new Mirror(x.parse(), y.parse());
  },

  MulExpr_dotMirror(x, _dotm, y) {
    return new DotMirror(x.parse(), y.parse());
  },

  MulExpr_lens(x, _l, y) {
    return new Lens(x.parse(), y.parse());
  },

  MulExpr_dotLens(x, _dotl, y) {
    return new DotLens(x.parse(), y.parse());
  },
  MulExpr_dotTie(x, _dott, y) {
    return new DotTie(x.parse(), y.parse());
  },

  

  MulExpr_constraint(x, _c, y) {
    return new ConstraintOp(x.parse(), y.parse());
  },

  MulExpr_dotConstraint(x, _dotc, y) {
    return new DotConstraint(x.parse(), y.parse());
  },

  MulExpr_dotZip(x, _dotcomma, y) {
    return new DotZip(x.parse(), y.parse());
  },

  MulExpr_glass(x, _g, y) {
    return new GlassOp(x.parse(), y.parse());
  },

  MulExpr_dotGlass(x, _dotg, y) {
    return new DotGlass(x.parse(), y.parse());
  },

  MulExpr_reich(x, _r, y) {
    return new ReichOp(x.parse(), y.parse());
  },

  MulExpr_dotReich(x, _dotr, y) {
    return new DotReich(x.parse(), y.parse());
  },

  MulExpr_paert(x, _p, y) {
    return new PaertOp(x.parse(), y.parse());
  },

  MulExpr_fold(x, _f, y) {
    return new FoldOp(x.parse(), y.parse());
  },

  MulExpr_dot(x, _dot, y) {
    return new Dot(x.parse(), y.parse());
  },

  MulExpr_rotate(x, _tilde, y) {
    return new RotateOp(x.parse(), y.parse());
  },
  MulExpr_dotRotate(x, _dottilde, y) {
    return new DotRotate(x.parse(), y.parse());
  },

  MulExpr_key(x, _k, spec) {
    return new KeyOp(x.parse(), spec.parse());
  },

  KeySpec_chromatic(_c) {
    return { kind: 'chromatic' };
  },
  KeySpec_path(_open, entries, _close) {
    return { kind: 'numerals', entries: entries.parse() };
  },
  KeySpec_expr(expr) {
    return { kind: 'mot', expr: expr.parse() };
  },
  KeyPathEntry_numeralTime(n, _h1, _pipe, _h2, ts) {
    return { area: parseKeyNumeral(n.sourceString), dur: keySpanDuration(resolveKeyTs(ts.parse())) };
  },
  KeyPathEntry_numeralDiv(n, _h1, _pipe, _h2, _slash, _h3, d) {
    return { area: parseKeyNumeral(n.sourceString), dur: keySpanDuration(1 / resolveKeyTs(d.parse())) };
  },
  KeyPathEntry_numeral(n) {
    return { area: parseKeyNumeral(n.sourceString), dur: 1 };
  },
  KeyPathEntry_restTime(_r, _h1, _pipe, _h2, ts) {
    return { area: null, dur: keySpanDuration(resolveKeyTs(ts.parse())) };
  },
  KeyPathEntry_restDiv(_r, _h1, _pipe, _h2, _slash, _h3, d) {
    return { area: null, dur: keySpanDuration(1 / resolveKeyTs(d.parse())) };
  },
  KeyPathEntry_rest(_r) {
    return { area: null, dur: 1 };
  },

  MulExpr_aliasOp(x, name, y) {
    return new AliasCall(name.sourceString, x.parse(), y.parse());
  },

  MulExpr_atIndex(x, _at, y) {
    return new AtIndexOp(x.parse(), y.parse());
  },

  MulExpr_displace(x, _gt, y) {
    return new DisplaceOp(x.parse(), y.parse());
  },

  MulExpr_motTimeScale(x, _doublePipe, y) {
    return new MotTimeScaleOp(x.parse(), y.parse());
  },

  PriExpr_globalPlaceholder(_underscore) {
    _hasGlobalPlaceholder = true;
    return new GlobalPlaceholder();
  },
  PriExpr_ref(name) {
    return new Ref(name.sourceString, name.source.startIdx);
  },
  PriExpr_pipAsMot(pip) {
    return new Mot([pip.parse()]);
  },
  PriExpr_numAsMot(n) {
    return new Mot([new Pip(n.parse(), 1, null, n.source.startIdx)]);
  },

  PriExpr_mot(_openBracket, body, _closeBracket) {
    const parsed = body.parse();
    // Treat any Mot literal appearing inside a Mot as a nested subdivision,
    // recursively converting deeper Mot literals to NestedMot so that
    // hierarchical nesting like [0, [1, [2,3]]] yields [0, 1/2, 2/4, 3/4].
    const wrapNestedDeep = (val) => {
      if (val instanceof Mot) {
        const inner = Array.isArray(val.values) ? val.values.map(wrapNestedDeep) : [];
        return new NestedMot(inner);
      }
      if (val instanceof NestedMot) {
        const inner = Array.isArray(val.values) ? val.values.map(wrapNestedDeep) : [];
        return new NestedMot(inner);
      }
      return val;
    };
    const values = parsed.values.map(wrapNestedDeep);
    return new Mot(values);
  },

  PriExpr_atIndexMot(_openBracket, atIndexList, _closeBracket) {
    // Returns an AtIndexMot containing the list of entries
    const entries = atIndexList.parse();
    return new AtIndexMot(entries);
  },

  AtIndexList(list) {
    return list.parse();
  },

  // An entry: the target, then binary operators. The expression is parsed as
  // any other; its leftmost operand is the AtTarget, read by AtIndexOp.
  AtIndexEntry_chain(_at, expr, _end) {
    const text = expr.sourceString.trim();
    // Walk the leftmost spine: count binary operators down to the target.
    let ops = 0;
    let n = expr;
    for (;;) {
      if ((n.ctorName === 'MulExpr' || n.ctorName === 'PostfixExpr' || n.ctorName === 'PriExpr') && n.numChildren === 1) {
        n = n.child(0);
      } else if (n.ctorName.startsWith('MulExpr_')) {
        ops++;
        n = n.child(0);
      } else {
        break;
      }
    }
    if (ops === 0 || n.ctorName !== 'PriExpr_atTarget') {
      const at = n.ctorName === 'PriExpr_atTarget' ? n : expr;
      const target = at.sourceString.trim().split(/\s/)[0];
      throw atEntryError(this, `at-index entry "${text}" needs an operator after ${target}, as in "${target} * -3" or "${target} j 3".`);
    }
    // Two 3.x values read as operators in 4.0: "@3 r | 2" (a rest, now the
    // reich operator) and "@3 .5" (a number, now the dot operator). Refused, so
    // that an old entry does not change its meaning in silence.
    const afterTarget = expr.sourceString.trim().slice(n.sourceString.trim().length);
    const old = /^\s*r\s*\|/.test(afterTarget) ? 'r' : (/^\s*\.\d/.test(afterTarget) ? '.' : null);
    if (old) {
      const target = n.sourceString.trim();
      const value = afterTarget.trim();
      throw atEntryError(this, old === 'r'
        ? `at-index entry "${text}" is ambiguous. For a rest write "${target} * [${value}]"; for the reich operator write "${target} r [${value.slice(1).trim()}]".`
        : `at-index entry "${text}" is ambiguous. For the number write "${target} * ${value}"; for the dot operator write "${target} . ${value.slice(1)}".`);
    }
    const saved = _atEntryTargetStart;
    _atEntryTargetStart = n.source.startIdx;
    let ast;
    try { ast = expr.parse(); } finally { _atEntryTargetStart = saved; }
    const t = n.child(0).parse(); // the AtTarget, for its indices
    return { first: t.first, last: t.last, expr: ast, text };
  },

  // The 3.x form, "@3 -3": no operator. Refused with the 4.0 spelling.
  AtIndexEntry_bare(_at, _h1, indexNode, _h2, valueNode) {
    const idx = indexNode.sourceString;
    const value = valueNode.sourceString.trim();
    throw atEntryError(this, `at-index entry "@${idx} ${value}" has no operator. Since Crux 4.0 an entry names one: write "@${idx} * ${value}". tools/migrate-at-entries.js rewrites old programs.`);
  },

  PriExpr_atTarget(t) {
    if (this.source.startIdx !== _atEntryTargetStart) {
      const text = this.sourceString.trim();
      throw atEntryError(this, `"${text}" can only start an at-index entry, as in X @ [${text} * 2].`);
    }
    return t.parse();
  },

  AtTarget_range(_at, a, _dots, b) {
    return new AtTarget(a.parse(), b.parse(), this.sourceString.trim());
  },

  AtTarget_single(_at, a) {
    const i = a.parse();
    return new AtTarget(i, i, this.sourceString.trim());
  },

  PriExpr_nestedMot(_openBrackets, body, _closeBrackets) {
    const parsed = body.parse();
    return new NestedMot(parsed.values);
  },

  NestedBody_nestedAbsolute(values) {
    return { kind: 'nestedAbsolute', values: values.parse() };
  },

  NestedElem_motSubdivide(node, _slash) {
    // node is a MotLiteral followed by /
    const body = node.children[1];
    const parsed = body.parse();
    const mot = new Mot(parsed.values);
    return subdivide(mot);
  },

  NestedElem_nestedSubdivide(node, _slash) {
    // node is a NestedMotLiteral followed by /
    const body = node.children[1];
    const parsed = body.parse();
    return subdivide(parsed);
  },

  NestedElem_single(x) {
    return x.parse();
  },

  NestedElem_mot(node) {
    // node is a MotLiteral; reuse Mot parse by delegating through the MotBody
    const body = node.children[1];
    const parsed = body.parse();
    return new Mot(parsed.values);
  },

  NestedElem_nested(node) {
    // node is a NestedMotLiteral
    const body = node.children[1];
    const parsed = body.parse();
    return new NestedMot(parsed.values);
  },

  MotLiteral(_ob, body, _cb) {
    const parsed = body.parse();
    return new Mot(parsed.values);
  },

  NestedMotLiteral(_obb, body, _cbb) {
    const parsed = body.parse();
    return new NestedMot(parsed.values);
  },

  NestedMotAbbrev(_obb, body, _cb) {
    const parsed = body.parse();
    return new NestedMot(parsed.values);
  },

  

  MotBody_absolute(values) {
    return { kind: 'absolute', values: values.parse() };
  },
  
  

  Entry_repeatPip(value, _h1, _colon, _h2, count) {
    // Pip-level repetition: [0: 3] or [0|/2 : 4]
    return new RepeatPip(value.parse(), count.parse());
  },

  Entry_padPip(value, _h1, _colon) {
    // Padding marker: [0, 1:]
    return new PadValue(value.parse());
  },

  Entry_plain(value) {
    return value.parse();
  },


  SingleValue(x) {
    return x.parse();
  },
  SingleValue_diad(left, _h1, _amp, _h2, right) {
    return new DiadOp(left.parse(), right.parse());
  },
  SingleValue_motSubdivide(node, _slash) {
    // node is a MotLiteral followed by /
    const body = node.children[1];
    const parsed = body.parse();
    const mot = new Mot(parsed.values);
    return subdivide(mot);
  },
  SingleValue_nestedSubdivide(node, _slash) {
    // node is a NestedMotLiteral followed by /
    const body = node.children[1];
    const parsed = body.parse();
    return subdivide(parsed);
  },
  SingleValue_inlineMulMots(aNode, _h1, _star, _h2, bNode) {
    // Inline [X] * [Y] inside a Mot as just Y's Mot, to support cases like [0, [1] * [2], 4].
    // We return the RHS Mot so it behaves as if written directly.
    const _a = aNode.parse(); // Mot (unused for now)
    const b = bNode.parse();  // Mot
    return b;
  },
  SingleValue_inlineMulRefMot(name, _h1, _star, _h2, motNode) {
    // Convert `ident * [mot]` inside a Mot into a NestedMotExpr of the Mul
    const ref = new Ref(name.sourceString, name.source.startIdx);
    const rhs = motNode.parse(); // Mot
    return new NestedMotExpr(new Mul(ref, rhs));
  },
  SingleValue_refInMot(name) {
    // Treat bare identifier inside a Mot as a nested subdivision of the referenced motif
    return new NestedMotExpr(new Ref(name.sourceString, name.source.startIdx));
  },
  SingleValue_exprInMot(_op, expr, _cp) {
    // Parenthesized expression inside Mot; subdivide its evaluated Mot
    return new NestedMotExpr(expr.parse());
  },
  DiadValue_refInDiad(name) {
    return new NestedMotExpr(new Ref(name.sourceString, name.source.startIdx));
  },
  DiadValue_exprInDiad(_op, expr, _cp) {
    return new NestedMotExpr(expr.parse());
  },
  CurlyPip(_o, list, _c, seedOpt) {
    const options = list.parse();
    // options are outputs of Pip_* semantics: Pip | RangePipe | RandomPip
    const obj = new RandomPipChoiceFromPips(options);
    applySeedSuffix(obj, seedOpt);
    return obj;
  },
  Curly(_o, body, _c, seedOpt) {
    const obj = body.parse();
    obj.seed = null;
    applySeedSuffix(obj, seedOpt);
    return obj;
  },

  // Timescale collection skips at parse layer; this is for AST building only

  // The suffix of a curly gives its flavor (see chooseIndex).
  seedSuffix_frozenSeeded(_sigil, chars) {
    return { mode: 'frozenSeeded', seed: stringToSeed(chars.sourceString) };
  },
  seedSuffix_frozen(_sigil) {
    return { mode: 'frozen', seed: null };
  },
  seedSuffix_seeded(_sigil, chars) {
    return { mode: 'seeded', seed: stringToSeed(chars.sourceString) };
  },

  CurlyBody_list(entries) {
    const items = entries.parse();
    // If single RandomRange entry, return it directly
    if (items.length === 1 && items[0] instanceof RandomRange) {
      return items[0];
    }
    const allNumLits = items.every(x => x && typeof x === 'object' && x.__kind === 'numLit');
    const allRefs = items.every(x => x instanceof Ref);
    const allMemberAccess = items.every(x => x instanceof MemberAccess);
    if (allNumLits) {
      const positions = items.map(x => x.pos);
      const options = items.map(x => x.value);
      return new RandomChoice(options, positions);
    }
    if (allRefs) return new RandomRefChoice(items);
    if (allMemberAccess) return new RandomMemberChoice(items);
    // Backward-compat: plain numbers (without position data)
    const allNums = items.every(x => typeof x === 'number');
    if (allNums) return new RandomChoice(items);
    throw new Error('Curly list must be all numbers or all identifiers');
  },

  CurlyEntry_range(range) {
    // Parse the range (e.g., -2 -> 2) and convert to RandomRange
    const r = range.parse(); // returns a Range object
    // Convert Range to RandomRange for random selection
    return new RandomRange(r.start, r.end, r.startPos, r.endPos);
  },

  CurlyEntry_num(n) {
    return { __kind: 'numLit', value: n.parse(), pos: n.source.startIdx };
  },

  CurlyEntry_frac(n, _slash, d) {
    const num = n.parse();
    const den = d.parse();
    return { __kind: 'numLit', value: num / den, pos: n.source.startIdx };
  },

  CurlyEntry_ref(name) {
    return new Ref(name.sourceString, name.source.startIdx);
  },

  CurlyEntry_member(ma) {
    return ma.parse();
  },

  NumRef(name) {
    return new NumRef(name.sourceString);
  },

  // ---- Arithmetic with names, inside a mot only ----
  RefRange(start, _arrow, end) {
    return new Range(start.parse(), end.parse(), start.source.startIdx, end.source.startIdx);
  },
  // [a -> b] or a chain [a -> b -> c ...]. Points between the first and the
  // last go to Range.via, so a two-point range is built exactly as before.
  MotRange(first, _arrows, rest) {
    // Parse in source order: first, via..., last
    const start = first.parse();
    const parsed = rest.children.map(e => ({ value: e.parse(), pos: e.source.startIdx }));
    const last = parsed.pop();
    return new Range(
      start, last.value, first.source.startIdx, last.pos,
      parsed.map(e => e.value), parsed.map(e => e.pos),
    );
  },
  RefStep(expr) {
    return expr.parse();
  },
  MotNum_rangeWithTimeMulPipeImplicit(range, _h1, _pipe, _h2, ts) {
    return new RangePipe(range.parse(), { kind: 'mul', factor: ts.parse() });
  },
  MotNum_rangeWithTimeDivPipe(range, _h1, _pipe, _h2, _slash, _h3, d) {
    return new RangePipe(range.parse(), { kind: 'div', rhs: d.parse() });
  },
  MotNum_rangeNoTimeScale(range, _end) {
    return range.parse();
  },
  // P * 2 or (b1 * -2): arithmetic and a mot expression are both possible.
  // Keep the mot expression as the fallback only when it covers the same
  // text and the arithmetic actually uses a name.
  MotNum_stepOrExpr(mulExpr, _end1, step, _end2) {
    const arith = step.parse();
    const pos = step.source.startIdx;
    if (!arithUsesName(arith) || mulExpr.source.endIdx !== step.source.endIdx) {
      return new Pip(arith, 1, null, pos);
    }
    return new ArithOrMotExpr(arith, mulExpr.parse(), pos);
  },
  MotNum_withTimeMulPipeImplicit(n, _h1, _pipe, _h2, ts) {
    return new Pip(n.parse(), ts.parse(), null, n.source.startIdx);
  },
  MotNum_withTimeMulPipe(n, _h1, _pipe, _h2, _star, _h3, m) {
    return new Pip(n.parse(), m.parse(), null, n.source.startIdx);
  },
  MotNum_withTimeDivPipe(n, _h1, _pipe, _h2, _slash, _h3, d) {
    const divisor = d.parse();
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice) {
      return new Pip(n.parse(), { _frac: true, num: 1, den: divisor }, null, n.source.startIdx);
    }
    return new Pip(n.parse(), 1 / divisor, null, n.source.startIdx);
  },
  MotNum_step(n, _end) {
    return new Pip(n.parse(), 1, null, n.source.startIdx);
  },
  RefArithExpr_add(left, _h1, _plus, _h2, right) {
    return new ArithAdd(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },
  RefArithExpr_sub(left, _h1, _minus, _h2, right) {
    return new ArithSub(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },
  RefArithMulExpr_mul(left, _h1, _star, _h2, right) {
    return new ArithMul(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },
  RefArithMulExpr_div(left, _h1, _slash, _h2, right) {
    return new ArithDiv(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },
  RefArithPrimary_parens(_op, _h1, expr, _h2, _cp) {
    return expr.parse();
  },

  MemberAccess_prop(obj, _dot, prop) {
    return new MemberAccess(obj.sourceString, prop.sourceString);
  },

  // Parenthesized arithmetic expression
  ParenArithExpr(_openParen, _h1, expr, _h2, _closeParen) {
    return expr.parse();
  },

  // Arithmetic operations
  ArithExpr_add(left, _h1, _plus, _h2, right) {
    return new ArithAdd(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },

  ArithExpr_sub(left, _h1, _minus, _h2, right) {
    return new ArithSub(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },

  ArithMulExpr_mul(left, _h1, _star, _h2, right) {
    return new ArithMul(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },

  ArithMulExpr_div(left, _h1, _slash, _h2, right) {
    return new ArithDiv(wrapArithNode(left.parse()), wrapArithNode(right.parse()));
  },

  ArithPrimary_parens(_openParen, _h1, expr, _h2, _closeParen) {
    return expr.parse();
  },

  Range_inclusive(start, _dots, end) {
    // Record source positions for the range endpoints so tools can locate them in source
    const a = start.parse();
    const b = end.parse();
    const aPos = start.source.startIdx;
    const bPos = end.source.startIdx;
    return new Range(a, b, aPos, bPos);
  },

  PriExpr_parens(_openParen, e, _closeParen) {
    return e.parse();
  },

  PriExpr_curlyAsExpr(c) {
    // Treat bare Curly as a single-pip Mot chosen randomly at evaluation
    const rn = c.parse();
    return new Mot([new RandomPip(rn, 1)]);
  },

  index(_sign, _digits) {
    return parseInt(this.sourceString, 10);
  },

  number(_sign, _wholeDigits, _point, _fracDigits) {
    return parseFloat(this.sourceString);
  },

  Pip_noTimeScale(n) {
    return new Pip(n.parse(), 1, null, n.source.startIdx);
  },

  Pip_special(sym) {
    return new Pip(0, 1, sym.sourceString, sym.source.startIdx);
  },

  Pip_specialWithTimeMulPipe(sym, _h1, _pipe, _h2, _star, _h3, m) {
    return new Pip(0, m.parse(), sym.sourceString, sym.source.startIdx);
  },

  Pip_specialWithTimeDivPipe(sym, _h1, _pipe, _h2, _slash, _h3, d) {
    const divisor = d.parse();
    // If divisor is a random choice/range, create fractional timescale object
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice) {
      return new Pip(0, { _frac: true, num: 1, den: divisor }, sym.sourceString, sym.source.startIdx);
    }
    return new Pip(0, 1 / divisor, sym.sourceString, sym.source.startIdx);
  },

  Pip_withTimeMulPipe(n, _h1, _pipe, _h2, _star, _h3, m) {
    return new Pip(n.parse(), m.parse(), null, n.source.startIdx);
  },

  Pip_withTimeDivPipe(n, _h1, _pipe, _h2, _slash, _h3, d) {
    const divisor = d.parse();
    // If divisor is a random choice/range, create fractional timescale object
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice) {
      return new Pip(n.parse(), { _frac: true, num: 1, den: divisor }, null, n.source.startIdx);
    }
    return new Pip(n.parse(), 1 / divisor, null, n.source.startIdx);
  },

  StepValue_arith(expr) {
    return expr.parse();
  },
  StepValue_frac(n, _h1, _slash, _h2, d) {
    return n.parse() / d.parse();
  },
  StepValue_plain(n) {
    return n.parse();
  },

  Pip_withTimeMulPipeImplicit(n, _h1, _pipe, _h2, ts) {
    return new Pip(n.parse(), ts.parse(), null, n.source.startIdx);
  },

  Pip_withPipeNoTs(n, _h1, _pipe) {
    const p = new Pip(n.parse(), 1, null, _pipe.source.startIdx);
    p._pipeOnly = true;
    p._jamPass = 'ts'; // jam: set the step from the RHS, keep the LHS timeScale
    return p;
  },

  Pip_pipeOnlyTs(_pipe, _h1, ts) {
    const p = new Pip(0, ts.parse(), null, _pipe.source.startIdx);
    p._pipeOnly = true;
    p._jamPass = 'step'; // preserve LHS step, override timeScale with RHS
    return p;
  },

  Pip_pipeOnlyMul(_pipe, _h1, _star, _h2, m) {
    // treat as override to provided factor; allow RandNum
    const p = new Pip(0, m.parse(), null, _pipe.source.startIdx);
    p._pipeOnly = true;
    p._jamPass = 'step';
    return p;
  },

  Pip_pipeOnlyDiv(_pipe, _h1, _slash, _h2, d) {
    const divisor = d.parse();
    let ts;
    // If divisor is a random choice/range, create fractional timescale object
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice) {
      ts = { _frac: true, num: 1, den: divisor };
    } else {
      ts = 1 / divisor;
    }
    const p = new Pip(0, ts, null, _pipe.source.startIdx);
    p._pipeOnly = true;
    p._jamPass = 'step';
    return p;
  },

  Pip_pipeBare(_pipe) {
    const p = new Pip(0, 1, null, _pipe.source.startIdx);
    p._pipeOnly = true;
    p._jamPass = 'step'; // preserve LHS step, override timeScale with RHS (defaults to 1)
    return p;
  },

  // Range pip with pipe scaling (maps to cog-wise over expansion)
  Pip_rangeWithTimeMulPipeImplicit(range, _h1, _pipe, _h2, ts) {
    const r = range.parse();
    const tsVal = ts.parse();
    return new RangePipe(r, { kind: 'mul', factor: tsVal });
  },

  Pip_rangeWithTimeDivPipe(range, _h1, _pipe, _h2, _slash, _h3, d) {
    const r = range.parse();
    const rhs = d.parse(); // number or RandNum
    return new RangePipe(r, { kind: 'div', rhs });
  },

  Pip_rangeNoTimeScale(range) {
    return range.parse();
  },

  Pip_specialWithTimeMulPipeImplicit(sym, _h1, _pipe, _h2, ts) {
    return new Pip(0, ts.parse(), sym.sourceString, sym.source.startIdx);
  },

  // Curly pip with pipe scaling
  Pip_curlyWithTimeMulPipeImplicit(curly, _h1, _pipe, _h2, ts) {
    const obj = curly.parse();
    if (!(obj instanceof RandomRange || obj instanceof RandomChoice)) {
      throw new Error('Curly with identifiers cannot be used with timeScale pipe');
    }
    return new RandomPip(obj, ts.parse());
  },
  Pip_curlyWithTimeMulPipe(curly, _h1, _pipe, _h2, _star, _h3, m) {
    const obj = curly.parse();
    // Defer random timeScale resolution to eval by storing an op spec
    if (!(obj instanceof RandomRange || obj instanceof RandomChoice)) {
      throw new Error('Curly with identifiers cannot be used with timeScale pipe');
    }
    return new RandomPip(obj, { kind: 'mul', rhs: m.parse() });
  },
  Pip_curlyWithTimeDivPipe(curly, _h1, _pipe, _h2, _slash, _h3, d) {
    const obj = curly.parse();
    // Defer random timeScale resolution to eval by storing an op spec
    if (!(obj instanceof RandomRange || obj instanceof RandomChoice)) {
      throw new Error('Curly with identifiers cannot be used with timeScale pipe');
    }
    return new RandomPip(obj, { kind: 'div', rhs: d.parse() });
  },

  // Curly-of-pips with outer timescale forms
  Pip_curlyPipWithTimeMulPipeImplicit(curlyPip, _h1, _pipe, _h2, ts) {
    const obj = curlyPip.parse(); // RandomPipChoiceFromPips
    obj.extraTs = ts.parse();
    return obj;
  },
  Pip_curlyPipWithTimeMulPipe(curlyPip, _h1, _pipe, _h2, _star, _h3, m) {
    const obj = curlyPip.parse();
    obj.extraTs = { kind: 'mul', rhs: m.parse() };
    return obj;
  },
  Pip_curlyPipWithTimeDivPipe(curlyPip, _h1, _pipe, _h2, _slash, _h3, d) {
    const obj = curlyPip.parse();
    obj.extraTs = { kind: 'div', rhs: d.parse() };
    return obj;
  },


  TimeScale_frac(n, _slash, d) {
    const num = n.parse();
    const den = d.parse();
    // If either is a RandNum, MemberAccess, or ArithExpr, return a special object for later resolution
    if (num instanceof RandomRange || num instanceof RandomChoice || num instanceof MemberAccess ||
        num instanceof ArithAdd || num instanceof ArithSub || num instanceof ArithMul || num instanceof ArithDiv ||
        den instanceof RandomRange || den instanceof RandomChoice || den instanceof MemberAccess ||
        den instanceof ArithAdd || den instanceof ArithSub || den instanceof ArithMul || den instanceof ArithDiv) {
      return { _frac: true, num: num, den: den };
    }
    return num / den;
  },

  TimeScale_plain(n) {
    return n.parse();
  },

  NonemptyListOf(x, _sep, xs) {
    return [x.parse()].concat(xs.parse());
  },

  EmptyListOf() {
    return [];
  },

  _iter(...children) {
    return children.map(c => c.parse());
  },

  _terminal() {
    return this.sourceString;
  },
  OpSym(_tok) {
    return this.sourceString;
  },

});

// Collect text rewrite edits for ": N" repeat sugar using CST spans (no re-parsing).
// We rewrite only the suffix ": N" (or ": <number>") to " * [0, 0, ...]" and leave the left expr as-is.
const repeatRewriteSem = g.createSemantics().addOperation('collectRepeatSuffixRewrites', {
  Prog_empty(_leadingNls, _trailingNls) {
    return [];
  },
  Prog_withContent(_leadingNls, firstSection, rests, _trailingNls) {
    const out = [];
    const first = firstSection.collectRepeatSuffixRewrites();
    if (Array.isArray(first)) out.push(...first);
    for (const r of rests.children) {
      const v = r.collectRepeatSuffixRewrites();
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  ProgRest(_sep, section) { return section.collectRepeatSuffixRewrites(); },
  SectionSep(_pre, _bang, _offsetOpt, _post) { return []; },
  Section(_leadingNls, stmts) {
    const out = [];
    for (const s of stmts.children) {
      const v = s.collectRepeatSuffixRewrites();
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  Stmt(node) { return node.collectRepeatSuffixRewrites(); },
  OpAliasStmt(_name, _eq, _op) { return []; },
  EvalAssignStmt(_name, _eq, expr) { return expr.collectRepeatSuffixRewrites(); },
  MacroAssignStmt(_name, _eq, expr) { return expr.collectRepeatSuffixRewrites(); },
  UnlockedAssignStmt(_name, _eq, expr) { return expr.collectRepeatSuffixRewrites(); },
  ExprStmt(expr) { return expr.collectRepeatSuffixRewrites(); },
  Expr(e) { return e.collectRepeatSuffixRewrites(); },
  FollowedByExpr_fby(x, _comma, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  PostfixExpr(x) { return x.collectRepeatSuffixRewrites(); },
  MulExpr(x) { return x.collectRepeatSuffixRewrites(); },
  // Explicit handlers for MulExpr variants to ensure traversal
  MulExpr_dotStar(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotExpand(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotJam(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotSteps(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotMirror(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotLens(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotTie(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotConstraint(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotZip(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_zip(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_steps(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_mirror(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_jam(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_lens(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_constraint(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_mul(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_expand(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dot(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_rotate(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotRotate(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_glass(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotGlass(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_reich(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotReich(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_paert(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_fold(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_aliasOp(x, _name, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_key(x, _k, spec) { return [...x.collectRepeatSuffixRewrites(), ...spec.collectRepeatSuffixRewrites()]; },
  KeySpec_chromatic(_c) { return []; },
  KeySpec_path(_open, _entries, _close) { return []; },
  KeySpec_expr(expr) { return expr.collectRepeatSuffixRewrites(); },
  MulExpr_atIndex(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  PostfixExpr_subdivide(x, _slash) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_zipColumns(x, _z) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_tiePostfix(x, _t) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_drop(x, _h1, _bs, _h2, _n) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_dropRand(x, _h1, _bs, _h2, _rn) { return x.collectRepeatSuffixRewrites(); },
  // Core targets: numeric :N, and :<RandNum> only when it's a number literal
  PostfixExpr_repeatPost(_expr, h1, _colon, _h2, n) {
    const raw = String(n.sourceString).trim();
    let num = Number(raw);
    if (!Number.isFinite(num)) return [];
    num = Math.max(0, Math.trunc(num));
    const zeros = (num <= 0) ? '[]' : ('[' + Array(num).fill('0').join(', ') + ']');
    const start = h1.source.startIdx;
    const end = n.source.startIdx + n.sourceString.length;
    return [{ start, end, text: ' * ' + zeros }];
  },
  PostfixExpr_repeatPostRand(_expr, h1, _colon, _h2, rn) {
    const raw = String(rn.sourceString).trim();
    // Only rewrite when RN is plainly numeric; leave curly/refs as-is
    if (raw.startsWith('{')) return [];
    let num = Number(raw);
    if (!Number.isFinite(num)) return [];
    num = Math.max(0, Math.trunc(num));
    const zeros = (num <= 0) ? '[]' : ('[' + Array(num).fill('0').join(', ') + ']');
    const start = h1.source.startIdx;
    const end = rn.source.startIdx + rn.sourceString.length;
    return [{ start, end, text: ' * ' + zeros }];
  },
  PriExpr(_node) { return []; },
  MotBody(_node) { return []; },
  SingleValue(_x) { return []; },
  // Default: flatten child results
  _iter(...children) {
    const out = [];
    for (const c of children) {
      const v = (c && typeof c.collectRepeatSuffixRewrites === 'function') ? c.collectRepeatSuffixRewrites() : [];
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  NonemptyListOf(x, _sep, xs) {
    return [...x.collectRepeatSuffixRewrites(), ...xs.collectRepeatSuffixRewrites()];
  },
  EmptyListOf() { return []; },
  _terminal() { return []; }
});

// Collect all source indices of timescale numbers across the entire program.
// This inspects syntactic forms only (no evaluation), so indices map to original source.
const tsSemantics = g.createSemantics().addOperation('collectTs', {
  Prog_empty(_leadingNls, _trailingNls) {
    return [];
  },
  Prog_withContent(_leadingNls, firstSection, rests, _trailingNls) {
    const out = [];
    const first = firstSection.collectTs();
    if (Array.isArray(first)) out.push(...first);
    for (const r of rests.children) {
      const v = r.collectTs();
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  ProgRest(_sep, section) { return section.collectTs(); },
  SectionSep(_pre, _bang, _offsetOpt, _post) { return []; },
  Section(_leadingNls, stmts) {
    const out = [];
    for (const s of stmts.children) {
      const v = s.collectTs();
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  Stmt(node) { return node.collectTs(); },
  OpAliasStmt(_name, _eq, _op) { return []; },
  EvalAssignStmt(_name, _eq, expr) { return expr.collectTs(); },
  MacroAssignStmt(_name, _eq, expr) { return expr.collectTs(); },
  UnlockedAssignStmt(_name, _eq, expr) { return expr.collectTs(); },
  ExprStmt(expr) { return expr.collectTs(); },
  Expr(e) { return e.collectTs(); },
  FollowedByExpr_fby(x, _comma, y) { return [...x.collectTs(), ...y.collectTs()]; },
  PostfixExpr(x) { return x.collectTs(); },
  MulExpr(x) { return x.collectTs(); },
  // Explicit handlers for each MulExpr variant to satisfy environments that don't use defaults
  MulExpr_dotStar(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotExpand(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotJam(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotSteps(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotMirror(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotLens(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotTie(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotConstraint(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotZip(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_zip(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_steps(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },

  MulExpr_mirror(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_jam(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_lens(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  
  MulExpr_constraint(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_mul(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_expand(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dot(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_rotate(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotRotate(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_glass(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotGlass(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_reich(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotReich(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_paert(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_fold(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_aliasOp(x, _name, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_key(x, _k, spec) { return [...x.collectTs(), ...spec.collectTs()]; },
  KeySpec_chromatic(_c) { return []; },
  KeySpec_path(_open, _entries, _close) { return []; },
  KeySpec_expr(expr) { return expr.collectTs(); },
  MulExpr_atIndex(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  PostfixExpr_subdivide(x, _slash) { return x.collectTs(); },
  PostfixExpr_zipColumns(x, _z) { return x.collectTs(); },
  PostfixExpr_tiePostfix(x, _t) { return x.collectTs(); },
  PostfixExpr_repeatPost(expr, _h1, _colon, _h2, _n) { return expr.collectTs(); },
  PostfixExpr_repeatPostRand(expr, _h1, _colon, _h2, rn) { return [...expr.collectTs(), ...rn.collectTs()]; },
  PostfixExpr_drop(x, _h1, _bs, _h2, _n) { return x.collectTs(); },
  PostfixExpr_dropRand(x, _h1, _bs, _h2, rn) { return [...x.collectTs(), ...rn.collectTs()]; },
  PriExpr_globalPlaceholder(_underscore) { return []; },
  PriExpr_ref(_name) { return []; },
  PriExpr_mot(_ob, body, _cb) { return body.collectTs(); },
  PriExpr_atIndexMot(_ob, atIndexList, _cb) { return atIndexList.collectTs(); },
  AtIndexList(list) { return list.collectTs(); },
  AtIndexEntry_chain(_at, expr, _end) { return expr.collectTs(); },
  AtIndexEntry_bare(_at, _h1, _idx, _h2, value) { return value.collectTs(); },
  PriExpr_atTarget(_t) { return []; },
  PriExpr_nestedMot(_ob, body, _cb) { return body.collectTs(); },
  NestedBody_nestedAbsolute(values) { return values.collectTs(); },
  PriExpr_parens(_op, e, _cp) { return e.collectTs(); },
  MotBody_absolute(values) { return values.collectTs(); },

  MotLiteral(_ob, body, _cb) { return body.collectTs(); },
  NestedMotLiteral(_ob, body, _cb) { return body.collectTs(); },
  NestedMotAbbrev(_ob, body, _cb) { return body.collectTs(); },

  // NestedElem variants
  NestedElem_motSubdivide(mot, _slash) { return mot.collectTs(); },
  NestedElem_nestedSubdivide(nested, _slash) { return nested.collectTs(); },
  NestedElem_single(value) { return value.collectTs(); },
  NestedElem_mot(mot) { return mot.collectTs(); },
  NestedElem_nested(nested) { return nested.collectTs(); },

  SingleValue(x) { return x.collectTs(); },
  SingleValue_diad(left, _h1, _amp, _h2, right) { return [...left.collectTs(), ...right.collectTs()]; },
  SingleValue_motSubdivide(node, _slash) { return node.collectTs(); },
  SingleValue_nestedSubdivide(nested, _slash) { return nested.collectTs(); },
  SingleValue_inlineMulMots(mot1, _h1, _star, _h2, mot2) { return [...mot1.collectTs(), ...mot2.collectTs()]; },
  SingleValue_inlineMulRefMot(_ref, _h1, _star, _h2, mot) { return mot.collectTs(); },
  SingleValue_exprInMot(_op, expr, _cp) { return expr.collectTs(); },
  SingleValue_refInMot(_ref) { return []; },
  DiadValue_refInDiad(_ref) { return []; },
  DiadValue_exprInDiad(_op, expr, _cp) { return expr.collectTs(); },

  Range_inclusive(_a, _dots, _b) { return []; },
  Pip_noTimeScale(_n) { return []; },
  RefRange(_a, _arrow, _b) { return []; },
  MotRange(_a, _arrows, _rest) { return []; },
  MotNum_rangeWithTimeMulPipeImplicit(_range, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  MotNum_rangeWithTimeDivPipe(_range, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },
  MotNum_rangeNoTimeScale(_range, _end) { return []; },
  MotNum_stepOrExpr(_mulExpr, _end1, _step, _end2) { return []; },
  MotNum_withTimeMulPipeImplicit(_n, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  MotNum_withTimeMulPipe(_n, _h1, _pipe, _h2, _star, _h3, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  MotNum_withTimeDivPipe(_n, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },
  MotNum_step(_n, _end) { return []; },
  // Default: flatten children
  _iter(...children) {
    const out = [];
    for (const c of children) {
      const v = (c && typeof c.collectTs === 'function') ? c.collectTs() : [];
      if (Array.isArray(v)) out.push(...v);
    }
    return out;
  },
  _terminal() { return []; },
  NonemptyListOf(x, _sep, xs) { return [...x.collectTs(), ...xs.collectTs()]; },
  EmptyListOf() { return []; },

  // TimeScale forms
  TimeScale_frac(n, _slash, d) {
    return [n.source.startIdx, d.source.startIdx];
  },
  TimeScale_plain(n) {
    return [n.source.startIdx];
  },

  // Pipe implicit timescale after number / special / range / curly
  Pip_withTimeMulPipeImplicit(_n, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  Pip_withTimeMulPipe(_n, _h1, _pipe, _h2, _star, _h3, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  Pip_withTimeDivPipe(_n, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },

  Pip_specialWithTimeMulPipeImplicit(_sym, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  Pip_specialWithTimeMulPipe(_sym, _h1, _pipe, _h2, _star, _h3, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  Pip_specialWithTimeDivPipe(_sym, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },

  Pip_rangeWithTimeMulPipeImplicit(_range, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  Pip_rangeWithTimeDivPipe(_range, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },
  Pip_rangeNoTimeScale(_range) { return []; },

  Pip_curlyWithTimeMulPipeImplicit(_curly, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  Pip_curlyWithTimeMulPipe(_curly, _h1, _pipe, _h2, _star, _h3, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  Pip_curlyWithTimeDivPipe(_curly, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },

  // Pipe-only forms
  Pip_pipeOnlyTs(_pipe, _h1, ts) { return ts.collectTs(); },
  Pip_pipeOnlyMul(_pipe, _h1, _star, _h2, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  Pip_pipeOnlyDiv(_pipe, _h1, _slash, _h2, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },
  Pip_withPipeNoTs(_n, _h1, _pipe) { return []; },
  Pip_pipeBare(_pipe) { return []; },

  // Curly-of-pips with outer timescale forms
  Pip_curlyPipWithTimeMulPipeImplicit(_curlyPip, _h1, _pipe, _h2, ts) { return ts.collectTs(); },
  Pip_curlyPipWithTimeMulPipe(_curlyPip, _h1, _pipe, _h2, _star, _h3, m) {
    const xs = m.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [m.source.startIdx];
  },
  Pip_curlyPipWithTimeDivPipe(_curlyPip, _h1, _pipe, _h2, _slash, _h3, d) {
    const xs = d.collectTs();
    return (Array.isArray(xs) && xs.length > 0) ? xs : [d.source.startIdx];
  },

  // RandNum used as timescale (number or curly)
  RandNum(node) { return node.collectTs(); },
  Curly(_o, body, _c, _seedOpt) { return body.collectTs(); },
  CurlyBody_list(entries) { return entries.collectTs(); },
  CurlyEntry_range(range) { return range.collectTs(); },
  CurlyEntry_num(n) { return [n.source.startIdx]; },
  CurlyEntry_frac(n, _slash, _d) { return [n.source.startIdx]; },
  CurlyEntry_ref(_name) { return []; },
  // Curly-of-pips: collect timescale indices from each contained pip
  CurlyPip(_o, list, _c, _seedOpt) { return list.collectTs(); },

  // Entry with repetition or padding
  Entry_repeatPip(value, _h1, _colon, _h2, count) {
    return [...value.collectTs(), ...count.collectTs()];
  },
  Entry_padPip(value, _h1, _colon) { return value.collectTs(); },
  Entry_plain(value) { return value.collectTs(); },

  number(_sign, _wholeDigits, _point, _fracDigits) { return []; },
  ident_withChars(_first, _rest) { return []; },
  ident_single(_letter) { return []; },
});

// Helper: Get the final statement's root AST and environment
function getFinalRootAstAndEnv(prog, seedEnv) {
  // Seed with global bindings so the stats walk (pip_depth/leaves) for a source
  // that references globals doesn't trip on an "undeclared" lookup. A MacroBinding
  // carries the raw expr AST that the height/leaf walkers expect.
  const env = new Map();
  if (seedEnv) for (const [k, v] of seedEnv) env.set(k, v instanceof MacroBinding ? v.expr : v);
  let last = null;

  // Process all sections to build up the environment
  for (const stmts of prog.sections) {
    for (const stmt of stmts) {
      if (stmt instanceof GlobalOpStmt) continue;
      last = stmt;
      if (stmt instanceof EvalAssign || stmt instanceof MacroAssign) {
        env.set(stmt.name, stmt.expr);
      }
    }
  }

  const root = (last instanceof EvalAssign || last instanceof MacroAssign) ? last.expr : last;
  return { root, env };
}

class Prog {
  constructor(sections, offsets) {
    this.sections = sections; // array of arrays of statements (one entry per voice)
    // Parallel array of voice entry offsets, in absolute time. offsets[0] is
    // always 0 (first voice anchors the arrangement at t=0). Each subsequent
    // entry corresponds to the !N value that precedes its section. Bare !
    // produces an offset of 0 (simultaneous entry).
    this.offsets = Array.isArray(offsets) ? offsets : sections.map(() => 0);
  }

  interp(seedEnv) {
    // seedEnv (optional): bindings supplied by the host, e.g. the globals another
    // program defined (see golden.crux_env). Copied, so this program's own
    // assignments overlay locally and the caller's map is not changed.
    const env = seedEnv ? new Map(seedEnv) : new Map();
    const sections = [];
    const sectionOffsets = [];
    const globalOps = [];

    for (let secIdx = 0; secIdx < this.sections.length; secIdx++) {
      const stmts = this.sections[secIdx];
      const offset = this.offsets[secIdx] || 0;
      let lastValue = new Mot([]);
      let hasNonGlobalStmt = false;
      for (const stmt of stmts) {
        const result = stmt.eval(env);
        if (result instanceof GlobalOpMarker) {
          globalOps.push(result);
          continue;
        }
        lastValue = result;
        hasNonGlobalStmt = true;
      }

      if (!hasNonGlobalStmt) continue;

      sections.push(lastValue);
      sectionOffsets.push(offset);
    }

    for (const { expr } of globalOps) {
      for (let i = 0; i < sections.length; i++) {
        env.set('__globalPlaceholder__', sections[i]);
        sections[i] = expr.eval(env);
      }
    }
    env.delete('__globalPlaceholder__');

    // Prepend a leading rest to each voice that has a positive entry offset.
    // This places the voice at absolute time N in the arrangement timeline by
    // consuming N units of silence at the head of the voice mot. Done after
    // global ops so the offset never gets transformed by them.
    for (let i = 0; i < sections.length; i++) {
      const offset = sectionOffsets[i] || 0;
      if (offset > 0 && sections[i] && Array.isArray(sections[i].values)) {
        const restPip = new Pip(0, offset, 'r');
        sections[i] = new Mot([restPip, ...sections[i].values]);
      }
    }

    // Compute program info for the final statement. With a seedEnv this is
    // best-effort: a seeded binding of an unexpected shape must not sink the
    // sections already computed, so the stats fall back to 0. Without a seedEnv
    // an error here is thrown, as before.
    let pip_depth = 0;
    let leaves = [];
    try {
      const { root, env: finalEnv } = getFinalRootAstAndEnv(this, seedEnv);
      pip_depth = golden.computeExprHeight(root, finalEnv);
      leaves = golden.collectMotLeavesWithDepth(root, finalEnv);
    } catch (e) {
      if (!seedEnv) throw e;
      pip_depth = 0;
      leaves = [];
    }

    let pip_count = 0;
    for (const { mot } of leaves) {
      pip_count += mot.values.length;
    }

    // For duration, find the largest duration across all sections
    let duration = 0;
    for (const mot of sections) {
      if (mot && mot.values) {
        let sectionDuration = 0;
        for (const pip of mot.values) {
          sectionDuration += pip.timeScale;
        }
        duration = Math.max(duration, sectionDuration);
      }
    }

    return {
      sections,
      pip_count,
      pip_depth,
      duration,
      quanta_count: duration,
    };
  }
}

// Internal keying for operator aliases inside the environment map
function opKey(name) {
  return 'op:' + name;
}

class OpAliasAssign {
  constructor(name, opSymbol) {
    this.name = name;
    this.opSymbol = opSymbol; // textual operator symbol, e.g., '*', '.*', '->', etc.
  }

  eval(env) {
    env.set(opKey(this.name), this.opSymbol);
    // Return an empty Mot so statements can still yield a Mot value
    return new Mot([]);
  }
}

// Evaluating assignment (:=) - evaluates expr and stores the result (flattened Mot)
class EvalAssign {
  constructor(name, expr) {
    this.name = name;
    this.expr = expr;
  }

  eval(env) {
    const value = this.expr.eval(env);
    env.set(this.name, value);
    return value;
  }
}

// Macro assignment (= locked, ?= unlocked) - stores the expression AST for
// later substitution. When referenced, the stored expression is evaluated in
// the current context. A locked name makes the same choices at every use in a
// run (see enterLock).
class MacroAssign {
  constructor(name, expr, locked = true) {
    this.name = name;
    this.expr = expr;
    this.locked = locked;
  }

  eval(env) {
    // Store the expression AST itself (wrapped to distinguish from evaluated values)
    const binding = new MacroBinding(this.expr, this.locked);
    env.set(this.name, binding);
    // Evaluate once to return the "preview" value, but don't store that.
    // For a locked name this is the first use: it makes the record.
    return withLock(binding, () => this.expr.eval(env));
  }
}

// Wrapper to distinguish macro bindings from evaluated Mot values
class MacroBinding {
  constructor(expr, locked = true) {
    this.expr = expr;
    this.locked = locked;
  }
}

// The macro binding a Ref names, or null. Lets operators look at the AST
// structure of a named operand. Evaluate parts of binding.expr inside
// withLock(binding, ...) so a locked name replays its choices.
function macroBindingOf(ast, env) {
  if (ast instanceof Ref && env.has(ast.name)) {
    const binding = env.get(ast.name);
    if (binding instanceof MacroBinding) return binding;
  }
  return null;
}

class GlobalPlaceholder {
  eval(env) {
    if (env.has('__globalPlaceholder__')) {
      return env.get('__globalPlaceholder__');
    }
    throw new Error('_ placeholder used outside of a global operation');
  }
}

class GlobalOpStmt {
  constructor(expr) {
    this.expr = expr;
  }
  eval(_env) {
    return new GlobalOpMarker(this.expr);
  }
}

class GlobalOpMarker {
  constructor(expr) {
    this.expr = expr;
  }
}

class FollowedBy {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = this.x.eval(env);
    const right = this.y.eval(env);

    const xv = requireMot(left);
    const yv = requireMot(right);
    return new Mot([...xv.values, ...yv.values]);
  }
}

class Mul {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const xv = requireMot(this.x.eval(env));
    const yv = requireMot(this.y.eval(env));
    const values = [];
    for (let yi of yv.values) {
      const reverse = yi.timeScale < 0;
      let absYi = yi;
      if (reverse) {
        absYi = carryKey(new Pip(yi.step, Math.abs(yi.timeScale), yi.tag), yi);
      }

      const isZeroRepeat = absYi.step === 0 && absYi.timeScale === 1 && !absYi.tag;
      const leftSourceMot = isZeroRepeat ? requireMot(this.x.eval(env)) : xv;

      const base = reverse ? [...leftSourceMot.values].reverse() : leftSourceMot.values;
      for (let xi of base) {
        values.push(xi.mul(absYi));
      }
    }
    return new Mot(values);
  }
}

class Expand {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const xv = requireMot(this.x.eval(env));
    const yv = requireMot(this.y.eval(env));
    const values = [];
    for (let yi of yv.values) {
      const reverse = yi.timeScale < 0;
      let absYi = yi;
      if (reverse) {
        absYi = carryKey(new Pip(yi.step, Math.abs(yi.timeScale), yi.tag), yi);
      }

      const source = reverse ? [...xv.values].reverse() : xv.values;
      for (let xi of source) {
        values.push(xi.expand(absYi));
      }
    }
    return new Mot(values);
  }
}

// Repeat node that multiplies by a zero-mot whose length is drawn from a RandNum
class RepeatByCount {
  constructor(expr, randSpec) {
    this.expr = expr;       // AST node producing a Mot
    this.randSpec = randSpec; // number | RandomRange | RandomChoice
  }

  eval(env) {
    // Evaluate left to get its Mot (for RNG continuity)
    const leftMot = requireMot(this.expr.eval(env));
    const rng = leftMot._rng || Math.random;
    const count = resolveRandNumToNumber(this.randSpec, rng, env);
    const zeroMot = new Mot(Array(count).fill(new Pip(0, 1)));
    // Multiply the realized leftMot by zeroMot
    return new Mul(new Mot(leftMot.values, leftMot.rng_seed), zeroMot).eval(env);
  }
}

class Dot {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const xv = requireMot(this.x.eval(env));

    // If RHS is a Mot literal, build a mask that preserves NestedMot groupings and pad semantics
    let rhsMask = null;

    // Dereference macro bindings to get the underlying AST for introspection.
    // The mask is built inside the binding's lock, so a locked name replays.
    const yBinding = macroBindingOf(this.y, env);
    const yAst = yBinding ? yBinding.expr : this.y;
    const leaveLock = enterLock(yBinding);
    try {
    // Handle bare NestedMot on RHS (e.g., [[0,0]])
    if (yAst instanceof NestedMot || yAst instanceof NestedMotExpr) {
      const m = requireMot(yAst.eval(env));
      const pairs = [];
      for (const v of m.values) {
        if (v instanceof Pip) pairs.push({ d: v.step, ts: v.timeScale, tag: v.tag ?? null });
      }
      rhsMask = [{ kind: 'subdiv', pairs }];
    } else if (yAst instanceof Mot) {
      rhsMask = yAst.values.map((entry) => {
        // Subdivision grouping: NestedMot or NestedMotExpr
        if (entry instanceof NestedMot || entry instanceof NestedMotExpr) {
          const m = requireMot(entry.eval(env));
          const pairs = [];
          for (const v of m.values) {
            if (v instanceof Pip) pairs.push({ d: v.step, ts: v.timeScale, tag: v.tag ?? null });
          }
          return { kind: 'subdiv', pairs };
        }
        // Pad entry: mark explicitly for later fill logic
        if (entry instanceof PadValue) {
          return { kind: 'pad', value: entry.inner };
        }
        // Otherwise, resolve the single entry to a Pip
        const mv = new Mot([entry]).eval(env);
        let chosen = null;
        for (const v of mv.values) {
          if (v instanceof Pip) { chosen = v; break; }
        }
        if (chosen == null) chosen = new Pip(0, 1);
        return { kind: 'simple', value: chosen };
      });

      // If there is any pad in the mask, convert to an expanded RHS mask that does not cycle:
      // - Keep all elements before the first pad as-is
      // - Repeat the pad element to cover until the tail can right-align
      // - Keep trailing elements after the last pad right-aligned to the end of LHS
      if (rhsMask.some(e => e && e.kind === 'pad')) {
        const nL = xv.values.length;
        const nR = rhsMask.length;
        // find first and last pad
        let firstPad = -1;
        let lastPad = -1;
        for (let i = 0; i < nR; i++) if (rhsMask[i] && rhsMask[i].kind === 'pad') { firstPad = i; break; }
        for (let i = nR - 1; i >= 0; i--) if (rhsMask[i] && rhsMask[i].kind === 'pad') { lastPad = i; break; }
        const head = rhsMask.slice(0, firstPad);
        const tail = rhsMask.slice(lastPad + 1);
        const padSpec = rhsMask[firstPad];
        // Resolve padSpec.value to a simple Pip once
        let padValue = (() => {
          const mv = new Mot([padSpec.value]).eval(env);
          for (const v of mv.values) { if (v instanceof Pip) return v; }
          return new Pip(0, 1);
        })();
        const outMask = new Array(nL);
        // place head as far-left as possible
        for (let i = 0; i < Math.min(head.length, nL); i++) outMask[i] = head[i];
        // place tail right-aligned
        for (let j = 0; j < Math.min(tail.length, nL); j++) outMask[nL - 1 - j] = tail[tail.length - 1 - j];
        // fill middle with padValue
        for (let i = 0; i < nL; i++) if (outMask[i] == null) outMask[i] = { kind: 'simple', value: padValue };
        rhsMask = outMask;
      }
    }
    } finally { leaveLock(); }

    // When no mask available, use legacy dot behavior
    if (!rhsMask) {
      const yv = requireMot(this.y.eval(env));
      const values = [];
      for (let xi = 0; xi < xv.values.length; xi++) {
        const left = xv.values[xi];
        const right = yv.values[xi % yv.values.length];
        if ((left.tag || right.tag)) {
          if (left.hasTag('r') || right.hasTag('r')) {
            values.push(new Pip(left.step, left.timeScale * right.timeScale, 'r'));
            continue;
          }
          values.push(left);
          continue;
        }
        values.push(left.mul(right));
      }
      return new Mot(values);
    }

    // With mask: apply subdivision coercion where specified; otherwise behave like dot per-position
    const m = rhsMask.length;
    const values = [];
    for (let xi = 0; xi < xv.values.length; xi++) {
      const left = xv.values[xi];
      const mask = rhsMask[xi % m];
      if (mask && mask.kind === 'subdiv' && Array.isArray(mask.pairs) && mask.pairs.length > 0) {
        for (const p of mask.pairs) {
          const combinedTag = left.tag ?? p.tag ?? null;
          const child = carryKey(new Pip(left.step + p.d, left.timeScale * p.ts, combinedTag), left, p.d);
          // Associate child also with the RHS contributor if available in simple form
          values.push(child);
        }
        continue;
      }
      // Simple per-position pairing (preserve legacy tag handling)
      const right = (mask && mask.kind === 'simple') ? mask.value : new Pip(0, 1);
      if ((left.tag || right.tag)) {
        if (left.hasTag('r') || right.hasTag('r')) {
          const child = new Pip(left.step, left.timeScale * right.timeScale, 'r');
          values.push(child);
          continue;
        }
        values.push(left);
        continue;
      }
      values.push(left.mul(right));
    }
    return new Mot(values);
  }
}

// Jam (4.0): a right-hand pip sets the step. Its timeScale sets the duration,
// except a timeScale of 1, which keeps the left duration: X j [7] changes the
// step only, X j [7 | 3] both. A rest tag on the right makes a rest by the same
// rule. Pipe-only pips: `| 3` and `|` set the duration and keep the step, and
// `7 |` sets the step and keeps the duration (the same as `7`).
function isUnitTimeScale(ts) {
  if (typeof ts === 'number') return ts === 1;
  if (ts && typeof ts === 'object' && ts._frac && typeof ts.num === 'number' && typeof ts.den === 'number') return ts.num / ts.den === 1;
  return false;
}

function jamPip(a, r) {
  if (r._pipeOnly === true) {
    if (r._jamPass === 'ts') return carryKey(new Pip(r.step, a.timeScale, r.tag), r);
    if (r._jamPass === 'step') return carryKey(new Pip(a.step, r.timeScale, a.tag), a);
    return carryKey(new Pip(a.step, a.timeScale, a.tag), a);
  }
  const ts = isUnitTimeScale(r.timeScale) ? a.timeScale : r.timeScale;
  return carryKey(new Pip(r.step, ts, r.tag), r);
}

class JamOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    for (const r of right.values) {
      for (const a of left.values) out.push(jamPip(a, r));
    }
    return new Mot(out);
  }
}

class DotJam {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    const m = right.values.length;
    for (let i = 0; i < left.values.length; i++) {
      out.push(jamPip(left.values[i], right.values[i % m]));
    }
    return new Mot(out);
  }
}

class DotExpand {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const xv = requireMot(this.x.eval(env));
    const yv = requireMot(this.y.eval(env));
    const values = [];

    for (let xi = 0; xi < xv.values.length; xi++) {
      let yi = xi % yv.values.length;
      const left = xv.values[xi];
      const right = yv.values[yi];
      if ((left.tag || right.tag)) {
        if (left.hasTag('r') || right.hasTag('r')) {
          values.push(new Pip(left.step, left.timeScale * right.timeScale, 'r'));
          continue;
        }
        values.push(left);
        continue;
      }
      values.push(left.expand(right));
    }
    return new Mot(values);
  }
}

class RotateOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    for (const r of right.values) {
      const k = Math.trunc(r.step);
      if (left.values.length === 0) {
        continue;
      }
      const n = left.values.length;
      // Rotate left by k (positive k => left, negative k => right)
      let rot = ((-k % n) + n) % n; // convert to equivalent rotate-right amount
      const rotated = left.values.slice(-rot).concat(left.values.slice(0, -rot));
      for (const v of rotated) out.push(v);
    }
    return new Mot(out);
  }
}

class DotRotate {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    const n = left.values.length;
    if (n === 0) return new Mot([]);

    // Per-element circular indexing: each position i gets rotated by right[i].step
    for (let i = 0; i < n; i++) {
      const r = right.values[i % right.values.length];
      const k = Math.trunc(r.step);
      // Pick element at position (i + k) mod n, circularly
      const idx = ((i + k) % n + n) % n;
      out.push(left.values[idx]);
    }
    return new Mot(out);
  }
}

class AliasCall {
  constructor(opName, x, y) {
    this.opName = opName;
    this.x = x;
    this.y = y;
  }

  eval(env) {
    if (!env.has(opKey(this.opName))) {
      throw new Error('undeclared operator alias: ' + this.opName);
    }
    const sym = env.get(opKey(this.opName));
    const node = instantiateOpNodeBySymbol(sym, this.x, this.y);
    return node.eval(env);
  }
}

function instantiateOpNodeBySymbol(sym, x, y) {
  switch (sym) {
    case '*': return new Mul(x, y);
    case '^': return new Expand(x, y);
    case '.': return new Dot(x, y);
    case '.*': return new Dot(x, y);
    case '.^': return new DotExpand(x, y);
    case '->': return new Steps(x, y);
    case '.->': return new DotSteps(x, y);
    case 'j': return new JamOp(x, y);
    case '.j': return new DotJam(x, y);
    case 'm': return new Mirror(x, y);
    case '.m': return new DotMirror(x, y);
    case 'l': return new Lens(x, y);
    case '.l': return new DotLens(x, y);
    case '.t': return new DotTie(x, y);
    case 'c': return new ConstraintOp(x, y);
    case '.c': return new DotConstraint(x, y);
    case '~': return new RotateOp(x, y);
    case '.,': return new DotZip(x, y);
    case 'g': return new GlassOp(x, y);
    case '.g': return new DotGlass(x, y);
    case 'r': return new ReichOp(x, y);
    case '.r': return new DotReich(x, y);
    case 'p': return new PaertOp(x, y);
    case 'f': return new FoldOp(x, y);
    default:
      throw new Error('unknown operator symbol for alias: ' + sym);
  }
}

class Steps {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    // Fan semantics: for each right value r, emit left shifted by t for t in [0..k]
    for (const r of right.values) {
      const k = Math.trunc(r.step);
      const dir = k >= 0 ? 1 : -1;
      const count = Math.abs(k);
      for (let t = 0; t <= count; t++) {
        const delta = dir * t;
        for (const v of left.values) {
          out.push(carryKey(new Pip(v.step + delta, v.timeScale * r.timeScale, v.tag), v, delta));
        }
      }
    }
    return new Mot(out);
  }
}

class DotSteps {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    // Cog semantics: at each position i, expand left[i] into a run up to k_i
    for (let i = 0; i < left.values.length; i++) {
      const li = left.values[i];
      const ri = right.values[i % right.values.length];
      const k = Math.trunc(ri.step);
      const dir = k >= 0 ? 1 : -1;
      const count = Math.abs(k);
      for (let t = 0; t <= count; t++) {
        const delta = dir * t;
        out.push(carryKey(new Pip(li.step + delta, li.timeScale * ri.timeScale, li.tag), li, delta));
      }
    }
    return new Mot(out);
  }
}

// Neighbor, DotNeighbor, and Anticip operators removed

class Mirror {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    for (const r of right.values) {
      const anchor = r.step;
      for (const a of left.values) {

        const combinedTag = a.tag ?? r.tag ?? null;
        const mirrored = 2 * anchor - a.step;
        out.push(carryKey(new Pip(mirrored, a.timeScale * r.timeScale, combinedTag), a));
      }
    }
    return new Mot(out);
  }
}

class DotMirror {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    for (let i = 0; i < left.values.length; i++) {
      const a = left.values[i];
      const r = right.values[i % right.values.length];


      const combinedTag = a.tag ?? r.tag ?? null;
      const mirrored = 2 * r.step - a.step;
      out.push(carryKey(new Pip(mirrored, a.timeScale * r.timeScale, combinedTag), a));
    }
    return new Mot(out);
  }
}

class Lens {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const n = left.values.length;
    const out = [];
    if (n === 0) return new Mot([]);
    for (const r of right.values) {
      const rawK = Math.trunc(r.step);
      let size = Math.abs(rawK);
      if (!Number.isFinite(size) || size <= 0) size = 1;
      if (size > n) size = n;
      if (size === n) {
        for (const a of left.values) out.push(carryKey(new Pip(a.step, a.timeScale * r.timeScale, a.tag), a));
        continue;
      }
      if (rawK >= 0) {
        // forward windows
        for (let s = 0; s <= n - size; s++) {
          for (let j = 0; j < size; j++) {
            const a = left.values[s + j];
            out.push(carryKey(new Pip(a.step, a.timeScale * r.timeScale, a.tag), a));
          }
        }
      } else {
        // reverse windows: start from the last valid start and move backward
        for (let s = n - size; s >= 0; s--) {
          for (let j = 0; j < size; j++) {
            const a = left.values[s + j];
            out.push(carryKey(new Pip(a.step, a.timeScale * r.timeScale, a.tag), a));
          }
        }
      }
    }
    return new Mot(out);
  }
}

class DotLens {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const n = left.values.length;
    if (n === 0) return new Mot([]);
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = left.values[i];
      const r = right.values[i % right.values.length];
      let k = Math.trunc(Math.abs(r.step));
      if (!Number.isFinite(k) || k <= 0) k = 1;
      if (k > n) k = n;
      for (let j = 0; j < k; j++) {
        const b = left.values[(i + j) % n];
        out.push(carryKey(new Pip(b.step, b.timeScale * r.timeScale, b.tag), b));
      }
    }
    return new Mot(out);
  }
}

class DotZip {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    // Interleave up to LHS length, cycling RHS if needed
    const len = left.values.length;

    for (let i = 0; i < len; i++) {
      out.push(left.values[i]);
      if (right.values.length > 0) {
        out.push(right.values[i % right.values.length]);
      }
    }

    return new Mot(out);
  }
}

// ZipColumns: Takes a comma-concatenation and interleaves the parts in round-robin fashion
// Example: ([A], [B], [C])z where A=[0,0,0], B=[1,1,1], C=[2,2,2] -> [0,1,2,0,1,2,0,1,2]
class ZipColumns {
  constructor(x) {
    this.x = x;
  }

  // Collect all parts from FollowedBy chain into an array
  collectParts(expr, env) {
    if (expr instanceof FollowedBy) {
      return [...this.collectParts(expr.x, env), ...this.collectParts(expr.y, env)];
    } else {
      // It's a single mot
      const mot = requireMot(expr.eval(env));
      return [mot.values];
    }
  }

  eval(env) {
    // Collect all comma-separated parts
    return interleaveColumns(this.collectParts(this.x, env));
  }
}

// Round-robin interleave of value lists; shorter lists drop out when exhausted.
function interleaveColumns(parts) {
  if (parts.length === 0) return new Mot([]);
  if (parts.length === 1) return new Mot(parts[0]);
  const maxLen = Math.max(...parts.map(p => p.length));
  const out = [];
  for (let i = 0; i < maxLen; i++) {
    for (let j = 0; j < parts.length; j++) {
      if (i < parts[j].length) out.push(parts[j][i]);
    }
  }
  return new Mot(out);
}

// ZipInfix: A z B z C. Each operand is evaluated whole (a comma list in
// parentheses is one operand), then the results are interleaved like (A, B, C)z.
class ZipInfix {
  constructor(parts) {
    this.parts = parts;
  }

  eval(env) {
    return interleaveColumns(this.parts.map(p => requireMot(p.eval(env)).values));
  }
}

// GlassOp: Interleave two Mots with different rhythmic subdivisions
// Inspired by Glass's minimalist style (triplets vs duplets)
// LHS gets triplet subdivision (1/3), RHS gets duplet subdivision (1/2)
class GlassOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];

    // Interleave the two sets with different rhythmic patterns
    // left gets triplets (1/3), right gets duplets (1/2)
    for (const a of left.values) {
      out.push(carryKey(new Pip(a.step, a.timeScale / 3, a.tag), a));
    }
    for (const r of right.values) {
      out.push(carryKey(new Pip(r.step, r.timeScale / 2, r.tag), r));
    }

    return new Mot(out);
  }
}

// DotGlass: Cog-style Glass operation
// Applies glass subdivision pattern element-wise
class DotGlass {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];

    // Alternate between left (triplet) and right (duplet) subdivision
    const maxLen = Math.max(left.values.length, right.values.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < left.values.length) {
        const a = left.values[i];
        out.push(carryKey(new Pip(a.step, a.timeScale / 3, a.tag), a));
      }
      if (i < right.values.length) {
        const r = right.values[i % right.values.length];
        out.push(carryKey(new Pip(r.step, r.timeScale / 2, r.tag), r));
      }
    }

    return new Mot(out);
  }
}

// ReichOp: Create phasing patterns between two Mots
// Inspired by Reich's phasing technique - repeats both mots cyclically
class ReichOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];

    // Cycle through both sets with 1/4 note subdivision
    // This creates a phasing pattern when the cycle lengths differ
    for (const a of left.values) {
      out.push(carryKey(new Pip(a.step, a.timeScale / 4, a.tag), a));
    }
    for (const r of right.values) {
      out.push(carryKey(new Pip(r.step, r.timeScale / 4, r.tag), r));
    }

    return new Mot(out);
  }
}

// DotReich: Cog-style Reich operation with varied durations
// Applies phasing pattern with alternating durations (1/2, 1/4)
class DotReich {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];

    // Alternate durations: 1/2, 1/4 for left; 1, 1/2 for right
    const leftDurs = [2, 4];
    const rightDurs = [1, 2];

    for (let i = 0; i < left.values.length; i++) {
      const a = left.values[i];
      const dur = leftDurs[i % leftDurs.length];
      out.push(carryKey(new Pip(a.step, a.timeScale / dur, a.tag), a));
    }

    for (let i = 0; i < right.values.length; i++) {
      const r = right.values[i];
      const dur = rightDurs[i % rightDurs.length];
      out.push(carryKey(new Pip(r.step, r.timeScale / dur, r.tag), r));
    }

    return new Mot(out);
  }
}

// PaertOp: Tintinnabulation operator with octave equivalence and unison avoidance
// Snaps LHS steps to the nearest RHS step values (mod 7 for octave identity)
// RHS values represent triad tones - the T-voice avoids unisons/octaves with M-voice
// When the nearest triad tone would create a unison, moves to next-nearest (preferring downward)
// Example: [0,1,2,3] p [0,2,4] => [4,0,2,2] (0→4 down, 1→0, 2→2, 3→2)
// Example: [7,8,9,10] p [0,2,4] => [11,7,9,9] (octave equivalence maintained)
class PaertOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const input = requireMot(this.x.eval(env));
    const scaleDegrees = requireMot(this.y.eval(env));
    const out = [];

    // Extract scale degrees and normalize to [0,7) range
    const scale = scaleDegrees.values.map(p => {
      const s = Math.round(p.step);
      return ((s % 7) + 7) % 7; // normalize to [0,7)
    });

    if (scale.length === 0) {
      // No scale degrees provided, return input unchanged
      return input;
    }

    // Sort scale degrees for efficient nearest-neighbor search
    const sortedScale = [...new Set(scale)].sort((a, b) => a - b);

    for (const pip of input.values) {
      const inputStep = pip.step;
      const octave = Math.floor(inputStep / 7);
      const pitchClass = ((inputStep % 7) + 7) % 7;

      // Find nearest scale degree to pitchClass, avoiding unisons
      let nearestDegree = null;
      let minDist = Infinity;

      // First pass: find nearest that is NOT a unison
      for (const degree of sortedScale) {
        if (degree === pitchClass) continue; // skip unisons
        const dist = Math.abs(pitchClass - degree);
        if (dist < minDist) {
          minDist = dist;
          nearestDegree = degree;
        }
      }

      // If no non-unison degree found (e.g., scale has only one degree), try other octaves
      if (nearestDegree === null) {
        // Look for nearest degree in adjacent octaves, preferring downward
        const candidates = [];
        for (const degree of sortedScale) {
          // Try octave below
          candidates.push({ degree, octaveOffset: -1, dist: Math.abs(pitchClass - (degree + 7)) });
          // Try octave above
          candidates.push({ degree, octaveOffset: 1, dist: Math.abs(pitchClass - (degree - 7)) });
        }
        candidates.sort((a, b) => {
          if (a.dist !== b.dist) return a.dist - b.dist;
          return a.octaveOffset - b.octaveOffset; // prefer downward (-1 before 1)
        });
        if (candidates.length > 0) {
          nearestDegree = candidates[0].degree;
          // Apply octave offset for reconstruction
          const quantizedStep = (octave + candidates[0].octaveOffset) * 7 + nearestDegree;
          out.push(carryKey(new Pip(quantizedStep, pip.timeScale, pip.tag), pip));
          continue;
        }
        // Fallback: use original pitch if no alternatives found
        out.push(carryKey(new Pip(inputStep, pip.timeScale, pip.tag), pip));
        continue;
      }

      // Reconstruct quantized step with same octave
      const quantizedStep = octave * 7 + nearestDegree;
      out.push(carryKey(new Pip(quantizedStep, pip.timeScale, pip.tag), pip));
    }

    return new Mot(out);
  }
}

// Fold: concatenate mot with its reverse, transposed by RHS step
// [0,1,2] f [0] → [0,1,2,2,1,0]
// [4,5,6] f [2] → [4,5,6,8,7,6]
class FoldOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [...left.values];

    for (const r of right.values) {
      const reversed = [...left.values].reverse();
      for (const p of reversed) {
        out.push(carryKey(new Pip(p.step + r.step, p.timeScale * r.timeScale, p.tag), p, r.step));
      }
    }

    return new Mot(out);
  }
}

// Displace: prepend rest(s) to shift a mot forward in time
// [0,1,2] > [1] → [r, 0, 1, 2]  (displaced by 1 unit)
// [0,1,2] > [1/2] → [r | /2, 0, 1, 2]  (displaced by half a unit)
// [0,1,2] > [2] → [r | 2, 0, 1, 2]  (displaced by 2 units)
// Negative displacement removes time from the front (anticipation)
// [0,1,2] > [-1] → [1, 2]  (first pip dropped, like arriving early)
class DisplaceOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));

    if (right.values.length === 0) return left;

    // Sum all RHS pip steps to get total displacement amount
    // Use the first pip's step as the displacement value
    const dispPip = right.values[0];
    const amount = dispPip.step;

    if (amount === 0) return left;

    if (amount > 0) {
      // Positive: prepend a rest with timeScale = amount
      const restPip = new Pip(0, amount, 'r');
      return new Mot([restPip, ...left.values]);
    } else {
      // Negative: anticipation — trim from front by |amount| time units
      const trimAmount = Math.abs(amount);
      let trimmed = 0;
      let startIdx = 0;
      const values = left.values;

      for (let i = 0; i < values.length; i++) {
        const pipDur = values[i].timeScale;
        if (trimmed + pipDur <= trimAmount) {
          trimmed += pipDur;
          startIdx = i + 1;
        } else if (trimmed < trimAmount) {
          // Partial trim of this pip
          const remaining = pipDur - (trimAmount - trimmed);
          const partialPip = carryKey(new Pip(values[i].step, remaining, values[i].tag), values[i]);
          return new Mot([partialPip, ...values.slice(i + 1)]);
        } else {
          break;
        }
      }

      if (startIdx >= values.length) return new Mot([]);
      return new Mot(values.slice(startIdx));
    }
  }
}

// MotTimeScale: scale all pip timeScales in a mot by a factor
// [0,1,2] || [2] → [0 | 2, 1 | 2, 2 | 2]  (all durations doubled)
// [0,1,2] || [1/2] → [0 | /2, 1 | /2, 2 | /2]  (all durations halved)
class MotTimeScaleOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));

    if (right.values.length === 0) return left;

    // Use first pip's step as the scale factor (treating it as a multiplier)
    // If step is 0, use the timeScale from the pip (for pipe-only entries like [|2])
    const factorPip = right.values[0];
    let factor;
    if (factorPip.step === 0 && factorPip.timeScale !== 1) {
      // Pipe-only form: [|2] or [|/3] — use the timeScale directly as the factor
      factor = factorPip.timeScale;
    } else {
      factor = factorPip.step;
    }

    if (factor === 0) return left;
    if (factor === 1) return left;

    const out = left.values.map(pip =>
      carryKey(new Pip(pip.step, pip.timeScale * factor, pip.tag), pip)
    );
    return new Mot(out);
  }
}


// ---- key contexts: X k K ----
// A key context gives the notes of a figure their key. It lives on each pip as
// `key = { area, base, ctx }`: `area` is the key as the context wrote it, in the
// figure's own frame; `base` is how far the figure has been transposed since the
// context was attached; `ctx` names the application (so ties do not merge two
// notes that sit under different contexts). The interpreter only carries keys;
// a host (Golden, tools/key-lane.js) turns them into inflections.

// Give `out` the key of `src`, its frame moved by `delta` scale steps. Returns `out`.
function carryKey(out, src, delta = 0) {
  const k = src && src.key;
  if (k) out.key = delta ? { ...k, base: k.base + delta } : k;
  return out;
}

// True when two pips sound under the same key: neither has one, or both have
// the same context area at the same transposition.
function sameKey(a, b) {
  const x = a.key, y = b.key;
  if (x === y) return true;
  return !!x && !!y && x.ctx === y.ctx && x.area === y.area && x.base === y.base;
}

const KEY_NUMERALS = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii'];
const KEY_MAJOR = [0, 2, 4, 5, 7, 9, 11];
const KEY_HARMONIC_MINOR = [0, 2, 3, 5, 7, 8, 11];
const KEY_MELODIC_MINOR = [0, 2, 3, 5, 7, 9, 11];
const KEY_NATURAL_MINOR = [0, 2, 3, 5, 7, 8, 10];

// "V", "ii", "ii+", "ii-", "ii~", "bVI" -> a key area on that degree of the
// figure's frame, the same areas as the key lane's numerals. Throws on a bad one.
function parseKeyNumeral(text) {
  const m = /^([b#]?)([IViv]+)([+~-]?)$/.exec(text);
  const key = m ? KEY_NUMERALS.indexOf(m[2].toLowerCase()) : -1;
  const upper = m && m[2] === m[2].toUpperCase(), lower = m && m[2] === m[2].toLowerCase();
  if (!m || key < 0 || (!upper && !lower)) throw new Error(`Key context: "${text}" is not a key. Use Roman numerals: I, V, ii, ii+, ii-, ii~, bVI.`);
  if (upper && m[3]) throw new Error(`Key context: "${text}": +, - and ~ go with lower case only.`);
  const local = upper ? KEY_MAJOR : m[3] === '+' ? KEY_MELODIC_MINOR : m[3] === '-' ? KEY_NATURAL_MINOR : KEY_HARMONIC_MINOR;
  return { key, local, alter: m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0, name: text, ...(m[3] === '~' ? { dir: true } : {}) };
}

// A key path length must be a plain number: no random choices or names.
function resolveKeyTs(v) {
  if (typeof v === 'number') return v;
  if (v && typeof v === 'object' && v._frac && typeof v.num === 'number' && typeof v.den === 'number') return v.num / v.den;
  throw new Error('Key context: key lengths must be plain numbers.');
}

function keySpanDuration(ts) {
  const d = ts && typeof ts === 'object' && ts._frac ? ts.num / ts.den : Math.abs(ts);
  if (!(d > 0)) throw new Error('Key context: every key needs a positive length.');
  return d;
}

// X k K. K is `c` (chromatic), a path of Roman numerals, or a mot of degrees
// (major where the home scale has a major third above the degree, harmonic
// minor elsewhere, as in the key lane's mot form). Degrees count from the
// figure's own 0 and lengths are in its own time. A rest leaves that stretch
// to the enclosing context. The last key holds to the end of X. A note that
// already has a key keeps it: the innermost context wins.
class KeyOp {
  constructor(x, spec) {
    this.x = x;
    this.spec = spec; // { kind: 'chromatic' } | { kind: 'numerals', entries } | { kind: 'mot', expr }
  }

  spans(env) {
    if (this.spec.kind === 'chromatic') return [{ start: 0, area: { chromatic: true, name: 'c' } }];
    let entries;
    if (this.spec.kind === 'numerals') {
      entries = this.spec.entries;
    } else {
      const k = requireMot(this.spec.expr.eval(env));
      entries = k.values.map(p => {
        if (!(p instanceof Pip)) throw new Error('Key context: the key must be a flat mot of degrees, as in [0 | 4, 3 | 4].');
        if (p.tag === 'r') return { area: null, dur: keySpanDuration(p.timeScale) };
        if (p.tag || p.diad || !Number.isInteger(p.step)) throw new Error('Key context: keys are integer degrees or rests, as in [0 | 4, 3 | 4].');
        return { area: { key: p.step, rule: true, name: String(p.step) }, dur: keySpanDuration(p.timeScale) };
      });
    }
    if (!entries.length) throw new Error('Key context: the key is empty.');
    let t = 0;
    return entries.map(e => { const s = { start: t, area: e.area }; t += e.dur; return s; });
  }

  eval(env) {
    const mot = requireMot(this.x.eval(env));
    const spans = this.spans(env);
    const ctx = {};
    let t = 0, si = 0;
    const out = mot.values.map(p => {
      if (!(p instanceof Pip)) return p;
      const at = t;
      t += keyTime(p.timeScale);
      if (p.key || p.tag === 'r') return p;
      while (si + 1 < spans.length && spans[si + 1].start <= at + 1e-9) si++;
      const area = spans[si].area;
      if (!area) return p;
      const q = Object.assign(Object.create(Object.getPrototypeOf(p)), p);
      q.key = { area, base: 0, ctx };
      return q;
    });
    const res = new Mot(out, mot.rng_seed);
    res._rng = mot._rng;
    return res;
  }
}

function keyTime(ts) {
  return ts && typeof ts === 'object' && ts._frac ? Math.abs(ts.num / ts.den) : Math.abs(ts);
}
// ---- end key contexts ----

// DiadOp: the & operator for pip-level chords within a mot
// [0 & 4, 2 & 5] creates pips with multiple simultaneous steps
class DiadOp {
  constructor(left, right) {
    this.left = left;   // left value (Pip, Mot, etc.)
    this.right = right; // right value (Pip, Mot, etc.)
  }
}

// Subdivide postfix operator: divides all timescales by the length of the mot
// Example: [0,1,2]/ → [0|/3, 1|/3, 2|/3]
// Example: [[2,2]]/ → [2|/2, 2|/2]
class Subdivide {
  constructor(x) {
    this.x = x;
  }

  eval(env) {
    const mot = requireMot(this.x.eval(env));
    if (mot.values.length === 0) return new Mot([]);
    // Normalize by total duration (sum of timeScales), not element count, so the
    // mot occupies unit time even when pips carry non-unit timescales.
    const total = subdivideTotalDuration(mot.values);
    if (total === 0) return new Mot([]);
    const factor = 1 / total;
    const out = mot.values.map(pip => carryKey(new Pip(pip.step, pip.timeScale * factor, pip.tag), pip));
    return new Mot(out);
  }
}

// Total duration of a value list: a Pip contributes its timeScale, any other
// element (e.g. a nested mot) contributes one unit. Used by the trailing `/`
// subdivide so normalization is by occupied time, not element count.
function subdivideTotalDuration(values) {
  return values.reduce((s, v) => s + (v instanceof Pip ? v.timeScale : 1), 0);
}

// Helper function to subdivide a Mot or NestedMot directly
function subdivide(motOrNested) {
  if (motOrNested instanceof Mot) {
    if (motOrNested.values.length === 0) return new Mot([]);
    const total = subdivideTotalDuration(motOrNested.values);
    if (total === 0) return new Mot([]);
    const factor = 1 / total;
    const out = motOrNested.values.map(pip => {
      if (pip instanceof Pip) {
        return carryKey(new Pip(pip.step, pip.timeScale * factor, pip.tag), pip);
      }
      return pip;
    });
    return new Mot(out);
  }
  if (motOrNested instanceof NestedMot) {
    if (motOrNested.values.length === 0) return new NestedMot([]);
    const total = subdivideTotalDuration(motOrNested.values);
    if (total === 0) return new NestedMot([]);
    const factor = 1 / total;
    const out = motOrNested.values.map(v => {
      if (v instanceof Pip) {
        return carryKey(new Pip(v.step, v.timeScale * factor, v.tag), v);
      }
      return v;
    });
    return new NestedMot(out);
  }
  return motOrNested;
}

class TieOp {
  constructor(x) {
    this.x = x;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const values = left.values;
    if (values.length === 0) return new Mot([]);
    const out = [];
    let acc = values[0];
    for (let i = 1; i < values.length; i++) {
      const cur = values[i];
      if (acc.step === cur.step && acc.tag === cur.tag && sameKey(acc, cur)) {
        // merge durations (sum timeScales)
        acc = carryKey(new Pip(acc.step, acc.timeScale + cur.timeScale, acc.tag), acc);
      } else {
        out.push(acc);
        acc = cur;
      }
    }
    out.push(acc);
    return new Mot(out);
  }
}

class DotTie {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const values = left.values;
    if (values.length === 0) return new Mot([]);
    const out = [];
    let i = 0;
    while (i < values.length) {
      let acc = values[i];
      let j = i;
      // attempt to merge forward while mask allows and steps/tags equal
      while (j + 1 < values.length) {
        const mask = right.values[j % right.values.length];
        const next = values[j + 1];
        if (mask.step !== 0 && acc.step === next.step && acc.tag === next.tag && sameKey(acc, next)) {
          acc = carryKey(new Pip(acc.step, acc.timeScale + next.timeScale, acc.tag), acc);
          j++;
        } else {
          break;
        }
      }
      out.push(acc);
      i = j + 1;
    }
    return new Mot(out);
  }
}

class ConstraintOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    const m = right.values.length;
    if (m === 0) return left;
    for (let i = 0; i < left.values.length; i++) {
      const a = left.values[i];
      const r = right.values[i % m];
      // keep when r.step != 0
      const omit = r.step === 0;
      if (!omit) {
        out.push(carryKey(new Pip(a.step, a.timeScale * r.timeScale, a.tag), a));
      }
    }
    return new Mot(out);
  }
}

class DotConstraint extends ConstraintOp { }

function requireMot(value) {
  if (!(value instanceof Mot) && !(value instanceof NestedMot) && !(value instanceof NestedMotExpr)) {
    throw new Error('Mot required!');
  }
  return value;
}

// Generators and records for one run. A run is one crux_interp or crux_env.
// Under a run seed (golden.CRUX_SEED) all open and frozen choices share one
// generator, so two mots do not start from the same state and pick alike.
// With no run seed they use Math.random. `draws` counts open and frozen
// draws (result.random). `frozen` holds the choice of each `{...}$` curly,
// `seq` the generator of each `{...}?name` curly, `records` the choices of
// each locked binding. Made new at the start of each run, and when the run
// seed changes.
let _run = null;
function resetRunRng() {
  _run = { seed: golden.CRUX_SEED, rng: null, draws: 0, frozen: new Map(), seq: new Map(), records: new Map() };
}
function runState() {
  if (!_run || _run.seed !== golden.CRUX_SEED) resetRunRng();
  return _run;
}
function runRng() {
  if (golden.CRUX_SEED == null) return null;
  const r = runState();
  return r.rng || (r.rng = createSeededRng(golden.CRUX_SEED));
}

// Flavors of a curly, from its suffix:
//   {0, 1}        open: chosen at each evaluation, from the run
//   {0, 1}?name   seeded: chosen at each evaluation, a sequence set by the seed
//   {0, 1}$       frozen: chosen at the first evaluation in a run, from the run
//   {0, 1}$name   frozen-seeded: chosen from the seed, the same every time
// A curly with a seed and no mode (built in code) is frozen-seeded.

// The curly's own generator for a seeded flavor, else null. warm: stepped by
// the source positions of the curly, so two curlies with one seed can differ.
// A `?name` curly keeps its generator for the run.
function curlyRng(value, warm) {
  if (value.seed == null) return null;
  const make = () => {
    const local = createSeededRng(value.seed);
    if (warm) warmUpRng(local, computeWarmupStepsForRandNum(value));
    local.curly = true;
    return local;
  };
  if (value.seedMode !== 'seeded') return make();
  const r = runState();
  if (!r.seq.has(value)) r.seq.set(value, make());
  return r.seq.get(value);
}

// Locked names. A choice is recorded by the innermost locked name being
// evaluated. The first use of the name in a run records its choices in
// order. Each later use replays them. When a use asks for more choices than
// the record has, new ones are made and added.
let _lockStack = [];
function enterLock(binding) {
  if (!binding || !binding.locked) return () => {};
  const r = runState();
  let choices = r.records.get(binding);
  if (!choices) r.records.set(binding, choices = []);
  _lockStack.push({ choices, cursor: 0 });
  return () => { _lockStack.pop(); };
}
function withLock(binding, fn) {
  const leave = enterLock(binding);
  try { return fn(); } finally { leave(); }
}

// Choose an index in [0, n) for one evaluation of a curly. gen is the
// curly's own generator (curlyRng), rng the generator of the enclosing mot.
function chooseIndex(value, gen, rng, n) {
  const frame = _lockStack[_lockStack.length - 1];
  if (frame && frame.cursor < frame.choices.length) return frame.choices[frame.cursor++] % n;
  const idx = drawIndex(value, gen, rng, n);
  if (frame) { frame.choices.push(idx); frame.cursor = frame.choices.length; }
  return idx;
}
function drawIndex(value, gen, rng, n) {
  if (gen) return Math.floor(gen() * n);
  if (value.seedMode === 'frozen') {
    const r = runState();
    if (r.frozen.has(value)) return r.frozen.get(value) % n;
    const idx = drawRunIndex(rng, n);
    r.frozen.set(value, idx);
    return idx;
  }
  return drawRunIndex(rng, n);
}
function drawRunIndex(rng, n) {
  // A curly inside a seeded curly draws from that curly's generator.
  if (!rng.curly) runState().draws++;
  return Math.floor(rng() * n);
}

// Set a curly's seed and flavor from its parsed suffix (seedSuffix).
function applySeedSuffix(obj, seedOpt) {
  if (!seedOpt || !seedOpt.children || seedOpt.children.length === 0) return;
  const { mode, seed } = seedOpt.children[0].parse();
  obj.seed = seed;
  obj.seedMode = mode;
}

// Deterministic RNG factory (xorshift32 over a hashed seed)
function createSeededRng(seed) {
  let state = hashSeedTo32Bit(seed);
  if (state === 0) state = 0x1; // avoid zero state
  return function rng() {
    // xorshift32
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    // Convert to [0,1)
    return ((state >>> 0) / 0x100000000);
  };
}

function hashSeedTo32Bit(seed) {
  const s = String(seed);
  let h = 2166136261 >>> 0; // FNV-1a 32-bit
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function warmUpRng(rng, steps) {
  for (let i = 0; i < steps; i++) rng();
}

function computeWarmupStepsForRandNum(value) {
  let posSalt = 0;
  if (value && typeof value === 'object') {
    // RandomRange has startPos/endPos when numeric endpoints came from source
    if ('startPos' in value && typeof value.startPos === 'number') posSalt ^= value.startPos | 0;
    if ('endPos' in value && typeof value.endPos === 'number') posSalt ^= value.endPos | 0;
    // RandomChoice may carry positions array
    if (Array.isArray(value.positions)) {
      for (const p of value.positions) if (typeof p === 'number') posSalt ^= p | 0;
    }
  }
  // Seed is already a 32-bit number (via stringToSeed), but defend just in case
  const seedNum = (typeof value.seed === 'number') ? value.seed : hashSeedTo32Bit(value.seed ?? 0);
  // Mix seed with position salt to get a small step count in [1..256]
  const mixed = (seedNum ^ posSalt) >>> 0;
  return (mixed & 0xff) + 1;
}

class Ref {
  constructor(name, pos = null) {
    this.name = name;
    this.pos = pos; // source offset of the name (used by crux_trace)
  }

  eval(env) {
    if (!env.has(this.name)) {
      throw new Error('undeclared identifier: ' + this.name);
    }
    const binding = env.get(this.name);
    // If it's a macro binding, evaluate the stored expression
    if (binding instanceof MacroBinding) {
      return withLock(binding, () => binding.expr.eval(env));
    }
    return binding;
  }
}

// Identifier used in a numeric position (range endpoint, arithmetic).
// The binding must evaluate to exactly one pip; its step is the value.
class NumRef {
  constructor(name) {
    this.name = name;
  }

  eval(env) {
    if (!env || !env.has(this.name)) {
      throw new Error('undeclared identifier: ' + this.name);
    }
    let value = env.get(this.name);
    if (value instanceof MacroBinding) {
      const binding = value;
      value = withLock(binding, () => binding.expr.eval(env));
    }
    if (typeof value === 'number') return value;
    if (value && typeof value.eval === 'function' && !(value instanceof Mot)) {
      value = value.eval(env);
    }
    if (value instanceof Mot) {
      const pips = value.eval(env).values;
      if (pips.length === 1 && pips[0] instanceof Pip && typeof pips[0].step === 'number') {
        return pips[0].step;
      }
    }
    const err = new Error(`'${this.name}' must be a single number to be used here`);
    err.notSingleNumber = true;
    throw err;
  }
}

// True when an arithmetic node refers to a name (NumRef) anywhere.
function arithUsesName(node) {
  if (node instanceof NumRef) return true;
  if (node && typeof node === 'object' && 'left' in node && 'right' in node) {
    return arithUsesName(node.left) || arithUsesName(node.right);
  }
  return false;
}

class MemberAccess {
  constructor(objName, propName) {
    this.objName = objName;
    this.propName = propName;
  }

  eval(env) {
    if (!env.has(this.objName)) {
      throw new Error('undeclared identifier: ' + this.objName);
    }
    let obj = env.get(this.objName);

    // Handle MacroBinding - evaluate the stored expression first
    if (obj instanceof MacroBinding) {
      const binding = obj;
      obj = withLock(binding, () => binding.expr.eval(env));
    }

    // Handle .length property
    if (this.propName === 'length') {
      // If it's a Mot, return the number of pips after evaluation
      if (obj instanceof Mot) {
        const evaluated = obj.eval(env);
        return evaluated.values.length;
      }
      throw new Error(`Property 'length' not supported on ${this.objName}`);
    }

    throw new Error(`Unknown property: ${this.propName}`);
  }
}

// Arithmetic expression nodes
class ArithAdd {
  constructor(left, right) {
    this.left = left;
    this.right = right;
  }
  eval(env) {
    return this.left.eval(env) + this.right.eval(env);
  }
}

class ArithSub {
  constructor(left, right) {
    this.left = left;
    this.right = right;
  }
  eval(env) {
    return this.left.eval(env) - this.right.eval(env);
  }
}

class ArithMul {
  constructor(left, right) {
    this.left = left;
    this.right = right;
  }
  eval(env) {
    return this.left.eval(env) * this.right.eval(env);
  }
}

class ArithDiv {
  constructor(left, right) {
    this.left = left;
    this.right = right;
  }
  eval(env) {
    const denominator = this.right.eval(env);
    if (denominator === 0) throw new Error('Division by zero');
    return this.left.eval(env) / denominator;
  }
}

class ArithNumber {
  constructor(value) {
    this.value = value;
  }
  eval(env) {
    return this.value;
  }
}

class Range {
  constructor(start, end, startPos = null, endPos = null, via = [], viaPos = []) {
    this.start = start;
    this.end = end;
    // Source indices of numeric endpoints when available
    this.startPos = startPos;
    this.endPos = endPos;
    // Points between start and end in a chained range [a -> b -> c]
    this.via = via;
    this.viaPos = viaPos;
  }

  // Source indices of every written point, in order: start, via..., end
  pointPositions() {
    return [this.startPos, ...this.viaPos, this.endPos].filter(p => typeof p === 'number');
  }

  // expands to a sequence of integer steps inclusive
  expandToPips(rng = Math.random, env = null) {
    if (this.via.length > 0) return this.expandChainToPips(rng, env);
    const result = [];
    const start = resolveRandNumToNumber(this.start, rng, env);
    const end = resolveRandNumToNumber(this.end, rng, env);
    const step = start <= end ? 1 : -1;
    // Use startPos for all pips in the range (they're generated from this source location)
    const pos = this.startPos;
    for (let n = start; step > 0 ? n <= end : n >= end; n += step) {
      result.push(new Pip(n, 1, null, pos));
    }
    return result;
  }

  // A chain plays every written point and fills the whole steps strictly
  // between neighbours. A note equal to the one before it is not repeated,
  // so [0 -> 0 -> 0] is [0] and [0 -> 2 -> 2 -> 0] is [0, 1, 2, 1, 0].
  // A written point keeps its own source position; fill notes take the
  // position of the point they leave.
  expandChainToPips(rng = Math.random, env = null) {
    return this.chainPips(rng, env).pips;
  }

  // Also returns, for each written point, the index of the pip that sounds
  // it. A point merged into the note before it maps to that note.
  chainPips(rng = Math.random, env = null) {
    const values = [this.start, ...this.via, this.end].map(v => resolveRandNumToNumber(v, rng, env));
    const positions = [this.startPos, ...this.viaPos, this.endPos];
    const result = [];
    const points = [];
    const emit = (n, pos) => {
      if (result.length > 0 && result[result.length - 1].step === n) return;
      result.push(new Pip(n, 1, null, pos));
    };
    for (let i = 0; i < values.length - 1; i++) {
      const a = values[i];
      const b = values[i + 1];
      const pos = positions[i];
      emit(a, pos);
      points.push(result.length - 1);
      if (b > a) {
        for (let n = Math.floor(a) + 1; n < b; n++) emit(n, pos);
      } else if (b < a) {
        for (let n = Math.ceil(a) - 1; n > b; n--) emit(n, pos);
      }
    }
    emit(values[values.length - 1], positions[positions.length - 1]);
    points.push(result.length - 1);
    return { pips: result, points };
  }
}

class RandomRange {
  constructor(start, end, startPos = null, endPos = null) {
    this.start = start;
    this.end = end;
    this.seed = null;
    // Source indices of endpoints inside {a -> b} when numeric
    this.startPos = startPos;
    this.endPos = endPos;
  }
}

class RandomChoice {
  constructor(options, positions = null) {
    this.options = options; // array of numbers
    this.seed = null;
    // Optional source indices for each numeric option when parsed from CurlyBody_list
    this.positions = Array.isArray(positions) ? positions : null;
  }
}

// Random choice among references to previously assigned mots.
// At evaluation, pick one reference uniformly, resolve its Mot from env, and expand.
class RandomRefChoice {
  constructor(refs) {
    this.refs = refs; // array of Ref
    this.seed = null;
  }
}

// Random choice among member access expressions (e.g., {p.length, q.length})
// At evaluation, pick one member access uniformly and evaluate it to get a number.
class RandomMemberChoice {
  constructor(members) {
    this.members = members; // array of MemberAccess
    this.seed = null;
  }
}

// A pip whose step is chosen from a Curly (RandomRange or RandomChoice)
// and then paired with a fixed timeScale
class RandomPip {
  constructor(randnum, timeScale = 1) {
    this.randnum = randnum; // RandomRange | RandomChoice { seed? }
    // timeScale can be a number or an op spec { kind:'mul'|'div', rhs:number|RandNum }
    this.timeScale = timeScale;
  }

  toString() {
    // Render as the resolved step with its timeScale; since evaluation resolves it,
    // this method is used only if someone prints before eval. Fall back to step=0.
    const ts = Math.abs(this.timeScale);
    if (ts === 1) {
      return String(0);
    }
    const inv = 1 / ts;
    const invRounded = Math.round(inv);
    const isInvInt = Math.abs(inv - invRounded) < 1e-10 && invRounded !== 0;
    if (isInvInt) {
      return `0/${invRounded}`;
    }
    const tsStr = Number.isInteger(ts) ? String(ts) : String(+ts.toFixed(6)).replace(/\.0+$/, '');
    return `0*${tsStr}`;
  }
}

// Choose one of several fully specified pip-like values (already Pip/RangePipe/etc.)
class RandomPipChoiceFromPips {
  constructor(options) {
    this.options = options; // array of Pip-like nodes
    this.seed = null;
    this.extraTs = null; // optional extra timescale to apply after selection
  }

  toString() {
    // Non-evaluated form: print as a generic random pip
    return '{pip}';
  }
}

// A deferred range + pipe scaling that expands during evaluation
class RangePipe {
  constructor(range, op) {
    this.range = range;        // Range
    this.op = op;              // { kind:'mul', factor:number } | { kind:'div', rhs:number|RandNum }
  }

  toString() {
    // Non-critical representation
    return '[range|ts]';
  }
}
class PadValue {
  constructor(inner) {
    this.inner = inner; // Value node to repeat as needed
  }
}

class RepeatPip {
  constructor(value, count) {
    this.value = value; // Value node to repeat (Pip, Range, etc.)
    this.count = count; // number or RandNum (RandomRange | RandomChoice)
  }
}

function resolveRandNumToNumber(value, rng, env = null) {
  if (typeof value === 'number') return value;
  if (value instanceof NumRef) {
    if (!env) throw new Error('Environment required to evaluate ' + value.name);
    return value.eval(env);
  }
  if (value instanceof MemberAccess) {
    if (!env) throw new Error('Environment required to evaluate member access');
    return value.eval(env);
  }
  // Handle arithmetic expression nodes
  if (value instanceof ArithAdd || value instanceof ArithSub ||
      value instanceof ArithMul || value instanceof ArithDiv) {
    if (!env) throw new Error('Environment required to evaluate arithmetic expression');
    return value.eval(env);
  }
  if (value instanceof RandomRange) {
    const gen = curlyRng(value, true);
    const start = resolveRandNumToNumber(value.start, gen || rng, env);
    const end = resolveRandNumToNumber(value.end, gen || rng, env);
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    return chooseIndex(value, gen, rng, Math.floor(hi - lo + 1)) + lo;
  }
  if (value instanceof RandomChoice) {
    if (value.options.length === 0) throw new Error('empty random choice');
    const idx = chooseIndex(value, curlyRng(value, true), rng, value.options.length);
    return value.options[idx];
  }
  if (value instanceof RandomMemberChoice) {
    if (!env) throw new Error('Environment required to evaluate member choice');
    if (value.members.length === 0) throw new Error('empty member choice');
    const idx = chooseIndex(value, curlyRng(value, true), rng, value.members.length);
    return value.members[idx].eval(env);
  }
  throw new Error('Unsupported RandNum');
}

// Seed helpers for IDE-side annotation
function formatSeed4(seed) {
  // Ensure 4 lowercase hex chars
  const s = String(seed).toLowerCase().replace(/[^0-9a-f]/g, '');
  const padded = (s + '0000').slice(0, 4);
  return padded;
}

function generateSeed4() {
  const n = Math.floor(Math.random() * 0x10000);
  return n.toString(16).padStart(4, '0');
}

// Collect seeds from a parsed AST (Prog or any node)
function collectCurlySeedsFromAst(root) {
  const seeds = [];
  const visited = new Set();
  const visit = (node) => {
    if (node == null) return;
    if (typeof node !== 'object') return;
    if (visited.has(node)) return;
    visited.add(node);
    if (node instanceof RandomRange || node instanceof RandomChoice || node instanceof RandomRefChoice || node instanceof RandomPipChoiceFromPips) {
      if (node.seed != null) seeds.push(formatSeed4(node.seed));
    }
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    for (const key of Object.keys(node)) {
      visit(node[key]);
    }
  };
  visit(root);
  return seeds;
}

function collectCurlySeedsFromSource(input) {
  const prog = parse(input);
  return collectCurlySeedsFromAst(prog);
}

// Give every curly that lacks a seed a 4-hex seed and keep its flavor: an
// open curly `{...}` becomes seeded `{...}?hhhh`, a frozen `{...}$` becomes
// frozen-seeded `{...}$hhhh`. A curly that has a seed is left as it is.
function rewriteCurlySeeds(input, seedProvider = generateSeed4) {
  const lines = input.split(/\r?\n/);
  const out = [];
  // Group 1: a bare `$`. Otherwise the curly must have no suffix at all.
  const pattern = /\{[^{}]*\}(?:(\s*\$)(?![0-9A-Za-z_])|(?!\s*\$|\s*\?[0-9A-Za-z_]))/g;
  const seedOne = (m, bare) => bare ? m + seedProvider() : m + '?' + seedProvider();
  for (const line of lines) {
    const idx = line.indexOf('//');
    if (idx === -1) {
      out.push(line.replace(pattern, seedOne));
    } else {
      const code = line.slice(0, idx);
      const comment = line.slice(idx);
      out.push(code.replace(pattern, seedOne) + comment);
    }
  }
  return out.join('\n');
}

class Pip {
  constructor(step, timeScale = 1, tag = null, sourcePos = null) {
    this.step = step;
    this.timeScale = timeScale;
    this.tag = tag; // string label for special tokens (e.g., 'x', 'r')
    this.sourcePos = sourcePos; // character position in source (for UI tracking)
    this.diad = null; // array of additional simultaneous steps (for & chords), or null
  }

  // Create a clone of this pip with a new diad array
  withDiad(extraSteps) {
    const p = carryKey(new Pip(this.step, this.timeScale, this.tag, this.sourcePos), this);
    p.diad = extraSteps;
    return p;
  }

  // Get all steps (primary + diad steps) as an array
  allSteps() {
    if (!this.diad) return [this.step];
    return [this.step, ...this.diad];
  }

  mul(that) {
    const combinedTag = this.tag ?? that.tag ?? null;
    const out = new Pip(this.step + that.step, this.timeScale * that.timeScale, combinedTag, this.sourcePos);
    // A key context moves with its figure (the left side): the right side's step
    // transposes it. A context on the right side (a transposition path) stays put.
    if (this.key) carryKey(out, this, that.step); else if (that.key) carryKey(out, that);
    // Propagate diad: add that.step to each diad voice independently
    if (this.diad || that.diad) {
      const leftSteps = this.allSteps();
      const rightSteps = that.allSteps();
      // If both have diads, combine them element-wise (pad shorter with primary step)
      if (this.diad && that.diad) {
        const maxLen = Math.max(leftSteps.length, rightSteps.length);
        const combined = [];
        for (let i = 0; i < maxLen; i++) {
          const ls = i < leftSteps.length ? leftSteps[i] : leftSteps[0];
          const rs = i < rightSteps.length ? rightSteps[i] : rightSteps[0];
          combined.push(ls + rs);
        }
        out.step = combined[0];
        out.diad = combined.length > 1 ? combined.slice(1) : null;
      } else if (this.diad) {
        // Only left has diad: add that.step to each
        out.diad = this.diad.map(s => s + that.step);
      } else {
        // Only right has diad: add this.step to each
        out.diad = that.diad.map(s => this.step + s);
      }
    }
    return out;
  }

  expand(that) {
    const combinedTag = this.tag ?? that.tag ?? null;
    const out = new Pip(this.step * that.step, this.timeScale * that.timeScale, combinedTag, this.sourcePos);
    carryKey(out, this.key ? this : that);
    // Propagate diad: multiply each diad voice independently
    if (this.diad || that.diad) {
      const leftSteps = this.allSteps();
      const rightSteps = that.allSteps();
      if (this.diad && that.diad) {
        const maxLen = Math.max(leftSteps.length, rightSteps.length);
        const combined = [];
        for (let i = 0; i < maxLen; i++) {
          const ls = i < leftSteps.length ? leftSteps[i] : leftSteps[0];
          const rs = i < rightSteps.length ? rightSteps[i] : rightSteps[0];
          combined.push(ls * rs);
        }
        out.step = combined[0];
        out.diad = combined.length > 1 ? combined.slice(1) : null;
      } else if (this.diad) {
        out.diad = this.diad.map(s => s * that.step);
      } else {
        out.diad = that.diad.map(s => this.step * s);
      }
    }
    return out;
  }

  toString() {
    const tag_str = this.tag ? `${this.tag}` : '';
    let step_str;
    if (this.tag == 'r') {
      step_str = tag_str;
    } else {
      step_str = `${this.step}`;
    }
    // Append diad steps with &
    if (this.diad && this.diad.length > 0) {
      step_str = step_str + this.diad.map(s => ` & ${s}`).join('');
    }
    let ts = this.timeScale;
    // Handle unresolved fractional timeScales
    if (ts && typeof ts === 'object' && ts._frac) {
      return `${step_str} | ${ts.num}/${ts.den}`;
    }
    ts = Math.abs(ts);
    if (ts === 1) {
      return `${step_str}`;
    }
    // Prefer division form when ts is (approximately) 1/n
    const inv = 1 / ts;
    const invRounded = Math.round(inv);
    const isInvInt = Math.abs(inv - invRounded) < 1e-10 && invRounded !== 0;
    if (isInvInt) {
      return `${step_str} | /${invRounded}`;
    }
    // Fallback to pipe form
    const tsStr = Number.isInteger(ts) ? String(ts) : String(+ts.toFixed(6)).replace(/\.0+$/, '');
    return `${step_str} | ${tsStr}`;
  }

  hasTag(tag) {
    return this.tag === tag;
  }
}


// ---- At-index: X @ [@i op arg, @a..b op arg ...] ----
// Each entry applies ordinary operators to a target: the pip at an index, or
// the pips of an inclusive range, as one mot. The result takes the place of
// the target. Indices are positions in the original mot.

// Start offset of the AtTarget that the entry being parsed may hold; any other
// AtTarget is refused at parse time.
let _atEntryTargetStart = -1;

// Targets of the entries being evaluated, innermost last.
const _atTargets = [];

// Errors found while parsing an entry, with the line and column, as Ohm gives them.
function atEntryError(node, message) {
  let where = '';
  try {
    const lc = node.source.getLineAndColumn();
    where = `Line ${lc.lineNum}, col ${lc.colNum}: `;
  } catch (e) { /* no position */ }
  return new Error(where + message);
}

// Trace hook. Pips that come out of an entry are new pips to the trace
// (src/fold/trace.js), as the pips of the 3.x `@` were: drop any trace origin
// (pips made by Pip.mul keep the left pip's origin under trace), so that the
// `@` frame is the only frame an entry adds. No effect outside a trace.
function freshAtPip(p) {
  if (!p || !p.origin) return p;
  const q = Object.assign(Object.create(Object.getPrototypeOf(p)), p);
  delete q.origin;
  return q;
}

// The leftmost operand of an entry: evaluates to the target mot.
class AtTarget {
  constructor(first, last, text) {
    this.first = first;
    this.last = last;
    this.text = text;
  }

  eval(env) {
    const t = _atTargets[_atTargets.length - 1];
    if (!t) throw new Error(`"${this.text}" can only start an at-index entry, as in X @ [${this.text} * 2].`);
    return t;
  }
}

// The right side of `X @ [...]`. Entries: { first, last, expr, text }.
class AtIndexMot {
  constructor(entries) {
    this.entries = entries;
  }

  eval(env) {
    // AtIndexMot doesn't evaluate directly - it's consumed by AtIndexOp
    // But if evaluated standalone, return a placeholder Mot
    return new Mot([]);
  }
}

// AtIndexOp: the `@` binary operator.
// - A negative end counts from the back of the original mot. A range is cut
//   at the ends of the mot; an entry wholly outside it is skipped.
// - first after last (after negative ends are resolved) is an error, and so
//   are two entries that share a pip.
// - Entries are evaluated from the highest index down, so that a change of
//   length does not move the others, and random draws come in the 3.x order.
// - An entry whose result is empty removes its target.
class AtIndexOp {
  constructor(x, y) {
    this.x = x; // LHS mot
    this.y = y; // RHS AtIndexMot
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    if (!(this.y instanceof AtIndexMot)) {
      throw new Error('@ operator requires [@index operator value, ...] on the right side, as in X @ [@1 * 2]');
    }
    const n = left.values.length;
    const spans = [];
    for (const e of this.y.entries) {
      let a = e.first < 0 ? n + e.first : e.first;
      let b = e.last < 0 ? n + e.last : e.last;
      if (a > b) throw new Error(`at-index entry "${e.text}": the first index comes after the last (mot of ${n} pips).`);
      a = Math.max(a, 0);
      b = Math.min(b, n - 1);
      if (a > b) continue;
      spans.push({ a, b, e });
    }
    spans.sort((p, q) => p.a - q.a);
    for (let i = 1; i < spans.length; i++) {
      if (spans[i].a <= spans[i - 1].b) {
        throw new Error(`at-index entries "${spans[i - 1].e.text}" and "${spans[i].e.text}" both change pip ${spans[i].a}.`);
      }
    }
    const values = [...left.values];
    for (let i = spans.length - 1; i >= 0; i--) {
      const { a, b, e } = spans[i];
      const target = new Mot(left.values.slice(a, b + 1), left.rng_seed);
      target._rng = left._rng;
      _atTargets.push(target);
      let out;
      try {
        out = requireMot(e.expr.eval(env));
      } finally {
        _atTargets.pop();
      }
      values.splice(a, b - a + 1, ...out.values.map(freshAtPip));
    }
    return new Mot(values);
  }
}

class Mot {
  constructor(values, rng_seed = null) {
    this.values = values;
    // Deterministic RNG seed (number|string|null). If null, use Math.random.
    this.rng_seed = rng_seed;
    this._rng = null; // lazily initialized RNG function when seed provided
  }

  eval(env) {
    const resolved = [];
    // Determine RNG: the mot's own seed, else the generator all mots share
    // under the run seed (runRng), else Math.random.
    if (this.rng_seed != null) {
      if (this._rng == null) this._rng = createSeededRng(this.rng_seed);
    } else {
      this._rng = runRng();
    }
    const rng = this._rng || Math.random;

    for (const value of this.values) {
      if (value instanceof Pip) {
        // Resolve random timeScale if present
        let ts = value.timeScale;
        const isRandNum = ts instanceof RandomRange || ts instanceof RandomChoice || ts instanceof MemberAccess ||
                          ts instanceof ArithAdd || ts instanceof ArithSub || ts instanceof ArithMul || ts instanceof ArithDiv;
        if (isRandNum) {
          ts = resolveRandNumToNumber(ts, rng, env);
        } else if (ts && typeof ts === 'object' && ts._frac) {
          // Handle fractional timeScales with random components
          const numIsRandNum = ts.num instanceof RandomRange || ts.num instanceof RandomChoice || ts.num instanceof MemberAccess ||
                               ts.num instanceof ArithAdd || ts.num instanceof ArithSub || ts.num instanceof ArithMul || ts.num instanceof ArithDiv;
          const denIsRandNum = ts.den instanceof RandomRange || ts.den instanceof RandomChoice || ts.den instanceof MemberAccess ||
                               ts.den instanceof ArithAdd || ts.den instanceof ArithSub || ts.den instanceof ArithMul || ts.den instanceof ArithDiv;
          const num = numIsRandNum ? resolveRandNumToNumber(ts.num, rng, env) : ts.num;
          const den = denIsRandNum ? resolveRandNumToNumber(ts.den, rng, env) : ts.den;
          ts = num / den;
        }
        // Resolve a computed step, e.g. [(P - 1)] or [p.length]
        let step = value.step;
        if (step instanceof NumRef || step instanceof MemberAccess ||
            step instanceof ArithAdd || step instanceof ArithSub ||
            step instanceof ArithMul || step instanceof ArithDiv) {
          step = resolveRandNumToNumber(step, rng, env);
        }
        if (step !== value.step) {
          const np = carryKey(new Pip(step, ts, value.tag, value.sourcePos), value);
          np.diad = value.diad;
          resolved.push(np);
        } else if (ts !== value.timeScale) {
          const np = carryKey(new Pip(value.step, ts, value.tag), value);
          resolved.push(np);
        } else {
          resolved.push(value);
        }
      } else if (value instanceof Range) {
        const pips = value.expandToPips(rng, env);
        for (const p of pips) { resolved.push(p); }
      } else if (value instanceof PadValue) {
        // In fan contexts, ignore padding semantics by resolving the inner value as-is
        const inner = value.inner;
        const mv = new Mot([inner]).eval(env);
        for (const p of mv.values) { resolved.push(p); }
      } else if (value instanceof RepeatPip) {
        // Pip-level repetition: expand the value N times
        const countRaw = value.count;
        const count = Math.max(0, Math.trunc(resolveRandNumToNumber(countRaw, rng, env)));
        for (let i = 0; i < count; i++) {
          // Evaluate the inner value and clone results
          const innerMot = new Mot([value.value]).eval(env);
          for (const p of innerMot.values) {
            resolved.push(p);
          }
        }
      } else if (value instanceof RandomPip) {
        // Resolve the step from the contained randnum using its seed if present
        const step = resolveRandNumToNumber(value.randnum, rng, env);
        let ts = 1;
        const spec = value.timeScale;
        if (typeof spec === 'number') {
          ts = spec;
        } else if (spec instanceof RandomRange || spec instanceof RandomChoice || spec instanceof MemberAccess ||
                   spec instanceof ArithAdd || spec instanceof ArithSub || spec instanceof ArithMul || spec instanceof ArithDiv) {
          // Direct RandomRange/RandomChoice/MemberAccess/ArithExpr as timescale
          ts = resolveRandNumToNumber(spec, rng, env);
        } else if (spec && typeof spec === 'object') {
          const rhsRaw = spec.rhs;
          const rhsVal = typeof rhsRaw === 'number' ? rhsRaw : resolveRandNumToNumber(rhsRaw, rng, env);
          if (spec.kind === 'mul') ts = rhsVal;
          else if (spec.kind === 'div') ts = 1 / rhsVal;
          else ts = 1;
        }
        // Get position from the randnum
        const pos = value.randnum.startPos || (value.randnum.positions && value.randnum.positions[0]) || null;
        const np = new Pip(step, ts, null, pos);
        resolved.push(np);
      } else if (value instanceof RandomPipChoiceFromPips) {
        // Choose an option using seed if present
        const idx = chooseIndex(value, curlyRng(value, false), rng, value.options.length);
        const chosen = value.options[idx];
        // Evaluate the chosen node in the same pipeline as other values
        // First, lift chosen into a Mot for reuse of existing logic
        const chosenMot = new Mot([chosen]);
        const evaluated = chosenMot.eval(env); // resolves ranges/randoms/etc
        for (const p of evaluated.values) {
          // Apply extraTs if present
          let ts = p.timeScale;
          const extra = value.extraTs;
          if (extra != null) {
            if (typeof extra === 'number') {
              ts = ts * extra;
            } else if (extra && typeof extra === 'object') {
              const rhsRaw = extra.rhs;
              const rhsVal = typeof rhsRaw === 'number' ? rhsRaw : resolveRandNumToNumber(rhsRaw, rng);
              if (extra.kind === 'mul') ts = ts * rhsVal;
              else if (extra.kind === 'div') ts = ts * (1 / rhsVal);
            }
          }
          const np = carryKey(new Pip(p.step, ts, p.tag), p);
          resolved.push(np);
        }
      } else if (value instanceof Ref) {
        // Inline referenced motif values inside a Mot list
        const mv = requireMot(value.eval(env));
        for (const p of mv.values) { resolved.push(p); }
      } else if (value instanceof RangePipe) {
        // Expand range and apply scaling per element
        const expanded = value.range.expandToPips(rng, env);
        if (value.op.kind === 'mul') {
          for (const p of expanded) { const np = new Pip(p.step, p.timeScale * value.op.factor); resolved.push(np); }
        } else {
          // div by number or RandNum
          const denom = typeof value.op.rhs === 'number' ? value.op.rhs : resolveRandNumToNumber(value.op.rhs, rng, env);
          for (const p of expanded) { const np = new Pip(p.step, p.timeScale * (1 / denom)); resolved.push(np); }
        }
      } else if (value instanceof RandomRange) {
        const num = resolveRandNumToNumber(value, rng, env);
        const pos = value.startPos;
        const np = new Pip(num, 1, null, pos);
        resolved.push(np);
      } else if (value instanceof RandomChoice) {
        const num = resolveRandNumToNumber(value, rng, env);
        // Use position of first option as representative position
        const pos = (value.positions && value.positions.length > 0) ? value.positions[0] : null;
        const np = new Pip(num, 1, null, pos);
        resolved.push(np);
      } else if (value instanceof RandomRefChoice) {
        // Choose a referenced mot and inline its values
        if (!Array.isArray(value.refs) || value.refs.length === 0) {
          throw new Error('empty random mot choice');
        }
        const idx = chooseIndex(value, curlyRng(value, false), rng, value.refs.length);
        const ref = value.refs[idx];
        const chosen = requireMot(ref.eval(env));
        for (const p of chosen.values) { resolved.push(p); }
      } else if (value instanceof Mot) {
        // Inline nested Mot inside a Mot (e.g., [ [0,1], 2 ])
        const mv = value.eval(env);
        for (const p of mv.values) { resolved.push(p); }
      } else if (value instanceof NestedMotExpr) {
        // Evaluate nested expression and inline its subdivided values
        const mv = requireMot(value.eval(env));
        for (const p of mv.values) { resolved.push(p); }
      } else if (value instanceof NestedMot) {
        // Inline nested mot content
        const nm = value.eval(env);
        for (const p of nm.values) { resolved.push(p); }
      } else if (value instanceof DiadOp) {
        // Resolve diad: combine left and right into a single Pip with diad array
        const leftMot = new Mot([value.left]).eval(env);
        const rightMot = new Mot([value.right]).eval(env);
        if (leftMot.values.length > 0) {
          const basePip = leftMot.values[0];
          // Collect all right-side steps as additional diad voices
          const extraSteps = [];
          for (const rp of rightMot.values) {
            extraSteps.push(rp.step);
            if (rp.diad) extraSteps.push(...rp.diad);
          }
          // Merge with any existing diad on the base pip
          const allDiad = basePip.diad ? [...basePip.diad, ...extraSteps] : extraSteps;
          resolved.push(basePip.withDiad(allDiad));
        }
      } else {
        throw new Error('Unsupported mot value: ' + String(value));
      }
    }
    // Preserve RNG state if this motif will be evaluated again (e.g., inside repeats)
    const out = new Mot(resolved);
    out.rng_seed = this.rng_seed;
    out._rng = this._rng;
    return out;
  }

  toString() {
    return '[' + this.values.map(value => value.toString()).join(', ') + ']';
  }
}

class NestedMot {
  constructor(values) {
    this.values = values;
  }

  eval(env) {
    // Nested mots now default to NO scaling (keep original timescales).
    // Use the / postfix operator to get subdivision behavior.
    //
    // Simply flatten all pieces without any timescale adjustment.
    const pieces = [];
    for (const v of this.values) {
      let pieceValues;
      if (v instanceof NestedMot) {
        pieceValues = v.eval(env).values;
      } else if (v instanceof Mot) {
        pieceValues = v.eval(env).values;
      } else {
        pieceValues = new Mot([v]).eval(env).values;
      }
      // Clone pips to avoid mutating nested results downstream
      pieces.push(pieceValues.map(p => carryKey(new Pip(p.step, p.timeScale, p.tag), p)));
    }

    if (pieces.length === 0) return new Mot([]);

    // Just flatten - no timescale adjustment
    const out = [];
    for (const chunk of pieces) {
      for (const p of chunk) out.push(p);
    }
    return new Mot(out);
  }

  toString() {
    return '[[' + this.values.map(value => value.toString()).join(', ') + ']]';
  }
}

class NestedMotExpr {
  constructor(expr) {
    this.expr = expr;
  }

  eval(env) {
    // Evaluate the inner expression to get a mot.
    // NEW BEHAVIOR: Just return the mot as-is, preserving timescales.
    // Use the / postfix operator if subdivision is needed.
    //
    // Special-case: if the inner expression is a Mul of two single-element mots,
    // treat it as the RHS mot inside nested context so that constructs like
    // [0, [1] * [2], 4] behave like [0, [2], 4] when used in higher-level ops.
    let innerMot;
    if (this.expr instanceof Mul) {
      try {
        const leftMot = requireMot(this.expr.x.eval(env));
        const rightMot = requireMot(this.expr.y.eval(env));
        const leftIsSingleton = Array.isArray(leftMot.values) && leftMot.values.length === 1;
        const rightIsSingleton = Array.isArray(rightMot.values) && rightMot.values.length === 1;
        if (leftIsSingleton && rightIsSingleton) {
          innerMot = rightMot;
        } else {
          innerMot = requireMot(this.expr.eval(env));
        }
      } catch (_e) {
        innerMot = requireMot(this.expr.eval(env));
      }
    } else {
      innerMot = requireMot(this.expr.eval(env));
    }

    // Just return the mot as-is - no automatic subdivision
    if (innerMot.values.length === 0) return new Mot([]);

    const preservedValues = innerMot.values.map(pip =>
      carryKey(new Pip(pip.step, pip.timeScale, pip.tag), pip)
    );

    return new Mot(preservedValues);
  }

  toString() {
    return '[[' + this.expr.toString() + ']]';
  }
}

// Inside a mot, P * 2 or (b1 * -2) reads two ways. When every name is a
// single number it is arithmetic and yields one pip. When a name holds a
// longer mot it is the mot expression, evaluated as NestedMotExpr always did.
class ArithOrMotExpr extends NestedMotExpr {
  constructor(arith, expr, sourcePos = null) {
    super(expr);
    this.arith = arith;
    this.sourcePos = sourcePos;
  }

  eval(env) {
    let n;
    try {
      n = this.arith.eval(env);
    } catch (e) {
      if (e && e.notSingleNumber) return super.eval(env);
      throw e;
    }
    return new Mot([new Pip(n, 1, null, this.sourcePos)]);
  }
}


// Drop operator: drops N elements from the end (positive N) or start (negative N)
class DropTransform {
  constructor(expr, count) {
    this.expr = expr;
    this.count = count;
  }

  eval(env) {
    const motif = requireMot(this.expr.eval(env));
    const values = motif.values.slice();
    const n = values.length;
    if (n === 0) return new Mot([]);

    // Resolve count (may be a RandNum)
    let k;
    if (typeof this.count === 'number') {
      k = Math.trunc(this.count);
    } else {
      // RandNum (RandomRange | RandomChoice)
      const rng = motif._rng || Math.random;
      const num = resolveRandNumToNumber(this.count, rng);
      k = Math.trunc(num);
    }

    // Positive k: drop last k elements (equivalent to slice 0 to n-k)
    // Negative k: drop first |k| elements (equivalent to slice |k| to n)
    if (k >= 0) {
      const end = Math.max(0, n - k);
      return new Mot(values.slice(0, end));
    } else {
      const start = Math.min(n, -k);
      return new Mot(values.slice(start));
    }
  }
}


// utilities

function stringToSeed(str) {
  let hash = 5381;
  let i = str.length;

  while (i) {
    hash = (hash * 33) ^ str.charCodeAt(--i);
  }

  // Ensure the hash is a positive 32-bit integer
  return hash >>> 0; 
}



// ---- Depth analysis (parse-time; no evaluation) ----

const BINARY_TRANSFORMS = new Set([
  Mul, Expand, Dot, DotExpand, Steps, DotSteps,
  Mirror, DotMirror, Lens, DotLens, DotTie, JamOp, DotJam,
  ConstraintOp, DotConstraint, RotateOp, DotRotate, DotZip,
  GlassOp, DotGlass, ReichOp, DotReich, PaertOp,
  DisplaceOp, MotTimeScaleOp,
  AliasCall,
]);

function isBinaryTransformNode(node) {
  for (const C of BINARY_TRANSFORMS) {
    if (node instanceof C) return true;
  }
  return false;
}

// Collect leaf Mots with their binary-transform depth from the root.
// - followRefs: when true, inline assignment RHS at Ref sites without adding depth.
// - excludeConcat: when true, do not count concatenation (FollowedBy) as a transform.
golden.collectMotLeavesWithDepth = function(root, env, { followRefs = true, excludeConcat = true } = {}) {
  const out = [];
  const visitingRef = new Set(); // guard cycles by name@depth

  function visit(node, depth) {
    if (!node) return;

    if (isBinaryTransformNode(node)) {
      visit(node.x, depth + 1);
      visit(node.y, depth + 1);
      return;
    }

    if (node instanceof ZipInfix) {
      // A z B z C counts as one binary transform over all its operands
      for (const p of node.parts) visit(p, depth + 1);
      return;
    }

    if (excludeConcat && node instanceof FollowedBy) {
      visit(node.x, depth);
      visit(node.y, depth);
      return;
    }

    if (node instanceof DropTransform) {
      visit(node.expr, depth);
      return;
    }

    if (node instanceof TieOp) {
      // TieOp is transparent - doesn't affect depth
      visit(node.x, depth);
      return;
    }

    if (node instanceof KeyOp) {
      // A key context is transparent - it changes no step or time
      visit(node.x, depth);
      return;
    }

    if (node instanceof Subdivide) {
      // Subdivide is transparent - doesn't affect depth
      visit(node.x, depth);
      return;
    }

    if (node instanceof RepeatByCount) {
      // RepeatByCount is transparent - doesn't affect depth
      // Visit the expression at the current depth
      visit(node.expr, depth);
      // The zero-mot is a child of the implicit Mul, so at depth+1
      const count = typeof node.randSpec === 'number' ? node.randSpec : 5;
      const zeroMot = new Mot(Array(Math.max(0, Math.trunc(count))).fill(new Pip(0, 1)));
      out.push({ mot: zeroMot, depth: depth + 1 });
      return;
    }

    if (node instanceof Ref) {
      if (!followRefs) return;
      if (!env.has(node.name)) return;
      const key = `${node.name}@${depth}`;
      if (visitingRef.has(key)) return;
      visitingRef.add(key);
      visit(env.get(node.name), depth);
      visitingRef.delete(key);
      return;
    }

    if (node instanceof Mot) {
      out.push({ mot: node, depth });
      return;
    }

    // Fallback: descend any obvious binary pair
    if (node && typeof node === 'object' && 'x' in node && 'y' in node) {
      visit(node.x, depth);
      visit(node.y, depth);
    }
  }

  visit(root, 0);
  return out;
}

// Height (max distance to any leaf Mot) measured in binary transforms.
// Concatenation, slice, repeat do not contribute height.
golden.computeExprHeight = function(root, env, { followRefs = true, excludeConcat = true } = {}) {
  const memo = new Map();
  const visitingRef = new Set();

  function height(node) {
    if (!node) return 0;
    if (memo.has(node)) return memo.get(node);

    if (node instanceof DropTransform) {
      const h = height(node.expr);
      memo.set(node, h);
      return h;
    }

    if (node instanceof RepeatByCount) {
      const h = height(node.expr);
      memo.set(node, h);
      return h;
    }

    if (node instanceof KeyOp) {
      const h = height(node.x);
      memo.set(node, h);
      return h;
    }

    if (excludeConcat && node instanceof FollowedBy) {
      const h = Math.max(height(node.x), height(node.y));
      memo.set(node, h);
      return h;
    }

    if (isBinaryTransformNode(node)) {
      const h = 1 + Math.max(height(node.x), height(node.y));
      memo.set(node, h);
      return h;
    }

    if (node instanceof ZipInfix) {
      const h = 1 + Math.max(0, ...node.parts.map(height));
      memo.set(node, h);
      return h;
    }

    if (node instanceof Ref) {
      if (!followRefs || !env.has(node.name)) {
        memo.set(node, 0);
        return 0;
      }
      const key = node.name;
      if (visitingRef.has(key)) {
        memo.set(node, 0);
        return 0;
      }
      visitingRef.add(key);
      const h = height(env.get(node.name));
      visitingRef.delete(key);
      memo.set(node, h);
      return h;
    }

    if (node instanceof Mot) {
      memo.set(node, 0);
      return 0;
    }

    // Default: if it looks like a binary pair, compute as such; else leaf
    if (node && typeof node === 'object' && 'x' in node && 'y' in node) {
      const h = Math.max(height(node.x), height(node.y));
      memo.set(node, h);
      return h;
    }

    memo.set(node, 0);
    return 0;
  }

  return height(root);
}



// Convenience: compute Mot depths from the final statement's root.
golden.computeMotDepthsFromRoot = function(source, options = {}) {
  const { ast } = parseRaw(source);  // Use parseRaw with semicolon support
  const { root, env } = getFinalRootAstAndEnv(ast);
  return golden.collectMotLeavesWithDepth(root, env, options);
}

// Convenience: compute expression height from the final statement's root.
golden.computeHeightFromLeaves = function(source, options = {}) {
  const { ast } = parseRaw(source);  // Use parseRaw with semicolon support
  const { root, env } = getFinalRootAstAndEnv(ast);
  return golden.computeExprHeight(root, env, options);
}

// Get program info: pip count, pip tree depth, and duration (unit durations in bottom-most mot)
golden.CruxProgramInfo = function(code) {
  const prog = parse(code);
  const { root, env } = getFinalRootAstAndEnv(prog);

  // Compute pip tree depth (height of expression tree)
  const pip_depth = golden.computeExprHeight(root, env);

  // Collect all leaf mots with their depths
  const leaves = golden.collectMotLeavesWithDepth(root, env);

  // Count total pips across all leaf mots
  let pip_count = 0;
  for (const { mot } of leaves) {
    pip_count += mot.values.length;
  }

  // Find the bottom-most mot (deepest leaf) and count its unit durations
  let duration = 0;
  let maxDepth = -1;
  for (const { mot, depth } of leaves) {
    if (depth > maxDepth) {
      maxDepth = depth;
      // Count unit durations in this mot
      duration = 0;
      for (const pip of mot.values) {
        duration += pip.timeScale;
      }
    }
  }

  return { pip_count, pip_depth, duration, quanta_count: duration };
}

// Find all source indices where a timescale literal appears in the source program.
golden.findAllTimescaleIndices = function(source) {
  // Preprocess to handle semicolons, but keep position mapping
  const { source: processed, positionMap } = preprocessSource(source);
  const matchResult = g.match(processed);
  if (matchResult.failed()) return [];
  const idxs = tsSemantics(matchResult).collectTs();
  // Map back to original positions
  const mapped = mapIndicesToOriginal(idxs, positionMap);
  // Deduplicate and sort for stability
  const uniq = Array.from(new Set(mapped)).sort((a, b) => a - b);
  return uniq;
}





// Helper: Map processed indices back to original source positions
function mapIndicesToOriginal(indices, positionMap) {
  if (!positionMap) return indices;
  return indices.map(idx => positionMap[idx] !== undefined ? positionMap[idx] : idx);
}

// Return arrays of indices (per Mot, left-to-right) of numeric pips whose Mot is exactly targetDepth from the root.
// Numeric pip = Pip with no tag (excludes special/tagged, random, range, etc.).
golden.findNumericValueIndicesAtDepth = function(source, targetDepth, options = {}) {
  const { ast, positionMap } = parseRaw(source);  // Use parseRaw with semicolon support
  const { root, env } = getFinalRootAstAndEnv(ast);
  const leaves = golden.collectMotLeavesWithDepth(root, env, options);
  const result = [];

  for (const { mot, depth } of leaves) {
    if (depth !== targetDepth) continue;
    const idxs = [];
    for (let i = 0; i < mot.values.length; i++) {
      const v = mot.values[i];
      // Include plain numeric Pips with source positions (excludes tagged pips like 'r')
      if (v instanceof Pip && typeof v.sourcePos === 'number' && !v.tag) {
        idxs.push(v.sourcePos);
      }
      // Include explicit range endpoint literals
      else if (v instanceof Range) {
        idxs.push(...v.pointPositions());
      }
      // Include endpoints for deferred range with pipe scaling
      else if (v instanceof RangePipe && v.range) {
        idxs.push(...v.range.pointPositions());
      }
      // Include curly-based random specs
      else if (v instanceof RandomRange) {
        if (typeof v.startPos === 'number') idxs.push(v.startPos);
        if (typeof v.endPos === 'number') idxs.push(v.endPos);
      } else if (v instanceof RandomChoice) {
        if (Array.isArray(v.positions)) {
          for (const p of v.positions) if (typeof p === 'number') idxs.push(p);
        }
      } else if (v instanceof RandomPip) {
        const rnd = v.randnum;
        if (rnd instanceof RandomRange) {
          if (typeof rnd.startPos === 'number') idxs.push(rnd.startPos);
          if (typeof rnd.endPos === 'number') idxs.push(rnd.endPos);
        } else if (rnd instanceof RandomChoice) {
          if (Array.isArray(rnd.positions)) {
            for (const p of rnd.positions) if (typeof p === 'number') idxs.push(p);
          }
        }
      }
    }
    result.push(idxs);
  }
  return mapIndicesToOriginal(result.flat(), positionMap);
}


// Return arrays of indices (per Mot, left-to-right) of numeric pips whose Mot depth >= minDepth.
golden.findNumericValueIndicesAtDepthOrAbove = function(source, minDepth, options = {}) {
  const { ast, positionMap } = parseRaw(source);  // Use parseRaw with semicolon support
  const { root, env } = getFinalRootAstAndEnv(ast);
  const leaves = golden.collectMotLeavesWithDepth(root, env, options);
  const result = [];

  for (const { mot, depth } of leaves) {
    // "or above" means shallower or equal depth (closer to root)
    if (depth > minDepth) continue;
    const idxs = [];
    for (let i = 0; i < mot.values.length; i++) {
      const v = mot.values[i];
      // Include plain numeric Pips with source positions (excludes tagged pips like 'r')
      if (v instanceof Pip && typeof v.sourcePos === 'number' && !v.tag) {
        idxs.push(v.sourcePos);
      }
      // Include explicit range endpoints
      else if (v instanceof Range) {
        idxs.push(...v.pointPositions());
      }
      // Include endpoints for deferred range with pipe scaling
      else if (v instanceof RangePipe && v.range) {
        idxs.push(...v.range.pointPositions());
      }
      // Include curly-based random specs
      else if (v instanceof RandomRange) {
        if (typeof v.startPos === 'number') idxs.push(v.startPos);
        if (typeof v.endPos === 'number') idxs.push(v.endPos);
      } else if (v instanceof RandomChoice) {
        if (Array.isArray(v.positions)) {
          for (const p of v.positions) if (typeof p === 'number') idxs.push(p);
        }
      } else if (v instanceof RandomPip) {
        const rnd = v.randnum;
        if (rnd instanceof RandomRange) {
          if (typeof rnd.startPos === 'number') idxs.push(rnd.startPos);
          if (typeof rnd.endPos === 'number') idxs.push(rnd.endPos);
        } else if (rnd instanceof RandomChoice) {
          if (Array.isArray(rnd.positions)) {
            for (const p of rnd.positions) if (typeof p === 'number') idxs.push(p);
          }
        }
      }
    }
    result.push(idxs);
  }
  return mapIndicesToOriginal(result.flat(), positionMap);
}


// Public: seed any unseeded curly randoms with $hhhh
golden.CruxRewriteCurlySeeds = function(input) {
  return rewriteCurlySeeds(String(input || ''));
}

// Public: desugar only the :N textual suffixes to " * [0,0,...]" using CST spans.
// Preserves all other whitespace and // comments.
golden.CruxDesugarRepeats = function(input) {
  const src = String(input || '');
  // Parse on a comment-stripped shadow to align indices, like parse()
  const matchResult = g.match(src);
  if (matchResult.failed()) return src;
  const edits = repeatRewriteSem(matchResult).collectRepeatSuffixRewrites();
  if (!Array.isArray(edits) || edits.length === 0) return src;
  // Coalesce non-overlapping edits (they should already be non-overlapping)
  const sorted = edits.slice().sort((a, b) => a.start - b.start);
  let out = '';
  let cur = 0;
  for (const e of sorted) {
    const { start, end, text } = e;
    if (start < cur) continue; // skip overlapping
    out += src.slice(cur, start) + text;
    cur = end;
  }
  out += src.slice(cur);
  return out;
}



// Preprocess source for parsing: replace semicolons with newlines and trim.
// Returns { source, positionMap } where positionMap[processedIdx] = originalIdx
function preprocessSource(input) {
  // Track how much we trim from the start
  const trimmed = input.trim();
  const trimStart = input.indexOf(trimmed);

  // Replace semicolons: "\s*;\s*" becomes "\n"
  // We need to track position changes character by character
  let processed = '';
  const positionMap = [];

  const regex = /\s*;\s*/g;
  let lastIndex = 0;
  let match;

  // Process trimmed input
  const source = trimmed;
  regex.lastIndex = 0;

  while ((match = regex.exec(source)) !== null) {
    // Copy unchanged portion before the match
    const beforeMatch = source.substring(lastIndex, match.index);
    for (let i = 0; i < beforeMatch.length; i++) {
      positionMap.push(trimStart + lastIndex + i);
      processed += beforeMatch[i];
    }

    // Replace the semicolon pattern with a single newline
    // Map the newline back to the position of the semicolon
    const semiPos = source.indexOf(';', match.index);
    positionMap.push(trimStart + semiPos);
    processed += '\n';

    lastIndex = match.index + match[0].length;
  }

  // Copy remaining portion
  const remaining = source.substring(lastIndex);
  for (let i = 0; i < remaining.length; i++) {
    positionMap.push(trimStart + lastIndex + i);
    processed += remaining[i];
  }

  return { source: processed, positionMap };
}

// Internal helper: parse with optional preprocessing
function parseInternal(input, preprocess = true) {
  if (!preprocess) {
    const matchResult = g.match(input);
    if (matchResult.failed()) {
      throw new Error(matchResult.message);
    }
    return { ast: s(matchResult).parse(), positionMap: null };
  }

  const { source, positionMap } = preprocessSource(input);
  const matchResult = g.match(source);
  if (matchResult.failed()) {
    throw new Error(matchResult.message);
  }
  return { ast: s(matchResult).parse(), positionMap };
}

// Parse raw source with semicolon support - preserves source positions for utility functions.
// Returns { ast, positionMap } where positionMap can translate processed -> original positions
function parseRaw(input) {
  return parseInternal(input, true);
}

// Public parse function with preprocessing for convenience (semicolons, trim).
// Returns just the AST for backward compatibility
function parse(input) {
  const { ast } = parseInternal(input, true);
  return ast;
}

golden.parse = parse;

// Extract `// #name value...` directives from source.
//
// Each directive is a comment line of the form `// #name value-tokens...` where
// value-tokens are whitespace-separated. If two or more tokens are present and
// the LAST token is a positive integer, the line is treated as sampler-scoped:
// the trailing integer is the sampler index, and the remaining tokens (joined
// with spaces) are the value. Otherwise the directive is global with the full
// token sequence as its value.
//
// Three directive names get structural treatment:
//   #target SECTION SAMPLER   - routes section SECTION to Sampler-SAMPLER
//   #preset NAME SAMPLER      - preset for Sampler-SAMPLER (same shape, no special handling beyond sampler scoping)
//   #octave VALUE SAMPLER     - octave offset for Sampler-SAMPLER (same)
//
// Out-of-range section indices on #target are recorded verbatim (no error).
// Duplicate directives are last-wins. Unknown directive names follow the same
// sampler-scoping rule and live alongside the known ones in the result.
//
// Returns { routing, samplers, directives } where:
//   routing    = { sectionIndex: samplerIndex }  (1-based, from #target)
//   samplers   = { samplerIndex: { name: value, ... } }  (sampler-scoped)
//   directives = { name: value }  (global, sampler-less)
function extractDirectives(source) {
  const routing = {};
  const samplers = {};
  const directives = {};
  if (typeof source !== 'string') return { routing, samplers, directives };

  // Match a directive line: optional leading whitespace, //, optional space,
  // #, word name, whitespace, value (lazy up to optional trailing comment or
  // end of line).
  const pattern = /^\s*\/\/\s*#(\w+)\s+(.+?)\s*$/;

  for (const line of source.split('\n')) {
    const m = line.match(pattern);
    if (!m) continue;
    const name = m[1];
    const rest = m[2];
    const tokens = rest.split(/\s+/).filter(t => t.length > 0);
    if (tokens.length === 0) continue;

    // Decide whether this is sampler-scoped (2+ tokens, trailing positive int).
    let samplerIdx = null;
    let valueTokens = tokens;
    if (tokens.length >= 2) {
      const last = tokens[tokens.length - 1];
      if (/^[1-9]\d*$/.test(last)) {
        samplerIdx = Number(last);
        valueTokens = tokens.slice(0, -1);
      }
    }
    const value = valueTokens.join(' ');

    if (name === 'target' && samplerIdx !== null) {
      // #target SECTION SAMPLER - value is the section index.
      const sectionIdx = Number(value);
      if (Number.isFinite(sectionIdx) && Number.isInteger(sectionIdx) && sectionIdx >= 1) {
        routing[sectionIdx] = samplerIdx;
      }
      // Out-of-range or non-integer section: silently ignored (no-error policy).
      continue;
    }

    if (samplerIdx !== null) {
      if (!samplers[samplerIdx]) samplers[samplerIdx] = {};
      samplers[samplerIdx][name] = value;
    } else {
      directives[name] = value;
    }
  }

  return { routing, samplers, directives };
}

golden.CruxExtractDirectives = extractDirectives;
// Stable alias — see modules/golden/crux.js for rationale (legacy
// CruxExtractDirectives override-safety).
golden.CruxExtractDirectivesPoly = extractDirectives;

golden.crux_interp = function (input, seedEnv) {
  const prog = parse(input);
  resetRunRng();
  const value = prog.interp(seedEnv);
  // random: the run drew from the run generator (an open or frozen choice was
  // made). A host can skip running the program again when it is false.
  value.random = runState().draws > 0;
  const { routing, samplers, directives } = extractDirectives(input);

  // Fill in default routing for any section without an explicit #target.
  // Sections are 1-based externally to match the Sampler-N naming scheme.
  for (let i = 1; i <= value.sections.length; i++) {
    if (!(i in routing)) routing[i] = i;
  }

  return { ...value, routing, samplers, directives };
}

// Parse and evaluate a source for its bindings only, and return the populated
// environment (a Map). Sections and voices are ignored. `=` names are
// MacroBindings (lazy ASTs), `:=` names are evaluated Mots, operator aliases
// are op entries: the shape crux_interp takes as seedEnv. An optional seedEnv
// is copied and layered under the source's own bindings. Throws on a bad
// reference. Hosts use this to share definitions between programs.
golden.crux_env = function (input, seedEnv) {
  const prog = parse(input);
  resetRunRng();
  const env = seedEnv ? new Map(seedEnv) : new Map();
  for (const stmts of prog.sections) for (const stmt of stmts) stmt.eval(env);
  return env;
};

// Internals for src/fold/trace.js (crux_trace). Not a public API.
golden._cruxInternals = {
  preprocessSource, Pip, Mot, NestedMot, NestedMotExpr, Ref, GlobalPlaceholder,
  FollowedBy, Mul, Expand, RepeatByCount, Dot, Mirror, MotTimeScaleOp, AliasCall,
  JamOp, DotJam, DotExpand, RotateOp, DotRotate, Steps, DotSteps, DotMirror,
  Lens, DotLens, DotZip, ZipColumns, ZipInfix, GlassOp, DotGlass, ReichOp, DotReich,
  PaertOp, FoldOp, DisplaceOp, Subdivide, TieOp, DotTie, ConstraintOp,
  DotConstraint, AtIndexOp, DropTransform, KeyOp,
  // Number of at-index entries being evaluated: inside one, the trace adds no frames.
  atEntryDepth: () => _atTargets.length,
};

// Find the pip at a specific character position in the source code.
// Returns { pip, mot, motPath } or null if no pip found at that position.
// motPath is a string like "sections[0].values[2]" for structural tracking.
golden.findPipAtPosition = function(source, position) {
  // Reuse findAllPipsWithPositions and find the closest match
  const allPips = golden.findAllPipsWithPositions(source);

  // Find the pip at or nearest to the requested position
  // For exact match, return immediately
  const exactMatch = allPips.find(item => item.position === position);
  if (exactMatch) return exactMatch;

  // Otherwise find the closest pip before this position
  const before = allPips.filter(item => item.position <= position);
  if (before.length === 0) return null;

  before.sort((a, b) => b.position - a.position);
  return before[0];
}

// Get all pips with their positions and structural paths.
// Returns array of { pip, mot, motPath, position, depth } objects.
// Useful for building UI registries that track pips across edits.
// This function walks the raw AST before evaluation to capture source positions.
golden.findAllPipsWithPositions = function(source) {
  const { ast, positionMap } = parseRaw(source);
  const result = [];

  function collectPipsFromMot(mot, path, depth = 0) {
    if (!mot || !mot.values) return;
    for (let i = 0; i < mot.values.length; i++) {
      const v = mot.values[i];
      const pipPath = `${path}.values[${i}]`;

      if (v instanceof Pip && typeof v.sourcePos === 'number') {
        const origPos = positionMap ? positionMap[v.sourcePos] : v.sourcePos;
        result.push({ pip: v, mot, motPath: pipPath, position: origPos, depth });
      } else if (v instanceof Range && v.viaPos.length > 0) {
        // Chained range [a -> b -> c]: expand once so every point reports
        // the same realisation (random endpoints) and a huge chain is built
        // only once. A merged point maps to the note that sounds it.
        const { pips, points } = v.chainPips();
        const all = [
          { pos: v.startPos, tag: 'start', extra: { rangeStart: true } },
          ...v.viaPos.map((pos, j) => ({ pos, tag: `via${j}`, extra: { rangeVia: j } })),
          { pos: v.endPos, tag: 'end', extra: { rangeEnd: true } },
        ];
        all.forEach((pt, i) => {
          if (typeof pt.pos !== 'number') return;
          const origPos = positionMap ? positionMap[pt.pos] : pt.pos;
          result.push({ pip: pips[points[i]], mot, motPath: `${pipPath}[${pt.tag}]`, position: origPos, depth, ...pt.extra });
        });
      } else if (v instanceof Range) {
        // For ranges, include both start and end positions
        if (typeof v.startPos === 'number') {
          const origPos = positionMap ? positionMap[v.startPos] : v.startPos;
          const expanded = v.expandToPips();
          if (expanded.length > 0) {
            result.push({ pip: expanded[0], mot, motPath: `${pipPath}[start]`, position: origPos, depth, rangeStart: true });
          }
        }
        if (typeof v.endPos === 'number') {
          const origPos = positionMap ? positionMap[v.endPos] : v.endPos;
          const expanded = v.expandToPips();
          if (expanded.length > 0) {
            result.push({ pip: expanded[expanded.length - 1], mot, motPath: `${pipPath}[end]`, position: origPos, depth, rangeEnd: true });
          }
        }
      } else if (v instanceof RandomChoice && Array.isArray(v.positions)) {
        for (let j = 0; j < v.positions.length; j++) {
          if (typeof v.positions[j] === 'number') {
            const origPos = positionMap ? positionMap[v.positions[j]] : v.positions[j];
            result.push({ pip: null, mot, motPath: `${pipPath}.choices[${j}]`, position: origPos, depth, randomChoice: j });
          }
        }
      } else if (v instanceof RandomRange) {
        if (typeof v.startPos === 'number') {
          const origPos = positionMap ? positionMap[v.startPos] : v.startPos;
          result.push({ pip: null, mot, motPath: `${pipPath}[start]`, position: origPos, depth, randomRangeStart: true });
        }
        if (typeof v.endPos === 'number') {
          const origPos = positionMap ? positionMap[v.endPos] : v.endPos;
          result.push({ pip: null, mot, motPath: `${pipPath}[end]`, position: origPos, depth, randomRangeEnd: true });
        }
      } else if (v instanceof RandomPip) {
        const rnd = v.randnum;
        if (rnd instanceof RandomChoice && Array.isArray(rnd.positions)) {
          for (let j = 0; j < rnd.positions.length; j++) {
            if (typeof rnd.positions[j] === 'number') {
              const origPos = positionMap ? positionMap[rnd.positions[j]] : rnd.positions[j];
              result.push({ pip: null, mot, motPath: `${pipPath}.choices[${j}]`, position: origPos, depth, randomChoice: j });
            }
          }
        } else if (rnd instanceof RandomRange) {
          if (typeof rnd.startPos === 'number') {
            const origPos = positionMap ? positionMap[rnd.startPos] : rnd.startPos;
            result.push({ pip: null, mot, motPath: `${pipPath}[start]`, position: origPos, depth, randomRangeStart: true });
          }
          if (typeof rnd.endPos === 'number') {
            const origPos = positionMap ? positionMap[rnd.endPos] : rnd.endPos;
            result.push({ pip: null, mot, motPath: `${pipPath}[end]`, position: origPos, depth, randomRangeEnd: true });
          }
        }
      }
    }
  }

  function walkExpr(expr, path, depth = 0) {
    if (!expr) return;

    if (expr instanceof Mot) {
      collectPipsFromMot(expr, path, depth);
    } else if (isBinaryTransformNode(expr)) {
      walkExpr(expr.x, `${path}.x`, depth + 1);
      walkExpr(expr.y, `${path}.y`, depth + 1);
    } else if (expr instanceof FollowedBy) {
      walkExpr(expr.x, `${path}.x`, depth);
      walkExpr(expr.y, `${path}.y`, depth);
    } else if (expr instanceof KeyOp) {
      walkExpr(expr.x, `${path}.x`, depth);
    }
  }

  // Walk all sections
  if (ast && ast.sections) {
    for (let i = 0; i < ast.sections.length; i++) {
      const stmts = ast.sections[i]; // Array of statements
      for (let j = 0; j < stmts.length; j++) {
        const stmt = stmts[j];
        if (stmt instanceof EvalAssign || stmt instanceof MacroAssign) {
          // Walk assignment expression
          walkExpr(stmt.expr, `sections[${i}][${j}].${stmt.name}`, 0);
        } else {
          // Walk statement expression directly
          walkExpr(stmt, `sections[${i}][${j}]`, 0);
        }
      }
    }
  }

  // Sort by position for easier consumption
  result.sort((a, b) => a.position - b.position);
  return result;
}





