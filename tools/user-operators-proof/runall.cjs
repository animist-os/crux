// node runall.cjs <bundle> <out.json>
const fs = require('fs'), path = require('path');
const R = process.env.HOME + '/mnt/disrupterbox/crux';
const G = require(path.resolve(process.argv[2]));
const golden = globalThis.golden;
const progs = [];
const walk = d => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) { if (!['node_modules', '.git'].includes(f.name)) walk(p); } else if (f.name.endsWith('.crux')) progs.push([path.relative(R, p), fs.readFileSync(p, 'utf8')]); } };
walk(R);
if (process.env.ONLY) { const keep = new Set(require('fs').readFileSync(process.env.ONLY, 'utf8').split('\n').filter(Boolean)); for (let i = progs.length - 1; i >= 0; i--) if (!keep.has(progs[i][0])) progs.splice(i, 1); }
const lib = JSON.parse(fs.readFileSync(R + '/test/fixtures/library-steps-fold-lens.json', 'utf8'));
for (const r of lib.rows) progs.push(['library:' + r.id, r.program]);
const ser = v => JSON.stringify(v, (k, x) => (typeof x === 'function' || k === 'origin') ? undefined : x);
const out = {};
for (const [name, src] of progs) {
  for (const seed of (process.env.SEEDS ? process.env.SEEDS.split(',') : [1, 7, 4242, 'beef'])) {
    golden.CRUX_SEED = seed;
    let res;
    try {
      const r = golden.crux_interp(src);
      res = { sections: ser(r.sections.map(s => s.values)), warnings: ser(r.warnings), ranges: ser(r.section_ranges) };
    } catch (e) { res = { error: String(e && e.message) }; }
    out[name + '#' + seed] = res;
  }
}
fs.writeFileSync(process.argv[3], JSON.stringify(out));
const vals = Object.values(out);
console.log('programs', progs.length, 'runs', vals.length, 'errors', vals.filter(v => v.error).length);
