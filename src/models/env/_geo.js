/**
 * OWNER: WP05
 * 环境模型共用的几何与材质小工具。
 */

import * as THREE from 'three';
import { toonMaterial } from '../../render/materials/toon.js';
import { addOutline } from '../../render/materials/outline.js';
import { HEX, SHADE_TINT } from '../../config/palette.js';
import { VIEW } from '../../config/units.js';

function byteChannels(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/**
 * shadeTint 是 sRGB 字节比，toon 在 sRGB 里混合。
 * 亮面颜色恰好是 litHex 时，暗面输出就是 shadeHex。
 * @returns {number[]}
 */
export function tintFromPair(litHex, shadeHex) {
  const lit = byteChannels(litHex);
  const shade = byteChannels(shadeHex);
  return lit.map((l, i) => Math.min(1, shade[i] / Math.max(1, l)));
}

/** palette.SHADE_TINT 已经是 sRGB 字节比。保留这个名字，避免各模型再做一次 gamma。 */
export function linearTint(ratio) {
  return [ratio[0], ratio[1], ratio[2]];
}

export const WOOD_TINT = linearTint(SHADE_TINT.fenceWood);

/** @param {{ map?: THREE.Texture, color?: string, tint?: readonly number[], vertexColors?: boolean, transparent?: boolean, side?: THREE.Side }} o */
export function envMat({ map = null, color = HEX.white, tint = linearTint(SHADE_TINT.default), vertexColors = false, transparent = false, side } = {}) {
  return toonMaterial({ map, color, shadeTint: tint, vertexColors, transparent, side });
}

/**
 * 圆角盒：在细分盒的基础上把角区顶点推到半径 r 的球面上，法线同步。
 * 盒子中心在原点。
 */
export function roundedBox(w, h, d, r = 0.02, seg = 3) {
  const geo = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const rr = Math.min(r, w / 2, h / 2, d / 2);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const hx = w / 2 - rr;
  const hy = h / 2 - rr;
  const hz = d / 2 - rr;
  const p = new THREE.Vector3();
  const inner = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    p.fromBufferAttribute(pos, i);
    inner.set(
      Math.max(-hx, Math.min(hx, p.x)),
      Math.max(-hy, Math.min(hy, p.y)),
      Math.max(-hz, Math.min(hz, p.z)),
    );
    const dir = p.clone().sub(inner);
    const len = dir.length();
    if (len < 1e-6) continue;
    dir.multiplyScalar(1 / len);
    // 只对处在倒角区的顶点做圆化：与面法线不共线的方向。
    const n = new THREE.Vector3().fromBufferAttribute(nor, i);
    if (Math.abs(dir.dot(n)) > 0.9999) {
      pos.setXYZ(i, inner.x + n.x * rr, inner.y + n.y * rr, inner.z + n.z * rr);
      continue;
    }
    pos.setXYZ(i, inner.x + dir.x * rr, inner.y + dir.y * rr, inner.z + dir.z * rr);
    nor.setXYZ(i, dir.x, dir.y, dir.z);
  }
  pos.needsUpdate = true;
  nor.needsUpdate = true;
  return geo;
}

/**
 * 网格加入父节点。默认投影、收影、加道具描边。
 * @returns {THREE.Mesh}
 */
export function addMesh(parent, geo, material, { x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, outline = true, outlineColor = HEX.outlineProp, opacity = 0.85, cast = true, name } = {}) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  if (name) mesh.name = name;
  parent.add(mesh);
  if (outline) addOutline(mesh, { px: 1.6, color: outlineColor, opacity });
  return mesh;
}

const instancedOutlineMats = new Map();

/**
 * InstancedMesh 的描边外壳（兄弟节点，加在 mesh.parent 下）。
 * render/materials/outline.js 的外壳着色器没有乘 instanceMatrix，所有实例的外壳会叠在原点，
 * 所以实例化的栅栏用这里的版本；参数和像素宽度换算与 addOutline 相同。
 */
export function addInstancedOutline(mesh, { px = 1.6, color = HEX.outlineProp, opacity = 0.85 } = {}) {
  const key = `${px}|${color}|${opacity}`;
  let material = instancedOutlineMats.get(key);
  if (!material) {
    material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: opacity < 1,
      depthWrite: opacity >= 1,
      toneMapped: false,
      premultipliedAlpha: true,
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: opacity },
        uPx: { value: px },
        uResolution: { value: new THREE.Vector2(VIEW.width, VIEW.height) },
      },
      vertexShader: /* glsl */ `
        uniform float uPx;
        uniform vec2 uResolution;
        void main() {
          vec4 local = vec4(position, 1.0);
          vec3 n = normal;
          #ifdef USE_INSTANCING
            local = instanceMatrix * local;
            n = mat3(instanceMatrix) * n;
          #endif
          vec4 mv = modelViewMatrix * local;
          vec4 clip = projectionMatrix * mv;
          float unitsPerPx = abs(clip.w) / (projectionMatrix[1][1] * uResolution.y * 0.5);
          mv.xyz += normalize(mat3(modelViewMatrix) * n) * (uPx * unitsPerPx);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        void main() {
          gl_FragColor = vec4(uColor, uOpacity);
          #include <colorspace_fragment>
          #include <premultiplied_alpha_fragment>
        }
      `,
    });
    instancedOutlineMats.set(key, material);
  }
  const shell = new THREE.InstancedMesh(mesh.geometry, material, mesh.instanceMatrix.count);
  shell.instanceMatrix = mesh.instanceMatrix;
  shell.count = mesh.count;
  shell.frustumCulled = false;
  shell.userData.isOutline = true;
  shell.renderOrder = (mesh.renderOrder ?? 0) + 1;
  shell.castShadow = false;
  shell.receiveShadow = false;
  shell.boundingSphere = mesh.boundingSphere;
  mesh.userData.hasOutline = true;
  mesh.userData.outlineShell = shell;
  mesh.parent?.add(shell);
  return shell;
}

/** 合并若干非索引几何（position/normal/uv/color 按第一份的属性集合）。 */
export function mergeGeometries(list) {
  const geos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const names = Object.keys(geos[0].attributes);
  const out = new THREE.BufferGeometry();
  for (const name of names) {
    const item = geos[0].attributes[name].itemSize;
    const total = geos.reduce((n, g) => n + g.attributes[name].count * item, 0);
    const arr = new Float32Array(total);
    let off = 0;
    for (const g of geos) {
      arr.set(g.attributes[name].array, off);
      off += g.attributes[name].count * item;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, item));
  }
  return out;
}

/** 多边形顶点数组 [[x,z]...] 的有向面积，> 0 为逆时针（x 右、z 下的平面里）。 */
export function signedArea(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i += 1) {
    const [x1, z1] = poly[i];
    const [x2, z2] = poly[(i + 1) % poly.length];
    a += x1 * z2 - x2 * z1;
  }
  return a / 2;
}

/** 去掉重复点与共线点。 */
export function cleanPolygon(poly, eps = 1e-4) {
  const pts = [];
  for (const p of poly) {
    const last = pts[pts.length - 1];
    if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > eps) pts.push(p);
  }
  if (pts.length > 2 && Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]) < eps) pts.pop();
  const out = [];
  for (let i = 0; i < pts.length; i += 1) {
    const a = pts[(i - 1 + pts.length) % pts.length];
    const b = pts[i];
    const c = pts[(i + 1) % pts.length];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (Math.abs(cross) > eps) out.push(b);
  }
  return out;
}

/**
 * 按斜接把多边形向外（d > 0）或向内（d < 0）平移 d。适用于本场景的直角多边形。
 */
export function offsetPolygon(poly, d) {
  const ccw = signedArea(poly) > 0 ? 1 : -1;
  const n = poly.length;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const a = poly[(i - 1 + n) % n];
    const b = poly[i];
    const c = poly[(i + 1) % n];
    const e1 = norm2([b[0] - a[0], b[1] - a[1]]);
    const e2 = norm2([c[0] - b[0], c[1] - b[1]]);
    const n1 = [e1[1] * ccw, -e1[0] * ccw];
    const n2 = [e2[1] * ccw, -e2[0] * ccw];
    const m = norm2([n1[0] + n2[0], n1[1] + n2[1]]);
    const cos = m[0] * n1[0] + m[1] * n1[1];
    const k = d / Math.max(0.2, cos);
    out.push([b[0] + m[0] * k, b[1] + m[1] * k]);
  }
  return out;
}

function norm2(v) {
  const l = Math.hypot(v[0], v[1]) || 1;
  return [v[0] / l, v[1] / l];
}

/**
 * 圆角多边形：每个角按半径 r 切掉并插入圆弧（凸角、凹角都可以）。
 * 返回更密的点列。
 */
export function roundPolygon(poly, r, seg = 6) {
  const n = poly.length;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const a = poly[(i - 1 + n) % n];
    const b = poly[i];
    const c = poly[(i + 1) % n];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    const rr = Math.min(r, la / 2, lc / 2);
    const ua = [(a[0] - b[0]) / la, (a[1] - b[1]) / la];
    const uc = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc];
    const p0 = [b[0] + ua[0] * rr, b[1] + ua[1] * rr];
    const p1 = [b[0] + uc[0] * rr, b[1] + uc[1] * rr];
    for (let k = 0; k <= seg; k += 1) {
      const t = k / seg;
      // 二次贝塞尔：p0 → b → p1。直角下非常接近圆弧。
      const x = (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * b[0] + t * t * p1[0];
      const z = (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * b[1] + t * t * p1[1];
      out.push([x, z]);
    }
  }
  return out;
}

/** [x,z] 点列 → THREE.Shape（Shape 平面里用 (x, -z)，几何绕 X 转 -90° 后回到 XZ）。 */
export function shapeFromXZ(points) {
  const shape = new THREE.Shape();
  points.forEach(([x, z], i) => (i ? shape.lineTo(x, -z) : shape.moveTo(x, -z)));
  shape.closePath();
  return shape;
}

export function pathFromXZ(points) {
  const path = new THREE.Path();
  points.forEach(([x, z], i) => (i ? path.lineTo(x, -z) : path.moveTo(x, -z)));
  path.closePath();
  return path;
}

/** 点是否在多边形内（射线法）。 */
export function insidePolygon(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const [xi, zi] = poly[i];
    const [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
