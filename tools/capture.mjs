/**
 * OWNER: WP13 会换成完整比对用的截图器。这是能用的最小版：
 *   npm run capture -- --run wp00 --step 0.5
 *   npm run capture -- --run wp00 --times 20.30,46.00
 *   npm run capture -- --playback
 *
 * 输出 out/capture/<run>/tNN.NNs.png，720×1280，文件名与参考均匀帧一致。
 * 默认先对同一时刻截两次，字节必须相同。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { startServer } from './serve.mjs';
import { END_TICK, frameFileName, uniformSampleTimes } from '../src/config/units.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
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

function pngSize(buf) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

async function grab(page, t) {
  await page.evaluate(async (time) => {
    await window.__replica.seek(time);
  }, t);
  const buf = await page.locator('#view').screenshot({ type: 'png' });
  return Buffer.from(buf);
}

async function main() {
  const args = parseArgs(process.argv);
  const server = await startServer({ port: args.port });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    args: [
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
    ],
  });
  const page = await browser.newPage({
    viewport: { width: 720, height: 1280 },
    deviceScaleFactor: 1,
  });
  const messages = [];
  page.on('pageerror', (error) => messages.push(String(error)));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    // 具体是哪个文件由下面的 response 监听记录。这条没有 URL。
    if (text.includes('Failed to load resource')) return;
    messages.push(text);
  });
  page.on('response', (res) => {
    if (res.status() !== 404) return;
    const url = res.url();
    // 轨迹文件由 WP01 放入。缺失时 loadTracks 改用假轨迹。
    if (url.includes('camera-track.json') || url.includes('hero-track.json')) return;
    messages.push(`404 ${url}`);
  });

  try {
    if (args.playback) {
      await page.goto(`http://127.0.0.1:${args.port}/?mode=replay&mute=1&speed=80`, { waitUntil: 'domcontentloaded' });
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

    await page.goto(`http://127.0.0.1:${args.port}/?mode=capture&mute=1`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__replica, null, { timeout: 30000 });
    await page.evaluate(() => window.__replica.ready());
    if (messages.length) throw new Error(messages.join('\n'));

    if (args.verify) {
      const a = await grab(page, 1);
      const b = await grab(page, 1);
      const size = pngSize(a);
      if (size.width !== 720 || size.height !== 1280) {
        throw new Error(`frame is ${size.width}x${size.height}, expected 720x1280`);
      }
      if (!a.equals(b)) throw new Error('t=1.00 captured twice and the pixels differ');
      const other = await grab(page, 10);
      if (a.equals(other)) throw new Error('t=1 and t=10 are identical; the clock is not moving the picture');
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

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
