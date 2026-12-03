/**
 * OWNER: WP13 — 可以在这个检查上加规则。
 * 现在禁止仓库里出现 png/jpg/gif/webp/mp4/wav（out/ 和 node_modules/ 除外），
 * 也禁止 src/ 和 index 里出现 REF_DIR 或参考帧目录。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bannedExt = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.mp4', '.wav']);
const skip = new Set(['node_modules', 'out', '.git']);
const bad = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (bannedExt.has(path.extname(entry.name).toLowerCase())) bad.push(full);
  }
}

walk(root);
const sources = [];
function walkJs(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkJs(full);
    else if (/\.(js|mjs|html)$/.test(entry.name)) sources.push(full);
  }
}
walkJs(path.join(root, 'src'));
for (const file of ['index.html', 'gallery.html']) sources.push(path.join(root, file));
for (const file of sources) {
  const text = fs.readFileSync(file, 'utf8');
  if (text.includes('REF_DIR') || text.includes('frames/uniform')) bad.push(`${file} references reference frames`);
}

if (bad.length) {
  console.error(bad.join('\n'));
  process.exit(1);
}
console.log('originality check ok');
