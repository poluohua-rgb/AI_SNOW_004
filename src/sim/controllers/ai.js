/**
 * OWNER: WP08。试玩帮手：1 号只在麦田里割，麦捆飞去栈板；2 号在奶池和柜台之间搬奶。
 * 顾客沿布局折线离队再排回来。轨迹关键帧优先于这条 AI。
 */

import { GAMEPLAY } from '../../config/gameplay.js';
import { pointAtDistance, polylineLength } from '../geom.js';
import { cellXZ, growthOf } from '../wheat.js';
import { openStation, openZone, zoneCenter } from '../query.js';
import { stackCount } from '../stacks.js';
import { sampleKeys } from '../tracks.js';
import { sampleCustomerSlot } from '../../timeline/actorTracks.js';

const HOLD = 0.05;

function moveToward(actor, x, z, speed) {
  const dx = x - actor.pos[0];
  const dz = z - actor.pos[1];
  const dist = Math.hypot(dx, dz);
  if (dist < 0.08) {
    actor.vel[0] = 0;
    actor.vel[1] = 0;
    actor.anim.speed = 0;
    return;
  }
  actor.vel[0] = (dx / dist) * speed;
  actor.vel[1] = (dz / dist) * speed;
  actor.facing = Math.atan2(actor.vel[0], actor.vel[1]);
  actor.anim.speed = speed;
}

function nearestGrown(world, x, z) {
  let best = null;
  let bestD = Infinity;
  for (const field of world.fields) {
    const mask = field.polygonMask;
    for (let i = 0; i < mask.length; i += 1) {
      if (!mask[i] || growthOf(field, i, world.t) < 0.92) continue;
      const [cx, cz] = cellXZ(field, i);
      const d = (cx - x) ** 2 + (cz - z) ** 2;
      if (d < bestD) {
        bestD = d;
        best = [cx, cz];
      }
    }
  }
  return best;
}

function stepHarvester(world, actor) {
  actor.tool = actor.tool === 'mower4' ? 'mower4' : 'scythe3';
  actor.toolDeployed = true;
  const spot = nearestGrown(world, actor.pos[0], actor.pos[1]);
  if (!spot) {
    actor.vel[0] = 0;
    actor.vel[1] = 0;
    actor.anim.mode = 'idle';
    actor.anim.speed = 0;
    return;
  }
  moveToward(actor, spot[0], spot[1], GAMEPLAY.moveSpeed * GAMEPLAY.harvestSpeedScale);
  actor.anim.mode = 'harvest';
}

function stepPorter(world, actor) {
  const pool = openStation(world, 'pool');
  const sell = openZone(world, 'sell') ?? openZone(world, 'sellStand');
  const sack = world.stack(actor.stacks?.milk);
  const carried = sack?.items.length ?? 0;
  const incoming = sack?.reserved ?? 0;
  const pooled = pool ? stackCount(world, `pool:${pool.id}`) : 0;
  actor.porterTask ??= 'serve';
  if (actor.porterTask === 'collect' && incoming === 0 && (
    carried >= GAMEPLAY.porterMilkCapacity || pooled === 0
  )) {
    actor.porterTask = carried > 0 ? 'deliver' : 'serve';
  }
  if (actor.porterTask === 'serve' && carried === 0 && incoming === 0 && pooled > 0
    && world.t >= (actor.porterUnloadUntil ?? 0) && !world.saleBatches?.has(sell?.stationId)
    && stackCount(world, `counter:${sell?.stationId}:milk`) < world.orderMilk) {
    actor.porterTask = 'collect';
  }
  const target = actor.porterTask === 'collect' ? pool?.stand : zoneCenter(sell);
  if (!target) {
    actor.vel[0] = 0;
    actor.vel[1] = 0;
    actor.anim.speed = 0;
    actor.anim.mode = 'idle';
    return;
  }
  moveToward(actor, target[0], target[1], GAMEPLAY.moveSpeed);
  if (actor.anim.speed > HOLD) {
    actor.anim.mode = 'run';
  } else if (actor.porterTask === 'collect') {
    actor.anim.mode = 'idle';
  } else {
    const counter = world.stations.find(({ id }) => id === sell.stationId);
    if (counter) actor.facing = Math.atan2(counter.stand[0] - target[0], counter.stand[1] - target[1]);
    actor.porterTask = 'serve';
    actor.anim.mode = 'serve';
  }
}

function recycle(world, record, actor) {
  let back = 0;
  for (const other of world.customers) {
    if (other.queueId !== record.queueId || other.state === 'leaving') continue;
    if (other.queueIndex + 1 > back) back = other.queueIndex + 1;
  }
  record.queueIndex = back;
  record.state = 'queue';
  record.bubble = null;
  record.travel = 0;
  const slot = queueSlot(world, record);
  const p = pointAtDistance(record.path, slot * (record.spacing ?? 0.6));
  actor.pos[0] = p[0];
  actor.pos[1] = p[1];
  actor.vel[0] = 0;
  actor.vel[1] = 0;
  actor.anim.mode = 'idle';
  actor.facing = faceAlongQueue(record.path, slot * (record.spacing ?? 0.6));
}

function queueMates(world, record) {
  const mates = [];
  for (const other of world.customers) {
    if (other.queueId !== record.queueId || other.follow || other.state === 'leaving') continue;
    mates.push(other);
  }
  mates.sort((a, b) => a.queueIndex - b.queueIndex || (a.actorId < b.actorId ? -1 : 1));
  return mates;
}

function queueSlot(world, record) {
  const mates = queueMates(world, record);
  const slot = mates.findIndex((item) => item.actorId === record.actorId);
  return slot < 0 ? 0 : slot;
}

/** 面朝队头（柜台）。队头再往前外推一小段，避免人和目标重合时朝向变成 0。 */
function faceAlongQueue(path, along) {
  const here = pointAtDistance(path, along);
  let ahead;
  if (along > 0.2) ahead = pointAtDistance(path, along - 0.35);
  else if (path.length >= 2) {
    const dx = path[0][0] - path[1][0];
    const dz = path[0][1] - path[1][1];
    const len = Math.hypot(dx, dz) || 1;
    ahead = [path[0][0] + (dx / len) * 0.35, path[0][1] + (dz / len) * 0.35];
  } else ahead = [here[0] + 1, here[1]];
  return Math.atan2(ahead[0] - here[0], ahead[1] - here[1]);
}

function stepCustomer(world, actor) {
  const record = world.customerById?.get(actor.id);
  if (!record) return;
  const dt = 1 / world.hz;
  if (record.follow) {
    actor.trackHidden = false;
    const sample = sampleKeys(record.follow, world.t);
    const prev = sampleKeys(record.follow, Math.max(0, world.t - dt));
    if (!sample || !prev) return;
    const speed = Math.hypot(sample.x - prev.x, sample.z - prev.z) / dt;
    actor.pos[0] = sample.x;
    actor.pos[1] = sample.z;
    actor.vel[0] = 0;
    actor.vel[1] = 0;
    actor.anim.speed = speed;
    actor.anim.mode = speed > HOLD ? 'walk' : 'idle';
    if (speed > HOLD) actor.facing = Math.atan2(sample.x - prev.x, sample.z - prev.z);
    return;
  }
  // 回放用原片靴底。试玩仍走布局折线。离队的人继续走出画面，不占队列槽位。
  if (world.mode !== 'play' && record.queueId === 'queue1' && record.state !== 'leaving') {
    const slot = queueSlot(world, record);
    const filmed = sampleCustomerSlot(slot, world.t);
    // 没有新鲜靴底（队伍还没入画，或镜头把队伍带出画面）就藏起来，
    // 不要落到布局折线上。人数不变，只藏模型。
    if (!filmed || filmed.held) {
      actor.trackHidden = true;
      if (filmed) {
        actor.pos[0] = filmed.x;
        actor.pos[1] = filmed.z;
      }
      actor.vel[0] = 0;
      actor.vel[1] = 0;
      actor.anim.speed = 0;
      actor.anim.mode = 'idle';
      return;
    }
    actor.trackHidden = false;
    const earlier = sampleCustomerSlot(slot, Math.max(0, world.t - dt)) ?? filmed;
    const speed = Math.hypot(filmed.x - earlier.x, filmed.z - earlier.z) / dt;
    actor.pos[0] = filmed.x;
    actor.pos[1] = filmed.z;
    actor.vel[0] = 0;
    actor.vel[1] = 0;
    actor.anim.speed = speed;
    actor.anim.mode = filmed.mode === 'walk' || speed > 0.45 ? 'walk' : 'idle';
    const theta = (filmed.face ?? 0) * Math.PI / 4;
    actor.facing = speed > 0.45 ? Math.atan2(filmed.x - earlier.x, filmed.z - earlier.z) : theta;
    record.state = slot === 0 ? 'atCounter' : 'queue';
    return;
  }
  actor.trackHidden = false;
  if (record.state === 'leaving' && record.exitPath?.length) {
    const speed = record.exitSpeed ?? 1.8;
    record.travel = (record.travel ?? 0) + speed * dt;
    const p = pointAtDistance(record.exitPath, record.travel);
    actor.pos[0] = p[0];
    actor.pos[1] = p[1];
    actor.vel[0] = 0;
    actor.vel[1] = 0;
    actor.anim.mode = 'walk';
    actor.anim.speed = speed;
    if (record.travel >= (record.exitLen ?? 0)) recycle(world, record, actor);
    else actor.facing = Math.atan2(
      pointAtDistance(record.exitPath, record.travel + 0.1)[0] - actor.pos[0],
      pointAtDistance(record.exitPath, record.travel + 0.1)[1] - actor.pos[1],
    );
    return;
  }
  if (record.path?.length) {
    const spacing = record.spacing ?? 0.6;
    const slot = queueSlot(world, record);
    const along = slot * spacing;
    const p = pointAtDistance(record.path, along);
    const dx = p[0] - actor.pos[0];
    const dz = p[1] - actor.pos[1];
    const dist = Math.hypot(dx, dz);
    const speed = record.walkSpeed ?? 1.5;
    const step = speed / world.hz;
    if (dist > 0.02) {
      const m = Math.min(1, step / dist);
      actor.pos[0] += dx * m;
      actor.pos[1] += dz * m;
      actor.facing = Math.atan2(dx, dz);
      actor.anim.mode = 'walk';
      actor.anim.speed = speed;
    } else {
      actor.pos[0] = p[0];
      actor.pos[1] = p[1];
      actor.facing = faceAlongQueue(record.path, along);
      actor.anim.mode = 'idle';
      actor.anim.speed = 0;
    }
    actor.vel[0] = 0;
    actor.vel[1] = 0;
    if (record.state !== 'leaving') record.state = slot === 0 ? 'atCounter' : 'queue';
    return;
  }
  actor.vel[0] = 0;
  actor.vel[1] = 0;
}

/**
 * @param {import('../world.js').World} world
 * @param {import('../../contracts.js').Actor} actor
 */
export function stepActor(world, actor) {
  if (actor.kind === 'customer') stepCustomer(world, actor);
  else if (actor.kind === 'helper1') stepHarvester(world, actor);
  else if (actor.kind === 'helper2') stepPorter(world, actor);
}
