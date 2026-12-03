# Remove `m` and `.m`

Status: steps 1 to 4 done in 7.0.0 (2026-12-03, one session). Step 5 open: run on unet.run with the deploy.

## Goal

`m` (mirror) and `.m` (cog mirror) say nothing that `^` and `*` cannot say.
Remove both. Price the inversion `^ [-1]` a little below the old `m [0]`, so
the reducers do not start to avoid inversions.

## Why

- `X m [c]` is `X ^ [-1] * [2c]`. `X .m Y` is `X ^ [-1] . (Y ^ [2])`.
- `m` drops the second step of a diad: `[1 & 3] m [0]` gives `[-1]`.
  `^ [-1]` gives `[-1 & -3]`.
- `m` does not reverse on a negative timeScale. `*` and `^` do
  (GRAMMAR.md, the fan rule).

## What uses it (counted 2026-12-03, Crux 6.0.1)

- About 770 uses in 125 `.crux` files (examples, examples/survey,
  corpus/reduction-survey). 736 are `m [0]`. No `.crux` file uses `.m`.
- 3219 `m [0]` in `modules/golden/corpus/representations/*.json` (406
  generated files, in disrupterbox) and 1 in
  `modules/golden/test_fixtures/crux_programs.json`.
- Code that writes `m [0]`: `src/kernel/kernel.js`, `src/representations.js`,
  `src/refactor/grammar.js`.
- Code that knows `m`: `src/grammar.js`, `src/index.js` (Mirror,
  DotMirror), `src/fold/trace.js`, `src/fold/model.js`,
  `src/refactor/cost.js`, `src/experiments.js`,
  `modules/golden/golden_crux_transforms.js`.
- Tests (about 19 places), GRAMMAR.md, HELP.md, docs/crux-agent-guide.md,
  `modules/golden/docs/crux_tutorial.md`.
- Not counted: `crux_programs` in `dbs/locker.sqlite` on unet.run. The local
  copy has no such table.

## Rewrite rule

| Old | New |
|---|---|
| `X m [0]` | `X ^ [-1]` |
| `X m 0` | `X ^ -1` |
| `X m [c1, c2 \| t]` | `X ^ [-1] * [2c1, 2c2 \| t]` |
| `X m Y` (not a literal) | `X ^ [-1] * (Y ^ [2])` |
| `X .m [c]` | `X ^ [-1] . [2c]` |
| `X .m Y` | `X ^ [-1] . (Y ^ [2])` |

`m` and `^` have the same precedence and both associate to the left, so the
rewrite never needs new parentheses around X. Inside an `@` entry the rule is
the same: `@1..2 m 0` becomes `@1..2 ^ -1`.

The result is the same, pip for pip, except in the two cases above (a diad,
a negative timeScale on the right). There the new result is the correct one.
The migration tool reports each program whose output changes.

## Pricing

In `cost.js`, a `-1` that is the only argument of `^` (`^ -1` or `^ [-1]`)
costs 0 bits. So `^ [-1]` is 6 bits (the old `m [0]` was 7) and `^ -1` is 4
bits (`m 0` was 5). `src/refactor/grammar.js` estimates an inverted reference
`(M ^ [-1])` at 8 bits (was 9 for `(M m [0])`).

## PR sequence

1. Cost: price the inversion. Tests. Reduction-survey scores move down a
   little for programs that use `^ [-1]`. No behavior change.
2. Migration tool `tools/migrate-mirror.js`: text in, text out, like
   `migrate-at-entries.js`. `--write` for files, `--json` for string fields
   that hold programs, `--db <path>` for `crux_programs`. It checks each
   program before and after and reports any change in output. Tests.
3. Migrate: run the tool on `examples/`, `corpus/`, the Golden JSON. Change
   the three emitters to write `^ [-1]`. Tests, docs, tutorial.
4. Remove: delete `m` and `.m` from the grammar, Mirror and DotMirror, the
   `m` branches in the fold and the operator lists. Keep `m` reserved so that
   an old program gets "`m` was removed. Use `^ [-1]`." Fix the Golden
   "Reverse" transform (it wrote `m [99] m [99]`, which does nothing; use
   `* [0 | -1]`). CHANGELOG 7.0.0, `node build.js`.
5. On unet.run, after deploy (Andy runs it, with a backup):
   `node crux/tools/migrate-mirror.js --db dbs/locker.sqlite --write`.

Steps 3 and 4 must ship together for hosts: after 4, an unmigrated program
fails. Run step 5 before or with the deploy of step 4.
