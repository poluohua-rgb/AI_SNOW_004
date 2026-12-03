/**
 * OWNER: WP03
 * slimAtlas(variant: 'helper2' | 'customerCyan' | 'customerYellow') -> CanvasTexture（分区见 regions.js）
 *
 * 原创程序绘制，配色对照 t13.00 / t58.50 / t62.00（排队顾客、2 号帮手）和 70.9 s（黄衣顾客）：
 *   helper2        青色针织帽 #1AD1E7 罗纹 + 白绒帽檐 #F2F2F2，白色针织面罩，
 *                  青色卫衣（袋鼠兜压线、下摆白边），灰裤 #6B6E75，棕手套与靴 #6A4630（白绒靴口）。
 *   customerCyan   灰色针织帽 #484C51（竖罗纹、深一档的翻边），白绒大毛领 #EDEDED，青色短夹克（拉链、白袖口），
 *                  藏青裤 #2B3042，高筒毛靴（灰褐长毛 + 浅灰鞋底）。
 *   customerYellow 同上，夹克 #F4C51E（缝处 #C99A12）。
 */

import { getTexture } from '../texCache.js';
import { HEX } from '../../config/palette.js';
import { ATLAS_H, ATLAS_W, REGION } from './regions.js';
import { paintMitten } from './hero.js';
import {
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
  tint,
  tone,
  verticalShade,
  wrapX,
} from './paint.js';

/** 顾客针织帽：t35.50 原片帽面中位色 #5C6167（回放受光后约亮 13%，底色取 #484C51）。 */
const BEANIE = '#484C51';
/** 顾客裤子：原片 t35.50 偏藏青 #2A2E3F，底色取 #2B3042。 */
const CUSTOMER_PANTS = '#2B3042';

const LOOK = {
  helper2: {
    jacket: HEX.cyanCloth,
    jacketShade: '#12A4B8',
    head: HEX.cyanCloth,
    fur: HEX.knitBrim,
    pants: HEX.slimPants,
    boots: HEX.slimGloves,
    gloves: HEX.slimGloves,
    hoodie: true,
  },
  customerCyan: {
    jacket: HEX.cyanCloth,
    jacketShade: '#12A4B8',
    head: BEANIE,
    fur: HEX.collarFur,
    pants: CUSTOMER_PANTS,
    boots: '#5C4C42',
    gloves: '#2E2A28',
    hoodie: false,
  },
  customerYellow: {
    jacket: HEX.yellowJacket,
    jacketShade: HEX.yellowJacketShade,
    head: BEANIE,
    fur: HEX.collarFur,
    pants: CUSTOMER_PANTS,
    boots: '#5C4C42',
    gloves: '#2E2A28',
    hoodie: false,
  },
};

const bx = (u) => REGION.BODY.x + u * REGION.BODY.w;
const by = (v) => REGION.BODY.y + (1 - v) * REGION.BODY.h;

function paintJacket(ctx, rng, look) {
  const R = REGION.BODY;
  fillTile(ctx, fabricTile(rng, look.jacket, { amp: 0.04, twill: look.hoodie ? 0.02 : 0.03, period: look.hoodie ? 3 : 4 }), R);
  const seam = tone(look.jacketShade, 1, 0.7);
  const stitchCss = tint(look.jacket, 0.45, 0.6);
  if (look.hoodie) {
    // 卫衣：两道侧缝、前中缝，前面一个袋鼠兜，下摆白色罗纹边。
    wrapX(ctx, R, () => {
      for (const u of [0.25, 0.75]) line(ctx, [[bx(u), R.y], [bx(u), R.y + R.h]], seam, 3);
      line(ctx, [[bx(0), R.y], [bx(0), by(0.45)]], tone(look.jacketShade, 0.9, 0.6), 2.5);
      const top = by(0.5);
      const bot = by(0.2);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(bx(-0.1), bot);
      ctx.lineTo(bx(-0.085), top);
      ctx.lineTo(bx(0.085), top);
      ctx.lineTo(bx(0.1), bot);
      ctx.closePath();
      ctx.fillStyle = tone(look.jacket, 0.94);
      ctx.fill();
      ctx.strokeStyle = seam;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
      stitch(ctx, [[bx(-0.093), bot], [bx(-0.079), top + 6], [bx(0.079), top + 6], [bx(0.093), bot]], { color: stitchCss, width: 1.4, dash: [5, 4] });
      // 兜口两道斜缝。
      for (const s of [-1, 1]) line(ctx, [[bx(s * 0.085), top + 4], [bx(s * 0.1), bot - 8]], tone(look.jacketShade, 0.8, 0.8), 4);
      // 抽绳。
      for (const s of [-1, 1]) {
        line(ctx, [[bx(s * 0.03), R.y], [bx(s * 0.035), by(0.72)]], '#F2F2F2', 4);
        ctx.fillStyle = '#D8DCE0';
        roundRect(ctx, bx(s * 0.035) - 4, by(0.72) - 2, 8, 14, 3);
        ctx.fill();
      }
    });
    const hemTop = by(0.12);
    ctx.fillStyle = HEX.knitBrim;
    ctx.fillRect(R.x, hemTop, R.w, R.y + R.h - hemTop);
    knitRibs(ctx, rng, { x: R.x, y: hemTop, w: R.w, h: R.y + R.h - hemTop }, { hex: HEX.knitBrim, ribW: 10, vStep: 8, depth: 0.08 });
  } else {
    // 夹克：素面（t13.00 只看得到大块纯色），两道很浅的绗缝，前中拉链，下摆收口暗一档。
    const rows = [R.y, by(0.62), by(0.3), R.y + R.h];
    wrapX(ctx, R, () => quilt(ctx, R, rows, { hex: look.jacket, seamHex: tone(look.jacketShade, 1, 0.3), stitchCss: tint(look.jacket, 0.4, 0.35), puff: 0.07, seamWidth: 2 }));
    wrapX(ctx, R, () => {
      for (const u of [0.25, 0.75]) line(ctx, [[bx(u), R.y], [bx(u), R.y + R.h]], seam, 3);
      const zx = bx(0);
      line(ctx, [[zx, R.y], [zx, R.y + R.h]], tone(look.jacketShade, 0.7), 6);
      for (let y = R.y + 4; y < R.y + R.h; y += 6) {
        ctx.fillStyle = '#C8CCD2';
        ctx.fillRect(zx - 4, y, 3, 3);
        ctx.fillRect(zx + 1, y + 3, 3, 3);
      }
      ctx.fillStyle = '#DADDE2';
      roundRect(ctx, zx - 5, by(0.9), 10, 20, 3);
      ctx.fill();
      // 两个斜插袋。
      for (const s of [-1, 1]) {
        line(ctx, [[bx(s * 0.09), by(0.42)], [bx(s * 0.14), by(0.2)]], tone(look.jacketShade, 0.8, 0.9), 4);
        stitch(ctx, [[bx(s * 0.098), by(0.43)], [bx(s * 0.148), by(0.21)]], { color: stitchCss, width: 1.3, dash: [4, 3] });
      }
    });
    const hemTop = by(0.1);
    ctx.fillStyle = tone(look.jacket, 0.82);
    ctx.fillRect(R.x, hemTop, R.w, R.y + R.h - hemTop);
    stitch(ctx, [[R.x, hemTop + 6], [R.x + R.w, hemTop + 6]], { color: stitchCss, width: 1.3, dash: [4, 3] });
  }
  verticalShade(ctx, R, [
    [0, 'rgba(255,255,255,0.12)'],
    [0.35, 'rgba(255,255,255,0)'],
    [1, 'rgba(0,30,50,0.22)'],
  ]);
}

function paintSleeve(ctx, rng, look) {
  const R = REGION.SLEEVE;
  fillTile(ctx, fabricTile(rng, look.jacket, { amp: 0.04, twill: 0.025 }), R);
  const seam = tone(look.jacketShade, 1, 0.65);
  if (!look.hoodie) {
    const rows = [R.y, R.y + R.h * 0.45, R.y + R.h];
    wrapX(ctx, R, () => quilt(ctx, R, rows, { hex: look.jacket, seamHex: tone(look.jacketShade, 1, 0.3), stitchCss: tint(look.jacket, 0.4, 0.35), puff: 0.08, seamWidth: 2 }));
  }
  wrapX(ctx, R, () => line(ctx, [[R.x + R.w * 0.5, R.y], [R.x + R.w * 0.5, R.y + R.h]], seam, 3));
  // 袖口：顾客白色细毛边，2 号帮手是同色罗纹。
  const cuffTop = R.y + R.h * 0.84;
  const cuff = { x: R.x, y: cuffTop, w: R.w, h: R.y + R.h - cuffTop };
  if (look.hoodie) knitRibs(ctx, rng, cuff, { hex: tone(look.jacket, 0.9), ribW: 8, vStep: 7, depth: 0.14 });
  else fur(ctx, rng, cuff, { hex: look.fur, density: 0.03, len: 8, width: 1.8, spread: 1.2 });
  verticalShade(ctx, R, [[0, 'rgba(255,255,255,0.12)'], [0.5, 'rgba(255,255,255,0)'], [1, 'rgba(0,30,50,0.2)']]);
}

function paintHead(ctx, rng, look) {
  const R = REGION.HEAD;
  if (look.hoodie) {
    // 针织圆帽：竖罗纹往帽顶收，顶上一个同色小绒球的根部打褶。
    knitRibs(ctx, rng, R, { hex: look.head, ribW: 16, vStep: 11, depth: 0.2 });
    verticalShade(ctx, R, [[0, 'rgba(255,255,255,0.2)'], [0.12, 'rgba(0,0,0,0.12)'], [0.3, 'rgba(255,255,255,0.05)'], [1, 'rgba(0,40,60,0.18)']]);
    return;
  }
  // 灰色针织帽：帽身竖罗纹往帽顶收，下沿 28% 是翻边（横向一道折痕、罗纹更粗更暗）。
  // 帽顶 v>0.86 收针处压暗一点，翻边上沿一道受光的棱。
  knitRibs(ctx, rng, R, { hex: look.head, ribW: 13, vStep: 9, depth: 0.22 });
  const cuffTop = R.y + R.h * 0.72;
  const cuff = { x: R.x, y: cuffTop, w: R.w, h: R.y + R.h - cuffTop };
  knitRibs(ctx, rng, cuff, { hex: tone(look.head, 0.8), ribW: 16, vStep: 10, depth: 0.26 });
  line(ctx, [[R.x, cuffTop + 2], [R.x + R.w, cuffTop + 2]], tint(look.head, 0.28, 0.85), 3);
  line(ctx, [[R.x, cuffTop - 3], [R.x + R.w, cuffTop - 3]], tone(look.head, 0.5, 0.8), 3);
  // 起球的绒点。
  for (let i = 0; i < 160; i += 1) {
    ctx.fillStyle = rng() < 0.5 ? tint(look.head, 0.3, 0.5) : tone(look.head, 0.7, 0.5);
    ctx.fillRect(R.x + rng() * R.w, R.y + rng() * R.h, 2, 2);
  }
  verticalShade(ctx, R, [[0, 'rgba(0,0,0,0.25)'], [0.12, 'rgba(255,255,255,0.18)'], [0.45, 'rgba(255,255,255,0.04)'], [0.72, 'rgba(0,0,0,0.08)'], [1, 'rgba(0,0,0,0.28)']]);
}

function paintFur(ctx, rng, look) {
  const R = REGION.FUR;
  if (look.hoodie) {
    // 帽檐翻边：白色粗罗纹，带一点绒。
    knitRibs(ctx, rng, R, { hex: look.fur, ribW: 12, vStep: 9, depth: 0.1 });
    fur(ctx, rng, R, { hex: look.fur, lightHex: '#FFFFFF', darkHex: '#D6D9DD', density: 0.008, len: 7, width: 1.4, fill: false });
    return;
  }
  fur(ctx, rng, R, { hex: look.fur, lightHex: '#FFFFFF', darkHex: '#C4C2C8', density: 0.032, len: 12, width: 2.2, spread: 1.3 });
  verticalShade(ctx, R, [[0, 'rgba(80,80,100,0.22)'], [0.25, 'rgba(0,0,0,0)'], [0.75, 'rgba(0,0,0,0)'], [1, 'rgba(80,80,100,0.25)']]);
}

function paintPants(ctx, rng, look) {
  const R = REGION.LEG;
  fillTile(ctx, fabricTile(rng, look.pants, { size: 64, amp: 0.05, twill: 0.04 }), R);
  wrapX(ctx, R, () => {
    for (const u of [0.25, 0.75]) {
      line(ctx, [[R.x + R.w * u, R.y], [R.x + R.w * u, R.y + R.h]], tone(look.pants, 0.7), 2.5);
      stitch(ctx, [[R.x + R.w * u + 5, R.y], [R.x + R.w * u + 5, R.y + R.h]], { color: tint(look.pants, 0.35, 0.6), width: 1.2, dash: [4, 3] });
    }
    // 膝盖处几道褶。
    for (const u of [0.05, 0.95]) {
      for (let i = 0; i < 3; i += 1) {
        const y = R.y + R.h * (0.45 + i * 0.07);
        line(ctx, [[R.x + R.w * (u - 0.08), y], [R.x + R.w * u, y + 5], [R.x + R.w * (u + 0.08), y]], tone(look.pants, 0.75, 0.7), 2);
      }
    }
  });
  verticalShade(ctx, R, [[0, 'rgba(0,0,0,0.3)'], [0.25, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,0.12)']]);
}

function paintBoot(ctx, rng, look) {
  const R = REGION.BOOT;
  if (look.hoodie) {
    leather(ctx, rng, R, { hex: look.boots, darkHex: tone(look.boots, 0.62), edge: 0.06 });
    const soleY = R.y + R.h * 0.84;
    ctx.fillStyle = tone(look.boots, 0.5);
    ctx.fillRect(R.x, soleY, R.w, R.y + R.h - soleY);
    // 白绒靴口。
    fur(ctx, rng, { x: R.x, y: R.y, w: R.w, h: R.h * 0.24 }, { hex: '#F0F0F2', density: 0.03, len: 9, width: 2 });
    for (let i = 0; i < 6; i += 1) {
      const y = R.y + R.h * (0.36 + rng() * 0.4);
      const x = R.x + rng() * R.w * 0.8;
      line(ctx, [[x, y], [x + 18, y - 5], [x + 34, y + 2]], tone(look.boots, 0.7, 0.7), 2);
    }
    return;
  }
  // 顾客的高筒长毛靴：灰褐长毛往下垂，脚背一圈浅色，浅灰胶底。
  fur(ctx, rng, R, { hex: look.boots, lightHex: '#7C6C62', darkHex: '#41352E', density: 0.03, len: 18, width: 2.2, dir: Math.PI / 2, spread: 0.3, clumps: 0 });
  // 毛靴口一圈浅一点的长毛。
  fur(ctx, rng, { x: R.x, y: R.y, w: R.w, h: R.h * 0.14 }, { hex: tint(look.boots, 0.18), lightHex: '#A39488', darkHex: '#5C4C42', density: 0.03, len: 12, width: 2, dir: Math.PI / 2, spread: 0.5, clumps: 0 });
  const soleY = R.y + R.h * 0.82;
  ctx.fillStyle = '#C3C6CC';
  ctx.fillRect(R.x, soleY, R.w, R.y + R.h - soleY);
  line(ctx, [[R.x, soleY], [R.x + R.w, soleY]], '#8E9298', 3);
  for (let x = R.x + 4; x < R.x + R.w; x += 12) line(ctx, [[x, soleY + 8], [x + 6, R.y + R.h - 4]], '#9DA1A7', 2);
  verticalShade(ctx, R, [[0, 'rgba(0,0,0,0.25)'], [0.2, 'rgba(0,0,0,0)'], [0.82, 'rgba(0,0,0,0)'], [0.83, 'rgba(0,0,0,0)']]);
}

function paintGloves(ctx, rng, look) {
  const R = REGION.MITTEN;
  if (look.hoodie) {
    leather(ctx, rng, R, { hex: look.gloves, darkHex: tone(look.gloves, 0.6), edge: 0.1 });
    stitch(ctx, [[R.x + R.w * 0.3, R.y + R.h * 0.2], [R.x + R.w * 0.3, R.y + R.h * 0.9]], { color: 'rgba(230,200,170,0.7)', width: 1.6, dash: [5, 4] });
    stitch(ctx, [[R.x + R.w * 0.7, R.y + R.h * 0.2], [R.x + R.w * 0.7, R.y + R.h * 0.9]], { color: 'rgba(230,200,170,0.7)', width: 1.6, dash: [5, 4] });
    return;
  }
  paintMitten(ctx, rng, R, look.gloves);
}

/** 脸：u 从角色右手边到左手边，v 由下往上。 */
function paintFace(ctx, rng, look) {
  const R = REGION.FACE;
  const X = (u) => R.x + u * R.w;
  const Y = (v) => R.y + (1 - v) * R.h;
  clipRect(ctx, R, () => {
    ctx.fillStyle = '#EFCFB0';
    ctx.fillRect(R.x, R.y, R.w, R.h);
    softBlob(ctx, X(0.5), Y(0.62), R.w * 0.4, R.h * 0.24, 'rgba(255,236,220,0.6)');
    softBlob(ctx, X(0.3), Y(0.47), 40, 26, 'rgba(236,140,120,0.5)');
    softBlob(ctx, X(0.7), Y(0.47), 40, 26, 'rgba(236,140,120,0.5)');
    verticalShade(ctx, R, [[0, 'rgba(70,40,40,0.55)'], [0.22, 'rgba(70,40,40,0)'], [1, 'rgba(0,0,0,0)']]);
    for (const s of [-1, 1]) {
      const ex = X(0.5 + s * 0.14);
      const ey = Y(0.6);
      ctx.fillStyle = '#20161A';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 11, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - s * 3, ey - 5, 4, 0, Math.PI * 2);
      ctx.fill();
      line(ctx, [[ex - 16, Y(0.7)], [ex, Y(0.715)], [ex + 16, Y(0.7)]], '#4A3328', 6);
    }
    softBlob(ctx, X(0.5), Y(0.5), 16, 12, 'rgba(210,130,110,0.6)');
    if (look.hoodie) {
      // 白色针织面罩盖住鼻子以下。
      const top = Y(0.5);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(R.x, top + 10);
      ctx.quadraticCurveTo(X(0.5), top - 18, R.x + R.w, top + 10);
      ctx.lineTo(R.x + R.w, R.y + R.h);
      ctx.lineTo(R.x, R.y + R.h);
      ctx.closePath();
      ctx.clip();
      knitRibs(ctx, rng, R, { hex: HEX.knitBrim, ribW: 14, vStep: 10, depth: 0.09 });
      verticalShade(ctx, R, [[0.4, 'rgba(120,130,150,0.25)'], [0.55, 'rgba(0,0,0,0)'], [1, 'rgba(120,130,150,0.2)']]);
      ctx.restore();
      line(ctx, [[R.x, top + 10], [X(0.5), top - 4], [R.x + R.w, top + 10]], 'rgba(150,160,175,0.6)', 3);
    } else {
      line(ctx, [[X(0.45), Y(0.36)], [X(0.5), Y(0.34)], [X(0.55), Y(0.36)]], '#7A3E34', 4);
    }
  });
}

function painter(variant) {
  const look = LOOK[variant] ?? LOOK.customerCyan;
  return (ctx, w, h, rng) => {
    ctx.fillStyle = look.jacket;
    ctx.fillRect(0, 0, w, h);
    paintJacket(ctx, rng, look);
    paintSleeve(ctx, rng, look);
    paintHead(ctx, rng, look);
    paintFur(ctx, rng, look);
    paintPants(ctx, rng, look);
    paintBoot(ctx, rng, look);
    paintGloves(ctx, rng, look);
    paintFace(ctx, rng, look);
    fillTile(ctx, fabricTile(rng, look.head, { size: 64 }), REGION.LEATHER);
    fillTile(ctx, fabricTile(rng, look.pants, { size: 64 }), REGION.EXTRA);
  };
}

/** @param {'helper2'|'customerCyan'|'customerYellow'} variant */
export function slimAtlas(variant = 'helper2') {
  const key = LOOK[variant] ? variant : 'customerCyan';
  const tex = getTexture(`char-${key}-atlas`, { w: ATLAS_W, h: ATLAS_H, painter: painter(key) });
  tex.anisotropy = 4;
  return tex;
}

export { LOOK as SLIM_LOOK };
