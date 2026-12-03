/**
 * OWNER: WP08。牛吃槽里的麦捆，可玩模式按 milkPerBale 往奶池飞奶。
 * 回放有 production.quota 时，奶的件数以配额为准，避免和吃草重复计数。
 */

import { GAMEPLAY } from '../config/gameplay.js';
import { pumpQuota } from './quota.js';
import { openStation } from './query.js';
import { spawnFlying } from './transfers.js';

function poolId(world) {
  const pool = openStation(world, 'pool');
  return pool ? `pool:${pool.id}` : null;
}

function poolPoint(world) {
  const pool = openStation(world, 'pool');
  if (!pool) return [0, 0.2, 0];
  return [pool.stand[0], 0.2, pool.stand[1]];
}

function spawnMilk(world, p0) {
  const dest = poolId(world);
  if (!dest) return false;
  return Boolean(spawnFlying(world, {
    type: 'milk',
    p0,
    toId: dest,
    context: 'pickup',
  }));
}

export function step(world) {
  const quotaOn = world.mode !== 'play' && world.quotas?.production;
  for (const station of world.stations) {
    if (station.type !== 'cowshed' || !world.stationOpen(station.id)) continue;
    const troughs = station.troughs ?? [];
    if (troughs.length === 0 || !(station.animalCount > 0)) continue;
    for (let c = 0; c < station.animalCount; c += 1) {
      const key = `${station.id}:${c}`;
      if (world.t + 1e-9 < (world.eatNext[key] ?? 0)) continue;
      let stack = null;
      let itemId = null;
      for (let i = 0; i < troughs.length; i += 1) {
        const candidate = world.stack(`trough:${troughs[i].id}`);
        if (candidate?.items.length) {
          stack = candidate;
          itemId = candidate.items[candidate.items.length - 1];
          break;
        }
      }
      if (!stack || !itemId) continue;
      stack.items.pop();
      const item = world.itemById.get(itemId);
      if (item) {
        item.state = 'consumed';
        item.stackId = undefined;
      }
      world.eatNext[key] = world.t + GAMEPLAY.eatInterval;
      const anchor = stack.anchor?.pos ?? [0, 0, 0];
      if (world.quotas?.production) world.quotas.production.lastPos = [anchor[0], 0.3, anchor[2]];
      if (!quotaOn) {
        for (let m = 0; m < GAMEPLAY.milkPerBale; m += 1) {
          spawnMilk(world, [anchor[0], 0.3, anchor[2]]);
        }
      }
    }
  }

  if (!quotaOn) return;
  pumpQuota(world.quotas.production, world.t, (q) => {
    const p = q.lastPos ?? poolPoint(world);
    return spawnMilk(world, p);
  });
}
