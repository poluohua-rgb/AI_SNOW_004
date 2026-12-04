/**
 * OWNER: WP08。池面平躺奶瓶的摆位表：按瓶序号给池心局部 [x, z, yaw, lift]。
 * yaw 是瓶口在地面上的朝向（瓶口指向 [sin yaw, cos yaw]），lift 是压在别的瓶上抬起的高度。
 * 前 21 只的落点和朝向照 t=30、t=61 原片池里的散躺样子排（滑道口堆一团，往池心散开，
 * 有几只压着邻瓶），后面的是同样散法补的。数量仍由状态轨迹决定，这里只管第几只躺在哪。
 * 表是 pool1 的；pool2 的滑道口在北侧缺口，把表沿 z 翻过去用。
 */

import { pointInPoly } from './geom.js';

const LIFT = 0.045;

/** pool1 局部坐标，轴向同世界 x、z；滑道口那团在 z 小的一侧。 */
const POOL1 = Object.freeze([
  [-0.434, -0.757, -1.74, 0],
  [-0.25, -0.542, -1.56, 0],
  [0.306, -0.559, -2.66, 0],
  [0.506, -0.748, -1.96, 0],
  [0.095, -0.145, -0.88, 0],
  [-0.143, -0.004, 0.62, 0],
  [0.226, -0.588, -1.95, LIFT],
  [0.078, -0.483, 2.86, 0],
  [-0.055, -0.484, -0.03, LIFT],
  [0.226, -0.39, 1.33, 0],
  [-0.135, -0.236, -2.99, 0],
  [0.209, -0.077, 0.11, 0],
  [-0.202, 0.054, -2.68, 0],
  [0.184, 0.224, -1.91, 0],
  [-0.047, 0.242, 0.08, LIFT],
  [0.517, 0.209, -2.55, 0],
  [-0.006, 0.498, -0.99, 0],
  [-0.296, 0.739, 0.04, 0],
  [-0.322, -0.644, -0.76, LIFT],
  [-0.47, 1.13, -2.06, 0],
  [-0.522, 1.286, -1.82, LIFT],
  [0.36, -0.3, 0.9, 0],
  [0.05, -0.33, -2.2, LIFT],
  [-0.33, -0.35, 2.0, 0],
  [0.38, 0.02, -0.4, 0],
  [-0.38, 0.3, 1.2, 0],
  [0.3, 0.45, 2.7, 0],
  [-0.15, 0.95, -0.5, 0],
  [0.15, 0.75, 1.9, 0],
  [-0.6, 0.5, -1.2, 0],
  [0.55, -0.15, 2.3, 0],
  [-0.05, -0.62, 1.0, LIFT],
  [-0.62, -0.25, -2.4, 0],
  [0.45, 0.65, -1.4, 0],
  [-0.35, 1.45, 0.7, 0],
  [0.1, 1.1, -2.8, 0],
]);

/** 瓶身中心离池沿外边至少这么远：池沿宽 0.13，加上瓶身半径，瓶子贴着池沿内壁躺，原片里也是这样。 */
const EDGE = 0.19;
/** 瓶身半长和瓶两头离池沿外边的最小距离，免得斜躺的瓶头搭到池沿上。 */
const HALF = 0.11;
const END = 0.14;
/** 挪过位置的瓶离已摆好的瓶至少这么远，免得几只挪到同一个点上。 */
const GAP = 0.13;

function edgeDistance(x, z, poly) {
  let best = Infinity;
  for (let i = 0; i < poly.length; i += 1) {
    const [ax, az] = poly[i];
    const [bx, bz] = poly[(i + 1) % poly.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

function bottleFits(x, z, yaw, poly) {
  const ux = Math.sin(yaw) * HALF;
  const uz = Math.cos(yaw) * HALF;
  return pointInPoly(x, z, poly) && edgeDistance(x, z, poly) >= EDGE
    && [1, -1].every((s) => pointInPoly(x + s * ux, z + s * uz, poly)
      && edgeDistance(x + s * ux, z + s * uz, poly) >= END);
}

/** Give each visible part of the basin bottles before filling in the gaps. */
export function playPoolScatter(poly, origin) {
  if (!poly?.length) return [[0, 0, 0.4, 0]];
  const xs = poly.map(([x]) => x);
  const zs = poly.map(([, z]) => z);
  const minX = Math.min(...xs);
  const minZ = Math.min(...zs);
  const maxX = Math.max(...xs);
  const maxZ = Math.max(...zs);
  const gap = 0.22;
  const candidates = [];
  for (let row = 0, z = minZ + EDGE; z <= maxZ - EDGE; row += 1, z += gap) {
    for (let col = 0, x = minX + EDGE; x <= maxX - EDGE; col += 1, x += gap) {
      const px = x + (row % 2) * 0.09 + 0.025 * Math.sin(row * 4 + col * 2);
      const pz = z + 0.027 * Math.sin(col * 3 + row * 5);
      const yaw = (row * 2.17 + col * 3.31) % (2 * Math.PI);
      if (bottleFits(px, pz, yaw, poly)) candidates.push([px, pz, yaw, 0]);
    }
  }
  const placed = [];
  while (candidates.length) {
    let best = 0;
    let bestScore = -Infinity;
    for (const [i, [x, z]] of candidates.entries()) {
      const score = placed.length
        ? Math.min(...placed.map(([px, pz]) => (x - px) ** 2 + (z - pz) ** 2))
        : -((x - origin[0]) ** 2 + (z - origin[2]) ** 2);
      if (score > bestScore) {
        best = i;
        bestScore = score;
      }
    }
    placed.push(candidates.splice(best, 1)[0]);
  }
  if (!placed.length) return poolScatter(poly, origin);
  return placed.flatMap(([x, z, yaw], index) => {
    const point = [x - origin[0], z - origin[2], yaw, 0];
    const crossed = yaw + 1.15;
    if (index < 10 || index % 6 !== 4 || !bottleFits(x, z, crossed, poly)) return [point];
    return [point, [point[0], point[1], crossed, 0.075]];
  });
}

export function poolBottlePose(world, stack, slot) {
  const points = stack.layout.points;
  if (!points?.length) return { yaw: 0, lift: 0 };
  const [, , yaw, lift] = points[slot % points.length];
  const layer = world.mode === 'play' ? Math.min(3, Math.floor(slot / points.length)) : 0;
  return { yaw: yaw + layer * Math.PI, lift: lift + layer * 0.15 };
}

/**
 * 落在池外或贴着池沿的点挪到最近的合格位置，按 0.02 的步长一圈圈往外找；找不到就放池心。
 * 池的位置和形状跟 layout 走，表是按原片量的，两边差一点时靠这里兜住。
 */
function settle(x, z, yaw, poly, origin, placed) {
  const inside = (px, pz) => bottleFits(px, pz, yaw, poly);
  if (inside(x, z)) return [x, z];
  const ok = (px, pz) => inside(px, pz) && placed.every(([qx, qz]) => Math.hypot(px - qx, pz - qz) >= GAP);
  for (let ring = 1; ring <= 40; ring += 1) {
    const r = ring * 0.02;
    const steps = 8 + ring * 2;
    for (let k = 0; k < steps; k += 1) {
      const a = (k / steps) * Math.PI * 2;
      const px = x + Math.cos(a) * r;
      const pz = z + Math.sin(a) * r;
      if (ok(px, pz)) return [px, pz];
    }
  }
  return [origin[0], origin[2]];
}

/**
 * @param {number[][]} poly 池外沿世界坐标
 * @param {number[]} origin 池心 [x, y, z]
 * @param {string} stationId
 * @returns {number[][]} 相对池心的 [x, z, yaw, lift]
 */
export function poolScatter(poly, origin, stationId) {
  if (!poly?.length) return [[0, 0, 0.4, 0]];
  const flip = stationId === 'pool2';
  const placed = [];
  return POOL1.map(([lx, lz, yaw0, lift]) => {
    const yaw = flip ? Math.PI - yaw0 : yaw0;
    const [x, z] = settle(origin[0] + lx, origin[2] + (flip ? -lz : lz), yaw, poly, origin, placed);
    placed.push([x, z]);
    return [x - origin[0], z - origin[2], yaw, lift];
  });
}
