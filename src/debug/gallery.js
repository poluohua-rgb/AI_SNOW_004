/**
 * 资产画廊。gallery.html?model=hero 打开对应 builder。
 * 用和游戏一样的正交相机。每个工作包替换自己的 builder 之后，到这里看比例和配色。
 *
 * 模型 id 见 src/models/index.js 的 GALLERY。
 */

import * as THREE from 'three';
import { GALLERY } from '../models/index.js';
import { createRenderer } from '../render/renderer.js';
import { createCameraRig } from '../render/cameraRig.js';
import { createLighting } from '../render/lighting.js';
import { CALIBRATION } from '../config/calibration.js';
import { addOutline } from '../render/materials/outline.js';
import { createWorld } from '../sim/world.js';

function present(built) {
  if (built?.isObject3D) return built;
  if (built?.root) return built.root;
  if (built?.geometry && built?.material) {
    const mesh = new THREE.Mesh(built.geometry, built.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (built.size) mesh.position.y = built.size[1] / 2;
    if (built.outline) addOutline(mesh, built.outline);
    return mesh;
  }
  if (built?.geometry && built?.materials) {
    const mesh = new THREE.Mesh(built.geometry, built.materials[0]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (built.outline) addOutline(mesh, built.outline);
    return mesh;
  }
  const empty = new THREE.Group();
  return empty;
}

function tickBuilt(id, built, t) {
  if (built?.setTool && built?.update) {
    const tool = id === 'hero' || id === 'helper1' ? 'scythe3' : 'none';
    if (built.root?.userData.galleryTool !== tool) {
      built.setTool(tool);
      built.root.userData.galleryTool = tool;
    }
    built.update({
      mode: 'run',
      phase: (t / 0.6) % 1,
      speed: 1,
      tool,
      toolSpin: t * 1.9 * Math.PI * 2,
    }, t);
    return;
  }
  if (id === 'cow' && built?.update) built.update({ eating: true, phase: (t / 0.5) % 1 }, t);
  if (id === 'chicken' && built?.update) built.update({ flap: true, phase: (t / 0.8) % 1 }, t);
  if (built?.spinPivot) built.spinPivot.rotation.y = t * 4;
}

const params = new URLSearchParams(location.search);
const list = document.querySelector('#model-list');
const title = document.querySelector('#model-title');
const canvas = document.querySelector('#view');

const grouped = new Map();
for (const entry of GALLERY) {
  if (!grouped.has(entry.group)) grouped.set(entry.group, []);
  grouped.get(entry.group).push(entry);
}
for (const [group, entries] of grouped) {
  const block = document.createElement('div');
  const heading = document.createElement('h2');
  heading.textContent = `${group} · ${entries[0].wp}`;
  block.append(heading);
  for (const entry of entries) {
    const link = document.createElement('a');
    link.href = `?model=${entry.id}`;
    link.textContent = entry.label;
    link.dataset.id = entry.id;
    block.append(link);
  }
  list.append(block);
}

const requested = params.get('model') || 'hero';
const entry = GALLERY.find((item) => item.id === requested) ?? GALLERY[0];
for (const link of list.querySelectorAll('a')) {
  if (link.dataset.id === entry.id) link.classList.add('on');
}
title.textContent = `${entry.label}（${entry.id}，${entry.wp}）`;

const world = createWorld({ mode: 'replay' });
const view = createRenderer(canvas);
const scene = new THREE.Scene();
const rig = createCameraRig(CALIBRATION);
const lighting = createLighting(scene, CALIBRATION);
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(3.2, 32),
  new THREE.MeshLambertMaterial({ color: '#D39D6E' }),
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const built = entry.build();
const object = present(built);
scene.add(object);

const focus = new THREE.Box3().setFromObject(object);
const center = focus.getCenter(new THREE.Vector3());
const size = focus.getSize(new THREE.Vector3());
const span = Math.max(size.x, size.y, size.z, 0.4);
world.tracks.camera.target = world.tracks.camera.target.map(() => [center.x, center.z + span * 0.15]);
world.tracks.hero.smoothed = world.tracks.hero.smoothed.map(() => [center.x, center.z]);
const emptyOverlay = new THREE.Scene();

let stamp = 0;
const loop = (now) => {
  if (!stamp) stamp = now;
  const t = ((now - stamp) / 1000) % 8;
  world.t = t;
  tickBuilt(entry.id, built, t);
  rig.snap(world);
  lighting.update({ x: rig.target.x, z: rig.target.z });
  view.render(scene, rig.camera, { scene: emptyOverlay, camera: rig.camera });
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);
