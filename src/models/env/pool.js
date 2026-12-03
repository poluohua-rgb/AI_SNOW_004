/**
 * OWNER: WP05
 * createPool(polygon) -> Object3D
 *   polygon 是池沿外边界的世界坐标 [x, z] 列表（layout.stations[type=pool].polygon），直接加入场景，不用再摆位置。
 *   浅棕圆角池沿：宽 0.13、高 0.11、倒角 0.05，外角圆角 0.18。冰面低于池沿顶 0.08，内壁露出一圈暗面，
 *   冰面贴池沿有一圈 0.16 宽的冷蓝内阴影向池心淡出。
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
const ICE_Y = 0.03;
const LINE = '#5C3F2A';

let rimMat = null;
let iceMat = null;

function materials() {
  if (!rimMat) {
    rimMat = envMat({ color: HEX.poolFrame, tint: tintFromPair(HEX.poolFrame, HEX.poolFrameShade) });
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
  const bevel = 0.05;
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
    const a = d < 0.03 ? 0.42 : 0;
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

function sizeOf(poly) {
  const xs = poly.map((p) => p[0]);
  const zs = poly.map((p) => p[1]);
  return [Math.max(...xs) - Math.min(...xs), DIMS.pool.rimHeight, Math.max(...zs) - Math.min(...zs)];
}
