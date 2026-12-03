/**
 * OWNER: WP08 — 整文件替换。
 * createActor 的字段就是 contracts.js 里的 Actor。缺的键会补默认值。
 */

/** @param {Partial<import('../contracts.js').Actor> & { id: string, kind: string }} partial */
export function createActor(partial) {
  return {
    id: partial.id,
    kind: partial.kind,
    body: partial.body ?? 'stout',
    variant: partial.variant ?? /** @type {any} */ (partial.kind),
    pos: partial.pos ? [partial.pos[0], partial.pos[1]] : [0, 0],
    vel: partial.vel ? [partial.vel[0], partial.vel[1]] : [0, 0],
    facing: partial.facing ?? 0,
    tool: partial.tool ?? 'none',
    toolDeployed: partial.toolDeployed ?? false,
    toolSpin: partial.toolSpin ?? 0,
    stacks: partial.stacks ?? {},
    anim: {
      mode: partial.anim?.mode ?? 'idle',
      phase: partial.anim?.phase ?? 0,
      speed: partial.anim?.speed ?? 0,
      carrying: partial.anim?.carrying ?? false,
    },
    glow: partial.glow ?? 0,
    controller: partial.controller ?? 'scripted',
  };
}

/** 光柱余晖在 world 的 animation 系统里按 glowSec 衰减。生成在 spawn.js。 */
export function step(_world, _dt) {}
