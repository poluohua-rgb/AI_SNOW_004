/**
 * OWNER: WP03 — 整文件替换。
 * createSlimCharacter({ variant: 'helper2' | 'customerCyan' | 'customerYellow' }) -> CharacterRig
 * height = 0.85，handAnchor 对齐 units.BODY.slim.handAnchor。
 */

import * as THREE from 'three';
import { BODY } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { addBox, mat, paintGlow } from '../_mesh.js';
import { addOutline } from '../../render/materials/outline.js';
import { poseFromAnim } from './anim.js';
import { createTool } from './tools.js';

const LOOK = {
  helper2: { top: HEX.cyanCloth, cloth: HEX.cyanCloth, pants: HEX.slimPants, boots: HEX.slimGloves, brim: HEX.knitBrim },
  customerCyan: { top: HEX.hood, cloth: HEX.cyanCloth, pants: HEX.hoodPants, boots: HEX.customerBoots, brim: HEX.collarFur },
  customerYellow: { top: HEX.hood, cloth: HEX.yellowJacket, pants: HEX.hoodPants, boots: HEX.customerBoots, brim: HEX.collarFur },
};

/** @param {{ variant?: 'helper2'|'customerCyan'|'customerYellow' }} [opts] */
export function createSlimCharacter({ variant = 'helper2' } = {}) {
  const spec = BODY.slim;
  const look = LOOK[variant] ?? LOOK.helper2;
  const root = new THREE.Group();
  root.name = variant;
  const body = new THREE.Group();
  root.add(body);
  const shoulder = spec.shoulder;

  addBox(body, 0.12, 0.1, 0.22, look.boots, -0.08, 0.05, 0.02);
  addBox(body, 0.12, 0.1, 0.22, look.boots, 0.08, 0.05, 0.02);
  addBox(body, 0.12, 0.28, 0.16, look.pants, -0.08, 0.24, 0);
  addBox(body, 0.12, 0.28, 0.16, look.pants, 0.08, 0.24, 0);
  addBox(body, shoulder, 0.32, 0.26, look.cloth, 0, 0.5, 0, {
    outline: true,
    outlineColor: HEX.outlineActor,
    opacity: 1,
  });
  addBox(body, shoulder + 0.02, 0.04, 0.28, HEX.white, 0, 0.36, 0);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), mat(look.top));
  head.position.set(0, 0.74, 0.02);
  head.castShadow = true;
  body.add(head);
  addOutline(head, { color: HEX.outlineActor, opacity: 1 });
  addBox(body, 0.22, 0.05, 0.16, look.brim, 0, 0.8, 0.02);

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
      const pose = poseFromAnim(anim, t, 'slim');
      body.rotation.x = pose.lean;
      body.rotation.z = pose.roll;
      body.position.y = pose.bounce;
      body.scale.set(1, pose.breath, 1);
      if (tool) tool.spinPivot.rotation.y = pose.toolSpin;
    },
  };
}
