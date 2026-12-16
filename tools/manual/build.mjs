#!/usr/bin/env node
// Build the Crux Reference Manual from docs/manual/*.md.
//
//   node tools/manual/build.mjs          write docs/manual/build/
//   node tools/manual/build.mjs --pdf    also write the two PDFs in docs/
//   node tools/manual/build.mjs --check  write nothing; fail if an example
//                                        does not run, a link has no target,
//                                        or build/crux-manual.md is out of date
//
// Every Crux example runs with the Crux in src/ (run seed s1), and the pages
// show what it gives. The source conventions are in docs/manual/README.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import '../../src/index.js';
import { parseBlocks, inline, plain, slug } from './markdown.js';
import { runCrux, voicesText, rollSvg, half, escapeHtml } from './shared.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const SRC = path.join(ROOT, 'docs', 'manual');
const OUT = path.join(SRC, 'build');
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const golden = globalThis.golden;

export function libraries() {
  const dir = path.join(ROOT, 'examples', 'libraries');
  return new Map(fs.readdirSync(dir).filter(f => f.endsWith('.crux')).sort()
    .map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')]));
}

const ARROW = /\s*\/\/\s*=>\s*$/;

// Split a line of a program into code and a note: a comment after code.
// A line that starts with // (a comment or a directive) is all code.
function splitNote(line) {
  if (/^\s*\/\//.test(line)) return [line, ''];
  const m = /^(.*?\S)\s+\/\/\s?(.*)$/.exec(line);
  return m ? [m[1], m[2]] : [line, ''];
}

class Build {
  constructor() {
    this.libs = libraries();
    this.errors = [];
    this.links = [];
    this.ids = new Set();
    this.examples = 0;
  }

  fail(where, message) { this.errors.push(`${where}: ${message}`); }

  run(source, where) {
    this.examples++;
    const r = runCrux(golden, source, this.libs);
    if (r.error) this.fail(where, `example does not run: ${JSON.stringify(source)}\n  ${r.error}`);
    return r;
  }

  id(text, explicit) {
    let id = explicit || slug(text);
    if (this.ids.has(id)) {
      if (explicit) throw new Error(`duplicate id #${id}`);
      let k = 2;
      while (this.ids.has(`${id}-${k}`)) k++;
      id = `${id}-${k}`;
    }
    this.ids.add(id);
    return id;
  }

  // A fenced block: { html, md }.
  fence(block, where) {
    const words = block.info.split(/\s+/);
    if (words[0] !== 'crux') {
      const text = escapeHtml(block.body);
      return { html: `<pre class="text">${text}</pre>`, md: '```' + block.info + '\n' + block.body + '\n```' };
    }
    const flags = new Set(words.slice(1));
    if (flags.has('rows')) return this.rows(block, where, flags);
    if (flags.has('error')) return this.error(block, where);
    return this.program(block, where, flags);
  }

  program(block, where, flags) {
    const lines = block.body.split('\n');
    const source = lines.map(l => l.replace(ARROW, '')).join('\n');
    const whole = this.run(source, where);
    const marks = lines.some(l => ARROW.test(l));
    const rows = [], mdLines = [];
    lines.forEach((line, i) => {
      let [code, note] = splitNote(line.replace(ARROW, ''));
      let out = '';
      if (ARROW.test(line)) {
        const r = this.run(lines.slice(0, i + 1).map(l => l.replace(ARROW, '')).join('\n'), `${where} (line ${i + 1})`);
        out = r.voices ? voicesText(r.voices) : '?';
        mdLines.push(line.replace(ARROW, '') + '  // => ' + out);
      } else {
        mdLines.push(line);
      }
      rows.push(`<tr><td class="c">${escapeHtml(code) || ' '}</td><td class="n">` +
        (note ? escapeHtml(note) : '') + (out ? `<span class="out">${escapeHtml(out)}</span>` : '') + '</td></tr>');
    });
    let extra = '';
    if (flags.has('staff') && whole.voices) extra = `<div class="staff-fig">${staffSvg(whole.voices[0].pips)}${rollSvg(whole.voices, { width: 170, unit: 26, step: 3 })}</div>`;
    else if (!marks && !flags.has('quiet') && whole.voices) {
      const v = whole.voices;
      const text = v.map((x, k) => (v.length > 1 ? `voice ${k + 1}: ` : '') + x.text);
      extra = `<div class="result"><div class="lines">${text.map(t => `<div>→ ${escapeHtml(t)}</div>`).join('')}</div>${rollSvg(v, { width: 200 })}</div>`;
      for (const t of text) mdLines.push('// -> ' + t);
    }
    return {
      html: `<figure class="crux" data-src="${escapeHtml(source)}"><table class="prog">${rows.join('')}</table>${extra}</figure>`,
      md: '```crux\n' + mdLines.join('\n') + '\n```',
    };
  }

  rows(block, where, flags) {
    const lines = block.body.split('\n');
    const cut = lines.indexOf('---');
    const prefix = cut < 0 ? [] : lines.slice(0, cut);
    const exprs = (cut < 0 ? lines : lines.slice(cut + 1)).filter(l => l.trim());
    const label = flags.has('durations') ? 'Pip durations (units)' : 'Resulting pips';
    const md = [];
    if (prefix.length) md.push('```crux\n' + prefix.join('\n') + '\n```', '');
    md.push(`| Crux | ${label} |`, '|---|---|');
    const body = exprs.map(expr => {
      const program = [...prefix, expr].join('\n');
      const r = this.run(program, where);
      let result = '?', roll = '';
      if (r.voices) {
        result = flags.has('durations') ? r.voices[0].pips.map(p => half(p[1])).join(', ') : voicesText(r.voices);
        roll = rollSvg(r.voices);
      }
      md.push(`| \`${expr.replace(/\|/g, '\\|')}\` | ${result.replace(/\|/g, '\\|')} |`);
      return `<tr data-src="${escapeHtml(program)}"><td class="c">${escapeHtml(expr)}</td>` +
        `<td class="r">${escapeHtml(result)}</td><td class="p">${roll}</td></tr>`;
    }).join('');
    const given = prefix.length
      ? `<table class="prog given">${prefix.map(l => `<tr><td class="c">${escapeHtml(l)}</td></tr>`).join('')}</table>` : '';
    return {
      html: `<figure class="rows">${given}<table class="examples"><thead><tr><th>Crux expression</th>` +
        `<th>${label}</th><th>Piano roll</th></tr></thead><tbody>${body}</tbody></table></figure>`,
      md: md.join('\n'),
    };
  }

  error(block, where) {
    this.examples++;
    const r = runCrux(golden, block.body, this.libs);
    if (!r.error) this.fail(where, `example should fail but runs: ${JSON.stringify(block.body)}`);
    const message = r.error || '';
    return {
      html: `<figure class="crux" data-src="${escapeHtml(block.body)}"><table class="prog">` +
        block.body.split('\n').map(l => `<tr><td class="c">${escapeHtml(l)}</td><td class="n"></td></tr>`).join('') +
        `</table><div class="error">${escapeHtml(message)}</div></figure>`,
      md: '```crux\n' + block.body + '\n' + message.split('\n').map(l => '// error: ' + l).join('\n') + '\n```',
    };
  }

  // A chapter: { title, id, html, md, toc: [{ level, text, id }] }.
  chapter(file) {
    const text = fs.readFileSync(path.join(SRC, file), 'utf8');
    const blocks = parseBlocks(text, file);
    const html = [], md = [], toc = [];
    let title = null, id = null;
    for (const b of blocks) {
      const where = `${file}:${b.line}`;
      if (b.type === 'heading') {
        const hid = this.id(b.text, b.id);
        if (b.level === 1 && !title) { title = plain(b.text); id = hid; }
        if (b.level <= 2) toc.push({ level: b.level, text: plain(b.text), id: hid });
        const cls = b.classes.length ? ` class="${b.classes.join(' ')}"` : '';
        html.push(`<h${b.level} id="${hid}"${cls}>${inline(b.text, this.links)}</h${b.level}>`);
        md.push('#'.repeat(b.level) + ' ' + b.text + (b.id ? ` {#${b.id}}` : ''));
      } else if (b.type === 'para') {
        const pcls = b.classes && b.classes.length ? ` class="${b.classes.join(' ')}"` : '';
        html.push(`<p${pcls}>${inline(b.text, this.links)}</p>`);
        md.push(b.text);
      } else if (b.type === 'list') {
        const tag = b.ordered ? 'ol' : 'ul';
        html.push(`<${tag}>${b.items.map(t => `<li>${inline(t, this.links)}</li>`).join('')}</${tag}>`);
        md.push(b.items.map((t, k) => (b.ordered ? `${k + 1}. ` : '- ') + t).join('\n'));
      } else if (b.type === 'table') {
        const head = b.head.map(c => `<th>${inline(c, this.links)}</th>`).join('');
        const rows = b.rows.map(r => `<tr>${r.map(c => `<td>${inline(c, this.links)}</td>`).join('')}</tr>`).join('');
        const thead = b.head.some(c => c) ? `<thead><tr>${head}</tr></thead>` : '';
        const cls = ['ref', thead ? '' : 'pairs', b.rows.length <= 8 ? 'short' : ''].filter(Boolean).join(' ');
        html.push(`<table class="${cls}">${thead}<tbody>${rows}</tbody></table>`);
        md.push(['| ' + b.head.join(' | ') + ' |', '|' + b.head.map(() => '---').join('|') + '|',
          ...b.rows.map(r => '| ' + r.map(c => inCodeEscape(c)).join(' | ') + ' |')].join('\n'));
      } else if (b.type === 'fence') {
        const f = this.fence(b, where);
        html.push(f.html);
        md.push(f.md);
      }
    }
    if (!title) throw new Error(`${file}: a chapter needs a # heading`);
    return { file, title, id, html: html.join('\n'), md: md.join('\n\n'), toc };
  }

  checkLinks() {
    for (const href of this.links) {
      if (href.startsWith('#')) {
        if (!this.ids.has(href.slice(1))) this.fail('link', `no target for ${href}`);
      } else if (!/^https?:\/\//.test(href)) {
        this.fail('link', `use #id or a web address, not ${href}`);
      }
    }
  }
}

// In a Markdown table cell, | must be written \| (in code too).
function inCodeEscape(cell) {
  return cell.replace(/\|/g, '\\|');
}

// One mot on a bass staff. Step 0 is C3, in C major. Rests leave a gap.
function staffSvg(pips) {
  const gap = 6, left = 38, each = 26;
  const pos = pips.map(p => p[2] ? null : p[0] + 3); // half spaces above G2
  const known = pos.filter(p => p != null);
  const top = Math.max(8, ...known), bottom = Math.min(0, ...known);
  const y0 = (top - 0) * gap / 2 + 14;          // y of the bottom line
  const width = left + each * pips.length + 10;
  const height = y0 + (0 - bottom) * gap / 2 + 14;
  const parts = [];
  for (let k = 0; k < 5; k++) parts.push(`<line x1="0" x2="${width}" y1="${y0 - k * gap}" y2="${y0 - k * gap}"/>`);
  parts.push(`<text x="2" y="${y0 - 1}" class="clef">\u{1D122}</text>`);
  pos.forEach((p, i) => {
    if (p == null) return;
    const x = left + each * i + 8, y = y0 - p * gap / 2;
    for (let l = -2; l >= p; l -= 2) parts.push(`<line x1="${x - 7}" x2="${x + 7}" y1="${y0 - l * gap / 2}" y2="${y0 - l * gap / 2}"/>`);
    for (let l = 10; l <= p; l += 2) parts.push(`<line x1="${x - 7}" x2="${x + 7}" y1="${y0 - l * gap / 2}" y2="${y0 - l * gap / 2}"/>`);
    parts.push(`<ellipse cx="${x}" cy="${y}" rx="3.8" ry="2.6" transform="rotate(-20 ${x} ${y})"/>`);
    const up = p < 4;
    parts.push(up ? `<line x1="${x + 3.4}" x2="${x + 3.4}" y1="${y - 1}" y2="${y - 19}" class="stem"/>`
      : `<line x1="${x - 3.4}" x2="${x - 3.4}" y1="${y + 1}" y2="${y + 19}" class="stem"/>`);
  });
  return `<svg class="staff" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${parts.join('')}</svg>`;
}

function chapterFiles() {
  return fs.readFileSync(path.join(SRC, 'chapters.txt'), 'utf8').split('\n')
    .map(l => l.replace(/#.*/, '').trim()).filter(Boolean);
}

function inlineScript(file) {
  return fs.readFileSync(file, 'utf8').replace(/<\/script/gi, '<\\/script');
}

function distVersion() {
  const head = fs.readFileSync(path.join(ROOT, 'dist', 'crux.cjs'), 'utf8').slice(0, 400);
  const m = /Version:\s+(\S+)/.exec(head);
  return m ? m[1] : '?';
}

function page({ title, chapters, toc, card = false }) {
  const css = fs.readFileSync(path.join(HERE, 'page.css'), 'utf8');
  const shared = fs.readFileSync(path.join(HERE, 'shared.js'), 'utf8').replace(/^export /gm, '');
  const nav = toc.length ? `<nav class="toc"><div class="toc-title">Contents</div><ol>${toc.map(t =>
    `<li class="l${t.level}"><a href="#${t.id}">${escapeHtml(t.text)}</a></li>`).join('')}</ol></nav>` : '';
  // The live examples: the playground and the scripts it needs. The card
  // has no examples, so it gets none of this.
  const live = card ? '' : `<div id="playground" hidden>
  <div class="pg-bar"><strong>Try it</strong> <span class="pg-hint">Edit, then Run (Cmd-Return). Play uses C major from C4 and ignores keys.</span>
    <button type="button" data-act="run">Run</button><button type="button" data-act="play">Play</button><button type="button" data-act="stop">Stop</button><button type="button" data-act="close" aria-label="Close">×</button></div>
  <textarea spellcheck="false" aria-label="Crux program"></textarea>
  <div class="pg-out"></div>
</div>
<script>window.CRUX_LIBRARIES = ${JSON.stringify(Object.fromEntries(libraries())).replace(/<\//g, '<\\/')};</script>
<script>${inlineScript(path.join(ROOT, 'node_modules', 'ohm-js', 'dist', 'ohm.min.js'))}</script>
<script>${inlineScript(path.join(ROOT, 'dist', 'crux.cjs'))}</script>
<script>${shared}</script>
<script>${inlineScript(path.join(HERE, 'client.js'))}</script>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="crux-version" content="${VERSION}">
<title>${escapeHtml(title)} ${VERSION}</title>
<style>
${css}
</style>
</head>
<body class="${card ? 'card' : 'manual'}">
<header class="top"><span class="crux">CRUX</span> <span class="what">${card ? 'QUICK REFERENCE' : 'REFERENCE MANUAL'}</span> <span class="ver">VERSION ${VERSION}</span></header>
<div class="layout">
${nav}
<main>
${chapters.map(c => `<section class="chapter" id="ch-${c.id}">\n${c.html}\n</section>`).join('\n')}
</main>
</div>
${live}
</body>
</html>
`;
}

export function buildManual() {
  const b = new Build();
  const chapters = chapterFiles().map(f => b.chapter(f));
  b.checkLinks();
  const toc = chapters.flatMap(c => c.toc);
  const html = page({ title: 'Crux Reference Manual', chapters, toc });
  const quick = chapters.filter(c => c.file === 'quick-reference.md');
  const cardHtml = page({ title: 'Crux Quick Reference', chapters: quick, toc: [], card: true });
  const md = [`# Crux Reference Manual\n\nVersion ${VERSION}. Built from docs/manual/ by tools/manual/build.mjs. ` +
    'The outputs (// =>, // ->) are what Crux gives with the run seed s1.',
    ...chapters.map(c => c.md)].join('\n\n') + '\n';
  return { errors: b.errors, examples: b.examples, chapters, html, cardHtml, md };
}

async function printPdf(htmlFile, pdfFile, label, { card = false } = {}) {
  let pw;
  try {
    pw = await import('playwright');
  } catch {
    throw new Error('--pdf needs Playwright. It is a dependency of disrupterbox: run npm install in the repo root.');
  }
  let browser;
  try {
    browser = await pw.chromium.launch();
  } catch {
    browser = await pw.chromium.launch({ channel: 'chrome' });
  }
  try {
    const p = await browser.newPage();
    await p.goto(pathToFileURL(htmlFile).href, { waitUntil: 'load' });
    await p.emulateMedia({ media: 'print' });
    const font = 'font: bold 8.5px Arial, Helvetica, sans-serif; color: #202324;';
    await p.pdf({
      path: pdfFile,
      format: 'Letter',
      scale: card ? 0.86 : 1,
      printBackground: true,
      displayHeaderFooter: true,
      margin: card ? { top: '0.7in', bottom: '0.4in', left: '0.6in', right: '0.6in' }
        : { top: '0.85in', bottom: '0.7in', left: '0.6in', right: '0.6in' },
      headerTemplate: `<div style="box-sizing: border-box; width: 100%; padding: 0 0.6in; ${font}">` +
        '<div style="display: flex; justify-content: space-between; align-items: baseline; border-bottom: 0.5px solid #a9aca9; padding-bottom: 5px;">' +
        `<span><span style="font-size: 11px">CRUX</span>&nbsp;&nbsp;&nbsp;${label}&nbsp;&nbsp;&nbsp;<span style="color: #737573; font-size: 7px">VERSION ${VERSION}</span></span>` +
        '<span style="font: 10px Georgia, serif"><span class="pageNumber"></span></span></div></div>',
      footerTemplate: '<div></div>',
    });
  } finally {
    await browser.close();
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const result = buildManual();
  if (result.errors.length) {
    console.error(result.errors.join('\n'));
    process.exit(1);
  }
  const dv = distVersion();
  if (dv !== VERSION) console.warn(`warning: dist/crux.cjs is ${dv}, package.json is ${VERSION}. The live examples use dist/: run npm run build.`);
  const mdFile = path.join(OUT, 'crux-manual.md');
  if (args.has('--check')) {
    const old = fs.existsSync(mdFile) ? fs.readFileSync(mdFile, 'utf8') : '';
    if (old !== result.md) {
      console.error('docs/manual/build/crux-manual.md is out of date: run node tools/manual/build.mjs');
      process.exit(1);
    }
    console.log(`manual ok: ${result.chapters.length} chapters, ${result.examples} examples`);
    return;
  }
  fs.mkdirSync(OUT, { recursive: true });
  const htmlFile = path.join(OUT, 'crux-manual.html');
  const cardFile = path.join(OUT, 'crux-quick-reference.html');
  fs.writeFileSync(htmlFile, result.html);
  fs.writeFileSync(cardFile, result.cardHtml);
  fs.writeFileSync(mdFile, result.md);
  console.log(`wrote docs/manual/build/: ${result.chapters.length} chapters, ${result.examples} examples, version ${VERSION}`);
  if (args.has('--pdf')) {
    await printPdf(htmlFile, path.join(ROOT, 'docs', 'Crux Reference Manual.pdf'), 'REFERENCE MANUAL');
    await printPdf(cardFile, path.join(ROOT, 'docs', 'Crux Quick Reference.pdf'), 'QUICK REFERENCE', { card: true });
    console.log('wrote docs/Crux Reference Manual.pdf and docs/Crux Quick Reference.pdf');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(e => { console.error(e.message); process.exit(1); });
}
