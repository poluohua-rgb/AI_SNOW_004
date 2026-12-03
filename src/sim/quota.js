/**
 * OWNER: WP08。配额按时间均匀铺开，区间结束时恰好 N 件。
 * 产出点用最近一次割麦或吃草的位置；没有机会时落到演员或工位上。
 */

export function dueCount(quota, t) {
  if (!quota || !(quota.total > 0)) return 0;
  if (t < quota.t0 - 1e-9) return 0;
  if (!(quota.until > quota.t0) || t >= quota.until - 1e-9) return quota.total;
  const u = (t - quota.t0) / (quota.until - quota.t0);
  return Math.min(quota.total, Math.floor(u * quota.total + 1e-9));
}

/** @param {(quota: object) => boolean} spawnOne 成功产出一件时返回 true */
export function pumpQuota(quota, t, spawnOne) {
  if (!quota) return;
  const due = dueCount(quota, t);
  let guard = 0;
  while (quota.spawned < due && guard < 256) {
    guard += 1;
    if (!spawnOne(quota)) break;
    quota.spawned += 1;
  }
}
