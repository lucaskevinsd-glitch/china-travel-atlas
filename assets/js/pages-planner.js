(function () {
  window.CTA = window.CTA || {};
  CTA.pages = CTA.pages || {};
  CTA.pages.planner = async function (el, params) {
    const esc = CTA.ui.esc;
    const today = new Date().toISOString().slice(0, 10);
    el.innerHTML =
      '<div class="page-head"><p class="kicker">Planner · 旅行规划</p><h1>旅行规划</h1>' +
      '<p class="page-lede">按出发日期、天数、主题与季节生成逐日行程草案，支持指定必去目的地与顺路距离检测。</p></div>' +
      '<div id="pin-note"></div>' +
      '<form id="plan-form" class="filter-form plan-form">' +
      '<label>出发日期<input type="date" id="p-date" value="' + today + '" required></label>' +
      '<label>天数<input type="number" id="p-days" min="1" max="30" value="3" required></label>' +
      '<label>主题偏好<select id="p-theme"><option value="">不限</option></select></label>' +
      '<label>季节<select id="p-season"><option value="">不限</option><option value="spring">春季</option><option value="summer">夏季</option><option value="autumn">秋季</option><option value="winter">冬季</option></select></label>' +
      '<button type="submit">生成行程草案</button></form>' +
      /* C2-A：规划器内目的地选择器（搜索/添加/移除/排序/计数/冲突），B9 新增从收藏一键导入与清晰状态层次。 */
      '<section class="pin-picker" aria-label="指定目的地">' +
      '<div class="pin-picker-head"><div><h3>指定目的地</h3>' +
      '<p class="muted pin-picker-sub">可指定多个必去目的地，按所列顺序优先安排；其余天数按主题与季节自动补全。</p></div>' +
      '<div class="pin-picker-tools">' +
      '<button type="button" data-act="sort-pins-geo" id="pin-sort-geo" hidden title="以第 1 站为起点，按 Haversine 直线距离最近邻重排">按直线距离顺路排序</button>' +
      '<button type="button" data-act="import-favs" id="pin-import-favs" hidden>从收藏导入</button>' +
      '<button type="button" data-act="clear-pins" id="pin-clear-all" disabled>全部取消</button>' +
      '</div></div>' +
      '<label class="pin-search-label">搜索目的地<input type="search" id="pin-search" placeholder="输入名称、城市或省份，如 西湖、九寨沟" autocomplete="off"></label>' +
      '<div id="pin-search-results" class="pin-search-results"></div>' +
      '<div id="pin-list"></div>' +
      '<p id="pin-count" class="muted pin-count-line"></p>' +
      '</section>' +
      '<div id="saved-plans-box"></div>' +
      '<div id="plan-result"></div>';
    const result = el.querySelector('#plan-result');
    let index = [];
    let coordMap = {};
    /* B4：地理提示的会话内状态（不持久化、不改行程数据结构）。
       dismissedGeo：用户点“知道了”的提示键；reorderHiddenSig：用户暂不调整的重排建议对应的行程签名。 */
    /* C2-B-3：「知道了」关闭状态持久化（版本化 localStorage 键，与 cta.store.v1 分离，不污染已有 store）。
     * 持久化键 = 行程签名（目的地 ID 序列，不含日期）+ '|' + 提示键：同一路线再次生成时关闭仍有效；
     * 路线改变（不同目的地/顺序）时旧关闭不误伤新提示；日期改变不影响签名。
     * 无时间过期：用户清除浏览器本地数据后提示可重新出现。
     * 提示规则或键格式发生实质变化时换版本键（v1→v2），旧记录自然失效。
     * 存储不可用或数据损坏时降级为会话内内存 Set，页面正常使用。 */
    const GEO_DISMISS_KEY = 'cta.geoDismissed.v1';
    function loadDismissedGeo() {
      try {
        const raw = localStorage.getItem(GEO_DISMISS_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return new Set(Array.isArray(arr) ? arr.filter(function (x) { return typeof x === 'string'; }) : []);
      } catch (e) { return new Set(); }
    }
    function saveDismissedGeo() {
      try { localStorage.setItem(GEO_DISMISS_KEY, JSON.stringify(Array.from(dismissedGeo))); } catch (e) { /* 存储不可用时仅内存保留 */ }
    }
    function geoDismissKey(plan, issueKey) { return planSignature(plan) + '|' + issueKey; }
    let dismissedGeo = loadDismissedGeo();
    let reorderHiddenSig = null;
    let lastReorder = null;
    let lastSavedText = null;
    try {
      const [idx, themesDoc] = await Promise.all([CTA.dataService.loadIndex(), CTA.dataService.loadThemes()]);
      index = idx;
      /* B4：坐标来自索引 location（B4 由 shard 坐标带入索引）；缺失则为 null，检测时标记为无法计算。 */
      index.forEach(d => { coordMap[d.id] = CTA.plannerGeo ? CTA.plannerGeo.coordOf(d) : null; });
      const sel = el.querySelector('#p-theme');
      themesDoc.themes.forEach(t => {
        const o = document.createElement('option'); o.value = t.id; o.textContent = t.label; sel.appendChild(o);
      });
    } catch (e) { result.innerHTML = CTA.ui.errorBox('DATA_LOAD_FAILED'); return; }

    /* C2-A：解析 ?dest=（逗号分隔多目的地，顺序保留；路由已把 hash 查询串解析进 params 普通对象，
     * 重复键只留最后一个，故多目的地须用单个 dest 参数逗号分隔）。
     * 每个 ID 须在正式索引中存在；重复去重；无效 ID 收集后由 renderPinNote 统一说明，不静默忽略。
     * pin 来源为 URL，刷新即重新解析，不会丢失。 */
    let pinnedIds = [];
    let invalidDestIds = [];
    if (params && typeof params.dest === 'string' && params.dest) {
      const parsed = CTA.plannerService.parsePinnedParam(params.dest, index);
      pinnedIds = parsed.pinnedIds;
      invalidDestIds = parsed.invalidIds;
    }
    /* B32：支持从分享链接或首页经典路线卡片带入 days / date 参数 */
    if (params && params.days) {
      const dNum = parseInt(params.days, 10);
      if (dNum >= 1 && dNum <= 30) el.querySelector('#p-days').value = String(dNum);
    }
    if (params && typeof params.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) {
      el.querySelector('#p-date').value = params.date;
    }
    function pinnedDests() {
      return pinnedIds.map(id => index.filter(d => d.id === id)[0]).filter(Boolean);
    }
    /* C2-A 修正：把当前指定状态写回 URL（history.replaceState，不触发 hashchange，不重渲染）。
     * 刷新/直接访问时从 URL 恢复同一状态。
     * 有有效指定时只写有效 ID（部分无效的 ID 不保留，符合情况 B 规则）；
     * 无有效指定但有无效 ID 时保留无效 ID（全部无效的错误状态须经刷新恢复，符合情况 A 规则），
     * 直到用户主动清除无效指定。 */
    function syncPinUrl() {
      try {
        let hash = '#/planner';
        if (pinnedIds.length) hash = '#/planner?dest=' + pinnedIds.map(encodeURIComponent).join(',');
        else if (invalidDestIds.length) hash = '#/planner?dest=' + invalidDestIds.map(encodeURIComponent).join(',');
        history.replaceState(null, '', hash);
      } catch (e) { /* 不支持时忽略，URL 不同步但页面状态正常 */ }
    }
    function clearAllPins() {
      pinnedIds = [];
      invalidDestIds = [];
      renderPinUI();
    }
    /* C2-A 修正：清除无效指定（用户主动操作）。清除后 URL 不再含无效 ID，恢复普通规划。 */
    function clearInvalid() {
      invalidDestIds = [];
      renderPinUI();
      if (currentPlan) renderPlan(currentPlan, lastSavedText, null);
      else result.innerHTML = '<p class="muted">还没有行程草案，填写上方表单生成。</p>';
    }
    /* C1 修正 + C2-A：pinned 与主题/季节冲突说明。pinned 仍优先安排、不参与池筛选、不自动取消；
     * 其余目的地继续遵守硬约束。横幅随主题/季节下拉实时更新；取消指定后恢复纯筛选。
     * 单目的地文案与 C1 完全一致（C1 验收断言依赖）；多目的地时列出各名称与逐项冲突。 */
    function renderPinNote() {
      const dests = pinnedDests();
      const noteEl = el.querySelector('#pin-note');
      if (!dests.length) {
        noteEl.innerHTML = invalidDestIds.length
          ? CTA.ui.errorBox('INVALID_DEST') +
            '<p class="muted">链接中的目的地 ID「' + invalidDestIds.map(esc).join('、') + '」不存在或尚未发布，无法按指定生成行程；清除无效指定后可恢复普通规划。</p>' +
            '<p><button type="button" data-act="clear-invalid">清除无效指定</button></p>'
          : '';
        return;
      }
      const theme = el.querySelector('#p-theme').value;
      const season = el.querySelector('#p-season').value;
      const cancel = ' <button type="button" data-act="clear-pin">✕ ' + (dests.length > 1 ? '全部取消' : '取消指定') + '</button>';
      if (dests.length === 1) {
        const pinnedDest = dests[0];
        const themeBad = theme && (pinnedDest.themes || []).indexOf(theme) === -1;
        const seasonBad = season && (pinnedDest.bestSeasons || []).indexOf(season) === -1;
        const link = '<a href="#/dest/' + encodeURIComponent(pinnedDest.id) + '">' + esc(pinnedDest.name) + '</a>';
        if (!themeBad && !seasonBad) {
          noteEl.innerHTML =
            '<p class="plan-status" role="status">已指定目的地：' + link + '（再次生成时将作为行程首日）' + cancel + '</p>';
        } else {
          const bad = [];
          if (themeBad) bad.push('「' + esc(themeLabel(theme)) + '」主题');
          if (seasonBad) bad.push('「' + esc(CTA.ui.seasonLabel(season)) + '」');
          noteEl.innerHTML =
            '<p class="plan-status" role="status">已指定目的地：' + link + '。该目的地不符合当前' + bad.join('与') +
            '，仍会优先安排在首日；其余目的地按' + bad.join('与') + '筛选。' + cancel + '</p>';
        }
      } else {
        const names = dests.map(d => '<a href="#/dest/' + encodeURIComponent(d.id) + '">' + esc(d.name) + '</a>').join('、');
        const conflicts = [];
        dests.forEach(d => {
          if (theme && (d.themes || []).indexOf(theme) === -1) conflicts.push(esc(d.name) + '不符合「' + esc(themeLabel(theme)) + '」主题');
          if (season && (d.bestSeasons || []).indexOf(season) === -1) conflicts.push(esc(d.name) + '不符合「' + esc(CTA.ui.seasonLabel(season)) + '」');
        });
        const scope = [];
        if (theme) scope.push('「' + esc(themeLabel(theme)) + '」主题');
        if (season) scope.push('「' + esc(CTA.ui.seasonLabel(season)) + '」');
        let text = '已指定 ' + dests.length + ' 个目的地：' + names + '。';
        if (conflicts.length) {
          text += conflicts.join('；') + '。指定目的地仍会按所列顺序优先安排在前；其余目的地按' + (scope.length ? scope.join('与') : '所选条件') + '筛选。';
        } else {
          text += '将按所列顺序优先安排。';
        }
        noteEl.innerHTML = '<p class="plan-status" role="status">' + text + cancel + '</p>';
      }
      if (invalidDestIds.length) {
        noteEl.innerHTML += '<p class="muted">链接中有 ' + invalidDestIds.length + ' 个目的地 ID 不存在或尚未发布，已忽略：' + invalidDestIds.map(esc).join('、') + '。</p>';
      }
    }
    /* C2-A：选择器面板的已指定列表（含逐项冲突、上移/下移/移除）与计数行。 */
    function renderPinList() {
      const listEl = el.querySelector('#pin-list');
      const dests = pinnedDests();
      if (!dests.length) {
        listEl.innerHTML = '<p class="muted">尚未指定目的地，可从上方搜索添加，或从收藏页选择后跳转过来。</p>';
      } else {
        const theme = el.querySelector('#p-theme').value;
        const season = el.querySelector('#p-season').value;
        listEl.innerHTML = '<ol class="pin-list">' + dests.map((d, i) => {
          const bad = [];
          if (theme && (d.themes || []).indexOf(theme) === -1) bad.push('不符合「' + esc(themeLabel(theme)) + '」主题');
          if (season && (d.bestSeasons || []).indexOf(season) === -1) bad.push('不符合「' + esc(CTA.ui.seasonLabel(season)) + '」');
          return '<li class="pin-row"><span class="pin-no">' + (i + 1) + '</span>' +
            '<a class="pin-name" href="#/dest/' + encodeURIComponent(d.id) + '">' + esc(d.name) + '</a>' +
            '<span class="pin-loc muted">' + esc(d.province) + ' · ' + esc(d.city) + '</span>' +
            (bad.length ? '<span class="pin-conflict">' + bad.join('，') + '</span>' : '') +
            '<span class="pin-row-actions">' +
            '<button type="button" data-act="pin-up" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="上移' + esc(d.name) + '">↑</button>' +
            '<button type="button" data-act="pin-down" data-i="' + i + '"' + (i === dests.length - 1 ? ' disabled' : '') + ' aria-label="下移' + esc(d.name) + '">↓</button>' +
            '<button type="button" data-act="pin-remove" data-i="' + i + '" aria-label="移除' + esc(d.name) + '">✕</button>' +
            '</span></li>';
        }).join('') + '</ol>';
      }
      updatePinCount();
    }
    function updatePinCount() {
      const n = pinnedIds.length;
      const days = parseInt(el.querySelector('#p-days').value, 10) || 0;
      let text = '已指定 ' + n + ' 个目的地' + (n ? ' · 每个至少 1 天，最少需要 ' + n + ' 天' : '') + ' · 行程 ' + (days || '—') + ' 天。';
      if (n && days && n > days) text += ' 指定数量超过行程天数，生成时将提示减少指定或增加天数。';
      el.querySelector('#pin-count').textContent = text;
      const clearBtn = el.querySelector('#pin-clear-all');
      if (clearBtn) clearBtn.disabled = n === 0 && invalidDestIds.length === 0;
      const sortBtn = el.querySelector('#pin-sort-geo');
      if (sortBtn) sortBtn.hidden = n < 3 || !CTA.plannerGeo || typeof CTA.plannerGeo.optimizePinOrder !== 'function';
      const importBtn = el.querySelector('#pin-import-favs');
      if (importBtn && CTA.store && typeof CTA.store.getFavorites === 'function') {
        const favs = CTA.store.getFavorites().filter(id => index.some(d => d.id === id) && pinnedIds.indexOf(id) === -1);
        importBtn.hidden = favs.length === 0;
        if (favs.length) importBtn.textContent = '从收藏导入 (' + favs.length + ')';
      }
    }
    /* C2-A：选择器搜索（名称/城市/省份子串匹配，最多 8 条；已指定的显示“已指定”不可重复添加）。 */
    function renderSearchResults(q) {
      const box = el.querySelector('#pin-search-results');
      const query = (q || '').trim();
      if (!query) { box.innerHTML = ''; return; }
      const all = index.filter(d => d.name.indexOf(query) !== -1 || d.city.indexOf(query) !== -1 || d.province.indexOf(query) !== -1);
      const hits = all.slice(0, 8);
      if (!hits.length) { box.innerHTML = '<p class="muted">没有找到包含「' + esc(query) + '」的目的地。</p>'; return; }
      box.innerHTML = '<ul class="pin-search-list">' + hits.map(d => {
        const already = pinnedIds.indexOf(d.id) !== -1;
        return '<li><span><strong>' + esc(d.name) + '</strong> <span class="muted">' + esc(d.province) + (d.city && d.city !== d.province ? ' · ' + esc(d.city) : '') + '</span></span>' +
          '<button type="button" data-act="pin-add" data-id="' + esc(d.id) + '"' + (already ? ' disabled' : '') + '>' + (already ? '已指定' : '＋ 添加') + '</button></li>';
      }).join('') + '</ul>' + (all.length > 8 ? '<p class="muted">共 ' + all.length + ' 个结果，仅显示前 8 个，可输入更具体的名称。</p>' : '');
    }
    function renderPinUI() {
      renderPinNote();
      renderPinList();
      syncPinUrl();
    }
    renderPinUI();
    el.querySelector('#p-theme').addEventListener('change', renderPinUI);
    el.querySelector('#p-season').addEventListener('change', renderPinUI);
    el.querySelector('#p-days').addEventListener('input', updatePinCount);
    el.querySelector('#pin-note').addEventListener('click', function (e) {
      if (e.target.closest('[data-act="clear-pin"]')) clearAllPins();
      else if (e.target.closest('[data-act="clear-invalid"]')) clearInvalid();
    });
    el.querySelector('.pin-picker').addEventListener('input', function (e) {
      if (e.target.id === 'pin-search') renderSearchResults(e.target.value);
    });
    el.querySelector('.pin-picker').addEventListener('click', function (e) {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const act = btn.getAttribute('data-act');
      const i = parseInt(btn.getAttribute('data-i'), 10);
      if (act === 'pin-add') {
        const id = btn.getAttribute('data-id');
        if (id && pinnedIds.indexOf(id) === -1) {
          pinnedIds.push(id);
          invalidDestIds = [];
          renderPinUI();
          renderSearchResults(el.querySelector('#pin-search').value);
        }
      } else if (act === 'pin-remove') {
        pinnedIds.splice(i, 1);
        invalidDestIds = [];
        renderPinUI();
      } else if (act === 'pin-up' && i > 0) {
        const t = pinnedIds[i - 1]; pinnedIds[i - 1] = pinnedIds[i]; pinnedIds[i] = t;
        invalidDestIds = [];
        renderPinUI();
      } else if (act === 'pin-down' && i < pinnedIds.length - 1) {
        const t = pinnedIds[i + 1]; pinnedIds[i + 1] = pinnedIds[i]; pinnedIds[i] = t;
        invalidDestIds = [];
        renderPinUI();
      } else if (act === 'import-favs') {
        if (CTA.store && typeof CTA.store.getFavorites === 'function') {
          const favs = CTA.store.getFavorites().filter(id => index.some(d => d.id === id) && pinnedIds.indexOf(id) === -1);
          if (favs.length) {
            pinnedIds = pinnedIds.concat(favs);
            invalidDestIds = [];
            renderPinUI();
            renderSearchResults(el.querySelector('#pin-search').value);
            CTA.ui.toast('已导入 ' + favs.length + ' 个收藏目的地');
          }
        }
      } else if (act === 'sort-pins-geo') {
        if (pinnedIds.length >= 3 && CTA.plannerGeo && typeof CTA.plannerGeo.optimizePinOrder === 'function') {
          const res = CTA.plannerGeo.optimizePinOrder(pinnedIds, coordMap);
          if (res.changed && res.savedKm > 0) {
            pinnedIds = res.order;
            invalidDestIds = [];
            renderPinUI();
            CTA.ui.toast('已按直线距离顺路重排（约减少 ' + res.savedKm + ' 公里跨度）');
          } else {
            CTA.ui.toast('当前指定顺序已基本顺路，无需调整');
          }
        }
      } else if (act === 'clear-pins') {
        clearAllPins();
      }
    });

    let currentPlan = null;

    function planSignature(plan) {
      return (plan.itinerary || []).map(d => d.destinationId).join(',');
    }
    /* B4：地理提示 HTML。level 标签：info=提示、warn=注意、severe=严重。 */
    function geoLevelLabel(level) {
      return level === 'severe' ? '严重' : level === 'warn' ? '注意' : '提示';
    }
    function geoHintHtml(issue) {
      return '<div class="geo-hint geo-' + issue.level + '" data-geo-key="' + esc(issue.key) + '">' +
        '<span class="geo-hint-title"><span class="geo-level">' + geoLevelLabel(issue.level) + '</span>' + esc(issue.title) + '</span>' +
        '<span class="geo-hint-detail">' + esc(issue.detail) + '</span>' +
        '<span class="geo-hint-sugg">' + esc(issue.suggestion) + '</span>' +
        '<button type="button" data-act="dismiss-geo" data-key="' + esc(issue.key) + '" aria-label="忽略此提示">知道了</button></div>';
    }

    function timeLabel(iso) {
      try { return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
    }
    function destOptions(selected) {
      return '<option value="">请选择目的地</option>' + index.map(d =>
        '<option value="' + esc(d.id) + '"' + (d.id === selected ? ' selected' : '') + '>' + esc(d.name) + '</option>').join('');
    }
    function saveEdited(plan) {
      const now = new Date().toISOString();
      const ok = CTA.store.setPlanDraft({ savedAt: now, plan: plan, edited: true, editedAt: now });
      currentPlan = plan;
      renderPlan(plan, ok ? '已保存 ' + timeLabel(now) : null, ok ? null : 'PLAN_SAVE_FAILED');
    }
    /* B9：快捷灵感模板（基于正式已发布索引，仅展示真实存在的目的地，一键填充并生成）。 */
    const PLAN_PRESETS = [
      { title: '江南诗画 3 日', sub: '西湖 · 乌镇 · 拙政园', days: 3, ids: ['west-lake-hangzhou', 'wuzhen', 'suzhou-humble-garden'] },
      { title: '川西秘境 5 日', sub: '九寨沟 · 稻城亚丁', days: 5, ids: ['jiuzhaigou', 'daocheng-yading'] },
      { title: '古都人文 4 日', sub: '故宫 · 平遥古城 · 兵马俑', days: 4, ids: ['forbidden-city', 'pingyao-ancient-city', 'terracotta-army'] },
      { title: '丝路大漠 5 日', sub: '张掖丹霞 · 鸣沙山月牙泉 · 莫高窟', days: 5, ids: ['zhangye-danxia', 'mingsha-crescent-lake', 'mogao-caves'] },
    ];
    /* B22：生成标准 RFC 5545 .ics 日历文件并触发浏览器下载，零外部依赖、支持苹果/谷歌/手机日历直接导入。 */
    function buildPlanIcs(plan) {
      const days = plan.itinerary || [];
      const pad = n => String(n).padStart(2, '0');
      const nextDateStr = iso => {
        const dt = new Date(iso + 'T00:00:00Z');
        dt.setUTCDate(dt.getUTCDate() + 1);
        return dt.getUTCFullYear() + pad(dt.getUTCMonth() + 1) + pad(dt.getUTCDate());
      };
      const icsEsc = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
      const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
      const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//China Travel Atlas//Planner//ZH', 'CALSCALE:GREGORIAN'];
      days.forEach((day, i) => {
        const dStr = String(day.date || '').replace(/-/g, '');
        if (dStr.length !== 8) return;
        const entry = index.find(x => x.id === day.destinationId);
        const loc = entry ? (entry.province + (entry.city && entry.city !== entry.province ? ' ' + entry.city : '')) : '';
        const acts = (day.activities && day.activities.length) ? '推荐活动：' + day.activities.join('、') : (entry && entry.summary ? entry.summary : '');
        lines.push('BEGIN:VEVENT');
        lines.push('UID:cta-' + dStr + '-' + i + '-' + (day.destinationId || 'stop') + '@china-travel-atlas');
        lines.push('DTSTAMP:' + stamp);
        lines.push('DTSTART;VALUE=DATE:' + dStr);
        lines.push('DTEND;VALUE=DATE:' + nextDateStr(day.date));
        lines.push('SUMMARY:' + icsEsc('DAY ' + pad(i + 1) + ' · ' + day.destinationName));
        if (loc) lines.push('LOCATION:' + icsEsc(loc));
        if (acts) lines.push('DESCRIPTION:' + icsEsc(acts));
        lines.push('END:VEVENT');
      });
      lines.push('END:VCALENDAR');
      return lines.join('\r\n');
    }
    /* B39：导出结构化 Markdown (.md) 旅行攻略，自动融合每站个人旅行备忘，适配 Notion / Obsidian / Typora */
    function buildPlanMarkdown(plan, totalKm) {
      const days = plan.itinerary || [];
      const lines = [
        '# 中国旅行行程单（' + days.length + ' 天 · 自 ' + (plan.startDate || '') + '）',
        '',
        '> 由「中国旅行图鉴 China Travel Atlas」生成' + (totalKm > 0 ? ' · 路线直线总跨度约 ' + Math.round(totalKm) + ' km' : ''),
        '',
        '## 逐日行程',
        '',
      ];
      days.forEach((day, i) => {
        const entry = index.find(x => x.id === day.destinationId);
        const loc = entry ? (entry.province + (entry.city && entry.city !== entry.province ? ' · ' + entry.city : '')) : '';
        const memo = (CTA.store && typeof CTA.store.getNote === 'function') ? CTA.store.getNote(day.destinationId) : '';
        lines.push('### DAY ' + String(i + 1).padStart(2, '0') + '（' + (day.date || '') + '）— ' + day.destinationName + (loc ? ' `' + loc + '`' : ''));
        if (entry && entry.summary) lines.push('- **简介**：' + entry.summary);
        if (day.activities && day.activities.length) lines.push('- **推荐活动**：' + day.activities.join('、'));
        if (memo) lines.push('- **我的备忘**：' + memo);
        lines.push('');
      });
      return lines.join('\n');
    }
    function downloadTextFile(filename, text, mime) {
      try {
        const blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = filename;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return true;
      } catch (e) { return false; }
    }
    function renderEmptyPlanState() {
      const validPresets = PLAN_PRESETS.map((p, idx) => ({ p, idx })).filter(x => x.p.ids.every(id => index.some(d => d.id === id)));
      const presetHtml = validPresets.length
        ? '<div class="plan-presets"><p class="plan-presets-label">或试试一键灵感路线：</p><div class="plan-preset-grid">' +
          validPresets.map(x =>
            '<button type="button" class="plan-preset-card" data-preset="' + x.idx + '">' +
            '<strong>' + esc(x.p.title) + '</strong><span>' + esc(x.p.sub) + '</span></button>'
          ).join('') + '</div></div>'
        : '';
      return '<div class="empty-state plan-empty-state"><p class="empty-title">还没有行程草案</p>' +
        '<p class="empty-hint">选择出发日期、天数与偏好后点击「生成行程草案」，即可获得按地理位置优化的逐日安排。</p>' +
        presetHtml + '</div>';
    }
    /* B12：零依赖纯 SVG 地理坐标路线示意（基于真实 WGS-84 坐标与直线距离，离线可用，点击站点定位当日卡片）。 */
    function renderRouteMapSvg(days) {
      if (!CTA.plannerGeo || !days || days.length < 2) return '';
      const stops = [];
      days.forEach((day, idx) => {
        const c = coordMap[day.destinationId];
        if (!c) return;
        const prev = stops[stops.length - 1];
        if (prev && prev.id === day.destinationId) { prev.dayIndices.push(idx); return; }
        stops.push({ id: day.destinationId, name: day.destinationName, lat: c.lat, lng: c.lng, dayIndices: [idx] });
      });
      if (stops.length < 2) return '';
      const W = 720, H = 220, PAD_X = 68, PAD_Y = 44;
      let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
      stops.forEach(s => {
        if (s.lng < minLng) minLng = s.lng;
        if (s.lng > maxLng) maxLng = s.lng;
        if (s.lat < minLat) minLat = s.lat;
        if (s.lat > maxLat) maxLat = s.lat;
      });
      const spanLng = Math.max(maxLng - minLng, 0.5);
      const spanLat = Math.max(maxLat - minLat, 0.5);
      const pts = stops.map(s => ({
        s,
        x: Math.round(PAD_X + ((s.lng - minLng) / spanLng) * (W - PAD_X * 2)),
        y: Math.round(H - PAD_Y - ((s.lat - minLat) / spanLat) * (H - PAD_Y * 2)),
      }));
      let legsSvg = '';
      for (let k = 0; k + 1 < pts.length; k++) {
        const a = pts[k], b = pts[k + 1];
        const km = CTA.plannerGeo.haversineKm(a.s, b.s) || 0;
        const color = km > 800 ? '#8C2B2B' : (km > 300 ? '#B25E1F' : '#1F5C4D');
        const mx = Math.round((a.x + b.x) / 2), my = Math.round((a.y + b.y) / 2);
        legsSvg += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="' + color + '" stroke-width="2.2" stroke-dasharray="6 4" opacity="0.82"/>';
        if (km > 0) {
          legsSvg += '<rect x="' + (mx - 26) + '" y="' + (my - 10) + '" width="52" height="18" rx="9" fill="#FAF6EE" stroke="' + color + '" stroke-width="1"/>' +
            '<text x="' + mx + '" y="' + (my + 3) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + color + '">' + Math.round(km) + 'km</text>';
        }
      }
      const pinsSvg = pts.map((p, k) => {
        const labelY = p.y > H - 62 ? p.y - 18 : p.y + 26;
        return '<g class="route-pin" data-map-day="' + p.s.dayIndices[0] + '" tabindex="0" role="button" aria-label="定位到第' + (p.s.dayIndices[0] + 1) + '天：' + esc(p.s.name) + '">' +
          '<circle cx="' + p.x + '" cy="' + p.y + '" r="12" fill="#1F5C4D" stroke="#FFFFFF" stroke-width="2.5"/>' +
          '<text x="' + p.x + '" y="' + (p.y + 4) + '" text-anchor="middle" font-size="11" font-weight="700" fill="#FFFFFF">' + (k + 1) + '</text>' +
          '<text x="' + p.x + '" y="' + labelY + '" text-anchor="middle" font-size="12" font-weight="700" fill="#1E2A26">' + esc(p.s.name) + '</text></g>';
      }).join('');
      return '<section class="plan-route-map" aria-label="行程坐标连线示意">' +
        '<div class="plan-route-map-head"><strong>路线方位示意</strong><span class="muted">基于真实经纬度 · 标注为直线距离（点击站点定位当日）</span></div>' +
        '<svg viewBox="0 0 ' + W + ' ' + H + '" class="plan-route-svg" role="img" aria-label="行程各站点相对方位连线图">' +
        '<text x="' + (W - 22) + '" y="22" text-anchor="middle" font-size="11" font-weight="700" fill="#5C6B64">N ↑</text>' +
        legsSvg + pinsSvg + '</svg></section>';
    }
    function buildPlanShareText(plan, totalKm) {
      const days = plan.itinerary || [];
      const lines = ['【中国旅行图鉴 · 行程草案】', '出发日期：' + plan.startDate + ' · 共 ' + days.length + ' 天'];
      if (totalKm > 0) lines.push('目的地间直线跨度约 ' + Math.round(totalKm) + ' 公里（非实际交通里程）');
      lines.push('');
      days.forEach((day, i) => {
        const entry = index.filter(x => x.id === day.destinationId)[0];
        const loc = entry ? '（' + entry.province + (entry.city && entry.city !== entry.province ? ' · ' + entry.city : '') + '）' : '';
        lines.push('DAY ' + String(i + 1).padStart(2, '0') + ' | ' + day.date + ' | ' + day.destinationName + loc);
        if (day.activities && day.activities.length) lines.push('  推荐活动：' + day.activities.join('、'));
      });
      return lines.join('\n');
    }
    function renderSavedPlansBox() {
      const box = el.querySelector('#saved-plans-box');
      if (!box || !CTA.store || typeof CTA.store.getSavedPlans !== 'function') return;
      const list = CTA.store.getSavedPlans();
      if (!list.length) { box.innerHTML = ''; return; }
      box.innerHTML =
        '<section class="saved-plans-box" aria-label="已保存的行程方案">' +
        '<div class="saved-plans-head"><h3>我的行程方案库（' + list.length + '）</h3><span class="muted">保存在本机浏览器，点击一键载入</span></div>' +
        '<div class="saved-plans-grid">' + list.map(sp => {
          const days = (sp.plan && sp.plan.itinerary) ? sp.plan.itinerary.length : 0;
          const uniq = new Set(((sp.plan && sp.plan.itinerary) || []).map(d => d.destinationName));
          return '<div class="saved-plan-card"><div class="saved-plan-info"><strong>' + esc(sp.name) + '</strong>' +
            '<span>' + days + ' 天 · ' + Array.from(uniq).slice(0, 3).map(esc).join(' / ') + '</span></div>' +
            '<div class="saved-plan-acts"><button type="button" data-load-plan="' + esc(sp.id) + '">载入</button>' +
            '<button type="button" data-del-plan="' + esc(sp.id) + '" aria-label="删除方案">✕</button></div></div>';
        }).join('') + '</div></section>';
    }
    /* B17：根据行程中真实目的地的主题、省份与季节生成实用行前清单（无虚构数据）。 */
    function buildPackingItems(days) {
      const items = ['身份证 / 有效证件', '手机充电器与充电宝', '常用个人药品与创可贴'];
      const entries = (days || []).map(d => index.find(x => x.id === d.destinationId)).filter(Boolean);
      const hasTheme = t => entries.some(d => (d.themes || []).indexOf(t) !== -1);
      const hasHighAlt = entries.some(d => d.province === '西藏自治区' || d.province === '青海省' || d.id === 'daocheng-yading' || d.id === 'yulong-snow-mountain');
      const hasWinter = entries.some(d => (d.bestSeasons || []).length === 1 && d.bestSeasons[0] === 'winter') || hasTheme('snow');
      if (hasTheme('hiking') || hasTheme('mountain')) items.push('防滑徒步鞋', '轻便冲锋衣或折叠雨具');
      if (hasTheme('coastal')) items.push('高倍防晒霜与遮阳帽', '泳衣与涉水凉鞋');
      if (hasTheme('grassland-desert')) items.push('防风沙面巾与墨镜', '保湿护肤品与唇膏');
      if (hasHighAlt) items.push('高原防晒与保温水杯', '保暖外套（应对高原昼夜温差）');
      if (hasWinter) items.push('加厚羽绒服与防风手套', '暖宝宝与防滑保暖鞋');
      if (hasTheme('photography')) items.push('相机备用电池与存储卡');
      return Array.from(new Set(items));
    }
    function renderPackingHtml(plan) {
      const days = plan.itinerary || [];
      if (!days.length) return '';
      const sig = planSignature(plan);
      const items = buildPackingItems(days);
      const checked = (CTA.store && typeof CTA.store.getPackingChecked === 'function') ? CTA.store.getPackingChecked(sig) : [];
      const doneCnt = items.filter(it => checked.indexOf(it) !== -1).length;
      return '<section class="plan-packing" aria-label="智能行前清单">' +
        '<div class="plan-packing-head"><h4>智能行前准备清单</h4><span class="muted">根据行程目的地特点自动生成 · 已准备 ' + doneCnt + ' / ' + items.length + ' 项</span></div>' +
        '<ul class="plan-packing-list">' + items.map(it => {
          const on = checked.indexOf(it) !== -1;
          return '<li><label><input type="checkbox" data-pack-item="' + esc(it) + '"' + (on ? ' checked' : '') + '><span>' + esc(it) + '</span></label></li>';
        }).join('') + '</ul></section>';
    }
    function renderPlan(plan, savedText, errorCode) {
      if (savedText) lastSavedText = savedText;
      const days = plan.itinerary || [];
      let html = '<div class="plan-result-head"><h3>行程草案（' + days.length + ' 天，自 ' + esc(plan.startDate) + '）</h3>' +
        (days.length ? '<div class="plan-head-tools">' +
          '<button type="button" class="btn-ghost plan-save-btn" data-act="save-named">保存为方案</button>' +
          '<button type="button" class="btn-ghost" data-act="share-plan-url">分享行程链接</button>' +
          '<button type="button" class="btn-ghost plan-copy-btn" data-act="copy-plan">复制行程文本</button>' +
          '<button type="button" class="btn-ghost" data-act="export-ics">导出日历 (.ics)</button>' +
          '<button type="button" class="btn-ghost" data-act="export-md">导出攻略 (.md)</button>' +
          '<button type="button" class="btn-ghost" data-act="print-plan">打印行程</button>' +
          '<button type="button" class="btn-ghost plan-clear-btn" data-act="clear-draft">清空草案</button></div>' : '') + '</div>';
      /* C2-A：计划短于所选天数时说明原因（候选池与已指定目的地的建议天数之和不足，不超 max 凑数）。 */
      if (plan.shortfall) html += '<p class="muted">已指定目的地与符合条件的目的地共可安排 ' + plan.shortfall.plannedDays + ' 天，少于所选 ' + plan.shortfall.requestedDays + ' 天（每个指定目的地不超过建议停留天数）。可减少天数，或放宽主题/季节筛选。</p>';
      /* C2-B-1：单点连住替代说明——符合条件的多个目的地相距较远时，改为单点连续游玩以避免长距离转移。 */
      if (plan.routeNote && plan.routeNote.kind === 'single-stay') html += '<p class="muted">符合条件的多个目的地之间相距较远（相邻转移约 ' + plan.routeNote.avoidedKm + ' 公里），本次行程安排在「' + esc(plan.routeNote.destName) + '」连续游玩，避免中途长距离转移。如需游览多个目的地，可减少天数或调整主题、季节筛选。</p>';
      if (errorCode) html += CTA.ui.errorBox(errorCode);
      else if (savedText) html += '<p class="plan-status" id="plan-status">✓ ' + esc(savedText) + '</p>';
      /* 草案来源说明：本地浏览器存储 + 上次保存时间 + 标题日期为准（消除旧草案困惑） */
      const provTime = savedText ? savedText.replace(/^草案已保存（/, '上次保存 ').replace(/^已保存 /, '上次保存 ').replace(/）$/, '') : '';
      html += '<p class="plan-prov">本草案保存在当前浏览器中' + (provTime ? ' · ' + esc(provTime) : '') + ' · 草案标题日期为准。</p>';
      /* B4：地理合理性检测（只读提示，不改行程；直线距离，不编造交通时间）。 */
      let geoIssuesByDay = {};
      let totalKm = 0;
      lastReorder = null;
      if (CTA.plannerGeo && days.length) {
        const analysis = CTA.plannerGeo.analyzeItinerary(plan.itinerary, coordMap);
        totalKm = analysis.totalKm || 0;
        analysis.issues.forEach(function (issue) {
          if (dismissedGeo.has(geoDismissKey(plan, issue.key))) return;
          (geoIssuesByDay[issue.dayIndex] = geoIssuesByDay[issue.dayIndex] || []).push(issue);
        });
        const sig = planSignature(plan);
        if (reorderHiddenSig !== sig) {
          lastReorder = CTA.plannerGeo.suggestOrder(plan.itinerary, coordMap);
        }
        /* C2-A：行程含指定目的地时不提供整体重排建议（指定顺序由用户固定，不由地理优化改变）；
         * 仅在确实有可省距离时说明原因。 */
        if (lastReorder && days.some(d => pinnedIds.indexOf(d.destinationId) !== -1)) {
          lastReorder = null;
          html += '<p class="muted">已指定目的地顺序固定，不提供整体重排建议；可手动上移/下移单日，或在上方调整指定顺序。</p>';
        }
      }
      if (days.length) {
        const uniqDests = {};
        const uniqProvs = {};
        days.forEach(day => {
          uniqDests[day.destinationId] = true;
          const entry = index.filter(x => x.id === day.destinationId)[0];
          if (entry && entry.province) uniqProvs[entry.province] = true;
        });
        const destCount = Object.keys(uniqDests).length;
        const provCount = Object.keys(uniqProvs).length;
        const spanText = destCount <= 1 ? '单地深度游' : (totalKm > 0 ? '约 ' + Math.round(totalKm) + ' km（直线）' : '坐标不足');
        html += '<div class="plan-summary-bar" aria-label="行程概览">' +
          '<div class="plan-stat"><span>总天数</span><b>' + days.length + ' 天</b></div>' +
          '<div class="plan-stat"><span>目的地</span><b>' + destCount + ' 处</b></div>' +
          '<div class="plan-stat"><span>覆盖省份</span><b>' + provCount + ' 个</b></div>' +
          '<div class="plan-stat"><span>地理跨度</span><b>' + esc(spanText) + '</b></div>' +
          '</div>' + renderRouteMapSvg(days);
      }
      if (lastReorder) {
        const names = lastReorder.order.map(function (oi) { return esc(days[oi].destinationName); });
        html += '<section class="geo-reorder" aria-label="顺路重排建议"><h4>顺路建议</h4>' +
          '<p>当前行程总直线距离约 ' + lastReorder.currentKm + ' 公里。按以下顺序可省约 ' + lastReorder.savedKm + ' 公里（' + lastReorder.savedPct + '%）：</p>' +
          '<ol class="geo-reorder-list">' + names.map(function (n, i) { return '<li>DAY ' + String(i + 1).padStart(2, '0') + ' ' + n + '</li>'; }).join('') + '</ol>' +
          '<p class="muted">仅调整目的地顺序，日期不变。应用前请确认；不应用则行程保持原样。</p>' +
          '<div class="geo-reorder-actions"><button type="button" data-act="apply-reorder">应用此顺序</button>' +
          '<button type="button" data-act="dismiss-reorder">暂不调整</button></div></section>';
      }
      if (!days.length) {
        html += '<p class="muted">还没有行程安排：可以从下方新增一天，或填写上方表单重新生成。</p>' +
          '<div class="plan-insert"><label>新增一天<select id="add-end-select" aria-label="新增一天的目的地">' + destOptions('') + '</select></label>' +
          '<button type="button" data-act="add-end">新增一天</button></div>';
      } else {
        html += '<ol id="plan-list">' + days.map((day, i) => {
          const entry = index.filter(x => x.id === day.destinationId)[0];
          const thumb = entry && entry.coverThumb ? '<img class="plan-thumb" src="' + esc(entry.coverThumb) + '" alt="' + esc(day.destinationName) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' : '';
          const locText = entry ? esc(entry.province) + (entry.city && entry.city !== entry.province ? ' · ' + esc(entry.city) : '') : '';
          return '<li class="plan-day" data-day="' + i + '"><div class="plan-day-head"><span class="plan-dayno">DAY ' + String(i + 1).padStart(2, '0') + '</span><span class="plan-date">' + esc(day.date) + '</span>' + (locText ? '<span class="plan-day-loc">' + locText + '</span>' : '') + '</div>' +
          '<div class="plan-day-body">' + thumb + '<div class="plan-day-main"><a class="plan-name" href="#/dest/' + encodeURIComponent(day.destinationId) + '">' + esc(day.destinationName) + '</a>' +
          (day.activities && day.activities.length ? '<p class="plan-acts">' + day.activities.map(esc).join(' · ') + '</p>' : '') +
          '<div class="plan-actions">' +
          '<button type="button" data-act="up" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="第' + (i + 1) + '天上移">↑上移</button>' +
          '<button type="button" data-act="down" data-i="' + i + '"' + (i === days.length - 1 ? ' disabled' : '') + ' aria-label="第' + (i + 1) + '天下移">↓下移</button>' +
          '<button type="button" data-act="swap" data-i="' + i + '" aria-label="更换第' + (i + 1) + '天目的地">⇄ 换目的地</button>' +
          '<button type="button" data-act="insert" data-i="' + i + '" aria-label="在第' + (i + 1) + '天后插入一天">＋后插一天</button>' +
          '<button type="button" data-act="remove" data-i="' + i + '" aria-label="删除第' + (i + 1) + '天">✕删除</button>' +
          '</div>' +
          '<div class="plan-insert" data-swap-form="' + i + '" hidden><label>更换为<select data-swap-select="' + i + '" aria-label="第' + (i + 1) + '天更换目的地">' + destOptions(day.destinationId) + '</select></label>' +
          '<button type="button" data-act="confirm-swap" data-i="' + i + '">确认更换</button></div>' +
          '<div class="plan-insert" data-insert-form="' + i + '" hidden><label>插入目的地<select data-insert-select="' + i + '" aria-label="在第' + (i + 1) + '天后插入的目的地">' + destOptions('') + '</select></label>' +
          '<button type="button" data-act="confirm-insert" data-i="' + i + '">确认插入</button></div>' +
          '</div></div>' +
          /* B4：地理提示紧跟在相关日期之后，不遮挡编辑操作。 */
          (geoIssuesByDay[i] ? geoIssuesByDay[i].map(geoHintHtml).join('') : '') + '</li>';
        }).join('') + '</ol>' +
          '<div class="plan-insert"><label>末尾新增一天<select id="add-end-select" aria-label="末尾新增一天的目的地">' + destOptions('') + '</select></label>' +
          '<button type="button" data-act="add-end">新增一天</button></div>';
      }
      html += renderPackingHtml(plan);
      html += '<p class="muted">草案已保存在本机，可在收藏页外随时回此页查看。距离为目的地之间的直线距离，不等于实际道路距离。</p>';
      result.innerHTML = html;
    }

    result.addEventListener('click', function (e) {
      const mapPin = e.target.closest('[data-map-day]');
      if (mapPin) {
        const dayEl = result.querySelector('.plan-day[data-day="' + mapPin.getAttribute('data-map-day') + '"]');
        if (dayEl) dayEl.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
        return;
      }
      const presetBtn = e.target.closest('button[data-preset]');
      if (presetBtn) {
        const p = PLAN_PRESETS[parseInt(presetBtn.getAttribute('data-preset'), 10)];
        if (p) {
          pinnedIds = p.ids.filter(id => index.some(d => d.id === id));
          invalidDestIds = [];
          el.querySelector('#p-days').value = String(p.days);
          el.querySelector('#p-theme').value = '';
          el.querySelector('#p-season').value = '';
          renderPinUI();
          generate();
        }
        return;
      }
      const btn = e.target.closest('button[data-act]');
      if (!btn || !currentPlan) return;
      const act = btn.getAttribute('data-act');
      const i = parseInt(btn.getAttribute('data-i'), 10);
      if (act === 'save-named') {
        const firstDest = (currentPlan.itinerary && currentPlan.itinerary[0]) ? currentPlan.itinerary[0].destinationName : '中国';
        const defName = firstDest + '等 ' + (currentPlan.itinerary ? currentPlan.itinerary.length : 0) + ' 日游';
        const ok = CTA.store && CTA.store.saveNamedPlan && CTA.store.saveNamedPlan(defName, currentPlan);
        if (ok) { renderSavedPlansBox(); CTA.ui.toast('已保存到方案库：「' + defName + '」'); }
        else CTA.ui.toast('保存方案失败');
        return;
      }
      if (act === 'share-plan-url') {
        const uniq = [];
        (currentPlan.itinerary || []).forEach(d => { if (d.destinationId && uniq.indexOf(d.destinationId) === -1) uniq.push(d.destinationId); });
        const q = new URLSearchParams();
        if (uniq.length) q.set('dest', uniq.join(','));
        q.set('days', String((currentPlan.itinerary || []).length || 3));
        if (currentPlan.startDate) q.set('date', currentPlan.startDate);
        q.set('auto', '1');
        const shareUrl = location.origin + location.pathname + '#/planner?' + q.toString();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareUrl).then(
            () => CTA.ui.toast('已复制行程分享链接，好友打开即可查看同款路线'),
            () => CTA.ui.toast('复制失败，请手动复制地址栏链接')
          );
        } else {
          CTA.ui.toast('当前浏览器不支持一键复制');
        }
        return;
      }
      if (act === 'export-md') {
        const analysis = CTA.plannerGeo ? CTA.plannerGeo.analyzeItinerary(currentPlan.itinerary || [], coordMap) : { totalKm: 0 };
        const md = buildPlanMarkdown(currentPlan, analysis.totalKm || 0);
        const fname = 'china-travel-plan-' + (currentPlan.startDate || 'trip') + '.md';
        if (downloadTextFile(fname, md, 'text/markdown;charset=utf-8')) {
          CTA.ui.toast('已导出 Markdown 攻略（含个人备忘）');
        } else {
          CTA.ui.toast('当前环境不支持文件下载');
        }
        return;
      }
      if (act === 'export-ics') {
        const ics = buildPlanIcs(currentPlan);
        const fname = 'china-travel-plan-' + (currentPlan.startDate || 'trip') + '.ics';
        if (downloadTextFile(fname, ics, 'text/calendar;charset=utf-8')) {
          CTA.ui.toast('已导出日历文件，可直接导入手机或电脑日历');
        } else {
          CTA.ui.toast('当前环境不支持文件下载');
        }
        return;
      }
      if (act === 'print-plan') {
        window.print();
        return;
      }
      if (act === 'clear-draft') {
        CTA.store.setPlanDraft(null);
        currentPlan = null;
        lastSavedText = null;
        result.innerHTML = renderEmptyPlanState();
        CTA.ui.toast('已清空当前行程草案');
        return;
      }
      if (act === 'swap') {
        const form = result.querySelector('[data-swap-form="' + i + '"]');
        if (form) form.hidden = !form.hidden;
        return;
      }
      if (act === 'confirm-swap') {
        const sel = result.querySelector('[data-swap-select="' + i + '"]');
        const dest = sel ? index.filter(d => d.id === sel.value)[0] : null;
        if (!dest || !currentPlan.itinerary || !currentPlan.itinerary[i]) return;
        const nextItin = currentPlan.itinerary.map((d, idx) => idx === i
          ? Object.assign({}, d, { destinationId: dest.id, destinationName: dest.name, activities: [] })
          : d);
        saveEdited(Object.assign({}, currentPlan, { itinerary: nextItin }));
        CTA.ui.toast('已将第 ' + (i + 1) + ' 天更换为「' + dest.name + '」');
        return;
      }
      if (act === 'copy-plan') {
        const analysis = CTA.plannerGeo ? CTA.plannerGeo.analyzeItinerary(currentPlan.itinerary || [], coordMap) : { totalKm: 0 };
        const txt = buildPlanShareText(currentPlan, analysis.totalKm || 0);
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(
            () => CTA.ui.toast('已复制行程文本，可直接粘贴分享'),
            () => CTA.ui.toast('复制失败，请手动选中文本复制')
          );
        } else {
          CTA.ui.toast('当前浏览器不支持一键复制');
        }
        return;
      }
      /* B4：地理提示操作（不改行程数据结构；重排须用户主动点击“应用此顺序”才生效）。 */
      if (act === 'dismiss-geo') {
        dismissedGeo.add(geoDismissKey(currentPlan, btn.getAttribute('data-key') || ''));
        saveDismissedGeo();
        renderPlan(currentPlan, lastSavedText, null);
        return;
      }
      if (act === 'dismiss-reorder') {
        reorderHiddenSig = planSignature(currentPlan);
        renderPlan(currentPlan, lastSavedText, null);
        return;
      }
      if (act === 'apply-reorder') {
        if (!CTA.plannerGeo || !lastReorder) return;
        const reordered = CTA.plannerGeo.applyOrder(currentPlan.itinerary, lastReorder.order);
        if (!reordered) return;
        const plan = Object.assign({}, currentPlan, { itinerary: reordered, days: reordered.length, totalDays: reordered.length });
        saveEdited(plan);
        return;
      }
      const edit = CTA.plannerEdit;
      if (!edit) return;
      if (act === 'insert') {
        const form = result.querySelector('[data-insert-form="' + i + '"]');
        if (form) form.hidden = !form.hidden;
        return;
      }
      let res = null;
      if (act === 'up') res = edit.moveDay(currentPlan.itinerary, i, -1);
      else if (act === 'down') res = edit.moveDay(currentPlan.itinerary, i, 1);
      else if (act === 'remove') res = edit.removeDay(currentPlan.itinerary, i);
      else if (act === 'confirm-insert') {
        const sel = result.querySelector('[data-insert-select="' + i + '"]');
        const dest = sel ? index.filter(d => d.id === sel.value)[0] : null;
        if (!dest) return;
        res = edit.insertDay(currentPlan.itinerary, i, dest);
      } else if (act === 'add-end') {
        const sel = result.querySelector('#add-end-select');
        const dest = sel ? index.filter(d => d.id === sel.value)[0] : null;
        if (!dest) return;
        res = edit.insertDay(currentPlan.itinerary, currentPlan.itinerary.length - 1, dest, currentPlan.startDate);
      }
      if (!res || !res.ok) return;
      const plan = Object.assign({}, currentPlan, { itinerary: res.itinerary, days: res.itinerary.length, totalDays: res.itinerary.length });
      saveEdited(plan);
    });

    result.addEventListener('change', function (e) {
      const cb = e.target.closest && e.target.closest('[data-pack-item]');
      if (!cb || !currentPlan) return;
      if (CTA.store && typeof CTA.store.togglePackingItem === 'function') {
        CTA.store.togglePackingItem(planSignature(currentPlan), cb.getAttribute('data-pack-item'));
        const headSpan = result.querySelector('.plan-packing-head .muted');
        const allCbs = result.querySelectorAll('[data-pack-item]');
        const done = Array.from(allCbs).filter(x => x.checked).length;
        if (headSpan) headSpan.textContent = '根据行程目的地特点自动生成 · 已准备 ' + done + ' / ' + allCbs.length + ' 项';
      }
    });
    const savedBox = el.querySelector('#saved-plans-box');
    if (savedBox) {
      savedBox.addEventListener('click', function (e) {
        const loadBtn = e.target.closest('[data-load-plan]');
        if (loadBtn) {
          const id = loadBtn.getAttribute('data-load-plan');
          const hit = CTA.store.getSavedPlans().find(x => x.id === id);
          if (hit && hit.plan) {
            currentPlan = hit.plan;
            CTA.store.setPlanDraft({ savedAt: new Date().toISOString(), plan: hit.plan });
            renderPlan(hit.plan, '已载入方案「' + hit.name + '」', null);
            CTA.ui.toast('已载入方案：' + hit.name);
          }
          return;
        }
        const delBtn = e.target.closest('[data-del-plan]');
        if (delBtn) {
          CTA.store.deleteSavedPlan(delBtn.getAttribute('data-del-plan'));
          renderSavedPlansBox();
          CTA.ui.toast('已删除该保存方案');
        }
      });
    }
    renderSavedPlansBox();
    const draft = CTA.store.getPlanDraft();
    if (params && params.auto === '1' && pinnedIds.length) {
      generate();
    } else if (draft && draft.plan && draft.plan.ok && Array.isArray(draft.plan.itinerary)) {
      currentPlan = draft.plan;
      renderPlan(draft.plan, draft.savedAt ? '草案已保存（' + timeLabel(draft.savedAt) + '）' : null, null);
    } else {
      result.innerHTML = renderEmptyPlanState();
    }

    /* C1-2：零匹配面板。原因写明具体主题/季节与数量；放宽须用户点按钮确认后才执行（只改对应下拉再重新生成）。 */
    function themeLabel(id) {
      const sel = el.querySelector('#p-theme');
      const opt = sel ? sel.querySelector('option[value="' + id + '"]') : null;
      return opt ? opt.textContent : id;
    }
    function renderNoMatch(plan) {
      let reason = '';
      let relaxLabel = '';
      let relaxAct = '';
      if (plan.error === 'NO_MATCH_THEME') {
        reason = '主题「' + esc(themeLabel(plan.theme)) + '」下暂无已发布目的地。';
        relaxLabel = '清除主题，查看全部目的地';
        relaxAct = 'relax-theme';
      } else if (plan.theme) {
        reason = '主题「' + esc(themeLabel(plan.theme)) + '」（共 ' + plan.themeCount + ' 个目的地）中，没有适合「' + esc(CTA.ui.seasonLabel(plan.season)) + '」的目的地。';
        relaxLabel = '仅按主题生成（忽略季节）';
        relaxAct = 'relax-season';
      } else {
        reason = '季节「' + esc(CTA.ui.seasonLabel(plan.season)) + '」下暂无已发布目的地。';
        relaxLabel = '清除季节，查看全部目的地';
        relaxAct = 'relax-season';
      }
      result.innerHTML = CTA.ui.errorBox(plan.error) +
        '<p>' + reason + '</p>' +
        '<p><button type="button" data-relax="' + relaxAct + '">' + relaxLabel + '</button></p>';
      const rb = result.querySelector('[data-relax]');
      if (rb) rb.addEventListener('click', function () {
        if (rb.getAttribute('data-relax') === 'relax-theme') el.querySelector('#p-theme').value = '';
        else el.querySelector('#p-season').value = '';
        generate();
      });
    }
    /* C2-A：指定数量超过行程天数时阻止生成并明确提示（不擅自删减）；提供取消全部指定后重新生成的入口。 */
    function renderTooManyPinned(plan) {
      result.innerHTML = CTA.ui.errorBox('TOO_MANY_PINNED') +
        '<p>已指定 ' + plan.pinnedCount + ' 个目的地，超过所选 ' + plan.days + ' 天行程。请减少指定数量，或增加行程天数。</p>' +
        '<p><button type="button" data-relax="clear-pins">取消全部指定并重新生成</button></p>';
      const rb = result.querySelector('[data-relax="clear-pins"]');
      if (rb) rb.addEventListener('click', function () { clearAllPins(); generate(); });
    }
    /* C2-A 修正：全部指定 ID 均无效时阻止生成默认行程。无效 ID 永不传入 planner-service；
     * 须用户主动清除无效指定后，才允许生成无 pinned 的普通行程。 */
    function renderInvalidDestBlock() {
      result.innerHTML = CTA.ui.errorBox('INVALID_DEST') +
        '<p>链接中的目的地 ID「' + invalidDestIds.map(esc).join('、') + '」不存在或尚未发布，无法按指定生成行程。</p>' +
        '<p><button type="button" data-act="clear-invalid">清除无效指定</button></p>';
      const b = result.querySelector('[data-act="clear-invalid"]');
      if (b) b.addEventListener('click', clearInvalid);
    }
    function generate() {
      if (invalidDestIds.length && !pinnedIds.length) { renderInvalidDestBlock(); return; }
      renderPinNote();
      const input = {
        startDate: el.querySelector('#p-date').value,
        days: parseInt(el.querySelector('#p-days').value, 10),
        theme: el.querySelector('#p-theme').value,
        season: el.querySelector('#p-season').value,
      };
      if (pinnedIds.length) input.pinned = pinnedIds.slice();
      const plan = CTA.plannerService.planTrip(index, input, CTA.plannerGeo);
      if (!plan.ok) {
        if (plan.error === 'NO_MATCH_THEME' || plan.error === 'NO_MATCH_COMBO') { renderNoMatch(plan); return; }
        if (plan.error === 'TOO_MANY_PINNED') { renderTooManyPinned(plan); return; }
        result.innerHTML = CTA.ui.errorBox(plan.error === 'EMPTY_RESULT' ? 'EMPTY_RESULT' : 'INVALID_INPUT');
        return;
      }
      const ok = CTA.store.setPlanDraft({ savedAt: new Date().toISOString(), plan: plan });
      currentPlan = plan;
      renderPlan(plan, ok ? '已保存 ' + timeLabel(new Date().toISOString()) : null, ok ? null : 'PLAN_SAVE_FAILED');
    }
    el.querySelector('#plan-form').addEventListener('submit', function (e) {
      e.preventDefault();
      generate();
    });
  };
})();
