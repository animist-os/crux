// Audio events -> WAV. A small additive organ with a short room reverb.
// No dependencies; the output is the same on every run.

const RATE = 48000;

function organ(buf, start, midi, dur) {
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  // 8', 4', 2 2/3', 2', 16' ranks
  const ranks = [[1, 1], [2, 0.5], [3, 0.22], [4, 0.18], [0.5, 0.35], [6, 0.06], [8, 0.05]];
  const attack = 0.035, release = 0.09;
  const n0 = Math.floor(start * RATE), n = Math.floor((dur + release) * RATE);
  for (let i = 0; i < n && n0 + i < buf.length; i++) {
    const t = i / RATE;
    const env = t < attack ? t / attack : t < dur ? 1 : Math.max(0, 1 - (t - dur) / release);
    let v = 0;
    for (const [h, a] of ranks) {
      if (f * h > RATE / 2.2) continue;
      v += a * Math.sin(2 * Math.PI * f * h * t + h);
    }
    // a little wind noise on the attack
    buf[n0 + i] += 0.12 * env * v;
  }
}

function piano(buf, start, midi, dur) {
  // decaying partials, a little stretched, like a struck string
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const n0 = Math.floor(start * RATE), len = Math.floor(Math.min(dur + 0.25, 2.5) * RATE);
  const decay = 1.6 * Math.pow(0.5, (midi - 60) / 24);
  for (let i = 0; i < len && n0 + i < buf.length; i++) {
    const t = i / RATE;
    const env = Math.min(1, t / 0.004) * Math.exp(-t / decay) * (t < dur ? 1 : Math.exp(-(t - dur) / 0.08));
    let v = 0;
    for (let h = 1; h <= 6; h++) {
      const fh = f * h * (1 + 0.0004 * h * h);
      if (fh > RATE / 2.2) break;
      v += Math.sin(2 * Math.PI * fh * t) * Math.exp(-t * h * 0.9) / h;
    }
    buf[n0 + i] += 0.22 * env * v;
  }
}

function marimba(buf, start, midi) {
  // A struck bar: the fundamental, the partial tuned two octaves up and a
  // high one that dies fast, plus a short mallet knock. Low bars ring longer.
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const decay = 0.55 * Math.pow(0.5, (midi - 60) / 18);
  const n0 = Math.floor(start * RATE), len = Math.floor(Math.min(decay * 6, 3) * RATE);
  const parts = [[1, 1, decay], [3.98, 0.32, decay / 4], [9.85, 0.08, decay / 14]];
  for (let i = 0; i < len && n0 + i < buf.length; i++) {
    const t = i / RATE;
    const att = Math.min(1, t / 0.0015);
    let v = 0;
    for (const [m, a, d] of parts) {
      const fh = f * m;
      if (fh > RATE / 2.2) continue;
      v += a * Math.sin(2 * Math.PI * fh * t) * Math.exp(-t / d);
    }
    // the mallet: a soft, low knock in the first few ms
    v += 0.25 * Math.sin(2 * Math.PI * f * 0.5 * t) * Math.exp(-t / 0.006);
    buf[n0 + i] += 0.3 * att * v;
  }
}

let seed = 12345;
const noise = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;

function clap(buf, start, midi) {
  // A short burst of filtered noise. The pitch sets the filter and the decay:
  // high is a bright, tight clap, low is darker and rounder, so voices sound apart.
  const fc = Math.max(250, Math.min(6000, 1400 * Math.pow(2, (midi - 71) / 12)));
  const tail = 0.05 * Math.sqrt(1400 / fc);
  const body = fc < 1000 ? 0.9 : 0.35; // share of low-passed noise
  const n0 = Math.floor(start * RATE), len = Math.floor((0.07 + 3 * tail) * RATE);
  let lp = 0, hp = 0, prev = 0;
  const a = Math.min(0.99, (2 * Math.PI * fc) / RATE);
  for (let i = 0; i < len && n0 + i < buf.length; i++) {
    const t = i / RATE;
    // three quick hits, as a clap has
    const env = [0, 0.008, 0.016].reduce((s, o) => s + (t >= o ? Math.exp(-(t - o) / 0.012) : 0), 0) / 2 + Math.exp(-t / tail) * 0.3;
    const x = noise();
    lp += a * (x - lp);
    hp = lp - prev;
    prev = lp;
    buf[n0 + i] += 0.5 * env * (lp * body * 1.4 + hp * (1 - body) * 3);
  }
}

function reverb(dry) {
  // Schroeder: four combs in parallel, two allpasses in series.
  const combs = [1557, 1617, 1491, 1422].map(d => Math.round(d * RATE / 44100));
  const out = new Float32Array(dry.length);
  for (const d of combs) {
    const line = new Float32Array(d);
    let k = 0;
    for (let i = 0; i < dry.length; i++) {
      const y = line[k];
      line[k] = dry[i] + y * 0.8;
      out[i] += y * 0.25;
      k = (k + 1) % d;
    }
  }
  for (const d of [225, 556].map(x => Math.round(x * RATE / 44100))) {
    const line = new Float32Array(d);
    let k = 0;
    for (let i = 0; i < out.length; i++) {
      const b = line[k];
      const y = -0.5 * out[i] + b;
      line[k] = out[i] + 0.5 * y;
      out[i] = y;
      k = (k + 1) % d;
    }
  }
  return out;
}

/**
 * A 16-bit stereo WAV of `duration` seconds that plays the events. An event's
 * `pan` (-1 left to 1 right, default 0) places it; the reverb is shared.
 */
export function renderWav(events, duration) {
  const len = Math.ceil(duration * RATE);
  // one dry buffer per pan position
  const groups = new Map();
  seed = 12345;
  for (const e of events) {
    const pan = Math.max(-1, Math.min(1, e.pan ?? 0));
    if (!groups.has(pan)) groups.set(pan, new Float32Array(len));
    const buf = groups.get(pan);
    if (e.inst === 'piano') piano(buf, e.t, e.midi, e.dur);
    else if (e.inst === 'marimba') marimba(buf, e.t, e.midi);
    else if (e.inst === 'clap') clap(buf, e.t, e.midi);
    else organ(buf, e.t, e.midi, e.dur);
  }
  const dry = new Float32Array(len);
  const L = new Float32Array(len), R = new Float32Array(len);
  for (const [pan, buf] of groups) {
    const a = ((pan + 1) * Math.PI) / 4; // equal power
    const gl = Math.cos(a), gr = Math.sin(a);
    for (let i = 0; i < len; i++) {
      dry[i] += buf[i];
      L[i] += buf[i] * gl * 0.8;
      R[i] += buf[i] * gr * 0.8;
    }
  }
  const wet = reverb(dry);
  let peak = 1e-9;
  for (let i = 0; i < len; i++) {
    L[i] += wet[i] * 0.25;
    R[i] += wet[i] * 0.25;
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const gain = 0.7 / peak;
  const data = Buffer.alloc(len * 4);
  for (let i = 0; i < len; i++) {
    data.writeInt16LE(Math.max(-1, Math.min(1, L[i] * gain)) * 32767 | 0, i * 4);
    data.writeInt16LE(Math.max(-1, Math.min(1, R[i] * gain)) * 32767 | 0, i * 4 + 2);
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8);
  head.write('fmt ', 12); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}
