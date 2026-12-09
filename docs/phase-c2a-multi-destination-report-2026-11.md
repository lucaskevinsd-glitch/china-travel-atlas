# C2-A 多目的地指定与收藏联动开发报告（2026-11-08）

> 阶段：C2-A。基线：C1 本地未提交状态（版本 `20261107b`，HEAD `9530f69`）。本阶段在 C1 单目的地 pinned 机制上扩展多目的地指定，并在收藏夹与规划器之间建立完整联动。未提交、未推送、未部署；不进 C2-B，不启动 B6。

## 一、执行前 Git 状态

- 分支：`main`；HEAD：`9530f69f5720146cf4955ae039ef5234b6571f01`（与任务书给定的远程基线一致）。
- 执行前工作区（与 C1 + C1 修正结束时一致，完整无损）：
  - 修改 9 个文件：`assets/js/config.js`、`assets/js/errors.js`、`assets/js/pages-planner.js`、`assets/js/services/planner-service.js`、`index.html`、`sw.js`、`tests/e2e/smoke-http.mjs`、`tests/e2e/smoke.mjs`、`tests/unit/planner.test.mjs`。
  - 未跟踪 4 个文件：`docs/phase-c-product-roadmap-audit-2026-11.md`（C 审计报告）、`docs/phase-c1-planner-integrity-report-2026-11.md`（C1 报告）、`tests/e2e/c1-accept.mjs`、`tests/unit/planner-theme-filter.test.mjs`。
  - 版本号：`20261107b`（`config.js` 1 处、`sw.js` 2 处、`index.html` 19 处）。
- 执行中未做任何 `reset` / `clean` / `checkout` 操作；C1 的全部未提交修改完整保留。

## 二、设计方案及 URL 协议

### 设计要点

- **复用现有 `input.pinned` 机制**：B4.1 已把 `pinned` 设计为 ID 数组，生成器抽取、置前、预留天数的逻辑本就支持多目的地；本阶段只补齐缺失的边界（去重、超天数拒绝、短缺不超 max），不建第二套锁定系统。
- **单一事实来源**：规划器页内以 `pinnedIds` 数组为唯一状态；横幅、选择器列表、计数行、生成入参、URL 全部由此派生。
- **URL 即状态**：选择器的每次增删排序都经 `history.replaceState` 把规范 URL 写回地址栏（不触发 `hashchange`，不重渲染，不丢失表单状态）；刷新与直接访问时从 URL 重新解析，恢复同一顺序。
- **收藏选择状态不持久化**：收藏页的选择只存在于页面内存（跳转时经 URL 传递），不改收藏数据结构、不新增 store 字段。

### URL 协议

- 单目的地（C1 旧版，保留兼容）：`#/planner?dest=<id>`。
- 多目的地：`#/planner?dest=<id1>,<id2>,<id3>`——单个 `dest` 参数，逗号分隔，顺序即用户指定顺序。
- 编解码规则（`planner-service.js` 新增纯函数 `parsePinnedParam(destParam, candidates)`，页面与单测共用）：
  - 按 `,` 切分，逐项 `trim`，丢弃空段；
  - 每个 ID 须在正式目的地索引中存在，否则列入 `invalidIds`（不静默忽略）；
  - 重复 ID 去重，保留首次出现顺序；
  - 空值/非字符串返回空结果。
- 选择本协议的原因：`router.js` 的 `parseHash` 把查询串收进**普通对象**（重复键只留最后一个），`?dest=a&dest=b` 会坍缩为单值；逗号分隔的单个参数是唯一稳定方案。路由本身无需改动。

### 阅读后确认的关键事实

- `store.js`：`getPlanDraft()` 读内存 `state`（模块加载时从 localStorage 读一次），hash 跳转不重载文档——E2E 的 `clearState` 须一并调 `_resetForTest()`（C1 修正已解决，沿用）。
- `planner-geo.js` 的 `suggestOrder` 会重排全部天数（含 pinned），阈值为 `minSavedKm: 200`、`minSavedPct: 0.2`；本阶段在页面层抑制（见 §四）。
- `destCard` 的编号徽标 `.card-badges` 位于卡片左上（`top:10px;left:10px`），与新增的复选框位置冲突——已通过 `pickable` 类下移徽标解决（见 §五）。

## 三、修改文件清单

| 文件 | 改动 |
|---|---|
| `assets/js/services/planner-service.js` | pinned 去重；`TOO_MANY_PINNED`；剩余天数不并入 pinned、短缺返回 `shortfall`；新增 `parsePinnedParam` |
| `assets/js/errors.js` | 新增 `TOO_MANY_PINNED` 文案 |
| `assets/js/pages-planner.js` | `pinnedIds` 多目的地状态；URL 解析（逗号分隔）；横幅多目的地分支；选择器面板（搜索/添加/移除/排序/计数/冲突）；URL 同步（`replaceState`）；`TOO_MANY_PINNED` 面板；短缺提示；重排建议抑制 |
| `assets/js/pages-favorites.js` | 多选栏（勾选/全选/取消全选/顺序调整/跳转规划器）；选择状态不改收藏数据；取消收藏后同步移除选择 |
| `assets/js/ui.js` | `destCard` 新增 `opts.pick`（收藏页复选框；有 pick 时卡片加 `pickable` 类） |
| `assets/css/main.css` | 新增 C2-A 样式块（复选框、选择栏、选择器面板、冲突色） |
| `assets/js/config.js`、`sw.js`、`index.html` | 版本 `20261107b` → `20261108a` |
| `tests/unit/planner-theme-filter.test.mjs` | 1 项预期更新（哈尔滨 max=1，池空时不再并入超 max，改为短缺断言；见 §六） |
| `tests/unit/planner-multi-pin.test.mjs` | 新增（16 项） |
| `tests/e2e/c2a-accept.mjs` | 新增（41 项，1440 + 390） |
| `docs/phase-c2a-multi-destination-report-2026-11.md` | 本报告（新增） |

未改动：目的地数据、图片、图片版权记录、推荐系统（`recommendations.js`）、`router.js`、`store.js`、首页、发现页、详情页。

## 四、多目的地指定机制说明

### 生成器（`planner-service.js`）

- **去重**：`pinnedIds` 经 `Set` 去重（保留首次出现顺序），再映射为目的地；重复 ID 在行程中只出现一个连续段。
- **顺序保留**：pinned 按给定顺序置于最前；`orderByGeography` 只作用于非 pinned 池；贪心分配按 `suggestedDays.max` 逐项分配，为后续 pinned 各预留至少 1 天（B4.1 机制沿用）。
- **超天数拒绝**：`pinned.length > days` 时返回 `{ ok:false, error:'TOO_MANY_PINNED', pinnedCount, days }`，停止生成，不擅自删掉部分目的地。页面显示错误框 + 原因 +「取消全部指定并重新生成」按钮。
- **不超 max**：剩余天数只并入最后一个**非 pinned** 目的地；最后一个是 pinned 时不再并入（即池为空且 pinned 建议天数之和不足时，计划短于所选天数）。返回 `shortfall: { requestedDays, plannedDays }`（无短缺时为 `null`），页面在行程标题下说明原因与出路（减少天数，或放宽主题/季节筛选）。
- **计数排除 pinned**：沿用 C1 修正（`themeCount`/`seasonCount` 按不含 pinned 的候选池统计）。
- **无效 ID**：生成器抽取时过滤（`byId` 查不到的丢弃）；页面层另行提示（见下）。

### 规划器页面（`pages-planner.js`）

- **状态**：`pinnedIds`（数组）+ `invalidDestIds`（URL 带来的无效 ID 列表）。`pinnedDests()` 由 ID 反查索引。
- **横幅**（`renderPinNote`）：
  - 单目的地时文案与 C1 **完全一致**（C1 验收断言依赖）。
  - 多目的地时列出各名称与逐项冲突，例如：「已指定 2 个目的地：杭州西湖、故宫博物院。杭州西湖不符合「海岛海岸」主题；故宫博物院不符合「海岛海岸」主题。指定目的地仍会按所列顺序优先安排在前；其余目的地按「海岛海岸」主题筛选。」
  - 全部无效时显示 `INVALID_DEST` 错误框 + ID 列表（与 C1 单 ID 文案一致）；部分无效时横幅后追加忽略说明。
  - 横幅随主题/季节下拉实时更新；取消指定改为页内清除（`clearAllPins`，不再跳 `location.hash`，保留表单状态），URL 同步去掉 `dest=`。
- **选择器面板**（`.pin-picker`，位于表单之后、行程结果之前）：
  - 搜索框（名称/城市/省份子串匹配，最多 8 条；已指定的显示「已指定」不可重复添加）；
  - 已指定列表（序号、名称链接、省市、逐项冲突红字、上移/下移/移除按钮，首尾按钮相应禁用）；
  - 计数行（「已指定 N 个目的地 · 每个至少 1 天，最少需要 N 天 · 行程 M 天。」；N > M 时追加超量警告，随天数输入实时更新）；
  - 「全部取消」按钮。
- **重排建议抑制**：行程含指定目的地时不提供整体重排建议（`suggestOrder` 的结果被丢弃），仅在确实有可省距离时显示说明：「已指定目的地顺序固定，不提供整体重排建议；可手动上移/下移单日，或在上方调整指定顺序。」手动单日上移/下移（已有编辑功能）不受影响——那是用户逐项操作，不是地理优化擅自改序。
- **草案/刷新**：草案只存 plan（不变）；刷新时从 URL 重新解析 pinned，草案照常恢复。

## 五、收藏夹联动实现说明

- **入口**：收藏页顶部新增选择栏（`#fav-plan-bar`）：计数（「已选 N 个目的地」）、已选列表（按选择顺序，逐项 ↑/↓/✕）、「全选当前收藏」「取消全选」「使用所选目的地规划行程」。
- **勾选**：每张收藏卡片左上角加复选框（`destCard` 的 `opts.pick`）。勾选时卡片加绿框高亮（`.picked`）；取消勾选移除。勾选顺序即选择顺序（追加到末尾）。
- **全选**：按当前收藏的展示顺序（索引顺序）全选；取消全选清空。
- **跳转**：点击规划按钮后 `location.hash = '#/planner?dest=' + selectedIds.join(',')`，规划器按 URL 恢复同一顺序；随后可在规划器内继续增删调整。
- **收藏数据不动**：选择状态只存在于页面内存；`store` 的 `favorites` 数组未改结构、未改内容（E2E F17 验证）。取消收藏（★按钮）后，该目的地如在选择中会被同步移除（`setTimeout` 对账）。
- **视觉冲突修复**：编号徽标与复选框同处卡片左上（`top:10px;left:10px;z-index:2`），徽标会遮住复选框（真实用户也点不到，E2E 首次运行即暴露）。修复：有复选框的卡片加 `pickable` 类，徽标下移至 `top:64px`。另修一处小瑕疵：复选框旁常驻的 `✓` 与原生勾选框重复（未勾选时显示「☐ ✓」易误解），已去掉，只留原生复选框。

## 六、关键边界情况处理

| 边界情况 | 处理 | 验证 |
|---|---|---|
| 指定数量大于行程天数 | `TOO_MANY_PINNED` 阻止生成，提示减少指定或增加天数；提供一键取消后重生成 | 单元 C2-A-7；E2E F15 |
| 指定目的地超过允许停留天数 | 剩余天数不并入 pinned；计划短于所选天数并返回 `shortfall`，页面说明原因与出路 | 单元 C2-A-12；E2E（短缺提示见 F13/F14 的生成结果） |
| 多次选择同一目的地 | URL 解析与生成器两层去重（首次出现为准）；选择器搜索结果显示「已指定」不可重复添加 | 单元 C2-A-5、14、14b；E2E F10 |
| URL 中存在无效目的地 ID | 全部无效 → `INVALID_DEST` 错误 + ID 列表；部分无效 → 保留有效 + 追加忽略说明；无效 ID 不写入回写 URL | 单元 C2-A-6、13、14；E2E（C1 A7 沿用） |
| 多个指定目的地之间明显地理距离 | 地理提示照常显示（只读）；整体重排建议被抑制（指定顺序固定），仅说明原因 | E2E F16（本可省 791km/22% 的建议被抑制） |
| pinned 数量占满全部行程天数 | 计划只含 pinned，不凑入普通候选 | 单元 C2-A-补充；E2E F7 |
| 剩余普通候选池为空 | 不拿不符合条件的目的地凑数；计划短于所选天数 + `shortfall` 说明 | 单元 C2-A-12；C1 修正单测（哈尔滨）更新 |
| 指定目的地与主题、季节冲突 | 横幅逐项说明 + 选择器行内红字；pinned 仍在前，其余天满足硬约束 | 单元 C2-A-8/9/10/11；E2E F13/F14 |
| 取消指定后恢复普通规划逻辑 | 全部取消后 `pinnedIds` 清空、URL 去掉 `dest=`，生成恢复纯筛选 | E2E F12、F15 |
| 旧版单目的地 URL | `parsePinnedParam` 单 ID 与 C1 行为一致；C1 A1 验收仍通过 | 单元 C2-A-13；E2E C1 50/50 |

**C1 修正单测的预期更新**（不是回归，是 C2-A 规则 5 的直接后果）：`historic+冬季+pinned 哈尔滨中央大街`（max=1，池为空）旧预期为 3 天全哈尔滨；新行为为 1 天 + `shortfall {requestedDays:3, plannedDays:1}`——不再把剩余天数并入 pinned 超 max。测试已按新规则更新断言，仍验证「池为空时只用 pinned，不凑入其他目的地」。

## 七、单元测试结果

全套：**119/119 通过**（原 103 + 新增 16），零失败。新增文件 `tests/unit/planner-multi-pin.test.mjs`（16 项）：

| # | 用例 | 结果 |
|---|---|---|
| C2-A-1 | 单个 pinned 与 C1 行为一致：西湖 3 天 = 西湖>西湖>乌镇 | 通过 |
| C2-A-2 | 多个 pinned 按指定顺序排列：故宫>亚龙湾×3>西湖 | 通过 |
| C2-A-3 | pinned 不被地理重排改变顺序（布达拉宫在前、西湖随后，相距约 2500km） | 通过 |
| C2-A-4 | pinned 不被普通候选挤掉（历史主题 6 天，故宫与沈阳故宫各占首日） | 通过 |
| C2-A-5 | 重复 ID 去重：pinned a,b,a → a 只出现一个连续段 | 通过 |
| C2-A-6 | 无效 ID 拒绝处理（无效+有效只保留有效；全无效按无 pinned 生成默认计划） | 通过 |
| C2-A-7 | pinned 数量超过行程天数 → TOO_MANY_PINNED（含真实数据 4 pinned/3 天） | 通过 |
| C2-A-8 | pinned 与主题冲突：西湖仍保留首日，其余天满足海岛海岸 | 通过 |
| C2-A-9 | pinned 与季节冲突：西湖仍保留首日，其余天满足冬季 | 通过 |
| C2-A-10 | 多重冲突：海岛海岸+冬季+西湖 → 西湖×2 后为亚龙湾（唯一交集） | 通过 |
| C2-A-11 | 普通候选仍满足主题、季节硬约束（故宫 pinned，摄影+秋季 5 天） | 通过 |
| C2-A-12 | 普通候选为空时不凑数：冰雪主题+布达拉宫（max 1）→ 仅 1 天 + shortfall | 通过 |
| C2-A-13 | 旧版单目的地 URL 仍然有效（`parsePinnedParam` 单 ID） | 通过 |
| C2-A-14 | 多目的地 URL 解析：逗号分隔、顺序保留、去重、列出无效 ID | 通过 |
| C2-A-14b | URL 解析边界：空值、空段、前后空格 | 通过 |
| C2-A-补充 | pinned 占满全部天数时计划只含 pinned，不凑入普通候选 | 通过 |

**两个测试预期修正记录**（测试预期错，不是代码错）：C2-A-1 与 C2-A-6 最初未传 `geoApi`，默认池首选按中文名排序为布达拉宫（与 C1 验收的西湖>西湖>乌镇不符）；页面实际总传 `geoApi`，补传后与产品行为一致。已在测试中注明。

## 八、E2E 测试结果

新增 `tests/e2e/c2a-accept.mjs`：**41/41 通过**（1440：33 项；390：8 项；含全程零控制台/页面错误 1 项），零失败。

| 组 | 内容 | 结果 |
|---|---|---|
| F1 | 收藏页显示规划栏与 5 张卡片复选框；初始未选择，规划按钮禁用 | 通过 |
| F2 | 勾选两个后计数与顺序正确；规划按钮可用 | 通过 |
| F3 | 取消勾选后只剩西湖 | 通过 |
| F4 | 全选当前收藏 5 个（索引顺序）；取消全选后 0 个，按钮禁用 | 通过 |
| F5 | 选择顺序上移：西湖>亚龙湾>故宫 | 通过 |
| F6 | 跳转后 URL 带多目的地（逗号分隔，顺序保留）；横幅列出 3 个；选择器列表顺序一致；计数行显示 3 个与最少 3 天 | 通过 |
| F7 | 生成计划按指定顺序：西湖>亚龙湾>故宫 | 通过 |
| F8 | 刷新后横幅与顺序恢复；草案恢复（仍为西湖>亚龙湾>故宫） | 通过 |
| F9 | 移除亚龙湾后剩 2 个，URL 同步更新；重新生成：西湖>西湖>故宫 | 通过 |
| F10 | 搜索“乌镇”添加后 3 个，URL 含乌镇；已指定的按钮变为“已指定”不可点 | 通过 |
| F11 | 上移乌镇后顺序：西湖>乌镇>故宫；URL 顺序同步 | 通过 |
| F12 | 全部取消后横幅消失、URL 无 `dest=`；取消后恢复普通规划（3 天） | 通过 |
| F13 | 主题冲突横幅逐项说明（西湖与故宫均不符合海岛海岸）；冲突时 pinned 仍在前，其余天满足海岛海岸（第 4 天鼓浪屿） | 通过 |
| F14 | 季节冲突横幅逐项说明（均不符合冬季）；冲突时 pinned 仍在前，其余天满足冬季（第 4 天广州塔） | 通过 |
| F15 | 超天数时阻止生成并提示减少指定（无计划列表）；点“取消全部指定并重新生成”后生成 1 天计划 | 通过 |
| F16 | 多 pinned 计划顺序不变（亚龙湾×3>故宫>西湖）；不出现整体重排建议，显示顺序固定说明 | 通过 |
| F17 | 收藏数据未被修改（仍为原始 5 个） | 通过 |
| M1 | 移动端收藏多选 2 个；收藏页无溢出 | 通过 |
| M2 | 移动端跳转后横幅与选择器可见；规划器无溢出 | 通过 |
| M3 | 移动端搜索新增并上移、移除、生成（西湖>西湖>故宫）；生成后无溢出 | 通过 |

**E2E 中发现并修复的两个真实问题**（均已修复并重跑通过）：

1. **编号徽标遮住复选框**：`.card-badges` 与 `.fav-pick` 同处卡片左上（`top:10px;left:10px;z-index:2`），徽标在 DOM 中居后，盖住复选框，真实用户也点不到。修复：`pickable` 类下移徽标至 `top:64px`。
2. **复选框旁常驻 `✓`**：未勾选时显示「☐ ✓」易误解。已去掉，只留原生复选框。

## 九、全量回归结果

全部通过，零失败。

| 套件 | 结果 | 备注 |
|---|---|---|
| 单元测试全套 | **119/119 通过** | 原 103 + 新增 16 |
| C1 验收 | **50/50 通过** | 控制台错误 0；溢出 0px |
| C2-A 验收 | **41/41 通过** | 控制台错误 0；溢出 0px |
| cta22 | 42 通过，0 失败 | 输出格式为 `PASS …`，按 `PASS` 行与尾行「2.2验收: 42 通过, 0 失败」计数 |
| b1 | 19 OK，0 FAIL | 无控制台错误 |
| b2 | 24 OK，0 FAIL | 无控制台错误 |
| b3 | 24 OK，0 FAIL | 无控制台错误 |
| b4 | 44 OK，0 FAIL | 无控制台错误 |
| b4-1 | 44 OK，0 FAIL | 无控制台错误 |
| b5 | 72/72 通过 | 尾行「B5 SUMMARY: 72/72 passed；控制台错误 0」 |
| related | 7/7 通过 | 尾行「RELATED SUMMARY: 7/7 passed (firefox)」 |
| planner-edit | 11/11 通过 | 尾行「PLANNER-EDIT SUMMARY: 11/11 passed (firefox)」；8125 服务从仓库根目录启动 |

回归日志：`~/workspace/cta_audit/rel-tests/c2a-cta22.log`、`c2a-b1.log`、`c2a-b2.log`、`c2a-b3.log`、`c2a-b4.log`、`c2a-b4-1.log`、`c2a-b5.log`、`c2a-related.log`、`c2a-planner-edit.log`、`c2a-c1.log`、`c2a-run3.log`（C2-A 验收）。

**回归执行中的计数修正记录**（执行问题，非产品问题）：后台回归循环最初用 `$t-accept.mjs` 命名跑 `related` 与 `planner-edit`，两文件实际名为 `related.mjs` 与 `planner-edit.mjs`，报 `MODULE_NOT_FOUND`（exit 1）；已用正确文件名补跑，7/7 与 11/11 通过。另：`cta22` 输出为 `PASS …`、`b5` 输出行首为 `OK`（无前导空格），最初的 `grep -c ' OK'` 计数为 0，属计数模式不匹配，已按落盘日志尾行复核（42/42、72/72）。

## 十、1440px、390px 截图

截图目录：`~/workspace/cta_audit/shots/`。均已目视确认。

| 文件 | 内容 | 目视结论 |
|---|---|---|
| `c2a-favorites-1440.png` | 1440 收藏页：选择栏（已选 3 个，顺序列表）+ 卡片复选框（已选绿框高亮） | 选择状态清晰；徽标下移后无遮挡；无拥挤 |
| `c2a-planner-pins-1440.png` | 1440 规划器：多 pinned 横幅 + 选择器面板（搜索框、3 行、计数行） | 横幅与面板完整，按钮易找，无溢出 |
| `c2a-conflict-1440.png` | 1440 主题冲突：横幅逐项说明 + 行内红字冲突 | 两项冲突都说明，行内红字清晰 |
| `c2a-favorites-390.png` | 390 收藏页：选择栏 + 卡片 | 栏与卡片正常换行，无溢出 |
| `c2a-planner-pins-390.png` | 390 规划器：选择器面板（搜索结果「已指定」、行换行、计数行换行） | 按钮可点，无溢出；行内按钮换行显示可接受 |

## 十一、控制台错误及横向溢出情况

- 控制台错误：**0**（1440 与 390 全程，含 `console.error` 与未捕获 `pageerror`）。
- 横向溢出：**0px**（1440 与 390 各阶段测量：收藏页、规划器、生成后）。

## 十二、未解决问题

1. `smoke.mjs` 未执行（Chromium 无法启动，环境限制）；`smoke-http.mjs` 失败于过期 `.topbar` 断言（首页沉浸轮播下顶栏按设计隐藏），均与 C2-A 无关（同 C1 报告 §八）。
2. K80 真机验收、屏幕阅读器人工走查、真实旧客户端 SW 升级的直接观测，仍未执行（同 C1 遗留）。
3. 手动单日上移/下移仍可改变 pinned 天的顺序（已有编辑功能，用户逐项操作；地理优化不擅自改序的要求已由重排抑制满足）。是否要在编辑时也锁定 pinned 天的相对顺序，待总设计师定夺。
4. 收藏页选择状态不持久化：离开收藏页后选择丢失（跳转时经 URL 传递，规划器内状态完整）。是否需要持久化选择，待总设计师定夺。
5. 选择器搜索只匹配名称/城市/省份子串，不支持拼音；结果上限 8 条。

## 十三、最终 Git 状态

- 分支：`main`；HEAD：`9530f69f5720146cf4955ae039ef5234b6571f01`（未移动，未提交）。
- 修改 12 个文件（C1 的 9 个 + 本阶段新增 3 个：`assets/css/main.css`、`assets/js/pages-favorites.js`、`assets/js/ui.js`）：`assets/css/main.css`、`assets/js/config.js`、`assets/js/errors.js`、`assets/js/pages-favorites.js`、`assets/js/pages-planner.js`、`assets/js/services/planner-service.js`、`assets/js/ui.js`、`index.html`、`sw.js`、`tests/e2e/smoke-http.mjs`、`tests/e2e/smoke.mjs`、`tests/unit/planner.test.mjs`（`git diff --stat`：461 插入，50 删除；C1 修正结束时为 142 插入，43 删除）。
- 未跟踪 7 个文件（C1 的 4 个 + 本阶段新增 3 个：本报告、`tests/e2e/c2a-accept.mjs`、`tests/unit/planner-multi-pin.test.mjs`）：`docs/phase-c-product-roadmap-audit-2026-11.md`（C 审计报告，原样保留）、`docs/phase-c1-planner-integrity-report-2026-11.md`（C1 报告，原样保留）、`docs/phase-c2a-multi-destination-report-2026-11.md`（本报告）、`tests/e2e/c1-accept.mjs`、`tests/e2e/c2a-accept.mjs`、`tests/unit/planner-multi-pin.test.mjs`、`tests/unit/planner-theme-filter.test.mjs`。
- 暂存区：空。未做 `git reset` / `git clean` / `git checkout` / 任何清理操作。

## 十四、版本号核查

- 本地版本：**`20261108a`**（2026-11-08 本阶段）。
- `assets/js/config.js`：`assetV: '20261108a'`（1 处）；`sw.js`：`VERSION = 'cta-v1-20261108a'`、`AV = '20261108a'`（2 处）；`index.html`：全部 19 处 `?v=20261108a`。
- 旧版 `20261107b` 在 `config.js`、`sw.js`、`index.html` 及本阶段修改的 `main.css`、`ui.js`、`pages-planner.js`、`pages-favorites.js`、`planner-service.js`、`errors.js` 中残留 0 处。
- `data/meta.json` 的 `dataVersion` 未动（数据版本，与资源版本无关；本阶段未改目的地数据）。
- 注：2026-11-09 的最终修正把版本递增至 `20261109a`（三文件同步），见 §十六「版本同步情况」。

## 十五、是否存在任何意外修改

**无。** 全部修改均在本阶段任务书及 2026-11-09 最终修正任务书授权范围内：

- 产品代码：`planner-service.js`、`errors.js`、`pages-planner.js`、`pages-favorites.js`、`ui.js`（仅 `destCard` 的 `opts.pick` 分支）、`main.css`（仅新增 C2-A 样式块）；最终修正仅继续修改 `pages-planner.js`（阻断逻辑），`planner-service.js` 未动。
- 版本三文件：`config.js`、`sw.js`、`index.html`（仅版本号，20261108a → 20261109a）。
- 测试：新增 `planner-multi-pin.test.mjs`、`planner-invalid-dest.test.mjs`、`c2a-accept.mjs`（G/N 组）、`c2a-invalid-evidence.mjs`；`planner-theme-filter.test.mjs` 仅更新 1 项预期（哈尔滨短缺，见 §六）。
- 报告：新增本报告及 §十六修正记录。
- C1 的 9 个修改文件与 4 个未跟踪文件全部原样保留（`planner.test.mjs` 与 `planner-theme-filter.test.mjs` 除上述 1 项预期更新外无其他改动）；C 审计报告未动；未改目的地数据、图片、版权记录、推荐系统、路由、store、首页、发现页、详情页、收藏数据结构。
- 未提交、未推送、未部署；远程 `origin/main` 仍为 `9530f69`，线上仍为版本 `20261105f`，本阶段及最终修正改动均未上线。

## 十六、C2-A 最终修正记录（2026-11-09，全部无效 pinned ID 的阻断）

### 修正前行为（缺陷）

访问 `#/planner?dest=invalid-a,invalid-b` 时：

1. 页面虽显示 INVALID_DEST 错误并列出无效 ID，但点击「生成行程草案」仍会按无 pinned 生成默认行程（西湖×2>乌镇），无效链接静默变成一次普通规划。
2. 加载瞬间 `syncPinUrl()` 把 URL 回写为 `#/planner`，无效 ID 被丢弃；刷新后错误状态消失，页面看起来像从未收到过无效链接。
3. 横幅文案称「已按无指定目的地处理」，与实际「仍可生成默认行程」一致，但与本修正的目标（阻断）矛盾。

### 修正后行为

- **情况 A（全部无效）**：显示 INVALID_DEST 并列出全部无效 ID；点击生成时在结果区显示阻断面板（INVALID_DEST + 无效 ID + 「清除无效指定」按钮），不调用 `planTrip`，不生成任何行程；URL 保留无效 ID，刷新后错误状态恢复；用户点击「清除无效指定」后 URL 变为 `#/planner`，错误消失，方可生成普通行程。
- **情况 B（部分无效）**：行为与 C2-A 相同——有效 ID 保留、无提示，URL 回写时只保留有效 ID；刷新后有效指定一致（无效提示在刷新后消失，因为 URL 已不再含无效 ID）。
- **情况 C（全部有效）**：行为不变。

### 修改文件

- `assets/js/pages-planner.js`（唯一产品代码修改）：
  - `syncPinUrl()`：无有效指定但有无效 ID 时保留无效 ID（情况 A 刷新恢复错误状态）；有有效指定时只写有效 ID（情况 B 规则不变）。
  - `renderPinNote()` 全部无效分支：文案由「已按无指定目的地处理」改为「无法按指定生成行程；清除无效指定后可恢复普通规划」，并增加「清除无效指定」按钮（`data-act="clear-invalid"`）。
  - 新增 `clearInvalid()`：清空无效 ID、同步 URL、结果区恢复无草案提示（有草案时恢复草案显示）。
  - 新增 `renderInvalidDestBlock()`：生成被阻断时在 `#plan-result` 显示 INVALID_DEST + 无效 ID + 「清除无效指定」按钮。
  - `generate()` 开头增加阻断判断：`invalidDestIds.length && !pinnedIds.length` 时只渲染阻断面板并返回，不调用 `planTrip`。
  - `#pin-note` 点击委托增加 `clear-invalid` 分支。
- `assets/js/services/planner-service.js`：**未改动**。无效 ID 从未传入服务：`parsePinnedParam` 在解析时已过滤并列入 `invalidIds`，页面只把解析出的有效 `pinnedIds` 传给 `planTrip`（单测「修正-6」验证）。本修正不创建第二套 pinned 状态，不破坏 `parsePinnedParam` 的纯函数特性。
- 版本三文件同步递增至 **`20261109a`**：`assets/js/config.js`（1 处）、`sw.js`（2 处）、`index.html`（19 处），旧版 `20261108a` 残留 0 处。
- 测试文件：新增 `tests/unit/planner-invalid-dest.test.mjs`（7 项）；`tests/e2e/c2a-accept.mjs` 新增 G 组（1440，10 项）与 N 组（390，8 项）；新增证据专项 `tests/e2e/c2a-invalid-evidence.mjs`（27 项，独立运行，不计入套件总数）。

### 已知行为（不在本修正范围内）

- 已保存的旧草案在访问全部无效 URL 时仍会显示（草案是上一次会话的生成结果，不是本次新生成的默认行程）；点击生成仍被阻断；清除无效指定后草案显示恢复。
- 通过选择器新增有效指定时，无效 ID 按 C2-A 既有语义被清除（用户主动修改了指定集合，URL 按情况 B 规则回写为仅有效 ID）。

### 全部回归套件实测统计（通过 / 失败 / 跳过）

| 套件 | 通过 | 失败 | 跳过 | 总数 | 依据 |
|---|---|---|---|---|---|
| 单元测试全套 | 126 | 0 | 0 | 126 | `node --test` 报告：tests 126、pass 126、fail 0、cancelled 0、skipped 0、todo 0 |
| C1 验收 | 50 | 0 | 0 | 50 | `^OK` 行 50，FAIL 行 0 |
| C2-A 验收 | 59 | 0 | 0 | 59 | `^OK` 行 59，FAIL 行 0 |
| cta22 | 42 | 0 | 0 | 42 | `^PASS` 行 42，尾行「2.2验收: 42 通过, 0 失败」 |
| b1 | 19 | 0 | 0 | 19 | ` OK` 行 19，FAIL 行 0 |
| b2 | 24 | 0 | 0 | 24 | ` OK` 行 24，FAIL 行 0 |
| b3 | 24 | 0 | 0 | 24 | ` OK` 行 24，FAIL 行 0 |
| b4 | 44 | 0 | 0 | 44 | ` OK` 行 44，FAIL 行 0 |
| b4-1 | 44 | 0 | 0 | 44 | ` OK` 行 44，FAIL 行 0 |
| b5 | 72 | 0 | 0 | 72 | `^OK` 行 72，尾行「B5 SUMMARY: 72/72 passed；控制台错误 0」 |
| related | 7 | 0 | 0 | 7 | 尾行「RELATED SUMMARY: 7/7 passed (firefox)」 |
| planner-edit | 11 | 0 | 0 | 11 | 尾行「PLANNER-EDIT SUMMARY: 11/11 passed (firefox)」 |
| **套件合计** | **522** | **0** | **0** | **522** | 全部套件 exit 0 |

跳过说明：单元套件由 `node --test` 明确报告 skipped 0；其余 E2E 套件无跳过机制（全部日志中无 "skip" 字样，每项非 OK 即 FAIL，退出码 0），故跳过均为 0，非估算值。

回归日志：`~/workspace/cta_audit/rel-tests/c2afix-cta22.log`、`c2afix-b1.log`、`c2afix-b2.log`、`c2afix-b3.log`、`c2afix-b4.log`、`c2afix-b4-1.log`、`c2afix-b5.log`、`c2afix-related.log`、`c2afix-planner-edit.log`、`c2afix-c1.log`、`c2afix-c2a.log`。

### 新增测试与既有测试分项统计（避免重复计数）

| 类别 | 单元 | C2-A 验收 | 其他套件 | 小计 |
|---|---|---|---|---|
| 既有测试 | 119 | 41 | 337（C1 50 + cta22 42 + b1 19 + b2 24 + b3 24 + b4 44 + b4-1 44 + b5 72 + related 7 + planner-edit 11） | 497 |
| 本修正新增 | 7（`planner-invalid-dest.test.mjs`） | 18（G 组 10 + N 组 8） | 0 | 25 |
| **合计** | **126** | **59** | **337** | **522** |

- 新增 25 项全部通过，失败 0，跳过 0。
- 既有 497 项全部通过，失败 0，跳过 0。
- 证据专项 `c2a-invalid-evidence.mjs`（27 项）独立运行、独立计数，不计入上述 522，避免重复计数；其结果见下两节。

### 三种 URL 状态的实际测试结果

| 状态 | URL 示例 | 测试覆盖 | 结果 |
|---|---|---|---|
| A 全部无效 | `?dest=invalid-a,invalid-b` | 单元 修正-1、修正-7；G1–G4；N1–N3；证据 A 组 11 项 | INVALID_DEST 显示两无效 ID；点击生成无行程（`#plan-list`=0）；清除后 URL 变 `#/planner`，生成恢复 3 天；刷新后错误状态恢复 |
| B 部分无效 | `?dest=west-lake-hangzhou,invalid-a,forbidden-b` | 单元 修正-2、修正-5、修正-6；G5–G7；N4；证据 B 组 8 项 | 西湖保留在指定列表首位；两无效 ID 明确提示；URL 回写为仅 `dest=west-lake-hangzhou`；刷新后西湖仍在；重新生成首日仍为西湖 |
| C 全部有效 | `?dest=yalong-bay,forbidden-city,west-lake-hangzhou` | 单元 修正-3；证据 C 组 8 项；C2-A 原有 F 组（多 pinned 顺序） | 无错误提示；刷新前后 URL 与指定顺序（亚龙湾/故宫博物院/杭州西湖）均不变；生成首三日为亚龙湾/故宫/西湖 |

### 生成阻断时生成器调用次数为 0 的验证证据

方法（`tests/e2e/c2a-invalid-evidence.mjs`）：在浏览器内用计数器包装 `CTA.plannerService.planTrip`（页面生成唯一调用点，`pages-planner.js:453`），再点击「生成行程草案」，读计数器值。日志：`~/workspace/cta_audit/rel-tests/c2afix-evidence.log`，27 项全部通过。

| 场景 | planTrip 调用次数 | 行程列表 | 草案写入 | 结论 |
|---|---|---|---|---|
| A 全部无效，点击生成 | **0** | `#plan-list`=0 | 无（`planDraft` 保持 `null`） | 生成器未被调用，无行程、无草案 |
| A 清除无效指定后，点击生成（对照） | **1** | 3 天行程 | 已写入 | 计数器有效：生成真的发生时计数为 1，排除计数器失效造成的假 0 |
| B 部分无效，点击生成 | **1** | 首日西湖 | 已写入 | 仅有效 ID 进入生成器 |
| C 全部有效，点击生成 | **1** | 首三日亚龙湾/故宫/西湖 | 已写入 | 正常生成不受影响 |

### 刷新前后对照（URL、错误状态、有效指定顺序）

| 状态 | 项目 | 刷新前 | 刷新后 | 是否一致 |
|---|---|---|---|---|
| A 全部无效 | URL | `…/#/planner?dest=invalid-a,invalid-b` | 同左 | 是 |
| A 全部无效 | 错误状态 | INVALID_DEST，列出 invalid-a、invalid-b | 同左 | 是 |
| A 全部无效 | 有效指定 | 无 | 无 | 是 |
| B 部分无效 | URL | `…/#/planner?dest=west-lake-hangzhou`（已回写，仅有效 ID） | 同左 | 是 |
| B 部分无效 | 错误状态 | 西湖在列 + 提示 invalid-a、forbidden-b 已忽略 | 西湖在列，无效提示消失（URL 已不含无效 ID，符合情况 B 规则） | 按规则变化 |
| B 部分无效 | 有效指定顺序 | [杭州西湖] | [杭州西湖] | 是 |
| C 全部有效 | URL | `…/#/planner?dest=yalong-bay,forbidden-city,west-lake-hangzhou` | 同左 | 是 |
| C 全部有效 | 错误状态 | 无错误提示 | 无错误提示 | 是 |
| C 全部有效 | 有效指定顺序 | [亚龙湾，故宫博物院，杭州西湖] | 同左 | 是 |

### 截图

- `~/workspace/cta_audit/shots/c2a-invalid-error-1440.png`、`c2a-invalid-error-390.png`：全部无效 URL 加载后的错误横幅与「清除无效指定」按钮。
- `~/workspace/cta_audit/shots/c2a-invalid-blocked-1440.png`、`c2a-invalid-blocked-390.png`：点击生成后的阻断面板（`#plan-list` 为 0），控制台错误 0，无横向溢出。
- `~/workspace/cta_audit/shots/c2a-invalid-1440.png`、`c2a-invalid-390.png`：G7/N3 后的正常状态（有效指定恢复、行程已生成）。

### 最终 Git 状态（本修正后）

- 分支 `main`；HEAD `9530f69f5720146cf4955ae039ef5234b6571f01`（未移动，未提交）。
- 修改 12 个文件（`git diff --stat`：484 插入，50 删除；C2-A 完成时为 461 插入，50 删除，本修正 +23 行）：`assets/css/main.css`、`assets/js/config.js`、`assets/js/errors.js`、`assets/js/pages-favorites.js`、`assets/js/pages-planner.js`、`assets/js/services/planner-service.js`、`assets/js/ui.js`、`index.html`、`sw.js`、`tests/e2e/smoke-http.mjs`、`tests/e2e/smoke.mjs`、`tests/unit/planner.test.mjs`。
- 未跟踪 8 个文件（C1 的 4 个 + C2-A 的 3 个 + 本修正的 1 个 `tests/e2e/c2a-invalid-evidence.mjs`）：`docs/phase-c-product-roadmap-audit-2026-11.md`（C 审计报告，原样保留）、`docs/phase-c1-planner-integrity-report-2026-11.md`（C1 报告，原样保留）、`docs/phase-c2a-multi-destination-report-2026-11.md`（本报告）、`tests/e2e/c1-accept.mjs`、`tests/e2e/c2a-accept.mjs`、`tests/e2e/c2a-invalid-evidence.mjs`、`tests/unit/planner-multi-pin.test.mjs`、`tests/unit/planner-theme-filter.test.mjs`。
- 暂存区：空。未做 `git reset` / `git clean` / `git checkout` / 任何清理操作。
- 未提交、未推送、未部署；远程 `origin/main` 仍为 `9530f69`，线上仍为版本 `20261105f`，本阶段及本修正改动均未上线。

### 版本同步情况（20261109a）

| 文件 | 位置 | 20261109a 出现次数 | 20261108a 残留 |
|---|---|---|---|
| `assets/js/config.js` | `assetV` | 1 | 0 |
| `sw.js` | `VERSION`（`cta-v1-20261109a`）与 `AV` | 2 | 0 |
| `index.html` | 全部静态资源 `?v=` | 19 | 0 |

三文件一致，旧版残留 0。`data/meta.json` 的 `dataVersion` 未动（数据版本，与资源版本无关；本修正未改目的地数据）。

**完成后停止，等 ChatGPT 最终验收，不进 C2-B，不开始 B6。**
