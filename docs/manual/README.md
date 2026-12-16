# The Crux Reference Manual: source

The manual is written here, one Markdown file per chapter. `chapters.txt`
gives the order. Do not edit `build/`: the build writes it.

```sh
node tools/manual/build.mjs          # write build/ (HTML and resolved Markdown)
node tools/manual/build.mjs --pdf    # also write the PDFs in docs/
node tools/manual/build.mjs --check  # write nothing; fail if an example breaks or build/ is stale
npm test                             # includes test/manual.test.js
```

`--pdf` uses Playwright from the disrupterbox checkout (`npm install` in the
repo root). If Playwright's Chromium is not installed, it uses Google Chrome.

What the build writes:

| File | What it is |
|---|---|
| `build/crux-manual.html` | The manual as one page, with everything inlined. Click an example to edit, run and play it. |
| `build/crux-manual.md` | The whole manual with every output written in. For agents, and for diffs. |
| `build/crux-quick-reference.html` | The quick reference alone. |
| `../Crux Reference Manual.pdf` | The manual, printed from the HTML (`--pdf`). |
| `../Crux Quick Reference.pdf` | The quick reference card, one page (`--pdf`). |

After a change to the language, run the build and look at the diff of
`build/crux-manual.md`: it shows every example whose output changed.

## Writing

The renderer reads a subset of Markdown: headings (`#`, `##`, `###`),
paragraphs, lists, tables, fenced code, and inline `` `code` ``, `**bold**`
and `[links](#id)`. There is no italic, because `*` is a Crux operator. Put
Crux in prose in backticks. In a table, write `|` as `\|`.

A heading can end with `{#id}` to set its link target, and with `{.new-page}`
to start a new page in print. A paragraph can end with `{.new-page}` too. Other headings get an id from their text:
`## Named elision` is `#named-elision`. Link only inside the manual (`#id`)
or to a web address. The build fails on a link with no target.

The quick reference is also printed alone, so it has no links. Name the
chapter in words instead.

## Crux blocks

Every block that starts with ```` ```crux ```` runs with the Crux in `src/`,
with the run seed `s1` and the libraries in `examples/libraries/`. An example
that does not run stops the build.

**A program.** A comment after code is a note in the right column. A line
that ends with `// =>` shows what the program gives up to that line. With no
`// =>` line, the block shows the output of the whole program, with a roll.
Add `quiet` to show no output.

````text
```crux
A = [0, 2, 4]
A * [0, 1]       // A copy, one step up. // =>
```
````

**A table of examples.** Each line is its own program, shown with its pips
and a piano roll. Lines above a `---` line go before each row and are shown
above the table. Add `durations` to show the pip durations instead of the
pips.

````text
```crux rows
A = [0, 1, 2]
---
A : 2
A > [2]
```
````

**An error.** The block must fail. The page shows the error message.

````text
```crux error
[0, 1] <> [2]
```
````

**A staff.** One mot on a bass staff, with step 0 on C3, and as a roll.

````text
```crux staff
[0, 1, 2, 3, 2]
```
````

Any other fence (```` ```text ````, ```` ```js ````) is shown and not run.
