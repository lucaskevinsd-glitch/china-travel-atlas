/* B18：交互式中国旅行图鉴探索地图专页（#/map）
 * 纯 SVG + 真实 WGS-84 经纬度坐标，零外部地图密钥、100% 离线可用。
 * 支持按地理大区 / 主题 / 季节实时筛选全部 75 处目的地，点击坐标点即刻预览图文卡片与 300km 邻近联动。 */
(function () {
  window.CTA = window.CTA || {};
  CTA.pages = CTA.pages || {};
  const REGIONS = [
    { id: '', label: '全国 7 区', provs: null },
    { id: 'east', label: '华东', provs: ['浙江省', '江苏省', '上海市', '安徽省', '福建省', '江西省', '山东省'] },
    { id: 'southwest', label: '西南', provs: ['四川省', '云南省', '贵州省', '重庆市', '西藏自治区'] },
    { id: 'north', label: '华北', provs: ['北京市', '天津市', '河北省', '山西省', '内蒙古自治区'] },
    { id: 'northwest', label: '西北', provs: ['陕西省', '甘肃省', '青海省', '宁夏回族自治区', '新疆维吾尔自治区'] },
    { id: 'south', label: '华南', provs: ['广东省', '广西壮族自治区', '海南省'] },
    { id: 'central', label: '华中', provs: ['河南省', '湖北省', '湖南省'] },
    { id: 'northeast', label: '东北', provs: ['辽宁省', '吉林省', '黑龙江省'] },
  ];

  /* B20：真实 WGS-84 经纬度简化中国陆地与海南轮廓锚点（与 75 处坐标点同源投影，纯离线 SVG） */
  const CHINA_POLY = [
    [49.2,87.8],[47.8,90.8],[44.9,93.5],[42.8,96.4],[42.5,101.2],[41.8,105.0],[43.8,111.5],
    [45.2,116.5],[48.0,117.5],[49.8,119.8],[53.2,122.4],[51.5,126.6],[48.4,130.8],[48.3,134.8],
    [45.0,133.2],[42.6,130.6],[41.4,128.0],[39.8,124.2],[38.9,121.5],[40.6,120.8],[39.0,117.8],
    [37.8,119.0],[37.4,122.6],[35.6,119.8],[34.0,120.4],[31.3,121.9],[29.8,122.1],[27.6,120.7],
    [25.5,119.5],[23.3,116.8],[22.3,114.2],[21.2,110.4],[21.5,108.3],[22.8,106.5],[22.5,102.8],
    [21.4,100.5],[24.0,97.8],[28.2,97.3],[27.8,92.0],[27.8,88.8],[28.2,85.0],[30.5,81.0],
    [34.5,78.5],[37.0,75.0],[39.5,73.8],[42.2,80.2],[45.2,82.5],[47.2,85.5]
  ];
  const HAINAN_POLY = [[20.0,110.2],[19.6,111.0],[18.2,109.6],[18.5,108.7],[19.5,109.0]];
  function polyPath(pts, proj) {
    return 'M' + pts.map(p => { const c = proj(p[0], p[1]); return c.x + ',' + c.y; }).join(' L') + ' Z';
  }
  CTA.chinaPolys = { mainland: CHINA_POLY, hainan: HAINAN_POLY };
  CTA.chinaSilhouetteSvg = function (proj) {
    return '<path class="china-silhouette" d="' + polyPath(CHINA_POLY, proj) + ' ' + polyPath(HAINAN_POLY, proj) + '"/>';
  };

  function project(lat, lng) {
    const x = 44 + ((lng - 73) / (135 - 73)) * 632;
    const y = 446 - ((lat - 18) / (54 - 18)) * 400;
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  }

  CTA.pages.map = async function (el, params) {
    const esc = CTA.ui.esc;
    el.innerHTML =
      '<div class="page-head"><p class="kicker">Atlas Map · 图鉴地图</p><h1>中国旅行图鉴地图</h1>' +
      '<p class="page-lede">按真实 WGS-84 经纬度浏览全国目的地分布，按区域、主题与季节筛选，点击坐标点即刻查看详情与周边联动。</p></div>' +
      '<div class="map-controls filter-form">' +
      '<label>快速定位<input type="search" id="map-search" placeholder="输入景点或城市定位…" autocomplete="off"></label>' +
      '<label>地理区域<select id="map-region">' + REGIONS.map(r => '<option value="' + r.id + '">' + r.label + '</option>').join('') + '</select></label>' +
      '<label>旅行主题<select id="map-theme"><option value="">全部主题</option></select></label>' +
      '<label>适宜季节<select id="map-season"><option value="">不限季节</option><option value="spring">春季</option><option value="summer">夏季</option><option value="autumn">秋季</option><option value="winter">冬季</option></select></label>' +
      '<label>足迹状态<select id="map-visited"><option value="">全部</option><option value="visited">仅看已去过</option><option value="unvisited">仅看待探索</option></select></label>' +
      '<div class="map-stat-pill" id="map-count">加载中…</div></div>' +
      '<div class="map-region-pills" id="map-region-pills" role="group" aria-label="按中国七大地理大区快捷切换"></div>' +
      '<div class="passport-bar" id="map-passport" aria-label="旅行护照进度"></div>' +
      '<div class="map-layout">' +
      '<div class="map-canvas-card"><div id="map-svg-host"></div>' +
      '<div class="map-route-bar" id="map-route-bar" hidden aria-label="地图连线选点路线栏"></div>' +
      '<div class="map-canvas-foot"><p class="atlas-map-tip" id="map-hover-tip">点击任意坐标点查看详情与周边联动。</p>' +
      '<div class="map-radar-tools"><span class="muted">雷达半径：</span>' +
      '<span class="disc-view-seg" role="group" aria-label="邻近雷达半径">' +
      '<button type="button" class="disc-view-btn" data-radar-km="150" aria-pressed="false">150km</button>' +
      '<button type="button" class="disc-view-btn active" data-radar-km="300" aria-pressed="true">300km</button>' +
      '<button type="button" class="disc-view-btn" data-radar-km="600" aria-pressed="false">600km</button></span>' +
      '<button type="button" class="disc-tool-btn map-route-btn" data-toggle-route aria-pressed="false">✦ 地图连线选点</button>' +
      '<button type="button" class="disc-tool-btn" data-map-random>随机漫游</button></div></div></div>' +
      '<aside class="map-preview-panel" id="map-preview" aria-label="目的地预览"></aside></div>';

    let index = [];
    try {
      const [idx, themesDoc] = await Promise.all([CTA.dataService.loadIndex(), CTA.dataService.loadThemes()]);
      index = idx.filter(d => d.location && typeof d.location.lat === 'number');
      const tSel = el.querySelector('#map-theme');
      (themesDoc.themes || []).forEach(t => {
        const o = document.createElement('option');
        o.value = t.id; o.textContent = t.label;
        tSel.appendChild(o);
      });
    } catch (e) {
      el.querySelector('#map-svg-host').innerHTML = CTA.ui.errorBox('DATA_LOAD_FAILED');
      return;
    }

    let radarKm = 300;
    let routeMode = false;
    let routeIds = [];
    const routeBarEl = el.querySelector('#map-route-bar');
    const reqId = params && params.dest ? params.dest : '';
    let activeId = (reqId && index.some(x => x.id === reqId))
      ? reqId
      : (index.some(x => x.id === 'west-lake-hangzhou') ? 'west-lake-hangzhou' : (index[0] ? index[0].id : null));
    const searchEl = el.querySelector('#map-search');
    const regSel = el.querySelector('#map-region');
    const themeSel = el.querySelector('#map-theme');
    const seasonSel = el.querySelector('#map-season');
    const visitSel = el.querySelector('#map-visited');
    const countEl = el.querySelector('#map-count');
    const regionPillsEl = el.querySelector('#map-region-pills');
    const passportEl = el.querySelector('#map-passport');
    const svgHost = el.querySelector('#map-svg-host');
    const previewEl = el.querySelector('#map-preview');
    const tipEl = el.querySelector('#map-hover-tip');

    /* B46：中国七大地理大区快捷切换胶囊条（附实时收录景点数） */
    function renderRegionPills() {
      if (!regionPillsEl) return;
      const cur = regSel.value;
      regionPillsEl.innerHTML = REGIONS.map(r => {
        const cnt = r.provs ? index.filter(d => r.provs.indexOf(d.province) !== -1).length : index.length;
        return '<button type="button" class="theme-quick-chip" data-map-reg="' + esc(r.id) + '" aria-pressed="' + (cur === r.id) + '">' +
          esc(r.label) + ' · ' + cnt + '</button>';
      }).join('');
    }

    function visitedSet() {
      const arr = CTA.store && typeof CTA.store.getVisited === 'function' ? CTA.store.getVisited() : [];
      return new Set(arr);
    }
    function renderPassport() {
      if (!passportEl) return;
      const vSet = visitedSet();
      const vDests = index.filter(d => vSet.has(d.id));
      const provs = new Set(vDests.map(d => d.province));
      const totalProvs = new Set(index.map(d => d.province)).size;
      const pct = index.length ? Math.round((vDests.length / index.length) * 100) : 0;
      passportEl.innerHTML =
        '<div class="passport-info"><span class="passport-dot" aria-hidden="true"></span>' +
        '<strong>中国旅行护照</strong>' +
        '<span>已点亮 <b>' + vDests.length + '</b> / ' + index.length + ' 处 · 覆盖 <b>' + provs.size + '</b> / ' + totalProvs + ' 省（' + pct + '%）</span></div>' +
        '<div class="passport-track" aria-hidden="true"><span style="width:' + pct + '%"></span></div>';
    }
    function filteredList() {
      const reg = REGIONS.find(r => r.id === regSel.value);
      const th = themeSel.value;
      const se = seasonSel.value;
      const vf = visitSel ? visitSel.value : '';
      const vSet = visitedSet();
      return index.filter(d => {
        if (reg && reg.provs && reg.provs.indexOf(d.province) === -1) return false;
        if (th && (d.themes || []).indexOf(th) === -1) return false;
        if (se && (d.bestSeasons || []).indexOf(se) === -1) return false;
        if (vf === 'visited' && !vSet.has(d.id)) return false;
        if (vf === 'unvisited' && vSet.has(d.id)) return false;
        return true;
      });
    }

    function renderPreview(d) {
      if (!d) {
        previewEl.innerHTML = '<div class="empty-state"><p class="empty-title">暂无匹配目的地</p><p class="empty-hint">试试放宽区域、主题或季节筛选条件。</p></div>';
        return;
      }
      const fav = CTA.store.isFavorite(d.id);
      const vis = CTA.store && typeof CTA.store.isVisited === 'function' ? CTA.store.isVisited(d.id) : false;
      const place = d.province + (d.city && d.city !== d.province ? ' · ' + d.city : '');
      const seasons = (d.bestSeasons || []).map(s => CTA.ui.seasonLabel(s)).join(' / ') || '四季皆宜';
      const days = d.suggestedDays ? d.suggestedDays.min + '–' + d.suggestedDays.max + ' 天' : '';
      let nearbyHtml = '';
      if (CTA.plannerGeo) {
        const near = index.filter(x => x.id !== d.id).map(x => ({
          d: x, km: Math.round(CTA.plannerGeo.haversineKm(d.location, x.location) || 99999)
        })).filter(x => x.km <= radarKm).sort((a, b) => a.km - b.km).slice(0, 5);
        if (near.length) {
          const chainIds = [d.id].concat(near.slice(0, 2).map(n => n.d.id));
          nearbyHtml = '<div class="map-nearby"><div class="map-nearby-head"><h4>' + radarKm + 'km 内顺路景点（' + near.length + ' 处）</h4>' +
            '<a class="rec-nearby-cta" href="#/planner?dest=' + chainIds.map(encodeURIComponent).join(',') + '&days=' + Math.max(3, chainIds.length) + '&auto=1">一键串联规划 →</a></div><div class="map-nearby-chips">' +
            near.map(n => '<button type="button" class="cmd-pill" data-pick-dest="' + esc(n.d.id) + '">' + esc(n.d.name) + ' · ' + n.km + 'km</button>').join('') +
            '</div></div>';
        }
      }
      previewEl.innerHTML =
        '<article class="map-preview-card">' +
        '<a class="map-preview-img" href="#/dest/' + encodeURIComponent(d.id) + '">' +
        '<img src="' + esc(d.coverThumb || d.coverFull) + '" alt="' + esc(d.name) + '" decoding="async" onerror="CTA.imgErr(this,\'card\')"></a>' +
        '<div class="map-preview-body">' +
        '<p class="lucky-meta">' + esc(place) + (days ? ' · 建议 ' + esc(days) : '') + '</p>' +
        '<h2><a href="#/dest/' + encodeURIComponent(d.id) + '">' + esc(d.name) + '</a></h2>' +
        '<p class="map-preview-seasons">适游季节：' + esc(seasons) + '</p>' +
        '<p class="map-preview-sum">' + esc(d.summary || '') + '</p>' +
        '<div class="map-preview-acts">' +
        '<a class="btn" href="#/dest/' + encodeURIComponent(d.id) + '">查看详情</a>' +
        '<a class="btn-ghost" href="#/planner?dest=' + encodeURIComponent(d.id) + '">加入规划</a>' +
        '<button type="button" class="fav-btn" data-fav="' + esc(d.id) + '" aria-pressed="' + fav + '">' + (fav ? '⭐ 已收藏' : '☆ 收藏') + '</button>' +
        '<button type="button" class="btn-ghost detail-visit-btn" data-visited="' + esc(d.id) + '" aria-pressed="' + vis + '">' + (vis ? '✓ 已去过' : '○ 标记去过') + '</button>' +
        '</div>' + nearbyHtml + '</div></article>';
    }

    function renderMap() {
      const list = filteredList();
      countEl.textContent = '已显示 ' + list.length + ' / ' + index.length + ' 处';
      if (list.length && !list.some(x => x.id === activeId)) activeId = list[0].id;
      if (!list.length) activeId = null;
      const activeDest = list.find(x => x.id === activeId) || null;
      const listIds = new Set(list.map(x => x.id));
      const W = 720, H = 480;
      const grid = [85, 100, 115, 130].map(lng => {
        const p = project(36, lng);
        return '<line x1="' + p.x + '" y1="22" x2="' + p.x + '" y2="458" stroke="var(--line)" stroke-width="0.7" stroke-dasharray="3 4"/>';
      }).join('') + [25, 35, 45].map(lat => {
        const p = project(lat, 100);
        return '<line x1="22" y1="' + p.y + '" x2="698" y2="' + p.y + '" stroke="var(--line)" stroke-width="0.7" stroke-dasharray="3 4"/>';
      }).join('');
      /* B24/B35：选中目的地的动态地理雷达圈（150/300/600km）+ 邻近连线 */
      let radarSvg = '';
      const nearIds = new Set();
      if (activeDest && CTA.plannerGeo) {
        const ap = project(activeDest.location.lat, activeDest.location.lng);
        const rx = Math.round(((radarKm / (111 * Math.max(0.35, Math.cos(activeDest.location.lat * Math.PI / 180)))) / 62) * 632 * 10) / 10;
        const ry = Math.round(((radarKm / 111) / 36) * 400 * 10) / 10;
        const nearPts = index.filter(x => x.id !== activeDest.id && (CTA.plannerGeo.haversineKm(activeDest.location, x.location) || 99999) <= radarKm);
        nearPts.forEach(n => nearIds.add(n.id));
        const links = nearPts.map(n => {
          const np = project(n.location.lat, n.location.lng);
          return '<line x1="' + ap.x + '" y1="' + ap.y + '" x2="' + np.x + '" y2="' + np.y + '" stroke="var(--brand)" stroke-width="1.2" stroke-dasharray="4 3" opacity="0.55"/>';
        }).join('');
        radarSvg = '<ellipse cx="' + ap.x + '" cy="' + ap.y + '" rx="' + rx + '" ry="' + ry + '" fill="rgba(31,92,77,.07)" stroke="var(--brand)" stroke-width="1.1" stroke-dasharray="4 4" opacity="0.7"/>' + links;
      }
      const vSet = visitedSet();
      renderRegionPills();
      renderPassport();
      const dots = index.map(d => {
        const p = project(d.location.lat, d.location.lng);
        const on = listIds.has(d.id);
        const sel = d.id === activeId;
        const isNear = nearIds.has(d.id);
        const isVis = vSet.has(d.id);
        const fill = sel ? 'var(--brand)' : (isVis ? '#D4A037' : (isNear ? 'var(--brand)' : (on ? 'var(--accent)' : '#9BA9A2')));
        return '<g class="map-pin' + (on ? ' is-on' : '') + (sel ? ' is-sel' : '') + (isVis ? ' is-visited' : '') + '" data-pick-dest="' + esc(d.id) + '" data-tip="' + esc(d.name + ' · ' + d.province + (isVis ? '（已去过）' : '')) + '" tabindex="' + (on ? '0' : '-1') + '" role="button" aria-label="' + esc(d.name) + '">' +
          (sel ? '<circle cx="' + p.x + '" cy="' + p.y + '" r="13" fill="rgba(31,92,77,.18)" stroke="var(--brand)" stroke-width="1.5"/>' : '') +
          '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + (sel ? 7 : (isVis ? 6 : (isNear ? 5.8 : (on ? 5.2 : 3.2)))) + '" fill="' + fill + '" stroke="#FFFFFF" stroke-width="' + (sel ? 2 : 1.3) + '"/>' +
          (sel ? '<text x="' + p.x + '" y="' + (p.y - 16) + '" text-anchor="middle" font-size="12" font-weight="700" fill="var(--ink)">' + esc(d.name) + '</text>' : '') +
          '<title>' + esc(d.name) + '（' + esc(d.province) + '）</title></g>';
      }).join('');
      /* B43：地图连线选点 SVG 路线层与底部交互条 */
      let routeSvg = '';
      const routePts = routeIds.map(id => index.find(x => x.id === id)).filter(Boolean);
      if (routePts.length >= 2) {
        let totalKm = 0;
        for (let k = 0; k + 1 < routePts.length; k++) {
          const a = project(routePts[k].location.lat, routePts[k].location.lng);
          const b = project(routePts[k + 1].location.lat, routePts[k + 1].location.lng);
          if (CTA.plannerGeo) totalKm += (CTA.plannerGeo.haversineKm(routePts[k].location, routePts[k + 1].location) || 0);
          routeSvg += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="var(--brand)" stroke-width="2.4" stroke-dasharray="6 4" opacity="0.9"/>';
        }
        routePts.forEach((d, k) => {
          const p = project(d.location.lat, d.location.lng);
          routeSvg += '<g pointer-events="none"><circle cx="' + p.x + '" cy="' + p.y + '" r="9.5" fill="var(--brand)" stroke="#fff" stroke-width="1.8"/>' +
            '<text x="' + p.x + '" y="' + (p.y + 3.5) + '" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">' + (k + 1) + '</text></g>';
        });
        if (routeBarEl) {
          routeBarEl.hidden = false;
          routeBarEl.innerHTML = '<div class="map-route-chips"><strong>已连线 ' + routePts.length + ' 站</strong><span class="muted">（直线跨度约 ' + Math.round(totalKm) + ' km）</span>' +
            routePts.map((d, k) => '<span class="cmp-chip">' + (k + 1) + '. ' + esc(d.name) + '<button type="button" data-route-rm="' + esc(d.id) + '" aria-label="移除">×</button></span>').join('') +
            '</div><div class="map-route-acts">' +
            (routePts.length >= 3 && CTA.plannerGeo && typeof CTA.plannerGeo.optimizePinOrder === 'function' ? '<button type="button" class="btn-ghost" data-route-opt title="以第 1 站为起点，按直线距离顺路优化连线">顺路优化连线</button>' : '') +
            '<button type="button" class="btn-ghost" data-route-clear>清空</button>' +
            '<a class="btn" href="#/planner?dest=' + routePts.map(d => encodeURIComponent(d.id)).join(',') + '&days=' + Math.max(3, routePts.length) + '&auto=1">生成这条路线行程 →</a></div>';
        }
      } else if (routeBarEl) {
        if (routeMode) {
          routeBarEl.hidden = false;
          routeBarEl.innerHTML = '<div class="map-route-chips"><strong>地图连线选点已开启</strong><span class="muted">点击地图上的 2–6 个坐标点即可串联自定义路线' + (routePts.length === 1 ? '（已选第 1 站：' + esc(routePts[0].name) + '）' : '') + '</span></div>' +
            (routePts.length ? '<div class="map-route-acts"><button type="button" class="btn-ghost" data-route-clear>清空</button></div>' : '');
        } else {
          routeBarEl.hidden = true;
        }
      }
      svgHost.innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" class="china-atlas-svg map-full-svg" role="img" aria-label="中国目的地坐标分布图">' +
        grid + (CTA.chinaSilhouetteSvg ? CTA.chinaSilhouetteSvg(project) : '') + radarSvg +
        '<text x="690" y="28" text-anchor="end" font-size="11" font-weight="700" fill="var(--muted)">N ↑ · WGS-84 · ' + list.length + ' 处</text>' +
        dots + routeSvg + '</svg>';
      renderPreview(activeDest);
    }

    if (searchEl) {
      searchEl.addEventListener('input', () => {
        const q = searchEl.value.trim();
        if (!q) return;
        const hit = index.find(d => d.name.indexOf(q) !== -1 || d.city.indexOf(q) !== -1 || d.province.indexOf(q) !== -1);
        if (hit) {
          activeId = hit.id;
          if (!filteredList().some(x => x.id === hit.id)) {
            regSel.value = ''; themeSel.value = ''; seasonSel.value = '';
          }
          renderMap();
        }
      });
    }

    [regSel, themeSel, seasonSel, visitSel].filter(Boolean).forEach(s => s.addEventListener('change', renderMap));
    const onVisitedChanged = () => { if (document.contains(svgHost)) renderMap(); };
    window.addEventListener('cta:visited-changed', onVisitedChanged);
    window.addEventListener('hashchange', function cleanupVis() {
      window.removeEventListener('cta:visited-changed', onVisitedChanged);
      window.removeEventListener('hashchange', cleanupVis);
    });
    el.addEventListener('click', e => {
      const regPill = e.target.closest('[data-map-reg]');
      if (regPill) {
        regSel.value = regPill.getAttribute('data-map-reg') || '';
        renderMap();
        return;
      }
      const toggleRouteBtn = e.target.closest('[data-toggle-route]');
      if (toggleRouteBtn) {
        routeMode = !routeMode;
        toggleRouteBtn.classList.toggle('active', routeMode);
        toggleRouteBtn.setAttribute('aria-pressed', String(routeMode));
        toggleRouteBtn.textContent = routeMode ? '✓ 退出连线模式' : '✦ 地图连线选点';
        renderMap();
        return;
      }
      if (e.target.closest('[data-route-opt]')) {
        if (routeIds.length >= 3 && CTA.plannerGeo && typeof CTA.plannerGeo.optimizePinOrder === 'function') {
          const cmap = {};
          index.forEach(d => { cmap[d.id] = d.location; });
          const res = CTA.plannerGeo.optimizePinOrder(routeIds, cmap);
          if (res.changed && res.savedKm > 0) {
            routeIds = res.order;
            renderMap();
            CTA.ui.toast('已按直线距离优化地图连线（约减少 ' + res.savedKm + ' km 跨度）');
          } else {
            CTA.ui.toast('当前地图连线顺序已基本顺路');
          }
        }
        return;
      }
      const rmRoute = e.target.closest('[data-route-rm]');
      if (rmRoute) {
        routeIds = routeIds.filter(id => id !== rmRoute.getAttribute('data-route-rm'));
        renderMap();
        return;
      }
      if (e.target.closest('[data-route-clear]')) {
        routeIds = [];
        renderMap();
        return;
      }
      const rBtn = e.target.closest('[data-radar-km]');
      if (rBtn) {
        radarKm = parseInt(rBtn.getAttribute('data-radar-km'), 10) || 300;
        el.querySelectorAll('[data-radar-km]').forEach(b => {
          const on = parseInt(b.getAttribute('data-radar-km'), 10) === radarKm;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        renderMap();
        return;
      }
      if (e.target.closest('[data-map-random]')) {
        const pool = filteredList();
        const src = pool.length ? pool : index;
        if (src.length) {
          const others = src.filter(x => x.id !== activeId);
          const pick = (others.length ? others : src)[Math.floor(Math.random() * (others.length ? others.length : src.length))];
          activeId = pick.id;
          renderMap();
        }
        return;
      }
      const pin = e.target.closest('[data-pick-dest]');
      if (!pin) return;
      const pid = pin.getAttribute('data-pick-dest');
      activeId = pid;
      if (routeMode) {
        const idx = routeIds.indexOf(pid);
        if (idx !== -1) routeIds.splice(idx, 1);
        else if (routeIds.length < 6) routeIds.push(pid);
        else CTA.ui.toast('地图连线最多串联 6 站');
      }
      renderMap();
    });
    svgHost.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const pin = e.target.closest && e.target.closest('[data-pick-dest]');
      if (!pin) return;
      e.preventDefault();
      activeId = pin.getAttribute('data-pick-dest');
      renderMap();
    });
    svgHost.addEventListener('mouseover', e => {
      const pin = e.target.closest('[data-tip]');
      if (pin && tipEl) tipEl.textContent = pin.getAttribute('data-tip') + '（点击锁定预览）';
    });
    renderMap();
  };
})();
