# C3-2：无障碍与导航体验修复报告

- 项目：中国旅行图鉴（China Travel Atlas）
- 阶段：C3-2（本地开发、测试、报告）
- 执行：2026-11-16
- 总设计师：ChatGPT（待验收）
- 本地版本：`20261116a` → **`20261116b`**；线上版本：`20261105f`（未变，未部署）
- 报告与证据：`~/workspace/cta_audit/c3-2/`（`shots/` 截图、`logs/` 探针/axe/回归日志、探针脚本、仓库外 axe-core）

## 一、执行前 Git 状态（2026-11-16 12:5x 核实）

- 分支 `main`，HEAD `9530f69f5720146cf4955ae039ef5234b6571f01`（与远程 main 一致）
- 已修改 20 个（C1 + C1 修正 + C2-A + C2-A 修正 + C2-B + C3-1 累计），未跟踪 17 个（含 C3-0 报告与简报、C3-1 报告、亚丁竖屏图）
- 暂存区空；`git diff --stat`：785 插入 / 242 删除
- 版本三处一致 `20261116a`：config.js 1 处、sw.js 2 处、index.html 19 处 `?v=`
- 执行中未做任何 reset / clean / checkout 覆盖 / restore；未提交、未推送、未部署

## 二、测试环境检查结果

- Node v24.22.1；Playwright-core 1.64.1（`tests/e2e/node_modules`，裸导入可用）；Playwright 自带 Chromium 1248（`chromium.launch()` 不传 executablePath）；Firefox 1555 可作补充。`/opt/meta-chromium/chrome` 因 Hatch WebGL policy 无法启动，未使用（C3-0/C3-1 已确认）。
- 本地服务器：`python3 -m http.server`，均从仓库根目录启动。探针与 axe 用 8133；回归用 8130（主套件）/8124（冒烟）/8125（planner-edit 等）/8126（weather-off）。执行前确认无残留服务器占用。
- E2E 入口：`tests/e2e/*.mjs` 直接 `node` 运行，无统一测试运行器；回归沿用 C3-0/C3-1 的 `run-regression.sh` 模式（本轮复本在 `~/workspace/cta_audit/c3-2/run-regression.sh`）。
- **依赖侵入检查**：`tests/e2e/package.json` 与 `package-lock.json` 均为 Git 已跟踪文件，向仓库内安装 axe-core 会弄脏已跟踪文件。本轮 axe-core 4.11.0 安装在仓库外 `~/workspace/cta_audit/c3-2/axe-tmp/`，探针以 `addScriptTag({path})` 注入 `axe.min.js`，仓库依赖零改动。
- 已知环境限制（复核，未当作本阶段任务修）：`/etc/hosts` 只读，`cta.test` 无法解析（discover-state 仍走 Firefox + 127.0.0.1）；`/tmp` 夹具（cta-state-site 等）仍丢失，4+ 套件受影响（属 C3-6 范围）；Python http.server 快速导航时偶发超时（已知抖动，重跑即过，见 §十）。
- 本阶段新增可复用探针（均在 `~/workspace/cta_audit/c3-2/`，不进仓库）：`probe-c32.mjs`（107 项键盘/交互验收）、`probe-axe.mjs`（axe 扫描）。明确区分：探针全部为真实浏览器交互（`page.keyboard` 真实按键、真实点击、CDP 无障碍树读取），axe 为自动化静态规则扫描，两者互补，扫描不代替键盘测试。

## 三、每项问题的根因

| # | 问题 | 根因（C3-0 已定 + 本轮代码复核） |
| --- | --- | --- |
| 2.1 | 发现/详情/规划/收藏 4 页缺 H1 | 四页标题均写为 `<h2>`（pages-discover.js、pages-detail.js、pages-planner.js:8、pages-favorites.js:5）；仅首页（轮播内）与版权页有 h1。另：路由 404/错误页与详情“未找到”页标题也是 h2。 |
| 2.2 | 路由切换不移焦点、不更新标题 | `router.js` 的 `render()` 只做 `scrollTo(0,0)`，无焦点管理、无 `document.title` 更新；C3-0 实测切换后焦点回落 body、全站标题相同。 |
| 2.3 | 无跳过链接 | 全站无 skip link，键盘用户每次都要逐个 Tab 过导航才能到内容。 |
| 2.4 | 首页嵌套 `<main>` | `pages-home.js` 在 `#home-body`（已在 `<main id="app">` 内）又输出一个 `<main>` 包裹主题/精选/省份三屏，探针 mains=2。 |
| 2.5 | 灯箱图片信息链接键盘不可达 | `pages-detail.js` 的焦点陷阱列表 `lbFocusables()` 只含 [关闭/上一张/下一张] 三按钮，`.lb-info` 链接不在其中；C3-0 实测 Tab 8 次从未落到（不是焦点逃出，是被跳过）。另：该链接颜色 `#9A4E18` 为浅色背景设计，在灯箱深底上对比度不足（本轮 axe 实测违规，见 §八）。 |
| 2.6 | 收藏多选复选框无可访问名称 | `ui.js` 的 `<label class="fav-pick"><input type="checkbox">` 内无任何文本，读屏只报“复选框”，无法区分对应哪个目的地。 |
| 2.7 | 幻灯片链接可见文本与可访问名称不匹配 | `.car-slide` 用 `aria-label="目的地名（第 N 张…）"` 覆盖了名称，而可见文本还含省份、副标题与“探索目的地→”（CTA span 还被 `aria-hidden` 排除），名称不包含可见文本，违反 WCAG 2.5.3，Lighthouse 点名。 |
| 2.8 | 横滑容器不可聚焦、外链无新窗口提示 | 两处 `.disc-hscroll`（当季旅行、主题探索）为普通 div，无 tabindex/role，键盘无法聚焦滚动；新闻外链 `target="_blank"` 无任何提示。另：axe 检出 `.gallery-track` 同类问题（见 §八）。 |

## 四、修复方案及文件清单

| 文件 | 性质 | 改动 |
| --- | --- | --- |
| `assets/css/main.css` | 修改 | 全局 h1 与 h2 同字号同边距（h2→h1 视觉不变）；新增 `.sr-only`、`.skip-link`（聚焦时显示）、`.ext-mark`；灯箱内 `.lb-info` 深底改浅色 `#F5C99B` |
| `index.html` | 修改 | `<body>` 首位新增跳过导航按钮；19 处 `?v=` 递增至 `20261116b` |
| `assets/js/app.js` | 修改 | 跳过按钮点击后焦点移到 `#app` |
| `assets/js/router.js` | 修改 | 路由切换后更新 `document.title`；仅页面级切换时焦点移到新页 h1（首轮渲染与同页参数变化不移动）；404/错误页标题 h2→h1 |
| `assets/js/pages-home.js` | 修改 | 嵌套 `<main>` 改为 `<div class="home-sections">`；幻灯片链接去掉覆盖性 aria-label、CTA 去掉 aria-hidden、位置信息改 sr-only 文本 |
| `assets/js/pages-detail.js` | 修改 | 目的地名与“未找到”标题 h2→h1；灯箱陷阱纳入信息链接；画廊轨道加 tabindex/role/名称 |
| `assets/js/pages-discover.js` | 修改 | 页标题 h2→h1；两处横滑容器加 tabindex/role/名称；新闻外链加 ↗ 标记 + sr-only“（在新窗口打开）” |
| `assets/js/pages-planner.js` | 修改 | 页标题 h2→h1 |
| `assets/js/pages-favorites.js` | 修改 | 页标题 h2→h1 |
| `assets/js/ui.js` | 修改 | 多选复选框加 `aria-label="选择「目的地名」加入多选"` |
| `assets/js/config.js` / `sw.js` | 修改 | 版本 → `20261116b`（三处一致，旧版残留 0） |
| `tests/e2e/*.mjs`（14 个） | 修改 | 详情标题选择器 `article.detail h2` → `article.detail h1`（共 23 处）及 b4-1 的 2 处通用 h2——测试编码的是旧标题层级，随产品改动同步更新，非修其他阶段问题 |
| `docs/phase-c3-2-accessibility-navigation-report-2026-11.md` | 新增（本报告） | — |

未改动：目的地 JSON、收藏数据结构、推荐算法、规划器业务逻辑、死代码（未删任何一项）、`weather-service.js`、AI 规划文案与路线图口径。

**关键设计决策（附理由）：**
- **跳过链接用 `<button>` 而不用 `#app` 锚点**：本站用 Hash 路由，`<a href="#app">` 会把 `#app` 当成未知路由触发“页面未找到”。按钮点击后由 app.js 把焦点移到 `#app`（已带 `tabindex="-1"`），键盘与读屏行为与锚点等效，且不经过路由。
- **焦点移动只在页面级路由变化时触发**：签名只取路径部分（不含查询参数）。发现页点主题卡（同页筛选）与规划器内操作不移动焦点，避免打断用户；详情 A→详情 B（路径含目的地 id）算页面切换，移动焦点。首轮渲染不移动（焦点保持在 body，首个 Tab 落在跳过按钮）。
- **标题随路由更新，详情页取渲染出的 h1 文本**：如“杭州西湖 · 中国旅行图鉴”；未找到时为“未找到 · 中国旅行图鉴”。
- **h1 视觉与 h2 一致**：全局新增 `h1{font-size:var(--fs-xl);margin:6px 0 10px}`，与 h2 同规则；首页 `.home-h1 h1` 与版权页 `.credits-page h1` 在后文以更高特异度覆盖，不受影响。
- **幻灯片名称改由内容推导**：去掉覆盖性 aria-label 与 CTA 的 aria-hidden，位置信息（“第 N 张，共 M 张”）放 sr-only 文本——sr-only 文本不属可见文本，可附加进名称；名称最终包含全部可见文本（省份、目的地名、副标题、“探索目的地”）。

## 五、关键代码说明

**路由焦点与标题（`assets/js/router.js`）**：

```js
let prevRouteSig = null; /* 页面级路由签名（仅路径，不含查询参数） */
async function render() {
  const routeSig = parts.join('/');
  const isPageChange = prevRouteSig !== null && prevRouteSig !== routeSig;
  prevRouteSig = routeSig;
  /* …原有渲染逻辑不变；404/错误页标题改为 h1… */
  if (titleKey === 'detail') {
    const h1 = main.querySelector('h1');
    document.title = (h1 ? h1.textContent.trim() : '目的地详情') + ' · 中国旅行图鉴';
  } else {
    document.title = ROUTE_TITLES[titleKey] || ROUTE_TITLES.notfound;
  }
  if (isPageChange) {
    const h1 = main.querySelector('h1');
    const target = h1 || main;
    if (h1 && !h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
    if (target && target.focus) target.focus({ preventScroll: true });
  }
}
```

**跳过链接（`index.html` + `app.js` + CSS）**：body 首位 `<button type="button" class="skip-link" id="skip-link">跳到主要内容</button>`；CSS 默认 1×1 裁切隐藏，`:focus` 时 `position:fixed` 左上角显示（`z-index:9999`，高于轮播与顶栏）；app.js 在 DOMContentLoaded 时绑定点击 → `document.getElementById('app').focus()`。

**灯箱陷阱（`pages-detail.js`）**：`lbFocusables()` 改为 `[关闭, 上一张, 下一张, 信息链接]`（按 DOM 顺序），Tab/Shift+Tab 回绕逻辑不变；Escape 关闭与焦点返回触发控件的逻辑未动。

**横滑容器（`pages-discover.js` / `pages-detail.js`）**：`<div class="disc-hscroll" tabindex="0" role="region" aria-label="当季旅行，可左右滚动查看更多">`（主题探索、画廊轨道同理）；聚焦后方向键原生滚动，画廊滚动事件经既有 `setCur` 同步计数与缩略图激活态。

**版本同步**：`20261116a` → `20261116b`，config.js 1 处、sw.js 2 处、index.html 19 处 `?v=`，旧版残留 0（grep 复核）。

## 六、桌面和移动端真实浏览器测试

测试环境：Playwright 自带 Chromium（`chromium.launch()` 不传 executablePath）、本地 `python3 -m http.server` 8133（仓库根目录）、设备像素比 1。探针 `~/workspace/cta_audit/c3-2/probe-c32.mjs`，结果 `logs/c32-probe.json`。

| 页面 | 1440 H1/标题 | 390/375/360 H1 | main 数量 | 溢出 |
| --- | --- | --- | --- | --- |
| 首页 `#/` | H1 唯一“中国旅行图鉴”，标题默认 | 唯一 | 1 | 0 |
| 发现 `#/discover` | H1“发现目的地”，标题“发现目的地 · 中国旅行图鉴” | 唯一 | 1 | 0 |
| 详情 `#/dest/west-lake-hangzhou` | H1“杭州西湖”，标题“杭州西湖 · 中国旅行图鉴” | 唯一 | 1 | 0 |
| 规划 `#/planner` | H1“旅行规划”，标题“旅行规划 · 中国旅行图鉴” | 唯一 | 1 | 0 |
| 收藏 `#/favorites` | H1“我的收藏”，标题“我的收藏 · 中国旅行图鉴” | 唯一 | 1 | 0 |
| 版权 `#/credits` | H1“摄影版权”，标题“摄影版权 · 中国旅行图鉴” | —（1440 已验） | 1 | 0 |
| 未知路由 `#/no-such-route` | H1“页面未找到”，标题对应 | — | 1 | 0 |
| 详情未找到 `#/dest/no-such-dest` | H1“未找到”，标题“未找到 · 中国旅行图鉴” | — | 1 | 0 |

- 首页嵌套 main 已消除：6 个页面 × 1440 与 3 个移动端视口，`main` 数量全部为 1。
- 视觉层级未变：h1 与原 h2 同字号；截图目视确认发现页、详情页、规划页、收藏页标题外观与改动前一致（见 §九）。
- 移动端路由焦点：390/375/360 下点底部 Tab 到发现页，焦点均落在 h1。

## 七、键盘交互测试

全部为真实键盘操作（`page.keyboard.press('Tab'/'Shift+Tab'/'Enter'/'Escape'/'Space'/'ArrowRight')`），非 DOM 存在断言：

| 场景 | 结果 |
| --- | --- |
| 路由切换焦点：首页→发现（点页内导航）、发现→详情（点卡片）、详情 A→详情 B（点推荐卡片） | 焦点均落在新页 h1，标题同步更新 |
| 浏览器前进/后退 | 后退回发现页、前进回详情页，焦点均落在 h1 |
| 同页参数变化：发现页点主题卡（URL 变为 `?theme=`） | 焦点不抢到 h1（符合设计，避免打断筛选操作） |
| 跳过链接：重载后首个 Tab | 停在跳过按钮，聚焦时按钮清晰显示（截图目视）；Enter 后焦点到 `#app`；首页（顶栏隐藏）下同样首个 Tab 可达 |
| 灯箱：打开后焦点在关闭按钮；Tab 顺序关闭→上一张→下一张→信息链接→关闭；Shift+Tab 从关闭回绕到信息链接；Escape 关闭后焦点返回放大按钮；ArrowRight 翻页 | 全部通过 |
| 画廊轨道：聚焦后 ArrowRight 滚动，计数同步前进一位（2/3→3/3） | 通过 |
| 收藏多选：Tab 到复选框，Space 勾选生效，计数“已选 1 个”；全选 3 个、取消全选 0 个；复选框触控区高度 ≥24px | 全部通过 |
| 横滑容器：Tab 聚焦两个 `.disc-hscroll`，ArrowRight 滚动生效 | 通过 |
| 轮播：Tab 到下一张按钮，Enter 切换（亚丁→洪崖洞） | 通过，轮播键盘行为未退化 |
| 幻灯片链接名：CDP 无障碍树读取，可访问名称包含“探索目的地”、目的地名与副标题 | 通过 |

**探针中途发现的两个探针侧问题（非产品缺陷，已修正并重跑）：**
- 首轮跳过链接测试失败：原因是同文档 hash 导航后焦点已在 h1，首个 Tab 自然落在 h1 之后的元素。改用整页重载复位焦点后通过——这是对“首个 Tab”测试方法的修正，产品行为本身正确。
- 画廊计数断言写错：灯箱方向键测试已把当前张切到第 2 张，轨道滚动后计数应为 3/3 而非 2/3；修正断言为“前进一位”后通过。

## 八、自动化无障碍扫描结果

工具：axe-core **4.11.0**（仓库外安装，见 §二），默认规则全量扫描，6 个页面 × 1440/390 两个视口，另加详情页灯箱打开状态一轮。脚本 `probe-axe.mjs`，结果 `logs/c32-axe.json`。

**首轮扫描（修复前对照后发现的两项真实问题，均已在本轮修复并重测）：**

| 规则 | 级别 | 位置 | 处理 |
| --- | --- | --- | --- |
| `scrollable-region-focusable`（WCAG 2.1.1/2.1.3） | serious | 详情页 `.gallery-track` | 已修复：加 tabindex/role/名称；重测后消失，详情页 passes 41→42 |
| `color-contrast`（WCAG 1.4.3） | serious | 灯箱打开时 `.lb-info` 链接（`#9A4E18` 在深底上） | 已修复：灯箱内链接改浅色 `#F5C99B`；重测后消失 |

**最终扫描结果（修复后重测）：**

| 页面 | 1440 违规 | 390 违规 | passes |
| --- | --- | --- | --- |
| 首页 | 0 | 0 | 38 |
| 发现 | 1（heading-order） | 1（heading-order） | 45 |
| 详情 | 1（heading-order） | 1（heading-order） | 42 |
| 规划 | 1（heading-order） | 1（heading-order） | 35 |
| 收藏 | 0 | 0 | 30 |
| 版权 | 0 | 0 | 35 |
| 详情+灯箱打开 | 1（heading-order） | 1（heading-order） | — |

- **C3-2 范围内的规则全部通过**：`page-has-heading-one`、`landmark-no-duplicate-main`、`label-content-name-mismatch`、`scrollable-region-focusable`、`color-contrast`（灯箱）、`aria-hidden-focus` 等均无违规。
- **仅剩 `heading-order`**（发现/详情/规划各 1 处：h1 后直接接 h3，如详情页“主要特色”、发现页模块标题、规划页“指定目的地”）：该规则**无 WCAG 标签，属 axe best-practice，非 WCAG 2.1 AA 失败**（跳级不违反 1.3.1 的失败判据）。修正需把各页 h3 批量改 h2 并同步调整视觉样式，超出任务书范围且有视觉回归风险；列入 §十一待总设计师定夺，本轮不修。
- **incomplete 项**：`color-contrast` 在首页/发现/详情各 1 项——axe 无法判定图片上文字的对比度（背景为照片而非纯色），须人工复核；首页 H1 已有 C3-1 像素采样证据（25 组中位最低 9.84），标题区底部渐变在 C3-0 已测 18.47，属已知可靠项。390 版权页另有 `link-in-text-block` 1 项 incomplete（须人工确认文本内链接的非颜色区分），列入 §十一。

## 九、截图及证据路径

全部保存于 `~/workspace/cta_audit/c3-2/shots/`，以下 7 张已逐张目视核对：

| 截图 | 内容 | 目视结论 |
| --- | --- | --- |
| `c32-skip-link-focused-1440.png` | 发现页，跳过按钮聚焦态 | 按钮“跳到主要内容”清晰显示在左上角，带焦点轮廓；H1“01 发现目的地”外观与改动前一致 |
| `c32-lightbox-1440.png` | 灯箱打开，信息链接聚焦态 | “ⓘ 图片信息”浅色文字在深底上清晰可读，带焦点轮廓；计数 1/3 正常 |
| `c32-home-390.png` | 首页 390 | 与 C3-1 一致（竖屏裁切图、H1 清晰），嵌套 main 修复无视觉影响 |
| `c32-discover-1440.png` | 发现页 1440 | 标题、筛选表单、灵感模块完整 |
| `c32-detail-390.png` | 详情页 390 | H1 目的地名正常显示 |
| `c32-planner-390.png` | 规划页 390 | H1 与表单正常显示 |
| `c32-favorites-1440.png` | 收藏页 1440（已种 3 条收藏） | H1“我的收藏”外观与改动前一致；3 张卡片复选框位于左上角；规划栏按钮完整 |

其他证据：`logs/c32-probe.json`（107 项逐项结果）、`logs/c32-axe.json`（axe 全量结果）、`logs/c32-*.log`（回归各套件日志）、`probe-c32.mjs`、`probe-axe.mjs`、`run-regression.sh`。

## 十、控制台、溢出与回归结果

- **控制台/页面错误**：C3-2 探针全程 0 控制台错误、0 页面错误；回归各套件“全程零控制台/页面错误”项全部通过。
- **横向溢出**：6 个页面 × 1440 与 390/375/360，`scrollWidth == clientWidth`，溢出 0。
- **单元测试**：146/146，0 失败 0 跳过。
- **数据校验**：validate-data 0 错误 / 42 警告（非阻塞，恒有）；audit-candidates 全部通过。
- **官方回归 659/659 全过**（2026-11-16 05:08–05:23，单元 + 15 套件，服务器 8130/8124/8125/8126）：

| 套件 | 结果 | 计数方式 |
| --- | --- | --- |
| 单元测试 | 146/146，0 失败 0 跳过 | `node --test` 汇总行 |
| c1-accept | 50/50，0 FAIL | OK 行 |
| c2a-accept | 59/59 | 汇总行 "C2-A验收: 59/59 通过" |
| c2a-invalid-evidence | 27/27，0 FAIL | OK 行 |
| c2b-accept | 38/38（重跑，见注） | 汇总行 "C2B SUMMARY: 38/38 passed" |
| cta22-accept | 42/42 | 汇总行 "2.2验收: 42 通过, 0 失败" |
| b1-accept | 19，0 FAIL | OK 行（与 C3-1 计数口径一致） |
| b2-accept | 24，0 FAIL | OK 行 |
| b3-accept | 28，0 FAIL | OK 行 |
| b4-accept | 44，0 FAIL | OK 行 |
| b4-1-accept | 44，0 FAIL | OK 行 |
| b5-accept | 72/72 | 汇总行 "B5 SUMMARY: 72/72 passed" |
| related | 7/7 | 汇总行 |
| planner-edit | 11/11 | 汇总行 |
| smoke-http | 24/24 | 汇总行 |
| smoke | 24/24 | 汇总行 |
| 数据校验 | validate-data 0 错误 / 42 警告（非阻塞，恒有）；audit-candidates 全部通过 | 工具输出 |

- **c2b 首跑 37/38 说明（已查明，测试侧，非产品回归）**：失败项 H1-6 用幻灯片的 `aria-label` 判断轮播是否切到下一张；C3-2.7 已按设计去掉该覆盖性 aria-label，前后读到的都是空串。测试改读幻灯片 `href` 后重跑 38/38（见 §四测试清单）。轮播切换本身从未失败。
- **回归执行过程说明**：首轮整脚本在 b4 进行中时被 SIGTERM 中断（启动后约 6 分钟，测试服务器被连带杀掉），c1–b3 的已完成结果保留有效；服务器以 detached 方式重启后，分两批跑完剩余套件（批次 1：c2b 重跑 + b4–smoke，全部 exit 0；批次 2：清单外套件）。中断属执行环境问题，与产品改动无关。
- **清单外套件**：lightbox-focus **17/17 通过**（原 16 项；C3-2.5 把陷阱从 3 按钮扩为 4 元素后，测试同步更新：正向增加“Tab 到图片信息链接”，反向回绕目标由下一张改为信息链接；更新前首跑 15/16，失败项即旧 3 按钮假设）；perf-images exit 0（`imgBytesKB=0` 为已知统计口径问题，请求数为真实）；**weather-off 7/7 通过**（C3-1 修好后保持）；其余 7 项失败与 C3-0/C3-1 逐条同因、无新增产品缺陷（已逐条对照三轮日志，FAIL 行完全一致）：sw-offline 启动即崩（ENOENT `/tmp/cta-state-site`，夹具丢失）；k80-equiv 等 `.hero-img` 超时（已删旧 UI）；gallery 8/9（FAIL 项“放大层打开且显示原图”，与 C3-0/C3-1 同项）；discover-state 等 `#home-body .dest-card` 超时（B1 前结构）；url-sync 11/13（2 FAIL 为“非法参数按空处理”与“清除筛选后 URL 恢复”，与 C3-0/C3-1 同项）；ux-improve 等 `#home-body .card-grid` 超时；ui-upgrade 等 `.hero-eyebrow` 超时。

## 十一、未解决问题与未验证项目

1. **标题层级跳级（h1→h3）**：axe best-practice 提示（非 WCAG 失败），见 §八。修正需批量改 h3→h2 并同步视觉样式，待总设计师定夺是否立项。
2. **人工读屏走查未做**：本轮为程序化验证（真实键盘 + CDP 无障碍树 + axe）；NVDA/VoiceOver/TalkBack 人工走查仍待安排（C3-0 已列，仍未执行）。
3. **K80 真机未验证**：本轮全部为桌面 Chromium 模拟视口；真机触摸、DPR、软键盘行为仍待 K80 实测。
4. **axe incomplete 项待人工复核**：图片上文字对比度（首页 H1 已有 C3-1 像素采样为证，其余图片上文字未逐项采样）；390 版权页 `link-in-text-block`（文本内链接的非颜色区分）。
5. **横屏 390 高视口下轮播控制组在首屏外**：既有行为（C3-1 §十已列），本轮未动，待总设计师定夺。
6. **第 2 张轮播图重复下载仍存在**（C3-0 P1-6）：属 C3-4 性能范围，本轮未动。
7. **清单外套件失败与 C3-0/C3-1 同因**（见 §十）：测试夹具丢失与过期选择器属 C3-6 范围，本轮只同步了详情标题选择器（随产品改动），未修其根本失败原因。
8. **详情页标题层级**：h1 之后直接是 h3 章节（与第 1 项同因）；另注意详情页推荐模块标题为 h4，与卡片内 h3 同级并列，不构成跳级违规（axe 未报）。

## 十二、最终 Git 状态（报告写完后复核）

- 分支 `main`，HEAD `9530f69f5720146cf4955ae039ef5234b6571f01`（未变）
- 已修改 30 个（执行前 20 个 + 本轮新增 10 个已跟踪文件：`assets/js/app.js`、`assets/js/pages-discover.js`、`assets/js/router.js`、`tests/e2e/b4-1-accept.mjs`、`tests/e2e/cta22-accept.mjs`、`tests/e2e/discover-state.mjs`、`tests/e2e/k80-equiv.mjs`、`tests/e2e/lightbox-focus.mjs`、`tests/e2e/sw-offline.mjs`、`tests/e2e/ux-improve.mjs`；另有 2 个未跟踪测试文件随产品改动同步更新：`tests/e2e/c1-accept.mjs`、`tests/e2e/c2b-accept.mjs`，仍为未跟踪）
- 未跟踪 18 个（执行前 17 个 + 本轮新增 1 个：本报告）
- 暂存区空；`git diff --stat`：888 插入 / 282 删除（执行前 785/242；差值 +103/−40 即本轮对已跟踪文件的改动）
- 既有未提交修改与未跟踪文件全部保留，无意外变化；未提交、未推送、未部署；5 台测试服务器已关闭

## 十三、本地版本与线上版本

- 本地版本：`20261116b`（config.js `assetV`、sw.js `VERSION`/`AV`、index.html 19 处 `?v=` 三处一致，旧版残留 0）
- 线上版本：`20261105f`（未变；GitHub Pages 仍为 2026-11-06 正式发布基线）
- 本阶段完成后停止，等 ChatGPT 验收；不进 C3-3，不启动 B6，不部署。
