# Crux Reference Manual

Version 16.1.0. Built from docs/manual/ by tools/manual/build.mjs. The outputs (// =>) are what Crux gives with the run seed s1.

# Pips and mots

## The pip

A pip gives a displacement from a reference pitch, measured in scale steps. It contains a timescale as a second value, separated by the `|` character. This can be omitted to represent the default value of `1`. The timescale multiplies the host's unit duration.

| Pip | Meaning |
|---|---|
| `2` | Two steps up spanning one unit of duration. |
| `-1 \| 2` | One step down for two units. |
| `2 \| 1/2` | Two steps up for half a unit. |
| `r \| 2` | Rest for two units. A rest stands alone or in a rhythm, not inside a mot of pitches. |
| `\| 2` | Step 0 for two units. On the right of `*` it changes durations only. |
| `0 & 2 & 4 \| /2` | Reference, two steps up, and four steps up, together for one half unit. |

## The mot

A mot is an ordered sequence of non-overlapping pips. Successive durations determine onset times.

The rendering environment declares a reference "tonic" or root pitch and a "regime" which determines how many scale steps appear within an octave. With these declared, any mot can be expressed in standard notation. For example, take C3 as the root, the major scale as the regime, and a quarter note as the time unit:

```crux
[0, 1, 2, 3, 2]
```

A mot that is written with timescales, such as `[0 | 2, 1]`, is a short way to write pitches joined to a rhythm. See [Rhythm](#rhythm).

## Nesting

A nested mot expands in place. Postfix `/` scales the total time of a mot to one unit: for a nested mot, one unit of the parent mot.

| Crux | Pip durations (units) |
|---|---|
| `[0, [2, 4], 1]` | 1, 1, 1, 1 |
| `[0, [2, 4]/, 1]` | 1, ½, ½, 1 |

# Operators

## Fan and Cog

In Fan form, each right operand pip acts on the entire left mot. In Cog form, successive left pips take successive right pips, cycling the right mot as needed.

The Fan (`*`) and Cog (`.`) forms of Displace are by far the most common operators in Crux. Both add pitch displacements and multiply timescales.

### Fan displacement

Each right pip specifies one copy. A copy can be transposed, expanded in time, or compressed in time.

| Crux | Resulting pips |
|---|---|
| `[0, 2, 4] * [0, 1]` | [0, 2, 4, 1, 3, 5] |
| `[0, 2] * [0, 3 \| 2]` | [0, 2, 3 \| 2, 5 \| 2] |
| `[0...2] * [0, 4 \| /2]` | [0, 1, 2, 4 \| /2, 5 \| /2, 6 \| /2] |
| `[0, 1] * [0, 2] * [0, 3 \| /2]` | [0, 1, 2, 3, 3 \| /2, 4 \| /2, 5 \| /2, 6 \| /2] |

### Cog displacement

The right mot supplies a cyclic pattern of transpositions and timescale factors.

| Crux | Resulting pips |
|---|---|
| `[0...4] . [0, 1]` | [0, 2, 2, 4, 4] |
| `[0...4] . [0 \| /2, 1 \| 2]` | [0 \| /2, 2 \| 2, 2 \| /2, 4 \| 2, 4 \| /2] |
| `[0...5] . [0 \| 2, 2 \| /2]` | [0 \| 2, 3 \| /2, 2 \| 2, 5 \| /2, 4 \| 2, 7 \| /2] |
| `[0, 2, 4] : 2 . [0 \| 2, 1 \| /2]` | [0 \| 2, 3 \| /2, 4 \| 2, 1 \| /2, 2 \| 2, 5 \| /2] |

## Operators for mots

| Fan | Cog | Operation | Effect |
|---|---|---|---|
| `*` | `.` | Displace | Add k to each step. Timescales multiply. |
| `^` | `.^` | Multiply | Multiply displacements. Multiply timescales. |
| `~` | `.~` | Rotate | Rotate left by k. Cog reads k positions ahead. |

## Examples

Read these expressions from left to right. Each operator acts on the result so far. Crux evaluates the part in parentheses first.

Compare the last two rows. Without parentheses, `^ [-1]` inverts the whole phrase. With parentheses, it inverts only the offsets `[0, 3]`. The melody keeps its shape and repeats three steps lower.

```crux
A = [0, 2, 3]
```

| Crux | Resulting pips |
|---|---|
| `A * [2]` | [2, 4, 5] |
| `A ^ [2]` | [0, 4, 6] |
| `A ~ [1]` | [2, 3, 0] |
| `A ^ [-1] * [3]` | [3, 1, 0] |
| `A, A rev * [4]` | [0, 2, 3, 7, 6, 4] |
| `A * [0, 1] ~ [2]` | [3, 1, 3, 4, 0, 2] |
| `A ^ [2] . [0, 1 \| /2]` | [0, 5 \| /2, 6] |
| `A ~ [0, 1] * [0, -1] . [0 \| 2, 0, 0]` | [0 \| 2, 2, 3, 2 \| 2, 3, 0, -1 \| 2, 1, 2, 1 \| 2, 2, -1] |
| `A * [0, 3 \| /2, 0]` | [0, 2, 3, 3 \| /2, 5 \| /2, 6 \| /2, 0, 2, 3] |
| `A * [0, 3] ^ [-1]` | [0, -2, -3, -3, -5, -6] |
| `A * ([0, 3] ^ [-1])` | [0, 2, 3, -3, -1, 0] |

## Operators for pips

Within a mot, `+`, `-`, `*`, and `/` operate on numerical values. `N` supplies a number in a pip expression. `A.count` counts the pips in mot `A`.

## Examples

```crux
N = 3
A = [0, 2, 4]
```

| Crux | Resulting pips |
|---|---|
| `[2 + 3, 2 - 3, 2 * 3, 6 / 3]` | [5, -1, 6, 2] |
| `[0, N - 1, N * 2]` | [0, 2, 6] |
| `[A.count]` | [3] |

## Precedence {#precedence}

From tightest to loosest: postfix operators, binary operators and calls of [user operators](#user-operators), zip (`z`), elision (`<>`), then the comma.

| Written | Groups as |
|---|---|
| `A * B ^ C t` | `(A * B) ^ (C t)` |
| `A * B nb z C <> D, E` | `((((A * B) nb) z C) <> D), E` |

## Ranges

Within a mot, `a...b` counts by ones from `a`, and gives `b` when the count lands on it. `a..b` leaves the ends out.

| Crux | Resulting pips |
|---|---|
| `[0...3]` | [0, 1, 2, 3] |
| `[0...3...-2]` | [0, 1, 2, 3, 2, 1, 0, -1, -2] |
| `[0...3] * [0 \| /2]` | [0 \| /2, 1 \| /2, 2 \| /2, 3 \| /2] |

## Nested right operand

A nested right mot can expand one left pip into several. Subdivision preserves the duration of the selected pip.

| Crux | Resulting pips |
|---|---|
| `[0,2,4] * [[2, -3], 0]` | [2, 4, 6, -3, -1, 1, 0, 2, 4] |
| `[0, 2, 4] . [0, [1, 0]/, 0]` | [0, 3 \| /2, 2 \| /2, 4] |

## Rhythm

Rhythm is normally applied near the surface of a piece (the bottom lines of the program). This is because nested timescales are far less common than nested pitches.

A rhythm is a mot of acts, written as one word. Each character is one place.

| Character | Meaning |
|---|---|
| `x` | Move to the next pitch and attack it. |
| `o` | Attack the last pitch again. |
| `r` | Rest. |
| `_` | Hold the act before it for one more place. |
| `/` | Close a beat. The places since the last slash share one unit. |

Cog (`.`) joins pitches and a rhythm. With the pitches on the left, the rhythm repeats until the pitches are used. With the rhythm on the left, it plays once and the pitches repeat. Fan (`*`) starts the rhythm at each pitch in turn.

| Crux | Resulting pips |
|---|---|
| `[4, 2] . xoox___` | [4, 4, 4, 2 \| 4] |
| `[0...2] . xr` | [0, r, 1, r, 2, r] |
| `xorx . [0, 1]` | [0, 0, r, 1] |
| `xo * [0, 2, 4]` | [0, 0, 2, 2, 4, 4] |

A place is one unit until a slash closes a beat. A hold after a slash ties over the beat.

| Crux | Resulting pips |
|---|---|
| `[0, 1] . x__x/` | [0 \| 3/4, 1 \| /4] |
| `[0...4] . x__x/xx/x` | [0 \| 3/4, 1 \| /4, 2 \| /2, 3 \| /2, 4] |
| `[0, 1] . x/_x/` | [0 \| 3/2, 1 \| /2] |
| `[0...2] . xx/_x/` | [0 \| /2, 1, 2 \| /2] |

A word has two or more places and no spaces. It cannot be a name. `xx/xx/` lasts two units, and `(xx/xx)/` lasts one.

### Rhythms in brackets

The long form of a rhythm is a list of acts in angle brackets. An act takes a timescale, as a pip does: `x | 2`. `xoox` and `<x, o, o, x>` are the same rhythm. Use brackets for one act, for a long rest such as `<r | 40>`, and for a timescale that is a name.

A bracket rhythm can hold a word, a name, or another bracket rhythm. With `/` that part takes one unit.

```crux
pair = xo
n = 3
```

| Crux | Resulting pips |
|---|---|
| `[0...4] . <x, x \| /2>` | [0, 1 \| /2, 2, 3 \| /2, 4] |
| `[0, 1] . <x \| n, x>` | [0 \| 3, 1] |
| `[4, 2] . <xoo, x \| 4>` | [4, 4, 4, 2 \| 4] |
| `[0, 1] . <pair/, x \| 2>` | [0 \| /2, 0 \| /2, 1 \| 2] |

One `x` plays a whole ornament, and an `o` after it repeats the note the ornament lands on.

| Crux | Resulting pips |
|---|---|
| `[[1, 0]/, 0] . x_o_x` | [1, 0, 0 \| 2, 0] |

### The bon

The result of a join has both pitches and a rhythm. It is a bon. Each operator finds its half: `* 4` and `^ -1` move the pitches, `* | 2` scales the rhythm, and comma, repeat, drop, rotate and pick move whole acts. A bon takes no second rhythm.

`T.pips` and `T.acts` read the two halves. Write them with no space around the point. Joined again they give T, so a change to one half keeps the other.

```crux
T = [4, 2] . xoox___
```

| Crux | Resulting pips |
|---|---|
| `T` | [4, 4, 4, 2 \| 4] |
| `T.pips` | [4, 2] |
| `(T.pips . [0, 1]) . T.acts` | [4, 4, 4, 3 \| 4] |
| `T.pips . (T.acts . x_)` | [4 \| 2, 4 \| 2, 4 \| 2, 2 \| 8] |
| `T rev` | [2 \| 4, 4, 4, 4] |

`rev` plays its left side backward: the pitches of a mot, the acts of a rhythm, or both for a bon. `unpack` makes every sounding note a pitch of its own, so `T unpack` has the pitches `[4, 4, 4, 2]`.

A rhythm on the right of a rhythm scales it: the timescales multiply, and the right side repeats. An `o` on the right turns an attack into a reattack, and an `r` silences it.

| Crux | Result |
|---|---|
| `xoox . x__x` | `x__oo__x` |
| `xxxx . xo` | `xoxo` |
| `xoox . xxxr` | `xoor` |

At-index replaces the half it is given: `T @ [@-1 7]` gives the last act a new pitch, `T @ [@-1 x_]` a new act, and `T @ [@-1 * | 2]` scales it.

## Stochasticism

`{a, b, c}` chooses a single element from the list (in this case it will randomly choose `a`, `b` or `c`). `{a...b}` chooses a whole number from `a` through `b`, and `{a..b}` one strictly between them; the ends of a range in curlies should be whole numbers.

Because Crux is interpreted and encourages lots of nesting, there are four different forms to express how often that choice is made during evaluation of the program, and whether those choices are deterministic or not.

A "run" is one call to the interpreter. A repeat within a run can evaluate the same expression several times.

| Choice source | Choose at each evaluation | Keep first choice in run |
|---|---|---|
| Run generator | Open: `{0, 2, 5}` | Frozen: `{0, 2, 5}==` |
| Named seed | Seeded: `{0, 2, 5}?beef` | Frozen-seeded: `{0, 2, 5}==beef` |

The pin `==` keeps the first choice for the run. With a named seed, the seeded form reproduces a sequence, and the frozen-seeded form one value.

### Two references to A

`A = expr` makes the choices once. `A ?= expr` makes a new choice each time `A` is refereced.

```crux
A = [{0...4}] : 3
A, A  // => [3, 1, 1, 3, 1, 1]
```

```crux
A ?= [{0...4}] : 3
A, A  // => [3, 4, 1, 1, 4, 1]
```

## Indexed application

`@` applies an operator to a pip or a span. With no operator, a value replaces it. Indices count from 0, from the end if negative, in the original mot. `@m...n` includes `m` and `n`. `@m..n` omits them.

| Crux | Resulting pips |
|---|---|
| `[0, 2 \| 2, 4] @ [@1 7 \| 2]` | [0, 7 \| 2, 4] |
| `[0, 1, 2, 3] @ [@1...2 * 2]` | [0, 3, 4, 3] |

## Pick

`A p I` takes the pips of `A` at the indices in `I`, in the order of `I`. A negative index counts from the end.

| Crux | Resulting pips |
|---|---|
| `[5, 6, 7, 8] p [3, 0, -2]` | [8, 5, 7] |
| `[5, 6, 7, 8] p [3...0]` | [8, 7, 6, 5] |

# Sequence and time

## Concatenation and interleaving

```crux
A = [0, 1, 2]
B = [9]
```

| Crux | Resulting pips |
|---|---|
| `A, B` | [0, 1, 2, 9] |
| `A ., B` | [0, 9, 1, 9, 2, 9] |
| `A z B` | [0, 9, 1, 2] |

Cog-concatenation (`.,`) cycles `B` until `A` ends. Zip (`z`) consumes each pip once. To share a note between phrases, see [Elision](#elision).

## Repetition, shift, and truncation

```crux
A = [0, 1, 2]
```

| Crux | Resulting pips |
|---|---|
| `A : 2` | [0, 1, 2, 0, 1, 2] |
| `[0, 1:2, 2]` | [0, 1, 1, 2] |
| `A > [2]` | [r \| 2, 0, 1, 2] |
| `A \ 2` | [0] |
| `A * [\| 2]` | [0 \| 2, 1 \| 2, 2 \| 2] |
| `A rev` | [2, 1, 0] |

Shift (`>`) measures time units. Drop (`\`) counts pips from the end, or from the front if the value is negative. A leading rest occupies the empty units at the start of the roll.

`rev` (a postfix word) plays its left side backward. Tie (`t`, a postfix) joins neighbouring pips with the same step: `[0, 0, 1] t` is `[0 | 2, 1]`.

## Voices

`!` or `!N` begins a simultaneous voice. `!N` gives its onset in host units from the start. Each stands alone on its line. Definitions are shared across voices.

```crux
A = [0, 2, 4]
A        // Voice 1 enters at 0.
!2
A        // Voice 2 enters at 2.
// => voice 1: [0, 2, 4]
// => voice 2: [r | 2, 0, 2, 4]
```

## Elision

An elision happens when the ending of one phrase is identical to the beginning of the next phrase. In this case, the repetition is eliminated, and the remaining material serves both purposes at once. Most often an elision is only a single pip, but it can be a longer sequence.

### One shared pip

Assuming the last pip of mot `A` is the same as the first pip of mot `B`, then `A <> B` plays `A`, then `B` without its first pip.

```crux
A = [0...5]
```

| Crux | Resulting pips |
|---|---|
| `A <> A rev` | [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0] |
| `A, A rev` | [0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0] |
| `[0, 0, 1] <> [1, 2, 2]` | [0, 0, 1, 2, 2] |

### A width, and the optional forms

`A <n> B` shares `n` pips: the last `n` of `A` and the first `n` of `B`, in order. `<1>` is `<>`. `A <?> B` and `A <n?> B` are the optional forms: when the pips differ, they play `A, B`.

| Crux | Resulting pips |
|---|---|
| `[0, 1, 2, 3] <3> [1, 2, 3, 4]` | [0, 1, 2, 3, 4] |
| `[0, 1, 2] <?> [2, 3]` | [0, 1, 2, 3] |
| `[0, 1] <?> [3, 2]` | [0, 1, 3, 2] |
| `[0, 1, 2] <2?> [2, 3]` | [0, 1, 2, 2, 3] |

### Named elision

`A <Tail> B` shares the pips of the phrase `Tail`. The last pips of `A` and the first pips of `B` must each be the pips of `Tail`, in order.

```crux
T = [1, 2]
[0, 1, 2] <T> [1, 2, 3]  // => [0, 1, 2, 3]
```

# The voice placeholder and names

## The _ op {#voice-ops}

`_` is the voice placeholder: it stands for the content of each voice. You can think of it as an iterator over a list of all the flattened single mots produced by each voice. A statement that contains `_` is a `_` op. It adds no voice of its own: Crux applies it to each voice after all voices are evaluated. Several `_` ops run in the order written.

```crux
[0, 1, 2, 3]       // Voice 1.
!
[7, 6, 5, 4]       // Voice 2.
_ . <x, x | /2>    // Each voice takes the rhythm.
_ . [10]           // Then each voice is transposed by 10.
// => voice 1: [10, 11 | /2, 12, 13 | /2]
// => voice 2: [17, 16 | /2, 15, 14 | /2]
```

An `!N` offset is added after the `_` ops, so its leading rest is not changed.

## Per-voice values

`_.count` is the number of pips in the voice that the `_` op works on, `_.duration` is its time, and `_.indexes` is the mot `[0..._.count - 1]`. They can be used wherever a number or a mot can, also inside a mot. An assignment that uses `_`, or a name defined that way, is deferred: it adds nothing to its voice, and Crux works it out again for each voice. Since 14.0 such a name is open: it can be called as an operator, and alone on its line it is a `_` op.

```crux
[0...3]                     // Voice 1.
!
[0...5]                     // Voice 2.
back = [_.count - 1...0]    // Deferred.
_ p back                    // Each voice in reverse order.
// => voice 1: [3, 2, 1, 0]
// => voice 2: [5, 4, 3, 2, 1, 0]
```

## The output of a voice

A voice plays the value of its last statement that is not a `_` op, a frame op, or a deferred assignment. An ordinary assignment counts.

## Names and operator letters

`r` is the rest. `a d p t z` are operators. These should not be used as names. `rev` and `unpack` are words of the language: a score that defines one of them uses its own. A word of two or more characters with only `x`, `o`, `r` and `_`, such as `xoox`, is a rhythm and cannot be a name. The same letters with capitals, such as `Xoox`, are reserved too. `X`, `O` and `R` alone are names. Inside a rhythm, `x`, `o` and `r` are always acts. An operator letter must not touch a letter, digit, or `_` after it: `B p 3`, not `B p3`. After a dot, `count`, `duration`, `indexes`, `pips` and `acts` are properties.

# Fill and the frame

## Fill

`A : | T` repeats `A` until the result lasts exactly `T`. The pip that crosses the end is shortened. `T` is a number, a fraction, a name, a property read, a curly, or arithmetic in parentheses.

```crux
[0, 2, 4] : | 8  // => [0, 2, 4, 0, 2, 4, 0, 2]
[0 | 2, 1 | 2] : | 3  // => [0 | 2, 1]
```

## Count, duration and indexes

`A.count` is the number of pips in `A`. `A.duration` is its time, the sum of the absolute values of its timescales. `A.indexes` is the mot of the indices of `A`, `[0...A.count - 1]`.

## The frame

`%` is a lazy placeholder for the whole piece (program). `%.duration = N` is a way to declare its length. When used this way, it should be placed above the first expression in the program. In the absence of that definition, the longest voice sets it. `%.duration` reads it, and `A : %` fills `A` to fit it by repeating `A` (truncating as needed). A voice or a `_` op can read it only when the program declares it.

## Frame ops

`%` is a placeholder, like `_`. It has no value of its own. When Crux runs a statement that contains `%`, it runs it once per voice, and each time `%` becomes that voice as a single, flattened mot.

A statement with `%` is a frame op. It adds no voice. It waits until every voice is evaluated, the `_` ops have run, and each voice has been placed in the frame. By then every random choice is made, so `%` is a fixed list of pips.

Placed means that each voice is made exactly as long as the frame: its `!N` offset becomes a leading rest, a short voice gets a rest at the end, and a long voice is cut, with a warning. So every `%` has the same duration. Crux places the voices only when the program declares the frame or has a frame op.

Frame ops are for operations on the whole piece that must keep the voices lined up:

| Crux | Effect |
|---|---|
| `% * [3, 0]` | The whole piece 3 steps up, then as written. |
| `% : 2` | The whole piece twice. |
| `% rev` | The whole piece backward. |

```crux
// #loop auto
[0, 1, 2, 3]     // Voice 1.
!8
[4, 5]           // Voice 2, at 8.
!
% * [3, 0]       // Each voice 3 higher, then as written.
// => voice 1: [3, 4, 5, 6, r | 6, 0, 1, 2, 3, r | 6]
// => voice 2: [r | 8, 7, 8, r | 8, 4, 5]
```

In the above, notice the use of `// #loop auto`. In Golden the duration of the frame can be set by the panel, which may prevent these frame ops from working as expected. `auto` means Golden just lets Crux do its normal business of setting `%.duration` from the longest voice.

# Elaboration

Three postfix operators elaborate a line the way a Schenkerian reading does: the dots fill leaps with passing steps, and `d` and `a` move the boundary between two notes. With `@` and a range, each acts on one place only.

## Passing steps

`A ...` is a postfix operator that operates on the mot preceding it, filling each leap between neighbouring pips with steps of 1 toward the next pip. Time is not divided: each new pip lasts as long as the pip before it, so the mot gets longer. Rests are not filled across.

```crux
[0, 1, 4, 3] ...  // => [0, 1, 2, 3, 4, 3]
[0, 1, 4, 1] @ [@1...2 ...]      // Only the leap from pip 1 to pip 2.  // => [0, 1, 2, 3, 4, 1]
```

## Delay and anticipation

`A d n` delays: each boundary between two pips moves later, and the pip after it keeps 1/2^n of its time. `A a n` anticipates: each boundary moves earlier, and the pip before it keeps 1/2^n of its time. `n` is 1 if left off, 0 changes nothing, and the total time stays the same. `n` is a number, a fraction, a name, a curly, or arithmetic in parentheses.

```crux
[0, 1, 2, 3] @ [@0...1 d]  // => [0 | 3/2, 1 | /2, 2, 3]
[0, 1, 2, 3] @ [@0...1 d 2]  // => [0 | 7/4, 1 | /4, 2, 3]
[0, 1, 2, 3] @ [@0...1 a]  // => [0 | /2, 1 | 3/2, 2, 3]
[0, 1, 2, 3] @ [@0...1 a 2]  // => [0 | /4, 1 | 7/4, 2, 3]
[0, 1, 2, 3] d  // => [0 | 3/2, 1, 2, 3 | /2]
```

## Nesting

A nested mot on the right of `.` elaborates a note in place: the note becomes a figure. With `/`, the figure takes the time of the note, so the line keeps its length.

```crux
[0, 2, 4] . [[0, 1, 0]/]          // A neighbour figure on every note.  // => [0 | /3, 1 | /3, 0 | /3, 2 | /3, 3 | /3, 2 | /3, 4 | /3, 5 | /3, 4 | /3]
[0, 2, 4] . [0, [1, 0]/, 0]       // An appoggiatura on the second note only.  // => [0, 3 | /2, 2 | /2, 4]
[0, 2, 4] @ [@1 * [0, 1, 0]/]     // The same idea, by index.  // => [0, 2 | /3, 3 | /3, 2 | /3, 4]
```

An elaboration can be elaborated again. Each level is one line, and each level keeps the time of the level before it:

```crux
line = [4 | 2, 2 | 2, 0 | 4]      // The background: a descent.
mid = line . [[1, 0]/]            // Each note takes an appoggiatura.
mid . [0, [0, -1, 0 | 2]/]        // Each resolution takes a lower mordent.  // => [5, 4 | /4, 3 | /4, 4 | /2, 3, 2 | /4, 1 | /4, 2 | /2, 1 | 2, 0 | /2, -1 | /2, 0]
```

The ornaments of `ornaments.crux` are defined this way: `turn = _ . [[1, 0, -1, 0]/]`.

# User operators

You can define your own operators. In a definition, `_` stands for what is written on the left of the operator, and `$` for what is written on its right.

```crux
nb = _ * [0, 1, 0]       // A neighbour figure: up a step and back.
[0, 2] nb  // => [0, 2, 1, 3, 0, 2]
```

```crux
tr = _, _ * $            // Play it, then again $ steps higher.
[0, 1, 2] tr 4  // => [0, 1, 2, 4, 5, 6]
```

The name of an operator has two or more characters, with a space before it. An operator with no `$` in its definition, such as `nb`, takes nothing on its right.

## Examples

```crux
long = _ @ [@-1 * $]     // Scale the last note by $.
[0, 2, 4] long |3  // => [0, 2, 4 | 3]
```

```crux
pal = _, _ rev           // A palindrome.
[0, 1, 2] pal  // => [0, 1, 2, 2, 1, 0]
```

```crux
seq = _ * [0...$ - 1]    // A sequence on $ steps, each one step higher.
[0, 2] seq 3  // => [0, 2, 1, 3, 2, 4]
```

```crux
fit = _ : | $.duration   // Repeat the left to the time of the right.
[0, 1] fit [3 | 2, 2]  // => [0, 1, 0]
```

```crux
win = _ p ([0...$ - 1] * [0..._.count - $])    // Windows of $ pips.
[0...4] win 3  // => [0, 1, 2, 1, 2, 3, 2, 3, 4]
```

`_.count`, `_.duration` and `_.indexes` measure the left side, and `$.count`, `$.duration` and `$.indexes` the right side.

## Random choices

With `=` every use of the operator makes the same choices. With `?=` every use chooses again.

```crux
same = _ * [{0...9}]
new ?= _ * [{0...9}]
[0] same, [0] same  // => [8, 8]
[0] new, [0] new  // => [7, 3]
```

# Libraries

A library is a Crux file of definitions and comments (14.2). It can define operators, helpers, phrases and rhythms. A score loads it with a directive line, `// #import name`. Then the score can use its names as it uses its own.

```crux
// #import ornaments.crux
theme = [0, 2, 4, 5]
theme au  // => [1 | /2, 0 | /2, 3 | /2, 2 | /2, 5 | /2, 4 | /2, 6 | /2, 5 | /2]
[2] turn  // => [3 | /4, 2 | /4, 1 | /4, 2 | /4]
[0 | 2] trill  // => [0 | /3, 1 | /3, 0 | /3, 1 | /3, 0 | 2/3]
```

## ornaments.crux

Golden and the Crux bundles include three libraries, `ornaments.crux`, `minimalist.crux` and `rhythm.crux`. For the Node tools they are the files in `examples/libraries/`. Each ornament divides the time of the note that it decorates, so a phrase keeps its length. `[4] au` decorates one note, and `[0, 2, 4] au` a whole phrase.

| Name | Ornament |
|---|---|
| `au`, `al` | Appoggiatura from above, from below. Aliases of `appoggiatura_upper` and `appoggiatura_lower`. |
| `grace_upper`, `grace_lower` | A quick note from above or below, then the note for three quarters of the time. |
| `mordent_upper`, `mordent_lower` | Up or down a step and back, then hold the note for half the time. Short names: `mu`, `ml`. |
| `slide` | Up into the note from a third below. |
| `turn`, `turn_inverted` | Circle the note, starting above it or below it. |
| `turn_after` | Hold the note for half the time, then turn. |
| `trill` | Two alternations with the step above, then settle on the note. |
| `trills n` | A trill of `n` alternations: `[0 \| 2] trills 4`. |
| `trill_upper`, `trill_turn` | A trill that starts on the step above. A trill that ends with a turn below. |

The definition of `turn`:

```crux
turn = _ . [[1, 0, -1, 0]/]
```

## rhythm.crux {#rhythm-crux}

`rhythm.crux` holds four helpers for rhythms. `hold` and `lean` scale the last or the first act; pass the time with its pipe. `fold` plays a phrase and then the phrase backward. `retime` scales the durations of a joined mot and keeps its attacks and rests.

```crux
// #import rhythm.crux
knock = xoox
```

| Crux | Resulting pips |
|---|---|
| `[4, 2] . (knock hold \|4)` | [4, 4, 4, 2 \| 4] |
| `[4, 2] lean \|3` | [4 \| 3, 2] |
| `[4, 2] fold 1` | [4, 2, 3, 5] |
| `([4] . xor) retime x_` | [4 \| 2, 4 \| 2, r \| 2] |

## minimalist.crux {#minimalist-crux}

`minimalist.crux` holds operators for pattern music (15.1): windows, step phasing, and cells that grow or thin out. Each works on any cell, and a rest in the cell is one position.

```crux
// #import minimalist.crux
cell = [0, 4, 2, 5]
```

| Crux | Resulting pips |
|---|---|
| `cell lens 2` | [0, 4, 4, 2, 2, 5] |
| `cell lens -2` | [2, 5, 4, 2, 0, 4] |
| `cell lens_wrap 2` | [0, 4, 4, 2, 2, 5, 5, 0] |
| `cell phase 1` | [0, 4, 2, 5, 4, 2, 5, 0, 2, 5, 0, 4, 5, 0, 4, 2] |
| `cell pendulum` | [0, 4, 2, 5, 2, 4] |
| `cell grow` | [0, 0, 4, 0, 4, 2, 0, 4, 2, 5] |
| `cell shed` | [0, 4, 2, 5, 4, 2, 5, 2, 5, 5] |
| `cell build` | [0, r, r, r, 0, 4, r, r, 0, 4, 2, r, 0, 4, 2, 5] |
| `cell thin` | [0, 4, 2, 5, 0, 4, 2, r, 0, 4, r, r, 0, r, r, r] |

| Name | Pattern, for the cell A B C D |
|---|---|
| `lens n` | The windows of `n` pips: AB BC CD. A negative `n` gives them from the other end: CD BC AB. |
| `lens_wrap n` | A window from each pip, past the end to the start: AB BC CD DA. |
| `phase n` | Each rotation `n` times, then one pip to the left. `phase 1` is ABCD BCDA CDAB DABC. |
| `pendulum` | Out and back, with each end once: ABCDCB. |
| `grow`, `shed` | A longer cell at each pass (A AB ABC ABCD), or a shorter one (ABCD BCD CD D). |
| `build`, `thin` | The cell keeps its length. Each pass shows one more position, or one less. The others are rests. |

`cell lens 2` is the old lens, `cell l [2]`. A width of 0 is 1, and a width above the count of the cell is the count. Both lenses keep diads and rests. The time of the width multiplies the durations: `cell lens [3 | 1/2]` plays the windows twice as fast. For two widths, write two calls: `cell lens 2, cell lens 3`.

The study `examples/libraries/minimalist-study.crux` has two voices of twelve bars: one changes while the other holds the cell.

## Rules

Put each import on its own line. A library can import other libraries. Crux loads the imports of a library first, and each library once in a run. A later library can redefine a name, and the score has the last word:

```crux
// #import ornaments.crux
au = _ * [0, 7]
[0] au  // => [0, 7]
```

Names in a library follow the same late lookup as local definitions. A library holds only definitions and comments: a voice or a `!` line in it is an error. Keep voices, `!` lines and the frame declaration in the score. Directives in a library have no effect. A missing library or a circular import stops the run, with an error that gives the line of the import:

```crux
// #import missing.crux
[0]
// error: #import missing.crux (line 1): Library not found.
```

## Hosts

**Golden and Cruxer.** Save a program of definitions in the program library, and put its exact name after `// #import`. A name can contain spaces. Give each library a unique name. Execute reads the saved programs again. A saved program with the name of an included library takes precedence over it. Show libraries, in the menu of the Crux panel, opens an editor for each library that the program imports.

**Node.** `tools/run.js` and `runCruxFile` in `src/files.js` read the files. A relative path starts at the file that imports it. Imports stay inside the folder of the score, unless the option `root` names a wider one.

```js
import { runCruxFile } from './src/files.js';
const result = runCruxFile('examples/libraries/ornament-study.crux');
```

**Other hosts.** Crux reads the directive as a comment. Resolve the imports before parsing with `golden.crux_imports(score, libraries)`, where `libraries` is a `Map` from name to text, or a function that returns the text. Pass the bindings it gives as `seedEnv` to `crux_interp`, and to the trace, the warnings and the section queries. The bundles hold the included libraries as `golden.cruxExampleLibraries`, a `Map` from name to text. See `docs/user-libraries.md`.

```js
const libraries = new Map([['steps.crux', 'up = _ * [1]']]);
const score = '// #import steps.crux\n[4] up';
const seedEnv = golden.crux_imports(score, libraries);
golden.crux_interp(score, seedEnv);
golden.crux_trace(score, { seedEnv });
```

# Appendix: examples

Each example mixes two or three ideas. The notes under it are what Crux gives, with the run seed `s1`. A program with random choices gives other notes with another seed. Click an example to try it.

## Examples

A range whose end is a choice: 2 or 4.

```crux
[0...{2, 4}]
// => [0, 1, 2, 3, 4]
```

A range, played twice.

```crux
[0...3] : 2
// => [0, 1, 2, 3, 0, 1, 2, 3]
```

A two-note figure moved up by 0, 1 and 2: a sequence.

```crux
[0, 2] * [0...2]
// => [0, 2, 1, 3, 2, 4]
```

Backward, with each note half as long.

```crux
[0...3] rev * [| /2]
// => [3 | /2, 2 | /2, 1 | /2, 0 | /2]
```

A diad, then a range.

```crux
[0 & 4, 1...3]
// => [0 & 4, 1, 2, 3]
```

Pick with negative indices reads a mot backward.

```crux
A = [5, 7, 9]
A p [-1...-3]
// => [9, 7, 5]
```

A rhythm gives a range long and short notes.

```crux
[0...3] . <x | 2, x | /2>
// => [0 | 2, 1 | /2, 2 | 2, 3 | /2]
```

Fill only the first leap with passing steps.

```crux
[0, 4, 2] @ [@0...1 ...]
// => [0, 1, 2, 3, 4, 2]
```

Delay the last boundary: a suspension.

```crux
[0, 1, 2, 3] @ [@2...3 d]
// => [0, 1, 2 | 3/2, 3 | /2]
```

An elision: the top note of the rise starts the fall.

```crux
A = [0...4]
A <> A rev
// => [0, 1, 2, 3, 4, 3, 2, 1, 0]
```

Join where the phrases meet, else play both.

```crux
[0, 1, 2] <?> [2, 3], [5] <?> [3]
// => [0, 1, 2, 3, 5, 3]
```

Ornaments from a library, on a phrase and on a long note.

```crux
// #import ornaments.crux
[0, 2] turn, [4 | 2] trill
// => [1 | /4, 0 | /4, -1 | /4, 0 | /4, 3 | /4, 2 | /4, 1 | /4, 2 | /4, 4 | /3, 5 | /3, 4 | /3, 5 | /3, 4 | 2/3]
```

Step phasing from a library: each rotation twice.

```crux
// #import minimalist.crux
[0, 2, 4] phase 2
// => [0, 2, 4, 0, 2, 4, 2, 4, 0, 2, 4, 0, 4, 0, 2, 4, 0, 2]
```

Fill a time of 5. Each pass chooses again.

```crux
[0, {2, 4}] : | 5
// => [0, 4, 0, 2, 0]
```

A seeded choice: the same four notes in every run.

```crux
[{0...7}?beef] : 4
// => [3, 3, 5, 1]
```

A pinned choice: one note for the run, four times.

```crux
[{0...7}==] : 4
// => [6, 6, 6, 6]
```

`A =` replays its choice. `B ?=` chooses again.

```crux
A = [{0...99}]
B ?= [{0...99}]
A, A, B, B
// => [83, 83, 31, 37]
```

A line zipped with its inversion.

```crux
A = [0, 2, 4]
A z (A ^ [-1])
// => [0, 0, 2, -2, 4, -4]
```

Every rotation of a three-note cell.

```crux
[0, 1, 2] ~ [0, 1, 2]
// => [0, 1, 2, 1, 2, 0, 2, 0, 1]
```

Two voices, the second one unit behind.

```crux
[0, 1, 2]
!
[0, 1, 2] > [1]
// => voice 1: [0, 1, 2]
// => voice 2: [r, 0, 1, 2]
```

A `_` op adds a copy one step up to every voice.

```crux
[0, 2, 4]
!2
[7, 5]
_ * [0, 1]
// => voice 1: [0, 2, 4, 1, 3, 5]
// => voice 2: [r | 2, 7, 5, 8, 6]
```

A frame op with a pinned step, on two voices.

```crux
%.duration = 4
[0, 1]
!
[4]
% * [0, {1...3}==]
// => voice 1: [0, 1, r | 2, 3, 4, r | 2]
// => voice 2: [4, r | 3, 7, r | 3]
```

Fill to the frame, with a voice that enters late.

```crux
%.duration = 6
[0, 1, 2] : %
!3
[7]
// => voice 1: [0, 1, 2, 0, 1, 2]
// => voice 2: [r | 3, 7, r | 2]
```

A neighbour figure on one pip, by a call in `@`.

```crux
nb = _ * [0, 1, 0]
[0, 2, 4] @ [@1 nb]
// => [0, 2, 3, 2, 4]
```

A binary operator: `$` is the top of a range.

```crux
up = _, [0...$]
[7] up 3
// => [7, 0, 1, 2, 3]
```

With `?=` each call chooses its own step.

```crux
shake ?= _ * [{0...9}]
[0, 2] shake, [0, 2] shake
// => [8, 10, 7, 9]
```

A call as a `_` op: every voice gets the neighbour figure.

```crux
nb = _ * [0, 1, 0]
[0, 2]
!
[4]
_ nb
// => voice 1: [0, 2, 1, 3, 0, 2]
// => voice 2: [4, 5, 4]
```

A frame op through a call, with a voice that enters late.

```crux
echo2 = _, _ * 2
%.duration = 3
[0, 1, 2]
!1
[5]
% echo2
// => voice 1: [0, 1, 2, 2, 3, 4]
// => voice 2: [r, 5, r, r, 7, r]
```

Repeat, then tie the equal neighbours.

```crux
([0, 0, 1] : 2) t
// => [0 | 2, 1, 0 | 2, 1]
```

Three notes in one unit, twice.

```crux
[[0, 1, 2]]/ : 2
// => [0 | /3, 1 | /3, 2 | /3, 0 | /3, 1 | /3, 2 | /3]
```

Fill to twice the duration of `A`.

```crux
A = [0, 2 | 2]
A : | (A.duration * 2)
// => [0, 2 | 2, 0, 2 | 2]
```

## Operators for a prelude

A host passes a prelude to Crux as `seedEnv`, or a score loads it as a [library](#libraries). Then the program can call its operators. Each name has two or more characters. The first line of each program is the definition.

Windows of `$` pips. `run win 3` is the old lens, `run l [3]`. The library `minimalist.crux` has it as `lens`, with windows from either end.

```crux
win = _ p ([0...$ - 1] * [0..._.count - $])
[0...4] win 3
// => [0, 1, 2, 1, 2, 3, 2, 3, 4]
```

Windows of `size`, each played `reps` times. `size` and `reps` are helpers: each reads `$` for the operator that uses it, so one right operand carries two values.

```crux
size = $ p [0]
reps = $ p [1]
winr = _ p (([0...size - 1] : reps) * [0..._.count - size])
[0...3] winr [2, 2]
// => [0, 1, 0, 1, 1, 2, 1, 2, 2, 3, 2, 3]
```

Scale the last note by `$`.

```crux
long = _ @ [@-1 * $]
[0, 2, 4] long |3
// => [0, 2, 4 | 3]
```

A neighbour figure: up a step and back.

```crux
nb = _ * [0, 1, 0]
[0, 4] nb
// => [0, 4, 1, 5, 0, 4]
```

Play it twice.

```crux
echo = _, _
[0, 2] echo
// => [0, 2, 0, 2]
```

Play it, then again `$` steps higher.

```crux
tr = _, _ * $
[0, 1, 2] tr 4
// => [0, 1, 2, 4, 5, 6]
```

A sequence on `$` steps, each one step higher.

```crux
seq = _ * [0...$ - 1]
[0, 2] seq 3
// => [0, 2, 1, 3, 2, 4]
```

A palindrome: the mot, then the mot backward.

```crux
pal = _, _ rev
[0, 1, 2] pal
// => [0, 1, 2, 2, 1, 0]
```

Upside down about step `$`.

```crux
inv = _ ^ [-1] * [$ * 2]
[0, 2, 4] inv 2
// => [4, 2, 0]
```

Twice as fast.

```crux
fast = _ * [| 1/2]
[0, 1 | 2] fast
// => [0 | /2, 1]
```

Fit to the time of the right operand.

```crux
fit = _ : | $.duration
[0, 1] fit [3 | 2, 2]
// => [0, 1, 0]
```

A frame op: the frame, then the frame two steps higher.

```crux
echo2 = _, _ * 2
%.duration = 2
[0]
!
[4, 5]
% echo2
// => voice 1: [0, r, 2, r]
// => voice 2: [4, 5, 6, 7]
```

# Golden directives

A directive is a comment line `// #name value`, on a line of its own. Crux reads it as a comment. Golden reads it as a setting each time the program runs. When a name appears twice, the later line wins. The Help page of the Crux panel lists all the directives.

## Time and pitch

| Directive | Meaning |
|---|---|
| `#bpm 140` | Tempo in beats per minute. |
| `#quanta 8n` | Duration of one time unit (here, an eighth note). |
| `#loop 8m` | Loop length in measures, or `auto`. A fixed loop is [the frame](#the-frame). |
| `#meter 3/4` | Meter for the key lane, the bars and the notation. |
| `#metricPattern 4 2 2` | Metric accents. Use `0 0 0` for none. |
| `#swing 0.3` | Global swing. |
| `#pitchRegime Major` | Named scale, or semitone list such as `0 2 3 7 9`. |
| `#tonic 2` | Tonic pitch class, 0–11. |
| `#keyLane 1 I, 7:3 V` | Key areas by bar (bar:beat). See `docs/crux-key-lane.md`. |
| `#tuning Harrison` | Tuning system. |

## Voices and sound

| Directive | Meaning |
|---|---|
| `#voice 2 FM Bell` | Voice 2 plays an FM synth (a species or a target name) with the preset Bell. Settings can follow: `volume 0.5`, `octave -1`. |
| `#voice * target` | Every voice plays the panel's picked target. N can be `*`, a range (`2-4`) or a list (`1,3`); a line for one voice wins. A name such as `Sampler-3` that does not exist yet is made. |
| `#instrument FM Bell` | Species and preset for the voices with no `#voice` line, from voice 2 on. `#instrument target` puts them on the panel's target. |
| `#preset Marimba` | Preset of the voice of the section that holds the line. |
| `#octave -1` | Octave offset of that voice. `#transposition` is in semitones. |
| `#volume 0.7` | Instrument level of that voice. |
| `#reverb` / `#delay` | Send levels, 0–1. `#delay2` and `#filterVerb` (also `#filtVerb`) are the same. |
| `#minDur 0.05` | Minimum note duration in seconds. |
| `#minVel 20` / `#maxVel 100` | Lower and upper velocity bounds, 1–127. |
| `#useDefaults` | Take unset values from `crux_defaults.crux`. |

## Loopers

| Directive | Meaning |
|---|---|
| `#looper a.wav, b.wav` | One file per looper, in order (Looper-1, Looper-2, ...). A file loads only when it differs from the file the looper has. |
| `#looperVolume 1.2, 0.8` | The volume of each looper, in the same order. |

## Notation and views

| Directive | Meaning |
|---|---|
| `#pianoRoll 900 180` | Width and height of the piano roll in pixels. |
| `#notation 900 120` | Width and height of the notation in pixels. |
| `#notationTransposition 2` | Semitones added to the score, key signature included. The sound does not change. |
| `#stavePerVoice true` | One staff for each section. Without it, voices that do not overlap or that stay apart share a staff. |
| `#clef treble, bass` | The clef of each staff: treble, bass, alto or tenor. One value sets all staves. |
| `#highlight true` | Only the gold notes (true), or only the moving line (false). |
| `#noviz` | Disable visuals. |

## Other

| Directive | Meaning |
|---|---|
| `#import ornaments.crux` | Load a [library](#libraries) of definitions, one per line. The Node tools read it too. |
| `#seed beef` | Run seed. |
| `#core A B / nug` | Levels and core for the stats, Fold and Mot views. |
| `#theme subject` | Definitions that the Fold view shows whole. |
| `#eval` | Evaluate the supplied JavaScript. |
| `#kaleidoscope` | Header of a program from the Kaleidoscope panel. Not read by the Crux panel. |
| `#tonicMidi`, `#keyFifths` | Written by the score import, with `#lens`, as a record. Not read. |
| `#scaleDeformation` | Removed. Ignored, with a warning. Use `#keyLane` or a custom `#pitchRegime`. |

# Quick reference

## Operators

| Fan | Cog | Operation | Effect |
|---|---|---|---|
| `*` | `.` or `.*` | Displace | Add displacements. Multiply timescales. |
| `^` | `.^` | Multiply | Multiply displacements. Multiply timescales. |
| `~` | `.~` | Rotate | Rotate left by k. Cog reads k positions ahead. |

## Rhythm

|  |  |  |  |
|---|---|---|---|
| `xor_` | A rhythm: attack the next pitch, attack again, rest, hold. | `P . R` | Join: the rhythm repeats over the pitches. |
| `x__x/xx/x` | A slash closes a beat of one unit. | `R . P` | Join: the rhythm plays once. |
| `T.pips`, `T.acts` | The halves of a joined mot. | `R * P` | Start the rhythm at each pitch in turn. |
| `<x, o \| 2>` | Brackets: acts with timescales. | `A rev` | Backward. |
| `R . S` | Scale the rhythm R by the timescales of S. | `T @ [@m x_]` | Replace act m. |
| `T unpack` | Every sounding note as its own pitch. | `R.count` | The number of acts. |

## Arrangers

|  |  |  |  |
|---|---|---|---|
| `A, B` | Concatenate. | `A > [k]` | Delay by k units. -k trims. |
| `A ., B` | Interleave, cycling B. | `A \ N` | Drop N end pips. -N drops first. |
| `A z B` | Alternate pips from A and B. | `A/` | Scale the total time to one unit. |
| `A : N` | Repeat N times. N can be a name. | `A <> B` | Concatenate sharing one pip. |
| `A : \| T` | Repeat to fill the time T. | `!` | Start a voice at time 0. |
| `A : %` | Fill to `%.duration`. | `!N` | Start a voice at time N. |
| `A p I` | Pick: take the pips of A at the indices in I. | `A @ [@m op k]` | At-index: apply `op k` to pip m, or replace it with `[@m v]`. `@m...n` is a span. |
| `%` | Stands for each voice in turn. | `%.duration = N` | Set the frame's duration. |

## Stochasticism

|  |  |  |  |
|---|---|---|---|
| `{a, b, c}` | Choose at each evaluation. | `{a, b}?seed` | Choose at each evaluation, seeded |
| `{a...b}` | Choose a whole number, a through b. | `{a, b}==` | Choose once per run. |
| `{a..b}` | Choose one strictly between a and b. | `{a, b}==seed` | Choose one, seeded. |
| `A = e` | New choice of e at each reference. | `A ?= e` | Evaluate e again at each reference. |

## Elaboration

Some require `// #import ornaments.crux`

|  |  |  |  |
|---|---|---|---|
| `A ...` | Fill each leap with steps of 1. | `A d n` | Delay each boundary. |
| `A a n` | Anticipate each boundary. | `A au` | Appoggiatura from above. |
| `A turn` | Turn around each note. | `A trill` | Trill each note with the step above. |

## User operators

|  |  |  |  |
|---|---|---|---|
| `nm = _ ... $` | Define an operator | `X nm Y` | A binary call. |
| `X nm` | A postfix call. | `$.count` | Measures the right operand. |

## Directives (comment lines: `// #name value`)

|  |  |  |  |
|---|---|---|---|
| `#loop auto` | loop size is longest voice duration. | `#quanta 8n` | The length of a timescale of 1. |
| `#seed beef` | Every run makes the same choices. | `#bpm 120` | Tempo, in beats per minute. |
| `#import f` | Load the library f. See Libraries. | `#pitchRegime S` | The scale that steps count in. |
