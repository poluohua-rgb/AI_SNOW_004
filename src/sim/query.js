/**
 * OWNER: WP08。按布局字段找还开着的工位和交互区，不写死 id 以外的位置。
 */

export function openZone(world, kind) {
  return world.zones.find((zone) => zone.kind === kind && world.stationOpen(zone.stationId)) ?? null;
}

export function openStation(world, type) {
  return world.stations.find((station) => station.type === type && world.stationOpen(station.id)) ?? null;
}

export function zoneCenter(zone) {
  const center = zone?.shape?.center;
  if (!center) return null;
  return [center[0], center[1]];
}
