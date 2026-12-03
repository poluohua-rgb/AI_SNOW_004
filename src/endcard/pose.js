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

/** 72.67–73.10 逐字弹入；progress 交给 paintLogo 的 t，字母自己放大回落。 */
export function logoState(t) {
  const progress = Math.max(0, Math.min(1, (t - 72.667) / 0.433));
  return { alpha: progress > 0 ? 1 : 0, scale: 1, progress };
}

export function badgeState(t) {
  return {
    left: fade(t, 72.9, 73.06),
    right: fade(t, 72.98, 73.14),
  };
}

export function ctaState(t) {
  const pop = fade(t, 73.067, 73.22);
  let sweep = 0;
  if (t > 73.4 && t < 73.6) sweep = (t - 73.4) / 0.2;
  return { alpha: pop, scale: 0.86 + 0.14 * pop, sweep };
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
      left: { ...BADGE_LEFT, alpha: badgeState(t).left },
      right: { ...BADGE_RIGHT, alpha: badgeState(t).right },
    },
    cta: { ...CTA_BOX, ...ctaState(t) },
    disclaimer: { ...DISCLAIMER_BOX, alpha: fade(t, 73.1, 73.3) },
    cards: on ? cardBoxes(t, center) : [],
    center,
    hand: handPosition(t),
    snow: endcardFlakes(t),
  };
}
