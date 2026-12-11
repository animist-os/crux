const fs = require('fs');
const a = JSON.parse(fs.readFileSync(process.argv[2])), b = JSON.parse(fs.readFileSync(process.argv[3]));
let same = 0, diff = 0, errSame = 0; const list = [];
for (const k of Object.keys(a)) {
  const x = a[k], y = b[k];
  if (JSON.stringify(x) === JSON.stringify(y)) { same++; if (x.error) errSame++; }
  else { diff++; list.push([k, x.error || '(ok)', y ? (y.error || '(ok)') : '(missing)']); }
}
console.log({ runs: Object.keys(a).length, same, diff, sameErrors: errSame });
for (const l of list.slice(0, 40)) console.log(JSON.stringify(l));
