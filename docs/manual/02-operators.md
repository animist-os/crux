# Operators {.new-page}

## Fan and Cog

In Fan form, each right operand pip acts on the entire left mot. In Cog form, successive left pips take successive right pips, cycling the right mot as needed.

The Fan (`*`) and Cog (`.`) forms of Displace are by far the most common operators in Crux. Both add pitch displacements and multiply timescales.

### Fan displacement

Each right pip specifies one copy. A copy can be transposed, expanded in time, or compressed in time.

```crux rows
[0, 2, 4] * [0, 1]
[0, 2] * [0, 3 | 2]
[0...2] * [0, 4 | /2]
[0, 1] * [0, 2] * [0, 3 | /2]
```

### Cog displacement

The right mot supplies a cyclic pattern of transpositions and timescale factors.

```crux rows
[0...4] . [0, 1]
[0...4] . [0 | /2, 1 | 2]
[0...5] . [0 | 2, 2 | /2]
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
A, A rev * [4]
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

```crux rows
[4, 2] . xoox___
[0...2] . xr
xorx . [0, 1]
xo * [0, 2, 4]
```

A place is one unit until a slash closes a beat. A hold after a slash ties over the beat.

```crux rows
[0, 1] . x__x/
[0...4] . x__x/xx/x
[0, 1] . x/_x/
[0...2] . xx/_x/
```

A word has two or more places and no spaces. It cannot be a name. `xx/xx/` lasts two units, and `(xx/xx)/` lasts one.

### Rhythms in brackets

The long form of a rhythm is a list of acts in angle brackets. An act takes a timescale, as a pip does: `x | 2`. `xoox` and `<x, o, o, x>` are the same rhythm. Use brackets for one act, for a long rest such as `<r | 40>`, and for a timescale that is a name.

A bracket rhythm can hold a word, a name, or another bracket rhythm. With `/` that part takes one unit.

```crux rows
pair = xo
n = 3
---
[0...4] . <x, x | /2>
[0, 1] . <x | n, x>
[4, 2] . <xoo, x | 4>
[0, 1] . <pair/, x | 2>
```

One `x` plays a whole ornament, and an `o` after it repeats the note the ornament lands on.

```crux rows
[[1, 0]/, 0] . x_o_x
```

### The bon

The result of a join has both pitches and a rhythm. It is a bon. Each operator finds its half: `* 4` and `^ -1` move the pitches, `* | 2` scales the rhythm, and comma, repeat, drop, rotate and pick move whole acts. A bon takes no second rhythm.

`T.pips` and `T.acts` read the two halves. Write them with no space around the point. Joined again they give T, so a change to one half keeps the other.

```crux rows
T = [4, 2] . xoox___
---
T
T.pips
(T.pips . [0, 1]) . T.acts
T.pips . (T.acts . x_)
T rev
```

`rev` plays its left side backward: the pitches of a mot, the acts of a rhythm, or both for a bon. `unpack` makes every sounding note a pitch of its own, so `T unpack` has the pitches `[4, 4, 4, 2]`.

A rhythm on the right of a rhythm scales it: the timescales multiply, and the right side repeats. An `o` on the right turns an attack into a reattack, and an `r` silences it.

| Crux | Result |
|---|---|
| `xoox . x__x` | `x__oo__x` |
| `xxxx . xo` | `xoxo` |
| `xoox . xxxr` | `xoor` |

At-index replaces the half it is given: `T @ [@-1 7]` gives the last act a new pitch, `T @ [@-1 x_]` a new act, and `T @ [@-1 * | 2]` scales it.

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
