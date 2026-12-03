/**
 * OWNER: WP06。同一位置的顶点共用一条平均法线。
 * 描边外壳沿法线外扩，硬边处法线不连续会把外壳撕成虚线；焊过之后外壳是连续的一圈。
 */

export function weldNormals(geo) {
  const p = geo.attributes.position;
  const n = geo.attributes.normal;
  const acc = new Map();
  const key = (i) => `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
  for (let i = 0; i < p.count; i += 1) {
    const k = key(i);
    const s = acc.get(k) ?? [0, 0, 0];
    s[0] += n.getX(i);
    s[1] += n.getY(i);
    s[2] += n.getZ(i);
    acc.set(k, s);
  }
  for (let i = 0; i < p.count; i += 1) {
    const s = acc.get(key(i));
    const l = Math.hypot(s[0], s[1], s[2]) || 1;
    n.setXYZ(i, s[0] / l, s[1] / l, s[2] / l);
  }
  n.needsUpdate = true;
  return geo;
}
