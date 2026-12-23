# Rhythmic mots

Design plan · draft 3 · 22 December 2026 · Crux 15.3.0

**Status.** Andy approved draft 1 on 22 December 2026. Draft 2 added `flat`, `rev` as a primitive and the `rhythm.crux` library. Draft 3 removes `.j`, gives `R . S` a meaning (durations multiply, letters combine), renames `flat` to `unpack` and makes the change a hard break with no second grammar. The downbeat is [still open](#still-open). Nothing here is built.

Drafts 1 and 2 are in `docs/backups/` (`rhythmic-mots.2026-12-22.draft1.md`, `.draft2.md`). The [design history](../../NOTES.md#rhythmic-mots) gives the background, in the older spelling (`<xoox>`, `-`, `.`).

Pitch, attack and duration can each change independently. Metre and the downbeat are left for later.

The number after `|` is a timescale. The duration of an act is its time after every timescale has multiplied.

## Keep the core small

When a musical operation has a clear Crux definition, write it as a user operator.

| Where | What belongs there |
|---|---|
| Grammar and values | Rhythm literals, bons and two new properties, `.pips` and `.acts` |
| New primitive operators | `unpack` and `rev`, both using the existing postfix call syntax |
| Existing operators | Extend `.`, `*`, `p`, `@` and the other operations to the new values. Remove `.j` |
| [User library](#the-rhythmcrux-library) | `hold`, `lean`, `fold` and `retime` |
| Score or library | Particular grooves and their variations |

The `unpack` operator needs the pitch and timing of each sounding attack. The `rev` operator must reach inside a single act to reverse an ornament. Picking whole acts cannot do either job.

## Three kinds of mot

A mot is a series. There are three kinds.

| Mot | Its members | Written |
|---|---|---|
| pitch mot | pips: displacements, with no time | `[4,2]` |
| rhythm mot | acts, each with a timescale | `<x,o,o,x>` or `xoox` |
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

The first reading puts repetition in the rhythm. The second puts it in the pitches. `A unpack` gives B.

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

A name can supply the group. The slash divides the full group into one unit, in proportion to its timescales.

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

Today `.j [|3,|]` in that place counts the nine notes. It gives 19 units and slips off the ornaments. `.j` [goes away](#changing-durations).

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

For `R . []`, an attack without a pitch is an error. A rhythm of rests plays once. `R * []` has no starts. Two empty halves give an empty bon. An empty mot has no kind, so `P . E` with an empty E leaves P as it is, as `P . []` does today.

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
| `* 4`, `^ -1`, `. [0,1]` | `* \|2`, `d`, `a` | `unpack`, `rev`, `:`, `,`, `\`, `@`, `~`, `p`, `z` |

`* 4|2` raises the pitches by 4 and doubles the rhythm. Here `4|2` is not a note. It is a **transform**, and a transform can carry time. So `Dux ^ -1 * 4|2` keeps its spelling and its meaning. Splitting the real `Dux` of BWV 1079 into two halves, doubling the rhythm and joining them gives the same 78 pips.

### A bon counts its acts

Repeats and rests count. With `T = [4,2] . <x,o,o,x|8>`:

```crux
T.count              // 4
T . [0,1]            // 4 5 4 3|8
T \ -1               // 4 4 2|8
```

### Derive the other counts

Use `.count` on the series you want to measure. Give each pitch slot one `x` to count slots. Unpack a bon and read its pitches to count sounding attacks.

```crux
P = [[1,0]/,0]
A = P . <x,o,x>        // 1|/2 0|/2 0 0
P.count                // 3 notes open to pitch operations
A.count                // 3 acts

S = P . <x>
S.count                // 2 positions for x

F = A unpack
N = F.pips
N.count                // 4 sounding attacks
```

`R.count` counts acts after groups expand. For a bon, start with `P = T.pips` to count its pitch slots. The unpacked pitch list skips rests and counts each diad once. `T.duration` includes rests.

### Reading the halves

```crux
T = [4,2] . <x,o,o,x|8>
T.pips                       // [4,2]
T.acts                       // <x,o,o,x|8>
T.pips . T.acts              // T

T @ [@0 7]                   // 7 4 4 2|8    change one attack
(T.pips @ [@0 7]) . T.acts   // 7 7 7 2|8    change its source
```

On a pitch mot, `.pips` is the mot itself and `.acts` is one `x` for each pitch slot.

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

### `unpack` makes every attack independent

Use the sounding notes of a figure as the pitches of a new figure. The postfix word `unpack` takes a bon or a pitch mot and returns a bon.

```crux
T = [4,2] . <x,o,o,x|8>
F = T unpack
F.pips                       // [4,4,4,2]
F.acts                       // <x,x,x,x|8>
F.pips . <x|3,x>             // 4|3 4 4|3 2

A = [[1,0]/,0] . <x|2,o|2,x>
B = A unpack                   // 1 0 0|2 0
B.pips                       // [1,0,0,0]
B.acts                       // <x,x,x|2,x>
```

Expand each ornament into its sounding attacks with their actual durations. Give each attack an independent `x`. Keep each rest in place. Preserve onsets, durations, steps, diads, tags and keys. A diad remains one attack. Keep the trace back to the source of each note.

`T unpack unpack` equals `T unpack`. A pitch mot unpacks as it plays with no rhythm, one unit for each pitch slot, so its ornaments become notes of their own:

```crux
P = [[1,0]/,0]
U = P unpack                 // 1|/2 0|/2 0
U.pips                       // [1,0,0]     three pitches, where P has two slots
```

A rhythm alone cannot supply the pitches to expand.

### Changing durations

There is no operator that overwrites durations. Three forms cover the work that `.j` did.

**`R . S` is Cog for two rhythms.** The result has one act for each act of R. S repeats over all the acts of R, rests included. Each timescale of R is multiplied by a timescale of S. The letters combine in the order `x`, `o`, `r`, and the later one wins. An empty mot has no kind, so an empty S reads as no pitches and gives the error of `R . []`.

| R has | S has `x` | S has `o` | S has `r` |
|---|---|---|---|
| `x` | `x` | `o` | `r` |
| `o` | `o` | `o` | `r` |
| `r` | `r` | `r` | `r` |

So an `x` in S changes only the timescale. An `o` turns an attack into a reattack. An `r` silences any act. A rest in R stays a rest. `<x>` leaves every rhythm unchanged, as `[0]` does for a pitch mot.

```crux
<x,o,o,x> . <x|3,x>          // <x|3,o,o|3,x>        timescales only
<x,r,o> . <x|2,x>            // <x|2,r,o|2>
<x,o,o,x|8> . <x|2>          // <x|2,o|2,o|2,x|16>   the same as * |2
<x,x,x,x> . <x,o>            // <x,o,x,o>            each pitch twice
<x,o,o,x> . <x,x,x,r>        // <x,o,o,r>            drop every fourth act
<x,r,o,x> . <o>              // <o,r,o,o>            the rest stays a rest; a first o acts as an x
```

The rules for acts apply to the result. A leading `o` acts as an `x`, and a rhythm must be able to finish. An `x` that becomes `o` or `r` no longer takes a pitch, so the pitches flow again when the rhythm joins them.

**A bon changes through its halves.** `T . S` stays an error, because T already has a rhythm. Read the acts, scale them and join them again. The attacks and the rests keep their places.

```crux
K = [4,2] . <x,o,o,x>
S = <x|3,x|2>

K.pips . S                   // 4|3 2|2          a new rhythm: two attacks
K.pips . (K.acts . S)        // 4|3 4|2 4|3 2|2  the old attacks, new durations
K retime S                   // the same, from rhythm.crux
```

Use only `x` in S for this. With `o` or `r` in S the acts need fewer pitches, so the rhythm repeats to use them all: `K retime <x,r>` gives `<x,r,o,r>` twice. To silence one act of a bon and keep the rest in place, use `@`.

**To set durations, write the rhythm.** `T.pips . <x|3,x>` replaces the whole rhythm. `T.pips` alone gives the pitches at one unit each. It holds each `x` once, so write `T unpack` first to keep the repeated attacks.

`* |2` scales every act. Inside `@` it scales one act and keeps its kind: `T @ [@-1 * |4]`.

### `@` replaces the half you name

```crux
T @ [@-1 <x|4>]          // new act, same pitch
T @ [@-1 7]              // new pitch, same act
T @ [@-1 ([7] . <x|4>)]  // both, in parentheses
T @ [@-1 []]             // removes the pip and its time
```

A rest has no pitch to attack.

- `<x|4>` on a rest leaves it a rest and makes it four units long.
- `7` on a rest makes it a note of the same length.

On a rhythm, `@` replaces the selected acts directly. For example, `<x,o,o,x> @ [@2 <x>]` gives `<x,o,x,x>`.

On a bon, a new act changes only the act it replaces. The acts after it keep the pitches they sounded.

- `<x|4>` on an `o` gives the same pitch its own slot, four units long.
- `<o>` on an `x` repeats the pitch before it. The pitch of the old `x` leaves `.pips`. An `o` after it that sounded the old pitch becomes an `x`.
- `<r>` on a note makes a rest. The same rule applies to an `o` after it.
- A replacement of several acts can hold one `x` at most. A second `x` needs a pitch, so replace both halves in parentheses.

To scale one act and keep its kind, write `@-1 * |4`. This works on an `x`, an `o` and a rest.

The second line of the example changes the Crux 15 rule. Today `@-1 7` also sets the length to 1. The migration script rewrites the entries that depend on it.

### Errors

| Written | Why |
|---|---|
| `T . <x,o>` | T already has a rhythm |
| `R * S` | Two rhythms. No meaning chosen yet |
| `R ^ -1`, `R ...` | A rhythm has no pitches |
| `P, R` | A rhythm cannot join pitches with a comma, unless it is only rests |
| `[0,r,2]` | Rests belong to rhythm. The message gives `[0], <r>, [2]` |
| `R.pips` | A rhythm has no pitches |

The first message names the way out:

```text
T already has a rhythm. Use T.pips . <x,o> to replace it. Use T.pips . (T.acts . <x|2>) to scale its durations.
```

A groove for voices that can hold bons is `_.pips . <x,x,o,x>`. On a pitch mot `.pips` is the mot itself. On a bon it discards the old rhythm, including rests. Use `_ retime S` to keep the acts and the rests and scale the durations.

`P, T` is legal. The pitch mot takes one unit for each pitch, and the result is a bon.

## Retrograde

A timescale of `-1` goes away. `rev` replaces it. It is a word, so it applies to everything on its left, as `* |-1` does.

```crux
[4,2] rev . <x,o,o,x>          // 2 2 2 4      melody backward
[4,2] . (<x,o,o,x> rev)        // 4 2 2 2      rhythm backward
([4,2] . <x,o,o,x>) rev        // 2 4 4 4      the sound backward
```

**Reversing a rhythm.** Mark the group that starts at each `x` and includes its reattacks across rests. Treat a leading `o` with no source as an `x` before grouping. Reverse the acts with their durations, including every rest. In each group, mark the first attack `x` and the others `o`. An ornament always needs an `x`. If the new order puts a reattack before its ornament, both become `x`. Equal pitches can belong to different groups.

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
- Resolve `unpack` and `rev` through the existing postfix call rules. User definitions take priority. Neither primitive needs a new token or precedence rule.
- Inside a rhythm, try the exact act letters first. Other names must resolve to rhythms. Draft 3 said that a name like `xoox` never expands into four letters. Since 23 December `xoox` is a rhythm and cannot be a name. See [Compact rhythm words](compact-rhythm-words.md). A score can still define `x`, `o` or `r` as a name, as the Beethoven reduction does with `x = -2`. Inside a rhythm those three letters are always acts.

Between operands, angle brackets always mark an elision. Keep `<>`, `<2>`, `<?>` and `<Tail>` in this position. Reject `A <x,o> B`.

- After a user operator, put a rhythm in parentheses: `A up (<x>)`.
- Timescales must be above zero. Reject a zero divisor.
- Reject `<>` and `<x-->` as rhythms. `<xoox>` is `<x,o,o,x>`.

## What moves in the library

Counted on unet.run on 22 December, 202 programs.

| Change | Programs | State |
|---|---:|---|
| `.j` | 34, with 305 uses | Remove. See the count below |
| Negative timescale | 46, before the Etude 4 edit | Most are a single `* [k \| -1]` |
| The list form `[0, k \| -1]` | 9 of the 46 | All 9 give the same notes with `fold`. Etude 4 is already saved |
| Other lists with `\| -1` | 3 of the 46 | Scarlatti 461, Maple Leaf Rag, Multi Duration Transform. Not tried |
| Second rhythm | 4 | Inventions 5 and 14 set a line to equal lengths: use `.pips`. The two BWV 1080 No. 5 canons give a line a new pattern: use `T.pips . <rhythm>` |

Each `.j` use was counted on 22 December by the durations on its left when the program ran in 15.3.0. No program was rewritten for this count.

| `.j` uses | Left side | New form |
|---:|---|---|
| 251 | Every duration is 1 | `P . <rhythm>`. With rests on the left (29 uses): move them into a rhythm R, then `R . S` |
| 18 | One note inside `@` that already has a length | `@i <x\|n>`, or write the length in the rhythm |
| 13 | A whole line set to one equal length | `T.pips`, then `* \|k` |
| 1 | An even line rescaled | `* \|2` |
| 23 | A line with mixed lengths gets a new pattern | `T.pips . <rhythm>`. Both BWV 1080 No. 5 canons. No rests on the left |

The other 12 uses inside `@` work on a note of length 1 and become `@i * |n`.

Rests are in 111 programs. We fix these later, by hand where a script cannot.

| Rests | Programs | What changes |
|---|---:|---|
| Alone or at the edge of a phrase | 51 | `[r\|8]` becomes `<r\|8>` |
| Between notes | 60, and 39 of those have the tag `bot` | Split the phrase, or move the rests into a rhythm |

Check two groups in those 111 programs.

- **21 programs add durations to a line that already has rests.** Every such line has unit durations. Move the rests into a rhythm R and scale it with `R . S`, so the rests stay in place. Check Woolies against its shifting rests.
- **4 programs use a rest as a right operand.** Check Terry Riley In C and Melodic Minor Pattern. Check Something and Infinity too.

Audit all 166 `@` entries. The 111 pitch replacements can reset a duration to one in Crux 15. Check the old duration before accepting a rewrite. Of the 36 entries that set or scale one length, 26 work on the last note.

## The rhythm.crux library

Put the two helpers from [BWV 846](../../examples/elision-bwv846.crux), the fold from Etude 4 and `retime` in `examples/libraries/rhythm.crux`. Use the existing [library mechanism](../user-libraries.md). The library calls the primitive `rev` and leaves it available to the score.

```crux
hold = _ @ [@-1 * $]
lean = _ @ [@0 * $]
fold = _, _ rev * $
retime = _.pips . (_.acts . $)
```

`retime` is for an S that holds only `x`. `hold` and `lean` scale one act. They run in Crux 15 as written. BWV 846 defines them with `.j` today, which sets the length. The two agree on a note of length 1.

Import the helpers in the score. Pass a duration with its pipe.

```crux
// #import rhythm.crux

<x,o,o> hold |4              // <x,o,o|4>
<x,r> hold |4                // <x,r|4>
[4,2] lean |3                // 4|3 2
[4,2] fold 1                 // 4 2 3 5
([4] . <x,o,r>) retime <x|2>     // 4|2 4|2 r|2
```

`hold 4` has no pipe, so it raises the last note by 4. `hold |4` makes it four times as long.

## Compatibility

This is a hard break. Crux 16.0 has one grammar, and there is no version switch. A migration script moves the library before the release, as for 3.0, 12.0, 13.0 and 14.0.

- During the build, `.j`, negative timescales and rests inside pitch mots keep running. They go in the last step. So the library plays on the build branch until it has moved.
- Two meanings change when their step lands, because one grammar cannot hold both. `A.pips` reads a property. Today, with `pips = [1,2]` and `A = [1,2]`, it gives `[2,4]` by Cog. And `@i 7` keeps the length of the note. Today it sets the length to 1.
- The script flags a score that defines `pips` or `acts`. It lists local definitions of `rev` and `unpack`, which take priority over the primitives.
- Keep `[4|3,2]` as a short spelling of `[4,2] . <x|3,x>`. The script rewrites `[4,r,2]` to `[4,2] . <x,r,x>`.
- `[4|3,2|8] @ [@-1 7]` gives `4|3 7` in Crux 15 and `4|3 7|8` in 16.0. To keep the old sound, the script replaces both halves with `([7] . <x>)`.
- The script keeps a rewrite only when the notes match 15.3.0. A program it cannot move stays on a list to fix by hand. After the release, a program that was not moved gives an error that names the new form.
- Keep the host playback record, including `step`, `timeScale`, `tag`, `diad` and key context. Golden, Wad and Lup take the new build at the release. Test their playback interface.

## `* |2` on a rhythm

`R * |2` doubles the durations of R. `R * [4]` uses the fan rule with one starting pitch and stops before a second pitch. A pip with a written pitch and a time does both: `R * 4|2` starts the rhythm at pitch 4 and doubles its durations. `R * 0|2` does the same from pitch 0.

The parser marks `|2` with `_pipeOnly`. Since 15.3.1 the mark stays on through names, calls, repeat, pick, a nested literal and a product of two time-only pips (`test/rhythm-groundwork.test.js`). A product with a pitch loses it. Check `R * slow` against `R * |2`. A written `0|2` has an explicit pitch.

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

1. **Values.** Done in 15.3.1. `/` marks the notes of one ornament, and `motSlots` reads the pitch slots from the marks and the times. The relative weights are the timeScales inside the slot. The time-only mark of `|2` stays on through names, calls, repeat, pick and products of time-only pips. `tools/library-notes.mjs` compares the library's notes with 15.3.0. Pitch links start in step 3, where the first bon is made.
2. **Grammar.** Done in 15.4.0. A rhythm is a Mot of pips with step 0 and the tag `x`, `o` or `r`, so the operators that move pips or scale time work on it as they are. A rhythm voice is silent already. `.` and `*` with a rhythm say "not built yet" until steps 3 to 5. Tests: `test/rhythm-literal.test.js`.
3. **Joining.** Done in 15.5.0. A bon is a Mot of ordinary notes and rests, one pip for each act. Hidden marks hold the act of each note and the notes of an ornament, and the result of a run has the ornament as notes again. An `o` whose note no longer matches the note before it is read as an `x` when the acts are read (step 4), so no operator has to promote it. Tests: `test/rhythm-join.test.js`.
4. **Bons.** Done in 15.6.0: `.pips`, `.acts`, `unpack`, `R . S`, `@` on a bon and the errors. `A.pips` and `@i 7` have their new meanings, and no library program changed its notes. `unpack` is bound as a user operator with the hole `_`, so a score's own definition takes its place. Tests: `test/rhythm-bon.test.js`.
5. **Reversal and fan.** Done in 15.7.0: `rev` on all three kinds, `R * P`, `R * [4]`, `R * 4|2`, and `P * R` as an error. Tests: `test/rhythm-rev-fan.test.js`.
6. **Tools.** Done in 15.8.0. The trace leads each note of a bon to its pitch and its act, also an `o` after a rest and each note of an ornament. The fold model, the metrics and the tiers run on bons. The cost model prices a rhythm. The decomposer, `findRepresentations` and the random generator write rhythm mots and `rev`, and no `.j`. `CruxDesugarRepeats` leaves the repeat of a rhythm literal, but not of a named rhythm. Telling apart equal sounds with different derivations is later work. The Golden panels that read the trace (hover, fold, mot) are not checked yet. Tests: `test/rhythm-tools.test.js`.
7. **Library and docs.** Done in 15.9.0, but for the hand fixes. `rhythm.crux` is in the bundles. `tools/migrate-rhythm.js` rewrites the old forms and keeps a rewrite only when the notes stay the same. On the library of 22 December 2026 it leaves 9 old forms in 5 programs (Reverse, Palindrome, Terry Riley In C, the Satie held tonic study, the Chopin changing spans study). These and the example programs of this repository get a rewrite by hand before step 8. The grammar reference, manual and agent guide describe rhythm mots. Tests: `test/rhythm-library.test.js`, `test/migrate-rhythm.test.js`.
8. **Crux 16.0.** Built in 16.0.0: `.j`, negative timescales and rests inside pitch mots each give an error that names the new form. The repository's own programs are migrated. Still to do: the hand fixes of step 7, the run of the script on unet.run, and the release. Tests: `test/rhythm-removed.test.js`.

### Checks

- Turn every example into a test, including the errors.
- Check `unpack` and `rev` without imports. Verify that `p [0]` preserves the single ornament that `rev` reverses.
- Import `rhythm.crux` for `hold`, `lean`, `fold` and `retime`. Test local overrides and verify the derived counts with ordinary `.count`.
- For one evaluation, `T.pips . T.acts` equals T after drop, rotate, repeat, transpose, replace, `retime` and `unpack`. Include empty and all-rest bons.
- Check that `T unpack` preserves every playback event. Check idempotence, independent pitch slots, diads, key changes, rests and nested ornaments.
- Check `R . S` with a trailing `o`, a rest and a group. Check all nine letter pairs, that `R . <x>` is R, and that `(R . S) . U` equals `R . (S . U)` when the length of U divides the length of S. Check `retime` on a pitch mot and on a bon with an ornament. Verify the two-attack and four-attack readings of K.
- `T rev` reverses the sound, ornaments included. `T rev rev` sounds the same as T. With no ornaments it is T, marks and all.
- Reproduce the complete Beethoven reduction, including rests and the 85-unit span. Derive the three rhythmic variants from `knock`.
- Compare onsets, durations, pitches, rests, diads and keys across the library. Replay the same choices for random programs. Check source links separately.

An earlier model outside the repo passed about 25,000 random checks each for reconstruction and reversal. Run those checks again on the revised rules. The earlier results do not cover `unpack`, `R . S`, the act replacements on a bon or the ornament rule for `rev`.
