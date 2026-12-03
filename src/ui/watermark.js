/**
 * OWNER: WP10。水印 174×56。
 * 左 (44,1152)，右 (506,1152)，45s 之后的左位 (47,1152)。
 * 16.0–16.6 和 44.6–45.0 交叉淡化，72.267–72.467 一起淡出。
 */

import * as THREE from 'three';
import { WATERMARK_SIZE, WATERMARK_SPOTS, paintWatermark } from '../textures/ui/paint.js';
import { getTexture } from '../textures/texCache.js';
import { makeQuad, placeQuad } from './overlay.js';

function fade(t, t0, t1) {
  if (t <= t0) return 0;
  if (t >= t1) return 1;
  const u = (t - t0) / (t1 - t0);
  return u * u * (3 - 2 * u);
}

/** 三个位置各自的透明度。flags.watermark === 'none' 时全关。 */
export function watermarkAlphas(t, side) {
  if (side === 'none') return { left: 0, right: 0, leftLate: 0 };
  const toRight = fade(t, 16, 16.6);
  const toLeft = fade(t, 44.6, 45);
  const out = 1 - fade(t, 72.267, 72.467);
  return {
    left: (1 - toRight) * (1 - toLeft) * out,
    right: toRight * (1 - toLeft) * out,
    leftLate: toLeft * out,
  };
}

export function createWatermark(overlay) {
  const box = WATERMARK_SIZE;
  const texture = getTexture('watermark', {
    w: box.w * 2,
    h: box.h * 2,
    painter: (ctx) => paintWatermark(ctx),
    mipmaps: false,
  });
  const spots = [
    ['left', WATERMARK_SPOTS.left],
    ['right', WATERMARK_SPOTS.right],
    ['leftLate', WATERMARK_SPOTS.leftLate],
  ];
  const quads = spots.map(([, spot]) => {
    const quad = makeQuad(spot.x, spot.y, box.w, box.h, new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      toneMapped: false,
      depthTest: false,
    }));
    placeQuad(quad, spot.x, spot.y, box.w, box.h);
    return quad;
  });
  overlay.addLayer('watermark', 11, {
    quads,
    update(t, world) {
      const alpha = watermarkAlphas(t, world.flags?.watermark ?? 'left');
      spots.forEach(([name], index) => {
        const quad = quads[index];
        const value = alpha[name];
        quad.visible = value > 0.01;
        quad.material.opacity = value;
      });
    },
  });
}
