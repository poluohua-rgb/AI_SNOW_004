/**
 * OWNER: WP08。区域、多边形和折线。坐标都来自调用方传入的布局字段。
 */

/** 布局里有的点是 [x, z]，有的是 [x, y, z]。 */
export function xzOf(p) {
  if (!p) return [0, 0];
  if (p.length >= 3) return [p[0], p[2]];
  return [p[0] ?? 0, p[1] ?? 0];
}

export function pointInPoly(x, z, poly) {
  if (!poly || poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];
    const cross = (zi > z) !== (zj > z);
    if (!cross) continue;
    const xHit = ((xj - xi) * (z - zi)) / ((zj - zi) || 1e-12) + xi;
    if (x < xHit) inside = !inside;
  }
  return inside;
}

/** 矩形中心在内部；凹多边形则扫描包围盒。 */
export function sampleInterior(poly) {
  if (!poly?.length) return [0, 0];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let cx = 0;
  let cz = 0;
  for (const p of poly) {
    cx += p[0];
    cz += p[1];
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minZ) minZ = p[1];
    if (p[1] > maxZ) maxZ = p[1];
  }
  cx /= poly.length;
  cz /= poly.length;
  if (pointInPoly(cx, cz, poly)) return [cx, cz];
  const cols = 8;
  const rows = 8;
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const x = minX + ((i + 0.5) / cols) * (maxX - minX);
      const z = minZ + ((j + 0.5) / rows) * (maxZ - minZ);
      if (pointInPoly(x, z, poly)) return [x, z];
    }
  }
  return [poly[0][0], poly[0][1]];
}

export function containsShape(shape, x, z) {
  if (!shape) return false;
  const radius = shape.radius ?? shape.r;
  if (shape.kind === 'circle' || (radius != null && shape.size == null)) {
    const c = shape.center ?? [0, 0];
    const dx = x - c[0];
    const dz = z - c[1];
    return dx * dx + dz * dz <= radius * radius;
  }
  if (shape.polygon?.length) return pointInPoly(x, z, shape.polygon);
  const c = shape.center;
  const size = shape.size;
  if (!c || !size) return false;
  const rot = shape.rotY ?? 0;
  const dx = x - c[0];
  const dz = z - c[1];
  const cos = Math.cos(rot);
  const sin = Math.sin(rot);
  const lx = dx * cos + dz * sin;
  const lz = -dx * sin + dz * cos;
  return Math.abs(lx) <= size[0] / 2 && Math.abs(lz) <= size[1] / 2;
}

export function pointOnPad(pad, x, z) {
  if (!pad?.pos) return false;
  const w = pad.size?.[0] ?? 1;
  const h = pad.size?.[1] ?? pad.size?.[0] ?? 1;
  return Math.abs(x - pad.pos[0]) <= w / 2 && Math.abs(z - pad.pos[1]) <= h / 2;
}

export function polylineLength(pts) {
  if (!pts || pts.length < 2) return 0;
  let length = 0;
  for (let i = 1; i < pts.length; i += 1) {
    length += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  return length;
}

export function pointAtDistance(pts, distance) {
  if (!pts?.length) return [0, 0];
  if (pts.length === 1 || distance <= 0) return [pts[0][0], pts[0][1]];
  let left = distance;
  for (let i = 1; i < pts.length; i += 1) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dz = pts[i][1] - pts[i - 1][1];
    const seg = Math.hypot(dx, dz);
    if (left <= seg || i === pts.length - 1) {
      const u = seg > 0 ? Math.min(1, left / seg) : 0;
      return [pts[i - 1][0] + dx * u, pts[i - 1][1] + dz * u];
    }
    left -= seg;
  }
  const last = pts[pts.length - 1];
  return [last[0], last[1]];
}

/** 把折线排成从离 head 更近的一端出发，不改布局原数组。 */
export function orientToward(poly, head) {
  if (!poly?.length) return [];
  const a = poly[0];
  const b = poly[poly.length - 1];
  const da = (a[0] - head[0]) ** 2 + (a[1] - head[1]) ** 2;
  const db = (b[0] - head[0]) ** 2 + (b[1] - head[1]) ** 2;
  const src = da <= db ? poly : [...poly].reverse();
  return src.map((p) => [p[0], p[1]]);
}

export function distToPolyline(x, z, pts) {
  if (!pts?.length) return Infinity;
  let best = Infinity;
  if (pts.length === 1) return Math.hypot(x - pts[0][0], z - pts[0][1]);
  for (let i = 1; i < pts.length; i += 1) {
    const ax = pts[i - 1][0];
    const az = pts[i - 1][1];
    const dx = pts[i][0] - ax;
    const dz = pts[i][1] - az;
    const len2 = dx * dx + dz * dz;
    const u = len2 > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / len2)) : 0;
    const px = ax + dx * u;
    const pz = az + dz * u;
    const d = Math.hypot(x - px, z - pz);
    if (d < best) best = d;
  }
  return best;
}
