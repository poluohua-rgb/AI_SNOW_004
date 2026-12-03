/**
 * OWNER: WP05 — 整文件替换。
 * buildTerrain(layout) -> THREE.Group
 * 按 layout.regions 铺地面。kind：mud | soil | snow | path | ice。
 * 多边形点是 [x, z]。Shape 在 XY 里用 (x, -z)，再绕 X 转 -90°，落到 y = region.z。
 */

import * as THREE from 'three';
import { HEX, SHADE_TINT } from '../../config/palette.js';
import { mat } from '../_mesh.js';

const KIND = {
  mud: [HEX.yardMudLit, SHADE_TINT.yardMud],
  soil: [HEX.fieldSoil, SHADE_TINT.yardMud],
  snow: [HEX.snowLit, SHADE_TINT.snow],
  path: [HEX.path, SHADE_TINT.default],
  ice: [HEX.poolFloor, SHADE_TINT.snow],
};

function regionMesh(region) {
  const polygon = region.polygon ?? [];
  if (polygon.length < 3) return null;
  const shape = new THREE.Shape();
  shape.moveTo(polygon[0][0], -polygon[0][1]);
  for (let i = 1; i < polygon.length; i += 1) shape.lineTo(polygon[i][0], -polygon[i][1]);
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const [color, tint] = KIND[region.kind] ?? KIND.mud;
  const mesh = new THREE.Mesh(geo, mat(color, tint));
  mesh.position.y = region.z ?? 0;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = region.id ?? region.kind;
  return mesh;
}

/** @param {{ regions?: object[] }} layout */
export function buildTerrain(layout) {
  const group = new THREE.Group();
  group.name = 'terrain';
  const regions = [...(layout?.regions ?? [])].sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
  for (const region of regions) {
    const mesh = regionMesh(region);
    if (mesh) group.add(mesh);
  }
  return group;
}
