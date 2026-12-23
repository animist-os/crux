import * as ohm from 'ohm-js';
import { g, gNoCalls } from './grammar.js';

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

// Names that an assignment cannot make usable. r in a mot is always the rest,
// and count, duration, length and indexes after a dot are always properties.
// A program may still assign to one, so the parse records a warning. An
// operator letter (a d k p t z, and the removed f j l m s) gets no warning
// (15.2): as an operand the name reads as the name.
const RESERVED_OPERATOR_NAMES = {
  r: ['the rest', 'a rest'],
  // Properties (12.0). A.count is always the property, never the dot operator
  // with a name count.
  count: ['the pip count property (A.count)', 'the property'],
  duration: ['the time property (A.duration)', 'the property'],
  length: ['the old name of the pip count property (A.length, now A.count)', 'the property'],
  indexes: ['the index property (A.indexes)', 'the property'],
};

// Warnings found by the parse in progress. parseInternal resets it.
let _parseWarnings = [];

// Warnings found by the run in progress (crux_interp resets it). One per
// position: an operator evaluated many times warns once.
let _runWarnings = null;
function noteRunWarning(w) {
  if (!_runWarnings) return;
  if (_runWarnings.some(x => x.kind === w.kind && x.position === w.position)) return;
  _runWarnings.push(w);
}

// The env key a global op binds to the voice it is working on (_).
const GLOBAL_PLACEHOLDER_KEY = '__globalPlaceholder__';

// The env key that holds the frame duration once Crux knows it (12.0): from
// the start of a run when it is declared or the host passes it. A Symbol, so
// that no name in a program can be the same key.
const FRAME_KEY = Symbol('frameDuration');

// The frame declaration of the parse in progress, and whether an expression
// statement came before the statement being parsed (reset by
// parseWithWarnings).
let _frameDecl = null;
let _seenExprStmt = false;

// Frame ops (12.0): a frame op came before the statement being parsed, in the
// program text (reset by parseWithWarnings).
let _seenFrameOp = false;

// The env key a frame op binds to the placed voice it is working on (%). A
// Symbol, as FRAME_KEY is.
const FRAME_VOICE_KEY = Symbol('frameVoice');

// The free holes of each name defined so far, in the parse in progress (14.0;
// reset by parseWithWarnings, from the host's bindings). A hole is free when
// nothing in the expression fills it: "_" (the left hole), "%" (the frame).
// A name with a free hole is open: its definition is deferred. In 13.0 terms
// a name is deferred when its expression uses _, or uses a name that is
// deferred: wl = _.count, then n = wl - 1.
let _holesTable = new Map();

// The holes written in the statement being parsed (14.0). The parse action
// of each hole adds it, so that a hole in a mot that the parse folds away
// (as [[_.count | 0]/]) still counts, as the flags of 13.0 did.
let _writtenHoles = new Set();

// A property read with its place, for the error of the frame (14.0). Not
// enumerable: the AST shape stays as before.
function withSource(read, node) {
  Object.defineProperty(read, 'source', { value: node.source });
  return read;
}

// A definition with the place of its name, for errors in a call (14.0).
function placed(assign, nameNode) {
  assign.where = sourcePlace(nameNode);
  return assign;
}

// The input and position map of the parse in progress (14.0), so that the
// places a call keeps for its errors are in the source as given (with ";").
let _parseInput = null;
let _parsePositionMap = null;

// "line L, col C" of a parse node, in the source as given.
function sourcePlace(node) {
  try {
    const at = node.source.startIdx;
    if (_parseInput === null) {
      const lc = node.source.getLineAndColumn();
      return `line ${lc.lineNum}, col ${lc.colNum}`;
    }
    const pos = _parsePositionMap ? (_parsePositionMap[at] ?? at) : at;
    const before = _parseInput.slice(0, pos).split('\n');
    return `line ${before.length}, col ${before[before.length - 1].length + 1}`;
  } catch (e) {
    return '';
  }
}

// A name read in a value: $ is the right hole (14.0).
function noteHoleName(name) {
  if (name === '$') _writtenHoles.add('$');
}

// Parse an expression and return it with the holes written in it.
function parseWritten(expr) {
  const saved = _writtenHoles;
  _writtenHoles = new Set();
  try {
    const parsed = expr.parse();
    return { parsed, written: _writtenHoles };
  } finally {
    _writtenHoles = saved;
  }
}

// The free holes of an AST. lookup(name) gives the free holes of a name it
// uses (as a Ref, a NumRef or name.count), or undefined. With written, the
// holes written in the AST count too: _, _.count and the like, and %. A read
// of %.duration is not a hole.
function freeHoles(ast, lookup, written = true) {
  const holes = new Set();
  const seen = new Set();
  const add = set => { if (set) for (const h of set) holes.add(h); };
  const walk = node => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (node instanceof GlobalPlaceholder) { if (written) holes.add('_'); return; }
    if (node instanceof FramePlaceholder) { if (written) holes.add('%'); return; }
    if (node instanceof MemberAccess) {
      if (node.placeholder) { if (written) holes.add('_'); } else if (node.objName === '$') { if (written) holes.add('$'); } else if (!node.frame) add(lookup(node.objName));
      return;
    }
    if (node instanceof Ref || node instanceof NumRef) {
      if (node.name === '$') { if (written) holes.add('$'); } else add(lookup(node.name));
      return;
    }
    if (node instanceof Call) {
      // A call fills the _ and $ of its name; a free % of the name stays.
      const callee = lookup(node.name);
      if (callee && callee.has('%')) holes.add('%');
      walk(node.left);
      walk(node.right);
      return;
    }
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node instanceof Map || node instanceof Set) return;
    for (const k of Object.keys(node)) walk(node[k]);
  };
  walk(ast);
  return holes;
}

// The free holes of a name, from the table of the parse in progress.
function tableHoles(name) {
  return _holesTable.get(name);
}

// The table of free holes a parse starts from: the host's bindings (seedEnv).
// A binding from crux_env carries its holes. For any other MacroBinding they
// are worked out from its expression, against the whole seed: a name it uses
// is looked up in the seed, and its own name means the binding it had before
// (MacroBinding.self). A cycle adds no holes. Any other value is closed.
function holesTableFrom(seedEnv) {
  const table = new Map();
  if (!seedEnv) return table;
  const seed = seedEnv instanceof Map ? seedEnv : new Map(seedEnv);
  const memo = new Map();
  const busy = new Set();
  const holesOf = binding => {
    if (!(binding instanceof MacroBinding)) return new Set();
    if (binding.holes) return new Set(binding.holes);
    if (memo.has(binding)) return memo.get(binding);
    if (busy.has(binding)) return new Set();
    busy.add(binding);
    const self = binding.self;
    const lookup = name => {
      const b = self && name === self.name ? (self.had ? self.prior : undefined) : seed.get(name);
      return b === undefined ? undefined : holesOf(b);
    };
    const holes = freeHoles(binding.expr, lookup, true);
    busy.delete(binding);
    memo.set(binding, holes);
    return holes;
  };
  for (const [name, value] of seed) {
    if (typeof name === 'string') table.set(name, holesOf(value));
  }
  return table;
}

// A seedEnv as an entry point takes it: the entries for the parse, and what
// the run reads. A Map or an array is read again; a one-shot iterator gives
// the run a one-shot iterator over the same entries, as before 14.0.
function splitSeed(seedEnv) {
  if (!seedEnv || seedEnv instanceof Map || Array.isArray(seedEnv)) return { parseSeed: seedEnv || null, runSeed: seedEnv };
  const once = typeof seedEnv[Symbol.iterator] === 'function' && seedEnv[Symbol.iterator]() === seedEnv;
  const entries = [...seedEnv];
  return { parseSeed: entries, runSeed: once ? entries[Symbol.iterator]() : entries };
}

// Parse an assignment's expression and report whether it is deferred: it has
// a free hole. Records the name's free holes in the table.
function parseNotingPlaceholder(expr, name) {
  const { parsed, written } = parseWritten(expr);
  // A % operand makes an open name (14.0): the statement that uses it is a
  // frame op.
  const holes = new Set([...written, ...freeHoles(parsed, tableHoles, false)]);
  _holesTable.set(name, holes);
  return { parsed, usesPlaceholder: holes.size > 0, holes };
}

// A mot literal from its parsed values. Any Mot literal inside it is a nested
// subdivision, converted recursively to NestedMot, so that hierarchical
// nesting like [0, [1, [2,3]]] yields [0, 1/2, 2/4, 3/4].
function motLiteralFromValues(parsedValues) {
  const wrapNestedDeep = (val) => {
    if (val instanceof Mot || val instanceof NestedMot) {
      const inner = Array.isArray(val.values) ? val.values.map(wrapNestedDeep) : [];
      return new NestedMot(inner);
    }
    return val;
  };
  return new Mot(parsedValues.map(wrapNestedDeep));
}

// The line and column of a parse node, from 1, or {} with no position.
function lineAndCol(node) {
  try {
    const lc = node.source.getLineAndColumn();
    return { line: lc.lineNum, col: lc.colNum };
  } catch (e) { return {}; }
}

// Rhythm words (16.1, WORD_RULES in grammar.js). A word starts with an act
// letter and has two or more places. A place is a letter or "_".
const RHYTHM_WORD = '[xor](?:/?[xor_])(?:/?[xor_])*/?';
const isRhythmWord = text => new RegExp(`^${RHYTHM_WORD}$`).test(text);

// The items of the RhythmLit of a word: one for each x, o and r, each with
// the time of its place and of the holds after it. The places of a beat share
// one unit. A place after the last slash is a unit. The times add as
// fractions and divide once, so that x_x_x/ has the same scales as <x | 2/5, ...>.
// A scale of one unit is null, as in a literal that writes no "|".
function wordItems(node) {
  const start = node.source.startIdx;
  const { line, col } = lineAndCol(node);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const items = [];
  const times = [];
  const beats = node.sourceString.split('/');
  let at = 0;
  beats.forEach((beat, b) => {
    const share = b < beats.length - 1 ? beat.length : 1;
    for (const ch of beat) {
      if (ch !== '_') {
        items.push({ act: ch, scale: null, pos: start + at, where: line ? `Line ${line}, col ${col + at}: ` : '' });
        times.push([0, 1]);
      }
      const [n, d] = times[times.length - 1];
      const num = n * share + d;
      const den = d * share;
      const k = gcd(num, den);
      times[times.length - 1] = [num / k, den / k];
      at++;
    }
    at++; // the slash
  });
  items.forEach((item, i) => {
    const [n, d] = times[i];
    if (n !== d) item.scale = n / d;
  });
  return items;
}

// The at-index entry that puts a rhythm in place of its target.
function replaceWithRhythm(targetNode, lit, entry) {
  const t = targetNode.parse();
  return { first: t.first, last: t.last, between: t.between, target: t.text, expr: lit.parse(), text: entry.sourceString.trim(), pos: targetNode.source.startIdx, replace: true };
}

function noteReservedName(nameNode) {
  const name = nameNode.sourceString;
  if (!Object.prototype.hasOwnProperty.call(RESERVED_OPERATOR_NAMES, name)) return;
  _parseWarnings.push({
    kind: 'reserved-name',
    name,
    position: nameNode.source.startIdx,
    message: `"${name}" is ${RESERVED_OPERATOR_NAMES[name][0]}. Assigning to it makes a name that later code can read as ${RESERVED_OPERATOR_NAMES[name][1]}. Use another name.`,
  });
}

// Jam (12.0) is the cog form .j only. The fan j, and d and .d (the 11.1 names
// of jam), are parse errors that name the new form.
const JAM_ERRORS = {
  'j': '"j" has no fan form since Crux 12.0. To set timeScales write "A .j R"; with one pip on the right it sets them all, as in "A .j [| 2]". To replace a pip write "A @ [@i value]". tools/migrate-jam.js rewrites old programs.',
  'd': '"X d [..]" was the Crux 11.1 name of jam. Write ".j": "A .j R" sets the timeScales of A from R. Since 12.2, "X d" with no bracket delays the pips of X. tools/migrate-jam.js rewrites old programs.',
  '.d': '".d" was the Crux 11.1 name of jam. Write ".j": "A .j R" sets the timeScales of A from R. tools/migrate-jam.js rewrites old programs.',
};

// Read only by tools/migrate-jam.js: parse and run j, .j, d and .d as in
// Crux 11.1, to compare an old program with its rewrite.
let _legacyJam = false;

// 16.0 removed ".j", the negative timescale and the rest inside a pitch mot:
// a rhythm mot and "rev" say each of them. They still parse, to give an error
// that names the form to write. Read only by tools/migrate-rhythm.js: run the
// three old forms as in Crux 15, to compare an old program with its rewrite.
let _legacyRhythm = false;
const MIGRATE_RHYTHM = ' tools/migrate-rhythm.js rewrites old programs.';
const RHYTHM_ERRORS = {
  jam: '".j" was removed in Crux 16.0. Join a rhythm to the pitches: "[4, 2] . <x | 3, x>". To change one act of a joined mot write "T @ [@-1 <x | 4>]", and to scale all of them "T.pips . (T.acts . <x | 2>)".' + MIGRATE_RHYTHM,
  neg: 'A negative timescale was removed in Crux 16.0. To play a mot backward write "X rev": "X, X rev" for "X * [0, 0 | -1]".' + MIGRATE_RHYTHM,
  rest: 'A rest inside a pitch mot was removed in Crux 16.0. Put the rest in a rhythm: "[4, 2] . <x, r, x>" for "[4, r, 2]", and "<r | 8>" for "[r | 8]". A rest alone is still "r" or "r | 8".' + MIGRATE_RHYTHM,
};
// An entry of a mot literal that is a rest: "r", "r | 2", "r: 3".
const REST_ENTRY = /^r(?![A-Za-z0-9_])/;
function refuseRestEntries(list) {
  if (_legacyRhythm) return;
  for (const child of list.asIteration().children) {
    if (REST_ENTRY.test(child.sourceString.trim())) throw atEntryError(child, RHYTHM_ERRORS.rest);
  }
}
function refuseNegative(pip) {
  if (!_legacyRhythm && pip.timeScale < 0) throw new Error(RHYTHM_ERRORS.neg);
}
function refuseWrittenNegative(node, value) {
  // A fill time is not a timescale: it has its own message.
  if (!_legacyRhythm && !_inFillTarget && typeof value === 'number' && value < 0) throw atEntryError(node, RHYTHM_ERRORS.neg);
  return value;
}

// 12.0 removed steps (s, .s), fold (f) and lens (l, .l): each is a short form
// of the core operators. They still parse, to give an error that names the
// form to write. Read only by tools/migrate-steps-fold-lens.js: parse and run
// them as in 11.1, to compare an old program with its rewrite.
let _legacyStepsFoldLens = false;

// tools/migrate-user-operators.js: read "$" after a curly as the pin of 13.0
// (frozen, or frozen-seeded with a name). Otherwise it is an error that names
// "==" (14.0).
let _legacyPins = false;

// Phrase elision (A <> B, A <n> B, A <?> B, A <n?> B; see
// docs/plans/phrase-elision.md). On. The grammar always reads it; the parse
// refuses it when this is off. Set by _cruxInternals.setElision (tests).
let _elision = true;
// Tests: when on, a voice that is a rhythm keeps its acts in the result, so
// that a test can read them. Set by _cruxInternals.setKeepActs.
let _keepActs = false;
const STEPS_FOLD_LENS_ERRORS = {
  s: '"X s [k]" (steps with a mot on the right) was removed in Crux 12.0. Write "X * [0...k]": [0, 3] * [0...2] plays [0, 3] 0, 1 and 2 steps up. Since 13.0, postfix "X ..." fills the leaps of X with steps: [0, 3] ... plays [0, 1, 2, 3].',
  '.s': '".s" (cog steps) was removed in Crux 12.0. Write "X . [[0...k]]": [0, 3] . [[0...2]] makes each pip a run of three.',
  f: '"f" (fold) was removed in Crux 12.0. Write "X, X rev * [k]": X, then X backwards k steps up.',
  l: '"l" (lens) was removed in Crux 12.0. For the windows of k pips of a name N with at least k pips, write "N p ([0...k - 1] * [0...N.count - k])".',
  '.l': '".l" (cog lens) was removed in Crux 12.0. For a window of k pips from each pip of a name N, write "(N, N) p ([0...k - 1] * N.indexes)".',
};
const STEPS_FOLD_LENS_RULES = { MulExpr_steps: 's', MulExpr_dotSteps: '.s', MulExpr_fold: 'f', MulExpr_lens: 'l', MulExpr_dotLens: '.l' };
function stepsFoldLensError(node, op) {
  return atEntryError(node, STEPS_FOLD_LENS_ERRORS[op] + ' tools/migrate-steps-fold-lens.js rewrites old programs.');
}

// 12.0: "!" or "!N" stands alone on its line. Only a comment can follow it.
// The grammar still reads a statement next to "!", so that this check can
// give a plain message. A line is a logical line: the parse text has each ";"
// as a newline.
function checkBangLine(bang, offsetOpt) {
  const text = bang.source.sourceString;
  const isBlank = c => c === ' ' || c === '\t';
  const isNl = c => c === '\n' || c === '\r';
  let i = bang.source.startIdx - 1;
  while (i >= 0 && isBlank(text[i])) i--;
  const before = i >= 0 && !isNl(text[i]) ? text[i] : null;
  let j = offsetOpt.numChildren ? offsetOpt.source.endIdx : bang.source.endIdx;
  while (j < text.length && isBlank(text[j])) j++;
  const after = j < text.length && !isNl(text[j]) && !text.startsWith('//', j) ? text[j] : null;
  if (before === null && after === null) return;
  const mark = '"' + text.slice(bang.source.startIdx, offsetOpt.numChildren ? offsetOpt.source.endIdx : bang.source.endIdx).trim() + '"';
  let fix;
  if (before === '!' || after === '!') fix = 'Put each "!" on a line of its own.';
  else if (before !== null) fix = `Move the statement before ${mark} to the line above.`;
  else fix = `Move the statement after ${mark} to the next line.`;
  throw atEntryError(bang, `${mark} must stand alone on its line. Only a comment can follow it. ${fix}`);
}

// .length still reads the pip count (12.0), with a warning that names .count.
// tools/migrate-length.js rewrites old programs. A node can be parsed twice
// (MotNum_stepOrExpr), so one warning per position.
function noteDeprecatedProperty(propNode) {
  if (propNode.sourceString !== 'length') return;
  const position = propNode.source.startIdx;
  if (_parseWarnings.some(w => w.kind === 'deprecated-property' && w.position === position)) return;
  _parseWarnings.push({
    kind: 'deprecated-property',
    name: 'length',
    position,
    message: 'The property .length is deprecated. Write .count: A.count is the number of pips in A, and A.duration is its time. tools/migrate-length.js rewrites old programs.',
  });
}

// The operators that are errors on a frame on their left (12.0), by the name
// of their grammar case, with the reason.
const FRAME_OP_LENGTHS = 'it would give voices of different lengths';
const FRAME_OP_RESTS = 'it moves notes by the pad rests of each voice';
const FRAME_OP_REFUSED = {
  MulExpr_dot: ['.', FRAME_OP_LENGTHS], MulExpr_dotStar: ['.*', FRAME_OP_LENGTHS], MulExpr_dotExpand: ['.^', FRAME_OP_LENGTHS],
  MulExpr_dotSteps: ['.s', FRAME_OP_LENGTHS], MulExpr_dotJam: ['.j', FRAME_OP_LENGTHS], MulExpr_dotLens: ['.l', FRAME_OP_LENGTHS],
  MulExpr_dotZip: ['.,', FRAME_OP_LENGTHS], MulExpr_lens: ['l', FRAME_OP_LENGTHS],
  MulExpr_pick: ['p', FRAME_OP_LENGTHS], MulExpr_atIndex: ['@', FRAME_OP_LENGTHS],
  PostfixExpr_drop: ['\\', FRAME_OP_LENGTHS], PostfixExpr_dropRand: ['\\', FRAME_OP_LENGTHS],
  PostfixExpr_stepsBare: ['s', FRAME_OP_LENGTHS], PostfixExpr_stepsArg: ['s', FRAME_OP_LENGTHS],
  PostfixExpr_dotsPost: [null, FRAME_OP_LENGTHS],
  PostfixExpr_delayBare: ['d', FRAME_OP_RESTS], PostfixExpr_delayArg: ['d', FRAME_OP_RESTS],
  PostfixExpr_anticBare: ['a', FRAME_OP_RESTS], PostfixExpr_anticArg: ['a', FRAME_OP_RESTS],
  MulExpr_rotate: ['~', FRAME_OP_RESTS], MulExpr_dotRotate: ['.~', FRAME_OP_RESTS], ZipExpr_zip: ['z', FRAME_OP_RESTS],
  MulExpr_motTimeScale: ['||', 'it is deprecated'],
};

// True if the chain of leftmost operands from a parse node reaches %, with
// no call on the way: the shape of a frame op in 13.0.
function leftChainIsFrame(node) {
  for (let n = node; ;) {
    if (n.ctorName === 'PriExpr_frame') return true;
    if (n.isTerminal() || n.ctorName === 'MulExpr_call') return false;
    if (n.ctorName === 'PriExpr_parens') { n = n.child(1); continue; }
    n = n.child(0);
  }
}

// % can stand in any operand position (14.0). An operator that refuses the
// frame is refused here, as in 13.0, when its left operand reaches % by the
// chain of leftmost operands with no call: the outermost one first. Anything
// else the run refuses when the left operand has the mark (see
// frameMarked), in a call too.
function checkFrameOpForm(expr) {
  const walk = n => {
    if (n.isTerminal()) return;
    const name = n.ctorName;
    // A removed operator (12.0) gives its own error, not a frame error.
    if (!_legacyStepsFoldLens && STEPS_FOLD_LENS_RULES[name]) throw stepsFoldLensError(n.child(1), STEPS_FOLD_LENS_RULES[name]);
    const refused = FRAME_OP_REFUSED[name];
    if (refused && leftChainIsFrame(n.child(0))) {
      // Postfix dots name the spelling that was written: ... or ..
      const op = refused[0] || n.child(1).sourceString;
      throw atEntryError(n, `"${op}" cannot work on the frame: ${refused[1]}. Use _, which has no such limit.`);
    }
    n.children.forEach(walk);
  };
  walk(expr);
}

// The rule of 13.0 that one part of a call tail stands for, or null for a
// call word or an operand.
function frameTailRule(c) {
  const kind = c.ctorName.startsWith('CallItem_') ? c.ctorName.slice('CallItem_'.length) : null;
  if (kind === 'bin') return `MulExpr_${BIN_BY_TEXT[c.child(0).sourceString.trim()]}`;
  if (kind === 'key') return 'MulExpr_key';
  const rename = { tie: 'tiePostfix', repeatRand: 'repeatPostRand', repeatName: 'repeatPostName' };
  if (CALL_POSTFIX.has(kind)) return `PostfixExpr_${rename[kind] || kind}`;
  return null;
}

// The text of the refused operator of one part of a call tail.
function frameTailOp(c) {
  const refused = FRAME_OP_REFUSED[frameTailRule(c)];
  return (refused && refused[0]) || c.child(0).sourceString.trim();
}

// The parse actions, with the refusal of the frame on each operator of
// FRAME_OP_REFUSED (14.0): the node gets the error it gives at the run when
// its left operand has the mark. The text is the parse error of 13.0.
function withFrameRefusals(actions) {
  for (const [rule, [op, why]] of Object.entries(FRAME_OP_REFUSED)) {
    const f = actions[rule];
    if (!f) continue;
    const wrapped = function (...args) {
      return noteFrameRefusal(f.apply(this, args), this, op || args[1].sourceString, why);
    };
    Object.defineProperty(wrapped, 'length', { value: f.length });
    actions[rule] = wrapped;
  }
  return actions;
}

// Give an operator node its refusal of the frame: node is the parse node of
// the operator, whose start is the place of the error.
function noteFrameRefusal(ast, node, op, why) {
  if (!ast || typeof ast !== 'object' || !frameLeftSlot(ast)) return ast;
  const source = node.source;
  Object.defineProperty(ast, 'frameRefuse', {
    configurable: true,
    value: () => {
      const e = atEntryError({ source }, `"${op}" cannot work on the frame: ${why}. Use _, which has no such limit.`);
      e.frameRefusal = true;
      return e;
    },
  });
  return ast;
}

// Where the left operand of an operator node is: [holder, key], or null.
function frameLeftSlot(ast) {
  if (ast instanceof ZipInfix) return [ast.parts, 0];
  if ('x' in ast) return [ast, 'x'];
  if ('expr' in ast) return [ast, 'expr'];
  return null;
}

// A declaration stands above the first expression statement, once.
function checkFrameDeclPlace(node) {
  if (_frameDecl) {
    throw atEntryError(node, 'A program has one frame declaration. Remove the second "%.duration = N".');
  }
  if (_seenExprStmt) {
    throw atEntryError(node, 'The frame declaration "%.duration = N" must stand above the first expression of the program. Move it to the top. Definitions can come before it.');
  }
}

function frameDeclValueError(node, what) {
  return atEntryError(node, `The frame duration takes a number, a fraction or arithmetic on numbers, such as "%.duration = 16 * 4". It takes no ${what}.`);
}

// True if an arithmetic AST holds a property read.
function usesMemberAccess(node) {
  if (node instanceof MemberAccess) return true;
  if (node && typeof node === 'object' && 'left' in node && 'right' in node) {
    return usesMemberAccess(node.left) || usesMemberAccess(node.right);
  }
  return false;
}

// X : A.duration repeats X A.duration times. That is seldom what is meant, so a
// count that is a direct .duration read warns and names the fill (12.0). Only a
// direct read: not through a name and not inside arithmetic.
function noteCountFromDuration(rn, spec, inMot = false) {
  if (!(spec instanceof MemberAccess) || spec.propName !== 'duration') return;
  if (rn.numChildren !== 1 || rn.child(0).ctorName !== 'MemberAccess') return;
  const read = rn.sourceString.trim();
  const fill = spec.frame ? ': %' : `: | ${read}`;
  const what = spec.frame ? 'the frame' : 'that time';
  _parseWarnings.push({
    kind: 'count-from-duration',
    name: read,
    position: rn.source.startIdx,
    message: inMot
      // A count on a pip, inside a mot (12.0): there is no fill inside a mot.
      ? `": ${read}" is a count: it repeats the pip ${read} times. There is no fill inside a mot. To repeat a mot until it lasts ${what}, write "${fill}" after the mot.`
      : `": ${read}" is a count: it repeats the mot ${read} times. To repeat the mot until it lasts ${what}, write "${fill}".`,
  });
}

// X | \N is a drop on the one pip "X |", so it leaves no pips. A pipe before
// the backslash is taken as a slip for the divide form | /N, and the warning
// names it. Returns true when it warned, so that the run gives no drop-all
// warning for the same operator.
function notePipeThenDrop(exprNode, bsNode, countNode) {
  const pip = exprNode.sourceString.trim();
  if (!pip.endsWith('|')) return false;
  const n = countNode.sourceString.trim();
  const position = bsNode.source.startIdx;
  if (_parseWarnings.some(w => w.kind === 'pipe-then-drop' && w.position === position)) return true;
  _parseWarnings.push({
    kind: 'pipe-then-drop',
    name: '\\',
    position,
    message: `"| \\${n}" is a drop, not a duration: it drops pips from the one pip "${pip}"${Number(n) === 0 ? '' : ', and the result has no pips'}. To divide the time of the pip by ${n}, write "| /${n}".`,
  });
  return true;
}

// One constructor per binary operator of MulExpr (14.0). The 13.0 parse
// actions and the tail of a call (resolveCall) share them. left parses the
// left operand when called, so that each operator keeps its order of checks
// and parses.
const BIN = {
  mul(left, _times, y) {
    return new Mul(left(), y.parse());
  },
  expand(left, _hat, y) {
    return new Expand(left(), y.parse());
  },
  dotStar(left, _dotStar, y) {
    return new Dot(left(), y.parse());
  },
  dotExpand(left, _dotHat, y) {
    return new DotExpand(left(), y.parse());
  },
  jam(left, j, y) {
    if (!_legacyJam) throw atEntryError(j, JAM_ERRORS.j);
    const op = new LegacyJamOp(left(), y.parse());
    op.opPos = j.source.startIdx; // read by tools/migrate-jam.js
    return op;
  },
  dotJam(left, _dj, y) {
    if (_legacyJam) return new LegacyDotJam(left(), y.parse());
    if (!_legacyRhythm) throw atEntryError(_dj, RHYTHM_ERRORS.jam);
    return new DotJam(left(), y.parse());
  },
  dur(left, d, y) {
    if (!_legacyJam) throw atEntryError(d, JAM_ERRORS.d);
    return new DotJam(left(), y.parse());
  },
  dotDur(left, dd, y) {
    if (!_legacyJam) throw atEntryError(dd, JAM_ERRORS['.d']);
    return new DotJam(left(), y.parse());
  },
  steps(left, op, y) {
    if (!_legacyStepsFoldLens) throw stepsFoldLensError(op, 's');
    return new Steps(left(), y.parse());
  },
  dotSteps(left, op, y) {
    if (!_legacyStepsFoldLens) throw stepsFoldLensError(op, '.s');
    return new DotSteps(left(), y.parse());
  },
  oldSteps(_left, arrow, _y) {
    throw stepsArrowError(arrow, '->', '[0, 3] * [0...2]');
  },
  oldDotSteps(_left, arrow, _y) {
    throw stepsArrowError(arrow, '.->', '[0, 3] . [[0...2]]');
  },
  mirror(_left, op, _y) {
    throw mirrorRemovedError(op, 'm');
  },
  dotMirror(_left, op, _y) {
    throw mirrorRemovedError(op, '.m');
  },
  lens(left, op, y) {
    if (!_legacyStepsFoldLens) throw stepsFoldLensError(op, 'l');
    return new Lens(left(), y.parse());
  },
  dotLens(left, op, y) {
    if (!_legacyStepsFoldLens) throw stepsFoldLensError(op, '.l');
    return new DotLens(left(), y.parse());
  },
  dotTie(_left, op, _y) {
    throw dotTieRemovedError(op);
  },
  dotZip(left, _dotcomma, y) {
    return new DotZip(left(), y.parse());
  },
  fold(left, op, y) {
    if (!_legacyStepsFoldLens) throw stepsFoldLensError(op, 'f');
    return new FoldOp(left(), y.parse());
  },
  pick(left, _p, y) {
    return new PickOp(left(), y.parse());
  },
  dot(left, _dot, y) {
    return new Dot(left(), y.parse());
  },
  rotate(left, _tilde, y) {
    return new RotateOp(left(), y.parse());
  },
  dotRotate(left, _dottilde, y) {
    return new DotRotate(left(), y.parse());
  },
  key(left, _k, spec) {
    return new KeyOp(left(), spec.parse());
  },
  atIndex(left, _at, y) {
    return new AtIndexOp(left(), y.parse());
  },
  displace(left, _gt, y) {
    return new DisplaceOp(left(), y.parse());
  },
  // || is the old mot timeScale operator (11.1). It still runs.
  motTimeScale(left, _doublePipe, y) {
    return new MotTimeScaleOp(left(), y.parse(), msg => atEntryError(y, msg));
  },
};

// One constructor per postfix operator (14.0), shared as BIN is. left parses
// the operand when called. leftNode is anything with a sourceString: the
// operand's parse node, or the text of the left side of a call.
const POST = {
  dropRand(left, leftNode, backslash, rn) {
    const piped = notePipeThenDrop(leftNode, backslash, rn);
    return new DropTransform(left(), rn.parse(), backslash.source.startIdx, piped);
  },
  subdivide(left) {
    return new Subdivide(left());
  },
  tie(left) {
    return new TieOp(left());
  },
  // Postfix dots (13.0): X ... fills each leap of X; X .. keeps only the
  // notes between its pips.
  dotsPost(left, dots) {
    return new DotsPost(left(), dots.sourceString === '..');
  },
  // Delay and anticipation (12.2): move the boundaries between pips.
  delay(left, arg) { return new BoundaryShift(left(), arg ? arg.parse() : null, 1); },
  antic(left, arg) { return new BoundaryShift(left(), arg ? arg.parse() : null, -1); },
  // X : | T fills the time T (12.0). T is a timeScale or a name.
  fill(left, target) {
    const saved = _inFillTarget;
    _inFillTarget = true;
    let time;
    try { time = target.parse(); } finally { _inFillTarget = saved; }
    return new FillOp(left(), time);
  },
  repeatRand(left, rn) {
    const parsedExpr = left();
    const randSpec = rn.parse(); // number or RandomRange/RandomChoice
    noteCountFromDuration(rn, randSpec);
    // If the randSpec parsed to a plain number, behave like numeric repeat
    if (typeof randSpec === 'number') {
      const zero = new Pip(0, 1);
      zero._pipeOnly = true; // a time-only pip stays time-only through a repeat
      const zeroMot = new Mot(Array(randSpec).fill(zero));
      return new Mul(parsedExpr, zeroMot);
    }
    return new RepeatByCount(parsedExpr, randSpec);
  },
  // X : name repeats X as many times as the number bound to name.
  repeatName(left, ref) {
    return new RepeatByCount(left(), ref.parse());
  },
  // X : % (12.0) is X : | %.duration.
  fillFrame(left) {
    return new FillOp(left(), frameDurationRead());
  },
};

// User operators (14.0). The grammar reads a call word after a complete
// MulExpr, then a flat tail (CallItem in grammar.js). resolveCall groups it.
// In this version every call is an error: parseInternal then gives the parse
// error of 13.0, so a program that does not parse under 13.0 gets the same
// message as before. callSummary (in _cruxInternals) runs the grouping alone,
// for the tests.

// The shapes callSummary passes: { name: 'bin' | 'post' }, or null.
let _callShapes = null;
// The summaries of the calls of the parse in progress, under callSummary.
let _callProbe = null;

// True if a parse node holds a call (14.0).
function cstHasCall(node) {
  if (node.ctorName === 'MulExpr_call') return true;
  return !node.isTerminal() && node.children.some(cstHasCall);
}

// True if a parse node holds a rhythm word (16.1).
function cstHasWord(node) {
  if (node.ctorName === 'rhythmWord') return true;
  return !node.isTerminal() && node.children.some(cstHasWord);
}

// The shape of a call from the free holes of its name: 'bin' when it has
// a free _ and a free $, 'post' when it has a free _ and no free $, null when
// it is not an operator.
function shapeOfHoles(holes) {
  if (!holes || !holes.has('_')) return null;
  return holes.has('$') ? 'bin' : 'post';
}

// The shape of a call of `name`, from the table of the parse in progress.
function callShape(name) {
  if (_callShapes) return _callShapes[name] ?? null;
  return shapeOfHoles(tableHoles(name));
}

// The holes as a short text, to keep on a call and compare at the use.
const holesKey = holes => [...(holes || [])].sort().join('');

// A name in the place of an operator that cannot be called there. The
// error says why, by what the name is.
function notAnOperatorError(n, name) {
  const holes = _callShapes ? null : tableHoles(name);
  if (!_callShapes && !holes) {
    // A glued operator letter (9.0): x l3 is x l 3 when l3 is not a name.
    const glued = /^([adfjklmpstz])([A-Za-z0-9_]+)$/.exec(name);
    if (glued) {
      const [, op, rest] = glued;
      let where = '';
      try { where = n.source.getLineAndColumnMessage(); } catch (e) { /* no position */ }
      return new Error(`${where}"${op}" is an operator and must not touch what follows it. Write "${op} ${rest}", not "${name}", or use another name if "${name}" is a name.`);
    }
    return atEntryError(n, `"${name}" stands where an operator goes, but no name "${name}" is defined above. A user operator is a name defined with _, as in "${name} = _ * [0, 7]", above the line that calls it.`);
  }
  if (holes && holes.has('$')) {
    return atEntryError(n, `"${name}" has $ but no _, so it cannot be called: it is a helper. Use it inside a definition that has _, as in "take = _ p ${name}".`);
  }
  if (holes && holes.has('%')) {
    return atEntryError(n, `"${name}" has only the frame % open, so it takes no operand. Write it alone as a statement.`);
  }
  return atEntryError(n, `"${name}" stands where an operator goes, but its definition has no _, so it is not a user operator. Write an operator between the two, as in "X, ${name}" or "X * ${name}".`);
}

// The binary operators of a call tail, by their text, to their BIN names.
const BIN_BY_TEXT = {
  '.*': 'dotStar', '.^': 'dotExpand', '.s': 'dotSteps', '.->': 'oldDotSteps', '.j': 'dotJam',
  '.d': 'dotDur', '.m': 'dotMirror', '.l': 'dotLens', '.t': 'dotTie', '.,': 'dotZip',
  s: 'steps', '->': 'oldSteps', j: 'jam', d: 'dur', m: 'mirror', l: 'lens', f: 'fold', p: 'pick',
  '*': 'mul', '^': 'expand', '.~': 'dotRotate', '.': 'dot', '~': 'rotate', '@': 'atIndex',
  '>': 'displace', '||': 'motTimeScale',
};

// The postfix kinds of a call tail (CallItem_<kind>).
const CALL_POSTFIX = new Set(['subdivide', 'tie', 'dotsPost', 'delayArg', 'delayBare', 'anticArg', 'anticBare',
  'fill', 'repeatRand', 'repeatName', 'fillFrame', 'dropRand']);

// Apply one postfix item of a call tail to an operand. left parses the
// operand; leftNode has the operand's text (for the drop warning).
function applyCallPostfix(kind, n, left, leftNode, sum) {
  const c = i => n.child(i);
  switch (kind) {
    case 'subdivide': return { ast: POST.subdivide(left), sum: `(/ ${sum})` };
    case 'tie': return { ast: POST.tie(left), sum: `(t ${sum})` };
    case 'dotsPost': return { ast: POST.dotsPost(left, c(0)), sum: `(${c(0).sourceString} ${sum})` };
    case 'delayArg': return { ast: POST.delay(left, c(1)), sum: `(d ${sum} ${c(1).sourceString.trim()})` };
    case 'delayBare': return { ast: POST.delay(left, null), sum: `(d ${sum})` };
    case 'anticArg': return { ast: POST.antic(left, c(1)), sum: `(a ${sum} ${c(1).sourceString.trim()})` };
    case 'anticBare': return { ast: POST.antic(left, null), sum: `(a ${sum})` };
    case 'fill': return { ast: POST.fill(left, c(2)), sum: `(: | ${sum} ${c(2).sourceString.trim()})` };
    case 'repeatRand': return { ast: POST.repeatRand(left, c(1)), sum: `(: ${sum} ${c(1).sourceString.trim()})` };
    case 'repeatName': return { ast: POST.repeatName(left, c(1)), sum: `(: ${sum} ${c(1).sourceString.trim()})` };
    case 'fillFrame': return { ast: POST.fillFrame(left), sum: `(: % ${sum})` };
    case 'dropRand': return { ast: POST.dropRand(left, leftNode, c(0), c(1)), sum: `(\\ ${sum} ${c(1).sourceString.trim()})` };
    default: throw new Error(`Crux: unknown postfix in a call: ${kind}`);
  }
}

// Group the tail of a call, left to right, as the binary operators are. A
// binary call takes the next operand: a PriExpr or a name, with the postfixes
// that follow it, since a postfix binds tighter than a binary operator. A
// postfix anywhere else applies to all of the left side: A nb t is (A nb) t.
// Returns { ast, summary }.
function resolveCall(node, leftNode, wordNode, tail) {
  const items = [{ kind: 'word', node: wordNode }];
  for (const it of tail.children) {
    const c = it.child(0);
    items.push({ kind: c.ctorName.slice('CallItem_'.length), node: c });
  }
  const base = node.source.startIdx;
  const textBefore = n => ({ sourceString: node.sourceString.slice(0, n.source.startIdx - base) });
  let acc = leftNode.parse();
  let sum = leftNode.sourceString.trim();
  for (let i = 0; i < items.length;) {
    const { kind, node: n } = items[i];
    if (kind === 'word') {
      const name = n.sourceString;
      const shape = callShape(name);
      if (shape === 'post') {
        acc = newCall(name, 'post', acc, null, n);
        sum = `(${name} ${sum})`;
        i++;
        continue;
      }
      if (shape !== 'bin') throw notAnOperatorError(n, name);
      const r = items[i + 1];
      // A one-letter name that is also an operator letter (t, d, a, p...) is
      // the right operand when it is defined: [1] pair t, with t = [7].
      const letterName = r && (r.kind === 'letterOperand'
        || (['tie', 'delayBare', 'anticBare'].includes(r.kind) && tableHoles(r.node.sourceString.trim()) !== undefined));
      if (!r || (r.kind !== 'operand' && r.kind !== 'propOperand' && r.kind !== 'word' && !letterName)) {
        throw atEntryError(n, `"${name}" takes a right operand, as in "X ${name} 3". Nothing that can be an operand follows it.`);
      }
      let right = r.kind === 'word' || letterName
        ? new Ref(r.node.sourceString.trim(), r.node.source.startIdx)
        : r.node.children[r.node.children.length - 1].parse();
      let rsum = r.node.sourceString.trim();
      let j = i + 2;
      for (; j < items.length && CALL_POSTFIX.has(items[j].kind); j++) {
        const prev = right;
        const out = applyCallPostfix(items[j].kind, items[j].node, () => prev, r.node, rsum);
        right = out.ast;
        rsum = out.sum;
      }
      acc = newCall(name, 'bin', acc, right, n);
      sum = `(${name} ${sum} ${rsum})`;
      i = j;
      continue;
    }
    const prev = acc;
    if (kind === 'bin') {
      const op = n.child(0);
      const text = op.sourceString.trim();
      acc = BIN[BIN_BY_TEXT[text]](() => prev, op, n.child(1));
      sum = `(${text} ${sum} ${n.child(1).sourceString.trim()})`;
    } else if (kind === 'key') {
      acc = BIN.key(() => prev, n.child(0), n.child(1));
      sum = `(k ${sum} ${n.child(1).sourceString.trim()})`;
    } else if (CALL_POSTFIX.has(kind)) {
      const out = applyCallPostfix(kind, n, () => prev, textBefore(n), sum);
      acc = out.ast;
      sum = out.sum;
    } else {
      const before = node.sourceString.slice(0, n.source.startIdx - base).trim();
      const prevItem = items[i - 1];
      const post = prevItem && prevItem.kind === 'word' && callShape(prevItem.node.sourceString) === 'post';
      throw atEntryError(n, post
        ? `"${prevItem.node.sourceString}" takes no right operand, so "${n.sourceString.trim()}" after "${before}" has no operator before it. Write an operator, as in "${before}, ${n.sourceString.trim()}".`
        : `"${n.sourceString.trim()}" follows "${before}" with no operator between them. Write an operator, as in "${before}, ${n.sourceString.trim()}".`);
    }
    const refused = FRAME_OP_REFUSED[frameTailRule(n)];
    if (refused) noteFrameRefusal(acc, node, frameTailOp(n), refused[1]);
    i++;
  }
  return { ast: acc, summary: sum };
}

// tools/migrate-user-operators.js: the replace entries whose value names an
// open name, recorded by the parse in progress, or null.
let _entryProbe = null;

// An entry with no operator (11.1): the value replaces the target.
function replaceEntry(targetNode, valueNode, text) {
  if (_entryProbe) {
    const lone = valueNode.child(0).ctorName === 'SingleValue_refInMot';
    const name = /^[A-Za-z_][A-Za-z0-9_]*/.exec(valueNode.sourceString.trim());
    const holes = name && tableHoles(name[0]);
    if (holes && holes.has('_')) {
      _entryProbe.push({ start: valueNode.source.startIdx, end: valueNode.source.endIdx, name: name[0], lone });
    }
  }
  const t = targetNode.parse();
  const value = motLiteralFromValues([valueNode.parse()]);
  return { first: t.first, last: t.last, between: t.between, target: t.text, expr: value, text, pos: targetNode.source.startIdx, replace: true };
}

// An entry @N name ... whose name is open (14.0): a call on the target. The
// value was read as the replace of 13.0, so the three shapes that can be a
// call are taken apart here: the name alone, name * [mot], and name * 2 (and
// other mot arithmetic, read as the mot expression). Any other shape is an
// error. Longer forms (@1 nb win 2) are read by chain.
function entryCall(entry, targetNode, valueNode, name, holes) {
  const text = entry.sourceString.trim();
  const target = targetNode.source.sourceString.slice(targetNode.source.startIdx, targetNode.source.endIdx).trim();
  const shape = shapeOfHoles(holes);
  const t = targetNode.parse();
  const nameNode = { source: valueNode.source };
  const call = () => {
    if (shape !== 'post') {
      throw atEntryError(entry, `at-index entry "${text}": "${name}" takes a right operand, as in "${target} ${name} 2".`);
    }
    return newCall(name, 'post', t, null, nameNode);
  };
  // The case of SingleValue: a named alternative, or MotNum for mot arithmetic.
  let v = valueNode.child(0);
  let ast = null;
  if (v.ctorName === 'SingleValue_refInMot') {
    ast = call();
  } else if (v.ctorName === 'SingleValue_inlineMulRefMot') {
    ast = new Mul(call(), v.child(4).parse());
  } else if (v.ctorName === 'MotNum' && v.child(0).ctorName === 'MotNum_stepOrExpr') {
    // The mot reading of name * 2: the call takes the place of the name.
    const mulNode = v.child(0).child(0);
    const parsed = mulNode.parse();
    let node = parsed;
    let parent = null;
    while (node && !(node instanceof Ref) && node.x) { parent = node; node = node.x; }
    if (node instanceof Ref && node.name === name && parent) {
      parent.x = call();
      ast = parsed;
    }
  }
  if (!ast) {
    throw atEntryError(entry, `at-index entry "${text}": "${name}" is a user operator, so the entry calls it on ${target}, and "${valueNode.sourceString.trim().slice(name.length).trim()}" cannot follow the call here. To put the value of ${name} in place of the pip, write "${target} [${name}]"; to call it and go on, write an operator after it, as in "${target} ${name} * [0, 7]".`);
  }
  return { first: t.first, last: t.last, between: t.between, target: t.text, expr: ast, text, pos: targetNode.source.startIdx };
}

// A call of a user operator (14.0): name, 'bin' or 'post', the left operand,
// the right operand or null, the place of the name, and the free holes the
// name had where the call is written.
class Call {
  constructor(name, shape, left, right, pos = null, holes = '', where = '') {
    this.name = name;
    this.shape = shape;
    this.left = left;
    this.right = right;
    this.pos = pos;
    this.holes = holes;
    this.where = where; // "line L, col C", for errors
  }

  eval(env) {
    const binding = env.get(this.name);
    const caller = _callStack.length ? _callStack[_callStack.length - 1].name : null;
    const at = caller ? `where "${caller}" calls it` : 'where it is called';
    if (!(binding instanceof MacroBinding) || binding instanceof OperandBinding) {
      throw new Error(`${this.where ? this.where[0].toUpperCase() + this.where.slice(1) + ': ' : ''}"${this.name}" is called ${at}, but it is ${binding === undefined ? 'not defined' : 'not a user operator'} now.`);
    }
    const holes = holesOfBinding(binding, env);
    const shape = shapeOfHoles(holes);
    if (shape !== this.shape || holesKey(holes) !== this.holes) {
      const was = this.shape === 'bin' ? 'a right operand' : 'no right operand';
      const now = shape === 'bin' ? 'takes a right operand' : shape === 'post' ? 'takes no right operand' : 'is not a user operator';
      throw new Error(`${this.where ? this.where[0].toUpperCase() + this.where.slice(1) + ': ' : ''}"${this.name}" took ${was} ${at}, but it ${now} now. A call keeps the shape and the holes its name had where the call is written: define the new "${this.name}" under another name.`);
    }
    // The body reads _ and $ as lazy operands, with the hole bindings of
    // this place. Names are looked up where the body runs, as for any name.
    const body = new Map(env);
    const [left, right] = this.operands(env);
    body.set(GLOBAL_PLACEHOLDER_KEY, left);
    if (right) body.set('$', right);
    else body.delete('$');
    _callStack.push({ name: this.name, where: this.where });
    try {
      return binding.evalIn(body);
    } catch (e) {
      // Name the call once for each call it went through.
      if (e && typeof e.message === 'string' && !(e._cruxCalls && e._cruxCalls.has(this))) {
        if (!e._cruxCalls) Object.defineProperty(e, '_cruxCalls', { value: new Set() });
        e._cruxCalls.add(this);
        e.message += `\nIn the body of "${this.name}"${binding.where ? ` (defined at ${binding.where})` : ''}, called at ${this.where || 'an unknown place'}.`;
      }
      throw e;
    } finally {
      _callStack.pop();
    }
  }
}

// The operand bindings of this call. Inside the read of an operand, the nth
// evaluation of this call in that read gets the same bindings at every read,
// so that reading an operand twice replays its choices (twice = _, _ on
// ([{0...99}] hold)). Anywhere else each evaluation gets new bindings.
//
// The bindings are new at each use of a locked name, but their records are
// not: inside a lock, the nth evaluation of this call in one use has the same
// records at every use (w = [0] up up, with up ?= _ * [{0...9}], is the same
// at each w). In a frame op the lock is that of the op, so the voices share
// the records too (14.0).
Call.prototype.operands = function (env) {
  const keys = lockedOperandKeys(this);
  const make = () => {
    const made = [new OperandBinding(this.left, env, '_'), this.right ? new OperandBinding(this.right, env, '$') : null];
    if (keys) made.forEach((b, side) => { if (b) b.recordKey = keys[side]; });
    return made;
  };
  const scope = _operandReads[_operandReads.length - 1];
  if (!scope) return make();
  const n = scope.counts.get(this) || 0;
  scope.counts.set(this, n + 1);
  let made = scope.owner.nested.get(this);
  if (!made) scope.owner.nested.set(this, made = []);
  if (!made[n]) made[n] = make();
  return made[n];
};

// The reads of operands in progress, innermost last: { owner, counts }.
const _operandReads = [];

// The calls being evaluated, innermost last (14.0), for errors.
const _callStack = [];

// A new call node from the resolver, with the holes of the name where it is
// written and its place.
function newCall(name, shape, left, right, n) {
  const where = sourcePlace(n);
  const holes = _callShapes ? (shape === 'bin' ? '$_' : '_') : holesKey(tableHoles(name));
  return new Call(name, shape, left, right, n.source.startIdx, holes, where);
}

// The free holes of a binding: from the parse that made it, or worked out
// from its expression with the bindings of env.
function holesOfBinding(binding, env, busy = new Set()) {
  if (binding.holes) return binding.holes;
  // Worked out for this run only: a host's binding is not changed.
  const cache = runState().holesCache || (runState().holesCache = new WeakMap());
  if (cache.has(binding)) return cache.get(binding);
  if (busy.has(binding)) return new Set();
  busy.add(binding);
  const self = binding.self;
  const lookup = name => {
    const b = self && name === self.name ? (self.had ? self.prior : undefined) : env.get(name);
    return b instanceof MacroBinding ? holesOfBinding(b, env, busy) : b === undefined ? undefined : new Set();
  };
  const holes = freeHoles(binding.expr, lookup, true);
  busy.delete(binding);
  cache.set(binding, holes);
  return holes;
}

const s = g.createSemantics().addOperation('parse', withFrameRefusals({
  Prog_empty(_leadingNls, _trailingNls) {
    return new Prog([], []);
  },

  Prog_withContent(_leadingNls, firstSection, rests, _trailingNls) {
    const sections = [firstSection.parse()];
    const offsets = [0];
    // Where each section after the first starts: the position of its "!", in
    // the parsed text. parseWithWarnings maps them to the original source.
    const starts = [0];
    for (const r of rests.children) {
      const { offset, stmts, start } = r.parse();
      sections.push(stmts);
      offsets.push(offset);
      starts.push(start);
    }
    const prog = new Prog(sections, offsets);
    prog.sectionStarts = starts;
    prog.frameDeclared = _frameDecl ? _frameDecl.duration : null;
    return prog;
  },

  ProgRest(sep, section) {
    // sep.child(1) is the "!" of the separator.
    return { offset: sep.parse(), stmts: section.parse(), start: sep.child(1).source.startIdx };
  },

  SectionSep(_pre, bang, offsetOpt, _post) {
    checkBangLine(bang, offsetOpt);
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

  // An assignment whose expression uses _ depends on the voice a global op is
  // working on. It is deferred: bound with no evaluation, it adds nothing to
  // its section, and it is worked out each time a global op uses it. := with
  // _ is deferred the same way as =.
  EvalAssignStmt(name, _colonEquals, expr) {
    noteReservedName(name);
    const { parsed, usesPlaceholder, holes } = parseNotingPlaceholder(expr, name.sourceString);
    if (usesPlaceholder) return placed(new MacroAssign(name.sourceString, parsed, true, true, holes), name);
    return new EvalAssign(name.sourceString, parsed);
  },

  MacroAssignStmt(name, _equals, expr) {
    noteReservedName(name);
    const { parsed, usesPlaceholder, holes } = parseNotingPlaceholder(expr, name.sourceString);
    return placed(new MacroAssign(name.sourceString, parsed, true, usesPlaceholder, holes), name);
  },

  UnlockedAssignStmt(name, _equals, expr) {
    noteReservedName(name);
    const { parsed, usesPlaceholder, holes } = parseNotingPlaceholder(expr, name.sourceString);
    return placed(new MacroAssign(name.sourceString, parsed, false, usesPlaceholder, holes), name);
  },

  // %.duration = N (12.0). A declaration, not a statement of a voice.
  FrameDeclStmt_num(_pct, _dot, _duration, _eq, expr, _end) {
    checkFrameDeclPlace(this);
    const parsed = expr.parse();
    if (usesMemberAccess(parsed)) throw frameDeclValueError(this, 'property read');
    const n = typeof parsed === 'number' ? parsed : parsed.eval(new Map());
    if (!Number.isFinite(n) || n <= 0) {
      throw atEntryError(this, `The frame duration must be a number above 0, got ${expr.sourceString.trim()}.`);
    }
    _frameDecl = new FrameDecl(n);
    return _frameDecl;
  },

  FrameDeclStmt_other(_pct, _dot, _duration, _eq, expr) {
    checkFrameDeclPlace(this);
    const text = expr.sourceString;
    throw frameDeclValueError(this, text.includes('{') ? 'curly' : /[A-Za-z_]/.test(text) ? 'name' : 'mot');
  },

  ExprStmt(expr) {
    _seenExprStmt = true;
    const { parsed, written } = parseWritten(expr);
    // Only a call fills $ (14.0).
    if (written.has('$') || freeHoles(parsed, tableHoles, false).has('$')) {
      throw atEntryError(this, HOLE_OUTSIDE);
    }
    // The phase of the statement comes from its free holes (14.0): the holes
    // written in it, and the free holes of the names it uses.
    const holes = new Set([...written, ...freeHoles(parsed, tableHoles, false)]);
    // A frame op (12.0): a statement with a free %.
    if (holes.has('%')) {
      if (holes.has('_')) {
        throw atEntryError(this, 'A statement cannot have both _ and % as operands, or a name defined with _ and a % operand. Write the _ op and the frame op as two statements.');
      }
      checkFrameOpForm(expr);
      _seenFrameOp = true;
      return new FrameOpStmt(parsed, this.sourceString.trim(), this.source.startIdx);
    }
    // A statement with a free _ is a _ op (14.0): the _ written, or the _ of
    // an open name it uses (w alone, with w = _ * [0, 7], or win3).
    if (holes.has('_')) {
      if (_seenFrameOp) {
        throw atEntryError(this, 'This _ op is written after a frame op, but every _ op runs before the voices are placed in the frame. Move it above the frame ops.');
      }
      return new GlobalOpStmt(parsed);
    }
    return parsed;
  },

  FollowedByExpr_fby(x, _comma, y) {
    return new FollowedBy(x.parse(), y.parse());
  },

  // A comma before an elision: I, A <> B is I, (A <> B).
  FollowedByExpr_fbyElided(x, _comma, y) {
    return new FollowedBy(x.parse(), y.parse());
  },

  // A <> B <?> C is (A <> B) <?> C: each join compares against the result
  // so far.
  Elided(first, ops, rest) {
    if (!_elision) throw atEntryError(ops.child(0), `"${ops.child(0).sourceString}" (phrase elision) is turned off.`);
    let out = first.parse();
    for (let i = 0; i < ops.numChildren; i++) {
      const op = ops.child(i);
      const { width, optional, witness } = op.parse();
      out = new Elision(out, rest.child(i).parse(), width, optional, op.sourceString, op.source.startIdx, op.source.endIdx, sourcePlace(op), witness);
    }
    return out;
  },

  // <> and <?> share one pip. A width is a whole number above 0 in base ten,
  // with no leading zero, up to Number.MAX_SAFE_INTEGER.
  elisionOp_numeric(_lt, digits, question, _gt) {
    const text = digits.sourceString;
    const optional = question.numChildren > 0;
    if (text === '') return { width: 1, optional };
    const width = Number(text);
    if (/^0/.test(text)) throw elisionWidthError(this);
    if (!Number.isSafeInteger(width)) throw atEntryError(this, `"${this.sourceString}": the width of an elision is at most ${Number.MAX_SAFE_INTEGER}.`);
    return { width, optional };
  },

  elisionOp_malformed(_lt, _chars, _gt) {
    throw elisionWidthError(this);
  },

  // <Tail> (14.1): both sides share the whole value of Tail. The name must be
  // closed: a name with a free hole is a user operator, not a phrase.
  elisionOp_named(_lt, id, _gt) {
    const name = id.sourceString;
    const holes = tableHoles(name);
    if (holes && holes.size) throw atEntryError(this, `"${this.sourceString}": ${name} is a user operator (it has a free ${[...holes][0]}). The name in an elision is a phrase, a mot with no holes.`);
    return { width: null, optional: false, witness: new Ref(name, id.source.startIdx) };
  },

  elisionOp_namedOptional(_lt, id, _q, _gt) {
    throw atEntryError(this, `"${this.sourceString}": a named elision has no optional form yet. Write <${id.sourceString}> for a join that must hold, or <n?> with a count.`);
  },

  elisionOp_expression(_lt, chars, _gt) {
    const text = chars.sourceString;
    if (isRhythmWord(text)) {
      throw atEntryError(this, `"${this.sourceString}": between two phrases, angle brackets are an elision and take the name of a phrase. "${text}" is a rhythm. To join it to pitches write "[4, 2] . ${text}".`);
    }
    throw atEntryError(this, `"${this.sourceString}": an elision takes a count or a name in its brackets, with no space, as in <3> or <Tail>. For anything else, name the phrase first: T = ..., then <T>.`);
  },

  PostfixExpr_drop(expr, _h1, _backslash, _h2, n) {
    const piped = notePipeThenDrop(expr, _backslash, n);
    return new DropTransform(expr.parse(), Number(n.sourceString), _backslash.source.startIdx, piped);
  },

  PostfixExpr_dropRand(expr, _h1, _backslash, _h2, rn) {
    return POST.dropRand(() => expr.parse(), expr, _backslash, rn);
  },

  PostfixExpr_subdivide(expr, _slash) {
    return POST.subdivide(() => expr.parse());
  },

  PostfixExpr_tiePostfix(expr, _t) {
    return POST.tie(() => expr.parse());
  },

  PostfixExpr_dotsPost(expr, dots) {
    return POST.dotsPost(() => expr.parse(), dots);
  },

  // Postfix steps (12.1, 12.2) was replaced by postfix dots in 13.0.
  PostfixExpr_stepsBare(expr, s) {
    throw stepsPostRemovedError(s, expr.sourceString.trim(), null);
  },

  PostfixExpr_stepsArg(expr, s, arg) {
    throw stepsPostRemovedError(s, expr.sourceString.trim(), arg.sourceString.trim());
  },

  // Delay and anticipation (12.2): move the boundaries between pips.
  PostfixExpr_delayBare(expr, _d) { return POST.delay(() => expr.parse(), null); },
  PostfixExpr_delayArg(expr, _d, arg) { return POST.delay(() => expr.parse(), arg); },
  PostfixExpr_anticBare(expr, _a) { return POST.antic(() => expr.parse(), null); },
  PostfixExpr_anticArg(expr, _a, arg) { return POST.antic(() => expr.parse(), arg); },

  PostfixArg_frac(n, _slash, d) {
    return Number(n.sourceString) / Number(d.sourceString);
  },

  PostfixExpr_zipColumns(_expr, z) {
    throw atEntryError(z, 'postfix z was removed in Crux 10.0. Write (A, B, C)z as A z B z C. Binary z binds looser than the other binary operators, so (A * 2, B)z is A * 2 z B. tools/migrate-postfix-zip.js rewrites old programs.');
  },

  // Binary zip: A z B is (A, B)z. A z B z C is one three-way zip.
  // A parenthesised zip on the left, (A z B) z C, stays a single operand.
  ZipExpr_zip(x, _z, y) {
    const left = x.parse();
    const right = y.parse();
    // Flatten only an unparenthesised chain: the left node is itself a zip.
    const leftIsBareZip = left instanceof ZipInfix && x.numChildren === 1 && x.child(0).ctorName === 'ZipExpr_zip';
    return new ZipInfix(leftIsBareZip ? [...left.parts, right] : [left, right]);
  },

  PostfixExpr_repeatPost(expr, _h1, _colon, _h2, n) {
    const parsedExpr = expr.parse();
    const count = n.parse();

    // Multiply by a zero-mot of length N
    const zero = new Pip(0, 1);
    zero._pipeOnly = true; // so that a time-only pip stays time-only through a repeat
    const zeroMot = new Mot(Array(count).fill(zero));
    return new Mul(parsedExpr, zeroMot);
  },

  // X : | T fills the time T (12.0). T is a timeScale or a name.
  PostfixExpr_fill(expr, _h1, _colon, _h2, _pipe, _h3, target) {
    return POST.fill(() => expr.parse(), target);
  },

  PostfixExpr_repeatPostRand(expr, _h1, _colon, _h2, rn) {
    return POST.repeatRand(() => expr.parse(), rn);
  },

  PostfixExpr_repeatPostName(expr, _h1, _colon, _h2, ref) {
    return POST.repeatName(() => expr.parse(), ref);
  },

  // A call (14.0): see resolveCall.
  MulExpr_call(left, word, tail) {
    const { ast, summary } = resolveCall(this, left, word, tail);
    if (_callProbe) _callProbe.push(summary);
    return ast;
  },

  MulExpr_mul(x, _times, y) {
    return BIN.mul(() => x.parse(), _times, y);
  },

  MulExpr_expand(x, _hat, y) {
    return BIN.expand(() => x.parse(), _hat, y);
  },

  MulExpr_dotStar(x, _dotStar, y) {
    return BIN.dotStar(() => x.parse(), _dotStar, y);
  },

  MulExpr_dotExpand(x, _dotHat, y) {
    return BIN.dotExpand(() => x.parse(), _dotHat, y);
  },

  MulExpr_jam(x, j, y) {
    return BIN.jam(() => x.parse(), j, y);
  },

  MulExpr_dotJam(x, _dj, y) {
    return BIN.dotJam(() => x.parse(), _dj, y);
  },

  MulExpr_dur(x, d, y) {
    return BIN.dur(() => x.parse(), d, y);
  },

  MulExpr_dotDur(x, dd, y) {
    return BIN.dotDur(() => x.parse(), dd, y);
  },

  // s, .s, f, l and .l were removed in 12.0. They still parse, to give an
  // error that names the form to write (or, for tools/migrate-steps-fold-lens.js,
  // to run as before).
  MulExpr_steps(x, op, y) {
    return BIN.steps(() => x.parse(), op, y);
  },

  MulExpr_dotSteps(x, op, y) {
    return BIN.dotSteps(() => x.parse(), op, y);
  },

  MulExpr_oldSteps(_x, arrow, _y) {
    return BIN.oldSteps(() => _x.parse(), arrow, _y);
  },

  MulExpr_oldDotSteps(_x, arrow, _y) {
    return BIN.oldDotSteps(() => _x.parse(), arrow, _y);
  },

  

  // m and .m were removed in 7.0. They still parse, to give this error.
  MulExpr_mirror(_x, op, _y) {
    return BIN.mirror(() => _x.parse(), op, _y);
  },

  MulExpr_dotMirror(_x, op, _y) {
    return BIN.dotMirror(() => _x.parse(), op, _y);
  },

  MulExpr_lens(x, op, y) {
    return BIN.lens(() => x.parse(), op, y);
  },

  MulExpr_dotLens(x, op, y) {
    return BIN.dotLens(() => x.parse(), op, y);
  },
  // .t (cog tie) was removed in 15.0. It still parses, to give this error.
  MulExpr_dotTie(x, op, y) {
    return BIN.dotTie(() => x.parse(), op, y);
  },

  

  MulExpr_dotZip(x, _dotcomma, y) {
    return BIN.dotZip(() => x.parse(), _dotcomma, y);
  },

  MulExpr_fold(x, op, y) {
    return BIN.fold(() => x.parse(), op, y);
  },

  MulExpr_pick(x, _p, y) {
    return BIN.pick(() => x.parse(), _p, y);
  },

  MulExpr_dot(x, _dot, y) {
    return BIN.dot(() => x.parse(), _dot, y);
  },

  MulExpr_rotate(x, _tilde, y) {
    return BIN.rotate(() => x.parse(), _tilde, y);
  },
  MulExpr_dotRotate(x, _dottilde, y) {
    return BIN.dotRotate(() => x.parse(), _dottilde, y);
  },

  MulExpr_key(x, _k, spec) {
    return BIN.key(() => x.parse(), _k, spec);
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

  MulExpr_atIndex(x, _at, y) {
    return BIN.atIndex(() => x.parse(), _at, y);
  },

  MulExpr_displace(x, _gt, y) {
    return BIN.displace(() => x.parse(), _gt, y);
  },

  MulExpr_motTimeScale(x, doublePipe, y) {
    return BIN.motTimeScale(() => x.parse(), doublePipe, y);
  },

  PriExpr_globalPlaceholder(_underscore) {
    _writtenHoles.add('_');
    return new GlobalPlaceholder();
  },

  PriExpr_frame(_pct) {
    _writtenHoles.add('%');
    return new FramePlaceholder();
  },
  // A rhythm word (16.1): xoox is <x, o, o, x>. The parse action builds the
  // literal, so nothing after the parse knows which spelling was written.
  rhythmWord(_start, _first, _slashes, _rest) {
    return new RhythmLit(wordItems(this), this.sourceString);
  },
  PriExpr_wordRead(word, _dot, prop) {
    noteDeprecatedProperty(prop);
    const read = withSource(new MemberAccess(word.sourceString, prop.sourceString), this);
    // The literal to read, in place of a name in the environment.
    Object.defineProperty(read, 'literal', { value: word.parse() });
    return new Mot([new Pip(read, 1, null, this.source.startIdx)]);
  },
  AtIndexEntry_replaceDivision(targetNode, _h, _shape, valueNode, _end) {
    return replaceEntry(targetNode, valueNode, this.sourceString.trim());
  },
  AtIndexEntry_replaceRhythmWord(targetNode, _h, word, _end) {
    return replaceWithRhythm(targetNode, word, this);
  },
  rhythmWordGroup(word, _h, slash) {
    return { group: word.parse(), name: null, slash: slash.children.length > 0 };
  },
  MulExpr_wordNoOperator(left, word, _rest) {
    const text = left.sourceString.trim();
    throw atEntryError(word, `"${word.sourceString}" is a rhythm, and it follows "${text}" with no operator between them. Write an operator, as in "${text} . ${word.sourceString}".`);
  },
  wordInMot(_shape, word, rest) {
    const text = word.sourceString;
    const prop = /^\s*\.\s*(count|duration|length|indexes)(?![A-Za-z0-9_])/.exec(rest.sourceString);
    if (prop) {
      const read = `${text}.${prop[1]}`;
      throw atEntryError(this, `Inside a mot, a property of a rhythm stands in parentheses: write "(${read})" for "${read}".`);
    }
    throw atEntryError(this, `"${text}" is a rhythm, and a pitch mot cannot hold a rhythm. Join them with ".", as in "[4, 2] . ${text}".`);
  },

  PriExpr_ref(name) {
    return new Ref(name.sourceString, name.source.startIdx);
  },
  // $ (14.0): the right operand of a call, read as a name.
  PriExpr_dollar(_d) {
    _writtenHoles.add('$');
    return new Ref('$', this.source.startIdx);
  },
  PriExpr_pipAsMot(pip) {
    return new Mot([pip.parse()]);
  },
  PriExpr_numAsMot(n) {
    return new Mot([new Pip(n.parse(), 1, null, n.source.startIdx)]);
  },

  PriExpr_mot(_openBracket, body, _closeBracket) {
    return motLiteralFromValues(body.parse().values);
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
    let innermost = null; // the operator nearest the target
    let n = expr;
    for (;;) {
      if ((n.ctorName === 'ZipExpr' || n.ctorName === 'MulExpr' || n.ctorName === 'PostfixExpr' || n.ctorName === 'PriExpr') && n.numChildren === 1) {
        n = n.child(0);
      } else if (n.ctorName.startsWith('MulExpr_') || n.ctorName === 'ZipExpr_zip' || n.ctorName.startsWith('PostfixExpr_')) {
        // 12.1: a postfix right after the target applies to it (@1..2 s, @1 t).
        ops++;
        innermost = n.ctorName;
        n = n.child(0);
      } else {
        break;
      }
    }
    // 12.2: d or a directly on a single target has no boundary to move.
    if (n.ctorName === 'PriExpr_atTarget' && innermost && /^PostfixExpr_(delay|antic)/.test(innermost)
        && !n.sourceString.includes('..')) {
      const target = n.sourceString.trim();
      const op = innermost.startsWith('PostfixExpr_delay') ? 'd' : 'a';
      const i = Number(target.slice(1));
      const range = i === 0 ? '@0...1' : `@${i - 1}...${i}`;
      const fix = range + text.slice(target.length);
      throw atEntryError(this, `at-index entry "${text}": "${op}" moves the boundary between two pips, so its target must be a range. Write "${fix}" for the boundary before pip ${i === 0 ? 1 : i}.`);
    }
    if (ops === 0 || n.ctorName !== 'PriExpr_atTarget') {
      const at = n.ctorName === 'PriExpr_atTarget' ? n : expr;
      if (at === n && n.sourceString.includes('..') && /\s/.test(n.sourceString.trim())) {
        // @2 ... 3 is the index range @2...3, written with spaces (13.0).
        const target = n.sourceString.trim().replace(/\s+/g, '');
        throw atEntryError(this, `at-index entry "${text}" is the index range ${target} with no operator and no value. Write an operator or a value after it, as in "${target} * -3", "${target} 7" or "${target} ...".`);
      }
      const target = at.sourceString.trim().split(/\s/)[0];
      throw atEntryError(this, `at-index entry "${text}" needs an operator or a value after ${target}, as in "${target} * -3" or "${target} 7".`);
    }
    // "@3 .5" reads as the dot operator, but looks like a number. Refused, so
    // that it does not mean one or the other in silence.
    const afterTarget = expr.sourceString.trim().slice(n.sourceString.trim().length);
    if (/^\s*\.\d/.test(afterTarget)) {
      const target = n.sourceString.trim();
      const value = afterTarget.trim();
      throw atEntryError(this, `at-index entry "${text}" is ambiguous. To put the number in place of the pip write "${target} 0${value}"; to add it write "${target} * 0${value}"; for the dot operator write "${target} . ${value.slice(1)}".`);
    }
    const saved = _atEntryTargetStart;
    _atEntryTargetStart = n.source.startIdx;
    let ast;
    try { ast = expr.parse(); } finally { _atEntryTargetStart = saved; }
    const t = n.child(0).parse(); // the AtTarget, for its indices
    return { first: t.first, last: t.last, between: t.between, target: t.text, expr: ast, text, pos: n.source.startIdx };
  },

  // An entry with no operator (11.1): the value replaces the target, the one
  // pip or the whole range. "@6 7" gives a pip of duration 1; "@2 [5, 4]"
  // puts two pips in the place of one; "@4 []" removes the pip.
  // @N name ... (14.0): the replace of 13.0, read first so that a call in
  // chain does not take it.
  AtIndexEntry_replaceWord(_t, _h0, word, targetNode, _h, valueNode, _end) {
    // An open name in an entry is a call (14.0): @1 nb, @1 nb * [0, 7],
    // @1 nb * 2. A closed name replaces the target, as in 13.0.
    const name = word.sourceString;
    const holes = tableHoles(name);
    if (!_entryProbe && holes && holes.has('_')) return entryCall(this, targetNode, valueNode, name, holes);
    // An open name with no free _ (a helper with $) cannot be called, and is
    // not a value either.
    if (!_entryProbe && holes && holes.size) throw notAnOperatorError(word, name);
    return replaceEntry(targetNode, valueNode, this.sourceString.trim());
  },

  AtIndexEntry_replace(targetNode, _h, valueNode, _end) {
    return replaceEntry(targetNode, valueNode, this.sourceString.trim());
  },

  // @N <x | 4>: a rhythm replaces the target.
  AtIndexEntry_replaceRhythm(targetNode, _h, lit, _end) {
    return replaceWithRhythm(targetNode, lit, this);
  },

  // T.pips, T.acts: a half of a bon. _ and $ are the holes of a user operator.
  halfRead(obj, _dot, prop) {
    const name = obj.sourceString;
    let read;
    if (name === '_') {
      _writtenHoles.add('_');
      read = new GlobalPlaceholder();
    } else {
      if (name === '$') _writtenHoles.add('$');
      read = new Ref(name, obj.source.startIdx);
    }
    return new HalfRead(read, prop.sourceString, name);
  },

  // (X).pips, (X).acts.
  PriExpr_parenHalf(_open, e, _close, suffix) {
    return new HalfRead(e.parse(), suffix.sourceString.slice(1), '(...)');
  },

  // Rhythm mots: <x, o, o, x | 8>. A rhythm word is above, at rhythmWord.
  rhythmLiteral(_lt, _h1, first, _h2, _comma, _h3, rest, _h4, _gt) {
    return new RhythmLit([first.parse(), ...rest.children.map(c => c.parse())], this.sourceString);
  },
  rhythmPip(body, _h1, _pipe, _h2, scale) {
    const item = body.parse();
    const sc = scale.children[0];
    item.scale = sc ? sc.parse() : null;
    item.pos = this.source.startIdx;
    const { line, col } = lineAndCol(this);
    item.where = line ? `Line ${line}, col ${col}: ` : '';
    return item;
  },
  rhythmAct(letter) {
    return { act: letter.sourceString };
  },
  rhythmGroup(node, _h, slash) {
    const group = node.ctorName === 'ident' ? new Ref(node.sourceString, node.source.startIdx) : node.parse();
    return { group, name: node.ctorName === 'ident' ? node.sourceString : null, slash: slash.children.length > 0 };
  },
  rhythmScale_fraction(num, _h1, _slash, _h2, den) {
    const n = num.sourceString === '' ? 1 : Number(num.sourceString);
    const d = Number(den.sourceString);
    if (d === 0) throw atEntryError(this, `"${this.sourceString}": a duration cannot be divided by zero.`);
    if (n === 0) throw atEntryError(this, 'A duration in a rhythm must be above zero.');
    return n / d;
  },
  rhythmScale_decimal(_a, _dot, _b) {
    const v = Number(this.sourceString);
    if (!(v > 0)) throw atEntryError(this, 'A duration in a rhythm must be above zero.');
    return v;
  },
  rhythmScale_whole(_digits) {
    const v = Number(this.sourceString);
    if (!(v > 0)) throw atEntryError(this, 'A duration in a rhythm must be above zero.');
    return v;
  },
  rhythmScale_hole(_d) {
    _writtenHoles.add('$');
    return new NumRef('$');
  },
  rhythmScale_name(name) {
    return new NumRef(name.sourceString);
  },

  // @N % (14.0): the frame replaces the target.
  AtIndexEntry_replaceFrame(targetNode, _h, _pct, _end) {
    _writtenHoles.add('%');
    const t = targetNode.parse();
    return { first: t.first, last: t.last, between: t.between, target: t.text, expr: new FramePlaceholder(), text: this.sourceString.trim(), pos: targetNode.source.startIdx };
  },

  PriExpr_atTarget(t) {
    if (this.source.startIdx !== _atEntryTargetStart) {
      const text = this.sourceString.trim();
      throw atEntryError(this, `"${text}" can only start an at-index entry, as in X @ [${text} * 2].`);
    }
    return t.parse();
  },

  // @a...b is inclusive; @a..b selects the pips strictly between (13.0).
  AtTarget_range(_at, a, dots, b) {
    return new AtTarget(a.parse(), b.parse(), this.sourceString.trim(), dots.sourceString === '..');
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
    return subdivide(mot, this);
  },

  NestedElem_nestedSubdivide(node, _slash) {
    // node is a NestedMotLiteral followed by /
    const body = node.children[1];
    const parsed = body.parse();
    return subdivide(parsed, this);
  },

  NestedElem_single(x) {
    if (!_legacyRhythm && REST_ENTRY.test(x.sourceString.trim())) throw atEntryError(x, RHYTHM_ERRORS.rest);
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
    refuseRestEntries(values);
    return { kind: 'absolute', values: values.parse() };
  },
  
  

  Entry_repeatPip(value, _h1, _colon, _h2, count) {
    // Pip-level repetition: [0: 3] or [0|/2 : 4]
    const spec = count.parse();
    noteCountFromDuration(count, spec, true);
    return new RepeatPip(value.parse(), spec);
  },

  Entry_plain(value) {
    return value.parse();
  },


  SingleValue(x) {
    return x.parse();
  },
  SingleValue_diad(left, _h1, _amp, _h2, right) {
    const l = left.parse();
    // A range on the right of & may take "|": [0 & 2...4 | 2] is the
    // duration of the diad. Anywhere else "|" on a range is an error (13.0).
    const saved = _diadRangeStart;
    _diadRangeStart = right.source.startIdx;
    let r;
    try { r = right.parse(); } finally { _diadRangeStart = saved; }
    return new DiadOp(l, r);
  },
  SingleValue_motSubdivide(node, _slash) {
    // node is a MotLiteral followed by /
    const body = node.children[1];
    const parsed = body.parse();
    const mot = new Mot(parsed.values);
    return subdivide(mot, this);
  },
  SingleValue_nestedSubdivide(node, _slash) {
    // node is a NestedMotLiteral followed by /
    const body = node.children[1];
    const parsed = body.parse();
    return subdivide(parsed, this);
  },
  SingleValue_inlineMulMots(aNode, _h1, _star, _h2, bNode) {
    // [X] * [Y] inside a mot is the fan add of X and Y, as it is outside.
    return new NestedMotExpr(new Mul(aNode.parse(), bNode.parse()));
  },
  SingleValue_inlineMulRefMot(name, _h1, _star, _h2, motNode) {
    // Convert `ident * [mot]` inside a Mot into a NestedMotExpr of the Mul
    noteHoleName(name.sourceString);
    const ref = new Ref(name.sourceString, name.source.startIdx);
    const rhs = motNode.parse(); // Mot
    return new NestedMotExpr(new Mul(ref, rhs));
  },
  SingleValue_refInMot(name) {
    // Treat bare identifier inside a Mot as a nested subdivision of the referenced motif
    noteHoleName(name.sourceString);
    return new NestedMotExpr(new Ref(name.sourceString, name.source.startIdx));
  },
  SingleValue_exprInMot(_op, expr, _cp) {
    // Parenthesized expression inside Mot; subdivide its evaluated Mot
    return new NestedMotExpr(expr.parse());
  },
  DiadValue_refInDiad(name) {
    noteHoleName(name.sourceString);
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
  // The pin of 13.0 (14.0 writes ==).
  seedSuffix_oldPin(_sigil, chars) {
    const name = chars.sourceString;
    if (_legacyPins) {
      return name ? { mode: 'frozenSeeded', seed: stringToSeed(name) } : { mode: 'frozen', seed: null };
    }
    throw atEntryError(this, `The pin of a curly is "==" since Crux 14.0: write "==${name}", not "$${name}", right after the "}". tools/migrate-user-operators.js rewrites old programs.`);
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

  // {a...b} picks one whole number from a to b; {a..b} one of the whole
  // numbers strictly between (13.0). Ends that hold no name are checked here.
  CurlyEntry_range(range) {
    const r = range.parse(); // a Range of two points
    const between = r.ops[0] === 'between';
    const a = constantEnd(r.start);
    const b = constantEnd(r.end);
    if (a !== null && b !== null) {
      const problem = curlyRangeProblem(a, b, between, range.sourceString.trim());
      if (problem) throw atEntryError(range, problem);
    }
    return new RandomRange(r.start, r.end, r.startPos, r.endPos, between);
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
    noteHoleName(name.sourceString);
    return new Ref(name.sourceString, name.source.startIdx);
  },

  CurlyEntry_member(ma) {
    return ma.parse();
  },

  NumRef(name) {
    noteHoleName(name.sourceString);
    return new NumRef(name.sourceString);
  },

  // ---- Arithmetic with names, inside a mot only ----
  RefRange(start, op, end) {
    return new Range(start.parse(), end.parse(), start.source.startIdx, end.source.startIdx, [], [], [op.parse()]);
  },
  // [a...b] or a chain [a...b..c]. Points between the first and the last go
  // to Range.via, and the operator before each point to Range.ops.
  MotRange(first, ops, rest) {
    // Parse in source order: first, via..., last
    const start = first.parse();
    const kinds = ops.children.map(o => o.parse());
    const parsed = rest.children.map(e => ({ value: e.parse(), pos: e.source.startIdx }));
    const last = parsed.pop();
    return new Range(
      start, last.value, first.source.startIdx, last.pos,
      parsed.map(e => e.value), parsed.map(e => e.pos), kinds,
    );
  },
  // ... is inclusive, .. is the notes between. -> is the old spelling of
  // ... (13.0) and reads the same.
  rangeOp(_op) {
    const text = this.sourceString;
    return text === '..' ? 'between' : 'inclusive';
  },
  RefStep(expr) {
    return expr.parse();
  },
  // "|" on a range is an error (13.0).
  MotNum_rangeWithTimeMulPipeImplicit(_range, _h1, _pipe, _h2, _ts) {
    throw rangePipeError(this);
  },
  MotNum_rangeWithTimeDivPipe(_range, _h1, _pipe, _h2, _slash, _h3, _d) {
    throw rangePipeError(this);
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
    // A call is never part of mot arithmetic (14.0): when the mot reading
    // holds one, keep the arithmetic, as 13.0 does. Nor is a rhythm word: x/o
    // in a mot divides two names.
    if (!arithUsesName(arith) || mulExpr.source.endIdx !== step.source.endIdx || cstHasCall(mulExpr) || cstHasWord(mulExpr)) {
      return new Pip(arith, 1, null, pos);
    }
    let where = '';
    try { const lc = step.source.getLineAndColumn(); where = `Line ${lc.lineNum}, col ${lc.colNum}: `; } catch (e) { /* no position */ }
    return new ArithOrMotExpr(arith, mulExpr.parse(), pos, where + step.sourceString.trim());
  },
  MotNum_withTimeMulPipeImplicit(n, _h1, _pipe, _h2, ts) {
    return new Pip(n.parse(), ts.parse(), null, n.source.startIdx);
  },
  MotNum_withTimeMulPipe(n, _h1, _pipe, _h2, _star, _h3, m) {
    return new Pip(n.parse(), m.parse(), null, n.source.startIdx);
  },
  MotNum_withTimeDivPipe(n, _h1, _pipe, _h2, _slash, _h3, d) {
    const divisor = d.parse();
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice || holdsRead(divisor)) {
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
    noteDeprecatedProperty(prop);
    return withSource(new MemberAccess(obj.sourceString, prop.sourceString), this);
  },

  // %.duration (12.0): the frame duration. The frame has no pip count.
  MemberAccess_frame(_pct, _dot, prop) {
    if (prop.sourceString !== 'duration') {
      throw atEntryError(this, `The frame has no pip count, so "%.${prop.sourceString}" is an error. %.duration is the frame duration.`);
    }
    return frameDurationRead();
  },

  PostfixExpr_fillFrame(expr, _h1, _colon, _h2, _pct) {
    return POST.fillFrame(() => expr.parse());
  },

  // $.count, $.duration, $.indexes (14.0): the right operand of a call.
  MemberAccess_dollar(_d, _dot, prop) {
    noteDeprecatedProperty(prop);
    _writtenHoles.add('$');
    return withSource(new MemberAccess('$', prop.sourceString, '$'), this);
  },

  // [A win 2, 9]: a call in a mot needs parentheses (14.0).
  SingleValue_bareCall(_name, _word, expr) {
    const text = expr.sourceString.trim();
    throw atEntryError(expr, `Inside a mot, a call stands in parentheses: write "(${text})" for "${text}". Without them, "*" and the other signs in a mot are arithmetic.`);
  },

  MemberAccess_placeholder(_underscore, _dot, prop) {
    noteDeprecatedProperty(prop);
    _writtenHoles.add('_');
    // Marked, so that a name spelled as the key is not read as _ (14.0).
    const read = withSource(new MemberAccess(GLOBAL_PLACEHOLDER_KEY, prop.sourceString, '_'), this);
    Object.defineProperty(read, 'placeholder', { value: true }); // not enumerable: the AST shape stays as before
    return read;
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

  Range(start, op, end) {
    // Record source positions for the range endpoints so tools can locate them in source
    const a = start.parse();
    const kind = op.parse();
    const b = end.parse();
    const aPos = start.source.startIdx;
    const bPos = end.source.startIdx;
    return new Range(a, b, aPos, bPos, [], [], [kind]);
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

  number_decimal(_sign, _wholeDigits, _point, _fracDigits) {
    return parseFloat(this.sourceString);
  },

  // .5 is not a number since 13.0, so that 0...5 and A..5 read one way.
  number_leadingDot(_sign, _point, _digits) {
    const text = this.sourceString;
    throw atEntryError(this, `"${text}" is not a number: a decimal needs a digit before the point. Write "${text.replace('.', '0.')}".`);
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
    // A curly divisor, or one that holds a property read (12.0), is resolved at eval
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice || holdsRead(divisor)) {
      return new Pip(0, { _frac: true, num: 1, den: divisor }, sym.sourceString, sym.source.startIdx);
    }
    return new Pip(0, 1 / divisor, sym.sourceString, sym.source.startIdx);
  },

  Pip_withTimeMulPipe(n, _h1, _pipe, _h2, _star, _h3, m) {
    return new Pip(n.parse(), m.parse(), null, n.source.startIdx);
  },

  Pip_withTimeDivPipe(n, _h1, _pipe, _h2, _slash, _h3, d) {
    const divisor = d.parse();
    // A curly divisor, or one that holds a property read (12.0), is resolved at eval
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice || holdsRead(divisor)) {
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
    // A curly divisor, or one that holds a property read (12.0), is resolved at eval
    if (divisor instanceof RandomRange || divisor instanceof RandomChoice || holdsRead(divisor)) {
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

  // Range pip with pipe scaling (maps to cog-wise over expansion). Only on
  // the right of a diad, where it is the duration of the diad (13.0).
  Pip_rangeWithTimeMulPipeImplicit(range, _h1, _pipe, _h2, ts) {
    if (this.source.startIdx !== _diadRangeStart) throw rangePipeError(this);
    const r = range.parse();
    const tsVal = ts.parse();
    return new RangePipe(r, { kind: 'mul', factor: tsVal });
  },

  Pip_rangeWithTimeDivPipe(range, _h1, _pipe, _h2, _slash, _h3, d) {
    if (this.source.startIdx !== _diadRangeStart) throw rangePipeError(this);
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
    // If either is a RandNum, MemberAccess, or ArithExpr, return a special object for later resolution.
    // 12.0: also when either holds a property read (a curly of reads), or a name in a fill time.
    if (num instanceof RandomRange || num instanceof RandomChoice || num instanceof MemberAccess ||
        num instanceof ArithAdd || num instanceof ArithSub || num instanceof ArithMul || num instanceof ArithDiv ||
        den instanceof RandomRange || den instanceof RandomChoice || den instanceof MemberAccess ||
        den instanceof ArithAdd || den instanceof ArithSub || den instanceof ArithMul || den instanceof ArithDiv ||
        holdsRead(num) || holdsRead(den) || (_inFillTarget && (holdsName(num) || holdsName(den)))) {
      return { _frac: true, num: num, den: den };
    }
    return refuseWrittenNegative(this, num / den);
  },

  TimeScale_plain(n) {
    return refuseWrittenNegative(this, n.parse());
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

}));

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
  EvalAssignStmt(_name, _eq, expr) { return expr.collectRepeatSuffixRewrites(); },
  MacroAssignStmt(_name, _eq, expr) { return expr.collectRepeatSuffixRewrites(); },
  UnlockedAssignStmt(_name, _eq, expr) { return expr.collectRepeatSuffixRewrites(); },
  ExprStmt(expr) { return expr.collectRepeatSuffixRewrites(); },
  Expr(e) { return e.collectRepeatSuffixRewrites(); },
  FollowedByExpr_fby(x, _comma, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  FollowedByExpr_fbyElided(x, _comma, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  Elided(x, _ops, ys) { return [...x.collectRepeatSuffixRewrites(), ...ys.children.flatMap(y => y.collectRepeatSuffixRewrites())]; },
  PostfixExpr(x) { return x.collectRepeatSuffixRewrites(); },
  MulExpr(x) { return x.collectRepeatSuffixRewrites(); },
  ZipExpr(x) { return x.collectRepeatSuffixRewrites(); },
  // Explicit handlers for MulExpr variants to ensure traversal
  MulExpr_dotStar(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotExpand(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotJam(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotSteps(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_oldDotSteps(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_oldSteps(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotMirror(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotLens(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotTie(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotZip(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  ZipExpr_zip(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_steps(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_mirror(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_jam(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dur(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotDur(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_lens(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_mul(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_expand(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dot(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_rotate(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_dotRotate(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_fold(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_pick(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  MulExpr_key(x, _k, spec) { return [...x.collectRepeatSuffixRewrites(), ...spec.collectRepeatSuffixRewrites()]; },
  KeySpec_chromatic(_c) { return []; },
  KeySpec_path(_open, _entries, _close) { return []; },
  KeySpec_expr(expr) { return expr.collectRepeatSuffixRewrites(); },
  MulExpr_atIndex(x, _op, y) { return [...x.collectRepeatSuffixRewrites(), ...y.collectRepeatSuffixRewrites()]; },
  // A call (14.0): its left side only. The tail is left as written.
  MulExpr_call(x, _word, _tail) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_subdivide(x, _slash) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_zipColumns(x, _z) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_tiePostfix(x, _t) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_dotsPost(x, _d) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_stepsBare(x, _s) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_stepsArg(x, _s, _k) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_delayBare(x, _d) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_delayArg(x, _d, _n) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_anticBare(x, _a) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_anticArg(x, _a, _n) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_drop(x, _h1, _bs, _h2, _n) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_dropRand(x, _h1, _bs, _h2, _rn) { return x.collectRepeatSuffixRewrites(); },
  // Core targets: numeric :N, and :<RandNum> only when it's a number literal
  PostfixExpr_repeatPost(_expr, h1, _colon, _h2, n) {
    // A rhythm literal keeps its repeat: R * [0, 0] is the fan, not R twice.
    if (/^\(*\s*</.test(_expr.sourceString)) return [];
    const raw = String(n.sourceString).trim();
    let num = Number(raw);
    if (!Number.isFinite(num)) return [];
    num = Math.max(0, Math.trunc(num));
    const zeros = (num <= 0) ? '[]' : ('[' + Array(num).fill('0').join(', ') + ']');
    const start = h1.source.startIdx;
    const end = n.source.startIdx + n.sourceString.length;
    return [{ start, end, text: ' * ' + zeros }];
  },
  PostfixExpr_repeatPostName(x, _h1, _colon, _h2, _ref) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_fill(x, _h1, _colon, _h2, _pipe, _h3, _t) { return x.collectRepeatSuffixRewrites(); },
  PostfixExpr_fillFrame(x, _h1, _colon, _h2, _pct) { return x.collectRepeatSuffixRewrites(); },
  FrameDeclStmt_num(_p, _d, _du, _eq, _e, _end) { return []; },
  FrameDeclStmt_other(_p, _d, _du, _eq, _e) { return []; },
  PostfixExpr_repeatPostRand(_expr, h1, _colon, _h2, rn) {
    if (/^\(*\s*</.test(_expr.sourceString)) return [];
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

// The pins of 13.0 ("$" after a curly) in a parse tree (14.0, for
// tools/migrate-user-operators.js).
const pinSites = g.createSemantics().addOperation('pins', {
  _nonterminal(...children) { return children.flatMap(c => c.pins()); },
  _iter(...children) { return children.flatMap(c => c.pins()); },
  _terminal() { return []; },
  seedSuffix_oldPin(_sigil, chars) {
    return [{ start: this.source.startIdx, end: this.source.endIdx, name: chars.sourceString }];
  },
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
  EvalAssignStmt(_name, _eq, expr) { return expr.collectTs(); },
  MacroAssignStmt(_name, _eq, expr) { return expr.collectTs(); },
  UnlockedAssignStmt(_name, _eq, expr) { return expr.collectTs(); },
  ExprStmt(expr) { return expr.collectTs(); },
  Expr(e) { return e.collectTs(); },
  FollowedByExpr_fby(x, _comma, y) { return [...x.collectTs(), ...y.collectTs()]; },
  FollowedByExpr_fbyElided(x, _comma, y) { return [...x.collectTs(), ...y.collectTs()]; },
  Elided(x, _ops, ys) { return [...x.collectTs(), ...ys.children.flatMap(y => y.collectTs())]; },
  PostfixExpr(x) { return x.collectTs(); },
  MulExpr(x) { return x.collectTs(); },
  ZipExpr(x) { return x.collectTs(); },
  // Explicit handlers for each MulExpr variant to satisfy environments that don't use defaults
  MulExpr_dotStar(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotExpand(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotJam(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotSteps(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_oldDotSteps(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_oldSteps(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotMirror(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotLens(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotTie(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotZip(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  ZipExpr_zip(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_steps(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },

  MulExpr_mirror(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_jam(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dur(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotDur(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_lens(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  
  MulExpr_mul(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_expand(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dot(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_rotate(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_dotRotate(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_fold(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_pick(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  MulExpr_key(x, _k, spec) { return [...x.collectTs(), ...spec.collectTs()]; },
  KeySpec_chromatic(_c) { return []; },
  KeySpec_path(_open, _entries, _close) { return []; },
  KeySpec_expr(expr) { return expr.collectTs(); },
  MulExpr_atIndex(x, _op, y) { return [...x.collectTs(), ...y.collectTs()]; },
  // A call (14.0) and the parts of its tail.
  MulExpr_call(x, _word, tail) { return [...x.collectTs(), ...tail.collectTs()]; },
  CallItem(item) { return item.collectTs(); },
  CallItem_subdivide(_s) { return []; },
  CallItem_tie(_t) { return []; },
  CallItem_dotsPost(_d) { return []; },
  CallItem_delayArg(_d, _n) { return []; },
  CallItem_delayBare(_d) { return []; },
  CallItem_anticArg(_a, _n) { return []; },
  CallItem_anticBare(_a) { return []; },
  CallItem_fill(_colon, _pipe, t) { return t.collectTs(); },
  CallItem_repeatRand(_colon, rn) { return rn.collectTs(); },
  CallItem_repeatName(_colon, _ref) { return []; },
  CallItem_fillFrame(_colon, _pct) { return []; },
  CallItem_dropRand(_bs, rn) { return rn.collectTs(); },
  CallItem_bin(_op, y) { return y.collectTs(); },
  CallItem_key(_k, spec) { return spec.collectTs(); },
  CallItem_word(_w) { return []; },
  CallItem_operand(x) { return x.collectTs(); },
  CallItem_letterOperand(_l, _end) { return []; },
  CallItem_propOperand(_n, _d, _p, x) { return x.collectTs(); },
  PriExpr_dollar(_d) { return []; },
  MemberAccess_dollar(_d, _dot, _p) { return []; },
  SingleValue_bareCall(_l, _w, _x) { return []; },
  PostfixExpr_subdivide(x, _slash) { return x.collectTs(); },
  PostfixExpr_zipColumns(x, _z) { return x.collectTs(); },
  PostfixExpr_tiePostfix(x, _t) { return x.collectTs(); },
  PostfixExpr_dotsPost(x, _d) { return x.collectTs(); },
  PostfixExpr_stepsBare(x, _s) { return x.collectTs(); },
  PostfixExpr_stepsArg(x, _s, _k) { return x.collectTs(); },
  PostfixExpr_delayBare(x, _d) { return x.collectTs(); },
  PostfixExpr_delayArg(x, _d, _n) { return x.collectTs(); },
  PostfixExpr_anticBare(x, _a) { return x.collectTs(); },
  PostfixExpr_anticArg(x, _a, _n) { return x.collectTs(); },
  PostfixExpr_repeatPost(expr, _h1, _colon, _h2, _n) { return expr.collectTs(); },
  PostfixExpr_repeatPostRand(expr, _h1, _colon, _h2, rn) { return [...expr.collectTs(), ...rn.collectTs()]; },
  PostfixExpr_repeatPostName(expr, _h1, _colon, _h2, _ref) { return expr.collectTs(); },
  // The fill time is a timeScale: its index is collected with the others.
  PostfixExpr_fill(expr, _h1, _colon, _h2, _pipe, _h3, t) { return [...expr.collectTs(), ...t.collectTs()]; },
  PostfixExpr_fillFrame(expr, _h1, _colon, _h2, _pct) { return expr.collectTs(); },
  FrameDeclStmt_num(_p, _d, _du, _eq, _e, _end) { return []; },
  FrameDeclStmt_other(_p, _d, _du, _eq, _e) { return []; },
  // A property read holds no timeScale literal.
  MemberAccess_prop(_o, _d, _p) { return []; },
  MemberAccess_placeholder(_o, _d, _p) { return []; },
  MemberAccess_frame(_o, _d, _p) { return []; },
  PostfixExpr_drop(x, _h1, _bs, _h2, _n) { return x.collectTs(); },
  PostfixExpr_dropRand(x, _h1, _bs, _h2, rn) { return [...x.collectTs(), ...rn.collectTs()]; },
  PriExpr_globalPlaceholder(_underscore) { return []; },
  PriExpr_ref(_name) { return []; },
  PriExpr_mot(_ob, body, _cb) { return body.collectTs(); },
  PriExpr_atIndexMot(_ob, atIndexList, _cb) { return atIndexList.collectTs(); },
  AtIndexList(list) { return list.collectTs(); },
  AtIndexEntry_chain(_at, expr, _end) { return expr.collectTs(); },
  AtIndexEntry_replace(_target, _h, value, _end) { return value.collectTs(); },
  AtIndexEntry_replaceRhythm(_target, _h, _lit, _end) { return []; },
  AtIndexEntry_replaceRhythmWord(_target, _h, _word, _end) { return []; },
  AtIndexEntry_replaceDivision(_target, _h, _shape, value, _end) { return value.collectTs(); },
  rhythmWord(_start, _first, _slashes, _rest) { return []; },
  PriExpr_wordRead(_word, _dot, _prop) { return []; },
  MulExpr_wordNoOperator(_left, _word, _rest) { return []; },
  wordInMot(_shape, _word, _chars) { return []; },
  rhythmLiteral(_lt, _h1, _first, _h2, _comma, _h3, _rest, _h4, _gt) { return []; },
  halfRead(_obj, _dot, _prop) { return []; },
  PriExpr_parenHalf(_open, e, _close, _suffix) { return e.collectTs(); },
  AtIndexEntry_replaceWord(_t, _h0, _w, _target, _h, value, _end) { return value.collectTs(); },
  AtIndexEntry_replaceFrame(_t, _h, _pct, _end) { return []; },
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

  Range(_a, _op, _b) { return []; },
  Pip_noTimeScale(_n) { return []; },
  RefRange(_a, _op, _b) { return []; },
  MotRange(_a, _ops, _rest) { return []; },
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

  // Entry with repetition
  Entry_repeatPip(value, _h1, _colon, _h2, count) {
    return [...value.collectTs(), ...count.collectTs()];
  },
  Entry_plain(value) { return value.collectTs(); },

  number_decimal(_sign, _wholeDigits, _point, _fracDigits) { return []; },
  number_leadingDot(_sign, _point, _digits) { return []; },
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
      if (stmt instanceof GlobalOpStmt || stmt instanceof FrameDecl || stmt instanceof FrameOpStmt) continue;
      if (stmt instanceof MacroAssign && stmt.deferred) {
        env.set(stmt.name, stmt.expr);
        continue;
      }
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

  interp(seedEnv, options = {}) {
    // seedEnv (optional): bindings supplied by the host, e.g. the globals another
    // program defined (see golden.crux_env). Copied, so this program's own
    // assignments overlay locally and the caller's map is not changed.
    const env = seedEnv ? new Map(seedEnv) : new Map();
    for (const [name, binding] of Object.entries(PRIMITIVE_OPERATORS)) {
      if (!env.has(name)) env.set(name, binding);
    }
    // The frame duration Crux knows before it evaluates a voice (12.0): the
    // declared one, else the one the host passes (options.frameDuration).
    const host = options && options.frameDuration != null ? options.frameDuration : null;
    const declared = this.frameDeclared ?? null;
    let frame = declared !== null ? { duration: declared, source: 'declared' }
      : host !== null ? { duration: host, source: 'host' } : null;
    env.delete(FRAME_KEY);
    if (frame) env.set(FRAME_KEY, frame.duration);
    const sections = [];
    const sectionOffsets = [];
    const sectionIndex = []; // the section of each voice, for warnings
    const globalOps = [];
    const frameOps = [];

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
        if (result instanceof FrameOpMarker) {
          frameOps.push(result.stmt);
          continue;
        }
        if (result === DEFERRED_ASSIGN || result === FRAME_DECL) continue;
        lastValue = result;
        hasNonGlobalStmt = true;
      }

      if (!hasNonGlobalStmt) continue;

      sections.push(lastValue);
      sectionOffsets.push(offset);
      sectionIndex.push(secIdx);
    }

    for (const { expr } of globalOps) {
      for (let i = 0; i < sections.length; i++) {
        env.set('__globalPlaceholder__', sections[i]);
        sections[i] = expr.eval(env);
      }
    }
    env.delete('__globalPlaceholder__');

    // A voice that is a rhythm with no pitches is silent and takes its time.
    if (!_keepActs) for (let i = 0; i < sections.length; i++) sections[i] = silenceActs(sections[i]);
    for (let i = 0; i < sections.length; i++) sections[i] = spreadOrnaments(sections[i]);

    // The frame duration from the voices, when it was not known: the end of
    // the longest voice after the _ ops, offset included. A tie goes to the
    // first voice.
    // Whether the run had made an open or frozen choice when it found the
    // frame duration from the voices (frame-random below).
    let randomFrame = false;
    if (!frame) {
      randomFrame = runState().draws > 0;
      frame = { duration: 0, source: 'none' };
      for (let i = 0; i < sections.length; i++) {
        const end = (sectionOffsets[i] || 0) + motTime(sections[i]);
        if (frame.source === 'none' || (end > frame.duration && !sameTime(end, frame.duration))) {
          frame = { duration: end, source: `voice ${i + 1}` };
        }
      }
      env.set(FRAME_KEY, frame.duration);
    }
    // In use when the program declares the frame or has a frame op.
    const frameUsed = declared !== null || frameOps.length > 0;
    if (frameUsed && randomFrame && frame.source.startsWith('voice')) {
      noteRunWarning({
        kind: 'frame-random', name: '%.duration', position: frameOps.length ? frameOps[0].position : 0,
        message: 'The frame duration follows random choices, so it can change from run to run. Set %.duration to fix it.',
      });
    }

    // Prepend a leading rest to each voice that has a positive entry offset.
    // This places the voice at absolute time N in the arrangement timeline by
    // consuming N units of silence at the head of the voice mot. Done after
    // global ops so the offset never gets transformed by them.
    // With the frame in use (12.0) placement does this and more: see placeVoice.
    if (frameUsed) {
      for (let i = 0; i < sections.length; i++) {
        const position = (this.sectionStarts && this.sectionStarts[sectionIndex[i]]) || 0;
        sections[i] = placeVoice(sections[i], sectionOffsets[i] || 0, frame.duration, i + 1, position);
      }
      runFrameOps(frameOps, sections, env);
    } else {
      for (let i = 0; i < sections.length; i++) {
        const offset = sectionOffsets[i] || 0;
        if (offset > 0 && sections[i] && Array.isArray(sections[i].values)) {
          const restPip = new Pip(0, offset, 'r');
          sections[i] = new Mot([restPip, ...sections[i].values]);
        }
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

    // duration: the end of the longest voice, as time (12.0): the sum of the
    // absolute values of the timeScales (motTime). Before 12.0 it added signed
    // timeScales, so [0 | 3, 1 | -2] reported 1. With the frame in use, a
    // duration within the tolerance of the frame duration is the frame duration.
    let duration = 0;
    for (const mot of sections) {
      if (mot && mot.values) duration = Math.max(duration, motTime(mot));
    }
    if (frameUsed && sameTime(duration, frame.duration)) duration = frame.duration;

    return {
      sections,
      pip_count,
      pip_depth,
      duration,
      quanta_count: duration,
      frame: { duration: frame.duration, source: frame.source, used: frameUsed },
    };
  }
}

// Placement (12.0): with the frame in use every voice lasts the frame
// duration F. The offset becomes a leading rest. A voice that ends before F
// gets one rest at its end, and an empty voice is one rest of F. A voice that
// goes past F is cut at F, as a fill cuts, and a voice that enters at or after
// F is one rest of F. Both give a voice-cut warning with the time lost. Every
// choice was made when the voice was evaluated: its pips are fixed here.
function placeVoice(mot, offset, F, voice, position) {
  // A placed voice holds positive time. A sign means something only on the
  // right of * or ^, and a placed voice is always on the left.
  const content = mot.values.map(positiveTime);
  const time = motTime({ values: content });
  const round = x => Number(x.toFixed(9));
  if (offset > F || sameTime(offset, F)) {
    noteRunWarning({
      kind: 'voice-cut', name: `voice ${voice}`, voice, lost: round(time), position,
      message: `Voice ${voice} enters at ${round(offset)}, at or after the end of the frame at ${round(F)}, so it is one rest of ${round(F)}. Time lost: ${round(time)}.`,
    });
    return new Mot([padRest(F)]);
  }
  if (content.length === 0) return new Mot([padRest(F)]);
  const values = offset > 0 ? [padRest(offset), ...content] : content;
  const end = offset + time;
  if (sameTime(end, F)) return new Mot(endOnF(values, F));
  if (end < F) return new Mot(endOnF([...values, padRest(F - end)], F));
  const { values: kept, cut } = cutAtTime(values, F);
  if (cut) markPlacementCut(kept[kept.length - 1], values[kept.length - 1], kept.length - 1);
  noteRunWarning({
    kind: 'voice-cut', name: `voice ${voice}`, voice, lost: round(end - F), position,
    message: `Voice ${voice} lasts ${round(end)}, past the end of the frame at ${round(F)}. It is cut at ${round(F)}. Time lost: ${round(end - F)}.`,
  });
  // A cut stops within the tolerance of F: end on F, as every voice does.
  return new Mot(endOnF(kept, F));
}

// A copy of a pip with a positive timeScale, or the pip itself.
function positiveTime(p) {
  if (!(p.timeScale < 0)) return p;
  const q = clonePip(p);
  q.timeScale = -p.timeScale;
  return q;
}

// A rest that placement adds: of the offset, at the end, or for a whole voice.
// The trace gives it no origin (src/fold/trace.js).
function padRest(time) {
  const r = new Pip(0, time, 'r');
  r.padRest = true;
  return r;
}

// A voice that ends within the tolerance of F ends on F. The difference goes
// to the last pip that has more time than the difference, so that no pip goes
// to zero or below. So an operator that repeats the voice does not repeat the
// difference too.
function endOnF(values, F) {
  let total = 0;
  for (const p of values) total += pipTime(p);
  const diff = F - total;
  if (diff === 0 || values.length === 0) return values;
  for (let i = values.length - 1; i >= 0; i--) {
    const time = pipTime(values[i]);
    if (time + diff > 0 && time > Math.abs(diff)) {
      const q = clonePip(values[i]);
      q.timeScale = time + diff;
      return [...values.slice(0, i), q, ...values.slice(i + 1)];
    }
  }
  return values;
}

// The frame ops (12.0), in the order written, on each placed voice. % is the
// voice. The right side makes its choices once for all voices: each op has a
// lock record, as a locked name has (enterLock). The first voice records the
// choices and the others replay them. The record is keyed (14.0): by the
// curly and its evaluation number in the voice, so that a voice that
// evaluates a curly more times than another does not shift the choices of the
// others. The operands of each call share keyed records across the voices, as
// in any lock (lockedOperandKeys). After each op every voice must last the same
// time.
function runFrameOps(frameOps, sections, env) {
  // A host binding can run Crux inside a frame op: keep the outer state.
  const saved = [_inFrameOps, _markScope, _frameVoice];
  _inFrameOps = true;
  _markScope = null;
  try {
    runFrameOpsInner(frameOps, sections, env);
  } finally {
    [_inFrameOps, _markScope, _frameVoice] = saved;
  }
}

// The index of the voice the frame op in progress works on.
let _frameVoice = 0;

// True while the frame ops run.
let _inFrameOps = false;

// The generator for a count drawn on a mot: the mot's own, else Math.random.
// A placed voice, and what an operator makes of it, is a new mot with no
// generator. In a frame op such a mot draws from the run generator, so that a
// seeded run gives the same count each time (12.0). Outside the frame ops
// nothing changes.
function motRng(mot) {
  return mot._rng || (_inFrameOps ? runRng() : null) || Math.random;
}

function runFrameOpsInner(frameOps, sections, env) {
  for (const op of frameOps) {
    const record = { locked: true };
    for (let i = 0; i < sections.length; i++) {
      env.set(FRAME_VOICE_KEY, sections[i]);
      _frameVoice = i;
      const leave = enterLock(record);
      try {
        // A frame op can bring a sign back (% , [0 | -1]): store positive time
        // again. The voice keeps no mark.
        const out = requireMot(op.expr.eval(env));
        // A frame op makes at most MAX_FILL_PIPS pips, as a fill does (14.0).
        if (out.values.length > MAX_FILL_PIPS) {
          throw new Error(`The frame op "${op.text}" made more than ${MAX_FILL_PIPS} pips (MAX_FILL_PIPS) for a voice.`);
        }
        if (out.values.some(p => p.timeScale < 0)) sections[i] = new Mot(out.values.map(positiveTime));
        else if (out.frameMark) {
          sections[i] = copyMot(out);
          delete sections[i].frameMark;
        } else sections[i] = out;
      } finally {
        leave();
      }
    }
    // The tolerance grows with the time: many additions drift (12.0).
    const times = sections.map(motTime);
    // A time that is not finite (% * [0 | /0]) is an error (14.0).
    const lost = times.find(t => !Number.isFinite(t));
    if (lost !== undefined) {
      throw new Error(`The frame op "${op.text}" made a voice whose time is not finite (${lost}). A frame op must keep a finite time.`);
    }
    if (times.some(t => Math.abs(t - times[0]) >= TIME_EPSILON * Math.max(1, Math.abs(times[0])))) {
      throw new Error(`The frame op "${op.text}" made voices of different lengths (${times.map(t => Number(t.toFixed(9))).join(', ')}). A frame op must keep the voices the same length.`);
    }
  }
  env.delete(FRAME_VOICE_KEY);
}

// Under crux_trace a pip has an origin (src/fold/trace.js). A pip that
// placement shortened gets a frame that says so, as a fill's cut pip does.
function markPlacementCut(q, p, index) {
  if (!p.origin) return;
  q.origin = {
    kind: 'op', op: 'place', app: 0, exact: true, copy: 0, index,
    arg: { step: 0, ts: q.timeScale / p.timeScale }, cut: true, next: p.origin,
  };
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
  constructor(name, expr, locked = true, deferred = false, holes = null) {
    this.name = name;
    this.expr = expr;
    this.locked = locked;
    // deferred: the expression uses _, so it has a value only inside a global
    // op. Bound with no evaluation; the statement adds nothing to its section.
    this.deferred = deferred;
    // The free holes of the expression (14.0), as the parse found them.
    this.holes = holes || new Set();
    this.where = ''; // "line L, col C" of the name, for errors in calls
  }

  eval(env) {
    // Store the expression AST itself (wrapped to distinguish from evaluated values).
    // A name used in its own definition, A = A * [1, 0], means the binding A
    // had before this statement. Names are otherwise looked up when used, so
    // without this the definition would expand into itself without end.
    const self = refersToName(this.expr, this.name, env)
      ? { name: this.name, had: env.has(this.name), prior: env.get(this.name) }
      : null;
    const binding = new MacroBinding(this.expr, this.locked, self, this.name);
    binding.holes = this.holes;
    binding.where = this.where;
    env.set(this.name, binding);
    if (this.deferred) return DEFERRED_ASSIGN;
    // Evaluate once to return the "preview" value, but don't store that.
    // For a locked name this is the first use: it makes the record.
    return withLock(binding, () => this.expr.eval(binding.envFor(env)));
  }
}

// Wrapper to distinguish macro bindings from evaluated Mot values
class MacroBinding {
  constructor(expr, locked = true, self = null, name = null) {
    this.expr = expr;
    this.locked = locked;
    this.self = self; // { name, had, prior } when expr uses its own name
    this.name = name;
  }

  // The environment to evaluate expr in: env itself, or, when expr uses its
  // own name, env with that name bound to what it was before the definition.
  envFor(env) {
    if (!this.self) return env;
    const e = new Map(env);
    if (this.self.had) e.set(this.self.name, this.self.prior);
    else e.delete(this.self.name);
    return e;
  }

  evalIn(env) {
    // A cycle that refersToName cannot see (a name defined after the
    // definitions that use it) would otherwise end in a stack overflow.
    if (++_macroDepth > MAX_MACRO_DEPTH) {
      _macroDepth = 0;
      throw new Error(`'${this.name}' expands into itself. A name used in its own definition means its earlier value; define that value first.`);
    }
    try {
      return withLock(this, () => this.expr.eval(this.envFor(env)));
    } finally {
      if (_macroDepth > 0) _macroDepth--;
    }
  }
}

// An operand of a call (14.0): the operand's expression, with the hole
// bindings of the place of the call, read lazily by the body as _ or $. It is
// locked: it makes its choices once for the call, and each call has its own
// record. An operand that is a locked name keeps that name's record, since
// the innermost locked binding records.
class OperandBinding extends MacroBinding {
  constructor(expr, env, name) {
    super(expr, true, null, name);
    this.env = env;
    this.holes = new Set();
    // The target of the @ entry the call stands in, if any: an entry in the
    // body must not change what the operand's @N reads.
    this.targets = _atTargets.length ? _atTargets.slice() : null;
    // The operands of the calls inside this operand, kept for its lifetime.
    this.nested = new Map();
  }

  envFor(_env) {
    return this.env;
  }

  evalIn(_env) {
    _operandReads.push({ owner: this, counts: new Map() });
    const saved = this.targets ? _atTargets.splice(0, _atTargets.length, ...this.targets) : null;
    try {
      return withLock(this, () => this.expr.eval(this.env));
    } finally {
      if (saved) _atTargets.splice(0, _atTargets.length, ...saved);
      _operandReads.pop();
    }
  }
}

const MAX_MACRO_DEPTH = 500;
let _macroDepth = 0;

// True if the AST uses `name` as a reference (Ref, NumRef, or name.count),
// also through the definitions of other names it uses: in A = C, [9] with
// C = A * [2], A is used through C.
function refersToName(ast, name, env) {
  // scope: names that a definition with a previous self reads as its earlier
  // binding (14.0), on the way down. Such a name is not the current `name`.
  const seenBindings = new Set();
  const lookup = (other, scope) => (scope.has(other) ? scope.get(other) : env && env.get(other));
  const via = (node, scope) => {
    const other = node instanceof MemberAccess ? node.objName : node.name;
    const b = lookup(other, scope);
    if (!(b instanceof MacroBinding) || seenBindings.has(b)) return false;
    seenBindings.add(b);
    let inner = scope;
    if (b.self) {
      inner = new Map(scope);
      inner.set(b.self.name, b.self.had ? b.self.prior : undefined);
    }
    return walk(b.expr, inner, new Set());
  };
  const names = node => (node instanceof MemberAccess ? node.objName : node.name);
  const walk = (node, scope, seen) => {
    if (!node || typeof node !== 'object' || seen.has(node)) return false;
    seen.add(node);
    const isUse = node instanceof Ref || node instanceof NumRef || node instanceof MemberAccess || node instanceof Call;
    if (isUse) {
      // A call uses its name too (14.0), then its operands.
      if (names(node) === name && !scope.has(name)) return true;
      if (via(node, scope)) return true;
      if (!(node instanceof Call)) return false;
    }
    if (Array.isArray(node)) return node.some(n => walk(n, scope, seen));
    if (node instanceof Map || node instanceof Set) return false;
    for (const k of Object.keys(node)) if (walk(node[k], scope, seen)) return true;
    return false;
  };
  return walk(ast, new Map(), new Set());
}

// The macro binding a Ref names, or null. Lets operators look at the AST
// structure of a named operand. Evaluate parts of binding.expr inside
// withLock(binding, ...) so a locked name replays its choices.
function macroBindingOf(ast, env) {
  let binding = null;
  if (ast instanceof Ref && env.has(ast.name)) binding = env.get(ast.name);
  else if (ast instanceof GlobalPlaceholder && env.has(GLOBAL_PLACEHOLDER_KEY)) binding = env.get(GLOBAL_PLACEHOLDER_KEY);
  if (!(binding instanceof MacroBinding)) return null;
  // An operand that is a name or a hole (14.0): the structure is that of
  // what it names, as for the written form, read in the operand's env and
  // inside the operand's lock and then the name's.
  if (binding instanceof OperandBinding && (binding.expr instanceof Ref || binding.expr instanceof GlobalPlaceholder)) {
    const inner = macroBindingOf(binding.expr, binding.env);
    if (inner) {
      const innerLocks = inner instanceof StructView ? inner.locks : [inner];
      return new StructView(inner.expr, inner.envFor(binding.env), [binding, ...innerLocks]);
    }
  }
  return binding;
}

// The structure of an operand that names a definition (14.0): the AST to
// read, the env to read it in, and the bindings whose locks enclose the
// reading, outermost first. Read with enterLock as a binding is.
class StructView {
  constructor(expr, env, locks) {
    this.expr = expr;
    this.env = env;
    this.locks = locks;
  }

  envFor(_env) {
    return this.env;
  }
}

class GlobalPlaceholder {
  eval(env) {
    if (env.has(GLOBAL_PLACEHOLDER_KEY)) {
      const v = env.get(GLOBAL_PLACEHOLDER_KEY);
      return v instanceof MacroBinding ? v.evalIn(env) : v;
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

// What a deferred assignment (one that uses _) returns: it adds nothing to its
// section.
const DEFERRED_ASSIGN = Object.freeze({ deferredAssign: true });

// %.duration = N (12.0). The run reads prog.frameDeclared before it evaluates
// a voice. The statement itself adds nothing to its section.
const FRAME_DECL = Object.freeze({ frameDecl: true });
class FrameDecl {
  constructor(duration) {
    this.duration = duration;
  }

  eval(_env) {
    return FRAME_DECL;
  }
}

class GlobalOpMarker {
  constructor(expr) {
    this.expr = expr;
  }
}

// % (12.0): the placed voice a frame op is working on.
class FramePlaceholder {
  eval(env) {
    if (env.has(FRAME_VOICE_KEY)) return frameMarked(env.get(FRAME_VOICE_KEY));
    throw new Error('% used outside of a frame op');
  }
}

// A frame op (12.0): a statement with a % operand. It adds nothing to its
// section. The run applies it to each placed voice, after placement.
class FrameOpStmt {
  constructor(expr, text, position) {
    this.expr = expr;
    this.text = text;
    this.position = position;
  }
  eval(_env) {
    return new FrameOpMarker(this);
  }
}

// The mark (14.0). While the frame ops run, a placed voice carries a mark,
// and so does a result made from a marked operand: through operators, calls,
// names and ",". A marked result holds time that is not negative, so that no
// operator reads a sign through the frame: (% , [0 | -1]) t ties positive
// times. An operator that refuses the frame (FRAME_OP_REFUSED) gives its
// error when its left operand has the mark, in a call too. .count of a marked
// operand is the error of %.count. The mark is the own field frameMark of a mot,
// so that the copies of the trace keep it. runFrameOpsInner takes it off.
function frameMarked(m) {
  if (m.frameMark) return m;
  const out = m instanceof Mot && m.values.some(p => p.timeScale < 0)
    ? new Mot(m.values.map(positiveTime))
    : copyMot(m);
  out.frameMark = true;
  return out;
}

// A copy of a mot with all its own fields, the hidden ones too (fillPasses,
// read by the trace).
function copyMot(m) {
  return Object.create(Object.getPrototypeOf(m), Object.getOwnPropertyDescriptors(m));
}

// The marks seen by the evaluation in progress: { seen }, or null at the top
// of a frame op.
let _markScope = null;

// The eval of an operator while the frame ops run: the result has the mark
// when a marked value was made inside it. A refused operator reads its left
// operand through a gate.
function markEval(orig) {
  return function (env) {
    if (!_inFrameOps) return orig.call(this, env);
    const outer = _markScope;
    const scope = { seen: this.frameMark === true };
    _markScope = scope;
    const restore = this.frameRefuse ? gateLeft(this) : null;
    let out;
    try {
      out = orig.call(this, env);
    } finally {
      _markScope = outer;
      if (restore) restore();
    }
    if (scope.seen && out && typeof out === 'object' && Array.isArray(out.values)) out = frameMarked(out);
    if (out && out.frameMark && outer) outer.seen = true;
    return out;
  };
}

// Put a gate in place of the left operand of a refused operator, for one
// evaluation. A refusal from inside the left operand becomes the refusal of
// this operator, so that the outermost one is named, as the parse of 13.0
// named it. Returns the function that puts the operand back.
function gateLeft(node) {
  const [holder, key] = frameLeftSlot(node);
  const left = holder[key];
  holder[key] = {
    eval(env) {
      let v;
      try {
        v = left.eval(env);
      } catch (e) {
        // An error from the body of a call keeps its place and its call.
        throw e && e.frameRefusal && !e._cruxCalls ? node.frameRefuse() : e;
      }
      if (v && v.frameMark) throw node.frameRefuse();
      return v;
    },
  };
  return () => { holder[key] = left; };
}

// A property read keeps the mark inside (14.0): its value is a number.
function markMemberEval(orig) {
  return function (env) {
    if (!_inFrameOps || this.frame) return orig.call(this, env);
    const outer = _markScope;
    const scope = { seen: false };
    _markScope = scope;
    const prop = this.propRead || this.propName;
    const countError = () => atEntryError({ source: this.source }, `The frame has no pip count, so "%.${prop}" is an error. %.duration is the frame duration.`);
    let out;
    try {
      out = orig.call(this, env);
    } catch (e) {
      // A refusal inside the read is not one of the operator around it.
      if (e && e.frameRefusal) e.frameRefusal = false;
      // A count of a marked operand is that error before any other.
      throw scope.seen && prop !== 'duration' && !(e && e._cruxCalls) ? countError() : e;
    } finally {
      _markScope = outer;
    }
    if (scope.seen && prop !== 'duration') throw countError();
    return out;
  };
}

class FrameOpMarker {
  constructor(stmt) {
    this.stmt = stmt;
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
    const attacks = v => v.some(isAttackAct), notes = v => v.some(isNote);
    if ((attacks(xv.values) && notes(yv.values)) || (notes(xv.values) && attacks(yv.values))) {
      throw new Error('A rhythm cannot join pitches with a comma, unless it is only rests. Join them with ".": [4, 2] . <x, o, o, x>.');
    }
    return new Mot([...xv.values, ...yv.values]);
  }
}

// Phrase elision (in development): A <n> B plays A, then B without its first
// n pips, when those are the last n pips of A. width is n; optional (<?>,
// <n?>) plays A, B when they differ. token is the operator as written; pos and
// end are its place in the parsed text (ast.positionMap gives the source as
// given), and where is "line L, col C" for errors.
//
// Each side is evaluated once, as for ",". Nothing is drawn again: a miss of
// <?> plays the two values it has, and a miss of <> is an error. The result
// carries the decision as its hidden field `elision` (see elisionRecord), so
// that the trace can read it without evaluating either side again.
class Elision {
  constructor(x, y, width, optional, token, pos, end, where, witness = null) {
    this.x = x;
    this.y = y;
    // <Tail>: witness is the Ref of Tail and the width is its count, known
    // only when it runs.
    this.witness = witness;
    this.width = width;
    this.optional = optional;
    this.token = token;
    this.pos = pos;
    this.end = end;
    this.where = where;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    // Voices in a frame can lose different amounts of time.
    if (left.frameMark || right.frameMark) {
      throw new Error(`${this.at()}"${this.token}" cannot work on the frame: voices could lose different amounts of time. Join each voice with _ before it is placed.`);
    }
    const a = left.values, b = right.values;
    // The witness runs once, after both sides, as a reference there would.
    const w = this.witness ? this.witnessValues(env) : null;
    const n = w ? w.length : this.width;
    const mismatch = w ? elisionMismatchNamed(a, b, w, this) : elisionMismatch(a, b, n, this);
    const record = elisionRecord(this, a.length, b.length, mismatch, n);
    if (w) {
      record.witness = { name: this.witness.name, pos: this.witness.pos, count: n };
      Object.defineProperty(record.witness, 'values', { value: w });
    }
    if (mismatch && !this.optional) {
      const e = new Error(this.at() + (w ? elisionNamedMessage(this, a, b, w, mismatch) : elisionMessage(this, a, b, mismatch)));
      Object.defineProperty(e, 'elision', { value: record });
      throw e;
    }
    const out = new Mot(mismatch ? [...a, ...b] : [...a, ...b.slice(n)]);
    Object.defineProperty(out, 'elision', { value: record });
    return out;
  }

  // The pips of the witness: a closed name for a nonempty mot, or for one
  // number (a one-pip mot).
  witnessValues(env) {
    const name = this.witness.name;
    const binding = env.has(name) ? env.get(name) : undefined;
    if (binding instanceof MacroBinding && holesOfBinding(binding, env).size) {
      throw new Error(`${this.at()}"${this.token}": ${name} is a user operator (it has a free ${[...holesOfBinding(binding, env)][0]}). The name in an elision is a phrase, a mot with no holes.`);
    }
    let v = this.witness.eval(env);
    if (typeof v === 'number') v = new Mot([new Pip(v, 1)]);
    if (!(v instanceof Mot)) throw new Error(`${this.at()}"${this.token}": ${name} is not a mot.`);
    if (v.frameMark) throw new Error(`${this.at()}"${this.token}" cannot work on the frame: voices could lose different amounts of time. Join each voice with _ before it is placed.`);
    if (!v.values.length) throw new Error(`${this.at()}"${this.token}": ${name} is empty. A named elision needs a phrase of one pip or more.`);
    return v.values;
  }

  // "Line L, col C: ", or ''.
  at() {
    return this.where ? this.where[0].toUpperCase() + this.where.slice(1) + ': ' : '';
  }
}

// The decision of one evaluation of an elision: the node (with its place,
// token, width and mode), the counts of the two sides, the pips shared (0 on
// a miss), joined or not, and the first mismatch or null.
function elisionRecord(node, leftCount, rightCount, mismatch, width = node.width) {
  return {
    node, pos: node.pos, end: node.end, token: node.token, width, optional: node.optional,
    leftCount, rightCount, shared: mismatch ? 0 : width, joined: !mismatch, mismatch, witness: null,
  };
}

// <Tail>: the last n pips of a and the first n of b must each be the n pips
// of the witness w, in order. Returns null, { kind: 'short' }, or the first
// difference: { kind, pair, left, right, against } with against 'x' (a left
// pip and the witness), 'y' (a right pip and the witness) or null (a left
// and a right pip).
function elisionMismatchNamed(a, b, w, node) {
  const n = w.length;
  if (a.length < n || b.length < n) return { kind: 'short' };
  for (let i = 0; i < n; i++) {
    const li = a.length - n + i;
    for (const [p, side, k] of [[a[li], 'x', li], [b[i], 'y', i], [w[i], 'w', i]]) {
      if (!(p instanceof Pip) || Array.isArray(p.values) || p.tag === 'x' || typeof p.step !== 'number' || typeof p.timeScale !== 'number') {
        const label = side === 'w' ? node.witness.name : elisionSide(node, side);
        throw new Error(`${node.at()}"${node.token}" cannot compare ${label}[${k}]: it is ${p && p.tag === 'x' ? 'an x marker' : 'not a single pip'}.`);
      }
    }
    for (const [p, q, against] of [[a[li], w[i], 'x'], [b[i], w[i], 'y'], [a[li], b[i], null]]) {
      const kind = pipDifference(p, q);
      if (kind) return { kind, pair: i, left: li, right: i, against };
    }
  }
  return null;
}

// The message of a strict miss of <Tail>, after "Line L, col C: ".
function elisionNamedMessage(node, a, b, w, m) {
  const name = node.witness.name, n = w.length;
  const L = elisionSide(node, 'x'), R = elisionSide(node, 'y');
  const pips = k => `${ELISION_COUNT_WORDS[k] ?? k} ${k === 1 ? 'pip' : 'pips'}`;
  const needs = `${node.token} needs the ${n === 1 ? 'pip' : pips(n)} of ${name} at the end of ${L} and the start of ${R}.`;
  if (m.kind === 'short') {
    const short = a.length < n ? [L, a.length] : [R, b.length];
    return `${needs} ${name} has ${pips(n)} and ${short[0]} has ${pips(short[1])}.`;
  }
  const [p, pl, q, ql] = m.against === 'x' ? [a[m.left], `${L}[${m.left}]`, w[m.pair], `${name}[${m.pair}]`]
    : m.against === 'y' ? [b[m.right], `${R}[${m.right}]`, w[m.pair], `${name}[${m.pair}]`]
      : [a[m.left], `${L}[${m.left}]`, b[m.right], `${R}[${m.right}]`];
  let why;
  if (m.kind === 'pitch') why = `${pl} is ${soundText(p)} and ${ql} is ${soundText(q)}.`;
  else if (m.kind === 'time') why = `${pl} and ${ql} are both ${soundText(p)}, but their lengths differ: ${timeText(p.timeScale)} and ${timeText(q.timeScale)}.`;
  else if (m.kind === 'sign') why = `${pl} and ${ql} are both ${soundText(p)}, but their times differ in sign: ${timeText(p.timeScale)} and ${timeText(q.timeScale)}.`;
  else why = `${pl} and ${ql} are both ${soundText(p)}, but under different keys.`;
  return `${needs} ${why}`;
}

// The first reason the last n pips of a differ from the first n of b, or
// null when they are the same: { kind: 'short' } when a side has fewer than
// n pips, else { kind, pair, left, right } with the zero-based indices of the
// two pips. Only the n pairs are read, in order. A value that is not a pip
// (a group) or an x marker cannot be compared: an error, whatever the mode.
function elisionMismatch(a, b, n, node) {
  if (a.length < n || b.length < n) return { kind: 'short' };
  for (let i = 0; i < n; i++) {
    const li = a.length - n + i;
    for (const [p, side, k] of [[a[li], 'x', li], [b[i], 'y', i]]) {
      if (!(p instanceof Pip) || Array.isArray(p.values) || p.tag === 'x' || typeof p.step !== 'number' || typeof p.timeScale !== 'number') {
        throw new Error(`${node.at()}"${node.token}" cannot compare ${elisionSide(node, side)}[${k}]: it is ${p && p.tag === 'x' ? 'an x marker' : 'not a single pip'}.`);
      }
    }
    const kind = pipDifference(a[li], b[i]);
    if (kind) return { kind, pair: i, left: li, right: i };
  }
  return null;
}

// How two pips differ for an elision, or null when they are the same pip.
// Two rests are the same when their times are: their steps are not heard.
// Times must have the same sign (a later operator can reverse one) and agree
// within TIME_EPSILON. Keys compare by value (sameKeyValue). Places and trace
// origins are not compared.
function pipDifference(p, q) {
  const rest = p.tag === 'r';
  if (rest !== (q.tag === 'r')) return 'pitch';
  if (!rest) {
    if (p.step !== q.step || (p.tag ?? null) !== (q.tag ?? null)) return 'pitch';
    const pd = p.diad || [], qd = q.diad || [];
    if (pd.length !== qd.length || pd.some((s, i) => s !== qd[i])) return 'pitch';
  }
  if ((p.timeScale < 0) !== (q.timeScale < 0)) return 'sign';
  // Equal times are the same, infinite ones included ([0 | /0] plays).
  if (p.timeScale !== q.timeScale && !sameTime(p.timeScale, q.timeScale)) return 'time';
  // A rest is not heard, so its key is not compared.
  if (!rest && !sameKeyValue(p, q)) return 'key';
  return null;
}

// Two pips sound under the same key: neither has one, or both resolve to the
// same key (soundKey). Unlike sameKey, which ties use, how and where the key
// was written is not read: two evaluations of A k [I] give the same key.
function sameKeyValue(p, q) {
  const x = p.key, y = q.key;
  if (!x || !y) return !x && !y;
  return x === y || soundKey(x) === soundKey(y);
}

// What a key does to the pitches, as a string. The host gives the home scale
// (pitch = home(step) + inflection, tools/key-lane.js), and the interpreter
// does not know it, so two keys are the same when they give the same pitches
// under every home scale:
//   numeral  its degree (key + base, mod 7), alter, mode and ~. The name, the
//            case and the octave are not read: [I] at base 7 is [I].
//   degree   (the mot form, k [3]) its degree (key + base, mod 7). The mode
//            comes from the home scale, by the same rule for both keys.
//            Degree 0 is the home scale itself.
//   c        its anchor, base, exactly.
// A degree and a numeral are never the same: whether k [0] sounds as k [I]
// depends on the home scale (it does under Major). An unknown form compares
// its fields as written.
const soundKeys = new WeakMap();
function soundKey(k) {
  let byBase = soundKeys.get(k.area);
  if (!byBase) soundKeys.set(k.area, (byBase = new Map()));
  if (byBase.has(k.base)) return byBase.get(k.base);
  const a = k.area, deg = n => ((n % 7) + 7) % 7;
  let out;
  if (!a) out = 'none';
  else if (a.chromatic) out = 'c:' + k.base;
  else if (a.rule) out = 'degree:' + deg(a.key + k.base);
  else if (Array.isArray(a.local)) out = ['numeral', deg(a.key + k.base), a.alter || 0, a.local.join(' '), a.dir ? '~' : ''].join(':');
  else out = 'as written:' + k.base + ':' + JSON.stringify(a);
  byBase.set(k.base, out);
  return out;
}

const ELISION_COUNT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

// The name of one side in a message: the name written there, else left or right.
function elisionSide(node, side) {
  const e = node[side];
  if (e instanceof Ref) return e.name;
  if (e instanceof GlobalPlaceholder) return '_';
  return side === 'x' ? 'left' : 'right';
}

// The message of a strict miss, after "Line L, col C: ".
function elisionMessage(node, a, b, m) {
  const n = node.width;
  const L = elisionSide(node, 'x'), R = elisionSide(node, 'y');
  const pips = k => `${ELISION_COUNT_WORDS[k] ?? k} ${k === 1 ? 'pip' : 'pips'}`;
  const needs = `${node.token} needs ${n === 1 ? 'one shared pip' : `${ELISION_COUNT_WORDS[n] ?? n} shared pips`}.`;
  const fix = `\nUse ${node.token.slice(0, -1)}?> to keep both phrases when the boundary differs.`;
  if (m.kind === 'short') return `${needs} ${L} has ${pips(a.length)} and ${R} has ${pips(b.length)}.${fix}`;
  const p = a[m.left], q = b[m.right];
  const l = `${L}[${m.left}]`, r = `${R}[${m.right}]`;
  let why;
  if (m.kind === 'pitch') why = n === 1 ? `${l} ends on ${soundText(p)} and ${r} starts on ${soundText(q)}.` : `${l} is ${soundText(p)} and ${r} is ${soundText(q)}.`;
  else if (m.kind === 'time') why = `${l} and ${r} are both ${soundText(p)}, but their lengths differ: ${timeText(p.timeScale)} and ${timeText(q.timeScale)}.`;
  else if (m.kind === 'sign') why = `${l} and ${r} are both ${soundText(p)}, but their times differ in sign: ${timeText(p.timeScale)} and ${timeText(q.timeScale)}.`;
  else why = `${l} and ${r} are both ${soundText(p)}, but under different keys.`;
  return `${needs} ${why}${fix}`;
}

// A pip as heard, with no time: 4, 4 & 7, r.
function soundText(p) {
  if (p.tag === 'r') return 'r';
  const tag = p.tag ? ` (${p.tag})` : '';
  return `${p.step}${(p.diad || []).map(s => ` & ${s}`).join('')}${tag}`;
}

// A timeScale as a short text: 2, 1/3, -1, 0.75.
function timeText(ts) {
  const sign = ts < 0 ? '-' : '';
  const t = Math.abs(ts);
  if (Number.isInteger(t)) return sign + t;
  const inv = Math.round(1 / t);
  if (inv && sameTime(t, 1 / inv)) return `${sign}1/${inv}`;
  return sign + String(+t.toFixed(6));
}

class Mul {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const xv = requireMot(this.x.eval(env));
    const yv = requireMot(this.y.eval(env));
    const fan = rhythmTimes(xv, yv);
    if (fan) return fan;
    const values = [];
    for (let yi of yv.values) {
      refuseNegative(yi);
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
    rhythmGuard('^', xv, yv);
    const values = [];
    for (let yi of yv.values) {
      refuseNegative(yi);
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
    const rng = motRng(leftMot);
    const raw = resolveRandNumToNumber(this.randSpec, rng, env);
    if (!Number.isFinite(raw)) throw new Error('repeat count must be a finite number');
    const count = Math.max(0, Math.trunc(raw));
    const zero = new Pip(0, 1);
    zero._pipeOnly = true; // so that a time-only pip stays time-only through a repeat
    const zeroMot = new Mot(Array(count).fill(zero));
    // Multiply the realized leftMot by zeroMot
    return new Mul(new Mot(leftMot.values, leftMot.rng_seed), zeroMot).eval(env);
  }
}

// The most pips that a fill can make. A fill to a long time of a short X is
// stopped here with an error, so that a typo does not hang the host.
const MAX_FILL_PIPS = 100000;

// The pips of `values` up to the time `limit`. A pip that crosses the limit is
// shortened to end there and keeps its step, tag, diad, key and the sign of its
// timeScale. A nested mot is cut inside. A last piece shorter than
// TIME_EPSILON is dropped. Returns { values, time, cut }, where cut is true
// when the last pip was shortened.
function cutAtTime(values, limit) {
  const out = [];
  let t = 0;
  let cut = false;
  for (const p of values) {
    if (t > limit || sameTime(t, limit)) break;
    const d = pipTime(p);
    if (t + d <= limit || sameTime(t + d, limit)) {
      out.push(p);
      t += d;
      continue;
    }
    const left = limit - t;
    const q = clonePip(p);
    if (Array.isArray(p.values)) q.values = cutAtTime(p.values, left).values;
    else q.timeScale = (p.timeScale < 0 ? -1 : 1) * left;
    out.push(q);
    t = limit;
    cut = true;
    break;
  }
  return { values: out, time: t, cut };
}

// Fill (12.0): X : | T repeats X until the result lasts exactly T, and cuts
// the last pass short. T is evaluated once. X is evaluated once before the
// passes and then once for each pass, as X : n evaluates it (Mul with a mot of
// zeros), so a fill that makes n passes makes the same choices as X : n.
class FillOp {
  constructor(expr, target) {
    this.expr = expr;     // AST node producing a Mot
    this.target = target; // number | { _frac, num, den } | RandNum node | NumRef
  }

  time(env) {
    const rng = runRng() || Math.random;
    // A fill time can be a name or a curly of names (fill is new in 12.0).
    return resolveTimeSpec(this.target, rng, env, true);
  }

  eval(env) {
    const T = this.time(env);
    if (typeof T !== 'number' || !Number.isFinite(T) || T < 0) {
      throw new Error(`Fill time must be a finite number of 0 or more, got ${T}`);
    }
    // As Mul does for X : n: one evaluation before the passes.
    requireMot(this.expr.eval(env));
    // Each pip is multiplied by a zero pip, as X : n multiplies by [0, 0, ...].
    const unit = new Pip(0, 1);
    unit._pipeOnly = true; // as the zero pip of X : n
    const values = [];
    let total = 0;
    let passes = 0;
    while (total < T && !sameTime(total, T)) {
      const pass = requireMot(this.expr.eval(env));
      passes++;
      if (motTime(pass) < TIME_EPSILON) {
        throw new Error(`Fill: one pass of the mot lasts 0, so it cannot fill ${T}`);
      }
      const { values: part, time } = cutAtTime(pass.values.map(p => p.mul(unit)), T - total);
      if (values.length + part.length > MAX_FILL_PIPS) {
        throw new Error(`Fill: more than ${MAX_FILL_PIPS} pips (MAX_FILL_PIPS) to fill ${T}`);
      }
      for (const p of part) values.push(p);
      total += time;
    }
    const out = new Mot(values);
    // For the trace: the number of passes, which are the last evaluations of X.
    Object.defineProperty(out, 'fillPasses', { value: passes });
    return out;
  }
}

class Dot {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const xv = requireMot(this.x.eval(env));
    // A rhythm on either side: join the pitches and the rhythm into a bon.
    if (motKind(xv.values) === 'rhythm' || this.y instanceof RhythmLit) {
      const joined = joinDot(xv, requireMot(this.y.eval(env)));
      if (joined) return joined;
    }

    // If RHS is a Mot literal, build a mask that preserves NestedMot groupings
    let rhsMask = null;

    // Dereference macro bindings to get the underlying AST for introspection.
    // The mask is built inside the binding's lock, so a locked name replays.
    const yBinding = macroBindingOf(this.y, env);
    const yAst = yBinding ? yBinding.expr : this.y;
    const yEnv = yBinding ? yBinding.envFor(env) : env;
    const leaveLock = enterLock(yBinding);
    try {
    // Handle bare NestedMot on RHS (e.g., [[0,0]])
    if (yAst instanceof NestedMot || yAst instanceof NestedMotExpr) {
      const m = requireMot(yAst.eval(yEnv));
      const pairs = [];
      for (const v of m.values) {
        if (v instanceof Pip) pairs.push({ d: v.step, ts: v.timeScale, tag: v.tag ?? null });
      }
      rhsMask = [{ kind: 'subdiv', pairs }];
    } else if (yAst instanceof Mot) {
      rhsMask = yAst.values.map((entry) => {
        // Subdivision grouping: NestedMot or NestedMotExpr
        if (entry instanceof NestedMot || entry instanceof NestedMotExpr) {
          const m = requireMot(entry.eval(yEnv));
          const pairs = [];
          for (const v of m.values) {
            if (v instanceof Pip) pairs.push({ d: v.step, ts: v.timeScale, tag: v.tag ?? null });
          }
          return { kind: 'subdiv', pairs };
        }
        // Otherwise, resolve the single entry to a Pip
        const mv = new Mot([entry]).eval(yEnv);
        let chosen = null;
        for (const v of mv.values) {
          if (v instanceof Pip) { chosen = v; break; }
        }
        if (chosen == null) chosen = new Pip(0, 1);
        return { kind: 'simple', value: chosen };
      });

    }
    } finally { leaveLock(); }

    // When no mask available, use legacy dot behavior
    if (!rhsMask) {
      const yv = requireMot(this.y.eval(env));
      const joined = joinDot(xv, yv);
      if (joined) return joined;
      // An empty right side leaves the left as it is, as X . [] does.
      if (yv.values.length === 0) return xv;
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
        const orn = _ornNext++;
        for (const p of mask.pairs) {
          const combinedTag = left.tag ?? p.tag ?? null;
          const child = carryKey(new Pip(left.step + p.d, left.timeScale * p.ts, combinedTag), left, p.d);
          setOrn(child, child._orn ?? orn);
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

// Jam as in Crux 4.0 to 11.1 (tools/migrate-jam.js only): a right-hand pip sets the step. Its timeScale sets the duration,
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

// Crux 11.1 jam, kept only for tools/migrate-jam.js (_legacyJam).
class LegacyJamOp {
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

class LegacyDotJam {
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

// Jam (12.0): X .j R sets the timeScale of each pip of X to the timeScale of
// the pip of R at that position; R cycles. The steps of R are not read, and
// the sign of its timeScales is ignored. A rest in R sets the timeScale only.
// Each pip keeps its step, tag, diad and key. There is no fan form. (In 11.1
// this was .d; before, .j also set steps.)
function absTimeScale(ts) {
  if (typeof ts === 'number') return Math.abs(ts);
  if (ts && typeof ts === 'object' && ts._frac && typeof ts.num === 'number' && typeof ts.den === 'number') {
    return ts.num / ts.den < 0 ? { ...ts, num: Math.abs(ts.num), den: Math.abs(ts.den) } : ts;
  }
  return ts;
}

function jamTimePip(a, r) {
  const out = carryKey(new Pip(a.step, absTimeScale(r.timeScale), a.tag, a.sourcePos), a);
  if (a.diad) out.diad = [...a.diad];
  return out;
}

class DotJam {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const m = right.values.length;
    if (m === 0) return left;
    const out = [];
    for (let i = 0; i < left.values.length; i++) {
      out.push(jamTimePip(left.values[i], right.values[i % m]));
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
    if (xv.values.length && !yv.values.length) throw emptyCogError('.^');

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

// A cog reads its right side as a pattern, pip by pip (14.0).
function emptyCogError(op) {
  return new Error(`The right side of "${op}" is empty. "${op}" needs at least one pip on its right, as in X ${op} [1].`);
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
    if (!right.values.length) throw emptyCogError('.~');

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

class Steps {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const out = [];
    // Fan semantics: A s [k | ts] is A * [0 | ts, 1 | ts, ..., k | ts]. Each copy
    // goes through Pip.mul, so diads and keys move as with *, and a negative
    // timeScale reverses the left mot in each copy.
    for (const r of right.values) {
      const k = Math.trunc(r.step);
      const dir = k >= 0 ? 1 : -1;
      const count = Math.abs(k);
      refuseNegative(r);
      const ts = Math.abs(r.timeScale);
      const base = r.timeScale < 0 ? [...left.values].reverse() : left.values;
      for (let t = 0; t <= count; t++) {
        const shift = new Pip(dir * t + 0, ts);
        for (const v of base) out.push(v.mul(shift));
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
      // As [li] s [ri]: one pip reversed is the same pip, so only |ts| is used.
      const ts = Math.abs(ri.timeScale);
      for (let t = 0; t <= count; t++) {
        out.push(li.mul(new Pip(dir * t + 0, ts)));
      }
    }
    return new Mot(out);
  }
}

// Neighbor, DotNeighbor, and Anticip operators removed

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
// parentheses is one operand), then the results are interleaved round-robin.
class ZipInfix {
  constructor(parts) {
    this.parts = parts;
  }

  eval(env) {
    return interleaveColumns(this.parts.map(p => requireMot(p.eval(env)).values));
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

// Pick: X p I takes, for each pip of I in order, the pip of X at that index.
// The index is the step of the I pip, cut toward zero; a negative index counts
// from the end. An index outside X is skipped. The I pip's timeScale multiplies
// the picked pip's (its sign is ignored: one pip reversed is the same pip). A
// rest in I gives a rest of its duration. The picked pip keeps its step, tag,
// diad and key.
function pickIndex(r, n) {
  if (r.tag === 'r') return null;
  let i = Math.trunc(r.step);
  if (i < 0) i += n;
  return i >= 0 && i < n ? i : -1;
}

class PickOp {
  constructor(x, y) {
    this.x = x;
    this.y = y;
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const right = requireMot(this.y.eval(env));
    const n = left.values.length;
    const out = [];
    for (const r of right.values) {
      const ts = Math.abs(r.timeScale);
      const i = pickIndex(r, n);
      if (i === null) out.push(new Pip(0, ts, 'r', r.sourcePos));
      else if (i >= 0) {
        const time = new Pip(0, ts);
        time._pipeOnly = true; // the pick sets a time only
        out.push(left.values[i].mul(time));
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
// A negative factor is the negative timescale that 16.0 removed.
class MotTimeScaleOp {
  constructor(x, y, errorAt = msg => new Error(msg)) {
    this.x = x;
    this.y = y;
    this.errorAt = errorAt;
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

    if (!_legacyRhythm && factor < 0) throw this.errorAt(RHYTHM_ERRORS.neg);
    if (factor === 0) return left;
    if (factor === 1) return left;

    const out = left.values.map(pip => {
      const np = carryKey(new Pip(pip.step, pip.timeScale * factor, pip.tag), pip);
      if (pip.diad) np.diad = [...pip.diad]; // a diad keeps its other steps
      return np;
    });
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
  if (src && src._orn !== undefined && out._orn === undefined) setOrn(out, src._orn);
  carryActMarks(out, src);
  return out;
}

// A hidden field of a pip: not enumerable, so it does not show in a host's
// copy of the pip, in JSON or in a deep compare.
function setMark(pip, name, value) {
  Object.defineProperty(pip, name, { value, writable: true, configurable: true, enumerable: false });
  return pip;
}

// A copy of a pip, or of a nested mot, with its own fields and its hidden marks.
function clonePip(p) {
  const q = Object.assign(Object.create(Object.getPrototypeOf(p)), p);
  if (p instanceof Pip) {
    if (p._orn !== undefined) setOrn(q, p._orn);
    carryActMarks(q, p);
  }
  return q;
}

// The marks of a note of a bon (see joinRhythm): _act says whether the note
// came from an x or an o, and _notes holds the notes of an ornament that one
// x took, relative to the pip's own step.
function carryActMarks(out, src) {
  if (!src || !(out instanceof Pip)) return out;
  if (src._act !== undefined && out._act === undefined) setMark(out, '_act', src._act);
  if (src._notes !== undefined && out._notes === undefined) setMark(out, '_notes', src._notes);
  return out;
}

// Ornament marks (groundwork for rhythm mots, docs/plans/rhythmic-mots.md).
// `/` gives the notes of one ornament the same mark, so that a later reader
// can tell which notes stand in one pitch slot. The mark is not enumerable:
// it does not show in a host's copy of a pip, in JSON or in a deep compare.
// A copy made without carryKey loses the mark, and motSlots then goes by the
// times alone.
let _ornNext = 1;
function setOrn(pip, id) {
  if (id === undefined || !(pip instanceof Pip)) return pip;
  Object.defineProperty(pip, '_orn', { value: id, writable: true, configurable: true, enumerable: false });
  return pip;
}

// The pitch slots of a list of pips, as [start, end) index pairs in order.
// A pip that lasts one unit or more, or that has a tag, is a slot. A run of
// shorter pips with the same ornament mark is one slot while their times add
// up to one unit at most, so two copies of an ornament side by side are two
// slots, and a note moved away from its ornament is a slot of its own.
function motSlots(values) {
  const slots = [];
  const n = values.length;
  const short = v => v instanceof Pip && !v.tag && pipTime(v) < 1 - TIME_EPSILON;
  let i = 0;
  while (i < n) {
    const p = values[i];
    let j = i + 1;
    if (short(p)) {
      let sum = pipTime(p);
      while (j < n && short(values[j]) && values[j]._orn === p._orn && sum + pipTime(values[j]) <= 1 + TIME_EPSILON) {
        sum += pipTime(values[j]);
        j++;
      }
    }
    slots.push([i, j]);
    i = j;
  }
  return slots;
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
      const q = clonePip(p);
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
    const orn = _ornNext++;
    const out = mot.values.map(pip => {
      const q = carryKey(new Pip(pip.step, pip.timeScale * factor, pip.tag), pip);
      if (pip._pipeOnly) q._pipeOnly = true;
      return setOrn(q, q._orn ?? orn);
    });
    return new Mot(out);
  }
}

// Total duration of a value list: a Pip contributes its timeScale, any other
// element (e.g. a nested mot) contributes one unit. Used by the trailing `/`
// subdivide so normalization is by occupied time, not element count.
function subdivideTotalDuration(values) {
  return values.reduce((s, v) => s + (v instanceof Pip ? v.timeScale : 1), 0);
}

// True when a value in a mot holds a property read after a pipe:
// a pip, a range, a curly pip, a curly of pips, a repeated pip or a diad.
function valueHoldsRead(v) {
  if (!v || typeof v !== 'object') return false;
  if (v instanceof Pip) return holdsRead(v.timeScale);
  if (v instanceof RangePipe) return holdsRead(v.op.factor) || holdsRead(v.op.rhs);
  if (v instanceof RandomPip) return holdsRead(v.timeScale) || holdsRead(v.timeScale && v.timeScale.rhs);
  if (v instanceof RandomPipChoiceFromPips) {
    return holdsRead(v.extraTs) || holdsRead(v.extraTs && v.extraTs.rhs) || v.options.some(valueHoldsRead);
  }
  if (v instanceof RepeatPip) return valueHoldsRead(v.value);
  if (v instanceof DiadOp) return valueHoldsRead(v.left) || valueHoldsRead(v.right);
  if (v instanceof Mot || v instanceof NestedMot) return v.values.some(valueHoldsRead);
  return false;
}

// Helper function to subdivide a Mot or NestedMot directly. It runs at parse
// time, inside a mot. A timeScale that holds a property read is an
// error that names the position (12.0; before, it gave NaN). A curly gives
// what it gave in 11.1.
function subdivide(motOrNested, node = null) {
  if (node && motOrNested && Array.isArray(motOrNested.values) && motOrNested.values.some(valueHoldsRead)) {
    throw atEntryError(node, `A subdivide inside a mot needs timeScales that are numbers, and "${node.sourceString.trim()}" has a property read after a pipe. Write the subdivide after the mot: "[0 | %.duration] /".`);
  }
  if (motOrNested instanceof Mot) {
    if (motOrNested.values.length === 0) return new Mot([]);
    const total = subdivideTotalDuration(motOrNested.values);
    if (total === 0) return new Mot([]);
    const factor = 1 / total;
    const orn = _ornNext++;
    const out = motOrNested.values.map(pip => {
      if (pip instanceof Pip) {
        const q = carryKey(new Pip(pip.step, pip.timeScale * factor, pip.tag), pip);
        return setOrn(q, q._orn ?? orn);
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
    const orn = _ornNext++;
    const out = motOrNested.values.map(v => {
      if (v instanceof Pip) {
        const q = carryKey(new Pip(v.step, v.timeScale * factor, v.tag), v);
        return setOrn(q, q._orn ?? orn);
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

// The notes between a and b (13.0), the shared rule of ranges, curlies and
// postfix dots: start at a, step by 1 toward b, and give each value strictly
// before b. a is not given, and a value within 1e-9 of b counts as b. The walk
// keeps the fraction of a: between(1/2, 3) is 1.5, 2.5. A step of 1 that does
// not change the value (past 2^53) is an error, so the walk cannot hang.
// limit caps the number of values.
const RANGE_EPSILON = 1e-9;
function between(a, b, limit = Infinity) {
  if (typeof a !== 'number' || typeof b !== 'number' || !Number.isFinite(a) || !Number.isFinite(b)) {
    throw new Error(`A range needs a number at each end, got ${a} and ${b}.`);
  }
  const out = [];
  const dir = b > a ? 1 : -1;
  for (let j = 1; ; j++) {
    const v = a + dir * j;
    if (dir * (b - v) <= RANGE_EPSILON) break;
    if (v === a + dir * (j - 1)) {
      throw new Error(`The range from ${a} to ${b} cannot be walked in steps of 1: at ${v} a step of 1 does not change the number.`);
    }
    out.push(v);
    if (out.length > limit) throw new Error(`A range or postfix dots give more than ${MAX_FILL_PIPS} pips (MAX_FILL_PIPS).`);
  }
  return out;
}

// Postfix dots (13.0): X ... puts between(left, right) between each pair of
// neighbouring pips of X (what X s was in 12.1). X .. gives only those notes,
// and not the pips of X. Nothing is subdivided: each new pip copies the
// timeScale and key of the pip on its left. Rests and nested pips are not
// filled across; the step of a diad is its first step, and a new pip is not a
// diad. [0, 4, 1] ... -> [0, 1, 2, 3, 4, 3, 2, 1]; [0, 4, 1] .. -> [1, 2, 3, 3, 2].
class DotsPost {
  constructor(x, betweenOnly) {
    this.x = x;
    this.betweenOnly = betweenOnly; // true for X ..
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    if (motKind(left.values) === 'rhythm') throw new Error('A rhythm has no pitches, so there are no leaps to fill.');
    const values = left.values;
    const plain = p => p && !Array.isArray(p.values) && p.tag !== 'r' && typeof p.step === 'number' && Number.isFinite(p.step);
    const out = [];
    for (let i = 0; i < values.length; i++) {
      const a = values[i];
      if (!this.betweenOnly) out.push(a);
      const b = values[i + 1];
      if (!plain(a) || !plain(b)) continue;
      for (const step of between(a.step, b.step, MAX_FILL_PIPS - out.length)) {
        out.push(carryKey(new Pip(step, a.timeScale, null, a.sourcePos), a));
      }
    }
    return new Mot(out, left.rng_seed);
  }
}

// X s and X s k (12.1, 12.2) were replaced by postfix dots in 13.0.
function stepsPostRemovedError(node, x, k) {
  const fix = k === null
    ? `Write "${x} ...": [0, 3] ... is [0, 1, 2, 3].`
    : `Write "(${x} ^ 1/${k}) ... ^ ${k}" for steps of ${k}: ([1, 4] ^ 1/2) ... ^ 2 is [1, 3, 4]. "${x} ..." gives steps of 1.`;
  return atEntryError(node, `Postfix "s" was replaced by postfix "..." in Crux 13.0. ${fix}`);
}

// Delay and anticipation (12.2): X d n and X a n move every boundary between
// two neighbouring pips, L and R, and keep the total time. With f = 1 - 2^-n
// (n defaults to 1, so f = 1/2; n = 0 changes nothing):
//   d  the boundary moves later by f of R's duration: R keeps 2^-n of its time
//   a  the boundary moves earlier by f of L's duration: L keeps 2^-n of its time
// Every boundary is worked out from the durations of X before the operator.
// Durations are |timeScale|, and a negative timeScale keeps its sign. A
// boundary with a nested pip on either side is left as it is. Steps, tags,
// diads and keys are kept. [0, 1] d -> [0 | 3/2, 1 | /2].
class BoundaryShift {
  constructor(x, size, dir) {
    this.x = x;
    this.size = size; // null (n = 1), a number, or a RandNum / name node
    this.dir = dir;   // 1 delay, -1 anticipation
  }

  eval(env) {
    const left = requireMot(this.x.eval(env));
    const name = this.dir > 0 ? 'Delay (d)' : 'Anticipation (a)';
    let n = 1;
    if (this.size !== null) {
      n = resolveRandNumToNumber(this.size, motRng(left), env);
      if (typeof n !== 'number' || !Number.isFinite(n)) throw new Error(`${name}: the number after the operator must be a number`);
      if (n < 0) throw new Error(`${name}: the number after the operator cannot be negative`);
    }
    const f = 1 - Math.pow(2, -n);
    const values = left.values;
    if (f === 0 || values.length < 2) return left;
    const nested = p => Array.isArray(p.values);
    const dur = p => Math.abs(p.timeScale);
    const delta = new Array(values.length).fill(0);
    for (let i = 0; i + 1 < values.length; i++) {
      const L = values[i], R = values[i + 1];
      if (nested(L) || nested(R)) continue;
      const shift = this.dir > 0 ? f * dur(R) : f * dur(L);
      delta[i] += this.dir * shift;
      delta[i + 1] -= this.dir * shift;
    }
    const out = values.map((p, i) => {
      if (delta[i] === 0) return p;
      const q = clonePip(p);
      q.timeScale = (p.timeScale < 0 ? -1 : 1) * Math.max(0, dur(p) + delta[i]);
      return q;
    });
    return new Mot(out, left.rng_seed);
  }
}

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
// each locked binding, `operands` the records of the calls in each locked
// binding (lockedOperandKeys). Made new at the start of each run, and when the run
// seed changes.
let _run = null;
function resetRunRng() {
  _run = { seed: golden.CRUX_SEED, rng: null, draws: 0, frozen: new Map(), seq: new Map(), records: new Map(), keyed: new Map(), operands: new Map() };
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
  if (binding instanceof StructView) {
    const leaves = binding.locks.map(enterLock);
    return () => { for (let i = leaves.length - 1; i >= 0; i--) leaves[i](); };
  }
  if (!binding || !binding.locked) return () => {};
  const r = runState();
  // A record shared by several bindings has a key of its own (14.0).
  const key = binding.recordKey || binding;
  let choices = r.records.get(key);
  if (!choices) r.records.set(key, choices = []);
  const frame = { choices, cursor: 0, key, calls: new Map() };
  // In a frame op the record is also keyed (14.0): by the curly and its
  // evaluation number in this use. A voice that evaluates a curly more times
  // than another does not shift the choices of the others.
  // After the first voice only the keyed record is read: a position of the
  // ordered record can belong to another curly.
  if (_inFrameOps) {
    if (!r.keyed.has(key)) r.keyed.set(key, new Map());
    frame.keyed = r.keyed.get(key);
    frame.counts = new Map();
    frame.keyedOnly = _frameVoice > 0;
  }
  _lockStack.push(frame);
  return () => { _lockStack.pop(); };
}
// The record keys of the operands of one evaluation of a call, [left, right],
// or null outside a lock. The nth evaluation of the call in this use of the
// innermost lock has the keys of its nth evaluation in the other uses.
function lockedOperandKeys(call) {
  const frame = _lockStack[_lockStack.length - 1];
  if (!frame) return null;
  const n = frame.calls.get(call) || 0;
  frame.calls.set(call, n + 1);
  const r = runState();
  let byCall = r.operands.get(frame.key);
  if (!byCall) r.operands.set(frame.key, byCall = new Map());
  let list = byCall.get(call);
  if (!list) byCall.set(call, list = []);
  return list[n] || (list[n] = [{}, {}]);
}
function withLock(binding, fn) {
  const leave = enterLock(binding);
  try { return fn(); } finally { leave(); }
}

// Choose an index in [0, n) for one evaluation of a curly. gen is the
// curly's own generator (curlyRng), rng the generator of the enclosing mot.
function chooseIndex(value, gen, rng, n) {
  const frame = _lockStack[_lockStack.length - 1];
  let list = null;
  if (frame && frame.keyed) {
    // The nth evaluation of this curly in this use, made by an earlier use.
    const k = frame.counts.get(value) || 0;
    frame.counts.set(value, k + 1);
    if (!frame.keyed.has(value)) frame.keyed.set(value, []);
    list = frame.keyed.get(value);
    if (k < list.length) { frame.cursor++; return list[k] % n; }
  }
  // A record holds the index as drawn: a replay over another range reduces it.
  let idx;
  if (frame && frame.keyedOnly) idx = drawIndex(value, gen, rng, n);
  else if (frame && frame.cursor < frame.choices.length) idx = frame.choices[frame.cursor++];
  else {
    idx = drawIndex(value, gen, rng, n);
    if (frame) { frame.choices.push(idx); frame.cursor = frame.choices.length; }
  }
  if (list) list.push(idx);
  return idx % n;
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
      if (this.name === '$') throw new Error(HOLE_OUTSIDE);
      throw new Error('undeclared identifier: ' + this.name);
    }
    const binding = env.get(this.name);
    // If it's a macro binding, evaluate the stored expression
    if (binding instanceof MacroBinding) {
      return binding.evalIn(env);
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
      if (this.name === '$') throw new Error(HOLE_OUTSIDE);
      throw new Error('undeclared identifier: ' + this.name);
    }
    let value = env.get(this.name);
    if (value instanceof MacroBinding) {
      value = value.evalIn(env);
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

const HOLE_OUTSIDE = '"$" is the right operand of a user operator, and no call fills it here. Use $ in a definition with _, as in "win = _ p ([0...$ - 1] * [0..._.count - $])", and call it as "X win 3".';

// True when an arithmetic node refers to a name (NumRef) anywhere.
function arithUsesName(node) {
  if (node instanceof NumRef) return true;
  if (node && typeof node === 'object' && 'left' in node && 'right' in node) {
    return arithUsesName(node.left) || arithUsesName(node.right);
  }
  return false;
}

// Two times that differ by less than this are the same time (12.0), so ten
// pips of 1/10 fill 1 exactly.
const TIME_EPSILON = 1e-9;
function sameTime(a, b) {
  return Math.abs(a - b) < TIME_EPSILON;
}

// The time of a pip is the absolute value of its timeScale. A negative
// timeScale reverses on the right of * or ^. It is never negative time.
function pipTime(pip) {
  if (pip && Array.isArray(pip.values)) return motTime(pip);
  return Math.abs(Number(pip.timeScale));
}

// The time of a mot: the sum of the times of its pips.
function motTime(mot) {
  let t = 0;
  for (const p of mot.values) t += pipTime(p);
  return t;
}

// %.duration (12.0): a property read of the frame. It is told from a name by
// the flag frame, set here, and never by its name.
function frameDurationRead() {
  const read = new MemberAccess('%', 'duration', '%');
  read.frame = true;
  return read;
}

// A property read: A.count (pips), A.duration (time), the deprecated
// A.length (pips), and A.indexes (13.0), the mot 0 to A.count - 1. On _ it
// reads the voice a global op is working on. A mot splices A.indexes (see
// Mot.eval); where one number is needed it is an error unless A has one pip.
class MemberAccess {
  constructor(objName, propName, displayName = null) {
    this.objName = objName;
    this.propName = propName;
    this.displayName = displayName || objName; // '_' for _.count
  }

  eval(env) {
    if (this.frame) {
      if (!env.has(FRAME_KEY)) {
        throw new Error('The frame duration is not known here. A read of %.duration in a voice or in a _ op needs a declared frame: write "%.duration = N" at the top of the program, or run it under a host that passes a frame duration.');
      }
      return env.get(FRAME_KEY);
    }
    if (!this.literal && !env.has(this.objName)) {
      if (this.objName === GLOBAL_PLACEHOLDER_KEY) {
        throw new Error(`_.${this.propName} used outside of a global operation`);
      }
      if (this.objName === '$') throw new Error(HOLE_OUTSIDE);
      throw new Error('undeclared identifier: ' + this.objName);
    }
    // xoox.count reads the word (16.1), and any other read a name.
    let obj = this.literal ? this.literal.eval(env) : env.get(this.objName);

    // Handle MacroBinding - evaluate the stored expression first
    if (obj instanceof MacroBinding) {
      obj = obj.evalIn(env);
    }

    if (this.propName === 'count' || this.propName === 'length' || this.propName === 'duration' || this.propName === 'indexes') {
      // A mot: one evaluation, then its pips or its time.
      if (obj instanceof Mot) {
        const evaluated = obj.eval(env);
        if (this.propName === 'duration') return motTime(evaluated);
        const n = evaluated.values.length;
        if (this.propName === 'indexes') {
          if (n === 1) return 0;
          const err = new Error(`'${this.displayName}.indexes' must be a single number to be used here, but ${this.displayName} has ${n} pips.`);
          err.notSingleNumber = true;
          throw err;
        }
        return n;
      }
      throw new Error(`Property '${this.propName}' not supported on ${this.displayName}`);
    }

    throw new Error(`Unknown property: ${this.propName}`);
  }

  // The number of indexes of A.indexes: the pip count of A.
  indexCount(env) {
    const count = new MemberAccess(this.objName, 'count', this.displayName);
    Object.defineProperty(count, 'source', { value: this.source });
    Object.defineProperty(count, 'propRead', { value: this.propName });
    if (this.literal) Object.defineProperty(count, 'literal', { value: this.literal });
    return count.eval(env);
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
  constructor(start, end, startPos = null, endPos = null, via = [], viaPos = [], ops = null) {
    this.start = start;
    this.end = end;
    // Source indices of numeric endpoints when available
    this.startPos = startPos;
    this.endPos = endPos;
    // Points between start and end in a chained range [a...b..c]
    this.via = via;
    this.viaPos = viaPos;
    // The operator before each point after the first (13.0): 'inclusive'
    // for ... (and the old ->), 'between' for ..
    this.ops = ops || new Array(via.length + 1).fill('inclusive');
  }

  // Source indices of every written point, in order: start, via..., end
  pointPositions() {
    return [this.startPos, ...this.viaPos, this.endPos].filter(p => typeof p === 'number');
  }

  expandToPips(rng = Math.random, env = null) {
    return this.chainPips(rng, env).pips;
  }

  expandChainToPips(rng = Math.random, env = null) {
    return this.chainPips(rng, env).pips;
  }

  // The values between each pair of neighbouring points are always given
  // (see between). A point is given once if a ... count starts at it or
  // lands on it, and not given if only .. touches it. Two neighbouring points that are equal and both
  // given are one pip: [0...0...0] is [0]. Each written point is evaluated
  // once, so a curly joint is one draw. A given point keeps its own source
  // position; a value between takes the position of the point it leaves.
  // All pips have timeScale 1.
  // Also returns, for each written point, the index of the pip that sounds
  // it, or null for a point that is not given. A point merged into the one
  // before it maps to that pip.
  chainPips(rng = Math.random, env = null) {
    const values = [this.start, ...this.via, this.end].map(v => resolveRandNumToNumber(v, rng, env));
    const positions = [this.startPos, ...this.viaPos, this.endPos];
    // A ... count gives its right point only when it lands on it: [0...3.67]
    // is [0, 1, 2, 3], as [0 -> 3.67] was in 12.x. A point that starts a ...
    // count is always given.
    const lands = (a, b) => { const d = Math.abs(b - a); return Math.abs(d - Math.round(d)) <= RANGE_EPSILON; };
    const given = values.map((v, i) => this.ops[i] === 'inclusive'
      || (this.ops[i - 1] === 'inclusive' && lands(values[i - 1], v)));
    const result = [];
    const points = [];
    let lastIsPoint = false; // the last pip is the point before this one
    for (let i = 0; i < values.length; i++) {
      if (!given[i]) {
        points.push(null);
        lastIsPoint = false;
      } else if (lastIsPoint && Math.abs(result[result.length - 1].step - values[i]) <= RANGE_EPSILON) {
        points.push(result.length - 1);
      } else {
        result.push(new Pip(values[i], 1, null, positions[i]));
        points.push(result.length - 1);
        lastIsPoint = true;
      }
      if (i + 1 < values.length) {
        const fill = between(values[i], values[i + 1]);
        for (const n of fill) result.push(new Pip(n, 1, null, positions[i]));
        if (fill.length > 0) lastIsPoint = false;
      }
    }
    return { pips: result, points };
  }
}

class RandomRange {
  constructor(start, end, startPos = null, endPos = null, between = false) {
    this.start = start;
    this.end = end;
    // {a..b} picks from the numbers strictly between a and b (13.0)
    this.between = between;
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
class RepeatPip {
  constructor(value, count) {
    this.value = value; // Value node to repeat (Pip, Range, etc.)
    this.count = count; // number or RandNum (RandomRange | RandomChoice)
  }
}

// True when a timeScale or a count holds a property read (12.0): X.count,
// X.duration, X.length or %.duration, also in a curly, a range end, a fraction
// or arithmetic. Only such a value takes the resolution added in 12.0. A
// number, a curly, a name or a curly of names goes down the path of 11.1, so
// that a program with no read makes the same draws in the same order.
function holdsRead(v) {
  if (v instanceof MemberAccess || v instanceof RandomMemberChoice) return true;
  if (v instanceof RandomRange) return holdsRead(v.start) || holdsRead(v.end);
  if (v && typeof v === 'object') {
    if (v._frac) return holdsRead(v.num) || holdsRead(v.den);
    if ('left' in v && 'right' in v) return holdsRead(v.left) || holdsRead(v.right);
  }
  return false;
}

// True when a fill time holds a name or a curly of names. Fill is new in 12.0,
// so a name works there: X : | n, X : | {A, B}/2.
function holdsName(v) {
  if (v instanceof NumRef || v instanceof RandomRefChoice) return true;
  if (v && typeof v === 'object') {
    if (v._frac) return holdsName(v.num) || holdsName(v.den);
    if ('left' in v && 'right' in v) return holdsName(v.left) || holdsName(v.right);
  }
  return false;
}

// True while the parse reads the time of a fill (X : | T).
let _inFillTarget = false;

// A timeScale spec: a number, a fraction { _frac, num, den } whose parts can be
// specs, or a RandNum (curly, property read, arithmetic, name).
function resolveTimeSpec(spec, rng, env, names = false) {
  const part = v => (names && v instanceof RandomRefChoice ? chooseName(v, rng, env) : resolveRandNumToNumber(v, rng, env));
  if (typeof spec === 'number') return spec;
  if (spec && typeof spec === 'object' && spec._frac) {
    const num = part(spec.num);
    const den = part(spec.den);
    return num / den;
  }
  return part(spec);
}

// A curly of names as a fill time (12.0): X : | {A, B}. The name chosen must
// hold one number. Only a fill reads it: elsewhere a curly of names stays as
// it was in 11.1.
function chooseName(value, rng, env) {
  if (value.refs.length === 0) throw new Error('empty random choice');
  const idx = chooseIndex(value, curlyRng(value, true), rng, value.refs.length);
  return new NumRef(value.refs[idx].name).eval(env);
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
    const problem = curlyRangeProblem(start, end, value.between);
    if (problem) throw new Error(problem);
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    if (value.between) return chooseIndex(value, gen, rng, hi - lo - 1) + lo + 1;
    return chooseIndex(value, gen, rng, hi - lo + 1) + lo;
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
// open curly `{...}` becomes seeded `{...}?hhhh`, a frozen `{...}==` becomes
// frozen-seeded `{...}==hhhh`. A curly that has a seed is left as it is, and
// so is the old pin `$` (an error since 14.0).
function rewriteCurlySeeds(input, seedProvider = generateSeed4) {
  const lines = input.split(/\r?\n/);
  const out = [];
  // Group 1: a bare `==`. Otherwise the curly must have no suffix at all.
  const pattern = /\{[^{}]*\}(?:(\s*==)(?![0-9A-Za-z_])|(?!\s*==|\s*\$|\s*\?[0-9A-Za-z_]))/g;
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
    setOrn(out, this._orn ?? that._orn);
    carryActMarks(out, this._act !== undefined || this._notes !== undefined ? this : that);
    // Two time-only pips (`|2` and `|3`) give a time-only pip.
    if (this._pipeOnly && that._pipeOnly) out._pipeOnly = true;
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
    // + 0 turns -0 into 0, so [0] ^ [-1] is [0].
    const out = new Pip(this.step * that.step + 0, this.timeScale * that.timeScale, combinedTag, this.sourcePos);
    carryKey(out, this.key ? this : that);
    setOrn(out, this._orn ?? that._orn);
    if (this._act !== undefined) setMark(out, '_act', this._act);
    // ^ scales the steps, so it scales the notes of an ornament about the note it lands on.
    if (this._notes !== undefined) {
      setMark(out, '_notes', this._notes.map(n => ({ ...n, d: n.d * that.step + 0, diad: n.diad ? n.diad.map(x => x * that.step + 0) : null })));
    }
    if (this._pipeOnly && that._pipeOnly) out._pipeOnly = true;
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
          combined.push(ls * rs + 0);
        }
        out.step = combined[0];
        out.diad = combined.length > 1 ? combined.slice(1) : null;
      } else if (this.diad) {
        out.diad = this.diad.map(s => s * that.step + 0);
      } else {
        out.diad = that.diad.map(s => this.step * s + 0);
      }
    }
    return out;
  }

  toString() {
    const tag_str = this.tag ? `${this.tag}` : '';
    let step_str;
    if (this.tag == 'r' || this.tag == 'x' || this.tag == 'o') {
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

// Start offset of the right side of the diad being parsed: a range there may
// take "|" (13.0). Anywhere else "|" on a range is an error.
let _diadRangeStart = -1;

// Targets of the entries being evaluated, innermost last.
const _atTargets = [];

// Errors found while parsing an entry, with the line and column, as Ohm gives them.
// "->" between mots was the steps operator before 6.0; steps itself was
// removed in 12.0, so the message gives the core form.
function stepsArrowError(node, was, example) {
  return atEntryError(node, `"${was}" between mots is no longer the steps operator. Fan over a range instead: ${example}. To fill the leaps of a mot, write postfix "...": [0, 3] ... is [0, 1, 2, 3]. A range is written [0...3].`);
}

// "|" may not touch a range (13.0), on either end, in either form.
const RANGE_PIPE_MESSAGE = 'A range cannot take "|". Write the durations one of these ways: "[0...3] * [0|2]" for every pip, "[0 | 2, 0..3, 3 | 2]" for the two ends only, "[0...3] @ [@3 3|2]" for only the last pip.';
function rangePipeError(node) {
  return atEntryError(node, `"${node.sourceString.trim()}": ${RANGE_PIPE_MESSAGE}`);
}

// The value of a range end that holds no name, no property and no curly, or
// null.
function constantEnd(v) {
  if (typeof v === 'number') return v;
  if ((v instanceof ArithAdd || v instanceof ArithSub || v instanceof ArithMul || v instanceof ArithDiv)
      && !arithUsesName(v) && !usesMemberAccess(v)) {
    return v.eval(new Map());
  }
  return null;
}

// What is wrong with the ends of a range in curlies (13.0), or null. text is
// the range as written, when known.
function curlyRangeProblem(a, b, isBetween, text = null) {
  const shown = text ? `{${text}}` : `{${a}${isBetween ? '..' : '...'}${b}}`;
  if (!Number.isInteger(a) || !Number.isInteger(b)) {
    return `A range in curlies picks a whole number, so its ends must be whole numbers: "${shown}" has the ends ${a} and ${b}.`;
  }
  if (isBetween && Math.abs(b - a) < 2) {
    return `"${shown}" has no whole number between its ends, so there is nothing to choose from. Write "{${a}...${b}}" to include the ends.`;
  }
  return null;
}

function dotTieRemovedError(node) {
  return atEntryError(node, '".t" (cog tie) was removed in Crux 15.0. "X t" still joins neighbouring pips with the same step.');
}

function mirrorRemovedError(node, was) {
  const now = was === 'm' ? 'X ^ [-1] * [2c]' : 'X ^ [-1] . [2c]';
  return atEntryError(node, `"${was}" (mirror) was removed in Crux 7.0. To mirror X about c, write ${now}. About 0 that is X ^ [-1]. tools/migrate-mirror.js rewrites old programs.`);
}

function elisionWidthError(node) {
  return atEntryError(node, `"${node.sourceString}": the width of an elision is a whole number above 0 with no space, sign or point inside the brackets, as in <3> or <3?>. <> and <?> share one pip.`);
}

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
  const q = clonePip(p);
  delete q.origin;
  return q;
}

// The leftmost operand of an entry: evaluates to the target mot.
class AtTarget {
  constructor(first, last, text, between = false) {
    this.first = first;
    this.last = last;
    this.text = text;
    this.between = between; // @a..b: the pips strictly between (13.0)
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
// - @a..b (13.0) drops the two ends after negative ends are resolved and the
//   order is checked. A .. entry that selects no pip is skipped with a warning.
// - Entries are evaluated from the highest index down, so that a change of
//   length does not move the others, and random draws come in the 3.x order.
// - An entry whose result is empty removes its target.
// @a..b with no pip strictly between a and b, in a mot of n pips (13.0).
function noteEmptyBetween(e, n) {
  const target = e.target.replace(/\s+/g, '');
  const inclusive = target.replace('..', '...');
  noteRunWarning({
    kind: 'empty-between-selection',
    name: target,
    position: e.pos,
    message: `at-index entry "${e.text}" selects no pip, so it is skipped: "${target}" is only the pips strictly between the two indices (mot of ${n} pips). For the pips from the first index to the last, write "${inclusive}".`,
  });
}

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
      if (e.between) { a += 1; b -= 1; }
      a = Math.max(a, 0);
      b = Math.min(b, n - 1);
      if (a > b) {
        if (e.between) noteEmptyBetween(e, n);
        continue;
      }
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
      values.splice(a, b - a + 1, ...replaceHalf(left.values, a, b, out.values, e).map(freshAtPip));
    }
    return new Mot(values);
  }
}

// Rhythm mots (docs/plans/rhythmic-mots.md). The value of a rhythm is a Mot
// whose pips are acts: step 0, the duration as timeScale, and the tag 'x'
// (move to the next pitch and attack), 'o' (attack the last pitch again) or
// 'r' (rest). So the operators that only move pips or scale time work on a
// rhythm as they are. A rest written in a rhythm has the hidden mark _act
// 'r', so that <r> is known as a rhythm; the rest r of a pitch mot has none.
const isActPip = v => v instanceof Pip && (v.tag === 'x' || v.tag === 'o' || v.tag === 'r');
const isAttackAct = v => v instanceof Pip && (v.tag === 'x' || v.tag === 'o');
const isNote = v => !(v instanceof Pip) || !v.tag;
// 'rhythm' when a list of pips holds an x or an o, or holds no note and a
// rest written in a rhythm. 'pitch' when it holds a note. '' when it is empty
// or holds only the plain rest r.
function motKind(values) {
  let pitch = false, rhythmRest = false;
  for (const v of values) {
    if (isAttackAct(v)) return 'rhythm';
    if (isNote(v)) pitch = true;
    else if (v._act === 'r') rhythmRest = true;
  }
  return pitch ? 'pitch' : rhythmRest ? 'rhythm' : '';
}
// A rest of a rhythm.
function rhythmRest(time, pos = null) {
  return setMark(new Pip(0, time, 'r', pos), '_act', 'r');
}

// A rhythm that plays with no pitches is silent and takes its time: each act
// becomes a rest of its duration.
function silenceActs(mot) {
  if (!mot || !Array.isArray(mot.values) || motKind(mot.values) !== 'rhythm') return mot;
  return new Mot(mot.values.map(v => {
    if (!isActPip(v)) return v;
    const rest = new Pip(0, v.timeScale, 'r', v.sourcePos);
    if (v.origin) rest.origin = v.origin; // under crux_trace
    return rest;
  }), mot.rng_seed);
}

// True when a list of pips already has a rhythm: it is a bon. A rest, a note
// that came from an act, a note longer than one unit, and a shorter note that
// is not part of an ornament each say so. [4 | 3, 2] is a bon, [[1, 0]/, 0]
// is a pitch mot.
function hasRhythm(values) {
  for (const v of values) {
    if (!(v instanceof Pip)) continue;
    if (v.tag === 'r' || v._act !== undefined || v._notes !== undefined) return true;
    const t = pipTime(v);
    if (t > 1 + TIME_EPSILON) return true;
    if (t < 1 - TIME_EPSILON && v._orn === undefined) return true;
  }
  return false;
}

const BON_HAS_RHYTHM = 'The mot on the pitch side already has a rhythm. Use T.pips . <x, o> to replace it. Use T.pips . (T.acts . <x | 2>) to scale its durations.';

// The note that an x makes from one pitch slot. A slot of one note gives that
// note. An ornament gives one pip on the note it lands on (its last note),
// with the notes of the ornament in _notes: d is the step and w the share of
// the time, both relative to the pip.
// _from says where the note came from, for crux_trace: the pitch pip, the
// act pip, and take, one object for each time a slot is taken, shared with
// the o acts that repeat it. It is not copied to later pips.
function attackFromSlot(notes, time, act = null) {
  const land = notes[notes.length - 1];
  const out = new Pip(land.step, time, null, land.sourcePos);
  if (land.key) out.key = land.key;
  if (land.diad) out.diad = [...land.diad];
  setMark(out, '_act', 'x');
  setMark(out, '_from', { pitch: land, act, take: {} });
  if (notes.length > 1) {
    const total = notes.reduce((sum, n) => sum + pipTime(n), 0);
    setMark(out, '_notes', notes.map(n => ({
      d: n.step - land.step,
      w: pipTime(n) / total,
      diad: n.diad ? n.diad.map(x => x - land.step) : null,
      pos: n.sourcePos ?? null,
      src: n,
    })));
  }
  return out;
}

// The note that an o makes: the last pitch heard again. After an ornament
// that is the note it landed on.
function reattack(last, time, act = null) {
  const out = new Pip(last.step, time, null, last.sourcePos);
  if (last.key) out.key = last.key;
  if (last.diad) out.diad = [...last.diad];
  if (last._from) setMark(out, '_from', { ...last._from, act });
  return setMark(out, '_act', 'o');
}

// A rest that an r of a rhythm made in a join.
function restFromAct(act) {
  return setMark(rhythmRest(act.timeScale, act.sourcePos), '_from', { act });
}

// Join a pitch mot and a rhythm into a bon (docs/plans/rhythmic-mots.md).
// rhythmLeads false is P . R: the rhythm repeats until the pitches are used.
// It stops at an x that would read past the last pitch, and at the end of the
// pass that used the last pitch. rhythmLeads true is R . P: the rhythm plays
// once and the pitches repeat when an x needs more.
// x takes the next pitch slot, o attacks the last pitch again and r rests. An
// o with no pitch before it acts as an x.
function joinRhythm(pitches, acts, rhythmLeads) {
  if (hasRhythm(pitches)) throw new Error(BON_HAS_RHYTHM);
  const slots = motSlots(pitches).map(([a, b]) => pitches.slice(a, b));
  const n = slots.length;
  const out = [];
  if (n === 0) {
    // No pitches: the rests before the first attack play, once.
    for (const a of acts) {
      if (a.tag !== 'r') {
        if (rhythmLeads) throw new Error('The rhythm has an attack and there is no pitch for it.');
        break;
      }
      out.push(restFromAct(a));
    }
    return new Mot(out);
  }
  if (acts.length === 0 || !acts.some(isAttackAct)) {
    throw new Error(acts.length === 0
      ? 'An empty rhythm cannot play the pitches.'
      : 'A rhythm of rests alone never plays the pitches.');
  }
  let next = 0;    // the slot the next x takes
  let last = null; // the last note heard
  for (let pass = 0; ; pass++) {
    const before = next;
    for (const a of acts) {
      if (a.tag === 'r') {
        out.push(restFromAct(a));
      } else if (a.tag === 'o' && last) {
        last = reattack(last, a.timeScale, a);
        out.push(last);
      } else {
        if (!rhythmLeads && next >= n) return new Mot(out);
        last = attackFromSlot(slots[next % n], a.timeScale, a);
        out.push(last);
        next++;
      }
    }
    if (rhythmLeads || next >= n) return new Mot(out);
    if (next === before) {
      throw new Error('A rhythm with no x never leaves the first pitch, so it cannot finish. Write an x, or put the rhythm on the left: <o> . [0, 1, 2].');
    }
  }
}

// X . Y when one side is a rhythm, or null when neither is.
function joinDot(xv, yv) {
  const kx = motKind(xv.values), ky = motKind(yv.values);
  if (kx !== 'rhythm' && ky !== 'rhythm') return null;
  if (kx === 'rhythm' && ky === 'rhythm') return scaleRhythm(xv.values, yv.values);
  return kx === 'rhythm' ? joinRhythm(yv.values, xv.values, true) : joinRhythm(xv.values, yv.values, false);
}

// R . S: Cog for two rhythms. The result has one act for each act of R. S
// repeats over the acts of R. The durations multiply. The letters combine in
// the order x, o, r, and the later one wins: x changes nothing, o turns an
// attack into a reattack, r silences any act.
const ACT_ORDER = { x: 0, o: 1, r: 2 };
function scaleRhythm(acts, by) {
  const out = [];
  for (let i = 0; i < acts.length; i++) {
    const a = acts[i], s = by[i % by.length];
    const tag = ACT_ORDER[s.tag] > ACT_ORDER[a.tag] ? s.tag : a.tag;
    const time = pipTime(a) * pipTime(s);
    out.push(tag === 'r' ? rhythmRest(time, a.sourcePos) : new Pip(0, time, tag, a.sourcePos));
  }
  return new Mot(out);
}

// True when two notes sound the same pitch: the step, the diad and the key.
function sameSound(a, b) {
  if (a.step !== b.step || !sameKey(a, b)) return false;
  const x = a.diad || [], y = b.diad || [];
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

// The act of each pip of a bon: 'r' for a rest, 'o' for a note that came from
// an o and still repeats the note before it, 'x' for any other note. So an o
// that an edit left without its pitch reads as an x, and no operator has to
// promote it.
function bonActs(values) {
  const out = [];
  let last = null;
  for (const v of values) {
    if (!(v instanceof Pip)) { out.push('x'); continue; }
    if (v.tag === 'r') { out.push('r'); continue; }
    out.push(v._act === 'o' && v._notes === undefined && last && sameSound(v, last) ? 'o' : 'x');
    last = v;
  }
  return out;
}

// T.pips: the pitch slots that the x acts of a bon took, as a pitch mot. An
// ornament comes back as an ornament, with its proportions.
function halfPips(values, name) {
  if (values.some(isAttackAct)) throw new Error(`${name}.pips: a rhythm has no pitches.`);
  if (!hasRhythm(values)) return new Mot(values);
  const acts = bonActs(values);
  const out = [];
  values.forEach((v, i) => {
    if (acts[i] !== 'x') return;
    if (v._notes === undefined) {
      const q = new Pip(v.step, 1, null, v.sourcePos);
      if (v.key) q.key = v.key;
      if (v.diad) q.diad = [...v.diad];
      if (v.origin) q.origin = v.origin;
      out.push(q);
      return;
    }
    const orn = _ornNext++;
    for (const n of v._notes) {
      const q = new Pip(v.step + n.d, n.w, null, n.pos ?? v.sourcePos);
      if (v.key) q.key = v.key;
      if (n.diad) q.diad = n.diad.map(x => v.step + x);
      if (v.origin) q.origin = n.src && n.src.origin ? originForNote(v.origin, n.src.origin) : v.origin;
      out.push(setOrn(q, orn));
    }
  });
  return new Mot(out);
}

// T.acts: the acts of a bon, as a rhythm. A pitch mot gives one x for each
// pitch slot, and a rhythm gives itself.
function halfActs(values) {
  if (motKind(values) === 'rhythm') return new Mot(values);
  if (!hasRhythm(values)) return new Mot(motSlots(values).map(([a]) => new Pip(0, 1, 'x', values[a].sourcePos)));
  const acts = bonActs(values);
  return new Mot(values.map((v, i) => {
    const q = acts[i] === 'r' ? rhythmRest(pipTime(v), v.sourcePos) : new Pip(0, pipTime(v), acts[i], v.sourcePos);
    if (v.origin) q.origin = v.origin;
    return q;
  }));
}

class HalfRead {
  constructor(obj, prop, name) {
    this.obj = obj;   // Ref or GlobalPlaceholder
    this.prop = prop; // 'pips' or 'acts'
    this.name = name;
  }

  eval(env) {
    const mot = requireMot(this.obj.eval(env));
    return this.prop === 'pips' ? halfPips(mot.values, this.name) : halfActs(mot.values);
  }
}

// X unpack: every sounding attack becomes an x of its own. An ornament
// becomes its notes, each with its real duration. Rests stay. A pitch mot
// unpacks as it plays with no rhythm: one unit for each pitch slot.
class Unpack {
  constructor(x) {
    this.x = x;
  }

  eval(env) {
    const mot = requireMot(this.x.eval(env));
    if (motKind(mot.values) === 'rhythm') throw new Error('unpack: a rhythm alone has no pitches to unpack. Join it with pitches first.');
    const out = [];
    for (const v of spreadOrnaments(mot).values) {
      if (!(v instanceof Pip) || v.tag === 'r') { out.push(v); continue; }
      const q = clonePip(v);
      out.push(setMark(q, '_act', 'x'));
    }
    return new Mot(out);
  }
}

// The primitive postfix words. Each is bound as a user operator with the
// hole _, so that X unpack parses and runs as a call, and a score that
// defines the name takes its place.
const PRIMITIVE_OPERATORS = {};
function primitiveOperator(name, node) {
  const binding = new MacroBinding(node, true, null, name);
  binding.holes = new Set(['_']);
  PRIMITIVE_OPERATORS[name] = binding;
}
primitiveOperator('unpack', new Unpack(new GlobalPlaceholder()));

// What an at-index entry puts in the place of the pips a to b of a bon
// (docs/plans/rhythmic-mots.md, "@ replaces the half you name"). A rhythm
// replaces the act and keeps the pitch. Pitches replace the pitch and keep
// the act and its duration. Anything else replaces both, as before.
function replaceHalf(values, a, b, out, entry) {
  if (!entry.replace || out.length === 0 || motKind(values) === 'rhythm') return out;
  if (motKind(out) === 'rhythm') {
    if (!values.some(isNote)) return out;
    if (a !== b) throw new Error(`at-index entry "${entry.text}": a rhythm replaces one act of a bon at a time. Write one entry for each act.`);
    const target = values[a];
    let last = null;
    for (let i = a - 1; i >= 0 && !last; i--) if (values[i] instanceof Pip && !values[i].tag) last = values[i];
    const made = [];
    let usedX = false;
    const attack = time => {
      if (usedX) throw new Error(`at-index entry "${entry.text}": a replacement of several acts can hold one x at most, because a second x needs a pitch. Replace both halves in parentheses, as in ([7, 5] . <x, x>).`);
      usedX = true;
      const q = clonePip(target);
      q.timeScale = time;
      return setMark(q, '_act', 'x');
    };
    for (const act of out) {
      const time = pipTime(act);
      if (act.tag === 'r') made.push(rhythmRest(time, target.sourcePos));
      else if (target.tag === 'r') made.push(act.tag === 'o' && last ? (last = reattack(last, time)) : rhythmRest(time, target.sourcePos));
      else if (act.tag === 'o' && last) made.push(last = reattack(last, time));
      else made.push(last = attack(time));
    }
    return made;
  }
  // Pitches on a bon: one pitch slot for each target keeps the acts.
  if (!hasRhythm(values) || hasRhythm(out)) return out;
  const slots = motSlots(out);
  if (slots.length !== b - a + 1) return out;
  return slots.map(([s, e], i) => {
    const target = values[a + i];
    const q = attackFromSlot(out.slice(s, e), pipTime(target));
    if (target instanceof Pip && target._act !== undefined && !target.tag) setMark(q, '_act', target._act);
    return q;
  });
}

// crux_trace: a copy of the frames of an act down to the frame of the join
// (bon: true), with the origin of one note of the ornament below it.
function originForNote(origin, noteOrigin) {
  const copy = { ...origin };
  if (origin.bon || !origin.next) {
    if (origin.bon) copy.next = noteOrigin;
    return copy;
  }
  copy.next = originForNote(origin.next, noteOrigin);
  return copy;
}

// A voice as a host gets it: an ornament that one x took becomes its notes
// again, each with its share of the time.
function spreadOrnaments(mot) {
  if (!mot || !Array.isArray(mot.values) || !mot.values.some(v => v instanceof Pip && v._notes !== undefined)) return mot;
  const out = [];
  for (const v of mot.values) {
    if (!(v instanceof Pip) || v._notes === undefined) { out.push(v); continue; }
    for (const n of v._notes) {
      const q = new Pip(v.step + n.d, v.timeScale * n.w, v.tag, n.pos ?? v.sourcePos);
      if (v.key) q.key = v.key;
      if (n.diad) q.diad = n.diad.map(x => v.step + x);
      // Under crux_trace: the path of the act, ending at this note's own pitch.
      if (v.origin) q.origin = n.src && n.src.origin ? originForNote(v.origin, n.src.origin) : v.origin;
      out.push(q);
    }
  }
  return new Mot(out, mot.rng_seed);
}

// "^" with a rhythm on either side.
function rhythmGuard(op, xv, yv) {
  if (motKind(xv.values) !== 'rhythm' && motKind(yv.values) !== 'rhythm') return;
  throw new Error(`A rhythm has no pitches, so "${op}" cannot change it.`);
}

// X * Y when one side is a rhythm, or null when neither is, and null for a
// rhythm times a time-only mot (R * |2, R : 2): there the pip arithmetic of
// Mul scales each act.
function rhythmTimes(xv, yv) {
  const kx = motKind(xv.values), ky = motKind(yv.values);
  if (kx !== 'rhythm' && ky !== 'rhythm') return null;
  if (kx === 'rhythm' && ky === 'rhythm') throw new Error('"*" with two rhythms has no meaning. To scale a rhythm by a rhythm, write R . S.');
  if (ky === 'rhythm') {
    throw new Error('"*" with a rhythm on the right has no meaning yet. To start the rhythm at each pitch in turn, put the rhythm on the left: R * P. To join them, write P . R.');
  }
  if (yv.values.length > 0 && yv.values.every(v => v instanceof Pip && v._pipeOnly && !v.tag)) return null;
  return fanRhythm(xv.values, yv.values);
}

// R * P: the fan. The rhythm starts at each pitch in turn. A copy reads
// ahead for its later x acts, and stops before it reads past the last pitch.
// A pitch with a time scales its copy: R * 4|2 starts at 4 and doubles the
// durations.
function fanRhythm(acts, pitches) {
  if (pitches.some(v => v instanceof Pip && v.tag === 'r')) {
    throw new Error('The pitches of a fan (R * P) cannot hold a rest.');
  }
  const slots = motSlots(pitches).map(([a, b]) => pitches.slice(a, b));
  const n = slots.length;
  const out = [];
  for (let start = 0; start < n; start++) {
    const first = slots[start];
    const scale = first.length === 1 ? pipTime(first[0]) : 1;
    let next = start, last = null;
    for (const a of acts) {
      const time = pipTime(a) * scale;
      if (a.tag === 'r') {
        out.push(setMark(rhythmRest(time, a.sourcePos), '_from', { act: a }));
      } else if (a.tag === 'o' && last) {
        out.push(last = reattack(last, time, a));
      } else {
        if (next >= n) break;
        out.push(last = attackFromSlot(slots[next], time, a));
        next++;
      }
    }
  }
  return new Mot(out);
}

// X rev: the sound of X backward.
// - A pitch mot: its pips in reverse order. An ornament turns around too.
// - A rhythm: the acts in reverse order, with their durations. A group is an
//   x and the o acts that repeat it, across rests. In the new order the first
//   attack of each group is the x and the others are o.
// - A bon: both. An ornament that one x took turns around inside its act and
//   always keeps an x.
class Rev {
  constructor(x) {
    this.x = x;
  }

  eval(env) {
    const mot = requireMot(this.x.eval(env));
    const values = mot.values;
    const rhythm = motKind(values) === 'rhythm';
    if (!rhythm && !hasRhythm(values)) return new Mot([...values].reverse());
    // The group of each act: a new one at each x, and at an o with no attack before it.
    const acts = rhythm ? values.map(v => v.tag) : bonActs(values);
    const group = [];
    let g = -1;
    acts.forEach((a, i) => {
      if (a === 'r') group[i] = null;
      else if (a === 'x' || g < 0) group[i] = ++g;
      else group[i] = g;
    });
    const seen = new Set();
    const out = [];
    for (let i = values.length - 1; i >= 0; i--) {
      const v = values[i];
      if (acts[i] === 'r') { out.push(rhythm ? rhythmRest(pipTime(v), v.sourcePos) : v); continue; }
      const first = !seen.has(group[i]);
      seen.add(group[i]);
      if (rhythm) { out.push(new Pip(0, pipTime(v), first ? 'x' : 'o', v.sourcePos)); continue; }
      const q = clonePip(v);
      if (v instanceof Pip && v._notes !== undefined) {
        const notes = v._notes;
        const land = v.step + notes[0].d; // the ornament now lands on its first note
        q.step = land;
        const landDiad = notes[0].diad ? notes[0].diad.map(x => v.step + x) : null;
        q.diad = landDiad;
        setMark(q, '_notes', [...notes].reverse().map(n => ({
          ...n, d: v.step + n.d - land, diad: n.diad ? n.diad.map(x => v.step + x - land) : null,
        })));
        setMark(q, '_act', 'x');
      } else if (q instanceof Pip) {
        setMark(q, '_act', first ? 'x' : 'o');
      }
      out.push(q);
    }
    return new Mot(out);
  }
}
primitiveOperator('rev', new Rev(new GlobalPlaceholder()));

class RhythmLit {
  // items: { act, scale, pos, where } or { group, name, slash, scale, pos, where }.
  // scale is null, a number or a NumRef.
  constructor(items, text = '') {
    this.items = items;
    this.text = text;
  }

  eval(env) {
    const out = [];
    for (const it of this.items) {
      let scale = 1;
      if (it.scale !== null && it.scale !== undefined) {
        scale = typeof it.scale === 'number' ? it.scale : it.scale.eval(env);
        if (typeof scale !== 'number' || !(scale > 0)) {
          throw new Error(`${it.where || ''}A duration in a rhythm must be a number above zero.`);
        }
      }
      if (it.act) {
        out.push(it.act === 'r' ? rhythmRest(scale, it.pos) : new Pip(0, scale, it.act, it.pos));
        continue;
      }
      if (it.name && (!env || !env.has(it.name))) {
        throw new Error(`${it.where || ''}"${it.name}" in a rhythm is not a name that the score defines.`);
      }
      const value = it.group.eval(env);
      const acts = value instanceof Mot ? value.values : null;
      if (!acts || !acts.every(isActPip)) {
        throw new Error(`${it.where || ''}"${it.name ?? 'a group'}" in a rhythm must be a rhythm.`);
      }
      let factor = scale;
      if (it.slash) {
        const total = motTime({ values: acts });
        if (!(total > 0)) continue;
        factor = scale / total;
      }
      for (const a of acts) {
        out.push(a.tag === 'r' ? rhythmRest(a.timeScale * factor, a.sourcePos) : new Pip(0, a.timeScale * factor, a.tag, a.sourcePos));
      }
    }
    return new Mot(out);
  }

  toString() {
    return this.text;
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
        // A timeScale that holds a property read (12.0) is resolved
        // by resolveTimeSpec. Any other goes down the path of 11.1, so that
        // its draws come in the same order.
        if (holdsRead(ts)) {
          ts = resolveTimeSpec(ts, rng, env);
        } else {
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
        }
        // A.indexes as a step splices the indices of A (13.0).
        if (value.step instanceof MemberAccess && value.step.propName === 'indexes') {
          const count = value.step.indexCount(env);
          for (let i = 0; i < count; i++) resolved.push(new Pip(i, ts, null, value.sourcePos));
          continue;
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
          if (value._pipeOnly) np._pipeOnly = true;
          resolved.push(np);
        } else {
          resolved.push(value);
        }
      } else if (value instanceof Range) {
        const pips = value.expandToPips(rng, env);
        for (const p of pips) { resolved.push(p); }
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
        } else if (holdsRead(spec)) {
          // A timeScale that holds a property read (12.0)
          ts = resolveTimeSpec(spec, rng, env);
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
            } else if (holdsRead(extra)) {
              // | T after a curly of pips, where T holds a property read (12.0)
              ts = ts * resolveTimeSpec(extra, rng, env);
            } else if (extra && typeof extra === 'object') {
              const rhsRaw = extra.rhs;
              const rhsVal = typeof rhsRaw === 'number' ? rhsRaw : resolveRandNumToNumber(rhsRaw, rng, env);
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
          // A factor that holds a property read is resolved (12.0).
          // Any other is used as 11.1 used it.
          const factor = holdsRead(value.op.factor) ? resolveTimeSpec(value.op.factor, rng, env) : value.op.factor;
          for (const p of expanded) { const np = new Pip(p.step, p.timeScale * factor); resolved.push(np); }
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
          const diadPip = basePip.withDiad(allDiad);
          // A diad has one duration. It is written on the first step or
          // after the last: [12 | 4 & 15 & 19] and [12 & 15 & 19 | 4] are the
          // same pip (and the second is how a diad prints). The first step's
          // duration wins when both are written.
          const lastPip = rightMot.values[rightMot.values.length - 1];
          if (basePip.timeScale === 1 && lastPip && lastPip.timeScale !== 1) diadPip.timeScale = lastPip.timeScale;
          resolved.push(diadPip);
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
    const body = this.values.map(value => value.toString()).join(', ');
    // A rhythm prints as it is written.
    return motKind(this.values) === 'rhythm' ? '<' + body + '>' : '[' + body + ']';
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
      pieces.push(pieceValues.map(p => {
        const q = carryKey(new Pip(p.step, p.timeScale, p.tag), p);
        if (p._pipeOnly) q._pipeOnly = true;
        return q;
      }));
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
    const innerMot = requireMot(this.expr.eval(env));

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

// Inside a mot, P * 2 or (b1 * -2) is arithmetic, and every name in it must
// hold a single number. Before 6.0 a name that held a longer mot switched the
// expression to the mot operator (fan add), so the meaning of * depended on
// the length of a value. Now that is an error. The fan add is still written
// with a mot on the right, [T * [2]], or outside the mot, T * 2.
class ArithOrMotExpr extends NestedMotExpr {
  constructor(arith, expr, sourcePos = null, where = '') {
    super(expr);
    this.arith = arith;
    this.sourcePos = sourcePos;
    this.where = where;
  }

  eval(env) {
    let n;
    try {
      n = this.arith.eval(env);
    } catch (e) {
      if (e && e.notSingleNumber) {
        const m = /^(Line \d+, col \d+: )?(.*)$/s.exec(this.where);
        throw new Error(`${m[1] || ''}inside a mot, "${m[2]}" is arithmetic, and ${e.message}. For the fan add, put a mot on the right ([${m[2].replace(/(\S+)$/, '[$1]')}]) or write it outside the mot.`);
      }
      throw e;
    }
    return new Mot([new Pip(n, 1, null, this.sourcePos)]);
  }
}


// Drop operator: drops N elements from the end (positive N) or start (negative N)
class DropTransform {
  constructor(expr, count, position, quiet = false) {
    this.expr = expr;
    this.count = count;
    this.position = position; // of the backslash, for the drop-all warning
    this.quiet = quiet;       // true when the parse gave pipe-then-drop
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
      const rng = motRng(motif);
      const num = resolveRandNumToNumber(this.count, rng, env);
      k = Math.trunc(num);
    }

    // A drop of every pip is seldom meant. The run goes on with an empty mot.
    if (Math.abs(k) >= n && !this.quiet && this.position != null) {
      noteRunWarning({
        kind: 'drop-all',
        name: '\\',
        position: this.position,
        message: `"\\ ${k}" drops ${Math.abs(k)} ${Math.abs(k) === 1 ? 'pip' : 'pips'} from a mot of ${n}, so the result has no pips.`,
      });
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
  Lens, DotLens, DotJam,
  RotateOp, DotRotate, DotZip,
  DisplaceOp, MotTimeScaleOp,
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
  const visitingRef = new Set(); // names being expanded on the current path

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

    if (node instanceof Call) {
      // A call (14.0) counts as one transform over its operands.
      visit(node.left, depth + 1);
      if (node.right) visit(node.right, depth + 1);
      return;
    }

    // An elision is a concatenation that shares pips: as ",".
    if (excludeConcat && (node instanceof FollowedBy || node instanceof Elision)) {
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

    if (node instanceof FillOp) {
      // A fill is a repeat: transparent, at the depth of its mot.
      visit(node.expr, depth);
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
      // A name already being expanded on this path is a definition that uses
      // itself (A = A * [1, 0]); stop there rather than expand without end.
      const key = node.name;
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

    if (node instanceof RepeatByCount || node instanceof FillOp) {
      const h = height(node.expr);
      memo.set(node, h);
      return h;
    }

    if (node instanceof KeyOp) {
      const h = height(node.x);
      memo.set(node, h);
      return h;
    }

    if (excludeConcat && (node instanceof FollowedBy || node instanceof Elision)) {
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

    if (node instanceof Call) {
      // A call (14.0) counts as one transform over its operands.
      const h = 1 + Math.max(height(node.left), node.right ? height(node.right) : 0);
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
// The parser's message for a failed match. One case is made plainer: an
// operator letter written against what follows it (l3, s2, x jam). The guard
// on the letter fails right after it, and Ohm's reason ("Expected not (an
// alpha-numeric character ...)") does not say why.
const GLUED_OP_REASON = 'Expected not (an alpha-numeric character or "_")';
function parseFailureMessage(matchResult, source) {
  const msg = matchResult.message;
  const dotsHint = rangeFailureHint(source, matchResult.getRightmostFailurePosition());
  if (dotsHint) return msg.slice(0, msg.lastIndexOf('\n') + 1) + dotsHint;
  const callHint = callFailureHint(source, matchResult.getRightmostFailurePosition());
  if (callHint) return msg + '\n' + callHint;
  if (!msg.endsWith(GLUED_OP_REASON)) return msg;
  const pos = matchResult.getRightmostFailurePosition();
  const m = /(\.?[a-z])$/.exec(source.slice(Math.max(0, pos - 2), pos));
  const word = /^[A-Za-z0-9_]+/.exec(source.slice(pos));
  if (!m || !word) return msg;
  const op = m[1].length === 2 && source[pos - 2] === '.' ? m[1] : m[1].slice(-1);
  const glued = op + word[0];
  const hint = `"${op}" is an operator and must not touch what follows it. Write "${op} ${word[0]}", not "${glued}", or use another name if "${glued}" is a name.`;
  return msg.slice(0, msg.length - GLUED_OP_REASON.length) + hint;
}

// Hints for parse failures near a user operator (14.0): a one-letter
// operator name, a call word with no space before it, and $ outside a
// definition. Only for a name the source defines with a hole.
// The word at pos, or the one that ends there, or ''.
function wordAt(source, pos) {
  let start = pos;
  while (start > 0 && /[A-Za-z0-9_]/.test(source[start - 1])) start--;
  const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(start));
  return word ? word[0] : '';
}

// True if the source defines `name` on a line with _ or $ in it: a name with
// a hole, by the text alone (for messages of a parse that failed).
function definedOpenName(source, name) {
  if (!name) return false;
  return new RegExp(`(^|\\n)[ \\t]*${name}[ \\t]*(\\?=|:=|=)[^\\n]*(\\b_\\b|\\$)`).test(source);
}

function callFailureHint(source, pos) {
  const definedOpen = name => definedOpenName(source, name);
  if (source[pos] === '$') {
    return '"$" is the right operand of a user operator, and an operator is missing before it. Use $ in a definition with _, as in "win = _ p ([0...$ - 1] * [0..._.count - $])".';
  }
  // The word at the failure, or the one that ends there.
  let start = pos;
  while (start > 0 && /[A-Za-z0-9_]/.test(source[start - 1])) start--;
  const word = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(start));
  if (!word) return null;
  const name = word[0];
  pos = start;
  if (name.length === 1 && /[ \t]/.test(source[pos - 1] || '') && definedOpen(name)) {
    return `"${name}" is defined with a hole, but a user operator's name has two or more characters, so "${name}" cannot be called. Rename it, as in "${name}${name} = ..." and "X ${name}${name}".`;
  }
  if (name.length > 1 && /[\])0-9]/.test(source[pos - 1] || '') && definedOpen(name)) {
    const before = /[^\s]*$/.exec(source.slice(0, pos))[0];
    return `A call word needs a space before it: write "${before} ${name}", not "${before}${name}".`;
  }
  return null;
}

// Plainer messages for parse failures at a range or at postfix dots (13.0),
// from the text on the line before and after the failure.
function rangeFailureHint(source, pos) {
  const lineStart = source.lastIndexOf('\n', pos - 1) + 1;
  const lineEnd = source.indexOf('\n', pos);
  const before = source.slice(lineStart, pos);
  const after = source.slice(pos, lineEnd < 0 ? source.length : lineEnd);
  // "|" on the left end of a range: [0|2...3], [0 | {1,2}...3]
  if (/\|\s*(\{[^{}]*\}[$?=\w]*)?[^,[\]&|{}]*?(\.\.|->)[^,[\]&|{}]*$/.test(before) || (/\|[^,[\]&|{}]*$/.test(before) && /^\s*(\.\.|->)/.test(after))) {
    return RANGE_PIPE_MESSAGE;
  }
  // "|" on the right end, with what the duration rules do not read: [0...3 | * 2],
  // [0...1 | N]. Not after a diad, whose range may take "|".
  const entry = before.slice(Math.max(before.lastIndexOf(','), before.lastIndexOf('[')) + 1);
  if (!entry.includes('&') && /(\.\.|->)[^,[\]&|{}]*\|[^,[\]&|]*$/.test(entry)) return RANGE_PIPE_MESSAGE;
  // A chain in curlies: {0...3...1}
  if (/\{[^{}]*(\.\.|->)[^{}]*$/.test(before) && /^[^{}]*?(\.\.|->)/.test(before.slice(before.lastIndexOf('{')).replace(/^\{[^.>-]*(\.\.\.?|->)/, '') + after)) {
    return 'A range in curlies has two points, as in {0...3}. To choose among more, write the numbers: {0, 1, 2, 3}.';
  }
  const dots = /(\.\.\.?)\s*$/.exec(before);
  if (!dots) return null;
  // Dots with nothing after them inside a mot: [P..., 3]
  if (/^\s*[,\]]/.test(after)) {
    return `A range needs an end after "${dots[1]}", as in [P${dots[1]}3]. Inside a mot, dots after a value are always a range. For postfix dots on a name in a mot, write it in parentheses: [(P ${dots[1]}), 3].`;
  }
  // A value after postfix dots: A ... 5, @2...3 ... 7
  if (/^\s*[-+\d{(]/.test(after)) {
    return `Postfix "${dots[1]}" takes no value after it. A range outside a mot has a number, a curly or a parenthesised arithmetic expression at each end, as in 0...5. For a range from a name, write it in a mot: [A${dots[1]}5].`;
  }
  return null;
}

// A rhythm word on the left of a definition (16.1). Read from the text before
// the parse: the grammar stops at a use of the name (P * xx, [xx + 1]) or at the
// definition with a general message, and this one says what to do.
// The place is in the input as given: the source of the parse has a new line for
// each ";".
//
// The same letters with capitals (Xoox, RO) are reserved: a later version may
// give X, O and R a meaning in a rhythm word. They have none yet, so only a
// definition is an error. X, O and R alone are names.
function refuseWordDefinition(source, input, positionMap) {
  const m = new RegExp(`(^|\\n)([ \\t]*)(${RHYTHM_WORD}|[xorXOR][xorXOR_]+)[ \\t]*(?::=|\\?=|=(?!=))`).exec(source);
  if (!m) return;
  const at = m.index + m[1].length + m[2].length;
  const { line, column } = locateWarning({ position: at }, input, positionMap);
  const word = m[3];
  const why = isRhythmWord(word) ? 'is a rhythm' : 'is reserved for rhythms';
  throw new Error(`Line ${line}, col ${column}: "${word}" ${why} and cannot be a name. Use another name, as in "Knock = xoox". tools/migrate-rhythm-words.js renames it in old programs.`);
}

function parseInternal(input, preprocess = true, seedEnv = null) {
  const { source, positionMap } = preprocess ? preprocessSource(input) : { source: input, positionMap: null };
  refuseWordDefinition(source, input, positionMap);
  const matchResult = g.match(source);
  // A program that does not parse gives the message of the grammar with no
  // calls (13.0 with the pin of 14.0), which does not list the call forms.
  // Every program that it reads, the grammar with calls reads the same way.
  if (matchResult.failed()) {
    // The message of the grammar with no calls, unless that grammar stops at
    // a call of a name the program defines with a hole and the grammar with
    // calls read farther: then the failure is after the call, and its place
    // is the one to show.
    const plain = gNoCalls.match(source);
    const at = plain.failed() ? plain.getRightmostFailurePosition() : -1;
    const farther = at >= 0 && matchResult.getRightmostFailurePosition() > at && definedOpenName(source, wordAt(source, at));
    const use = plain.failed() && !farther ? plain : matchResult;
    throw new Error(parseFailureMessage(use, source));
  }
  const ast = parseWithWarnings(matchResult, input, positionMap, seedEnv);
  return { ast, positionMap };
}

// A warning with its position in the source as given, and its 1-based line
// and column.
function locateWarning(w, input, positionMap) {
  const position = positionMap ? (positionMap[w.position] ?? w.position) : w.position;
  if (typeof position !== 'number') return { ...w };
  const before = String(input).slice(0, position).split('\n');
  return { ...w, position, line: before.length, column: before[before.length - 1].length + 1 };
}

// Run the parse semantics and attach the warnings it found to the AST as
// ast.warnings. Positions are in the original input; line and column are
// 1-based.
function parseWithWarnings(matchResult, input, positionMap, seedEnv = null) {
  _parseWarnings = [];
  _holesTable = holesTableFrom(seedEnv);
  // The primitive postfix words: a score's own definition takes their place.
  for (const name of Object.keys(PRIMITIVE_OPERATORS)) {
    if (!_holesTable.has(name)) _holesTable.set(name, new Set(['_']));
  }
  _writtenHoles = new Set();
  _parseInput = String(input);
  _parsePositionMap = positionMap;
  _frameDecl = null;
  _seenExprStmt = false;
  _seenFrameOp = false;
  let ast;
  let found;
  try {
    ast = s(matchResult).parse();
  } finally {
    found = _parseWarnings;
    _parseWarnings = [];
  }
  ast.warnings = found.map(w => locateWarning(w, input, positionMap));
  ast.input = String(input);
  ast.positionMap = positionMap;
  ast.sectionRanges = sectionRanges(ast, String(input), positionMap);
  return ast;
}

// The place of each section in the source, from the parse. One entry per
// section, in order: { start, end, line_start, line_end, voice }.
//   start, end   character offsets into the source as given (end exclusive).
//                Section 1 starts at 0. Each later section starts at its "!",
//                so the "!" and its offset belong to the section they begin.
//                A section ends where the next one starts; the last ends at
//                the end of the source. The ranges cover the source with no
//                gap and no overlap.
//   line_start, line_end
//                1-based lines of the first and last character (a line ends
//                at "\n"). A "!" stands alone on its logical line. A
//                line can hold code and a "!" only through ";", as in
//                "[0]; !; [1]", and such a line is in two sections.
//   voice        the 1-based index of the section in the result's sections,
//                or null for a section that plays nothing (only definitions
//                that use _, global ops, or nothing at all).
// A comment is not a statement, so a "!" in a comment starts no section. A
// comment line between the last statement of a section and the next "!" is in
// the earlier section; one after the "!" is in the later section.
function sectionRanges(prog, input, positionMap) {
  if (!prog || !Array.isArray(prog.sections) || prog.sections.length === 0) return [];
  const starts = (prog.sectionStarts || [0]).map((p, i) => {
    if (i === 0) return 0;
    return positionMap ? (positionMap[p] ?? p) : p;
  });
  const lineAt = pos => {
    let line = 1;
    for (let i = input.indexOf('\n'); i !== -1 && i < pos; i = input.indexOf('\n', i + 1)) line++;
    return line;
  };
  let voice = 0;
  return prog.sections.map((stmts, i) => {
    const start = starts[i];
    const end = i + 1 < starts.length ? starts[i + 1] : input.length;
    const plays = stmts.some(st => !(st instanceof GlobalOpStmt) && !(st instanceof FrameDecl) && !(st instanceof FrameOpStmt) && !(st instanceof MacroAssign && st.deferred));
    const line_start = lineAt(start);
    const line_end = end > start ? lineAt(end - 1) : line_start;
    return { start, end, line_start, line_end, voice: plays ? ++voice : null };
  });
}

// Parse raw source with semicolon support - preserves source positions for utility functions.
// Returns { ast, positionMap } where positionMap can translate processed -> original positions
function parseRaw(input) {
  return parseInternal(input, true);
}

// Public parse function with preprocessing for convenience (semicolons, trim).
// Returns just the AST for backward compatibility. seedEnv (optional): the
// host's bindings, as crux_interp takes them. The parse reads which of them
// are open (14.0).
function parse(input, seedEnv) {
  const { ast } = parseInternal(input, true, seedEnv || null);
  return ast;
}

golden.parse = parse;

// Warnings for a source without running it: the parse warnings, as in
// crux_interp's result. Returns [] when the source does not parse.
golden.CruxWarnings = function (input, seedEnv) {
  try {
    return parse(input, seedEnv).warnings || [];
  } catch (_) {
    return [];
  }
};

// The place of each section in the source, without running the program:
// prog.sectionRanges, as crux_interp returns it in section_ranges. Throws when
// the source does not parse. Hosts read their comment directives before a run
// and use this to tell which section a line is in.
golden.CruxSectionRanges = function (input, seedEnv) {
  return parse(input, seedEnv).sectionRanges;
};

// options (12.0): { frameDuration }, the frame duration in Crux units that the
// host passes. Used only when the program declares none.
// Run f with the run state of its own, and put back the run state of the
// caller after it: a host value can run a program in the middle of a run (in
// a frame op too) and leave its choices as they were.
function isolatedRun(f) {
  const saved = [_run, _lockStack, _frameVoice, _inFrameOps, _markScope];
  const lists = [_operandReads, _callStack, _atTargets];
  const savedLists = lists.map(l => l.splice(0));
  _lockStack = [];
  _frameVoice = 0;
  _inFrameOps = false;
  _markScope = null;
  try {
    return f();
  } finally {
    [_run, _lockStack, _frameVoice, _inFrameOps, _markScope] = saved;
    lists.forEach((l, i) => { l.length = 0; l.push(...savedLists[i]); });
  }
}

golden.crux_interp = function (input, seedEnv, options) {
  const frameDuration = options ? options.frameDuration : undefined;
  if (frameDuration != null && (typeof frameDuration !== 'number' || !Number.isFinite(frameDuration) || frameDuration <= 0)) {
    throw new Error(`crux_interp: options.frameDuration must be a finite number above 0, got ${frameDuration}`);
  }
  const { parseSeed, runSeed } = splitSeed(seedEnv);
  const prog = parse(input, parseSeed);
  const saved = _runWarnings;
  _runWarnings = [];
  let value, runWarnings;
  try {
    value = isolatedRun(() => {
      resetRunRng();
      const v = prog.interp(runSeed, { frameDuration });
      // random: the run drew from the run generator (an open or frozen choice
      // was made). A host can skip running the program again when it is false.
      v.random = runState().draws > 0;
      return v;
    });
  } finally {
    runWarnings = _runWarnings;
    _runWarnings = saved;
  }
  // warnings: problems that do not stop the run, such as an assignment to a
  // reserved operator letter. Each is { kind, name, message, position, line, column }.
  value.warnings = [...(prog.warnings || []), ...runWarnings.map(w => locateWarning(w, prog.input, prog.positionMap))];
  // section_ranges: where each section is in the source (see sectionRanges).
  // Comments, directive lines among them, are not read: a host reads them
  // itself.
  return { ...value, section_ranges: prog.sectionRanges || [] };
}

// Parse and evaluate a source for its bindings only, and return the populated
// environment (a Map). Sections and voices are ignored. `=` names are
// MacroBindings (lazy ASTs), `:=` names are evaluated Mots, operator aliases
// are op entries: the shape crux_interp takes as seedEnv. An optional seedEnv
// is copied and layered under the source's own bindings. Throws on a bad
// reference. Hosts use this to share definitions between programs.
golden.crux_env = function (input, seedEnv) {
  return bindingsFor(input, seedEnv);
};

function bindingsFor(input, seedEnv, library) {
  const { parseSeed, runSeed } = splitSeed(seedEnv);
  const prog = parse(input, parseSeed);
  const env = runSeed ? new Map(runSeed) : new Map();
  if (library) {
    if (prog.sections.length > 1) throw new Error('A library cannot have a section separator.');
    for (const stmt of prog.sections[0] || []) {
      if (!(stmt instanceof MacroAssign || stmt instanceof EvalAssign)) {
        throw new Error('A library can contain only definitions and comments.');
      }
      if (stmt.where) stmt.where = library + ', ' + stmt.where;
    }
  }
  // A declared frame duration is known while the source runs (12.0). It is
  // not a binding, so it is not in the map returned.
  env.delete(FRAME_KEY);
  if (prog.frameDeclared != null) env.set(FRAME_KEY, prog.frameDeclared);
  // The primitive postfix words (rev, unpack) are known while the source
  // runs. They are not bindings of the source, so they are not returned.
  const primitives = Object.entries(PRIMITIVE_OPERATORS).filter(([name]) => !env.has(name));
  for (const [name, binding] of primitives) env.set(name, binding);
  try {
    isolatedRun(() => {
      resetRunRng();
      for (const stmts of prog.sections) for (const stmt of stmts) stmt.eval(env);
    });
  } finally {
    env.delete(FRAME_KEY);
    for (const [name, binding] of primitives) if (env.get(name) === binding) env.delete(name);
  }
  return env;
}

// Host helpers. Keep file names out of the grammar and library positions
// out of the score. A host resolves all imports before parsing the score.
const IMPORT_LINE = /^[ \t]*\/\/[ \t]*#import\b(.*)$/m;
golden.crux_has_imports = source => IMPORT_LINE.test(source);

// libraries: Map(name -> text) or resolve(name, importer) -> text or
// { id, source }. Equal ids refer to one library for this run only.
golden.crux_imports = function (source, libraries, { id, seedEnv } = {}) {
  const active = new Set(id ? [id] : []);
  const loaded = new Set();
  let env = seedEnv;
  function visit(text, parent) {
    if (!golden.crux_has_imports(text)) return;
    const lines = text.split(/\r\n?|\n/);
    for (let i = 0; i < lines.length; i++) {
      const match = IMPORT_LINE.exec(lines[i]);
      if (!match) continue;
      const name = match[1].split('//', 1)[0].trim();
      try {
        if (!name || !/^\s/.test(match[1])) throw new Error('Write // #import ornaments.crux on its own line.');
        const entry = typeof libraries === 'function' ? libraries(name, parent) : libraries?.get(name);
        const key = typeof entry === 'string' ? name : entry?.id;
        const body = typeof entry === 'string' ? entry : entry?.source;
        if (!key || typeof body !== 'string') throw new Error('Library not found.');
        if (loaded.has(key)) continue;
        if (active.has(key)) throw new Error('Circular import: ' + [...active, key].join(' -> '));
        active.add(key);
        visit(body, key);
        active.delete(key);
        env = bindingsFor(body, env, key);
        loaded.add(key);
      } catch (cause) {
        const error = new Error(`#import ${name} (line ${i + 1}): ${cause.message}`, { cause });
        error.importLine = i + 1;
        throw error;
      }
    }
  }
  visit(source, id);
  return env;
};

// The mark of the frame (14.0, see frameMarked) on every operator, on a mot,
// on % and on a property read. Outside the frame ops each eval is as before.
for (const C of [FramePlaceholder, FollowedBy, Elision, Mul, Expand, RepeatByCount, FillOp, Dot, LegacyJamOp, LegacyDotJam, DotJam,
  DotExpand, RotateOp, DotRotate, Steps, DotSteps, Lens, DotLens, DotZip, ZipInfix, FoldOp, PickOp, DisplaceOp,
  MotTimeScaleOp, KeyOp, Subdivide, TieOp, DotsPost, BoundaryShift, AtIndexOp, Mot, NestedMot, NestedMotExpr,
  ArithOrMotExpr, DropTransform]) {
  C.prototype.eval = markEval(C.prototype.eval);
}
MemberAccess.prototype.eval = markMemberEval(MemberAccess.prototype.eval);

// Internals for src/fold/trace.js (crux_trace). Not a public API.
golden._cruxInternals = {
  preprocessSource, Pip, Mot, NestedMot, NestedMotExpr, Ref, GlobalPlaceholder,
  FollowedBy, Elision, Mul, Expand, RepeatByCount, FillOp, Dot, MotTimeScaleOp,
  DotJam, LegacyJamOp, LegacyDotJam, DotExpand, RotateOp, DotRotate, Steps, DotSteps,
  Lens, DotLens, DotZip, ZipInfix, FoldOp, DisplaceOp, Subdivide,
  PickOp, pickIndex,
  // Ornament marks and pitch slots (groundwork for rhythm mots).
  motSlots, clonePip,
  // Rhythm mots: the literal, and what a list of pips is.
  isRhythmWord, RhythmLit, motKind, silenceActs, hasRhythm, joinRhythm, spreadOrnaments,
  scaleRhythm, bonActs, halfPips, halfActs, HalfRead, Unpack, Rev, fanRhythm,
  // Time (12.0): the time of a pip or a mot, and the tolerance for equal times.
  TIME_EPSILON, sameTime, pipTime, motTime, cutAtTime, MAX_FILL_PIPS,
  FrameDecl, FRAME_KEY, FRAME_VOICE_KEY, FramePlaceholder, FrameOpStmt,
  TieOp, AtIndexOp, DropTransform, KeyOp, DotsPost, BoundaryShift,
  // Number of at-index entries being evaluated: inside one, the trace adds no frames.
  atEntryDepth: () => _atTargets.length,
  // tools/migrate-jam.js: parse and run j, .j, d and .d as in Crux 11.1.
  setLegacyJam: on => { _legacyJam = !!on; },
  // tools/migrate-rhythm.js: run .j, a negative timescale and a rest inside a
  // pitch mot as in Crux 15. Returns the previous setting.
  setLegacyRhythm: on => { const was = _legacyRhythm; _legacyRhythm = !!on; return was; },
  // Returns the previous setting, so that a caller can put it back.
  setLegacyStepsFoldLens: on => { const was = _legacyStepsFoldLens; _legacyStepsFoldLens = !!on; return was; },
  // tools/migrate-user-operators.js: read the pin "$" of 13.0. Returns the
  // previous setting.
  setLegacyPins: on => { const was = _legacyPins; _legacyPins = !!on; return was; },
  // Phrase elision: the parse refuses it when this is off. On by default.
  // Returns the previous setting.
  setElision: on => { const was = _elision; _elision = !!on; return was; },
  // Rhythm mots: keep the acts of a rhythm voice in the result (tests).
  // Returns the previous setting.
  setKeepActs: on => { const was = _keepActs; _keepActs = !!on; return was; },
  // tools/migrate-user-operators.js: where a 13.0 text needs a rewrite for
  // 14.0, in offsets of the text as given. pins: each "$" after a curly
  // ({ start, end, name }, the "$" and its seed name). entries: each replace
  // entry whose value starts with an open name ({ start, end, name, lone },
  // lone when the value is the name alone). error: the parse error that
  // stopped the search for entries, or null. Null when the text does not
  // match the grammar.
  migrationSites: input => {
    const savedPins = _legacyPins;
    const savedProbe = _entryProbe;
    _legacyPins = true;
    _entryProbe = [];
    try {
      const { source, positionMap } = preprocessSource(input);
      const match = g.match(source);
      if (match.failed()) return null;
      // A parse error stops the search for entries, not for pins.
      let error = null;
      try { parseWithWarnings(match, input, positionMap); } catch (e) { error = String(e && e.message); }
      const at = i => (positionMap ? (positionMap[i] ?? i) : i);
      const span = x => ({ ...x, start: at(x.start), end: at(x.end - 1) + 1 });
      return { pins: pinSites(match).pins().map(span), entries: _entryProbe.map(span), error };
    } finally {
      _legacyPins = savedPins;
      _entryProbe = savedProbe;
    }
  },
  // test/call-grammar.test.js (14.0): parse with calls allowed, and return
  // how each call groups, as "(name left right)". shapes: { name: 'bin' |
  // 'post' }.
  callSummary: (input, shapes, seedEnv) => {
    const saved = [_callShapes, _callProbe];
    _callShapes = shapes || null;
    _callProbe = [];
    try {
      parseInternal(input, true, seedEnv || null);
      return _callProbe;
    } finally {
      [_callShapes, _callProbe] = saved;
    }
  },
  Call,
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
      } else if (v instanceof Range) {
        // A range [a...b..c]: expand once so every point reports the same
        // realisation (random endpoints) and a huge range is built only once.
        // A merged point maps to the note that sounds it; a point that is not
        // given (only .. touches it) has no pip.
        const { pips, points } = v.chainPips();
        const all = [
          { pos: v.startPos, tag: 'start', extra: { rangeStart: true } },
          ...v.viaPos.map((pos, j) => ({ pos, tag: `via${j}`, extra: { rangeVia: j } })),
          { pos: v.endPos, tag: 'end', extra: { rangeEnd: true } },
        ];
        all.forEach((pt, i) => {
          if (typeof pt.pos !== 'number') return;
          const origPos = positionMap ? positionMap[pt.pos] : pt.pos;
          const pip = points[i] === null ? null : pips[points[i]];
          result.push({ pip, mot, motPath: `${pipPath}[${pt.tag}]`, position: origPos, depth, ...pt.extra });
        });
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
    } else if (expr instanceof FollowedBy || expr instanceof Elision) {
      walkExpr(expr.x, `${path}.x`, depth);
      walkExpr(expr.y, `${path}.y`, depth);
    } else if (expr instanceof KeyOp) {
      walkExpr(expr.x, `${path}.x`, depth);
    } else if (expr instanceof FillOp) {
      walkExpr(expr.expr, `${path}.expr`, depth);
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





