import './src/index.js';
const g = globalThis.golden;
const cases = [
 'm = 4\nn = 2\n[m:3, n]',
 'm = [4]\n[0, 1] * m',
 'm = [4]\n[0, 1], m',
 'm = [4]\nA = [0, 1]\nA m',
 'm = [4]\nA = [0, 1]\nA . m',
 'm = [4]\n[0, m, 1]',
 'm = [1, 2]\nm ^ 2',
 's = [4]\n[0, 1] * s', 'l = [4]\n[0, 1], l', 'f = [4]\n[0, f]',
 'd = [4]\n[0, 1] * d', 'd = [4]\n[0, 1], d', 't = [4]\n[0, 1] * t', 'p = [1]\n[0, 1] * p','p = [1]\n[0, 1] p p', 'z = [1]\n[0, 1], z', 'k = [1]\n[0, 1] * k', 'a = [1]\n[0,1] * a','a = [1]\n[0,1] @ [@0 a]',
 'r = [5]\n[0, r]', 'r = [5]\n[0], r',
 'count = [3]\n[0] * count', 'A=[0,1]\ncount = [3]\nA . count',
];
for (const c of cases) { let out; try { out = g.crux_interp(c).sections.map(String).join(' ! '); } catch (e) { out = 'ERR ' + String(e.message).slice(0,110); } console.log(JSON.stringify(c), '=>', out); }
