# Postfix delay `d` and anticipation `a`

Status: built 2026-12-11 in Crux 12.2.0. As built: one class,
`BoundaryShift`, for both; in the trace it is a generic operator; `d` is a
postfix only when neither `[` nor `|` follows, so the 11.1 jam forms
`X d [..]` and `@i d | v` still reach their error (and tools/migrate-jam.js).

## Goal

Two postfix operators that express the Schenkerian rhythmic elaborations:
delay (a note arrives late; the note before it holds over) and
anticipation (a note arrives early; the note before it is cut short). They
move the boundary between two pips and keep the total time. With `@` and a
range of two pips, they act on one boundary, as `@1..2 s` fills one leap.

```text
R = [0, 1, 2, 3]
R @ [@0..1 d]      -> [0 | 3/2, 1 | /2, 2, 3]
R @ [@0..1 d 1]    -> [0 | 3/2, 1 | /2, 2, 3]
R @ [@0..1 d 2]    -> [0 | 7/4, 1 | /4, 2, 3]
R @ [@0..1 a]      -> [0 | /2, 1 | 3/2, 2, 3]
R @ [@0..1 a 2]    -> [0 | /4, 1 | 7/4, 2, 3]
R d                -> [0 | 3/2, 1, 2, 3 | /2]     // every inner boundary later
R a                -> [0 | /2, 1, 2, 3 | 3/2]     // every inner boundary earlier
R d 0              -> R
```

## Why a range in `@`

An `@` entry gives its operators only the target, as a mot. `@1 d` would
see `[1]` alone and could not lengthen pip 0. Letting it reach outside the
target would break two rules of `@` (the target is a mot; entries do not
share pips). A range of two pips gives the operator both sides of the
boundary, with no change to `@`. This is the same move as `@1..2 s`.

## Semantics

`X d n` and `X a n`, postfix. n is optional, default 1. n is a number of
0 or more (a whole number in practice; any number works); a negative n is
an error. Let f = 1 - 2^-n (n = 1: f = 1/2; n = 2: f = 3/4; n = 0: f = 0).

For each boundary between neighbouring pips L and R, using the durations
of X before the operator (not the running result):

- `d`: the boundary moves later by f times the duration of R. R keeps
  2^-n of its time, and L gets the rest.
- `a`: the boundary moves earlier by f times the duration of L. L keeps
  2^-n of its time, and R gets the rest.

So on a whole mot, pip j under `d` loses f of its own time at its start
(if it is not the first) and gains f of the next pip's time at its end (if
it is not the last). Under `a` it loses f of its own time at its end and
gains f of the previous pip's time at its start. A duration never goes
below 0, and the total time of X is the same.

- Steps, tags, diads and keys are kept. Only timeScales change.
- Rests are pips like any other: delaying a note after a rest lengthens
  the rest.
- Durations are |timeScale|; a negative timeScale keeps its sign.
- A boundary with a nested pip on either side is left as it is.
- A mot of one pip, or no pips, is unchanged. In an `@` entry, a single
  target (`@1 d`) is an error that says to write a range of two pips
  (`@0..1 d`), so the first thing a writer tries does not pass in silence.
- `% d` and `% a` are errors: the boundary between a pad rest and the first
  note would move, so the result depends on where the pad rests are.
- `>` (displace) is unchanged.

## Grammar

The argument is the same as for `s`: a number, a fraction, a parenthesised
expression, a curly, or a name that is not an operator letter. Rename
`StepsArg` to `PostfixArg` and share it.

```
| PostfixExpr delayOp ~"[" PostfixArg   -- delayArg
| PostfixExpr delayOp ~"["              -- delayBare
| PostfixExpr anticOp ~"[" PostfixArg   -- anticArg
| PostfixExpr anticOp ~"["              -- anticBare

delayOp = "d" ~(alnum | "_")      // the same letter as durOp
anticOp = "a" ~(alnum | "_")
```

- `d`: since 11.1 a parse-only error that names `.j`. The binary
  `X d [..]` stays that error, as `X s [k]` does. `.d` stays an error.
  Rename `durOp` / the 11.1 error text so the message also names the new
  postfix.
- `a` is new. Add it to `opLetter` (so `X s a` is `(X s) a`) and to
  `RESERVED_OPERATOR_NAMES` (an assignment `a = ...` warns, as `s = ...`
  does). Programs that use `a` as a name keep working: an operator letter
  only takes effect right after an operand. At least 3 files in
  crux/examples assign to `a` and will get the warning.

## Other places

- `src/index.js`: classes `DelayOp` and `AnticipateOp` (or one class with a
  direction), parse actions, the two other semantics
  (`collectRepeatSuffixRewrites`, `collectTs`), `FRAME_OP_REFUSED`, the
  `@` single-target check in `AtIndexEntry_chain`, exports.
- `src/fold/trace.js`: both as exact operators if the trace can say so (the
  pips are the operand pips with new durations), else GENERIC.
- `src/refactor/cost.js`: add `a` and `d` to `LETTER_OPS` (4 bits).
- Docs: GRAMMAR.md (postfix section, precedence, `@` rules, letters, the
  grammar copy), crux-agent-guide.md (table rows, the `@` note, letters),
  Golden tutorial (a section next to Steps (fill), precedence), CHANGELOG.

## Version

12.2.0. If 12.1.0 is still unreleased when this is built, Andy may prefer
to fold both into 12.1.0.

## Tests

- The examples at the top.
- Uneven durations: `[0 | 2, 1, 2 | /2] d` and `a`, each pip checked by
  the rule above; total time kept.
- n = 0 (unchanged), n = 3, a fraction n, a name, a curly; negative n is an
  error.
- Rests: `[r, 0] d` -> `[r | 3/2, 0 | /2]`. Diads and keys kept.
- `@0..1 d`, `@-2..-1 a 2`, `@1..2 d * [2]` (chain), `@1 d` is an error
  that names the range form.
- `% d` is an error. `X d [1]` and `.d` keep their errors.
- `a = [1]` warns; `a * [2]` still works as a name; `X s a` parses as
  `(X s) a`.
- Binding: `[0, 1] d * [| 2]`, `[0, 1] d t`.

## PRs

1. Grammar, interpreter, `@` single-target error, tests, GRAMMAR.md.
2. Trace, cost model, agent guide, tutorial, CHANGELOG, version, bundle.
