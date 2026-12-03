/**
 * OWNER: WP12。用测量轨迹把 checkpoints.json 的 103 条对到模拟状态上。
 * 两次 seek 的哈希必须相同。离散事件如果离检查点超过 1 帧，单独列出来。
 */
import { pathToFileURL } from 'node:url';
import { END_TICK } from '../src/config/units.js';
import { containsShape, pointInPoly } from '../src/sim/geom.js';
import { stackCount } from '../src/sim/stacks.js';
import { createWorld } from '../src/sim/world.js';
import { replayTracks } from '../src/timeline/loaders.js';
import { diffSnapshot } from '../src/timeline/stateTrack.js';
import stateTracks from '../src/timeline/data/state-tracks.json' with { type: 'json' };
import cameraTrack from '../src/timeline/data/camera-track.json' with { type: 'json' };
import checkpoints from '../src/timeline/data/checkpoints.json' with { type: 'json' };
import heroTrack from '../src/timeline/data/hero-track.json' with { type: 'json' };

const FRAME = 1 / 30;

function quirkText(paid, cost) {
  if (paid <= 0) return cost;
  if (paid >= cost) return 0;
  if (paid < 75) {
    const seq = [100, 99, 92, 85, 77, 75];
    const idx = Math.min(seq.length - 1, Math.floor((paid / 75) * (seq.length - 1)));
    return seq[idx];
  }
  const seq = [75, 54, 32, 11, 0];
  const idx = Math.min(seq.length - 1, Math.floor(((paid - 75) / 25) * (seq.length - 1)));
  return seq[idx];
}

function sameArray(actual, expected) {
  if (!Array.isArray(actual) || actual.length !== expected.length) return false;
  const a = [...actual].sort();
  const b = [...expected].sort();
  return a.every((value, i) => value === b[i]);
}

function close(actual, expected, tol) {
  if (typeof expected === 'number') return typeof actual === 'number' && Math.abs(actual - expected) <= tol + 1e-6;
  if (typeof expected === 'string' || typeof expected === 'boolean') return actual === expected;
  if (expected == null) return actual == null;
  if (Array.isArray(expected)) return sameArray(actual, expected);
  return false;
}

function stackOf(world, id) {
  return id ? stackCount(world, id) : 0;
}

function troughBales(world, stationId) {
  const station = world.stations.find((item) => item.id === stationId);
  let n = 0;
  for (const trough of station?.troughs ?? []) n += stackOf(world, `trough:${trough.id}`);
  return n;
}

function modeAt(keys, t) {
  let mode = null;
  for (const key of keys ?? []) {
    if (key.t <= t + 1e-9) mode = key.mode;
    else break;
  }
  return mode;
}

function regrowing(world) {
  for (const field of world.fields) {
    for (let i = 0; i < field.cutT.length; i += 1) {
      const cut = field.cutT[i];
      if (cut < 0) continue;
      const g = field.regrow > 0 ? (world.t - cut) / field.regrow : 1;
      if (g > 0 && g < 1) return true;
    }
  }
  return false;
}

function cowsEating(world) {
  const shed = world.stations.find((item) => item.type === 'cowshed' && world.stationOpen(item.id));
  if (!shed) return 0;
  const eaten = Object.keys(world.eatNext ?? {}).some((key) => key.startsWith(`${shed.id}:`));
  return eaten ? (shed.animalCount ?? 0) : 0;
}

function gridLabel(layout) {
  if (!layout) return null;
  if (layout.kind === 'grid' && layout.nx && layout.nz) return `${layout.nx}x${layout.nz}`;
  if (layout.kind === 'columns' && layout.cols) return layout.cols;
  return null;
}

function observe(world) {
  const hero = world.actor('hero');
  const helper1 = world.actor('helper1');
  const helper2 = world.actor('helper2');
  const view = world.timeline?.view ?? {};
  const expand = world.pads.find((pad) => pad.icon === 'expand');
  const tool = world.pads.find((pad) => pad.icon === 'tool');
  const pool = world.stations.find((item) => item.type === 'pool' && world.stationOpen(item.id));
  const sell = world.zones.find((zone) => zone.kind === 'sell' && world.stationOpen(zone.stationId));
  const coopDef = (world.layout.stations ?? []).find((item) => item.type === 'coop');
  const coopOpen = Boolean(coopDef && world.stationOpen(coopDef.id));
  const paying = (world.payJobs ?? []).find((job) => !job.done && world.t + 1e-9 >= job.t0);
  const milkStack = world.stack(hero?.stacks?.milk);
  const counterMilk = world.stack('counter:counter1:milk');
  const pallet = world.props.find((prop) => prop.type === 'pallet' && prop.id === 'pallet1')
    ?? world.props.find((prop) => prop.type === 'pallet');
  const sink = world.layout.expansion?.sinkFences ?? [];
  const sunk = new Set(world.flags.sunkFences ?? []);
  const quota = world.quotas?.production;
  let milkFlying = false;
  let baleFlying = false;
  for (const item of world.items) {
    if (item.state !== 'flying') continue;
    if (item.type === 'milk') milkFlying = true;
    if (item.type === 'bale') baleFlying = true;
  }
  const helper2Mode = modeAt(world.helperKeys?.helper2, world.t);
  const paid = expand?.paid ?? 0;
  const cost = expand?.cost ?? 0;
  return {
    hud: world.hud,
    watermark: world.flags.watermark,
    guideArrow: world.flags.guide ?? null,
    tool: hero?.tool ?? null,
    heroBales: stackOf(world, hero?.stacks?.bale),
    heroCash: stackOf(world, hero?.stacks?.cash),
    helper1Tool: helper1?.tool ?? null,
    helper1Mower4: helper1?.tool === 'mower4',
    heroAndHelper1Visible: Boolean(hero && helper1),
    wheatRegrowing: regrowing(world),
    pads: world.pads.filter((pad) => pad.state !== 'hidden' && pad.state !== 'done').map((pad) => pad.id),
    padValue: tool?.display ?? null,
    padId: paying?.padId ?? (expand && expand.paid > 0 ? expand.id : null),
    padProgress: cost > 0 ? paid / cost : 0,
    padLogicalRemaining: Math.max(0, cost - paid),
    padQuirkText: quirkText(paid, cost),
    heroInPool: Boolean(hero && pool?.polygon && pointInPoly(hero.pos[0], hero.pos[1], pool.polygon)),
    sell1Active: Boolean(hero && sell && containsShape(sell.shape, hero.pos[0], hero.pos[1])),
    columns: gridLabel(milkStack?.layout),
    counterColumns: gridLabel(counterMilk?.layout),
    queueVisible: view.queueVisible ?? world.customers.filter((c) => c.queueId && c.state !== 'leaving').length,
    queueCount: view.queueCount ?? world.customers.filter((c) => c.queueId && c.state !== 'leaving').length,
    bubble: view.bubble ?? null,
    cash1Present: stackOf(world, 'counter:counter1:cash') > 0,
    pallet1Full: stackOf(world, pallet ? `pallet:${pallet.id}` : null),
    cowsEating: cowsEating(world),
    helper2InPool: helper2Mode === 'collect' || Boolean(
      helper2 && pool?.polygon && pointInPoly(helper2.pos[0], helper2.pos[1], pool.polygon),
    ),
    helper2MilkColumns: gridLabel(world.stack(helper2?.stacks?.milk)?.layout),
    pool1MilkFlowing: milkFlying || Boolean(quota && world.t + 1e-9 >= quota.t0 && world.t < quota.until - 1e-9),
    balesArcing: view.balesArcing || baleFlying,
    counter2Visible: world.stationOpen('counter2'),
    pool2Visible: world.stationOpen('pool2'),
    yardSEGone: sink.length > 0 && sink.every((id) => sunk.has(id)),
    chickens: coopOpen ? (coopDef.animalCount ?? 0) : 0,
    coopGrid: coopOpen && Array.isArray(coopDef.animalGrid) ? coopDef.animalGrid.join('x') : null,
    pallet2Visible: world.propOpen('pallet2'),
    cratesSE: world.props.filter((prop) => prop.type === 'crate' && String(prop.id).includes('_se') && world.propOpen(prop.id)).length,
    heroRing: view.heroRing,
    snowVisible: view.snowVisible,
    purpleCyanTrail: view.purpleCyanTrail,
    highArcFeed: view.highArcFeed,
    rainbowCashArch: view.rainbowCashArch,
    iceCurtainRising: view.iceCurtainRising,
    iceCurtainVisible: view.iceCurtainVisible,
    yardSESinking: view.yardSESinking,
    blurStarted: view.blurStarted,
    watermarkFading: view.watermarkFading,
    logo: view.logo,
    badges: view.badges,
    cta: view.cta,
    cards: view.cards,
    centerCard: view.centerCard,
    theme: view.theme,
    audioFaded: view.audioFaded,
    milkTowerExceedsTop: view.milkTowerExceedsTop,
    counterMilkTall: view.counterMilkTall,
    heroPickingPallet1: view.heroPickingPallet1,
  };
}

function countOf(world, target) {
  if (target.endsWith('.troughBales')) return troughBales(world, target.slice(0, -'.troughBales'.length));
  const hero = world.actor('hero');
  const helper2 = world.actor('helper2');
  if (target === 'hero.bale') return stackOf(world, hero?.stacks?.bale);
  if (target === 'hero.milk') return stackOf(world, hero?.stacks?.milk);
  if (target === 'hero.cash') return stackOf(world, hero?.stacks?.cash);
  if (target === 'helper2.milk') return stackOf(world, helper2?.stacks?.milk);
  return null;
}

function eventMatches(entry, item) {
  const name = entry.name;
  const payload = entry.payload ?? {};
  const target = item.target;
  if (target.startsWith('guide:')) {
    if (name !== 'guide:target') return false;
    const want = target.slice('guide:'.length);
    return want === 'none' ? payload.targetId == null : payload.targetId === want;
  }
  if (target === 'watermark:left') return name === 'watermark:side' && payload.side === 'left';
  if (target === 'watermark:right') return name === 'watermark:side' && payload.side === 'right';
  if (target === 'watermark:hidden') return name === 'watermark:side' && payload.side === 'none';
  if (target === 'watermark:swapToRightStart') return name === 'watermark:swap' && payload.phase === 'crossfade_R';
  if (target === 'watermark:swapToLeftStart') return name === 'watermark:swap' && payload.phase === 'crossfade_L';
  if (target === 'sale:counter1') {
    return name === 'sale' && payload.stationId === 'counter1' && payload.amount === item.expect;
  }
  if (target === 'hire:helper1' || target === 'hire:helper2') {
    return name === 'hire' && payload.actorId === (target.endsWith('helper2') ? 'helper2' : 'helper1');
  }
  if (target === 'tool.upgrade:mower4') return name === 'tool:upgrade' && payload.kind === 'mower4';
  if (target === 'expansion:sinkAndCurtain') return name === 'expansion:unlock';
  if (target === 'endcard:blurStart') return name === 'endcard:start' || name === 'endcard:blurStart';
  return name === target;
}

function eventTime(entry) {
  const payload = entry.payload ?? {};
  return payload.t ?? payload.t0 ?? null;
}

function checkEvent(world, item) {
  let best = null;
  for (const entry of world.bus.log) {
    if (!eventMatches(entry, item)) continue;
    const t = eventTime(entry);
    if (t == null) continue;
    const dt = Math.abs(t - item.t);
    if (!best || dt < best.dt) best = { dt, t };
  }
  return best;
}

function checkItem(world, item) {
  const tol = item.tol ?? 0;
  if (item.kind === 'hud') {
    const actual = world.hud;
    return close(actual, item.expect, tol) ? null : { actual, expect: item.expect };
  }
  if (item.kind === 'count') {
    const actual = countOf(world, item.target);
    return close(actual, item.expect, tol) ? null : { actual, expect: item.expect };
  }
  if (item.kind === 'event') {
    const hit = checkEvent(world, item);
    if (!hit || hit.dt > tol + 1e-9) {
      return { actual: hit ? `t=${hit.t}` : 'missing', expect: item.expect, dt: hit?.dt ?? null };
    }
    if (item.expect && typeof item.expect === 'object') {
      const state = observe(world);
      const bad = {};
      for (const [key, value] of Object.entries(item.expect)) {
        if (!close(state[key], value, tol >= 1 ? tol : 0)) bad[key] = state[key];
      }
      if (Object.keys(bad).length) return { actual: bad, expect: item.expect, dt: hit.dt };
    }
    return { dt: hit.dt, ok: true };
  }
  const state = observe(world);
  const bad = {};
  for (const [key, value] of Object.entries(item.expect ?? {})) {
    const fieldTol = typeof value === 'number' ? tol : 0;
    if (!close(state[key], value, fieldTol)) bad[key] = state[key];
  }
  return Object.keys(bad).length ? { actual: bad, expect: item.expect } : null;
}

export function evaluate(world, items = checkpoints.items) {
  const failures = [];
  const frameMisses = [];
  const byTick = new Map();
  for (const item of items) {
    const tick = Math.round(item.t * 60);
    if (!byTick.has(tick)) byTick.set(tick, []);
    byTick.get(tick).push(item);
  }
  const take = () => {
    const due = byTick.get(world.tick);
    if (!due) return;
    for (const item of due) {
      const result = checkItem(world, item);
      if (item.kind === 'event') {
        const hit = checkEvent(world, item);
        if (hit && hit.dt > FRAME + 1e-9) {
          frameMisses.push({ id: item.id, t: item.t, eventT: hit.t, dt: hit.dt });
        }
      }
      if (result && !result.ok) failures.push({ id: item.id, t: item.t, kind: item.kind, target: item.target, ...result });
    }
  };
  const jumps = [];
  const snapshotMisses = [];
  let snapAt = 0;
  const checkSnapshots = () => {
    while (snapAt < stateTracks.snapshots.length && stateTracks.snapshots[snapAt].t <= world.t + 1e-9) {
      const snap = stateTracks.snapshots[snapAt];
      const bad = diffSnapshot(world, snap);
      if (bad.length) snapshotMisses.push({ t: snap.t, bad });
      snapAt += 1;
    }
  };
  let prev = towerSnapshot(world);
  let prevTick = world.tick;
  const sampleFrame = () => {
    if (world.tick % 2 !== 0) return;
    const now = towerSnapshot(world);
    const log = world.timeline?.stepLog ?? [];
    const fixes = world.timeline?.corrections ?? [];
    for (const [target, value] of Object.entries(now)) {
      const delta = value - (prev[target] ?? 0);
      let scripted = 0;
      for (const step of log) {
        if (step.target !== target || step.tick <= prevTick || step.tick > world.tick) continue;
        scripted += step.delta;
      }
      let fixed = 0;
      for (const fix of fixes) {
        if (fix.target !== target) continue;
        if (fix.tick > prevTick && fix.tick <= world.tick) fixed += fix.delta;
      }
      if (delta !== scripted + fixed) {
        jumps.push({ t: Number(world.t.toFixed(4)), target, delta, scripted, fixed });
      }
    }
    prev = now;
    prevTick = world.tick;
  };
  take();
  sampleFrame();
  checkSnapshots();
  while (world.tick < END_TICK) {
    world.step();
    take();
    sampleFrame();
    checkSnapshots();
  }
  const corrections = world.timeline?.corrections ?? [];
  return { failures, frameMisses, snapshotMisses, corrections, jumps, tick: world.tick, hash: world.hash() };
}

function towerSnapshot(world) {
  const hero = world.actor('hero');
  const helper2 = world.actor('helper2');
  const shed = world.stations.find((item) => item.type === 'cowshed');
  let trough = 0;
  for (const item of shed?.troughs ?? []) trough += stackOf(world, `trough:${item.id}`);
  return {
    'hero.cash': world.hud,
    'hero.bale': stackOf(world, hero?.stacks?.bale),
    'hero.milk': stackOf(world, hero?.stacks?.milk),
    'helper2.milk': stackOf(world, helper2?.stacks?.milk),
    pallet1: stackOf(world, 'pallet:pallet1'),
    [`${shed?.id ?? 'shed1'}.troughBales`]: trough,
  };
}

function main() {
  const tracks = replayTracks(cameraTrack, heroTrack);
  const a = createWorld({ tracks, padQuirk: true });
  const report = evaluate(a);
  const b = createWorld({ tracks, padQuirk: true });
  b.seek(77.667);
  const problems = [];
  if (a.tick !== END_TICK || b.tick !== END_TICK) problems.push(`tick ${a.tick}/${b.tick} !== ${END_TICK}`);
  if (a.hash() !== b.hash()) problems.push(`hash diverged ${a.hash()} ${b.hash()}`);
  const big = report.corrections.filter((item) => Math.abs(item.delta) > 1);
  if (big.length || report.jumps.length) {
    for (const item of big) problems.push(`correction t=${item.t} ${item.target} delta=${item.delta}`);
    for (const item of report.jumps) {
      problems.push(`jump t=${item.t} ${item.target} delta=${item.delta} scripted=${item.scripted} fixed=${item.fixed}`);
    }
  }
  if (report.snapshotMisses?.length) {
    for (const miss of report.snapshotMisses) {
      problems.push(`snapshot t=${miss.t} ${miss.bad.slice(0, 8).join('; ')}`);
    }
  }
  if (report.failures.length) {
    for (const fail of report.failures) {
      problems.push(`${fail.id} t=${fail.t} ${fail.target} expect=${JSON.stringify(fail.expect)} actual=${JSON.stringify(fail.actual)}`);
    }
  }
  if (problems.length) {
    console.error(`validate ${checkpoints.items.length - report.failures.length}/${checkpoints.items.length}`);
    for (const line of problems) console.error(line);
    if (report.frameMisses.length) {
      console.error('frame misses:');
      for (const miss of report.frameMisses) {
        console.error(`  ${miss.id} checkpoint=${miss.t} event=${miss.eventT} dt=${miss.dt.toFixed(4)}`);
      }
    }
    process.exit(1);
  }
  const misses = report.frameMisses.length
    ? report.frameMisses.map((miss) => `${miss.id}:${miss.dt.toFixed(3)}s`).join(' ')
    : 'none';
  const listed = report.corrections.length
    ? report.corrections.map((item) => `${item.t}:${item.target}:${item.delta}`).join(' ')
    : '0';
  console.log(`validate ok ${checkpoints.items.length}/${checkpoints.items.length} tick=${a.tick} t=${a.t.toFixed(6)} hash=${a.hash()} frameMisses=${misses} corrections=${listed} jumps=${report.jumps.length}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
