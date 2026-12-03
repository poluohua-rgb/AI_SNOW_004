/**
 * OWNER: WP08。帮手和黄衣顾客的关键帧不是等间隔采样，按 t 插值。
 */

export function sampleKeys(keys, t) {
  if (!keys?.length) return null;
  const first = keys[0];
  if (t <= first.t) return frameAt(first, first, 0);
  const last = keys[keys.length - 1];
  if (t >= last.t) return frameAt(last, last, 0);
  let lo = 0;
  let hi = keys.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (keys[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = keys[lo];
  const b = keys[hi];
  const u = (t - a.t) / ((b.t - a.t) || 1);
  return frameAt(a, b, u);
}

function frameAt(a, b, u) {
  return {
    x: a.x + ((b.x ?? a.x) - a.x) * u,
    z: a.z + ((b.z ?? a.z) - a.z) * u,
    mode: a.mode,
    tool: a.tool ?? b.tool,
    face: a.face,
  };
}
