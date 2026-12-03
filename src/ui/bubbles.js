/**
 * OWNER: WP10 — 整文件替换。
 * 顾客气泡。骨架没有顾客，图层留着，WP10 用 overlay.project 把气泡钉在头顶。
 */

import * as THREE from 'three';
import { UI_BOX } from '../config/units.js';
import { getTexture } from '../textures/texCache.js';
import { paintBubble } from '../textures/ui/paint.js';
import { makeQuad } from './overlay.js';

export function createBubbles(overlay) {
  const size = UI_BOX.bubble.d;
  const want = getTexture('bubble-want', {
    w: 128,
    h: 160,
    painter: (ctx) => paintBubble(ctx, { state: 'want' }),
    mipmaps: false,
  });
  const quad = makeQuad(0, 0, size, size * 1.25, new THREE.MeshBasicMaterial({
    map: want,
    transparent: true,
    toneMapped: false,
    depthTest: false,
  }));
  quad.visible = false;
  overlay.addLayer('bubbles', 12, {
    quads: [quad],
    update() {
      quad.visible = false;
    },
  });
}
