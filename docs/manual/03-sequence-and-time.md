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
