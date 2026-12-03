/**
 * OWNER: WP03 — 整文件替换。
 * createFootRing() -> Object3D。直径 0.72，四段圆弧，颜色 #94DEE7。
 * 放在脚底，由视图决定谁拥有它（主角有，帮手没有）。
 */

import * as THREE from 'three';
import { PROP } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { mat } from '../_mesh.js';

export function createFootRing() {
  const root = new THREE.Group();
  root.name = 'footRing';
  const outer = PROP.footRing.diameter / 2;
  const inner = outer - 0.045;
  for (let i = 0; i < 4; i += 1) {
    const geo = new THREE.RingGeometry(inner, outer, 8, 1, i * (Math.PI / 2) + 0.18, Math.PI / 2 - 0.36);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat(HEX.footRing, [0.85, 0.95, 0.97], { transparent: true, opacity: 0.95 }));
    mesh.position.y = 0.015;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return root;
}
