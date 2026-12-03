/**
 * OWNER: WP08 — 整文件替换。
 * 回放时主角位置 = 轨迹插值。速度低于 0.05 单位/秒时保持上一次朝向。
 * 朝向 θ 满足前向 (sin θ, 0, cos θ)，所以 θ = atan2(vx, vz)。
 */

import { sampleHero } from '../../timeline/loaders.js';

const HOLD_SPEED = 0.05;

/**
 * @param {import('../world.js').World} world
 * @param {import('../../contracts.js').Actor} actor
 */
export function stepActor(world, actor) {
  if (actor.id !== 'hero' || !world.tracks?.hero) return;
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
