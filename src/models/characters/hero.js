/**
 * OWNER: WP03 — 整文件替换。导入路径保持 createHero 这个名字。
 *
 * createHero({ variant: 'hero' | 'helper1' }) -> CharacterRig
 *   root 原点在双脚中心，面向局部 +Z。
 *   height = 1.00，handAnchor 对齐 units.BODY.stout.handAnchor。
 *   setTool('none' | 'scythe3' | 'mower4')
 *   setGlow(0..1)
 *   update(anim, t) 只读参数，不累积。
 *
 * helper1 与主角同体型，多一条黄色领巾。脚环不在这个文件里。
 */

import * as THREE from 'three';
import { BODY } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { addBox, mat, paintGlow } from '../_mesh.js';
import { addOutline } from '../../render/materials/outline.js';
import { poseFromAnim } from './anim.js';
import { createTool } from './tools.js';

/** @param {{ variant?: 'hero'|'helper1' }} [opts] */
export function createHero({ variant = 'hero' } = {}) {
  const spec = BODY.stout;
  const root = new THREE.Group();
  root.name = variant;
  const body = new THREE.Group();
  root.add(body);

  addBox(body, 0.16, 0.12, 0.26, HEX.boots, -0.12, 0.06, 0.02);
  addBox(body, 0.16, 0.12, 0.26, HEX.boots, 0.12, 0.06, 0.02);
  addBox(body, 0.18, 0.26, 0.2, HEX.coat, -0.12, 0.25, 0);
  addBox(body, 0.18, 0.26, 0.2, HEX.coat, 0.12, 0.25, 0);
  addBox(body, spec.shoulder, 0.4, 0.34, HEX.coat, 0, 0.56, 0, {
    outline: true,
    outlineColor: HEX.outlineActor,
    opacity: 1,
  });
  addBox(body, spec.shoulder + 0.04, 0.06, 0.36, HEX.fur, 0, 0.38, 0);
  addBox(body, 0.05, 0.32, 0.02, HEX.strap, -0.14, 0.56, 0.18);
  addBox(body, 0.05, 0.32, 0.02, HEX.strap, 0.14, 0.56, 0.18);
  addBox(body, 0.12, 0.1, 0.06, HEX.strap, -0.12, 0.48, 0.2);
  addBox(body, 0.12, 0.1, 0.06, HEX.strap, 0.12, 0.48, 0.2);
  addBox(body, 0.16, 0.12, 0.02, HEX.patch, 0, 0.46, -0.18);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), mat(HEX.skin));
  head.position.set(0, 0.9, 0.02);
  head.castShadow = true;
  body.add(head);
  addOutline(head, { color: HEX.outlineActor, opacity: 1 });
  addBox(body, 0.2, 0.08, 0.06, HEX.brow, 0, 0.82, 0.14);
  if (variant === 'helper1') addBox(body, 0.26, 0.06, 0.08, HEX.scarf, 0, 0.74, 0.16);

  const handAnchor = new THREE.Object3D();
  handAnchor.name = 'handAnchor';
  handAnchor.position.set(spec.handAnchor[0], spec.handAnchor[1], spec.handAnchor[2]);
  root.add(handAnchor);
  const backAnchor = new THREE.Object3D();
  backAnchor.name = 'backAnchor';
  backAnchor.position.set(spec.backAnchor[0], spec.backAnchor[1], spec.backAnchor[2]);
  root.add(backAnchor);

  let tool = null;
  return {
    root,
    height: spec.height,
    handAnchor,
    setTool(kind) {
      if (tool) handAnchor.remove(tool.root);
      tool = null;
      if (!kind || kind === 'none') return;
      tool = createTool(kind);
      handAnchor.add(tool.root);
    },
    setGlow(v) {
      paintGlow(root, v);
    },
    update(anim, t) {
      const pose = poseFromAnim(anim, t, 'stout');
      body.rotation.x = pose.lean;
      body.rotation.z = pose.roll;
      body.position.y = pose.bounce;
      body.scale.set(1, pose.breath, 1);
      if (tool) tool.spinPivot.rotation.y = pose.toolSpin;
    },
  };
}
