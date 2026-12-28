# b20 自动下载、断点续传与陪练切换

`npm run check` 通过 344 项测试、类型检查和构建。新增单测覆盖服务器忽略 Range 返回 200、损坏分块和错误 Content-Range。WebKit 请求线上模型的第 4194304 到 4194319 字节，收到 206 和正确范围，完整模型为 94058470 字节。

`node --test --test-concurrency=1 browser/{b20-resume,search-budget}.test.mjs` 在 Chromium WASM 和设置 `TEST_WEBKIT=1` 的 WebKit WebGPU 下验证。首次传输在 5 MiB 截断，完整保存两个 2 MiB 分块。两端均从 4194304 字节继续，Chromium 还在恢复前刷新。首手 b10 应棋，模型写完后棋局存档不变，下一手 b20 直接从缓存应棋，无额外模型请求或遗留分块。另测已有 b20、无 Service Worker 的缓存读取、手动验证、离线对局、错误恢复及引擎详情。

[手机布局中的下载中断提示](artifacts/b20-switch.png)。使用 Mac 浏览器触控视口，未测 iOS 真机切后台、低磁盘空间或系统清理缓存。模型拼接时需要同时容纳分块和成品，存储不足会暂停。实际续传依赖浏览器保留网站数据和服务器支持 Range。

# P1 对弈测试与动态搜索

在 Apple Silicon Mac 上用 WebKit 27.2 和 WebGPU 运行项目的 g170 ONNX 与 PUCT。9 路、白贴 7.5 目，空盘与三种四手开局分别交换黑白。每个模型预热一次，固定每批至多 4 个局面，树搜索限时 80 ms，最多 128 次。模型加载与根局面评估另计。每批完成后检查时间，较慢的模型实际用时较多。测试独立于产品动态预算。

| 模型 | 胜负 | 平均搜索次数/手 | 平均树搜索耗时/手 | 搜索次数/秒 |
| --- | --- | ---: | ---: | ---: |
| b10 | 5 胜 11 负 | 41.2 | 83.7 ms | 492 |
| b15 | 7 胜 9 负 | 23.6 | 86.4 ms | 273 |
| b20 | 12 胜 4 负 | 15.5 | 95.0 ms | 163 |

b20 对 b10 和 b15 都是 6 胜 2 负，b15 对 b10 为 5 胜 3 负。24 局全部连续停手终局，逐手回放和项目面积计分复核通过。180 手未结束会单列。四个开局、短时限与计分规则限制了结论，无法据此推算段位、长期胜率或 19 路排名。

- `npm run bench:arena` 需要 Playwright WebKit 与可用的 WebGPU，可用 `ARENA_MS` 修改时限。完整运行后会更新 [棋谱和统计](artifacts/arena.json)。落点从左上角按行从零编号，null 为停手，margin 为黑减白。
- `node --import tsx scripts/arena-report.mjs` 只回放已有记录，核对开局、换色、合法性和终局结果。
- `npm run check` 通过 342 项测试、类型检查和构建。受控计时测试覆盖慢速、加速、突然降速、加载与根评估隔离、批次超时和快速档上限。
- `node --test browser/search-budget.test.mjs` 验证 Chromium WASM，设置 `TEST_WEBKIT=1` 验证 WebKit WebGPU。触控截图见 [390 × 844](artifacts/budget-390.png) 和 [1180 × 820](artifacts/budget-1180.png)。同为 9 路首手天元，b20 快速档一次 WebGPU 测试完成 24 次，WASM 完成 3 次。未使用 iPhone、iPad 真机测电量、温度或持续负载表现。

# KataGo V7 逐点核对、死活与征子

`npm run check` 通过 338 个测试、类型检查和生产构建。原生参考使用 [KataGo v1.16.3](https://github.com/lightvector/KataGo/tree/v1.16.3/cpp) 的 Eigen CPU 后端与官方原始 g170 权重。输入按本项目规则固定为面积计分、禁止全局同形、禁自杀、无税、无贴子奖励，关闭友好停着。用 `kata-raw-nn 0` 固定方向，独立核对 b6、b10、b15、b20。额外的调试输出只打印原生输入，另用未打补丁的同版本二进制确认全部输出相同。

对 22 个定向局面比较所有 22 层空间输入、19 项全局输入、合法点概率（含停一手）、非法点掩码、逐点归属、双方胜率和当前目差。局面涉及打劫、停手、长征子与引征、角部打吃、破眼和三种尺寸的实战。输入逐项一致。每个浏览器运行 88 组局面与模型组合，最大绝对误差如下，胜率为 0 到 1 的概率。

| 后端 | 策略 | 归属 | 胜负概率 | 当前目差 |
| --- | ---: | ---: | ---: | ---: |
| WebKit WebGPU | 0.00000389 | 0.00000471 | 0.00000158 | 0.000508 目 |
| Chromium WASM | 0.00000402 | 0.00000472 | 0.00000164 | 0.000518 目 |

原生 GTP 的目差只打印三位小数。测试上限为 0.002 目和 0.0001 概率或归属值。比较的是原始网络评估与合法点归一化，未比较 PUCT 搜索后的落点和胜率。另遍历 16 份内置棋谱的 2,379 个未结束局面，空间输入与全局输入均和原生一致。本机 Node 的单局面特征构造耗时中位约 0.19 ms，P95 约 0.62 ms，不含推理。未用实体 iPhone、iPad 测量耗电或温升。Benson 只证明一部分活棋，征子与恶手仍有搜索和估值限制。

## 复现方法

以下从项目根目录运行。KataGo 原生可执行程序、配置与原始权重只用于生成或复核参考数据。日常测试使用仓库内的 `tests/reference/katago-v7.json`。浏览器测试的探针只通过测试服务器加载。

```sh
node --import tsx --test tests/katago-v7.test.ts
node --test browser/katago-v7.test.mjs
TEST_WEBKIT=1 node --test browser/katago-v7.test.mjs
```

使用同一版官方源码分别编译普通版本与增加输入打印的版本。后者编译前执行 `patch -d "$KATAGO_SOURCE" -p1 < scripts/katago-inputs.patch`，源码目录下应有 `cpp/command/gtp.cpp`。配置文件使用 `cpp/configs/gtp_example.cfg`，四个权重路径及顺序见 README 导出命令。生成脚本按导出脚本核对 SHA-256。第一条命令重写参考文件，第二条命令用未改动的 GTP 核对同机结果，第三条命令遍历内置棋谱。

```sh
node --import tsx scripts/katago-reference.mjs "$KATA_INPUTS" "$CFG" "$B6" "$B10" "$B15" "$B20"
node --import tsx scripts/katago-reference.mjs "$KATA_ORIGINAL" "$CFG" "$B6" "$B10" "$B15" "$B20"
KATAGO_SWEEP=1 node --import tsx scripts/katago-reference.mjs "$KATA_INPUTS" "$CFG" "$B6"
```

Chromium 回归通过 21 项，包含 b20 离线地盘、错误恢复、恶手提醒、语音与棋谱回放。手机触屏测试使用 tap 并核对选中状态，避免 WebKit 在模拟触屏设备上误发鼠标事件。WebKit 与 Chromium 各通过 5 项触屏测试，检查 390×844 的长征子与引征差异、1180×820 的眼内侵入讲解。截图见 `artifacts/reading-ladder.png` 和 `artifacts/reading-benson.png`。

# 分用途 AI、按需推理与分级恶手检查

`npm run check` 通过类型检查、311 项测试和生产构建。新增测试覆盖三套方案的模型及深度复用条件、贴目和历史隔离、16 项缓存上限、双模型轮换与 b20 释放、目差阈值和模型降级。

Chromium 和 WebKit 的 `browser/ai-plan.test.mjs` 实际运行本地陪练和 b10 讲解。选 b20 作为深入分析后，未主动分析时只发送一次本地陪练和一次 b10 标准请求。打开推荐点、重开讲解、重复提问未重算。同局面下严格检查复用 b10 首选评估，没有新增树搜索。WebKit 使用 WebGPU，Chromium 同时覆盖 WASM。另用可控 Worker 回包验证损失 6 目时二次点按、模型出错时手动确认与模拟切后台取消。测试关闭设置后等待 SPA 路由恢复再刷新，以免 Chromium 取消导航。

回归覆盖引擎状态、模型下载、离线 b20 地盘、自动讲解、落子预览与双布局。WebKit 触屏模拟覆盖 320×568 至 1366×1024，截图见 `artifacts/plan-phone.png`、`artifacts/plan-tablet.png`、`artifacts/plan-guard.png`。未使用实体 iPhone 或 iPad，未测量电池续航、温升或能耗。模型目差是近似值，尚无实战样本用于校准恶手阈值。

# 棋盘辅助、恶手提醒和围棋术语

`npm run check` 通过 307 项测试及构建。对局面验证单块多子打吃、双打吃、伸出自救、漏救、自紧气、星位、小目、三三、天元、尖、小飞和一间跳。Chromium 回归通过 31 项，另以 `YIYIGO_BROWSER_PREVIEW=1` 单独通过子路径发布构建测试。覆盖新局确认和取消、PWA 更新、棋谱恢复、自动讲解、语音演示、离线和引擎降级。

WebKit 触屏模拟通过 assists、layout-modes、move-preview 测试。双人局和恢复的人机局均确认风险点第一次不写入存档，换点或取消不复用上次确认，第二次点原处才下。检查快捷面板、术语说明、名局隔离、320×568 至 1180×820 的提醒布局。新增截图 `artifacts/assist-menu.png`、`assist-guard.png`、`assist-points.png`、`assist-coach.png`、`assist-tablet.png`、`assist-review.png` 和 `assist-confirm.png`。未使用实体 iPhone 或 iPad。即时提醒只覆盖局部可验证的风险，不是全局损失评估。

# 落子预览与小弈面板

`npm run check` 通过 304 项测试及构建。Chromium 运行 coach、engine-status、preferences、territory、layout 和 move-preview 共 20 项测试，全部通过。覆盖直接落子、预览、原局恢复、b20 离线地盘对比、语音与变化同步、棋谱与引擎降级。

WebKit 触屏模拟运行 layout-modes 和 move-preview 两项测试。白棋预览提子后按 Esc 恢复原局。对战 b15 选 100 分候选点、比较、换点、取消、确认、悔棋、切换名局和刷新，检查本地棋谱和设置。检查 320×568、375×667、390×844、844×390、820×1180、1180×820 的预览或操作区。截图见 `artifacts/preview-phone.png`、`preview-portrait.png`、`preview-tablet.png`、`preview-coach.png` 和 `preview-full.png`。未用实体 iPhone、iPad 或系统普通话语音实测。

# 双布局与小弈讲解范围

`npm run check` 通过 304 项测试和构建。新增测试覆盖停手、提子、悔棋、同色连下及转向另一角。Chromium 通过 5 项回归，覆盖手机单屏、朗读演示、棋谱跟随、自动讲解和推荐评分。

WebKit 触屏模拟运行 `TEST_WEBKIT=1 node --test browser/layout-modes.test.mjs`。在 375×667、390×844、844×390、768×1024、820×1180、1180×820、1024×768、1024×1366、1366×1024 及部分较低窗口检查对局或棋谱，验证页面尺寸、讲解可见空间、横竖屏切换和手动布局保存。对局和名局各走四手，短讲解只列第 3、4 手，检查独立设置和刷新后的保存。截图见 `artifacts/layout-phone.png`、`layout-wide.png`、`layout-portrait.png`、`layout-pair.png`。未使用实体 iPhone 或 iPad，未验证真实设备语音和所有分屏尺寸。

# 自动推荐点

通过 `npm run check` 的 301 项单元测试及构建。Chromium 运行 8 项相关浏览器测试，通过自动推荐、提示、语音、棋谱、自动讲解、单屏布局和偏好保存测试。WebKit 触屏模拟对 b15 执行开局推荐、点击首选、关闭提示、切换推荐点、对手连续应棋、悔棋，名局换手和刷新复测。标记最多三个，均为空点，首选为 100 分。开关复用已有分析时没有新增计算。截图见 `artifacts/points-play.png`、`artifacts/points-review.png`、`artifacts/points-small.png`。未使用实体 iPhone。

# 棋盘旁的辅助开关与黑白胜率条

Mac WebKit 触屏模拟运行 `browser/engine-status.test.mjs` 的 inline teaching 用例。检查黑棋和白棋分别轮到落子时的胜率显示、棋盘旁与详情内的勾选同步、对局与名局独立偏好、进入自动讲解和切换辅助不重复计算、悔棋后清除胜率。截图见 `artifacts/assists-play.png`、`artifacts/assists-review.png`。未使用实体 iPhone。

# 每手性能和讲解开关

生产构建通过，301 项单元测试通过。16 项浏览器测试首轮通过 14 项，修复横屏工具栏折行、调整名局讲解分段后，两个失败用例单独复测通过。WebKit 手机模拟验证勾选项跨刷新保存、对局和名局互不影响、重绘不重复计数、复用模型和同手换模型。见 `artifacts/engine-comparison.png`、`artifacts/engine-metrics.png`。

Mac 上的 WebKit 触屏模拟抽样，19 路第一手快速档，WebGPU 下 b15 搜索 8 次，思考 145 ms，搜索阶段每秒 92.0 次。b20 搜索 24 次，思考 536 ms，搜索阶段每秒 52.6 次。两个网络的搜索上限不同，这次抽样不能用于推断实体 iPhone 的性能。

# 当前局面引擎状态（2026-12-26）

运行 `npm run check` 通过 300 项测试和生产构建。`node --test browser/engine-status.test.mjs` 验证对局、悔棋、名局、自动讲解、HTTP 503 触发 b15 回退 b10、无 GPU 使用 WASM、全新会话断开模型后回退 RAVE。WebKit 27.2 在 390 × 844 触屏模拟下验证 b15 和 b10 使用 WebGPU，见 `artifacts/engine-play.png`、`engine-review.png`、`engine-listen.png`。Chromium 320 × 568 显示降级及详情，见 `artifacts/engine-fallback.png`、`engine-detail.png`。未用实体 iPhone。

# 地盘自动演示和引擎初始化（2026-12-26）

在 Mac 上用 Playwright WebKit 27.2 的 390 × 844 触屏页面下载 b15，试算显示 WebGPU。Chromium 人为注入错误版本的 WASM 后，只报告 b15 首次编译失败，重试通过 WebGPU 试算。未直接复现用户设备的首次错误，尚未验证实体 iPhone。

Chromium 检查 b20 离线对局自动标记空点、手数从 2 回放至 1 再恢复至 2、停止后清理、存档不变、名局第 92 手自动标记。截图见 `artifacts/ownership-coach.png`、`artifacts/ownership-auto.png` 和 `artifacts/ownership-record.png`。

# 批量推理、RAVE 和地盘变化（2026-12-26）

在 Mac 的 Chromium 上以 Metal 运行 WebGPU。用构建后的真实 Worker 检查 b6、b10、b15、b20 的 9、13、19 路空盘，均返回合法着法与完整归属数组。一次快速档抽样中 b20 首次加载和 9 路推理合计约 4.1 秒，复用会话的 19 路 24 次搜索约 432 毫秒，每批最多 4 个局面。RAVE 19 路快速档在约 240 毫秒完成 17 次模拟。未测实体 iPhone 的 Safari、持续耗电、发热或棋力段位。

在 /offline/ 子路径 [下载并试算 b20](artifacts/b20-ready.png)，断网刷新后仍可对局。[小弈讲解](artifacts/ownership-coach.png)可切换[落子前](artifacts/ownership-before.png)和[落子后](artifacts/ownership-after.png)，退出还原实战，存档不变。检查了[短屏](artifacts/ownership-small.png)、[名局第 92 手](artifacts/ownership-record.png)。另用本机中文语音以 1.5 倍速度播放，[讲到 R16](artifacts/ownership-spoken.png)时绿圈标出 8 个空点，暂停后标记清空。浏览器静音，未评价发音。Pixi 测试页快速落子与撤销后，李世石对 AlphaGo 第一局第 180 手画布截图与升级前一致。

npm run check 通过 299 项单元测试和生产构建。浏览器回归 22 项初跑通过 21 项，发现 b6 标准档批次只有 1，调整后串行与并行测试中抽取的 5 项复测全部通过。可用 REQUIRE_GPU=1 node --test browser/territory.test.mjs 检查 WebGPU 是否实际启用。

# 手机陪练、试走与名局播放器（2026-12-26）

[陪练](artifacts/coach-play-390.png)与[横屏](artifacts/coach-play-844.png)在 10 种 Chromium 视口检查棋盘、讲解与操作是否同屏，最小竖屏 320 × 568。长讲解按整行翻页。[试走](artifacts/coach-rehearse.png)中点已占位置会提示重选，换点和取消都不改存档，确认后才触发陪练应手。触摸测试另检查了演示暂停后恢复原局。

[播放方式](artifacts/player-modes.png)覆盖逐手、精华、[猜棋](artifacts/coach-quiz.png)和纯回放。390 × 844 触摸视口使用本地中文语音和 1.25 倍速，观察到 [D4 试演](artifacts/player-voice.png)时实战游标仍是 1，讲完进入第二手，暂停后实战有两颗子。375 × 667 模拟无中文语音时，[字幕](artifacts/player-touch.png)和演示继续推进。暂停后切谱，进度保持在新谱第 0 手。浏览器静音，未核对真机扬声器时延、发音和移动系统语音权限。精华按棋形事件选取，未校验胜率变化。

npm run check 通过 296 项单元测试和生产构建。33 项浏览器用例并发运行通过 31 项，期间 Vite 缓存重命名冲突，眼形和延迟应手测试超时。串行复测这两项及 5 项手机和讲解用例全部通过。另检查 Pixi 测试页快速落子和撤销，李世石对 AlphaGo 第一局第 180 手画布截图与改动前逐字节一致。

# 新局、单页导航与 AI 分档（2026-12-26）

Chromium 触摸视口下，在 [390 × 844 新局](artifacts/new-game-mobile.png)选择 13 路和挑战，浏览器返回后核对原局存档未变。在 [320 × 568 短屏](artifacts/new-game-small.png)滚动到深入档后取消，仍保留两颗棋子。短屏表单需要滚动。切换自由对弈、[棋谱菜单](artifacts/record-picker-mobile.png)再前进和后退，棋盘画布保持挂载。

对局使用本机规则，[棋谱讲解](artifacts/ai-settings-mobile.png)选择 b15 深入，手动下载并通过试算。核对两边实际引擎，刷新设置地址后复查各自选项。[通用](artifacts/preferences-general.png)首次安装无更新误报。b6、b10 和 b15 各在 9、13、19 路运行浏览器推理。未测试实体手机耗电、速度或段位。

本地 npm run check 通过 294 项单元测试及生产构建。浏览器回归 29 项通过，调整导入文件名和更新提示后复测 14 项通过，其中含 2 项 Pixi 生命周期测试。另在 Pixi 测试页快速落子、撤销并查看李世石对 AlphaGo 第一局第 180 手。

# 名局回响 · 自动讲解（2026-12-26）

在 Chromium 的 390 × 844 触摸视口，点一次[自动讲解](artifacts/coach-auto.png)，实测中文语音依次触发第一手讲解和三手试演，棋谱游标仍为 1。末句结束后恢复实战，再进入第二手朗读，暂停后保留第二手。测试使用静音浏览器，未测实体手机的语音权限及扬声器延迟。重新启动时从当前手开头讲起。

可控语音事件覆盖普通自动回放切换、延迟结束、暂停后的旧回调、语音报错、手动前进和棋谱末尾。模拟无中文语音时检查了文字与棋盘演示、拖动至第 46 手、更换棋谱和收起小弈。[小屏回放](artifacts/coach-record-small.png)检查了 320 × 568 同屏布局。

# 小弈 · 同步朗读、候选评分与名局讲解（2026-12-26）

在 Chromium 的 390 × 844 触摸视口，用系统中文语音的实际 start 事件检查[应对变化](artifacts/coach-spoken.png)。E4 作为最后一气出现时仍有 6 子，作为应手再次读到时增至 7 子，随后白 D6、黑 E3，播放结束回到 6 子。另用可控语音事件检查中途停止、过期回调及存档不变。测试浏览器静音，未评估发音或实体手机的扬声器延迟。未安装本地中文语音时仍可点「演示」。

[名局回响](artifacts/coach-record.png)与[短屏翻页](artifacts/coach-record-small.png)核对了 19 路实战第三手、候选和实战第四至第五手，返回后游标仍在第三手。搜索候选的支持度为访问次数加 0.5 倍策略先验，除以最高支持度换算为百分制，最多标三点。单一教学建议按首选 100 分标记。推荐分不表示胜率或棋手意图，超出搜索树的后续应手使用本机示例。

本地 292 项单元测试通过，陪练与验收浏览器测试共通过 17 项，含单独启用的构建子路径测试。另检查了 Pixi 测试页快速落子、撤销和李世石对 AlphaGo 第一局第 180 手的密集棋形。

# 小弈 · 棋盘联动与引擎下载（2026-12-26）

[讲解定位](artifacts/coach-guide.png)和[陪练对局](artifacts/coach-play-390.png)使用 Chromium 手机尺寸视口。验证同一坐标只生成一个棋盘标记，点文字定位和按顺序演示不落子，试下和返回保留原局。另在 Pixi 测试页快速落子、悔棋并查看李世石对 AlphaGo 第一局第 170 手的连线。

[手动下载](artifacts/coach-download.png)测试先断网使两级模型加载失败，再联网重试，校验进度条到达 100%，使用新 Worker 试算 b10，断网刷新后再次用 b10 对弈。更新测试检查独立引擎缓存保留。两种网络在 9、13、19 路均通过推理测试。尚未在实体手机上测试，浏览器清除站点数据或回收存储后需重新下载。

# 小弈 · 连续几手的意图与应对（2026-12-26）

[救棋示例](artifacts/coach-response.png)中，白棋先后下 D5、E6、F5，黑 E5 只剩 E4 一气。试下 E4 后黑棋有三气。另一条变化演示黑棋停一手，白 E4 提掉一子。两条变化均验证返回后存档不变。另测直接长出为禁入点、反提可救，以及阻挡小飞的一条路线仍留有其他路径。

以 16 局内置 SGF 的 2,379 个局面逐手调用本地讲解，检查落点、停手后提子分支和原棋盘。1,297 个局面给出具体试下点，均通过合法性检查。342 个局面提供「不救会怎样」，均可实际提子。核查不涉及全局最优性或棋手真实意图。陪练模式另使用 KataGo 搜索树中的后续着法。对弈手机截图见[竖屏](artifacts/coach-play-390.png)和[横屏](artifacts/coach-play-844.png)。

# 小弈 · 手机同屏对弈（2026-12-26）

[竖屏对弈](artifacts/coach-play-390.png)和[横屏对弈](artifacts/coach-play-844.png)使用 Chromium 的手机尺寸视口。旧线上版在 390 × 844 下实际对弈 10 手，页面高 1075 像素。新布局在同尺寸下页面高 844 像素，棋盘宽 374 像素。短屏点「提问」切换输入框，超长讲解点页码翻页。

运行生产构建和 `node --test browser/coach.test.mjs`，5 项通过。对弈与名局回放覆盖 320 × 568 至 430 × 932 以及 568 × 320 至 844 × 390 等 10 种尺寸，检查页面滚动距离、内容高度、操作按钮和讲解区域。使用真实 b10 应手，另用加长文本验证翻页不移动棋盘。未在真实 iOS 或 Android 设备验证软键盘、字体放大及浏览器地址栏行为。

# 小弈 · 本机分析与试下（2026-12-25）

[手机端数气](artifacts/coach-hint.png)和[桌面端复盘](artifacts/coach-review.png)取自 Chromium 实测。九路棋中黑 E5 仅剩 E4 一气。第 7 手黑下 G3，白下 E4 提掉黑子。对比试下黑 E4 后，黑棋增至三气。试下、退一步、回到原局、跳转专项练习均不改写原自由对局。

- `npm run check` 通过类型检查、286 项测试和生产构建。
- `YIYIGO_BROWSER_PREVIEW=1 node --test --test-concurrency=1 browser/coach.test.mjs browser/acceptance.test.mjs browser/replies-pwa.test.mjs` 通过 15 项。验证两种模型在 9、13、19 路实际推理，开发版 b6 陪练与名局分析、生产版子路径、已缓存 b10 离线刷新、无缓存降级、取消旧应手、存档与 PWA 更新。断网降级用例预期记录两次模型读取失败。
- 实施期间另跑 `YIYIGO_BROWSER_PREVIEW=1 npm run test:browser` 通过 13 项，包含课程通关及快速回放。与上面的验收用例有重叠。

未在真实手机上测功耗、长局性能或中文朗读，未与原生 KataGo 逐点对齐。简化的区域和征子特征、有限搜索及未判死活的终局粗计会影响评估。

# 答对后的棋盘演示（2026-12-15）

[手机端应手示例](artifacts/teaching-success-mobile.png)展示第 02 课提子后白转到右上，接下来黑可以占左上。Chromium 以 390 × 844 视口测试暂停、逐手前进、回退和继续。确认第三步出现时仍在原题，读完后才进入默认 1 秒跳题倒计时。覆盖刷新续看、手动跳题和关闭自动继续。尚未做真机试课。

遍历 181 个正确答案的 476 个画面，检查标记、行棋方、合法性、题库原有应手及盘面隔离。用内置的 9、13、19 路 SGF 核对实战变化。修正 Mini-Go 1987-10-10 第 20 手为 H2。教学示例只给出一种可行变化。

本轮通过 npm run check（282 项）、test:browser（13 项）、test:pixi（3 项）、test:pwa（1 项）。

# 错题演示与重试（2026-12-13）

[手机端应手示例](artifacts/teaching-reply-mobile.png)显示黑走 A9 后，白在 E6 逃出，三处绿圈是新的气。Chromium 模拟 390 × 844 视口，测试错手、暂停、逐步查看、自动恢复四颗原始棋子、清除标记与再次答题。数气答错会标出七口气。

遍历课程中 21,543 种非答案输入，验证标记位置、应手合法性与原题完整性。另测提子、逃跑、打吃方向、劫禁以及摆谱偏差。规则合法性不保证示范应手全局最优。尚未做真机试课。

本轮通过 npm run check（280 项）、test:browser（13 项）、test:pixi（3 项）、test:pwa（1 项）。

# 分步演示与换图练习（2026-12-13）

39 课共 144 步。课程测试按围棋规则逐步重放，检查标记位置、气、提子以及演示末图与第一题不同。浏览器逐课看完演示、清除讲解标记并完成练习。另测刷新续看、演示期间点棋盘不会落子、提子后退回上一步、回看与跳过。

[手机首步](artifacts/teaching-basics-mobile.png)只圈出一个交叉点。[桌面提子课](artifacts/teaching-desktop.png)标出白棋的两口气。使用 Chromium 模拟手机尺寸，尚未做真机和初学者试课。

本轮通过 npm run check（278 项）、test:browser（13 项）、test:pixi（3 项）、test:pwa（1 项）。

# 学围棋互动课程（2026-12-13）

[第一课](artifacts/teaching-basics-mobile.png)从蓝圈标出的交叉点讲起。[手机标记工具](artifacts/teaching-marks-mobile.png)测试在同一局面标字母和图形，验证棋子数不变。自由对弈另测字母和数字编号、颜色、撤销与清空标记，原局存档不变。

课程目录按[手机两列](artifacts/teaching-catalog-mobile.png)和[桌面三列](artifacts/teaching-catalog-desktop.png)验收，检查各卡片文字和进度条没有溢出。浏览器测试还覆盖默认 1 秒跳题和从专项搜索直达双打吃题。

手机视口另测题号跳转、暂停倒计时、自动跨课、刷新后进入下一题和延迟偏好保留。

在 Chromium 逐题完成 39 课的 157 项练习，包含 20 手摆谱和胜负判断。每课首题检查图解可见，另测旧存档中的分眼、劫争与摆谱题号迁移。单测从教案枚举多个答案、错误应手、禁入点和打劫，核对真实棋谱前缀与终局分数。

整局测试分别进入 08、19、27、37 课，验证提前停着不能完成、续下、封边和确认数棋。四盘使用同屏双人固定走法。另测 9 路真人执黑与 Worker 应手、刷新后续局、两种解法、猜棋后恢复原谱、手机 19 路放大。截图见[桌面首题](artifacts/teaching-desktop.png)和[手机实战](artifacts/teaching-mobile.png)。

通过 npm run check、YIYIGO_BROWSER_PREVIEW=1 npm run test:browser、npm run test:pixi 和 npm run test:pwa。已有 PWA 测试覆盖离线和更新生命周期。尚未做真人学习效果评估或与主分支的操作延迟对照。终局由学员选择死子，软件按面积试算。

# 回放键盘快捷键（2026-12-01）

名局回响支持左右键步进与空格切换自动回放，复用现有回放按钮逻辑。排除教学、自由对弈、弹窗、表单输入和棋盘焦点，保留既有控件行为；忽略修饰键组合、输入法组合和空格重复按下。按钮提供快捷键提示。

类型检查与 `git diff --check` 通过。`node --test --test-name-pattern='replay keyboard shortcuts' browser/acceptance.test.mjs` 在真实 Chromium 中验证步进、自动播放前进、暂停后停留、长按空格、回放按钮焦点、滑块和棋盘方向键、弹窗以及自由对弈模式隔离。

# 交互体验与重复工作优化（2026-12-01）

本节记录回放与键盘交互优化的验证结果。

- 回放进度条在一帧内只处理最后一次输入，松手和键盘确认立即完成跳转。上一手、下一手和自动回放先完成待处理跳转；换谱后旧请求不能操作新棋谱，离开回放取消请求。
- 交叉点的位置与大小只在创建时写入，标签仅更新实际变化的点。键盘移动只调整新旧焦点的 Tab 顺序，新增 Home/End 行首行尾与 Ctrl+Home/End 棋盘首尾定位。
- 回放滑块提供完整手数的 `aria-valuetext`，没有棋谱时移除旧值；棋盘提供键盘操作说明。

## 验证与限制

`npm run check` 通过 237 项 Node 测试、类型检查和生产构建。`npm run test:browser` 通过 9 项，默认跳过的生产子路径项另外通过 `YIYIGO_BROWSER_PREVIEW=1 node --test --test-name-pattern='built subpath' browser/acceptance.test.mjs` 验证。`npm run test:pixi` 通过 3 项，覆盖真实棋谱、触摸与键盘、静置停绘和资源销毁。生产构建的 `browser/replies-pwa.test.mjs` 也通过。

新增 `browser/interaction-work.test.mjs` 已纳入 `test:browser`。它验证最终盘面、快速步进顺序、换谱竞争、模式切换、快捷键与单一 Tab 入口。测试首次用“十手最多改变十点”的错误预期失败，随后改为对比真实盘面差异，计入提子。既有 SGF 键盘回放测试暴露了提交时机，使用 `change` 完成待处理跳转后通过。

工作量对比在同一 Chromium/SwiftShader、减少动态模式下完成。19 路真实棋谱从第 140 手开始，在同一任务内连续输入第 145 至 150 手。前后各重复五次，每次最终布局都一致。每组绘制提交由 6 次变为 1 次，标签写入由 2166 次变为 11 次，Tab 顺序写入由 2166 次变为 0 次。各组计数完全相同。11 个变化点包含提子，不是遗漏落子。原始计数保存在 [优化前](artifacts/interaction-before.json) 与 [优化后](artifacts/interaction-after.json)。

这些是可重复的工作计数，不是耗时或硬件帧率基准。输入是确定性的同帧突发，不能据此宣称所有真实拖动都提升六倍。生产子路径和离线检查另外运行；本轮未重新测量网格建模耗时或真机触屏延迟。

目视检查了 [桌面 19 路回放](artifacts/interaction-desktop.png) 与 [390px 手机布局](artifacts/interaction-mobile.png)。棋盘、棋子与连接保持完整，手机回放按钮和进度条可见，无横向溢出。本轮不修改网格、材质和连接形态。

独立复核发现并修复了旧回放请求污染新棋谱以及无棋谱时残留朗读手数的问题。决策记录和本轮测试日志在 `.audit/ux-performance.tsv` 与 `.audit/ux-*.log`，不要求提交这些工作记录。

完整测试组在最后的朗读属性清理前运行；清理后重新通过新增交互浏览器测试和包含类型检查的生产构建，发布前再次通过完整 `test:browser`。独立代码复核的浏览器运行被其沙箱阻止，本会话的浏览器运行已获准并通过。另一个模型核对了记录并纠正证据链接；可用模型均属 GPT 家族，没有跨模型家族复核。

# 第二轮：裁剪合并与临时分配优化（2026-12-01）

本轮与上一轮优化一并提交，尚未推送或部署。

- 同色轮廓作为可重叠 MultiPolygon，一次与棋格矩形求交，替代逐个轮廓求交后再求并集；全在格内时直接求并集，避免引入无用边界。使用已安装 polygon-clipping 0.15.7 文档明确支持的重叠 MultiPolygon 输入语义。
- 三角细分改用标量坐标，移除每次中点分裂与三角入口的 Point 数组分配；保持算术顺序、最长边选择、递归顺序和深度上限。
- 顶点局部查询使用数值键的嵌套 Map，避免逐顶点拼接坐标字符串；连接命中结果显式构造字段，避免对象展开。

## 本轮交替测量

基线是本轮开始前的第一轮优化工作区，**不是 `991d85f`**。双方源码 SHA-256、Node/CPU、原始样本与 P95 保存在 `artifacts/pixi-mesh-round2.json`。同一进程交替 AB/BA，每阶段预热 5 次；冷建模 15 样本，缓存检查 100 样本，过渡帧 30 样本。无其他测试同时运行。下表为 CPU 网格中位数 ms（上一轮 → 本轮）：

| 棋谱，第 150 手 | 冷建模 | 缓存检查 | 下一手过渡 |
| --- | --- | --- | --- |
| 古力 | 87.487 → 78.102 | 0.271 → 0.270 | 2.761 → 2.555 |
| 赵治勋 | 89.364 → 80.249 | 0.267 → 0.264 | 10.829 → 10.116 |
| 李昌镐 | 83.901 → 75.578 | 0.197 → 0.197 | 5.224 → 5.079 |

冷建模进一步降低约 10%–11%，过渡帧降低约 3%–7.5%，缓存命中基本持平。没有降低采样密度、像素预算或三角形数量。冷建模仍需约 76–80ms；数据仅包含 CPU 网格，不含规则分析、GPU、DOM，不代表整页 FPS 或真机功耗。

## 本轮验证

- `npm run check`：类型检查、237 项 Node 测试和生产构建通过。
- 新增三份密集实战第 150 手及下一手 1.12/1.35/2 秒的冻结参考对照：位置与三角索引完全一致，高度/法线误差 ≤1e-5。原有 64 棋形、边界/半格平移、尺寸/细分精度变化、clear 后重建检查继续通过。
- 实战顶点数/三角形数保持一致：古力 51997/86066，赵治勋 54776/90988，李昌镐 54071/90444。
- acceptance + Pixi 首页/生命周期 + 构建子路径：12 项浏览器验收全部通过；覆盖实际像素、触控/键盘、快速悔棋、停绘、资源销毁和纹理/棋线失效。
- 新生成的桌面 `artifacts/home-pixi-19.png` 与 `991d85f` 对应截图字节一致；目视检查最新手机截图，棋盘、连接及控制区完整。最新截图与实际像素报告沿用 `home-pixi-*` 文件。

---

# Pixi 算法与重复提交优化（2026-12-01）

清理已提交为 `991d85f`。本节优化与第二轮一并提交，尚未推送或部署。

## 审查发现与修改

- 原 `SurfaceMeshBuilder` 对每个棋格过滤全盘棋子/连接，缓存命中仍执行 O(棋格数 × primitive 数) 扫描，并在多个覆盖格重复序列化同一记录。现改为局部空间分配，每条记录只序列化一次；保持原 primitive 顺序、行优先网格顺序与缓存失效语义。
- 顶点求值重复计算同一连接的长度、方向和根部位置，现按局部连接预计算，保持截面公式、采样密度与浮点运算语义。
- 棋局更新重复调用相同 `setView`，导致静态棋线重建；增加视图和尺寸相等检查。缓存命中时原先仍采样并上传棋子生命值纹理，现随几何缓存命中一起跳过。

## CPU 基准

在本机 Node 24.15 / Apple M2 Pro，旧实现取自 `991d85f`；同一进程交替 AB/BA，三个真实棋谱第 150 手及下一手过渡。各阶段预热 5 次，冷建模 15 样本、缓存检查 100 样本、过渡帧 30 样本。以下为中位数 ms（旧 → 新）：

| 棋谱 | 冷建模 | 缓存检查 | 过渡网格 |
| --- | --- | --- | --- |
| 古力 | 86.720 → 83.222 | 0.707 → 0.274 | 3.225 → 2.599 |
| 赵治勋 | 92.339 → 87.982 | 0.623 → 0.235 | 11.410 → 11.054 |
| 李昌镐 | 90.071 → 84.923 | 0.589 → 0.223 | 6.223 → 5.422 |

缓存检查降低约 61%–62%，过渡网格降低约 3%–19%，冷建模降低约 4%–6%。顶点数与三角形数保持一致。完整样本与 P95：`artifacts/pixi-mesh-optimization.json`；复跑入口：`npm run bench:surface`，基线比较方法见 README。

仅测 CPU 网格，排除规则分析、GPU 上传/绘制和 DOM；不代表完整 FPS、移动端性能或功耗。冷建模仍约 83–88ms，多边形合并/裁剪与三角化仍有开销，本轮没有通过降低细分精度换速度。

## 验证

- `npm run check`：类型检查、236 项 Node 测试、生产构建通过；基准脚本另行严格类型检查通过。
- 冻结参考验证完整 64 例的轮廓和三角索引一致、高度/法线误差 <1e-5；新增边界、半格平移、9/13/19 尺寸切换、细分精度变化及 clear 后重建用例。
- 构建子路径 + acceptance + Pixi 首页/生命周期：12 项浏览器验收全部通过，包括 Worker、存档、导入导出、64 例实际像素、触摸/键盘、静置停绘、快速悔棋和资源销毁。
- 新增真实 renderer 计数验证：同一局面 4 次重绘，棋线重建/棋子纹理更新均为 0；落子更新纹理，平移/尺寸/棋盘路数变化正确重建棋线。
- 查看新生成的 `artifacts/home-pixi-19.png` 与 `artifacts/home-pixi-mobile.png`，棋子、连接、坐标与控制区完整；未改变着色器、像素预算或网格细分精度。报告为 `artifacts/home-pixi-validation.json`。

---

# Three/Babylon 历史后端清理（2026-12-01）

- 删除 Three 棋盘、棋桌、光线求交/阴影/材质、Babylon 对比实现及其专属页面与 GPU 测试；删除未使用的 Pixi 原型转发和重定向入口。
- `three`、`@types/three`、`@babylonjs/core` 及失去用途的间接依赖已从 npm 锁文件移除。源代码、测试和依赖图不再引用这些引擎。
- 保留规则、连接 CPU 截面与几何断言、64 份 SGF、独立案例排布和真实棋谱过渡测试。冻结网格与截面基准迁入 `tests/reference/`，不进入生产入口。
- 删除 `surfaceModel` 未使用的 previous 参数及调用端无效棋盘复制；启用未使用变量/参数检查，并把 `dev/` 的纯数据辅助代码纳入类型检查。
- `npm run check`：类型检查、235 项 Node 测试和生产构建通过。比原有 258 项少 23 项，删除的是已移除后端的相机、阴影、纹理资源和无调用肩部算法测试。
- 浏览器联合验收：13 项通过，1 项布局截图在 Chromium 内超时；单独重跑布局测试通过（约 3 秒），未改断言或放宽超时。合计 14 个不同用例最终通过：正式游戏/Worker、生产子路径、9/13/19 棋谱、布局、Pixi 64 例像素、触控/键盘、停绘、快速悔棋、销毁与 PWA 离线/更新。
- 目视检查新生成的 `artifacts/home-pixi-19.png` 与 `artifacts/home-pixi-mobile.png`：棋子与连接清晰、棋盘及控制区完整；本轮未修改 Pixi 着色或布局。实际像素/停绘报告在 `artifacts/home-pixi-validation.json`。
- 二次清理审计：29 个源码模块均可从生产入口到达；相对模块引用及 Worker 入口可解析，依赖树无 Three/Babylon 或缺失/无效依赖，构建与 Vite 缓存未发现旧引擎文件。重新运行类型检查通过；修正气脉复核指南残留的已删除页面、54 例旧计数及旧展示方案。
- 本轮之前的设置更新已以 `72c07fc` 推送并部署，线上 `build-info.json` 已核对。Three 清理仍为本地改动，尚未提交或部署。未实测 iOS 真机；本机浏览器验收不代表所有设备性能。

以下为历史验证记录；其中被移除的 Three 开发页、命令和截图不代表当前可执行入口。

---

# 设置与手动检查更新（2026-12-01）

- 右上角“设置”中使用本次构建时间作为版本号，按北京时间显示到秒；版本随已加载的应用资源保留，离线也能查看。
- 新增“检查更新”：检查中禁用重复点击，等待新 Worker 缓存完成，再显示手动更新入口；离线、失败、无更新分别提示。保留确认、保存自由对局失败阻止更新、多标签页缓存保护。
- `npm run build` 通过；`node --import tsx --test tests/*.test.ts` 258 项通过。`npm test` 的 tsx CLI 在沙箱中无法创建 IPC，使用等效 Node 入口完成测试。
- `node --test browser/replies-pwa.test.mjs` 通过：生产子路径安装检查、版本展示、无更新、离线检查、通过按钮发现更新、取消/确认更新、存档失败、离线重载、多标签页与首次缓存失败。
- 目视检查 `artifacts/pwa-settings-desktop.png`、`artifacts/pwa-settings-mobile.png`：延续现有配色，版本与按钮清晰，窄屏无横向溢出，内容可滚动。没有改变棋盘渲染。
- 尚未部署；iOS 真机安装未实测。

---

# 代码审查修复验证（2026-11-30，发布前验证）

- 审查范围：最近发布的逐手教学/状态恢复、音效与 PWA。修复缓存配额失败丢失在线棋谱、多标签页更新破坏旧资源、更新前未校验存档成功、静音后异步补响和快速连续播放超出音源上限。
- 修复前新增用例复现 4 项失败（配额失败下丢失新棋谱/回退旧棋谱、多窗口旧资源丢失、静音后补响），修复后通过；另补并发声源上限测试。
- 类型检查与生产构建通过；最终全量 `node --import tsx --test tests/*.test.ts` 共 258 项通过。
- `browser/replies-pwa.test.mjs` 与 `browser/playthrough.test.mjs` 两个综合回归通过。生产构建测试实际打开两个标签页：一个更新后另一个不刷新，离线仍能读旧资源；关闭旧页后再次更新清理旧版本，保留其他应用缓存。
- 浏览器从教学页面进入更新：模拟 Storage 配额错误时更新被阻止、waiting Worker 不激活；恢复写入后更新成功，恢复的是原自由对局而非教学图。此前音效触发、逐手教学、离线 Worker、原局/存档恢复及首次缓存失败检查仍通过。
- 缓存保留策略：多窗口时暂留旧版本，在后续仅一个应用窗口时的激活清理；没有自动关页或强制刷新其他标签页。本节记录发布前验收；用户已授权提交部署。

---

# 本次验证：逐手应对、落子音、PWA（2026-11-30，发布前验证）

- `npm run check`：252 项单元测试、类型检查、生产构建通过。
- 现有 6 个浏览器综合用例通过（眼形、布局、Pixi 首页、生命周期与试玩）。新增 `browser/replies-pwa.test.mjs` 的生产子路径综合验收通过；最后的文案显隐和缓存错误修复后重新跑过完整构建及该综合验收。
- 三条七手变化全部合法；逐帧检查未误判两眼、提子数量（花五/刀五 2 子，花六 3 子）、提后重新入眼、前后寻步可重建。对两种颜色、8 种对称、9/13/19 路检查整条变化的合法性。
- 浏览器逐手前进至第七手、后退、从头看、返回先手比较与原局恢复通过；原局存档不变。桌面与 390px 手机实际截图已检查，按钮无横向溢出，逐手说明不会与本方先手说明混在一起。
- 音效：22050/44100/48000Hz 采样无削波、短衰减与确定性检查通过。浏览器确认播放真实 AudioBufferSource：开启声音试听和合法落子触发，停着/查看棋子/静音不触发。提供 `artifacts/stone-impact-preview.wav` 供试听；合成木质碰撞，不是实录音效。
- PWA：以生产构建挂载 `/yiyigo/`，Chromium 清单解析和可安装性检查无错误；图标尺寸、scope、缓存含 Worker 通过。真正断网后重载、恢复存档、离线陪练 Worker、离线教学、已缓存 SGF 回放、未缓存 SGF 明确提示均通过。
- 更新：新 Worker 等待确认；取消更新不刷新，接受后切换版本并恢复存档，更新后仍可离线重载。清理未触及模拟的其他应用缓存。首次预缓存失败时页面仍可落子，并给出失败提示。安装事件适配/用户取消路径通过模拟事件验证，未自动调用操作系统安装 UI。
- 静置 RAF/draw/upload 不增长；未引入自动播放循环。新截图：`eyes-replies-0/1/2.png`、`eyes-replies-mobile.png`、`pwa-settings-mobile.png`。
- 限制：逐手内容是示例线路，并非所有最佳应对或完整死活求解；PWA 安装入口由浏览器决定，iOS 真机添加/独立窗口尚未实测。开发服务器不注册离线缓存，需要生产预览或发布后使用。

---

# 本次验证：双方先手抢占眼形要点（2026-11-30，发布前验证）

- `npm run check`：247 项单元测试、类型检查、生产构建通过。
- 6 个浏览器回归套件通过：眼形、布局、Pixi 首页、生命周期和试玩；最终文案与分支重置调整后，再次运行眼形的 2 个综合用例。
- 新增规则用例覆盖花五、刀五、花六 × 黑白双方 × 8 种对称变换 × 9/13/19 路。核对对手颜色、受影响空点数量、不产生安全两眼、原局及分析对象不变；拒绝非候选、已有棋子、终局及历史重复局面。
- 浏览器实测双方分支往返切换、正确选中态、演示石数和存档不变、收起按钮、恢复自由对弈与回放进度、白方眼形的黑方抢点、键盘切换、手机触控、切换教学例子清除旧分支。对手分支静置时 RAF/draw/upload 均不增长。
- 已查看桌面花六和 390px 手机花五截图：白色虚线抢点子、红色叉号和绿色安全眼区能够区分，按钮与说明无横向溢出。截图为 `artifacts/eyes-opponent-0.png`、`eyes-opponent-1.png`、`eyes-opponent-2.png`、`eyes-opponent-mobile.png`；本方对比截图 `eyes-lesson-0/1/2.png` 已更新。
- 边界：只演示抢占要点这一手，没有多手死活搜索；破坏眼形不表示整块棋已经死亡，外部逃出、连接、劫和双活仍需另行判断。

---

# 本次验证：花五、刀五、花六与关键一手演示（2026-11-30，发布前验证）

- `npm run check`：类型检查、245 个单元测试与生产构建通过。
- `node --test --test-concurrency=1 browser/eyes.test.mjs browser/pixi-home.test.mjs browser/pixi-lifecycle.test.mjs browser/layout.test.mjs browser/playthrough.test.mjs`：6 个浏览器套件通过，无页面脚本错误。
- 眼形专项 17 项测试：三种新形在 9/13/19 路、黑白互换、8 种旋转镜像下识别，标准完整眼壁只给出正确要点；检查分眼数量、合法落子后的安全确认、悔棋、分析不修改局面、对手先占要点、边角、破口、终局和不安全支撑。边角不满足充分条件时保留未知，不把模板当作死活结论。
- 浏览器实际操作：三个教学例子的演示/收起、自由对局及存档不变、恢复真实棋谱的棋盘与手数、390px 手机触控与无横向溢出、键盘启动演示、白方眼形在黑方回合明确标注“假设白先”、实际落子清除演示。
- 三种演示静置采样期间 RAF / draw / upload 计数保持不变。Pixi 首页像素、战术提示、19 路、FPS、快速悔棋、提子资源回收与布局/试玩回归通过。
- 已查看实际桌面与手机截图。修正深色背景上演示说明和按钮文字的低对比度；演示时去掉重叠的气圈，绿色眼区及编号清楚可辨。保留棋子与气脉融合；没有新增持续动画。
- 新截图：`artifacts/eyes-lesson-0.png`（花五）、`eyes-lesson-1.png`（刀五）、`eyes-lesson-2.png`（花六）、`eyes-lesson-mobile.png`（手机）。原有 `eyes-*.png` 已刷新。
- 限制：仍是保守的纯空区域安全证明与本方一手候选，不是完整死活搜索；劫、双活、复杂外部接应和对手先手结果不下定论。教学演示使用虚线棋子，不改写真实对局。本节记录发布前验证；用户已授权提交部署，线上验收将在发布后单独进行。

---

# 本次发布验收：眼形提示与试玩交互修复

日期：2026-11-30。按用户要求合并发布眼形第一阶段与新局/回放交互修正。下方“本地未发布”描述为开发阶段历史记录，不代表本次发布范围。

发布前 `npm run check` 通过：238 项测试、类型检查和构建。联合运行 `browser/eyes.test.mjs`、`browser/playthrough.test.mjs`、`browser/layout.test.mjs`、`browser/pixi-home.test.mjs`、`browser/pixi-lifecycle.test.mjs`，5 项综合用例全部通过，含手机、眼形预览、两眼确认、取消新局、回放中新局、AI、64 棋形像素和静置/销毁检查。

眼形仍采用保守充分条件：不覆盖复杂劫、双活或五六点专门模板，不将未识别等同死棋。部署后另核对线上 build-info 与关键交互。

---

# 当前验收：多轮试玩后的交互修正

日期：2026-11-30。本轮实际通过浏览器操作 9/13/19 路各一轮桌面对弈，重复落子、连续悔棋和停着；另用手机触摸事件对三种尺寸各下六手并悔棋，最终各五子，无横向溢出。试用了棋谱首尾、自动回放、取消新局、回放中开新局及 AI 落子后整轮悔棋。

发现并修复：回放模式新局无效却关闭弹层；取消确认仍关闭设置；选择路数立即清盘；回放边界按钮不禁用。现在尺寸只作为新局选项，确认成功才关闭设置；从回放开新局会取消棋谱请求、停止自动回放、正确切回自由对弈，清空前检查保留的自由棋局。

- `npm run check`：238 项测试、类型检查与构建通过。
- `node --test browser/playthrough.test.mjs browser/layout.test.mjs browser/eyes.test.mjs`：3 项综合用例通过，覆盖三种路数、新局取消/成功、模式与 aria 状态、回放首尾、AI、眼形、手机布局。
- 定向浏览器回归 `failed storage|SGF setup|latest file|real Worker moves`：4 项通过，涵盖存档失败、SGF 导入导出、过期加载与 Worker 结果隔离。
- 手机触摸实测 9/13/19 路各落六子后悔一手，均剩五子；截图 `artifacts/playtest-touch-19.png`。另保存 `playtest-before-mobile.png`、`playtest-after-mobile.png`，实际查看修正后手机界面，棋盘和操作仍在首屏。

本轮只修改本地代码，未提交、未部署；线上仍为 `1bf74c7`。

---

# 当前验收：发布与本地眼形第一阶段

日期：2026-11-30。已提交并发布 PixiJS 首页版本 `1bf74c7df71c13038e7109a28f68490b3a96453a`；部署分支提交 `d8a7175`。线上 `build-info.json` 已确认对应源提交，实际浏览器验证首页 PixiJS 初始化、落子、16 局目录和 13 路棋谱载入，无页面异常。

随后开展的眼形改动仅在本地，未提交、未发布：纯规则分析位于 `src/eye-shapes.ts`，提示接入正式 Pixi 棋盘的选中层和“读懂这块棋”。基础模板只用于命名；两眼确认采用同一实际棋块的两个独立 vital 空区域充分条件，不把无匹配当作死棋。分眼候选使用合法单手模拟，不改动棋局。

- `npm run check`：238 项测试、类型检查与构建通过。新增 10 项测试包含 9/13/19 路、黑白互换、8 种对称、角边、外围缺口、敌子侵入、两个独立眼区、分析不修改棋局。
- `browser/eyes.test.mjs`：真实首页眼区、直三分眼预览、落子后两眼确认、撤回、提示开关、手机布局和静置无 RAF/绘制/上传增长通过。
- 原 `npm run test:pixi` 与布局回归在眼形接入后复核；详见本轮执行结果。截图 `artifacts/eyes-straight-three.png`、`eyes-split-preview.png`、`eyes-confirmed.png`、`eyes-mobile.png`，已实际查看分眼预览与确认截图。
- 未实现五/六点专门模板、完整死活搜索、劫与双活裁定；现阶段不宣称“后手必死”。两眼充分条件失败也不会输出死棋结论。

规则概念参考英国围棋协会：https://www.britgo.org/intro/intro2.html 。

---

# 当前验收：PixiJS 正式首页迁移

日期：2026-11-30。首页直接使用 `src/pixi/board-view.ts` 与 PixiJS WebGL 渲染器，接入棋盘优先布局、完整对弈/AI/存档/棋谱流程。旧 `/dev/pixi.html` 与 `/dev/pixi-compare.html` 跳转首页；原型控制器移除。Three 仅保留内部几何参考，不进入首页运行路径。

## 功能与表现

- 统一棋子/气脉网格、解析圆顶法线；木纹、坐标、星位、最后一手、共用气点、提子预览与打吃/断点/双打吃在正式棋盘显示。
- 双通道影响复用 `InfluenceTransition`，由低分辨率平滑纹理改变木色；没有三维桌面、棋盒和真实投影阴影。此为 2D 方案，不宣称与 Three 画面像素等价。
- DOM 落点保留鼠标、键盘与触摸；空点直接落子，棋子点击后保持关注。键盘左右移动不跨行。
- FPS 开关位于棋局设置；实际提交与 CPU 建模/提交采样，不代表 GPU 时间。静置、隐藏及离屏停绘；销毁移除观察器、回调与所有本地纹理/几何资源。
- 修复原型着色器 `uColor` 与 Pixi 内置 vec4 uniform 冲突，改为独立 `uSurfaceColor`；软件 WebGL 验收不再产生 GL_INVALID_OPERATION。

## 本轮验证

- `npm run check`：228 项测试、类型检查、生产构建通过。最后的坐标字号及关注保持调整后重新构建通过。
- `YIYIGO_BROWSER_PREVIEW=1 npm run test:browser`：18 项全部通过，无跳过；含正式首页落子像素、提子/悔棋、存档恢复、SGF 导入导出、异步竞态、AI Worker、生产子路径资源。历史 Three 几何页回归仍单独标识。
- `npm run test:pixi`：2 项综合场景通过；涵盖四类战术初始局面及实际落子、64 个棋形的全部棋子实际像素、9/19 路、鼠标/键盘/手机触摸、正 FPS 采样与归零、离屏停绘；另验收提子退场清理、快速落子/悔棋最终像素与干净重建完全一致、销毁后无 RAF/上传/绘制。
- `node --test browser/layout.test.mjs browser/game-catalog.test.mjs`：2 项通过；含 9/13/19 路切换、桌面及 360/390/768px 布局、弹层与焦点返回、旧 Pixi URL 跳转首页。
- `artifacts/home-pixi-validation.json` 中监控开启后的 1.5 秒静置采样：RAF、draw、upload、timer 计数前后一致，pending RAF 为 0。该结果来自本机 Apple M2 Pro / Chromium Metal，不代表所有手机的帧率或功耗。
- 实际查看 `artifacts/home-pixi-19.png`、`home-pixi-mobile.png` 与首页回放截图；完整盘面、控制条和提示无遮挡。布局测试同时保存了 atlas/roots/side/rapid 参考截图。

未部署。最终主入口为 `/`，无需进入原型页。

---

# 当前验收：棋盘优先界面

日期：2026-11-30。主页面取消常驻长侧栏与大标题，采用居中棋盘、顶部模式切换、下方紧凑控制条，以及设置/棋谱详情/棋形说明三个原生弹层。增加专注模式。保留原有 DOM 功能标识和规则、渲染实现。

- `npm run check`：228 项测试、类型检查、构建通过；生产 JS 仍有既有的大于 500 kB 提示。最终 CSS 调整后重新构建。
- `node --test browser/layout.test.mjs`：桌面与 390/360/768px 布局、常用操作首屏可见、无横向溢出、落子/悔棋、新局切换尺寸、回放、专注模式、弹窗来源、Esc 与焦点返回通过。
- `node --test browser/game-catalog.test.mjs`：主页面与 Pixi 的多尺寸棋谱回归通过。
- 对现有浏览器套件定向运行 `production GPU|SGF setup|failed storage|real Worker moves`，4 项通过，覆盖落子、存储失败、导入导出、设置弹层新局与 Worker 过期结果隔离。其余用例本轮未重跑；更新测试入口以匹配设置弹层。
- 实际查看 `artifacts/layout-review.png`、`layout-390-play.png` 和 `layout-check-atlas.png`；保存了桌面、移动端、棋谱详情及 atlas/roots/side/rapid 页面截图。棋盘与操作无遮挡，回放进度可直接使用。
- 未部署；当前首页仍为既有渲染器，独立 Pixi 页的 UI 本轮未改。

---

# 当前验收：多尺寸名局回响

日期：2026-11-30。棋谱从 3 局扩充至 16 局（9 路 4 局、13 路 4 局、19 路 8 局），共享 `src/game-catalog.ts` 供主页面与 Pixi 原型使用。主页面按路数分组；Pixi 使用中文标题、尺寸及来源信息，新增棋谱从第 0 手开始，原三局保留第 150 手的渲染验证起点。所有 SGF 本地加载，无运行时外部依赖。来源见 `public/games/SOURCES.txt`；原 Go Game Guru 授权与新增无评注记录分开显示。

- `npm run check`：228 项测试、类型检查、生产构建通过。新增测试对 16 局逐手验证，检查路数、手数和元信息，并验证导出重读及完整撤回。生产包仍有既有的 500 kB 大小提示。
- `npm run test:browser`：17 项通过，1 项生产预览子路径用例因未开启 `YIYIGO_BROWSER_PREVIEW` 按配置跳过；棋谱竞态、导入导出、Worker、资源清理与势场回归均通过。
- `node --test browser/game-catalog.test.mjs`：主页面 9→13→19 路完整回放与回到起点、许可切换；Pixi 9→13→19→9 路加载、下一手、撤回及 390px 无横向溢出通过。
- `YIYIGO_BENCH_GPU=metal npm run test:pixi`：战术提示、鼠标/键盘/触摸、64 个棋形、FPS 面板与静置停绘回归通过。
- 截图：`artifacts/catalog-main-{9,13,19}.png`、`artifacts/catalog-pixi-{9,13,19}.png` 和 `artifacts/catalog-pixi-mobile.png`。实际查看了主页面 13 路终局与 Pixi 手机页，棋盘、来源与操作区布局正常。
- 未部署。此轮为棋谱内容和入口扩充，主页面仍使用现有渲染器，Pixi 独立页面同步获得全部棋谱。

---

# 当前验收：Pixi FPS 性能面板

日期：2026-11-30。本轮在 `/dev/pixi.html` 右侧提示区底部加入「显示 FPS / 性能监控」开关，默认关闭；手机宽度显示在棋盘下方。使用 [stats.js 官方项目](https://github.com/mrdoob/stats.js) 的 Panel API，本地依赖锁定 0.17.0，无 CDN。检查后未采用 pixi-stats：该版本默认启动持续 RAF，并在 GL 原型层挂钩，不符合本项目按需渲染边界。

FPS 根据实际 `pixi.update` / `pixi.render` 提交采样，CPU MS 包含网格更新和渲染提交，不包含规则/提示分析，也不是 GPU 完成时间。短于 200ms 的活动显示采样中；最后一次提交后单次 300ms 超时切换为「0 FPS · 已停绘」，随后没有计时器轮询。关闭、页面退出会清理图表和待执行超时；隐藏/离屏立即标记停绘。

- `npm run check` 通过：227 项测试、类型检查与构建；生产 JS 哈希仍为 `index-MbnmGbKa.js`，既有大小提示未变。
- `YIYIGO_BENCH_GPU=metal npm run test:pixi` 通过，新增监控开启、实际过渡时正 FPS 读数、停止后 0 FPS、重复关闭/开启无图表堆积和开启状态下静置无 RAF/draw/upload/timer 增量的检查。沿用战术、64 棋形、键盘/触摸及手机布局回归。
- 实际查看 [运行面板](artifacts/pixi-fps-active.png)、[停绘面板](artifacts/pixi-fps-idle.png) 和更新的手机宽度截图。面板不覆盖棋盘或操作按钮。截图读数仅证明显示功能，不作为性能基准；监控本身有少量采样与图表开销。

未部署，未添加独立动画循环。以下为此前功能验收记录。

---

# 当前验收：独立 Pixi 棋盘与战术提示

日期：2026-11-30。按用户决定取消原型引擎对比，入口改为 `/dev/pixi.html`，旧对比地址跳转到新页；原型只创建一个 Pixi canvas，不导入 Three 对照渲染器。完整主游戏仍待迁移，本轮没有部署。

## 功能与规则边界

- 打吃：真实正交棋块仅剩一气时常驻琥珀色空心环及淡外缘；共享气点去重，关联的多块棋都可辨认。视觉包围空区不直接判为打吃或死棋。
- 断点：当前行棋方可合法占据的局部联系路线点，以分叉标记及相关端点提示。排除实连、已通过其他路径接通、占点、禁入、劫禁入及落子后端点已被提掉的情况。仅为局部候选，不声称必然切断或完成战术阅读。
- 双打吃：复制完整规则状态模拟合法落子，去重真实棋块，只计新进入一气状态的独立对方棋块；无关的既有打吃不参与计数。双环关联受威胁棋块和落子后的最后一气，不保证得子。同点双打吃优先于断点符号，避免提示重叠。
- 交互：指向预览，点击固定，按钮确认落子；可悔棋、棋谱前后手及重置。方向键选择、Enter 落子、Escape 清除，提供等效 DOM 提示点按钮及文本说明。触摸点击可固定并确认落子。打吃默认常驻，其余按需或由战术开关显示。
- 计算与渲染分离，预览按局面和交叉点缓存；Graphics 仅在提示/布局改变时重建。原型不持续闪烁或轮询。修复 9 路切到 19 路时 renderer 提前命中旧模型缓存导致漏画的问题。

## 验证

- `npm run check`：227 项单元测试、类型检查及生产构建通过。正式主入口产物仍为 `index-MbnmGbKa.js`，原有 500 kB 提示未变。
- 8 项新增战术测试覆盖 4 个独立 SGF 案例、共享最后一气、提子/悔棋、双打吃最后气坐标、同块多面接触、无关旧打吃、实连/绕路接通、占点/越界/自杀/劫/终局、黑白互换、四向旋转、角边及视觉包围空区反例。
- `YIYIGO_BENCH_GPU=metal npm run test:pixi` 通过。隔离 Chromium / Apple M2 Pro：验证旧链接跳转、单画布、琥珀提示的实际像素、4 个战术案例的鼠标预览/落子/悔棋、键盘操作、劫禁入禁用按钮、64 个棋形真实棋子像素、密集真实棋谱、390px 布局、触摸事件和减少动态模式。没有读取个人浏览器资料。
- 开启密集棋局战术提示后，1.5 秒静置观察的 RAF、WebGL draw/upload、pending 均无增量；记录见 [pixi-tactics-validation.json](artifacts/pixi-tactics-validation.json)。短观察不是功耗或发热结论。
- 保存并目视检查 [打吃](artifacts/pixi-tactics-atari.png)、[双打吃预览](artifacts/pixi-tactics-double-atari-preview.png)、[断点](artifacts/pixi-tactics-cut-preview.png)、[密集棋局](artifacts/pixi-tactics-dense.png)、[手机宽度](artifacts/pixi-tactics-mobile.png)。棋子与空点可见，标记区分明确；密集列表限制高度滚动，默认不开启全部候选。标记是静态的，不掩盖落点中心。
- 重新保存并查看 `pixi-tactics-check-*` 主页面、案例总览、根部、侧视和快速反转页。总览 84/84 棋子可见；快速反转页报告残差 0。这是视觉检查，不替代完整主游戏浏览器验收。

## 限制

本轮完成独立原型的战术交互，不包含正式游戏 AI、存档、势场和完整 UI 的 Pixi 迁移。断点是基于局部路线的候选，尚无征子/死活等多手搜索。手机宽度与触摸为 Chromium 模拟，非真实手机性能验收；未重跑 10 分钟整机静置、Safari/Firefox 或全部主游戏浏览器测试。此前根部网格明暗细碎问题仍保留为后续视觉优化项。

---

# 当前验收：Pixi CPU 优化与根部明暗对照

日期：2026-11-30，仅本地，**未部署**。保留正式 Three.js 和冻结旧 Pixi；新旧入口 `/dev/pixi-compare.html?reference=pixi`，默认入口仍对照 Three。旧截图/报告归档在 `artifacts/pixi-baseline-2026-11-29/`。

## 按官方 skill 执行

通过用户指定的 `npx skills add https://github.com/pixijs/pixijs-skills --agent codex --yes` 安装工作区 `pixijs`、`pixijs-3d`。本次为二维原型，使用 `../.agents/skills/pixijs/SKILL.md`：修改前完整阅读 application、ticker、events、scene-mesh、custom-rendering、performance、scene-graphics、core-concepts、scene-container、scene-sprite 及 Mesh/application-options 子页，完成对应静默失败项检查。

采用异步 init、明确只选 WebGL（自定义 shader 仅提供 GLSL）、显式 shader resources/uniform 类型、单一手动渲染入口、复用 Mesh/Geometry、释放独占 GraphicsContext；两套 Pixi 同时存在时不销毁全局共享资源或停止全局 ticker。保留版本锁定及 scheduler/event 解除自身订阅的停绘方案。

## 实现与测量

- 顶点的高度和法线共用一次局部最高表面查询，只为实际最高连接计算导数；连接轮廓、命中、切断和交叉检查共用一次截面计算，避免反复调用相同曲面函数。顶点缓存改为量化数值双层 Map，减少字符串格式化开销。
- 没有降低画布像素或轮廓精度。新增 64 个案例与全部动作中间帧的冻结版本对照：坐标和三角索引完全一致，高度/法线误差小于 1e-5。
- 根部光照从插值高度阈值切换为解析棋冠到连接法线的连续径向过渡；过渡范围止于半格以内，避免相邻格交换处出现跳变。黑棋额外高光只作用在棋冠，避免把连接网格误差放大。删除 GPU 不再使用的高度属性上传。

隔离 Chromium / ANGLE Metal / Apple M2 Pro，最终测量与其他回归串行执行。赵治勋第 150 手每轮新建空缓存，再以第 151 手的 21 个连续时刻更新；2 轮预热后保留 7 轮 AB/BA 顺序交替样本。这里的“冷”是网格缓存为空，不含浏览器启动或 JS 首次编译；数据仅为 CPU geometry，不包含规则分析、GPU 提交或完整游戏帧。

| 版本 | 工作负载 | 样本数 | 中位数 | P95 |
| --- | --- | --- | --- | --- |
| 旧 Pixi | 冷缓存建模 | 7 | 161.1 ms | 183.0 ms |
| 旧 Pixi | 连续动态更新 | 147 | 15.9 ms | 18.2 ms |
| 新 Pixi | 冷缓存建模 | 7 | 84.5 ms | 90.9 ms |
| 新 Pixi | 连续动态更新 | 147 | 10.2 ms | 11.4 ms |

冷建模中位数降低约 48%，动态更新中位数降低约 36%；动态 P95 仍高于桌面 8 ms 目标。7 个冷样本的 P95 实际接近最大值，不代表大量设备的统计结果。报告含完整样本：[pixi-optimization.json](artifacts/pixi-optimization.json)。

## 验证与剩余限制

- `npm run check`：类型检查、219 项单元测试、生产构建通过。生产 JS 仍为 `index-MbnmGbKa.js`，619.13 kB / gzip 162.02 kB；既有 500 kB 提示未变。
- `YIYIGO_BENCH_GPU=metal npm run test:pixi` 与 `npm run test:pixi-optimization` 串行通过。覆盖 64 例实际棋子像素、6 组过渡、快速反转精确复原、测量取消和分辨率预算。两套 Pixi 同屏在 1.5 秒静置观察中 RAF/绘制/上传/pending 均无增量；这是短期停绘证据，不能证明整机功耗下降或用户发热已修复。
- 实际检查 [多根交汇新旧](artifacts/pixi-optimized-crowded-hub.png)、[实连黑棋](artifacts/pixi-optimized-line.png)、[三白交汇](artifacts/pixi-optimized-three-around.png) 与真实棋谱截图。黑棋圆顶层次更明显，根部过渡较平顺，但多根交汇白棋近景仍有细小明暗碎片，连接网格插值仍需继续改进；**不判定最终视觉验收通过**。
- 本轮重新保存并查看正式主页面、案例总览、根部/侧视、快速反转页截图；原版总览 84/84 棋子可见，快速反转页报告残差 0。未重跑历史 10 分钟整页静置与全部 18 项浏览器验收，不把历史结果当作本轮结果。真机移动端/Safari/Firefox、系统能耗和完整 Pixi 游戏仍未验证。

---

# 当前验收：静置调查与 PixiJS 融合原型

日期：2026-11-29，仅本地，未切换默认引擎或部署。正式入口仍为提交 `3cfb9f5` 的 Three.js 实现，生产 JS 构建哈希仍为 `index-MbnmGbKa.js`。本轮完成完整页面静置探针与独立 2D 融合候选，不代表完整 Pixi 游戏已完成。

## 静置调查：本机未复现持续绘制

隔离 Chromium、ANGLE Metal / Apple M2 Pro、1280×960、正常动态设置，无个人浏览器资料。探针在脚本加载前观察 RAF、WebGL 绘制/上传、计时器与实际运行的 DOM 动画；探针不创建页面侧轮询，等待由 Node 执行。

- 开发完整页面：空盘、赵治勋第 150 手、鼠标停在棋盘上，各等待过渡/呼吸结束后观察 60 秒；绘制、上传和 RAF 均无增量。离屏与返回各观察 5 秒，同样停绘。原始报告：[短场景](artifacts/idle-page-baseline.json)。开发服务器的少量计时器回调与 Vite 环境有关，不能据此称正式页持续动画。
- 正式构建：前置场景为 1/1/1/5/5 秒，随后第 150 手完整页面连续静置 **600 秒**。RAF 545→545、WebGL 绘制 24257→24257、上传 843→843、计时器 0→0、待执行 RAF 0、活跃 DOM 动画 0。CDP 的 ScriptDuration 增量为 0 秒，TaskDuration 增量约 0.0644 秒，JSHeapUsedSize 增量 8412 字节（包括探针快照开销）。这是页面指标，不是系统 GPU 功耗或整机温度。原始报告：[正式构建长观察](artifacts/idle-page-production-soak.json)。
- 结论：**本机未复现静置持续工作，未确认用户设备发热的根因，也不声称已经修复发热。** 真实手机、Safari/Firefox、浏览器扩展环境、后台标签页长观察与系统能耗尚未测。离屏测试不能替代后台标签页测试。

## Pixi 原型实现与新的停绘风险

入口 `/dev/pixi-compare.html`；PixiJS 锁定 8.23.0，仅开发页引用。复用规则、连接展示、生命值、切断和过渡状态；CPU 按格分块裁剪轮廓、同色并集、三角剖分，最高表面包络统一产生高度/法线，黑白分开提交。未变化的分块复用网格，固定棋身在片元中用一次棋格纹理查询恢复解析圆顶明暗；连接不做片元遍历或射线步进。

首次全局并集尝试在密集棋局建模约 336 ms，因此改为局部分块。又发现实连的无关选择字段误触发缓存失效，修正后第 151 手中间帧从重建 124 块降为 13 块；有专门回归测试。缓存仍需比较候选和合并输出缓冲，尚未做到按块独立 GPU 子区上传。

检查 Pixi 8.23.0 实现发现：`autoStart:false` 之外，默认事件系统和 SchedulerSystem 仍订阅 `Ticker.system`。原型由 DOM 控件交互，因此断开自身事件目标、关闭周期 GC 并解除自身 scheduler 订阅；资源清理只在实际绘制时按需调用，不停止全局 ticker，也不影响其他订阅者。依赖版本固定；升级须重跑系统级停绘测试。

原型停绘检查不仅比较 renderer 计数，也观察全局 RAF 与 WebGL：1.2 秒观察中 RAF 77→77、绘制 363→363、上传 1147→1147、计时器 0→0、pending 0。该结果是短期原型检查，不等于 Pixi 已通过 10 分钟/真机功耗验收。

## 硬件对比：绘制更轻，CPU 更新仍是限制

640×640，Metal / M2 Pro，同局面与采样时刻，双方均关闭呼吸，保留相同棋线/背景范围；材质方案不同。不含正式游戏的棋桌、势场、投射阴影、提示和规则分析。每次一侧串行，AB/BA 交替，8 轮预热后每侧 40 样本。本轮是一轮采样，不是三轮稳定性证明。

| 负载 | 后端 | CPU 缓存更新中位 / P95 | 提交＋同步完成中位 / P95 |
| --- | --- | --- | --- |
| 小跳填子终态 | Three | 0.0 / 0.1 ms | 1.8 / 3.0 ms |
| 小跳填子终态 | Pixi | 0.1 / 0.2 ms | 1.2 / 2.4 ms |
| 赵治勋第 150 手 | Three | 0.1 / 0.2 ms | 7.1 / 9.3 ms |
| 赵治勋第 150 手 | Pixi | 0.8 / 2.6 ms | 1.1 / 1.5 ms |

同步完成含 `finish`、单像素回读及浏览器进程同步，**不是纯 GPU 时间或完整游戏 FPS**。表格是已经缓存的稳定几何，不能代替动态成本：同轮第 150 手首次 Pixi 建模 **151.7 ms**、210 块、90988 三角形；第 151 手 0.35 秒帧 **21.1 ms**、13 块、93856 三角形。这两项为单次观察，不是 P95。全盘冷建模和动态 CPU 成本尚未达到方案的桌面 8 ms 目标，不能据绘制数据切换默认引擎。数据：[原始报告](artifacts/pixi-validation.json)。

## 画面与验证范围

- 64/64 SGF 初始局面的实际 Pixi 棋子中心像素均可见；6 组有动作案例保存 0.12/0.35/1.0 秒帧状态，含切断、虚转实、提子、劫和小飞通路封断。一次快速反转后的 Pixi 截图与稳定终态 PNG 完全一致；测量取消不保留半成品，尺寸变化使报告失效，自动分辨率不超过像素预算。
- 6 项新增网格回归覆盖全部 64 例及其棋谱动作的 5 个时间采样、有限顶点/法线/索引、重复边不膨胀、孤子面积、分块与整体并集面积一致、未变分块复用及实连无关元数据。它们不证明所有画面达到视觉要求。
- 实际查看 [全盘对比](artifacts/pixi-full-board.png)、[多根交汇](artifacts/pixi-crowded-hub.png)、[提子中间帧](artifacts/pixi-transition-captured-thread.png)。圆形棋子、实虚体量、同色轮廓连续和主要空点留白仍在；Pixi 黑棋比参考更平，白棋部分连接根部近景仍有三角网格明暗痕迹。**视觉仍是待改进的候选，不判定融合质量最终通过。**
- 同时查看原版 [案例总览](artifacts/pixi-reference-atlas.png)（84/84 棋子）、[根部](artifacts/pixi-reference-roots.png)、[侧视](artifacts/pixi-reference-side.png)、[快速反转](artifacts/pixi-reference-rapid.png)（页面报告复原、残差 0）、[正式第 150 手](artifacts/pixi-reference-main.png)。生产入口保留。
- `npm run check`：类型检查、218 项单元测试、生产构建通过。主 JS 619.13 kB / gzip 162.02 kB，既有 500 kB 提示仍在；本轮 Pixi 依赖不进入生产入口。
- `YIYIGO_BENCH_GPU=metal npm run test:pixi` 通过；完整页面分钟场景与正式构建 10 分钟静置命令通过。未将此前 18 项浏览器验收的通过记录冒充本轮重跑。

下一阶段首先降低冷建模/动态重建成本、消除根部明暗痕迹，再接入完整势场/提示/交互并验证真机。P1 生产契约抽离、P3 完整 Pixi 游戏和 P4 默认切换尚未完成，未修改存档格式或部署线上。

---

# 当前验收：正俯视曲面直接求交与清晰度

日期：2026-11-27，仅本地。本轮保留 Three.js，不迁移游戏引擎；以下记录覆盖历史验收中的生产算法描述。

## 实现与清晰度

- 正俯视射线直接求解棋子和气脉椭圆截面的最高交点，省去连接最多 64 次的逐步搜索。截面、根部、生命值、切断/交叉包络、呼吸以及完整场法线/颜色/遮蔽不变；黑白分离、并集不叠加体积。斜视与非竖直阴影继续走原算法。
- 旧求交着色器保留在 `src/prototype/reference-implicit-stones.ts`，只用于开发对照。对比页默认左右均为 Three.js，分别绘制优化前/后；原 Babylon.js 选项通过 `?mode=engines` 保留。不能再把默认右侧当成 Babylon.js。
- 对比页取消默认固定 640 像素，自动匹配显示宽度和设备像素密度，仍限制为 150 万像素、1.5 DPR。本轮 Retina 视口中每侧显示宽 649 CSS px，实际帧缓冲为 973×973；原固定档为 640×640。固定档仍可用于同分辨率性能测量。
- 正式游戏和对比页棋线按当前分辨率解析绘制，用 `fwidth` 计算亚像素覆盖，避免栅格细线经纹理缩放和 mipmap 后发虚；正式棋盘线宽由 0.7 调为 0.9 场景单位，透明度由 0.68 调为 0.72。文字、星位和木纹仍使用纹理，未采用后期锐化或模糊滤镜。生产像素预算未提高，因此大尺寸 Retina 画布仍可能低于原生 2 DPR。

## 本机硬件性能

独立 Chromium 159、ANGLE Metal / Apple M2 Pro；赵治勋棋谱第 150 手，640×640、相同棋盘/相机/色调映射/抗锯齿。每侧预热 8 次、测量 40 次，AB/BA 交替串行，无并行 GPU 验收。

| 负载 | 优化前中位数 / P95 | 优化后中位数 / P95 | 中位数降幅 |
| --- | --- | --- | --- |
| 稳定局面强制绘制 | 21.3 / 31.4 ms | 9.2 / 13.3 ms | 56.8% |
| 呼吸 | 19.5 / 25.8 ms | 8.1 / 12.5 ms | 58.5% |

此为渲染提交到 `gl.finish()` 加单像素同步回读返回的墙钟耗时，包含回读/进程同步，不是纯 GPU 时间或游戏 FPS。两侧不含正式棋桌、投射阴影、势场、交互提示，也不计棋局分析、上传或首次编译。不能外推完整游戏、其他设备或功耗；普通预览静止后停绘。原始样本：[稳定局面](artifacts/surface-optimized-benchmark-metal.json)、[呼吸](artifacts/surface-optimized-benchmark-breathing-metal.json)。

## 形态与视觉验证

- 64 份人工 SGF、224 个初始/过渡/快速反转/斜视帧，在 256×256 局部视图中逐帧对照冻结旧算法。最大轮廓差异占画面 0.3174%，RGB 差异大于 5/255 的像素最高占 0.3312%；所有斜视对照该颜色差异比例为 0。测试门限分别为 0.4% / 0.5%，不是要求新解析交点复制旧步进容差造成的所有边缘像素。
- 最差差异位于打劫快速撤销。实际查看 [旧帧](artifacts/surface-worst-ko-swap-before.png) / [新帧](artifacts/surface-worst-ko-swap-after.png) 与提子连接对照，变化集中在退场材料外围细线；主体圆顶、融合根部、正常实虚连接保持。新解在数学测试中落于原距离场零面，不能声称全部像素与旧求交完全一致。
- 真实第 150 手、973×973 自动清晰度对照：全盘超过 5/255 的差异像素占 0.0161%，近景占 0.0267%；快速反转后局面恢复、结果与稳定帧一致。详见 [对照结果](artifacts/surface-optimized-validation-metal.json) 与 [完整案例数据](artifacts/surface-accuracy.json)。
- 查看 [24 例总览](artifacts/surface-final-atlas.png)、[根部](artifacts/surface-final-roots.png)、[斜视厚度](artifacts/surface-final-side.png)、[真实棋谱快速反转](artifacts/surface-final-transition.png)、[正式游戏 Retina 棋局](artifacts/surface-final-original.png)。总览棋子 84/84 可见；快速反转全盘/局部残差 0 px。正式页面细线与格点可辨，棋身和气脉融合形态保持；有限分辨率下极细虚连和曲面轮廓仍可能出现亚像素锯齿，不宣称画质已无改进空间。
- 可选引擎对照仍通过，当前算法在 Three.js / Babylon.js 全盘及近景像素一致；报告另存为 `engines-optimized-*`，不覆盖旧实验。

## 检查结果

- `npm run check`：类型检查、212 项单元测试、生产构建全部通过。主脚本 619.13 kB / gzip 162.02 kB，仍有既有的 500 kB 提示；开发参考实现和 Babylon.js 不进入生产包。
- `YIYIGO_BROWSER_PREVIEW=1 npm run test:browser`：18/18 通过，包含实际落子/提子、文件边界、Worker、快速恢复、停绘、资源生命周期和生产子路径。
- `YIYIGO_BENCH_GPU=metal npm run test:surface`：优化前后、Retina 像素预算、回放/反转/停绘、两种负载测量、取消与报告失效验证通过。
- `YIYIGO_BENCH_GPU=metal npm run test:surface:accuracy`：64 例 / 224 帧通过。
- `YIYIGO_BENCH_GPU=metal npm run test:babylon`：可选引擎对照通过。

---

# 历史验收：Babylon.js 棋盘对照原型

日期：2026-11-27，仅本地。正式游戏实现与入口保留；新增 `/dev/babylon-compare.html` 和 `src/prototype/`，仅开发页引用 Babylon.js 9.38.0。以下数据是本轮实际测量；后续章节是此前验收。

## 比较范围与方法

- 两侧分别通过 Three.js WebGLRenderer 和 Babylon.js Engine 提交真实绘制。Babylon 适配器复用生产曲面的 CPU 缓冲、GLSL、状态机和 Three.js 色调映射代码，尚不是移除 Three.js 依赖的独立实现。
- 同一赵治勋棋谱第 150 手、19 路棋盘、正俯视相机、640×640 实际像素、DPR 1、4× MSAA、相同棋盘图像和曲面。两侧均开启 `preserveDrawingBuffer`，均不绘制棋桌、投射阴影、势场或落点提示。不能将本页直接与包含上述内容的完整游戏比较耗时。
- 每侧预热 8 次，测量 40 次，交替 AB/BA 串行执行。CPU 提交耗时单独记录；完成＋回读耗时通过 `gl.finish()` 加 1 像素同步 `readPixels()` 确认命令结果可读，包含进程同步与回读成本，不是纯 GPU 计时或 FPS。采样不包含棋局分析、缓冲上传、首次编译或加载。
- 早期仅 `gl.finish()` 的读数不足以证明浏览器 GPU 进程已完成，因此未保留该阶段测量报告。最终硬件采样期间没有并行运行其他浏览器验收任务。

## 实际硬件结果

独立 Playwright Chromium 159、ANGLE Metal / Apple M2 Pro（两侧报告确认），640×640：

| 负载 | 引擎 | CPU 提交中位数 | 完成＋回读中位数 | 完成＋回读 P95 |
| --- | --- | --- | --- | --- |
| 稳定局面强制绘制 | Three.js | 0.1 ms | 18.1 ms | 25.2 ms |
| 稳定局面强制绘制 | Babylon.js | 0.2 ms | 16.6 ms | 23.8 ms |
| 呼吸 | Three.js | 0.2 ms | 22.1 ms | 28.7 ms |
| 呼吸 | Babylon.js | 0.3 ms | 22.3 ms | 29.0 ms |

此为每种负载的一轮配对采样，未做多轮置信区间或温度/功耗测量。稳定负载略快而呼吸近似，不能宣称引擎迁移带来稳定性能提升，也不能外推手机、Safari、WebGPU 或其他画质设置。普通预览在过渡结束后停绘，表中稳定负载是主动强制绘制。

原始样本与上下文：
- [稳定局面](artifacts/babylon-compare-benchmark-metal.json)
- [呼吸负载](artifacts/babylon-compare-benchmark-breathing-metal.json)
- [像素对照与浏览器错误](artifacts/babylon-compare-validation-metal.json)

## 画面与验证

- 硬件浏览器全盘、快速反转终态和最后落点近景两侧最大 RGB 通道差均值为 0，差异大于 5/255 的像素比例为 0。确认黑白棋子确实绘制。像素相同只证明等价移植，不证明更好的视觉设计。
- 目视检查全盘与根部近景：棋子、实虚连接、颜色、格线位置一致；原型保留现有曲面的轮廓与局限，没有新增材质或光照质量收益。
- 硬件原型验收通过：棋谱切换、空盘到第一手、快速撤销恢复、静止停绘、两种负载采样、报告字段/样本数量、配置变化使旧结果失效、取消采样不导出半成品、无 JS/着色器错误。
- `npm run typecheck`、`npm run build` 通过。生产主脚本仍为 615.91 kB / gzip 161.33 kB，未打包 Babylon.js；保留原有 500 kB 提示。
- `node --import tsx --test tests/*.test.ts`：209/209 通过。`npm run check` 中的 tsx CLI 因沙箱 IPC 限制不能启动，采用上述等价 Node 入口完成所有单元测试。
- `npm run test:browser`：17 项通过、0 失败、1 项跳过；构建产物子路径用例本轮未设置 `YIYIGO_BROWSER_PREVIEW=1`，不声称完成该项。
- `YIYIGO_BENCH_GPU=metal npm run test:babylon`：通过。默认 `npm run test:babylon` 使用软件 GPU 验证；真实硬件测量需显式启用 Metal 或在自己的浏览器打开本地页面。

截图：[全盘](artifacts/babylon-compare-full-metal.png)、[根部近景](artifacts/babylon-compare-detail-metal.png)、[测量界面](artifacts/babylon-compare-measured-metal.png)。

另外复查并截图保留现有页面：[24 例总览](artifacts/babylon-baseline-atlas.png)、[根部](artifacts/babylon-baseline-roots.png)、[真实棋谱快速反转](artifacts/babylon-baseline-transition.png)、[正式游戏](artifacts/babylon-baseline-original.png)。总览可见 84/84 棋子，真实棋谱页面报告局面复原、全盘与局部残差 0 px，正式入口仍显示完整棋桌与原有操作界面。

---

# 当前验收：棋谱完整性与按需渲染

日期：2026-11-23，仅本地。本文首节描述本轮实现和实际验证；后续章节为历史记录。

## 功能与性能变更

- SGF 导出保留初始 AB/AW/PL、根节点主要元数据与当前回放前缀；导入兼容 `tt` 停着，明确拒绝非根 PL。网络与文件读取共用代次和取消逻辑，旧结果及错误不覆盖新选择。
- 存档保存 SGF 与对弈方式，兼容旧格式；刷新恢复待计算的陪练回合。存储失败提醒不会被后续操作覆盖，仍可导出。回放只执行当前位置与目标之间的落子/撤销。
- 棋面 mesh、几何、材质及容量内纹理原地更新；焦点变化复用棋块/气数/连接分析。空间分桶按包围范围填充，连接端点一次建立索引；提子退场到期主动清理。
- 棋身改为每条射线一次解析椭球求交，仅连接材料步进，并跳过其保守高度上界之外的空域。连接步数与命中容差、完整场法线/颜色/遮蔽保持原契约。
- 静态、后台及离开视口的棋盘停止绘制。交互后装饰性呼吸最多持续 3 秒墙钟时间，再次交互或重新可见时恢复；未完成过渡仍完整结束。

| 开销限制 | 原实现 | 当前实现 |
| --- | --- | --- |
| 像素比例 | 强制至少 2，最高 3 | 不超过原生比例与 1.5 |
| 帧缓冲像素上限 | 800 万 | 150 万 |
| 阴影图 | 2048×2048，每次绘制更新 | 1024×1024，数据变化与过渡时更新 |
| 绘制节奏 | 可见时持续提交，间隔至少 25ms | 过渡最多 30 帧/秒；短暂呼吸最多 12 帧/秒；稳定后停绘 |

细腰呼吸复用稳定阴影是明确的性能取舍；落子、提子和连接状态变化仍同步更新阴影。以上为工作量预算，不是实测硬件 FPS 或功耗。

## 自动验证与实测

- TypeScript strict 与 Vite 生产构建通过；主脚本约 616 kB、gzip 161 kB，保留既有的 500 kB 构建体积提示。
- 204 项规则/状态/资源回归与 5 项生产几何数学检查分批通过；几何检查包括解析命中、切线/未命中、不同生命周期、斜向阴影射线和连接高度界。
- `YIYIGO_BROWSER_PREVIEW=1 npm run test:browser` 完整运行：18/18 通过，0 失败、0 跳过，约 230 秒。每个场景使用独立 Chromium 进程，DOM 就绪后继续检查真实应用状态；此前初始化等待失败的四个场景也在完整复跑中通过，没有提高超时或删除断言。
- 本次完整运行中，帧缓冲为 760×729、DPR 1；静止棋子绘制次数 15→15，休息后的虚连 51→51，离开视口后 82→82，返回视口并再次休息后 109→109。静态重绘阴影回调 403→403；棋局变化后增至 434。计数是当次记录，回归检查要求停绘期间不增长、几何变化时确实更新。
- 提子退场无需后续用户操作即可清理。快速反转后的气脉全盘/局部与同时间干净重建差异均为 0 px；五种影响层案例各完成四轮实际落子/撤销，与干净影响曲面比较均为 0 px。耗尽棋步的诊断会明确失败，不能空跑通过。

## 画面与范围

- [最终求交实现的 19 路全盘及根部近景](artifacts/optimized-19x19-final.png)：来自开发过渡页，棋子、格线、实虚连接可见，终态全盘/局部差异为零。
- [正式页面的棋面资源复用阶段](artifacts/optimized-surface-production.webp)、[24 例基础同盘](artifacts/optimized-surface-atlas.webp)、[古力密集局面影响复原](artifacts/optimized-19x19-performance.png) 是本轮分阶段截图；最后一张拍摄早于解析求交优化，不作为其最终画面证据。
- 自动验收使用隔离 Chromium / ANGLE SwiftShader；软件 GPU 的运行时间不能代表用户设备的硬件帧率或温度。未测量实际功耗、温度或所有设备上的性能。
- Arc 当前没有工具可复用的调试连接，未完成 Arc 专项自动化验收；没有关闭或重启用户的浏览器。初始化超时的根因未被证明为 GPU 进程耗尽，测试进程隔离不等同于该诊断结论。

---

# 历史验收：小飞候选、混色取舍与盘面影响

日期：2026-11-23，仅本地。本节保留上一轮实现与验收记录，不覆盖本文首节的新结果。设计依据见 [DESIGN.md](DESIGN.md)。

## 本轮结果

- 小尖与小飞分别识别；小飞新增普通、侵入、局部封断及黑白对应 SGF。小飞默认不画丝，关注相关真实棋块才展开弱候选；不共享气、不承诺接通，也不能作为可靠替代联系隐藏其他跳连。
- 混色虚连严格交叉默认双方退隐。指向、点击或键盘关注真实棋块时，只展开其直接联系并隐藏局部冲突对方。去掉生产交叉收尖，保留战术强度，独立控制展示可见性。
- 盘面采用独立黑白传播，保留总影响与对峙量。木色轻微明暗变化承接区域影响，棋线和木纹保留；没有将势画成确定实地。落子、快速悔棋、减少动态切换使用连续双通道状态。
- 固定棋子轮廓、圆顶、厚度和材质未改动。

## 验证

- 完整测试 `node --import tsx --test tests/*.test.ts`：182 项通过，0 失败。
- TypeScript strict 与 Vite 生产构建通过。主脚本约 608 kB、gzip 159 kB，仍有原有的 500 kB 体积提示。
- 聚焦测试覆盖同组换点不重置时钟、快速黑白切换、空点取消、远方不受牵连、落子期间生命值保持及减少动态；小飞覆盖八向、边角、低气、友子介入、局部封断与悔棋。
- 势场测试覆盖双方强相抵与空盘区分、敌墙阻断/开口恢复、黑白交换、旋转反射、打吃不当死子；变化测试覆盖快速打入/悔棋无残留、关注不重启、换尺寸及减少动态切换。

## 实际画面

- 基础黑白与混色 24 例同一张 19 路盘，84/84 棋子可见。空点内圆最高材料占用 12.9%，环带最高 7.9%，无超阈值点。完整 64 例仍为三盘，各案例独立计算规则；本轮没有重拍三盘全部前后阶段。
- 查看正式 BoardView 的两壁对峙、空旷区域、围势中打入前后；明暗保持在木面，格线和可落点仍可见。查看混色双十字默认/黑方关注/白方关注，另一处未被展开。小飞在黑白近景中检查默认隐藏与关注展开。
- 复查赵治勋—曹薰铉第 150 手，白棋密集区、混色接触和中央留白未出现新增丝网。主体与连接沿用固定形体，没有因盘面影响变形。
- 古力—周睿羊第 26 手白棋虚转实、第 29 手白棋切断，快速往返终态全盘/局部与同时间干净重建差异均 0 px、最大 RGB 差 0。第 29 手实际截图已保存。
- 影响验收页执行打入/悔棋快速往返四次，棋局复原，目视无留子；影响通道的无残留由状态测试验证。上述 GPU 零差异仅针对气脉回放页，不包含木面影响层。
- 检查页面未发现控制台错误。目视筛查与数学回归不等同于完备战术阅读或所有设备上的视觉认可。

## 可复现入口与截图

- `/dev/case-atlas.html`：24 例基础同盘 / 64 例完整库，点击案例可关注第一块棋并放大，取消关注回到默认。
- `/dev/influence-review.html`：正式 BoardView 的局部联系、对峙、打入、真实棋谱和快速往返。
- `/dev/connection-lab.html?case=knight`：小飞默认 / 本组潜在联系，两种颜色对应。
- [两壁对峙与空旷区域](artifacts/qi-influence-front.jpg)
- [赵治勋 150 手：盘面影响与克制连接](artifacts/qi-influence-cho150.jpg)
- [古力 29 手：白棋切断快速往返复原](artifacts/qi-quiet-gu29-rapid.jpg)

---

## 历史验收（以下策略及数量可能已被替代）

# 当前验收：按 DESIGN.md 重构气脉

日期：2026-11-23。仅本地运行。本节描述当前生产实现；后文为历史迭代记录，不代表现状。设计规范见 [DESIGN.md](DESIGN.md)，实现分层见 [CONNECTIONS.md](CONNECTIONS.md)。

## 本轮修复

- 改用固定棋子侧面截面及切线的连续延展，实连保留饱满低谷，虚连两端贴合、中间收细下垂。去掉普通跳连的固定断口、额外平滑隆起及旧重复几何。
- 目视发现首版根部在密集处偏宽，收敛虚连接出范围；检查又发现压力/呼吸直接缩放会破坏切线，改为腰部目标和根部零导数权重。退隐沿棋子侧面收回接出位置，棋子本体不变。
- 同一局部走廊的冗余弱跳连退隐；保留规则候选、独立通路及受压恢复。异色实际交点独立收尖让位，不当作战术切断。
- 删除未被渲染使用的原型截面、旧绕点模块、capsule 几何和半边节点范围。生产形体测试直接检查实际截面。

## 自动验证

- `node --import tsx --test tests/*.test.ts`：148 项通过，0 失败。
- `npm run build`：TypeScript strict 与 Vite 生产构建通过。
- `git diff --check`：通过。
- 保留已有构建体积提示：主脚本约 604 kB、gzip 157 kB；本轮未做拆包或跨设备性能基准。

## 19 路静态验收

`/dev/case-atlas.html` 的 22 个基础黑白案例在同一盘中展示，80/80 棋子可见。新增异色十字争点及反色；完整 58 例共三盘（19 / 26 / 13），每个案例规则独立，再平移到展示盘。

实际查看了黑白小跳的俯视及侧视、四向围空、异色争点，以及正常 19 路总览。棋子圆顶仍独立，根部没有额外套圈；普通跳连沿直向连续收腰，异色争点留出小间隔，没有中心鼓包。三白和同色四向仍由真实斜向联系表达；木色空区和交叉线保持可辨，闭合虚连不解释为成眼。

区域占用指标比较有棋/纯棋盘两份 GPU 图，内圆半径 0.28 格、阈值 20%；环带 0.28–0.5 格、阈值 25%。指标仅筛查糊点，不证明审美合格，也不要求细丝绝不能经过交点。

| 完整案例盘 | 内圆最高占用 | 环带最高占用 | 棋子可见 |
| --- | ---: | ---: | ---: |
| 1 · 落子前 | 11.8% | 7.7% | 112/112 |
| 1 · 终局 | 13.0% | 7.7% | 114/114 |
| 2 · 落子前 | 17.0% | 15.1% | 107/107 |
| 2 · 终局 | 17.0% | 15.1% | 110/110 |
| 3 · 落子前 | 12.8% | 8.2% | 29/29 |
| 3 · 终局 | 9.9% | 7.2% | 30/30 |

以上六幅均无超阈值点、无浏览器控制台错误。基础盘最终内圆最高 16.0%、环带 15.3%。

## 真实棋谱与快速操作

实际游戏打开赵治勋—曹薰铉第 150 手，检查正常界面的棋盘、棋盒、棋子与气脉，确认生产游戏使用同一套形体，控制台无错误。

真实棋谱检查页支持 `game/event/mode/phase/presentation` 参数复现。目视检查古力—周睿羊第 127 手密集白棋恢复；第 29 手白棋切断快速反转的 28%、60% 和 100% 帧，未发现根部突然移位或旧连接残留。

下列快速往返终态与同时间干净重建比较，全盘/局部差异均 0 px、最大 RGB 差 0（判差阈值 >2/255），棋局均复原：

- 古力—周睿羊：白棋切断 29 手、白棋打吃 39 手、白棋恢复 127 手。
- 赵治勋—曹薰铉：黑棋拉通 95 手。
- 李世石—陈耀烨：黑棋切断 16 手。

这验证选定事件的复原与残影，不等于逐帧穷尽所有棋局。形态评价仍以实际截图和用户观看为准。

## 保存的画面

- [22 例同盘总览](artifacts/qi-design-atlas-22.jpg)
- [古力 127 手：整盘与密集白棋局部](artifacts/qi-design-gu127.jpg)
- [正式游戏：赵治勋 150 手](artifacts/qi-design-game150.jpg)

---

## 历史迭代记录（下文参数与数量可能已被替代）

# 三维棋盘验收与迭代记录

日期：2026-11-23。本轮仅本地运行，无上传、推送或部署。

## 自动检查

`npm run check`：TypeScript strict 检查、36 项测试、Vite 构建通过。

保留原有 12 项规则回归，新增 7 项局部分析/陪练测试及 1 项轮廓几何测试：

- 角边只改变围地几何，角上单子仍只有两口气。
- 19 路开局选择开阔三四路角部；9 路中央不被机械降权。
- 解救被打吃的棋块优先于抢空角。
- 合法提子选择、无故填真眼抑制；分析不修改真实棋局。
- 势场空盘为零、黑白镜像抵消、有界且无 NaN。
- 三盘真实棋谱在 50、100、150 手及终局的共 12 个位置，陪练应手均合法，现场状态不被搜索污染。

三盘真实棋谱逐手回放共 705 手：赵治勋/曹薰铉 175 手；古力/周睿羊 264 手；李世石/陈耀烨 266 手。每手之后所有在盘棋块至少有一口气。

## 浏览器实际验证

- 本地 PixiJS WebGL 画布成功初始化；9 路落子、实体连接、跳连、气点可见，无脚本错误。
- 三盘棋谱切换、150 手中盘及 264/266 手终局检查；最密集局面 245 子仍可辨认。
- 新版 GPU 距离场在赵治勋第 150 手、古力第 264 手实测可见，密集棋块轮廓连续。动画仅更新时间 uniform，常规帧不重建网格或重算棋块，帧率上限 40。尚未对新版做独立帧耗时基准。
- 从空盘摆出 B8 白子被 A8、B9、C8 黑子包围：B7 最后一气标记可见，键盘移入 B7 预示“可提 1 子”，实际 Enter 落子后提子数为 1。
- 开启 Worker 陪练后白棋正常应手、轮到黑棋；悔棋返回人类上一轮落子之前。
- 自由棋局与名局回放互切不会覆盖自由棋局；页面重新加载可恢复自由棋局。
- 390 × 844 响应式测试初次发现 canvas 固有尺寸撑宽；修复后页面宽度和滚动宽度均为 390，画布宽约 348.8，无横向溢出。命中按钮与画布随容器缩放。
- 回放时关闭空点待落子虚影，保留真实气数、角边与局部信息。

新版截图为 `artifacts/sdf-atari.jpg`、`artifacts/sdf-champion.jpg`；原 `pixi-*.jpg` 保留作为早期重构记录。浏览器测试采用实际界面操作，未伪造棋盘内部状态。

轮廓几何单测验证 CPU 参考距离函数的正交连接与斜向分离；GPU 着色器编译及实际呈现通过浏览器验证，单测不替代图像检查。开发时发现 GLSL 版本导致导数函数编译失败，显式使用 GLSL ES 3.00 后已修复。

## 连接细化（第二轮反馈）

- 实连接基准半宽由棋格的 0.265 收至 0.165，气紧时进一步收至 0.120；呼吸半幅为 0.027–0.035。最窄时保持真实连接连续。
- 每颗棋子独立凸面明暗，连接略暗并平滑过渡；取消实连接中的移动光带，以宽度和轻微亮度共同呼吸。
- 虚连宽度呼吸幅度调至 28%，强弱的宽度差异加大，弧线位置保持稳定。
- 赵治勋第 150 手浏览器截图确认单颗轮廓，控制台无错误；20 项测试及构建通过。最新截图：`artifacts/refined-connections.jpg`。

## 视觉评估

- 实连接采用凹弧颈部，比分离圆盘加直线更自然；虚连保留间隙，避免误解为共气。
- 每块棋仅一处气数，打吃优先强调外缘和最后一气；复杂局面不会给每颗棋子重复数字。
- 势场由逐子光圈改为连续传播图，双方交界更平滑；始终保留网格与黑白棋辨识度。
- 角边提示沿棋盘真实边界显现，不铺满金银色区域、不宣称占角即得地。
- 手机 19 路适合看全局，点位仍受屏幕物理尺寸限制；实际入门落子优先默认 9 路。

## 未覆盖与限制

无专业棋力评级；未接 KataGo。局部判断只覆盖当前气、连接与少量下一手合法提子检查，不宣称多步死活准确。势场不是实地与胜率。无跨全部设备/浏览器的性能承诺；不支持 WebGL 的浏览器会明确显示错误，不静默换用旧 SVG。

## 虚连接细化

新增 4 项测试：同等条件下三类虚连强度有序；一端打吃时衰减且不共气；中间占断点的渐隐位置与连续性；斜连单断点受压、双断点消失。全部 24 项及构建通过。

浏览器在既有 9 路测试盘摆出 D6/F6 黑棋小跳，G6 白子施压，再落白 E6，确认虚连移除，控制台无错误；验证后悔掉这四手恢复原测试盘。再用赵治勋第 150 手检查整体画面，截图 `artifacts/refined-virtual-links.jpg`。平滑过渡数值由单测检查，静态截图不能完整展示动画过程。

## 拉丝材质（最新视觉迭代）

虚连接改为根部展开、腰部收细的连续半透明材质，根部位于棋子下层，保留单颗棋子的独立凸面；白色丝增加克制的边缘阴影。采用屏幕像素导数限制最细宽度，避免 19 路缩小时完全丢失。断点处保留收尖、退开与渐隐。

在赵治勋第 150 手完成 19 路浏览器检查，着色器无报错；最新截图 `artifacts/stretched-connections-19.jpg`。24 项测试、类型检查及构建通过。像素下限提升可见性，不代表所有屏幕尺寸都同样清楚。

## 固定黑白拉丝（当前）

按反馈移除虚连接的受压暖色、流动亮度、呼吸透明度和白丝边缘变色。拉丝 RGB 固定取对应棋子的黑/白基色，透明度仅用于轮廓抗锯齿和几何缺口边缘；强弱与断开由宽度、收束、缺口和退缩表现。棋子本身的质感保持原状。24 项测试与构建通过，19 路第 150 手浏览器无报错。截图：`artifacts/monochrome-connections-19.jpg`。

## 统一表面重构（当前实现）

旧的独立棋子/拉丝绘制已由单一距离场表面替换；旧 CPU 棋子材质文件及对应过期测试已移除。具体约束见 `CONNECTIONS.md`。

28 项测试通过：包括 5 项新几何/拓扑测试（宽通道和根部斜率连续、转角/T/十字/环形眼位、虚连转实连与提子、分区支持范围、打吃仍保持宽实连及黑白不建桥）。这些测试不等同 GPU 图像回归；着色器实际编译与呈现另由浏览器检查。

浏览器检查赵治勋 150 手与古力 264 手（245 子）；无控制台错误。古力终局 CPU 场景重建记录为 14.7 ms，只代表本次场景构造，不是 GPU 帧耗时或跨设备性能保证。三盘棋谱 705 手规则回放均通过。最新截图 `artifacts/unified-surface-19.jpg`。

此前各轮截图、参数和视觉评估作为迭代历史保留，均不代表当前算法。仍未进行跨设备 GPU 性能和全部复杂征子/死活场景的视觉评估。

## 实连饱满度与单颗凸面（当前微调）

实连半宽由 0.235 增至 0.320 棋格，虚连尺寸不变；每颗棋子增加独立的上左高光和下右柔暗部，明暗只描述固定材质，不随强弱变色。宽通道测试加强到距轴 0.29 棋格仍连续，同时保留距轴 0.35 棋格处的轮廓收束及眼位测试。28 项测试和构建通过。赵治勋 150 手浏览器视觉检查通过，无控制台错误，截图 `artifacts/full-solid-connections-19.jpg`。

## 连续过渡与边缘清理（当前）

新增棋子/实连生命周期状态，落子与实连逐渐长成，提子与根部共同收缩；鼠标重绘不重置，快速反向更新从当前值开始。旧独立淡出圆盘已移除。虚转实不再错误开切断缺口，单断点斜连只减弱而不截断。

去除统一表面的亮边倒角，减弱并放宽局部暗部以消除白棋壳感。悬停打吃提示改在最后空点标记，不给棋子套圈；提子预览去掉暖色大光晕。气点和棋盘势场仍保留。

32 项测试及构建通过，新增生命周期连续性、提子整体退出、虚转实无假断口、减少动态效果测试。浏览器实际落 B7 提掉 B8 白棋，确认收缩结束后白棋消失、提子数为 1，然后悔棋恢复。19 路第 150 手复核材质，控制台无错误。截图 `artifacts/soft-stone-surface-19.jpg`。静态截图不能证明完整动画过程，时间连续性另由单测覆盖。

## 白棋材质重做（当前）

白棋由偏黄绿底色叠加局部亮斑，改为中性瓷白基色与平滑高度场法线光照。光源固定，不按连接强弱改变色相；不增加轮廓亮圈。黑棋材质保持原状。32 项测试与构建通过；赵治勋第 150 手浏览器复核白棋单颗、长串和多向汇合，控制台无错误。截图 `artifacts/porcelain-white-19.jpg`。视觉质量仍需依据实际使用反馈继续评估，规则测试不代表美术验收。

黑白统一曲面光照：32 项测试与构建通过，19 路赵治勋 150 手浏览器无错误。截图 `artifacts/shared-surface-lighting.jpg`。目前仍为俯视表面渲染，2.5D 相机尚未实现。

## Three.js 迁移（当前实现）

- 已移除 PixiJS，锁定 three / @types/three 0.187.0；TypeScript + Vite 保留。
- 全部场景为 Three.js 网格：棋桌、厚棋盘、左右棋盒、盒内棋子；棋子及连接共用实际曲面和 MeshStandardMaterial。固定 OrthographicCamera 提供 2.5D 视角。
- 颜色和 customDepthMaterial 共用顶点形变及裁剪。迁移时发现深度着色器法线代码在条件分支下导致变量未定义，已将深度路径的曲面计算移至无条件顶点位置阶段。
- 36 项测试与构建通过；新增相机测试覆盖 9/13/19 路所有交叉点和顶点高度。
- 三盘真实棋谱共 705 手规则回放通过。浏览器实际落 B7 提掉 B8 白子，提子数变 1、退场结束后无残留，悔棋恢复。
- 浏览器检查古力 264 手终局（245 子）；一次场景重建记录 62.7 ms，包含 CPU 构造与提交，不是 GPU 帧时长。
- 打包主 JS 约 589 kB（gzip 约 152 kB），当前本地用途未另做代码分包。
- 旧截图和旧参数仅作历史记录，不代表当前 Three.js 实现。

构建版 `127.0.0.1:4174` 已实测李世石第 266 手，独立标签页无控制台错误；390 × 844 下页面宽度与 scrollWidth 均为 390，无横向溢出。手机 19 路可看全局，但点位较小，仍建议默认 9 路落子。桌面最终截图 `artifacts/three-table-19.jpg`。

### 独立实体棋子重构复核
- `npm run check`：38 项测试通过，TypeScript 和生产构建通过；Three.js 主包约 591 kB，仍有 Vite 的 500 kB 体积提示。
- 三份真实 SGF 共 705 手规则回放通过。
- 浏览器实看 9 路近景、赵治勋/曹薰铉第 150 手、古力/周睿羊第 264 手；控制台无 error。
- 新增实体尺寸不受四向连接影响、提子连续缩放的回归测试。
- 最新截图：`artifacts/independent-stones-19.jpg`。视觉结果仍以用户实际审阅为准，自动测试不代表美术验收。

### 正俯视版本
- 改为 3D 实现、二维正俯视表达，相机无倾斜。9/13/19 路所有交叉点及不同实体高度的投影映射测试通过。
- `npm run check`：38 项测试、705 手真实棋谱回放、类型检查、生产构建通过。
- 浏览器检查 9 路近景及赵治勋/曹薰铉第 150 手，控制台无 error；截图 `artifacts/top-down-19.jpg`。
- 连接根部新增肩部过渡，圆顶实体尺寸不变；降低补光，法线按最终连接曲面计算。


### 圆顶与连接细化验证
- `npm run check`：39 项测试通过，705 手真实棋谱完整回放、TypeScript 和生产构建通过。
- 浏览器检查 9 路白棋近景与 19 路赵治勋/曹薰铉第 150 手，控制台无 error。
- 当前截图：`artifacts/refined-crowns-19.jpg`。


### 硬质材质与棋盘配合
- 39 项测试、705 手棋谱回放、类型检查和生产构建通过。
- 浏览器检查 9 路白棋近景和 19 路第 150 手；无控制台 error。
- 截图：`artifacts/stone-and-board-19.jpg`。材质为实时物理反射，没有额外绘制亮斑。


### 光泽收敛复核
- 39 项测试、705 手棋谱回放及生产构建通过。
- 检查 9 路近景、19 路第 150 手；浏览器无 error。
- 最新效果截图：`artifacts/satin-stones-19.jpg`。


### 圆顶截面复核
- 39 项测试、705 手真实棋谱回放、类型检查及构建通过。根部连续性测试已采用新截面的高度与导数。
- 浏览器对照 9 路近景与赵治勋/曹薰铉第 150 手；控制台无 error。
- 截图：`artifacts/rounded-shoulders-19.jpg`。

### 三维隐式曲面重构（替代旧高度带）
- `src/surface-shader.ts` 已删除；可见表面和阴影由 `implicit-stones.ts` 的同一三维距离场与求交代码生成。
- `npm run check`：40 项测试通过，705 手真实棋谱回放通过，TypeScript 和生产构建通过。新增三维截面、根部梯度、圆顶保护、颜色/阴影同源测试。
- 浏览器实际检查：9 路 B7 提子，提子数 1，随后悔棋恢复测试局面；赵治勋/曹薰铉第 150 手；古力/周睿羊第 264 手。无控制台 error。
- 开发双视角页检查：同一白棋实连、黑棋小跳从正上方与斜上方观察，确认体积、下垂和投影。正式棋盘仍为正俯视。
- 结果：`artifacts/implicit-volume-19.jpg`、`artifacts/implicit-volume-angles.jpg`。
- 仍需在不同 GPU 上评估帧率；本轮没有跨设备性能基准。有限步进精度是当前技术限制。

## 固定棋身、仅拉伸连接材料（2026-11-23）

撤掉整颗棋子的前向拉长与背侧压缩。新增/更新圆顶、背面、侧面保持形状的样本测试，以及连接截面高度、单调收腰和平滑中点测试。`npm run check`：40 项通过，TypeScript 与生产构建通过；三份真实棋谱共 705 手回放通过。构建仍提示主包超过 500 kB。

浏览器检查双视角近景和古力—周睿羊 2015 年春兰杯决赛 19 路第 264 手：棋身恢复圆形体积，密集实连保留独立圆顶。近景连接附件感仍可继续打磨，不再以牺牲棋身形状处理。截图：`artifacts/rigid-stones-gu264.jpg`、`artifacts/rigid-stones-closeup.jpg`。

## 连接根部相切过渡（2026-11-23）

固定棋身不变，连接改为匹配侧面截面与切线的有理收腰曲面，取消根部的平滑并集隆起。弯曲和扭转在根部归零。测试覆盖实连、斜连、小跳、大跳的接合宽度、上下表面一阶导数、厚度为正和不侵入圆顶。40 项测试、类型检查、构建通过（主包体积提示仍存在）。

浏览器检查白棋实连/黑棋小跳的正俯视与斜俯视近景，并检查古力—周睿羊 19 路棋谱第 150、264 手；控制台无错误。根部硬折痕减弱，仍保留棋子圆顶和背侧。截图 `artifacts/tangent-attachments-closeup.jpg`、`artifacts/tangent-attachments-gu264.jpg`。几何测试不代表所有角度与设备上的视觉效果已穷尽。

## 虚连薄腰与下垂（2026-11-23）

保持棋身与实连截面不变，仅为虚连增加两端肩部、缩薄中腰、降低中点高度，并减少横向弯曲和扭转。增加斜连、小跳、大跳的肩宽/腰宽、下垂高度和扁截面测试。41 项测试、类型检查、生产构建全部通过（主包体积提示仍存在）。

浏览器分别检查黑棋与白棋小跳的正俯视、斜俯视，以及古力—周睿羊棋谱第 150 手的 19 路显示。白棋诊断页通过 `dev/surface-review.html?white=1` 访问，同时会产生左侧上下两颗白棋之间的跳连，用于核对多方向连接。截图为 `artifacts/cheese-white-closeup.jpg`、`artifacts/cheese-black-closeup.jpg`、`artifacts/cheese-gu150.jpg`。正俯视主要通过收腰轮廓和光照表达下垂，侧面只用于开发核对。

## 打吃、切断与实连衔接（2026-11-23）

新增切断先缩颈后开口、合并延迟退出、新落子根部同步缩放、快速撤销保留断点等检查。三份真实 19 路棋谱各找到黑白双方的打吃、切断、合并共 18 个事件，逐一测试起点连续与撤销连续。45 项测试、类型检查、构建通过；仍有主包体积提示。

浏览器使用 `dev/transition-review.html` 的可暂停进度控件检查古力—周睿羊棋谱：白棋合并 26 手（60%）、黑棋切断 26 手（60%）、白棋切断 29 手（45%）、黑棋合并 33 手（65%）、白棋打吃 39 手（55%）、黑棋打吃 42 手（75%）。诊断页左侧完整 19 路、右侧局部，使用生产状态和同一曲面着色器；用于检查中间帧，不是游戏教学视图。检查中修复了新棋子生长时根部脱离的短暂缝隙。正式游戏回放也检查了 25→26 手。截图 `artifacts/motion-*.jpg`。这些检查不等于所有复杂棋形的视觉质量或各设备帧率均已验证。

## 气脉系统回归审查（2026-11-23）

本轮 102 项测试全部通过，类型检查与生产构建通过。52 份人工 SGF 来自 26 类局面各一份原色/反色；额外执行 8 种旋转镜像检查、9/13/19 路固定随机种子合法落子序列、三份真实棋谱 705 手回放及其黑白各类过渡、每 70ms 快速反转 20 次。普通悔棋、退场状态重定向、断点连续性、残留清理新增覆盖。

浏览器逐页检查回归库的实际 GPU 画面，并在跳连页检查快速模式 14% 的中间状态和 100% 恢复状态；诊断使用生产曲面，但卡片不包含正式棋桌阴影，不能代替主游戏检查。当前用户的 9 路三白围空点局面已单独保存并在主游戏核对。旧的二维粗略轮廓测试已更名，避免误称为实际三维接缝测试。

修复：普通悔棋原来未启用动画；退场连接不更新新的合并目标；短斜连宽肩部挤在空点周围；多路材料相交出现硬折边。棋身半径、厚度及材质未改。构建仍有主包超过 500kB 提示。未验证征子、劫争价值、双活等完整战术判断，也没有作全设备帧率保证。

## 实际画面复核：空点与残影（2026-11-23）

发现并修复四向直跳穿过空点中心、交叉成小结的视觉问题：直跳改为轻微绕开空点，边角朝内绕行；固定棋身、斜连和实连不改。新增几何检查包含最大呼吸宽度下的空点净空、根部切线及四边方向。完整检查 105 项通过，类型与生产构建通过。

浏览器逐页检查 52 个局面的实际 GPU 卡片。终态每个可见空点取中心 7×7 像素，与同相机无棋子的棋盘渲染比较；RGB 最大差超过 12 判为遮挡。各页窗口数为 218、240、236、260、204、254、78，合计 1490；本轮全部零遮挡。此项只证明采样窗口露出，不等于整个空区域完全没有虚连。

快速模式检查了 14%、24%、60% 的过渡帧和 100% 终态。跳连页及打吃/提子/劫页的 12 个有落子场景（含反色）在最终恢复后，与相同时间重新建立的干净状态整幅 GPU 图像比较，RGB 误差阈值 2，均无超阈值像素。中间帧不显示“测试通过”或零差异结论，明确标为尚未进行终态像素判定。规则与状态测试不替代这些实际图像检查。

证据：`artifacts/qi-mai-empty-before.jpg`、`artifacts/qi-mai-empty-after.jpg`、`artifacts/qi-mai-user-empty-clear.jpg`、`artifacts/qi-mai-rapid-pixel-restored.jpg`。卡片没有正式棋桌阴影，主游戏另行观察；不同设备仍需复核。

## 走向与交汇简化（2026-11-23）

新增弱跳连退隐与替代路径受威胁恢复测试，以及原色/反色 `route-reveal.sgf`；回归库增至 54 份、完整测试 109 项通过，类型检查和构建通过。直跳的弯曲沿完整半跨度分布；小跳只有在两段无威胁、强度更高的斜连已表达同一潜在联系时退隐，不改变规则链接。

浏览器重新逐页核对终态空点像素，7 页窗口数 218、240、236、260、204、254、140，均零遮挡。检查四向/三白实际图像，交叉织线变为清楚的斜向联系；检查跳连、提子、劫等相邻案例，必要跳连仍存在。新增案例快速模式 24% 中间帧与 100% 复原帧已检查，最终与同时间干净状态渲染无超阈值像素差异。图：`artifacts/qi-mai-flow-junctions.jpg`。棋子尺寸、圆润曲面、材质未调整。

## 真实棋谱中的退隐/恢复连续性（2026-11-23）

展示进度与强度解耦，GPU 不再在强度阈值附近提前饱和或提前消失。新增测试从三份真实 SGF 自动抽取有效小跳仍存在但展示发生变化的事件，检查 99 个时间采样点严格渐变、快速反转从当前展示值继续。

浏览器用古力—周睿羊 19 路真实棋谱核对：白棋第 127 手恢复（35%、70%）、第 130 手退隐（65%）；黑棋第 222 手恢复（50%）、第 225 手退隐（65%）。随后白棋 127、黑棋 222 采用 120/100/120ms 间隔的落子/悔棋往返，查看 28% 与最终恢复帧。发现新落子缩回时截面上下颠倒造成尖刺，加入正厚度约束后在同一白棋帧复查消除。新增全生命周期截面检查，完整测试 111 项、类型和构建通过。

`dev/transition-review.html?presentation=1` 保留这组真实事件，并提供单手/快速悔棋模式。手动阶段切换同步渲染，静止阶段不反复提交 GPU 帧，避免后台 rAF 暂停导致截图落后于控件。证据为 `artifacts/qi-mai-real-white-reveal70.jpg`、`artifacts/qi-mai-real-white-hide65.jpg`、`artifacts/qi-mai-real-rapid28.jpg`。该页用于开发检查，不改变游戏视角。


## 分瓣汇流检查（2026-11-23）

新增 crowded-hub / crowded-hub-swap 两份五向同根 SGF，棋谱库现为 56 份。角向分配测试覆盖相反方向不竞争、近方向优先收束、旋转不变性、连续显现和 GPU 角向矩等价性；截面测试覆盖根部和中点不动、肩部缩窄、厚度保持正值、实连不变。

实际浏览器查看：古力 × 周睿羊 19 路第 127 手白棋恢复 70%，白棋快速悔棋 28% 和终态；最终方向算法下第 222 手黑棋快速悔棋 28% 和终态。三白围空点、四向交叉所在第 6 页检查 254 个空点无覆盖；第 7 页含新增五向同根场景，194 个空点无覆盖。手工目视检查交汇与空点；不能仅以中心像素通过代替视觉判断。

`npm run check`：117 项测试通过，类型检查和构建通过。保留既有构建体积提示。截图：artifacts/qi-mai-junction-white127.jpg、artifacts/qi-mai-junction-fans.jpg。


## 低位连接样板与19路案例拼盘（2026-11-23）

`/dev/connection-lab.html` 提供双子实连、斜连、小跳、三子围空、四向交汇和五向受压交汇的黑白对照，可切换旧版与新样板、正俯视与侧视。新样板只在显式传入 envelopePrototype 时使用，主游戏默认仍是原实现。新虚连采用低位短根截面，局部附件先取最小距离包络，再与固定棋子融合一次；实连保持切线匹配的鞍形截面。没有把样板直接作为视觉定稿。

`/dev/case-atlas.html?board=12` 将全部56份案例安全排成14张19路棋盘，每盘4例；保留边角距离（3路以内）、气数、实虚连类型及受威胁状态。预留全部后续落子位置，案例之间切比雪夫距离至少4，避免跨案例虚连。支持落子前/案例终局、新旧方案、点案例局部放大。每份棋谱独立执行后续手数再合并显示，拼盘不是同一场合法对局。

新增测试检查所有案例在落子前/终局拼盘中的气与连接一致性，及虚连截面正厚度、单调收腰、圆顶高度保护。`npm run check` 共120项测试通过，类型检查与构建通过。浏览器实际检查局部实连、小跳、斜连侧视、三白与四向/五向交汇，以及古力×周睿羊第127手新样板预览。实战预览入口：`/dev/transition-review.html?presentation=1&prototype=1`。仍需后续视觉评审及完整动画回归后才考虑替换主游戏。


## 当前验收顺序与紧凑棋盘（2026-11-23，更新）

以本节为准：先验收静态案例，动画入口已从案例总览隐藏，不能用动画或测试数量代替静态形体质量。56例按真实占地排入8张19路棋盘，数量9/8/8/7/6/8/7/3，不设每盘四例上限。逐手验证棋块集合、气的具体位置、连接类型及受威胁状态；预留后续落子并保持跨案例4路间距。保留全部原边角邻域。实际发现并修复了边界映射只对气数不对气位置的问题。

GPU检查同时统计棋子可见性与空点中心，而非只验证空白点（空白shader错误也会让空点检查虚假通过）。当前形体核心只生成一次完整连接，固定石体与连接包络各计算一次，移除旧两半路径、角度补偿和运行时新旧分支。新增静态端点交换对称、重复边/遍历顺序不增体积、拥挤棋子圆顶保留测试。

按用户最新审美反馈：删除所有侧向绕行。连接沿两子轴线；下垂只改变高度。跳连在中间格点保留0.17路的短留白，直接表示虚联系，不能将这种留白解释为对方切断。根部附着长度限制在石体附近，不随跳距扩大成长薄片。棋子半径0.455、高度0.35及材质不变。当前总览/局部页/主游戏共用同一核心。


## 最终静态验收入口：一盘基础形体（本节覆盖上文八盘方案）

用户要求直接密排而非靠安全空白隔离。`packVisualCases` 对每例独立求规则模型，只平移已求出的石体/连接 primitives，共用19路展示盘。主入口 `/dev/case-atlas.html` 默认20个基础形体黑白例，全部在一盘；完整56例分3盘，分别19/29/8例。展示拼盘标记 presentationOnly，禁止作为单个真实对局通过 atlasPosition 计算。保留原 packCases 仅用于规则隔离测试。

已验证3盘前后共6幅静态画面：棋子均可见，空点中心均未遮挡。增加visual-atlas测试逐项对照独立案例与合成primitive，确保密排没有产生跨案例连接。重构后的当前核心应用于主游戏和测试页：3D实体+正俯视正交相机，直向虚连，空点短留白；不再使用旧版侧向绕行、角向拥挤补偿、两个端点各自生成半截的算法。动画功能不作为本阶段设计验收，页面已移除动画入口。

137项测试及类型检查通过。静态美术品质仍须以实际画面评审，不能由测试结果宣称达标。
