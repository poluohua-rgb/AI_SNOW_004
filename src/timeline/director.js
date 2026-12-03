/**
 * OWNER: WP12 — 整文件替换。
 * 骨架只分发 script.js 里那几条占位事件，保证回放状态随 t 变化且可复现。
 *
 * step(world) 在 world 的系统顺序里第一个被调用。
 * 它把所有 ev.t <= world.t 且还没发过的事件发掉。reset() 把游标拨回 0。
 * world.reset() 在 t = 0 时会先 reset 再 step 一次，所以 t = 0 的事件会进 log。
 */

import { Events } from '../contracts.js';

/**
 * @param {{ events?: object[] }} script
 */
export function createDirector(script) {
  const events = [...(script.events ?? [])].sort((a, b) => a.t - b.t);
  let index = 0;

  function dispatch(world, ev) {
    switch (ev.type) {
      case 'guide.target':
        world.flags.guide = ev.target ?? null;
        world.bus.emit(Events.GUIDE_TARGET, { targetId: world.flags.guide, t: ev.t });
        break;
      case 'watermark':
        world.flags.watermark = ev.side === 'right' ? 'right' : 'left';
        world.bus.emit(Events.WATERMARK_SIDE, {
          side: world.flags.watermark,
          fade: ev.fadeOut ?? 0,
          t: ev.t,
        });
        break;
      case 'tool.upgrade':
        for (const id of ev.actorIds ?? []) {
          const actor = world.actors.find((a) => a.id === id);
          if (actor) {
            actor.tool = ev.kind;
            actor.toolDeployed = ev.kind !== 'none';
          }
        }
        world.bus.emit(Events.TOOL_UPGRADE, { actorIds: ev.actorIds, kind: ev.kind, t: ev.t });
        break;
      case 'endcard.start':
        world.flags.endcard = true;
        world.bus.emit(Events.ENDCARD_START, { index: ev.index ?? 0, t: ev.t });
        break;
      case 'bgm':
        world.bus.emit(Events.AUDIO_BGM, {
          action: ev.action,
          t0: ev.t,
          dur: ev.dur,
          fromDb: ev.fromDb,
          toDb: ev.toDb,
        });
        break;
      default:
        world.bus.emit(ev.type, { ...ev });
        break;
    }
  }

  return {
    reset() {
      index = 0;
    },
    step(world) {
      const t = world.t;
      while (index < events.length && events[index].t <= t + 1e-9) {
        dispatch(world, events[index]);
        index += 1;
      }
    },
  };
}
