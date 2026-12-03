/**
 * OWNER: WP10。结算页时间线、coverflow、扫光、手套、雪花和点击。
 * 美术函数来自 WP07；各贴图的画布范围（比元素墨迹盒大一圈）也由 art/** 导出。
 */

import * as THREE from 'three';
import { VIEW } from '../config/units.js';
import { createDynamicTexture } from '../textures/texCache.js';
import { BADGE_CANVAS, paintBadge } from './art/badges.js';
import { BUTTON_CANVAS, paintButton } from './art/button.js';
import { paintCard } from './art/cards/index.js';
import { DISCLAIMER_CANVAS, paintDisclaimer } from './art/disclaimer.js';
import { paintGlove } from './art/glove.js';
import { CARD_ART, CARD_UNITS, paintIceFrame } from './art/iceFrame.js';
import { LOGO_CANVAS, paintLogo } from './art/logo.js';
import { paintSnowflake } from './art/snowflake.js';
import { CARD } from './carousel.js';
import { GLOVE } from './hand.js';
import { DISCLAIMER, endcardPose } from './pose.js';
import { makeQuad, placeQuad } from '../ui/overlay.js';

/** 试玩的结算不跟片长时间走。旗帜亮了就用牌面、按钮都已稳住的那一帧。 */
export function endcardClock(t, world) {
  if (world?.mode === 'play' && world.flags?.endcard) return 76.5;
  return t;
}

function endcardOpen(world) {
  if (!world) return false;
  if (world.mode === 'play') return world.flags.endcard === true;
  return world.t >= 72.1;
}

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
  ctx.scale(w / CARD_ART.w, h / CARD_ART.h);
  ctx.translate(-CARD_ART.x, -CARD_ART.y);
  paintCard(index, ctx, CARD_UNITS.w, CARD_UNITS.h, time);
  paintIceFrame(ctx, CARD_UNITS.w, CARD_UNITS.h);
  ctx.restore();
}

/** 卡盒 → 卡面贴图盒（冰框压出卡盒的部分）。 */
function cardArtBox(box) {
  const kx = box.w / CARD_UNITS.w;
  const ky = box.h / CARD_UNITS.h;
  return { x: box.x + CARD_ART.x * kx, y: box.y + CARD_ART.y * ky, w: CARD_ART.w * kx, h: CARD_ART.h * ky };
}

function centeredOn(box, size) {
  return { x: box.x + box.w / 2 - size.w / 2, y: box.y + box.h / 2 - size.h / 2, w: size.w, h: size.h };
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

  const cardArt = cardArtBox(CARD);
  const cards = [];
  for (let index = 0; index < 5; index += 1) {
    const tex = createDynamicTexture(`endcard-card-${index}`, CARD_ART.w, CARD_ART.h);
    const quad = makeQuad(cardArt.x, cardArt.y, cardArt.w, cardArt.h, basic(tex.texture));
    quad.visible = false;
    root.add(quad);
    cards.push({ index, tex, quad, stamp: -1 });
  }

  const logoTex = createDynamicTexture('endcard-logo', LOGO_CANVAS.w, LOGO_CANVAS.h);
  const logo = makeQuad(LOGO_CANVAS.x, LOGO_CANVAS.y, LOGO_CANVAS.w, LOGO_CANVAS.h, basic(logoTex.texture));
  logo.position.z = 1.1;
  root.add(logo);

  const badgeTex = [
    createDynamicTexture('endcard-badge-no1', BADGE_CANVAS.no1.w, BADGE_CANVAS.no1.h),
    createDynamicTexture('endcard-badge-300', BADGE_CANVAS['300m'].w, BADGE_CANVAS['300m'].h),
  ];
  const badgeQuads = badgeTex.map((tex, index) => {
    const box = index === 0 ? BADGE_CANVAS.no1 : BADGE_CANVAS['300m'];
    const quad = makeQuad(box.x, box.y, box.w, box.h, basic(tex.texture));
    quad.position.z = 1.15;
    root.add(quad);
    return quad;
  });

  const buttonTex = createDynamicTexture('endcard-button', BUTTON_CANVAS.w, BUTTON_CANVAS.h);
  const button = makeQuad(BUTTON_CANVAS.x, BUTTON_CANVAS.y, BUTTON_CANVAS.w, BUTTON_CANVAS.h, basic(buttonTex.texture));
  button.position.z = 1.2;
  root.add(button);

  const noteTex = createDynamicTexture('endcard-note', DISCLAIMER_CANVAS.w * 2, DISCLAIMER_CANVAS.h * 2);
  const note = makeQuad(DISCLAIMER_CANVAS.x, DISCLAIMER_CANVAS.y, DISCLAIMER_CANVAS.w, DISCLAIMER_CANVAS.h, basic(noteTex.texture));
  root.add(note);

  const gloveTex = createDynamicTexture('endcard-glove', GLOVE.w * 2, GLOVE.h * 2);
  const glove = makeQuad(0, 0, GLOVE.w, GLOVE.h, basic(gloveTex.texture));
  glove.visible = false;
  root.add(glove);
  let gloveSquash = null;

  const flakes64 = [0, 1, 2].map((variant) => createDynamicTexture(`endcard-flake-${variant}`, 64, 64));
  const glowTex = createDynamicTexture('endcard-flake-glow', 256, 256);
  const flakeTex = [...flakes64.map((tex) => tex.texture), glowTex.texture];

  // 静态贴图等字体加载完（app 在第一次 draw 之前 await loadFonts）再画，第一次 update 时画一次。
  let staticPainted = false;
  function paintStatic() {
    staticPainted = true;
    badgeTex[0].redraw((ctx) => paintBadge(ctx, { kind: 'no1' }), null);
    badgeTex[1].redraw((ctx) => paintBadge(ctx, { kind: '300m' }), null);
    buttonTex.redraw((ctx) => paintButton(ctx), null);
    noteTex.redraw((ctx) => paintDisclaimer(ctx, DISCLAIMER), null);
    flakes64.forEach((tex, variant) => tex.redraw((ctx) => paintSnowflake(ctx, variant), null));
    glowTex.redraw((ctx) => paintSnowflake(ctx, 3), null);
  }
  const flakes = [];
  for (let i = 0; i < 14; i += 1) {
    const quad = makeQuad(0, 0, 40, 40, basic(flakeTex[i % 3]));
    quad.visible = false;
    root.add(quad);
    flakes.push(quad);
  }
  const burst = makeQuad(0, 0, 40, 40, basic(flakeTex[0]));
  burst.visible = false;
  burst.renderOrder = 11;
  root.add(burst);
  const flash = makeQuad(0, 0, 40, 40, basic(flakeTex[2]));
  flash.visible = false;
  flash.renderOrder = 13;
  root.add(flash);

  function placeSprite(quad, spec) {
    quad.visible = true;
    quad.material.opacity = spec.alpha;
    placeQuad(quad, spec.x, spec.y, spec.size, spec.size);
    quad.scale.set(spec.size / 40, spec.size / 40, 1);
  }

  overlay.addLayer('endcard', 15, {
    quads: [root],
    update(t, world) {
      worldRef = world;
      const pose = endcardPose(endcardClock(t, world), world.mode === 'play' && userIndex != null ? { center: userIndex } : {});
      root.visible = pose.on;
      if (!pose.on) return;
      if (!staticPainted) paintStatic();
      veilMat.opacity = pose.background.veil;

      logo.visible = pose.logo.alpha > 0.02;
      logo.material.opacity = pose.logo.alpha;
      logo.renderOrder = 12;
      placeQuad(logo, LOGO_CANVAS.x, LOGO_CANVAS.y, LOGO_CANVAS.w, LOGO_CANVAS.h);
      logo.scale.set(pose.logo.scale, pose.logo.scale, 1);
      const burstSpec = pose.logo.burst;
      if (burstSpec && burstSpec.alpha > 0.02) placeSprite(burst, burstSpec);
      else burst.visible = false;
      const logoFrame = t * 30;
      const logoKey = logoFrame >= 2194 ? 2194 : Math.round(logoFrame);
      if (logo.visible && logoKey !== logoStamp) {
        logoStamp = logoKey;
        logoTex.redraw((ctx) => paintLogo(ctx, { frame: logoFrame }), null);
      }

      const badgePose = [pose.badges.left, pose.badges.right];
      badgeQuads.forEach((quad, index) => {
        const badge = badgePose[index];
        const area = index === 0 ? BADGE_CANVAS.no1 : BADGE_CANVAS['300m'];
        quad.visible = badge.alpha > 0.02;
        quad.material.opacity = badge.alpha;
        quad.renderOrder = 12;
        placeQuad(quad, area.x, area.y, area.w, area.h);
        quad.scale.set(badge.scale, badge.scale, 1);
      });

      button.visible = pose.cta.alpha > 0.02;
      button.material.opacity = pose.cta.alpha;
      button.renderOrder = 12;
      const buttonBox = centeredOn(pose.cta, BUTTON_CANVAS);
      placeQuad(button, buttonBox.x, buttonBox.y, buttonBox.w, buttonBox.h);
      button.scale.set(pose.cta.scale, pose.cta.scale, 1);
      const flashSpec = pose.cta.flash;
      if (flashSpec && pose.cta.alpha > 0.5) placeSprite(flash, flashSpec);
      else flash.visible = false;

      note.visible = pose.disclaimer.alpha > 0.02;
      note.material.opacity = pose.disclaimer.alpha;

      const frame = Math.floor(t * 15);
      cards.forEach((card) => {
        const box = pose.cards[card.index];
        card.quad.visible = box.alpha > 0.02 && box.x < VIEW.width + 40 && box.x + box.w > -40;
        card.quad.material.opacity = box.alpha;
        const art = cardArtBox(box);
        placeQuad(card.quad, art.x, art.y, art.w, art.h);
        card.quad.scale.set(box.w / CARD.w, box.h / CARD.h, 1);
        card.quad.position.z = box.z;
        card.quad.renderOrder = 10 + box.z;
        if (card.stamp !== frame) {
          card.stamp = frame;
          card.tex.redraw((ctx) => paintCardFace(ctx, card.index, t), null);
        }
      });

      const hand = pose.hand;
      glove.visible = Boolean(hand);
      if (hand) {
        const squashKey = Math.round((hand.squash ?? 1) * 40);
        if (squashKey !== gloveSquash) {
          gloveSquash = squashKey;
          gloveTex.redraw((ctx) => paintGlove(ctx, { squash: hand.squash ?? 1 }), null);
        }
        placeQuad(glove, hand.x, hand.y, hand.w, hand.h);
        glove.position.z = 2;
        glove.renderOrder = 14;
      }

      pose.snow.forEach((flake, index) => {
        const quad = flakes[index];
        if (!quad) return;
        quad.visible = flake.y > -20 && flake.y < VIEW.height;
        const map = flakeTex[(flake.variant ?? index) % flakeTex.length];
        if (quad.material.map !== map) {
          quad.material.map = map;
          quad.material.needsUpdate = true;
        }
        const glow = flake.variant === 3;
        const front = glow || flake.layer === 'front';
        quad.material.opacity = front && !glow ? Math.min(0.25, flake.alpha) : flake.alpha;
        placeQuad(quad, flake.x, flake.y, flake.size, flake.size);
        quad.scale.set(flake.size / 40, flake.size / 40, 1);
        quad.position.z = front ? 2.6 : -3.5;
        quad.renderOrder = front ? 15 : 0;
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
      if (!endcardOpen(world)) return;
      const pt = localPoint(canvas, ev);
      const pose = endcardPose(endcardClock(world.t, world), world.mode === 'play' && userIndex != null ? { center: userIndex } : {});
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
        if (worldRef.mode === 'play') {
          worldRef.bus.emit('endcard:button', { t: worldRef.t });
        } else {
          worldRef.seek(0);
        }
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

  return {
    pose: (t, world) => endcardPose(
      endcardClock(t, world),
      world?.mode === 'play' && userIndex != null ? { center: userIndex } : {},
    ),
  };
}
