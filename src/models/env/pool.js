/**
 * OWNER: WP05
 * createPool(polygon) -> Object3D
 *   polygon 是池沿外边界的世界坐标 [x, z] 列表（layout.stations[type=pool].polygon），直接加入场景，不用再摆位置。
 *   浅棕圆角池沿：宽 0.13、高 0.11、倒角 0.022，外角圆角 0.18。冰面低于池沿顶 0.08。
 *   池沿按原片 t30 / t61 的横截面上色（顶点色）：顶面中间色，内缘倒角一道亮边，内壁一圈暗带，
 *   外壁深棕。冰面贴池沿只有很窄的一圈冷蓝内阴影。
 *   描边：外沿一圈、池沿顶内缘一圈暗线 (93,79,74)、冰面边一圈。
 *   没有多边形时用一块 1.56 × 2.07 的默认池（中心在原点）。
 *   userData.surfaceY 是冰面高度，userData.inner 是冰面多边形（池沿内边界），给 WP09 摆放奶瓶等用。
 */

import * as THREE from 'three';
import { HEX, SHADOW_TINT } from '../../config/palette.js';
import { groundTexture } from '../../textures/env/ground.js';
import { DIMS } from './dims.js';
import {
  cleanPolygon,
  envMat,
  linearTint,
  offsetPolygon,
  pathFromXZ,
  roundPolygon,
  shapeFromXZ,
  signedArea,
  tintFromPair,
} from './_geo.js';

const DEFAULT = [[-0.78, -1.035], [0.78, -1.035], [0.78, 1.035], [-0.78, 1.035]];
const ICE_Y = DIMS.pool.iceY;
const LINE = '#553A26';
/**
 * 池沿横截面颜色（sRGB 字节，受光面的成片颜色），量自原片 f900 / f1830 池沿横切。
 * 顶面从外缘到内缘略变亮，内缘倒角最亮，内壁从上往下变暗，外壁更深。
 */
const RIM_COLORS = Object.freeze({
  topOuter: [198, 160, 114],
  topInner: [210, 172, 130],
  bevelInner: [222, 184, 144],
  bevelOuter: [204, 165, 126],
  wallInnerTop: [166, 118, 80],
  wallInnerLow: [128, 91, 64],
  wallOuterTop: [150, 100, 60],
  wallOuterLow: [112, 68, 32],
});

let rimMat = null;
let iceMat = null;

function materials() {
  if (!rimMat) {
    rimMat = envMat({ vertexColors: true, tint: tintFromPair(HEX.poolFrame, HEX.poolFrameShade) });
    rimMat.name = 'env.poolRim';
    iceMat = envMat({ map: groundTexture('ice'), tint: linearTint(SHADOW_TINT.ice) });
    iceMat.name = 'env.poolIce';
  }
  return { rimMat, iceMat };
}

/** @param {number[][]} [polygon] */
export function createPool(polygon = []) {
  const root = new THREE.Group();
  root.name = 'pool';
  let outer = cleanPolygon(polygon.length >= 3 ? polygon : DEFAULT);
  if (signedArea(outer) < 0) outer = [...outer].reverse();
  const { rim, rimHeight, corner } = DIMS.pool;
  const bevel = 0.022;
  const inner = offsetPolygon(outer, -rim);
  const { rimMat: rm, iceMat: im } = materials();

  const shape = shapeFromXZ(roundPolygon(offsetPolygon(outer, -bevel), corner - bevel, 6));
  shape.holes.push(pathFromXZ(roundPolygon(offsetPolygon(outer, -rim + bevel), corner - rim * 0.6 + bevel, 6)));
  const rimGeo = new THREE.ExtrudeGeometry(shape, {
    depth: rimHeight - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 4,
  });
  rimGeo.rotateX(-Math.PI / 2);
  paintRim(rimGeo, outer, rim, rimHeight, bevel);
  const rimMesh = new THREE.Mesh(rimGeo, rm);
  rimMesh.position.y = bevel;
  // 池沿很矮，投影可以忽略；投影会在陡峭的圆角内壁上产生自阴影条纹。
  rimMesh.castShadow = false;
  rimMesh.receiveShadow = true;
  rimMesh.name = 'pool-rim';
  root.add(rimMesh);
  // 挤出体的分段法线会让外壳描边在内沿裂成几道线，这里改用贴地的细线圈：外沿一圈、内沿（冰面边）一圈。
  root.add(lineRing(outer, 0.006, -0.006, 0.002, 'pool-line-outer'));
  root.add(lineRing(outer, -rim + 0.006, -rim - 0.008, ICE_Y + 0.001, 'pool-line-inner'));
  root.add(rimInnerLine(outer, rim, rimHeight));

  const iceGeo = new THREE.ShapeGeometry(shapeFromXZ(roundPolygon(offsetPolygon(outer, -rim + 0.02), corner - rim * 0.6, 6)));
  iceGeo.rotateX(-Math.PI / 2);
  const ice = new THREE.Mesh(iceGeo, im);
  ice.position.y = ICE_Y;
  ice.receiveShadow = true;
  ice.name = 'pool-ice';
  root.add(ice);

  root.add(iceShadeRing(outer, rim));

  root.userData.surfaceY = ICE_Y;
  root.userData.inner = inner;
  root.userData.size = new THREE.Vector3(...sizeOf(outer));
  return root;
}

function linearByte(v) {
  return Math.pow(v / 255, 2.2);
}

function mixColor(a, b, k) {
  return [0, 1, 2].map((i) => linearByte(a[i] + (b[i] - a[i]) * k));
}

/** 按法线和离内外沿的距离给池沿顶点上色。几何在 rimMesh 局部，底面在 y = -bevel。 */
function paintRim(geo, outer, rim, rimHeight, bevel) {
  const outerRing = roundPolygon(outer, DIMS.pool.corner, 6);
  const innerRing = roundPolygon(offsetPolygon(outer, -rim), Math.max(0.02, DIMS.pool.corner - rim), 6);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const C = RIM_COLORS;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = clamp01((pos.getY(i) + bevel) / rimHeight);
    const ny = nor.getY(i);
    const dOut = distanceToRing(x, z, outerRing);
    const dIn = distanceToRing(x, z, innerRing);
    const inner = dIn < dOut;
    let c;
    if (ny > 0.97) c = mixColor(C.topOuter, C.topInner, clamp01(dOut / Math.max(1e-6, dOut + dIn)));
    else if (ny > 0.25) c = mixColor(inner ? C.bevelInner : C.bevelOuter, C.topInner, 0);
    else if (inner) c = mixColor(C.wallInnerLow, C.wallInnerTop, h);
    else c = mixColor(C.wallOuterLow, C.wallOuterTop, h);
    colors.set(c, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

let lineMat = null;
let shadeMat = null;

/** 冰面贴着池沿的一圈内阴影：池沿处偏深的冷蓝，向池心淡出。 */
function iceShadeRing(outer, rim) {
  if (!shadeMat) {
    shadeMat = new THREE.MeshBasicMaterial({ color: '#7FA9C9', vertexColors: true, transparent: true, depthWrite: false });
    shadeMat.name = 'env.poolIceShade';
  }
  const width = 0.16;
  const edge = roundPolygon(offsetPolygon(outer, -rim + 0.02), DIMS.pool.corner - rim * 0.6, 6);
  const shape = shapeFromXZ(edge);
  shape.holes.push(pathFromXZ(roundPolygon(offsetPolygon(outer, -rim - width), Math.max(0.02, DIMS.pool.corner - rim - width), 6)));
  const geo = new THREE.ShapeGeometry(shape);
  const pos = geo.attributes.position;
  const colors = [];
  for (let i = 0; i < pos.count; i += 1) {
    const d = distanceToRing(pos.getX(i), -pos.getY(i), edge);
    const a = d < 0.03 ? 0.2 : 0;
    colors.push(1, 1, 1, a);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, shadeMat);
  mesh.position.y = ICE_Y + 0.0015;
  mesh.renderOrder = 2;
  mesh.name = 'pool-ice-shade';
  return mesh;
}

function distanceToRing(x, z, ring) {
  let best = Infinity;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, az] = ring[i];
    const [bx, bz] = ring[(i + 1) % ring.length];
    const dx = bx - ax;
    const dz = bz - az;
    const len = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / len));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

function lineRing(outer, from, to, y, name) {
  if (!lineMat) lineMat = new THREE.MeshBasicMaterial({ color: LINE, transparent: true, opacity: 0.85, depthWrite: false });
  const shape = shapeFromXZ(roundPolygon(offsetPolygon(outer, from), DIMS.pool.corner + from, 6));
  shape.holes.push(pathFromXZ(roundPolygon(offsetPolygon(outer, to), DIMS.pool.corner + to, 6)));
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, lineMat);
  mesh.position.y = y;
  mesh.renderOrder = 3;
  mesh.name = name;
  return mesh;
}

/**
 * 池沿顶内缘的细暗线（顶面和内壁的交线）。线宽 0.014，斜着看约 1.5 px。
 */
function rimInnerLine(outer, rim, rimHeight) {
  const { corner } = DIMS.pool;
  const ring = (o) => roundPolygon(offsetPolygon(outer, o), corner - rim * 0.6 + (o + rim), 6);
  const a = ring(-rim + 0.015);
  const b = ring(-rim + 0.001);
  const pos = [];
  const y = rimHeight + 0.0015;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    const j = (i + 1) % n;
    pos.push(a[i][0], y, a[i][1], b[i][0], y, b[i][1], b[j][0], y, b[j][1]);
    pos.push(a[i][0], y, a[i][1], b[j][0], y, b[j][1], a[j][0], y, a[j][1]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // 原片池沿内缘描边的取色 (93,79,74)
  const mat = new THREE.MeshBasicMaterial({ color: '#5D4F4A', side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 3;
  mesh.name = 'pool-line-rim-inner';
  return mesh;
}

function sizeOf(poly) {
  const xs = poly.map((p) => p[0]);
  const zs = poly.map((p) => p[1]);
  return [Math.max(...xs) - Math.min(...xs), DIMS.pool.rimHeight, Math.max(...zs) - Math.min(...zs)];
}
