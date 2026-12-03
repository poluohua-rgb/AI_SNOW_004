/**
 * OWNER: WP06。
 * createArrow() -> Object3D。尖头朝 −Y，原点在箭头中心。自转和浮动由视图按 t 写，不要在这个文件里用时钟。
 *
 * 高 0.75、厚 0.12 按 annotations/model-proportions.md。宽 0.46：那张表的 48 px 是转到斜面时量的，
 * 正对镜头的帧（t00.00、t05.50）青色面宽高比 76 : 94 px，宽按这个比例配（高里含受光的顶面）。
 * 轮廓也按这两帧：杆宽占 60%，杆长占 40%，箭头两肩略往外下斜，转角都是圆的。
 * 正面 #01FDFE 不受光；侧面背光处 #00A3CA（原片实测，比 palette 的 #00B8D4 深），朝上的面受光时和正面一样亮。
 * 描边 #111820。
 */

import * as THREE from 'three';
import { toonMaterial } from '../../render/materials/toon.js';
import { addOutline } from '../../render/materials/outline.js';
import { weldNormals } from './normals.js';

export const ARROW_SIZE = Object.freeze({ width: 0.46, height: 0.75, depth: 0.12 });
export const ARROW_COLORS = Object.freeze({ face: '#01FDFE', side: '#00A3CA', outline: '#111820' });

const FLAT = Object.freeze([1, 1, 1]);
/** 侧面受光时和正面一样亮，背光时落到 #00A3CA。 */
const SIDE_TINT = Object.freeze([1, 0.644, 0.795]);

/** 多边形逐角倒圆：每个角沿两边各退 r，再用二次曲线过原顶点。 */
function roundedShape(points, radii) {
  const shape = new THREE.Shape();
  const n = points.length;
  const cut = (a, b, r) => {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy);
    const t = Math.min(r, l / 2) / l;
    return [a[0] + dx * t, a[1] + dy * t];
  };
  for (let i = 0; i < n; i += 1) {
    const p = points[i];
    const prev = points[(i + n - 1) % n];
    const next = points[(i + 1) % n];
    const a = cut(p, prev, radii[i]);
    const b = cut(p, next, radii[i]);
    if (i === 0) shape.moveTo(a[0], a[1]);
    else shape.lineTo(a[0], a[1]);
    shape.quadraticCurveTo(p[0], p[1], b[0], b[1]);
  }
  shape.closePath();
  return shape;
}

function arrowShape() {
  const { width: W, height: H } = ARROW_SIZE;
  const bevel = 0.022;
  const w = W / 2 - bevel;
  const top = H / 2 - bevel;
  const tip = -H / 2 + bevel;
  const shaft = w * 0.6;
  const shoulder = top - (H - 2 * bevel) * 0.4;
  const wing = shoulder - (H - 2 * bevel) * 0.1;
  const pts = [
    [-shaft, top], [shaft, top], [shaft, shoulder], [w, wing], [0, tip], [-w, wing], [-shaft, shoulder],
  ];
  const radii = [0.05, 0.05, 0.03, 0.04, 0.05, 0.04, 0.03];
  return { shape: roundedShape(pts, radii), bevel };
}

export function createArrow() {
  const { depth: D } = ARROW_SIZE;
  const { shape, bevel } = arrowShape();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: D - 2 * bevel,
    curveSegments: 6,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -(D - 2 * bevel) / 2);
  geo.computeVertexNormals();
  weldNormals(geo);
  const face = toonMaterial({ color: ARROW_COLORS.face, shadeTint: FLAT });
  const side = toonMaterial({ color: ARROW_COLORS.face, shadeTint: SIDE_TINT });
  const mesh = new THREE.Mesh(geo, [face, side]);
  mesh.name = 'arrow-body';
  mesh.castShadow = true;
  const root = new THREE.Group();
  root.name = 'arrow';
  root.add(mesh);
  addOutline(mesh, { px: 3.5, color: ARROW_COLORS.outline, opacity: 1 });
  return root;
}
