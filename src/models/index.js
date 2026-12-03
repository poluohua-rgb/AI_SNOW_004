/**
 * 冻结汇总（WP00）。只从固定文件名导入，不要在这里写模型。
 * 换模型的工作包替换自己的文件，保持导出的函数名不变。
 *
 * 角色 WP03：createHero、createSlimCharacter、createTool、createFootRing
 * 动物 WP04：createCow、createChicken
 * 环境 WP05：buildTerrain、fencePostAsset、wheatTuftAsset、createCrate、createPallet、
 *           createTree、createRock、createCowshed、createCoop、createPool、createChute、createCounter
 * 物品 WP06：itemAsset、createArrow
 *
 * GALLERY 给 gallery.html 用。每项 build() 的返回值可能是 CharacterRig、
 * { root, update }、Object3D，或 { geometry, material }。画廊会分辨。
 */

import layout from '../../data/layout.json' with { type: 'json' };
import { createHero } from './characters/hero.js';
import { createSlimCharacter } from './characters/slim.js';
import { createTool } from './characters/tools.js';
import { createFootRing } from './characters/footRing.js';
import { poseFromAnim } from './characters/anim.js';
import { createCow } from './animals/cow.js';
import { createChicken } from './animals/chicken.js';
import { buildTerrain } from './env/terrain.js';
import { fencePostAsset, fencePoints } from './env/fence.js';
import { wheatTuftAsset } from './env/wheat.js';
import { createCrate, createPallet, createTree, createRock } from './env/props.js';
import { createCowshed } from './env/cowshed.js';
import { createCoop } from './env/coop.js';
import { createPool } from './env/pool.js';
import { createChute } from './env/chute.js';
import { createCounter } from './env/counter.js';
import { itemAsset } from './items/items.js';
import { createArrow } from './items/arrow.js';

export {
  createHero,
  createSlimCharacter,
  createTool,
  createFootRing,
  poseFromAnim,
  createCow,
  createChicken,
  buildTerrain,
  fencePostAsset,
  fencePoints,
  wheatTuftAsset,
  createCrate,
  createPallet,
  createTree,
  createRock,
  createCowshed,
  createCoop,
  createPool,
  createChute,
  createCounter,
  itemAsset,
  createArrow,
};

/** @type {{ id: string, wp: string, group: string, label: string, build: () => any }[]} */
export const GALLERY = [
  { id: 'hero', wp: 'WP03', group: 'characters', label: '主角 hero', build: () => createHero({ variant: 'hero' }) },
  { id: 'helper1', wp: 'WP03', group: 'characters', label: '帮手 helper1', build: () => createHero({ variant: 'helper1' }) },
  { id: 'helper2', wp: 'WP03', group: 'characters', label: '帮手 helper2', build: () => createSlimCharacter({ variant: 'helper2' }) },
  { id: 'customerCyan', wp: 'WP03', group: 'characters', label: '顾客青', build: () => createSlimCharacter({ variant: 'customerCyan' }) },
  { id: 'customerYellow', wp: 'WP03', group: 'characters', label: '顾客黄', build: () => createSlimCharacter({ variant: 'customerYellow' }) },
  { id: 'scythe3', wp: 'WP03', group: 'characters', label: '三刃镰刀', build: () => createTool('scythe3') },
  { id: 'mower4', wp: 'WP03', group: 'characters', label: '四刃割草器', build: () => createTool('mower4') },
  { id: 'footRing', wp: 'WP03', group: 'characters', label: '脚环', build: () => createFootRing() },
  { id: 'cow', wp: 'WP04', group: 'animals', label: '奶牛', build: () => createCow() },
  { id: 'chicken', wp: 'WP04', group: 'animals', label: '鸡', build: () => createChicken(0) },
  { id: 'terrain', wp: 'WP05', group: 'env', label: '地形', build: () => buildTerrain(layout) },
  { id: 'fencePost', wp: 'WP05', group: 'env', label: '栅栏桩', build: () => fencePostAsset() },
  { id: 'wheatTuft', wp: 'WP05', group: 'env', label: '麦丛', build: () => wheatTuftAsset() },
  { id: 'crate', wp: 'WP05', group: 'env', label: '木箱', build: () => createCrate() },
  { id: 'pallet', wp: 'WP05', group: 'env', label: '栈板', build: () => createPallet() },
  { id: 'tree', wp: 'WP05', group: 'env', label: '枯树', build: () => createTree(1) },
  { id: 'rock', wp: 'WP05', group: 'env', label: '岩石', build: () => createRock(2) },
  { id: 'cowshed', wp: 'WP05', group: 'env', label: '牛舍', build: () => createCowshed() },
  { id: 'coop', wp: 'WP05', group: 'env', label: '鸡舍', build: () => createCoop() },
  { id: 'pool', wp: 'WP05', group: 'env', label: '储奶池', build: () => createPool() },
  { id: 'chute', wp: 'WP05', group: 'env', label: '冰滑道', build: () => createChute() },
  { id: 'counter', wp: 'WP05', group: 'env', label: '售奶台', build: () => createCounter() },
  { id: 'bale', wp: 'WP06', group: 'items', label: '麦束', build: () => itemAsset('bale') },
  { id: 'milk', wp: 'WP06', group: 'items', label: '奶瓶', build: () => itemAsset('milk') },
  { id: 'cash', wp: 'WP06', group: 'items', label: '钞票', build: () => itemAsset('cash') },
  { id: 'arrow', wp: 'WP06', group: 'items', label: '引导箭头', build: () => createArrow() },
];
