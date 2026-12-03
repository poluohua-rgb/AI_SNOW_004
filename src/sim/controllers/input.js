/**
 * OWNER: WP08 — 整文件替换。
 * app 每帧把摇杆/键盘写成 world.command.axis，单位是世界 xz 的速度（单位/秒）。
 * 本系统只写 vel 和朝向，位移在 movement 里积分。
 */

const HOLD_SPEED = 0.05;

/**
 * @param {import('../world.js').World} world
 * @param {import('../../contracts.js').Actor} actor
 */
export function stepActor(world, actor) {
  const axis = world.command?.axis ?? [0, 0];
  actor.vel[0] = axis[0];
  actor.vel[1] = axis[1];
  const speed = Math.hypot(axis[0], axis[1]);
  actor.anim.speed = speed;
  actor.anim.mode = speed > HOLD_SPEED ? 'run' : 'idle';
  if (speed > HOLD_SPEED) actor.facing = Math.atan2(axis[0], axis[1]);
}
