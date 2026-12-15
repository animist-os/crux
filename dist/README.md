# Crux distribution bundles

`node build.js` (or `npm run build`) writes these files from `src/`. Do not edit them.

## Files

| File | What it is |
|---|---|
| `crux.cjs` | The CommonJS bundle, about 500 KB. It needs `ohm-js` (`require('ohm-js')`). |
| `crux.doh.js` | The same source for Doh: `ohm` and `golden` come from the `Doh.Module` callback. Inside disrupterbox the build also writes it to `modules/golden/crux.js`. |
| `crux-scripter.js` | One script for the Scripter MIDI FX of Logic: a Crux program, `ohm-js`, `crux.cjs` and the player in `scripter/`. `npm run build:scripter` writes it from `crux.cjs`, so run `npm run build` first. |

Each of the first two bundles holds the grammar, the interpreter, the decomposition, the trace and fold (`src/fold/`), and the two included libraries (`examples/libraries/ornaments.crux` and `minimalist.crux`).

## Usage

```javascript
const golden = require('./dist/crux.cjs');   // needs ohm-js

const result = golden.crux_interp('[0, 1, 2] * [3]');
console.log(String(result.sections[0]));     // [3, 4, 5]
```

A program that imports a library:

```javascript
const source = '// #import ornaments.crux\n[0, 2] turn';
const seedEnv = golden.crux_imports(source, golden.cruxExampleLibraries);
const result = golden.crux_interp(source, seedEnv);
```

## Version

- `golden.cruxVersion` is the version in `package.json`.
- `golden.cruxSourceHash` is a short hash of the source of the bundle, and `golden.cruxBuiltAt` the time of the build.
- `node build.js --version` prints the version and the hash of the checkout. `node build.js --check` writes nothing, and fails when a bundle does not match the source.

## The API

The main functions on `golden`. `docs/crux-agent-guide.md` (1.7 and 1.8) describes them.

- `crux_interp(source, seedEnv, options)`: parse and run. `parse(source)` only parses.
- `crux_env(source, seedEnv)`: the bindings of a source, for a prelude.
- `crux_has_imports(source)`, `crux_imports(source, libraries)`, `cruxExampleLibraries`: libraries.
- `CruxWarnings(source)`, `CruxSectionRanges(source)`, `CruxProgramInfo(source)`: queries with no run.
- `crux_trace`, `crux_trace_frames`, `crux_trace_paths`: where each note comes from.
- `crux_fold`, `crux_fold_model`, `crux_fold_select`, `crux_tiers`, `crux_program_tiers`, `crux_program_metrics`, `crux_reduction_metrics`: the fold and its measures.
- `CruxRewriteCurlySeeds(source)`, `CruxDesugarRepeats(source)`: source tools.
- `decompose(pips)`: candidate programs for a list of pips.

See `docs/crux-rebuild.md` in the disrupterbox repo for the build inside disrupterbox.
