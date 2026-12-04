/**
 * 冻结接口（WP00）。其他工作包只读这些名字，不要改本文件。
 * 需要新增事件或字段时，回报协调者，不要私下加。
 *
 * 用法：
 *   import { Events, ITEM_TYPES } from './contracts.js';
 *   bus.emit(Events.ITEM_LAUNCH, { itemId, type, fromStack, to, context: 'pickup', t });
 *
 * @typedef {'bale'|'milk'|'cash'} ItemType
 * @typedef {'hero'|'helper1'|'helper2'|'customer'} ActorKind
 * @typedef {'stout'|'slim'} BodyKind
 * @typedef {'hero'|'helper1'|'helper2'|'customerCyan'|'customerYellow'} ActorVariant
 * @typedef {'none'|'scythe3'|'mower4'} ToolKind
 * @typedef {'idle'|'run'|'harvest'|'serve'|'walk'} AnimMode
 * @typedef {'scripted'|'input'|'ai'} ControllerKind
 * @typedef {'pickup'|'feed'|'unload'|'sale'|'pay'} FlowContext
 * @typedef {'feed'|'milkPickup'|'sellStand'|'cashPickup'|'pallet'|'pad'} ZoneKind
 * @typedef {'hire'|'tool'|'expand'} PadIcon
 * @typedef {'hidden'|'spawning'|'idle'|'paying'|'done'} PadState
 * @typedef {'queue'|'atCounter'|'served'|'leaving'} CustomerState
 * @typedef {'want'|'done'|null} BubbleState
 * @typedef {'replay'|'play'|'capture'} AppMode
 */

/** @type {readonly ['bale','milk','cash']} */
export const ITEM_TYPES = Object.freeze(['bale', 'milk', 'cash']);

/** @type {readonly ['hero','helper1','helper2','customer']} */
export const ACTOR_KINDS = Object.freeze(['hero', 'helper1', 'helper2', 'customer']);

/** @type {readonly ['hero','helper1','helper2','customerCyan','customerYellow']} */
export const ACTOR_VARIANTS = Object.freeze([
  'hero', 'helper1', 'helper2', 'customerCyan', 'customerYellow',
]);

/** @type {readonly ['none','scythe3','mower4']} */
export const TOOL_KINDS = Object.freeze(['none', 'scythe3', 'mower4']);

/** @type {readonly ['idle','run','harvest','serve','walk']} */
export const ANIM_MODES = Object.freeze(['idle', 'run', 'harvest', 'serve', 'walk']);

/**
 * EventBus 事件名。载荷字段见架构 §4.4。
 * 视图、音频、界面只订阅，不反向写 sim。
 */
export const Events = Object.freeze({
  ITEM_LAUNCH: 'item:launch',
  ITEM_LAND: 'item:land',
  WHEAT_CUT: 'wheat:cut',
  BALE_SPAWN: 'bale:spawn',
  ZONE_ENTER: 'zone:enter',
  ZONE_EXIT: 'zone:exit',
  ZONE_ACTIVE: 'zone:active',
  SALE: 'sale',
  PAD_SPAWN: 'pad:spawn',
  PAD_PAY_TICK: 'pad:payTick',
  PAD_PAY_LAND: 'pad:payLand',
  PAD_COMPLETE: 'pad:complete',
  PAD_RELABEL: 'pad:relabel',
  HIRE: 'hire',
  TOOL_UPGRADE: 'tool:upgrade',
  VFX_PILLAR: 'vfx:pillar',
  EXPANSION_UNLOCK: 'expansion:unlock',
  GUIDE_TARGET: 'guide:target',
  WATERMARK_SIDE: 'watermark:side',
  ENDCARD_START: 'endcard:start',
  ENDCARD_SWIPE: 'endcard:swipe',
  ENDCARD_TOUCH: 'endcard:touch',
  AUDIO_BGM: 'audio:bgm',
});

/**
 * @typedef {Object} AnimState
 * @property {AnimMode} mode
 * @property {number} phase 0..1，一个跑步周期
 * @property {number} speed 世界单位/秒
 * @property {boolean} [carrying]
 * @property {number} [toolSpin] 弧度，由 sim 写入
 */

/**
 * @typedef {Object} Actor
 * @property {string} id
 * @property {ActorKind} kind
 * @property {BodyKind} body
 * @property {ActorVariant} variant
 * @property {[number, number]} pos 地面 [x, z]
 * @property {[number, number]} vel
 * @property {number} facing 弧度。前向 = (sin θ, 0, cos θ)，局部 +Z 为前
 * @property {ToolKind} tool
 * @property {boolean} toolDeployed
 * @property {number} toolSpin
 * @property {{ bale?: string, milk?: string, cash?: string }} stacks
 * @property {AnimState} anim
 * @property {number} glow 0..1，诞生后的青色余晖
 * @property {ControllerKind} controller
 * @property {'collect'|'deliver'|'serve'} [porterTask]
 * @property {number} [porterUnloadUntil]
 * @property {number} [carrySequence]
 * @property {number} [lastWheatCutT]
 */

/**
 * @typedef {Object} StackLayoutColumn
 * @property {'column'} kind
 * @property {number} dy
 * @typedef {Object} StackLayoutColumns
 * @property {'columns'} kind
 * @property {number} cols
 * @property {number} dx
 * @property {number} dy
 * @typedef {Object} StackLayoutGrid
 * @property {'grid'} kind
 * @property {number} nx
 * @property {number} nz
 * @property {number} dx
 * @property {number} dz
 * @property {number} dy
 * @typedef {Object} StackLayoutRow
 * @property {'row'} kind
 * @property {number} n
 * @property {number} dx
 */

/**
 * @typedef {Object} Stack
 * @property {string} id
 * @property {ItemType} type
 * @property {{ kind: 'actor', actorId: string, offset: [number, number, number] }
 *   | { kind: 'world', pos: [number, number, number], rotY: number, offsetY?: number }} anchor
 * @property {StackLayoutColumn|StackLayoutColumns|StackLayoutGrid|StackLayoutRow} layout
 * @property {string[]} items
 * @property {number} reserved 已预订、尚在飞行的落点数
 * @property {{ k: number, damping: number, lag: number[] }} sway
 * @property {number} [carryAt] 同类物品首次上背的时间
 * @property {number} [carryOrder] 同时落地时的先后顺序
 */

/**
 * @typedef {Object} Flight
 * @property {[number, number, number]} p0
 * @property {[number, number, number]} p1
 * @property {[number, number, number]} p2
 * @property {number} t0
 * @property {number} dur
 * @property {string} toStackId
 * @property {number} toSlot
 * @property {boolean} [animatedPayment]
 * @property {string} [padId]
 * @property {string} [actorId]
 */

/**
 * @typedef {Object} Item
 * @property {string} id
 * @property {ItemType} type
 * @property {'stacked'|'flying'|'loose'|'consumed'} state
 * @property {string} [stackId]
 * @property {number} [slot]
 * @property {[number, number, number]} pos
 * @property {number} rotY
 * @property {Flight} [flight]
 * @property {string} [cowMealKey]
 */

/**
 * 二次贝塞尔控制点：p1 = 中点，但 y = max(p0.y, p2.y) + arcHeight。
 * 见 src/sim/transfers.js 的 flightControl。
 *
 * @typedef {Object} Flow
 * @property {string} id
 * @property {ItemType} type
 * @property {string} from  StackId 或 'spawn'
 * @property {string} to    StackId、PadId 或 'consume:<id>'
 * @property {number} count
 * @property {number} remaining
 * @property {number} duration
 * @property {'linear'|'easeIn'|'easeInOut'} curve
 * @property {number} flightDur
 * @property {number} arcHeight
 * @property {number} t0
 * @property {number} emitted
 */

/**
 * @typedef {Object} Zone
 * @property {string} id
 * @property {ZoneKind} kind
 * @property {{ kind: 'rect', center: [number, number], size: [number, number], rotY: number }
 *   | { kind: 'circle', center: [number, number], r: number }} shape
 * @property {string[]} occupants
 * @property {boolean} active
 * @property {string} [stationId]
 */

/**
 * @typedef {Object} Pad
 * @property {string} id
 * @property {PadIcon} icon
 * @property {number} cost
 * @property {number} paid
 * @property {number} [nextCost]
 * @property {PadState} state
 * @property {number} spawnT
 * @property {number} display
 */

/**
 * @typedef {Object} WheatField
 * @property {string} id
 * @property {[number, number]} origin
 * @property {number} nx
 * @property {number} nz
 * @property {number} step
 * @property {Uint8Array} polygonMask
 * @property {Float32Array} growth 0..1
 * @property {Float32Array} cutT
 * @property {Float32Array} jitter
 */

/**
 * @typedef {Object} Customer
 * @property {string} actorId
 * @property {CustomerState} state
 * @property {BubbleState} bubble
 * @property {number} queueIndex
 */

/**
 * 角色 builder 的返回值。原点在双脚中心，面向局部 +Z。
 * update(anim, t) 必须是纯函数：相同参数得到相同姿态，禁止累积。
 *
 * @typedef {Object} CharacterRig
 * @property {import('three').Object3D} root
 * @property {number} height stout 1.00，slim 0.85
 * @property {import('three').Object3D} handAnchor 与 units.js BODY.*.handAnchor 一致
 * @property {(kind: ToolKind) => void} setTool
 * @property {(v: number) => void} setGlow
 * @property {(anim: AnimState, t: number) => void} update
 */

/**
 * window.__replica，capture 与比对脚本使用。由 src/app.js 安装。
 *
 * @typedef {Object} ReplicaApi
 * @property {() => Promise<void>} ready 字体、贴图、轨迹就绪且首帧已画
 * @property {(t: number) => Promise<void>} seek 确定性跳转并渲染
 * @property {(n: number) => Promise<void>} stepFrames 按 1/30s（2 tick）推进 n 帧并逐帧渲染
 * @property {() => object} state HUD、堆件数、垫状态、world.hash()
 * @property {() => Promise<ArrayBuffer>} renderAudioWav 整段 77.78s。WP11 替换为真实合成
 */
export {};
