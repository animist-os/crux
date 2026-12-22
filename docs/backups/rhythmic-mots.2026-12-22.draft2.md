# Rhythmic mots

Design plan · approved · 22 December 2026 · Crux 15.3.0

**Status.** This plan adds `flat` and `rev` and extends the existing `.j` operator. Crux 15.3.0 does not yet implement the new grammar.

Draft 1 is at `docs/backups/rhythmic-mots.2026-12-22.draft1.md`. The [design history](../../NOTES.md#rhythmic-mots) gives the background, in the older spelling (`<xoox>`, `-`, `.`).

Pitch, attack and duration can each change independently. Metre and the downbeat are left for later.

## Keep the core small

When a musical operation has a clear Crux definition, write it as a user operator.

| Where | What belongs there |
|---|---|
| Grammar and values | Rhythm literals, bons and two new properties, `.pips` and `.acts` |
| New primitive operators | `flat` and `rev`, both using the existing postfix call syntax |
| Existing operators | Extend `.`, `*`, `.j`, `p`, `@` and the other operations to the new values |
| [User library](#the-rhythmcrux-library) | `hold`, `lean` and `fold` |
| Score or library | Particular grooves and their variations |

The `flat` operator needs the pitch and timing of each sounding attack. The `rev` operator must reach inside a single act to reverse an ornament. Picking whole acts cannot do either job.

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

A pitch mot that plays with no rhythm gets one unit per pitch slot. An ornament shares that unit.

A bon remembers which pitch each act used. Two bons can sound the same and develop differently.

```crux
A = [4,2]     . <x,o,o,x|8>     // 4 4 4 2|8
B = [4,4,4,2] . <x,x,x,x|8>     // 4 4 4 2|8

(A.pips . [0,1]) . A.acts       // 4 4 4 3|8
(B.pips . [0,1]) . B.acts       // 4 5 4 3|8
```

The first reading puts repetition in the rhythm. The second puts it in the pitches. `A flat` gives B.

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
- An `o` with no pitch before it acts as an `x`. Record that first attack as `x` in the bon.
- A diad takes one `x`. An `o` repeats the whole diad, including the key context of the source pitch.
- A later `k` operation can change the key at a reattack. If its pitch context changes, give it its own `x`.

### Rests belong to rhythm

A pitch mot has no `r`. So an `x` always makes a sound, and a rhythm holds all of the silence.

```crux
<r|8>, [0,1]                        // silence, then a phrase
[0,1], <r>, [4]                     // a rest between notes
[0,1,4] . <x,x,r,x>                 // the same, as a rhythm
T, r, B, r:4                        // r alone is short for <r>
(<x,x,x,r,x,x,r> : 2) . [0]         // one pitch, all rhythm
```

A rhythm that is only rests can join pitches with a comma. It needs no pitches.

One thing goes away. Today `[0...4] . [0,r]` silences every second pitch: `0 r 2 r 4`. A rhythm does not skip pitches, so `[0...4] . <x,r>` gives `0 r 1 r 2 r 3 r 4 r`. The manual shows the old form twice.

### Nesting

A rhythm can stand inside a rhythm. With `/` it takes one unit in total. With no `/` it expands in place, as a nested pitch mot does.

```crux
[4,2,0] . <<x,x>/,x>                    // 4|/2 2|/2 0
[1,0,1,3,2,3,5,4,5] . <<x,x>/|3,x>      // three units for each pair, one for each single
[11,10,9,8] . <<x,o>,x,x|4,x>           // 11 11 10 9|4 8
```

A name can supply the group. The slash divides the full group into one unit, in proportion to its durations.

```crux
pair = <x,o>
[4,2] . <pair/,x>      // 4|/2 4|/2 2
```

There is no `x:2`. To consume two pitches, write `<x,x>`. To repeat one, write `<x,o>`.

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

Today `.j [|3,|]` in that place counts the nine notes. It gives 19 units. Keep that reading available for an open pitch mot. To set one duration per slot, bind the ornaments first.

```crux
P = [0...5] . [[1,0]/,0]
P .j [|3,|]                  // 9 notes, 19 units
(P . <x>) .j [|3,|]          // 6 acts, 12 units
```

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

**Empty inputs.** With no pitch slots, `[] . R` plays the initial rests and stops before the first attack. It takes at most one pass. Thus `[] . <r|2>` lasts two units and `[] . <x>` is empty.

For `R . []`, an attack without a pitch is an error. A rhythm of rests plays once. `R * []` has no starts. Two empty halves give an empty bon. An empty rhythm cannot exhaust a nonempty pitch mot.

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
| `* 4`, `^ -1`, `. [0,1]` | `* \|2`, `.j`, `d`, `a` | `flat`, `rev`, `:`, `,`, `\`, `@`, `~`, `p`, `z` |

`* 4|2` raises the pitches by 4 and doubles the rhythm. Here `4|2` is not a note. It is a **transform**, and a transform can carry time. So `Dux ^ -1 * 4|2` keeps its spelling and its meaning. Splitting the real `Dux` of BWV 1079 into two halves, doubling the rhythm and joining them gives the same 78 pips.

### A bon counts its acts

Repeats and rests count. With `T = [4,2] . <x,o,o,x|8>`:

```crux
T.count              // 4
T . [0,1]            // 4 5 4 3|8
T \ -1               // 4 4 2|8
```

### Derive the other counts

Use `.count` on the series you want to measure. Give each pitch slot one `x` to count slots. Flatten a bon and read its pitches to count sounding attacks.

```crux
P = [[1,0]/,0]
A = P . <x,o,x>        // 1|/2 0|/2 0 0
P.count                // 3 notes open to pitch operations
A.count                // 3 acts

S = P . <x>
S.count                // 2 positions for x

F = A flat
N = F.pips
N.count                // 4 sounding attacks
```

`R.count` counts acts after groups expand. For a bon, start with `P = T.pips` to count its pitch slots. The flattened pitch list skips rests and counts each diad once. `T.duration` includes rests.

### Reading the halves

```crux
T = [4,2] . <x,o,o,x|8>
T.pips                       // [4,2]
T.acts                       // <x,o,o,x|8>
T.pips . T.acts              // T

T @ [@0 7]                   // 7 4 4 2|8    change one attack
(T.pips @ [@0 7]) . T.acts   // 7 7 7 2|8    change its source
```

The halves describe the realized acts. Each `x` contributes one slot to `.pips`, including any ornament and its internal proportions. Each `o` refers to the landing pitch of the preceding group. A rest leaves that link intact.

```crux
U = <x,x,x,x> . [4,2]
U.pips                       // [4,2,4,2]
U.acts                       // <x,x,x,x>

V = ([4] . <x,r>) \ -1
V.pips                       // []
V.acts                       // <r>
V.pips . V.acts              // one unit of rest
```

After an edit, promote an orphaned or changed `o` to `x` if it can no longer repeat the last sounding pitch. Compare the step, diad and key. An explicit `x` stays independent even when two pitches coincide. Keep the original generating expression in the trace.

The reconstruction rule applies to one evaluation. With an unlocked name (`?=`), separate reads can draw different choices. Bind the result once with `=` before reading both halves.

### `flat` makes every attack independent

Use the sounding notes of a figure as the pitches of a new figure. The postfix word `flat` takes a bon and returns a bon.

```crux
T = [4,2] . <x,o,o,x|8>
F = T flat
F.pips                       // [4,4,4,2]
F.acts                       // <x,x,x,x|8>
F.pips . <x|3,x>             // 4|3 4 4|3 2

A = [[1,0]/,0] . <x|2,o|2,x>
B = A flat                   // 1 0 0|2 0
B.pips                       // [1,0,0,0]
B.acts                       // <x,x,x|2,x>
```

Expand each ornament into its sounding attacks with their actual durations. Give each attack an independent `x`. Keep each rest in place. Preserve onsets, durations, steps, diads, tags and keys. A diad remains one attack. Keep the trace back to the source of each note.

`T flat flat` equals `T flat`. Use `flat` on a bon only. A rhythm alone cannot supply the pitches to expand.

### `.j` borrows durations

```crux
T = [4,2] . <x,o,o,x|8>
R = <x|3,x|2>

T.pips . R                  // 4|3 2|2          two attacks, five units
J = T .j R                  // 4|3 4|2 4|3 2|2  four attacks, ten units
J.pips                      // [4,2]
J.acts                      // <x|3,o|2,o|3,x|2>
```

Read only the durations on the right. Cycle them over all acts on the left, including rests. A bon or rhythm supplies one duration per act. A pitch mot supplies one per open note, as in Crux 15. An empty right side leaves the left side unchanged.

On a rhythm or bon, `.j` keeps the value type, acts and pitch links. Scale the notes inside an ornament together. On an open pitch mot, keep the existing note-by-note operation. The timed result has an independent attack for each note.

```crux
<x,o,o,x> .j [|3,|]         // <x|3,o,o|3,x>
<x,o,x,x> .j [|3,|]         // <x|3,o,x|3,x>
<x,r,o> .j <r|2,x>          // <x|2,r,o|2>
```

### `@` replaces the half you name

```crux
T @ [@-1 <x|4>]          // new act, same pitch
T @ [@-1 7]              // new pitch, same act
T @ [@-1 ([7] . <x|4>)]  // both, in parentheses
T @ [@-1 []]             // removes the pip and its time
```

A rest has no pitch to attack.

- `<x|4>` on a rest leaves it a rest and makes it four units long. Use `.j` to change only its duration.
- `7` on a rest makes it a note of the same length.

On a rhythm, `@` replaces the selected acts directly. For example, `<x,o,o,x> @ [@2 <x>]` gives `<x,o,x,x>`. On a bon, replacing an `o` with `<x|4>` gives the same pitch an independent slot lasting four units.

The second line of the example changes the Crux 15 rule. Today `@-1 7` also sets the length to 1. Keep that behavior in the old grammar.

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
T already has a rhythm. Use T.pips . <x,o> to replace it. Use T .j <x,o> to set durations only.
```

A groove for voices that can hold bons is `_.pips . <x,x,o,x>`. On a pitch mot `.pips` is the mot itself. On a bon it discards the old rhythm, including rests. Use `_ .j R` to keep the rests.

`P, T` is legal. The pitch mot takes one unit for each pitch, and the result is a bon.

## Retrograde

A timescale of `-1` goes away. `rev` replaces it. It is a word, so it applies to everything on its left, as `* |-1` does.

```crux
[4,2] rev . <x,o,o,x>          // 2 2 2 4      melody backward
[4,2] . (<x,o,o,x> rev)        // 4 2 2 2      rhythm backward
([4,2] . <x,o,o,x>) rev        // 2 4 4 4      the sound backward
```

**Reversing a rhythm.** Mark the group that starts at each `x` and includes its reattacks across rests. Treat a leading `o` with no source as an `x` before grouping. Reverse the acts with their durations, including every rest. In each group, mark the first attack `x` and the others `o`. Equal pitches can belong to different groups.

```crux
<x,o,o,x> rev                 // <x,x,o,o>
<x|2,r,o|3,x> rev             // <x,x|3,r,o|2>
<o,o,x> rev rev               // <x,o,x>   initial o now explicit
A = ([4,4] . <x,o,x>) rev
A.acts                        // <x,x,o>
```

**Ornaments turn around too,** on a pitch mot and on a bon. The sound comes back exactly backward.

```crux
([[1,0]/,0] . <x,x>) rev       // 0  0|/2 1|/2
([[1,0]/,0] . <x,o,x>) rev     // 0  0  0|/2 1|/2
```

In the second line the `o` comes back as an `x`. It now comes before its ornament, so each of them needs an `x`.

### Why `rev` is a primitive

For a plain pitch list, `rev = _ p [_.count - 1...0]` works. A bon can hold several notes in one act.

```crux
T = [[1,0]/] . <x|2>     // 1 0
T.count                  // 1
T p [0]                  // 1 0
T rev                    // 0 1
```

There is only one index to pick. Keep `p` faithful to the selected act. Let `rev` reverse the notes inside it as well as the order of acts.

A score that defines its own `rev` keeps it. During migration, check whether that definition should also reverse ornaments and rhythm groups.

## Grammar

```ohm
rhythmLiteral = "<" hspace* rhythmPip (hspace* "," hspace* rhythmPip)* hspace* ">"
rhythmPip     = (rhythmAct | rhythmGroup) (hspace* "|" hspace* rhythmScale)?
rhythmGroup   = (rhythmLiteral | ident) (hspace* "/")?
rhythmAct     = ("x" | "o" | "r") ~(alnum | "_")
rhythmScale   = (digit+ hspace*)? "/" hspace* digit+  -- fraction
              | digit+ "." digit+                     -- decimal
              | digit+                                -- whole
              | "$"                                   -- hole
              | ident                                 -- name
```

The earlier parsing trial covered literal groups, calls and elisions. Repeat it with named groups and the new properties. Apply the changes to `gNoCalls` too.

- `PriExpr` takes the literal as an operand.
- `AtIndexEntry` takes it as a replacement.
- `CallItem` must refuse a bare literal. Without that, `A up <x> B` stops being an elision.
- Add only `pips` and `acts` to `memberProp`. Leave `slots` and `notes` available as ordinary names.
- Resolve `flat` and `rev` through the existing postfix call rules. User definitions take priority. Neither primitive needs a new token or precedence rule.
- Inside a rhythm, try the exact act letters first. Other names must resolve to rhythms. A name like `xoox` never expands into four letters.

Between operands, angle brackets always mark an elision. Keep `<>`, `<2>`, `<?>` and `<Tail>` in this position. Reject `A <x,o> B`.

- After a user operator, put a rhythm in parentheses: `A up (<x>)`.
- Durations must be above zero. Reject a zero divisor.
- Reject `<>` and `<x-->` as rhythms. For an undefined `<xoox>`, suggest `<x,o,o,x>`.

## What moves in the library

Counted on unet.run on 22 December, 202 programs.

| Change | Programs | State |
|---|---:|---|
| `.j` | 34, with 305 uses | Keep `.j`, including the 30 uses inside `@` |
| Negative timescale | 46, before the Etude 4 edit | Most are a single `* [k \| -1]` |
| The list form `[0, k \| -1]` | 9 of the 46 | All 9 give the same notes with `fold`. Etude 4 is already saved |
| Other lists with `\| -1` | 3 of the 46 | Scarlatti 461, Maple Leaf Rag, Multi Duration Transform. Not tried |
| Second rhythm | 4 | Check duration borrowing in Inventions 5 and 14 and two BWV 1080 canons |

Rests are in 111 programs. We fix these later, by hand where a script cannot.

| Rests | Programs | What changes |
|---|---:|---|
| Alone or at the edge of a phrase | 51 | `[r\|8]` becomes `<r\|8>` |
| Between notes | 60, and 39 of those have the tag `bot` | Split the phrase, or move the rests into a rhythm |

Check two groups in those 111 programs.

- **21 programs add durations to a line that already has rests.** Keep `.j` where the rests must stay in place. Check Woolies against its shifting rests.
- **4 programs use a rest as a right operand.** Check Terry Riley In C and Melodic Minor Pattern. Check Something and Infinity too.

Audit all 166 `@` entries. The 111 pitch replacements can reset a duration to one in Crux 15. Check the old duration before accepting a rewrite. Of the 36 entries that set or scale one length, 26 work on the last note.

## The rhythm.crux library

Put the two helpers from [BWV 846](../../examples/elision-bwv846.crux) and the fold from Etude 4 in `examples/libraries/rhythm.crux`. Use the existing [library mechanism](../user-libraries.md). The library calls the primitive `rev` and leaves it available to the score.

```crux
hold = _ @ [@-1 .j $]
lean = _ @ [@0 .j $]
fold = _, _ rev * $
```

Import the helpers in the score. Pass a duration with its pipe.

```crux
// #import rhythm.crux

<x,o,o> hold |4              // <x,o,o|4>
<x,r> hold |4                // <x,r|4>
[4,2] lean |3                // 4|3 2
[4,2] fold 1                 // 4 2 3 5
```

In Crux 15, `hold 4` reads pitch 4, which lasts one unit. `hold |4` sets four units.

## Compatibility

Use an explicit grammar version during migration. Keep Crux 15 as the default until the major release. Select the version before parsing. Adding an unrelated rhythm definition must never switch the meaning of another line.

- In Crux 15, preserve the old operators, properties and replacement rules. With `pips = [1,2]` and `A = [1,2]`, `A.pips` gives `[2,4]` by Cog.
- In the new grammar, `A.pips` reads a property. Flag old property collisions with `pips` and `acts`. Check local definitions of `rev` and `flat` before relying on the primitives.
- Keep `[4|3,2]` as a short spelling of `[4,2] . <x|3,x>`. Migrate `[4,r,2]` to `[4,2] . <x,r,x>` before retiring rests inside pitch mots.
- Compare `[4|3,2|8] @ [@-1 7]` in both grammars. Crux 15 gives `4|3 7`. The new bon gives `4|3 7|8`. To keep the old sound, replace both halves with `([7] . <x>)`.
- Keep the host playback record, including `step`, `timeScale`, `tag`, `diad` and key context. Test the existing Golden, Wad and Lup playback interface.
- Retire negative timescales and rests inside pitch mots at the major release. Keep `.j` in both grammars.

## `* |2` on a rhythm

`R * |2` doubles the durations of R. `R * [4]` uses the fan rule with one starting pitch and stops before a second pitch.

The parser already marks `|2` with `_pipeOnly`. The mark survives `slow = |2` in Crux 15. Audit the mark through evaluation, copying and calls. Check `R * slow` against `R * |2`. A written `0|2` has an explicit pitch.

## Beethoven as a musical test

Derive the opening, B and D from the same four acts. Keep the two descending thirds and their transpositions in the pitch material.

```crux
// #import rhythm.crux
knock = <x,o,o,x>
opening = knock hold |8
moving = knock @ [@2 <x>]
D_rhythm = (moving hold |4), <x>

[4,2] . opening                 // 4 4 4 2|8
(knock : 3) . [4,2,5,4,9,7]     // 4 4 4 2  5 5 5 4  9 9 9 7
[11,10,9,8] . D_rhythm          // 11 11 10 9|4 8
```

These excerpts start on the first pickup. In D the third attack advances to the other descending third. The fourth attack still comes three eighths after the first. Count eighths from zero in the complete [reduction](../../examples/beethoven-fifth-opening.crux). Check the fourth attacks at 4, 28, 32, 36 and 60.

## Still open

### The downbeat

This plan does not say where the bar is. The opening of the Fifth and passage D differ here: `<x,o,o,x|8>` and `<x,o,x,x|4,x>`. Andy hears three pickups into a downbeat in both. In both, each falling third starts in the pickup and ends on a downbeat. No rule above can state that. Leave metre and landmarks for later, but do not count this example as solved.

## Order of work

Each step leaves the tests green. Split a step into smaller PRs when needed.

1. **Values and compatibility.** Select the grammar version. Keep ornament boundaries, relative weights, pitch links and trace origins through evaluation. Audit `_pipeOnly`.
2. **Grammar.** Add literals, named groups, comma, repeat, counts and duration. Check calls and elisions in both grammars.
3. **Joining.** Implement both directions of Cog, both stops, rests, empty inputs and ornaments. A rhythm alone is silent.
4. **Bons.** Implement the two projections, edits, `flat` and the errors. Extend `.j` to rhythms and bons.
5. **Reversal and fan.** Add `rev`, `R * P` and `R * |2`.
6. **Tools.** Trace each attack to its source pitch and act, including an `o` after a rest. Teach Fold, the decomposer and refactoring search to distinguish equal sounds with different derivations.
7. **Library and docs.** Bundle `rhythm.crux` and test its imports. Compare each migrated program with its Crux 15 result. Keep only verified rewrites. Update the grammar reference, manual and agent guide.
8. **Major release.** Make the new grammar the default. Give migration errors for negative timescales and rests inside pitch mots. Keep `.j`.

### Checks

- Turn every example into a test, including the errors and both grammar versions.
- Check `flat` and `rev` without imports. Verify that `p [0]` preserves the single ornament that `rev` reverses.
- Import `rhythm.crux` for `hold`, `lean` and `fold`. Test local overrides and verify the derived counts with ordinary `.count`.
- For one evaluation, `T.pips . T.acts` equals T after drop, rotate, repeat, transpose, replace, `.j` and `flat`. Include empty and all-rest bons.
- Check that `T flat` preserves every playback event. Check idempotence, independent pitch slots, diads, key changes, rests and nested ornaments.
- Check `.j` on all three kinds. Include a trailing `o`, a rest and an ornament. Verify the two-attack and four-attack readings of T.
- `T rev` reverses the sound, ornaments included. `T rev rev` sounds the same as T. With no ornaments it is T, marks and all.
- Reproduce the complete Beethoven reduction, including rests and the 85-unit span. Derive the three rhythmic variants from `knock`.
- Compare onsets, durations, pitches, rests, diads and keys across the library. Replay the same choices for random programs. Check source links separately.

An earlier model outside the repo passed about 25,000 random checks each for reconstruction and reversal. Run those checks again on the revised rules. The earlier results do not cover `flat` or the extended `.j`.
