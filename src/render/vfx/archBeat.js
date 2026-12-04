/**
 * 扩建垫上正在飞的钞票。主角留在轨迹上，拱按原片中线相对垫心来摆。
 */

export function expandPad(world) {
  return world.pads?.find((pad) => pad.id === 'expand' || pad.icon === 'expand') ?? null;
}

export function billAimsAtExpand(item, pad) {
  if (!pad || item?.type !== 'cash' || item.state !== 'flying' || !item.flight?.p2) return false;
  if (item.flight.animatedPayment) return false;
  const p2 = item.flight.p2;
  return Math.hypot(p2[0] - pad.pos[0], p2[2] - pad.pos[1]) < 0.9;
}

export function archActive(world) {
  const pad = expandPad(world);
  if (!pad || world.t < 60 || world.t > 71) return false;
  return (world.items ?? []).some((item) => billAimsAtExpand(item, pad));
}
