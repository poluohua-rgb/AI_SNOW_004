import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { GAMEPLAY } from '../../src/config/gameplay.js';
import { END_TICK, STACK } from '../../src/config/units.js';
import cameraTrack from '../../src/timeline/data/camera-track.json' with { type: 'json' };
import heroTrack from '../../src/timeline/data/hero-track.json' with { type: 'json' };
import { distToPolyline, pointInPoly, pointOnPad } from '../../src/sim/geom.js';
import { addStacked, anchorWorld, countItems, stackCount, stackSlotPos } from '../../src/sim/stacks.js';
import { resolveChute } from '../../src/models/env/chutePlace.js';
import { padProgressPaid, showPads } from '../../src/sim/pads.js';
import { poolBottlePose } from '../../src/sim/poolScatter.js';
import { cowView } from '../../src/render/views/animalView.js';
import { spawnHelper } from '../../src/sim/spawn.js';
import { launchFromStack, spawnFlying } from '../../src/sim/transfers.js';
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
    const basketId = `counter:${sell.stationId}:basket`;
    stepUntil(world, () => stackCount(world, basketId) === 4, 60, 'four bottles in the basket');
    assert.equal(countItems(world, 'cash'), 0);
    const contacts = world.bus.log.filter(({ name, payload }) => name === 'item:land' && payload.context === 'basket');
    assert.deepEqual(contacts.map(({ payload }) => payload.slot), [0, 1, 2, 3]);
    assert.ok(contacts.every(({ payload }, i) => i === 0 || payload.t > contacts[i - 1].payload.t));
    place(hero, 0, 0);
    stepUntil(world, () => world.bus.log.some(({ name }) => name === 'sale'), 60, 'basket handoff');
    assert.equal(stackCount(world, basketId), 0);
    assert.equal(countItems(world, 'cash'), world.orderPay);
    place(hero, sell.shape.center[0], sell.shape.center[1]);
    while (world.tick < 200) world.step();
    const sales = world.bus.log.filter((event) => event.name === 'sale');
    assert.equal(sales.length, 3);
    assert.equal(sales[0].payload.amount, world.orderPay);
    const gap = sales[1].payload.t - sales[0].payload.t;
    assert.ok(Math.abs(gap - world.saleInterval) <= 1 / world.hz + 1e-9);
    assert.equal(countItems(world, 'cash'), world.orderPay * 3);
    assert.equal(stackCount(world, `counter:${sell.stationId}:milk`), 0);
  });

  test('a delivered bale stays in the trough through chewing before milk rolls out', () => {
    const world = createWorld({ mode: 'play' });
    const shed = world.stations.find((station) => station.type === 'cowshed');
    const pool = world.stations.find((station) => station.id === 'pool1');
    const chute = resolveChute(world.layout, pool.id);
    assert.ok(chute.integrated && chute.length > 0.9);
    assert.ok(pointInPoly(chute.origin[0], chute.origin[2], shed.polygon));
    const poolBoundary = [...pool.polygon, pool.polygon[0]];
    for (const u of [0, 0.25, 0.5, 0.75, 1]) {
      const x = chute.origin[0] + (chute.end[0] - chute.origin[0]) * u;
      const z = chute.origin[2] + (chute.end[1] - chute.origin[2]) * u;
      assert.ok(pointInPoly(x, z, pool.polygon));
      assert.ok(distToPolyline(x, z, poolBoundary) > 0.13);
    }
    const hero = world.actor('hero');
    const feed = world.zones.find(({ id }) => id === 'feed1');
    const troughId = `trough:${shed.troughs[0].id}`;
    place(hero, ...feed.shape.center);
    const [bale] = addStacked(world, hero.stacks.bale, 'bale');
    stepUntil(world, () => stackCount(world, troughId) === 1, 70, 'bale lands in the trough');
    const landedAt = world.t;
    assert.equal(bale.stackId, troughId);
    assert.deepEqual(bale.pos, stackSlotPos(world, world.stack(troughId), 0));
    assert.equal(countItems(world, 'milk'), 0);

    world.step();
    const [[cowKey, meal]] = world.cowMeals;
    const cow = { stationId: shed.id, index: Number(cowKey.split(':').at(-1)) };
    assert.ok(cow.index < 3, 'a cow at the fed trough');
    assert.ok(meal.startsAt - landedAt >= GAMEPLAY.cowMeal.settle);
    assert.equal(cowView(world, cow).eating, false);
    stepUntil(world, () => (cowView(world, cow).mealProgress ?? 0) >= 0.48, 70, 'cow chews');
    assert.equal(bale.state, 'stacked');
    assert.equal(countItems(world, 'milk'), 0);
    stepUntil(world, () => bale.state === 'consumed', 70, 'cow finishes chewing');
    assert.equal(cowView(world, cow).eating, false);
    assert.equal(countItems(world, 'milk'), 0);
    stepUntil(world, () => countItems(world, 'milk') > 0, 70, 'milk starts below the stall');
    assert.ok(world.t >= meal.milkAt);
    const bottles = world.items.filter((item) => item.type === 'milk');
    assert.equal(bottles.length, GAMEPLAY.milkPerBale);
    assert.ok(bottles.every((item) => item.flight.context === 'milkRoll' && item.flight.path.length > 3));
    assert.ok(bottles[1].flight.t0 > bottles[0].flight.t0);
    const initial = [...bottles[0].pos];
    for (let i = 0; i < 12; i += 1) world.step();
    assert.notDeepEqual(bottles[0].pos, initial);
    stepUntil(world, () => stackCount(world, 'pool:pool1') === bottles.length, 60, 'all bottles in the pool');
    assert.equal(world.bus.log.filter(({ name, payload }) => name === 'item:land' && payload.context === 'milkRoll').length, bottles.length);
  });

  test('bottles rise from the pool in staggered flights and follow a moving carrier', () => {
    const world = createWorld({ mode: 'play' });
    const pool = world.stations.find(({ id }) => id === 'pool1');
    const hero = world.actor('hero');
    const carry = world.stack(hero.stacks.milk);
    place(hero, pool.stand[0], pool.stand[1]);
    addStacked(world, `pool:${pool.id}`, 'milk', 4);
    for (let i = 0; i < 12; i += 1) world.step();
    const flights = world.items.filter(({ flight }) => flight?.context === 'carryPickup')
      .sort((a, b) => a.flight.t0 - b.flight.t0);
    assert.ok(flights.length >= 2 && flights.length < 4);
    assert.equal(carry.items.length, 0);
    assert.ok(flights[0].pos[1] > flights[0].flight.p0[1]);
    assert.ok(flights[1].flight.t0 - flights[0].flight.t0 >= GAMEPLAY.carryPickup.gap - 1 / world.hz);
    assert.ok(flights.every(({ flight }) => flight.dur === GAMEPLAY.carryPickup.dur));
    const previousTarget = [...flights[0].flight.p2];
    place(hero, pool.stand[0] + 2, pool.stand[1]);
    world.step();
    assert.notDeepEqual(flights[0].flight.p2, previousTarget);
    stepUntil(world, () => carry.items.length === flights.length, 60, 'bottles reach the moving carrier');
    assert.deepEqual(flights[0].pos, stackSlotPos(world, carry, 0));
  });

  test('market cash and pallet bales use the same carry flight as milk', () => {
    const world = createWorld({ mode: 'play' });
    const hero = world.actor('hero');
    const cash = world.zones.find(({ id }) => id === 'cash1');
    const pallet = world.stacks.find(({ propId }) => propId === 'pallet1');
    for (const [type, source, x, z] of [
      ['cash', 'counter:counter1:cash', ...cash.shape.center],
      ['bale', pallet.id, pallet.anchor.pos[0], pallet.anchor.pos[2]],
    ]) {
      place(hero, x, z);
      const stock = addStacked(world, source, type, 4);
      world.step();
      const flights = stock.filter(({ flight }) => flight?.context === 'carryPickup');
      assert.equal(flights.length, 1);
      assert.equal(flights[0].flight.dur, GAMEPLAY.carryPickup.dur);
      assert.equal(flights[0].flight.toStackId, hero.stacks[type]);
      stepUntil(world, () => stackCount(world, hero.stacks[type]) === 4, 90, `carried ${type}`);
    }
  });

  test('feeding sends separate bales from the player into the two troughs', () => {
    const world = createWorld({ mode: 'play' });
    const hero = world.actor('hero');
    const feed = world.zones.find(({ id }) => id === 'feed1');
    place(hero, ...feed.shape.center);
    const stock = addStacked(world, hero.stacks.bale, 'bale', 4);
    world.step();
    assert.equal(stock.filter(({ flight }) => flight?.context === 'feed').length, 1);
    for (let i = 0; i < 12; i += 1) world.step();
    const flights = stock.filter(({ flight }) => flight?.context === 'feed')
      .sort((a, b) => a.flight.t0 - b.flight.t0);
    assert.equal(flights.length, 2);
    assert.equal(flights[0].flight.dur, GAMEPLAY.baleFeed.dur);
    assert.ok(flights[1].flight.t0 - flights[0].flight.t0 >= GAMEPLAY.baleFeed.gap - 1 / world.hz);
    assert.notEqual(flights[0].flight.toStackId, flights[1].flight.toStackId);
  });

  test('the milk porter completes each trip and waits through unloading at the counter', () => {
    const world = createWorld({ mode: 'play' });
    const helper = spawnHelper(world, 'helper2');
    const poolId = 'pool:pool1';
    const milkId = helper.stacks.milk;
    addStacked(world, poolId, 'milk', GAMEPLAY.porterMilkCapacity + 4);
    stepUntil(world, () => helper.porterTask === 'deliver', 400, 'porter leaves the pool');
    assert.equal(stackCount(world, milkId), GAMEPLAY.porterMilkCapacity);
    assert.equal(world.stack(milkId).reserved, 0);
    stepUntil(world, () => helper.porterTask === 'serve', 300, 'porter stops at the counter');
    const position = [...helper.pos];
    const facing = helper.facing;
    while (stackCount(world, milkId) > 0) {
      assert.equal(helper.porterTask, 'serve');
      world.step();
      assert.deepEqual(helper.pos, position);
      assert.equal(helper.facing, facing);
      assert.equal(helper.anim.mode, 'serve');
    }
    assert.ok(helper.porterUnloadUntil > world.t);
    stepUntil(world, () => helper.porterTask === 'collect', 400, 'porter starts a new trip');
    assert.ok(world.t >= helper.porterUnloadUntil);
    assert.equal(world.bus.log.filter(({ name }) => name === 'sale').length, 3);
  });

  test('the hire pad waits for the last animated bill before spawning the porter', () => {
    const world = createWorld({ mode: 'play' });
    const hero = world.actor('hero');
    const pad = world.pads.find(({ id }) => id === 'hire2');
    place(hero, ...pad.pos);
    addStacked(world, hero.stacks.cash, 'cash', pad.cost + 30);
    stepUntil(world, () => pad.paid > 0, 90, 'payment starts');
    const bill = world.items.find(({ flight }) => flight?.animatedPayment && flight.padId === pad.id);
    assert.equal(bill.flight.dur, GAMEPLAY.hirePayment.dur);
    assert.equal(bill.flight.p2[1], 0.05);
    assert.ok(bill.flight.p0[1] <= 2.25);
    stepUntil(world, () => pad.paid === pad.cost, 120, 'last bill sent');
    assert.ok(pad.paymentsFlying > 0);
    assert.equal(pad.state, 'paying');
    assert.equal(world.actor('helper2'), null);
    stepUntil(world, () => Boolean(world.actor('helper2')), 100, 'porter hired after arrival');
    assert.equal(pad.paymentsFlying, 0);
    assert.ok(world.t >= pad.lastPaymentT + GAMEPLAY.hirePayment.settle);
    assert.equal(stackCount(world, hero.stacks.cash), 30);
  });

  test('the blade upgrade counts landed bills, charges, then changes the tool once', () => {
    const world = createWorld({ mode: 'play' });
    const hero = world.actor('hero');
    const pad = world.pads.find(({ icon }) => icon === 'tool');
    showPads(world, [pad.id]);
    addStacked(world, hero.stacks.cash, 'cash', pad.cost);
    place(hero, ...pad.pos);
    stepUntil(world, () => pad.paid > 0, 50, 'first bill sent');
    const bill = world.items.find(({ flight }) => flight?.animatedPayment && flight.padId === pad.id);
    assert.equal(bill.flight.dur, GAMEPLAY.toolPayment.dur);
    assert.equal(padProgressPaid(world, pad), 0);
    stepUntil(world, () => pad.paid === pad.cost, 150, 'final bill sent');
    assert.equal(hero.tool, 'scythe3');
    place(hero, pad.pos[0] + pad.size[0], pad.pos[1]);
    stepUntil(world, () => padProgressPaid(world, pad) === pad.cost, 50, 'final bill landed');
    assert.equal(hero.tool, 'scythe3');
    assert.equal(pad.state, 'paying');
    stepUntil(world, () => hero.tool === 'mower4', 60, 'upgrade complete');
    assert.ok(world.t >= pad.lastPaymentT + GAMEPLAY.toolPayment.settle);
    assert.equal(world.bus.log.filter(({ name }) => name === 'tool:upgrade').length, 1);
    assert.equal(stackCount(world, hero.stacks.cash), 0);
  });

  test('playable pallets hold 64 bales and both pools spread and layer bottles', () => {
    const world = createWorld({ mode: 'play' });
    const pallet = world.stack('pallet:pallet1');
    assert.equal(pallet.capacity, 64);
    assert.equal(addStacked(world, pallet.id, 'bale', 65).length, 64);
    for (const station of world.stations.filter(({ type }) => type === 'pool')) {
      const pool = world.stack(`pool:${station.id}`);
      const [cx, , cz] = pool.anchor.pos;
      const early = pool.layout.points.slice(0, 12);
      for (const axis of [0, 1]) {
        const coordinates = early.map((point) => point[axis]);
        assert.ok(Math.max(...coordinates) - Math.min(...coordinates) > 0.9, `${station.id} spread`);
      }
      if (station.id === 'pool1') assert.ok(early.some(([x, z]) => x > 0.2 && z > 0.2));
      assert.ok(pool.layout.points.every(([x, z]) => pointInPoly(cx + x, cz + z, station.polygon)));
      assert.ok(pool.layout.points.slice(0, 32).some(([, , , lift]) => lift > 0));
      assert.ok(poolBottlePose(world, pool, pool.layout.points.length).lift > 0);
    }
  });

  test('a mixed load keeps pickup order along the back when moving or turning', () => {
    const world = createWorld({ mode: 'play' });
    const hero = world.actor('hero');
    const types = ['cash', 'milk', 'bale'];
    for (const type of types) addStacked(world, hero.stacks[type], type, 8);
    const depthOf = (type) => {
      const [x, , z] = anchorWorld(world, world.stack(hero.stacks[type]));
      const dx = x - hero.pos[0];
      const dz = z - hero.pos[1];
      assert.ok(Math.abs(dx * Math.cos(hero.facing) - dz * Math.sin(hero.facing)) < 1e-8);
      return -dx * Math.sin(hero.facing) - dz * Math.cos(hero.facing);
    };
    const original = types.map(depthOf);
    for (const facing of [0, Math.PI / 4, Math.PI, -Math.PI / 2]) {
      place(hero, 3, -2);
      hero.facing = facing;
      const depths = types.map(depthOf);
      assert.ok(depths.every((depth, i) => Math.abs(depth - original[i]) < 1e-8));
      assert.ok(depths[1] - depths[0] > (STACK.cash.size[2] + STACK.milk.size[2]) / 2);
      assert.ok(depths[2] - depths[1] > (STACK.milk.size[2] + STACK.bale.size[2]) / 2);
    }
    const cash = world.stack(hero.stacks.cash);
    for (let i = 0; i < 8; i += 1) launchFromStack(world, cash.id, { consume: true });
    assert.ok(depthOf('milk') < depthOf('bale'));
    addStacked(world, cash.id, 'cash');
    assert.ok(depthOf('bale') < depthOf('cash'));
  });

  test('an item that lands first stays closest even if a delayed pickup was queued earlier', () => {
    const world = createWorld({ mode: 'play' });
    const hero = world.actor('hero');
    const cash = world.stack(hero.stacks.cash);
    const bale = world.stack(hero.stacks.bale);
    spawnFlying(world, {
      type: 'bale', p0: [0, 0, 0], toId: bale.id, context: 'carryPickup', delay: 0.6,
    });
    spawnFlying(world, {
      type: 'cash', p0: [0, 0, 0], toId: cash.id, context: 'carryPickup',
    });
    stepUntil(world, () => cash.items.length > 0 && bale.items.length > 0, 90, 'the two pickups land');
    assert.ok(anchorWorld(world, cash)[2] > anchorWorld(world, bale)[2]);
  });

  test('the first cash pickup and all its bill slots clear the fence', () => {
    const world = createWorld({ mode: 'play' });
    const zone = world.zones.find(({ id }) => id === 'cash1');
    const { center: [x, z], size: [width, depth] } = zone.shape;
    const stack = world.stack('counter:counter1:cash');
    assert.deepEqual(stack.anchor.pos, [x, 0, z]);
    assert.ok(stack.layout.dx * 2 <= width && stack.layout.dz * 2 <= depth);
    const fences = world.layout.fences.filter((fence) => !fence.locked);
    for (const dx of [-width / 2, width / 2]) {
      for (const dz of [-depth / 2, depth / 2]) {
        assert.ok(fences.every(({ polyline }) => distToPolyline(x + dx, z + dz, polyline) > 0.08));
      }
    }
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

  test('play mode runs harvest, sell, hire, upgrade, and continues after expansion', { timeout: 60_000 }, () => {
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
    const startX = hero.pos[0];
    world.command.axis = [GAMEPLAY.moveSpeed, 0];
    for (let i = 0; i < 5 * world.hz; i += 1) world.step();
    assert.ok(hero.pos[0] > startX);
    assert.equal(world.flags.endcard, false);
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
