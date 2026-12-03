/**
 * OWNER: WP05
 * buildTerrain(layout) -> THREE.Group
 *   按 layout.regions 铺地面。kind：mud | soil | snow | path | ice。多边形点是 [x, z]，落到 y = region.z。
 *   平铺贴图按世界坐标对齐（TILE 个单位一块），亮面就是 spec 的亮面 hex。
 *   path 是不规则软边贴花（外扩 0.6 的透明平面），带几块孤立小补丁。
 *   每条 layout.fences 两侧铺一条雪雾带（根部积雪），名字是 `drift:<fenceId>`。
 *
 * 命名约定（WP09 按名字控制显隐）：
 *   区域网格 name = region.id，userData = { regionId, kind, locked }。
 *   雪雾带 name = `drift:<fenceId>`，userData = { fenceId, group, locked }。
 *   group.userData.byId 是 id → Object3D 的映射，含区域与雪雾带（雪雾带键为 `drift:<fenceId>`）。
 */

import * as THREE from 'three';
import { HEX, SHADE_TINT } from '../../config/palette.js';
import { driftTexture, groundTexture, patchDecal } from '../../textures/env/ground.js';
import { DIMS } from './dims.js';
import { envMat, linearTint, shapeFromXZ, tintFromPair } from './_geo.js';

const KIND_TINT = {
  mud: () => tintFromPair(HEX.yardMudLit, HEX.yardMudShade),
  soil: () => tintFromPair(HEX.yardMudLit, HEX.yardMudShade),
  snow: () => tintFromPair(HEX.snowLit, HEX.snowShade),
  path: () => linearTint(SHADE_TINT.default),
  ice: () => linearTint(SHADE_TINT.snow),
};

const materials = new Map();

/** Node 测试里没有 canvas：地面退回纯色，路面退回普通多边形，不铺雪雾带。 */
const CAN_PAINT = typeof document !== 'undefined';
const FLAT = { mud: HEX.yardMudLit, soil: HEX.fieldSoil, snow: HEX.snowLit, path: HEX.path, ice: HEX.poolFloor };

function groundMaterial(kind) {
  const hit = materials.get(kind);
  if (hit) return hit;
  const material = envMat({ map: CAN_PAINT ? groundTexture(kind) : null, color: CAN_PAINT ? HEX.white : FLAT[kind] ?? HEX.yardMudLit, tint: (KIND_TINT[kind] ?? KIND_TINT.mud)() });
  material.name = `env.ground.${kind}`;
  materials.set(kind, material);
  return material;
}

/** 平面多边形网格；UV = 世界 (x, -z)，贴图 repeat 负责按 TILE 缩放。 */
export function groundMesh(polygon, kind, y = 0) {
  const geo = new THREE.ShapeGeometry(shapeFromXZ(polygon));
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, groundMaterial(kind));
  mesh.position.y = y;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

function decalMesh(region) {
  const { texture, bounds } = patchDecal(region, HEX.path);
  const [minX, minZ, maxX, maxZ] = bounds;
  const geo = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ);
  geo.rotateX(-Math.PI / 2);
  const material = envMat({ map: texture, tint: KIND_TINT.path(), transparent: true });
  material.depthWrite = false;
  material.polygonOffset = true;
  material.polygonOffsetFactor = -1;
  material.polygonOffsetUnits = -2;
  material.name = `env.decal.${region.id}`;
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set((minX + maxX) / 2, region.z ?? 0.004, (minZ + maxZ) / 2);
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}

let driftMaterial = null;

function getDriftMaterial() {
  if (!driftMaterial) {
    driftMaterial = envMat({ map: driftTexture(), tint: KIND_TINT.snow(), transparent: true });
    driftMaterial.map.wrapS = THREE.RepeatWrapping;
    driftMaterial.depthWrite = false;
    driftMaterial.polygonOffset = true;
    driftMaterial.polygonOffsetFactor = -2;
    driftMaterial.polygonOffsetUnits = -4;
    driftMaterial.name = 'env.drift';
  }
  return driftMaterial;
}

/**
 * 沿折线的雪雾带：总宽 2 × halfWidth，u = 弧长 / 3，v 横跨 0..1。拐角用斜接，两端多伸出半宽。
 * @param {number[][]} polyline
 */
export function driftStrip(polyline, halfWidth = DIMS.drift.width) {
  const pts = polyline.map(([x, z]) => new THREE.Vector2(x, z));
  if (pts.length < 2) return null;
  const n = pts.length;
  const dirs = [];
  for (let i = 0; i < n - 1; i += 1) dirs.push(pts[i + 1].clone().sub(pts[i]).normalize());
  const pos = [];
  const uv = [];
  let s = 0;
  const left = [];
  const right = [];
  const us = [];
  for (let i = 0; i < n; i += 1) {
    const dPrev = dirs[Math.max(0, i - 1)];
    const dNext = dirs[Math.min(dirs.length - 1, i)];
    const tangent = dPrev.clone().add(dNext).normalize();
    const normal = new THREE.Vector2(-tangent.y, tangent.x);
    const cos = Math.max(0.35, normal.dot(new THREE.Vector2(-dNext.y, dNext.x)));
    const w = halfWidth / cos;
    let p = pts[i].clone();
    if (i === 0) p = p.sub(dNext.clone().multiplyScalar(halfWidth));
    if (i === n - 1) p = p.add(dPrev.clone().multiplyScalar(halfWidth));
    if (i > 0) s += pts[i].distanceTo(pts[i - 1]);
    left.push(p.clone().addScaledVector(normal, w));
    right.push(p.clone().addScaledVector(normal, -w));
    us.push((s + (i === 0 ? -halfWidth : 0) + (i === n - 1 ? halfWidth : 0)) / 3);
  }
  for (let i = 0; i < n - 1; i += 1) {
    const a = left[i];
    const b = right[i];
    const c = left[i + 1];
    const d = right[i + 1];
    pos.push(a.x, 0, a.y, c.x, 0, c.y, b.x, 0, b.y, c.x, 0, c.y, d.x, 0, d.y, b.x, 0, b.y);
    uv.push(us[i], 1, us[i + 1], 1, us[i], 0, us[i + 1], 1, us[i + 1], 0, us[i], 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
  const mesh = new THREE.Mesh(geo, getDriftMaterial());
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  return mesh;
}

/** @param {{ regions?: object[], fences?: object[] }} layout */
export function buildTerrain(layout) {
  const group = new THREE.Group();
  group.name = 'terrain';
  const byId = {};
  const regions = [...(layout?.regions ?? [])].sort((a, b) => (a.z ?? 0) - (b.z ?? 0));
  for (const region of regions) {
    const polygon = region.polygon ?? [];
    if (polygon.length < 3) continue;
    const mesh = region.kind === 'path' && CAN_PAINT ? decalMesh(region) : groundMesh(polygon, region.kind ?? 'mud', region.z ?? 0);
    mesh.name = region.id ?? region.kind;
    mesh.userData = { regionId: region.id, kind: region.kind, locked: Boolean(region.locked) };
    group.add(mesh);
    if (region.id) byId[region.id] = mesh;
  }
  for (const fence of CAN_PAINT ? layout?.fences ?? [] : []) {
    const strip = driftStrip(fence.polyline ?? []);
    if (!strip) continue;
    strip.position.y = 0.006;
    strip.name = `drift:${fence.id}`;
    strip.userData = { fenceId: fence.id, group: fence.group, locked: Boolean(fence.locked) };
    group.add(strip);
    byId[strip.name] = strip;
  }
  group.userData.byId = byId;
  return group;
}
