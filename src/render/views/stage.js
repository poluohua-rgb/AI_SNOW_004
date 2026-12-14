/**
 * OWNER: WP09
 * 把模拟状态绑到画面上。环境用 assembleEnvironment（完整麦田、实例化栅栏）。
 * 角色、动物、物品只通过 models/index.js 的 builder，占位模型被换掉时这里不用改。
 * 显隐跟 world.locked / flags，不写死坐标或秒数。
 */

import * as THREE from 'three';
import { dressMerchant } from '../../models/characters/merchant.js';
import { dressMarketCustomer } from '../../models/characters/marketCustomer.js';
import { backgroundState } from '../../endcard/background.js';
import { GAMEPLAY } from '../../config/gameplay.js';
import { PROP, PX_PER_UNIT_Y, STACK } from '../../config/units.js';
import { Events } from '../../contracts.js';
import { clamp, smoothstep } from '../../core/math.js';
import { projectWorld } from '../../config/camera.js';
import { sampleCameraTarget } from '../../timeline/loaders.js';
import actorTracks from '../../timeline/data/actor-tracks.json' with { type: 'json' };
import { archFromLaunch, unprojectScreen } from '../vfx/arch.js';
import { billAimsAtExpand, expandPad } from '../vfx/archBeat.js';
import {
  createArrow,
  createChicken,
  createCow,
  createFootRing,
  createHero,
  createSlimCharacter,
  itemAsset,
  wheatTuftAsset,
} from '../../models/index.js';
import { assembleEnvironment } from '../../models/env/assemble.js';
import { buildWheatField, TUFT_YAW } from '../../models/env/wheat.js';
import { padProgressPaid } from '../../sim/pads.js';
import { poolBottlePose } from '../../sim/poolScatter.js';
import { stackSlotPos } from '../../sim/stacks.js';
import { syncOutline } from '../materials/outline.js';
import { addOutline } from '../materials/outline.js';
import { createDynamicTexture } from '../../textures/texCache.js';
import { footRingTexture } from '../../textures/characters/tools.js';
import { PAD_DECAL, paintPadFace, paintZoneDecal, zoneDecalSize } from '../../textures/ui/paint.js';
import { createWorldFx, mountToolTrail } from '../vfx/worldFx.js';
import { facingView, toolView } from './actorView.js';
import { chickenView, cowView } from './animalView.js';
import { filmedTuftScale } from '../../timeline/wheatTrack.js';

const ITEM_CAP = 1536;

/** 原片箭头中心相对 layout 投影点的世界偏移 [dx, dz]，按出场帧解出。 */
const ARROW_NUDGE = Object.freeze({
  // 第 0 帧相机按麦田残差平移之后，这个偏移让开场箭头中心落在原片 (642, 245)。
  fieldEntrance: [0.108, 0.136],
  feed1: [-0.240, 0.314],
  sell1: [-0.282, 0.653],
  // t=18 箭头中心反投，相对新的 hire1 垫心。
  hire1: [0.150, -0.133],
});
/** 扣掉镜头运动后，中心上下只剩大约 5 px。 */
const ARROW_BOB_PX = 5;
/** t=0 正面朝镜头。绕竖轴 1 秒一圈，和开场 0.5 秒转到背面一致。 */
const ARROW_FACE = -Math.PI / 4;

function eventTime(world, name) {
  const log = world.bus?.log;
  if (!log) return null;
  for (let i = log.length - 1; i >= 0; i -= 1) {
    if (log[i].name === name && Number.isFinite(log[i].payload?.t)) return log[i].payload.t;
  }
  return null;
}

function growthAt(field, index, t) {
  if (!field || index < 0) return 1;
  if (!field.polygonMask[index]) return 0;
  const cut = field.cutT[index];
  if (!(cut >= 0)) return 1;
  const g = field.regrow > 0 ? (t - cut) / field.regrow : 1;
  return clamp(g, 0, 1);
}

function makeGroupedWheat(field) {
  const positions = [];
  const inset = field.step * 0.19;
  for (let z = 0; z < field.nz; z += 1) {
    for (let x = 0; x < field.nx; x += 1) {
      const cell = z * field.nx + x;
      if (!field.polygonMask[cell]) continue;
      positions.push({
        x: field.origin[0] + x * field.step + (x % 2 ? -inset : inset),
        z: field.origin[1] + z * field.step + (z % 2 ? -inset : inset),
        rotY: TUFT_YAW,
        scale: 1,
        cell,
      });
    }
  }
  const mesh = buildWheatField(field, { positions });
  mesh.name = `play-wheat:${field.id}`;
  return mesh;
}

function rememberBase(obj) {
  if (obj.userData.baseY == null) obj.userData.baseY = obj.position.y;
}

/** 原片扩建光幕落在 70.30。回放里付款会提前约 0.2 秒解锁，画面仍等到这一拍。 */
const FILMED_UNLOCK = 70.3;

function expansionShowT(world) {
  if (world.mode === 'play') return eventTime(world, Events.EXPANSION_UNLOCK);
  return FILMED_UNLOCK;
}

function applyLocks(world, byId, layout) {
  const sunk = new Set(world.flags?.sunkFences ?? []);
  const reveal = new Set(layout?.expansion?.reveal ?? []);
  const showT = expansionShowT(world);
  const showExp = showT != null && world.t + 1e-9 >= showT;
  const sinkStart = showT;
  for (const obj of Object.values(byId)) {
    rememberBase(obj);
    const fenceId = obj.userData?.fenceId
      || (String(obj.name).startsWith('drift:') ? obj.name.slice(6) : null);
    const id = obj.userData?.regionId || fenceId || obj.name;
    const expansionPiece = reveal.has(id)
      || reveal.has(fenceId)
      || obj.userData?.group === 'expansionReveal'
      || obj.userData?.locked === true;
    if (fenceId && sunk.has(fenceId)) {
      if (sinkStart == null || world.t + 1e-9 < sinkStart) {
        obj.visible = true;
        obj.position.y = obj.userData.baseY;
        continue;
      }
      const u = clamp((world.t - sinkStart) / 0.12, 0, 1);
      obj.visible = u < 0.98;
      obj.position.y = obj.userData.baseY - 1.25 * (u ** 1.15);
      continue;
    }
    const locked = Boolean(world.locked?.has(id));
    if (locked || (expansionPiece && !showExp)) {
      obj.visible = false;
      continue;
    }
    obj.visible = true;
    if (expansionPiece && obj.userData?.fenceId && showT != null) {
      const u = clamp((world.t - showT) / 0.22, 0, 1);
      const ease = 1 - (1 - u) * (1 - u);
      obj.position.y = obj.userData.baseY - 0.9 * (1 - ease);
    } else {
      obj.position.y = obj.userData.baseY;
    }
  }
}

function makeRig(actor) {
  const variant = actor.variant;
  if (variant === 'hero' || variant === 'helper1' || variant === 'helper2' || actor.kind === 'hero') {
    return createHero({ variant: variant === 'helper1' || variant === 'helper2' ? variant : 'hero' });
  }
  const slim = variant === 'customerYellow' || variant === 'customerCyan'
    ? variant
    : 'customerCyan';
  return createSlimCharacter({ variant: slim });
}

function mountAnimals(layout, byId) {
  const list = [];
  for (const station of layout?.stations ?? []) {
    const host = byId[station.id];
    const spots = host?.userData?.animals;
    if (!host || !spots?.length) continue;
    spots.forEach((spot, index) => {
      const animal = station.type === 'coop' ? createChicken(index) : createCow(index);
      const pivot = new THREE.Group();
      pivot.position.copy(spot.pos);
      pivot.rotation.y = spot.rotY ?? 0;
      pivot.add(animal.root);
      host.add(pivot);
      list.push({ stationId: station.id, animal, index, kind: station.type, pivot, host });
    });
  }
  return list;
}

function makeItems() {
  const group = new THREE.Group();
  group.name = 'items';
  const dummy = new THREE.Object3D();
  const views = {};
  for (const type of ['bale', 'milk', 'cash']) {
    const asset = itemAsset(type);
    const mesh = new THREE.InstancedMesh(asset.geometry, asset.material, ITEM_CAP);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.name = `items:${type}`;
    group.add(mesh);
    addOutline(mesh, asset.outline ?? { px: 1.6 });
    views[type] = { mesh, height: asset.size[1] };
  }
  return { group, views, dummy };
}

/** 正在收钱的扩建垫。拱的落点接在这张垫上。 */
function payingExpandPoint(world) {
  for (const pad of world.pads ?? []) {
    if (pad.icon !== 'expand' || pad.state === 'hidden' || pad.state === 'done') continue;
    return [pad.pos[0], 0.16, pad.pos[1]];
  }
  return null;
}

/**
 * t66.50 原片：背上 65 捆，竖直段 56 捆（屏幕约 y743→y76），其余向右弯下，
 * 落到扩建垫上。拱顶不再往上加，避免贴死画面顶边。
 */
function cashArchPose(world, stack, item, p, rot) {
  if (world.mode === 'play' || stack.type !== 'cash' || stack.anchor?.kind !== 'actor') return null;
  const upright = 56;
  const i = item.slot ?? 0;
  if (i < upright) return null;
  const pad = payingExpandPoint(world);
  if (!pad) return null;
  const top = stackSlotPos(world, stack, upright - 1);
  const nArch = Math.max(1, stack.items.length - upright);
  const u = Math.min(1, (i - upright + 1) / (nArch + 0.15));
  const omu = 1 - u;
  const rx = Math.SQRT1_2;
  const rz = Math.SQRT1_2;
  // 拱顶只往屏幕右偏一截，几乎不加高度，然后落到垫上。
  const crest = [top[0] + 0.48 * rx, top[1] + 0.06, top[2] + 0.48 * rz];
  const w0 = omu * omu;
  const w1 = 2 * omu * u;
  const w2 = u * u;
  return {
    p: [
      w0 * top[0] + w1 * crest[0] + w2 * pad[0],
      w0 * top[1] + w1 * crest[1] + w2 * pad[1],
      w0 * top[2] + w1 * crest[2] + w2 * pad[2],
    ],
    rot,
    rotX: 0,
    roll: u * 1.4,
  };
}

function itemPose(world, item, byId) {
  if (item.state === 'stacked' && item.stackId && world.stack) {
    const stack = world.stack(item.stackId);
    if (stack) {
      const p = stackSlotPos(world, stack, item.slot ?? 0);
      let rot = stack.anchor?.rotY ?? 0;
      if (stack.anchor?.kind === 'actor') {
        const actor = world.actor(stack.anchor.actorId);
        rot = actor?.facing ?? rot;
        const lag = stack.sway?.lag?.[item.slot ?? 0] ?? 0;
        const vx = actor?.vel?.[0] ?? 0;
        const vz = actor?.vel?.[1] ?? 0;
        const speed = Math.hypot(vx, vz);
        if (world.mode !== 'play' && speed > 1e-3 && lag) {
          p[0] -= (vx / speed) * lag;
          p[2] -= (vz / speed) * lag;
        }
      }
      if (stack.propId) {
        const lift = byId[stack.propId]?.userData?.stackOrigin?.y;
        if (lift) p[1] += lift;
      }
      if (stack.stationId && String(stack.id).startsWith('pool:')) {
        const y = byId[stack.stationId]?.userData?.surfaceY;
        if (Number.isFinite(y)) p[1] = y + 0.02;
        const { yaw, lift } = poolBottlePose(world, stack, item.slot ?? 0);
        p[1] += lift;
        // 先躺倒再绕世界 Y 转，yaw 才是瓶口在地面上的朝向；压在邻瓶上的那几只再斜一点。
        return { p, rot: yaw, rotX: Math.PI / 2 - (lift ? 0.3 : 0), order: 'YXZ' };
      }
      const carried = cashArchPose(world, stack, item, p, rot);
      if (carried) return carried;
      return { p, rot };
    }
  }
  const p = item.pos ?? [0, 0, 0];
  return { p: [p[0], p[1], p[2]], rot: item.rotY ?? 0 };
}

/** 付完的雇佣垫和扩展垫离场。工具垫留下，数字换成下一级价格。 */
export function padShown(pad) {
  if (!pad || pad.state === 'hidden') return false;
  if (pad.state === 'done' && pad.icon !== 'tool') return false;
  return true;
}

function makePad(pad) {
  const tex = createDynamicTexture(`pad-${pad.id}`, 256, 256);
  // 不受光：MeshBasicMaterial。面的边长是中心尺度 0.806，圆角以外的像素透明。
  const material = new THREE.MeshBasicMaterial({
    map: tex.texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const w = PAD_DECAL.world;
  const d = PAD_DECAL.world;
  const geo = new THREE.PlaneGeometry(w, d);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(pad.pos[0], 0.03, pad.pos[1]);
  // 贴图相对镜头逆时针偏了 90°，顺时针拧回来，数字朝画面左下。
  mesh.rotation.y = -Math.PI / 2;
  mesh.renderOrder = 2;
  mesh.receiveShadow = false;
  return { pad, mesh, tex, key: '', w, d };
}

function padOccupied(world, pad) {
  const hx = (pad.size?.[0] ?? 0.92) / 2;
  const hz = (pad.size?.[1] ?? 0.92) / 2;
  for (const actor of world.actors) {
    if (Math.abs(actor.pos[0] - pad.pos[0]) <= hx && Math.abs(actor.pos[1] - pad.pos[1]) <= hz) return true;
  }
  return false;
}

/** layout 的 kind 换成贴花画家认得的名字。 */
const ZONE_KIND = {
  feed: 'feed',
  cash: 'cashPickup',
  sell: 'sellStand',
  milk: 'milkPickup',
};

function makeZone(zone) {
  const shape = zone.shape ?? {};
  const center = shape.center ?? [0, 0];
  // zoneDecalSize 是 [沿局部 Z, 沿局部 X]。贴图右 → 局部 +Z，贴图上 → 局部 +X。
  const decal = zoneDecalSize(zone);
  const texW = 256;
  const texH = Math.max(64, Math.round((texW * decal[1]) / decal[0]));
  const tex = createDynamicTexture(`zone-${zone.id}`, texW, texH);
  const material = new THREE.MeshBasicMaterial({
    map: tex.texture,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const geo = new THREE.PlaneGeometry(decal[0], decal[1]);
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(center[0], 0.02, center[1]);
  mesh.rotation.y = -(shape.rotY ?? 0);
  mesh.renderOrder = 2;
  return { zone, mesh, tex, active: null };
}

function targetOf(layout, id) {
  if (!id) return null;
  const raw = layout?.guideTargets?.[id];
  if (!raw) return null;
  if (raw.length >= 3) return [raw[0], raw[2]];
  if (raw.length >= 2) return [raw[0], raw[1]];
  return null;
}

/**
 * @param {THREE.Scene} scene
 * @param {object} layout
 */
export function createStage(scene, layout) {
  const env = assembleEnvironment(layout);
  scene.add(env.root);
  const fx = createWorldFx(scene, layout);
  const animals = mountAnimals(layout, env.byId);
  const items = makeItems();
  scene.add(items.group);
  const rigs = new Map();
  const ring = createFootRing();
  scene.add(ring);
  const ringDisc = ring.children[0];
  const ringIdle = ringDisc?.material?.map ?? null;
  const ringServe = footRingTexture('serve');
  const arrow = createArrow();
  scene.add(arrow);
  const pads = (layout?.pads ?? []).map(makePad);
  const zones = (layout?.zones ?? []).map(makeZone);
  for (const pad of pads) scene.add(pad.mesh);
  for (const zone of zones) scene.add(zone.mesh);
  const wheatAsset = wheatTuftAsset();
  const dummy = new THREE.Object3D();
  let playWheat = null;
  const counters = (layout?.stations ?? [])
    .filter((station) => station.type === 'counter')
    .map(({ id }) => ({ id, host: env.byId[id], basket: env.byId[id].userData.basket }))
    .map((counter) => ({ ...counter, base: counter.basket.position.clone() }));

  function ensureRig(actor, world) {
    let rig = rigs.get(actor.id);
    if (!rig) {
      rig = makeRig(actor);
      if (actor.id === 'hero') dressMerchant(rig).catch(console.error);
      const customer = world.customerById.get(actor.id);
      if (customer?.queueId) dressMarketCustomer(rig, customer.queueIndex).catch(console.error);
      rig.root.name = `actor:${actor.id}`;
      rig._tool = 'none';
      scene.add(rig.root);
      rigs.set(actor.id, rig);
    }
    return rig;
  }

  function syncWheat(world) {
    const play = world.mode === 'play';
    if (play && !playWheat) {
      playWheat = world.fields.map((field) => makeGroupedWheat(field));
      env.root.add(...playWheat);
    }
    wheatAsset.setTime?.(world.t);
    for (const mesh of env.wheat) mesh.visible = !play;
    for (const mesh of playWheat ?? []) mesh.visible = play;
    const meshes = play ? playWheat : env.wheat;
    for (const [fieldIndex, mesh] of meshes.entries()) {
      const field = world.fields[fieldIndex];
      const positions = mesh.userData.positions;
      for (let i = 0; i < positions.length; i += 1) {
        const p = positions[i];
        const g = play
          ? wheatAsset.sproutScale(growthAt(field, p.cell, world.t))
          : filmedTuftScale(i, world.t);
        const s = g > 0.02 ? (p.scale ?? 1) * g : 0;
        dummy.position.set(p.x, 0, p.z);
        dummy.rotation.set(0, p.rotY ?? 0, 0);
        const width = play ? s * 0.74 : s;
        dummy.scale.set(width, s, width);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  function syncBaskets(world) {
    for (const { id, host, basket, base } of counters) {
      const batch = world.saleBatches?.get(id);
      if (batch && batch.handoffAt != null) {
        basket.position.fromArray(batch.basket.anchor.pos);
        host.worldToLocal(basket.position);
      } else {
        basket.position.copy(base);
      }
    }
  }

  function syncActors(world) {
    const live = new Set();
    for (const actor of world.actors ?? []) {
      live.add(actor.id);
      const rig = ensureRig(actor, world);
      rig.root.visible = actor.trackHidden !== true;
      const px = actor.pos[0];
      const pz = actor.pos[1];
      const face = facingView(world, actor);
      rig.root.position.set(px, 0, pz);
      rig.root.rotation.set(0, face, 0);
      const shown = toolView(world, actor);
      if (rig._tool !== shown.tool) {
        const tool = rig.setTool(shown.tool);
        rig.toolTrail = tool ? mountToolTrail(tool) : null;
        rig._tool = shown.tool;
      }
      if (rig.toolTrail) rig.toolTrail.visible = shown.tool === 'mower4' || shown.mode === 'harvest';
      rig.setGlow?.(actor.glow ?? 0);
      rig.update({
        mode: shown.mode,
        phase: actor.anim.phase,
        speed: actor.anim.speed,
        carrying: actor.anim.carrying,
        tool: shown.tool,
        toolSpin: actor.toolSpin,
      }, world.t);
      if (actor.id === 'hero') {
        ring.visible = true;
        ring.position.set(px, 0.02, pz);
        if (ringDisc?.material) {
          const map = actor.serving ? ringServe : ringIdle;
          if (map && ringDisc.material.map !== map) ringDisc.material.map = map;
        }
      }
    }
    for (const [id, rig] of rigs) {
      if (!live.has(id)) rig.root.visible = false;
    }
    if (!live.has('hero')) ring.visible = false;
  }

  function syncAnimals(world) {
    const filmed = world.mode === 'play' ? null : actorTracks.animals;
    for (const entry of animals) {
      // 原片量到的是世界坐标。牛棚或鸡舍以后再挪，回放里的动物停在原地。
      const foot = filmed?.[entry.kind === 'coop' ? 'chickens' : 'cows']?.[entry.index];
      if (foot && entry.pivot && entry.host) {
        entry.host.updateMatrixWorld(true);
        const height = new THREE.Vector3();
        entry.pivot.getWorldPosition(height);
        const local = entry.host.worldToLocal(new THREE.Vector3(foot.x, height.y, foot.z));
        entry.pivot.position.x = local.x;
        entry.pivot.position.z = local.z;
      }
      const anim = entry.kind === 'coop' ? chickenView(world, entry) : cowView(world, entry);
      entry.animal.update(anim, world.t);
    }
  }

  function syncItems(world) {
    const counts = { bale: 0, milk: 0, cash: 0 };
    const pad = expandPad(world);
    const cam = world.tracks?.camera ? sampleCameraTarget(world.tracks.camera, world.t) : null;
    const padPx = cam && pad ? projectWorld([pad.pos[0], 0.18, pad.pos[1]], cam) : null;
    let launchOff = [-150, -500];
    if (padPx) {
      const hero = world.actor?.('hero');
      const stack = hero ? world.stack?.(hero.stacks?.cash) : null;
      if (stack?.items?.length) {
        const top = stackSlotPos(world, stack, stack.items.length - 1);
        const sp = projectWorld([top[0], top[1] + 0.08, top[2]], cam);
        launchOff = [sp[0] - padPx[0], Math.max(sp[1], 16) - padPx[1]];
      }
    }
    for (const item of world.items ?? []) {
      if (!item || item.state === 'consumed') continue;
      if (item.flight && item.flight.t0 > world.t) continue;
      const view = items.views[item.type] ?? items.views.bale;
      const n = counts[item.type] ?? 0;
      if (n >= ITEM_CAP) continue;
      let { p, rot, rotX, roll: posedRoll, order } = itemPose(world, item, env.byId);
      let pitch = rotX ?? 0;
      let roll = posedRoll ?? 0;
      let barrelRoll = 0;
      let size = 1;
      let lift = rotX ? view.height * 0.15 : view.height / 2;
      const meal = item.cowMealKey ? world.cowMeals.get(item.cowMealKey) : null;
      if (meal) {
        const u = (world.t - meal.startsAt) / (meal.finishAt - meal.startsAt);
        size = 1 - 0.48 * smoothstep(0.43, 0.56, u) - 0.52 * smoothstep(0.66, 1, u);
        lift *= size;
      }
      if (padPx && billAimsAtExpand(item, pad)) {
        const u = clamp((world.t - item.flight.t0) / Math.max(item.flight.dur, 1 / 60), 0, 1);
        const [dx, dy] = archFromLaunch(u, launchOff);
        const [dx2, dy2] = archFromLaunch(Math.min(1, u + 0.04), launchOff);
        const sy = Math.max(16, padPx[1] + dy);
        p = unprojectScreen(padPx[0] + dx, sy, 1.15, cam);
        const ang = Math.atan2(dy2 - dy, dx2 - dx);
        const wobble = (((item.flight.t0 * 13.7) % 1) - 0.5) * 0.35;
        rot = -Math.PI / 4;
        pitch = clamp(Math.sin(ang) * 0.35, -0.5, 0.5);
        roll = clamp((ang - Math.PI / 2) * 1.05 + wobble, -1.1, 1.1);
        lift = 0;
      } else if (item.flight?.animatedPayment) {
        const u = clamp((world.t - item.flight.t0) / item.flight.dur, 0, 1);
        pitch = Math.sin(Math.PI * u) * 0.95;
        roll = Math.sin(Math.PI * u * 2) * 0.35;
        rot += u * Math.PI / 2;
      } else if (item.flight?.context === 'milkRoll') {
        const u = clamp((world.t - item.flight.t0) / item.flight.dur, 0, 1);
        pitch = Math.PI / 2 + Math.sin(u * Math.PI * 3) * 0.10;
        rot = item.rotY;
        barrelRoll = u * Math.PI * 4;
        order = 'YXZ';
        lift = view.height * 0.25;
      } else if (item.flight?.context === 'carryPickup') {
        const { t0, dur, toStackId } = item.flight;
        const u = clamp((world.t - t0) / dur, 0, 1);
        const upright = u * u * (3 - 2 * u);
        const actorId = world.stack(toStackId)?.anchor?.actorId;
        const facing = world.actor(actorId)?.facing ?? rot;
        const turn = Math.atan2(Math.sin(facing - rot), Math.cos(facing - rot));
        rot += turn * upright;
        roll = Math.sin(Math.PI * u) * 0.18;
        order = 'YXZ';
        if (item.type === 'milk') {
          pitch = (1 - upright) * Math.PI / 2;
          lift = view.height * (0.15 + 0.35 * upright);
        } else {
          pitch = Math.sin(Math.PI * u) * (item.type === 'cash' ? 0.65 : 0.35);
        }
      } else if (item.flight?.context === 'feed' && item.type === 'bale') {
        const u = clamp((world.t - item.flight.t0) / item.flight.dur, 0, 1);
        pitch = Math.sin(Math.PI * u) * 0.55;
        rot += Math.sin(Math.PI * u) * 0.45;
      } else if (item.flight?.context === 'basket') {
        const u = clamp((world.t - item.flight.t0) / item.flight.dur, 0, 1);
        pitch = Math.sin(u * Math.PI) * 0.55;
      } else if (item.state === 'flying' && item.flight?.path) {
        pitch = Math.PI / 2;
        rot = item.rotY ?? rot;
        roll = 0;
        lift = view.height * 0.15;
      } else if (item.state === 'flying' && item.flight) {
        const u = clamp((world.t - item.flight.t0) / Math.max(item.flight.dur, 1 / 60), 0, 1);
        pitch = u * Math.PI;
        rot = (item.rotY ?? 0) + u * Math.PI * 0.75;
      }
      items.dummy.position.set(p[0], p[1] + lift, p[2]);
      items.dummy.rotation.set(pitch, rot, roll, order ?? 'XYZ');
      if (barrelRoll) items.dummy.rotateY(barrelRoll);
      items.dummy.scale.setScalar(size);
      items.dummy.updateMatrix();
      view.mesh.setMatrixAt(n, items.dummy.matrix);
      counts[item.type] = n + 1;
    }
    for (const type of Object.keys(items.views)) {
      const mesh = items.views[type].mesh;
      const n = counts[type] ?? 0;
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      syncOutline(mesh);
    }
  }

  function syncMarkers(world) {
    for (const view of pads) {
      const pad = (world.pads ?? []).find((item) => item.id === view.pad.id) ?? view.pad;
      const hidden = !padShown(pad);
      view.mesh.visible = !hidden;
      if (hidden) continue;
      let scale = 1;
      if (pad.state === 'spawning') {
        const u = clamp((world.t - (pad.spawnT ?? world.t)) / 0.25, 0, 1);
        scale = 1 - (1 - u) ** 2;
      }
      const occupied = padOccupied(world, pad);
      const progress = pad.cost > 0 ? clamp(padProgressPaid(world, pad) / pad.cost, 0, 1) : 0;
      if (pad.lastPaymentT != null) {
        const age = world.t - pad.lastPaymentT;
        const charging = pad.icon === 'tool' && pad.state === 'paying' && progress === 1;
        const pulse = charging
          ? Math.sin(Math.PI * clamp(age / GAMEPLAY.toolPayment.settle, 0, 1))
          : clamp(1 - age / 0.12, 0, 1);
        scale *= 1 + pulse * (charging ? 0.19 : 0.09);
      }
      view.mesh.scale.setScalar(Math.max(scale, 0.001));
      const key = `${pad.state}|${pad.display}|${progress.toFixed(2)}|${occupied ? 1 : 0}`;
      if (key !== view.key) {
        view.key = key;
        view.tex.redraw((ctx) => {
          paintPadFace(ctx, {
            icon: pad.icon,
            value: pad.display,
            progress,
            occupied,
          });
        }, null);
      }
    }
    const runtime = new Map((world.zones ?? []).map((zone) => [zone.id, zone]));
    const revealIds = new Set(layout?.expansion?.reveal ?? []);
    const showT = expansionShowT(world);
    const showExp = showT == null || world.t + 1e-9 >= showT;
    for (const view of zones) {
      const zone = runtime.get(view.zone.id);
      const active = Boolean(zone?.active);
      const locked = Boolean(world.locked?.has(view.zone.id) || (view.zone.station && world.locked?.has(view.zone.station)));
      const held = revealIds.has(view.zone.id) && !showExp;
      view.mesh.visible = !locked && !held;
      if (view.active === active) continue;
      view.active = active;
      const kind = view.zone.icon === false ? 'frame' : (ZONE_KIND[view.zone.kind] ?? view.zone.kind);
      view.tex.redraw((ctx) => paintZoneDecal(ctx, {
        kind,
        active,
        shape: view.zone.shape,
      }), null);
    }
    const guideId = world.flags?.guide;
    const target = targetOf(layout, guideId);
    arrow.visible = Boolean(target);
    if (target) {
      const nudge = ARROW_NUDGE[guideId] ?? [0, 0];
      const bob = Math.sin((world.t / PROP.arrow.bobPeriod) * Math.PI * 2) * (ARROW_BOB_PX / PX_PER_UNIT_Y);
      arrow.position.set(target[0] + nudge[0], (PROP.arrow.hover ?? 0.9) + bob, target[1] + nudge[1]);
      arrow.rotation.order = 'YXZ';
      arrow.rotation.y = ARROW_FACE + world.t * Math.PI * 2;
      arrow.rotation.x = 0;
      arrow.rotation.z = 0;
    }
  }

  function syncEndcard(world) {
    if (!world.flags?.endcard) {
      scene.userData.fx = null;
      return;
    }
    const t0 = eventTime(world, Events.ENDCARD_START) ?? world.t;
    const bg = backgroundState(world.t);
    scene.userData.fx = {
      freeze: true,
      t0,
      now: world.t,
      blurPx: bg.blurPx,
      zoom: bg.zoom,
    };
  }

  return {
    root: env.root,
    byId: env.byId,
    sync(world) {
      applyLocks(world, env.byId, layout);
      syncWheat(world);
      syncActors(world);
      syncAnimals(world);
      syncBaskets(world);
      syncItems(world);
      syncMarkers(world);
      fx.sync(world);
      syncEndcard(world);
    },
  };
}
