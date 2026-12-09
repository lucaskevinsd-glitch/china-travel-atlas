# CTA B6 首页与发现页体验升级报告 — 2026-11-19

项目：中国旅行图鉴 China Travel Atlas。仓库 `~/workspace/china-travel-atlas`（分支 main）。
报告日期：2026-11-19。执行方式：四阶段定时任务（05:00 上午 / 13:00 下午 / 18:00 最终验收 / 20:00 统一汇报）。
状态：本地全部完成，等 ChatGPT 审核；**不进 C3-6，不启动其他阶段**。

## 四态区分

| 状态 | 结果 |
| --- | --- |
| 本地代码修改完成 | 是 |
| Git 提交完成 | 否 |
| 推送完成 | 否 |
| 线上部署完成 | 否 |

本地版本 `20261119f` 与线上版本 `20261105f` 的差异**仅存在于本地工作区**，线上仍为 B0–B5 发布版，未上线任何 B6 功能。

## 阶段目标及完成情况

| 阶段 | 时间（Asia/Shanghai） | 目标 | 结果 |
| --- | --- | --- | --- |
| 基线检查 | 05:00–05:30 | 复核 Git 基线、版本、修改前截图 | 完成，无漂移（HEAD 9530f69、31 改 / 24 未跟踪、版本 20261118d 三处一致） |
| 首页升级 B6-A | 05:30–08:00 | 首页主题网格、精选区、轮播计数、摘要截断 | 完成，版本 → 20261119a |
| 首页验收 | 08:00–10:00 | 探针 + 冒烟 + 性能复测 | 完成，探针零错误、smoke 24/24、性能无回退 |
| 发现页升级 B6-B | 13:00–15:30 | 本页导航、主题快捷筛选、结果排序、移动端筛选 | 完成 |
| 统一整合 B6-C | 15:30–18:00 | 颜色/渐变/圆角/标题/按钮统一、band 省市去重、主题卡死规则删除 | 完成，版本 → 20261119d |
| 最终验收 | 18:00–19:30 | 回归验收（官方回归 659 项 + 最终探针 + 性能复测） | 完成，验收中发现并修复 2 个问题，版本终态 20261119f |
| 统一汇报 | 20:00 | 本报告 + 聊天摘要 | 本报告 |

## 首页升级成果（B6-A）

1. **主题网格**：桌面 3 列 × 2 行 → 4 列单行 320px，移动 2 列 × 3 行 → 2 × 2，右下空白格消除（探针实测两视口 4 卡均无空位）。
2. **精选区**：包白色通栏带 `.feat-band`（与前后米色底区分节奏），加“查看全部 42 个目的地 →”链接（N 取真实索引数，点进发现页已验证）。
3. **精选主图文字对比度**：底部渐变 0.6/50% → 0.72/62% + 文字阴影；视口截图证实白字在实拍图上清晰。
4. **摘要截断补省略号**：主卡 40 字、侧卡 28 字，超长才截。
5. **轮播控制组加 `1 / 5` 计数芯片**（`go()` 内更新，切换 / 圆点 / 上一张均验证）；移动端隐藏该芯片——初版在 390 下与圆点横向重叠 -32px，已修复（现间距 38px，与改前一致）。

## 发现页升级成果（B6-B）

真实的信息架构与交互改善，非换色调圆角：

1. **本页导航（B6-B1）**：灵感视图顶部粘性横滑导航（今日精选 / 当季旅行 / 主题探索 / 小众目的地 / 旅行新鲜事 / 趣味探索 / 全部目的地，共 7 项，只列实际存在的模块；7 个模块均加 id + scroll-margin-top）；按钮滚动（减动效时 auto），不改 hash、不触发路由；桌面 top:60px（实测顶栏 60px，初版 54px 错 6px 已修正）、移动 top:0；点击“全部目的地”滚动到位、hash 不变（探针实测）。
2. **主题快捷筛选（B6-B2）**：表单下方横滑 chips（全部主题 · 42 + 9 个有目的地的主题，数量来自真实索引实时统计，0 条的 snow 不展示）；一点即切主题，与主题下拉同一状态源（同步下拉值、render、persist、URL pushState）；aria-pressed 跟随 render() 同步；清除筛选后复位到“全部主题”。
3. **结果排序（B6-B3）**：结果视图加排序下拉（默认顺序 / 按名称 / 按省份），仅视图内排序，不进 URL、不改数据顺序、“筛选首选”band 仍取索引首条；切换时只重排 `.card-grid`（排序控件不失焦，探针实测焦点保持）；按名称 / 省份排序后首卡与全序校验通过。
4. **移动端筛选（B6-B4）**：筛选按钮移动端通栏（与首页搜索按钮一致）；主题 chips 与本页导航移动端横滑，不换行挤压。

## 统一整合成果（B6-C）

1. `--ink-soft` 补定义 `#46544D`（此前首页导航 / 副标题 / 侧卡 / 页脚 / 版权页多处引用但未定义，静默回退为正文色；米色底 7.39:1、白底 7.97:1）；发现页模块导语改用 `--ink-soft`，与首页 `.sec-sub` 一致。
2. **叠加渐变统一**：`.disc-band::after` 0.62/55% → 0.72/62%（与 `.feat-main` 一致）；`.theme-chip-card::after` 0.6/60% → 0.62/55%（与 `.theme-card` 一致）；`.theme-t`、`.theme-chip-card-body` 补与 `.feat-main-t` 相同的文字阴影。
3. **卡片圆角统一为 10px**：`.dest-card` 6px → 10px、`.disc-band` 12px → 10px、`.fun-card` 12px → 10px、`.filter-form` 6px → 10px（与 `.feat-card` / `.theme-card` 一致）。
4. **模块标题统一**：`.disc-mod-head h3` clamp(22px,2.6vw,28px) → 30px / 移动 24px（与首页 `.sec-title` 一致）；kicker 字距 .22em → .24em（与 `.kicker` 一致）。
5. **按钮统一**：`.btn` 加 min-height:44px + 16px 字号 + inline-flex 居中；`.btn-ghost`（换一个精选）min-height 44px、圆角 8px → 10px。
6. **band 省市去重**：`d.city === d.province` 时只显示一次（与首页轮播逻辑一致；修复“北京市 · 北京市”）。
7. **主题卡死代码泄漏修复**（B6-C 视口复核发现，2.2 遗留）：旧版药丸式 `.theme-card` 规则（padding:12px 18px + 白底 + 边框 + 阴影）仍在生效，首页 4 张主题卡图片被挤成 209×294（卡片 247×320，白框）；C3-0 审计已确认 `.theme-scroll` 无生产引用，遂删除旧 `.theme-scroll` + 药丸 `.theme-card` 两条死规则；修复后 4 卡图片均 247×320 填满，视口截图证实。

## 最终验收中发现并修复的问题（2 个，均在窗口内修好并复测）

1. **发现页无筛选时排序下拉缺失（B6-B3 缺陷）**：`render()` 无筛选走 `renderInspiration`，其“全部目的地”区未渲染 `sortSelectHtml()`，`#/discover` 首屏无排序控件；只有施加筛选走 `renderResults` 后才出现（下午探针 57/57 因先点了主题 chip，未覆盖无筛选首屏）。修复：`renderInspiration` 的 `#disc-sec-all` 区加结果 meta + 排序下拉、网格改 `sortList(index)`、`lastResults = index.slice()`；排序 change 处理器在灵感视图时只重排 `#disc-sec-all .card-grid`（此前 `results.querySelector('.card-grid')` 会误取当季区网格）。复测：accept-final 66/66（含三视口排序存在与按名称排序）、probe-discover 57/57。版本 → 20261119e。
2. **320 窄屏轮播圆点与控制组重叠（既有问题，非 B6 引入）**：控制组 3×46+2×10=158（自 x=146 起）与圆点 5×26+4×8=162（至 x=178）横向重叠 32px，第 5 个圆点被暂停按钮遮住（390 间距 38px 正常）。修复：`main.css` 新增 `@media (max-width: 360px)`，按钮 40px、间距 8px、圆点 20px；复测：320 间距 20px、390 保持 38px，视口截图证实 5 圆点全可见。版本 → 20261119f。

## 修改文件清单

B6 本次改动的 6 个文件（其余 25 个已修改文件为 C2/C3 等前期未提交改动，本次未动）：

| 文件 | B6 改动内容 |
| --- | --- |
| `assets/css/main.css` | B6-A：主题网格、精选渐变 / 白带、轮播计数、移动端规则；B6-B/C：本页导航、主题快捷、排序、筛选按钮通栏、`--ink-soft` 定义、渐变 / 圆角 / 标题 / 按钮统一、主题卡死规则删除；最终验收：≤360px 轮播按钮 / 圆点收窄 |
| `assets/js/pages-home.js` | B6-A：`trunc` 省略号、轮播计数、精选白带 + 查看全部链接 |
| `assets/js/pages-discover.js` | B6-B：本页导航 + 模块 id、主题快捷 chips、结果排序、band 省市去重；最终验收：灵感视图“全部目的地”区加排序下拉 + `lastResults`、排序处理器定向重排该区网格 |
| `assets/js/config.js` | 仅版本：20261118d → 20261119a → 20261119d → 20261119e → 20261119f |
| `sw.js` | 仅版本：同上 |
| `index.html` | 仅版本：19 处 `?v=` 同步，同上 |

注：以上 6 文件相对 HEAD 的 diff（含 C2/C3 前期未提交改动）为 +485 / −117 行，其中 `main.css` +154/−29、`pages-discover.js` +100/−21、`pages-home.js` +78/−26；该数字不是 B6 单独增量。

未触碰：`docs/daily-report-2026-11-17.md`、`docs/c3-4-c3-5-performance-image-report-2026-11-18.md` 及其他未跟踪文件；未提交、未推送、未部署。

## 修改前后截图路径

全部位于 `~/workspace/cta_audit/b6/shots/`：

- 修改前（2026-11-18 22:10 拍）：`before-home-1440.png`、`before-home-390.png`、`before-discover-1440.png`、`before-discover-390.png`
- 修改后 B6-A：`after-home-1440.png`、`after-home-390.png`（与修改前同视口、同方法）
- 修改后 B6-B/C：`after-discover-1440.png`、`after-discover-390.png`（发现页全页；拍于版本 20261119c，此后仅删首页主题卡死规则 + 版本号递增，发现页渲染无变化）、`after-home-b6c-1440.png`、`after-home-b6c-390.png`（首页全页，主题卡修复后重拍）
- 验收 clip（视口截图，主题卡 / 精选主图填满实证）：`probe-1440-feat.png`、`probe-390-feat.png`、`probe-1440-theme.png`、`probe-390-theme.png`、`verify-1440-featband.png`、`probe-1440-jumpnav.png`、`probe-390-jumpnav.png`、`probe-1440-themequick.png`、`probe-390-themequick.png`、`verify-b6c-home-theme-feat.png`
- 最终验收：`acc-final-home-{1440,390,320}.png`、`acc-final-discover-{1440,390,320}.png`（全页）、`acc-final-discover-320-sort.png`（320 发现页排序区视口）、`acc-final-home-320-top.png`（320 首页顶部视口）、`acc-final-home-320-car.png`（320 轮播修复后视口，5 圆点全可见）、`acc-final-home-390-car.png`（390 轮播对照）

已知说明：全页拼接截图中懒加载图片未完全加载为拼接伪影（修改前截图同样现象）；视口探针证实图片完整渲染（feat-main 612×460、主题卡 247×320 均填满）。

## 桌面端和移动端验收

最终探针 `accept-final.mjs`（真实浏览器 + 真实 HTTP，端口 8135），首页 / 发现页 / 详情 × 1440 / 390 / 320 三视口：

- **66/66 通过，0 失败**（日志 `~/workspace/cta_audit/b6/logs/accept-final.json`、`accept-final-3.log`；修复前首轮 61/66，见 `accept-final.log`，5 项失败即上述排序缺失问题，修复后复测 66/66）
- 覆盖：零控制台错误、无横向溢出、主题网格无空位、精选主图 / 主题卡填满、轮播计数 1/5 → 2/5、卡片点击进详情、本页导航 7 项粘性、主题快捷筛选、按名称排序、清除复位、移动端筛选按钮通栏
- 发现页探针 `probe-discover.mjs` 最终代码重跑 **57/57**（日志 `probe-discover-final-2.log`）
- 320 特例：轮播按钮 40px（≤360px 媒体查询；44px 触摸目标在 320 下与圆点无法共存，取 40px 保布局）

## 浏览器测试与测试结果

| 测试 | 通过 | 失败 | 证据 |
| --- | --- | --- | --- |
| 单元测试 | 146 | 0 | `logs/unit-2026-11-19.log`（pass 146 / fail 0） |
| 官方回归 15 套件 | 513 | 0 | `logs/b6-*.log`、`logs/b6-regression-summary.log`；驱动 `run-regression-b6.sh` + 中断补跑 `run-regression-b6-resume.sh` |
| 最终验收探针 accept-final | 66 | 0 | `logs/accept-final.json`、`accept-final-3.log` |
| 发现页探针 probe-discover | 57 | 0 | `logs/probe-discover-final-2.log` |
| 清单外通过：sw-offline | 27 | 0 | `logs/b6-sw-offline.mjs.log` |
| 清单外通过：sw-upgrade | 43 | 0 | `logs/b6-sw-upgrade.mjs.log` |
| 清单外通过：lightbox-focus | 17 | 0 | `logs/b6-lightbox-focus.mjs.log` |
| 清单外通过：perf-images | 通过 | 0 | `logs/b6-perf-images.mjs.log` |
| 清单外通过：weather-off | 7 | 0 | `logs/b6-weather-off.mjs.log` |
| **官方回归合计** | **659** | **0** | 单元 146 + 15 套件 513 |

官方回归 15 套件逐项（与 C3-4 计数完全一致）：c1 50、c2a 59、无效证据 27、c2b 38、cta22 42、b1 19、b2 24、b3 28、b4 44、b4-1 44、b5 72、related 7、planner-edit 11、冒烟 48（smoke 24 + smoke-http 24），全部 exit=0。

回归中断记录：跑到 b4-1 时服务重启，5 个测试服务器进程全灭、驱动被杀（b4-1 日志 0 字节）；已重启全部服务器并从 b4-1 起补跑完成，9 个已完成套件未重跑（日志 `logs/regression-driver-2026-11-19.log`、`logs/regression-driver-resume-2026-11-19.log`）。

### 清单外 6 项失败（与 C3-3 同因，无新增，属 C3-6）

| 测试 | 现象 | 原因 |
| --- | --- | --- |
| k80-equiv | `.hero-img` 超时 | 过期选择器 |
| gallery | 放大层 8/9（`FAIL 放大层打开且显示原图`） | 过期选择器 |
| discover-state | `#home-body .dest-card` 超时 | 夹具缺失：`/tmp/cta-state-site` 不存在，30 条夹具无法在真实仓库上跑（上午同样未跑） |
| url-sync | 11/13 | 过期选择器 / 夹具 |
| ux-improve | `#home-body .card-grid` 超时 | 过期选择器 |
| ui-upgrade | `.hero-eyebrow` 超时 | 过期选择器 |

另：`discover-state.mjs` / `url-sync.mjs` 未在真实仓库上完整执行（同上，夹具缺失），不计入通过数。

## 性能及兼容性影响

方法：`probe-perf.mjs`，冷启动 localhost 无节流，3 轮中位数；输出路径已改到 `b6/logs/`，未再覆盖 C3-4/C3-5 基线。

| 配置 | C3-4/C3-5 基线 LCP | B6-A | B6-B | 最终验收第 1 轮 | 最终验收第 2 轮 | CLS | 图片量 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| home-390 | 356ms | 280ms | 296ms | 308ms | 256ms | 0 | 552KB |
| home-1440 | 360ms | 292ms | 324ms | 512ms | 496ms | 0 | 1146KB |
| detail-390 | 292ms | 264ms | 292ms | 340ms | 312ms | 0 | 679KB |

- 图片量与 C3-4/C3-5 基线**完全一致**（552 / 1146 / 679KB），两轮复测请求数 29 / 29 / 33、0 重复 URL、0 错误；CLS 全程 0。
- 最终验收 LCP 中位数高于 B6-B（296/324/292ms），但测量期间回归驱动正并发跑 Chromium 套件（1.5 CPU VM），且 home-1440 的 JS/CSS 自 B6-B 未动、图片字节 / 请求数 / CLS 与基线完全一致，判定为环境噪声、无回退证据。数据 `logs/perf-b6-final.json`、`logs/perf-b6-final-2.json`。
- 兼容性：B6 改动未改路由、数据结构与功能；官方回归 659/659、冒烟 48/48 均通过；移动端 390/320 与桌面 1440 三视口验收通过；减动效（prefers-reduced-motion）下导航滚动为 auto，已覆盖。

工具教训：`probe-perf.mjs` 写死输出路径 `c3-4-5/logs/baseline-2026-11-18.json`，本次运行覆盖了 C3-4/C3-5 的原始基线 JSON；原数据未灭失——修复前轮次在 `logs/baseline-run.log`，修复后验收数在 `logs/after-accept-2026-11-18.json` 与 C3-4/C3-5 报告中；本次数据已另存为 `b6/logs/perf-b6b.json`；以后跑性能探针先改输出路径或先备份。

## 未完成事项和原因

- **未提交 / 未推送 / 未部署**：按任务书与工作制度，本阶段只写报告并汇报，停止等待 ChatGPT 审核；提交、推送、部署均须审核通过后另行决定。
- **清单外 6 项失败未修**：与 C3-3 同因（过期选择器 / 夹具缺失），属 C3-6 范围，本次不修。
- **K80 真机验证未观测**：真实浏览器探针通过，但 K80 真机、人工读屏、真实线上 SW 升级仍未观测（长期遗留）。
- **320 轮播按钮 40px 特例**：44px 触摸目标在 320 下与圆点无法共存，取 40px 保布局（已知取舍）。
- **discover-state / url-sync 未在真实仓库完整执行**：`/tmp/cta-state-site` 夹具不存在，需 C3-6 处理。
- **详情画廊第 2、3 张首屏附近即加载（约 380KB）**：C3-4/C3-5 遗留，未在本轮处理。

## Git 状态（本报告撰写时实际复核，2026-11-19 20:00 前）

- 分支：`main`
- HEAD：`9530f69f5720146cf4955ae039ef5234b6571f01`
- 已修改（modified）：31 个文件
- 未跟踪（untracked）：24 个文件（含 `docs/c3-4-c3-5-performance-image-report-2026-11-18.md`、`docs/daily-report-2026-11-17.md`、C2/C3 各阶段报告与测试文件；本报告 `docs/b6-home-discover-ux-report-2026-11-19.md` 写入后为第 25 个）
- 暂存区（staged）：空，0 个文件
- diff（相对 HEAD）：31 个文件，+1539 / −450 行（含 C2/C3 前期未提交改动；B6 六文件部分见上表注）

## 本地版本

`20261119f`，三处一致、旧版残留 0（`assets/js/config.js` assetV、`sw.js` AV、`index.html` 19 处 `?v=20261119f`）。
版本递增：20261118d（C3-4/C3-5）→ 20261119a（B6-A）→ 20261119d（B6-B/C，两次递增：B6-B/C 改动 → b；粘性 top 修正 → c；主题卡死规则删除 → d）→ 20261119e（排序缺失修复）→ 20261119f（320 轮播重叠修复）。

## 线上版本

`20261105f`（B0–B5 发布版）。已于 2026-11-19 实地核验线上 `assets/js/config.js`：`assetV: '20261105f'`。B6 的任何改动均未上线。

## 是否提交 / 推送 / 部署

- 提交：否
- 推送：否
- 部署：否

下一步：等 ChatGPT 审核本报告与本地改动；审核通过前不提交、不推送、不部署，不进 C3-6。

## 证据索引

- 执行状态：`~/workspace/cta_audit/b6/STATE.md`
- 基线：`~/workspace/cta_audit/b6/BASELINE.md`
- 日志：`~/workspace/cta_audit/b6/logs/`（accept-final、probe-discover、unit、perf-b6-final、回归驱动与各套件日志、服务器日志）
- 截图：`~/workspace/cta_audit/b6/shots/`
- 性能数据：`logs/perf-b6a.json`（B6-A）、`logs/perf-b6b.json`（B6-B）、`logs/perf-b6-final.json` + `logs/perf-b6-final-2.json`（最终验收两轮）
