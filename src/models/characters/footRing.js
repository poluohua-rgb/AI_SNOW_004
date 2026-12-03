/**
 * OWNER: WP03
 * createFootRing() -> Object3D。外径 PROP.footRing.diameter（0.42），四段 72° 白芯亮青圆弧、深蓝描边，
 * 缺口在世界 ±X、±Z 轴上（屏幕对角方向），外圈淡青辉光。
 * 一张贴图的平面贴地，不投影、不写深度，不加描边。由视图决定谁拥有它（主角有，帮手没有）。
 */

import * as THREE from 'three';
import { PROP } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { FOOT_RING_FILL, footRingTexture } from '../../textures/characters/tools.js';
import { CAN_PAINT } from './_parts.js';

export function createFootRing() {
  const root = new THREE.Group();
  root.name = 'footRing';
  const size = PROP.footRing.diameter / FOOT_RING_FILL;
  const geo = new THREE.PlaneGeometry(size, size);
  geo.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    map: CAN_PAINT ? footRingTexture() : null,
    color: CAN_PAINT ? HEX.white : HEX.footRing,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'footRingDisc';
  mesh.position.y = 0.004;
  mesh.renderOrder = 2;
  root.add(mesh);
  return root;
}
