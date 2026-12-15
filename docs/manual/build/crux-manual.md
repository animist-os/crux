# Crux Reference Manual

Version 15.1.0. Built from docs/manual/ by tools/manual/build.mjs. The outputs (// =>, // ->) are what Crux gives with the run seed s1.

# Pips and mots

## The pip

A pip gives a displacement from a reference pitch, measured in scale steps. It contains a timescale as a second value, separated by the `|` character. This can be omitted to represent the default value of `1`. The timescale multiplies the host's unit duration.

| Pip | Meaning |
|---|---|
| `2` | Two steps up spanning one unit of duration. |
| `-1 \| 2` | One step down for two units. |
| `2 \| 1/2` | Two steps up for half a unit. |
| `r \| 2` | Rest for two units. |
| `\| 2` | Step 0 for two units. On the right of `*` it changes durations only. |
| `0 & 2 & 4 \| /2` | Reference, two steps up, and four steps up, together for one half unit. |

## The mot

A mot is an ordered sequence of non-overlapping pips. Successive durations determine onset times.

The rendering environment declares a reference "tonic" or root pitch and a "regime" which determines how many scale steps appear within an octave. With these declared, any mot can be expressed in standard notation. For example, take C3 as the root, the major scale as the regime, and a quarter note as the time unit:

```crux
[0, 1, 2, 3, 2]
```

## Nesting

A nested mot expands in place. Postfix `/` scales the total time of a mot to one unit: for a nested mot, one unit of the parent mot.

| Crux | Pip durations (units) |
|---|---|
| `[0, [2, 4], 1]` | 1, 1, 1, 1 |
| `[0, [2, 4]/, 1]` | 1, ½, ½, 1 |

## Ranges

Within a mot, `a...b` counts by ones from `a`, and gives `b` when the count lands on it. `a..b` leaves the ends out. Every pip of a range has timescale 1. A range takes no `|`: to give its pips another duration, write `[0...3] * [0 | /2]`.

| Crux | Resulting pips |
|---|---|
| `[0...3]` | [0, 1, 2, 3] |
| `[0..3]` | [1, 2] |
| `[0...3...-2]` | [0, 1, 2, 3, 2, 1, 0, -1, -2] |
| `[0...3] * [0 \| /2]` | [0 \| /2, 1 \| /2, 2 \| /2, 3 \| /2] |

# Operators

## Fan and Cog

In Fan form, each right operand pip acts on the entire left mot. In Cog form, successive left pips take successive right pips, cycling the right mot as needed.

The Fan (`*`) and Cog (`.`) forms of Displace are by far the most common operators in Crux. Both add pitch displacements and multiply timescales.

### Fan displacement

Each right pip specifies one copy. A copy can be transposed, expanded in time, compressed in time, or reversed.

| Crux | Resulting pips |
|---|---|
| `[0, 2, 4] * [0, 1]` | [0, 2, 4, 1, 3, 5] |
| `[0, 2] * [0, 3 \| 2]` | [0, 2, 3 \| 2, 5 \| 2] |
| `[0, 2, 4] * [0 \| -1]` | [4, 2, 0] |
| `[0...2] * [0, 2 \| -1, 4 \| /2]` | [0, 1, 2, 4, 3, 2, 4 \| /2, 5 \| /2, 6 \| /2] |
| `[0, 1] * [0, 2] * [0, 3 \| /2]` | [0, 1, 2, 3, 3 \| /2, 4 \| /2, 5 \| /2, 6 \| /2] |

### Cog displacement

The right mot supplies a cyclic pattern of transpositions, timescale factors, or rests.

| Crux | Resulting pips |
|---|---|
| `[0...4] . [0, 1]` | [0, 2, 2, 4, 4] |
| `[0...4] . [0 \| /2, 1 \| 2]` | [0 \| /2, 2 \| 2, 2 \| /2, 4 \| 2, 4 \| /2] |
| `[0...4] . [0, r]` | [0, r, 2, r, 4] |
| `[0...5] . [0 \| 2, 2 \| /2, r]` | [0 \| 2, 3 \| /2, r, 3 \| 2, 6 \| /2, r] |
| `[0, 2, 4] : 2 . [0 \| 2, 1 \| /2]` | [0 \| 2, 3 \| /2, 4 \| 2, 1 \| /2, 2 \| 2, 5 \| /2] |

## Operators for mots

| Fan | Cog | Operation | Effect |
|---|---|---|---|
| `*` | `.` | Displace | Add k to each step. Timescales multiply. |
| `^` | `.^` | Multiply | Multiply displacements. Multiply timescales. |
| `~` | `.~` | Rotate | Rotate left by k. Cog reads k positions ahead. |
|  | `.j` | Jam | Set each timescale to the timescale of k. No fan form. |
| `p` |  | Pick | Take pips from left at indices in right. |

## Mot operator examples

```crux
A = [0, 2, 3]
```

| Crux | Resulting pips |
|---|---|
| `A * [2]` | [2, 4, 5] |
| `A ^ [2]` | [0, 4, 6] |
| `A ~ [1]` | [2, 3, 0] |
| `A .~ [0, 1]` | [0, 3, 3] |
| `A .j [\| 2, \|]` | [0 \| 2, 2, 3 \| 2] |
| `A p [-1, 0]` | [3, 0] |

## Tie and key

`A t` joins neighbouring pips with the same step into one pip, and their timescales add. `t` is a postfix.

```crux
[0, 0, 1] t  // => [0 | 2, 1]
```

`X k K` gives the notes of `X` a key. The steps do not change: the host turns the key into accidentals. `K` is a mot of degrees such as `[0]` or `[0 | 4, 3 | 4]`, a path of Roman numerals such as `[I | 4, V | 2, vi~]`, or `c`, in which steps are half steps. The innermost key wins. In Golden, `#keyLane` is the outermost.

```crux
[0, 3, 6] k [V]    // F becomes F-sharp: G major on the 0.
```

## Operators for pips

Within a mot, `+`, `-`, `*`, and `/` operate on numerical values. `N` supplies a number in a pip expression. `A.count` counts the pips in mot `A`.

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

| Binding order | Class | Forms (examples) | Grouping |
|---|---|---|---|
| 1 (highest) | Postfix | `/` `t` `:N` `:\|T` `:%` `\N` `...` `..` `d n` `a n` | Left operand |
| 2 | Binary | `*` `.` `^` `~` `p` `k` `@` `>` `.^` `.~` `.j` `.,` and calls: `X name Y`, `X name` | Left to right |
| 3 | Zip | `z` | One zip per chain |
| 4 | Elision | `<>` `<n>` `<?>` `<n?>` `<Name>` | Left to right |
| 5 | Concatenation | `,` | Left to right |
| 6 | Assignment | `=` `?=` `%.duration =` | Name on left |
| 7 (lowest) | Voice separator | `!` `!N` | Alone on its line |

A call of a [user operator](#user-operators) binds at the binary level, also when it takes no right operand.

| Written | Groups as |
|---|---|
| `A * B ^ C` | `(A * B) ^ C` |
| `A * 2 z B * 3` | `(A * 2) z (B * 3)` |
| `A * B t` | `A * (B t)` |
| `A * B nb` | `(A * B) nb` |
| `A z B <> C, D` | `((A z B) <> C), D` |

## Nested right operand

A nested right mot can expand one left pip into several. Subdivision preserves the duration of the selected pip.

| Crux | Resulting pips |
|---|---|
| `[0,2,4] * [[2, -3], 0]` | [2, 4, 6, -3, -1, 1, 0, 2, 4] |
| `[0, 2, 4] . [0, [1, 0]/, 0]` | [0, 3 \| /2, 2 \| /2, 4] |

## Stochasticism

`{a, b, c}` chooses a list element. `{a...b}` chooses a whole number from `a` through `b`, and `{a..b}` one strictly between them; the ends of a range in curlies are whole numbers. A run is one call to the interpreter. A repeat can evaluate the same expression several times.

| Choice source | Choose at each evaluation | Keep first choice in run |
|---|---|---|
| Run generator | Open: `{0, 2, 5}` | Frozen: `{0, 2, 5}==` |
| Named seed | Seeded: `{0, 2, 5}?beef` | Frozen-seeded: `{0, 2, 5}==beef` |

The pin `==` keeps the first choice for the run. Before Crux 14.0 the pin was `$`. With a named seed, the seeded form reproduces a sequence, and the frozen-seeded form one value.

### Two references to A

`A = expr` replays its choices at each reference to `A`. `A ?= expr` evaluates each reference according to the choice forms in `expr`. A frozen choice still keeps its first value. With the run seed `s1`:

```crux
A = [{0...4}] : 3
A, A  // => [3, 1, 1, 3, 1, 1]
```

```crux
A ?= [{0...4}] : 3
A, A  // => [3, 4, 1, 1, 4, 1]
```

## Indexed application

`@` applies an operator to a pip or a span. With no operator, a value replaces it. Indices count from 0, from the end if negative, in the original mot. `@i...j` includes `i` and `j`. `@i..j` omits them.

| Crux | Resulting pips |
|---|---|
| `[0, 2 \| 2, 4] @ [@1 7 \| 2]` | [0, 7 \| 2, 4] |
| `[0, 1, 2, 3] @ [@1...2 * 2]` | [0, 3, 4, 3] |
| `[0, 1, 2, 3] @ [@0..3 * 2]` | [0, 3, 4, 3] |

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

Cog-concatenation (`.,`) cycles `B` until `A` ends. Zip (`z`) consumes each pip once. To join two phrases on a shared note, see [Elision](#elision).

## Repetition, shift, and truncation

```crux
A = [0, 1, 2]
```

| Crux | Resulting pips |
|---|---|
| `A : 2` | [0, 1, 2, 0, 1, 2] |
| `[0, 1:2, 2]` | [0, 1, 1, 2] |
| `A > [2]` | [r \| 2, 0, 1, 2] |
| `A > [-2]` | [2] |
| `A \ 2` | [0] |
| `A * [\| 2]` | [0 \| 2, 1 \| 2, 2 \| 2] |

Shift (`>`) measures time units. Drop (`\`) counts pips from the end, or from the front if the value is negative. A leading rest occupies the empty units at the start of the roll.

## Voices

`!` or `!N` begins a simultaneous voice. `!N` gives its onset in host units from the start. Each stands alone on its line. Definitions are shared across voices.

```crux
A = [0, 2, 4]
A        // Voice 1 enters at 0.
!2
A        // Voice 2 enters at 2.
// -> voice 1: [0, 2, 4]
// -> voice 2: [r | 2, 0, 2, 4]
```

# Elision

An elision joins two phrases on the note that ends the first and starts the second. That note plays once (14.1).

## One shared pip

`A <> B` plays `A`, then `B` without its first pip. The last pip of `A` and the first pip of `B` must be the same pip.

```crux
A = [0...5]
```

| Crux | Resulting pips |
|---|---|
| `A <> A * [0 \| -1]` | [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0] |
| `A, A * [0 \| -1]` | [0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0] |
| `[0, 0, 1] <> [1, 2, 2]` | [0, 0, 1, 2, 2] |

If they differ, the run stops with an error at the operator. The error names the first pair that differs, with indices from 0:

```crux
A = [0...4]
A <> [5, 4]
// error: Line 2, col 3: <> needs one shared pip. A[4] ends on 4 and right[0] starts on 5.
// error: Use <?> to keep both phrases when the boundary differs.
```

## A width, and the optional forms

`A <n> B` shares `n` pips: the last `n` of `A` and the first `n` of `B`, in order. `<1>` is `<>`. `A <?> B` and `A <n?> B` are the optional forms: when the pips differ, they play `A, B`. A width is one test, so `<2?>` never tries one pip. A side with fewer than `n` pips is a miss.

| Crux | Resulting pips |
|---|---|
| `[0, 1, 2, 3] <3> [1, 2, 3, 4]` | [0, 1, 2, 3, 4] |
| `[0, 1, 2] <?> [2, 3]` | [0, 1, 2, 3] |
| `[0, 1] <?> [3, 2]` | [0, 1, 3, 2] |
| `[0, 1, 2] <2?> [2, 3]` | [0, 1, 2, 2, 3] |

The width is a whole number above 0, with no space, sign, point or leading zero: `<3>`, not `< 3>`, `<-1>` or `<1.5>`. Spaces around the operator are free.

## Named elision

`A <Tail> B` shares the pips of the phrase `Tail`. The last pips of `A` and the first pips of `B` must each be the pips of `Tail`, in order. So a phrase with the wrong pitches fails, also when the two sides agree. `Tail` is a closed name for a nonempty mot, or a number, which is one pip. Digits are always a width: `<4>` shares four pips, whatever `4` names.

```crux
T = [1, 2]
[0, 1, 2] <T> [1, 2, 3]  // => [0, 1, 2, 3]
```

```crux
T = [1, 3]
[0, 1, 2] <T> [1, 2, 3]
// error: Line 2, col 11: <T> needs the two pips of T at the end of left and the start of right. left[2] is 2 and T[1] is 3.
```

The name runs once, after both sides, as a reference written there would. A `?=` name draws again and an `=` name does not, so give the phrase one `=` binding. `<Tail?>` and an expression in the brackets, such as `<T * 2>`, are errors for now.

## The same pip

Two pips are the same when they have the same step, the same diad steps in order, the same tag, a time of the same sign within the time tolerance, and the same key. Two rests of the same time are the same pip. A rest and a note always differ. Keys compare by sound: `[0] k [V]` and `([-4] k [I]) * [4]` are the same key. A pip with a key and a pip with none differ. The shared pip is the pip of `A`.

```crux
[0, 2 | 2] <?> [2, 1]     // The times differ: no join.  // => [0, 2 | 2, 2, 1]
[r | 2] <> [r | 2, 0]     // Two rests of one time: a join.  // => [r | 2, 0]
```

## Choices and the frame

The run evaluates each side once, as for the comma. A miss of `<?>` plays the values that the run already has. For a join that holds with a random choice, give both phrases one locked choice:

```crux
Peak = {4, 5}
A = [0...Peak]
B = [Peak...0]
A <> B  // => [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0]
```

An elision cannot work on the frame, because voices could lose different amounts of time:

```crux
[0, 1]
% <> [1]
// error: Line 2, col 3: "<>" cannot work on the frame: voices could lose different amounts of time. Join each voice with _ before it is placed.
```

Join each voice with `_` before it is placed:

```crux
[0, 1, 2]
!
[4, 3]
_ <?> [3, 2]
// -> voice 1: [0, 1, 2, 3, 2]
// -> voice 2: [4, 3, 2]
```

## Precedence {#elision-precedence}

An elision binds below `z` and above the comma (see [Precedence](#precedence)). A chain folds from the left, and each join compares against the result so far. A call stops at the operator: `A nb <> B` is `(A nb) <> B`. Inside a mot a join stands in parentheses: `[(A <> B), 0]`. A user operator can hold one:

```crux
join = _ <> $
[0, 1] join [1, 2]  // => [0, 1, 2]
```

# The voice placeholder and names

## The _ op {#voice-ops}

`_` is the voice placeholder: it stands for the content of each voice. A statement with a free `_` is a `_` op (a global op before 12.0): a `_` written in it, or in an open name that it uses, that no call fills (see [User operators](#user-operators)). It adds no pips to its own voice. Crux applies it to each voice after all voices are evaluated, in the order written.

```crux
[0, 1, 2, 3]       // Voice 1.
!
[7, 6, 5, 4]       // Voice 2.
_ .j [|, | /2]     // Each voice takes the rhythm.
_ . [10]           // Then each voice is transposed by 10.
// -> voice 1: [10, 11 | /2, 12, 13 | /2]
// -> voice 2: [17, 16 | /2, 15, 14 | /2]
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
// -> voice 1: [3, 2, 1, 0]
// -> voice 2: [5, 4, 3, 2, 1, 0]
```

## The output of a voice

A voice plays the value of its last statement that is not a `_` op, a frame op, or a deferred assignment. An ordinary assignment counts.

## Names and operator letters

`r` is the rest. `a d k p t z` are operators; `f j l m s` were, and each gives an error that names its new form. An operator letter must not touch a letter, digit, or `_` after it: `B p 3`, not `B p3`. After a dot, `count`, `duration` and `indexes` are properties. An assignment to `r`, to one of these letters, or to a property name runs, with a warning.

# Fill and the frame

## Fill

`A : | T` repeats `A` until the result lasts exactly `T`. The pip that crosses the end is shortened. `T` is a number, a fraction, a name, a property read, a curly, or arithmetic in parentheses.

```crux
[0, 2, 4] : | 8  // => [0, 2, 4, 0, 2, 4, 0, 2]
[0 | 2, 1 | 2] : | 3  // => [0 | 2, 1]
```

## Count, duration and indexes

`A.count` is the number of pips in `A`. `A.duration` is its time, the sum of the absolute values of its timescales. `A.indexes` is the mot of the indices of `A`, `[0...A.count - 1]`.

```crux
A = [0 | 2, 1 | -3]
[A.count, A.duration]  // => [2, 5]
A.indexes  // => [0, 1]
```

## The frame

The frame is one span of time that all voices share. `%.duration = N` declares its length, above the first expression. Without it, a host can pass a length (Golden passes a fixed loop), or else the longest voice sets it. `%.duration` reads it, and `A : %` fills `A` to it. A voice or a `_` op can read it only when the program declares it or the host passes it: the longest voice is known too late.

When the program declares the frame or has a frame op, Crux places every voice in it. The offset becomes a leading rest, a short voice gets a rest at its end, and a long voice is cut, with a warning.

## Frame ops

A statement with a free `%` is a frame op: a `%` written in it, or in an open name that it uses. `%.duration` and `A : %` read a number, and are not holes. A frame op runs on each placed voice, after the `_` ops. Since 14.0, `%` can stand where any operand can, also on the right. On the left of an operator, these work on `%`: the binary `*` `^` `>` `k` and the comma, and the postfix `: N`, `: | T`, `: %`, `/` and `t`. So all voices keep one length. The rest of the op makes its random choices once for all voices.

```crux
[0, 1, 2, 3]     // Voice 1.
!8
[4, 5]           // Voice 2, at 8.
!
% * [3, 0]       // Each voice 3 higher, then as written.
// -> voice 1: [3, 4, 5, 6, r | 6, 0, 1, 2, 3, r | 6]
// -> voice 2: [r | 8, 7, 8, r | 8, 4, 5]
```

The frame is 10, the end of voice 2. Voice 2 enters at 8 and again at 18. The output lasts 20. With `_ * [3, 0]` the program runs as before 12.0, and nothing is padded.

# Elaboration

Four postfix operators elaborate a line the way a Schenkerian reading does: the dots fill leaps with passing steps, and `d` and `a` move the boundary between two notes. With `@` and a range, each acts on one place only.

## Passing steps

`A ...` fills each leap between neighbouring pips with steps of 1 toward the next pip. `A ..` gives only those steps, without the pips of `A`. Time is not divided: each new pip lasts as long as the pip before it, so the mot gets longer. Rests are not filled across. These are the range forms `a...b` and `a..b`, on a mot that exists.

```crux
[0, 1, 4, 3] ...  // => [0, 1, 2, 3, 4, 3]
[0, 4, 1] ..  // => [1, 2, 3, 3, 2]
[0 | 2, 3] ...  // => [0 | 2, 1 | 2, 2 | 2, 3]
[0, 1, 4, 3] @ [@1...2 ...]      // Only the leap from pip 1 to pip 2.  // => [0, 1, 2, 3, 4, 3]
```

## Delay and anticipation

`A d n` delays: each boundary between two pips moves later, and the pip after it keeps 1/2^n of its time. `A a n` anticipates: each boundary moves earlier, and the pip before it keeps 1/2^n of its time. `n` is 1 if left off, 0 changes nothing, and the total time stays the same. `n` is a number, a fraction, a name, a curly, or arithmetic in parentheses. Every boundary is worked out from the durations before the operator.

```crux
[0, 1, 2, 3] @ [@0...1 d]  // => [0 | 3/2, 1 | /2, 2, 3]
[0, 1, 2, 3] @ [@0...1 d 2]  // => [0 | 7/4, 1 | /4, 2, 3]
[0, 1, 2, 3] @ [@0...1 a]  // => [0 | /2, 1 | 3/2, 2, 3]
[0, 1, 2, 3] @ [@0...1 a 2]  // => [0 | /4, 1 | 7/4, 2, 3]
[0, 1, 2, 3] d  // => [0 | 3/2, 1, 2, 3 | /2]
```

An `@` entry hands its operators only the target, so the target of `d` or `a` is a range of two pips: `@0...1 d` delays pip 1. `@1 d` is an error that names the range to write. A rest is a pip like any other. `% ...`, `% d` and `% a` are errors.

```crux
[r, 0] d  // => [r | 3/2, 0 | /2]
```

A name right after `d` or `a` is its `n`. To call a user operator after them, use parentheses: `(A d) nb`, not `A d nb`.

# User operators

A definition can leave holes (14.0). `_` is the left hole and `$` the right hole. A name whose definition has a free hole is open. An open name of two or more characters can stand where an operator goes: `X name Y` puts `X` in `_` and `Y` in `$`. This is a call.

```crux
win = _ p ([0...$ - 1] * [0..._.count - $])
run = [0...5]
run win 3  // => [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]
```

The left side of a call is any expression: `(B * A) win 2`.

## Free holes

The free holes of an expression are the holes that nothing in it fills. A hole written in it is free. A name adds the free holes of its definition. A call fills the `_` and `$` of the name that it calls. So a name made from a call can have fewer holes than the name it calls.

```crux
win = _ p ([0...$ - 1] * [0..._.count - $])    // Free _ and $: binary.
win3 = _ win 3                                 // Free _: postfix.
size = $ p [0]                                 // Free $: a helper.
```

## Binary and postfix

A name with a free `_` and a free `$` takes a right operand. A name with a free `_` and no free `$` takes none. A call binds as the binary operators do, left to right: `A nb win 3` is `(A nb) win 3`. Write a space before the name. Inside a mot a call stands in parentheses: `[(A win 2), 9]`.

```crux
nb = _ * [0, 1, 0]
[0, 2] nb  // => [0, 2, 1, 3, 0, 2]
[0, 1, 4, 3] @ [@1 nb]     // The target is _.  // => [0, 1, 2, 1, 4, 3]
```

## Helper names and the operands

A name with `$` and no `_` is a helper. It cannot be called, but a definition can use it, and it reads the holes of the call. So one right operand can carry two values. `$.count`, `$.duration` and `$.indexes` measure the right operand, as `_.count` and the others measure the left.

```crux
size = $ p [0]
reps = $ p [1]
winr = _ p (([0...size - 1] : reps) * [0..._.count - size])
run = [0...5]
run winr [3, 2]      // Each window of 3, twice.  // => [0, 1, 2, 0, 1, 2, 1, 2, 3, 1, 2, 3, 2, 3, 4, 2, 3, 4, 3, 4, 5, 3, 4, 5]
```

```crux
fit = _ : | $.duration
[0] fit [3 | 2, 4]  // => [0, 0, 0]
```

## Statements

A statement with a free `_` is a `_` op. `_ win 3` works on every voice, and so does an open name alone on its line. A statement with a free `%` is a frame op: `% echo2` with `echo2 = _, _` plays every placed voice twice, and `echo` alone, with `echo = %, %`, does the same. `% win 2` is an error at the `p` in the body of `win`.

```crux
nb = _ * [0, 1, 0]
[2]
nb  // => [2, 3, 2]
```

## Choices

With `=` every call replays the choices of the body. With `?=` every call chooses again. An operand makes its choices once for its call, even when the body uses it twice:

```crux
twice ?= _, _
[{0...9}] twice, [{0...9}] twice  // => [8, 8, 7, 7]
```

## Calls in @ entries

An open name in an `@` entry is a call, and the target is its `_`. With `keep = _`, write `@1 [keep]` for the voice in the place of the pip.

## Redefinition

A call keeps the shape that its name had where the call is written. A later definition gives the body, and a definition of another shape is an error at the call:

```crux
op = _
wrap = _ op
op = _, $
[1] wrap
// error: Line 2, col 10: "op" took no right operand where "wrap" calls it, but it takes a right operand now. A call keeps the shape and the holes its name had where the call is written: define the new "op" under another name.
// error: In the body of "wrap" (defined at line 2, col 1), called at line 4, col 5.
```

## More

The appendix has [examples](#appendix-examples) and [operators for a prelude](#operators-for-a-prelude). A host passes a prelude as `seedEnv`, and every program can then call its operators. A score can also load operators from a [library](#libraries).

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

Golden and the Crux bundles include two libraries, `ornaments.crux` and [minimalist.crux](#minimalist-crux). For the Node tools they are the files in `examples/libraries/`. Each ornament divides the time of the note that it decorates, so a phrase keeps its length. `[4] au` decorates one note, and `[0, 2, 4] au` a whole phrase.

| Name | Ornament |
|---|---|
| `au`, `al` | Appoggiatura from above, from below. Aliases of `appoggiatura_upper` and `appoggiatura_lower`. |
| `mordent_upper` | Up a step and back, then hold the note for half the time. |
| `mordent_lower` | Down a step and back, then hold the note for half the time. |
| `turn`, `turn_inverted` | Circle the note, starting above it or below it. |
| `trill` | Two alternations with the step above, then settle on the note. |

The definition of `turn`:

```crux
turn = _ . [[1, 0, -1, 0]/]
```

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
// -> [0, 1, 2, 3, 4]
```

A range, played twice.

```crux
[0...3] : 2
// -> [0, 1, 2, 3, 0, 1, 2, 3]
```

A two-note figure moved up by 0, 1 and 2: a sequence.

```crux
[0, 2] * [0...2]
// -> [0, 2, 1, 3, 2, 4]
```

One pip on the right reverses the range and halves each note.

```crux
[0...3] * [0 | -1/2]
// -> [3 | /2, 2 | /2, 1 | /2, 0 | /2]
```

A diad, then a range.

```crux
[0 & 4, 1...3]
// -> [0 & 4, 1, 2, 3]
```

Pick with negative indices reads a mot backward.

```crux
A = [5, 7, 9]
A p [-1...-3]
// -> [9, 7, 5]
```

Jam gives a range a long-short rhythm.

```crux
[0...3] .j [| 2, | /2]
// -> [0 | 2, 1 | /2, 2 | 2, 3 | /2]
```

Fill only the first leap with passing steps.

```crux
[0, 4, 2] @ [@0...1 ...]
// -> [0, 1, 2, 3, 4, 2]
```

Delay the last boundary: a suspension.

```crux
[0, 1, 2, 3] @ [@2...3 d]
// -> [0, 1, 2 | 3/2, 3 | /2]
```

An elision: the top note of the rise starts the fall.

```crux
A = [0...4]
A <> A * [0 | -1]
// -> [0, 1, 2, 3, 4, 3, 2, 1, 0]
```

Join where the phrases meet, else play both.

```crux
[0, 1, 2] <?> [2, 3], [5] <?> [3]
// -> [0, 1, 2, 3, 5, 3]
```

Ornaments from a library, on a phrase and on a long note.

```crux
// #import ornaments.crux
[0, 2] turn, [4 | 2] trill
// -> [1 | /4, 0 | /4, -1 | /4, 0 | /4, 3 | /4, 2 | /4, 1 | /4, 2 | /4, 4 | /3, 5 | /3, 4 | /3, 5 | /3, 4 | 2/3]
```

Step phasing from a library: each rotation twice.

```crux
// #import minimalist.crux
[0, 2, 4] phase 2
// -> [0, 2, 4, 0, 2, 4, 2, 4, 0, 2, 4, 0, 4, 0, 2, 4, 0, 2]
```

Fill a time of 5. Each pass chooses again.

```crux
[0, {2, 4}] : | 5
// -> [0, 4, 0, 2, 0]
```

A seeded choice: the same four notes in every run.

```crux
[{0...7}?beef] : 4
// -> [3, 3, 5, 1]
```

A pinned choice: one note for the run, four times.

```crux
[{0...7}==] : 4
// -> [6, 6, 6, 6]
```

`A =` replays its choice. `B ?=` chooses again.

```crux
A = [{0...99}]
B ?= [{0...99}]
A, A, B, B
// -> [83, 83, 31, 37]
```

A line zipped with its inversion.

```crux
A = [0, 2, 4]
A z (A ^ [-1])
// -> [0, 0, 2, -2, 4, -4]
```

Every rotation of a three-note cell.

```crux
[0, 1, 2] ~ [0, 1, 2]
// -> [0, 1, 2, 1, 2, 0, 2, 0, 1]
```

Two voices, the second one unit behind.

```crux
[0, 1, 2]
!
[0, 1, 2] > [1]
// -> voice 1: [0, 1, 2]
// -> voice 2: [r, 0, 1, 2]
```

A `_` op adds a copy one step up to every voice.

```crux
[0, 2, 4]
!2
[7, 5]
_ * [0, 1]
// -> voice 1: [0, 2, 4, 1, 3, 5]
// -> voice 2: [r | 2, 7, 5, 8, 6]
```

A frame op with a pinned step, on two voices.

```crux
%.duration = 4
[0, 1]
!
[4]
% * [0, {1...3}==]
// -> voice 1: [0, 1, r | 2, 3, 4, r | 2]
// -> voice 2: [4, r | 3, 7, r | 3]
```

Fill to the frame, with a voice that enters late.

```crux
%.duration = 6
[0, 1, 2] : %
!3
[7]
// -> voice 1: [0, 1, 2, 0, 1, 2]
// -> voice 2: [r | 3, 7, r | 2]
```

A neighbour figure on one pip, by a call in `@`.

```crux
nb = _ * [0, 1, 0]
[0, 2, 4] @ [@1 nb]
// -> [0, 2, 3, 2, 4]
```

A binary operator: `$` is the top of a range.

```crux
up = _, [0...$]
[7] up 3
// -> [7, 0, 1, 2, 3]
```

With `?=` each call chooses its own step.

```crux
shake ?= _ * [{0...9}]
[0, 2] shake, [0, 2] shake
// -> [8, 10, 7, 9]
```

A call as a `_` op: every voice gets the neighbour figure.

```crux
nb = _ * [0, 1, 0]
[0, 2]
!
[4]
_ nb
// -> voice 1: [0, 2, 1, 3, 0, 2]
// -> voice 2: [4, 5, 4]
```

A frame op through a call, with a voice that enters late.

```crux
echo2 = _, _ * 2
%.duration = 3
[0, 1, 2]
!1
[5]
% echo2
// -> voice 1: [0, 1, 2, 2, 3, 4]
// -> voice 2: [r, 5, r, r, 7, r]
```

Repeat, then tie the equal neighbours.

```crux
([0, 0, 1] : 2) t
// -> [0 | 2, 1, 0 | 2, 1]
```

Three notes in one unit, twice.

```crux
[[0, 1, 2]]/ : 2
// -> [0 | /3, 1 | /3, 2 | /3, 0 | /3, 1 | /3, 2 | /3]
```

Fill to twice the duration of `A`.

```crux
A = [0, 2 | 2]
A : | (A.duration * 2)
// -> [0, 2 | 2, 0, 2 | 2]
```

## Operators for a prelude

A host passes a prelude to Crux as `seedEnv`, or a score loads it as a [library](#libraries). Then the program can call its operators. Each name has two or more characters. The first line of each program is the definition.

Windows of `$` pips. `run win 3` is the old lens, `run l [3]`. The library [minimalist.crux](#minimalist-crux) has it as `lens`, with windows from either end.

```crux
win = _ p ([0...$ - 1] * [0..._.count - $])
[0...4] win 3
// -> [0, 1, 2, 1, 2, 3, 2, 3, 4]
```

Windows of `size`, each played `reps` times. `size` and `reps` are helpers.

```crux
size = $ p [0]
reps = $ p [1]
winr = _ p (([0...size - 1] : reps) * [0..._.count - size])
[0...3] winr [2, 2]
// -> [0, 1, 0, 1, 1, 2, 1, 2, 2, 3, 2, 3]
```

Reverse, with the durations.

```crux
rev = _ * [0 | -1]
[0, 2, 4 | 2] rev
// -> [4 | 2, 2, 0]
```

A neighbour figure: up a step and back.

```crux
nb = _ * [0, 1, 0]
[0, 4] nb
// -> [0, 4, 1, 5, 0, 4]
```

Play it twice.

```crux
echo = _, _
[0, 2] echo
// -> [0, 2, 0, 2]
```

Play it, then again `$` steps higher.

```crux
tr = _, _ * $
[0, 1, 2] tr 4
// -> [0, 1, 2, 4, 5, 6]
```

A sequence on `$` steps, each one step higher.

```crux
seq = _ * [0...$ - 1]
[0, 2] seq 3
// -> [0, 2, 1, 3, 2, 4]
```

A palindrome: the mot, then the mot backward.

```crux
pal = _, _ * [0 | -1]
[0, 1, 2] pal
// -> [0, 1, 2, 2, 1, 0]
```

Upside down about step `$`.

```crux
inv = _ ^ [-1] * [$ * 2]
[0, 2, 4] inv 2
// -> [4, 2, 0]
```

Twice as fast.

```crux
fast = _ * [| 1/2]
[0, 1 | 2] fast
// -> [0 | /2, 1]
```

Fit to the time of the right operand.

```crux
fit = _ : | $.duration
[0, 1] fit [3 | 2, 2]
// -> [0, 1, 0]
```

A frame op: the frame, then the frame two steps higher.

```crux
echo2 = _, _ * 2
%.duration = 2
[0]
!
[4, 5]
% echo2
// -> voice 1: [0, r, 2, r]
// -> voice 2: [4, 5, 6, 7]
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
|  | `.j` | Jam | Set timescales from the timescales of k. Steps stay. |
| `p` |  | Pick | Take pips from left at indices in right. |
| `@` |  | At-index | Apply `[@i op k]`, or replace with `[@i v]`. `@i...j` is a span. |

## Arrangers

|  |  |  |  |
|---|---|---|---|
| `A, B` | Concatenate. | `A > [k]` | Delay by k units. Negative k trims. |
| `A ., B` | Interleave, cycling B. | `A \ N` | Drop N end pips. Negative N drops first. |
| `A z B` | Alternate pips from A and B, then the rest of the longer. | `A * [\| k]` | Multiply durations by k. |
| `A : N` | Repeat N times. N can be a name. | `A/` | Scale the total time to one unit. |
| `A : \| T` | Repeat to fill the time T. | `!` | Start a voice at time 0. |
| `A : %` | Fill to `%.duration`. See Fill and the frame. | `!N` | Start a voice at time N. |

## Stochasticism

|  |  |  |  |
|---|---|---|---|
| `{a, b, c}` | Choose an element at each evaluation. | `{a, b}?seed` | Each evaluation. The seed reproduces the sequence. |
| `{a...b}` | Choose a whole number, a through b. | `{a, b}==` | Choose once per run. |
| `{a..b}` | Choose one strictly between a and b. | `{a, b}==seed` | Choose once. The seed reproduces the choice. |
| `A = e` | Replay the choices of e at each reference. | `A ?= e` | Evaluate e again at each reference. |

## Properties and the frame

|  |  |  |  |
|---|---|---|---|
| `A.count` | The number of pips of A. | `A.indexes` | The mot `[0...A.count - 1]`. |
| `A.duration` | The time of A. | `%.duration = N` | Declare the frame. |
| `_` | Each voice's content. See The voice placeholder. | `%` | Each placed voice. See Fill and the frame. |

## User operators

|  |  |  |  |
|---|---|---|---|
| `nm = _ ... $` | An operator: `_` and `$` are its holes. | `X nm Y` | A binary call. |
| `nm = $ ...` | A helper: not called, reads the holes of the call. | `X nm` | A postfix call. |
| `_ nm` | A `_` op: on every voice. So is `nm` alone. | `% nm` | A frame op: on every placed voice. |
| `$.count` | Measures the right operand. | `[(X nm), 9]` | A call in a mot. |

## Elaboration

|  |  |  |  |
|---|---|---|---|
| `A ...` | Fill each leap with steps of 1. | `A d n` | Delay each boundary. |
| `A ..` | The steps only, not the pips of A. | `A a n` | Anticipate each boundary. |

## Elision and libraries

|  |  |  |  |
|---|---|---|---|
| `A <> B` | Share one pip. An error if they differ. | `A <?> B` | Share one pip if they match, else `A, B`. |
| `A <n> B` | Share n pips. | `A <n?> B` | Share n pips if they match, else `A, B`. |
| `A <Nm> B` | Share the phrase Nm. See Elision. | `// #import f` | Load the library f. See Libraries. |
