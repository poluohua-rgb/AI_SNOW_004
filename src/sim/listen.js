/**
 * OWNER: WP08。导演不认识的脚本事件会原样进总线。
 * 这里只记下意图，同一 tick 后面的系统再去执行。
 */

import { xzOf } from './geom.js';
import { queuePay, relabelPad, showPads } from './pads.js';
import { openExpansion } from './expansion.js';
import { spawnHelper } from './spawn.js';

function eventPos(ev) {
  if (!ev.pos) return undefined;
  return xzOf(ev.pos);
}

export function attachEconomy(world) {
  const bus = world.bus;

  bus.on('harvest.quota', (ev) => {
    world.quotas.harvest = {
      actor: ev.actor ?? ev.actorId ?? 'hero',
      t0: ev.t ?? world.t,
      until: ev.until ?? ev.t ?? world.t,
      total: ev.bales ?? ev.count ?? ev.total ?? 0,
      spawned: 0,
      lastPos: null,
    };
  });

  bus.on('production.quota', (ev) => {
    world.quotas.production = {
      actor: ev.actor ?? ev.actorId ?? 'hero',
      t0: ev.t ?? world.t,
      until: ev.until ?? ev.t ?? world.t,
      total: ev.milk ?? ev.bottles ?? ev.count ?? ev.total ?? 0,
      spawned: 0,
      lastPos: null,
    };
  });

  bus.on('counter.sales', (ev) => {
    const station = ev.station ?? ev.stationId;
    const pay = ev.pay ?? world.orderPay;
    const milk = ev.milk ?? world.orderMilk;
    world.saleSchedule = (ev.times ?? []).map((t) => ({ t, pay, milk, station, seller: ev.seller ?? null }));
    world.saleCursor = 0;
    world.saleFromScript = true;
  });

  bus.on('pad.spawn', (ev) => {
    const ids = ev.pads ?? ev.ids ?? (ev.pad ? [ev.pad] : ev.id ? [ev.id] : []);
    showPads(world, ids);
  });

  bus.on('pad.pay', (ev) => queuePay(world, ev));
  bus.on('pad.relabel', (ev) => relabelPad(world, ev));

  bus.on('hire', (ev) => {
    const who = ev.who ?? ev.actor ?? ev.actorId ?? ev.id;
    if (who) spawnHelper(world, who, eventPos(ev));
  });

  bus.on('actor.spawn', (ev) => {
    const who = ev.who ?? ev.actor ?? ev.actorId ?? ev.id;
    if (who === 'helper1' || who === 'helper2') spawnHelper(world, who, eventPos(ev));
  });

  bus.on('actor.face', (ev) => {
    const actor = world.actor(ev.actor ?? ev.actorId ?? ev.id);
    if (!actor) return;
    if (typeof ev.facing === 'number') actor.facing = ev.facing;
    else if (ev.dir) actor.facing = Math.atan2(ev.dir[0], ev.dir[1] ?? ev.dir[2] ?? 0);
  });

  bus.on('flow.override', (ev) => {
    const key = ev.key ?? ev.id ?? ev.context ?? 'default';
    world.overrides[key] = ev;
  });

  bus.on('expansion.unlock', () => {
    openExpansion(world);
  });
}
