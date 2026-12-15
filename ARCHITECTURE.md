# Crux Architecture

## Overview

Crux is a domain-specific language (DSL) for musical motif manipulation built on Ohm.js. This document describes the current source layout and module organization.

## Directory Structure

```
crux/
├── src/
│   ├── grammar.js         # Ohm grammar (~700 lines)
│   ├── index.js           # Interpreter, AST, public API (~7,200 lines)
│   ├── decompose.js       # Decomposition engine (~1,200 lines)
│   ├── fold/              # Trace, fold model, tiers, metrics (in the bundles)
│   ├── files.js           # Node only: read and run a .crux file with its imports
│   ├── refactor/, kernel/, score/, representations.js
│   │                      # Tools for scores and search (not in the bundles)
│   └── experiments.js     # Experimental / scratch code (not in the bundles)
├── dist/
│   ├── crux.cjs           # CommonJS bundle
│   └── crux.doh.js        # The same source for Doh (installed as modules/golden/crux.js)
├── docs/                  # Manual source (docs/manual), agent guide, plans
├── examples/              # Example programs; examples/libraries holds the included libraries
├── test/                  # node:test suite (57 files)
├── tools/                 # Manual build, migrate tools, MIDI and score conversion, reports
├── corpus/                # Curated MIDI sources + generators + YAML
├── scripts/               # Maintenance shell scripts
├── build.js               # Build script
└── package.json
```

## Current Architecture

The language is three source files (`grammar.js`, `index.js`, `decompose.js`). The bundles add the fold files in `src/fold/` and the two libraries in `examples/libraries/`. `experiments.js` and the tool modules are left out of the bundles.

### 1. Grammar Module (`src/grammar.js`)

- Ohm.js grammar definition for the Crux DSL.
- `BASE` is the grammar text of 13.0. Three sets of rules are applied to it, as text, to make one flat grammar: the pin `==` (`PIN_RULES`, 14.0), elision (`ELISION_RULES`, 14.1) and user operators (`CALL_RULES`, 14.0).
- Exports: `g` (the grammar that Crux runs), `gNoCalls` (no user operators: used for the message of a program that does not parse) and `g13` (the 13.0 grammar, for the migrate tools).
- No dependencies on other Crux modules.

See `GRAMMAR.md` for the full rule reference.

### 2. Main Module (`src/index.js`)

The interpreter implementation.

#### AST / statement classes

- `Prog`, `FollowedBy` (comma concatenation), `Elision` (`<>`, `<n>`, `<?>`, `<Name>`, 14.1)
- `EvalAssign` (`:=`, deprecated), `MacroAssign` (`=` and `?=`), `MacroBinding`, `OperandBinding` (an operand of a call)
- `Ref`, `NumRef`, `GlobalPlaceholder`, `GlobalOpStmt`, `GlobalOpMarker` (the voice placeholder `_` and its `_` ops)
- `Call` (a call of a user operator, 14.0)
- `FrameDecl` (`%.duration = N`), `FramePlaceholder` (`%`), `FrameOpStmt`, `FrameOpMarker` (12.0)
- `FillOp` (`X : | T` and `X : %`, 12.0)

#### Core data classes

- `Pip` — single note (`step`, `timeScale`, `tag`, optional `diad` array of additional simultaneous steps)
- `Mot` — motif (collection of pips)
- `NestedMot`, `NestedMotExpr`, `ArithOrMotExpr` — hierarchical grouping, and the two readings of `[P * 2]`
- `AtIndexMot`, `AtTarget` — RHS payload and targets for the `@` operator
- `RepeatPip` — internal marker for `: N` repeat
- `Range`, `RandomRange`, `RandomChoice`, `RandomRefChoice`, `RandomMemberChoice`, `RandomPip`, `RandomPipChoiceFromPips`, `RangePipe` — range / random-value classes

#### Binary operator classes

Fan operators (expand across RHS):

- `Mul` (`*`), `Expand` (`^`), `RotateOp` (`~`), `PickOp` (`p`)

Cog operators (per-position pairing, RHS cycles):

- `Dot` (`.` and `.*`), `DotExpand` (`.^`), `DotJam` (`.j`), `DotZip` (`.,`), `DotRotate` (`.~`)

Removed operators. Their letters still parse, so that the parse action can
give an error that names the form to write: `m` and `.m` (mirror, 7.0), `j`,
`d [..]` and `.d` (old jam names, 12.0), `s`, `.s`, `f`, `l` and `.l` (12.0),
postfix `z` (10.0), postfix `s` (13.0) and `.t` (15.0). Some classes stay for
the migrate tools only, behind switches in `golden._cruxInternals`: `Steps`,
`DotSteps`, `Lens`, `DotLens` and `FoldOp` (`setLegacyStepsFoldLens`), and
`LegacyJamOp` and `LegacyDotJam` (`setLegacyJam`).

Other binary operators (own semantics, not fan/cog):

- `ZipInfix` (`z`) — round-robin interleave, one level below the other binary operators
- `DisplaceOp` (`>`) — shift in time (delay with positive RHS, anticipation with negative)
- `KeyOp` (`k`) — key context
- `MotTimeScaleOp` (`||`) — multiply every pip's timeScale (deprecated: `X * [| k]`)
- `AtIndexOp` (`@`) — apply at specific indices
- `DiadOp` (`&`, pip-internal) — simultaneous pitches at one position

Parallel voices are not a binary operator — they live at the program level
via the `!N` section separator (see Section/Voice handling in `Prog.interp`).

#### Unary / postfix classes

- `TieOp` (`t`), `Subdivide` (`/`)
- `RepeatByCount` (`: N`), `FillOp` (`: | T`), `DropTransform` (`\ N`)
- `DotsPost` (`...` and `..`, 13.0), `BoundaryShift` (`d` and `a`, 12.2)

#### Utility functions (inline)

- Provenance tracking: `_provAddEdge`, `_provAddPipToMot`, `FindAncestorPips`, `golden.getCruxUUID`
- RNG: `createSeededRng`, `hashSeedTo32Bit`, `warmUpRng`, `resolveRandNumToNumber`
- Seed utilities: `stringToSeed`, `formatSeed4`, `generateSeed4`, `collectCurlySeedsFromAst`, `collectCurlySeedsFromSource`, `rewriteCurlySeeds`
- Arithmetic AST: `ArithAdd`, `ArithSub`, `ArithMul`, `ArithDiv`, `ArithNumber`, `MemberAccess`
- Helpers: `requireMot`, `opKey`, `instantiateOpNodeBySymbol`, `subdivide`, `derefMacro`, `wrapArithNode`

#### Semantic / public API (on `golden`)

- `golden.parse`, `golden.crux_interp`, `golden.crux_env`
- `golden.crux_has_imports`, `golden.crux_imports` (libraries, 14.2); the bundles add `golden.cruxExampleLibraries`
- `golden.CruxWarnings`, `golden.CruxSectionRanges`, `golden.CruxProgramInfo`
- `golden.CruxRewriteCurlySeeds`, `golden.CruxDesugarRepeats`
- `golden.collectMotLeavesWithDepth`, `golden.computeExprHeight`
- `golden.computeMotDepthsFromRoot`, `golden.computeHeightFromLeaves`
- `golden.findAllTimescaleIndices`, `golden.findNumericValueIndicesAtDepth`, `golden.findNumericValueIndicesAtDepthOrAbove`
- `golden.findPipAtPosition`, `golden.findAllPipsWithPositions`
- `golden._cruxInternals` — switches for the tests and the migrate tools

### 3. Decomposition Module (`src/decompose.js`)

Decomposes a flat pip sequence into candidate Crux programs that reproduce it. See `DECOMPOSITION.md`.

- Decomposition AST: `DLiteral`, `DRange`, `DBinOp`, `DConcat`, `DRepeat`, `DRhythmMask`, `DAssign`, `DRef`, `DProgram`
- Discoverers: `discoverRanges`, `discoverRepeats`, `discoverProgressions`, `discoverKernels`, `discoverSteps`
- Public API: `golden.decompose`

### 4. Fold (`src/fold/`)

`trace.js`, `thematic.js`, `model.js`, `tiers.js` and `metrics.js`. They trace where each note comes from and build the fold model that the Fold and Mot views of Golden draw. Public API: `golden.crux_trace`, `crux_trace_frames`, `crux_trace_paths`, `crux_fold`, `crux_fold_model`, `crux_fold_select`, `crux_read_core`, `crux_tiers`, `crux_tier_notes`, `crux_program_tiers`, `crux_program_metrics`, `crux_reduction_metrics`. See `docs/crux-agent-guide.md` (1.8).

### 5. Node files (`src/files.js`)

`readCruxFile` and `runCruxFile` read a `.crux` file and the libraries that it imports. `tools/run.js` is the command line for them. See `docs/user-libraries.md`.

### 6. Experimental Module (`src/experiments.js`)

Scratch / experimental code. Not included in the bundled output.

## Why This Structure?

### Design Decision: Minimal Extraction

- ✅ Grammar is in its own file — clean separation of syntax definition.
- ✅ Interpreter is one large file — avoids circular dependency issues between AST classes, semantic operations, and analysis functions.
- ✅ Decomposition is in its own file — depends on `index.js` only via the `golden` global and `golden.crux_interp`.
- ✅ Golden global pattern — all shared state (provenance, UUID, RNG, public API) hangs off `golden`.

### Why Not More Modules?

Further extraction has been deliberately avoided because:

1. **Tight coupling** — AST classes, semantic operations, and analysis functions are deeply interdependent.
2. **Golden global** — Provenance, RNG, UUID, and the public API all access `golden._prov`, `golden.getCruxUUID()`, etc.
3. **Circular dependencies** — Splitting `index.js` further would require dependency injection or significant refactoring.
4. **Working system** — Current structure keeps the entire test suite green.

## Build Process

`build.js` joins the source files into two bundles:

1. Read `src/grammar.js`, `src/index.js`, `src/decompose.js` and the five files of `src/fold/`.
2. Strip ES6 `import` / `export` statements. Each fold file runs in its own function.
3. Add the libraries of `examples/libraries/` (`ornaments.crux`, `minimalist.crux`) as `golden.cruxExampleLibraries`.
4. Stamp `golden.cruxVersion` (from `package.json`), `golden.cruxSourceHash` and `golden.cruxBuiltAt`.
5. Write `dist/crux.cjs` (CommonJS, with an `ohm-js` `require` shim) and `dist/crux.doh.js` (for Doh: `ohm` and `golden` come from the module callback).
6. Inside disrupterbox, write `dist/crux.doh.js` to `modules/golden/crux.js` too (`--no-install` skips this).

`node build.js --check` writes nothing and fails when a bundle does not match the source. `--version` prints the version and the source hash. See `dist/README.md`.

## Testing

Tests use Node's built-in test runner.

```bash
npm test           # run tests
npm run build      # build bundle
npm run build:test # build and test
```

Test files in `test/` (57). The main groups:

- `grammar.test.js` — DSL parsing and operator behavior (largest suite)
- `frame*.test.js`, `fill.test.js` — the frame and fill
- `user-operators.test.js`, `free-holes.test.js`, `call-grammar.test.js` — user operators
- `elision.test.js`, `imports.test.js`, `minimalist.test.js` — elision and libraries
- `dotdot-range.test.js`, `delay-anticipation.test.js`, `jam.test.js`, `key-context.test.js`, `random-flavors.test.js`, `glued-operators.test.js`, `reserved-names.test.js` — single features
- `trace.test.js`, `fold*.test.js` — trace and fold
- `migrate-*.test.js` — the migrate tools
- `manual.test.js` — every example of the manual runs, and `docs/manual/build/` is up to date
- `decompose.test.js`, `depth.test.js`, `program-info.test.js`, `interp-metadata.test.js`, `section-ranges.test.js`, `seed-env.test.js`, `utils.test.js` — analysis helpers and the API
- `corpus.test.js`, `find-regime.test.js`, `midi-to-crux.test.js`, `roundtrip-midi.test.js`, `score-musicxml.test.js`, `representations.test.js`, `refactor-grammar.test.js`, `kernel.test.js`, `generators.test.js` — corpus, MIDI and score tools

## Operator Classification

### Fan vs Cog Semantics

**Fan operators** apply the RHS to the entire LHS:
- For each RHS value, process all LHS values.
- Output length: `|LHS| × |RHS|`.
- Example: `[0,1,2] * [1,2]` → `[1,2,3,2,3,4]`.

**Cog operators** pair LHS and RHS positionally:
- Tile RHS to match LHS length, pair by index.
- Output length: `|LHS|`.
- Example: `[0,1,2] .* [1,2]` → `[1,3,3]`.

### Operator Symbols

| Symbol | Fan operator class | Cog operator class |
|--------|--------------------|--------------------|
| `*` / `.` (`.*`) | `Mul` | `Dot` |
| `^` / `.^` | `Expand` | `DotExpand` |
| `~` / `.~` | `RotateOp` | `DotRotate` |
| `.j` | *(no fan version)* | `DotJam` |
| `.,` | — | `DotZip` |
| `p` | `PickOp` | *(no cog version)* |

`t` (`TieOp`) is a postfix and has no cog form: `.t` was removed in 15.0.
Steps, fold, lens and mirror are no longer operators. They are forms of `*`,
`^`, ranges and `p`, or library operators (`lens` in `minimalist.crux`).

Other binary operators with their own semantics (not fan/cog):

| Symbol | Class | Role |
|--------|-------|------|
| `z` | `ZipInfix` | Round-robin interleave |
| `>` | `DisplaceOp` | Time displacement within one voice |
| `k` | `KeyOp` | Key context |
| `\|\|` | `MotTimeScaleOp` | Scale all pip durations (deprecated) |
| `@` | `AtIndexOp` | Apply at specific indices |
| `&` | `DiadOp` | Simultaneous pitches in one pip |
| `,` | `FollowedBy` | Concatenation |
| `<>` `<n>` `<?>` `<Name>` | `Elision` | Concatenation with shared pips |
| `X name Y`, `X name` | `Call` | A call of a user operator |

Parallel voices use the section-level `!N` syntax rather than a binary
operator; each `!`-separated section becomes one voice in the arrangement.
Since 12.0 the voices can share a frame: `Prog.interp` places them in it and
then runs the frame ops. The order of a run is in `GRAMMAR.md`, "The frame".

## Design Patterns

### Evaluation Model

- Two-phase: parse → evaluate.
- Environment (`Map`) stores variable bindings.
- Motifs are evaluated lazily during interpretation.
- Random values are resolved during evaluation using seeded RNG.

### Provenance Tracking

- Optional DAG tracking (enabled by default via `golden._prov`).
- Each pip gets a unique ID from `golden.getCruxUUID()`.
- Tracks parent pips for operations.
- Useful for music analysis and debugging.

### Random Number Generation

- Seeded choices are deterministic (xorshift32 over a hashed seed).
- A curly takes a seed with `?hhhh` (a fixed sequence) or `==hhhh` (one fixed choice). The pin was `$hhhh` before 14.0. A run seed (`golden.CRUX_SEED`) fixes the open and frozen choices.
- Warmup phase for better randomness distribution.
- Falls back to `Math.random` when no seed is provided.

### Global State Pattern

- All code uses the `golden` global object.
- Provenance state: `golden._prov`.
- UUID counter: `golden._crux_uuid_cnt`.
- Public API: `golden.parse()`, `golden.crux_interp()`, etc.

## Future Refactoring Considerations

If the codebase grows significantly, potential extractions could include:

1. **AST classes** → `src/ast/` (operators, nodes, transforms)
2. **Core data types** → `src/core/` (Pip, Mot, Range classes)
3. **Semantic operations** → `src/semantics.js`
4. **Analysis functions** → `src/analysis.js`

These would require refactoring the `golden` global pattern, careful dependency injection to avoid circular imports, and possibly splitting the build process.

## Key Principles

1. **Simplicity over abstraction** — A few large files are easier to navigate than many small ones when classes are densely interdependent.
2. **Working code beats perfect structure.**
3. **Document trade-offs honestly** — Be explicit about the global-state pattern and why splitting hasn't happened.
4. **Pragmatic refactoring** — Only extract when it solves a real problem.
