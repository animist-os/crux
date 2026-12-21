# Operators {.new-page}

## Fan and Cog

In Fan form, each right operand pip acts on the entire left mot. In Cog form, successive left pips take successive right pips, cycling the right mot as needed.

The Fan (`*`) and Cog (`.`) forms of Displace are by far the most common operators in Crux. Both add pitch displacements and multiply timescales.

### Fan displacement

Each right pip specifies one copy. A copy can be transposed, expanded in time, compressed in time, or reversed.

```crux rows
[0, 2, 4] * [0, 1]
[0, 2] * [0, 3 | 2]
[0, 2, 4] * [0 | -1]
[0...2] * [0, 2 | -1, 4 | /2]
[0, 1] * [0, 2] * [0, 3 | /2]
```

### Cog displacement

The right mot supplies a cyclic pattern of transpositions, timescale factors, or rests.

```crux rows
[0...4] . [0, 1]
[0...4] . [0 | /2, 1 | 2]
[0...4] . [0, r]
[0...5] . [0 | 2, 2 | /2, r]
[0, 2, 4] : 2 . [0 | 2, 1 | /2]
```

## Operators for mots

| Fan | Cog | Operation | Effect |
|---|---|---|---|
| `*` | `.` | Displace | Add k to each step. Timescales multiply. |
| `^` | `.^` | Multiply | Multiply displacements. Multiply timescales. |
| `~` | `.~` | Rotate | Rotate left by k. Cog reads k positions ahead. |

## Examples

Read these expressions from left to right. Each operator acts on the result so far. Crux evaluates the part in parentheses first.

Compare the last two rows. Without parentheses, `^ [-1]` inverts the whole phrase. With parentheses, it inverts only the offsets `[0, 3]`. The melody keeps its shape and repeats three steps lower.

```crux rows
A = [0, 2, 3]
---
A * [2]
A ^ [2]
A ~ [1]
A ^ [-1] * [3]
A * [0, 4 | -1]
A * [0, 1] ~ [2]
A ^ [2] . [0, 1 | /2]
A ~ [0, 1] * [0, -1] . [0 | 2, 0, 0]
A * [0, 3 | /2, 0]
A * [0, 3] ^ [-1]
A * ([0, 3] ^ [-1])
```

## Operators for pips

Within a mot, `+`, `-`, `*`, and `/` operate on numerical values. `N` supplies a number in a pip expression. `A.count` counts the pips in mot `A`.

## Examples

```crux rows
N = 3
A = [0, 2, 4]
---
[2 + 3, 2 - 3, 2 * 3, 6 / 3]
[0, N - 1, N * 2]
[A.count]
```

## Precedence {#precedence}

From tightest to loosest: postfix operators, binary operators and calls of [user operators](#user-operators), zip (`z`), elision (`<>`), then the comma.

| Written | Groups as |
|---|---|
| `A * B ^ C t` | `(A * B) ^ (C t)` |
| `A * B nb z C <> D, E` | `((((A * B) nb) z C) <> D), E` |

## Ranges

Within a mot, `a...b` counts by ones from `a`, and gives `b` when the count lands on it. `a..b` leaves the ends out.

```crux rows
[0...3]
[0...3...-2]
[0...3] * [0 | /2]
```

## Nested right operand

A nested right mot can expand one left pip into several. Subdivision preserves the duration of the selected pip.

```crux rows
[0,2,4] * [[2, -3], 0]
[0, 2, 4] . [0, [1, 0]/, 0]
```

## Rhythm {.new-page}

Rhythm is normally applied near the surface of a piece (the bottom lines of the program). This is because nested timescales are far less common than nested pitches. The operators `.j` and `.` are generally the way to apply a rhythm to a mot, and this is done by defining the rhythmic pattern with a mot that has 0 pitch displacements (like `[|,|/2]`).


```crux rows durations
[0...4] . [|, | /2]
[0...4] .j [|, | /2]
[0 | 2, 1...4] . [|, | /2]
[0 | 2, 1...4] .j [|, | /2]
```

Jam (`.j`) coerces the mot's timescales. Cog displacement (`.`) multiplies the mot's timescales. These cog forms are generally the more useful ones when applying rhythm to a mot, because the cyclic nature of the cog means the rhythmic pattern repeats without regard to the length of the mot being modified. Jam (`.j`) is almost always the right choice, for the reason outlined below the examples.


That first example may lead you to expect that the simple `.` is the way to apply a rhythmic pattern to a mot, but remember that it multiplies. The only reason that example happens to work the same way as `.j` is that every timescale of `[0...4]` is 1. Use `.j` to apply (or to "jam forcefully") a recurring rhythmic pattern such as `[|, | /2, | /2]` to any mot, whether that mot has non-default timescales or not.

## Stochasticism {.new-page}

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
A, A        // =>
```

```crux
A ?= [{0...4}] : 3
A, A        // =>
```

## Indexed application

`@` applies an operator to a pip or a span. With no operator, a value replaces it. Indices count from 0, from the end if negative, in the original mot. `@m...n` includes `m` and `n`. `@m..n` omits them.

```crux rows
[0, 2 | 2, 4] @ [@1 7 | 2]
[0, 1, 2, 3] @ [@1...2 * 2]
```

## Pick

`A p I` takes the pips of `A` at the indices in `I`, in the order of `I`. A negative index counts from the end.

```crux rows
[5, 6, 7, 8] p [3, 0, -2]
[5, 6, 7, 8] p [3...0]
```
