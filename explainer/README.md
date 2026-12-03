# Crux explainer videos

Short videos that show a Crux program turning into standard notation. Each operator gets a motion: a copy lifts out, `^` squashes, `*` moves, a negative time scale flips, `~` rotates (the pip that wraps round arcs over the others), `.,` interleaves new pips, `\` drops pips, `@` nudges, and `@` with `/` splits a pip into parts. Lines join each pip to its note.

Videos so far:

| Video | What it shows |
|---|---|
| `videos/nug-578` | Bars 1 to 4 of the subject of BWV 578, built from nug |
| `videos/invention-1` | Bars 1 and 2 of Invention No. 1 (right hand). The tail is stretched by `* \|2` before it joins the head, and bar 2 is the subject sliced and moved up a fifth |
| `videos/invention-14` | The subject of Invention No. 14, bars 1 to 3. The turn is made fast by `\|\| [1/8]`, and `.j` sets durations in the middle of a derivation |
| `videos/lift-a-rhythm` | `T ^ [0]` lifts the rhythm off a line, and `.` puts it on new steps |
| `videos/bwv578-16` | BWV 578, bars 1 to 16, in assembly mode: three voices, figure by figure, copies flying from where they first appeared |
| `videos/piano-phase` | Reich, Piano Phase, in process mode: the whole piece from eight lines, with a dial showing piano 2 drifting ahead |
| `videos/clapping-music` | Reich, Clapping Music, in process mode: thirteen rotations of one pattern from three lines |

The motions are not drawn by hand. Each beat of a storyboard names a Crux expression. The Crux trace (`src/fold/trace.js`) says which root pip every output pip came from and what happened to it, and the player animates the difference between beats.

The plan is in `../docs/plans/explainer-video.md`.

## Use

```bash
cd crux && npm install            # ohm-js, yaml
cd explainer && npm install       # verovio, playwright-core

node build.js videos/nug-578      # out/nug-578/index.html, timeline.json, audio.wav
open out/nug-578/index.html       # scrub and play in a browser

node capture.js videos/nug-578                  # out/nug-578/nug-578.mp4
node capture.js videos/nug-578 --stills 14,40   # PNG stills at those times only
node capture.js videos/nug-578 --beat 4         # render beat 4 again, then join

npm test
```

`capture.js` needs ffmpeg and a Chromium. Set `CHROME` to a browser, for example `CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`, or run `npx playwright install chromium`. The `index.html` page loads `audio.wav` from its own folder; some browsers block that for `file://` pages, so serve the folder if Play is silent.

`out/` is not committed.

## Files

| File | What it does |
|---|---|
| `videos/<name>/storyboard.yaml` | The program, the score expression, the root mot and its copies, the beats |
| `lib/keyframes.js` | Storyboard to timeline: one snapshot per beat, the motion into it, the notes, the audio events |
| `lib/score.js` | Notes to MEI to SVG (Verovio). Spells notes from the scale step, so a raised seventh is a sharp |
| `lib/audio.js` | Audio events to WAV: a small additive organ with a short reverb |
| `player.js`, `player.css` | `render(t)` in the browser. Also a scrubber when not capturing |
| `build.js` | Writes the page, timeline and audio |
| `capture.js` | Playwright frames to one mp4 per beat, joined, then the audio added |

## Storyboard beats

| `do` | Fields | What it shows |
|---|---|---|
| `show` | `copy`, `expr` | The pips of `expr` appear |
| `score` | `bars` | The notation fades in. Bars after `bars` stay dim until a later `score` beat |
| `link` | `copy`, `tempo` | Lines grow from each pip of the copy to its note, and the notes sound, timed by the pips' own durations. With `tempo: true` they sound at the playback tempo (`eighth`), so a line with a rhythm is heard in it |
| `sound` | `copy` | Plays the slot's pips as they are, at the playback tempo, with each sounding pip lit. Use it before a rhythm step, to hear the line before and after |
| `copy` | `from`, `copy`, `expr` | A copy lifts off `from` and moves to its own place. With `expr`, the copy is that expression and its pips are taken in order from the slots in `from` (a list is allowed) |
| `apply` | `copy`, `expr` | The copy becomes `expr`. The motion comes from the trace |
| `round` | `copy` | Dashed outlines show the whole steps that fractional steps are played at |
| `keylane` | | Marks the notes the key lane inflects, and the pips they came from |
| `play` | | Plays the score in its rhythm, with the sounding pip and note lit |

Every beat can have `reveal` (the number of score bars shown at full strength from this beat on), `code` (the Crux line shown), `caption`, `dur` (seconds of motion), `hold` (seconds after it) and `view` (`all`, or `[from, to]` in time units: the plot zooms to it). Any beat can have `highlight`, a slot (or list of slots) whose pips glow during the motion. `copy` and `apply` beats can have `label`, the name shown over the slot (for example `nugb`, then `b`, then `br` in one slot).

Storyboard fields besides the beats: `program`, `score` (the expression shown as notation), `bars` (cut the score after this bar), `through` (references to look through when joining a note to its slot, such as `ar` and `a`), `root`, `copies` (the slots, left to right, with colours), `steps` (the rows of the plot), `view` (the time units shown at the start), `eighth` (seconds per eighth in playback), `scoreWidth`, `scoreDim` (opacity of bars not yet revealed, default 0.12) and `scoreSpacing` (Verovio's spacingLinear and spacingNonLinear).

## Assembly mode

For a longer passage, a storyboard with `mode: assembly` shows the music figure by figure instead of operator by operator. `lib/assembly.js` builds the timeline and `player-assembly.js` draws it.

- `programFile` (relative to the storyboard), `cut` (the program text from here on is dropped), `replace` (text substitutions, for example the tonic).
- `voices`: each with `name`, `lines` (definitions played one after another) and `clef` (`G` or `F`).
- `expand`: names to open up into their parts. A figure is one item of a voice line after this, such as `ar * -3` from `(subject, link) * -3`.
- `bars`: where the passage ends. A note across the end is cut short.
- `families` and `colors`: a colour per group of names (subject, countersubject, …). A copy takes the colour of what it copies; figures with no defined name are drawn in `literalColor`.
- `captions`: text for particular figures, keyed `"Voice: label"`. Other figures get a caption written from what they are: new, or a copy of an earlier figure moved by so many steps.
- `intro`, `eighth` (seconds per eighth while figures land), `playEighth` (the final playback), `viewEighths` (time shown across the plot), `playCode`, `playCaption`.

A figure is a copy when an earlier figure has the same pip lengths and rests and every step moved by the same amount. The latest such figure is the source. The plot has one lane per voice; pips sit at their real time. The score is one long system, three staves, panned so the time at the centre of the plot is over the same time in the score. Notes take their figure's colour once it has landed.

## Process mode

For phase and rotation music, where one pattern is played against itself, a storyboard with `mode: process` plays the whole program at its tempo. `lib/process.js` builds the timeline and `player-process.js` draws it: the program, with the line each voice is playing lit; a dial with the pattern around it and one pointer per voice; the pattern as one bar of notation; and a scrolling lane per voice.

- `program`: the Crux program, inline. `#bpm` sets the tempo; `#meter` the pattern's bar.
- `pattern`: the definition the dial shows. A pip's place on the dial is the index of the `pattern` it came through, read from the trace, modulo `cycle` (default: the pattern's length).
- `refs`: definitions a pip can be "played as", checked from the outside in (`pb` before `p`). `refLabels` adds text to the status line for each.
- `voices`: `name`, `color`, `instrument` (`piano`, `marimba`, `clap` or `organ`), `plays` (status text when a pip comes through none of `refs`), `soundShift` (semitones added to the sound only; for a clap it sets brightness) and `pan` (-1 left to 1 right).
- `intro`: beats before the music, with `highlight` (definition names to light, or `"*out"` for the voices' own lines) and `caption`. `{notes}` in a caption is the number of notes the program makes.
- `captions`: `{ at, text }` with `at` in eighths of music time. Under them, a second line says where voice 2 is against voice 1: in unison, in step so many notes ahead, or moving ahead.
- `dialLabels`, `keyFifths` (0 for no key signature), `viewEighths`, `scoreWidth`.

## Pip identity

A pip's key says where it came from: `2` is the root pip at index 2, `L-3` is a pip from a literal -3 (such as the `[-3]` in `nugb ., [-3]`), `L-3.2` is the third such pip in the slot, and `L-3.2/1` is the second part of that pip after an `@` entry split it. Keys are read from the trace, including the `from` record of split parts, so the same pip has the same key in every beat and in the score.

## Limits

- One voice. Notes must not cross a bar line. Written values from a thirty-second to a dotted whole note.
- Fractional steps are drawn where they are, and played and written at the nearest step (Golden's rounding: .5 goes down).
- Literal pips are keyed by their step and their order in the slot. An operator that reorders literal pips with the same step would mix up their keys.
- The `show`, `copy` and `apply` beats act on one copy at a time.
- Each `apply` beat should add one operator. Two operators in one beat animate as one motion.
