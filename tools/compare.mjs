/**
 * One command builds out/compare/<run>/ from the reference frames.
 *
 *   npm run compare -- --run run-00 --sync-store
 *
 * Captures the 0.5 s grid and the 25 keyframes, writes the triplets, the
 * contact sheets, metrics.csv, summary.json (including per-frame landmark
 * and checkpoint pixel error), viewer.html, and side-by-side.mp4.
 * Reference pictures stay outside the repo. REF_DIR overrides the uniform
 * frame directory. --frames-only (same as --no-video) skips the mp4 so a
 * fix round finishes in a few minutes. Render the side-by-side on its own
 * with npm run render-video when you need the picture and the soundtrack.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectWorld } from '../src/config/camera.js';
import { UI_BOX, frameFileName, uniformSampleTimes } from '../src/config/units.js';
import { grab, launchBrowser, listen, openCapturePage, pngSize, verifyDeterministic } from './capture.mjs';
import { renderSideBySide } from './render-video.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STORE = process.env.STORE_ROOT
  || '/cursor/stores/bc-ecb93037-4bc6-4fea-abdf-ec921925db95';
const DEFAULT_REF = process.env.REF_DIR
  || path.join(STORE, 'internal', 'video-analysis', 'frames', 'uniform');

const HUD_BOX = [UI_BOX.hud.x, UI_BOX.hud.y, UI_BOX.hud.w, UI_BOX.hud.h];
const WM_LEFT = [UI_BOX.watermark.left.x, UI_BOX.watermark.left.y, UI_BOX.watermark.w, UI_BOX.watermark.h];
const WM_RIGHT = [UI_BOX.watermark.right.x, UI_BOX.watermark.right.y, UI_BOX.watermark.w, UI_BOX.watermark.h];
const END_CARD = [UI_BOX.cardCenter.x, UI_BOX.logoWhiteout.y, UI_BOX.cardCenter.w, UI_BOX.cta.y + UI_BOX.cta.h - UI_BOX.logoWhiteout.y];

function parseArgs(argv) {
  const out = {
    run: 'run-00',
    port: 5173,
    refDir: DEFAULT_REF,
    sync: false,
    video: true,
    verify: true,
  };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--run') out.run = argv[++i];
    else if (arg === '--port') out.port = Number(argv[++i]);
    else if (arg === '--ref-dir') out.refDir = argv[++i];
    else if (arg === '--sync-store') out.sync = true;
    else if (arg === '--no-video' || arg === '--frames-only') out.video = false;
    else if (arg === '--no-verify') out.verify = false;
    else throw new Error(`unknown arg ${arg}`);
  }
  return out;
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function cameraAt(track, t) {
  const i = Math.max(0, Math.min(track.target.length - 1, Math.round(t * (track.fps || 30))));
  const target = track.target[i];
  return {
    index: i,
    target,
    pitch: track.pitchDeg ?? 48.2,
    yaw: track.yawDeg ?? 45,
  };
}

function landmarksOf(layout) {
  const list = [];
  const add = (id, kind, x, y, z) => list.push({ id, kind, x, y, z });
  for (const prop of layout.props ?? []) add(prop.id, 'prop', prop.pos[0], prop.pos[1] ?? 0, prop.pos[2]);
  for (const station of layout.stations ?? []) add(station.id, 'station', station.pos[0], station.pos[1] ?? 0, station.pos[2]);
  for (const zone of layout.zones ?? []) {
    const c = zone.shape?.center ?? zone.center;
    if (c) add(zone.id, 'zone', c[0], 0, c[1]);
  }
  for (const pad of layout.pads ?? []) add(pad.id, 'pad', pad.pos[0], 0, pad.pos[1]);
  for (const [id, pos] of Object.entries(layout.guideTargets ?? {})) {
    add(`guide:${id}`, 'guide', pos[0], pos[1] ?? 0, pos[2]);
  }
  for (const fence of layout.fences ?? []) {
    const p = fence.polyline?.[0];
    if (p) add(`fence:${fence.id}`, 'fence', p[0], 0, p[1]);
  }
  return list;
}

function indexById(landmarks) {
  const map = new Map();
  for (const mark of landmarks) map.set(mark.id, mark);
  return map;
}

function checkpointAnchor(item, byId) {
  const target = String(item.target ?? '');
  if (/watermark/i.test(target)) {
    const right = /right/i.test(target) || item.expect === 'right';
    return { box: right ? WM_RIGHT : WM_LEFT, label: right ? 'watermark-right' : 'watermark-left' };
  }
  if (/^hud|scene\.init/i.test(target)) return { box: HUD_BOX, label: 'hud' };
  if (item.t >= 72.2 && /endcard|logo|card|cta|badge|play/i.test(target)) {
    return { box: END_CARD, label: 'endcard' };
  }
  const guide = target.match(/guide:([A-Za-z0-9_]+)/);
  if (guide && guide[1] !== 'none') {
    const mark = byId.get(`guide:${guide[1]}`) || byId.get(guide[1]);
    if (mark) return { world: mark, label: mark.id };
  }
  const head = target.split(/[.:]/)[0];
  if (byId.has(head)) return { world: byId.get(head), label: head };
  return null;
}

function projectPoint(mark, cam) {
  const [x, y] = projectWorld([mark.x, mark.y, mark.z], cam.target, cam.pitch, cam.yaw);
  return [x, y];
}

function onScreen(x, y) {
  return x >= 36 && x < 720 - 36 && y >= 36 && y < 1280 - 36;
}

function buildProjection({ times, layout, track, checkpoints }) {
  const landmarks = landmarksOf(layout);
  const byId = indexById(landmarks);
  const frames = times.map((t) => {
    const cam = cameraAt(track, t);
    const points = [];
    for (const mark of landmarks) {
      const [x, y] = projectPoint(mark, cam);
      if (!onScreen(x, y)) continue;
      points.push({ id: mark.id, kind: 'landmark', x: round2(x), y: round2(y) });
    }
    for (const item of checkpoints) {
      if (Math.abs(item.t - t) > 0.26) continue;
      const anchor = checkpointAnchor(item, byId);
      if (!anchor) continue;
      if (anchor.box) {
        points.push({ id: item.id, kind: 'checkpoint', box: anchor.box, label: anchor.label });
      } else {
        const [x, y] = projectPoint(anchor.world, cam);
        if (!onScreen(x, y)) continue;
        points.push({
          id: item.id,
          kind: 'checkpoint',
          x: round2(x),
          y: round2(y),
          label: anchor.label,
        });
      }
    }
    return { t, file: frameFileName(t), cameraFrame: cam.index, points };
  });
  return { frames };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function quantile(sorted, q) {
  if (!sorted.length) return null;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round((sorted.length - 1) * q)));
  return sorted[i];
}

function mean(values) {
  if (!values.length) return null;
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function num(row, key) {
  if (row[key] == null || row[key] === '') return null;
  const n = Number(row[key]);
  return Number.isFinite(n) ? n : null;
}

function summarize(score, run, elapsed) {
  const frames = (score.frames || []).filter((row) => !row.missing && num(row, 'ssim') != null);
  const ssim = frames.map((row) => num(row, 'ssim')).sort((a, b) => a - b);
  const psnr = frames.map((row) => num(row, 'psnr')).filter((v) => v != null).sort((a, b) => a - b);
  const offset = frames.map((row) => {
    const dx = num(row, 'offset_dx');
    const dy = num(row, 'offset_dy');
    if (dx == null || dy == null) return null;
    return { t: Number(row.t), dx, dy, px: Math.hypot(dx, dy), response: num(row, 'offset_response') };
  }).filter(Boolean);
  const offsetPx = offset.map((item) => item.px).sort((a, b) => a - b);
  const worstSsim = [...frames].sort((a, b) => num(a, 'ssim') - num(b, 'ssim')).slice(0, 10)
    .map((row) => ({
      t: Number(row.t),
      file: row.file,
      ssim: num(row, 'ssim'),
      psnr: num(row, 'psnr'),
      offsetPx: (() => {
        const dx = num(row, 'offset_dx');
        const dy = num(row, 'offset_dy');
        return dx == null || dy == null ? null : round2(Math.hypot(dx, dy));
      })(),
    }));

  const checks = [];
  for (const frame of score.projection || []) {
    const global = offset.find((item) => Math.abs(item.t - frame.t) < 0.001);
    for (const point of frame.points || []) {
      if (point.dx == null) continue;
      const absPx = Math.hypot(point.dx, point.dy);
      const residual = global
        ? Math.hypot(point.dx - global.dx, point.dy - global.dy)
        : null;
      checks.push({
        t: frame.t,
        id: point.id,
        kind: point.kind,
        label: point.label ?? point.id,
        dx: point.dx,
        dy: point.dy,
        absPx: round2(absPx),
        response: point.response,
        residualPx: residual == null ? null : round2(residual),
        x: point.x ?? null,
        y: point.y ?? null,
      });
    }
  }
  const locked = checks.filter((item) => (item.response ?? 0) >= 0.35);
  const lockedPx = locked.map((item) => item.absPx).sort((a, b) => a - b);
  const worstShift = [...locked].sort((a, b) => b.absPx - a.absPx).slice(0, 10);

  return {
    run,
    generatedAt: new Date().toISOString(),
    frames: frames.length,
    missing: (score.frames || []).filter((row) => row.missing).map((row) => row.file),
    elapsedSec: round2(elapsed),
    ssim: {
      mean: mean(ssim) == null ? null : Number(mean(ssim).toFixed(4)),
      p50: quantile(ssim, 0.5) == null ? null : Number(quantile(ssim, 0.5).toFixed(4)),
      p05: quantile(ssim, 0.05) == null ? null : Number(quantile(ssim, 0.05).toFixed(4)),
      min: ssim[0] ?? null,
    },
    psnr: {
      mean: mean(psnr) == null ? null : Number(mean(psnr).toFixed(3)),
      p50: quantile(psnr, 0.5),
      min: psnr[0] ?? null,
    },
    offsetPx: {
      available: score.offsetAvailable !== false && offset.length > 0,
      note: score.offsetError || null,
      mean: mean(offsetPx) == null ? null : Number(mean(offsetPx).toFixed(3)),
      p50: quantile(offsetPx, 0.5) == null ? null : Number(quantile(offsetPx, 0.5).toFixed(3)),
      p95: quantile(offsetPx, 0.95) == null ? null : Number(quantile(offsetPx, 0.95).toFixed(3)),
      max: offsetPx.length ? Number(offsetPx[offsetPx.length - 1].toFixed(3)) : null,
    },
    worstSsim,
    projection: {
      method: 'Project layout landmarks and checkpoint anchors with the camera track, then phase-correlate that window between the reference and the replica. dx, dy is how far the replica patch sits relative to the reference. residualPx subtracts the frame global offset. response below 0.35 is not locked (placeholder art against the photo).',
      samples: checks.length,
      locked: locked.length,
      medianAbsPx: quantile(lockedPx, 0.5) == null ? null : Number(quantile(lockedPx, 0.5).toFixed(2)),
      p95AbsPx: quantile(lockedPx, 0.95) == null ? null : Number(quantile(lockedPx, 0.95).toFixed(2)),
      worst: worstShift,
      frames: (score.projection || []).map((frame) => ({
        t: frame.t,
        file: frame.file,
        points: (frame.points || []).map((point) => ({
          id: point.id,
          kind: point.kind,
          onScreen: point.onScreen !== false,
          x: point.x ?? null,
          y: point.y ?? null,
          dx: point.dx ?? null,
          dy: point.dy ?? null,
          response: point.response ?? null,
        })),
      })),
    },
  };
}

function copyTree(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  fs.cpSync(src, dest, { recursive: true });
}

function syncStore(run, compareDir) {
  const dest = path.join(STORE, 'internal', 'compare', run);
  fs.mkdirSync(dest, { recursive: true });
  for (const name of ['pairs-small', 'sheets', 'keyframes']) {
    const src = path.join(compareDir, name);
    if (fs.existsSync(src)) copyTree(src, path.join(dest, name));
  }
  for (const name of ['metrics.csv', 'summary.json']) {
    const src = path.join(compareDir, name);
    if (fs.existsSync(src)) fs.copyFileSync(src, path.join(dest, name));
  }
  const video = path.join(compareDir, 'side-by-side.mp4');
  if (fs.existsSync(video)) fs.copyFileSync(video, path.join(dest, 'side-by-side.mp4'));
  return dest;
}

function runScore(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('python3', [
      path.join(root, 'tools', 'compare', 'score.py'),
      '--ref', args.ref,
      '--replica', args.replica,
      '--out', args.out,
      '--projection', args.projection,
      '--keyframes', args.keyframes,
    ], { stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`score.py exit ${code}`));
    });
  });
}

function keyframeNames(refDir) {
  const dir = path.resolve(refDir, '..');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((name) => /^t\d+\.\d+s\.png$/.test(name)).sort();
}

async function main() {
  const args = parseArgs(process.argv);
  const started = Date.now();
  if (!fs.existsSync(args.refDir)) throw new Error(`reference frames not found: ${args.refDir}`);
  const uniform = uniformSampleTimes(0.5, 77.5);
  const keys = keyframeNames(args.refDir);
  const keyTimes = keys.map((name) => Number(name.slice(1, -5)));
  const times = [...new Set([...uniform, ...keyTimes])].sort((a, b) => a - b);

  const captureDir = path.join(root, 'out', 'capture', args.run);
  const compareDir = path.join(root, 'out', 'compare', args.run);
  fs.mkdirSync(captureDir, { recursive: true });
  fs.mkdirSync(compareDir, { recursive: true });

  const { server } = await listen(args.port);
  const browser = await launchBrowser();
  let videoReport = null;
  try {
    const page = await openCapturePage(browser, server.address().port);
    if (args.verify) {
      await verifyDeterministic(page);
      console.log('determinism ok');
    }
    for (let i = 0; i < times.length; i += 1) {
      const t = times[i];
      const name = frameFileName(t);
      const buf = await grab(page, t);
      const size = pngSize(buf);
      if (size.width !== 720 || size.height !== 1280) {
        throw new Error(`${name} is ${size.width}x${size.height}`);
      }
      fs.writeFileSync(path.join(captureDir, name), buf);
      if (i % 10 === 0 || i === times.length - 1) console.log(`capture ${i + 1}/${times.length} ${name}`);
    }
    await browser.close();

    const layout = readJson(path.join(root, 'data', 'layout.json'));
    const track = readJson(path.join(root, 'src', 'timeline', 'data', 'camera-track.json'));
    const checkpoints = readJson(path.join(root, 'src', 'timeline', 'data', 'checkpoints.json')).items ?? [];
    const projection = buildProjection({ times, layout, track, checkpoints });
    const projectionPath = path.join(compareDir, 'projection.json');
    fs.writeFileSync(projectionPath, JSON.stringify(projection));
    await runScore({
      ref: args.refDir,
      replica: captureDir,
      out: compareDir,
      projection: projectionPath,
      keyframes: keys.join(','),
    });

    const score = readJson(path.join(compareDir, 'score.json'));
    const elapsed = (Date.now() - started) / 1000;
    const summary = summarize(score, args.run, elapsed);
    fs.writeFileSync(path.join(compareDir, 'summary.json'), JSON.stringify(summary, null, 2));
    const viewer = fs.readFileSync(path.join(root, 'tools', 'compare', 'viewer.html'), 'utf8')
      .replaceAll('__RUN__', args.run)
      .replace('__FRAMES__', JSON.stringify(uniform.map(frameFileName)));
    fs.writeFileSync(path.join(compareDir, 'viewer.html'), viewer);
    fs.rmSync(projectionPath, { force: true });

    if (args.video) {
      const videoBrowser = await launchBrowser();
      try {
        const page = await openCapturePage(videoBrowser, server.address().port);
        videoReport = await renderSideBySide({ page, run: args.run });
      } finally {
        await videoBrowser.close();
      }
      summary.video = {
        path: path.relative(root, videoReport.path),
        width: videoReport.width,
        height: videoReport.height,
        frames: videoReport.frames,
        durationSec: Number(videoReport.duration.toFixed(3)),
        audioTracks: videoReport.audioTracks,
        audioStartSec: videoReport.audioStart,
      };
      summary.elapsedSec = round2((Date.now() - started) / 1000);
      fs.writeFileSync(path.join(compareDir, 'summary.json'), JSON.stringify(summary, null, 2));
    }
  } finally {
    await browser.close().catch(() => {});
    server.close();
  }

  if (args.sync) {
    const dest = syncStore(args.run, compareDir);
    console.log(`synced ${dest}`);
  }
  const summary = readJson(path.join(compareDir, 'summary.json'));
  console.log(JSON.stringify({
    run: args.run,
    frames: summary.frames,
    ssimMean: summary.ssim.mean,
    offsetP50: summary.offsetPx.p50,
    projectionLocked: summary.projection.locked,
    elapsedSec: summary.elapsedSec,
    video: summary.video ?? null,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
