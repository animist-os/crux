# Random flavors and locked assignment

Status: built in Crux 3.0.0 (see "Built" at the end). Written 2026-12-01 from a disrupterbox session with
Andy. The decisions below are his unless marked "open".

## The "flows" sigil is `?`

Andy first approved `~` for "flows". `~` is already the rotate operator
(`MulExpr "~" PostfixExpr`, and `.~`), and `{0,1}~B` parses today as "rotate
by B". So the sigil is `?`: `{0,1}?beef` and `A ?= expr`. Andy confirmed this
on 2026-12-01. `?` is not used anywhere else in the grammar (the old `?` pip
is gone, see `remove-question-pip.md`).

## Terms

A **run** is one call of `crux_interp`. A **curly** is one `{...}` in the
source. A curly can be evaluated many times in a run: inside a repeat, or
through a name that is used more than once.

Two things can differ between curlies: where the choice comes from, and what a
second evaluation does.

| | New choice at each evaluation | Fixed after the first evaluation |
|---|---|---|
| **From the run** | open | frozen |
| **From a seed** | seeded | frozen-seeded |

- **open**: chosen at each evaluation. Different from run to run.
- **seeded**: the first choice comes from the seed. Later evaluations are new
  choices, also set by the seed. The sequence is the same in every run.
- **frozen**: chosen at the first evaluation in a run. Later evaluations in
  that run return the same choice. Different from run to run.
- **frozen-seeded**: as frozen, but the choice comes from the seed, so it is
  the same in every run.

## Notation

`$` pins. `?` flows. A name after the sigil is a seed.

| Written | Flavor | Today (2.5.0) |
|---|---|---|
| `{0, 1}` | open | the same |
| `{0, 1}?beef` | seeded | does not exist |
| `{0, 1}$` | frozen | does not exist |
| `{0, 1}$beef` | frozen-seeded | the same: `$beef` already does this |

- The seed name is `[A-Za-z0-9_]+` and must touch the sigil. Make the suffix a
  lexical rule. Today `Seed = "$" SeedChars` is a syntactic rule, so
  `{0,1}$ m [1]` would read `m` as a seed and not as the mirror operator. With
  a bare `$` in the language that matters.
- All five curly forms take all four flavors: number list, range, named mots,
  member values, whole pips. So do all positions: step, timescale, repeat
  count, drop count, range endpoint, bare curly as an expression.
- `$H` and `$heisenberg` (added in 2.5.0) are removed. `H` and `heisenberg`
  are ordinary seed names again.

## Assignment

| Written | Meaning |
|---|---|
| `A = expr` | **locked** (default). Every use of `A` in a run makes the same choices |
| `A ?= expr` | **unlocked**. Every use of `A` evaluates the curlies again, each by its own flavor |
| `A := expr` | deprecated. Still parses, same behavior as now. Docs say to use `=` |

`splay = *` (operator alias) does not change.

### Lock means: replay the same choices

Do not store the value. `=` keeps substituting the expression, as now, so the
`.` operator still sees nesting in `R = [[0,0], [0,0,0,0], 0, 0]`, names still
resolve at the place of use, and the trace still counts each use.

- The first evaluation of a locked name in a run **records** each choice made
  inside it, in order, whatever the flavor.
- Each later evaluation **replays** the record in order.
- If a replay asks for more choices than the record has (the expression took
  another path), make new choices and add them to the record.
- The record belongs to the binding and to one run. A new run starts empty.
- The assignment statement evaluates its expression once already (the
  "preview" value in `MacroAssign.eval`). That evaluation is the first one and
  makes the record.

### Nesting

A choice is recorded by the innermost locked name that is being evaluated.

```
A ?= [{0, 1}]     unlocked
B = A, A          locked
B, B
```

`B` records two separate choices for the two uses of `A`. Both uses of `B`
give that same pair. The pair can be `0 1`.

```
A = [{0, 1}]      locked
B ?= A, [{0, 1}]  unlocked
B, B
```

`A` replays its own record, so the first note of each `B` is the same. The
second note is chosen again for each `B`.

A repeat inside a locked name still varies inside one evaluation:
`A = [{0, 1}]:4` gives four choices, and `A` is those same four at each use.

## What changes for existing programs

Andy accepts these breaks.

- `A = expr` with a curly, used more than once: the uses now agree. Before,
  each use chose again. Write `A ?= expr` to get the old behavior.
- `$H` and `$heisenberg` no longer mean "never pinned".
- Nothing changes for a program without curlies, or for `$beef`.

Version: 3.0.0 by the rule in `CHANGELOG.md` (a change that can break existing
programs).

## What a host sees

- **No loop in Crux.** Remove `golden.CRUX_LOOP`, the second generator for
  `$H`, and `result.heisenberg`. A host that wants new choices for each loop
  runs the program again with another `golden.CRUX_SEED`. That is a render
  side decision.
- Keep `golden.CRUX_SEED` and the one generator per run that all open and
  frozen choices share (the 2.5.0 fix).
- Add `result.random`: true when the run drew from the run generator at least
  once (an open or frozen choice was made). A host can skip running a program
  again when it is false. Cheap: count the draws.
- Trace: `unseededRandom` stays true when an open or frozen choice draws from
  `Math.random` (no `CRUX_SEED`). Seeded and frozen-seeded choices do not set
  it. The fold still refuses a program with `unseededRandom`.
- `CruxRewriteCurlySeeds` ("freeze seeds") gives every curly a seed and keeps
  its repeat behavior: `{0,1}` becomes `{0,1}?hhhh`, `{0,1}$` becomes
  `{0,1}$hhhh`. Curlies that have a seed are left alone. Today it turns an
  open curly into a pinned one, which changes what the program plays.

## Details to settle while building

- **Seeded generators.** One generator per curly per run, made at the first
  evaluation from the seed name. `$beef` today also steps the generator by the
  source positions of the numbers in the curly, so two curlies with the same
  seed can differ. Keep that for `$beef` (no break) and use the same start for
  `?beef`. Open: should two curlies with the same `?name` share one sequence?
  Default: no, each curly has its own.
- **Where a frozen choice lives.** On the curly's AST node, with the run it
  belongs to. `resetRunRng` already marks the start of a run; give each run a
  number and compare.
- **Host bindings.** `crux_env` is its own run. A binding passed to
  `crux_interp` as `seedEnv` keeps its locked or unlocked kind, and its record
  starts empty in the new run. Golden expands global names as text, so it is
  not affected.
- **The `.` operator** evaluates the right operand's expression for its values
  after reading its structure. Check that this evaluation goes through the
  record of a locked name, so a mask with a curly does not choose again.
- **Cost model.** The reduction score counts bits per token. Give `?name`,
  bare `$` and `?=` a cost.
- **Trace.** `crux_trace` patches evaluation. Check that record and replay
  give the same pips in `crux_trace` and `crux_interp`.

## Steps

One concern per PR. Each leaves `node --test` green.

1. **Flavors.** Grammar: the lexical suffix (`$`, `$name`, `?name`). Evaluation:
   seeded sequences and frozen choices. Remove `$H`, `CRUX_LOOP`,
   `result.heisenberg`. Add `result.random`. Update `CruxRewriteCurlySeeds`.
   Tests: rewrite `test/heisenberg.test.js` as `test/random-flavors.test.js`,
   one test per cell of the table, in each curly form.
2. **Locked assignment.** `=` records and replays. `?=` is today's `=`. Tests
   for both nesting cases above, the repeat case, a replay that runs out, and
   the `.` operator with a named nested mask. Change
   `test/grammar.test.js` "macro assignment with random choice re-evaluates
   each time" (line 1188) to use `?=`, and add the locked case.
3. **Docs and examples.** `docs/crux-agent-guide.md` sections 1.3, 1.4 and 1.7
   (replace the three-level table from 2.5.0). `GRAMMAR.md`. `CHANGELOG.md`
   3.0.0. Search `examples/` for `:=` (none on 2026-12-01) and for `$H`.
   `node build.js`, commit the bundles.

## After this, in disrupterbox (not this session)

- **CruxerPanel:** a toggle "new run each loop", off by default, saved in the
  snapshot. When it is on and the panel plays, each loop is a new run: the
  panel's seed plus the loop count is the run seed, so a perturb seed still
  gives a repeatable series. Skip the run when `result.random` is false. The
  2.5.0 code that runs again only for `$H` (`_h_loop`, `options.loop` in
  `golden_crux_runner.js`, `run.heisenberg`) is replaced by this. The swap at
  the loop start (`GoldenNotes.swapSequence`) stays as it is.
- **Golden text:** a tutorial example and a game level say that assignment
  freezes random choices. After step 2 that is true. Add `?=` and the four
  flavors to the tutorial.
- **Golden tests:** `golden_crux_runner.test.js` has tests for `options.loop`
  and `heisenberg`; replace them.
- **Wad and Lup** have their own Crux copies. Update them after 3.0.0.

## Done means

- `node --test` passes, `node build.js --check` reports a match.
- Each cell of the flavor table and each nesting case has a test.
- `grep -n "HEISENBERG\|CRUX_LOOP" src/index.js` finds nothing.
- The guide states the four flavors and the two assignments in one table each.

## Built (2026-12-01, Crux 3.0.0)

Steps 1 to 3 are done, and the CruxerPanel part of "After this, in
disrupterbox". The details were settled as follows.

- **Seeded generators.** One generator per `?name` curly per run, made at its
  first evaluation. It starts where `$name` does (the seed, stepped by the
  source positions), so the first `?name` choice is the `$name` choice. Two
  curlies with the same `?name` each have their own sequence.
- **Where a frozen choice lives.** Not on the AST node. The run state (made
  new by `resetRunRng`) holds three maps keyed by node or binding: the frozen
  choice of each `{...}$`, the generator of each `{...}?name`, and the record
  of each locked binding. A new run starts with empty maps, so no run number
  is needed.
- **What a record holds.** The index of each choice, in order. A replay does
  not draw from any generator, so a `?name` sequence does not advance on a
  replay. If a replayed index is out of range for the choice that asks for it
  (the path changed and the choice has fewer options), it is taken modulo the
  number of options.
- **Host bindings.** `crux_env` is its own run. A `MacroBinding` carries
  `locked`. Its record is kept per run, so it starts empty in each
  `crux_interp`.
- **The `.` operator.** The mask is built inside the lock of a named right
  operand, so a curly in a named mask is replayed. The mask evaluates a pad
  entry (`x:`) after the other entries, so a locked mask with a curly in a pad
  entry can replay in a different order than a plain use of the name.
- **Suffix.** `seedSuffix` is a lexical rule. Space between `}` and the sigil
  is still allowed (`{0, 1} $beef`); space between the sigil and the name is
  not. `?` needs a name.
- **`result.random`.** Counts draws from the run generator (or `Math.random`).
  A curly with no seed inside a seeded curly draws from that curly's
  generator, as before, and is not counted.
- **Cost model** (`src/refactor/cost.js`). A seed costs 4 bits for the sigil
  plus 4 bits per character of the name. A bare `$` is an operator symbol,
  4 bits. `?=` is 2 bits. Before, a seed name was an error in the cost model.
- **Trace.** `crux_trace` and `crux_interp` give the same pips for a seeded
  program with locked names (test in `test/random-flavors.test.js`).
- **Tests.** `test/random-flavors.test.js` covers each flavor in each curly
  form and position, both nesting cases, the repeat case, a replay that runs
  out, the `.` operator, `crux_env` bindings and the trace.
  `test/heisenberg.test.js` holds no tests now and can be deleted.
- **Not done.** The Golden tutorial lessons for `?=` and the four flavors. Wad
  and Lup are not updated.
