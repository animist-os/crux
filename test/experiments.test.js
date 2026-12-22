import test from 'node:test';
import assert from 'node:assert/strict';
import '../src/index.js';
import '../src/experiments.js';

const golden = globalThis.golden;

test('random programs are 13.0 Crux: ranges with ..., no deprecation warning', () => {
  let ranges = 0;
  for (let i = 0; i < 300; i++) {
    const text = golden.generateRandomCruxString();
    assert.ok(!text.includes('->'), text);
    // 15.8: no .j and no negative timescale; a rhythm is a rhythm mot.
    assert.ok(!/\.j\b|\| -1/.test(text), text);
    if (text.includes('...')) ranges++;
    const r = golden.crux_interp(text);
    assert.deepEqual(r.warnings.filter(w => w.kind === 'deprecated-operator'), [], text);
  }
  assert.ok(ranges > 0);
});
