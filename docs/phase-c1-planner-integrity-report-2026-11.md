# C1 规划链路完整性修复报告（2026-11-07）

> 基线：`9530f69f5720146cf4955ae039ef5234b6571f01`，线上版本 `20261105f`，正式目的地 42 个。
> 本轮：C 阶段第一阶段，修复三个 P0 问题（加入规划断链、零匹配主题静默回退、无效表单字段）。
> 线上：https://lucaskevinsd-glitch.github.io/china-travel-atlas/
> 本轮只完成 C1，不进入 C2；不提交、不推送、不部署。完成后停止，等待 ChatGPT 审核。

## 一、执行前检查

- 分支：`main`；HEAD：`9530f69f5720146cf4955ae039ef5234b6571f01`，与任务书指定基线一致。
- 工作区（执行前）：1 个未跟踪文件 `docs/phase-c-product-roadmap-audit-2026-11.md`（上一轮 C 阶段审计报告，待审核）。**本轮未修改、未提交、未删除该文件，原样保留。**
- 暂存区：空。
- 版本号规则（已核实）：静态资源版本三处同步——`assets/js/config.js` 的 `assetV`、`sw.js` 的 `VERSION` 与 `AV`、`index.html` 内 19 处 `?v=`；`data/meta.json` 的 `dataVersion` 是数据版本，本轮未改数据，不动。
- 测试命令（已核实）：单元 `node --test tests/unit/*.test.mjs`；E2E 用 Playwright Firefox（`tests/e2e/`，本地服务 8130/8125 须从仓库根目录启动；托管 Chromium 因 Hatch WebGL domain policy 无法启动）。

## 二、修改前真实问题及代码证据

### C1-1：详情页「加入规划」没有真正传递目的地

- 详情页生成链接（`assets/js/pages-detail.js:54`）：`'<a class="btn" href="#/planner?dest=' + encodeURIComponent(d.id) + '">加入规划</a>'`。
- 路由已解析查询串（`assets/js/router.js` 的 `parseHash()` 用 `URLSearchParams` 解析 `?` 后内容，`planner` 路由把 `params` 传给页面）：`CTA.pages.planner(main, params)`。
- **但规划器页面完全忽略 `params`**：`assets/js/pages-planner.js` 的提交逻辑只从表单字段组装 input（出发日期/天数/人数/预算/主题/季节），不含 `pinned`；页面上没有任何「已指定目的地」的显示。用户点击后落到通用规划器，目的地是否出现在计划里全凭默认排序巧合（无偏好 3 天默认生成西湖>西湖>乌镇，与是否点击无关）。
- `planTrip` 的 `input.pinned` 能力（B4.1 已实现：按序置前、不参与重排、贪心分配时预留天数）从未被页面调用。

### C1-2：零匹配主题静默生成默认行程

- 旧规则（`assets/js/services/planner-service.js` 的 `scoreDestination`）：主题 +10、季节 +6、省份 +3，**全是软加分**；候选池恒为全部 42 个目的地，按分数排序后贪心分配。
- `data/themes.json` 包含 `snow`（标签「冰雪」），但正式数据中没有任何目的地拥有 `snow` 标签（主题频次重算：snow 0）。
- 选择雪主题时，所有目的地主题分均为 0，计划与无偏好完全相同（Node 重算：雪 3 天 = 无偏好 3 天 = 西湖>西湖>乌镇），页面无任何提示。
- 同类问题不限于 snow：主题×季节交集重算（真实数据）显示，6 个非 snow 组合同样无候选——山岳+冬季（主题共 7）、海岛海岸+夏季（共 3）、古镇古城+夏季（共 8）、古镇古城+冬季（共 8）、徒步+冬季（共 6）、草原沙漠+冬季（共 2）。旧逻辑下这些组合都会静默产出与所选条件不符的计划。

### C1-3：出发地、人数、预算字段没有实际作用

- 表单字段（`assets/js/pages-planner.js`）：`#p-from`（出发地）、`#p-people`（人数）、`#p-budget`（预算档位）。
- 打分只用主题/季节/省份；`input.province` 从未被赋值（`#p-from` 是自由文本，只存为草案的 `from` 展示字段），+3 分在 UI 流程中永不触发；`people` 与 `budgetTier` 只存入计划对象，不参与目的地选择。
- 计划对象返回 `people`/`budgetTier` 字段，草案保存时另存 `from` 字段——三处无用数据传递。

## 三、修改文件清单

| 文件 | 改动目的 |
|---|---|
| `assets/js/services/planner-service.js` | C1-2：主题/季节改为候选池硬约束（只筛非 pinned 候选），零匹配返回 `NO_MATCH_THEME` / `NO_MATCH_COMBO` 并附计数；C1-3：返回对象删除 `people` / `budgetTier`；更新过期注释 |
| `assets/js/pages-planner.js` | C1-1：解析 `params.dest`，校验后转为 pinned，显示「已指定目的地」横幅与取消指定；无效 ID 明确报错；提交时传入 `input.pinned`；C1-2：零匹配面板（具体原因 + 用户确认的放宽按钮）；C1-3：删除三字段、`currentFrom`、`from` 保存与相关文案 |
| `assets/js/errors.js` | 新增错误码 `NO_MATCH_THEME` / `NO_MATCH_COMBO` / `INVALID_DEST`（遵循「页面层只认错误码」约定） |
| `assets/js/config.js` | 版本 `20261105f` → `20261107a`（assetV） |
| `sw.js` | 版本同步 `20261107a`（VERSION 与 AV） |
| `index.html` | 19 处 `?v=` 同步 `20261107a` |
| `tests/unit/planner-theme-filter.test.mjs` | 新增：10 项（C1-2 硬约束 + C1-1 pinned 绕过） |
| `tests/e2e/c1-accept.mjs` | 新增：31 项浏览器验收（A/B/C 三组 + 1440/390） |
| `tests/unit/planner.test.mjs` | 更新 1 项：「人数与预算不改变日期结构」改为断言已移除字段不再进入计划对象 |
| `tests/e2e/smoke.mjs`、`tests/e2e/smoke-http.mjs` | 各删 1 行：删除已不存在的 `#p-from` 填充（见 §八） |
| `docs/phase-c1-planner-integrity-report-2026-11.md` | 本报告（新增，未提交） |

未改动：`pages-detail.js`（链接本身正确，无需改）、`router.js`（已解析查询串）、`store.js`（草案读写无 schema 校验，旧草案天然兼容）、`planner-geo.js`、`recommendations.js`、首页、发现页、收藏页、全部数据与图片。

## 四、`input.pinned` 的实际传递链路

```
详情页 pages-detail.js:54
  href="#/planner?dest=<id>"
    ↓ 路由 router.js parseHash()：URLSearchParams 解析 → params.dest
    ↓ 规划器 pages-planner.js（数据加载后）：
    │   index.find(d => d.id === params.dest)
    │   ├─ 找到 → pinnedId / pinnedDest → 横幅「已指定目的地：<名>（再次生成时将作为行程首日）」
    │   └─ 未找到 → errorBox('INVALID_DEST') + 具体 ID 说明，不静默忽略
    ↓ 提交 generate()：input.pinned = [pinnedId]（仅有效时）
    ↓ planTrip(index, input, CTA.plannerGeo)：
    │   pinned 从 ranked 抽出 → 置前 → 不参与重排 → 贪心分配时为后续 pinned 预留天数
    │   （B4.1 已有逻辑，本轮复用，未重复实现第二套锁定）
    ↓ 生成行程首日即指定目的地（实测：西湖 3 天 → 西湖>西湖>乌镇；布达拉宫 2 天 → 布达拉宫>杭州西湖）
```

- **持久化**：pin 只来自 URL（单一来源）。刷新页面时 hash 保留，重新解析，不丢失；上移/下移/插入/删除等编辑操作不改 URL，不丢失；再次提交表单时重新读取，不丢失。
- **取消指定**：横幅内「✕ 取消指定」按钮将 hash 置为 `#/planner`，路由重新渲染，pin 清除。
- **不重复凑数**：pinned 仍受 `suggestedDays.max` 约束（西湖 max 2 天：3 天计划中恰 2 天，实测 coastal 主题下为西湖>西湖>鼓浪屿）；超出部分由池内其他目的地填充，不把指定目的地复制到更多日期。
- **无效 ID**：显示 `INVALID_DEST` 错误与具体 ID，表单其余功能照常可用。

## 五、主题和季节零匹配的处理规则

### 业务规则定义（执行前分析结论）

| 条件 | 性质 | 依据 |
|---|---|---|
| 主题（明确选择时） | **硬约束**：候选池必须含该主题 | 任务书 C1-2 要求 2：用户明确选择的主题属于有效约束 |
| 季节（明确选择时） | **硬约束**：候选池必须含该季节 | 任务书 C1-2 要求 4：主题与季节组合无候选时须说明具体原因——若季节只是偏好，组合永不可能为空，该要求无意义 |
| 主题/季节（未选择，「不限」） | 不筛选 | 保持无偏好行为不变 |
| 出发日期、天数 | 硬约束（已有校验） | 不变 |
| 省份 | 评分项（+3），无 UI 输入 | 不变（本轮不引入） |
| pinned 目的地 | **绕过池筛选** | 用户明确指定的单个目的地优先于类别筛选（C1-1 要求 4）；否则「指定西湖 + 雪主题」会自相矛盾 |

### 处理流程（`planTrip` 内，pinned 抽出之后、地理排序之前）

1. 统计 `themeCount`（全候选集中含该主题的数量）、`seasonCount`。
2. 主题已选且 `themeCount === 0` 且无 pinned → 返回 `{ ok:false, error:'NO_MATCH_THEME', theme, season, themeCount:0, seasonCount }`，停止生成。
3. 对非 pinned 候选按主题、季节过滤得 `pool`；`pool` 为空且无 pinned → 返回 `{ ok:false, error:'NO_MATCH_COMBO', theme, season, themeCount, seasonCount }`，停止生成。
4. 其余情况正常生成（过滤后的池内仍按原有分数+地理排序+贪心分配；分数加分保留，池内已统一，不影响结果）。

### 页面表现（`pages-planner.js` 的 `renderNoMatch`）

- `NO_MATCH_THEME`：错误框 + 「主题「冰雪」下暂无已发布目的地。」+ 按钮「清除主题，查看全部目的地」（清除主题下拉后重新生成）。
- `NO_MATCH_COMBO`：错误框 + 「主题「山岳」（共 7 个目的地）中，没有适合「冬季」的目的地。」+ 按钮「仅按主题生成（忽略季节）」（清除季节下拉后重新生成）。
- 放宽**只在用户点击按钮后**执行；不自动放宽，不预生成。
- 受影响的 6 个非 snow 组合（§二）均走同一流程：停止 + 说明原因 + 用户确认放宽。

### 行为保持

- 无筛选、有匹配的主题、有匹配的主题+季节组合：行为与旧版一致（过滤后池内排序与旧版分数排序在池非空时等价；回归测试见 §七）。
- 有 pinned 时：即使主题零匹配也正常生成（行程即用户指定的目的地，不属于「伪装成符合条件」的默认计划）。

## 六、删除的表单字段及旧草案兼容情况

### 删除的字段

| 字段 | 元素 | 清理范围 |
|---|---|---|
| 出发地 | `#p-from` | 表单 label、提交时读取、`currentFrom` 变量、`setPlanDraft` 的 `from` 字段、页脚文案中相关句子 |
| 人数 | `#p-people` | 表单 label、提交时 `input.people` |
| 预算档位 | `#p-budget` | 表单 label、提交时 `input.budgetTier` |

同时清理：`planTrip` 返回对象中的 `people` / `budgetTier`；`planner-service.js` 头部注释中「人数与预算只影响排序权重与提示」过期表述。

### 保留的字段

出发日期（`#p-date`）、天数（`#p-days`）、主题偏好（`#p-theme`）、季节（`#p-season`），均实际参与规划。

### 旧草案兼容

- 草案存储（`store.js`，`cta.store.v1`）对 `planDraft` 不做 schema 校验，读取时只要求 `plan.ok` 与 `itinerary` 为数组；`renderPlan` 不读取 `people` / `budgetTier` / `from`。
- 因此旧草案（含 `from`、`people`、`budgetTier`）**无需迁移，直接可读**：E2E 已验证（播种含三字段的旧草案 → 刷新 → 3 天计划正常渲染，见 §七 C2）。
- 新草案不再写入三字段（E2E 已验证存储内容，见 §七 C3）；旧草案再次编辑保存后自然去掉 `from`（`saveEdited` 已不写该字段），`plan` 内的旧字段随下一次重新生成消失，不主动清理历史草案。

## 七、新增测试及测试结果

### 新增单元测试：`tests/unit/planner-theme-filter.test.mjs`（10 项，全部通过）

| # | 用例 | 结果 |
|---|---|---|
| 1 | 真实索引：snow 主题 → `NO_MATCH_THEME` | 通过 |
| 2 | 真实索引：mountains + 冬季 → `NO_MATCH_COMBO`，themeCount=7 | 通过 |
| 3 | 真实索引：coastal + 夏季 → `NO_MATCH_COMBO`，themeCount=3 | 通过 |
| 4 | 真实索引：photography + 秋季 → 正常生成，全匹配 | 通过 |
| 5 | 真实索引：仅冬季 → 正常生成，全匹配 | 通过 |
| 6 | 夹具：historic + 秋季（夹具无匹配）→ `NO_MATCH_COMBO` | 通过 |
| 7 | 夹具：未知主题 → `NO_MATCH_THEME` | 通过 |
| 8 | pinned 绕过：snow + pinned 西湖 → 首日西湖 | 通过 |
| 9 | pinned 绕过：coastal + pinned 西湖 → 首日西湖 | 通过 |
| 10 | 无筛选行为不变：西湖>西湖>乌镇（与旧版一致） | 通过 |

### 更新的单元测试：`tests/unit/planner.test.mjs`（1 项更新）

- 原「人数与预算不改变日期结构」改为「C1-3：已移除字段不再进入计划对象，且不影响行程」：保留行程不变断言，新增 `'people' in plan === false`、`'budgetTier' in plan === false`。

### 单元测试全套

`node --test tests/unit/*.test.mjs`：**98/98 通过**（原 88 + 新增 10，0 失败）。

### 新增浏览器验收：`tests/e2e/c1-accept.mjs`（31 项，全部通过）

环境：本地服务 8130（仓库根目录启动），Playwright Firefox，1440 与 390 双视口。

**A 组（C1-1，1440）**
- A1：详情页点「加入规划」→ URL 带 `?dest=west-lake-hangzhou`，规划器显示「已指定目的地：杭州西湖」。
- A2：生成 3 天，首日西湖（杭州西湖>杭州西湖>乌镇）。
- A3：coastal 主题下首日仍为西湖（杭州西湖>杭州西湖>鼓浪屿）。
- A4：西湖 3 天中恰 2 天，不重复凑数。
- A5：刷新后横幅仍在，草案首日仍为西湖。
- A6：取消指定后 URL 无 `?dest=`，横幅消失。
- A7：无效 ID（`no-such-dest`）显示明确错误。
- A8：布达拉宫首日（布达拉宫>杭州西湖），通用性验证。

**B 组（C1-2，1440）**
- B1：snow 停止生成（无默认计划），显示明确提示。
- B2：点「清除主题，查看全部目的地」后才生成默认计划（杭州西湖>杭州西湖>乌镇）。
- B3：山岳+冬季说明具体原因（「主题「山岳」（共 7 个目的地）中，没有适合「冬季」的目的地。」），放宽后生成全山岳计划（恩施大峡谷>恩施大峡谷>张家界国家森林公园）。
- B4：摄影+秋季、历史主题均正常生成且全匹配。

**C 组（C1-3，1440）**
- C1：出发地/人数/预算已从界面移除；出发日期/天数/主题/季节保留。
- C2：播种含 `from` / `people` / `budgetTier` 的旧草案 → 刷新 → 3 天计划正常渲染。
- C3：新草案存储中无 `from` / `people` / `budgetTier`。

**390 视口**：加入规划→生成首日西湖；snow 提示正常；自然+秋季正常生成；刷新后 pin 仍在；全程无溢出。

**控制台/页面错误：0。横向溢出：0px。**

**验收结果：31/31 通过。**

## 八、原有回归测试结果

| 套件 | 结果 | 备注 |
|---|---|---|
| 单元测试全套 | 98/98 通过 | 原 88 + 新增 10 |
| cta22 | 42 通过，0 失败 | 含 `#/planner?dest=huangshan` 加载用例（只断言加载，不断言 pin 生效，本轮未改动该用例） |
| b1 | 19 OK，0 FAIL | 无控制台错误 |
| b2 | 24 OK，0 FAIL | 无控制台错误 |
| b3 | 24 OK，0 FAIL | 无控制台错误 |
| b4 | 44 OK，0 FAIL | 无控制台错误 |
| b4-1 | 44 OK，0 FAIL | 无控制台错误 |
| b5 | 72/72 通过 | 控制台错误 0 |
| related | 7/7 通过 | 无未捕获页面错误 |
| planner-edit | 11/11 通过 | 8125 服务从仓库根目录启动，无未捕获页面错误，390px 无溢出 |
| c1-accept | 31/31 通过 | 见 §七 |

日志：`~/workspace/cta_audit/rel-tests/c1-b1.log`、`c1-b2.log`、`c1-b3.log`、`c1-b4.log`、`c1-b4-1.log`。

### 未执行 / 未通过但与本轮无关

- **`smoke.mjs`（未执行，环境限制）**：硬编码启动 Chromium（`/opt/meta-chromium/chrome`），本沙箱因 Hatch WebGL domain policy 拒绝启动，失败发生在浏览器启动阶段、任何页面加载之前；与本轮改动无关（本轮仅删其中 1 行已不存在的 `#p-from` 填充）。
- **`smoke-http.mjs`（失败，与本轮无关）**：等待 `.topbar` 可见，但首页沉浸轮播下顶栏按设计隐藏（`assets/css/main.css:322`：`body.home-hero .topbar { display: none; }`，`pages-home.js:22` 添加 `home-hero`）。该用例写于沉浸首页之前，已过期；失败点在页面加载阶段，未触及任何规划器代码；本轮未改首页、路由、CSS。另：该用例需 8124 服务（本轮已验证，服务启动后仍卡在同一断言）。

## 九、浏览器验收截图

截图目录：`~/workspace/cta_audit/shots/`。

| 文件 | 内容 | 目视结论 |
|---|---|---|
| `c1-planner-pin-1440.png` | 1440：pin 横幅 + 四字段表单 | 横幅药丸样式与现有 `.plan-status` 一致，文案完整，无溢出 |
| `c1-planner-390.png` | 390：pin 横幅 + 单列表单 + 已生成计划 | 横幅正常换行，计划已生成（3 天，✓ 已保存），无溢出 |
| `c1-nomatch-1440.png` | 1440：snow 零匹配（错误框 + 原因 + 放宽按钮） | 提示清晰，按钮可见，无溢出 |
| `c1-nomatch-390.png` | 390：snow 零匹配 | 单列布局正常，无溢出 |

控制台错误（1440 + 390 全程）：0。横向溢出：0px。

## 十、已知问题及未执行项目

### 本轮已知问题

1. **放宽按钮的文案在「仅季节」情形下与 NO_MATCH_COMBO 共用同一标签逻辑**：仅季节零匹配时（季节下无目的地），按钮标签为「清除季节，查看全部目的地」；主题+季节组合时为「仅按主题生成（忽略季节）」。逻辑已按情形区分（`renderNoMatch` 内按 `theme` 是否存在分支），E2E 未单独覆盖「仅季节零匹配」的按钮文案（仅覆盖了 snow 与山岳+冬季）。单元测试覆盖了「仅冬季全匹配」反向情形。风险低。
2. **b4/b4-1 播种的旧草案仍含 `people` / `budgetTier` / `from`**：有意保留未动，作为旧草案兼容的活证据；不影响新草案（C2/C3 已验证）。
3. **`_relatedFor` 保留未删**：任务书明令不得删除，UI 已不再使用，是否删除待总设计师定夺。

### 未执行项目（与本轮无关，或需后续授权）

- K80 真机验收；屏幕阅读器人工走查；真实旧客户端 SW 从 `20261105f` 升级到 `20261107a` 的直接观测（本地测试用全新浏览器上下文，不等于旧客户端升级已观测；本轮未部署，线上仍为 `20261105f`）。
- `smoke.mjs`（Chromium 无法启动，见 §八）；`smoke-http.mjs` 需按沉浸首页更新断言（见 §八）。
- C 阶段 P1/P2 项（首页定位文案、收藏生成行程、多选器、推荐空层解释、「知道了」持久化、交通数据等）均不在本轮授权范围内，未动。
- B6 数据扩充、C2 均未获授权，未开始。

## 十一、最终 Git 状态

- 分支：`main`；HEAD：`9530f69f5720146cf4955ae039ef5234b6571f01`（未移动，未提交）。
- 修改 9 个文件：`assets/js/config.js`、`assets/js/errors.js`、`assets/js/pages-planner.js`、`assets/js/services/planner-service.js`、`index.html`、`sw.js`、`tests/e2e/smoke-http.mjs`、`tests/e2e/smoke.mjs`、`tests/unit/planner.test.mjs`（`git diff --stat`：116 插入，43 删除；其中 `index.html` 38 行 = 19 处版本参数各改 1 行）。
- 未跟踪 4 个文件：`docs/phase-c-product-roadmap-audit-2026-11.md`（上一轮 C 审计报告，原样保留）、`tests/e2e/c1-accept.mjs`（新增）、`tests/unit/planner-theme-filter.test.mjs`（新增）、本报告 `docs/phase-c1-planner-integrity-report-2026-11.md`（新增）。
- 版本号：`20261107a`，三文件同步（`config.js` 1 处、`sw.js` 2 处、`index.html` 19 处），旧版 `20261105f` 在三文件中残留 0 处。
- 暂存区：空。未做 `git reset` / `git clean` / 任何清理操作。

## 十二、是否存在未提交修改

**是。** 本轮全部修改均未提交（任务书明令不提交、不推送、不部署）：

- 上述 9 个修改文件 + 3 个新增文件（不含 C 审计报告）处于未提交状态；
- C 阶段审计报告 `docs/phase-c-product-roadmap-audit-2026-11.md` 仍为未跟踪文件，原样保留，未改动；
- 远程 `origin/main` 仍为 `9530f69`，线上仍为版本 `20261105f`，本轮改动未上线。

**完成后停止，等 ChatGPT 审核，不进 C2。**

## 十三、C1 最终修正记录（2026-11-07，验收前小修正）

> 本轮不是新阶段。基线：本地未提交的 C1 开发状态，版本 `20261107a`。修正 pinned 与主题/季节冲突的提示透明度，补充边界测试。不改目的地数据、图片、推荐系统；不进 C2；不提交、不推送、不部署。原有 §一–§十二记录原样保留，本节为新增记录。

### 版本号

`20261107a` → **`20261107b`**（改静态资源按规则同步递增：`config.js` 1 处、`sw.js` 2 处、`index.html` 19 处；旧版 `20261107a` 在三文件中残留 0 处）。

### 修正内容

**1. pinned 冲突横幅（`assets/js/pages-planner.js` 新增 `renderPinNote`）**

保留的规则（未变）：pinned 目的地必须保留；pinned 不参与主题和季节筛选；其他候选目的地继续遵守用户选择的主题和季节硬约束；不自动取消 pinned；不自动放宽主题或季节筛选。

- 符合当前主题与季节时：原文案不变——「已指定目的地：杭州西湖（再次生成时将作为行程首日）」。
- 主题冲突时：「已指定目的地：杭州西湖。该目的地不符合当前「海岛海岸」主题，仍会优先安排在首日；其余目的地按「海岛海岸」主题筛选。」
- 季节冲突时：同上结构，「冬季」。
- 双冲突时：两项都说明——「该目的地不符合当前「海岛海岸」主题与「冬季」，仍会优先安排在首日；其余目的地按「海岛海岸」主题与「冬季」筛选。」
- 标签取自界面（主题下拉的 option 文本、`CTA.ui.seasonLabel`），与用户所见一致。文案用「海岛海岸」而非任务书示例的「海滨」，因下拉框显示的标签就是「海岛海岸」。
- 横幅随主题/季节下拉实时更新（`change` 监听 + `generate()` 内同步）；取消指定后整页重新渲染，恢复完全遵守主题和季节筛选的正常生成逻辑。
- 无效 ID 的错误提示不受影响（`renderPinNote` 在无 pinned 时不覆盖 `#pin-note`）。

**2. 计数排除 pinned（`assets/js/services/planner-service.js`）**

`themeCount` / `seasonCount` 按不含 pinned 的候选池统计（新增 `unpinned` 过滤）。

说明：按保留的规则，有 pinned 时 pool 为空不返回 `NO_MATCH_COMBO`（只用 pinned 生成），因此错误返回中的计数在现行流程下本就无 pinned 可计；排除是代码层不变量，防止计数将来被其他入口引用时失真。单元测试断言了可观测行为（池为空时计划只含 pinned，不用不符合筛选的目的地凑数）。

### 修改文件（本轮新增改动）

| 文件 | 改动 |
|---|---|
| `assets/js/pages-planner.js` | 新增 `renderPinNote` + 主题/季节 `change` 监听 + `generate()` 内同步 |
| `assets/js/services/planner-service.js` | 计数按不含 pinned 的候选池统计 + 注释 |
| `assets/js/config.js`、`sw.js`、`index.html` | 版本 `20261107a` → `20261107b` |
| `tests/unit/planner-theme-filter.test.mjs` | 新增 5 项 |
| `tests/e2e/c1-accept.mjs` | D 组 14 项 + E 组 3 项 + 390 冲突 2 项；`clearState` 补内存 store 重置（见下） |

未改动：`pages-detail.js`、`router.js`、`store.js`、首页、发现页、收藏页、全部数据与图片。

### 新增测试

**单元测试（5 项，见 `tests/unit/planner-theme-filter.test.mjs`）**

| # | 用例 | 结果 |
|---|---|---|
| 1 | coastal+冬季+pinned 亚龙湾 → 正常生成，计划只含亚龙湾（池为空不凑数） | 通过 |
| 2 | historic+冬季+pinned 哈尔滨中央大街 → 正常生成，计划只含该目的地 | 通过 |
| 3 | coastal+冬季+pinned 鼓浪屿 → 首日鼓浪屿，其余为海岛海岸∩冬季 | 通过 |
| 4 | 夹具仅季节零匹配 → `NO_MATCH_COMBO`（theme `''`、themeCount null、seasonCount 0） | 通过 |
| 5 | 夹具仅季节有匹配 → 正常生成且全匹配该季节 | 通过 |

**E2E D 组：pinned 冲突（14 项，1440）**

- D1：主题冲突横幅说明正确；首日仍为西湖；其余天满足海岛海岸；生成后说明仍在（计划：西湖>西湖>鼓浪屿）。
- D2：季节冲突横幅说明正确；首日仍为西湖；其余天满足冬季（计划：西湖>西湖>广州塔）。
- D3：双冲突两项都说明；首日西湖、其余为亚龙湾（海岛海岸∩冬季唯一目的地）。
- D4：符合主题时无冲突警告；首日西湖。
- D5：取消前说明存在；取消后说明消失；取消后全天满足海岛海岸且无西湖（鼓浪屿>鼓浪屿>亚龙湾）。

**E2E 390 冲突（2 项）**：主题冲突横幅说明正确；无溢出。

**E2E E 组：仅季节零匹配（3 项，1440）**

- 真实数据核查：四季均有目的地（春 31 / 夏 10 / 秋 37 / 冬 5），**不存在仅季节零匹配场景**。
- 隔离夹具：从真实索引取西湖/布达拉宫/故宫，`bestSeasons` 强制改为仅夏季，通过路由拦截提供给测试浏览器；正式数据文件不动。
- E1：选冬季 → 停止生成，原因「季节「冬季」下暂无已发布目的地」，按钮「清除季节，查看全部目的地」；E2：点击后清除季节并重新生成（布达拉宫>故宫博物院>杭州西湖）。

**测试隔离修正（测试代码，非产品）**

`clearState` 原只清 `localStorage`；`store` 在内存保留草案且 hash 跳转不重载文档，导致 D 组截图下方出现上一个测试的旧草案（A8 的 2 天计划）。产品行为本身正确（SPA 会话内草案应保留）。已修 `clearState` 一并调 `CTA.store._resetForTest()` 重置内存状态；重跑后截图干净（下方为「还没有行程草案」），50/50 仍全过。

### 字段引用检查结果（C）

全仓库检索 `p-from` / `p-people` / `p-budget` / `people` / `budgetTier` / `from`（字段形态：`from:` / `.from` / `'from'` / `"from"` / `currentFrom`；排除 `.git`、`node_modules`）。**产品代码（`assets/`、`index.html`、`sw.js`）中已归零**，无任何失效的规划器引用。剩余引用分类如下：

| 引用位置 | 内容 | 分类与保留理由 |
|---|---|---|
| `tests/e2e/c1-accept.mjs:242-244, 250` | `#p-from` / `#p-people` / `#p-budget` 存在性断言 | 测试代码：C1 断言三字段已从界面移除；不得删除 |
| `tests/unit/planner.test.mjs:41-42, 45-46` | 传入 `people` / `budgetTier`，断言不在计划对象中 | 测试代码：C1-3 断言已移除字段不再进入计划对象 |
| `tests/e2e/b4-accept.mjs:30-31`、`b4-1-accept.mjs:120`、`c1-accept.mjs:256` | 旧草案夹具含 `from` / `people` / `budgetTier` | 旧草案兼容：有意保留的活证据，验证旧草案直接可读；不得为归零而删除 |
| `tests/unit/store-save.test.mjs:21, 28, 31, 35` | 草案对象含 `from: '上海' / '' / '北京'` | 测试夹具：验证 store 通用保存/读回行为，store 本身不读取 `from`（`store.js` 无 `from` 引用）；新草案无 `from` 也能保存（C3 已验证） |
| `tests/e2e/c1-accept.mjs:272, 274` | `'from' in d` 等形状检查 | 测试代码：C3 断言新草案无三字段 |
| `assets/js/pages-home.js:132-133` | `Array.from(...)` | 无关：JavaScript 内置方法，非规划器字段 |
| `docs/planner-edit-design.md:5` | 旧版计划对象含 `people/budgetTier`；`setPlanDraft({savedAt, from, plan})` | 历史设计文档（2026-10-24 快照，「现状盘点以代码为准，2026-10-24」）；非产品代码，无运行影响；本轮不改历史文档，最新事实以 C1 报告为准 |
| `docs/phase-c1-planner-integrity-report-2026-11.md`（本报告） | 多处提及三字段 | 文档：记录删除事实本身；保留 |
| `currentFrom` | 全仓库 0 处 | 已清理 |
| CSS `#p-from` / `#p-people` / `#p-budget` | 0 处 | 无 |
| `data/` 中 `from` 字段形态 | 0 处 | 目的地数据无此字段 |

### 全部测试结果（本轮最终状态）

| 套件 | 结果 | 备注 |
|---|---|---|
| 单元测试全套 | **103/103 通过** | 原 98 + 新增 5 |
| C1 验收 | **50/50 通过** | 原 31 + D 组 14 + E 组 3 + 390 冲突 2；控制台错误 0；溢出 0px |
| cta22 | 42 通过，0 失败 | — |
| b1 | 19 OK，0 FAIL | 无控制台错误 |
| b2 | 24 OK，0 FAIL | 无控制台错误 |
| b3 | 24 OK，0 FAIL | 无控制台错误 |
| b4 | 44 OK，0 FAIL | 无控制台错误 |
| b4-1 | 44 OK，0 FAIL | 无控制台错误 |
| b5 | 72/72 通过 | 控制台错误 0 |
| related | 7/7 通过 | 无未捕获页面错误 |
| planner-edit | 11/11 通过 | 8125 服务从仓库根目录启动，无未捕获页面错误，390px 无溢出 |

原有 C1 行为（详情页加入规划、刷新恢复、零匹配、旧草案兼容）无回归：A/B/C 组 31 项在 50/50 中全部通过。

未执行 / 未通过但与本轮无关：`smoke.mjs`（Chromium 无法启动，环境限制）、`smoke-http.mjs`（`.topbar` 断言已过期），同原报告 §八。

### 截图（本轮新增）

| 文件 | 内容 | 目视结论 |
|---|---|---|
| `c1-pin-conflict-1440.png` | 1440：主题冲突横幅（未生成时） | 横幅文案完整，下方「还没有行程草案」，无溢出 |
| `c1-pin-conflict-390.png` | 390：主题冲突横幅 | 横幅正常换行，取消按钮可见，无溢出 |
| `c1-season-only-1440.png` | 1440：仅季节零匹配页 | 错误框 + 原因 + 放宽按钮齐全，无溢出 |

截图目录：`~/workspace/cta_audit/shots/`。回归日志：`~/workspace/cta_audit/rel-tests/c1fix-b1.log`、`c1fix-b2.log`、`c1fix-b3.log`、`c1fix-b4.log`、`c1fix-b4-1.log`。

### 最终 Git 状态（本轮）

- 分支：`main`；HEAD：`9530f69f5720146cf4955ae039ef5234b6571f01`（未移动，未提交）。
- 修改 9 个文件（与 C1 相同的文件清单，无新增修改文件）：`assets/js/config.js`、`assets/js/errors.js`、`assets/js/pages-planner.js`、`assets/js/services/planner-service.js`、`index.html`、`sw.js`、`tests/e2e/smoke-http.mjs`、`tests/e2e/smoke.mjs`、`tests/unit/planner.test.mjs`（`git diff --stat`：142 插入，43 删除；C1 时为 116 插入，43 删除）。
- 未跟踪 4 个文件（与 C1 相同）：`docs/phase-c-product-roadmap-audit-2026-11.md`（上一轮 C 审计报告，原样保留）、`docs/phase-c1-planner-integrity-report-2026-11.md`（本报告）、`tests/e2e/c1-accept.mjs`、`tests/unit/planner-theme-filter.test.mjs`。
- 版本号：`20261107b`，三文件同步（`config.js` 1 处、`sw.js` 2 处、`index.html` 19 处），旧版 `20261107a` 残留 0 处。
- 暂存区：空。未做 `git reset` / `git clean` / 任何清理操作。

### 是否存在未提交修改

**是。** 本轮全部修改均未提交（任务书明令不提交、不推送、不部署）：上述 9 个修改文件 + 4 个未跟踪文件处于未提交状态；远程 `origin/main` 仍为 `9530f69`，线上仍为版本 `20261105f`，本轮改动未上线。

**完成后停止，等 ChatGPT 最终验收，不进 C2。**
