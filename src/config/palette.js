/**
 * 冻结色板（WP00）。spec 里出现过的每一个 #RRGGBB 都在 HEX 里。
 * 架构 §3.4 / §6 补充的挂点色（皮肤、描边、刃、shadeTint）放在后面，键名不与 spec 重复。
 *
 * 用法：
 *   import { HEX, SHADE_TINT } from './config/palette.js';
 *   toonMaterial({ color: HEX.coat, shadeTint: SHADE_TINT.default });
 *
 * shadeTint 是暗面/亮面的字节比（约），不是另一个 hex。
 * 卡通公式：albedo * mix(shadeTint, 1, ramp(N·L) * shadow)。
 */

/** @type {Readonly<Record<string, string>>} */
export const HEX = Object.freeze({
  arrowSide: '#00B8D4',
  arrowFace: '#01FDFE',
  activeGreen: '#05ED74',
  ctaText: '#0645AC',
  cashFace: '#0CCC0D',
  milkCap: '#0DBEE6',
  coat: '#0F86CC',
  arrowOutline: '#111820',
  badgeGlow: '#1A7EC8',
  cyanCloth: '#1AD1E7',
  logoBlue: '#1D7BD8',
  ctaEdge: '#1D95FE',
  cowBase: '#202026',
  check: '#22D436',
  hudCash: '#23C914',
  milkBand: '#2482D2',
  milkCrate: '#2990D9',
  bubbleOutline: '#2A2421',
  ctaFace: '#3EC8FF',
  hudHighlight: '#3FD029',
  cashHighlight: '#49F03A',
  iceEdge: '#4EB8F5',
  logoSnowflake: '#64B5F6',
  pillarIce: '#64C8FF',
  disclaimerShadow: '#666666',
  pillarCyan: '#6BE6FF',
  hudCapsule: '#6E5846',
  baleRope: '#7A5310',
  troughShadow: '#7DA3C7',
  padFace: '#7F5F45',
  curtainIce: '#88DDFF',
  strap: '#8A5435',
  rockShade: '#8A857F',
  cashBand: '#8BF782',
  glove: '#8C5E42',
  fenceShade: '#8D4E1E',
  palletSeam: '#8F5100',
  trailViolet: '#9078A1',
  footRing: '#94DEE7',
  register: '#B1B4AE',
  laurel: '#9EE2FF',
  fieldSoil: '#9F623F',
  yardMudShade: '#A6764E',
  trough: '#A8C9E8',
  treeTrunk: '#AC6445',
  crateInset: '#B06B2E',
  poolFrameShade: '#B28154',
  rockLit: '#C6BFB8',
  coopTrough: '#B6D4EA',
  cowshedWood: '#AF7845',
  trailCyan: '#B8F2FF',
  coopWood: '#BD8854',
  fenceLit: '#BF7030',
  poolFloor: '#C0DAE9',
  chuteLip: '#D6E9F5',
  path: '#C1AFA8',
  crateFrame: '#C57C3D',
  counterWood: '#C88F5C',
  snowShade: '#C9D3E0',
  baleShade: '#CC9A0A',
  crateBrace: '#CE8847',
  chickenTail: '#D0571C',
  yardMudLit: '#D39D6E',
  wheatRoot: '#C98612',
  poolFrame: '#D1A87C',
  pallet: '#DA8200',
  cowNose: '#DFA8BE',
  cowSpot: '#E1E2EC',
  snowLit: '#E2E6EE',
  chickenHead: '#E87421',
  fur: '#E9E0E5',
  milkBody: '#ECEBF4',
  fenceSnow: '#EEF2F8',
  gloveCuff: '#EFECE8',
  chickenBelly: '#F0B66D',
  branchSnow: '#F0F4FA',
  iceHighlight: '#F2FAFF',
  disclaimer: '#F5F7FA',
  chaff: '#F8D424',
  wheatMid: '#FAD62A',
  logoGold: '#FBD95E',
  chaffLite: '#FFE566',
  pillarGold: '#FFF078',
  wheatFrost: '#FFF4D0',
  white: '#FFFFFF',
  // spec 原值：以下键已按回放帧实测改过（t56.00 牛鼻、t30 / t38 支付垫、t30 岩石、t56 牛棚木），原值留在这里备查。
  specCowNose: '#DDB7C6',
  specRegister: '#9BA2AA',
  specRockLit: '#B3ADA6',
  specCowshedWood: '#B87E48',

  // —— 架构补充，spec 正文表格里没有独立写出 ——
  coatShade: '#0B6EAA',
  shoulderWeave: '#EFE6D2',
  skin: '#F3D9C8',
  brow: '#3B2A22',
  strapShade: '#6E4128',
  patch: '#E8D7A8',
  heroGloves: '#6A5B51',
  boots: '#493D37',
  footRingGlow: '#CFF6FA',
  scarf: '#F2C230',
  knitBrim: '#F2F2F2',
  slimPants: '#6B6E75',
  slimGloves: '#6A4630',
  hood: '#2B2E35',
  hoodPants: '#33363D',
  collarFur: '#EDEDED',
  customerBoots: '#4A3426',
  yellowJacket: '#F4C51E',
  yellowJacketShade: '#C99A12',
  nostril: '#5A3A44',
  horn: '#E8DCC0',
  hoof: '#2A2A30',
  beak: '#F6C21B',
  claw: '#8A7A6A',
  comb: '#D8262B',
  scythePole: '#3A8FC9',
  scytheBlade: '#BFD3E6',
  scytheEdge: '#EAF4FF',
  scytheHub: '#2B3440',
  mowerPole: '#3D4A5C',
  mowerHub: '#1C1F24',
  mowerBlade: '#4A5260',
  mowerEdge: '#B8C8DC',
  keyRed: '#E53935',
  keyYellow: '#FDD835',
  keyGreen: '#43A047',
  outlineProp: '#2A1E18',
  outlineActor: '#1A1A22',
});

/** 暗面 tint，按材质选择。长度 3 的线性混合系数。 */
export const SHADE_TINT = Object.freeze({
  yardMud: Object.freeze([0.79, 0.75, 0.71]),
  snow: Object.freeze([0.89, 0.92, 0.94]),
  fenceWood: Object.freeze([0.74, 0.70, 0.63]),
  rock: Object.freeze([0.77, 0.77, 0.77]),
  wheat: Object.freeze([0.86, 0.8, 0.66]),
  default: Object.freeze([0.78, 0.80, 0.86]),
});

/**
 * 地面接收投影时的暗面字节比（全影 / 同一块地的亮面），回放帧逐种地面实测：
 * 泥地 #8B5D3F / #D6A171（t00 主角整块影子均值，影心 #7B5139），雪地 #B9CBD9 / #E2E6EE（t13 枯树干影），
 * 冰面 #72A6C4 / #C0DAE9（t08.5 池边栅栏桩影心），雪路 #756D6B / #C0AFA8（t61 顾客影）。
 * 地面是平的，暗面只来自投影，所以这就是投影颜色。
 */
export const SHADOW_TINT = Object.freeze({
  mud: Object.freeze([0.66, 0.58, 0.545]),
  snow: Object.freeze([0.818, 0.882, 0.912]),
  ice: Object.freeze([0.6, 0.765, 0.84]),
  path: Object.freeze([0.61, 0.62, 0.64]),
});

/** @param {string} hex '#RRGGBB' */
export function hexToInt(hex) {
  return Number.parseInt(hex.slice(1), 16);
}
