/**
 * OWNER: WP12。架构 §5.4 的事件表。
 * 时刻和 HUD 序列跟 checkpoints.json，售出跟 customers.json，
 * 垫的 id 和价格跟 layout.json。这里不写世界坐标：相机平差会整表改坐标。
 */

import layout from '../../data/layout.json' with { type: 'json' };
import checkpoints from './data/checkpoints.json' with { type: 'json' };
import customers from './data/customers.json' with { type: 'json' };

const VISUAL = new Set([
  'heroRing', 'balesArcing', 'snowVisible', 'purpleCyanTrail', 'highArcFeed',
  'rainbowCashArch', 'iceCurtainRising', 'iceCurtainVisible', 'yardSESinking',
  'blurStarted', 'watermarkFading', 'logo', 'badges', 'cta', 'cards',
  'centerCard', 'theme', 'audioFaded', 'milkTowerExceedsTop', 'counterMilkTall',
  'heroPickingPallet1', 'bubble', 'queueVisible', 'queueCount',
]);

function byId(items) {
  return Object.fromEntries(items.map((item) => [item.id, item]));
}

function filmedSales(doc) {
  const rows = [];
  for (const value of Object.values(doc)) {
    if (!value || typeof value !== 'object' || !Array.isArray(value.sales)) continue;
    for (const sale of value.sales) {
      rows.push({
        t: sale.t,
        pay: sale.pay ?? value.orderPay ?? 4,
        milk: sale.milk ?? value.orderMilk ?? 4,
        station: sale.station ?? value.station,
        seller: sale.seller ?? null,
      });
    }
  }
  rows.sort((a, b) => a.t - b.t);
  return rows;
}

function visualPatch(expect) {
  if (!expect || typeof expect !== 'object' || Array.isArray(expect)) return null;
  const patch = {};
  for (const [key, value] of Object.entries(expect)) {
    if (VISUAL.has(key)) patch[key] = value;
  }
  return Object.keys(patch).length > 0 ? patch : null;
}

function eventsFromCheckpoints(items) {
  const events = [];
  for (const item of items) {
    const expect = item.expect;
    const patch = visualPatch(expect);
    if (patch && (item.kind === 'state' || item.kind === 'event')) {
      events.push({ t: item.t, type: 'beat', patch });
    }
    if (item.kind !== 'event') continue;
    const target = item.target;
    if (target.startsWith('guide:')) {
      const name = target.slice('guide:'.length);
      events.push({
        t: item.t,
        type: 'guide.target',
        target: name === 'none' ? null : name,
      });
    } else if (target === 'watermark:left' || target === 'watermark:right') {
      events.push({ t: item.t, type: 'watermark', side: target.endsWith('right') ? 'right' : 'left' });
    } else if (target === 'watermark:hidden') {
      events.push({ t: item.t, type: 'watermark', side: 'none' });
    } else if (target === 'watermark:swapToRightStart') {
      events.push({ t: item.t, type: 'watermark.swap', phase: 'crossfade_R', side: 'right' });
    } else if (target === 'watermark:swapToLeftStart') {
      events.push({ t: item.t, type: 'watermark.swap', phase: 'crossfade_L', side: 'left' });
    } else if (target === 'hire:helper1' || target === 'hire:helper2') {
      events.push({ t: item.t, type: 'hire', who: target.endsWith('helper2') ? 'helper2' : 'helper1' });
    } else if (target === 'tool.upgrade:mower4') {
      events.push({
        t: item.t,
        type: 'tool.upgrade',
        actorIds: ['hero', 'helper1'],
        kind: 'mower4',
      });
    } else if (target === 'expansion:sinkAndCurtain') {
      events.push({ t: item.t, type: 'expansion.unlock' });
    } else if (
      target.startsWith('endcard:')
      || target === 'video:end'
      || target.startsWith('helper2:')
      || target === 'customer:yellowEnter'
    ) {
      events.push({ t: item.t, type: target, expect: expect ?? null });
    }
  }
  return events;
}

/** 把绝对件数拆成逐件 ±1，最后一件落在检查点那一拍上。 */
function placeSteps(samples) {
  const events = [];
  let tick = Math.round(samples[0].t * 60);
  let count = samples[0].n;
  const used = new Map();
  for (let i = 1; i < samples.length; i += 1) {
    const endTick = Math.round(samples[i].t * 60);
    const target = samples[i].n;
    const delta = target - count;
    const steps = Math.abs(delta);
    const sign = Math.sign(delta);
    if (steps > 0 && endTick > tick) {
      const span = endTick - tick;
      for (let k = 1; k <= steps; k += 1) {
        let at = tick + Math.round((span * k) / steps);
        if (at <= tick) at = tick + 1;
        if (at > endTick) at = endTick;
        while ((used.get(at) ?? 0) > 0 && at < endTick) at += 1;
        if (at > endTick) at = endTick;
        used.set(at, (used.get(at) ?? 0) + 1);
        events.push({ t: at / 60, delta: sign });
      }
    }
    count = target;
    tick = Math.max(tick, endTick);
  }
  return events;
}

function dedupeSamples(rows) {
  rows.sort((a, b) => a.t - b.t);
  const out = [];
  for (const row of rows) {
    const prev = out[out.length - 1];
    if (prev && Math.abs(prev.t - row.t) < 1e-6) prev.n = row.n;
    else out.push({ t: row.t, n: row.n });
  }
  return out;
}

function cashSamples(items) {
  const rows = [{ t: 0, n: 0 }];
  for (const item of items) {
    if (item.kind === 'hud') rows.push({ t: item.t, n: item.expect });
    else if (item.expect && typeof item.expect === 'object' && typeof item.expect.hud === 'number') {
      rows.push({ t: item.t, n: item.expect.hud });
    }
  }
  return dedupeSamples(rows);
}

function cashEvents(items, pads) {
  const steps = placeSteps(cashSamples(items));
  const budgets = pads.map((pad) => ({ pad, left: pad.cost }));
  const events = [];
  for (const step of steps) {
    if (step.delta > 0) {
      events.push({ t: step.t, type: 'stack.step', target: 'hero.cash', delta: 1 });
      continue;
    }
    const slot = budgets.find((item) => item.left > 0);
    if (!slot) {
      events.push({ t: step.t, type: 'stack.step', target: 'hero.cash', delta: -1 });
      continue;
    }
    slot.left -= 1;
    events.push({
      t: step.t,
      until: step.t,
      type: 'pad.pay',
      pad: slot.pad.id,
      actor: 'hero',
      count: 1,
      curve: 'linear',
    });
  }
  return events;
}

function withFlight(steps, target) {
  return steps.map((step) => {
    if (step.delta < 0) return { t: step.t, type: 'stack.step', target, delta: step.delta };
    const landTick = Math.round(step.t * 60);
    const launchTick = Math.max(0, landTick - 12);
    return {
      t: launchTick / 60,
      type: 'stack.step',
      target,
      delta: 1,
      flight: Math.max((landTick - launchTick) / 60 - 1e-4, 1 / 60),
      landTick,
    };
  });
}

function economyEvents(items) {
  const cp = byId(items);
  const pads = layout.pads ?? [];
  const hires = pads.filter((pad) => pad.icon === 'hire');
  const tool = pads.find((pad) => pad.icon === 'tool');
  const expand = pads.find((pad) => pad.icon === 'expand');
  const feed = (layout.zones ?? []).find((zone) => zone.kind === 'feed');
  const sales = filmedSales(customers);
  const trough = `${feed?.stationId ?? 'shed1'}.troughBales`;
  const bales = cp['S8-05'].expect;
  const palletFull = cp['S8-21'].expect.pallet1Full;
  const tower = [
    ...placeSteps([
      { t: 0, n: 0 },
      { t: 1.05, n: 0 },
      { t: cp['S8-05'].t, n: bales },
      { t: cp['S8-06'].t, n: cp['S8-06'].expect.heroBales },
      { t: cp['S8-07'].t, n: 0 },
      { t: 26.2, n: 0 },
      { t: cp['TW-H2'].t, n: cp['TW-H2'].expect },
      { t: 30.5, n: 0 },
      { t: 51.2, n: 0 },
      { t: cp['TW-H3'].t, n: cp['TW-H3'].expect },
      { t: 55.4, n: cp['TW-H3'].expect },
      { t: 56.2, n: 0 },
    ]).map((step) => ({ t: step.t, type: 'stack.step', target: 'hero.bale', delta: step.delta })),
    ...placeSteps([
      { t: 0, n: 0 },
      { t: 5.6, n: 0 },
      { t: cp['S8-07'].t, n: cp['S8-07'].expect },
    ]).map((step) => ({ t: step.t, type: 'stack.step', target: trough, delta: step.delta })),
    ...withFlight(placeSteps([
      { t: 0, n: 0 },
      { t: 8.2, n: 0 },
      { t: cp['TW-M1'].t, n: cp['TW-M1'].expect },
      { t: 12.2, n: 0 },
      { t: 31.2, n: 0 },
      { t: cp['TW-M2'].t, n: cp['TW-M2'].expect },
      { t: 35.2, n: 0 },
      { t: 59.4, n: 0 },
      { t: cp['TW-M3'].t, n: cp['TW-M3'].expect },
      { t: 65.5, n: 0 },
    ]), 'hero.milk'),
    ...withFlight(placeSteps([
      { t: 0, n: 0 },
      { t: 57.2, n: 0 },
      { t: cp['TW-H2M'].t, n: cp['TW-H2M'].expect },
      { t: cp['H2-02'].t, n: 0 },
    ]), 'helper2.milk'),
    ...placeSteps([
      { t: 0, n: 0 },
      { t: 20.6, n: 0 },
      { t: cp['S8-21'].t, n: palletFull },
    ]).map((step) => ({ t: step.t, type: 'stack.step', target: 'pallet1', delta: step.delta })),
  ];
  return [
    { t: 0, type: 'bgm', action: 'fadeIn', dur: 0.8, fromDb: -28.6, toDb: -19.9 },
    { t: 0, type: 'flow.hold' },
    {
      t: 0,
      type: 'stack.ceiling',
      target: 'counter:counter1:milk',
      // 原片柜台 2×2：12 秒约 20 瓶，35.5 秒约 28 瓶，卖过一轮后回到两层。
      samples: [
        { t: 0, n: 0 },
        { t: 9, n: 0 },
        { t: 12, n: 20 },
        { t: 18, n: 12 },
        { t: 32, n: 8 },
        { t: 35.5, n: 28 },
        { t: 44, n: 8 },
        { t: 72, n: 8 },
      ],
    },
    {
      t: 0,
      type: 'stack.ceiling',
      target: 'pool:pool1',
      // 牛奶先铺满冰池（4×3 躺倒），主角和帮手再从池边捞走。t=61 池子仍然是满的。
      samples: [
        { t: 0, n: 0 },
        { t: 7.6, n: 0 },
        { t: 8.4, n: 12 },
        { t: 66, n: 12 },
        { t: 72, n: 12 },
      ],
    },
    {
      t: 0,
      type: 'stack.ceiling',
      target: 'counter:counter1:cash',
      samples: [
        { t: 0, n: 0 },
        { t: 12.4, n: 0 },
        { t: 13.2, n: 4 },
        { t: 72, n: 8 },
      ],
    },
    { t: 0, type: 'counter.sales', sales },
    { t: 0.95, type: 'tool.upgrade', actorIds: ['hero'], kind: 'scythe3' },
    { t: cp['AR-08'].t, type: 'pad.spawn', pads: hires.map((pad) => pad.id) },
    { t: cp['S8-28'].t, type: 'flow.override', key: 'feed', arcHeight: 1.1 },
    { t: 74.2, type: 'bgm', action: 'fadeOut', dur: 1.4, fromDb: -19.9, toDb: -80 },
    { t: 77.2, type: 'audio:tail' },
    ...tower,
    ...cashEvents(items, [...hires, tool, expand].filter(Boolean)),
    { sales },
  ];
}

const items = checkpoints.items ?? [];
const economy = economyEvents(items);
const sales = economy.pop().sales;

const events = [...eventsFromCheckpoints(items), ...economy];

/** 检查点时刻落到模拟采样的那一拍上，避免四舍五入后事件晚一拍。 */
function snap(t) {
  return Math.round(t * 60) / 60;
}

for (const event of events) {
  if (typeof event.t === 'number') event.t = snap(event.t);
  if (typeof event.until === 'number') event.until = snap(event.until);
}
for (const sale of sales) sale.t = snap(sale.t);
function eventOrder(event) {
  if (event.type === 'stack.step' && event.delta > 0) return 0;
  if (event.type === 'pad.pay') return 1;
  if (event.type === 'stack.step') return 2;
  return 3;
}

events.sort((a, b) => a.t - b.t || eventOrder(a) - eventOrder(b));

export default {
  meta: {
    duration: checkpoints.duration ?? 77.667,
    fps: checkpoints.fps ?? 30,
    simHz: 60,
    seed: 4004,
    audioDuration: 77.78,
  },
  tracks: {
    camera: 'src/timeline/data/camera-track.json',
    hero: 'src/timeline/data/hero-track.json',
    helpers: 'src/timeline/data/helper-tracks.json',
    customers: 'src/timeline/data/customers.json',
  },
  options: { padQuirk: false },
  sales,
  events,
};
