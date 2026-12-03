// Assembly player. Draws the frame at time t for a timeline from
// lib/assembly.js: one lane of pips per voice, at their real time, over a
// score of several staves. The plot and the score pan together. render(t) is a
// pure function of t, as in player.js.
(function () {
  const TL = window.TIMELINE;
  const [W, H] = TL.size;
  const NS = 'http://www.w3.org/2000/svg';
  const L = { plotLeft: 170, plotRight: W - 40, lanesTop: 215, lanesBottom: 575, laneGap: 14, scoreTop: 595 };
  const plotW = L.plotRight - L.plotLeft;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  const lerp = (a, b, u) => a + (b - a) * u;
  const bump = u => Math.sin(Math.PI * clamp(u));

  const stage = document.getElementById('stage');
  const scoreBox = document.getElementById('score');
  const svg = document.getElementById('overlay');
  stage.style.width = `${W}px`;
  stage.style.height = `${H}px`;
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  scoreBox.style.left = '0px';
  scoreBox.style.top = `${L.scoreTop}px`;
  const scoreSvg = scoreBox.querySelector('svg');

  function el(name, attrs, parent) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    (parent || svg).appendChild(e);
    return e;
  }

  // ---- lanes ----
  const nLanes = TL.lanes.length;
  const laneH = (L.lanesBottom - L.lanesTop - L.laneGap * (nLanes - 1)) / nLanes;
  const lanes = TL.lanes.map((ln, i) => {
    const top = L.lanesTop + i * (laneH + L.laneGap);
    const rowH = laneH / (ln.hi - ln.lo);
    return { ...ln, top, rowH, Y: s => top + laneH - (s - ln.lo) * rowH };
  });
  const defs = el('defs', {});
  const clip = el('clipPath', { id: 'plotclip' }, defs);
  el('rect', { x: L.plotLeft, y: 0, width: plotW, height: H }, clip);
  const grid = el('g', { class: 'grid' });
  for (const ln of lanes) {
    el('rect', { x: L.plotLeft, y: ln.top, width: plotW, height: laneH, class: 'lane' }, grid);
    for (let s = ln.lo; s <= ln.hi; s++) {
      if (((s % 7) + 7) % 7 === 0) el('line', { x1: L.plotLeft, x2: L.plotRight, y1: ln.Y(s), y2: ln.Y(s), class: 'tonic' }, grid);
    }
    const name = el('text', { x: L.plotLeft - 16, y: ln.top + laneH / 2 + 8, class: 'lanename' }, grid);
    name.textContent = ln.name;
  }

  const gBars = el('g', { 'clip-path': 'url(#plotclip)' });
  const gLabels = el('g', { 'clip-path': 'url(#plotclip)' });
  const gPips = el('g', { 'clip-path': 'url(#plotclip)' });
  const gLines = el('g', {});
  const gGlow = el('g', {});
  const gText = el('g', {});
  const title = el('text', { x: 60, y: 58, class: 'title' }, gText);
  title.textContent = TL.title || '';
  const codeEl = el('text', { x: 60, y: 122, class: 'code' }, gText);
  const capEl = el('text', { x: 60, y: 172, class: 'caption' }, gText);

  // ---- score geometry ----
  const heads = TL.voices.map(() => ({}));
  const mapT = [], mapX = [];
  function measure() {
    // Fit the score's height to the space below the lanes.
    const vb = scoreSvg.viewBox.baseVal;
    const room = H - L.scoreTop - 10;
    const natW = vb.width, natH = vb.height;
    const pxW = natW * (room / natH);
    scoreSvg.style.width = `${pxW}px`;
    scoreSvg.style.height = `${room}px`;
    scoreBox.style.width = `${pxW}px`;
    const box = scoreBox.getBoundingClientRect();
    const pts = [];
    TL.voices.forEach((v, vi) => {
      for (const n of v.notes) {
        if (n.rest) continue;
        const g = document.getElementById(`v${vi}n${n.i}`);
        if (!g) continue;
        const h = g.querySelector('.notehead') || g;
        const r = h.getBoundingClientRect();
        heads[vi][n.i] = { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2 + L.scoreTop, top: r.top - box.top + L.scoreTop, h: r.height };
        pts.push([n.onset, heads[vi][n.i].x]);
      }
    });
    pts.sort((a, z) => a[0] - z[0] || a[1] - z[1]);
    for (const [t, x] of pts) {
      if (mapT.length && Math.abs(mapT[mapT.length - 1] - t) < 1e-9) continue;
      mapT.push(t); mapX.push(x);
    }
  }
  // score x of time t (piecewise linear through the noteheads)
  function scoreX(t) {
    if (!mapT.length) return 0;
    if (t <= mapT[0]) return mapX[0] + (t - mapT[0]) * (mapX[1] - mapX[0]) / Math.max(mapT[1] - mapT[0], 1e-9);
    for (let k = 1; k < mapT.length; k++) {
      if (t <= mapT[k]) return lerp(mapX[k - 1], mapX[k], (t - mapT[k - 1]) / (mapT[k] - mapT[k - 1]));
    }
    const n = mapT.length;
    return mapX[n - 1] + (t - mapT[n - 1]) * (mapX[n - 1] - mapX[n - 2]) / (mapT[n - 1] - mapT[n - 2]);
  }

  // ---- figures ----
  const figBeat = {};
  TL.beats.forEach(b => { if (b.kind === 'figure') figBeat[b.fig] = b; });
  const pipEls = TL.figures.map(f => f.pips.map(p => (p.rest ? null : el('rect', { rx: 5, fill: f.color, class: 'pip' }, gPips))));
  const labelEls = TL.figures.map(f => el('text', { class: 'figlabel', fill: f.color }, gLabels));

  function beatAt(t) {
    for (const b of TL.beats) if (t < b.end) return b;
    return TL.beats[TL.beats.length - 1];
  }

  function textAt(b, prev, t) {
    const dt = t - b.start;
    for (const [key, node] of [['code', codeEl], ['caption', capEl]]) {
      const a = prev ? prev[key] : '', z = b[key];
      if (a === z || dt >= 0.6) { node.textContent = z; node.style.opacity = a === z ? 1 : clamp((dt - 0.25) / 0.35); }
      else if (dt < 0.25) { node.textContent = a; node.style.opacity = 1 - dt / 0.25; }
      else { node.textContent = z; node.style.opacity = clamp((dt - 0.25) / 0.35); }
    }
  }

  function shorten(text, px) {
    const max = Math.floor(px / 9.2);
    if (text.length <= max) return text;
    return max > 2 ? `${text.slice(0, max - 1)}…` : '';
  }

  function render(t) {
    const b = beatAt(t);
    const prev = TL.beats[b.i - 1];
    const u = clamp((t - b.start) / b.dur);
    const e = ease(u);
    textAt(b, prev, t);

    // view (time units across the plot)
    let v0;
    const span = TL.view;
    if (b.kind === 'play') {
      const ph = (t - b.playStart) / b.eighth;
      const follow = clamp(ph - span * 0.35, 0, TL.limit - span);
      const from = prev ? prev.view[0] : 0;
      v0 = t < b.playStart ? lerp(from, 0, e) : follow;
    } else {
      const from = prev ? prev.view[0] : b.view[0];
      v0 = lerp(from, b.view[0], e);
    }
    const pxE = plotW / span;
    const X = x => L.plotLeft + (x - v0) * pxE;

    // the score follows: the time at the plot's centre sits under it
    const tc = v0 + span / 2;
    const tx = X(tc) - scoreX(tc);
    scoreBox.style.transform = `translateX(${tx}px)`;

    // bar lines on the plot
    gBars.textContent = '';
    for (let bar = 0; bar <= TL.limit / TL.barUnits; bar++) {
      const x = X(bar * TL.barUnits);
      if (x < L.plotLeft - 1 || x > L.plotRight + 1) continue;
      el('line', { x1: x, x2: x, y1: L.lanesTop, y2: L.lanesBottom, class: 'barline' }, gBars);
      if (bar < TL.limit / TL.barUnits) {
        const n = el('text', { x: x + 6, y: L.lanesTop - 8, class: 'barnum' }, gBars);
        n.textContent = String(bar + 1);
      }
    }

    // which figures are placed, and the one landing now
    const current = b.kind === 'figure' ? b.fig : -1;
    const placedUpTo = b.kind === 'play' ? TL.figures.length : current;
    gLines.textContent = '';
    gGlow.textContent = '';
    TL.voices.forEach((v, vi) => {
      for (const n of v.notes) {
        if (n.rest) continue;
        for (let k = 0; k < 4; k++) {
          const g = document.getElementById(k ? `v${vi}n${n.i}p${k}` : `v${vi}n${n.i}`);
          if (!g) break;
          g.style.fill = ''; g.style.color = '';
        }
      }
    });
    TL.figures.forEach((f, fi) => {
      const ln = lanes[f.voice];
      const shown = fi < placedUpTo || fi === current;
      labelEls[fi].style.display = shown ? '' : 'none';
      f.pips.forEach((p, pj) => {
        const r = pipEls[fi][pj];
        if (!r) return;
        if (!shown) { r.style.display = 'none'; return; }
        let x = p.t, y = p.step, o = 1;
        if (fi === current && u < 1) {
          if (f.copyOf !== undefined) {
            const src = TL.figures[f.copyOf], sp = src.pips[pj];
            const sl = lanes[src.voice];
            // fly from the source: time and height in the source's lane, then here
            const y0 = sl.Y(sp.step), y1 = ln.Y(p.step);
            x = lerp(sp.t, p.t, e);
            const yy = lerp(y0, y1, e) - bump(u) * 40;
            draw(r, X(x), yy, p.w * pxE, ln.rowH, 1);
            return;
          }
          o = e;
        }
        draw(r, X(x), ln.Y(y), p.w * pxE, ln.rowH, o);
      });
      if (shown) {
        const lx = X(f.onset);
        const width = (f.end - f.onset) * pxE;
        labelEls[fi].setAttribute('x', lx + 2);
        labelEls[fi].setAttribute('y', ln.top + 16);
        labelEls[fi].textContent = shorten(f.label, width - 6);
        labelEls[fi].style.opacity = fi === current ? 1 : 0.75;
        labelEls[fi].style.fontWeight = fi === current ? 'bold' : 'normal';
        // notes take the figure's colour once it has landed
        if (fi !== current || u >= 1) {
          for (const p of f.pips) {
            if (p.rest) continue;
            const g = document.getElementById(`v${f.voice}n${p.note}`);
            if (g) { g.style.fill = f.color; g.style.color = f.color; }
            // tied continuation parts
            for (let k = 1; k < 4; k++) {
              const g2 = document.getElementById(`v${f.voice}n${p.note}p${k}`);
              if (!g2) break;
              g2.style.fill = f.color; g2.style.color = f.color;
            }
          }
        }
      }
    });

    // the landing figure: lines to its notes while it sounds
    if (b.kind === 'figure' && u >= 1) {
      const f = TL.figures[b.fig], ln = lanes[f.voice];
      const fade = clamp((b.end - t) / 0.4);
      for (const p of f.pips) {
        if (p.rest) continue;
        const hd = heads[f.voice][p.note];
        if (!hd) continue;
        el('line', { x1: X(p.t + p.w / 2), y1: ln.Y(p.step) + ln.rowH * 0.35, x2: hd.x + tx, y2: hd.top - 4, stroke: f.color, class: 'link', style: `opacity:${0.7 * fade}` }, gLines);
      }
      for (const s of b.sounds) {
        if (t < s.t0 || t >= s.t1) continue;
        const p = f.pips.find(q => q.note === s.note);
        glow(X(p.t), ln.Y(p.step), p.w * pxE, ln.rowH, f.color);
        const hd = heads[f.voice][s.note];
        if (hd) el('circle', { cx: hd.x + tx, cy: hd.y, r: hd.h * 1.3, fill: f.color, class: 'playglow' }, gGlow);
      }
    }

    // playback: a playhead, and the sounding pips and notes
    if (b.kind === 'play' && t >= b.playStart) {
      const ph = (t - b.playStart) / b.eighth;
      const x = X(ph);
      el('line', { x1: x, x2: x, y1: L.lanesTop - 4, y2: L.lanesBottom + 4, class: 'playhead' }, gGlow);
      for (const f of TL.figures) {
        const ln = lanes[f.voice];
        for (const p of f.pips) {
          if (p.rest || ph < p.t || ph >= p.t + p.w) continue;
          glow(X(p.t), ln.Y(p.step), p.w * pxE, ln.rowH, f.color);
          const hd = heads[f.voice][p.note];
          if (hd) el('circle', { cx: hd.x + tx, cy: hd.y, r: hd.h * 1.3, fill: f.color, class: 'playglow' }, gGlow);
        }
      }
    }
  }

  function draw(r, x, y, w, rowH, o) {
    const h = Math.max(6, Math.min(rowH * 0.8, 16));
    const gap = Math.min(4, w * 0.15);
    r.setAttribute('x', x + gap / 2);
    r.setAttribute('y', y - h / 2);
    r.setAttribute('width', Math.max(w - gap, 2));
    r.setAttribute('height', h);
    r.style.opacity = o;
    r.style.display = '';
  }
  function glow(x, y, w, rowH, color) {
    const h = Math.max(6, Math.min(rowH * 0.8, 16)) + 10;
    el('rect', { x: x - 3, y: y - h / 2, width: w + 6, height: h, rx: 8, fill: color, class: 'pipglow' }, gGlow);
  }

  const ready = (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { measure(); render(0); });
  window.explainer = { timeline: TL, render, ready, duration: TL.duration };

  if (!/capture/.test(location.search)) {
    const ui = document.getElementById('ui');
    ui.style.display = 'flex';
    const range = ui.querySelector('input'), btn = ui.querySelector('button'), time = ui.querySelector('span');
    const audio = document.getElementById('audio');
    range.max = TL.duration;
    range.step = 1 / TL.fps;
    const show = tt => { render(tt); range.value = tt; time.textContent = `${tt.toFixed(2)} / ${TL.duration.toFixed(2)}`; };
    range.addEventListener('input', () => { audio.pause(); btn.textContent = 'Play'; show(Number(range.value)); });
    let raf = 0;
    const tick = () => { show(audio.currentTime); if (!audio.paused) raf = requestAnimationFrame(tick); };
    btn.addEventListener('click', () => {
      if (audio.paused) { audio.currentTime = Number(range.value); audio.play(); btn.textContent = 'Pause'; raf = requestAnimationFrame(tick); }
      else { audio.pause(); btn.textContent = 'Play'; cancelAnimationFrame(raf); }
    });
    ready.then(() => show(0));
  }
})();
