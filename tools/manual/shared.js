// Helpers for the manual that the build and the page both use. The build
// imports this file. The page gets the same text inlined, with each
// "export " removed, so keep it free of imports and of Node APIs.

// A timescale as the manual writes it: 2, /2, 3/2.
export function frac(x) {
  if (!Number.isFinite(x)) return String(x);
  const sign = x < 0 ? -1 : 1;
  const a = Math.abs(x);
  let n = Math.round(a), d = 1, err = Math.abs(a - n);
  for (let k = 2; k <= 64 && err > 1e-9; k++) {
    const m = Math.round(a * k);
    const e = Math.abs(a - m / k);
    if (e < err - 1e-12) { n = m; d = k; err = e; }
  }
  n *= sign;
  if (d === 1) return String(n);
  if (n === 1) return '/' + d;
  if (n === -1) return '-/' + d;
  return n + '/' + d;
}

// Crux prints a timescale such as 2/3 as 0.666667: write it as a fraction.
export function fractions(text) {
  return text.replace(/\| (-?\d*\.\d+)/g, (_, v) => '| ' + frac(parseFloat(v)));
}

// A duration in a table of durations: 1, ½, 1/3.
export function half(x) {
  const f = frac(Math.abs(x));
  return { '/2': '½', '/4': '¼' }[f] || (f.startsWith('/') ? '1' + f : f);
}

// The voices of a run: the text Crux prints, and the pips as
// [step, timeScale, rest, diad steps or null].
export function voicesOf(result) {
  return result.sections.map(s => ({
    text: fractions(String(s)),
    pips: s.values.map(v => [v.step, v.timeScale, v.tag === 'r',
      v.diad ? v.diad.map(d => d.step ?? d) : null]),
  }));
}

export function voicesText(voices) {
  return voices.map(v => v.text).join(' / ');
}

// Run a program with the Crux in `golden`, the run seed s1, and the given
// libraries (a Map from name to text). Returns { voices } or { error }.
export function runCrux(golden, source, libraries) {
  golden.CRUX_SEED = 's1';
  try {
    const seedEnv = golden.crux_has_imports && golden.crux_has_imports(source)
      ? golden.crux_imports(source, libraries) : undefined;
    return { voices: voicesOf(golden.crux_interp(source, seedEnv)) };
  } catch (e) {
    return { error: String(e && e.message || e) };
  }
}

// A compact piano roll as SVG: a bar per note, rests are gaps. All voices
// are drawn on one roll.
export function rollSvg(voices, { width = 150, unit = 12, step = 2.4, bar = 3 } = {}) {
  const notes = [];
  let total = 0;
  voices.forEach((voice, vi) => {
    let t = 0;
    for (const [s, ts, rest, diad] of voice.pips) {
      const w = Math.abs(ts);
      if (!rest) for (const k of [s, ...(diad || [])]) notes.push([vi, k, t, w]);
      t += w;
    }
    total = Math.max(total, t);
  });
  if (!notes.length || !(total > 0) || !Number.isFinite(total)) return '';
  const u = Math.min(unit, width / total);
  const steps = notes.map(n => n[1]);
  const lo = Math.min(...steps), hi = Math.max(...steps);
  const h = (hi - lo) * step + bar + 2;
  const rects = notes.map(([vi, k, t, w]) =>
    `<rect class="v${vi % 4}" x="${(t * u).toFixed(2)}" y="${((hi - k) * step + 1).toFixed(2)}" ` +
    `width="${Math.max(w * u - 0.9, 0.8).toFixed(2)}" height="${bar}"/>`).join('');
  return `<svg class="roll" width="${(total * u).toFixed(1)}" height="${h.toFixed(1)}" ` +
    `viewBox="0 0 ${(total * u).toFixed(1)} ${h.toFixed(1)}" aria-hidden="true">${rects}</svg>`;
}

export function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
