/**
 * OWNER: WP10。结算页雪花。位置只由 t 决定。
 * 72.40 开始落，尺寸 25–75，透明度 0.35–0.95，三种变体。
 */

const COUNT = 14;

export function endcardFlakes(t) {
  if (t < 72.4) return [];
  const fallen = t - 72.4;
  const flakes = [];
  for (let i = 0; i < COUNT; i += 1) {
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
