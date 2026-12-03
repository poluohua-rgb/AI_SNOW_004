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

export function logoState(t) {
  const progress = Math.max(0, Math.min(1, (t - LOGO_T0) / LOGO_SPAN));
  return { alpha: progress > 0 ? 1 : 0, scale: 1, progress };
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

export function ctaState(t) {
  return {
    alpha: fade(t, 2191 / 30, 2194 / 30),
    scale: sample(CTA_SCALE, t, 1),
  };
}

/**
 * @param {number} t
 * @param {{ center?: number }} [override]
 */
export function endcardPose(t, override = {}) {
  const on = t >= 72.267;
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
