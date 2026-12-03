/**
 * OWNER: WP09
 * 演员的显示状态，全部是 world 的纯函数（seek 后直接得到同一画面），只读不写回。
 *
 * toolView：视频里镰刀 / 割草器只在麦田里拿出来（t02.50、t20.50、t48.50），
 * 田外双手空着（t13.00、t58.50）。sim 目前只要有工具就 toolDeployed = true、移动就报 harvest，
 * 这里按演员或刀盘是否在麦田里决定显示工具与否，并把姿态改回 run / idle。
 *
 * facingView：sim 只在顾客沿 follow 轨迹移动时写 facing；排队的、离场的保持出生时的 0。
 * 视频里排队的人面朝队头（t13.00），离场的人朝着走的方向，这里按队列折线 / 离场折线算。
 *
 * heroMotion：回放里主角 facing 取自单 tick 速度，停步时轨迹抖动会把朝向翻过来
 * （t13.00、t58.50 视频里面朝左下，单 tick 速度给的是右上）。这里在实测轨迹上取以 t 为中心
 * 0.2 s 的位移：够快就用它的方向，否则往回找最近一段真在走的方向；速度也用这个窗口，
 * 停下交付时不再原地跑步。可玩模式（input 控制）直接用 sim 的值。
 */

import { actorInField } from '../../sim/wheat.js';
import { pointAtDistance } from '../../sim/geom.js';
import { sampleHero } from '../../timeline/loaders.js';
import { toolHeadOffset } from '../../models/characters/tools.js';

const MOVING = 0.15;
const WINDOW = 0.1;
const WALKING = 0.9;
const STANDING = 0.6;
const LOOKBACK = 90;

function windowed(track, t) {
  const a = sampleHero(track, Math.max(0, t - WINDOW));
  const b = sampleHero(track, t + WINDOW);
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  return { dx, dz, speed: Math.hypot(dx, dz) / (2 * WINDOW) };
}

/** @returns {{ facing: number, speed: number }} */
export function heroMotion(world, actor) {
  const track = world.tracks?.hero;
  if (actor.id !== 'hero' || actor.controller !== 'scripted' || !track) {
    return { facing: actor.facing, speed: actor.anim?.speed ?? 0 };
  }
  const now = windowed(track, world.t);
  if (now.speed >= WALKING) return { facing: Math.atan2(now.dx, now.dz), speed: now.speed };
  for (let k = 1; k <= LOOKBACK; k += 1) {
    const past = windowed(track, world.t - k / 30);
    if (past.speed >= WALKING) return { facing: Math.atan2(past.dx, past.dz), speed: now.speed };
  }
  return { facing: actor.facing, speed: now.speed };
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
  if ((record.state === 'queue' || record.state === 'atCounter') && record.path?.length > 1) {
    const along = record.state === 'atCounter' ? 0 : (record.queueIndex ?? 0) * (record.spacing ?? 0.6);
    const here = pointAtDistance(record.path, along + 0.1);
    const ahead = pointAtDistance(record.path, Math.max(0, along - 0.1));
    return heading(here, ahead, actor.facing);
  }
  return actor.facing;
}
