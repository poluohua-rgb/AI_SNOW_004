/**
 * OWNER: WP08。回放按 customers.json 的 sales 时刻结算；
 * 试玩按同一份表里的 serviceCadenceSec，默认 1 秒一位。
 * 一次成交消耗 orderMilk 瓶奶，付出该条记录的 pay。
 */

import { GAMEPLAY } from '../config/gameplay.js';
import { Events } from '../contracts.js';
import { bezier2 } from '../core/math.js';
import { counterBasketOffset, counterSize } from '../models/env/dims.js';
import { createActor } from './actors.js';
import { addStack, addStacked, stackCount } from './stacks.js';
import { launchFromStack, spawnFlying, workerInZone } from './transfers.js';

function headActor(world, stationId) {
  for (const record of world.customers) {
    if (record.stationId === stationId && record.state === 'atCounter') {
      return world.actor(record.actorId);
    }
  }
  return null;
}

function promote(world, queueId) {
  let next = null;
  for (const record of world.customers) {
    if (record.queueId !== queueId) continue;
    if (record.state === 'atCounter') return;
    if (record.state === 'leaving' || record.follow) continue;
    if (!next || record.queueIndex < next.queueIndex) next = record;
  }
  if (!next) return;
  next.state = 'atCounter';
  next.bubble = 'want';
}

function completeSale(world, station, head, pay, milk, actorId) {
  const stationId = station.id;
  const cashId = `counter:${stationId}:cash`;
  const stand = station.stand;
  const replay = world.mode !== 'play';
  const p0 = [stand[0], replay ? 0.42 : 0.7, stand[1]];
  for (let i = 0; i < pay; i += 1) {
    spawnFlying(world, {
      type: 'cash',
      p0,
      toId: cashId,
      context: 'sale',
      dur: replay ? 0.18 : undefined,
      arc: replay ? 0.12 : GAMEPLAY.cashArcHeight,
    });
  }
  if (head) {
    const record = world.customerById.get(head.id);
    if (record?.queueId) {
      record.bubble = 'done';
      record.state = 'leaving';
      record.travel = 0;
      promote(world, record.queueId);
    }
  }
  world.bus.emit(Events.SALE, { stationId, actorId, amount: pay, milk, t: world.t, packaged: !replay });
}

function performSale(world, stationId, pay, milk) {
  const milkId = `counter:${stationId}:milk`;
  if (stackCount(world, milkId) < milk) return false;
  const station = world.stations.find((item) => item.id === stationId);
  const stand = station.stand;
  const head = headActor(world, stationId);
  const point = head
    ? [head.pos[0], 1.15, head.pos[1]]
    : [stand[0], 1.15, stand[1]];
  for (let i = 0; i < milk; i += 1) {
    launchFromStack(world, milkId, { consume: true, point, context: 'sale' });
  }
  completeSale(world, station, head, pay, milk);
  return true;
}

const LOAD_GAP = 0.075;
const BOTTLE_FLIGHT = 0.16;
const FULL_BASKET_HOLD = 0.10;
const HANDOFF_TIME = 0.24;

function basketAt(station) {
  const [x, y, z] = counterBasketOffset(counterSize(station));
  const c = Math.cos(station.rotY);
  const s = Math.sin(station.rotY);
  return [station.pos[0] + x * c + z * s, station.pos[1] + y, station.pos[2] - x * s + z * c];
}

function startBasketSale(world, station, milkId, actorId) {
  const basketId = `counter:${station.id}:basket`;
  const origin = basketAt(station);
  if (!world.stack(basketId)) {
    addStack(world, {
      id: basketId,
      type: 'milk',
      stationId: station.id,
      anchor: { kind: 'world', pos: origin, rotY: station.rotY, offsetY: 0.024 },
      layout: { kind: 'grid', nx: 2, nz: 2, dx: 0.144, dz: 0.144, dy: 0.236 },
      capacity: world.orderMilk,
    });
  }
  const basket = world.stack(basketId);
  const head = headActor(world, station.id);
  const destination = head
    ? [head.pos[0], 0.77, head.pos[1]]
    : [origin[0] + Math.sin(station.rotY) * 0.55, 0.77, origin[2] + Math.cos(station.rotY) * 0.55];
  world.saleBatches.set(station.id, {
    station, head, basket, milkId, origin, destination, actorId,
    nextBottleAt: world.t, loadedAt: null, handoffAt: null, sent: 0, amount: world.orderMilk,
  });
}

function stepBasketSales(world) {
  for (const [id, batch] of world.saleBatches) {
    const { station, head, basket, milkId, origin, destination, amount, actorId } = batch;
    if (batch.sent < amount && world.t + 1e-9 >= batch.nextBottleAt) {
      const bottle = launchFromStack(world, milkId, { toId: basket.id, context: 'basket', dur: BOTTLE_FLIGHT, arc: 0.42, actorId });
      if (!bottle) continue;
      batch.sent += 1;
      batch.nextBottleAt += LOAD_GAP;
    }
    if (basket.items.length !== amount) continue;
    batch.loadedAt ??= world.t;
    if (world.t < batch.loadedAt + FULL_BASKET_HOLD) continue;
    batch.handoffAt ??= world.t;
    const u = Math.min(1, (world.t - batch.handoffAt) / HANDOFF_TIME);
    const crest = [(origin[0] + destination[0]) / 2, 1.02, (origin[2] + destination[2]) / 2];
    basket.anchor.pos = bezier2(origin, crest, destination, u);
    if (u < 1) continue;

    for (const itemId of basket.items) {
      const item = world.itemById.get(itemId);
      item.state = 'consumed';
      item.stackId = undefined;
    }
    basket.items.length = 0;
    basket.anchor.pos = origin;
    world.saleBatches.delete(id);
    completeSale(world, station, head, world.orderPay, amount, actorId);
  }
}

function spawnLate(world) {
  for (const spec of world.lateSpawns ?? []) {
    if (spec.done || world.t + 1e-9 < spec.t) continue;
    spec.done = true;
    if (world.actor(spec.id)) continue;
    const first = spec.keyframes[0];
    const actor = createActor({
      id: spec.id,
      kind: 'customer',
      variant: spec.variant ?? 'customerYellow',
      controller: 'ai',
      pos: [first.x, first.z],
    });
    world.actors.push(actor);
    const record = {
      actorId: spec.id,
      state: 'walk',
      bubble: null,
      queueIndex: -1,
      queueId: null,
      stationId: null,
      follow: spec.keyframes,
    };
    world.customers.push(record);
    world.customerById.set(spec.id, record);
  }
}

function markWaiting(world) {
  for (const station of world.stations) {
    if (station.type !== 'counter' || !world.stationOpen(station.id)) continue;
    const stand = station.stand ?? [station.pos[0], station.pos[2] ?? 0];
    let best = null;
    let bestD = 0.9;
    for (const record of world.customers) {
      if (record.state === 'leaving') continue;
      if (record.stationId && record.stationId !== station.id) continue;
      const actor = world.actor(record.actorId);
      if (!actor) continue;
      const d = Math.hypot(actor.pos[0] - stand[0], actor.pos[1] - stand[1]);
      if (d < bestD) {
        best = record;
        bestD = d;
      }
    }
    if (!best || best.bubble === 'done') continue;
    best.bubble = 'want';
    best.state = 'atCounter';
    best.stationId = station.id;
  }
}

function stepScheduled(world) {
  const schedule = world.saleSchedule ?? [];
  while (world.saleCursor < schedule.length) {
    const sale = schedule[world.saleCursor];
    if (world.t + 1e-9 < sale.t) return;
    if (!world.stationOpen(sale.station)) return;
    if (!performSale(world, sale.station, sale.pay, sale.milk)) return;
    world.saleCursor += 1;
  }
}

function stepPlay(world) {
  stepBasketSales(world);
  for (const zone of world.zones) {
    if (zone.kind !== 'sell' && zone.kind !== 'sellStand') continue;
    if (!world.stationOpen(zone.stationId)) continue;
    const worker = workerInZone(world, zone);
    if (!worker) continue;
    const key = zone.stationId;
    if (world.t + 1e-9 < (world.saleNext[key] ?? 0)) continue;
    if (world.saleBatches.has(key)) continue;
    const milkId = `counter:${key}:milk`;
    if (stackCount(world, milkId) < world.orderMilk) continue;
    const station = world.stations.find((item) => item.id === key);
    if (!station) continue;
    startBasketSale(world, station, milkId, worker.id);
    world.saleNext[key] = world.t + world.saleInterval;
  }
}

function ceilingAt(samples, t) {
  if (!samples?.length) return null;
  if (t <= samples[0].t) return samples[0].n;
  const last = samples[samples.length - 1];
  if (t >= last.t) return last.n;
  for (let i = 1; i < samples.length; i += 1) {
    if (t > samples[i].t) continue;
    const a = samples[i - 1];
    const b = samples[i];
    const u = (t - a.t) / Math.max(1e-6, b.t - a.t);
    return Math.round(a.n + (b.n - a.n) * u);
  }
  return last.n;
}

/** 时间线给出的柜台层数。没有曲线（试玩）时不动。 */
export function holdCeilings(world) {
  const curves = world.timeline?.curves;
  if (!curves) return;
  for (const [id, samples] of Object.entries(curves)) {
    const cap = ceilingAt(samples, world.t);
    const stack = world.stack(id);
    if (cap == null || !stack) continue;
    while (stack.items.length > cap) {
      const itemId = stack.items.pop();
      const item = world.itemById.get(itemId);
      if (!item) continue;
      item.state = 'consumed';
      item.stackId = undefined;
    }
    if (stack.items.length < cap) addStacked(world, id, stack.type, cap - stack.items.length);
  }
}

export function step(world) {
  spawnLate(world);
  markWaiting(world);
  if (world.mode === 'play') {
    stepPlay(world);
  } else {
    stepScheduled(world);
    holdCeilings(world);
  }
}
