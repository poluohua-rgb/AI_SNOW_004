/**
 * 冻结 API（WP00 基础实现，WP09 只改内部）。
 *
 * addOutline(object3D, { px = 1.6, color, opacity })
 *   给网格加一圈反向外壳。正交相机下外扩量是恒定像素：
 *   世界单位 = px / pxPerUnit = px * frustumHeight / resolution.y。
 *   这里 resolution 用逻辑分辨率 720×1280，所以描边不随 devicePixelRatio 变细。
 *
 * 普通 Mesh 的外壳挂在网格下面。InstancedMesh 的外壳是同实例数的兄弟节点，
 * 并且共用 instanceMatrix，所以实例每帧改矩阵时描边跟着走。
 * 顶点着色器在 USE_INSTANCING 下乘 instanceMatrix（Three 会注入这个 attribute）。
 * 调用时物体已经在场景里才能把外壳挂到父节点；否则先 scene.add(mesh) 再 addOutline(mesh)。
 * 外壳打了 userData.isOutline，重复调用不会叠两层。
 *
 * 颜色：道具 #2A1E18（alpha 0.85），角色和动物 #1A1A22，箭头 #111820。
 * 小麦、地面贴花、光柱、粒子不要调用本函数。
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { FRUSTUM_H } from '../../config/camera.js';
import { VIEW } from '../../config/units.js';

const materials = new Map();

function outlineMaterial(px, color, opacity) {
  const key = `${px}|${color}|${opacity}`;
  const cached = materials.get(key);
  if (cached) return cached;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: opacity < 1,
    depthWrite: opacity >= 1,
    depthTest: true,
    toneMapped: false,
    premultipliedAlpha: true,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
      uPx: { value: px },
      uFrustumHeight: { value: FRUSTUM_H },
      uResolution: { value: new THREE.Vector2(VIEW.width, VIEW.height) },
    },
    vertexShader: /* glsl */ `
      uniform float uPx;
      uniform float uFrustumHeight;
      uniform vec2 uResolution;
      void main() {
        vec4 local = vec4(position, 1.0);
        vec3 n = normal;
        #ifdef USE_INSTANCING
          local = instanceMatrix * local;
          n = mat3(instanceMatrix) * n;
        #endif
        vec4 mvPosition = modelViewMatrix * local;
        vec3 viewNormal = normalize(mat3(modelViewMatrix) * n);
        float unitsPerPx = uFrustumHeight / uResolution.y;
        mvPosition.xyz += viewNormal * (uPx * unitsPerPx);
        gl_Position = projectionMatrix * mvPosition;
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
  materials.set(key, mat);
  return mat;
}

function makeShell(source, material) {
  if (source.isInstancedMesh) {
    const shell = new THREE.InstancedMesh(source.geometry, material, source.instanceMatrix.count);
    shell.instanceMatrix = source.instanceMatrix;
    shell.count = source.count;
    shell.frustumCulled = false;
    return shell;
  }
  return new THREE.Mesh(source.geometry, material);
}

/** 实例数量变化后，让共用矩阵的外壳画同样多的份。 */
export function syncOutline(mesh) {
  const shell = mesh?.userData?.outlineShell;
  if (!shell) return;
  shell.count = mesh.count;
  shell.visible = mesh.visible;
}

/**
 * @param {THREE.Object3D} object3D
 * @param {{ px?: number, color?: string, opacity?: number }} [opts]
 */
export function addOutline(object3D, { px = 1.6, color = HEX.outlineProp, opacity = 0.85 } = {}) {
  const pending = [];
  object3D.traverse((obj) => {
    if (!obj.isMesh || obj.userData.isOutline || obj.userData.hasOutline) return;
    const shell = makeShell(obj, outlineMaterial(px, color, opacity));
    shell.userData.isOutline = true;
    shell.castShadow = false;
    shell.receiveShadow = false;
    shell.renderOrder = (obj.renderOrder ?? 0) + 1;
    if (!obj.isInstancedMesh) shell.frustumCulled = obj.frustumCulled;
    obj.userData.hasOutline = true;
    obj.userData.outlineShell = shell;
    if (obj.isInstancedMesh) pending.push([obj, shell]);
    else obj.add(shell);
  });
  for (const [obj, shell] of pending) {
    if (obj.parent) obj.parent.add(shell);
  }
  return object3D;
}
