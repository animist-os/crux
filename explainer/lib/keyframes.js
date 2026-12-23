// Storyboard -> timeline.
//
// A storyboard names a Crux program, the expression shown as notation, a root
// mot and the copies (slots) built from it, and a list of beats. buildTimeline
// evaluates each beat's expression with the Crux trace and returns one snapshot
// per beat (where every pip is), the motion that leads into it, the notes of
// the score and the audio events. It has no DOM or Verovio code: player.js
// draws the result.
//
// Pip identity. A pip's key says where it came from, so a motion knows which
// pip went where:
//   "2"      the root pip at index 2
//   "L-3"    a pip from a literal step -3 that is not in the root mot
//   "…~1"    from the second use of a name, when a slot uses it more than once
//            (b1 and b1 * -2 in `b1 z (b1 * -2)`). Uses are ranked by the
//            trace's `use` numbers, which follow the order of evaluation, so
//            dropping one pip does not rename the others.
//   "….1"    the second pip with the same origin and use in one slot
//   "…/1"    the second part of a pip that an `@` entry split (`/`)
// The key of a split part is the key of the pip it replaced plus "/part", read
// from the trace's `from` record.
import { cruxTrace, traceFrames } from '../../src/fold/trace.js';
import { applyKeyLane, directive, homeScale, roundStep } from '../../tools/key-lane.js';

/** Base key and split path of a pip, from its trace frames. */
function originOf(frames, root) {
  const first = frames[0];
  if (first && first.kind === 'op' && first.from) {
    const inner = originOf(traceFrames({ origin: first.from.origin }), root);
    return { base: inner.base, path: [...inner.path, first.from.part] };
  }
  const ref = frames.find(f => f.kind === 'ref' && f.name === root);
  if (ref) return { base: String(ref.index), name: root, use: ref.use, path: [] };
  const lit = frames.find(f => f.kind === 'lit');
  const inner = frames.find(f => f.kind === 'ref');
  return { base: lit ? (lit.tag === 'r' ? 'R' : `L${lit.step}`) : 'x', name: inner?.name, use: inner?.use, path: [] };
}

/** Keys for a run of pips (one slot), in order. */
function keyPips(framesList, root) {
  const origins = framesList.map(frames => originOf(frames, root));
  // Rank the uses of each referenced name in evaluation order.
  const uses = new Map();
  for (const o of origins) {
    if (o.use === undefined) continue;
    if (!uses.has(o.name)) uses.set(o.name, new Set());
    uses.get(o.name).add(o.use);
  }
  const rank = o => {
    const set = uses.get(o.name);
    return set && o.use !== undefined ? [...set].sort((a, z) => (a < z ? -1 : a > z ? 1 : 0)).indexOf(o.use) : 0;
  };
  const seen = new Map();
  return origins.map(o => {
    const r = rank(o);
    const id = `${o.base}${r ? `~${r}` : ''}`;
    // A new occurrence starts with an unsplit pip or with the first part of a split.
    if (o.path.every(p => p === 0)) seen.set(id, (seen.get(id) ?? -1) + 1);
    const n = seen.get(id) ?? 0;
    return `${id}${n ? `.${n}` : ''}${o.path.map(p => `/${p}`).join('')}`;
  });
}

/** Evaluate one expression in the program. Pips with their key, onset, width, ops. */
export function evalExpr(program, expr, root) {
  const res = cruxTrace(`${program}\n${expr}`);
  if (!res.sections?.length) throw new Error(`No output for "${expr}".`);
  if (res.sections.length > 1) throw new Error(`"${expr}" gives more than one voice.`);
  const values = res.sections[0].values;
  const frames = values.map(p => traceFrames(p));
  const keys = keyPips(frames, root);
  let onset = 0;
  return values.map((p, i) => {
    // 16.0: `X rev` plays X backward. The trace shows the primitive word as a
    // call, so its frame is a ref named rev.
    const ops = frames[i].filter(f => f.kind === 'op' || (f.kind === 'ref' && f.name === 'rev'))
      .map(f => (f.kind === 'ref' ? { op: 'rev', reverse: true, changed: false }
        : { op: f.op, reverse: !!f.reverse, changed: !!f.out || !!f.from }));
    const w = Math.abs(p.timeScale);
    const pip = {
      key: keys[i], step: p.step, onset, w, rest: p.tag === 'r',
      reversed: ops.filter(o => o.reverse).length % 2 === 1, ops,
    };
    onset += w;
    return pip;
  });
}

/**
 * Which slot and pip each note of the score comes from. Walking a note's
 * references from the outside in, names in `through` are skipped; the first
 * other reference must be a slot, or the note has no pip.
 */
function scoreOrigins(program, expr, root, slots, through) {
  const res = cruxTrace(`${program}\n${expr}`);
  const values = res.sections[0].values;
  const slotOf = values.map(p => {
    const refs = traceFrames(p).filter(f => f.kind === 'ref').reverse(); // outermost first
    const r = refs.find(f => !through.includes(f.name));
    return r && slots.includes(r.name) ? r.name : null;
  });
  // Key each slot's notes as one run, the same way evalExpr keys a slot.
  const out = new Array(values.length).fill(null);
  for (const s of slots) {
    const idx = values.map((_, i) => i).filter(i => slotOf[i] === s);
    const keys = keyPips(idx.map(i => traceFrames(values[i])), root);
    idx.forEach((i, k) => { out[i] = `${s}:${keys[k]}`; });
  }
  return out;
}

/** The notes of the score expression, with the key lane applied. units are timeScale units (eighths). */
export function scoreNotes(sb) {
  const { program, score, root } = sb;
  const slots = Object.keys(sb.copies);
  const code = `${program}\n${score}`;
  const voices = applyKeyLane(code);
  if (voices.length !== 1) throw new Error('The score expression must give one voice.');
  const tonic = Number(directive(code, 'tonic') ?? 60);
  const origins = scoreOrigins(program, score, root, slots, sb.through ?? []);
  const [beats, unit] = (directive(code, 'meter') || '4/4').split('/').map(Number);
  const barUnits = beats * (8 / unit);
  // timeScale units per eighth note, from #quanta (default 8n)
  const q = /^(\d+)n$/.exec((directive(code, 'quanta') || '8n').trim());
  const perUnit = q ? 8 / Number(q[1]) : 1;
  const limit = sb.bars ? sb.bars * barUnits : Infinity;
  let onset = 0;
  const notes = [];
  voices[0].forEach((p, i) => {
    const units = p.timeScale * perUnit;
    if (onset < limit - 1e-9) {
      if (onset + units > limit + 1e-9) throw new Error(`Note ${i} crosses the end of bar ${sb.bars}.`);
      notes.push(p.tag === 'r'
        ? { i, rest: true, onset, units, bar: Math.floor(onset / barUnits + 1e-9), pip: null }
        : { i, onset, units, bar: Math.floor(onset / barUnits + 1e-9), step: p.step - p.semitones / 2, semitones: p.semitones, midi: tonic + p.pitch, pip: origins[i] });
    }
    onset += units;
  });
  return notes;
}

const clone = s => JSON.parse(JSON.stringify(s));

/** MIDI pitch of a scale step on the home scale, with no key lane (for pips not yet in the score). */
function stepMidi(program, step) {
  const home = homeScale(program);
  const s = roundStep(step);
  return Number(directive(program, 'tonic') ?? 60) + 12 * Math.floor(s / 7) + home[((s % 7) + 7) % 7];
}

/** Timeline units per eighth note, from #quanta. */
function unitsPerEighth(program) {
  const q = /^(\d+)n$/.exec((directive(program, 'quanta') || '8n').trim());
  return q ? 8 / Number(q[1]) : 1;
}

/** Build the timeline for a parsed storyboard. */
export function buildTimeline(sb) {
  const { program, root } = sb;
  const slots = Object.keys(sb.copies);
  const notes = scoreNotes(sb);
  const eighth = sb.eighth ?? 0.33;
  const secPerUnit = eighth * unitsPerEighth(program);
  const noteOfPip = Object.fromEntries(notes.filter(n => n.pip).map(n => [n.pip, n.i]));

  // Pass 1: the local state of each slot after each beat, to size the slots.
  const local = {};
  const width = Object.fromEntries(slots.map(c => [c, 0]));
  const states = sb.beats.map(b => {
    if (b.do === 'show' || b.do === 'apply') local[b.copy] = evalExpr(program, b.expr, root);
    if (b.do === 'copy') {
      // With expr: the copy is that expression, its pips taken in order from
      // the slots in `from`. Without: a plain copy of one slot.
      local[b.copy] = b.expr ? evalExpr(program, b.expr, root) : clone(local[b.from]);
    }
    for (const [c, pips] of Object.entries(local)) {
      for (const p of pips) width[c] = Math.max(width[c], p.onset + p.w);
    }
    return clone(local);
  });
  const gap = sb.gap ?? 1;
  const offset = {};
  let x = 0;
  for (const c of slots) {
    if (sb.copies[c].width !== undefined) width[c] = sb.copies[c].width;
    offset[c] = x;
    x += width[c] + gap;
  }
  const units = x - gap;
  const viewOf = v => (v === 'all' || !v ? [0, units] : v);

  // Pass 2: snapshots and motions.
  const place = (copy, p) => ({ copy, x: offset[copy] + p.onset, y: p.step, w: p.w, o: 1, rest: p.rest, reversed: p.reversed });
  let snap = {
    pips: {}, lines: {}, score: 0, reveal: 0, marks: {}, labels: {}, labelText: {}, rounded: {},
    view: viewOf(sb.view), code: '', caption: '',
  };
  const snapshots = [clone(snap)];
  const beats = [];
  const events = [];
  let t = 0;

  sb.beats.forEach((b, bi) => {
    const prev = snap;
    snap = clone(prev);
    for (const [id, p] of Object.entries(snap.pips)) if (p.o === 0) delete snap.pips[id];
    if (b.code !== undefined) snap.code = b.code;
    if (b.caption !== undefined) snap.caption = b.caption;
    if (b.view !== undefined) snap.view = viewOf(b.view);
    if (b.reveal !== undefined) snap.reveal = b.reveal;
    const beat = { i: bi, do: b.do, start: t, dur: b.dur ?? 1, hold: b.hold ?? 1, verbs: {}, from: snapshots.length - 1 };
    if (b.highlight) beat.highlight = [].concat(b.highlight);

    if (b.do === 'show' || b.do === 'apply' || b.do === 'copy') {
      const c = b.copy;
      const before = Object.entries(prev.pips).filter(([, p]) => p.copy === c && p.o > 0);
      const after = states[bi][c];
      const lastBeat = states[bi - 1]?.[c] ?? [];
      const ids = new Set();
      const fresh = [];
      let copySources = [];
      if (b.do === 'copy') {
        const from = [].concat(b.from);
        if (b.expr) {
          copySources = Object.entries(prev.pips).filter(([, p]) => from.includes(p.copy) && p.o > 0)
            .sort(([, a], [, z]) => a.x - z.x).map(([id]) => id);
          if (copySources.length !== after.length) throw new Error(`Beat ${bi}: ${after.length} pips in "${b.expr}" but ${copySources.length} in ${from.join(', ')}.`);
        } else {
          copySources = after.map(p => `${from[0]}:${p.key}`);
        }
      }
      for (const p of after) {
        const id = `${c}:${p.key}`;
        ids.add(id);
        snap.pips[id] = place(c, p);
        const old = prev.pips[id];
        if (b.do === 'copy') {
          beat.verbs[id] = { kind: 'copy', src: copySources[after.indexOf(p)] };
          continue;
        }
        const was = lastBeat.find(q => q.key === p.key);
        const newOps = p.ops.slice(was ? was.ops.length : 0);
        // Only operators on pips that were already there drive guides and labels.
        if (old) fresh.push(...newOps.map(o => o.op));
        if (old) {
          const dx = Math.abs(snap.pips[id].x - old.x);
          beat.verbs[id] = {
            kind: old.reversed !== p.reversed ? 'flip' : 'move',
            emphasis: newOps.some(o => o.changed),
            dx: snap.pips[id].x - old.x,
          };
        } else {
          // A split part starts where the pip it replaced was.
          const m = p.key.match(/^(.*)\/(\d+)$/);
          const srcId = m && `${c}:${m[1]}`;
          if (m && prev.pips[srcId]) {
            const parts = after.filter(q => q.key.startsWith(`${m[1]}/`) && !q.key.slice(m[1].length + 1).includes('/')).length;
            beat.verbs[id] = { kind: 'split', src: srcId, part: Number(m[2]), parts, emphasis: true };
          } else {
            beat.verbs[id] = { kind: 'appear' };
          }
        }
      }
      // A pip that moves against the others (a rotation) arcs over them.
      const moves = Object.values(beat.verbs).filter(v => v.kind === 'move');
      for (const v of moves) {
        const rest = moves.reduce((sum, o) => sum + (o === v ? 0 : o.dx), 0);
        v.arc = Math.abs(v.dx) >= 2 && rest !== 0 && Math.sign(rest) !== Math.sign(v.dx);
      }
      for (const v of moves) delete v.dx;
      for (const [id] of before) {
        if (ids.has(id)) continue;
        const split = Object.values(beat.verbs).some(v => v.kind === 'split' && v.src === id);
        snap.pips[id].o = 0;
        beat.verbs[id] = { kind: split ? 'hide' : 'fade' };
      }
      if (Object.values(beat.verbs).some(v => v.kind === 'flip')) {
        const xs = before.filter(([id]) => ids.has(id)).map(([, p]) => [p.x, p.x + p.w]).flat();
        beat.flipCenter = (Math.min(...xs) + Math.max(...xs)) / 2;
      }
      beat.ops = [...new Set(fresh)];
      snap.labels[c] = 1;
      if (b.label !== undefined) snap.labelText[c] = b.label;
      else if (snap.labelText[c] === undefined) snap.labelText[c] = c;
    }

    if (b.do === 'round') snap.rounded[b.copy] = 1;

    if (b.do === 'score') {
      snap.score = 1;
      snap.reveal = b.bars ?? 1e9;
    }

    if (b.do === 'link') {
      const ids = Object.keys(snap.pips).filter(id => snap.pips[id].copy === b.copy && snap.pips[id].o > 0 && !snap.pips[id].rest && noteOfPip[id] !== undefined)
        .sort((a, z) => snap.pips[a].x - snap.pips[z].x);
      // Each line starts at its pip's place in the slot, so the notes sound in
      // the pips' own rhythm. With `tempo`, at the video's playback tempo.
      const x0 = ids.length ? snap.pips[ids[0]].x : 0;
      const span = ids.length ? Math.max(...ids.map(id => snap.pips[id].x + snap.pips[id].w)) - x0 : 1;
      if (b.tempo) beat.dur = span * secPerUnit;
      const sec = beat.dur / span;
      beat.links = ids.map(id => {
        const p = snap.pips[id];
        const n = notes.find(q => q.i === noteOfPip[id]);
        const t0 = t + (p.x - x0) * sec, len = p.w * sec;
        events.push({ t: t0 + (b.tempo ? 0 : Math.min(0.3, len * 0.75)), midi: n.midi, dur: b.tempo ? len * 0.95 : Math.max(len, 0.3) });
        snap.lines[id] = 1;
        return { id, note: n.i, t0, t1: t0 + Math.min(0.4, len) };
      });
    }

    if (b.do === 'sound') {
      // Play a slot's pips as they are, at the playback tempo. Nothing changes.
      const ids = Object.keys(snap.pips).filter(id => snap.pips[id].copy === b.copy && snap.pips[id].o > 0)
        .sort((a, z) => snap.pips[a].x - snap.pips[z].x);
      const x0 = ids.length ? snap.pips[ids[0]].x : 0;
      const t0 = t + beat.dur;
      beat.sounds = ids.map(id => {
        const p = snap.pips[id];
        const on = t0 + (p.x - x0) * secPerUnit, len = p.w * secPerUnit;
        if (!p.rest) events.push({ t: on, midi: stepMidi(program, p.y), dur: len * 0.95 });
        return { id, t0: on, t1: on + len };
      });
      const end = ids.length ? Math.max(...beat.sounds.map(s => s.t1)) : t0;
      beat.hold += end - t0;
    }

    if (b.do === 'keylane') {
      beat.marks = notes.filter(n => !n.rest && n.semitones && snap.lines[n.pip]).map(n => n.i);
      for (const i of beat.marks) {
        snap.marks[i] = 1;
        events.push({ t: t + 0.2, midi: notes.find(q => q.i === i).midi, dur: 0.8 });
      }
    }

    if (b.do === 'play') {
      beat.playStart = t + beat.dur;
      beat.eighth = eighth;
      const start = notes.length ? notes[0].onset : 0;
      const total = notes.reduce((s, n) => Math.max(s, n.onset + n.units), 0) - start;
      beat.playFrom = start;
      for (const n of notes) {
        if (!n.rest) events.push({ t: beat.playStart + (n.onset - start) * eighth, midi: n.midi, dur: n.units * eighth * 0.95 });
      }
      beat.hold += total * eighth;
    }

    beat.end = t + beat.dur + beat.hold;
    beat.to = snapshots.length;
    snapshots.push(clone(snap));
    beats.push(beat);
    t = beat.end;
  });

  return {
    title: sb.title, size: sb.size ?? [1920, 1080], fps: sb.fps ?? 30,
    steps: sb.steps ?? [-7, 7], units,
    copies: Object.fromEntries(slots.map(c => [c, { ...sb.copies[c], offset: offset[c], width: width[c] }])),
    notes, snapshots, beats, events, duration: t,
  };
}
