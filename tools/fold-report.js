#!/usr/bin/env node
// Fold report: a text dump of the fold model for one program.
//
//   node tools/fold-report.js program.crux [--tree-depth N] [--min-length N] [--json]
//
// Prints, for each stop, the shapes and note positions that are left; the
// dictionary (one entry per distinct shape, with its count); the residue
// (shapes with no definition that occur once); the repeats and near-misses
// found at stops 6 and 7; the themes left at stop 8 with the notes each
// explains; the ladder of `// #core` (as written, or derived from the core
// with the definitions around it); the stops after 8: the focus levels of
// the ladder (stops 9 and on: shapes, then the core and the notes stacked on
// it, and the notes hidden at each) or, without `#core`, the cells the themes
// are made of (stop 9); a summary of the instance tree; and the numbers from
// tools/reduction-score.js. The stop table has every stop of the model; the
// stops a host's slider does not show (model.shown) are marked. With
// `#core`, a tiers line gives the shares that Golden's strip and mot view
// give (src/fold/tiers.js): the levels as written, none derived. See
// docs/crux-agent-guide.md.
import { readCruxFile } from '../src/files.js';
import { parseArgs } from 'node:util';
import { foldModel } from '../src/fold/model.js';
import { programTiers } from '../src/fold/tiers.js';
import { reductionMetrics } from '../src/fold/metrics.js';
import { reductionScore } from './reduction-score.js';

// The value of the last `// #name value` line, or null. Crux does not read
// comments, so this tool reads `#theme` and `#core` itself, as a host does.
function directive(code, name) {
  let value = null;
  for (const line of code.split('\n')) {
    const m = /^\s*\/\/\s*#(\w+)\s+(.+?)\s*$/.exec(line);
    if (m && m[1] === name) value = m[2];
  }
  return value;
}

export function foldReport(code, { treeDepth = 3, minLength, seedEnv } = {}) {
  const trace = globalThis.golden.crux_trace(code, { seedEnv });
  const theme = directive(code, 'theme');
  const core = directive(code, 'core');
  const m = foldModel(trace, {
    minLength,
    ...(theme ? { themes: theme.split(/[\s,]+/).filter(Boolean) } : {}),
    ...(core ? { core } : {}),
  });
  const c = m.counts;
  const lines = [];
  lines.push(`notes ${c.notes}, pips written ${c.pipsWritten}, leverage ${c.leverage.toFixed(2)} notes per pip` +
    (c.edited ? `, edited ${c.edited}` : ''));
  lines.push('', 'stop                               shapes  positions');
  m.stops.map((name, s) => `${s} ${name}`).forEach((name, s) => {
    lines.push(`  ${name.padEnd(33)}${String(c.shapes[s]).padStart(6)}  ${String(c.positions[s]).padStart(9)}` +
      (m.shown.includes(s) ? '' : '  (not shown)'));
  });
  lines.push(`  shown on the slider: ${m.shown.join(' ')}`);
  const lad = m.inward.ladder;
  if (lad) {
    lines.push(`  ladder: ${lad.line} (${lad.derived ? 'derived from the core; write this line as #core to change it' : 'as written'})`);
    if (lad.derived) {
      lines.push('  definitions around the core (share: core and attached notes of the notes through it):');
      for (const a of lad.ancestors) {
        lines.push(`    ${String(a.name).padEnd(12)} share ${a.share.toFixed(2)}  ${a.real ? 'real   ' : 'wrapper'}` +
          (a.height != null ? `  height ${a.height}` : a.real ? '  not a level (share below 1/2)' : '  not a level'));
      }
    }
  }
  const tiers = programTiers(code, { core, seedEnv });
  if (tiers) {
    const pc = k => Math.round(100 * k / Math.max(1, tiers.notes));
    const lv = tiers.core.levels.flat();
    const rest = tiers.restRoots.slice(0, 8).map((r, i) => `${r} ${tiers.restCounts[i]}`).join(', ') + (tiers.restRoots.length > 8 ? ', ...' : '');
    lines.push(`  tiers (#core as written): ${pc(tiers.via + tiers.levelVia)}% through the core ${tiers.core.names.join(' ')}` +
      (lv.length ? ` or the levels ${lv.join(' ')}, ${pc(tiers.levelAll)}% through the levels` : '') +
      `, ${pc(tiers.own)}% its own pips` + (tiers.rest ? `, ${pc(tiers.rest)}% elsewhere: ${rest}` : ''));
    if (tiers.core.missing.length) lines.push(`  #core: no definition ${tiers.core.missing.join(' ')}`);
  }
  lines.push('', 'dictionary (source order)');
  for (const e of m.dictionary) {
    if (e.residue) continue;
    lines.push(`  ${String(e.id).padEnd(12)} x${String(e.count).padEnd(4)} ${e.pips} pips`);
  }
  const residue = m.dictionary.filter(e => e.residue);
  lines.push('', `stop 5 residue: ${residue.length} shapes, ${residue.reduce((n, e) => n + e.pips, 0)} pips`);
  const th = m.thematic;
  const steps = slots => '[' + slots.map(x => x.step).join(', ') + ']';
  lines.push('', `stop 6: repeats the program does not state (shortest ${th.minLength} notes)`);
  for (const g of th.found) {
    lines.push(`  ${g.id.padEnd(4)} ${g.length} notes x${g.count}  ` +
      g.occurrences.map(o => `${o.entry}${o.rep ? '*' : ''} ${steps(o.slots)}`).join(', '));
  }
  if (!th.found.length) lines.push('  none');
  const how = x => [x.mirror && 'mirror', x.reverse && 'reverse', x.transpose && `* ${x.transpose}`,
    x.stretch !== 1 && `|| ${+x.stretch.toFixed(3)}`].filter(Boolean).join(', ');
  const bends = list => list.map(b => `${b.step}${b.bent > 0 ? '+' : ''}${b.bent}`).join(' ');
  lines.push('', 'stop 7: near-misses (run -> theme cell; bent notes as step and bend)');
  for (const x of th.near) {
    lines.push(`  ${x.kind === 'edge' ? 'edge ' : ''}${x.from} ${steps(x.slots)} -> ${x.theme}${how(x) ? ' (' + how(x) + ')' : ''}, ` +
      `${x.bent} bent${x.bentNotes.length ? ': ' + bends(x.bentNotes) : ''}`);
  }
  if (!th.near.length) lines.push('  none');
  lines.push('', 'stop 7: themes onto themes');
  for (const f of th.themeFolds) {
    lines.push(`  ${f.from} [${f.steps.join(', ')}] -> ${f.onto} [${f.ontoSteps.join(', ')}]${how(f) ? ' (' + how(f) + ')' : ''}, ` +
      `${f.length} of ${f.of} notes, ${f.bent} bent${f.bentNotes.length ? ': ' + bends(f.bentNotes) : ''}` +
      (f.leftover.length ? `, left over [${f.leftover.join(', ')}]` : ''));
  }
  if (!th.themeFolds.length) lines.push('  none');
  lines.push('', 'stop 8: themes and the notes each explains (own run, then stacked cells)');
  for (const t of th.themes) {
    const att = t.attached.map(a => `${a.owner} ${a.notes}`).join(', ');
    lines.push(`  ${String(t.id).padEnd(8)} ${t.kind.padEnd(6)} ${String(t.positions).padStart(3)} positions ${String(t.notes).padStart(5)} notes` +
      (t.attachedNotes ? `  (${t.own} own, +${t.attachedNotes} attached: ${att})` : ''));
  }
  const rz = th.residue;
  lines.push(`  ${'residue'.padEnd(8)} ${''.padEnd(6)} ${String(rz.positions).padStart(3)} positions ${String(rz.notes).padStart(5)} notes` +
    (rz.cells.length ? `  (${rz.unexplained} not explained, cells with no theme: ${rz.cells.map(a => `${a.owner} ${a.notes}`).join(', ')})` : ''));
  const e = c.explained;
  m.inward.levels.forEach((L, i) => {
    const k = 9 + i;
    const inK = (id, f) => m.notes.filter(n => n.focus[i].unit === id && f(n)).length;
    if (L.kind === 'cells') {
      lines.push('', `stop ${k}: cells (entries the themes reach${m.inward.themed ? '' : '; no theme at stop 8, so all entries'}; no #core; bent: notes an edit moves off the cell; split: notes that \`@\` put in the place of one note)`);
      for (const u of L.units) {
        const bent = inK(u.id, n => n.cellBent && !n.split), split = inK(u.id, n => n.split);
        lines.push(`  ${String(u.id).padEnd(12)} ${u.kind === 'entry' ? ('x' + u.count).padEnd(5) : ''.padEnd(5)} ${String(u.positions).padStart(3)} positions ${String(u.notes).padStart(5)} notes` +
          (bent ? `, ${bent} bent` : '') + (split ? `, ${split} split` : ''));
      }
      lines.push(`  edited at the cell level: ${c.cellEdited} notes; bent: ${c.cellBent} notes; split: ${c.cellSplit} notes`);
      return;
    }
    const last = L.kind === 'core';
    lines.push('', `stop ${k}: ${last ? 'core' : 'shapes'} ${m.stops[k]}` +
      (L.missing.length ? ` (${last ? 'no definition' : 'no note'} for ${L.missing.join(' ')})` : '') +
      (L.cells && L.cells.length ? ` (cells: ${L.cells.join(' ')})` : '') +
      (last ? '; attached: notes the core\'s hosts write' : '') + '; hidden: notes in no named shape');
    for (const u of L.units) {
      let text = `  ${String(u.id).padEnd(12)} ${('x' + u.count).padEnd(5)} ${String(u.positions).padStart(3)} positions`;
      if (!last) text += ` ${String(u.notes).padStart(5)} notes`;
      else {
        const hosts = new Map();
        for (const n of m.notes) if (n.focus[i].unit === u.id && n.focus[i].kind === 'attached') hosts.set(n.focus[i].host, (hosts.get(n.focus[i].host) || 0) + 1);
        text += ` ${String(inK(u.id, n => n.focus[i].kind === 'core')).padStart(5)} notes` +
          `, ${inK(u.id, n => n.focus[i].kind === 'core' && n.cellBent && !n.split)} bent, ${inK(u.id, n => n.focus[i].kind === 'core' && n.split)} split` +
          `, +${u.attached || 0} attached${hosts.size ? ' (' + [...hosts].map(([h, j]) => `${h} ${j}`).join(', ') + ')' : ''}`;
      }
      lines.push(text);
    }
    lines.push(`  ${'hidden'.padEnd(12)} ${''.padEnd(5)} ${''.padStart(3)}           ${String(L.hidden).padStart(5)} notes`);
  });
  lines.push('', `explained: program ${e.program}, found repeats ${e.repeat}, near-misses ${e.near}, not explained ${e.none} (of ${c.notes} notes); ${c.attached} stacked as attachments`);
  lines.push('', `instance tree (to depth ${treeDepth})`);
  const walk = (node, depth) => {
    if (depth > treeDepth) return;
    if (node.kind !== 'op') {
      const label = node.kind === 'voice' ? `voice ${node.voice + 1}` : node.kind === 'ref' ? node.name : (node.edited ? 'edited' : 'literal');
      lines.push(`${'  '.repeat(depth + 1)}${label}  ${node.notes || 0} notes  t ${fmt(node.t0)}-${fmt(node.t1)}`);
      depth++;
    }
    let lits = 0;
    for (const ch of node.children) {
      if (ch.kind === 'lit' && depth > treeDepth - 1) { lits++; continue; }
      walk(ch, depth);
    }
    if (lits) lines.push(`${'  '.repeat(depth + 1)}(literal runs: ${lits})`);
  };
  m.instances.forEach(root => walk(root, 0));
  const r = reductionScore(code, seedEnv);
  const rm = reductionMetrics(trace, code, { seedEnv, core: core ?? undefined });
  const pc = k => Math.round(100 * k / Math.max(1, rm.notes));
  lines.push('', `reduction score: saving ${(100 * r.saving).toFixed(1)}%, leverage ${r.leverage.toFixed(2)} (${r.pips} pips, operator arguments included)`);
  const fidText = rm.struct ? `${Math.round(100 * rm.fidelity)}%` : '-';
  let mLine = `reduction metrics: ${pc(rm.struct)}% structural, ${pc(rm.small)}% transposed/rhythmic/pedal, ${pc(rm.rep)}% repeated, ${pc(rm.lit)}% literal · ${rm.shapes} shapes · depth ${rm.meanGen}/${rm.maxGen} · fidelity ${fidText}`;
  if (typeof rm.coreStruct === 'number') {
    const cfid = rm.coreStruct ? `${Math.round(100 * rm.coreFidelity)}%` : '-';
    mLine += ` (core: ${pc(rm.coreStruct)}% structural, ${pc(rm.coreSmall)}% small, ${rm.coreShapes} shapes, depth ${rm.coreMeanGen}/${rm.coreMaxGen}, fidelity ${cfid})`;
  }
  lines.push(mLine);
  return { text: lines.join('\n'), model: m, score: r, tiers, metrics: rm };
}

function fmt(x) {
  return Number.isInteger(x) ? String(x) : String(+x.toFixed(3));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { json: { type: 'boolean' }, 'tree-depth': { type: 'string' }, 'min-length': { type: 'string' } } });
  if (positionals.length !== 1) throw new Error('Usage: node tools/fold-report.js program.crux [--tree-depth N] [--min-length N] [--json]');
  const minLength = values['min-length'] != null ? Number(values['min-length']) : undefined;
  const { source, seedEnv } = readCruxFile(positionals[0]);
  const out = foldReport(source, { seedEnv, treeDepth: Number(values['tree-depth'] ?? 3), minLength });
  if (values.json) console.log(JSON.stringify({ counts: out.model.counts, dictionary: out.model.dictionary, thematic: out.model.thematic, score: out.score, tiers: out.tiers, metrics: out.metrics }, null, 1));
  else console.log(`${positionals[0]}\n${out.text}`);
}
