/**
 * 冻结贴图缓存（WP00）。
 *
 * getTexture(name, { w, h, painter, repeat?, mipmaps = true }) -> CanvasTexture
 *   按 name 缓存。painter(ctx, w, h, rng) 只用 2D canvas 画，rng 由本模块按 name 提供，
 *   不要在 painter 里调用 Math.random。同一种子永远得到同一张贴图。
 *
 * createDynamicTexture(name, w, h) -> { texture, redraw(painter, state) }
 *   HUD、垫面、气泡这种会变的图用它。redraw 的 painter(ctx, w, h, state) 不接收 rng。
 *
 * 贴图色彩空间是 SRGB。重复贴图把 repeat 设成 [sx, sy]。
 */

import * as THREE from 'three';
import { rng } from '../core/rng.js';

const cache = new Map();

function makeCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  return { canvas, ctx };
}

function asTexture(canvas, { repeat, mipmaps }) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = mipmaps;
  texture.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  if (repeat) {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(repeat[0], repeat[1]);
  }
  return texture;
}

/**
 * @param {string} name
 * @param {{ w: number, h: number, painter: Function, repeat?: [number, number], mipmaps?: boolean }} opts
 */
export function getTexture(name, { w, h, painter, repeat = null, mipmaps = true }) {
  const hit = cache.get(name);
  if (hit) return hit;
  const { canvas, ctx } = makeCanvas(w, h);
  painter(ctx, w, h, rng(name));
  const texture = asTexture(canvas, { repeat, mipmaps });
  texture.name = name;
  cache.set(name, texture);
  return texture;
}

/**
 * @param {string} name
 * @param {number} w
 * @param {number} h
 */
export function createDynamicTexture(name, w, h) {
  const { canvas, ctx } = makeCanvas(w, h);
  const texture = asTexture(canvas, { repeat: null, mipmaps: false });
  texture.name = name;
  return {
    texture,
    canvas,
    /**
     * @param {(ctx: CanvasRenderingContext2D, w: number, h: number, state: any) => void} painter
     * @param {any} state
     */
    redraw(painter, state) {
      ctx.clearRect(0, 0, w, h);
      painter(ctx, w, h, state);
      texture.needsUpdate = true;
    },
  };
}

/** 测试或切场景时丢掉缓存。运行时回放不要调用。 */
export function clearTextureCache() {
  for (const texture of cache.values()) texture.dispose();
  cache.clear();
}
