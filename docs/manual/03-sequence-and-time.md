# Sequence and time {.new-page}

## Concatenation and interleaving

```crux rows
A = [0, 1, 2]
B = [9]
---
A, B
A ., B
A z B
```

Cog-concatenation (`.,`) cycles `B` until `A` ends. Zip (`z`) consumes each pip once. To share a note between phrases, see [Elision](#elision).

## Repetition, shift, and truncation

```crux rows
A = [0, 1, 2]
---
A : 2
[0, 1:2, 2]
A > [2]
A \ 2
A * [| 2]
A rev
```

Shift (`>`) measures time units. Drop (`\`) counts pips from the end, or from the front if the value is negative. A leading rest occupies the empty units at the start of the roll.

`rev` (a postfix word) plays its left side backward. Tie (`t`, a postfix) joins neighbouring pips with the same step: `[0, 0, 1] t` is `[0 | 2, 1]`.

## Voices

`!` or `!N` begins a simultaneous voice. `!N` gives its onset in host units from the start. Each stands alone on its line. Definitions are shared across voices.

```crux
A = [0, 2, 4]
A        // Voice 1 enters at 0.
!2
A        // Voice 2 enters at 2.
```

## Elision

An elision happens when the ending of one phrase is identical to the beginning of the next phrase. In this case, the repetition is eliminated, and the remaining material serves both purposes at once. Most often an elision is only a single pip, but it can be a longer sequence.

### One shared pip

Assuming the last pip of mot `A` is the same as the first pip of mot `B`, then `A <> B` plays `A`, then `B` without its first pip.

```crux rows
A = [0...5]
---
A <> A rev
A, A rev
[0, 0, 1] <> [1, 2, 2]
```

### A width, and the optional forms

`A <n> B` shares `n` pips: the last `n` of `A` and the first `n` of `B`, in order. `<1>` is `<>`. `A <?> B` and `A <n?> B` are the optional forms: when the pips differ, they play `A, B`.

```crux rows
[0, 1, 2, 3] <3> [1, 2, 3, 4]
[0, 1, 2] <?> [2, 3]
[0, 1] <?> [3, 2]
[0, 1, 2] <2?> [2, 3]
```

### Named elision

`A <Tail> B` shares the pips of the phrase `Tail`. The last pips of `A` and the first pips of `B` must each be the pips of `Tail`, in order.

```crux
T = [1, 2]
[0, 1, 2] <T> [1, 2, 3]    // =>
```
