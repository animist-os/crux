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
- **Frame**: the frame is one span of time that all voices share (since 12.0). `%.duration = N` declares its length, and `%` stands for each voice in it. See *The frame* below.
- **Locked Assignment**: `Name = Expr` — stores the expression AST for later substitution (macro-like behavior). When referenced, the original expression structure is preserved and evaluated in place. Every use of the name in a run makes the same random choices: the first use records them in order and later uses replay them. A choice is recorded by the innermost locked name being evaluated.
- **Redefining a name**: other names in a definition are looked up when it is used, so `B = A * [2]` follows a later `A = ...`. A name used in its own definition is different: it means the value the name had before. `A = [0, 1]` then `A = A * [1, 0]` gives `[1, 2, 0, 1]`. This also holds through other names: with `C = A * [2]`, `A = C, [9]` uses the earlier `A` in `C`. A name used in its own first definition is undeclared.
- **Unlocked Assignment**: `Name ?= Expr` — as `=`, but every use makes its random choices again, each curly by its flavor. This was the meaning of `=` before 3.0.0.
- **Evaluating Assignment**: `Name := Expr` — deprecated; write `Name = Expr`. Evaluates the expression immediately and stores the resulting Mot. The stored value is flattened and deterministic.
- **Reference**: use a previously assigned `Name` in an expression.
- **Library** (14.2): a file of definitions that a program loads with a `// #import name` line. See *Libraries*.
- **User operator** (14.0): a definition with holes, `_` on the left and `$` on the right, called between two operands or after one: `win = _ p ([0...$ - 1] * [0..._.count - $])`, then `run win 3`. See *User operators*.

#### Assignment Examples

Macro assignment (`=`) preserves expression structure for substitution:
```text
R = [[0,0], [0,0,0,0], 0, 0]
a = [0...9] . R
```
is equivalent to:
```text
a = [0...9] . [[0,0], [0,0,0,0], 0, 0]
```
The nested structure of `R` is preserved when used in the dot operator.

Evaluating assignment (`:=`) flattens the result:
```text
R := [[0,0], [0,0,0,0], 0, 0]
a = [0...9] . R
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

- **Mot**: square-bracket list of values, separated by commas: `[0, 1 | 2]`. A rest is not a value of a mot (16.0): it is an act of a rhythm, `[0, 1] . <x, x | 2, r>`, or stands alone, `r` (see *Rhythm mots*)
- **Nested Mot**: double-bracket list for hierarchical grouping: `[[0, 1], 2]`
  - Nested mots now preserve unit duration by default (no automatic subdivision)
  - Use the `/` postfix operator to subdivide: `[[0,1,2]]/` → `[0|/3, 1|/3, 2|/3]`. The result always lasts one unit in total (see *Postfix subdivide*).
  - Can be nested recursively: `[[[0,1],[2,3]]]`
- **Value** can be:
  - **Pip**: `number` optionally combined with a timeScale via a `|` pipe form, or a special tag.
    - `number` is the step (may be integer or float; fractions `n/d` are also accepted and normalize to a decimal step).
    - `TimeScale` is attached using the pipe forms documented under *Pipe forms* below — `value | ts`, `value | * factor`, `value | / divisor`.
      - Examples: `[0, 1 | 2] → [0, 1 | 2]`, `[1 | /4] → [1 | /4]`. (Note: `[1/4]` is also valid, but parses as a fractional **step** `0.25` with timeScale 1.)
    - A single letter inside a mot is a tagged pip with step 0.
  - **Range** (13.0): two forms that differ only in the ends. `a...b` is inclusive: a, the notes between, b. `a..b` is only the notes between a and b, with neither end. More dots, more notes. Examples:
    - `[0...3] → [0, 1, 2, 3]`
    - `[3...1] → [3, 2, 1]`
    - `[0..5] → [1, 2, 3, 4]`
    - `[0..1] → []`, and `[3, 0..1, 4] → [3, 4]`
    - `[2...2] → [2]`, and `[2..2] → []`
    - `[0, 3...5, 9] → [0, 3, 4, 5, 9]`: a range may stand next to other values.
  - **The notes between** a and b: start at a, step by 1 toward b, and give each value strictly before b. a is not given. A value within 1e-9 of b counts as b. The walk keeps the fraction of a, so a fractional end is allowed: `[1/2..3] → [1.5, 2.5]`, `[0..3/2] → [1]`. A `...` range counts by 1 from its left point and gives its right point only when the count lands on it: `[0...11/3] → [0, 1, 2, 3]` and `[1/2...3] → [0.5, 1.5, 2.5]`. (Postfix `...` never removes a pip: `[0, 3/2] ... → [0, 1, 1.5]`.) A step of 1 that does not change the value (a number past 2^53) is an error.
  - **Chained range**: inside a mot a range may chain through more points, and the two forms may mix: `a...b..c...d`. Each point is a target, not a distance. The notes between each pair of neighbouring points are always given. A point (an end or a joint) is given once if a `...` count starts at it or lands on it, and is not given if only `..` touches it. Two neighbouring points that are equal and both given are one pip. The walk starts again at each written joint. Examples:
    - `[0...2...0] → [0, 1, 2, 1, 0]`
    - `[0...2..0] → [0, 1, 2, 1]` (loops with no doubled 0)
    - `[0..2...0] → [1, 2, 1, 0]`
    - `[0..2..0] → [1, 1]`
    - `[0...0...0] → [0]`
    - `[0...1.5...0] → [0, 1, 1.5, 0.5]` (the last count does not land on 0), and `[1.5..0] → [0.5]`
  - **Range ends**: a number, arithmetic on numbers and on names bound to one number (`[P...P + 2]`), a property such as `N.count`, or a curly (`[{0, 4}...2]`). Each written end is evaluated once, so a curly joint is one draw: `[0...{1, 3}..0]` is `[0, 1]` or `[0, 1, 2, 3, 2, 1]`. A sign belongs to a number literal: `[3...-2]` works. For a name write `[3...0 - P]`. All pips of a range have timeScale 1.
  - **No `|` on a range**: `|` may not touch a range, on any end, in either form (`[0...3|2]`, `[0|2...3]`, `[0..3|/2]`). The error gives the forms to write: `[0...3] * [0|2]` for every pip, `[0 | 2, 0..3, 3 | 2]` for the two ends only, `[0...3] @ [@3 3|2]` for only the last pip. The one exception is the duration of a diad: `[0 & 2...4 | 2]`.
  - **Outside a mot** a range with number or curly ends is a mot: `0...3 → [0, 1, 2, 3]`, `0..3 → [1, 2]`, `0...(1 + 2)`, `0...N.count`. With a name on the left it is an error (`A...5`): write it in a mot, `[A...5]`. Dots with no range end after them are postfix dots (see *Postfix dots*).
  - **Fan over a range** to transpose a mot by each step. `[0, 1] * [0...-2]` gives `[0, 1, -1, 0, -2, -1]`.
  - **Curly**: `{a, b, c}` picks one option at evaluation time. Example: `[{0, 1, 2}] → [0]` or `[1]` or `[2]`.
  - **Random Range**: `{a...b}` picks one whole number from a to b, inclusive. `{a..b}` picks one of the whole numbers strictly between. Examples: `[{-2...2}] → [-2]` to `[2]`, `[{0..7}] → [1]` to `[6]`.
    - The ends must be whole numbers: `{0...5/2}` is an error. A choice from nothing is an error: `{0..1}`. With names as ends (`{P..Q}`) these errors come at evaluation and depend on the values.
    - Two points only: `{0...3...1}` is an error. A curly can stand wherever a RandNum can (`[0] : {2...4}`, `[0 | {1..4}]`).
  - **Flavors**: a suffix after the closing brace says how often a curly chooses. The seed name must touch the sigil.
    - `{0, 1}` open: chosen at each evaluation, from the run.
    - `{0, 1}?seed` seeded: chosen at each evaluation; the sequence is set by the seed and is the same in every run. Example: `[{1...6}?c0de]:4`.
    - `{0, 1}==` frozen: chosen at the first evaluation in a run; later evaluations in that run give the same choice.
    - `{0, 1}==seed` frozen-seeded: chosen from the seed, the same every time. Example: `[{1...6}==c0de]`.
    - The pin `==` is new in 14.0. Before, it was `$` (`{0, 1}$`, `{0, 1}$seed`). `$` after a curly, also after a space, is now an error that names `==`, because `$` is the right hole of a user operator. `tools/migrate-user-operators.js` rewrites old programs. A seeded draw depends on its place in the source, so a seeded curly after a rewritten pin can draw a different value.
  - **Arithmetic and names inside a mot**: inside `[ ... ]`, `+ - * /` on numbers and on names bound to a single number are arithmetic. No parentheses are needed; use them only to group. Range endpoints take the same arithmetic.
    - With `P = 3`: `[P - 1 | 2, P * 2] → [2 | 2, 6]`, `[P...P - 1] → [3, 2]`, `[2 * (P + 1)] → [8]`, `[P | 2] → [3 | 2]`.
    - Numbers alone work the same way: `[3 - 1, 2 * 3] → [2, 6]`.
    - Every name in the arithmetic must hold a single number. With `T = [0, 1, 2]`, `[T * 2]` and `[T - 1]` are errors. For the fan add inside a mot, put a mot on the right: `[T * [2]] → [2, 3, 4]`. (Before 6.0, `[T * 2]` switched to the fan add when `T` was longer than one pip.)
    - `[X] * [Y]` inside a mot is the fan add, as outside: `[0, [1] * [2], 4] → [0, 3, 4]`. (Before 6.0 it kept only `[Y]` when both sides were one pip.)
    - A lone name is a mot reference: `[a]` splices `a`.
    - Outside a mot nothing changes: `T * 2` is fan-add, even when the name holds one number (`P * 2 → [5]`).

Notes:
- Floats are supported for steps and time scales. Fractions normalize to decimals in string output.
- **Numbers**: a decimal has a digit on both sides of the point (13.0). `.5` and `-.5` are errors that name `0.5` and `-0.5`; `5.` is an error too. So `0...5` is always `0`, `...`, `5`.
- **Pipe forms**: Use `|` to specify timeScale after a value:
  - `value | timescale` (implicit multiply)
  - `value | * factor` (explicit multiply)
  - `value | / divisor` (explicit divide)
  - `| timescale` (pipe-only, resets step to 0)
  - `| * factor` (pipe-only multiply)
  - `| / divisor` (pipe-only divide)
- **Time of a pip**: the time of a pip is the absolute value of its timeScale. A negative timeScale on the right of `*` or `^` reverses the left mot. It is never negative time. `.duration`, fill, placement and the frame all measure time this way. Two times that differ by less than 1e-9 are the same time, so ten pips of 1/10 last exactly 1. Times shorter than this tolerance are not kept apart.
- **Tags**: Single letters create tagged pips:
  - `r`: rest (silence with duration)
  - Other single letters can be used as identifiers or in special contexts
- **Curly expressions**: A standalone curly (`{0, 2}` outside a mot) is a single random-step pip.
- **Curly contents**: Can contain:
  - Numbers: `{1, 2, 3}`
  - One range: `{0...5}` or `{0..5}`
  - Fractions: `{1/2, 1/4, 3/4}`
  - References: `{a, b, c}` (where a, b, c are previously assigned values)
 - **Pip repetition**:
   - Inside a mot literal, appending `: N` to a value repeats it N times: `[0: 3] → [0, 0, 0]`. Works with timescales: `[-2|/2 : 4] → [-2|/2, -2|/2, -2|/2, -2|/2]`.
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
[0, 1, 2, 3, 4] \ 1         → [0, 1, 2, 3]      // drop last 1
[0, 1, 2, 3, 4] \ 2         → [0, 1, 2]         // drop last 2
[0, 1, 2, 3, 4] \ -1        → [1, 2, 3, 4]      // drop first 1
[0, 1, 2, 3, 4] \ -2        → [2, 3, 4]         // drop first 2
[0...7] \ {1, 2}            → [0, 1, 2, 3, 4, 5] or [0, 1, 2, 3, 4, 5, 6] // random drop count
```

**Postfix subdivide** `/`: scales the mot to one unit of time. Each pip's timeScale is divided by the mot's total duration (the sum of its timeScales).
   - Works on any expression, not just nested mots
   - When every pip has timeScale 1, this is the same as dividing by the mot length.
   - Pips keep their relative durations. Rests count toward the total.
   - Before version 2.0 the divisor was the number of pips, so `[[0, 1 | 2]]/` gave `[0 | /2, 1]`.
   - Examples:
```text
[[0,1,2]]/               → [0 | /3, 1 | /3, 2 | /3]
[4...7]/                 → [4 | /4, 5 | /4, 6 | /4, 7 | /4]
[[0, 1 | 2]]/            → [0 | /3, 1 | 0.666667]   // total 3, so 1/3 and 2/3
([0, 1] . <x | 2, r, x>)/ → [0 | /2, r | /4, 1 | /4] // total 4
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
A z B z C             → [0, 1, 2, 0, 1, 2, 0, 1, 2]
b1 = [0, 1, 2]
b1 z b1 * -2          → [0, -2, 1, -1, 2, 0]
```

**Postfix tie** `t`: merges adjacent equal-step pips by adding timeScales.
```text
[0, 0, 1]t → [0 | 2, 1]
```

**Postfix dots** `...` and `..` (13.0): the range forms as postfix operators on a mot that exists. `X ...` puts the notes between (see *Range*) between each pair of neighbouring pips of X. `X ..` gives only those notes, and not the pips of X. There is no step-size argument.
```text
[0, 1, 4, 3] ...    → [0, 1, 2, 3, 4, 3]
[0, 4, 1] ...       → [0, 1, 2, 3, 4, 3, 2, 1]
[0, 4, 1] ..        → [1, 2, 3, 3, 2]
[2, 2] ...          → [2, 2]                 // never removes a pip
[0, 1] ..           → []                     // nothing between
[0 | 2, 4] ...      → [0 | 2, 1 | 2, 2 | 2, 3 | 2, 4]
[0, 1, 4, 3] @ [@1...2 ...]   → [0, 1, 2, 3, 4, 3]   // one leap only
[0, 1, 4, 3] @ [@1...2 ..]    → [0, 2, 3, 3]         // the two pips become the notes between
([1, 4] ^ 1/2) ... ^ 2        → [1, 3, 4]            // steps of 2
```
   - Time is not divided. Each new pip copies the timeScale and key context of the pip on its left, so the mot gets longer. This is the one difference from a range in a mot, whose pips have timeScale 1.
   - A rest or a nested pip on either side of a pair: that leap is not filled. The step of a diad is its first step; new pips have no diad.
   - Postfix dots stand after a name, a mot literal, a parenthesised expression, a bare range or an `@` target, and before further operators: `A ... ^ 2`, `@2...3 ... * 7`, `A ...t`, `A .. .^ B`. Inside a mot they need parentheses, as any operator does: `[(A ...), 3]`. Inside a mot, dots after a value are always a range, so `[P..., 3]` is an error (no end).
   - Range or postfix: dots with a range end after them (a number, a curly, a parenthesised arithmetic expression, a property) are a range. Dots with anything else after them (an operator, `,`, `)`, `]`, the end of the line) are postfix. So `A ... 5` is an error: postfix dots take no value. The dots are one token, longest first: `A ....* B` is `(A ...) .* B`.
   - A step size is a compound form: `(X ^ 1/k) ... ^ k`. For a mot of whole-number steps it gives the notes of the 12.2 `X s k`. The steps are not always exact in floating point (`([0, 7] ^ 1/3) ... ^ 3` has a step 6.999999999999999), but a step is rounded to the nearest scale step, so the note is the same. For a mot with fractional steps it can differ. Put the compound form in parentheses before a following postfix operator: `((X ^ 1/k) ... ^ k) : 2`.
   - Postfix dots cannot work on the frame (`% ...`): they would give voices of different lengths.
   - **Postfix `s`** (12.1, 12.2) was replaced by postfix dots in 13.0. `X s` and `X s k` are errors that name `X ...` and the compound form. `s` stays an operator letter, so `A d s` is an error and does not take `s` as the argument of `d`. To replace a pip with a mot named `s`, write `@0 [s]`.

**Postfix delay** `d` and **anticipation** `a` (12.2.0): move the boundaries between neighbouring pips and keep the total time. `X d n` and `X a n`. n defaults to 1. It is a number, a fraction (`1/2`), a parenthesised arithmetic expression, a curly, or a name bound to one number that is not an operator letter. With f = 1 - 2^-n:
   - `d`: each boundary moves later by f of the duration of the pip after it. That pip keeps 2^-n of its time; the pip before gets the rest (a delay, as of a suspension).
   - `a`: each boundary moves earlier by f of the duration of the pip before it. That pip keeps 2^-n of its time; the pip after gets the rest (an anticipation).
```text
[0, 1, 2, 3] @ [@0...1 d]    → [0 | 3/2, 1 | /2, 2, 3]
[0, 1, 2, 3] @ [@0...1 d 2]  → [0 | 7/4, 1 | /4, 2, 3]
[0, 1, 2, 3] @ [@0...1 a]    → [0 | /2, 1 | 3/2, 2, 3]
[0, 1, 2, 3] @ [@0...1 a 2]  → [0 | /4, 1 | 7/4, 2, 3]
[0, 1, 2, 3] d               → [0 | 3/2, 1, 2, 3 | /2]    // every inner boundary later
[0, 1, 2, 3] a               → [0 | /2, 1, 2, 3 | 3/2]    // every inner boundary earlier
```
   - Every boundary is worked out from the durations before the operator. n = 0 changes nothing; a negative n is an error.
   - Rests are pips like any other (`([0] . <r, x>) d → [r | 3/2, 0 | /2]`). Steps, diads and keys are kept. A boundary with a nested pip on either side is not moved.
   - In an `@` entry the operator sees only its target, so the target must be a range: `@0...1 d`, not `@1 d`. `d` or `a` right on a single pip is an error that names the range to write.
   - A bracket or a pipe after `d` is the 11.1 jam name (`X d [..]`), which gives an error. `% d` and `% a` are errors: they would move the boundary after a pad rest.

**Repeat**: `Expr : N` repeats a mot `N` times. N is a non-negative number, a RandNum, or a name bound to a single number (`n = 4` then `X : n`). A fractional count is cut toward zero.
```text
[1] : 3 → [1, 1, 1]
[1] : {2, 3, 4} → [1, 1] or [1, 1, 1] or [1, 1, 1, 1]
```

**Fill**: `Expr : | T` repeats a mot until the result lasts exactly T, and cuts the last pass short (since 12.0). `X : 3` is a count and `X : | 3` is a time. In a pip, too, a bare number is a step and a number after a pipe is a time.
- T is a timeScale, as after the pipe of a pip, or a name:
  - a number or a fraction: `X : | 8`, `X : | 17/2`
  - a property read: `X : | A.duration`, `X : | %.duration`
  - arithmetic in parentheses: `X : | (%.duration - 16)`
  - a curly: `X : | {8, 16}`
  - a name bound to one number: `X : | n`. A pip takes no name after its pipe, so here fill differs from a pip.
- The modifier forms of a pipe (`| * 2`, `| / 2`, a bare `|`) are not targets. They are parse errors.
- T is evaluated once. X is evaluated once for each pass, by its own rules. A curly chooses again in each pass, and a locked name replays. A fill that makes n passes makes the same choices as `X : n`.
- A pip that crosses the end is shortened to end there. It keeps its step, tag, diad, key and the sign of its timeScale.
- When T is shorter than one pass, only the first part of X plays. So fill is also the way to cut a mot at a time.
- T of 0 gives an empty mot, as `X : 0` does. A negative T is an error. A pass that lasts 0 is an error when T is more than 0.
- A fill makes at most 100000 pips. A fill that needs more stops with an error.
- T is in the units of X. A later operator scales the result, T included: `([0] : | 8) * [| 2]` lasts 16.
- Postfix binds tighter than binary operators. `A * B : | 8` fills B only. Write `(A * B) : | 8`.
- `X : | 3/2` is the fraction. `X : | 3 /` is a fill to 3 and then a subdivide.
- Since 12.1 fill can follow an `@` target directly, as any postfix can (`@0 : | 2`). There is no fill inside a mot (`[0 : | 4]` is a parse error).
- `X : %` is the short form of `X : | %.duration`, a fill to the frame duration. It is the one place where `%` stands on the right, and there it is a read of the frame duration. See *The frame*.
- `X : A.duration` with no pipe is a count: X repeated A.duration times. That is seldom wanted. A `:` whose count is a direct `.duration` read gives a `count-from-duration` warning. The warning names `: |`, or `: %` for `X : %.duration`.
```text
[0, 2, 4] : | 8         → [0, 2, 4, 0, 2, 4, 0, 2]
[0...7] : | 3           → [0, 1, 2]
[0 | 2, 1 | 2] : | 3    → [0 | 2, 1]
[0, 1] : | 3/2          → [0, 1 | /2]
n = 3
[0, 1] : | n            → [0, 1, 0]
```

2) **Binary operators** (combine mots, all left-associative)
   - `*` fan-add (cartesian/outer application):
     - For each value in the right mot, combine it with every value in the left mot; concatenate.
     - Steps add; timeScales multiply.
     - To play the left mot backward write `X rev`. A negative timeScale on the right did this before 16.0; it is an error that names `rev` now.
     - Example: `[1, 2, 3] rev → [3, 2, 1]`
   - `^` fan-mul (expand steps):
     - Same outer pairing as `*`, but steps multiply instead of add.
     - Example: `[0, 1] ^ [2] → [0, 2]`, `[1, 2] ^ [2] → [2, 4]`
     - Inversion: `X ^ [-1]` turns X upside down about step 0. To invert about step c, add 2c: `[0, 2, 4] ^ [-1] * [4] → [4, 2, 0]` (about 2). Diads keep both steps: `[1 & 3] ^ [-1] → [-1 & -3]`.
     - A negative timeScale on the right reverses the left mot, as with `*`.
  - `.` or `.*` cog-add (elementwise add with cycling):
    - Pair each left value with the corresponding value from the right, cycling the right as needed.
    - Nested RHS subdivision: If the right-side element at a position is a nested mot literal, it coerces a subdivision of the left pip at that position: emit one pip per element of the nested group where each emitted pip uses `step = left.step + rhsNested.step` and `timeScale = left.timeScale * rhsNested.timeScale`. Tags combine (`r` carries through).
      - **Note**: Nested mots now preserve unit duration by default. Use the `/` postfix operator for subdivision.
      - Example (unit duration preserved): `[0,4,2] . [0, [1,0], 0] → [0, 5, 4, 2]`.
      - Example (explicit timescales): `[0,4,2] . [0, [1 | 2, 0 | 2], 0] → [0, 5 | 2, 4 | 2, 2]`.
      - Example (with subdivision): `[0,4,2] . [0, [1,0]/, 0] → [0, 5 | /2, 4 | /2, 2]` (the nested `[1,0]/` subdivides position 1: left pip `4` combined with nested steps `[1, 0]` at half time gives `5|/2, 4|/2`). The nested group is scaled to one unit in total, so `[1 | 3, 0]/` gives `5 | 0.75, 4 | /4`.
    - Example: `[0, 1, 2] .* [10, 20] → [10, 21, 12]` (same as using `.`)
  - '.,' cog-concatenate (element-wise zip with RHS cycling)
      - interleaves two mots by pairing each LHS element with a corresponding RHS element
      - RHS cycles/mod rotates: for each LHS position i, uses RHS[i % RHS.length]
      - iterates through all LHS elements, cycling through RHS elements as needed
      - Example `[0,1,2] ., [9,8,7] → [0,9,1,8,2,7]`
      - Example `[0...3] ., [-7] → [0,-7,1,-7,2,-7,3,-7]` (RHS cycles)
   - `.^` cog-mul (elementwise expand):
     - Same cycling as `.`, but steps multiply instead of add.
     - Example: `[1, 2] .^ [2] → [2, 4]`
   - `.j` jam was removed in 16.0. It set the timeScale of each left pip from the right side. Join a rhythm instead: `[0, 1, 2, 3] . <x, x | /2>`, `T @ [@-1 <x | 4>]` for one act, `T.pips . (T.acts . <x | 2>)` to scale a joined mot. `X .j R` is an error that says so. See *Rhythm mots*.
   - Jam before 12.0: `.j` set steps from the right side too (a right timeScale of 1 kept the left duration, a `|` entry kept the left step), dropped diads and took the key from the right; `j` was its fan form. 11.1 called the 12.0 jam `.d` and `d`. `tools/migrate-jam.js` rewrites old programs and keeps a rewrite only when the pips stay the same.
   - `m` and `.m` (mirror) were removed in 7.0.0. They still parse, to give an error. Write `X ^ [-1] * [2k]` for `X m [k]`, and `X ^ [-1] . [2k]` for `X .m [k]`. `tools/migrate-mirror.js` rewrites old programs.
   - Steps (`X s [k]`, `.s`), fold (`f`) and lens (`l`, `.l`) were removed in 12.0.0. (In 12.1.0 `s` came back as a postfix that fills leaps; since 13.0 that is postfix `...`: see *Postfix dots*.) Each was a short form of the core operators; see *Steps, fold and windows* below. They still parse, to give an error that gives the form to write. `tools/migrate-steps-fold-lens.js` rewrites old programs.
   - `t` tie (postfix, unary): merges adjacent equal-step pips by adding timeScales.
   - `.t` (cog tie) was removed in 15.0.0. It still parses, to give an error.
   - `~` rotate (fan) / `.~` (cog):
     - Fan: For each value k in the right mot, rotate the left mot left by k (negative k rotates right), appending results in order.
     - Cog: Apply rotation per-position using RHS values cyclically.
     - Examples: `[0,1,2,3] ~ [-1] → [3,0,1,2]`, `[0,1,2,3] ~ [1,2] → [1,2,3,0, 2,3,0,1]`.
   - `p` pick (since 8.1.0): `X p I` takes, for each pip of I in order, the pip of X at that index.
     - The index is the step of the I pip, cut toward zero. A negative index counts from the end: -1 is the last pip.
     - An index outside X is skipped. No error.
     - An index can appear more than once, in any order. Ranges work as anywhere.
     - The timeScale of the I pip multiplies the duration of the picked pip. Its sign is ignored.
     - A rest in I gives a rest of its duration, so the picks keep time.
     - The picked pip keeps its step, tag, diad and key.
     - There is no cog form.
   - **Steps, fold and windows** (the operators `s`, `.s`, `f`, `l` and `.l` before 12.0.0):
     - Steps: `X * [0...k]` plays X transposed by 0, 1, and so on up to k. k is a distance: `[2] * [0...3] → [2, 3, 4, 5]`. Several runs: `X * [0...a, 0...b]`.
     - Steps per pip: `X . [[0...k]]` makes each pip a run: `[0, 3] . [[0...4]] → [0, 1, 2, 3, 4, 3, 4, 5, 6, 7]`.
     - Fold: `X, X rev * [k]` plays X, then X backwards k steps up: `A, A rev` gives `[0, 1, 2, 2, 1, 0]` for `A = [0, 1, 2]`. Before 16.0 the fold was `X * [0, k | -1]`, and the cost model priced it as the old `f [k]`; the negative timescale is gone, and the fold costs what its tokens cost. `rhythm.crux` has `X fold k`.
     - Windows: with a name N, `N p ([0...k - 1] * [0...N.count - k])` plays each window of k pips in turn; `[N.count - k...0]` as the starts gives the windows in reverse order. `(N, N) p ([0...k - 1] * N.indexes)` gives one window from each pip, wrapping past the end. See `examples/lens.crux`. The library `minimalist.crux` (15.1) has both as user operators, `N lens k` and `N lens_wrap k` (see *Libraries*):
```text
run = [0...5]
run p ([0...2] * [0...run.count - 3])    → [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]
run p ([0...2] * [run.count - 3...0])    → [3, 4, 5, 2, 3, 4, 1, 2, 3, 0, 1, 2]
```
     - Differences from the old operators: `f` and `l` dropped the diad of each pip they copied, and the core forms keep it. `X f [k | -1]` left negative timeScales on its copy. A lens with a window wider than its mot returned the mot unchanged; the `p` form gives an empty mot.
     - Examples:
```text
toon = [2...-3...-1]         // [2, 1, 0, -1, -2, -3, -2, -1]
toon p [4...7]               → [-2, -3, -2, -1]           // the same as toon \ -4
toon p [-4...-1]             → [-2, -3, -2, -1]           // counted from the end
toon p [0, 2, 4, 6]          → [2, 0, -2, -2]             // every other pip
toon p [7...0]               → toon reversed
toon p toon.indexes          → toon
toon p [0, 0, 7]             → [2, 2, -1]
toon p ([4...7] * [0 | 2])   → [-2 | 2, -3 | 2, -2 | 2, -1 | 2]
toon p ([0, 2] . <x, r, x>)  → [2, r, 0]
toon p [0, 9, 1]             → [2, 1]                     // index 9 is skipped
[0...5] @ [@2...5 p [-1...-4]] → [0, 1, 5, 4, 3, 2]      // reverse pips 2 to 5 in place
```
   - `>` displace (shift a mot forward or backward in time):
     - Positive RHS step: prepend a rest with timeScale equal to the step value.
     - Negative RHS step: trim from the front by that many time units (anticipation).
     - Zero: identity (no change).
     - Examples:
```text
[0, 1, 2] > [1]           → [r, 0, 1, 2]           // delayed by 1 beat
[0, 1, 2] > [2]           → [r | 2, 0, 1, 2]       // delayed by 2 beats
[0, 1, 2] > [1/2]         → [r | /2, 0, 1, 2]      // delayed by half a beat
[0, 1, 2] > [-1]          → [1, 2]                  // anticipation: first pip trimmed
[0 | 2, 1] > [-1]         → [0, 1]                  // partial trim of first pip
```
   - `||` mot timeScale: deprecated in 11.1.0. It still runs, with no warning (15.2). Write `X * [| k]` for `X || k`: `*` with one pip of step 0 multiplies every duration by its timeScale, and keeps diads. `tools/migrate-jam.js` rewrites old programs.
     - `||` multiplies every timeScale by the first pip on the right: its step, or its timeScale when the step is 0 (`|| [| 2]`). Further pips on the right are ignored. A factor of 0 or 1 leaves the mot as it is. Diads are kept.
```text
[0, 1, 2] * [| 2]         → [0 | 2, 1 | 2, 2 | 2]        // double-time (was || 2)
[0, 1, 2] * [| 1/2]       → [0 | /2, 1 | /2, 2 | /2]     // half-time (was || [1/2])
[0 | 2, 1] * [| 3]        → [0 | 6, 1 | 3]               // compounds with the existing timeScale
```
   - `@` at-index (apply operators at specific positions, without cycling):
     - The RHS is a list of entries: `X @ [@2 * -7, @4...6 ^ -1 * 4]`. Since 4.0.0 each entry names an operator.
     - **Entry**: `@index`, `@first...last` or `@first..last`, then one or more operators with their arguments, or a value with no operator (a replacement, below). The target (one pip, or the pips of the range) is a mot, and the operators apply to it as they do anywhere else, left to right: `@1 * 3 ^ -1` is `(pip * 3) ^ -1`. An argument with more than one value needs brackets, as outside `@`: `@1 * [3] * [| 2]`.
     - **Operators**: every binary operator, the dotted ones, `z`, `k` and `@` itself. Since 12.1, a postfix operator (`...`, `..`, `d`, `a`, `t`, `:`, `: |`, `/`, `\`) may follow the target directly and applies to it: `@1...2 ...`, `@1 t * 2`. One after a value applies to the value: `@5 [4, 3]/` replaces with the subdivided mot, `@5 * [4, 3]/` adds it.
     - **Ranges** (13.0): `@a...b` is inclusive: both ends are in the range. `@a..b` selects the pips strictly between index a and index b. A range is one mot, and the operator applies to it once: `@1...3 ~ 1` rotates three pips. An `@` range cannot descend. A target takes at most one index range, and the indices are written whole numbers. `@2 ... 3` is the index range `@2...3`.
     - **Order of work**: resolve negative indices against the length of the mot; a reversed range is an error; for `..` drop the two ends; keep the indices that exist. `@0..-1` is every pip but the first and the last: `[0, 1, 4, 3] @ [@0..-1 * 7] → [0, 8, 11, 3]`. `@-5..2` on three pips selects pips 0 and 1.
     - **Negative indices**: `@-1` is the last pip, `@2...-1` is pip 2 to the end. Negative ends count from the back of the original mot.
     - **Original positions**: all indices refer to the original mot. An entry that changes the length (a fan with two values, `* []`) does not move the others.
     - **Edges**: a range is cut at the ends of the mot. An entry wholly outside the mot is skipped (`[8, 9] @ [@4...6 * 7] → [8, 9]`). An entry whose result is empty removes its target. No selection is an error for being empty. A `..` entry that selects no pip (`@1..2`, `@1..1`, or `@0..-1` on two pips) is skipped with an `empty-between-selection` warning that names the `...` form. So an `@1..2` from before 13.0 changes nothing and says why; an old `@1..3` selects only pip 2, with no warning.
     - **Errors**: `first` after `last` (after negative ends are resolved), two entries that share a pip, and an entry that is only a target, with no operator and no value (`@2...3`, `@2 ... 3`). A value cannot follow postfix dots: `@2...3 ... 7` is an error.
     - **Replacement** (since 11.1.0): an entry with no operator replaces its target, the one pip or the whole range, with the value: any value a mot can hold. `@6 7` is a pip of duration 1 (the whole pip is replaced; write `@6 7 | 2` for another duration). `@2 [5, 4]` puts two pips in the place of one, `@1...3 [7 | 3]` puts one pip in the place of three, `@4 []` removes the pip. `@0 r`, `@0 2 & 4`, `@0 {0, 2}` and `@0 A` (a name) work too. Before 11.1 an entry with no operator was a parse error (in 3.x it added the value). `[@3 .5]` is refused as ambiguous: write `@3 0.5`, `@3 * 0.5` or `@3 . 5`.
     - **Durations**: `@i * | 2` multiplies the duration, `@i <x | 2>` sets it, and `@i 7 | 2` replaces the pip.
     - **Calls** (14.0): an entry takes a user operator as it takes an operator. The target is `_`. With `nb = _ * [0, 1, 0]`, `@1 nb` is `@1 * [0, 1, 0]`. A call can start a chain (`@1 nb * [0, 7]`, `@1 nb * 2`, `@1 nb win 2`), and a binary call takes its right operand (`@0...2 win 2`). With an open name, `@1 nb * 2` is the call and then `* 2`. Other shapes with an open name are errors: `@1 nb | 2` names `@1 [nb]`, and `@1 win` with a binary `win` names `@1 win 2`. A closed name still replaces the target: `@1 A`, `@1 beat * [2]`. A name glued to the target (`@1hi`) keeps the replace reading. See *User operators*.
     - **Break in 14.0**: an open name in an entry is a call. With `keep = _`, `@1 keep` replaced the target with the voice in 13.0. That reading is now written `@1 [keep]`, which gives the same notes in 13.0.
     - **`@N %`** (14.0): in a frame op, `%` as the value of an entry puts the placed voice in the place of the target: `[1, 2] @ [@0 %]`. `[1] @ %` is the error of a right side that is not a list of entries.
     - Examples:
```text
[0...9] @ [@5 * -7]                    → [0, 1, 2, 3, 4, -2, 6, 7, 8, 9]     // index 5: 5+(-7)=-2
[0...9] @ [@-1 * -7]                   → [0, 1, 2, 3, 4, 5, 6, 7, 8, 2]      // last pip: 9+(-7)=2
[0...9] @ [@2 * -7, @4 * 7]            → [0, 1, -5, 3, 11, 5, 6, 7, 8, 9]    // multiple targets
[0...9] @ [@5 * [1,0,-1]/]             → [0, 1, 2, 3, 4, 6|/3, 5|/3, 4|/3, 6, 7, 8, 9]  // split index 5 in three
[0...9] @ [@2 * [1,0,-1], @5 * -7]     → [0, 1, 3, 2, 1, 3, 4, -2, 6, 7, 8, 9]  // @5 is still the original pip 5
[0 | 2, 1, 2] @ [@0 4]                 → [4, 1, 2]                           // replace the pip
[0 | 2, 1, 2] @ [@0 4 | 2]             → [4 | 2, 1, 2]                       // replace, with a duration
[0...5] @ [@2 [5, 4]]                  → [0, 1, 5, 4, 3, 4, 5]               // two pips in the place of one
[0...5] @ [@1...3 [7 | 3]]             → [0, 7 | 3, 4, 5]                    // a range replaced by one pip
[0, 1, 2] @ [@1 * | 2]                 → [0, 1 | 2, 2]                       // twice as long
[0...5] @ [@1...3 ^ -1 * 4]            → [0, 3, 2, 1, 4, 5]                  // pips 1 to 3 upside down about 2
[0...5] @ [@1...3 rev]                 → [0, 3, 2, 1, 4, 5]                  // reverse pips 1 to 3
[0...5] @ [@2...-1 * 7]                → [0, 1, 9, 10, 11, 12]               // pip 2 to the end
[0...5] @ [@0..-1 * 7]                 → [0, 8, 9, 10, 11, 5]                // all but the first and the last
[0, 1, 4, 3] @ [@1...2 ...]            → [0, 1, 2, 3, 4, 3]                  // fill one leap
[0, 1, 4, 0] @ [@2...3 ... * 7]        → [0, 1, 11, 10, 9, 8, 7]             // fill, then add 7
[0...5] @ [@1 * [3] * [| 2], @-1 r]   → [0, 4 | 2, 2, 3, 4, r]              // a chain, and a replacement
[0...5] @ [@0 []]                      → [1, 2, 3, 4, 5]                     // an empty value removes the pip
[0, 1, 4, 3] @ [@1 nb]                 → [0, 1, 2, 1, 4, 3]                  // a call, with nb = _ * [0, 1, 0]
[0, 1, 4, 3] @ [@1 nb * [0, 7]]        → [0, 1, 2, 1, 8, 9, 8, 4, 3]         // a call, then * [0, 7]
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
     - Inside the brackets of `k [I, V]` the words `I` to `VII` and `i` to `vii` (with `b`, `#`, `+`, `-`, `~`) are keys, not
       names. `k K` with a bare name reads the mot `K`. `k` followed by a letter, digit or `_` is a name.
     - Examples:
```text
[0, 3, 6] k [V]                 → F-sharp: G major on the figure's 0
M = [1 | 3/2, 0 | 1/2, 0 | 2, -1] k [0]
M * [1]                         → on D: D harmonic minor, so the leading tone is C-sharp
[0, 1, 2, 3] k c                → C, C-sharp, D, D-sharp
([0, 1] k [ii]), [2] k [V]      → the first two notes stay in ii (innermost wins)
```

3) **Voice composition** (`!`, top-level):
   - `!` separates sections; each section becomes a voice in the arrangement.
   - Bare `!` introduces the next voice at t=0 (simultaneous with prior voices).
   - `!N` introduces the next voice at absolute time N (measured from t=0 of the arrangement, not relative to the prior voice). `!0` is equivalent to bare `!`. Fractional offsets are allowed (`!1/2`); negative offsets are not.
   - `!` or `!N` stands alone on its logical line. Only a comment can share it.
   - Implemented by prepending a leading rest of duration N to the voice's evaluated mot. The voice's musical content is otherwise untouched.
   - Voices are independent in duration. Nothing pads or cuts them, unless the frame is in use (see *The frame*).
   - Examples:
```text
[0, 2, 4]
!
[5, 7, 9]                             → two voices, both entering at t=0

A = [0, 2, 4]
A
!4
A
!8
A                                     → three-voice canon, entries at 0, 4, 8
```

4) **Diads** (`&`, inside mots):
   - Creates simultaneous pitches at a single time position (chords).
   - `[0 & 4, 2 & 5]` — each pip has multiple steps sharing one timeScale.
   - Operators distribute over diad steps: `[0 & 4] . [1]` = `[1 & 5]`.
   - Three or more notes: `[0 & 4 & 7]`.
   - A diad has one timeScale. Write it on the first step or after the last: `[0 | 2 & 4]` and `[0 & 4 | 2]` are the same, steps 0 and 4 with duration 2. The second form is how a diad prints. When both are written, the first step's timeScale is used: `[0 | 2 & 4 | 3]` has duration 2.
   - Examples:
```text
[0 & 4, 2 & 5, 4 & 7]                → parallel thirds
[0 & 4 & 7, 2, 4]                    → opening chord, then melody
[0 & 4] * [0, 1]                     → [0 & 4, 1 & 5]
```

5) **Concatenation**:
   - Use `,` between expressions to concatenate mots.
   - Example: `[0, 1], [2, 3] → [0, 1, 2, 3]`.
   - Note: Juxtaposition concatenation (space-separated expressions) is **not supported**; you must use explicit commas.

6) **Elision** `A <> B` (phrase elision): A note can end one phrase and start another. Play it once.
   - `A <> B` plays A, then B without its first pip. The last pip of A and the first pip of B must be the same pip. If they differ, the run stops with an error at the operator.
   - `A <n> B` shares exactly n pips: the last n of A and the first n of B, in order. `<1>` is `<>`.
   - `A <Tail> B` (14.1) shares the whole value of the phrase `Tail`. The last pips of A and the first pips of B must each be the pips of `Tail`, in order, and must agree with each other. So a phrase with the wrong pitches fails even when the two sides agree. `Tail` is a closed name: a nonempty mot, or one number, which is a mot of one pip. Digits are a count: `<4>` shares four pips, whatever `4` names.
   - The name is evidence, not a third use. It runs once, after both sides, as a reference written there would: a `?=` name draws again, an `=` name does not. Give the phrase one `=` binding for a stable witness.
   - `<Tail?>` and an expression in the brackets (`<Tail * 2>`, `<(T)>`, `< T>`) are errors for now. Name the phrase first.
   - `A <?> B` and `A <n?> B` are the optional forms. If the pips differ, they play `A, B`.
   - A width selects one test. `<3?>` never tries two pips or one: `[0, 1, 2] <2?> [2, 3]` gives `[0, 1, 2, 2, 3]`.
   - The run evaluates each side once, as for `,`. Nothing is drawn again. A miss of `<?>` plays the two values the run already has.
   - The result has `A.count + B.count - n` pips. Its time is the time of A plus the time of the pips of B that are not shared.
   - The same pip: the same step, the same diad steps in order, the same tag, a time of the same sign within the time tolerance, and the same key. Two rests of the same time are the same pip. Their steps and keys are not heard. Two equal times are the same, also when they are not finite (`[0 | /0]`). A rest and a note always differ. The shared pip is the pip of A.
   - Keys compare by sound: two keys are the same when they give the same pitches under every home scale. The host gives the home scale, so Crux compares what does not depend on it. A numeral compares its degree after transposition (mod 7), its `b` or `#`, its mode and `~`: `[0] k [V]` and `([-4] k [I]) * [4]` are the same key. A degree (`k [3]`) compares its degree after transposition (mod 7). `k c` compares its anchor. A degree and a numeral always differ: `k [0]` sounds as `k [I]` only under a major home scale. A pip with a key and a pip with none differ.
   - A side with fewer than n pips is a miss. A complete overlap can take all of either side: `[0, 1] <2> [0, 1, 2]` gives `[0, 1, 2]`.
   - The width is a whole number above 0, with no space, sign, point or leading zero: `<3>`, not `< 3>`, `<-1>`, `<1.5>` or `<03>`. Spaces around the operator are free.
   - A miss of `<Tail>` names the phrase: `<Tail> needs the four pips of Tail at the end of Subject and the start of ThreeFourths. Subject[10] is 5 and Tail[0] is 6.` A user operator (a name with a free `_`, `$` or `%`) and an empty mot are errors.
   - It cannot work on the frame (`% <> X`, `X <> %`): voices could lose different amounts of time. Join each voice with `_` before it is placed: `_ <?> [1, 0]`.
   - A group or an `x` marker at a compared pair is an error in both modes. Away from the join it is not read.
   - A strict miss names the width, the first pair that differs, with indices from 0, and the two values. For a time it gives both times. For a short side it gives both counts:
```text
Line 3, col 3: <> needs one shared pip. A[4] ends on 4 and B[0] starts on 5.
Use <?> to keep both phrases when the boundary differs.
```
   - Precedence: below `z`, above `,`. A chain folds from the left, and the next join compares against the result so far.
```text
A <> B rev           reads as  A <> (B rev)
A z B <> C z D       reads as  (A z B) <> (C z D)
I, A <> B, C         reads as  I, (A <> B), C
A <> B <?> C         reads as  (A <> B) <?> C
A mirror <> B        reads as  (A mirror) <> B      a call stops at the join
[(A <> B), 0]        a join inside a mot stands in parentheses
join = _ <> $        a user operator: [0, 1] join [1, 2] is [0, 1, 2]
```
   - Examples:
```text
A = [0...5]
A <> A rev                   → [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0]
A, A rev                     → [0, 1, 2, 3, 4, 5, 5, 4, 3, 2, 1, 0]
[0, 0, 1] <> [1, 2, 2]       → [0, 0, 1, 2, 2]
[0, 1, 2, 3] <3> [1, 2, 3, 4] → [0, 1, 2, 3, 4]
[0, 1] <?> [3, 2]            → [0, 1, 3, 2]
[0] <> [0] <> [0]            → [0]
```
   - With a random choice, give both phrases the same locked choice: `Peak = {4,5}`, `A = [0...Peak]`, `B = [Peak...0]`, then `A <> B` always joins. With `A = [0...{5,4}]` and `B = [5...0]`, `A <?> B` joins when A ends on 5 and plays `A, B` when it ends on 4. Both give the same notes. `A <> B` stops at the join on a 4.

7) **Grouping**: parentheses `(` `)` control evaluation order.
```text
([0, 1] ^ [2]) * [0] → [0, 2]
```

8) **Voice placeholder** (`_`):
   - Before 12.0 this was the "global placeholder", and a `_` statement was a "global op". It was never global: it works on each voice alone. The new name says so.
   - `_` is a placeholder for each voice's content.
   - Any expression statement with a free `_` is a **`_` op**: a `_` written in it, or a name whose definition has a free `_` (14.0, see *User operators*). A `_` that a call fills is not free. A `_` op adds nothing to its own voice. It runs on every voice after all voices are evaluated. The offset of `!N` is added after the `_` ops, so `_` never sees the leading rest.
   - `_` takes part in normal Crux expressions. It can stand on either side of a binary operator, and before a postfix operator.
   - `_` ops run in the order written, each on the result of the one before.
   - A section that holds only `_` ops is not a voice.
   - `_` can stand in any section, beside regular statements.
   - `_.count` is the number of pips in the voice the `_` op works on, and `_.duration` is its time. They can be used wherever a number can, also inside a mot: `_ p [0..._.count - 1]`. `_.indexes` is the mot of the indices of the voice: `_ p _.indexes`. See *Properties*.
   - An assignment whose expression uses `_`, or a name defined that way, is **deferred**. Since 14.0 such a name is called **open** (see *User operators*). It is bound with no evaluation and adds nothing to its voice. It is worked out again for each voice when a `_` op uses it, or for each call. `:=` with `_` is deferred as `=` is. A statement that uses a name with a free `_` is a `_` op, so `w = _ * [0, 7]` then `w` alone transposes every voice. In 13.0 such a name alone was an error, and a statement that used it inside an `@` entry was a voice: with `nb = _`, the line `[9] @ [@9 * nb]` was a voice, and it is now a `_` op.
   - A voice's output is the value of its last statement that is not a `_` op, a frame op, a frame declaration or a deferred assignment. An ordinary assignment counts. So a definition written after a voice's expression replaces it. There is no warning for this (15.2). Put definitions above the voice's expression.
   - Write a space between `_` and a postfix letter (`_ t`, not `_t`). Else `_t` is a name.
   - `_` and `%` have different jobs. `_` works on a voice's content only: no offset, no padding, no shared time. See *The frame* for `%`.
   - Examples:
```text
// Apply a rhythm to all sections
[0, 1, 2, 3]
!
[7, 6, 5, 4]
!
_ . <x, x | /2, x | /2>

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
_ . [10]                          → sections become [10, 11, 12] and [13, 14, 15]

// Chain operations
(_ . [10]):2                      → transpose then repeat

// Several _ ops (in the order written)
_ . [10]
_ . [100]                         → first add 10, then add 100

// Reference variables
R = [|, |/2, |/2]
[0, 1, 2]
!
[3, 4, 5]
!
_ . R

// Per-voice values: a walking window, each window played 4 times
window  = [0...2]
repeats = [0...3] ^ 0
starts  = [0...(_.count - 3) / 2] ^ 2     // deferred: uses _
[0...6]
!
[0...10]
!
_ p (window * repeats * starts)
```

### Rhythm mots

Built in 15.4 to 15.9 (plan: `docs/plans/rhythmic-mots.md`). There are three kinds of mot.

| Kind | Members | Written |
|---|---|---|
| pitch mot | pips: displacements, one unit for each pitch slot | `[4, 2]`, `[[1, 0]/, 0]` |
| rhythm mot | acts, each with a timescale | `xoox`, `<x, o, o, x \| 8>` |
| bon | both | the result of a join; `[4 \| 3, 2]` is a short spelling of `[4, 2] . <x \| 3, x>` |

**Acts.** `x` moves to the next pitch and attacks it. `o` attacks the last pitch again; with no pitch before it, it acts as an `x`. `r` rests and does not lose the place.

**Words** (16.1, plan: `docs/plans/compact-rhythm-words.md`). A rhythm word is a rhythm with no brackets and no commas. The parse builds the bracket form from it, so every rule below holds for both spellings.

| Character | Meaning |
|---|---|
| `x` `o` `r` | An act, one place long |
| `_` | Hold the act before it for one more place |
| `/` | Close a beat: the places since the last slash share one unit |

| Word | Bracket form |
|---|---|
| `xoox` | `<x, o, o, x>` |
| `x__o` | `<x \| 3, o>` |
| `xx/` | `<x \| /2, x \| /2>` |
| `x__x/xxx/x` | `<x \| 3/4, x \| /4, x \| /3, x \| /3, x \| /3, x>` |
| `x/_x/` | `<x \| 3/2, x \| /2>` |

- A word starts with `x`, `o` or `r` and has two or more places. One letter is not a word: `x` can be a name, `x/` is that name with a postfix slash, and one act is `<x>`.
- A word cannot be a name: `xoox = [1]` is an error. `rest`, `xor1` and `ox2` are names. `tools/migrate-rhythm-words.js` gives such a name a plain one (`foo`, `wut`) in an old program.
- A place after the last slash is a whole unit. `_` after a slash holds the last act of the beat before it, and a beat can be all holds.
- A space ends a word. `xx/xx/` lasts 2 units. `xx/xx /` and `(xx/xx)/` fit all of it into one unit. `//` starts a comment.
- A word is an operand, a group of a bracket rhythm (`<xoox, x | 2>`), the value of an at-index entry (`@2 xo`), and the operand of a user operator with no parentheses (`A up xoox`). `xoox.count`, `.duration` and `.indexes` read the word.
- Inside a pitch mot a word is an error, and `[x/o]` divides two names. So does `@0 x/o`, where the rhythm is `xo`. A property stands in parentheses there: `[(xoox.count)]`.

**Brackets.** The bracket form is a list of acts and groups. Use it for a timescale that is a name or a hole, for a long rest (`<r | 40>`), and for one act. An act has a timescale of one, or the one written: `x | 3`, `x | /2`, `x | 3/2`, `x | 1.5`, `x | n` (a name), `x | $`. It is above zero. The duration of an act is its time after every timescale has multiplied: in `<x | 3> * |/4` the literal has a timescale of 3, and the act lasts 3/4.

**Groups.** A group is a word, a rhythm literal or the name of a rhythm inside a bracket rhythm. It expands in place. With `/` it takes one unit, in proportion to its durations: `<<x, x>/, x>`, `<pair/, x>`. A scale after a group multiplies all of it. Inside a rhythm the letters `x`, `o` and `r` are always acts, also when the score defines those names. `<xoox>` is the word, so four acts.

**Where a literal stands.** A rhythm literal is an operand. Between two operands angle brackets are an elision: `A <x> B` shares the phrase `x`, and `A <x, o> B` is an error. A call tail does not read `<`: write `A up (<x>)`. An at-index entry can hold one as its value: `@2 <x>`.

**A rhythm alone** is silent and takes its time: a voice that is a rhythm gives rests. `R.count` is the number of acts after groups expand, and `R.duration` its time. Comma, repeat, drop, rotate, pick, `/` and `@` work on a rhythm. A rhythm joins pitches with a comma only when it is all rests: `[0, 1], <r>, [4]`. The plain rest `r`, alone or with a time, is as before: `T, r, B, r:4`.

**Pitch slots.** A pip of a pitch mot is one slot. The notes of one ornament (`[1, 0]/`) are one slot. Copies of an ornament are separate slots, an ornament on a note of an ornament stays in the outer slot, and a note moved away from its ornament is a slot of its own.

**Joining.**

| Expression | With `P = [0, 1, 2]`, `R = <x, o, o, x>` | Rule |
|---|---|---|
| `P . R` | `0001 222` | The rhythm repeats. It stops at an `x` that would read past the last pitch, and at the end of the pass that used the last pitch. |
| `R . P` | `0001` | The rhythm plays once. The pitches repeat if an `x` needs more. |
| `R * P` | `0001 1112 222` | The fan: the rhythm starts at each pitch in turn. A copy reads ahead and stops before it reads past the last pitch. `R * 4\|2` starts at 4 and doubles the durations. |
| `R * \|2` | `<x \| 2, o \| 2, o \| 2, x \| 2>` | A time alone scales the rhythm. |
| `R . S` | | Cog for two rhythms: see below. |
| `P * R`, `R * S`, `R ^ k`, `R ...` | error | |

One `x` takes a whole ornament and fits it into the time of the act. An `o` after it plays the note the ornament lands on: `[[1, 0]/, 0] . <x | 2, o | 2, x>` plays `1 0 0|2 0`. A diad takes one `x`, and an `o` repeats the whole diad. Unfinished endings stay. A rhythm with no `x` on more than one pitch (`[0, 1, 2] . <o>`), a rhythm of rests alone on pitches, and an attack with no pitch (`<x> . []`) are errors. With no pitches, `[] . R` plays the rests before the first attack. An empty mot has no kind: `P . E` leaves P as it is, and `R . E` is the error of `R . []`.

**A bon** is a mot of notes and rests, one pip for each act, so `T.count` counts acts and a host plays it as any mot. It takes no second rhythm: `T . <x, o>` is an error that names `T.pips . <x, o>` and `T.pips . (T.acts . <x | 2>)`. Each operator finds its half: `* 4`, `^ -1` and `. [0, 1]` change the pitches, `* |2`, `d` and `a` the rhythm, and `rev`, `unpack`, `:`, `,`, `\`, `@`, `~`, `p` and `z` both. `* 4|2` does both at once. A bon moves an ornament as one act: `[[1, 0]/, 0] . <x, x> . [0, 3]` plays `1 0 3`.

**The halves.** `T.pips` and `T.acts` read a bon back, with no space around the point (`A . pips` with spaces is Cog with a name `pips`). `(X).pips` and `(X).acts` read any expression, with no space after the parenthesis. `_.pips` and `$.acts` work in a user operator. `T.pips . T.acts` is T. Each `x` gives one slot of `.pips`, an ornament as an ornament. An `o` whose note no longer repeats the note before it (the step, the diad and the key) reads as an `x`. On a pitch mot `.pips` is the mot and `.acts` is one `x` for each slot. On a rhythm `.acts` is the rhythm and `.pips` is an error.

**`R . S`.** One act for each act of R. S repeats over the acts of R, rests included. The durations multiply. The letters combine in the order `x`, `o`, `r`, and the later one wins: an `x` in S changes only the duration, an `o` turns an attack into a reattack, an `r` silences any act, and a rest in R stays a rest. `<x>` changes nothing. To scale the durations of a bon and keep its acts: `T.pips . (T.acts . S)`, or `T retime S` with `rhythm.crux`.

**`@` on a bon** replaces the half it is given.

| Entry | Effect |
|---|---|
| `@-1 7` | A new pitch; the act and its duration stay. (Before 15.6 the length became 1.) One pitch for each target keeps the acts; any other count, and a value with a written duration (`@0 2 \| 2`), replaces both halves. |
| `@-1 <x \| 4>` | A new act; the pitch stays. On an `o` the pitch gets a slot of its own. `<o>` on an `x` repeats the pitch before it. `<r>` makes a rest. On a rest, an `x` leaves a rest of the new length. Several acts can hold one `x` at most. One act at a time: a range target is an error. |
| `@-1 ([7] . <x \| 4>)` | Both. |
| `@-1 * \|4` | Scales the act and keeps its kind. |

**`X rev`** is the sound of X backward. A pitch mot reverses its pips, ornaments too. A rhythm reverses its acts with their durations; a group is an `x` and the `o` acts that repeat it, across rests, and in the new order the first attack of each group is the `x`: `<x, o, o, x> rev` is `<x, x, o, o>`. A bon does both; an ornament turns around inside its act and keeps an `x`. **`X unpack`** makes every sounding attack of a bon or a pitch mot an `x` of its own, and an ornament its notes with their real durations. Both are bound as user operators with the hole `_`: a score that defines the name uses its own.

**Hidden marks.** A rhythm is a Mot of pips with step 0 and the tag `x`, `o` or `r`. A note of a bon is an ordinary pip. Marks that are not enumerable hold the rest: `_orn` (the ornament a note belongs to), `_act` (`x`, `o`, or `r` on a rest written in a rhythm), `_notes` (the notes of an ornament that one `x` took) and `_from` (for the trace). A host's copy of a pip, JSON and a deep compare do not show them. The result of a run has each ornament as notes again.

**Removed in 16.0:** `.j`, the negative timescale, and the rest inside a pitch mot. Each still parses and gives an error that names the form to write: a join with a rhythm for `.j`, `X rev` for a negative timescale, and a rhythm for the rest (`[4, 2] . <x, r, x>`, `<r | 8>`). A rest alone (`r`, `r | 8`) and a rest as an `@` entry (`@0 r | 4`) stay. `tools/migrate-rhythm.js` rewrites old programs and keeps a rewrite only when the notes stay the same. A printed mot still shows a rest as an item (`[4, r, 2]`); `restsToRhythms` in `src/rhythm-write.js` turns such text into 16.0 text.

### Properties: `.count`, `.duration` and `.indexes`

A property read gives a number. It can stand wherever a number can: as a repeat count, as a fill time, in arithmetic, inside a mot, in a curly. `.indexes` (13.0) is a mot, with the one-number rule where one number is needed (below).

| | `.count` | `.duration` | `.indexes` |
|---|---|---|---|
| a name `A` | pips in A | time of A | the indices of A |
| `_` | pips in the voice, or in the left operand of a call | time of the voice's content, or of the left operand | the indices of the voice, or of the left operand |
| `$` | pips in the right operand of a call | time of the right operand | the indices of the right operand |
| `%` | an error | the frame duration | an error |

- `.count` always counts pips. `.duration` always means time, the sum of the times of the pips (see *Time of a pip*). Both are read only.
- `A.count` and `A.duration` measure one evaluation of `A`, by the rules of its binding. A locked name replays, so `A, [A.duration]` gives the time that `A` plays.
- `_.count` and `_.duration` can be read in a `_` op or in the body of a call. A read makes an assignment deferred, as `_` does. `$.count`, `$.duration` and `$.indexes` (14.0) read the right operand of a call. In a frame op, `.count` and `.indexes` of an operand made from `%` are the error of `%.count`, and `.duration` is the time of that operand.
- `%.duration` is the frame duration. `%` has no pip count, so `%.count` and `%.indexes` are errors. See *The frame*.
- `N.indexes` is a mot of the index of each pip of N, from 0 to `N.count - 1`, with timeScale 1, and `[]` for an empty mot. `[N.indexes]` splices the mot, and `N p N.indexes` is N. It replaces `[0...N.count - 1]`, which gives `[0, -1]` for an empty mot. Where one number is needed (a range end, a count, arithmetic) the one-number rule for names applies: an error unless N has one pip. `_.indexes` is deferred as `_.count` is. On the right of the dot operator a range counts as one entry, its first pip, as it did before 13.0, and `.indexes` does the same: `A . A.indexes` adds 0 to each pip.
- `X.count`, `X.duration` and `X.indexes` are always property reads, with or without spaces at the dot (since 12.0; `indexes` since 13.0). Before 12.0, `A.count` was the dot operator with a name `count`. To cog-add a mot named `count`, write `X .* count`. Any other name after a dot is the dot operator, as before.
- An assignment to `count`, `duration`, `length` or `indexes` gives the `reserved-name` warning. The program still runs.
- `.length` is the old name of `.count` (since 10.2.0). It still runs, with a `deprecated-property` warning that names `.count`. `tools/migrate-length.js` rewrites old programs.

```text
A = [0 | 2, 1 | -3, r | /2]
[A.count, A.duration]             → [3, 5.5]

[0, 1, 2]
!
[5, 6]
_ , [_.count, _.duration]         → [0, 1, 2, 3, 3] and [5, 6, 2, 2]

N = [5, 6, 7]
N.indexes                         → [0, 1, 2]
```

### User operators

A definition can leave holes (since 14.0). A name with holes is a **user operator**: write it between two operands, or after one. It gives a short name to a long expression.

```text
win = _ p ([0...$ - 1] * [0..._.count - $])
run = [0...5]
run win 3                         → [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]
```

`run win 3` puts `run` in `_` and `3` in `$`. It is the windows form `run p ([0...2] * [0...run.count - 3])`, the old `run l [3]`.

#### Holes

| Hole | Name | Filled by |
|---|---|---|
| `_` | left hole | the left operand of a call. With no call: the run, with each voice |
| `$` | right hole | the right operand of a call |
| `%` | the frame | the run only, with each placed voice |

`$` is a primary, as `_` is. It stands where an operand can. In a mot it stands where a name can, with arithmetic: `[0...$ - 1]`, `[$ * 2, $ | 2]`, `[$ & 4]`. There an operand of one pip reads as a number, by the rule for a name. A rest reads as 0, a diad gives its first note, and the time is dropped. `[$]` splices the operand, as `[name]` does.

#### Free holes

Each expression has a set of **free holes**: the holes that nothing in it fills. The parser works them out.

- A hole written in the expression is free.
- A name used as an operand adds the free holes of its definition.
- A call fills the `_` and `$` of the name it calls. It adds the free holes of its own operands, and a free `%` of the name.
- `%.duration` and `X : %` are reads of a number, not holes.

```text
win  = _ p ([0...$ - 1] * [0..._.count - $])     free: _ $    binary
win3 = _ win 3                                   free: _      postfix
size = $ p [0]                                   free: $      a helper
take = _ p size                                  free: _ $    binary
echo = %, %                                      free: %      a frame op when it is a statement
```

A name is **open** when its definition has a free hole. This is the deferred name of 10.2. Its definition is not evaluated at its statement and adds nothing to a voice.

#### Calls

A **call** is an open name in the place of an operator.

```text
X name Y          // binary: the name has a free _ and a free $
X name            // postfix: the name has a free _ and no free $
```

- The name has two or more characters. Single letters stay with the built-in operators. `A = _` then `[1] A` is an error that says so.
- A call word needs a space before it: `[1] nb`, not `[1]nb`.
- A name with a free `$` and no free `_` (`size` above) is a **helper**. In the place of an operator it is an error. These are errors too:
  - a closed name (`beat = [1]`, then `[0] beat`), or an unknown name
  - a name whose only free hole is `%`: write it alone as a statement
  - a binary name with no right operand (`[5] post`)
  - a right operand after a postfix name (`[1] nb [2]`)
- A free `$` in a statement is an error. Only a call fills `$`.
- An operand is any expression that can stand beside a binary operator. That is a name, a mot, a number (`-3` too), a curly, a property read (`food.count`), `r`, or an expression in parentheses. In an `@` entry the target is the left operand.
- After `d` and `a` a name is their argument, as before: `[0, 2] a cnt`. To call after a bare `d`, write `(A d) nb`.
- Inside a mot a call stands in parentheses: `[(A win 2), 9]`. A bare `[A win 2, 9]` is an error that names the parentheses. So mot arithmetic keeps its two readings: with `A = [3]`, `[A * 2, A * [2]]` is `[6, 5]`.

A call binds as the binary operators do, left to right. A postfix call binds at the binary level too: `A * B nb` is `(A * B) nb`, but `A * B t` is `A * (B t)`.

| Written | Read as |
|---|---|
| `A nb win 3` | `(A nb) win 3` |
| `A nb t` | `(A nb) t` |
| `A win B t` | `A win (B t)` |
| `A win 3 * B` | `(A win 3) * B` |
| `A z B win 3, C` | `(A z (B win 3)), C` |

#### The shape of a call is fixed where it is written

The parser fixes each call as binary or postfix, with its holes, from the definition above it. A later definition of the name is still the one that runs, as for any name. If its shape or its holes differ, the run gives an error at the call.

```text
op = _
wrap = _ op
op = _, $
[1] wrap          → error: "op" took no right operand where "wrap" calls it
```

A plain reference (a name as an operand) keeps the late lookup of 13.0. A name in its own definition means its earlier value, in a call too: `op = _`, then `op = (_ op), [7]`, then `[2] op` gives `[2, 7]`.

#### Operands

An operand is passed as its expression, with the holes of the place of the call.

- It keeps its nested structure. With `shape = _ . $`, `[0...9] shape [[0, 0], [0, 0, 0, 0], 0, 0]` is the written dot.
- `_.count`, `_.duration`, `_.indexes`, `$.count`, `$.duration` and `$.indexes` measure it. So the left side of the windows form can be any expression: `(B * A) win 2`.
- It reads the holes of the caller, not of the body. With `first = _ p [0]`, `pair = _, $` and `outer = [9] pair first`, the call `[4, 5] outer` gives `[9, 4]`: `first` reads the `_` of `outer`. `_ win 3` in a `_` op reads the voice.

#### Helper names

An open name used as an operand reads the holes of the place where it stands. So a definition can use helper names, and one right operand can carry two values:

```text
size = $ p [0]
reps = $ p [1]
winr = _ p (([0...size - 1] : reps) * [0..._.count - size])
run = [0...5]
run winr [3, 2]                   → [0, 1, 2, 0, 1, 2, 1, 2, 3, 1, 2, 3, ...]
```

`winr` is binary because `size` has a free `$`.

#### Random choices

The assignment decides for the body, as for any name.

- `shove = _ * [{0...7}]`: every call replays the same choices. `[0] shove, [10] shove` moves both by the same amount.
- `shove ?= _ * [{0...7}]`: every call chooses again.
- `:=` with a hole acts as `=`. It stays deprecated.

Each record of choices has one owner. A locked definition has one record, shared by all its calls. Each operand of each call has its own record. So an operand makes its choices once for the call: `twice = _, _` then `[{0...9}] twice` plays one note twice. Two calls choose apart. An operand that is a locked name keeps the record of that name. A call inside a locked name replays with it: with `up ?= _ * [{0...7}]` and `w = [0] up up`, every use of `w` is the same.

#### Statements

A statement with a free `_` is a `_` op, and a statement with a free `%` is a frame op. So an open name alone is a statement: `w = _ * [0, 7]`, then `w`, transposes every voice. `_ win 3` and `win3` alone are `_` ops. A statement with no free hole is a voice: `[1] echo2` with `echo2 = _, _`.

#### Errors

An error inside a body names each call it passed through:

```text
nb = _ * [0, 1, 0]
(B * A) nb        → undeclared identifier: B
                     In the body of "nb" (defined at line 1, col 1), called at line 2, col 9.
```

#### What user operators do not do

No recursion, no conditions, no loops, and no operands past the left and the right. A user operator is a substitution with two slots.

### The frame

The frame is one span of time that all voices share (since 12.0). Its length is the frame duration. `%` stands for the frame: for each voice after it is placed in that span. All lengths are in Crux units: a timeScale of 1 is one unit, the unit that `!N` uses. A host decides how long a unit is in real time.

The frame is *in use* when the program declares it or has a frame op. Only then does Crux place the voices in the frame. A read of `%.duration` alone does not place them. A program with no `%` returns the same voices as before 12.0, whatever frame duration the host passes. The `duration` of the run result is time in 12.0, the absolute values of the timeScales. So it differs from 11.1 only for a voice with a negative timeScale.

#### `_` and `%`

| | `_` | `%` |
|---|---|---|
| name | voice placeholder | the frame |
| works on | a voice's content | a voice after placement |
| offset | not seen | a leading rest |
| shared time | none | every voice lasts the frame duration |
| `.count` | pips in the voice | an error |
| `.duration` | time of the voice's content | the frame duration |
| random choices on the right | again for each voice | once for all voices |

`_` keeps jobs that `%` cannot do:
- `_ . R`, with R a rhythm, puts a rhythm on each voice's notes.
- `_ p _.indexes` needs the pip count of the voice.
- `_ : 3` repeats each voice at its own length, so voices of different lengths drift apart.

#### Declaring the frame: `%.duration = N`

`%.duration = N` sets the frame duration. It is a declaration, not a statement of a voice. It is never a voice's output.

- It stands above the first expression of the program. Assignments can come before it.
- One per program. A second one is an error.
- N is a number, a fraction, or arithmetic on numbers: `%.duration = 16 * 4`. N takes no names, no curlies and no property reads. So Crux knows N before it evaluates anything.
- N is more than 0.

```text
%.duration = 16
[0, 2, 4] : %                     → [0, 2, 4, 0, 2, 4, 0, 2, 4, 0, 2, 4, 0, 2, 4, 0]
```

#### The frame duration

The frame duration comes from, in order:

1. a declared `%.duration = N`
2. else a frame duration the host passes as a run option (`crux_interp(source, bindings, { frameDuration })`)
3. else the end of the longest voice after the `_` ops, offset included. A tie goes to the first voice.

`%.duration` reads the frame duration found this way. Crux knows a declared or host duration before it evaluates a voice. It knows a duration from the voices only after the `_` ops. So a read of `%.duration` in a voice or in a `_` op needs a declared or host duration. Without one it is an error that names the declaration. A read in a frame op always works.

An assignment evaluates its expression at its statement, because an assignment can be a voice's output. So `F = %.duration` also needs a declared or host duration, wherever `F` is used. In a frame op with neither, write `%.duration` itself.

```text
[0, 2] : %
!
[0...7]                          → under a host duration of 16: [0, 2] eight times, and [0...7] as written
                                     with no declared or host duration: an error
```

Voice 2 stays 8 long in this example. The program has no declaration and no frame op, so nothing is placed.

The run result has `frame: { duration, source, used }`. `source` is `declared`, `host`, `voice N` or `none`. `none` means no voices and no declared or host duration, with a duration of 0. `used` says whether the frame was in use.

#### The order of a run

1. Read the declaration and the host option.
2. Evaluate all voices.
3. Run all `_` ops, in the order written, on each voice's content.
4. Find the frame duration, if step 1 did not give it.
5. Frame in use: place each voice. Frame not in use: add each voice's offset as a leading rest, as before 12.0.
6. Run all frame ops, in the order written, on each placed voice.

A `_` op written after a frame op is an error, because it would run before it. Move it above the frame ops.

#### Placement

Placement makes every voice last exactly the frame duration F.

- Every choice in a voice is made before placement. Placement and frame ops work on fixed pips.
- Placement stores the time of each pip as a positive timeScale. A sign means something only on the right of `*` or `^`, and a placed voice is always on the left.
- The offset becomes a leading rest.
- A voice that ends before F gets one rest at its end. An empty voice becomes one rest of F.
- Every voice ends on F. When it ends within the tolerance of F, the difference goes to the last pip with more time than the difference. So a frame op that repeats the voice does not repeat the difference.
- A voice that goes past F is cut at F. A pip that crosses F is shortened, as in fill. The run gives a `voice-cut` warning with the voice and the time lost.
- A voice that enters at or after F becomes one rest of F, with the same warning. The time lost is the time of its content.
- A cut can only happen with a declared or host duration.

```text
%.duration = 12
[0...7]                          → [0, 1, 2, 3, 4, 5, 6, 7, r | 4]

%.duration = 32
[0, 1, 2, 3] : %
!
[7, 6] : | 8
!16
[0, 4] ^ 2                        → [0, 1, 2, 3] eight times
                                     [7, 6, 7, 6, 7, 6, 7, 6, r | 24]
                                     [r | 16, 0, 8, r | 14]

%.duration = 32
[0...7] : %
!16
[7, 6] : | (%.duration - 16)      → [0...7] four times
                                     [r | 16, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6, 7, 6]

%.duration = 4
[0...7]
!6
[9]                               → [0, 1, 2, 3] and [r | 4], with two voice-cut warnings
```

#### Frame ops

A statement with a free `%` is a frame op, as a statement with a free `_` is a `_` op (see *User operators*). The `%` can be written in the statement, or come from a name whose definition has a free `%` (14.0). It adds nothing to the voice it is written in. A section that holds only frame ops is not a voice. A frame op runs once for each placed voice, in step 6. `%` is each placed voice in turn.

The offset is in the voice before the op. So in `% * [3, 0]` the second copy of a voice that enters late starts in the right place.

A frame op must keep all voices the same length. On the left of an operator it must not depend on pip positions. A placed voice has pad rests that other voices lack.

Where `%` can stand (14.0). Before 14.0 it was the leftmost operand only.

- Where any operand can, any number of times. Parentheses are fine: `(% * [3, 0]) : 2`. `%, % * 2` is the frame, then the frame 2 steps up: the notes of `% * [0, 2]`. `%, % * [0 | -1]` is the frame, then the frame backward.
- On the right of any operator. The placed voice is the pattern, pad rests included: `[0, 7] * %`, `[1] pair %`. So two voices of the same time can give different notes: `[7, 9] p %` follows the pips of each voice. An operator that changes the time by the pips of `%` (`[7, 9] > %`) makes voices of different lengths. The check after the op gives its error.
- As the value of an `@` entry: `[1, 2] @ [@0 %]`. `[1] @ %` is the error of a right side that is not a list of entries.
- In a mot, in parentheses: `[(% * 2)]`. A bare `[%]` is a parse error.
- In a definition: `A = % * [3, 0]` makes `A` an open name, and the statement `A` is a frame op with the notes of `% * [3, 0]`. A definition that no statement uses does not put the frame in use. Before 14.0 this was an error.
- As the left operand of a call: `echo2 = _, _` then `% echo2`. A name such as `echo = %, %` is a frame op when it stands alone.

What works on `%` on the left of an operator:

- Binary operators: `*`, `^`, `>`, `k` and `,`. So steps (`% * [0...k]`) and fold (`%, (%) rev * [k]`) work on `%`.
- Postfix operators: `:`, `: |`, `: %`, `/` and `t`.
- The cog operators (`.`, `.*`, `.^`, `.,`), `\`, postfix `...` and `..`, `p` and `@` would give voices of different lengths. They are errors.
- `~`, `.~` and `z` keep the length, but they move notes by the pad rests. They are errors.
- The deprecated `||` is an error on `%`. `j`, `d` and `.d` are errors anywhere.
- Each error names `_`, which has none of these limits.

**The mark** (14.0). A placed voice carries a mark. A result made from a marked operand carries it too: through operators, names, calls and `,`. An operator of the list above refuses when its **left** operand has the mark. So `([0, 7] * %) p [0]` is refused at `p`, and `[0, 7] p %` runs. A form with no call is refused at the parse, as in 13.0. Through a call the check runs at the run, so it holds inside a body. `% win 2` is refused at the `p` in the body of `win`. The error names the operator in the body and the call. `.count` and `.indexes` of a marked operand are the error of `%.count`. `.duration` of a marked operand is the time of that operand, and `%.duration` stays the frame duration.

**`_` and `%`**. A free `_` and a free `%` cannot share a statement, because `_` ops run before placement and frame ops after. So a `_.count` read, or a name with a free `_`, in a frame op is an error. A call fills the `_` of its name, so `nb = _` then `% * ([8] @ [@0 nb])` is a frame op.

**Guards** (14.0). A frame op that gives a voice a time that is not finite is an error (`% * [0 | /0]`). An empty right side of `.^` or `.~` is an error with a plain message (`[1] .^ []`). A frame op makes at most 100000 pips for a voice, as a fill does.

A property read is a number, not an operand. `_ : %` and `_ : | %.duration` are `_` ops. `% : %` and `% : | %.duration` are frame ops.

Frame ops compose: the second works on the result of the first. The output of a frame op can be longer than the frame: `% * [3, 0]` lasts two frames. It can be shorter: `% > [-1]` cuts one unit from the front of every voice, and `% /` scales every voice to one unit. `%.duration` stays the frame duration. Inside a frame op, no operator on the path from `%` sees a negative timeScale on its left: each result on that path holds positive time. After each frame op the run checks that every voice lasts the same time, with a tolerance that grows with the time.

```text
[0, 1, 2, 3]
!8
[4, 5]
!
% * [3, 0]                        → [3, 4, 5, 6, r | 6, 0, 1, 2, 3, r | 6]
                                     [r | 8, 7, 8, r | 8, 4, 5]
```

No declaration, so the frame is 10: voice 2 ends at 8 + 2. Each voice is played 3 steps higher, then as written. Voice 2 enters at 8 and again at 18. The output lasts 20.

```text
[0, 1, 2, 3]
!8
[4, 5]
!
_ * [3, 0]                        → [3, 4, 5, 6, 0, 1, 2, 3]
                                     [r | 8, 7, 8, 4, 5]
```

The same program with `_` has no `%`, so it runs as before 12.0. Nothing is padded.

```text
%.duration = 8
[0, 1, 2, 3]
!4
[4, 5]
(%) rev                           → [r | 4, 3, 2, 1, 0] and [r | 2, 5, 4, r | 4]
```

`(%) rev` plays the whole frame backward. `% k [I | 4, V | 4]` puts one key path over all voices.

#### Random choices in a frame op

The right side of a frame op makes its random choices once, and every voice gets the same ones, as with a locked name. A `_` op chooses again for each voice.

Since 14.0 the key of the shared record is the place of each curly in the source and its evaluation number there. So the voices share the choices also when one voice evaluates a curly more times than another. In `([{1...50}] * %), [{100...199}]`, `*` evaluates its left once for each pip of the voice, and every voice still gets the same choice from `{100...199}`. In a frame op, the voices share the record of each operand of a call in the same way. In `% pair [{100...199}]` every voice gets the same note.

```text
%.duration = 4
[0, 1]
!2
[5]
% * [{0...9}]                    → one step for both voices, as [5, 6, r | 2] and [r | 2, 10, r]
```

#### Random durations

With no declared or host duration, the frame follows the longest voice. Curly choices can change voice lengths from run to run. Within one run the frame is the same for all voices, so `% * [3, 0]` lines up. Across runs it moves.

The run gives a `frame-random` warning when three things hold. The frame is in use, its duration came from a voice, and the run had made an open or frozen choice by then. The warning reads: "The frame duration follows random choices, so it can change from run to run. Set %.duration to fix it." The warning can appear when no duration depends on a choice. Seeded and frozen-seeded choices do not count.

### Precedence summary

From highest to lowest binding:
1. Postfix operators: drop (`\`), subdivide (`/`), tie (`t`), postfix dots (`...`, `..`), delay (`d`), anticipation (`a`), repeat (`:`), fill (`: |`, `: %`). A range (`a...b`, `a..b`) is a value, not an operator: it binds tighter than all of these.
2. Binary operators: `.*`, `.^`, `.,`, `.~`, `p`, `*`, `^`, `.`, `~`, `k`, `@`, `>`, and the deprecated `||` (all left-associative). A call of a user operator, binary or postfix, binds at this level, left to right (14.0)
3. Binary zip: `z` (a chain `A z B z C` is one zip)
4. Elision: `<>`, `<n>`, `<?>`, `<n?>`, `<Name>` (left-associative)
5. Concatenation: `,` (left-associative)
6. Assignment: `=`, `?=`, `:=`, and the frame declaration `%.duration =`
7. Section/voice separator: `!`, `!N` (top-level only)

### Identifiers

- A name is either a single letter, or starts with a letter or `_` followed by one or more `(alnum | "_")` characters (`ident = (letter | "_") (alnum | "_")+ | letter`).
- A name cannot be a rhythm word (16.1): two or more characters, only `x`, `o`, `r` and `_`, with a letter first, such as `xoox`, `rr` or `x_`. The same letters with capitals (`Xoox`, `RO`) are reserved for later and cannot be defined. One letter is a name: `X`, `O`, `R`. See *Rhythm mots*.
- A bare `_` is **not** an identifier. It is the voice placeholder, the left hole of a user operator.
- `$` is not an identifier. It is the right hole of a user operator (14.0). After a curly, `$` is the 13.0 pin and an error that names `==`.
- A name of two or more characters can be a call word, in the place of an operator, when its definition has a free `_`. A name of one letter cannot be called. A call word needs a space before it.
- `%` is not an identifier. It is the frame: an operand in a frame op or in a definition, and `%.duration` in a read or the declaration.
- `count`, `duration`, `length` and `indexes` after a dot are properties, not names. An assignment to one of them gives the `reserved-name` warning (since 12.0; `indexes` since 13.0).
- Referencing an unknown name is an error: "undeclared identifier: Name".
- The letters `r` (rest), `a d k p t z` (operators; `X d [..]` is still an error) and `f j l m s` (removed operators, which give an error that names the form to write; postfix `s` since 13.0) can be assigned to, but a later use can be read as the rest or the operator. An assignment to one of them gives a warning (`warnings` on the result of `crux_interp`, or `golden.CruxWarnings(source)`). The program still runs.
- An operator letter must not touch what follows it: `B l 3`, not `B l3` (since 9.0 for `j l f t m`). `tools/migrate-glued-ops.js` adds the space to old programs.

### Errors and constraints

- Repeat count must be a non-negative finite number.
- Range endpoints must be finite numbers. A range end past 2^53, where a step of 1 does not change the number, is an error.
- `|` on a range is an error, on either end and in either form, except on the right of `&` (the duration of a diad). A range in curlies takes whole-number ends and two points, and `{a..b}` needs a whole number between its ends.
- A leading-dot decimal (`.5`) is an error that names `0.5`.
- `X s` and `X s k` are errors that name `X ...` and `(X ^ 1/k) ... ^ k`. Postfix dots take no value after them (`A ... 5`), and a range in a mot needs an end after its dots (`[P..., 3]`).
- Many operators require mots; attempting to use a non-mot where a mot is required is an error.
- `!` or `!N` stands alone on its logical line. A statement or a second `!` on its line is a parse error with the line and column.
- A fill time must be 0 or more. A pass of a fill that lasts 0 is an error when the time is more than 0. A fill makes at most 100000 pips.
- The frame declaration takes a number above 0, once, above the first expression. A read of `%.duration` in a voice or a `_` op needs a declared or host duration. `%.count` is an error.
- In a frame op, an operator that refuses the frame gives its error when its left operand is made from `%` (see *Frame ops*). A free `%` cannot share a statement with a free `_`. A `_` op cannot follow a frame op. A frame op that gives a time that is not finite, or more than 100000 pips for a voice, is an error. An empty right side of `.^` or `.~` is an error.
- User operators (14.0): a name in the place of an operator must be open, with a free `_`, and have two or more characters. A helper (a free `$` and no free `_`), a closed name, an unknown name and a name with only a free `%` cannot be called. A binary call needs its right operand, and a postfix call takes none. A free `$` in a statement is an error. A call inside a mot needs parentheses. A call whose name has a new shape or new holes at the run is an error at the call. An error in a body names each call it passed through.
- Elision: `<Name>` needs a closed name for a nonempty mot or a number. `<Name?>` and an expression in the brackets are errors. A width is a whole number above 0 with no space, sign, point or leading zero, and at most 9007199254740991. A strict miss (`<>`, `<n>`) is an error at the operator that names the first pair that differs. An elision cannot work on the frame. A group or an `x` marker at a compared pair is an error.
- An at-index entry needs an operator or a value (`@3 * -3` or `@3 7`). A `..` entry that selects no pip is skipped with an `empty-between-selection` warning. Its errors give the line and column, as parse errors do.

### Libraries

A library is a Crux file of definitions and comments (since 14.2). A program loads it with a line `// #import name`, alone on its line. Then the program can use the names of the library as its own. Full description: `docs/user-libraries.md`.

```text
// #import ornaments.crux
theme = [0, 2, 4, 5]
theme au                          → [1 | /2, 0 | /2, 3 | /2, 2 | /2, 5 | /2, 4 | /2, 6 | /2, 5 | /2]
```

- The grammar reads the line as a comment. `golden.crux_imports(source, libraries)` reads the import lines and gives the bindings. A host passes them as `seedEnv` to every function that parses the program, as for a prelude of user operators. `tools/run.js` and `runCruxFile` in `src/files.js` do this for files.
- A library can import other libraries. Each library loads once in a run, after its own imports. A later library can redefine a name, and the program has the last word. Names follow the late lookup of local definitions.
- A library holds only definitions and comments. A voice, a `!` line or a frame declaration in it is an error. A missing library or a circular import stops the run, with the line of the import.
- The bundles include two libraries, in `examples/libraries/`. A bundle holds them as `golden.cruxExampleLibraries`, a Map from name to text.
  - `ornaments.crux` (14.2): `au`, `al`, `mordent_upper`, `mordent_lower`, `turn`, `turn_inverted`, `trill`. Since 15.2 also `mu`, `ml`, `grace_upper`, `grace_lower`, `slide`, `turn_after`, `trill_upper`, `trill_turn`, and `trills`, which takes a count: `X trills 4`. Each divides the time of the note that it decorates.
  - `minimalist.crux` (15.1): `lens`, `lens_wrap`, `phase`, `pendulum`, `grow`, `shed`, `build`, `thin`. `X lens k` plays the windows of k pips of X, and `X lens -k` plays them from the other end. It is the old `X l [k]`.

### Directives

A line `// #name value` is a comment to the language. Crux does not read it. The one exception is `// #import` (see *Libraries*), which `golden.crux_imports` and the Node tools read.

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
[0, 1, 2, 3]                 → [0, 1, 2, 3]

// Range example
([0...2]), [3 | 2]           → [0, 1, 2, 3 | 2]

// Random choices (result varies)
[{0, 1, 2}]                  → one of [0], [1], [2]
[{-2...2}]                   → random integer from -2 to 2
[{1...6}==c0de]              → frozen-seeded: the same choice every time
[{1...6}?c0de]:4             → seeded: four choices, the same four in every run
[{1...6}==]:4                → frozen: one choice, repeated, new in each run

// Concatenation (comma only)
[0, 1], [2, 3]               → [0, 1, 2, 3]

// Elision: one shared pip, n pips, or a named phrase
[0, 1, 2] <> [2, 1, 0]       → [0, 1, 2, 1, 0]
[0, 1, 2] <2?> [2, 3]        → [0, 1, 2, 2, 3]
T = [1, 2] then [0, 1, 2] <T> [1, 2, 3]  → [0, 1, 2, 3]

// Multiplicative family
[1, 2, 3] rev                → [3, 2, 1]
[1, 2] ^ [2]                 → [2, 4]
[0, 1, 2] . [10, 20]         → [10, 21, 12]
[0, 1, 2] .* [10, 20]        → [10, 21, 12]
[1, 2] .^ [2]                → [2, 4]

// Grouping
([0, 1] ^ [2]) * [0]         → [0, 2]

// Assignment & reference
A = [0, 1]\nA, [2]           → [0, 1, 2]

// Drop and rotation
[0, 1, 2, 3, 4] \ 1            → [0, 1, 2, 3]    // drop last 1
[0, 1, 2, 3, 4] \ -1           → [1, 2, 3, 4]    // drop first 1
// Rotation is via ~ operator
[0, 1, 2, 3] ~ [-1]          → [3, 0, 1, 2]
[0, 1, 2, 3] ~ [1, 2]        → [1, 2, 3, 0, 2, 3, 0, 1]

// Displacement
[0, 1, 2] > [1]              → [r, 0, 1, 2]
[0, 1, 2] > [1/2]            → [r | /2, 0, 1, 2]
[0, 1, 2] > [-1]             → [1, 2]

// Fill
[0, 2, 4] : | 8              → [0, 2, 4, 0, 2, 4, 0, 2]
[0...7] : | 3                → [0, 1, 2]

// Properties
A = [0 | 2, 1]\n[A.count, A.duration]   → [2, 3]

// Durations
[0, 1, 2] * [| 2]            → [0 | 2, 1 | 2, 2 | 2]
[0, 1, 2] * [| 1/2]          → [0 | /2, 1 | /2, 2 | /2]
[0, 1, 2, 3] . <x, x | /2>   → [0, 1 | /2, 2, 3 | /2]

// Diads (pip-level chords)
[0 & 4, 2 & 5]               → [0 & 4, 2 & 5]
[0 & 4] . [1]                → [1 & 5]
[0 & 4] * [0, 1]             → [0 & 4, 1 & 5]

// Voice composition (parallel voices via !)
[0, 1]
!
[2, 3]                       → two voices, both entering at t=0
A = [0, 2, 4]
A
!4
A                            → two-voice canon, second voice enters at t=4
```

### Ohm-JS grammar (reference)

This is the 13.0 grammar text in `src/grammar.js` (`BASE`), copied as it is. The grammar that Crux runs (`g`) is this text with the rules under *Rules since 14.0* below applied to it: the pin, elision and user operators. Those rules are written in Ohm's forms for a grammar that extends another: `+=` tries a new alternative first, `:=` replaces a rule, and `=` adds one. `src/grammar.js` applies them to the 13.0 text, so that the result is one flat grammar: Ohm matches a grammar that extends another 10 to 25% slower. The rule and case names stay those of 13.0, so a program that parses under 13.0 gives the same tree. The 13.0 grammar stays available as `g13` for the migrate tools. `gNoCalls` is the grammar with no user operators: it gives the message of a program that does not parse, so that the message does not list the call forms.

```text
Crux {

  Prog
    = nls? Section ProgRest* trailingSpace      -- withContent
    | nls? trailingSpace                         -- empty

  // A "rest" of the program: a SectionSep followed by another Section.
  // Modeled this way so the parse visitor can recover each section's
  // entry offset from its preceding separator.
  ProgRest
    = SectionSep Section

  trailingSpace = (nl | hspace | comment)*

  Section
    = nls* ListOf<Stmt, nls+>

  // "!" stands alone on its line (12.0). The rule still reads a statement on
  // the same line, and the parse action gives the error, with a plain message.
  SectionSep
    = (nls | hspace | comment)* "!" SectionOffset? (nls | hspace | comment)*

  // Optional absolute-time offset on a section separator: !N introduces the next
  // section as a parallel voice entering at time N (measured from t=0). Bare !
  // is equivalent to !0. Fractional offsets allowed (e.g. !1/2). Negative
  // offsets are not currently supported and are rejected at AST construction.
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

  // Locked assignment (=) - stores the expression AST for later substitution.
  // Every use of the name in a run makes the same choices.
  MacroAssignStmt
    = ident "=" Expr

  // Unlocked assignment (?=) - as =, but every use chooses again.
  UnlockedAssignStmt
    = ident "?=" Expr

  ExprStmt
    = Expr

  // The frame declaration (12.0): %.duration = N, where N is a number, a
  // fraction or arithmetic on numbers. Any other N parses as -- other, so
  // that the parse action can give a plain error.
  FrameDeclStmt
    = "%" "." "duration" "=" ArithExpr &(nl | end)  -- num
    | "%" "." "duration" "=" Expr                    -- other

Expr
    = FollowedByExpr

FollowedByExpr
    = FollowedByExpr "," ZipExpr   -- fby
    | ZipExpr

// Binary zip: below the other binary operators, above ",". So
// A * 2 z B * 3 is (A * 2) z (B * 3), and A z B, C is (A z B), C.
ZipExpr
    = ZipExpr zipOp MulExpr   -- zip
    | MulExpr

// Binary operators at lower precedence than postfix operators
MulExpr
    = MulExpr ".*" PostfixExpr -- dotStar
    | MulExpr ".^" PostfixExpr -- dotExpand
    | MulExpr dotStepsOp PostfixExpr -- dotSteps
    | MulExpr ".->" PostfixExpr -- oldDotSteps
    | MulExpr dotJamOp PostfixExpr -- dotJam      // jam: set timeScales (12.0)
    | MulExpr dotDurOp PostfixExpr -- dotDur      // 11.1 name of .j: parses only to give an error
    | MulExpr dotMirrorOp PostfixExpr  -- dotMirror   // removed in 7.0: parses only to give an error
    | MulExpr dotLensOp PostfixExpr  -- dotLens
    | MulExpr dotTieOp PostfixExpr  -- dotTie      // removed in 15.0: parses only to give an error
    | MulExpr ".," PostfixExpr  -- dotZip
    | MulExpr stepsOp PostfixExpr  -- steps
    | MulExpr "->" PostfixExpr  -- oldSteps

    | MulExpr jamOp PostfixExpr   -- jam         // no fan form since 12.0: parses only to give an error
    | MulExpr durOp PostfixExpr   -- dur         // 11.1 name of .j: parses only to give an error
    | MulExpr mirrorOp PostfixExpr   -- mirror      // removed in 7.0: parses only to give an error
    | MulExpr lensOp PostfixExpr   -- lens
    | MulExpr foldOp PostfixExpr   -- fold
    | MulExpr pickOp PostfixExpr -- pick
    | MulExpr "*" PostfixExpr  -- mul
    | MulExpr "^" PostfixExpr  -- expand
    | MulExpr "." PostfixExpr  -- dot
    | MulExpr "~" PostfixExpr  -- rotate
    | MulExpr ".~" PostfixExpr  -- dotRotate
    | MulExpr kOp KeySpec       -- key
    | MulExpr "@" PostfixExpr  -- atIndex
    | MulExpr ">" PostfixExpr  -- displace
    | MulExpr "||" PostfixExpr  -- motTimeScale  // deprecated in 11.1: write * [| k]
    | PostfixExpr

// Postfix operators (tie, repeat, fill, subdivide, zip, drop) at higher precedence than binary operators
// Fill (12.0): X : | T repeats X until it lasts T, and cuts the last pass.
// These apply to their immediate left operand.
// zipColumns: postfix z, removed in 10.0. It parses only to give an error that
// names the binary form; "A z B" is the binary zip in ZipExpr.
PostfixExpr
    = PostfixExpr "/"                          -- subdivide
    | PostfixExpr zipOp ~PriExpr               -- zipColumns   // removed in 10.0: parses only to give an error
    | PostfixExpr tieOp                        -- tiePostfix
    | PostfixExpr dots ~RandNum                -- dotsPost     // 13.0: X ... fills each leap; X .. keeps only the notes between
    | PostfixExpr stepsOp ~"[" PostfixArg        -- stepsArg     // removed in 13.0 (was 12.1 X s k): parses only to give an error
    | PostfixExpr stepsOp ~"["                 -- stepsBare    // removed in 13.0 (was 12.1 X s): parses only to give an error
    | PostfixExpr delayOp ~("[" | "|") PostfixArg  -- delayArg     // 12.2: X d n delays each pip by 1 - 2^-n of its time
    | PostfixExpr delayOp ~("[" | "|")         -- delayBare    // 12.2: X d, n = 1
    | PostfixExpr anticOp ~"[" PostfixArg      -- anticArg     // 12.2: X a n anticipates each pip by 1 - 2^-n of the time before it
    | PostfixExpr anticOp ~"["                 -- anticBare    // 12.2: X a, n = 1
    | PostfixExpr hspaces? ":" hspaces? "|" hspaces? (TimeScale | NumRef)  -- fill
    | PostfixExpr hspaces? ":" hspaces? RandNum  -- repeatPostRand
    | PostfixExpr hspaces? ":" hspaces? NumRef   -- repeatPostName
    | PostfixExpr hspaces? ":" hspaces? number   -- repeatPost
    | PostfixExpr hspaces? ":" hspaces? "%"      -- fillFrame   // 12.0: X : | %.duration
    | PostfixExpr hspaces? "\\" hspaces? RandNum  -- dropRand
    | PostfixExpr hspaces? "\\" hspaces? number   -- drop
    | PriExpr

// The argument of delay and anticipation (12.2), and of the removed
// postfix steps (X s k, an error since 13.0): X d 2, X d 1/2, X d (1/2), X d n.
// A name may not be an operator letter, so "A s z B" is (A s) z B.
PostfixArg
    = number "/" number        -- frac
    | RandNum                  -- rand
    | ~opLetter NumRef         -- name

PriExpr
    = globalPlaceholder ~("." memberProp)  -- globalPlaceholder
    | "%" ~("." memberProp)        -- frame   // 12.0: each placed voice, in a frame op
    | AtTarget                     -- atTarget
    | Pip                          -- pipAsMot
    | ident                          -- ref
    | "[[" NestedBody "]]"       -- nestedMot
    | "[" AtIndexList "]"  -- atIndexMot
    | "[" MotBody "]"            -- mot
    | number                        -- numAsMot
    | "(" Expr ")"                  -- parens
    | Curly                           -- curlyAsExpr

AtIndexList
    = NonemptyListOf<AtIndexEntry, atIndexSep>

atIndexSep = hspaces? "," hspaces?

// One entry of X @ [...]: @index, @first...last or @first..last, then one
// or more operators with their arguments, read as an ordinary binary
// expression whose leftmost operand is the target: @1 * -3, @1...3 * [3] t.
// The target may appear only there (checked in the parse action).
// An entry with no operator replaces its target with the value (11.1):
// @6 7, @0 2 | 2, @2 [5, 4], @1...3 [7 | 3], @4 [].
AtIndexEntry
    = &"@" ZipExpr &(atIndexSep | "]")          -- chain
    | AtTarget hspaces? SingleValue &(atIndexSep | "]")  -- replace

// The pips an entry works on: one index, an inclusive range (@1...3), or
// the pips strictly between two indices (@0..-1, 13.0). A negative index
// counts from the end of the mot.
AtTarget
    = "@" index dots index  -- range
    | "@" index             -- single

NestedBody
    = ListOf<NestedElem, ",">       -- nestedAbsolute

NestedElem
    = MotLiteral "/"                 -- motSubdivide
    | NestedMotLiteral "/"           -- nestedSubdivide
    | SingleValue                    -- single
    | MotLiteral                     -- mot
    | NestedMotLiteral               -- nested

MotLiteral = "[" MotBody "]"
NestedMotLiteral = "[[" NestedBody "]]"

// Abbreviated nested mot that closes with a single ']' so it can be followed by more values inside the same mot
NestedMotAbbrev = "[[" MotBody "]"

MotBody
    = ListOf<Entry, ",">            -- absolute

  Entry
    = Value hspaces? ":" hspaces? RandNum  -- repeatPip
    | Value                                 -- plain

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
    | ident hspaces? "*" hspaces? MotLiteral      -- inlineMulRefMot
    | "(" Expr ")"                                -- exprInMot
    | ident                                   -- refInMot

  // Values that can appear on the right side of a diad &
  DiadValue
    = Pip
    | Range
    | Curly
    | CurlyPip
    | ident                                   -- refInDiad
    | "(" Expr ")"                            -- exprInDiad

  // A range with RandNum ends: in a diad, a curly position, and a bare
  // range outside brackets (0...3). See rangeOp.
  Range
    = RandNum rangeOp RandNum

  // ---- Arithmetic with names, inside a mot only ----
  // Inside [ ... ] a value may be arithmetic on numbers and on names bound
  // to a single number, with no parentheses needed:
  //   [P - 1 | 2, P * 2]   [P...P - 1]   [2 * (P + 1)]
  // Outside a mot, * stays a mot operator (T * 2 is fan-add), so none of
  // these rules are reachable from PriExpr.
  //
  // P * 2 can also be read as a mot expression. stepOrExpr keeps both
  // readings: arithmetic when every name is a single number, the mot
  // expression when a name holds a longer mot, so [(b1 * -2)] still works.
  MotNum
    = MotRange hspaces? "|" hspaces? TimeScale             -- rangeWithTimeMulPipeImplicit
    | MotRange hspaces? "|" hspaces? "/" hspaces? RandNum  -- rangeWithTimeDivPipe
    | MotRange &valueEnd                                   -- rangeNoTimeScale
    | &(MulExpr valueEnd) RefStep &valueEnd                -- stepOrExpr
    | RefStep hspaces? "|" hspaces? TimeScale              -- withTimeMulPipeImplicit
    | RefStep hspaces? "|" hspaces? "*" hspaces? RandNum   -- withTimeMulPipe
    | RefStep hspaces? "|" hspaces? "/" hspaces? RandNum   -- withTimeDivPipe
    | RefStep &valueEnd                                    -- step

  // A lone name is left to refInMot, so [a] still splices the mot a.
  RefStep
    = ~(ident valueEnd) RefArithExpr

  // The range in curlies: two points only.
  RefRange
    = RefRangeEnd rangeOp RefRangeEnd

  // A range inside a mot may chain through more points, and the two forms
  // may mix: [0...2...0] is [0, 1, 2, 1, 0], [0...2..0] is [0, 1, 2, 1].
  // Each point is a target, not a distance. Curly braces keep the
  // two-point RefRange.
  MotRange
    = RefRangeEnd (rangeOp RefRangeEnd)+

  RefRangeEnd
    = RefArithExpr
    | RandNum

  // Identifier used where a number is expected. Must evaluate to one pip.
  NumRef
    = ident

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

Pip
    = Range hspaces? "|" hspaces? TimeScale               -- rangeWithTimeMulPipeImplicit
    | Range hspaces? "|" hspaces? "/" hspaces? RandNum    -- rangeWithTimeDivPipe
    | Range                                                -- rangeNoTimeScale
    | StepValue hspaces? "|" hspaces? TimeScale              -- withTimeMulPipeImplicit
    | StepValue hspaces? "|" hspaces? "*" hspaces? RandNum  -- withTimeMulPipe
    | StepValue hspaces? "|" hspaces? "/" hspaces? RandNum  -- withTimeDivPipe
    | StepValue hspaces? "|"                                  -- withPipeNoTs
    | "|" hspaces? TimeScale                               -- pipeOnlyTs
    | "|" hspaces? "*" hspaces? RandNum                    -- pipeOnlyMul
    | "|" hspaces? "/" hspaces? RandNum                    -- pipeOnlyDiv
    | "|"                                                 -- pipeBare
    | StepValue                                            -- noTimeScale
    | Special hspaces? "|" hspaces? TimeScale             -- specialWithTimeMulPipeImplicit
    | Special hspaces? "|" hspaces? "*" hspaces? RandNum -- specialWithTimeMulPipe
    | Special hspaces? "|" hspaces? "/" hspaces? RandNum -- specialWithTimeDivPipe
    | Special                                              -- special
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

  // Parenthesized arithmetic expressions for use in numeric contexts
  // Require parens to avoid ambiguity with other uses of operators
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

// Curly-of-pips: choose one full pip-like value (number/special/pipe forms/etc.)
CurlyPip
    = "{" ListOf<Pip, ","> "}" seedSuffix?
  Curly
    = "{" CurlyBody "}" seedSuffix?
  CurlyBody
    = ListOf<CurlyEntry, ",">              -- list
  CurlyEntry
    = RefRange  -- range
    | number "/" number  -- frac
    | number  -- num
    | MemberAccess  -- member
    | ident   -- ref

  // _.count is the pip count of the voice a global op is working on, and
  // _.duration its time.
  MemberAccess
    = ident "." memberProp  -- prop
    | "_" "." memberProp    -- placeholder
    | "%" "." memberProp    -- frame   // 12.0: %.duration, the frame duration

  // Only known properties, so x . y stays a tile-add of two mots.
  // count is pips and duration is time (12.0). length is the old name of
  // count, deprecated in 12.0. indexes is the mot 0 to count - 1 (13.0).
  memberProp = ("count" | "duration" | "length" | "indexes") ~(letter | digit | "_")

  // What follows a curly. Lexical, so a seed name must touch its sigil:
  // {0, 1}$ m [1] is a frozen curly, then the mirror operator.
  //   $      frozen: chosen once per run
  //   $name  frozen-seeded: chosen once, from the seed
  //   ?name  seeded: chosen at each evaluation, a sequence set by the seed
  seedSuffix
    = "$" seedChar+  -- frozenSeeded
    | "$"            -- frozen
    | "?" seedChar+  -- seeded
  seedChar = letter | digit | "_"

  TimeScale
    = RandNum "/" RandNum  -- frac
    | RandNum               -- plain

  Special
    = specialChar

  // Special characters only match when NOT followed by alphanumeric
  // This allows identifiers like 'r1', 'rest', 'rhythm' to work
  specialChar
    = "r" ~alnum

  globalPlaceholder = "_" ~(alnum | "_")

  // Key context: X k K. K is c (chromatic), a path of Roman numerals in the
  // figure's own frame and time, as in [I | 4, V | 2, r], or any mot of
  // degrees, as in [0] or [0 | 4, 3 | 4]. A path holds only numerals and
  // rests; anything else is read as a mot. Inside k [...] the numeral words
  // I to VII and i to vii are keys, not names.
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

  // The key context operator letter. Lexical, so "key" stays a name.
  kOp = "k" ~(alnum | "_")
  keyChromatic = "c" ~(alnum | "_")
  keyNumeral = ("b" | "#")? keyRoman ("+" | "-" | "~")? ~(alnum | "_")
  keyRoman = "vii" | "iii" | "ii" | "iv" | "vi" | "v" | "i"
           | "VII" | "III" | "II" | "IV" | "VI" | "V" | "I"

  // The zip operator letter. Lexical, so "zeta" stays a name.
  zipOp = "z" ~(alnum | "_")

  // Pick: X p I takes the pips of X at the indices in I. Lexical, so
  // "pluck", "pip" and "p2" stay names.
  pickOp = "p" ~(alnum | "_")

  // Steps: A s k played A transposed by 0, 1, to k (6.0 to 11). Removed in
  // 12.0: .s and the bracketed A s [k] parse only to give an error that
  // gives the core form, A * [0...k] and A . [[0...k]]. Before 6.0 steps
  // was ->, which between mots now gives an error too. In 12.1 and 12.2 a
  // postfix s filled the leaps of a mot; since 13.0 that is X ..., and
  // X s and X s k parse only to give an error. s stays in opLetter, so
  // that A d s does not read s as the argument of d.
  stepsOp = "s" ~(alnum | "_")
  opLetter = ("a" | "d" | "f" | "j" | "k" | "l" | "m" | "p" | "r" | "s" | "t" | "z") ~(alnum | "_")
  dotStepsOp = ".s" ~(alnum | "_")

  // Jam, tie, and the removed lens, fold and mirror (lens and fold parse only
  // to give an error since 12.0). Lexical like the letters above (9.0):
  // "jam", "lens" and "tie" stay names, and the letter must not touch what
  // follows it.
  jamOp = "j" ~(alnum | "_")
  lensOp = "l" ~(alnum | "_")
  foldOp = "f" ~(alnum | "_")
  tieOp = "t" ~(alnum | "_")
  mirrorOp = "m" ~(alnum | "_")
  dotJamOp = ".j" ~(alnum | "_")
  // d and .d were the 11.1 names of jam (.j). They parse only to give an
  // error that names .j.
  durOp = "d" ~(alnum | "_")
  // Delay and anticipation (12.2): postfix, when no bracket or pipe follows.
  // "X d [..]" and "X d | v" are still the binary durOp error above.
  delayOp = "d" ~(alnum | "_")
  anticOp = "a" ~(alnum | "_")
  dotDurOp = ".d" ~(alnum | "_")
  dotLensOp = ".l" ~(alnum | "_")
  dotTieOp = ".t" ~(alnum | "_")
  dotMirrorOp = ".m" ~(alnum | "_")

  ident = (letter | "_") (alnum | "_")+  -- withChars
        | letter                             -- single


  // A decimal has a digit on both sides of the point (13.0), so 0...5 is
  // 0 ... 5. A leading-dot decimal (.5) parses only to give an error.
  number
    = sign? digit+ ("." digit+)?  -- decimal
    | sign? "." digit+            -- leadingDot

  // Prevent bare number from capturing the start of a range
  PlainNumber
    = number ~ (hspaces? rangeOp)

  // The range operators (13.0). a...b is a, the notes between, b; a..b is
  // only the notes between. Lexical, longest first, so that A...5 is never
  // (A ..) . 5. -> is the old spelling of ...: it still reads as ..., with
  // a warning, in a mot, a curly, a RandNum and a diad. Postfix dots
  // (X ..., X ..) take only dots.
  dots = "..." | ".."
  rangeOp = dots | "->"

  sign = "+" | "-"

  // Index for [@index op value] and [@first...last op value] (lexical rule - no space skipping)
  index = sign? digit+

  // What may follow a value inside a mot
  valueEnd = "," | "]" | "&" | ":"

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

#### Rules since 14.0

The pin of a curly (`PIN_RULES`):

```text
// What follows a curly. Lexical, so a seed name must touch its sigil:
// {0, 1}== m [1] is a frozen curly, then the mirror operator.
//   ==      frozen: chosen once per run
//   ==name  frozen-seeded: chosen once, from the seed
//   ?name   seeded: chosen at each evaluation, a sequence set by the seed
//   $, $name  the pin of 13.0: an error that names ==
seedSuffix
  := "==" seedChar+  -- frozenSeeded
  | "=="             -- frozen
  | "?" seedChar+    -- seeded
  | "$" seedChar*    -- oldPin
```

Rhythm words (`WORD_RULES`, 16.1). They are tried before a name, a rest and a single act. `callWord` refuses `rhythmNameShape` too.

```text
ident
    := ~rhythmNameShape (letter | "_") (alnum | "_")+  -- withChars
    | letter                                           -- single

rhythmWord      = &wordStart wordBeat (~"//" "/" wordBeat?)*
wordStart       = actLetter wordChar      -- letters
                | actLetter "/" wordBeat  -- slash
wordBeat        = wordChar+ ~nameEnd
wordChar        = actLetter | "_"
actLetter       = "x" | "o" | "r"
nameEnd         = alnum | "_"
rhythmNameShape = actLetter wordChar+ ~nameEnd
```

Elision (`ELISION_RULES`, 14.1). Its own level between `,` and `z`. The two comma cases keep the tree of 13.0 for a program with no elision. A call tail does not read `<`.

```text
FollowedByExpr
    := FollowedByExpr "," Elided  -- fbyElided
    | FollowedByExpr "," ZipExpr  -- fby
    | Elided
    | ZipExpr

Elided
    = ZipExpr (elisionOp ZipExpr)+

// A width is digits with no space inside the brackets: <>, <3>, <?>, <3?>.
// A name is the phrase both sides share: <Tail> (14.1). Any other text of
// digits, signs, points, spaces and ? in angle brackets parses only to give
// an error: < 3>, <-1>, <1.5>, <3 ?>. So do <Tail?> and an expression in
// the brackets (<Tail * 2>), which are not supported yet.
elisionOp
    = "<" digit* "?"? ">"                            -- numeric
    | "<" ident ">"                                  -- named
    | "<" ident "?" ">"                              -- namedOptional
    | "<" (hspace | digit | sign | "." | "?" | "/")* ">"  -- malformed
    | "<" (~(">" | nl) any)+ ">"                     -- expression
```

User operators (`CALL_RULES`). The new alternative of `MulExpr` reads a call word after a complete `MulExpr`, and a flat tail after it. The parse action of the call groups the tail by the free holes of each name (`resolveCall` in `src/index.js`), because the grammar cannot know which names take a right operand.

```text
// X name Y, X name: a call. Tried before the 13.0 alternatives, which never
// match a call word, so every program that parses under 13.0 parses the
// same way here. A call word does not touch what stands before it: the
// lexified ~#nameChar is read before any space is skipped, so r_x is never
// the rest r and a call _x, and (A d)nb is not a call.
MulExpr
    += MulExpr ~#nameChar callWord (~#(nameChar callWord) CallItem)*  -- call

// @N name ...: the replace of 13.0 (13.0 tried chain first, but chain
// never matched a name right after the target). Read first, so that a call
// in chain does not take it. @N name word ... is left to chain. The name
// must stand apart from the target: @1hi keeps the reading of 13.0.
AtIndexEntry
    += &(AtTarget #hspaces callWord) ~(AtTarget hspaces? ident callWord) AtTarget hspaces? SingleValue &(atIndexSep | "]")  -- replaceWord

// @N %: the placed voice replaces the target (14.0, in a frame op).
AtIndexEntry
    += AtTarget hspaces? "%" &(atIndexSep | "]")  -- replaceFrame

// One part of the tail of a call. The postfixes come first, with the
// lookaheads of their PostfixExpr forms. An operand is a PriExpr: the
// postfixes after it are parts of their own.
CallItem
    = "/"                                   -- subdivide
    | tieOp                                 -- tie
    | dots ~RandNum                         -- dotsPost
    | delayOp ~("[" | "|") PostfixArg       -- delayArg
    | delayOp ~("[" | "|")                  -- delayBare
    | anticOp ~"[" PostfixArg               -- anticArg
    | anticOp ~"["                          -- anticBare
    | ":" "|" (TimeScale | NumRef)          -- fill
    | ":" RandNum                           -- repeatRand
    | ":" NumRef                            -- repeatName
    | ":" "%"                               -- fillFrame
    | "\\" RandNum                          -- dropRand
    | binOp PostfixExpr                     -- bin
    | kOp KeySpec                           -- key
    | ~callOpLetter &(ident "." memberProp) PriExpr  -- propOperand
    | callWord                              -- word
    | ~callOpLetter ~zipOp PriExpr          -- operand
    | letter ~(alnum | "_") &("," | ")" | "]" | nl | end)  -- letterOperand

// The binary operators of MulExpr, longest first.
binOp
    = ".*" | ".^" | dotStepsOp | ".->" | dotJamOp | dotDurOp | dotMirrorOp | dotLensOp | dotTieOp | ".,"
    | stepsOp | "->" | jamOp | durOp | mirrorOp | lensOp | foldOp | pickOp
    | "*" | "^" | ".~" | "." | "~" | "@" | ">" | "||"

// A name of two or more characters in the place of an operator. Single
// letters stay with the built-in operators. A property read (food.count)
// is read as an operand before a name is read as a call word.
callWord = (letter | "_") (alnum | "_")+

// The operator letters that cannot be an operand in a call tail. The rest
// r can.
callOpLetter = ("a" | "d" | "f" | "j" | "k" | "l" | "m" | "p" | "s" | "t" | "z") ~(alnum | "_")

// $ (14.0): the right hole. It stands where an operand can, and, in a mot,
// where a name can ([0...$ - 1], [$], {0, $}, $.count). Right after a
// curly, $ is the old pin (see seedSuffix in CruxPins).
PriExpr
    += "$" ~("." memberProp)  -- dollar

MemberAccess
    += "$" "." memberProp  -- dollar

NumRef
    := ident | "$"

RefStep
    := ~((ident | "$") valueEnd) RefArithExpr

// A call in a mot stands in parentheses: [(A win 2), 9]. bareCall parses
// only to give the error that says so. Its lookahead reads only a name or
// a number and a word, so it costs little on the values 13.0 reads.
SingleValue
    := &((ident | number) callWord) MulExpr          -- bareCall
    | SingleValue hspaces? "&" ~"&" hspaces? DiadValue  -- diad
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
    | (ident | "$") hspaces? "*" hspaces? MotLiteral      -- inlineMulRefMot
    | "(" Expr ")"                                -- exprInMot
    | (ident | "$")                                   -- refInMot

DiadValue
    := Pip
    | Range
    | Curly
    | CurlyPip
    | (ident | "$")                           -- refInDiad
    | "(" Expr ")"                            -- exprInDiad

CurlyEntry
    := RefRange  -- range
    | number "/" number  -- frac
    | number  -- num
    | MemberAccess  -- member
    | (ident | "$")   -- ref

nameChar = alnum | "_"
```

### Implementation notes

- `*` and `^` iterate the right mot's values; a negative timeScale on the right reverses the left mot for that right value.
- `.` tiles the right mot against the left; nested mots in RHS can subdivide the corresponding LHS pip.
- Choices are resolved at evaluation time; ranges expand to integer pips before further processing.
- The string form shows decimal time scales (fractions are normalized).
- Only `r` is supported as a special character (rest). The `?` pip (a random step from -7 to 7) was removed in 3.0.0. Write `{-7...7}` instead.
- All binary operators are left-associative.
- Whitespace (spaces and tabs) is allowed around operators for readability but is not required.


