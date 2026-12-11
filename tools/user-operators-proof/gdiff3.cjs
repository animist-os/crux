// PR 3 compare: a program may change only if it was an error before.
const fs = require('fs');
const a = JSON.parse(fs.readFileSync(process.argv[2])), b = JSON.parse(fs.readFileSync(process.argv[3]));
let checks = 0, same = 0; const okChange = new Map(), bad = new Map();
for (const k of Object.keys(a)) for (const f of Object.keys(a[k])) {
  checks++;
  const x = a[k][f], y = (b[k] || {})[f];
  if (x === y) { same++; continue; }
  const prog = k.replace(/^p\d+ /, '');
  const runBefore = a[k].run; const wasErr = typeof runBefore === 'string' && runBefore.startsWith('ERR');
  const m = wasErr ? okChange : bad;
  if (!m.has(prog)) m.set(prog, []);
  m.get(prog).push([f, x.slice(0, 150), String(y).slice(0, 150)]);
}
console.log({ checks, same, programsErrorBeforeChanged: okChange.size, programsThatRanChanged: bad.size });
console.log('--- ran before, changed:');
for (const [p, l] of [...bad].slice(0, 30)) console.log(JSON.stringify(p), JSON.stringify(l[0]));
console.log('--- error before, changed (examples):');
for (const [p, l] of [...okChange].slice(0, 12)) console.log(JSON.stringify(p), JSON.stringify(l[0]));
