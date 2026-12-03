# AI_SNOW_004

720×1280 的雪地农场短片复刻。不打包：Three.js r170 放在 `vendor/three/`，页面用原生 ES module。

## 开发

Node 22。浏览器验收用本机 Chrome，截图脚本会带上 `--use-angle=swiftshader`。

```bash
npm install
npm start
```

然后打开：

- 回放：<http://127.0.0.1:5173/?mode=replay>
- 试玩：<http://127.0.0.1:5173/?mode=play>
- 定格（给截图用，时间不走）：<http://127.0.0.1:5173/?mode=capture&t=16.50>
- 调试条：加上 `&debug=1`。`&ref=` 指向一帧参考图时，调试条可以叠洋葱皮。
- 倍速：`&speed=4`。静音：`&mute=1`。

回放播到 77.667 秒（tick 4660）后，画面外会出现「重播 / 试玩」。capture 模式不出现这两颗按钮，同一时刻的画面必须逐像素相同。

### 在画廊里看自己的模型

<http://127.0.0.1:5173/gallery.html?model=hero>

左边按组列出 `src/models/index.js` 里 `GALLERY` 的每一项。替换自己的 builder 文件后刷新即可，相机和游戏相同（正交，俯仰 48.2°，177 px/单位，不变焦）。常用 id：`hero`、`helper1`、`cow`、`terrain`、`wheatTuft`、`cowshed`、`bale`、`arrow`。

回放和 capture 的相机目标直接读 `src/timeline/data/camera-track.json`。t=0 的目标大约是 `[0.364, -0.220]`，脚在原点，不在画面正中。70.30–72.10 秒的推镜是这条轨迹里的平移，不要再乘一个缩放。轨迹 JSON 里多出来的 `screen`、`zoom`、`detected` 字段加载时保留、回放不读。

### 截图

```bash
npm run capture -- --run wp00 --step 0.5
npm run capture -- --run wp03 --times 20.30,46.00
npm run capture -- --playback
```

`--step 0.5` 写出 156 张 `out/capture/<run>/t00.00s.png` … `t77.50s.png`，720×1280，文件名和参考均匀帧一致。默认会先对 t=1.00 截两次并比对字节。画面在 `out/`，已 gitignore，不要把 png、jpg、mp4 提交进仓库。

`npm test` 不启动浏览器。`npm run validate` 只检查两次 `seek(77.667)` 的哈希。

比对：

```bash
npm run compare -- --run run-00 --frames-only --sync-store
npm run render-video -- --run run-00
```

`--frames-only`（和 `--no-video` 是同一个开关）只出静帧三联图、联系表、metrics、summary 和 viewer，不渲染 2330 帧的并排视频，一轮修正的比对几分钟能完成。完整并排视频用 `render-video` 单独跑。默认的 `npm run compare` 会把视频也做进去。

### 哪些文件不要改

这些是冻结接口，别的工作包在 import：

- `src/contracts.js`、`src/config/units.js`、`src/config/palette.js`、`src/core/*`
- `src/models/index.js` 的导出名字和 `GALLERY` 的 id（实现可以换，名字别换）
- `src/textures/texCache.js` 的 `getTexture` / `createDynamicTexture`
- `src/render/materials/toon.js`、`outline.js` 的函数签名
- `src/ui/overlay.js` 的 `createOverlay` / `makeQuad` / `placeQuad` / `addLayer`
- `window.__replica`：`ready()`、`seek(t)`、`stepFrames(n)`、`state()`、`renderAudioWav()`

每个占位 builder 单独一个文件，文件头有 `OWNER: WPxx`。整文件替换即可，保持导出的函数名。不要创建 `tools/analysis/**`，也不要创建 `src/timeline/data/camera-track.json` 和 `hero-track.json`（那是 WP01）。缺这两个文件时，`loadTracks()` 用确定性假轨迹，回放照样能播完。

Node 里 `import 'three'` 要先 `--import ./tools/register-three.mjs`。浏览器走 `index.html` 的 import map，不经过这个文件。
