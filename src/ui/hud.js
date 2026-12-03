/**
 * OWNER: WP10。
 * 三块都贴 WP06 量好的盒子：胶囊、钞票图标、数字。
 * 数字等于 world.hud。结算页冻结之后这层让开，避免和冻结帧叠两层。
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
      const hide = Boolean(world.flags?.endcard) || world.t >= 72.267;
      capsule.visible = !hide;
      icon.visible = !hide;
      digitQuad.visible = !hide;
      if (hide) return;
      const text = String(world.hud ?? 0);
      if (text === shown) return;
      shown = text;
      digits.redraw((ctx) => paintDigits(ctx, text, { box: digitBox }), null);
      placeQuad(digitQuad, digitBox.x, digitBox.y, digitBox.w, digitBox.h);
    },
  });
}
