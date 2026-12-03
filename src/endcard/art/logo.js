/**
 * OWNER: WP07 — paintLogo(ctx, { t })。
 * WHITEOUT 白色冰雪字，蓝色挤出；第二个 O 是冰块雪花。SURVIVAL 金色描蓝，I 是温度计。
 * 每个字母的墨迹盒按 t73.50 量（屏幕坐标）。on 是该字母在原片里第一次看得见的帧号
 * （f2180–f2200 逐帧对白色/金色字芯），弹出约 2.2 帧，带回弹后落到 1。
 * 画布覆盖 LOGO_CANVAS，比字大一圈，弹入放大时不被裁。
 */
import { HEX } from '../../config/palette.js';
import { DISPLAY_FONT, clamp01, designSpace, ellipse, fitText, roundRect, seeded, snowflakePetals } from './kit.js';

export const LOGO_CANVAS = Object.freeze({ x: 104, y: 96, w: 518, h: 160 });

const BLUE = '#0D7AC5';
const BLUE_DEEP = '#0A5C9E';
const GOLD_OUTLINE = '#1D77B2';
const GOLD_EXTRUDE = '#1A74B2';

const WHITE_LETTERS = [
  { ch: 'W', box: [149, 123, 244, 199], on: 2187 },
  { ch: 'H', box: [248, 122, 292, 172], on: 2182 },
  { ch: 'I', box: [298, 121, 315, 171], on: 2185 },
  { ch: 'T', box: [304, 121, 365, 171], on: 2181 },
  { ch: 'E', box: [366, 122, 404, 172], on: 2180 },
  { ch: 'O', box: [407, 121, 458, 172], on: 2184, block: true },
  { ch: 'U', box: [462, 122, 507, 171], on: 2187 },
  { ch: 'T', box: [511, 122, 575, 196], on: 2183 },
];

const GOLD_LETTERS = [
  { ch: 'S', box: [246, 182, 280, 227], on: 2186 },
  { ch: 'U', box: [283, 184, 320, 226], on: 2187 },
  { ch: 'R', box: [324, 184, 360, 226], on: 2185 },
  { ch: 'V', box: [364, 184, 399, 226], on: 2185 },
  { ch: 'I', box: [400, 180, 421, 225], on: 2190, thermometer: true },
  { ch: 'V', box: [422, 184, 457, 226], on: 2189 },
  { ch: 'A', box: [460, 184, 500, 226], on: 2188 },
  { ch: 'L', box: [504, 184, 533, 226], on: 2188 },
];

export const LOGO_TEXT = `${WHITE_LETTERS.map((l) => l.ch).join('')} ${GOLD_LETTERS.map((l) => l.ch).join('')}`;

const POP_FRAMES = 2.2;

function asBox([x0, y0, x1, y1]) {
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** c=1.9 时峰值约 1.12，然后落回 1。 */
function easeOutBack(u) {
  const c = 1.9;
  const v = u - 1;
  return 1 + (c + 1) * v * v * v + c * v * v;
}

/** 这一帧已经开始弹出的字母数。和原片 f2180–f2200 的可见字数对齐。 */
export function visibleLetterCount(frame) {
  const f = Math.floor(frame + 1e-4);
  let n = 0;
  for (const letter of WHITE_LETTERS) if (f >= letter.on) n += 1;
  for (const letter of GOLD_LETTERS) if (f >= letter.on) n += 1;
  return n;
}

function popState(letter, frame) {
  const age = frame - letter.on;
  if (age < -0.02) return null;
  if (age <= 0) return { scale: 0.28, alpha: 0.9 };
  const u = clamp01(age / POP_FRAMES);
  if (u >= 1) return { scale: 1, alpha: 1 };
  return { scale: Math.max(0.28, easeOutBack(u)), alpha: 1 };
}

function withPop(ctx, box, pop, paint) {
  ctx.save();
  ctx.globalAlpha = pop.alpha;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.translate(cx, cy);
  ctx.scale(pop.scale, pop.scale);
  ctx.translate(-cx, -cy);
  paint();
  ctx.restore();
}

function shifted(box, dx, dy) {
  return { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h };
}

function whiteGlyph(ctx, letter, rnd) {
  const box = asBox(letter.box);
  const fit = fitText(ctx, letter.ch, box, DISPLAY_FONT);
  fit.run(ctx, (c, s) => {
    const g = c.createLinearGradient(0, -75, 0, 0);
    g.addColorStop(0, HEX.white);
    g.addColorStop(0.82, HEX.white);
    g.addColorStop(1, '#EAF4FC');
    c.fillStyle = g;
    c.fillText(s, 0, 0);
  });
  // 雪顶：字的上半是一层亮白积雪，波浪下沿压一道淡蓝阴影。source-atop 只落在已有像素上，
  // 所以先画字面、再画雪，挤出最后用 destination-over 垫到后面。
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const wave = (yy, amp) => {
    ctx.beginPath();
    ctx.moveTo(box.x, box.y - 6);
    ctx.lineTo(box.x + box.w, box.y - 6);
    for (let x = box.x + box.w; x >= box.x; x -= 5) {
      ctx.lineTo(x, yy + Math.sin(x * 0.35 + letter.box[0]) * amp + rnd() * amp);
    }
    ctx.closePath();
  };
  const capY = box.y + Math.min(14, box.h * 0.3);
  wave(capY + 2.4, 1.8);
  ctx.fillStyle = 'rgba(150,200,235,0.6)';
  ctx.fill();
  wave(capY, 1.8);
  ctx.fillStyle = HEX.white;
  ctx.fill();
  ctx.fillStyle = 'rgba(29,123,216,0.14)';
  ctx.fillRect(box.x, box.y + box.h - 3, box.w, 4);
  ctx.globalCompositeOperation = 'destination-over';
  fitText(ctx, letter.ch, shifted(box, 1, 3.5), DISPLAY_FONT).run(ctx, (c, s) => {
    c.fillStyle = BLUE;
    c.fillText(s, 0, 0);
  });
  fitText(ctx, letter.ch, shifted(box, 1.5, 6), DISPLAY_FONT).run(ctx, (c, s) => {
    c.lineJoin = 'round';
    c.strokeStyle = BLUE_DEEP;
    c.lineWidth = 7;
    c.strokeText(s, 0, 0);
    c.fillStyle = BLUE_DEEP;
    c.fillText(s, 0, 0);
  });
  ctx.restore();
}

function iceBlockO(ctx, letter) {
  const box = asBox(letter.box);
  roundRect(ctx, box.x + 1.5, box.y + 6, box.w, box.h, 12);
  ctx.fillStyle = BLUE_DEEP;
  ctx.fill();
  roundRect(ctx, box.x + 1, box.y + 3.5, box.w, box.h, 12);
  ctx.fillStyle = BLUE;
  ctx.fill();
  roundRect(ctx, box.x, box.y, box.w, box.h, 12);
  const g = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
  g.addColorStop(0, HEX.white);
  g.addColorStop(1, '#E0EFFA');
  ctx.fillStyle = g;
  ctx.fill();
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2 + 1;
  roundRect(ctx, cx - 17, cy - 17, 34, 34, 7);
  const ice = ctx.createLinearGradient(cx - 17, cy - 17, cx + 17, cy + 17);
  ice.addColorStop(0, '#D2E6F6');
  ice.addColorStop(1, '#ACC5DD');
  ctx.fillStyle = ice;
  ctx.fill();
  snowflakePetals(ctx, cx, cy, 16, { width: 0.3, rot: Math.PI / 2 });
  ctx.fillStyle = HEX.logoSnowflake;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let k = 0; k < 6; k += 1) {
    const a = Math.PI / 2 + (k * Math.PI) / 3;
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15);
  }
  ctx.stroke();
  ctx.fillStyle = HEX.white;
  ctx.beginPath();
  ctx.moveTo(box.x + 4, box.y + 9);
  for (let x = box.x + 4; x <= box.x + box.w - 4; x += 5) ctx.lineTo(x, box.y + 3 + Math.sin(x) * 1.5);
  ctx.lineTo(box.x + box.w - 4, box.y + 9);
  ctx.closePath();
  ctx.fill();
}

function goldGlyph(ctx, letter) {
  const box = asBox(letter.box);
  const fit = fitText(ctx, letter.ch, box, DISPLAY_FONT);
  fitText(ctx, letter.ch, shifted(box, 0.5, 5), DISPLAY_FONT).run(ctx, (c, s) => {
    c.lineJoin = 'round';
    c.strokeStyle = GOLD_EXTRUDE;
    c.lineWidth = 8;
    c.strokeText(s, 0, 0);
    c.fillStyle = GOLD_EXTRUDE;
    c.fillText(s, 0, 0);
  });
  fit.run(ctx, (c, s) => {
    c.lineJoin = 'round';
    c.strokeStyle = GOLD_OUTLINE;
    c.lineWidth = 7;
    c.strokeText(s, 0, 0);
  });
}

function goldFace(ctx, letter) {
  const box = asBox(letter.box);
  const fit = fitText(ctx, letter.ch, box, DISPLAY_FONT);
  fit.run(ctx, (c, s) => {
    const g = c.createLinearGradient(0, -72, 0, 0);
    g.addColorStop(0, '#FFE37C');
    g.addColorStop(0.45, HEX.logoGold);
    g.addColorStop(1, '#F2C33A');
    c.fillStyle = g;
    c.fillText(s, 0, 0);
  });
  ctx.save();
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w * 0.45, box.h * 0.3);
  ctx.clip();
  fit.run(ctx, (c, s) => {
    c.fillStyle = 'rgba(255,255,255,0.35)';
    c.fillText(s, 0, 0);
  });
  ctx.restore();
}

function thermometer(ctx, letter, glow) {
  const box = asBox(letter.box);
  const tube = { x: box.x + 3, y: box.y, w: 9.5, h: 36 };
  const bulb = { x: box.x + 10.5, y: box.y + box.h - 8.5, r: 8.5 };
  const shape = (dx, dy, grow) => {
    roundRect(ctx, tube.x + dx - grow, tube.y + dy - grow, tube.w + grow * 2, tube.h + grow * 2, tube.w / 2 + grow);
    ctx.fill();
    ellipse(ctx, bulb.x + dx, bulb.y + dy, bulb.r + grow, bulb.r + grow);
    ctx.fill();
  };
  ctx.fillStyle = GOLD_EXTRUDE;
  shape(0.5, 5, 3.5);
  ctx.fillStyle = GOLD_OUTLINE;
  shape(0, 0, 3.2);
  const g = ctx.createLinearGradient(tube.x, 0, tube.x + tube.w, 0);
  g.addColorStop(0, '#FFE892');
  g.addColorStop(1, '#F6C93F');
  ctx.fillStyle = g;
  shape(0, 0, 0);
  ctx.strokeStyle = GOLD_OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const yy of [box.y + 10, box.y + 18, box.y + 26]) {
    ctx.moveTo(tube.x + tube.w - 0.5, yy);
    ctx.lineTo(tube.x + tube.w + 5, yy);
  }
  ctx.stroke();
  ctx.fillStyle = '#E8473A';
  roundRect(ctx, tube.x + 3, tube.y + 18, 3.5, tube.h - 16, 1.7);
  ctx.fill();
  const glint = ctx.createRadialGradient(bulb.x - 1, bulb.y - 1, 0, bulb.x, bulb.y, bulb.r * (1.2 + glow * 1.6));
  glint.addColorStop(0, 'rgba(255,255,248,1)');
  glint.addColorStop(0.35, `rgba(255,250,200,${0.85 + glow * 0.15})`);
  glint.addColorStop(1, 'rgba(255,230,120,0)');
  ctx.fillStyle = glint;
  ellipse(ctx, bulb.x, bulb.y, bulb.r * (1.2 + glow * 1.6), bulb.r * (1.2 + glow * 1.6));
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ellipse(ctx, tube.x + 3, tube.y + 6, 1.3, 3.2);
  ctx.fill();
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ t?: number }} [opts]
 */
export function paintLogo(ctx, { frame = 2200 } = {}) {
  const { width, height } = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  designSpace(ctx, LOGO_CANVAS.x, LOGO_CANVAS.y, LOGO_CANVAS.w, LOGO_CANVAS.h);
  const rnd = seeded(0x5e0);

  for (const letter of WHITE_LETTERS) {
    const pop = popState(letter, frame);
    if (!pop) continue;
    withPop(ctx, asBox(letter.box), pop, () => {
      if (letter.block) iceBlockO(ctx, letter);
      else whiteGlyph(ctx, letter, rnd);
    });
  }

  // 金字先整体画挤出和描边，再画填色，免得相邻字母的描边压到前一个字的金面。
  const shown = GOLD_LETTERS.map((letter) => ({ letter, pop: popState(letter, frame) })).filter((g) => g.pop);
  for (const { letter, pop } of shown) {
    if (letter.thermometer) continue;
    withPop(ctx, asBox(letter.box), pop, () => goldGlyph(ctx, letter));
  }
  for (const { letter, pop } of shown) {
    if (letter.thermometer) continue;
    withPop(ctx, asBox(letter.box), pop, () => goldFace(ctx, letter));
  }
  const settled = shown.find((g) => g.letter.thermometer);
  if (settled) {
    withPop(ctx, asBox(settled.letter.box), settled.pop, () => thermometer(ctx, settled.letter, settled.pop.scale - 1));
  }
  ctx.restore();
}
