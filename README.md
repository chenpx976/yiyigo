# 弈意 · 棋有呼吸

可在浏览器中游玩的围棋游戏。PixiJS v8 + TypeScript + Vite；气、势、连接、打吃融入棋盘。自由对弈、名局回响和学围棋共用同一张棋盘。

线上试玩：[弈意 · 棋有呼吸](https://chenpx976.github.io/yiyigo/) · [GitHub 源码](https://github.com/chenpx976/yiyigo)

## 问小弈

在自由对弈或名局回响里点「问小弈」。点「给点提示」先观察棋形，再点「看推荐点」和「试下这手」逐手看变化。点「试下」后可直接在棋盘上选点，第一次点击只预览。输入「E5 有几口气」「哪里能切断」「谁领先」也能按当前局面提问。设备有本地普通话语音时可点「朗读」。回看中按 Esc 或点「回到原局」退出，试下不会写入存档、导出棋谱或课程进度。

在设置里选「与小弈对弈」执黑。入门使用原有的局部策略。轻练和进阶使用 KataGo g170 的 b6 和 b10 网络，分别最多搜索 4 和 24 次。模型及 WASM 按需下载，生产版受 Service Worker 控制后首次成功使用会尝试离线缓存。刷新或切换版本后若模型不可用，b10 会尝试 b6，最后用本地规则继续。失败时查看讲解栏中的实际引擎。问答在本机根据问题类型、规则和分析结果生成，不上传棋局。

「复盘」按被提、提子和一气等事件选取至多三手。与小弈对弈时重点回看黑棋。点击「对比小弈下法」查看同一局面的建议及两种下法的估计目差。开局提示、气数和吃子来自规则计算。模型使用面积规则、有限的征子搜索和简化的区域特征，胜率与目差仅供参考，不判定复杂死活。胜率取当前行棋方的网络估计，比较目差取两个落子后网络评估的差值。原棋盘明暗仍然只代表影响力。

### 模型来源与复现

使用 [KataGo 官方 g170 归档](https://katagoarchive.org/g170/neuralnets/index.html) 的 [CC0 数据](public/ai/KataGo-LICENSE.txt)，按模型格式独立转换。运行库为 [ONNX Runtime Web 1.22.0](public/ai/ONNX-Runtime-LICENSE.txt)。项目已附带转换结果，正常运行无需 Python。重新导出时在安装了 numpy、onnx 的 Python 环境下，从项目根目录运行以下命令，脚本会核对原始压缩文件的 SHA-256。

```sh
python3 scripts/export-kata.py /path/to/g170-b6c96-s175395328-d26788732.bin.gz
python3 scripts/export-kata.py /path/to/g170e-b10c128-s1141046784-d204142634.bin.gz
npm run test:coach
```

## 学围棋

第一次点「学围棋」从认识棋盘开始。每课先在棋盘上分步演示，点「下一步」看落子和标记变化，点「上一步」回看原因。最后点「换图练习」独立作答，也可直接练习或回看演示。点「课程目录」可按阶段选课，也可在「专项练习」直接选知识点，进入相应题目。目录支持搜索 39 课、回到待复习题或选择路数。练习支持直接落子、点选棋块、选择解释和逐手看变化。「给点提示」先讲观察方法，再点「看答案」显示参考点。教学和自由对局分别保存在本机。退出教学会恢复进入前的棋局。

- 在自由对弈、名局回响或教学中点「标记」，选择字母、数字或图形和颜色，再点交叉点。点「完成」恢复落子。切换盘面会清除手动标记，标记不写入棋谱。
- 练习走错时，先看自己的落点，再看对方可能的应手与后果。演示后自动回到原题。点「暂停演示」可逐步对照，点「再试一次」立即重来。摆谱题对照原谱，数气题标出可数的气。
- 答对后，棋盘先讲清这手的作用，再演示对方的一种应法和自己可以怎么接。可以暂停、前后对照、重看，或直接进入下一题。数气和选点题会标出判断依据。
- 点课程标题上方的题号选进度。答对演示结束后默认等 1 秒自动继续，可暂停、关闭或改成 3 秒、6 秒、10 秒。打开目录、切到后台或逐手看变化时，自动继续会暂停。刷新后再进「学围棋」，未看完的答对演示会从当前步骤继续。进度保存在当前浏览器，不跨设备同步。
- 第 08、19、27、37 课可进入整局挑战。默认执黑与小弈对弈，也可切换同屏双人。双方停着后点选死子，再核对面积试算。未归属点多于棋盘路数时，课程提示续下。这是练习中的粗略检查，不能自动判定死活或正式比赛结果。
- 读谱课 09、20、28 分别接在第 08、19、27 课后。第 39 课有连续 20 手摆谱。名局回响中的「猜下一手」允许先试下，再看实战，退出后保留原回放进度。
- 教学局面见 [src/lessons](src/lessons/)，实战片段沿用 [内置棋谱来源](public/games/SOURCES.txt)。题目中的文字说明由课程编写，未给出的变化可自由试下。

## 本地运行

Node.js 22.12+（本次使用 24.15）。首次运行：

```sh
npm ci
npm run dev
```

打开 http://127.0.0.1:4173/ 。服务只监听本机回环地址，不暴露到局域网。终端中 Ctrl+C 停止。后续只需 `npm run dev`。

```sh
npm run typecheck  # TypeScript strict 类型检查
npm test           # Node test runner + tsx，规则/局部策略/棋谱回归
npm run build      # 类型检查并生成静态 dist/
npm run check      # 类型检查 + 测试 + 构建
npm run preview    # 在 127.0.0.1:4174 预览已构建版本
```

浏览器验收使用独立 Chromium 上下文和临时端口，不影响现有开发服务器或个人存档：

```sh
npx playwright install chromium  # 首次安装浏览器；Linux CI 可加 --with-deps
npm run test:browser             # 正式页面、Worker、存档与 SGF 验收
npm run test:pixi                # 64 棋形像素、快速反转与资源生命周期
npm run build
YIYIGO_BROWSER_PREVIEW=1 npm run test:browser  # 同时验证构建产物的子路径棋谱与 Worker
```

`npm run check` 不自动下载或启动浏览器；涉及页面、异步交互、Worker 或渲染的修改，还需运行浏览器验收。

## GitHub Pages 发布

`main` 保存源码；`gh-pages` 保存经过类型检查、测试和构建的静态游戏。Pages 发布源为 `gh-pages` 分支根目录，`.nojekyll` 禁用 Jekyll 转换。保留 Vite 的相对 `base: "./"`，支持 `/yiyigo/` 子路径，包括真实棋谱和陪练 Worker。

已配置 GitHub Git 凭据后，后续更新：

```sh
git add <changed-files>
git commit -m "Describe the change"
git push origin main
npm run deploy:pages
```

发布脚本要求干净的 `main`，并核对源码已推送；在临时目录内生成部署提交，保留发布历史，普通 push，不改动本地源码分支。首次发布后须将仓库 Settings → Pages 的源设为上述分支；当前仓库已配置。`build-info.json` 可核对线上对应的源码提交。

Pages 只发布 `dist/`。开发验收 HTML、测试、设计文档和截图保存在源码仓库，本地运行时使用。`.openai/hosting.json` 仅保留历史站点身份，当前 GitHub Pages 发布不使用它。

## PixiJS 首页

正式首页 `/` 已使用 PixiJS，接入棋盘优先布局、自由对弈、AI Worker、存档、SGF 导入导出及 16 局真实棋谱。Three.js / Babylon.js 历史后端、对比页和原型重定向入口已移除。

- 打吃默认显示最后一气环；断点与双打吃候选可在「设置」开启，或指向空点预览。候选不保证切断或得子。
- 点击/轻触空点直接落子，点击棋子查看共用的气；Tab 进入棋盘，方向键移动，Enter/空格落子。
- 「设置」可开启 stats.js 实际提交帧率与 CPU 耗时图表，默认关闭；静置 0 FPS 表示正常停绘，监控不会启动持续 RAF。
- 木色影响层复用原有双通道影响计算与过渡状态；棋子及气脉由统一网格和解析圆顶法线着色。
- 最多 30 FPS 播放变化，约 0.72 秒结束并回收提子状态；没有持续装饰动画。隐藏、离屏、减少动态均有独立处理。

`npm run test:pixi` 验证首页战术案例、64 棋形实际像素、触摸/键盘、FPS 与停绘，以及提子清理、快速悔棋和资源销毁。`YIYIGO_BROWSER_PREVIEW=1 npm run test:browser` 另验收完整游戏流程和构建子路径。截图与报告见 `artifacts/home-pixi-*`、[TESTING.md](TESTING.md)。

## 模块

| 文件 | 职责 |
| --- | --- |
| `src/engine.ts` | 纯规则、棋块/气、提子、全局同形禁止、SGF 主线、单手分析；不依赖 DOM 或渲染器 |
| `src/position.ts` | 棋盘地理、边界影响传播、局部气紧提示、基础陪练策略 |
| `src/pixi/board-view.ts` | 正式 Pixi 棋盘接口、DOM 可访问落点、按需动画、战术缓存、观察器与资源生命周期 |
| `src/pixi/pixi-board-renderer.ts` | Pixi WebGL 场景、曲面网格、提示与纹理提交 |
| `src/pixi/board-background.ts` | 木纹、坐标与平滑双通道影响纹理 |
| `src/connection-state.ts` | 虚连局部受压判断、打吃衰减与 0.7 秒连续过渡 |
| `src/surface-model.ts` | 棋子/实连/虚连几何、空间分区和核心融合参数；详见 `CONNECTIONS.md` |
| `src/main.ts` | 自由对局、回放、存档、导入导出与界面状态 |
| `src/record-io.ts` | SGF 前缀导出、存档恢复与共享加载代次，隔离过期结果和错误 |
| `src/bot.worker.ts` | 后台陪练计算；悔棋/新局/切换模式时取消，防止旧结果落到新棋局 |
| `public/games/` | 随项目本地提供的真实 SGF 与许可，无运行时第三方棋谱依赖 |

真实棋谱与评注来自 [Go Game Guru / An Younggil](https://github.com/gogameguru/commented-go-games)，保留 [CC BY-NC-SA 4.0 许可](public/games/LICENSE.txt) 及原始 SGF 署名；当前线上版本为非商业演示。

依赖版本与完整解析结果保存在 `package-lock.json`。不使用 CDN、第三方字体或线上 API；安装后可断网运行（外部棋谱来源链接除外）。

## 气脉回归库

“气脉”是本项目将气、实连、虚连及其受压/切断/拉通过渡融入棋盘的功能名称。虚连强弱是局部启发式，不承诺战术成立、活棋或成眼。

运行 `npm run test:qi-mai` 检查专项回归；`npm run check` 执行完整检查。64 份人工 SGF 保留黑白对照；`npm run test:pixi` 在正式 Pixi 棋盘上验证全部案例和快速落子/悔棋。棋谱和独立预期断言保存在 `public/qi-mai/`，真实冠军棋谱继续使用 `public/games/`。详细审查与扩展约定见 `QI_MAI_REVIEW.md`。

SGF 导入支持根节点 AB/AW 摆子、PL 行棋方，以及 `[]` / `[tt]` 两种停着编码；中途编辑棋盘（含 PL）、压缩摆子范围会明确拒绝。导出保留初始摆子、行棋方、根节点主要元数据及当前回放前缀。文件导入与内置棋谱加载共用代次检查，旧成功或失败结果不能覆盖新选择。自由对局以 SGF 和对弈方式保存，兼容旧存档；刷新后若轮到陪练，继续计算。

回放前进、后退和拖动进度仅执行当前位置与目标位置之间的落子/撤销，不再每次从第零手重放整份棋谱。

名局回响支持 `←` 上一手、`→` 下一手、`空格` 启动或暂停自动回放。快捷键可在模式按钮、回放按钮或页面空白处使用。焦点位于棋盘交叉点、输入框、棋谱选择框或弹窗时，保留控件原有键盘操作。长按空格不会反复切换播放状态。

浏览器拒绝保存时，后续落子、悔棋和新局提示会持续保留存储失败提醒，仍可导出 SGF；成功保存后清除提醒。

### 名局回响棋谱库

内置 16 局真实棋谱：9 路 Mini-Go 4 局、13 路职业锦标赛 4 局、19 路 8 局（含李世石与 AlphaGo 五番棋）。首页与内部验证共用 `src/game-catalog.ts`；新增棋谱请附原始来源，在 `public/games/SOURCES.txt` 记录，并通过 `tests/game-catalog.test.ts` 完整合法回放验证。新增无评注棋谱不沿用原三局 Go Game Guru 的 CC 授权。


## 离线使用与安装（PWA）

生产构建包含 Web App Manifest、桌面/自适应/iOS 图标及按版本生成的 Service Worker。首次成功联网打开后，可离线进入自由对弈、陪练和教学；真实棋谱需先联网打开一次，未缓存的棋谱会明确提示联网。存档仍保存在当前浏览器本地。

“设置”中提供安装入口（浏览器支持时）与手动更新按钮。新版本准备好后等待用户确认，确认前不自动刷新棋局。开发服务器不注册 Service Worker，避免缓存干扰热更新。可用 `npm run build` + `npm run preview` 体验本地生产版；部署保持现有 Pages 流程。完整生产子路径/离线/更新验收：`npm run test:pwa`。

做活示例入口：“读懂这块棋” → 选择花五/刀五/花六 → “逐手看应对”。可前进、后退、重看或返回双方先手对比，退出后恢复原局。这是逐手示例，不是穷尽应手的死活证明。

## 应用安装与版本更新

右上角“设置” → “应用与更新”使用更新时间作为版本号，格式为 `YYYY.MM.DD HH:mm:ss`（北京时间）。时间在每次生产构建时固定注入，代表当前所用版本的构建时间，不随打开页面或检查更新而变化；不同构建会触发 PWA 更新检查。

点击“检查更新”联网检查并下载新版本，准备好后点击“更新并重新打开”。确认后先保存自由对局再刷新，保存失败会取消更新。不会自动刷新正在进行的棋局。生产环境支持安装和离线使用，开发服务器不启用 Service Worker；iOS 可使用 Safari 分享菜单添加到主屏幕。

## 网格性能基准

`npm run bench:surface` 测量古力、赵治勋、李昌镐棋谱第 150 手的冷建模、缓存检查及下一手过渡，输出原始样本、中位数和 P95。仅包含 CPU 网格工作，不包含规则分析、GPU 上传/绘制、DOM 或整页帧率；测量时不要并行运行其他测试。

可用 `YIYIGO_SURFACE_BASELINE` 指定导出 `SurfaceMeshBuilder` 的旧模块，自动交替 AB/BA 测量。此次对比基线为 `991d85f`：临时将该提交的 `src/pixi/pixi-surface-mesh.ts` 放在同目录的 `.benchmark-before.ts`，运行 `YIYIGO_SURFACE_BASELINE=src/pixi/.benchmark-before.ts npm run bench:surface`，完成后删除临时文件。首轮原始测量见 `artifacts/pixi-mesh-optimization.json`；第二轮相对首轮工作区的交替测量见 `artifacts/pixi-mesh-round2.json`（记录双方源码 SHA-256）。结论和限制见 `TESTING.md`。
