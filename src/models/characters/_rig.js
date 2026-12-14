/**
 * OWNER: WP03
 * 角色骨架：hero.js、slim.js 只负责几何和贴图，层级与动画在这里统一。
 *
 *   root（脚底中心，面向 +Z）
 *   ├─ body          root.children[0]：侧倾 / 前倾 / 弹跳 / 呼吸
 *   │  ├─ torso      合并网格（上衣、兜帽或帽子、脸、毛边、口袋……）
 *   │  ├─ armL/armR  肩关节；袖子 + 毛袖口 + 手套合成一个网格
 *   │  ├─ legL/legR  髋关节；裤腿 + 靴子（壮体型：裤腿下再挂 kneeL/kneeR，靴子在膝下）
 *   │  └─ handAnchor units.BODY.*.handAnchor，工具挂这里，跟着前倾侧倾走
 *   └─ backAnchor    units.BODY.*.backAnchor（sim 的背负堆按这个偏移摆放）
 *
 * update(anim, t) 每次都从 poseFromAnim 的结果整体写一遍，不读上一帧，不累加。
 * 工具只在 harvest 时显示、双手握杆；其余模式工具藏起来，手臂自由摆。
 */

import * as THREE from 'three';
import { poseFromAnim } from './anim.js';
import { createTool } from './tools.js';
import { addPart, pivot, setGlowOn } from './_parts.js';

const DOWN = new THREE.Vector3(0, -1, 0);

/**
 * @param {object} def
 * @param {string} def.name
 * @param {'stout'|'slim'} def.kind
 * @param {{ height: number, handAnchor: number[], backAnchor: number[] }} def.spec
 * @param {THREE.Material} def.material
 * @param {THREE.BufferGeometry} def.torso
 * @param {(side: 1|-1) => THREE.BufferGeometry} def.arm
 * @param {(side: 1|-1) => THREE.BufferGeometry} def.leg
 * @param {(side: 1|-1) => THREE.BufferGeometry} [def.boot]  有它就在髋下 kneeDrop 处加膝关节，靴子挂膝上
 * @param {number} [def.kneeDrop]
 * @param {[number, number, number]} def.shoulder  左肩（+X）位置
 * @param {[number, number, number]} def.hip       左髋（+X）位置
 * @param {number} def.armLength 肩关节到手心
 */
export function buildRig(def) {
  const { spec, material } = def;
  const root = new THREE.Group();
  root.name = def.name;
  const body = new THREE.Group();
  body.name = 'body';
  root.add(body);

  addPart(body, def.torso, material, { name: 'torso' });
  const [sx, sy, sz] = def.shoulder;
  const [hx, hy, hz] = def.hip;
  const armL = pivot(body, 'armL', sx, sy, sz);
  const armR = pivot(body, 'armR', -sx, sy, sz);
  const legL = pivot(body, 'legL', hx, hy, hz);
  const legR = pivot(body, 'legR', -hx, hy, hz);
  addPart(armL, def.arm(1), material, { name: 'sleeveL' });
  addPart(armR, def.arm(-1), material, { name: 'sleeveR' });
  addPart(legL, def.leg(1), material, { name: 'legL' });
  addPart(legR, def.leg(-1), material, { name: 'legR' });
  const knees = def.boot
    ? [legL, legR].map((leg, i) => {
      const knee = pivot(leg, i === 0 ? 'kneeL' : 'kneeR', 0, -def.kneeDrop, 0);
      addPart(knee, def.boot(i === 0 ? 1 : -1), material, { name: i === 0 ? 'bootL' : 'bootR' });
      return knee;
    })
    : null;

  const handAnchor = new THREE.Object3D();
  handAnchor.name = 'handAnchor';
  handAnchor.position.set(spec.handAnchor[0], spec.handAnchor[1], spec.handAnchor[2]);
  body.add(handAnchor);
  const backAnchor = new THREE.Object3D();
  backAnchor.name = 'backAnchor';
  backAnchor.position.set(spec.backAnchor[0], spec.backAnchor[1], spec.backAnchor[2]);
  root.add(backAnchor);

  let tool = null;
  let grips = null;
  let glow = 0;
  const dir = new THREE.Vector3();
  const grip = new THREE.Vector3();

  /** 握点从工具局部换到 body 局部（工具 root 反转了前倾侧倾）。 */
  function aim(arm, local) {
    grip.copy(local).applyEuler(tool.root.rotation).add(handAnchor.position);
    dir.copy(grip).sub(arm.position);
    const d = dir.length();
    arm.quaternion.setFromUnitVectors(DOWN, dir.multiplyScalar(1 / d));
    const stretch = Math.min(1.18, Math.max(0.85, d / def.armLength));
    arm.scale.set(1, stretch, 1);
  }

  function swing(arm, r) {
    arm.rotation.set(r.x, 0, r.z);
    arm.scale.set(1, 1, 1);
  }

  return {
    root,
    height: spec.height,
    handAnchor,
    backAnchor,
    get currentTool() { return tool; },
    setTool(kind) {
      if (tool) handAnchor.remove(tool.root);
      tool = null;
      grips = null;
      if (!kind || kind === 'none') return;
      tool = createTool(kind);
      handAnchor.add(tool.root);
      grips = tool.grips;
      setGlowOn(tool.materials, glow);
      return tool;
    },
    setGlow(v) {
      glow = v;
      setGlowOn([material], v);
      if (tool) setGlowOn(tool.materials, v);
    },
    update(anim, t) {
      const pose = poseFromAnim(anim, t, def.kind);
      body.position.set(0, pose.bounce, 0);
      body.rotation.set(pose.lean, 0, pose.roll);
      body.scale.set(1, pose.breath, 1);
      legL.rotation.set(pose.legL, 0, 0);
      legR.rotation.set(pose.legR, 0, 0);
      if (knees) {
        knees[0].rotation.set(pose.kneeL, 0, 0);
        knees[1].rotation.set(pose.kneeR, 0, 0);
      }
      const holding = Boolean(tool && grips && pose.grip);
      if (tool) {
        tool.root.visible = holding;
        tool.root.rotation.set(-pose.lean, 0, -pose.roll);
        tool.spinPivot.rotation.y = pose.toolSpin;
      }
      if (holding) {
        aim(armL, grips[0]);
        aim(armR, grips[1]);
      } else {
        swing(armL, pose.armL);
        swing(armR, pose.armR);
      }
    },
  };
}
