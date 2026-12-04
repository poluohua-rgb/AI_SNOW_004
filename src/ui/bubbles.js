/**
 * OWNER: WP10。顾客气泡。圆心钉在头顶投影上。
 * want 用整张 88×100。done 按原片成交 4 帧：先放到 1.09（对勾 60×41），
 * 随后每帧缩小并往右下飞（45×33、35×23、20×15），满 4 帧消失。
 */

import * as THREE from 'three';
import { BODY, VIEW } from '../config/units.js';
import { BUBBLE_SIZE, paintBubble } from '../textures/ui/paint.js';
import { createDynamicTexture } from '../textures/texCache.js';
import { makeQuad, placeQuad } from './overlay.js';

/** done 气泡逐帧（30 fps）的缩放和相对头顶的屏幕偏移。 */
export const BUBBLE_DONE_FRAMES = Object.freeze([
  Object.freeze({ scale: 1.09, dx: 0, dy: 0 }),
  Object.freeze({ scale: 0.82, dx: 34, dy: 4 }),
  Object.freeze({ scale: 0.64, dx: 52, dy: 22 }),
  Object.freeze({ scale: 0.37, dx: 68, dy: 43 }),
]);
const POOL = 8;

function headPoint(actor) {
  const height = actor.variant === 'hero' ? BODY.stout.height : BODY.slim.height;
  return [actor.pos[0], height * 0.92, actor.pos[1]];
}

export function createBubbles(overlay) {
  const wantTex = createDynamicTexture('bubble-want', BUBBLE_SIZE.w * 2, BUBBLE_SIZE.h * 2);
  const want2Tex = createDynamicTexture('bubble-want-2', BUBBLE_SIZE.w * 2, BUBBLE_SIZE.h * 2);
  const doneTex = createDynamicTexture('bubble-done', BUBBLE_SIZE.w * 2, BUBBLE_SIZE.h * 2);
  wantTex.redraw((ctx) => paintBubble(ctx, { state: 'want', count: 1 }), null);
  want2Tex.redraw((ctx) => paintBubble(ctx, { state: 'want', count: 2 }), null);
  doneTex.redraw((ctx) => paintBubble(ctx, { state: 'done' }), null);
  const quads = [];
  for (let i = 0; i < POOL; i += 1) {
    const quad = makeQuad(0, 0, BUBBLE_SIZE.w, BUBBLE_SIZE.h, new THREE.MeshBasicMaterial({
      map: wantTex.texture,
      transparent: true,
      toneMapped: false,
      depthTest: false,
    }));
    quad.visible = false;
    quads.push(quad);
  }
  const pointer = makeQuad(0, 0, BUBBLE_SIZE.w, BUBBLE_SIZE.h, new THREE.MeshBasicMaterial({
    map: wantTex.texture,
    transparent: true,
    toneMapped: false,
    depthTest: false,
  }));
  pointer.visible = false;
  const doneAt = new Map();
  overlay.addLayer('bubbles', 12, {
    quads: [...quads, pointer],
    update(t, world) {
      const records = (world.customers ?? []).filter((record) => record.bubble === 'want' || record.bubble === 'done');
      quads.forEach((quad) => {
        quad.visible = false;
      });
      let slot = 0;
      for (const record of records) {
        if (slot >= quads.length) break;
        const actor = world.actor?.(record.actorId);
        if (!actor) continue;
        let born = doneAt.get(record.actorId);
        if (record.bubble === 'done') {
          if (born == null) {
            born = t;
            doneAt.set(record.actorId, born);
          }
          if ((t - born) * 30 >= BUBBLE_DONE_FRAMES.length - 1e-6) continue;
        } else {
          doneAt.delete(record.actorId);
        }
        let [px, py] = overlay.project(headPoint(actor));
        let scale = 1;
        if (record.bubble === 'done') {
          const pose = BUBBLE_DONE_FRAMES[Math.min(BUBBLE_DONE_FRAMES.length - 1, Math.floor((t - born) * 30 + 1e-6))];
          scale = pose.scale;
          px += pose.dx;
          py += pose.dy;
        }
        const w = BUBBLE_SIZE.w * scale;
        const h = BUBBLE_SIZE.h * scale;
        const quad = quads[slot];
        slot += 1;
        const wantMap = record.crates === 2 ? want2Tex.texture : wantTex.texture;
        quad.material.map = record.bubble === 'done' ? doneTex.texture : wantMap;
        quad.visible = true;
        placeQuad(quad, px - BUBBLE_SIZE.cx * scale, py - BUBBLE_SIZE.cy * scale, w, h);
        quad.scale.set(scale, scale, 1);
      }
      // 原片在镜头离开柜台时左下角没有离屏牛奶泡。头上的气泡仍由上面的循环画。
      pointer.visible = false;
    },
  });
}
