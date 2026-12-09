# C3-4 + C3-5 性能与图片加载优化报告（2026-11-18）

项目：中国旅行图鉴 China Travel Atlas。仓库 `~/workspace/china-travel-atlas`（分支 main）。
范围：C3-4 性能与图片加载优化 + C3-5 图片容错。本报告为 2026-11-18 四阶段（05:00 开发 / 13:00 集成 / 18:00 验收 / 20:00 统一汇报）的当日汇总报告。
证据目录：`~/workspace/cta_audit/c3-4-5/`（`STATE.md`、`BASELINE.md`、`probe-*.mjs`、`logs/`、`shots/`）。
报告内每个数字均可在证据目录的日志或 JSON 文件中找到来源；本阶段未执行任何新的测试，所有测试结果均为上午、下午、验收三阶段实际执行的结果。

## 一、执行摘要与完成状态

- **本地代码修改：已完成**。版本 `20261116c` → `20261118d`（上午 `20261118c`，下午因改了 `main.css` 与 `ui.js` 按规则递增为 `20261118d`，验收结束仍为 `20261118d`）。
- **Git 提交：未完成。推送：未完成。线上部署：未完成。** 全程未提交、未推送、未部署，等 ChatGPT 审核后定夺。
- 核心成果（验收复测，见 §四）：
  - 桌面端 CLS **1.024 → 0**（本轮重点，已根除）。
  - 首页图片传输：390 宽 **1183KB → 552KB（−53%）**；1440 宽 **1704KB → 1146KB（−33%）**；详情页图片 679KB 不变。
  - 官方回归 **659/659 全过**；验证探针重跑 probe-verify **12/12**、probe-c **15/15**、probe-d **79/79**；SW 离线 **27/27**、升级 **43/43**。
  - 三配置 0 重复图片 URL、0 页面/控制台错误；图片字节上午、下午、验收三轮完全一致，无回退。
- 本阶段无新缺陷、无需修复。6 个清单外套件失败与 C3-3 同因，属 C3-6，不在本轮修（见 §九、§十）。
- 汇报后停止，等待 ChatGPT 审核；**不进 C3-6、不启动 B6**。

## 二、实际修改文件清单

本轮实际修改的仓库文件（11 个，见 `STATE.md`「修改文件清单」；本阶段复核 `git status`，11 个均在已修改列表中）：

| 文件 | 改动 |
| --- | --- |
| `index.html` | 首绘前内联脚本按 hash 预置 `home-hero` + `home-boot`；19 处 `?v=` → `20261118d` |
| `assets/css/main.css` | `body.home-boot #app` 首屏预留（min-height `max(540px,100svh)` + `#141210` 底色；加载文案 `margin:0`）；`.gallery-thumbs` / `.credit-img` 失败占位尺寸；`.lb-fallback` / `.lb-retry` 灯箱回退样式；下午新增 `.img-err` 14px 占位规则 |
| `assets/js/config.js` | `assetV` → `20261118d` |
| `sw.js` | `AV` → `20261118d` |
| `assets/js/router.js` | `render()` 按路由同步 toggle `home-hero`（不再先移除、等异步挂载再加回）；非首页撤 `home-boot` |
| `assets/js/pages-home.js` | 轮播第 3 张起 `data-src` 按需装载 + `armSlide`（切到某张即装载该张与下一张）；删除 `new Image()` 以 `.src` 预加载第 2 张；挂载成功/失败时移除 `home-boot`；主题/精选图加 `decoding="async"` |
| `assets/js/pages-detail.js` | 画廊首图/缩略图加 `decoding="async"`；缩略图加 class + onerror；灯箱加失败回退 + 重试（error/load 监听） |
| `assets/js/pages-discover.js`、`assets/js/ui.js`（destCard）、`assets/js/pages-planner.js`、`assets/js/pages-credits.js` | 全部 `<img>` 加 `decoding="async"`；规划/版权缩略图补 onerror；下午 `ui.js` 的 `imgErr` 加 `img-err` 类 |
| 证据目录新增（不在仓库内） | `probe-cls.mjs`、`probe-verify.mjs`、`probe-cls-diag.mjs`、`probe-c.mjs`、`probe-d.mjs`、`accept-shots.mjs`、`run-regression-accept.sh`；`logs/` 与 `shots/` 见 §六、§九 |

说明：`git status` 显示共 31 个已修改文件（见 §十一），其余 20 个是 C2-A / C2-B / C3-0–C3-3 等前期未提交的工作，本轮未动。

## 三、每项优化的实现方式与解决问题

1. **桌面 CLS 1.024 → 0**（C3-4 任务 A，本轮重点）。根因：首页异步挂载时顶栏先画后消失 + `#app` 由短加载文案换成 100svh 轮播；另挖出加载文案 `<p>` 16px margin 塌陷致残留 CLS 0.011→0.022。修法：首绘前内联脚本按 hash 预置 `home-hero` + `home-boot`；`router.render()` 按路由同步 toggle，不再先移除等异步挂载加回；`body.home-boot #app` 首屏预留（min-height `max(540px,100svh)` + `#141210` 底色）；加载文案 `margin:0`。
2. **轮播第 2 张重复下载**（C3-0 P1-6）。原 `pages-home.js:220-222` 用 `new Image()` 以 `.src` 预加载，lazy 图未加载时回退 2400w `.src`，与实际 srcset 候选重复下载（移动端实测：2400w 预加载 453KB）。修法：删除该预加载，改为按需装载；移动端复测 2400w 预加载 453KB 消失，第 2 张只下 1200w 147KB。
3. **`loading="lazy"` 在轮播上失效**。5 张轮播图叠在视口内，首屏全下。修法：第 3 张起改为 `data-src` 按需装载 + `armSlide`（切到某张即装载该张与下一张）。perf-images 套件：首页图片请求 9 → 5。
4. **全站 `<img>` 补 `decoding="async"`**。本阶段复核：全仓共 **16 处**（`pages-home.js` 5、`pages-discover.js` 5、`pages-detail.js` 2、`pages-credits.js` 2、`pages-planner.js` 1、`ui.js` 1），分布覆盖全部图片站点。注：`STATE.md` 记为 17 处，本轮以 `grep -rn 'decoding="async"'` 全仓复核更正为 16 处（见 §十）。
5. **onerror 补齐与灯箱回退**（C3-4 任务 B）。详情/规划/版权缩略图补 onerror（失败占位保持原尺寸）；灯箱 `lb-img` 接入失败回退 + 重试（此前无 onerror，`ui.js:123` 只覆盖画廊重试路径）。
6. **移动端无不必要高分辨率图**。390 / dsf2 下轮播取 1200w / 竖屏版。
7. **失败占位文字溢出真缺陷**（C3-5 任务 C，下午发现并修复）。`imgErr` 生成的“图片加载失败”文字占位继承 `.card-img-placeholder` 的 44px 字号，在 120/160px 缩略图框内折成两行溢出框外（版权页截图实证）。修法：占位 div 加 `img-err` 类、CSS 以 14px 覆盖（无图占位仍 44px 不动）；详情/规划/版权三类缩略图复测均无溢出。

## 四、优化前后性能数据

测量方法：`~/workspace/cta_audit/c3-4-5/probe-perf.mjs`（Playwright 自带 Chromium），`python3 -m http.server` 本地无节流，每配置冷启动 3 轮（全新上下文，无缓存、无 SW 控制）取中位数。localhost 无节流数字只用于优化前后同方法对比，不是真实网络数据。LCP 各轮波动 228–688ms，属 localhost 同方法噪声；图片字节三轮完全一致。

| 配置 | 阶段 | LCP（中位数） | CLS | 请求数 | 图片请求 | 图片传输 | 总传输 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| home-390 | 基线（00:40） | 320ms（252/320/484） | 0 | 33 | 11 | 1183KB | 1432KB |
| home-390 | 上午复测 | 248ms（236/248/504） | 0 | 29 | 7 | 552KB | 806KB |
| home-390 | 下午复测 | 364ms（292/364/432） | 0 | 29 | 7 | 552KB | 806KB |
| home-390 | **18:00 验收复测** | **356ms（228/356/688）** | **0** | **29** | **7** | **552KB** | **806KB** |
| home-1440 | 基线（00:40） | 400ms（344/400/456） | **1.024**（1.021/1.024/1.024） | 32 | 10 | 1704KB | 1953KB |
| home-1440 | 上午复测 | 348ms（316/348/444） | 0 | 29 | 7 | 1146KB | 1400KB |
| home-1440 | 下午复测 | 324ms（316/324/352） | 0 | 29 | 7 | 1146KB | 1400KB |
| home-1440 | **18:00 验收复测** | **360ms（344/360/448）** | **0** | **29** | **7** | **1146KB** | **1400KB** |
| detail-390（西湖） | 基线（00:40） | 352ms（324/352/656） | 0 | 33 | 11 | 679KB | 1019KB |
| detail-390（西湖） | 上午复测 | 320ms（308/320/348） | 0 | 33 | 11 | 679KB | 1024KB |
| detail-390（西湖） | 下午复测 | 312ms（304/312/344） | 0 | 33 | 11 | 679KB | 1024KB |
| detail-390（西湖） | **18:00 验收复测** | **292ms（292/292/436）** | **0** | **33** | **11** | **679KB** | **1024KB** |

来源：`logs/baseline-2026-11-18.json`、`logs/after-2026-11-18.json`（上午）、`logs/after-2026-11-18-pm.json`（下午）、`logs/after-accept-2026-11-18.json`（验收）。本阶段逐项复核四份 JSON，中位数与各轮数值一致。

结论：home-390 LCP 320 → 356ms 在噪声内，图片 1183 → 552KB（−53%）；home-1440 LCP 400 → 360ms、CLS 1.024 → 0、图片 1704 → 1146KB（−33%）；detail-390 LCP 352 → 292ms、图片 679KB 不变。三配置均 0 重复图片 URL、0 页面/控制台错误。基线 3 秒窗口内未观测到同 URL 重复图片请求（P1-6 是同图不同 URL 的重复下载，须切换轮播后统计请求与字节才能观测）。

## 五、浏览器测试环境与真实测试结果

- **测试环境**：Playwright 自带 Chromium（`chromium.launch()`，不传 executablePath）；部分套件 Firefox 模式（c2b、related、planner-edit、smoke-http）；本地 `python3 -m http.server`（端口 8135 / 8130 / 8124 / 8125 / 8126）；冷启动全新上下文、无缓存、无 SW 控制；每配置 3 轮取中位数；本地无节流。验收开始时 `/tmp/cta-state-site` 夹具不存在（/tmp 会话清理），已用 `tools/build-fixture.mjs --out /tmp/cta-state-site --force` 从当前工作树重建（303 文件），回归 8125 套件据此运行。测试服务器已关闭（本阶段复核：无监听端口）。
- **真实浏览器测试（非静态检查）**：probe-perf（性能）、probe-cls（CLS 来源 + 轮播切换请求/字节）、probe-verify（11→12 项验证）、probe-c（15 项图片容错）、probe-d（79 项移动端）、sw-offline、sw-upgrade、官方回归 659 项、验收截图探针 accept-shots。结果：probe-verify **12/12**、probe-c **15/15**、probe-d **79/79**（`logs/probe-{verify,c,d}-accept.log` 均为 `ALL CHECKS PASSED`；`logs/verify[-c/-d]-accept-2026-11-18.json` 逐项复核，ok 全为 true）；上午 probe-verify 下午重跑全过（`logs/verify-2026-11-18-pm.json`）。
- **未做真机测试**：K80 真机、读屏、真实线上 SW 升级未观测（长期遗留，见 §十）；k80-equiv 套件失败属 C3-6（`.hero-img` 选择器问题），不是真机测试。

## 六、桌面 / 移动 / 窄屏截图路径

全部位于 `~/workspace/cta_audit/c3-4-5/shots/`（本阶段复核：共 37 张，均非空；其中 5 张 `c33-*` 为 C3-3 遗留）：

- 上午（5 张）：`home-1440.png`、`home-390.png`、`detail-390.png`、`detail-390-lightbox.png`、`home-1440-slide3.png`
- 下午图片容错（4 张）：`c-hero-404-1440.png`、`c-hero-timeout-390.png`、`c-credits-404-1440.png`、`c-planner-404-390.png`
- 下午移动端（18 张）：`d-{320,360,375,390,390-land,375-land}-{home,detail,discover}.png`（320/360/375/390 竖屏 + 844×390 / 667×375 横屏 × 首页/详情/发现）
- 18:00 验收新拍（5 张，`accept-shots.mjs`）：`acc-home-1440.png`、`acc-home-390.png`、`acc-home-320.png`、`acc-offline-home-390.png`（SW 已接管、离线横幅“当前离线，显示的是已缓存内容。”、内容正常渲染）、`acc-hero-404-1440.png`

## 七、图片失败降级验证

probe-c **15/15**（`logs/verify-c-accept-2026-11-18.json`，逐项复核全 ok）：

- 轮播第 1 张 404：占位 1440×900 满幅、自动播放继续切到第 2 张、无无限重试（预加载 + img 共 2 次请求）、无 JS 页错。
- 第 3 张 `data-src` 超时：切到该张时占位、单次请求、无重试风暴。
- 版权页 hero / 卡片 404：160×100 占位，无溢出；详情缩略图 120×75、规划缩略图 324×203（移动端 `.plan-thumb` 为 `width:100%`，占位随卡片宽，比例 16/10 正常），均无溢出。
- probe-verify 12/12 覆盖：自动播放两轮无空白帧、缩略图 / 灯箱 / 规划缩略图失败回退与重试（灯箱重试后恢复，`naturalWidth: 1600`）、发现/版权页零错误。
- 背景图：站内无内容型 CSS `background-image`（`url(` 0 处），降级靠纯色底 + 微光渐变。
- 404 资源本身的 console 报错是浏览器固有行为，不计为页错。
- 探针方法记录：SW 接管页面后，图片请求走 SW 的 `fetch()`，`page.route` 拦截不到（实测 route 回调不触发、响应 `fromServiceWorker=true`）；超时探针改用 `serviceWorkers:'block'` 上下文才生效。详情画廊缩略图是横向滚动轨道（`track.scrollTo`），非换 src，探针以 scrollLeft 断言。未打开的灯箱模板 img（`.lb-img` 空 src）不计为破图。

## 八、SW 与离线兼容验证

- sw-offline **27/27**、sw-upgrade **43/43**（`logs/sw-offline-2026-11-18.log`、`logs/sw-upgrade-2026-11-18.log`，`SUMMARY` 行逐项复核；验收回归中两套件 exit=0）：离线首页 / 已访问详情离线 / 图片缓存 / 404 不入缓存 / FIFO 80 条封顶 / 安装失败保护（旧版可用 + 诊断记录）/ `20261105f` 旧版升级到当前版 / 多标签页均通过；夹具由当前树现场构建，版本 `20261118d`。
- 本轮图片优化未引起缓存重复、版本不一致或离线图片丢失，无需调缓存策略。
- 验收截图 `acc-offline-home-390.png`：SW 已接管、离线横幅正常、内容正常渲染。

## 九、回归实际数量 / 通过 / 失败

**官方回归 659/659 全过**（2026-11-18 18:00 验收，`logs/c345-regression-summary.log`、`logs/unit-2026-11-18.log`、`logs/c345-*.log`；本阶段复核：15 个官方套件 exit 均为 0，单元 pass 146 / fail 0；逐套件计数与 C3-3 报告的口径完全一致）：

| 套件 | 通过 / 总数 | 套件 | 通过 / 总数 |
| --- | --- | --- | --- |
| 单元测试 | 146/146 | b3-accept | 28，0 FAIL |
| c1-accept | 50，0 FAIL | b4-accept | 44，0 FAIL |
| c2a-accept | 59，0 FAIL | b4-1-accept | 44，0 FAIL |
| c2a-invalid-evidence | 27，0 FAIL | b5-accept | 72/72 |
| c2b-accept | 38/38 | related | 7/7 |
| cta22-accept | 42，0 FAIL | planner-edit | 11/11 |
| b1-accept | 19，0 FAIL | smoke-http + smoke | 24/24 + 24/24 |
| b2-accept | 24，0 FAIL | **合计** | **659/659** |

计数核对：单元 146 + 15 套件 513 = 659。本阶段抽查复核了 9 个套件日志的计数行（c1 50 OK 行、c2a 59 OK 行、cta22 42 PASS 行、invalid-evidence 27、c2b 38/38、b5 72/72、related 7/7、planner-edit 11/11、smoke 24/24 + 24/24），其余 b1–b4-1 五套件按 C3-3 报告同口径计数（见 C3-3 报告 §官方回归表）；全部 15 个套件 exit=0 已逐一复核。

**清单外 5 通过**：sw-offline 27/27、sw-upgrade 43/43、lightbox-focus 17/17、perf-images exit=0（首页图片请求 9 → 5）、weather-off 7/7。

**清单外 6 失败，与 C3-3 同因同选择器，属 C3-6，不在本轮修**（`logs/c345-regression-summary.log` exit=1，逐项复核）：

| 套件 | 失败表现 |
| --- | --- |
| k80-equiv | `.hero-img` 选择器问题 |
| gallery | 8/9，同一 FAIL |
| discover-state | `#home-body .dest-card`（firefox 模式，`cta.test` 不可解析、`/etc/hosts` 只读所致） |
| url-sync | 11/13，同 2 FAIL |
| ux-improve | `#home-body .card-grid` |
| ui-upgrade | `.hero-eyebrow` |

无一指向 C3-4 / C3-5 改动。

## 十、未完成与遗留问题

1. **6 套件失败属 C3-6**（见 §九），不在本轮修，等评审定夺。
2. **已知但未改（留待评审定夺，下午未动）**：详情画廊第 2、3 张全图在首屏附近即加载（横滑轨道近视口懒加载，3 张全图 + 3 缩略图共约 380KB，CLS 0、LCP 不受影响）；首页 LCP 元素是 H1 下的 `<p>` 文案而非轮播图（248–364ms，无需动）。
3. **长期未观测**：K80 真机、读屏、真实线上 SW 升级未观测；M1 13 个偏远目的地为空；无交通时间；新闻需人工更新；亚丁湖面移动竖屏偏底（C3-3 / B6 遗留）。
4. **本阶段复核发现的计数更正**（功能验证不受影响，均已按日志/文件实际值更正）：
   - probe-verify 实际 **12 项**（`STATE.md` 上午/下午写 11 项有误；`logs/verify-accept-2026-11-18.json` 逐项数得 12 项全 ok）。
   - probe-d 实际 **79 项**（`STATE.md` 写 80 项有误；`logs/verify-d-accept-2026-11-18.json` 逐项数得 79 项全 ok）。
   - `decoding="async"` 实际 **16 处**（`STATE.md` 写 17 处有误；全仓 `grep` 数得 16 处，分布见 §三第 4 条）。
5. 测试服务器已关闭；验收夹具 `/tmp/cta-state-site` 由当前工作树重建（303 文件）。

## 十一、分支 / HEAD / Git 状态

本阶段以 git 命令实际复核（2026-11-18 约 20:00，验收后无变化）：

- 分支：`main`；HEAD：`9530f69f5720146cf4955ae039ef5234b6571f01`（`feat: release CTA B0-B5 experience improvements`），与 00:40 基线一致，未变。
- 工作区：**31 已修改、23 未跟踪、暂存区空**；diff 1375 insertions(+)、407 deletions(−)。
- 31 个已修改文件：`assets/css/main.css`、`assets/js/app.js`、`assets/js/config.js`、`assets/js/errors.js`、`assets/js/pages-credits.js`、`assets/js/pages-detail.js`、`assets/js/pages-discover.js`、`assets/js/pages-favorites.js`、`assets/js/pages-home.js`、`assets/js/pages-planner.js`、`assets/js/router.js`、`assets/js/services/planner-service.js`、`assets/js/ui.js`、`data/heroes.json`、`index.html`、`manifest.json`、`sw.js`、`tests/e2e/b4-1-accept.mjs`、`tests/e2e/b5-accept.mjs`、`tests/e2e/cta22-accept.mjs`、`tests/e2e/discover-state.mjs`、`tests/e2e/k80-equiv.mjs`、`tests/e2e/lightbox-focus.mjs`、`tests/e2e/related.mjs`、`tests/e2e/smoke-http.mjs`、`tests/e2e/smoke.mjs`、`tests/e2e/sw-offline.mjs`、`tests/e2e/ux-improve.mjs`、`tests/e2e/weather-off.mjs`、`tests/unit/planner-generation-geo.test.mjs`、`tests/unit/planner.test.mjs`。其中本轮改动的 11 个见 §二；其余 20 个为前期未提交工作，本轮未动。
- 23 个未跟踪文件含 `docs/daily-report-2026-11-17.md`（另一会话的跨项目日报，**未动**）与本报告 `docs/c3-4-c3-5-performance-image-report-2026-11-18.md`（本阶段新增，未跟踪）。
- 未执行 `git reset` / `clean` / `checkout` 覆盖 / `restore`；未删除或覆盖任何既有未提交修改与未跟踪文件。

## 十二、本地与线上版本

- **本地版本：`20261118d`**。三处一致：`assets/js/config.js` 的 `assetV`、`sw.js` 的 `AV`、`index.html` 19 处 `?v=20261118d`；本阶段复核：`config.js` / `sw.js` / `index.html` 中无 `20261116c` / `20261118c` / `20261105f` 残留。
- **线上版本：`20261105f`**（未变）。本阶段实时复核：请求 GitHub Pages `https://lucaskevinsd-glitch.github.io/china-travel-atlas/assets/js/config.js`，返回 `assetV: '20261105f'`，HTTP 200。本地 `20261118d` 尚未部署，线上仍是 B0–B5 发布版。

## 十三、是否提交 / 推送 / 部署

| 状态 | 结果 |
| --- | --- |
| 本地代码修改完成 | ✅ 已完成（版本 `20261118d`，见 §二） |
| Git 提交完成 | ❌ 未提交（HEAD 仍为 `9530f69`，暂存区空） |
| 推送完成 | ❌ 未推送 |
| 线上部署完成 | ❌ 未部署（线上仍为 `20261105f`，见 §十二） |

本报告为新增未跟踪文件 `docs/c3-4-c3-5-performance-image-report-2026-11-18.md`，未提交。汇报后停止，等待 ChatGPT 审核；**不进 C3-6、不启动 B6**。
