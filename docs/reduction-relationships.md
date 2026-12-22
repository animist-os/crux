# When does a displacement deserve a name?

Research note · 22 December 2026 · Crux 15.2.1

**Question for automated reduction.** Given several programs that reproduce the same music, which relationships should we show a musician? A search can find dozens of ways to derive three notes. The harder problem is deciding which of those findings deserve attention.

## Two readings can coexist

The starting point was Andy's recollection of studying Beethoven's Fifth in a Schenker class. Even while following the structural analysis, he heard a possibility. Could the whole thing grow from a descending third?

A structural reading asks which events support a passage across different spans of time. A generative reading asks which ideas give rise to other ideas. A structurally subordinate event can embody a generative idea that recurs across the work. Crux can describe both readings. We need a way to preserve links that cross the branches of a hierarchy.

A pip carries a **displacement** along with its timing and other attributes. A displacement coincides with a scale degree when applied to the root. Elsewhere its point of application matters. Naming one lets us follow it as it moves between roles, even when the resulting pitches differ.

## Beethoven — the same two thirds, twice organized

[Run the opening reduction](../examples/beethoven-fifth-opening.crux). This is a reading of the supplied excerpt. The larger claim about the symphony remains open.

```crux
x = -2
y = [x / 2]
dn = [0, x]
dna = dn * 4
```

Separate the displacement, the gesture that realizes it and the placement of that gesture. The repeated attacks in `nug` elaborate the first pip of `dna`. Now remove rhythm and register for a moment.

| Passage | How the two thirds meet | Displacements |
|---|---|---|
| T | Play one, then its transposition by y | 4, 2 · 3, 1 |
| D | Alternate between the same two thirds | 4, 3, 2, 1 |

The listener can hear a descending scale in D. The reduction also lets us hear the two gestures of T moving through one another. This gives a reason to name `y` even if we leave its value independent of `x`.

There are three separate claims here. A search should allow us to accept each independently.

1. **Share y across T and D.** The same offset relates two thirds under two different ways of ordering them. Both passages support this reading.
2. **Derive y from x.** The contraction in `ap_nug` also halves the third. That makes the ratio worth investigating. A step is common enough that the two appearances could still be independent.
3. **Use x as the factor in up.** In `dn ^ x`, the same number supplies both an interval and a multiplier. A descending third yields an ascending fifth. The numerical identity alone gives little evidence for coupling those roles.

The third claim has an unusually strong consequence. With a fixed factor of −2, the final displacement is −2x. With `x` as factor it is x². Change x to −4 and the alternatives give +8 and +16. Both gave +4 in the original. Which behavior would we want to preserve in a variation? This is an audition question, separate from any claim about Beethoven's intentions.

### Rhythm across the two thirds

Put rhythm back into the [opening reduction](../examples/beethoven-fifth-opening.crux). Count eighths from 0, including the initial rest. Hear each group of four eighths as a bar of 2/4. The fourth attack in each row falls on beat one.

| Passage | Three pickups | Fourth attack | Onset in eighths | Length in eighths |
|---|---|---:|---:|---:|
| T, first statement | 4 4 4 | 2 | 4 | 8 |
| B, successive statements | 4 4 4 · 5 5 5 · 9 9 9 | 2 · 4 · 7 | 28 · 32 · 36 | 1 each |
| D, first statement | 11 11 10 | 9 | 60 | 4 |

All twelve attacks in B have equal lengths. Andy still hears three pickups into each downbeat. In D the third pickup comes from the other descending third. The rhythmic group crosses the two pitch figures. The onsets come from this Crux program. The grouping records a listening judgment.

The proposed [rhythmic mots](plans/rhythmic-mots.md) let us ask where the repeated attacks belong. These expressions describe the excerpts starting at the first pickup. Compare the first four actions across the three readings.

```crux
knock = <xoox>
opening = (knock, <------->) . [4,2]
B = (knock : 3) . [4,2,5,4,9,7]
D = <xoxx---x> . [11,10,9,8]
```

The opening and B share `knock`. D changes its third action from a reattack to an advance. All three place the fourth attack three eighths after the first. The [design history](../NOTES.md#rhythmic-mots) explains how this led to separate pitch and action series.

## Bach — a boundary that hid a repetition

In the [BWV 543 Fugue](../examples/bach-bwv543-fugue.keylane.crux), the first reduction ended `Sweep` after ten attacks. Two more attacks reveal a twelve-note phrase that immediately repeats a step lower. Here is an alternative spelling of all 35 pips of `Fig1`. The names refer to local offsets.

```crux
home = 0
below = -1
above = 1
pair = [below, home]
turn = [home, below, above]
rise = pair, above
answer = turn ^ -1 * above
phrase = turn, rise * [above, 2], answer
tail = rise * [below, below, home], pair
Fig1 = phrase * [home, below], tail
Fig1
```

The phrase ends with an inverted transposition of its opening. The tail takes up the rising figure again and ends with its first two notes. The longer repetition gives us a reason to move a boundary. The local links give us reasons to keep looking inside it.

### Four correct answers to the wrong question

Each expression below produces `[-1, 0, 1]` from `turn = [0, -1, 1]`. The final column shows what Crux produces after changing just the middle pip to −2.

| Expression | What the rule preserves | Result for [0, −2, 1] |
|---|---|---|
| <code>turn ~ -1 * &#124;-1</code> | The three original pips in a different order | −2, 0, 1 |
| `turn \ -1 ...` | A filled path after dropping the first pip | −2, −1, 0, 1 |
| `turn p 1 * [turn.indexes]` | The starting displacement and the number of pips | −2, −1, 0 |
| `turn ~ 1 . turn` | Sums of cyclic neighbours | −2, −1, 1 |

For a triplet a, b, c with sum S, the last expression gives a+b, b+c, c+a. These are S−c, S−a, S−b. Every zero-sum triplet therefore gives an inverted rotation. The self-interaction looks distinctive until we ask how often the algebra supplies it for free.

A useful next observation would be a **different** source figure elsewhere in the score whose partner follows the same rule. A triplet with nonzero sum could distinguish the cyclic sums from a plain inverted rotation. Another exact copy of the original pair cannot do that.

## A proposed way to rank derivations

The working hypothesis is that **independent musical evidence should pay for complexity**. A second role is a good reason to propose a name. Giving the same number a second job in the program cannot, by itself, validate that proposal.

Keep the [existing reduction score](reduction-survey.md) for description length, leverage and reuse. Report a separate assessment of the relationships. A longer program can expose a connection that a shorter one conceals.

1. **Check fidelity.** Compare pitch, onset, duration, rests and chord tones after applying the key lane. Report literal passages, exceptions and unmatched events separately. Mark any uncertain voice assignments.
2. **Group equivalent candidates.** Keep one representative of algebraically equivalent rules under the stated assumptions. Keep alternatives that agree only on this input. Record the first input on which they disagree.
3. **Count independent support.** Track source and target spans, voices, roles and transformations. A copied phrase carries its internal relationships with it. Count the copy as evidence for phrase recurrence, without counting every inherited link as a fresh discovery.
4. **Test the link.** Replace a shared displacement with independent constants, or replace a derivation with its literal result. Ask what other passage becomes harder to explain or predict. Charge for special cases, arbitrary selections and extra parameters.
5. **Estimate coincidence.** Search comparison passages with the same lengths, rhythms, displacement frequencies and pitch limits. Use the same operators and search budget. Compare the best matches from each search. Testing just the winning rule understates how many chances we gave ourselves.
6. **Keep competing readings audible.** Show the simplest faithful alternative beside a well-supported richer reading. Offer one edit that makes them diverge. A musician may prefer a transformation for composition even when the evidence for it as analysis is weak.

Initially, show these measures side by side. Avoid choosing weights until we know which measures predict a musician's judgment. Preserve a striking one-off as a conjecture even if a recurrence measure ranks it low.

## Where to resume

Start with a small ranking exercise before building a larger search. Give each pair the same source music and hide which program the search prefers.

- **Beethoven.** Compare independent offsets, shared y, y derived from x, and x reused as a multiplier. Change only one dependency at a time.
- **Bach.** Compare the ten-note and twelve-note boundaries. Then hold the twelve-note reading fixed and compare the four derivations of `rise` with a literal spelling.
- **Ask two questions separately.** Which version helps you hear a relationship in the original? Which version would you want to edit to make another piece?

The most informative disagreement may be a rule that musicians want to compose with but would hesitate to claim they heard. Should the reducer offer separate rankings for those two purposes?

No ranking experiment has been run. The examples establish equivalence on the supplied material. They leave the musical judgments open.
