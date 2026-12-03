/**
 * OWNER: WP03
 * poseFromAnim(anim, t, body) 是纯函数：同样的参数永远得到同样的姿态，不读不写外部状态。
 * 相位只用 anim.phase（0..1，sim 按 t / 0.60 s 给），不在这里累加时间。
 *
 * 返回（角度都是弧度）：
 *   roll, bounce, lean, breath, toolSpin   身体整体（冻结字段，含义不变）
 *   legL, legR                             髋关节绕 X，正值向后摆
 *   kneeL, kneeR                           膝关节绕 X，正值小腿向后弯（只有壮体型有膝）
 *   armL, armR                             { x, z } 肩关节欧拉角；harvest 时由 rig 改成握杆
 *   grip                                   true = 双手握工具杆（只在 harvest）
 *   headNod                                头部（兜帽）点头，跟着弹跳
 *
 * 对照原视频逐帧（30 fps，一步 9 帧、一周期 18 帧 = 0.60 s）：
 *   跑：腿前摆 40°、后摆 60°，后摆到底时膝弯 88°，靴子从大衣下摆后方踢出（t00.00 前后 30 fps 逐帧）；
 *       手臂反向 ±50° 并外张 24°（t00.00 背面，双臂剪影离开身体），左右侧倾 ±11°，一周期弹两下（|sin|×0.05），
 *       壮体型前倾 16°（review-a ISS-11：原片跑动前倾 16–20°），瘦体型最多 4°。
 *   背着高塔（carrying）：前倾至少 9°，手臂摆幅收到 0.6。
 *   收割：双手前伸握杆，前倾 20°，侧倾减到 0.7，腿照跑。
 *   待机：壮体型手臂外张 11°，瘦体型 2°，1% 呼吸起伏。
 *   售卖（serve，2 号帮手在柜台）：双手略前，2% 呼吸，周期 1.2 s。
 *   走（顾客排队、离场）：腿 ±22°、手臂 ±18°，侧倾 6°，弹跳 0.02。
 * 瘦体型（顾客、2 号帮手）步幅乘 0.85。
 */

import { PROP } from '../../config/units.js';

const DEG = Math.PI / 180;

/** 收割时的前倾（不背东西）。tools.toolHeadOffset 用它算刀盘离地高度。 */
export const HARVEST_LEAN = 20 * DEG;

const GAIT = {
  run: { leg: 40 * DEG, back: 60 * DEG, knee: 88 * DEG, arm: 50 * DEG, roll: PROP.runRollDeg * DEG, bounce: PROP.runBounce, lean: 16 * DEG },
  walk: { leg: 22 * DEG, back: 26 * DEG, knee: 24 * DEG, arm: 18 * DEG, roll: 6 * DEG, bounce: 0.02, lean: 2 * DEG },
};

/** 膝盖在后摆最远之后约 0.05 周期弯到最大，脚跟向后上方踢起。 */
const KNEE_LAG = 0.05;

function kneeKick(phase) {
  const s = Math.sin((phase - KNEE_LAG) * Math.PI * 2);
  return s > 0 ? s ** 1.5 : 0;
}

/**
 * @param {import('../../contracts.js').AnimState & { tool?: string, toolSpin?: number }} anim
 * @param {number} t
 * @param {'stout'|'slim'} [body]
 */
export function poseFromAnim(anim, t, body = 'stout') {
  const mode = anim?.mode ?? 'idle';
  const phase = anim?.phase ?? 0;
  const carrying = Boolean(anim?.carrying);
  const k = body === 'slim' ? 0.85 : 1;
  const splay = body === 'slim' ? 2 * DEG : 11 * DEG;
  const w = Math.sin(phase * Math.PI * 2);
  const out = {
    roll: 0,
    bounce: 0,
    lean: 0,
    breath: 1,
    toolSpin: 0,
    legL: 0,
    legR: 0,
    kneeL: 0,
    kneeR: 0,
    armL: { x: 0, z: splay },
    armR: { x: 0, z: -splay },
    grip: false,
    headNod: 0,
  };

  if (mode === 'run' || mode === 'harvest' || mode === 'walk') {
    const g = mode === 'walk' ? GAIT.walk : GAIT.run;
    const armK = carrying ? 0.6 : 1;
    const back = body === 'slim' ? g.leg : g.back;
    out.legL = w * (w > 0 ? back : g.leg) * k;
    out.legR = -w * (w < 0 ? back : g.leg) * k;
    out.kneeL = kneeKick(phase) * g.knee * k;
    out.kneeR = kneeKick(phase + 0.5) * g.knee * k;
    const runSplay = body === 'slim' ? splay : 24 * DEG;
    out.armL = { x: -w * g.arm * k * armK, z: runSplay };
    out.armR = { x: w * g.arm * k * armK, z: -runSplay };
    out.roll = w * g.roll * k;
    out.bounce = Math.abs(w) * g.bounce * k;
    out.lean = body === 'slim' ? Math.min(g.lean, 4 * DEG) : g.lean;
    out.headNod = -Math.abs(w) * 3 * DEG;
    if (carrying) out.lean = Math.max(out.lean, 9 * DEG);
    if (mode === 'harvest') {
      out.grip = true;
      out.lean = HARVEST_LEAN;
      out.roll *= 0.7;
    }
  } else if (mode === 'serve') {
    const s = Math.sin((t / 1.2) * Math.PI * 2);
    out.breath = 1 + s * 0.02;
    out.armL = { x: -18 * DEG, z: splay * 0.6 };
    out.armR = { x: -18 * DEG, z: -splay * 0.6 };
    out.lean = 3 * DEG;
  } else {
    const s = Math.sin(t * 1.4);
    out.breath = 1 + s * 0.01;
    out.armL = { x: -2 * DEG, z: splay + s * DEG };
    out.armR = { x: -2 * DEG, z: -splay - s * DEG };
    if (carrying) out.lean = 4 * DEG;
  }

  const rps = anim?.tool === 'mower4' ? PROP.mower.rps : PROP.scythe.rps;
  out.toolSpin = anim?.toolSpin ?? t * rps * Math.PI * 2;
  return out;
}
