// node gen.cjs <bundle> <out.json>: small generated programs, old bundle against new.
const fs = require('fs'), path = require('path');
require(path.resolve(process.argv[2]));
const g = globalThis.golden;
const names = ['A', 'B', 'x', 'r', 'rr', 'r_x', 'r2', 'rx', 'a_b', 'a2', 'd2x', 'dd', 'k_1', 'key', 'p_q', 'pick', 't_x', 'tie', 'z_9', 'zz', 's_x', 'f_x', 'j_x', 'jam', 'l_x', 'lens', 'm_x', 'mm', '_x', '__globalPlaceholder__', 'count', 'win', 'nb', 'I', 'c'];
const bins = ['*', '^', '.', '.*', '.^', '~', '.~', '@', '>', 'p', 'z', '.,', '.t', '.j', '||', 'k', 'd', 'j', 'l', 's', 'f', 'm', '.s', '.l', '.d', '.m', '->', '.->'];
const posts = ['t', 'd', 'd 2', 'd 1/2', 'a', 'a 2', '/', '...', '..', ': 2', ': | 4', ': %', '\\ 1', 's', 's 2'];
const T = [];
for (const N of names) {
  T.push(`${N} = [1, 2]\n${N}`, `${N} = [1, 2]\n[${N}]`, `${N} = 3\n[${N} * 2]`, `${N} = 3\n[${N} - 1, ${N}]`, `${N} = 3\n[0...${N}]`, `${N} = 3\n[0..${N} - 1]`,
    `${N} = 3\n[${N} | 2]`, `${N} = 3\n[{${N}, 1}]`, `${N} = 3\n[${N} & 2]`, `${N} = 3\n[2 & ${N}]`, `${N} = [1]\n[0, 1] @ [@0 ${N}]`, `${N} = [1]\n[0, 1] @ [@0 ${N} * 2]`,
    `${N} = [1]\n[0, 1] @ [@0 * ${N}]`, `${N} = [1]\n[0, 1] @ [@0 ${N} * [2]]`, `${N} = [1]\n${N} z ${N}`, `${N} = [1]\n${N}, ${N}`, `${N} = [1]\n${N}[1]`, `${N} = [1]\n[1]${N}`,
    `${N} = [1]\n${N} ${N}`, `${N} = [1]\n[1] ${N} 2`, `${N} = [1, 2]\n[${N}.count]`, `${N} = [1, 2]\n[0...${N}.indexes]`, `${N} := [1]\n${N} * [0, 2]`, `${N} ?= [{0, 1}]\n${N}, ${N}`,
    `${N} = _ * [2]\n[1]\n_ p [0], ${N}`, `${N} = _ * [2]\n[1]\n${N}`, `${N} = [_.count]\n[4, 5]\n_, ${N}`, `${N} = [1]\n${N} = ${N} * [0, 1]\n${N}`, `${N} = [[_.count | 0]/]\n[4]\n_ , ${N}`);
  for (const op of bins) T.push(`${N} = [1, 2]\n${N} ${op} [0, 1]`, `${N} = [0, 1]\n[1, 2] ${op} ${N}`, `${N} = [1]\n${N}${op}[1]`);
  for (const op of posts) T.push(`${N} = [1, 2]\n${N} ${op}`, `${N} = [1, 2]\n[3] * ${N} ${op}`);
}
T.push('_ * [0, 7]', '[1]\n_ * [0, 7]', 'w = _ * [2]\n[1]\n_ p [0], w', '[1]\n% * [0]', '%.duration = 4\n[1]\n% * [0, 2]', '%.duration = 4\n[1]\n% : %', '[1]\n%.duration',
  '[1]\n% * [0]\n_ * [1]', 'w = _\n[1]\n% * w', 'A = % * [3, 0]', 'wl = _.count\nn = [wl - 1]\n[1, 2]\n_ p [n]', 'h := _\n[1, 2]\n_, h', 'keep = _\n[1, 2, 3]\n_ @ [@1 keep]',
  '[4]\nxx = [[_.count | 0]/]', '__globalPlaceholder__ = [5, 6]\nnn = __globalPlaceholder__.count', '[1]\n!\n[2]\n!2\n_ * [1]', '[1]\nA = [2]', 'A = [1]\n[2]\nA = _ * [3]',
  '[{0, 1}$, {0, 1}$beef, {0,1} $, {0, 1}?x]', '[0 | 2] p [0]', '[1 | 2] madeup', '[1] : 2 madeup', '[1, 2] * [0, 1] z [5]', 'A = [3]\n[A * 2, A * [2]]', '[1] *', 'The parser reads the file');
for (const C of ['{0, 1}', '{0...9}', '{0 | 2, 1}', '{P, Q}', '{1, 2, 3}'])
  for (const S of ['$', '$beef', ' $', ' $beef', '$x1', '  $', '?z'])
    for (const ctx of ['[X]', '[X, {0...99}?z]', '[0] : X', '[0 | X]', 'X', 'A = [X]\nA, A', 'A ?= [X]\nA, A', '[X] * [0, 1]', '[X, {0...99}$q]', '[0, 1, 2] @ [@1 X]'])
      T.push('P = [0]\nQ = [5]\n' + ctx.replace('X', C + S));
for (const K of ['k = _', 'k = _.count', 'k = _ * [2]', 'k = [1]', 'k := _', 'k ?= _ p [0]'])
  for (const E of ['@0 k', '@0...1 k', '@-1 k', '@0 k * [2]', '@0 k, @1 k', '@0 [k]', '@0 k * 2'])
    T.push(`${K}\n[1, 2, 3]\n_ @ [${E}]`, `${K}\n[1, 2, 3] @ [${E}]`, `${K}\n[1, 2, 3]\n_ @ [${E}], [{0...9}?s]`);
const preludes = ['starts = [0..._.count - 3]', 'A = [7]', 'A := [7]', 'nb = _ * [0, 1, 0]', 'alias = [1]\nbase = _\nalias = base'];
const ser = v => JSON.stringify(v, (k, x) => (typeof x === 'function' || k === 'origin') ? undefined : x);
const call = f => { try { return ser(f()); } catch (e) { return 'ERR ' + String(e && e.message); } };
if (process.env.DUMP) fs.writeFileSync(process.env.DUMP, JSON.stringify(T));
const MAP = process.argv[4] ? JSON.parse(fs.readFileSync(process.argv[4], 'utf8')) : null;
const out = {};
T.forEach((orig, i) => {
  const src = MAP && MAP[orig] !== undefined ? MAP[orig] : orig;
  g.CRUX_SEED = 1;
  out[`p${i} ${orig}`] = {
    run: call(() => { const r = g.crux_interp(src); return [r.sections.map(s => s.values), r.warnings, r.section_ranges]; }),
    ts: call(() => g.findAllTimescaleIndices(src)), des: call(() => g.CruxDesugarRepeats(src)), warn: call(() => g.CruxWarnings(src)),
    ranges: call(() => g.CruxSectionRanges(src)), pips: call(() => g.findAllPipsWithPositions(src)), info: call(() => g.CruxProgramInfo(src)),
    depths: call(() => g.computeMotDepthsFromRoot(src)), env: call(() => [...g.crux_env(src).keys()]),
  };
  for (const [j, pre] of preludes.entries()) {
    if (i % 7 !== 0 && !/starts|nb|alias|A\b/.test(src)) continue;
    out[`p${i} seed${j} ${orig}`] = { run: call(() => { const env = g.crux_env(pre); const r = g.crux_interp(src, env); return r.sections.map(s => s.values); }) };
  }
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
console.log('programs', T.length, 'keys', Object.keys(out).length);
