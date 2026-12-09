/* Hash 路由：#/ 首页，#/discover，#/dest/<id>，#/planner，#/favorites，#/credits。未知路由显示未找到页，不白屏。 */
(function () {
  window.CTA = window.CTA || {};
  function parseHash() {
    const raw = (location.hash || '#/').slice(1);
    const qIdx = raw.indexOf('?');
    const path = qIdx === -1 ? raw : raw.slice(0, qIdx);
    const params = {};
    if (qIdx !== -1) new URLSearchParams(raw.slice(qIdx + 1)).forEach((v, k) => { params[k] = v; });
    const parts = path.split('/').filter(Boolean);
    return { parts, params };
  }
  function setActive(routeId) {
    document.querySelectorAll('[data-route]').forEach(a => {
      a.classList.toggle('active', a.getAttribute('data-route') === routeId);
    });
  }
  /* C3-2.2：页面级路由签名（仅路径部分，不含查询参数）——同页参数变化（如发现页筛选、规划器指定）
     不算页面切换，不移动焦点，避免打断用户正在进行的操作。 */
  let prevRouteSig = null;
  const ROUTE_TITLES = {
    home: 'China Travel Atlas · 中国旅行图鉴',
    discover: '发现目的地 · 中国旅行图鉴',
    map: '图鉴地图 · 中国旅行图鉴',
    planner: '旅行规划 · 中国旅行图鉴',
    favorites: '我的收藏 · 中国旅行图鉴',
    credits: '摄影版权 · 中国旅行图鉴',
    notfound: '页面未找到 · 中国旅行图鉴',
    error: '加载失败 · 中国旅行图鉴',
  };
  async function render() {
    const main = document.getElementById('app');
    const { parts, params } = parseHash();
    const routeSig = parts.join('/');
    const isPageChange = prevRouteSig !== null && prevRouteSig !== routeSig;
    prevRouteSig = routeSig;
    window.scrollTo(0, 0);
    /* 首页沉浸轮播时隐藏全局顶栏（顶栏在首屏之后以页内导航形式出现）；其他路由恢复。
       C3-4：首绘前已由 index.html 内联脚本按 hash 预置 home-hero（避免挂载位移），此处按路由同步切换，
       不得先无条件移除再等异步挂载加回；非首页同时撤掉启动加载态的 home-boot。 */
    document.body.classList.toggle('home-hero', parts.length === 0);
    if (parts.length !== 0) document.body.classList.remove('home-boot');
    let titleKey = 'notfound';
    try {
      if (parts.length === 0) { setActive('home'); await CTA.pages.home(main); titleKey = 'home'; }
      else if (parts[0] === 'discover') { setActive('discover'); await CTA.pages.discover(main, params); titleKey = 'discover'; }
      else if (parts[0] === 'map') { setActive('map'); await CTA.pages.map(main, params); titleKey = 'map'; }
      else if (parts[0] === 'dest' && parts[1]) { setActive('discover'); await CTA.pages.detail(main, { id: decodeURIComponent(parts[1]) }); titleKey = 'detail'; }
      else if (parts[0] === 'planner') { setActive('planner'); await CTA.pages.planner(main, params); titleKey = 'planner'; }
      else if (parts[0] === 'favorites') { setActive('favorites'); await CTA.pages.favorites(main); titleKey = 'favorites'; }
      else if (parts[0] === 'credits') { setActive(''); await CTA.pages.credits(main, params); titleKey = 'credits'; }
      else {
        setActive('');
        main.innerHTML = '<h1>页面未找到</h1>' + CTA.ui.errorBox('DATA_NOT_FOUND') + '<p><a href="#/">返回首页</a></p>';
        titleKey = 'notfound';
      }
    } catch (e) {
      main.innerHTML = '<h1>加载失败</h1>' + CTA.ui.errorBox('UNKNOWN');
      if (window.console) console.error(e);
      titleKey = 'error';
    }
    /* C3-2.2：页面标题随路由更新；详情页用渲染出的 h1（目的地名，未找到时为“未找到”）。 */
    if (titleKey === 'detail') {
      const h1 = main.querySelector('h1');
      document.title = (h1 ? h1.textContent.trim() : '目的地详情') + ' · 中国旅行图鉴';
    } else {
      document.title = ROUTE_TITLES[titleKey] || ROUTE_TITLES.notfound;
    }
    /* C3-2.2：仅页面级切换时移动焦点——移到新页 h1（读屏播报标题），无 h1 时回退到 #app；
       首轮渲染与同页参数变化不移动，避免抢焦点。 */
    if (isPageChange) {
      const h1 = main.querySelector('h1');
      const target = h1 || main;
      if (h1 && !h1.hasAttribute('tabindex')) h1.setAttribute('tabindex', '-1');
      if (target && target.focus) target.focus({ preventScroll: true });
    }
  }
  CTA.router = { render, parseHash };
})();
