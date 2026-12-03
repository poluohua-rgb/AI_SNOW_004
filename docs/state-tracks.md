# `src/timeline/data/state-tracks.json` 字段说明

`src/timeline/data/state-tracks.json` 是从原视频 `AI_SNOW_004_c2c3.mp4`（`30 fps`，`0.00s`–`72.20s`，`f=0..2166`）逐帧实测并经守恒核对得到的**回放唯一真值状态轨道**。旨在直接驱动回放数量、队列、货堆、冰池、食槽、升级垫、HUD 与引导箭头，避免规则近似引入回归。

---

## 1. 顶层字段

| 字段 | 类型 | 说明 |
|---|---|---|
| `schemaVersion` | `string` | 结构版本号（当前 `"1.0.0"`） |
| `sourceVideo` | `string` | 原片文件名（`"AI_SNOW_004_c2c3.mp4"`） |
| `fps` | `number` | 帧率，固定 `30`；时间与帧号换算 `t = round(frame / 30, 3)` |
| `durationSec` | `number` | 覆盖时长 `72.2`（游戏段至结算虚化前） |
| `endFrame` | `number` | 末帧号 `2166` |
| `snapshotIntervalSec` | `number` | 固定快照步长 `0.5`（含末帧 `72.20s` 共 146 帧） |
| `counts` | `object` | 统计汇总（`totalEvents`, `hudEvents`, `stateEvents`, `totalSnapshots`, `discrepanciesCount`, `uncertainCount`） |
| `disputedFacts` | `array` | 对两轮评审分歧事实的原片逐帧定案与证据路径 |
| `discrepanciesVsExisting` | `array` | 与现有 `checkpoints.json` / `customers.json` / `helper-tracks.json` 的全部差异清单 |
| `uncertainQuantities` | `array` | 塔顶出画或离屏时段中无法直接数全的量，标明可见件数、推算总数与置信度 |
| `events` | `array` | 按 `frame` 升序排列的稠密事件流（419 条，精确到 30 fps 单帧） |
| `snapshots` | `array` | 每 `0.50s`（及 `72.20s`）全量状态快照（146 条），便于校验器逐行比对 |

---

## 2. 事件对象（`events[]`）

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | `string` | 唯一事件号 `EV-0001`..`EV-0419` |
| `frame` | `number` | 0 起始帧号（`0..2166`） |
| `t` | `number` | 时间戳（秒，`frame / 30` 保留 3 位小数） |
| `quantity` | `string` | 被更新的量 ID（见下表） |
| `prevValue` | `any` | 变化前的值（初始化为 `null`） |
| `newValue` | `any` | 变化后的新值 |
| `delta` | `number \| null` | 数值型增量（非数值事件为 `null`） |
| `from` | `string \| null` | 物品/数值来源节点（如 `wheatField`、`pools.pool1`、`cashPad1`、`hero.carry`） |
| `to` | `string \| null` | 物品/数值去向节点（如 `hero.carry`、`troughs.shed1`、`counters.counter1`、`pads.expand`） |
| `flyStartFrame` | `number \| null` | 物品/钞票抛物线起飞帧号 |
| `landFrame` | `number \| null` | 物品/钞票落地或状态生效帧号 |
| `evidenceFrame` | `number` | 用于核实该事件的原片实证帧号 |
| `confidence` | `"exact" \| "high" \| "medium" \| "low"` | 测量置信度（`exact` = 放大逐件/单帧直接读出；`high` = 误差 ±1–2；`medium`/`low` = 塔顶出画或离屏推算） |
| `note` | `string` | 人类可读说明与特殊机制标注 |

### 常用 `quantity` ID 列表

- `hud.cash`：左上角现金 HUD 数值（涵盖全部 256 次 30 fps 单帧跳变；总收集 `165` == 总花费 `165`）
- `hero.carry.wheat` / `hero.carry.milk` / `hero.carry.cash`：主角背负件数
- `hero.mowerDeployed` / `helper1.mowerDeployed`：四叶旋转割草器是否展开
- `helper1.spawned` / `helper2.spawned` / `helper2.mode` / `helper2.carry.milk`：助手状态与背负
- `troughs.shed1`：牛棚双食槽干草总捆数
- `pools.pool1.milk` / `pools.pool1.chuteActive`：一区冰奶池存量与滑道产奶开关
- `counters.counter1.milk`：一区柜台奶瓶数（2×2 排列）
- `cashPads.cashPad1`：一区地面钞票格总数（2×2 四格）
- `pallets.pallet1.wheat`：一区麦捆栈板件数（4×2 排列，最高叠至 4 层 = 32 捆）
- `pads.{hire1|hire2|tool|expand}.state` / `displayNumber`：升级/解锁垫状态与屏幕显示数字（含 `expand` 第 1 批 `100→75` 原片显示特性）
- `guideArrow`：青色引导箭头指向（`fieldEntrance` / `feed1` / `pool1` / `sell1` / `cash1` / `hire1` / `none`）
- `zone2.unlocked` / `zone2.coopUnlocked` / `zone2.chickensCount`：区域二与鸡舍解锁状态
- `customers.queue2.visibleCount` / `waiting`：二区黄衣顾客入场与等待状态
- `endcard.blurStarted`：结算页背景起糊帧（`f=2163`, `72.100s`）

---

## 3. 快照对象（`snapshots[]`）

每条快照对应 `t = 0.00, 0.50, ..., 72.00, 72.20`（共 146 行），包含以下子树：

| 子树 | 核心字段 |
|---|---|
| `hud` | `cash`（与 `hero.carryCount` 在携钞时段严格相等） |
| `hero` | `carryType`（`none\|wheat\|milk\|cash`）、`carryCount`、`carryCols`（麦/钞 `1`，奶 `2`）、`visibleCount`、`clippedTop`、`confidence`、`tool`（`scythe3\|mower4`）、`mowerDeployed` |
| `helper1` | `spawned`、`carryType`（始终 `none`，割后直接抛向 `pallet1`）、`carryCount`、`tool`、`mowerDeployed` |
| `helper2` | `spawned`、`carryType`、`carryCount`、`carryCols`、`mode`（`unspawned\|spawn\|sell\|idle\|run_to_pool1\|collect\|run_to_counter1\|unload`） |
| `troughs` | `shed1Left`、`shed1Right`、`shed1Total`（恒等 `left + right`）、`coop2Total` |
| `pools.pool1 / pool2` | `count`、`layout`（`scattered_horizontal\|empty`）、`chuteActive`、`unlocked`、`confidence` |
| `counters.counter1 / counter2` | `count`、`layout`（`2x2\|empty`）、`layers`、`clippedTop`、`unlocked`、`confidence` |
| `cashPads.cashPad1 / cashPad2` | `total`、`slots`（长度 4 数组，恒等 `sum(slots) == total`）、`layers`、`unlocked`、`confidence` |
| `pallets.pallet1 / pallet2` | `count`、`layout`（`4x2\|empty`）、`layers`、`unlocked`、`confidence` |
| `customers.queue1 / queue2` | `visibleCount`、`waiting`、`buying`、`leaving`、`activeBubble` |
| `pads.{hire1\|hire2\|tool\|expand}` | `state`、`displayNumber`、`paid`、`cost`、`progress` |
| `guideArrow` | `visible`、`target` |
| `wheatField` | `cutRatio`（0–1）、`regrowing`、`cutRegions` |
| `zone2` | `unlocked`、`coopUnlocked`、`chickensCount` |

---

## 4. 守恒与回放接入要点

1. **现金严格守恒**：全片累计拾取 `165`（`20 + 29 + 16 + 75 + 25`）== 累计支付 `165`（`hire1 20 + hire2 25 + tool 20 + expand 100`）；任意携钞帧满足 `hero.carryCount === hud.cash`。
2. **一区收割与产奶守恒**：Wave 1 精确满足 `16 麦捆 -> 16 槽草 -> 32 奶瓶 (1:2)`；Wave 2 满足 `22 麦捆 (13 割 + 9 栈板) -> ~46 奶瓶`。
3. **顾客多箱订单**：第 2、3 轮存在 **2 箱（8 瓶奶 -> 8 叠钞）** 订单（如 Sale #8 `f1090`、Sale #10 `f1150`、Sale #12 `f1252`），不可写死为每单 4 叠。
4. **`expand(100)` 原片显示特性**：第 1 批（75 叠）期间绿条走 `0% -> 75%`，垫上数字实测走 `100 -> 94 -> 91 -> 88 -> 85 -> 81 -> 78 -> 75`；第 2 批（25 叠）期间绿条走 `75% -> 100%`，数字走 `75 -> 43 -> 0`。
5. **校验器用法**：回放引擎在任意采样时刻 `t` 可直接对 `events` 顺序消费，并用 `snapshots`（每 0.5s 一行）做断言比对；对 `confidence` 为 `medium`/`low` 或 `clippedTop: true` 的区间，建议放宽至 `visibleCount` 下界校验。

## 5. 队首气泡与排队人数（原片复核，2026-12）

气泡名 `milk4_crate_x1` 是一箱奶瓶、数字 **1**。快照每 0.5 秒一行，取不晚于该时刻的最近一行。`visibleCount` 是队列里的人数，不是这一帧画进画面的人数；队伍走出画面时不改人数。

**首个气泡。** f132（4.40s）、f138（4.60s）画面底部没有订单气泡。f144（4.80s）气泡从底边进入，图标是一箱奶瓶，数字是 1。0.5 秒网格上，f135（t=4.5）仍是 `none`，f150（t=5.0）起改为 `milk4_crate_x1`，一直保持到 t=12.0。比 f144 晚 6 帧，是网格能取到的最近一行。

**5 人还是 6 人。** 开场队伍是 6 人，不改成 5。

- t=8.5（f255）：画面里量到 5 件青夹克，中心大约 (483,1016)、(413,1068)、(342,1123)、(270,1179)、(196,1235)，沿左下间距约 55px。下一格会落在 y≈1290，出了 1280 的底边。看起来像 5 人，是队尾被底边裁掉。
- t=10（f300）：6 件夹克都进了画面，队尾在左缘（x≈12）只露出半个身子。

**各时刻。** 截图在 `internal/compare/review-c/fixes/queue/`。

| t | 画面里数到的人 | 轨迹 `visibleCount` | 气泡 |
|---|---|---|---|
| 8.5 | 5 个全身，队尾在底边外 | 6 | 一箱奶、数字 1 |
| 10 | 6，队尾贴左缘 | 6 | 同上 |
| 12.5 | 队首绿勾，队伍向左出画，画面里不到 5 | 5（4 等 + 1 离） | `checkmark` |
| 14.5 | 同样向左出画 | 5（4 等 + 1 离） | `checkmark` |
| 20 | 镜头在院子，队伍不在画面 | 5 | `none` |
| 30 | 底边看得到队首气泡和一两个人，其余在底边外 | 5 | 一箱奶、数字 1 |
| 34.5 | 左下 4 个左右，队首靠近柜台 | 5 | 同上 |
| 38 | 4 到 5 个，左侧有人被裁 | 5 | 同上 |
| 44 | 镜头在钞票上，队伍不在画面 | 5 | 同上 |
| 56 | 队伍几乎都在画面外，底边有气泡 | 5 | 同上 |
| 61 | 柜台前一排，左下角还有半个人；宽松计数会把主角蓝外套算进去 | 5 | 同上 |
| 66 | 柜台前 1 人，队伍向左出画 | 5 | 同上 |

**按原片改过的气泡行。** 18.5–27.0 镜头不在柜台，保持 `none`。27.5（f825）气泡回到画面底边，33.5 仍在，所以 27.5–33.5 改为 `milk4_crate_x1`（34.0 原本就是）。44.5–54.5 镜头离开柜台，保持 `none`。55.0 气泡已经在画面里（54.5 还看不到），所以 55.0–59.5 改为 `milk4_crate_x1`（60.0 原本就是）。人数都没改。
