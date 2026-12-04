/**
 * OWNER: WP09（动物绑定由 WP04 接）
 * 模拟状态 -> 动物 update 参数。纯函数，只读 world，不写。
 *
 * 牛：所在牛舍任一槽里有麦捆、或这头牛刚吃过一捆（eatNext 还在本次进食间隔里）就算在吃；
 *     点头相位按 GAMEPLAY.eatInterval（0.5 s）走，相邻两头错 0.17。
 * 鸡：鸡舍锁着时 reveal = 0（整只藏起）；鸡舍入画（回放 flags.coopAt，试玩仍用 expansion:unlock）
 * 前 0.15 s 起逐只错 0.06 s 落位，0.5 s 落完。
 *     平时卧着（t72.00 里看不见腿），各自 0.6–1.0 s 一拍错相拍翅，偶尔顺带小跳。
 */

import { Events } from '../../contracts.js';
import { GAMEPLAY } from '../../config/gameplay.js';

const REVEAL_TIME = 0.5;
const REVEAL_STAGGER = 0.06;
const COW_STAGGER = 0.17;

function hash01(i, salt) {
  const x = Math.sin((i + 1) * 57.3 + salt * 197.1) * 43758.5453;
  return x - Math.floor(x);
}

function lastEventTime(world, name) {
  const log = world.bus?.log;
  if (!log) return null;
  for (let i = log.length - 1; i >= 0; i -= 1) {
    if (log[i].name === name && Number.isFinite(log[i].payload?.t)) return log[i].payload.t;
  }
  return null;
}

function troughFed(world, stationId) {
  for (const stack of world.stacks ?? []) {
    if (stack.stationId === stationId && stack.type === 'bale' && stack.items.length > 0) return true;
  }
  return false;
}

/**
 * @param {any} world
 * @param {{ stationId: string, index: number }} entry
 * @returns {{ eating: boolean, phase: number, mealProgress?: number, mouthOffset?: number }}
 */
export function cowView(world, entry) {
  const key = `${entry.stationId}:${entry.index}`;
  if (world.mode === 'play') {
    const meal = world.cowMeals.get(key);
    if (!meal || world.t < meal.startsAt || world.t >= meal.finishAt) return { eating: false, phase: 0 };
    return {
      eating: true,
      phase: 0,
      mealProgress: (world.t - meal.startsAt) / (meal.finishAt - meal.startsAt),
      mouthOffset: meal.mouthOffset,
    };
  }
  const interval = GAMEPLAY.eatInterval || 0.5;
  const next = world.eatNext?.[key];
  const justAte = Number.isFinite(next) && next < 1e8 && world.t < next;
  const eating = justAte || troughFed(world, entry.stationId);
  const phase = (((world.t / interval + entry.index * COW_STAGGER) % 1) + 1) % 1;
  return { eating, phase };
}

/** 本只鸡的拍翅周期（秒）。 */
export function chickenPeriod(index) {
  return 0.6 + hash01(index, 1) * 0.4;
}

/**
 * @param {any} world
 * @param {{ stationId: string, index: number }} entry
 * @returns {{ flap: boolean, phase: number, cycle: number, reveal: number, sit: boolean }}
 */
export function chickenView(world, entry) {
  const locked = Boolean(world.locked?.has(entry.stationId));
  // 回放以鸡舍解锁为落位起点，并提前 0.15 s，让入画那一拍已经有前几只。
  const t0 = Number.isFinite(world.flags?.coopAt)
    ? world.flags.coopAt - 0.15
    : lastEventTime(world, Events.EXPANSION_UNLOCK);
  let reveal = locked ? 0 : 1;
  if (!locked && t0 != null) {
    const u = (world.t - t0 - entry.index * REVEAL_STAGGER) / REVEAL_TIME;
    reveal = Math.min(1, Math.max(0, u));
  }
  const period = chickenPeriod(entry.index);
  const k = world.t / period + hash01(entry.index, 2);
  const cycle = Math.floor(k);
  return { flap: reveal >= 1, phase: k - cycle, cycle, reveal, sit: true };
}
