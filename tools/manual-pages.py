#!/usr/bin/env python3
"""Update the Crux Reference Manual for a new Crux version.

The script that made the manual (ReportLab, 2026-12-03) was not kept. This
script works on the PDF itself:

  - It puts the version under the header of every page.
  - It replaces old page 7 (Golden directives) with two new pages:
    7 "Global ops and names" and 8 "Golden directives".
  - The quick reference moves to page 9. It gets a row for _.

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

To change the new pages, edit PAGE_7 and PAGE_8 below and run again from the
same BASE.pdf. Needs reportlab and pikepdf.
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
    p.title('Global ops and names')
    p.heading('Global ops')
    p.para('A statement that contains _ is a global op, and _ stands for the output of each '
           'voice. The statement adds no pips to its own voice. After all voices are evaluated, Crux applies it to '
           'each voice. Global ops apply in the order they are written.')
    p.code([('[0, 1, 2, 3]', 'Voice 1.'),
            ('!', ''),
            ('[7, 6, 5, 4]', 'Voice 2.'),
            ('_ .j [|, | /2]', 'Each voice takes the rhythm.'),
            ('_ . [10]', 'Then each voice is transposed by 10.')], after=8)
    p.para('Voice 1 plays [10, 11 | /2, 12, 13 | /2]. Voice 2 plays [17, 16 | /2, 15, 14 | /2]. '
           'An !N offset is added after the global ops, so its leading rest is not changed.')

    p.heading('Per-voice values', space=8)
    p.para('_.length is the number of pips in the voice that the global op works on. It can be '
           'used wherever a number can, also inside a mot. An assignment that uses _, or a name '
           'defined that way, is deferred: it adds nothing to its voice, and Crux works it out '
           'again for each voice. A deferred name can be used only in a global op.')
    p.code([('[0 -> 3]', 'Voice 1.'),
            ('!', ''),
            ('[0 -> 5]', 'Voice 2.'),
            ('back = [_.length - 1 -> 0]', 'Deferred.'),
            ('_ p back', 'Each voice in reverse order.')], after=8)
    p.para('Voice 1 plays [3, 2, 1, 0]. Voice 2 plays [5, 4, 3, 2, 1, 0].')

    p.heading('The output of a voice', space=8)
    p.para('A voice plays the value of its last statement that is not a global op or a deferred '
           'assignment. An ordinary assignment counts. Put definitions above the expression of '
           'the voice. A definition after it gives a warning.')

    p.heading('Names and operator letters', space=8)
    p.para('r is the rest. The letters f j k l p s t z are operators. An operator letter must not '
           'touch a letter, digit, or _ after it: write B l 3, not B l3. Names that start with an '
           'operator letter, such as lens, pick, and tie, are names. An assignment to r or to an '
           'operator letter runs, but it gives a warning, because a later use can be read as the '
           'rest or the operator.')
    c.showPage()


def page_8(c):
    p = Page(c, 8)
    p.title('Golden directives')
    p.para('A directive is a comment line // #name value, on a line of its own. Crux reads it as a '
           'comment. Golden reads it as a setting each time the program runs. When a name appears '
           'twice, the later line wins. The Help page of the Crux panel lists all the directives.',
           after=6)

    p.heading('Time and pitch', space=4)
    p.table([
        ('#bpm 140', 'Tempo in beats per minute.'),
        ('#quanta 8n', 'Duration of one time unit (here, an eighth note).'),
        ('#loop 8m', 'Loop length in measures, or auto.'),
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
        raise SystemExit('page 8 overflows (y=%s)' % p.y)
    c.showPage()


def make_pdf(draw):
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=letter)
    draw(c)
    c.save()
    return pikepdf.open(io.BytesIO(buf.getvalue()))


def quick_ref_overlay(c):
    """Page number 9 and the _ row for the quick reference."""
    stamp(c)
    c.setFillColorRGB(*INK)
    c.setFont('Geo', 10)
    c.drawRightString(RIGHT, 752, '9')
    c.setFont('CouB', 10)
    c.drawString(323, 232, '_')
    c.setFont('Geo', 10)
    c.drawString(399, 232, "Each voice's output. See p. 7.")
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

    pdf = pikepdf.open(base)
    if len(pdf.pages) != 8:
        raise SystemExit('expected the 8-page manual as the base')

    # Quick reference (page 8 of the base): drop its page number, the "8".
    qr = pdf.pages[7]
    data = b''.join(s.read_bytes() for s in qr.Contents) if isinstance(qr.Contents, pikepdf.Array) else qr.Contents.read_bytes()
    data, n = re.subn(rb'q\s*BT\s*1 0 0 1 [\d.]+ 752 Tm\s*/GeorgiaPN.*?ET\s*Q', b'', data, flags=re.S)
    if n != 1:
        raise SystemExit('page number of the quick reference not found')
    qr.Contents = pdf.make_stream(data)
    overlay(pdf, qr, make_pdf(quick_ref_overlay))

    stamp_pdf = make_pdf(stamp_overlay)
    for page in list(pdf.pages)[:6]:
        overlay(pdf, page, stamp_pdf)

    new = make_pdf(lambda c: (page_7(c), page_8(c)))
    del pdf.pages[6]
    pdf.pages.insert(6, new.pages[0])
    pdf.pages.insert(7, new.pages[1])

    with pdf.open_metadata(set_pikepdf_as_editor=False) as meta:
        meta['dc:title'] = 'Crux Reference Manual'
    pdf.docinfo['/Title'] = 'Crux Reference Manual'
    pdf.docinfo['/Subject'] = 'Crux ' + VERSION
    pdf.docinfo['/Keywords'] = 'version ' + VERSION
    pdf.save(out)
    print('wrote', out, 'version', VERSION, 'pages', len(pdf.pages))


if __name__ == '__main__':
    main()
