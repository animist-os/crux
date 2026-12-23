// Crux trace: where each output pip came from.
//
//   golden.crux_trace(source) -> the crux_interp result, plus for each pip an
//   `origin`: the outermost frame of a linked list of frames (frame.next is the
//   next inner frame, the last one is the literal). golden.crux_trace_frames(pip)
//   returns the frames as an array, innermost first.
//
// Frames:
//   { kind: 'lit', pos, step, ts, tag }              the literal pip (pos is null and
//                                                     external is true for a pip
//                                                     from the host's seedEnv)
//   { kind: 'ref', name, use, index, pos }           passed through definition `name`;
//                                                     a call of a user operator (14.0)
//                                                     is such a use, with `call: true`
//                                                     and the place of the call
//   { kind: 'op', op, app, copy, index, arg, exact } passed through an operator
//                                                     (a fill frame can also carry `cut`)
//
// An elision (A <> B, in development) is an exact operator whose op is the
// token as written. Each of its frames has `elision`, the decision of that
// evaluation (shared by the frames of one app): { token, width, optional,
// joined, shared, leftCount, rightCount, mismatch, pos, end }. A pip that both
// sides share has `shared: true`, its left path as `next` (copy 0, index in
// A) and its right path in `branches`: [{ copy: 1, index, next }], index in
// B. A third join that shares the note again adds a frame of its own, so the
// branches of the earlier join stay below it. golden.crux_trace_frames follows
// `next` only, as before; golden.crux_trace_paths follows the branches too.
// The result of crux_trace lists every decision in `elisions`, in the order
// of evaluation, also one whose join made no pips ([] <?> []). A named
// elision (<Tail>, 14.1) has `witness`: { name, pos, count, use }, the
// evidence for the join. Its pips are not in the output, so it adds no path.
//
// `use` is unique to one evaluation of one reference. `app` is unique to one
// evaluation of one operator. `index` is the pip's position in the operand (op)
// or in the definition's value (ref). `pos` values are offsets in the source
// as given. Op frames can also carry `reverse` (fan copy played backwards),
// `kept` (non-exact operator passed this pip through unchanged) and `out`
// (non-exact operator: the pip's step and timeScale after the operator).
//
// `next` follows the left operand. The frame of `*`, `^` and `.` also has
// `right`: { origin, index, arg }, the origin of the right-hand pip that applied
// and its index in the right mot. `arg` is the value of that pip, `right` is
// where it came from, so in `zz * toon` each note reaches `zz` by `next` and
// `toon` by `right.origin`. `right.arg` is the value of the left-hand pip, the
// same frame seen from the right (16.1.3; not in the join of a rhythm and
// pitches). No function here follows `right`; the metrics do (metrics.js). There is none when the
// right-hand pip has no origin, or when a `.` splits the left pip.
// The operators inside an `@` entry add no frames; the pips of an entry are new
// pips to the `@` frame. A new pip of `@` that took the place of one operand pip also has `from`:
// { origin, index, part, parts }, the operand pip's origin and index, and the
// new pip's place in the run of pips that replaced it (see markReplaced).
//
// The trace works by wrapping the evaluator's methods for the length of one
// call. crux_interp is not changed and does no extra work. Pips that the
// evaluator shares between uses are never changed: a frame is added to a copy.
import '../index.js';

const EXACT = { FollowedBy: ',', Elision: '<>', Mul: '*', Expand: '^', RepeatByCount: ':', FillOp: ':', Dot: '.', MotTimeScaleOp: '||', PickOp: 'p' };
const GENERIC = {
  DotJam: '.j', DotExpand: '.^', RotateOp: '~', DotRotate: '.~', Steps: 's', DotSteps: '.s',
  Lens: 'l', DotLens: '.l', DotZip: '.,', ZipInfix: 'z',
  FoldOp: 'f', DisplaceOp: '>>', Subdivide: '/', TieOp: 't',
  AtIndexOp: '@', DropTransform: '\\', DotsPost: '...', BoundaryShift: 'd',
};

let T = null; // trace state while a trace runs

function isMotLike(v) {
  return v != null && typeof v === 'object' && Array.isArray(v.values);
}

// A copy with the hidden marks of rhythm mots (index.js: clonePip).
function clonePip(p, origin) {
  const q = golden._cruxInternals.clonePip(p);
  q.origin = origin;
  return q;
}

// A rest that placement added (12.0), as an operator passed it on: a copy
// with no origin that is still marked.
function padRestOf(p) {
  if (p.padRest && !p.origin) return p;
  const q = golden._cruxInternals.clonePip(p);
  delete q.origin;
  q.padRest = true;
  return q;
}

function withValues(mot, values) {
  const m = Object.assign(Object.create(Object.getPrototypeOf(mot)), mot);
  m.values = values;
  return m;
}

function mapPos(pos) {
  if (typeof pos !== 'number') return null;
  return T.positionMap && T.positionMap[pos] != null ? T.positionMap[pos] : pos;
}

// node: the AST node that made the pip, when known. A pip written in a
// binding of the host's seedEnv has no place in the traced source.
function litFrame(p, node = null) {
  if (T.external && (T.external.has(p) || (node && T.external.has(node)))) {
    return { kind: 'lit', pos: null, external: true, step: p.step, ts: p.timeScale, tag: p.tag ?? null, next: null };
  }
  return { kind: 'lit', pos: mapPos(p.sourcePos), step: p.step, ts: p.timeScale, tag: p.tag ?? null, next: null };
}

// Every object reachable from the bindings of a seedEnv: their ASTs and the
// pips of their values (14.0).
function externalObjects(seedEnv) {
  const seen = new WeakSet();
  const walk = node => {
    if (!node || typeof node !== 'object' || seen.has(node)) return;
    seen.add(node);
    if (node instanceof Map || node instanceof Set) return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    for (const k of Object.keys(node)) walk(node[k]);
  };
  for (const [name, value] of seedEnv) if (typeof name === 'string') walk(value);
  return seen;
}

function originOf(p) {
  return p && p.origin ? p.origin : null;
}

// The right side of `*`, `^` and `.`: where the pip that moved this copy came
// from, and its index there. x is the left-hand pip: `right.arg` is its value,
// as `arg` is the value of y. Nothing for a pip with no origin.
function rightOf(y, index, x) {
  const origin = originOf(y);
  if (!origin) return null;
  return { right: { origin, index, ...(x ? { arg: { step: x.step, ts: Math.abs(x.timeScale) } } : null) } };
}

function motChildren(cap) {
  return cap.filter(isMotLike);
}

// Exact operators: output pip k comes from operand pip srcs[k].
function exactMap(name, node, out, cap) {
  const kids = motChildren(cap);
  const n = out.values.length;
  const app = ++T.app;
  const op = name === 'Elision' ? node.token : EXACT[name];
  const res = new Array(n);
  const put = (k, src, extra) => {
    // A rest that placement added (12.0) has no origin, and keeps none.
    if (src.padRest) { res[k] = padRestOf(out.values[k]); return; }
    res[k] = clonePip(out.values[k], { kind: 'op', op, app, exact: true, ...extra, next: originOf(src) });
  };
  // A join of a rhythm and pitches (rhythm mots): the evaluator says where
  // each note came from.
  if ((name === 'Dot' || name === 'Mul') && out.values.some(p => p._from)) return rhythmMap(op, app, out, kids);
  if (name === 'FollowedBy') {
    const [a, b] = kids;
    if (!a || !b || a.values.length + b.values.length !== n) return null;
    a.values.forEach((p, i) => put(i, p, { copy: 0, index: i, arg: null }));
    b.values.forEach((p, i) => put(a.values.length + i, p, { copy: 1, index: i, arg: null }));
    return res;
  }
  if (name === 'Elision') return elisionMap(out, kids, put, res);
  if (name === 'Mul' || name === 'Expand') {
    const [x0, y, ...more] = kids;
    if (!x0 || !y) return null;
    let k = 0, extra = 0;
    for (let c = 0; c < y.values.length; c++) {
      const yi = y.values[c];
      const reverse = yi.timeScale < 0;
      const absTs = Math.abs(yi.timeScale);
      let base = x0;
      if (name === 'Mul' && yi.step === 0 && absTs === 1 && !yi.tag) base = more[extra++];
      if (!base) return null;
      const m = base.values.length;
      for (let j = 0; j < m; j++) {
        if (k >= n) return null;
        const index = reverse ? m - 1 - j : j;
        put(k++, base.values[index], { copy: c, index, arg: { step: yi.step, ts: absTs }, reverse, ...rightOf(yi, c, base.values[index]) });
      }
    }
    return k === n ? res : null;
  }
  if (name === 'PickOp') {
    // Output pip k is the pip of x at the index that I[k] names. A rest made
    // from I has no operand pip: a frame with exact: false, like other new pips.
    const [x, y] = kids;
    if (!x || !y) return null;
    const pickIndex = golden._cruxInternals.pickIndex;
    let k = 0;
    for (const r of y.values) {
      const index = pickIndex(r, x.values.length);
      if (index === -1) continue;
      if (k >= n) return null;
      if (index === null) {
        const p = out.values[k];
        res[k++] = clonePip(p, {
          kind: 'op', op, app, exact: false, kept: false, copy: 0, index: -1, arg: null,
          out: { step: p.step, ts: p.timeScale }, next: null,
        });
      } else {
        put(k++, x.values[index], { copy: 0, index, arg: { step: 0, ts: Math.abs(r.timeScale) } });
      }
    }
    return k === n ? res : null;
  }
  if (name === 'RepeatByCount') {
    const [x] = kids;
    const m = x ? x.values.length : 0;
    if (!m || n % m !== 0) return null;
    for (let k = 0; k < n; k++) put(k, x.values[k % m], { copy: Math.floor(k / m), index: k % m, arg: null });
    return res;
  }
  if (name === 'FillOp') {
    // A fill (12.0) is a repeat whose last pass can be cut. Its passes are the
    // last evaluations of X. The pip that the cut shortened has `cut` on its
    // frame, and arg.ts is its new time over its old time.
    const passes = out.fillPasses ?? 0;
    if (passes > kids.length) return null;
    const runs = kids.slice(kids.length - passes);
    let k = 0;
    for (let c = 0; c < runs.length; c++) {
      for (let j = 0; j < runs[c].values.length && k < n; j++) {
        const src = runs[c].values[j];
        const ts = src.timeScale ? out.values[k].timeScale / src.timeScale : 1;
        put(k++, src, { copy: c, index: j, arg: { step: 0, ts }, ...(ts !== 1 ? { cut: true } : {}) });
      }
    }
    return k === n ? res : null;
  }
  if (name === 'Dot' && kids[0] && kids[0].values.length !== n) return dotSplitMap(node, out, kids, app);
  if (name === 'Dot' || name === 'MotTimeScaleOp') {
    const [x] = kids;
    if (!x || x.values.length !== n) return null;
    const right = name === 'Dot' ? cogRight(node, x, out, kids.slice(1)) : null;
    for (let k = 0; k < n; k++) {
      const a = x.values[k], b = out.values[k];
      const ts = a.timeScale ? b.timeScale / a.timeScale : 1;
      const arg = name === 'Dot' ? { step: b.step - a.step, ts } : { step: 0, ts };
      put(k, a, { copy: 0, index: k, arg, ...(right ? rightOf(right[k % right.length], k % right.length, a) : null) });
    }
    return res;
  }
  return null;
}

// The join of a rhythm and pitches: P . R, R . P and the fan R * P. Each
// output pip has _from: { pitch, act, take } (index.js: attackFromSlot).
// `next` leads to the pitch, and `right` to the act. `act` is the letter.
// A pitch that one x took alone gives an exact frame. A pitch that an x and
// its o acts play several times gives each of them the frame of a split, as
// X . [[0, 0]] does: not exact, `out`, and `from` with the part and the number
// of parts. A rest of the rhythm is a new pip, and `next` leads to its act.
function rhythmMap(op, app, out, kids) {
  const find = pip => {
    for (const m of kids) {
      const i = m.values.indexOf(pip);
      if (i >= 0) return i;
    }
    return -1;
  };
  const parts = new Map();
  for (const p of out.values) {
    const take = p._from && p._from.take;
    if (take) parts.set(take, (parts.get(take) || 0) + 1);
  }
  const seen = new Map();
  return out.values.map(p => {
    const f = p._from || {};
    const act = f.act ? { act: f.act.tag, ...rightOf(f.act, find(f.act)) } : null;
    if (!f.pitch) {
      return clonePip(p, {
        kind: 'op', op, app, exact: false, bon: true, kept: false, copy: 0, index: -1, arg: null,
        out: { step: p.step, ts: p.timeScale }, ...act, next: originOf(f.act),
      });
    }
    const index = find(f.pitch);
    const next = originOf(f.pitch);
    const n = parts.get(f.take) || 1;
    if (n === 1) {
      const ts = f.pitch.timeScale ? p.timeScale / Math.abs(f.pitch.timeScale) : 1;
      return clonePip(p, { kind: 'op', op, app, exact: true, bon: true, copy: 0, index, arg: { step: p.step - f.pitch.step, ts }, ...act, next });
    }
    const part = seen.get(f.take) || 0;
    seen.set(f.take, part + 1);
    return clonePip(p, {
      kind: 'op', op, app, exact: false, bon: true, kept: false, copy: 0, index, arg: null,
      out: { step: p.step, ts: p.timeScale }, ...act, next,
      from: { origin: next, index, part, parts: n },
    });
  });
}

// The right-hand pips of a Dot that splits no pips: output pip k takes pip k
// mod their number. Dot evaluates an operator expression whole (one mot), and
// a mot literal entry by entry (one mot each, of which it takes the first
// pip). It also reads a name for a literal in that way, past the reference, so
// the use of the name is added here. Null when the pips do not give the steps
// of the output.
function cogRight(node, x, out, ys) {
  const I = golden._cruxInternals;
  const firsts = ys.map(m => m.values[0]);
  const fits = pips => pips.length > 0 && pips.every(Boolean) && out.values.every((b, k) =>
    b.tag != null || Math.abs(x.values[k].step + pips[k % pips.length].step - b.step) < 1e-9);
  const pips = [ys.length === 1 ? ys[0].values : firsts, firsts].find(fits);
  if (!pips) return null;
  const y = node && node.y;
  const top = originOf(pips[0]);
  if (!(y instanceof I.Ref) || (top && top.kind === 'ref' && top.name === y.name)) return pips;
  const external = Boolean(T.external && T.external.has(y));
  const use = ++T.use;
  return pips.map((p, index) => clonePip(p, {
    kind: 'ref', name: y.name, use, index, pos: external ? null : mapPos(y.pos), ...(external ? { external } : null),
    next: originOf(p) || litFrame(p),
  }));
}

// Dot whose right side splits pips: `X . [[0,1]/, [0,0]]`. A nested mot on
// the right (a subdivision group) turns one left pip into one pip per pip of
// the group. The kids after X are the right side as Dot evaluated it: one mot
// for a bare nested mot, or one mot per entry of a mot literal. Output pips of
// a group of one keep the exact frame. The pips of a larger group get the
// frame that `@` gives the parts of a split: not exact, `out`, `next` the left
// pip's origin and `from` (the left pip, its index, the part and the number of
// parts), so the fold model reads them as split notes and the lineage reaches
// the definitions the left pip came from. Returns null when the group sizes do
// not add up to the output.
function dotSplitMap(node, out, kids, app) {
  const I = golden._cruxInternals;
  const isGroup = a => a instanceof I.NestedMot || a instanceof I.NestedMotExpr;
  const [x, ...ys] = kids;
  const y = node && node.y;
  let per = null;
  if (isGroup(y) && ys.length === 1) per = [ys[0].values.length || 1];
  else if (y instanceof I.Mot && Array.isArray(y.values) && ys.length === y.values.length) {
    per = y.values.map((e, k) => (isGroup(e) ? ys[k].values.length || 1 : 1));
  }
  if (!per || !per.length) return null;
  const n = out.values.length;
  const sizes = x.values.map((_, i) => per[i % per.length]);
  if (sizes.reduce((a, b) => a + b, 0) !== n) return null;
  const res = new Array(n);
  let k = 0;
  x.values.forEach((a, i) => {
    for (let j = 0; j < sizes[i]; j++, k++) {
      const b = out.values[k];
      if (sizes[i] === 1) {
        const arg = { step: b.step - a.step, ts: a.timeScale ? b.timeScale / a.timeScale : 1 };
        res[k] = clonePip(b, { kind: 'op', op: '.', app, exact: true, copy: 0, index: i, arg, next: originOf(a) });
        continue;
      }
      const next = originOf(a);
      res[k] = clonePip(b, {
        kind: 'op', op: '.', app, exact: false, kept: false, copy: 0, index: i, arg: null,
        out: { step: b.step, ts: b.timeScale }, next,
        from: { origin: next, index: i, part: j, parts: sizes[i] },
      });
    }
  });
  return res;
}

// An elision: the pips of A, then the pips of B after the shared ones. A
// shared pip keeps the left pip's path as `next` and adds the right pip's path
// as a branch. On a miss of <?> it is a comma. Returns null when the counts do
// not add up.
function elisionMap(out, kids, put, res) {
  const d = out.elision;
  const [a, b] = kids;
  if (!d || !a || !b) return null;
  const n = d.shared;
  const left = a.values.length;
  if (left + b.values.length - n !== out.values.length) return null;
  const elision = elisionDecision(d);
  const put1 = (k, src, extra) => put(k, src, { arg: null, elision, ...extra });
  a.values.forEach((p, i) => put1(i, p, { copy: 0, index: i }));
  for (let j = 0; j < n; j++) {
    const f = res[left - n + j].origin;
    if (!f) continue;
    f.shared = true;
    f.branches = [{ copy: 1, index: j, next: originOf(b.values[j]) }];
  }
  for (let j = n; j < b.values.length; j++) put1(left + j - n, b.values[j], { copy: 1, index: j });
  return res;
}

// The decision of one evaluation, with positions in the source as written.
// One object per evaluation: its frames share it, and the trace lists it in
// `elisions` (also when the join made no pips).
const decisions = new WeakMap();
function elisionDecision(d) {
  let e = decisions.get(d);
  if (!e) {
    e = {
      token: d.token, width: d.width, optional: d.optional, joined: d.joined, shared: d.shared,
      leftCount: d.leftCount, rightCount: d.rightCount, mismatch: d.mismatch,
      pos: mapPos(d.pos), end: typeof d.end === 'number' ? mapPos(d.end - 1) + 1 : null,
      witness: d.witness ? witnessOf(d.witness) : null,
    };
    decisions.set(d, e);
    if (T) T.elisions.push(e);
  }
  return e;
}

// <Tail> (14.1): the name is evidence for the join, not a sounding use. Its
// name, its place, its count, and the use its reference made in the trace
// (the pips of that use are not in the output).
function witnessOf(w) {
  const f = w.values && w.values[0] && w.values[0].origin;
  return { name: w.name, pos: mapPos(w.pos), count: w.count, use: f && f.kind === 'ref' && f.name === w.name ? f.use : null };
}

function sameValue(a, b) {
  return a.step === b.step && a.timeScale === b.timeScale && (a.tag ?? null) === (b.tag ?? null);
}

// Every other operator: one frame per pip, exact: false.
function genericMap(op, out, cap) {
  const kids = motChildren(cap);
  const x = kids[0];
  const app = ++T.app;
  const xs = x ? x.values : [];
  const byObj = new Map(xs.map((p, i) => [p, i]));
  const res = out.values.map((p, k) => {
    let index = byObj.has(p) ? byObj.get(p) : -1;
    if (index < 0 && p.origin) index = xs.findIndex(q => q.origin === p.origin && sameValue(p, q));
    if (index >= 0) {
      if (xs[index].padRest) return padRestOf(p); // a rest that placement added (12.0)
      return clonePip(p, { kind: 'op', op, app, exact: false, kept: true, copy: 0, index, arg: null, next: originOf(xs[index]) });
    }
    // A rest that placement added, copied (f, s) or changed in time (/): still no origin.
    if (!originOf(p) && p.tag === 'r' && (p.padRest || (xs.length === out.values.length && xs[k].padRest))) return padRestOf(p);
    // Changed pip: keep the operand pip it came from, when that can be known.
    let next = originOf(p);
    let from = -1;
    if (!next && xs.length === out.values.length) { from = k; next = originOf(xs[k]); }
    if (next && from < 0) from = xs.findIndex(q => q.origin === next);
    return clonePip(p, {
      kind: 'op', op, app, exact: false, kept: false, copy: 0, index: from, arg: null,
      out: { step: p.step, ts: p.timeScale }, next,
    });
  });
  if (op === '@') markReplaced(res, xs);
  return res;
}

// `@` only: a run of new pips (no operand index) between two pips whose
// operand index is known (or an end of the mot) replaced the operand pips in
// the same gap. When that gap holds exactly one operand pip, each pip of the
// run gets `from` on its frame: the origin and index of the operand pip, its
// own place in the run and the run's length. `index` and `next` stay as they
// are.
function markReplaced(res, xs) {
  const idx = res.map(p => p.origin.index);
  for (let k = 0; k < res.length;) {
    if (idx[k] >= 0) { k++; continue; }
    let e = k;
    while (e < res.length && idx[e] < 0) e++;
    const lo = k > 0 ? idx[k - 1] : -1;
    const hi = e < res.length ? idx[e] : xs.length;
    if (hi - lo === 2) {
      const index = lo + 1;
      for (let j = k; j < e; j++) {
        res[j].origin.from = { origin: originOf(xs[index]), index, part: j - k, parts: e - k };
      }
    }
    k = e;
  }
}

function post(name, node, out, cap) {
  if (!isMotLike(out)) return out;
  const vals = out.values;
  if (name === 'Mot' || name === 'RhythmLit') {
    if (!vals.some(p => !p.origin && !p.padRest)) return out;
    return withValues(out, vals.map(p => (p.origin || p.padRest ? p : clonePip(p, litFrame(p, node)))));
  }
  if (name === 'HalfRead') {
    // T.pips and T.acts read a half of T. They add no frame. The half, and not
    // T, is the operand of the operator around it: the acts have step 0.
    const kids = motChildren(cap);
    const src = kids.length ? kids[kids.length - 1].values : [];
    return withValues(out, vals.map((p, k) => {
      if (p.origin || p.padRest) return p;
      return clonePip(p, (src.length === vals.length && originOf(src[k])) || litFrame(p));
    }));
  }
  if (name === 'Ref' && node.name === '$') name = 'Hole';
  if (name === 'Ref' || name === 'Call') {
    // A reference, or a call of a user operator (14.0): a use of a definition.
    const use = ++T.use;
    const external = T.external && T.external.has(node);
    const pos = external ? null : mapPos(node.pos);
    const frame = { kind: 'ref', name: node.name, use, index: 0, pos };
    if (name === 'Call') frame.call = true;
    if (external) frame.external = true;
    return withValues(out, vals.map((p, index) =>
      clonePip(p, { ...frame, index, next: originOf(p) || litFrame(p) })));
  }
  if (name === 'GlobalPlaceholder' || name === 'Hole') {
    // _ in a _ op, or a read of an operand in the body of a user operator
    // (_ or $, 14.0): each read is a use of its own.
    const app = ++T.app;
    const use = ++T.use;
    const op = name === 'Hole' ? '$' : '_';
    return withValues(out, vals.map((p, index) =>
      clonePip(p, { kind: 'op', op, app, use, exact: true, copy: 0, index, arg: null, next: originOf(p) })));
  }
  if (name === 'FramePlaceholder') {
    // % in a frame op (12.0): the placed voice, as _ is the voice in a _ op.
    // The rests of the offset and of placement have no origin and get none.
    const app = ++T.app;
    return withValues(out, vals.map((p, index) => (p.origin
      ? clonePip(p, { kind: 'op', op: '%', app, exact: true, copy: 0, index, arg: null, next: p.origin })
      : p)));
  }
  if (name === 'KeyOp') return out; // a key context keeps its pips (and their origins); its key mot is not traced
  if (name === 'NestedMot' || name === 'NestedMotExpr') {
    // Structural: the same pips, copied. Carry the origin across.
    const kids = motChildren(cap);
    const all = kids.flatMap(m => m.values);
    const last = kids.length ? kids[kids.length - 1].values : [];
    const src = all.length === vals.length ? all : (last.length === vals.length ? last : null);
    if (src) return withValues(out, vals.map((p, k) => clonePip(p, originOf(src[k]) || litFrame(p))));
    return withValues(out, genericMap('[]', out, cap));
  }
  if (name === 'Elision') {
    // The decision stays on the result, hidden, as Elision.eval left it.
    if (out.elision) elisionDecision(out.elision);
    const mapped = exactMap(name, node, out, cap) || genericMap(node.token, out, cap);
    const m = withValues(out, mapped);
    if (out.elision) Object.defineProperty(m, 'elision', { value: out.elision });
    return m;
  }
  if (name in EXACT) {
    const mapped = exactMap(name, node, out, cap);
    if (mapped) return withValues(out, mapped);
    return withValues(out, genericMap(EXACT[name], out, cap));
  }
  return withValues(out, genericMap(GENERIC[name] || name, out, cap));
}

function install() {
  const I = golden._cruxInternals;
  const saved = [];
  const wrapEval = (name) => {
    const C = I[name];
    if (!C || !Object.prototype.hasOwnProperty.call(C.prototype, 'eval')) return;
    const orig = C.prototype.eval;
    saved.push([C.prototype, 'eval', orig]);
    C.prototype.eval = function (env) {
      // Inside an at-index entry the operators add no frames: the `@` adds one
      // frame per pip for the whole entry, as before 4.0 (AtIndexOp in index.js).
      if (I.atEntryDepth() > 0) return orig.call(this, env);
      const parent = T.cap;
      const cap = [];
      T.cap = cap;
      let out;
      try { out = orig.call(this, env); } finally { T.cap = parent; }
      // A subclass without its own eval reports its own name.
      const own = this.constructor && I[this.constructor.name] === this.constructor ? this.constructor.name : name;
      out = post(own, this, out, cap);
      if (parent) parent.push(out);
      return out;
    };
  };
  for (const name of ['Mot', 'RhythmLit', 'HalfRead', 'NestedMot', 'NestedMotExpr', 'Ref', 'Call', 'GlobalPlaceholder', 'FramePlaceholder', 'KeyOp',
    ...Object.keys(EXACT), ...Object.keys(GENERIC)]) wrapEval(name);
  // Pips made by mul/expand/withDiad keep the left pip's origin, and a rest
  // that placement added stays marked (12.0), so a copy of it by any frame
  // operator keeps no origin.
  for (const m of ['mul', 'expand', 'withDiad']) {
    const orig = I.Pip.prototype[m];
    saved.push([I.Pip.prototype, m, orig]);
    I.Pip.prototype[m] = function (...args) {
      const out = orig.apply(this, args);
      if (this.origin && out && !out.origin) out.origin = this.origin;
      if (this.padRest && out && out !== this && out.tag === 'r' && !out.origin) out.padRest = true;
      return out;
    };
  }
  const rnd = Math.random;
  saved.push([Math, 'random', rnd]);
  Math.random = function () { T.unseededRandom = true; return rnd(); };
  return () => { for (const [obj, key, fn] of saved.reverse()) obj[key] = fn; };
}

// options (12.0): { frameDuration }, passed on to crux_interp, and (14.0)
// seedEnv, the host's bindings, passed on as crux_interp's seedEnv.
golden.crux_trace = function (source, options) {
  if (T) throw new Error('crux_trace is not re-entrant');
  let seedEnv = options && options.seedEnv ? options.seedEnv : undefined;
  // Read once: crux_interp gets the entries, and the trace knows their pips.
  if (seedEnv && !(seedEnv instanceof Map)) seedEnv = new Map(seedEnv);
  T = { use: 0, app: 0, cap: null, unseededRandom: false, elisions: [],
    positionMap: golden._cruxInternals.preprocessSource(source).positionMap,
    external: seedEnv ? externalObjects(seedEnv) : null };
  const uninstall = install();
  try {
    const result = golden.crux_interp(source, seedEnv, options);
    return { ...result, trace: true, unseededRandom: T.unseededRandom, source, elisions: T.elisions };
  } finally {
    uninstall();
    T = null;
  }
};

// Frames of one traced pip, innermost (the literal) first.
golden.crux_trace_frames = function (pip) {
  const out = [];
  for (let f = pip && pip.origin; f; f = f.next) out.push(f);
  return out.reverse();
};

// Every path of one traced pip, each innermost (the literal) first, as
// crux_trace_frames gives one. A pip shared by an elision has one path per
// phrase it belongs to: the first path is that of crux_trace_frames (the left
// side at each join), and each branch adds the paths below it. Two uses of one
// definition are two paths, even when their frames below the use are the same
// objects. A frame met again on the same path ends that path (no cycle);
// options.limit (default 10000) caps the number of paths, and a result cut
// there has `truncated: true`.
golden.crux_trace_paths = function (pip, options = {}) {
  const limit = options.limit ?? 10000;
  const paths = [];
  const walk = (frame, above, onPath) => {
    if (paths.length >= limit) { paths.truncated = true; return; }
    const chain = above.slice();
    const seen = new Set(onPath);
    const forks = [];
    for (let f = frame; f && !seen.has(f); f = f.next) {
      seen.add(f);
      chain.push(f);
      if (Array.isArray(f.branches)) for (const b of f.branches) forks.push([b, chain.slice(), new Set(seen)]);
    }
    paths.push(chain.slice().reverse());
    for (const [b, upper, s] of forks) {
      // The branch takes the place of the frame's next: the right side's
      // path, under the frames above and at the join.
      const { branches: _b, ...at } = upper[upper.length - 1];
      walk(b.next, [...upper.slice(0, -1), { ...at, copy: b.copy, index: b.index, branch: true, next: b.next }], s);
    }
  };
  if (pip && pip.origin) walk(pip.origin, [], new Set());
  return paths;
};

export const cruxTrace = golden.crux_trace;
export const traceFrames = golden.crux_trace_frames;
export const tracePaths = golden.crux_trace_paths;
