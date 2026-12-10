# The frame: `%`, `%.duration`, voice durations, fill to the frame

Status: draft for discussion, 2026-12-10. Nothing is built.

## Goal

Give Crux a way to talk about the whole program, all voices together, in one
shared span of time. Call that span the frame and write it `%`.

- Declare how long the frame is, in Crux (`%.duration = 64`).
- Give a voice a duration as well as an offset (`!16 32`).
- Apply an operation to the whole frame (`% * [3, 0]`).
- Repeat a mot until it fills the frame, cutting the last pass short
  (`X : %`). This is the `: _` request that started this plan.
- Make `_` the voice placeholder, with a clear job next to `%`.

The frame is part of Crux. It does not depend on `// #` directives. A host
can supply a default frame duration as a run option; Crux reads no comments.

## Units

All lengths are in Crux time units: a timeScale of 1 is one unit, the same
unit that `!N` offsets already use. `#quanta` stays outside Crux. It only says
how long one unit is in real time, as `#bpm` and `#tonic` set absolute values
from outside. Polyrhythm and phasing between voices are already relative time
inside Crux (`X * [0 | 2/3]`).

`|` is not used for any of these lengths, because `|` is a relative timeScale.

## End state

### `_` and `%`

| | works on | `.count` | `.duration` |
|---|---|---|---|
| `_` | each voice's content, alone | pips in that voice | time of that voice's content |
| `%` | each voice placed in the frame | (none: an error) | frame duration, settable |

`_` is the voice placeholder. It works on a voice's content only: no offset,
no padding, no shared time. Its behavior does not change. Only its name in
the docs changes, from "global placeholder" to "voice placeholder", because it
was never global. It keeps jobs that `%` cannot do:

- `_ .d R` puts a rhythm on each voice's notes. On `%` the padding rests
  would take part of the rhythm.
- `_ p [0 -> _.count - 1]` needs the pip count of the voice.
- `_ : 3` repeats each voice at its own length, so voices of different
  lengths drift apart (phasing).

`%` is the frame. It works on each voice after the voice is placed: its
offset as a leading rest, then padding with rest to the frame duration, or a
cut at it.

`.count` always counts pips. `.duration` always means time. `%` has no pip
count, so `%.count` is an error that names `%.duration`. `_.duration` is new;
it reads only.

`.length` (Crux 10.2.0, pip count) is renamed `.count`, on `_` and on named
mots. `.length` keeps working with a warning that names `.count`, and is
removed in a later major version. No `.crux` file in `crux/examples`,
`crux/test` or `modules/golden` uses `.length`; the library database on
unet.run still needs a check before the alias goes.

### Order of a run

1. Evaluate all voices.
2. Run all `_` ops, in the order written, on each voice's content.
3. Apply voice durations (`!O D`).
4. Find the frame duration (below).
5. Place each voice in the frame: offset, then pad or cut.
6. Run all `%` ops, in the order written, on each placed voice.

Today the offset is added after the `_` ops as a special rule. In this order
it is the natural place for it.

A statement with both `_` and `%` is an error.

### Declaring the frame: `%.duration = N`

A statement `%.duration = N` sets the frame duration. N is a number in Crux
time units (fractions allowed). It is the only settable property in Crux, and
only `%` has it.

- One declaration per program. A second one is an error.
- It can be in any section. It applies to the whole program.

### Voice durations: `!O D`

`!O D` starts the next voice at O and gives it duration D. Both are absolute
times in Crux units.

- `!16 32`: starts at 16, lasts 32, ends at 48.
- `!0 32`: starts at 0, lasts 32. The `0` is required, so `!32` keeps its
  present meaning (offset 32, no duration).
- A voice with a duration is padded with a rest to D, or cut at D.
- `!O` alone, and bare `!`, work as today: the voice lasts as long as its
  content.
- The first voice has no `!` today. Allow an optional `!` before the first
  voice, so it can have an offset and a duration too.

### The frame duration

In order:

1. A declared `%.duration = N` wins. The frame is N, whatever the voices do.
   Voices that end before N are padded with rest; voices that go past N are
   cut at N.
2. Otherwise, a frame duration the host passes as a run option (for Golden, a
   fixed `#loop` converted to Crux units).
3. Otherwise, the end of the longest voice, offset and duration included.

`%.duration` reads back the frame duration found this way.

The run result reports where the frame duration came from: `declared`, `host`,
or `voice N`.

### Random durations

With no declared or host duration, the frame follows the longest voice, and
curly choices can change voice lengths from run to run. Within one run the
frame is consistent, so `% * [3, 0]` lines up. Across runs it moves.

When the frame came from a voice and the run made open or frozen choices
(`run.random`), the run gives a warning: "frame duration follows random
choices; set `%.duration` to fix it". The frame is never frozen at a first
run, because then it would depend on the panel's history, not on the text.

### Operations on the frame: `%`

`%` is a bundle of voices in the frame, not one mot. A statement that uses
`%` is a frame op. It runs once for each placed voice (step 6 above). The
offset is in the voice before the op, so in `% * [3, 0]` the second copy of a
voice that enters late starts in the right place.

The frame duration is fixed before the first frame op. The output of a frame op
can be longer than the frame (open question 1).

Assignments that use `%` are deferred, as assignments that use `_` are:

```text
A = %
A * [3, 0]
```

`A` is bound without being evaluated and is worked out for each voice when
the frame op runs. No second pass and no multi-voice value are needed.

First version limits:

- `%` only as the left operand of a binary operator, or with a postfix
  operator. `%` on the right, and operators that need one mot (`@`, `p`, `l`,
  `z`), give a clear error.

### Fill to the frame: `X : %`

`X : %` repeats X until it lasts exactly the frame duration, and cuts the last
pass short.

- A pip that crosses the end is shortened to end there.
- If the frame is shorter than one pass of X, only the first part of X plays.
- X with zero duration is an error.
- Inside a voice that has a duration (`!O D`), `X : %` fills to D, not to the
  frame (open question 2).
- Postfix only in the first version. The pip-level repeat inside a mot
  (`[0 : %]`) is not included.
- `_ : %` fills each voice's content to the frame. It is a `_` op that reads
  the frame duration, so the frame duration must be known before step 2 when a
  `_` op uses it. That holds for a declared or host duration. A frame that comes
  from the longest voice cannot be filled to (circular), and that is an error.

`X : %` replaces the `: _` form from the first discussion. It reads as
"repeat to the frame" and does not give `_` a second meaning.

## Examples

All in Crux units.

```text
%.duration = 16
[0, 2, 4] : %
```

The voice is `[0, 2, 4]` five times and then `0` once, 16 units in all.

```text
[0, 1, 2, 3]
!8
[4, 5]
!
% * [3, 0]
```

No declared duration, so the frame is 10 (voice 2 ends at 8 + 2). Voice 1 is
`[0, 1, 2, 3]` and 6 units of rest; voice 2 is 8 units of rest and `[4, 5]`.
Each is played 3 steps higher, then as written (`* [3, 0]`). Voice 2 enters
at 8 and again at 18, 10 later.

```text
[0, 1, 2, 3]
!8
[4, 5]
!
_ * [3, 0]
```

The same program with `_`. Each voice repeats at its own length: voice 1 is
`[3, 4, 5, 6, 0, 1, 2, 3]`, 8 long; voice 2 is `[7, 8, 4, 5]` from 8. The
voices no longer share a frame.

```text
%.duration = 32
[0, 1, 2, 3] : %
!0 8
[7, 6] : %
!16 16
[0, 4] ^ 2
```

Voice 1 fills 32. Voice 2 fills its own 8 and is silent for the rest of the
frame. Voice 3 starts at 16 and lasts 16; its content is padded with rest.

```text
%.duration = 12
[0 -> 7]
```

The voice is 8 units long and is padded with 4 units of rest. `%.duration` is
12, not 8.

## Hosts

- Crux takes an optional run option, the frame duration in Crux units, and
  uses it only when the program does not declare one.
- Golden: a fixed `#loop` is turned into Crux units (loop in quanta) and
  passed in. With `#loop auto` nothing is passed. Auto then fits the loop to
  the frame.
- CruxerPanel with new run each loop keeps the loop length. A run whose
  derived frame is longer than the loop is cut, as now. The warning above
  tells the user why.
- Wad and Lup can pass their own lengths, or nothing.

## Version

Additive. `%` is not used today, `!O D`, `.duration` and `%.duration =` are new syntax, and
`_` keeps its behavior. Minor version (11.2.0 or the next free one). No
library migration.

## Open questions

1. Frame ops and duration. Should the output of `% * [3, 0]` be free to run
   past the frame (frame is the input only), or be cut to the frame? The draft
   says free.
2. Fill inside a voice with a duration. Should `X : %` fill to the voice's D
   (draft) or always to the frame? If always to the frame, a voice needs
   another form to fill its own D.
3. A voice longer than its D: cut silently, or cut with a warning?
4. The symbol. `%` is a working name.
5. Where frame ops live. `_` statements can be in any section. Should `%`
   statements be the same, or only in a final section of their own?
6. `_ : %` with a frame from the longest voice. The draft makes it an error.
   The other choice is to find the frame from the voices before the `_` ops
   run.

## PR sequence (once the questions are settled)

1. Grammar: `%`, `.count` (with `.length` as an alias that warns), `.duration`, `%.duration = N`, `!O D`, an optional leading `!`, `X : %`.
   Parse only, with errors for the unsupported forms.
2. Core: the run order above, voice durations, the frame duration rules, the
   run option, the source report and the random warning.
3. Core: frame ops and deferred `%` assignments.
4. Core: `X : %`, including `_ : %`.
5. Docs: GRAMMAR.md (voice placeholder, frame, run order, `.count`),
   crux-agent-guide.md, CHANGELOG.
6. Golden: pass the loop as the frame duration; show the frame source and the
   warning in the strip.
