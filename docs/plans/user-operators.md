# User operators: definitions with holes

Status: approved 2026-12-11, draft 6. Built. PRs 1 to 6 are committed here
(dafa8ad to 694bef0), and the version is 14.0.0. PR 7 is committed in the
hosts: Golden in disrupterbox 119129aa3, Wad d6362bd and 90d521f (Wad
0.8.23). The library on unet.run is migrated (2026-12-12): the 14.0 deploy
went first, then the 13.0 write (with a fix to its parse check, disrupterbox
e38b5b244), then the 14.0 write. A dry run of each script from the routes
then finds nothing to change. The 11 rows that did not run before are left
alone. See *Where the build stands* and *PR 7 scope* at the end. Draft 4 folded in a review
by gpt-6.2-astra (16 findings, see *Review*). Draft 3 is in
`docs/backups/user-operators.2026-12-11.draft3.md`. The examples use the
12.2 range `->`, because those forms were run. In 13.0 `[0 -> k]` is
`[0...k]` and `@0..1` is `@0...1`.

## Goal

A definition can leave holes. A name with holes is a **user operator**:
write it between two operands, or after one. This gives a short name to a
long expression, such as the windows form that replaced lens.

```text
win = _ p ([0 -> $ - 1] * [0 -> _.count - $])

run = [0 -> 5]
run win 3          -> [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]
(B * A) win 4      // the left side is any expression
_ win 3            // a _ op: the windows of every voice
```

`run win 3` puts `run` in `_` and `3` in `$`. It is the old `run l [3]`.

The same rule then explains `_` ops and frame ops, and removes the form
limits on `%`.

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
| `run win 3`, `run win` | parse errors, so the call syntax is free |
| `%, % * 2` | error: `%` on the right of `,` |
| `A = % * [3, 0]` | error: `%` in an assignment |
| `K = [3, 2]`, `A = K p [0]`, `[0 -> A]` | `[0, 1, 2, 3]`: one pip of a mot works as a number |
| `crux_env('starts = [0 -> _.count - 3]')` passed to a run | the deferred name works in that run |
| `keep = _`, then `_ @ [@1 keep]` on `[1, 2, 3]` | `[1, 1, 2, 3, 3]`: an open name in an entry replaces the target with the voice |
| `hold := _`, then `_, hold` on `[1, 2]` | `[1, 2, 1, 2]`: `:=` with a hole acts as `=` |
| `[{0, 1}&2]`, `[0&2&4, 1]` | run: `&` joins the notes of a diad |
| `{0 -> 7}$beef` twice in a mot, then with one more space before the second | the second draw changes: a seeded draw depends on its place in the source |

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
meaning. `$` also marks a pinned curly today. That mark changes, so `$` has
one meaning for a reader. See *The pin mark*.

### Free holes

Each expression has a set of **free holes**: the holes that nothing in the
expression fills. The parser computes it. It decides three things that
draft 3 mixed: how many operands a name takes, whose holes a name reads, and
when a statement runs.

- A hole written in the expression is free.
- A name used as an operand adds the free holes of its definition. It is
  substituted with those holes open, as `starts` is today.
- A call fills the `_` and `$` of the name it calls. It adds the free holes
  of its own operands, and a free `%` of the name.

```text
win  = _ p ([0 -> $ - 1] * [0 -> _.count - $])     free: _ $    binary
win3 = _ win 3                                     free: _      postfix
size = $ p [0]                                     free: $      a helper
take = _ p size                                    free: _ $    binary
echo = %, %                                        free: %      a frame op when it is a statement
```

A name is **open** when its definition has a free hole. This is the
"deferred" name of 10.2, with a new word because it now has a second use.
Its definition is not evaluated at its statement and adds nothing to a voice.

### Calls

A **call** is an open name in operator position.

```text
X name Y           // binary: the name has a free _ and a free $
X name             // postfix: the name has a free _ and no free $
```

- The name has two or more characters. Single letters stay with the built-in
  operators.
- A name with a free `$` and no free `_` (such as `size`) is a helper. In
  operator position it is an error that says so. So is a closed name, a name
  whose only free hole is `%`, and a call with a missing right operand.
- A free `$` in a statement is an error. Only a call fills `$`.
- An operand is any expression that can stand beside a binary operator. A
  call has a left and a right, as every Crux operator has.

Precedence: a call binds as the binary operators do, left to right.

| Written | Read as |
|---|---|
| `A nb win 3` | `(A nb) win 3` |
| `A nb t` | `(A nb) t` |
| `A win B t` | `A win (B t)` |
| `A win 3 * B` | `(A win 3) * B` |
| `A z B win 3, C` | `(A z (B win 3)), C` |

Three limits keep the present readings:

- After `d`, `a` and the other built-in operators that take a name as their
  argument, a name is that argument, as now: `[0, 2] a cnt`. To call after a
  bare `d`, write `(A d) nb`.
- Inside a mot, a call stands in parentheses: `[(A win 2), 9]`. A bare
  `[A win 2, 9]` is an error that names the parentheses. So mot arithmetic
  keeps its two readings (`[A * 2, A * [2]]` gives `[6, 5]` for `A = [3]`).
- `$` in a mot stands where a name can, with arithmetic: `[0 -> $ - 1]`. As
  for a name, an operand of one pip is a number there.

### The shape of a call is fixed where it is written

The parser fixes each call as postfix or binary from the definition that
stands above it. A later redefinition is still looked up at the use, as for
any name. If its shape differs, the run gives an error at the call.

```text
op = _
wrap = _ op
op = _, $
[1] wrap           // error: "op" took no right operand where "wrap" calls it
```

A name in its own definition means its earlier value, in a call too:
`op = _` then `op = (_ op), [7]` then `[2] op` gives `[2, 7]`.

### What an operand is inside the definition

An operand is a lazy binding: the operand's expression, with the hole
bindings of the place of the call.

- It keeps its nested structure. `[0 -> 9] shape [[0, 0], [0, 0, 0, 0], 0, 0]`
  with `shape = _ . $` works as the written dot does. The dot operator reads
  the structure through the binding, as it does through a name.
- `_.count`, `_.duration`, `$.count` and `$.duration` measure it. In 13.0
  `.indexes` does too. So the "left side must be a name" limit of the
  windows form goes away.
- It reads the holes of the caller, not of the body. In
  `first = _ p [0]`, `pair = _, $`, `outer = [9] pair first`, the call
  `[4, 5] outer` gives `[9, 4]`: `first` reads the `_` of `outer`.
  `_ win 3` in a `_` op reads the voice.

### Helper names

An open name used as an operand reads the holes of the place where it
stands. This lets a definition use helper names:

```text
size = $ p [0]
reps = $ p [1]
winr = _ p (([0 -> size - 1] : reps) * [0 -> _.count - size])

run winr [3, 2]    -> [0, 1, 2, 0, 1, 2, 1, 2, 3, 1, 2, 3, ..]
```

This is the lens that repeats each window, with two values in one right
operand and no multi-parameter form. `winr` is binary because `size` has a
free `$`. The written-out expression gives these notes in 12.2.

### Random choices

The assignment decides for the body, as for any name.

- `shove = _ * [{0 -> 7}]`: every call replays the same choices.
  `A shove, B shove` moves A and B by the same amount.
- `shove ?= _ * [{0 -> 7}]`: every call chooses again.
- `:=` with a hole acts as `=`, as it does today. It stays deprecated.

Each lock has one owner:

- One record for each locked definition, shared by all its calls.
- One record for each operand of each call. An operand makes its choices
  once for the call, so `[{0 -> 9}] twice` with `twice = _, _` gives one note
  twice. Two calls have two records, so their operands choose apart.
- An operand that is a locked name keeps the record of that name.

Test: `op = _, [{0, 1}], _` with `[{10, 11}] op, [{20, 21}] op`. The middle
note is the same in both calls. Each call repeats its own outer note.

### Calls in `@` entries

An entry takes a call as it takes an operator. `_` is the target, as a mot.

```text
nb = _ * [0, 1, 0]
R = [0, 1, 4, 3]
R @ [@1 nb]              -> [0, 1, 2, 1, 4, 3]     // as R @ [@1 * [0, 1, 0]]
R @ [@1 nb * [0, 7]]     // a call in a chain
R @ [@0..1 win 2]        // a binary call on a range
```

- A closed name in an entry still replaces the target: `@1 A`,
  `@1 beat * [2]`.
- An open name in an entry is a call. **This is a break** (accepted
  2026-12-11). Today
  `@1 keep` with `keep = _` replaces the target with the voice. That reading
  is written `@1 [keep]` from 14.0, which gives the same notes today.
- The parser fixes the kind of each entry, as it fixes the shape of a call.

### What Crux still does not have

- No recursion. No conditions and no loops.
- No arguments past left and right.

A user operator is a substitution with two slots. It adds no new kind of
computation to the language.

## `_` under this rule

A statement with a free `_` is a `_` op. The run fills the hole once for
each voice. That is the present rule in new words. Two things change:

- A statement that is an open name alone (`w`, with `w = _ * [0, 7]`) is a
  `_` op. Today it is an error.
- `_ win 3` and `win3` are `_` ops.

## `%` under this rule

A statement with a free `%` is a frame op. The run fills the hole once for
each placed voice. The free holes of each statement give its phase before
any voice is evaluated:

| Statement | Free holes | Phase |
|---|---|---|
| `[1] echo2` with `echo2 = _, _` | none | a voice |
| `_ echo2` | `_` | `_` op, before placement |
| `% echo2`, or `echo` with `echo = %, %` | `%` | frame op, after placement |

A definition with `%` that no statement uses does not put the frame in use.
`%.duration` and `X : %` are reads of a number, as now. They are not holes.

**Limits that come from placement. They stay.**

- After each frame op all voices last the same time. The run checks this.
- An operator that depends on pip positions gives odd results on a placed
  voice, because of its pad rests. `p`, `@`, `\`, `~`, `z` and the cog
  operators still refuse a frame on their left.
- The right side of a frame op makes its choices once for all voices.
- `_` ops run before placement and frame ops after. A free `_` and a free
  `%` do not share a statement.

**Limits that came from the first build. They go.**

| Today | 14.0 |
|---|---|
| `%` is the leftmost operand only | `%` can stand where any operand can, any number of times |
| `%, % * 2` is an error | legal: the frame, then the frame 2 steps up. The same notes as `% * [0, 2]` |
| `%, % * [0 \| -1]` is an error | legal: the frame, then the frame backward |
| `A = % * [3, 0]` is an error | `A` is an open name. The statement `A` is a frame op |
| `[0, 7] * %` is an error | legal: the frame as the pattern |
| no way to name a frame transform | `echo2 = _, _ * 2` then `% echo2` |

### The mark

The check moves from the parse to the run, so that it holds inside a call.

- A placed voice carries a mark. A result made from a marked operand
  carries it too: through operators, calls, names and `,`.
- A marked result holds time that is not negative, before the next operator
  reads it. So `[1, 2] * (%, [0 | -1])` cannot reverse through the frame.
- An operator that refuses the frame gives its present error when its
  **left** operand has the mark. `([0, 7] * %) p [0]` is refused at `p`.
  `% win 3` is refused, because `win` uses `p`. `[0, 7] p %` runs.
- `.count` of a marked operand is the error of `%.count`. `.duration` of a
  marked operand is the time of that operand. `%.duration` stays the frame
  duration.
- An error names the call and the operator in the body, with both places.

### `%` on the right

`%` is legal on the right of every operator (decided 2026-12-11). What that
means for each kind:

- `*`, `^`, the cogs, `p`: the placed voice is the pattern, pad rests
  included. Two voices of the same time can give different notes:
  `[7, 9] p %` follows the pips of each voice. This is the meaning of the
  decision, not a fault.
- `@`: `[1] @ %` is the ordinary error for a right side that is not a list
  of entries. `%` works as a value in an entry: `[1] @ [@0 %]`.
- Guards before the equal-time check: a time that is not finite is an
  error (`% * [0 | /0]` gives infinite time today), an empty pattern on the
  right of a cog is a Crux error (`[1] .^ []` is a JavaScript error today),
  and a frame op makes at most 100000 pips, as a fill does.

### Choices in a frame op

The right side of a frame op chooses once for all voices. With calls and
with `%` on the right, one voice can evaluate a curly more times than
another (`([{1, 2}] * %), [{8, 9}]`: `*` evaluates its left once for each
pip of the voice). So the shared record is keyed by the place of the curly
in the source and its evaluation number there, not by order alone. An
operand record inside a frame op is shared across the voices in the same way.

## Grammar and resolution

One new Ohm alternative cannot do this, because Ohm matches the whole
program before the semantic actions know which names are open.

- The grammar reads a run of operands, names, built-in operators and
  postfixes as a neutral sequence, with the source place of each part.
- A resolution pass groups each sequence. It walks the statements in order
  with a table of signatures: for each name, its free holes. It gives the
  trees in the table under *Calls*, the kind of each `@` entry, and the
  phase of each statement.
- The table starts from the bindings a host passes (`seedEnv`), so an
  operator from a prelude resolves. Today `crux_interp` and `crux_env` parse
  before they read `seedEnv`. `parse` with no bindings reports a call of an
  unknown name as an error.
- `$` is a primary, as `_` is. `$.count`, `$.duration` join `MemberAccess`.
- `seedSuffix` takes `==` for a pin. `$` after a `}` is an error that names
  `==`.
- Names match whole, with underscores. Newlines and `;` end a statement, as
  now.

No rule for a form that parses today changes, except the two breaks below.

## The pin mark

The frozen and frozen-seeded curlies move from `$` to `==` (decided
2026-12-11). It reads as "stays the same".

| | 13.0 | 14.0 |
|---|---|---|
| open | `{0, 1}` | `{0, 1}` |
| seeded | `{0, 1}?beef` | `{0, 1}?beef` |
| frozen | `{0, 1}$` | `{0, 1}==` |
| frozen-seeded | `{0, 1}$beef` | `{0, 1}==beef` |

A seeded draw depends on its place in the source, and `==` is one
character longer than `$`. So in a migrated program a seeded or
frozen-seeded curly that stands after a pin can draw a different value. The
migrate tool lists each program whose notes change. The program stays
deterministic: it gives its new notes on every run.

## Trace, fold and cost

- Trace: a call is a use of a definition, as a reference is. The pips of an
  operand keep their origins. Each operator of the body keeps the exactness
  it has now. A rest made by pad rests on the right has no literal origin.
  The trace runs with the same seed and the same `seedEnv` as the run.
- Fold view: a call shows as its name on its operands. No new level.
- Cost: a call costs its name, as a reference does, plus its right operand.
  The definition is paid once. `src/refactor/cost.js` gets tokens for `_`,
  `$`, `%` and the pin mark, and reads the sign of an operand after a name
  as part of the number.
- The refactor search and the root-first search do not write calls in 14.0.

## Hosts

- A host can keep a shared set of operators and pass it as `seedEnv` (Lup's
  global Crux panel, a Golden prelude). This needs the signature table above.
- Golden: the editor tokenizer, the cheat sheet and the tutorial learn `$`,
  calls and the pin mark. The hover provenance comes from the trace.
- Wad: its own build of the bundle and its bundled examples.

## Compatibility

Two breaks, each with a rewrite that keeps the notes:

| Break | Rewrite |
|---|---|
| a pinned curly needs `==` | `{0, 1}$beef` to `{0, 1}==beef`. Seeded draws after it can change |
| an open name in an `@` entry is a call | `@1 keep` to `@1 [keep]` |

`tools/migrate-user-operators.js` does both, in the form of the other
migrate tools. It runs the old text under the old bundle and the new text
under the new one, and compares whole pips: steps, times, rests, diads and
keys, with the section and frame durations. It lists what it cannot compare.
A script in disrupterbox does the library on unet.run.

Every other new form is an error today.

## PR sequence

1. **Resolution.** The neutral sequence, free holes, the signature table,
   `seedEnv` in resolution. No new behaviour: every program gives the same
   notes. Codex review.
2. **Pin mark and the migrate tool.** The new mark, the `$` error, the `@`
   rewrite.
3. **Calls.** `$`, lazy operands, lock records, helper names, the open-name
   statement, calls in `@` entries, errors. `test/user-operators.test.js`.
4. **Trace, fold, cost.** With the tests under *Tests*.
5. **Frame.** The mark, `%` in any operand position, phase from free holes,
   the guards, the choice key. `test/frame-ops.test.js` grows. Codex review.
6. **Docs and examples.** `GRAMMAR.md`, `HELP.md`,
   `docs/crux-agent-guide.md`, `CHANGELOG.md`, one Reference Manual page.
   `examples/lens.crux` uses `win`.
7. **Hosts.** Golden (bundle, tokenizer, cheat sheet, tutorial, prelude) and
   Wad (bundle, examples), each in its own repo.

## Tests

Each example in this plan is a test. Also:

- Grouping: the five rows under *Calls*, `(A d) nb`, `[(A win 2), 9]`,
  `[A * 2, A * [2]]` unchanged, `[0, 2] a cnt` unchanged.
- Free holes: `win3`, `take`, `post = _, size` needs a right operand.
- Scope: the `outer` example. Redefinition: the `wrap` error and the
  previous-self example.
- Locks: the `op` example, with `?=`, and with a locked helper inside `?=`.
- Frame: voices of the same time with different pips, for each operator
  with `%` on the right. The mark cases. `% howmany` with
  `howmany = _.count`. Choices shared across voices with a call on the right.
- Trace: `twice = _, _` on `[4]` gives two pips with the origin of `4` and
  different uses. `[4] * %` gives no literal origin to a pad rest.
- Cost: the bits of `op = _ * $` then `[2] op -3`.
- Hosts: a layered `crux_env`, a local name that shadows a prelude name, a
  prelude frame operator as a statement.

## Review

gpt-6.2-astra read draft 3 on 2026-12-11 and ran the present behaviour
against the bundle. It gave 13 findings to fix and 3 to consider. All 16
are in this draft. The ones that changed the design:

- One fact ("the name is open") answered three questions. Free holes answer
  them apart.
- The grammar needs a resolution pass, and that pass needs the host's
  bindings.
- An open name in an `@` entry already has a meaning, so the call form is a
  break.
- `:=` with a hole already runs. Draft 3 made it an error. It stays as it is.
- `&` already joins a diad, so it cannot be the pin mark.
- Lock owners, the choice key in frame ops, the mark rules and the guards
  were not specified.

It judged these parts sound: the bare call, `$` as the right hole, `=` and
`?=` for the choices, the helper names for two values, a range of an `@`
entry as a left operand, the equal-time check, and the name.

## Decided (2026-12-11)

- The right hole is `$`, and `$` means nothing else. The pin of a curly is
  `==`.
- A call is a bare name: `run win 3`.
- `=` and `?=` decide the choices of a definition with holes.
- `%` is legal on the right of every operator.
- Calls work in `@` entries. An open name in an entry is a call, and the
  old replacement is written `@1 [keep]`. The break is accepted.
- The name is "user operator".

## Open questions

None.

## For the builder

- Start from a clean tree at the 13.0 commit. Run `npm test` first and note
  the result.
- Read this plan against `GRAMMAR.md`, `src/grammar.js` and `src/index.js`
  for feasibility before PR 1. Report a gap before you build around it.
- Write every example in 13.0 syntax: `...` for the inclusive range,
  `@0...1` for a range of two pips, and `.indexes` on holes.
- PR 1 changes no behaviour. Prove it: the library and `examples/` give the
  same pips before and after, under four run seeds.
- PRs 1 and 5 get a Codex review (gpt-6.2-astra, medium). Log each run in
  `docs/shell-out.log`.
- Keep each PR near 400 lines and the tests green after each one.
- This repo is its own git repo. Commit here. In disrupterbox, commit only
  the built `modules/golden/crux.js`, and never `git add crux`.
- The library run on unet.run is Andy's, as for 12.0. Give him the script
  and a dry-run report.

## Build notes (2026-12-11, after the builder's feasibility read)

The builder read the plan against the 13.0 code and built a prototype
grammar. It compared parse trees on 6080 programs that parse today: none
stops parsing, and no tree changes. These notes replace the plan where they
differ.

- **Grammar.** The 13.0 rules stay as they are. One new alternative,
  `MulExpr callWord CallItem*`, collects a flat tail after the first call
  word. That tail is the neutral sequence. So the code that walks rule names
  (`checkFrameOpForm`, the frame tables, the migrate tools) keeps working.
  The 13.0 grammar stays available for the migrate tools.
- **Resolution** runs in the semantic action of the call, in source order,
  with the table of free holes. A separate walker computes free holes.
- **`@` entries.** A new first alternative reads `@N word ...`. A closed
  name builds the replace of today. An open name becomes a call for three
  shapes: `@1 nb`, `@1 nb * [0, 7]`, and `@1 nb * 2`. Note the last one:
  with a closed name `@1 base * 2` is arithmetic, and with an open name it
  is the call and then `* 2`. Other shapes with an open name are errors.
- **`$` in a mot** stands in each place where a name can. An operand of one
  pip reads as a number by the rule for a name: a rest reads as 0, a diad
  gives its first note, and the time is dropped. `[$]` subdivides, as
  `[name]` does.
- **Holes are checked at the use, like the shape.** Each reference and call
  records the free holes its name had where it was written. A redefinition
  that changes them is an error at the use.
- **The refuse list of 14.0 is the 13.0 list** (`FRAME_OP_REFUSED`), which
  is longer than the list in this plan.
- **The pin mark.** A space can stand between `}` and the mark today, so the
  `$` error and the migrate tool cover `} $` too.
- **Postfix calls bind at the binary level**, as the plan says: `A * B nb`
  is `(A * B) nb`, but `A * B t` is `A * (B t)`.
- **Hosts** must pass their prelude to `crux_trace`, `CruxWarnings` and
  `CruxSectionRanges` too. Golden plays through `crux_interp` and uses
  `crux_trace` for the hover and the mot panel. (Corrected 2026-12-11.)
- **Error texts.** Two words side by side now reach the resolver. It keeps
  the glued-operator text for a word that starts with an operator letter.

PR sequence as built: 1a grammar and resolver, with every call an error;
1b free holes, the table and `seedEnv`; 2 pin mark and migrate tool; 3a
calls; 3b entries and statements; 4 trace, fold, cost; 5a frame mark with no
new forms; 5b frame new forms; 6 docs; 7 hosts. Codex review on 1b, 3a, 5a
and 5b.

Left for later, not in 14.0: `_` in a mot where a name can stand (`[_]`),
to match `$`.

## Where the build stands (2026-12-11, 15:30)

The work is in the working tree of this repo, on top of 1e872e7 (13.0.0).
No commit was made: the build session cannot write to git. The version is
still 13.0.0. `modules/golden/crux.js` in disrupterbox is not touched, so
Golden runs 13.0.

| PR | State | Checked by |
|---|---|---|
| 1a grammar and resolver | built | suite, tree compare, astra |
| 1b free holes, table, `seedEnv` | built | suite, compares, astra (5 faults found and fixed) |
| 2 pin mark `==`, migrate tool | built | suite, compares |
| 3a calls | built | suite, 16 call programs against their written-out forms, astra |
| 3b entries and statements | built | the same |
| review fixes for PR 3 | built: 2 to 8 and 11 to 13 checked by the supervisor. 10 is not checked | supervisor probes |
| 4 trace, fold, cost | built. Trace frames, fold, cost tokens; `;` ends a statement in the cost tokenizer (a 13.0 gap). Metrics, tiers, fold and cost run on every call program. The refactor and root-first searches read pips, not program text, so calls do not reach them | suite, supervisor read and probes |
| 5a frame mark | built. A call on `%` is a frame op (`% echo2`, `% win 2`). A form with no call refuses at the parse, as in 13.0. A refused operator reached through a call refuses at the run, by the mark, and names the body. 13.0 programs: same notes, errors, error order | suite, runall, gen+gdiff3, a frame corpus with trace frames, 45 error texts (0 differences), astra (gpt-6-astra: 7 findings, all fixed), supervisor probes |
| 5b frame new forms | built. `%` in any operand position and on the right, `A = % * [3, 0]`, phase from free holes, the guards (finite time, empty pattern on `.^ .~ .t`, 100000 pips per voice, checked after the op is built, as in 13.0), the choice key (curly place and evaluation number; a later voice reads only the keyed record). The parse refuses only the 13.0 shape; other positions go to the mark. A nested `crux_interp` or `crux_env` runs isolated | suite, runall, gen+gdiff3, frame corpus, error texts; a Sonnet review (leads only, 1 fix), astra (gpt-6-astra: 1 fault before its quota ran out, then 3 findings, all fixed), supervisor probes |
| 6 docs | built: CHANGELOG, GRAMMAR, HELP, agent guide, the manual (pin with random choices, no deprecated section, an appendix of examples and prelude operators, directives next to last), `examples/lens.crux` with `win`. `crux_fold`, `crux_program_metrics` and `crux_program_tiers` take `{ seedEnv }` | every example run, ste-lint, manual pages checked |
| 7 hosts | committed 2026-12-11/12: Golden 119129aa3; Wad d6362bd, then 90d521f bumps Wad to 0.8.23 with a CHANGES line (Wad's rule: agents pick the patch bump). 7a Golden: 14.0.0 bundle, pins in the tests, `ResolveSeededCurlies`, the voice-leading seed helpers, cheat sheet, tutorial, `docs/golden.md`. 7c: `scripts/migrate_crux_user_operators.cjs` with a test and a dry run (2 programs and 1 mise rewritten; one, "Stochasticism Types", changes its notes). 7d Wad: 14.0.0 `crux-wad.js`, the seed rule of the tokenizer, two comments | Golden Crux tests 451/442/0 fail; the cheat sheet seen in Golden; Wad's `wadCrux` run in a VM |

Check on 2026-12-12, at a116548: crux suite 1209 tests, 1206 pass, 3 fail
(the same 3 Invention 1 tests). Golden Crux tests 414, 405 pass, 0 fail. The
library script test passes. Golden's `crux.js` and Wad's `crux-wad.js` are
14.0.0. Wad's `wadCrux` in a VM: `[0...5] win 3` gives the windows, a `$beef`
pin gives the 14.0 error, Freeze Randoms writes `?` and `==` seeds. `swift
build` of Wad passes. `tools/user-operators-proof/` is committed and stays.

Suite at the stop: 1194 tests, 1191 pass, 3 fail. The 3 are the Invention 1
fixture tests (an old `j` form). They failed before this work.

What runs now: user operators with `_` and `$`, helper names, calls in `@`
entries, an open name as a `_` op, the pin `==`, the `$` pin error, and
`tools/migrate-user-operators.js`. What does not: `%` in a call or on the
right of an operator, and `A = % * [3, 0]`. Frame forms are as in 13.0.

Decisions made during the build:

- A plain reference keeps late lookup, as in 13.0. Only a call checks its
  shape and holes at the use. (The reviewer asked for the check on
  references too. It would stop programs that run today.)
- `nb = _`, `[8]`, `!`, `[9] @ [@9 * nb]`: the last line is now a `_` op,
  because it has a free `_`. In 13.0 it was a voice. This follows the phase
  rule. List it in the CHANGELOG.
- A call word needs a space before it, and a name of one letter cannot be
  called.
- The 14.0 grammars are built flat from the 13.0 text, because an Ohm
  grammar that extends another matches 10 to 25% slower. The corpus run is
  about 8% slower than 13.0. The target of 5% was not reached.

For the next builder:

1. Run `npm test` first. Expect the numbers above.
2. Check review fix 10 (`holesOfBinding` must not write onto a host
   binding) and the test for the `[9] @ [@9 * nb]` case.
3. Finish PR 4: read the diff of `src/fold/trace.js` and
   `src/refactor/cost.js` first, then the PR 4 brief in the plan (*Trace,
   fold and cost*, and *Tests*).
4. Then 5a, 5b with a Codex review each, then 6 and 7.
5. `tools/user-operators-proof/` holds the compare scripts of this build
   (`runall.cjs`, `diff.cjs`, `gen.cjs`, `gdiff3.cjs`). The base bundle is
   `git show 1e872e7:dist/crux.cjs`. They are scratch tools: keep or drop
   them at the end.
6. Build with `node build.js --no-install` until PR 7, so that Golden's
   bundle is not written.

## PR 7 scope (decided 2026-12-11, after the host scout)

- Golden plays through `crux_interp`. It uses `crux_trace` for the hover and
  the mot panel only.
- No Golden prelude in 14.0. Golden has none today, so nothing passes
  `seedEnv` yet. A program calls its own operators only.
- Names shared between panels (`CruxGlobalVarMap`) stay text expansion. A
  call of a shared open name does not work in 14.0. This is a known limit.
- No Crux tokenizer in Golden in 14.0. The editor stays plain text.
- Wad project documents are not migrated. A `$` pin in an old project gives
  the 14.0 error, to fix by hand.
- PR 7 is: 7a Golden (bundle, the 4 test programs with pins, the pin code in
  `ResolveSeededCurlies` and the voice-leading seed guard, the cheat sheet,
  the tutorial, `docs/golden.md`); 7c the library script
  (`scripts/migrate_crux_user_operators.cjs`, from the 13.0 script) with a
  dry run, for Andy to run on unet.run; 7d Wad (bundle, the seed rule of its
  tokenizer, comments).
- Order on unet.run: the 13.0 library write, then the 14.0 deploy, then the
  14.0 library write. Wad gets the 14.0 bundle before the 14.0 library write.
- Wad's `dev.sh` and `release.sh` copy `crux/dist` at build time. Do not
  build Wad from an uncommitted crux tree.
