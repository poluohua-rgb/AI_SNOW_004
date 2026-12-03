/**
 * OWNER: WP07。结算页美术对照：把 art/** 按 endcardPose 摆成静态合成图，与关键帧并排，
 * 两边用同一套像素规则量布局盒，输出并排图和盒误差表。
 *
 *   node tools/endcard-art-sheet.mjs --video <原片.mp4> --out <目录> [--max-err 4]
 *
 * 参考帧只从命令行给的视频里抽，不进仓库。
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { startServer } from './serve.mjs';

const KEYS = [
  { t: 73.5, frame: 2205, label: 't73.50' },
  { t: 74.5, frame: 2235, label: 't74.50' },
  { t: 76.5, frame: 2295, label: 't76.50' },
];
const PLATE_REF = 2178;
const PLATE_BG = 2172;
/** 73.50–77.30 间隔约 0.95 s 的五帧：Logo、徽章、按钮、小字都已静止，雪花各不相同。 */
const STATIC_FRAMES = [2205, 2233, 2262, 2290, 2319];

const EXPECT_TEXT = {
  logo: 'WHITEOUT SURVIVAL',
  badges: { no1: 'NO.1 WINTER THEME GAME', '300m': "300M PLAYER'S CHOICE" },
  button: 'PLAY NOW',
  disclaimer: 'Not actual gameplay. Images for promotion purposes only.',
};

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}

function frameUrl(video, n, dir) {
  const file = path.join(dir, `f${n}.png`);
  if (!fs.existsSync(file)) {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', `select=eq(n\\,${n})`, '-frames:v', '1', file]);
  }
  return `data:image/png;base64,${fs.readFileSync(file).toString('base64')}`;
}

function savePng(dataUrl, file) {
  fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'));
}

async function main() {
  const video = arg('video');
  const out = path.resolve(arg('out', 'out/endcard-art'));
  const maxErr = Number(arg('max-err', '4'));
  if (!video) throw new Error('--video is required');
  fs.mkdirSync(out, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wp07-'));

  const server = await startServer({ port: 0 });
  const port = server.address().port;
  const browser = await chromium.launch({
    executablePath: fs.existsSync('/usr/bin/google-chrome') ? '/usr/bin/google-chrome' : undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(`http://127.0.0.1:${port}/tools/endcard-art-sheet.html`);
  await page.waitForFunction(() => window.sheetReady === true);
  await page.evaluate(() => window.sheet.ready());

  const texts = await page.evaluate(() => window.sheet.texts());
  const textChecks = [
    ['logo', texts.logo, EXPECT_TEXT.logo],
    ['badge no1', texts.badges.no1, EXPECT_TEXT.badges.no1],
    ['badge 300m', texts.badges['300m'], EXPECT_TEXT.badges['300m']],
    ['button', texts.button, EXPECT_TEXT.button],
    ['disclaimer', texts.disclaimer, EXPECT_TEXT.disclaimer],
  ].map(([name, got, want]) => ({ name, got, want, ok: got === want }));

  if (process.argv.includes('--motion-only')) {
    const motionDir = path.resolve(arg('motion-dir', path.join(out, 'motion')));
    fs.mkdirSync(motionDir, { recursive: true });
    const bg = frameUrl(video, PLATE_BG, tmp);
    const motion = [];
    let worst = 0;
    const only = arg('times', '');
    const wanted = only ? only.split(',').map((s) => Number(s)) : null;
    for (let i = 0; ; i += 1) {
      const t = Math.round((72.2 + i * 0.1) * 10) / 10;
      if (t > 77.63) break;
      if (wanted && !wanted.some((w) => Math.abs(w - t) < 0.001)) continue;
      const frame = Math.round(t * 30);
      const ref = frameUrl(video, frame, tmp);
      const res = await page.evaluate((args) => window.sheet.motion(args), { t, ref, bg });
      const label = t.toFixed(2);
      savePng(res.sheet, path.join(motionDir, `sidebyside-t${label}.png`));
      motion.push({ t, frame, rows: res.rows });
      const bad = res.rows.filter((r) => r.err == null || r.err > 3);
      worst = Math.max(worst, ...res.rows.map((r) => r.err ?? 0));
      if (bad.length) console.log(`t${label} f${frame}`, bad.map((r) => `${r.name} err ${r.err} ref ${JSON.stringify(r.ref)} wp07 ${JSON.stringify(r.wp07)}`).join(' | '));
    }
    fs.writeFileSync(path.join(motionDir, 'boxes.json'), `${JSON.stringify({ motion, worst }, null, 2)}\n`);
    console.log(`motion frames ${motion.length}, worst ${worst} px`);
    await browser.close();
    server.close();
    process.exit(only || worst <= 3 ? 0 : 1);
  }

  const plateRef = frameUrl(video, PLATE_REF, tmp);
  const bg = frameUrl(video, PLATE_BG, tmp);
  const statics = STATIC_FRAMES.map((n) => frameUrl(video, n, tmp));
  const report = { keys: [], textChecks, maxErr };
  for (const key of KEYS) {
    const ref = frameUrl(video, key.frame, tmp);
    const res = await page.evaluate((args) => window.sheet.run(args), { t: key.t, ref, plateRef, bg, statics });
    savePng(res.sheet, path.join(out, `sidebyside-${key.label}.png`));
    savePng(res.composite, path.join(out, `composite-${key.label}.png`));
    report.keys.push({ label: key.label, t: key.t, rows: res.rows });
  }
  // 回放里实际跑结算页：72.20 起逐帧推进到 77.67，途中在三个关键帧截图。
  const app = await browser.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: 1 });
  const errors = [];
  app.on('pageerror', (e) => errors.push(String(e)));
  app.on('console', (msg) => {
    if (msg.type() === 'error' && !msg.text().includes('Failed to load resource')) errors.push(msg.text());
  });
  await app.goto(`http://127.0.0.1:${port}/index.html?mode=capture&mute=1`);
  await app.waitForFunction(() => window.__replica && window.__replica.ready);
  await app.evaluate(() => window.__replica.ready());
  const shoot = async () => `data:image/png;base64,${Buffer.from(await app.locator('#view').screenshot({ type: 'png' })).toString('base64')}`;
  await app.evaluate(() => window.__replica.seek(72.2));
  const keyShots = new Map();
  let at = 72.2;
  for (const stop of [...KEYS.map((k) => k.t), 77.666]) {
    const frames = Math.round((stop - at) * 30);
    await app.evaluate((n) => window.__replica.stepFrames(n), frames);
    at += frames / 30;
    const key = KEYS.find((k) => Math.abs(k.t - stop) < 1e-6);
    if (key) keyShots.set(key.label, await shoot());
  }
  const endState = await app.evaluate(() => window.__replica.state());
  const seekShot = async (time) => {
    await app.evaluate((tt) => window.__replica.seek(tt), time);
    return shoot();
  };
  const staticShots = [];
  for (const n of STATIC_FRAMES) staticShots.push(await seekShot(n / 30));
  report.runtime = [];
  for (const key of KEYS) {
    const ref = frameUrl(video, key.frame, tmp);
    const res = await page.evaluate((args) => window.sheet.runtime(args), {
      t: key.t, ref, shot: keyShots.get(key.label), staticShots, bg,
    });
    savePng(res.sheet, path.join(out, `runtime-${key.label}.png`));
    report.runtime.push({ label: key.label, t: key.t, rows: res.rows });
  }
  report.runtimeEnd = { t: endState.t, tick: endState.tick, errors };

  for (const [name, opts] of [
    ['card0', { t: 73.5 }], ['card1', { t: 74.5 }], ['card2', { t: 76.5 }], ['card3', { t: 77.6 }], ['card4', { t: 77.6 }],
    ['logo', { t: 1 }], ['badgeno1', {}], ['badge300m', {}], ['button', { sweep: 0.45 }],
    ['glove', { pressed: false }], ['flakes', { scale: 3 }], ['note', { scale: 2 }],
  ]) {
    const data = await page.evaluate(([n, o]) => window.sheet.element(n, o), [name, opts]);
    savePng(data, path.join(out, `element-${name}.png`));
  }
  await browser.close();
  server.close();

  let worst = 0;
  for (const key of report.keys) {
    console.log(`\n${key.label}`);
    for (const row of key.rows) {
      worst = Math.max(worst, row.err ?? Infinity);
      console.log(`  ${row.name.padEnd(24)} ref ${JSON.stringify(row.ref)}  wp07 ${JSON.stringify(row.wp07)}  err ${row.err}`);
    }
  }
  let worstRuntime = 0;
  for (const key of report.runtime) {
    console.log(`\nruntime ${key.label}`);
    for (const row of key.rows) {
      worstRuntime = Math.max(worstRuntime, row.err ?? Infinity);
      console.log(`  ${row.name.padEnd(24)} wp07 ${JSON.stringify(row.wp07)}  runtime ${JSON.stringify(row.runtime)}  offset ${JSON.stringify(row.offset)} ncc ${row.score}  err ${row.err}`);
    }
  }
  report.worstRuntime = worstRuntime;
  console.log(`\nruntime reached t=${report.runtimeEnd.t?.toFixed?.(3)} tick=${report.runtimeEnd.tick}; page errors: ${report.runtimeEnd.errors.length ? report.runtimeEnd.errors.join(' | ') : 'none'}`);
  for (const c of textChecks) console.log(`text ${c.name}: ${c.ok ? 'ok' : `MISMATCH ${JSON.stringify(c.got)} vs ${JSON.stringify(c.want)}`}`);
  report.worst = worst;
  fs.writeFileSync(path.join(out, 'boxes.json'), `${JSON.stringify(report, null, 2)}\n`);
  const ok = worst <= maxErr && worstRuntime <= maxErr && textChecks.every((c) => c.ok) && report.runtimeEnd.errors.length === 0;
  console.log(`\nworst box error static ${worst} px, runtime ${worstRuntime} px (limit ${maxErr}); text ${textChecks.every((c) => c.ok) ? 'ok' : 'mismatch'}`);
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
