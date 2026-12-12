# Operators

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
| | `.j` | Jam | Set each timescale to the timescale of k. No fan form. |
| `t` | `.t` | Tie | Join neighbours with the same step. Cog: where k is not 0. |
| `p` | | Pick | Take pips from left at indices in right. |
| `k` | | Key | Give the left mot the key k. The steps stay. |

## Mot operator examples

```crux rows
A = [0, 2, 3]
---
A * [2]
A ^ [2]
A ~ [1]
A .~ [0, 1]
A .j [| 2, |]
A p [-1, 0]
```

## Tie and key

`A t` joins neighbouring pips with the same step into one pip, and their timescales add. `t` is a postfix. `A .t K` joins a pip to the next one where the pip of `K`, read in turn, is not 0.

```crux
[0, 0, 1] t                // =>
[0, 0, 0, 0] .t [0, 1]     // =>
```

`X k K` gives the notes of `X` a key. The steps do not change: the host turns the key into accidentals. `K` is a mot of degrees such as `[0]` or `[0 | 4, 3 | 4]`, a path of Roman numerals such as `[I | 4, V | 2, vi~]`, or `c`, in which steps are half steps. The innermost key wins. In Golden, `#keyLane` is the outermost.

```crux quiet
[0, 3, 6] k [V]    // F becomes F-sharp: G major on the 0.
```

## Operators for pips

Within a mot, `+`, `-`, `*`, and `/` operate on numerical values. `N` supplies a number in a pip expression. `A.count` counts the pips in mot `A`.

```crux rows
N = 3
A = [0, 2, 4]
---
[2 + 3, 2 - 3, 2 * 3, 6 / 3]
[0, N - 1, N * 2]
[A.count]
```

## Precedence {#precedence}

| Binding order | Class | Forms (examples) | Grouping |
|---|---|---|---|
| 1 (highest) | Postfix | `/` `t` `:N` `:\|T` `:%` `\N` `...` `..` `d n` `a n` | Left operand |
| 2 | Binary | `*` `.` `^` `~` `p` `k` `@` `>` `.^` `.~` `.j` `.t` `.,` and calls: `X name Y`, `X name` | Left to right |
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

```crux rows
[0,2,4] * [[2, -3], 0]
[0, 2, 4] . [0, [1, 0]/, 0]
```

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
A, A        // =>
```

```crux
A ?= [{0...4}] : 3
A, A        // =>
```

## Indexed application

`@` applies an operator to a pip or a span. With no operator, a value replaces it. Indices count from 0, from the end if negative, in the original mot. `@i...j` includes `i` and `j`. `@i..j` omits them.

```crux rows
[0, 2 | 2, 4] @ [@1 7 | 2]
[0, 1, 2, 3] @ [@1...2 * 2]
[0, 1, 2, 3] @ [@0..3 * 2]
```
