// Description length of Crux source text, in bits, under a fixed naive prefix code.
// It is computed from text alone, so programs from any search method (or hand
// written) are compared on one scale. Comments and directives are free.
//
//   integer n            1 bit if 0, else 1 sign bit + Elias-gamma(|n|)
//   fraction p/q         cost(p) + cost(q)
//   decimal              cost of its exact fraction
//   defined name         log2(names + 1)
//   operator symbol      4 bits  (* . @ ... .. .j : ~ > ^ p etc.; also the deprecated
//                                 || and ->, and a property read .count, .duration,
//                                 .indexes)
//   range '...', '..'    4 bits  (13.0; an operator symbol, as -> was)
//   fill ': |'           4 bits  (one operator: a fill costs what a repeat costs)
//   postfix '...', '..'  4 bits  (13.0: X ..., X ..; as postfix s of 12.1 was)
//   delay 'd', antic 'a' 4 bits  (12.2 postfix: X d n, X a n; n costs as a number)
//   inversion            ^ -1 and ^ [-1]: the -1 is free (0 bits)
//   fold                 no price of its own since 16.0. It was * [0, k | -1],
//                        which went with the negative timescale; A, A rev * [k]
//                        costs what its tokens cost
//   '|' and rest 'r'     1 bit   (a duration follows / a rest)
//   key numeral          5 bits  (in a key context path, X k [I | 4, V]: 3 for the
//                                 degree, 2 for the mode, as a key lane entry's key)
//   curly seed           4 bits for the sigil + 4 bits per character of the name
//                                ({0, 1}==beef, {0, 1}?beef). A bare == (frozen,
//                                14.0; $ before) is an operator symbol, 4 bits
//   hole _ $ %           4 bits  (14.0: an operator symbol, as the left and right
//                                 operand of a user operator and the frame;
//                                 %.duration is the hole and a property read)
//   call of an operator  its name, as a reference (14.0), and its operands as
//                        written; the definition is paid once where it stands.
//                        Outside a mot "-3" after a name is a number, the
//                        right operand of a call ([2] op -3); inside a mot
//                        [P -3] is P minus 3.
//   [ ] ( ) , = &        1 bit   (structure, roughly a stop code per item)
//   elision <> <?>       4 bits  (an operator symbol; the ? is part of it).
//                                 An explicit width costs as an integer:
//                                 <3> and <3?> are 4 bits and the cost of 3.
//                                 A name (<Tail>, 14.1) costs as a reference:
//                                 4 bits and the cost of the name
//   rhythm < >           1 bit each, as [ ] (15.8). An act x, o or r costs
//                        log2(3) bits: one of three. Its duration costs as
//                        any duration: '|' and the number. A named group
//                        costs as a reference. <x> after an operator or at
//                        the start is a rhythm; between two operands it is
//                        an elision with the name x
//   rhythm word xoox     log2(5) bits for each character (16.1): one of x, o, r,
//                        _ and /, and 1 bit for the end of the word
//   .pips .acts          4 bits  (a property read)
//   rev, unpack          4 bits  (the primitive postfix words; a score that
//                                 defines the name pays for it as a name)
//   ?=                   2 bits  (= and one bit for unlocked)
//   newline, '!'         0       (voices and statements are fixed overhead)

const gamma = k => 2 * Math.floor(Math.log2(k)) + 1;
export const integerBits = n => (n === 0 ? 1 : 1 + gamma(Math.abs(n)));

// `...` and `..` (13.0) are one operator symbol each: a range ([0...3],
// [@1...3 * 2]) or the postfix form (X ..., X ..). `...` is matched first.
const MULTI = ['.s', '...', '..', '.*', '.^', '.d', '.j', '.l', '.c', '.,', '.g', '.r', '.~', '->', '||', ':='];
// A seed after a curly: ==name or ?name (14.0; $name before), the name
// touching the sigil, or the bare pin ==.
const SEED = /^(==|[$?])([A-Za-z0-9_]*)/;
const SINGLE_OPS = new Set(['*', '^', '.', '~', '@', '>', ':', '/', '\\', '{', '}', '$', '+', '-']);
const STRUCTURE = new Set(['[', ']', '(', ')', ',', '=', '&']);
const LETTER_OPS = new Set(['a', 'd', 'j', 'l', 'c', 'g', 'r', 'p', 'f', 's', 't', 'z', 'k']);
// The primitive postfix words (15.7).
const PRIMITIVE_WORDS = new Set(['rev', 'unpack']);
const ACT_BITS = Math.log2(3);
// A rhythm word (16.1): xoox, x__x/xxx/x. The same shape as rhythmWord in
// src/grammar.js: two places or more, and a name (xor1, rest) is never split.
const WORD_CHAR_BITS = Math.log2(5);
const BEAT = '[xor_]+(?![A-Za-z0-9_])';
const RHYTHM_WORD = new RegExp(`^(?:[xor](?=[xor_])${BEAT}|[xor]/${BEAT})(?:/(?:${BEAT})?)*`);
// Between square brackets x/o divides two names.
const LETTER_DIVISION = /^[xor]\/[xor](?![A-Za-z0-9_])/;
// A Roman numeral key inside a key context path: k [I | 4, bVI, ii~].
const KEY_NUMERAL = /^[b#]?(?:vii|iii|ii|iv|vi|v|i|VII|III|II|IV|VI|V|I)[+~-]?(?![A-Za-z0-9_])/;

function stripComments(code) {
  return code.split('\n').map(line => {
    const i = line.indexOf('//');
    return i < 0 ? line : line.slice(0, i);
  }).join('\n');
}

export function tokenize(code) {
  const text = stripComments(code);
  const tokens = [];
  let i = 0;
  let keyPath = 0; // bracket depth inside `k [ ... ]`, where Roman numerals are keys
  let rhythm = 0; // depth inside a rhythm literal < ... >
  const open = []; // the open brackets and parentheses, innermost last
  // True where an operand can start: there <x> is a rhythm, not an elision.
  const operandPlace = () => {
    const prev = tokens[tokens.length - 1];
    if (!prev || prev.type === 'nl' || prev.type === 'bang') return true;
    if (prev.type === 'op') return !['/', '...', '..', '}', '%', '$', '<>'].includes(prev.text);
    if (prev.type === 'struct') return ['(', ',', '=', '?=', '[', '<'].includes(prev.text);
    if (prev.type === 'num') {
      // The value of an at-index entry: @2 <x>, @1...3 <r>.
      const t = k => tokens[tokens.length - k];
      if (t(2)?.type === 'at') return true;
      return t(2)?.type === 'op' && (t(2).text === '...' || t(2).text === '..') && t(3)?.type === 'num' && t(4)?.type === 'at';
    }
    return false;
  };
  while (i < text.length) {
    const c = text[i];
    if (keyPath > 0) {
      const numeral = KEY_NUMERAL.exec(text.slice(i));
      if (numeral) { tokens.push({ type: 'numeral', text: numeral[0] }); i += numeral[0].length; continue; }
      if (c === '[') keyPath++;
      else if (c === ']') keyPath--;
    } else if (c === '[' && tokens.length && tokens[tokens.length - 1].type === 'id' && tokens[tokens.length - 1].text === 'k') {
      keyPath = 1;
    }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    // ';' ends a statement, as a newline does.
    if (c === '\n' || c === ';') { tokens.push({ type: 'nl' }); i++; continue; }
    // An elision: <>, <n>, <?>, <n?>, and <Tail> (14.1). One operator, and
    // the width as a number or the name as a reference. Those come first,
    // so that a sign after the operator reads as after any operator.
    const named = /^<([A-Za-z_]\w*)>/.exec(text.slice(i));
    const elision = rhythm > 0 ? null : (/^<(\d*)\??>/.exec(text.slice(i)) || (named && !operandPlace() ? named : null));
    // A rhythm literal (15.8): < and > are structure, x, o and r are acts.
    if (c === '<' && !elision) { tokens.push({ type: 'struct', text: '<' }); rhythm++; i++; continue; }
    if (rhythm > 0 && c === '>') { tokens.push({ type: 'struct', text: '>' }); rhythm--; i++; continue; }
    const word = RHYTHM_WORD.exec(text.slice(i));
    if (word && !(rhythm === 0 && open[open.length - 1] === '[' && LETTER_DIVISION.test(text.slice(i)))) {
      tokens.push({ type: 'word', text: word[0] });
      i += word[0].length;
      continue;
    }
    if (rhythm > 0) {
      const act = /^[xor](?![A-Za-z0-9_])/.exec(text.slice(i));
      if (act) { tokens.push({ type: 'act', text: act[0] }); i++; continue; }
    }
    if (elision) {
      if (/^\d/.test(elision[1])) tokens.push({ type: 'num', text: elision[1] });
      else if (elision[1]) tokens.push({ type: 'id', text: elision[1] });
      tokens.push({ type: 'op', text: '<>' });
      i += elision[0].length;
      continue;
    }
    const num = /^-?\d+(?:\.\d+)?(?:\/\d+)?/.exec(text.slice(i));
    // A leading '-' is a sign only after an operator/separator, not after a value.
    const prev = tokens[tokens.length - 1];
    // After a name outside a mot it is a sign too (14.0): [2] op -3.
    const signAllowed = !prev || ['op', 'struct', 'nl', 'pipe', 'at'].includes(prev.type)
      || (prev.type === 'id' && open[open.length - 1] !== '[');
    if (num && (num[0][0] !== '-' || signAllowed)) {
      tokens.push({ type: 'num', text: num[0] });
      i += num[0].length;
      continue;
    }
    if (prev?.type === 'op' && prev.text === '}') {
      const seed = SEED.exec(text.slice(i));
      if (seed && (seed[2] || seed[1] === '==')) {
        tokens.push(seed[2] ? { type: 'seed', text: seed[0], name: seed[2] } : { type: 'op', text: '==' });
        i += seed[0].length;
        continue;
      }
    }
    if (text.startsWith('?=', i)) { tokens.push({ type: 'struct', text: '?=' }); i += 2; continue; }
    // Fill (12.0): ': |' with any spaces is one operator, not ':' and a '|'.
    const fill = /^:[ \t]*\|/.exec(text.slice(i));
    if (fill) { tokens.push({ type: 'op', text: ':|' }); i += fill[0].length; continue; }
    // A property read (12.0): A.count, _.duration, N.indexes (13.0). One operator symbol.
    const prop = /^\.(count|duration|length|indexes|pips|acts)(?![A-Za-z0-9_])/.exec(text.slice(i));
    if (prop) { tokens.push({ type: 'op', text: prop[0] }); i += prop[0].length; continue; }
    // `A .rx` is the cog and the word rx, not the operator .r and a name.
    const multi = MULTI.find(m => text.startsWith(m, i) && !(m === '.r' && RHYTHM_WORD.test(text.slice(i + 1))));
    if (multi) { tokens.push({ type: 'op', text: multi }); i += multi.length; continue; }
    const id = /^[A-Za-z_]\w*/.exec(text.slice(i));
    if (id) { tokens.push({ type: 'id', text: id[0] }); i += id[0].length; continue; }
    if (c === '|') { tokens.push({ type: 'pipe', text: c }); i++; continue; }
    if (c === '!') { tokens.push({ type: 'bang', text: c }); i++; continue; }
    if (c === '@') { tokens.push({ type: 'at', text: c }); i++; continue; }
    if (c === '%') { tokens.push({ type: 'op', text: c }); i++; continue; }
    if (STRUCTURE.has(c)) {
      if (c === '[' || c === '(') open.push(c);
      else if (c === ']' || c === ')') open.pop();
      tokens.push({ type: 'struct', text: c });
      i++;
      continue;
    }
    if (SINGLE_OPS.has(c)) { tokens.push({ type: 'op', text: c }); i++; continue; }
    throw new Error(`Cost tokenizer: unexpected character '${c}'.`);
  }
  return tokens;
}

function numberBits(text) {
  let value = text;
  let [p, q] = value.split('/');
  if (p.includes('.')) {
    // Exact fraction of a terminating decimal.
    const digits = p.split('.')[1].length;
    let num = Math.round(Number(p) * 10 ** digits), den = 10 ** digits;
    const g = (a, b) => (b ? g(b, a % b) : Math.abs(a));
    const d = g(num, den);
    return integerBits(num / d) + integerBits(den / d) + (q ? integerBits(Number(q)) : 0);
  }
  return integerBits(Number(p)) + (q === undefined ? 0 : integerBits(Number(q)));
}

// The inversion: a -1 that is the only argument of ^ (`^ -1` or `^ [-1]`).
// Its number is free, so `^ [-1]` costs 6 bits and `^ -1` 4.
function isInversion(tokens, k) {
  if (tokens[k].text !== '-1') return false;
  const prev = tokens[k - 1];
  if (prev?.type === 'op' && prev.text === '^') return true;
  return prev?.type === 'struct' && prev.text === '['
    && tokens[k - 2]?.type === 'op' && tokens[k - 2].text === '^'
    && tokens[k + 1]?.type === 'struct' && tokens[k + 1].text === ']';
}

/**
 * Bits for a whole program. Returns { bits, breakdown }.
 * options.external: names defined elsewhere (a shared library); options.extraNames:
 * size of that library's name space (names cost log2(local + library + 1) bits).
 */
export function programBits(code, options = {}) {
  const external = options.external ?? new Set();
  const tokens = tokenize(code);
  // Names defined by `name =`, `name ?=` or `name :=` at statement start.
  const defined = new Set();
  tokens.forEach((t, k) => {
    const next = tokens[k + 1];
    const atStart = k === 0 || tokens[k - 1].type === 'nl' || tokens[k - 1].type === 'bang';
    if (t.type === 'id' && atStart && next && ((next.type === 'struct' && (next.text === '=' || next.text === '?=')) || next.text === ':=')) defined.add(t.text);
  });
  const nameBits = Math.log2(Math.max(2, defined.size + (options.extraNames ?? 0) + 1));
  // `acts` (the acts of a rhythm, 15.8) is there only when the program has one.
  const breakdown = { numbers: 0, names: 0, operators: 0, structure: 0, durations: 0, rests: 0, keys: 0 };
  // No token is free since 16.0: the fold `* [0, k | -1]` had four, and it is gone.
  const free = new Set();
  tokens.forEach((t, k) => {
    if (free.has(k)) return;
    if (t.type === 'num') breakdown.numbers += isInversion(tokens, k) ? 0 : numberBits(t.text);
    else if (t.type === 'id') {
      if (defined.has(t.text) || external.has(t.text)) breakdown.names += nameBits;
      else if (t.text === 'r') breakdown.rests += 1;
      else if (t.text === '_') breakdown.operators += 4;
      else if (LETTER_OPS.has(t.text)) breakdown.operators += 4;
      else if (PRIMITIVE_WORDS.has(t.text)) breakdown.operators += 4;
      else throw new Error(`Cost tokenizer: undefined name '${t.text}'.`);
    } else if (t.type === 'act') breakdown.acts = (breakdown.acts || 0) + ACT_BITS;
    else if (t.type === 'word') {
      breakdown.acts = (breakdown.acts || 0) + WORD_CHAR_BITS * t.text.length;
      breakdown.structure += 1;
    } else if (t.type === 'numeral') breakdown.keys += 5;
    else if (t.type === 'op' || t.type === 'at') breakdown.operators += 4;
    else if (t.type === 'pipe') breakdown.durations += 1;
    else if (t.type === 'struct') breakdown.structure += t.text === '?=' ? 2 : 1;
    else if (t.type === 'seed') breakdown.operators += 4 + 4 * t.name.length;
  });
  const bits = Object.values(breakdown).reduce((a, b) => a + b, 0);
  return { bits, breakdown, names: defined.size };
}
