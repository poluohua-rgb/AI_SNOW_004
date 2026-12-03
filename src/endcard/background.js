/**
 * OWNER: WP10。背景模糊。缩放保持 1.00。blurPx 是高斯 σ（像素）。
 * 麦穗条纹衰减给出 σ=17.6，但结算页顶带的水平梯度（原片 0.71，复刻 0.41）说明 17.6 偏糊。
 * 原片自身顶带拟合约 11.3；把 σ 按 0.75 收到 13.2，落在两者之间。f2163（72.10s）起糊，f2176（72.53s）收到稳态。
 */

/** @type {[number, number][]} 时间（秒）→ 高斯 σ（px） */
const SIGMA_KEYS = [
  [2162 / 30, 0],
  [2163 / 30, 0.6],
  [2164 / 30, 1.2],
  [2165 / 30, 1.5],
  [2166 / 30, 1.95],
  [2167 / 30, 2.7],
  [2168 / 30, 3.9],
  [2169 / 30, 4.65],
  [2170 / 30, 5.7],
  [2171 / 30, 7.35],
  [2172 / 30, 8.85],
  [2173 / 30, 10.35],
  [2174 / 30, 10.95],
  [2175 / 30, 12.15],
  [2176 / 30, 13.2],
];

export const BLUR_T0 = 2163 / 30;
export const BLUR_SIGMA = 13.2;

function sigmaAt(t) {
  if (t <= SIGMA_KEYS[0][0]) return 0;
  const last = SIGMA_KEYS[SIGMA_KEYS.length - 1];
  if (t >= last[0]) return last[1];
  for (let i = 1; i < SIGMA_KEYS.length; i += 1) {
    if (t <= SIGMA_KEYS[i][0]) {
      const [t0, s0] = SIGMA_KEYS[i - 1];
      const [t1, s1] = SIGMA_KEYS[i];
      return s0 + (s1 - s0) * ((t - t0) / (t1 - t0));
    }
  }
  return last[1];
}

export function backgroundState(t) {
  return { blurPx: sigmaAt(t), zoom: 1, veil: 0 };
}
