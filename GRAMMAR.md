## Crux
https://github.com/animist-os/crux

This document describes the Crux grammar used to build and transform musical mots as sequences of "pips" (step, timeScale, optional tag). The pips within a mot represent a linear series of conriguous events. You can concatenate mots, repeat them, drop/rotate, combine them multiplicatively, and introduce ranges and choices.   You can apply low level schenker operations on pips and mots.  All operations can be applied in either a "fan" approach or a "cog" one.  

Fan (outer):  For each r in R, apply op to all of A, then concatenate.   The lengths multiply

Cog (elementwise): Pair positions; RHS cycles as needed to cover LHS.  Length will be the same as LHS (unless there are nested mots in RHS).

### Program

- **Program**: one or more sections separated by `!`. Each section is one parallel voice; the sections in a program play simultaneously as an arrangement. The program returns an array of the final statement value from each section, ordered by appearance.
- **Section**: A group of statements that share an environment. The `!` separator marks the boundary between sections (= voices).
- **Section separator**: `!` introduces the next voice. Bare `!` (and `!0`) means the voice enters at t=0 simultaneously with the prior voices. `!N` introduces the voice at absolute time N — measured from t=0 of the arrangement, not relative to the prior voice. Implemented by prepending a rest of duration N to the voice's resulting mot. Fractional offsets are allowed (`!1/2`). Negative offsets are not supported.
- **The `!` line**: `!` or `!N` stands alone on its line. Only a comment can share the line (`!8 // enters late`). A statement before or after it on the same line (`[0, 1] ! [2]`, `!8 [4, 5]`), or a second `!` (`[1]!!4`), is a parse error (since 12.0). A line is a logical line: `;` ends a line as a newline does, so `[0, 1]; !8; [4, 5]` is legal.
- **`!` before the first voice**: a `!` or `!N` above the first statement gives the first voice its offset. `!4` then `[0, 1]` gives `[r | 4, 0, 1]`. The empty section before the `!` plays nothing.
- **Statement**: either an assignment or an expression.
- **Frame declaration**: `%.duration = N` sets the frame duration, in Crux units (since 12.0). N is a number, a fraction or arithmetic on numbers (`%.duration = 16 * 4`), above 0. It takes no names, curlies or property reads. One per program, above the first expression; definitions can come before it. It adds nothing to its voice.
- **Frame duration**: the declared one, else one the host passes (`crux_interp(source, bindings, { frameDuration })`), else the end of the longest voice after the `_` ops, offset included. `%.duration` reads it. A read in a voice or a `_` op needs a declared or host duration: without one it is an error. `%.count` is an error. `X : %` is `X : | %.duration`. The run result has `frame: { duration, source, used }`, with `source` one of `declared`, `host`, `voice N` or `none`.
- **Placement**: a program that declares the frame places every voice in it, so every voice lasts the frame duration F. The offset is a leading rest, a voice that ends before F gets a rest at its end, and a voice that goes past F, or enters at or after F, is cut at F with a `voice-cut` warning. A program with no declaration and no frame op is not placed.
- **Frame op**: a statement with a `%` operand (since 12.0), such as `% * [3, 0]`. It runs on each placed voice after placement, in the order written, and adds nothing to its own voice. `%` is the leftmost operand. Only `*`, `^`, `s`, `f`, `>`, `k`, `,` and the postfix `:`, `: |`, `: %`, `/` and `t` can work on it, so that the voices keep the same length. The right side makes its random choices once for all voices. `%` cannot be an operand in an assignment or share a statement with `_`, and every `_` op must be written above the frame ops. `_` is the placeholder with none of these limits.
- **Locked Assignment**: `Name = Expr` — stores the expression AST for later substitution (macro-like behavior). When referenced, the original expression structure is preserved and evaluated in place. Every use of the name in a run makes the same random choices: the first use records them in order and later uses replay them. A choice is recorded by the innermost locked name being evaluated.
- **Redefining a name**: other names in a definition are looked up when it is used, so `B = A * [2]` follows a later `A = ...`. A name used in its own definition is different: it means the value the name had before. `A = [0, 1]` then `A = A * [1, 0]` gives `[1, 2, 0, 1]`. This also holds through other names: with `C = A * [2]`, `A = C, [9]` uses the earlier `A` in `C`. A name used in its own first definition is undeclared.
- **Unlocked Assignment**: `Name ?= Expr` — as `=`, but every use makes its random choices again, each curly by its flavor. This was the meaning of `=` before 3.0.0.
- **Evaluating Assignment**: `Name := Expr` — deprecated; write `Name = Expr`. Evaluates the expression immediately and stores the resulting Mot. The stored value is flattened and deterministic.
- **Reference**: use a previously assigned `Name` in an expression.

#### Assignment Examples

Macro assignment (`=`) preserves expression structure for substitution:
```text
R = [[0,0], [0,0,0,0], 0, 0]
a = [0 -> 9] . R
```
is equivalent to:
```text
a = [0 -> 9] . [[0,0], [0,0,0,0], 0, 0]
```
The nested structure of `R` is preserved when used in the dot operator.

Evaluating assignment (`:=`) flattens the result:
```text
R := [[0,0], [0,0,0,0], 0, 0]
a = [0 -> 9] . R
```
Here `R` is evaluated to `[0, 0, 0, 0, 0, 0, 0, 0]` (flattened), so the nested structure is lost.

Example (single section, backward compatible):
```text
A = [0, 1]
A, [2]
```
Returns `[[0, 1, 2]]` (array with one section result).

Example (multiple voices, simultaneous entry):
```text
[0, 2, 4]
!
[5, 7, 9]
!
[10, 12, 14]
```
Returns `[[0, 2, 4], [5, 7, 9], [10, 12, 14]]` — three voices all entering at t=0.

Example (staggered entries with `!N`):
```text
A = [0, 2, 4]
A
!4
A
!8
A
```
Returns three voices: `[[0, 2, 4], [r | 4, 0, 2, 4], [r | 8, 0, 2, 4]]`. The second voice enters at t=4 (4 units after t=0), the third at t=8 — both absolute, both implemented as a leading rest of the given duration.

Example (sections with shared environment):
```text
a = [0, 2, 4]
a * [0, 1]
!
a * [0, 2]
```
Returns `[[0, 2, 4, 1, 3, 5], [0, 2, 4, 2, 4, 6]]` (assignments persist across sections).

### Mots and values

- **Mot**: square-bracket list of values (comma-separated): `[Value, Value, ...]`
- **Nested Mot**: double-bracket list for hierarchical grouping: `[[Value, Value, ...]]`
  - Nested mots now preserve unit duration by default (no automatic subdivision)
  - Use the `/` postfix operator to subdivide: `[[0,1,2]]/` → `[0|/3, 1|/3, 2|/3]`. The result always lasts one unit in total (see *Postfix subdivide*).
  - Can be nested recursively: `[[[0,1],[2,3]]]`
- **Value** can be:
  - **Pip**: `number` optionally combined with a timeScale via a `|` pipe form, or a special tag.
    - `number` is the step (may be integer or float; fractions `n/d` are also accepted and normalize to a decimal step).
    - `TimeScale` is attached using the pipe forms documented under *Pipe forms* below — `value | ts`, `value | * factor`, `value | / divisor`.
      - Examples: `[0, 1 | 2] -> [0, 1 | 2]`, `[1 | /4] -> [1 | /4]`. (Note: `[1/4]` is also valid, but parses as a fractional **step** `0.25` with timeScale 1.)
    - A single letter inside a mot is a tagged pip with step 0.
  - **Range**: `a->b` expands inclusively to integer steps. Examples:
    - `[0->3] -> [0, 1, 2, 3]`
    - `[3->1] -> [3, 2, 1]`
  - **Chained range**: inside a mot, `a->b->c...` turns at each point. Each point is a target, not a distance. A note is not repeated where two segments meet. Examples:
    - `[0->2->0] -> [0, 1, 2, 1, 0]`
    - `[0->0->0] -> [0]`
    - `[0->5/2->0] -> [0, 1, 2, 2.5, 2, 1, 0]` (a fractional point is played; the fill uses whole steps)
    - `->` is a range only inside a mot. Between mots it is an error; the steps operator is `s`: `[0,1] s -2 -> [0, 1, -1, 0, -2, -1]`. Curly braces take two points only.
  - **Curly**: `{a, b, c, ...}` picks one option at evaluation time. Example: `[{0, 1, 2}] -> [0]` or `[1]` or `[2]`.
  - **Random Range**: `{a -> b}` picks a random integer between a and b (inclusive). Example: `[{-2 -> 2}] -> [-2]` to `[2]`.
  - **Flavors**: a suffix after the closing brace says how often a curly chooses. The seed name must touch the sigil.
    - `{0, 1}` open: chosen at each evaluation, from the run.
    - `{0, 1}?seed` seeded: chosen at each evaluation; the sequence is set by the seed and is the same in every run. Example: `[{1 -> 6}?c0de]:4`.
    - `{0, 1}$` frozen: chosen at the first evaluation in a run; later evaluations in that run give the same choice.
    - `{0, 1}$seed` frozen-seeded: chosen from the seed, the same every time. Example: `[{1 -> 6}$c0de]`.
  - **Arithmetic and names inside a mot**: inside `[ ... ]`, `+ - * /` on numbers and on names bound to a single number are arithmetic. No parentheses are needed; use them only to group. Range endpoints take the same arithmetic.
    - With `P = 3`: `[P - 1 | 2, P * 2] -> [2 | 2, 6]`, `[P -> P - 1] -> [3, 2]`, `[2 * (P + 1)] -> [8]`, `[P | 2] -> [3 | 2]`.
    - Numbers alone work the same way: `[3 - 1, 2 * 3] -> [2, 6]`.
    - Every name in the arithmetic must hold a single number. With `T = [0, 1, 2]`, `[T * 2]` and `[T - 1]` are errors. For the fan add inside a mot, put a mot on the right: `[T * [2]] -> [2, 3, 4]`. (Before 6.0, `[T * 2]` switched to the fan add when `T` was longer than one pip.)
    - `[X] * [Y]` inside a mot is the fan add, as outside: `[0, [1] * [2], 4] -> [0, 3, 4]`. (Before 6.0 it kept only `[Y]` when both sides were one pip.)
    - A lone name is a mot reference: `[a]` splices `a`.
    - Outside a mot nothing changes: `T * 2` is fan-add and `T s 2` is steps, even when the name holds one number (`P * 2 -> [5]`).

Notes:
- Floats are supported for steps and time scales. Fractions normalize to decimals in string output.
- **Pipe forms**: Use `|` to specify timeScale after a value:
  - `value | timescale` (implicit multiply)
  - `value | * factor` (explicit multiply)
  - `value | / divisor` (explicit divide)
  - `| timescale` (pipe-only, resets step to 0)
  - `| * factor` (pipe-only multiply)
  - `| / divisor` (pipe-only divide)
- **Tags**: Single letters create tagged pips:
  - `r`: rest (silence with duration)
  - Other single letters can be used as identifiers or in special contexts
- **Curly expressions**: Standalone `{...}` expressions are treated as single random-step pips.
- **Curly contents**: Can contain:
  - Numbers: `{1, 2, 3}`
  - Ranges: `{0 -> 5, 10 -> 15}`
  - Fractions: `{1/2, 1/4, 3/4}`
  - References: `{a, b, c}` (where a, b, c are previously assigned values)
 - **Pip repetition**:
   - Inside a mot literal, appending `: N` to a value repeats it N times: `[0: 3] -> [0, 0, 0]`. Works with timescales: `[-2|/2 : 4] -> [-2|/2, -2|/2, -2|/2, -2|/2]`.
   - A `:` with no count is a syntax error. Before 5.0.0 it marked a pad entry for cog operators.
 

### Operators

Operators are left-associative unless otherwise noted.

**Precedence** (from highest to lowest):

1) **Postfix operators** (bind tightest to their left operand)

**Postfix drop** `\`: drops N elements from the end (positive N) or start (negative N).
   - `Expr \ N` drops N elements from the end
   - `Expr \ -N` drops N elements from the start
   - N can be a number or RandNum (curly expression)
   - Examples:
```text
[0, 1, 2, 3, 4] \ 1         -> [0, 1, 2, 3]      // drop last 1
[0, 1, 2, 3, 4] \ 2         -> [0, 1, 2]         // drop last 2
[0, 1, 2, 3, 4] \ -1        -> [1, 2, 3, 4]      // drop first 1
[0, 1, 2, 3, 4] \ -2        -> [2, 3, 4]         // drop first 2
[0 -> 7] \ {1, 2}           -> [0..5] or [0..6] // random drop count
```

**Postfix subdivide** `/`: scales the mot to one unit of time. Each pip's timeScale is divided by the mot's total duration (the sum of its timeScales).
   - Works on any expression, not just nested mots
   - When every pip has timeScale 1, this is the same as dividing by the mot length.
   - Pips keep their relative durations. Rests count toward the total.
   - Before version 2.0 the divisor was the number of pips, so `[[0, 1 | 2]]/` gave `[0 | /2, 1]`.
   - Examples:
```text
[[0,1,2]]/               -> [0 | /3, 1 | /3, 2 | /3]
[4->7]/                  -> [4 | /4, 5 | /4, 6 | /4, 7 | /4]
[[0, 1 | 2]]/            -> [0 | /3, 1 | 0.666667]   // total 3, so 1/3 and 2/3
[0 | 2, r, 1]/           -> [0 | /2, r | /4, 1 | /4] // total 4
```

**Zip** `A z B`: round-robin interleave of its operands, pip by pip. When a mot runs out, it drops out and the others go on.
   - A chain `A z B z C` is one three-way zip.
   - A parenthesised zip is one operand: `(A z B) z C` zips the two-way result with `C`.
   - Each operand is evaluated whole, so `A z (B, C)` zips `A` with the concatenation of `B` and `C`.
   - It binds looser than every other binary operator and tighter than `,` (since 10.0.0). So `A * 2 z B * 3` is `(A * 2) z (B * 3)`, and `A z B, C` is `(A z B), C`. To apply an operator to the whole zip, use parentheses: `(A z B) * C`.
   - In an at-index entry, `z` applies to the result of the operators before it: `[0, 1, 2] @ [@1 * 3 z [7]]` gives `[0, 4, 7, 2]`.
   - `z` followed by a letter, digit or `_` is part of a name, so `zeta` and `z2` stay names.
   - Postfix zip `(A, B, C)z` was removed in 10.0.0. It parses only to give an error that names the binary form. `tools/migrate-postfix-zip.js` rewrites old programs.
```text
A = [0, 0, 0]
B = [1, 1, 1]
C = [2, 2, 2]
A z B z C             -> [0, 1, 2, 0, 1, 2, 0, 1, 2]
b1 = [0, 1, 2]
b1 z b1 * -2          -> [0, -2, 1, -1, 2, 0]
```

**Postfix tie** `t`: merges adjacent equal-step pips by adding timeScales.
```text
[0, 0, 1]t -> [0 | 2, 1]
```

**Repeat**: `Expr : N` repeats a mot `N` times. N is a non-negative number, a RandNum, or a name bound to a single number (`n = 4` then `X : n`). A fractional count is cut toward zero.
```text
[1] : 3 -> [1, 1, 1]
[1] : {2, 3, 4} -> [1, 1] or [1, 1, 1] or [1, 1, 1, 1]
```

**Fill**: `Expr : | T` repeats a mot until the result lasts exactly T, and cuts the last pass short (since 12.0). `X : 3` is a count and `X : | 3` is a time, as a bare number in a pip is a step and a number after a pipe is a time.
- T is a number, a fraction (`X : | 17/2`), arithmetic in parentheses, a property read (`X : | A.duration`), a curly, or a name bound to one number. The modifier forms of a pipe (`| * 2`, `| / 2`, a bare `|`) are not targets.
- T is evaluated once. X is evaluated once for each pass, by its own rules: a curly chooses again in each pass, and a locked name replays. A fill that makes n passes makes the same choices as `X : n`.
- A pip that crosses the end is shortened to end there. It keeps its step, tag, diad, key and the sign of its timeScale. When T is shorter than one pass, only the first part of X plays, so fill also cuts a mot at a time.
- T of 0 gives an empty mot. A negative T is an error. A pass that lasts 0 is an error when T is more than 0. Two times within 1e-9 are the same time. A fill makes at most 100000 pips.
- T is in the units of X. A later operator scales the result. Postfix binds tighter than binary operators: `A * B : | 8` fills B only. `X : | 3/2` is the fraction, and `X : | 3 /` is a fill and then a subdivide.
- Fill cannot follow an `@` target, and there is no fill inside a mot.
- `X : A.duration`, with no pipe, is a count. A `:` whose count is a direct `.duration` read gives a `count-from-duration` warning that names `: |`.
```text
[0, 2, 4] : | 8         -> [0, 2, 4, 0, 2, 4, 0, 2]
[0 -> 7] : | 3          -> [0, 1, 2]
[0 | 2, 1 | 2] : | 3    -> [0 | 2, 1]
```

2) **Binary operators** (combine mots, all left-associative)
   - `*` fan-add (cartesian/outer application):
     - For each value in the right mot, combine it with every value in the left mot; concatenate.
     - Steps add; timeScales multiply.
     - If the right value has a negative timeScale, the left mot is reversed for that right value.
     - Example: `[1, 2, 3] * [0 | -1] -> [3, 2, 1]`
   - `^` fan-mul (expand steps):
     - Same outer pairing as `*`, but steps multiply instead of add.
     - Example: `[0, 1] ^ [2] -> [0, 2]`, `[1, 2] ^ [2] -> [2, 4]`
     - Inversion: `X ^ [-1]` turns X upside down about step 0. To invert about step c, add 2c: `[0, 2, 4] ^ [-1] * [4] -> [4, 2, 0]` (about 2). Diads keep both steps: `[1 & 3] ^ [-1] -> [-1 & -3]`.
     - A negative timeScale on the right reverses the left mot, as with `*`.
  - `.` or `.*` cog-add (elementwise add with cycling):
    - Pair each left value with the corresponding value from the right, cycling the right as needed.
    - Nested RHS subdivision: If the right-side element at a position is a nested mot literal, it coerces a subdivision of the left pip at that position: emit one pip per element of the nested group where each emitted pip uses `step = left.step + rhsNested.step` and `timeScale = left.timeScale * rhsNested.timeScale`. Tags combine (`r` carries through).
      - **Note**: Nested mots now preserve unit duration by default. Use the `/` postfix operator for subdivision.
      - Example (unit duration preserved): `[0,4,2] . [0, [1,0], 0] -> [0, 5, 4, 2]`.
      - Example (explicit timescales): `[0,4,2] . [0, [1 | 2, 0 | 2], 0] -> [0, 5 | 2, 4 | 2, 2]`.
      - Example (with subdivision): `[0,4,2] . [0, [1,0]/, 0] -> [0, 5 | /2, 4 | /2, 2]` (the nested `[1,0]/` subdivides position 1: left pip `4` combined with nested steps `[1, 0]` at half time gives `5|/2, 4|/2`). The nested group is scaled to one unit in total, so `[1 | 3, 0]/` gives `5 | 0.75, 4 | /4`.
    - Example: `[0, 1, 2] .* [10, 20] -> [10, 21, 12]` (same as using `.`)
  - '.,' cog-concatenate (element-wise zip with RHS cycling)
      - interleaves two mots by pairing each LHS element with a corresponding RHS element
      - RHS cycles/mod rotates: for each LHS position i, uses RHS[i % RHS.length]
      - iterates through all LHS elements, cycling through RHS elements as needed
      - Example `[0,1,2] ., [9,8,7] -> [0,9,1,8,2,7]`
      - Example `[0 -> 3] ., [-7] -> [0,-7,1,-7,2,-7,3,-7]` (RHS cycles)
   - `.^` cog-mul (elementwise expand):
     - Same cycling as `.`, but steps multiply instead of add.
     - Example: `[1, 2] .^ [2] -> [2, 4]`
   - `.d` duration (cog) / `d` (since 11.1.0):
     - Sets the duration of each left pip to the timeScale of the right pip at that position. The right side cycles, as for every cog operator.
     - The steps of the right side are not read, so `X .d B` gives X the rhythm of any mot B.
     - A rest on the right sets the duration only. The sign of a right timeScale is ignored.
     - Each left pip keeps its step, tag (a rest stays a rest), diad and key.
     - An empty right side leaves X as it is.
     - `d` has no fan form. With one pip on the right it sets every duration, the same as `.d`. With more pips it runs as `.d` and gives a warning (`fan-duration`).
```text
[0, 1, 2, 3] .d [|, | /2]            -> [0, 1 | /2, 2, 3 | /2]          // apply a rhythm
[0, 2, 4] .d [7 | 2, 5 | /2]         -> [0 | 2, 2 | /2, 4 | 2]          // the rhythm of another mot
[0 & 4, r, 2] .d [| 2]               -> [0 & 4 | 2, r | 2, 2 | 2]
[0, 1] .d [r | 2, | -3]              -> [0 | 2, 1 | 3]                  // a rest and a sign are ignored
[0 -> 5] @ [@-1 d | 4]               -> [0, 1, 2, 3, 4, 5 | 4]          // one duration
```
   - `j` jam (fan) / `.j` (cog): deprecated in 11.1.0. They still run as before, with a `deprecated-operator` warning. Write `.d` to set durations and an `@` entry with no operator to replace a pip (see `@`). `tools/migrate-jam.js` rewrites old programs. What jam does:
     - Replace steps with RHS values. Fan: one copy of the left mot per RHS value. Cog: the RHS cycles over the left mot.
     - A timeScale of 1 on the right keeps the left duration (since 4.0.0). Any other timeScale sets it.
     - Pipe-only entries keep the left step: `| 3` sets the duration to 3, `|` sets it to 1. `7 |` sets the step and keeps the duration, as `7` does.
     - Jam drops diads.
   - `m` and `.m` (mirror) were removed in 7.0.0. They still parse, to give an error. Write `X ^ [-1] * [2k]` for `X m [k]`, and `X ^ [-1] . [2k]` for `X .m [k]`. `tools/migrate-mirror.js` rewrites old programs.
   - `l` lens (fan) / `.l` (cog):
     - Sliding window emission; fan uses window size over whole mot; cog uses per-position window size.
     - A negative size takes the windows from the end of the mot. Each window keeps its own order.
     - Example (see `examples/lens.crux`):
```text
[0 -> 5] l [3]     -> [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]
[0 -> 5] l [-3]    -> [3, 4, 5, 2, 3, 4, 1, 2, 3, 0, 1, 2]
```
   - `t` tie (postfix, unary) / `.t` (cog):
     - Postfix `t` merges adjacent equal-step pips by adding timeScales.
     - Cog `.t` uses RHS mask to allow merges forward.
   - `s` steps (fan). Before 6.0 this was `->`:
     - For each right value `k`, output the left mot transposed by all integers from 0 to `k` (sign supported), concatenated.
     - `k` is a distance, not a target: `[2] s [3] -> [2, 3, 4, 5]`.
     - Example: `[0, 3] s [4] -> [0, 3, 1, 4, 2, 5, 3, 6, 4, 7]`
     - `A s [k | t]` is `A * [0 | t, 1 | t, ..., k | t]` (since 8.0.0). So diads move with each copy
       (`[0 & 4] s [1] -> [0 & 4, 1 & 5]`), durations multiply by `|t|`, and a negative `t` reverses
       `A` in each copy (`[0, 1] s [2 | -1] -> [1, 0, 2, 1, 3, 2]`).
     - A fractional `k` is cut toward zero. A rest on the right is `k = 0`.
   - `.s` steps (cog). Before 6.0 this was `.->`:
     - For each position `i`, expand `left[i]` into a run up to `right[i%|right|]`.
     - Example: `[0, 3] .s [4] -> [0, 1, 2, 3, 4, 3, 4, 5, 6, 7]`
     - Each run is `[left[i]] s [k]`: diads are kept, durations multiply by `|t|`. A negative `t`
       does not reverse anything, since one pip reversed is the same pip.
   - `~` rotate (fan) / `.~` (cog):
     - Fan: For each value k in the right mot, rotate the left mot left by k (negative k rotates right), appending results in order.
     - Cog: Apply rotation per-position using RHS values cyclically.
     - Examples: `[0,1,2,3] ~ [-1] -> [3,0,1,2]`, `[0,1,2,3] ~ [1,2] -> [1,2,3,0, 2,3,0,1]`.
   - `f` fold (fan):
     - Concatenates the mot with its reverse, transposed by each RHS value. Steps add; timeScales multiply.
     - Creates palindrome/arch structures. Multiple RHS values produce multiple folds.
     - Examples:
```text
[0,1,2] f [0]          -> [0, 1, 2, 2, 1, 0]          // simple palindrome
[4,5,6] f [2]          -> [4, 5, 6, 8, 7, 6]          // fold with transposition
[0,1,2] f [0,1]        -> [0, 1, 2, 2, 1, 0, 3, 2, 1] // two folds (fan)
```
   - `p` pick (since 8.1.0): `X p I` takes, for each pip of I in order, the pip of X at that index.
     - The index is the step of the I pip, cut toward zero. A negative index counts from the end: -1 is the last pip.
     - An index outside X is skipped. No error.
     - An index can appear more than once, in any order. Ranges work as anywhere.
     - The timeScale of the I pip multiplies the duration of the picked pip. Its sign is ignored.
     - A rest in I gives a rest of its duration, so the picks keep time.
     - The picked pip keeps its step, tag, diad and key.
     - There is no cog form.
     - Examples:
```text
toon = [2 -> -3 -> -1]       // [2, 1, 0, -1, -2, -3, -2, -1]
toon p [4 -> 7]              -> [-2, -3, -2, -1]           // the same as toon \ -4
toon p [-4 -> -1]            -> [-2, -3, -2, -1]           // counted from the end
toon p [0, 2, 4, 6]          -> [2, 0, -2, -2]             // every other pip
toon p [7 -> 0]              -> toon reversed
toon p [0, 0, 7]             -> [2, 2, -1]
toon p [4 -> 7 | 2]          -> [-2 | 2, -3 | 2, -2 | 2, -1 | 2]
toon p [0, r, 2]             -> [2, r, 0]
toon p [0, 9, 1]             -> [2, 1]                     // index 9 is skipped
[0 -> 5] @ [@2..5 p [-1 -> -4]] -> [0, 1, 5, 4, 3, 2]     // reverse pips 2 to 5 in place
```
   - `>` displace (shift a mot forward or backward in time):
     - Positive RHS step: prepend a rest with timeScale equal to the step value.
     - Negative RHS step: trim from the front by that many time units (anticipation).
     - Zero: identity (no change).
     - Examples:
```text
[0, 1, 2] > [1]           -> [r, 0, 1, 2]           // delayed by 1 beat
[0, 1, 2] > [2]           -> [r | 2, 0, 1, 2]       // delayed by 2 beats
[0, 1, 2] > [1/2]         -> [r | /2, 0, 1, 2]      // delayed by half a beat
[0, 1, 2] > [-1]          -> [1, 2]                  // anticipation: first pip trimmed
[0 | 2, 1] > [-1]         -> [0, 1]                  // partial trim of first pip
```
   - `||` mot timeScale: deprecated in 11.1.0. It still runs, with a `deprecated-operator` warning. Write `X * [| k]` for `X || k`: `*` with one pip of step 0 multiplies every duration by its timeScale, and keeps diads. `tools/migrate-jam.js` rewrites old programs.
     - `||` multiplies every timeScale by the first pip on the right: its step, or its timeScale when the step is 0 (`|| [| 2]`). Further pips on the right are ignored. A factor of 0 or 1 leaves the mot as it is. Diads are kept.
```text
[0, 1, 2] * [| 2]         -> [0 | 2, 1 | 2, 2 | 2]        // double-time (was || 2)
[0, 1, 2] * [| 1/2]       -> [0 | /2, 1 | /2, 2 | /2]     // half-time (was || [1/2])
[0 | 2, 1] * [| 3]        -> [0 | 6, 1 | 3]               // compounds with the existing timeScale
```
   - `@` at-index (apply operators at specific positions, without cycling):
     - The RHS is a list of entries: `X @ [@2 * -7, @4..6 ^ -1 * 4]`. Since 4.0.0 each entry names an operator.
     - **Entry**: `@index` or `@first..last`, then one or more operators with their arguments, or a value with no operator (a replacement, below). The target (one pip, or the pips of the range) is a mot, and the operators apply to it as they do anywhere else, left to right: `@1 * 3 ^ -1` is `(pip * 3) ^ -1`. An argument with more than one value needs brackets, as outside `@`: `@1 * [3] * [| 2]`.
     - **Operators**: every binary operator, the dotted ones, `z`, `k` and `@` itself. Postfix operators (`t`, `:`, `/`, `\`) may not follow the target directly; they can apply to an argument (`@5 * [4, 3]/`).
     - **Ranges**: both ends are in the range. A range is one mot, and the operator applies to it once: `@1..3 ~ 1` rotates three pips.
     - **Negative indices**: `@-1` is the last pip, `@2..-1` is pip 2 to the end. Negative ends count from the back of the original mot.
     - **Original positions**: all indices refer to the original mot. An entry that changes the length (a fan with two values, `f`, `* []`) does not move the others.
     - **Edges**: a range is cut at the ends of the mot. An entry wholly outside the mot is skipped. An entry whose result is empty removes its target.
     - **Errors**: `first` after `last` (after negative ends are resolved), and two entries that share a pip.
     - **Replacement** (since 11.1.0): an entry with no operator replaces its target, the one pip or the whole range, with the value: any value a mot can hold. `@6 7` is a pip of duration 1 (the whole pip is replaced; write `@6 7 | 2` for another duration). `@2 [5, 4]` puts two pips in the place of one, `@1..3 [7 | 3]` puts one pip in the place of three, `@4 []` removes the pip. `@0 r`, `@0 2 & 4`, `@0 {0, 2}` and `@0 A` (a name) work too. Before 11.1 an entry with no operator was a parse error (in 3.x it added the value). `[@3 .5]` is refused as ambiguous: write `@3 0.5`, `@3 * 0.5` or `@3 . 5`.
     - **Durations**: `@i * | 2` multiplies the duration, `@i d | 2` sets it, and `@i 7 | 2` replaces the pip.
     - Examples:
```text
[0 -> 9] @ [@5 * -7]                   -> [0, 1, 2, 3, 4, -2, 6, 7, 8, 9]     // index 5: 5+(-7)=-2
[0 -> 9] @ [@-1 * -7]                  -> [0, 1, 2, 3, 4, 5, 6, 7, 8, 2]      // last pip: 9+(-7)=2
[0 -> 9] @ [@2 * -7, @4 * 7]           -> [0, 1, -5, 3, 11, 5, 6, 7, 8, 9]    // multiple targets
[0 -> 9] @ [@5 * [1,0,-1]/]            -> [0, 1, 2, 3, 4, 6|/3, 5|/3, 4|/3, 6, 7, 8, 9]  // split index 5 in three
[0 -> 9] @ [@2 * [1,0,-1], @5 * -7]    -> [0, 1, 3, 2, 1, 3, 4, -2, 6, 7, 8, 9]  // @5 is still the original pip 5
[0 | 2, 1, 2] @ [@0 4]                 -> [4, 1, 2]                           // replace the pip
[0 | 2, 1, 2] @ [@0 4 | 2]             -> [4 | 2, 1, 2]                       // replace, with a duration
[0 -> 5] @ [@2 [5, 4]]                 -> [0, 1, 5, 4, 3, 4, 5]               // two pips in the place of one
[0 -> 5] @ [@1..3 [7 | 3]]             -> [0, 7 | 3, 4, 5]                    // a range replaced by one pip
[0, 1, 2] @ [@1 * | 2]                 -> [0, 1 | 2, 2]                       // twice as long
[0 -> 5] @ [@1..3 ^ -1 * 4]            -> [0, 3, 2, 1, 4, 5]                  // pips 1 to 3 upside down about 2
[0 -> 5] @ [@1..3 * | -1]              -> [0, 3, 2, 1, 4, 5]                  // reverse pips 1 to 3
[0 -> 5] @ [@2..-1 * 7]                -> [0, 1, 9, 10, 11, 12]               // pip 2 to the end
[0 -> 5] @ [@1 * [3] * [| 2], @-1 r]  -> [0, 4 | 2, 2, 3, 4, r]              // a chain, and a replacement
[0 -> 5] @ [@0 []]                     -> [1, 2, 3, 4, 5]                     // an empty value removes the pip
```

   - `k` key context (since 2.4.0): `X k K` gives the notes of `X` a key. The steps do not change; a host
     (Golden, `tools/key-lane.js`) turns the key into accidentals. Full description: `docs/crux-key-lane.md`.
     - `K` is a mot of degrees, `k [0]` or `k [0 | 4, 3 | 4]` (the key lane's mot form: major where the home
       scale has a major third above the degree, harmonic minor elsewhere), a path of Roman numerals,
       `k [I | 4, V | 2, vi~]`, or `c`, the chromatic context: inside `k c` steps are half steps above the
       scale note on the figure's 0.
     - Degrees count from the figure's own 0 and lengths are in its own time. A rest in `K` leaves that
       stretch to the enclosing context. The last key holds to the end of `X`.
     - The innermost context wins. A global `// #keyLane` is the outermost one.
     - The context moves with its figure: under `X * [t]` its degree moves by `t` too. A degree takes the mode
       rule where it lands; a numeral keeps its written mode.
     - Inside `k [...]` the words `I` to `VII` and `i` to `vii` (with `b`, `#`, `+`, `-`, `~`) are keys, not
       names. `k K` with a bare name reads the mot `K`. `k` followed by a letter, digit or `_` is a name.
     - Examples:
```text
[0, 3, 6] k [V]                 -> F-sharp: G major on the figure's 0
M = [1 | 3/2, 0 | 1/2, 0 | 2, -1] k [0]
M * [1]                         -> on D: D harmonic minor, so the leading tone is C-sharp
[0, 1, 2, 3] k c                -> C, C-sharp, D, D-sharp
([0, 1] k [ii]), [2] k [V]      -> the first two notes stay in ii (innermost wins)
```

3) **Voice composition** (`!`, top-level):
   - `!` separates sections; each section becomes a voice in the arrangement.
   - Bare `!` introduces the next voice at t=0 (simultaneous with prior voices).
   - `!N` introduces the next voice at absolute time N (measured from t=0 of the arrangement, not relative to the prior voice). `!0` is equivalent to bare `!`. Fractional offsets are allowed (`!1/2`); negative offsets are not.
   - `!` or `!N` stands alone on its logical line. Only a comment can share it.
   - Implemented by prepending a leading rest of duration N to the voice's evaluated mot. The voice's musical content is otherwise untouched.
   - Voices are independent in duration — no padding or truncation.
   - Examples:
```text
[0, 2, 4]
!
[5, 7, 9]                             -> two voices, both entering at t=0

A = [0, 2, 4]
A
!4
A
!8
A                                     -> three-voice canon, entries at 0, 4, 8
```

4) **Diads** (`&`, inside mots):
   - Creates simultaneous pitches at a single time position (chords).
   - `[0 & 4, 2 & 5]` — each pip has multiple steps sharing one timeScale.
   - Operators distribute over diad steps: `[0 & 4] . [1]` = `[1 & 5]`.
   - Three or more notes: `[0 & 4 & 7]`.
   - A diad has one timeScale. Write it on the first step or after the last: `[0 | 2 & 4]` and `[0 & 4 | 2]` are the same, steps 0 and 4 with duration 2. The second form is how a diad prints. When both are written, the first step's timeScale is used: `[0 | 2 & 4 | 3]` has duration 2.
   - Examples:
```text
[0 & 4, 2 & 5, 4 & 7]                -> parallel thirds
[0 & 4 & 7, 2, 4]                    -> opening chord, then melody
[0 & 4] * [0, 1]                     -> [0 & 4, 1 & 5]
```

5) **Concatenation**:
   - Use `,` between expressions to concatenate mots.
   - Example: `[0, 1], [2, 3] -> [0, 1, 2, 3]`.
   - Note: Juxtaposition concatenation (space-separated expressions) is **not supported**; you must use explicit commas.

6) **Grouping**: parentheses `(` `)` control evaluation order.
```text
([0, 1] ^ [2]) * [0] -> [0, 2]
```

7) **Global placeholder** (`_`):
   - `_` is a placeholder meaning "each voice's output."
   - Any expression statement containing `_` is a **global op** — it does not contribute to its own voice's value, but is applied as a post-processing step to every voice after all voices have been evaluated. The `!N` voice offset is prepended *after* global ops, so a leading rest from `!N` is never transformed by `_`.
   - `_` participates in normal Crux expressions: it can appear on either side of binary ops and with postfix ops.
   - Multiple global op statements compose in declaration order (first applied first, result feeds into next).
   - A section containing only global ops produces no output.
   - `_` can appear in any section, alongside regular statements.
   - `_.count` is the number of pips in the voice the global op is working on, and `_.duration` is its time. They can be used wherever a number can, including inside a mot: `_ p [0 -> _.count - 1]`.
   - `A.count` and `A.duration` read the same of a name: one evaluation of `A`, by the rules of its binding. The time of a pip is the absolute value of its timeScale, so `[0 | 2, 1 | -3].duration` is 5. Both are always property reads, with or without spaces at the dot (since 12.0). To cog-add a mot named `count`, write `A .* count`. `.length` is the old name of `.count`. It still runs, with a `deprecated-property` warning. `tools/migrate-length.js` rewrites old programs. An assignment to `count`, `duration` or `length` gives the `reserved-name` warning.
   - An assignment whose expression uses `_`, or a name defined that way, is **deferred**. It is bound without being evaluated, adds nothing to its voice, and is worked out again for each voice whenever a global op uses it. `:=` with `_` is deferred like `=`. Using a deferred name outside a global op is an error.
   - A voice's output is the value of its last statement that is not a global op or a deferred assignment, and an ordinary assignment counts. Definitions written after a voice's expression therefore replace it. This gives a warning (`assignment-after-output`); put definitions above the voice's expression.
   - Note: `_` must be separated from postfix single-letter operators by a space (`_ t`, not `_t`) to avoid being parsed as an identifier.
   - Examples:
```text
// Apply a rhythm to all sections
[0, 1, 2, 3]
!
[7, 6, 5, 4]
!
_ .d [|, |/2, |/2]

// Repeat every section 3 times
[0, 1]
!
[2, 3]
!
_:3

// Transpose all sections by 10
[0, 1, 2]
!
[3, 4, 5]
!
_ . [10]                          -> sections become [10, 11, 12] and [13, 14, 15]

// Chain operations
(_ . [10]):2                      -> transpose then repeat

// Multiple global ops (compose in order)
_ . [10]
_ . [100]                         -> first add 10, then add 100

// Reference variables
R = [|, |/2, |/2]
[0, 1, 2]
!
[3, 4, 5]
!
_ .d R

// Per-voice values: a walking window, each window played 4 times
window  = [0 -> 2]
repeats = [0 -> 3] ^ 0
starts  = [0 -> (_.count - 3) / 2] ^ 2     // deferred: uses _
[0 -> 6]
!
[0 -> 10]
!
_ p (window * repeats * starts)
```

### Precedence summary

From highest to lowest binding:
1. Postfix operators: drop (`\`), subdivide (`/`), tie (`t`), repeat (`:`)
2. Binary operators: `.*`, `.^`, `.s`, `.d`, `.l`, `.t`, `.,`, `.~`, `s`, `d`, `l`, `f`, `p`, `*`, `^`, `.`, `~`, `k`, `@`, `>`, and the deprecated `.j`, `j`, `||` (all left-associative)
3. Binary zip: `z` (a chain `A z B z C` is one zip)
4. Concatenation: `,` (left-associative)
5. Assignment: `=`, `?=`, `:=`
6. Section/voice separator: `!`, `!N` (top-level only)

### Identifiers

- A name is either a single letter, or starts with a letter or `_` followed by one or more `(alnum | "_")` characters (`ident = (letter | "_") (alnum | "_")+ | letter`).
- A bare `_` is **not** an identifier — it's reserved as the global placeholder.
- Referencing an unknown name is an error: "undeclared identifier: Name".
- The letters `r` (rest) and `d f j k l m p s t z` (operators) can be assigned to, but a later use can be read as the rest or the operator. An assignment to one of them gives a warning (`warnings` on the result of `crux_interp`, or `golden.CruxWarnings(source)`). The program still runs.
- An operator letter must not touch what follows it: `B l 3`, not `B l3` (since 9.0 for `j l f t m`, since 11.1 for `d`). `tools/migrate-glued-ops.js` adds the space to old programs.

### Errors and constraints

- Repeat count must be a non-negative finite number.
- Range endpoints must be finite numbers.
- Many operators require mots; attempting to use a non-mot where a mot is required is an error.
- `!` or `!N` stands alone on its logical line. A statement or a second `!` on its line is a parse error with the line and column.
- An at-index entry needs an operator (`@3 * -3`, not `@3 -3`). Its errors give the line and column, as parse errors do.

### Directives

A line `// #name value` is a comment to the language. Crux does not read it.

Directives are a convention of the hosts. They are not part of Crux. The hosts
today are Golden and Wad, and the convention is still changing. The current
forms, with examples, are in the disrupterbox repo:
`modules/golden/crux_directives.js` and `modules/golden/crux_directives.test.js`.
Ask Andy about anything they do not cover.

Before 11.0.0, `golden.crux_interp` returned `directives`, `routing` (from
`#target`) and `samplers` (lines that end in a sampler number). It does not
now. It returns `section_ranges`: where each section is in the source, so a
host can tell which section a comment line is in. See
`docs/crux-agent-guide.md` (1.6 and 1.7).

The fold takes its themes and core as options (`themes`, `core`). Golden reads
them from `// #theme` and `// #core` lines. See `docs/crux-agent-guide.md`
(1.8).

### Mixed examples

```text
// Absolute list
[0, 1, 2, 3]                 -> [0, 1, 2, 3]

// Range example
([0->2]), [3 | 2]            -> [0, 1, 2, 3 | 2]

// Random choices (result varies)
[{0, 1, 2}]                  -> one of [0], [1], [2]
[{-2 -> 2}]                  -> random integer from -2 to 2
[{1 -> 6}$c0de]              -> frozen-seeded: the same choice every time
[{1 -> 6}?c0de]:4            -> seeded: four choices, the same four in every run
[{1 -> 6}$]:4                -> frozen: one choice, repeated, new in each run

// Concatenation (comma only)
[0, 1], [2, 3]               -> [0, 1, 2, 3]

// Multiplicative family
[1, 2, 3] * [0 | -1]         -> [3, 2, 1]
[1, 2] ^ [2]                 -> [2, 4]
[0, 1, 2] . [10, 20]         -> [10, 21, 12]
[0, 1, 2] .* [10, 20]        -> [10, 21, 12]
[1, 2] .^ [2]                -> [2, 4]

// Grouping
([0, 1] ^ [2]) * [0]         -> [0, 2]

// Assignment & reference
A = [0, 1]\nA, [2]           -> [0, 1, 2]

// Drop and rotation
[0, 1, 2, 3, 4] \ 1            -> [0, 1, 2, 3]    // drop last 1
[0, 1, 2, 3, 4] \ -1           -> [1, 2, 3, 4]    // drop first 1
// Rotation is via ~ operator
[0, 1, 2, 3] ~ [-1]          -> [3, 0, 1, 2]
[0, 1, 2, 3] ~ [1, 2]        -> [1, 2, 3, 0, 2, 3, 0, 1]

// Displacement
[0, 1, 2] > [1]              -> [r, 0, 1, 2]
[0, 1, 2] > [1/2]            -> [r | /2, 0, 1, 2]
[0, 1, 2] > [-1]             -> [1, 2]

// Durations
[0, 1, 2] * [| 2]            -> [0 | 2, 1 | 2, 2 | 2]
[0, 1, 2] * [| 1/2]          -> [0 | /2, 1 | /2, 2 | /2]
[0, 1, 2, 3] .d [|, | /2]    -> [0, 1 | /2, 2, 3 | /2]

// Diads (pip-level chords)
[0 & 4, 2 & 5]               -> [0 & 4, 2 & 5]
[0 & 4] . [1]                -> [1 & 5]
[0 & 4] * [0, 1]             -> [0 & 4, 1 & 5]

// Voice composition (parallel voices via !)
[0, 1]
!
[2, 3]                       -> two voices, both entering at t=0
A = [0, 2, 4]
A
!4
A                            -> two-voice canon, second voice enters at t=4
```

### Ohm-JS grammar (reference)

This is the actual grammar implemented in `src/grammar.js`.

```text
Crux {

  Prog
    = nls? Section ProgRest* trailingSpace      -- withContent
    | nls? trailingSpace                         -- empty

  ProgRest
    = SectionSep Section

  trailingSpace = (nl | hspace | comment)*

  Section
    = nls* ListOf<Stmt, nls+>

  // "!" stands alone on its line (12.0). The rule still reads a statement on
  // the same line, and the parse action gives the error, with a plain message.
  SectionSep
    = (nls | hspace | comment)* "!" SectionOffset? (nls | hspace | comment)*

  // Optional absolute-time offset on a section separator: !N introduces the
  // next section as a parallel voice entering at time N. Bare ! is !0.
  SectionOffset
    = hspaces? number hspaces? "/" hspaces? number  -- frac
    | hspaces? number                               -- num

  Stmt
    = FrameDeclStmt
    | EvalAssignStmt
    | UnlockedAssignStmt
    | MacroAssignStmt
    | ExprStmt

  // Evaluating assignment - evaluates expr and stores the result (flattened Mot)
  EvalAssignStmt
    = ident ":=" Expr

  // Locked assignment - stores the expression AST for later substitution;
  // every use in a run makes the same choices
  MacroAssignStmt
    = ident "=" Expr

  // Unlocked assignment - as =, but every use chooses again
  UnlockedAssignStmt
    = ident "?=" Expr

  ExprStmt
    = Expr

  // The frame declaration (12.0). Any N but arithmetic on numbers parses as
  // -- other, which gives an error.
  FrameDeclStmt
    = "%" "." "duration" "=" ArithExpr &(nl | end)  -- num
    | "%" "." "duration" "=" Expr                    -- other

  Expr
    = FollowedByExpr

  FollowedByExpr
    = FollowedByExpr "," ZipExpr   -- fby
    | ZipExpr

  // Binary zip (lower precedence than the other binary operators, since 10.0)
  ZipExpr
    = ZipExpr zipOp MulExpr        -- zip        // z, lexical: "zeta" is a name
    | MulExpr

  // Binary operators (lower precedence than postfix operators)
  MulExpr
    = MulExpr ".*" PostfixExpr     -- dotStar
    | MulExpr ".^" PostfixExpr     -- dotExpand
    | MulExpr dotStepsOp PostfixExpr -- dotSteps   // .s
    | MulExpr dotJamOp PostfixExpr    -- dotJam     // .j, deprecated in 11.1
    | MulExpr dotDurOp PostfixExpr    -- dotDur     // .d
    | MulExpr dotMirrorOp PostfixExpr -- dotMirror  // .m, removed in 7.0: parses only to give an error
    | MulExpr dotLensOp PostfixExpr   -- dotLens    // .l
    | MulExpr dotTieOp PostfixExpr    -- dotTie     // .t
    | MulExpr ".," PostfixExpr     -- dotZip
    | MulExpr stepsOp PostfixExpr  -- steps      // s
    | MulExpr jamOp PostfixExpr    -- jam        // j, deprecated in 11.1
    | MulExpr durOp PostfixExpr    -- dur        // d
    | MulExpr mirrorOp PostfixExpr -- mirror     // m, removed in 7.0: parses only to give an error
    | MulExpr lensOp PostfixExpr   -- lens       // l
    | MulExpr foldOp PostfixExpr   -- fold       // f
    | MulExpr pickOp PostfixExpr   -- pick       // p, lexical: "pip" is a name
    | MulExpr "*" PostfixExpr      -- mul
    | MulExpr "^" PostfixExpr      -- expand
    | MulExpr "." PostfixExpr      -- dot
    | MulExpr "~" PostfixExpr      -- rotate
    | MulExpr ".~" PostfixExpr     -- dotRotate
    | MulExpr kOp KeySpec          -- key
    | MulExpr "@" PostfixExpr      -- atIndex
    | MulExpr ">" PostfixExpr      -- displace
    | MulExpr "||" PostfixExpr     -- motTimeScale  // deprecated in 11.1
    | PostfixExpr

  // Postfix operators (tighter than binary; apply to immediate left operand)
  PostfixExpr
    = PostfixExpr "/"                            -- subdivide
    | PostfixExpr zipOp ~PriExpr                 -- zipColumns // removed in 10.0: parses only to give an error
    | PostfixExpr tieOp                          -- tiePostfix // t
    | PostfixExpr hspaces? ":" hspaces? "|" hspaces? (TimeScale | NumRef)  -- fill  // 12.0
    | PostfixExpr hspaces? ":" hspaces? RandNum  -- repeatPostRand
    | PostfixExpr hspaces? ":" hspaces? NumRef   -- repeatPostName
    | PostfixExpr hspaces? ":" hspaces? number   -- repeatPost
    | PostfixExpr hspaces? ":" hspaces? "%"      -- fillFrame  // 12.0: X : | %.duration
    | PostfixExpr hspaces? "\\" hspaces? RandNum -- dropRand
    | PostfixExpr hspaces? "\\" hspaces? number  -- drop
    | PriExpr

  PriExpr
    = globalPlaceholder            -- globalPlaceholder
    | "%" ~("." memberProp)        -- frame   // 12.0: the placed voice, in a frame op
    | AtTarget                     -- atTarget
    | Pip                          -- pipAsMot
    | ident                        -- ref
    | "[[" NestedBody "]]"         -- nestedMot
    | "[" AtIndexList "]"          -- atIndexMot
    | "[" MotBody "]"              -- mot
    | number                       -- numAsMot
    | "(" Expr ")"                 -- parens
    | Curly                        -- curlyAsExpr

  AtIndexList
    = NonemptyListOf<AtIndexEntry, atIndexSep>

  atIndexSep = hspaces? "," hspaces?

  // An entry: the target, then binary operators, parsed as an ordinary
  // MulExpr whose leftmost operand is the AtTarget; or the target and a value
  // with no operator, which replaces it (11.1).
  AtIndexEntry
    = &"@" ZipExpr &(atIndexSep | "]")                    -- chain
    | AtTarget hspaces? SingleValue &(atIndexSep | "]")    -- replace

  AtTarget
    = "@" index ".." index  -- range
    | "@" index             -- single

  NestedBody
    = ListOf<NestedElem, ",">      -- nestedAbsolute

  NestedElem
    = MotLiteral "/"               -- motSubdivide
    | NestedMotLiteral "/"         -- nestedSubdivide
    | SingleValue                  -- single
    | MotLiteral                   -- mot
    | NestedMotLiteral             -- nested

  MotLiteral = "[" MotBody "]"
  NestedMotLiteral = "[[" NestedBody "]]"
  // Abbreviated nested mot that closes with a single ']' so it can be followed by more values inside the same mot
  NestedMotAbbrev = "[[" MotBody "]"

  MotBody
    = ListOf<Entry, ",">           -- absolute

  Entry
    = Value hspaces? ":" hspaces? RandNum  -- repeatPip
    | Value                                -- plain

  Value
    = SingleValue

  SingleValue
    = SingleValue hspaces? "&" ~"&" hspaces? DiadValue  -- diad
    | MotLiteral hspaces? "*" hspaces? MotLiteral   -- inlineMulMots
    | MotLiteral "/"                                -- motSubdivide
    | NestedMotLiteral "/"                          -- nestedSubdivide
    | NestedMotLiteral
    | NestedMotAbbrev
    | MotLiteral
    | ~(Pip valueEnd) MotNum
    | Pip
    | Range
    | Curly
    | CurlyPip
    | ident hspaces? "*" hspaces? MotLiteral        -- inlineMulRefMot
    | "(" Expr ")"                                  -- exprInMot
    | ident                                         -- refInMot

  // Values that can appear on the right side of a diad &
  DiadValue
    = Pip
    | Range
    | Curly
    | CurlyPip
    | ident                                         -- refInDiad
    | "(" Expr ")"                                  -- exprInDiad

  Range
    = RandNum "->" RandNum         -- inclusive

  // Arithmetic with names, inside a mot only: [P - 1 | 2, P * 2], [P -> P - 1]
  MotNum
    = RefRange hspaces? "|" hspaces? TimeScale             -- rangeWithTimeMulPipeImplicit
    | RefRange hspaces? "|" hspaces? "/" hspaces? RandNum  -- rangeWithTimeDivPipe
    | RefRange &valueEnd                                   -- rangeNoTimeScale
    | &(MulExpr valueEnd) RefStep &valueEnd                -- stepOrExpr
    | RefStep hspaces? "|" hspaces? TimeScale              -- withTimeMulPipeImplicit
    | RefStep hspaces? "|" hspaces? "*" hspaces? RandNum   -- withTimeMulPipe
    | RefStep hspaces? "|" hspaces? "/" hspaces? RandNum   -- withTimeDivPipe
    | RefStep &valueEnd                                    -- step

  RefStep = ~(ident valueEnd) RefArithExpr
  RefRange = RefRangeEnd "->" RefRangeEnd
  RefRangeEnd = RefArithExpr | RandNum
  NumRef = ident

  RefArithExpr
    = RefArithExpr hspaces? "+" hspaces? RefArithMulExpr  -- add
    | RefArithExpr hspaces? "-" hspaces? RefArithMulExpr  -- sub
    | RefArithMulExpr

  RefArithMulExpr
    = RefArithMulExpr hspaces? "*" hspaces? RefArithPrimary  -- mul
    | RefArithMulExpr hspaces? "/" hspaces? RefArithPrimary  -- div
    | RefArithPrimary

  RefArithPrimary
    = "(" hspaces? RefArithExpr hspaces? ")"  -- parens
    | MemberAccess
    | NumRef
    | number

  valueEnd = "," | "]" | "&" | ":"

  Pip
    = Range hspaces? "|" hspaces? TimeScale               -- rangeWithTimeMulPipeImplicit
    | Range hspaces? "|" hspaces? "/" hspaces? RandNum    -- rangeWithTimeDivPipe
    | Range                                               -- rangeNoTimeScale
    | StepValue hspaces? "|" hspaces? TimeScale           -- withTimeMulPipeImplicit
    | StepValue hspaces? "|" hspaces? "*" hspaces? RandNum -- withTimeMulPipe
    | StepValue hspaces? "|" hspaces? "/" hspaces? RandNum -- withTimeDivPipe
    | StepValue hspaces? "|"                              -- withPipeNoTs
    | "|" hspaces? TimeScale                              -- pipeOnlyTs
    | "|" hspaces? "*" hspaces? RandNum                   -- pipeOnlyMul
    | "|" hspaces? "/" hspaces? RandNum                   -- pipeOnlyDiv
    | "|"                                                 -- pipeBare
    | StepValue                                           -- noTimeScale
    | Special hspaces? "|" hspaces? TimeScale             -- specialWithTimeMulPipeImplicit
    | Special hspaces? "|" hspaces? "*" hspaces? RandNum  -- specialWithTimeMulPipe
    | Special hspaces? "|" hspaces? "/" hspaces? RandNum  -- specialWithTimeDivPipe
    | Special                                             -- special
    | Curly hspaces? "|" hspaces? TimeScale               -- curlyWithTimeMulPipeImplicit
    | Curly hspaces? "|" hspaces? "*" hspaces? RandNum    -- curlyWithTimeMulPipe
    | Curly hspaces? "|" hspaces? "/" hspaces? RandNum    -- curlyWithTimeDivPipe
    | CurlyPip hspaces? "|" hspaces? TimeScale            -- curlyPipWithTimeMulPipeImplicit
    | CurlyPip hspaces? "|" hspaces? "*" hspaces? RandNum -- curlyPipWithTimeMulPipe
    | CurlyPip hspaces? "|" hspaces? "/" hspaces? RandNum -- curlyPipWithTimeDivPipe

  StepValue
    = number hspaces? "/" hspaces? number  -- frac
    | PlainNumber                          -- plain
    | ArithExpr                            -- arith

  RandNum
    = Curly
    | ParenArithExpr
    | MemberAccess
    | number

  // Parenthesized arithmetic for use in numeric contexts (requires parens to avoid ambiguity)
  ParenArithExpr
    = "(" hspaces? ArithExpr hspaces? ")"

  ArithExpr
    = ArithExpr hspaces? "+" hspaces? ArithMulExpr  -- add
    | ArithExpr hspaces? "-" hspaces? ArithMulExpr  -- sub
    | ArithMulExpr

  ArithMulExpr
    = ArithMulExpr hspaces? "*" hspaces? ArithPrimary  -- mul
    | ArithMulExpr hspaces? "/" hspaces? ArithPrimary  -- div
    | ArithPrimary

  ArithPrimary
    = "(" hspaces? ArithExpr hspaces? ")"  -- parens
    | MemberAccess
    | number

  // Curly-of-pips: choose one full pip-like value
  CurlyPip
    = "{" ListOf<Pip, ","> "}" seedSuffix?
  Curly
    = "{" CurlyBody "}" seedSuffix?
  CurlyBody
    = ListOf<CurlyEntry, ",">      -- list
  CurlyEntry
    = RefRange           -- range
    | number "/" number  -- frac
    | number             -- num
    | MemberAccess       -- member
    | ident              -- ref

  MemberAccess
    = ident "." memberProp  -- prop
    | "_" "." memberProp    -- placeholder   // _.count, in a global op
    | "%" "." memberProp    -- frame         // %.duration, the frame duration (12.0)

  // Only known properties, so x . y stays a tile-add of two mots.
  memberProp = ("count" | "duration" | "length") ~(letter | digit | "_")

  // Lexical: a seed name must touch its sigil
  seedSuffix
    = "$" seedChar+  -- frozenSeeded
    | "$"            -- frozen
    | "?" seedChar+  -- seeded
  seedChar = letter | digit | "_"

  TimeScale
    = RandNum "/" RandNum  -- frac
    | RandNum              -- plain

  Special
    = specialChar

  // Special characters only match when NOT followed by alphanumeric
  // This allows identifiers like 'rr', 'rest', 'rhythm' to work
  specialChar
    = "r" ~alnum

  globalPlaceholder = "_" ~(alnum | "_")

  // Key context: X k K (see the operator list above)
  KeySpec
    = keyChromatic                              -- chromatic
    | "[" NonemptyListOf<KeyPathEntry, ","> "]" -- path
    | PostfixExpr                               -- expr

  KeyPathEntry
    = keyNumeral hspaces? "|" hspaces? TimeScale            -- numeralTime
    | keyNumeral hspaces? "|" hspaces? "/" hspaces? RandNum -- numeralDiv
    | keyNumeral                                            -- numeral
    | specialChar hspaces? "|" hspaces? TimeScale           -- restTime
    | specialChar hspaces? "|" hspaces? "/" hspaces? RandNum -- restDiv
    | specialChar                                           -- rest

  // Operator letters are lexical: the letter must not touch a letter, digit
  // or _ after it, so "key", "pip" and "jam" are names and lens 3 is "l 3",
  // not "l3" (j, l, f, t and m since 9.0).
  kOp = "k" ~(alnum | "_")
  zipOp = "z" ~(alnum | "_")
  pickOp = "p" ~(alnum | "_")
  stepsOp = "s" ~(alnum | "_")
  dotStepsOp = ".s" ~(alnum | "_")
  jamOp = "j" ~(alnum | "_")
  durOp = "d" ~(alnum | "_")
  lensOp = "l" ~(alnum | "_")
  foldOp = "f" ~(alnum | "_")
  tieOp = "t" ~(alnum | "_")
  mirrorOp = "m" ~(alnum | "_")
  dotJamOp = ".j" ~(alnum | "_")
  dotDurOp = ".d" ~(alnum | "_")
  dotLensOp = ".l" ~(alnum | "_")
  dotTieOp = ".t" ~(alnum | "_")
  dotMirrorOp = ".m" ~(alnum | "_")
  keyChromatic = "c" ~(alnum | "_")
  keyNumeral = ("b" | "#")? keyRoman ("+" | "-" | "~")? ~(alnum | "_")
  keyRoman = "vii" | "iii" | "ii" | "iv" | "vi" | "v" | "i"
           | "VII" | "III" | "II" | "IV" | "VI" | "V" | "I"

  ident = (letter | "_") (alnum | "_")+  -- withChars
        | letter                          -- single

  number
    = sign? digit+ ("." digit+)?
    | sign? digit* "." digit+

  // Prevent a bare number from capturing the start of a range
  PlainNumber
    = number ~ (hspaces? "->")

  sign = "+" | "-"

  // Index for [@index op value] and [@first..last op value] (lexical rule - no space skipping)
  index = sign? digit+

  hspace = " " | "\t"
  hspaces = hspace+

  // Line comments
  comment = "//" (~nl any)*

  // Make newlines significant by not skipping them as whitespace
  // Override Ohm's built-in 'space' rule to skip spaces/tabs/comments but not newlines
  space := hspace | comment

  // Newline separator (for statements)
  nl = "\r\n" | "\n" | "\r"
  nls = nl+

}
```

### Implementation notes

- `*` and `^` iterate the right mot's values; a negative timeScale on the right reverses the left mot for that right value.
- `.` tiles the right mot against the left; nested mots in RHS can subdivide the corresponding LHS pip.
- Choices are resolved at evaluation time; ranges expand to integer pips before further processing.
- The string form shows decimal time scales (fractions are normalized).
- Only `r` is supported as a special character (rest). The `?` pip (a random step from -7 to 7) was removed in 3.0.0. Write `{-7 -> 7}` instead.
- All binary operators are left-associative.
- Whitespace (spaces and tabs) is allowed around operators for readability but is not required.


