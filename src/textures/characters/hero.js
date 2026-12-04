/**
 * OWNER: WP03
 * heroAtlas(variant: 'hero' | 'helper1' | 'helper2') -> CanvasTexture（1024×1280，分区见 regions.js）
 *
 * 全部原创程序绘制，配色分区对照 t00.00（背面）、t13.00 / t58.50（正面）、t66.50（侧后）：
 *   衣身   宝蓝 #0F86CC 羽绒横格，缝处 #0B6EAA，背后棕色交叉背带 + 腰带 + 米黄补丁，
 *          正面一条斜挎带（一排子弹环）下到右胯、右肩一条竖背带，胸前金属扣；腰带前挂一大一小两只皮包（几何）。
 *   袖子   同色横格，肩外侧米白交叉编织 #EFE6D2。
 *   兜帽   同色，顶缝 + 帽檐一圈压线。
 *   毛边   #E9E0E5 绒毛笔触。
 *   脸     皮肤 #F3D9C8，霜白八字眉、上翘大胡子和络腮胡（#E2DCDA / #E7E1DF），深色闭眼笑弧和咧嘴笑口。
 *   皮件   #8A5435（暗 #6E4128）粒面、压线、铜扣。
 *   手套   #6A5B51 暖灰褐针织；靴 #493D37 皮面与系带；绑腿暗棕。
 * helper1 加黄色领巾 #F2C230（画在 EXTRA）和左胸原创小徽章。
 * helper2 是青色光面短棉袄 #14AED3：无绗缝，拉链、插袋、下摆罗纹、浅褶明暗；额前白头带画在 EXTRA。
 */

import { getTexture } from '../texCache.js';
import { HEX } from '../../config/palette.js';
import { ATLAS_H, ATLAS_W, HERO_BODY_Y, REGION } from './regions.js';
import {
  buckle,
  clipRect,
  fabricTile,
  fillTile,
  fur,
  knitRibs,
  leather,
  line,
  quilt,
  roundRect,
  softBlob,
  stitch,
  strap,
  tint,
  tone,
  verticalShade,
  wrapX,
} from './paint.js';

const STITCH_BLUE = 'rgba(150,210,245,0.55)';
const STITCH_SOFT = 'rgba(150,210,245,0.3)';
const BROW_FROST = '#E2DCDA';

/** 衣身上的世界高度 → canvas y。 */
function bodyY(y) {
  const [y0, y1] = HERO_BODY_Y;
  const v = (y - y0) / (y1 - y0);
  return REGION.BODY.y + (1 - v) * REGION.BODY.h;
}

function bodyX(u) {
  return REGION.BODY.x + u * REGION.BODY.w;
}

/**
 * 当前图集的衣色。helper2 是青色同款棉袄（t61.00 柜台：亮面约 #0DA3C8，兜帽 #0DC4DE），
 * 灰裤、深棕手套，没有背带、补丁和腰包。painter 同步执行，开画前设好。
 */
const C = { coat: HEX.coat, coatShade: HEX.coatShade, hood: HEX.coat };
/**
 * 主角 / helper1 的贴图底色，按原片 t00.00 / t13.00 / t58.50 4× 放大取中值反推（渲染后落到原片色）：
 * 衣身 (4,148,215)、兜帽受光 (41,170,220)、背带亮面 (197,115,74)、腰带 (128,76,52)、补丁 (201,179,148)。
 */
const STOUT = Object.freeze({ coat: '#0384CE', hood: '#13A2DE', strap: '#B4643C', strapShade: '#7A4429', belt: '#7D4526', patch: '#CDB592', mitten: '#7B6B68' });
/** helper2 原片 t43.50 / t65.00：兜帽 (11,196,224)、衣身 (6,159,202)、头带偏冷白 (189,217,232)、手套 (73,48,30)。 */
const HELPER2 = Object.freeze({ coat: '#0397C6', hood: '#04B7D9', coatShade: '#08789E', leg: '#73707A', mitten: '#4A3020', band: '#DAEEF9' });

/**
 * helper2 的光面短棉袄（t61.00）：没有绗缝，大块纯色靠细节撑：前中拉链（齿 + 拉头）、立领压线、
 * 左胸一道拉链插袋、两只斜插袋带盖、侧缝、下摆罗纹，腋下、腰侧和肘弯几道浅褶的明暗。
 */
function paintSmoothCoat(ctx, rng) {
  const R = REGION.BODY;
  fillTile(ctx, fabricTile(rng, C.coat, { amp: 0.03, twill: 0.018, period: 3 }), R);
  const seam = tone(C.coatShade, 0.95, 0.6);
  const stitchCss = 'rgba(190,240,255,0.5)';
  // 褶：一条暗一条亮成对，弯向腰侧。
  const crease = (x, y, len, a) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    softBlob(ctx, 0, 0, len, 7, 'rgba(0,50,80,0.16)');
    softBlob(ctx, 0, -9, len * 0.8, 5, 'rgba(255,255,255,0.12)');
    ctx.restore();
  };
  wrapX(ctx, R, () => {
    for (const u of [0.25, 0.75]) {
      line(ctx, [[bodyX(u), R.y], [bodyX(u), R.y + R.h]], seam, 2.5);
      stitch(ctx, [[bodyX(u) + 5, R.y], [bodyX(u) + 5, R.y + R.h]], { color: stitchCss, width: 1.1, dash: [4, 4] });
      for (let i = 0; i < 3; i += 1) crease(bodyX(u + (u < 0.5 ? -0.03 : 0.03)), bodyY(0.6 - i * 0.07), 40 + rng() * 16, (u < 0.5 ? 1 : -1) * (0.4 + rng() * 0.2));
    }
    // 后背两道竖向的长褶。
    for (const u of [0.44, 0.56]) crease(bodyX(u), bodyY(0.5), 70, Math.PI / 2 + (u - 0.5) * 2);
    // 前中拉链：深色布带 + 交错的银齿 + 拉头在领口下。
    const zx = bodyX(0);
    ctx.fillStyle = tone(C.coatShade, 0.75);
    ctx.fillRect(zx - 7, R.y, 14, R.h);
    for (let y = R.y + 2; y < R.y + R.h; y += 7) {
      ctx.fillStyle = '#C9D2DA';
      ctx.fillRect(zx - 5, y, 4, 3);
      ctx.fillRect(zx + 1, y + 3.5, 4, 3);
    }
    stitch(ctx, [[zx - 11, R.y], [zx - 11, R.y + R.h]], { color: stitchCss, width: 1.2, dash: [4, 3] });
    stitch(ctx, [[zx + 11, R.y], [zx + 11, R.y + R.h]], { color: stitchCss, width: 1.2, dash: [4, 3] });
    ctx.fillStyle = '#E4EAF0';
    roundRect(ctx, zx - 6, bodyY(0.66), 12, 26, 4);
    ctx.fill();
    ctx.fillStyle = '#7E8C99';
    ctx.fillRect(zx - 2, bodyY(0.66) + 6, 4, 14);
    // 左胸拉链插袋（角色左手边 = u 偏 +）。
    line(ctx, [[bodyX(0.08), bodyY(0.6)], [bodyX(0.16), bodyY(0.585)]], tone(C.coatShade, 0.7), 5);
    line(ctx, [[bodyX(0.08), bodyY(0.6) - 4], [bodyX(0.16), bodyY(0.585) - 4]], 'rgba(255,255,255,0.25)', 1.5);
    // 两只斜插袋：袋盖暗一档、上沿一道压线。
    for (const s2 of [-1, 1]) {
      const x0 = bodyX(s2 * 0.07);
      const x1 = bodyX(s2 * 0.17);
      const y0 = bodyY(0.47);
      const y1 = bodyY(0.42);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x1, y1 + 22);
      ctx.lineTo(x0, y0 + 22);
      ctx.closePath();
      ctx.fillStyle = tone(C.coat, 0.9);
      ctx.fill();
      ctx.strokeStyle = seam;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
      stitch(ctx, [[x0, y0 + 5], [x1, y1 + 5]], { color: stitchCss, width: 1.2, dash: [4, 3] });
      softBlob(ctx, (x0 + x1) / 2, (y0 + y1) / 2 + 26, 50, 8, 'rgba(0,50,80,0.18)');
    }
  });
  // 立领：领口一圈压线（被白帽檐和面罩盖住一半）。
  stitch(ctx, [[R.x, bodyY(0.67)], [R.x + R.w, bodyY(0.67)]], { color: stitchCss, width: 1.2, dash: [4, 3] });
  // 下摆罗纹。
  const hemTop = bodyY(0.39);
  const hem = { x: R.x, y: hemTop, w: R.w, h: bodyY(0.35) - hemTop };
  knitRibs(ctx, rng, hem, { hex: tone(C.coat, 0.88), ribW: 9, vStep: 7, depth: 0.16 });
  line(ctx, [[R.x, hemTop], [R.x + R.w, hemTop]], seam, 2.5);
  verticalShade(ctx, R, [
    [0, 'rgba(255,255,255,0.14)'],
    [0.25, 'rgba(255,255,255,0.03)'],
    [0.45, 'rgba(0,40,70,0.06)'],
    [0.6, 'rgba(0,40,70,0.14)'],
    [1, 'rgba(0,40,70,0.2)'],
  ]);
}

function paintCoat(ctx, rng, variant) {
  if (variant === 'helper2') return paintSmoothCoat(ctx, rng);
  const R = REGION.BODY;
  fillTile(ctx, fabricTile(rng, C.coat, { amp: 0.045, twill: 0.03 }), R);
  // 横格：腰带以上 4 格，以下 3 格（下摆更宽）。
  const rows = [R.y, bodyY(0.66), bodyY(0.6), bodyY(0.535), bodyY(0.47), bodyY(0.4), bodyY(0.32), bodyY(0.245), R.y + R.h];
  // 原片衣身是大块平滑的亮蓝，横格只是浅浅的明暗带：缝线压淡、鼓包减半。
  wrapX(ctx, R, () => quilt(ctx, R, rows, { hex: C.coat, seamHex: tone(C.coatShade, 0.95, 0.4), stitchCss: STITCH_SOFT, puff: 0.1, seamWidth: 2.4 }));
  // 体侧接缝与前襟。
  for (const u of [0.25, 0.75]) {
    line(ctx, [[bodyX(u), R.y], [bodyX(u), R.y + R.h]], tone(C.coatShade, 0.9, 0.7), 3);
    stitch(ctx, [[bodyX(u) + 5, R.y], [bodyX(u) + 5, R.y + R.h]], { color: STITCH_BLUE, width: 1.3, dash: [5, 4] });
  }
  wrapX(ctx, R, () => {
    line(ctx, [[bodyX(0), R.y], [bodyX(0), R.y + R.h]], tone(C.coatShade, 0.85, 0.85), 4);
    // 前襟牛角扣（被胡子和毛领盖掉一半，下半段露出）。
    for (const y of [0.36, 0.28]) {
      const cy = bodyY(y);
      ctx.fillStyle = tone(STOUT.strap, 0.8);
      roundRect(ctx, bodyX(0) - 4, cy - 12, 8, 24, 4);
      ctx.fill();
      line(ctx, [[bodyX(0) - 14, cy], [bodyX(0) + 14, cy]], tint(HEX.shoulderWeave, -0.1, 0.9), 2.5);
    }
  });
  // 整体明暗：肩部受光，下摆和腰带下方压暗。
  verticalShade(ctx, R, [
    [0, 'rgba(255,255,255,0.10)'],
    [0.3, 'rgba(255,255,255,0)'],
    [0.5, 'rgba(0,30,60,0.10)'],
    [0.56, 'rgba(0,30,60,0)'],
    [0.85, 'rgba(0,30,60,0.06)'],
    [1, 'rgba(0,30,60,0.22)'],
  ]);

  const strapW = 38;
  const beltY = bodyY(0.42);
  const leatherOpts = { width: strapW, hex: STOUT.strap, darkHex: STOUT.strapShade };
  // 背面（t00.00 4×）：+X 肩一条竖带直落腰带；−X 肩那条斜着收到后中偏 +X，两条在腰带上方几乎并拢。
  // 原片背带是一条细亮棕带，接腰带处没有扣片。
  for (const [top, mid, bottom] of [[0.405, 0.41, 0.42], [0.65, 0.55, 0.47]]) {
    strap(ctx, [[bodyX(top), R.y - 10], [bodyX(mid), bodyY(0.56)], [bodyX(bottom), beltY]], { ...leatherOpts, width: strapW - 8 });
    rivet(ctx, bodyX(bottom), beltY - 26);
  }
  // 正面一条斜挎带：左肩（+X，u≈0.17）斜下到右胯（−X），胸口一个扣，肩下一排子弹环（t13.00 / t58.50）。
  // 右肩（−X）一条背带几乎竖直落到腰带，和背面的那条接上。
  wrapX(ctx, R, () => {
    strap(ctx, [[bodyX(-0.13), R.y - 10], [bodyX(-0.12), bodyY(0.56)], [bodyX(-0.1), beltY]], { ...leatherOpts, width: strapW - 6 });
    strap(ctx, [[bodyX(0.19), R.y - 10], [bodyX(0.12), bodyY(0.6)], [bodyX(0.0), bodyY(0.52)], [bodyX(-0.13), beltY]], { ...leatherOpts, width: strapW - 2 });
    buckle(ctx, bodyX(0.075), bodyY(0.565), 26, 30);
    // 子弹环：斜带上 5 个浅灰小方环，环下压一道阴影。
    for (let i = 0; i < 5; i += 1) {
      const t = 0.12 + i * 0.13;
      const x = bodyX(0.19 + (0.12 - 0.19) * t * 1.6);
      const y = R.y - 10 + (bodyY(0.6) - R.y + 10) * t * 1.6;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(0.35);
      ctx.fillStyle = 'rgba(30,15,5,0.45)';
      ctx.fillRect(-7, -10, 14, 22);
      ctx.fillStyle = '#A8AFB8';
      roundRect(ctx, -6, -12, 12, 20, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(-4, -10, 3, 14);
      ctx.restore();
    }
  });
  // 腰带一圈。
  wrapX(ctx, R, () => {
    ctx.fillStyle = tone(STOUT.belt, 0.75);
    ctx.fillRect(R.x - 4, beltY - 22, R.w + 8, 44);
    ctx.fillStyle = STOUT.belt;
    ctx.fillRect(R.x - 4, beltY - 18, R.w + 8, 36);
    ctx.fillStyle = tint(STOUT.belt, 0.2, 0.45);
    ctx.fillRect(R.x - 4, beltY - 16, R.w + 8, 5);
    for (const dy of [-11, 11]) stitch(ctx, [[R.x, beltY + dy], [R.x + R.w, beltY + dy]], { color: 'rgba(240,214,170,0.75)', width: 1.3, dash: [4, 3.5] });
    buckle(ctx, bodyX(0), beltY, 34, 40, { hex: '#D8C28E', darkHex: '#5E4A2C' });
  });
  // 背后下摆的米黄补丁：粗针脚 + 十字线。
  const px = bodyX(0.5);
  const py0 = bodyY(0.38);
  const py1 = bodyY(0.27);
  const pw = 112;
  ctx.save();
  ctx.translate(px, (py0 + py1) / 2);
  ctx.rotate(-0.04);
  const ph = py1 - py0;
  fillTile(ctx, fabricTile(rng, STOUT.patch, { size: 64, amp: 0.06, twill: 0.05, period: 3 }), { x: -pw / 2, y: -ph / 2, w: pw, h: ph });
  ctx.strokeStyle = tone(STOUT.patch, 0.72);
  ctx.lineWidth = 3;
  ctx.strokeRect(-pw / 2, -ph / 2, pw, ph);
  stitch(ctx, [[-pw / 2 + 7, -ph / 2 + 7], [pw / 2 - 7, -ph / 2 + 7], [pw / 2 - 7, ph / 2 - 7], [-pw / 2 + 7, ph / 2 - 7], [-pw / 2 + 7, -ph / 2 + 7]], {
    color: tone(STOUT.strap, 0.9, 0.9), width: 2.2, dash: [7, 5],
  });
  for (let i = -2; i <= 2; i += 1) {
    const x = (i * pw) / 6;
    line(ctx, [[x - 5, ph / 2 + 3], [x + 5, ph / 2 + 13]], tone(STOUT.strap, 0.85), 2);
    line(ctx, [[x + 5, ph / 2 + 3], [x - 5, ph / 2 + 13]], tone(STOUT.strap, 0.85), 2);
  }
  ctx.restore();
  if (variant === 'helper1') paintBadge(ctx, bodyX(0.885), bodyY(0.6));
}

function rivet(ctx, x, y) {
  softBlob(ctx, x, y, 9, 9, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = '#C9B48A';
  ctx.beginPath();
  ctx.arc(x, y, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.arc(x - 1.6, y - 1.6, 2, 0, Math.PI * 2);
  ctx.fill();
}

/** helper1 的原创徽章：金边圆章，里面一株三叶麦穗。 */
function paintBadge(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  softBlob(ctx, 2, 4, 30, 30, 'rgba(0,20,40,0.45)');
  ctx.fillStyle = '#B8861A';
  ctx.beginPath();
  ctx.arc(0, 0, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = HEX.scarf;
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1D6FA8';
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFE9A0';
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 10);
  ctx.lineTo(0, -10);
  ctx.stroke();
  for (const [dy, s] of [[-8, 1], [-3, -1], [2, 1]]) {
    ctx.beginPath();
    ctx.ellipse(s * 4, dy, 4.5, 2.2, s * -0.7, 0, Math.PI * 2);
    ctx.fillStyle = '#FFE9A0';
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.beginPath();
  ctx.arc(-8, -9, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function paintSleeve(ctx, rng, variant) {
  const R = REGION.SLEEVE;
  if (variant === 'helper2') {
    // 光面袖：肘弯两三道浅褶。
    fillTile(ctx, fabricTile(rng, C.coat, { amp: 0.03, twill: 0.018, period: 3 }), R);
    for (const u of [0.0, 1.0]) {
      for (let i = 0; i < 3; i += 1) {
        const y = R.y + R.h * (0.52 + i * 0.06);
        softBlob(ctx, R.x + R.w * u, y, 60, 6, 'rgba(0,50,80,0.18)');
        softBlob(ctx, R.x + R.w * u, y - 8, 46, 4, 'rgba(255,255,255,0.12)');
      }
    }
  } else {
    fillTile(ctx, fabricTile(rng, C.coat, { amp: 0.045, twill: 0.03 }), R);
    const rows = [];
    for (let i = 0; i <= 5; i += 1) rows.push(R.y + (R.h * i) / 5);
    wrapX(ctx, R, () => quilt(ctx, R, rows, { hex: C.coat, seamHex: tone(C.coatShade, 0.95, 0.4), stitchCss: STITCH_SOFT, puff: 0.12, seamWidth: 2.4 }));
  }
  // 内侧接缝（u=0.5 朝后、贴身那面），压暗一些。
  wrapX(ctx, R, () => {
    line(ctx, [[R.x + R.w * 0.5, R.y], [R.x + R.w * 0.5, R.y + R.h]], tone(C.coatShade, 0.9, 0.6), 3);
  });
  // 肩外侧米白交叉编织：两条边线夹一串 X，左右两只袖子各用一侧。helper2 的袖子是素的。
  for (const u of variant === 'helper2' ? [] : [0.25, 0.75]) {
    const cx = R.x + R.w * u;
    const y0 = R.y + R.h * 0.04;
    const y1 = R.y + R.h * 0.4;
    // 原片 4×：一条深蓝底带上几道细的米白斜编（t00.00 取样 (78,132,143)），不是一整块白格。
    const half = 24;
    const weave = tone(HEX.shoulderWeave, 0.92);
    ctx.save();
    ctx.fillStyle = tone(C.coatShade, 0.6, 0.85);
    ctx.fillRect(cx - half - 4, y0, half * 2 + 8, y1 - y0);
    ctx.restore();
    for (const s of [-1, 1]) line(ctx, [[cx + s * half, y0], [cx + s * half, y1]], weave, 2.4);
    const step = 20;
    for (let y = y0; y < y1 - 2; y += step) {
      line(ctx, [[cx - half, y], [cx + half, y + step]], weave, 2.2);
      line(ctx, [[cx + half, y], [cx - half, y + step]], weave, 2.2);
    }
  }
  verticalShade(ctx, R, [
    [0, 'rgba(255,255,255,0.12)'],
    [0.45, 'rgba(255,255,255,0)'],
    [1, 'rgba(0,30,60,0.2)'],
  ]);
}

function paintHood(ctx, rng, variant) {
  const R = REGION.HEAD;
  if (variant === 'helper2') {
    // 光面兜帽：只有后中一道缝，帽顶受光。
    fillTile(ctx, fabricTile(rng, C.hood, { amp: 0.03, twill: 0.018, period: 3 }), R);
    wrapX(ctx, R, () => {
      const x = R.x + R.w * 0.5;
      line(ctx, [[x, R.y], [x, R.y + R.h * 0.92]], tone(C.coatShade, 0.9, 0.6), 2.5);
      stitch(ctx, [[x + 5, R.y], [x + 5, R.y + R.h * 0.92]], { color: 'rgba(190,240,255,0.5)', width: 1.1, dash: [4, 4] });
    });
    verticalShade(ctx, R, [[0, 'rgba(255,255,255,0.2)'], [0.4, 'rgba(255,255,255,0.04)'], [1, 'rgba(0,40,70,0.22)']]);
    return;
  }
  fillTile(ctx, fabricTile(rng, C.hood, { amp: 0.04, twill: 0.028 }), R);
  // 球面经线方向的缝：后中一道、两侧各一道，一路收到帽顶。
  wrapX(ctx, R, () => {
    for (const u of [0.75, 0.0, 0.5]) {
      const x = R.x + R.w * u;
      line(ctx, [[x, R.y], [x, R.y + R.h * 0.92]], tone(C.coatShade, 0.9, 0.7), 3);
      stitch(ctx, [[x + 6, R.y], [x + 6, R.y + R.h * 0.92]], { color: STITCH_BLUE, width: 1.3, dash: [5, 4] });
      stitch(ctx, [[x - 6, R.y], [x - 6, R.y + R.h * 0.92]], { color: STITCH_BLUE, width: 1.3, dash: [5, 4] });
    }
  });
  // 两道纬向绗缝让兜帽也有鼓包。
  const rows = [R.y, R.y + R.h * 0.3, R.y + R.h * 0.58, R.y + R.h];
  wrapX(ctx, R, () => quilt(ctx, R, rows, { hex: C.hood, seamHex: tone(C.coatShade, 0.95, 0.3), stitchCss: STITCH_SOFT, puff: 0.08, seamWidth: 2 }));
  verticalShade(ctx, R, [
    [0, 'rgba(255,255,255,0.16)'],
    [0.35, 'rgba(255,255,255,0.04)'],
    [1, 'rgba(0,30,60,0.22)'],
  ]);
}

function paintFur(ctx, rng, rect = REGION.FUR, hex = HEX.fur) {
  fur(ctx, rng, rect, { hex, lightHex: '#FFFFFF', darkHex: tone(hex, 0.8), density: 0.03, len: 13, width: 2.4, dir: -Math.PI / 2, spread: 1.3 });
  // 管的上下两侧（v≈0、1 贴着衣服）压暗一点，环看起来更饱满。
  verticalShade(ctx, rect, [
    [0, 'rgba(90,80,110,0.2)'],
    [0.2, 'rgba(90,80,110,0)'],
    [0.8, 'rgba(90,80,110,0)'],
    [1, 'rgba(90,80,110,0.25)'],
  ]);
}

function paintLeather(ctx, rng) {
  const R = REGION.LEATHER;
  leather(ctx, rng, R, { hex: STOUT.strap, darkHex: STOUT.strapShade, edge: 0.12 });
  // 腰包正面：上 45% 是翻盖（暗一阶、圆角下沿、压线），中间铜扣。
  const flapH = R.h * 0.46;
  ctx.save();
  ctx.fillStyle = STOUT.strapShade;
  ctx.beginPath();
  ctx.moveTo(R.x, R.y);
  ctx.lineTo(R.x + R.w, R.y);
  ctx.lineTo(R.x + R.w, R.y + flapH - 26);
  ctx.quadraticCurveTo(R.x + R.w, R.y + flapH, R.x + R.w - 26, R.y + flapH);
  ctx.lineTo(R.x + 26, R.y + flapH);
  ctx.quadraticCurveTo(R.x, R.y + flapH, R.x, R.y + flapH - 26);
  ctx.closePath();
  ctx.globalAlpha = 0.75;
  ctx.fill();
  ctx.restore();
  stitch(ctx, [[R.x + 14, R.y + 4], [R.x + 14, R.y + flapH - 22], [R.x + 30, R.y + flapH - 12], [R.x + R.w - 30, R.y + flapH - 12], [R.x + R.w - 14, R.y + flapH - 22], [R.x + R.w - 14, R.y + 4]], {
    color: 'rgba(240,214,170,0.85)', width: 2, dash: [6, 4],
  });
  softBlob(ctx, R.x + R.w / 2, R.y + flapH + 8, 50, 16, 'rgba(40,20,10,0.5)');
  buckle(ctx, R.x + R.w / 2, R.y + flapH - 6, 30, 34, { hex: '#D2BC88', darkHex: '#5A452A' });
  stitch(ctx, [[R.x + 14, R.y + flapH + 20], [R.x + 14, R.y + R.h - 14], [R.x + R.w - 14, R.y + R.h - 14], [R.x + R.w - 14, R.y + flapH + 20]], {
    color: 'rgba(240,214,170,0.7)', width: 1.6, dash: [5, 4],
  });
}

function paintBoot(ctx, rng, rect = REGION.BOOT, hex = HEX.boots) {
  leather(ctx, rng, rect, { hex, darkHex: tone(hex, 0.62), edge: 0.08 });
  // 鞋底（v 低处 = canvas 下方）暗色胶底和纹路。
  const soleY = rect.y + rect.h * 0.82;
  ctx.fillStyle = tone(hex, 0.48);
  ctx.fillRect(rect.x, soleY, rect.w, rect.y + rect.h - soleY);
  ctx.strokeStyle = tone(hex, 0.36);
  ctx.lineWidth = 2;
  for (let x = rect.x + 6; x < rect.x + rect.w; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, soleY + 6);
    ctx.lineTo(x + 7, rect.y + rect.h - 4);
    ctx.stroke();
  }
  line(ctx, [[rect.x, soleY], [rect.x + rect.w, soleY]], tint(hex, 0.2, 0.6), 2);
  // 鞋面褶皱。
  ctx.strokeStyle = tone(hex, 0.7, 0.6);
  ctx.lineWidth = 2;
  for (let i = 0; i < 9; i += 1) {
    const y = rect.y + rect.h * (0.3 + rng() * 0.45);
    const x = rect.x + rng() * rect.w * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 16, y - 6, x + 32 + rng() * 14, y + 2);
    ctx.stroke();
  }
  // 靴口翻边和系带。
  ctx.fillStyle = tint(hex, 0.16);
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h * 0.16);
  stitch(ctx, [[rect.x, rect.y + rect.h * 0.16 + 4], [rect.x + rect.w, rect.y + rect.h * 0.16 + 4]], { color: 'rgba(230,200,160,0.7)', width: 1.4, dash: [4, 3] });
  const cx = rect.x + rect.w / 2;
  for (let i = 0; i < 4; i += 1) {
    const y = rect.y + rect.h * (0.22 + i * 0.1);
    line(ctx, [[cx - 26, y], [cx + 26, y + 12]], '#2E2018', 4);
    line(ctx, [[cx + 26, y], [cx - 26, y + 12]], '#2E2018', 4);
    line(ctx, [[cx - 26, y], [cx + 26, y + 12]], '#B49272', 2);
    line(ctx, [[cx + 26, y], [cx - 26, y + 12]], '#B49272', 2);
  }
}

function paintMitten(ctx, rng, rect = REGION.MITTEN, hex = HEX.heroGloves) {
  knitRibs(ctx, rng, rect, { hex, ribW: 12, vStep: 9, depth: 0.18 });
  // 腕口一圈罗纹（v 高处 = 贴着袖口）。
  ctx.fillStyle = tint(hex, 0.12, 0.6);
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h * 0.16);
  // 拇指分界和掌面缝线。
  line(ctx, [[rect.x + rect.w * 0.22, rect.y + rect.h * 0.3], [rect.x + rect.w * 0.3, rect.y + rect.h * 0.75]], tone(hex, 0.6), 4);
  stitch(ctx, [[rect.x + rect.w * 0.62, rect.y + rect.h * 0.2], [rect.x + rect.w * 0.62, rect.y + rect.h * 0.95]], { color: tint(hex, 0.3, 0.7), width: 1.6, dash: [5, 4] });
  verticalShade(ctx, rect, [[0, 'rgba(255,255,255,0.1)'], [1, 'rgba(0,0,0,0.25)']]);
}

function paintLeg(ctx, rng, variant) {
  const R = REGION.LEG;
  if (variant === 'helper2') {
    fillTile(ctx, fabricTile(rng, HELPER2.leg, { size: 64, amp: 0.06, twill: 0.04 }), R);
    return;
  }
  fillTile(ctx, fabricTile(rng, '#4A3A31', { size: 64, amp: 0.06, twill: 0.04 }), R);
  // 斜缠的绑腿布带。
  const band = '#8A6A4E';
  wrapX(ctx, R, () => {
    for (let k = -1; k < 6; k += 1) {
      const y = R.y + k * 52;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(R.x, y);
      ctx.lineTo(R.x + R.w, y + 40);
      ctx.lineTo(R.x + R.w, y + 70);
      ctx.lineTo(R.x, y + 30);
      ctx.closePath();
      ctx.fillStyle = band;
      ctx.fill();
      ctx.strokeStyle = tone(band, 0.65);
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
      stitch(ctx, [[R.x, y + 15], [R.x + R.w, y + 55]], { color: 'rgba(240,220,190,0.5)', width: 1.2, dash: [4, 4] });
    }
  });
  verticalShade(ctx, R, [[0, 'rgba(0,0,0,0.25)'], [0.3, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.1)']]);
}

/**
 * 脸：u 0..1 是从角色右手边扫到左手边（正面看从左到右），v 由下往上。
 * 中心偏上是眼眉，中段大胡子，下半部是霜白络腮胡（和毛边接在一起）。
 */
function paintFace(ctx, rng) {
  const R = REGION.FACE;
  const X = (u) => R.x + u * R.w;
  const Y = (v) => R.y + (1 - v) * R.h;
  clipRect(ctx, R, () => {
    ctx.fillStyle = HEX.skin;
    ctx.fillRect(R.x, R.y, R.w, R.h);
    softBlob(ctx, X(0.5), Y(0.7), R.w * 0.42, R.h * 0.25, 'rgba(255,240,230,0.6)');
    softBlob(ctx, X(0.31), Y(0.47), 46, 30, 'rgba(232,140,130,0.45)');
    softBlob(ctx, X(0.69), Y(0.47), 46, 30, 'rgba(232,140,130,0.45)');
    // 额头被兜帽压出的阴影。
    verticalShade(ctx, R, [[0, 'rgba(120,70,60,0.35)'], [0.14, 'rgba(120,70,60,0)'], [1, 'rgba(0,0,0,0)']]);

    // 络腮胡：从两鬓往下包住下半张脸，霜白带灰褐发丝。
    const beardHex = '#E7E1DF';
    ctx.save();
    ctx.beginPath();
    // 原片 t13.00 / t58.50 4×：白胡子一直包到颧骨，脸上露出的皮肤只剩眼鼻一条。
    ctx.moveTo(X(0.02), Y(0.84));
    ctx.bezierCurveTo(X(0.06), Y(0.56), X(0.16), Y(0.5), X(0.3), Y(0.46));
    ctx.bezierCurveTo(X(0.42), Y(0.43), X(0.58), Y(0.43), X(0.7), Y(0.46));
    ctx.bezierCurveTo(X(0.84), Y(0.5), X(0.94), Y(0.56), X(0.98), Y(0.84));
    ctx.lineTo(X(1.05), Y(-0.05));
    ctx.lineTo(X(-0.05), Y(-0.05));
    ctx.closePath();
    ctx.clip();
    fur(ctx, rng, R, { hex: beardHex, lightHex: '#FFFFFF', darkHex: '#B9B0AE', density: 0.022, len: 22, width: 2.6, dir: Math.PI / 2, spread: 0.5, clumps: 0.002 });
    ctx.strokeStyle = HEX.brow;
    ctx.lineCap = 'round';
    for (let i = 0; i < 140; i += 1) {
      const x = X(0.05 + rng() * 0.9);
      const y = Y(0.42 - rng() * 0.4);
      ctx.globalAlpha = 0.12 + rng() * 0.18;
      ctx.lineWidth = 1.5 + rng();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (rng() - 0.5) * 10, y + 12, x + (rng() - 0.5) * 8, y + 22 + rng() * 14);
      ctx.stroke();
    }
    ctx.restore();
    // 胡子上沿的阴影，脸和胡子分开。
    line(ctx, [[X(0.08), Y(0.66)], [X(0.18), Y(0.52)], [X(0.32), Y(0.47)], [X(0.5), Y(0.455)], [X(0.68), Y(0.47)], [X(0.82), Y(0.52)], [X(0.92), Y(0.66)]], 'rgba(150,110,100,0.3)', 5);

    // 鼻子：圆鼻头，带一点红。
    softBlob(ctx, X(0.5), Y(0.5), 40, 34, 'rgba(214,140,120,0.55)');
    softBlob(ctx, X(0.5), Y(0.52), 26, 22, 'rgba(250,200,180,0.9)');
    softBlob(ctx, X(0.48), Y(0.55), 9, 7, 'rgba(255,255,255,0.85)');

    // 笑眯眼：一道向上拱的粗弧（闭着），外眼角一撇睫毛，弧下一点眼窝阴影（t13.00 / t58.50）。
    for (const s of [-1, 1]) {
      const ex = X(0.5 + s * 0.15);
      const ey = Y(0.6);
      ctx.save();
      softBlob(ctx, ex, ey + 8, 30, 12, 'rgba(170,100,90,0.35)');
      ctx.strokeStyle = '#2A1C16';
      ctx.lineWidth = 11;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ex - 24, ey + 6);
      ctx.quadraticCurveTo(ex, ey - 12, ex + 24, ey + 6);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex + s * 22, ey + 4);
      ctx.lineTo(ex + s * 32, ey + 10);
      ctx.stroke();
      // 眼角笑纹。
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(120,70,60,0.5)';
      ctx.beginPath();
      ctx.moveTo(ex + s * 32, ey + 14);
      ctx.lineTo(ex + s * 42, ey + 20);
      ctx.moveTo(ex + s * 32, ey - 2);
      ctx.lineTo(ex + s * 44, ey - 4);
      ctx.stroke();
      ctx.restore();
    }

    // 霜白八字眉（t08.50 放大看眉和胡子同色，只有眼缝是深色）：内端高、外端低，灰褐细毛压出体积。
    for (const s of [-1, 1]) {
      const inner = [X(0.5 + s * 0.06), Y(0.72)];
      const outer = [X(0.5 + s * 0.29), Y(0.64)];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = BROW_FROST;
      ctx.lineWidth = 30;
      ctx.beginPath();
      ctx.moveTo(inner[0], inner[1]);
      ctx.quadraticCurveTo((inner[0] + outer[0]) / 2, inner[1] - 10, outer[0], outer[1]);
      ctx.stroke();
      for (let i = 0; i < 42; i += 1) {
        const t = rng();
        const x = inner[0] + (outer[0] - inner[0]) * t;
        const y = inner[1] + (outer[1] - inner[1]) * t - 6 + (rng() - 0.5) * 18;
        ctx.strokeStyle = rng() < 0.7 ? '#B5AAA6' : '#FFFFFF';
        ctx.lineWidth = 2 + rng() * 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + s * (8 + rng() * 8), y - 6 - rng() * 6);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 上翘大胡子：两瓣，从人中往两侧下垂再翘起；和络腮胡同为霜白，靠下沿阴影和发丝分出来。
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.fillStyle = BROW_FROST;
      ctx.beginPath();
      ctx.moveTo(X(0.5), Y(0.44));
      ctx.bezierCurveTo(X(0.5 + s * 0.12), Y(0.5), X(0.5 + s * 0.24), Y(0.44), X(0.5 + s * 0.3), Y(0.37));
      ctx.bezierCurveTo(X(0.5 + s * 0.34), Y(0.33), X(0.5 + s * 0.36), Y(0.38), X(0.5 + s * 0.35), Y(0.42));
      ctx.bezierCurveTo(X(0.5 + s * 0.3), Y(0.33), X(0.5 + s * 0.16), Y(0.33), X(0.5), Y(0.38));
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#A99D99';
      ctx.lineWidth = 2;
      for (let i = 0; i < 14; i += 1) {
        const t = 0.1 + i * 0.06;
        ctx.beginPath();
        ctx.moveTo(X(0.5 + s * t * 0.4), Y(0.43 - t * 0.04));
        ctx.lineTo(X(0.5 + s * (t * 0.4 + 0.05)), Y(0.4 - t * 0.05));
        ctx.stroke();
      }
      ctx.restore();
    }
    // 嘴：胡子下面一道咧开的笑弧（原片放大后能看到的深色笑口）。
    line(ctx, [[X(0.38), Y(0.36)], [X(0.44), Y(0.32)], [X(0.5), Y(0.308)], [X(0.56), Y(0.32)], [X(0.62), Y(0.36)]], '#4A2620', 10);
  });
}

/** helper2 的脸：白色针织面罩盖住口鼻，额前一道白头带，中间只露一条皮肤和两只小眼睛。 */
function paintMaskedFace(ctx, rng) {
  const R = REGION.FACE;
  const X = (u) => R.x + u * R.w;
  const Y = (v) => R.y + (1 - v) * R.h;
  clipRect(ctx, R, () => {
    ctx.fillStyle = HEX.skin;
    ctx.fillRect(R.x, R.y, R.w, R.h);
    softBlob(ctx, X(0.31), Y(0.62), 40, 22, 'rgba(232,140,130,0.35)');
    softBlob(ctx, X(0.69), Y(0.62), 40, 22, 'rgba(232,140,130,0.35)');
    const knit = '#ECEFF3';
    ctx.fillStyle = knit;
    ctx.beginPath();
    ctx.moveTo(X(-0.05), Y(0.6));
    ctx.bezierCurveTo(X(0.2), Y(0.55), X(0.38), Y(0.53), X(0.5), Y(0.535));
    ctx.bezierCurveTo(X(0.62), Y(0.53), X(0.8), Y(0.55), X(1.05), Y(0.6));
    ctx.lineTo(X(1.05), Y(-0.05));
    ctx.lineTo(X(-0.05), Y(-0.05));
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(R.x, Y(1.05), R.w, Y(0.76) - Y(1.05));
    ctx.strokeStyle = 'rgba(150,160,175,0.35)';
    ctx.lineWidth = 2;
    for (let u = 0.03; u < 1; u += 0.045) {
      ctx.beginPath();
      ctx.moveTo(X(u), Y(0.53));
      ctx.lineTo(X(u + (rng() - 0.5) * 0.01), Y(0));
      ctx.moveTo(X(u), Y(1));
      ctx.lineTo(X(u), Y(0.76));
      ctx.stroke();
    }
    line(ctx, [[X(0.06), Y(0.57)], [X(0.3), Y(0.53)], [X(0.5), Y(0.525)], [X(0.7), Y(0.53)], [X(0.94), Y(0.57)]], 'rgba(120,130,150,0.45)', 5);
    line(ctx, [[X(0), Y(0.76)], [X(1), Y(0.76)]], 'rgba(120,130,150,0.4)', 5);
    softBlob(ctx, X(0.5), Y(0.4), 46, 30, 'rgba(255,255,255,0.7)');
    line(ctx, [[X(0.36), Y(0.3)], [X(0.5), Y(0.27)], [X(0.64), Y(0.3)]], 'rgba(140,150,170,0.45)', 4);
    for (const s of [-1, 1]) {
      const ex = X(0.5 + s * 0.14);
      const ey = Y(0.645);
      ctx.fillStyle = '#2A1C16';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 11, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - s * 3, ey - 4, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function paintScarf(ctx, rng) {
  const R = REGION.EXTRA;
  knitRibs(ctx, rng, R, { hex: HEX.scarf, ribW: 16, vStep: 10, depth: 0.16 });
  for (let x = R.x; x < R.x + R.w; x += 64) {
    ctx.fillStyle = tone(HEX.scarf, 0.82, 0.55);
    ctx.fillRect(x, R.y, 16, R.h);
  }
  verticalShade(ctx, R, [[0, 'rgba(120,80,0,0.25)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(120,80,0,0.25)']]);
}

/** helper2 的 EXTRA：额前白针织头带。 */
function paintHelper2Extra(ctx, rng) {
  const R = REGION.EXTRA;
  knitRibs(ctx, rng, R, { hex: HELPER2.band, ribW: 9, vStep: 8, depth: 0.12 });
  verticalShade(ctx, R, [[0, 'rgba(120,130,150,0.3)'], [0.3, 'rgba(0,0,0,0)'], [0.7, 'rgba(0,0,0,0)'], [1, 'rgba(120,130,150,0.3)']]);
}

function painter(variant) {
  return (ctx, w, h, rng) => {
    C.coat = variant === 'helper2' ? HELPER2.coat : STOUT.coat;
    C.coatShade = variant === 'helper2' ? HELPER2.coatShade : HEX.coatShade;
    C.hood = variant === 'helper2' ? HELPER2.hood : STOUT.hood;
    ctx.fillStyle = C.coat;
    ctx.fillRect(0, 0, w, h);
    paintCoat(ctx, rng, variant);
    paintSleeve(ctx, rng, variant);
    paintHood(ctx, rng, variant);
    paintFur(ctx, rng);
    paintLeather(ctx, rng);
    paintBoot(ctx, rng);
    paintMitten(ctx, rng, REGION.MITTEN, variant === 'helper2' ? HELPER2.mitten : STOUT.mitten);
    paintLeg(ctx, rng, variant);
    if (variant === 'helper2') paintMaskedFace(ctx, rng);
    else paintFace(ctx, rng);
    if (variant === 'helper1') paintScarf(ctx, rng);
    if (variant === 'helper2') paintHelper2Extra(ctx, rng);
  };
}

/** @param {'hero'|'helper1'|'helper2'} variant */
export function heroAtlas(variant = 'hero') {
  const key = variant === 'helper1' || variant === 'helper2' ? variant : 'hero';
  const tex = getTexture(`char-${key}-atlas`, { w: ATLAS_W, h: ATLAS_H, painter: painter(key) });
  tex.anisotropy = 4;
  return tex;
}

export { paintBoot, paintFur, paintMitten };
