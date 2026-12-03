/**
 * OWNER: WP08。
 * flightControl：p1.xz 是中点，p1.y = max(p0.y, p2.y) + arcHeight。
 * 飞行位置用 bezier2 按发射时刻解析，不逐帧积分。
 */

import { GAMEPLAY } from '../config/gameplay.js';
import { Events } from '../contracts.js';
import { bezier2 } from '../core/math.js';
import { pointInPoly, xzOf } from './geom.js';
import { makeItem, stackCount, stackSlotPos, step as stepSway } from './stacks.js';

/**
 * @param {[number, number, number]} p0
 * @param {[number, number, number]} p2
 * @param {number} arcHeight
 */
export function flightControl(p0, p2, arcHeight) {
  const p1 = [
    (p0[0] + p2[0]) / 2,
    Math.max(p0[1], p2[1]) + arcHeight,
    (p0[2] + p2[2]) / 2,
  ];
  return { p0: [p0[0], p0[1], p0[2]], p1, p2: [p2[0], p2[1], p2[2]] };
}

function gapFor(world, key, fallback) {
  const over = world.overrides[key];
  if (!over) return fallback;
  if (over.interval > 0) return over.interval;
  if (over.rate > 0) return 1 / over.rate;
  return fallback;
}

function durFor(world, key) {
  return world.overrides[key]?.flightDur ?? GAMEPLAY.flightDur;
}

function arcFor(world, key, fallback) {
  const over = world.overrides[key];
  if (over && over.arcHeight != null) return over.arcHeight;
  return fallback;
}

/** 到点就放行一件，并把下一次时刻往后推。平均速率是 1/gap。 */
export function takeLaunch(world, key, gap) {
  const t = world.t;
  let next = world.flowNext[key];
  if (next == null) next = t;
  if (t + 1e-9 < next) return 0;
  let n = 0;
  while (next <= t + 1e-9 && n < 6) {
    next += gap;
    n += 1;
  }
  world.flowNext[key] = next;
  return n;
}

function emitLaunch(world, item, fromStack, to, context) {
  world.bus.emit(Events.ITEM_LAUNCH, {
    itemId: item.id,
    type: item.type,
    fromStack,
    to,
    context,
    t: world.t,
  });
  if (item.type === 'bale') {
    world.bus.emit(Events.BALE_SPAWN, { itemId: item.id, t: world.t });
  }
}

function pointOnPath(path, u) {
  const segs = path.length - 1;
  const x = Math.min(1, Math.max(0, u)) * segs;
  const i = Math.min(segs - 1, Math.floor(x));
  const f = x - i;
  const a = path[i];
  const b = path[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

function beginFlight(world, item, p0, p2, { toId, toSlot, consume, dur, arc, context, fromStack, path }) {
  const ctrl = flightControl(p0, p2, arc);
  item.state = 'flying';
  item.stackId = undefined;
  item.flight = {
    p0: ctrl.p0,
    p1: ctrl.p1,
    p2: ctrl.p2,
    t0: world.t,
    dur,
    toStackId: toId ?? '',
    toSlot: toSlot ?? 0,
    consume: Boolean(consume),
    path: path ?? null,
  };
  world.flights.push(item.id);
  emitLaunch(world, item, fromStack, toId || 'consume', context);
  return item;
}

export function spawnFlying(world, { type, p0, toId, context, dur, arc, consume, point, path }) {
  const to = toId ? world.stack(toId) : null;
  if (to && to.capacity != null && to.items.length + to.reserved >= to.capacity) return null;
  const item = makeItem(world, type, p0);
  let p2 = point ?? p0;
  let toSlot = 0;
  if (to && !consume) {
    toSlot = to.items.length + to.reserved;
    to.reserved += 1;
    p2 = stackSlotPos(world, to, toSlot);
  }
  return beginFlight(world, item, p0, p2, {
    toId: consume ? '' : to?.id,
    toSlot,
    consume: consume || !to,
    dur: dur ?? GAMEPLAY.flightDur,
    arc: arc ?? GAMEPLAY.arcHeight,
    context,
    fromStack: 'spawn',
    path,
  });
}

export function launchFromStack(world, fromId, { toId, context, dur, arc, consume, point }) {
  const from = world.stack(fromId);
  if (!from || from.items.length === 0) return null;
  const to = !consume && toId ? world.stack(toId) : null;
  if (to && to.capacity != null && to.items.length + to.reserved >= to.capacity) return null;
  const slot = from.items.length - 1;
  const p0 = stackSlotPos(world, from, slot);
  const itemId = from.items.pop();
  const item = world.itemById.get(itemId);
  if (!item) return null;
  let p2 = point ?? p0;
  let toSlot = 0;
  if (to) {
    toSlot = to.items.length + to.reserved;
    to.reserved += 1;
    p2 = stackSlotPos(world, to, toSlot);
  }
  return beginFlight(world, item, p0, p2, {
    toId: to?.id,
    toSlot,
    consume: !to,
    dur: dur ?? GAMEPLAY.flightDur,
    arc: arc ?? GAMEPLAY.arcHeight,
    context,
    fromStack: from.id,
  });
}

function landItem(world, item) {
  const flight = item.flight;
  item.pos = [flight.p2[0], flight.p2[1], flight.p2[2]];
  item.flight = undefined;
  if (flight.consume || !flight.toStackId) {
    item.state = 'consumed';
    item.stackId = undefined;
    return;
  }
  const to = world.stack(flight.toStackId);
  if (!to) {
    item.state = 'consumed';
    return;
  }
  to.reserved = Math.max(0, to.reserved - 1);
  item.state = 'stacked';
  item.stackId = to.id;
  item.slot = to.items.length;
  to.items.push(item.id);
  world.bus.emit(Events.ITEM_LAND, {
    itemId: item.id,
    type: item.type,
    stackId: to.id,
    t: world.t,
  });
}

function stepFlights(world) {
  if (world.flights.length === 0) return;
  const keep = [];
  for (const id of world.flights) {
    const item = world.itemById.get(id);
    if (!item?.flight) continue;
    const flight = item.flight;
    const u = flight.dur > 0 ? (world.t - flight.t0) / flight.dur : 1;
    if (u >= 1) {
      landItem(world, item);
      continue;
    }
    const pos = flight.path?.length > 1 ? pointOnPath(flight.path, u) : bezier2(flight.p0, flight.p1, flight.p2, u);
    item.pos[0] = pos[0];
    item.pos[1] = pos[1];
    item.pos[2] = pos[2];
    keep.push(id);
  }
  world.flights = keep;
}

function isWorker(actor) {
  return actor && actor.kind !== 'customer';
}

function troughWithRoom(world, station) {
  const troughs = station?.troughs ?? [];
  if (troughs.length === 0) return null;
  const cursor = world.troughCursor[station.id] ?? 0;
  for (let i = 0; i < troughs.length; i += 1) {
    const trough = troughs[(cursor + i) % troughs.length];
    const stack = world.stack(`trough:${trough.id}`);
    if (!stack) continue;
    const cap = stack.capacity ?? trough.capacity ?? Infinity;
    if (stack.items.length + stack.reserved < cap) {
      world.troughCursor[station.id] = (cursor + i + 1) % troughs.length;
      return stack;
    }
  }
  return null;
}

function dumpBale(world, actor, stationId) {
  const station = world.stations.find((s) => s.id === stationId);
  const to = troughWithRoom(world, station);
  if (!to || !actor.stacks?.bale) return false;
  if (stackCount(world, actor.stacks.bale) <= 0) return false;
  return Boolean(launchFromStack(world, actor.stacks.bale, {
    toId: to.id,
    context: 'feed',
    dur: durFor(world, 'feed'),
    arc: arcFor(world, 'feed', GAMEPLAY.arcHeight),
  }));
}

function actorInStation(actor, station) {
  if (station.polygon?.length >= 3 && pointInPoly(actor.pos[0], actor.pos[1], station.polygon)) {
    return true;
  }
  const xz = station.stand ?? xzOf(station.pos);
  const dx = actor.pos[0] - xz[0];
  const dz = actor.pos[1] - xz[1];
  return dx * dx + dz * dz <= 0.36;
}

function pullFromWorld(world, actor, fromId, toId, context, gapKey, arc) {
  if (!fromId || !toId) return;
  if (stackCount(world, fromId) <= 0) return;
  const n = takeLaunch(world, gapKey, gapFor(world, context, context === 'pickup' && actor.stacks?.cash === toId
    ? 1 / GAMEPLAY.cashPickupRate
    : GAMEPLAY.launchGap));
  for (let i = 0; i < n; i += 1) {
    if (stackCount(world, fromId) <= 0) break;
    const item = launchFromStack(world, fromId, {
      toId,
      context,
      dur: durFor(world, context),
      arc: arcFor(world, context, arc),
    });
    if (!item) break;
  }
}

function stepCarryFlows(world) {
  const gap = GAMEPLAY.launchGap;
  for (const zone of world.zones) {
    if (!zone.occupants.length || !world.stationOpen(zone.stationId)) continue;
    for (const id of zone.occupants) {
      const actor = world.actor(id);
      if (!isWorker(actor)) continue;
      if (zone.kind === 'feed') {
        const n = takeLaunch(world, `feed:${actor.id}`, gapFor(world, 'feed', gap));
        for (let i = 0; i < n; i += 1) {
          if (!dumpBale(world, actor, zone.stationId)) break;
        }
      } else if (zone.kind === 'sell' || zone.kind === 'sellStand') {
        const toId = `counter:${zone.stationId}:milk`;
        pullFromWorld(world, actor, actor.stacks?.milk, toId, 'unload', `unload:${actor.id}`, GAMEPLAY.arcHeight);
      } else if (zone.kind === 'cash' || zone.kind === 'cashPickup') {
        const fromId = `counter:${zone.stationId}:cash`;
        pullFromWorld(
          world,
          actor,
          fromId,
          actor.stacks?.cash,
          'pickup',
          `cash:${actor.id}`,
          GAMEPLAY.cashArcHeight,
        );
      }
    }
  }

  for (const station of world.stations) {
    if (station.type !== 'pool' || !world.stationOpen(station.id)) continue;
    const fromId = `pool:${station.id}`;
    if (stackCount(world, fromId) <= 0) continue;
    for (const actor of world.actors) {
      if (!isWorker(actor) || !actorInStation(actor, station)) continue;
      pullFromWorld(
        world,
        actor,
        fromId,
        actor.stacks?.milk,
        'pickup',
        `pool:${actor.id}`,
        GAMEPLAY.arcHeight,
      );
    }
  }

  for (const prop of world.props) {
    if (prop.type !== 'pallet' || !world.propOpen(prop.id)) continue;
    const fromId = `pallet:${prop.id}`;
    if (stackCount(world, fromId) <= 0) continue;
    const xz = xzOf(prop.pos);
    const reachX = (prop.size?.[0] ?? 1.3) / 2 + 0.45;
    const reachZ = (prop.size?.[2] ?? prop.size?.[1] ?? 1) / 2 + 0.45;
    for (const actor of world.actors) {
      if (!isWorker(actor)) continue;
      if (Math.abs(actor.pos[0] - xz[0]) > reachX || Math.abs(actor.pos[1] - xz[1]) > reachZ) continue;
      pullFromWorld(
        world,
        actor,
        fromId,
        actor.stacks?.bale,
        'pickup',
        `pallet:${actor.id}:${prop.id}`,
        GAMEPLAY.arcHeight,
      );
    }
  }
}

export function step(world, dt) {
  // 回放的件数和飞行由状态轨道发射。可玩模式的自动吸取会在人站上钱垫时另造一批飞钞，贴在头肩上。
  if (world.mode === 'play') stepCarryFlows(world);
  stepFlights(world);
  stepSway(world, dt);
}

export function firstOpenPallet(world) {
  for (const stack of world.stacks) {
    if (!stack.propId || stack.type !== 'bale') continue;
    if (!world.propOpen(stack.propId)) continue;
    return stack.id;
  }
  return null;
}

export function baleDestination(world, actor) {
  if (actor && (actor.kind === 'helper1' || actor.id === 'helper1')) {
    const pallet = firstOpenPallet(world);
    if (pallet) return pallet;
  }
  return actor?.stacks?.bale ?? null;
}

/** 垫的付款把钞票送到垫心后消耗掉，不进堆。站位由调用方判断。 */
export function launchCashToPad(world, actor, pad) {
  if (!actor?.stacks?.cash || !pad?.pos) return null;
  const point = [pad.pos[0], 0.32, pad.pos[1]];
  const expand = pad.icon === 'expand';
  return launchFromStack(world, actor.stacks.cash, {
    consume: true,
    point,
    context: 'pay',
    dur: expand ? 0.25 : durFor(world, 'pay'),
    arc: expand ? 2.2 : arcFor(world, 'pay', GAMEPLAY.cashArcHeight),
  });
}

export function workerInZone(world, zone) {
  if (!zone) return false;
  for (const id of zone.occupants) {
    const actor = world.actor(id);
    if (actor && (actor.kind === 'hero' || actor.kind === 'helper2')) return true;
  }
  return false;
}
