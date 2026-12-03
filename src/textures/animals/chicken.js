/**
 * OWNER: WP04
 * 胖鸡图集（512×512，每只一张，种子只微调羽色和羽片排布）+ 木巢贴图（256×256）。
 *
 * 对照 t72.00（f=2160）：头、颈、胸前是一整片光滑的饱和橙（#F7841A），下腹与两侧奶黄（#EEB86C）
 * 大片鳞羽、羽缘金褐，翅膀金黄（#EEAA2A）、羽尖带橙，尾羽橙红（#E2622E）方头成簇，冠和肉垂红，
 * 喙黄，爪灰褐。羽片上沿压暗、中间提亮，描一道深一号的羽缘，叠细羽枝笔触。
 */

import { getTexture } from '../texCache.js';
import { HEX } from '../../config/palette.js';
import { hexRgb, mix, softBlob, tint, tone } from '../characters/paint.js';

export const CHICKEN_ATLAS = Object.freeze([512, 512]);

const R = (x, y, w, h) => Object.freeze({ x, y, w, h });

/**
 * BODY：车床体展开，u = 0 / 1 在背后（接缝藏在尾羽下），0.5 在胸前；v 由下往上。
 * HEAD：球面展开，u = 0.5 在脸正前。
 */
export const CHICKEN_REGION = Object.freeze({
  BODY: R(0, 0, 512, 256),
  HEAD: R(0, 256, 256, 160),
  WING: R(256, 256, 256, 128),
  TAIL: R(256, 384, 128, 128),
  COMB: R(384, 384, 64, 64),
  BEAK: R(448, 384, 64, 64),
  EYE: R(384, 448, 64, 64),
  PUPIL: R(448, 448, 64, 64),
  FEET: R(0, 416, 128, 96),
  WATTLE: R(128, 416, 64, 48),
});

/** 胸前橙色“围兜”的下沿（v），两侧到背后升高到 ORANGE_SIDE_V。 */
const ORANGE_FRONT_V = 0.58;
const ORANGE_SIDE_V = 1.5;
const FEET = '#8A7A6A';
/** t72.00 实测亮面：颈胸 #F88513，下腹奶黄 #ECB26B，翅膀金黄 #EDA51D，尾羽 #E2622E。 */
const CHEST = '#F7841A';
const BELLY = '#EEB86C';
const WING = '#EEAA2A';
const TAIL = '#E2622E';

function toHex(c) {
  return `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
}

function lerpHex(a, b, t) {
  return toHex(mix(hexRgb(a), hexRgb(b), t));
}

function lighter(hex, t) {
  return lerpHex(hex, '#FFFFFF', t);
}

/** 一片鳞羽：圆头朝下的 U 形，中间亮、上沿暗，一道羽缘，几根羽枝。 */
function scale(ctx, rng, x, y, w, h, hex, edgeHex) {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y - h * 0.2);
  ctx.lineTo(x - w / 2, y + h * 0.35);
  ctx.quadraticCurveTo(x - w / 2, y + h, x, y + h);
  ctx.quadraticCurveTo(x + w / 2, y + h, x + w / 2, y + h * 0.35);
  ctx.lineTo(x + w / 2, y - h * 0.2);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, y - h * 0.2, 0, y + h);
  g.addColorStop(0, tone(hex, 0.86));
  g.addColorStop(0.55, tint(hex, 0.08));
  g.addColorStop(1, hex);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = edgeHex;
  ctx.stroke();
  ctx.clip();
  ctx.lineWidth = 0.8;
  ctx.strokeStyle = tone(hex, 0.8, 0.55);
  for (let k = -2; k <= 2; k += 1) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + k * w * 0.18 + (rng() - 0.5) * 2, y + h * 0.95);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.18, y + h * 0.25);
  ctx.quadraticCurveTo(x - w * 0.1, y + h * 0.7, x + w * 0.05, y + h * 0.82);
  ctx.stroke();
  ctx.restore();
}

function paintBody(ctx, rng, look) {
  const r = CHICKEN_REGION.BODY;
  // 底色：下奶黄、上橙，胸前橙色往下多伸一截。
  const img = ctx.createImageData(r.w, r.h);
  const belly = hexRgb(look.belly);
  const head = hexRgb(look.orange);
  for (let j = 0; j < r.h; j += 1) {
    const v = 1 - j / r.h;
    for (let i = 0; i < r.w; i += 1) {
      const u = i / r.w;
      const front = Math.cos((u - 0.5) * Math.PI * 2) * 0.5 + 0.5;
      const edge = ORANGE_SIDE_V + (ORANGE_FRONT_V - ORANGE_SIDE_V) * front ** 2.2;
      const t = Math.min(1, Math.max(0, (v - edge) / 0.09 + 0.5));
      const c = mix(belly, head, t);
      const k = (j * r.w + i) * 4;
      img.data[k] = c[0];
      img.data[k + 1] = c[1];
      img.data[k + 2] = c[2];
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, r.x, r.y);
  // 鳞羽：从下往上逐排画，上排盖住下排的根部。每排错半片。
  ctx.save();
  ctx.beginPath();
  ctx.rect(r.x, r.y, r.w, r.h);
  ctx.clip();
  const rows = 7;
  for (let row = 0; row < rows; row += 1) {
    const v = 0.04 + (row / rows) * 0.92;
    const y = r.y + r.h * (1 - v) - 16;
    const fw = 58 - row * 2;
    const n = Math.ceil(r.w / fw) + 1;
    for (let i = 0; i < n; i += 1) {
      const u = (i + (row % 2) * 0.5) / (n - 1);
      const x = r.x + u * r.w + (rng() - 0.5) * 4;
      const front = Math.cos((u - 0.5) * Math.PI * 2) * 0.5 + 0.5;
      const edge = ORANGE_SIDE_V + (ORANGE_FRONT_V - ORANGE_SIDE_V) * front ** 2.2;
      const orange = v > edge;
      const hex = orange
        ? lerpHex(look.orange, look.orangeLight, rng() * 0.5)
        : lerpHex(look.belly, look.wing, rng() * 0.35);
      const edgeHex = orange ? tone(look.orange, 0.82, 0.4) : tone(look.wing, 0.62, 0.75);
      if (!orange) scale(ctx, rng, x, y, fw * 1.05, fw * 0.9, hex, edgeHex);
    }
  }
  ctx.restore();
  // 胸前一团柔光、肚底压暗、背上一道暗（受光在上）。
  softBlob(ctx, r.x + r.w * 0.5, r.y + r.h * 0.45, 90, 70, 'rgba(255,235,190,0.35)');
  const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, 'rgba(255,255,255,0.08)');
  g.addColorStop(0.7, 'rgba(120,50,0,0)');
  g.addColorStop(1, 'rgba(120,50,0,0.28)');
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y, r.w, r.h);
}

function paintHead(ctx, rng, look) {
  const r = CHICKEN_REGION.HEAD;
  const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, tint(look.orange, 0.12));
  g.addColorStop(0.55, look.orange);
  g.addColorStop(1, tone(look.orange, 0.88));
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  // 细绒羽：短笔触，向后（u 远离 0.5）向下。
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 420; i += 1) {
    const x = r.x + rng() * r.w;
    const y = r.y + rng() * r.h;
    const away = Math.sign(x - (r.x + r.w / 2)) || 1;
    const a = Math.PI / 2 - away * 0.6 + (rng() - 0.5) * 0.6;
    const l = 4 + rng() * 6;
    const pick = rng();
    ctx.strokeStyle = pick < 0.45 ? tint(look.orange, 0.14, 0.3) : pick < 0.9 ? tone(look.orange, 0.88, 0.32) : 'rgba(255,230,190,0.2)';
    ctx.lineWidth = 0.9 + rng() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.restore();
  // 胸前一块亮橙（原片颈胸受光处最饱和）。
  softBlob(ctx, r.x + r.w * 0.5, r.y + r.h * 0.7, 70, 40, 'rgba(255,150,30,0.45)');
}

function paintWing(ctx, rng, look) {
  const r = CHICKEN_REGION.WING;
  // 球面展开：v 上沿是翅根，下沿是羽尖。一条条主羽（竖条）+ 覆羽鳞片。
  const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, look.wing);
  g.addColorStop(0.6, tint(look.wing, 0.12));
  g.addColorStop(1, look.orangeLight);
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  const n = 16;
  for (let i = 0; i < n; i += 1) {
    const x = r.x + (i + 0.5) * (r.w / n);
    const top = r.y + r.h * 0.38;
    const w = r.w / n;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, top);
    ctx.lineTo(x - w * 0.5, r.y + r.h - 8);
    ctx.quadraticCurveTo(x, r.y + r.h + 4, x + w * 0.5, r.y + r.h - 8);
    ctx.lineTo(x + w * 0.5, top);
    const fg = ctx.createLinearGradient(0, top, 0, r.y + r.h);
    fg.addColorStop(0, tint(look.wing, 0.1));
    fg.addColorStop(0.7, look.wing);
    fg.addColorStop(1, look.orange);
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = tone(look.wing, 0.72, 0.9);
    ctx.stroke();
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = tone(look.wing, 0.8, 0.7);
    ctx.beginPath();
    ctx.moveTo(x, top + 4);
    ctx.lineTo(x + (rng() - 0.5) * 2, r.y + r.h - 6);
    ctx.stroke();
  }
  for (let row = 0; row < 3; row += 1) {
    const y = r.y + row * 14 - 4;
    const fw = 22;
    for (let x = r.x + (row % 2) * fw * 0.5; x < r.x + r.w + fw; x += fw) {
      scale(ctx, rng, x, y, fw, 20, lerpHex(look.wing, look.bellyLight, rng() * 0.5), tone(look.wing, 0.74, 0.85));
    }
  }
}

function paintTail(ctx, rng, look) {
  const r = CHICKEN_REGION.TAIL;
  const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, tone(look.tail, 0.7));
  g.addColorStop(0.5, look.tail);
  g.addColorStop(1, tint(look.tail, 0.22));
  ctx.fillStyle = g;
  ctx.fillRect(r.x, r.y, r.w, r.h);
  // 羽轴 + 斜羽枝。
  ctx.save();
  ctx.lineCap = 'round';
  const cx = r.x + r.w / 2;
  ctx.strokeStyle = tint(look.tail, 0.4, 0.9);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx, r.y);
  ctx.lineTo(cx, r.y + r.h);
  ctx.stroke();
  for (let y = r.y + 4; y < r.y + r.h; y += 4) {
    for (const s of [-1, 1]) {
      ctx.strokeStyle = rng() < 0.5 ? tone(look.tail, 0.78, 0.7) : tint(look.tail, 0.18, 0.6);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, y);
      ctx.lineTo(cx + s * r.w * 0.48, y - 10 - rng() * 4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function paintSmall(ctx, rng) {
  const c = CHICKEN_REGION.COMB;
  const cg = ctx.createRadialGradient(c.x + c.w * 0.4, c.y + c.h * 0.35, 2, c.x + c.w / 2, c.y + c.h / 2, c.w * 0.6);
  cg.addColorStop(0, tint(HEX.comb, 0.35));
  cg.addColorStop(0.5, HEX.comb);
  cg.addColorStop(1, tone(HEX.comb, 0.7));
  ctx.fillStyle = cg;
  ctx.fillRect(c.x, c.y, c.w, c.h);
  const wt = CHICKEN_REGION.WATTLE;
  ctx.fillStyle = cg;
  ctx.fillRect(wt.x, wt.y, wt.w, wt.h);
  softBlob(ctx, wt.x + wt.w * 0.4, wt.y + wt.h * 0.4, 14, 10, 'rgba(255,190,190,0.5)');

  const b = CHICKEN_REGION.BEAK;
  const bg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  bg.addColorStop(0, tint(HEX.beak, 0.3));
  bg.addColorStop(0.6, HEX.beak);
  bg.addColorStop(1, tone(HEX.beak, 0.78));
  ctx.fillStyle = bg;
  ctx.fillRect(b.x, b.y, b.w, b.h);

  const e = CHICKEN_REGION.EYE;
  ctx.fillStyle = '#FCFCF8';
  ctx.fillRect(e.x, e.y, e.w, e.h);
  softBlob(ctx, e.x + e.w / 2, e.y + e.h, 40, 20, 'rgba(160,150,140,0.35)');
  const p = CHICKEN_REGION.PUPIL;
  ctx.fillStyle = '#141414';
  ctx.fillRect(p.x, p.y, p.w, p.h);
  softBlob(ctx, p.x + p.w * 0.5, p.y + p.h * 0.3, 10, 10, 'rgba(255,255,255,0.9)');

  const f = CHICKEN_REGION.FEET;
  ctx.fillStyle = FEET;
  ctx.fillRect(f.x, f.y, f.w, f.h);
  ctx.strokeStyle = 'rgba(60,50,40,0.6)';
  ctx.lineWidth = 1;
  for (let y = f.y + 4; y < f.y + f.h; y += 6) {
    ctx.beginPath();
    ctx.moveTo(f.x, y + rng() * 2);
    ctx.lineTo(f.x + f.w, y + rng() * 2);
    ctx.stroke();
  }
}

/** 种子微调：橙偏红或偏黄，奶黄偏白或偏金。 */
function lookFor(rng) {
  const warm = rng() * 2 - 1;
  return {
    orange: warm > 0 ? lerpHex(CHEST, '#EE6F16', warm * 0.4) : lerpHex(CHEST, '#FA9420', -warm * 0.4),
    orangeLight: lighter(CHEST, 0.2),
    belly: lerpHex(BELLY, '#F3C77E', rng() * 0.5),
    bellyLight: lighter(BELLY, 0.32),
    wing: lerpHex(WING, '#F2B848', rng() * 0.5),
    tail: lerpHex(TAIL, '#D2501E', rng() * 0.35),
  };
}

function painter(ctx, w, h, rng) {
  ctx.fillStyle = HEX.chickenBelly;
  ctx.fillRect(0, 0, w, h);
  const look = lookFor(rng);
  paintBody(ctx, rng, look);
  paintHead(ctx, rng, look);
  paintWing(ctx, rng, look);
  paintTail(ctx, rng, look);
  paintSmall(ctx, rng);
}

export function chickenAtlas(seedIndex = 0) {
  const [w, h] = CHICKEN_ATLAS;
  const tex = getTexture(`animal-chicken-${seedIndex}`, { w, h, painter });
  tex.anisotropy = 4;
  return tex;
}

// ---------- 木巢 ----------

export const NEST_ATLAS = Object.freeze([256, 256]);
export const NEST_REGION = Object.freeze({
  WOOD: R(0, 0, 256, 128),
  STRAW: R(0, 128, 256, 128),
});

function nestPainter(ctx, w, h, rng) {
  const wood = NEST_REGION.WOOD;
  const base = HEX.coopWood;
  ctx.fillStyle = base;
  ctx.fillRect(wood.x, wood.y, wood.w, wood.h);
  // 两块横板：板缝、木纹、钉子。
  for (let i = 0; i < 2; i += 1) {
    const y0 = wood.y + i * (wood.h / 2);
    const g = ctx.createLinearGradient(0, y0, 0, y0 + wood.h / 2);
    g.addColorStop(0, tint(base, 0.15));
    g.addColorStop(1, tone(base, 0.85));
    ctx.fillStyle = g;
    ctx.fillRect(wood.x, y0, wood.w, wood.h / 2);
    ctx.strokeStyle = tone(base, 0.6);
    ctx.lineWidth = 2;
    ctx.strokeRect(wood.x + 1, y0 + 1, wood.w - 2, wood.h / 2 - 2);
    ctx.lineWidth = 1;
    for (let k = 0; k < 7; k += 1) {
      const y = y0 + 6 + rng() * (wood.h / 2 - 12);
      ctx.strokeStyle = tone(base, 0.75 + rng() * 0.1, 0.6);
      ctx.beginPath();
      ctx.moveTo(wood.x, y);
      for (let x = 0; x <= wood.w; x += 16) ctx.lineTo(wood.x + x, y + Math.sin(x * 0.05 + k) * 2);
      ctx.stroke();
    }
    for (const x of [10, wood.w - 10]) {
      ctx.fillStyle = '#5A4632';
      ctx.beginPath();
      ctx.arc(wood.x + x, y0 + wood.h / 4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 稻草：金黄底 + 大量交叉的细长笔触。
  const s = NEST_REGION.STRAW;
  ctx.fillStyle = '#D9A94A';
  ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.lineCap = 'round';
  for (let i = 0; i < 900; i += 1) {
    const x = s.x + rng() * s.w;
    const y = s.y + rng() * s.h;
    const a = rng() * Math.PI;
    const l = 10 + rng() * 22;
    const pick = rng();
    ctx.strokeStyle = pick < 0.4 ? '#F2D27A' : pick < 0.75 ? '#C8923A' : '#9A6A28';
    ctx.globalAlpha = 0.6 + rng() * 0.4;
    ctx.lineWidth = 1 + rng() * 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function nestAtlas() {
  const [w, h] = NEST_ATLAS;
  return getTexture('animal-nest', { w, h, painter: nestPainter });
}
