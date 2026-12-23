// Writers of Crux text (the decomposer, the refactoring tools, the score
// lenses, the migration tool) describe a rest as an item of a mot: "[4, r, 2]".
// Crux 16.0 puts a rest in a rhythm. This module turns the text of such a
// literal into a join of pitches and a rhythm: "([4, 2] . <x, r, x>)".
// It works on text alone and does not run anything.

// The items of a list, split at the commas outside brackets.
export function splitTop(text) {
  const out = [];
  let depth = 0, start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '[' || ch === '(' || ch === '{' || ch === '<') depth++;
    else if (ch === ']' || ch === ')' || ch === '}' || ch === '>') depth--;
    else if (ch === ',' && depth === 0) { out.push(text.slice(start, i).trim()); start = i + 1; }
  }
  const last = text.slice(start).trim();
  if (last !== '' || out.length) out.push(last);
  return out;
}

// "r", "r | 2", and with a repeat count "r: 3", "r | 2 : 3".
const REST_ITEM = /^r(?![A-Za-z0-9_])\s*(\|\s*([^:]+?))?\s*(:\s*(.+))?$/;
// "3", "/2", "3/2", "1.5": a time as a rhythm writes it, or null.
const timeText = t => (/^(\d+(\.\d+)?|\d*\s*\/\s*\d+)$/.test(t) ? t.replace(/\s+/g, '') : null);
const actText = (letter, time) => (time === '' || time === '1' ? letter : `${letter} | ${time}`);

// The place of the "|" outside brackets, or -1.
function topPipe(item) {
  let depth = 0;
  for (let i = 0; i < item.length; i++) {
    const ch = item[i];
    if (ch === '[' || ch === '(' || ch === '{') depth++;
    else if (ch === ']' || ch === ')' || ch === '}') depth--;
    else if (ch === '|' && depth === 0) return i;
  }
  return -1;
}

// A pitch item this module can move: a number, a fraction, or a bracketed
// ornament with no rest in it ("[1, 0]/").
const NUMBER = /^-?\d+(\.\d+)?(\/\d+)?$/;
function pitchItem(text) {
  if (NUMBER.test(text)) return true;
  if (/^\[[^()]*\]\/?$/.test(text) && !hasRest(text.replace(/\/$/, '').slice(1, -1), true)) return true;
  return false;
}

// True when the body of a literal has a rest item (deep: also inside a mot in it).
export function hasRest(body, deep = false) {
  for (const item of splitTop(body)) {
    if (REST_ITEM.test(item)) return true;
    if (deep && item.startsWith('[')) {
      const pipe = topPipe(item);
      const inner = (pipe < 0 ? item : item.slice(0, pipe)).trim().replace(/\/$/, '');
      if (inner.startsWith('[') && inner.endsWith(']') && hasRest(inner.slice(1, -1), true)) return true;
    }
  }
  return false;
}

// The join form: "([4, 2] . <x, r, x>)", or null when an item is not a plain
// pitch with a plain time.
function joinForm(items) {
  const pitches = [], acts = [];
  for (const item of items) {
    const rest = REST_ITEM.exec(item);
    if (rest) {
      const time = rest[2] === undefined ? '' : timeText(rest[2].trim());
      if (time === null || rest[4] !== undefined) return null;
      acts.push(actText('r', time));
      continue;
    }
    const pipe = topPipe(item);
    const pitch = (pipe < 0 ? item : item.slice(0, pipe)).trim();
    const time = pipe < 0 ? '' : timeText(item.slice(pipe + 1).trim());
    if (time === null || !pitchItem(pitch)) return null;
    pitches.push(pitch);
    acts.push(actText('x', time));
  }
  return pitches.length === 0 ? `<${acts.join(', ')}>` : `([${pitches.join(', ')}] . <${acts.join(', ')}>)`;
}

// A mot item that is a mot with a rest in it ("[0, r]/"): the inner mot moved,
// as an expression item. Any other item as it is.
function innerMoved(item) {
  if (!item.startsWith('[')) return item;
  const pipe = topPipe(item);
  const head = (pipe < 0 ? item : item.slice(0, pipe)).trim();
  const tail = pipe < 0 ? '' : ' ' + item.slice(pipe);
  const slash = head.endsWith('/');
  const inner = slash ? head.slice(0, -1) : head;
  if (!inner.endsWith(']') || !hasRest(inner.slice(1, -1), true)) return item;
  const moved = restLiteral(inner.slice(1, -1));
  if (moved === null) return item;
  const expr = moved.startsWith('(') ? moved : `(${moved})`;
  return `(${expr}${slash ? '/' : ''})${tail}`;
}

// The chain form: the runs of notes between the rests, and the rests, joined
// by commas: "([4], <r>, [2])". It holds any item a mot can hold.
function chainForm(items) {
  const parts = [];
  let notes = [], rests = [];
  const flush = () => {
    if (notes.length) parts.push(`[${notes.join(', ')}]`);
    if (rests.length) parts.push(`<${rests.join(', ')}>`);
    notes = []; rests = [];
  };
  for (const item of items) {
    const rest = REST_ITEM.exec(item);
    if (rest) {
      const time = rest[2] === undefined ? '' : timeText(rest[2].trim());
      if (time === null) return null;
      if (notes.length) flush();
      // A counted rest ("r: 23") is a rhythm of one rest, repeated.
      if (rest[4] !== undefined) { flush(); parts.push(`(<${actText('r', time)}> : ${rest[4].trim()})`); continue; }
      rests.push(actText('r', time));
    } else {
      if (rests.length) flush();
      notes.push(item);
    }
  }
  flush();
  return parts.length === 1 ? parts[0] : `(${parts.join(', ')})`;
}

// The body of a mot literal ("4 | 3, r, 2") as 16.0 text, or null when a rest
// has a time that a rhythm cannot write. With no rest the literal is returned
// as it was.
export function restLiteral(body) {
  let items = splitTop(body);
  if (!hasRest(body, true)) return `[${body}]`;
  items = items.map(innerMoved);
  if (!items.some(item => REST_ITEM.test(item))) return `[${items.join(', ')}]`;
  return joinForm(items) ?? chainForm(items);
}

// Every outermost mot literal of a text that has a rest item, rewritten. Lines
// that are comments stay. A literal that cannot move stays as written, and
// Crux 16.0 gives its error for it.
export function restsToRhythms(text) {
  return String(text).split('\n').map(line => {
    if (/^\s*\/\//.test(line) || !/(^|[^A-Za-z0-9_])r(?![A-Za-z0-9_])/.test(line)) return line;
    let out = '', i = 0;
    while (i < line.length) {
      if (line[i] !== '[') { out += line[i++]; continue; }
      let depth = 0, j = i;
      for (; j < line.length; j++) {
        if (line[j] === '[') depth++;
        else if (line[j] === ']' && --depth === 0) break;
      }
      if (j >= line.length) { out += line.slice(i); break; }
      const literal = line.slice(i, j + 1);
      const moved = restLiteral(literal.slice(1, -1));
      out += moved === null ? literal : moved;
      i = j + 1;
    }
    return out;
  }).join('\n');
}
