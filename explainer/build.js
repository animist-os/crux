#!/usr/bin/env node
// Build one explainer video's page, timeline and audio.
//
//   node build.js videos/nug-578            -> out/nug-578/{index.html, timeline.json, audio.wav}
//
// Open out/<name>/index.html in a browser to scrub through it. capture.js
// renders it to video.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';
import { buildTimeline } from './lib/keyframes.js';
import { buildAssembly } from './lib/assembly.js';
import { buildProcess } from './lib/process.js';
import { toSvg, keySignature, spell, toMeiStaves, meiToSvg } from './lib/score.js';
import { stepToMidi, modeOf } from './lib/process.js';
import { renderWav } from './lib/audio.js';
import { directive } from '../tools/key-lane.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LETTER = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SIGN = { '-1': '♭', 0: '', 1: '♯' };

/** Names of the scale steps on the pip plot, in the home key. */
function stepNames(program, steps) {
  const tonic = Number(directive(program, 'tonic') ?? 60);
  const minor = /minor|aeolian/i.test(directive(program, 'pitchRegime') || '');
  const { alters, tonicLetter } = keySignature(tonic, minor);
  const out = {};
  for (let s = steps[0]; s <= steps[1]; s++) {
    const L = ((tonicLetter + s) % 7 + 7) % 7;
    out[s] = LETTER[L] + SIGN[alters[L]];
  }
  return out;
}

export async function build(dir, outRoot = path.join(HERE, 'out')) {
  const name = path.basename(path.resolve(dir));
  const sb = YAML.parse(fs.readFileSync(path.join(dir, 'storyboard.yaml'), 'utf8'));
  const assembly = sb.mode === 'assembly', processMode = sb.mode === 'process';
  let tl, svg;
  if (processMode) {
    tl = buildProcess(sb);
    // The pattern as one bar for voice 1, and below it, for voice 2, the pattern
    // rotated by r places, for every r. The player shows the rotation voice 2 is
    // on, so each of its notes sits under the note voice 1 plays at that time.
    const tonic = Number((/^\s*\/\/\s*#tonic\s+(\S+)/m.exec(sb.program) || [])[1] ?? 60);
    const mode = modeOf(sb.program);
    const v2 = tl.voices[1];
    const first = v2 ? v2.pips.find(p => !p.rest && p.pos !== null) : null;
    const dy = first ? first.step - tl.pattern[first.pos].step : 0; // voice 2's transposition
    const staffNotes = (order, shift) => {
      let on = 0;
      return order.map((p, j) => {
        const step = p.step + shift;
        const nt = { i: j, onset: on, units: p.w, rest: p.rest, step, semitones: 0, midi: p.rest ? null : stepToMidi(step, tonic, mode) };
        on += p.w;
        return nt;
      });
    };
    const n = tl.cycle;
    const parts = [];
    for (let r = 0; r < (v2 ? n : 1); r++) {
      const staves = [{ clef: tl.voices[0].clef ?? 'G', notes: staffNotes(tl.pattern, 0) }];
      if (v2) staves.push({ clef: v2.clef ?? 'G', notes: staffNotes(tl.pattern.map((_, j) => tl.pattern[(j + r) % n]), dy) });
      const mei = toMeiStaves(staves, sb.program, { bars: 1, fifths: sb.keyFifths });
      const one = await meiToSvg(mei, { width: sb.scoreWidth ?? 800, scale: sb.scoreScale ?? 100, spacing: sb.scoreSpacing, staffSpacing: sb.staffSpacing ?? 4 });
      // ids made unique per rotation: r<r>v<voice>n<j>
      parts.push(`<div class="rot" data-r="${r}">${one.replace(/id="v(\d)n/g, `id="r${r}v$1n`)}</div>`);
    }
    svg = parts.join('');
  } else if (assembly) {
    tl = buildAssembly(sb, dir);
    const mei = toMeiStaves(tl.voices, tl.program, { bars: sb.bars });
    svg = await meiToSvg(mei, { width: sb.scoreWidth ?? 7000, scale: sb.scoreScale ?? 100, spacing: sb.scoreSpacing });
  } else {
    tl = buildTimeline(sb);
    tl.stepNames = stepNames(sb.program, tl.steps);
    tl.scoreWidth = sb.scoreWidth ?? 1500;
    tl.scoreDim = sb.scoreDim ?? 0.12;
    svg = await toSvg(tl.notes, sb.program, { width: tl.scoreWidth, scale: sb.scoreScale ?? 100, spacing: sb.scoreSpacing });
  }

  const out = path.join(outRoot, name);
  fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, 'timeline.json'), JSON.stringify(tl, null, 1));
  fs.writeFileSync(path.join(out, 'audio.wav'), renderWav(tl.events, tl.duration));

  const css = fs.readFileSync(path.join(HERE, 'player.css'), 'utf8');
  const js = fs.readFileSync(path.join(HERE, processMode ? 'player-process.js' : assembly ? 'player-assembly.js' : 'player.js'), 'utf8');
  const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>${tl.title ?? name}</title>
<style>${css}</style></head>
<body class="mode-${tl.mode ?? 'detail'}">
<div id="stage"><div id="score">${svg}</div><svg id="overlay" xmlns="http://www.w3.org/2000/svg"></svg></div>
<div id="ui"><button>Play</button><input type="range" min="0" value="0"><span></span></div>
<audio id="audio" src="audio.wav" preload="auto"></audio>
<script>window.TIMELINE = ${JSON.stringify(tl)};</script>
<script>${js}</script>
</body></html>`;
  fs.writeFileSync(path.join(out, 'index.html'), html);
  return { out, timeline: tl };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir) { console.error('usage: node build.js videos/<name>'); process.exit(1); }
  const { out, timeline } = await build(dir);
  const nNotes = timeline.notes ? timeline.notes.length : timeline.notesCount ?? timeline.voices.reduce((s, v) => s + v.notes.filter(n => !n.rest).length, 0);
  console.log(`${out}: ${timeline.beats.length} beats, ${timeline.duration.toFixed(1)} s, ${nNotes} notes`);
}
