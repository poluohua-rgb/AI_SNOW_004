/**
 * OWNER: WP12 — 轨迹加载和插值。WP00 的初版：文件缺失时用确定性假轨迹，
 * 这样 WP01 还没合并时回放也能播完 77.667s。
 *
 * 假轨迹不是视频测量。WP01 放入 camera-track.json / hero-track.json 后，
 * loadTracks() 会自动改用文件。不要把假轨迹写进 data/。
 *
 * 浏览器里：await loadTracks(script)
 * Node 测试里：createFallbackTracks()，不要 fetch。
 */

import { DURATION, PX_PER_UNIT, VIDEO_FPS } from '../config/units.js';
import { CAMERA, cameraTargetForHero } from '../config/camera.js';

/**
 * 在一条 [x, z] 序列上按时间线性插值。null 表示这帧没有样本，保持相邻有效点。
 * @param {([number, number]|null)[]} frames
 * @param {number} fps
 * @param {number} t
 * @returns {[number, number]}
 */
export function sampleSeries(frames, fps, t) {
  if (!frames?.length) return [0, 0];
  const x = t * fps;
  const i0 = Math.max(0, Math.floor(x));
  const frac = x - Math.floor(x);
  const i1 = i0 + 1;
  const a = lookup(frames, i0);
  const b = lookup(frames, i1);
  if (!a) return b ?? [0, 0];
  if (!b) return a;
  return [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac];
}

function lookup(frames, index) {
  const clamped = Math.min(frames.length - 1, index);
  const direct = frames[clamped];
  if (direct) return direct;
  for (let i = clamped; i >= 0; i -= 1) if (frames[i]) return frames[i];
  for (let i = clamped; i < frames.length; i += 1) if (frames[i]) return frames[i];
  return null;
}

/** 主角轨迹用 smoothed，相机轨迹用 target。 */
export function sampleHero(track, t) {
  return sampleSeries(track.smoothed ?? track.pos ?? [], track.fps, t);
}

export function sampleCameraTarget(track, t) {
  return sampleSeries(track.target ?? [], track.fps, t);
}

/**
 * 一条绕院子的 8 字形，相机目标点由主角位置反推，使脚底落在 (360, 704)。
 * @param {number} [duration]
 * @param {number} [fps]
 */
export function createFallbackTracks(duration = DURATION, fps = VIDEO_FPS) {
  const frames = Math.round(duration * fps);
  const pos = [];
  const target = [];
  const confidence = [];
  for (let i = 0; i < frames; i += 1) {
    const t = i / fps;
    const ang = (t * Math.PI * 2) / 16;
    const x = 1.6 * Math.sin(ang);
    const z = 1.05 * Math.sin(ang * 2);
    pos.push([x, z]);
    target.push(cameraTargetForHero(x, z));
    confidence.push(1);
  }
  return {
    fallback: true,
    hero: { fps, pos, smoothed: pos.map((p) => [p[0], p[1]]), confidence: confidence.slice() },
    camera: {
      fps,
      frames,
      pitchDeg: CAMERA.pitchDeg,
      pxPerUnit: PX_PER_UNIT,
      target,
      confidence,
    },
  };
}

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

/**
 * 只读 target、smoothed、pos、fps。screen、zoom、detected、yawDeg、scale 这些
 * 比架构 §4.9 多出来的字段留在对象上，回放不看它们。
 * 文件在的时候回放相机用 camera.target，不要改成假轨迹。
 * @param {{ tracks: { camera: string, hero: string } }} script
 */
/** Node 回放把已经 import 进来的测量轨迹装上，不走 fetch。 */
export function replayTracks(camera, hero) {
  return { camera, hero, fallback: false };
}

export async function loadTracks(script) {
  try {
    const camera = await fetchJson(script.tracks.camera);
    const hero = await fetchJson(script.tracks.hero);
    if (!camera?.target?.length || !hero?.smoothed?.length) {
      throw new Error('track file missing samples');
    }
    return { camera, hero, fallback: false };
  } catch {
    const fallback = createFallbackTracks(script.meta?.duration);
    return { camera: fallback.camera, hero: fallback.hero, fallback: true };
  }
}
