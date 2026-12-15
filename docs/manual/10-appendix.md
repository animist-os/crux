# Appendix: examples {.new-page}

Each example mixes two or three ideas. The notes under it are what Crux gives, with the run seed `s1`. A program with random choices gives other notes with another seed. Click an example to try it.

## Examples

A range whose end is a choice: 2 or 4.

```crux
[0...{2, 4}]
```

A range, played twice.

```crux
[0...3] : 2
```

A two-note figure moved up by 0, 1 and 2: a sequence.

```crux
[0, 2] * [0...2]
```

One pip on the right reverses the range and halves each note.

```crux
[0...3] * [0 | -1/2]
```

A diad, then a range.

```crux
[0 & 4, 1...3]
```

Pick with negative indices reads a mot backward.

```crux
A = [5, 7, 9]
A p [-1...-3]
```

Jam gives a range a long-short rhythm.

```crux
[0...3] .j [| 2, | /2]
```

Fill only the first leap with passing steps.

```crux
[0, 4, 2] @ [@0...1 ...]
```

Delay the last boundary: a suspension.

```crux
[0, 1, 2, 3] @ [@2...3 d]
```

An elision: the top note of the rise starts the fall.

```crux
A = [0...4]
A <> A * [0 | -1]
```

Join where the phrases meet, else play both.

```crux
[0, 1, 2] <?> [2, 3], [5] <?> [3]
```

Ornaments from a library, on a phrase and on a long note.

```crux
// #import ornaments.crux
[0, 2] turn, [4 | 2] trill
```

Step phasing from a library: each rotation twice.

```crux
// #import minimalist.crux
[0, 2, 4] phase 2
```

Fill a time of 5. Each pass chooses again.

```crux
[0, {2, 4}] : | 5
```

A seeded choice: the same four notes in every run.

```crux
[{0...7}?beef] : 4
```

A pinned choice: one note for the run, four times.

```crux
[{0...7}==] : 4
```

`A =` replays its choice. `B ?=` chooses again.

```crux
A = [{0...99}]
B ?= [{0...99}]
A, A, B, B
```

A line zipped with its inversion.

```crux
A = [0, 2, 4]
A z (A ^ [-1])
```

Every rotation of a three-note cell.

```crux
[0, 1, 2] ~ [0, 1, 2]
```

Two voices, the second one unit behind.

```crux
[0, 1, 2]
!
[0, 1, 2] > [1]
```

A `_` op adds a copy one step up to every voice.

```crux
[0, 2, 4]
!2
[7, 5]
_ * [0, 1]
```

A frame op with a pinned step, on two voices.

```crux
%.duration = 4
[0, 1]
!
[4]
% * [0, {1...3}==]
```

Fill to the frame, with a voice that enters late.

```crux
%.duration = 6
[0, 1, 2] : %
!3
[7]
```

A neighbour figure on one pip, by a call in `@`.

```crux
nb = _ * [0, 1, 0]
[0, 2, 4] @ [@1 nb]
```

A binary operator: `$` is the top of a range.

```crux
up = _, [0...$]
[7] up 3
```

With `?=` each call chooses its own step.

```crux
shake ?= _ * [{0...9}]
[0, 2] shake, [0, 2] shake
```

A call as a `_` op: every voice gets the neighbour figure.

```crux
nb = _ * [0, 1, 0]
[0, 2]
!
[4]
_ nb
```

A frame op through a call, with a voice that enters late.

```crux
echo2 = _, _ * 2
%.duration = 3
[0, 1, 2]
!1
[5]
% echo2
```

Repeat, then tie the equal neighbours.

```crux
([0, 0, 1] : 2) t
```

Three notes in one unit, twice.

```crux
[[0, 1, 2]]/ : 2
```

Fill to twice the duration of `A`.

```crux
A = [0, 2 | 2]
A : | (A.duration * 2)
```

## Operators for a prelude

A host passes a prelude to Crux as `seedEnv`, or a score loads it as a [library](#libraries). Then the program can call its operators. Each name has two or more characters. The first line of each program is the definition.

Windows of `$` pips. `run win 3` is the old lens, `run l [3]`. The library [minimalist.crux](#minimalist-crux) has it as `lens`, with windows from either end.

```crux
win = _ p ([0...$ - 1] * [0..._.count - $])
[0...4] win 3
```

Windows of `size`, each played `reps` times. `size` and `reps` are helpers: each reads `$` for the operator that uses it, so one right operand carries two values.

```crux
size = $ p [0]
reps = $ p [1]
winr = _ p (([0...size - 1] : reps) * [0..._.count - size])
[0...3] winr [2, 2]
```

Reverse, with the durations.

```crux
rev = _ * [0 | -1]
[0, 2, 4 | 2] rev
```

A neighbour figure: up a step and back.

```crux
nb = _ * [0, 1, 0]
[0, 4] nb
```

Play it twice.

```crux
echo = _, _
[0, 2] echo
```

Play it, then again `$` steps higher.

```crux
tr = _, _ * $
[0, 1, 2] tr 4
```

A sequence on `$` steps, each one step higher.

```crux
seq = _ * [0...$ - 1]
[0, 2] seq 3
```

A palindrome: the mot, then the mot backward.

```crux
pal = _, _ * [0 | -1]
[0, 1, 2] pal
```

Upside down about step `$`.

```crux
inv = _ ^ [-1] * [$ * 2]
[0, 2, 4] inv 2
```

Twice as fast.

```crux
fast = _ * [| 1/2]
[0, 1 | 2] fast
```

Fit to the time of the right operand.

```crux
fit = _ : | $.duration
[0, 1] fit [3 | 2, 2]
```

A frame op: the frame, then the frame two steps higher.

```crux
echo2 = _, _ * 2
%.duration = 2
[0]
!
[4, 5]
% echo2
```
