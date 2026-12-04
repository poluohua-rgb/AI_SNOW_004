/**
 * OWNER: WP08。解锁只改运行时的 locked 集合，不改 layout.json。
 */

export function openExpansion(world) {
  if (world.flags.expanded) return;
  world.flags.expanded = true;
  const exp = world.layout.expansion ?? {};
  for (const id of exp.reveal ?? []) world.locked.delete(id);
  world.flags.sunkFences = [...(exp.sinkFences ?? [])];
}
