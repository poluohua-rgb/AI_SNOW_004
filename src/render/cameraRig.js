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
import { CAMERA, FRUSTUM_H, FRUSTUM_W, cameraTargetForHero, lookDirection, projectWorld } from '../config/camera.js';
import { Events } from '../contracts.js';
import { damp, smoothstep } from '../core/math.js';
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
    0.1,
    200,
  );
  const persp = new THREE.PerspectiveCamera(
    cal.fov ?? CAMERA.fov,
    VIEW.width / VIEW.height,
    CAMERA.near,
    CAMERA.far,
  );
  let active = persp;
  let projection = 'perspective';
  const target = new THREE.Vector3();
  const current = { x: 0, z: 0 };
  const dir = lookDirection(pitch, yaw);
  let pushDelta = null;

  function eventTime(world, name) {
    const log = world.bus?.log;
    if (!log) return null;
    for (let i = log.length - 1; i >= 0; i -= 1) {
      if (log[i].name === name && Number.isFinite(log[i].payload?.t)) return log[i].payload.t;
    }
    return null;
  }

  /** 结尾推镜的位移取自轨迹在 pushIn 窗口里的差值，不写死世界坐标。 */
  function trackPush(world) {
    if (pushDelta) return pushDelta;
    const track = world.tracks?.camera;
    if (!track?.target?.length) {
      pushDelta = [0, 0];
      return pushDelta;
    }
    const a = sampleCameraTarget(track, CAMERA.pushInStart);
    const b = sampleCameraTarget(track, CAMERA.pushInEnd);
    pushDelta = [b[0] - a[0], b[1] - a[1]];
    return pushDelta;
  }

  function viewTime(world) {
    if (!world.flags?.endcard) return world.t;
    const t0 = eventTime(world, Events.ENDCARD_START);
    return t0 == null ? world.t : Math.min(world.t, t0);
  }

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
        ? sampleCameraTarget(world.tracks.camera, viewTime(world))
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
      let x = desired[0];
      let z = desired[1];
      if (world.flags?.expanded) {
        const t0 = eventTime(world, Events.EXPANSION_UNLOCK);
        if (t0 != null) {
          const span = Math.max(0.2, CAMERA.pushInEnd - CAMERA.pushInStart);
          const u = smoothstep(0, 1, (world.t - t0) / span);
          const delta = trackPush(world);
          x += delta[0] * u;
          z += delta[1] * u;
        }
      }
      const dt = 1 / world.hz;
      current.x = damp(current.x, x, CAMERA.followHalfLife, dt);
      current.z = damp(current.z, z, CAMERA.followHalfLife, dt);
      place(current.x, current.z);
    },
    project(worldPos) {
      return projectWorld(worldPos, [target.x, target.z], pitch, yaw);
    },
  };
}
