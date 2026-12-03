/**
 * OWNER: WP10 — 整文件替换。
 * createHud(overlay) 往叠加层注册 'hud'。数字等于 world.hud（主角背上的钞票件数）。
 * 盒子是 units.UI_BOX.hud：(32, 71) 起 152×52。
 */

import * as THREE from 'three';
import { UI_BOX } from '../config/units.js';
import { getTexture, createDynamicTexture } from '../textures/texCache.js';
import { paintDigits, paintHudCapsule, paintHudIcon } from '../textures/ui/paint.js';
import { makeQuad } from './overlay.js';

export function createHud(overlay) {
  const box = UI_BOX.hud;
  const iconTex = getTexture('hud-icon', {
    w: UI_BOX.hudIcon.w * 2,
    h: UI_BOX.hudIcon.h * 2,
    painter: (ctx) => paintHudIcon(ctx),
    mipmaps: false,
  });
  const capsuleTex = getTexture('hud-capsule', {
    w: box.w * 2,
    h: box.h * 2,
    painter: (ctx) => paintHudCapsule(ctx),
    mipmaps: false,
  });
  const digits = createDynamicTexture('hud-digits', 180, 80);
  let shown = '';
  const icon = makeQuad(box.x, box.y + 3, UI_BOX.hudIcon.w, UI_BOX.hudIcon.h, new THREE.MeshBasicMaterial({
    map: iconTex,
    transparent: true,
    toneMapped: false,
    depthTest: false,
  }));
  const capsule = makeQuad(box.x, box.y, box.w, box.h, new THREE.MeshBasicMaterial({
    map: capsuleTex,
    transparent: true,
    toneMapped: false,
    depthTest: false,
  }));
  const digitQuad = makeQuad(box.x + 78, box.y + 8, 64, 36, new THREE.MeshBasicMaterial({
    map: digits.texture,
    transparent: true,
    toneMapped: false,
    depthTest: false,
  }));
  overlay.addLayer('hud', 10, {
    quads: [capsule, icon, digitQuad],
    update(_t, world) {
      const text = String(world.hud ?? 0);
      if (text === shown) return;
      shown = text;
      digits.redraw((ctx) => paintDigits(ctx, text), null);
    },
  });
}
