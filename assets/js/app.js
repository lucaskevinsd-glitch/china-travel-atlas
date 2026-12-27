(function () {
  const NAV_ICONS = {
    home: '<svg class="nav-svg" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
    discover: '<svg class="nav-svg" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"/><line x1="20" y1="20" x2="16.35" y2="16.35"/></svg>',
    map: '<svg class="nav-svg" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21 3 6"/><line x1="9" y1="3" x2="9" y2="18"/><line x1="15" y1="6" x2="15" y2="21"/></svg>',
    planner: '<svg class="nav-svg" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="16" rx="2.5"/><line x1="16" y1="2.5" x2="16" y2="6.5"/><line x1="8" y1="2.5" x2="8" y2="6.5"/><line x1="3.5" y1="10" x2="20.5" y2="10"/></svg>',
    favorites: '<svg class="nav-svg" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 3.2 14.9 9.08 21.4 10.02 16.7 14.6 17.81 21.08 12 18.02 6.19 21.08 7.3 14.6 2.6 10.02 9.1 9.08 12 3.2"/></svg>',
  };
  function syncFavBadge() {
    const n = (CTA.store && typeof CTA.store.getFavorites === 'function') ? CTA.store.getFavorites().length : 0;
    document.querySelectorAll('.nav-fav-badge').forEach(el => {
      el.textContent = n > 99 ? '99+' : String(n);
      el.hidden = n === 0;
    });
  }
  CTA.syncFavBadge = syncFavBadge;
  function buildNav() {
    const cfg = CTA.config;
    const nav = document.getElementById('top-nav');
    const tabs = document.getElementById('bottom-tabs');
    nav.innerHTML = cfg.nav.map(n =>
      '<a data-route="' + n.id + '" href="' + n.route + '">' +
      (NAV_ICONS[n.id] || n.icon) + '<span>' + n.label + '</span>' +
      (n.id === 'favorites' ? '<span class="nav-fav-badge" hidden aria-hidden="true"></span>' : '') + '</a>'
    ).join('') +
    '<button type="button" class="nav-search-trigger" id="open-quick-search" aria-label="快速搜索目的地 (Ctrl+K)">' +
    '<svg class="nav-svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"/><line x1="20" y1="20" x2="16.35" y2="16.35"/></svg>' +
    '<span>快搜</span><kbd>Ctrl K</kbd></button>' +
    '<button type="button" class="theme-toggle-btn" data-toggle-theme aria-label="切换深色或浅色模式">☾</button>';
    tabs.innerHTML = cfg.tabs.map(n =>
      '<a data-route="' + n.id + '" href="' + n.route + '"><span class="tab-icon">' +
      (NAV_ICONS[n.id] || n.icon) +
      (n.id === 'favorites' ? '<span class="nav-fav-badge" hidden aria-hidden="true"></span>' : '') +
      '</span><span>' + n.label + '</span></a>'
    ).join('');
    syncFavBadge();
    const offline = document.getElementById('offline-tip');
    function syncOffline() { offline.hidden = navigator.onLine; }
    window.addEventListener('online', syncOffline);
    window.addEventListener('offline', syncOffline);
    syncOffline();
  }
  document.addEventListener('DOMContentLoaded', async function () {
    buildNav();
    /* C3-2.3：跳过导航按钮——激活后焦点移到主内容 #app（#app 已带 tabindex="-1"；focus 默认把元素滚入视野）。 */
    const skip = document.getElementById('skip-link');
    if (skip) skip.addEventListener('click', function () {
      const main = document.getElementById('app');
      if (main) main.focus();
    });
    /* B11：全局回到顶部按钮（长列表页滚动 >560px 时出现，减动效时即时滚动）。 */
    const backTop = document.createElement('button');
    backTop.type = 'button';
    backTop.className = 'back-to-top';
    backTop.setAttribute('aria-label', '回到顶部');
    backTop.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>';
    backTop.hidden = true;
    document.body.appendChild(backTop);
    const syncBackTop = () => { backTop.hidden = window.scrollY < 560; };
    window.addEventListener('scroll', syncBackTop, { passive: true });
    backTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    syncBackTop();
    setupQuickSearch();
    setupCompareWidget();
    setupThemeToggle();
    window.addEventListener('hashchange', CTA.router.render);
    try { await CTA.dataService.loadThemes(); } catch (e) { /* 主题标签加载失败时回退显示 id */ }
    CTA.router.render();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').then(setupSwUpdate).catch(function () { /* SW 注册失败不影响使用 */ });
    }
  });

  /* C3-3：SW 更新提示。
   * 首装（加载时无旧 controller）：新 SW 直接激活，不打扰用户、不自动刷新。
   * 有旧版本时新 SW 进入 waiting，显示横幅等用户确认后再切换；确认后 controllerchange 才刷新本页。
   * 其他标签页确认了更新时，本页只显示“已生效”横幅，不强制刷新正在操作的页面。 */
  function setupSwUpdate(reg) {
    var banner = document.getElementById('update-banner');
    var text = document.getElementById('update-text');
    var nowBtn = document.getElementById('update-now');
    var laterBtn = document.getElementById('update-later');
    if (!banner || !text || !nowBtn || !laterBtn) return;
    var hadControllerAtLoad = !!navigator.serviceWorker.controller;
    var waitingWorker = null;
    var mode = null; /* 'waiting' | 'activated' */
    var refreshing = false;

    function show(m, worker) {
      mode = m;
      waitingWorker = worker || null;
      text.textContent = m === 'waiting'
        ? '新版本已准备好，更新后可使用最新内容。'
        : '新版本已生效，刷新页面即可使用。';
      nowBtn.textContent = m === 'waiting' ? '立即更新' : '刷新页面';
      banner.hidden = false;
    }
    function hide() { banner.hidden = true; }

    nowBtn.addEventListener('click', function () {
      if (mode === 'waiting' && waitingWorker) {
        try { sessionStorage.setItem('cta.swUpdateAccepted', '1'); } catch (e) { /* 存储不可用时仍发送切换消息，刷新由用户手动完成 */ }
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
        hide();
      } else if (mode === 'activated') {
        location.reload();
      }
    });
    laterBtn.addEventListener('click', hide);

    function onNewWorker(worker) {
      if (!worker) return;
      if (!navigator.serviceWorker.controller) {
        /* 首装：无旧版本在运行，直接激活 */
        if (worker.state === 'installed') worker.postMessage({ type: 'SKIP_WAITING' });
        else worker.addEventListener('statechange', function () {
          if (worker.state === 'installed') worker.postMessage({ type: 'SKIP_WAITING' });
        });
        return;
      }
      if (worker.state === 'installed') show('waiting', worker);
      else worker.addEventListener('statechange', function () {
        if (worker.state === 'installed') show('waiting', worker);
      });
    }

    reg.addEventListener('updatefound', function () {
      var w = reg.installing;
      onNewWorker(w);
      /* 安装失败诊断：新 worker 变 redundant 时打一条控制台警告（失败明细在 SW 内已 console.error） */
      if (w) w.addEventListener('statechange', function () {
        if (w.state === 'redundant') console.warn('[CTA] 新版本安装失败，继续使用当前版本。');
      });
    });
    if (reg.waiting) onNewWorker(reg.waiting);
    /* 安装进行中时 updatefound 可能已错过（导航触发的检查早于监听挂载），补查 installing */
    if (reg.installing) onNewWorker(reg.installing);

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (refreshing) return;
      var accepted = null;
      try { accepted = sessionStorage.getItem('cta.swUpdateAccepted'); } catch (e) { /* 读不到则按未确认处理 */ }
      if (accepted === '1') {
        refreshing = true;
        try { sessionStorage.removeItem('cta.swUpdateAccepted'); } catch (e) { /* 删不掉也不影响：refreshing 标志已防重复刷新 */ }
        location.reload();
      } else if (hadControllerAtLoad) {
        /* 其他标签页确认了更新：只提示，不自动刷新 */
        show('activated', null);
      }
      /* 首装激活：hadControllerAtLoad 为 false，不显示横幅、不刷新 */
    });

    /* 页面重新可见时主动检查一次更新（Hash 导航不触发浏览器自动检查） */
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) reg.update().catch(function () { /* 检查失败不影响使用 */ });
    });
  }

  /* B13：全站目的地快速搜索弹窗（Ctrl+K / 顶栏快搜按钮），即时检索全部已发布目的地并一键直达。 */
  function setupQuickSearch() {
    const trigger = document.getElementById('open-quick-search');
    const modal = document.createElement('div');
    modal.id = 'cta-quick-search';
    modal.className = 'qs-backdrop';
    modal.hidden = true;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', '快速搜索目的地');
    modal.innerHTML =
      '<div class="qs-dialog">' +
      '<div class="qs-input-row">' +
      '<svg class="qs-ico" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"/><line x1="20" y1="20" x2="16.35" y2="16.35"/></svg>' +
      '<input type="search" id="qs-input" placeholder="输入目的地、省份或城市，如 西湖、重庆、雾凇…" autocomplete="off">' +
      '<button type="button" class="qs-close" id="qs-close" aria-label="关闭搜索">Esc</button>' +
      '</div>' +
      '<div class="qs-results" id="qs-results"></div>' +
      '</div>';
    document.body.appendChild(modal);
    const input = modal.querySelector('#qs-input');
    const listEl = modal.querySelector('#qs-results');
    let cachedIndex = null;
    let activeIdx = -1;

    function syncActiveItem() {
      const items = Array.from(listEl.querySelectorAll('.qs-item'));
      items.forEach((el, i) => el.classList.toggle('is-active', i === activeIdx));
      if (items[activeIdx]) items[activeIdx].scrollIntoView({ block: 'nearest' });
    }

    function renderHits(q) {
      const esc = CTA.ui.esc;
      activeIdx = -1;
      if (!cachedIndex) { listEl.innerHTML = '<p class="qs-hint">正在加载目的地索引…</p>'; return; }
      const kw = (q || '').trim().toLowerCase();
      const hits = kw
        ? cachedIndex.filter(d =>
            d.name.toLowerCase().indexOf(kw) !== -1 ||
            d.province.toLowerCase().indexOf(kw) !== -1 ||
            (d.city || '').toLowerCase().indexOf(kw) !== -1 ||
            (d.themes || []).some(t => ((CTA.themeLabels || {})[t] || t).toLowerCase().indexOf(kw) !== -1)
          ).slice(0, 8)
        : cachedIndex.slice(0, 6);
      const quickCmds = !kw
        ? '<div class="qs-cmds" aria-label="快捷命令">' +
          '<a class="qs-cmd-pill" href="#/map">探索百景地图</a>' +
          '<a class="qs-cmd-pill" href="#/planner">定制逐日行程</a>' +
          '<a class="qs-cmd-pill" href="#/favorites?tab=visited">中国旅行护照</a>' +
          '<button type="button" class="qs-cmd-pill" data-qs-cmd="random">随机去一处</button>' +
          '<button type="button" class="qs-cmd-pill" data-qs-cmd="theme">切换深浅主题</button></div>'
        : '';
      if (!hits.length) {
        listEl.innerHTML = '<p class="qs-hint">未找到与「' + esc(q) + '」匹配的目的地，可试试省份、城市或主题名（如 雪、海岛、古镇）。</p>';
        return;
      }
      listEl.innerHTML = quickCmds +
        '<p class="qs-meta">' + (kw ? '匹配结果（前 ' + hits.length + ' 项 · ↑↓ 选择，Enter 直达）' : '精选速览 · 共收录 ' + cachedIndex.length + ' 处目的地 · ↑↓ 键盘选择') + '</p>' +
        '<ul class="qs-list">' + hits.map((d, i) => {
          const place = d.province + (d.city && d.city !== d.province ? ' · ' + d.city : '');
          const days = d.suggestedDays ? d.suggestedDays.min + '–' + d.suggestedDays.max + ' 天' : '';
          return '<li><a class="qs-item' + (i === 0 && kw ? ' is-active' : '') + '" href="#/dest/' + encodeURIComponent(d.id) + '">' +
            (d.coverThumb ? '<img src="' + esc(d.coverThumb) + '" alt="" width="64" height="40" loading="lazy">' : '') +
            '<span class="qs-item-text"><strong>' + esc(d.name) + '</strong><span>' + esc(place) + (days ? ' · ' + esc(days) : '') + '</span></span>' +
            '<span class="qs-go" aria-hidden="true">→</span></a></li>';
        }).join('') + '</ul>';
      if (kw && hits.length) activeIdx = 0;
    }

    async function openModal() {
      modal.hidden = false;
      input.value = '';
      renderHits('');
      input.focus();
      if (!cachedIndex) {
        try { cachedIndex = await CTA.dataService.loadIndex(); renderHits(input.value); }
        catch (e) { listEl.innerHTML = '<p class="qs-hint">索引加载失败，请稍后重试。</p>'; }
      }
    }
    function closeModal() { modal.hidden = true; }

    if (trigger) trigger.addEventListener('click', openModal);
    modal.querySelector('#qs-close').addEventListener('click', closeModal);
    modal.addEventListener('click', e => {
      const cmdBtn = e.target.closest && e.target.closest('[data-qs-cmd]');
      if (cmdBtn) {
        const cmd = cmdBtn.getAttribute('data-qs-cmd');
        closeModal();
        if (cmd === 'random' && cachedIndex && cachedIndex.length) {
          const pick = cachedIndex[Math.floor(Math.random() * cachedIndex.length)];
          location.hash = '#/dest/' + encodeURIComponent(pick.id);
        } else if (cmd === 'theme') {
          const tBtn = document.querySelector('[data-toggle-theme]');
          if (tBtn) tBtn.click();
        }
        return;
      }
      if (e.target === modal || e.target.closest('.qs-item') || e.target.closest('.qs-cmd-pill')) closeModal();
    });
    input.addEventListener('input', () => renderHits(input.value));
    input.addEventListener('keydown', e => {
      const items = listEl.querySelectorAll('.qs-item');
      if (!items.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
        syncActiveItem();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        syncActiveItem();
      } else if (e.key === 'Enter' && activeIdx >= 0 && items[activeIdx]) {
        e.preventDefault();
        const href = items[activeIdx].getAttribute('href');
        closeModal();
        if (href) location.hash = href;
      }
    });
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (modal.hidden) openModal(); else closeModal();
      } else if (e.key === 'Escape' && !modal.hidden) {
        closeModal();
      }
    });
  }

  /* B15：目的地横向对比小组件（最多选 3 处并排比较季节、天数、主题与简介，支持一键带入规划器）。 */
  function setupCompareWidget() {
    let picked = [];
    let indexCache = null;
    const bar = document.createElement('div');
    bar.id = 'cta-compare-bar';
    bar.className = 'cmp-bar';
    bar.hidden = true;
    bar.innerHTML =
      '<div class="cmp-bar-inner"><span class="cmp-bar-label">对比栏 (<b id="cmp-cnt">0</b>/3)</span>' +
      '<div class="cmp-bar-chips" id="cmp-chips"></div>' +
      '<div class="cmp-bar-acts"><button type="button" class="btn-ghost cmp-clear" id="cmp-clear">清空</button>' +
      '<button type="button" class="btn cmp-open" id="cmp-open">并排对比</button></div></div>';
    document.body.appendChild(bar);

    const modal = document.createElement('div');
    modal.id = 'cta-compare-modal';
    modal.className = 'qs-backdrop cmp-backdrop';
    modal.hidden = true;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', '目的地并排对比');
    modal.innerHTML =
      '<div class="cmp-dialog"><div class="cmp-dialog-head"><h3>目的地对比</h3>' +
      '<button type="button" class="qs-close" id="cmp-close" aria-label="关闭对比">Esc</button></div>' +
      '<div class="cmp-dialog-body" id="cmp-body"></div></div>';
    document.body.appendChild(modal);

    async function ensureIndex() {
      if (!indexCache) {
        try { indexCache = await CTA.dataService.loadIndex(); } catch (e) { indexCache = []; }
      }
      return indexCache;
    }
    function syncButtons() {
      document.querySelectorAll('[data-compare]').forEach(b => {
        const on = picked.indexOf(b.getAttribute('data-compare')) !== -1;
        b.setAttribute('aria-pressed', String(on));
        b.textContent = on ? '✓ 已选对比' : '⇄ 对比';
      });
    }
    async function renderBar() {
      syncButtons();
      if (!picked.length) { bar.hidden = true; return; }
      const idx = await ensureIndex();
      const esc = CTA.ui.esc;
      bar.querySelector('#cmp-cnt').textContent = String(picked.length);
      bar.querySelector('#cmp-chips').innerHTML = picked.map(id => {
        const d = idx.find(x => x.id === id);
        return d ? '<span class="cmp-chip">' + esc(d.name) + '<button type="button" data-cmp-rm="' + esc(id) + '" aria-label="移出对比">×</button></span>' : '';
      }).join('');
      bar.querySelector('#cmp-open').disabled = picked.length < 2;
      bar.hidden = false;
    }
    async function openCompare() {
      if (picked.length < 2) { CTA.ui.toast('请至少选择 2 个目的地进行对比'); return; }
      const idx = await ensureIndex();
      const esc = CTA.ui.esc;
      const items = picked.map(id => idx.find(x => x.id === id)).filter(Boolean);
      /* B37：并排对比弹窗计算两两真实直线距离（WGS-84 Haversine），帮助判断是否适合串联同行 */
      let distPairs = [];
      if (CTA.plannerGeo && items.length >= 2) {
        for (let a = 0; a < items.length; a++) {
          for (let b = a + 1; b < items.length; b++) {
            const km = CTA.plannerGeo.haversineKm(items[a].location, items[b].location);
            if (typeof km === 'number' && !isNaN(km)) {
              distPairs.push(esc(items[a].name) + ' ↔ ' + esc(items[b].name) + ' 约 ' + Math.round(km) + ' km');
            }
          }
        }
      }
      const distBar = distPairs.length
        ? '<p class="cmp-dist-bar"><strong>直线间距参考：</strong>' + distPairs.join(' · ') + '</p>'
        : '';
      modal.querySelector('#cmp-body').innerHTML = distBar +
        '<div class="cmp-grid" style="grid-template-columns:repeat(' + items.length + ',1fr)">' +
        items.map(d => {
          const place = d.province + (d.city && d.city !== d.province ? ' · ' + d.city : '');
          const seasons = (d.bestSeasons || []).map(s => CTA.ui.seasonLabel(s)).join('、') || '—';
          const days = d.suggestedDays ? d.suggestedDays.min + '–' + d.suggestedDays.max + ' 天' : '—';
          const themes = (d.themes || []).map(t => (CTA.themeLabels || {})[t] || t).join(' · ') || '—';
          const vis = CTA.store && typeof CTA.store.isVisited === 'function' && CTA.store.isVisited(d.id);
          return '<article class="cmp-col">' +
            '<a class="cmp-col-img" href="#/dest/' + encodeURIComponent(d.id) + '"><img src="' + esc(d.coverThumb || d.coverFull) + '" alt="' + esc(d.name) + '"></a>' +
            '<h4><a href="#/dest/' + encodeURIComponent(d.id) + '">' + esc(d.name) + '</a></h4>' +
            '<dl class="cmp-dl">' +
            '<div><dt>地区</dt><dd>' + esc(place) + '</dd></div>' +
            '<div><dt>建议天数</dt><dd>' + esc(days) + '</dd></div>' +
            '<div><dt>适游季节</dt><dd>' + esc(seasons) + '</dd></div>' +
            '<div><dt>旅行主题</dt><dd>' + esc(themes) + '</dd></div>' +
            '<div><dt>旅行足迹</dt><dd>' + (vis ? '✓ 已去过' : '待探索') + '</dd></div>' +
            '</dl><p class="cmp-sum">' + esc(d.summary || '') + '</p></article>';
        }).join('') + '</div>' +
        '<div class="cmp-dialog-foot"><a class="btn" id="cmp-plan-all" href="#/planner?dest=' + picked.map(encodeURIComponent).join(',') + '&days=' + Math.max(3, items.length) + '&auto=1">一起加入行程规划 →</a></div>';
      modal.hidden = false;
    }

    document.addEventListener('click', function (e) {
      const btn = e.target.closest && e.target.closest('[data-compare]');
      if (btn) {
        const id = btn.getAttribute('data-compare');
        const i = picked.indexOf(id);
        if (i !== -1) { picked.splice(i, 1); CTA.ui.toast('已移出对比'); }
        else if (picked.length >= 3) { CTA.ui.toast('最多同时对比 3 个目的地'); return; }
        else { picked.push(id); CTA.ui.toast('已加入对比（' + picked.length + '/3）'); }
        renderBar();
        return;
      }
      const rm = e.target.closest && e.target.closest('[data-cmp-rm]');
      if (rm) { picked = picked.filter(x => x !== rm.getAttribute('data-cmp-rm')); renderBar(); return; }
      if (e.target.id === 'cmp-clear') { picked = []; renderBar(); return; }
      if (e.target.id === 'cmp-open') { openCompare(); return; }
      if (e.target.id === 'cmp-close' || e.target === modal || e.target.closest('#cmp-plan-all') || e.target.closest('.cmp-col a')) {
        modal.hidden = true;
      }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) modal.hidden = true; });
    window.addEventListener('hashchange', () => { setTimeout(syncButtons, 80); });
  }

  /* B19：全站深色/浅色主题切换（暖黑曜石夜间主题，保存在 cta.theme.v1）。 */
  function setupThemeToggle() {
    function applyTheme(t) {
      document.documentElement.dataset.theme = t;
      document.querySelectorAll('[data-toggle-theme]').forEach(b => {
        b.textContent = t === 'dark' ? '☀' : '☾';
        b.setAttribute('aria-label', t === 'dark' ? '切换到浅色模式' : '切换到深色模式');
      });
    }
    let saved = null;
    try { saved = localStorage.getItem('cta.theme.v1'); } catch (e) {}
    applyTheme(saved === 'dark' ? 'dark' : 'light');
    document.addEventListener('click', e => {
      const vBtn = e.target.closest && e.target.closest('[data-visited]');
      if (vBtn && CTA.store && typeof CTA.store.toggleVisited === 'function') {
        const id = vBtn.getAttribute('data-visited');
        const on = CTA.store.toggleVisited(id);
        const cnt = CTA.store.getVisited().length;
        document.querySelectorAll('[data-visited="' + id + '"]').forEach(b => {
          b.setAttribute('aria-pressed', String(on));
          b.textContent = on ? '✓ 已去过' : '○ 标记去过';
        });
        CTA.ui.toast(on ? '已点亮旅行足迹（已去过 ' + cnt + ' 处）' : '已取消去过标记');
        window.dispatchEvent(new CustomEvent('cta:visited-changed', { detail: { id, visited: on, count: cnt } }));
        return;
      }
      if (!e.target.closest || !e.target.closest('[data-toggle-theme]')) return;
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('cta.theme.v1', next); } catch (err) {}
      applyTheme(next);
      CTA.ui.toast(next === 'dark' ? '已切换至深色夜间模式' : '已切换至浅色羊皮纸模式');
    });
    window.addEventListener('hashchange', () => {
      setTimeout(() => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'), 50);
    });
  }
})();
