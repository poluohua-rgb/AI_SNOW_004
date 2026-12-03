/**
 * OWNER: WP09 — 整文件替换。app 依赖这些方法：
 *   createCameraRig(calibration) -> rig
 *   rig.camera                 当前 THREE.Camera
 *   rig.snap(world)            回放/截图：相机目标 = camera-track.json 在 world.t 的 target
 *                              不把脚拉回画面中心。70.30–72.10 的推镜是这条轨迹里的平移。
 *   rig.followTick(world)      可玩：每 tick 按半衰期阻尼跟主角
 *   rig.project(worldPos)      -> [px, py]，和 config/camera.js 的公式一致
 *   rig.setProjection('orthographic'|'perspective')
 */

import * as THREE from 'three';
import { VIEW } from '../config/units.js';
import { CAMERA, FRUSTUM_H, FRUSTUM_W, lookDirection } from '../config/camera.js';
import { cameraTargetForHero, projectWorld } from '../config/camera.js';
import { damp } from '../core/math.js';
import { sampleCameraTarget } from '../timeline/loaders.js';

/**
 * @param {typeof import('../config/calibration.js').CALIBRATION} cal
 */
export function createCameraRig(cal) {
  const pitch = cal.pitchDeg ?? CAMERA.pitchDeg;
  const yaw = cal.yawDeg ?? CAMERA.yawDeg;
  const ortho = new THREE.OrthographicCamera(
    -FRUSTUM_W / 2,
    FRUSTUM_W / 2,
    FRUSTUM_H / 2,
    -FRUSTUM_H / 2,
    CAMERA.near,
    CAMERA.far,
  );
  const persp = new THREE.PerspectiveCamera(cal.fov ?? CAMERA.fov, VIEW.width / VIEW.height, CAMERA.near, CAMERA.far);
  let active = ortho;
  let projection = 'orthographic';
  const target = new THREE.Vector3();
  const current = { x: 0, z: 0 };
  const dir = lookDirection(pitch, yaw);

  function place(x, z) {
    target.set(x, 0, z);
    const dist = CAMERA.distance;
    active.position.set(x - dir[0] * dist, -dir[1] * dist, z - dir[2] * dist);
    active.up.set(0, 1, 0);
    active.lookAt(target);
    active.updateMatrixWorld();
  }

  return {
    get camera() {
      return active;
    },
    get target() {
      return target;
    },
    get projection() {
      return projection;
    },
    frustumHeight: FRUSTUM_H,
    setProjection(mode) {
      projection = mode === 'perspective' ? 'perspective' : 'orthographic';
      active = projection === 'perspective' ? persp : ortho;
      place(current.x, current.z);
    },
    snap(world) {
      const sample = world.tracks?.camera
        ? sampleCameraTarget(world.tracks.camera, world.t)
        : [0, 0];
      current.x = sample[0];
      current.z = sample[1];
      place(current.x, current.z);
    },
    followTick(world) {
      const hero = world.actor('hero');
      const desired = hero
        ? cameraTargetForHero(hero.pos[0], hero.pos[1], pitch, yaw)
        : [current.x, current.z];
      const dt = 1 / world.hz;
      current.x = damp(current.x, desired[0], CAMERA.followHalfLife, dt);
      current.z = damp(current.z, desired[1], CAMERA.followHalfLife, dt);
      place(current.x, current.z);
    },
    project(worldPos) {
      return projectWorld(worldPos, [target.x, target.z], pitch, yaw);
    },
  };
}
