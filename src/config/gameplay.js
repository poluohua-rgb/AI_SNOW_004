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
  /** 普通垫的钞票拱。扩建垫的高拱在 launchCashToPad 里单独加高。 */
  cashArcHeight: 0.85,
  /** 捡钞大约 30–45 张/秒。 */
  cashPickupRate: 37,
  /** 可玩模式默认售卖节奏。顾客表里有 serviceCadenceSec 时以表为准。 */
  saleInterval: 1.0,
  saleMilk: 4,
  salePay: 4,
  /** 每头牛吃一捆的间隔。 */
  eatInterval: 0.5,
  /** 100 垫大约 50–60 张/秒。20/25 垫按「张数 / 1 秒」付完。 */
  expandPayRate: 55,
  /** 解锁扩展区之后进入结算页的延迟。 */
  endcardDelay: 1.9,
  glowSec: 0.8,
  /** 栈板 4×2 占地，最多 4 层（32 捆）。原片满板是 4×2×4。 */
  palletNx: 4,
  palletNz: 2,
  palletLayers: 4,
  followHalfLife: 0.17,
  /**
   * 规格里的垫价格。运行时读 layout.pads，缺字段时才退回这里。
   * hire1=20，hire2=25，工具 20 付完显示 30，扩展 100。
   */
  hireCosts: Object.freeze({ hire1: 20, hire2: 25, tool: 20, toolNext: 30, expand: 100 }),
});
