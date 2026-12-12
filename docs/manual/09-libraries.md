# Libraries

A library is a Crux file of definitions and comments (14.2). It can define operators, helpers, phrases and rhythms. A score loads it with a directive line, `// #import name`. Then the score can use its names as it uses its own.

```crux
// #import ornaments.crux
theme = [0, 2, 4, 5]
theme au           // =>
[2] turn           // =>
[0 | 2] trill      // =>
```

## ornaments.crux

Golden and the Crux bundles include one library, `ornaments.crux`. For the Node tools it is the file `examples/libraries/ornaments.crux`. Each ornament divides the time of the note that it decorates, so a phrase keeps its length. `[4] au` decorates one note, and `[0, 2, 4] au` a whole phrase.

| Name | Ornament |
|---|---|
| `au`, `al` | Appoggiatura from above, from below. Aliases of `appoggiatura_upper` and `appoggiatura_lower`. |
| `mordent_upper` | Up a step and back, then hold the note for half the time. |
| `mordent_lower` | Down a step and back, then hold the note for half the time. |
| `turn`, `turn_inverted` | Circle the note, starting above it or below it. |
| `trill` | Two alternations with the step above, then settle on the note. |

The definition of `turn`:

```crux quiet
turn = _ . [[1, 0, -1, 0]/]
```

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

**Golden and Cruxer.** Save a program of definitions in the program library, and put its exact name after `// #import`. A name can contain spaces. Give each library a unique name. Execute reads the saved programs again. A saved program named `ornaments.crux` takes precedence over the one that is included.

**Node.** `tools/run.js` and `runCruxFile` in `src/files.js` read the files. A relative path starts at the file that imports it. Imports stay inside the folder of the score, unless the option `root` names a wider one.

```js
import { runCruxFile } from './src/files.js';
const result = runCruxFile('examples/libraries/ornament-study.crux');
```

**Other hosts.** Crux reads the directive as a comment. Resolve the imports before parsing with `golden.crux_imports(score, libraries)`, where `libraries` is a `Map` from name to text, or a function that returns the text. Pass the bindings it gives as `seedEnv` to `crux_interp`, and to the trace, the warnings and the section queries. See `docs/user-libraries.md`.

```js
const libraries = new Map([['steps.crux', 'up = _ * [1]']]);
const score = '// #import steps.crux\n[4] up';
const seedEnv = golden.crux_imports(score, libraries);
golden.crux_interp(score, seedEnv);
golden.crux_trace(score, { seedEnv });
```
