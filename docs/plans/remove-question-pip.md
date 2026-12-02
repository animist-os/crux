# Remove the `?` pip

Status: steps 1, 2 and 4 done in 3.0.0 (folded into that release, not a 2.5.1). Step 3 open. Step 5 not done. Written 2026-12-01 from a disrupterbox session.

## Goal

`?` as a pip meant "a random step from -7 to 7". It is too specific. The
same thing is written `{-7 -> 7}`, which also takes a seed. Remove what is
left of `?` and make sure no program uses it.

## What is there now (checked 2026-12-01, Crux 2.5.0)

- **The grammar does not accept `?`.** `specialChar` in `src/grammar.js` is
  `"r" ~alnum` only. `[?]`, `[0, ?, 1]` and `[? | 2]` all fail to parse with
  the current bundle. `GRAMMAR.md` line 936 says the same.
- **Dead code in the evaluator.** `Mot.eval` in `src/index.js` still has a
  branch for a pip with the tag `?` ("Resolve bare '?' tag to random in
  [-7,7]", near line 3494). No parse path makes such a pip.
- **No program in the repo uses it.** A search of the 154 files under
  `examples/` and the 112 programs in
  `modules/golden/test_fixtures/crux_programs.json` (disrupterbox) found no
  `?` pip outside comments.
- **Stale notes.** `NOTES.md` lines 379 and 477 mention `?` as an idea.

So the parser work is already done. What is left is cleanup and a check of
the places this search could not reach.

## Steps

1. Delete the `hasTag('?')` branch in `Mot.eval`. Run `node --test`.
2. Search again before the change, in case programs were added:
   - `examples/`, `corpus/`, `test/fixtures/`
   - Strings in `test/*.test.js`
   - A `?` pip looks like `[?`, `, ?` or `? |` outside a `//` comment. Do not
     match `?` in JavaScript (`a ? b : c`, `?.`, regex).
3. Check the stores this repo does not hold:
   - The `crux_programs` table in `dbs/locker.sqlite` on unet.run (the Golden
     library; see `docs/crux-library.md` in disrupterbox). The fixture is a
     copy and may be behind.
   - Wad's own programs and Lup's examples.
   - Saved Golden snapshots that hold Crux code (CruxPanel and CruxerPanel
     ideas in `golden_mises`).
   Any `?` pip there is already broken, because it does not parse. Rewrite it
   as `{-7 -> 7}`. Keep a timescale: `? | 2` becomes `{-7 -> 7} | 2`.
4. Docs: change the `GRAMMAR.md` line to say `?` was removed and name the
   replacement. Remove or mark the two `NOTES.md` lines. Add one line to
   `docs/crux-agent-guide.md` section 1.2 (errors) only if agents still write
   `?`.
5. Optional: a clearer parse error. A `?` where a pip is expected could say
   "`?` is not a pip. Use `{-7 -> 7}`." This needs a grammar rule that matches
   `?` and throws, so weigh it against keeping the grammar small.
6. `CHANGELOG.md`: a patch entry (2.5.1). No host can notice step 1. If step 5
   is done, say so. Run `node build.js` and commit the bundles.

## Not in scope

- Random flavors and locked assignment: see
  `random-flavors-and-locked-assign.md`. That plan proposes `?` as a sigil
  after a curly (`{0,1}?beef`) and in `?=`. It is not a pip. Do this cleanup
  first so the two uses of `?` never exist at the same time.

## Done means

- `grep -n "'?'" src/index.js` finds nothing.
- `node --test` passes and `node build.js --check` reports a match.
- The checks in step 3 are done or listed as open, with who has access.

## Built (2026-12-01)

- Step 1: the `hasTag('?')` branch is gone from `Mot.eval`.
- Step 2: searched again. No `?` pip in `examples/`, `corpus/`,
  `test/fixtures/`, test strings, or the 112 programs in
  `modules/golden/test_fixtures/crux_programs.json`.
- Step 4: `GRAMMAR.md` names the replacement; the two `NOTES.md` lines are
  marked. Nothing added to the guide's errors section.
- Step 3 is open: the `crux_programs` table on unet.run, saved Golden
  snapshots, Wad and Lup need someone with access to those stores.
- Step 6: released as part of 3.0.0 with the random flavors.
