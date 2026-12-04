/**
 * OWNER: WP14 — 解析 URL 并启动。骨架版已经认这些参数：
 *   ?mode=replay|play|capture
 *   &t=12.5        从这一秒开始
 *   &speed=0.25    回放倍率
 *   &padQuirk=1
 *   &mute=1
 *   &debug=1
 *   &ref=<参考帧目录 URL>   只给调试洋葱皮用，不要写进运行时代码的默认值
 */

import { startApp } from './app.js';

const params = new URLSearchParams(location.search);
const mode = params.get('mode') || 'replay';
// 回放和截图默认走原片的 100 垫数字（t=68 显示 75）。?padQuirk=0 关掉。试玩默认按剩余金额。
const quirkParam = params.get('padQuirk');
const padQuirk = mode === 'play' ? quirkParam === '1' : quirkParam !== '0';

startApp({
  mode,
  t: Number(params.get('t') ?? 0),
  speed: Number(params.get('speed') ?? 1),
  padQuirk,
  mute: params.get('mute') === '1' || mode === 'capture',
  debug: params.get('debug') === '1',
  ref: params.get('ref') || '',
  static: params.get('static') === '1',
  only: params.get('only') || '',
});
