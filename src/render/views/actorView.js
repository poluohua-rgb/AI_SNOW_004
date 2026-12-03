/**
 * OWNER: WP09
 * 演员的显示状态，全部是 world 的纯函数（seek 后直接得到同一画面），只读不写回。
 *
 * 朝向和工具是否掏出来由模拟写入。这里只读 actor.facing / anim.speed，
 * 再按刀盘是否伸进麦田决定画不画工具。
 */

import { actorInField } from '../../sim/wheat.js';
import { pointAtDistance } from '../../sim/geom.js';
import { toolHeadOffset } from '../../models/characters/tools.js';

const MOVING = 0.15;
const STANDING = 0.6;

/** @returns {{ facing: number, speed: number }} */
export function heroMotion(world, actor) {
  return { facing: actor.facing, speed: actor.anim?.speed ?? 0 };
}

/**
 * @returns {{ tool: 'none'|'scythe3'|'mower4', mode: string }}
 */
export function toolView(world, actor) {
  const kind = actor.tool;
  const motion = heroMotion(world, actor);
  const moving = motion.speed > MOVING;
  let mode = actor.anim?.mode ?? 'idle';
  if (actor.id === 'hero' && (mode === 'run' || mode === 'harvest') && motion.speed < STANDING) mode = 'idle';
  // 原片 46.2 秒人还在工具垫上，手里没有刀盘；46.5 秒进了麦田并且在走，四刃才转起来。
  if (kind === 'mower4') {
    const [reach] = toolHeadOffset(kind, actor.body);
    const head = { pos: [actor.pos[0] + Math.sin(motion.facing) * reach, actor.pos[1] + Math.cos(motion.facing) * reach] };
    const inField = actorInField(world, actor) || actorInField(world, head);
    if (actor.toolDeployed && inField && moving) return { tool: 'mower4', mode: 'harvest' };
    return { tool: 'none', mode: moving ? 'run' : 'idle' };
  }
  const hasTool = actor.toolDeployed && (kind === 'scythe3' || kind === 'mower4');
  if (!hasTool) return { tool: 'none', mode: mode === 'harvest' ? (moving ? 'run' : 'idle') : mode };
  const [reach] = toolHeadOffset(kind, actor.body);
  const head = { pos: [actor.pos[0] + Math.sin(motion.facing) * reach, actor.pos[1] + Math.cos(motion.facing) * reach] };
  const inField = actorInField(world, actor) || actorInField(world, head);
  if (!inField) return { tool: 'none', mode: mode === 'harvest' ? (moving ? 'run' : 'idle') : mode };
  if (mode === 'run' || mode === 'harvest') return { tool: kind, mode: 'harvest' };
  return { tool: 'none', mode };
}

function heading(from, to, fallback) {
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  if (Math.hypot(dx, dz) < 1e-4) return fallback;
  return Math.atan2(dx, dz);
}

/** @returns {number} 弧度，前方 = (sin θ, cos θ) */
export function facingView(world, actor) {
  if (actor.id === 'hero') return heroMotion(world, actor).facing;
  if (actor.kind !== 'customer') return actor.facing;
  const record = world.customerById?.get(actor.id);
  if (!record || record.follow) return actor.facing;
  if (record.state === 'leaving' && record.exitPath?.length > 1) {
    const ahead = pointAtDistance(record.exitPath, (record.travel ?? 0) + 0.1);
    const here = pointAtDistance(record.exitPath, Math.max(0, (record.travel ?? 0) - 0.1));
    return heading(here, ahead, actor.facing);
  }
  if (record.state === 'queue' || record.state === 'atCounter') return actor.facing;
  return actor.facing;
}
