/**
 * OWNER: WP12。按脚本时刻发事件，并在每拍结束时把 HUD / 塔高落到检查点。
 * 回放的箭头、水印、结算页阶段都记在 world.timeline 上，视图以后直接读。
 */

import { GAMEPLAY } from '../config/gameplay.js';
import { Events } from '../contracts.js';
import { easing } from '../core/math.js';
import { addStacked, stackCount } from '../sim/stacks.js';
import { launchFromStack } from '../sim/transfers.js';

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
  };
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

function fillTroughs(world, stationId, n) {
  const station = world.stations.find((item) => item.id === stationId);
  const troughs = station?.troughs ?? [];
  let left = n;
  for (const trough of troughs) {
    const id = `trough:${trough.id}`;
    const stack = world.stack(id);
    const cap = stack?.capacity ?? trough.capacity ?? left;
    const take = Math.min(cap, Math.max(0, left));
    setCount(world, id, 'bale', take);
    left -= take;
  }
}

function lockStack(world, ev) {
  const target = ev.target ?? '';
  if (target.endsWith('.troughBales')) {
    fillTroughs(world, target.slice(0, -'.troughBales'.length), ev.value);
    return;
  }
  const hero = world.actor('hero');
  const helper = world.actor('helper2');
  const map = {
    'hero.bale': [hero?.stacks?.bale, 'bale'],
    'hero.milk': [hero?.stacks?.milk, 'milk'],
    'hero.cash': [hero?.stacks?.cash, 'cash'],
    'helper2.milk': [helper?.stacks?.milk, 'milk'],
    'helper1.bale': [world.actor('helper1')?.stacks?.bale, 'bale'],
  };
  if (map[target]) {
    const [id, type] = map[target];
    if (id) setCount(world, id, type, ev.value);
    return;
  }
  if (target.startsWith('pallet')) setCount(world, `pallet:${target}`, 'bale', ev.value);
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
      dur: GAMEPLAY.flightDur,
      arc: GAMEPLAY.arcHeight,
    });
    if (!item) break;
    left -= 1;
  }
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
        if (ev.fund && ev.pad) funded.add(ev.pad);
        world.bus.emit('pad.pay', { ...ev });
        break;
      case 'expansion.unlock':
        world.bus.emit('expansion.unlock', { t: ev.t });
        world.bus.emit(Events.EXPANSION_UNLOCK, {
          id: world.layout?.expansion?.id ?? null,
          t: ev.t,
        });
        break;
      case 'flow.batch':
        if (ev.kind === 'feed') pourFeed(world, ev);
        world.bus.emit('flow.batch', { t: ev.t, kind: ev.kind, station: ev.station, count: ev.count });
        break;
      case 'beat':
        Object.assign(world.timeline.view, ev.patch ?? {});
        break;
      case 'carry':
      case 'count.lock':
        pending.push(ev);
        break;
      default:
        world.bus.emit(ev.type, { ...ev });
        break;
    }
  }

  function flush(world) {
    for (const ev of pending) {
      if (ev.type === 'carry') {
        const actor = world.actor(ev.actor ?? 'hero');
        if (actor?.stacks?.cash) setCount(world, actor.stacks.cash, 'cash', ev.cash);
      } else if (ev.type === 'count.lock') {
        lockStack(world, ev);
      }
    }
    pending = [];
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
      pending = [];
    },
    step(world) {
      install(world);
      if (world.tick === 0 || !world.timeline) world.timeline = freshTimeline();
      const t = world.t;
      while (index < events.length && events[index].t <= t + 1e-9) {
        dispatch(world, events[index]);
        index += 1;
      }
      if (fundSales) ensureSaleStock(world);
      ensurePayCash(world, funded);
      if (world.tick === 0) flush(world);
    },
  };
}
