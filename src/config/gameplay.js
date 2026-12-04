/**
 * OWNER: WP08。可玩模式的速率和产出比。
 * 升级垫的价格、工位和排队路径以 data/layout.json 为准，这里不写世界坐标。
 * 相机平差之后布局里的数字会整表替换，逻辑只读字段。
 */

export const GAMEPLAY = Object.freeze({
  /** 试玩奔跑速度，世界单位/秒。app.js 用它把摇杆换成世界速度。 */
  moveSpeed: 2.2,
  runPeriod: 0.6,
  /** 割麦时的移速比例。 */
  harvestSpeedScale: 0.65,
  scytheRps: 1.9,
  mowerRps: 2.4,
  /** 可玩模式：几株麦穗打成一捆，一捆麦产出几瓶奶。回放配额不读这两个数。 */
  cutsPerBale: 2,
  milkPerBale: 2,
  /** 麦苗从割断到长回的秒数。规格是 5–8 秒。 */
  regrowSec: 6.5,
  /** 单件飞行约 0.2 秒，发射间隔 0.03–0.05 秒。拱要看得出抛物线。 */
  flightDur: 0.2,
  launchGap: 0.04,
  arcHeight: 1.05,
  carryPickup: Object.freeze({ gap: 1 / 12, dur: 0.34, arc: 0.72 }),
  baleFeed: Object.freeze({ gap: 0.14, dur: 0.46, arc: 0.78 }),
  porterMilkCapacity: 12,
  hirePayment: Object.freeze({ dur: 0.44, arc: 0.9, settle: 0.12 }),
  toolPayment: Object.freeze({ gap: 0.07, dur: 0.48, arc: 0.95, settle: 0.48 }),
  /** 普通垫的钞票拱。扩建垫的高拱在 launchCashToPad 里单独加高。 */
  cashArcHeight: 0.85,
  /** 可玩模式默认售卖节奏。顾客表里有 serviceCadenceSec 时以表为准。 */
  saleInterval: 1.0,
  saleMilk: 4,
  salePay: 4,
  /** 每头牛吃一捆的间隔。 */
  eatInterval: 0.5,
  cowMeal: Object.freeze({ settle: 0.18, chew: 0.76, milkDelay: 0.18 }),
  /** 100 垫大约 50–60 张/秒。20/25 垫按「张数 / 1 秒」付完。 */
  expandPayRate: 55,
  glowSec: 0.8,
  /** 栈板 4×2 占地，最多 4 层（32 捆）。原片满板是 4×2×4。 */
  palletNx: 4,
  palletNz: 2,
  palletLayers: 4,
  playPalletLayers: 8,
  followHalfLife: 0.17,
  /**
   * 规格里的垫价格。运行时读 layout.pads，缺字段时才退回这里。
   * hire1=20，hire2=25，工具 20 付完显示 30，扩展 100。
   */
  hireCosts: Object.freeze({ hire1: 20, hire2: 25, tool: 20, toolNext: 30, expand: 100 }),
});
