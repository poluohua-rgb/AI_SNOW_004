/**
 * OWNER: WP08。
 * 回放时主角位置 = 轨迹插值。速度低于 0.05 单位/秒时保持上一次朝向。
 * 朝向 θ 满足前向 (sin θ, 0, cos θ)，所以 θ = atan2(vx, vz)。
 * 帮手有关键帧时同样插值，没有就留在出生点。
 */

import { sampleHero } from '../../timeline/loaders.js';
import { sampleKeys } from '../tracks.js';

const HOLD_SPEED = 0.05;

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
  const speed = Math.hypot(vx, vz);
  actor.anim.speed = speed;
  actor.anim.mode = speed > HOLD_SPEED ? (actor.toolDeployed ? 'harvest' : 'run') : 'idle';
  if (speed > HOLD_SPEED) actor.facing = Math.atan2(vx, vz);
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
  if (speed > HOLD_SPEED) actor.facing = Math.atan2(vx, vz);
}
