/**
 * OWNER: WP06。地面交互区贴花：圆角虚线框 / 虚线圆环，里面放资源图标。
 *
 * paintZoneDecal(ctx, { kind, active = false, shape })
 *   kind    'feed' 麦束图标 | 'cashPickup' 钞票图标 | 'milkPickup' 奶箱图标 | 'pallet' 只有框
 *           'sellStand' 虚线圆环 | 'pad' 不画（升级垫用 paintPadFace）
 *   active  有人站进去：虚线变绿、底色泛绿
 *   shape   layout.zones[].shape：{ kind: 'rect', size: [沿局部 X, 沿局部 Z] } 或 { kind: 'circle', r }
 *
 * zoneDecalSize(zone | shape) -> [宽, 高]（世界单位），贴图按这个比例开画布即可，分辨率随意。
 *   矩形：宽 = size[1] + 2·margin（沿局部 Z），高 = size[0] + 2·margin（沿局部 X）；圆：2r + 2·margin。
 *
 * 朝向和升级垫一样：贴图右 → 局部 +Z，贴图上 → 局部 +X。sim/geom.js 里局部 X = (cos rotY, sin rotY)，
 * 换成 three.js 是 mesh.rotation.y = −rotY（叠在贴花基底之后）。
 *
 * 尺寸按 t08–t13 把画面反投影到地面实测（0.0025 单位/px），再按透视换到画面中心尺度
 * （原片近大远小，每往下 1 px 放大约 0.0144%，见 perspectiveFactor）：线宽 0.036；矩形四角是带圆弧的
 * L 形（外缘臂长 0.187，中线圆角 0.044），每条边中间均匀排 0.171 长的短划、间隙约 0.097。
 * 收钱区的短划、臂长整体是投料区的 0.72 倍，线宽一样。售奶圆环 5 段，每段占 65%，线宽 0.03。
 * 线外有一圈压暗描边。站上去只换颜色，大小不变（t06.50 实测）。
 */

export const ZONE_DECAL = Object.freeze({
  margin: 0.03,
  line: 0.036,
  halo: 0.008,
  dash: 0.171,
  gap: 0.097,
  cornerArm: 0.187,
  cornerRadius: 0.044,
  patternScale: Object.freeze({ cashPickup: 0.72 }),
  ringLine: 0.03,
  ringDashes: 5,
  ringDashFraction: 0.65,
  ringPhaseDeg: 237,
  feedIconOffset: Object.freeze([-0.02, -0.15]),
  iconScale: Object.freeze({ feed: 1.1, cashPickup: 0.923, milkPickup: 1 }),
});

/** 原片透视：画面 y 处的地面尺度 / 画面中心的尺度。拟合焦距 6295 px、俯仰 47.68°，斜率 cot(p)/f ≈ 1.44e-4 / px。 */
export function perspectiveFactor(screenY) {
  return 1 + 1.44e-4 * (screenY - 640);
}

export const ZONE_COLORS = Object.freeze({
  line: '#FFFFFF',
  lineHalo: 'rgba(60, 34, 18, 0.42)',
  lineActive: '#08F97F',
  lineActiveHalo: 'rgba(6, 138, 46, 0.92)',
  fill: 'rgba(236, 244, 250, 0.07)',
  fillActive: 'rgba(48, 211, 136, 0.2)',
  baleTop: '#F5D304',
  baleShade: '#E3B61B',
  baleSide: '#B78931',
  baleLine: '#84520A',
  bill: '#28C314',
  billBack: '#1F9C18',
  billEdge: 'rgba(28, 112, 18, 0.9)',
  billLight: '#74EE5E',
  billRing: '#86F276',
  billCore: '#19B511',
  crate: '#2990D9',
  crateDark: '#1C64B0',
  crateCap: '#04C1F3',
});

function shapeOf(z) {
  return z?.shape ?? z ?? null;
}

function extent(shape) {
  if (!shape) return null;
  const r = shape.r ?? shape.radius;
  if (shape.kind === 'circle' || (r != null && shape.size == null)) return { circle: true, w: 2 * r, h: 2 * r };
  if (shape.size) return { circle: false, w: shape.size[1], h: shape.size[0] };
  return null;
}

export function zoneDecalSize(zone) {
  const e = extent(shapeOf(zone)) ?? { w: 1, h: 1 };
  const m = ZONE_DECAL.margin;
  return [e.w + 2 * m, e.h + 2 * m];
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 中线半宽 a×b 的矩形虚线：四角 L 形 + 每边均匀排的短划。 */
function rectDashPath(ctx, a, b, k) {
  const { line } = ZONE_DECAL;
  const dash = ZONE_DECAL.dash * k;
  const gap = ZONE_DECAL.gap * k;
  const cornerArm = ZONE_DECAL.cornerArm * k;
  const rc = ZONE_DECAL.cornerRadius * k;
  const arm = cornerArm - line / 2;
  ctx.beginPath();
  for (const [sx, sy] of [[1, -1], [1, 1], [-1, 1], [-1, -1]]) {
    const ax = Math.max(rc, Math.min(arm, a));
    const ay = Math.max(rc, Math.min(arm, b));
    ctx.moveTo(sx * (a - ax), sy * b);
    ctx.lineTo(sx * (a - rc), sy * b);
    ctx.arcTo(sx * a, sy * b, sx * a, sy * (b - rc), rc);
    ctx.lineTo(sx * a, sy * (b - ay));
  }
  const side = (len, emit) => {
    const span = 2 * len - 2 * (cornerArm - line / 2);
    const n = Math.max(0, Math.round((span - gap) / (dash + gap)));
    if (n === 0) return;
    const g = (span - n * dash) / (n + 1);
    const start = -span / 2;
    for (let i = 0; i < n; i += 1) {
      const s0 = start + g + i * (dash + g);
      emit(s0, s0 + dash);
    }
  };
  side(a, (s0, s1) => { ctx.moveTo(s0, -b); ctx.lineTo(s1, -b); ctx.moveTo(s0, b); ctx.lineTo(s1, b); });
  side(b, (s0, s1) => { ctx.moveTo(-a, s0); ctx.lineTo(-a, s1); ctx.moveTo(a, s0); ctx.lineTo(a, s1); });
}

function ringDashPath(ctx, r) {
  const { ringDashes: n, ringDashFraction: f, ringPhaseDeg } = ZONE_DECAL;
  const step = (Math.PI * 2) / n;
  const p0 = (ringPhaseDeg * Math.PI) / 180;
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) {
    const s = p0 + i * step;
    ctx.moveTo(Math.cos(s) * r, Math.sin(s) * r);
    ctx.arc(0, 0, r, s, s + step * f);
  }
}

function strokeDashes(ctx, active, line = ZONE_DECAL.line) {
  const { halo } = ZONE_DECAL;
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = active ? ZONE_COLORS.lineActiveHalo : ZONE_COLORS.lineHalo;
  ctx.lineWidth = line + 2 * halo;
  ctx.stroke();
  ctx.strokeStyle = active ? ZONE_COLORS.lineActive : ZONE_COLORS.line;
  ctx.lineWidth = line;
  ctx.stroke();
}

/** 俯看的麦束：两端短块 + 中间鼓起一段，下沿露一条侧面。长轴朝画布右下 37°。 */
function drawBaleIcon(ctx) {
  const C = ZONE_COLORS;
  ctx.save();
  ctx.rotate(0.65);
  const L = 0.255;
  const W = 0.15;
  const bulge = 0.012;
  const side = 0.036;
  const endLen = 0.058;
  const r = 0.018;
  const pieces = [
    [-L / 2, endLen, W],
    [-L / 2 + endLen, L - 2 * endLen, W + 2 * bulge],
    [L / 2 - endLen, endLen, W],
  ];
  const silhouette = () => {
    ctx.beginPath();
    for (const [x0, len, w] of pieces) {
      roundRectSub(ctx, x0, -w / 2, len, w + side, r);
    }
  };
  ctx.lineJoin = 'round';
  ctx.strokeStyle = C.baleLine;
  ctx.lineWidth = 0.02;
  silhouette();
  ctx.stroke();
  ctx.fillStyle = C.baleSide;
  silhouette();
  ctx.fill();
  for (const [x0, len, w] of pieces) {
    const g = ctx.createLinearGradient(0, -w / 2, 0, w / 2);
    g.addColorStop(0, C.baleTop);
    g.addColorStop(0.55, C.baleTop);
    g.addColorStop(1, C.baleShade);
    ctx.fillStyle = g;
    ctx.beginPath();
    roundRectSub(ctx, x0, -w / 2, len, w, r);
    ctx.fill();
  }
  ctx.strokeStyle = C.baleLine;
  ctx.lineWidth = 0.009;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const x of [-L / 2 + endLen, L / 2 - endLen]) {
    ctx.moveTo(x, -W / 2 - bulge + 0.004);
    ctx.lineTo(x, W / 2 + bulge + side - 0.006);
  }
  ctx.stroke();
  ctx.restore();
}

function roundRectSub(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function octagonPath(ctx, rx, ry, cut) {
  ctx.beginPath();
  const pts = [
    [-rx + cut, -ry], [rx - cut, -ry], [rx, -ry + cut], [rx, ry - cut],
    [rx - cut, ry], [-rx + cut, ry], [-rx, ry - cut], [-rx, -ry + cut],
  ];
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** 两张叠着的钞票平躺在地上，长边沿贴图竖向。 */
function drawBillIcon(ctx) {
  const C = ZONE_COLORS;
  const w = 0.108;
  const h = 0.176;
  const r = 0.012;
  ctx.save();
  ctx.rotate(-0.14);
  ctx.lineJoin = 'round';
  ctx.fillStyle = C.billBack;
  ctx.strokeStyle = C.billEdge;
  ctx.lineWidth = 0.008;
  ctx.beginPath();
  roundRectSub(ctx, -w / 2 + 0.02, -h / 2 + 0.014, w, h, r);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = C.bill;
  ctx.beginPath();
  roundRectSub(ctx, -w / 2, -h / 2, w, h, r);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = C.billLight;
  ctx.lineWidth = 0.006;
  ctx.beginPath();
  roundRectSub(ctx, -w / 2 + 0.011, -h / 2 + 0.011, w - 0.022, h - 0.022, 0.006);
  ctx.stroke();
  octagonPath(ctx, 0.041, 0.04, 0.019);
  ctx.fillStyle = C.billCore;
  ctx.fill();
  ctx.strokeStyle = C.billRing;
  ctx.lineWidth = 0.009;
  ctx.stroke();
  ctx.restore();
}

/** 俯看的蓝奶箱：外框 + 2×2 瓶盖。 */
function drawCrateIcon(ctx) {
  const C = ZONE_COLORS;
  const s = 0.2;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = C.crate;
  ctx.strokeStyle = C.crateDark;
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  roundRectSub(ctx, -s / 2, -s / 2, s, s, 0.022);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = C.crateCap;
  ctx.strokeStyle = C.crateDark;
  ctx.lineWidth = 0.007;
  for (const dx of [-1, 1]) {
    for (const dy of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dx * s * 0.23, dy * s * 0.23, s * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function paintZoneDecal(ctx, { kind = 'feed', active = false, shape, size } = {}) {
  const { width: W, height: H } = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (kind === 'pad') {
    ctx.restore();
    return;
  }
  const m = ZONE_DECAL.margin;
  let e = extent(shape);
  if (!e && size) e = { circle: kind === 'sellStand', w: size[0], h: size[1] };
  if (!e) {
    const k0 = W / (1 + 2 * m);
    e = { circle: kind === 'sellStand', w: W / k0 - 2 * m, h: H / k0 - 2 * m };
  }
  const k = W / (e.w + 2 * m);
  ctx.setTransform(k, 0, 0, k, W / 2, H / 2);
  if (e.circle) {
    const t = ZONE_DECAL.ringLine;
    const rr = e.w / 2 - t / 2;
    ctx.fillStyle = active ? ZONE_COLORS.fillActive : ZONE_COLORS.fill;
    ctx.beginPath();
    ctx.arc(0, 0, rr, 0, Math.PI * 2);
    ctx.fill();
    ringDashPath(ctx, rr);
    strokeDashes(ctx, active, t);
    ctx.restore();
    return;
  }
  const t = ZONE_DECAL.line;
  const pk = ZONE_DECAL.patternScale[kind] ?? 1;
  const a = e.w / 2 - t / 2;
  const b = e.h / 2 - t / 2;
  ctx.fillStyle = active ? ZONE_COLORS.fillActive : ZONE_COLORS.fill;
  roundRectPath(ctx, -a, -b, 2 * a, 2 * b, ZONE_DECAL.cornerRadius * pk);
  ctx.fill();
  rectDashPath(ctx, a, b, pk);
  strokeDashes(ctx, active);
  const is = ZONE_DECAL.iconScale[kind] ?? 1;
  if (kind === 'feed') {
    ctx.translate(ZONE_DECAL.feedIconOffset[0], ZONE_DECAL.feedIconOffset[1] * e.h);
    ctx.scale(is, is);
    drawBaleIcon(ctx);
  } else if (kind === 'cashPickup') {
    ctx.scale(is, is);
    drawBillIcon(ctx);
  } else if (kind === 'milkPickup') {
    ctx.scale(is, is);
    drawCrateIcon(ctx);
  }
  ctx.restore();
}
