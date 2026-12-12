# Quick reference {.new-page}

## Operators

| Fan | Cog | Operation | Effect |
|---|---|---|---|
| `*` | `.` or `.*` | Displace | Add displacements. Multiply timescales. |
| `^` | `.^` | Multiply | Multiply displacements. Multiply timescales. |
| `~` | `.~` | Rotate | Rotate left by k. Cog reads k positions ahead. |
| | `.j` | Jam | Set timescales from the timescales of k. Steps stay. |
| `A t` | `.t` | Tie | Join neighbours with the same step. Cog: where k is not 0. |
| `p` | | Pick | Take pips from left at indices in right. |
| `k` | | Key | Give the left mot the key k. Steps stay. See Tie and key. |
| `@` | | At-index | Apply `[@i op k]`, or replace with `[@i v]`. `@i...j` is a span. |

## Arrangers

| | | | |
|---|---|---|---|
| `A, B` | Concatenate. | `A > [k]` | Delay by k units. Negative k trims. |
| `A ., B` | Interleave, cycling B. | `A \ N` | Drop N end pips. Negative N drops first. |
| `A z B` | Alternate pips from A and B, then the rest of the longer. | `A * [\| k]` | Multiply durations by k. |
| `A : N` | Repeat N times. N can be a name. | `A/` | Scale the total time to one unit. |
| `A : \| T` | Repeat to fill the time T. | `!` | Start a voice at time 0. |
| `A : %` | Fill to `%.duration`. See Fill and the frame. | `!N` | Start a voice at time N. |

## Stochasticism

| | | | |
|---|---|---|---|
| `{a, b, c}` | Choose an element at each evaluation. | `{a, b}?seed` | Each evaluation. The seed reproduces the sequence. |
| `{a...b}` | Choose a whole number, a through b. | `{a, b}==` | Choose once per run. |
| `{a..b}` | Choose one strictly between a and b. | `{a, b}==seed` | Choose once. The seed reproduces the choice. |
| `A = e` | Replay the choices of e at each reference. | `A ?= e` | Evaluate e again at each reference. |

## Properties and the frame

| | | | |
|---|---|---|---|
| `A.count` | The number of pips of A. | `A.indexes` | The mot `[0...A.count - 1]`. |
| `A.duration` | The time of A. | `%.duration = N` | Declare the frame. |
| `_` | Each voice's content. See The voice placeholder. | `%` | Each placed voice. See Fill and the frame. |

## User operators

| | | | |
|---|---|---|---|
| `nm = _ ... $` | An operator: `_` and `$` are its holes. | `X nm Y` | A binary call. |
| `nm = $ ...` | A helper: not called, reads the holes of the call. | `X nm` | A postfix call. |
| `_ nm` | A `_` op: on every voice. So is `nm` alone. | `% nm` | A frame op: on every placed voice. |
| `$.count` | Measures the right operand. | `[(X nm), 9]` | A call in a mot. |

## Elaboration

| | | | |
|---|---|---|---|
| `A ...` | Fill each leap with steps of 1. | `A d n` | Delay each boundary. |
| `A ..` | The steps only, not the pips of A. | `A a n` | Anticipate each boundary. |

## Elision and libraries

| | | | |
|---|---|---|---|
| `A <> B` | Share one pip. An error if they differ. | `A <?> B` | Share one pip if they match, else `A, B`. |
| `A <n> B` | Share n pips. | `A <n?> B` | Share n pips if they match, else `A, B`. |
| `A <Nm> B` | Share the phrase Nm. See Elision. | `// #import f` | Load the library f. See Libraries. |
