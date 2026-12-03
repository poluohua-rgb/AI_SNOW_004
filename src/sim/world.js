/**
 * OWNER: WP08 — 可以重写系统内部，但下面这几件事是 app / __replica 的契约，请保留：
 *
 *   createWorld(options) -> World
 *   world.reset()
 *   world.step()          推进 1 个 tick。系统顺序是 SYSTEM_ORDER，写死在这里。
 *   world.seek(t)         reset 后快进到 round(t * 60)，不渲染。
 *   world.hash()          同一 tick 两次运行必须相同。
 *   world.snapshot()      __replica.state() 用它。
 *   world.t / world.tick / world.actors / world.bus / world.flags / world.tracks
 *
 * 本文件和整个 sim/ 不许 import three 或碰 DOM。
 *
 * 每 tick 的顺序（架构 §4.1）：
 * director → controllers → movement → zones → harvest → production
 *   → counter → transfers → pads → expansion → guide → animation
 */

import layoutData from '../../data/layout.json' with { type: 'json' };
import scriptData from '../timeline/script.js';
import { DURATION, END_TICK, PROP, SEED, SIM_HZ } from '../config/units.js';
import { EventBus } from '../core/events.js';
import { fnv1a, quantize } from '../core/math.js';
import { createDirector } from '../timeline/director.js';
import { createFallbackTracks } from '../timeline/loaders.js';
import { createActor } from './actors.js';
import { stepActor as stepScripted } from './controllers/scripted.js';
import { stepActor as stepInput } from './controllers/input.js';
import { stepActor as stepAi } from './controllers/ai.js';
import { step as stepMovement } from './movement.js';
import { step as stepZones } from './zones.js';
import { step as stepWheat } from './wheat.js';
import { step as stepProduction } from './production.js';
import { step as stepCounter } from './counter.js';
import { step as stepTransfers } from './transfers.js';
import { step as stepPads } from './pads.js';
import { step as stepExpansion } from './expansion.js';
import { step as stepGuide } from './guide.js';

export const SYSTEM_ORDER = Object.freeze([
  'director',
  'controllers',
  'movement',
  'zones',
  'harvest',
  'production',
  'counter',
  'transfers',
  'pads',
  'expansion',
  'guide',
  'animation',
]);

function freshFlags() {
  return {
    guide: /** @type {string|null} */ (null),
    watermark: /** @type {'left'|'right'} */ ('left'),
    endcard: false,
  };
}

/**
 * @param {object} [options]
 * @param {number} [options.seed]
 * @param {boolean} [options.padQuirk]
 * @param {'replay'|'play'|'capture'} [options.mode]
 * @param {object} [options.tracks]
 * @param {object} [options.layout]
 * @param {object} [options.script]
 */
export function createWorld(options = {}) {
  const hz = SIM_HZ;
  const script = options.script ?? scriptData;
  const bus = new EventBus();
  const director = createDirector(script);
  const tracks = options.tracks ?? createFallbackTracks(script.meta?.duration ?? DURATION);

  /** @type {import('../contracts.js').Actor[]} */
  const actors = [];

  const world = {
    meta: {
      seed: options.seed ?? script.meta?.seed ?? SEED,
      duration: script.meta?.duration ?? DURATION,
      fps: script.meta?.fps ?? 30,
      simHz: hz,
      audioDuration: script.meta?.audioDuration ?? 77.78,
    },
    options: {
      padQuirk: Boolean(options.padQuirk),
    },
    mode: options.mode ?? 'replay',
    hz,
    tick: 0,
    t: 0,
    hud: 0,
    actors,
    stacks: [],
    items: [],
    zones: [],
    pads: [],
    fields: [],
    customers: [],
    flags: freshFlags(),
    /** @type {{ axis: [number, number] }} 试玩输入，由 app 每帧写入。 */
    command: { axis: [0, 0] },
    bus,
    tracks,
    layout: options.layout ?? layoutData,
    script,

    actor(id) {
      return actors.find((a) => a.id === id) ?? null;
    },

    reset() {
      world.tick = 0;
      world.t = 0;
      world.hud = 0;
      world.flags = freshFlags();
      world.stacks = [];
      world.items = [];
      world.zones = (world.layout.zones ?? []).map((zone) => ({
        id: zone.id,
        kind: zone.kind,
        shape: zone.shape,
        occupants: [],
        active: false,
        stationId: zone.station,
      }));
      world.pads = (world.layout.pads ?? []).map((pad) => ({
        id: pad.id,
        icon: pad.icon,
        cost: pad.cost,
        paid: 0,
        nextCost: pad.nextCost,
        state: 'hidden',
        spawnT: 0,
        display: pad.cost,
      }));
      actors.length = 0;
      actors.push(createActor({
        id: 'hero',
        kind: 'hero',
        body: 'stout',
        variant: 'hero',
        controller: world.mode === 'play' ? 'input' : 'scripted',
      }));
      bus.resetLog();
      director.reset();
      director.step(world);
      const hero = world.actor('hero');
      if (hero && hero.controller === 'scripted') stepScripted(world, hero);
    },

    step() {
      world.tick += 1;
      world.t = world.tick / hz;
      const dt = 1 / hz;
      for (const name of SYSTEM_ORDER) systems[name](world, dt);
    },

    seek(time) {
      const target = Math.max(0, Math.round(time * hz));
      world.reset();
      for (let i = 0; i < target; i += 1) world.step();
      return world.t;
    },

    hash() {
      const hero = world.actor('hero');
      const parts = [
        world.tick,
        hero ? quantize(hero.pos[0]) : 0,
        hero ? quantize(hero.pos[1]) : 0,
        hero ? quantize(hero.facing) : 0,
        hero ? hero.tool : '',
        hero ? hero.anim.mode : '',
        hero ? quantize(hero.anim.phase) : 0,
        hero ? quantize(hero.toolSpin) : 0,
        world.hud,
        world.flags.watermark,
        world.flags.guide ?? '-',
        world.flags.endcard ? 1 : 0,
        world.bus.log.length,
        world.stacks.length,
        world.items.length,
      ];
      return fnv1a(parts.join('|')).toString(16).padStart(8, '0');
    },

    snapshot() {
      const hero = world.actor('hero');
      const stackCounts = {};
      for (const stack of world.stacks) stackCounts[stack.id] = stack.items.length;
      return {
        t: world.t,
        tick: world.tick,
        duration: world.meta.duration,
        finished: world.tick >= END_TICK,
        hud: world.hud,
        hash: world.hash(),
        mode: world.mode,
        fallbackTracks: Boolean(world.tracks.fallback),
        hero: hero
          ? {
            pos: [hero.pos[0], hero.pos[1]],
            facing: hero.facing,
            tool: hero.tool,
            anim: hero.anim.mode,
          }
          : null,
        stacks: stackCounts,
        pads: world.pads.map((pad) => ({
          id: pad.id,
          state: pad.state,
          paid: pad.paid,
          display: pad.display,
        })),
        flags: { ...world.flags },
      };
    },
  };

  const systems = {
    director: (w) => director.step(w),
    controllers: (w) => {
      for (const actor of w.actors) {
        if (actor.controller === 'input') stepInput(w, actor);
        else if (actor.controller === 'ai') stepAi(w, actor);
        else stepScripted(w, actor);
      }
    },
    movement: stepMovement,
    zones: stepZones,
    harvest: stepWheat,
    production: stepProduction,
    counter: stepCounter,
    transfers: stepTransfers,
    pads: stepPads,
    expansion: stepExpansion,
    guide: stepGuide,
    animation: stepAnimation,
  };

  world.reset();
  return world;
}

function stepAnimation(world) {
  for (const actor of world.actors) {
    actor.anim.phase = (world.t / PROP.runPeriod) % 1;
    if (actor.tool === 'scythe3') {
      actor.toolSpin = world.t * PROP.scythe.rps * Math.PI * 2;
      actor.toolDeployed = true;
    } else if (actor.tool === 'mower4') {
      actor.toolSpin = world.t * PROP.mower.rps * Math.PI * 2;
      actor.toolDeployed = true;
    } else {
      actor.toolSpin = 0;
    }
  }
}
