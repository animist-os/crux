# Rhythmic mots

Design plan · approved · 22 December 2026 · Crux 15.3.0

**Status.** Andy approved this plan on 22 December 2026. Nothing here is built. Draft 1 is at `docs/backups/rhythmic-mots.2026-12-22.draft1.md`. The [design history](../../NOTES.md#rhythmic-mots) gives the background, in the older spelling (`<xoox>`, `-`, `.`).

The rules are decided. Metre and the downbeat are left for later.

## Three kinds of mot

A mot is a series. There are three kinds.

| Mot | Its members | Written |
|---|---|---|
| pitch mot | pips: displacements, with no time | `[4,2]` |
| rhythm mot | acts, each with a duration | `<x,o,o,x>` |
| **bon** (bon mot) | both | the result of joining the two |

```crux
P = [4,2]
R = <x,o,o,x|8>
T = P . R            // 4 4 4 2|8
```

A pitch mot that plays with no rhythm gets one unit for each pitch.

A rhythm that plays with no pitches is silent. It still takes its time, so `<x,o,o,x>` alone on a line is four units of silence.

## Acts

| Act | What happens | Pitches used |
|---|---|---:|
| `x` | Move to the next pitch and attack it | 1 |
| `o` | Attack the last pitch you heard again | 0 |
| `r` | Rest | 0 |

- An act lasts one unit. `x|3` lasts three, `x|/2` lasts half.
- `x|3` is one long attack. `x,o,o` is three attacks.
- A rest does not lose the place. In `<x|2,r|2,o,x> . [4,2]` the `o` plays 4: `4|2 r|2 4 2`.
- An `o` with no pitch before it acts as an `x`.

### Rests belong to rhythm

A pitch mot has no `r`. So an `x` always makes a sound, and a rhythm holds all of the silence.

```crux
<r|8>, [0,1]                        // silence, then a phrase
[0,1], <r>, [4]                     // a rest between notes
[0,1,4] . <x,x,r,x>                 // the same, as a rhythm
T, r, B, r:4                        // r alone is short for <r>
(<x,x,x,r,x,x,r> : 2) . [0]         // one pitch, all rhythm
```

A rhythm that is only rests can join pitches with a comma. It needs no pitches, so nothing is missing.

One thing goes away. Today `[0...4] . [0,r]` silences every second pitch: `0 r 2 r 4`. A rhythm does not skip pitches, so `[0...4] . <x,r>` gives `0 r 1 r 2 r 3 r 4 r`. The manual shows the old form twice.

### Nesting

A rhythm can stand inside a rhythm. With `/` it takes one unit in total. With no `/` it expands in place, as a nested pitch mot does.

```crux
[4,2,0] . <<x,x>/,x>                    // 4|/2 2|/2 0
[1,0,1,3,2,3,5,4,5] . <<x,x>/|3,x>      // three units for each pair, one for each single
[11,10,9,8] . <<x,o>,x,x|4,x>           // 11 11 10 9|4 8
```

There is no `x:2`. `:` repeats what is before it, so `x:2` would take two pitches.

## The two kinds of `/`

| Written | Meaning |
|---|---|
| `[[1,0]/,0]` | This **pitch** has an ornament |
| `<<x,x>/,x>` | This **beat** holds two pitches |

One `x` plays the whole ornament and fits it into the time of the act. An `o` after it plays only the note it landed on.

```crux
[[1,0]/,0] . <x|2,o|2,x>      // 1 0  0|2  0
```

So a rhythm can come last and stay in step with the ornaments:

```crux
[0...5] . [[1,0]/,0] . <x|3,x>      // 12 units
```

Today `.j [|3,|]` in that place counts the nine notes. It gives 19 units and slips off the ornaments.

### Ornaments on a pitch mot stay open

In a pitch mot, operators still count the notes inside an ornament, as they do today. The [manual](../manual/07-elaboration.md) needs this to elaborate an elaboration:

```crux
mid = [4,2] . [[1,0]/]
mid . [0, [0,-1,0|2]/]      // the mordent falls on each resolution
```

The ornament becomes one unit when an `x` takes it. So a bon moves it whole:

```crux
[[1,0]/,0] . [0,3]               // 1 3 0      pitch mot, as today
[[1,0]/,0] . <x,x> . [0,3]       // 1 0 3      bon
```

`z`, `~` and `p` can move the notes of an ornament apart. Notes that no longer stand together become separate pips.

## Joining a pitch mot and a rhythm

The examples use `P = [0,1,2]` and `R = <x,o,o,x>`.

| Expression | Result | Units |
|---|---|---:|
| `P . R` | `0001 222` | 7 |
| `R . P` | `0001` | 4 |
| `R * P` | `0001 1112 222` | 11 |
| `P * R` | error | |

**`P . R` fits the rhythm to the pitches.** The rhythm repeats. It stops at an `x` that would read past the last pitch. It also stops at the end of the pass that used the last pitch. Draft 1 did not have the second stop. Without it, `[0,1,2] . <r,x>` ends on a rest that belongs to a fourth note.

**`R . P` fits the pitches to the rhythm.** The rhythm plays once. The pitches repeat if an `x` needs more. The place carries across repeats: `(R : 4) . P` is `0001 2220 1112 0001`.

**`R * P` starts the rhythm at each pitch in turn.** Each copy can read ahead. A copy stops before it reads past the last pitch.

**`P * R` is an error for now.** Draft 1 gave `012 222 222 012`. We found no music that asks for it, and it stretches whole phrases by uneven amounts. The useful part is already `P, P * |2, <r|3>`. We can add a meaning later and break nothing.

**Unfinished endings stay.** `0001 222` and the last copy of `R * P` end on pickups with nothing after them. Dropping the incomplete group would lose the 2.

**A rhythm must be able to finish.** The first `o` acts as an `x`, so `[4] . <o,o,o>` is `4 4 4`. With more pitches, a rhythm with no `x` never leaves the first one: `[0,1,2] . <o>` would play 0 for ever. That is an error. So is `[4] . <r>`, which never plays the pitch. `<o> . [0,1,2]` is legal, because there the rhythm plays once.

## Bound or late: the name decides

Name the bon, and the rhythm belongs to the motif. Name the rhythm, and it belongs to whatever passes under it. We need both.

```crux
A = [0...5] . <x,x,o,x>       // 0 1 1 2 3 4 4 5
A \ -1                        // 1 1 2 3 4 4 5      bound: the rhythm keeps its place

groove = _ . <x,x,o,x>
[0...5] \ -1 groove           // 1 2 2 3 4 5 5      late: the rhythm flows again
```

`_ . <x,x,o,x>` on a line of its own does the second for a whole voice.

## Operations on a bon

Each operation finds its own half.

| Pitches | Rhythm | Both |
|---|---|---|
| `* 4`, `^ -1`, `. [0,1]` | `* \|2`, `d`, `a` | `rev`, `:`, `,`, `\`, `@`, `~`, `p`, `z` |

`* 4|2` raises the pitches by 4 and doubles the rhythm. Here `4|2` is not a note. It is a **transform**, and a transform can carry time. So `Dux ^ -1 * 4|2` keeps its spelling and its meaning. Splitting the real `Dux` of BWV 1079 into two halves, doubling the rhythm and joining them gives the same 78 pips.

### A bon counts its acts

Repeats and rests count. With `T = [4,2] . <x,o,o,x|8>`:

```crux
T.count              // 4
T . [0,1]            // 4 5 4 3|8
T \ -1               // 4 4 2|8
```

### Reading the halves

```crux
T.pips               // [4,2]
T.acts               // <x,o,o,x|8>
T.pips . T.acts      // T
```

`T.pips . [0,1] . T.acts` changes the pitches before the rhythm: `4 4 4 3|8`.

Two rules keep this true.

1. A bon remembers whether each of its acts was an `x` or an `o`.
2. An `o` that no longer repeats the note before it becomes an `x`. This covers `T . [0,1]` and `T \ -1`.

### `@` replaces the half you name

```crux
T @ [@-1 <x|4>]          // new act, same pitch
T @ [@-1 7]              // new pitch, same act
T @ [@-1 ([7] . <x|4>)]  // both, in parentheses
T @ [@-1 []]             // removes the pip and its time
```

A rest has no pitch to attack.

- `<x|4>` on a rest leaves it a rest and makes it four units long. So `hold` works on a phrase that ends in a rest.
- `7` on a rest makes it a note of the same length.

The second line of the example is a change. Today `@-1 7` also sets the length to 1. In an existing program with no rhythm mots it must keep today's meaning until the library moves.

### Errors

| Written | Why |
|---|---|
| `T . <x,o>` | T already has a rhythm |
| `R . S`, `R * S` | Two rhythms. No meaning chosen yet |
| `R ^ -1`, `R ...` | A rhythm has no pitches |
| `P, R` | A rhythm cannot join pitches with a comma, unless it is only rests |
| `[0,r,2]` | Rests belong to rhythm. The message gives `[0], <r>, [2]` |
| `R.pips` | A rhythm has no pitches |

The first message names the way out:

```text
T is a bon mot, so it already has a rhythm. To replace it, write T.pips . <x,o>
```

A groove for voices that can hold bons is `_.pips . <x,x,o,x>`. On a pitch mot `.pips` is the mot itself, so this form always works.

`P, T` is legal. The pitch mot takes one unit for each pitch, and the result is a bon.

## Retrograde

A timescale of `-1` goes away. `rev` replaces it. It is a word, so it applies to everything on its left, as `* |-1` does.

```crux
[4,2] rev . <x,o,o,x>          // 2 2 2 4      melody backward
[4,2] . (<x,o,o,x> rev)        // 4 2 2 2      rhythm backward
([4,2] . <x,o,o,x>) rev        // 2 4 4 4      the sound backward
```

**Reversing a rhythm.** Flip the acts. Then the first attack of each pitch becomes the `x`. So `<x,o,o,x> rev` is `<x,x,o,o>`. A plain flip would give `<x,o,o,x>` again and the wrong sound.

**Ornaments turn around too,** on a pitch mot and on a bon. The sound comes back exactly backward.

```crux
([[1,0]/,0] . <x,x>) rev       // 0  0|/2 1|/2
([[1,0]/,0] . <x,o,x>) rev     // 0  0  0|/2 1|/2
```

In the second line the `o` comes back as an `x`. It now comes before its ornament, so each of them needs an `x`.

On a pitch mot, `rev = _ p [_.count - 1...0]` already works. A rhythm needs the rule above, so `rev` must be built in. A program that defines its own `rev` keeps it.

`fold` stays a user operator, as in Etude 4: `fold = _, _ rev * $`.

## Grammar

```ohm
rhythmLiteral = "<" hspace* rhythmPip (hspace* "," hspace* rhythmPip)* hspace* ">"
rhythmPip     = (rhythmAct | rhythmGroup) (hspace* "|" hspace* rhythmScale)?
rhythmGroup   = rhythmLiteral (hspace* "/")?
rhythmAct     = ("x" | "o" | "r") ~(alnum | "_")
rhythmScale   = (digit+ hspace*)? "/" hspace* digit+  -- fraction
              | digit+ "." digit+                     -- decimal
              | digit+                                -- whole
              | "$"                                   -- hole
              | ident                                 -- name
```

I tried these rules on a scratch copy of the grammar, for parsing only. Four places need a change.

- `PriExpr` takes the literal as an operand.
- `AtIndexEntry` takes it as a replacement.
- `CallItem` must refuse a bare literal. Without that, `A up <x> B` stops being an elision.
- `memberProp` takes `pips` and `acts`. No library program uses either word as a name.

With these, `<>`, `<2>`, `<?>` and `<Tail>` still parse as elisions. The full test suite gives the same result with the new rules and without them. Add the literal to `gNoCalls` too, for its error messages.

- Between two operands, angle brackets are always an elision. `A <x,o> B` is an error, as an unknown elision is today.
- After a user operator, put a rhythm in parentheses: `A up (<x>)`.
- Durations must be above zero. Reject a zero divisor.
- `<xoox>`, `<>` and `<x-->` are not rhythms.

## What moves in the library

Counted on unet.run on 22 December, 202 programs.

| Change | Programs | State |
|---|---:|---|
| `.j` | 34, with 305 uses | 30 of the uses are inside `@`. No conversion tried |
| Negative timescale | 46, before the Etude 4 edit | Most are a single `* [k \| -1]` |
| The list form `[0, k \| -1]` | 9 of the 46 | All 9 give the same notes with `fold`. Etude 4 is already saved |
| Other lists with `\| -1` | 3 of the 46 | Scarlatti 461, Maple Leaf Rag, Multi Duration Transform. Not tried |
| A second rhythm on a line that has one | 4 | Inventions 5 and 14, two BWV 1080 canons. Read these by hand |

Rests are in 111 programs. We fix these later, by hand where a script cannot.

| Rests | Programs | What changes |
|---|---:|---|
| Alone or at the edge of a phrase | 51 | `[r\|8]` becomes `<r\|8>` |
| Between notes | 60, and 39 of those have the tag `bot` | Split the phrase, or move the rests into a rhythm |

Two groups in those 111 need a person.

- **21 programs add a rhythm to a line that already has rests.** Under the new rules that is a second rhythm, so it is an error. Most are the machine-made survey reductions. Woolies is the hard one: its rests fall in shifting places under a repeating rhythm.
- **4 programs have a rest on the right of an operator:** Terry Riley In C, Melodic Minor Pattern, Something and Infinity.

`@` has 166 entries. 111 change only the pitch, so this plan does not touch them. 36 set or scale one length, and 26 of those work on the last note. Short figures can say it in the rhythm: `<x,o,o,x|8>`. Long ones need two names that three BWV 846 programs already define:

```crux
hold = _ @ [@-1 <x|$>]       // today: _ @ [@-1 .j $]
lean = _ @ [@0 <x|$>]        // today: _ @ [@0 .j $]
```

Put them in a library file. They run in Crux 15 in today's spelling, so this does not have to wait.

## Compatibility

- Add rhythm mots beside the present operators. Keep `.j`, `| -1`, `[4|3,2]` and `r` in a pitch mot running until the library has moved.
- Read `[4|3,2]` as an older spelling of the bon `[4,2] . <x|3,x>`, and `[4,r,2]` as `[4,2] . <x,r,x>`. A bon counts its rests, as a mot does today.
- The new rules apply only where a rhythm literal is used, so old programs keep their notes.
- A run still returns pips with `step`, `timeScale`, `tag` and `diad`. Golden, Wad and Lup need no change to play a bon.
- Removing `.j`, the negative timescale and `r` in a pitch mot is a major version. Do it last.

## `* |2` on a rhythm

`R * |2` must give a rhythm twice as long. `R * [4]` must give a bon that plays R at pitch 4.

Today `|2` is stored as `0|2`: step 0, length 2. Read that way, `R * |2` would play R at pitch 0. So a pip written with no number must keep a mark that says "time only". The mark must survive a name: `slow = |2`, then `R * slow`. This is work for the builder and changes nothing that Andy writes.

## Still open

### The downbeat

This plan does not say where the bar is. The opening of the Fifth and passage D differ here: `<x,o,o,x|8>` and `<x,o,x,x|4,x>`. Andy hears three pickups into a downbeat in both. In both, each falling third starts in the pickup and ends on a downbeat. No rule above can state that. Leave metre and landmarks for later, but do not count this example as solved.

## Order of work

Each step is one PR and leaves the tests green.

1. **Grammar and values.** The literal, nesting, names, comma and repeat. `.count` and `.duration`. Elisions and calls as tested above.
2. **Joining.** `P . R` and `R . P`, with ornaments, rests and both stops. The comma with rests. A rhythm alone is silent.
3. **Bons.** The `x` and `o` memory, `.pips` and `.acts`, counting, `@`, and the errors.
4. **`rev`, `R * P` and `R * |2`.** The "time only" mark comes first.
5. **Tools.** Trace, fold and the cost model. The decomposer and the refactoring search write `.j` today.
6. **The library and the docs.** A migration script that keeps a rewrite only when the notes stay the same. Then the grammar reference, the manual and the agent guide.
7. **Removal.** `.j`, the negative timescale and `r` in a pitch mot become errors that name the new form.

### Checks

- Every example in this plan, as a test.
- `T.pips . T.acts` equals T after any mix of drop, rotate, repeat, transpose and replace.
- `T rev` is the sound of T backward, ornaments included. `T rev rev` sounds the same as T. With no ornaments it is T, marks and all.
- The [Beethoven reduction](../../examples/beethoven-fifth-opening.crux), rewritten with rhythm mots, gives the same notes.
- All existing programs give the same notes until step 7.

A small model of these rules, outside the repo, passed the second and third checks on random bons, about 25,000 or more for each. It produced the results in the comments above, except where a comment says "as today".
