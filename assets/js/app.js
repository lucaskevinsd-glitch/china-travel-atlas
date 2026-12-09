(function () {
  const NAV_ICONS = {
    home: '<svg class="nav-svg" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
    discover: '<svg class="nav-svg" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"/><line x1="20" y1="20" x2="16.35" y2="16.35"/></svg>',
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
    ).join('');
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
})();
