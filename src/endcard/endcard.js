/**
 * OWNER: WP10 — 整文件替换。结算页时间线、coverflow、交互都在这里。
 * 骨架在 world.flags.endcard（72.20s 的 endcard.start）之后铺一张占位合成，
 * 证明叠加层能盖住画面。正式版按架构 §5.4 从 72.20s 往后做模糊、滑入和扫光。
 */

import * as THREE from 'three';
import { UI_BOX, VIEW } from '../config/units.js';
import { createDynamicTexture } from '../textures/texCache.js';
import { paintCard } from './art/cards/index.js';
import { paintButton } from './art/button.js';
import { makeQuad } from '../ui/overlay.js';

export function createEndcard(overlay) {
  const plate = createDynamicTexture('endcard-plate', 360, 640);
  let stamp = -1;
  const material = new THREE.MeshBasicMaterial({
    map: plate.texture,
    transparent: true,
    toneMapped: false,
    depthTest: false,
  });
  const quad = makeQuad(0, 0, VIEW.width, VIEW.height, material);
  quad.visible = false;
  overlay.addLayer('endcard', 15, {
    quads: [quad],
    update(t, world) {
      const on = Boolean(world.flags.endcard) || t >= 72.2;
      quad.visible = on;
      if (!on) return;
      const key = Math.round(t * 10);
      if (key === stamp) return;
      stamp = key;
      plate.redraw((ctx, w, h) => {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(0, 0, w, h);
        const scale = w / VIEW.width;
        for (let i = 0; i < 5; i += 1) {
          const cw = 70;
          const ch = 122;
          const x = 16 + i * 68;
          ctx.save();
          ctx.translate(x, 90);
          ctx.beginPath();
          ctx.rect(0, 0, cw, ch);
          ctx.clip();
          paintCard(i, ctx, cw, ch, t);
          ctx.restore();
          ctx.strokeStyle = '#4EB8F5';
          ctx.strokeRect(x, 90, cw, ch);
        }
        ctx.save();
        ctx.translate(UI_BOX.cta.x * scale, UI_BOX.cta.y * scale);
        ctx.scale(scale, scale);
        ctx.beginPath();
        ctx.rect(0, 0, UI_BOX.cta.w, UI_BOX.cta.h);
        ctx.clip();
        paintButton(ctx, { sweep: 0 });
        ctx.restore();
      }, null);
    },
  });
}
