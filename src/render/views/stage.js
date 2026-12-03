/**
 * OWNER: WP09 — 整文件替换成正式的视图绑定（实例化物品、角色、垫面、箭头）。
 * 骨架把占位模型摆进场景，并按 world 同步主角。锁定的建筑仍然画出来，方便看位置。
 */

import * as THREE from 'three';
import { PROP, PX_PER_UNIT_Y } from '../../config/units.js';
import { HEX } from '../../config/palette.js';
import { addOutline } from '../materials/outline.js';
import {
  createHero,
  createFootRing,
  createCow,
  createChicken,
  buildTerrain,
  fencePostAsset,
  fencePoints,
  wheatTuftAsset,
  createCrate,
  createPallet,
  createTree,
  createRock,
  createCowshed,
  createCoop,
  createPool,
  createCounter,
  itemAsset,
  createArrow,
} from '../../models/index.js';

function place(object, pos, rotY = 0) {
  object.position.set(pos[0], pos[1] ?? 0, pos[2]);
  object.rotation.y = rotY;
  return object;
}

function meshFromAsset(asset, y = 0) {
  const mesh = new THREE.Mesh(asset.geometry, asset.material);
  mesh.position.y = y + (asset.size ? asset.size[1] / 2 : 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  if (asset.outline) addOutline(mesh, asset.outline);
  return mesh;
}

/**
 * @param {THREE.Scene} scene
 * @param {object} layout
 */
export function createStage(scene, layout) {
  scene.add(buildTerrain(layout));

  for (const fence of layout.fences ?? []) {
    const pts = fencePoints(fence.polyline, fence.step ?? PROP.fencePost.spacing);
    if (!pts.length) continue;
    const asset = fencePostAsset();
    const mesh = new THREE.InstancedMesh(asset.geometry, asset.materials[0], pts.length);
    const dummy = new THREE.Object3D();
    pts.forEach(([x, z], index) => {
      dummy.position.set(x, 0, z);
      dummy.rotation.y = ((index * 17) % 10) * 0.004;
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    addOutline(mesh, asset.outline);
  }

  const wheat = wheatTuftAsset();
  const tuftCount = 24;
  const tufts = new THREE.InstancedMesh(wheat.geometry, wheat.material, tuftCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < tuftCount; i += 1) {
    const col = i % 6;
    const row = Math.floor(i / 6);
    dummy.position.set(3.2 + col * 0.55, 0, -0.2 + row * 0.55);
    dummy.rotation.y = i * 0.4;
    dummy.scale.setScalar(0.85 + (i % 3) * 0.08);
    dummy.updateMatrix();
    tufts.setMatrixAt(i, dummy.matrix);
  }
  tufts.instanceMatrix.needsUpdate = true;
  tufts.receiveShadow = true;
  scene.add(tufts);

  for (const prop of layout.props ?? []) {
    let object = null;
    if (prop.type === 'crate') object = createCrate();
    else if (prop.type === 'pallet') object = createPallet();
    else if (prop.type === 'tree') object = createTree(prop.variant ?? 0);
    else if (prop.type === 'rock') object = createRock(prop.variant ?? 0);
    if (object) scene.add(place(object, prop.pos, prop.rotY ?? 0));
  }

  for (const station of layout.stations ?? []) {
    let object = null;
    if (station.type === 'cowshed') object = createCowshed();
    else if (station.type === 'coop') object = createCoop();
    else if (station.type === 'counter') object = createCounter();
    else if (station.type === 'pool') object = createPool(station.polygon);
    if (!object) continue;
    if (station.type === 'pool') scene.add(object);
    else scene.add(place(object, station.pos, station.rotY ?? 0));
  }

  const bale = meshFromAsset(itemAsset('bale'));
  bale.position.set(-0.2, 0.12, -1.5);
  scene.add(bale);
  const milk = meshFromAsset(itemAsset('milk'));
  milk.position.set(0.2, 0.2, -2.6);
  scene.add(milk);

  const hero = createHero({ variant: 'hero' });
  const ring = createFootRing();
  scene.add(hero.root, ring);
  const cow = createCow();
  place(cow.root, [-1.0, 0, -3.2], 0.8);
  scene.add(cow.root);
  const chicken = createChicken(1);
  place(chicken.root, [4.2, 0, 4.2], 0);
  scene.add(chicken.root);
  const arrow = createArrow();
  scene.add(arrow);

  let shownTool = 'none';

  return {
    hero,
    sync(world) {
      const actor = world.actor('hero');
      if (!actor) return;
      hero.root.position.set(actor.pos[0], 0, actor.pos[1]);
      hero.root.rotation.set(0, actor.facing, 0);
      if (actor.tool !== shownTool) {
        hero.setTool(actor.tool === 'none' ? 'none' : actor.tool);
        shownTool = actor.tool;
      }
      hero.update({
        mode: actor.anim.mode,
        phase: actor.anim.phase,
        speed: actor.anim.speed,
        carrying: actor.anim.carrying,
        tool: actor.tool,
        toolSpin: actor.toolSpin,
      }, world.t);
      ring.position.set(actor.pos[0], 0.02, actor.pos[1]);
      cow.update({ eating: false, phase: (world.t / 0.5) % 1 }, world.t);
      chicken.update({ flap: world.t > 70.3, phase: (world.t / 0.8 + 0.2) % 1 }, world.t);
      const guideId = world.flags.guide;
      const target = guideId ? world.layout.guideTargets?.[guideId] : null;
      arrow.visible = Boolean(target);
      if (target) {
        const bob = Math.sin((world.t / PROP.arrow.bobPeriod) * Math.PI * 2) * (PROP.arrow.bobPx / PX_PER_UNIT_Y);
        arrow.position.set(target[0], 1.15 + bob, target[2]);
        arrow.rotation.y = (world.t / PROP.arrow.spinPeriod) * Math.PI * 2;
      }
    },
  };
}

export { HEX };
