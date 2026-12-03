/**
 * OWNER: WP08。解锁只改运行时的 locked 集合，不改 layout.json。
 * 可玩模式在解锁后再等 endcardDelay 秒进结算页。
 */

import { Events } from '../contracts.js';
import { GAMEPLAY } from '../config/gameplay.js';

export function openExpansion(world) {
  if (world.flags.expanded) return;
  world.flags.expanded = true;
  const exp = world.layout.expansion ?? {};
  for (const id of exp.reveal ?? []) world.locked.delete(id);
  world.flags.sunkFences = [...(exp.sinkFences ?? [])];
}

export function step(world) {
  if (world.mode !== 'play' || world.endcardAt == null || world.flags.endcard) return;
  if (world.t + 1e-9 < world.endcardAt) return;
  world.flags.endcard = true;
  world.bus.emit(Events.ENDCARD_START, { index: 0, t: world.t });
}

export function scheduleEndcard(world) {
  if (world.mode !== 'play' || world.endcardAt != null) return;
  world.endcardAt = world.t + GAMEPLAY.endcardDelay;
}
