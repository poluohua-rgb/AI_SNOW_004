/**
 * OWNER: WP08。槽位公式是架构 §4.3，测试锁在 test/core。
 * slotLocal 返回相对锚点的 [x, y, z]，还没加 anchor.offset，也没旋转。
 * y 向上。column 从 0 开始往上叠。
 */

import { BODY, STACK } from '../config/units.js';
import { damp } from '../core/math.js';

/**
 * @param {import('../contracts.js').Stack['layout']} layout
 * @param {number} slot
 * @returns {[number, number, number]}
 */
export function slotLocal(layout, slot) {
  const i = Math.max(0, slot | 0);
  switch (layout.kind) {
    case 'column':
      return [0, i * layout.dy, 0];
    case 'columns': {
      const col = i % layout.cols;
      const row = Math.floor(i / layout.cols);
      const x = (col - (layout.cols - 1) / 2) * layout.dx;
      return [x, row * layout.dy, 0];
    }
    case 'grid': {
      const col = i % layout.nx;
      const rest = Math.floor(i / layout.nx);
      const depth = rest % layout.nz;
      const layer = Math.floor(rest / layout.nz);
      const x = (col - (layout.nx - 1) / 2) * layout.dx;
      const z = (depth - (layout.nz - 1) / 2) * layout.dz;
      return [x, layer * layout.dy, z];
    }
    case 'row': {
      const n = layout.n;
      const x = (i - (n - 1) / 2) * layout.dx;
      return [x, 0, 0];
    }
    case 'layers': {
      const n = Math.max(1, layout.n | 0);
      const layer = Math.floor(i / n);
      const j = i % n;
      const x = (j - (n - 1) / 2) * layout.dx;
      return [x, layer * layout.dy, 0];
    }
    case 'scatter': {
      const pts = layout.points ?? [];
      const p = pts.length ? pts[i % pts.length] : [0, 0, 0];
      const layer = pts.length ? Math.floor(i / pts.length) : 0;
      return [p[0], layer * (layout.dy ?? 0.02), p[1]];
    }
    default:
      return [0, 0, 0];
  }
}

/**
 * 把槽位变到世界坐标。anchorWorld 是锚点原点，rotY 只绕 Y 转局部 xz。
 * @param {[number, number, number]} anchorWorld
 * @param {number} rotY
 * @param {import('../contracts.js').Stack['layout']} layout
 * @param {number} slot
 */
export function slotWorld(anchorWorld, rotY, layout, slot) {
  const [x, y, z] = slotLocal(layout, slot);
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  return [anchorWorld[0] + x * c + z * s, anchorWorld[1] + y, anchorWorld[2] - x * s + z * c];
}

/** 演员局部 +Z 为前向 (sin θ, 0, cos θ)，+X 为右。 */
export function anchorWorld(world, stack) {
  if (stack.anchor.kind === 'world') return stack.anchor.pos;
  const actor = world.actor(stack.anchor.actorId);
  if (!actor) return [0, 0, 0];
  const [ox, oy, oz] = stack.anchor.offset;
  const facing = actor.facing;
  const fx = Math.sin(facing);
  const fz = Math.cos(facing);
  const rx = Math.cos(facing);
  const rz = -Math.sin(facing);
  return [
    actor.pos[0] + rx * ox + fx * oz,
    oy,
    actor.pos[1] + rz * ox + fz * oz,
  ];
}

export function stackSlotPos(world, stack, slot) {
  if (stack.anchor.kind === 'world') {
    return slotWorld(stack.anchor.pos, stack.anchor.rotY ?? 0, stack.layout, slot);
  }
  const actor = world.actor(stack.anchor.actorId);
  return slotWorld(anchorWorld(world, stack), actor ? actor.facing : 0, stack.layout, slot);
}

export function addStack(world, stack) {
  stack.items = stack.items ?? [];
  stack.reserved = stack.reserved ?? 0;
  stack.sway = stack.sway ?? { k: 12, damping: 4, lag: [] };
  world.stacks.push(stack);
  world.stackById.set(stack.id, stack);
  return stack.id;
}

export function stackCount(world, id) {
  if (!id) return 0;
  const stack = world.stack(id);
  return stack ? stack.items.length : 0;
}

export function countItems(world, type, state) {
  let n = 0;
  for (const item of world.items) {
    if (type && item.type !== type) continue;
    if (state) {
      if (item.state === state) n += 1;
    } else if (item.state !== 'consumed') n += 1;
  }
  return n;
}

export function makeItem(world, type, pos) {
  const item = {
    id: `item-${world.nextId}`,
    type,
    state: 'loose',
    pos: [pos[0], pos[1], pos[2] ?? 0],
    rotY: 0,
  };
  world.nextId += 1;
  world.items.push(item);
  world.itemById.set(item.id, item);
  return item;
}

/** 直接放进堆里。测试和开局填库存用，不经过飞行。 */
export function addStacked(world, stackId, type, n = 1) {
  const stack = world.stack(stackId);
  if (!stack) return [];
  const made = [];
  for (let i = 0; i < n; i += 1) {
    if (stack.capacity != null && stack.items.length >= stack.capacity) break;
    const slot = stack.items.length;
    const item = makeItem(world, type, stackSlotPos(world, stack, slot));
    item.state = 'stacked';
    item.stackId = stack.id;
    item.slot = slot;
    stack.items.push(item.id);
    made.push(item);
  }
  return made;
}

export function createCarryStacks(world, actor) {
  const body = BODY[actor.body] ?? BODY.stout;
  const offset = [body.backAnchor[0], body.backAnchor[1], body.backAnchor[2]];
  const anchor = { kind: 'actor', actorId: actor.id, offset };
  actor.stacks = {
    bale: addStack(world, {
      id: `${actor.id}:bale`,
      type: 'bale',
      anchor: { kind: 'actor', actorId: actor.id, offset: [...offset] },
      layout: { kind: 'column', dy: STACK.bale.dy },
    }),
    milk: addStack(world, {
      id: `${actor.id}:milk`,
      type: 'milk',
      anchor: { kind: 'actor', actorId: actor.id, offset: [...offset] },
      layout: { kind: 'columns', cols: 2, dx: STACK.milk.dx, dy: STACK.milk.dy },
    }),
    cash: addStack(world, {
      id: `${actor.id}:cash`,
      type: 'cash',
      anchor,
      layout: { kind: 'column', dy: STACK.cash.dy },
    }),
  };
  return actor.stacks;
}

/** 背着的堆随速度轻轻滞后。只动演员锚点，地面堆不动。 */
export function step(world, dt) {
  for (const stack of world.stacks) {
    if (stack.anchor.kind !== 'actor') continue;
    const actor = world.actor(stack.anchor.actorId);
    const speed = actor ? Math.hypot(actor.vel[0], actor.vel[1]) : 0;
    const target = Math.min(0.15, speed * 0.02);
    const lag = stack.sway.lag;
    const n = stack.items.length;
    while (lag.length < n) lag.push(0);
    if (lag.length > n) lag.length = n;
    let prev = target;
    for (let i = 0; i < n; i += 1) {
      lag[i] = damp(lag[i], prev, 0.12, dt);
      prev = lag[i];
    }
  }
}
