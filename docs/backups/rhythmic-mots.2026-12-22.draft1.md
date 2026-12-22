# Rhythmic mots

Design plan · 22 December 2026 · Crux 15.3.0

**Status.** This plan revises the notation in the [design history](../../NOTES.md#rhythmic-mots). It keeps the four mixed operations. Crux 15.3.0 does not yet run rhythmic mots.

## A mot is a series

A pitch mot gives a series of displacements. A rhythmic mot gives a series of actions, each with a duration. Move explicit timescales from pitch mots to rhythmic mots. Keep `/` in pitch mots for relative subdivision.

```crux
dna = [4,2]
held = <x|3,x>
knock = <x,o,o,x>
sustained = held . dna
repeated = knock . dna
```

Both readings give the same pitch at each time unit. Listen for the attacks.

```text
unit              0  1  2  3
pitch             4  4  4  2
held attacks      ↑        ↑
knock attacks     ↑  ↑  ↑  ↑
```

Today Crux writes the first reading as `[4|3,2]`. In the new reading, `x|3` attacks 4 once and holds it for three units. Each `o` in the second reading attacks 4 again. The timescale replaces the old sustain action `-`. It never counts attacks.

Keep the two series separate until they meet. A composer can change the pitches and keep the articulation, or change the articulation and keep the pitches. The result still carries the timing that Crux needs to place voices, fill frames and report durations.

## Three actions and an optional timescale

| Action | What happens | Pitches consumed | Attacks |
|---|---|---:|---:|
| `x` | Advance to the next pitch and attack it | 1 | 1 |
| `o` | Attack the current pitch again | 0 | 1 |
| `.` | Stop the sound and rest | 0 | 0 |

Each rhythmic pip takes one unit by default. The host sets the length of that unit with `#quanta`. A timescale sets the length of the sound or silence. For example, `<x|/2,o|/2,x|2>` gives three attacks at times 0, ½ and 1. The last note ends at 3.

Start just before the first pitch (index −1), in silence. The first `x` takes the first displacement. Two successive `x` actions on equal pitches still make two attacks. A rest leaves the current pitch available for a later `o`.

```crux
<x|2,.|2,o,x> . [4,2]
```

```text
unit         0  1  2  3  4  5
sound        4  —  ·  ·  4  2
attack       ↑           ↑  ↑
```

Four rhythmic pips consume two pitches, make three attacks and last six units. Count pips for `.count` and add their timescales for `.duration`.

## What stays with pitch

Keep the upper neighbour in the pitch figure.

```crux
[0...5] . [[1,0]/,0]
```

Here `[1,0]/` shares one position between the neighbour and its resolution. The next position has one pitch. With unit durations, six positions give nine attacks in six units.

The rhythm says how long a position lasts. The subdivision says how the pitches share that span. If the pair receives three units, each pitch gets one and a half. We still need to decide how Cog and Fan address a group and how `o` acts on it.

## The fourth attack in Beethoven

Start each excerpt at the first pickup. One unit is an eighth note.

```crux
pickup = <x,o,o>
opening = (pickup, <x|8>) . [4,2]
knock = pickup, <x>
B = (knock : 3) . [4,2,5,4,9,7]
D = <x,o,x,x|4,x> . [11,10,9,8]
```

The opening and B share the three pickups. D takes a new pitch on the third attack. In all three excerpts, the fourth attack falls three eighths after the first. It lasts eight eighths in the opening, one in B and four in D.

## Cog and Fan

Use unit durations for the first comparison. The tables omit commas and use spaces to show groups.

```crux
P = [0,1,2]
R = <x,o,o,x>
```

| Expression | Actions | Sounding steps | Units |
|---|---|---|---:|
| `P . R` | `xoox xoo` | `0001 222` | 7 |
| `R . P` | `xoox` | `0001` | 4 |
| `P * R` | `xxx ooo ooo xxx` | `012 222 222 012` | 12 |
| `R * P` | `xoox xoox xoo` | `0001 1112 222` | 11 |

### Cog (`.`) takes its extent from the left

- **`P . R` gives these pitches a rhythm.** Cycle R. Stop just before an `x` would ask for a pitch past the end of P. Play the two reattacks of 2, even though the last `x` has already consumed 2.
- **`R . P` gives this rhythm some pitches.** Play R once. Cycle P whenever an `x` needs another pitch.

Repetition on the right can be redundant. `P . (R : 4)` gives the same seven units as `P . R`. Repetition on the left extends the result. The pitch position carries across copies.

```text
(R : 4) . P
actions     xoox xoox xoox xoox
steps       0001 2220 1112 0001
```

### Fan (`*`) applies each right pip to the whole left mot

**`P * R` expands each rhythmic pip to the width of P.** Repeat each pip, including its timescale, `P.count` times. Read the resulting rhythm against cycling P, with one continuous pitch position. Each `xxx` traverses P. The next `o` repeats 2, the pitch we just heard.

```crux
[0,2,4] * <x,o|2,x,.>
```

```text
pips       x x x   o|2 o|2 o|2   x x x   . . .
sound      0 2 4   4 — 4 — 4 —   0 2 4   · · ·
```

Each reattack lasts two units. The result lasts 15 units. This changes the earlier Fan example. A separate hold action gave three quick reattacks and then three holds.

**`R * P` starts a copy of R at each pitch of P.** The first `x` of copy i takes P[i]. Further `x` actions read ahead within that copy. Stop the copy before it would read past P. Start the next copy one pitch further along, regardless of how far the previous copy reached.

```text
Start at 0     x o o x      0 0 0 1
Start at 1     x o o x      1 1 1 2
Start at 2     x o o        2 2 2
```

The last copy has no fourth attack. There is no wrap to 0. The 1 at the end of the first copy and the 1 starting the second are separate attacks.

## Grammar

Use angle brackets in operand position. Separate rhythmic pips with commas. Allow horizontal space around each pip and the pipe. Keep names, repeats and other operations outside the brackets.

```crux
pickup = <x, o, o>
opening = pickup, <x | 8>
opening . [4,2]
```

Inside the literal, a comma separates pips. Outside, it joins two rhythmic mots before playback. Neither use resets the pitch. For example, `(<x>, <o|2>)` gives the same actions and durations as `<x,o|2>`.

Suggested lexical rules for [the Ohm grammar](../../src/grammar.js) follow. Add the literal as a primary expression in both parser variants.

```ohm
rhythmLiteral = "<" hspace* rhythmPip (hspace* "," hspace* rhythmPip)* hspace* ">"
rhythmPip = rhythmAction (hspace* "|" hspace* rhythmScale)?
rhythmAction = "x" | "o" | "."
rhythmScale = (number hspace*)? "/" hspace* number  -- fraction
            | number                               -- scalar
```

For the first version, check that each duration is positive after parsing. Read `|/2` as `|1/2`. Reject zero denominators. In `<x|/2>`, the slash belongs to the fraction. The postfix slash in `[1,0]/` subdivides a span.

Write three rests as `<.,.,.>` or one long rest as `<.|3>`. Only the first has three pips. Reject `<xoox>`, `<x--x>` and `<...>` as rhythm literals.

Keep the existing order from tightest to loosest. Postfix operators come first, then binary operators and calls, zip, elision and comma.

| Position | Example | Reading |
|---|---|---|
| Operand | `R = <x,o,o,x>` or `P . <x>` | Rhythm literal |
| Infix | `A <x> B` or `A <xoox> B` | Elision with a named phrase |
| Infix | `A <> B`, `A <2> B`, `A <?> B`, `A <2?> B` | Existing elisions |
| User operator | `A myop (<x>)` | Explicit rhythm argument |

Keep `<>` for elision only. Preserve errors for malformed elisions. A name such as `x`, `o` or `xoox` still works outside the literal.

**Watch the tail of a user operator call.** Today `CallItem` can read a primary expression and stops at an elision. A new primary could swallow `<x>` in `A myop <x> B`. Preserve that elision. Parentheses give the caller an unambiguous rhythm argument. Test this before widening `PriExpr`.

## Compatibility

Retire explicit timescales from pitch displacement mots in stages. First add rhythmic mots alongside the current pitch operators and `.j`. Keep existing scores playable with the same timing. Decide how to migrate those scores before removing any syntax.

## Decisions still open

- **Missing pitch.** What should a leading `o` do before the first `x`? Can a new Fan copy inherit pitch or sound? Rotation can expose both questions.

- **Termination.** In `P . R`, a rhythm without `x` can never exhaust P. Decide how to handle this case and empty operands. No operation may cycle forever.

- **Pitch attributes.** Decide how a rhythm treats source rests, chords, keys and legacy timescales. Does one `x` take the whole subdivided figure? Does `o` replay the figure or its last pitch?

- **Further operators.** Should rotation move one action or a whole group from one `x` to the next? Should tie merge `<x,o|2>` into `<x|3>`? Compare reversing the pips of `<x,o,o,x>` with reversing its two groups, which gives `<x,x,o,o>`.

- **Time and grouping.** Leave postfix `/` on rhythms, nesting, weights, delay, anticipation, landmarks and meter for later discussion.

## Proposed order of work

Each step depends on the previous one. Keep the examples in this plan as checks for the eventual implementation.

1. **Grammar and values.** Add the literal and a distinct rhythm value. Support names, comma and repeat. Test both parsers, elisions, calls, commas, spaces, fractions and invalid literals. Check pip counts and durations separately.

2. **Realization and Cog.** Resolve the missing-pitch, termination and source-attribute questions first. Compare `<x|3,x> . [4,2]` with `[4|3,2]` and check the extra attacks in `<x,o,o,x> . [4,2]`. Test both directions, rests, fractions, subdivision and repetition across a boundary.

3. **Fan.** Check the four rows above and the example with rests. Test a rhythm that looks ahead three pitches. Check the final partial copies. Play the last pip in full.

4. **Musical checks and documentation.** Compare the [Beethoven reduction](../../examples/beethoven-fifth-opening.crux) with the readings in the [research note](../reduction-relationships.md#rhythm-across-the-two-thirds). Check attack times, pitches, rests and lengths. Check that Fold can trace a repeated attack to its pitch and action. Update the grammar reference, manual and examples once the behavior works.

Run the existing regression suite and build against each change. Keep existing scores playable. Treat host changes and automatic discovery of rhythm patterns as separate decisions.
