# AI_SNOW_004

720×1280 的雪地农场短片复刻。不打包：Three.js r170 放在 `vendor/three/`，页面用原生 ES module。贴图和音频都是程序化原创，参考视频和参考帧不在这个仓库里。

## 运行

Node 22。

```bash
npm install
npm start
```

浏览器打开 <http://127.0.0.1:5173/> 。默认就是回放，从 0 播到 77.667 秒（tick 4660），然后画面外出现「重播 / 试玩」。

本机没有 GPU 时，截图脚本会给 Chrome 加上 `--use-angle=swiftshader`。

### 模式和参数

`src/main.js` 读这些查询参数：

| 参数 | 作用 |
| --- | --- |
| `mode=replay` | 默认。按时间线回放。 |
| `mode=play` | 试玩。主角听输入，帮手走 AI。 |
| `mode=capture` | 定格，给截图用，时间不走。不显示「重播 / 试玩」，并且静音。同一时刻的画面必须和回放逐像素相同。 |
| `t=16.50` | 从这一秒开始。capture 就停在这一秒。 |
| `speed=4` | 回放倍率。 |
| `padQuirk=0` | 回放和 capture 默认显示原片的 100 垫数字。加上 `padQuirk=0` 改成按剩余金额。试玩默认按剩余金额，要原片那串数字加 `padQuirk=1`。 |
| `mute=1` | 静音。capture 本来就是静音。 |
| `debug=1` | 调试条。 |
| `ref=` | 调试条的洋葱皮，指向一帧参考图的 URL。只给叠着用，运行时没有默认参考图。 |

例子：

- 回放：<http://127.0.0.1:5173/?mode=replay>
- 试玩：<http://127.0.0.1:5173/?mode=play>
- 定格：<http://127.0.0.1:5173/?mode=capture&t=16.50>
- 调试条加洋葱皮：在上面的地址后加 `&debug=1&ref=`

### 操作

- 回放自己往前走。左下角摇杆，或者方向键 / WASD，推过大约四成就切到试玩：主角改由输入控制，帮手改由 AI 控制，脚本不再下发。结算页的触发还在。
- 播完以后点「重播」从头再放，「试玩」留在当前画面改由输入控制。
- 试玩时摇杆和方向键 / WASD 移动主角。结算页上可以拖卡片。点 PLAY NOW 会从头再开始。
- capture 不创建摇杆，避免挡截图。

### 在画廊里看自己的模型

<http://127.0.0.1:5173/gallery.html?model=hero>

左边按组列出 `src/models/index.js` 里 `GALLERY` 的每一项。替换自己的 builder 文件后刷新即可，相机和游戏相同（透视，俯仰 47.68°，偏航 45°，焦距 6295 px，目标点处横向 177 px/单位，不变焦）。常用 id：`hero`、`helper1`、`cow`、`terrain`、`wheatTuft`、`cowshed`、`bale`、`arrow`。

回放和 capture 的相机目标直接读 `src/timeline/data/camera-track.json`。t=0 的目标大约是 `[0.170, -0.210]`，脚在原点，不在画面正中。70.30–72.10 秒的推镜是这条轨迹里的平移，不要再乘一个缩放。轨迹 JSON 里多出来的 `screen`、`zoom`、`detected` 字段加载时保留、回放不读。

## 截图和比对

参考帧放在仓库外面。`REF_DIR` 可以改比较脚本用的均匀帧目录，不写进页面的默认值。

```bash
npm run capture -- --run wp00 --step 0.5
npm run capture -- --run wp03 --times 20.30,46.00
npm run capture -- --playback
```

`--step 0.5` 写出 156 张 `out/capture/<run>/t00.00s.png` … `t77.50s.png`，720×1280，文件名和参考均匀帧一致。默认会先对 t=1.00 截两次并比对字节。画面在 `out/`，已 gitignore。不要把 png、jpg、mp4、wav 提交进仓库。

```bash
npm test
npm run validate
```

`npm test` 不启动浏览器。`npm run validate` 用测量轨迹把检查点对到模拟状态上，并确认两次 `seek(77.667)` 的哈希相同。

比对：

```bash
npm run compare -- --run run-00 --frames-only --sync-store
npm run render-video -- --run run-00
```

`compare` 会先截 0.5 秒一帧的网格和关键帧，再写出三联图、联系表、`metrics.csv`、`summary.json` 和 `viewer.html`。`--frames-only`（和 `--no-video` 是同一个开关）不出 2330 帧的并排视频，一轮修正的比对几分钟能完成。完整并排视频用 `render-video` 单独跑。默认的 `npm run compare` 会把视频也做进去。`--sync-store` 把精简包拷进对照用的目录。参考图只从仓库外的目录读。

## 原创和许可

所有贴图都是运行时用 Canvas 画的，音频是程序化合成的。仓库里没有参考视频、参考帧，也没有从原片抠出的位图。字体是 SIL Open Font License 的 Lilita One 和 Montserrat，全文在 `LICENSES/`。Three.js 是 MIT，说明在 `LICENSES/three.txt`。

已经接受的画面差别写在 `docs/known-deviations.md`。

GitHub Pages 的工作流是 `.github/workflows/pages.yml`。它只负责在推到 `main` 时用 Actions 部署当前仓库。要真正打开页面，还得在仓库设置里把 Pages 的来源选成 GitHub Actions。

## 哪些文件不要改

这些是冻结接口，别的工作包在 import：

- `src/contracts.js`、`src/config/units.js`、`src/config/palette.js`、`src/core/*`
- `src/models/index.js` 的导出名字和 `GALLERY` 的 id（实现可以换，名字别换）
- `src/textures/texCache.js` 的 `getTexture` / `createDynamicTexture`
- `src/render/materials/toon.js`、`outline.js` 的函数签名
- `src/ui/overlay.js` 的 `createOverlay` / `makeQuad` / `placeQuad` / `addLayer`
- `window.__replica`：`ready()`、`seek(t)`、`stepFrames(n)`、`state()`、`renderAudioWav()`

每个占位 builder 单独一个文件，文件头有 `OWNER: WPxx`。整文件替换即可，保持导出的函数名。不要创建 `tools/analysis/**`。测量轨迹在 `src/timeline/data/camera-track.json` 和 `hero-track.json`，回放读这两个文件。缺文件时 `loadTracks()` 才退回确定性假轨迹。

Node 里 `import 'three'` 要先 `--import ./tools/register-three.mjs`。浏览器走 `index.html` 的 import map，不经过这个文件。
