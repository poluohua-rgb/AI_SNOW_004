/**
 * OWNER: WP05
 * createPool(polygon) -> Object3D
 *   polygon 是池沿外边界的世界坐标 [x, z] 列表（layout.stations[type=pool].polygon），直接加入场景，不用再摆位置。
 *   浅棕圆角池沿：宽 0.12、高 0.10，外角圆角 0.16。冰面低于池沿顶 0.07，内壁露出一圈暗面。
 *   没有多边形时用一块 1.56 × 2.07 的默认池（中心在原点）。
 *   userData.surfaceY 是冰面高度，userData.inner 是冰面多边形（池沿内边界），给 WP09 摆放奶瓶等用。
 */

import * as THREE from 'three';
import { HEX, SHADE_TINT } from '../../config/palette.js';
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
/** 关键帧 t06.50/t13.00/t72.00 池沿亮面的中位色（spec 的 poolFrame #D6A170 偏红，和画面对不上）。 */
const RIM_LIT = '#D1A87C';
const LINE = '#5C3F2A';

let rimMat = null;
let iceMat = null;

function materials() {
  if (!rimMat) {
    rimMat = envMat({ color: RIM_LIT, tint: tintFromPair(RIM_LIT, HEX.poolFrameShade) });
    rimMat.name = 'env.poolRim';
    iceMat = envMat({ map: groundTexture('ice'), tint: linearTint(SHADE_TINT.snow) });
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
  const bevel = 0.035;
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

  root.userData.surfaceY = ICE_Y;
  root.userData.inner = inner;
  root.userData.size = new THREE.Vector3(...sizeOf(outer));
  return root;
}

let lineMat = null;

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
