# `@` takes an operator; jam keeps the duration

Status: built 2026-12-01 in the working trees of crux and disrupterbox, not
committed. PRs 1 to 6 are done and checked (tests, equivalence, library dry
run); see the build report. Open: Andy's commits, the deploy steps below, and
Wad. Differences from the plan: `|` in jam still sets the duration to 1 (the
table said "kept"); `@1 * 3 || 2` needs brackets, `@1 * [3] || 2`, as it does
outside `@`; the crux tests and `src/refactor` were converted in PR 2 to keep
the tests green.

## Goal

Today `@` does one thing at an index: it adds to the step and multiplies the
timeScale. Any other edit of one pip (overwrite, mirror, mask) needs a
full-length cog mask or a cut and rejoin. Change `@` so that each entry names
an operator, and let an entry address a range. Change jam so that it can
overwrite a step without resetting the duration.

Both changes can break programs. They ship as one major version, 4.0.0.

## End state

### Jam (`j` and `.j`)

A timeScale of 1 on the right means "keep the left duration".

| Right-hand value | Step | Duration |
|---|---|---|
| `7` | set to 7 | kept |
| `7 \| 3` | set to 7 | set to 3 |
| `\| 3` | kept | set to 3 |
| `\|` | kept | set to 1 (as in 3.x) |
| `7 \|` | set to 7 | kept (the same as `7`) |
| `r` | becomes a rest | kept |
| `r \| 3` | becomes a rest | set to 3 |

- `7 | 1` and `r | 1` behave like `7` and `r`. The interpreter cannot tell
  them apart at the jam and does not try. To set a step and force the
  duration to 1, jam twice: `X j [7] j [| 1]`.
- The pipe-only forms do not change.
- A value whose pipe-only mark was lost in an operator
  (`.j ([| 2, |] * [0 | 1])`, see `REFACTORING.md`) is a step with timeScale 1
  and follows the first row. Fixing the lost mark is not part of this plan.
- Jam still drops diads. Not part of this plan.

### `@`

```
X @ [@1 * -3]                    bend: pip 1 down 3 steps
X @ [@1 j 3]                     overwrite: pip 1 becomes step 3, same duration
X @ [@1 * | 2]                   pip 1 twice as long
X @ [@5 * [4, 3]/]               split pip 5 in two, total duration kept
X @ [@1..3 m 2]                  mirror pips 1 to 3 about 2
X @ [@1..3 * | -1]               reverse pips 1 to 3
X @ [@1 * 3 || 2, @-1 j r]       a chain, and a second entry
```

- **Entry:** `@index`, or `@first..last`, then one or more `operator argument`
  pairs. There is no bare form. `@[@3 -3]` is a syntax error. The message
  says to write `@3 * -3`.
- **Operators:** every binary operator that `MulExpr` has, and operator
  aliases. The builder can leave out `@` and `k` inside an entry if they do
  not fit, and says so in the grammar document.
- **Chain:** left to right, as outside `@`. `@1 * 3 || 2` is `(pip * 3) || 2`.
  An argument with more than one value needs brackets, as outside `@`.
- **Target:** the target is a mot. A single index is a mot of one pip. A
  range is a mot of its pips, and the operator applies to it once. `@1..3 ~ 1`
  rotates three pips.
- **Range:** both ends are in the range. A negative end counts from the back
  of the original mot: `@2..-1` is pip 2 to the end. `first` after `last` is
  an error. A range that reaches past the end is cut at the end.
- **Indices mean the original positions.** An entry can change the length
  (`f`, a fan with two values, `c`). Later entries are not moved by that.
- **Overlap:** two entries that share a pip are an error.
- **Out of range:** an index outside the mot is skipped, as today.
- **No insert.** Overwrite is `@i j v`.

What the old forms become:

| 3.x | 4.0 |
|---|---|
| `@3 -3`, `@3 5 \| 2`, `@3 r` | `@3 * -3`, `@3 * [5 \| 2]`, `@3 * [r]` |
| `@3 \| 2` (set the duration) | `@3 j \| 2` |
| `@3 \|` (sets the duration to 1) | `@3 j \|` |
| `@5 [4, 3]/`, `@5 [4, 3]` | `@5 * [4, 3]/`, `@5 * [4, 3]` |

The builder checks each row of this table against the 3.x bundle before the
rewrite tool uses it. Where `*` with a bare value does not parse or does not
give the 3.x result (a rest, a curly, a nested mot), use the bracket form
that does.

### Fold

The fold reads bends and splits from the `@` frame of the trace (`from`,
`cellBent`, `split`; `src/fold/trace.js`, `src/fold/model.js`). In this plan
the trace of an `@` stays as it is: one `@` frame for each pip, with
`exact: false`, and `from` on the pips of a run that replaced one pip. The
operators inside an entry do not add frames of their own.

The check: `test/fold-thematic.test.js` and `modules/golden/golden_crux_fold.test.js`
pass with the same counts, entries and bends as before. Only the program
text in fixtures changes, and source offsets that follow from it.

Exact frames for `@i * v` (so that the fold can undo a bend, not infer it) are
a follow-up.

## Where the old form is

Counted 2026-12-01.

| Place | Uses |
|---|---|
| Live library (`crux_programs` on unet.run) | 10 of 200 rows, about 40 entries: Edit One Pip, Split One Pip, Invention 1, 2, 5 and 14, Little Fugue in G minor, Lil Fugue2, Canon alla Decima, Canon alla Duodecima |
| `crux/examples/` | 13 files |
| `crux/test/` | 4 test files, 1 fixture |
| `crux/src/refactor/grammar.js`, `cost.js` | generates and costs `(M * [o]) @ [@i d]` |
| `crux/GRAMMAR.md`, `HELP.md`, `docs/crux-agent-guide.md`, `docs/plans/` | examples |
| `modules/golden/` | 4 source files, `docs/` (2), `test_fixtures/crux_programs.json` |
| `docs/plans/` (disrupterbox) | 1 file |
| `Crux Cheat Sheet.pdf` | not generated here. Andy updates it. |
| Wad, Lup | not checked. Other repositories. |

The jam change needs no rewrite. A survey of 3,670 programs (repo and live
library, 2026-12-01) found 315 that use jam and none whose output changes:
jam is used to apply rhythms (pipe-only values), and the 5 uses with bare
steps are unit tests on durations of 1.

## PR sequence

Git writes are not possible from the Cowork sandbox. Each PR below is a
changeset in the working tree. Andy commits. Each one leaves `node --test`
green in `crux/`.

1. **Jam** (crux). `JamOp` and `DotJam` in `src/index.js`: the table above.
   Tests for each row, with a left duration that is not 1. `GRAMMAR.md`,
   `HELP.md`, the agent guide.
2. **`@` grammar and evaluation** (crux). `AtIndexEntry` in `src/grammar.js`,
   `AtIndexMot` and `AtIndexOp` in `src/index.js`, the error for the bare
   form, ranges, overlap. The trace as described under Fold. Tests for every
   line of the examples above, for the errors, and for length changes.
3. **Rewrite tool** (crux). `tools/migrate-at-entries.js`: text in, text out.
   It rewrites bare entries by the table above, keeps comments and spacing,
   and changes nothing in a text that is already in the new form. Tests.
4. **Rewrite the repo** (crux and disrupterbox). Run the tool on the places
   in the table. Change `src/refactor/grammar.js` and `cost.js` to write and
   cost the new form. Update the documents.
5. **Version and build** (crux). 4.0.0 in `package.json`, `CHANGELOG.md`,
   `node build.js` (writes `dist/` and `modules/golden/crux.js`).
6. **Library script** (disrupterbox). `scripts/migrate_crux_at_entries.cjs`,
   after the pattern of `scripts/import_crux_programs.cjs`:
   - With no option it is a dry run: it prints each row it would change and
     the changed lines.
   - `--list-url <url>` reads rows from the public list route, for a dry run
     from any machine. It never writes in this mode.
   - `--db <path>` (default `dbs/locker.sqlite`) with `--write` updates the
     `program` column of the changed rows and nothing else. Before it writes,
     it saves the old rows to a JSON file and prints the path.
   - It stops before any write if a rewritten program does not parse in the
     4.0 bundle.
   - A second run changes nothing.
   A script is better here than a new endpoint: the job runs once, on the
   machine that holds the database, and adds no write route.

## Checks before this is done

1. `node --test` in `crux/`.
2. The Golden Crux tests: `node --test modules/golden/golden_crux*.test.js`
   and `crux_bundle_fresh.test.js`.
3. Equivalence. Keep a copy of the 3.x bundle from before PR 1. For every
   program that parses in 3.x (repo and live library, read only): the 3.x
   bundle on the old text and the 4.0 bundle on the rewritten text give the
   same pips in every voice (step, timeScale, tag, diad), with the same
   `CRUX_SEED`. Report the counts. Programs that differ are listed with the
   cause.
4. Dry run of the library script against the live list. Report the rows.
5. In Golden: load "Little Fugue in G minor" from the fixture text in the
   Crux panel and open the fold panel.

## Deploy (Andy)

These steps change production. They are not done from a session without
Andy's word.

1. Commit and push crux and disrupterbox. Deploy to unet.run and restart.
2. On unet.run, from the repo root: `node scripts/migrate_crux_at_entries.cjs`
   (dry run), then with `--write`.
3. Between steps 1 and 2 the 10 library rows do not parse in Golden. Do the
   two steps together.
4. Wad: rebuild its Crux bundle (`node build.js --no-install` in crux, then
   `node Support/crux/build-wad-crux.mjs ~/Dev/disrupterbox` in Wad). Until
   then Wad's 3.x interpreter does not parse the 10 rewritten rows. Check
   Wad projects for Crux regions that use `@`.

## Follow-ups, not in this plan

- Exact trace frames for `@i * v`.
- Keep the pipe-only mark through operators.
- Jam and diads.
- Postfix operators in an entry (`@1..3 t`, `@1..3 : 2`).
- The cheat sheet PDF.
- Two programs gave different output in two runs of the 3.x bundle with the
  same `CRUX_SEED`: `[3,1] : {2,4} : {2,4}` (`test/grammar.test.js:120`) and
  the example at `modules/golden/golden_crux_tutorial_examples.js:336`.
