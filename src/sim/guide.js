/**
 * OWNER: WP08。试玩箭头只指向 guideTargets 里有的 id。
 * 回放的箭头由时间线导演写，这里不动。
 */

import { Events } from '../contracts.js';
import { openStation, openZone } from './query.js';
import { stackCount } from './stacks.js';

export function step(world) {
  if (world.mode !== 'play') return;
  const hero = world.actor('hero');
  if (!hero) return;
  const targets = world.layout.guideTargets ?? {};
  const id = choose(world, hero);
  const next = id != null && Object.prototype.hasOwnProperty.call(targets, id) ? id : null;
  if (next === world.flags.guide) return;
  world.flags.guide = next;
  world.bus.emit(Events.GUIDE_TARGET, { targetId: next, t: world.t });
}

function choose(world, hero) {
  if (stackCount(world, hero.stacks?.bale) > 0) {
    const zone = openZone(world, 'feed');
    if (zone) return zone.id;
  }
  const pool = openStation(world, 'pool');
  if (
    pool
    && stackCount(world, `pool:${pool.id}`) > 0
    && stackCount(world, hero.stacks?.milk) === 0
  ) {
    return pool.id;
  }
  if (stackCount(world, hero.stacks?.milk) > 0) {
    const zone = openZone(world, 'sell');
    if (zone) return zone.id;
  }
  for (const stack of world.stacks) {
    if (stack.type !== 'cash' || stack.anchor.kind !== 'world' || stack.items.length === 0) continue;
    const zone = world.zones.find((item) => item.kind === 'cash' && `counter:${item.stationId}:cash` === stack.id);
    if (zone) return zone.id;
  }
  const hire = world.pads.find((pad) => pad.icon === 'hire' && pad.state !== 'hidden' && pad.state !== 'done');
  if (hire && stackCount(world, hero.stacks?.cash) >= hire.cost) return hire.id;
  if (Object.prototype.hasOwnProperty.call(world.layout.guideTargets ?? {}, 'fieldEntrance')) {
    return 'fieldEntrance';
  }
  return null;
}
