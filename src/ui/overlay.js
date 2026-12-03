/**
 * 冻结叠加层（WP00）。像素空间的正交场景，720×1280，y 向下。
 * 主场景画完之后再画到同一张 RT 上，所以截图能带上 HUD、水印、气泡和飘雪。
 *
 * const overlay = createOverlay();
 * overlay.setProjector((worldPos) => cameraRig.project(worldPos));
 * overlay.addLayer(name, z, {
 *   update(t, world, gameCamera) {},
 *   quads: [makeQuad(x, y, w, h, material), ...],
 * });
 * overlay.project([x, y, z]) -> [px, py]
 *
 * z 越大越靠前。相机在 z = 40 朝原点看，图层 z 用 0..15（不要用到 40，那会贴在近平面上被裁掉）。
 * makeQuad / placeQuad 的 (x, y) 是左上角，y 向下，和 spec 的像素盒一致。
 * 场景内部的 y 是这个值的相反数：投影矩阵的 Y 必须是正的，否则正面会被剔除。
 * 改位置用 placeQuad，不要把屏幕 y 直接写进 position.y。
 */

import * as THREE from 'three';
import { VIEW } from '../config/units.js';

export function createOverlay() {
  const scene = new THREE.Scene();
  // top > bottom，投影的 Y 缩放是正的，FrontSide 的四边形不会被背面剔除。
  // 屏幕 y 向下，所以 makeQuad 把传入的 y 取负后再放进这个场景。
  const camera = new THREE.OrthographicCamera(0, VIEW.width, 0, -VIEW.height, 0.1, 80);
  camera.position.set(0, 0, 40);
  camera.lookAt(0, 0, 0);
  /** @type {Map<string, { name: string, z: number, group: THREE.Group, spec: any }>} */
  const layers = new Map();
  let projector = () => [0, 0];

  return {
    scene,
    camera,
    /** @param {(worldPos: number[]) => [number, number]} fn */
    setProjector(fn) {
      projector = fn;
    },
    /** @param {number[]} worldPos [x, y, z] */
    project(worldPos) {
      return projector(worldPos);
    },
    /**
     * @param {string} name
     * @param {number} z
     * @param {{ update?: Function, quads?: THREE.Object3D[] }} spec
     */
    addLayer(name, z, spec = {}) {
      const previous = layers.get(name);
      if (previous) scene.remove(previous.group);
      const group = new THREE.Group();
      group.name = name;
      group.position.z = z;
      for (const quad of spec.quads ?? []) group.add(quad);
      scene.add(group);
      const layer = { name, z, group, spec };
      layers.set(name, layer);
      return group;
    },
    removeLayer(name) {
      const layer = layers.get(name);
      if (!layer) return;
      scene.remove(layer.group);
      layers.delete(name);
    },
    update(t, world, gameCamera) {
      for (const layer of layers.values()) layer.spec.update?.(t, world, gameCamera);
    },
  };
}

/**
 * 左上角 (x, y)、宽 w、高 h 的屏幕四边形。材质自备。
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @param {THREE.Material} material
 */
export function placeQuad(mesh, x, y, w, h) {
  mesh.position.set(x + w / 2, -(y + h / 2), mesh.position.z);
}

export function makeQuad(x, y, w, h, material) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
  placeQuad(mesh, x, y, w, h);
  return mesh;
}
