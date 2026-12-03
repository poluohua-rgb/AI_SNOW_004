/**
 * OWNER: WP10。结算页雪花。位置只由 t 决定。
 * 72.40 开始落，尺寸 25–75，透明度 0.35–0.95，三种变体。
 */

const COUNT = 14;

/**
 * 73.97–74.33 一朵大雪花带着光晕从按钮左侧飘到右侧。
 * 中心和直径是相对静止帧（f2235）多出来的亮区：过按钮时宽约 230 px、几乎盖住整颗按钮，
 * 进出两端收到 40–90 px。这就是原片按钮上的那道亮，不是扫光。
 */
const BUTTON_PASS = [
  [2219, 191, 1066, 80],
  [2220, 194, 1055, 90],
  [2221, 211, 1044, 200],
  [2222, 232, 1041, 220],
  [2223, 263, 1037, 230],
  [2224, 309, 1036, 240],
  [2225, 358, 1037, 240],
  [2226, 411, 1035, 240],
  [2227, 461, 1035, 230],
  [2228, 491, 1032, 180],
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
  const alpha = edge <= 0 ? 0 : Math.min(1, edge / 2) * 0.92;
  return {
    index: 0,
    x: x - size / 2,
    y: y - size / 2,
    size,
    alpha,
    variant: 2,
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
    const size = 25 + ((i * 17) % 51);
    const speed = 36 + (i % 5) * 11;
    const sway = Math.sin(fallen * (0.7 + (i % 3) * 0.15) + i) * 18;
    const x = (48 + i * 49 + sway + 720) % 720;
    const y = (i * 91 + fallen * speed) % 1320 - 40;
    flakes.push({
      index: i,
      x,
      y,
      size,
      alpha: 0.35 + (i % 8) * 0.08,
      variant: i % 3,
    });
  }
  return flakes;
}

/** 玩法里的细雪不在这里。保留旧名字，避免别的包还在调。 */
export function flakePosition(index, t) {
  const flake = endcardFlakes(Math.max(t, 72.4))[index % COUNT];
  return [flake.x, flake.y];
}
