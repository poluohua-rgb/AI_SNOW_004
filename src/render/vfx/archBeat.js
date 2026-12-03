/**
 * 66.4s 扩建垫付款。主角改站到垫的屏幕左侧，钞票从柱顶走倒 U 落入垫心。
 */

import { screenRight } from '../../config/camera.js';

/** 垫左侧站位，屏幕上大约离开垫心 115 px，数字露在身前。 */
const STAND_REACH = 0.9;

export function expandPad(world) {
  return world.pads?.find((pad) => pad.id === 'expand' || pad.icon === 'expand') ?? null;
}

export function billAimsAtExpand(item, pad) {
  if (!pad || item?.type !== 'cash' || item.state !== 'flying' || !item.flight?.p2) return false;
  const p2 = item.flight.p2;
  return Math.hypot(p2[0] - pad.pos[0], p2[2] - pad.pos[1]) < 0.9;
}

export function archActive(world) {
  const pad = expandPad(world);
  if (!pad || world.t < 60 || world.t > 71) return false;
  return (world.items ?? []).some((item) => billAimsAtExpand(item, pad));
}

/** 主角脚底：扩建垫沿屏幕向左 0.65，不挡垫心数字。 */
export function archHeroXZ(pad) {
  const right = screenRight();
  return [pad.pos[0] - right[0] * STAND_REACH, pad.pos[1] - right[2] * STAND_REACH];
}
