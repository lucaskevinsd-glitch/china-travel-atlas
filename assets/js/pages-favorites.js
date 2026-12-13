(function () {
  window.CTA = window.CTA || {};
  CTA.pages = CTA.pages || {};
  CTA.pages.favorites = async function (el) {
    el.innerHTML =
      '<div class="page-head"><p class="kicker">Favorites & Passport · 收藏与旅行护照</p><h1>我的收藏与足迹</h1>' +
      '<p class="page-lede" id="fav-subtitle">收藏感兴趣的目的地，勾选后可按顺序一键带入旅行规划。</p></div>' +
      '<div class="passport-bar" id="fav-passport" aria-label="旅行护照进度"></div>' +
      '<div id="fav-body"><p class="muted">加载中…</p></div>';
    const body = el.querySelector('#fav-body');
    const subtitle = el.querySelector('#fav-subtitle');
    const passportEl = el.querySelector('#fav-passport');
    const favIds = CTA.store.getFavorites();
    const visitedIds = CTA.store && typeof CTA.store.getVisited === 'function' ? CTA.store.getVisited() : [];
    (async () => {
      if (!passportEl) return;
      try {
        const idx = await CTA.dataService.loadIndex();
        const vDests = idx.filter(d => visitedIds.indexOf(d.id) !== -1);
        const provs = new Set(vDests.map(d => d.province));
        const totalProvs = new Set(idx.map(d => d.province)).size;
        const pct = idx.length ? Math.round((vDests.length / idx.length) * 100) : 0;
        passportEl.innerHTML =
          '<div class="passport-info"><span class="passport-dot" aria-hidden="true"></span>' +
          '<strong>中国旅行护照</strong>' +
          '<span>已点亮 <b>' + vDests.length + '</b> / ' + idx.length + ' 处 · 覆盖 <b>' + provs.size + '</b> / ' + totalProvs + ' 省（' + pct + '%）</span>' +
          '<a class="passport-link" href="#/map">在地图上点亮更多 →</a></div>' +
          '<div class="passport-track" aria-hidden="true"><span style="width:' + pct + '%"></span></div>';
      } catch (e) {}
    })();
    if (!favIds.length) {
      body.innerHTML =
        '<div class="empty-state fav-empty-state">' +
        '<p class="empty-title">还没有收藏目的地</p>' +
        '<p class="empty-hint">在发现页或目的地详情页点击「收藏」，即可把心仪的目的地存到这里（保存在本机浏览器）。</p>' +
        '<div class="empty-actions"><a class="btn" href="#/discover">去发现目的地</a>' +
        '<a class="btn-ghost" href="#/map">打开图鉴地图</a>' +
        '<a class="btn-ghost" href="#/planner">打开旅行规划</a></div></div>';
      return;
    }
    try {
      const index = await CTA.dataService.loadIndex();
      const list = index.filter(d => favIds.indexOf(d.id) !== -1);
      const missing = favIds.filter(id => !index.some(d => d.id === id));
      if (subtitle && list.length) {
        const provs = {};
        list.forEach(d => { if (d.province) provs[d.province] = true; });
        subtitle.textContent = '已收藏 ' + list.length + ' 个目的地 · 覆盖 ' + Object.keys(provs).length + ' 个省级地区，勾选后可按顺序一键带入旅行规划。';
      }
      /* C2-A：多选联动——选择状态只存在于本页内存（不改收藏数据结构），按选择顺序经 URL 带入规划器。 */
      let selectedIds = [];
      const byId = {};
      list.forEach(d => { byId[d.id] = d; });
      function renderSelection() {
        const bar = body.querySelector('#fav-plan-bar');
        if (!bar) return;
        const n = selectedIds.length;
        bar.querySelector('#fav-picked-count').textContent = n ? '已选 ' + n + ' 个目的地' : '未选择目的地';
        bar.querySelector('#fav-picked-list').innerHTML = selectedIds.map((id, i) => {
          const d = byId[id];
          if (!d) return '';
          return '<li><span>' + (i + 1) + '. ' + CTA.ui.esc(d.name) + '</span>' +
            '<span class="fav-picked-actions">' +
            '<button type="button" data-act="pick-up" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="上移' + CTA.ui.esc(d.name) + '">↑</button>' +
            '<button type="button" data-act="pick-down" data-i="' + i + '"' + (i === n - 1 ? ' disabled' : '') + ' aria-label="下移' + CTA.ui.esc(d.name) + '">↓</button>' +
            '<button type="button" data-act="pick-remove" data-i="' + i + '" aria-label="取消选择' + CTA.ui.esc(d.name) + '">✕</button>' +
            '</span></li>';
        }).join('');
        bar.querySelector('[data-act="plan-selected"]').disabled = n === 0;
      }
      function setSelected(ids) {
        selectedIds = ids.filter(id => byId[id]);
        body.querySelectorAll('[data-pick]').forEach(cb => {
          const on = selectedIds.indexOf(cb.getAttribute('data-pick')) !== -1;
          cb.checked = on;
          const card = cb.closest('.dest-card');
          if (card) card.classList.toggle('picked', on);
        });
        renderSelection();
      }
      /* B21：收藏足迹微缩地图（使用与首页/地图页同源的 WGS-84 投影与真实中国陆地轮廓） */
      function favMiniAtlasHtml(items) {
        const pts = items.filter(d => d.location && typeof d.location.lat === 'number' && typeof d.location.lng === 'number');
        if (!pts.length) return '';
        const proj = (lat, lng) => ({
          x: Math.round((30 + ((lng - 73) / (135 - 73)) * 500) * 10) / 10,
          y: Math.round((278 - ((lat - 18) / (54 - 18)) * 246) * 10) / 10,
        });
        const silhouette = typeof CTA.chinaSilhouetteSvg === 'function' ? CTA.chinaSilhouetteSvg(proj) : '';
        const dots = pts.map(d => {
          const p = proj(d.location.lat, d.location.lng);
          return '<a href="#/dest/' + encodeURIComponent(d.id) + '" class="fav-atlas-pin" aria-label="' + CTA.ui.esc(d.name) + '">' +
            '<circle cx="' + p.x + '" cy="' + p.y + '" r="8" fill="rgba(196,108,42,.22)"/>' +
            '<circle cx="' + p.x + '" cy="' + p.y + '" r="4.5" fill="#C46C2A" stroke="#fff" stroke-width="1.4"/>' +
            '<text x="' + (p.x + 7) + '" y="' + (p.y + 4) + '" font-size="10.5" fill="var(--ink)" font-weight="600">' + CTA.ui.esc(d.name) + '</text></a>';
        }).join('');
        return '<section class="fav-atlas-card" aria-label="收藏目的地地理分布">' +
          '<div class="fav-atlas-head"><div><p class="kicker">FOOTPRINT · 收藏足迹</p><h3>你的心愿目的地分布</h3></div>' +
          '<a class="btn-ghost" href="#/map">查看完整地图 →</a></div>' +
          '<svg class="china-atlas-svg fav-atlas-svg" viewBox="0 0 560 300" role="img" aria-label="已收藏目的地的全国地理分布图">' +
          silhouette + dots + '</svg></section>';
      }
      body.innerHTML = (list.length
        ? '<div class="fav-top-grid">' +
          '<section class="fav-plan-bar" id="fav-plan-bar" aria-label="规划所选目的地">' +
          '<p><strong id="fav-picked-count">未选择目的地</strong><span class="muted"> · 按所选顺序带入规划器。</span></p>' +
          '<ol id="fav-picked-list" class="fav-picked-list"></ol>' +
          '<div class="fav-plan-actions">' +
          '<button type="button" data-act="select-all">全选当前收藏</button>' +
          '<button type="button" data-act="deselect-all">取消全选</button>' +
          '<button type="button" data-act="plan-selected" disabled>使用所选目的地规划行程</button>' +
          '</div></section>' +
          favMiniAtlasHtml(list) + '</div>' +
          '<div class="card-grid">' + list.map(d => CTA.ui.destCard(d, { no: index.findIndex(x => x.id === d.id) + 1, pick: true })).join('') + '</div>'
        : CTA.ui.emptyState('收藏的目的地尚未发布', '收藏记录仍保存在本机，待目的地发布后会自动出现在这里。')) +
        (missing.length ? '<p class="muted">另有 ' + missing.length + ' 条收藏对应的目的地当前未发布。</p>' : '');
      if (!list.length) return;
      /* 勾选/取消勾选：只改页面内选择状态，不改收藏数据。 */
      body.addEventListener('change', function (e) {
        const cb = e.target.closest && e.target.closest('[data-pick]');
        if (!cb) return;
        const id = cb.getAttribute('data-pick');
        if (cb.checked) { if (selectedIds.indexOf(id) === -1) selectedIds.push(id); }
        else selectedIds = selectedIds.filter(x => x !== id);
        const card = cb.closest('.dest-card');
        if (card) card.classList.toggle('picked', cb.checked);
        renderSelection();
      });
      /* 选择顺序调整 / 全选 / 取消全选 / 跳转规划器。 */
      body.addEventListener('click', function (e) {
        const btn = e.target.closest && e.target.closest('button[data-act]');
        if (!btn) return;
        const act = btn.getAttribute('data-act');
        const i = parseInt(btn.getAttribute('data-i'), 10);
        if (act === 'pick-up' && i > 0) {
          const t = selectedIds[i - 1]; selectedIds[i - 1] = selectedIds[i]; selectedIds[i] = t;
          renderSelection();
        } else if (act === 'pick-down' && i < selectedIds.length - 1) {
          const t = selectedIds[i + 1]; selectedIds[i + 1] = selectedIds[i]; selectedIds[i] = t;
          renderSelection();
        } else if (act === 'pick-remove') {
          setSelected(selectedIds.filter((_, j) => j !== i));
        } else if (act === 'select-all') {
          setSelected(list.map(d => d.id));
        } else if (act === 'deselect-all') {
          setSelected([]);
        } else if (act === 'plan-selected') {
          if (!selectedIds.length) return;
          location.hash = '#/planner?dest=' + selectedIds.map(encodeURIComponent).join(',');
        }
      });
      /* 取消收藏后同步移除其选择（选择只针对仍在收藏中的目的地）。 */
      body.addEventListener('click', function (e) {
        const favBtn = e.target.closest && e.target.closest('[data-fav]');
        if (!favBtn) return;
        setTimeout(function () {
          const still = CTA.store.getFavorites();
          if (selectedIds.some(id => still.indexOf(id) === -1)) setSelected(selectedIds.filter(id => still.indexOf(id) !== -1));
        }, 0);
      });
    } catch (e) { body.innerHTML = CTA.ui.errorBox('DATA_LOAD_FAILED'); }
  };
})();
