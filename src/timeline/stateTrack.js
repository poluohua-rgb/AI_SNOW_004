/**
 * 回放数量的唯一来源是 state-tracks.json。
 * 试玩不调用这里。每个模拟拍把堆、垫、箭头和 HUD 设成轨道在该时刻的值，
 * 件数变化时按事件的来源、去向和帧号补一段飞行。麦田收割不在这里改。
 */

import { Events } from '../contracts.js';
import { spawnHelper } from '../sim/spawn.js';
import { resolveChute } from '../models/env/chutePlace.js';
import { addStacked, stackCount, stackSlotPos } from '../sim/stacks.js';
import { spawnFlying } from '../sim/transfers.js';
import tracks from './data/state-tracks.json' with { type: 'json' };

const SNAPSHOTS = tracks.snapshots;
const EVENTS = tracks.events;

const CARRY = { wheat: 'wheat', milk: 'milk', cash: 'cash' };

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function snapshotIndex(t) {
  let lo = 0;
  let hi = SNAPSHOTS.length - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (SNAPSHOTS[mid].t <= t + 1e-9) {
      best = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}

function setCarry(hero, type, count) {
  if (count > 0) {
    hero.carryType = type;
    hero.carryCount = count;
    hero.carryCols = type === 'milk' ? 2 : 1;
    return;
  }
  if (hero.carryType === type) {
    hero.carryType = 'none';
    hero.carryCount = 0;
    hero.carryCols = 0;
  }
}

function applyEvent(state, ev) {
  const q = ev.quantity;
  const next = ev.newValue;
  if (q === 'hud.cash') {
    state.hud.cash = next;
    setCarry(state.hero, 'cash', next);
    return;
  }
  if (q.startsWith('hero.carry.')) {
    setCarry(state.hero, CARRY[q.slice('hero.carry.'.length)], next);
    return;
  }
  if (q === 'hero.mowerDeployed') {
    state.hero.mowerDeployed = Boolean(next);
    if (next) state.hero.tool = 'mower4';
    return;
  }
  if (q === 'helper1.spawned') state.helper1.spawned = Boolean(next);
  else if (q === 'helper1.mowerDeployed') {
    state.helper1.mowerDeployed = Boolean(next);
    if (next) state.helper1.tool = 'mower4';
  } else if (q === 'helper2.spawned') state.helper2.spawned = Boolean(next);
  else if (q === 'helper2.mode') state.helper2.mode = next;
  else if (q === 'helper2.carry.milk') {
    state.helper2.carryType = next > 0 ? 'milk' : 'none';
    state.helper2.carryCount = next;
    state.helper2.carryCols = next > 0 ? 2 : 0;
  } else if (q === 'troughs.shed1') {
    state.troughs.shed1Total = next;
    state.troughs.shed1Left = Math.ceil(next / 2);
    state.troughs.shed1Right = next - state.troughs.shed1Left;
  } else if (q === 'pools.pool1.milk') state.pools.pool1.count = next;
  else if (q === 'pools.pool1.chuteActive') state.pools.pool1.chuteActive = Boolean(next);
  else if (q === 'counters.counter1.milk') {
    state.counters.counter1.count = next;
    state.counters.counter1.layers = next > 0 ? Math.ceil(next / 4) : 0;
    state.counters.counter1.layout = next > 0 ? '2x2' : 'empty';
  } else if (q === 'cashPads.cashPad1') {
    state.cashPads.cashPad1.total = next;
    state.cashPads.cashPad1.slots = slotsOf(next);
    state.cashPads.cashPad1.layers = next > 0 ? Math.ceil(next / 4) : 0;
  } else if (q === 'pallets.pallet1.wheat') {
    state.pallets.pallet1.count = next;
    state.pallets.pallet1.layers = next > 0 ? Math.ceil(next / 8) : 0;
    state.pallets.pallet1.layout = next > 0 ? '4x2' : 'empty';
  } else if (q.startsWith('pads.') && q.endsWith('.state')) {
    const id = q.split('.')[1];
    if (state.pads[id]) state.pads[id].state = next;
  } else if (q.startsWith('pads.') && q.endsWith('.displayNumber')) {
    const id = q.split('.')[1];
    if (state.pads[id]) state.pads[id].displayNumber = next;
  } else if (q === 'guideArrow') {
    const target = !next || next === 'none' ? 'none' : next;
    state.guideArrow = { visible: target !== 'none', target };
  } else if (q === 'zone2.unlocked') state.zone2.unlocked = Boolean(next);
  else if (q === 'zone2.coopUnlocked') state.zone2.coopUnlocked = Boolean(next);
  else if (q === 'zone2.chickensCount') state.zone2.chickensCount = next;
  else if (q === 'customers.queue1.activeBubble') state.customers.queue1.activeBubble = next;
  else if (q === 'customers.queue2.visibleCount') state.customers.queue2.visibleCount = next;
  else if (q === 'customers.queue2.waiting') state.customers.queue2.waiting = next;
  else if (q === 'endcard.blurStarted') state.endcard = { blurStarted: Boolean(next) };
}

/** 轨道在 t 的全量状态：最近一次快照，再盖上其后的事件。 */
export function sampleState(t) {
  const index = snapshotIndex(t);
  const state = clone(SNAPSHOTS[index]);
  const t0 = state.t;
  for (const ev of EVENTS) {
    if (ev.t <= t0 + 1e-9) continue;
    // 检查点落在 60Hz 拍上，事件时间最多比这一拍晚 0.4ms，仍算这一拍已经落地。
    if (ev.t > t + 1e-3) break;
    applyEvent(state, ev);
  }
  return state;
}

export function slotsOf(total) {
  const base = Math.floor(total / 4);
  const extra = total - base * 4;
  return [0, 1, 2, 3].map((i) => base + (i < extra ? 1 : 0));
}

function setStack(world, id, type, n) {
  const stack = world.stack(id);
  if (!stack) return 0;
  stack.capacity = null;
  const have = stack.items.length;
  const target = Math.max(0, n | 0);
  while (stack.items.length > target) {
    const itemId = stack.items.pop();
    const item = world.itemById.get(itemId);
    if (!item) continue;
    item.state = 'consumed';
    item.stackId = undefined;
  }
  if (stack.items.length < target) addStacked(world, id, type, target - stack.items.length);
  return stack.items.length - have;
}

function logDelta(world, target, delta) {
  if (!delta || !world.timeline) return;
  world.timeline.stepLog.push({ tick: world.tick, target, delta });
}

function padOf(world, id) {
  return world.pads.find((pad) => pad.id === id) ?? null;
}

function applyPads(world, pads) {
  for (const [id, spec] of Object.entries(pads)) {
    const pad = padOf(world, id);
    if (!pad || !spec) continue;
    const hidden = spec.state === 'hidden';
    const done = spec.state === 'completed';
    pad.state = hidden ? 'hidden' : done ? 'done' : 'idle';
    if (spec.paid > 0 && spec.paid < spec.cost && !done) pad.state = 'paying';
    const cost = spec.cost || pad.cost;
    pad.display = world.options?.padQuirk ? spec.displayNumber : Math.max(0, cost - spec.paid);
    pad.paid = spec.paid;
    pad.cost = spec.cost || pad.cost;
    pad.progress = spec.progress;
  }
}

function applyGuide(world, guide) {
  const target = guide?.visible && guide.target && guide.target !== 'none' ? guide.target : null;
  if (target === world.flags.guide) return;
  world.flags.guide = target;
  world.bus.emit(Events.GUIDE_TARGET, { targetId: target, t: world.t });
}

function applyHero(world, heroState) {
  const hero = world.actor('hero');
  if (!hero) return { bale: 0, milk: 0, cash: 0 };
  const type = heroState.carryType;
  const count = heroState.carryCount ?? 0;
  const bale = setStack(world, hero.stacks.bale, 'bale', type === 'wheat' ? count : 0);
  const milk = setStack(world, hero.stacks.milk, 'milk', type === 'milk' ? count : 0);
  const cash = setStack(world, hero.stacks.cash, 'cash', type === 'cash' ? count : 0);
  hero.tool = heroState.tool === 'mower4' || heroState.mowerDeployed ? 'mower4' : 'scythe3';
  hero.toolDeployed = Boolean(heroState.mowerDeployed);
  return { bale, milk, cash };
}

function applyHelper(world, id, spec, milkCount) {
  let actor = world.actor(id);
  if (spec.spawned && !actor) actor = spawnHelper(world, id);
  if (!actor) return 0;
  actor.trackHidden = !spec.spawned;
  actor.trackMode = spec.mode ?? null;
  if (spec.tool) actor.tool = spec.tool;
  if (spec.mowerDeployed) actor.tool = 'mower4';
  actor.toolDeployed = Boolean(spec.mowerDeployed);
  if (!actor.stacks?.milk) return 0;
  return setStack(world, actor.stacks.milk, 'milk', milkCount);
}

function applyTroughs(world, troughs) {
  const left = setStack(world, 'trough:trough1_upper', 'bale', troughs.shed1Left ?? 0);
  const right = setStack(world, 'trough:trough1_lower', 'bale', troughs.shed1Right ?? 0);
  return left + right;
}

function applyLocks(world, zone2) {
  const reveal = world.layout?.expansion?.reveal ?? [];
  const open = Boolean(zone2?.unlocked);
  for (const id of reveal) {
    if (!open) world.locked.add(id);
    else if (id === 'coop1' && !zone2.coopUnlocked) world.locked.add(id);
    else world.locked.delete(id);
  }
  world.flags.expanded = open;
  world.flags.chuteActive = Boolean(world.trackState?.pools?.pool1?.chuteActive);
  // 鸡的落位从鸡舍入画算起。扩建在 70.3 s，鸡舍要到 71.4 s 才进画面。
  if (zone2?.coopUnlocked && world.flags.coopAt == null) world.flags.coopAt = world.t;
}

const TWO_CRATE_UNTIL = [36.467, 38.467, 41.733];
// 原片成交对勾是 4 帧（60×41 → 45×33 → 35×23 → 20×15）。
// 轨道里有几笔只把 checkmark 记了 3 帧，第 4 帧要继续显示 done，不改对勾开始的时间。
const DEAL_FRAMES = 4;

function latestCheckmarkStart(t) {
  let start = null;
  for (const ev of EVENTS) {
    if (ev.t > t + 1e-3) break;
    if (ev.quantity !== 'customers.queue1.activeBubble' || ev.newValue !== 'checkmark') continue;
    start = ev.t;
  }
  return start;
}

function cratesFor(t, bubble) {
  if (!bubble || !String(bubble).startsWith('milk')) return 1;
  for (const until of TWO_CRATE_UNTIL) {
    if (t > until - 1.15 && t < until - 1e-6) return 2;
  }
  return 1;
}

function applyCustomers(world, customers) {
  const queue = (world.customers ?? []).filter((record) => record.queueId && !record.follow);
  const want = customers?.queue1?.visibleCount;
  if (Number.isFinite(want)) {
    const shown = () => queue.filter((record) => record.state !== 'leaving');
    for (const record of queue) {
      if (shown().length >= want) break;
      if (record.state === 'leaving') record.state = 'queue';
    }
    const visible = shown();
    for (let i = visible.length - 1; i >= want; i -= 1) visible[i].state = 'leaving';
  }
  const bubble = customers?.queue1?.activeBubble ?? 'none';
  const crates = cratesFor(world.t, bubble);
  const dealStart = latestCheckmarkStart(world.t);
  const dealHolding = dealStart != null && world.t + 1e-4 < dealStart + DEAL_FRAMES / 30;
  queue.forEach((record, index) => {
    record.trackBubble = index === 0 ? bubble : 'none';
    record.crates = index === 0 ? crates : 1;
    if (index > 0 && bubble === 'none') return;
    if (index !== 0) return;
    if (bubble === 'checkmark' || dealHolding) record.bubble = 'done';
    else if (bubble && bubble !== 'none') record.bubble = 'want';
    else record.bubble = null;
  });
}

function pointOf(world, name) {
  const hero = world.actor('hero');
  const helper1 = world.actor('helper1');
  const helper2 = world.actor('helper2');
  const pad = (id) => padOf(world, id)?.pos;
  const station = (id) => world.stations.find((item) => item.id === id);
  const shed = station('shed1');
  const pool = station('pool1');
  const counter = station('counter1');
  const table = {
    wheatField: hero ? [hero.pos[0], 0.35, hero.pos[1]] : [2, 0.35, 0],
    'hero.carry': carryPoint(world, 'hero'),
    'hero.cash': carryPoint(world, 'hero'),
    helper1: carryPoint(world, 'helper1'),
    'helper2.carry': carryPoint(world, 'helper2'),
    'troughs.shed1': shed ? [shed.pos[0], 0.45, shed.pos[2]] : [-1.2, 0.45, -4],
    'shed1.chute': [-1.45, 0.55, -3.3],
    'shed1.cows': shed ? [shed.pos[0], 0.6, shed.pos[2]] : [-1.2, 0.6, -4],
    'pools.pool1': pool ? [pool.pos[0], 0.2, pool.pos[2]] : [-1.7, 0.2, -1.6],
    'counters.counter1': counter ? [counter.pos[0], 0.85, counter.pos[2]] : [-2.5, 0.85, -0.4],
    cashPad1: [-2.2, 0.15, 1.0],
    'cashPads.cashPad1': [-2.2, 0.15, 1.0],
    'customers.queue1': [-2.6, 0.55, 0.4],
    'pallets.pallet1': [1.1, 0.2, -2.7],
    'pads.expand': pad('expand') ? [pad('expand')[0], 0.2, pad('expand')[1]] : [-0.6, 0.2, 2.3],
    'pads.hire1': pad('hire1') ? [pad('hire1')[0], 0.2, pad('hire1')[1]] : [0, 0.2, 0],
    'pads.hire2': pad('hire2') ? [pad('hire2')[0], 0.2, pad('hire2')[1]] : [0, 0.2, 0],
    'pads.tool': pad('tool') ? [pad('tool')[0], 0.2, pad('tool')[1]] : [0, 0.2, 0],
  };
  return table[name] ?? (hero ? [hero.pos[0], 0.8, hero.pos[1]] : [0, 0.8, 0]);
}

function chutePoints(origin, rotY, length, drop, topY) {
  const slope = Math.atan2(drop, length);
  const run = Math.hypot(length, drop);
  const s = Math.sin(rotY);
  const c = Math.cos(rotY);
  const at = (d) => {
    const y = topY - d * Math.sin(slope);
    const z = d * Math.cos(slope);
    return [origin[0] + z * s, y + 0.03, origin[2] + z * c];
  };
  return [at(0.08), at(run * 0.5), at(run)];
}

/** 牛棚左下前壁滑道，和 assemble 的 chute-pool1 同一组角点偏移。落点散在池面，不排成直阵。 */
function poolSlidePath(world, i) {
  const spec = resolveChute(world.layout, 'pool1');
  const slide = chutePoints(spec.origin, spec.rotY, spec.length, spec.drop, spec.topY);
  const end = slide[slide.length - 1];
  const jx = ((i * 17) % 7) - 3;
  const jz = ((i * 13) % 5) - 2;
  slide.push([end[0] - 0.15 + jx * 0.06, 0.06, end[2] + 0.2 + jz * 0.07]);
  return slide;
}

/**
 * 原片单件飞行。短事件的 flyStart/land 中位，再对照画面：
 * 麦捆拾取约 0.16s、弧高 0.42，t=50 同时在空中 1 件；
 * 麦捆放下 0.22s、弧高 0.70；
 * 奶瓶拾取 0.28s、弧高 0.62，t=61 同时约 5 件；放下 0.22s；滑道 0.42s 贴槽；
 * 钞票拾取 0.12s、普通付款 0.14s、顾客落垫 0.20s，弧高 0.32–0.40。
 * 长跨度事件只把发射时刻铺开，单件不再飞完整段窗口。
 */
const FLIGHT = {
  balePickup: { dur: 0.16, arc: 0.42 },
  baleDrop: { dur: 0.22, arc: 0.7 },
  milkPickup: { dur: 0.28, arc: 0.62 },
  milkDrop: { dur: 0.22, arc: 0.4 },
  milkChute: { dur: 0.42, arc: 0.04 },
  cashPickup: { dur: 0.12, arc: 0.32 },
  cashPay: { dur: 0.14, arc: 0.4 },
  cashSale: { dur: 0.2, arc: 0.1 },
  cashExpand: { dur: 0.3, arc: 0.2 },
};

function flightProfile(ev) {
  const q = ev.quantity;
  const to = String(ev.to || '');
  if (q === 'pools.pool1.milk' && ev.delta > 0) return { ...FLIGHT.milkChute, chute: true };
  if (q.includes('milk')) {
    return to.includes('hero') || to.includes('helper') ? FLIGHT.milkPickup : FLIGHT.milkDrop;
  }
  if (q.includes('cash') || q.includes('hud')) {
    if (to.includes('expand')) return { ...FLIGHT.cashExpand, expand: true };
    if (to.includes('pads')) return FLIGHT.cashPay;
    if (to.includes('hero') || to.includes('helper')) return FLIGHT.cashPickup;
    return FLIGHT.cashSale;
  }
  if (to.includes('hero') || to.includes('helper')) return FLIGHT.balePickup;
  return FLIGHT.baleDrop;
}

function expandFlying(world) {
  let n = 0;
  for (const id of world.flights ?? []) {
    const item = world.itemById.get(id);
    if (item?.type === 'cash' && item.state === 'flying') n += 1;
  }
  return n;
}

/** 背上的堆顶。没有堆时落在肩后，不落在脸上。 */
function carryPoint(world, actorId) {
  const actor = world.actor(actorId);
  if (!actor) return [0, 0.8, 0];
  const facing = actor.facing ?? 0;
  const backX = actor.pos[0] - Math.sin(facing) * 0.26;
  const backZ = actor.pos[1] - Math.cos(facing) * 0.26;
  for (const id of [actor.stacks?.cash, actor.stacks?.milk, actor.stacks?.bale]) {
    const stack = id ? world.stack(id) : null;
    if (!stack?.items?.length) continue;
    const top = stackSlotPos(world, stack, stack.items.length - 1);
    return [top[0], top[1] + 0.04, top[2]];
  }
  return [backX, 0.7, backZ];
}

function flightType(quantity) {
  if (quantity.includes('milk') || quantity.includes('pool')) return 'milk';
  if (quantity.includes('cash') || quantity.includes('hud')) return 'cash';
  return 'bale';
}

function shouldFly(ev) {
  if (ev.flyStartFrame == null || ev.landFrame == null || !ev.delta) return false;
  const q = ev.quantity;
  if (q.startsWith('hero.carry.') && ev.delta > 0) return true;
  if (q === 'helper2.carry.milk' && ev.delta > 0) return true;
  if (q === 'hud.cash') return true;
  if (q === 'troughs.shed1' && ev.delta > 0) return true;
  if (q === 'counters.counter1.milk' && ev.delta > 0) return true;
  if (q === 'pallets.pallet1.wheat' && ev.delta > 0) return true;
  if (q === 'pools.pool1.milk' && ev.delta > 0) return true;
  if (q === 'cashPads.cashPad1' && ev.delta > 0 && String(ev.from).includes('customer')) return true;
  return false;
}

function launchDue(world) {
  if (!world.trackFlown) world.trackFlown = new Map();
  for (const ev of EVENTS) {
    if (!shouldFly(ev)) continue;
    const start = ev.flyStartFrame / 30;
    const end = Math.max(ev.landFrame / 30, start + 1 / 60);
    const n = Math.abs(ev.delta);
    if (world.t + 1e-9 < start) continue;
    const launched = world.trackFlown.get(ev.id) ?? 0;
    if (launched >= n) continue;
    const profile = flightProfile(ev);
    // 扩建垫的拱是背上的那摞。空中同时只留 3 张，多出来的不再补成一条桥。
    if (profile.expand && expandFlying(world) >= 3) {
      world.trackFlown.set(ev.id, n);
      continue;
    }
    const span = end - start;
    const u = Math.min(1, (world.t - start) / span);
    const closed = world.t + 1e-9 >= end;
    let due = closed ? n : Math.min(n, Math.floor(u * n + 1e-9));
    let dropRest = false;
    if (closed && due - launched > 3) {
      due = launched + 3;
      dropRest = true;
    }
    const type = flightType(ev.quantity);
    const from = pointOf(world, ev.from);
    const to = pointOf(world, ev.to);
    let cursor = launched;
    for (let i = launched; i < due; i += 1) {
      if (profile.expand && expandFlying(world) >= 3) {
        dropRest = true;
        break;
      }
      const path = profile.chute ? poolSlidePath(world, i) : null;
      const spawned = spawnFlying(world, {
        type,
        p0: path ? path[0] : from,
        point: path ? path[path.length - 1] : to,
        path,
        consume: true,
        context: type === 'cash' ? 'pay' : 'track',
        dur: profile.dur,
        arc: profile.arc,
      });
      if (!spawned) break;
      cursor = i + 1;
    }
    if (dropRest) cursor = n;
    world.trackFlown.set(ev.id, cursor);
    if (type === 'bale' && due > launched) {
      world.bus.emit(Events.BALE_SPAWN, { t: world.t, context: 'feed' });
    }
  }
}

/** 回放专用。把这一拍的可见数量对齐到轨道。 */
export function applyStateTrack(world) {
  if (world.mode === 'play') return;
  if (world.tick === 0) {
    world.trackFlown = new Map();
    world.trackCounts = null;
  }
  const state = sampleState(world.t);
  world.trackState = state;
  applyHero(world, state.hero);
  applyHelper(world, 'helper1', state.helper1, 0);
  applyHelper(world, 'helper2', state.helper2, state.helper2.carryCount ?? 0);
  applyTroughs(world, state.troughs);
  setStack(world, 'pool:pool1', 'milk', state.pools.pool1.count ?? 0);
  setStack(world, 'counter:counter1:milk', 'milk', state.counters.counter1.count ?? 0);
  setStack(world, 'counter:counter1:cash', 'cash', state.cashPads.cashPad1.total ?? 0);
  setStack(world, 'pallet:pallet1', 'bale', state.pallets.pallet1.count ?? 0);
  applyPads(world, state.pads);
  applyGuide(world, state.guideArrow);
  applyLocks(world, state.zone2);
  applyCustomers(world, state.customers);
  world.flags.chuteActive = Boolean(state.pools.pool1.chuteActive);
  world.flags.chickens = state.zone2.chickensCount ?? 0;
  world.hud = state.hud.cash ?? 0;
  if (state.endcard?.blurStarted || world.t + 1e-9 >= 72.1) {
    world.flags.endcard = true;
    if (world.timeline?.view) {
      world.timeline.view.blurStarted = true;
      world.timeline.view.watermarkFading = true;
    }
  }
  const counts = {
    'hero.cash': world.hud,
    'hero.bale': stackCount(world, world.actor('hero')?.stacks?.bale),
    'hero.milk': stackCount(world, world.actor('hero')?.stacks?.milk),
    'helper2.milk': stackCount(world, world.actor('helper2')?.stacks?.milk),
    pallet1: stackCount(world, 'pallet:pallet1'),
    'shed1.troughBales': stackCount(world, 'trough:trough1_upper') + stackCount(world, 'trough:trough1_lower'),
  };
  const prev = world.trackCounts ?? counts;
  for (const [target, value] of Object.entries(counts)) {
    logDelta(world, target, value - (prev[target] ?? 0));
  }
  world.trackCounts = counts;
  launchDue(world);
}

function padView(pad) {
  if (!pad) return null;
  let state = 'active';
  if (pad.state === 'hidden') state = 'hidden';
  else if (pad.state === 'done') state = 'completed';
  else if (pad.paid > 0 && pad.paid < pad.cost) state = 'paying';
  return {
    state,
    displayNumber: pad.display,
    paid: pad.paid,
    cost: pad.cost,
    progress: pad.cost ? Math.round((pad.paid / pad.cost) * 100) / 100 : 0,
  };
}

/** 从模拟里读出和快照同形的一份状态。麦田不读，那一块另有轨道。 */
export function observeReplay(world) {
  const hero = world.actor('hero');
  const h1 = world.actor('helper1');
  const h2 = world.actor('helper2');
  const bale = stackCount(world, hero?.stacks?.bale);
  const milk = stackCount(world, hero?.stacks?.milk);
  const cash = stackCount(world, hero?.stacks?.cash);
  let carryType = 'none';
  let carryCount = 0;
  let carryCols = 0;
  if (bale > 0) {
    carryType = 'wheat';
    carryCount = bale;
    carryCols = 1;
  } else if (milk > 0) {
    carryType = 'milk';
    carryCount = milk;
    carryCols = 2;
  } else if (cash > 0) {
    carryType = 'cash';
    carryCount = cash;
    carryCols = 1;
  }
  const left = stackCount(world, 'trough:trough1_upper');
  const right = stackCount(world, 'trough:trough1_lower');
  const pool = stackCount(world, 'pool:pool1');
  const counter = stackCount(world, 'counter:counter1:milk');
  const ground = stackCount(world, 'counter:counter1:cash');
  const pallet = stackCount(world, 'pallet:pallet1');
  const h2milk = stackCount(world, h2?.stacks?.milk);
  const visible = (world.customers ?? []).filter((record) => record.queueId && !record.follow && record.state !== 'leaving').length;
  const head = (world.customers ?? []).find((record) => record.queueId && record.trackBubble && record.trackBubble !== 'none');
  return {
    hud: { cash: world.hud },
    hero: {
      carryType,
      carryCount,
      carryCols,
      tool: hero?.tool ?? 'scythe3',
      mowerDeployed: Boolean(hero?.toolDeployed || hero?.tool === 'mower4'),
    },
    helper1: {
      spawned: Boolean(h1 && !h1.trackHidden),
      carryCount: 0,
      tool: h1?.tool ?? 'none',
      mowerDeployed: Boolean(h1?.tool === 'mower4'),
    },
    helper2: {
      spawned: Boolean(h2 && !h2.trackHidden),
      carryCount: h2milk,
      carryCols: h2milk > 0 ? 2 : 0,
      mode: h2?.trackMode ?? (h2 ? 'sell' : 'unspawned'),
    },
    troughs: { shed1Left: left, shed1Right: right, shed1Total: left + right },
    pools: { pool1: { count: pool, chuteActive: Boolean(world.flags?.chuteActive) } },
    counters: { counter1: { count: counter, layers: counter > 0 ? Math.ceil(counter / 4) : 0 } },
    cashPads: { cashPad1: { total: ground, slots: slotsOf(ground), layers: ground > 0 ? Math.max(...slotsOf(ground)) : 0 } },
    pallets: { pallet1: { count: pallet, layers: pallet > 0 ? Math.ceil(pallet / 8) : 0 } },
    customers: {
      queue1: { visibleCount: visible, activeBubble: head?.trackBubble ?? 'none' },
    },
    pads: {
      hire1: padView(padOf(world, 'hire1')),
      hire2: padView(padOf(world, 'hire2')),
      tool: padView(padOf(world, 'tool')),
      expand: padView(padOf(world, 'expand')),
    },
    guideArrow: {
      visible: Boolean(world.flags?.guide),
      target: world.flags?.guide ?? 'none',
    },
    zone2: {
      unlocked: Boolean(world.flags?.expanded),
      chickensCount: world.flags?.chickens ?? 0,
    },
  };
}

const SKIP_PAD_STATE = new Set(['paying_batch1', 'paying_batch2', 'partial_75', 'active_tier2', 'active']);

function samePadState(actual, expected) {
  if (actual === expected) return true;
  if (expected === 'completed') return actual === 'completed' || actual === 'done';
  if (expected === 'hidden') return actual === 'hidden';
  if (SKIP_PAD_STATE.has(expected)) return actual === 'paying' || actual === 'idle' || actual === 'active';
  return false;
}

/** 逐字段比对。麦田字段跳过。返回不等的路径。 */
export function diffSnapshot(world, snap) {
  const actual = observeReplay(world);
  const bad = [];
  const push = (path, a, b) => bad.push(`${path} actual=${JSON.stringify(a)} expect=${JSON.stringify(b)}`);
  if (actual.hud.cash !== snap.hud.cash) push('hud.cash', actual.hud.cash, snap.hud.cash);
  for (const key of ['carryType', 'carryCount', 'carryCols', 'tool']) {
    if (actual.hero[key] !== snap.hero[key]) push(`hero.${key}`, actual.hero[key], snap.hero[key]);
  }
  if (Boolean(actual.hero.mowerDeployed) !== Boolean(snap.hero.mowerDeployed)) {
    push('hero.mowerDeployed', actual.hero.mowerDeployed, snap.hero.mowerDeployed);
  }
  if (actual.helper1.spawned !== snap.helper1.spawned) push('helper1.spawned', actual.helper1.spawned, snap.helper1.spawned);
  if (snap.helper1.spawned) {
    if (actual.helper1.tool !== snap.helper1.tool) push('helper1.tool', actual.helper1.tool, snap.helper1.tool);
    if (Boolean(actual.helper1.mowerDeployed) !== Boolean(snap.helper1.mowerDeployed)) {
      push('helper1.mowerDeployed', actual.helper1.mowerDeployed, snap.helper1.mowerDeployed);
    }
  }
  if (actual.helper2.spawned !== snap.helper2.spawned) push('helper2.spawned', actual.helper2.spawned, snap.helper2.spawned);
  if (snap.helper2.spawned) {
    if (actual.helper2.carryCount !== snap.helper2.carryCount) push('helper2.carryCount', actual.helper2.carryCount, snap.helper2.carryCount);
    if (actual.helper2.mode !== snap.helper2.mode) push('helper2.mode', actual.helper2.mode, snap.helper2.mode);
  }
  for (const key of ['shed1Left', 'shed1Right', 'shed1Total']) {
    if (actual.troughs[key] !== snap.troughs[key]) push(`troughs.${key}`, actual.troughs[key], snap.troughs[key]);
  }
  if (actual.pools.pool1.count !== snap.pools.pool1.count) push('pool1.count', actual.pools.pool1.count, snap.pools.pool1.count);
  if (Boolean(actual.pools.pool1.chuteActive) !== Boolean(snap.pools.pool1.chuteActive)) {
    push('pool1.chuteActive', actual.pools.pool1.chuteActive, snap.pools.pool1.chuteActive);
  }
  if (actual.counters.counter1.count !== snap.counters.counter1.count) {
    push('counter1.count', actual.counters.counter1.count, snap.counters.counter1.count);
  }
  if (actual.counters.counter1.layers !== snap.counters.counter1.layers) {
    push('counter1.layers', actual.counters.counter1.layers, snap.counters.counter1.layers);
  }
  if (actual.cashPads.cashPad1.total !== snap.cashPads.cashPad1.total) {
    push('cashPad1.total', actual.cashPads.cashPad1.total, snap.cashPads.cashPad1.total);
  }
  if (actual.cashPads.cashPad1.slots.join(',') !== snap.cashPads.cashPad1.slots.join(',')) {
    push('cashPad1.slots', actual.cashPads.cashPad1.slots, snap.cashPads.cashPad1.slots);
  }
  if (actual.pallets.pallet1.count !== snap.pallets.pallet1.count) {
    push('pallet1.count', actual.pallets.pallet1.count, snap.pallets.pallet1.count);
  }
  if (actual.customers.queue1.visibleCount !== snap.customers.queue1.visibleCount) {
    push('queue1.visible', actual.customers.queue1.visibleCount, snap.customers.queue1.visibleCount);
  }
  if (actual.customers.queue1.activeBubble !== snap.customers.queue1.activeBubble) {
    push('queue1.bubble', actual.customers.queue1.activeBubble, snap.customers.queue1.activeBubble);
  }
  for (const id of ['hire1', 'hire2', 'tool', 'expand']) {
    const got = actual.pads[id];
    const want = snap.pads[id];
    if (!got || !want) continue;
    if (got.displayNumber !== want.displayNumber) push(`${id}.display`, got.displayNumber, want.displayNumber);
    if (got.paid !== want.paid) push(`${id}.paid`, got.paid, want.paid);
    if (!samePadState(got.state, want.state)) push(`${id}.state`, got.state, want.state);
    if (Math.abs(got.progress - want.progress) > 0.02) push(`${id}.progress`, got.progress, want.progress);
  }
  const guide = snap.guideArrow.target === 'none' || !snap.guideArrow.visible ? 'none' : snap.guideArrow.target;
  const gotGuide = actual.guideArrow.visible ? actual.guideArrow.target : 'none';
  if (gotGuide !== guide) push('guideArrow', gotGuide, guide);
  if (actual.zone2.unlocked !== snap.zone2.unlocked) push('zone2.unlocked', actual.zone2.unlocked, snap.zone2.unlocked);
  if (actual.zone2.chickensCount !== snap.zone2.chickensCount) {
    push('zone2.chickens', actual.zone2.chickensCount, snap.zone2.chickensCount);
  }
  return bad;
}
