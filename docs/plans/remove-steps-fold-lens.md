# Remove `s`, `.s`, `f`, `l` and `.l`

Status: PRs 1 to 5 built 2026-12-10, with a Codex review and a fresh-context
review (findings answered in "PR 1-5: review fixes"). PR 6, the run on
unet.run, is Andy's. As built, the old classes stay in the bundle for the tool
(the legacy switch), and the trace, the fold metrics, the cost tokenizer and
the Golden game tokenizer still know the old letters; nothing writes them. Goes into 12.0.0, which is not
released yet.

## Goal

Steps (`s`, `.s`), fold (`f`) and lens (`l`, `.l`) say nothing that the core
operators cannot say. Remove all five. Migrate every program, the emitters
and the docs, and keep the notes of every program the same.

## Why

Each one is a short form of core operators. Checked against the 12.0.0
bundle on 2026-12-10:

| Old | Core form |
|---|---|
| `X s [k]` | `X * [0 -> k]` |
| `X .s [k]` | `X . [[0 -> k]]` |
| `X f [k]` | `X * [0, k \| -1]` |
| `X l [k]` | `X p ([0 -> k - 1] * [0 -> X.count - k])` |
| `X .l [k]` | `(X, X) p ([0 -> k - 1] * [0 -> X.count - 1])` |

The fold form is one fan, so X is evaluated once and it is legal on `%`.

Two of the operators have faults that the core forms do not have:

- `f` and `l` drop the diad of each pip they copy. `*` and `p` keep it.
- `X f [k | -1]` leaves negative timeScales on the copy. `X * [0, k]` gives
  the forward copy.

## What uses it (counted 2026-12-10, Crux 12.0.0)

The library (`crux_programs` on unet.run, 168 rows, read from the public
list route): 15 rows, 26 uses. All are fan forms: no `.s`, `.l` or cog fold.

| Row | Uses | Rewrite checked |
|---|---|---|
| Etude 4 | `f` x10, one chain of 6 | same notes |
| Etude 3 | `l 3` x3, `f` x6 | same notes |
| Woolies | `s` x2, `l [3]` and `l [4]` x3 | same notes |
| Etude 2, Fold Cascade | `f` x2 each | same notes |
| I Have An Opinion | `l [6]`, `_ l 4` in a `_` op | same notes |
| test global walk | `l [6]` | same notes |
| Fold Palindrome, Arp Up-Down, Scale Run | `f` | same notes |
| Staggered Entry, Arrow Two Target, Polyphony Broadcast | `s` | same notes |
| Multi Choice Fill | `s [{5 -> 11}] : 4` | see Decisions, 3 |
| Super Minimal Walking | `(A \ -32 \ 12) l [6]` | see Decisions, 2 |

"Same notes" means equal output under six run seeds (`golden.CRUX_SEED`).
Each call of the five operators in a library run was also compared, value by
value, with its core form: 620 calls, all the same except the lens call in
Super Minimal Walking.

Elsewhere:

- `crux/examples/chorales/*.atoms.crux`: 17 lines with `s`, `.s` or `f`.
  These files are generated, so an emitter writes these operators.
- Hand-written `examples/`, `corpus/`, `test/fixtures/`: none.
- `modules/golden/docs/crux_tutorial.md`: 12 lines. Steps, lens and fold
  each have a section.
- `modules/golden/golden_crux_game_levels.js`: one level teaches `s`
  (`[0, 3] s 2`).
- `modules/golden/golden_crux_ui.js` (Help page): 5 lines.
- `modules/golden/test_fixtures/crux_programs.json`: 14 lines.
- Code that knows the operators: `src/grammar.js`, `src/index.js` (Steps,
  DotSteps, Lens, DotLens, FoldOp, the frame-op table), `src/fold/trace.js`,
  `src/fold/model.js`, `src/fold/metrics.js` (STRUCT_OPS,
  INLINE_SHAPE_OPS), `src/refactor/cost.js` (MULTI, LETTER_OPS),
  `src/refactor/generators.js` (the `A .s [k]` families),
  `src/experiments.js`, `modules/golden/golden_crux_game_core.js` (the
  tokenizer and the operator names).
- Tests that use the operators: `grammar`, `generators`, `fold-thematic`,
  `frame-ops`, `frame-review` (1, 2, 3), `glued-operators`, `migrate-steps`.
- Docs: GRAMMAR.md, HELP.md, docs/crux-agent-guide.md, CHANGELOG.md, the
  reference manual (pages 3, 4, 7 and the quick reference).

To find in PR 2: which tool writes the chorale atoms files
(`tools/make-chorale-examples.js` names them; the operators may come from
`src/refactor/generators.js`).

## Rewrite rules

`s`, `f`, `l`, `p`, `*` and `.` have the same precedence and associate to
the left. So X needs no new parentheses, and a chain such as
`nug l 3 f 0 f 0` becomes
`nug p ([0 -> 2] * [0 -> nug.count - 3]) * [0, 0 | -1] * [0, 0 | -1]`.

| Old | New | Notes |
|---|---|---|
| `X s [k]`, `X s k` | `X * [0 -> k]` | k is cut toward zero, as `s` does |
| `X s [k \| t]` | `X * [0 -> k \| t]` | |
| `X s [a, b]` | `X * [0 -> a, 0 -> b]` | |
| `X s [{a -> b}]` | `X * [0 -> {a -> b}]` | a curly can be a range end |
| `X .s [k]` | `X . [[0 -> k]]` | |
| `X .s [a, b]` | `X . [[0 -> a], [0 -> b]]` | |
| `X f [k]`, `X f k` | `X * [0, k \| -1]` | |
| `X f [k \| t]` | `X * [0, k \| -t]` | |
| `X f [a, b]` | `X * [0, a \| -1, b \| -1]` | the original once, then one copy per pip |
| `X l [k]` | `X p ([0 -> k - 1] * [0 -> X.count - k])` | X a name or `_` |
| `X l [-k]` | `X p ([0 -> k - 1] * [X.count - k -> 0])` | windows in reverse order |
| `X l [k \| t]` | `X p (...) * [\| t]` | |
| `X l [a, b]` | `X p (windows of a, windows of b)` | |
| `X .l [k]` | `(X, X) p ([0 -> k - 1] * [0 -> X.count - 1])` | X a name |

`.count` reads only a name or `_`. When the left side of `l` or `.l` is an
expression, the tool binds it to a new name on a line of its own, just before
the statement, in the same section: `W1 = B * A`. The name is locked (`=`),
so a random left side makes the same choices at both reads. When the
statement is an assignment whose left side has the same count as a name
(`D = nug * [-7 | -2] l 3`), the tool can use that name's count.

The tool lists, for a hand edit, each use that has no exact rewrite:

- A right operand that is not a mot of numbers or curlies (`X s Y`). The
  library has none.
- `f` or `l` on a pip with a diad. The new output is the correct one.
- A negative timeScale on the right of `f`, `l` or `.s`. The library has
  none.
- A rest on the right (`X f [r]` acts as `f [0]`; `X s [r]` does nothing).
- A lens whose window is wider than the mot, or of size 0. The lens gives X
  unchanged. The `p` form does not.

## The migration tool

`tools/migrate-steps-fold-lens.js`, in the same form as `migrate-jam.js`:
text in, text out, `--write`, `--json`, `--keys`, stdin. (`migrate-steps.js`
already exists for an older change, so this one gets its own name.)

- It reads programs with the parser, so names and comments stay as they are.
  A second run changes nothing.
- It runs the old text and the new text under several run seeds and keeps a
  rewrite only when the output is the same.
- A rewrite that changes only where the random draws land (Multi Choice
  Fill) is reported with its own message, not kept.
- The old operators stay in the bundle for the tool only, behind
  `golden._cruxInternals.setLegacyStepsFoldLens`, as with `setLegacyJam`.
  So the tool still works after the removal.

disrupterbox gets `scripts/migrate_crux_steps_fold_lens.cjs`, like
`migrate_crux_jam.cjs`: dry run, `--write` with a JSON backup next to the
database, and `--list-url` for a dry run from any machine.

## Pricing

The reducers in `src/refactor` and the fold metrics count operators. The
core forms are longer than the letters:

- `f 0` becomes `* [0, 0 | -1]`.
- `s [3]` becomes `* [0 -> 3]`.
- `l 3` becomes the `p` form.

Reduction-survey scores go up for programs that used them, and the reducers
stop proposing the `A .s [k]` families. PR 1 measures this before anything
changes and sets the price for the fold form (see Decisions, 4).

## PR sequence

1. **Measure and build the tool.** `tools/migrate-steps-fold-lens.js` and its
   tests. The tests cover every rewrite rule and the 15 library rows, from a
   snapshot of the list route. Run the reduction survey before and after the
   rewrites and report the change in scores. No behavior change.
2. **Emitters.** Find the writer of the chorale atoms files. Change it,
   `src/refactor/generators.js` and `src/experiments.js` to write the core
   forms. Regenerate or migrate `examples/chorales/*.atoms.crux`. Tests.
3. **Migrate text.** Tests that use the operators only as program text,
   `modules/golden/test_fixtures/crux_programs.json`, the Golden tutorial
   (the steps, lens and fold sections become sections on the core forms),
   the game level that teaches `s`, and the Help page. Add the disrupterbox
   library script and run it as a dry run against the list route.
4. **Remove.** Delete the five operators from `src/grammar.js` and
   `src/index.js`, and the branches in `fold/trace.js`, `fold/model.js`,
   `fold/metrics.js`, `refactor/cost.js`, `experiments.js` and the Golden
   game tokenizer. Keep the classes behind the legacy flag for the tool. An
   old program gets a parse error that gives the core form, as `m` does.
   CHANGELOG 12.0.0, GRAMMAR.md, HELP.md, the agent guide.
   `node build.js`, test suite, a Golden check of two migrated library
   programs.
5. **Manual.** `tools/manual-pages.py`:
   - Page 3: drop the Steps, Lens and Fold rows from the operator table, and
     their rows from the examples. The Pick row stays.
   - Page 4: the binary forms in the precedence table.
   - Page 7: the operator letters.
   - Quick reference: the three rows.
6. **unet.run** (Andy, with the 12.0 deploy, after `migrate_crux_jam.cjs`):
   `node scripts/migrate_crux_steps_fold_lens.cjs --write`. The script also
   makes the two row edits from Decisions 2 and 3, by row id.

PRs 1 to 3 change no behavior, so they can ship before the removal. A row
that the library script rewrites parses under both bundles, so the library
can be migrated before or after the deploy of PR 4.

## Decisions (Andy, 2026-12-10)

1. **The letters stay reserved for a while.** `s`, `f` and `l` give a parse
   error that gives the rewrite, and an assignment to one of them gives the
   `reserved-name` warning, as `m` does since 7.0. They can be freed as names
   in a later major version.
2. **Super Minimal Walking: drop the lens.** Its lens gets 4 pips and a
   window of 6, so it does nothing. The row becomes `(A \ -32 \ 12) * -14`.
   The library script makes this edit by row id.
3. **Multi Choice Fill: accept the rewrite.** With every random choice fixed
   it gives the same notes (16 of 16 cases); under a run seed the draws land
   differently. The row has no `#seed`. The library script accepts this row
   by id.
4. **Pricing: yes.** The fold form `* [0, k | -1]` gets a lower price, as
   `^ [-1]` did when `m` went. PR 1 measures the scores and sets the price.
5. **Names for the left side of a lens.** When the left side is an
   expression, the rewrite binds it to `W1`, `W2`, and so on, skipping any
   name that the program already uses. A name or `_` needs no new name.
