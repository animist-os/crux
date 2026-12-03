# Pick: take pips by index (`p`)

Status: built in 8.1.0, 2026-12-03. Rules 4 and 6 confirmed by Andy. The
example `toon p [-1 -> 0]` in the first draft was wrong: `[-1 -> 0]` is two
pips. To reverse, use `[7 -> 0]` or `[-1 -> -8]`.

## Goal

Crux can cut a mot from its ends with `\ N` and `\ -N`, and can remove a run
of pips with `@ [@a..b * []]`. It cannot take pips by position: every other
pip, a pip from the middle, the pips in a new order. Add one binary operator
that does this. A plain slice is one use of it.

The earlier slice operators (`_` in `bcb142b`, `...` in `959b4f1`) were
removed in `39d477e`. Pick does not bring back their syntax. It uses an
ordinary mot on the right, so it adds no new tokens except the letter.

## End state

`X p I` takes, for each pip of I in order, the pip of X at that index.

```
toon = [2 -> -3 -> -1]           // [2, 1, 0, -1, -2, -3, -2, -1]
toon p [4 -> 7]                  // [-2, -3, -2, -1]   (the same as toon \ -4)
toon p [-4 -> -1]                // the same, counted from the end
toon p [0, 2, 4, 6]              // [2, 0, -2, -2]     every other pip
toon p [7 -> 0]                  // toon reversed
toon p [0, 0, 7]                 // a pip can be taken more than once
toon p [4 -> 7 | 2]              // [-2 | 2, -3 | 2, -2 | 2, -1 | 2]
toon p [{0 -> 7}$]               // one pip, chosen once per run
toon p [0, 9, 1]                 // [2, 1]             index 9 is skipped
```

Rules (decided with Andy, 2026-12-03, except where marked):

1. **Index.** The step of each pip of I, truncated toward zero (as `~` and
   `\` do). Negative counts from the end: -1 is the last pip.
2. **Out of range.** An index outside X is skipped, as an `@` entry outside
   the mot is. No error. An empty X gives an empty mot.
3. **Order and repeats.** The output follows I. An index can appear more than
   once. Ranges in I work as anywhere (`[4 -> 7]`, `[7 -> 4]`).
4. **Stretch.** The timeScale of the I pip multiplies the timeScale of the
   picked pip, as with `*`. The sign is ignored (one pip reversed is the same
   pip). *(Sign rule: plan default.)*
5. **What is kept.** The picked pip keeps its step, tag, diad and key frame
   (`carryKey` with a delta of 0).
6. **Rests in I.** A rest in I gives a rest of the I pip's duration, so
   `toon p [0, r, 2]` keeps time. *(Plan default. The other choice is to skip
   it. Say if you prefer that.)*
7. **Random indices.** Curlies in I are evaluated as in any mot, with their
   usual flavours (`$`, `?`, seeds).
8. **Inside `@` entries.** `p` is a binary operator, so it works in an entry:
   `X @ [@2..5 p [-1 -> -4]]` reverses pips 2 to 5 in place.
9. **No cog form.** `.p` is not added. A cog pick has no clear meaning that
   `p` does not already give.

### Grammar

- `MulExpr pickOp PostfixExpr -- pick`, beside `-- fold` and `-- lens`.
  Same precedence as the other binary operators, left-associative.
- `pickOp = "p" ~(alnum | "_")`, lexical like `kOp` and `zipOp`, so names
  such as `pluck`, `pip` and `p2` still parse. A single-letter name `p`
  stays legal, but the guide's names rule adds `p` to the list
  `f j k l m t z`.
- `p` was the Pärt operator until 5.0.0. Programs that used it already fail
  to parse. Andy: not a concern.

### Trace and fold

Pick is an exact operator: every output pip is one operand pip, unchanged
apart from its duration. Add it to `EXACT` in `src/fold/trace.js` as `'p'`,
with a branch in `exactMap` that recomputes the indices from the evaluated I
(the second captured child) and writes, for output pip k:
`{ copy: k, index: idx[k], arg: { step: 0, ts: |I[k].timeScale| } }`.
A rest made from I (rule 6) gets an `op` frame with `exact: false` and no
operand pip, like other new pips.

Effect: a definition picked from a theme (`turn = toon p [4 -> 7]`) folds
onto the theme in the fold view. Today `\` is in `GENERIC` (`exact: false`).
Moving `\` to `EXACT` is a separate, small follow-up (see the end).

## Work

One PR, about 200 lines plus tests. No breaking change: `X p Y` is a parse
error today, so no program that parses now changes meaning.

1. **Interpreter.** `src/grammar.js`: the rule and `pickOp`. `src/index.js`:
   `class PickOp` (near `FoldOp`), the `MulExpr_pick` semantic action, and
   the `collectRepeatSuffixRewrites` and `collectTs` actions that every
   binary operator has.
2. **Trace.** `src/fold/trace.js` as above.
3. **Tests.** `test/grammar.test.js`: every example in this plan, plus an
   empty X, an empty I, fractional and negative indices, a diad, a keyed
   pip, and names `pluck`, `pip`, `p2` and `p` still parsing.
   `test/trace.test.js`: frames are exact with the right index and ts;
   `turn = toon p [4 -> 7]` folds onto `toon` in a small `#core` program.
4. **Equivalence.** Run every program in `examples/`, the corpus fixtures and
   the live `crux_programs` list before and after; all must give the same
   pips. This catches a newline or spacing case where a name `p` at the start
   of a line is read as the operator.
5. **Docs.** `GRAMMAR.md` (operator section, precedence list, examples),
   `HELP.md` (table), `README.md` (feature list), `docs/crux-agent-guide.md`
   (table in 1.5, the slice note, the names rule in 1.2, the exact list in
   1.8). Every new example is checked against the interpreter.
6. **Version.** 6.1.0. Rebuild `dist/`.

### Hosts (disrupterbox, after the crux PR)

- Golden: rebuild the bundle (`modules/golden/crux.js`). Add `p` where
  Golden lists operators: `golden_crux_game_core.js` (the labels map near
  line 354), `golden_crux_transforms.js`, `golden_crux_mot_ui.js`. Check
  that each list needs it; some only list cog operators.
- Wad: rebuild its Crux bundle. Not checked in this plan.
- Optional: use `p` in `examples/pachelbel-canon.toon.crux` only where it
  reads better than `\ -N`. `turn = toon \ -4` is fine as it is.

## Verify

- `node --test` in crux passes.
- The equivalence run in step 4 reports 0 differences.
- In local Golden: a program with `p` runs in the Crux panel, and the fold
  view of a small `#core` program shows the picked definition on its theme.

## Follow-ups (not in this PR)

- Make `\` exact in the trace (it keeps pips unchanged), so `desc = toon \ 2`
  folds onto `toon` too. Check the fold counts of BWV 578 and Pachelbel
  before and after, since stops 6 to 8 can move.
