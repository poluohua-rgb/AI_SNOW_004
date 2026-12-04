/**
 * OWNER: WP08。牛吃槽里的麦捆，可玩模式按 milkPerBale 往奶池飞奶。
 * 回放有 production.quota 时，奶的件数以配额为准，避免和吃草重复计数。
 */

import { GAMEPLAY } from '../config/gameplay.js';
import { resolveChute } from '../models/env/chutePlace.js';
import { DIMS } from '../models/env/dims.js';
import { pumpQuota } from './quota.js';
import { openStation } from './query.js';
import { slotLocal } from './stacks.js';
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

function rollMilk(world, pool, chute) {
  const [x, , z] = chute.origin;
  const [endX, endZ] = chute.end;
  const y = chute.topY;
  const [dx, dz] = [endX - x, endZ - z];
  const path = [
    [x + dx * 0.10, y + 0.028, z + dz * 0.10],
    [x + dx * 0.52, y - chute.drop * 0.52 + 0.025, z + dz * 0.52],
    [endX, y - chute.drop + 0.025, endZ],
    [endX + dx * 0.35, y - chute.drop + 0.06, endZ + dz * 0.35],
  ];
  const key = `milkRoll:${pool.id}`;
  const startsAt = Math.max(world.t, world.flowNext[key] ?? 0);
  world.flowNext[key] = startsAt + 0.085;
  const item = spawnFlying(world, {
    type: 'milk',
    p0: path[0],
    toId: `pool:${pool.id}`,
    context: 'milkRoll',
    dur: 0.82,
    path,
    delay: startsAt - world.t,
  });
  if (item) item.rotY = chute.rotY + Math.PI / 2;
}

function fillCowMeals(world, station) {
  const troughs = station.troughs;
  if (!troughs.length || !station.animalCount) return;
  const rowSize = Math.ceil(station.animalCount / troughs.length);
  for (const [row, trough] of troughs.entries()) {
    const stack = world.stack(`trough:${trough.id}`);
    if (!stack?.items.length) continue;
    for (const id of stack.items) {
      const bale = world.itemById.get(id);
      if (!bale || bale.cowMealKey) continue;
      const [x] = slotLocal(stack.layout, bale.slot);
      let best = null;
      for (let column = 0; column < rowSize; column += 1) {
        const index = row * rowSize + column;
        const cowX = DIMS.cowshed.animalX[column] ?? 0;
        const dx = x - cowX;
        const key = `${station.id}:${index}`;
        if (index >= station.animalCount || world.cowMeals.has(key)) continue;
        if (best == null || Math.abs(dx) < Math.abs(best.dx)) best = { key, dx };
      }
      if (!best) continue;
      const startsAt = world.t + GAMEPLAY.cowMeal.settle;
      const finishAt = startsAt + GAMEPLAY.cowMeal.chew;
      const meal = { bale, stack, startsAt, finishAt, milkAt: finishAt + GAMEPLAY.cowMeal.milkDelay, mouthOffset: best.dx };
      bale.cowMealKey = best.key;
      world.cowMeals.set(best.key, meal);
    }
  }
}

function stepPlayProduction(world) {
  const pool = openStation(world, 'pool');
  for (const [key, meal] of world.cowMeals) {
    const { bale, stack } = meal;
    if (world.t + 1e-9 >= meal.finishAt && bale.state === 'stacked') {
      const slot = stack.items.indexOf(bale.id);
      if (slot >= 0) {
        stack.items.splice(slot, 1);
        for (let i = slot; i < stack.items.length; i += 1) {
          world.itemById.get(stack.items[i]).slot = i;
        }
      }
      bale.state = 'consumed';
      bale.stackId = undefined;
      delete bale.cowMealKey;
    }
    if (!pool || world.t + 1e-9 < meal.milkAt) continue;
    const chute = world.milkChute ??= resolveChute(world.layout, pool.id);
    for (let m = 0; m < GAMEPLAY.milkPerBale; m += 1) rollMilk(world, pool, chute);
    world.cowMeals.delete(key);
  }

  for (const station of world.stations) {
    if (station.type === 'cowshed' && world.stationOpen(station.id)) fillCowMeals(world, station);
  }
}

export function step(world) {
  if (world.mode === 'play') {
    stepPlayProduction(world);
    return;
  }
  const quotaOn = world.quotas?.production;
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
