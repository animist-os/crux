// Assembly mode: a longer passage, built figure by figure.
//
// A storyboard in this mode names a Crux program file, the voices (each a list
// of definitions to play one after another) and the names to open up into
// their parts. Each voice line is split at its top-level commas into figures
// (`ar`, `link`, `crest * 4`, …). A name in `expand` is replaced by its parts,
// and `X * k` with a whole-number k is opened up the same way, so
// `(subject, link) * -3` becomes `ar * -3`, `br * -3`, … .
//
// Each figure is evaluated on its own. A figure whose pips have the same
// lengths as an earlier figure's, with every step moved by the same amount, is
// a copy: the player flies the earlier figure's pips to the new place. The
// figures are shown in order of time, across voices, with the music heard as
// each one lands. Pips are placed at their real time (in eighths), one lane per
// voice, and the plot and the score pan together.
import fs from 'node:fs';
import path from 'node:path';
import '../../src/index.js';
import { applyKeyLane, directive } from '../../tools/key-lane.js';

const interp = code => globalThis.golden.crux_interp(code);

/** Split an expression at its top-level commas. */
export function splitTop(text) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of text) {
    if ('([{'.includes(ch)) depth++;
    if (')]}'.includes(ch)) depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/** name -> expression text, from `name = expr` lines. */
export function definitions(src) {
  const defs = {};
  for (const line of src.split('\n')) {
    const m = /^\s*([A-Za-z_]\w*)\s*=\s*(.+?)\s*(\/\/.*)?$/.exec(line);
    if (m) defs[m[1]] = m[2];
  }
  return defs;
}

/** Open a figure into its parts, as described above. */
export function expandItem(item, defs, open) {
  item = item.trim();
  if (open.has(item)) return splitTop(defs[item]).flatMap(p => expandItem(p, defs, open));
  const m = /^(\((?:[^()]|\([^()]*\))*\)|[A-Za-z_]\w*)\s*\*\s*(\[?-?\d+\]?)$/.exec(item);
  if (m) {
    let inner = m[1];
    const k = m[2];
    if (inner.startsWith('(')) inner = inner.slice(1, -1);
    const parts = open.has(inner) ? splitTop(defs[inner]) : splitTop(inner);
    if (parts.length > 1 || open.has(inner)) {
      return parts.flatMap(p => expandItem(/^\w+$/.test(p) ? p : `(${p})`, defs, open)).map(p => `${p} * ${k}`);
    }
  }
  return [item];
}

/** The program without its final voice lines, plus its directive comments. */
function programOf(src, cut) {
  const i = cut ? src.indexOf(cut) : -1;
  if (i < 0) return src;
  const directives = src.slice(i).split('\n').filter(l => /^\s*\/\/\s*#/.test(l));
  return `${src.slice(0, i)}\n${directives.join('\n')}`;
}

const PALETTE = ['#c8742b', '#2b8a8a', '#3f6fb5', '#b0476a', '#6b8e23', '#7a4fb0', '#b8860b', '#4f7f6f', '#9c5a3c', '#5a6fb0'];

/** Build the assembly timeline. `dir` is the storyboard's folder. */
export function buildAssembly(sb, dir) {
  let src = fs.readFileSync(path.resolve(dir, sb.programFile), 'utf8');
  for (const [a, b] of Object.entries(sb.replace ?? {})) src = src.split(a).join(b);
  const program = programOf(src, sb.cut);
  const defs = definitions(program);
  const open = new Set(sb.expand ?? []);
  const eighth = sb.eighth ?? 0.25;
  const playEighth = sb.playEighth ?? 0.4;
  const [beats, unit] = (directive(program, 'meter') || '4/4').split('/').map(Number);
  const barUnits = beats * (8 / unit);
  const limit = sb.bars * barUnits;
  const tonic = Number(directive(program, 'tonic') ?? 60);

  // Notes of each voice, with the key lane.
  const code = `${program}\n${sb.voices.map(v => v.lines.join(', ')).join('\n!\n')}`;
  const laned = applyKeyLane(code);

  // Figures of each voice.
  const figures = [];
  const voices = sb.voices.map((v, vi) => {
    const items = v.lines.flatMap(l => expandItem(l, defs, open));
    const notes = [];
    let t = 0, k = 0;
    for (const item of items) {
      if (t >= limit) break;
      const values = interp(`${program}\n${item}`).sections[0].values;
      const pips = [];
      for (const p of values) {
        const w = Math.abs(p.timeScale);
        if (t < limit) {
          const ln = laned[vi][k];
          const clip = Math.min(w, limit - t);
          const note = p.tag === 'r'
            ? { voice: vi, rest: true, onset: t, units: clip }
            : { voice: vi, onset: t, units: clip, step: ln.step - ln.semitones / 2, semitones: ln.semitones, midi: tonic + ln.pitch };
          if (!note.rest && Math.abs((ln.step - ln.semitones / 2) - Math.round(p.step)) > 1e-6 && Number.isInteger(p.step)) {
            throw new Error(`${v.name}: pip ${k} of "${item}" does not match the voice line.`);
          }
          note.i = notes.length;
          notes.push(note);
          pips.push({ t, w: clip, step: p.step, rest: p.tag === 'r', note: note.i });
        }
        t += w;
        k++;
      }
      if (pips.every(p => p.rest)) continue; // a rest on its own is not a figure
      // the first defined name in the figure, if any
      const name = (item.match(/[A-Za-z_]\w*/g) || []).find(w => defs[w] !== undefined) ?? null;
      figures.push({ voice: vi, label: item, name, onset: pips[0].t, end: pips[pips.length - 1].t + pips[pips.length - 1].w, pips });
    }
    return { name: v.name, clef: v.clef ?? 'G', notes };
  });

  // Order of showing: by time, then voice.
  figures.sort((a, z) => a.onset - z.onset || a.voice - z.voice);
  figures.forEach((f, i) => { f.i = i; });

  // Copies: same lengths and rests, every step moved by the same amount.
  const shape = f => f.pips.map(p => `${p.w}${p.rest ? 'r' : ''}`).join(',');
  for (const f of figures) {
    const steps = f.pips.filter(p => !p.rest).map(p => p.step);
    let best = null;
    for (const g of figures) {
      if (g.i >= f.i || shape(g) !== shape(f)) continue;
      const gs = g.pips.filter(p => !p.rest).map(p => p.step);
      const dy = steps[0] - gs[0];
      if (gs.every((s, j) => Math.abs(steps[j] - s - dy) < 1e-9) && steps.length > 1) best = { from: g.i, dy };
    }
    if (best) Object.assign(f, { copyOf: best.from, dy: best.dy });
  }

  // Colours: a family per name (from the storyboard), copies keep their source's colour.
  const family = name => (name && sb.families?.[name]) ?? name ?? 'literal';
  const colors = { ...(sb.colors ?? {}) };
  let pi = 0;
  for (const f of figures) {
    if (f.copyOf !== undefined) { f.color = figures[f.copyOf].color; f.family = figures[f.copyOf].family; continue; }
    f.family = family(f.name);
    if (f.family === 'literal') { f.color = sb.literalColor ?? '#8c8374'; continue; }
    if (!colors[f.family]) colors[f.family] = PALETTE[pi++ % PALETTE.length];
    f.color = colors[f.family];
  }

  // Lanes: the step range of each voice.
  const lanes = voices.map((v, vi) => {
    const steps = figures.filter(f => f.voice === vi).flatMap(f => f.pips.filter(p => !p.rest).map(p => p.step));
    return { name: v.name, lo: Math.floor(Math.min(...steps)) - 1, hi: Math.ceil(Math.max(...steps)) + 1 };
  });

  // Beats: intro, then one beat per figure, then playback.
  const view = sb.viewEighths ?? 28;
  const out = [];
  const events = [];
  let t = 0, v0 = 0;
  const caption = f => {
    const key = `${voices[f.voice].name}: ${f.label}`;
    if (sb.captions?.[key]) return sb.captions[key];
    if (f.copyOf !== undefined) {
      const g = figures[f.copyOf];
      const where = g.voice === f.voice ? '' : ` from the ${voices[g.voice].name.toLowerCase()}`;
      const move = f.dy === 0 ? 'at the same height' : `${f.dy > 0 ? 'up' : 'down'} ${Math.abs(f.dy)} step${Math.abs(f.dy) === 1 ? '' : 's'}`;
      return `A copy of ${g.label}${where}, ${move}.`;
    }
    return f.family === 'literal' ? 'Written out note by note.' : `New: ${f.label}.`;
  };
  for (const b of sb.intro ?? []) {
    out.push({ kind: 'text', start: t, dur: b.dur ?? 1, hold: b.hold ?? 2, code: b.code ?? '', caption: b.caption ?? '', view: [0, view] });
    t += (b.dur ?? 1) + (b.hold ?? 2);
  }
  for (const f of figures) {
    // pan so the figure is in view, never backwards
    if (f.end > v0 + view - 2) v0 = Math.max(v0, f.end - view + 3);
    if (f.onset < v0 + 1) v0 = Math.max(0, f.onset - 1);
    const land = f.copyOf !== undefined ? (sb.copyDur ?? 1.4) : (sb.appearDur ?? 0.8);
    const soundStart = t + land;
    const sounds = f.pips.filter(p => !p.rest).map(p => {
      const on = soundStart + (p.t - f.onset) * eighth, len = p.w * eighth;
      const n = voices[f.voice].notes[p.note];
      events.push({ t: on, midi: n.midi, dur: len * 0.95 });
      return { note: p.note, t0: on, t1: on + len };
    });
    const soundLen = (f.end - f.onset) * eighth;
    const b = { kind: 'figure', fig: f.i, start: t, dur: land, hold: soundLen + (sb.figureHold ?? 0.5), view: [v0, v0 + view],
      code: `${voices[f.voice].name}: ${f.label}`, caption: caption(f), sounds };
    out.push(b);
    t += b.dur + b.hold;
  }
  // playback with the camera following
  const play = { kind: 'play', start: t, dur: 1.2, playStart: t + 1.2, eighth: playEighth, hold: limit * playEighth + 2,
    view: [0, view], code: sb.playCode ?? '', caption: sb.playCaption ?? '' };
  for (const v of voices) for (const n of v.notes) if (!n.rest) events.push({ t: play.playStart + n.onset * playEighth, midi: n.midi, dur: n.units * playEighth * 0.95 });
  out.push(play);
  t += play.dur + play.hold;
  out.forEach((b, i) => { b.i = i; b.end = b.start + b.dur + b.hold; });

  return {
    mode: 'assembly', title: sb.title, size: sb.size ?? [1920, 1080], fps: sb.fps ?? 30,
    program, voices, figures, lanes, colors, beats: out, events, duration: t,
    limit, barUnits, view, scoreScale: sb.scoreScale, stepNames: null,
  };
}
