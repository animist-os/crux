# Crux changelog

The version in `package.json` is stamped into every bundle as `golden.cruxVersion`.
Each bundle also carries `golden.cruxSourceHash`, a short hash of the source it
was built from. `node build.js --version` prints both for the current checkout.
If a host shows the same version but a different hash, its copy is out of date.

Bump the version for any change a host can notice: grammar, evaluation, the
`golden.*` API, or directives. Patch for fixes, minor for additions, major for
changes that can break existing programs or hosts.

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
