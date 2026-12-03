/**
 * OWNER: WP08 — 整文件替换。
 * 脚本演员的位置由轨迹直接写入，这里不积分。
 * input / ai 演员用 controller 写下的 vel 做欧拉积分。
 */

/** @param {import('./world.js').World} world @param {number} dt */
export function step(world, dt) {
  for (const actor of world.actors) {
    if (actor.controller === 'scripted') continue;
    actor.pos[0] += actor.vel[0] * dt;
    actor.pos[1] += actor.vel[1] * dt;
  }
}
