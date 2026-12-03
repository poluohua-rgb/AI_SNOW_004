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

startApp({
  mode,
  t: Number(params.get('t') ?? 0),
  speed: Number(params.get('speed') ?? 1),
  padQuirk: params.get('padQuirk') === '1',
  mute: params.get('mute') === '1' || mode === 'capture',
  debug: params.get('debug') === '1',
  ref: params.get('ref') || '',
});
