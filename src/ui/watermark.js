/**
 * OWNER: WP10 — 整文件替换。
 * 水印 174×56。world.flags.watermark 为 left 或 right。
 * 右下坐标是 units.UI_BOX 里的占位镜像，WP10 按画面再校准。
 */

import * as THREE from 'three';
import { UI_BOX } from '../config/units.js';
import { getTexture } from '../textures/texCache.js';
import { paintWatermark } from '../textures/ui/paint.js';
import { makeQuad, placeQuad } from './overlay.js';

export function createWatermark(overlay) {
  const box = UI_BOX.watermark;
  const texture = getTexture('watermark', {
    w: box.w * 2,
    h: box.h * 2,
    painter: (ctx) => paintWatermark(ctx),
    mipmaps: false,
  });
  const quad = makeQuad(box.left.x, box.left.y, box.w, box.h, new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    toneMapped: false,
    depthTest: false,
  }));
  overlay.addLayer('watermark', 11, {
    quads: [quad],
    update(_t, world) {
      const spot = world.flags.watermark === 'right' ? box.right : box.left;
      placeQuad(quad, spot.x, spot.y, box.w, box.h);
      quad.visible = world.t < 72.2;
    },
  });
}
