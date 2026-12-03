// Notes -> MEI -> SVG (Verovio). Each note gets the id `n<i>`, so the player
// can find its notehead and draw a line to it.
//
// Spelling: a note's letter comes from its scale step counted from the tonic
// letter, and its accidental from the difference to the natural note. So a
// raised seventh in G minor is F sharp, not G flat. Supports single-voice
// programs whose notes do not cross a bar line, in meters with a quarter or
// eighth beat.
import { directive } from '../../tools/key-lane.js';

const LETTERS = ['c', 'd', 'e', 'f', 'g', 'a', 'b'];
const NATURAL = [0, 2, 4, 5, 7, 9, 11];
// Tonic spelling by pitch class: [letter index, alter]. Minor keys lean flat except F#, C#, G#.
const TONIC_MINOR = { 0: [0, 0], 1: [0, 1], 2: [1, 0], 3: [2, -1], 4: [2, 0], 5: [3, 0], 6: [3, 1], 7: [4, 0], 8: [4, 1], 9: [5, 0], 10: [6, -1], 11: [6, 0] };
const TONIC_MAJOR = { 0: [0, 0], 1: [1, -1], 2: [1, 0], 3: [2, -1], 4: [2, 0], 5: [3, 0], 6: [3, 1], 7: [4, 0], 8: [5, -1], 9: [5, 0], 10: [6, -1], 11: [6, 0] };
const SHARP_ORDER = [3, 0, 4, 1, 5, 2, 6]; // F C G D A E B
const FLAT_ORDER = [6, 2, 5, 1, 4, 0, 3];  // B E A D G C F

/** Key signature in fifths, and the alter of each letter under it. */
export function keySignature(tonicMidi, minor) {
  const [li, alter] = (minor ? TONIC_MINOR : TONIC_MAJOR)[((tonicMidi % 12) + 12) % 12];
  // Fifths of the major key with the same signature.
  const majorPc = ((NATURAL[li] + alter + (minor ? 3 : 0)) % 12 + 12) % 12;
  const FIFTHS = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 5: -1, 10: -2, 3: -3, 8: -4, 1: -5 };
  const fifths = FIFTHS[majorPc];
  const alters = [0, 0, 0, 0, 0, 0, 0];
  if (fifths > 0) SHARP_ORDER.slice(0, fifths).forEach(l => { alters[l] = 1; });
  if (fifths < 0) FLAT_ORDER.slice(0, -fifths).forEach(l => { alters[l] = -1; });
  return { fifths, alters, tonicLetter: li };
}

/** Letter, octave and alter of a note, from its scale step and MIDI pitch. */
export function spell(note, tonicMidi, tonicLetter) {
  const tonicOct = Math.floor(tonicMidi / 12) - 1;
  const L = tonicLetter + Math.round(note.step);
  const letter = ((L % 7) + 7) % 7;
  const oct = tonicOct + Math.floor(L / 7);
  const natural = 12 * (oct + 1) + NATURAL[letter];
  return { letter, oct, alter: note.midi - natural };
}

// Written value and dots for a length in eighths.
const DUR = { 0.25: ['32', 0], 0.5: ['16', 0], 0.75: ['16', 1], 1: ['8', 0], 1.5: ['8', 1], 2: ['4', 0], 3: ['4', 1], 4: ['2', 0], 6: ['2', 1], 7: ['2', 2], 8: ['1', 0], 12: ['1', 1] };
const ACC = { '-2': 'ff', '-1': 'f', 0: 'n', 1: 's', 2: 'x' };

/** MEI for the notes. units are eighth notes. */
export function toMei(notes, program, opts = {}) {
  const tonic = Number(directive(program, 'tonic') ?? 60);
  const regime = (directive(program, 'pitchRegime') || '').trim();
  const minor = /minor|aeolian/i.test(regime);
  let { fifths, alters, tonicLetter } = keySignature(tonic, minor);
  if (opts.fifths === 0) { fifths = 0; alters = [0, 0, 0, 0, 0, 0, 0]; }
  const [beats, unit] = (directive(program, 'meter') || '4/4').split('/').map(Number);
  const barUnits = beats * (8 / unit);
  const beamUnits = unit === 8 ? 3 : 4;

  const bars = [];
  for (const n of notes) {
    const bar = Math.floor(n.onset / barUnits + 1e-9);
    if (Math.floor((n.onset + n.units) / barUnits - 1e-9) !== bar) throw new Error(`Note ${n.i} crosses a bar line.`);
    (bars[bar] ??= []).push(n);
  }

  const layer = list => {
    // Beam by half bar, or by beat when the bar has notes shorter than an eighth.
    const short = list.some(n => n.units < 1);
    const group = short ? (unit === 8 ? 3 : 2) : beamUnits;
    const state = new Map(); // letter+oct -> alter shown in this bar
    let out = '', beam = [];
    const flush = () => {
      if (beam.length > 1) out += `<beam>${beam.join('')}</beam>`;
      else out += beam.join('');
      beam = [];
    };
    let beamGroup = -1;
    for (const n of list) {
      const d = DUR[n.units];
      if (!d) throw new Error(`Note ${n.i}: no written value for ${n.units} eighths.`);
      const dots = d[1] ? ` dots="${d[1]}"` : '';
      let el;
      if (n.rest) el = `<rest xml:id="n${n.i}" dur="${d[0]}"${dots}/>`;
      else {
        const { letter, oct, alter } = spell(n, tonic, tonicLetter);
        const k = `${letter}${oct}`;
        const current = state.has(k) ? state.get(k) : alters[letter];
        const acc = alter !== current ? ` accid="${ACC[alter]}"` : '';
        state.set(k, alter);
        const ges = alter ? ` accid.ges="${ACC[alter]}"` : '';
        el = `<note xml:id="n${n.i}" pname="${LETTERS[letter]}" oct="${oct}" dur="${d[0]}"${dots}${acc}${acc ? '' : ges}/>`;
      }
      const g = Math.floor((n.onset % barUnits) / group + 1e-9);
      if (n.units < 2 && !n.rest) {
        if (g !== beamGroup) flush();
        beamGroup = g;
        beam.push(el);
      } else {
        flush();
        beamGroup = -1;
        out += el;
      }
    }
    flush();
    return out;
  };

  const sig = fifths > 0 ? `${fifths}s` : fifths < 0 ? `${-fifths}f` : '0';
  const measures = bars.map((list, i) => `<measure n="${i + 1}"><staff n="1"><layer n="1">${layer(list)}</layer></staff></measure>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.0">
<meiHead><fileDesc><titleStmt><title/></titleStmt><pubStmt/></fileDesc></meiHead>
<music><body><mdiv><score>
<scoreDef meter.count="${beats}" meter.unit="${unit}" key.sig="${sig}">
<staffGrp><staffDef n="1" lines="5" clef.shape="G" clef.line="2"/></staffGrp>
</scoreDef>
<section>${measures}</section>
</score></mdiv></body></music></mei>`;
}

/** SVG for the notes. Loads Verovio on first use. */
export async function toSvg(notes, program, { width = 1500, scale = 100, spacing, fifths } = {}) {
  const [{ default: createVerovioModule }, { VerovioToolkit }] = await Promise.all([
    import('verovio/wasm'), import('verovio/esm'),
  ]);
  const tk = new VerovioToolkit(await createVerovioModule());
  tk.setOptions({
    pageWidth: Math.round(width * 100 / scale), scale, adjustPageHeight: true, breaks: 'none',
    header: 'none', footer: 'none', svgViewBox: true, svgRemoveXlink: true,
    pageMarginLeft: 20, pageMarginRight: 20, pageMarginTop: 20, pageMarginBottom: 20,
    // Tighter spacing gives a larger staff once the SVG is fitted to the width.
    ...(spacing ? { spacingLinear: spacing[0], spacingNonLinear: spacing[1] } : {}),
  });
  if (!tk.loadData(toMei(notes, program, { fifths }))) throw new Error('Verovio could not read the MEI.');
  return tk.renderToSVG(1);
}

// ---- several staves, for assembly mode ----

// Written values in eighths, longest first, with dots.
const VALUES = [[8, '1', 0], [6, '2', 1], [4, '2', 0], [3, '4', 1], [2, '4', 0], [1.5, '8', 1], [1, '8', 0], [0.75, '16', 1], [0.5, '16', 0], [0.25, '32', 0]];

/** Split a length starting at `pos` in a bar into written values that sit on the beat grid. */
function pieces(pos, len) {
  const out = [];
  while (len > 1e-9) {
    const v = VALUES.find(([u, , dots]) => {
      if (u > len + 1e-9) return false;
      const grid = dots ? u / 3 : u; // a dotted value may start on its third
      return Math.abs(pos / grid - Math.round(pos / grid)) < 1e-9;
    }) || VALUES[VALUES.length - 1];
    out.push(v);
    pos += v[0];
    len -= v[0];
  }
  return out;
}

/**
 * MEI for several voices, one staff each, for `bars` bars. Notes that cross a
 * bar line are split and tied. Each note's first written part has the id
 * `v<voice>n<index>`. clefs: 'G' or 'F' per voice.
 */
export function toMeiStaves(voices, program, { bars, fifths: forceFifths } = {}) {
  const tonic = Number(directive(program, 'tonic') ?? 60);
  const minor = /minor|aeolian/i.test((directive(program, 'pitchRegime') || '').trim());
  let { fifths, alters, tonicLetter } = keySignature(tonic, minor);
  if (forceFifths === 0) { fifths = 0; alters = [0, 0, 0, 0, 0, 0, 0]; }
  const [beats, unit] = (directive(program, 'meter') || '4/4').split('/').map(Number);
  const barUnits = beats * (8 / unit);
  const sig = fifths > 0 ? `${fifths}s` : fifths < 0 ? `${-fifths}f` : '0';

  // Per voice, per bar: written events { id, rest, letter, oct, alter, dur, dots, tie, start }
  const written = voices.map((v, vi) => {
    const perBar = Array.from({ length: bars }, () => []);
    for (const n of v.notes) {
      let pos = n.onset, left = n.units, part = 0;
      const sp = n.rest ? null : spell(n, tonic, tonicLetter);
      const all = [];
      while (left > 1e-9) {
        const bar = Math.floor(pos / barUnits + 1e-9);
        if (bar >= bars) break;
        const inBar = pos - bar * barUnits;
        const room = Math.min(left, barUnits - inBar);
        for (const [u, dur, dots] of pieces(inBar, room)) {
          all.push({ bar, start: pos - bar * barUnits, u, dur, dots, id: part === 0 ? `v${vi}n${n.i}` : `v${vi}n${n.i}p${part}` });
          part++;
          pos += u;
        }
        left -= room;
      }
      all.forEach((w, k) => {
        if (!n.rest && all.length > 1) w.tie = k === 0 ? 'i' : k === all.length - 1 ? 't' : 'm';
        perBar[w.bar].push({ ...w, rest: n.rest, sp });
      });
    }
    return perBar;
  });

  const layerXml = list => {
    if (list.every(w => w.rest) && Math.abs(list.reduce((s, w) => s + w.u, 0) - barUnits) < 1e-9) return '<mRest/>';
    const short = list.some(w => w.u < 1);
    const group = short ? (unit === 8 ? 3 : 2) : (unit === 8 ? 3 : 4);
    const state = new Map();
    let out = '', beam = [], beamGroup = -1;
    const flush = () => { out += beam.length > 1 ? `<beam>${beam.join('')}</beam>` : beam.join(''); beam = []; };
    for (const w of list) {
      const dots = w.dots ? ` dots="${w.dots}"` : '';
      let el;
      if (w.rest) el = `<rest xml:id="${w.id}" dur="${w.dur}"${dots}/>`;
      else {
        const { letter, oct, alter } = w.sp;
        const k = `${letter}${oct}`;
        const current = state.has(k) ? state.get(k) : alters[letter];
        const acc = alter !== current && !(w.tie === 'm' || w.tie === 't') ? ` accid="${ACC[alter]}"` : '';
        state.set(k, alter);
        const ges = alter && !acc ? ` accid.ges="${ACC[alter]}"` : '';
        const tie = w.tie ? ` tie="${w.tie}"` : '';
        el = `<note xml:id="${w.id}" pname="${LETTERS[letter]}" oct="${oct}" dur="${w.dur}"${dots}${acc}${ges}${tie}/>`;
      }
      const g = Math.floor(w.start / group + 1e-9);
      if (w.u < 2 && !w.rest) {
        if (g !== beamGroup) flush();
        beamGroup = g;
        beam.push(el);
      } else {
        flush();
        beamGroup = -1;
        out += el;
      }
    }
    flush();
    return out;
  };

  // clefs: G (treble), G8 (treble, an octave lower), F (bass)
  const staffDefs = voices.map((v, vi) => v.clef === 'F'
    ? `<staffDef n="${vi + 1}" lines="5" clef.shape="F" clef.line="4"/>`
    : v.clef === 'G8'
      ? `<staffDef n="${vi + 1}" lines="5" clef.shape="G" clef.line="2" clef.dis="8" clef.dis.place="below"/>`
      : `<staffDef n="${vi + 1}" lines="5" clef.shape="G" clef.line="2"/>`).join('');
  let measures = '';
  for (let b = 0; b < bars; b++) {
    measures += `<measure n="${b + 1}">${voices.map((v, vi) => `<staff n="${vi + 1}"><layer n="1">${layerXml(written[vi][b])}</layer></staff>`).join('')}</measure>`;
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<mei xmlns="http://www.music-encoding.org/ns/mei" meiversion="5.0">
<meiHead><fileDesc><titleStmt><title/></titleStmt><pubStmt/></fileDesc></meiHead>
<music><body><mdiv><score>
<scoreDef meter.count="${beats}" meter.unit="${unit}" key.sig="${sig}">
<staffGrp symbol="brace" bar.thru="false">${staffDefs}</staffGrp>
</scoreDef>
<section>${measures}</section>
</score></mdiv></body></music></mei>`;
}

/** SVG for MEI text, one long system. */
export async function meiToSvg(mei, { width = 6000, scale = 100, spacing, staffSpacing } = {}) {
  const [{ default: createVerovioModule }, { VerovioToolkit }] = await Promise.all([
    import('verovio/wasm'), import('verovio/esm'),
  ]);
  const tk = new VerovioToolkit(await createVerovioModule());
  tk.setOptions({
    pageWidth: Math.round(width * 100 / scale), scale, adjustPageHeight: true, breaks: 'none',
    header: 'none', footer: 'none', svgViewBox: true, svgRemoveXlink: true,
    pageMarginLeft: 20, pageMarginRight: 20, pageMarginTop: 20, pageMarginBottom: 20,
    ...(spacing ? { spacingLinear: spacing[0], spacingNonLinear: spacing[1] } : {}),
    ...(staffSpacing !== undefined ? { spacingStaff: staffSpacing } : {}),
  });
  if (!tk.loadData(mei)) throw new Error('Verovio could not read the MEI.');
  return tk.renderToSVG(1);
}
