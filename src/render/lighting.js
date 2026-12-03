/**
 * OWNER: WP09
 * 方向光 + 2048 软阴影。地面阴影朝向是 calibration.shadowGround
 * （屏幕竖直向上偏右，向量比由测试锁在 1.86），仰角 lightElevationDeg。
 * 阴影相机盖住当前视锥，并在上方多留 shadowHeadroom 给破屏高塔。
 * 目标点按阴影纹素对齐，平移时阴影不在纹素之间闪。
 */

import * as THREE from 'three';
import { CAMERA, lightDirection } from '../config/camera.js';

const _center = new THREE.Vector3();
const _snapped = new THREE.Vector3();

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
  sun.shadow.bias = -0.00018;
  sun.shadow.radius = 2;
  const extent = 9;
  const cam = sun.shadow.camera;
  cam.left = -extent;
  cam.right = extent;
  cam.bottom = -extent;
  cam.top = extent + CAMERA.shadowHeadroom;
  cam.near = 0.5;
  cam.far = 90;
  cam.updateProjectionMatrix();
  scene.add(ambient, sun, sun.target);

  const towardLight = lightDirection(cal.lightElevationDeg, cal.shadowGround);
  const dist = 40;
  const mapSize = CAMERA.shadowMapSize;

  return {
    sun,
    ambient,
    /**
     * @param {{ x: number, z: number }} target 相机正在看的地面点
     */
    update(target) {
      const y = 2;
      sun.target.position.set(target.x, y, target.z);
      sun.position.set(
        target.x + towardLight[0] * dist,
        y + towardLight[1] * dist,
        target.z + towardLight[2] * dist,
      );
      sun.updateMatrixWorld(true);
      sun.target.updateMatrixWorld(true);
      cam.updateMatrixWorld(true);

      _center.set(target.x, y, target.z).applyMatrix4(cam.matrixWorldInverse);
      const texelX = (cam.right - cam.left) / mapSize;
      const texelY = (cam.top - cam.bottom) / mapSize;
      _snapped.set(
        Math.round(_center.x / texelX) * texelX,
        Math.round(_center.y / texelY) * texelY,
        _center.z,
      ).applyMatrix4(cam.matrixWorld);
      const dx = _snapped.x - target.x;
      const dy = _snapped.y - y;
      const dz = _snapped.z - target.z;
      sun.position.x += dx;
      sun.position.y += dy;
      sun.position.z += dz;
      sun.target.position.x += dx;
      sun.target.position.y += dy;
      sun.target.position.z += dz;
      sun.updateMatrixWorld(true);
      sun.target.updateMatrixWorld(true);
    },
  };
}
