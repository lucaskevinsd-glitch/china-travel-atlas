# C3-0：全站质量治理审计与修复路线规划报告

- 项目：中国旅行图鉴（China Travel Atlas）
- 阶段：C3-0（只读审计、问题复核、修复方案设计）
- 执行者：MuseAI
- 总设计师：ChatGPT
- 执行日期：2026-11-12
- 本地版本：`20261109b`（C1 + C2-A + C2-B 累计未提交状态）
- 线上版本：`20261105f`（已实测核实：线上 `sw.js` VERSION=`cta-v1-20261105f`，`config.js` assetV=`20261105f`）
- 远程 main：`9530f69f5720146cf4955ae039ef5234b6571f01`
- 性质：本轮**只审计、不修改产品代码**。唯一新增文件为本报告；全部探针脚本、截图、日志均在仓库外（`~/workspace/cta_audit/c3-0/`）。

## 一、执行环境与 Git 基线

### 1.1 Git 状态（执行前 = 执行后，见 §十）

执行前核实（2026-11-12 18:00）：

- 分支：`main`；HEAD：`9530f69f5720146cf4955ae039ef5234b6571f01`
- `git fetch origin main` 后 `origin/main` = `9530f69`，与本地 HEAD 一致，远程无新提交
- 已修改 17 个文件，未跟踪 13 个文件，暂存区为空
- `git diff --stat`：736 插入 / 224 删除，与 C2-B 报告及 C2-A 审计记录一致，无差异

已修改（17）：`assets/css/main.css`、`assets/js/config.js`、`assets/js/errors.js`、`assets/js/pages-detail.js`、`assets/js/pages-favorites.js`、`assets/js/pages-home.js`、`assets/js/pages-planner.js`、`assets/js/services/planner-service.js`、`assets/js/ui.js`、`index.html`、`sw.js`、`tests/e2e/b5-accept.mjs`、`tests/e2e/related.mjs`、`tests/e2e/smoke-http.mjs`、`tests/e2e/smoke.mjs`、`tests/unit/planner-generation-geo.test.mjs`、`tests/unit/planner.test.mjs`。

未跟踪（13）：`docs/phase-c-product-roadmap-audit-2026-11.md`、`docs/phase-c1-planner-integrity-report-2026-11.md`、`docs/phase-c2a-multi-destination-report-2026-11.md`、`docs/phase-c2b-experience-and-route-quality-report-2026-11.md`、`tests/e2e/c1-accept.mjs`、`tests/e2e/c2a-accept.mjs`、`tests/e2e/c2a-invalid-evidence.mjs`、`tests/e2e/c2b-accept.mjs`、`tests/unit/planner-invalid-dest.test.mjs`、`tests/unit/planner-multi-pin.test.mjs`、`tests/unit/planner-route-quality.test.mjs`、`tests/unit/planner-theme-filter.test.mjs`、`tests/unit/recommendations-empty.test.mjs`。

本轮未执行 `reset`、`clean`、`checkout`、`restore`、`commit`、`push`、部署中的任何一项。

### 1.2 版本同步核查（通过）

- `assets/js/config.js:5` `assetV: '20261109b'`
- `sw.js:4-5` `VERSION = 'cta-v1-20261109b'`，`AV = '20261109b'`
- `index.html`：19 处 `?v=20261109b`，无其他版本
- 旧版字符串（`20261109a` / `20261105f` / `20261107b`）在 `assets/`、`index.html`、`sw.js` 中残留 0 处
- SW 预缓存清单（CORE 20 + DATA 6 = 26 个 URL）逐一核查文件存在，缺失 0 个

### 1.3 执行环境

- 本机：Node v24.22.1、Python 3.12.3、Git 2.43；2 核 / 7.7 GiB
- 浏览器：Playwright 自带 Chromium（`chromium-1248`）与 Firefox（`firefox-1555`）；托管 Chromium（`/opt/meta-chromium/chrome`）因 Hatch WebGL domain policy 无法启动（与 C2-B 结论一致）
- 本地服务器：`python3 -m http.server`，8130（主回归）、8124（冒烟）、8125（planner-edit 等）、8126（weather-off）、8131（本轮审计探针专用，与回归隔离）
- Lighthouse 12（`npx -y lighthouse@12`，CHROME_PATH 指向 Playwright Chromium），移动端模拟（moto g power），性能 + 无障碍两类
- REDMI K80：在线但无浏览器控制/截图能力，真机验收仍未执行（见 §七）

## 二、审计范围与方法

| 编号 | 审计域 | 方法与工具 |
| --- | --- | --- |
| C3-1 | 移动端与真实设备兼容性 | Playwright Chromium，1440/390/375/360 四视口 × 7 页面（首页/发现/详情×2/规划器/收藏/版权），全页截图 + 视口截图，文档级横向溢出逐元素检测；截图逐张目视核对 |
| C3-2 | 无障碍与键盘操作 | 代码审查（标题/语义/alt/焦点/减动效）+ 浏览器实测：Tab 序列、焦点可见性、路由焦点、灯箱陷阱、触控尺寸、计算样式对比度、H1 区域像素采样、Lighthouse 无障碍审计 |
| C3-3 | SW 与缓存升级 | 全文读 `sw.js` + `app.js` 注册逻辑；预缓存清单逐项核查；离线三组对照实验（首访/二访 Hash 导航/在线重载后离线）；线上 Pages 缓存头实测 |
| C3-4 | 图片加载与视觉降级 | 代码审查（`imgErr` / `galleryImgErr` / 全部 `<img>` 生成点）；真实解码检查（`complete && naturalWidth > 0`，非 HTTP 状态）；PIL 核查图片真实尺寸；srcset 行为对照实验 |
| C3-5 | 全站视觉与交互一致性 | 6 页截图目视对比；文案一致性 grep（天气/AI 等承诺性文案）；manifest 检查 |
| C3-6 | 性能与资源加载 | Performance API 实测（TTFB/DCL/load/LCP/CLS/传输量/请求数，按类型分项）；CLS 来源诊断（layout-shift sources）；Lighthouse 性能审计；仓库体积统计 |
| C3-7 | 新闻内容与有效期 | 全文读 `data/news.json`；过期过滤逻辑审查；源站链接逐条可达性检查 |
| C3-8 | 历史代码与维护性 | grep 引用分析（`_relatedFor` / `_weatherText` / weather-service）；CSS 类定义与引用交叉核查（含动态拼接构造）；行数与职责统计 |
| 测试复核 | 测试体系真实性/完整性/可重复性 | 全量回归重跑（单元 + 15 个任务书套件 + 10 个清单外套件）；失败日志逐条归因；`docs/testing.md` 与现状对照；数据校验工具重跑 |

探针脚本（仓库外，`~/workspace/cta_audit/c3-0/`）：`probe-visual.mjs`、`probe-perf-a11y.mjs`、`probe-3.mjs`、`probe-4.mjs`、`probe-img.mjs`、`probe-img2.mjs`、`probe-offline.mjs`、`probe-offline-c.mjs`、`probe-cls-throttled.mjs`、`run-regression.sh`。日志与截图见 §九。

## 三、发现的问题

严重程度：P0 数据丢失/严重功能失效/安全风险；P1 核心用户旅程受阻、跨版本升级失败、严重移动端问题；P2 无障碍、性能、视觉与交互缺陷；P3 低风险代码清理与维护性优化。

**本轮未发现 P0 问题。**

### P1（6 项）

#### P1-1（C3-3）离线外壳几乎不可达：首访后离线重载返回 503 纯文本

- 所属模块：Service Worker / 离线
- 代码位置：`sw.js:6-21`（CORE 清单无 `./index.html`）、`sw.js:29-45`（导航回退逻辑）
- 复现步骤（Chromium，全新上下文）：
  1. 在线打开首页一次，等待 SW 安装完成（缓存 26 项，见 P1-1 证据）；
  2. 断网，整页重载；
  3. 页面显示纯文本 `China Travel Atlas 离线：请检查网络连接后重试`，无任何站点内容。
- 证据：`probe-offline.mjs` A 组（首访后离线重载 → 503 文本）；B 组（首访 + Hash 导航到发现页后离线重载 → 仍 503，`index.html` 仍未入缓存）；C 组（在线整页重载一次后，缓存变为 27 项含 `/index.html`，离线重载恢复正常，显示首页内容与离线提示）。
- 根因（两点叠加）：
  1. `index.html` 不在预缓存清单内，仅靠导航 fetch 时的 `c.put('./index.html')` 写入；
  2. 本站为 Hash 路由，站内导航不产生导航请求；首访导航发生时 SW 尚未接管，因此 `index.html` 只有在"SW 安装完成后的某次在线整页重载"才会被缓存——绝大多数用户会话永远不会走到这一步。
- 用户影响：离线场景下本站基本不可用，与页内"当前离线，显示的是已缓存内容"提示的承诺不符。离线发现页本身可渲染（索引已预缓存，实测 42 卡），但用户进不来。
- 是否已有解决方案：有，方向明确——将 `./index.html` 加入 CORE 预缓存（C3-3 任务，见 §八）。

#### P1-2（C3-6）CLS 0.78–1.04：异步渲染替换加载占位，全站首屏大幅位移

- 所属模块：性能 / 首屏渲染
- 代码位置：`index.html:19-21`（`<main id="app">加载中…</p>`）、各 `pages-*.js` 的异步 `loadIndex()` 后整页 `innerHTML` 替换
- 复现步骤：全新上下文打开首页/发现页/详情页，用 PerformanceObserver 记录 layout-shift。
- 证据（直接测量，本地回环，4 次运行）：
  - 首页 390：CLS **1.040**（+1.000 @578ms：`body.home-hero` 由 390×296 变为 390×844；+0.040 @304ms）
  - 首页 1440：CLS **0.779**（+0.778：`main.app-main` 由 1120×166 变为 1120×900）与 **1.024**（另一次运行）
  - 发现页 1440：CLS **0.606**（+0.560：内容 div 由 1084×26 变为 1085×664）
  - 详情页 390：CLS **0.197**
  - CPU 4 倍节流复测首页 390：CLS 仍为 1.04，排除"本地太快"的解释。
- 根因：首屏先绘制"加载中…"占位（约 166px 高），数据加载完成后整页替换为完整内容（轮播 100vh / 长列表），无骨架屏、无最小高度预留。图片本身大多有宽高比预留（`.card-img` 有 `aspect-ratio: 8/5`），不是主因。
- 与 Lighthouse 的口径差异（必须说明）：Lighthouse 移动节流报告 CLS **0.042**（仅捕获到一次 0.042 的位移），与直接测量不一致。直接测量 4 次可复现、来源明确，以直接测量为准；差异原因未完全查明（可能与 Lighthouse 采样窗口/首绘时机有关），修复后应以真实 Chrome 用户体验数据复核。两种数值本报告均如实记录，不取舍。
- 用户影响：每次首访首屏内容都会跳动一次；弱网下占位显示更久，位移感知更明显。目标值：CLS < 0.1。
- 是否已有解决方案：有，方向明确——主区域骨架/最小高度预留（C3-4 任务）。

#### P1-3（C3-6）LCP 5.1 秒：渲染阻塞 + 异步数据依赖

- 所属模块：性能 / 首屏加载
- 代码位置：`index.html:28-45`（18 个同步 `<script>`，无 `defer`/`async`）、各页 `await loadIndex()` 后渲染
- 证据（Lighthouse 12，移动节流，本地服务器）：
  - 性能分 0.75；FCP 2.4s；**LCP 5.1s**（0.25 分）；TTI 5.2s；TBT 190ms；Speed Index 2.4s
  - LCP 元素为 `.home-h1 > p`（定位文案，非图片）；阶段分解：TTFB 9% / Render Delay **91%**（4656ms）
  - `render-blocking-resources`：预估节省 **1310ms**（18 个脚本 + CSS 全部渲染阻塞）
  - 本地无节流实测作对照：首页 1440 LCP 500ms、发现页 1440 LCP 1276ms、详情页 1440 LCP 776ms（本地回环数字仅供参考，不代表真实网络）。
- 用户影响：真实移动网络下首屏有效内容出现慢；LCP 目标值 < 2.5s。
- 是否已有解决方案：有，方向明确——脚本加 `defer`（保持加载顺序）、减少首屏阻塞、骨架先行（C3-4 任务）。注：`uses-text-compression`（预估省 148KB）与 `uses-long-cache-ttl` 为本地 `http.server` 无压缩/缓存头的产物，GitHub Pages 自带 gzip 与 `max-age=600`（已实测），**不是生产问题**，不列入修复。

#### P1-4（C3-3）详情页离线完全不可用

- 所属模块：Service Worker / 离线
- 代码位置：`sw.js`（DATA 清单无 `data/destinations/*.json` 分片；fetch 处理无运行时缓存写入）、`assets/js/data-service.js:86`（`getById` 按需拉分片）
- 复现步骤：在线打开首页（SW 已安装）→ 断网 → 打开任一详情页（如 `#/dest/west-lake-hangzhou`）。
- 证据：`probe-3.mjs` OFFLINE detail：页面显示"未找到 / 数据加载失败，请检查网络后重试"，无画廊、无内容。离线发现页对照组正常渲染 42 卡（索引已预缓存）。
- 根因：分片 JSON（`first-batch.json` 96KB、`batch2-drafts.json` 32KB）既不在预缓存清单内，SW fetch 处理也不做运行时缓存（`caches.match(...).then(hit => hit || fetch(...))`，无 `put`）。详情页永远离线不可用，即使之前访问过。
- 用户影响：离线场景下只能看列表，进不了任何详情；与 P1-1 叠加时离线体验基本为零。
- 是否已有解决方案：有，方向明确——分片加入预缓存或运行时缓存策略（C3-3 任务）。

#### P1-5（C3-3）SW 安装单点失败：`addAll` 任一 URL 失败则整个新版本无法安装

- 所属模块：Service Worker / 升级
- 代码位置：`sw.js:23`（`caches.open(VERSION).then(c => c.addAll([...CORE, ...DATA]))`）
- 复现步骤：代码审查结论，未做真实失败注入（需修改 SW 才能注入，按任务书不执行，记为设计风险）。
- 证据：`Cache.addAll` 是原子操作，26 个 URL 中任一 404/网络失败，整个 `install` 失败，`skipWaiting` 不执行，旧 SW 继续控制，新版本永不生效，且无任何用户可见提示（`app.js:19-20` 注册仅 `catch` 静默）。当前 26 个 URL 已逐一核查全部存在，风险在未来回归（如某次提交误删文件或改名漏同步）。
- 用户影响：一次小失误可导致全站版本升级静默失败，且难以察觉。
- 是否已有解决方案：有，方向明确——逐项 `add` + 失败记录与降级（或 `addAll` 分组），并加安装失败上报（C3-3 任务）。

#### P1-6（C3-4/C3-6）轮播图重复下载与首屏全量下载

- 所属模块：图片 / 性能
- 代码位置：`assets/js/pages-home.js:193-200`（第 2 张预加载用 `second.currentSrc || second.src`）、`pages-home.js:60-67`（全部 5 张幻灯片同时在 DOM 内，`loading="lazy"`）
- 复现步骤：全新上下文打开首页 390，统计图片请求。
- 证据（首页 390，本地实测）：
  - 同时下载了 `chongqing-2400.webp`（453KB）与 `chongqing-1200.webp`（147KB）：预加载代码取 `currentSrc`，但第 2 张为 lazy 且尚未加载，`currentSrc` 为空，回退到 `.src`（2400w）；随后幻灯片按 srcset 选中 1200w，又下载一次。**同图两版本，浪费 453KB**。
  - 5 张轮播图首屏全部下载（`jiuzhaigou-1200` 98KB 等均在首屏请求中）：幻灯片绝对定位重叠，全部位于视口几何范围内，`loading="lazy"` 对重叠幻灯片无效。
  - 首页 1440 首屏总传输 1941KB，其中图片 1346KB、`<link>` 预加载 398KB；首页 390 首屏 1464KB。
- 用户影响：移动端首屏多下载约 600KB+ 图片流量，弱网下更慢。
- 是否已有解决方案：有，方向明确——预加载按 srcset 规则选版（或只预加载当前 srcset 候选）、非活动幻灯片延迟加载（C3-4 任务）。

### P2（17 项）

#### P2-1（C3-2）4 个页面缺 H1

- 位置：发现页、详情页、规划器、收藏页的顶级标题均为 `<h2>`（`pages-discover.js:44`、`pages-detail.js:49`、`pages-planner.js:8`、`pages-favorites.js:5`）；仅首页（`pages-home.js:72`）与版权页（`pages-credits.js:19`）有 H1。
- 证据：视觉探针 28 个页面×视口：`h1=0` 出现在除首页/版权页外的全部页面。
- 用户影响：读屏用户无法通过 H1 快速确认页面主题；标题层级从 H2 开始，不合规范。Lighthouse `heading-order` 通过（它只检查顺序不跳级，不检查 H1 缺失），不能以此为合格证据。

#### P2-2（C3-2）路由切换不移动焦点、不更新标题

- 位置：`assets/js/router.js:19-40`（`render()` 仅 `window.scrollTo(0,0)`，无 `.focus()`、无 `document.title` 赋值）；`index.html:19` 的 `<main id="app" tabindex="-1">` 已预留焦点能力但无人调用。
- 证据：`probe-3.mjs` ROUTE-CLICK：点击"发现"后 `activeElement` 为 `body`（原链接被重渲染移除，焦点回落），`document.title` 仍为 `China Travel Atlas · 中国旅行图鉴`，`mainFocused=false`。视觉探针：7 个页面标题完全相同。
- 用户影响：读屏用户切换页面后无任何播报，不知道页面已变；浏览器历史/书签/标签页无法区分页面。

#### P2-3（C3-2）无跳过链接

- 位置：`index.html` 全站无 skip link（grep `skip` 0 命中）。
- 用户影响：键盘用户每页都要 Tab 穿过顶部导航（桌面）或底部导航才能到达内容；三套导航（顶栏/底部/页脚）链接重复，加重负担。

#### P2-4（C3-2）首页嵌套 `<main>`

- 位置：`assets/js/pages-home.js:96` 在已是 `<main id="app">` 的容器内又渲染一个 `<main>`。
- 证据：视觉探针首页 `mains=2`，其余页均为 1。
- 用户影响：违反 HTML 规范（main 不得嵌套）；读屏 landmark 导航出现两个 main，语义混乱。

#### P2-5（C3-2）首页 H1 白字在亮色轮播图上对比度仅 1.54:1

- 位置：`assets/css/main.css:389-391`（`.home-h1` 白字，仅 `text-shadow` 缓解）；`.car-slide::after` 渐变只压暗底部 48%，顶部无遮罩。
- 证据：对 390 截图（亚丁晴空，首张）H1 区域（x16-374, y16-87）像素采样：背景中位亮度 0.632，白字对比度中位 **1.54:1**、90 分位亮区 1.19:1；WCAG 大文本要求 3:1、正常文本 4.5:1。**未通过**。对照组：底部 caption 区因渐变压暗，对比度 18.47，通过。
- 说明：该问题与幻灯片有关——夜景（洪崖洞）无问题，日间晴空（亚丁、九寨、沙坡头、呼伦贝尔）均有风险。`text-shadow` 有缓解但不计入 WCAG 对比度。Lighthouse `color-contrast` 通过（它只测实色背景，无法评估图上文字），不能以此为合格证据。
- 用户影响：弱视用户在亮色幻灯片上几乎看不清站名与定位文案。

#### P2-6（C3-2）轮播圆点仅 26×4px，触控目标过小

- 位置：`assets/css/main.css` `.car-dot`（视觉为横线）；`pages-home.js:69-70` 渲染。
- 证据：实测 5 个圆点均为 **26×4px**，间距 8px；WCAG 2.2 AA 目标尺寸最小 24×24。Lighthouse `target-size` 0 分，5 个圆点全部列为失败元素。
- 用户影响：手机上几乎点不中圆点，误触率高；只能依赖上一张/下一张按钮切换。

#### P2-7（C3-2）灯箱内"图片信息"链接键盘不可达

- 位置：`assets/js/pages-detail.js:199`（`lbFocusables` 仅含关闭/上一张/下一张三按钮，不含 `.lb-info` 链接）。
- 证据：`probe-3.mjs` LIGHTBOX-TAB：打开灯箱后连按 8 次 Tab，焦点在上一张/下一张/关闭三按钮间循环，**从未落到"图片信息"链接上**（陷阱在 `lb-next` 处直接 wrap 到 `lb-close`，跳过了 DOM 顺序在后的链接）。
- 澄清：此前假设"焦点会逃出灯箱"是错的，实测是反向问题——链接被跳过、键盘用户无法到达。鼠标用户可正常点击。
- 用户影响：键盘用户无法从灯箱进入图片版权信息页。

#### P2-8（C3-2）收藏多选复选框无可访问名称

- 位置：`assets/js/ui.js:87-88`（`<label class="fav-pick"><input type="checkbox" data-pick="..."></label>`，label 内无文本）。
- 用户影响：读屏仅播报"复选框，未选中"，不知道对应哪个目的地，违反 WCAG 4.1.2（名称、角色、值）。

#### P2-9（C3-2）轮播幻灯片链接可见文本与可访问名称不匹配

- 位置：`assets/js/pages-home.js:54-67`（幻灯片 `<a>` 的 `aria-label` 为"稻城亚丁（第1张，共5张，点击进入详情）"，而可见文本含"四川省 · 甘孜藏族自治州 / 雪山环抱的牛奶海 / 探索目的地"；CTA span 还加了 `aria-hidden="true"`）。
- 证据：Lighthouse `label-content-name-mismatch` 0 分，点名 `.car-slide`。
- 用户影响：语音控制用户说"点击探索目的地"无法匹配；违反 WCAG 2.5.3（标签对应名称）。

#### P2-10（C3-1）亚丁竖屏构图：湖面仅占底部约 5%，被底部导航半遮

- 位置：`data/heroes.json`（亚丁 `position: 50% 60%`）、`assets/js/pages-home.js:62-67`（`object-position` 内联样式）
- 证据：390 截图 `c30-home-hero-390.png` 目视：画面上 60% 为天空云层，湖面仅底部一条细带，部分被底部 Tab 栏遮挡；历史报告的"亚丁湖面移动竖屏偏底"问题**仍然存在**。
- 根因说明：竖屏下 16:9 图以 cover 铺满 390×844，缩放后高度恰好等于容器高，**垂直方向无溢出，`object-position` 的 Y 值不起作用**；调 Y 值修不了竖屏构图，必须用竖屏裁切变体（`<picture>` art direction 或移动端专用图）。
- 用户影响：首屏首张是本站门面，移动端（主要访问形态）构图失衡。

#### P2-11（C3-4）三处图片无加载失败降级

- 位置：
  1. 规划器行程缩略图 `assets/js/pages-planner.js:331`（`<img class="plan-thumb">` 无 `onerror`）；
  2. 详情画廊缩略图 `assets/js/pages-detail.js:34`（无 `onerror`）；
  3. 灯箱大图 `assets/js/pages-detail.js:178`（`.lb-img`，`showLb` 设 `src` 时无错误处理）。
- 对照：卡片/轮播/画廊主图均有 `CTA.imgErr` / `CTA.galleryImgErr` 降级（设计合理，见 §五）。
- 用户影响：这三处图片失败时显示浏览器破图图标，无占位、无重试；灯箱大图失败时弹层中央即破图。

#### P2-12（C3-3）新版本静默生效，无更新提示

- 位置：`sw.js:23,26`（`skipWaiting()` + `clients.claim()` 立即接管）；`assets/js/app.js:19-20`（注册无 `updatefound` / `controllerchange` 处理，无任何提示 UI）。
- 用户影响：用户不重载页面就一直跑旧版代码；重载后版本已变但无感知；若新旧版本行为有差异，用户无法理解变化来源。另见 P1-5：安装失败时同样静默。

#### P2-13（C3-3）图片零缓存

- 位置：`sw.js:48`（fetch 处理只 `caches.match` 或 `fetch`，无 `put`）；图片不在预缓存清单内。
- 证据：二访 34 个响应全部经 SW（`fromServiceWorker`），但图片均为网络直通（SW 不写缓存）；离线时图片全部失败（见 P1-1 对照实验；离线发现页卡片结构可渲染，图片位为空/占位）。
- 用户影响：每次访问重复下载图片（首页 1.3–1.9MB）；离线图片全灭。注：浏览器 HTTP 缓存（Pages `max-age=600`）可缓解 10 分钟内的重复访问，但 SW 层面无策略。

#### P2-14（C3-5）天气已下线，但三处仍承诺天气

- 位置：
  1. `index.html:7` meta description："按风景、季节与主题筛选，**查看天气**与旅行建议"；
  2. `manifest.json` description："发现中国大陆目的地，**查看天气**与旅行建议，生成行程草案"；
  3. `tests/e2e/weather-off.mjs` 仍断言"天气关闭时明确显示**不可用**"（本次回归 5/6，该项 FAIL）。
- 对照：详情页天气区块已整体移除（`pages-detail.js` 注释"2.2：天气区块已整体移除（功能关闭，对访客无用）"），站内不再提天气。文案与功能不一致；测试与产品决策漂移，需总设计师裁决测试是否过时（见 §六测试复核）。

#### P2-15（C3-6）首屏图片超量：主推用 1600w 原图

- 位置：`assets/js/ui.js:70`（featured 卡用 `coverFull` 1600w）、`assets/js/pages-home.js:110`（feat-main 用 `coverFull`）；卡片图片无 `srcset`/`sizes`。
- 证据：Lighthouse `uses-responsive-images` 预估节省 236KB，点名 `hongcun-1.webp`（full，1600w）在移动端以约 358px 宽显示；`image-delivery-insight` 预估节省 549KB。首页 1440 首屏 1941KB。
- 用户影响：移动端下载数倍于显示尺寸的图片。

#### P2-16（C3-7）新闻无过期预警：12-16 后剩 4 条，12-31 后剩 1 条

- 位置：`data/news.json`（5 条，见 §四 C3-7）；过期过滤在 `assets/js/pages-discover.js:233-238`（机制存在且生效）。
- 证据：当前 5 条全部未过期，但到期日集中：迪士尼 2026-12-16；黄山/长城博物馆/高铁 2026-12-31；仅哈尔滨冰雪至 2027-03-31。到期后条目被过滤，**无任何预警、无补充机制**；全部过期后 `newsList()` 返回空字符串，新闻模块静默消失（无"暂无新闻"提示）。
- 用户影响：约 5 周后新闻区自然萎缩至 1 条，约 7 周后若无人工更新则剩 1 条且内容老化；模块消失无提示，访客无法分辨是无新闻还是故障。
- 是否已有解决方案：有，方向明确——构建时有效期检查 + 到期预警 + 空态文案（C3-8 任务，机制设计见 §八）。

#### P2-17（C3-8）测试夹具基础设施丢失，4 个套件依赖不存在的目录

- 位置：`tests/e2e/sw-offline.mjs`、`gallery.mjs`、`url-sync.mjs`、`discover-state.mjs`（默认 `CTA_FIXTURE=/tmp/cta-state-site`）；`perf-images.mjs`（默认 `CTA_PERF_SITE=/tmp/cta-perf-site`）；`weather-off.mjs`（`/tmp/cta-wxoff-site`）；`docs/testing.md` 记载的 `/tmp/cta-e2e-site`。
- 证据：上述 `/tmp` 目录全部不存在（`/tmp` 会被系统清理）；仓库内无重建脚本（grep `cta-state-site` 仅见测试引用与旧报告，无构建器）。后果见 §六：sw-offline 启动即崩（ENOENT）、gallery/url-sync 部分断言因夹具数据（30 条 / fixture-zj 图）不存在而失效、perf-images 字节数恒为 0。
- 用户影响（间接）：SW 离线/升级、画廊、URL 同步、发现页状态恢复四类行为失去自动化覆盖，回归靠人工记忆。
- 是否已有解决方案：有，方向明确——仓库内夹具构建脚本 + 套件改造（C3-6 任务）。

### P3（14 项）

#### P3-1（C3-2）横滑容器不可聚焦

- 位置：发现页两个 `.disc-hscroll`（`tabindex=null`、`role=null`）。键盘用户 Tab 到卡片时浏览器会自动滚动容器，功能可达，但容器本身无法用方向键滚动、无 SR 标识。低风险，列为 P3。

#### P3-2（C3-2）外链新窗口打开无提示

- 位置：`assets/js/pages-discover.js:246`（新闻链接 `target="_blank" rel="noopener"`，无"在新窗口打开"说明）。读屏用户点击后上下文切换无预警。

#### P3-3（C3-1）部分按钮 36–38px

- 实测：`.detail-nav button` 86×38、`.pin-picker [data-act="clear-pins"]` 82×36、`.filter-chip` CSS 最小高 36px。均通过 WCAG 2.2 AA（24px），低于 iOS 44pt 指南。记录为观察项，不强制改。

#### P3-4（C3-5）规划器含路线图口径文案

- 位置：`assets/js/pages-planner.js:8`："AI 规划为二期功能，当前未启用。"面向公众的旅行站出现开发排期说明，与 C3-5"禁止开发者视角标签"的要求不符，建议改为用户价值文案或删除。

#### P3-5（C3-5）manifest 不完整

- 位置：`manifest.json`：无 `icons` 数组（安装后无图标）；`"orientation": "portrait"` 强制竖屏（平板横屏用户受限）。

#### P3-6（C3-5）版权页以原始文件名为主要标签

- 位置：`assets/js/pages-credits.js:28-47`（如 `yading-2400.webp (→ daocheng-yading)`，390 下文件名换行断裂）。版权追溯需要文件名，但主标签用目的地名更友好，文件名为辅。

#### P3-7（C3-8）18 个 CSS 类无生产引用

- 位置：`assets/css/main.css`。经精确核查（类属性/拼接构造逐项确认）无生产引用的类：`big`、`chip-scroll`、`hero`、`hero-caption`、`hero-eyebrow`、`hero-img`、`hero-overlay`、`hero-search`、`home-grid`、`img-credit`、`link-chip`、`province-toggle`、`province-wrap`、`section-head`、`section-more`、`theme-scroll`、`weather-off`、`weather-table`。其中 `hero*` 系旧版首页残留，`weather-*` 系天气下线残留。
- 澄清（避免误伤）：`geo-info` / `geo-warn` / `geo-severe` 是**活用的**（`pages-planner.js:262` 动态拼接 `'geo-' + issue.level`）；`tc1`–`tc4` 是活用的（`pages-home.js:92` 拼接 `'tc' + (k+1)`）。Lighthouse `unused-css-rules` 预估可省 30KB，与此吻合。
- 删除标准（任务书四项）：① 无生产引用 ✓（已证）；② 无测试依赖——需逐项核查：`k80-equiv.mjs` 引用 `.hero-search` / `.hero-img`，`ux-improve.mjs` 引用 `.chip-scroll`，`cta22-accept.mjs:185` 断言 `.img-credit` **不存在**（反向断言，删除 CSS 不影响）；③ 无旧数据兼容必要 ✓；④ 不破坏路由/页面 ✓。② 中 k80/ux 两个套件本身已过时（见 P2-17/§六），删除前需先裁决这两个套件的去留。

#### P3-8（C3-8）`_relatedFor` 仅测试引用

- 位置：`assets/js/pages-detail.js:250-267`。生产代码零调用，仅 `tests/unit/related.test.mjs:8` 引用。其计分逻辑（同省 +3、共同主题 +2、同类型 +1、阈值 ≥3）与 `recommendations.js` 的 M2/M3 存在概念重叠但权重不同，属旧推荐逻辑残留。删除需同步删除/改写 `related.test.mjs`，等总设计师定夺（此前报告已标记，本轮复核结论不变）。

#### P3-9（C3-8）`_weatherText` 零引用；`weather-service.js` 保留待接入

- 位置：`assets/js/pages-detail.js:5,245`（`_weatherText` 仅定义与导出，零调用）；`assets/js/services/weather-service.js`（94 行，随 `index.html` 加载并进 SW 预缓存，但天气关闭后无调用方）。
- 定性：`_weatherText` 可删（满足四项标准）；`weather-service.js` 为**有意保留**（待天气正式接入时恢复），不建议删除，但应在 C3-7 中明确记录保留决策，避免后人误清理。

#### P3-10（C3-8）轮播 `visibilitychange` 监听器泄漏

- 位置：`assets/js/pages-home.js:193-196`（每次渲染首页新增一个 `document` 级监听器，永不移除；对照：同文件的 `hashchange` 清理函数有移除逻辑）。
- 影响：多次进出首页后，旧闭包的定时器可能在页面可见性变化时重启（操作已卸载的 DOM），轻微资源浪费，无可见故障。

#### P3-11（C3-8）版本管理三文件手工同步

- 位置：`config.js`（`assetV`，1 处）、`sw.js`（`VERSION` + `AV`，2 处）、`index.html`（19 处 `?v=`）。无构建校验，漏改一处即产生版本不一致（当前三处一致，见 §一）。建议 C3-7 引入校验脚本（如 `tools/check-version.mjs`）而非构建系统（保持零构建架构）。

#### P3-12（C3-6）JS/CSS 未压缩、未使用代码

- 证据：Lighthouse `unminified-javascript` 预估省 38KB、`unminified-css` 省 6KB、`unused-javascript` 省 48KB、`unused-css-rules` 省 30KB。零构建架构下压缩需引入构建步骤或手工压缩，需总设计师裁决是否值得。

#### P3-13（C3-3）SW 细节：非导航请求无离线回退；`caches.match('./')` 兜底永不命中

- 位置：`sw.js:48`（非导航请求失败即 reject，无友好降级）；`sw.js:40`（`caches.match('./')`——`'./'` 从未被写入缓存，该兜底恒为 miss）。后者为死代码，前者为体验缺口（离线时 JS/CSS 请求直接失败，依赖浏览器默认错误）。

#### P3-14（C3-2/C3-1/C3-5 其他观察）

- 灯箱内 `track.scrollTo({behavior:'smooth'})`（`pages-detail.js:192`）未判断 `prefers-reduced-motion`，与同文件 `:74` 的做法不一致。
- 无 `<noscript>` 兜底：禁用 JS 时页面永久显示"加载中…"。
- `data/destinations/_examples.json`（4KB）为草案示例，随仓库发布但无任何引用（`tools/build-index.mjs` 明确排除 `_` 开头文件）；建议移出 `data/` 或明确记录用途。
- 横屏切换、软键盘弹出布局未验证（无真机，见 §七）。

## 四、分域审计结论

### C3-1 移动端与真实设备兼容性

- **布局（模拟器内）：通过。** 28 个页面×视口组合文档级横向溢出全部为 0；390/375/360 截图目视通过：发现页表单在 360 下正常堆叠为单列；详情画廊、规划器表单、收藏空态、版权页均无遮挡、错位、溢出。底部 Tab 栏与内容无遮挡冲突（内容区有底部留白）。
- **探针检出的"溢出元素"均为设计内的横向滚动内容**（发现页主题/季节横滑条、详情画廊轨道），文档不横向滚动，不属缺陷。
- **未通过项**：P2-6（圆点触控）、P2-10（亚丁竖屏构图）、P3-3（36–38px 按钮）。
- **未验证**：K80 真机、横屏切换、软键盘弹出、长列表滚动真机手感（见 §七）。

### C3-2 无障碍与键盘操作

- **通过项**：焦点可见（全局 `:focus-visible` 3px 实测，Tab 序列 16 步全部有可见轮廓）；Tab 顺序合理（轮播链接 → 控制按钮 → 圆点 → 页内导航 → 主题卡）；减动效（全局 kill-switch + 轮播自动播放禁用 + 平滑滚动判断）；轮播键盘可达（原生按钮 + aria-label + aria-hidden 管理正确，无焦点混入隐藏幻灯片）；灯箱 dialog/aria-modal/Escape/焦点返回/陷阱（除 P2-7）；Toast `aria-live`、错误 `role="alert"`、收藏按钮 `aria-pressed` + `aria-label`；实色文本对比度全部 ≥4.5（body 13.77、kicker 5.6、muted 系 5.21、按钮 7.79）；Lighthouse 无障碍 0.96。
- **未通过项**：P2-1（缺 H1）、P2-2（路由焦点/标题）、P2-3（跳过链接）、P2-4（嵌套 main）、P2-5（H1 对比度）、P2-6（圆点）、P2-7（灯箱 info 链接）、P2-8（复选框名称）、P2-9（标签名不匹配）、P3-1、P3-2、P3-14（灯箱 smooth）。
- **未验证**：屏幕阅读器人工走查（NVDA / VoiceOver / TalkBack），自动化扫描不能代替（见 §七）。

### C3-3 Service Worker 与缓存升级

- **版本管理**：三处一致（§一），当前无混合版本。线上 Pages 缓存头实测 `Cache-Control: max-age=600`（`sw.js` / `index.html` / `config.js` 均同），SW 脚本更新检查约 10 分钟内可发现新版本。
- **生命周期**：`install` 预缓存 26 项 → `skipWaiting` → `activate` 删旧缓存 → `clients.claim` 立即接管；导航 network-first 回退缓存；其余同源 GET 缓存优先（无运行时写入）。
- **任务书五问回答**：
  1. 旧版本用户能否发现新版本？**能**（导航时 SW 更新检查 + `max-age=600`），但发现后无提示、无重载引导（P2-12）。
  2. 是否存在旧 HTML 加载新 JS / 新 HTML 加载旧 JS 的风险？**存在旧 HTML + 新 JS 的理论风险**：已打开的旧标签页在新 SW 接管后请求 `?v=旧版` 资源，缓存未命中 → 走网络 → 服务器忽略查询串返回**新版文件内容**。当前影响低（`index.html` 是薄壳，JS 接口稳定），但未来 HTML/JS 接口联动变更时可能破坏已打开的标签页。新 HTML + 旧 JS 风险低（新 HTML 引用新 `?v=`，旧 SW 未命中时走网络取新版）。
  3. 是否可能出现缓存更新后页面功能不一致？**可能，窗口期存在**：新 SW 接管后、标签页重载前，页内跑旧 JS、后续数据请求取新 JSON（当前 schema 稳定，风险未兑现）。
  4. 离线状态下是否可能丢失已缓存内容？**安装失败不丢**（`addAll` 原子性：失败则旧缓存保留）；但**离线外壳本身不可达**（P1-1），且详情分片从未缓存（P1-4）。
  5. 新旧缓存清理是否会误删仍在使用的资源？**在线无影响**（旧 `?v=` 资源走网络回退）；**离线有影响**（旧标签页的旧版资源请求缓存未命中又无网络即失败）。
- **未通过项**：P1-1、P1-4、P1-5、P2-12、P2-13、P3-13。
- **可重复的旧客户端升级验证方案**（本轮设计，待 C3-3/C3-6 落地）：
  1. 夹具：用仓库内脚本从 git 生成双版本副本——旧版 = `9530f69` 的 `20261105f` 文件集，新版 = 当前工作区 `20261109b`（或待测版本）；同一端口先后服务两个副本（同源才能模拟升级）。
  2. 阶段一（旧客户端）：Playwright 持久化上下文，在线打开旧版，等待 SW 激活；断言缓存键为 `cta-v1-20261105f`、条目 26+1、在离线重载后外壳可用（以修复后为准）。
  3. 阶段二（升级）：停旧服务、在同端口起新服务；页内 `registration.update()` + 在线重载；等待新 SW 激活；断言：旧缓存键消失、新缓存键存在且条目完整、`CTA.config.assetV` 为新版、控制台 0 错误、页面功能抽查（发现筛选、详情、规划生成）通过。
  4. 阶段三（离线）：断网重载，断言外壳 + 发现页 + 详情页（修复后）可用。
  5. 判定标准：以上断言全部通过才记"旧客户端升级验证通过"；**仅修改 VERSION 不作数**。该方案依赖夹具构建脚本（当前缺失，见 P2-17）。

### C3-4 图片加载与视觉降级

- **文件存在性**：268 个图片文件（full 35MB / thumb 6.5MB / hero 1.8MB）；全部引用经 `validate-data` 与 `audit-candidates` 核查存在且 WebP 有效（见 §六）。
- **真实解码**：视觉探针 28 个页面×视口，全部 `<img>`（首页 12 / 发现 64 / 详情 19+16 / 版权 134）除灯箱占位 img（无 `src`，属正常初始态）外**全部真实解码成功**，破图 0。判定用 `complete && naturalWidth > 0`，非 HTTP 200。
- **备用逻辑（通过）**：`CTA.imgErr` 以文字占位块替换破图（无二次失败可能）；`CTA.galleryImgErr` 占位 + 用户触发重试（重试失败仍回占位，无循环）。设计合理。
- **srcset 行为澄清**：390 下轮播 `naturalWidth` 读数为 390（密度修正后的固有尺寸，符合 HTML 规范），实际选中 `yading-1200.webp`（1200×675 文件，PIL 核实），约 3 倍于显示槽位，清晰度无问题。此前疑似异常已用对照实验排除（最小复现页 + `new Image()` + 直接打开文件三方验证）。
- **未通过项**：P1-6（重复下载）、P2-11（三处无降级）、P2-15（超尺寸原图）。
- **四类失败验证方法设计**（待 C3-5 落地，均需夹具支持）：
  1. 文件不存在：夹具中删除某图文件，断言占位出现、无白屏、无未捕获错误（2026-10-22 冒烟曾用此法，夹具已失，需重建）。
  2. 网络加载失败：Playwright `route.abort()` 拦截图片请求，断言占位出现。
  3. 图片解码失败：用损坏 WebP 文件（截断/坏头）替换夹具图片，断言 `onerror` 触发占位（HTTP 200 但解码失败，必须用 `naturalWidth` 判定，不得用状态码）。
  4. 备用图片本身也失败：本站备用为纯 DOM 占位（无备用图 URL），该类失败不适用；若未来引入备用图 URL，需断言备用失败后不再循环重试（计数器法）。

### C3-5 全站视觉与交互一致性

- **通过项**：设计语言统一（编辑式排版、深绿品牌色、米色底、kicker 眉题）；卡片/按钮/标签/空状态/错误状态风格一致；6 页截图目视无明显断层；收藏空态有明确引导（"还没有收藏" + 去发现目的地按钮）；推荐空层有说明文案（C2-B-2）。
- **未通过项**：P2-14（天气承诺文案）、P3-4（AI 二期文案）、P3-5（manifest）、P3-6（版权页文件名标签）。
- **观察**：收藏页页脚文案在 390 下换行断裂（"详见摄/影版权页"），属排版细节，不单独立项。

### C3-6 性能与资源加载

- **实测数据**（本地回环，仅供同环境对比，不代表真实网络）：
  - 首页 1440：TTFB 3ms / DCL 158ms / load 158ms / LCP 500ms / CLS 1.024 / 32 请求 / 1941KB（图片 1346KB）
  - 发现页 1440：TTFB 56ms / DCL 308ms / load 309ms / LCP 1276ms / CLS 0.588 / 45 请求 / 1533KB（图片 1294KB）
  - 详情页 1440：TTFB 4ms / DCL 157ms / load 157ms / LCP 776ms / CLS 0.126 / 40 请求 / 1288KB
  - 首页 390：LCP 856ms / CLS 1.04 / 33 请求 / 1464KB；详情（亚丁）390：LCP 472ms / CLS 0.197 / 30 请求 / 919KB
  - 二访：load 112ms（首访 235ms），34 个响应全部经 SW
- **Lighthouse 12**（移动节流，首页）：性能 0.75 / 无障碍 0.96；FCP 2.4s / LCP 5.1s / TBT 190ms / TTI 5.2s / CLS 0.042（与直接测量口径不一致，见 P1-2）。未报告 INP（以 TBT 190ms 为代理指标，不编造 INP 数值）。
- **资源体积**：JS 约 2733 行（未压缩，162KB 传输）；CSS 509 行（40KB）；JSON 索引 32KB + 分片 128KB；图片 268 文件约 43MB（仓库总计 58MB）。
- **未通过项**：P1-2（CLS）、P1-3（LCP/渲染阻塞）、P1-6（重复下载）、P2-15（超尺寸图）、P3-12（未压缩）。

### C3-7 新闻内容与有效期

- **现状（2026-11-12 核查）**：5 条全部未过期、无重复 ID/标题、按 `publishedAt` 倒序渲染 5 条；过期过滤机制存在且生效（`pages-discover.js:233-238`：过期不展示、缺必填字段不展示、最多 5 条）。
- **到期分布**：迪士尼 2026-12-16（34 天后）；黄山/长城博物馆/高铁 2026-12-31；哈尔滨冰雪 2027-03-31。
- **链接核查**：3/5 已验证可达（chinanews、hlj.gov、china-railway，HTTP 200 + 正文可读）；2/5 未验证（cctv、ttgchina，VM 出口 TLS 握手超时，**非链接失效证据**，需换环境复核）；1 条为 `http` 链接（china-railway），非 https。
- **内容价值**：5 条均有旅行参考价值（门票优惠、博物馆开馆、酒店开幕、冰雪季、高铁开通）；最早一条发布于 2026-10-09（高铁），内容仍有效但时效性递减。
- **未通过项**：P2-16（无预警/补充机制）。机制设计见 §八 C3-8。

### C3-8 历史代码与维护性

- **规模**：JS 2733 行 + SW 45 行；最大文件 `pages-planner.js` 490 行、`pages-discover.js` 376 行、`planner-geo.js` 280 行、`pages-detail.js` 266 行。
- **职责判断**：
  - `pages-planner.js`（490 行）：含表单、pinned 选择器、生成、行程编辑、地理提示、草案恢复六类职责，偏大但内聚于"规划器"一页，测试覆盖充分（单元 + c1/c2a/c2b/planner-edit），**不建议本轮拆分**（拆分风险高于收益，留待 C4 前评估）。
  - `planner-service.js`（175 行）：`planTrip` 含评分、pinned、贪心分配、单点连住、shortfall 多规则，但为纯函数、单测覆盖充分，**不建议拆分**。
  - `pages-detail.js`（266 行）：画廊 + 灯箱 + 推荐 + 收藏/规划入口，职责可接受；灯箱可独立但非必要。
  - store / router / config / SW 职责清晰，无越界。
  - `recommendations.js` 与 `_relatedFor` 存在概念重叠（见 P3-8），但生产仅用前者。
- **死代码**：见 P3-7（18 个 CSS 类）、P3-8（`_relatedFor`）、P3-9（`_weatherText`）、P3-10（监听器泄漏）、P3-14（`_examples.json`）。
- **版本管理**：见 P3-11。
- **测试夹具与产品一致性**：见 §六（夹具丢失、多套件过期）。
- **不建议项**：不得为整洁大规模重构已验收模块（planner-service、pages-planner、recommendations 均保持现状）。

## 五、已经通过的项目

（只列本轮实测通过的项，不重复列待修复问题）

1. 28 个页面×视口组合文档级横向溢出为 0；390/375/360 布局截图目视通过。
2. 图片真实解码：除灯箱占位 img 外 0 破图；备用逻辑 `imgErr` / `galleryImgErr` 设计合理。
3. 实色文本对比度全部 ≥4.5；焦点可见；减动效全局生效；轮播键盘与暂停完整。
4. 灯箱 dialog/Escape/焦点返回/陷阱（除 P2-7 一处）；Toast/错误/收藏的 ARIA 完整。
5. 新闻过期过滤机制存在且生效；5 条全部未过期、无重复。
6. 数据校验 0 错误（42 警告为已知 verificationNote 非阻塞警告）；候选审计全部通过。
7. 官方回归 659 项全过（见 §六）；版本三处同步一致，旧版残留 0。
8. SW 二访 34/34 经 SW 服务；离线发现页 42 卡可渲染；预缓存 26 个 URL 全部存在。
9. 移动端视觉：表单堆叠、画廊、规划器、收藏空态、版权页截图目视通过。
10. Lighthouse 无障碍 0.96；本地 TTFB/DCL 处于毫秒级（仅供参考）。

## 六、测试体系复核

### 6.1 全量回归结果（本轮重跑，2026-11-12 18:00–18:13）

**任务书清单套件（15 个 E2E + 单元）：全部通过。**

| 套件 | 结果 | 备注 |
| --- | --- | --- |
| 单元测试全套 | 146/146 | `node --test tests/unit/*.test.mjs`，0 失败 0 跳过 |
| c1-accept | 50/50 | Firefox |
| c2a-accept | 59/59 | Firefox |
| c2a-invalid-evidence | 27/27 | 证据专项，独立计数 |
| c2b-accept | 38/38 | Firefox |
| cta22-accept | 42/42 | |
| b1-accept | 19 OK | 无失败计数器，按 OK 行计，下同 |
| b2-accept | 24 OK | |
| b3-accept | 28 OK | 与 C2-B 复核的 28 一致 |
| b4-accept | 44 OK | |
| b4-1-accept | 44 OK | |
| b5-accept | 72/72 | |
| related | 7/7 | Firefox |
| planner-edit | 11/11 | Firefox，8125 |
| smoke-http | 24/24 | Firefox，8124 |
| smoke | 24/24 | Chromium，8124 |
| **合计** | **659/659** | = C2-B 的 632 + 证据专项 27，与历史一致 |

数据校验工具：`validate-data.mjs --check-index` 0 错误（42 警告，已知）；`audit-candidates.mjs` 全部通过。

**清单外现存套件（10 个）：2 通过，8 失败/崩溃，全部已归因，无一指向产品缺陷。**

| 套件 | 结果 | 归因 |
| --- | --- | --- |
| lightbox-focus | 16/16 通过 | 正常 |
| perf-images | exit 0，但 `imgBytesKB=0` | 字节按 `/tmp/cta-perf-site` 内文件大小计，夹具目录不存在，`statSync` 抛错被吞，字节恒为 0；请求数（9/11/5）为真实测量 |
| sw-offline | 启动即崩（ENOENT） | 依赖 `/tmp/cta-state-site`，目录不存在 |
| k80-equiv | Timeout 崩溃 | 等待 `.hero-img`（已删除的旧首页类）+ `.hero-search`（已删除） |
| gallery | 8/9 | FAIL 项断言灯箱图含 `fixture-zj`（夹具图），实测跑真实数据；其余 8 项（含滑动计数、灯箱翻页/关闭）通过 |
| discover-state | A 组通过后 Timeout 崩溃 | 等待 `#home-body .dest-card`（B1 后首页无 `.dest-card`）；A 组（筛选+滚动恢复）通过，证明该行为仍正常 |
| url-sync | 11/13 | 2 FAIL 均断言卡片数 `=== 30`（夹具 30 条），实测跑真实数据 42 条；URL 同步/前进后退/非法参数清洗等 11 项通过 |
| ux-improve | Timeout 崩溃 | 等待 `#home-body .card-grid` / `.chip-scroll`（B1 前首页结构） |
| ui-upgrade | Timeout 崩溃 | 等待 `.hero-eyebrow`（已删除的旧首页类） |
| weather-off | 5/6 | FAIL 项断言"天气关闭时明确显示不可用"，产品已整体移除天气区块（有意决策）；测试与决策漂移，需总设计师裁决 |

### 6.2 覆盖矩阵

| 维度 | 单元测试 | 浏览器 E2E | HTTP 冒烟 | 人工设备测试 | 无法完成 |
| --- | --- | --- | --- | --- | --- |
| 规划生成/地理/推荐 | 146 项全覆盖（评分、pinned、短缺、单点连住、空层） | c1/c2a/c2b/planner-edit | — | — | — |
| 多目的地指定与无效 ID | planner-invalid-dest 7 项 | c2a-accept、c2a-invalid-evidence 27 项 | — | — | 部分无效+主题/季节冲突组合（审计观察，未覆盖） |
| 发现/详情/收藏/版权 | store/discover 单测 | cta22、b1–b5、related | smoke/smoke-http | — | 收藏页选择状态持久化（C2-A 已知遗留） |
| SW/离线/升级 | — | sw-offline（**无法运行**，夹具丢失） | — | — | **旧客户端升级验证（无可重复方案，本报告 §四已设计）** |
| 图片降级 | — | gallery（部分失效，夹具丢失） | smoke 曾覆盖破图降级（夹具已失） | — | 四类失败验证（本报告 §四已设计方法） |
| 无障碍 | focus.test.mjs（部分） | lightbox-focus 16/16 | — | — | **读屏人工走查** |
| 真实设备 | — | k80-equiv（**已过时**，断言旧 UI） | — | — | **K80 真机验收** |
| 性能 | — | perf-images（字节指标失效） | — | — | 真实移动网络 INP/LCP |
| 新闻有效期 | — | b3 含新闻条数断言 | — | — | 到期预警（无机制） |

### 6.3 体系性问题

1. **无统一回归入口**：无 `package.json`、无 runner 脚本、无测试清单文件；回归靠人工逐个点名执行，套件清单存在于各阶段报告中，新人无法一键复现。
2. **夹具基础设施丢失**：`/tmp/cta-state-site`、`/tmp/cta-e2e-site`、`/tmp/cta-perf-site`、`/tmp/cta-wxoff-site` 均不存在，仓库内无重建脚本（见 P2-17）。`/tmp` 会被系统清理，夹具放 `/tmp` 本身就是不可重复的设计。
3. **8 个套件过期未退役**：k80-equiv、ux-improve、ui-upgrade 断言已删除的 UI；gallery/url-sync/discover-state 硬编码夹具数据（30 条 / fixture-zj）；weather-off 与产品决策冲突；sw-offline 无法启动。它们不在官方回归清单内，但仍在仓库中，容易误导。
4. **B 系列套件无失败计数器**：exit 0 只说明未崩溃，须按行筛 FAIL 标记判定（本轮 5 份日志 FAIL 共 0 处，结论可靠，但机制脆弱）。
5. **`docs/testing.md` 过时**：仍记载旧冒烟 16 项断言与 `/tmp` 夹具步骤，未更新 C2-B 的冒烟重写（24/24、测真实仓库）与 Playwright 自带 Chromium 的选路；"本机 Chromium 152 可启动"的记载已失效（托管 Chromium 现因策略无法启动）。
6. **环境依赖未文档化**：`cta.test` 需 `/etc/hosts` 条目（本 VM `/etc/hosts` 只读，无法添加；discover-state 默认 chromium 模式因此不可跑，改 Firefox 模式后可跑）；chromium 模式多套件硬编码 `executablePath: '/opt/meta-chromium/chrome'`（现无法启动）。
7. **测试真实性总体良好**：官方回归套件均为真实浏览器断言用户可见行为（非字符串检查）；单元测试覆盖真实业务规则；未发现"测试通过但功能不工作"的情况（失败套件均为测试侧过期/夹具问题，非产品侧）。

## 七、未完成验证

| # | 验证项 | 原因 | 影响 |
| --- | --- | --- | --- |
| 1 | REDMI K80 真机验收 | K80 在线但无浏览器控制/截图能力 | 移动端结论全部基于桌面浏览器模拟，须标注，不得写成真机验收 |
| 2 | 屏幕阅读器人工走查 | 无 NVDA/VoiceOver/TalkBack 人工测试 | 无障碍结论基于代码 + 自动化 + 键盘实测，读屏真实体验未验证 |
| 3 | 真实旧客户端 SW 升级观测 | 线上仍为 20261105f，新版未部署；本地仅验证同版本缓存行为 | 升级结论基于代码分析 + 本地缓存实验，线上升级未观测；可重复方案已设计（§四 C3-3），待 C3-3/C3-6 落地 |
| 4 | 真实移动网络性能 | 本地回环 + Lighthouse 节流模拟 | LCP/CLS 绝对值仅供参考；INP 无数据（未编造） |
| 5 | 横屏切换、软键盘弹出布局 | 无真机；模拟器未覆盖该交互 | 移动端细节有盲区 |
| 6 | 图片 404 真实降级 | 夹具丢失，无法注入失败 | 降级逻辑仅代码审查 + 历史冒烟记录；四类失败验证方法已设计（§四 C3-4） |
| 7 | heroes 回退路径失败注入 | 同上（需夹具删除 heroes.json） | 回退代码已读，未实测 |
| 8 | 2 条新闻外链可达性 | cctv、ttgchina 在 VM 出口 TLS 握手超时 | 非链接失效证据，需换环境复核 |
| 9 | 离线滚动懒加载重测 | 与 6 同因（需夹具 + 离线组合） | 未验证 |

## 八、修复优先级与 C3 后续任务拆分

### 8.1 优先级排序

- **P1（先修）**：P1-1 离线外壳、P1-2 CLS、P1-3 LCP/渲染阻塞、P1-4 详情离线、P1-5 SW 安装容错、P1-6 轮播重复下载。
- **P2（随后）**：无障碍 9 项（P2-1–P2-9）、移动端 2 项（P2-6、P2-10）、图片降级（P2-11）、SW 体验（P2-12、P2-13）、文案（P2-14）、图片尺寸（P2-15）、新闻预警（P2-16）、测试夹具（P2-17）。
- **P3（最后，有空再做）**：P3-1–P3-14。

### 8.2 C3 后续阶段拆分

每个阶段可独立验收；不人为制造任务，P3 项合并进相关阶段，不单独立项。

#### C3-1：移动端与首屏视觉修复

- 目标：修复亚丁竖屏构图、圆点触控、H1 顶部对比度；清理承诺性文案。
- 预计修改文件：`assets/js/pages-home.js`、`assets/css/main.css`、`data/heroes.json`（新增竖屏裁切变体，需新图或裁切参数）、`index.html`（meta description）、`manifest.json`（description、icons、orientation）。
- 依赖：竖屏变体图需总设计师确认选片/裁切方案。
- 测试要求：390/375/360 截图目视；H1 区像素采样对比度 ≥3:1；圆点触控 ≥24×24 实测。
- 验收标准：P2-5、P2-6、P2-10、P2-14、P3-4、P3-5、P3-6 关闭。
- 回滚风险：低（纯展示层）。

#### C3-2：无障碍修复

- 目标：补齐 H1、路由焦点与标题、跳过链接、嵌套 main、表单与灯箱可访问性。
- 预计修改文件：`assets/js/router.js`、`assets/js/pages-discover.js`、`assets/js/pages-detail.js`、`assets/js/pages-planner.js`、`assets/js/pages-favorites.js`、`assets/js/pages-home.js`、`assets/js/ui.js`、`index.html`、`assets/css/main.css`。
- 依赖：无。
- 测试要求：新增键盘/焦点 E2E（路由后焦点在 main 或 H1、标题随路由变、灯箱 Tab 覆盖 info 链接、复选框有名称）；Lighthouse 无障碍复测。
- 验收标准：P2-1、P2-2、P2-3、P2-4、P2-7、P2-8、P2-9、P3-1、P3-2 关闭；读屏人工走查仍待用户侧执行（不在本阶段验收内，须明说）。
- 回滚风险：低（语义与焦点层，不改业务逻辑）。

#### C3-3：Service Worker 与离线

- 目标：离线外壳可达、详情离线可用、图片缓存策略、安装容错、更新提示。
- 预计修改文件：`sw.js`、`assets/js/app.js`（更新提示 UI 与 `updatefound` 处理）。
- 依赖：C3-6 的夹具构建脚本（升级验证需要双版本夹具）。
- 测试要求：按 §四 C3-3 的可重复升级验证方案执行并记录；离线三组对照（首访/重载后/详情）全部通过；安装失败注入（夹具删一文件）不断全站。
- 验收标准：P1-1、P1-4、P1-5、P2-12、P2-13、P3-13 关闭；升级验证方案首次跑通并有日志。
- 回滚风险：中（SW 逻辑改动影响全部缓存行为；需按版本递增规则同步三处版本号，升级验证失败时不得部署）。

#### C3-4：性能（CLS / LCP / 图片传输）

- 目标：CLS < 0.1、LCP 明显改善、消除轮播重复下载、图片按需尺寸。
- 预计修改文件：`index.html`（脚本 `defer`）、各 `pages-*.js`（骨架/最小高度预留）、`assets/js/pages-home.js`（预加载修正）、`assets/js/ui.js`（卡片 `srcset`/`sizes`）、`assets/css/main.css`（骨架样式）。
- 依赖：无（与 C3-3 无依赖，可并行）。
- 测试要求：CLS 直接测量三运行 < 0.1；Lighthouse 复测（性能分、LCP、render-blocking）；首屏传输量对比（图片 KB 下降）；全量回归。
- 验收标准：P1-2、P1-3、P1-6、P2-15 关闭；P3-12 由总设计师裁决是否做（压缩需构建步骤）。
- 回滚风险：低–中（`defer` 保持顺序，风险低；骨架为新增样式，风险低；`srcset` 需核对各卡片显示尺寸）。

#### C3-5：图片容错补齐与四类失败验证

- 目标：三处图片加降级；四类失败验证方法落地为可运行测试。
- 预计修改文件：`assets/js/pages-planner.js`、`assets/js/pages-detail.js`；新增 `tests/e2e/image-fallback.mjs`（或并入 gallery 改造）。
- 依赖：C3-6 的夹具构建脚本（失败注入需要夹具）。
- 测试要求：四类失败各至少一个断言（文件不存在/网络失败/解码失败有占位；备用图不适用项在报告中说明）。
- 验收标准：P2-11 关闭；§七第 6、7 项验证完成。
- 回滚风险：低。

#### C3-6：测试体系修复

- 目标：夹具可重建、过期套件裁决、统一回归入口、文档更新。
- 预计修改/新增文件：新增 `tools/build-fixture.mjs`（仓库内，从真实数据生成 30 条色块夹具，替代 `/tmp` 手工夹具）；改造或退役 8 个过期套件（见 §六，需总设计师逐个裁决：修复/退役/合并）；新增一键回归入口（如 `tools/run-regression.mjs` 或 `package.json` 的 `test` 脚本——注意保持零构建架构，仅为测试入口）；更新 `docs/testing.md`。
- 依赖：总设计师对 8 个套件的裁决（尤其是 weather-off 是否过时、k80-equiv/ux-improve/ui-upgrade 是否退役）。
- 测试要求：新入口一键跑通官方回归；夹具构建脚本从零重建后 sw-offline/gallery/url-sync/discover-state 可运行且断言与真实数据一致。
- 验收标准：P2-17 关闭；§六 6.3 的 1、2、3、5、6 项关闭。
- 回滚风险：低（仅测试代码与文档，不动产品）。

#### C3-7：代码清理与版本校验

- 目标：删除已证明无用的代码，引入版本一致性校验。
- 预计修改文件：`assets/css/main.css`（删 18 个死类）、`assets/js/pages-detail.js`（删 `_relatedFor` 与 `_weatherText`，如总设计师批准）、`tests/unit/related.test.mjs`（同步处理）、`assets/js/pages-home.js`（修监听器泄漏）、新增 `tools/check-version.mjs`（校验三处版本一致，供回归调用）。
- 依赖：总设计师批准 `_relatedFor` 删除（此前已标记待定夺）；k80/ux 套件去留裁决（影响 P3-7 的测试依赖项）。
- 测试要求：删除后全量回归；版本校验脚本正反例（一致通过、篡改一处失败）。
- 验收标准：P3-7、P3-8、P3-9、P3-10、P3-11 关闭；`weather-service.js` 保留决策书面记录。
- 回滚风险：低（删除项均已证明无引用；但须逐项满足任务书四项删除标准，逐项记录）。

#### C3-8：新闻有效期治理

- 目标：过期预警、空态文案、链接协议修正。
- 预计修改文件：`tools/validate-data.mjs` 或新增 `tools/check-news.mjs`（构建时检查：30 天内到期警告、已过期报错、全过期报错）；`assets/js/pages-discover.js`（全过期时显示"暂无新闻"而非静默消失）；`data/news.json`（仅 china-railway 一条 `http`→`https`，需核实 https 可达后才改）。
- 依赖：无。新闻内容补充（新条目）为人工运营，不在本阶段。
- 测试要求：校验脚本正反例；全过期夹具下空态文案出现。
- 验收标准：P2-16、P3-14（http 链接项）关闭；2026-12-16 前预警机制就绪。
- 回滚风险：低。

### 8.3 不建议立项的项

- `pages-planner.js` / `planner-service.js` 拆分（§四 C3-8：风险高于收益）。
- 大规模重构已验收模块（任务书禁止）。
- B6 内容扩充（未获授权，本轮不启动）。
- 真机验收与读屏走查（需用户侧真机与人工，不属代码阶段，列入 §七待办）。

## 九、产品质量结论

1. **当前是否具备完整的移动端产品体验？**
   基本具备，但不完整。布局层面 390/375/360 模拟器内全部通过，无横向溢出、无遮挡；但亚丁首屏构图失衡、轮播圆点无法点按、H1 在亮色图上看不清，三项直接影响移动端第一印象。且全部结论基于模拟器，**真机零验证**，不能声称"移动端验收通过"。

2. **缓存升级是否可靠？**
   版本同步机制本身可靠（三处一致、预缓存清单完整），但升级链路有三个缺口：安装单点失败（P1-5）、离线外壳不可达（P1-1）、无更新提示（P2-12）；且**旧客户端升级从未被验证过**（无可重复方案，sw-offline 无法运行）。结论：机制设计基本正确，可靠性未验证，不可声称可靠。

3. **图片容错是否可靠？**
   主链路可靠（卡片/轮播/画廊主图均有降级，真实解码 0 破图），但三处缺降级（P2-11），四类失败无自动化验证（夹具丢失）。结论：日常可靠，边界未验证。

4. **无障碍是否达到基本要求？**
   基础扎实（焦点可见、减动效、键盘可达、对比度实色全过、Lighthouse 0.96），但缺 H1、路由焦点/标题、跳过链接三项基础能力，另有灯箱链接、复选框名称、标签名匹配三处具体缺陷。结论：**未达到基本要求**，C3-2 修复后可达。

5. **现有测试是否足以支撑后续开发？**
   官方回归 659 项全部通过，覆盖核心业务，足以支撑 C1–C2 级开发；但 SW/离线/升级、图片降级、真机三类行为失去自动化覆盖，8 个套件过期，夹具基础设施丢失，无一键回归。结论：**当前够用，但已到边界**；C3-6 修复测试体系是后续开发的前提，不宜拖后。

6. **距离 C4 完整验收还差什么？**
   - C3-1 至 C3-8 全部完成并通过验收（P1 六项为必备）；
   - K80 真机验收至少一轮（首页/发现/详情/规划/收藏全旅程）；
   - 屏幕阅读器人工走查至少一轮；
   - 旧客户端升级验证至少一轮（按本报告方案）；
   - 新闻内容补充（12-16 前至少新增 2–3 条，避免模块萎缩）；
   - 线上部署与线上验收（当前线上仍为 20261105f，C1–C2-B 均未部署，C3 修复后需一并部署验收）。

## 十、执行前后 Git 状态对比与意外修改说明

执行前（2026-11-12 18:00）：HEAD `9530f69`，已修改 17 个，未跟踪 13 个，暂存区空，`diff --stat` 736+/224-。

执行后（本报告写完时）：

- HEAD：`9530f69`（未变）
- 已修改：17 个（未变，与执行前逐项一致）
- 未跟踪：14 个（+1：本报告 `docs/phase-c3-0-quality-audit-report-2026-11.md`，为任务书要求的交付物）
- 暂存区：空（未变）
- `diff --stat`：736+/224-（未变）

**意外修改：无。** 本轮除新增本报告外，未修改任何产品代码、测试代码、数据、配置、图片、已有报告；未提交、未推送、未部署、未启动 B6、未创建云资源、未引入线上 API 密钥。全部探针脚本、截图、日志均在仓库外（`~/workspace/cta_audit/c3-0/`），未混入产品代码。

执行中对本机环境的两处改动（均在仓库外，不影响产品）：

1. 为回归套件启动了 8124/8125/8126/8130/8131 五个本地 `http.server`（审计结束后关闭）；
2. 尝试向 `/etc/hosts` 添加 `cta.test` 条目未果（文件系统只读），未改动任何系统文件；`discover-state.mjs` 因此改用 Firefox 模式运行（已在报告中说明）。

## 附录：证据清单

- 审计探针与日志：`~/workspace/cta_audit/c3-0/`（`logs/`：单元、回归 25 套件、探针 1–4、离线、CLS 节流、Lighthouse JSON + 日志、数据校验；`shots/`：28 张页面截图 + 3 张首屏截图 + 切片；`run-regression.sh`）
- 截图（仓库外）：`~/workspace/cta_audit/c3-0/shots/c30-<页面>-<视口>.png`；关键截图：`c30-home-hero-390.png`（亚丁竖屏构图）、`c30-discover-390.png`、`c30-detail-westlake-390.png`、`c30-planner-390.png`、`c30-favorites-390.png`、`c30-credits-390.png`（全页图过高，已切为 844px 切片，见 `shots/slices/`）
- Lighthouse 报告 JSON：`~/workspace/cta_audit/c3-0/logs/c30-lighthouse-home.json`（性能 0.75 / 无障碍 0.96）
- 本报告：`docs/phase-c3-0-quality-audit-report-2026-11.md`

---

**审计完成，停止等待 ChatGPT 审核。不进入 C3-1，不进入 C4，不启动 B6。**
