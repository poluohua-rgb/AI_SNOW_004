/**
 * OWNER: WP10。背景模糊。缩放保持 1.00。blurPx 是高斯 σ（像素）。
 * 同一片麦田（x=500..700, y=0..120）上，原片 f2162→f2176 的水平梯度衰减是 28.6 倍。
 * 复刻麦穗更粗，要把衰减调到同一个倍数，稳态 σ 是 17.6（着色器比 cv2 略弱），不是把原片自身拟合的 11 直接套上来。
 * f2163（72.10s）起糊，f2176（72.53s）收到稳态。
 */

/** @type {[number, number][]} 时间（秒）→ 高斯 σ（px） */
const SIGMA_KEYS = [
  [2162 / 30, 0],
  [2163 / 30, 0.8],
  [2164 / 30, 1.6],
  [2165 / 30, 2],
  [2166 / 30, 2.6],
  [2167 / 30, 3.6],
  [2168 / 30, 5.2],
  [2169 / 30, 6.2],
  [2170 / 30, 7.6],
  [2171 / 30, 9.8],
  [2172 / 30, 11.8],
  [2173 / 30, 13.8],
  [2174 / 30, 14.6],
  [2175 / 30, 16.2],
  [2176 / 30, 17.6],
];

export const BLUR_T0 = 2163 / 30;
export const BLUR_SIGMA = 17.6;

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
