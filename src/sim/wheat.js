/**
 * OWNER: WP08。麦田按 layout.wheatFields 的 polygon / step / jitter 铺一次。
 * 割麦半径用 units.js 里的工具直径。回放配额不按可玩比例出麦捆。
 */

import { GAMEPLAY } from '../config/gameplay.js';
import { PROP } from '../config/units.js';
import { Events } from '../contracts.js';
import { rng } from '../core/rng.js';
import { pointInPoly } from './geom.js';
import { pumpQuota } from './quota.js';
import { baleDestination, spawnFlying } from './transfers.js';

export function buildField(def, seed) {
  const poly = def.polygon ?? [];
  const step = def.step > 0 ? def.step : 0.42;
  const jitterAmp = def.jitter ?? 0;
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
  if (!Number.isFinite(minX)) {
    minX = 0;
    maxX = 0;
    minZ = 0;
    maxZ = 0;
  }
  const nx = Math.max(1, Math.floor((maxX - minX) / step) + 1);
  const nz = Math.max(1, Math.floor((maxZ - minZ) / step) + 1);
  const count = nx * nz;
  const mask = new Uint8Array(count);
  const growth = new Float32Array(count);
  const cutT = new Float32Array(count);
  const jitter = new Float32Array(count * 2);
  const rand = rng('wheat.layout', seed, def.id ?? 'wheat');
  cutT.fill(-1);
  for (let iz = 0; iz < nz; iz += 1) {
    for (let ix = 0; ix < nx; ix += 1) {
      const i = iz * nx + ix;
      const jx = (rand() * 2 - 1) * jitterAmp;
      const jz = (rand() * 2 - 1) * jitterAmp;
      jitter[i * 2] = jx;
      jitter[i * 2 + 1] = jz;
      const x = minX + ix * step + jx;
      const z = minZ + iz * step + jz;
      const inside = pointInPoly(x, z, poly);
      mask[i] = inside ? 1 : 0;
      growth[i] = inside ? 1 : 0;
    }
  }
  return {
    id: def.id,
    origin: [minX, minZ],
    nx,
    nz,
    step,
    polygon: poly,
    polygonMask: mask,
    growth,
    cutT,
    jitter,
    regrow: GAMEPLAY.regrowSec,
    minX: minX - jitterAmp,
    maxX: minX + (nx - 1) * step + jitterAmp,
    minZ: minZ - jitterAmp,
    maxZ: minZ + (nz - 1) * step + jitterAmp,
    cuts: 0,
  };
}

export function cellXZ(field, index) {
  const ix = index % field.nx;
  const iz = (index / field.nx) | 0;
  return [
    field.origin[0] + ix * field.step + field.jitter[index * 2],
    field.origin[1] + iz * field.step + field.jitter[index * 2 + 1],
  ];
}

export function growthOf(field, index, t) {
  if (!field.polygonMask[index]) return 0;
  const cut = field.cutT[index];
  if (cut < 0) return 1;
  const g = field.regrow > 0 ? (t - cut) / field.regrow : 1;
  const clamped = g < 0 ? 0 : g > 1 ? 1 : g;
  field.growth[index] = clamped;
  return clamped;
}

export function actorInField(world, actor) {
  const x = actor.pos[0];
  const z = actor.pos[1];
  for (const field of world.fields) {
    if (x < field.minX || x > field.maxX || z < field.minZ || z > field.maxZ) continue;
    if (pointInPoly(x, z, field.polygon)) return true;
  }
  return false;
}

function cutRadius(actor) {
  // 4 刃刀盘伸出约 1.20。用刀片宽度的一半会在收割机脚下留一圈麦子（t=48.5）。
  // 3 刃仍用刀片半径：试玩按「站到一株上割一株」凑整捆数，半径大会一次割出半单卖不掉的奶。
  if (actor.tool === 'mower4') return 1.2;
  if (actor.tool === 'scythe3') return 0.325;
  return 0;
}

function spawnBale(world, actor, x, z) {
  const dest = baleDestination(world, actor);
  if (!dest) return false;
  const play = world.mode === 'play';
  const key = `baleHarvest:${actor.id}`;
  const launchAt = play ? Math.max(world.t, world.flowNext[key] ?? world.t) : world.t;
  const item = spawnFlying(world, {
    type: 'bale',
    actorId: actor.id,
    p0: [x, 0.35, z],
    toId: dest,
    context: play ? 'carryPickup' : 'pickup',
    dur: play ? GAMEPLAY.carryPickup.dur : undefined,
    arc: play ? GAMEPLAY.carryPickup.arc : undefined,
    delay: launchAt - world.t,
  });
  if (item && play) world.flowNext[key] = launchAt + GAMEPLAY.carryPickup.gap;
  return Boolean(item);
}

function onCut(world, actor, x, z) {
  const quota = world.quotas?.harvest;
  if (quota && quota.actor === actor.id) quota.lastPos = [x, 0.35, z];
  if (world.mode !== 'play') return;
  actor.cutCredit = (actor.cutCredit ?? 0) + 1;
  if (actor.cutCredit < GAMEPLAY.cutsPerBale) return;
  actor.cutCredit -= GAMEPLAY.cutsPerBale;
  if (!spawnBale(world, actor, x, z)) actor.cutCredit += GAMEPLAY.cutsPerBale;
}

function cutNear(world, field, actor) {
  const radius = cutRadius(actor);
  if (!(radius > 0) || actor.tool === 'none') return;
  const x = actor.pos[0];
  const z = actor.pos[1];
  if (x < field.minX - radius || x > field.maxX + radius) return;
  if (z < field.minZ - radius || z > field.maxZ + radius) return;
  const ix0 = Math.max(0, Math.floor((x - radius - field.origin[0]) / field.step));
  const ix1 = Math.min(field.nx - 1, Math.ceil((x + radius - field.origin[0]) / field.step));
  const iz0 = Math.max(0, Math.floor((z - radius - field.origin[1]) / field.step));
  const iz1 = Math.min(field.nz - 1, Math.ceil((z + radius - field.origin[1]) / field.step));
  const r2 = radius * radius;
  for (let iz = iz0; iz <= iz1; iz += 1) {
    for (let ix = ix0; ix <= ix1; ix += 1) {
      const i = iz * field.nx + ix;
      if (!field.polygonMask[i]) continue;
      if (growthOf(field, i, world.t) < 0.92) continue;
      const cx = field.origin[0] + ix * field.step + field.jitter[i * 2];
      const cz = field.origin[1] + iz * field.step + field.jitter[i * 2 + 1];
      const dx = cx - x;
      const dz = cz - z;
      if (dx * dx + dz * dz > r2) continue;
      field.cutT[i] = world.t;
      field.growth[i] = 0;
      field.cuts += 1;
      world.wheatCuts += 1;
      actor.lastWheatCutT = world.t;
      world.bus.emit(Events.WHEAT_CUT, {
        fieldId: field.id,
        actorId: actor.id,
        tool: actor.tool,
        index: i,
        pos: [cx, 0, cz],
        t: world.t,
      });
      onCut(world, actor, cx, cz);
    }
  }
}

function quotaPos(world, quota) {
  if (quota.lastPos) return quota.lastPos;
  const actor = world.actor(quota.actor);
  if (actor) return [actor.pos[0], 0.35, actor.pos[1]];
  const field = world.fields[0];
  if (field) {
    for (let i = 0; i < field.polygonMask.length; i += 1) {
      if (!field.polygonMask[i]) continue;
      const [x, z] = cellXZ(field, i);
      return [x, 0.35, z];
    }
  }
  return [0, 0.35, 0];
}

export function step(world) {
  for (const actor of world.actors) {
    if (actor.tool === 'none') continue;
    if (world.mode === 'play' && actor.id === 'hero' && (!actor.toolDeployed || !actorInField(world, actor))) continue;
    for (const field of world.fields) cutNear(world, field, actor);
  }
  if (world.mode === 'play') return;
  const quota = world.quotas?.harvest;
  pumpQuota(quota, world.t, (q) => {
    const actor = world.actor(q.actor) ?? world.actor('hero');
    if (!actor) return false;
    const p = quotaPos(world, q);
    return spawnBale(world, actor, p[0], p[2]);
  });
}
