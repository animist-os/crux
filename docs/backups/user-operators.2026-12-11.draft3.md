# User operators: definitions with holes

Status: plan, draft 3, 2026-12-11. Not built. For Crux 14.0.0, after the
13.0 range change (`docs/plans/dotdot-range.md`). The examples use the 12.2
range `->`, because those forms were run. In 13.0 `[0 -> k]` is `[0...k]`.

## Goal

A definition can leave holes. A name with holes is an operator: write it
between two operands, or after one. This gives a short name to a long
expression, such as the windows form that replaced lens.

```text
win = _ p ([0 -> $ - 1] * [0 -> _.count - $])

run = [0 -> 5]
run win 3          -> [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]
(B * A) win 4      // the left side is any expression
_ win 3            // a _ op: the windows of every voice
```

The same rule then explains `_` ops and frame ops, and removes most of the
form limits on `%`.

## Why

- The core forms of 12.0 are exact but long. `N p ([0 -> k - 1] * [0 ->
  N.count - k])` costs about 60 bits more than `N l [k]` did, and it needs a
  name on the left because `.count` reads only a name or `_`.
- Crux is most of the way there. `=` stores the expression and substitutes
  it at each use. `_` is a hole that the run fills. A name defined with `_`
  is deferred. What is missing is a way to fill the hole yourself.
- `_` ops and frame ops have separate rules for the same idea: an expression
  that waits for a mot. The limits on `%` come partly from placement and
  partly from how the first version was built. One rule shows which is which.
- A named transform is a unit of the reduction. `theme nb` says more than
  `theme @ [@1 * [0, 1, 0]]` written five times, and the score can price it
  as one symbol.

## What 12.2.0 does today

Run against `dist/crux.cjs` on 2026-12-11.

| Program | Result |
|---|---|
| `win = N p (.. K ..)`, then new `N` and `K`, then `win` | follows the new `N` and `K` |
| `A = win`, new `N` and `K`, then `A, win` | the same windows twice: the last definition wins everywhere |
| `_ p ([0 -> 2] * [0 -> _.count - 3])` as a statement | windows of every voice |
| `starts = [0 -> _.count - 3]`, then `_ p ([0 -> 2] * starts)` | works: `starts` reads the `_` of the op |
| `w = _ * [0, 7]`, then the statement `w` | error: "_ placeholder used outside of a global operation" |
| `run win 3`, `run win`, `[0, 1] $ [2]` | parse errors, so the syntax is free |
| `R @ [@1 A]` with `A = [7, 8]` | `[0, 7, 8, 4, 3]`: a name in an entry replaces the target |
| `_ * _` as a `_` op | works: a voice on the right of `*` |
| `%, % * 2` | error: `%` on the right of `,` |
| `A = % * [3, 0]` | error: `%` in an assignment |
| `K = [3, 2]`, `A = K p [0]`, `[0 -> A]` | `[0, 1, 2, 3]`: one pip of a mot works as a number |
| `crux_env('starts = [0 -> _.count - 3]')` passed to a run | the deferred name works in that run |

So late binding of names gives one "call" for each program, not more. The
`_` hole works, but only the run can fill it, and only with a whole voice.

## Design

### Holes

| Hole | Name | Filled by |
|---|---|---|
| `_` | left hole | the left operand of a call. With no call: the run, with each voice |
| `$` | right hole | the right operand of a call |
| `%` | the frame | the run only, with each placed voice |

`$` as an operand is new. `_` and `%` keep their symbols and their present
meaning.

`$` also marks a pinned curly today (`{0, 1}$`, `{0, 1}$beef`). The parser
can tell the two apart: a pin follows a `}`, and an operand never does. But
a reader should see `$` and think "right hole" each time. So the pin gets a
new mark in the same release, and `$` has one meaning. See *The pin mark*.

A name is **open** when its definition holds a hole, or holds an open name.
This is the "deferred" name of 10.2, with a new word because it now has a
second use. An open name has no value until its holes are filled. As now,
its definition is not evaluated at its statement and adds nothing to a voice.

### Calls

A **call** is an open name in operator position.

```text
X name Y           // binary: _ is X, $ is Y
X name             // postfix: _ is X
```

- A call binds like the binary operators and is left-associative.
  `A win 3 * [2]` is `(A win 3) * [2]`.
- The name has two or more characters. Single letters stay with the built-in
  operators.
- A name with `$` in its definition takes a right operand. A name with no
  `$` is postfix. The parser knows which, because a definition stands above
  its first call. So calls chain with no parentheses:
  `theme nb win 3` is `(theme nb) win 3`.
- A missing right operand is an error. So is a closed name in operator
  position: `"B" is not an operator: its definition has no _`.
- An operand is any expression that can stand beside a binary operator. No
  second argument list, no brackets, no commas: a call has a left and a
  right, as every Crux operator has.

### What an operand is inside the definition

An operand acts as a locked name for the time of the call, as if the call
wrote `_ = X` first.

- It is evaluated where the definition uses it, so its nested structure is
  kept: `[0 -> 9] shape [[0, 0], [0, 0, 0, 0], 0, 0]` with `shape = _ . $`
  works as the written dot does.
- It makes its random choices once for the call. `twice = _, _` on
  `[{0 -> 9}]` gives the same note twice. A `_` op already behaves this way.
- `_.count`, `_.duration`, `$.count` and `$.duration` measure it. So the
  "left side must be a name" limit of the windows form goes away.
- It is evaluated in the place of the call, not in the definition. So an
  operand can hold the caller's own `_`: `_ win 3` in a `_` op, or
  `deep = _ win $ * [0, 7]`.

### Open names as operands

An open name used as an operand, not as an operator, is substituted with its
holes open. The holes take their meaning from where it stands. This is what
12.2 does with `starts` above. It lets a definition use helper names:

```text
size = $ p [0]
reps = $ p [1]
winr = _ p (([0 -> size - 1] : reps) * [0 -> _.count - size])

run winr [3, 2]    -> [0, 1, 2, 0, 1, 2, 1, 2, 3, 1, 2, 3, ..]
```

This is the lens that repeats each window, with two values in one right
operand and no multi-parameter form. The written-out expression gives these
notes in 12.2.

A definition can fix one side of another operator: `win3 = _ win 3`.

### Calls in `@` entries

An entry takes a call as it takes an operator. `_` is the target, as a mot.

```text
nb = _ * [0, 1, 0]
R = [0, 1, 4, 3]
R @ [@1 nb]              -> [0, 1, 2, 1, 4, 3]     // as R @ [@1 * [0, 1, 0]]
R @ [@1 nb * [0, 7]]     // a call in a chain
R @ [@0..1 win 2]        // a binary call on a range
```

A closed name in an entry still replaces the target (`@1 A`). An open name
is a call. The reader must know which kind of name it is. The parser knows.

### The body's own choices

The assignment decides, as for any name (decided 2026-12-11).

- `shove = _ * [{0 -> 7}]`: every call replays the same choices.
  `A shove, B shove` moves A and B by the same amount.
- `shove ?= _ * [{0 -> 7}]`: every call chooses again.
- `:=` evaluates at its statement, and a hole has no value there. `:=` with
  a hole is an error that names `=` and `?=`.

### The pin mark

The frozen and frozen-seeded curlies move from `$` to a new mark. The mark
is not chosen (open question 1). With `&` as the example:

| | 13.0 | 14.0 |
|---|---|---|
| open | `{0, 1}` | `{0, 1}` |
| seeded | `{0, 1}?beef` | `{0, 1}?beef` |
| frozen | `{0, 1}$` | `{0, 1}&` |
| frozen-seeded | `{0, 1}$beef` | `{0, 1}&beef` |

- This is a breaking change, so the release is 14.0.0, not 13.1.0.
- `{0, 1}$` becomes an error that names the new mark.
- `tools/migrate-pin.js` rewrites old programs and compares the notes, in
  the form of the other migrate tools. A script in disrupterbox does the
  library on unet.run.

### What Crux still does not have

- No recursion. A name in its own definition means its earlier value, as now.
- No conditions and no loops.
- No arguments past left and right.

A user operator is a substitution with two slots. It adds no new kind of
computation to the language.

## `_` under this rule

A statement that holds a `_` that no call fills is a `_` op. The run fills
the hole once for each voice. That is the present rule in new words. Two
things change:

- A statement that is an open name alone (`w`, with `w = _ * [0, 7]`) is a
  `_` op. Today it is an error.
- `_ win 3` and `win3` (from above) are `_` ops.

Nothing that runs today changes.

## `%` under this rule

`%` is a hole that only the run fills, with each placed voice. A statement
that holds `%` is a frame op. The limits of 12.0 fall into two groups.

**Limits that come from placement. They stay.**

- After each frame op all voices last the same time. The run checks this.
- An operator that depends on pip positions gives odd results on a placed
  voice, because of its pad rests. `p`, `@`, `\`, `~`, `z` and the cog
  operators still refuse a frame on their left.
- A placed voice holds positive time. So `%` on the right of `*` or `^`
  never reverses the left mot.
- The right side of a frame op makes its choices once for all voices.
- `_` ops run before placement and frame ops after. A run-filled `_` and a
  `%` do not share a statement.

**Limits that came from the first build. They go.**

| Today | 14.0 |
|---|---|
| `%` is the leftmost operand only | `%` can stand where any operand can, any number of times |
| `%, % * 2` is an error | legal: the frame, then the frame 2 steps up. The same notes as `% * [0, 2]` |
| `%, % * [0 \| -1]` is an error | legal: the frame, then the frame backward |
| `A = % * [3, 0]` is an error | `A` is an open name. The statement `A` is a frame op |
| `[0, 7] * %` is an error | legal: the frame as the pattern. The length check decides |
| no way to name a frame transform | `echo = _, _ * 2` then `% echo` |

`%` on the right is legal for every operator (decided 2026-12-11). The
operators that refuse a frame on their left still do. After each frame op
the run checks that all voices last the same time, as now. That check is
the one guard for a `%` on the right.

To make these rules hold inside a call, the check moves from the parse to
the run. A placed voice carries a mark. The result of an operator with a
marked operand carries it too, and holds positive time, as the path from
`%` does today. An operator that refuses the frame gives its present error
when its operand has the mark. So `% win 3` is refused, because `win` uses
`p`, with the same message as `% p [0]`. The errors keep the line and column
of the statement.

So `_` is covered in full. `%` is covered in its form. Its remaining limits
are facts about placed voices, and each one has a reason you can state.

## Grammar

- `MulExpr`: one new alternative for a call, where the name is an `ident`
  of two or more characters. It comes after the built-in operator
  alternatives.
- `$` is a primary, as `_` is. `$.count` and `$.duration` join
  `MemberAccess`. The pin rule (`seedSuffix`) does not change.
- A run of calls is parsed as a flat list of operands and names. The
  semantic action groups it from left to right with the set of open names
  that the parser keeps (`_deferredNames`).
- `AtIndexEntry`: an open name can stand where an operator can.
- Inside a mot, `$` can stand where a name can, with arithmetic: `[0 -> $ - 1]`.
- Newlines already end a statement, so `A` and `win` on two lines do not
  join. The builder checks parentheses and mots that span lines.

No existing rule changes. Each new form is a parse error in 12.2.

## Trace, fold and cost

- Trace: a call is a use of a definition, as a reference is. The pips of an
  operand keep their origins. The operators of the body add their frames as
  they do now. The trace stays exact.
- Fold view: a call shows as its name on its operands. No new level.
- Cost: a call costs its name, as a reference does, plus its right operand.
  The definition is paid once. `src/refactor/cost.js` reads `$` as an
  operand symbol.
- The refactor search and the root-first search do not write calls in 14.0.

## Hosts

- `crux_env` already carries deferred names to another run. So a host can
  keep a shared set of operators (Lup's global Crux panel, a Golden prelude).
  Nothing in Crux changes for this.
- Golden: the editor tokenizer, the cheat sheet and the tutorial learn `$`
  and calls. The hover provenance comes from the trace.
- Wad: takes the new bundle. No API change.

## Compatibility

One break: a pinned curly needs the new mark, and `tools/migrate-pin.js`
rewrites it. No other program that runs in 13.0 changes its notes. Each
new form is an error today. One error text changes ("_ placeholder used outside of a global
operation" becomes a `_` op or a message about the unfilled hole). The
builder runs the library and `examples/` before and after and compares the
notes under four run seeds, as the 12.0 migration did.

## PR sequence

1. **Pin mark.** The new mark, the `$` error, `tools/migrate-pin.js`.
2. **Calls.** Grammar, `$`, operand binding, open names as operands, the
   open-name statement as a `_` op, calls in `@` entries, errors. Tests in `test/user-operators.test.js`.
3. **Trace, fold, cost.** Exact trace through a call. Cost of a call and of `$`.
4. **Frame.** The mark, `%` in any operand position, open names with `%`,
   calls on `%`. The parse-time form check goes. `test/frame-ops.test.js` grows.
   Codex review: this PR changes checks that exist.
5. **Docs and examples.** `GRAMMAR.md`, `HELP.md`, `docs/crux-agent-guide.md`,
   `CHANGELOG.md`, one Reference Manual page. `examples/lens.crux` uses `win`.
6. **Golden** (in disrupterbox): the built bundle, tokenizer, cheat sheet,
   tutorial.

## Decided (2026-12-11)

- The right hole is `$`, and `$` means nothing else. The pin of a curly
  gets a new mark.
- A call is a bare name: `run win 3`.
- `=` and `?=` decide the choices of a definition with holes.
- The thing is a **user operator**. "Macro" says how it works, but every
  `=` name is already a macro. "Function" suggests arguments and recursion.
- `%` is legal on the right of every operator.
- Calls work in `@` entries, in 14.0.

## Open questions

1. **The pin mark.** Candidates, each a parse error after a `}` today:
   `&` (no other meaning in Crux), `!` (reads as "hold", but it is the voice
   separator), `==` or `<>` (two characters, no other meaning). Not `'`,
   `"` or a backtick: they clash with JS strings, as `\` does.
2. **Two values on the right.** The helper-name form (`size = $ p [0]`)
   works with no new syntax. Is it readable enough?
