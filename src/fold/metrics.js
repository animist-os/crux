// Crux reduction metrics: how well a program derives its music from melodic
// roots (or `#core`) through faithful, hierarchical structural transformations.
//
//   golden.crux_reduction_metrics(trace, source, options) -> metrics
//     trace is the result of golden.crux_trace(source).
//     options (all optional):
//       defs   [{ name, value: [{ s, d }] }]  (evaluated definition values)
//       core   { names, levels, missing }     (result of golden.crux_read_core),
//              or the text of a `// #core` line, read with crux_read_core.
//              Without it there is no core. The metrics do not read
//              comments: a host reads `// #core` and passes it.
//
//   golden.crux_program_metrics(source, options) -> metrics
//     Runs golden.crux_trace(source) and returns
//     reductionMetrics(trace, source, options).
//
// Rules:
// - Melodic floor: a definition carries melodic structure only when it has at
//   least 2 sounding notes and at least 2 distinct pitch steps (at least 1
//   non-zero interval). 1-note mots (A = [0]) and scalar constants (P = 3)
//   carry zero melodic lineage.
// - Constant-pitch repeated mots (len >= 2, 1 distinct pitch, e.g. hold = [0:4]
//   or a single-note ground bass) cannot originate structural melodic credit,
//   but honest placement via `*`, `||`, `z` or rhythm-only `.` lands in the
//   smaller tier (transposed / rhythmic / pedal) rather than literal residue.
//   Attempting to smuggle a melody onto a pedal mot via pitched `.` or heavy
//   `@` edits lands in literal.
// - Structural ops (full tier): `^` (excluding `^ 0`), retrograde (`X rev`),
//   `~`, `\`, `z`/`zip`/`.,`, `>>`, `/`, `f`, `s`, postfix `...`, `l`, pitched `.` (1-to-1
//   non-zero step delta or pitched split), and faithful `@` bends.
// - `rev` of a palindrome (the same steps and durations backward) is a
//   repetition. A score that defines its own `rev` gets no credit by the name.
// - Smaller tier: `*` (transposition / sequence fan), `|` / `||` (uniform
//   scaling), rhythm-only `.`, and honest pedal/ostinato placement.
// - Non-transformative (zero credit): verbatim repetition (`:`, bare `,`,
//   unchanged `ref`).
// - Per-hop fidelity gate: an `@` application is faithful only when at least 2
//   distinct operand slots survive unedited (`keptSlots >= 2`) and at least
//   50% of the notes in that application are kept (`kept / total >= 0.5`).
//   Unfaithful `@` edits or `^ 0` break melodic lineage at that hop.
// - Per-hop fidelity metric: mean survival ratio across faithful structural
//   generations (1.0 for a generation with no `@` bends, `kept / total` for a
//   faithful `@` hop).
//
// - Two operands, two lines of descent (16.1.3). A note of `A * B`, `A ^ B` or
//   `A . B` comes from a pip of A and from a pip of B. Each line of descent is
//   judged by the rules above, and the best one counts: structural, then
//   smaller, then repetition, then literal. So `cell * tune` scores as
//   `tune * cell` does. The right side is a line of descent only when it moves
//   the notes by two steps or more that differ: a rhythm, a scalar or a
//   constant on the right gives the notes no shape.
//
// Shared by Golden (golden.CruxMot.stats), tools/fold-report.js, and
// scripts/backfill_crux_program_stats.mjs so every host reports the same
// numbers.
import '../index.js';
import './trace.js';
import './tiers.js';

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
// '...' is the trace name of postfix ... and .. (13.0), which replaced postfix s.
const STRUCT_OPS = new Set(['^', '~', '\\', 'z', '.,', '>>', 'f', 's', '...', 'l', '/']);
const INLINE_SHAPE_OPS = new Set(['^', '~', '\\', 'z', '.,', '>>', 'f', 's', '...', 'l', '/', '.', '@']);

function roundTo(x, places) {
  const f = Math.pow(10, places);
  return Math.round(x * f) / f;
}

function contourOf(steps) {
  if (!steps.length) return '';
  const base = steps[0];
  return steps.map(s => String(roundTo(s - base, 3))).join(',');
}

function parseDefLines(source) {
  const defs = [], lines = [];
  for (const line of String(source).split('\n')) {
    const m = line.match(DEF_LINE);
    if (m) {
      defs.push({ name: m[1], expr: m[2] });
      lines.push(line);
    }
  }
  return { defs, lines };
}

function evaluateDefs(source, run) {
  const { defs, lines } = parseDefLines(source);
  if (!defs.length) return defs;
  // The replay leaves out the declaration line, so the program's declared
  // frame duration goes in as the run option, ahead of the host's (12.0).
  try {
    const declared = golden.parse(source, run && run.seedEnv).frameDeclared;
    if (declared != null) run = { ...run, frameDuration: declared };
  } catch (e) { /* the source does not parse: the replay fails the same way */ }
  try {
    const r = golden.crux_interp(lines.join('\n') + '\n' + defs.map(d => d.name).join('\n!\n'), run && run.seedEnv, run);
    if (r.sections.length === defs.length) {
      defs.forEach((d, k) => {
        d.value = r.sections[k].values.map(p => ({ s: p.tag === 'r' || p.tag === 'x' ? null : p.step, d: p.timeScale }));
      });
      return defs;
    }
  } catch (e) { /* fall back to per-definition evaluation */ }
  for (let k = 0; k < defs.length; k++) {
    try {
      const r = golden.crux_interp(lines.slice(0, k + 1).join('\n') + '\n' + defs[k].name, run && run.seedEnv, run);
      defs[k].value = r.sections[0].values.map(p => ({ s: p.tag === 'r' || p.tag === 'x' ? null : p.step, d: p.timeScale }));
    } catch (e) {
      defs[k].value = [];
    }
  }
  return defs;
}

// `X rev` (16.0) is a call of a primitive operator, so the trace has a hole
// frame `_` and a use of the name `rev`. Here it becomes one operator frame.
// size is the length of X: rev reads slot index of X at size - 1 - index.
function readRev(frames) {
  return frames.map((f, i) => {
    if (f.kind !== 'ref' || !f.call || f.name !== 'rev') return f;
    const hole = frames[i - 1];
    const size = hole && hole.op === '_' ? hole.index + f.index + 1 : null;
    return { kind: 'op', op: 'rev', app: `rev${f.use}`, index: f.index, size, reverse: true };
  });
}

// The most lines of descent read for one note. Nested fans multiply them.
const MAX_LINES = 32;

// The apps of `*`, `^` and `.` whose right side has a shape: right-hand pips of
// two or more different steps, that come from somewhere. The act of a rhythm
// (`act`) is not a pitch.
function shapedRights(trace) {
  const steps = new Map();
  const seen = new Set();
  const visit = first => {
    for (let f = first; f && !seen.has(f); f = f.next) {
      seen.add(f);
      if (!f.right || !f.right.arg || !f.arg) continue;
      let s = steps.get(f.app);
      if (!s) { s = new Set(); steps.set(f.app, s); }
      s.add(roundTo(f.arg.step, 4));
      visit(f.right.origin);
    }
  };
  for (const sec of trace.sections || []) for (const p of sec.values || []) visit(p.origin);
  return new Set([...steps].filter(([, s]) => s.size >= 2).map(([app]) => app));
}

// Every line of descent of a pip, each innermost frame first. The first is the
// left one, as golden.crux_trace_frames gives it. On a line that goes through a
// right side, the frame of the operator is seen from there (`arg` is the
// left-hand pip), and the frames below it get an app of their own for each
// playing of the right side. In a `*` each playing is also a use of its own, as
// `X * [0, 0]` uses X twice. A line through a right side with no shape is `shapeless`. It
// can only show a pedal mot.
function linesOfDescent(pip, shaped) {
  const below = first => {
    const chain = [];
    for (let f = first; f; f = f.next) chain.push(f);
    chain.reverse();
    const lines = [chain];
    chain.forEach((f, i) => {
      if (!f.right || !f.right.arg) return;
      // In a fan each left-hand pip plays the right side once. A dot plays it
      // once for each turn of its cycle, where left and right step together.
      const pass = f.op === '.' ? f.index - f.right.index : f.index;
      const mark = `<${f.app}:${pass}`;
      const seen = { ...f, app: `${f.app}>`, copy: pass, index: f.right.index, arg: f.right.arg, right: undefined };
      for (const line of below(f.right.origin)) {
        if (lines.length >= MAX_LINES) return;
        const own = line.map(g => (g.kind === 'op' ? { ...g, app: `${g.app}${mark}` }
          : g.kind === 'ref' && f.op === '*' ? { ...g, use: `${g.use}${mark}` } : g));
        const whole = [...own, seen, ...chain.slice(i + 1)];
        whole.shapeless = Boolean(line.shapeless) || !shaped.has(f.app);
        lines.push(whole);
      }
    });
    return lines;
  };
  return below(pip.origin);
}

// The key of one playing of an inline operator: its app, the outermost
// definition use around it, and its copy in each `*` around it. A sequence of a
// shape is the shape again, not one longer shape.
function playingOf(frames, i, fans = '*') {
  let use = 0;
  const copies = [];
  for (let k = i + 1; k < frames.length; k++) {
    if (frames[k].kind === 'ref') use = frames[k].use;
    else if (fans.includes(frames[k].op)) copies.push(frames[k].copy);
  }
  return `${frames[i].app}|${use}|${copies.join('.')}`;
}

function buildDefInfo(rawDefs) {
  const map = new Map();
  for (const d of rawDefs) {
    const steps = (d.value || []).filter(p => p && p.s != null).map(p => p.s);
    const len = steps.length;
    const distinctSteps = new Set(steps.map(s => roundTo(s, 4))).size;
    map.set(d.name, {
      name: d.name,
      len,
      steps,
      distinctSteps,
      isMelodic: len >= 2 && distinctSteps >= 2,
      isPedal: len >= 2 && distinctSteps === 1,
      contour: contourOf(steps),
    });
  }
  return map;
}

export function reductionMetrics(trace, source, options = {}) {
  const rawDefs = Array.isArray(options.defs) ? options.defs : evaluateDefs(source, frameOption(options));
  const defMap = buildDefInfo(rawDefs);

  let core = options.core ?? null;
  if (typeof core === 'string') {
    core = typeof golden.crux_read_core === 'function'
      ? golden.crux_read_core(core, [...defMap.keys()])
      : null;
  }
  const hasCore = Boolean(core && Array.isArray(core.names) && core.names.length > 0);
  const coreNames = new Set(hasCore ? core.names : []);
  const validCoreNames = new Set([...coreNames].filter(n => {
    const d = defMap.get(n);
    return d && d.isMelodic;
  }));

  // Pre-pass: gather all sounding notes with their frames, plus per-app stats
  // for `@` (per-instance fidelity), `.` (pitched vs rhythm-only), def reuse,
  // and inline structural op contours.
  const allNotes = [];
  const shaped = shapedRights(trace);
  const defUses = new Map();       // defName -> Set<useId>
  const atStats = new Map();       // app -> { total, kept, keptSlots: Set<index> }
  const dotStats = new Map();      // app -> { pitched, split, splitSteps: Map<index, Set<step>> }
  const opInstances = new Map();   // playingOf(frames, i) -> number[] (steps)
  const revSlots = new Map();      // playing of a rev -> { size, slots: Map<index, 'step|duration'> }

  for (const sec of trace.sections || []) {
    for (const p of sec.values || []) {
      if (p.tag === 'r' || p.tag === 'x') continue;
      const lines = linesOfDescent(p, shaped).map(l => {
        const frames = defMap.has('rev') ? l.slice() : readRev(l);
        frames.shapeless = Boolean(l.shapeless);
        return frames;
      });
      allNotes.push({ p, lines });
      // The lines of one note share the frames outside the operator where they
      // part. Each operator counts the note once.
      const counted = new Set();
      for (const frames of lines) for (let i = 0; i < frames.length; i++) {
        const f = frames[i];
        if (f.kind === 'op') {
          if (counted.has(f.app)) continue;
          counted.add(f.app);
        }
        if (f.kind === 'ref') {
          if (frames.shapeless) continue;
          let s = defUses.get(f.name);
          if (!s) { s = new Set(); defUses.set(f.name, s); }
          s.add(f.use);
        } else if (f.kind === 'op') {
          if (f.op === 'rev') {
            const key = playingOf(frames, i, '*^');
            let st = revSlots.get(key);
            if (!st) { st = { size: f.size, slots: new Map() }; revSlots.set(key, st); }
            if (!st.slots.has(f.index)) st.slots.set(f.index, `${roundTo(p.step, 4)}|${roundTo(p.timeScale, 6)}`);
          }
          if (f.op === '@') {
            let st = atStats.get(f.app);
            if (!st) { st = { total: 0, kept: 0, keptSlots: new Set() }; atStats.set(f.app, st); }
            st.total++;
            if (f.kept) {
              st.kept++;
              if (typeof f.index === 'number' && f.index >= 0) st.keptSlots.add(f.index);
            }
          } else if (f.op === '.') {
            let st = dotStats.get(f.app);
            if (!st) { st = { pitched: false, split: false, splitSteps: new Map() }; dotStats.set(f.app, st); }
            if (f.exact && f.arg && Math.abs(f.arg.step) > 1e-6) {
              st.pitched = true;
            } else if (!f.exact) {
              st.split = true;
              if (f.out && typeof f.out.step === 'number') {
                const idx = typeof f.index === 'number' ? f.index : -1;
                let ss = st.splitSteps.get(idx);
                if (!ss) { ss = new Set(); st.splitSteps.set(idx, ss); }
                ss.add(roundTo(f.out.step, 4));
                if (ss.size > 1) st.pitched = true;
              }
            }
          }
          if (f.reverse || INLINE_SHAPE_OPS.has(f.op)) {
            const key = playingOf(frames, i);
            let arr = opInstances.get(key);
            if (!arr) { arr = []; opInstances.set(key, arr); }
            arr.push(p.step);
          }
        }
      }
    }
  }

  const isFaithfulAt = app => {
    const st = atStats.get(app);
    if (!st || !st.total) return true;
    return st.keptSlots.size >= 2 && (st.kept / st.total) >= 0.5;
  };
  const atFidelity = app => {
    const st = atStats.get(app);
    return st && st.total ? st.kept / st.total : 1;
  };
  // A slot with no entry is a rest, or a note that a later operator took away.
  const isPalindrome = (frames, i) => {
    const { size, slots } = revSlots.get(playingOf(frames, i, '*^'));
    if (size == null) return false;
    for (let i = 0; i < size; i++) if (slots.get(i) !== slots.get(size - 1 - i)) return false;
    return true;
  };
  const isPitchedDot = app => {
    const st = dotStats.get(app);
    return Boolean(st && st.pitched);
  };

  // Root contours so identity-equivalent transforms (e.g. retrograde of a
  // palindrome) do not inflate the distinct derived shape count.
  const rootContours = new Set();
  const coreContours = new Set();
  for (const [name, d] of defMap) {
    if (validCoreNames.has(name)) coreContours.add(d.contour);
  }

  let total = allNotes.length;
  let struct = 0, small = 0, rep = 0, lit = 0;
  let sumGen = 0, maxGen = 0;
  let sumNoteFid = 0, fidNotes = 0;
  const derivedShapes = new Set();

  let coreStruct = 0, coreSmall = 0, coreRaw = 0;
  let coreSumGen = 0, coreMaxGen = 0;
  let coreSumNoteFid = 0, coreFidNotes = 0;
  const coreDerivedShapes = new Set();

  // Helper: record contour for an inline structural op (one not already captured
  // as its own small/reused derived definition).
  const recordInlineShape = (frames, opIdx, targetSet, excludeSet) => {
    const steps = opInstances.get(playingOf(frames, opIdx));
    if (!steps || steps.length < 2) return;
    const c = contourOf(steps);
    if (c && (!excludeSet || !excludeSet.has(c))) targetSet.add(c);
  };

  // One line of descent: its class for the program (`cls`) and for the core
  // (`core`, null when it does not pass through one).
  const judge = frames => {
    const none = cls => ({ cls, gen: 0, fid: 0, core: null });
    const firstRefIdx = frames.findIndex(f => f.kind === 'ref' && defMap.has(f.name));
    if (firstRefIdx < 0) return none('lit');
    const firstDef = defMap.get(frames[firstRefIdx].name);

    // Case 1: note originates in a constant-pitch repeated mot (e.g. hold = [0:4]).
    if (firstDef.isPedal) {
      let smuggled = false;
      let placed = false;
      for (let i = firstRefIdx + 1; i < frames.length; i++) {
        const f = frames[i];
        if (f.kind !== 'op') continue;
        if (f.op === '.' && isPitchedDot(f.app)) { smuggled = true; break; }
        if (f.op === '@' && !isFaithfulAt(f.app)) { smuggled = true; break; }
        if (f.op === '*' || f.op === '||' || f.op === 'z' || f.op === '.,' || f.op === '.') {
          placed = true;
        }
      }
      return { ...none(smuggled ? 'lit' : placed ? 'small' : 'rep'), pedal: true };
    }

    // Case 2: find the first melodic definition along the note's lineage
    // (skipping 1-note constants like A = [0] or P = 3).
    let startIdx = -1;
    for (let i = 0; i < frames.length; i++) {
      if (frames[i].kind === 'ref') {
        const d = defMap.get(frames[i].name);
        if (d && d.isMelodic) { startIdx = i; break; }
      }
    }
    if (startIdx < 0) return none('lit');

    const rootName = frames[startIdx].name;
    const rootDef = defMap.get(rootName);
    rootContours.add(rootDef.contour);

    let structHops = 0, smallHops = 0;
    let genStruct = 0;
    let hopFids = [];
    let curHopHasStruct = false;
    let curHopFid = 1;
    let lastStructOpIdx = -1;

    let passedCore = validCoreNames.has(rootName);
    let cStructHops = 0, cSmallHops = 0;
    let cGenStruct = 0;
    let cHopFids = [];
    let cCurHopHasStruct = false;
    let cCurHopFid = 1;
    let cLastStructOpIdx = -1;

    for (let i = startIdx + 1; i < frames.length; i++) {
      const f = frames[i];
      if (f.kind === 'op') {
        if (f.op === ',' || f.elision || f.op === '_' || f.op === ':' || f.op === 'place' || f.op === '%') continue;
        if (f.op === 'rev' && isPalindrome(frames, i)) continue;
        if (f.op === '@') {
          if (!isFaithfulAt(f.app)) {
            // Unfaithful overwrite: reset lineage at this hop.
            structHops = 0; smallHops = 0; genStruct = 0; hopFids = [];
            curHopHasStruct = false; curHopFid = 1; lastStructOpIdx = -1;
            passedCore = false;
            cStructHops = 0; cSmallHops = 0; cGenStruct = 0; cHopFids = [];
            cCurHopHasStruct = false; cCurHopFid = 1; cLastStructOpIdx = -1;
            continue;
          }
          const fid = atFidelity(f.app);
          if (fid < 1) {
            structHops++;
            curHopHasStruct = true;
            curHopFid = Math.min(curHopFid, fid);
            lastStructOpIdx = i;
            if (passedCore) {
              cStructHops++;
              cCurHopHasStruct = true;
              cCurHopFid = Math.min(cCurHopFid, fid);
              cLastStructOpIdx = i;
            }
          }
        } else if (f.op === '.') {
          if (isPitchedDot(f.app)) {
            structHops++;
            curHopHasStruct = true;
            lastStructOpIdx = i;
            if (passedCore) {
              cStructHops++;
              cCurHopHasStruct = true;
              cLastStructOpIdx = i;
            }
          } else {
            smallHops++;
            if (passedCore) cSmallHops++;
          }
        } else if (f.reverse || STRUCT_OPS.has(f.op)) {
          if (f.op === '^' && f.arg && f.arg.step === 0) {
            // `^ 0` flattens pitch contour to a constant: breaks melodic lineage.
            structHops = 0; smallHops = 0; genStruct = 0; hopFids = [];
            curHopHasStruct = false; curHopFid = 1; lastStructOpIdx = -1;
            passedCore = false;
            cStructHops = 0; cSmallHops = 0; cGenStruct = 0; cHopFids = [];
            cCurHopHasStruct = false; cCurHopFid = 1; cLastStructOpIdx = -1;
            continue;
          }
          structHops++;
          curHopHasStruct = true;
          lastStructOpIdx = i;
          if (passedCore) {
            cStructHops++;
            cCurHopHasStruct = true;
            cLastStructOpIdx = i;
          }
        } else if (f.op === '*' || f.op === '||') {
          const nonTrivial =
            (f.op === '*' && f.arg && (Math.abs(f.arg.step) > 1e-6 || Math.abs(f.arg.ts - 1) > 1e-6)) ||
            (f.op === '||' && f.arg && Math.abs(f.arg.ts - 1) > 1e-6);
          if (nonTrivial) {
            smallHops++;
            if (passedCore) cSmallHops++;
          }
        }
      } else if (f.kind === 'ref') {
        const d = defMap.get(f.name);
        if (!d || !d.isMelodic) continue;

        const uses = (defUses.get(f.name) || new Set()).size;
        // A named definition is treated as a shape unit (rather than a one-off
        // voice-section concatenation) when it is reused or short (<= 16 notes)
        // AND its own contour actually reflects the op rather than a giant
        // multi-phrase assembly like `phrase1` or `s1`.
        const opSteps = lastStructOpIdx >= 0 ? opInstances.get(playingOf(frames, lastStructOpIdx)) : null;
        const isDirectDerivedDef = Boolean(opSteps && d.len <= Math.max(16, opSteps.length + 2) && (uses >= 2 || d.len === opSteps.length));

        if (curHopHasStruct) {
          genStruct++;
          hopFids.push(curHopFid);
          if (isDirectDerivedDef) {
            if (d.contour && d.contour !== rootDef.contour) derivedShapes.add(d.contour);
          } else if (lastStructOpIdx >= 0) {
            recordInlineShape(frames, lastStructOpIdx, derivedShapes, rootContours);
          }
          curHopHasStruct = false;
          curHopFid = 1;
          lastStructOpIdx = -1;
        }
        if (passedCore && cCurHopHasStruct) {
          cGenStruct++;
          cHopFids.push(cCurHopFid);
          if (isDirectDerivedDef) {
            if (d.contour && !coreContours.has(d.contour)) coreDerivedShapes.add(d.contour);
          } else if (cLastStructOpIdx >= 0) {
            recordInlineShape(frames, cLastStructOpIdx, coreDerivedShapes, coreContours);
          }
          cCurHopHasStruct = false;
          cCurHopFid = 1;
          cLastStructOpIdx = -1;
        }
        if (!passedCore && validCoreNames.has(f.name)) {
          passedCore = true;
        }
      }
    }

    if (curHopHasStruct) {
      genStruct++;
      hopFids.push(curHopFid);
      if (lastStructOpIdx >= 0) recordInlineShape(frames, lastStructOpIdx, derivedShapes, rootContours);
    }
    if (passedCore && cCurHopHasStruct) {
      cGenStruct++;
      cHopFids.push(cCurHopFid);
      if (cLastStructOpIdx >= 0) recordInlineShape(frames, cLastStructOpIdx, coreDerivedShapes, coreContours);
    }

    const mean = fids => (fids.length ? fids.reduce((x, y) => x + y, 0) / fids.length : 1);
    const res = none('lit');
    if (structHops > 0) {
      res.cls = 'struct';
      res.gen = genStruct;
      res.fid = mean(hopFids);
    } else if (smallHops > 0) res.cls = 'small';
    else if ((defUses.get(rootName) || new Set()).size > 1) res.cls = 'rep';
    if (passedCore) {
      res.core = cStructHops > 0
        ? { cls: 'struct', gen: cGenStruct, fid: mean(cHopFids) }
        : { cls: cSmallHops > 0 ? 'small' : 'raw', gen: 0, fid: 0 };
    }
    return res;
  };

  const RANK = { struct: 4, small: 3, rep: 2, raw: 2, lit: 1 };
  const better = (x, y) => {
    if (!x || !y) return x || y;
    return (RANK[y.cls] - RANK[x.cls] || y.gen - x.gen || y.fid - x.fid) > 0 ? y : x;
  };

  for (const { lines } of allNotes) {
    let best = null, bestCore = null;
    let pedal = null;
    for (const frames of lines) {
      const r = judge(frames);
      if (r.pedal) { pedal = better(pedal, r); continue; }
      if (frames.shapeless) continue;
      best = better(best, r);
      bestCore = better(bestCore, r.core);
    }
    // A pedal mot speaks for a note that no melody accounts for.
    if (!best || best.cls === 'lit') best = better(best, pedal);
    if (best.cls === 'struct') {
      struct++;
      sumGen += best.gen;
      maxGen = Math.max(maxGen, best.gen);
      sumNoteFid += best.fid;
      fidNotes++;
    } else if (best.cls === 'small') small++;
    else if (best.cls === 'rep') rep++;
    else lit++;
    if (!bestCore) continue;
    if (bestCore.cls === 'struct') {
      coreStruct++;
      coreSumGen += bestCore.gen;
      coreMaxGen = Math.max(coreMaxGen, bestCore.gen);
      coreSumNoteFid += bestCore.fid;
      coreFidNotes++;
    } else if (bestCore.cls === 'small') coreSmall++;
    else coreRaw++;
  }

  const out = {
    notes: total,
    struct,
    small,
    rep,
    lit,
    shapes: derivedShapes.size,
    meanGen: struct ? roundTo(sumGen / struct, 2) : 0,
    maxGen,
    fidelity: fidNotes ? roundTo(sumNoteFid / fidNotes, 3) : 0,
  };
  if (hasCore) {
    out.coreStruct = coreStruct;
    out.coreSmall = coreSmall;
    out.coreRaw = coreRaw;
    out.coreShapes = coreDerivedShapes.size;
    out.coreMeanGen = coreStruct ? roundTo(coreSumGen / coreStruct, 2) : 0;
    out.coreMaxGen = coreMaxGen;
    out.coreFidelity = coreFidNotes ? roundTo(coreSumNoteFid / coreFidNotes, 3) : 0;
  }
  return out;
}

export function programMetrics(source, options = {}) {
  const trace = golden.crux_trace(source, frameOption(options));
  return reductionMetrics(trace, source, options);
}

golden.crux_reduction_metrics = reductionMetrics;
golden.crux_program_metrics = programMetrics;
