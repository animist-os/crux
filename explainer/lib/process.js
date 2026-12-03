// Process mode: phase and rotation music, where a short pattern is played
// against itself and a few expressions make the whole score.
//
// The program is evaluated once, with the trace. For every pip of every voice
// we know its time, its step, its place in the pattern (the index of the
// `pattern` definition it came through, modulo the pattern's length) and the
// named definition it was played as (from `refs`, outermost first). The player
// shows the program, one lane per voice, a dial with a pointer per voice at its
// place in the pattern, and the pattern as one bar of notation.
import { cruxTrace, traceFrames } from '../../src/fold/trace.js';
import { directive } from '../../tools/key-lane.js';

// Scales for #pitchRegime, in semitones above the tonic.
const MODES = {
  Major: [0, 2, 4, 5, 7, 9, 11], Ionian: [0, 2, 4, 5, 7, 9, 11],
  Dorian: [0, 2, 3, 5, 7, 9, 10], Phrygian: [0, 1, 3, 5, 7, 8, 10],
  Lydian: [0, 2, 4, 6, 7, 9, 11], Mixolydian: [0, 2, 4, 5, 7, 9, 10],
  Minor: [0, 2, 3, 5, 7, 8, 10], Aeolian: [0, 2, 3, 5, 7, 8, 10], Locrian: [0, 1, 3, 5, 6, 8, 10],
  HarmonicMinor: [0, 2, 3, 5, 7, 8, 11], MelodicMinor: [0, 2, 3, 5, 7, 9, 11],
};

/** The mode of the program, as semitones above the tonic. */
export function modeOf(program) {
  return MODES[(directive(program, 'pitchRegime') || 'Major').trim()] || MODES.Major;
}

/** MIDI pitch of a scale step. */
export function stepToMidi(step, tonic, mode) {
  const s = Math.round(step);
  return tonic + 12 * Math.floor(s / 7) + mode[((s % 7) + 7) % 7];
}

export function buildProcess(sb) {
  const program = sb.program;
  const tonic = Number(directive(program, 'tonic') ?? 60);
  const mode = modeOf(program);
  const q = /^(\d+)n$/.exec((directive(program, 'quanta') || '8n').trim());
  const perEighth = q ? 8 / Number(q[1]) : 1; // eighths per time unit
  const bpm = Number(directive(program, 'bpm') ?? 120);
  const eighth = sb.eighth ?? 30 / bpm;
  const res = cruxTrace(program);
  if (res.sections.length !== sb.voices.length) throw new Error(`The program has ${res.sections.length} voices; the storyboard names ${sb.voices.length}.`);

  // The pattern: its pips, from evaluating its name on its own.
  // (the definitions only: the program's own output lines and ! are left out)
  const defsOnly = program.split('\n').filter(l => /^\s*\/\//.test(l) || /^\s*[A-Za-z_]\w*\s*\??=/.test(l)).join('\n');
  const patternPips = cruxTrace(`${defsOnly}\n${sb.pattern}`).sections[0].values;
  const cycle = sb.cycle ?? patternPips.length;
  const pattern = patternPips.slice(0, cycle).map((p, i) => ({
    i, rest: p.tag === 'r', step: p.step, w: Math.abs(p.timeScale) * perEighth,
    midi: p.tag === 'r' ? null : stepToMidi(p.step, tonic, mode),
  }));

  const refs = sb.refs ?? [];
  const voices = res.sections.map((s, vi) => {
    let t = 0;
    const pips = s.values.map(p => {
      const frames = traceFrames(p);
      const pat = frames.find(f => f.kind === 'ref' && f.name === sb.pattern);
      const outer = frames.filter(f => f.kind === 'ref').reverse().find(f => refs.includes(f.name));
      const w = Math.abs(p.timeScale) * perEighth;
      const pip = {
        t, w, rest: p.tag === 'r', step: p.step,
        midi: p.tag === 'r' ? null : stepToMidi(p.step, tonic, mode),
        pos: pat ? pat.index % cycle : null, // place in the pattern
        as: outer ? outer.name : null,       // the definition it was played as
      };
      t += w;
      return pip;
    });
    return { ...sb.voices[vi], pips, length: t };
  });

  // Intro beats, then the music.
  const notesCount = voices.reduce((s, v) => s + v.pips.filter(p => !p.rest).length, 0);
  const fill = text => (text ?? '').replace('{notes}', notesCount.toLocaleString('en-US'));
  const beats = [];
  let t = 0;
  for (const b of sb.intro ?? []) {
    beats.push({ start: t, dur: b.dur ?? 1, hold: b.hold ?? 2, code: b.highlight ?? null, caption: fill(b.caption) });
    t += (b.dur ?? 1) + (b.hold ?? 2);
  }
  const musicStart = t + (sb.lead ?? 0.5);
  const length = Math.max(...voices.map(v => v.length));
  const events = [];
  voices.forEach((v, vi) => {
    for (const p of v.pips) {
      if (p.rest) continue;
      // soundShift moves the sound only (in semitones), not the notes
      events.push({ t: musicStart + p.t * eighth, midi: p.midi + (v.soundShift ?? 0), dur: p.w * eighth * 0.95, inst: v.instrument ?? 'organ', voice: vi, pan: v.pan ?? 0 });
    }
  });
  const duration = musicStart + length * eighth + (sb.tail ?? 2.5);
  // Pieces for capture.js to encode one file each: the intro beats, then the
  // music in pieces of about 20 seconds.
  const segments = beats.map((b, i) => ({ i, do: 'intro', start: b.start, end: b.start + b.dur + b.hold }));
  for (let s = segments.length ? segments[segments.length - 1].end : 0; s < duration - 1e-9; s += 20) {
    segments.push({ i: segments.length, do: 'music', start: s, end: Math.min(s + 20, duration) });
  }

  const codeLines = program.split('\n').filter(l => l.trim() && !/^\s*\/\//.test(l));

  return {
    mode: 'process', title: sb.title, size: sb.size ?? [1920, 1080], fps: sb.fps ?? 30,
    program, codeLines, pattern, cycle, voices, beats, segments, events, eighth, musicStart, length, duration,
    view: sb.viewEighths ?? 36, notesCount, refLabels: sb.refLabels ?? {}, dialLabels: sb.dialLabels ?? null,
    stepRange: sb.steps ?? null, captions: (sb.captions ?? []).map(c => ({ at: c.at, text: fill(c.text) })),
  };
}
