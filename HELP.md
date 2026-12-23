## Crux quick reference

### Program Structure
- **Sections**: Use `!` to separate sections. Each section returns its final mot value. Program returns an array of all section results.
- **The `!` line**: `!` or `!N` stands alone on its line. Only a comment can share it. A `;` ends a line, so `[0, 1]; !8; [4, 5]` is legal (12.0).
- **Assignments**: Variables persist across sections within the same program.
- **Voice placeholder**: `_` is each voice's content. A statement with `_` is a `_` op: it runs on every voice and adds no voice. It was called the global placeholder before 12.0.
- **The frame**: `%.duration = N` declares the frame duration. `%` is each voice after it is placed in the frame. A statement with `%` in it is a frame op, such as `% * [3, 0]` (12.0). Since 14.0 `%` can stand where any operand can, also on the right: `%, % * 2`, `[0, 7] * %`. See "The frame" in `GRAMMAR.md`.
- **Properties**: `A.count` is the number of pips in A, and `A.duration` its time. `_.count`, `_.duration` and `%.duration` read the voice and the frame. `.length` is the old name of `.count` and warns (12.0).
- **User operators**: a name defined with `_` (and `$`) is called after its left operand: `run win 3` (14.0). See below.
- **Libraries**: `// #import ornaments.crux`, alone on its line, loads a file of definitions (14.2). The program can then use its names: `theme au`, `[2] turn`. The bundles include `ornaments.crux` and `minimalist.crux` (15.1: `lens`, `lens_wrap`, `phase`, `pendulum`, `grow`, `shed`, `build`, `thin`). See `docs/user-libraries.md`.
- **Directives**: a line `// #name value` is a comment to Crux. Directives are a convention of the hosts (Golden, Wad), not part of the language, and they are still changing. The current forms and examples are in the disrupterbox repo, `modules/golden/crux_directives.js` and its tests. Ask Andy about anything not covered there.

### User operators (14.0)

A definition can leave holes: `_` on the left and `$` on the right. A name with holes is a user operator. Write it after its left operand, and before its right operand if it has `$`.

```text
win = _ p ([0...$ - 1] * [0..._.count - $])
run = [0...5]
run win 3          → [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]
```

`run win 3` puts `run` in `_` and `3` in `$`. The left side can be any expression: `(B * A) win 2`. `_ win 3` on a line of its own works on every voice.

A name with `$` and no `_` is a helper. You cannot call it, but a user operator can use it. It reads the right operand of the call. So one right operand can carry two values:

```text
size = $ p [0]
reps = $ p [1]
winr = _ p (([0...size - 1] : reps) * [0..._.count - size])
run = [0...5]
run winr [3, 2]    → each window of 3, twice: [0, 1, 2, 0, 1, 2, 1, 2, 3, 1, 2, 3, ...]
```

- A name with `_` and no `$` takes no right operand: `nb = _ * [0, 1, 0]`, then `[0, 2] nb` is `[0, 2, 1, 3, 0, 2]`.
- The name of a user operator has two or more characters. Put a space before it: `[1] nb`, not `[1]nb`. Inside a mot, put the call in parentheses: `[(A win 2), 9]`.
- In an `@` entry a call works on the target: `R @ [@1 nb]` is `R @ [@1 * [0, 1, 0]]`.
- `=` makes every call replay the same random choices. `?=` chooses again at each call.
- `%` works too: `echo2 = _, _`, then `% echo2` plays every voice twice in the frame.

Changes in 14.0:

- The pin of a curly is `==`: `{0, 1}==` (frozen) and `{0, 1}==beef` (frozen-seeded). `{0, 1}$` and `{0, 1}$beef` are errors that name `==`.
- With `keep = _`, `@1 keep` is now a call. Write `@1 [keep]` to put the voice in the place of the pip, as 13.0 did.
- `tools/migrate-user-operators.js` rewrites old programs.

### Operators (fan vs cog)
- Concatenation: `,` — concatenate mots.
- Elision: `A <> B` plays the last pip of A and the first pip of B once. They must be the same pip, or the run stops with an error at the operator. `A <3> B` shares three pips. `A <Tail> B` shares the pips of the phrase `Tail`, and both sides must be `Tail` there (14.1). `A <?> B` and `A <3?> B` play `A, B` when the pips differ. The run evaluates each side once. It binds looser than `z` and tighter than `,`: `A <> B * |-1` is `A <> (B * |-1)`. See "Elision" in `GRAMMAR.md`.
- Repeat: `Expr : N` — repeat a mot N times, unpacks to a fan add followed by an identity mot of length N. N may be a name bound to a number (`X : n`)
- Fill: `Expr : | T` (postfix) repeats a mot until it lasts exactly T, and shortens the pip that crosses the end. `X : %` fills to the frame duration (12.0).
- Subdivide: `/` (postfix) — scale the mot to one unit of time: divide each pip's timeScale by the mot's total duration.
- Drop: `Expr \ N` (postfix) — drop N pips from the end; a negative N drops from the start.
- Zip: `A z B` — round-robin interleave; `A z B z C` is one three-way zip. `z` binds looser than the other binary operators: `A * 2 z B * 3` is `(A * 2) z (B * 3)`. Postfix `(A, B)z` was removed in 10.0.
- Spread add: `*` — outer/cartesian combine; steps add, timeScales multiply (RHS ts < 0 reverses LHS for that r).
- Spread mul (expand): `^` — outer/cartesian with step multiply.
- Tile add: `.` or `.*` — elementwise add with RHS cycled.
- Tile mul: `.^` — elementwise multiply with RHS cycled.
- Tile zip: `.,` — elementwise interleave with RHS cycling (RHS mod/rotates through LHS length).
- Rotate: `~` (fan), `.~` (cog) — rotate LHS by k positions for each k in RHS.
- Rhythm (16.1): a rhythm is a word of acts, `xoox`, `x__x/xx/`. `x` takes the next pitch, `o` plays the last pitch again, `r` rests, `_` holds one more place, `/` closes a beat of one unit. The long form is a list in angle brackets, `<x, o, r, x | 4>`. `P . R` joins pitches and a rhythm. `.j` (jam), the negative timeScale and the rest inside a mot were removed: each is an error that names the form to write. See GRAMMAR.md, *Rhythm mots*.
- `j`, `d` and `.d` (older names of jam) are errors too. Write `@i value` to replace a pip.
- Steps: `A * [0...k]` — A transposed by 0 to k, concatenated. k is a distance, not a target. Per pip: `A . [[0...k]]` makes each pip a run.
- Inversion: `^ [-1]` turns a mot upside down about 0. About k: `X ^ [-1] * [2k]`. (`m` and `.m`, mirror, were removed in 7.0.)
- Windows: `N p ([0...k - 1] * [0...N.count - k])` plays each window of k pips of the name N in turn. With the user operator `win` above, write `N win k`. With `// #import minimalist.crux`, write `N lens k`, or `N lens -k` for the windows from the other end, and `N lens_wrap k` for the windows that wrap. `(N, N) p ([0...k - 1] * N.indexes)` takes one window from each pip, wrapping.
- Tie: `t` (postfix unary) merges adjacent equal-step pips. (`.t`, the cog tie, was removed in 15.0.)
- Fold: `A, A rev * [k]` — the mot followed by its reverse, k steps up. `A rev` is A backward (16.0; a negative timeScale before).
- Passing steps: postfix `...` fills each leap between neighbouring pips with steps of 1, and `..` gives only those steps: `[0, 4, 1] ...` is `[0, 1, 2, 3, 4, 3, 2, 1]`, `[0, 4, 1] ..` is `[1, 2, 3, 3, 2]`. Each new pip copies the duration of the pip on its left. (Since 13.0; postfix `s` of 12.1 is now an error.)
- Removed in 12.0: steps `s` and `.s`, fold `f`, lens `l` and `.l`. Each is an error that gives the form to write. `tools/migrate-steps-fold-lens.js` rewrites old programs.
- Pick: `p` — `X p I` takes the pips of X at the indices in I, in I's order. Negative counts from the end, out of range is skipped, a rest in I is a rest. (Since 8.1.)
- At-index: `@`. Apply operators at given positions only: `X @ [@2 * -7, @-1 7, @1...3 ^ -1 * 4]`. Each entry is `@index`, `@first...last` (inclusive, negative from the end) or `@first..last` (the pips strictly between), then one or more operators with their arguments, or a value with no operator, which replaces the target: `@-1 7` (duration 1), `@2 [5, 4]`, `@4 []` removes the pip. (Replacement since 11.1.)
- Displace: `>` — shift a mot forward in time by prepending rest; negative values trim from front (anticipation).
- Scale durations: `X * [| k]` multiplies every duration by k. (`||` did this before 11.1; it still runs.)



Pips:

* Range: `[0...3] === [0, 1, 2, 3]`
* The notes between: `[0..3] === [1, 2]`
* Chained range: `[0...2...0] === [0, 1, 2, 1, 0]`, `[0...2..0] === [0, 1, 2, 1]`
* A range takes no `|`: `[0...3] * [0 | 2]` gives every pip duration 2.
* Arithmetic and names (inside a mot only): with `P = 3`, `[P - 1 | 2, P * 2] === [2 | 2, 6]` and `[P...P - 1] === [3, 2]`. Every name in the arithmetic must hold a single number: with `T = [0, 1, 2]`, `[T * 2]` is an error. For the fan add inside a mot, put a mot on the right: `[T * [2]]`.
* Random Choice: `[{0, 1, 2}] === one of [0] [1] [2]`
* Random Range: `[{-2...2}] === random integer from -2 to 2`
* Fractional steps: `[1/2, -3/4]` emits `[0.5, -0.75]`. A decimal needs a digit before the point: `0.5`, not `.5`.
* Tags (character pips): `r` (rest)

### Binary Mot Operators

| Operator | Example | Result |
|---|---|---|
| Concatenate `,` | `[0, 1], [2]` | `[0, 1, 2]` |
| Elide `<>` | `[0, 1, 2] <> [2, 1, 0]` | `[0, 1, 2, 1, 0]` |
| Elide n `<n>` | `[0, 1, 2] <2> [1, 2, 3]` | `[0, 1, 2, 3]` |
| Elide or concatenate `<?>` | `[0, 1] <?> [3, 2]` | `[0, 1, 3, 2]` |
| Elide a named phrase `<T>` | `T = [1, 2]` then `[0, 1, 2] <T> [1, 2, 3]` | `[0, 1, 2, 3]` |
| Repeat `Expr : N` | `[1] : 3` | `[1, 1, 1]` |
| Fill `Expr : \| T` | `[0, 2, 4] : \| 8` | `[0, 2, 4, 0, 2, 4, 0, 2]` |
| Fill as a cut | `[0 \| 2, 1 \| 2] : \| 3` | `[0 \| 2, 1]` |
| Fill the frame `: %` | `%.duration = 5` then `[0, 1] : %` | `[0, 1, 0, 1, 0]` |
| Properties | `A = [0 \| 2, 1]` then `[A.count, A.duration]` | `[2, 3]` |
| Frame op `%` | `[0, 1]`, `!`, `[5]`, `!`, `% * [0, 7]`, one per line | `[0, 1, 7, 8]` and `[5, r, 12, r]` |
| Subdivide `/` | `[[0,1,2]]/` | `[0\|/3, 1\|/3, 2\|/3]` |
| Subdivide `/` (unequal) | `[[0, 1\|2]]/` | `[0\|/3, 1\|0.666667]` |
| Drop `\` | `[0,1,2,3,4] \ 1` | `[0, 1, 2, 3]` |
| Drop `\` (from start) | `[0,1,2,3,4] \ -2` | `[2, 3, 4]` |
| Zip `z` | `[0,0,0] z [1,1,1]` | `[0,1,0,1,0,1]` |
| Reverse `rev` | `[1,2,3] rev` | `[3, 2, 1]` |
| Spread mul `^` | `[1, 2] ^ [2]` | `[2, 4]` |
| Tile add `.` | `[0,1,2] . [10,20]` | `[10, 21, 12]` |
| Tile add `.*` | `[0,1,2] .* [10,20]` | `[10, 21, 12]` |
| Tile mul `.^` | `[1,2] .^ [2]` | `[2, 4]` |
| Tile zip `.,` | `[0,1,2] ., [9,8,7]` | `[0,9,1,8,2,7]` |
| Rotate (fan) `~` | `[0,1,2,3] ~ [-1]` | `[3, 0, 1, 2]` |
| Rotate (cog) `.~` | `[0,1,2,3] .~ [1,2]` | `[1, 3, 3, 1]` |
| Steps `* [0...k]` | `[0, 3] * [0...2]` | `[0, 3, 1, 4, 2, 5]` |
| Steps per pip `. [[0...k]]` | `[0, 3] . [[0...2]]` | `[0,1,2, 3,4,5]` |
| Passing steps `...` (postfix) | `[0, 1, 4, 3] ...` | `[0, 1, 2, 3, 4, 3]` |
| Inversion `^ [-1]` | `[0, 2, 4] ^ [-1]` | `[0, -2, -4]` |
| Inversion about 2 | `[0, 2, 4] ^ [-1] * [4]` | `[4, 2, 0]` |
| Windows `p` | `A = [0,1,2,3]` then `A p ([0...1] * [0...A.count - 2])` | `[0,1, 1,2, 2,3]` |
| Windows that wrap | `A = [0,1,2]` then `(A, A) p ([0...1] * A.indexes)` | `[0,1, 1,2, 2,0]` |
| Join a rhythm `.` | `[0,1,2,3] . <x, x\|/2>` | `[0, 1\|/2, 2, 3\|/2]` |
| Rhythm of another mot `.acts` | `[0,2,4] . ([7\|2, 5\|/2]).acts` | `[0\|2, 2\|/2, 4\|2]` |
| One duration for all | `[0,1,2] . <x\|2>` | `[0\|2, 1\|2, 2\|2]` |
| Scale durations `*` | `[0\|2, 1] * [\|3]` | `[0\|6, 1\|3]` |
| Tie (postfix) `t` | `[0, 0\|/2, 0\|/2, 1] t` | `[0\|2, 1]` |
| Fold `A, A rev` | `A = [0,1,2]`, then `A, A rev` | `[0, 1, 2, 2, 1, 0]` |
| Pick `p` | `[5, 6, 7, 8] p [3, 0, -2]` | `[8, 5, 7]` |
| At-index `@` | `[0...5] @ [@2 * -7]` | `[0, 1, -5, 3, 4, 5]` |
| At-index range `@` | `[0,1,2,3] @ [@1...2 ~ 1]` | `[0, 2, 1, 3]` |
| At-index, the pips between | `[0,1,2,3] @ [@0..-1 * 7]` | `[0, 8, 9, 3]` |
| At-index replace `@` | `[0\|2, 1] @ [@0 7]` | `[7, 1]` |
| At-index replace with two pips | `[0,1,2] @ [@1 [5, 4]]` | `[0, 5, 4, 2]` |
| Displace `>` | `[0,1,2] > [1]` | `[r, 0, 1, 2]` |
| Displace (frac) `>` | `[0,1,2] > [1/2]` | `[r\|/2, 0, 1, 2]` |
| Displace (neg) `>` | `[0,1,2] > [-1]` | `[1, 2]` |
| Mot TimeScale `\|\|` | `[0,1,2] \|\| [2]` | `[0\|2, 1\|2, 2\|2]` |
| Mot TimeScale (half) `\|\|` | `[0,1,2] \|\| [1/2]` | `[0\|/2, 1\|/2, 2\|/2]` |



### All RNG-bearing syntax, with examples

- **Curly random range `{a...b}`**: inclusive integer; `{a..b}` leaves out the ends
```text
[{1...6}]            // d6
[{-2...2}]
```

- **Curly random choice `{a, b, c}`**
```text
[{0, 2, 5}]
```

- **Curly flavors** (see `docs/crux-agent-guide.md` section 1.7)
```text
[{1...6}==c0de]      // frozen-seeded: the same choice every time
[{0,2,5}?beef]:4     // seeded: chosen at each use, the same sequence every run
[{0,2,5}==]:4        // frozen: chosen once per run
```

- **Random endpoints in ranges**:
```text
[{0...2}...4]
[1...{2, 4}]
[{0...1}...{3, 5}]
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
[{1...4}==cafe | / {2,4}==babe]  // both seeded
```

- **Random timeScale for special/tagged pips (e.g., rest `r`)**
```text
r | * {2,4}
r | / {2,4}
```

- **Range with a random divide timeScale** (a range takes no `|`; one choice for the range)
```text
[1...5] * [0 | / {2,4}]
```

- **Range with fixed multiply timeScale (non-random, shown for context)**
```text
[1...4] * [0 | 2]
```

- **Bare curly as a value (random-step pip)**
```text
[{0,1,2}]          // picks a single step; timeScale 1
[{1...6}]          // same; random in 1 to 6
```

- Note: You can combine these forms inside larger expressions (concat, fan/cog ops, etc.). RNG is used wherever a `Curly` appears, and wherever a `RandNum` is accepted after a pipe.

- If you need determinism for a specific random choice or range, add `==hhhh` (one fixed choice) or `?hhhh` (a fixed sequence) to that curly expression.
- `A = expr` makes the same choices at every use of `A` in a run. `A ?= expr` chooses again at each use.
- A name used in its own definition means its earlier value: `A = [0, 1]` then `A = A * [1, 0]` gives `[1, 2, 0, 1]`.

- Use curly syntax (`{0, 1}`) for random choices. A single `|` is the timeScale pipe. `||` is the deprecated mot timeScale operator.
