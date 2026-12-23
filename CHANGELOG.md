# Crux changelog

The version in `package.json` is stamped into every bundle as `golden.cruxVersion`.
Each bundle also carries `golden.cruxSourceHash`, a short hash of the source it
was built from. `node build.js --version` prints both for the current checkout.
If a host shows the same version but a different hash, its copy is out of date.

Bump the version for any change a host can notice: grammar, evaluation, the
`golden.*` API, or directives. Patch for fixes, minor for additions, major for
changes that can break existing programs or hosts.

## 16.1.3 (2026-12-23)

Patch: the reduction numbers read both operands. No program plays differently.

- A note of `A * B`, `A ^ B` or `A . B` comes from a pip of A and from a pip of B. `golden.crux_reduction_metrics` and
  `golden.crux_program_metrics` read only the A side, so `Cell * Arch` had no structure where `Arch * Cell` did. Now each
  line of descent is judged by the same rules and the best one counts. `struct`, `small`, `rep`, `lit`, the generations,
  the fidelity and their `core` forms do not depend on the order of the operands. A right side that gives only time, or
  one step, is no line of descent.
- `shapes`: a sequence of an inline shape (`(X rev) * [0, 1, 2]`) is that shape, once. It was one long shape of its own.
  Some programs have fewer shapes for this.
- A melody written on a drone (`mel = H . [0, 4, 2, 1]`) belongs to `mel`, as `[0, 4, 2, 1] . H` always did. It was
  literal. The drone still earns nothing for it.
- Trace: `right` has `arg`, the value of the left-hand pip.
- Of the 215 programs in the library on unet.run, 39 have other numbers (a few of them make random choices). Stored
  numbers are old until a host computes them again.
- Not changed: `via`, `own`, `levelVia` and `rest` (`src/fold/tiers.js`), and `fromRoot` in Golden, follow the left side.
  A shared note of an elision counts for its left phrase. A `.` whose right side splits pips has no right line.

## 16.1.2 (2026-12-23)

Patch: two fixes.

- `X || k` with a negative k is the error of a negative timescale, as in every other form since 16.0. It ran before,
  and played X forward with negative timescales on its pips. For that sound write `X * |k` with k above 0. To play X
  backward write `X rev`.
- `golden.crux_trace` reads `T.pips` and `T.acts` as the operand of the operator around them. It took T itself, so
  `T.acts . S` had a false pitch shift in `arg`, `T.pips . R` had `index` -1, and `T.pips @ [..]` marked its unchanged
  pips as changed. No program plays differently. Reduction numbers change for programs that use a half: in the
  examples, `bwv1079-ricercar-a6`, `bwv1080-decima`, `chopin-op25-12` and `josquin-dulcis`.

## 16.1.1 (2026-12-23)

Patch: two fixes in the reduction numbers. No program plays differently.

- `X rev` counts as a retrograde in `golden.crux_reduction_metrics` and `golden.crux_program_metrics`: structural, with
  its shapes and depth. Since 16.0 it counted as a repetition, because `rev` is a call and not an operator. A `rev` of
  a palindrome is a repetition still. Numbers that a host stored since 16.0 are too low for programs with `rev`.
- The cost model (`src/refactor/cost.js`) reads rhythm words. `tools/reduction-score.js` and `tools/fold-report.js`
  stopped with `Cost tokenizer: undefined name 'xoox'`. A word costs log2(5) bits for each character and 1 bit for its
  end, which is less than the same rhythm in brackets.
- `tools/program-tiers.mjs` 0.1.1 has the same fix for `rev`.

## 16.1.0 (2026-12-23)

Minor: a rhythm can be written as one word (`docs/plans/compact-rhythm-words.md`). The words take some names, which
would make it a major version, but no program of the repository or of the library on unet.run uses one. The first
builds with rhythm words, on 23 December 2026, still said 16.0.0. A host with a 16.0.0 may or may not have them.

- `xoox` is `<x, o, o, x>`. `_` holds the act before it for one more place: `x__o` is `<x | 3, o>`. `/` closes a
  beat, whose places share one unit: `x__x/xxx/x` is `<x | 3/4, x | /4, x | /3, x | /3, x | /3, x>`. A hold after a
  slash ties over the beat: `x/_x/` is `<x | 3/2, x | /2>`.
- The parse action builds the same `RhythmLit` as the bracket form. Each act has the place of its own letter.
- Breaking: a name of two or more characters with only `x`, `o`, `r` and `_`, a letter first (`xoox`, `rr`, `x_`),
  is a rhythm. As a definition it is an error: `"xoox" is a rhythm and cannot be a name`. `x`, `o`, `x/`, `rest` and
  `xor1` are as before, and `[x/o]` and `@0 x/o` still divide two names.
- Breaking: the same letters with capitals (`Xoox`, `RO`, `R_`) are reserved for later. A definition is an error. They
  have no meaning yet, and `X`, `O` and `R` alone are names.
- A word is an operand, a group (`<xoox, x | 2>`), the value of an at-index entry (`@2 xo`) and the operand of a user
  operator with no parentheses (`A up xoox`). `xoox.count`, `.duration`, `.indexes` and `.length` read the word.
- New messages: a word with no operator before it (`A xoox B`), a word between two phrases (`A <xoox> B`), and a word
  inside a pitch mot (`[xoox]`).
- Migration: `tools/migrate-rhythm-words.js` renames each such name, with its uses, to a plain name that the program
  does not use (`foo`, `wut`). Run it before `migrate-rhythm.js`, with a score and its libraries in one run. It leaves
  a program that does not run on its own, unless `--unchecked` is given.
- Tests: `test/rhythm-words.test.js`, `test/migrate-rhythm-words.test.js`. Four older tests used `xx`, `rr`, `rx` or
  `r_x` as a name and use another one now.
- New tool `tools/compact-rhythms.js`. It writes the bracket rhythms of a program as words, and keeps a rewrite only
  when the notes and the acts are the same. The programs in `examples/` are rewritten with it. Rests and notes over 8
  units, names, and rhythms that end inside a beat stay in brackets. A mot of times alone (`A . [|2, |, |]`) becomes a
  rhythm too (`A . x_xx`) where the notes stay the same. The line is a bon then, and takes no second rhythm.

## 16.0.0 (2026-12-23)

Major: `.j`, the negative timescale and the rest inside a pitch mot are removed (step 8 of
`docs/plans/rhythmic-mots.md`). An old program gives an error until it is migrated. There is one grammar and no
version switch.

- `X .j R` is an error that names the join: `[4, 2] . <x | 3, x>`, `T @ [@-1 <x | 4>]` for one act, and
  `T.pips . (T.acts . <x | 2>)` to scale a joined mot.
- A negative timescale, written (`| -1`, `| -1/2`) or computed on the right of `*`, `^` or `...`, is an error that
  names `X rev`. A fill time below zero keeps its own message.
- A rest as an entry of a mot literal (`[4, r, 2]`, `[r | 8]`, `[r: 3]`, also in a mot inside a mot) is an error
  that names the rhythm: `[4, 2] . <x, r, x>`, `<r | 8>`. A rest alone (`r`, `r | 8`), a rest as an `@` entry
  (`@0 r | 4`) and the rest of a voice offset (`!4`) are as before.
- A printed mot is as before: it shows a rest as an item (`[4, r, 2]`). That text is not a 16.0 program.
  `restsToRhythms(text)` and `restLiteral(body)` in the new `src/rhythm-write.js` turn such text into 16.0 text.
- Migration: `tools/migrate-rhythm.js` runs the old forms through an internal switch
  (`golden._cruxInternals.setLegacyRhythm`), as the older migration tools do for their forms. Nothing else reads it.
  New in the tool: a rest in a mot inside a mot, a counted rest (`r: 23`), and a mot with ranges or names beside a
  rest (the runs of notes between the rests, joined by commas: `([0, A], <r>, [2...4])`). Its comparison fixes
  `Math.random`, so a program with unseeded counts can be checked.
- The tool writes a fold (`X * [0, k | -1]`) as a call, `(X fold k)`, with `fold = _, _ rev * $` added once at
  the top, where X is not a name or the program folds more than once. Written out, a chain of folds doubles at
  each one (Etude 4). A score with its own `fold` keeps it. A backward copy before an operator is `(X rev) * [k]`.
- The older tools (`migrate-jam.js`, `migrate-steps-fold-lens.js`, `migrate-range.js`, `migrate-glued-ops.js`) write
  the Crux of their time. Run their output through `migrate-rhythm.js`.
- The message for the removed `f` (12.0) names `X, X rev * [k]`.
- Writers: the decomposer writes `aa rev * [k]` for a retrograde. `findRepresentations`, the kernel, the score lens,
  `refactor/grammar.js` and `midi-to-crux` write a rest in a rhythm. `refactor/grammar.js` writes a backward copy
  as `(M rev)` and splits a fan at its backward copies. The random generator writes no rest on the right of `*`
  or `.`.
- Cost model and generators: the fold `* [0, k | -1]` had four free tokens and was a generator family. Both are
  gone. `A, A rev * [k]` costs what its tokens cost, and it is not a suffix, so the dictionary has no fold. A fan
  of backward copies is the suffix `rev * B`.
- Every `.crux` file of the repository, the corpus and the explainer storyboards are migrated, with the same
  notes. Two stay to fix by hand: `examples/studies/11-twelve-bar-blues.crux` (a `.j` that sets durations on voices
  with rests and written durations has no 16.0 form yet) and `examples/chorales/passion-chorale-family.crux` (not
  a program). In `examples/pieces/6-departures.crux` a run of rests is one rhythm now, so `t` joins it: the sound is
  the same and the rests are fewer.
- The explainer reads `rev` from the trace as a flip (`explainer/lib/keyframes.js`).
- Tests: `test/rhythm-removed.test.js`. Tests of an old form run it through the switch, or use the new form.

## 15.9.0 (unreleased)

Minor: the rhythm library, the migration tool and the documents (step 7 of `docs/plans/rhythmic-mots.md`). No
existing program plays differently.

- New library `rhythm.crux` in the bundles (`golden.cruxExampleLibraries`): `hold`, `lean`, `fold` and `retime`.
  `hold` and `lean` scale an act, so pass the time with its pipe: `R hold |4`.
- New: `(X).pips` and `(X).acts` read the halves of any expression. No space after the parenthesis.
- New tool `tools/migrate-rhythm.js`. It rewrites `.j`, a negative timescale and a rest inside a pitch mot as
  rhythm mots and `rev`. It keeps a rewrite only when the program plays the same notes, and it names what it
  leaves. `--write` changes a file; `--json --keys program` reads a library export. On the saved library of
  22 December 2026 (202 programs): 2736 old forms rewritten, no program with changed notes,
  9 old forms left in 5 programs for a rewrite by hand.
- Documents: `GRAMMAR.md` (*Rhythm mots*), the agent guide (1.5a), the manual (chapters 1 to 6, 8, 9, the
  appendix and the quick reference) and `docs/user-libraries.md` describe rhythm mots. The manual has no `.j`.
- Not changed yet: the example programs and the fixtures of this repository still use the old forms. They move
  before 16.0.

## 15.8.0 (unreleased)

Minor: the tools read rhythms and bons (step 6 of `docs/plans/rhythmic-mots.md`). No existing program plays
differently.

- Fixed: `crux_trace` lost the hidden marks of rhythm mots, so a traced run of an ornament under a rhythm gave an
  error. A traced run now plays the same notes as a plain run.
- Trace: a note of a bon leads to its pitch (`next`) and its act (`right`). The frame of the join has `bon: true` and
  `act` (`x`, `o` or `r`). A pitch that one `x` took alone gives an exact frame. An `x` and the `o` acts that repeat
  it give the frames of a split, with `from: { origin, index, part, parts }`. A rest of the rhythm is a new pip whose
  `next` leads to its act. Each note of an ornament leads to its own pitch. The pips of a rhythm literal have `lit`
  frames.
- Fixed: the fold model gave an error for a voice with a name and no sounding note (`A = [r]`, then `A`).
- The fold model, the metrics and the tiers run on rhythms and bons. Telling apart equal sounds with different
  derivations is later work.
- Cost model: `<` and `>` cost 1 bit each, an act log2(3) bits, `.pips` and `.acts` 4 bits, `rev` and `unpack` 4
  bits. `<x>` is a rhythm where an operand can start and an elision between two operands.
- `crux_env` runs a source that uses `rev` or `unpack`, and does not return the primitives. Fixed: it gave "not
  defined".
- No tool writes `.j` or a negative timescale now. The decomposer writes `steps . <x | /2, x>` and writes a rhythm
  with a period once. `findRepresentations` writes `pitches1.pips . rhythm1` and `rev`. The random program generator
  writes a rhythm mot and `X, X rev * k`.
- `CruxDesugarRepeats` leaves the repeat of a rhythm literal. It still rewrites `R : 2` for a name `R`: do not use
  its output for a program that repeats a named rhythm.

## 15.7.0 (unreleased)

Minor: `rev` and the fan (step 5 of `docs/plans/rhythmic-mots.md`). No existing program plays differently.

- `X rev` is the sound of X backward. A pitch mot reverses its pips. A rhythm reverses its acts, and the first attack
  of each group (an `x` and the `o` acts that repeat it) becomes the `x`: `<x, o, o, x> rev` is `<x, x, o, o>`. A
  bon does both, and an ornament turns around inside its act. `rev` is bound as a user operator, so a score that
  defines `rev` keeps its own. The timescale `-1` still runs.
- `R * P` is the fan: the rhythm starts at each pitch in turn, reads ahead for its later `x` acts and stops before it
  reads past the last pitch. `R * [4]` has one start. `R * 4|2` starts at 4 and doubles the durations. `R * |2`
  scales the rhythm, as before. `P * R` and `R * S` are errors.

## 15.6.0 (unreleased)

Minor: the halves of a bon, `unpack`, `R . S` and `@` on a bon (step 4 of `docs/plans/rhythmic-mots.md`). Two
meanings change (below). All 202 library programs give the same notes as before.

- `T.pips` and `T.acts` read the halves of a bon, and `T.pips . T.acts` is T. They are written with no space around
  the point. An `o` whose note no longer repeats the note before it reads as an `x`. `_.pips` and `$.acts` work in a
  user operator, so `retime = _.pips . (_.acts . $)` scales the durations of a bon.
- `X unpack` makes every sounding attack of a bon or a pitch mot an `x` of its own, and an ornament its notes. It is
  bound as a user operator, so a score that defines `unpack` keeps its own.
- `R . S` is Cog for two rhythms: one act for each act of R, S repeats, the durations multiply, and the letters
  combine in the order `x`, `o`, `r` (the later one wins). `R * S` is an error.
- `@` on a bon replaces the half it is given: a rhythm (`@-1 <x | 4>`) replaces the act and keeps the pitch, pitches
  replace the pitch and keep the act and its duration, and `([7] . <x | 4>)` replaces both.
- Changed: `A.pips` and `A.acts` are property reads. With a name `pips` in the score, `A.pips` was Cog; write
  `A . pips` for that.
- Changed: `@i 7` on a mot with durations keeps the length of the note. `[4 | 3, 2 | 8] @ [@-1 7]` gave `4|3 7` and
  now gives `4|3 7|8`. For the old result write `@-1 ([7] . <x>)`. A value with a written duration (`@0 2 | 2`), and
  a count of pitches that differs from the count of targets, replace both halves as before.

## 15.5.0 (unreleased)

Minor: a pitch mot and a rhythm join into a bon (step 3 of `docs/plans/rhythmic-mots.md`). No existing program plays
differently.

- `P . R` fits the rhythm to the pitches: the rhythm repeats, and stops at an `x` that would read past the last pitch
  or at the end of the pass that used it. `R . P` fits the pitches to the rhythm: the rhythm plays once and the
  pitches repeat. `x` takes the next pitch slot, `o` attacks the last pitch again, `r` rests.
- One `x` takes a whole ornament (`[[1, 0]/, 0] . <x | 2, o | 2, x>` plays `1 0 0|2 0`), and the bon moves it as one
  act: `[[1, 0]/, 0] . <x, x> . [0, 3]` plays `1 0 3`.
- A bon is a Mot of ordinary notes and rests, one pip for each act, so a host plays it as before. Hidden marks hold
  the act of each note (`_act`) and the notes of an ornament (`_notes`); the result of a run has the ornament as
  notes again.
- Errors: a second rhythm on a mot that has one (the message names `T.pips . <x, o>`), a rhythm that cannot finish
  (`[0, 1, 2] . <o>`), a rhythm of rests alone on pitches, an attack with no pitch (`<x> . []`).
- `<r>` is known as a rhythm (a hidden mark on its rests); the plain rest `r` is as before.
- A name that holds an empty mot on the right of `.` leaves the left as it is. Before, it gave a JavaScript error.

## 15.4.0 (unreleased)

Minor: rhythm literals (step 2 of `docs/plans/rhythmic-mots.md`). No existing program plays differently.

- `<x, o, o, x | 8>` is a rhythm mot: `x` moves to the next pitch and attacks it, `o` attacks the last pitch again,
  `r` rests. A scale is a number, a fraction, a name or `$`. A group is a literal or the name of a rhythm; it expands
  in place, or with `/` fits into one unit: `<<x, x>/, x>`, `<pair/, x>`.
- A rhythm is a Mot of pips with step 0 and the tag `x`, `o` or `r`. Comma, repeat, drop, rotate, pick, `/`, `@`,
  `.count` and `.duration` work on it, and `R * |2` scales it. An at-index entry can replace acts: `@2 <x>`.
- A voice that is a rhythm with no pitches is silent and takes its time: a host gets rests.
- A rhythm joins pitches with a comma only when it is all rests. `^` with a rhythm is an error. `.` and `*` with a
  rhythm and pitches give "not built yet" until steps 3 to 5.
- Between two operands angle brackets are still an elision, and a call tail does not read `<`: write `A up (<x>)`.
- `CruxDesugarRepeats` rewrites `R : 2` to `R * [0, 0]`. Do not use its output for a program with a rhythm.

## 15.3.1 (unreleased)

Patch: groundwork for rhythm mots (step 1 of `docs/plans/rhythmic-mots.md`). No program plays differently.

- `/` marks the notes of one ornament. The mark (`_orn`) is not enumerable, so it does not show in a host's copy of a
  pip or in JSON. `golden._cruxInternals.motSlots(values)` reads the pitch slots of a pitch mot from the marks and
  the times.
- The time-only mark `_pipeOnly` of a pip written with no step (`|2`) now stays on through repeat (`:`), pick (`p`),
  a nested literal and a product of two time-only pips. A host that reads pips can see the mark on more pips than
  before. Nothing in Crux reads it yet.
- `tools/library-notes.mjs` dumps what every program of a library plays and compares two dumps, to check that a
  change leaves the library's notes as they were.

## 15.3.0 (unreleased)

Minor: the trace says where the right side of `*`, `^` and `.` came from.

- The frames of these operators have `right: { origin, index }`: the origin of the right-hand pip that applied and its
  index in the right mot. Before, only its value was kept (`arg`), so in `zz * toon` nothing led back to `toon`.
- `arg`, `next`, `crux_trace_frames` and `crux_trace_paths` are as before. The fold, tiers and metrics do not read
  `right`, so their numbers do not change.

## 15.2.1 (unreleased)

Patch: a locked name replays the choices made in the operands of its calls.

- With `up ?= _ * [{0...9}]` and `w = [0] up up`, each use of `w` made new choices for the inner call. Now every use
  of `w` is the same, as for any name set with `=`. The first use draws as before, so only programs that use such a
  name more than once change.
- The frame ops used a mechanism of their own for this. They now use the one of the lock (`lockedOperandKeys`).

## 15.2.0 (unreleased)

Minor: more ornaments in [ornaments.crux](examples/libraries/ornaments.crux). No name that was there has changed.

- `mu` and `ml` are short names for `mordent_upper` and `mordent_lower`, as `au` and `al` are for the appoggiaturas.
- `grace_upper` and `grace_lower`: a quick note from above or below, then the main note for three quarters of the time.
- `slide`: up into the main note from a third below.
- `turn_after`: hold the main note for half the time, then turn.
- `trill_upper` starts on the step above. `trill_turn` ends with a turn below.
- `trills` takes a count: `[0 | 2] trills 4` plays four alternations, then the main note. `X trills 2` is `X trill`.
- A score that imports `ornaments.crux` and defines one of these names itself keeps its own definition.
- The warning `assignment-after-output` was removed. A definition after a voice's expression is still the
  voice's output, as before; the parse no longer reports it. A host that reads `warnings` by `kind` does not
  get this kind any more.
- The `deprecated-operator` warnings were removed. `->` (reads as `...`) and `||` still run as before; the
  parse no longer reports them. They stay deprecated: write `...` and `X * [| k]`.
- The `reserved-name` warning is no longer given for an assignment to an operator letter (`a d k p t z`, and
  the removed `f j l m s`). Such a name reads as the name where an operand stands. The warning stays for `r`
  and for `count`, `duration`, `length` and `indexes`, where the assignment cannot be read back in a mot or
  after a dot.

## 15.1.0 (unreleased)

- The bundles include [minimalist.crux](examples/libraries/minimalist.crux).
  Use `cell lens 3` for sliding windows and `cell lens_wrap 3` for circular windows.
  The [study](examples/libraries/minimalist-study.crux) combines them with step phasing and gradual changes in density.
- Docs (2026-12-15): the manual has a section for `minimalist.crux`. `GRAMMAR.md`, `HELP.md` and the agent guide
  describe libraries. The grammar copy in `GRAMMAR.md` matches `src/grammar.js` again, with the elision rules in
  their own block. `ARCHITECTURE.md` and `dist/README.md` describe the current source.

## 15.0.0 (unreleased)

Major: `.t` (cog tie) was removed. It still parses, to give an error. Postfix
`t` is not changed. No program in the library used `.t`.

- The manual's operator table and the quick reference no longer list `t` or
  `k`. Neither is changed: both are described under "Tie and key", and `k`
  also in `docs/crux-key-lane.md`.

## 14.2.0 (unreleased)

- Hosts can load [user libraries](docs/user-libraries.md) with `// #import`.
  `golden.crux_imports` builds shared bindings for the parser and interpreter.
- The bundles include `ornaments.crux`. The Node tools read local files.

## 14.1.0 (unreleased)

Minor: phrase elision, an addition. A note can end one phrase and start the
next. See "Elision" in `GRAMMAR.md` and `docs/plans/phrase-elision.md`.

```text
A = [0...5]
A <> A * |-1                  -> [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0]
[0, 1, 2, 3] <3> [1, 2, 3, 4] -> [0, 1, 2, 3, 4]
[0, 1] <?> [3, 2]             -> [0, 1, 3, 2]
```

- `A <> B` plays A, then B without its first pip. The two pips must be the
  same pip, or the run stops with an error at the operator. The error names
  the first pair that differs.
- `A <n> B` shares n pips. `A <?> B` and `A <n?> B` play `A, B` when the
  pips differ. A width is one exact test.
- The same pip: step, diad steps, tag, time (same sign, within the
  tolerance) and key, by sound. Two rests of the same time are the same pip,
  whatever their keys.
- The run evaluates each side once. An elision cannot work on the frame.
- Precedence: below `z`, above `,`, left-associative. A call stops at the
  operator. Programs with no elision keep their parse trees.
- Trace: an elision frame has `op` as written and an `elision` decision. A
  shared pip has `shared: true`, the left path in `next` and the right path
  in `branches`. `golden.crux_trace_paths(pip, { limit })` gives every path.
  It sets `truncated: true` when it stops at the limit (10000).
- Fold: a shared note is one note with one owner, so counts, metrics and
  tiers do not count it twice. `model.memberships` and `note.uses` give its
  phrases. `golden.crux_fold_select(model, { note } | { use })` gives the
  uses of a selection and the shared notes.
- Cost (`src/refactor/cost.js`) reads the operator as one token, plus the
  width when it is written. `tools/migrate-postfix-zip.js` keeps the
  operands of an elision.
- `_cruxInternals.setElision(false)` turns the syntax off, for tests.
- Named elision: `A <Tail> B` shares the pips of the phrase `Tail`. Both
  sides must be `Tail` there and must agree, so a phrase with the wrong
  pitches fails. `Tail` is a closed name for a nonempty mot, or a number
  (one pip). It runs once, after both sides, as a reference there would,
  so a `?=` name draws again and an `=` name does not. The decision has
  `witness: { name, pos, count, use }`, in the trace and in Fold's joins.
  It is evidence, not a membership. Cost: one operator and the name.
  `<Tail?>` and expressions in the brackets are errors for now.

## 14.0.0 (unreleased)

Major: two forms of 13.0 change meaning (see Breaks), and a host must pass
its prelude to more functions (see Hosts). See
`docs/plans/user-operators.md`.

New: user operators. A definition can leave holes. `_` is the left hole and
`$` the right hole. A name whose definition has a free hole is open. An
open name in the place of an operator is a call: `X name Y` puts X in `_`
and Y in `$`, and `X name` puts X in `_`.

```text
win = _ p ([0...$ - 1] * [0..._.count - $])
run = [0...5]
run win 3          -> [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]
(B * A) win 2      // the left side is any expression
```

- A name with a free `_` and a free `$` is binary. A name with a free `_`
  and no free `$` is postfix: with `win3 = _ win 3`, `[0...5] win3` gives
  the same windows.
- An operand keeps its nested structure, and `_.count`, `_.duration`,
  `_.indexes`, `$.count` and `$.duration` measure it. So the windows form no
  longer needs a name on its left.
- `$` in a mot stands where a name can: `[0...$ - 1]`, `[$ * 2]`, `[$]`. An
  operand of one pip reads as a number there, as a name does.
- Helper names. A name with `$` and no `_` is a helper. It cannot be called,
  but a definition can use it, and it reads the holes of the call. With
  `size = $ p [0]`, `reps = $ p [1]` and
  `winr = _ p (([0...size - 1] : reps) * [0..._.count - size])`,
  `run winr [3, 2]` plays each window of 3 twice.
- An operand reads the holes of the place where it is written. In
  `first = _ p [0]`, `pair = _, $`, `outer = [9] pair first`, the call
  `[4, 5] outer` gives `[9, 4]`.
- Choices. With `=` every call replays the same choices. With `?=` every
  call chooses again. An operand makes its choices once for its call:
  `twice = _, _` then `[{0...9}] twice` plays one note twice. `:=` with a
  hole acts as `=`, as before.
- Calls in `@` entries. The target is `_`. `R @ [@1 nb]` with
  `nb = _ * [0, 1, 0]` is `R @ [@1 * [0, 1, 0]]`. `@1 nb * [0, 7]`,
  `@1 nb * 2` and `@0...2 win 2` work too. A closed name still replaces
  the target.
- A statement with a free `_` is a `_` op. So an open name alone
  (`w = _ * [0, 7]`, then `w`) is a `_` op. In 13.0 it was an error.
  `_ win 3` is a `_` op too.
- The parser fixes the shape of each call (binary or postfix) and its holes
  where the call is written. A later definition of the name is still the one
  that runs. If its shape or holes differ, the run gives an error at the
  call. A plain reference keeps late lookup, as in 13.0.
- A name in its own definition means its earlier value, in a call too:
  `op = _`, then `op = (_ op), [7]`, then `[2] op` gives `[2, 7]`.
- A call word has two or more characters. Single letters stay with the
  built-in operators. A call word needs a space before it: `[1] nb`, not
  `[1]nb`. Inside a mot a call stands in parentheses: `[(A win 2), 9]`.
  After `d` and `a` a name is their argument, as before. To call after a
  bare `d`, write `(A d) nb`.
- A call binds as the binary operators do, left to right: `A nb win 3` is
  `(A nb) win 3`, and `A win 3 * B` is `(A win 3) * B`.
- An error in a body names the call: "In the body of "nb" (defined at line
  1, col 1), called at line 2, col 9."
- No recursion, no conditions, no loops, and no operands past the left and
  the right.

New: `%` in more places.

- `%` can stand where any operand can, any number of times, also on the
  right: `%, % * 2` (the notes of `% * [0, 2]`), `%, % * [0 | -1]`,
  `[0, 7] * %`, `[1] pair %`. `[1, 2] @ [@0 %]` puts the placed voice in
  the place of a pip. A bare `%` in a mot is still an error. Write
  `[(% * 2)]`.
- On the right, the placed voice is the pattern, pad rests included. So two
  voices of the same time can give different notes: `[7, 9] p %` follows
  the pips of each voice.
- `A = % * [3, 0]` makes `A` an open name, and the statement `A` is a frame
  op. A definition that no statement uses does not put the frame in use.
- A call on `%` is a frame op: `echo2 = _, _` then `% echo2`.
- The frame mark. The check that refuses `%` on the left of `p`, `@`, `~`
  and the other operators of the 13.0 list now runs at the run, on a mark
  that the placed voice carries through operators, names, calls and `,`. So
  `% win 2` is refused at the `p` in the body of `win`, and the error names
  the call. A form with no call still refuses at the parse, as in 13.0.
  `.count` and `.indexes` of a marked operand are the error of `%.count`.
  `.duration` of a marked operand is its time.
- Phase from free holes. A statement with a free `_` is a `_` op. A
  statement with a free `%` is a frame op. A free `_` and a free `%` still
  cannot share a statement. A call fills the `_` of its name, so
  `% * ([8] @ [@0 nb])` is a frame op.
- Guards. A frame op that gives a time that is not finite is an error
  (`% * [0 | /0]`). An empty right side of `.^` or `.~` is a Crux error, not a
  JavaScript error (`[1] .^ []`). A frame op makes at most 100000 pips for a
  voice, as a fill does.
- The right side of a frame op still chooses once for all voices. The
  shared record is now keyed by the place of each curly in the source and
  its evaluation number there. So the voices share the right choices also
  when one voice evaluates a curly more times than another
  (`([{1...50}] * %), [{100...199}]`).

New: the pin of a curly is `==`, so that `$` has one meaning.

| | 13.0 | 14.0 |
|---|---|---|
| frozen | `{0, 1}$` | `{0, 1}==` |
| frozen-seeded | `{0, 1}$beef` | `{0, 1}==beef` |

`$` after a curly, also after a space (`{0, 1} $`), is an error that names
`==`. `CruxRewriteCurlySeeds` writes `==hhhh`.

Breaks:

- A pinned curly needs `==`. Rewrite `{0, 1}$beef` to `{0, 1}==beef`. A
  seeded draw depends on its place in the source, and `==` is one character
  longer than `$`. So a seeded or frozen-seeded curly after a pin can draw a
  different value. The program stays deterministic: it gives its new notes
  on every run.
- An open name in an `@` entry is a call. With `keep = _`, `@1 keep`
  replaced the target with the voice in 13.0. Write `@1 [keep]` for that
  reading. It gives the same notes in 13.0.
- The phase of a statement comes from its free holes. A statement that uses
  a name with a free `_` is a `_` op, also when `_` is not written in it.
  With `nb = _`, the program `[8]`, `!`, `[9] @ [@9 * nb]` had two voices,
  `[8]` and `[9]`, in 13.0. In 14.0 the last line is a `_` op on `[8]`, and
  the program has one voice, `[9]`.

Migration: `tools/migrate-user-operators.js` reads a program as 13.0 and
rewrites the pins and the `@1 keep` entries. It runs the 13.0.0 bundle (from
git history) beside 14.0 and compares whole pips under four seeds. A
rewrite that moves a seeded draw is kept and reported. An entry such as
`@1 keep * [2]` is reported and not rewritten. `examples/lens.crux` now
uses `win`.

Hosts:

- A host that keeps a prelude of operators passes it as `seedEnv`
  (`crux_env` gives it) to `crux_interp`, `crux_trace` (`{ seedEnv }`),
  `CruxWarnings` and `CruxSectionRanges`. The parser needs the prelude to
  know which names are open. Without it, a call of a prelude name is an
  error. Golden plays through `crux_interp` and uses `crux_trace` for the
  hover and the mot panel, so it passes the prelude to both.
- `crux_fold`, `crux_program_metrics` and `crux_program_tiers` take the
  prelude as `{ seedEnv }` too, and pass it to the trace.

Trace, fold and cost:

- Trace: a call is a `ref` frame with `call: true`, as a use of its
  definition. Each read of an operand is an `_` or `$` frame with its own
  use, so the pips of an operand keep their origins. A call in a prelude
  has no place in the traced source (`external`). A pad rest on the right of
  an operator has no literal origin.
- Fold: a call shows as a reference to its definition, over its operands.
  There is no new level.
- Cost: a call costs its name, as a reference does, plus its right operand.
  The definition is paid once. The cost tokenizer reads `_`, `$`, `%` and
  the pin, reads the sign of a number after a name as part of the number
  outside a mot, and ends a statement at `;`.
- The refactor and root-first searches read pips, so they do not write
  calls.

Speed: the parse is about 8% slower than 13.0 on the corpus. Each 14.0
grammar is built flat from the 13.0 text, because an Ohm grammar that
extends another matches 10 to 25% slower.

## 13.0.0 (unreleased)

New: ranges with `...` and `..`. `a...b` is inclusive: a, the notes
between, b. `a..b` is only the notes between, with neither end. `[0...3]`
is `[0, 1, 2, 3]` and `[0..5]` is `[1, 2, 3, 4]`. A `...` range gives its
right point only when the count by 1 lands on it: `[0...11/3]` is
`[0, 1, 2, 3]`, as with `->`. Chains mix the two forms: `[0...2..0]` is
`[0, 1, 2, 1]`. In a curly, `{0...7}` picks from 0 to 7 and `{0..7}` from 1
to 6; the ends must be whole numbers. Outside a mot, `0...3` is a mot.

New: postfix dots. `X ...` fills each leap between neighbouring pips with
steps of 1 (the old `X s`). `X ..` gives only those steps:
`[0, 4, 1] ..` is `[1, 2, 3, 3, 2]`. In `@`, `@2...3 ...` fills one leap.
A step size is a compound form: `(X ^ 1/k) ... ^ k`.

New: `@a...b` is the inclusive index range (the old `@a..b`). `@a..b`
selects the pips strictly between a and b: `[0, 1, 4, 3] @ [@0..-1 * 7]` is
`[0, 8, 11, 3]`. A `..` entry that selects no pip is skipped with an
`empty-between-selection` warning.

New: `N.indexes`, the mot of the indices of N, from 0 to `N.count - 1`, and
`[]` for an empty mot. `indexes` is a reserved property name.

Breaks:

- `@1..2` changes meaning. An old `@1..2` now selects nothing (with the
  warning), and an old `@1..3` selects only pip 2, with no warning.
- Postfix `X s` and `X s k` are errors that name `X ...` and the compound
  form.
- `|` on a range is an error, on any end and in both forms (`[0...3 | 2]`,
  `[0 | 2...3]`). The message gives the forms to write: `[0...3] * [0 | 2]`,
  `[0 | 2, 0..3, 3 | 2]`, `[0...3] @ [@3 3 | 2]`. The duration of a diad
  still works: `[0 & 2...4 | 2]`.
- A decimal needs a digit before the point: `.5` is an error that names
  `0.5`. `A..5` was the dot operator with `.5`; it is now that error.
- In a curly a fractional end is an error (`{0 -> 5/2}` picked from 0 to 2),
  and so are `{0..1}` and a chain. A chain with a fractional joint
  (`[0 -> 5/2 -> 0]`) no longer snaps to whole steps after the joint.

Compatibility: `->` still reads as `...` in a mot, a curly, a RandNum and a
diad, with a `deprecated-operator` warning that names `...`. A later version
makes it an error. `->` between mots stays an error. `s` stays a reserved
operator letter. The emitters (refactor generators, decompose, the random
program generator) write `...`.

Migration: `tools/migrate-range.js` reads a program as 12.2.0 and rewrites
`->`, `@a..b`, postfix `s`, `s k` and leading-dot decimals. It runs the
12.2.0 bundle (from git history) beside 13.0 and keeps a rewrite only when
the pips stay the same under four seeds. It reports `|` on a range, a curly
or unlocked step size for `s k`, a curly range end it cannot prove whole,
and the count of `@a..b` entries. `examples/`, the corpus, the test
fixtures, the current tests and the docs are rewritten. See
`docs/plans/dotdot-range.md`.

## 12.2.0 (unreleased)

New: postfix delay `d` and anticipation `a`. They move the boundaries
between neighbouring pips and keep the total time. With f = 1 - 2^-n (n
defaults to 1): `X d n` moves each boundary later by f of the duration of
the pip after it; `X a n` moves it earlier by f of the duration of the pip
before it. `[0, 1, 2, 3] @ [@0..1 d]` is `[0 | 3/2, 1 | /2, 2, 3]`;
`[0, 1, 2, 3] @ [@0..1 a 2]` is `[0 | /4, 1 | 7/4, 2, 3]`. In `@`, `d` or
`a` right on a single pip is an error that names the range to write.
`% d` and `% a` are errors.

Compatibility: `a` is a new operator letter. A name `a` still works, but an
assignment to it (and to `d`) now gives the reserved-name warning.
`X d [..]` and `X d | v` keep the 11.1 jam error; `.d` too. The argument
rule of `s` is renamed `PostfixArg` in the grammar. See
`docs/plans/delay-anticipation.md`.

## 12.1.0 (unreleased)

New: postfix steps. `X s` fills each leap between neighbouring pips with
steps toward the right pip, and `X s k` steps by k (a number, `1/2`, a
curly or a name; the sign is ignored, 0 is an error). Time is not divided:
each new pip copies the timeScale and key of the pip on its left, so the
mot gets longer. A gap that k does not divide stops short of the right pip.
Rests are not filled across, and new pips have no diad. `[0, 1, 4, 3] s` is
`[0, 1, 2, 3, 4, 3]`; `[1, 4] s 2` is `[1, 3, 4]`. `% s` is an error.

`@` entries: a postfix operator may now follow the target directly and
applies to it (`@1..2 s` fills one leap, `@1 t * 2`, `@0 : | 2`). Before,
this was an error.

Compatibility: `X s [k]` (the form removed in 12.0) is still an error, with a
message that names `X * [0 -> k]` and the new postfix. An old unbracketed
`X s 2` now runs as postfix steps. `.s` is still an error.
`tools/migrate-steps-fold-lens.js` reads only the bracketed `s` form now.
See `docs/plans/steps-postfix.md`.

## 12.0.0 (unreleased)

New: the frame, one span of time that all voices share, and fill to a time.
`%.duration = N` declares the frame, `%` stands for each voice in it, and
`X : | T` repeats a mot until it lasts T. `.count` and `.duration` read the
pips and the time of a mot. Jam is `.j` only, and sets only timeScales.
Steps (`s`, `.s`), fold (`f`) and lens (`l`, `.l`) are removed: each was a
short form of the core operators, and each is now an error that gives the
form to write (see Steps, fold and lens).
Two changes of the frame work can break a program in principle: a
statement on the line of a `!`, and `A.count` or `A.duration` with a name
`count` or `duration`. No known program has either. The jam change breaks
programs that use `j`, `d` or `.d`, or a `.j` that sets steps (see Jam). A program with no `%`
returns the same voices as in 11.1, whatever a host passes. Its `duration`
is the same too, unless a voice has a negative timeScale: `duration` is now
time (see Hosts). See `docs/plans/whole-frame.md`.

### The `!` line

- `!` or `!N` stands alone on its line. Only a comment can share the line:
  `!8 // enters late`. A statement before or after it on the same line is now
  a parse error: `[0, 1] ! [2]`, `!8 [4, 5]`, and `!16 32`, which was a voice
  at 16 that played the note 32. A second `!` on the line (`[1]!!4`) is an
  error too. The message gives the line and column and says what to move.
- A line is a logical line. `;` ends a line as a newline does, so
  `[0, 1]; !8; [4, 5]` is legal.
- A `!` or `!N` before the first voice still gives that voice its offset.
  `section_ranges` still starts with an empty entry (`voice: null`) for such a
  program.
- No program in `examples/`, `corpus/` or `test/fixtures/` changes. Two test
  programs and one example in `STRUDEL_INTEGRATION.md` were rewritten.

### `.count` and `.duration`

- `.count` is the new name of `.length`: `A.count` is the number of pips in
  A, and `_.count` the number of pips in the voice that a `_` op works on.
  `.length` still runs, with a `deprecated-property` warning that names
  `.count`.
- A property read (`.count`, `.duration`, `.length`, `%.duration`) can
  stand as a timeScale in every position: after a
  range (`[0 -> 3 | A.duration]`), in a curly of reads
  (`[0 | {A.count, B.count}]`), after a curly of pips, after `| /`, and as a
  drop count. Before, these gave NaN or "Unsupported RandNum", with
  `.length` too. A name or a curly of names is not a read: it gives what it
  gave in 11.1, NaN and errors included. Only a fill time takes a name or a
  curly of names (`X : | {a, b}`). A subdivide inside a mot runs at parse
  time, so a read there is an error that names the position.
- `.duration` is new: `A.duration` and `_.duration` give the time of the mot,
  the sum of the absolute values of its timeScales. `[0 | 2, 1 | -3]` lasts
  5. A read of a name is one evaluation of it, by the rules of its binding,
  as `.length` was. `_.duration` makes an assignment deferred, as `_.count`
  does. Both properties work wherever `.length` did: a repeat count,
  arithmetic, a step or a duration in a mot, a range end, a curly.
- `A.count` and `A.duration` are always property reads, with or without
  spaces at the dot. Before 12.0 they were the dot operator with a name
  `count` or `duration`. To cog-add a mot named `count`, write `A .* count`.
  No program in the library on unet.run or in this repo binds either name.
- An assignment to `count`, `duration` or `length` gives the `reserved-name`
  warning. The program still runs.
- The time of a pip is the absolute value of its timeScale. Two times that
  differ by less than 1e-9 are the same time. `.duration`, fill, placement
  and the frame all use this time.

### Fill

- `X : | T` repeats X until the result lasts exactly T, and cuts the last
  pass short. `[0, 2, 4] : | 8` is `[0, 2, 4, 0, 2, 4, 0, 2]`. A pip that
  crosses the end is shortened, so `[0 | 2, 1 | 2] : | 3` is `[0 | 2, 1]`.
  So fill also cuts a mot at a time.
- T is a number, a fraction, arithmetic in parentheses, a property read, a
  curly or a name. It is evaluated once. X is evaluated once for each pass,
  so a fill that makes n passes makes the same choices as `X : n`.
- T of 0 gives an empty mot. A negative T, or a pass that lasts 0, is an
  error. A fill makes at most 100000 pips (`MAX_FILL_PIPS`).
- `X : %` fills X to the frame duration.
- A `:` whose count is a direct `.duration` read, as in `X : A.duration`,
  gives a `count-from-duration` warning. The warning names `: |`, or `: %`
  for `X : %.duration`. It is still a count. A pip count inside a mot,
  `[0 : A.duration]`, gives the same warning.

### The frame

- `%.duration = N` declares the frame duration. N is a number, a fraction or
  arithmetic on numbers, above 0. It stands above the first expression,
  once. It is not a statement of a voice. A name, a curly, a property read or
  a mot in N is an error.
- The frame duration is the declared one, else the host one, else the end of
  the longest voice after the `_` ops, offset included. `%.duration` reads
  it. A read in a voice or a `_` op with no declared or host duration is an
  error that names the declaration. So is an assignment `F = %.duration`,
  which reads at its statement. `%.count` is an error.
- The frame is in use when the program declares it or has a frame op. Then
  every voice is placed: it lasts the frame duration F. The offset is a
  leading rest. A voice that ends before F gets one rest at its end, and an
  empty voice is one rest of F. A voice that goes past F is cut at F, and a
  voice that enters at or after F is one rest of F. Both give a `voice-cut`
  warning with the voice and the time lost. A placed pip holds its time as
  a positive timeScale, also on the path of a frame op. Every voice ends on F: a
  voice that ends within the tolerance takes the difference on its last pip
  with more time than it.
- A program with no declaration and no frame op is not placed. Its offsets,
  voices and `duration` are as before, whatever frame duration the host
  passes. A test holds this for every program in `examples/` and
  `test/fixtures/`.
- Frame ops: a statement with a `%` operand runs once on each placed voice,
  after placement, in the order written. `%` is the voice. `% * [3, 0]` on a
  frame of 10 plays every voice in the frame twice and lasts 20. A section of
  frame ops is not a voice. `%.duration` in a frame op reads the frame
  duration, also when it came from the voices.
- Allowed on `%`: `*`, `^`, `s`, `f`, `>`, `k`, `,`, and the postfix `:`,
  `: |`, `: %`, `/` and `t`. `%` is the leftmost operand. The cog operators,
  `\`, `l`, `p` and `@` would give voices of different lengths. `~`,
  `.~` and `z` move notes by the pad rests. `||` is deprecated. Each is a
  parse error that names `_`. `j`, `d` and `.d` give their own error (see
  Jam). So is `%` on the right of
  an operator, `%` in an assignment, a statement with both `_` and `%`, and a
  `_` op written after a frame op.
- The right side of a frame op makes its random choices once, and every
  voice gets the same ones, as with a locked name. After each frame op the
  voices must last the same time, or the run stops with an error.
- A random count or fill time on `%` follows `CRUX_SEED`, in a run, a trace
  and the fold.
- `frame-random`: a warning when the frame is in use, its duration came from
  a voice, and the run had made an open or frozen choice by then.
- `_` is now called the voice placeholder, and a `_` statement a `_` op. They
  were the global placeholder and the global op. They were never global: a
  `_` op works on each voice alone. Nothing about `_` changes.

### Hosts

- `crux_interp(source, bindings, { frameDuration })`: a host passes a frame
  duration in Crux units as the third argument. The second stays the
  bindings map. The declaration wins. A value that is not a finite number
  above 0 is an error.
- The run result has `frame: { duration, source, used }`. `source` is
  `declared`, `host`, `voice N` or `none`. `used` says whether the frame was
  in use.
- `crux_trace`, `crux_fold`, `crux_program_metrics` and `crux_program_tiers`
  take `frameDuration` in their options and pass it on.
- New warning kinds: `deprecated-property`, `count-from-duration`,
  `voice-cut` and `frame-random`.
- New warning `drop-all`: a drop that removes every pip of a mot, such as
  `[0, 1] \ 2`. The result is an empty mot, as before. A drop on an empty
  mot gives no warning.
- New warning `pipe-then-drop`: `X | \N` is a drop on the one pip `X |`, so
  it leaves no pips. The warning names the divide form `| /N`. This case
  gives no `drop-all` warning.
- Fixed: `duration` in the run result is time: the end of the longest voice,
  with the absolute value of each timeScale. Before, it added signed
  timeScales, so `[0 | 3, 1 | -2]` reported 1 and `[0, 1] f [0 | -1]`
  reported 0. In the program library, "Palindrome" reported 0 for 2 units of
  music. `quanta_count` is the same number. No program in `examples/`,
  `corpus/` or `test/fixtures/` changes.
- Trace: a fill adds `:` frames, as a repeat does, with the pass as `copy`.
  The pip that a fill cut has `cut: true`, and `arg.ts` is its new time over
  its old time. A pip that placement cut has a `place` frame with
  `cut: true`. `%` adds a `%` frame, as `_` adds a `_` frame. A rest of an
  offset or of placement has no origin, and keeps none through an exact
  operator. The fold model keeps the time of a cut pip.
- The cost model counts `: |` as one operator, so a fill costs what a repeat
  costs.
- Golden does not pass its loop as the frame duration yet. That is a later
  change in the disrupterbox repo.

### Jam

Jam is the cog form `.j` only, and it sets timeScales: what `.d` did in
11.1. See `docs/plans/duration-and-replace.md`.

- `X .j R` sets the timeScale of each pip of X to the timeScale of the pip
  of R at that position; R cycles. The steps of R are not read, so `X .j B`
  gives X the rhythm of any mot B. A rest in R sets the timeScale only. The
  sign of a timeScale in R is ignored. The pips of X keep their steps,
  rests, diads and keys. With one pip in R it sets every timeScale:
  `[0 -> 5] @ [@-1 .j | 4]`.
- Breaking: before 12.0, `.j` also set steps: `[0, 1] .j [7]` was `[7, 7]`;
  now it is `[0, 1]`. It dropped diads and took the key from R. Every `.j`
  in the library on unet.run, `examples/`, `corpus/` and `test/fixtures/`
  had only `|` entries, and gives the same pips.
- Breaking: the fan `j` is a parse error that names `.j`, and `@i value`
  to replace a pip.
- `d` and `.d`, the 11.1 names of this operator, are parse errors that name
  `.j`. `d` is no longer a reserved letter: an assignment to it gives no
  warning (BWV 578 has one). The `fan-duration` warning is gone.
- `||` is still deprecated and runs, with its warning.
- `tools/migrate-jam.js` runs the old text as 11.1 did and the new text as
  12.0 does, and keeps a rewrite only when the pips stay the same:
  `j [| 2]` becomes `.j [| 2]`, `@-1 j | 4` becomes `@-1 .j | 4`, `@3 j 7`
  becomes `@3 7` (`| d` when the pip was not of duration 1), `.d` and `d`
  become `.j`, `|| k` becomes `* [| k]`. A `.j` or `j` it cannot keep is
  listed for a hand edit. Run it once on a program from before 12.0: it
  reads every `.j` as the old jam.
- `examples/`, `corpus/` and `test/fixtures/` use `.j` again in place of
  `.d`. The emitters (decompose, representations, experiments) write `.j`.
- The library on unet.run: `scripts/migrate_crux_jam.cjs` in disrupterbox.
  Dry run on 2026-12-10: 19 of 168 rows, none left, the same pips in every
  row. Run it with the deploy: before it runs, the rows with `j` do not
  parse.
- The old jam is kept only for the migration tool
  (`golden._cruxInternals.setLegacyJam`).

### Steps, fold and lens

Removed: steps (`s`, `.s`), fold (`f`) and lens (`l`, `.l`). Each says nothing
that the core operators cannot say. See `docs/plans/remove-steps-fold-lens.md`.

| Old | Write |
|---|---|
| `X s [k]` | `X * [0 -> k]` |
| `X .s [k]` | `X . [[0 -> k]]` |
| `X f [k]` | `X * [0, k \| -1]` |
| `N l [k]` | `N p ([0 -> k - 1] * [0 -> N.count - k])` |
| `N .l [k]` | `(N, N) p ([0 -> k - 1] * [0 -> N.count - 1])` |

- Breaking: each of the five is a parse error, with the line and column, that
  gives the form to write. On `%` too: `% f [1]` gives the fold error, not a
  frame error. `->` between mots (steps before 6.0) gives an error that names
  `* [0 -> k]` and `. [[0 -> k]]`.
- The letters `s`, `f` and `l` stay reserved: an assignment to one of them
  gives the `reserved-name` warning, which says the operator was removed.
- The fold form is one fan, so X is evaluated once and it works on `%`. The
  windows form needs `.count`, which reads only a name or `_`.
- The core forms fix two faults: `f` and `l` dropped the diad of each pip they
  copied, and `X f [k | -1]` left negative timeScales on its copy. A lens
  with a window wider than its mot returned the mot unchanged; the `p` form
  gives an empty mot.
- Cost (`src/refactor/cost.js`): `* [0, k | -1]` costs what `f [k]` cost: its
  `0`, comma, `|` and `-1` are free. A property read (`.count`, `.duration`)
  is one operator symbol; before, the tokenizer read `A.count` as `.c` and a
  name. On the 23 programs that the migration changes, the bits go from
  16753.0 to 17292.6 (+3.2%): steps cost 5 bits more each, a lens about 60.
- The generator dictionary (`src/refactor/generators.js`) proposes the core
  forms. A run of four is now written out; a run of five or more is still a
  generator. `src/experiments.js` writes the core forms.
- `examples/chorales/*.atoms.crux` (7 files, 33 operators) and
  `examples/lens.crux` use the core forms, with the same notes.
  `docs/atoms.md` was made before the change.
- The old operators are kept for the migration tool only
  (`golden._cruxInternals.setLegacyStepsFoldLens`).
- `tools/migrate-steps-fold-lens.js` rewrites old programs. It runs the old
  and new text under four run seeds and reports any change in the notes. It
  leaves an operator as written, and lists it, when there is no exact
  rewrite. When the left side of a lens is not a name it binds it to a new
  name (`W1 = B * A`) on the line before.
- The library on unet.run: `scripts/migrate_crux_steps_fold_lens.cjs` in
  disrupterbox, for `crux_programs` and the Crux code of `golden_mises`. Dry
  run on 2026-12-10: 15 programs and 2 mises, 39 operators. Two cases were
  decided by hand: the lens of "Super Minimal Walking" and of the mise
  "opinion" did nothing (4 pips, a window of 6) and is dropped; "Multi Choice
  Fill" keeps its notes for every fixed choice, but its random draws land
  differently under a run seed, and its rewrite is kept.

### Migration

- `tools/migrate-length.js` rewrites `.length` to `.count`. It reads the
  program with the parser, so comments and names stay as they are. It keeps
  a rewrite only when the pips stay the same, also on stdin, and reports
  "changed notes: left alone" when they do not. A second run changes
  nothing. With `--json`, every key is kept, and `--keys` takes a string
  under a named key even when it holds no `[`.
  No program in `examples/`, `corpus/` or `test/fixtures/` used `.length`.
  Four programs in the library on unet.run read it and need the same
  rewrite.
- Run `tools/migrate-jam.js` on programs from before 12.0 (see Jam).
- Run `tools/migrate-steps-fold-lens.js` on programs that use `s`, `.s`, `f`,
  `l` or `.l` (see Steps, fold and lens).
- Put each `!` and `!N` on its own line. The parse error says which
  statement to move.
- Rename a definition named `count`, `duration` or `length`. The
  `reserved-name` warning names each one.

### Faults in 11.1.0 that this release meets but does not fix

- `:` with a name or a curly as its count repeats one choice. With `n = 8`,
  `[{0 -> 9}] : n` gives eight equal notes. `[{0 -> 9}] : 8` gives eight
  choices.
- `[0, 1] : 2.5` throws "Invalid array length". `GRAMMAR.md` says a
  fractional count is cut toward zero, and `: (5/2)` is.

## 11.1.0 (2026-12-09)

New: the duration operator, and entries of `@` that replace. Deprecated: jam
(`j`, `.j`) and `||`. They still run as before, with a warning. No program
that ran in 11.0 changes its notes. See `docs/plans/duration-and-replace.md`.

- `X .d R` sets the duration of each pip of X to the timeScale of the pip of
  R at that position; R cycles. The steps of R are not read, so `X .d B`
  gives X the rhythm of any mot B. A rest in R sets the duration only. The
  sign of a timeScale in R is ignored. The pips of X keep their steps, rests,
  diads and keys.
- `X d R` has no fan form. With one pip in R it sets every duration, the same
  as `.d`: `[0 -> 5] @ [@-1 d | 4]`. With more pips it runs as `.d`, with a
  warning (`fan-duration`) that names `.d`.
- `d` and `.d` are lexical, like `j`: `dur`, `d2` and `dd` are names. An
  assignment to `d` gives the `reserved-name` warning. A program that uses
  `d` as a name still runs (BWV 578 in `examples/` does).
- An at-index entry with no operator replaces its target, the one pip or the
  whole range, with the value: `@6 7` (duration 1), `@0 2 | 2`, `@0 r`,
  `@2 [5, 4]` (two pips in the place of one), `@1..3 [7 | 3]`, `@4 []`
  (removes the pip), `@0 A`. Before, an entry with no operator was a parse
  error (the 3.x form, which added the value). `@3 .5` is still refused as
  ambiguous; the message names `@3 0.5`.
- Deprecated, with a `deprecated-operator` warning that gives the new form:
  `j`, `.j` and `||`. `X .j [|, | /2]` is `X .d [|, | /2]`; `@3 j 7` is
  `@3 7`, with `| d` when the pip was not of duration 1; `@-1 j | 4` is
  `@-1 d | 4`; `X || k` is `X * [| k]`.
- `crux_interp(...).warnings` can now hold warnings found while the program
  runs (`fan-duration`), after the parse warnings.
- Fixed: a diad takes a duration that is written after its last step.
  `[12 & 15 & 19 | 4]` is the same as `[12 | 4 & 15 & 19]`. Before, that
  duration was not read, so the text that a diad prints as did not give the
  diad back. When both are written, the first step's duration is used, as
  before. Fixed: `||` keeps diads (`[12 & 15 & 19] || [4]`). These two are
  the exception to "no program changes its notes": a program that wrote
  either form now plays what it wrote. No program in `examples/`, `corpus/`
  or the tests changes.
- `tools/migrate-jam.js` rewrites old programs. It keeps a rewrite only when
  the program gives the same pips, and reports any operator it leaves.
  Rewritten with it: 290 operators in `examples/`, `corpus/` and
  `test/fixtures/`, all with the same pips. `corpus/melodies_decomposed.yaml`
  uses `.d`. The program library on unet.run: 171 operators in 25 rows,
  `scripts/migrate_crux_jam.cjs` in disrupterbox (dry run: same pips for
  every row).
- The generators write the new forms: `decompose` and `representations`
  write `.d`, the refactor generators `* [| s]`, the experiments `d` and `.d`.
  The cost model counts `.d` and `d` as operators. A program rewritten from
  `||` to `* [| k]` costs a few bits more.
- Trace: `d` and `.d` add op frames as `j` and `.j` did. A pip that passed
  `* [| k]` gets the exact `*` frame that `||` gave, so the fold counts are
  the same.
- Removed: `tools/migrate-at-entries.js` and its test. It rewrote `@3 -3` (3.x)
  as `@3 * -3`; in 11.1 `@3 -3` is a valid replacement, so the tool would
  change programs.

## 11.0.0 (2026-12-08)

Breaking for hosts. Directives leave the core. A line `// #name value` is
only a comment to Crux now. Directives are a convention of the hosts (Golden,
Wad); the shared reader is in the disrupterbox repo,
`modules/golden/crux_directives.js`.

Removed:
- `routing`, `samplers` and `directives` on the `crux_interp` result (and so
  on the `crux_trace` result).
- `golden.CruxExtractDirectives` and `golden.CruxExtractDirectivesPoly`.
- The fold's fallback to `// #theme` and `// #core` in the program:
  `crux_fold`, `crux_fold_model`, `crux_program_tiers`,
  `crux_program_metrics` and `crux_reduction_metrics` take themes and the
  core from options only.

Added:
- `section_ranges` on the `crux_interp` result: one entry per section,
  `{ start, end, line_start, line_end, voice }`. Offsets are into the source
  as given; each section after the first starts at its `!`. `voice` is the
  index in `sections` (1-based), or null for a section that plays nothing.
- `golden.CruxSectionRanges(source)`: the same, from a parse with no run.
- `crux_program_tiers(source, options)` and `crux_program_metrics(source,
  options)` take `options.core`, the text of a `#core` line.
  `crux_reduction_metrics` takes that text as `options.core` too, as well as
  the parsed core.

What a host must do:
- Read its directive lines itself, for example with
  `crux_directives.js`. Use `section_ranges` to tell which section a line is
  in.
- Pass `themes` (an array of names) and `core` (the `#core` text) to the
  fold. Without them the fold has no themes picked by hand and no focus
  levels.

No program changes its notes. `tools/fold-report.js` reads `#theme` and
`#core` itself, so its report is the same.

## 10.2.0 (2026-12-07)

Per-voice values in global ops.

- `_.length` is the number of pips in the voice a global op is working on.
  Before, `_.length` parsed as `_ . length` (the cog dot with a mot named
  `length`). No program in the library, `examples/` or `test/` used that.
- An assignment whose expression uses `_`, or a name defined that way, is
  deferred: bound with no evaluation, it adds nothing to its voice, and it is
  worked out for each voice when a global op uses it. Before, such an
  assignment was an error.
- New warning `assignment-after-output`: an ordinary assignment after a
  voice's expression becomes the voice's output, and the expression is not
  played. Behaviour is unchanged; only the warning is new.

No program in the library changes its output.

## 10.1.0 (2026-12-07)

Postfix repeat takes a name: `n = 4` then `X : n` repeats `X` four times. The
name must hold a single number, as in other numeric places. A fractional
count from a name or an expression is now cut toward zero instead of failing.
No existing program changes its output. Pip-level repeat inside a mot
(`[0 : n]`) still takes only a number or a curly.

## 10.0.0 (2026-12-07)

Breaking. Postfix zip `(A, B, C)z` is removed: write `A z B z C`. Binary `z`
binds looser than the other binary operators and tighter than `,`. `A * 2 z B * 3` is now `(A * 2) z (B * 3)`. Before, `z` had the
precedence of `*`, so `A z B * C` meant `(A z B) * C`; now it means
`A z (B * C)`. Write `(A z B) * C` for the old meaning.

- No program in the library, `examples/`, `corpus/` or `test/` changes its
  output: every binary zip in them already had parentheses around compound
  operands. Checked by running all 447 programs before and after.
- A zip chain flattens by the shape of the parse, not by the first character:
  `(A) z B z C` is now one three-way zip, as `A z B z C` is.
- In an at-index entry, `z` applies to the result of the operators before it:
  `[0, 1, 2] @ [@1 * 3 z [7]]` gives `[0, 4, 7, 2]`.
- Postfix `z` still parses, to give an error that names the binary form. A
  program that uses it no longer runs. `tools/migrate-postfix-zip.js` rewrites
  old programs (files, or with `--json` the programs inside JSON files):
  `(A, B, C)z` becomes `A z B z C`, and `(A, B * 2)z * |/2` becomes
  `(A z B * 2) * |/2`. `scripts/migrate_crux_postfix_zip.cjs` in disrupterbox
  does the same for the program library.
- Rewritten with the tool: 12 zips in `examples/` and `test/fixtures/`, 4 in
  Golden's program fixture. Each gives the same pips as before. The library
  has 5 postfix zips in 3 rows (BWV 578, Cello Suite BWV 1007, Invention 1);
  the dry run gives the same pips for each.
- `ZipColumns` is gone from the interpreter and the trace (op `zip`); a zip is
  always `ZipInfix` (op `z`).

## 9.0.1 (2026-12-05)

Fix in the trace (`src/fold/trace.js`). A `.` whose right side splits pips
(`X . [[0,1]/, [0,0]]`) makes more pips than its left side. The trace gave
those pips no history, so `#core` shares, the mot view and the fold counted
them as written in the voice line. Now each pip of a group keeps the history
of the left pip it came from, with the split frame that `@` gives its parts.
A group of one pip keeps the exact frame. No output changes. Of the programs
in `examples/` and `corpus/`, one fold count changes (`bwv1.6.atoms`: one
note less edited at stop 7).

## 9.0.0 (2026-12-03)

Breaking. The operator letters `j`, `l`, `f`, `t` and `m` (and `.j`, `.l`,
`.t`, `.m`) are lexical, as `k`, `s`, `p` and `z` already were: the letter must
not touch a letter, digit or `_` after it. `B l3` (lens 3) is now written
`B l 3`. Before, these letters were read as operators wherever they stood, so
`[2] jam` silently meant `[2] j am`; now it is a parse error.

- Names that start with these letters (`jam`, `lens`, `tie`, `fold`) are
  names in every position.
- A parse error at a glued operator names the fix: `"l" is an operator and
  must not touch what follows it. Write "l 3", not "l3" ...`. The same message
  now shows for `k`, `s`, `p` and `z` (`x s2`).
- `tools/migrate-glued-ops.js` puts the space in old programs, where the old
  grammar read the operator, so the notes do not change. `x .j3` is the case
  the parse cannot find (in 9.0 it is `x . j3`, the dot operator and a name),
  so the tool spaces `.j .l .t .m` before a letter or digit first.
- Of the 285 programs in `examples/` and `corpus/`, none changes. In the
  program library, one row does (`Etude 3`, `nug l3`): 1 of 197 rows on
  unet.run on 2026-12-03, and the same row in Golden's test fixture.

New: warnings. An assignment to `r` or to an operator letter
(`f j k l m p s t z`) parses and runs, but a later use can be read as the rest
or the operator, so the parse records a warning.

- `crux_interp(src).warnings` and the parse result's `warnings`: a list of
  `{ kind, name, message, position, line, column }`. Positions are in the
  source as given.
- `golden.CruxWarnings(src)` gives the same list without running the program
  (`[]` when it does not parse).

## 8.2.0 (2026-12-03)

New: `src/fold/tiers.js`, the tier count for `// #core`. Golden's strip and
`tools/fold-report.js` use it, so they give the same numbers. Wad can use it
once its bundle is 8.2.0. No program changes.

- `golden.crux_read_core(text, names)` reads `#core` as written: with `/`,
  the last group is the core and the groups before it are levels. Unlike the
  fold, no level is derived.
- `golden.crux_tier_notes(trace, source)` gives, for each note that sounds,
  the definitions it passed through and the definition that wrote its pip.
- `golden.crux_tiers(notes, core)` counts `via`, `own`, `levelVia`,
  `levelAll`, `rest`, `restRoots` and `restCounts`.
- `golden.crux_program_tiers(source)` does the three for one program text.
- `tools/fold-report.js` prints a tiers line under the ladder, and
  `--json` has `tiers`.

## 8.1.0 (2026-12-03)

New: pick, `X p I`. For each pip of I in order, it takes the pip of X at
that index. No program that parsed before changes: `X p Y` was a parse error
since 5.0.0. All 285 programs in `examples/` and `corpus/` give the same pips.
See `docs/plans/pick-operator.md`.

- The index is the step of the I pip, cut toward zero. Negative counts from
  the end. An index outside X is skipped.
- The order follows I, and an index can repeat: `toon p [7 -> 0]` reverses
  an 8-pip mot, `toon p [0, 2, 4, 6]` takes every other pip.
- The I pip's timeScale multiplies the picked pip's duration. Its sign is
  ignored. A rest in I gives a rest of its duration.
- The picked pip keeps its step, tag, diad and key. There is no cog form.
- `p` is lexical, like `k` and `z`: `pip`, `pluck` and `p2` are names. A name
  `p` still works as an operand.
- Trace: `p` is exact. Each picked pip has a `p` frame with its index, so a
  definition picked from a theme folds onto the theme.

## 8.0.0 (2026-12-03)

Breaking, in a small way. `s` now does what `*` does with a run of steps on
the right: `A s [k | t]` is `A * [0 | t, 1 | t, ..., k | t]`. Programs that
use `s` or `.s` on diads, or with a negative timeScale on the right, play
different notes. All 285 programs in `examples/` and `corpus/` give the same
pips as in 7.0.0. The program library on unet.run was not checked.

- Diads are kept. `[0 & 4] s [1]` is `[0 & 4, 1 & 5]`; before, `[0, 1]`.
  The same holds for `.s`.
- A negative timeScale on the right of `s` reverses the left mot in each
  copy, as with `*`. `[0, 1] s [2 | -1]` is `[1, 0, 2, 1, 3, 2]`. Before, it
  kept the order and wrote a negative duration into every pip.
- `.s` uses the size of a negative timeScale and reverses nothing: each run
  is one pip, and one pip reversed is the same pip.
- Each output pip keeps the source position of its left pip, as with `*`.
  Before, `s` dropped it.

## 7.1.0 (2026-12-03)

The fold accepts a composite core: a `#core` name whose definition writes no
pips of its own, such as `S = a, b, c` or `B = (A * [1]) @ [@1 * 5]`.

- The core stop shows the cell-level entries that the composite's notes
  reach. A note is a core note when it passed through the composite. Other
  uses of the same entries are hidden, as before.
- The level info of the core stop has `cells`: the entries that a composite
  reaches, by name. `names` lists the composite itself. `missing` now holds
  only names that are not definitions. Before, a composite was listed as
  missing and every note was hidden.
- A derived ladder counts the composite and its cells as core, not as
  ancestors.
- `tools/fold-report.js` says "no definition" for a missing core name and
  lists the cells of a composite.

## 7.0.0 (2026-12-03)

Breaking. The mirror operators `m` and `.m` are removed. `^` and `*` say the
same thing: `X m [c]` is `X ^ [-1] * [2c]`, and `X m [0]` is `X ^ [-1]`.
`X .m Y` is `X ^ [-1] . (Y ^ [2])`. See `docs/plans/remove-mirror.md`.

- `m` and `.m` still parse, to give an error that names the rewrite. A program
  that uses them no longer runs. `tools/migrate-mirror.js` rewrites old
  programs (files, or with `--json` the programs inside JSON files).
- `^ [-1]` keeps both steps of a diad. `m` dropped the second one:
  `[1 & 3] m [0]` gave `[-1]`, `[1 & 3] ^ [-1]` gives `[-1 & -3]`.
- `^` with a negative timeScale reverses, as `*` does. `m` did not.
- `^` gives `0`, not `-0`, so `[0] ^ [-1]` is `[0]`.
- Cost model: a `-1` that is the only argument of `^` is free. `^ [-1]` costs
  6 bits (`m [0]` was 7) and `^ -1` costs 4 (`m 0` was 5). Reduction scores of
  programs with inversions go down a little.
- The kernel, the representations and the refactor grammar now write
  `(M ^ [-1])` for an inverted reference.
- The fold has no `m` frames. `^` was already undone at stop 3.
- `examples/` and `corpus/` are rewritten (770 operators in 106 files). No
  program changes its output.

## 6.0.1 (2026-12-03)

Fix. A name used in its own definition, as in `A = [0, 1] s [-3]` then
`A = A * [1, 0]`, ended in a stack overflow. Names in a definition are looked
up when it is used, so the new `A` expanded into itself without end. Now a
name used in its own definition means the value it had before the
definition. Other names are still looked up when used.

- This also holds through other names: with `C = A * [2]`, `A = C, [9]` uses
  the earlier `A` inside `C`.
- A name used in its own first definition is the usual "undeclared
  identifier" error.
- `A := A * [1, 0]` ran, but the program statistics (pip count and depth)
  then looped and overflowed. They now stop at a name that is already being
  expanded, so for such programs they leave out the earlier value.
- Any cycle that is still missed gives a "expands into itself" error instead
  of a stack overflow.
- No program in `examples/`, `corpus/` or the library changes its output.

## 6.0.0 (2026-12-03)

Breaking. `->` now means one thing: a range to a target, inside a mot. The
steps operator is `s`, and `*` inside a mot no longer changes meaning with the
length of a value. `tools/migrate-steps.js` rewrites old programs. Seven
files in `examples/chorales/` used the old steps operator; they are rewritten,
and all 284 files in `examples/` and `corpus/` give the same pips as before.
Five programs in the library use it too; rewrite them with the same tool. No
program in the library, `examples/` or `corpus/` used the two `*` forms.

- Steps is `s` (fan) and `.s` (cog). Before, it was `->` and `.->`, which read
  like a range: `[2] -> [3]` was `[2, 3, 4, 5]`, but `[2 -> 3]` is `[2, 3]`.
  `s` keeps the meaning: `k` is how far to go, not where to stop. `->` or `.->`
  between mots is now an error that names `s` or `.s`. Two bare numbers,
  `3 -> 5`, are still one range pip.
- Inside a mot, arithmetic needs single numbers. Before, `[T * 2]` was
  multiplication when `T` held one number and the fan add when it held more.
  Now a longer `T` is an error. For the fan add inside a mot, put a mot on the
  right: `[T * [2]]`. `[(T * 2)]` follows the same rule.
- `[X] * [Y]` inside a mot is the fan add, as it is outside. Before, when both
  sides were one pip, it kept only `[Y]`: `[0, [1] * [2], 4]` was
  `[0, [2], 4]`. Now it is `[0, 3, 4]`.
- The refactor generators write `s` and `.s`.
- New: `tools/migrate-steps.js` (with `test/migrate-steps.test.js`). It
  rewrites only the operators that the grammar reads as steps, so ranges,
  curlies and comments do not change.

## 5.0.0 (2026-12-03)

Breaking. Programs that use a pad entry (`x:` with no count), an operator
alias, or the `c`, `g`, `r` or `p` operators no longer parse. No program in
`examples/` or `corpus/` used them. In the library, only "Symbolic Operators"
used aliases; it is rewritten with `*` and `.`.

- Removed the pad entry. In a cog right operand, `[7, 0:, 7]` held the first
  and last entries at the ends of the left operand and repeated `0` between
  them. Fan operators ignored the marker. Write the mask out in full instead.
  `x: N` (repeat N times) is unchanged.
- Removed operator aliases (`splay = *`, then `A splay B`). Write the operator.
- Removed `c` and `.c` (constraint), `g` and `.g` (Glass), `r` and `.r`
  (Reich), and `p` (Pärt). `r` is still the rest. To remove pips at given
  positions, use `@` with an empty fan: `A @ [@0..1 * []]`.
- `@3 r | 2` (the 3.x form) now gets the ordinary "has no operator" error,
  which shows `@3 * r | 2`.
- New example: `examples/lens.crux`, for `l`.

## 4.0.0 (2026-12-01)

Breaking. Programs with `@` entries in the 3.x form no longer parse. Programs
that jam a step onto pips with durations other than 1 play different
durations. Convert old programs with `node tools/migrate-at-entries.js`.

- `@` entries name an operator. `[@3 -3]` is now written `[@3 * -3]`; any
  binary operator, dotted operator, `z`, `k`, operator alias or `@` may be
  used, and several in a chain: `[@1 * [3] || 2]`. The target is a mot: the
  pip at the index, or the pips of a range.
- New: ranges, `@first..last`, both ends in the range. A negative end counts
  from the back of the original mot. A range is cut at the ends of the mot.
- `first` after `last`, and two entries that share a pip, are errors. Before,
  two entries at one index both applied.
- An entry without an operator is a parse error with the line and column and
  the new spelling. `[@3 r | 2]` and `[@3 .5]` are refused too: 4.0 would read
  `r` and `.` as operators. Write `[@3 * [r | 2]]` and `[@3 * .5]`.
- An entry whose result is empty removes its target: `[@1 c [0]]`.
- An entry now keeps the diads of its target and of its argument, as `*`
  does. 3.x dropped them. A negative duration in the argument reverses, as
  with `*`; 3.x wrote a negative timeScale.
- Converting: `@3 -3` to `@3 * -3`, `@5 [4, 3]/` to `@5 * [4, 3]/`, other
  values in brackets (`@3 r` to `@3 * [r]`, `@3 5 | 2` to `@3 * [5 | 2]`),
  `@3 | 2` to `@3 j | 2`. `tools/migrate-at-entries.js` does this, keeps
  comments and spacing, and changes nothing in text already in the 4.0 form.
  `scripts/migrate_crux_at_entries.cjs` in disrupterbox converts the program
  library.
- Jam (`j`, `.j`): a right-hand pip with timeScale 1 keeps the left duration.
  `[1 | 2] j [7]` is `[7 | 2]`; before, `[7]`. `[1 | 2] j [r]` is `[r | 2]`.
  Any other timeScale sets the duration, as before. `7 |` now sets the step
  and keeps the duration; before, it kept both. `| 3` and `|` are unchanged.
  `7 | 1` is the same as `7`; to force a duration of 1, jam twice:
  `X j [7] j [| 1]`.
- Trace and fold: an `@` still writes one `@` frame per pip, and the
  operators inside an entry add none. The fold model is unchanged.
- A seeded curly (`{...}?name`, `{...}$name`) chooses from its place in the
  text. Converting a program moves text, so such a curly after a converted
  entry can choose differently.
- Cost model (`src/refactor/cost.js`): `..` is one operator symbol. The
  refactoring engine writes edits as `@i * d`.

## 3.0.0 (2026-12-01)

Breaking. Programs that use a curly inside an `=` name that is used more than
once now play different notes.

- `A = expr` is locked: every use of `A` in a run makes the same random
  choices. The first use records them and later uses replay them. The
  expression is still substituted where `A` is used, so `.` sees its nesting.
  A choice is recorded by the innermost locked name being evaluated. Before,
  each use chose again. Write `A ?= expr` for that.
- New: `A ?= expr`, the unlocked assignment (the old meaning of `=`).
- `A := expr` still parses and behaves as before. It is deprecated: write
  `A = expr`.
- Curly flavors. `{0, 1}?beef` is seeded: chosen at each evaluation, the same
  sequence in every run. `{0, 1}$` is frozen: chosen at the first evaluation
  in a run. `{0, 1}` (open) and `{0, 1}$beef` (frozen-seeded) are unchanged.
  A `?name` curly starts where `$name` does, so its first choice is the
  `$name` choice. Each `?name` curly has its own sequence.
- A seed name must touch its sigil. `{0, 1}$ beef` no longer reads `beef` as
  the seed. `{0, 1}$ m [1]` is a frozen curly, then the mirror operator.
- Removed: `$H` and `$heisenberg` (2.5.0). `H` and `heisenberg` are ordinary
  seed names again, so `{0, 1}$H` is now frozen-seeded. Removed
  `golden.CRUX_LOOP` and `result.heisenberg`. A host that wants new choices
  runs the program again with another `golden.CRUX_SEED`.
- New: `result.random` from `crux_interp`, true when the run drew from the run
  generator (an open or frozen choice was made). When it is false, another run
  gives the same notes.
- `CruxRewriteCurlySeeds` (freeze seeds) keeps each curly's flavor: `{0, 1}`
  becomes `{0, 1}?hhhh` and `{0, 1}$` becomes `{0, 1}$hhhh`. Before, an open
  curly became pinned, which changed what the program played.
- The `?` pip had no parse path since before 2.5.0. Its last evaluator branch
  is removed. Write `{-7 -> 7}`.
- Cost model: a seed after a curly costs 4 bits for the sigil and 4 bits per
  character of the name; a bare `$` is an operator symbol (4 bits); `?=` is
  2 bits.
- See `docs/crux-agent-guide.md` section 1.7.

## 2.5.0 (2026-12-01)

- `$H` after a curly (long form `$heisenberg`) marks a choice that is never
  pinned: `{0, 1}$H`. It is chosen again at each evaluation. Hosts that loop
  can set `golden.CRUX_LOOP` (an integer) next to `golden.CRUX_SEED`: the `$H`
  choices change with it and nothing else does. `crux_interp` returns
  `heisenberg: true` for a program with a `$H` choice.
- `H` and `heisenberg` are no longer seeds. A program that used `$H` or
  `$heisenberg` as a plain seed now gets a choice that changes.
- Fix: under `golden.CRUX_SEED`, each mot started its own generator from the
  run seed, so separate mots (`[{0, 1}], [{0, 1}]`) picked alike. All choices
  with no seed now share one generator for the run. A program with such choices
  gives different notes for a given run seed (`// #seed` in Golden) than
  before. Choices with their own seed (`$beef`) and runs with no run seed are
  not changed.
- `CruxRewriteCurlySeeds` leaves a curly alone when it has any seed or `$H`.
  Before, it added a second seed after a seed that was not 4 hex digits.
- See `docs/crux-agent-guide.md` section 1.7.

## 2.4.0 (2026-11-30)

- Key contexts: `X k K` gives the notes of `X` a key, written in X's own frame
  and time. `K` is a mot of degrees (`k [0]`, the key lane's mot form), a path
  of Roman numerals (`k [I | 4, V | 2, vi~]`) or `c`, the chromatic context.
  The innermost context wins, and the global `// #keyLane` is the outermost
  one, so programs without `k` give the same notes as before. The context moves
  with its figure through every operator; under `X * [t]` its degree moves by
  `t`. Steps do not change: each pip carries `key = { area, base, ctx }`, and a
  host turns it into accidentals. `tools/key-lane.js` does; Golden does not yet.
  See `docs/crux-key-lane.md`.
- `k` between two operands is now the key context operator. A program that
  aliased an operator to the name `k` (`k = *`) and wrote `X k Y` must rename it.
  `k` as a name elsewhere (`k = [1]`, `[0] * k`) still works.
- A tie (`t`, `.t`) does not merge two notes that sit under different keys.
- Cost model: `k` is an operator letter (4 bits); a numeral in a key path is 5
  bits, as a key in the lane.

## 2.3.0 (2026-11-29)

- Chained ranges inside a mot: `[0 -> 2 -> 0]` is `[0, 1, 2, 1, 0]`. Each
  point is a target. A note is not repeated where two segments meet, so
  `[0 -> 0 -> 0]` is `[0]`. A fractional point is played, and the fill
  between points uses whole steps. Names, arithmetic and `| ts` work as in a
  two-point range. Curly braces and `->` outside a mot are unchanged.
- `findAllPipsWithPositions` reports the middle points of a chain as
  `[via0]`, `[via1]`, ... with `rangeVia` set.

## 2.2.0 (2026-11-24)

- Binary zip: `A z B` is `(A, B)z`, and `A z B z C` is one three-way zip.
  Postfix `z` applies only when no operand follows it.
- `z` followed by a letter, digit or `_` is part of a name, never the zip operator.
- Arithmetic and names inside a mot: `+ - * /` on numbers and on names bound to
  one number; range endpoints take the same (`[0 -> P]`).
- Member access is limited to `.length`, so `x . y` is always a tile-add.
- Fold view: stops 6 to 11, `#core` (with and without levels), hidden notes,
  splits fold onto the notes they replace.
- Build: `golden.cruxSourceHash` and a `Version:` banner line in each bundle;
  `node build.js --version`.

## 2.1.0 (2026-11-16)

- `seedEnv` option on `crux_interp` and `crux_env` for host-supplied bindings.

## 2.0.0 (2026-11-16)

- Breaking: `/` subdivides by total duration, not pip count.
