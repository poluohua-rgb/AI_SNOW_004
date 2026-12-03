/**
 * OWNER: WP08。把 layout / customers / helper-tracks 收成运行时状态。
 * 只读字段，不把某一版测量的坐标写进判断里。
 */

import { GAMEPLAY } from '../config/gameplay.js';
import { STACK } from '../config/units.js';
import customersData from '../timeline/data/customers.json' with { type: 'json' };
import helperTracks from '../timeline/data/helper-tracks.json' with { type: 'json' };
import { createActor } from './actors.js';
import { resolveChute, chuteEndXZ, MOUTH_OFFSETS } from '../models/env/chutePlace.js';
import { orientToward, pointAtDistance, pointInPoly, polylineLength, sampleInterior, xzOf } from './geom.js';
import { createCarryStacks, addStack } from './stacks.js';
import { buildField } from './wheat.js';

function asList(value) {
  return Array.isArray(value) ? value : [];
}

/** 4×2 麦捆按木板宽度收间距，外缘落在板内。食槽和手里的捆仍用 STACK.bale。 */
function palletDx(prop, nx) {
  const baleW = STACK.bale.size[0];
  const boardW = prop.size?.[0] ?? 0;
  if (!(boardW > 0) || nx < 2) return baleW;
  const fitted = (boardW / 2 - baleW / 2) / ((nx - 1) / 2);
  return Math.min(baleW, Math.max(0.12, fitted));
}

/** 空蓝篮左后方的桌面。偏移相对柜台原点，柜台再挪也跟着走。 */
function counterMilkPos(station) {
  const length = station.size?.[0] ?? 1.4;
  const height = 0.36;
  const localX = -length / 2 + 0.32;
  const localZ = -0.1;
  const ry = station.rotY ?? 0;
  const c = Math.cos(ry);
  const s = Math.sin(ry);
  const x = station.pos[0] + localX * c + localZ * s;
  const z = (station.pos[2] ?? station.stand?.[1] ?? 0) - localX * s + localZ * c;
  return [x, height + 0.02, z];
}

function scatterUnit(i) {
  let x = Math.imul(i + 1, 0x9e3779b1);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** 池面平躺奶瓶。口部那几只相对滑道下端，其余在池多边形里散开。点是相对池心的 [x, z, yaw]。 */
function poolScatter(poly, origin, stationId, layout) {
  if (!poly?.length) return [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of poly) {
    if (p[0] < minX) minX = p[0];
    if (p[0] > maxX) maxX = p[0];
    if (p[1] < minZ) minZ = p[1];
    if (p[1] > maxZ) maxZ = p[1];
  }
  const points = [];
  const end = chuteEndXZ(resolveChute(layout, stationId === 'pool2' ? 'pool2' : 'pool1'));
  for (const mouth of MOUTH_OFFSETS[stationId] ?? []) {
    points.push([end[0] + mouth[0] - origin[0], end[1] + mouth[1] - origin[2], mouth[2]]);
  }
  const placed = points.map((p) => [p[0] + origin[0], p[1] + origin[2]]);
  for (let i = 0; points.length < 36 && i < 800; i += 1) {
    const x = minX + scatterUnit(i) * (maxX - minX);
    const z = minZ + scatterUnit(i + 91) * (maxZ - minZ);
    if (!pointInPoly(x, z, poly)) continue;
    let near = false;
    for (const prev of placed) {
      if (Math.hypot(x - prev[0], z - prev[1]) < 0.16) {
        near = true;
        break;
      }
    }
    if (near) continue;
    placed.push([x, z]);
    points.push([x - origin[0], z - origin[2], scatterUnit(i + 17) * Math.PI]);
  }
  if (points.length === 0) points.push([0, 0, 0.4]);
  return points;
}

function lockFrom(world, lists) {
  for (const list of lists) {
    for (const item of list ?? []) {
      if (item?.locked && item.id) world.locked.add(item.id);
    }
  }
}

function queueSpecs(data) {
  const specs = [];
  for (const value of Object.values(data)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    if (typeof value.initial !== 'number' || !value.station) continue;
    specs.push(value);
  }
  return specs;
}

function yellowSpawns(data) {
  const yellow = data.yellow;
  if (!yellow || typeof yellow !== 'object') return [];
  const list = [];
  if (yellow.keyframes?.length) {
    list.push({
      id: 'customer-yellow',
      t: yellow.t ?? yellow.keyframes[0].t ?? 0,
      variant: yellow.variant ?? 'customerYellow',
      keyframes: yellow.keyframes,
    });
  }
  const second = yellow.secondYellow;
  if (second?.keyframes?.length) {
    list.push({
      id: 'customer-yellow-2',
      t: second.t ?? second.keyframes[0].t ?? 0,
      variant: yellow.variant ?? 'customerYellow',
      keyframes: second.keyframes,
    });
  }
  return list;
}

export function bind(world) {
  const layout = world.layout ?? {};
  world.stacks = [];
  world.stackById = new Map();
  world.stack = (id) => world.stackById.get(id) ?? null;
  world.items = [];
  world.itemById = new Map();
  world.flights = [];
  world.customers = [];
  world.customerById = new Map();
  world.nextId = 1;
  world.wheatCuts = 0;
  world.flowNext = {};
  world.eatNext = {};
  world.saleNext = {};
  world.payJobs = [];
  world.overrides = {};
  world.quotas = { harvest: null, production: null };
  world.endcardAt = null;
  world.troughCursor = {};
  world.saleCursor = 0;
  world.locked = new Set();
  world.stationOpen = (id) => !id || !world.locked.has(id);
  world.propOpen = (id) => !id || !world.locked.has(id);
  world.orderMilk = GAMEPLAY.saleMilk;
  world.orderPay = GAMEPLAY.salePay;
  world.saleInterval = GAMEPLAY.saleInterval;
  world.helperKeys = {
    helper1: asList(helperTracks.helper1),
    helper2: asList(helperTracks.helper2),
  };

  lockFrom(world, [layout.stations, layout.props, layout.queues, layout.regions, layout.fences]);

  world.stations = asList(layout.stations).map((station) => {
    const stand = station.polygon?.length >= 3 ? sampleInterior(station.polygon) : xzOf(station.pos);
    return {
      id: station.id,
      type: station.type,
      pos: station.pos ?? [stand[0], 0, stand[1]],
      polygon: station.polygon,
      animalCount: station.animalCount ?? 0,
      troughs: station.troughs ?? [],
      stand,
    };
  });
  world.props = asList(layout.props).map((prop) => ({
    id: prop.id,
    type: prop.type,
    pos: prop.pos,
    size: prop.size,
    rotY: prop.rotY ?? 0,
  }));
  world.fields = asList(layout.wheatFields).map((field) => buildField(field, world.meta.seed));
  world.zones = asList(layout.zones).map((zone) => ({
    id: zone.id,
    kind: zone.kind,
    shape: zone.shape,
    occupants: [],
    active: false,
    stationId: zone.station,
  }));
  world.pads = asList(layout.pads).map((pad) => ({
    id: pad.id,
    icon: pad.icon,
    cost: pad.cost ?? GAMEPLAY.hireCosts[pad.id] ?? 0,
    paid: 0,
    nextCost: pad.nextCost,
    state: 'hidden',
    spawnT: 0,
    display: pad.cost ?? GAMEPLAY.hireCosts[pad.id] ?? 0,
    pos: pad.pos ? [pad.pos[0], pad.pos[1]] : [0, 0],
    size: pad.size ? [pad.size[0], pad.size[1]] : [1, 1],
    relabel: null,
  }));

  const hero = world.actor('hero');
  if (hero) createCarryStacks(world, hero);

  for (const station of world.stations) {
    for (const trough of station.troughs) {
      const n = trough.capacity ?? 8;
      const width = trough.size?.[0] ?? n * STACK.bale.size[0];
      // 锚在食槽中心上，不是世界常数。牛棚和槽再挪，这摞跟着槽走。
      const center = trough.center ?? station.stand;
      // 槽底在台面之上。锚在 y=0 时麦束整捆埋进木台，画面上槽是空的。
      const floorY = trough.id.endsWith('upper') ? 0.45 : 0.31;
      addStack(world, {
        id: `trough:${trough.id}`,
        type: 'bale',
        stationId: station.id,
        anchor: { kind: 'world', pos: [center[0], floorY, center[1]], rotY: 0 },
        // 每层 n 捆，多出来的往上叠。单行把第 9 捆以后推到墙外。
        layout: { kind: 'layers', n, dx: width / n, dy: STACK.bale.dy },
        capacity: n,
      });
    }
    if (station.type === 'pool') {
      const poly = station.polygon ?? [];
      const ax = poly.length ? poly.reduce((sum, p) => sum + p[0], 0) / poly.length : station.pos[0];
      const az = poly.length
        ? poly.reduce((sum, p) => sum + p[1], 0) / poly.length
        : (station.pos[2] ?? station.stand[1]);
      const origin = [ax, station.pos[1] ?? 0, az];
      addStack(world, {
        id: `pool:${station.id}`,
        type: 'milk',
        stationId: station.id,
        anchor: {
          kind: 'world',
          pos: origin,
          rotY: 0,
        },
        layout: { kind: 'scatter', points: poolScatter(poly, origin, station.id, world.layout), dy: 0.02 },
      });
    }
    if (station.type === 'counter') {
      addStack(world, {
        id: `counter:${station.id}:milk`,
        type: 'milk',
        stationId: station.id,
        anchor: {
          kind: 'world',
          pos: counterMilkPos(station),
          rotY: station.rotY ?? 0,
        },
        layout: { kind: 'grid', nx: 2, nz: 2, dx: STACK.milk.dx, dz: STACK.milk.dx, dy: STACK.milk.dy },
      });
      const cashZone = world.zones.find((zone) => (
        (zone.kind === 'cash' || zone.kind === 'cashPickup') && zone.stationId === station.id
      ));
      const cashXZ = cashZone?.shape?.center ?? station.stand;
      addStack(world, {
        id: `counter:${station.id}:cash`,
        type: 'cash',
        stationId: station.id,
        anchor: { kind: 'world', pos: [cashXZ[0], 0, cashXZ[1]], rotY: 0 },
        layout: {
          kind: 'grid',
          nx: 2,
          nz: 2,
          dx: STACK.cash.size[0],
          dz: STACK.cash.size[2],
          dy: STACK.cash.dy,
        },
      });
    }
  }

  for (const prop of world.props) {
    if (prop.type !== 'pallet') continue;
    const nx = GAMEPLAY.palletNx;
    const nz = GAMEPLAY.palletNz;
    const pos = prop.pos ?? [0, 0, 0];
    addStack(world, {
      id: `pallet:${prop.id}`,
      type: 'bale',
      propId: prop.id,
      anchor: { kind: 'world', pos: [pos[0], pos[1] ?? 0, pos[2] ?? 0], rotY: prop.rotY ?? 0 },
      layout: {
        kind: 'grid',
        nx,
        nz,
        dx: palletDx(prop, nx),
        dz: STACK.bale.size[2],
        dy: STACK.bale.dy,
      },
      capacity: nx * nz * GAMEPLAY.palletLayers,
    });
  }

  const specs = queueSpecs(customersData);
  const primary = specs.find((spec) => world.stationOpen(spec.station)) ?? specs[0];
  if (primary) {
    world.orderMilk = primary.orderMilk ?? world.orderMilk;
    world.orderPay = primary.orderPay ?? world.orderPay;
    world.saleInterval = primary.serviceCadenceSec ?? world.saleInterval;
  }
  const sales = [];
  for (const spec of specs) {
    for (const sale of spec.sales ?? []) {
      sales.push({
        t: sale.t,
        pay: sale.pay ?? spec.orderPay ?? world.orderPay,
        milk: sale.milk ?? spec.orderMilk ?? world.orderMilk,
        station: sale.station ?? spec.station,
        seller: sale.seller ?? null,
      });
    }
  }
  sales.sort((a, b) => a.t - b.t);
  world.saleSchedule = sales;
  world.lateSpawns = yellowSpawns(customersData);

  for (const queue of asList(layout.queues)) {
    const spec = specs.find((item) => item.station === queue.station);
    if (!spec || !(spec.initial > 0)) continue;
    const station = world.stations.find((item) => item.id === queue.station);
    const head = station?.stand ?? (queue.polyline?.[0] ?? [0, 0]);
    const path = orientToward(queue.polyline ?? [], head);
    const exitPath = asList(queue.exit).map((p) => [p[0], p[1]]);
    const spacing = queue.spacing ?? spec.spacing ?? 0.6;
    for (let i = 0; i < spec.initial; i += 1) {
      const along = i * spacing;
      const p = pointAtDistance(path, along);
      const id = `customer-${queue.id}-${i}`;
      const actor = createActor({
        id,
        kind: 'customer',
        variant: 'customerCyan',
        controller: 'ai',
        pos: p,
      });
      world.actors.push(actor);
      const record = {
        actorId: id,
        state: i === 0 ? 'atCounter' : 'queue',
        bubble: null,
        queueIndex: i,
        queueId: queue.id,
        stationId: queue.station,
        path,
        spacing,
        exitPath,
        exitLen: polylineLength(exitPath),
        exitSpeed: spec.exitSpeed ?? 1.8,
        walkSpeed: spec.walkSpeed ?? 1.5,
        travel: 0,
      };
      world.customers.push(record);
      world.customerById.set(id, record);
    }
  }
}
