/**
 * 冰滑道摆位。不引 three，模拟和组装都能读。
 * pool1：奶瓶沿集奶池一体成形的进奶口滚出，池沿由整个池的多边形生成。
 * pool2：缺口尖偏向鸡舍原点，下端落在缺口根部。扩建前由组装把节点标成 locked。
 */

import { DIMS } from './dims.js';

function stationById(layout, id) {
  return (layout?.stations ?? []).find((item) => item.id === id) ?? null;
}

function underCowshed(station) {
  const [x, , z] = station?.pos ?? [0, 0, 0];
  const yaw = station?.rotY ?? 0;
  const localX = DIMS.cowshed.outletX - 0.08;
  const localZ = DIMS.cowshed.zBack + DIMS.cowshed.depth - 0.43;
  return [x + localX * Math.cos(yaw) + localZ * Math.sin(yaw), z - localX * Math.sin(yaw) + localZ * Math.cos(yaw)];
}

/** 北侧缺口尖：z 最大的两只顶点的中点。 */
function notchTip(station) {
  const poly = [...(station?.polygon ?? [])];
  poly.sort((a, b) => b[1] - a[1]);
  if (poly.length < 2) return poly[0] ?? [0, 0];
  return [(poly[0][0] + poly[1][0]) / 2, (poly[0][1] + poly[1][1]) / 2];
}

/** 缺口敞向池心的那条口：尖以下、z 最高的一圈里，夹住尖的 x 的中点。 */
function notchBase(station) {
  const tip = notchTip(station);
  const below = (station?.polygon ?? []).filter((p) => p[1] < tip[1] - 0.05);
  below.sort((a, b) => b[1] - a[1]);
  if (below.length < 2) return below[0] ?? tip;
  const band = below.filter((p) => below[0][1] - p[1] < 0.08);
  band.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < band.length - 1; i += 1) {
    if (band[i][0] <= tip[0] && band[i + 1][0] >= tip[0]) {
      return [(band[i][0] + band[i + 1][0]) / 2, (band[i][1] + band[i + 1][1]) / 2];
    }
  }
  return [(band[0][0] + band[band.length - 1][0]) / 2, (band[0][1] + band[band.length - 1][1]) / 2];
}

function add2(p, d) {
  return [p[0] + d[0], p[1] + d[1]];
}

const SPECS = {
  pool1: { drop: 0, topY: DIMS.pool.iceY, integrated: true },
  pool2: { drop: 0.14, topY: 0.26, fromOffset: [0, 0.08], toOffset: [0, -0.04] },
};

/** @returns {{ origin: number[], end: number[], rotY: number, length: number, drop: number, topY: number, integrated?: boolean }} */
export function resolveChute(layout, key) {
  const spec = SPECS[key] ?? SPECS.pool1;
  let from;
  let to;
  if (key === 'pool2') {
    const pool = stationById(layout, 'pool2');
    const coop = stationById(layout, 'coop1');
    const tip = add2(notchTip(pool), spec.fromOffset);
    const coopXz = coop ? [coop.pos[0], coop.pos[2] ?? 0] : tip;
    from = [tip[0] * 0.75 + coopXz[0] * 0.25, tip[1] * 0.75 + coopXz[1] * 0.25];
    to = add2(notchBase(pool), spec.toOffset);
  } else {
    const pool = stationById(layout, 'pool1');
    from = underCowshed(stationById(layout, 'shed1'));
    to = pool?.inletExit ?? (pool ? [pool.pos[0], pool.pos[2]] : from);
  }
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  return {
    origin: [from[0], 0, from[1]],
    rotY: Math.atan2(dx, dz),
    length: Math.max(0.2, Math.hypot(dx, dz)),
    drop: spec.drop,
    topY: spec.topY,
    integrated: spec.integrated,
    end: [to[0], to[1]],
  };
}

export function chuteEndXZ(spec) {
  if (spec?.end) return spec.end;
  const s = Math.sin(spec.rotY);
  const c = Math.cos(spec.rotY);
  return [spec.origin[0] + spec.length * s, spec.origin[2] + spec.length * c];
}
