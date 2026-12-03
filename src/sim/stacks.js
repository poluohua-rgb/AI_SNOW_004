/**
 * OWNER: WP08 — 整文件替换。槽位公式是架构 §4.3 的堆叠约定，测试锁在 test/core/slots.test.js。
 * 如果要改公式，先改测试再改这里，并告诉协调者。
 *
 * slotLocal 返回相对锚点的 [x, y, z]，还没加 anchor.offset，也没旋转。
 * y 向上。column 从 0 开始往上叠。
 */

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
    default:
      return [0, 0, 0];
  }
}

/**
 * 把槽位变到世界坐标。anchorWorld 是锚点原点，rotY 只对 world 锚点有意义。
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

/** 占位。WP08 在这里维护 sway 弹簧。 */
export function step(_world, _dt) {}
