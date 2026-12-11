# Ranges with `...` and `..`: replace `->`

Status: PRs 1 to 4 built 2026-12-11 on branch `crux-13` (Crux 13.0.0). PR 5 (disrupterbox) and the Reference Manual PDF are not done. Draft 3 (with postfix `s`) is in
`docs/backups/dotdot-range.2026-12-11.draft3.md`. Draft 1 is in
`docs/backups/dotdot-range.2026-12-11.draft1.md`.

## Goal

Two range forms replace `->`. They differ only in the ends.

- `a...b` is inclusive: a, the notes between, b.
- `a..b` is the notes between a and b, with neither end.

More dots, more notes. The same two forms work as postfix operators on a
mot that exists, and they replace postfix `s`. There is no step-size
argument.

```text
[0...3]            -> [0, 1, 2, 3]
[3...1]            -> [3, 2, 1]
[0..5]             -> [1, 2, 3, 4]
[0...2...0]        -> [0, 1, 2, 1, 0]        // a joint is not repeated
[0...2..0]         -> [0, 1, 2, 1]           // loops with no doubled 0
[0...2..0, 0]      -> [0, 1, 2, 1, 0]        // the end written out
[0, 3...5, 9]      -> [0, 3, 4, 5, 9]
[0 | 2, 0..4, 4 | 3]   -> [0 | 2, 1, 2, 3, 4 | 3]   // the ends keep their own durations
P = 2
[P...P + 2]        -> [2, 3, 4]
{0...7}            -> one whole number from 0 to 7
{0..7}             -> one whole number from 1 to 6
[0, 4, 1] ...      -> [0, 1, 2, 3, 4, 3, 2, 1]   // was [0, 4, 1] s
[0, 4, 1] ..       -> [1, 2, 3, 3, 2]
A @ [@2...3 ...]   -> the leap from pip 2 to pip 3, filled
N.indexes          -> the indices 0 to N.count - 1
```

## Why

- `->` is a range in a mot, a random range in curlies, and an error between
  mots. The dot forms have one meaning in each place, and `@` already uses
  dots for a range.
- `..` is the primitive. When a and b differ, `[a...b]` gives the pips of
  `[a, a..b, b]`, and `X ...` puts `..` between each pair of neighbouring
  pips of X. A right-open range is `[a, a..b]`. (Each written end is
  evaluated one time, so a curly end is one draw.)
- `..` gives the passing notes between two named pips with no arithmetic on
  the ends: `[P | 2, P..Q, Q | 3]`. This also removes the need for `|` on a
  range.
- One walk rule replaces three behaviours of `->` with a fractional end
  (the end lost in `[1/2 -> 3]`, the end kept in a chain, the snap to whole
  steps after a chain joint).
- A step size is rare. It is a compound operation, and it is written as
  one: `(X ^ 1/k) ... ^ k`.
- With the dots as the postfix form, `s` is not an operator letter any
  more. Its special cases go: the names that may follow `s`, and the
  `@0 [s]` form for a mot named `s`.

## Semantics

### The notes between

`between(a, b)` is the shared rule. Start at a. Step by 1 toward b. Give
each value that is strictly before b. a itself is not given. A value
within 1e-9 of b counts as b and is not given (the tolerance that times
use), so `between(0.2, 1.2000000000000002)` is nothing. The `s` of 12.2.0
already behaves this way.

```text
between(0, 4)     -> 1, 2, 3
between(4, 0)     -> 3, 2, 1
between(0, 1)     -> nothing
between(2, 2)     -> nothing
between(0, 1.5)   -> 1
between(1/2, 3)   -> 1.5, 2.5
```

Fractional ends are not an error in a mot. The walk is by 1 from the left
end, so the values keep the fraction of the left end.

A `...` range counts: it gives its right point only when the walk lands on
it (within the tolerance). `[0...11/3]` is `[0, 1, 2, 3]` and `[1/2...3]`
is `[0.5, 1.5, 2.5]`, as `->` gives in 12.x. Andy chose this on 2026-12-11
after the build: three library programs ("Windowed Walk", "test global
walk", "Super Minimal Walking") compute a range end with a division, and
Crux has no way to round down. Postfix `...` is different: it never
removes a pip, so `[0, 1.5] ...` is `[0, 1, 1.5]`.

In a chain the walk starts again at each written joint:
`[0...1.5...0]` is `[0, 1, 1.5, 0.5]`, and `[1.5..0]` is `[0.5]`. The
walk stops with an error if a step of 1 does not change the value (numbers
past 2^53), so it cannot hang.

### In a mot

- `a..b` is `between(a, b)`. It can be empty: `[0..1]` is `[]`, and
  `[3, 0..1, 4]` is `[3, 4]`.
- `a...b` is a, `between(a, b)`, and b when the walk lands on b. When a
  equals b it is one pip:
  `[2...2]` is `[2]`, as `[2 -> 2]` is today.
- Chains are allowed, and the two forms can mix: `a...b..c...d`. The values
  between each pair are always given. A point (an end or a joint) is given
  one time if a `...` count starts at it or lands on it, and is not given
  if only `..` touches it.

```text
[0...2...0]   -> [0, 1, 2, 1, 0]
[0...2..0]    -> [0, 1, 2, 1]
[0..2...0]    -> [1, 2, 1, 0]
[0..2..0]     -> [1, 1]
[0...0...0]   -> [0]
```

- Two neighbouring points that are equal and both given are one pip, as
  today: `[0...2...2...0]` is `[0, 1, 2, 1, 0]`.
- An end is what a `->` end is today: a number, arithmetic on numbers and
  on names bound to one number (`P + 2`), or a RandNum (`[{0, 4}...2]`).
  A curly in a chain is drawn one time, also when it is a joint.
- A sign belongs to a number literal. `[3...-2]` works. For a name write
  `[3...0 - P]`.
- A range may stand next to other values: `[0, 3...5, 9]`.
- All pips of a range have timeScale 1.

### Durations: no `|` on a range

`|` may not touch a range, on any end, in either form:
`[0...3|2]`, `[0|2...3]`, `[0...3|/2]`, `[0..3|2]`. The error message gives
the unambiguous forms:

```text
[0...3] * [0|2]            -> every pip
[0 | 2, 0..3, 3 | 2]       -> the two ends only
[0...3] @ [@3 3|2]         -> only the last pip
```

A survey of the library (2026-12-11) found no program that puts `|` on a
`->` range.

### In curlies

- `{a...b}` picks one whole number from a to b, inclusive, as `{a -> b}`
  does today. `{a..b}` picks one of `between(a, b)`.
- All seed suffixes work as now (`{0...7}?beef`, `{0...7}$`).
- The ends must be whole numbers. A fractional end is an error. Today
  `{0 -> 5/2}` quietly picks from 0 to 2.
- `{a..b}` with nothing between (`{0..1}`) is an error: a choice from
  nothing has no result. With names as ends (`{P..Q}`) this error comes at
  evaluation and depends on the values.
- Two points only. `{0...3...1}` is an error, as a chained `->` in curlies
  is today.
- RandNum positions take the curly forms too.

### `@` index ranges

- `@a...b` is the inclusive index range that `@a..b` is today. The rules
  for clipping, for negative indices and for a reversed range (an error)
  do not change. A mot range can descend; an `@` range cannot.
- `@a..b` selects the pips strictly between index a and index b, after
  negative indices are resolved. `@0..-1` is every pip but the first and
  the last: `[0, 1, 4, 3] @ [@0..-1 * 7]` is `[0, 8, 11, 3]`.
- Order of work: resolve negative indices against the length of the mot;
  a reversed range is an error; for `..` drop the two ends; keep the
  indices that exist. `@-5..2` on three pips selects pips 0 and 1.
- An entry whose indices are all outside the mot is skipped, as today
  (`[8, 9] @ [@4...6 * 7]` is `[8, 9]`, and so is `[8, 9] @ [@0..-1 * 7]`).
  `@0 []` still removes a pip.
- No `@` selection is an error for being empty. A `..` entry that selects
  no pip is skipped with a warning (`empty-between-selection`) that names
  the `...` form. So an old `@1..2` that the migration did not see changes
  nothing and says why. An `@` index is a written whole number today, not a
  name; the same rule holds if names are allowed later.
- An old `@1..3` that was not migrated selects only pip 2, with no error.
  The migration tool rewrites every `@a..b` it reads (library, examples,
  tests, docs). Text it does not read (Lup's own examples, Wad, scratch
  files) needs a look by hand.

### Diads

The `Range` rule changes from `->` to `...` with the same meaning, and it
takes `..` too, because the same rule gives the bare range outside
brackets: `[0 & 2...4]` is one pip with steps 0, 2, 3, 4, and `[0 & 2..5]`
has steps 0, 3, 4. `|` after a diad range keeps its present meaning; the
tests must pin `[0 & 2...4 | 2]`.

A range on the left of `&` is a fault today (`[0 -> 2 & 4]` gives the one
pip `[0 & 4]`). It is not part of this plan.

### Postfix dots (replace `s`)

- `X ...` puts `between(left, right)` between each pair of neighbouring
  pips of X. It is what `X s` is in 12.1. It never removes a pip:
  `[2, 2] ...` is `[2, 2]`.
- `X ..` gives only the notes between each pair, and not the pips of X:
  `[0, 4, 1] ..` is `[1, 2, 3, 3, 2]`. With nothing between, it is `[]`.
- New pips copy the timeScale and key context of the left pip, as `s` does
  in 12.1. This is the one difference from a typed range, whose pips have
  timeScale 1.
- Rests, nested pips and diads: as `s` in 12.1 (that leap is not filled;
  the step of a diad is its first step).
- In an `@` entry the postfix form works on the target:
  `A @ [@2...3 ...]` fills the leap from pip 2 to pip 3, and
  `A @ [@2...3 ..]` replaces the two pips with the notes between them.
- Postfix dots stand where `s` stands today: after a name, a mot literal,
  a parenthesised expression, a bare range, or an `@` target, and before
  further operators (`A ... ^ 2`, `@2...3 ... * 7`). Inside a mot they need
  parentheses, as any operator does: `[(A ...), 3]`.
- Postfix dots cannot work on the frame (`% ...`), as `s` cannot.

Range or postfix: dots that have a range end after them are a range. A
range end outside brackets is what it is today (RandNum): a number, a
curly, a parenthesised arithmetic expression, or a property such as
`N.count`. Dots that have anything else after them (an operator, `,`, `)`,
`]`, the end of the line) are the postfix form. Inside a mot, dots after a
value are always a range, so `[P..., 3]` is an error (no end).

For the builder: match the dots as one lexical token (`"..." | ".."`,
longest first), then apply the guard `~RandNum` in the syntactic rule, so
that spaces are skipped. Two separate alternatives would let `A...5` read
as `(A ..) . 5`. A line break ends the statement, so `A ...` and a `5` on
the next line are two statements.

```text
0...3            // a bare range
A ...            // postfix
A ... ^ 2        // postfix, then ^
A ... 5          // error: a bare range needs a number on the left
[P...3]          // range from P to 3
[P... -3]        // range from P to -3
0...N.count      // a bare range; the end is a property
A ...t           // postfix ..., then postfix tie
A .. .t B        // postfix .., then cog tie
@2...3 ...       // index range, then postfix
@2...3 ... * 7   // fill, then add 7
@2...3 7         // replace the two pips with 7
@2 ... 3         // error: this is the index range @2...3 with no operation
@2...3 ... 7     // error: a value cannot follow the postfix form
```

An `@` target takes at most one index range. An entry that is only a
target, with no operator and no value, is an error with its own message.

There is no step-size argument. A step size is a compound form:

```text
[1, 4] s 2                 -> error (12.2.0: [1, 3, 4])
([1, 4] ^ 1/2) ... ^ 2     -> [1, 3, 4]
[0...3] ^ 2                -> [0, 2, 4, 6]
```

- For a mot of whole-number steps the compound form gives the same notes
  as `X s k` did, also when k does not divide a gap, with durations and
  with rests (checked on 12.2.0 with `s`). It depends on fractional steps
  and on the tolerance in `between`. For a mot with fractional steps it
  can differ: `3.5 * (1/3) * 3` is 3.4999999999999996, which rounds to the
  other scale step.
- The steps are not exact in floating point for some k:
  `7 * (1/3) * 3` is 6.999999999999999, and `([1, 6] ^ 1/5) s ^ 5` is
  `[1, 6.000000000000001]` on 12.2.0. The note is the same, because a step
  is rounded to the nearest scale step. Docs must not claim equal pips. For
  this one rewrite the migration tool compares the count, time and rounded
  pitch of each note, and reports a program that differs.
- Put the whole compound form in parentheses before a following postfix
  operator: `((X ^ 1/k) ... ^ k) : 2`.
- A curly step size must be bound to a locked name first, so both factors
  use the same draw: `K = {2, 3}`, then `(X ^ [1/K]) ... ^ K`. The tool
  reports a program with a curly or an unlocked name (`K ?= ...`) as the
  step size and does not rewrite it.

`s` after the change: `X s` and `X s k` are errors that name `X ...` and
the compound form. `s` stays reserved in operator position for a while, as
in 12.0, and stays in the operator-letter list so that `A d s` does not
take `s` as the argument of `d`. `PostfixArg` stays for `d` and `a`.
`@0 [s]` still works for a mot named `s`. A later version makes `s` an
ordinary name again.

### `.indexes`

`N.indexes` is a mot of the index of each pip of N, from 0 to `N.count - 1`,
timeScale 1, and `[]` for an empty mot. `_.indexes` is deferred as
`_.count` is. Where one number is needed (`[0...N.indexes]`) the
one-number rule for names applies: an error unless the result has one pip.
`[N.indexes]` splices the mot. It replaces `[0 -> N.count - 1]` (which gives `[0, -1]` for an
empty mot today). `%.indexes` is an error: the frame has no pip count.

As with `count` and `duration`, `A . indexes` reads as the property, also
with spaces, so a mot named `indexes` after cog-add changes meaning. No
library row uses the word `indexes` (text scan). The migration tool
reports a program that has a name `indexes`.

### `->` after the change

- In a mot, in curlies, in RandNum and in a diad: 13.0 still reads `->` as
  `...` and gives a warning that names `...`. This lets the bundle deploy
  before the library write, and lets a cached 13.0 client read an old row.
  A later version makes it an error.
- The warning keeps the spelling, not every old result: `{0 -> 5/2}`
  becomes an error, and a chain with a fractional joint
  (`[0 -> 5/2 -> 0]`) no longer snaps to whole steps. The migration audit
  finds these; no library program changes its notes (all 169 rows compared
  against 12.2.0, 2026-12-11).
- Between mots (`X -> Y`): stays an error. Update the message to name postfix `...`
  and `...`.

## Lexing

- A decimal needs a digit on both sides of the point. `.5` becomes an
  error that names `0.5`; `5.` is an error today. No secret rule decides
  between `0 ... 5` and `0 .. .5`.
- With that, `0...5` is `0`, `...`, `5` and `A..5` is not cog-add
  `A . .5` any more. Today `A..5` runs as `A . .5`; no library row, example,
  test or doc uses a leading-dot decimal (text scan, 2026-12-11).
- `...` is matched before `..`.
- `P..Q` does not read as a member access, because `memberProp` takes only
  `count`, `duration`, `length` and now `indexes`. `_.count...5` lexes as
  expected.
- A bare range outside brackets works today (`0 -> 3` on its own line is
  `[0, 1, 2, 3]`), because `Range` is reachable from `PriExpr` through
  `Pip`. It keeps working, as `0...3` and `0..3`: `Range` takes both
  spellings. Its ends stay RandNum (a number or a curly), so `A...5` and
  `X ... Y` with names are parse errors, and `X -> Y` still reaches the
  old-steps error. `0..3 ...` applies postfix `...` to the range. No other grammar is
  added for it. With no leading-dot decimals,
  `A..5` outside brackets is a parse error.
- `|` on a range is legal today (`[0 -> 3 | 2]` gives every pip
  duration 2), through the `MotNum` range rules and through `Pip`. Both
  routes must become the error, and `[0 & 2...4 | 2]` (the duration of a
  diad) must still work.
- Keep the present diagnostic for `[@3 .5]`. `[A...^2]` and a bare
  `A ...5` are errors. `[0..._.count]` is accepted. The cog operators
  (`.*`, `.^`, `.j`, `.t`, `.,`, `.~`) and `A . 5` do not change.

## Grammar changes (src/grammar.js)

- `number` (about line 461): drop the `digit* "." digit+` branch; add an
  error rule for a leading-dot decimal.
- `MotRange`: `RefRangeEnd (("..." | "..") RefRangeEnd)+`. `RefRange` (the
  curly form) takes one `...` or `..`.
- `Range` (diad, RandNum and the bare range): takes `"..."` or `".."`.
- `@` range (about line 172): takes `"..."` or `".."`.
- The `number ~ (hspaces? "->")` lookahead (about line 466) follows.
- `->` in the old places: accepted, with a warning.
- Postfix `...` and `..` in place of postfix `s`, with a lookahead: not a
  number or a curly next. `s` and `s k`: error rules. Remove the rule for
  names after `s`.
- `@` entries: the postfix dots in the operator list of an entry.
- `memberProp`: add `indexes`.
- Error rules for `|` on a range end.
- `MulExpr "->" PostfixExpr -- oldSteps` and `-- oldDotSteps`: keep as
  errors, new messages.

## Other places in crux/

From a grep for `->`. Many hits are comments or doc arrows; check each.

- `src/index.js`: interpreter actions for the range rules, `between`
  shared by ranges and the postfix dots, the error table.
- `src/refactor/generators.js`, `src/refactor/cost.js`,
  `src/refactor/report.js`: emit and price `...`. Price `...` as `->` was
  priced, and `..` the same.
- `tools/root-first.mjs`, `src/decompose.js`, `src/score/to-crux.js`,
  `tools/score-to-crux.js`, `tools/key-lane.js`: anything that writes Crux.
- `src/fold/*` and `src/kernel/kernel.js`: check whether they read range
  syntax or only mention it.
- The old migration tools under `tools/` stay as they are.

## Migration

### Tool in the crux repo

`tools/migrate-range.js`, built on the parser like `migrate-jam.js`:

- Rewrites `->` to `...` in mot ranges, curly ranges, RandNum ranges and
  diads.
- Rewrites `@a..b` to `@a...b`.
- Rewrites `X s` to `X ...`, a leading-dot decimal to `0.` form, and `X s k` to the compound
  form.
- Compares the full pips, old and new, under several seeds for each
  program. A program whose pips change is reported and not rewritten.
  Known causes: a chain with a fractional joint, a `|` on an
  end.
- A range with an end that the tool cannot prove whole (a curly with a
  fraction in it, a name bound to a fraction) is reported, also when the
  sampled seeds agree.
- Runs on `crux/examples`, tests and docs.

### Script for the library database (disrupterbox)

`scripts/migrate_crux_range.cjs`, like `migrate_crux_jam.cjs`: a dry run
from the public list route on any machine; `--write` on unet.run with a
JSON backup in `dbs/`. Andy runs the write.

Library survey (2026-12-11, text scan of the list route, comments left
out): 42 of 169 rows use `->`, 315 times in all; 92 are in curlies and 18
are chains. None has a `|` after a range, a fractional end, a leading-dot
decimal, a postfix `s` or an `@` index range. The tool's parse-based check is the real test.

### Order of deploy

0. Run the parse-based audit (the dry run) on the library first, and fix
   by hand any row it reports. The dry run gives the count of `@a..b`
   entries. That count must be zero before step 1, because 13.0 reads an
   old `@1..3` as pip 2 only. The text scan found none.
1. Deploy the 13.0 bundle. It reads `->` (with a warning) and `...`.
2. Run the library write.
3. Hosts with a cached 12.x bundle cannot read a migrated row. Golden loads
   the bundle with the page, so a reload fixes it. Update Wad and Lup
   before or with step 2.

Deploys are Andy's.

### Other dependents

- Golden: `modules/golden/crux.js` (built bundle), the cheat sheet,
  `golden_crux_browser.js`, `crux_directives.js`, `golden_crux.js`, and the
  Golden game tokenizer if it lists `->`.
- Wad and Lup: their wrappers and Lup's own examples. Not surveyed here.

### The steps factoring script

`scripts/factor_crux_steps.cjs` has had a dry run but no write. Its cut
forms read better as ranges: `([-3, 3] s, [-3, 2] s, [-4, 6] s, [3, 4])` is
`[-3...3, -3...2, -4...6, 3, 4]`. Run the range migration first, then let
the factoring script choose between a mot with postfix `...` and a range by cost, and drop
the cut form. Rerun its dry run before any write.

## Docs

GRAMMAR.md (range section, curly section, `@`, postfix dots in place of `s`, properties,
numbers, precedence lists), crux-agent-guide.md, the Reference Manual
entries, the Golden cheat sheet, docs/crux-library.md (a section on the
migration), CHANGELOG.

## Version

Crux 13.0.0, a breaking change. Update `package.json`, the CHANGELOG and
the built bundle `modules/golden/crux.js` in disrupterbox (commit only the
bundle there, never `crux/`).

## Tests

- The examples at the top of this plan, and the chain table.
- `between`: ascending, descending, empty, equal ends, fractional ends.
- Names, arithmetic and RandNum as ends; a curly joint is drawn one time;
  `[3...-2]`; `[3...0 - P]`.
- `[0..1]` is `[]`; a mot that is only an empty range.
- `[0...2] : 2`, and `[A...B..A] : 2` with names.
- `|` on any end is an error in both forms; the message names the three
  forms.
- Curlies: `{0...7}` and `{0..7}` with each seed suffix; a fractional end,
  `{0..1}` and `{0...3...1}` are errors.
- `@1...2`, `@1...2 ...`, `@1...2 ..`, `@2...3 ... * 7`, negative indices, clipping, a reversed range.
  `@0..-1` on mots of 1, 2 and 3 pips (skipped, skipped, pip 1); `@0..2`;
  `@-5..2` on three pips; `@1..2`, `@1..1`, `@-2..-1` and `@0..-1` on two
  pips are skipped with a warning that names `...`; `[8, 9] @ [@4...6 * 7]`
  is skipped with no warning; `@0 []`.
- Bare ranges: `0...3`, `0..3`, `(0...3)`, `0..3 ...`, `0...3 .* B`,
  `B .^ 0..3`; `A...5`, `A ...5` and `X ... Y` are errors; `X -> Y` is the
  old-steps error; `0...3 | 2` is an error.
- `[0 & 2..5]`; `[0...N.indexes]` with one pip and with three.
- `([1, 6] ^ 1/5) ...` puts no pip in (the tolerance).
- Diads with a range, and `[0 & 2...4 | 2]`.
- Postfix dots: every 12.1 test of `s` without an argument, with `...`
  (the tests with an argument become tests of the error and of the
  migration); `X ..` (the pips go;
  equal neighbours; one pip; an empty result); `A ... ^ 2`; `A ... 5`,
  `[P..., 3]` and `% ...` are errors; `[(A ...), 3]`; `[P... -3]` is a
  range.
- `X s` and `X s 2` are errors that name the new forms; the compound form
  against the 12.2.0 results for `s k` (uneven gap, durations, rests,
  diads).
- The parses in the range-or-postfix table, each one; `A...5` and
  `A ...5` are errors and not `(A ..) . 5`; `0...(1 + 2)`; `A ... ...`,
  `A .. ...`, `A t ...`; `A ....* B` is `(A ...) .* B`; `A d s` is an
  error.
- `@2 ... 3`, `@-1 ... -1` and `@2...3 ... 7` are errors; `@2..3 ...` is
  skipped with the empty-selection warning.
- `[3.5] s 3` against the compound form: the tool reports it.
- Docs do not use `...` for "and so on" in a Crux example.
- `.5` and `-.5` are errors that name `0.5`; `A..5` and `0...5`;
  `[A...^2]`, a bare `A ...5`, `[0..._.count]`, `[@3 .5]`; each cog
  operator still parses.
- `[0...{1, 3}..0]` gives only `[0, 1]` or `[0, 1, 2, 3, 2, 1]`.
- `[0...1.5...0]`, `[1.5..0]`, and the no-progress error for a very large
  end.
- `[0...3|2]` and `[0..3|2]` are errors through every grammar path.
- `N.indexes`, an empty mot, `_.indexes`.
- `->` in each old place gives the `...` result and a warning.
- The migration tool: same pips under several seeds after the rewrite;
  fractional, `|` and unproved ends are reported.

## PRs

1. Grammar and interpreter: `...`, `..`, `between`, `@`, the number rule,
   postfix dots in place of `s`, `.indexes`, the errors and warnings, tests,
   GRAMMAR.md.
2. Migration tool in crux; run it on examples, tests and docs.
3. Emitters: refactor generators, cost model, root-first, score-to-crux,
   key-lane.
4. Agent guide, Reference Manual, CHANGELOG, version 13.0.0, built bundle.
5. disrupterbox: library script (dry run only), Golden cheat sheet and
   tokenizer, docs/crux-library.md.

## Open

1. `->` as a warning in 13.0 (this draft) or an error. The warning makes
   the deploy order safe.
2. A chain in curlies: left out.
3. Mixed curly lists, `{0...3, 7}`: an error today ("all numbers or all
   identifiers"). Left out unless Andy wants it.
4. Whether the factoring script should prefer a range over postfix `...`
   when both cost the same (`[0, 4, 1] ...` against `[0...4...1]`).
