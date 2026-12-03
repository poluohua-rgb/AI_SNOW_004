/**
 * 原片量到的角色脚点。回放按队列槽位采样；试玩不读这份数据。
 * 坐标是世界坐标，不跟着后来的静态物体挪。
 */

import tracks from './data/actor-tracks.json' with { type: 'json' };

const SLOTS = tracks.customers?.slots ?? [];

/**
 * @param {number} slot 0 是离柜台最近的那个人
 * @param {number} t
 * @returns {{ x: number, z: number, face: number, mode: string } | null}
 */
export function sampleCustomerSlot(slot, t) {
  const series = SLOTS[slot];
  if (!series?.length) return null;
  let prev = null;
  let next = null;
  for (const point of series) {
    if (point.t <= t + 1e-4) prev = point;
    else {
      next = point;
      break;
    }
  }
  // 只在相邻样本之间插值。镜头把队伍带出画面的那几秒（含 45–53）停在最后一只靴底上，
  // 不把人从旧位置滑过院子。
  if (prev && next && next.t - prev.t <= 0.4) {
    const u = (t - prev.t) / (next.t - prev.t);
    return {
      x: prev.x + (next.x - prev.x) * u,
      z: prev.z + (next.z - prev.z) * u,
      face: u < 0.5 ? prev.face : next.face,
      mode: u < 0.5 ? prev.mode : next.mode,
      held: false,
    };
  }
  if (prev) return { ...prev, held: true };
  if (next && next.t - t <= 0.2) return { ...next, held: false };
  return null;
}
