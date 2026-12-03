/**
 * 冰滑道摆位。不引 three，模拟和组装都能读。
 * 两端都是所属站点多边形角点加偏移，牛棚、冰池、鸡舍再挪，滑道跟着走。
 * pool1：牛棚左下前角外侧，接到 pool1 最左（左上）缺口。
 * pool2：缺口尖偏向鸡舍原点，下端落在缺口根部。扩建前由组装把节点标成 locked。
 */

function stationById(layout, id) {
  return (layout?.stations ?? []).find((item) => item.id === id) ?? null;
}

/** 左下前角：x 最小，同一条左边上取 z 较大的那只。 */
function frontLeft(station) {
  const poly = station?.polygon ?? [];
  let best = null;
  for (const p of poly) {
    if (!best || p[0] < best[0] - 1e-6 || (Math.abs(p[0] - best[0]) <= 1e-6 && p[1] > best[1])) best = p;
  }
  const pos = station?.pos ?? [0, 0, 0];
  return best ?? [pos[0], pos[2] ?? 0];
}

function minXVertex(station) {
  const poly = station?.polygon ?? [];
  let best = null;
  for (const p of poly) {
    if (!best || p[0] < best[0]) best = p;
  }
  const pos = station?.pos ?? [0, 0, 0];
  return best ?? [pos[0], pos[2] ?? 0];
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
  pool1: { drop: 0.14, topY: 0.22, fromOffset: [0.388, -0.208], toOffset: [0.18, -0.042] },
  pool2: { drop: 0.14, topY: 0.26, fromOffset: [0, 0.08], toOffset: [0, -0.04] },
};

/**
 * 滑道口那几只的落点，相对滑道下端的 [dx, dz, yaw]。
 * pool1 的形状按 t=30 原片口部的散躺量出来，锚在池的最左顶点上。
 */
export const MOUTH_OFFSETS = Object.freeze({
  pool1: Object.freeze([
    Object.freeze([-0.023, -0.175, 0.4]),
    Object.freeze([-0.011, 0.09, 1.7]),
    Object.freeze([-0.316, -0.064, 2.5]),
    Object.freeze([-0.24, 0.212, 0.9]),
    Object.freeze([0.19, 0.038, 1.5]),
    Object.freeze([-0.18, 0.02, 2.2]),
    Object.freeze([-0.241, 0.41, 0.6]),
  ]),
  pool2: Object.freeze([
    Object.freeze([0.08, 0.06, 0.4]),
    Object.freeze([-0.1, 0.1, 1.6]),
    Object.freeze([0.12, -0.04, 2.4]),
    Object.freeze([-0.06, 0.14, 0.7]),
  ]),
});

/** @returns {{ origin: number[], rotY: number, length: number, drop: number, topY: number }} */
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
    from = add2(frontLeft(stationById(layout, 'shed1')), spec.fromOffset);
    to = add2(minXVertex(stationById(layout, 'pool1')), spec.toOffset);
  }
  const dx = to[0] - from[0];
  const dz = to[1] - from[1];
  return {
    origin: [from[0], 0, from[1]],
    rotY: Math.atan2(dx, dz),
    length: Math.max(0.2, Math.hypot(dx, dz)),
    drop: spec.drop,
    topY: spec.topY,
    end: [to[0], to[1]],
  };
}

export function chuteEndXZ(spec) {
  if (spec?.end) return spec.end;
  const s = Math.sin(spec.rotY);
  const c = Math.cos(spec.rotY);
  return [spec.origin[0] + spec.length * s, spec.origin[2] + spec.length * c];
}
