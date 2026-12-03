#!/usr/bin/env node
// Render a built explainer to video.
//
//   node capture.js videos/nug-578                 build, then render out/nug-578/nug-578.mp4
//   node capture.js videos/nug-578 --stills 8,20.5 build, then write stills at those times only
//   node capture.js videos/nug-578 --beat 4        render only beat 4's file again, then join
//
// One mp4 per beat (out/<name>/beats/NN.mp4), joined with the concat demuxer,
// then the audio is added without encoding the video again. Needs ffmpeg on
// PATH and a Chromium: set CHROME to its path, or install one with
// `npx playwright install chromium`.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { build } from './build.js';

function args() {
  const a = process.argv.slice(2);
  const opt = { dir: a[0] };
  for (let i = 1; i < a.length; i++) {
    if (a[i] === '--stills') opt.stills = a[++i].split(',').map(Number);
    else if (a[i] === '--beat') opt.beat = Number(a[++i]);
    else if (a[i] === '--no-build') opt.noBuild = true;
  }
  return opt;
}

async function encode(page, frames, fps, file) {
  const tmp = `${file.slice(0, -4)}.part.mp4`;
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-r', String(fps), tmp],
  { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => ff.on('exit', code => (code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}`)))));
  for (const t of frames) {
    await page.evaluate(x => window.explainer.render(x), t);
    const jpg = await page.screenshot({ type: 'jpeg', quality: 92, clip: await page.evaluate(() => {
      const r = document.getElementById('stage').getBoundingClientRect();
      return { x: r.left, y: r.top, width: r.width, height: r.height };
    }) });
    if (!ff.stdin.write(jpg)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await done;
  fs.renameSync(tmp, file);
}

async function main() {
  const opt = args();
  if (!opt.dir) { console.error('usage: node capture.js videos/<name> [--stills t1,t2] [--beat N]'); process.exit(1); }
  const name = path.basename(path.resolve(opt.dir));
  const out = opt.noBuild ? path.join(path.dirname(new URL(import.meta.url).pathname), 'out', name) : (await build(opt.dir)).out;
  const tl = JSON.parse(fs.readFileSync(path.join(out, 'timeline.json'), 'utf8'));
  const [W, H] = tl.size, fps = tl.fps;

  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  await page.goto(`${pathToFileURL(path.join(out, 'index.html')).href}?capture`);
  await page.evaluate(() => window.explainer.ready);

  if (opt.stills) {
    for (const t of opt.stills) {
      await page.evaluate(x => window.explainer.render(x), t);
      const file = path.join(out, `still-${t.toFixed(2)}.png`);
      await page.screenshot({ path: file });
      console.log(file);
    }
    await browser.close();
    return;
  }

  const beatsDir = path.join(out, 'beats');
  fs.mkdirSync(beatsDir, { recursive: true });
  const files = [];
  for (const b of tl.segments ?? tl.beats) {
    const file = path.join(beatsDir, `${String(b.i).padStart(2, '0')}.mp4`);
    files.push(file);
    if (opt.beat !== undefined && opt.beat !== b.i && fs.existsSync(file)) continue;
    const f0 = Math.round(b.start * fps), f1 = Math.round(b.end * fps);
    const frames = [];
    for (let f = f0; f < f1; f++) frames.push(f / fps);
    process.stdout.write(`beat ${b.i} (${b.do}): ${frames.length} frames\n`);
    await encode(page, frames, fps, file);
  }
  await browser.close();

  const list = path.join(beatsDir, 'list.txt');
  fs.writeFileSync(list, files.map(f => `file '${f}'`).join('\n') + '\n');
  const silent = path.join(out, 'video.part.mp4');
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', silent]);
  const final = path.join(out, `${name}.mp4`), tmp = path.join(out, `${name}.part.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-i', path.join(out, 'audio.wav'),
    '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', tmp]);
  fs.renameSync(tmp, final);
  fs.unlinkSync(silent);
  console.log(final);
}

main().catch(e => { console.error(e); process.exit(1); });
