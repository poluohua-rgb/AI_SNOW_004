/**
 * OWNER: WP10。结算页每一帧的屏幕盒。渲染和测试都读这里。
 */

import { UI_BOX } from '../config/units.js';
import { backgroundState } from './background.js';
import { cardBoxes, centerOffset } from './carousel.js';
import { handPosition } from './hand.js';
import { endcardFlakes } from './snow.js';

export const LOGO_BOX = Object.freeze({ x: 148, y: 121, w: 426, h: 106 });
export const BADGE_LEFT = UI_BOX.badgeLeft;
export const BADGE_RIGHT = UI_BOX.badgeRight;
export const CTA_BOX = UI_BOX.cta;
export const DISCLAIMER_BOX = UI_BOX.disclaimer;
export const DISCLAIMER = 'Not actual gameplay. Images for promotion purposes only.';

function fade(t, t0, t1) {
  if (t <= t0) return 0;
  if (t >= t1) return 1;
  const u = (t - t0) / (t1 - t0);
  return u * u * (3 - 2 * u);
}

/** 第 2181 帧（72.70 s）起 0.4 s 逐字弹入；progress 交给 paintLogo。 */
const LOGO_T0 = 2180 / 30;
const LOGO_SPAN = 12 / 30;

/**
 * 72.70–72.93 字后面那颗六瓣雪花。直径约 220，先撑到 1.35 再收掉。
 * 中心落在 Logo 盒中心。
 */
export function logoBurst(t) {
  const frame = t * 30;
  if (frame < 2181 || frame > 2188) return null;
  const u = (frame - 2181) / 7;
  let scale;
  let alpha;
  if (u < 0.42) {
    scale = 0.2 + (1.35 - 0.2) * (u / 0.42);
    alpha = 0.95;
  } else {
    const v = (u - 0.42) / 0.58;
    scale = 1.35 * (1 - v);
    alpha = 0.95 * (1 - v);
  }
  const size = 220 * scale;
  const cx = LOGO_BOX.x + LOGO_BOX.w / 2;
  const cy = LOGO_BOX.y + LOGO_BOX.h / 2;
  return {
    x: cx - size / 2,
    y: cy - size / 2,
    size,
    alpha,
  };
}

export function logoState(t) {
  const progress = Math.max(0, Math.min(1, (t - LOGO_T0) / LOGO_SPAN));
  return { alpha: progress > 0 ? 1 : 0, scale: 1, progress, burst: logoBurst(t) };
}

function back(u, c = 2.2) {
  const v = u - 1;
  return 1 + (c + 1) * v * v * v + c * v * v;
}

/** 淡入同时带回弹。frames 是从出现到落定的帧数。 */
function arrive(t, frame0, frames) {
  const u = Math.max(0, Math.min(1, (t * 30 - (frame0 - 1)) / frames));
  if (u <= 0) return { alpha: 0, scale: 0.5 };
  const alpha = fade(Math.min(1, u / 0.7) , 0, 1);
  const scale = 0.5 + 0.5 * back(u);
  return { alpha, scale };
}

/** 左徽章第 2181 帧、右徽章第 2185 帧，各约 7 帧弹入。 */
export function badgeState(t) {
  return {
    left: arrive(t, 2181, 8),
    right: arrive(t, 2185, 7),
  };
}

function sample(keys, t, fallback) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i += 1) {
    if (t <= keys[i][0]) {
      const [t0, v0] = keys[i - 1];
      const [t1, v1] = keys[i];
      return v0 + (v1 - v0) * ((t - t0) / (t1 - t0));
    }
  }
  return fallback;
}

/** 第 2191 帧淡入，第 2196 帧放到 1.14 再落回 1（73.50）。没有扫光。 */
const CTA_SCALE = [
  [2191 / 30, 0.5],
  [2193 / 30, 0.73],
  [2196 / 30, 1.14],
  [2199 / 30, 1.04],
  [2202 / 30, 0.96],
  [2205 / 30, 1],
];

/**
 * 73.50（f2205）按钮上的第一轮雪花星芒。中心大约在 NOW 两个字上。
 * 74.1–74.3 那道柔光是雪花层里的另一朵，不在这里。
 */
export function ctaFlash(t) {
  const frame = t * 30;
  if (frame < 2204 || frame > 2207) return null;
  const d = Math.abs(frame - 2205);
  const alpha = Math.max(0, 0.95 * (1 - d / 1.7));
  if (alpha <= 0.02) return null;
  const size = 150 - d * 28;
  return { x: 430 - size / 2, y: 1038 - size / 2, size, alpha };
}

export function ctaState(t) {
  return {
    alpha: fade(t, 2191 / 30, 2194 / 30),
    scale: sample(CTA_SCALE, t, 1),
    flash: ctaFlash(t),
  };
}

/**
 * @param {number} t
 * @param {{ center?: number }} [override]
 */
export function endcardPose(t, override = {}) {
  const on = t >= 72.1;
  const center = override.center ?? centerOffset(t);
  return {
    on,
    background: backgroundState(t),
    logo: { ...LOGO_BOX, ...logoState(t) },
    badges: {
      left: { ...BADGE_LEFT, ...badgeState(t).left },
      right: { ...BADGE_RIGHT, ...badgeState(t).right },
    },
    cta: { ...CTA_BOX, ...ctaState(t) },
    disclaimer: { ...DISCLAIMER_BOX, alpha: fade(t, 2188 / 30, 2191 / 30) },
    cards: on ? cardBoxes(t, center) : [],
    center,
    hand: handPosition(t),
    snow: endcardFlakes(t),
  };
}
