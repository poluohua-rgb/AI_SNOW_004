/**
 * OWNER: WP09 — 整文件替换。
 * 方向光 + 4096 阴影。阴影在地面上的朝向是 calibration.shadowGround，仰角 lightElevationDeg。
 * update(target) 把阴影相机绑在相机目标点上，并按纹素取整，减轻平移闪烁。
 * normalBias 默认 0.02。
 */

import * as THREE from 'three';
import { CAMERA, lightDirection } from '../config/camera.js';

/**
 * @param {THREE.Scene} scene
 * @param {typeof import('../config/calibration.js').CALIBRATION} cal
 */
export function createLighting(scene, cal) {
  const ambient = new THREE.AmbientLight(0xffffff, 0.18);
  const sun = new THREE.DirectionalLight(0xfff4e8, 1.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(CAMERA.shadowMapSize, CAMERA.shadowMapSize);
  sun.shadow.normalBias = cal.shadowNormalBias ?? CAMERA.shadowNormalBias;
  sun.shadow.bias = -0.00012;
  const extent = 7;
  const cam = sun.shadow.camera;
  cam.left = -extent;
  cam.right = extent;
  cam.top = extent + CAMERA.shadowHeadroom;
  cam.bottom = -extent;
  cam.near = 0.5;
  cam.far = 90;
  scene.add(ambient, sun, sun.target);

  const towardLight = lightDirection(cal.lightElevationDeg, cal.shadowGround);
  const texel = (extent * 2) / CAMERA.shadowMapSize;

  return {
    sun,
    ambient,
    /**
     * @param {{ x: number, z: number }} target 相机正在看的地面点
     */
    update(target) {
      const x = Math.round(target.x / texel) * texel;
      const z = Math.round(target.z / texel) * texel;
      sun.target.position.set(x, 0, z);
      sun.position.set(x + towardLight[0] * 36, towardLight[1] * 36, z + towardLight[2] * 36);
      sun.target.updateMatrixWorld();
      cam.updateProjectionMatrix();
    },
  };
}
