# Plan: the reference manual in Markdown

Status: built 2026-12-12. Replaces `tools/manual-pages.py`.

## Why

Up to 14.2 the manual was drawn by hand with ReportLab. Each block placed
itself on the page and had to check for space. A block that forgot ran off
the page, and nothing reported it. The text also lived in Python calls, so
it could not be read or linked on the web, and agents read it only as a PDF.

## End state

- The text is Markdown in `docs/manual/`, one file per chapter, in the order
  of `docs/manual/chapters.txt`. `quick-reference.md` is the last chapter and
  is also printed as a card.
- `node tools/manual/build.mjs` runs every Crux example with `src/` (seed
  `s1`) and writes:
  - `docs/manual/build/crux-manual.html`: one page, no network needed. The
    examples are live: edit, run, and play them in the page.
  - `docs/manual/build/crux-manual.md`: the whole manual with every output
    written in. For agents, and for diffs: a change in what Crux gives shows
    up in this file.
  - `docs/manual/build/crux-quick-reference.html`.
- `--pdf` also prints `docs/Crux Reference Manual.pdf` and
  `docs/Crux Quick Reference.pdf` with Playwright. The browser lays out the
  pages, so page breaks follow CSS rules (`break-inside: avoid` and so on).
- `--check` writes nothing. It fails when an example does not run, a link
  inside the manual has no target, or a built file is out of date.
- `test/manual.test.js` runs every example and checks the links.

## Source conventions

See `docs/manual/README.md`. In short:

- ```` ```crux ```` is a program. A line that ends with `// =>` gets the
  output of the program up to that line. A comment after code is a note.
- ```` ```crux rows ```` is a table: each line is its own program, shown with
  its pips and a piano roll. Lines above a `---` line go before each row.
- ```` ```crux error ```` must fail. The page shows the error.
- ```` ```crux staff ```` shows one mot on a bass staff and as a roll.
- ```` ```text ```` is not run.
- A heading can end with `{#id}` and `{.new-page}`.

## PR sequence

1. [x] Build tool: Markdown renderer (no new dependency), Crux fences, SVG
   piano rolls, HTML and resolved Markdown, `--check`, test.
2. [x] Content: the chapters of `manual-pages.py` moved to Markdown. Page
   references become links.
3. [x] Live examples: a playground drawer in the HTML. It uses
   `dist/crux.cjs` and WebAudio.
4. [x] PDF and quick reference card. Remove `tools/manual-pages.py`.

## Decisions

- No Markdown library. The renderer handles the subset the manual uses, and
  knows that `|` and `*` inside backticks are Crux.
- One HTML file with everything inlined, so it opens from disk and can be
  copied to R2 or served by Golden without other files.
- Playwright is resolved from the disrupterbox checkout (it is a dependency
  of the root package), not added to Crux. Without it, `--pdf` stops with a
  message. If Playwright's Chromium is not installed, it tries Google Chrome.
- The playground plays steps in C major from C4. It does not apply keys or
  host settings. The manual says so.

## Not done

- Publishing. Where the HTML is served (R2, unet.run, Golden's Help) is
  Andy's call.
- Splitting the manual into tutorial, guide and reference.
