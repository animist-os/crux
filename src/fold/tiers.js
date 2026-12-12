// Crux tiers: how the notes of a program divide between the core, the levels
// and the rest, for `// #core` as written.
//
//   golden.crux_read_core(text, names) -> { names, levels, missing } or null
//     text is the value of `// #core`. With a `/` the last group is the core
//     and the groups before it are levels, outermost first. Without one, all
//     the names are the core and there are no levels. names is the list of
//     definition names; a name that is not one goes to missing. Unlike the
//     fold (model.js), no level is derived: only the levels written count.
//
//   golden.crux_tier_notes(trace, source) -> [{ refs, home }]
//     One entry for each note that sounds (not `r`, not `x`), voice by voice.
//     trace is the result of golden.crux_trace(source). refs are the names of
//     the definitions the note passed through, innermost first. home is the
//     definition whose line holds the note's literal pip, or null for a pip
//     written in a voice line.
//
//   golden.crux_tiers(notes, core) -> counts
//     notes as crux_tier_notes gives them; core as crux_read_core gives it.
//       via        notes that pass through a core name
//       own        notes whose home is a core name
//       levelVia   notes that pass through a level but not a core name
//       levelAll   notes that pass through a level (a level derived from the
//                  core reaches the core too, so these can also be in via)
//       rest       the other notes: via + levelVia + rest is the note count
//       restRoots, restCounts
//                  the homes of the rest and their counts, largest first,
//                  then by name; '(voice)' for pips written in a voice line
//
//   golden.crux_program_tiers(source, options) -> { notes, core, ...counts } or null
//     The three above for one program text. options.core is the text of the
//     `// #core` line; the host reads it, since Crux does not read comments.
//     null without options.core.
//
// Golden (golden.CruxMot.stats), tools/fold-report.js and Wad report these
// numbers, so they agree. See docs/crux-fold.md in Disrupterbox.
import '../index.js';
import './trace.js';

// The run options of crux_trace, from the options of a fold entry point:
// frameDuration (12.0) and seedEnv, the host's bindings (14.0).
function frameOption(options) {
  if (!options) return undefined;
  const out = {};
  if (options.frameDuration != null) out.frameDuration = options.frameDuration;
  if (options.seedEnv) out.seedEnv = options.seedEnv;
  return Object.keys(out).length ? out : undefined;
}

const DEF_LINE = /^([A-Za-z_][A-Za-z0-9_]*)\s*:?=\s*(.*?)\s*(\/\/\s*(.*))?$/;

export function readCore(text, names) {
  if (!text || !String(text).trim()) return null;
  const groups = String(text).split('/').map(g => g.trim().split(/\s+/).filter(Boolean));
  const core = groups.pop();
  const levels = groups.filter(g => g.length);
  const known = new Set(names);
  const missing = [...levels.flat(), ...core].filter(n => !known.has(n));
  const coreKnown = core.filter(n => known.has(n));
  if (!coreKnown.length) return { names: [], levels: [], missing };
  return { names: coreKnown, levels: levels.map(g => g.filter(n => known.has(n))).filter(g => g.length), missing };
}

// The definitions of a program, one per line, with the offsets of their lines.
function defLines(source) {
  const defs = [];
  let off = 0;
  for (const line of String(source).split('\n')) {
    const m = line.match(DEF_LINE);
    if (m) defs.push({ name: m[1], pos: off, end: off + line.length });
    off += line.length + 1;
  }
  return defs;
}

export function tierNotes(trace, source) {
  const defs = defLines(source);
  const defAt = pos => {
    if (typeof pos !== 'number') return null;
    let best = null;
    for (const d of defs) if (d.pos <= pos) best = d;
    return best && pos <= best.end ? best : null;
  };
  const notes = [];
  for (const sec of trace.sections) {
    for (const p of sec.values) {
      if (p.tag === 'r' || p.tag === 'x') continue;
      const frames = golden.crux_trace_frames(p);
      const lit = frames[0] && frames[0].kind === 'lit' ? frames[0] : null;
      const d = lit ? defAt(lit.pos) : null;
      notes.push({ refs: frames.filter(f => f.kind === 'ref').map(f => f.name), home: d ? d.name : null });
    }
  }
  return notes;
}

export function tiers(notes, core) {
  const names = new Set((core && core.names) || []);
  const levels = new Set(((core && core.levels) || []).flat());
  const through = (n, set) => n.refs.some(r => set.has(r));
  const out = { via: 0, own: 0, levelVia: 0, levelAll: 0, rest: 0, restRoots: [], restCounts: [] };
  const restBy = new Map();
  for (const n of notes) {
    if (names.has(n.home)) out.own++;
    const inLevel = levels.size > 0 && through(n, levels);
    if (inLevel) out.levelAll++;
    if (through(n, names)) { out.via++; continue; }
    if (inLevel) { out.levelVia++; continue; }
    const home = n.home || '(voice)';
    restBy.set(home, (restBy.get(home) || 0) + 1);
  }
  const rest = [...restBy].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  out.rest = notes.length - out.via - out.levelVia;
  out.restRoots = rest.map(r => r[0]);
  out.restCounts = rest.map(r => r[1]);
  return out;
}

export function programTiers(source, options = {}) {
  const text = options.core;
  if (!text || !String(text).trim()) return null;
  const trace = golden.crux_trace(source, frameOption(options));
  const core = readCore(text, defLines(source).map(d => d.name));
  if (!core || !core.names.length) return null;
  const notes = tierNotes(trace, source);
  return { notes: notes.length, core, ...tiers(notes, core) };
}

golden.crux_read_core = readCore;
golden.crux_tier_notes = tierNotes;
golden.crux_tiers = tiers;
golden.crux_program_tiers = programTiers;
