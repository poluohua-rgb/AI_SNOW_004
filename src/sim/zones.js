/**
 * OWNER: WP08。交互区用 layout.zones 的 shape。锁着的工位不算人进去。
 */

import { Events } from '../contracts.js';
import { containsShape } from './geom.js';

export function step(world) {
  for (const zone of world.zones) {
    const now = [];
    if (world.stationOpen(zone.stationId)) {
      for (const actor of world.actors) {
        if (containsShape(zone.shape, actor.pos[0], actor.pos[1])) now.push(actor.id);
      }
    }
    const prev = zone.occupants;
    for (const id of now) {
      if (!prev.includes(id)) {
        world.bus.emit(Events.ZONE_ENTER, { zoneId: zone.id, actorId: id, t: world.t });
      }
    }
    for (const id of prev) {
      if (!now.includes(id)) {
        world.bus.emit(Events.ZONE_EXIT, { zoneId: zone.id, actorId: id, t: world.t });
      }
    }
    zone.occupants = now;
    const active = now.length > 0;
    if (active !== zone.active) {
      zone.active = active;
      world.bus.emit(Events.ZONE_ACTIVE, { zoneId: zone.id, active, t: world.t });
    }
  }
}
