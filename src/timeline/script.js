/**
 * OWNER: WP12。架构 §5.4 的事件表。
 * 时刻和 HUD 序列跟 checkpoints.json，售出跟 customers.json，
 * 垫的 id 和价格跟 layout.json。这里不写世界坐标：相机平差会整表改坐标。
 */

import { GAMEPLAY } from '../config/gameplay.js';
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
  const carries = [];
  for (const item of items) {
    const expect = item.expect;
    if (item.kind === 'hud') {
      carries.push({ t: item.t, cash: expect });
    } else if (expect && typeof expect === 'object' && typeof expect.hud === 'number') {
      carries.push({ t: item.t, cash: expect.hud });
    }
    if (item.kind === 'count') {
      events.push({ t: item.t, type: 'count.lock', target: item.target, value: expect });
    }
    const patch = visualPatch(expect);
    if (patch && (item.kind === 'state' || item.kind === 'event')) {
      events.push({ t: item.t, type: 'beat', patch });
    }
    if (expect && typeof expect === 'object' && typeof expect.heroBales === 'number') {
      events.push({ t: item.t, type: 'count.lock', target: 'hero.bale', value: expect.heroBales });
    }
    if (expect && typeof expect === 'object' && typeof expect.pallet1Full === 'number') {
      events.push({ t: item.t, type: 'count.lock', target: 'pallet1', value: expect.pallet1Full });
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
  carries.sort((a, b) => a.t - b.t);
  let lastT = -1;
  for (const row of carries) {
    if (Math.abs(row.t - lastT) < 1e-9) {
      events[events.length - 1] = { t: row.t, type: 'carry', actor: 'hero', cash: row.cash };
    } else {
      events.push({ t: row.t, type: 'carry', actor: 'hero', cash: row.cash });
      lastT = row.t;
    }
  }
  return events;
}

function economyEvents(items) {
  const cp = byId(items);
  const pads = layout.pads ?? [];
  const hires = pads.filter((pad) => pad.icon === 'hire');
  const tool = pads.find((pad) => pad.icon === 'tool');
  const expand = pads.find((pad) => pad.icon === 'expand');
  const feed = (layout.zones ?? []).find((zone) => zone.kind === 'feed');
  const firstBatch = Math.round((expand?.cost ?? 100) * 0.75);
  const lastBatch = 1;
  const midBatch = (expand?.cost ?? 100) - firstBatch - lastBatch;
  const landTick = Math.round(cp['S8-07'].t * 60);
  const flightTicks = Math.ceil(GAMEPLAY.flightDur * 60 - 1e-9);
  const pourT = (landTick - flightTicks) / 60;
  const sales = filmedSales(customers);
  return [
    { t: 0, type: 'bgm', action: 'fadeIn', dur: 0.8, fromDb: -28.6, toDb: -19.9 },
    { t: 0, type: 'counter.sales', sales },
    { t: 0.95, type: 'tool.upgrade', actorIds: ['hero'], kind: 'scythe3' },
    { t: 1, until: 4.15, type: 'harvest.quota', actor: 'hero', bales: cp['S8-05'].expect },
    {
      t: pourT,
      type: 'flow.batch',
      kind: 'feed',
      station: feed?.stationId,
      count: cp['S8-07'].expect,
    },
    { t: 6, until: 9.2, type: 'production.quota', milk: cp['TW-M1'].expect },
    { t: cp['AR-08'].t, type: 'pad.spawn', pads: hires.map((pad) => pad.id) },
    {
      t: 19.1,
      until: cp['HUD-05'].t,
      type: 'pad.pay',
      pad: hires[0]?.id,
      actor: 'hero',
      count: hires[0]?.cost,
      curve: 'easeInOut',
      fund: true,
    },
    { t: 20.6, until: 26, type: 'harvest.quota', actor: 'helper1', bales: cp['S8-21'].expect.pallet1Full },
    { t: 30, until: 33.2, type: 'production.quota', milk: cp['TW-M2'].expect },
    {
      t: 40.05,
      until: cp['HUD-10'].t,
      type: 'pad.pay',
      pad: hires[1]?.id,
      actor: 'hero',
      count: hires[1]?.cost,
      curve: 'easeInOut',
      fund: true,
    },
    {
      t: 44.5,
      until: cp['HUD-13'].t,
      type: 'pad.pay',
      pad: tool?.id,
      actor: 'hero',
      count: tool?.cost,
      curve: 'easeInOut',
      fund: true,
    },
    { t: 46.5, until: 54, type: 'harvest.quota', actor: 'hero', bales: cp['TW-H3'].expect },
    { t: cp['S8-28'].t, type: 'flow.override', key: 'feed', arcHeight: 1.1 },
    { t: 56.8, until: 58.6, type: 'production.quota', milk: cp['TW-H2M'].expect },
    { t: 59.2, until: 61.6, type: 'production.quota', milk: cp['TW-M3'].expect },
    {
      t: 66.4,
      until: cp['HUD-18'].t,
      type: 'pad.pay',
      pad: expand?.id,
      actor: 'hero',
      count: firstBatch,
      curve: 'easeInOut',
      fund: true,
    },
    {
      t: 69.5,
      until: cp['HUD-21'].t,
      type: 'pad.pay',
      pad: expand?.id,
      actor: 'hero',
      count: midBatch,
      curve: 'easeInOut',
      fund: true,
    },
    {
      t: cp['EXP-01'].t,
      until: cp['EXP-01'].t,
      type: 'pad.pay',
      pad: expand?.id,
      actor: 'hero',
      count: lastBatch,
      curve: 'linear',
      fund: true,
    },
    { t: 74.2, type: 'bgm', action: 'fadeOut', dur: 1.4, fromDb: -19.9, toDb: -80 },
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
events.sort((a, b) => a.t - b.t || String(a.type).localeCompare(String(b.type)));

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
