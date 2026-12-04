/**
 * OWNER: WP08。升级垫的价格、位置、尺寸都读 layout.pads。
 * 脚本按曲线付款；试玩要站在垫的矩形里，钞票离手时 HUD 就减少。
 */

import { GAMEPLAY } from '../config/gameplay.js';
import { Events } from '../contracts.js';
import { easing } from '../core/math.js';
import { pointOnPad } from './geom.js';
import { openExpansion } from './expansion.js';
import { spawnHelper } from './spawn.js';
import { stackCount } from './stacks.js';
import { animatedPadPayment, launchCashToPad, takeLaunch, takePacedLaunch } from './transfers.js';

export function showPads(world, ids) {
  const want = new Set(ids);
  for (const pad of world.pads) {
    if (!want.has(pad.id) || pad.state !== 'hidden') continue;
    pad.state = 'spawning';
    pad.spawnT = world.t;
    world.bus.emit(Events.PAD_SPAWN, { padId: pad.id, t: world.t });
  }
}

export function queuePay(world, ev) {
  const pad = world.pads.find((item) => item.id === (ev.pad ?? ev.padId));
  world.payJobs.push({
    padId: ev.pad ?? ev.padId,
    actorId: ev.actor ?? ev.actorId ?? 'hero',
    count: ev.count ?? pad?.cost ?? 0,
    t0: ev.t ?? world.t,
    until: ev.until ?? (ev.t ?? world.t),
    curve: ev.curve ?? 'easeInOut',
    emitted: 0,
    done: false,
  });
}

export function relabelPad(world, ev) {
  const pad = world.pads.find((item) => item.id === (ev.pad ?? ev.padId));
  if (!pad) return;
  pad.relabel = ev.display ?? ev.nextCost ?? pad.nextCost ?? pad.display;
  if (ev.cost != null) pad.cost = ev.cost;
  pad.display = pad.relabel;
  world.bus.emit(Events.PAD_RELABEL, { padId: pad.id, display: pad.display, t: world.t });
}

export function refreshDisplay(world, pad) {
  if (pad.relabel != null) {
    pad.display = pad.relabel;
    return;
  }
  pad.display = displayValue(world, pad);
}

export function padProgressPaid(world, pad) {
  return world.mode === 'play' && pad.icon === 'tool'
    ? pad.paid - (pad.paymentsFlying ?? 0)
    : pad.paid;
}

function displayValue(world, pad) {
  const remaining = Math.max(0, pad.cost - padProgressPaid(world, pad));
  if (!(world.options.padQuirk && pad.icon === 'expand' && pad.cost === 100)) return remaining;
  const paid = pad.paid;
  if (paid <= 0) return 100;
  if (paid >= 100) return 0;
  if (paid < 75) {
    const seq = [100, 99, 92, 85, 77, 75];
    const idx = Math.min(seq.length - 1, Math.floor((paid / 75) * (seq.length - 1)));
    return seq[idx];
  }
  const seq = [75, 54, 32, 11, 0];
  const idx = Math.min(seq.length - 1, Math.floor(((paid - 75) / 25) * (seq.length - 1)));
  return seq[idx];
}

function resolvePad(world, pad) {
  if (pad._resolved) return;
  pad._resolved = true;
  pad.state = 'done';
  pad.paid = Math.max(pad.paid, pad.cost);
  if (pad.icon === 'hire') {
    const hires = world.pads.filter((item) => item.icon === 'hire');
    const index = hires.findIndex((item) => item.id === pad.id);
    spawnHelper(world, index <= 0 ? 'helper1' : 'helper2');
    if (index <= 0) {
      showPads(world, world.pads
        .filter((item) => (item.icon === 'tool' || item.icon === 'expand') && item.state === 'hidden')
        .map((item) => item.id));
    }
  } else if (pad.icon === 'tool') {
    // 30 的新价是下一块垫，不是“已付完”。paid 清零后面才是棕色，state 仍记 done，避免再付一次。
    pad.relabel = pad.nextCost ?? pad.display;
    pad.cost = pad.nextCost ?? pad.cost;
    pad.paid = 0;
    world.bus.emit(Events.PAD_RELABEL, { padId: pad.id, display: pad.relabel, t: world.t });
    if (world.mode !== 'replay') {
      const actorIds = [];
      for (const actor of world.actors) {
        if (actor.kind !== 'hero' && actor.kind !== 'helper1') continue;
        actor.tool = 'mower4';
        actor.toolDeployed = true;
        actorIds.push(actor.id);
        world.bus.emit(Events.VFX_PILLAR, { actorId: actor.id, kind: 'upgrade', t: world.t });
      }
      world.bus.emit(Events.TOOL_UPGRADE, { actorIds, kind: 'mower4', t: world.t });
    }
  } else if (pad.icon === 'expand') {
    openExpansion(world);
    world.bus.emit(Events.EXPANSION_UNLOCK, {
      id: world.layout.expansion?.id ?? null,
      t: world.t,
    });
    world.bus.emit(Events.VFX_PILLAR, { kind: 'expansion', t: world.t });
  }
  world.bus.emit(Events.PAD_COMPLETE, { padId: pad.id, t: world.t });
  refreshDisplay(world, pad);
}

function payGap(pad) {
  if (pad.cost >= 50) return 1 / GAMEPLAY.expandPayRate;
  return 1 / Math.max(1, pad.cost);
}

function finishPlayPayment(world, pad) {
  const payment = animatedPadPayment(world, pad);
  if (payment && ((pad.paymentsFlying ?? 0) > 0
    || world.t < (pad.lastPaymentT ?? -Infinity) + payment.settle)) return;
  resolvePad(world, pad);
}

export function step(world) {
  for (const pad of world.pads) {
    if (pad.state === 'spawning' && world.t >= pad.spawnT + 0.25) pad.state = 'idle';
  }

  for (const job of world.payJobs) {
    if (job.done || world.t + 1e-9 < job.t0) continue;
    const pad = world.pads.find((item) => item.id === job.padId);
    if (!pad) {
      job.done = true;
      continue;
    }
    if (pad.state === 'hidden') showPads(world, [pad.id]);
    const span = job.until - job.t0;
    const u = span > 0 ? easing(job.curve, (world.t - job.t0) / span) : 1;
    const should = world.t + 1e-9 >= job.until ? job.count : Math.floor(u * job.count + 1e-9);
    const actor = world.actor(job.actorId) ?? world.actor('hero');
    while (job.emitted < should && pad.paid < pad.cost) {
      if (!launchCashToPad(world, actor, pad)) break;
      job.emitted += 1;
      pad.paid += 1;
      if (pad.state !== 'done') pad.state = 'paying';
      world.bus.emit(Events.PAD_PAY_TICK, { padId: pad.id, paid: pad.paid, t: world.t });
    }
    if (pad.paid >= pad.cost) {
      if (world.mode === 'play') finishPlayPayment(world, pad);
      else resolvePad(world, pad);
    }
    if (world.t + 1e-9 >= job.until) job.done = true;
    refreshDisplay(world, pad);
  }

  if (world.mode !== 'play') return;
  const hero = world.actor('hero');
  if (!hero) return;
  if (stackCount(world, hero.stacks?.cash) > 0) {
    showPads(world, world.pads.filter((pad) => pad.icon === 'hire' && pad.state === 'hidden').map((pad) => pad.id));
  }
  for (const pad of world.pads) {
    if (pad.state === 'hidden' || pad.state === 'done') continue;
    if (pad.state === 'paying') refreshDisplay(world, pad);
    if (pad.paid >= pad.cost) {
      finishPlayPayment(world, pad);
      continue;
    }
    if (!pointOnPad(pad, hero.pos[0], hero.pos[1])) continue;
    const payment = animatedPadPayment(world, pad);
    const launch = payment ? takePacedLaunch : takeLaunch;
    const n = launch(world, `pay:${pad.id}`, payment?.gap ?? payGap(pad));
    for (let i = 0; i < n && pad.paid < pad.cost; i += 1) {
      if (!launchCashToPad(world, hero, pad)) break;
      pad.paid += 1;
      pad.state = 'paying';
      world.bus.emit(Events.PAD_PAY_TICK, { padId: pad.id, paid: pad.paid, t: world.t });
    }
    if (pad.paid >= pad.cost) finishPlayPayment(world, pad);
    refreshDisplay(world, pad);
  }
}
