/**
 * 冻结数学（WP00）。sim、特效、时间线都用这里，不要各写一份缓动。
 *
 * damp：指数衰减，halfLife 秒后误差剩一半。
 *   y = target + (current - target) * 0.5 ** (dt / halfLife)
 * bezier2：二次贝塞尔。飞行物品的 p0/p1/p2 见 transfers.flightControl。
 */

export function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function lerp3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

/** @param {'linear'|'easeIn'|'easeOut'|'easeInOut'} name */
export function easing(name, t) {
  const x = clamp(t, 0, 1);
  switch (name) {
    case 'easeIn':
      return x * x;
    case 'easeOut':
      return 1 - (1 - x) * (1 - x);
    case 'easeInOut':
      return x < 0.5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2;
    case 'linear':
    default:
      return x;
  }
}

export function damp(current, target, halfLife, dt) {
  if (!(halfLife > 0) || !(dt > 0)) return target;
  const k = 0.5 ** (dt / halfLife);
  return target + (current - target) * k;
}

export function damp2(current, target, halfLife, dt) {
  return [damp(current[0], target[0], halfLife, dt), damp(current[1], target[1], halfLife, dt)];
}

/** 二次贝塞尔。p0、p1、p2 是等长数组。 */
export function bezier2(p0, p1, p2, t) {
  const u = 1 - t;
  const out = new Array(p0.length);
  for (let i = 0; i < p0.length; i += 1) {
    out[i] = u * u * p0[i] + 2 * u * t * p1[i] + t * t * p2[i];
  }
  return out;
}

/** FNV-1a 32 位，返回无符号整数。world.hash 用它。 */
export function fnv1a(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function quantize(n, step = 1000) {
  return Math.round(n * step);
}
