/**
 * 66.4–70s 扩建垫付款。钞票从主角柱顶走倒 U 落入垫心。
 * 垫心按原片改到脚点的画面右侧，主角留在轨迹上。
 */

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

