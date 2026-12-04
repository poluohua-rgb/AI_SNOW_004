/**
 * OWNER: WP04
 * 奶牛图集（1024×512，每头一张，按 seedIndex 生成不同斑纹）。全部程序化 Canvas 绘制。
 *
 * 斑纹用“三维斑块场”：在牛身和牛头局部坐标里撒若干椭球 blob，加分形噪声扰动边缘，
 * 逐像素反算到表面点再取阈值。同一个场画在柱面展开的牛身、盒投影的牛头六个面上，
 * 所以跨接缝、跨面都连续。之后叠一层顺毛方向的短笔触，斑块边缘被毛刷得毛茸茸。
 *
 * 配色（spec §5.2 / architecture 6.2，detail-5 按原片 4× 复核）：底 #1B1E25，斑 #E1E2EC，鼻吻 #E3B2C7（鼻孔 #5A3A44），
 * 角 #E8DCC0，蹄 #2A2A30。对照 t06.50、t56.00：身子白底，黑斑大而圆、占身体三到四成；脸以白为主，
 * 头顶和耳根黑，一只眼常落在黑斑里；大白眼、黑瞳、上眼皮半垂；粉色大鼻吻。
 */

import { getTexture } from '../texCache.js';
import { HEX } from '../../config/palette.js';
import { hexRgb, softBlob, tint, tone } from '../characters/paint.js';

export const COW_ATLAS = Object.freeze([1024, 512]);

const R = (x, y, w, h) => Object.freeze({ x, y, w, h });

/** 牛身柱面：u 绕身一周（0.5 = 背脊），v 从尾（下沿）到胸（上沿）。 */
export const COW_REGION = Object.freeze({
  BODY: R(0, 0, 640, 320),
  HEAD_PZ: R(640, 0, 160, 160),
  HEAD_PY: R(800, 0, 160, 160),
  HEAD_PX: R(640, 160, 160, 160),
  HEAD_NX: R(800, 160, 160, 160),
  HEAD_NZ: R(640, 320, 160, 160),
  HEAD_NY: R(800, 320, 160, 160),
  MUZZLE_PZ: R(0, 330, 128, 96),
  MUZZLE: R(128, 330, 96, 96),
  LEG_A: R(232, 330, 96, 176),
  LEG_B: R(336, 330, 96, 176),
  EAR: R(440, 330, 96, 80),
  EAR_IN: R(544, 330, 96, 80),
  HORN: R(960, 0, 64, 128),
  TAIL: R(960, 128, 64, 200),
  TUFT: R(960, 328, 64, 96),
  UDDER: R(960, 424, 64, 88),
  EYE_DARK: R(440, 416, 96, 90),
});

/** 牛身、牛头的局部尺寸，几何和贴图共用（cow.js 从这里取）。 */
export const COW_SHAPE = Object.freeze({
  body: Object.freeze({ w: 0.38, h: 0.42, l: 0.58, y: 0.54, z: -0.05 }),
  // 原片 t08.50 / t30.00 4×：牛头是往前伸的长圆头，鼻吻在最前端
  head: Object.freeze({ w: 0.4, h: 0.36, l: 0.37 }),
  /** 圆角半径：牛头的眼睛画在正面和侧面交界的圆角上。 */
  headRound: 0.11,
});

// 原片 t30.00 / t08.50 4×：黑毛偏蓝 (26,30,36)，受光处泛蓝灰 (74,82,94)；鼻吻 (224,182,201)，下沿 (201,137,161)。
const BLACK = '#1B1E25';
const NOSE = '#E3B2C7';
const WHITE = HEX.cowSpot;
const NOSTRIL = '#5A3A44';

// ---------- 噪声 ----------

function makeNoise(rng) {
  const perm = new Uint8Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i += 1) perm[i] = p[i & 255];
  const val = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) val[i] = rng() * 2 - 1;
  const h = (x, y, z) => val[perm[(perm[(perm[x & 255] + y) & 511] + z) & 511]];
  const s = (t) => t * t * (3 - 2 * t);
  function n3(x, y, z) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const fx = s(x - xi);
    const fy = s(y - yi);
    const fz = s(z - zi);
    const l = (a, b, t) => a + (b - a) * t;
    return l(
      l(l(h(xi, yi, zi), h(xi + 1, yi, zi), fx), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), fx), fy),
      l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), fx), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), fx), fy),
      fz,
    );
  }
  return (x, y, z) => n3(x, y, z) * 0.6 + n3(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.28 + n3(x * 4.3, y * 4.3 + 3, z * 4.3) * 0.12;
}

/** 椭球 blob 场：> 0 为白斑。 */
function spotField(blobs, noise, warp, fine = 0) {
  return (x, y, z) => {
    let f = -1;
    for (const b of blobs) {
      const dx = (x - b.x) / b.rx;
      const dy = (y - b.y) / b.ry;
      const dz = (z - b.z) / b.rz;
      f = Math.max(f, 1 - Math.sqrt(dx * dx + dy * dy + dz * dz));
    }
    return f + noise(x * 9, y * 9, z * 9) * warp + noise(x * 26 + 7, y * 26, z * 26) * fine;
  };
}

// ---------- 斑纹参数（按种子） ----------

function bodyBlobs(rng) {
  const { w, h, l } = COW_SHAPE.body;
  const blobs = [];
  const big = 4 + Math.floor(rng() * 2);
  for (let i = 0; i < big; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    blobs.push({
      x: side * w * (0.3 + rng() * 0.25),
      y: h * (-0.1 + rng() * 0.55),
      z: -l / 2 + l * ((i + 0.5) / big + (rng() - 0.5) * 0.2),
      rx: 0.13 + rng() * 0.08,
      ry: 0.12 + rng() * 0.08,
      rz: 0.12 + rng() * 0.08,
    });
  }
  const small = 3 + Math.floor(rng() * 4);
  for (let i = 0; i < small; i += 1) {
    blobs.push({
      x: (rng() * 2 - 1) * w * 0.55,
      y: h * (rng() * 0.6 - 0.1),
      z: -l / 2 + l * rng(),
      rx: 0.035 + rng() * 0.04,
      ry: 0.035 + rng() * 0.04,
      rz: 0.035 + rng() * 0.05,
    });
  }
  // 背脊一条白带或白腰，视频里半数牛有。
  if (rng() < 0.5) {
    blobs.push({ x: 0, y: h * 0.5, z: -l / 2 + l * (0.3 + rng() * 0.4), rx: 0.16, ry: 0.07, rz: 0.08 + rng() * 0.06 });
  }
  return blobs;
}

function headBlobs(rng) {
  const { w, h, l } = COW_SHAPE.head;
  // 脸：正面和下半张脸白，头顶、耳根黑。eyePatch 决定哪只眼落在黑斑里。
  const blobs = [
    { x: (rng() - 0.5) * w * 0.3, y: -h * 0.05, z: l * 0.5, rx: w * (0.55 + rng() * 0.15), ry: h * 0.62, rz: l * 0.75 },
    { x: 0, y: h * 0.4, z: l * 0.55, rx: w * (0.14 + rng() * 0.1), ry: h * 0.5, rz: l * 0.4 },
  ];
  const eyeSide = rng() < 0.5 ? -1 : 1;
  const both = rng() < 0.5;
  return { blobs, darkEye: both ? [1, -1] : [eyeSide], noseStripe: rng() < 0.4 };
}

// ---------- 逐像素斑块 ----------

function paintField(ctx, rect, toPoint, field, { soft = 0.05, invert = false } = {}) {
  const img = ctx.getImageData(rect.x, rect.y, rect.w, rect.h);
  const d = img.data;
  const b = hexRgb(invert ? WHITE : BLACK);
  const w = hexRgb(invert ? BLACK : WHITE);
  for (let j = 0; j < rect.h; j += 1) {
    for (let i = 0; i < rect.w; i += 1) {
      const p = toPoint((i + 0.5) / rect.w, 1 - (j + 0.5) / rect.h);
      const f = field(p[0], p[1], p[2]);
      const t = Math.min(1, Math.max(0, (f + soft) / (soft * 2)));
      const k = (j * rect.w + i) * 4;
      d[k] = b[0] + (w[0] - b[0]) * t;
      d[k + 1] = b[1] + (w[1] - b[1]) * t;
      d[k + 2] = b[2] + (w[2] - b[2]) * t;
      d[k + 3] = 255;
    }
  }
  ctx.putImageData(img, rect.x, rect.y);
}

/** 顺毛短笔触：颜色取笔触起点处的底色再提亮/压暗，跨斑块边缘时把边刷毛。 */
function hair(ctx, rng, rect, { dir, spread = 0.35, density = 0.05, len = 7, width = 1.3 }) {
  const img = ctx.getImageData(rect.x, rect.y, rect.w, rect.h);
  const n = Math.round(rect.w * rect.h * density);
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h);
  ctx.clip();
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i += 1) {
    const x = rng() * rect.w;
    const y = rng() * rect.h;
    const k = (Math.floor(y) * rect.w + Math.floor(x)) * 4;
    const lum = (img.data[k] + img.data[k + 1] + img.data[k + 2]) / 765;
    const light = lum > 0.5;
    const pick = rng();
    let col;
    if (light) col = pick < 0.5 ? 'rgba(255,255,255,0.35)' : pick < 0.85 ? 'rgba(206,208,222,0.3)' : 'rgba(170,172,190,0.25)';
    else col = pick < 0.5 ? 'rgba(70,72,88,0.28)' : pick < 0.85 ? 'rgba(52,52,64,0.3)' : 'rgba(12,12,16,0.3)';
    const a = dir + (rng() - 0.5) * spread * 2;
    const l = len * (0.5 + rng());
    ctx.strokeStyle = col;
    ctx.lineWidth = width * (0.6 + rng() * 0.8);
    ctx.beginPath();
    ctx.moveTo(rect.x + x, rect.y + y);
    ctx.lineTo(rect.x + x + Math.cos(a) * l, rect.y + y + Math.sin(a) * l);
    ctx.stroke();
  }
  ctx.restore();
}

/** 卡通皮毛的高光：沿背脊两侧各一道柔和亮带（视频里黑毛泛蓝灰光）。 */
function gloss(ctx, r) {
  for (const u of [0.38, 0.62]) {
    const g = ctx.createLinearGradient(r.x + r.w * (u - 0.08), 0, r.x + r.w * (u + 0.08), 0);
    g.addColorStop(0, 'rgba(170,185,220,0)');
    g.addColorStop(0.5, 'rgba(160,178,215,0.26)');
    g.addColorStop(1, 'rgba(170,185,220,0)');
    ctx.fillStyle = g;
    ctx.fillRect(r.x, r.y, r.w, r.h);
  }
}

function vShade(ctx, rect, stops) {
  const g = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
  for (const [t, c] of stops) g.addColorStop(t, c);
  ctx.fillStyle = g;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
}

function hShade(ctx, rect, stops) {
  const g = ctx.createLinearGradient(rect.x, 0, rect.x + rect.w, 0);
  for (const [t, c] of stops) g.addColorStop(t, c);
  ctx.fillStyle = g;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
}

// ---------- 各部件 ----------

function paintBody(ctx, rng, noise) {
  const r = COW_REGION.BODY;
  const { w, h, l } = COW_SHAPE.body;
  // 视频的黑斑边缘是锯齿状的花斑，不是圆斑：加一层细噪声把边缘咬碎。
  const field = spotField(bodyBlobs(rng), noise, 0.16, 0.04);
  paintField(ctx, r, (u, v) => {
    const th = (u - 0.5) * Math.PI * 2;
    // 圆角方截面：|sin|、|cos| 取 0.6 次方，把椭圆鼓成方块感。
    const sx = Math.sign(Math.sin(th)) * Math.abs(Math.sin(th)) ** 0.6;
    const sy = Math.sign(Math.cos(th)) * Math.abs(Math.cos(th)) ** 0.6;
    return [sx * w / 2, sy * h / 2, -l / 2 + v * l];
  }, field, { soft: 0.018, invert: true });
  // 毛向：沿身体从胸往尾（图里从上往下），两侧略向下。
  hair(ctx, rng, r, { dir: Math.PI / 2, spread: 0.3, density: 0.012, len: 6, width: 1.1 });
  gloss(ctx, r);
  // 肚皮（u≈0/1）压暗，背脊（u=0.5）一道柔光。
  hShade(ctx, r, [
    [0, 'rgba(10,10,20,0.35)'],
    [0.18, 'rgba(10,10,20,0)'],
    [0.42, 'rgba(255,255,255,0)'],
    [0.5, 'rgba(255,255,255,0.10)'],
    [0.58, 'rgba(255,255,255,0)'],
    [0.82, 'rgba(10,10,20,0)'],
    [1, 'rgba(10,10,20,0.35)'],
  ]);
  // 尾根和胸前稍暗，体积感。
  vShade(ctx, r, [[0, 'rgba(10,10,20,0.1)'], [0.12, 'rgba(10,10,20,0)'], [0.9, 'rgba(10,10,20,0)'], [1, 'rgba(10,10,20,0.14)']]);
}

/** 牛头六个面：同一个三维场 + 眼睛 + 额前毛旋。 */
function paintHead(ctx, rng, noise) {
  const { w, h, l } = COW_SHAPE.head;
  const look = headBlobs(rng);
  const base = spotField(look.blobs, noise, 0.12);
  // 黑眼圈 blob 加在白场上（负贡献），所以单独算。
  const eyeY = h * EYE_V;
  const eyeZ = l / 2 - 0.04;
  const field = (x, y, z) => {
    let f = base(x, y, z);
    for (const s of look.darkEye) {
      const dx = (x - s * w * 0.5) / 0.09;
      const dy = (y - eyeY) / 0.08;
      const dz = (z - eyeZ) / 0.1;
      f = Math.min(f, Math.sqrt(dx * dx + dy * dy + dz * dz) - 1 + noise(x * 12, y * 12, z * 12) * 0.2);
    }
    if (look.noseStripe && Math.abs(x) < w * 0.07 && y > 0) f = Math.max(f, 0.12);
    return f;
  };
  const faces = [
    ['HEAD_PZ', (u, v) => [-w / 2 + u * w, -h / 2 + v * h, l / 2]],
    ['HEAD_NZ', (u, v) => [w / 2 - u * w, -h / 2 + v * h, -l / 2]],
    ['HEAD_PX', (u, v) => [w / 2, -h / 2 + v * h, l / 2 - u * l]],
    ['HEAD_NX', (u, v) => [-w / 2, -h / 2 + v * h, -l / 2 + u * l]],
    ['HEAD_PY', (u, v) => [-w / 2 + u * w, h / 2, l / 2 - v * l]],
    ['HEAD_NY', (u, v) => [-w / 2 + u * w, -h / 2, -l / 2 + v * l]],
  ];
  for (const [key, fn] of faces) {
    const r = COW_REGION[key];
    paintField(ctx, r, fn, field, { soft: 0.02 });
    hair(ctx, rng, r, { dir: key === 'HEAD_PZ' ? -Math.PI / 2 : Math.PI / 2, spread: 0.4, density: 0.02, len: 5, width: 1 });
  }
  // 额前毛旋：正面上部一圈短笔触。
  const f = COW_REGION.HEAD_PZ;
  const cx = f.x + f.w / 2;
  const cy = f.y + f.h * 0.3;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 40; i += 1) {
    const a = (i / 40) * Math.PI * 2;
    const r0 = 4 + rng() * 6;
    ctx.strokeStyle = rng() < 0.5 ? 'rgba(255,255,255,0.7)' : 'rgba(150,150,170,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a + 0.6) * (r0 + 7), cy + Math.sin(a + 0.6) * (r0 + 7));
    ctx.stroke();
  }
  ctx.restore();
  paintEyes(ctx, faces, look.darkEye);
  // 下巴压暗，头顶一道亮。
  for (const key of ['HEAD_PZ', 'HEAD_PX', 'HEAD_NX']) {
    const r = COW_REGION[key];
    vShade(ctx, r, [[0, 'rgba(255,255,255,0.08)'], [0.25, 'rgba(255,255,255,0)'], [0.8, 'rgba(20,10,20,0)'], [1, 'rgba(20,10,20,0.22)']]);
  }
}

/** 眼睛中心的高度（头高的比例，相对头中心）和眼睛尺寸（世界单位）。 */
const EYE_V = 0.1;
const EYE_RX = 0.035;
const EYE_RY = 0.04;

/**
 * 贴图是按面平面投影的，圆角处真实表面比投影平面缩进去：把正面/侧面上的点按 XZ 圆角弧
 * 挪回表面，眼睛两半才能在圆角处对齐。
 */
function onRound(p, key) {
  const { w, l } = COW_SHAPE.head;
  const r = COW_SHAPE.headRound;
  const cx = w / 2 - r;
  const cz = l / 2 - r;
  const [x, y, z] = p;
  if (key === 'HEAD_PZ' && Math.abs(x) > cx) {
    const t = Math.min(r, Math.abs(x) - cx);
    return [x, y, cz + Math.sqrt(r * r - t * t)];
  }
  if (key !== 'HEAD_PZ' && z > cz) {
    const t = Math.min(r, z - cz);
    return [Math.sign(x) * (cx + Math.sqrt(r * r - t * t)), y, z];
  }
  return p;
}

/**
 * 小眼白 + 占大半的黑瞳 + 半垂上眼皮（review-b B11：眼白收 40%），画在头正面与侧面交界的圆角上（t06.50 里眼睛在脸的前侧角）。
 * 逐像素：把贴图点还原成头上的三维点，投到眼睛所在圆角的切平面上，得到眼睛局部 (a, b)，
 * 于是同一只眼跨正面、侧面两块贴图也是连续的。a 指向脸中线，b 向上。
 */
function paintEyes(ctx, faces, darkEyes) {
  const { w, h, l } = COW_SHAPE.head;
  const d = COW_SHAPE.headRound * (1 - Math.SQRT1_2);
  const eyes = [1, -1].map((s) => ({
    s,
    e: [s * (w / 2 - d), h * EYE_V, l / 2 - d],
    tf: [-s * Math.SQRT1_2, 0, Math.SQRT1_2],
    n: [s * Math.SQRT1_2, 0, Math.SQRT1_2],
    dark: darkEyes.includes(s),
  }));
  const dark = hexRgb('#121218');
  for (const [key, fn] of faces) {
    if (key !== 'HEAD_PZ' && key !== 'HEAD_PX' && key !== 'HEAD_NX') continue;
    const r = COW_REGION[key];
    const img = ctx.getImageData(r.x, r.y, r.w, r.h);
    const px = img.data;
    for (let j = 0; j < r.h; j += 1) {
      for (let i = 0; i < r.w; i += 1) {
        const p = onRound(fn((i + 0.5) / r.w, 1 - (j + 0.5) / r.h), key);
        for (const eye of eyes) {
          const dx = p[0] - eye.e[0];
          const dy = p[1] - eye.e[1];
          const dz = p[2] - eye.e[2];
          if (dx * eye.n[0] + dz * eye.n[2] < -0.08) continue;
          const a = dx * eye.tf[0] + dz * eye.tf[2];
          const b = dy;
          const q = (a / EYE_RX) ** 2 + (b / EYE_RY) ** 2;
          if (q > 2.2) continue;
          const k = (j * r.w + i) * 4;
          let c = null;
          let alpha = 1;
          if (q > 1.28) {
            c = [0, 0, 0];
            alpha = (eye.dark ? 0.5 : 0.22) * (1 - (q - 1.28) / 0.92);
          } else if (q > 1) {
            c = dark;
          } else {
            const lidB = EYE_RY * 0.22;
            const pa = a - 0.008;
            const pb = b + 0.006;
            const pq = (pa / 0.024) ** 2 + (pb / 0.03) ** 2;
            const hq = ((pa + 0.007) / 0.007) ** 2 + ((pb - 0.013) / 0.007) ** 2;
            if (b > lidB + 0.004) c = eye.dark ? [38, 38, 46] : [217, 218, 230];
            else if (b > lidB - 0.004) c = dark;
            else if (hq < 1) c = [255, 255, 255];
            else if (pq < 0.3) c = [58, 42, 38];
            else if (pq < 1) c = [18, 18, 22];
            else c = [251, 251, 255];
          }
          px[k] = px[k] * (1 - alpha) + c[0] * alpha;
          px[k + 1] = px[k + 1] * (1 - alpha) + c[1] * alpha;
          px[k + 2] = px[k + 2] * (1 - alpha) + c[2] * alpha;
        }
      }
    }
    ctx.putImageData(img, r.x, r.y);
  }
}

function paintMuzzle(ctx, rng) {
  const nose = NOSE;
  for (const r of [COW_REGION.MUZZLE_PZ, COW_REGION.MUZZLE]) {
    ctx.fillStyle = nose;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    vShade(ctx, r, [[0, tint(nose, 0.35, 0.9)], [0.35, tint(nose, 0.1, 0.3)], [1, tone(nose, 0.82, 0.6)]]);
    // 细小雀斑和皮肤颗粒。
    for (let i = 0; i < r.w * r.h * 0.01; i += 1) {
      const x = r.x + rng() * r.w;
      const y = r.y + rng() * r.h;
      softBlob(ctx, x, y, 1.5 + rng() * 2.5, 1.5 + rng() * 2.5, rng() < 0.5 ? tone(nose, 0.8, 0.5) : 'rgba(255,255,255,0.4)');
    }
  }
  const f = COW_REGION.MUZZLE_PZ;
  // 原片鼻吻是圆鼓的：上半中间一团亮粉，四周压暗一圈。
  softBlob(ctx, f.x + f.w / 2, f.y + f.h * 0.3, f.w * 0.36, f.h * 0.24, 'rgba(255,236,244,0.55)');
  for (const s of [-1, 1]) softBlob(ctx, f.x + f.w / 2 + s * f.w * 0.48, f.y + f.h * 0.6, f.w * 0.16, f.h * 0.5, tone(nose, 0.78, 0.5));
  // 鼻孔：两个小斜椭圆，外圈暗粉、内里鼻孔色、上沿一点高光。
  for (const s of [-1, 1]) {
    const cx = f.x + f.w / 2 + s * f.w * 0.22;
    const cy = f.y + f.h * 0.38;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(s * 0.35);
    softBlob(ctx, 0, 1, 12, 10, tone(nose, 0.7, 0.6));
    ctx.beginPath();
    ctx.ellipse(0, 0, 7, 5.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = NOSTRIL;
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 1, 4, 3, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#2E1C22';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-s * 1.5, -4.5, 5, 1.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fill();
    ctx.restore();
  }
  // 人中和嘴线。
  ctx.strokeStyle = tone(nose, 0.6, 0.9);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(f.x + f.w / 2, f.y + f.h * 0.5);
  ctx.lineTo(f.x + f.w / 2, f.y + f.h * 0.72);
  ctx.moveTo(f.x + f.w * 0.2, f.y + f.h * 0.78);
  ctx.quadraticCurveTo(f.x + f.w / 2, f.y + f.h * 0.9, f.x + f.w * 0.8, f.y + f.h * 0.78);
  ctx.stroke();
}

function paintLeg(ctx, rng, rect, sock) {
  const hoof = HEX.hoof;
  ctx.fillStyle = BLACK;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  const hoofTop = rect.y + rect.h * 0.84;
  if (sock) {
    const top = rect.y + rect.h * (0.42 + rng() * 0.12);
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.moveTo(rect.x, hoofTop);
    ctx.lineTo(rect.x, top + 6);
    for (let x = 0; x <= rect.w; x += 8) ctx.lineTo(rect.x + x, top + Math.sin(x * 0.4) * 5 + rng() * 4);
    ctx.lineTo(rect.x + rect.w, hoofTop);
    ctx.closePath();
    ctx.fill();
  }
  hair(ctx, rng, rect, { dir: Math.PI / 2, spread: 0.25, density: 0.06, len: 7 });
  // 蹄：深灰，前面一道分趾缝，上沿一圈细毛。
  ctx.fillStyle = hoof;
  ctx.fillRect(rect.x, hoofTop, rect.w, rect.y + rect.h - hoofTop);
  vShade(ctx, { x: rect.x, y: hoofTop, w: rect.w, h: rect.y + rect.h - hoofTop }, [[0, 'rgba(255,255,255,0.18)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(0,0,0,0.3)']]);
  ctx.strokeStyle = '#101014';
  ctx.lineWidth = 2;
  for (const u of [0.25, 0.75]) {
    ctx.beginPath();
    ctx.moveTo(rect.x + rect.w * u, hoofTop + 3);
    ctx.lineTo(rect.x + rect.w * u, rect.y + rect.h);
    ctx.stroke();
  }
  ctx.strokeStyle = sock ? 'rgba(230,230,240,0.8)' : 'rgba(80,80,96,0.7)';
  ctx.lineWidth = 1.2;
  for (let x = 2; x < rect.w; x += 3) {
    ctx.beginPath();
    ctx.moveTo(rect.x + x, hoofTop - 4 - rng() * 4);
    ctx.lineTo(rect.x + x + (rng() - 0.5) * 3, hoofTop + 2);
    ctx.stroke();
  }
}

function paintEars(ctx, rng) {
  const out = COW_REGION.EAR;
  ctx.fillStyle = BLACK;
  ctx.fillRect(out.x, out.y, out.w, out.h);
  hair(ctx, rng, out, { dir: 0, spread: 0.4, density: 0.08, len: 6 });
  const inn = COW_REGION.EAR_IN;
  ctx.fillStyle = BLACK;
  ctx.fillRect(inn.x, inn.y, inn.w, inn.h);
  const g = ctx.createRadialGradient(inn.x + inn.w / 2, inn.y + inn.h / 2, 2, inn.x + inn.w / 2, inn.y + inn.h / 2, inn.w * 0.45);
  g.addColorStop(0, tone(HEX.cowNose, 0.8));
  g.addColorStop(0.65, HEX.cowNose);
  g.addColorStop(1, 'rgba(32,32,38,0)');
  ctx.fillStyle = g;
  ctx.fillRect(inn.x, inn.y, inn.w, inn.h);
  // 耳内白绒毛。
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 70; i += 1) {
    const a = rng() * Math.PI * 2;
    const r0 = inn.w * (0.28 + rng() * 0.12);
    const x = inn.x + inn.w / 2 + Math.cos(a) * r0;
    const y = inn.y + inn.h / 2 + Math.sin(a) * r0 * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - Math.cos(a) * 6, y - Math.sin(a) * 5);
    ctx.stroke();
  }
}

function paintSmall(ctx, rng) {
  // 角：底部奶白、尖端偏黄灰，几道环纹。图上沿是角尖。
  const h = COW_REGION.HORN;
  vShade(ctx, h, [[0, tone(HEX.horn, 0.72)], [0.3, tone(HEX.horn, 0.9)], [1, tint(HEX.horn, 0.25)]]);
  ctx.strokeStyle = tone(HEX.horn, 0.75, 0.7);
  ctx.lineWidth = 1.5;
  for (let y = h.y + h.h * 0.45; y < h.y + h.h; y += 10) {
    ctx.beginPath();
    ctx.moveTo(h.x, y);
    ctx.lineTo(h.x + h.w, y + 3);
    ctx.stroke();
  }
  // 尾巴：黑；尾穗黑白相间的长毛。
  const t = COW_REGION.TAIL;
  ctx.fillStyle = BLACK;
  ctx.fillRect(t.x, t.y, t.w, t.h);
  hair(ctx, rng, t, { dir: Math.PI / 2, spread: 0.15, density: 0.08, len: 9 });
  const tuft = COW_REGION.TUFT;
  ctx.fillStyle = rng() < 0.5 ? BLACK : '#3A3A44';
  ctx.fillRect(tuft.x, tuft.y, tuft.w, tuft.h);
  ctx.lineCap = 'round';
  for (let i = 0; i < 140; i += 1) {
    const x = tuft.x + rng() * tuft.w;
    ctx.strokeStyle = rng() < 0.35 ? 'rgba(230,230,240,0.85)' : 'rgba(10,10,14,0.8)';
    ctx.lineWidth = 1 + rng() * 1.4;
    ctx.beginPath();
    ctx.moveTo(x, tuft.y + rng() * tuft.h * 0.3);
    ctx.lineTo(x + (rng() - 0.5) * 6, tuft.y + tuft.h * (0.6 + rng() * 0.4));
    ctx.stroke();
  }
  // 乳房：粉，下沿暗一点。
  const u = COW_REGION.UDDER;
  vShade(ctx, u, [[0, tint(HEX.cowNose, 0.15)], [1, tone(HEX.cowNose, 0.75)]]);
  // 黑色备用块（耳根、尾根这种只要纯黑的小件）。
  const e = COW_REGION.EYE_DARK;
  ctx.fillStyle = BLACK;
  ctx.fillRect(e.x, e.y, e.w, e.h);
  hair(ctx, rng, e, { dir: Math.PI / 2, density: 0.05, len: 6 });
}

function painter(ctx, w, h, rng) {
  ctx.fillStyle = BLACK;
  ctx.fillRect(0, 0, w, h);
  const noise = makeNoise(rng);
  paintBody(ctx, rng, noise);
  paintHead(ctx, rng, noise);
  paintMuzzle(ctx, rng);
  paintLeg(ctx, rng, COW_REGION.LEG_A, false);
  paintLeg(ctx, rng, COW_REGION.LEG_B, true);
  paintEars(ctx, rng);
  paintSmall(ctx, rng);
}

/** 每头牛一张，seedIndex 决定斑纹、黑眼圈、白袜子、鼻梁白带。 */
export function cowAtlas(seedIndex = 0) {
  const [w, h] = COW_ATLAS;
  const tex = getTexture(`animal-cow-${seedIndex}`, { w, h, painter });
  tex.anisotropy = 4;
  return tex;
}

/** 哪几条腿穿白袜子（按种子，和贴图无关的几何选择）。 */
export function cowSocks(seedIndex = 0) {
  const s = (seedIndex * 2654435761) >>> 0;
  return [0, 1, 2, 3].map((i) => ((s >>> (i * 3)) & 7) < 3);
}

