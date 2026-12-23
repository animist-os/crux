# Quick reference {.new-page}

## Operators

| Fan | Cog | Operation | Effect |
|---|---|---|---|
| `*` | `.` or `.*` | Displace | Add displacements. Multiply timescales. |
| `^` | `.^` | Multiply | Multiply displacements. Multiply timescales. |
| `~` | `.~` | Rotate | Rotate left by k. Cog reads k positions ahead. |

## Rhythm

| | | | |
|---|---|---|---|
| `<x, o, r \| 2>` | A rhythm: attack the next pitch, attack again, rest. | `P . R` | Join: the rhythm repeats over the pitches. |
| `<<x, x>/, x>` | A rhythm in one unit of a rhythm. | `R . P` | Join: the rhythm plays once. |
| `T.pips`, `T.acts` | The halves of a joined mot. | `R * P` | Start the rhythm at each pitch in turn. |
| `R . S` | Scale the rhythm R by the durations of S. | `A rev` | Backward. |
| `T unpack` | Every sounding note as its own pitch. | `T @ [@m <x \| 2>]` | Replace act m. |

## Arrangers

| | | | |
|---|---|---|---|
| `A, B` | Concatenate. | `A > [k]` | Delay by k units. -k trims. |
| `A ., B` | Interleave, cycling B. | `A \ N` | Drop N end pips. -N drops first. |
| `A z B` | Alternate pips from A and B. | `A/` | Scale the total time to one unit. |
| `A : N` | Repeat N times. N can be a name. | `A <> B` | Concatenate sharing one pip. |
| `A : \| T` | Repeat to fill the time T. | `!` | Start a voice at time 0. |
| `A : %` | Fill to `%.duration`. | `!N` | Start a voice at time N. |
| `A p I` | Pick: take the pips of A at the indices in I. | `A @ [@m op k]` | At-index: apply `op k` to pip m, or replace it with `[@m v]`. `@m...n` is a span. |
|  `%` | Stands for each voice in turn, padded to the frame's length. `% * [3, 0]` plays the whole piece 3 steps up, then as written. |`%.duration = N` | Set the frame's duration.  | | |


## Stochasticism

| | | | |
|---|---|---|---|
| `{a, b, c}` | Choose at each evaluation. | `{a, b}?seed` | Choose at each evaluation, seeded |
| `{a...b}` | Choose a whole number, a through b. | `{a, b}==` | Choose once per run. |
| `{a..b}` | Choose one strictly between a and b. | `{a, b}==seed` | Choose one, seeded. |
| `A = e` | New choice of e at each reference. | `A ?= e` | Evaluate e again at each reference. |

## Elaboration

Some require `// #import ornaments.crux`

| | | | |
|---|---|---|---|
| `A ...` | Fill each leap with steps of 1. | `A d n` | Delay each boundary. |
| `A a n` | Anticipate each boundary. | `A au` | Appoggiatura from above. |
| `A turn` | Turn around each note. | `A trill` | Trill each note with the step above. |


## User operators

| | | | |
|---|---|---|---|
| `nm = _ ... $` | Define an operator | `X nm Y` | A binary call. |
| `X nm` | A postfix call. | `$.count` | Measures the right operand. |


## Directives (comment lines: `// #name value`)

| | | | |
|---|---|---|---|
| `#loop auto` | loop size is longest voice duration. | `#quanta 8n` | The length of a timescale of 1. |
| `#seed beef` | Every run makes the same choices. | `#bpm 120` | Tempo, in beats per minute. |
| `#import f` | Load the library f. See Libraries. | `#pitchRegime S` | The scale that steps count in. |
