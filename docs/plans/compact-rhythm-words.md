# Compact rhythm words

Design plan · draft 3 · 23 December 2026 · Crux 16.1.0

**Status.** Built on 23 December 2026. The version is 16.1.0: an earlier 16.0.0 without words was already in Golden. The 202 programs and 27 mises on unet.run have none of the reserved names (read on 23 December). See [What the build changed](#what-the-build-changed).

A rhythm word is shorthand for an angle-bracket rhythm literal.
The parser [expands the word](#parse-time-expansion) directly into the existing syntax tree.
A sequence that constitutes a rhythm literal cannot be an identifier.
Only the name on the left of a definition enters the environment.

```crux
Knock = xoox              // <x,o,o,x>
[4,2] . Knock             // 4, 4, 4, 2
[4,2] . xoox              // same notes
[0...5] . xxoxxxrx        // [0...5] . <x,x,o,x,x,x,r,x>
```

The [blues study](../../examples/reductions/blues.crux#L8) gives a two-beat example.
In `x/_x_/`, count **ONE** trip let | one **TRIP** let.
Hold the first note through the start of beat two. Attack the second note on its middle triplet.

```crux
Swing = x/_x_/            // <x|4/3,x|2/3>
```

See [27 before-and-after examples from the library](compact-rhythm-examples.md).

It reverses one line of [Rhythmic mots](rhythmic-mots.md), which says that a name like `xoox` never expands into four letters.

## The five characters

| Character | Meaning |
|---|---|
| `x` | Move to the next pitch and attack it |
| `o` | Attack the last pitch again |
| `r` | Rest |
| `_` | Hold the act before it for one more place |
| `/` | Close a beat. The places since the last slash share one unit |

A place is one unit long unless a slash closes it.

| Word | Bracket form |
|---|---|
| `xoox` | `<x, o, o, x>` |
| `x__o` | `<x \| 3, o>` |
| `r_______` | `<r \| 8>` |
| `xx/` | `<x \| /2, x \| /2>` |
| `x__x/` | `<x \| 3/4, x \| /4>` |
| `x__x/xxx/x` | `<x \| 3/4, x \| /4, x \| /3, x \| /3, x \| /3, x>` |
| `x/_x/` | `<x \| 3/2, x \| /2>` |
| `xx/_x/` | `<x \| /2, x, x \| /2>` |

`r___` is one act and `rrrr` is four. They last the same time. They differ under `.count`, `~`, `p` and `@`.

## Rules

1. A word starts with `x`, `o` or `r` and contains at least two places. Slashes do not count as places. A word has no spaces.
2. One letter alone is not a word. `x` stays an ordinary name, as in the Beethoven reduction (`x = -2`). Write a single attack as `<x>`. `x/` is still the name `x` with a postfix slash.
3. A literal cannot appear on the left of a definition with `=`, `:=` or `?=`. `rest`, `xor1` and `ox2` are ordinary names.
4. `_` after a slash holds the last act of the beat before it. The act stays one act, and its timescales add.
5. A beat can consist entirely of holds. In `x/_/_x/` the first `x` lasts 5/2.
6. Acts after the last slash are in whole units.
7. A final slash belongs to the last beat. To fit the whole word into one unit, use parentheses, as in `(xx/xx)/`.
8. `//` starts a comment, so a beat cannot be empty.

### Spaces and slashes

An attached slash closes the current beat unless it starts a comment. A space ends the word.
A separate postfix slash fits the entire operand into one unit. Prefer parentheses to make that scope visible.

| Expression | Duration | Reason |
|---|---:|---|
| `xx/xx/` | 2 | Two closed beats |
| `xx/xx` | 3 | One closed beat and two whole places |
| `(xx/xx)/` | 1 | Fit all four acts |
| `xx/xx /` | 1 | Same fit after a space |

In the last two rows the timescales are 1/6, 1/6, 1/3 and 1/3.
In `xx// note` the comment starts immediately after `xx`. Write `xx/ // note` to close the beat first.

## Timescale and duration

The number after `|` is a timescale. Duration is the time an act takes after every timescale has multiplied. `<x | 3> * |/4` has a timescale of 3 in its literal and a duration of 3/4.

A word writes timescales. Without slashes or other scaling, each place contributes one unit.

`rhythmic-mots.md` uses "duration" for both. Update that plan with the first grammar change.

## Where a word can stand

| Position | Example | Result |
|---|---|---|
| Operand | `P . xoox`, `xoox . P` | Pitches joined to the rhythm |
| Scaled | `P . xoox * \|2`, `P . xxx/ * \|2` | Every act is scaled |
| Group in brackets | `<xoox, x \| 2>` | The word expands in place |
| Scaled group | `<xoox \| 2>` | All four acts are doubled |
| Fitted group | `<xoox/, x>` | The word takes one unit |
| After a user operator | `A up xoox` | An operand. `<x,o,o,x>` needs parentheses here |
| `@` replacement | `P @ [@2 xo]` | As `@2 <x, o>` |
| Property | `xoox.count` | 4 |

Give a specific message for each error.

| Written | Message says |
|---|---|
| `xoox = [1]` | `xoox` is a rhythm and cannot be a name |
| `A xoox B` | Write an operator, as in `A . xoox` |
| `P <xoox> P` | Between two phrases, brackets are an elision and take a phrase name |
| `[xoox]` | A pitch mot cannot hold a rhythm. Join them with `.` |

`[x/o]` stays division on two names. Pitch arithmetic keeps its own grammar. An `@` replacement inside square brackets is a separate operand position.

## When to use brackets

- Long rests. `<r | 40>` is easier to read than forty places.
- Long notes that end inside a beat. `<x | 7/2, x | /2>` is clearer than `x/_/_/_x/`.
- Timescales that are names or holes, such as `<x | n>`.

A rhythm that ends inside a beat can be written on a fine grid and scaled, as in `xxx * |/4`.

## What it covers

Counted in `examples` on 23 December 2026. The count takes bracketed rhythms of single acts, with no nested groups.

| Rhythm literals with two or more acts | Count |
|---|---:|
| All | 2,757 |
| No written timescales, so a plain word is enough | 1,020 |
| At least one fractional timescale | 519 |
| Fractional, and filling whole beats | 261 |
| Fractional, and 16 characters or fewer as a word | 173 |

Of the 261 that fill whole beats, 187 need a hold across a slash.

No `.crux` file in the repository defines a name that this plan reserves, and no program or mise on unet.run does.

## Grammar

Read a complete token. Never split a longer name such as `xor1`, `r_2` or `rest`.
Use the same lexical rules in `g` and `gNoCalls` through `RHYTHM_RULES`.

```ohm
rhythmWord   = actLetter (~"//" "/")? wordChar wordRest ~nameEnd
wordRest     = (~"//" (wordChar | "/"))*
wordChar     = actLetter | "_"
actLetter    = "x" | "o" | "r"
nameEnd      = alnum | "_"
rhythmNameShape = actLetter wordChar+ ~nameEnd
```

The required second place leaves `x`, `o`, `r` and their single postfix slashes alone.
The slash-free pattern only guards name positions. It creates no variable and requires no list of names.

- Guard `ident` and `callWord` against `rhythmNameShape`. Cover definitions, references, user operators and call arguments.
- In `PriExpr`, try a word with a property first, then a bare word, before `Pip`, `Special` or a name.
- In `rhythmPip`, try a word group before `rhythmAct`. Otherwise the act consumes the first `x` of `<x/_x/>`.
- Let the group take the usual fit and scale suffixes. Preserve single acts, named groups and nested literals.
- Accept a word as an `AtIndexEntry` replacement. Check call lookahead and the grammar without calls.
- Add diagnostic alternatives for the four errors above. Recognize a bad definition before the general parse failure.
- Keep the elision check between phrases. Report the error for `P <xoox> P` even if the grammar accepts it.

### Properties and arithmetic

Give a word its own property rule in operand positions. Match the property before Cog can consume the dot.
Pass the expanded `RhythmLit` to the property calculation without looking up the word as a name. Cover `.count`, `.duration`, `.indexes` and the legacy `.length`.
The current `MemberAccess` reads a name from the environment. Keep that path for names.

Leave the shared arithmetic `MemberAccess` rule unchanged. This program must still give `[3]`.

```crux
x = 6
o = [1,2]
[x/o.count]
```

Here Crux divides 6 by the count of `o`. Reading `x/o` as a literal would silently give 2.
Check `[(x/o.count)]` and `[x/o.duration]` too. In a separate fixture with `o = 2`, check `[x/o]` and `[(x/o)]`.

The draft 1 scratch grammar parsed all 296 example files on 23 December. That trial checked parsing only.
Repeat it for this grammar and compare musical output before release.

## Parse-time expansion

When the grammar accepts a word, its parse action builds the same `RhythmLit` as the angle-bracket form.

```crux
P . x__x/xxx/x
P . <x|3/4,x|/4,x|/3,x|/3,x|/3,x>
```

These lines show two spellings of the same expression. The parser never generates or reparses the second line.
It expands only the word, leaving the surrounding expression intact.

Grammar context determines where expansion applies. In `[x/o]`, the arithmetic rule reads division.
In `P . x/o`, the operand rule expands `x/o` to the equivalent of `<x,o>`.
A global text substitution would change the arithmetic.

### Build the existing items

1. Count the places in each beat. Each place takes an equal share of that beat.
2. Give each place after the final slash one whole unit. Without a slash, this applies to every place.
3. Start an item for each `x`, `o` or `r`. Add each `_` to the preceding item, even across a slash.
4. Sum the shares as fractions. Divide once per act to get its numeric scale. Use `null` for an implicit unit.
5. Set `pos` and `where` from the act letter in the original score. Keep the original word in `text`.
6. Return `new RhythmLit(items, text)`. Inside brackets, use that literal as the operand of the existing group item.

For `x/_x/`, the first item gets 1 + 1/2. The second gets 1/2.
Their positions point to the two letters at offsets 0 and 3. The hold adds no item.

The existing rhythm evaluator and operators receive ordinary rhythm items.
No compact-word node, binding, runtime expansion or spelling-specific evaluator survives parsing.
Only source information records the spelling.

## Release and migration

Ship the full notation in one version (16.1.0; the plan said 16.0.0). Name collisions and slash precedence share one compatibility boundary.
Keep the work in separate PRs. Hold publication until all checks pass.

### 1. Inventory and migration

- Add a migration tool under `tools/` while the old grammar still reads conflicting names.
- Default to a dry run. Report file, location, binding, references and proposed replacement.
- Include `=`, `:=`, `?=`, operator calls, property reads and imported definitions.
- Choose a fresh legal name for each binding. Preserve comments, rhythm acts, arithmetic operators and unrelated names.
- Flag unresolved references for review. Test collisions, repeated runs and a clean file that stays byte-for-byte identical.
- Save baseline output for the examples. Scan saved programs and mises on unet.run before release. Ask before running a migration there.

### 2. Parse-time expansion

- Add slash-free literals, holds, group precedence, direct properties and diagnostics.
- Keep the existing postfix fit for `xx/` until step 3. Verify it gives the same two half-unit acts.
- Test migrated fixtures against the baseline. Update [Rhythmic mots](rhythmic-mots.md) for `xoox` and timescales.

### 3. Beat boundaries and release checks

- Parse attached slashes and holds across beats. Test separated postfix fits, comments and division.
- Run the full comparison and host checks below. Record any differences before release.

Each grammar PR updates `CHANGELOG.md`, `GRAMMAR.md`, the agent guide, the manual and its quick reference.
Teach words first and brackets second. Keep the current unreleased major version.

## Tests

Replace the rejection of `<xoox>` in `test/rhythm-literal.test.js` with a four-act assertion. Keep the unknown-group test for `<pear>`.

- Compare the act and scale fields of both spellings before evaluation. Treat an implicit unit as 1.
- Check `text`, `pos` and `where` separately against the original score, including `x/_x/` after a line break.
- Each word here and in the [library examples](compact-rhythm-examples.md) gives the same pips and the same hidden marks as its bracket form.
- Each word gives the same result as its bracket form under `.`, `*`, `~`, `:`, `\`, `p`, `@`, `rev`, `.count` and `.duration`.
- Each error in this plan has a test of its message.
- `x = -2`, `[x/o]`, `[(x/o)]`, `x/`, `rest = [1]` and `xx // note` keep their meaning.
- Check all four whitespace cases above, `xx// note`, `xx/ // note`, `<x/_x/>`, `<x/_x/ | 2>` and `<r_>`.
- Check direct property reads without bindings and every arithmetic fixture above.
- Verify that `Knock = xoox` binds only `Knock`. Check all three definition forms with a literal on the left.
- `xxx/xxxxx/x` lasts 3 units.
- Compare pitches, onsets, durations, rests and marks in every example. Replay random choices with the same seed.

Run `node --test`, `node build.js`, `node build.js --check` and `npm run manual:check`.
In disrupterbox, run `node scripts/build_crux_graph_recipe.mjs` and `node --test modules/golden/*.test.js`.
Commit each repository separately. Get an external Codex review of the public grammar.

## What the build changed

- `x/o` also had to be kept out of `MotNum_stepOrExpr`. That rule keeps a mot reading as a fallback when a name is not one number. With words, `[x/o]` with `o = [1, 2]` gave a rhythm in a pitch mot. It is still the error of before.
- The word rules are in `WORD_RULES`, after `RHYTHM_RULES`, and both grammars use them. The rule for `A xoox B` is only in `g`, because Ohm cannot write the message of a failure at `~#`.
- The check for a word on the left of a definition reads the text before the parse. A use such as `[1 + xx]` stops the grammar first, and its message does not name the cause.
- `tools/migrate-rhythm-words.js` gives plain names: `foo`, `wut`, `bar`. It does not use capitals of the old name, because `X`, `O` and `R` may become part of the rhythm notation.
- Names of two or more characters with only these letters in either case and `_` are reserved: `Xoox = [1]` is an error. They have no meaning yet. `X`, `O` and `R` alone stay names, and many scores use them.
- Run it before the other migration tools. They read a program with the current grammar.
- `@0 x/o` divides two names, as it did before. Read as a rhythm, it changed the notes of a valid program with no message. The rhythm there is `xo`. Found in the Codex review.
- `@0 x/_x` is a rhythm. Before 16.1 it divided `x` by a name `_x`. The migration tool leaves such a program and says so.
- The migration tool leaves a program that does not run on its own, because it cannot compare the notes. `--unchecked` renames it anyway.
- `[xoox.count]` is an error that gives `[(xoox.count)]`.

## Left out

- **Digits, as in `x3oxr2`.** They are shorter for long notes. `r1` to `r8` are voice names in 12 files, and the length of the word would no longer show its time.
- **`-` for a hold.** The first design used it. Outside brackets it reads as minus.
- **Rewriting existing programs** was left out here. `tools/compact-rhythms.js` now does it, and the scores in `examples` are rewritten. The bracket form stays valid.
- **Tools that write Crux.** The decomposer and the migration tools keep writing brackets.
