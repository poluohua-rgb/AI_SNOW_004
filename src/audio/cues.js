/**
 * 回放音效表。时刻来自 state-tracks.json 的事件（落地帧或生效帧）。
 * 割麦的每一刀原片有、轨道没有逐刀记录：只收下轨道收割窗口里、和原片起音对得上的那些时刻。
 * 结算页在轨道结束（72.2 秒）之后，入场、按钮、三次滑动用原片音轨起音。
 * 77.50 秒之后原片是静音，这里没有尾音。
 */

import tracks from '../timeline/data/state-tracks.json' with { type: 'json' };

/** 第一段、第二段镰刀，原片高频起音，落在轨道的收割窗口里。 */
const SWISH = [
  0.99, 1.19, 1.39, 1.59, 1.83, 2.03, 2.23, 2.39, 2.46, 2.69, 2.93, 3.03, 3.16, 3.4, 3.73, 4.09, 4.33,
  21.36, 21.56, 21.76, 21.99, 22.19, 22.39, 22.63, 22.86, 23.09, 23.33, 23.56, 23.76, 24.03, 24.26,
  24.49, 24.73, 24.93, 25.13, 25.33, 25.56, 25.76, 26.1,
];

/** 割草器展开之后的第三段，起音更密。 */
const WHIR = [
  47.23, 47.46, 47.76, 47.96, 48.19, 48.43, 48.66, 48.79, 49.03, 49.23, 49.49, 49.73, 49.96,
  50.79, 51.13, 51.73, 51.96, 52.16, 52.39, 52.9, 53.57, 53.77, 53.97, 54.17,
];

function push(cues, voice, t, extra = {}) {
  if (!Number.isFinite(t) || t < 0) return;
  cues.push({ voice, t, ...extra });
}

/**
 * @returns {{ voice: string, t: number, step?: number, high?: boolean, light?: boolean }[]}
 */
export function trackCues() {
  /** @type {{ voice: string, t: number, step?: number, high?: boolean, light?: boolean }[]} */
  const cues = [];
  for (const t of SWISH) push(cues, 'swish', t);
  for (const t of WHIR) push(cues, 'whir', t);

  let step = 0;
  let lastPop = -10;
  for (const ev of tracks.events) {
    const q = ev.quantity;
    const land = ev.landFrame != null ? ev.landFrame / 30 : ev.t;
    const gained = typeof ev.delta === 'number' && ev.delta > 0;

    if ((q === 'hero.carry.wheat' || q === 'hero.carry.milk') && gained) {
      if (land - lastPop > 0.5) step = 0;
      if (land - lastPop >= 0.08) {
        push(cues, 'pop', land, { step });
        step = Math.min(8, step + 1);
        lastPop = land;
      }
      continue;
    }
    if (q === 'troughs.shed1' && gained) push(cues, 'thud', land);
    else if (q === 'counters.counter1.milk' && gained) push(cues, 'thud', land);
    else if (q === 'pallets.pallet1.wheat' && gained) push(cues, 'thud', land);
    else if (q === 'pools.pool1.milk' && ev.prevValue === 0 && gained) {
      push(cues, 'whoosh', land);
      push(cues, 'moo', land + 0.12);
    } else if (q === 'hud.cash' && ev.delta > 0) push(cues, 'bell', ev.t);
    else if (q === 'hud.cash' && ev.delta < 0) push(cues, 'click', ev.t);
    else if (q === 'helper1.spawned' || q === 'helper2.spawned') push(cues, 'chord:hire', ev.t);
    else if (q === 'hero.mowerDeployed' && ev.newValue === true) push(cues, 'chord:upgrade', ev.t);
    else if (q === 'zone2.unlocked' && ev.newValue === true) push(cues, 'chord:unlock', ev.t);
  }

  // 原片：72.75 字爆、73.07 徽章、73.50 按钮、74.03 / 75.91 / 77.27 三次滑动。之后没有尾音。
  push(cues, 'ui', 72.75);
  push(cues, 'ui', 73.067, { high: true });
  push(cues, 'button', 73.5);
  push(cues, 'swipe', 73.97);
  push(cues, 'swipe', 75.91, { light: true });
  push(cues, 'swipe', 77.26);

  cues.sort((a, b) => a.t - b.t || a.voice.localeCompare(b.voice));
  return cues;
}
