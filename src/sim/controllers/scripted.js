/**
 * OWNER: WP08。
 * 回放时主角位置 = 轨迹插值。速度低于 0.05 单位/秒时保持上一次朝向。
 * 朝向 θ 满足前向 (sin θ, 0, cos θ)，所以 θ = atan2(vx, vz)。
 * 帮手有关键帧时同样插值，没有就留在出生点。
 */

import { sampleHero } from '../../timeline/loaders.js';
import { actorInField } from '../wheat.js';
import { sampleKeys } from '../tracks.js';

const HOLD_SPEED = 0.05;
/** 低于这个速度视为停下。单 tick 的轨迹抖动不能拿来当朝向。 */
const WALKING = 0.9;
const WINDOW = 0.1;

/**
 * @param {import('../world.js').World} world
 * @param {import('../../contracts.js').Actor} actor
 */
export function stepActor(world, actor) {
  if (actor.id !== 'hero') {
    const keys = world.helperKeys?.[actor.id];
    if (keys?.length) applyKeys(world, actor, keys);
    return;
  }
  if (!world.tracks?.hero) return;
  const next = sampleHero(world.tracks.hero, world.t);
  const prev = sampleHero(world.tracks.hero, Math.max(0, world.t - 1 / world.hz));
  const vx = (next[0] - prev[0]) * world.hz;
  const vz = (next[1] - prev[1]) * world.hz;
  actor.pos[0] = next[0];
  actor.pos[1] = next[1];
  actor.vel[0] = vx;
  actor.vel[1] = vz;
  const slide = windowed(world.tracks.hero, world.t);
  actor.anim.speed = slide.speed;
  actor.facing = trackFacing(world.tracks.hero, world.t, actor.facing);
  const near = nearestCustomer(world, actor);
  const close = near != null && (slide.speed < WALKING || near.dist < 1.9);
  actor.serving = close;
  if (close) actor.facing = readableFacing(near.angle);
  if (actor.anim.mode !== 'harvest') actor.anim.mode = slide.speed >= WALKING ? 'run' : 'idle';
  settleTool(world, actor, slide.speed);
}

function applyKeys(world, actor, keys) {
  const sample = sampleKeys(keys, world.t);
  const prev = sampleKeys(keys, Math.max(0, world.t - 1 / world.hz));
  if (!sample || !prev) return;
  const vx = (sample.x - prev.x) * world.hz;
  const vz = (sample.z - prev.z) * world.hz;
  actor.pos[0] = sample.x;
  actor.pos[1] = sample.z;
  actor.vel[0] = vx;
  actor.vel[1] = vz;
  const speed = Math.hypot(vx, vz);
  actor.anim.speed = speed;
  if (sample.tool === 'scythe3' || sample.tool === 'mower4' || sample.tool === 'none') {
    actor.tool = sample.tool;
  }
  if (sample.mode === 'harvest' || sample.mode === 'upgrade') actor.anim.mode = 'harvest';
  else if (sample.mode === 'sell') actor.anim.mode = 'serve';
  else actor.anim.mode = speed > HOLD_SPEED ? 'run' : 'idle';
  const slide = keyDelta(keys, world.t);
  const near = nearestCustomer(world, actor);
  const close = near != null && (sample.mode === 'sell' || speed < WALKING || near.dist < 1.9);
  actor.serving = close;
  // 关键帧里的 face 是原片朝向，回放按它走。没有量到朝向时，卖货仍转向镜头能看见的一侧。
  if (Array.isArray(sample.face) && sample.face.length >= 2) {
    actor.facing = Math.atan2(sample.face[0], sample.face[1]);
  } else if (speed >= WALKING && slide.speed > HOLD_SPEED) {
    actor.facing = Math.atan2(slide.dx, slide.dz);
  } else if (close) {
    actor.facing = readableFacing(near.angle);
  }
  settleTool(world, actor, speed);
}

function keyDelta(keys, t) {
  const a = sampleKeys(keys, Math.max(0, t - WINDOW));
  const b = sampleKeys(keys, t + WINDOW);
  if (!a || !b) return { dx: 0, dz: 0, speed: 0 };
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  return { dx, dz, speed: Math.hypot(dx, dz) / (2 * WINDOW) };
}

function windowed(track, t) {
  const a = sampleHero(track, Math.max(0, t - WINDOW));
  const b = sampleHero(track, t + WINDOW);
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  return { dx, dz, speed: Math.hypot(dx, dz) / (2 * WINDOW) };
}

/** 鼻尖朝镜头的方向。服务时脸要能被看见，不能收成纯侧影。 */
const CAMERA_FACE = -Math.PI / 4;
const FACE_LIMIT = 50 * Math.PI / 180;

function readableFacing(angle) {
  let delta = Math.atan2(Math.sin(angle - CAMERA_FACE), Math.cos(angle - CAMERA_FACE));
  if (delta > FACE_LIMIT) delta = FACE_LIMIT;
  else if (delta < -FACE_LIMIT) delta = -FACE_LIMIT;
  return CAMERA_FACE + delta;
}

/** 柜台前 2.2 单位内的队首顾客。停下，或已经贴到 1.9 以内，就转向他们。 */
function nearestCustomer(world, actor) {
  let angle = null;
  let bestD = 2.2;
  for (const record of world.customers ?? []) {
    if (record.state !== 'atCounter') continue;
    const other = world.actor(record.actorId);
    if (!other) continue;
    const dx = other.pos[0] - actor.pos[0];
    const dz = other.pos[1] - actor.pos[1];
    const dist = Math.hypot(dx, dz);
    if (dist < bestD) {
      bestD = dist;
      angle = Math.atan2(dx, dz);
    }
  }
  return angle == null ? null : { angle, dist: bestD };
}

/** 够快就用窗口方向；停下时沿用上一段真正在走的方向。开场还没有过去可看，就用即将迈出的那一步。 */
function trackFacing(track, t, fallback) {
  const now = windowed(track, t);
  if (now.speed >= WALKING) return Math.atan2(now.dx, now.dz);
  for (let k = 1; k <= 90; k += 1) {
    const past = windowed(track, t - k / 30);
    if (past.speed >= WALKING) return Math.atan2(past.dx, past.dz);
  }
  for (let k = 1; k <= 24; k += 1) {
    const ahead = windowed(track, t + k / 30);
    if (ahead.speed >= WALKING) return Math.atan2(ahead.dx, ahead.dz);
  }
  return fallback;
}

/** 工具只在麦田里拿出来。田外（柜台、垫子）双手空着，姿态也不再是收割。 */
function settleTool(world, actor, speed) {
  const hasTool = actor.tool === 'scythe3' || actor.tool === 'mower4';
  actor.toolDeployed = hasTool && actorInField(world, actor);
  if (actor.toolDeployed) {
    if (actor.anim.mode === 'run' || actor.anim.mode === 'idle') actor.anim.mode = 'harvest';
    return;
  }
  if (actor.anim.mode === 'harvest') actor.anim.mode = speed >= WALKING ? 'run' : 'idle';
}
