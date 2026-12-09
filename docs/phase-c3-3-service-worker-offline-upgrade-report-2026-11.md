# C3-3：Service Worker、离线能力与版本升级事务修复报告

- 项目：中国旅行图鉴（China Travel Atlas）
- 阶段：C3-3（本地开发、真实浏览器测试、报告）
- 执行：2026-11-16
- 总设计师：ChatGPT（待验收）
- 本地版本：`20261116b` → **`20261116c`**；线上版本：`20261105f`（未变，未部署）
- 报告与证据：`~/workspace/cta_audit/c3-3/`（`shots/` 截图、`logs/` 日志、`fixtures/` 四个隔离测试站点）

## 一、执行前 Git 状态（2026-11-16 核实）

- 分支 `main`，HEAD `9530f69f5720146cf4955ae039ef5234b6571f01`（与远程 main 一致）
- 已修改 30 个（C1 + C1 修正 + C2-A + C2-A 修正 + C2-B + C3-1 + C3-2 累计），未跟踪 18 个（含 C3-0 报告与简报、C3-1/C3-2 报告、亚丁竖屏图）
- 暂存区空；`git diff --stat`：888 插入 / 282 删除
- 版本三处一致 `20261116b`：config.js 1 处、sw.js 2 处（VERSION + AV）、index.html 19 处 `?v=`
- 执行中未做任何 reset / clean / checkout 覆盖 / restore；未提交、未推送、未部署

## 二、SW 当前架构、问题分析与测试环境

### 2.1 旧架构（C3-0 已核实，执行前复读 sw.js 确认无变）

45 行单文件：`VERSION='cta-v1-<版本>'` 单缓存；install 时 `c.addAll` 原子预缓存 CORE 20 + DATA 6 = 26 个 URL → `skipWaiting`；activate 删所有非当前版本缓存 → `clients.claim`；fetch：导航 network-first（成功时 `c.put('./index.html')`）、其余同源 GET 缓存优先且无运行时写入；图片不进 SW；`index.html` 不在预缓存清单。

### 2.2 六个问题与本轮处理

| # | 问题（C3-0） | 根因 | 本轮处理 |
| --- | --- | --- | --- |
| P1-1 | 离线外壳不可达：首访后离线重载 503 纯文本 | `index.html` 未预缓存；Hash 路由不产生导航请求，首访导航时 SW 尚未接管 | `index.html` 进预缓存（§四）；离线重载恢复（§五） |
| P1-4 | 详情页离线完全不可用 | 分片 JSON 未预缓存且无运行时缓存 | 分片运行时缓存（§六）；未缓存时明确提示而非误导（§六） |
| P1-5 | `addAll` 原子单点失败且静默 | 任一 URL 失败则整个安装失败，无提示 | 逐项预缓存 + 核心/可选区分 + 失败诊断记录（§八） |
| P2-12 | 新版本静默生效，无更新提示 | `skipWaiting` + `claim` 立即接管；app.js 无 updatefound/controllerchange | waiting + 用户确认横幅（§十三） |
| P2-13 | 图片零缓存 | fetch 处理无 `put` | 图片运行时缓存 + FIFO 上限（§七） |
| P3-13 | 非导航请求无离线回退；`caches.match('./')` 兜底恒 miss | 无运行时缓存；`'./'` 从未写入 | 运行时缓存补齐；`'./'` 兜底随 fetch 重写一并移除（C3-0 已确认其恒 miss，属已确认无用代码） |

### 2.3 测试环境（任务书 §三，本阶段先行建立）

- **夹具构建脚本**（新增入仓库测试体系）：`tools/build-fixture.mjs`（零依赖，风格同 `tools/validate-data.mjs`）。从工作树或 git 引用复制站点文件（index.html、sw.js、manifest.json、assets/、data/），支持 `--version` 三处改写（改写后自检旧版残留 0）、`--omit` 删除指定文件（故障注入）、`--force` 覆盖。每次运行现场重建，不依赖任何历史 `/tmp` 内容。
- **共享测试工具**（新增）：`tests/e2e/sw-test-helpers.mjs`——可切换根目录的内置静态服务器（`Cache-Control: no-store`，确保离线行为只来自 SW Cache Storage 而非浏览器 HTTP 缓存；同端口换根目录模拟部署升级）与缓存/SW 状态检查函数（`cacheState` / `swState` / `waitForControlled` / `waitForCacheKey`）。
- **四个隔离测试站点**（`~/workspace/cta_audit/c3-3/fixtures/`，构建日志见 `logs/`）：`site-a`（工作树 `20261116c`，303 文件）、`site-b`（工作树改写为 `20261116c-u`，303 文件）、`site-b-broken`（`20261116c-u` 且缺 `planner-edit.js`，302 文件）、`site-old`（git `9530f69` 的 `20261105f`，302 文件，旧版 `addAll` + `skipWaiting` SW）。
- **测试能力 A–F 全部建立**：A 首次安装与离线重载、B 已访问详情页离线访问、C 已访问图片离线访问、D 新版本正常升级、E 安装失败时旧版本仍可用、F 多客户端升级与控制权切换；另加 G 旧客户端 `20261105f` → 当前版本升级（C3-0 §四设计的方案落地）。
- **环境**：Playwright 自带 Chromium（`chromium.launch()` 不传 executablePath；`/opt/meta-chromium/chrome` 因 Hatch WebGL policy 无法启动，未使用）；真实 `context.setOffline` 切换；SW 测试端口 8127/8128（不与回归服务器冲突）。明确区分：本报告的 SW 结论全部来自真实浏览器交互（`page.keyboard` 真实点击、真实离线切换、Cache Storage 实读），非静态检查。

## 三、新缓存架构

```
浏览器请求（同源 GET）
  ├─ mode=navigate ──► 网络优先 ──► 成功：直接返回（不再把网络版 index.html 写入缓存，见 §十二）
  │                              └─ 失败：取 APP 缓存内 ./index.html（安装成功后必存在）
  │                                     └─ 仍无：503 纯文本（最后兜底，正常情况下不可达）
  ├─ /data/destinations/*.json ──► DATA 缓存优先 ──► 未命中：网络取回，仅 ?v=本版本 且成功时写入
  ├─ 图片（destination=image 或 /assets/img/*）──► IMG 缓存优先 ──► 未命中：网络取回，仅成功时写入，FIFO 上限 80 条
  └─ 其余同源 GET（核心 CSS/JS/基础 JSON）──► APP 缓存优先 ──► 未命中：网络取回，仅 ?v=本版本 且成功时写入

缓存（命名区分版本与资源类型）：
  cta-v1-<AV>-app    版本化：index.html + 核心 CSS/JS + 基础数据 JSON，安装时预缓存 27 项
  cta-v1-<AV>-data   版本化：目的地分片 JSON，运行时缓存（仅成功响应）
  cta-v1-img         不绑定应用版本：图片 URL 无 ?v=、内容稳定，随应用升级保留，FIFO 上限 80 条
  cta-v1-diag        不绑定应用版本：安装失败的结构化诊断记录（上限 5 条），跨版本保留

生命周期：install 逐项预缓存 → 不立即 skipWaiting（新 SW 进入 waiting）
  → 页面提示用户 → 用户确认后发 SKIP_WAITING 消息 → activate 清理旧版本缓存 + clients.claim
  → controllerchange：确认过的标签页刷新一次，其他标签页只显示“已生效”横幅
```

**版本纯净规则**（本轮测试中发现并修复的关键设计，见 §十二）：版本化缓存只写入本版本的 `?v=` 资源；旧 SW 服务新版页面时，网络回退取回的新版内容可以返回给页面，但不得写入旧版缓存，否则离线重载会拿到混合版本。导航请求不再把网络版 `index.html` 写回缓存（预缓存的本版外壳是唯一权威）。

## 四、核心资源与可选资源清单

**核心资源（26 项，安装必需；任一失败则整个安装失败，新版本不激活）**：

| 类别 | 资源 |
| --- | --- |
| HTML 外壳（1） | `./index.html` |
| CSS（1） | `assets/css/main.css?v=<AV>` |
| JS（18） | config、errors、store、ui、data-service；services/weather-service、planner-service、planner-edit、planner-geo、recommendations；pages-home、pages-discover、pages-detail、pages-planner、pages-credits、pages-favorites、router、app（均 `?v=<AV>`） |
| 基础数据（6） | provinces、themes、destinations-index、meta、heroes、news（均 `?v=<AV>`） |

**可选资源（1 项，失败只记警告，不阻断安装）**：`./manifest.json`（PWA 安装提示用；缺失不影响应用运行；运行时不再补写，见 §三版本纯净规则）。

**不进预缓存（运行时缓存）**：目的地分片 `first-batch.json`（96KB，30 条）、`batch2-drafts.json`（32KB，12 条）——按需访问后缓存，避免安装负担与无差别预缓存；图片（268 文件，约 43MB，绝不预缓存）。

## 五、HTML 离线测试结果（§四，sw-offline A 组）

按任务书 8 步真实验证（清站点数据 → 在线首访 → 等 SW 安装激活 → 确认缓存完整 → 断网 → 重载 → 查真实内容与控制台 → 恢复网络），另加浏览器关闭重开验证：

| 检查 | 结果 |
| --- | --- |
| A1 首次安装后 SW 激活且页面受控 | 通过 |
| A2 APP 缓存键 `cta-v1-20261116c-app` 存在 | 通过 |
| A3 APP 预缓存 27 项（含 index.html） | 通过（n=27） |
| A4 离线重载首页渲染真实内容（非 503 文本） | 通过（H1“中国旅行图鉴”+ 轮播） |
| A5 离线提示可见 | 通过 |
| A6 恢复网络后首页正常、离线提示隐藏 | 通过 |
| D1 持久化上下文首次安装受控 | 通过 |
| D2 关闭重开后离线打开首页仍渲染（launchPersistentContext 同 profile 重启） | 通过 |
| D3 持久化场景无页面错误 | 通过 |

注：首访时图片在 SW 接管前已直接走网络加载，未进 SW 缓存（SW 生命周期固有特性，非缺陷）；测试在安装后在线重载一次使图片经受控 SW 入缓存，再断网——真实用户浏览路径。外壳本身不依赖此次重载（A4 在图片入缓存前即已验证通过：内容渲染、非 503）。

## 六、JSON 离线测试结果（§五，sw-offline B 组）

详情页实际需要的 JSON：索引 `destinations-index.json`（已预缓存，用于找 shard 名）+ 对应分片 `data/destinations/<shard>.json`（按需拉取，`data-service.js getById`）。测试目的地：A 张家界、B 西湖（同属 `first-batch`），C 乌镇（`batch2-drafts`，与 A/B 不同分片，保证“未访问”真实有效）：

| 检查 | 结果 |
| --- | --- |
| B1/B2 在线打开详情 A/B | 通过 |
| B3 访问后 `first-batch.json` 已入 DATA 缓存 | 通过 |
| B4/B5 离线重开详情 A/B 仍渲染（含画廊与正文） | 通过 |
| B6 离线未访问详情 C 明确提示“暂时无法加载”（非误导性的“未找到”） | 通过（H1=`暂时无法加载`，含离线说明文案） |
| B7 离线未访问详情 C 无伪造内容（无画廊、无目的地正文） | 通过（gallery=0） |
| B8 恢复网络后详情 C 正常打开 | 通过 |
| B9 访问后 `batch2-drafts.json` 已入 DATA 缓存 | 通过 |

页面改动（`pages-detail.js`，最小范围）：加载失败与“不存在”分开表述——`DATA_NOT_FOUND` 仍为“未找到”，`DATA_LOAD_FAILED` 改为“暂时无法加载”；离线时追加“当前处于离线状态，该目的地的内容尚未缓存；恢复网络后可正常查看。”`DATA_NOT_FOUND` 分支与回归断言原样不变。

## 七、图片缓存测试结果（§六，sw-offline C 组）

| 检查 | 结果 |
| --- | --- |
| C1 首页图片已入 IMG 缓存 | 通过（n=29） |
| C2 离线重载首页轮播图正常显示（naturalWidth>0） | 通过（naturalWidth=660，竖屏图） |
| C3 404 图片不写入 IMG 缓存 | 通过（缓存内无该条目） |
| C4 淘汰测试用图片 URL 充足 | 通过（89 张真实图片 URL） |
| C5 IMG 缓存封顶 80 条（FIFO 淘汰生效） | 通过（拉取 89 张后 n=80） |
| C6 最旧条目已被淘汰（早先缓存的轮播图不在缓存内） | 通过（yading-portrait.webp 已淘汰） |
| C7 最后拉取的图片在缓存内 | 通过 |

策略：只缓存成功响应（`res.ok`，404/失败绝不入缓存）；FIFO 上限 80 条（按 `Cache.keys()` 插入顺序淘汰最旧条目，非严格 LRU，已在代码注释中写明）；命中时直接返回，不重复下载。未改动 `srcset`、懒加载与预加载（C3-0 P1-6 仍属 C3-4，本轮未动）。

## 八、安装失败故障注入结果（§七 7.1，sw-upgrade E 组前半）

故障注入：B 版夹具删除核心文件 `assets/js/services/planner-edit.js`（模拟部署缺文件），从 A 版触发升级：

| 检查 | 结果 |
| --- | --- |
| E2 破损 B 版安装尝试结束且无 waiting worker | 通过（worker 变 redundant） |
| E3 失败后新缓存不存在（未完成安装不留残留） | 通过（新 APP 键 absent；安装失败路径主动删除未完成的新缓存） |
| E4 失败后旧缓存仍在 | 通过 |
| E4b 旧缓存未被新版文件污染（无 `?v=`新版 条目） | 通过（n=27，全为旧版条目；见 §十二） |
| E5 失败后页面仍可工作（首页渲染） | 通过 |
| E6 安装失败有结构化诊断记录（指明缺失文件） | 通过（`cta-v1-diag` 内 `install-failure-20261116c-u`：`["./assets/js/services/planner-edit.js?v=20261116c-u (HTTP 404)"]`） |
| E7 失败后无更新横幅（不提示不存在的版本） | 通过 |

设计要点：逐项 `fetch({cache:'reload'})` + `put` 替代原子 `addAll`；核心失败 → 写诊断记录 → 删未完成新缓存 → 抛错（worker redundant，旧 SW 继续控制）；可选资源（manifest）失败只记 `console.warn`，不阻断安装；失败原因同时 `console.error`。页面侧的 redundant 警告为尽力而为（页面重载后监听即消失，本轮实测 0 次——属预期，非失败；诊断以 `cta-v1-diag` 记录为准）。

## 九、A→B 正常升级结果（§七 7.3，sw-upgrade D 组）

A=`20261116c`，B=`20261116c-u`，同端口切换夹具根目录模拟部署：

| 步骤（任务书 10 步） | 结果 |
| --- | --- |
| 1–2 安装 A，打开两个标签页 | 通过（D1/D2/F1） |
| 3–4 部署 B（隔离测试站点），触发版本检查（`registration.update()` + 重载） | 通过 |
| 5 观察 installing → waiting 状态 | 通过（D3：新 SW 进入 waiting；旧 SW 仍控制） |
| 6 检查用户提示 | 通过（D6/D7：横幅“新版本已准备好，更新后可使用最新内容。”） |
| 7 检查刷新前后页面版本 | 通过（D8：确认后刷新到 B 版） |
| 8 检查旧标签页行为 | 通过（见 §十一 F 组） |
| 9 检查缓存清理结果 | 通过（D9：旧 APP/DATA 键消失；D10：新键生效；IMG 缓存保留） |
| 10 验证新版本完整运行 | 通过（D11 横幅隐藏；G12/G13 功能抽查见 §十） |

## 十、A→B 失败升级结果（§七 7.4，sw-upgrade E 组后半 + G 组）

| 检查 | 结果 |
| --- | --- |
| E8 失败后离线重载仍可用旧版外壳 | 通过（assetV=`20261116c`，首页渲染） |
| E9 修复部署后可再次尝试升级（进入 waiting） | 通过 |
| E10 重试后横幅显示 | 通过 |
| E11 重试升级成功 | 通过 |
| G1–G4 旧版 `20261105f` 安装受控、旧式缓存键 `cta-v1-20261105f`、旧页面无横幅元素 | 通过 |
| G5–G7 部署新版后新 SW 进入 waiting，旧缓存仍在、新缓存已安装 | 通过 |
| G8 新版页面显示更新横幅 | 通过 |
| G9–G11 确认后切到当前版本，旧式缓存键已清理，新缓存生效 | 通过 |
| G12/G13 升级后发现页筛选、详情页正常 | 通过 |

无混合状态：失败升级全程未出现“页面已切到 B 但缓存只有不完整 B 资源”的状态（E3/E4/E4b/E8 联合证明）；正常升级在确认前旧缓存完整、确认后旧缓存清理（D5/D9）。

## 十一、多标签页客户端验证（§七 F 组）

| 检查 | 结果 |
| --- | --- |
| F1 第二标签页打开发现页（A 版） | 通过 |
| F2 其他标签页未被强制刷新（`window.__noReload` 标记仍在） | 通过 |
| F3 其他标签页仍跑旧版 JS（assetV=`20261116c`） | 通过 |
| F4 其他标签页显示“已生效”横幅而非自动刷新 | 通过（文案“新版本已生效，刷新页面即可使用。”） |
| F5 其他标签页确认刷新后切到 B 版 | 通过 |

机制：确认页在 `sessionStorage` 置 `cta.swUpdateAccepted=1` 后发 `SKIP_WAITING`；`controllerchange` 时仅持有该标记的标签页刷新一次（`refreshing` 标志防重复刷新），其余标签页只显示横幅。`sessionStorage` 按标签页隔离，天然区分确认页与旁观页。

## 十二、缓存清理与旧版本保护证据

- **安装失败不清理旧缓存**：E3/E4——破损 B 版安装失败后，新缓存不存在、旧缓存完整；清理只发生在 `activate`，而安装失败的 worker 永远到不了 `activate`。
- **激活前不清理**：D5/G6——新 SW 在 waiting 期间，旧缓存键一直存在。
- **激活后清理**：D9/G10——确认激活后，旧 APP/DATA 键（含旧式无后缀名 `cta-v1-20261105f`）消失；IMG 缓存（不绑定版本）与 DIAG 缓存（诊断记录）保留。
- **版本纯净（本轮测试中发现的真实缺陷，已修复）**：首版实现中，fetch 回退把网络取回的任意版本文件写入当前缓存，且导航成功时把网络版 `index.html` 写回缓存；E8 首跑失败（离线重载 assetV 为新版 `20261116c-u`，旧版外壳被污染）。修复：版本化缓存只写入本版本 `?v=` 资源（`shouldCache`）；导航不再写回 `index.html`（预缓存的本版外壳是唯一权威）。修复后 E4b/E8 通过。另注：旧版 SW（`20261105f`）本身有导航写回行为，迁移窗口内旧缓存的 `index.html` 可能被新版覆盖；一旦新 SW 激活，旧缓存整体删除，污染自行消除，无需额外处理。
- **残留边界（已识别，如实记录）**：确认激活后，某旧标签页若在刷新前离线且请求旧版未缓存资源，会失败（旧缓存已删）；在线时网络回退可救。该窗口只影响“已确认升级但尚未刷新的旧标签页 + 离线”组合，且页面会显示明确的加载失败提示而非静默错误；标准 activate 清理均有此特性，本轮不做超规的 N-1 缓存保留。

## 十三、用户更新提示与刷新行为

- **横幅 UI**（`index.html` + `main.css` + `app.js`）：平时 `hidden`，位于顶栏下方（文档流内，不遮挡内容）；品牌绿底白字，`role="status"` 供读屏播报；两按钮“立即更新/稍后”（已生效态为“刷新页面/稍后”）。1440 与 390 截图已目视核对（§十五）。
- **首装**：加载时无旧 controller，新 SW 直接激活，不显示横幅、不自动刷新（`hadControllerAtLoad` 区分）。
- **更新**：新 SW 进入 waiting 后显示横幅；用户点击“立即更新”才发 `SKIP_WAITING`；`controllerchange` 后仅确认页刷新一次。
- **不强制刷新**：未确认的标签页（含正在填写规划内容的页面）只显示横幅，绝不自动刷新；规划草案在 `localStorage`，刷新本身不丢草案，但仍须用户确认才刷新（F2/F3/F4 实测）。
- **防循环刷新**：`refreshing` 标志 + `sessionStorage` 标记一次性消费（刷新后删除）；`controllerchange` 重复触发不会重复刷新。
- **检查时机**：导航时浏览器自动检查；另在页面重新可见时主动 `registration.update()`（Hash 导航不触发浏览器自动检查）。

## 十四、全套回归结果

**官方回归 659/659 全过**（2026-11-16 11:21–11:34，单元 + 15 套件，服务器 8130/8124/8125/8126）：

| 套件 | 结果 | 计数方式 |
| --- | --- | --- |
| 单元测试 | 146/146，0 失败 0 跳过 | `node --test` 汇总行 |
| c1-accept | 50/50 | 汇总行 |
| c2a-accept | 59/59 | 汇总行 |
| c2a-invalid-evidence | 27/27 | 汇总行 |
| c2b-accept | 38/38 | 汇总行 |
| cta22-accept | 42/42 | 汇总行 |
| b1-accept | 19，0 FAIL | OK 行 |
| b2-accept | 24，0 FAIL | OK 行 |
| b3-accept | 28，0 FAIL | OK 行 |
| b4-accept | 44，0 FAIL | OK 行 |
| b4-1-accept | 44，0 FAIL | OK 行 |
| b5-accept | 72/72 | 汇总行 |
| related | 7/7 | 汇总行 |
| planner-edit | 11/11 | 汇总行 |
| smoke-http | 24/24 | 汇总行 |
| smoke | 24/24 | 汇总行 |
| 数据校验 | validate-data 0 错误 / 42 警告（非阻塞，恒有）；audit-candidates 全部通过 | 工具输出 |

**本轮新增 SW 套件（清单外，独立计数）**：sw-offline **27/27**（A/B/C/D 组，见 §五–§七），sw-upgrade **43/43**（D/E/F/G 组，见 §八–§十一）。两套件在回归脚本内同样 exit 0（自带服务器与夹具，不依赖回归服务器）。

**清单外其余套件**：lightbox-focus 17/17 通过；weather-off 7/7 通过；perf-images exit 0（`imgBytesKB=0` 为已知统计口径问题，请求数 9/11/5 为真实）。**sw-offline 从 C3-0–C3-2 的“启动即崩（夹具丢失）”变为 27/27 通过**，是本轮夹具重建的直接结果。

**仍失败的 6 项（逐条对照 C3-0/C3-1/C3-2 的 FAIL 行，完全一致，无新增产品缺陷）**：k80-equiv（等 `.hero-img` 超时，已删旧 UI）；gallery 8/9（FAIL“放大层打开且显示原图”，夹具图断言）；discover-state（等 `#home-body .dest-card` 超时，B1 前结构）；url-sync 11/13（2 FAIL 为“非法参数按空处理”与“清除筛选后 URL 恢复”，同前）；ux-improve（等 `#home-body .card-grid` 超时）；ui-upgrade（等 `.hero-eyebrow` 超时）。分类：过期测试断言 / 测试夹具问题，属 C3-6 范围。

**控制台与溢出**：SW 套件全程 0 未捕获页面错误、0 非网络类控制台错误（“Failed to load resource”网络通知为离线/404 探针与破损夹具的预期产物，已单独计数说明：sw-offline 2 条、sw-upgrade 1 条）；回归各套件“全程零控制台/页面错误”项全部通过；横向溢出 0（b5 等套件内断言）。

## 十五、关键截图、日志及脚本路径

证据目录 `~/workspace/cta_audit/c3-3/`（`shots/` 5 张、`logs/` 探针与回归日志、`fixtures/` 4 个隔离测试站点、`run-regression.sh`）：

| 截图 | 内容 | 目视结论 |
| --- | --- | --- |
| `shots/c33-offline-home-390.png` | 离线首页 390 | 亚丁竖屏图、H1、离线提示完整显示 |
| `shots/c33-offline-detail-390.png` | 离线详情页 390（西湖） | 画廊、缩略图、正文、信息表完整显示 |
| `shots/c33-offline-detail-unvisited-390.png` | 离线未访问详情页 390（乌镇） | H1“暂时无法加载”+ 离线说明 + 返回链接，无伪造内容 |
| `shots/c33-update-banner-1440.png` | 更新横幅 1440 | 绿底横幅“新版本已准备好…”+ 立即更新/稍后，布局正常 |
| `shots/c33-update-banner-390.png` | 更新横幅 390 | 文案与按钮换行显示，无横向溢出 |

关键脚本：`tools/build-fixture.mjs`（夹具构建器）、`tests/e2e/sw-test-helpers.mjs`（静态服务器与状态检查）、`tests/e2e/sw-offline.mjs`（重写，27 项）、`tests/e2e/sw-upgrade.mjs`（新增，43 项）。日志：`logs/c33-sw-offline-run5.log`、`logs/c33-sw-upgrade-run2.log`（最终通过轮次）、`logs/c33-regression-summary.log`、`logs/c33-unit.log`、`logs/c33-validate-data.log`、`logs/c33-audit-candidates.log`。

## 十六、未验证事项和遗留问题

1. **真实线上升级未观测**：本轮升级验证全部在隔离夹具站点完成；正式部署后 `20261105f` → 新版的真实用户升级路径仍需部署后观测（线上未部署，无法提前验证）。
2. **K80 真机未验证**：本轮全部为桌面 Chromium 模拟视口；真机 SW 行为、存储配额、后台更新仍待 K80 实测。
3. **首访图片缓存缺口（SW 生命周期固有特性）**：首访时图片在 SW 接管前已直接走网络加载，未进 SW 缓存；需一次受控加载后才入缓存。外壳与数据不受影响（预缓存）。如需闭环须预缓存轮播图（增安装负担），待总设计师定夺是否立项。
4. **旧标签页离线窗口**：见 §十二残留边界（已确认升级但尚未刷新的旧标签页 + 离线 + 旧版未缓存资源）。
5. **真实移动网络与存储配额**：IMG 缓存上限为条目数（80 条），未做字节配额；弱网下的安装耗时与 `QuotaExceededError` 处理未实测。
6. **读屏人工走查未做**：更新横幅的 `role="status"` 播报未经 VoiceOver/TalkBack 人工验证（程序侧已验证横幅显示与按钮操作）。
7. **清单外 6 套件失败**：与 C3-0/C3-1/C3-2 同因（过期选择器/夹具丢失），属 C3-6 范围，本轮只重建了 SW 夹具，未修其他套件。
8. **第 2 张轮播图重复下载仍存在**（C3-0 P1-6）：属 C3-4 范围，本轮未动（IMG 缓存会缓存两版，离线时不重复下载，但首次仍有重复）。

## 十七、最终 Git 状态（报告写完后复核）

- 分支 `main`，HEAD `9530f69f5720146cf4955ae039ef5234b6571f01`（未变）
- 已修改 30 个（与执行前数量相同；本轮改动的 7 个已跟踪文件——`sw.js`、`assets/js/app.js`、`assets/js/config.js`、`assets/js/pages-detail.js`、`assets/css/main.css`、`index.html`、`tests/e2e/sw-offline.mjs`——执行前已在修改列表中，无新增已跟踪修改文件）
- 未跟踪 22 个（执行前 18 个 + 本轮新增 4 个：`tools/build-fixture.mjs`、`tests/e2e/sw-test-helpers.mjs`、`tests/e2e/sw-upgrade.mjs`、本报告）
- 暂存区空；`git diff --stat`：1284 插入 / 382 删除（执行前 888/282；差值 +396/+100 即本轮对已跟踪文件的改动）
- 既有未提交修改与未跟踪文件全部保留，无意外变化；未提交、未推送、未部署；测试服务器已关闭

## 十八、本地版本与线上版本

- 本地版本：`20261116c`（config.js `assetV` 1 处、sw.js `AV` 1 处、index.html 19 处 `?v=` 三处一致，旧版残留 0）
- 注：sw.js 的版本出现次数由 2（旧结构 `VERSION` + `AV`）变为 1（新结构单一 `AV` 常量，缓存名均由此派生）；版本同步规则仍为“三处一致、旧版残留 0”，计数口径随结构变化。
- 线上版本：`20261105f`（未变；GitHub Pages 仍为 2026-11-06 正式发布基线）
- 本阶段完成后停止，等 ChatGPT 验收；不进 C3-4，不启动 B6，不部署。
