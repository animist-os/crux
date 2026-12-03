# Crux explainer videos

Status: built (2026-12-02), in `crux/explainer/`. The first video now covers bars 1–4 of BWV 578 (`br` for bar 3, `nugc` for bar 4). See `explainer/README.md` for use.

## Goal

Make short stand-alone videos that show a Crux program turning into standard notation. Each operator gets a visible motion. The first video covers `nug` and the two copies made from it at the start of the BWV 578 subject. Later videos can add operators and longer passages without new choreography code.

## Decisions

- Mots before the rhythm step are shown with all pips the same length. The rhythm is not applied to them.
- Lines connect each pip to its note in the score. The pips and notes do not line up in x, so the lines carry the mapping.
- The animation is derived from the Crux trace (`src/fold/trace.js`), which runs outside Golden. It is not choreographed by hand.
- The code lives in `crux/explainer/` with its own `package.json`. Crux itself gets no new dependencies.
- Rendered frames, audio and video files are not committed.

## First video: storyboard

The program:

```
// #pitchRegime Minor
// #tonic 55
// #keyLane 1 i~
nug = [0,4,2,1]
nug_squashed = nug ^ 1/2 @[@3 * [-1/2]]
nug_turned = (nug \1) * -3 | -1
a = nug, nug_squashed, nug_turned
```

Beats:

1. `nug` alone: four equal pips on a scale-step grid.
2. Bars 1–2 appear below. Lines join the nug pips to notes 1–4 (G D B♭ A).
3. A copy of nug slides right. `^ 1/2` squashes it in y toward step 0, giving `[0,2,1,½]`. The last pip sits between two lines. `@3` nudges it to 0. Lines join the copy to notes 5–8 (G B♭ A G).
4. A third copy slides right. `\1` fades out its last pip. `* -3` moves it down three steps. `| -1` mirrors it in time, giving `[-1,1,-3]`. Lines join it to notes 9–11 (F♯ A D).
5. The F♯ is marked as coming from the key lane (`i~`), not from the pips.

## Pipeline

```
storyboard.yaml ──> keyframes (Node) ──> render(t) page ──> Playwright frames ──> ffmpeg ──> mp4
       │                  │                    ▲
   .crux program     crux trace          Verovio SVG (note IDs)
                     + key lane          from src/score/musicxml.js
```

### 1. Storyboard

A YAML file per video. It holds the program, the list of beats, durations and caption text. Each beat names a Crux expression to show (for example `nug ^ 1/2` before `@`), and which copy it acts on. It does not describe how an operator looks.

### 2. Keyframes

A Node tool evaluates each beat's expression with `cruxTrace` and writes one JSON keyframe per beat. A keyframe lists every pip with an identity, its step, onset and length, and its note index in the final score (if any).

Pip identity across beats is (copy id, literal index). The copy id comes from the storyboard. The literal index is read from the innermost `lit` / `ref` frame. The trace confirms this works for all three copies: every output pip of `a` resolves to `nug[i]`, and the op frames say what happened to it (`^`, `@` with `out`, `\` kept, `*` reversed, `.`).

Exact operators (such as `^`) carry no `out` value in the trace. Their intermediate values come from evaluating the beat's own expression, which is why the storyboard names one expression per beat.

### 3. Operator verbs

A small table maps each operator to a motion between two keyframes:

| Operator | Motion |
|---|---|
| `,` | copy, slide right |
| `^` | scale y about step 0 |
| `*` (step) | move in y |
| negative timescale | mirror in time |
| `\` | fade out dropped pips |
| `@` | local move of the targeted pips |
| `.` | stretch in x (later videos) |

Adding an operator means adding a verb.

### 4. Notation

Export the evaluated program through `src/score/musicxml.js`, with the tonic and key lane applied (`tools/key-lane.js`). Render with Verovio (WASM). Its SVG gives each note an ID and a position, which gives the end points for the pip-to-note lines. Check the result against a reference score of bars 1–2.

### 5. Renderer

One self-contained page with a pure `render(t)` function that draws the pip plot (top) and the score (bottom) as SVG. In a browser it is a scrubber for timing work. For output, a Playwright script steps `t` at 30 fps, takes a JPEG of each frame and pipes them to ffmpeg, one file per scene, joined with the concat demuxer.

### 6. Audio

MIDI from the same evaluation, rendered with an organ sound. The beats play the notes they show. Timing comes from the storyboard, so picture and sound stay in sync.

## PR sequence

- [x] 1. `explainer/lib/keyframes.js` and tests: storyboard in, timeline JSON out, for the first video.
- [x] 2. Render page: pip plot and the verbs for `,`, `^`, `@`, `\`, `*`, reversal. Scrubber.
- [x] 3. Notation: MEI with the key lane, Verovio SVG, pip-to-note lines, key-lane marker. (Crux has no MusicXML writer, so the explainer writes MEI itself.)
- [x] 4. Capture: Playwright frames, ffmpeg, audio track (a small additive organ in `lib/audio.js`).
- [x] 5. First video (bars 1–2) reviewed by Andy.
- [x] 6. Bars 3–4: keys for literal and split pips, split / rotate / interleave motions, zoom out, sixteenths in the notation, `nug ^ (0.49)` with rounded steps (the key lane now rounds as Golden does).
- [x] 7. Bars 1–4 reviewed by Andy.
- [x] 8. More videos from the library (2026-12-02): Invention 1 bars 1–2, Invention 14 subject, Lift a Rhythm. Engine: keys for repeated uses of a name (`~n`, from the trace's `use`), copies from several slots, width tweens (rhythm steps), quanta other than 8n, rests, slot widths, `highlight`.
- [x] 9. Those three reviewed by Andy. Lift a Rhythm changed: T and M are heard at tempo, M is heard before `. R`.
- [x] 10. Assembly mode (2026-12-02): BWV 578 bars 1–16, three voices, figure by figure. Figures come from the voice lines split at top-level commas; copies are found from the pip data. Score with several staves, ties across bar lines, panning with the plot.
- [x] 11. BWV 578 bars 1–16 reviewed by Andy.
- [x] 12. Process mode (2026-12-02): Reich, Piano Phase and Clapping Music. Pattern positions from the trace, a phase dial, piano and clap sounds.
- [ ] 13. Piano Phase and Clapping Music reviewed by Andy.

## Choices made in the first version

- Audio: a synthesized organ. A sample library can replace it later by rendering the same events.
- 1920×1080, 30 fps. Captions and the Crux line are drawn in the frame. No voice-over.
- The score appears at its own beat, after nug is shown.
- The video ends by playing the score in Bach's rhythm with each sounding pip and note lit. The pips stay at equal durations; the rhythm is not animated onto them.
- The score uses tonic 67 (G4), where the subject is written. `examples/bach-bwv578.keylane.crux` uses 55.
- `nug_squashed = nug ^ (0.49)` (Andy, 2026-12-02), in place of `nug ^ 1/2 @[@3 * [-1/2]]`. The steps 1.96, 0.98, 0.49 are played at 2, 1, 0.
- The four-bar score ends with the first two sixteenths of `d`. They are shown but not built in this video.

## Candidates for later videos

From the crux_programs library (2026-12-02 survey of 200 programs). Each needs one voice, a short derivation from one root, and operators the player has a motion for.

- Invention 1, bars 3–6: the sequences E, (S \ 1) * 4 and the inverted forms (F = G m 0). Mirror (`m`) has no motion of its own yet; it shows as a move.
- Invention 14, bars 4–8: episodes built from the turn (U, W, V, Q).
- Invention 2 in C minor: a canon at the octave. Needs a second voice on the plot.
- Lil Fugue2: the full subject of BWV 578 through `d`.
- Tutorials with rhythm as material: Stretch a Mot (`||`), Retrograde via * (a pip with time scale -1), Apply a Rhythm (`.j`), Duration Combinations.
- Arioso: rhythm in the cell, carried by a sequence `* [0,-1]`. The tail is a literal list, so less to show.
