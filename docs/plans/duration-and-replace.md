# Jam sets timeScales, replace in @, || deprecated (Crux 11.1 and 12.0)

Status: 11.1 built and committed (2026-12-09). The 12.0 change (jam is `.j`) built 2026-12-10, not committed. The program library on unet.run is not migrated yet: run scripts/migrate_crux_jam.cjs there with the 12.0 deploy.

## Update for 12.0 (Andy, 2026-12-10)

"Duration" and the letter `d` read as if a length in time were set, where a
relative timeScale is set absolutely. So the operator is jam again, cog only:

- `.j` does what 11.1's `.d` did (below). With one pip on the right it sets
  every timeScale: `@-1 .j | 4`.
- `j` (the fan form) is a parse error that names `.j` and `@i value`.
- `d` and `.d` are parse errors that name `.j`. `d` is a name again.
- `||` stays deprecated, as in 11.1.
- `tools/migrate-jam.js` compares the old text run as 11.1 with the new text
  run as 12.0 (`setLegacyJam`). The library is migrated with the 12.0 deploy.

The 11.1 decisions follow; read `.d` as `.j`.

## Decisions (Andy, 2026-12-09)

- New operator `.d` (cog duration). For each left pip, the duration is set
  to the timeScale of the right pip at that position (the right side cycles).
  The steps of the right side are ignored, so the rhythm of any mot can be
  put on another mot: `melody .d figure`.
  - A rest on the right keeps the left pip as it is and sets its duration.
  - The sign of the right timeScale is ignored.
  - The left pip keeps its step, tag, diad and key.
- `d` (no dot) has no fan form. With one pip on the right it is the same as
  `.d`. With more than one, it runs as `.d` and gives a warning that names
  `.d`. `@-1 d | 4` is the usual way to set one duration.
- `@i value` (an entry with no operator) replaces the target: the pip, or the
  whole range `@i..j`, becomes the value. The value is any mot value: a pip
  with its duration (`@6 7`, `@0 2 | 2`), a rest, a mot (`@2 [5, 4]`), an
  empty mot (`@4 []`, removes the pip), a curly, a name.
  The whole pip is replaced: `@6 7` has duration 1.
- `j`, `.j` and `||` are deprecated. They still run as before, with a warning
  that gives the new form:
  - `X .j [|, | /2]` -> `X .d [|, | /2]`
  - `X @ [@6 j 7]` -> `X @ [@6 7]` (with `| d` when the pip was longer)
  - `X @ [@-1 j | 4]` -> `X @ [@-1 d | 4]`
  - `X || 2` -> `X * [| 2]`
  A later major version can make them errors.
- Version 11.1.0: nothing that runs today changes its notes. `d` becomes an
  operator letter (lexical, like `j`); an assignment to `d` gives the
  reserved-name warning.

## Work

1. Grammar and interpreter: `d`, `.d`, bare `@` entries (single index and
   range), warnings for `j`, `.j`, `||`, runtime warning for fan `d`.
2. Trace and fold: `.d` and `d` are exact one-to-one ops (as `.j`).
3. Emitters write the new forms: representations and decompose (`.d`),
   refactor generators (`* [| s]`), cost model (`.d`).
4. `tools/migrate-jam.js`: runs each program, rewrites `.j`/`j`/`||` only
   where the new form gives the same pips, reports the rest. Rewrite
   `examples/`, `corpus/`, test fixtures. A disrupterbox script for the
   program library.
5. Docs: CHANGELOG, GRAMMAR, HELP, agent guide, reference manual, Golden
   Help page, tutorial.
