(function () {
  window.CTA = window.CTA || {};
  CTA.pages = CTA.pages || {};
  CTA.pages.favorites = async function (el, params) {
    const esc = CTA.ui.esc;
    el.innerHTML =
      '<div class="page-head"><p class="kicker">Favorites & Passport · 收藏与旅行护照</p><h1>我的收藏与足迹</h1>' +
      '<p class="page-lede" id="fav-subtitle">收藏感兴趣的目的地，点亮走过的中国足迹，支持本机数据一键备份与恢复。</p></div>' +
      '<div class="passport-bar" id="fav-passport" aria-label="旅行护照进度"></div>' +
      '<div class="fav-tabs" id="fav-tabs" role="tablist" aria-label="收藏与足迹切换"></div>' +
      '<div id="fav-body"><p class="muted">加载中…</p></div>';
    const body = el.querySelector('#fav-body');
    const subtitle = el.querySelector('#fav-subtitle');
    const passportEl = el.querySelector('#fav-passport');
    const tabsEl = el.querySelector('#fav-tabs');

    let index = [];
    try {
      index = await CTA.dataService.loadIndex();
    } catch (e) {
      body.innerHTML = CTA.ui.errorBox('DATA_LOAD_FAILED');
      return;
    }

    let activeTab = (params && params.tab === 'visited') ? 'visited' : 'favorites';
    let selectedIds = [];

    function miniAtlasHtml(items, opts) {
      const pts = items.filter(d => d.location && typeof d.location.lat === 'number' && typeof d.location.lng === 'number');
      if (!pts.length) return '';
      const proj = (lat, lng) => ({
        x: Math.round((30 + ((lng - 73) / (135 - 73)) * 500) * 10) / 10,
        y: Math.round((278 - ((lat - 18) / (54 - 18)) * 246) * 10) / 10,
      });
      const silhouette = typeof CTA.chinaSilhouetteSvg === 'function' ? CTA.chinaSilhouetteSvg(proj) : '';
      const fill = opts.gold ? '#D4A037' : '#C46C2A';
      const halo = opts.gold ? 'rgba(212,160,55,.26)' : 'rgba(196,108,42,.22)';
      const dots = pts.map(d => {
        const p = proj(d.location.lat, d.location.lng);
        return '<a href="#/dest/' + encodeURIComponent(d.id) + '" class="fav-atlas-pin" aria-label="' + esc(d.name) + '">' +
          '<circle cx="' + p.x + '" cy="' + p.y + '" r="8" fill="' + halo + '"/>' +
          '<circle cx="' + p.x + '" cy="' + p.y + '" r="4.5" fill="' + fill + '" stroke="#fff" stroke-width="1.4"/>' +
          '<text x="' + (p.x + 7) + '" y="' + (p.y + 4) + '" font-size="10.5" fill="var(--ink)" font-weight="600">' + esc(d.name) + '</text></a>';
      }).join('');
      return '<section class="fav-atlas-card" aria-label="' + esc(opts.title) + '">' +
        '<div class="fav-atlas-head"><div><p class="kicker">' + esc(opts.kicker) + '</p><h3>' + esc(opts.title) + '</h3></div>' +
        '<a class="btn-ghost" href="#/map">查看完整地图 →</a></div>' +
        '<svg class="china-atlas-svg fav-atlas-svg" viewBox="0 0 560 300" role="img" aria-label="' + esc(opts.title) + '">' +
        silhouette + dots + '</svg></section>';
    }

    function renderAll() {
      const favIds = CTA.store.getFavorites();
      const visitedIds = CTA.store && typeof CTA.store.getVisited === 'function' ? CTA.store.getVisited() : [];
      const favList = index.filter(d => favIds.indexOf(d.id) !== -1);
      const visList = index.filter(d => visitedIds.indexOf(d.id) !== -1);
      const missing = favIds.filter(id => !index.some(d => d.id === id));

      const visProvs = Array.from(new Set(visList.map(d => d.province)));
      const totalProvs = new Set(index.map(d => d.province)).size;
      const pct = index.length ? Math.round((visList.length / index.length) * 100) : 0;

      if (subtitle) {
        subtitle.textContent = '已收藏 ' + favList.length + ' 处心愿目的地 · 已点亮 ' + visList.length + ' / ' + index.length + ' 处足迹，支持本机数据一键备份与恢复。';
      }

      const noteCnt = (CTA.store && CTA.store.getAllNotes) ? Object.keys(CTA.store.getAllNotes()).length : 0;
      passportEl.innerHTML =
        '<div class="passport-info"><span class="passport-dot" aria-hidden="true"></span>' +
        '<strong>中国旅行护照</strong>' +
        '<span>已点亮 <b>' + visList.length + '</b> / ' + index.length + ' 处 · 覆盖 <b>' + visProvs.length + '</b> / ' + totalProvs + ' 省（' + pct + '%）' + (noteCnt ? ' · 备忘 <b>' + noteCnt + '</b> 条' : '') + '</span>' +
        '<div class="passport-tools">' +
        '<button type="button" class="passport-tool-btn passport-poster-btn" data-backup="poster">生成足迹海报 (.png)</button>' +
        '<button type="button" class="passport-tool-btn" data-backup="export">导出备份</button>' +
        '<label class="passport-tool-btn" tabindex="0">导入备份<input type="file" id="cta-import-file" accept=".json,application/json" hidden></label>' +
        '<a class="passport-link" href="#/map">在地图上点亮 →</a></div></div>' +
        '<div class="passport-track" aria-hidden="true"><span style="width:' + pct + '%"></span></div>';

      tabsEl.innerHTML =
        '<button type="button" role="tab" class="fav-tab' + (activeTab === 'favorites' ? ' active' : '') + '" aria-selected="' + (activeTab === 'favorites') + '" data-tab="favorites">☆ 心愿收藏 (' + favList.length + ')</button>' +
        '<button type="button" role="tab" class="fav-tab' + (activeTab === 'visited' ? ' active' : '') + '" aria-selected="' + (activeTab === 'visited') + '" data-tab="visited">✓ 我去过的地方 (' + visList.length + ')</button>';

      if (activeTab === 'visited') {
        /* B44：31 省点亮全景清单（无论是否已点亮足迹，均清晰展示各省探索进度，点击直达该省发现页） */
        const provMap = new Map();
        index.forEach(d => {
          const item = provMap.get(d.province) || { name: d.province, total: 0, visited: 0 };
          item.total += 1;
          if (visitedIds.indexOf(d.id) !== -1) item.visited += 1;
          provMap.set(d.province, item);
        });
        const provStats = Array.from(provMap.values()).sort((a, b) =>
          (b.visited > 0 ? 1 : 0) - (a.visited > 0 ? 1 : 0) ||
          b.visited - a.visited ||
          b.total - a.total ||
          a.name.localeCompare(b.name, 'zh-Hans-CN')
        );
        const provGridHtml =
          '<section class="prov-grid-card" aria-label="31 省点亮全景清单">' +
          '<div class="prov-grid-head"><div><p class="kicker">PROVINCE CHECKLIST · 31 省点亮全景</p>' +
          '<h3>全国 ' + totalProvs + ' 省级地区探索进度</h3></div>' +
          '<span class="prov-grid-meta">已点亮 <b>' + visProvs.length + '</b> / ' + totalProvs + ' 省 · 点击省名查看该省全部目的地</span></div>' +
          '<div class="prov-checklist">' + provStats.map(p => {
            const cls = 'prov-pill' + (p.visited > 0 ? ' is-lit' : '') + (p.visited >= p.total ? ' is-complete' : '');
            return '<a class="' + cls + '" href="#/discover?province=' + encodeURIComponent(p.name) + '">' +
              '<span class="prov-pill-name">' + (p.visited > 0 ? '★ ' : '') + esc(p.name) + '</span>' +
              '<span class="prov-pill-cnt">' + p.visited + ' / ' + p.total + '</span></a>';
          }).join('') + '</div></section>';

        if (!visList.length) {
          body.innerHTML =
            '<div class="empty-state fav-empty-state">' +
            '<p class="empty-title">还没有点亮任何旅行足迹</p>' +
            '<p class="empty-hint">在图鉴地图或目的地详情页点击「○ 标记去过」，即可用金色印记点亮你的中国旅行护照。</p>' +
            '<div class="empty-actions"><a class="btn" href="#/map">打开图鉴地图点亮足迹</a>' +
            '<a class="btn-ghost" href="#/discover">浏览全部 ' + index.length + ' 处目的地</a></div></div>' +
            provGridHtml;
          return;
        }
        /* B38：中国旅行护照成就勋章（完全基于真实已去过目的地统计） */
        const mtnCnt = visList.filter(d => (d.themes || []).indexOf('mountains') !== -1).length;
        const townCnt = visList.filter(d => (d.themes || []).indexOf('ancient-town') !== -1).length;
        const medals = [
          { title: '初启山河', desc: '点亮第 1 处目的地', cur: visList.length, target: 1, unit: '处' },
          { title: '山岳行者', desc: '点亮 3 处山岳风景', cur: mtnCnt, target: 3, unit: '处' },
          { title: '古镇寻踪', desc: '点亮 2 处古镇古城', cur: townCnt, target: 2, unit: '处' },
          { title: '跨省旅人', desc: '足迹覆盖 5 个省级地区', cur: visProvs.length, target: 5, unit: '省' },
          { title: '万里神州', desc: '足迹覆盖 15 个省级地区', cur: visProvs.length, target: 15, unit: '省' },
          { title: '百景藏家', desc: '点亮 20 处以上风景', cur: visList.length, target: 20, unit: '处' },
        ];
        const medalsHtml = '<section class="passport-medals" aria-label="旅行护照成就勋章">' +
          medals.map(m => {
            const ok = m.cur >= m.target;
            return '<div class="medal-card' + (ok ? ' is-unlocked' : '') + '">' +
              '<div class="medal-top"><strong>' + (ok ? '★ ' : '○ ') + m.title + '</strong><span>' + Math.min(m.cur, m.target) + ' / ' + m.target + ' ' + m.unit + '</span></div>' +
              '<p>' + m.desc + '</p></div>';
          }).join('') + '</section>';
        body.innerHTML =
          miniAtlasHtml(visList, { kicker: 'PASSPORT · 金色足迹地图', title: '我去过的 ' + visList.length + ' 处中国风景', gold: true }) +
          medalsHtml +
          provGridHtml +
          '<div class="card-grid">' + visList.map(d => CTA.ui.destCard(d, { no: index.findIndex(x => x.id === d.id) + 1 })).join('') + '</div>';
        return;
      }

      /* —— Tab 1：心愿收藏（完整保留 C2-A 多选联动规划器） —— */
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
      const byId = {};
      favList.forEach(d => { byId[d.id] = d; });
      selectedIds = selectedIds.filter(id => byId[id]);

      function renderSelection() {
        const bar = body.querySelector('#fav-plan-bar');
        if (!bar) return;
        const n = selectedIds.length;
        bar.querySelector('#fav-picked-count').textContent = n ? '已选 ' + n + ' 个目的地' : '未选择目的地';
        bar.querySelector('#fav-picked-list').innerHTML = selectedIds.map((id, i) => {
          const d = byId[id];
          if (!d) return '';
          return '<li><span>' + (i + 1) + '. ' + esc(d.name) + '</span>' +
            '<span class="fav-picked-actions">' +
            '<button type="button" data-act="pick-up" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="上移' + esc(d.name) + '">↑</button>' +
            '<button type="button" data-act="pick-down" data-i="' + i + '"' + (i === n - 1 ? ' disabled' : '') + ' aria-label="下移' + esc(d.name) + '">↓</button>' +
            '<button type="button" data-act="pick-remove" data-i="' + i + '" aria-label="取消选择' + esc(d.name) + '">✕</button>' +
            '</span></li>';
        }).join('');
        bar.querySelector('[data-act="plan-selected"]').disabled = n === 0;
      }

      body.innerHTML = (favList.length
        ? '<div class="fav-top-grid">' +
          '<section class="fav-plan-bar" id="fav-plan-bar" aria-label="规划所选目的地">' +
          '<p><strong id="fav-picked-count">未选择目的地</strong><span class="muted"> · 按所选顺序带入规划器。</span></p>' +
          '<ol id="fav-picked-list" class="fav-picked-list"></ol>' +
          '<div class="fav-plan-actions">' +
          '<button type="button" data-act="select-all">全选当前收藏</button>' +
          '<button type="button" data-act="deselect-all">取消全选</button>' +
          '<button type="button" data-act="plan-selected" disabled>使用所选目的地规划行程</button>' +
          '</div></section>' +
          miniAtlasHtml(favList, { kicker: 'FOOTPRINT · 收藏足迹', title: '你的心愿目的地分布', gold: false }) + '</div>' +
          '<div class="card-grid">' + favList.map(d => CTA.ui.destCard(d, { no: index.findIndex(x => x.id === d.id) + 1, pick: true })).join('') + '</div>'
        : CTA.ui.emptyState('收藏的目的地尚未发布', '收藏记录仍保存在本机，待目的地发布后会自动出现在这里。')) +
        (missing.length ? '<p class="muted">另有 ' + missing.length + ' 条收藏对应的目的地当前未发布。</p>' : '');
      renderSelection();
    }

    tabsEl.addEventListener('click', e => {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      activeTab = btn.getAttribute('data-tab');
      renderAll();
    });

    /* B30：零依赖 HTML5 Canvas 中国旅行护照分享海报（1200x800 高清羊皮纸质感 PNG，实时绘制真实 WGS-84 陆地轮廓与百景金色足迹） */
    function exportPassportPosterPng() {
      const visSet = new Set((CTA.store && CTA.store.getVisited) ? CTA.store.getVisited() : []);
      const favCount = CTA.store ? CTA.store.getFavorites().length : 0;
      const visList = index.filter(d => visSet.has(d.id));
      const visProvs = Array.from(new Set(visList.map(d => d.province)));
      const totalProvs = new Set(index.map(d => d.province)).size;
      const pct = index.length ? Math.round((visList.length / index.length) * 100) : 0;

      const c = document.createElement('canvas');
      c.width = 1200; c.height = 800;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#F7F3EA';
      ctx.fillRect(0, 0, 1200, 800);
      ctx.strokeStyle = '#DDD5C4';
      ctx.lineWidth = 2;
      ctx.strokeRect(28, 28, 1144, 744);

      ctx.fillStyle = '#9C5622';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText('CHINA TRAVEL ATLAS · 中国旅行护照', 64, 82);
      ctx.fillStyle = '#1E2A26';
      ctx.font = 'bold 42px Georgia, serif';
      ctx.fillText('我的中国百景旅行足迹', 64, 134);
      ctx.fillStyle = '#4B5B54';
      ctx.font = '20px sans-serif';
      ctx.fillText('已点亮 ' + visList.length + ' / ' + index.length + ' 处目的地 · 覆盖 ' + visProvs.length + ' / ' + totalProvs + ' 个省级地区（' + pct + '%）· 心愿收藏 ' + favCount + ' 处', 64, 174);

      const proj = (lat, lng) => ({
        x: 110 + ((lng - 73) / (135 - 73)) * 960,
        y: 650 - ((lat - 18) / (54 - 18)) * 430,
      });
      if (CTA.chinaPolys) {
        const drawPoly = pts => {
          ctx.beginPath();
          pts.forEach((pt, idx) => {
            const p = proj(pt[0], pt[1]);
            if (idx === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        };
        ctx.fillStyle = 'rgba(31, 92, 77, 0.08)';
        ctx.strokeStyle = 'rgba(31, 92, 77, 0.35)';
        ctx.lineWidth = 2;
        drawPoly(CTA.chinaPolys.mainland);
        drawPoly(CTA.chinaPolys.hainan);
      }
      index.forEach(d => {
        if (!d.location || typeof d.location.lat !== 'number') return;
        const p = proj(d.location.lat, d.location.lng);
        const on = visSet.has(d.id);
        if (on) {
          ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(212, 160, 55, 0.28)'; ctx.fill();
        }
        ctx.beginPath(); ctx.arc(p.x, p.y, on ? 6.5 : 3.8, 0, Math.PI * 2);
        ctx.fillStyle = on ? '#D4A037' : '#B5BEB9'; ctx.fill();
        ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.6; ctx.stroke();
      });

      ctx.fillStyle = '#4B5B54';
      ctx.font = '15px sans-serif';
      const provText = visProvs.length ? '已点亮省份：' + visProvs.slice(0, 12).join(' · ') + (visProvs.length > 12 ? ' 等' : '') : '尚未点亮足迹，欢迎在图鉴地图上开启你的中国旅程';
      ctx.fillText(provText, 64, 712);
      ctx.fillStyle = '#1F5C4D';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('中国旅行图鉴 China Travel Atlas · ' + new Date().toISOString().slice(0, 10), 64, 744);

      const a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = 'china-travel-passport-' + new Date().toISOString().slice(0, 10) + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      CTA.ui.toast('已生成高清中国旅行护照海报 (.png)');
    }

    passportEl.addEventListener('click', e => {
      if (e.target.closest('[data-backup="poster"]')) {
        try { exportPassportPosterPng(); } catch (err) { CTA.ui.toast('生成海报失败'); }
        return;
      }
      const exp = e.target.closest('[data-backup="export"]');
      if (!exp || !CTA.store || typeof CTA.store.exportUserData !== 'function') return;
      try {
        const data = JSON.stringify(CTA.store.exportUserData(), null, 2);
        const blob = new Blob([data], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'china-travel-atlas-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        CTA.ui.toast('已导出旅行数据备份文件 (.json)');
      } catch (err) { CTA.ui.toast('导出失败'); }
    });

    passportEl.addEventListener('change', e => {
      const fileInput = e.target.closest('#cta-import-file');
      if (!fileInput || !fileInput.files || !fileInput.files[0]) return;
      const reader = new FileReader();
      reader.onload = () => {
        const res = CTA.store && CTA.store.importUserData ? CTA.store.importUserData(String(reader.result || '')) : { ok: false };
        if (res.ok) {
          CTA.ui.toast('导入成功：收藏 ' + res.favorites + ' 处 · 已去过 ' + res.visited + ' 处');
          renderAll();
        } else {
          CTA.ui.toast('备份文件格式无效，请选择本站导出的 .json 文件');
        }
      };
      reader.readAsText(fileInput.files[0], 'utf-8');
    });

    body.addEventListener('change', function (e) {
      const cb = e.target.closest && e.target.closest('[data-pick]');
      if (!cb) return;
      const id = cb.getAttribute('data-pick');
      if (cb.checked) { if (selectedIds.indexOf(id) === -1) selectedIds.push(id); }
      else selectedIds = selectedIds.filter(x => x !== id);
      const card = cb.closest('.dest-card');
      if (card) card.classList.toggle('picked', cb.checked);
      renderAll();
    });

    body.addEventListener('click', function (e) {
      const btn = e.target.closest && e.target.closest('button[data-act]');
      if (btn) {
        const act = btn.getAttribute('data-act');
        const i = parseInt(btn.getAttribute('data-i'), 10);
        const favIds = CTA.store.getFavorites();
        if (act === 'pick-up' && i > 0) {
          const t = selectedIds[i - 1]; selectedIds[i - 1] = selectedIds[i]; selectedIds[i] = t;
          renderAll();
        } else if (act === 'pick-down' && i < selectedIds.length - 1) {
          const t = selectedIds[i + 1]; selectedIds[i + 1] = selectedIds[i]; selectedIds[i] = t;
          renderAll();
        } else if (act === 'pick-remove') {
          selectedIds = selectedIds.filter((_, j) => j !== i);
          renderAll();
        } else if (act === 'select-all') {
          selectedIds = index.filter(d => favIds.indexOf(d.id) !== -1).map(d => d.id);
          renderAll();
        } else if (act === 'deselect-all') {
          selectedIds = [];
          renderAll();
        } else if (act === 'plan-selected') {
          if (!selectedIds.length) return;
          location.hash = '#/planner?dest=' + selectedIds.map(encodeURIComponent).join(',');
        }
        return;
      }
      if (e.target.closest && e.target.closest('[data-fav]')) {
        setTimeout(renderAll, 0);
      }
    });

    const onVisChange = () => { if (document.contains(body)) renderAll(); };
    window.addEventListener('cta:visited-changed', onVisChange);
    window.addEventListener('hashchange', function cleanupFav() {
      window.removeEventListener('cta:visited-changed', onVisChange);
      window.removeEventListener('hashchange', cleanupFav);
    });

    renderAll();
  };
})();
