// Explainer player. Draws the frame at time t from the timeline that build.js
// puts in window.TIMELINE. render(t) is a pure function of t, so the same page
// is a scrubber in a browser and a frame source for capture.js.
//
// Layers: #score holds the Verovio SVG. #overlay (an SVG on top) holds the
// pip plot, the lines from pips to notes, marks and text.
(function () {
  const TL = window.TIMELINE;
  const [W, H] = TL.size;
  const NS = 'http://www.w3.org/2000/svg';
  const L = {
    plotTop: 300, plotBottom: 660, plotLeft: 230, plotRight: W - 150,
    scoreTop: 715, scoreWidth: TL.scoreWidth || 1500,
  };
  const [s0, s1] = TL.steps;
  const rowH = (L.plotBottom - L.plotTop) / (s1 - s0);
  // The view is the range of time units shown across the plot. It can change
  // from beat to beat (zoom out to make room for more slots).
  let v0 = 0, unitW = (L.plotRight - L.plotLeft) / TL.units;
  const setView = ([a, z]) => { v0 = a; unitW = (L.plotRight - L.plotLeft) / (z - a); };
  const X = u => L.plotLeft + (u - v0) * unitW;
  const Y = s => L.plotBottom - (s - s0) * rowH;
  const pipH = rowH * 0.72;

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  const lerp = (a, b, u) => a + (b - a) * u;
  const bump = u => Math.sin(Math.PI * clamp(u));
  // Golden's rounding for fractional steps: to the nearest step, .5 down.
  const roundStep = s => (s - Math.floor(s) <= 0.5 ? Math.floor(s) : Math.ceil(s));

  const stage = document.getElementById('stage');
  const scoreBox = document.getElementById('score');
  const svg = document.getElementById('overlay');
  stage.style.width = `${W}px`;
  stage.style.height = `${H}px`;
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  scoreBox.style.left = `${(W - L.scoreWidth) / 2}px`;
  scoreBox.style.top = `${L.scoreTop}px`;
  scoreBox.style.width = `${L.scoreWidth}px`;

  function el(name, attrs, parent) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    (parent || svg).appendChild(e);
    return e;
  }

  // ---- static layer: grid and step labels ----
  const grid = el('g', { class: 'grid' });
  for (let s = Math.ceil(s0); s <= s1; s++) {
    el('line', { x1: L.plotLeft - 20, x2: L.plotRight, y1: Y(s), y2: Y(s), class: s === 0 ? 'tonic' : 'row' }, grid);
    const label = el('text', { x: L.plotLeft - 40, y: Y(s) + 8, class: 'step' }, grid);
    label.textContent = String(s);
    const name = TL.stepNames && TL.stepNames[String(s)];
    if (name) {
      const n = el('text', { x: L.plotLeft - 110, y: Y(s) + 8, class: 'stepname' }, grid);
      n.textContent = name;
    }
  }
  const head = el('text', { x: L.plotLeft - 40, y: L.plotTop - 30, class: 'axis' }, grid);
  head.textContent = 'step';

  // ---- dynamic layers ----
  const gLines = el('g', {});
  const gGuides = el('g', {});
  const gPips = el('g', {});
  const gMarks = el('g', {});
  const gText = el('g', {});
  const title = el('text', { x: 80, y: 64, class: 'title' }, gText);
  title.textContent = TL.title || '';
  const codeEl = el('text', { x: 80, y: 136, class: 'code' }, gText);
  const capEl = el('text', { x: 80, y: 190, class: 'caption' }, gText);

  const labelEls = {};
  for (const [c, info] of Object.entries(TL.copies)) {
    labelEls[c] = el('text', { y: L.plotTop - 30, class: 'copylabel', fill: info.color }, gText);
    labelEls[c].textContent = c;
  }
  const measures = [];

  // Noteheads: centre and top, in stage pixels. Read once after layout.
  const heads = {};
  function measureNotes() {
    const box = stage.getBoundingClientRect();
    for (const n of TL.notes) {
      const g = document.getElementById(`n${n.i}`);
      if (!g) continue;
      const h = g.querySelector('.notehead') || g;
      const r = h.getBoundingClientRect();
      heads[n.i] = { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, top: r.top - box.top, w: r.width, h: r.height };
    }
    measures.push(...scoreBox.querySelectorAll('g.measure'));
  }
  function colorNote(i, color) {
    const g = document.getElementById(`n${i}`);
    if (!g) return;
    g.style.fill = color || '';
    g.style.color = color || ''; // Verovio strokes with currentColor
    // Beams belong to the beam group, not the note: leave them black.
  }

  // ---- state at time t ----
  function beatAt(t) {
    const bs = TL.beats;
    if (t < bs[0].start) return bs[0];
    for (const b of bs) if (t < b.end) return b;
    return bs[bs.length - 1];
  }

  const pipEls = {};
  function pipEl(id, color) {
    if (pipEls[id]) return pipEls[id];
    const g = el('g', {}, gPips);
    const ghost = el('rect', { rx: 8, class: 'ghost', stroke: color }, g);
    const glow = el('rect', { rx: 12, class: 'glow', fill: color }, g);
    const r = el('rect', { rx: 8, fill: color, class: 'pip' }, g);
    const ring = el('rect', { rx: 12, class: 'ring' }, g);
    pipEls[id] = { g, r, ring, glow, ghost };
    return pipEls[id];
  }

  function textAt(b, t) {
    const from = TL.snapshots[b.from], to = TL.snapshots[b.to];
    const dt = t - b.start;
    const one = (key, node) => {
      if (from[key] === to[key] || dt >= 0.6) {
        node.textContent = to[key];
        node.style.opacity = from[key] === to[key] ? 1 : clamp((dt - 0.25) / 0.35);
      } else if (dt < 0.25) {
        node.textContent = from[key];
        node.style.opacity = 1 - dt / 0.25;
      } else {
        node.textContent = to[key];
        node.style.opacity = clamp((dt - 0.25) / 0.35);
      }
    };
    one('code', codeEl);
    one('caption', capEl);
  }

  function render(t) {
    const b = beatAt(t);
    const from = TL.snapshots[b.from], to = TL.snapshots[b.to];
    const u = clamp((t - b.start) / b.dur);
    const e = ease(u);
    textAt(b, t);
    setView([lerp(from.view[0], to.view[0], e), lerp(from.view[1], to.view[1], e)]);
    const pad = Math.min(8, unitW * 0.15);

    // slot labels: follow the zoom; the text changes half way through a beat
    const labelSize = clamp(unitW * 0.5, 17, 26);
    for (const c in labelEls) {
      const a = from.labels[c] || 0, z = to.labels[c] || 0;
      const info = TL.copies[c];
      const textNow = (u < 0.5 ? from.labelText[c] : to.labelText[c]) || to.labelText[c] || c;
      const changing = from.labelText[c] && from.labelText[c] !== to.labelText[c];
      labelEls[c].textContent = textNow;
      labelEls[c].setAttribute('x', X(info.offset + info.width / 2));
      labelEls[c].style.fontSize = `${labelSize}px`;
      labelEls[c].style.opacity = lerp(a, z, e) * (changing ? Math.abs(1 - 2 * u) : 1);
    }

    // score: bars not yet revealed are dimmed
    scoreBox.style.opacity = lerp(from.score, to.score, e);
    measures.forEach((m, k) => {
      const dim = TL.scoreDim ?? 0.12;
      const shown0 = k < from.reveal ? 1 : dim, shown1 = k < to.reveal ? 1 : dim;
      m.style.opacity = lerp(shown0, shown1, e);
    });

    // pips
    const shown = new Set();
    const pips = {};
    for (const id of new Set([...Object.keys(from.pips), ...Object.keys(to.pips)])) {
      const p0 = from.pips[id], p1 = to.pips[id];
      const v = b.verbs[id];
      let s;
      if (!v) s = p1 || p0;
      else if (v.kind === 'appear') {
        const k = Object.keys(b.verbs).indexOf(id), n = Object.keys(b.verbs).length;
        const uu = clamp((u - (k / n) * 0.5) / 0.5);
        s = { ...p1, o: ease(uu), lift: (1 - ease(uu)) * 0.4 };
      } else if (v.kind === 'copy') {
        const src = from.pips[v.src];
        // lifted over the copies in between, so the travelling copy stays readable
        s = { ...p1, x: lerp(src.x, p1.x, e), y: lerp(src.y, p1.y, e) + bump(u) * 2.6, o: 1 - 0.15 * bump(u) };
      } else if (v.kind === 'split') {
        // the part starts as its share of the pip it replaced
        const src = from.pips[v.src];
        const sw = src.w / v.parts, sx = src.x + v.part * sw;
        s = { ...p1, x: lerp(sx, p1.x, e), w: lerp(sw, p1.w, e), y: lerp(src.y, p1.y, e), ring: bump(u) };
      } else if (v.kind === 'hide') {
        if (u > 0) continue;
        s = p0;
      } else if (v.kind === 'fade') {
        s = { ...p0, o: 1 - e, shrink: e };
      } else if (v.kind === 'flip') {
        const c = b.flipCenter;
        const m0 = p0.x + p0.w / 2;
        const m = c + (m0 - c) * Math.cos(Math.PI * e);
        const wf = lerp(p0.w, p1.w, e);
        s = { ...p1, x: m - wf / 2, w: wf, y: lerp(p0.y, p1.y, e), squeeze: Math.abs(Math.cos(Math.PI * e)) };
      } else {
        // a pip that travels far (a rotation) goes over the others
        s = { ...p1, x: lerp(p0.x, p1.x, e), w: lerp(p0.w, p1.w, e), y: lerp(p0.y, p1.y, e) + (v.arc ? bump(u) * 1.8 : 0), ring: v.emphasis ? bump(u) : 0 };
      }
      if (!s) continue;
      pips[id] = s;
      shown.add(id);
      const color = TL.copies[s.copy].color;
      const pe = pipEl(id, color);
      const shrink = s.shrink || 0;
      const sq = s.squeeze === undefined ? 1 : 0.35 + 0.65 * s.squeeze;
      // the gap between pips shrinks with the pip, so short pips stay visible
      const w = (s.w * unitW - Math.min(10, unitW * 0.14, s.w * unitW * 0.22)) * (1 - shrink * 0.5) * sq;
      const h = pipH * (1 - shrink * 0.5);
      const cx = X(s.x + s.w / 2), cy = Y(s.y + (s.lift || 0));
      pe.r.setAttribute('x', cx - w / 2); pe.r.setAttribute('y', cy - h / 2);
      pe.r.setAttribute('width', Math.max(w, 1)); pe.r.setAttribute('height', h);
      pe.ring.setAttribute('x', cx - w / 2 - pad); pe.ring.setAttribute('y', cy - h / 2 - 8);
      pe.ring.setAttribute('width', w + 2 * pad); pe.ring.setAttribute('height', h + 16);
      pe.ring.style.opacity = s.ring || 0;
      pe.glow.setAttribute('x', cx - w / 2 - pad); pe.glow.setAttribute('y', cy - h / 2 - 10);
      pe.glow.setAttribute('width', w + 2 * pad); pe.glow.setAttribute('height', h + 20);
      // a slot named in the beat's `highlight` glows while the motion runs
      pe.glow.style.opacity = b.highlight && b.highlight.includes(s.copy) ? 0.45 * bump(u) : 0;
      // rounded: a dashed outline at the step that is played
      const ra = to.rounded[s.copy] ? (from.rounded[s.copy] ? 1 : e) : 0;
      const ry = roundStep(s.y);
      s.ry = ra && ry !== s.y ? lerp(s.y, ry, ra) : s.y;
      pe.ghost.style.opacity = ra && ry !== s.y ? ra : 0;
      pe.ghost.setAttribute('x', cx - w / 2); pe.ghost.setAttribute('y', Y(ry) - h / 2);
      pe.ghost.setAttribute('width', Math.max(w, 1)); pe.ghost.setAttribute('height', h);
      pe.g.style.opacity = s.o;
      pe.r.classList.toggle('rest', !!s.rest);
      pe.g.style.display = '';
    }
    for (const id in pipEls) if (!shown.has(id)) pipEls[id].g.style.display = 'none';

    // guide for ^: a line at step 0 over the copy, while it squashes
    gGuides.textContent = '';
    if (b.ops && b.ops.includes('^') && u < 1) {
      const ids = Object.keys(b.verbs);
      const copy = to.pips[ids[0]].copy, info = TL.copies[copy];
      el('line', { x1: X(info.offset) - 20, x2: X(info.offset + info.width) + 20, y1: Y(0), y2: Y(0), class: 'guide', style: `opacity:${bump(u)};stroke:${info.color}` }, gGuides);
    }

    // lines from pips to notes, and note colours
    gLines.textContent = '';
    gMarks.textContent = '';
    for (const n of TL.notes) colorNote(n.i, '');
    const lineProgress = {};
    for (const id in to.lines) lineProgress[id] = from.lines[id] ? 1 : e;
    if (b.links) for (const l of b.links) lineProgress[l.id] = clamp((t - l.t0) / (l.t1 - l.t0));
    for (const n of TL.notes) {
      if (n.rest || !n.pip || !(n.pip in lineProgress) || !pips[n.pip] || !heads[n.i]) continue;
      const k = lineProgress[n.pip];
      if (k <= 0) continue;
      const s = pips[n.pip];
      const color = TL.copies[s.copy].color;
      const x0 = X(s.x + s.w / 2), y0 = Y(s.ry ?? s.y) + pipH / 2;
      const hd = heads[n.i];
      const x1 = hd.x, y1 = hd.top - 6;
      el('line', { x1: x0, y1: y0, x2: lerp(x0, x1, k), y2: lerp(y0, y1, k), class: 'link', stroke: color }, gLines);
      if (k >= 1) colorNote(n.i, color);
    }

    // key lane marks
    const marks = { ...to.marks };
    let labelled = false;
    for (const i in marks) {
      const a = from.marks[i] ? 1 : e;
      const hd = heads[i];
      if (!hd) continue;
      // around the notehead and the accidental to its left
      const ry = hd.h * 1.7;
      el('ellipse', { cx: hd.x - hd.w * 0.55, cy: hd.y, rx: hd.w * 1.45, ry, class: 'mark', style: `opacity:${a}` }, gMarks);
      if (!labelled) {
        const tx = el('text', { x: hd.x - hd.w * 0.55, y: hd.y + ry + 32, class: 'marktext', style: `opacity:${a}` }, gMarks);
        tx.textContent = 'key lane';
        labelled = true;
      }
      const n = TL.notes.find(q => q.i === Number(i));
      const s = pips[n.pip];
      if (s) {
        const sx = X(s.x + s.w) + 4, sy = Y(s.y) + 10;
        const st = el('text', { x: sx, y: sy, class: 'sharp', style: `opacity:${a}` }, gMarks);
        st.textContent = n.semitones > 0 ? '♯' : '♭';
      }
    }

    // a sound beat: glow on the sounding pip
    if (b.sounds) {
      for (const sd of b.sounds) if (t >= sd.t0 && t < sd.t1 && pipEls[sd.id]) pipEls[sd.id].glow.style.opacity = 0.4;
    }
    // a link beat at tempo: glow on the pip whose note is sounding
    if (b.links) {
      for (const l of b.links) {
        const len = (l.t1 - l.t0);
        if (t >= l.t0 && t < l.t0 + Math.max(len, 0.3) && pipEls[l.id]) pipEls[l.id].glow.style.opacity = 0.3;
      }
    }

    // playback: glow on the sounding pip and note
    const play = TL.beats.find(x => x.do === 'play');
    if (play && t >= play.playStart) {
      for (const n of TL.notes) {
        if (n.rest) continue;
        const on = play.playStart + (n.onset - (play.playFrom || 0)) * play.eighth, off = on + n.units * play.eighth;
        if (t < on || t >= off) continue;
        const s = pips[n.pip];
        if (s && pipEls[n.pip]) pipEls[n.pip].glow.style.opacity = 0.35;
        const hd = heads[n.i];
        if (hd) el('circle', { cx: hd.x, cy: hd.y, r: hd.h * 1.3, class: 'playglow', fill: s ? TL.copies[s.copy].color : '#888' }, gMarks);
      }
    }
  }

  const ready = (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => {
    measureNotes();
    render(0);
  });
  window.explainer = { timeline: TL, render, ready, duration: TL.duration };

  // ---- scrubber (hidden when capturing) ----
  if (!/capture/.test(location.search)) {
    const ui = document.getElementById('ui');
    ui.style.display = 'flex';
    const range = ui.querySelector('input');
    const btn = ui.querySelector('button');
    const time = ui.querySelector('span');
    const audio = document.getElementById('audio');
    range.max = TL.duration;
    range.step = 1 / TL.fps;
    const show = t => { render(t); range.value = t; time.textContent = `${t.toFixed(2)} / ${TL.duration.toFixed(2)}`; };
    range.addEventListener('input', () => { audio.pause(); btn.textContent = 'Play'; show(Number(range.value)); });
    let raf = 0;
    const tick = () => { show(audio.currentTime); if (!audio.paused) raf = requestAnimationFrame(tick); };
    btn.addEventListener('click', () => {
      if (audio.paused) { audio.currentTime = Number(range.value); audio.play(); btn.textContent = 'Pause'; raf = requestAnimationFrame(tick); }
      else { audio.pause(); btn.textContent = 'Play'; cancelAnimationFrame(raf); }
    });
    audio.addEventListener('ended', () => { btn.textContent = 'Play'; });
    ready.then(() => show(0));
  }
})();
