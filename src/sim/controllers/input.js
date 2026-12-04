/**
 * OWNER: WP08。
 * app 每帧把摇杆/键盘写成 world.command.axis，单位是世界 xz 的速度（单位/秒）。
 * 人在麦田里且拿着工具时，速度按收割比例放慢。
 */

import { GAMEPLAY } from '../../config/gameplay.js';
import { actorInField } from '../wheat.js';

const HOLD_SPEED = 0.05;

/**
 * @param {import('../world.js').World} world
 * @param {import('../../contracts.js').Actor} actor
 */
export function stepActor(world, actor) {
  const axis = world.command?.axis ?? [0, 0];
  const harvesting = actor.toolDeployed && actor.tool !== 'none' && actorInField(world, actor);
  const scale = harvesting ? GAMEPLAY.harvestSpeedScale : 1;
  actor.vel[0] = axis[0] * scale;
  actor.vel[1] = axis[1] * scale;
  const speed = Math.hypot(actor.vel[0], actor.vel[1]);
  actor.anim.speed = speed;
  if (speed > HOLD_SPEED) {
    actor.anim.mode = harvesting ? 'harvest' : 'run';
    actor.facing = Math.atan2(actor.vel[0], actor.vel[1]);
  } else {
    actor.anim.mode = harvesting ? 'harvest' : 'idle';
  }
}
