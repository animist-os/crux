# User libraries

A library is a Crux file with definitions and comments. It can define operators, aliases, phrases and rhythms.

Try the [ornament study](../examples/libraries/ornament-study.crux). The first eight beats give the plain phrase. The next eight add ornaments.

```sh
node tools/run.js examples/libraries/ornament-study.crux
```

## In a score

```crux
// #import ornaments.crux

theme = [0,2,4,5]
theme, theme au, theme al, [2] turn, [0|2] trill
```

[ornaments.crux](../examples/libraries/ornaments.crux) defines these ornaments. Each keeps the time of its note.

| Name | Ornament |
| --- | --- |
| `au`, `al` | Appoggiatura from above, from below. Short for `appoggiatura_upper` and `appoggiatura_lower`. |
| `grace_upper`, `grace_lower` | A quick note from above or below, then the note for three quarters of the time. |
| `mu`, `ml` | Mordent: up or down a step and back, then hold. Short for `mordent_upper` and `mordent_lower`. |
| `slide` | Up into the note from a third below. |
| `turn`, `turn_inverted` | Circle the note, starting above it or below it. |
| `turn_after` | Hold the note for half the time, then turn. |
| `trill` | Two alternations with the step above, then the note. |
| `trills n` | A trill of n alternations: `[0\|2] trills 4`. `trills 2` is `trill`. |
| `trill_upper` | A trill that starts on the step above. |
| `trill_turn` | A trill that ends with a turn below. |

The graces, `slide`, `turn_after`, `mu`, `ml` and the three trill variants are new in 15.2.

Put each import on its own line. Crux loads dependencies first, once per run. A later library can redefine a name. The score has the last word. Helpers follow the same late lookup rules as local definitions.

Keep voices, section separators and frame declarations in the score. Playback settings in libraries have no effect. A missing library or circular import stops the run.

## Rhythm helpers

```crux
// #import rhythm.crux

knock = <x, o, o, x>
[4, 2] . (knock hold |8), [4, 2] fold 1
```

[rhythm.crux](../examples/libraries/rhythm.crux) defines four helpers. They are new in 15.9.

| Call | Result |
| --- | --- |
| `R hold \|4` | The last act four times as long. A rest at the end gets longer too. |
| `R lean \|3` | The first act three times as long. |
| `X fold 1` | X, then X backward and one step up. |
| `T retime (<x \| 2>)` | The durations of T scaled by the rhythm. The attacks and the rests keep their places. Use only `x` in the rhythm. |

`hold` and `lean` scale an act. Without the pipe the right side is a pitch: `hold 4` moves the last note up by 4.

## Minimalist patterns

```crux
// #import minimalist.crux

cell = [0,4,2,5]
cell build, cell phase 2, cell lens 3, cell thin
```

[Minimalist](../examples/libraries/minimalist.crux) treats a rest as one position. The tables use a four-note cell A B C D.

| Call | Result |
| --- | --- |
| `cell lens 2` | AB BC CD |
| `cell lens -2` | CD BC AB |
| `cell lens_wrap 2` | AB BC CD DA |
| `cell phase 2` | ABCD ABCD BCDA BCDA CDAB CDAB DABC DABC |

`cell phase 2` plays each rotation twice. `cell pendulum` plays ABCDCB, so the ends sound once each as the pattern loops.

Change the length or density of the cell with these operators.

| Call | Result |
| --- | --- |
| `cell grow` | A AB ABC ABCD |
| `cell shed` | ABCD BCD CD D |
| `cell build` | A··· AB·· ABC· ABCD |
| `cell thin` | ABCD ABC· AB·· A··· |

Each dot marks a rest that keeps the original duration.

Use `cell lens 2` in place of `cell l [2]`. Each call takes one whole width. For several widths, write `cell lens 2, cell lens 3`.

Zero means one. A wide window stops at the cell length. Both lenses keep diads. Use `cell lens [3 | 1/2]` to halve the durations.

The [two-voice study](../examples/libraries/minimalist-study.crux) holds one part steady while the other shifts. Run it with `node tools/run.js examples/libraries/minimalist-study.crux`.

## Golden and Cruxer

Save a program of definitions in the program library. Put its exact name after `// #import`. Names can contain spaces. Give each library a unique name.

Execute reads the saved programs again, even with playback directives off. Loop playback uses the last run. Golden includes `ornaments.crux`, `minimalist.crux` and `rhythm.crux`. A saved program with the same name takes precedence.

## Node

Each relative path starts at the file that imports it. By default, imports stay inside the directory of the score. Set `root` to share a library across subdirectories.

```js
import { runCruxFile } from './src/files.js';
const result = runCruxFile('examples/libraries/ornament-study.crux');
```

## Other hosts

The grammar treats the directive as a comment. Resolve imports before parsing. Pass the same bindings to playback, trace, warnings and section queries.

```js
const libraries = new Map([['steps.crux', 'up = _ * [1]']]);
const score = '// #import steps.crux\n[4] up';
const seedEnv = golden.crux_imports(score, libraries);
golden.crux_interp(score, seedEnv);
golden.crux_trace(score, { seedEnv });
```

A bundle (`dist/crux.cjs`, `dist/crux.doh.js`) holds the included libraries as `golden.cruxExampleLibraries`, a Map from name to text. `golden.crux_has_imports(score)` says whether a score has an import line.

A host can also pass a synchronous function in place of the map. It takes the requested name and the importing file ID. Return the source text or `{ id, source }` with a stable ID. Pass `{ id, seedEnv }` as the third argument to supply the score ID and initial bindings.
