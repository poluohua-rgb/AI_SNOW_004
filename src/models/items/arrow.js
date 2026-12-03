/**
 * OWNER: WP06 — 整文件替换。
 * createArrow() -> Object3D。宽 0.35、高 0.64，面色 #01FDFE，描边 #111820。
 * 尖头朝 -Y。自转和浮动由视图按 t 写，不要在这个文件里用时钟。
 */

import * as THREE from 'three';
import { PROP } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { mat } from '../_mesh.js';
import { addOutline } from '../../render/materials/outline.js';

export function createArrow() {
  const w = PROP.arrow.width;
  const h = PROP.arrow.height;
  const shape = new THREE.Shape();
  shape.moveTo(0, -h / 2);
  shape.lineTo(w / 2, -h / 2 + w * 0.7);
  shape.lineTo(w * 0.22, -h / 2 + w * 0.7);
  shape.lineTo(w * 0.22, h / 2);
  shape.lineTo(-w * 0.22, h / 2);
  shape.lineTo(-w * 0.22, -h / 2 + w * 0.7);
  shape.lineTo(-w / 2, -h / 2 + w * 0.7);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.1, bevelEnabled: false });
  geo.translate(0, 0, -0.05);
  const mesh = new THREE.Mesh(geo, mat(HEX.arrowFace, [0.2, 0.75, 0.85]));
  mesh.castShadow = true;
  const root = new THREE.Group();
  root.name = 'arrow';
  root.add(mesh);
  addOutline(mesh, { px: 1.6, color: HEX.arrowOutline, opacity: 1 });
  return root;
}
