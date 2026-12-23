# Libraries {.new-page}

A library is a Crux file of definitions and comments (14.2). It can define operators, helpers, phrases and rhythms. A score loads it with a directive line, `// #import name`. Then the score can use its names as it uses its own.

```crux
// #import ornaments.crux
theme = [0, 2, 4, 5]
theme au           // =>
[2] turn           // =>
[0 | 2] trill      // =>
```

## ornaments.crux

Golden and the Crux bundles include three libraries, `ornaments.crux`, `minimalist.crux` and `rhythm.crux`. For the Node tools they are the files in `examples/libraries/`. Each ornament divides the time of the note that it decorates, so a phrase keeps its length. `[4] au` decorates one note, and `[0, 2, 4] au` a whole phrase.

| Name | Ornament |
|---|---|
| `au`, `al` | Appoggiatura from above, from below. Aliases of `appoggiatura_upper` and `appoggiatura_lower`. |
| `grace_upper`, `grace_lower` | A quick note from above or below, then the note for three quarters of the time. |
| `mordent_upper`, `mordent_lower` | Up or down a step and back, then hold the note for half the time. Short names: `mu`, `ml`. |
| `slide` | Up into the note from a third below. |
| `turn`, `turn_inverted` | Circle the note, starting above it or below it. |
| `turn_after` | Hold the note for half the time, then turn. |
| `trill` | Two alternations with the step above, then settle on the note. |
| `trills n` | A trill of `n` alternations: `[0 \| 2] trills 4`. |
| `trill_upper`, `trill_turn` | A trill that starts on the step above. A trill that ends with a turn below. |

The definition of `turn`:

```crux quiet
turn = _ . [[1, 0, -1, 0]/]
```

## rhythm.crux {#rhythm-crux}

`rhythm.crux` holds four helpers for rhythms. `hold` and `lean` scale the last or the first act; pass the time with its pipe. `fold` plays a phrase and then the phrase backward. `retime` scales the durations of a joined mot and keeps its attacks and rests.

```crux rows
// #import rhythm.crux
knock = <x, o, o, x>
---
[4, 2] . (knock hold |4)
[4, 2] lean |3
[4, 2] fold 1
([4] . <x, o, r>) retime (<x | 2>)
```

## minimalist.crux {#minimalist-crux}

`minimalist.crux` holds operators for pattern music (15.1): windows, step phasing, and cells that grow or thin out. Each works on any cell, and a rest in the cell is one position.

```crux rows
// #import minimalist.crux
cell = [0, 4, 2, 5]
---
cell lens 2
cell lens -2
cell lens_wrap 2
cell phase 1
cell pendulum
cell grow
cell shed
cell build
cell thin
```

| Name | Pattern, for the cell A B C D |
|---|---|
| `lens n` | The windows of `n` pips: AB BC CD. A negative `n` gives them from the other end: CD BC AB. |
| `lens_wrap n` | A window from each pip, past the end to the start: AB BC CD DA. |
| `phase n` | Each rotation `n` times, then one pip to the left. `phase 1` is ABCD BCDA CDAB DABC. |
| `pendulum` | Out and back, with each end once: ABCDCB. |
| `grow`, `shed` | A longer cell at each pass (A AB ABC ABCD), or a shorter one (ABCD BCD CD D). |
| `build`, `thin` | The cell keeps its length. Each pass shows one more position, or one less. The others are rests. |

`cell lens 2` is the old lens, `cell l [2]`. A width of 0 is 1, and a width above the count of the cell is the count. Both lenses keep diads and rests. The time of the width multiplies the durations: `cell lens [3 | 1/2]` plays the windows twice as fast. For two widths, write two calls: `cell lens 2, cell lens 3`.

The study `examples/libraries/minimalist-study.crux` has two voices of twelve bars: one changes while the other holds the cell.

## Rules

Put each import on its own line. A library can import other libraries. Crux loads the imports of a library first, and each library once in a run. A later library can redefine a name, and the score has the last word:

```crux
// #import ornaments.crux
au = _ * [0, 7]
[0] au      // =>
```

Names in a library follow the same late lookup as local definitions. A library holds only definitions and comments: a voice or a `!` line in it is an error. Keep voices, `!` lines and the frame declaration in the score. Directives in a library have no effect. A missing library or a circular import stops the run, with an error that gives the line of the import:

```crux error
// #import missing.crux
[0]
```

## Hosts

**Golden and Cruxer.** Save a program of definitions in the program library, and put its exact name after `// #import`. A name can contain spaces. Give each library a unique name. Execute reads the saved programs again. A saved program with the name of an included library takes precedence over it. Show libraries, in the menu of the Crux panel, opens an editor for each library that the program imports.

**Node.** `tools/run.js` and `runCruxFile` in `src/files.js` read the files. A relative path starts at the file that imports it. Imports stay inside the folder of the score, unless the option `root` names a wider one.

```js
import { runCruxFile } from './src/files.js';
const result = runCruxFile('examples/libraries/ornament-study.crux');
```

**Other hosts.** Crux reads the directive as a comment. Resolve the imports before parsing with `golden.crux_imports(score, libraries)`, where `libraries` is a `Map` from name to text, or a function that returns the text. Pass the bindings it gives as `seedEnv` to `crux_interp`, and to the trace, the warnings and the section queries. The bundles hold the included libraries as `golden.cruxExampleLibraries`, a `Map` from name to text. See `docs/user-libraries.md`.

```js
const libraries = new Map([['steps.crux', 'up = _ * [1]']]);
const score = '// #import steps.crux\n[4] up';
const seedEnv = golden.crux_imports(score, libraries);
golden.crux_interp(score, seedEnv);
golden.crux_trace(score, { seedEnv });
```
