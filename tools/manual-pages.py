#!/usr/bin/env python3
"""Update the Crux Reference Manual for a new Crux version.

The script that made the manual (ReportLab, 2026-12-03) was not kept. This
script works on the PDF itself:

  - It puts the version under the header of every page.
  - It replaces old page 7 (Golden directives) with three new pages:
    7 "The voice placeholder and names", 8 "Fill and the frame" (12.0) and
    9 "Golden directives".
  - Page 3: the mot operator examples get a row for .~ (cog rotate).
  - Pages 3, 5, 6 and the quick reference: jam is .j (timeScales only, no fan
    form), @ entries replace, and || gives way to * [| k]
    (Crux 11.1), by text edits in the pages' own streams (TEXT_EDITS).
  - Page 1: the diad example has its duration after the last step, the form
    a diad prints as (11.1).
  - Page 4: A.length becomes A.count (12.0). The precedence table gets the
    fill forms :|T and :%, and ! stands alone on its line (12.0).
  - Page 6: Voices says that ! and !N stand alone on their line (12.0).
  - Pages 3, 4 and the quick reference: steps (s, .s), lens (l, .l) and fold
    (f) were removed in 12.0. Their rows and their mot examples go; Pick (and
    on page 3 everything below the table) moves up to close the gap.
  - Page 10 "Elaboration": postfix steps s (12.1), delay d and anticipation
    a (12.2). The quick reference gets an Elaboration section at its foot.
  - The quick reference moves to page 11 (page 10 before 12.1). It gets rows for _, A : | T and
    A : %, and the @ row moves up to the rows above it.
  - Ranges are a...b and a..b (13.0): the examples on pages 1, 2, 5, 7 and the
    quick reference drop ->, @a..b becomes @a...b, and postfix ... and ..
    take the place of s on page 10. The rows of page 2 are glyph strings,
    edited by GLYPH_EDITS.
  - 14.0. The pages after the six base pages are: 7 the voice placeholder
    and names (without the old "Changed and deprecated" section), 8 fill
    and the frame (% can stand where any operand can), 9 elaboration, 10
    user operators, the appendix of examples (as many pages as it needs),
    Golden directives (next to last) and the quick reference (last).
  - The pin is == (14.0). Page 5 (stochasticism) gets the new table cells
    and two new lines by page_5_overlay, and the quick reference rows read
    {a, b}== and {a, b}==seed.
  - The appendix prints the notes of each example from a run of ../src
    (node, CRUX_SEED 's1'), so the script needs node. An example that does
    not run stops the script.

The version in the header is the Crux version the manual covers, read from
package.json. Bump package.json first, then run this script.

Usage (from crux/):
  uv run --with reportlab --with pikepdf tools/manual-pages.py \
    "docs/backups/Crux Reference Manual.2026-12-09.before-11.0.0.pdf" \
    "docs/Crux Reference Manual.pdf" [--fonts DIR]

BASE.pdf is the 8-page manual before this script ran:
docs/backups/Crux Reference Manual.2026-12-09.before-11.0.0.pdf.
DIR holds Georgia.ttf, Georgia Bold.ttf, Arial Bold.ttf and
Courier New Bold.ttf (default: /System/Library/Fonts/Supplemental).

To change the new pages, edit page_7 to page_user_ops, EXAMPLES and PRELUDE below and run again from the
same BASE.pdf. Needs reportlab, pikepdf and fonttools.
"""
import io
import json
import os
import re
import sys

import pikepdf
from reportlab.lib.pagesizes import letter
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

HERE = os.path.dirname(os.path.abspath(__file__))
VERSION = json.load(open(os.path.join(HERE, '..', 'package.json')))['version']

INK = (.12549, .137255, .141176)
RULE = (.662745, .67451, .662745)
STAMP = (.45, .46, .45)
LEFT, RIGHT = 44, 568
BODY_WIDTH = 450

# Page order after the six base pages: 7 the voice placeholder and names,
# 8 fill and the frame, 9 elaboration, 10 user operators, the appendix of
# examples, then Golden directives (next to last) and the quick reference.
PAGE_ELABORATION = 9
PAGE_USER_OPS = 10
PAGE_APPENDIX = 11


def register_fonts(font_dir):
    for name, file in [('Geo', 'Georgia.ttf'), ('GeoB', 'Georgia Bold.ttf'),
                       ('AriB', 'Arial Bold.ttf'), ('CouB', 'Courier New Bold.ttf')]:
        pdfmetrics.registerFont(TTFont(name, os.path.join(font_dir, file)))


def wrap(text, font, size, width):
    lines, line = [], ''
    for word in text.split(' '):
        trial = word if not line else line + ' ' + word
        if pdfmetrics.stringWidth(trial, font, size) <= width or not line:
            line = trial
        else:
            lines.append(line)
            line = word
    if line:
        lines.append(line)
    return lines


class Page:
    """Draws in the manual's style, top to bottom. y is the next baseline."""

    def __init__(self, c, number):
        self.c = c
        self.y = 701
        c.setFillColorRGB(*INK)
        c.setFont('AriB', 11)
        c.drawString(LEFT, 753, 'CRUX')
        c.setFont('AriB', 9)
        c.drawString(92, 753, 'REFERENCE MANUAL')
        c.setFont('Geo', 10)
        c.drawRightString(RIGHT, 752, str(number))
        c.setStrokeColorRGB(*RULE)
        c.setLineWidth(.5)
        c.line(LEFT, 742, RIGHT, 742)
        stamp(c)

    def title(self, text):
        self.c.setFont('GeoB', 24)
        self.c.drawString(LEFT, self.y, text)
        self.y -= 37

    def heading(self, text, space=0):
        self.y -= space
        self.c.setFont('GeoB', 14)
        self.c.drawString(LEFT, self.y, text)
        self.y -= 24

    def para(self, text, after=10):
        self.c.setFont('Geo', 11)
        for line in wrap(text, 'Geo', 11, BODY_WIDTH):
            self.c.drawString(LEFT, self.y, line)
            self.y -= 16
        self.y -= after

    def code(self, rows, after=12):
        """rows: (code, note). Like the Voices block on page 6."""
        self.y += 2
        for code, note in rows:
            self.c.setFont('CouB', 10.5)
            self.c.drawString(57, self.y, code)
            if note:
                self.c.setFont('Geo', 10.8)
                self.c.drawString(249, self.y, note)
            self.y -= 14
        self.y -= after

    def table(self, rows, x=218, step=19, after=6):
        """rows: (code, description). Like the directive list of old page 7."""
        for code, desc in rows:
            self.c.setFont('CouB', 10.5)
            self.c.drawString(LEFT, self.y, code)
            lines = wrap(desc, 'Geo', 10.8, RIGHT - x)
            self.c.setFont('Geo', 10.8)
            for i, line in enumerate(lines):
                self.c.drawString(x, self.y - 13 * i, line)
            self.y -= step + 13 * (len(lines) - 1)
        self.y -= after


def stamp(c):
    """The version, after REFERENCE MANUAL in the header."""
    c.setFillColorRGB(*STAMP)
    c.setFont('AriB', 7.5)
    c.drawString(92 + pdfmetrics.stringWidth('REFERENCE MANUAL', 'AriB', 9) + 12, 753, 'VERSION ' + VERSION)
    c.setFillColorRGB(*INK)


def page_7(c):
    p = Page(c, 7)
    p.title('The voice placeholder and names')
    p.heading('_ ops')
    p.para('_ is the voice placeholder: it stands for the content of each voice. A statement that '
           'contains _ is a _ op (a global op before 12.0). It adds no pips to its own voice. Crux '
           'applies it to each voice after all voices are evaluated, in the order written.')
    p.code([('[0, 1, 2, 3]', 'Voice 1.'),
            ('!', ''),
            ('[7, 6, 5, 4]', 'Voice 2.'),
            ('_ .j [|, | /2]', 'Each voice takes the rhythm.'),
            ('_ . [10]', 'Then each voice is transposed by 10.')], after=8)
    p.para('Voice 1 plays [10, 11 | /2, 12, 13 | /2]. Voice 2 plays [17, 16 | /2, 15, 14 | /2]. '
           'An !N offset is added after the _ ops, so its leading rest is not changed.')

    p.heading('Per-voice values', space=2)
    p.para('_.count is the number of pips in the voice that the _ op works on, and _.duration is '
           'its time. They can be used wherever a number can, also inside a mot. An assignment '
           'that uses _, or a name defined that way, is deferred: it adds nothing to its voice, '
           'and Crux works it out again for each voice. Since 14.0 such a name is open, and it can '
           'be called as an operator (p. %d).' % PAGE_USER_OPS)
    p.code([('[0...3]', 'Voice 1.'),
            ('!', ''),
            ('[0...5]', 'Voice 2.'),
            ('back = [_.count - 1...0]', 'Deferred.'),
            ('_ p back', 'Each voice in reverse order.')], after=10)

    p.heading('The output of a voice', space=2)
    p.para('A voice plays the value of its last statement that is not a _ op, a frame op, or a '
           'deferred assignment. An ordinary assignment counts.')

    p.heading('Names and operator letters', space=2)
    p.para('r is the rest. a d k p t z are operators; f j l m s were, and each gives an error that names '
           'its new form. An operator letter must not touch a letter, digit, or _ after it: B p 3, not '
           'B p3. After a dot, count, duration, indexes, and length are properties. An assignment to r, '
           'to one of these letters, or to a property name runs, with a warning.', after=0)
    if p.y + 16 < 55:  # the last baseline
        raise SystemExit('page 7 overflows (y=%s)' % p.y)
    c.showPage()


def page_8(c):
    p = Page(c, 8)
    p.title('Fill and the frame')
    p.heading('Fill')
    p.para('A : | T repeats A until the result lasts exactly T. The pip that crosses the end is '
           'shortened. T is a number, a fraction, a name, a property read, a curly, or arithmetic '
           'in parentheses.', after=6)
    p.code([('[0, 2, 4] : | 8', '[0, 2, 4, 0, 2, 4, 0, 2]'),
            ('[0 | 2, 1 | 2] : | 3', '[0 | 2, 1]: fill also cuts.')], after=10)
    p.heading('Count and duration', space=2)
    p.para('A.count is the number of pips in A. A.duration is its time, the sum of the absolute '
           'values of its timescales. With A = [0 | 2, 1 | -3], [A.count, A.duration] is [2, 5].')

    p.heading('The frame', space=2)
    p.para('The frame is one span of time that all voices share. %.duration = N declares its '
           'length, above the first expression. Without it, a host can pass a length (Golden passes a '
           'fixed loop), or else the longest voice sets it. %.duration reads it, and A : % fills A '
           'to it.')
    p.para('When the program declares the frame or has a frame op, Crux places every voice in it. '
           'The offset becomes a leading rest, a short voice gets a rest at its end, and a long '
           'voice is cut, with a warning.')

    p.heading('Frame ops', space=2)
    p.para('A statement with % in it is a frame op. It runs on each placed voice, after the _ ops. '
           'Since 14.0, % can stand where any operand can, also on the right. On the left of an '
           'operator, these work on %: the binary * ^ > k and the comma, and the postfix '
           ': N, : | T, : %, / and t. So all voices keep one length. The rest of the op makes its '
           'random choices once for all voices.', after=6)
    p.code([('[0, 1, 2, 3]', 'Voice 1.'),
            ('!8', ''),
            ('[4, 5]', 'Voice 2, at 8.'),
            ('!', ''),
            ('% * [3, 0]', 'Each voice 3 higher, then as written.')], after=8)
    p.para('The frame is 10, the end of voice 2. Voice 2 enters at 8 and again at 18. The output '
           'lasts 20. With _ * [3, 0] the program runs as before 12.0, and nothing is padded.',
           after=0)
    if p.y + 16 < 55:  # the last baseline
        raise SystemExit('page 8 overflows (y=%s)' % p.y)
    c.showPage()


def page_directives(c, number):
    p = Page(c, number)
    p.title('Golden directives')
    p.para('A directive is a comment line // #name value, on a line of its own. Crux reads it as a '
           'comment. Golden reads it as a setting each time the program runs. When a name appears '
           'twice, the later line wins. The Help page of the Crux panel lists all the directives.',
           after=6)

    p.heading('Time and pitch', space=4)
    p.table([
        ('#bpm 140', 'Tempo in beats per minute.'),
        ('#quanta 8n', 'Duration of one time unit (here, an eighth note).'),
        ('#loop 8m', 'Loop length in measures, or auto. A fixed loop is the frame (p. 8).'),
        ('#meter 3/4', 'Meter for the key lane, the bars and the notation.'),
        ('#metricPattern 4 2 2', 'Metric accents. Use 0 0 0 for none.'),
        ('#swing 0.3', 'Global swing.'),
        ('#pitchRegime Major', 'Named scale, or semitone list such as 0 2 3 7 9.'),
        ('#tonic 2', 'Tonic pitch class, 0–11.'),
        ('#keyLane 1 I, 7:3 V', 'Key areas by bar (bar:beat). See crux-key-lane.md.'),
        ('#tuning Harrison', 'Tuning system.'),
    ])

    p.heading('Voices and sound', space=8)
    p.table([
        ('#voice 2 FM Bell', 'Voice 2 plays an FM synth (a species or a target name) with the '
                             'preset Bell. Settings can follow: volume 0.5, octave -1.'),
        ('#instrument FM Bell', 'Species and preset for the voices with no #voice line, from voice 2 on.'),
        ('#preset Marimba', 'Preset of the voice of the section that holds the line.'),
        ('#octave -1', 'Octave offset of that voice. #transposition is in semitones.'),
        ('#volume 0.7', 'Instrument level of that voice.'),
        ('#reverb / #delay', 'Send levels, 0–1. #delay2 and #filterVerb are the same.'),
        ('#minDur 0.05', 'Minimum note duration in seconds.'),
        ('#minVel 20 / #maxVel 100', 'Lower and upper velocity bounds.'),
        ('#useDefaults', 'Take unset values from crux_defaults.crux.'),
    ])

    p.heading('Other', space=8)
    p.table([
        ('#seed beef', 'Run seed.'),
        ('#core A B / nug', 'Levels and core for the stats, Fold and Mot views.'),
        ('#theme subject', 'Definitions that the Fold view shows whole.'),
        ('#noviz', 'Disable visuals.'),
        ('#eval', 'Evaluate the supplied JavaScript.'),
    ], after=0)
    if p.y + 19 < 55:  # the last baseline
        raise SystemExit('page %d overflows (y=%s)' % (number, p.y))
    c.showPage()


def page_elaboration(c):
    p = Page(c, PAGE_ELABORATION)
    p.title('Elaboration')
    p.para('Four postfix operators elaborate a line the way a Schenkerian reading does: the dots '
           'fill leaps with passing steps, and d and a move the boundary between two notes. With @ '
           'and a range, each acts on one place only.', after=8)

    p.heading('Passing steps', space=2)
    p.para('A ... fills each leap between neighbouring pips with steps of 1 toward the next pip. '
           'A .. gives only those steps, without the pips of A. Time is not divided: each new pip '
           'lasts as long as the pip before it, so the mot gets longer. Rests are not filled across. '
           'These are the range forms a...b and a..b, on a mot that exists.', after=6)
    p.code([('[0, 1, 4, 3] ...', '[0, 1, 2, 3, 4, 3]'),
            ('[0, 4, 1] ..', '[1, 2, 3, 3, 2]'),
            ('[0 | 2, 3] ...', '[0 | 2, 1 | 2, 2 | 2, 3]'),
            ('[0, 1, 4, 3] @ [@1...2 ...]', 'Fill the leap from pip 1 to pip 2 only.')], after=10)

    p.heading('Delay and anticipation', space=2)
    p.para('A d n delays: each boundary between two pips moves later, and the pip after it keeps '
           '1/2^n of its time. A a n anticipates: each boundary moves earlier, and the pip before it '
           'keeps 1/2^n of its time. n is 1 if left off, 0 changes nothing, and the total time stays '
           'the same. n is a number, a fraction, a name, a curly, or arithmetic in parentheses. Every '
           'boundary is worked out from the durations before the operator.', after=6)
    p.code([('[0, 1, 2, 3] @ [@0...1 d]', '[0 | 3/2, 1 | /2, 2, 3]'),
            ('[0, 1, 2, 3] @ [@0...1 d 2]', '[0 | 7/4, 1 | /4, 2, 3]'),
            ('[0, 1, 2, 3] @ [@0...1 a]', '[0 | /2, 1 | 3/2, 2, 3]'),
            ('[0, 1, 2, 3] @ [@0...1 a 2]', '[0 | /4, 1 | 7/4, 2, 3]'),
            ('[0, 1, 2, 3] d', '[0 | 3/2, 1, 2, 3 | /2]: every boundary.')], after=8)
    p.para('An @ entry hands its operators only the target, so the target of d or a is a range of '
           'two pips: @0...1 d delays pip 1. @1 d is an error that names the range to write. A rest '
           'is a pip like any other: [r, 0] d is [r | 3/2, 0 | /2]. % ..., % d and % a are errors.',
           after=0)
    if p.y + 16 < 55:  # the last baseline
        raise SystemExit('page %d overflows (y=%s)' % (PAGE_ELABORATION, p.y))
    c.showPage()


def page_user_ops(c):
    p = Page(c, PAGE_USER_OPS)
    p.title('User operators')
    p.para('A definition can leave holes (14.0). _ is the left hole and $ the right hole. A name '
           'whose definition has a hole is open. An open name of two or more characters can stand '
           'where an operator goes: X name Y puts X in _ and Y in $. This is a call.', after=6)
    p.code([('win = _ p ([0...$ - 1] * [0..._.count - $])', ''),
            ('run = [0...5]', ''),
            ('run win 3', '[0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5]'),
            ('(B * A) win 2', 'The left side is any expression.')], after=8)

    p.heading('Binary and postfix', space=2)
    p.para('A name with _ and $ takes a right operand. A name with _ and no $ takes none. A call '
           'binds as the binary operators do, left to right: A nb win 3 is (A nb) win 3. Write a '
           'space before the name. Inside a mot a call stands in parentheses: [(A win 2), 9].',
           after=6)
    p.code([('nb = _ * [0, 1, 0]', ''),
            ('[0, 2] nb', '[0, 2, 1, 3, 0, 2]'),
            ('[0, 1, 4, 3] @ [@1 nb]', '[0, 1, 2, 1, 4, 3]: the target is _.')], after=8)

    p.heading('Helper names', space=2)
    p.para('A name with $ and no _ is a helper. It cannot be called, but a definition can use it, '
           'and it reads the holes of the call. So one right operand can carry two values.', after=6)
    p.code([('size = $ p [0]', ''),
            ('reps = $ p [1]', ''),
            ('winr = _ p (([0...size - 1] : reps) * [0..._.count - size])', ''),
            ('run winr [3, 2]', 'Each window of 3, twice.')], after=8)

    p.heading('Statements, choices and the frame', space=2)
    p.para('A statement with a free _ is a _ op: _ win 3 works on every voice. With = every call '
           'replays the same choices. With ?= every call chooses again. % works as an operand too: '
           'with echo2 = _, _ the frame op % echo2 plays every voice twice. % win 2 is an error at '
           'the p in the body of win.')
    p.para('An open name in an @ entry is a call. With keep = _, write @1 [keep] for the voice in '
           'the place of the pip. More operators and examples are in the appendix (p. %d).'
           % PAGE_APPENDIX, after=0)
    if p.y + 16 < 55:  # the last baseline
        raise SystemExit('page %d overflows (y=%s)' % (PAGE_USER_OPS, p.y))
    c.showPage()


# The appendix. Each example mixes two or three ideas. The notes printed under
# each one are not written here: run_crux runs every program with the Crux in
# ../src (CRUX_SEED 's1') and the page prints its output.
EXAMPLES = [
    ('A range whose end is a choice: 2 or 4.', '[0...{2, 4}]'),
    ('A range, played twice.', '[0...3] : 2'),
    ('A two-note figure moved up by 0, 1 and 2: a sequence.', '[0, 2] * [0...2]'),
    ('One pip on the right reverses the range and halves each note.', '[0...3] * [0 | -1/2]'),
    ('A diad, then a range.', '[0 & 4, 1...3]'),
    ('Pick with negative indices reads a mot backward.', 'A = [5, 7, 9]\nA p [-1...-3]'),
    ('Jam gives a range a long-short rhythm.', '[0...3] .j [| 2, | /2]'),
    ('Fill only the first leap with passing steps.', '[0, 4, 2] @ [@0...1 ...]'),
    ('Delay the last boundary: a suspension.', '[0, 1, 2, 3] @ [@2...3 d]'),
    ('Fill a time of 5. Each pass chooses again.', '[0, {2, 4}] : | 5'),
    ('A seeded choice: the same four notes in every run.', '[{0...7}?beef] : 4'),
    ('A pinned choice: one note for the run, four times.', '[{0...7}==] : 4'),
    ('A = replays its choice. B ?= chooses again.', 'A = [{0...99}]\nB ?= [{0...99}]\nA, A, B, B'),
    ('A line zipped with its inversion.', 'A = [0, 2, 4]\nA z (A ^ [-1])'),
    ('Every rotation of a three-note cell.', '[0, 1, 2] ~ [0, 1, 2]'),
    ('Two voices, the second one unit behind.', '[0, 1, 2]\n!\n[0, 1, 2] > [1]'),
    ('A _ op adds a copy one step up to every voice.', '[0, 2, 4]\n!2\n[7, 5]\n_ * [0, 1]'),
    ('A frame op with a pinned step, on two voices.', '%.duration = 4\n[0, 1]\n!\n[4]\n% * [0, {1...3}==]'),
    ('Fill to the frame, with a voice that enters late.', '%.duration = 6\n[0, 1, 2] : %\n!3\n[7]'),
    ('A neighbour figure on one pip, by a call in @.', 'nb = _ * [0, 1, 0]\n[0, 2, 4] @ [@1 nb]'),
    ('A binary operator: $ is the top of a range.', 'up = _, [0...$]\n[7] up 3'),
    ('With ?= each call chooses its own step.', 'shake ?= _ * [{0...9}]\n[0, 2] shake, [0, 2] shake'),
    ('A call as a _ op: every voice gets the neighbour figure.', 'nb = _ * [0, 1, 0]\n[0, 2]\n!\n[4]\n_ nb'),
    ('A frame op through a call, with a voice that enters late.',
     'echo2 = _, _ * 2\n%.duration = 3\n[0, 1, 2]\n!1\n[5]\n% echo2'),
    ('Repeat, then tie the equal neighbours.', '([0, 0, 1] : 2) t'),
    ('Three notes in one unit, twice.', '[[0, 1, 2]]/ : 2'),
    ('Fill to twice the duration of A.', 'A = [0, 2 | 2]\nA : | (A.duration * 2)'),
]

# User operators a composer can keep in a prelude (a host passes it as
# seedEnv). The first line of each program is the definition.
PRELUDE = [
    ('Windows of $ pips. run win 3 is the old lens, run l [3].',
     'win = _ p ([0...$ - 1] * [0..._.count - $])\n[0...4] win 3'),
    ('Windows of size, each played reps times. size and reps are helpers.',
     'size = $ p [0]\nreps = $ p [1]\nwinr = _ p (([0...size - 1] : reps) * [0..._.count - size])\n'
     '[0...3] winr [2, 2]'),
    ('Reverse, with the durations.', 'rev = _ * [0 | -1]\n[0, 2, 4 | 2] rev'),
    ('A neighbour figure: up a step and back.', 'nb = _ * [0, 1, 0]\n[0, 4] nb'),
    ('Play it twice.', 'echo = _, _\n[0, 2] echo'),
    ('Play it, then again $ steps higher.', 'tr = _, _ * $\n[0, 1, 2] tr 4'),
    ('A sequence on $ steps, each one step higher.', 'seq = _ * [0...$ - 1]\n[0, 2] seq 3'),
    ('A palindrome: the mot, then the mot backward.', 'pal = _, _ * [0 | -1]\n[0, 1, 2] pal'),
    ('Upside down about step $.', 'inv = _ ^ [-1] * [$ * 2]\n[0, 2, 4] inv 2'),
    ('Twice as fast.', 'fast = _ * [| 1/2]\n[0, 1 | 2] fast'),
    ('A frame op: the frame, then the frame two steps higher.',
     'echo2 = _, _ * 2\n%.duration = 2\n[0]\n!\n[4, 5]\n% echo2'),
]

RUNNER = r"""
import { pathToFileURL } from 'node:url';
await import(pathToFileURL(process.argv[1]).href);
const g = globalThis.golden;
let input = '';
for await (const chunk of process.stdin) input += chunk;
console.log(JSON.stringify(JSON.parse(input).map(src => {
  g.CRUX_SEED = 's1';
  try { return { voices: g.crux_interp(src).sections.map(String) }; }
  catch (e) { return { error: e.message }; }
})));
"""


def run_crux(programs):
    """The voices of each program, as Crux prints them, from ../src."""
    import subprocess
    src = os.path.join(HERE, '..', 'src', 'index.js')
    out = subprocess.run(['node', '--input-type=module', '-e', RUNNER, src],
                         input=json.dumps(programs), capture_output=True, text=True, check=True)
    results = json.loads(out.stdout)
    for program, r in zip(programs, results):
        if 'error' in r:
            raise SystemExit('appendix example does not run: %r\n%s' % (program, r['error']))
    return [r['voices'] for r in results]


def appendix(c, first):
    """The appendix pages from page `first`. Returns the next page number."""
    entries = EXAMPLES + PRELUDE
    notes = run_crux([program for _, program in entries])
    number = first
    p = Page(c, number)
    p.title('Appendix: examples')
    p.para('Each example mixes two or three ideas. The notes under it are what Crux gives, with '
           'the run seed s1. A program with random choices gives other notes with another seed.',
           after=4)
    p.heading('Examples', space=2)
    sections = [(None, EXAMPLES)]
    sections.append(('Operators for a prelude', PRELUDE))
    i = 0
    width = RIGHT - 57
    for head, items in sections:
        if head:
            if p.y - 24 - 60 < 55:
                c.showPage()
                number += 1
                p = Page(c, number)
            p.heading(head, space=6)
            p.para('A host passes a prelude to Crux as seedEnv. Then every program can call its '
                   'operators. Each name has two or more characters.', after=4)
        for caption, program in items:
            voices = notes[i]
            i += 1
            label = (lambda k, v: 'voice %d: %s' % (k + 1, v)) if len(voices) > 1 else (lambda k, v: v)
            result = []
            for k, v in enumerate(voices):
                result += wrap('-> ' + label(k, v), 'CouB', 9.5, width)
            caps = wrap(caption, 'Geo', 10.8, BODY_WIDTH)
            code = program.split('\n')
            need = 14 * len(caps) + 12.5 * (len(code) + len(result)) + 8
            if p.y - need + 12 < 55:
                c.showPage()
                number += 1
                p = Page(c, number)
            c.setFillColorRGB(*INK)
            c.setFont('Geo', 10.8)
            for line in caps:
                c.drawString(LEFT, p.y, line)
                p.y -= 14
            c.setFont('CouB', 10)
            for line in code:
                c.drawString(57, p.y, line)
                p.y -= 12.5
            c.setFillColorRGB(*STAMP)
            c.setFont('CouB', 9.5)
            for line in result:
                c.drawString(57, p.y, line)
                p.y -= 12.5
            c.setFillColorRGB(*INK)
            p.y -= 8
    c.showPage()
    return number + 1


def page_5_overlay(c):
    """The version stamp, and the pin == (14.0) in the stochasticism table and
    the text under it. The old text is taken out by TEXT_EDITS. The page draws
    this block under "1 0 0 1 0 48 cm"."""
    stamp(c)
    c.setFillColorRGB(*INK)
    c.setFont('CouB', 11)
    c.drawString(375, 511 + 48, '{0, 2, 5}==')
    c.drawString(375, 446 + 48, '{0, 2, 5}==beef')
    c.setFont('Geo', 11)
    c.drawString(44, 398 + 48, 'The pin == keeps the first choice for the run. Before Crux 14.0 the pin was $.')
    c.drawString(44, 382 + 48, 'With a named seed, the seeded form reproduces a sequence, and the frozen-seeded form one value.')
    c.showPage()


def make_pdf(draw):
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    draw(c)
    c.save()
    return pikepdf.open(io.BytesIO(buf.getvalue()))


# How far Arrangers and Stochasticism move up on the quick reference, after
# steps, lens and fold left the operator table (12.0).
QR_SHIFT = 70


def quick_ref_overlay(c, number):
    """The page number, the rows for _, A : | T and A : % in the quick
    reference, and its Elaboration rows (12.1, 12.2) at the foot."""
    stamp(c)
    c.setFillColorRGB(*INK)
    c.setFont('Geo', 10)
    c.drawRightString(RIGHT, 752, str(number))
    c.setFont('GeoB', 14)
    c.drawString(44, 120, 'Elaboration')
    c.setStrokeColorRGB(*RULE)
    c.setLineWidth(.5)
    c.line(LEFT, 111, RIGHT, 111)
    for y, code, desc in [(92, 'A ...   A ..', 'Fill each leap with steps of 1; .. drops the pips of A.'),
                          (74, 'A d n', 'Delay: each boundary later; the pip after keeps 1/2^n of its time.'),
                          (56, 'A a n', 'Anticipate: each boundary earlier; the pip before keeps 1/2^n.')]:
        c.setFont('CouB', 10)
        c.drawString(44, y, code)
        c.setFont('Geo', 10)
        c.drawString(223, y, desc)
    c.setFont('CouB', 10)
    c.drawString(323, 232 + QR_SHIFT, '_')
    c.drawString(44, 254 + QR_SHIFT, 'A : | T')
    c.drawString(44, 232 + QR_SHIFT, 'A : %')
    c.setFont('Geo', 10)
    c.drawString(399, 232 + QR_SHIFT, "Each voice's content. See p. 7.")
    c.drawString(120, 254 + QR_SHIFT, 'Repeat to fill the time T.')
    c.drawString(120, 232 + QR_SHIFT, 'Fill to %.duration. See p. 8.')
    c.showPage()


# Page 3, mot operator examples: (expression, pips as text, [(step, duration)]).
# A = [0, 2, 3]. The results were checked with dist/crux.cjs.
MOT_EXAMPLES = [
    ('A * [2]', '[2, 4, 5]', [(2, 1), (4, 1), (5, 1)]),
    ('A ^ [2]', '[0, 4, 6]', [(0, 1), (4, 1), (6, 1)]),
    ('A ~ [1]', '[2, 3, 0]', [(2, 1), (3, 1), (0, 1)]),
    ('A .~ [0, 1]', '[0, 3, 3]', [(0, 1), (3, 1), (3, 1)]),
    ('A .j [| 2, |]', '[0 | 2, 2, 3 | 2]', [(0, 2), (2, 1), (3, 2)]),
    ('A p [-1, 0]', '[3, 0]', [(3, 1), (0, 1)]),
]


# Text edits in the content streams of the base pages (0-based page index):
# (old, new). Each must match once. The text is drawn with the fonts the page
# already embeds (subsets), so every character of the new text must be in the
# subset: check_glyphs makes sure.
TEXT_EDITS = {
    0: [  # The pip: a diad's duration is written after its last step (11.1)
        (b'(0 | /2 & 2 & 4)', b'(0 & 2 & 4 | /2)'),
        # Steps was removed (12.0): the pointer to it goes. A range takes no | (13.0).
        (b'TD (A timescale applies to every pip in the range. For successive transpositions, see Steps \\(p. 3\\).)Tj',
         b'TD (Every pip of a range has timescale 1.)Tj'),
        # Ranges are a...b and a..b (13.0). [0...3 | /2] is an error: the third
        # row gets the form that gives the same pips.
        (b'TD (Within a mot, -> counts by ones, including both endpoints. A shared endpoint occurs once.)Tj',
         b'TD (Within a mot, a...b counts by ones, both ends included. a..b leaves the ends out.)Tj'),
        (b'TD ([0 -> 3])Tj', b'TD ([0...3])Tj'),
        (b'TD ([0 -> 3 -> -2])Tj', b'TD ([0...3...-2])Tj'),
        (b'TD ([0 -> 3 | /2])Tj', b'TD ([0...3] * [0 | /2])Tj'),
    ],
    3: [  # Operators for pips: .length is .count (12.0)
        (b'A.length counts', b'A.count counts'),
        (b'([A.length]) Tj', b'([A.count]) Tj'),
        (b'(*   .   ^   s   @) Tj', b'(*   .   ^   p   @) Tj'),  # s was removed (12.0)
        # Precedence: fill is a postfix (12.0); ! stands alone on its line (12.0)
        # The subset has no % or T: the new forms are drawn by page_4_overlay.
        (b'(/   :N   \\\\N   t) Tj', b'() Tj'),
        (b'(Between voices) Tj', b'(Alone on its line) Tj'),
    ],
    2: [  # Operators for mots
        # An operator with no fan or no cog form has a blank cell, not a dash.
        # Jam has no fan form (12.0).
        (b'BT/F5+0 11 Tf 44 315 TD (j)Tj ET', b''),
        # Pick moves up to the row of Steps (12.0: steps, lens and fold go),
        # and what follows the table moves up by the same 76 pt.
        (b'TD (p)Tj ET BT/F4+0 11 Tf 163 419 TD (Pick)Tj ET BT/F4+0 10.5 Tf 268 419 TD',
         b'TD (p)Tj ET BT/F4+0 11 Tf 163 495 TD (Pick)Tj ET BT/F4+0 10.5 Tf 268 495 TD'),
        (b'BT/F5+0 10.5 Tf 44 419 TD (p)', b'BT/F5+0 10.5 Tf 44 495 TD (p)'),
        (b'BT/F3+0 14 Tf 44 364 TD (Mot operator examples)', b'q 1 0 0 1 0 76 cm BT/F3+0 14 Tf 44 364 TD (Mot operator examples)'),
        (b'TD (Replace the step, duration, or both.)Tj', b'TD (Set each timescale to the timescale of k. No fan form.)Tj'),
    ],
    4: [  # Indexed application
        (b'TD (@ applies an operator to a pip or an inclusive span. Indices are zero-based and)Tj ET',
         b'TD (@ applies an operator to a pip or a span. With no operator, a value replaces it.)Tj ET'),
        (b'TD (refer to the original mot. Negative indices count from the end. Selections must be disjoint.)Tj ET',
         b'TD (Indices count from 0, from the end if negative, in the original mot. @i..j omits i and j.)Tj ET'),
        (b'TD ([0, 2 | 2, 4] @ [@1 j 7])Tj', b'TD ([0, 2 | 2, 4] @ [@1 7 | 2])Tj'),
        # Stochasticism and @ (13.0): {a...b}, and @a...b is the inclusive span.
        (b'({a, b, c} chooses a list element. {a -> b} chooses an integer in the inclusive range.)Tj',
         b'({a, b, c} chooses a list element. {a...b} chooses an integer from a through b.)Tj'),
        (b'TD (A = [{0 -> 4}] : 3)Tj', b'TD (A = [{0...4}] : 3)Tj'),
        (b'TD (A ?= [{0 -> 4}] : 3)Tj', b'TD (A ?= [{0...4}] : 3)Tj'),
        (b'TD ([0, 1, 2, 3] @ [@1..2 * 2])Tj', b'TD ([0, 1, 2, 3] @ [@1...2 * 2])Tj'),
        # The pin is == (14.0): page_5_overlay draws the new cells and lines.
        (b'TD ({0, 2, 5}$)Tj', b'TD ()Tj'),
        (b'TD ({0, 2, 5}$beef)Tj', b'TD ()Tj'),
        (b'TD (With a named seed, the seeded form reproduces a sequence across runs. The frozen-seeded)Tj',
         b'TD ()Tj'),
        (b'TD (form reproduces one value. A host can also set a run seed to reproduce run-generator choices.)Tj',
         b'TD ()Tj'),
    ],
    5: [  # Repetition, shift, and truncation
        (b'TD (A || [2])Tj', b'TD (A * [| 2])Tj'),
        # Voices: ! and !N stand alone on their line (12.0)
        (b'TD (A line containing ! begins a simultaneous voice. !N specifies its onset in host units)Tj',
         b'TD (! or !N begins a simultaneous voice. !N gives its onset in host units from the start.)Tj'),
        (b'TD (from the start of the piece. Definitions are shared across voices.)Tj',
         b'TD (Each stands alone on its line. Definitions are shared across voices.)Tj'),
    ],
    7: [  # Quick reference
        (b'(j) Tj', b'() Tj'),  # jam has no fan form
        (b'(Replace displacement, timescale, or both.) Tj', b'(Set timescales from the timescales of k. Steps stay.) Tj'),
        (b'(Apply [@i op k] at index i. @i..j selects a span.) Tj', b'(Apply [@i op k], or replace with [@i v]. @i...j is a span.) Tj'),
        (b'(A || [k]) Tj', b'(A * [| k]) Tj'),
        # Curlies (13.0): {a...b}, and no "..." for a curly's contents.
        (b'({a -> b}) Tj', b'({a...b}) Tj'),
        (b'({...}?seed) Tj', b'({a, b}?seed) Tj'),
        # The pin is == (14.0).
        (b'({...}$) Tj', b'({a, b}==) Tj'),
        (b'({...}$seed) Tj', b'({a, b}==seed) Tj'),
    ],
}

# Edits in the glyph strings (hex, Identity-H) of the base pages: (font, old,
# new, count), in characters. The code rows of page 2 were drawn with the
# glyph ids of Courier New: space 3, - 16, . 17, > 33.
GLYPH_IDS = {' ': '0003', '-': '0010', '.': '0011', '>': '0021'}
GLYPH_EDITS = {
    1: [('xCouB', ' -> ', '...', 5)],  # Fan and cog rows: [0 -> 2] is [0...2] (13.0)
}


def page_data(page):
    c = page.Contents
    return b''.join(s.read_bytes() for s in c) if isinstance(c, pikepdf.Array) else c.read_bytes()


_cmaps = {}


def font_chars(page, name):
    """The character codes the embedded font `name` (a subset) can draw."""
    from fontTools.ttLib import TTFont as FTFont
    f = page.Resources.Font[name]
    key = f.objgen
    if key not in _cmaps:
        tt = FTFont(io.BytesIO(f.FontDescriptor.FontFile2.read_bytes()))
        _cmaps[key] = set(tt['cmap'].getcmap(1, 0).cmap.keys())
    return _cmaps[key]


def check_glyphs(page, data, pos, new):
    """Each literal string in `new` must use only characters that its font,
    the last one set before it, can draw: the fonts are subsets."""
    before = re.findall(rb'/(F\d\+0) [\d.]+ Tf', data[:pos])
    font = before[-1] if before else None
    for m in re.finditer(rb'/(F\d\+0) [\d.]+ Tf|\(((?:[^()\\]|\\.)*)\)', new):
        if m.group(1):
            font = m.group(1)
            continue
        text = m.group(2).replace(b'\\(', b'(').replace(b'\\)', b')').replace(b'\\\\', b'\\')
        have = font_chars(page, '/' + font.decode())
        missing = sorted({chr(c) for c in text if c not in have})
        if missing:
            raise SystemExit('font %s has no glyph for %r in %r' % (font.decode(), ''.join(missing), text))


def apply_text_edits(pdf):
    for index, edits in TEXT_EDITS.items():
        page = pdf.pages[index]
        data = page_data(page)
        for old, new in edits:
            if data.count(old) != 1:
                raise SystemExit('page %d: %r found %d times' % (index + 1, old, data.count(old)))
            check_glyphs(page, data, data.find(old), new)
            data = data.replace(old, new)
        page.Contents = pdf.make_stream(data)
    for index, edits in GLYPH_EDITS.items():
        page = pdf.pages[index]
        data = page_data(page)
        for font, old, new, count in edits:
            ids = lambda t: ''.join(GLYPH_IDS[ch] for ch in t).encode()
            found = 0

            def edit(m):
                nonlocal found
                groups = [m.group(2)[i:i + 4] for i in range(0, len(m.group(2)), 4)]
                text = b' '.join(groups)
                o = b' '.join(ids(old)[i:i + 4] for i in range(0, len(ids(old)), 4))
                n = b' '.join(ids(new)[i:i + 4] for i in range(0, len(ids(new)), 4))
                found += text.count(o)
                return m.group(1) + text.replace(o, n).replace(b' ', b'') + b'>'
            data = re.sub(rb'(/%s [\d.]+ Tf[^\[]*\[<)([0-9a-f]+)>' % font.encode(), edit, data)
            if found != count:
                raise SystemExit('page %d: %r in %s found %d times, not %d' % (index + 1, old, font, found, count))
        page.Contents = pdf.make_stream(data)


def mot_examples_stream():
    """The rows of the page 3 example table, 28 pt apart instead of 32.

    Written into the page's own content stream, in its coordinates and with
    its embedded fonts (F5 Courier New Bold, F4 Georgia), as the old rows were.
    """
    out, y = [], 267
    for expr, text, pips in MOT_EXAMPLES:
        out.append('BT/F5+0 10.5 Tf 44 %d TD (%s)Tj ET BT/F4+0 11 Tf 246 %d TD (%s)Tj ET' % (y, expr, y, text))
        x = 448
        for step, dur in pips:   # 11 pt per unit, 2 pt per step, as on the page
            out.append('%g %g %g 2.6 re f*' % (x, y + .7 + 2 * step, round(11 * dur - .88, 2)))
            x += 11 * dur
        y -= 28
    return ' '.join(out).encode('latin1')


def page_4_overlay(c):
    """The version stamp, and the postfix forms of the precedence table with
    the fill forms : | T and : % (12.0), where the old forms were."""
    stamp(c)
    c.setFillColorRGB(*INK)
    c.setFont('CouB', 10.5)
    # The table is drawn under "1 0 0 1 0 173 cm": its row at 220 is at 393.
    c.drawString(272, 220 + 173, '/   :N   :|T   :%   \\N   t')
    c.showPage()


def stamp_overlay(c):
    stamp(c)
    c.showPage()


def overlay(pdf, page, src):
    page.add_overlay(pdf.copy_foreign(src.pages[0].as_form_xobject()))


def main():
    args = sys.argv[1:]
    font_dir = '/System/Library/Fonts/Supplemental'
    if '--fonts' in args:
        i = args.index('--fonts')
        font_dir = args[i + 1]
        del args[i:i + 2]
    base, out = args
    register_fonts(font_dir)

    # The new pages first: the appendix decides how many pages there are, so
    # the page numbers of the directives and the quick reference follow it.
    last = {}

    def new_pages(c):
        page_7(c)
        page_8(c)
        page_elaboration(c)
        page_user_ops(c)
        directives = appendix(c, PAGE_APPENDIX)
        page_directives(c, directives)
        last['page'] = directives + 1
    new = make_pdf(new_pages)
    last_page = last['page']

    pdf = pikepdf.open(base)
    if len(pdf.pages) != 8:
        raise SystemExit('expected the 8-page manual as the base')
    apply_text_edits(pdf)

    # Quick reference (page 8 of the base): drop its page number, the "8".
    qr = pdf.pages[7]
    data = b''.join(s.read_bytes() for s in qr.Contents) if isinstance(qr.Contents, pikepdf.Array) else qr.Contents.read_bytes()
    data, n = re.subn(rb'q\s*BT\s*1 0 0 1 [\d.]+ 752 Tm\s*/GeorgiaPN.*?ET\s*Q', b'', data, flags=re.S)
    if n != 1:
        raise SystemExit('page number of the quick reference not found')
    qr.Contents = pdf.make_stream(data)
    overlay(pdf, qr, make_pdf(lambda c: quick_ref_overlay(c, last_page)))

    # Quick reference: steps, lens and fold go (12.0), and Pick and @ move up
    # to their rows.
    data = qr.Contents.read_bytes()
    data, n = re.subn(rb'BT\n/F\d\+0 [\d.]+ Tf\n\d+ (521|502|483) TD\n\(.*?\) Tj\nET\n', b'', data)
    if n != 11:
        raise SystemExit('steps, lens and fold rows of the quick reference: %d found' % n)
    data, n = re.subn(rb'\n(44|178|264) 464 TD', rb'\n\1 521 TD', data)
    if n != 3:
        raise SystemExit('pick row of the quick reference not found')
    data, n = re.subn(rb'\n(44|178|264) 432 TD', rb'\n\1 502 TD', data)
    if n != 3:
        raise SystemExit('@ row of the quick reference not found')
    # Arrangers and Stochasticism move up by the same 70 pt (QR_SHIFT); the
    # rows that quick_ref_overlay draws there move with them.
    head = b'BT\n/F3+0 14 Tf\n44 387 TD\n(Arrangers) Tj'
    last = data.rfind(b'\nQ')
    if data.count(head) != 1 or last < data.find(head):
        raise SystemExit('Arrangers of the quick reference not found')
    data = data[:last] + b'\nQ' + data[last:]
    data = data.replace(head, b'q 1 0 0 1 0 %d cm\n' % QR_SHIFT + head)
    qr.Contents = pdf.make_stream(data)

    # Page 3: drop the old example rows (they run to the end of the page's
    # drawing), then draw them again with the .~ row.
    p3 = pdf.pages[2]
    data = b''.join(s.read_bytes() for s in p3.Contents) if isinstance(p3.Contents, pikepdf.Array) else p3.Contents.read_bytes()
    start = data.find(b'BT/F5+0 10.5 Tf 44 267 TD (A * [2])')
    end = data.find(b' Q Q', start)
    if start < 0 or end < 0:
        raise SystemExit('example rows of page 3 not found')
    # Steps, lens and fold go from the operator table (12.0): their three rows
    # run to the end of the table's block.
    rows = data.find(b'BT/F5+0 11 Tf 44 290 TD (s)Tj ET')
    rows_end = data.find(b' Q', rows)
    if rows < 0 or rows_end < 0 or rows_end > start:
        raise SystemExit('steps, lens and fold rows of page 3 not found')
    # The q of the 76 pt shift (TEXT_EDITS) closes after the examples.
    p3.Contents = pdf.make_stream(data[:rows] + data[rows_end:start] + mot_examples_stream() + b' Q' + data[end:])

    stamp_pdf = make_pdf(stamp_overlay)
    for i, page in enumerate(list(pdf.pages)[:6]):
        overlay(pdf, page, make_pdf(page_4_overlay) if i == 3 else make_pdf(page_5_overlay) if i == 4 else stamp_pdf)

    del pdf.pages[6]
    for i in range(len(new.pages)):
        pdf.pages.insert(6 + i, new.pages[i])

    with pdf.open_metadata(set_pikepdf_as_editor=False) as meta:
        meta['dc:title'] = 'Crux Reference Manual'
    pdf.docinfo['/Title'] = 'Crux Reference Manual'
    pdf.docinfo['/Subject'] = 'Crux ' + VERSION
    pdf.docinfo['/Keywords'] = 'version ' + VERSION
    pdf.save(out)
    print('wrote', out, 'version', VERSION, 'pages', len(pdf.pages))


if __name__ == '__main__':
    main()
