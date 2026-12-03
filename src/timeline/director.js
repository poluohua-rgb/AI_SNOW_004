/**
 * OWNER: WP12。按脚本时刻逐件改堆，检查点不再整段改写。
 * 回放的箭头、水印、结算页阶段记在 world.timeline.view。
 * 自动拾取被 flow.hold 按住以后，堆和计划差几件就记一笔 corrections。
 */

import { GAMEPLAY } from '../config/gameplay.js';
import { Events } from '../contracts.js';
import { easing } from '../core/math.js';
import { holdCeilings } from '../sim/counter.js';
import { addStacked, stackCount, stackSlotPos } from '../sim/stacks.js';
import { spawnFlying } from '../sim/transfers.js';
import { launchFromStack } from '../sim/transfers.js';
import { applyStateTrack } from './stateTrack.js';

function freshTimeline() {
  return {
    view: {
      heroRing: false,
      balesArcing: false,
      snowVisible: false,
      purpleCyanTrail: false,
      highArcFeed: false,
      rainbowCashArch: false,
      iceCurtainRising: false,
      iceCurtainVisible: false,
      yardSESinking: false,
      blurStarted: false,
      watermarkFading: false,
      logo: false,
      badges: 0,
      cta: null,
      cards: 0,
      centerCard: 0,
      theme: null,
      audioFaded: false,
      milkTowerExceedsTop: false,
      counterMilkTall: false,
      heroPickingPallet1: false,
      bubble: null,
      queueVisible: null,
      queueCount: null,
    },
    corrections: [],
    stepLog: [],
    planned: {},
    curves: {},
  };
}

function held(world, id) {
  const stack = world.stack(id);
  if (!stack) return 0;
  return stack.items.length + (stack.reserved || 0);
}

function readCount(world, target) {
  if (target.endsWith('.troughBales')) {
    const stationId = target.slice(0, -'.troughBales'.length);
    const station = world.stations.find((item) => item.id === stationId);
    let n = 0;
    for (const trough of station?.troughs ?? []) n += held(world, `trough:${trough.id}`);
    return n;
  }
  const hero = world.actor('hero');
  const ids = {
    'hero.cash': hero?.stacks?.cash,
    'hero.bale': hero?.stacks?.bale,
    'hero.milk': hero?.stacks?.milk,
    'helper2.milk': world.actor('helper2')?.stacks?.milk,
    pallet1: 'pallet:pallet1',
  };
  return held(world, ids[target]);
}

function launchMilk(world, target, dur) {
  const ids = {
    'hero.milk': world.actor('hero')?.stacks?.milk,
    'helper2.milk': world.actor('helper2')?.stacks?.milk,
  };
  const toId = ids[target];
  if (!toId || !world.stack(toId)) return false;
  const pool = world.stations.find((item) => item.type === 'pool');
  const stand = pool?.stand ?? [0, 0];
  return Boolean(spawnFlying(world, {
    type: 'milk',
    p0: [stand[0], 0.45, stand[1]],
    toId,
    context: 'pickup',
    dur,
  }));
}

function feeding(t) {
  return (t >= 5.45 && t <= 6.6) || (t >= 55.35 && t <= 56.25);
}

/** 槽里的麦束仍由 trough 步骤落定。这里只补一段从背上飞出去的弧，consume 不占槽位。 */
function arcOneBale(world, stackId) {
  const stack = world.stack(stackId);
  if (!stack?.items.length) return;
  const p0 = stackSlotPos(world, stack, stack.items.length - 1);
  const troughs = [];
  for (const station of world.stations) {
    if (station.type !== 'cowshed') continue;
    for (const trough of station.troughs ?? []) {
      const hit = world.stack(`trough:${trough.id}`);
      if (hit) troughs.push(hit);
    }
  }
  const to = troughs.length ? troughs[world.tick % troughs.length] : null;
  const point = to
    ? stackSlotPos(world, to, Math.min(to.items.length, Math.max(0, (to.capacity ?? 1) - 1)))
    : [p0[0], 0.4, p0[2]];
  spawnFlying(world, {
    type: 'bale',
    p0,
    consume: true,
    point,
    context: 'feed',
    arc: 1.1,
    dur: 0.38,
  });
  world.bus.emit(Events.BALE_SPAWN, { t: world.t, context: 'feed' });
}

function unloadMilk(world, stackId, n) {
  const counter = world.stations.find((item) => item.type === 'counter' && world.stationOpen(item.id));
  const toId = counter ? `counter:${counter.id}:milk` : null;
  let left = n;
  while (left > 0 && stackCount(world, stackId) > 0) {
    const flew = toId && launchFromStack(world, stackId, {
      toId,
      context: 'unload',
      dur: 0.32,
      arc: 0.5,
    });
    if (!flew) {
      setCount(world, stackId, 'milk', Math.max(0, stackCount(world, stackId) - left));
      return;
    }
    left -= 1;
  }
}

function takeGroundCash(world) {
  const ground = world.stack('counter:counter1:cash');
  if (!ground?.items.length) return;
  const itemId = ground.items.pop();
  const item = world.itemById.get(itemId);
  if (!item) return;
  item.state = 'consumed';
  item.stackId = undefined;
}

function applyDelta(world, target, delta) {
  if (!delta) return;
  if (target.endsWith('.troughBales')) {
    const stationId = target.slice(0, -'.troughBales'.length);
    const station = world.stations.find((item) => item.id === stationId);
    const troughs = station?.troughs ?? [];
    let left = delta;
    if (left > 0) {
      for (const trough of troughs) {
        if (left <= 0) break;
        const id = `trough:${trough.id}`;
        const stack = world.stack(id);
        const room = (stack?.capacity ?? trough.capacity ?? left) - (stack?.items.length ?? 0);
        const take = Math.min(room, left);
        if (take > 0) {
          addStacked(world, id, 'bale', take);
          for (let i = 0; i < take; i += 1) {
            world.bus.emit(Events.BALE_SPAWN, {
              t: world.t,
              context: 'feed',
              to: id,
            });
          }
        }
        left -= take;
      }
      return;
    }
    for (const trough of troughs) {
      if (left >= 0) break;
      const id = `trough:${trough.id}`;
      const stack = world.stack(id);
      while (left < 0 && stack?.items.length) {
        const itemId = stack.items.pop();
        const item = world.itemById.get(itemId);
        if (item) {
          item.state = 'consumed';
          item.stackId = undefined;
        }
        left += 1;
      }
    }
    return;
  }
  const hero = world.actor('hero');
  const ids = {
    'hero.cash': [hero?.stacks?.cash, 'cash'],
    'hero.bale': [hero?.stacks?.bale, 'bale'],
    'hero.milk': [hero?.stacks?.milk, 'milk'],
    'helper2.milk': [world.actor('helper2')?.stacks?.milk, 'milk'],
    pallet1: ['pallet:pallet1', 'bale'],
  };
  const pair = ids[target];
  if (!pair?.[0]) return;
  if (target === 'hero.bale' && delta < 0 && feeding(world.t)) {
    const n = Math.min(-delta, stackCount(world, pair[0]));
    for (let i = 0; i < n; i += 1) arcOneBale(world, pair[0]);
  }
  if (target === 'hero.cash' && delta > 0) takeGroundCash(world);
  if ((target === 'hero.milk' || target === 'helper2.milk') && delta < 0) {
    unloadMilk(world, pair[0], -delta);
    return;
  }
  if (delta > 0) addStacked(world, pair[0], pair[1], delta);
  else setCount(world, pair[0], pair[1], Math.max(0, stackCount(world, pair[0]) + delta));
}

function freezeFlows(world) {
  for (const actor of world.actors) {
    if (!actor || actor.kind === 'customer') continue;
    world.flowNext[`cash:${actor.id}`] = 1e9;
    world.flowNext[`feed:${actor.id}`] = 1e9;
    world.flowNext[`unload:${actor.id}`] = 1e9;
    world.flowNext[`pool:${actor.id}`] = 1e9;
    for (const prop of world.props ?? []) {
      if (prop.type === 'pallet') world.flowNext[`pallet:${actor.id}:${prop.id}`] = 1e9;
    }
  }
  const shed = world.stations.find((item) => item.type === 'cowshed' && world.stationOpen(item.id));
  const cows = shed?.animalCount ?? 0;
  for (let i = 0; i < cows; i += 1) world.eatNext[`${shed.id}:${i}`] = 1e9;
}

function setCount(world, stackId, type, n) {
  const stack = world.stack(stackId);
  if (!stack || !(n >= 0)) return;
  const cap = stack.capacity ?? n;
  const target = Math.max(0, Math.min(n, cap));
  while (stack.items.length > target) {
    const id = stack.items.pop();
    const item = world.itemById.get(id);
    if (!item) continue;
    item.state = 'consumed';
    item.stackId = undefined;
  }
  if (stack.items.length < target) addStacked(world, stackId, type, target - stack.items.length);
}

function pourFeed(world, ev) {
  const hero = world.actor('hero');
  const station = world.stations.find((item) => item.id === ev.station);
  if (!hero?.stacks?.bale || !station) return;
  const troughs = station.troughs ?? [];
  let left = ev.count ?? 0;
  let guard = 0;
  while (left > 0 && guard < (ev.count ?? 0) + 2) {
    guard += 1;
    let dest = null;
    for (const trough of troughs) {
      const stack = world.stack(`trough:${trough.id}`);
      if (!stack) continue;
      const cap = stack.capacity ?? trough.capacity ?? Infinity;
      if (stack.items.length + stack.reserved < cap) {
        dest = stack;
        break;
      }
    }
    if (!dest) break;
    const item = launchFromStack(world, hero.stacks.bale, {
      toId: dest.id,
      context: 'feed',
      dur: 0.2,
      arc: 1.6,
    });
    if (!item) break;
    left -= 1;
  }
}

function trackDriven(world) {
  if (world.mode === 'play') return false;
  return (world.script?.events ?? []).some((event) => event.type === 'flow.hold');
}

function ensureSaleStock(world) {
  const sale = world.saleSchedule?.[world.saleCursor];
  if (!sale || world.t + 1e-9 < sale.t) return;
  const id = `counter:${sale.station}:milk`;
  const have = stackCount(world, id);
  const need = sale.milk ?? 0;
  if (have < need) addStacked(world, id, 'milk', need - have);
}

function ensurePayCash(world, funded) {
  for (const job of world.payJobs ?? []) {
    if (!funded.has(job.padId) || job.done || world.t + 1e-9 < job.t0) continue;
    const pad = world.pads.find((item) => item.id === job.padId);
    if (!pad || pad.paid >= pad.cost) continue;
    const span = job.until - job.t0;
    const u = span > 0 ? easing(job.curve ?? 'linear', (world.t - job.t0) / span) : 1;
    const should = world.t + 1e-9 >= job.until ? job.count : Math.floor(u * job.count + 1e-9);
    const room = pad.cost - pad.paid;
    const n = Math.min(Math.max(0, should - job.emitted), room);
    const actor = world.actor(job.actorId) ?? world.actor('hero');
    const stackId = actor?.stacks?.cash;
    if (!stackId || n <= 0) continue;
    const have = stackCount(world, stackId);
    if (have < n) addStacked(world, stackId, 'cash', n - have);
  }
}

/**
 * @param {{ events?: object[] }} script
 */
export function createDirector(script) {
  const events = [...(script.events ?? [])].sort((a, b) => a.t - b.t);
  let index = 0;
  const funded = new Set();
  let fundSales = false;
  let holdFlows = false;
  /** @type {object[]} */
  let pending = [];

  function dispatch(world, ev) {
    switch (ev.type) {
      case 'guide.target':
        world.flags.guide = ev.target ?? null;
        world.bus.emit(Events.GUIDE_TARGET, { targetId: world.flags.guide, t: ev.t });
        break;
      case 'watermark':
        world.flags.watermark = ev.side === 'right' ? 'right' : ev.side === 'none' ? 'none' : 'left';
        world.bus.emit(Events.WATERMARK_SIDE, { side: world.flags.watermark, fade: ev.fadeOut ?? 0, t: ev.t });
        break;
      case 'watermark.swap':
        if (ev.side === 'left') world.flags.watermark = 'left';
        world.bus.emit('watermark:swap', { phase: ev.phase, side: ev.side, t: ev.t });
        break;
      case 'hire': {
        const who = ev.who ?? ev.actor ?? ev.id;
        world.bus.emit('hire', { ...ev, who });
        world.bus.emit(Events.HIRE, { actorId: who, t: ev.t });
        break;
      }
      case 'pad.spawn':
      case 'flow.override':
      case 'harvest.quota':
      case 'production.quota':
        world.bus.emit(ev.type, { ...ev });
        break;
      case 'tool.upgrade':
        for (const id of ev.actorIds ?? []) {
          const actor = world.actors.find((a) => a.id === id);
          if (!actor) continue;
          actor.tool = ev.kind;
          actor.toolDeployed = ev.kind !== 'none';
        }
        world.bus.emit(Events.TOOL_UPGRADE, { actorIds: ev.actorIds, kind: ev.kind, t: ev.t });
        if (ev.kind === 'mower4') {
          for (const id of ev.actorIds ?? []) {
            world.bus.emit(Events.VFX_PILLAR, { actorId: id, kind: 'upgrade', t: ev.t });
          }
        }
        break;
      case 'endcard.start':
      case 'endcard:blurStart':
        world.flags.endcard = true;
        world.timeline.view.blurStarted = true;
        world.timeline.view.watermarkFading = true;
        world.bus.emit(Events.ENDCARD_START, { index: ev.index ?? 0, t: ev.t });
        if (ev.type !== 'endcard.start') world.bus.emit(ev.type, { t: ev.t, expect: ev.expect ?? null });
        break;
      case 'bgm':
        world.bus.emit(Events.AUDIO_BGM, {
          action: ev.action,
          t0: ev.t,
          dur: ev.dur,
          fromDb: ev.fromDb,
          toDb: ev.toDb,
        });
        break;
      case 'counter.sales':
        fundSales = true;
        world.bus.emit('counter.sales', { t: ev.t, sales: ev.sales });
        if (Array.isArray(ev.sales)) {
          world.saleSchedule = ev.sales.map((sale) => ({ ...sale }));
          world.saleCursor = 0;
          world.saleFromScript = true;
        }
        break;
      case 'pad.pay':
        if (trackDriven(world)) break;
        if (ev.fund && ev.pad) funded.add(ev.pad);
        if (holdFlows && (ev.actor ?? 'hero') === 'hero') {
          world.timeline.planned['hero.cash'] = (world.timeline.planned['hero.cash'] ?? 0) - (ev.count ?? 0);
          world.timeline.stepLog.push({
            tick: world.tick,
            target: 'hero.cash',
            delta: -(ev.count ?? 0),
          });
        }
        world.bus.emit('pad.pay', { ...ev });
        break;
      case 'flow.hold':
        holdFlows = true;
        break;
      case 'stack.ceiling':
        world.timeline.curves[ev.target] = ev.samples ?? [];
        break;
      case 'stack.step':
        if (trackDriven(world)) break;
        world.timeline.planned[ev.target] = (world.timeline.planned[ev.target] ?? 0) + ev.delta;
        if (ev.flight && ev.delta > 0 && launchMilk(world, ev.target, ev.flight)) {
          world.timeline.stepLog.push({
            tick: ev.landTick,
            target: ev.target,
            delta: ev.delta,
          });
          break;
        }
        applyDelta(world, ev.target, ev.delta);
        world.timeline.stepLog.push({ tick: world.tick, target: ev.target, delta: ev.delta });
        break;
      case 'expansion.unlock':
        world.bus.emit('expansion.unlock', { t: ev.t });
        world.bus.emit(Events.EXPANSION_UNLOCK, {
          id: world.layout?.expansion?.id ?? null,
          t: ev.t,
        });
        break;
      case 'flow.batch':
        if (trackDriven(world)) break;
        if (ev.kind === 'feed') pourFeed(world, ev);
        world.bus.emit('flow.batch', { t: ev.t, kind: ev.kind, station: ev.station, count: ev.count });
        break;
      case 'beat':
        Object.assign(world.timeline.view, ev.patch ?? {});
        break;
      default:
        world.bus.emit(ev.type, { ...ev });
        break;
    }
  }

  function reconcile(world) {
    if (!holdFlows) return;
    for (const [target, want] of Object.entries(world.timeline.planned)) {
      const have = readCount(world, target);
      const delta = want - have;
      if (!delta) continue;
      world.timeline.corrections.push({
        t: Number(world.t.toFixed(4)),
        tick: world.tick,
        target,
        delta,
      });
      applyDelta(world, target, delta);
    }
  }

  function flush(world) {
    pending = [];
    if (trackDriven(world)) {
      applyStateTrack(world);
      return;
    }
    holdCeilings(world);
    reconcile(world);
    const hero = world.actor('hero');
    world.hud = stackCount(world, hero?.stacks?.cash);
  }

  function install(world) {
    if (world.__timelineWrapped) return;
    const orig = world.step;
    world.step = function timelineStep() {
      orig.call(world);
      flush(world);
    };
    world.__timelineWrapped = true;
  }

  return {
    reset() {
      index = 0;
      funded.clear();
      fundSales = false;
      holdFlows = false;
      pending = [];
    },
    step(world) {
      install(world);
      if (world.tick === 0 || !world.timeline) world.timeline = freshTimeline();
      if (holdFlows) freezeFlows(world);
      const t = world.t;
      while (index < events.length && events[index].t <= t + 1e-9) {
        dispatch(world, events[index]);
        index += 1;
      }
      if (holdFlows) freezeFlows(world);
      if (fundSales) ensureSaleStock(world);
      ensurePayCash(world, funded);
      if (world.tick === 0) flush(world);
    },
  };
}
