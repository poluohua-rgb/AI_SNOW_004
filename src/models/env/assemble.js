/**
 * OWNER: WP05
 * 按 data/layout.json 的结构把环境整体摆出来。WP09 的 stage 可以直接用，也可以只拿其中一部分。
 *
 * buildFences(layout) -> THREE.Group
 *   每段栅栏一个子 Group（name = `fence:<id>`，userData = { fenceId, group, locked }），
 *   里面是普通桩和转角高桩两个 InstancedMesh（描边外壳是兄弟节点，一起在子 Group 里）。
 *   相邻栅栏共用的端点只放一根转角桩。
 *
 * assembleEnvironment(layout, { wheatPositions? }) -> { root, terrain, fences, wheat[], byId }
 *   byId：区域 / 雪雾带 / 栅栏 / 麦田 / 道具 / 工位按 layout 里的 id 索引（栅栏 `fence:<id>`，雪雾带 `drift:<id>`，麦田 `wheat:<id>`）。
 *   锁定项照样创建并可见，userData.locked = true，由 WP09 决定显隐。
 */

import * as THREE from 'three';
import { addInstancedOutline } from './_geo.js';
import { createCoop } from './coop.js';
import { createCounter } from './counter.js';
import { createCowshed } from './cowshed.js';
import { DIMS } from './dims.js';
import { fencePoints, fencePostAsset } from './fence.js';
import { createChute } from './chute.js';
import { resolveChute } from './chutePlace.js';
import { createPool } from './pool.js';
import { createCrate, createPallet, createRock, createTree } from './props.js';
import { buildTerrain } from './terrain.js';
import { buildWheatField } from './wheat.js';

function instanced(asset, list) {
  const mesh = new THREE.InstancedMesh(asset.geometry, asset.materials[0], Math.max(1, list.length));
  mesh.count = list.length;
  const dummy = new THREE.Object3D();
  list.forEach(([x, z, rotY, hs], i) => {
    dummy.position.set(x, 0, z);
    dummy.rotation.set(0, rotY, 0);
    dummy.scale.set(1, hs, 1);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.computeBoundingSphere();
  return mesh;
}

/** @param {{ fences?: object[] }} layout */
export function buildFences(layout) {
  const group = new THREE.Group();
  group.name = 'fences';
  const cornerSeen = new Set();
  const post = fencePostAsset();
  const corner = fencePostAsset({ corner: true });
  for (const fence of layout?.fences ?? []) {
    const pts = fencePoints(fence.polyline, fence.step);
    if (!pts.length) continue;
    const posts = [];
    const corners = [];
    for (const p of pts) {
      if (!p[4]) {
        posts.push(p);
        continue;
      }
      const key = `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
      if (cornerSeen.has(key)) continue;
      cornerSeen.add(key);
      corners.push(p);
    }
    const g = new THREE.Group();
    g.name = `fence:${fence.id}`;
    g.userData = { fenceId: fence.id, group: fence.group, locked: Boolean(fence.locked) };
    group.add(g);
    if (posts.length) {
      const m = instanced(post, posts);
      m.name = `fence:${fence.id}:posts`;
      g.add(m);
      addInstancedOutline(m, post.outline);
    }
    if (corners.length) {
      const m = instanced(corner, corners);
      m.name = `fence:${fence.id}:corners`;
      g.add(m);
      addInstancedOutline(m, corner.outline);
    }
  }
  return group;
}

function place(object, pos, rotY = 0) {
  object.position.set(pos?.[0] ?? 0, pos?.[1] ?? 0, pos?.[2] ?? 0);
  object.rotation.y = rotY;
  return object;
}

/**
 * @param {object} layout
 * @param {{ wheatPositions?: object[] }} [opts]
 */
export function assembleEnvironment(layout, { wheatPositions } = {}) {
  const root = new THREE.Group();
  root.name = 'environment';
  const terrain = buildTerrain(layout);
  root.add(terrain);
  const byId = { ...terrain.userData.byId };
  const fences = buildFences(layout);
  root.add(fences);
  for (const g of fences.children) byId[g.name] = g;

  const wheat = [];
  for (const field of layout?.wheatFields ?? []) {
    const mesh = buildWheatField(field, wheatPositions ? { positions: wheatPositions } : undefined);
    root.add(mesh);
    wheat.push(mesh);
    byId[mesh.name] = mesh;
  }

  for (const prop of layout?.props ?? []) {
    let object = null;
    if (prop.type === 'crate') object = createCrate();
    else if (prop.type === 'pallet') object = createPallet(prop.size ?? palletSize(prop.id));
    else if (prop.type === 'tree') object = createTree(prop.variant ?? 0);
    else if (prop.type === 'rock') object = createRock(prop.variant ?? 0);
    if (!object) continue;
    place(object, prop.pos, prop.rotY ?? 0);
    object.name = prop.id ?? object.name;
    object.userData.locked = Boolean(prop.locked);
    root.add(object);
    if (prop.id) byId[prop.id] = object;
  }
  restackCrates(root);

  for (const station of layout?.stations ?? []) {
    let object = null;
    if (station.type === 'cowshed') object = createCowshed();
    else if (station.type === 'coop') object = createCoop();
    else if (station.type === 'counter') object = createCounter(counterSize(station));
    else if (station.type === 'pool') object = createPool(station.polygon);
    if (!object) continue;
    if (station.type !== 'pool') place(object, station.pos, station.rotY ?? 0);
    object.name = station.id ?? object.name;
    object.userData.locked = Boolean(station.locked);
    root.add(object);
    if (station.id) byId[station.id] = object;
  }
  const shedSpec = resolveChute(layout, 'pool1');
  const coopSpec = resolveChute(layout, 'pool2');
  const shedChute = placeChute('chute-pool1', shedSpec.origin, shedSpec.rotY, shedSpec);
  const coopChute = placeChute('chute-pool2', coopSpec.origin, coopSpec.rotY, coopSpec);
  coopChute.userData.locked = true;
  root.add(shedChute, coopChute);
  byId[shedChute.name] = shedChute;
  byId[coopChute.name] = coopChute;
  root.userData.byId = byId;
  return { root, terrain, fences, wheat, byId };
}

/**
 * 冰滑道。原点在上端地面投影，局部 +Z 沿斜坡向下。
 * chute-pool1：牛棚左下前壁到 pool1 左上缺口。
 * chute-pool2：pool2 北侧缺口到鸡舍后槽，扩建前藏起来。
 */
function placeChute(name, origin, rotY, opts) {
  const chute = createChute(opts);
  chute.name = name;
  chute.position.set(origin[0], origin[1], origin[2]);
  chute.rotation.y = rotY;
  const local = chute.userData.path ?? [];
  const s = Math.sin(rotY);
  const c = Math.cos(rotY);
  chute.userData.path = local.map((p) => new THREE.Vector3(
    origin[0] + p.z * s,
    p.y,
    origin[2] + p.z * c,
  ));
  return chute;
}

/**
 * 上层木箱落在脚下占地有重叠的最高一只木箱顶上（对齐的和错开半只的都算），
 * 脚下没有木箱就落地。layout 里上层 y 还是旧层高 0.46，这里按箱高 0.391 重算；上层再按名字歪一点。
 */
function restackCrates(root) {
  const crates = root.children.filter((obj) => obj.name?.startsWith('crate'));
  const h = DIMS.crate.height;
  const reach = DIMS.crate.width * 0.95;
  const ordered = [...crates].sort((a, b) => a.position.y - b.position.y);
  for (const upper of ordered) {
    if (upper.position.y <= 0.01) continue;
    const below = ordered.reduce((best, other) => {
      if (other === upper) return best;
      if (other.position.y >= upper.position.y - 0.01) return best;
      if (Math.abs(other.position.x - upper.position.x) >= reach) return best;
      if (Math.abs(other.position.z - upper.position.z) >= reach) return best;
      if (!best || other.position.y > best.position.y) return other;
      return best;
    }, null);
    upper.position.y = below ? below.position.y + h : 0;
    // 原片叠起来的上层木箱都明显歪着放（t46.00 约 20–25°）。
    if (below) upper.rotation.y = below.rotation.y + (hashName(upper.name) % 2 ? 0.42 : -0.36);
  }
}

function hashName(name = '') {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return h;
}

function palletSize(id) {
  if (id === 'pallet2') return DIMS.pallet.alt;
  return DIMS.pallet.size;
}

/** 柜台多边形的长边是 length、短边是 depth（与 rotY 无关）。 */
function counterSize(station) {
  const poly = station.polygon;
  if (!poly || poly.length < 3) return undefined;
  const xs = poly.map((p) => p[0]);
  const zs = poly.map((p) => p[1]);
  const a = Math.max(...xs) - Math.min(...xs);
  const b = Math.max(...zs) - Math.min(...zs);
  return { length: Math.max(a, b), depth: Math.min(a, b) };
}
