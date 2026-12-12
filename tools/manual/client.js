// The live examples of the manual page. Click an example to open it in the
// playground, edit it, run it with the Crux in dist/crux.cjs, and play it.
// The helpers (runCrux, rollSvg, escapeHtml) come from shared.js, inlined
// before this script.
(function () {
  const libs = new Map(Object.entries(window.CRUX_LIBRARIES || {}));
  const pg = document.getElementById('playground');
  if (!pg || !window.golden) return;
  const ta = pg.querySelector('textarea');
  const out = pg.querySelector('.pg-out');
  let last = null;

  function open(src) {
    pg.hidden = false;
    ta.value = src;
    run();
    ta.focus();
  }

  function run() {
    stop();
    last = runCrux(window.golden, ta.value, libs);
    if (last.error) {
      out.innerHTML = '<div class="error">' + escapeHtml(last.error) + '</div>';
      return;
    }
    const v = last.voices;
    out.innerHTML = '<div class="result"><div class="lines">' +
      v.map((x, k) => '<div>→ ' + (v.length > 1 ? 'voice ' + (k + 1) + ': ' : '') + escapeHtml(x.text) + '</div>').join('') +
      '</div>' + rollSvg(v, { width: Math.min(640, (out.clientWidth || 640) - 20), unit: 16, step: 3 }) + '</div>';
  }

  document.addEventListener('click', e => {
    if (e.target.closest('#playground') || e.target.closest('a')) return;
    const t = e.target.closest('figure.crux[data-src], tr[data-src]');
    if (!t || String(window.getSelection())) return;
    open(t.dataset.src);
  });
  pg.addEventListener('click', e => {
    const act = e.target.dataset && e.target.dataset.act;
    if (act === 'run') run();
    else if (act === 'play') { run(); play(); }
    else if (act === 'stop') stop();
    else if (act === 'close') { stop(); pg.hidden = true; }
  });
  ta.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') { e.preventDefault(); run(); play(); }
    if (e.key === 'Escape') { stop(); pg.hidden = true; }
  });

  // Playback: steps in C major from C4, a time unit of 0.3 s. Keys and host
  // settings are not applied.
  const SCALE = [0, 2, 4, 5, 7, 9, 11];
  const UNIT = 0.3, MAX_TIME = 120, MAX_NOTES = 4000;
  let ctx = null, nodes = [];

  function midi(step) {
    const s = Math.round(step);
    return 60 + 12 * Math.floor(s / 7) + SCALE[((s % 7) + 7) % 7];
  }

  function play() {
    stop();
    if (!last || !last.voices) return;
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t0 = ctx.currentTime + 0.05;
    const master = ctx.createGain();
    master.gain.value = 0.2 / Math.sqrt(Math.max(1, last.voices.length));
    master.connect(ctx.destination);
    nodes.push(master);
    let count = 0;
    for (const voice of last.voices) {
      let t = 0;
      for (const [step, ts, rest, diad] of voice.pips) {
        const d = Math.abs(ts) * UNIT;
        if (!Number.isFinite(d) || t > MAX_TIME || count > MAX_NOTES) break;
        if (!rest && d > 0) {
          for (const k of [step, ...(diad || [])]) {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.type = 'triangle';
            o.frequency.value = 440 * Math.pow(2, (midi(k) - 69) / 12);
            const a = t0 + t;
            g.gain.setValueAtTime(0, a);
            g.gain.linearRampToValueAtTime(1, a + 0.01);
            g.gain.setTargetAtTime(0, a + Math.max(d - 0.04, 0.02), 0.02);
            o.connect(g);
            g.connect(master);
            o.start(a);
            o.stop(a + d + 0.2);
            nodes.push(o);
            count++;
          }
        }
        t += d;
      }
    }
  }

  function stop() {
    for (const n of nodes) {
      try { if (n.stop) n.stop(); n.disconnect(); } catch (e) { /* already stopped */ }
    }
    nodes = [];
  }
})();
