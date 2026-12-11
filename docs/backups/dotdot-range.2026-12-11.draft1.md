# Ranges with `..`: replace `->`

Status: plan, 2026-12-11. Not built.

## Goal

`..` becomes the one range form in Crux. It is an inclusive range of whole
numbers, as it already is for `@` indices (`@1..2`). `->` is removed.

```text
[0..3]            -> [0, 1, 2, 3]
[3..1]            -> [3, 2, 1]
[0..2..0]         -> [0, 1, 2, 1, 0]        // chained, the joint is not repeated
[0, 3..5, 9]      -> [0, 3, 4, 5, 9]
P = 2
[P..P + 2]        -> [2, 3, 4]
{0..7}            -> one whole number from 0 to 7
{-7..7}$          -> frozen, as for any curly
[0..3|2]          -> error
```

Filling between pips that already exist is the job of postfix `s` (12.1):
`[0, 4, 1] s`, `R @ [@1..2 s]`, `[0, 2] s 1/2`. The two forms have
separate jobs:

- `..` lists a range of whole numbers: indices, curly choices, a literal run.
- `s` fills the leaps of a mot. It takes a step size, works with fractions,
  and copies the left pip's timeScale.

## Why

- One symbol means one thing. Today `->` is a range in a mot, a random range
  in curlies, and an error between mots. `..` already means an inclusive
  range in `@`.
- It removes two oddities of `->` with fractional endpoints:
  `[1/2 -> 3]` gives `[0.5, 1.5, 2.5]` (the 3 is lost), and
  `[0 -> 5/2 -> 0]` snaps back to whole steps on the way down.
- Square brackets give all of the range, in order. Curly braces give one of
  it. The two read as a pair.

## Semantics

### In a mot

- `a..b` expands to the whole numbers from a to b, inclusive, in either
  direction. `a..a` is `[a]`.
- Chains are allowed: `a..b..c...`. Each point is a target. A joint is not
  repeated. `[0..0..0]` is `[0]`.
- An endpoint is what a `->` endpoint is today: a number, arithmetic on
  numbers and on names bound to one number (`P + 2`), or a RandNum
  (`[{0, 4}..2]`).
- Every endpoint must be a whole number. A fractional endpoint, typed or
  computed, is an error. Use `s` for fractional steps.
- A range may stand next to other values: `[0, 3..5, 9]`.
- All pips of a range have timeScale 1.

### Durations: no `|` on a range

`|` may not touch a range, on any endpoint:
`[0..3|2]`, `[0|2..3]`, `[0..3|/2]` and `[0..2|2..0]` are syntax errors.
The error message gives the unambiguous forms:

```text
[0..3] * [0|2]        -> [0 | 2, 1 | 2, 2 | 2, 3 | 2]   // every pip
[0..3] @ [@3 3|2]     -> only the last pip
```

A survey of the library (2026-12-11) found no program that puts `|` on a
`->` range, so nothing in the library needs this rewrite. The migration
tool still checks for it (see below).

### In curlies

- `{a..b}` picks one whole number from a to b, inclusive, as `{a -> b}`
  does today. All seed suffixes work as now (`{0..7}?beef`, `{0..7}$`).
- Endpoints must be whole numbers. Today `{0 -> 5/2}` quietly picks from
  0 to 2; under this plan it is an error.
- Two points only. `{0..3..1}` is an error, as a chained `->` in curlies is
  today.
- RandNum positions (for example the argument of `s` or `:`) take
  `{a..b}` too: `[0, 4] s {1..2}`.

### Diads

The `Range` rule inside a diad changes from `->` to `..` with the same
meaning.

### `->` after the change

- In a mot, in curlies and in RandNum: an error that names `..`.
- Between mots (`X -> Y`): stays an error. Update the message to name `s`
  and `..`.
- `->` stays reserved as an error for a while, as `s`, `f` and `l` were in
  12.0. A later version can drop the special messages.

## Lexing

There is no clash. A decimal needs a digit after the point (`[1.]` is an
error), so `0..7` reads as `0`, `..`, `7`, as `@1..2` does today.
`P..Q` does not read as a member access, because `memberProp` takes only
`count`, `duration` and `length`. `_.count..5` and `0.5..7` (an error at
evaluation) lex as expected.

## Grammar changes (src/grammar.js)

- `RefRange` and `MotRange`: `"->"` becomes `".."`.
- `Range` (the diad and RandNum form, `-- inclusive`): `"->"` becomes `".."`.
- The `number ~ (hspaces? "->")` lookahead (about line 466) follows.
- Add error rules for `->` in the old places, and for `|` on a range
  endpoint.
- `MulExpr "->" PostfixExpr -- oldSteps` and `MulExpr ".->" PostfixExpr
  -- oldDotSteps`: keep as errors, new messages.
- Comments that describe `->` (about lines 255 to 262).

## Other places in crux/

From a grep for `->`. Many hits are comments or doc arrows; check each.

- `src/index.js`: interpreter actions for the range rules, the error table.
- `src/refactor/generators.js` (9 hits), `src/refactor/cost.js`,
  `src/refactor/report.js`: emit and price `..`. Price a range as `->` was
  priced.
- `tools/root-first.mjs`, `src/decompose.js`, `src/score/to-crux.js`,
  `tools/score-to-crux.js`, `tools/key-lane.js`: anything that writes Crux.
- `src/fold/*` and `src/kernel/kernel.js`: check whether they read range
  syntax or only mention it.
- The old migration tools under `tools/` stay as they are. They describe
  older versions.

## Migration

### Tool in the crux repo

`tools/migrate-range.js`, built on the parser like `migrate-jam.js`:

- Rewrites `->` to `..` in mot ranges, curly ranges and RandNum ranges.
- Reports, and does not rewrite, any range with a fractional endpoint or a
  `|` on an endpoint. Those need a hand rewrite (`s` or `* [0|k]`).
- Checks old and new notes under several seeds for each program, as the
  earlier tools did.
- Runs on `crux/examples` (6 files, 21 uses), tests and docs.

### Script for the library database (disrupterbox)

`scripts/migrate_crux_range.cjs`, like `migrate_crux_jam.cjs`: a dry run
from the public list route on any machine; `--write` on unet.run with a
JSON backup in `dbs/`. Andy runs the write.

Library survey (2026-12-11, text scan of the list route, comments left
out): 42 of 169 rows use `->`, 315 times in all; 92 are in curlies and 18
are chains. None has a `|` after a range or a fractional endpoint. The
tool's parse-based check is the real test.

### Order of deploy

A row with `..` does not parse under a 12.x bundle, and a row with `->`
does not parse under 13.0. Deploy the 13.0 bundle on unet.run and run the
library write together. Deploys are Andy's.

### Other dependents

- Golden: `modules/golden/crux.js` (built bundle), the cheat sheet,
  `golden_crux_browser.js`, `crux_directives.js`, `golden_crux.js`, and the
  Golden game tokenizer if it lists `->`.
- Wad and Lup: their wrappers and Lup's own examples. Not surveyed here.

### The steps factoring script

`scripts/factor_crux_steps.cjs` has had a dry run but no write. Its cut
forms read better as ranges: `([-3, 3] s, [-3, 2] s, [-4, 6] s, [3, 4])` is
`[-3..3, -3..2, -4..6, 3, 4]`. Suggest: run the range migration first, then
let the factoring script choose between `[..] s` and a `..` range by cost,
and drop the cut form. Rerun its dry run before any write.

## Docs

GRAMMAR.md (range section, curly section, precedence and letter lists),
crux-agent-guide.md, the Reference Manual entry, the Golden cheat sheet,
docs/crux-library.md (a section on the migration), CHANGELOG.

## Version

Crux 13.0.0, a breaking change. Update `package.json`, the CHANGELOG and
the built bundle `modules/golden/crux.js` in disrupterbox (commit only the
bundle there, never `crux/`).

## Tests

- The examples at the top of this plan.
- Descending ranges, `a..a`, chains with equal joints, names and
  arithmetic as endpoints, RandNum endpoints.
- Fractional endpoints are errors, in mots and in curlies.
- `|` on any endpoint is an error; the message names `* [0|k]`.
- `{0..7}` with each seed suffix; `{0..3..1}` is an error.
- `->` in each old place gives an error that names `..`.
- `@1..2` and `@1..2 s` still work.
- Diads with a range.
- The migration tool: a program with `->` gives the same notes under
  several seeds after the rewrite; fractional and `|` cases are reported.

## PRs

1. Grammar and interpreter: `..`, the errors, tests, GRAMMAR.md.
2. Migration tool in crux; run it on examples, tests and docs.
3. Emitters: refactor generators, cost model, root-first, score-to-crux,
   key-lane.
4. Agent guide, Reference Manual, CHANGELOG, version 13.0.0, built bundle.
5. disrupterbox: library script (dry run only), Golden cheat sheet and
   tokenizer, docs/crux-library.md.

## Open

1. Mixed curly lists. `{0 -> 3, 7}` is an error today ("all numbers or all
   identifiers"). Allow `{0..3, 7}` and `{0..3, 10..12}` as one list of
   choices? Small change; left out unless Andy wants it. If allowed: is each
   whole number equally likely, or each entry?
2. How long `->` stays a reserved error.
3. Whether the factoring script should prefer `..` over `s` when both cost
   the same (`[0, 4, 1] s` against `[0..4..1]`).
