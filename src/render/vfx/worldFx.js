/**
 * OWNER: WP09
 * 世界空间特效。全部是 f(事件, t)，不记粒子历史，seek 后按事件日志重算。
 * 触发只看模拟事件（wheat:cut、vfx:pillar、expansion:unlock、tool:upgrade），不写死秒数。
 *
 * - 割麦碎屑：#F8D424 / #FFE566 扁片，每丛 8–12 片，约 0.32 s
 * - 4 刃刀光：#9B6BFF + #B8F2FF + #FFE055，同心弧加色，跟着刀盘转
 * - 出生光柱：软体积柱（不是细白激光棒），0.12 s 胀起，0.40 s 内上升消散
 * - 冰晶光幕 + 贴地雪雾：沿 layout.expansion.curtain，约 0.55 s
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { PROP } from '../../config/units.js';
import { Events } from '../../contracts.js';
import { clamp } from '../../core/math.js';
import { rng } from '../../core/rng.js';
import { toolHeadOffset } from '../../models/characters/tools.js';
import { toolView } from '../views/actorView.js';

const DEBRIS_CAP = 900;
const PILLAR_SLOTS = 4;
const PILLAR_LIFE = 0.4;
const CURTAIN_LIFE = 0.7;
const FACE_YAW = -Math.PI / 4;

const COL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const COL_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float x = abs(vUv.x - 0.5) * 2.0;
    float radial = exp(-x * x * 1.15);
    float vertical = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
    float alpha = radial * vertical * uOpacity;
    if (alpha < 0.015) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const PUFF_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float alpha = exp(-dot(p, p) * 2.1) * uOpacity;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const CRYSTAL_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float x = abs(vUv.x - 0.5) * 2.0;
    float soft = exp(-x * x * 1.4);
    float hang = smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.22, vUv.y);
    float spark = 0.72 + 0.28 * sin(vUv.y * 36.0 + vUv.x * 8.0);
    float alpha = soft * hang * spark * uOpacity;
    if (alpha < 0.02) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

function shaderMat(fragment, color, opacity) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    side: THREE.DoubleSide,
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: opacity },
    },
    vertexShader: COL_VERT,
    fragmentShader: fragment,
  });
}

function eventTime(world, name) {
  const log = world.bus?.log;
  if (!log) return null;
  for (let i = log.length - 1; i >= 0; i -= 1) {
    if (log[i].name === name && Number.isFinite(log[i].payload?.t)) return log[i].payload.t;
  }
  return null;
}

function mowerSince(world) {
  const log = world.bus?.log ?? [];
  for (let i = log.length - 1; i >= 0; i -= 1) {
    const entry = log[i];
    if (entry.name === Events.TOOL_UPGRADE && entry.payload?.kind === 'mower4') {
      return entry.payload.t ?? 0;
    }
  }
  return null;
}

const debrisGeo = new THREE.PlaneGeometry(1, 1);
const debrisMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  toneMapped: false,
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    attribute vec4 aTint;
    varying vec4 vTint;
    varying vec2 vUv;
    void main() {
      vTint = aTint;
      vUv = uv;
      vec4 local = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        local = instanceMatrix * local;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * local;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec4 vTint;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;
      float a = exp(-dot(p, p) * 1.6) * vTint.a;
      if (a < 0.03) discard;
      gl_FragColor = vec4(vTint.rgb, a);
      #include <colorspace_fragment>
    }
  `,
});

function hexRgb(hex) {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
}

const CHAFF = hexRgb(HEX.chaff);
const CHAFF_LITE = hexRgb(HEX.chaffLite);

function makeDebris() {
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(DEBRIS_CAP * 4), 4);
  const geo = debrisGeo.clone();
  geo.setAttribute('aTint', tint);
  const mesh = new THREE.InstancedMesh(geo, debrisMat, DEBRIS_CAP);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.name = 'vfx-debris';
  return { mesh, tint, dummy: new THREE.Object3D() };
}

function burstCount(world, payload, mowerAt) {
  const random = rng('debris', world.meta?.seed, `${payload.fieldId}|${payload.index}|${Math.round((payload.t ?? 0) * 60)}`);
  let n = 8 + Math.floor(random() * 5);
  if (mowerAt != null && (payload.t ?? 0) + 1e-6 >= mowerAt) n = Math.round(n * 2.2);
  const pieces = [];
  for (let i = 0; i < n; i += 1) {
    pieces.push({
      ang: random() * Math.PI * 2,
      speed: 1.5 + random() * 1.3,
      life: 0.26 + random() * 0.1,
      spin: random() * 10,
      lift: 1.1 + random() * 0.8,
      lite: random(),
      wide: 0.07 + random() * 0.05,
    });
  }
  return pieces;
}

function syncDebris(world, debris) {
  const log = world.bus?.log ?? [];
  const mowerAt = mowerSince(world);
  const { mesh, tint, dummy } = debris;
  let n = 0;
  const t = world.t;
  for (let i = log.length - 1; i >= 0 && n < DEBRIS_CAP; i -= 1) {
    const entry = log[i];
    if (entry.name !== Events.WHEAT_CUT) continue;
    const payload = entry.payload ?? {};
    const age = t - (payload.t ?? t);
    if (age > 0.4) break;
    if (age < 0) continue;
    const pos = payload.pos ?? [0, 0, 0];
    const pieces = burstCount(world, payload, mowerAt);
    for (const piece of pieces) {
      if (n >= DEBRIS_CAP || age > piece.life) continue;
      const along = piece.speed * age;
      const y = Math.max(0.04, 0.35 + piece.lift * age - 6.5 * age * age);
      const fade = age < piece.life * 0.45 ? 1 : clamp(1 - (age - piece.life * 0.45) / (piece.life * 0.55), 0, 1);
      dummy.position.set(pos[0] + Math.cos(piece.ang) * along, y, pos[2] + Math.sin(piece.ang) * along);
      dummy.rotation.set(0.2, piece.ang, piece.spin * age);
      dummy.scale.set(piece.wide, piece.wide * 0.55, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      const k = piece.lite;
      const o = n * 4;
      tint.array[o] = CHAFF[0] * (1 - k) + CHAFF_LITE[0] * k;
      tint.array[o + 1] = CHAFF[1] * (1 - k) + CHAFF_LITE[1] * k;
      tint.array[o + 2] = CHAFF[2] * (1 - k) + CHAFF_LITE[2] * k;
      tint.array[o + 3] = fade * 0.9;
      n += 1;
    }
  }
  mesh.count = n;
  mesh.visible = n > 0;
  mesh.instanceMatrix.needsUpdate = true;
  tint.needsUpdate = true;
}

function makeArc(radius, tube, color, opacity, sweep) {
  const geo = new THREE.TorusGeometry(radius, tube, 6, 24, sweep);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    transparent: true,
    opacity,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    side: THREE.DoubleSide,
  }));
  mesh.rotation.x = Math.PI / 2;
  mesh.renderOrder = 12;
  return mesh;
}

function makeTrail() {
  const root = new THREE.Group();
  root.name = 'vfx-mower-trail';
  const radius = ((PROP.mower?.diameter ?? 1.25) / 2) * 0.72;
  const layers = [
    { radius: radius * 0.72, tube: 0.045, color: '#8A5CFF', opacity: 0.72, sweep: Math.PI * 1.45 },
    { radius: radius * 0.96, tube: 0.03, color: '#9EEBFF', opacity: 0.62, sweep: Math.PI * 1.2 },
    { radius: radius * 1.14, tube: 0.022, color: '#FFD64D', opacity: 0.45, sweep: Math.PI * 0.95 },
  ];
  layers.forEach((layer, i) => {
    const mesh = makeArc(layer.radius, layer.tube, layer.color, layer.opacity, layer.sweep);
    mesh.rotation.z = i * 0.9;
    root.add(mesh);
  });
  root.visible = false;
  return root;
}

function makeSlash() {
  const root = new THREE.Group();
  root.name = 'vfx-scythe-slash';
  const mesh = makeArc(0.34, 0.045, '#E8F8FF', 0.7, Math.PI * 0.85);
  root.add(mesh);
  root.visible = false;
  return root;
}

function syncTrails(world, trails) {
  const mowers = [];
  const scythes = [];
  for (const actor of world.actors ?? []) {
    const shown = toolView(world, actor);
    if (actor.tool === 'mower4' && shown.tool === 'mower4') mowers.push(actor);
    else if (shown.tool === 'scythe3' && shown.mode === 'harvest') scythes.push(actor);
  }
  while (trails.mowers.length < mowers.length) {
    const root = makeTrail();
    trails.group.add(root);
    trails.mowers.push(root);
  }
  while (trails.slashes.length < scythes.length) {
    const root = makeSlash();
    trails.group.add(root);
    trails.slashes.push(root);
  }
  trails.mowers.forEach((root, index) => {
    const actor = mowers[index];
    if (!actor) {
      root.visible = false;
      return;
    }
    const [reach, height] = toolHeadOffset('mower4', actor.body);
    const fx = Math.sin(actor.facing);
    const fz = Math.cos(actor.facing);
    root.visible = true;
    root.position.set(actor.pos[0] + fx * reach, Math.max(0.08, height), actor.pos[1] + fz * reach);
    root.rotation.y = actor.toolSpin;
  });
  trails.slashes.forEach((root, index) => {
    const actor = scythes[index];
    if (!actor) {
      root.visible = false;
      return;
    }
    const [reach, height] = toolHeadOffset('scythe3', actor.body);
    const fx = Math.sin(actor.facing);
    const fz = Math.cos(actor.facing);
    const pulse = 0.55 + 0.45 * Math.abs(Math.sin(actor.toolSpin));
    root.visible = true;
    root.position.set(actor.pos[0] + fx * reach, Math.max(0.2, height), actor.pos[1] + fz * reach);
    root.rotation.y = actor.toolSpin;
    root.scale.setScalar(0.85 + pulse * 0.25);
    const mat = root.children[0]?.material;
    if (mat) mat.opacity = 0.4 + pulse * 0.45;
  });
}

const PALETTE = {
  cyan: { core: '#8CF4FF', halo: '#DFFAFF' },
  gold: { core: '#FFF3A8', halo: '#FFD84D' },
  ice: { core: '#8AD8FF', halo: '#F4FBFF' },
};

function pillarKind(payload) {
  if (payload.palette === 'cyan' || payload.palette === 'gold' || payload.palette === 'ice') return payload.palette;
  if (payload.kind === 'upgrade') return 'ice';
  if (payload.kind === 'expansion') return null;
  if (payload.actorId === 'helper2') return 'gold';
  if (payload.kind === 'hire' || payload.actorId) return 'cyan';
  return null;
}

function pillarOrigin(world, payload) {
  if (Array.isArray(payload.pos)) {
    const p = payload.pos;
    return p.length >= 3 ? [p[0], p[2]] : [p[0], p[1]];
  }
  const actor = payload.actorId ? world.actor?.(payload.actorId) : null;
  if (!actor) return null;
  return [actor.pos[0], actor.pos[1]];
}

function makePillarSlot() {
  const root = new THREE.Group();
  const coreMat = shaderMat(COL_FRAG, '#8CF4FF', 0.9);
  const haloMat = shaderMat(COL_FRAG, '#DFFAFF', 0.45);
  const columns = [];
  for (let i = 0; i < 3; i += 1) {
    const mat = i === 0 ? coreMat : haloMat;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(i === 0 ? 1.15 : 1.45, 1), mat);
    mesh.rotation.y = i * (Math.PI / 3);
    const g = new THREE.Group();
    g.add(mesh);
    root.add(g);
    columns.push(g);
  }
  const boardMat = shaderMat(COL_FRAG, '#8CF4FF', 0.7);
  boardMat.blending = THREE.NormalBlending;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1), boardMat);
  board.rotation.y = -Math.PI / 4;
  const boardGroup = new THREE.Group();
  boardGroup.add(board);
  root.add(boardGroup);
  columns.push(boardGroup);
  const glowMat = shaderMat(PUFF_FRAG, '#8CF4FF', 0.8);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.04;
  root.add(glow);
  const sparks = [];
  for (let i = 0; i < 8; i += 1) {
    const mat = shaderMat(PUFF_FRAG, '#FFFFFF', 0.7);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), mat);
    root.add(mesh);
    sparks.push({ mesh, mat });
  }
  root.visible = false;
  return { root, columns, coreMat, haloMat, glow, glowMat, sparks };
}

function placePillar(slot, world, payload) {
  const kind = pillarKind(payload);
  const origin = pillarOrigin(world, payload);
  const age = world.t - (payload.t ?? world.t);
  if (!kind || !origin || age < 0 || age > PILLAR_LIFE) {
    slot.root.visible = false;
    return;
  }
  const random = rng('pillar', world.meta?.seed, `${payload.actorId ?? kind}|${Math.round((payload.t ?? 0) * 60)}`);
  const height = 2.15 + random() * 0.3;
  const rise = clamp(age / 0.12, 0, 1);
  const riseE = 1 - (1 - rise) * (1 - rise);
  const fade = age < 0.14 ? 1 : clamp(1 - (age - 0.14) / 0.26, 0, 1);
  const h = height * (0.35 + 0.65 * riseE);
  const colors = PALETTE[kind];
  slot.root.visible = true;
  slot.root.position.set(origin[0], 0, origin[1]);
  slot.columns.forEach((column) => {
    column.position.y = h * 0.5;
    column.scale.y = h;
  });
  slot.coreMat.uniforms.uColor.value.set(colors.core);
  slot.coreMat.uniforms.uOpacity.value = 0;
  slot.haloMat.uniforms.uColor.value.set(colors.halo);
  slot.haloMat.uniforms.uOpacity.value = 0;
  if (slot.columns[3]) {
    const boardMat = slot.columns[3].children[0]?.material;
    if (boardMat?.uniforms) {
      boardMat.uniforms.uColor.value.set(colors.core);
      boardMat.uniforms.uOpacity.value = 0.72 * fade;
    }
  }
  const spread = 0.55 + riseE * 0.45;
  slot.glow.scale.setScalar(spread);
  slot.glowMat.uniforms.uColor.value.set(colors.core);
  slot.glowMat.uniforms.uOpacity.value = 0.28 * fade;
  slot.sparks.forEach((spark) => {
    const ang = random() * Math.PI * 2;
    const rad = 0.05 + random() * 0.22 * spread;
    const y = (random() * 0.2 + age * (1.4 + random())) % (h + 0.15);
    spark.mesh.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    spark.mesh.lookAt(origin[0], y + 2, origin[1] + 4);
    spark.mat.uniforms.uColor.value.set(colors.halo);
    spark.mat.uniforms.uOpacity.value = fade * (0.35 + random() * 0.4);
  });
}

function activePillars(world) {
  const log = world.bus?.log ?? [];
  const found = [];
  for (let i = log.length - 1; i >= 0 && found.length < PILLAR_SLOTS; i -= 1) {
    const entry = log[i];
    if (entry.name !== Events.VFX_PILLAR) continue;
    const age = world.t - (entry.payload?.t ?? world.t);
    if (age > PILLAR_LIFE + 0.05) break;
    if (age < 0) continue;
    if (!pillarKind(entry.payload ?? {})) continue;
    found.push(entry.payload);
  }
  return found;
}

function curtainLine(layout) {
  const yard = (layout?.fences ?? []).find((fence) => fence.id === 'yardSE');
  if (yard?.polyline?.length >= 2) return yard.polyline;
  return layout?.expansion?.curtain ?? [];
}

function makeCurtain(layout) {
  const root = new THREE.Group();
  root.name = 'vfx-curtain';
  const line = curtainLine(layout);
  const puffs = [];
  const crystals = [];
  for (let i = 0; i < line.length - 1; i += 1) {
    const a = line[i];
    const b = line[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 0.001;
    const crystalsN = Math.max(1, Math.round(len / 0.72));
    for (let k = 0; k < crystalsN; k += 1) {
      const u = (k + 0.5) / crystalsN;
      const mat = shaderMat(CRYSTAL_FRAG, k % 2 ? '#C5F4FF' : '#F7FCFF', 0.55);
      mat.blending = THREE.NormalBlending;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.05), mat);
      mesh.position.set(a[0] + (b[0] - a[0]) * u, 0.58, a[1] + (b[1] - a[1]) * u);
      mesh.rotation.y = FACE_YAW;
      mesh.renderOrder = 6;
      root.add(mesh);
      crystals.push({ mesh, mat, baseY: 0.58 });
    }
    const puffsN = Math.max(1, Math.round(len / 0.5));
    for (let k = 0; k < puffsN; k += 1) {
      const u = (k + 0.35) / puffsN;
      const mat = shaderMat(PUFF_FRAG, '#F7FBFF', 0.45);
      mat.blending = THREE.NormalBlending;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 0.85), mat);
      mesh.position.set(a[0] + (b[0] - a[0]) * u, 0.28, a[1] + (b[1] - a[1]) * u);
      mesh.rotation.y = FACE_YAW;
      mesh.renderOrder = 5;
      root.add(mesh);
      puffs.push({ mesh, mat, phase: k * 0.4 + i, baseY: 0.28 });
    }
  }
  root.visible = false;
  return { root, puffs, crystals };
}

function syncCurtain(world, curtain) {
  const logged = eventTime(world, Events.EXPANSION_UNLOCK);
  const t0 = world.mode === 'play' ? logged : (logged == null ? null : Math.max(logged, 70.3));
  const age = t0 == null ? 99 : world.t - t0;
  if (age < 0 || age > CURTAIN_LIFE || (curtain.puffs.length === 0 && curtain.crystals.length === 0)) {
    curtain.root.visible = false;
    return;
  }
  const rise = clamp(age / 0.16, 0, 1);
  const riseE = 1 - (1 - rise) * (1 - rise);
  const fade = age < 0.2 ? 1 : clamp(1 - (age - 0.2) / 0.5, 0, 1);
  curtain.root.visible = fade > 0.02;
  for (const crystal of curtain.crystals) {
    const h = 0.35 + 0.65 * riseE;
    crystal.mesh.scale.y = h;
    crystal.mesh.position.y = crystal.baseY * h;
    crystal.mat.uniforms.uOpacity.value = 0.42 * fade * riseE;
  }
  for (const puff of curtain.puffs) {
    const bob = 0.9 + 0.1 * Math.sin(puff.phase + age * 5);
    puff.mesh.position.y = puff.baseY + age * 0.35 * bob;
    const grow = 0.75 + riseE * 0.55;
    puff.mesh.scale.set(grow, grow * 0.85, 1);
    puff.mat.uniforms.uOpacity.value = 0.32 * fade * bob;
  }
}

/**
 * @param {THREE.Scene} scene
 * @param {object} layout
 */
export function createWorldFx(scene, layout) {
  const debris = makeDebris();
  const trails = { group: new THREE.Group(), mowers: [], slashes: [] };
  trails.group.name = 'vfx-trails';
  const pillars = Array.from({ length: PILLAR_SLOTS }, () => makePillarSlot());
  const pillarRoot = new THREE.Group();
  pillarRoot.name = 'vfx-pillars';
  for (const slot of pillars) pillarRoot.add(slot.root);
  const curtain = makeCurtain(layout);
  scene.add(debris.mesh, trails.group, pillarRoot, curtain.root);

  return {
    sync(world) {
      syncDebris(world, debris);
      syncTrails(world, trails);
      const events = activePillars(world);
      pillars.forEach((slot, index) => {
        if (!events[index]) slot.root.visible = false;
        else placePillar(slot, world, events[index]);
      });
      syncCurtain(world, curtain);
    },
  };
}
