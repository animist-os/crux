# Golden directives {.new-page}

A directive is a comment line `// #name value`, on a line of its own. Crux reads it as a comment. Golden reads it as a setting each time the program runs. When a name appears twice, the later line wins. The Help page of the Crux panel lists all the directives.

## Time and pitch

| Directive | Meaning |
|---|---|
| `#bpm 140` | Tempo in beats per minute. |
| `#quanta 8n` | Duration of one time unit (here, an eighth note). |
| `#loop 8m` | Loop length in measures, or `auto`. A fixed loop is [the frame](#the-frame). |
| `#meter 3/4` | Meter for the key lane, the bars and the notation. |
| `#metricPattern 4 2 2` | Metric accents. Use `0 0 0` for none. |
| `#swing 0.3` | Global swing. |
| `#pitchRegime Major` | Named scale, or semitone list such as `0 2 3 7 9`. |
| `#tonic 2` | Tonic pitch class, 0–11. |
| `#keyLane 1 I, 7:3 V` | Key areas by bar (bar:beat). See `docs/crux-key-lane.md`. |
| `#tuning Harrison` | Tuning system. |

## Voices and sound

| Directive | Meaning |
|---|---|
| `#voice 2 FM Bell` | Voice 2 plays an FM synth (a species or a target name) with the preset Bell. Settings can follow: `volume 0.5`, `octave -1`. |
| `#voice * target` | Every voice plays the panel's picked target. N can be `*`, a range (`2-4`) or a list (`1,3`); a line for one voice wins. A name such as `Sampler-3` that does not exist yet is made. |
| `#instrument FM Bell` | Species and preset for the voices with no `#voice` line, from voice 2 on. `#instrument target` puts them on the panel's target. |
| `#preset Marimba` | Preset of the voice of the section that holds the line. |
| `#octave -1` | Octave offset of that voice. `#transposition` is in semitones. |
| `#volume 0.7` | Instrument level of that voice. |
| `#reverb` / `#delay` | Send levels, 0–1. `#delay2` and `#filterVerb` (also `#filtVerb`) are the same. |
| `#minDur 0.05` | Minimum note duration in seconds. |
| `#minVel 20` / `#maxVel 100` | Lower and upper velocity bounds, 1–127. |
| `#useDefaults` | Take unset values from `crux_defaults.crux`. |

## Loopers

| Directive | Meaning |
|---|---|
| `#looper a.wav, b.wav` | One file per looper, in order (Looper-1, Looper-2, ...). A file loads only when it differs from the file the looper has. |
| `#looperVolume 1.2, 0.8` | The volume of each looper, in the same order. |

## Notation and views

| Directive | Meaning |
|---|---|
| `#pianoRoll 900 180` | Width and height of the piano roll in pixels. |
| `#notation 900 120` | Width and height of the notation in pixels. |
| `#notationTransposition 2` | Semitones added to the score, key signature included. The sound does not change. |
| `#stavePerVoice true` | One staff for each section. Without it, voices that do not overlap or that stay apart share a staff. |
| `#clef treble, bass` | The clef of each staff: treble, bass, alto or tenor. One value sets all staves. |
| `#highlight true` | Only the gold notes (true), or only the moving line (false). |
| `#noviz` | Disable visuals. |

## Other

| Directive | Meaning |
|---|---|
| `#import ornaments.crux` | Load a [library](#libraries) of definitions, one per line. The Node tools read it too. |
| `#seed beef` | Run seed. |
| `#core A B / nug` | Levels and core for the stats, Fold and Mot views. |
| `#theme subject` | Definitions that the Fold view shows whole. |
| `#eval` | Evaluate the supplied JavaScript. |
| `#kaleidoscope` | Header of a program from the Kaleidoscope panel. Not read by the Crux panel. |
| `#tonicMidi`, `#keyFifths` | Written by the score import, with `#lens`, as a record. Not read. |
| `#scaleDeformation` | Removed. Ignored, with a warning. Use `#keyLane` or a custom `#pitchRegime`. |
