/**
 * 把检测到的丛写进 data/layout.json 的 wheatFields[0].tufts。
 *   node tools/wheat-layout-tufts.mjs
 *
 * 输入 /tmp/wheat-tufts.json（wheat-tufts.mjs 的丛顶位置，y=TIP_H 平面）和
 * /tmp/wheat-tuft-seen.bin（每个 0.02 格子被看到的帧数）。
 * 丛根 = 丛顶位置 + ROOT_SHIFT。丛顶峰是奶白尖的重心，反投到 y=0.6 的平面上会落在
 * 丛根后面、偏左。按回放和原片麦色掩膜的整块对齐（8 个麦田时刻的 NCC 最优平移，
 * 两轮，中位合计 +20 px 右、+2 px 下）定：屏幕上丛根在丛顶峰右边约 9 px、
 * 下边约 17 px，即世界 (-0.059, 0.129)。
 * 近边 x < 2.45 的峰是栅栏桩顶（核对图见 wheat 报告），丢掉。
 * 整片都没入过镜的格子（多边形内、看到不足 20 帧）用泊松盘补：最小间距取检测
 * 丛最近邻距离的 10% 分位，密度取看得见的内部实测值。补的丛第三列记 0。
 * 写法：tufts: [[x, z, detected], ...]，两位小数。
 */
import fs from 'node:fs';
import { rng } from '../src/core/rng.js';
import { pointInPoly } from '../src/sim/geom.js';

const LAYOUT = 'data/layout.json';
export const ROOT_SHIFT = [-0.059, 0.129];
const MIN_V = 0.006;
const NEAR_X = 2.45;

function main() {
  const layout = JSON.parse(fs.readFileSync(LAYOUT, 'utf8'));
  const field = layout.wheatFields[0];
  const { tufts, grid } = JSON.parse(fs.readFileSync('/tmp/wheat-tufts.json', 'utf8'));
  const seen = new Float32Array(fs.readFileSync('/tmp/wheat-tuft-seen.bin').buffer.slice(0));
  const seenAt = (x, z) => {
    const gx = Math.round((x - grid.x0) / grid.res);
    const gy = Math.round((z - grid.z0) / grid.res);
    if (gx < 0 || gy < 0 || gx >= grid.w || gy >= grid.h) return 0;
    return seen[gy * grid.w + gx];
  };
  const detected = tufts
    .filter((t) => t.v >= MIN_V && t.x >= NEAR_X)
    .map((t) => [t.x + ROOT_SHIFT[0], t.z + ROOT_SHIFT[1]])
    .filter(([x, z]) => pointInPoly(x, z, field.polygon));

  const nn = detected.map((a) => {
    let m = Infinity;
    for (const b of detected) if (a !== b) m = Math.min(m, Math.hypot(a[0] - b[0], a[1] - b[1]));
    return m;
  }).sort((p, q) => p - q);
  const minD = nn[Math.floor(nn.length * 0.1)];

  // 实测密度：看得见、离多边形边至少 0.6 的格子
  let area = 0;
  let inner = 0;
  const cell = 0.1;
  const xs = field.polygon.map((p) => p[0]);
  const zs = field.polygon.map((p) => p[1]);
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const unseen = [];
  for (let z = z0 + cell / 2; z < z1; z += cell) {
    for (let x = Math.max(x0, NEAR_X) + cell / 2; x < x1; x += cell) {
      if (!pointInPoly(x, z, field.polygon)) continue;
      const s = seenAt(x, z);
      if (s < 20) { unseen.push([x, z]); continue; }
      if (x > NEAR_X + 0.6 && x < x1 - 0.6 && z > z0 + 0.6 && z < z1 - 0.6) area += cell * cell;
    }
  }
  for (const [x, z] of detected) {
    if (x > NEAR_X + 0.6 && x < x1 - 0.6 && z > z0 + 0.6 && z < z1 - 0.6 && seenAt(x - ROOT_SHIFT[0], z - ROOT_SHIFT[1]) >= 20) inner += 1;
  }
  const density = inner / area;

  const random = rng('wheat.fill', 0, field.id);
  const filled = [];
  const target = Math.round(unseen.length * cell * cell * density);
  const all = detected.slice();
  let tries = 0;
  while (filled.length < target && tries < target * 400) {
    tries += 1;
    const [cx, cz] = unseen[Math.floor(random() * unseen.length)];
    const x = cx + (random() - 0.5) * cell;
    const z = cz + (random() - 0.5) * cell;
    let ok = true;
    for (const p of all) {
      if (Math.abs(p[0] - x) < minD && Math.abs(p[1] - z) < minD && Math.hypot(p[0] - x, p[1] - z) < minD) { ok = false; break; }
    }
    if (!ok) continue;
    filled.push([x, z]);
    all.push([x, z]);
  }
  const round = (v) => Math.round(v * 100) / 100;
  field.tufts = [
    ...detected.sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([x, z]) => [round(x), round(z), 1]),
    ...filled.sort((a, b) => a[1] - b[1] || a[0] - b[0]).map(([x, z]) => [round(x), round(z), 0]),
  ];
  // 只改这一段文本，其余排版（0.0 之类）原样保留
  const raw = fs.readFileSync(LAYOUT, 'utf8');
  const rows = field.tufts.map((t) => `        [${t.join(', ')}]`).join(',\n');
  const block = `"estimatedTufts": ${field.tufts.length},\n      "tufts": [\n${rows}\n      ]`;
  const re = /"estimatedTufts": \d+(,\n\s+"tufts": \[[\s\S]*?\n {6}\])?/;
  if (!re.test(raw)) throw new Error('estimatedTufts not found');
  fs.writeFileSync(LAYOUT, raw.replace(re, block));
  console.log('detected', detected.length, 'filled', filled.length, 'density', density.toFixed(2), '/unit²',
    'minD', minD.toFixed(3), 'nn median', nn[nn.length >> 1].toFixed(3), 'unseen area', (unseen.length * cell * cell).toFixed(1));
}

if (process.argv[1]?.endsWith('wheat-layout-tufts.mjs')) main();
