/**
 * Node 测试用：把 bare import 'three' 指到 vendor 里的 r170。
 * 浏览器走 index.html 的 import map，不经过这个文件。
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const threeUrl = pathToFileURL(
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../vendor/three/three.module.min.js'),
).href;

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'three') return nextResolve(threeUrl, context);
  return nextResolve(specifier, context);
}
