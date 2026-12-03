/**
 * OWNER: WP03 — 整文件替换。
 * poseFromAnim(anim, t, body) 是纯函数。跑步周期 0.60s，侧倾 ±11°，弹跳 0.05。
 * 相位用 anim.phase（0..1），不要在这里累加时间。toolSpin 优先用 anim.toolSpin。
 */

import { PROP } from '../../config/units.js';

/**
 * @param {import('../../contracts.js').AnimState & { tool?: string, toolSpin?: number }} anim
 * @param {number} t
 * @param {'stout'|'slim'} [body]
 */
export function poseFromAnim(anim, t, body = 'stout') {
  const mode = anim?.mode ?? 'idle';
  const phase = anim?.phase ?? 0;
  const carrying = Boolean(anim?.carrying);
  const slim = body === 'slim' ? 0.85 : 1;
  const wave = Math.sin(phase * Math.PI * 2);
  let roll = 0;
  let bounce = 0;
  let lean = 0;
  let breath = 1;
  if (mode === 'run' || mode === 'harvest' || mode === 'walk') {
    roll = wave * (PROP.runRollDeg * Math.PI / 180) * slim;
    bounce = Math.abs(wave) * PROP.runBounce * slim;
    if (mode === 'harvest' || carrying) lean = 0.14;
  } else if (mode === 'serve') {
    breath = 1 + Math.sin(t * Math.PI * 2) * 0.02;
  } else {
    breath = 1 + Math.sin(t * 1.4) * 0.008;
  }
  const rps = anim?.tool === 'mower4' ? PROP.mower.rps : PROP.scythe.rps;
  const toolSpin = anim?.toolSpin ?? t * rps * Math.PI * 2;
  return { roll, bounce, lean, breath, toolSpin };
}
