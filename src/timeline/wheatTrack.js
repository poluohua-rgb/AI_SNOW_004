/**
 * 回放麦田的逐丛状态。数据在 data/wheat-track.json，由 tools/wheat-track-build.mjs
 * 从原片反投影写出来。可玩模式不读这里。
 *
 * cycles 里每一行是 [ix, iz, cutFrame, sproutFrame, fullFrame]。
 * 帧号从 0 起，除以 fps 得到秒。sprout / full 为 -1 表示原片里没看到这一阶段。
 * 同一格可以有多行，按 cutFrame 先后：长成 → 割倒（裸地，茬）→ 冒芽 → 再次长成。
 * 没有记录的格子整段都是长成。cutFrame 为 0 表示开场已经是割过的，不喷碎屑。
 */

import track from './data/wheat-track.json' with { type: 'json' };

const FPS = track.fps || 30;
const STUBBLE = track.stubbleScale ?? 0;
const REGROW = track.regrowSec > 0 ? track.regrowSec : 6.5;

/** @type {Map<number, { cut: number, sprout: number|null, full: number|null }[]>} */
const byCell = new Map();
/** @type {{ t: number, x: number, z: number, index: number, fieldId: string }[]} */
const cuts = [];

for (const row of track.cycles ?? []) {
  const ix = row[0];
  const iz = row[1];
  const key = iz * track.nx + ix;
  const cycle = {
    cut: row[2] / FPS,
    sprout: row[3] < 0 ? null : row[3] / FPS,
    full: row[4] < 0 ? null : row[4] / FPS,
  };
  let list = byCell.get(key);
  if (!list) {
    list = [];
    byCell.set(key, list);
  }
  list.push(cycle);
  if (row[2] > 0) {
    cuts.push({
      t: cycle.cut,
      x: track.x0 + ix * track.step,
      z: track.z0 + iz * track.step,
      index: key,
      fieldId: track.fieldId ?? 'field1',
    });
  }
}
for (const list of byCell.values()) list.sort((a, b) => a.cut - b.cut);
cuts.sort((a, b) => a.t - b.t);

/**
 * @param {{ cut: number, sprout: number|null, full: number|null }[]} cycles 按 cut 升序
 * @param {number} t
 * @param {number} [stubble]
 * @param {number} [regrowSec]
 */
export function scaleAt(cycles, t, stubble = STUBBLE, regrowSec = REGROW) {
  let scale = 1;
  for (const cycle of cycles) {
    if (t < cycle.cut) break;
    const sprout = cycle.sprout;
    if (sprout == null || t < sprout) {
      scale = stubble;
      continue;
    }
    const full = cycle.full == null ? sprout + regrowSec : cycle.full;
    if (t >= full) {
      scale = 1;
      continue;
    }
    const u = (t - sprout) / Math.max(1 / FPS, full - sprout);
    const k = u * u * (3 - 2 * u);
    scale = stubble + (1 - stubble) * k;
  }
  return scale;
}

function cellScale(ix, iz, t) {
  if (ix < 0 || iz < 0 || ix >= track.nx || iz >= track.nz) return null;
  const list = byCell.get(iz * track.nx + ix);
  if (!list) return null;
  return scaleAt(list, t);
}

/** 回放里这一丛的整体缩放。1 是长成，0 是割后的裸地。没扫到的远处按长成外推。 */
export function filmedTuftScale(x, z, t) {
  const ix = Math.round((x - track.x0) / track.step);
  const iz = Math.round((z - track.z0) / track.step);
  const center = cellScale(ix, iz, t);
  return center == null ? 1 : center;
}

/**
 * 这一小段时间里原片真正被割掉的丛，新的在前。
 * 用来把碎屑放在被割的那一丛上，而不是放在模拟半径扫到的格子上。
 */
export function filmedCutsSince(t, life) {
  const t0 = t - life;
  let lo = 0;
  let hi = cuts.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cuts[mid].t <= t0) lo = mid + 1;
    else hi = mid;
  }
  const out = [];
  for (let i = cuts.length - 1; i >= lo; i -= 1) {
    if (cuts[i].t > t) continue;
    out.push(cuts[i]);
  }
  return out;
}

export const wheatTrackMeta = Object.freeze({
  schema: track.schema,
  fps: FPS,
  regrowSec: REGROW,
  stubbleScale: STUBBLE,
  note: track.note ?? '',
  cells: byCell.size,
  cuts: cuts.length,
});
