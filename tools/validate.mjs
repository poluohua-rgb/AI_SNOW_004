/**
 * OWNER: WP12 — 整文件替换成检查点校验。
 * 骨架只确认：seek(77.667) 到达 END_TICK，并且两次哈希相同。
 */
import { END_TICK } from '../src/config/units.js';
import { createWorld } from '../src/sim/world.js';

const a = createWorld();
const b = createWorld();
a.seek(77.667);
b.seek(77.667);
if (a.tick !== END_TICK || b.tick !== END_TICK) {
  console.error(`tick ${a.tick} !== ${END_TICK}`);
  process.exit(1);
}
if (a.hash() !== b.hash()) {
  console.error('hash diverged', a.hash(), b.hash());
  process.exit(1);
}
console.log(`validate placeholder ok tick=${a.tick} t=${a.t.toFixed(6)} hash=${a.hash()}`);
