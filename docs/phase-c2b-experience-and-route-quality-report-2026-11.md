# C2-B 全站体验与规划质量报告

- 项目：中国旅行图鉴（China Travel Atlas）
- 阶段：C2-B（C 审计五类问题收尾）
- 日期：2026-11-09
- 版本：`20261109b`（本地工作区；线上仍为 `20261105f`，未提交、未推送、未部署）
- 状态：**已完成，等 ChatGPT 最终审核；不进 B6，不启动其他阶段**

---

## 一、执行前 Git 状态（2026-11-09 22:46 核实）

- 分支：`main`；HEAD = 实时远程 main = `9530f69f5720146cf4955ae039ef5234b6571f01`
- 暂存区：空；本地追踪引用 `origin/main` 已同步至 `9530f69`
- 已修改（12 个，C1 + C1 修正 + C2-A + C2-A 修正）：`assets/css/main.css`、`assets/js/config.js`、`assets/js/errors.js`、`assets/js/pages-favorites.js`、`assets/js/pages-planner.js`、`assets/js/services/planner-service.js`、`assets/js/ui.js`、`index.html`、`sw.js`、`tests/e2e/smoke-http.mjs`、`tests/e2e/smoke.mjs`、`tests/unit/planner.test.mjs`
- 未跟踪（9 个）：`docs/phase-c-product-roadmap-audit-2026-11.md`（C 审计报告，保护、未改动）、`docs/phase-c1-planner-integrity-report-2026-11.md`、`docs/phase-c2a-multi-destination-report-2026-11.md`、`tests/e2e/c1-accept.mjs`、`tests/e2e/c2a-accept.mjs`、`tests/e2e/c2a-invalid-evidence.mjs`、`tests/unit/planner-invalid-dest.test.mjs`、`tests/unit/planner-multi-pin.test.mjs`、`tests/unit/planner-theme-filter.test.mjs`
- 版本：`20261109a`（config.js 1 处、sw.js 2 处、index.html 19 处，grep 复核一致）；线上 `20261105f`
- `git diff --stat`（C2-A 修正后）：484 插入 / 50 删除

## 二、设计方案

C2-B 不扩充内容、不开发大型功能，只解决 C 审计遗留的五类问题。五项的共同原则：**行为变更只做任务书明确要求的那一处，算法与权重不因测试而改；每一处行为变更都更新对应的旧断言并在注释中标注原因；新断言只断言真实行为，不凑数。**

| 编号 | 问题 | 方案 | 影响面 |
|---|---|---|---|
| C2-B-1 | 规划生成缺路线合理性约束（海滨 3 天 1114km 警告转移） | 生成阶段：警告级转移且单点能住满天数时改为单点连住，返回 routeNote 说明；其余保留原行程，靠 B4 提示说明 | planner-service.js、pages-planner.js |
| C2-B-2 | 推荐空结果无解释（M1 空 13、M3 空 8，静默隐藏） | 空层不再隐藏，显示轻量说明文案；算法与权重不变 | pages-detail.js、main.css、b5-accept.mjs、related.mjs |
| C2-B-3 | 「知道了」只在会话内有效（刷新失效） | 版本化独立键 `cta.geoDismissed.v1`，复合键 = 行程签名 + 提示键，持久化到 localStorage | pages-planner.js |
| C2-B-4 | 首页无 H1 与定位 | 轮播内部顶部加真实 H1 + 一句定位，pointer-events:none 不拦截点击 | pages-home.js、main.css |
| C2-B-5 | 冒烟测试过期断言与浏览器环境缺口 | 两套冒烟重写为测真实仓库、真实 HTTP；Chromium 改用 Playwright 自带构建 | smoke-http.mjs、smoke.mjs |

## 三、每问题根因

### C2-B-1：规划生成缺路线合理性约束

根因：`planTrip` 的贪心分配只看主题/季节分数与 max 天数，不看地理距离；`orderByGeography` 的最近邻链只在已选序列内排序，不改变"选哪几个目的地"。海滨 3 天的池只有 3 个目的地（鼓浪屿 max2、亚龙湾 max3、青岛 max1），任意两地 ≥1114km，贪心必然产生警告级转移；B4 只在生成后提示，用户是"先得到一条明显不合理的路线，再收到警告"。

### C2-B-2：推荐空结果无解释

根因：`pages-detail.js` 对空层直接 `return` 不渲染，`#rec-section` 随之隐藏。用户无法区分"无匹配"与"系统故障"。推荐算法与权重本身无明确缺陷（M1 空 13 是数据密度问题，见 §六），故算法未改。

### C2-B-3：「知道了」只在会话内有效

根因：`dismissedGeo` 为内存 Set，刷新即失效；且旧键仅为 issue.key（如 `adj:0:1`），只按天序号区分，不同路线同序号会误伤。

### C2-B-4：首页无 H1 与定位

根因：首页轮播标题是 span（`.car-title`），全站无 `<h1>`；轮播 `.car` 为 100vh 全屏，H1 不能放在轮播下方的 band（首屏不可见），必须放轮播内部顶部——底部 96px 是标题、右下是控制按钮、左下是圆点，顶部是图片天空区，不遮挡主体。

### C2-B-5：冒烟测试过期断言与浏览器环境缺口

根因（实测 2026-11-09）：夹具 `/tmp/cta-e2e-site` 已不存在，旧版两套冒烟根本无法运行；旧断言 `waitForSelector('.topbar')` 等待可见顶栏，而沉浸式首页按设计隐藏顶栏（main.css:354 `body.home-hero.topbar{display:none}`）；旧版还含夹具专属断言（天气降级——产品已按配置关闭天气；破图降级——夹具删图验证），不属当前产品行为。Chromium 方面：`/opt/meta-chromium/chrome`（Muse Browser 157）因 Hatch WebGL domain policy 无法启动（见 §十五）。

## 四、修改文件清单及实际改动

### C2-B 新增修改的文件（相对 C2-A 修正后状态）

| 文件 | 实际改动 |
|---|---|
| `assets/js/services/planner-service.js` | C2-B-1：贪心分配后加单点连住替代规则（§五）；返回对象新增 `routeNote` 字段（无替代时 `null`）；其余逻辑未动 |
| `assets/js/pages-planner.js` | C2-B-1：renderPlan 在 shortfall 段后渲染 routeNote 说明；C2-B-3：`cta.geoDismissed.v1` 持久化（load/save、复合键、try/catch 降级），renderPlan 过滤改用复合键 |
| `assets/js/pages-detail.js` | C2-B-2：三层空状态各加 EMPTY_NOTE，空层改为显示模块并在 `.card-grid` 内渲染 `<p class="rec-empty">` 说明，计入 shown |
| `assets/js/pages-home.js` | C2-B-4：`<section class="car">` 内首子元素插入 `<div class="home-h1"><h1>中国旅行图鉴</h1><p>…定位句…</p></div>` |
| `assets/css/main.css` | C2-B-2：新增 `.rec-empty` 轻量样式（muted 小字、无背景无边框）；C2-B-4：新增 `.home-h1` 样式（absolute、top:22px、left/right:32px、z-index:2、白色文字+阴影、pointer-events:none；≤768px 时 top:16px、左右 16px、字号略小） |
| `assets/js/config.js` | 版本 `20261109a` → `20261109b`（1 处） |
| `sw.js` | 版本 `20261109a` → `20261109b`（VERSION 与 AV，共 2 处） |
| `index.html` | 版本 `20261109a` → `20261109b`（19 处 `?v=`） |
| `tests/e2e/smoke-http.mjs` | 重写：测真实仓库、真实 HTTP（Firefox），24 项（§九） |
| `tests/e2e/smoke.mjs` | 重写：测真实仓库、真实 HTTP（Chromium，默认 Playwright 自带构建，不传 executablePath；`CTA_CHROME` 可覆盖；启动失败打印 `SMOKE ENV BLOCKED` 并 exit 2，与断言失败 exit 1 区分），24 项（§九） |
| `tests/e2e/b5-accept.mjs` | 断言更新（任务书授权的行为变更，已注释标注 C2-B-2）：recState 增加 `empty` 字段；第 6 项由「亚龙湾 M1 隐藏不凑数」改为「亚龙湾 M1 显示空层说明而不凑数」（shown && 0 卡 && empty 含「300 公里内」） |
| `tests/e2e/related.mjs` | 断言更新（同上）：头注释与末项改为校验 M1 显示空层说明（未 hidden、有 `.rec-empty`、0 卡、M2 仍 2 张） |
| `tests/unit/planner-generation-geo.test.mjs` | 断言更新（任务书授权的行为变更，已注释标注 C2-B-1）：第 9 项「仅 2 个远点」原期望"两个都用"，改为单点连住（亚龙湾×2、routeNote.kind=single-stay、avoidedKm=3440）；行程仍正常生成 2 天的核心性质不变 |

### C2-B 新增的文件

| 文件 | 内容 |
|---|---|
| `tests/unit/planner-route-quality.test.mjs` | C2-B-1 单测 13 项（§十） |
| `tests/unit/recommendations-empty.test.mjs` | C2-B-2 单测 7 项（§六、§十） |
| `tests/e2e/c2b-accept.mjs` | C2-B 浏览器验收 38 项（§十二） |
| `docs/phase-c2b-experience-and-route-quality-report-2026-11.md` | 本报告 |

### 未动的文件（C2-B 期间）

目的地正式数据（`data/destinations-index.json` 及分片）、图片、版权信息、`data/provinces.json`、`data/themes.json`、`data/heroes.json`、`data/news.json` 均未动；`planner-geo.js`、`recommendations.js`、`store.js`、`router.js` 未动；C 审计报告 `docs/phase-c-product-roadmap-audit-2026-11.md` 未动。

## 五、路线算法变化与参数依据

### 5.1 数据依据（2026-11-09 用真实模块实算，脚本 `/tmp/c2b1-analysis.mjs`）

| 场景 | 当前行程（传 geoApi） | 总距 / 最大段 | 备注 |
|---|---|---|---|
| 海滨 3 天 | 鼓浪屿>鼓浪屿>亚龙湾 | 1114km / 1114（warn） | 唯一警告级问题案例 |
| 草原沙漠 3 天 | 呼伦贝尔×3 | 0km | 本就无跳转 |
| 历史+春季 4 天 | 西湖>西湖>苏州>外滩 | 212km（段 0/129/83），无提示 | 已验收 |
| 摄影+秋季 3 天 | 西湖>西湖>乌镇 | 65km | 已验收 |
| 摄影+秋季 5 天 | 西湖>西湖>乌镇>苏州>黄山 | 401km，最大段 270 | 已验收 |
| 冬季 3 天 | 广州塔>亚龙湾>亚龙湾 | 665km（info 级） | 冬季两两距离最小即 665km（广州塔↔亚龙湾），任何双目的地冬季行程必 ≥665km |
| 自然 3 天 | 成都熊猫>九寨沟>九寨沟 | 281km，无提示 | |
| 亲子+秋季 4 天 | 西湖>西湖>乌镇>苏州 | 131km | |
| 雪 3 天 / 海滨+夏季 / 山岳+冬季 | NO_MATCH_THEME / NO_MATCH_COMBO / NO_MATCH_COMBO | — | 硬约束不变 |

两两距离：鼓浪屿↔亚龙湾 1114km、鼓浪屿↔青岛 1309km、亚龙湾↔青岛 2244km（海滨任意两地 ≥1114km）；呼伦贝尔↔沙坡头 1829km。

### 5.2 被否决的方案：最佳锚点纯距离最小化

实算表明它会把已验收的好行程全部换成单点连住——摄影+秋季 3 天→黄山×3、5 天→黄山×3>宏村>篁岭（99km）、历史+春季→大理×2>丽江×2（131km）、自然 3 天→黄山×3——牺牲多样性且破坏 C1 验收期望。**否决。**

### 5.3 最终规则（已写入 planner-service.js 代码注释）

贪心分配后，若**无 pinned**、有 geoApi（haversineKm/coordOf 可用）、已选序列最大相邻段 > **warnKm**（取 `geoApi.GEO.adjacent.warn`，缺失时回退 800km——复用 B4 现有阈值，**不新造**），且池中有单个目的地 max ≥ 所需天数，则把 chosen 整体替换为该单目的地连住（取 ordered 池序中第一个满足者），并返回 `routeNote = {kind:'single-stay', destId, destName, avoidedKm: Math.round(maxLeg)}`；否则保留原行程（由 B4 提示说明，符合"无法优化须解释"）。pinned 存在时不触发（用户指定路线优先，长距离由既有提示说明）；无 geoApi 时保持旧行为。

### 5.4 阈值对照表

| 参数 | 原值（B4） | 新值（C2-B-1） | 依据 |
|---|---|---|---|
| adjacent.warn（触发单点替代的阈值） | 800km | 800km（复用，未改） | B4 已有标准；海滨 1114km 为唯一警告级案例，冬季 665km 为 info 级不触发，分界干净 |
| adjacent.info / severe | 300 / 1500km | 未改 | 仅作提示分级，不参与替代判定 |
| sameDay / detour / reorder 阈值 | 见 planner-geo.js | 未改 | 与 C2-B-1 无关 |

### 5.5 效果

仅海滨 3 天改变（→亚龙湾×3，0km，avoidedKm=1114）；其余已验收行程全不变；冬季 665km 为 info 级不触发；pinned 路线不触发。页面渲染（pages-planner.js renderPlan，shortfall 段后）：routeNote 为 single-stay 时输出 muted 说明：「符合条件的多个目的地之间相距较远（相邻转移约 X 公里），本次行程安排在「名」连续游玩，避免中途长距离转移。如需游览多个目的地，可减少天数或调整主题、季节筛选。」

### 5.6 边界测试修正记录（均为测试错、非代码错）

- C2-B-1-8（无 geoApi 海滨 3 天）：实测为鼓浪屿×2>青岛（纯名称序 鼓<青<亚、无 NN 链），已直跑核实并改预期+注释。
- C2-B-1-9（pinned 鼓浪屿＋海滨 3 天）：实测第三天为青岛（pinned 抽走后池按名称序青岛在前、NN 链从青岛出发、贪心取青岛，1309km 由 B4 提示说明），已改预期+注释，routeNote 仍断言 null。
- 另：c2b-accept 套件的 genPlan 曾因"同 hash 跳转不重建文档、表单主题选择残留"导致 G3/M5 失败（冬季 3 天实测为亚龙湾×3——实际跑的是 coastal+冬季）；已修复为强制刷新并显式复位两个下拉框，复跑 38/38（§十二）。教训：同 hash 的 `page.goto` 不重建文档，预置/复位表单状态须 reload 或显式复位。

## 六、推荐空状态设计及 42 目的地检查结果

### 6.1 设计

三层各有 EMPTY_NOTE，空层改为显示模块并在 `.card-grid` 内渲染 `<p class="rec-empty">` 说明，计入 shown，`#rec-section` 与导航按钮随之显示。算法与权重未改（无明确缺陷），不放宽 300km 规则、不凑数。

| 层 | 文案 |
|---|---|
| M1 附近 | 「附近 300 公里内暂无其他已收录的目的地，因此没有附近推荐。」 |
| M2 相似 | 「暂无与这里体验相似的目的地（共同主题与同类型均未达到推荐分数）。」 |
| M3 延伸 | 「暂无符合延伸探索规则的结果：没有同一地区或同一主题的目的地达到推荐分数。」 |

CSS `.rec-empty` 轻量（muted 小字、无背景无边框）。

### 6.2 42 目的地全查（真实索引 + getRecommendations，单测 7/7）

- **M1 空 13/42**：鼓浪屿、莫高窟、广州塔、亚龙湾、哈尔滨中央大街、长白山天池、沈阳故宫、呼伦贝尔大草原（莫日格勒河）、沙坡头、布达拉宫、喀纳斯湖、喀什古城、元阳梯田。每个空者最近邻实测 >300km，规则未放宽。
- **M2 空 0/42**。
- **M3 空 8/42**：故宫博物院、鼓浪屿、亚龙湾、龙门石窟、沈阳故宫、秦始皇帝陵博物院、外滩、布达拉宫。
- 三层全空 0；三层无重复、不含自身；M1 有结果者 ≤300km、升序、≤4 张。
- 与 B5 基线完全一致（数据密度本身未变，只是空层从静默隐藏改为显示说明）。

## 七、「知道了」持久化机制

- 版本化独立键 **`cta.geoDismissed.v1`**（不污染 `cta.store.v1`）。
- 持久化键 = `planSignature(plan) + '|' + issue.key`（签名是目的地 ID 序列、不含日期——同路线再生成仍有效、改日期不失效、换路线不误伤新提示）。实测写入值示例：`["canton-tower,yalong-bay,yalong-bay|adj:0:1"]`。
- `loadDismissedGeo()` 初始化时读（try/catch、非字符串过滤、损坏/不可用时降级为空 Set 即会话内行为）；`saveDismissedGeo()` 在 dismiss-geo 点击时写回（try/catch）；renderPlan 过滤改用复合键。
- 无时间过期（用户清浏览器数据后可重现）；规则/键格式实质变化时换 v2 键、旧记录自然失效。
- **声明：重排建议的「暂不调整」（reorderHiddenSig）仍为会话内**（任务书未要求，本轮未改）。
- B4 套件案例 7（同行程内点「知道了」提示消失、行程不变）不受影响（同路线同签名）；B4 44 项全过（§十一）。

## 八、首页 H1 与定位文案

- `<div class="home-h1"><h1>中国旅行图鉴</h1><p>发现中国值得探索的目的地，获取旅行灵感，比较目的地，规划自己的旅行路线。</p></div>`，位于轮播 `<section class="car">` 内首子元素。
- 定位句覆盖任务书四点：发现目的地 / 灵感 / 比较 / 规划路线。
- 样式：absolute、top:22px、left/right:32px、z-index:2、白色文字+阴影、**pointer-events:none 不拦截幻灯片点击**；≤768px 时 top:16px、左右 16px、字号略小。
- 全页仅一个 H1（1440/390 均断言恰好 1 个）；H1 不遮挡轮播标题与控制按钮（边界框断言：H1 底 < 标题顶 且 < 控制按钮顶）；轮播下一张仍可点击切换（实测 稻城亚丁→洪崖洞）。

## 九、冒烟修复情况

- 旧版两套冒烟针对的夹具 `/tmp/cta-e2e-site` 已不存在，根本无法运行；旧断言等一个按设计隐藏的顶栏；旧版还含夹具专属断言（天气降级、破图降级），不属当前产品行为，**已删除**，理由见 §三。
- 重写后两套均测**真实仓库**、真实 HTTP（服务从仓库根目录 `python3 -m http.server 8124`，`SMOKE_BASE` 可覆盖），各 24 项：首页恰好一个 H1 且为「中国旅行图鉴」、定位文案、5 张幻灯片、控制按钮+5 圆点、顶栏按设计隐藏、精选 ≥3、发现页「共 42 个目的地」+关键词空状态/命中 1 条+四川省含九寨沟、详情页 h2+三模块、亚龙湾 M1 空层说明、收藏页、版权页（非「页面未找到」）、规划器 nature 3 天生成、5 个核心静态资源 200、375px 五路由无溢出、全程无页面错误。
- 实跑：**smoke-http 24/24 PASS（Firefox）、smoke 24/24 PASS（Chromium）**，日志 `~/workspace/cta_audit/rel-tests/c2b-smoke-http.log`、`c2b-smoke.log`；版本递增后复跑亦 24/24（`c2b-smoke-http-postbump.log`、`c2b-smoke-postbump.log`）。

## 十、单元统计

- 全套：**146/146 通过，0 失败，0 跳过**（`node --test tests/unit/*.test.mjs`，日志 `c2b-unit.log`；换版后复跑亦 146/146）。
- 构成：既有 126（C2-A 修正后）+ 新增 7（recommendations-empty）+ 新增 13（planner-route-quality）= 146。
- 新增单测：
  - `tests/unit/recommendations-empty.test.mjs`：7/7（42 目的地全查，§六）。
  - `tests/unit/planner-route-quality.test.mjs`：13/13（C2-B-1-1…13：海滨→亚龙湾×3+routeNote(avoidedKm=1114)；冬季/摄影/草原沙漠行程不变；无 geoApi 海滨 3 天为鼓浪屿×2>青岛；pinned 鼓浪屿+海滨 3 天第三天为青岛、routeNote null；多 pinned 顺序不变；雪 NO_MATCH_THEME、海滨+夏季 NO_MATCH_COMBO；无筛选 5 天最大段 ≤800 且 routeNote null；亚龙湾连住 3 天=max 不突破、草原沙漠+冬季 NO_MATCH_COMBO）。
- 回归中发现并处理 1 项失败：B4-1 套件 `planner-generation-geo.test.mjs` 第 9 项（仅 2 个远点）。根因是旧断言与 C2-B-1 新规则冲突（见 §四断言更新表）：夹具哈尔滨+亚龙湾相距 3440km，亚龙湾 max=3 可单点住满 2 天，新规则改为单点连住；原期望"两个都用"已废止，断言已更新为亚龙湾×2 + routeNote.kind=single-stay + avoidedKm=3440，行程仍正常生成 2 天。**这是任务书授权的行为变更，不是凑数。**修正后该套件 13/13，全套 146/146。

## 十一、全量回归通过 / 失败 / 跳过分列

回归脚本 `/tmp/c2b-regress.sh`（服务 8130 供主套件、8125 供 planner-edit、8124 供冒烟，均从仓库根目录启动；跑完已关闭）。**E2E 套件无跳过机制，跳过 0 须说明来源：各套件要么全跑、要么 FATAL 退出，本轮无 FATAL。**单元以 `node --test` 报告为准。

| 套件 | 通过 | 失败 | 跳过 | 备注 |
|---|---|---|---|---|
| 单元全套 | 146 | 0 | 0 | 含新增 20 项；B4-1 第 9 项断言已按 §十更新 |
| c1-accept | 50 | 0 | 0 | |
| c2a-accept | 59 | 0 | 0 | |
| c2a-invalid-evidence | 27 | 0 | 0 | 独立计数（沿用 C2-A 惯例，不计入下行总和） |
| cta22-accept | 42 | 0 | 0 | |
| b1-accept | 19 | 0 | 0 | OK 行数；0 FAIL |
| b2-accept | 24 | 0 | 0 | OK 行数；0 FAIL |
| b3-accept | 28 | 0 | 0 | OK 行数；0 FAIL；见下方 b3 计数更正 |
| b4-accept | 44 | 0 | 0 | OK 行数；0 FAIL |
| b4-1-accept | 44 | 0 | 0 | OK 行数；0 FAIL |
| b5-accept | 72 | 0 | 0 | 含 C2-B-2 更新后的 M1 空层断言 |
| related | 7 | 0 | 0 | 含 C2-B-2 更新后的 M1 空层断言 |
| planner-edit | 11 | 0 | 0 | |
| smoke-http | 24 | 0 | 0 | Firefox，真实仓库 |
| smoke | 24 | 0 | 0 | Chromium，真实仓库 |
| c2b-accept | 38 | 0 | 0 | 新套件，§十二 |
| **合计（不含证据专项）** | **632** | **0** | **0** | |
| 证据专项（独立） | 27 | 0 | 0 | |

- B 系列套件无失败计数器（exit 0 只说明未崩），判定依据为日志中 FAIL 标记数：本轮 14 份日志 FAIL 标记共 0 处；信息性证据行数值均符合预期（§十一附注）。
- **b3 计数更正**：C2-A 报告记 b3 为 24，但 C2-A 两轮的 b3 日志（`c2a-b3.log`、`c2afix-b3.log`）复核均为 28 个 OK 行、0 FAIL——C2-A 报告数少了 4，C2-A 真实总数应为 **526**（不是 522）。C2-B 本轮 b3 为 28，与 C2-A 两轮实际日志一致，无变化。本轮总和 632 = C2-A 更正后 526 + 新增单元 20 + 新增 E2E 86（smoke-http 24 + smoke 24 + c2b-accept 38）。
- 换版后复验（20261109b）：单元 146/146、c2b-accept 38/38、smoke-http 24/24、smoke 24/24，0 FAIL。

## 十二、1440 / 390 验收

新套件 `tests/e2e/c2b-accept.mjs`（Firefox、服务 8130、1440+390），**38/38 通过**（日志 `c2b-accept.log`；换版后复跑亦 38/38，`c2b-accept-postbump.log`）。

| 组 | 项 | 内容 |
|---|---|---|
| H1（1440） | H1-1…H1-7 | 恰好 1 个 H1、文本「中国旅行图鉴」、定位文案可见、H1 真实可见、H1 不遮挡轮播标题与控制按钮、轮播下一张可切换、1440 无横向溢出 |
| 推荐空状态（1440） | R1…R6 | 西湖 M1 有结果且首张乌镇无空说明；亚龙湾 M1 空层说明 0 卡、M2 仍 2 张；故宫 M3 空层说明 0 卡；布达拉宫 M1+M3 双空说明、M2 有结果；西湖页三层无重复、不含自身 |
| 知道了持久化（1440） | D1…D7 | 冬季 3 天有 1 条地理提示；点知道了后提示消失、行程不变；关闭记录写入 `cta.geoDismissed.v1`；刷新后仍消失；跳转他页返回仍消失；不同路线的新提示不受旧关闭影响；清除关闭记录后冬季提示重新出现 |
| 路线合理性（1440） | G1…G8 | 海滨 3 天→亚龙湾×3 + 单点连住说明、无警告提示；冬季 3 天不变（广州塔>亚龙湾×2）且有提示级说明；摄影+秋季 3 天不变；草原沙漠 3 天不变；指定鼓浪屿时首日仍为鼓浪屿、无单点替代说明；1440 无横向溢出 |
| 单日编辑（1440） | E1…E3 | 摄影+秋季 5 天生成；第 3 天上移后顺序改变且保存；刷新恢复上移结果 |
| 移动端（390） | M1…M6 | 恰好 1 个 H1；H1 不遮挡轮播标题与控制按钮；亚龙湾 M1 空层说明显示；海滨 3 天亚龙湾单点连住；知道了刷新后仍消失；390 无横向溢出 |

## 十三、控制台错误与溢出

- 全量回归 14 份日志：控制台/页面错误 0 处（B 系列各日志尾「控制台错误（无）」；c2b-accept 内置断言「全程零控制台/页面错误」通过；smoke 两套各含全程无页面错误断言）。
- 横向溢出：1440/390/375px/360px/1280px 各路由均为 0px（c2b-accept H1-7/G8/M6、smoke 375px 五路由、B 系列各视口溢出检查）。

## 十四、截图路径

截图存 `~/workspace/cta_audit/shots/`，已目视确认：

| 文件 | 内容 | 确认 |
|---|---|---|
| `c2b-home-h1-1440.png` | 首页 1440：H1「中国旅行图鉴」+ 定位句在轮播顶部天空区 | 清晰可读，未挡标题、按钮、图片主体 |
| `c2b-home-h1-390.png` | 首页 390：H1 + 定位句在轮播顶部 | 清晰可读，未挡标题、按钮；底部导航可见 |
| `c2b-coastal-single-1440.png` | 海滨 3 天：行程草案标题 + 单点连住说明 + 三天均为亚龙湾 | 说明文案与三天亚龙湾完整显示 |
| `c2b-rec-empty-1440.png` | 布达拉宫推荐区：M1 空层说明 + M2 3 张卡（M3 空层说明在折叠下方，R5 断言已程序验证） | M1 空说明显示，M2 卡片正常 |

## 十五、未解决问题及环境限制

- **K80 真机验收**：未执行（REDMI K80 在线但无浏览器控制/截图能力）。
- **屏幕阅读器人工走查**：未执行。
- **真实旧客户端 SW 升级的直接观测**：未执行（历次验收均用全新浏览器上下文，不等于旧客户端升级已观测；版本已递增至 20261109b，但未部署，线上仍为 20261105f）。
- **Chromium 环境证据**：`/opt/meta-chromium/chrome`（Muse Browser 157）无法启动——二进制直接运行报 `Hatch WebGL domain policy is required for browser startup`（chrome_main_delegate.cc:1283）；三组启动参数（默认、`--disable-features=LocalNetworkAccessChecks`、`--disable-features=BlockInsecurePrivateNetworkRequests`）均在 launch 阶段失败（2026-11-09 实测）。Playwright 自带 Chromium `~/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome` 可启动（`chromium.launch()` 不传 executablePath 即自动解析，实测 HTTP 200 加载本站）。smoke.mjs 因此默认用 Playwright 自带构建。
- **Firefox**：访问 github.io 报 SEC_ERROR_UNKNOWN_ISSUER，浏览器上下文须开 `ignoreHTTPSErrors: true`；无 CDP、无 `Touch` 构造器。
- **其他遗留（与 C2-B 无关，未动）**：M1 对 13 个偏远目的地为空、M3 对 8 个为空（数据密度本身未变，C2-B-2 起改为显示说明）；无交通时间数据；news.json 需人工持续更新（首条 2026-12-16 到期）；移动竖屏下亚丁湖面偏底；旧 `_relatedFor` 保留未删（待总设计师定夺）；离线滚动懒加载重测；focus Batch 2–4；天气生产接入（未授权）；heroes 回退路径失败注入测试；图片 404 真实降级未验证。
- **B6（数据扩充至 60+ 条）未获授权、未开始。**

## 十六、最终 Git 状态

- HEAD = `9530f69`（与远程 main 一致，未变）；分支 `main`；暂存区空。
- 已修改（17 个）：`assets/css/main.css`、`assets/js/config.js`、`assets/js/errors.js`、`assets/js/pages-detail.js`、`assets/js/pages-favorites.js`、`assets/js/pages-home.js`、`assets/js/pages-planner.js`、`assets/js/services/planner-service.js`、`assets/js/ui.js`、`index.html`、`sw.js`、`tests/e2e/b5-accept.mjs`、`tests/e2e/related.mjs`、`tests/e2e/smoke-http.mjs`、`tests/e2e/smoke.mjs`、`tests/unit/planner-generation-geo.test.mjs`、`tests/unit/planner.test.mjs`。
- 未跟踪（13 个）：`docs/phase-c-product-roadmap-audit-2026-11.md`、`docs/phase-c1-planner-integrity-report-2026-11.md`、`docs/phase-c2a-multi-destination-report-2026-11.md`、**`docs/phase-c2b-experience-and-route-quality-report-2026-11.md`（本报告）**、`tests/e2e/c1-accept.mjs`、`tests/e2e/c2a-accept.mjs`、`tests/e2e/c2a-invalid-evidence.mjs`、`tests/e2e/c2b-accept.mjs`、`tests/unit/planner-invalid-dest.test.mjs`、`tests/unit/planner-multi-pin.test.mjs`、`tests/unit/planner-route-quality.test.mjs`、`tests/unit/planner-theme-filter.test.mjs`、`tests/unit/recommendations-empty.test.mjs`。
- `git diff --stat`（C1 + C1 修正 + C2-A + C2-A 修正 + C2-B 累计）：736 插入 / 224 删除（C2-A 修正后为 484/50；C2-B 新增 252 插入 / 174 删除，含 smoke 两套重写与 c2b-accept 新套件）。

## 十七、版本同步

| 文件 | 位置 | 旧版 | 新版 |
|---|---|---|---|
| `assets/js/config.js` | `assetV`（1 处） | 20261109a | **20261109b** |
| `sw.js` | `VERSION`（`cta-v1-<版本>`）、`AV`（2 处） | 20261109a | **20261109b** |
| `index.html` | 全部 `?v=`（19 处） | 20261109a | **20261109b** |

- grep 复核：旧版 `20261109a` 残留 0 处；新版 `20261109b` 共 22 处（1+2+19），三文件一致。
- `data/meta.json` 的 dataVersion（2026-11-05）是数据版本，不随代码改动递增，未动。
- 换版后复验：单元 146/146、c2b-accept 38/38、smoke-http 24/24、smoke 24/24，0 FAIL。

## 十八、是否存在意外修改

- **无。** C2-B 期间的修改全部在 §四清单内；C1/C2-A 的 12 改 + 9 新增与执行前核实一致，未被改动（`docs/phase-c-product-roadmap-audit-2026-11.md` 等三份报告未动）；未动目的地数据、图片、版权、`planner-geo.js`、`recommendations.js`、`store.js`、`router.js`。
- 未提交、未推送、未部署；线上仍为 `20261105f`；未启动 B6；未建云资源、未引入线上密钥；无破坏性操作（无 `git reset --hard`、`git clean`、无 checkout 清理）。
- 唯一超出原任务书字面范围的改动是 §十的 B4-1 第 9 项断言更新——它是 C2-B-1 新规则的直接后果（旧期望与新规则冲突），已在 §四、§五、§十处标注依据与实际行为，不属于意外修改。
