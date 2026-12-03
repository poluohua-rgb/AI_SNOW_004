/**
 * OWNER: WP09
 * 世界空间特效。全部是 f(事件, t)，不记粒子历史，seek 后按事件日志重算。
 * 触发只看模拟事件（wheat:cut、vfx:pillar、expansion:unlock、tool:upgrade），不写死秒数。
 *
 * - 割麦碎屑：#F8D424 / #FFE566，每丛 6–12 片，0.4–0.6 s，4 刃约 2.5 倍
 * - 4 刃刀光：#9078A1 + #B8F2FF，2–3 层同心弧，加色
 * - 光柱三种颜色：0.12 s 冲起 + 0.15 s 保持 + 0.25 s 消散，高 3.5–4.5
 * - 冰晶光幕：沿 layout.expansion.curtain，0.45 s
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { BODY, PROP } from '../../config/units.js';
import { Events } from '../../contracts.js';
import { clamp } from '../../core/math.js';
import { rng } from '../../core/rng.js';

const DEBRIS_CAP = 900;
const PILLAR_SLOTS = 4;
const PILLAR_LIFE = 0.52;
const CURTAIN_LIFE = 0.45;

function additive(color, opacity) {
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  return material;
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
  let t = null;
  for (let i = log.length - 1; i >= 0; i -= 1) {
    const entry = log[i];
    if (entry.name === Events.TOOL_UPGRADE && entry.payload?.kind === 'mower4') {
      t = entry.payload.t ?? 0;
      break;
    }
  }
  return t;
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
    void main() {
      vTint = aTint;
      vec4 local = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        local = instanceMatrix * local;
      #endif
      gl_Position = projectionMatrix * modelViewMatrix * local;
    }
  `,
  fragmentShader: /* glsl */ `
    varying vec4 vTint;
    void main() {
      gl_FragColor = vTint;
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
  let n = 6 + Math.floor(random() * 7);
  if (mowerAt != null && (payload.t ?? 0) + 1e-6 >= mowerAt) n = Math.round(n * 2.5);
  const pieces = [];
  for (let i = 0; i < n; i += 1) {
    pieces.push({
      ang: random() * Math.PI * 2,
      speed: 0.55 + random() * 1.15,
      life: 0.4 + random() * 0.2,
      spin: random() * 8,
      lift: 0.7 + random() * 0.7,
      len: 0.07 + random() * 0.07,
      lite: random(),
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
    if (age > 0.65) break;
    if (age < 0) continue;
    const pos = payload.pos ?? [0, 0, 0];
    const pieces = burstCount(world, payload, mowerAt);
    for (const piece of pieces) {
      if (n >= DEBRIS_CAP || age > piece.life) continue;
      const along = piece.speed * age;
      const y = Math.max(0.02, 0.42 + piece.lift * age - 4.2 * age * age);
      const fade = age < piece.life * 0.55 ? 1 : clamp(1 - (age - piece.life * 0.55) / (piece.life * 0.45), 0, 1);
      dummy.position.set(pos[0] + Math.cos(piece.ang) * along, y, pos[2] + Math.sin(piece.ang) * along);
      dummy.rotation.set(0.4, piece.ang, piece.spin * age);
      dummy.scale.set(2.2 / 177, (12 + piece.lite * 12) / 118, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(n, dummy.matrix);
      const k = piece.lite;
      const o = n * 4;
      tint.array[o] = CHAFF[0] * (1 - k) + CHAFF_LITE[0] * k;
      tint.array[o + 1] = CHAFF[1] * (1 - k) + CHAFF_LITE[1] * k;
      tint.array[o + 2] = CHAFF[2] * (1 - k) + CHAFF_LITE[2] * k;
      tint.array[o + 3] = fade;
      n += 1;
    }
  }
  mesh.count = n;
  mesh.visible = n > 0;
  mesh.instanceMatrix.needsUpdate = true;
  tint.needsUpdate = true;
}

function makeTrail() {
  const root = new THREE.Group();
  root.name = 'vfx-trail';
  const radii = [0.52, 0.6, 0.68];
  const colors = [HEX.trailViolet, HEX.trailCyan, HEX.trailViolet];
  const opacity = [0.62, 0.72, 0.5];
  radii.forEach((radius, i) => {
    const geo = new THREE.TorusGeometry(radius, 0.018, 4, 28, Math.PI * 1.15);
    const mesh = new THREE.Mesh(geo, additive(colors[i], opacity[i]));
    mesh.rotation.x = Math.PI / 2;
    mesh.rotation.z = i * 0.7;
    root.add(mesh);
  });
  root.visible = false;
  return root;
}

function syncTrails(world, trails) {
  const mowers = [];
  for (const actor of world.actors ?? []) {
    if (actor.tool !== 'mower4' || !actor.toolDeployed) continue;
    const moving = actor.anim?.mode === 'harvest' || (actor.anim?.speed ?? 0) > 0.15;
    if (!moving) continue;
    mowers.push(actor);
  }
  while (trails.list.length < mowers.length) {
    const root = makeTrail();
    trails.group.add(root);
    trails.list.push(root);
  }
  trails.list.forEach((root, index) => {
    const actor = mowers[index];
    if (!actor) {
      root.visible = false;
      return;
    }
    const body = BODY[actor.body] ?? BODY.stout;
    const reach = Math.min(0.85, (PROP.mower.diameter || 1.25) * 0.42);
    const fx = Math.sin(actor.facing);
    const fz = Math.cos(actor.facing);
    root.visible = true;
    root.position.set(
      actor.pos[0] + fx * reach,
      body.handAnchor[1] * 0.55,
      actor.pos[1] + fz * reach,
    );
    root.rotation.y = actor.toolSpin;
  });
}

const PALETTE = {
  cyan: HEX.pillarCyan,
  gold: HEX.pillarGold,
  ice: HEX.pillarIce,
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
  const beams = [];
  for (let i = 0; i < 7; i += 1) {
    const mat = additive(HEX.white, 0.8);
    const a = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 1), mat);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.07, 1), mat);
    b.rotation.y = Math.PI / 2;
    const g = new THREE.Group();
    g.add(a, b);
    root.add(g);
    beams.push({ g, mat });
  }
  const glowMat = additive(HEX.white, 0.9);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 18), glowMat);
  glow.rotation.x = -Math.PI / 2;
  root.add(glow);
  const sparks = [];
  for (let i = 0; i < 10; i += 1) {
    const mat = additive(HEX.white, 0.85);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.14), mat);
    root.add(mesh);
    sparks.push({ mesh, mat });
  }
  root.visible = false;
  return { root, beams, glow, glowMat, sparks };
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
  const height = 3.5 + random() * 1.0;
  const rise = clamp(age / 0.12, 0, 1);
  const riseE = 1 - (1 - rise) * (1 - rise);
  const fade = age < 0.27 ? 1 : clamp(1 - (age - 0.27) / 0.25, 0, 1);
  const h = height * (0.18 + 0.82 * riseE);
  const color = new THREE.Color(PALETTE[kind]);
  slot.root.visible = true;
  slot.root.position.set(origin[0], 0, origin[1]);
  slot.beams.forEach((beam, i) => {
    const ang = random() * Math.PI * 2;
    const rad = 0.04 + random() * 0.16;
    beam.g.position.set(Math.cos(ang) * rad, h * 0.5, Math.sin(ang) * rad);
    beam.g.scale.y = h * (0.72 + random() * 0.28);
    beam.mat.color.copy(color).lerp(new THREE.Color(HEX.white), i % 2 ? 0.45 : 0.15);
    beam.mat.opacity = (0.35 + (i % 3) * 0.12) * fade;
  });
  slot.glow.scale.setScalar(0.7 + riseE * 0.8);
  slot.glowMat.color.copy(color);
  slot.glowMat.opacity = 0.85 * fade;
  slot.sparks.forEach((spark) => {
    const ang = random() * Math.PI * 2;
    const rad = random() * 0.22;
    const y = (random() * 0.4 + age * (2.2 + random() * 2.4)) % (h + 0.4);
    spark.mesh.position.set(Math.cos(ang) * rad, y, Math.sin(ang) * rad);
    spark.mesh.scale.y = 0.6 + random();
    spark.mat.color.set(HEX.white);
    spark.mat.opacity = fade * (0.45 + random() * 0.4);
  });
}

function activePillars(world) {
  const log = world.bus?.log ?? [];
  const found = [];
  for (let i = log.length - 1; i >= 0 && found.length < PILLAR_SLOTS; i -= 1) {
    const entry = log[i];
    if (entry.name !== Events.VFX_PILLAR) continue;
    const age = world.t - (entry.payload?.t ?? world.t);
    if (age > PILLAR_LIFE) break;
    if (age < 0) continue;
    if (!pillarKind(entry.payload ?? {})) continue;
    found.push(entry.payload);
  }
  return found;
}

function makeCurtain(layout) {
  const root = new THREE.Group();
  root.name = 'vfx-curtain';
  const line = layout?.expansion?.curtain ?? [];
  const points = [];
  for (let i = 0; i < line.length - 1; i += 1) {
    const a = line[i];
    const b = line[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.round(len / 0.16));
    for (let k = 0; k < steps && points.length < 80; k += 1) {
      const u = k / steps;
      points.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
    }
  }
  const beams = points.map((p, i) => {
    const mat = additive(i % 2 ? HEX.curtainIce : HEX.white, 0.75);
    const a = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 1), mat);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(0.035, 1), mat);
    b.rotation.y = Math.PI / 2;
    const g = new THREE.Group();
    g.add(a, b);
    g.position.set(p[0], 0, p[1]);
    root.add(g);
    return { g, mat, phase: (i % 5) * 0.07 };
  });
  root.visible = false;
  return { root, beams };
}

function syncCurtain(world, curtain) {
  const t0 = eventTime(world, Events.EXPANSION_UNLOCK);
  const age = t0 == null ? 99 : world.t - t0;
  if (age < 0 || age > CURTAIN_LIFE || curtain.beams.length === 0) {
    curtain.root.visible = false;
    return;
  }
  const rise = clamp(age / 0.1, 0, 1);
  const fade = age < 0.18 ? 1 : clamp(1 - (age - 0.18) / 0.27, 0, 1);
  curtain.root.visible = true;
  const h = 3.2 * (0.2 + 0.8 * rise);
  for (const beam of curtain.beams) {
    const bob = 0.85 + 0.15 * Math.sin(beam.phase * 12 + age * 9);
    beam.g.scale.y = h * bob;
    beam.g.position.y = h * bob * 0.5;
    beam.mat.opacity = 0.55 * fade * bob;
  }
}

/**
 * @param {THREE.Scene} scene
 * @param {object} layout
 */
export function createWorldFx(scene, layout) {
  const debris = makeDebris();
  const trails = { group: new THREE.Group(), list: [] };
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
