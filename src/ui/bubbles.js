/**
 * OWNER: WP10。顾客气泡。圆心钉在头顶投影上。
 * want 用整张 88×100；done 缩到 0.62，0.5 秒后消失。
 */

import * as THREE from 'three';
import { BODY, VIEW } from '../config/units.js';
import { BUBBLE_SIZE, paintBubble } from '../textures/ui/paint.js';
import { createDynamicTexture } from '../textures/texCache.js';
import { makeQuad, placeQuad } from './overlay.js';

export const BUBBLE_DONE_SCALE = 0.62;
const POOL = 8;
const DONE_HOLD = 0.5;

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
          if (t - born > DONE_HOLD) continue;
        } else {
          doneAt.delete(record.actorId);
        }
        const [px, py] = overlay.project(headPoint(actor));
        const scale = record.bubble === 'done' ? BUBBLE_DONE_SCALE : 1;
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
      pointer.visible = false;
      const counter = (world.stations ?? []).find((item) => item.id === 'counter1' && world.stationOpen?.(item.id));
      const stand = counter?.stand;
      if (stand) {
        const [px, py] = overlay.project([stand[0], 1.1, stand[1]]);
        if (py > VIEW.height - 100) {
          const x = Math.max(24, Math.min(VIEW.width - BUBBLE_SIZE.w - 16, px - BUBBLE_SIZE.cx));
          const y = Math.min(py - BUBBLE_SIZE.cy, VIEW.height - BUBBLE_SIZE.h - 8);
          pointer.visible = true;
          placeQuad(pointer, x, Math.max(y, VIEW.height - 140), BUBBLE_SIZE.w, BUBBLE_SIZE.h);
        }
      }
    },
  });
}
