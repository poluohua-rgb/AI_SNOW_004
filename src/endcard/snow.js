/**
 * OWNER: WP10。结算页雪花。位置只由 t 决定。
 * 72.40 开始落。环境雪不逐片对齐，数量、大小、下落速度和方向按原片统计：
 * 大约 14 片，直径大约 18–80（中位 44），向下大约 36–90 px/s，略偏右，左右摆。
 */

const COUNT = 14;

/** 直径覆盖原片里能分开的那档：小的不到 25，大的过 70，中位在 40 出头。 */
const SIZES = [18, 24, 28, 32, 36, 38, 42, 46, 50, 56, 62, 68, 74, 80];

/**
 * 73.97–74.33 一朵大雪花带着光晕从按钮左侧飘到右侧。
 * 中心是相对静止帧（f2235）多出来的亮区。亮核过按钮时大约 230 px，
 * 软边还要再淡出去一圈，所以贴图放到大约 280 px。进出两端收到 40–90 px。
 * 这就是原片按钮上的那道亮，不是扫光。
 */
const BUTTON_PASS = [
  [2219, 191, 1066, 80],
  [2220, 194, 1055, 90],
  [2221, 211, 1044, 230],
  [2222, 232, 1041, 256],
  [2223, 263, 1037, 270],
  [2224, 309, 1036, 280],
  [2225, 358, 1037, 280],
  [2226, 411, 1035, 280],
  [2227, 461, 1035, 270],
  [2228, 491, 1032, 210],
  [2229, 513, 1025, 120],
  [2230, 534, 1009, 70],
  [2231, 548, 990, 40],
];

function buttonPass(frame) {
  if (frame < BUTTON_PASS[0][0] || frame > BUTTON_PASS[BUTTON_PASS.length - 1][0]) return null;
  let i = 1;
  while (i < BUTTON_PASS.length && BUTTON_PASS[i][0] < frame) i += 1;
  const a = BUTTON_PASS[i - 1];
  const b = BUTTON_PASS[Math.min(i, BUTTON_PASS.length - 1)];
  const u = b[0] === a[0] ? 0 : (frame - a[0]) / (b[0] - a[0]);
  const x = a[1] + (b[1] - a[1]) * u;
  const y = a[2] + (b[2] - a[2]) * u;
  const size = a[3] + (b[3] - a[3]) * u;
  const edge = Math.min(frame - 2219, 2231 - frame);
  const alpha = edge <= 0 ? 0 : Math.min(1, edge / 2) * 0.75;
  return {
    index: 0,
    x: x - size / 2,
    y: y - size / 2,
    size,
    alpha,
    variant: 3,
    layer: 'front',
  };
}

export function endcardFlakes(t) {
  if (t < 72.4) return [];
  const fallen = t - 72.4;
  const flakes = [];
  const pass = buttonPass(Math.round(t * 30));
  for (let i = 0; i < COUNT; i += 1) {
    if (i === 0 && pass) {
      flakes.push(pass);
      continue;
    }
    const size = SIZES[i];
    const speed = 36 + ((i * 17) % 55);
    const sway = Math.sin(fallen * (0.9 + (i % 4) * 0.25) + i * 1.3) * 28;
    const x = (40 + i * 53 + fallen * 6 + sway + 7200) % 720;
    const y = (i * 97 + fallen * speed) % 1320 - 40;
    const front = size <= 24;
    flakes.push({
      index: i,
      x,
      y,
      size,
      // 大片留在卡片后面，略透；只有不超过 0.25 的小粒可以浮在前景。
      alpha: front ? 0.22 : 0.34 + (i % 4) * 0.04,
      variant: i % 3,
      layer: front ? 'front' : 'back',
    });
  }
  return flakes;
}

/** 玩法里的细雪不在这里。保留旧名字，避免别的包还在调。 */
export function flakePosition(index, t) {
  const flake = endcardFlakes(Math.max(t, 72.4))[index % COUNT];
  return [flake.x, flake.y];
}
