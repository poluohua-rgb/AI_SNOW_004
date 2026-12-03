/**
 * Capture the canvas for compare and for video export.
 *
 *   npm run capture -- --run wp00 --step 0.5
 *   npm run capture -- --run wp00 --times 20.30,46.00
 *   npm run capture -- --playback
 *
 * Frames land in out/capture/<run>/tNN.NNs.png, 720×1280, named like the
 * reference samples. The first capture of a run checks that t=1.00 twice
 * is byte-identical and that t=10.00 is not.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startServer } from './serve.mjs';
import { END_TICK, frameFileName, uniformSampleTimes } from '../src/config/units.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function parseArgs(argv) {
  const out = { run: 'wp00', step: null, times: null, verify: true, playback: false, port: 5173 };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--run') out.run = argv[++i];
    else if (arg === '--step') out.step = Number(argv[++i]);
    else if (arg === '--times') out.times = argv[++i].split(',').map(Number);
    else if (arg === '--no-verify') out.verify = false;
    else if (arg === '--playback') out.playback = true;
    else if (arg === '--port') out.port = Number(argv[++i]);
    else throw new Error(`unknown arg ${arg}`);
  }
  if (!out.playback && !out.times && out.step == null) out.step = 0.5;
  return out;
}

export function pngSize(buf) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

const CHROME_ARGS = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--disable-gpu',
  '--no-sandbox',
  '--disable-dev-shm-usage',
];

export async function listen(preferred = 5173) {
  const ports = [preferred, 5174, 5175, 5176, 5181];
  let last = null;
  for (const port of ports) {
    try {
      const server = await startServer({ port });
      return { server, port };
    } catch (error) {
      last = error;
      if (error?.code !== 'EADDRINUSE') throw error;
    }
  }
  throw last ?? new Error('no free port for the capture server');
}

export async function launchBrowser() {
  return chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: CHROME_ARGS,
  });
}

export async function openCapturePage(browser, port) {
  const page = await browser.newPage({
    viewport: { width: 720, height: 1280 },
    deviceScaleFactor: 1,
  });
  const messages = [];
  page.on('pageerror', (error) => messages.push(String(error)));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (text.includes('Failed to load resource')) return;
    messages.push(text);
  });
  page.on('response', (res) => {
    if (res.status() !== 404) return;
    const url = res.url();
    if (url.includes('camera-track.json') || url.includes('hero-track.json')) return;
    messages.push(`404 ${url}`);
  });
  await page.goto(`http://127.0.0.1:${port}/?mode=capture&mute=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__replica, null, { timeout: 30000 });
  await page.evaluate(() => window.__replica.ready());
  if (messages.length) throw new Error(messages.join('\n'));
  return page;
}

async function canvasEncoded(page, type, quality) {
  // Playwright's own screenshot goes through the compositor and takes several
  // seconds per frame under SwiftShader. The canvas encode is a readback.
  const url = await page.evaluate(async ({ type, quality }) => {
    const canvas = document.querySelector('#view');
    if (!canvas || canvas.tagName !== 'CANVAS') throw new Error('capture canvas missing');
    return canvas.toDataURL(type, quality);
  }, { type, quality });
  const comma = url.indexOf(',');
  return Buffer.from(url.slice(comma + 1), 'base64');
}

export async function grab(page, t) {
  await page.evaluate(async (time) => {
    await window.__replica.seek(time);
  }, t);
  return canvasEncoded(page, 'image/png', 1);
}

export async function grabJpeg(page) {
  return canvasEncoded(page, 'image/jpeg', 0.85);
}

/**
 * Seek to t=0 and then step one video frame at a time. `onFrame` receives
 * the jpeg of frame i (t = i/30) before the clock advances.
 */
export async function recordFrames(page, frameCount, onFrame) {
  await page.evaluate(async () => {
    await window.__replica.seek(0);
  });
  for (let i = 0; i < frameCount; i += 1) {
    const jpeg = await grabJpeg(page);
    await onFrame(i, jpeg);
    if (i + 1 < frameCount) {
      await page.evaluate(async () => {
        await window.__replica.stepFrames(1);
      });
    }
  }
}

export async function verifyDeterministic(page) {
  const a = await grab(page, 1);
  const b = await grab(page, 1);
  const size = pngSize(a);
  if (size.width !== 720 || size.height !== 1280) {
    throw new Error(`frame is ${size.width}x${size.height}, expected 720x1280`);
  }
  if (!a.equals(b)) throw new Error('t=1.00 captured twice and the pixels differ');
  const other = await grab(page, 10);
  if (a.equals(other)) throw new Error('t=1 and t=10 are identical; the clock is not moving the picture');
  return a;
}

async function main() {
  const args = parseArgs(process.argv);
  const { server, port } = await listen(args.port);
  const browser = await launchBrowser();
  const page = await browser.newPage({
    viewport: { width: 720, height: 1280 },
    deviceScaleFactor: 1,
  });
  const messages = [];
  page.on('pageerror', (error) => messages.push(String(error)));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (text.includes('Failed to load resource')) return;
    messages.push(text);
  });
  page.on('response', (res) => {
    if (res.status() !== 404) return;
    const url = res.url();
    if (url.includes('camera-track.json') || url.includes('hero-track.json')) return;
    messages.push(`404 ${url}`);
  });

  try {
    if (args.playback) {
      await page.goto(`http://127.0.0.1:${port}/?mode=replay&mute=1&speed=80`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__replica, null, { timeout: 30000 });
      await page.evaluate(() => window.__replica.ready());
      await page.waitForFunction(() => {
        const state = window.__replica.state();
        const bar = document.querySelector('#endbar');
        return state.finished === true && state.tick >= 4660 && bar && bar.hidden === false;
      }, null, { timeout: 240000 });
      const state = await page.evaluate(() => window.__replica.state());
      console.log(`playback finished tick=${state.tick} t=${state.t} hash=${state.hash}`);
    }

    await page.goto(`http://127.0.0.1:${port}/?mode=capture&mute=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__replica, null, { timeout: 30000 });
    await page.evaluate(() => window.__replica.ready());
    if (messages.length) throw new Error(messages.join('\n'));

    if (args.verify) {
      await verifyDeterministic(page);
      console.log('determinism ok: t=1.00 twice, 720x1280, differs from t=10.00');
    }

    const times = args.times ?? (args.step != null ? uniformSampleTimes(args.step, 77.5) : []);
    if (!times.length) {
      console.log('no frames requested');
      return;
    }
    const dir = path.join(root, 'out', 'capture', args.run);
    fs.mkdirSync(dir, { recursive: true });
    const names = [];
    for (let i = 0; i < times.length; i += 1) {
      const t = times[i];
      const name = frameFileName(t);
      const buf = await grab(page, t);
      const size = pngSize(buf);
      if (size.width !== 720 || size.height !== 1280) {
        throw new Error(`${name} is ${size.width}x${size.height}`);
      }
      fs.writeFileSync(path.join(dir, name), buf);
      names.push(name);
      if (i % 10 === 0 || i === times.length - 1) console.log(`${i + 1}/${times.length} ${name}`);
    }
    const expected = uniformSampleTimes(0.5, 77.5).map(frameFileName);
    if (args.step === 0.5 && names.length !== expected.length) {
      throw new Error(`expected ${expected.length} frames, wrote ${names.length}`);
    }
    console.log(`wrote ${names.length} frames to ${dir}`);
    console.log(`end tick constant ${END_TICK}`);
  } finally {
    await browser.close();
    server.close();
  }
}

const launchedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (launchedDirectly) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
