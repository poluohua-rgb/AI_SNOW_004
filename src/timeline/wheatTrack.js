/**
 * 回放麦田的逐丛状态。数据在 data/wheat-track.json，由 tools/wheat-track-build.mjs
 * 从原片逐丛看出来。可玩模式不读这里。
 *
 * cycles 里每一行是 [tuftIndex, cutFrame, sproutFrame, fullFrame, filmed]，
 * tuftIndex 是 data/layout.json wheatFields[0].tufts 的下标。帧号从 0 起，除以 fps 得到秒。
 * sprout / full 为 -1 表示到片尾都没长回来。同一丛可以有多行，按 cutFrame 先后：
 * 长成 → 割倒（裸地，没有茬）→ 冒芽 → 再次长成。没有记录的丛整段都是长成。
 * cutFrame 为 0 表示开场已经是割过的，不喷碎屑。
 */

import track from './data/wheat-track.json' with { type: 'json' };
import layout from '../../data/layout.json' with { type: 'json' };

const FPS = track.fps || 30;
const STUBBLE = track.stubbleScale ?? 0;
const GROW = track.growSec > 0 ? track.growSec : 0.17;
const field = (layout.wheatFields ?? []).find((f) => f.id === (track.fieldId ?? 'field1')) ?? layout.wheatFields?.[0];
const TUFTS = field?.tufts ?? [];

/** @type {Map<number, { cut: number, sprout: number|null, full: number|null }[]>} */
const byTuft = new Map();
/** @type {{ t: number, x: number, z: number, index: number, fieldId: string }[]} */
const cuts = [];

for (const row of track.cycles ?? []) {
  const [index, cut, sprout, full] = row;
  const cycle = {
    cut: cut / FPS,
    sprout: sprout < 0 ? null : sprout / FPS,
    full: full < 0 ? null : full / FPS,
  };
  let list = byTuft.get(index);
  if (!list) {
    list = [];
    byTuft.set(index, list);
  }
  list.push(cycle);
  const tuft = TUFTS[index];
  if (cut > 0 && tuft) {
    cuts.push({ t: cycle.cut, x: tuft[0], z: tuft[1], index, fieldId: track.fieldId ?? 'field1' });
  }
}
for (const list of byTuft.values()) list.sort((a, b) => a.cut - b.cut);
cuts.sort((a, b) => a.t - b.t);

/**
 * @param {{ cut: number, sprout: number|null, full: number|null }[]} cycles 按 cut 升序
 * @param {number} t
 * @param {number} [stubble]
 * @param {number} [growSec] 没拍到长成时，冒芽到长成的时长
 */
export function scaleAt(cycles, t, stubble = STUBBLE, growSec = GROW) {
  let scale = 1;
  for (const cycle of cycles) {
    if (t < cycle.cut) break;
    const sprout = cycle.sprout;
    if (sprout == null || t < sprout) {
      scale = stubble;
      continue;
    }
    const full = cycle.full == null ? sprout + growSec : cycle.full;
    if (t >= full) {
      scale = 1;
      continue;
    }
    // 原片冒芽是几帧里从地里弹出来，先快后慢
    const u = (t - sprout) / Math.max(1 / FPS, full - sprout);
    const k = 1 - (1 - u) * (1 - u);
    scale = stubble + (1 - stubble) * k;
  }
  return scale;
}

/** 回放里第 index 丛（layout.wheatFields[0].tufts 的下标）的整体缩放。1 是长成，0 是割后的裸地。 */
export function filmedTuftScale(index, t) {
  const list = byTuft.get(index);
  return list ? scaleAt(list, t) : 1;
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
  growSec: GROW,
  regrowSec: track.regrowSec ?? null,
  stubbleScale: STUBBLE,
  note: track.note ?? '',
  tufts: byTuft.size,
  cuts: cuts.length,
});
