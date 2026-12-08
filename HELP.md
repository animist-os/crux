## Crux quick reference

### Program Structure
- **Sections**: Use `!` to separate sections. Each section returns its final mot value. Program returns an array of all section results.
- **Assignments**: Variables persist across sections within the same program.
- **Directives**: a line `// #name value` is a comment to Crux. Directives are a convention of the hosts (Golden, Wad), not part of the language, and they are still changing. The current forms and examples are in the disrupterbox repo, `modules/golden/crux_directives.js` and its tests. Ask Andy about anything not covered there.

### Operators (fan vs cog)
- Concatenation: `,` — concatenate mots.
- Repeat: `Expr : N` — repeat a mot N times, unpacks to a fan add followed by an identity mot of length N. N may be a name bound to a number (`X : n`)
- Subdivide: `/` (postfix) — scale the mot to one unit of time: divide each pip's timeScale by the mot's total duration.
- Drop: `Expr \ N` (postfix) — drop N pips from the end; a negative N drops from the start.
- Zip: `A z B` — round-robin interleave; `A z B z C` is one three-way zip. `z` binds looser than the other binary operators: `A * 2 z B * 3` is `(A * 2) z (B * 3)`. Postfix `(A, B)z` was removed in 10.0.
- Spread add: `*` — outer/cartesian combine; steps add, timeScales multiply (RHS ts < 0 reverses LHS for that r).
- Spread mul (expand): `^` — outer/cartesian with step multiply.
- Tile add: `.` or `.*` — elementwise add with RHS cycled.
- Tile mul: `.^` — elementwise multiply with RHS cycled.
- Tile zip: `.,` — elementwise interleave with RHS cycling (RHS mod/rotates through LHS length).
- Rotate: `~` (fan), `.~` (cog) — rotate LHS by k positions for each k in RHS.
- Jam: `j` (fan), `.j` (cog). Replace steps with RHS. A RHS timeScale of 1 keeps the left duration; any other sets it. Pipe-only entries (`| 3`, `|`) keep the step and set the duration.
- Steps (fan): `s` — for each k in RHS, emit LHS transposed by 0..k and concatenate. k is a distance, not a target. `A s [k | t]` is `A * [0 | t, ..., k | t]`: diads are kept and a negative t reverses LHS in each copy (since 8.0). (Before 6.0 this was `->`.)
- Steps (cog): `.s` — per-position run for each LHS value up to k (cycled). Diads are kept; only |t| is used. (Before 6.0 this was `.->`.)
- Inversion: `^ [-1]` turns a mot upside down about 0. About k: `X ^ [-1] * [2k]`. (`m` and `.m`, mirror, were removed in 7.0.)
- Lens: `l` (fan), `.l` (cog) — sliding window emission.
- Tie: `t` (postfix unary), `.t` (cog) — `t` merges adjacent equal-step pips; `.t` uses mask.
- Fold: `f` (fan) — the mot followed by its reverse, transposed by each RHS value.
- Pick: `p` — `X p I` takes the pips of X at the indices in I, in I's order. Negative counts from the end, out of range is skipped, a rest in I is a rest. (Since 8.1.)
- At-index: `@`. Apply operators at given positions only: `X @ [@2 * -7, @-1 j 7, @1..3 ^ -1 * 4]`. Each entry is `@index` or `@first..last` (inclusive, negative from the end), then one or more operators with their arguments. An entry with no operator (`[@2 -7]`, the 3.x form) is a parse error.
- Displace: `>` — shift a mot forward in time by prepending rest; negative values trim from front (anticipation).
- Mot TimeScale: `||` — scale all pip durations in a mot by a factor.



Pips:

* Range: `[0->3] === [0, 1, 2, 3]`
* Chained range: `[0->2->0] === [0, 1, 2, 1, 0]`
* Arithmetic and names (inside a mot only): with `P = 3`, `[P - 1 | 2, P * 2] === [2 | 2, 6]` and `[P -> P - 1] === [3, 2]`. Every name in the arithmetic must hold a single number: with `T = [0, 1, 2]`, `[T * 2]` is an error. For the fan add inside a mot, put a mot on the right: `[T * [2]]`.
* Random Choice: `[{0, 1, 2}] === one of [0] [1] [2]`
* Random Range: `[{-2 -> 2}] === random integer from -2 to 2`
* Fractional steps: `[1/2, -3/4]` emits `[0.5, -0.75]`
* Tags (character pips): `r` (rest)

### Binary Mot Operators

| Operator | Example | Result |
|---|---|---|
| Concatenate `,` | `[0, 1], [2]` | `[0, 1, 2]` |
| Repeat `Expr : N` | `[1] : 3` | `[1, 1, 1]` |
| Subdivide `/` | `[[0,1,2]]/` | `[0\|/3, 1\|/3, 2\|/3]` |
| Subdivide `/` (unequal) | `[[0, 1\|2]]/` | `[0\|/3, 1\|0.666667]` |
| Drop `\` | `[0,1,2,3,4] \ 1` | `[0, 1, 2, 3]` |
| Drop `\` (from start) | `[0,1,2,3,4] \ -2` | `[2, 3, 4]` |
| Zip `z` | `[0,0,0] z [1,1,1]` | `[0,1,0,1,0,1]` |
| Spread add `*` | `[1,2,3] * [0\|-1]` | `[3, 2, 1]` |
| Spread mul `^` | `[1, 2] ^ [2]` | `[2, 4]` |
| Tile add `.` | `[0,1,2] . [10,20]` | `[10, 21, 12]` |
| Tile add `.*` | `[0,1,2] .* [10,20]` | `[10, 21, 12]` |
| Tile mul `.^` | `[1,2] .^ [2]` | `[2, 4]` |
| Tile zip `.,` | `[0,1,2] ., [9,8,7]` | `[0,9,1,8,2,7]` |
| Rotate (fan) `~` | `[0,1,2,3] ~ [-1]` | `[3, 0, 1, 2]` |
| Rotate (cog) `.~` | `[0,1,2,3] .~ [1,2]` | `[1, 3, 3, 1]` |
| Steps (fan) `s` | `[0, 3] s [2]` | `[0, 3, 1, 4, 2, 5]` |
| Steps (cog) `.s` | `[0, 3] .s [2]` | `[0,1,2, 3,4,5]` |
| Inversion `^ [-1]` | `[0, 2, 4] ^ [-1]` | `[0, -2, -4]` |
| Inversion about 2 | `[0, 2, 4] ^ [-1] * [4]` | `[4, 2, 0]` |
| Lens (fan) `l` | `[0,1,2,3] l [2]` | `[0,1, 1,2, 2,3]` |
| Lens (cog) `.l` | `[0,1,2] .l [2]` | `[0,1, 1,2, 2,0]` |
| Jam (fan) `j` | `[0,1,2,3] j [0,7]` | `[0,0,0,0, 7,7,7,7]` |
| Jam (cog) `.j` | `[0,1,2,3] .j [0,7]` | `[0,7,0,7]` |
| Jam keeps duration `j` | `[1\|2, 2] j [7]` | `[7\|2, 7]` |
| Jam sets duration `j` | `[1\|2, 2] j [7\|3]` | `[7\|3, 7\|3]` |
| Tie (postfix) `t` | `[0, 0\|/2, 0\|/2, 1] t` | `[0\|2, 1]` |
| Tie (cog) `.t` | `[0\|/2, 0\|/2, 0\|/2, 1] .t [1]` | `[0\|1.5, 1]` |
| Fold (fan) `f` | `[0,1,2] f [0]` | `[0, 1, 2, 2, 1, 0]` |
| Pick `p` | `[5, 6, 7, 8] p [3, 0, -2]` | `[8, 5, 7]` |
| At-index `@` | `[0->5] @ [@2 * -7]` | `[0, 1, -5, 3, 4, 5]` |
| At-index range `@` | `[0,1,2,3] @ [@1..2 ~ 1]` | `[0, 2, 1, 3]` |
| At-index jam `@` | `[0\|2, 1] @ [@0 j 7]` | `[7\|2, 1]` |
| Displace `>` | `[0,1,2] > [1]` | `[r, 0, 1, 2]` |
| Displace (frac) `>` | `[0,1,2] > [1/2]` | `[r\|/2, 0, 1, 2]` |
| Displace (neg) `>` | `[0,1,2] > [-1]` | `[1, 2]` |
| Mot TimeScale `\|\|` | `[0,1,2] \|\| [2]` | `[0\|2, 1\|2, 2\|2]` |
| Mot TimeScale (half) `\|\|` | `[0,1,2] \|\| [1/2]` | `[0\|/2, 1\|/2, 2\|/2]` |



### All RNG-bearing syntax, with examples

- **Curly random range `{a -> b}`**: inclusive integer
```text
[{1 -> 6}]           // d6
[{-2 -> 2}]
```

- **Curly random choice `{a, b, c, ...}`**
```text
[{0, 2, 5}]
```

- **Curly flavors** (see `docs/crux-agent-guide.md` section 1.7)
```text
[{1 -> 6}$c0de]      // frozen-seeded: the same choice every time
[{0,2,5}?beef]:4     // seeded: chosen at each use, the same sequence every run
[{0,2,5}$]:4         // frozen: chosen once per run
```

- **Random endpoints in ranges**:
```text
[{0 -> 2} -> 4]
[1 -> {2, 4}]
[{0 -> 1} -> {3, 5}]
```

- **Random timeScale for numeric pip via pipe**
```text
[3 | * {2,4}]       // multiply duration by 2 or 4
[3 | / {2,4}]       // divide duration by 2 or 4
```

- **Random step from curly + timeScale via pipe**
```text
[{1,2} | 2]                 // fixed ts
[{1,2} | * {2,4}]           // random ts
[{1 -> 4}$cafe | / {2,4}$babe]  // both seeded
```

- **Random timeScale for special/tagged pips (e.g., rest `r`)**
```text
[r | * {2,4}]
[r | / {2,4}]
```

- **Range with random per-element divide timeScale**
```text
[1 -> 5 | / {2,4}]
```

- **Range with fixed multiply timeScale (non-random, shown for context)**
```text
[1 -> 4 | 2]
```

- **Bare curly as a value (random-step pip)**
```text
[{0,1,2}]          // picks a single step; timeScale 1
[{1 -> 6}]         // same; random in 1..6
```

- Note: You can combine these forms inside larger expressions (concat, fan/cog ops, etc.). RNG is used wherever a `Curly` appears, and wherever a `RandNum` is accepted after a pipe.

- If you need determinism for a specific random choice or range, add `$hhhh` (one fixed choice) or `?hhhh` (a fixed sequence) to that curly expression.
- `A = expr` makes the same choices at every use of `A` in a run. `A ?= expr` chooses again at each use.
- A name used in its own definition means its earlier value: `A = [0, 1]` then `A = A * [1, 0]` gives `[1, 2, 0, 1]`.

- Use curly syntax `{...}` for random choices. A single `|` is the timeScale pipe, and `||` is the mot timeScale operator.
