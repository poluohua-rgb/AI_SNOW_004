/**
 * OWNER: WP10。结算页时间线、coverflow、扫光、手套、雪花和点击。
 * 美术函数来自 WP07。没换正式画之前，这些占位实现照原样调用。
 */

import * as THREE from 'three';
import { VIEW } from '../config/units.js';
import { createDynamicTexture } from '../textures/texCache.js';
import { paintBadge } from './art/badges.js';
import { paintButton } from './art/button.js';
import { paintCard } from './art/cards/index.js';
import { paintGlove } from './art/glove.js';
import { paintIceFrame } from './art/iceFrame.js';
import { paintLogo } from './art/logo.js';
import { paintSnowflake } from './art/snowflake.js';
import { CARD } from './carousel.js';
import { GLOVE } from './hand.js';
import {
  CTA_BOX,
  DISCLAIMER,
  DISCLAIMER_BOX,
  LOGO_BOX,
  endcardPose,
} from './pose.js';
import { makeQuad, placeQuad } from '../ui/overlay.js';

const basic = (map) => new THREE.MeshBasicMaterial({
  map,
  transparent: true,
  toneMapped: false,
  depthTest: false,
});

function paintCardFace(ctx, index, time) {
  const { width: w, height: h } = ctx.canvas;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  paintCard(index, ctx, w, h, time);
  ctx.restore();
  paintIceFrame(ctx, w, h);
}

function localPoint(canvas, ev) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((ev.clientX - rect.left) / Math.max(1, rect.width)) * VIEW.width,
    y: ((ev.clientY - rect.top) / Math.max(1, rect.height)) * VIEW.height,
  };
}

function hit(pt, box) {
  return pt.x >= box.x && pt.x <= box.x + box.w && pt.y >= box.y && pt.y <= box.y + box.h;
}

export function createEndcard(overlay) {
  const root = new THREE.Group();
  root.name = 'endcard';

  const veilMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0,
    toneMapped: false,
    depthTest: false,
  });
  const veil = makeQuad(0, 0, VIEW.width, VIEW.height, veilMat);
  root.add(veil);

  const cards = [];
  for (let index = 0; index < 5; index += 1) {
    const tex = createDynamicTexture(`endcard-card-${index}`, 248, 434);
    const quad = makeQuad(CARD.x, CARD.y, CARD.w, CARD.h, basic(tex.texture));
    quad.visible = false;
    root.add(quad);
    cards.push({ index, tex, quad, stamp: -1 });
  }

  const logoTex = createDynamicTexture('endcard-logo', LOGO_BOX.w, LOGO_BOX.h);
  const logo = makeQuad(LOGO_BOX.x, LOGO_BOX.y, LOGO_BOX.w, LOGO_BOX.h, basic(logoTex.texture));
  root.add(logo);

  const badgeTex = [
    createDynamicTexture('endcard-badge-no1', 242, 132),
    createDynamicTexture('endcard-badge-300', 232, 132),
  ];
  badgeTex[0].redraw((ctx) => paintBadge(ctx, { kind: 'no1' }), null);
  badgeTex[1].redraw((ctx) => paintBadge(ctx, { kind: '300m' }), null);
  const badgeQuads = badgeTex.map((tex, index) => {
    const box = index === 0
      ? { x: 88, y: 800, w: 242, h: 132 }
      : { x: 400, y: 800, w: 232, h: 132 };
    const quad = makeQuad(box.x, box.y, box.w, box.h, basic(tex.texture));
    root.add(quad);
    return quad;
  });

  const buttonTex = createDynamicTexture('endcard-button', CTA_BOX.w, CTA_BOX.h);
  const button = makeQuad(CTA_BOX.x, CTA_BOX.y, CTA_BOX.w, CTA_BOX.h, basic(buttonTex.texture));
  root.add(button);
  let sweepStamp = -1;

  const noteTex = createDynamicTexture('endcard-note', DISCLAIMER_BOX.w * 2, DISCLAIMER_BOX.h * 2);
  noteTex.redraw((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#F5F7FA';
    ctx.font = `${DISCLAIMER_BOX.h * 2}px Montserrat, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#666666';
    ctx.shadowBlur = 2;
    ctx.fillText(DISCLAIMER, w / 2, h / 2);
  }, null);
  const note = makeQuad(DISCLAIMER_BOX.x, DISCLAIMER_BOX.y, DISCLAIMER_BOX.w, DISCLAIMER_BOX.h, basic(noteTex.texture));
  root.add(note);

  const gloveTex = createDynamicTexture('endcard-glove', GLOVE.w, GLOVE.h);
  const glove = makeQuad(0, 0, GLOVE.w, GLOVE.h, basic(gloveTex.texture));
  glove.visible = false;
  root.add(glove);
  let glovePressed = null;

  const flakeTex = [0, 1, 2].map((variant) => {
    const tex = createDynamicTexture(`endcard-flake-${variant}`, 64, 64);
    tex.redraw((ctx) => paintSnowflake(ctx, variant), null);
    return tex.texture;
  });
  const flakes = [];
  for (let i = 0; i < 14; i += 1) {
    const quad = makeQuad(0, 0, 40, 40, basic(flakeTex[i % 3]));
    quad.visible = false;
    root.add(quad);
    flakes.push(quad);
  }

  overlay.addLayer('endcard', 15, {
    quads: [root],
    update(t, world) {
      worldRef = world;
      const pose = endcardPose(t, world.mode === 'play' && userIndex != null ? { center: userIndex } : {});
      root.visible = pose.on;
      if (!pose.on) return;
      veilMat.opacity = pose.background.veil;

      const logoScale = pose.logo.scale;
      logo.visible = pose.logo.alpha > 0.02;
      logo.material.opacity = pose.logo.alpha;
      placeQuad(logo, LOGO_BOX.x, LOGO_BOX.y, LOGO_BOX.w, LOGO_BOX.h);
      logo.scale.set(logoScale, logoScale, 1);
      const logoKey = Math.round(pose.logo.alpha * 8);
      if (logoKey !== logoStamp) {
        logoStamp = logoKey;
        logoTex.redraw((ctx) => paintLogo(ctx, { t: pose.logo.alpha }), null);
      }

      const badgeBoxes = [pose.badges.left, pose.badges.right];
      badgeQuads.forEach((quad, index) => {
        const box = badgeBoxes[index];
        quad.visible = box.alpha > 0.02;
        quad.material.opacity = box.alpha;
        const s = 0.82 + 0.18 * box.alpha;
        placeQuad(quad, box.x, box.y, box.w, box.h);
        quad.scale.set(s, s, 1);
      });

      button.visible = pose.cta.alpha > 0.02;
      button.material.opacity = pose.cta.alpha;
      placeQuad(button, pose.cta.x, pose.cta.y, pose.cta.w, pose.cta.h);
      button.scale.set(pose.cta.scale, pose.cta.scale, 1);
      const sweepKey = Math.round(pose.cta.sweep * 12);
      if (sweepKey !== sweepStamp) {
        sweepStamp = sweepKey;
        buttonTex.redraw((ctx) => paintButton(ctx, { sweep: pose.cta.sweep }), null);
      }

      note.visible = pose.disclaimer.alpha > 0.02;
      note.material.opacity = pose.disclaimer.alpha;

      const frame = Math.floor(t * 15);
      cards.forEach((card) => {
        const box = pose.cards[card.index];
        card.quad.visible = box.alpha > 0.02 && box.x < VIEW.width + 40 && box.x + box.w > -40;
        card.quad.material.opacity = box.alpha;
        placeQuad(card.quad, box.x, box.y, box.w, box.h);
        card.quad.scale.set(box.w / CARD.w, box.h / CARD.h, 1);
        card.quad.position.z = box.z;
        if (card.stamp !== frame) {
          card.stamp = frame;
          card.tex.redraw((ctx) => paintCardFace(ctx, card.index, t), null);
        }
      });

      const hand = pose.hand;
      glove.visible = Boolean(hand);
      if (hand) {
        if (glovePressed !== hand.pressed) {
          glovePressed = hand.pressed;
          gloveTex.redraw((ctx) => paintGlove(ctx, { pressed: hand.pressed }), null);
        }
        placeQuad(glove, hand.x, hand.y, hand.w, hand.h);
        glove.position.z = 2;
      }

      pose.snow.forEach((flake, index) => {
        const quad = flakes[index];
        if (!quad) return;
        quad.visible = flake.y > -20 && flake.y < VIEW.height;
        quad.material.opacity = flake.alpha;
        placeQuad(quad, flake.x, flake.y, flake.size, flake.size);
        quad.scale.set(flake.size / 40, flake.size / 40, 1);
        quad.position.z = 3;
      });
    },
  });

  let worldRef = null;
  let userIndex = null;
  let pointer = null;
  let logoStamp = -1;

  const canvas = typeof document !== 'undefined' ? document.querySelector('#view') : null;
  if (canvas) {
    canvas.addEventListener('pointerdown', (ev) => {
      const world = worldRef;
      if (!world || world.t < 72.267) return;
      const pt = localPoint(canvas, ev);
      const pose = endcardPose(world.t, world.mode === 'play' && userIndex != null ? { center: userIndex } : {});
      if (pose.cta.alpha > 0.8 && hit(pt, pose.cta)) {
        pointer = { kind: 'cta', x: pt.x, y: pt.y };
        return;
      }
      if (world.mode !== 'play') return;
      if (pose.cards.some((box) => box.alpha > 0.4 && hit(pt, box))) {
        pointer = { kind: 'drag', x: pt.x, index: userIndex ?? pose.center };
      }
    });
    canvas.addEventListener('pointermove', (ev) => {
      if (!pointer || pointer.kind !== 'drag') return;
      const pt = localPoint(canvas, ev);
      const next = pointer.index + (pointer.x - pt.x) / 150;
      userIndex = Math.max(0, Math.min(4, next));
    });
    const release = (ev) => {
      if (!pointer) return;
      const pt = localPoint(canvas, ev);
      const moved = Math.hypot(pt.x - pointer.x, pt.y - (pointer.y ?? pt.y)) > 8;
      if (pointer.kind === 'cta' && !moved && worldRef) {
        userIndex = null;
        worldRef.seek(0);
      }
      if (pointer.kind === 'drag' && userIndex != null) {
        userIndex = Math.max(0, Math.min(4, Math.round(userIndex)));
      }
      pointer = null;
    };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', () => {
      pointer = null;
    });
  }

  return { pose: (t, world) => endcardPose(t, world?.mode === 'play' && userIndex != null ? { center: userIndex } : {}) };
}
