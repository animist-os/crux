# Crux

A tiny language for algorithmic music. Build phrases ("mots") from relative pitch/time events ("pips"), then transform and combine them with a small, composable operator set.

- Relative pitch (step) and duration (timeScale), including fractional steps like `1/2`
- Two mapping semantics for binary ops: **fan** (spread) and **cog** (tile)
- Concise sequencing: concatenation, postfix repeat, drop and subdivide
- Musical transforms: inversion (`^ [-1]`), tie, jam (`.j`), rotate, pick; steps, fold and windows from `*`, ranges and `p`
- Fill to a time (`X : | 8`) and cut at a time
- Parallel voices with `!`, chords with `&`
- A shared frame of time for all voices: `%.duration = 16`, and frame ops such as `% * [3, 0]`

## User libraries

Use `// #import ornaments.crux` to share operators between scores.
Try the [ornament study](examples/libraries/ornament-study.crux) in Golden or run
`node tools/run.js examples/libraries/ornament-study.crux`.
See [User libraries](docs/user-libraries.md) for file paths, saved programs and the host API.

## Directives

A line `// #name value` is a comment to Crux. Directives are a convention of
the hosts, Golden and Wad. They are not part of the language, and they are
still changing. The current forms and examples are in the disrupterbox repo:
`modules/golden/crux_directives.js` and `modules/golden/crux_directives.test.js`.
Ask Andy about anything not covered there.

## Discover representations from MIDI

`npm run represent -- input.mid --pitch-regime auto --top-k 5`

Finds ranked explanations built from a small vocabulary of recurring motifs.
See [REPRESENTATIONS.md](REPRESENTATIONS.md) for the API, scoring, and Bach tests.

## Refactor scores (MusicXML or MIDI, all voices)

`node tools/score-to-crux.js chorale.mxl`

Converts every voice to Crux and searches for a shorter program built from shared,
nested motifs. Results on the 409 Bach chorales, the motif library learned from them,
and notes on searching the space of Crux programs are in [REFACTORING.md](REFACTORING.md).
Worked examples are in [examples/chorales](examples/chorales).

# Install

Inside disrupterbox:

git clone https://github.com/animist-os/crux.git
