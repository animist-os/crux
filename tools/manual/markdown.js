// A small Markdown reader for the manual. It reads only what the manual
// uses: headings (#, ##, ###, with {#id} and {.class} at the end),
// paragraphs, lists (- and 1.), tables, fenced code, and inline `code`,
// **bold** and [links](#target). There is no italic: * is a Crux operator.
// | inside backticks does not split a table cell.
import { escapeHtml } from './shared.js';

// Blocks: { type: 'heading', level, text, id, classes, line }
//         { type: 'para', text, classes, line }
//         { type: 'list', ordered, items: [text], line }
//         { type: 'table', head: [cell], rows: [[cell]], line }
//         { type: 'fence', info, body, line }
export function parseBlocks(source, file = '') {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let i = 0;
  const isStart = l => /^(#{1,3} |```|\||- |\d+\. )/.test(l);
  while (i < lines.length) {
    const line = lines[i];
    const at = i + 1;
    if (!line.trim()) { i++; continue; }
    if (line.startsWith('```')) {
      const info = line.slice(3).trim();
      const body = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) body.push(lines[i++]);
      if (i >= lines.length) throw new Error(`${file}:${at}: a code fence is not closed`);
      i++;
      blocks.push({ type: 'fence', info, body: body.join('\n'), line: at });
      continue;
    }
    const h = /^(#{1,3}) (.*)$/.exec(line);
    if (h) {
      let text = h[2].trim(), id = null;
      const classes = [];
      let m;
      while ((m = /\s*\{([#.])([\w-]+)\}$/.exec(text))) {
        if (m[1] === '#') id = m[2]; else classes.push(m[2]);
        text = text.slice(0, m.index).trim();
      }
      blocks.push({ type: 'heading', level: h[1].length, text, id, classes, line: at });
      i++;
      continue;
    }
    if (line.startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|?\s*$/.test(lines[i + 1])) {
      const head = cells(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].startsWith('|')) rows.push(cells(lines[i++]));
      blocks.push({ type: 'table', head, rows, line: at });
      continue;
    }
    const li = /^(- |\d+\. )/.exec(line);
    if (li) {
      const ordered = li[1] !== '- ';
      const items = [];
      while (i < lines.length && /^(- |\d+\. )/.test(lines[i])) {
        let text = lines[i].replace(/^(- |\d+\. )/, '');
        i++;
        while (i < lines.length && /^ {2,}\S/.test(lines[i])) text += ' ' + lines[i++].trim();
        items.push(text);
      }
      blocks.push({ type: 'list', ordered, items, line: at });
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() && !(para.length && isStart(lines[i]))) para.push(lines[i++].trim());
    // A paragraph can end with {.class}, as a heading can: {.new-page}.
    let text = para.join(' ');
    const classes = [];
    let pm;
    while ((pm = /\s*\{\.([\w-]+)\}$/.exec(text))) { classes.push(pm[1]); text = text.slice(0, pm.index).trim(); }
    blocks.push({ type: 'para', text, classes, line: at });
  }
  return blocks;
}

// Split a table row on |, but not on | inside backticks or after a \.
function cells(line) {
  const out = [];
  let cell = '', code = false;
  const s = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '\\' && s[k + 1] === '|') { cell += '|'; k++; continue; }
    if (c === '`') code = !code;
    if (c === '|' && !code) { out.push(cell.trim()); cell = ''; continue; }
    cell += c;
  }
  out.push(cell.trim());
  return out;
}

// Inline Markdown to HTML. links: an array to which every href is added.
export function inline(text, links = []) {
  return text.split(/(`[^`]*`)/).map(part => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return '<code>' + escapeHtml(part.slice(1, -1)) + '</code>';
    }
    let html = escapeHtml(part);
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
      links.push(href);
      return `<a href="${href}">${label}</a>`;
    });
    return html;
  }).join('');
}

// The text of inline Markdown, without marks: for ids and the contents.
export function plain(text) {
  return text.replace(/`([^`]*)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
}

export function slug(text) {
  return plain(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
}
