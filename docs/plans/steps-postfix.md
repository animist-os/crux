# Postfix steps `s`: fill the leaps in a mot

Status: built 2026-12-10 in Crux 12.1.0. As built: the trace gives the new
pips an `s` op frame (no origin of their own); the cost model prices `s` as a
4-bit letter operator, as before; the refactor search and the root-first
search write no `s` (root-first is score-only and writes no programs, and the
refactor search has no elaboration form), so the generators are unchanged.
The Reference Manual PDF and the cheat sheet PDF are not updated.

## Goal

A postfix operator `s` that fills each leap in a mot with steps. It
expresses a Schenkerian elaboration: the notes between two structural
pips are filled in. With `@` and a range, it fills one leap only.

```text
R = [0, 1, 4, 3]
R s                 -> [0, 1, 2, 3, 4, 3]
R @ [@1..2 s]       -> [0, 1, 2, 3, 4, 3]       // that leap only
[1, 4] s 2          -> [1, 3, 4]                // stops short
[0, 4, 0] s         -> [0, 1, 2, 3, 4, 3, 2, 1, 0]
[0 | 2, 4] s        -> [0 | 2, 1 | 2, 2 | 2, 3 | 2, 4]
[0, 2] s 1/2        -> [0, 1/2, 1, 3/2, 2]
```

Note on names: "fill" already means `X : | T` (repeat to a duration, 12.0).
This operator is "steps" in the docs and code, so the two do not mix.

## Why

`R . [[0], [0 -> 2], [0], [0]]` gives the same pitches, but the writer must
count the gap by hand (4 - 1 = 3, so `0 -> 2`) and the nested mot divides
the pip's time. The neighbour form `R @ [@1 * [0, 1, 0]]` already reads as
music. The passing-tone form did not, because the steps need two
endpoints. A range target in `@` is one mot, so the two endpoints come
from the range and the operator needs no second argument.

A filled-in form is top tier in the reduction stance. A named operator
lets the cost model price it directly.

## Semantics

- `X s k` (postfix, k optional, default 1). k is a bare number, a RandNum
  or a name bound to one number, as for repeat (`X : n`). Fractions work.
- For each pair of neighbouring pips a, b in X: if |b - a| > |k|, insert
  a + k', a + 2k', ... while the value is strictly between a and b, where
  k' = |k| with the sign of b - a. The sign of k is ignored.
- Stop short: when k does not divide the gap, the last inserted pip is the
  last one before b. b is always kept.
- A gap of |k| or less is left as it is. Equal neighbours are left as they
  are.
- Time is not divided. Each inserted pip copies the timeScale of a (the pip
  on the left). The mot gets longer.
- Rests: a rest on either side of a pair means no fill for that pair.
- Diads: the step is read from the main note. Inserted pips have no diad.
- k = 0 is an error.
- On `%` and `_`: allowed where postfix `t` and `/` are, since it is a
  postfix. It changes voice lengths like `t`; follow the same rules.

Open in the build, to settle with Andy if they matter: whether the inserted
pips copy a's tag and diad (this plan says no), and what a RandNum k does
(chosen once per application, as for repeat).

## Grammar

- Remove `MulExpr stepsOp PostfixExpr -- steps` (the 12.0 error rule).
- Add to `PostfixExpr`, next to repeat:
  `PostfixExpr stepsOp (hspaces? (RandNum | NumRef | number))?  -- stepsPost`.
  A postfix cannot be followed by a bare number unless an operator comes
  between, so `R s * [3]` and `R s 2 * [3]` are not ambiguous.
- `.s` (cog steps) stays an error with its 12.0 message.
- Old programs that use `s` are not a concern (Andy, 2026-12-10). An old
  `X s [k]` is a plain parse error under the new grammar; an old `X s 2`
  runs with the new meaning. No special messages, no migration report.

## `@` entries

GRAMMAR.md says postfix operators may not follow the target directly. Relax
that: a postfix directly after the target applies to the target
(`@1..2 s`, `@1..2 s 2`, `@1..3 t`, `@2 /`). Replacement keeps its meaning
when a value comes between (`@5 [4, 3]/`). Today `@0 s` would parse as a
replacement by the name `s`. After this change it is the operator. Assigning
to `s` already gives a warning, so nothing is lost.

The range result replaces the range, as for any `@` entry whose result
changes the length. Indices stay positions in the original mot.

## Other places

- `src/index.js`: the interpreter action, the op-name table (line 260), the
  `s` entry in the reserved-letter table (line 34); remove `s` from the 12.0
  steps/fold/lens error table (line 204, `MulExpr_steps`). The legacy switch
  in `tools/migrate-steps-fold-lens.js` keeps working for `.s`, `f`, `l`, `.l`;
  check that it does not depend on `MulExpr_steps`.
- `src/fold/trace.js`: a trace node for `s`, so pip provenance and the fold
  view see the inserted pips.
- `src/refactor/cost.js` and `src/refactor/grammar.js`: price `s` as a
  top-tier elaboration (a filled-in form), at about the cost of a postfix
  `t` plus the argument when one is given.
- `src/refactor/generators.js` and the root-first search: emit `s` where a
  root's leaps are filled with passing notes, instead of `. [[0 -> k]]`.
- The Golden game tokenizer, if it lists operator letters.
- Docs: GRAMMAR.md (postfix list, precedence list, the `@` rule, the letter
  list), crux-agent-guide.md (table row and the 12.0 note), the Reference
  Manual entry, the cheat sheet in Golden, CHANGELOG.

## Version

Crux 12.1.0. Update `package.json`, the CHANGELOG and the built bundle
(`modules/golden/crux.js` in disrupterbox).

## Tests

- The examples at the top of this plan.
- Descending and mixed leaps, fractional steps, k larger than every gap,
  k = 0 (error), rests, diads, timeScales copied from the left pip.
- `@1..2 s`, `@-2..-1 s 2`, a chain `@1..2 s * 3`, and two entries that
  share a pip (error, as now).
- `X .s [2]` keeps its error. `s = [0]` still warns.
- `R s * [3]` and `R s 2 * [3]` parse as intended.

## PRs

1. Grammar and interpreter, with the `@` rule, tests, GRAMMAR.md.
2. Trace, cost model, generators, root-first search.
3. Agent guide, Reference Manual, cheat sheet, CHANGELOG, version 12.1.0.
