/**
 * OWNER: WP08。帮手出生点来自麦田格子或售卖区中心，不写死坐标。
 * 回放有关键帧时跟着轨迹走，试玩用 AI。
 */

import { Events } from '../contracts.js';
import { createActor } from './actors.js';
import { cellXZ } from './wheat.js';
import { openZone, zoneCenter } from './query.js';
import { createCarryStacks } from './stacks.js';

export function spawnHelper(world, who, pos) {
  if (!who) return null;
  const existing = world.actor(who);
  if (existing) {
    existing.glow = 1;
    return existing;
  }
  const point = pos ?? helperPoint(world, who);
  const track = world.helperKeys?.[who];
  const actor = createActor({
    id: who,
    kind: who,
    body: who === 'helper2' ? 'slim' : 'stout',
    variant: who,
    controller: world.mode === 'play' || !track?.length ? 'ai' : 'scripted',
    pos: point,
    tool: who === 'helper1' ? 'scythe3' : 'none',
    toolDeployed: who === 'helper1',
    glow: 1,
  });
  world.actors.push(actor);
  createCarryStacks(world, actor);
  world.bus.emit(Events.HIRE, { actorId: who, t: world.t });
  world.bus.emit(Events.VFX_PILLAR, { actorId: who, kind: 'hire', t: world.t });
  return actor;
}

function helperPoint(world, who) {
  if (who === 'helper2') {
    const zone = openZone(world, 'sell') ?? openZone(world, 'sellStand');
    const center = zoneCenter(zone);
    if (center) return center;
  }
  const field = world.fields[0];
  if (field) {
    for (let i = 0; i < field.polygonMask.length; i += 1) {
      if (!field.polygonMask[i]) continue;
      return cellXZ(field, i);
    }
  }
  return [0, 0];
}
