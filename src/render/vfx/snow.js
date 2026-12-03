/**
 * OWNER: WP09
 * 屏幕空间飘雪。位置是 f(index, t)，seek 之后不用重建历史。
 * 同屏 16 粒，6–8 px 的软雪点，大约 42 px/s 向左下。
 * 结算页开始后停掉，避免叠在模糊层上面；冻结帧里已经带上了当时的雪。
 */

import * as THREE from 'three';
import { VIEW } from '../../config/units.js';

const COUNT = 16;

/**
 * @param {number} index
 * @param {number} t 秒
 * @returns {[number, number]} 左上角像素，y 向下
 */
export function snowflake(index, t) {
  const i = Math.abs(index | 0);
  const speed = 42 + (i % 5) * 4;
  const slant = 0.4 + (i % 3) * 0.04;
  const spanY = VIEW.height + 48;
  const spanX = VIEW.width + 96;
  const y = ((i * 211 + t * speed) % spanY + spanY) % spanY - 24;
  let x = (i * 173 + 36 - t * speed * slant) % spanX;
  if (x < 0) x += spanX;
  return [x - 48, y];
}

/** @returns {{ w: number, h: number, alpha: number, tilt: number }} */
export function snowStyle(index) {
  const i = Math.abs(index | 0);
  return {
    w: 6 + (i % 3),
    h: 6 + (i % 3),
    alpha: 0.55 + (i % 3) * 0.06,
    tilt: -0.35 - (i % 3) * 0.08,
  };
}

/**
 * @param {{ addLayer: Function }} overlay
 */
export function attachSnow(overlay) {
  const flakes = [];
  for (let i = 0; i < COUNT; i += 1) {
    const material = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.6,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mesh.frustumCulled = false;
    flakes.push({ i, mesh, material });
  }
  overlay.addLayer('snow', 3, {
    quads: flakes.map((flake) => flake.mesh),
    update(t, world) {
      const on = !world?.flags?.endcard;
      for (const flake of flakes) {
        const style = snowStyle(flake.i);
        const [x, y] = snowflake(flake.i, t);
        flake.mesh.visible = on;
        flake.mesh.scale.set(style.w, style.h, 1);
        flake.mesh.position.set(x + style.w / 2, -(y + style.h / 2), 0);
        flake.mesh.rotation.z = style.tilt;
        flake.material.opacity = style.alpha;
      }
    },
  });
}
