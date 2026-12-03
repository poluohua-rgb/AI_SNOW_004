import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { GAMEPLAY } from '../../src/config/gameplay.js';
import { END_TICK } from '../../src/config/units.js';
import cameraTrack from '../../src/timeline/data/camera-track.json' with { type: 'json' };
import heroTrack from '../../src/timeline/data/hero-track.json' with { type: 'json' };
import { distToPolyline, pointOnPad } from '../../src/sim/geom.js';
import { addStacked, countItems, stackCount } from '../../src/sim/stacks.js';
import { launchFromStack } from '../../src/sim/transfers.js';
import { cellXZ, growthOf } from '../../src/sim/wheat.js';
import { createWorld } from '../../src/sim/world.js';

function place(actor, x, z) {
  actor.pos[0] = x;
  actor.pos[1] = z;
  actor.vel[0] = 0;
  actor.vel[1] = 0;
}

const CLK_TCK = 100;

/**
 * 主线程已经跑过的毫秒。墙钟会把等 CPU 的时间算进去（负载高时一次 seek 量到 522 ms），
 * 进程的 cpuUsage 又把 V8 后台线程算进去。/proc 里主线程自己的 utime+stime 两边都不含。
 */
function mainThreadCpuMs() {
  const rest = readFileSync(`/proc/self/task/${process.pid}/stat`, 'utf8').split(')')[1].trim().split(/\s+/);
  return (Number(rest[11]) + Number(rest[12])) * (1000 / CLK_TCK);
}

function stepUntil(world, pred, max, label) {
  let steps = 0;
  while (!pred() && steps < max) {
    world.step();
    steps += 1;
  }
  assert.ok(pred(), `${label} after ${steps} ticks at t=${world.t.toFixed(2)}`);
}

describe('simulation economy', { concurrency: false }, () => {
  test('pads, zones, and queue paths come from layout fields', () => {
    const world = createWorld();
    const byId = Object.fromEntries(world.layout.pads.map((pad) => [pad.id, pad]));
    assert.equal(byId.hire1.cost, 20);
    assert.equal(byId.hire2.cost, 25);
    assert.equal(byId.tool.cost, 20);
    assert.equal(byId.tool.nextCost, 30);
    assert.equal(byId.expand.cost, 100);
    for (const pad of world.pads) {
      assert.equal(pad.cost, byId[pad.id].cost);
      assert.equal(pad.pos[0], byId[pad.id].pos[0]);
      assert.equal(pad.pos[1], byId[pad.id].pos[1]);
      assert.equal(pointOnPad(pad, pad.pos[0], pad.pos[1]), true);
      assert.equal(pointOnPad(pad, pad.pos[0] + pad.size[0], pad.pos[1]), false);
    }

    const customer = world.customers[0];
    const body = world.actor(customer.actorId);
    const queue = world.layout.queues.find((item) => item.id === customer.queueId);
    assert.ok(distToPolyline(body.pos[0], body.pos[1], queue.polyline) < 1e-6);

    const zone = world.zones.find((item) => item.kind === 'feed' && world.stationOpen(item.stationId));
    assert.ok(zone?.shape?.center);
    const hero = world.actor('hero');
    hero.controller = 'input';
    place(hero, zone.shape.center[0], zone.shape.center[1]);
    world.step();
    assert.ok(zone.occupants.includes('hero'));
  });

  test('a flight reserves the landing slot until it arrives', () => {
    const world = createWorld({ mode: 'play' });
    const hero = world.actor('hero');
    addStacked(world, hero.stacks.bale, 'bale', 3);
    const pallet = world.stacks.find((stack) => stack.propId && world.propOpen(stack.propId));
    assert.ok(pallet);
    for (let i = 0; i < 3; i += 1) {
      assert.ok(launchFromStack(world, hero.stacks.bale, { toId: pallet.id, context: 'pickup' }));
    }
    assert.equal(pallet.reserved, 3);
    assert.equal(stackCount(world, hero.stacks.bale), 0);
    let guard = 0;
    while (world.flights.length > 0 && guard < 80) {
      world.step();
      guard += 1;
    }
    assert.equal(world.flights.length, 0);
    assert.equal(pallet.items.length, 3);
    assert.equal(pallet.reserved, 0);
    const slots = pallet.items.map((id) => world.itemById.get(id).slot);
    assert.equal(new Set(slots).size, 3);
  });

  test('harvest quota ends on exactly N bales', () => {
    const script = {
      meta: { duration: 4, seed: 4004, fps: 30 },
      events: [{ t: 0, type: 'harvest.quota', actor: 'hero', until: 2, bales: 4 }],
    };
    const world = createWorld({ script });
    for (let i = 0; i < 120; i += 1) world.step();
    assert.equal(countItems(world, 'bale'), 4);
    assert.equal(world.t, 2);
  });

  test('production quota ends on exactly N bottles', () => {
    const script = {
      meta: { duration: 4, seed: 4004, fps: 30 },
      events: [{ t: 0, type: 'production.quota', until: 2, milk: 28 }],
    };
    const world = createWorld({ script });
    for (let i = 0; i < 120; i += 1) world.step();
    assert.equal(countItems(world, 'milk'), 28);
  });

  test('play mode sells one customer per cadence and pays orderPay', () => {
    const world = createWorld({ mode: 'play' });
    const sell = world.zones.find((zone) => zone.kind === 'sell' && world.stationOpen(zone.stationId));
    const hero = world.actor('hero');
    place(hero, sell.shape.center[0], sell.shape.center[1]);
    addStacked(world, `counter:${sell.stationId}:milk`, 'milk', world.orderMilk * 3);
    for (let i = 0; i < 200; i += 1) world.step();
    const sales = world.bus.log.filter((event) => event.name === 'sale');
    assert.equal(sales.length, 3);
    assert.equal(sales[0].payload.amount, world.orderPay);
    const gap = sales[1].payload.t - sales[0].payload.t;
    assert.ok(Math.abs(gap - world.saleInterval) <= 1 / world.hz + 1e-9);
    assert.equal(countItems(world, 'cash'), world.orderPay * 3);
    assert.equal(stackCount(world, `counter:${sell.stationId}:milk`), 0);
  });

  test('pad.pay easeInOut spends the stack monotonically down to zero', () => {
    const hire = createWorld().pads.find((pad) => pad.icon === 'hire');
    const script = {
      meta: { duration: 4, seed: 4004, fps: 30 },
      events: [
        { t: 0, type: 'pad.spawn', pads: [hire.id] },
        {
          t: 1,
          until: 2,
          type: 'pad.pay',
          pad: hire.id,
          actor: 'hero',
          count: hire.cost,
          curve: 'easeInOut',
        },
      ],
    };
    const world = createWorld({ script });
    addStacked(world, world.actor('hero').stacks.cash, 'cash', hire.cost);
    const hud = [];
    let midPaid = null;
    for (let i = 0; i < 120; i += 1) {
      world.step();
      if (world.tick === 90) midPaid = world.pads.find((pad) => pad.id === hire.id).paid;
      if (world.tick >= 60) hud.push(world.hud);
    }
    const pad = world.pads.find((item) => item.id === hire.id);
    assert.equal(midPaid, Math.floor(hire.cost * 0.5));
    assert.equal(pad.paid, hire.cost);
    assert.equal(world.hud, 0);
    assert.equal(pad.state, 'done');
    assert.ok(world.actor('helper1'));
    for (let i = 1; i < hud.length; i += 1) assert.ok(hud[i] <= hud[i - 1]);
  });

  test('padQuirk shows the filmed expand countdown instead of the remainder', () => {
    const expand = createWorld().pads.find((pad) => pad.icon === 'expand');
    assert.equal(expand.cost, 100);
    const script = {
      meta: { duration: 4, seed: 4004, fps: 30 },
      events: [
        { t: 0, type: 'pad.spawn', pads: [expand.id] },
        {
          t: 1,
          until: 2,
          type: 'pad.pay',
          pad: expand.id,
          actor: 'hero',
          count: 75,
          curve: 'linear',
        },
      ],
    };
    const quirk = createWorld({ script, padQuirk: true });
    addStacked(quirk, quirk.actor('hero').stacks.cash, 'cash', 75);
    for (let i = 0; i < 120; i += 1) quirk.step();
    const quirkPad = quirk.pads.find((pad) => pad.id === expand.id);
    assert.equal(quirkPad.paid, 75);
    assert.equal(quirkPad.display, 75);

    const plain = createWorld({ script });
    addStacked(plain, plain.actor('hero').stacks.cash, 'cash', 75);
    for (let i = 0; i < 120; i += 1) plain.step();
    const plainPad = plain.pads.find((pad) => pad.id === expand.id);
    assert.equal(plainPad.paid, 75);
    assert.equal(plainPad.display, 25);
  });

  test('cut wheat regrows', () => {
    const world = createWorld({ mode: 'play' });
    const hero = world.actor('hero');
    hero.tool = 'scythe3';
    hero.toolDeployed = true;
    const field = world.fields[0];
    let index = -1;
    for (let i = 0; i < field.polygonMask.length; i += 1) {
      if (field.polygonMask[i]) {
        index = i;
        break;
      }
    }
    assert.ok(index >= 0);
    const [x, z] = cellXZ(field, index);
    place(hero, x, z);
    world.step();
    assert.ok(field.cutT[index] >= 0);
    place(hero, field.minX - field.step * 3, field.minZ - field.step * 3);
    hero.tool = 'none';
    hero.toolDeployed = false;
    const ticks = Math.ceil(GAMEPLAY.regrowSec * world.hz);
    for (let i = 0; i < ticks; i += 1) world.step();
    assert.ok(growthOf(field, index, world.t) > 0.99);
  });

  test('play mode runs harvest, sell, hire, upgrade, expansion, then the end card', { timeout: 60_000 }, () => {
    const world = createWorld({ mode: 'play' });
    const hero = world.actor('hero');
    const hires = world.pads.filter((pad) => pad.icon === 'hire');
    const tool = world.pads.find((pad) => pad.icon === 'tool');
    const expand = world.pads.find((pad) => pad.icon === 'expand');
    const need = hires.reduce((sum, pad) => sum + pad.cost, 0) + tool.cost + expand.cost;
    const sales = Math.ceil(need / world.orderPay);
    const bales = Math.ceil((sales * world.orderMilk) / GAMEPLAY.milkPerBale) + 4;
    const field = world.fields[0];
    hero.tool = 'scythe3';
    hero.toolDeployed = true;
    let cursor = 0;
    let guard = 0;
    while (countItems(world, 'bale') < bales && guard < 8000) {
      let found = false;
      for (let n = 0; n < field.polygonMask.length; n += 1) {
        const i = (cursor + n) % field.polygonMask.length;
        if (!field.polygonMask[i] || growthOf(field, i, world.t) < 0.95) continue;
        const [x, z] = cellXZ(field, i);
        place(hero, x, z);
        cursor = i + 1;
        found = true;
        break;
      }
      assert.ok(found, 'wheat cell to cut');
      world.step();
      guard += 1;
    }
    assert.ok(countItems(world, 'bale') >= bales, `bales ${countItems(world, 'bale')}`);
    hero.tool = 'none';
    hero.toolDeployed = false;

    const feed = world.zones.find((zone) => zone.kind === 'feed' && world.stationOpen(zone.stationId));
    place(hero, feed.shape.center[0], feed.shape.center[1]);
    stepUntil(
      world,
      () => countItems(world, 'bale', 'stacked') + countItems(world, 'bale', 'flying') === 0,
      12000,
      'bales processed',
    );
    stepUntil(world, () => countItems(world, 'milk', 'flying') === 0, 4000, 'milk landed');

    const pool = world.stations.find((station) => station.type === 'pool' && world.stationOpen(station.id));
    place(hero, pool.stand[0], pool.stand[1]);
    stepUntil(
      world,
      () => stackCount(world, `pool:${pool.id}`) === 0 && countItems(world, 'milk', 'flying') === 0,
      8000,
      'milk picked up',
    );

    const sell = world.zones.find((zone) => zone.kind === 'sell' && world.stationOpen(zone.stationId));
    place(hero, sell.shape.center[0], sell.shape.center[1]);
    stepUntil(
      world,
      () => countItems(world, 'milk', 'stacked') + countItems(world, 'milk', 'flying') === 0
        && countItems(world, 'cash', 'flying') === 0,
      20000,
      'milk sold',
    );

    const cash = world.zones.find((zone) => zone.kind === 'cash' && zone.stationId === sell.stationId);
    place(hero, cash.shape.center[0], cash.shape.center[1]);
    stepUntil(
      world,
      () => stackCount(world, `counter:${sell.stationId}:cash`) === 0 && countItems(world, 'cash', 'flying') === 0,
      8000,
      'cash picked up',
    );
    assert.ok(stackCount(world, hero.stacks.cash) >= need, `hud cash ${stackCount(world, hero.stacks.cash)}`);
    assert.notEqual(hires[0].state, 'hidden');

    const pay = (pad) => {
      place(hero, pad.pos[0], pad.pos[1]);
      stepUntil(world, () => pad.state === 'done', 4000, `pay ${pad.id}`);
    };
    pay(hires[0]);
    assert.ok(world.actor('helper1'));
    pay(hires[1]);
    assert.ok(world.actor('helper2'));
    assert.notEqual(tool.state, 'hidden');
    assert.notEqual(expand.state, 'hidden');
    pay(tool);
    assert.equal(hero.tool, 'mower4');
    assert.equal(tool.display, tool.nextCost);
    pay(expand);
    const revealed = world.layout.stations.find((station) => (
      station.locked && (world.layout.expansion?.reveal ?? []).includes(station.id)
    ));
    assert.ok(revealed);
    assert.equal(world.stationOpen(revealed.id), true);
    assert.equal(world.flags.expanded, true);
    stepUntil(world, () => world.flags.endcard === true, 300, 'endcard');
  });

  test('seeking the full timeline stays under 0.5s and matches a second run', () => {
    const world = createWorld();
    const started = mainThreadCpuMs();
    world.seek(77.667);
    const elapsed = mainThreadCpuMs() - started;
    assert.equal(world.tick, END_TICK);
    assert.equal(world.flags.endcard, true);
    const hash = world.hash();
    world.seek(77.667);
    assert.equal(world.hash(), hash);
    assert.ok(elapsed < 500, `seek took ${elapsed.toFixed(1)} ms on the main thread`);
  });

  test('seeking the measured hero track stays under 0.5s', () => {
    const world = createWorld({
      tracks: { hero: heroTrack, camera: cameraTrack, fallback: false },
    });
    const started = mainThreadCpuMs();
    world.seek(77.667);
    const elapsed = mainThreadCpuMs() - started;
    assert.equal(world.tick, END_TICK);
    const hash = world.hash();
    world.seek(77.667);
    assert.equal(world.hash(), hash);
    assert.ok(elapsed < 500, `measured seek took ${elapsed.toFixed(1)} ms on the main thread`);
  });
});
