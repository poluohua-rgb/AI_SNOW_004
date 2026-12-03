/**
 * OWNER: WP10。
 * 三块都贴 WP06 量好的盒子：胶囊、钞票图标、数字。
 * 数字等于 world.hud。结算页期间这层仍留在场景里，供冻结底图带上散景；
 * 合成时由 renderFrozen 拿掉，不会和模糊后的 HUD 叠成两层。
 */

import * as THREE from 'three';
import { HUD_DIGIT_BOX, HUD_LAYOUT, paintDigits, paintHudCapsule, paintHudIcon } from '../textures/ui/paint.js';
import { getTexture, createDynamicTexture } from '../textures/texCache.js';
import { makeQuad, placeQuad } from './overlay.js';

const material = (map) => new THREE.MeshBasicMaterial({
  map,
  transparent: true,
  toneMapped: false,
  depthTest: false,
});

export function createHud(overlay) {
  const iconBox = HUD_LAYOUT.icon;
  const capsuleBox = HUD_LAYOUT.capsule;
  const digitBox = HUD_DIGIT_BOX;
  const iconTex = getTexture('hud-icon', {
    w: iconBox.w * 2,
    h: iconBox.h * 2,
    painter: (ctx) => paintHudIcon(ctx),
    mipmaps: false,
  });
  const capsuleTex = getTexture('hud-capsule', {
    w: capsuleBox.w * 2,
    h: capsuleBox.h * 2,
    painter: (ctx) => paintHudCapsule(ctx),
    mipmaps: false,
  });
  const digits = createDynamicTexture('hud-digits', digitBox.w * 2, digitBox.h * 2);
  let shown = '';
  const capsule = makeQuad(capsuleBox.x, capsuleBox.y, capsuleBox.w, capsuleBox.h, material(capsuleTex));
  const icon = makeQuad(iconBox.x, iconBox.y, iconBox.w, iconBox.h, material(iconTex));
  const digitQuad = makeQuad(digitBox.x, digitBox.y, digitBox.w, digitBox.h, material(digits.texture));
  overlay.addLayer('hud', 10, {
    quads: [capsule, icon, digitQuad],
    update(_t, world) {
      // 结算页的实时 HUD 由 renderFrozen 在合成时拿掉，避免和冻结帧叠两层。
      // 贴图本身留着：冻结底图要带上原片那种绿色钞票散景，seek 过了 72.267 也一样。
      capsule.visible = true;
      icon.visible = true;
      digitQuad.visible = true;
      const text = String(world.hud ?? 0);
      if (text === shown) return;
      shown = text;
      digits.redraw((ctx) => paintDigits(ctx, text, { box: digitBox }), null);
      placeQuad(digitQuad, digitBox.x, digitBox.y, digitBox.w, digitBox.h);
    },
  });
}
