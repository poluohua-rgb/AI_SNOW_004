/**
 * OWNER: WP05
 * wheatTuftAsset() -> { geometry, material, sproutScale(g), setTime(t) }
 *   一丛 32 片柳叶形窄叶（叶宽 0.10–0.13，t20.30 实测叶宽约为主角身高的 1/10；V 形折叶，两面一明一暗，外圈略向外弯，整体偏直立），径 0.38、高 0.93。顶点色：根 #C98612 → 中柠檬黄 #FAD62A → 顶 20% 奶白霜 #FFF4D0；
 *   折叶另一半烘成橙金 #F0BA1C（霜尖只到 #F5D27A），丛根 36% 压暗（根部 0.42）。
 *   不加描边。给 InstancedMesh 用；setTime(t) 驱动实例化的微风摆动（t 是回放时间，秒）。
 *   sproutScale(g) 把生长度 0..1 变成整体缩放（刚割下到 0.18 都隐藏，之后缓出到 1）。
 *
 * wheatTuftPositions(field, seed?) -> { x, z, rotY, scale }[]
 *   按 layout.wheatFields[i] 的 polygon / step / jitter 错行排布，rng 'wheat.layout'，结果稳定。
 * buildWheatField(field, { positions? }) -> THREE.InstancedMesh（userData.positions 是排布结果）
 */

import * as THREE from 'three';
import { HEX, SHADE_TINT } from '../../config/palette.js';
import { rng } from '../../core/rng.js';
import { DIMS } from './dims.js';
import { envMat, insidePolygon, linearTint } from './_geo.js';

const { diameter, height, step: STEP, jitter: JITTER } = DIMS.wheatTuft;

function bladeColors(t, root, mid, frost) {
  let c;
  if (t < 0.4) c = root.clone().lerp(mid, t / 0.4);
  else if (t < 0.78) c = mid.clone();
  else c = mid.clone().lerp(frost, Math.min(1, (t - 0.78) / 0.12));
  // 丛根压暗（叶丛里互相遮挡），原片叶缝里是深橙褐。
  if (t < 0.36) c.multiplyScalar(0.42 + 0.58 * (t / 0.36) ** 0.8);
  return c;
}

/** 折叶背光的半片：原片每片叶一半柠檬黄、一半橙金，霜尖也跟着暗一档。 */
const HALF = new THREE.Color('#F0BA1C');
const HALF_FROST = new THREE.Color('#F5D27A');

const RINGS = [0, 0.22, 0.44, 0.62, 0.78, 0.9, 1];

function tuftGeometry() {
  const random = rng('wheat.tuft');
  const root = new THREE.Color(HEX.wheatRoot);
  const mid = new THREE.Color(HEX.wheatMid);
  const frost = new THREE.Color(HEX.wheatFrost);
  const pos = [];
  const col = [];
  const blades = 32;
  const radius = diameter / 2;
  for (let b = 0; b < blades; b += 1) {
    // 原片的麦丛像一束喷泉：叶基挤在丛心，外圈叶越往上越向外弯，中间几片直立最高。
    const ang = (b / blades) * Math.PI * 2 + (random() - 0.5) * 0.6;
    const inner = b % 3 === 0;
    const baseR = radius * (inner ? 0.05 + random() * 0.15 : 0.32 + random() * 0.42);
    const out = new THREE.Vector3(Math.cos(ang), 0, Math.sin(ang));
    const face = out.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (random() - 0.5) * 0.7);
    const side = new THREE.Vector3(-face.z, 0, face.x);
    const h = height * (inner ? 0.9 + random() * 0.1 : 0.68 + random() * 0.24);
    const flare = radius * (inner ? 0.06 + random() * 0.1 : 0.16 + random() * 0.2);
    const halfW = (inner ? 0.11 : 0.1 + random() * 0.03) / 2;
    const fold = 0.38;
    const ring = RINGS.map((t) => {
      const spine = out.clone().multiplyScalar(baseR + flare * t ** 1.7);
      spine.y = h * t - flare * 0.2 * t ** 3;
      const w = halfW * (t < 0.4 ? 0.62 + t * 0.95 : Math.max(0, (1 - t) / 0.6) ** 0.65);
      return {
        l: spine.clone().addScaledVector(side, -w),
        c: spine.clone().addScaledVector(face, w * fold),
        r: spine.clone().addScaledVector(side, w),
        color: bladeColors(t, root, mid, frost),
        half: bladeColors(t, root, HALF, HALF_FROST),
      };
    });
    const tri = (p, q, r, cp, cq, cr) => {
      pos.push(p.x, p.y, p.z, q.x, q.y, q.z, r.x, r.y, r.z);
      col.push(cp.r, cp.g, cp.b, cq.r, cq.g, cq.b, cr.r, cr.g, cr.b);
    };
    const last = RINGS.length - 1;
    for (let s = 0; s < last; s += 1) {
      const a = ring[s];
      const n = ring[s + 1];
      tri(a.l, n.l, a.c, a.color, n.color, a.color);
      if (s < last - 1) tri(a.c, n.l, n.c, a.color, n.color, n.color);
      tri(a.c, n.c, a.r, a.half, n.half, a.half);
      if (s < last - 1) tri(a.r, n.c, n.r, a.half, n.half, n.half);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

const SWAY = /* glsl */ `
#include <begin_vertex>
#ifdef USE_INSTANCING
  float wheatH = clamp(position.y / ${height.toFixed(3)}, 0.0, 1.0);
  vec2 wheatP = vec2(instanceMatrix[3][0], instanceMatrix[3][2]);
  float wheatW = sin(uWheatTime * 1.6 + wheatP.x * 0.9 + wheatP.y * 0.55);
  transformed.x += wheatW * 0.022 * wheatH * wheatH;
  transformed.z -= wheatW * 0.012 * wheatH * wheatH;
#endif
`;


let shared = null;

export function wheatTuftAsset() {
  if (shared) return shared;
  const geometry = tuftGeometry();
  const material = envMat({ vertexColors: true, tint: linearTint(SHADE_TINT.wheat), side: THREE.DoubleSide });
  material.name = 'env.wheat';
  const time = { value: 0 };
  // 原片未割麦亮度标准差约 32，复刻约 27。视图层把亮部再拉开，模型顶点色不动。
  const contrast = { value: 1.4 };
  const toonCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    toonCompile(shader, renderer);
    shader.uniforms.uWheatTime = time;
    shader.uniforms.uWheatContrast = contrast;
    shader.vertexShader = `uniform float uWheatTime;\n${shader.vertexShader.replace('#include <begin_vertex>', SWAY)}`;
    shader.fragmentShader = `uniform float uWheatContrast;\n${shader.fragmentShader.replace(
      'vec3 outgoingLight = pow(max(toonSrgb, vec3(0.0)), vec3(2.2)) + totalEmissiveRadiance;',
      `vec3 wheatMean = vec3(0.78, 0.62, 0.18);
      toonSrgb = clamp(wheatMean + (toonSrgb - wheatMean) * uWheatContrast, vec3(0.0), vec3(1.0));
      vec3 outgoingLight = pow(max(toonSrgb, vec3(0.0)), vec3(2.2)) + totalEmissiveRadiance;`,
    )}`;
  };
  const toonKey = material.customProgramCacheKey;
  material.customProgramCacheKey = () => `${toonKey()}|wheat|contrast`;
  shared = {
    geometry,
    material,
    sproutScale(g) {
      if (!(g > 0.18)) return 0;
      const k = Math.min(1, (g - 0.18) / 0.82);
      return k * k;
    },
    setTime(t) {
      time.value = t;
    },
    setContrast(value) {
      contrast.value = value;
    },
  };
  return shared;
}

/**
 * @param {{ id?: string, polygon: number[][], step?: number, jitter?: number }} field
 * @param {number} [seed]
 */
export function wheatTuftPositions(field, seed) {
  const poly = field?.polygon ?? [];
  if (poly.length < 3) return [];
  const step = field.step ?? STEP;
  const jitter = field.jitter ?? JITTER;
  const random = rng('wheat.layout', seed, field.id ?? '');
  let minX = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxZ = -Infinity;
  for (const [x, z] of poly) {
    minX = Math.min(minX, x);
    minZ = Math.min(minZ, z);
    maxX = Math.max(maxX, x);
    maxZ = Math.max(maxZ, z);
  }
  const out = [];
  const rowStep = step * 0.866;
  let row = 0;
  for (let z = minZ + rowStep / 2; z <= maxZ; z += rowStep, row += 1) {
    const offset = row % 2 ? step / 2 : 0;
    for (let x = minX + step / 2 + offset; x <= maxX; x += step) {
      const px = x + (random() * 2 - 1) * jitter;
      const pz = z + (random() * 2 - 1) * jitter;
      // 原片麦叶朝同一个方向倒，不每丛随机转。yaw 45° 时屏幕向右是 (1,1)。
      const rotY = Math.PI / 4 + (random() - 0.5) * 0.35;
      const scale = 0.92 + random() * 0.16;
      if (!insidePolygon(px, pz, poly)) continue;
      out.push({ x: px, z: pz, rotY, scale });
    }
  }
  return out;
}

/**
 * @param {{ id?: string, polygon: number[][], step?: number, jitter?: number }} field
 * @param {{ positions?: { x: number, z: number, rotY: number, scale: number }[] }} [opts]
 */
export function buildWheatField(field, { positions = wheatTuftPositions(field) } = {}) {
  const asset = wheatTuftAsset();
  const mesh = new THREE.InstancedMesh(asset.geometry, asset.material, Math.max(1, positions.length));
  mesh.count = positions.length;
  const dummy = new THREE.Object3D();
  positions.forEach((p, i) => {
    dummy.position.set(p.x, 0, p.z);
    dummy.rotation.set(0, p.rotY, 0);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  // 麦丛不投阴影：一丛 12 片叶，整块地进阴影贴图会把三角形数乘一遍，
  // 地面上只剩一团软影，和原片的差别小于这一笔开销。
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.name = `wheat:${field?.id ?? 'field'}`;
  mesh.userData.positions = positions;
  mesh.computeBoundingSphere();
  return mesh;
}
