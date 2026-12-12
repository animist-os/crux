#!/usr/bin/env python3
"""Write the Crux Reference Manual.

The whole manual is drawn here with ReportLab. Up to 14.0 the first pages
were patched from an old PDF (docs/backups/); since 14.0 every page is
written in this file, so a change to the language is a change to the text
below.

The notes of the examples are not written here. Each example program is run
with the Crux in ../src (node, CRUX_SEED 's1'), and the page prints what Crux
gives and draws its piano roll from the same run. An example that does not
run stops the script. Page references (p. N) are worked out by laying the
manual out twice.

The version in the header is read from package.json. Bump package.json
first, then run this script.

Usage (from crux/):
  uv run --with reportlab tools/manual-pages.py "docs/Crux Reference Manual.pdf" [--fonts DIR]

DIR holds Georgia.ttf, Georgia Bold.ttf, Arial Bold.ttf and Courier New
Bold.ttf (default: /System/Library/Fonts/Supplemental). The bass clef of
page 1 comes from Apple Symbols.ttf in the folder above DIR.

An example program with a // #import line loads its libraries from
LIBRARIES (by default, examples/libraries/ornaments.crux).
"""
import json
import os
import re
import subprocess
import sys
from fractions import Fraction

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
TOP, BOTTOM = 701, 55
BODY_WIDTH = 450
NOTE_X = 249          # the note column of a code block
RESULT_X = 262        # the result column of an example table
ROLL_X = 458          # the piano roll column of an example table

# The libraries that an example can load with // #import.
LIBRARIES = {'ornaments.crux': os.path.join(HERE, '..', 'examples', 'libraries', 'ornaments.crux')}


def register_fonts(font_dir):
    for name, file in [('Geo', 'Georgia.ttf'), ('GeoB', 'Georgia Bold.ttf'),
                       ('AriB', 'Arial Bold.ttf'), ('CouB', 'Courier New Bold.ttf')]:
        pdfmetrics.registerFont(TTFont(name, os.path.join(font_dir, file)))
    pdfmetrics.registerFont(TTFont('Sym', os.path.join(font_dir, '..', 'Apple Symbols.ttf')))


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


# ---------------------------------------------------------------------------
# Crux runs

RUNNER = r"""
import { pathToFileURL } from 'node:url';
await import(pathToFileURL(process.argv[1]).href);
const g = globalThis.golden;
let input = '';
for await (const chunk of process.stdin) input += chunk;
const { programs, libraries } = JSON.parse(input);
const libs = new Map(Object.entries(libraries));
console.log(JSON.stringify(programs.map(src => {
  g.CRUX_SEED = 's1';
  try {
    const seedEnv = g.crux_has_imports(src) ? g.crux_imports(src, libs) : undefined;
    return { voices: g.crux_interp(src, seedEnv).sections.map(s => ({
      text: String(s),
      pips: s.values.map(v => [v.step, v.timeScale, v.tag === 'r', v.diad ? v.diad.map(d => d.step ?? d) : null]),
    })) };
  } catch (e) { return { error: e.message }; }
})));
"""


class Crux:
    """The results of the example programs. A program not run yet is
    recorded, and gives a placeholder until run_all runs it."""

    def __init__(self):
        self.done, self.todo = {}, []

    def voices(self, program):
        if program in self.done:
            return self.done[program]
        if program not in self.todo:
            self.todo.append(program)
        return [{'text': '[?]', 'pips': []}]

    def run_all(self):
        if not self.todo:
            return
        src = os.path.join(HERE, '..', 'src', 'index.js')
        libraries = {name: open(path).read() for name, path in LIBRARIES.items()}
        out = subprocess.run(['node', '--input-type=module', '-e', RUNNER, src],
                             input=json.dumps({'programs': self.todo, 'libraries': libraries}),
                             capture_output=True, text=True, check=True)
        for program, r in zip(self.todo, json.loads(out.stdout)):
            if 'error' in r:
                raise SystemExit('example does not run: %r\n%s' % (program, r['error']))
            for v in r['voices']:
                v['text'] = fractions(v['text'])
            self.done[program] = r['voices']
        self.todo = []


def frac(x):
    """A timescale as the manual writes it: 2, /2, 3/2."""
    f = Fraction(x).limit_denominator(64)
    if f.denominator == 1:
        return str(f.numerator)
    if f.numerator == 1:
        return '/%d' % f.denominator
    if f.numerator == -1:
        return '-/%d' % f.denominator
    return '%d/%d' % (f.numerator, f.denominator)


def fractions(text):
    """Crux prints a timescale such as 3/2 as 1.5: write it as a fraction."""
    return re.sub(r'\| (-?\d*\.\d+)', lambda m: '| ' + frac(float(m.group(1))), text)


def half(x):
    """A duration in the nesting table: 1, ½, 1/3."""
    f = Fraction(x).limit_denominator(64)
    return {Fraction(1, 2): '½', Fraction(1, 4): '¼'}.get(f, str(f))


CRUX = Crux()


# ---------------------------------------------------------------------------
# Drawing


class Doc:
    """The manual, top to bottom. y is the next baseline of the page."""

    def __init__(self, c, refs):
        self.c, self.refs, self.found = c, refs, {}
        self.number, self.y = 0, TOP

    # pages and references

    def page(self):
        c = self.c
        if self.number:
            c.showPage()
        self.number += 1
        self.y = TOP
        c.setFillColorRGB(*INK)
        c.setFont('AriB', 11)
        c.drawString(LEFT, 753, 'CRUX')
        c.setFont('AriB', 9)
        c.drawString(92, 753, 'REFERENCE MANUAL')
        c.setFillColorRGB(*STAMP)
        c.setFont('AriB', 7.5)
        c.drawString(92 + pdfmetrics.stringWidth('REFERENCE MANUAL', 'AriB', 9) + 12, 753, 'VERSION ' + VERSION)
        c.setFillColorRGB(*INK)
        c.setFont('Geo', 10)
        c.drawRightString(RIGHT, 752, str(self.number))
        c.setStrokeColorRGB(*RULE)
        c.setLineWidth(.5)
        c.line(LEFT, 742, RIGHT, 742)

    def need(self, height):
        if self.y - height < BOTTOM:
            self.page()

    def mark(self, key):
        self.found[key] = self.number

    def ref(self, key):
        return self.refs.get(key, 0)

    # text

    def title(self, text, new_page=False):
        if new_page or self.number == 0 or self.y < 400:
            self.page()
        else:
            self.y -= 40
        self.c.setFont('GeoB', 24)
        self.c.drawString(LEFT, self.y, text)
        self.y -= 37

    def heading(self, text, space=0, size=14, keep=110):
        self.need(space + 24 + keep)
        self.y -= space
        self.c.setFillColorRGB(*INK)
        self.c.setFont('GeoB', size)
        self.c.drawString(LEFT, self.y, text)
        self.y -= 24 if size >= 14 else 20

    def para(self, text, after=10, width=BODY_WIDTH, x=LEFT):
        lines = wrap(text, 'Geo', 11, width)
        self.need(16 * len(lines))
        self.c.setFillColorRGB(*INK)
        self.c.setFont('Geo', 11)
        for line in lines:
            self.c.drawString(x, self.y, line)
            self.y -= 16
        self.y -= after

    def code(self, rows, after=12, note_x=NOTE_X):
        """rows: (code, note). A note of None is filled with the notes Crux
        gives for the whole block, from the first row to this one."""
        self.need(14 * len(rows))
        self.y += 2
        for i, (code, note) in enumerate(rows):
            if note is None:
                program = '\n'.join(r[0] for r in rows[:i + 1])
                note = ' / '.join(v['text'] for v in CRUX.voices(program))
            font = fit(code, 'CouB', 10.5, note_x - 57 - 8 if note else RIGHT - 57)
            self.c.setFont('CouB', font)
            self.c.drawString(57, self.y, code)
            if note:
                self.c.setFont('Geo', 10.8)
                self.c.drawString(note_x, self.y, note)
            self.y -= 14
        self.y -= after

    def runs(self, programs, after=12, note_x=NOTE_X, notes=None):
        """A code block in which each row is its own program, with the
        notes Crux gives (or the note given)."""
        notes = notes or {}
        self.code([(p, notes.get(p) or ' / '.join(v['text'] for v in CRUX.voices(p))) for p in programs],
                  after=after, note_x=note_x)

    def table(self, rows, x=218, step=19, after=6, size=10.5, code_font='CouB'):
        """rows: (code, description)."""
        for code, desc in rows:
            lines = wrap(desc, 'Geo', 10.8, RIGHT - x)
            self.need(step + 13 * (len(lines) - 1))
            self.c.setFont(code_font, size)
            self.c.drawString(LEFT, self.y, code)
            self.c.setFont('Geo', 10.8)
            for i, line in enumerate(lines):
                self.c.drawString(x, self.y - 13 * i, line)
            self.y -= step + 13 * (len(lines) - 1)
        self.y -= after

    def labels(self, cols):
        """A header row of small capitals over a rule: cols are (x, text)."""
        self.c.setFillColorRGB(*INK)
        self.c.setFont('AriB', 8)
        for x, text in cols:
            self.c.drawString(x, self.y, text)
        self.c.setStrokeColorRGB(*RULE)
        self.c.setLineWidth(.5)
        self.c.line(LEFT, self.y - 6, RIGHT, self.y - 6)
        self.y -= 26

    def rule(self, after=14):
        self.c.setStrokeColorRGB(*RULE)
        self.c.setLineWidth(.5)
        self.c.line(LEFT, self.y + 8, RIGHT, self.y + 8)
        self.y -= after

    def examples(self, rows, define='', result_label='RESULTING PIPS', durations=False, step=26, after=12):
        """An example table: expression, the pips Crux gives, piano roll.
        `define` is put before each expression when it runs."""
        self.need(26 + step * min(len(rows), 2))
        self.labels([(LEFT, 'CRUX EXPRESSION'), (RESULT_X, result_label), (ROLL_X, 'PIANO ROLL')])
        for expr in rows:
            self.need(step)
            voice = CRUX.voices(define + expr)[0]
            if durations:
                result = ', '.join(half(abs(p[1])) for p in voice['pips']) or '?'
            else:
                result = voice['text']
            self.c.setFont('CouB', fit(expr, 'CouB', 10.5, RESULT_X - LEFT - 10))
            self.c.drawString(LEFT, self.y, expr)
            self.c.setFont('Geo', fit(result, 'Geo', 11, ROLL_X - RESULT_X - 10))
            self.c.drawString(RESULT_X, self.y, result)
            roll(self.c, ROLL_X, self.y, voice['pips'])
            self.y -= step
        self.y -= after


def fit(text, font, size, width):
    """The largest size up to `size` at which text fits in width."""
    while size > 7 and pdfmetrics.stringWidth(text, font, size) > width:
        size -= .25
    return size


def roll(c, x, y, pips, unit=11, width=RIGHT - ROLL_X, top=None):
    """A compact piano roll: a bar per note, 2 pt per step, 11 pt per unit
    of time (less when the mot is long). Rests are gaps."""
    if not pips:
        return
    total = sum(abs(p[1]) for p in pips)
    if total * unit > width:
        unit = width / total
    steps = [s for p in pips if not p[2] for s in ([p[0]] + (p[3] or []))]
    if not steps:
        return
    mid = (min(steps) + max(steps)) / 2
    base = y + 3 if top is None else top
    c.setFillColorRGB(*INK)
    for step, ts, rest, diad in pips:
        w = abs(ts) * unit
        if not rest:
            for s in [step] + (diad or []):
                c.rect(x, base + 2 * (s - mid), max(w - .88, .8), 2.6, stroke=0, fill=1)
        x += w


# ---------------------------------------------------------------------------
# Pages


def pips_and_mots(d):
    d.title('Pips and mots')
    d.heading('The pip')
    d.para('A pip gives a displacement from a reference pitch, measured in scale steps. It contains a '
           'timescale as a second value, separated by the “|” character. This can be omitted to represent '
           'the default value of ‘1’. The timescale multiplies the host’s unit duration.', after=4)
    d.table([('2', 'Two steps up spanning one unit of duration.'),
             ('-1 | 2', 'One step down for two units.'),
             ('2 | 1/2', 'Two steps up for half a unit.'),
             ('r | 2', 'Rest for two units.'),
             ('| 2', 'Step 0 for two units. On the right of * it changes durations only.'),
             ('0 & 2 & 4 | /2', 'Reference, two steps up, and four steps up, together for one half unit.')],
            x=202, step=17, size=10)

    d.heading('The mot', space=4)
    d.para('A mot is an ordered sequence of non-overlapping pips. Successive durations determine onset times.',
           after=6)
    d.need(110)
    top = d.y
    d.para('The rendering environment declares a reference “tonic” or root pitch and a “regime” which '
           'determines how many scale steps appear within an octave. With these declared, any mot can be '
           'expressed in standard notation. For example, take C3 as the root, the major scale as the regime, '
           'and a quarter note as the time unit.', width=300, after=0)
    mot_figure(d.c, 392, top + 6)
    d.y = min(d.y, top - 112)

    d.heading('Nesting', space=6)
    d.para('A nested mot expands in place. Postfix / scales the total time of a mot to one unit: for a '
           'nested mot, one unit of the parent mot.', after=6)
    d.examples(['[0, [2, 4], 1]', '[0, [2, 4]/, 1]'], result_label='PIP DURATIONS (UNITS)', durations=True)

    d.heading('Ranges', space=2)
    d.para('Within a mot, a...b counts by ones from a, and gives b when the count lands on it. a..b leaves '
           'the ends out. Every pip of a range has timescale 1. A range takes no |: to give its pips '
           'another duration, write [0...3] * [0 | /2].', after=6)
    d.examples(['[0...3]', '[0..3]', '[0...3...-2]', '[0...3] * [0 | /2]'], step=22)


def mot_figure(c, x, y):
    """The mot [0, 1, 2, 3, 2] as text, on a bass staff (C3 is step 0) and as
    a piano roll."""
    c.setFillColorRGB(*INK)
    c.setFont('AriB', 8)
    c.drawString(x, y, 'Crux')
    c.setFont('CouB', 12)
    c.drawString(x, y - 15, '[0,1,2,3,2]')
    c.setFont('AriB', 8)
    c.drawString(x, y - 30, 'Staff')
    bottom = y - 64          # the bottom line of the staff: G2
    c.setStrokeColorRGB(*INK)
    c.setLineWidth(.6)
    for i in range(5):
        c.line(x, bottom + 6 * i, RIGHT, bottom + 6 * i)
    c.setFont('Sym', 27)
    c.drawString(x + 2, bottom + 1, '\U0001D122')
    # C3 D3 E3 F3 E3: positions above G2 in half spaces of 3 pt.
    for i, pos in enumerate([3, 4, 5, 6, 5]):
        nx, ny = x + 44 + 25 * i, bottom + 3 * pos
        c.saveState()
        c.translate(nx, ny)
        c.rotate(20)
        c.ellipse(-3.6, -2.4, 3.6, 2.4, stroke=0, fill=1)
        c.restoreState()
        c.setLineWidth(.8)
        if pos < 4:
            c.line(nx + 3.3, ny + 1, nx + 3.3, ny + 19)
        else:
            c.line(nx - 3.3, ny - 1, nx - 3.3, ny - 19)
    c.setFont('AriB', 8)
    c.drawString(x, y - 96, 'Compact piano roll')
    pips = [[s, 1, False, None] for s in [0, 1, 2, 3, 2]]
    roll(c, x + 44, 0, pips, unit=26, width=RIGHT - x - 44, top=y - 108)


def operators(d):
    d.title('Operators')
    d.heading('Fan and Cog')
    d.para('In Fan form, each right operand pip acts on the entire left mot. In Cog form, successive left '
           'pips take successive right pips, cycling the right mot as needed.')
    d.para('The Fan (*) and Cog (.) forms of Displace are by far the most common operators in Crux. Both '
           'add pitch displacements and multiply timescales.', after=14)
    d.heading('Fan displacement', size=13)
    d.para('Each right pip specifies one copy. A copy can be transposed, expanded in time, compressed in '
           'time, or reversed.', after=6)
    d.examples(['[0, 2, 4] * [0, 1]', '[0, 2] * [0, 3 | 2]', '[0, 2, 4] * [0 | -1]',
                '[0...2] * [0, 2 | -1, 4 | /2]', '[0, 1] * [0, 2] * [0, 3 | /2]'])
    d.heading('Cog displacement', size=13, space=4)
    d.para('The right mot supplies a cyclic pattern of transpositions, timescale factors, or rests.', after=6)
    d.examples(['[0...4] . [0, 1]', '[0...4] . [0 | /2, 1 | 2]', '[0...4] . [0, r]',
                '[0...5] . [0 | 2, 2 | /2, r]', '[0, 2, 4] : 2 . [0 | 2, 1 | /2]'])

    d.heading('Operators for mots', space=8, keep=200)
    cols = [(LEFT, 'FAN'), (106, 'COG'), (176, 'OPERATION'), (282, 'EFFECT')]
    d.labels(cols)
    for fan, cog, op, effect in [
            ('*', '.', 'Displace', 'Add k to each step. Timescales multiply.'),
            ('^', '.^', 'Multiply', 'Multiply displacements. Multiply timescales.'),
            ('~', '.~', 'Rotate', 'Rotate left by k. Cog reads k positions ahead.'),
            ('', '.j', 'Jam', 'Set each timescale to the timescale of k. No fan form.'),
            ('t', '.t', 'Tie', 'Join neighbours with the same step. Cog: where k is not 0.'),
            ('p', '', 'Pick', 'Take pips from left at indices in right.'),
            ('k', '', 'Key', 'Give the left mot the key k. The steps stay.')]:
        d.c.setFont('CouB', 11)
        d.c.drawString(LEFT, d.y, fan)
        d.c.drawString(106, d.y, cog)
        d.c.setFont('Geo', 11)
        d.c.drawString(176, d.y, op)
        d.c.setFont('Geo', 10.5)
        d.c.drawString(282, d.y, effect)
        d.y -= 22
    d.y -= 8

    d.heading('Mot operator examples')
    d.code([('A = [0, 2, 3]', '')], after=6)
    d.examples(['A * [2]', 'A ^ [2]', 'A ~ [1]', 'A .~ [0, 1]', 'A .j [| 2, |]', 'A p [-1, 0]'],
               define='A = [0, 2, 3]\n', step=24)

    d.heading('Tie and key', space=2)
    d.para('A t joins neighbouring pips with the same step into one pip, and their timescales add. t is a '
           'postfix. A .t K joins a pip to the next one where the pip of K, read in turn, is not 0.', after=6)
    d.runs(['[0, 0, 1] t', '[0, 0, 0, 0] .t [0, 1]'], after=8)
    d.para('X k K gives the notes of X a key. The steps do not change: the host turns the key into '
           'accidentals. K is a mot of degrees such as [0] or [0 | 4, 3 | 4], a path of Roman numerals such '
           'as [I | 4, V | 2, vi~], or c, in which steps are half steps. The innermost key wins. In Golden, '
           '#keyLane is the outermost.', after=6)
    d.code([('[0, 3, 6] k [V]', 'F becomes F-sharp: G major on the 0.')], after=0)


def pips_ops(d):
    d.heading('Operators for pips', space=8, keep=120)
    d.para('Within a mot, +, -, *, and / operate on numerical values. Given the definitions', after=4)
    d.code([('N = 3', ''), ('A = [0, 2, 4]', '')], after=4)
    d.para('N supplies a number in a pip expression. A.count counts the pips in mot A.', after=6)
    d.examples(['[2 + 3, 2 - 3, 2 * 3, 6 / 3]', '[0, N - 1, N * 2]', '[A.count]'],
               define='N = 3\nA = [0, 2, 4]\n', step=22)

    d.heading('Precedence', space=2)
    d.mark('precedence')
    cols = [(LEFT, 'BINDING ORDER'), (146, 'CLASS'), (262, 'FORMS (EXAMPLES)'), (456, 'GROUPING')]
    d.labels(cols)
    for order, cls, forms, group in [
            ('1  Highest', 'Postfix', ['/   t   :N   :|T   :%   \\N', '...   ..   d n   a n'], 'Left operand'),
            ('2', 'Binary', ['*   .   ^   ~   p   k   @   >', '.^   .~   .j   .t   .,', 'calls: X name Y, X name'],
             'Left to right'),
            ('3', 'Zip', ['z'], 'One zip per chain'),
            ('4', 'Elision', ['<>   <n>   <?>   <n?>   <Name>'], 'Left to right'),
            ('5', 'Concatenation', [','], 'Left to right'),
            ('6', 'Assignment', ['=   ?=   %.duration ='], 'Name on left'),
            ('7  Lowest', 'Voice separator', ['!   !N'], 'Alone on its line')]:
        d.need(20 + 13 * (len(forms) - 1))
        d.c.setFont('Geo', 10.5)
        d.c.drawString(LEFT, d.y, order)
        d.c.drawString(146, d.y, cls)
        d.c.drawString(456, d.y, group)
        for i, f in enumerate(forms):
            if f.startswith('calls'):
                d.c.setFont('Geo', 10.5)
            else:
                d.c.setFont('CouB', 10.5)
            d.c.drawString(262, d.y - 13 * i, f)
        d.y -= 20 + 13 * (len(forms) - 1)
    d.rule(after=10)
    d.need(16 * 2 + 4 + 17 * 5)
    d.para('A call of a user operator (p. %d) binds at the binary level, also when it takes no right '
           'operand.' % d.ref('user_ops'), after=4)
    d.c.setFont('CouB', 10.5)
    for a, b in [('A * B ^ C', '(A * B) ^ C'), ('A * 2 z B * 3', '(A * 2) z (B * 3)'),
                 ('A * B t', 'A * (B t)'), ('A * B nb', '(A * B) nb'),
                 ('A z B <> C, D', '((A z B) <> C), D')]:
        d.need(17)
        d.c.setFont('CouB', 10.5)
        d.c.drawString(LEFT, d.y, a)
        d.c.setFont('Geo', 11)
        d.c.drawString(152, d.y, 'groups as')
        d.c.setFont('CouB', 10.5)
        d.c.drawString(228, d.y, b)
        d.y -= 17
    d.y -= 8

    d.heading('Nested right operand', space=2)
    d.para('A nested right mot can expand one left pip into several. Subdivision preserves the duration of '
           'the selected pip.', after=6)
    d.examples(['[0,2,4] * [[2, -3], 0]', '[0, 2, 4] . [0, [1, 0]/, 0]'], step=24)


def stochasticism(d):
    d.heading('Stochasticism', space=8, keep=200)
    d.para('{a, b, c} chooses a list element. {a...b} chooses a whole number from a through b, and {a..b} '
           'one strictly between them; the ends of a range in curlies are whole numbers. A run is one call '
           'to the interpreter. A repeat can evaluate the same expression several times.', after=8)
    d.labels([(LEFT, 'CHOICE SOURCE'), (182, 'CHOOSE AT EACH EVALUATION'), (412, 'KEEP FIRST CHOICE IN RUN')])
    d.y += 4
    for source, (n1, c1), (n2, c2) in [('Run generator', ('Open', '{0, 2, 5}'), ('Frozen', '{0, 2, 5}==')),
                                       ('Named seed', ('Seeded', '{0, 2, 5}?beef'),
                                        ('Frozen-seeded', '{0, 2, 5}==beef'))]:
        d.c.setFont('GeoB', 11.5)
        d.c.drawString(LEFT, d.y, source)
        d.c.drawString(182, d.y, n1)
        d.c.drawString(412, d.y, n2)
        d.c.setFont('CouB', 10.5)
        d.c.drawString(182, d.y - 19, c1)
        d.c.drawString(412, d.y - 19, c2)
        d.y -= 40
        d.rule(after=18)
    d.para('The pin == keeps the first choice for the run. Before Crux 14.0 the pin was $. With a named '
           'seed, the seeded form reproduces a sequence, and the frozen-seeded form one value.', after=12)

    d.heading('Two references to A', size=13)
    d.para('A = expr replays its choices at each reference to A. A ?= expr evaluates each reference '
           'according to the choice forms in expr. A frozen choice still keeps its first value. With the '
           'run seed s1:', after=6)
    d.labels([(LEFT, 'DEFINITION'), (292, 'FIRST A'), (440, 'SECOND A')])
    for definition in ['A = [{0...4}] : 3', 'A ?= [{0...4}] : 3']:
        text = CRUX.voices(definition + '\nA, A')[0]['text']
        items = text.strip('[]').split(', ')
        h = len(items) // 2
        d.c.setFont('CouB', 10.5)
        d.c.drawString(LEFT, d.y, definition)
        d.c.drawString(292, d.y, '[' + ', '.join(items[:h]) + ']')
        d.c.drawString(440, d.y, '[' + ', '.join(items[h:]) + ']')
        d.y -= 18
    d.y -= 14

    d.heading('Indexed application')
    d.para('@ applies an operator to a pip or a span. With no operator, a value replaces it. Indices count '
           'from 0, from the end if negative, in the original mot. @i...j includes i and j. @i..j omits '
           'them.', after=6)
    d.examples(['[0, 2 | 2, 4] @ [@1 7 | 2]', '[0, 1, 2, 3] @ [@1...2 * 2]', '[0, 1, 2, 3] @ [@0..3 * 2]'],
               step=24)


def sequence_and_time(d):
    d.title('Sequence and time')
    d.heading('Concatenation and interleaving')
    d.para('Let A = [0, 1, 2] and B = [9].', after=6)
    ab = 'A = [0, 1, 2]\nB = [9]\n'
    d.examples(['A, B', 'A ., B', 'A z B'], define=ab, step=24)
    d.para('Cog-concatenation (.,) cycles B until A ends. Zip (z) consumes each pip once.', after=12)
    d.heading('Repetition, shift, and truncation')
    d.examples(['A : 2', '[0, 1:2, 2]', 'A > [2]', 'A > [-2]', 'A \\ 2', 'A * [| 2]'], define=ab, step=22)
    d.para('Shift (>) measures time units. Drop (\\) counts pips from the end, or from the front if the '
           'value is negative. A leading rest occupies the empty units at the start of the roll.', after=12)
    d.heading('Voices')
    d.para('! or !N begins a simultaneous voice. !N gives its onset in host units from the start. Each '
           'stands alone on its line. Definitions are shared across voices.', after=6)
    d.code([('A = [0, 2, 4]', ''), ('A', 'Voice 1 enters at 0.'), ('!2', ''), ('A', 'Voice 2 enters at 2.')],
           after=0)


def elision(d):
    d.title('Elision')
    d.mark('elision')
    d.para('An elision joins two phrases on the note that ends the first and starts the second. That note '
           'plays once (14.1).', after=8)
    d.heading('One shared pip', space=2)
    d.para('A <> B plays A, then B without its first pip. The last pip of A and the first pip of B must be '
           'the same pip. If they differ, the run stops with an error at the operator. The error names the '
           'first pair that differs, with indices from 0. Let A = [0...5].', after=6)
    d.examples(['A <> A * [0 | -1]', 'A, A * [0 | -1]', '[0, 0, 1] <> [1, 2, 2]'],
               define='A = [0...5]\n', step=24)

    d.heading('A width, and the optional forms', space=2)
    d.para('A <n> B shares n pips: the last n of A and the first n of B, in order. <1> is <>. A <?> B and '
           'A <n?> B are the optional forms: when the pips differ, they play A, B. A width is one test, so '
           '<2?> never tries one pip. A side with fewer than n pips is a miss.', after=6)
    d.examples(['[0, 1, 2, 3] <3> [1, 2, 3, 4]', '[0, 1, 2] <?> [2, 3]', '[0, 1] <?> [3, 2]',
                '[0, 1, 2] <2?> [2, 3]'], step=22)
    d.para('The width is a whole number above 0, with no space, sign, point or leading zero: <3>, not < 3>, '
           '<-1> or <1.5>. Spaces around the operator are free.', after=12)

    d.heading('Named elision', space=2)
    d.para('A <Tail> B shares the pips of the phrase Tail. The last pips of A and the first pips of B must '
           'each be the pips of Tail, in order. So a phrase with the wrong pitches fails, also when the two '
           'sides agree. Tail is a closed name for a nonempty mot, or a number, which is one pip. Digits are '
           'always a width: <4> shares four pips, whatever 4 names.', after=6)
    d.code([('T = [1, 2]', ''), ('[0, 1, 2] <T> [1, 2, 3]', None)], after=8)
    d.para('The name runs once, after both sides, as a reference written there would. A ?= name draws again '
           'and an = name does not, so give the phrase one = binding. <Tail?> and an expression in the '
           'brackets, such as <T * 2>, are errors for now.', after=12)

    d.heading('The same pip', space=2)
    d.para('Two pips are the same when they have the same step, the same diad steps in order, the same tag, '
           'a time of the same sign within the time tolerance, and the same key. Two rests of the same time '
           'are the same pip. A rest and a note always differ. Keys compare by sound: [0] k [V] and '
           '([-4] k [I]) * [4] are the same key. A pip with a key and a pip with none differ. The shared pip '
           'is the pip of A.', after=6)
    d.runs(['[0, 2 | 2] <?> [2, 1]', '[r | 2] <> [r | 2, 0]'],
           notes={'[0, 2 | 2] <?> [2, 1]': '[0, 2 | 2, 2, 1]: the times differ.'}, after=12)

    d.heading('Choices and the frame', space=2)
    d.para('The run evaluates each side once, as for the comma. A miss of <?> plays the values that the run '
           'already has. For a join that holds with a random choice, give both phrases one locked choice:',
           after=6)
    d.code([('Peak = {4, 5}', ''), ('A = [0...Peak]', ''), ('B = [Peak...0]', ''), ('A <> B', None)],
           after=8)
    d.need(16 * 2 + 14 * 4 + 6)
    d.para('An elision cannot work on the frame: % <> X is an error, because voices could lose different '
           'amounts of time. Join each voice with _ before it is placed:', after=6)
    d.code([('[0, 1, 2]', ''), ('!', ''), ('[4, 3]', ''), ('_ <?> [3, 2]', None)], after=12)

    d.heading('Precedence', space=2)
    d.para('An elision binds below z and above the comma (p. %d). A chain folds from the left, and each join '
           'compares against the result so far. A call stops at the operator: A nb <> B '
           'is (A nb) <> B. Inside a mot a join stands in parentheses: [(A <> B), 0]. A user operator can hold one:'
           % d.ref('precedence'), after=6)
    d.code([('join = _ <> $', ''), ('[0, 1] join [1, 2]', None)], after=0)


def voice_placeholder(d):
    d.title('The voice placeholder and names')
    d.mark('voice')
    d.heading('_ ops')
    d.para('_ is the voice placeholder: it stands for the content of each voice. A statement with a free _ '
           'is a _ op (a global op before 12.0): a _ written in it, or in an open name that it uses, that no '
           'call fills (p. %d). It adds no pips to its own voice. Crux applies it to each voice after all '
           'voices are evaluated, in the order written.' % d.ref('user_ops'))
    d.code([('[0, 1, 2, 3]', 'Voice 1.'), ('!', ''), ('[7, 6, 5, 4]', 'Voice 2.'),
            ('_ .j [|, | /2]', 'Each voice takes the rhythm.'),
            ('_ . [10]', 'Then each voice is transposed by 10.')], after=8)
    v = CRUX.voices('[0, 1, 2, 3]\n!\n[7, 6, 5, 4]\n_ .j [|, | /2]\n_ . [10]')
    d.para('Voice 1 plays %s. Voice 2 plays %s. An !N offset is added after the _ ops, so its leading rest '
           'is not changed.' % (v[0]['text'], v[-1]['text']))

    d.heading('Per-voice values', space=2)
    d.para('_.count is the number of pips in the voice that the _ op works on, _.duration is its time, and '
           '_.indexes is the mot [0..._.count - 1]. They can be used wherever a number or a mot can, also '
           'inside a mot. An assignment that uses _, or a name defined that way, is deferred: it adds '
           'nothing to its voice, and Crux works it out again for each voice. Since 14.0 such a name is '
           'open: it can be called as an operator, and alone on its line it is a _ op.')
    d.code([('[0...3]', 'Voice 1.'), ('!', ''), ('[0...5]', 'Voice 2.'),
            ('back = [_.count - 1...0]', 'Deferred.'), ('_ p back', 'Each voice in reverse order.')], after=10)

    d.heading('The output of a voice', space=2)
    d.para('A voice plays the value of its last statement that is not a _ op, a frame op, or a deferred '
           'assignment. An ordinary assignment counts.')

    d.heading('Names and operator letters', space=2)
    d.para('r is the rest. a d k p t z are operators; f j l m s were, and each gives an error that names its '
           'new form. An operator letter must not touch a letter, digit, or _ after it: B p 3, not B p3. '
           'After a dot, count, duration and indexes are properties. An assignment to r, to one of these '
           'letters, or to a property name runs, with a warning.', after=0)


def fill_and_frame(d):
    d.title('Fill and the frame')
    d.mark('frame')
    d.heading('Fill')
    d.para('A : | T repeats A until the result lasts exactly T. The pip that crosses the end is shortened. T '
           'is a number, a fraction, a name, a property read, a curly, or arithmetic in parentheses.', after=6)
    d.runs(['[0, 2, 4] : | 8', '[0 | 2, 1 | 2] : | 3'], after=10)

    d.heading('Count, duration and indexes', space=2)
    d.para('A.count is the number of pips in A. A.duration is its time, the sum of the absolute values of '
           'its timescales. A.indexes is the mot of the indices of A, [0...A.count - 1]. With A = [0 | 2, '
           '1 | -3], [A.count, A.duration] is %s, and A.indexes is %s.'
           % (CRUX.voices('A = [0 | 2, 1 | -3]\n[A.count, A.duration]')[0]['text'],
              CRUX.voices('A = [0 | 2, 1 | -3]\nA.indexes')[0]['text']))

    d.heading('The frame', space=2)
    d.para('The frame is one span of time that all voices share. %.duration = N declares its length, above '
           'the first expression. Without it, a host can pass a length (Golden passes a fixed loop), or else '
           'the longest voice sets it. %.duration reads it, and A : % fills A to it. A voice or a _ op can '
           'read it only when the program declares it or the host passes it: the longest voice is known '
           'too late.')
    d.para('When the program declares the frame or has a frame op, Crux places every voice in it. The '
           'offset becomes a leading rest, a short voice gets a rest at its end, and a long voice is cut, '
           'with a warning.')

    d.heading('Frame ops', space=2)
    d.para('A statement with a free % is a frame op: a % written in it, or in an open name that it uses. '
           '%.duration and A : % read a number, and are not holes. A frame op runs on each placed voice, '
           'after the _ ops. Since 14.0, % can stand where any operand can, also on the right. On the left '
           'of an operator, these work on %: the binary * ^ > k and the comma, and the postfix : N, : | T, '
           ': %, / and t. So all voices keep one length. The rest of the op makes its random choices once '
           'for all voices.', after=6)
    d.code([('[0, 1, 2, 3]', 'Voice 1.'), ('!8', ''), ('[4, 5]', 'Voice 2, at 8.'), ('!', ''),
            ('% * [3, 0]', 'Each voice 3 higher, then as written.')], after=8)
    d.para('The frame is 10, the end of voice 2. Voice 2 enters at 8 and again at 18. The output lasts 20. '
           'With _ * [3, 0] the program runs as before 12.0, and nothing is padded.', after=0)


def elaboration(d):
    d.title('Elaboration')
    d.para('Four postfix operators elaborate a line the way a Schenkerian reading does: the dots fill leaps '
           'with passing steps, and d and a move the boundary between two notes. With @ and a range, each '
           'acts on one place only.', after=8)
    d.heading('Passing steps', space=2)
    d.para('A ... fills each leap between neighbouring pips with steps of 1 toward the next pip. A .. gives '
           'only those steps, without the pips of A. Time is not divided: each new pip lasts as long as the '
           'pip before it, so the mot gets longer. Rests are not filled across. These are the range forms '
           'a...b and a..b, on a mot that exists.', after=6)
    d.runs(['[0, 1, 4, 3] ...', '[0, 4, 1] ..', '[0 | 2, 3] ...', '[0, 1, 4, 3] @ [@1...2 ...]'],
           notes={'[0, 1, 4, 3] @ [@1...2 ...]': 'Fill the leap from pip 1 to pip 2 only.'}, after=10)

    d.heading('Delay and anticipation', space=2)
    d.para('A d n delays: each boundary between two pips moves later, and the pip after it keeps 1/2^n of '
           'its time. A a n anticipates: each boundary moves earlier, and the pip before it keeps 1/2^n of '
           'its time. n is 1 if left off, 0 changes nothing, and the total time stays the same. n is a '
           'number, a fraction, a name, a curly, or arithmetic in parentheses. Every boundary is worked out '
           'from the durations before the operator.', after=6)
    d.runs(['[0, 1, 2, 3] @ [@0...1 d]', '[0, 1, 2, 3] @ [@0...1 d 2]', '[0, 1, 2, 3] @ [@0...1 a]',
            '[0, 1, 2, 3] @ [@0...1 a 2]', '[0, 1, 2, 3] d'], after=8)
    d.para('An @ entry hands its operators only the target, so the target of d or a is a range of two '
           'pips: @0...1 d delays pip 1. @1 d is an error that names the range to write. A rest is a pip '
           'like any other: [r, 0] d is %s. %% ..., %% d and %% a are errors.'
           % CRUX.voices('[r, 0] d')[0]['text'])
    d.para('A name right after d or a is its n. To call a user operator after them, use parentheses: '
           '(A d) nb, not A d nb.', after=0)


def user_operators(d):
    d.title('User operators')
    d.mark('user_ops')
    d.para('A definition can leave holes (14.0). _ is the left hole and $ the right hole. A name whose '
           'definition has a free hole is open. An open name of two or more characters can stand where an '
           'operator goes: X name Y puts X in _ and Y in $. This is a call.', after=6)
    win = 'win = _ p ([0...$ - 1] * [0..._.count - $])'
    d.code([(win, ''), ('run = [0...5]', ''), ('run win 3', None),
            ('(B * A) win 2', 'The left side is any expression.')], after=8)

    d.heading('Free holes', space=2)
    d.para('The free holes of an expression are the holes that nothing in it fills. A hole written in it is '
           'free. A name adds the free holes of its definition. A call fills the _ and $ of the name that it '
           'calls. So a name made from a call can have fewer holes than the name it calls.', after=6)
    d.code([(win, 'Free _ and $: binary.'), ('win3 = _ win 3', 'Free _: postfix.'),
            ('size = $ p [0]', 'Free $: a helper.')], after=8, note_x=372)

    d.heading('Binary and postfix', space=2)
    d.para('A name with a free _ and a free $ takes a right operand. A name with a free _ and no free $ takes '
           'none. A call binds as the binary operators do, left to right: A nb win 3 is (A nb) win 3. Write a '
           'space before the name. Inside a mot a call stands in parentheses: [(A win 2), 9].', after=6)
    d.code([('nb = _ * [0, 1, 0]', ''), ('[0, 2] nb', None)], after=0)
    d.code([('[0, 1, 4, 3] @ [@1 nb]',
             CRUX.voices('nb = _ * [0, 1, 0]\n[0, 1, 4, 3] @ [@1 nb]')[0]['text'] + ': the target is _.')],
           after=8)

    d.heading('Helper names and the operands', space=2)
    d.para('A name with $ and no _ is a helper. It cannot be called, but a definition can use it, and it '
           'reads the holes of the call. So one right operand can carry two values. $.count, $.duration and '
           '$.indexes measure the right operand, as _.count and the others measure the left.', after=6)
    d.code([('size = $ p [0]', ''), ('reps = $ p [1]', ''),
            ('winr = _ p (([0...size - 1] : reps) * [0..._.count - size])', ''),
            ('run = [0...5]', ''), ('run winr [3, 2]', 'Each window of 3, twice.')], after=0)
    d.code([('fit = _ : | $.duration', ''), ('[0] fit [3 | 2, 4]', None)], after=10)


def user_operators_2(d):
    d.heading('Statements', space=4)
    d.para('A statement with a free _ is a _ op. _ win 3 works on every voice, and so does an open name '
           'alone on its line. A statement with a free % is a frame op: % echo2 with echo2 = _, _ plays '
           'every placed voice twice, and echo alone, with echo = %, %, does the same. % win 2 is an error '
           'at the p in the body of win.', after=6)
    d.code([('nb = _ * [0, 1, 0]', ''), ('[2]', ''), ('nb', None)], after=12)

    d.heading('Choices', space=2)
    d.para('With = every call replays the choices of the body. With ?= every call chooses again. An '
           'operand makes its choices once for its call, even when the body uses it twice:', after=6)
    d.code([('twice ?= _, _', ''), ('[{0...9}] twice, [{0...9}] twice', None)], after=12, note_x=372)

    d.heading('Calls in @ entries', space=2)
    d.para('An open name in an @ entry is a call, and the target is its _. With keep = _, write @1 [keep] '
           'for the voice in the place of the pip.')

    d.heading('Redefinition', space=2)
    d.para('A call keeps the shape that its name had where the call is written. A later definition gives '
           'the body, and a definition of another shape is an error at the call. With op = _, then wrap = _ '
           'op, then op = _, $, the program [1] wrap is an error: op now takes a right operand.')

    d.heading('More', space=2, keep=40)
    d.para('The appendix has examples (p. %d) and operators for a prelude (p. %d). A host passes a prelude '
           'as seedEnv, and every program can then call its operators. A score can also load operators '
           'from a library (p. %d).' % (d.ref('appendix'), d.ref('prelude'), d.ref('libraries')), after=0)


def libraries(d):
    d.title('Libraries')
    d.mark('libraries')
    d.para('A library is a Crux file of definitions and comments (14.2). It can define operators, helpers, '
           'phrases and rhythms. A score loads it with a directive line, // #import name. Then the score '
           'can use its names as it uses its own.', after=6)
    score = ['// #import ornaments.crux', 'theme = [0, 2, 4, 5]']
    d.code([(score[0], ''), (score[1], ''), ('theme au', None)], after=0)
    for line in ['[2] turn', '[0 | 2] trill']:
        d.code([(line, CRUX.voices('\n'.join(score + [line]))[0]['text'])], after=0)
    d.y -= 12

    d.heading('ornaments.crux', space=2)
    d.para('Golden and the Crux bundles include one library, ornaments.crux. For the Node tools it is the '
           'file examples/libraries/ornaments.crux. Each ornament divides the time of the note that it '
           'decorates, so a phrase keeps its length. [4] au decorates one note, and [0, 2, 4] au a whole '
           'phrase.', after=4)
    d.table([('au, al', 'Appoggiatura from above, from below. au and al are aliases of appoggiatura_upper '
                        'and appoggiatura_lower.'),
             ('mordent_upper', 'Up a step and back, then hold the note for half the time.'),
             ('mordent_lower', 'Down a step and back, then hold the note for half the time.'),
             ('turn, turn_inverted', 'Circle the note, starting above it or below it.'),
             ('trill', 'Two alternations with the step above, then settle on the note.')],
            x=190, step=17, size=10)
    d.code([('turn = _ . [[1, 0, -1, 0]/]', 'The definition of turn.')], after=12)

    d.heading('Rules', space=2)
    d.para('Put each import on its own line. A library can import other libraries. Crux loads the imports '
           'of a library first, and each library once in a run. A later library can redefine a name, and '
           'the score has the last word:', after=6)
    d.code([('// #import ornaments.crux', ''), ('au = _ * [0, 7]', ''), ('[0] au', None)], after=8)
    d.para('Names in a library follow the same late lookup as local definitions. A library holds only '
           'definitions and comments: a voice or a ! line in it is an error. Keep voices, ! lines and the '
           'frame declaration in the score. Directives in a library have no effect. A missing library or a '
           'circular import stops the run, with an error that gives the line of the import.', after=12)

    d.heading('Hosts', space=2)
    d.para('Golden and Cruxer: save a program of definitions in the program library, and put its exact name '
           'after // #import. A name can contain spaces. Give each library a unique name. Execute reads the '
           'saved programs again. A saved program named ornaments.crux takes precedence over the one that '
           'is included.')
    d.para('Node: tools/run.js and runCruxFile in src/files.js read the files. A relative path starts at the '
           'file that imports it. Imports stay inside the folder of the score, unless the option root names '
           'a wider one.')
    d.para('Other hosts: Crux reads the directive as a comment. Resolve the imports before parsing with '
           'golden.crux_imports(score, libraries), where libraries is a Map from name to text, or a function '
           'that returns the text. Pass the bindings it gives as seedEnv to crux_interp, and to the trace, '
           'the warnings and the section queries. See docs/user-libraries.md.', after=0)


# The appendix. Each example mixes two or three ideas. The notes printed under
# each one come from a run of ../src (CRUX_SEED 's1').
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
    ('An elision: the top note of the rise starts the fall.', 'A = [0...4]\nA <> A * [0 | -1]'),
    ('Join where the phrases meet, else play both.', '[0, 1, 2] <?> [2, 3], [5] <?> [3]'),
    ('Ornaments from a library, on a phrase and on a long note.',
     '// #import ornaments.crux\n[0, 2] turn, [4 | 2] trill'),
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
    ('Fit to the time of the right operand.', 'fit = _ : | $.duration\n[0, 1] fit [3 | 2, 2]'),
    ('A frame op: the frame, then the frame two steps higher.',
     'echo2 = _, _ * 2\n%.duration = 2\n[0]\n!\n[4, 5]\n% echo2'),
]


def appendix(d):
    d.title('Appendix: examples', new_page=True)
    d.mark('appendix')
    d.para('Each example mixes two or three ideas. The notes under it are what Crux gives, with the run '
           'seed s1. A program with random choices gives other notes with another seed.', after=4)
    d.heading('Examples', space=2)
    width = RIGHT - 57
    for section, items in [(None, EXAMPLES), ('Operators for a prelude', PRELUDE)]:
        if section:
            d.heading(section, space=6, keep=90)
            d.mark('prelude')
            d.para('A host passes a prelude to Crux as seedEnv, or a score loads it as a library (p. %d). '
                   'Then the program can call its operators. Each name has two or more characters.'
                   % d.ref('libraries'), after=4)
        for caption, program in items:
            voices = CRUX.voices(program)
            result = []
            for k, v in enumerate(voices):
                text = ('voice %d: %s' % (k + 1, v['text'])) if len(voices) > 1 else v['text']
                result += wrap('-> ' + text, 'CouB', 9.5, width)
            caps = wrap(caption, 'Geo', 10.8, BODY_WIDTH)
            code = program.split('\n')
            d.need(14 * len(caps) + 12.5 * (len(code) + len(result)) - 4)
            c = d.c
            c.setFillColorRGB(*INK)
            c.setFont('Geo', 10.8)
            for line in caps:
                c.drawString(LEFT, d.y, line)
                d.y -= 14
            c.setFont('CouB', 10)
            for line in code:
                c.drawString(57, d.y, line)
                d.y -= 12.5
            c.setFillColorRGB(*STAMP)
            c.setFont('CouB', 9.5)
            for line in result:
                c.drawString(57, d.y, line)
                d.y -= 12.5
            c.setFillColorRGB(*INK)
            d.y -= 8


def directives(d):
    d.title('Golden directives', new_page=True)
    d.para('A directive is a comment line // #name value, on a line of its own. Crux reads it as a comment. '
           'Golden reads it as a setting each time the program runs. When a name appears twice, the later '
           'line wins. The Help page of the Crux panel lists all the directives.', after=6)
    d.heading('Time and pitch', space=4)
    d.table([
        ('#bpm 140', 'Tempo in beats per minute.'),
        ('#quanta 8n', 'Duration of one time unit (here, an eighth note).'),
        ('#loop 8m', 'Loop length in measures, or auto. A fixed loop is the frame (p. %d).' % d.ref('frame')),
        ('#meter 3/4', 'Meter for the key lane, the bars and the notation.'),
        ('#metricPattern 4 2 2', 'Metric accents. Use 0 0 0 for none.'),
        ('#swing 0.3', 'Global swing.'),
        ('#pitchRegime Major', 'Named scale, or semitone list such as 0 2 3 7 9.'),
        ('#tonic 2', 'Tonic pitch class, 0–11.'),
        ('#keyLane 1 I, 7:3 V', 'Key areas by bar (bar:beat). See crux-key-lane.md.'),
        ('#tuning Harrison', 'Tuning system.'),
    ])
    d.heading('Voices and sound', space=8)
    d.table([
        ('#voice 2 FM Bell', 'Voice 2 plays an FM synth (a species or a target name) with the preset Bell. '
                             'Settings can follow: volume 0.5, octave -1.'),
        ('#instrument FM Bell', 'Species and preset for the voices with no #voice line, from voice 2 on.'),
        ('#preset Marimba', 'Preset of the voice of the section that holds the line.'),
        ('#octave -1', 'Octave offset of that voice. #transposition is in semitones.'),
        ('#volume 0.7', 'Instrument level of that voice.'),
        ('#reverb / #delay', 'Send levels, 0–1. #delay2 and #filterVerb (also #filtVerb) are the same.'),
        ('#minDur 0.05', 'Minimum note duration in seconds.'),
        ('#minVel 20 / #maxVel 100', 'Lower and upper velocity bounds, 1–127.'),
        ('#useDefaults', 'Take unset values from crux_defaults.crux.'),
    ])
    d.heading('Loopers', space=8)
    d.table([
        ('#looper a.wav, b.wav', 'One file per looper, in order (Looper-1, Looper-2, ...). A file loads only '
                                 'when it differs from the file the looper has.'),
        ('#looperVolume 1.2, 0.8', 'The volume of each looper, in the same order.'),
    ])
    d.heading('Notation and views', space=8)
    d.table([
        ('#pianoRoll 900 180', 'Width and height of the piano roll in pixels.'),
        ('#notation 900 120', 'Width and height of the notation in pixels.'),
        ('#notationTransposition 2', 'Semitones added to the score, key signature included. The sound does '
                                     'not change.'),
        ('#stavePerVoice true', 'One staff for each section. Without it, voices that do not overlap or that '
                                'stay apart share a staff.'),
        ('#clef treble, bass', 'The clef of each staff: treble, bass, alto or tenor. One value sets all '
                               'staves.'),
        ('#highlight true', 'Only the gold notes (true), or only the moving line (false).'),
        ('#noviz', 'Disable visuals.'),
    ])
    d.heading('Other', space=8)
    d.table([
        ('#import ornaments.crux', 'Load a library of definitions, one per line (p. %d). The Node tools read '
                                   'it too.' % d.ref('libraries')),
        ('#seed beef', 'Run seed.'),
        ('#core A B / nug', 'Levels and core for the stats, Fold and Mot views.'),
        ('#theme subject', 'Definitions that the Fold view shows whole.'),
        ('#eval', 'Evaluate the supplied JavaScript.'),
        ('#kaleidoscope', 'Header of a program from the Kaleidoscope panel. Not read by the Crux panel.'),
        ('#tonicMidi, #keyFifths', 'Written by the score import, with #lens, as a record. Not read.'),
        ('#scaleDeformation', 'Removed. Ignored, with a warning. Use #keyLane or a custom #pitchRegime.'),
    ], after=0)


def quick_reference(d):
    d.title('Quick reference', new_page=True)
    d.heading('Operators')
    d.labels([(LEFT, 'FAN'), (106, 'COG'), (190, 'OPERATION'), (292, 'EFFECT')])
    for fan, cog, op, effect in [
            ('*', '. or .*', 'Displace', 'Add displacements. Multiply timescales.'),
            ('^', '.^', 'Multiply', 'Multiply displacements. Multiply timescales.'),
            ('~', '.~', 'Rotate', 'Rotate left by k. Cog reads k positions ahead.'),
            ('', '.j', 'Jam', 'Set timescales from the timescales of k. Steps stay.'),
            ('A t', '.t', 'Tie', 'Join neighbours with the same step. Cog: where k is not 0.'),
            ('p', '', 'Pick', 'Take pips from left at indices in right.'),
            ('k', '', 'Key', 'Give the left mot the key k. Steps stay. See p. 3.'),
            ('@', '', 'At-index', 'Apply [@i op k], or replace with [@i v]. @i...j is a span.')]:
        d.c.setFont('CouB', 10)
        d.c.drawString(LEFT, d.y, fan)
        d.c.drawString(106, d.y, cog)
        d.c.setFont('Geo', 10)
        d.c.drawString(190, d.y, op)
        d.c.drawString(292, d.y, effect)
        d.y -= 17
    d.y -= 6

    def pairs(rows, split=300):
        d.c.setStrokeColorRGB(*RULE)
        d.c.line(LEFT, d.y + 14, RIGHT, d.y + 14)
        d.y -= 4
        for left, right in rows:
            h = 0
            for x, item in [(LEFT, left), (split + 14, right)]:
                if not item:
                    continue
                code, desc = item
                off = max(76, pdfmetrics.stringWidth(code, 'CouB', 10) + 10)
                end = split - 8 if x == LEFT else RIGHT
                lines = wrap(desc, 'Geo', 10, end - x - off)
                d.c.setFont('CouB', 10)
                d.c.drawString(x, d.y, code)
                d.c.setFont('Geo', 10)
                for i, line in enumerate(lines):
                    d.c.drawString(x + off, d.y - 12 * i, line)
                h = max(h, len(lines))
            d.y -= 8 + 12 * h
        d.y -= 4

    d.heading('Arrangers', space=6)
    pairs([(('A, B', 'Concatenate.'), ('A > [k]', 'Delay by k units. Negative k trims.')),
           (('A ., B', 'Interleave, cycling B.'), ('A \\ N', 'Drop N end pips. Negative N drops first.')),
           (('A z B', 'Alternate pips from A and B, then the rest of the longer.'),
            ('A * [| k]', 'Multiply durations by k.')),
           (('A : N', 'Repeat N times. N can be a name.'), ('A/', 'Scale the total time to one unit.')),
           (('A : | T', 'Repeat to fill the time T.'), ('!', 'Start a voice at time 0.')),
           (('A : %', 'Fill to %%.duration. See p. %d.' % d.ref('frame')), ('!N', 'Start a voice at time N.'))])

    d.heading('Stochasticism', space=6)
    pairs([(('{a, b, c}', 'Choose an element at each evaluation.'),
            ('{a, b}?seed', 'Each evaluation. The seed reproduces the sequence.')),
           (('{a...b}', 'Choose a whole number, a through b.'), ('{a, b}==', 'Choose once per run.')),
           (('{a..b}', 'Choose one strictly between a and b.'),
            ('{a, b}==seed', 'Choose once. The seed reproduces the choice.')),
           (('A = e', 'Replay the choices of e at each reference.'),
            ('A ?= e', 'Evaluate e again at each reference.'))])

    d.heading('Properties and the frame', space=6)
    pairs([(('A.count', 'The number of pips of A.'), ('A.indexes', 'The mot [0...A.count - 1].')),
           (('A.duration', 'The time of A.'), ('%.duration = N', 'Declare the frame.')),
           (('_', "Each voice's content. See p. %d." % d.ref('voice')),
            ('%', 'Each placed voice. See p. %d.' % d.ref('frame')))])

    d.heading('User operators', space=6)
    pairs([(('nm = _ ... $', 'An operator: _ and $ are its holes.'), ('X nm Y', 'A binary call.')),
           (('nm = $ ...', 'A helper: not called, reads the holes of the call.'), ('X nm', 'A postfix call.')),
           (('_ nm', 'A _ op: on every voice. So is nm alone.'), ('% nm', 'A frame op: on every placed voice.')),
           (('$.count', 'Measures the right operand.'), ('[(X nm), 9]', 'A call in a mot. See p. %d.'
                                                         % d.ref('user_ops')))])

    d.heading('Elaboration', space=6)
    pairs([(('A ...', 'Fill each leap with steps of 1.'), ('A d n', 'Delay each boundary.')),
           (('A ..', 'The steps only, not the pips of A.'), ('A a n', 'Anticipate each boundary.'))])

    d.heading('Elision and libraries', space=6)
    pairs([(('A <> B', 'Share one pip. An error if they differ.'),
            ('A <?> B', 'Share one pip if they match, else A, B.')),
           (('A <n> B', 'Share n pips.'), ('A <n?> B', 'Share n pips if they match, else A, B.')),
           (('A <Nm> B', 'Share the phrase Nm. See p. %d.' % d.ref('elision')),
            ('// #import f', 'Load the library f. See p. %d.' % d.ref('libraries')))])


def manual(c, refs):
    d = Doc(c, refs)
    pips_and_mots(d)
    operators(d)
    pips_ops(d)
    stochasticism(d)
    sequence_and_time(d)
    elision(d)
    voice_placeholder(d)
    fill_and_frame(d)
    elaboration(d)
    user_operators(d)
    user_operators_2(d)
    libraries(d)
    appendix(d)
    directives(d)
    quick_reference(d)
    c.showPage()
    return d.found, d.number


def main():
    args = sys.argv[1:]
    font_dir = '/System/Library/Fonts/Supplemental'
    if '--fonts' in args:
        i = args.index('--fonts')
        font_dir = args[i + 1]
        del args[i:i + 2]
    (out,) = args
    register_fonts(font_dir)

    # Lay the manual out until the page references and the Crux results
    # settle: the first pass collects the programs, the next ones place the
    # pages with the real notes.
    refs = {}
    for _ in range(4):
        scratch = canvas.Canvas(os.devnull, pagesize=letter)
        found, _pages = manual(scratch, refs)
        pending = bool(CRUX.todo)
        CRUX.run_all()
        if found == refs and not pending:
            break
        refs = found
    else:
        raise SystemExit('the page references do not settle')

    c = canvas.Canvas(out, pagesize=letter)
    c.setTitle('Crux Reference Manual')
    c.setSubject('Crux ' + VERSION)
    c.setKeywords('version ' + VERSION)
    found, pages = manual(c, refs)
    c.save()
    print('wrote', out, 'version', VERSION, 'pages', pages)


if __name__ == '__main__':
    main()
