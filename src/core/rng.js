/**
 * 冻结随机（WP00）。sim、贴图、特效禁止 Math.random。
 *
 * rng(streamName, seed, entityId) 返回 mulberry32 流，范围 [0, 1)。
 * 种子 = hash(seed + '|' + streamName + '|' + entityId)。
 * 每个子系统一条流（'wheat.layout'、'debris'、'milk.scatter'、'snow'…），
 * 一条流多取几个数不会影响别的流。
 *
 * texCache 用贴图名当 streamName，所以同名贴图像素稳定。
 */

import { SEED } from '../config/units.js';
import { fnv1a } from './math.js';

export function hashString(text) {
  return fnv1a(String(text));
}

/** @param {number} seed 任意整数，内部会转成 uint32 */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * @param {string} streamName
 * @param {number} [seed] 默认 units.SEED（4004），一般传 world.meta.seed
 * @param {string|number} [entityId]
 * @returns {() => number}
 */
export function rng(streamName, seed = SEED, entityId = '') {
  const h = hashString(`${seed}|${streamName}|${entityId}`);
  return mulberry32(h);
}
