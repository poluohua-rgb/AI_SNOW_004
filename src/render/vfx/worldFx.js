/**
 * OWNER: WP09
 * 世界空间特效。全部是 f(事件, t)，不记粒子历史，seek 后按事件日志重算。
 * 触发看模拟事件（wheat:cut、vfx:pillar、expansion:unlock、tool:upgrade）。
 * 回放的割麦碎屑改跟 wheat-track.json 里原片真正被割的那一丛，不跟模拟半径。
 *
 * - 割麦碎屑：#F8D424 弯月碎片，每丛 10–14 片，约 0.45 s
 * - 4 刃刀光：贴刀盘的淡蓝紫环，透明度 0.26，没有实心霓虹带
 * - 出生光柱：十几条窄光丝，两侧 cos² 收到 0，顶底淡出，约 0.85 s
 * - 冰晶：70.30–70.85 沿二区新围栏、counter2 和 pool2 近缘。闪丝往镜头偏 0.28，
 *   离桩约 37px。雪地一侧铺一层粉雾，70.40 最浓，71.05 收干净。不放 yardSE。
 */

import * as THREE from 'three';
import { HEX } from '../../config/palette.js';
import { Events } from '../../contracts.js';
import { clamp } from '../../core/math.js';
import { rng } from '../../core/rng.js';
import { projectWorld } from '../../config/camera.js';
import { toolHeadOffset } from '../../models/characters/tools.js';
import { sampleCameraTarget } from '../../timeline/loaders.js';
import { toolView } from '../views/actorView.js';
import { filmedCutsSince } from '../../timeline/wheatTrack.js';

const DEBRIS_CAP = 900;
const PILLAR_SLOTS = 4;
const PILLAR_LIFE = 0.85;
/** 回放和截帧里升级光柱比 tool.upgrade 早亮 8 帧：原片 f1366 起亮，f1374 换刀那一拍最亮。 */
const UPGRADE_LEAD = 8 / 30;
/** 升级光柱按帧的高度比例，第 0 帧是 UPGRADE_LEAD 之前那一拍。量自原片 f1366–1383 的亮面积。 */
const UPGRADE_HEIGHT = [0.09, 0.1, 0.21, 0.29, 0.6, 0.71, 0.83, 0.93, 1, 0.85, 0.75, 0.54, 0.44, 0.23, 0.13, 0.1, 0.01, 0];
const CURTAIN_LIFE = 0.82;
/** 朝镜头的地面偏移。0.20+0.20 的长度是 0.28，投影下去大约 37px，对齐原片闪丝到桩的中位距离。 */
const CURTAIN_SHIFT = 0.20;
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
    float across = cos(min(x, 1.0) * 1.5707963);
    across *= across;
    float top = smoothstep(1.0, 0.62, vUv.y);
    float bot = smoothstep(0.0, 0.08, vUv.y);
    float core = exp(-x * x * 22.0);
    vec3 col = mix(uColor, vec3(1.0), core);
    float alpha = across * top * bot * uOpacity;
    if (alpha < 0.012) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

/** 出生爆闪：平顶椭圆，中间整片接近白，只在最外 25% 收边。 */
const FLASH_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float alpha = smoothstep(1.0, 0.75, r) * uOpacity;
    if (alpha < 0.02) discard;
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
    float taper = smoothstep(1.05, 0.05, x + vUv.y * 0.55);
    float body = taper * smoothstep(0.0, 0.06, vUv.y);
    float spark = 0.62 + 0.38 * sin(vUv.y * 48.0);
    vec3 col = mix(uColor, vec3(1.0), smoothstep(0.55, 0.0, x));
    float alpha = body * spark * uOpacity;
    if (alpha < 0.03) discard;
    gl_FragColor = vec4(col, alpha);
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
      float outer = 1.0 - smoothstep(0.55, 0.98, length(p - vec2(-0.05, 0.0)));
      float bite = smoothstep(0.15, 0.48, length(p - vec2(0.55, 0.05)));
      float a = outer * bite * vTint.a;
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
  let n = 10 + Math.floor(random() * 5);
  if (mowerAt != null && (payload.t ?? 0) + 1e-6 >= mowerAt) n = Math.round(n * 1.35);
  const pieces = [];
  for (let i = 0; i < n; i += 1) {
    pieces.push({
      ang: random() * Math.PI * 2,
      speed: 1.5 + random() * 1.3,
      life: 0.4 + random() * 0.08,
      spin: random() * 10,
      lift: 1.1 + random() * 0.8,
      lite: random(),
      wide: 0.09 + random() * 0.05,
    });
  }
  return pieces;
}

function debrisEvents(world, t) {
  if (world.mode !== 'play') {
    return filmedCutsSince(t, 0.55).map((hit) => ({
      payload: {
        fieldId: hit.fieldId,
        index: hit.index,
        t: hit.t,
        pos: [hit.x, 0, hit.z],
      },
    }));
  }
  const log = world.bus?.log ?? [];
  const out = [];
  for (let i = log.length - 1; i >= 0; i -= 1) {
    const entry = log[i];
    if (entry.name !== Events.WHEAT_CUT) continue;
    const payload = entry.payload ?? {};
    const age = t - (payload.t ?? t);
    if (age > 0.55) break;
    if (age < 0) continue;
    out.push({ payload });
  }
  return out;
}

function syncDebris(world, debris) {
  const mowerAt = mowerSince(world);
  const { mesh, tint, dummy } = debris;
  let n = 0;
  const t = world.t;
  for (const entry of debrisEvents(world, t)) {
    if (n >= DEBRIS_CAP) break;
    const payload = entry.payload ?? {};
    const age = t - (payload.t ?? t);
    if (age > 0.55 || age < 0) continue;
    const pos = payload.pos ?? [0, 0, 0];
    const pieces = burstCount(world, payload, mowerAt);
    for (const piece of pieces) {
      if (n >= DEBRIS_CAP || age > piece.life) continue;
      const along = piece.speed * age;
      const y = Math.max(0.04, 0.35 + piece.lift * age - 6.5 * age * age);
      const fade = age < piece.life * 0.45 ? 1 : clamp(1 - (age - piece.life * 0.45) / (piece.life * 0.55), 0, 1);
      dummy.position.set(pos[0] + Math.cos(piece.ang) * along, y, pos[2] + Math.sin(piece.ang) * along);
      dummy.rotation.set(0.2, piece.ang, piece.spin * age);
      dummy.scale.set(piece.wide, piece.wide * 0.42, 1);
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
  const ring = makeArc(0.42, 0.016, '#8A7CFF', 0.24, Math.PI * 2);
  const cyan = makeArc(0.44, 0.01, '#54D2FF', 0.14, Math.PI * 2);
  for (const mesh of [ring, cyan]) {
    mesh.material.blending = THREE.NormalBlending;
    mesh.material.depthTest = false;
  }
  root.add(ring, cyan);
  root.visible = false;
  return root;
}

function makeSlash() {
  const root = new THREE.Group();
  root.name = 'vfx-scythe-slash';
  const mesh = makeArc(0.3, 0.01, '#D5E2EE', 0.22, Math.PI * 0.65);
  mesh.material.blending = THREE.NormalBlending;
  mesh.material.depthTest = false;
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
    root.visible = true;
    root.position.set(actor.pos[0] + fx * reach, Math.max(0.2, height), actor.pos[1] + fz * reach);
    root.rotation.y = actor.toolSpin;
    root.scale.setScalar(1);
    const mat = root.children[0]?.material;
    if (mat) mat.opacity = 0.22;
  });
}

/**
 * heart 是中间几条光丝：原片三处光柱中心都是接近白色的高亮芯。
 * streak、glow 乘在光丝和脚下光晕的不透明度上。原片出生光柱的光丝大多压在 235 以下，亮的是角色身上那一下爆闪。
 * flash 是爆闪：w/h 为世界尺寸，area 是按帧（30 fps，第 0 帧为事件那一拍）的亮面积比例，
 * 量自原片 f1228–1242（金）和 f606–620（青）。升级光柱没有爆闪。
 */
const PALETTE = {
  cyan: {
    core: '#14C4FF', halo: '#7BE7FF', heart: '#E6FCFF', streak: 0.12, glow: 0.45,
    flash: { color: '#E6FCFF', w: 0.66, h: 0.71, area: [0, 1, 1, 0.82, 0.68, 0.51, 0.36, 0.25, 0.22, 0.18, 0.16, 0.14, 0.12, 0.06, 0.02, 0] },
  },
  gold: {
    core: '#F0A814', halo: '#FFE28A', heart: '#FFF8DC', streak: 0.3, glow: 0.9,
    flash: { color: '#FFF8DA', w: 0.6, h: 1.06, area: [0, 1, 0.99, 0.91, 0.82, 0.71, 0.56, 0.26, 0.07, 0.05, 0.04, 0.03, 0.02, 0] },
  },
  ice: { core: '#5FB8FF', halo: '#E7F6FF', heart: '#FFFFFF', streak: 0.7, glow: 0.9, flash: null },
};

function tableAt(table, frame) {
  if (frame < 0 || frame >= table.length - 1) return 0;
  const i = Math.floor(frame);
  const k = frame - i;
  return table[i] * (1 - k) + table[i + 1] * k;
}

function pillarStart(world, payload) {
  const t = payload.t ?? world.t;
  return payload.kind === 'upgrade' && world.mode !== 'play' ? t - UPGRADE_LEAD : t;
}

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
  const streaks = [];
  const n = 16;
  for (let i = 0; i < n; i += 1) {
    const mat = shaderMat(COL_FRAG, '#FFFFFF', 0.8);
    mat.depthTest = false;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.07 + (i % 3) * 0.02, 1), mat);
    mesh.rotation.y = FACE_YAW;
    const g = new THREE.Group();
    g.add(mesh);
    root.add(g);
    streaks.push({
      group: g,
      mat,
      side: (i - (n - 1) / 2) / ((n - 1) / 2),
      tall: 0.78 + (i % 5) * 0.05,
    });
  }
  const glowMat = shaderMat(PUFF_FRAG, '#8CF4FF', 0.35);
  glowMat.blending = THREE.NormalBlending;
  glowMat.depthTest = false;
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = 0.04;
  root.add(glow);
  const flashMat = shaderMat(FLASH_FRAG, '#FFFFFF', 0);
  flashMat.blending = THREE.NormalBlending;
  flashMat.depthTest = false;
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), flashMat);
  flash.rotation.y = FACE_YAW;
  flash.renderOrder = 2;
  root.add(flash);
  root.visible = false;
  return { root, streaks, glow, glowMat, flash, flashMat };
}

function placePillar(slot, world, payload) {
  const kind = pillarKind(payload);
  const origin = pillarOrigin(world, payload);
  const age = world.t - pillarStart(world, payload);
  if (!kind || !origin || age < 0 || age > PILLAR_LIFE) {
    slot.root.visible = false;
    return;
  }
  const upgrade = payload.kind === 'upgrade';
  const life = upgrade ? (UPGRADE_HEIGHT.length - 1) / 30 : 0.7;
  if (age > life) {
    slot.root.visible = false;
    return;
  }
  const height = 2.5;
  const rise = clamp(age / 0.08, 0, 1);
  const riseE = 1 - (1 - rise) * (1 - rise);
  const fade = upgrade || age < life * 0.4 ? 1 : clamp(1 - (age - life * 0.4) / (life * 0.6), 0, 1);
  const grow = upgrade ? tableAt(UPGRADE_HEIGHT, age * 30) : 0.72 + 0.28 * riseE;
  const colors = PALETTE[kind];
  slot.root.visible = true;
  slot.root.position.set(origin[0], 0, origin[1]);
  const spread = 0.22 + riseE * 0.06;
  slot.streaks.forEach((streak) => {
    const x = streak.side * spread;
    const h = height * streak.tall * grow;
    streak.group.position.set(x, h * 0.5, x * 0.08);
    streak.group.scale.y = h;
    const edge = Math.abs(streak.side);
    streak.mat.blending = THREE.NormalBlending;
    streak.mat.uniforms.uColor.value.set(edge < 0.18 ? colors.heart : edge < 0.45 ? colors.halo : colors.core);
    streak.mat.uniforms.uOpacity.value = (edge < 0.18 ? 0.96 : edge < 0.45 ? 0.8 : 0.6) * fade * colors.streak;
  });
  const flash = colors.flash;
  const area = flash ? tableAt(flash.area, age * 30) : 0;
  slot.flash.visible = area > 0;
  if (area > 0) {
    const k = Math.sqrt(area);
    slot.flash.scale.set(flash.w * k, flash.h * k, 1);
    slot.flash.position.set(0, flash.h * 0.5, 0);
    slot.flashMat.uniforms.uColor.value.set(flash.color);
    slot.flashMat.uniforms.uOpacity.value = 0.97;
  }
  slot.glow.scale.setScalar(upgrade ? 0.9 * Math.sqrt(grow) : 0.7 + riseE * 0.2);
  slot.glowMat.uniforms.uColor.value.set(colors.heart);
  slot.glowMat.uniforms.uOpacity.value = colors.glow * fade;
}

function activePillars(world) {
  const log = world.bus?.log ?? [];
  const found = [];
  if (world.mode !== 'play') {
    for (const ev of world.script?.events ?? []) {
      if (ev.type !== 'tool.upgrade' || ev.kind !== 'mower4') continue;
      if (!(ev.t > world.t + 1e-9 && ev.t - UPGRADE_LEAD <= world.t)) continue;
      for (const actorId of ev.actorIds ?? []) found.push({ actorId, kind: 'upgrade', t: ev.t });
    }
  }
  for (let i = log.length - 1; i >= 0 && found.length < PILLAR_SLOTS; i -= 1) {
    const entry = log[i];
    if (entry.name !== Events.VFX_PILLAR) continue;
    const age = world.t - pillarStart(world, entry.payload ?? {});
    if (age > PILLAR_LIFE + 0.05) break;
    if (age < 0) continue;
    if (!pillarKind(entry.payload ?? {})) continue;
    found.push(entry.payload);
  }
  return found;
}

function pushPoly(segs, poly, close) {
  if (!poly || poly.length < 2) return;
  for (let i = 0; i < poly.length - 1; i += 1) segs.push([poly[i], poly[i + 1]]);
  if (close && poly.length > 2) segs.push([poly[poly.length - 1], poly[0]]);
}

function curtainSegments(layout) {
  const segs = [];
  // 新解锁的西南围栏。yardSE 是中庭那道会沉下去的门，冰丝放上去会变成中庭白烟。
  pushPoly(segs, layout?.expansion?.curtain, false);
  const fence = (layout?.fences ?? []).find((item) => item.id === 'expSW_pool');
  pushPoly(segs, fence?.polyline, false);
  const station = (id) => (layout?.stations ?? []).find((item) => item.id === id);
  pushPoly(segs, station('counter2')?.polygon, true);
  pushPoly(segs, station('pool2')?.polygon, true);
  return segs;
}

function makeCurtain(layout) {
  const root = new THREE.Group();
  root.name = 'vfx-curtain';
  const segs = curtainSegments(layout);
  const puffs = [];
  const crystals = [];
  for (let i = 0; i < segs.length; i += 1) {
    const [a, b] = segs[i];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 0.001;
    const crystalsN = Math.max(1, Math.round(len / 0.16));
    for (let k = 0; k < crystalsN; k += 1) {
      const u = (k + 0.5) / crystalsN;
      const mat = shaderMat(CRYSTAL_FRAG, k % 3 === 0 ? '#EAF7FF' : '#FFFFFF', 0.95);
      mat.blending = THREE.AdditiveBlending;
      mat.depthTest = false;
      const h = 0.42 + (k % 6) * 0.1;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.07 + (k % 3) * 0.015, h), mat);
      // 往镜头方向偏 0.28，闪丝立在雪地一侧，不再贴着桩。
      const x = a[0] + (b[0] - a[0]) * u - CURTAIN_SHIFT;
      const z = a[1] + (b[1] - a[1]) * u + CURTAIN_SHIFT;
      mesh.position.set(x, h * 0.45, z);
      mesh.rotation.y = FACE_YAW;
      mesh.renderOrder = 8;
      root.add(mesh);
      crystals.push({ mesh, mat, phase: k * 0.7 + i, h });
    }
    // 一条窄粉雾，整片都在围栏的雪地一侧，不跨回中庭泥地。
    const alongX = (b[0] - a[0]) / len;
    const alongZ = (b[1] - a[1]) / len;
    let sideX = -alongZ;
    let sideZ = alongX;
    if (sideX * -1 + sideZ * 1 < 0) {
      sideX = -sideX;
      sideZ = -sideZ;
    }
    const depth = 0.75;
    const off = 0.58;
    const puffsN = Math.max(1, Math.round(len / 0.55));
    const span = len / puffsN + 0.08;
    for (let k = 0; k < puffsN; k += 1) {
      const u = (k + 0.5) / puffsN;
      const mat = new THREE.MeshBasicMaterial({
        color: 0xE8A89A,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        depthTest: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(span, depth), mat);
      mesh.position.set(
        a[0] + (b[0] - a[0]) * u + sideX * off,
        0.04,
        a[1] + (b[1] - a[1]) * u + sideZ * off,
      );
      // 平面躺在雪上：宽沿围栏，深沿朝镜头的那一侧。
      mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(
        new THREE.Vector3(alongX, 0, alongZ),
        new THREE.Vector3(sideX, 0, sideZ),
        new THREE.Vector3(0, 1, 0),
      ));
      mesh.renderOrder = 4;
      root.add(mesh);
      puffs.push({ mesh, mat, strength: 0.42 });
    }
  }
  root.visible = false;
  return { root, puffs, crystals };
}

function syncCurtain(world, curtain) {
  const t0 = eventTime(world, Events.EXPANSION_UNLOCK);
  const age = t0 == null ? 99 : world.t - t0;
  if (age < 0 || age > CURTAIN_LIFE || (curtain.puffs.length === 0 && curtain.crystals.length === 0)) {
    curtain.root.visible = false;
    return;
  }
  // 闪丝 70.30 立起，70.50 最亮，70.85 收干净。粉雾 70.40 最浓，一路淡到 71.08。
  const rise = clamp(0.75 + age / 0.1, 0, 1);
  const fade = age < 0.22 ? 1 : clamp(1 - (age - 0.22) / 0.30, 0, 1);
  const peak = Math.exp(-((age - 0.2) ** 2) / 0.03);
  let mist = 0;
  if (age < 0.08) mist = (age / 0.08) * 0.35;
  else if (age < 0.12) mist = 0.35 + ((age - 0.08) / 0.04) * 0.65;
  else if (age < 0.42) mist = 1;
  else mist = clamp(1 - (age - 0.42) / 0.36, 0, 1);
  const cam = world.tracks?.camera ? sampleCameraTarget(world.tracks.camera, world.t) : null;
  const onFence = (mesh) => {
    if (!cam) return true;
    const px = projectWorld([mesh.position.x, mesh.position.y, mesh.position.z], cam);
    // 只要画面下半的新边界。中庭泥地在这条线上面，不放白烟。
    return px[1] > 700 && px[1] < 1240 && px[0] > 0 && px[0] < 720;
  };
  curtain.root.visible = fade > 0.02 || mist > 0.02;
  for (const crystal of curtain.crystals) {
    const flicker = 0.65 + 0.35 * Math.sin(crystal.phase + age * 28);
    crystal.mesh.visible = onFence(crystal.mesh);
    crystal.mesh.scale.y = rise;
    crystal.mesh.position.y = crystal.h * 0.5 * rise;
    crystal.mat.uniforms.uOpacity.value = (0.55 + 0.45 * peak) * fade * flicker;
  }
  for (const puff of curtain.puffs) {
    puff.mesh.visible = onFence(puff.mesh);
    puff.mat.opacity = puff.strength * mist;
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
