# Crux: a guide for agents

One file with what an agent needs to read, write and check Crux. It is
self-contained: copy it into any project that uses Crux.

- Part 1 is the language. It is the same everywhere.
- Part 2 is what a host does with the result. Pitch, tempo and sound are the
  host's job, not the language's.
- Parts 3 and 4 are the two hosts that exist: Golden (web) and Wad (macOS).
- Part 5 is how to work: transcribing, reducing, verifying, scoring.

Full grammar: `GRAMMAR.md` in the Crux repo (github.com/animist-os/crux).
Every example below was run through the interpreter on 2026-11-16. The
examples for Crux 12.0 (fill, the frame, `.count` and `.duration`) were run on
2026-12-10, and the examples for Crux 13.0 (ranges with `...` and `..`,
postfix dots, `.indexes`) on 2026-12-11. The examples for Crux 14.0 (user
operators, `%` in any operand position, the pin `==`) were run on
2026-12-11, against the source in the working tree. The examples for elision
(14.1) and libraries (14.2, 15.1) were run on 2026-12-15, with Crux 15.1.

## 1. The language

### 1.1 Vocabulary

| Word | Meaning |
|---|---|
| **pip** | One event: a `step` (a number), a `timeScale` (a duration factor, default 1) and an optional tag. |
| **mot** | An ordered list of pips, played one after another. Every expression evaluates to a mot. |
| **section** | One voice. Sections are separated by `!` and play together. |
| **program** | Definitions plus one or more sections. Its value is one mot per section. |
| **fan** | An operator that applies the left mot once per right value and concatenates. Lengths multiply. |
| **cog** | An operator that pairs positions. The right side cycles. The length stays that of the left side. |
| **frame** | The one span of time that all voices share (12.0). `%.duration` is its length. `%` stands for each voice in it. |
| **voice placeholder** | `_`: each voice's content, in a `_` op. Before 12.0 it was called the global placeholder. |
| **hole** | `_` (left), `$` (right) or `%` (the frame) in a definition. A hole that nothing in the expression fills is free (14.0). |
| **open name** | A name whose definition has a free hole. The 10.2 word was "deferred" (14.0). |
| **user operator** | An open name with a free `_`, called after its left operand: `run win 3` (14.0). |
| **library** | A Crux file of definitions that a program loads with `// #import name` (14.2). |

A step is a relative pitch position, usually a scale degree. Crux does not know
what key or scale it is in. A timeScale is relative too: 1 is whatever unit
the host sets.

### 1.2 Syntax rules that cause most errors

- **One statement per line.** An expression cannot continue on the next line.
  For a long voice, define parts on separate lines and join them:
  `r1, r2, r3`.
- **`;` also ends a statement, even inside a `//` comment.** `[0, 1] // a; [9]`
  evaluates to `[9]`. Never put `;` in a comment.
- **Comments** start with `//` and run to the end of the line (or to a `;`).
- **`!` or `!N` stands alone on its line** (12.0). Only a comment can share
  the line: `!8 // enters late`. `[0, 1] ! [2]` and `!8 [4, 5]` are parse
  errors. A `;` ends a line, so `[0, 1]; !8; [4, 5]` is legal.
- **Concatenation needs a comma.** `[0, 1], [2]`. Two mots side by side with a
  space is a syntax error.
- **`[1/4]` is a step of one quarter, not a duration.** A duration needs a
  pipe: `[1 | 1/4]` or `[1 | /4]`.
- **The value of a section is its last expression statement.** Earlier
  expression statements are discarded.
- **Names**: a single letter, or a letter or `_` followed by letters, digits or
  `_`. A bare `_` is reserved. An unknown name is an error. The letters
  `a d k p t z` are also operators, `f j l m s` were operators (they still parse,
  to give an error that names the form to write), and `r` is the rest, so
  prefer upper-case or longer names. An assignment to `r` gives a warning:
  `r` in a mot stays the rest. So does an assignment to `count`, `duration`,
  `length` or `indexes`, the property names. An assignment to an operator
  letter gives no warning (15.2). An operator letter must not touch what follows it:
  `B p 3`, not `B p3`.
- **Parenthesise operator expressions inside a concatenation**:
  `A, (B * [2]), C`.
- **A decimal needs a digit before the point** (13.0): `0.5`, not `.5`.

### 1.3 Pips and mots

```
[0, 1, 2]              three pips, timeScale 1 each
[0 | 2, 1 | 1/2]       timeScales 2 and 0.5
[0 | /4]               timeScale 1/4
r   r | 2   r_         a rest; a rest of length 2; the same as a rhythm (16.0: not inside a mot)
[0...3]                range: [0, 1, 2, 3]
[0..3]                 the notes between 0 and 3: [1, 2]
[0...2...0]            chained range: [0, 1, 2, 1, 0]
[0: 3, 1]              repeat a value inside a mot: [0, 0, 0, 1]
[0 & 4, 2]             diad: steps 0 and 4 sound together, then 2
[0 & 4 | 2]            a diad of duration 2 (the same as [0 | 2 & 4])
[7/2]                  fractional step 3.5 (see half steps, 2.3)
[{0, 2, 5}]            random choice;  [{1...6}] random integer
[{0, 2, 5}?beef]       seeded: chosen at each use, the same sequence every run
[{0, 2, 5}==]          frozen: chosen once per run (14.0; it was {0, 2, 5}$)
[{0, 2, 5}==beef]      frozen-seeded: the same choice every time (see 1.7)
[[0, 1, 2]]/           nested mot, subdivided: three pips of 1/3
```

### 1.4 Programs, definitions, voices

```
A = [0, 2]             locked: substituted where A is used, same choices at each use
B ?= [{0, 5}, 1]       unlocked: substituted, each use of B chooses again

A * [0, 1]             voice 1  → [0, 2, 1, 3]
!2                     next voice enters at time 2 (a leading rest)
A                      voice 2  → [r | 2, 0, 2]
```

- `!` alone starts a voice at time 0. `!N` starts it at absolute time N.
- `A := expr` (evaluate once, store the mot) still works but is deprecated.
  Write `A = expr`.
- A name used in its own definition means its earlier value:
  `A = [0, 1]` then `A = A * [1, 0]` gives `[1, 2, 0, 1]`.
- Definitions are shared by all sections.
- `_`, the voice placeholder, means "each voice's content". A statement that
  contains `_` is a `_` op. It runs on every voice after evaluation and adds
  no voice: `_ . [10]` transposes all voices by 10. Write `_ t`, not `_t`.
  Before 12.0 these were the "global placeholder" and the "global op". They
  were never global: a `_` op works on each voice alone.
- A `_` op runs once per voice, with `_` bound to that voice. `_.count`
  is that voice's pip count and `_.duration` its time. An assignment that uses
  `_` (or a name defined with `_`) is deferred: it adds no voice and is worked
  out per voice when a `_` op uses it: `starts = [0..._.count - 3]`, then
  `_ p starts`.
- A voice is the value of its last line, and an assignment counts. Put
  definitions above a voice's expression, not after it. There is no warning
  for this (15.2).

The frame (12.0). `%` is the frame: each voice after it is placed in one
span of time that all voices share. Full rules: "The frame" in `GRAMMAR.md`.

```
%.duration = 16        declare the frame duration, above the first expression
[0, 2, 4] : %          fill to the frame: [0, 2, 4] five times, then 0
!8
[7, 6]                 voice 2: [r | 8, 7, 6, r | 6], placed in the frame
```

- `%.duration = N` declares the frame duration. N is a number, a fraction or
  arithmetic on numbers, above 0. One per program, above the first expression.
- With no declaration the frame duration is the host's (1.7), else the end
  of the longest voice after the `_` ops, offset included.
- `%.duration` reads it. A read in a voice or a `_` op needs a declared or
  host duration. Without one it is an error. So is `%.count`.
- The frame is in use when the program declares it or has a frame op. Then
  every voice is placed: its offset becomes a leading rest, a short voice gets
  a rest at its end, and a long voice is cut, with a `voice-cut` warning.
  A placed pip holds its time as a positive timeScale.
- A frame op is a statement with a free `%`: `% * [3, 0]`. It runs on each
  placed voice after placement, in the order written. Since 14.0 `%` can
  stand where any operand can, also on the right (`%, % * 2`, `[0, 7] * %`)
  and in a definition (`A = % * [3, 0]`, then the statement `A`). Before
  14.0 it was the leftmost operand only.
- On the left of an operator, only `*`, `^`, `>`, `k`, `,` and the postfix
  `:`, `: |`, `: %`, `/` and `t` can work on `%`, so that the voices keep one
  length. Steps and fold are `*` forms, so `% * [0...2]` and
  `(%) rev` work. The check follows the placed voice through names
  and calls: `% win 2` is refused at the `p` in the body of `win`, and the
  error names the call. On the right, `%` is the pattern, pad rests
  included, so `[7, 9] p %` gives each voice its own notes.
- The rest of the frame op makes its random choices once for all voices.
- A free `_` and a free `%` do not share a statement. Every `_` op is
  written above the frame ops.

```
[0, 1, 2, 3]
!8
[4, 5]
!
% * [3, 0]             frame 10 from voice 2. Voice 2 enters at 8 and at 18
                       → [3, 4, 5, 6, r | 6, 0, 1, 2, 3, r | 6] and
                          [r | 8, 7, 8, r | 8, 4, 5], 20 long
```

The same program with `_ * [3, 0]` in the last line has no `%`. It runs as
before 12.0: `[3, 4, 5, 6, 0, 1, 2, 3]` and `[r | 8, 7, 8, 4, 5]`, not padded.

User operators (14.0). A definition can leave holes: `_` is the left hole
and `$` the right hole. A name with holes is called after its left operand,
and before its right operand if it has `$`. Full rules: "User operators" in
`GRAMMAR.md`.

```
win = _ p ([0...$ - 1] * [0..._.count - $])
run = [0...5]
run win 3              → [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]
(B * A) win 2          the left side is any expression
_ win 3                a _ op: the windows of every voice
win3 = _ win 3         free _ only: postfix. [0...5] win3 is run win 3
nb = _ * [0, 1, 0]     postfix: [0, 2] nb → [0, 2, 1, 3, 0, 2]
R @ [@1 nb]            a call in an @ entry: R @ [@1 * [0, 1, 0]]
```

- Free holes decide everything. A hole written in an expression is free. A
  name used as an operand adds the free holes of its definition. A call
  fills the `_` and `$` of its name. A name with a free hole is open: it is
  not evaluated at its statement and adds no voice.
- Binary: the name has a free `_` and a free `$` (`X win 3`). Postfix: a free
  `_` and no free `$` (`X nb`). A name with `$` and no `_` is a helper: it
  cannot be called, but a definition can use it, and it reads the holes of
  the call. `size = $ p [0]`, `reps = $ p [1]`, then
  `winr = _ p (([0...size - 1] : reps) * [0..._.count - size])` and
  `run winr [3, 2]` plays each window of 3 twice.
- The phase of a statement comes from its free holes. A free `_` makes a
  `_` op, a free `%` a frame op, no free hole a voice. So `w = _ * [0, 7]`
  then `w` alone is a `_` op. A free `$` in a statement is an error.
- An operand keeps its nesting (`shape = _ . $` is the written dot), and
  `_.count`, `_.duration`, `_.indexes`, `$.count`, `$.duration` and
  `$.indexes` measure it. It reads the holes of the place where it is
  written, not those of the body.
- `$` in a mot stands where a name can: `[0...$ - 1]`, `[$ * 2]`, `[$]`. An
  operand of one pip reads as a number there.
- Choices: with `=` every call replays the same choices, with `?=` every
  call chooses again. An operand chooses once for its call:
  `twice = _, _` then `[{0...9}] twice` plays one note twice.
- Rules that cause errors. The name has two or more characters. A space
  stands before it: `[1] nb`, not `[1]nb`. Inside a mot a call stands in
  parentheses: `[(A win 2), 9]`. After `d` and `a` a name is their
  argument, so write `(A d) nb`. A call binds as a binary operator, left to
  right: `A nb win 3` is `(A nb) win 3`, `A win 3 * B` is `(A win 3) * B`.
- The parser fixes the shape and the holes of each call where it is
  written. A later definition with another shape is an error at the call.
  An error in a body names each call it passed through.
- No recursion, no conditions, no loops, no operands past the left and the
  right.

Breaks in 14.0, each with a rewrite that keeps the notes:

- The pin of a curly is `==`. `{0, 1}$beef` is an error: write
  `{0, 1}==beef`. A seeded draw depends on its place in the source, and `==`
  is one character longer, so a seeded curly after a rewritten pin can draw
  a different (fixed) value.
- An open name in an `@` entry is a call. With `keep = _`, write
  `@1 [keep]` for the 13.0 `@1 keep` (the voice in the place of the pip).
- A statement that uses a name with a free `_` is a `_` op, also when `_`
  is not written in it. With `nb = _`, the line `[9] @ [@9 * nb]` was a
  voice in 13.0 and is a `_` op now.
- `tools/migrate-user-operators.js` rewrites 13.0 programs and checks the
  pips under four seeds against the 13.0 bundle.

Libraries (14.2). A library is a Crux file of definitions and comments. A
program loads it with `// #import name`, alone on its line, and then uses
its names as its own. Full rules: `docs/user-libraries.md`.

```
// #import ornaments.crux
theme = [0, 2, 4, 5]
theme au               → [1 | /2, 0 | /2, 3 | /2, 2 | /2, 5 | /2, 4 | /2, 6 | /2, 5 | /2]
```

- The bundles include three libraries. `rhythm.crux` (15.9) has `hold`, `lean`, `fold` and `retime`. `ornaments.crux` has `au`, `al`,
  `mordent_upper`, `mordent_lower`, `turn`, `turn_inverted` and `trill`, and
  since 15.2 `mu`, `ml`, `grace_upper`, `grace_lower`, `slide`, `turn_after`,
  `trill_upper`, `trill_turn` and `trills` (with a count: `X trills 4`).
  `minimalist.crux` (15.1) has `lens`, `lens_wrap`, `phase`, `pendulum`,
  `grow`, `shed`, `build` and `thin`. `cell lens 2` plays the windows of 2
  pips, `cell lens -2` plays them from the other end, and `cell phase 2`
  plays each rotation twice.
- A library holds only definitions and comments. A voice, a `!` line or a
  frame declaration in it is an error. A library can import other
  libraries. A later library can redefine a name, and the program has the
  last word.
- The grammar reads the line as a comment, so `crux_interp` alone does not
  know the names of the library: a call such as `theme au` is then a parse
  error. A host resolves the imports first (1.7):
  `golden.crux_imports(source, libraries)` gives the `seedEnv`. From Node,
  `node tools/run.js file.crux` does it. Golden and Cruxer read the
  libraries from the program library, by name.

### 1.5 Operators

Postfix operators bind tightest, then binary operators (all left-associative),
then `z`, then elision (`<>`), then `,`, then assignment. When in doubt, add
parentheses.

| Operator | Example | Result |
|---|---|---|
| `,` concatenate | `[0, 1], [2 \| 1/2], r` | `[0, 1, 2 \| 1/2, r]` |
| `<>` elide one shared pip | `[0, 1, 2] <> [2, 1, 0]` | `[0, 1, 2, 1, 0]` |
| `<n>` elide n shared pips | `[0, 1, 2] <2> [1, 2, 3]` | `[0, 1, 2, 3]` |
| `<?>`, `<n?>` elide, or concatenate on a miss | `[0, 1] <?> [3, 2]` | `[0, 1, 3, 2]` |
| `<T>` elide a named phrase (14.1) | `T = [1, 2]` then `[0, 1, 2] <T> [1, 2, 3]` | `[0, 1, 2, 3]` |
| `: N` repeat | `[0, 1, 2] : 2` | `[0, 1, 2, 0, 1, 2]` |
| `: name` repeat | `n = 2` then `[0, 1] : n` | `[0, 1, 0, 1]` |
| `: \| T` fill a time | `[0, 2, 4] : \| 8` | `[0, 2, 4, 0, 2, 4, 0, 2]` |
| `: \| T` cut at a time | `[0 \| 2, 1 \| 2] : \| 3` | `[0 \| 2, 1]` |
| `: %` fill the frame | `%.duration = 5` then `[0, 1] : %` | `[0, 1, 0, 1, 0]` |
| `*` fan add (transpose) | `[0, 1, 2] * [0, 3]` | `[0, 1, 2, 3, 4, 5]` |
| `rev` (reverse; a negative timeScale before 16.0) | `[0, 1, 2] rev` | `[2, 1, 0]` |
| `*` with a timeScale (stretch) | `[0, 1, 2] * [0 \| 2]` | `[0 \| 2, 1 \| 2, 2 \| 2]` |
| `^` fan multiply steps | `[0, 1, 2] ^ [2]` | `[0, 2, 4]` |
| `.` cog add | `[0, 1, 2, 3] . [10, 20]` | `[10, 21, 12, 23]` |
| `^ [-1]` inversion | `[0, 2, 4] ^ [-1]` | `[0, -2, -4]` |
| inversion about a step | `[0, 2, 4] ^ [-1] * [4]` | `[4, 2, 0]` |
| `\|\|` scale all durations | `[0, 1, 2] \|\| [1/2]` | three pips of 1/2 |
| `>` delay / trim | `[0, 1, 2] > [1]` | `[r, 0, 1, 2]` |
| `~` rotate | `[0, 1, 2, 3] ~ [1]` | `[1, 2, 3, 0]` |
| `\ N` drop from the end | `[0, 1, 2, 3] \ 1` | `[0, 1, 2]` |
| `\ -N` drop from the start | `[0, 1, 2, 3] \ -1` | `[1, 2, 3]` |
| `p` pick by index | `[5, 6, 7, 8] p [3, 0, -2]` | `[8, 5, 7]` |
| steps: `*` with a range (k is a distance) | `[0, 3] * [0...2]` | `[0, 3, 1, 4, 2, 5]` |
| steps per pip: a nested range | `[0, 3] . [[0...2]]` | `[0, 1, 2, 3, 4, 5]` |
| fold (palindrome) | `A, A rev` with `A = [0, 1, 2]` | `[0, 1, 2, 2, 1, 0]` |
| windows of 3 (N a name) | `N p ([0...2] * [0...N.count - 3])` | with `N = [0...5]`: `[0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]` |
| windows, as a user operator (14.0) | `win = _ p ([0...$ - 1] * [0..._.count - $])` then `N win 3` | the same |
| `.` with a rhythm (apply a rhythm) | `[0, 1, 2, 3] . <x, x \| /2>` | `[0, 1 \| 1/2, 2, 3 \| 1/2]` |
| the rhythm of another mot | `[0, 2, 4] . ([7 \| 2, 5 \| /2]).acts` | `[0 \| 2, 2 \| 1/2, 4 \| 2]` |
| `* [\| k]` scale durations | `[0 \| 2, 1] * [\| 3]` | `[0 \| 6, 1 \| 3]` |
| `@` edit at an index | `[0...5] @ [@2 * -7]` | `[0, 1, -5, 3, 4, 5]` |
| `@` replace one pip | `[0 \| 2, 1] @ [@0 7 \| 2]` | `[7 \| 2, 1]` |
| `@` set one duration | `[0...3] @ [@-1 x___]` | `[0, 1, 2, 3 \| 4]` |
| `@` a range of pips | `[0, 1, 2, 3] @ [@1...2 ^ -1]` | `[0, -1, -2, 3]` |
| `@` the pips between two indices | `[0, 1, 2, 3] @ [@0..-1 * 7]` | `[0, 8, 9, 3]` |
| `t` tie equal neighbours | `[0, 0, 1]t` | `[0 \| 2, 1]` |
| `...` fill leaps with steps | `[0, 1, 4, 3] ...` | `[0, 1, 2, 3, 4, 3]` |
| `..` only the notes between | `[0, 4, 1] ..` | `[1, 2, 3, 3, 2]` |
| steps of k, stop short | `([1, 4] ^ 1/2) ... ^ 2` | `[1, 3, 4]` |
| `@` fill one leap | `[0, 1, 4, 3] @ [@1...2 ...]` | `[0, 1, 2, 3, 4, 3]` |
| `d` delay (suspension) | `[0, 1, 2, 3] @ [@0...1 d]` | `[0 \| 3/2, 1 \| /2, 2, 3]` |
| `a` anticipation | `[0, 1, 2, 3] @ [@0...1 a 2]` | `[0 \| /4, 1 \| 7/4, 2, 3]` |
| `/` subdivide | `[[0, 1, 2]]/` | three pips of 1/3 |

Also available, see `GRAMMAR.md`: `.^`, `.,`,
`.~`, `z` (zip, `A z B z C`; it binds looser than the other binary operators,
so `A * 2 z B * 3` needs no parentheses. Postfix `(A, B)z` was removed in 10.0).

Facts worth remembering:

- Elision: `A <> B` plays A, then B without the pips it shares with the end
  of A. A strict join (`<>`, `<n>`) whose pips differ stops the run with an
  error at the operator. It names the first pair that differs, with indices
  from 0. The optional forms (`<?>`, `<n?>`) play `A, B` then. Each side is
  evaluated once, so a miss never draws again. The same pip: step, diad
  steps, tag, time (same sign, within the tolerance) and key, by sound: the
  same pitches under every home scale. A numeral compares its degree after
  transposition (mod 7), alter, mode and `~`. A degree (`k [3]`) compares its
  degree after transposition (mod 7). `k c` compares its anchor. A degree and
  a numeral always differ, because the home scale decides whether `k [0]`
  sounds as `k [I]`. Two rests of the same time are the same pip, whatever
  their keys.
- Named elision (14.1): `A <Tail> B` shares the pips of `Tail`. Both sides
  must be `Tail` there, so a phrase with the wrong pitches fails even when
  the sides agree. `Tail` is a closed name for a nonempty mot, or a number
  (one pip). It runs once, after both sides, as a reference there would.
  `<Tail?>` and expressions in the brackets are errors for now. A width is one exact test:
  `[0, 1, 2] <2?> [2, 3]` is `[0, 1, 2, 2, 3]`. It refuses the frame. To
  make a random peak always join, give both phrases one locked name:
  `Peak = {4,5}`, `A = [0...Peak]`, `B = [Peak...0]`, `A <> B`.
- Fill (12.0): `X : | T` repeats X until the result lasts exactly T, and
  shortens the pip that crosses the end. `X : 3` is a count, `X : | 3` a
  time. T is a number, a fraction, a property read, arithmetic in
  parentheses, a curly or a name. X is evaluated once for each pass, so a
  curly chooses again in each pass. `X : A.duration`, with no pipe, is a
  count and gives a `count-from-duration` warning.
- Properties (12.0): `A.count` is the number of pips in A, and `A.duration`
  its time, the sum of its timeScales.
  `[A.count, A.duration]` with `A = [0 | 2, 1 | 3]` gives `[2, 5]`. They
  stand wherever a number can. `X.count` and `X.duration` are always property
  reads. `.length` is the old name of `.count`: it still runs, with a
  `deprecated-property` warning. `tools/migrate-length.js` rewrites it.
- `A.indexes` (13.0) is the mot of the indices of A, from 0 to
  `A.count - 1`, and `[]` for an empty mot: `A p A.indexes` is A. Where one
  number is needed it must have one pip. Write it in place of
  `[0...A.count - 1]`, which gives `[0, -1]` for an empty mot.

- With `*` and `.`, steps add and timeScales multiply. `A * [3]` is "A a
  fourth higher" in a seven-note scale. `A * [0, -1, -2]` is a falling sequence.
- Inversion is `A ^ [-1]`, then transpose: `(A ^ [-1]) * [4]`. `A ^ [-1] * [2c]`
  is A upside down about step c. `m` (mirror) was removed in 7.0.0; it is an
  error, and `tools/migrate-mirror.js` rewrites old programs.
- A slice is two drops: `(A \ -a) \ b` keeps A without its first a and last
  b pips. `toon \ -4` is toon without its first four pips. Pick does the same
  by index: `toon p [4...7]`. It also takes every other pip (`[0, 2, 4]`),
  reverses (`A p [-1...-8]` for 8 pips) and reorders. An index outside A is
  skipped, a rest in the index mot is a rest. To remove pips in the middle,
  use `@` (`A @ [@2...3 * []]`), or define the fragment by itself.
- A rhythm can be kept apart from pitches: `R = T ^ [0]` gives T's durations
  on step 0, and `[5, 6, 7] . R` puts new pitches on that rhythm.
- `@` edits pips in place. Each entry is `@index`, `@first...last` (both
  ends included) or `@first..last` (only the pips strictly between), then one
  or more operators with their arguments: `X @ [@1 * -3, @4...6 ^ -1 * 4, @-1 x_]`.
  The target (one pip, or the pips of the range) is a mot, and the operators
  apply to it as anywhere else, left to right. An argument with more than one
  value needs brackets: `@1 * [3] * [| 2]`. Indices are positions in the original
  mot, negative from the end; a range is cut at the ends of the mot, and an
  entry outside the mot is skipped. Two entries that share a pip are an error.
  A `..` entry that selects no pip is skipped with an
  `empty-between-selection` warning. Before 13.0 `@1..2` was the inclusive
  range: an old `@1..2` now selects nothing, and an old `@1..3` only pip 2.
  An entry with no operator replaces its target with the value (since
  11.1.0): `@3 7` is a pip of duration 1 (the whole pip is replaced), `@3 7 | 2`
  keeps a duration of 2, `@2 [5, 4]` puts two pips in the place of one,
  `@1...3 [7 | 3]` one pip in the place of three, `@4 []` removes the pip.
  Since 12.1.0 a postfix may follow the target directly and applies to it:
  `@1...2 ...` fills the leap between pips 1 and 2, `@1 t * 2`.
- Ranges (13.0): `a...b` is a, the notes between, and b. `a..b` is only the
  notes between. The notes between start at a and step by 1 toward b; a
  `...` range gives b only when the count lands on it (`[0...11/3]` is
  `[0, 1, 2, 3]`). Chains mix the two forms: `[0...2..0]` is `[0, 1, 2, 1]`.
  An end is a number, arithmetic on numbers and on names bound to one number
  (`[P...P + 2]`), a property or a curly. `|` may not touch a range: write
  `[0...3] * [0 | 2]` for every pip, or `[0 | 2, 0..3, 3 | 2]` for the ends.
  In a curly the ends are whole numbers: `{0...7}` picks from 0 to 7, and
  `{0..7}` from 1 to 6. Outside a mot a range needs number or curly ends:
  `0...3` is a mot, `A...5` is an error (write `[A...5]`).
- Postfix dots (13.0) are the same forms on a mot that exists. `X ...` fills
  each leap between neighbouring pips with steps of 1 toward the right pip.
  `X ..` gives only those steps, without the pips of X. Time is not divided:
  each new pip copies the duration and key of the pip on its left, so the
  mot gets longer. Rests are not filled across; new pips have no diad. It is
  the passing-tone elaboration, as `@i * [0, 1, 0]` is the neighbour. A step
  size is not an argument: `([1, 4] ^ 1/2) ... ^ 2` gives steps of 2. Inside
  a mot postfix dots need parentheses (`[(A ...), 3]`). `% ...` is an error.
- `d` and `a` (postfix delay and anticipation, 12.2.0) move every boundary
  between neighbouring pips and keep the total time. `X d n`: each boundary
  moves later, and the pip after it keeps 2^-n of its time. `X a n`: each
  boundary moves earlier, and the pip before it keeps 2^-n of its time. n
  defaults to 1; 0 changes nothing. In `@` the target must be a range, since
  the operator sees only its target: `@0...1 d` delays pip 1 (`@1 d` is an
  error that says so). `X d [..]` is still the 11.1 jam error.
- `t` (tie) is a postfix: `X t` joins neighbouring pips with the same step.
  `.t`, the cog tie, was removed in 15.0 and is an error.
- `.j` (jam) was removed in 16.0, with the negative timescale and the rest
  inside a mot. Each is an error that names the form to write. Join a rhythm:
  `melody . figure.acts` gives the melody the rhythm of the figure, and
  `X . x_` sets every duration of a pitch mot. See 1.5a.
- Since 12.0.0, `j` (the old fan jam), `d` and `.d` (the 11.1 names of jam)
  are parse errors. `||` is deprecated: it
  runs, with a warning. Do not write it. `tools/migrate-rhythm.js` rewrites
  programs from before 16.0 and keeps a rewrite only when the pips stay the same.
- Since 12.0.0, the old steps (`X s [k]`, `.s`), fold (`f`) and lens (`l`,
  `.l`) are parse errors that give the form to write: `X * [0...k]`, `X . [[0...k]]`,
  `X, X rev * [k]`, and `N p ([0...k - 1] * [0...N.count - k])` for the
  windows of a name N. `f` and `l` dropped diads; the core forms keep them.
  `tools/migrate-steps-fold-lens.js` rewrites old programs and reports any
  change in the notes.
- Always write inclusive ranges with three dots, as in `[0...4]`.
  Use `X * [0...4]` to transpose X through those five steps.
  Postfix `X s` and `X s k` (12.1, 12.2) are errors that name `X ...` and
  `(X ^ 1/k) ... ^ k`. `.5` is an error that names `0.5`.
  `tools/migrate-range.js` rewrites 12.2 programs and keeps a rewrite only
  when the pips stay the same.

### 1.5a Rhythm mots (15.4 to 16.1)

A rhythm is written as a word, or in angle brackets, and joined to pitches. Use it for every new program. `.j`, a negative timescale and a rest inside a pitch mot were removed in 16.0: each is an error that names the new form. Full rules: `GRAMMAR.md`, *Rhythm mots*.

A word (16.1) is the short spelling. `x`, `o` and `r` are acts, `_` holds the act before it for one more place, and `/` closes a beat, whose places share one unit.

```
xoox            <x, o, o, x>
x__o            <x | 3, o>
x__x/           <x | 3/4, x | /4>                  one beat
x__x/xxx/x      <x | 3/4, x | /4, x | /3, x | /3, x | /3, x>
x/_x/           <x | 3/2, x | /2>                  a hold over the beat
xx/xx/          2 units.  (xx/xx)/ or xx/xx / is 1 unit
```

- A word has two or more places and no spaces. It cannot be a name: `xoox = [1]` is an error, and so is `Xoox = [1]` (reserved). `x`, `o` and one-act rhythms stay `x`, `o` and `<x>`.
- Use brackets for a timescale that is a name (`<x | n>`), a long rest (`<r | 40>`) and a rhythm such as `<x, o, o, x | 8>`. A word can stand inside them: `<xoo, x | 8>`.
- Inside a pitch mot, `[x/o]` divides two names, and a word is an error.

The rules are the same for both spellings.

```
[4, 2] . xoox                      → [4, 4, 4, 2]
[4, 2] . <x, o, o, x | 8>          → [4, 4, 4, 2 | 8]      x: next pitch, o: again, r: rest
[0, 1, 2] . xoox                   → 0001 222              the rhythm repeats over the pitches
xoox . [0, 1, 2]                   → 0001                  the rhythm plays once
xoox * [0, 1, 2]                   → 0001 1112 222         the fan
[0...3] . xx/x                     → a pair in one unit, then one
[[1, 0]/, 0] . x_o_x               → [1, 0, 0 | 2, 0]      one x plays the ornament
T = [4, 2] . xoox_______
T.pips                             → [4, 2]
T.acts                             → <x, o, o, x | 8>
(T.pips . [0, 1]) . T.acts         → [4, 4, 4, 3 | 8]      change the pitches, keep the rhythm
T.pips . (T.acts . x_)             → the same attacks, twice as long
T rev                              → [2 | 8, 4, 4, 4]      backward
T unpack                           → pips [4, 4, 4, 2], acts <x, x, x, x | 8>
T @ [@-1 x___]                     → a new act on the last pitch
T @ [@-1 7]                        → a new pitch; the length stays
xoox . x__x                        → x__oo__x              timescales multiply
```

- The result of a join is a bon. It takes no second rhythm: change it through `.pips` and `.acts`.
- `X.pips` and `X.acts` take no space around the point. For an expression write `(X).pips`.
- A rhythm alone is silent. A rest goes in a rhythm (`xr`), or stands alone (`r`, `r | 4`).
- After a user operator a bracket rhythm goes in parentheses: `K retime (<x | 2>)`. A word does not need them: `K retime x_`.
- `rev` and `unpack` are words of the language. `hold`, `lean`, `fold` and `retime` are in `rhythm.crux`.
- `@i 7` keeps the length of the note since 15.6. To set both halves: `@i ([7] . <x>)`.

### 1.6 Directives

A line `// #name value` is a comment to Crux. The language does not read it.
The one exception is `// #import name` (14.2): `golden.crux_imports` and the
Node tools read it, to load a library (1.4).

Directives are a convention of the hosts. They are not part of Crux. The hosts
today are Golden and Wad, and the convention is still changing. The current
forms, with examples, are in the disrupterbox repo:
`modules/golden/crux_directives.js` and its tests,
`modules/golden/crux_directives.test.js`. Ask Andy about anything they do not
cover.

Before 11.0.0 the interpreter returned `directives`, `routing` and `samplers`
from these lines. It does not now. A host reads the lines itself. To tell
which section a line is in, it uses `section_ranges` (1.7).

The fold (1.8) does not read comments either. Its themes and core are the
options `themes` and `core`. Golden reads them from `// #theme A B` and
`// #core a nugb / nug` and passes them. In 1.8, "`#core`" means the core
given this way.

### 1.7 Calling the interpreter

```js
const golden = require('./dist/crux.cjs');      // needs ohm-js
const result = golden.crux_interp(source);
```

`result.sections[i].values` is the list of pips of voice i. Each pip has
`step`, `timeScale`, `tag` (`'r'` for a rest, else null), `diad` (extra steps
or null) and `sourcePos`. A syntax error throws with "Line L, col C".

The result also has `section_ranges`, one entry per section of the source, in
order: `{ start, end, line_start, line_end, voice }`. `start` and `end` are
character offsets into the source as given (end exclusive). Section 1 starts
at 0. Each later section starts at its `!`, so a comment line after a `!` is
in the next section and one before it is in the section it follows. A `!` in
a comment starts no section. Lines are 1-based. `voice` is the 1-based index
of the section in `sections`, or null for a section that plays nothing (for
example one of `_` ops or frame ops only). `golden.CruxSectionRanges(source)` gives the
same ranges without a run. These are new in 11.0.0.

In ES modules: `import './src/index.js'` then `globalThis.golden.crux_interp`.

For `// #import`, resolve the imports before the run and pass the bindings
to every function that parses the program:

```js
const libraries = golden.cruxExampleLibraries;       // in a bundle: ornaments.crux, minimalist.crux, rhythm.crux
const seedEnv = golden.crux_has_imports(source) ? golden.crux_imports(source, libraries) : undefined;
const result = golden.crux_interp(source, seedEnv);
```

`libraries` is a Map from name to text, or a function that returns the text.
For files, `runCruxFile` in `src/files.js` does this. See
[User libraries](user-libraries.md).

To share definitions between programs, a host can pass bindings in:

```js
const env = golden.crux_env('A = [0, 1, 2]');        // a Map of the source's bindings
const result = golden.crux_interp('A * [0, 7]', env); // A resolves from env
```

`crux_env(source, seedEnv)` evaluates a source for its assignments only and
returns the environment. `crux_interp(source, seedEnv)` copies `seedEnv`, so
the program's own assignments win and the caller's map is not changed. With no
`seedEnv`, `crux_interp` behaves as before. Lup's global Crux panel uses this.

A prelude of user operators (14.0). The parser must know which names are
open before it can group a call, so a host that keeps shared operators must
pass the same `seedEnv` to every function that parses the program:

```js
const prelude = golden.crux_env('win = _ p ([0...$ - 1] * [0..._.count - $])');
golden.crux_interp('[0...5] win 3', prelude);
golden.crux_trace('[0...5] win 3', { seedEnv: prelude });
golden.CruxWarnings('[0...5] win 3', prelude);
golden.CruxSectionRanges('[0...5] win 3', prelude);
```

Without the prelude, a call of `win` is an error: "win" stands where an
operator goes, but no name "win" is defined above. Golden plays through
`crux_interp` and uses `crux_trace` for the hover, so it passes the prelude
to both. A name that the program
defines hides the name in the prelude. A `crux_env` built on another keeps
its operators. `crux_fold`, `crux_program_metrics` and `crux_program_tiers` take
the prelude as `{ seedEnv }` too.

The frame duration (12.0). A host can pass a frame duration in Crux units as
a third argument:

```js
const result = golden.crux_interp(source, env, { frameDuration: 16 });
```

- The second argument stays the bindings map. Pass `undefined` when there are
  no bindings.
- A program's own `%.duration = N` wins over the option.
- A value that is not a finite number above 0 throws.
- A program with no `%` in its text returns the same voices and the same
  `duration` whatever the host passes.
- `result.frame` is `{ duration, source, used }`. `source` is `declared`,
  `host`, `voice N` or `none`. `used` says whether the voices were placed in
  the frame.
- `result.duration` is the end of the longest voice, as time: the sum of the
  absolute values of its timeScales (12.0). Before 12.0 it added signed
  timeScales.
- `crux_trace(source, options)`, `crux_fold(source, options)`,
  `crux_program_metrics(source, options)` and
  `crux_program_tiers(source, options)` take `frameDuration` in their options
  and pass it on.
- Golden does not pass its loop as the frame duration yet. That is a later
  change in the disrupterbox repo. Wad and Lup pass nothing.

Warnings. `result.warnings` (and `golden.CruxWarnings(source)` for the parse
warnings alone) is a list of `{ kind, name, message, position, line, column }`.
A warning never stops a run. The kinds:

| Kind | When |
|---|---|
| `reserved-name` | an assignment to `r`, `count`, `duration`, `length` or `indexes` |
| `deprecated-property` | `.length` (12.0). Write `.count` |
| `count-from-duration` | `X : A.duration`, a count read from a time (12.0). Write `X : \| A.duration` or `X : %` |
| `voice-cut` | placement cut a voice at the frame duration, or a voice entered at or after it (12.0). It also has `voice` and `lost` |
| `frame-random` | the frame duration came from a voice after random choices (12.0). Set `%.duration` |
| `drop-all` | a drop removes every pip of a mot, such as `[0, 1] \ 2` (12.0). The result is an empty mot |
| `pipe-then-drop` | `X \| \N`, a drop on one pip (12.0). Write `X \| /N` to divide the time |
| `empty-between-selection` | an `@a..b` entry selects no pip and is skipped (13.0). For the inclusive range write `@a...b` |

A run is one call of `crux_interp`. A curly such as `{0, 2}` can be evaluated many
times in a run: inside a repeat, or through a name used more than once. The
suffix of a curly gives its flavor. `==` pins, `?` flows, and a name after the
sigil is a seed. The name must touch the sigil. The pin was `$` before 14.0.
`{0, 1}$` is now an error that names `==`.

| Written | Flavor | Chosen |
|---|---|---|
| `{0, 1}` | open | at each evaluation, from the run. Differs from run to run |
| `{0, 1}?beef` | seeded | at each evaluation, from the seed. The same sequence in every run |
| `{0, 1}==` | frozen | at the first evaluation in a run. Differs from run to run |
| `{0, 1}==beef` | frozen-seeded | from the seed. The same choice every time |

All curly forms (numbers, ranges, names, member values, whole pips) and all
positions (step, timeScale, repeat count, drop count, range endpoint, a bare
curly) take all four. Each `?name` curly has its own sequence, also when two
curlies share a name. `H` and `heisenberg` are ordinary seed names.

Assignment decides what a second use of a name does:

| Written | Meaning |
|---|---|
| `A = expr` | locked. Every use of `A` in a run makes the same choices |
| `A ?= expr` | unlocked. Every use of `A` makes its choices again, each curly by its flavor |
| `A := expr` | deprecated. Evaluated once and stored. Write `A = expr` |

A locked name is still substituted where it is used, so `.` sees its nesting.
The first use in a run records each choice made inside it, in order, and
later uses replay the record. A choice is recorded by the innermost locked
name being evaluated: with `A ?= [{0, 1}]` and `B = A, A`, `B` holds two
separate choices and gives the same pair at each use. With `A = [{0, 1}]` and
`B ?= A, [{0, 1}]`, every `B` starts with the same note and the second note is
chosen again. A repeat inside a locked name still varies: `A = [{0, 1}]:4`
gives four choices, the same four at each use. If a use takes another path
and asks for more choices than the record has, new ones are made and added.

A host makes a run repeatable with `golden.CRUX_SEED` (any string or number)
during `crux_interp`. All open and frozen choices then draw from one generator
for the run. With no `CRUX_SEED` they draw from `Math.random`. To get new
choices, run the program again with another `CRUX_SEED`. `result.random` is
true when the run drew from that generator at least once (an open or frozen
choice was made); when it is false, another run gives the same notes.
Bindings from `crux_env` keep their kind, and a locked binding starts a new
record in each run. `CruxRewriteCurlySeeds` (freeze seeds) gives each curly
with no seed a 4-hex seed and keeps its flavor: `{0, 1}` becomes
`{0, 1}?hhhh` and `{0, 1}==` becomes `{0, 1}==hhhh`. The trace counts open and
frozen choices with no `CRUX_SEED` as unseeded.

### 1.8 Trace and fold

`golden.crux_trace(source, options)` returns the `crux_interp` result, with two more
fields (`trace: true`, `unseededRandom`) and an `origin` on each pip.
`crux_interp` itself is not changed. The code is in `src/fold/trace.js`.

`origin` is the outermost frame of a linked list. `frame.next` is the next
inner frame. `golden.crux_trace_frames(pip)` gives the frames as an array,
innermost first. The innermost frame is the literal, or an operator that made
a new pip from nothing the trace can follow.

```
{ kind: 'lit', pos, step, ts, tag }               the literal pip
{ kind: 'ref', name, use, index, pos }            passed through definition `name`
{ kind: 'op', op, app, copy, index, arg, exact }  passed through an operator
```

- `pos` is an offset in the source. For a reference it is the name at the
  place of use.
- `use` is the same for all pips of one evaluation of one reference. A macro
  used twice gives two `use` values. `app` does the same for one evaluation of
  an operator.
- `index` is the pip's place in the operand (op) or in the definition's value
  (ref). `copy` is the fan copy. `arg` is the right-hand pip that applied
  (`{ step, ts }`). `reverse: true` marks a copy played backwards.
- `next` follows the left operand only. The frames of `*`, `^` and `.` also
  have `right: { origin, index, arg }` (15.3, `arg` 16.1.3): the origin of the
  right-hand pip that applied, its index in the right mot, and the value of the
  left-hand pip. In `zz * toon` a note reaches `zz` by `next` and `toon` by
  `right.origin`. `crux_trace_frames` and `crux_trace_paths` do not follow it,
  and the fold and the tiers do not count it. The metrics do (16.1.3): the best
  line of descent counts, so `zz * toon` scores as `toon * zz`. Many right operands are rhythms (`X . [| 2, |]`), so test the
  steps before you call one a melodic source. There is no `right` when a `.`
  splits the left pip, for the operators inside an `@` entry, or for other
  operators.
- `exact: true` for `*`, `^`, `.`, `||` (deprecated), `,`, `p` and `:` with a random count.
  A `p` frame has the picked index and `arg: { step: 0, ts }`; a rest made
  from the index mot has `exact: false` and `index: -1`.
  `X : 3` is `X * [0, 0, 0]` and writes a `*` frame. The fold can undo
  these.
- Every other operator writes one frame with `exact: false`. If the pip went
  through unchanged, the frame has `kept: true`. If not, it has `out`, the
  pip's step and timeScale after the operator.
- `@` only: a run of new pips (no operand index) between two pips whose
  operand index is known, or an end of the mot, took the place of the operand
  pips in the same gap. When the gap holds exactly one operand pip, each pip
  of the run has `from: { origin, index, part, parts }` on its `@` frame: the
  origin and index of the operand pip it replaced, its place in the run (from
  0) and the length of the run. `index` stays -1 and `next` does not change.
  `X @ [@5 * [4, 3]/]` gives two pips with `from.index` 5. Two splits side by
  side (`@1 * [4, 3]/, @2 * [5, 4]/`) are one run over two operand pips: no `from`.
  The operators inside an `@` entry (`@1...3 ^ -1`) add no frames of their own:
  each pip of the entry has the one `@` frame, as if the `@` had made it.
- A `_` op adds an `op: '_'` frame, with the frames of its operators outside
  it. A frame op adds an `op: '%'` frame in the same way (12.0).
- A call (14.0) is a use of its definition: a `ref` frame with `call: true`,
  the name, and `pos` at the call word. Each read of an operand in the body
  adds an `op: '_'` or `op: '$'` frame with its own `use`, so
  `twice = _, _` on `[4]` gives two pips with the origin of the `4` and two
  different reads. A call in a prelude has `pos: null` and
  `external: true`. A rest made by the pad rests of `%` on the right of an
  operator has no literal origin.
- The fold shows a call as a reference to its definition, over its
  operands. There is no new level.
- An elision (`<>`, `<n>`, `<?>`, `<n?>`) is an exact operator. Its `op` is
  the token as written, and every frame of one evaluation has the same
  `elision` decision: `{ token, width, optional, joined, shared, leftCount,
  rightCount, mismatch, pos, end }`. `mismatch` is null, `{ kind: 'short' }`
  or `{ kind, pair, left, right }`. A pip that both sides share has
  `shared: true`. Its `next` is the left path (copy 0, its index in A). Its
  `branches` hold the right path: `[{ copy: 1, index, next }]`, with the
  index in B. `crux_trace_frames` follows `next` only, so it gives the left
  path. `golden.crux_trace_paths(pip)` gives every path, innermost first.
  The first is the left path. A shared pip has one path for each phrase it
  belongs to: `[0] <> [0] <> [0]` gives 3. Two uses of one definition are
  two paths. At 10000 paths (`{ limit }`) it stops and sets
  `truncated: true` on the result. On a miss of `<?>` the frames are those
  of `,`, with one path per pip. A named elision (`<Tail>`) adds `witness:
  { name, pos, count, use }` to its decision: the evidence for the join. The
  witness adds no path, and its pips are not in the output.
- A fill (12.0) adds `:` frames, with the pass as `copy`. The pip that the
  fill cut has `cut: true`, and `arg.ts` is its new time over its old time.
  A pip that placement cut has an `op: 'place'` frame with `cut: true`. The
  rests that an offset or placement adds have no origin.

`golden.crux_fold(source)` (or `golden.crux_fold_model(trace)`, from
`src/fold/model.js`) turns a trace into plain data for a viewer. It throws if
the program has random choices without a seed.

- `notes`: one per sounding pip. `pos[1]` to `pos[5]` are `{ t, step, d }` at
  stops 1 to 5. Stop 0 is the host's: it adds regime, tonic and key lane to
  stop 1. `owner` is the innermost definition the note came through. `entry`
  is its dictionary entry, `instance` its instance, `litPos` and `refPos` are
  source offsets. A diad is one note with `diad` offsets.
- The stops: 1 scale steps; 2 transposition removed; 3 mirror, reverse and
  stretch removed; 4 equal instances stacked on the first in the voice; 5 one
  copy of each shape, side by side in source order (one layout for all voices).
- Widths from stop 5 on: `d` compares the notes of one shape only. Each shape
  is scaled so that its most common duration is 1, and no note is wider than
  `capWidth` (default 4, an option of `crux_fold`). A note cut by the cap has
  `capped: true` in that `pos`. Stops 1 to 4 keep the durations as played or
  as written. `dictionary[].slot.unit` is the written duration that became 1.
- `dictionary`: one entry per distinct shape, with `count`, `pips`, `slot`
  (stop 5 position) and `residue` (no definition, used once).
- `instances`: one tree per voice. Nodes are definition uses (`ref`),
  operator copies (`op`) and runs of literal pips (`lit`), each with a time
  span, a pip range and `level` (the number of definitions above it).
- `counts`: `notes`, `pipsWritten`, `leverage`, and `shapes` and `positions`
  per stop. `explained` gives `program`, `repeat`, `near` and `none`.
- `memberships` (elision): kept apart from `instances`. A note that two
  phrases share is one note, in the counts and in the instance tree, with
  its left phrase as `owner`. It also has `uses`: one
  `{ owner, use, refs, joins }` per phrase, outermost first. `memberships.uses`
  gives the notes of each definition use through every path, shared notes
  included. `memberships.joins` gives the decision of each evaluation of an
  elision, its voice, its shared notes and, for `<Tail>`, its `witness`.
  The witness is not a membership: no note belongs to it, and its use is not
  in `memberships.uses`. Each entry of a shared note's `uses[].joins` has
  `witness`, the name or null. A join that made no pips
  (`[] <?> []`) is there too, with `voice: null`. The trace lists the
  decisions in `elisions`. A dictionary entry is built from all the pips of
  a phrase, shared pips included, so `B` after `A <> B` is the same entry as
  `B` alone. `memberships.counts` is `{ attacks, memberships }`. Each note
  has `ownerUse`, the `use` of its owner.
  `golden.crux_fold_select(model, { note })` or `(model, { use })` gives the
  uses of a selection, their notes, and the shared notes with all their uses.
  Select a shared note, or a note of either phrase, to see both uses. Metrics
  and tiers count a shared note once, for its left phrase.

A note changed by an operator with `exact: false` is `edited`. Its owner is
the innermost definition outside that operator.

Stops 6 to 8 (`src/fold/thematic.js`) find what the program does not state.
They are analysis, and their rules will change.

`golden.crux_program_tiers(source, { core })` (`src/fold/tiers.js`, since
8.2.0) divides the notes between the core, the levels and the rest of the
core text `core` (the value of `// #core`), as written. Without `core` it
returns null.
`golden.crux_program_metrics(source, { core })` takes the core the same way. It gives `via` (through a core name), `own` (written by a core
name), `levelVia` (through a level, not the core), `levelAll` (through a
level), `rest`, and `restRoots` and `restCounts`. Every host reports these
numbers, so they agree. Unlike the fold, it derives no levels.
`crux_read_core`, `crux_tier_notes` and `crux_tiers` are the steps.

They work at the theme level, not on the innermost definitions of stop 5:

- A definition that is never used by itself goes to the definition around it
  (if that one is used 3 times or more). A definition that is used mostly
  inside one larger definition goes to that one. So a subject built from
  small cells is one shape. A definition that is used freely (a turn that is
  in many themes) stays a shape by itself, and so does a shape under an
  operator that makes a sequence of it (`D * [4, 2, 0]`).
- The option `themes: ['subject', 'CS']` picks the themes by hand. Golden
  reads it from `// #theme subject CS`. The outermost named definition that a
  note passed through owns it.
- Each note has `theme`, the id of its shape at this level.

- 6: sub-runs of the stop 5 literal runs that are equal under transpose,
  mirror, reverse and uniform stretch stack on one copy (`minLength`, default
  3). A rest breaks a run.
- 7: a run that is still alone moves onto a part of a definition's own run
  when the rhythm matches and only a few notes differ, by 2 steps at most.
  Those notes keep their step offset in `bent`. Then themes fold onto themes
  by the same rules.
- 8: only themes stay, each as its own run (stated definitions that keep 3 or
  more of their own pips). Short stated cells stack on a theme note. The rest
  stacks on one residue marker.
  Repeats that stop 6 found outside the themes go to the residue too. The
  option `showFound: true` keeps them as units.
- A theme folds onto another theme (stop 7) on a match of 5 notes or more
  (`foldLength`) with one bent note at most. A shorter match must be exact
  and must be all of both themes.
- Each note gets `pos[6]` to `pos[8]`, `bent`, `explainedBy` (`'program'`,
  `'repeat'`, `'near'` or `null`) and `fold8` (where it sits at stop 8:
  `theme`, `found`, `attached` or `residue`). `thematic` lists the found
  repeats, the near-misses, the theme folds, the layout units of stops 6 to 8
  with their note counts, the themes with their attachments, and the residue.

After stop 8 there is one stop for each focus level of `// #core` (stops 9
and on): the levels as written, or the core and the levels derived from it.
Without `#core` there is one stop, 9, cells. The levels come from the option
`core` of `crux_fold` only: a string is read as a `#core` value is written,
an array of names is the core and derives (as a value with no `/`), an array
of arrays is as written, and `[]` or no option gives no level. The option
`maxLevels` (default 4) is the most derived levels before the core. The model has `9 + levels`
stops with `#core`, and 10 without.

The stops of the model and the stops a host shows are not the same list.
The model keeps every stop: `pos[k]`, `stops[k]` and the counts are steps of
the analysis, and later steps read earlier ones. `shown` lists the stops
that a host's slider shows, in order:

- Stop 5 (nesting) is never shown.
- Stop 8 (themes) is shown only when the program has no `#core` level.
- Every other stop is shown.

So BWV 578 with `#core` has 11 stops and `shown` `[0, 1, 2, 3, 4, 6, 7, 9,
10]`; without `#core` (or with `core: []`) it has 10 stops and `shown` `[0,
1, 2, 3, 4, 6, 7, 8, 9]`. The option `shown` of `crux_fold` (an array of
stop numbers) replaces the rule. Numbers the model does not have are left
out, the rest are sorted, and stop 0 is always first. A host numbers its
buttons by place in `shown`, so the numbers on screen have no holes, and
moves a note from `pos[shown[i]]` to `pos[shown[i + 1]]`.

"The stop before" a stop k after 8 is the last stop in `shown` under k, not
k - 1. So no note passes through the layout of a stop that is not shown.
With `#core` the first level comes after stop 7.

Every stop after 8 lays its shapes out in the order they had at the stop
before. The key of a shape is the smallest x of its notes that are shown at
the stop before; when the stop before is 8, a note on the residue marker
does not count, unless the shape has no other notes. Ties keep source order.

The cell level. A partial statement (`A \ 1`) joins the full entry of its
definition, and an edited statement (`A @ [@1 * 5]`) stays with the definition
as a bent note when the operator kept the duration, made one pip from one
pip, and the frames inside it lead to a literal through a definition.
`cellBent` is the bend in the definition's own frame (an operator such as
`^ [-1]` between the definition and the edit changes its sign). The bend has no
limit: the program states it. An edit that changes a duration stays edited.

- Splits: a pip with `from` (`X @ [@5 * [4, 3]/]`) is analysed as the pip it
  replaced (the frames of `from.origin`, the `@` as a kept frame, then the
  frames outside), and takes that pip's owner, canon and body. The parts of
  one split are one slot of the entry, with the replaced pip's width. Each
  part has `split: { part, parts }` and a `cellBent`: its step less the
  replaced pip's step at the `@`, in the owner's frame, plus the replaced
  pip's own bend. This holds when the parts' durations add up to the
  replaced pip's duration and the replaced pip has an owner inside the `@`;
  if not, the parts stay edited. A part that a later `@` splits again
  follows the same rule; `split` then describes the innermost `@`. A run of
  one pip (`parts: 1`) is a replacement: it is bent, with no `split`.
- Each note gets `cell` (its own cell-level entry) and `cellBent` (0 when
  not bent). `edited` does not change: it describes stops 3 to 5.
  `counts.cellEdited` counts the notes still edited at the cell level,
  `counts.cellBent` the bent notes that are not parts of a split, and
  `counts.cellSplit` the parts of a split.

The cells stop (stop 9, only without `#core`) opens the themes of stop 8 to
the cell level.

- `fold8.rep` is the id of a note of the slot a note sits on at stop 8: the
  theme's (or found shape's) own note there. It is `null` on the residue.
- A note on a theme goes to the cell-level place of its `rep` note. Only the
  entries that a theme reaches are shown. Attached cells go with their theme
  note. Found units (`showFound`) keep their stop 8 layout. The residue
  marker stays one position and comes last.
- A bent note stacks on its cell note, as at stops 7 and 8. The bend is a
  mark, not a position.
- Place: a shape starts at its key when there is room, and otherwise right
  after the shape before it (the stop 5 gap). So a shape that does not
  change stays where it is, and the shapes to the right of a theme that gets
  smaller do not slide. The residue marker stays at its stop 8 place when
  there is room.
- With no theme at stop 8, every note opens in place: all the entries, and
  no residue marker.
- Kinds: `cell`, `found` or `residue`.

Focus levels are structure that the analysis is about, named by hand or
derived from the core. `// #core a nugb nugc nugd / nug` names two levels,
one stop each, in order. The levels use only what the program states. They do not search for
other matches.

- A level before the last shows whole definitions, as written. A note
  belongs to the outermost named definition of the level that it passed
  through, so a named definition inside another named one of the level
  belongs to the outer one there. The entries come from the same rules as
  stop 5 (transposition, mirror, reverse and stretch removed, widths by the
  stop 5 rule), with the partial rule of the cell level: a partial
  statement (`ar \ 1`) joins its full entry. Kind: `shape`.
- The last level is the core. A core is a cell-level entry of a named
  definition. Kinds:
  - `core`: its `cell` is a core entry. It sits on its own slot of that
    entry. Bent notes and parts of a split are core notes.
  - `attached`: a note that is not a core note, written by the host of a
    core statement. From the core definition go outward: the first
    definition use whose definition writes notes of its own (is the
    cell-level owner of some note) is the host. A definition between them
    that writes no notes is passed. The note stacks on the core note of the
    same host use that is nearest in time (the earlier one on a tie), and
    adds no position. `focus[i].host` is the host's name.
- At every focus level a note that belongs to no named shape is `hidden`.
  It keeps its position of the stop before (stop 7 at the first level, by
  the rule), with `pos[k].hidden` true.
  Hosts fade it out on the way to the stop and draw nothing for it there.
  There is no residue marker. Counts at these stops do not count hidden
  notes.
- The themes of stop 8 play no part (the stop before the first level is 7,
  unless the option `shown` has 8). A core note that no theme reaches is
  still a core note.
- A name with no note in a shape level, or with no cell-level entry in the
  core level (a definition that writes no note of its own, such as `nugb`),
  is listed in `missing` for that level. A level whose names are all
  missing hides every note.
- Place: the shapes of a level are packed side by side from 0, with the
  stop 5 gap, in the order above.

The derived ladder (`// #core nug`, no `/`). The levels before the core
come from the definitions around it, at the cell level. The core notes and
the notes attached to them are those of the core level.

1. An ancestor is a definition that a core or attached note passed through,
   outside the core definition: the ref frames of the note's chain from its
   cell-level owner outward.
2. Share: of the notes that passed through it, the part that is core or
   attached. An ancestor with a share below 1/2 is not a level.
3. A definition is real when it writes a note of its own (it is a note's
   cell-level owner), or when, going inward from it along its notes, the
   first real definitions or cores reached are two or more different ones.
   Otherwise it is a wrapper (`ar` is `a` with a rhythm; `nugb`, `br`,
   `nugc`, `nugd` write no notes of their own at the cell level), and not a
   level.
4. A definition that is used once is a passage, not a shape that returns,
   and is not a level.
5. The height of a level ancestor is 1 plus the greatest height of the level
   ancestors inside it, or 1 when there are none.
6. One level for each height, the greatest first, then the core. Names in
   source order (the line `name =`). Past `maxLevels` heights, the ones
   nearest the core are kept.

The derived levels are built as written levels are. BWV 578 with `// #core
nug` gives `subject nugp / a b d / nug`. The pedal entries `p1`, `p3`,
`p5`, the soprano passage `s6` and the alto passage `a4` hold the subject or
part of it, and more than half of their notes are core or attached, but each
is used once, so rule 4 leaves them out. The core level is the same as with the written
line. A shape level reads the program as written, not at the cell level, so
it hides the parts of a split made outside the named definition (BWV 578 at
`a b d`: 84 notes that the core level shows).

`inward.ladder` is `{ derived, line }`, and `ancestors` when derived: `{
name, share, real, height }` for each ancestor, in source order (`height` is
null for one that is not a level). `line` is the directive value that gives
the same levels written out, `/ nug` for the core alone. Without `#core` it
is null.

One structure describes every stop after 8. Each note gets `pos[9 + i]` and
`focus[i] = { kind, unit, entry, host }` for level i (`unit`, `entry` and
`host` are null when they do not apply). `inward.levels[i]` is `{ names,
missing, kind: 'cells' | 'shapes' | 'core', units, shown, attached, hidden }`,
with the units in layout order; each unit has `x`, `width`, `positions`,
`notes` and (core) `attached`. `inward.themed` is false when stop 8 has no
theme. `stops[9 + i]` is the names of the level joined by a space, or
`cells`. `counts.core` is `{ stated, bent, split, attached, hidden }` for the
core level (`stated` counts all core notes; `bent` and `split` are parts of
it), or `null` without `#core`.

`node tools/fold-report.js program.crux [--min-length N]` prints the model as
text. Its stop table has every stop of the model, marks the stops that are
not shown, and lists `shown`. Under it is the `ladder` line, as written or
derived, and for a derived ladder each ancestor with its share, whether it
is real or a wrapper, and its height.

## 2. What a host must decide

Crux gives steps and timeScales. A host turns them into notes.

### 2.1 Time

timeScale 1 is one host unit. Both hosts use `// #quanta` with Tone.js note
values (`4n` a quarter, `8n` an eighth). Without the directive, Wad uses `8n`
and Golden's renderer falls back to `8n`. Set it in every program.

### 2.2 Pitch

Both hosts map an integer step to a pitch through a pitch regime (a scale) and
a tonic: pitch = 48 + tonic + regime(step). `// #pitchRegime Major`,
`// #tonic 10` (taken mod 12). Step 7 is the tonic an octave up in a
seven-note regime.

In Golden, `#pitchRegime` also takes a custom scale: semitones above the
tonic, ascending, from 0 to 11, such as `// #pitchRegime 0 1 3 5 6 8 11`.
Wad reads it too (0.6.5).

`#scaleDeformation` was removed from Golden in November 2026. Golden ignores
it and logs one warning. Use a key lane, a half step or a custom scale.

### 2.3 Chromatic notes

There are two mechanisms. Know which one a file uses.

| Mechanism | Where | Status |
|---|---|---|
| **Half step** | In the voice. `k + 1/2` means degree k raised a semitone. `7/2` is F-sharp in C major. | A convention of the score converter. Golden and Wad (0.6.5) play it as the degree below raised a semitone, added on top of any key lane. |
| **Key lane** | A `// #keyLane` directive. Voices keep integer steps. A note mark in the lane (`32:2 #6`) gives one note its accidental. | Golden (3.4) and Wad (4.3). Wad does not read `~` keys or note marks yet. |

The design intent: voices hold plain scale steps, so one mot can be transposed
and reused. Inflection is applied afterwards, like the tonic.

## 3. Golden (web, in disrupterbox)

### 3.1 How Crux gets in

- `crux/` is its own repository inside disrupterbox.
- `node build.js` in `crux/` writes `dist/crux.cjs`, `dist/crux.doh.js` and the
  generated Doh module `modules/golden/crux.js`. Never edit that file by hand.
- Golden code calls `golden.crux_interp`.

### 3.2 Files

| File | Role |
|---|---|
| `modules/golden/golden_crux.js` | `golden.RenderMotToNotes`: pips to notes |
| `modules/golden/golden_crux_ui.js` | The Crux panel: editor, directives, sections, playback |
| `modules/golden/crux_directives.js` | The directive reader Golden and Wad share (`golden.CruxDirectives`): `#voice`, `#instrument`, old forms, the converter |
| `modules/golden/golden_crux_voices.js` | Voices and their targets: claim or spawn, settings, ready before play (`golden.CruxVoices`) |
| `modules/golden/golden_cruxer.js` | `CruxerPanel`, a playback panel with perturb and a new run each loop |
| `modules/golden/golden_crux_keylane.js` | Key lane logic (`golden.CruxKeyLane`) |
| `modules/golden/golden_crux_library.js`, `golden_crux_programs_server.js`, `golden_crux_programs_store.js` | The Crux program library: the `crux_programs` table on unet.run, edited in the Crux panel (see `docs/plans/crux-programs-db.md`) |
| `modules/golden/golden_crux_global.js` | Shared globals `golden.MomentaryTonic` and `golden.METRIC_STRONG_BEATS` |
| `modules/golden/golden_graphic_crux_ui.js` | Graphic Crux panel |
| `modules/golden/golden_crux_fold.js`, `golden_crux_fold_ui.js`, `golden_crux_fold_panel.js` | Fold panel: spawn `CruxFold`, or "Open in Fold Panel" in the Crux panel menu (`golden.CruxFold`, see 1.8) |
| `docs/crux-key-lane.md`, `docs/crux-rebuild.md` | Topic documents |

### 3.3 Behaviour

- The panel runs a program on Cmd+Enter. Typing does not re-run it.
- Triple-click on a line solos it: the panel runs lines 1 to that line, plays
  only the last section, and rewinds to 0. The line keeps a marker. A single
  click does not change solo. Escape, Cmd+Enter, or a triple-click on the solo
  line ends solo and runs the whole program.
- A note's pitch is `48 + regime(step)`, with the tonic set by `#tonic`.
  A step of exactly `k + 1/2` plays as degree k raised a semitone
  (`golden.CruxKeyLane.halfStep`). Other fractional steps round to the nearest
  integer.
- Tag `r` is a rest. Tag `x` omits the pip without advancing time.
- A voice is a section that plays (`section_ranges[i].voice`). Voice 1 plays
  the panel's instrument target. Voice N > 1 plays a Sampler of its own,
  claimed or spawned. `// #voice N TARGET [PRESET] [name value]...` changes
  that: TARGET is a species (`Sampler`, `FM`, `PolySynth`, `Chaos`, `Mini`,
  ...; claimed or spawned), the name of a target (`FM-1`; two voices can
  share one), or `target` (the panel's picked target). N can be `*`, a range
  (`2-4`) or a list (`1,3`); a line for one voice wins over a range, and a
  range wins over `*`. `// #voice * target` puts every voice on the panel's
  target. A name `<Species>-<n>` that is not live is made with that name.
  Any other unknown name is an error on the line and the voice is silent.
  `// #instrument SPECIES [PRESET]` (or `// #instrument target`) sets what
  the voices with no `#voice` line get.
- Each panel also has a default instrument for those voices: a species and
  a preset, chosen from the small square beside its target chip and saved
  with the panel. The order is: `#instrument` in the program, the panel's
  default, `#instrument` in `crux_defaults.crux` (with `// #useDefaults`),
  then a Sampler. A program that must sound the same in any panel should
  write its own `#instrument` or `#voice` lines.
- Claim or spawn: a voice keeps the instrument it had at the last run. Else it
  takes a free one of the species (no other Crux voice holds it, no keyboard,
  picker or Gattling points at it), or a new one is made. Playback waits for a
  new instrument or preset to load, at most 8 seconds. When the program has
  fewer voices, the instruments stay and are free again.
- `CruxerPanel` plays voices in the same way, with the same code. On a
  Cruxer, claiming, spawning and settings happen on Execute only. A perturb,
  a new run each loop or a pip offset builds new notes on the targets of the
  last Execute.
- Directives the panel reads: `bpm`, `quanta`, `pitchRegime`, `tonic`,
  `tuning`, `loop`, `swing`, `seed`, `minVel`, `maxVel`, `minDur`,
  `metricPattern`, `eval`, `keyLane`, `voice`, `instrument`, and per section
  (for the voice of that section): `preset`, `octave`, `transposition`,
  `volume`, `reverb`, `delay`, `delay2`, `filterVerb` (also written
  `filtVerb`). A `#voice` line wins over a section line. A setting that the
  instrument does not have is a warning.
- `// #noviz` (no value, on a line of its own) sets Golden's ambient
  visualization to `Absolutely None`. Golden finds it in the source text.
- Old forms have no effect and are errors on their lines: `// #target`, comma
  lists of the sound settings (`// #octave -1, 0, 1`) and lines that end in a
  sampler number (`// #octave -1 2`). The menu entry "convert directives to
  #voice" rewrites them as `#voice` lines. The values of voice 1 on its own
  sampler become one-value lines in section 1 instead (`// #preset A`), so
  voice 1 keeps the panel's target. On a Cruxer, a "convert directives"
  button shows while the program has old forms.
  `scripts/migrate_crux_voice_directives.cjs` in disrupterbox converts the
  program library and `.crux` files the same way.
- `// #looper a.wav, b.wav` loads one file per looper panel in order (Looper-1,
  Looper-2, ...). `// #looperVolume 1.2, 0.8` sets their volumes (the panel's
  post gain). One value needs no comma. An empty entry leaves that looper
  alone. A file loads only when it differs from the looper's file. A missing
  looper is spawned when its entry names a file. A looper list is not an old
  form. The panel applies them; `CruxerPanel` does not.
- The menu entry "insert directives" adds `#bpm` when the tempo is not 120,
  a `#voice` line for each voice (its target by name, its preset and
  settings), and `#looper` and `#looperVolume` for the looper panels that
  have a file, to the end of the code (`golden.CruxEnvironmentDirectiveLines`).
- `// #loop 20m` sets the loop length in bars of the transport's meter. In
  4/4, a piece of 80 quarter notes with `#quanta 4n` needs `#loop 20m`.
- A new Doh module, or a new dependency on one, needs a Doh server restart
  before the app loads again.

### 3.4 Key lane

```
// #meter 3/4
// #keyLane 1 I, 7 V, 15 ii, 16 IV, 26:-1 IV, 29 I
```

- Each entry is a bar address and a key. The key holds until the next entry.
- Keys are Roman numerals for degrees of the home scale: upper case major,
  lower case harmonic minor, `ii+` melodic minor, `ii-` natural minor, `bVI`
  or `#iv` for a tonic moved a semitone.
- `ii~` is a minor whose sixth and seventh follow the voice's line. The
  seventh is raised unless the line falls 7-6-5, or 8-7-6 without a turn back
  up to the seventh. The sixth is lowered unless it steps up to the seventh,
  or goes to it over the tonic (6-8-7). Repeated notes are skipped. With no
  following note it is harmonic minor.
- A note mark is an accidental and a home-scale degree from 1 to 7: `#6`
  raised, `b2` lowered, `n7` the home form. It applies once, to the next note
  on that degree at or after its address, in any voice (all notes on that
  degree at that onset). It replaces the key's inflection and does not end
  the key. An Arabic digit makes a mark: `#4` is a mark, `#iv` a key.
- Addresses are `bar`, `bar:beat` or `bar:beat:sixteenth`, counted from one.
  A negative last field counts back: `8:-1` is one beat before bar 8, and
  `8:1:-2` is a half-beat pickup into bar 8. `#meter` defaults to 4/4.
- A note keeps its degree number and takes the inflection the key gives that
  degree. Voices must hold integer steps.
- It applies to all sections, by note onset time. It needs a seven-note regime.
- An older form, a mot of degrees and lengths (`[0 | 3, 3 | 4]`), is still
  read. Use the address form for new programs.
- `RenderMotToNotes` sets `note.inflection` in semitones. Playback adds it.
  The panel binds note marks to the notes of all sections before it renders
  (`CruxKeyLane.bindMots`). A mark that no note takes logs one warning.
- Full description: `docs/crux-key-lane.md`. Check:
  `node --test modules/golden/golden_crux_keylane.test.js`.

### 3.5 Examples to read

In the Crux program library, tag `baroque`: "Invention 14 in B-flat",
"Invention 5 in E-flat" and "Invention 8 in F". Two more use `~` keys and
note marks: "Invention 1 in C" and "Little Fugue in G minor". Copies are in
`crux/examples/` for reading and sharing. No app reads those copies, so they
can differ from the library.

## 4. Wad (macOS app, Swift)

Wad is a native DAW. The facts below are from its `DESIGN.md` and
`Support/crux/wad-api.js` at version 0.6.3, and the key lane added in 0.6.4.

### 4.1 How Crux gets in

- The interpreter runs in a JavaScriptCore context on a serial queue
  (`Sources/Wad/CruxEngine.swift`).
- The bundle is `Support/crux/crux-wad.js`: ohm-js, `crux/dist/crux.cjs` and
  `wad-api.js`.
- The example programs are the Crux program library, read from
  `https://unet.run/golden/crux_programs/list` and cached on disk
  (`Sources/Wad/CruxExamples.swift`).
- Rebuild: in the Crux repo run `node build.js --no-install`, then in Wad run
  `node Support/crux/build-wad-crux.mjs ~/Dev/disrupterbox`. For a change to
  `wad-api.js` alone, add `--api-only`.
- The bundle is a snapshot. A change in `crux/src` reaches Wad only after a
  rebuild.

### 4.2 The API

`wadCrux.interp(source, seed, maxPips, globalsJSON)` returns a JSON string.

- Success: `{ sections: [{ pips: [{ s, d, t, g, p }], text }], routing,
  samplers, directives, defs, uses }`. `s` step, `d` diad steps, `t`
  timeScale, `g` tag, `p` source offset of the pip (-1 if it came from a
  global).
- Failure: `{ error, pos }`, with `pos` an offset into the program's own text.
- `Math.random` is replaced by a generator seeded per region, so a project
  plays the same each time. `// #seed` overrides it.
- Limits: 4 seconds of execution, 5,000 pips per voice.
- Also: `wadCrux.definitions(source)`, `wadCrux.freezeRandoms(source, seed)`,
  `wadCrux.version()`.

### 4.3 Behaviour

- **Crux regions.** A Crux region is a MIDI region with a `crux` field. Its
  notes are a render of the pips, stored in the project. The pattern repeats
  from the region start and is cut at the region end.
- **Rendering is in Swift** (`CruxRender.swift`), not in JavaScript. timeScale
  1 is the `#quanta` value (default `8n`). Regimes are a port of Golden's
  (`Regime.swift`). Base pitch 48, `#tonic` mod 12. Steps of exactly one half
  round down. `r` rests, `x` omits, diads sound together.
- **Sections and tracks.** Section k renders to its own track, the k-th track
  from voice 1's. Wad does not route sections to other tracks.
- **Directives used:** `quanta`, `pitchRegime`, `tonic`, `minVel`, `maxVel`,
  `seed`, and per section only `octave` and `transposition`. **Ignored:**
  `bpm`, `swing`, `loop`, `eval` and the other sound directives. Tempo and
  meter come from the project. Wad still runs the Crux 10 bundle; when it
  takes Crux 11 it reads these through `crux_directives.js` (`#voice N`
  settings `octave` and `transposition`).
- **Project key.** With Follow Project Key on, each note takes the project's
  key at its start, and `#pitchRegime` and `#tonic` are ignored. Wad's key
  changes are stored by bar.
- **Project globals.** A top-level definition in one Crux program can be used
  in another. The using program runs the definition's text first, with its own
  seed. `defs` and `uses` in the result report this.
- **Patchbay.** Numbers in the source can be targets for cables. A cable
  rewrites the number and the program runs again.
- **Key lane.** A "Crux" track under Signature in Global Tracks holds the lane:
  a Roman numeral at each position. Wad writes it into every Crux program as
  its `// #keyLane` line, in the bar-address form, with project bar numbers.
  A hand-edited line updates the track at Execute. The home scale is the key
  the note is pitched in (the project key, or the program's own). Wad does not
  read the older `[degree | length]` form or `#meter` (it uses the project's
  meter map). It does not read `~` keys or note marks (3.4). Code:
  `Sources/Wad/CruxKeyLane.swift`.
- **Half steps and custom scales.** As in Golden: `Regime.halfStep` and
  `Regime.custom` in `Sources/Wad/Regime.swift`. A custom scale is named
  "Custom 0 1 3 5 6 8 11". An invalid list plays steps as semitones, like an
  unknown regime name; Golden ignores it with a warning.
- **Self-test:** `CruxSelfTest.swift`.

## 5. Working method

### 5.1 Writing a reduction of a piece

1. Get the notes from a trusted source (Humdrum kern, MusicXML or MIDI).
   `tools/score-to-crux.js` converts MusicXML and MIDI. `tools/survey-kern.js`
   reads kern.
2. Find the theme. Define it once, then express entries as transpositions
   (`T * [k]`) and inversions (`(T ^ [-1]) * [k]`).
3. Split a theme into the parts that recur alone, for example a head and a
   tail, and build the theme from them.
4. Name recurring cells and use fans for sequences: `Q * [-3, -4, -5, -6]`.
5. Write each passage on its own line with a bar-number comment, then join the
   passages in the voice.
6. Keep voices in integer steps. Put accidentals in a key lane, or as half
   steps if the host has no lane.

### 5.2 Verify before you report

A program is not done until its interpreted output equals the source notes,
pip for pip: same step, same duration, rests in the same places. Merge
adjacent rests on both sides before comparing. Report the count of notes
checked. If accidentals come from a lane, check them as a separate count.

### 5.3 Score

```
node tools/reduction-score.js program.crux
```

| Number | Meaning | Reference |
|---|---|---|
| **saving** | 1 - bits / literal bits, with the literal on its best grid. The headline number. | Hand analyses of Inventions 5, 8, 14: 49% to 61% |
| **leverage** | Sounding notes per pip written | 2.7 to 3.3 by hand, up to 4.7 by search |
| **reuse** | References per definition | Not a quality score by itself |

The saving does not depend on `#quanta`, but the program's bits do. Set
`#quanta` so that the most common note has length 1. A program that writes
sixteenths as `| 1/4` is larger and scores lower.

`tools/survey-kern.js` runs the automatic search over a folder of kern files.
Results for the 15 Inventions and 48 WTC fugues are in
`docs/reduction-survey.md`. No score here is known to be optimal. Each is the
best found so far.

### 5.4 Checklist for a new program

- No `;` anywhere, also not in comments.
- Every statement on one line.
- Durations use `|`. Fractions without a pipe are steps.
- Operator expressions inside concatenations are in parentheses.
- Header directives say the regime, tonic and quanta the steps assume.
- Verified against the source, with the counts stated.
