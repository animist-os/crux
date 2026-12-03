// Process player. Draws the frame at time t for a timeline from
// lib/process.js: the program, with the line each voice is playing lit; a dial
// with one pointer per voice at its place in the pattern; the pattern as one
// bar of notation; and one lane of pips per voice, scrolling with the music.
(function () {
  const TL = window.TIMELINE;
  const [W, H] = TL.size;
  const NS = 'http://www.w3.org/2000/svg';
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, u) => a + (b - a) * u;
  const L = {
    codeX: 60, codeY: 124, lineH: 48, capW: 1120,
    dialX: 1500, dialY: 300, dialR: 190,
    lanesTop: 800, lanesBottom: 1060, lanesLeft: 230, lanesRight: W - 50,
    scoreLeft: 1080, scoreTop: 520, scoreWidth: 800,
  };
  const stage = document.getElementById('stage');
  const scoreBox = document.getElementById('score');
  const svg = document.getElementById('overlay');
  stage.style.width = `${W}px`;
  stage.style.height = `${H}px`;
  svg.setAttribute('width', W);
  svg.setAttribute('height', H);
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  scoreBox.style.left = `${L.scoreLeft}px`;
  scoreBox.style.top = `${L.scoreTop}px`;
  scoreBox.style.width = `${L.scoreWidth}px`;

  function el(name, attrs, parent) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    (parent || svg).appendChild(e);
    return e;
  }

  // ---- program ----
  const gCodeBg = el('g', {});
  const gCode = el('g', {});
  const title = el('text', { x: L.codeX, y: 60, class: 'title' });
  title.textContent = TL.title || '';
  const lines = TL.codeLines;
  const lineEls = lines.map((text, i) => {
    const t = el('text', { x: L.codeX + 14, y: L.codeY + i * L.lineH, class: 'progline' }, gCode);
    t.textContent = text;
    return t;
  });
  // The line a definition is written on, and each voice's own output line.
  const defLine = {};
  lines.forEach((text, i) => {
    const m = /^\s*([A-Za-z_]\w*)\s*\??=/.exec(text);
    if (m) defLine[m[1]] = i;
  });
  const outLines = lines.map((text, i) => i).filter(i => !/^\s*[A-Za-z_]\w*\s*\??=/.test(lines[i]) && lines[i].trim() !== '!');
  const below = L.codeY + lines.length * L.lineH + 10;
  const statusEls = TL.voices.map((v, vi) => {
    const g = el('g', {});
    el('circle', { cx: L.codeX + 11, cy: below + vi * 44 - 9, r: 10, fill: v.color }, g);
    const t = el('text', { x: L.codeX + 34, y: below + vi * 44, class: 'status' }, g);
    return t;
  });
  const capY = below + TL.voices.length * 44 + 40;
  const capEl = el('text', { x: L.codeX, y: capY, class: 'caption' });
  const cap2El = el('text', { x: L.codeX, class: 'caption2' });
  // Text on lines: breaks at \n, and wraps at L.capW. Returns the number of lines.
  function setLines(node, text, lineH) {
    const key = `${node === capEl ? 1 : 2}|${text}`;
    if (node.dataset.text === key) return Number(node.dataset.lines);
    node.textContent = '';
    const lines = [];
    for (const para of String(text || '').split('\n')) {
      let cur = '';
      for (const word of para.split(' ')) {
        const tryText = cur ? `${cur} ${word}` : word;
        node.textContent = tryText;
        if (cur && node.getComputedTextLength() > L.capW) { lines.push(cur); cur = word; } else cur = tryText;
      }
      lines.push(cur);
    }
    node.textContent = '';
    lines.forEach((line, i) => {
      const ts = document.createElementNS(NS, 'tspan');
      ts.setAttribute('x', node.getAttribute('x'));
      ts.setAttribute('dy', i ? lineH : 0);
      ts.textContent = line;
      node.appendChild(ts);
    });
    node.dataset.text = key;
    node.dataset.lines = String(lines.length);
    return lines.length;
  }

  // ---- dial ----
  const n = TL.cycle;
  const ang = pos => -Math.PI / 2 + (2 * Math.PI * pos) / n;
  const pt = (pos, r) => [L.dialX + r * Math.cos(ang(pos)), L.dialY + r * Math.sin(ang(pos))];
  el('circle', { cx: L.dialX, cy: L.dialY, r: L.dialR, class: 'dialring' });
  const PC = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  TL.pattern.forEach((p, k) => {
    const [x, y] = pt(k, L.dialR);
    el('circle', { cx: x, cy: y, r: p.rest ? 5 : 9, class: p.rest ? 'dialrest' : 'dialdot' });
    const [lx, ly] = pt(k, L.dialR + 34);
    const label = el('text', { x: lx, y: ly + 8, class: 'diallabel' });
    label.textContent = TL.dialLabels ? TL.dialLabels[k] : (p.rest ? '' : PC[((p.midi % 12) + 12) % 12]);
  });
  const gWedge = el('g', {});
  const gPointers = el('g', {});
  const offsetEl = el('text', { x: L.dialX, y: L.dialY + 12, class: 'offset' });
  const offsetSub = el('text', { x: L.dialX, y: L.dialY + 44, class: 'offsetsub' });

  // ---- lanes ----
  const nV = TL.voices.length;
  const laneGap = 16;
  const laneH = (L.lanesBottom - L.lanesTop - laneGap * (nV - 1)) / nV;
  const lanes = TL.voices.map((v, vi) => {
    const steps = v.pips.filter(p => !p.rest).map(p => p.step);
    const lo = Math.min(...steps) - 1, hi = Math.max(...steps) + 1;
    const top = L.lanesTop + vi * (laneH + laneGap);
    el('rect', { x: L.lanesLeft, y: top, width: L.lanesRight - L.lanesLeft, height: laneH, class: 'lane' });
    const name = el('text', { x: L.lanesLeft - 16, y: top + laneH / 2 + 8, class: 'lanelabel', 'text-anchor': 'end' });
    name.textContent = v.name;
    return { top, lo, hi, Y: s => top + laneH - ((s - lo) / Math.max(hi - lo, 1)) * laneH };
  });
  const defs = el('defs', {});
  const clip = el('clipPath', { id: 'laneclip' }, defs);
  el('rect', { x: L.lanesLeft, y: 0, width: L.lanesRight - L.lanesLeft, height: H }, clip);
  const gLanes = el('g', { 'clip-path': 'url(#laneclip)' });
  const gHead = el('g', {});

  // ---- pattern notation ----
  // One rendering per rotation r: voice 1's pattern on top, voice 2's pattern
  // rotated by r below it. heads[r][voice][j] is the centre of note j.
  const rots = Array.from(scoreBox.querySelectorAll('.rot'));
  rots.forEach(d => {
    d.style.position = 'absolute'; d.style.left = '0'; d.style.top = '0'; d.style.width = '100%';
    // fit the system between the dial and the lanes
    const s = d.querySelector('svg');
    const vb = s && s.viewBox.baseVal;
    if (vb && vb.width) {
      const room = L.lanesTop - L.scoreTop - 14;
      const w = Math.min(L.scoreWidth, room * vb.width / vb.height);
      s.style.width = `${w}px`;
      s.style.height = `${w * vb.height / vb.width}px`;
      s.style.marginLeft = `${L.scoreWidth - w}px`;
    }
  });
  const heads = {};
  function measure() {
    const box = stage.getBoundingClientRect();
    rots.forEach(d => {
      const r = Number(d.dataset.r);
      heads[r] = [{}, {}];
      for (let vi = 0; vi < 2; vi++) {
        for (let j = 0; j < n; j++) {
          const g = document.getElementById(`r${r}v${vi}n${j}`);
          if (!g) continue;
          const h = g.querySelector('.notehead') || g;
          const b = h.getBoundingClientRect();
          heads[r][vi][j] = { x: b.left - box.left + b.width / 2, y: b.top - box.top + b.height / 2, h: Math.max(b.height, 14) };
        }
      }
    });
  }
  const gScoreGlow = el('g', {});

  // ---- state ----
  // A voice's place at music time m (in eighths): the pip sounding and how far into it.
  function placeAt(v, m) {
    const ps = v.pips;
    let lo = 0, hi = ps.length - 1;
    if (m < 0 || !ps.length || m >= v.length) return null;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (ps[mid].t <= m) lo = mid; else hi = mid - 1;
    }
    const p = ps[lo];
    return { pip: p, k: lo, frac: clamp((m - p.t) / p.w) };
  }

  function beatAt(t) {
    for (const b of TL.beats) if (t < b.start + b.dur + b.hold) return b;
    return null;
  }

  function render(t) {
    const m = (t - TL.musicStart) / TL.eighth; // music time in eighths
    const b = beatAt(t);
    const playing = m >= 0;

    // program lines: each voice's definition lit
    gCodeBg.textContent = '';
    const marks = []; // { line, color, strong }
    if (!playing && b && b.code) {
      for (const name of [].concat(b.code)) {
        // '*out' lights the voices' own lines
        if (name === '*out') outLines.forEach((li, vi) => marks.push({ line: li, color: TL.voices[vi]?.color ?? '#8c8374', strong: true }));
        else if (defLine[name] !== undefined) marks.push({ line: defLine[name], color: '#8c8374', strong: true });
      }
    }
    const places = TL.voices.map(v => (playing ? placeAt(v, m) : null));
    // While the music plays, the program lines and the status text stay still:
    // each voice's own line is lit, and the status says what the voice plays.
    TL.voices.forEach((v, vi) => {
      if (playing && outLines[vi] !== undefined) marks.push({ line: outLines[vi], color: v.color, strong: true });
      statusEls[vi].textContent = playing ? `${v.name} plays ${v.plays ?? TL.codeLines[outLines[vi]]?.trim() ?? ''}` : '';
    });
    // a bar at the left of each lit line (one per voice), and a tint behind the line a voice plays
    const onLine = {};
    for (const mk of marks) {
      const j = (onLine[mk.line] = (onLine[mk.line] ?? -1) + 1);
      const y = L.codeY + mk.line * L.lineH - 30;
      el('rect', { x: L.codeX - 4 + j * 8, y, width: 6, height: 38, fill: mk.color, style: `opacity:${mk.strong ? 1 : 0.4}` }, gCodeBg);
      if (mk.strong) el('rect', { x: L.codeX + 12, y, width: Math.min(lineEls[mk.line].getComputedTextLength() + 8, 980), height: 38, rx: 6, fill: mk.color, style: 'opacity:0.12' }, gCodeBg);
    }

    // captions: intro text, then timed captions in the music
    let caption = b && !playing ? b.caption : '';
    if (playing) for (const c of TL.captions) if (m >= c.at) caption = c.text;
    const capLines = caption ? setLines(capEl, caption, 46) : setLines(capEl, '', 46);
    cap2El.setAttribute('y', capY + capLines * 46 + 4);

    // dial pointers
    gPointers.textContent = '';
    gWedge.textContent = '';
    const pos = places.map(pl => (pl && pl.pip.pos !== null ? pl.pip.pos + pl.frac : null));
    TL.voices.forEach((v, vi) => {
      if (pos[vi] === null) return;
      const [x, y] = pt(pos[vi], L.dialR);
      // the pointer starts clear of the number in the middle
      const [x0, y0] = pt(pos[vi], 82);
      el('line', { x1: x0, y1: y0, x2: x, y2: y, stroke: v.color, class: 'pointer' }, gPointers);
      el('circle', { cx: x, cy: y, r: 15, fill: v.color, class: 'pointerdot' }, gPointers);
    });
    let sub = '';
    if (pos[0] !== null && pos[1] !== null && pos[1] !== undefined) {
      const off = (((pos[1] - pos[0]) % n) + n) % n;
      // the wedge from voice 1 to voice 2, the short way forward
      const a0 = ang(pos[0]), a1 = a0 + (2 * Math.PI * off) / n;
      const r = L.dialR - 2;
      const large = off > n / 2 ? 1 : 0;
      if (off > 1e-3) {
        el('path', { d: `M ${L.dialX} ${L.dialY} L ${L.dialX + r * Math.cos(a0)} ${L.dialY + r * Math.sin(a0)} A ${r} ${r} 0 ${large} 1 ${L.dialX + r * Math.cos(a1)} ${L.dialY + r * Math.sin(a1)} Z`, fill: TL.voices[1].color, class: 'wedge' }, gWedge);
      }
      const whole = Math.round(off);
      const inStep = Math.abs(off - whole) < 0.02;
      offsetEl.textContent = inStep ? String(whole % n) : off.toFixed(2);
      sub = inStep ? (whole % n === 0 ? 'in unison' : `${whole % n} ahead, in step`) : 'moving ahead';
      setLines(cap2El, inStep
        ? (whole % n === 0 ? `${TL.voices[1].name} is in unison with ${TL.voices[0].name}.` : `${TL.voices[1].name} is ${whole % n} note${whole % n === 1 ? '' : 's'} ahead, in step.`)
        : `${TL.voices[1].name} is moving ahead of ${TL.voices[0].name}.`, 36);
    } else {
      offsetEl.textContent = '';
      setLines(cap2El, '', 36);
    }
    offsetSub.textContent = sub;

    // lanes
    gLanes.textContent = '';
    gHead.textContent = '';
    const view = TL.view, laneW = L.lanesRight - L.lanesLeft;
    const pxE = laneW / view;
    const head = Math.max(m, 0);
    const v0 = head - view * 0.3;
    const X = x => L.lanesLeft + (x - v0) * pxE;
    TL.voices.forEach((v, vi) => {
      const ln = lanes[vi];
      const h = Math.min(18, laneH / Math.max(ln.hi - ln.lo, 1) * 0.8);
      for (const p of v.pips) {
        if (p.rest || p.t + p.w < v0 || p.t > v0 + view) continue;
        const on = playing && head >= p.t && head < p.t + p.w;
        // trimmed to the lane, so pips never run over the lane names
        const x0 = Math.max(X(p.t) + 1.5, L.lanesLeft), x1 = Math.min(X(p.t + p.w) - 1.5, L.lanesRight);
        if (x1 - x0 < 1) continue;
        el('rect', { x: x0, y: ln.Y(p.step) - h / 2, width: x1 - x0, height: h, rx: 4, fill: v.color, class: on ? 'pip on' : 'pip' }, gLanes);
      }
      // a line where each pattern starts, so the drift shows
      for (const p of v.pips) {
        if (p.pos !== 0 || X(p.t) < L.lanesLeft || p.t > v0 + view) continue;
        el('line', { x1: X(p.t), x2: X(p.t), y1: ln.top, y2: ln.top + laneH, stroke: v.color, class: 'cyclemark' }, gLanes);
      }
    });
    el('line', { x1: X(head), x2: X(head), y1: L.lanesTop - 6, y2: L.lanesBottom + 6, class: 'playhead' }, gHead);

    // pattern notation: voice 2's staff shows the rotation it is on (the last
    // whole one while it is moving), and each voice's note is lit on its staff
    gScoreGlow.textContent = '';
    let rot = 0, moving = false;
    if (pos[0] !== null && pos[1] !== null && pos[1] !== undefined) {
      const off = (((pos[1] - pos[0]) % n) + n) % n;
      const whole = Math.round(off);
      moving = Math.abs(off - whole) >= 0.02;
      rot = (moving ? Math.floor(off) : whole) % n;
    }
    rots.forEach(d => {
      const on = Number(d.dataset.r) === rot;
      d.style.opacity = on ? '1' : '0';
      // voice 2's staff is greyed while it is between rotations, and before it plays
      const staff2 = d.querySelectorAll('g.staff')[1];
      if (staff2) staff2.style.opacity = on && (moving || pos[1] === null || pos[1] === undefined) ? '0.35' : '1';
    });
    TL.voices.forEach((v, vi) => {
      if (pos[vi] === null || vi > 1 || !heads[rot]) return;
      const j = vi === 0 ? Math.floor(pos[0] + 1e-6) % n : ((Math.floor(pos[1] - rot + 1e-6) % n) + n) % n;
      const hd = heads[rot][vi][j];
      if (hd) el('circle', { cx: hd.x, cy: hd.y, r: hd.h * 1.3, fill: v.color, class: 'scoreglow' }, gScoreGlow);
    });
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
