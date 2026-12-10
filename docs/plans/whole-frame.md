# The frame: `%`, `%.duration`, fill to a time

Status: built on the branch `whole-frame`, 2026-12-10, steps 1 to 6 of the
PR sequence. Step 7 (Golden, in disrupterbox) is not built. "As built" at the
end lists where the code differs from this plan.

Draft 1 is in `docs/backups/whole-frame.2026-12-10.before-fill.md`. Two
reviews of draft 1 led to this draft. They are in the disrupterbox2 project,
`claude/whole-frame-review.md`.

## Goal

Give Crux a way to talk about the whole program, all voices together, in one
shared span of time. Call that span the frame and write it `%`.

- Declare how long the frame is, in Crux (`%.duration = 64`).
- Apply an operation to the whole frame (`% * [3, 0]`).
- Repeat a mot until it fills a time, and cut the last pass short
  (`X : %` for the frame, `X : | 8` for a number). This is the `: _` request
  that started this plan.
- Make `_` the voice placeholder, with a clear job next to `%`.

The frame is part of Crux. It does not depend on `// #` directives. A host
can supply a default frame duration as a run option. Crux reads no comments.

## Decisions (Andy, 2026-12-10)

- A voice has no duration of its own. The `!O D` form of draft 1 is gone.
  `!` keeps one argument, the offset. A voice gets a length from a fill
  inside it.
- The fill takes any time: a number, or the frame duration. It is written
  `X : | T`. `X : %` is the short form of a fill to the frame duration.
- `!` or `!N` stands alone on its line.
- `%` as an operand in an assignment is an error in the first version.
- `.length` becomes `.count`. `.count` is pips and `.duration` is time.
- The output of a frame op can be longer than the frame.
- `%` always means the frame.
- A voice that the frame cuts gives a warning.
- `%` stays as the symbol for now.
- Frame ops can be in any section, as `_` ops can.
- A read of the frame duration before Crux knows it is an error.

## The rule for old programs

A program with no `%` in its text returns the same voices and the same
`duration` as today, whatever the host passes. A test holds this for every
program in `examples/` and in the test fixtures, with and without a host
frame duration. The two exceptions are under Version. Warnings can be new.

The frame is in use when the program has a declaration or a frame op. Only
then does Crux place the voices in the frame. A read of `%.duration` alone
does not place them.

## Units

All lengths are in Crux time units: a timeScale of 1 is one unit, the same
unit that `!N` offsets already use. `#quanta` stays outside Crux. It only says
how long one unit is in real time, as `#bpm` and `#tonic` set absolute values
from outside. Polyrhythm and phasing between voices are already relative time
inside Crux (`X * [0 | 2/3]`).

The frame duration is an absolute length. Its declaration uses no `|`, because
`|` is a relative timeScale.

A fill target is different. It is a time inside a mot, in the units of that
mot, and a later operator scales it as it scales every pip:
`(X : | 8) * [| 2]` lasts 16. That is what a timeScale is, so the fill writes
its target after a pipe.

The time of a pip is the absolute value of its timeScale. A negative
timeScale on the right of `*` or `^` reverses the left mot. It is never
negative time. `.duration`, fill, placement and the frame all use this time.
Two times that differ by less than 1e-9 are the same time, so ten pips of
1/10 fill 1 exactly.

## End state

### `.count` and `.duration`

| | `.count` | `.duration` |
|---|---|---|
| a name `A` | pips in A | time of A |
| `_` | pips in the voice | time of the voice's content |
| `%` | an error | the frame duration |

`.count` always counts pips. `.duration` always means time. Both read only.
`%` has no pip count, so `%.count` is an error that says so.

- `.count` is the new name of `.length` (Crux 10.2.0). `.length` keeps
  working with a `deprecated-property` warning that names `.count`. A later
  major version removes it.
- `.duration` is new, on names, on `_` and on `%`. `A.duration` measures
  one evaluation of A, by the binding rules of A.
- `_.count` and `_.duration` can be read in a `_` op only, as `_.length`
  today.
- `X.count` and `X.duration` are always property reads, with or without
  spaces at the dot. `A . length` is the property today. To cog-add a mot
  named `count`, write `X .* count`.
- An assignment to `count`, `duration` or `length` gives the `reserved-name`
  warning that operator letters give.

This can change a program in principle. With a name `duration`, `A.duration`
is `A . duration` today. No program in the library (167 rows on unet.run) or
in the repo (291 `.crux` files) binds `count`, `duration` or `length`. Four
library programs read `.length`: Windowed Walk, Steve Reich Piano Phase, test
global walk, Super Minimal Walking. A script rewrites them to `.count`.

### `_` and `%`

`_` is the voice placeholder. It works on a voice's content only: no offset,
no padding, no shared time. Its behavior does not change. Only its name in
the docs changes, from "global placeholder" to "voice placeholder", because it
was never global. It keeps jobs that `%` cannot do:

- `_ .d R` puts a rhythm on each voice's notes.
- `_ p [0 -> _.count - 1]` needs the pip count of the voice.
- `_ : 3` repeats each voice at its own length, so voices of different
  lengths drift apart (phasing).

`%` is the frame. It works on each voice after the voice is placed: its
offset as a leading rest, then padding with rest to the frame duration, or a
cut at it. After placement every voice lasts exactly the frame duration.

### Fill: `X : | T`

`X : | T` repeats X until the result lasts exactly T, and cuts the last pass
short. It is a postfix operator and binds as `:` does. `X : 3` is a count.
`X : | 3` is a time. A pip has the same split: a bare number is a step, and a
number after a pipe is time.

T is a timeScale, as after the pipe of a pip, or a name. A pip takes no name
after its pipe. The fill does:

- a number or a fraction: `X : | 8`, `X : | 17/2`
- a property read: `X : | %.duration`, `X : | A.duration`
- arithmetic in parentheses: `X : | (%.duration - 16)`
- a curly: `X : | {8, 16}`
- a name bound to one number: `X : | n`

The modifier forms of a pipe (`| * 2`, `| / 2`, a bare `|`) are not targets.

Rules:

- T is evaluated once. X is evaluated once for each pass, by its own rules:
  a curly chooses again in each pass, and a locked name replays. Fill stops
  when the total reaches T.
- A pip that crosses the end is shortened to end there. It keeps its step,
  tag, diad and key.
- When T is shorter than one pass, only the first part of X plays. So fill
  is also the way to cut a mot at a time.
- T of 0 gives an empty mot, as `X : 0` does. A negative T is an error.
- A pass with zero duration is an error when T is more than 0.
- T is in the units of X. A later operator scales the result, T included.
- Postfix binds tighter than binary operators. `A * B : | 8` fills B only.
  Write `(A * B) : | 8`.
- `X : | 3/2` is the fraction. `X : | 3 /` is a fill to 3 and then a
  subdivide.
- Fill cannot follow an `@` target directly, as no postfix operator can.

`X : %` is the short form of `X : | %.duration`. It is the one place where
`%` stands on the right, and there it means the frame duration, not the
placed voices. Every rule for a read of `%.duration` holds for it.

Not in the first version: fill inside a mot (`[0 : | 4]`, `[0 : %]`).

`X : %.duration` with no pipe is a count: X repeated that many times. That is
seldom wanted. A `:` whose count is a `.duration` read gives a
`count-from-duration` warning that names `: %` and `: |`.

A voice with an offset fills to the end of the frame with arithmetic:

```text
!16
X : | (%.duration - 16)
```

### Declaring the frame: `%.duration = N`

`%.duration = N` sets the frame duration. It is a declaration, with its own
statement rule in the grammar. It is not a statement of a voice: it is never a voice's output and it gives no
`assignment-after-output` warning.

- It stands above the first expression statement of the program. Assignments
  can come before it.
- One per program. A second one is an error.
- N is a number, a fraction, or arithmetic on numbers: `%.duration = 16 * 4`.
  It takes no names and no curlies in the first version, so Crux knows N
  before it evaluates anything.
- N is more than 0.

### The frame duration

In order:

1. A declared `%.duration = N`.
2. Otherwise, a frame duration the host passes as a run option (for Golden, a
   fixed `#loop` converted to Crux units).
3. Otherwise, the end of the longest voice after the `_` ops, offset
   included.

`%.duration` reads the frame duration found this way.

Crux knows a declared or host duration before it evaluates a voice. It knows
a duration that comes from the voices only after the `_` ops. So a read of
`%.duration` in a voice or in a `_` op needs a declared or host duration.
Without one it is a `frame-not-known` error that names the declaration. A
read in a frame op always works.

### Order of a run

1. Read the declaration and the host option.
2. Evaluate all voices.
3. Run all `_` ops, in the order written, on each voice's content.
4. Find the frame duration, if step 1 did not give it.
5. Frame in use: place each voice (below). Frame not in use: add each
   voice's offset as a leading rest, as today.
6. Run all `%` ops, in the order written, on each placed voice.

A `_` op written after a `%` op is an error, because it would run before it.

### Placement

Placement makes every voice last exactly the frame duration F.

- Every choice in a voice is made before placement. Frame ops work on fixed
  pips.
- The offset becomes a leading rest.
- A voice that ends before F gets one rest at its end. An empty voice
  becomes one rest of F.
- A voice that goes past F is cut at F, with a `voice-cut` warning that gives
  the voice and the time lost. A pip that crosses F is shortened as in fill.
- A voice whose offset is at or past F becomes one rest of F, with the same
  warning. The time lost is the time of its content.

A cut can only happen with a declared or host duration.

### Operations on the frame: `%`

A statement that has `%` as an operand is a frame op. It adds nothing to the
voice it is written in. It runs once for each placed voice (step 6). `%` is
each placed voice in turn: there is no value that holds several voices.

The offset is in the voice before the op, so in `% * [3, 0]` the second copy
of a voice that enters late starts in the right place.

A frame op must do two things. It must keep all voices the same length. It
must not depend on pip positions, because a placed voice has pad rests that
other voices lack. That gives the forms of the first version:

- A frame op is a statement with a literal `%`, as a `_` op is a statement
  with a literal `_` today.
- `%` is the leftmost operand of the statement.
- Binary operators: `*`, `^`, `s`, `f`, `>`, `k` and `,`.
- Postfix operators: `:`, `: |`, `/` and `t`.
- The cog operators, `\`, `l`, `p`, `@` and `d` give voices of different
  lengths. They are errors.
- `~` and `z` keep the length, but they move notes by the pad rests. They
  are errors.
- The deprecated `j`, `.j` and `||` are errors on `%`.
- `%` on the right of an operator is an error. The short fill `X : %` is
  the one exception.
- Each error names `_`, which has none of these limits.

The right side of a frame op makes its random choices once, and every voice
gets the same ones, as with a locked name. A `_` op chooses again for each
voice.

Frame ops compose: the second works on the result of the first. The output
of a frame op can be longer than the frame. `% * [3, 0]` lasts two frames. It
can be shorter too: `% > [-1]` cuts one unit from the front of every voice,
and `% /` scales every voice to one unit. `%.duration` stays the frame
duration.

`% * [0 | -1]` is the whole frame backward. `% k [I | 32, V | 32]` puts one
key path over all voices.

A statement with both a `_` operand and a `%` operand is an error. A property
read is a number, not an operand: `_ : | %.duration` is a `_` op, and
`F = %.duration` binds an ordinary name. An assignment evaluates its
expression at its statement, because an assignment can be a voice's output.
So `F = %.duration` needs a declared or host duration, wherever F is used.
In a frame op with neither, write `%.duration` itself. The `%` of a short fill is such a
read, so `_ : %` is a `_` op too.

`%` as an operand in an assignment (`A = %`) is an error in the first version. Draft 1 deferred such names, as names that use `_` are
deferred. That leaves a hole. `A * [3, 0]` has no literal `%`, and the same
statement with a `_` name is an error today.

### Random durations

With no declared or host duration, the frame follows the longest voice, and
curly choices can change voice lengths from run to run. Within one run the
frame is consistent, so `% * [3, 0]` lines up. Across runs it moves.

When the frame is in use, came from a voice, and the run made open or frozen
choices (`run.random`), the run gives a `frame-random` warning: "frame
duration follows random choices; set `%.duration` to fix it". The run reads
`run.random` when it finds the frame (step 4). The warning can appear when no
duration depends on a choice. The frame is never frozen at a
first run, because then it would depend on the panel's history, not on the
text.

### The `!` line

`!` or `!N` stands alone on its line. Only a comment can share the line.
Today a statement can stand before or after it: `[0, 1] ! [2]`, `!8 [4, 5]`,
and `!16 32` is a voice at 16 that plays the note 32. Each becomes a parse
error that says to put `!` on its own line. A second `!` on the line
(`[1]!!4`) is an error too.

A line here is a logical line. `;` ends a line as a newline does, so
`[0, 1]; !8; [4, 5]` stays legal.

No program in the library (167 rows) or the repo (291 `.crux` files) breaks.
Four test strings do: one in `test/section-ranges.test.js`, one in
`test/grammar.test.js`, and two in `modules/golden/golden_crux_game.test.js`
in disrupterbox. Golden joins voices with ` ! ` in display labels only. Wad
and Lup are not checked.

A `!` or `!N` before the first voice runs today and gives the first voice an
offset. It stays, with a line in GRAMMAR.md and tests. `section_ranges` keeps
the empty first entry (`voice: null`) it has today for such a program.

## Examples

All in Crux units.

```text
%.duration = 16
[0, 2, 4] : %
```

The voice is `[0, 2, 4]` five times and then `0` once, 16 units in all.

```text
[0 -> 7] : | 3
```

Fill as a cut: `[0, 1, 2]`.

```text
[0 | 2, 1 | 2] : | 3
```

The second pip crosses the end and is shortened: `[0 | 2, 1]`.

```text
[0, 1, 2, 3]
!8
[4, 5]
!
% * [3, 0]
```

No declared duration, so the frame is 10 (voice 2 ends at 8 + 2). Voice 1 is
`[0, 1, 2, 3]` and 6 units of rest; voice 2 is 8 units of rest and `[4, 5]`.
Each is played 3 steps higher, then as written. Voice 2 enters at 8 and again
at 18. The output lasts 20.

```text
[0, 1, 2, 3]
!8
[4, 5]
!
_ * [3, 0]
```

The same program with `_`. It has no `%`, so it runs as today. Voice 1 is
`[3, 4, 5, 6, 0, 1, 2, 3]`, 8 long; voice 2 is `[7, 8, 4, 5]` from 8. Nothing
is padded.

```text
%.duration = 32
[0, 1, 2, 3] : %
!
[7, 6] : | 8
!16
[0, 4] ^ 2
```

Voice 1 fills 32. Voice 2 fills 8, and placement adds 24 of rest. Voice 3
starts at 16, lasts 2, and gets 14 of rest.

```text
%.duration = 32
[0 -> 7] : %
!16
[7, 6] : | (%.duration - 16)
```

Voice 2 starts at 16 and fills to the end of the frame.

```text
%.duration = 12
[0 -> 7]
```

The voice is 8 units long and is padded with 4 units of rest.

```text
[0, 2] : %
!
[0 -> 7]
```

No declaration. Under a host that passes 16, voice 1 fills 16. Voice 2 stays
8 long: the program has no declaration and no frame op, so nothing is placed.
With no host duration this is the `frame-not-known` error.

## The run result

- `duration` stays the length of the output: the end of the longest voice
  after every op.
- `frame` is new: `{ duration, source, used }`. `source` is `declared`,
  `host` or `voice N`. With a tie, N is the first of the tied voices. A
  program with no voices and no declared or host duration has duration 0 and
  source `none`. `used` says whether the frame was in use.
- New warning kinds: `voice-cut`, `frame-random`, `count-from-duration`,
  `deprecated-property`.

## Hosts

- Crux takes the frame duration, in Crux units, as an optional run option. It
  uses it only when the program does not declare one. It changes nothing in a
  program with no `%`. The option is a third argument of `crux_interp`. The
  second stays the bindings map. `crux_trace` and the fold entry points take
  the same option and pass it on, so they can run a program that reads the
  frame duration from the host.
- Golden: a fixed `#loop` is turned into Crux units (loop in quanta) and
  passed in. With `#loop auto` nothing is passed.
- `#loop auto` with the frame in use fits the loop to `duration` in the
  result, so rests count. Today it fits to the notes.
- A fixed loop shorter than `duration` cuts the output. Golden shows that in
  the strip. `% * [3, 0]` under a fixed loop is the usual case: the frame is
  the loop and the output is two loops.
- A declaration and a fixed `#loop` can disagree. Crux uses the declaration.
  Golden plays its loop and shows both numbers.
- A program that reads `%.duration` in a voice or a `_` op and declares
  nothing runs only under a host that passes a duration. A declaration makes
  it portable.
- CruxerPanel with new run each loop keeps the loop length.
- Wad and Lup can pass their own lengths, or nothing.

## Version

12.0.0. Two changes can break a program in principle:

- A statement on the same line as `!` or `!N`, before or after it, is a
  parse error.
- `X.count` and `X.duration` are property reads where they were the dot
  operator with a name.

No known program has either. `.length` still runs, with a warning, and a
script rewrites the four library rows. Everything else is new syntax, and the
rule for old programs holds the rest.

## Settled by review

No question is open. Andy answered three: the spelling of fill, `%` in an
assignment, and the `!` line. They are under Decisions. Both reviews agree on
these six, which stand unless Andy objects.

1. When the frame is in use. A declaration or a frame op. A read of
   `%.duration` alone does not pad or cut another voice.
2. Random choices on the right of a frame op. Once for all voices, so the
   voices stay the same length.
3. `.duration` on names (`A.duration`). Yes, so the three rows of the table
   match.
4. The `count-from-duration` warning. Yes, for a direct property read only.
5. Golden `auto` with the frame in use. The loop is `duration` as it is, with
   no rounding up to a power of 2 in measures.
6. A curly or a name in the declaration. An error in the first version.

The second review preferred a word for fill, `X fill T`, on the ground that a
fill target is a span and not a multiplier. Andy chose `X : | T`.

## Faults in 11.1.0 that this work meets

They are not part of this plan. Each needs its own fix.

- `duration` in the result adds signed timeScales. `[0 | 3, 1 | -2]` prints
  as `[0 | 3, 1 | 2]` and reports a duration of 1. `[0, 1] f [0 | -1]`
  reports 0.
- `:` with a name or a curly as its count repeats one choice. With `n = 8`,
  `[{0 -> 9}] : n` gives eight equal notes. `[{0 -> 9}] : 8` gives eight
  choices.
- `[0, 1] : 2.5` throws "Invalid array length". GRAMMAR.md says a fractional
  count is cut toward zero, and `: (5/2)` is.

## PR sequence

1. Grammar cleanup: the `!` line rule, and the four test strings. Tests for
   a leading `!`.
2. Properties: `.count` and `.duration` on names and on `_`, `.length` as an
   alias that warns, the reserved names. `tools/migrate-length.js` and a
   disrupterbox script for the library.
3. Fill: `X : | T`. It needs no frame. `X : %` comes with the frame in
   step 4. Trace, fold and the cost model learn
   it: a repeat with a shortened tail.
4. Frame: `%` in the grammar, the declaration, the three sources, the run
   option, the `frame-not-known` error, placement when the frame is in use,
   the `voice-cut` and `frame-random` warnings, `frame` in the result. The
   test for old programs.
5. Frame ops: the allowed forms, one set of choices for all voices, the
   order and mixing errors. Trace and fold for placement and frame ops.
6. Docs: GRAMMAR.md (voice placeholder, frame, fill, run order, `.count`),
   crux-agent-guide.md, HELP.md, the reference manual, CHANGELOG.
7. Golden: pass the loop as the frame duration, fit `auto` to `duration`,
   show the frame source and the warnings in the strip. The emitters write
   `.count`.

## As built

An independent review of the code (Codex, gpt-6.2-astra) led to these
points. The first five add to the plan. The last changes it.

- Placement stores the time of each pip as a positive timeScale. A sign
  means something only on the right of `*` or `^`, and a placed voice is
  always on the left.
- A voice that ends within the tolerance of F ends on F: its last pip takes
  the difference.
- A property read works as a timeScale in every position but one. A subdivide
  inside a mot (`[[0 | A.count]/]`) runs at parse time, so a read there is a
  parse error that says to write the subdivide after the mot.
- A fill makes at most 100000 pips (`MAX_FILL_PIPS`).
- `crux_env` knows a declared frame duration while it evaluates, and keeps it
  out of the bindings it returns.
- `duration` in the result is now time for every run. The plan listed the
  signed sum as a fault outside its scope. The review showed that it met the
  new syntax (`[0 | -3] : | 2` reported 0), and one library program,
  Palindrome, reported 0 for 2 units. The fix is its own commit, so it can
  be dropped.

Of the faults in 11.1.0 listed above, the first is fixed. The other two
stand.
