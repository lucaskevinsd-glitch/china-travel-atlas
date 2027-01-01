(function () {
  window.CTA = window.CTA || {};
  CTA.pages = CTA.pages || {};
  const WMO = { 0: '晴', 1: '晴间多云', 2: '多云', 3: '阴', 45: '雾', 48: '雾', 51: '小雨', 53: '小雨', 55: '中雨', 61: '小雨', 63: '中雨', 65: '大雨', 66: '冻雨', 67: '冻雨', 71: '小雪', 73: '中雪', 75: '大雪', 77: '雪粒', 80: '阵雨', 81: '阵雨', 82: '暴雨', 85: '阵雪', 86: '阵雪', 95: '雷阵雨', 96: '雷阵雨伴冰雹', 99: '雷阵雨伴冰雹' };
  function weatherText(code) { return WMO[code] || '未知'; }

  CTA.pages.detail = async function (el, params) {
    const esc = CTA.ui.esc;
    el.innerHTML = '<p class="muted">加载中…</p>';
    let d;
    try { d = await CTA.dataService.getById(params.id); }
    catch (e) {
      /* C3-3：加载失败与“不存在”分开表述——离线未缓存时显示“暂时无法加载”而非误导性的“未找到”，
       * 并在离线时追加说明；DATA_NOT_FOUND 分支原样不变。 */
      const notFound = e.code === 'DATA_NOT_FOUND';
      el.innerHTML = '<h1>' + (notFound ? '未找到' : '暂时无法加载') + '</h1>' + CTA.ui.errorBox(notFound ? 'DATA_NOT_FOUND' : 'DATA_LOAD_FAILED') +
        (!notFound && !navigator.onLine ? '<p class="muted">当前处于离线状态，该目的地的内容尚未缓存；恢复网络后可正常查看。</p>' : '') +
        '<p><a href="#/discover">返回发现页</a></p>';
      return;
    }
    const fav = CTA.store.isFavorite(d.id);
    const visited = CTA.store && typeof CTA.store.isVisited === 'function' ? CTA.store.isVisited(d.id) : false;
    if (CTA.store && typeof CTA.store.addRecent === 'function') CTA.store.addRecent(d.id);
    const imgs = (d.images || []).filter(i => i && i.src);
    /* 横向画廊：第一张优先加载，其余懒加载；srcset 两档（缩略图 640w / 原图 1600w） */
    const hero = imgs.length
      ? '<div class="gallery" data-gallery><div class="gallery-stage">' +
        /* C3-2.8：画廊横滑轨道可键盘聚焦（tabindex=0，聚焦后方向键原生滚动；滚动事件经既有 setCur 同步计数与缩略图态） */
        '<div class="gallery-track" tabindex="0" role="region" aria-label="图片画廊，可左右滚动查看">' +
        /* B7-C：首屏只加载第 1 张全图；第 2 张起先以 640w 缩略图占位（data-full-* 暂存全图地址），
           * 进入当前/相邻位置时 promote() 再换入全图 + srcset。此前三张全图都在首屏附近即加载（约 380KB，C3-4/C3-5 遗留）：
           * 横向滚动轨道内的懒加载图仍在视口邻近距离内被浏览器提前加载，srcset 按 sizes 直接取 1600w。
           * 换入后仍保留响应式 srcset、懒加载、异步解码与 onerror 降级；无 thumb 时回退原行为。 */
        imgs.map((im, i) => {
          if (i === 0) {
            return '<figure class="slide"><img class="slide-img" src="' + esc(im.src) + '"' +
              (im.thumb ? ' srcset="' + esc(im.thumb) + ' 640w, ' + esc(im.src) + ' 1600w" sizes="(max-width: 720px) 100vw, 1080px"' : '') +
              (im.focus ? ' style="object-position:' + esc(CTA.ui.focusPos(im.focus)) + '"' : '') +
              ' alt="' + esc(im.alt || d.name) + '" width="1600" height="1000" fetchpriority="high" decoding="async"' +
              ' onerror="CTA.galleryImgErr(this)"></figure>';
          }
          if (im.thumb) {
            return '<figure class="slide"><img class="slide-img" src="' + esc(im.thumb) + '"' +
              ' data-full-src="' + esc(im.src) + '" data-full-srcset="' + esc(im.thumb) + ' 640w, ' + esc(im.src) + ' 1600w"' +
              ' sizes="(max-width: 720px) 100vw, 1080px"' +
              (im.focus ? ' style="object-position:' + esc(CTA.ui.focusPos(im.focus)) + '"' : '') +
              ' alt="' + esc(im.alt || d.name) + '" width="1600" height="1000" decoding="async" loading="lazy"' +
              ' onerror="CTA.galleryImgErr(this)"></figure>';
          }
          return '<figure class="slide"><img class="slide-img" src="' + esc(im.src) + '"' +
            (im.focus ? ' style="object-position:' + esc(CTA.ui.focusPos(im.focus)) + '"' : '') +
            ' alt="' + esc(im.alt || d.name) + '" width="1600" height="1000" decoding="async" loading="lazy"' +
            ' onerror="CTA.galleryImgErr(this)"></figure>';
        }).join('') +
        '</div><button type="button" class="gallery-prev" data-prev aria-label="上一张">‹</button>' +
        '<button type="button" class="gallery-next" data-next aria-label="下一张">›</button></div>' +
        '<div class="gallery-thumbs" role="group" aria-label="图片缩略图">' +
        imgs.map((im, i) =>
          '<button type="button" data-thumb="' + i + '" class="' + (i === 0 ? 'active' : '') + '" aria-label="第' + (i + 1) + '张图片">' +
          '<img class="gallery-thumb-img" src="' + esc(im.thumb || im.src) + '" alt="" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')"></button>').join('') +
        '</div><div class="gallery-bar"><span class="gallery-count" data-count aria-live="polite">1 / ' + imgs.length + '</span>' +
        '<span class="gallery-caption" data-caption>' + esc(imgs[0].alt || d.name) + '</span>' +
        '<a class="img-info" data-imginfo href="#/credits?dest=' + encodeURIComponent(d.id) + '&img=0">ⓘ 图片信息</a>' +
        '<button type="button" class="gallery-zoom" data-zoom>⤢ 放大</button></div></div>'
      : '<div class="detail-hero hero-placeholder">图片待补充（须有明确授权后才上线）</div>';
    /* 事实条与页内导航：全部取自已有数据字段（地区/类型/适游季节/建议天数），缺失项不渲染、不编造。 */
    const factItems = [];
    factItems.push('<div><dt>地区</dt><dd>' + esc(d.province) + ' · ' + esc(d.city) + (d.district ? ' · ' + esc(d.district) : '') + '</dd></div>');
    if (d.type) factItems.push('<div><dt>类型</dt><dd>' + esc((CTA.typeLabels || {})[d.type] || d.type) + '</dd></div>');
    if (d.bestSeasons && d.bestSeasons.length) factItems.push('<div><dt>适游季节</dt><dd>' + esc(d.bestSeasons.map(s => CTA.ui.seasonLabel(s)).join('、')) + '</dd></div>');
    if (d.suggestedDays) factItems.push('<div><dt>建议游玩</dt><dd>' + esc(d.suggestedDays.min + '–' + d.suggestedDays.max + ' 天') + '</dd></div>');
    if (d.location && typeof d.location.lat === 'number' && typeof d.location.lng === 'number') {
      factItems.push('<div><dt>地理坐标</dt><dd>北纬 ' + d.location.lat.toFixed(2) + '° · 东经 ' + d.location.lng.toFixed(2) + '° · <a href="#/map?dest=' + encodeURIComponent(d.id) + '">在地图查看 →</a></dd></div>');
    }
    /* 2.2：移除“数据来源/最近核验”展示行（访客无用；数据保留在 JSON 中，图片版权见 #/credits） */
    /* B7-A/B：首屏重组——画廊主视觉 → 眉题 + 名称 + 导语 → 主要操作（加入规划主按钮 + 收藏）→ 主题标签 → 规格条；
       * 信息区按实际可用字段分节（每节 kicker + 标题，B6 模块标题语言）；seasonNotes 仅 3 条有，有则附在季节节、无则不渲染；
       * 无 tips 字段，「旅行注意事项」模块不设、不编造。规格条、页内导航、推荐区与既有测试锚点（sec-* id、data-scroll-to）保持不变。 */
    /* B13：四季适游图谱小组件（4 季网格清晰标示推荐季节与当季状态，完全基于真实 bestSeasons，不编造）。 */
    const nowMonth = new Date().getMonth() + 1;
    const curSeasonId = nowMonth >= 3 && nowMonth <= 5 ? 'spring' : nowMonth >= 6 && nowMonth <= 8 ? 'summer' : nowMonth >= 9 && nowMonth <= 11 ? 'autumn' : 'winter';
    const ALL_SEASONS = [
      { id: 'spring', name: '春季', months: '3–5 月' },
      { id: 'summer', name: '夏季', months: '6–8 月' },
      { id: 'autumn', name: '秋季', months: '9–11 月' },
      { id: 'winter', name: '冬季', months: '12–2 月' },
    ];
    const seasonHtml = (d.bestSeasons && d.bestSeasons.length)
      ? '<div class="season-matrix" role="list" aria-label="四季适游图谱">' +
        ALL_SEASONS.map(s => {
          const best = d.bestSeasons.indexOf(s.id) !== -1;
          const isNow = s.id === curSeasonId;
          return '<div class="season-cell' + (best ? ' is-best' : '') + (isNow ? ' is-now' : '') + '" role="listitem">' +
            '<div class="season-cell-top"><strong>' + s.name + '</strong>' + (isNow ? '<span class="season-now-tag">当季</span>' : '') + '</div>' +
            '<span class="season-months">' + s.months + '</span>' +
            '<span class="season-state">' + (best ? '推荐前往' : '非主推季') + '</span></div>';
        }).join('') + '</div>' +
        (d.seasonNotes ? '<p class="info-note">' + esc(d.seasonNotes) + '</p>' : '')
      : '';
    el.innerHTML =
      '<div class="detail-progress" id="detail-read-progress" aria-hidden="true"><span></span></div>' +
      '<nav class="detail-crumb" aria-label="当前位置">' +
      '<a href="#/">首页</a><span aria-hidden="true">/</span>' +
      '<a href="#/discover">发现</a><span aria-hidden="true">/</span>' +
      '<a href="#/discover?province=' + encodeURIComponent(d.province) + '">' + esc(d.province) + '</a><span aria-hidden="true">/</span>' +
      '<span aria-current="page">' + esc(d.name) + '</span></nav>' +
      '<article class="detail">' + hero +
      '<header class="detail-head">' +
      '<p class="detail-eyebrow" data-detail-no></p>' +
      '<h1>' + esc(d.name) + '</h1>' +
      '<p class="detail-lede">' + esc(d.summary) + '</p>' +
      '<div class="detail-actions"><a class="btn" href="#/planner?dest=' + encodeURIComponent(d.id) + '">加入规划</a>' +
      '<button class="fav-btn" data-fav="' + esc(d.id) + '" aria-pressed="' + fav + '">' + (fav ? '⭐ 已收藏' : '☆ 收藏') + '</button>' +
      '<button type="button" class="btn-ghost detail-visit-btn" data-visited="' + esc(d.id) + '" aria-pressed="' + visited + '">' + (visited ? '✓ 已去过' : '○ 标记去过') + '</button>' +
      '<button type="button" class="btn-ghost detail-cmp-btn" data-compare="' + esc(d.id) + '" aria-pressed="false">⇄ 对比</button>' +
      '<button type="button" class="btn-ghost detail-postcard-btn" data-export-postcard>明信片 (.png)</button>' +
      '<button type="button" class="btn-ghost detail-share-btn" data-share-dest>分享链接</button></div>' +
      '<div class="chip-row">' + (d.themes || []).map(t => '<a class="chip link-chip" href="#/discover?theme=' + encodeURIComponent(t) + '">' + esc((CTA.themeLabels || {})[t] || t) + '</a>').join('') + '</div>' +
      '</header>' +
      '<dl class="fact-strip">' + factItems.join('') + '</dl>' +
      '<nav class="detail-nav" aria-label="页面内导航"><button type="button" data-scroll-to="sec-highlights">主要特色</button><button type="button" data-scroll-to="sec-activities">推荐活动</button><button type="button" data-scroll-to="sec-season">最佳季节</button><button type="button" data-scroll-to="sec-plan">建议游玩</button><button type="button" data-scroll-to="sec-transport">交通说明</button><button type="button" data-scroll-to="rec-section" data-nav-related hidden>关联推荐</button></nav>' +
      '<section class="info-sec" id="sec-highlights"><div class="info-head"><p class="info-kicker">HIGHLIGHTS</p><h3>主要特色</h3></div><ul class="info-list">' + (d.highlights || []).map(h => '<li>' + esc(h) + '</li>').join('') + '</ul></section>' +
      '<section class="info-sec" id="sec-activities"><div class="info-head"><p class="info-kicker">ACTIVITIES</p><h3>推荐活动</h3></div><ul class="info-list">' + (d.activities || []).map(a => '<li>' + esc(a) + '</li>').join('') + '</ul></section>' +
      '<section class="info-sec" id="sec-season"><div class="info-head"><p class="info-kicker">BEST SEASON</p><h3>最佳旅行季节</h3></div>' + seasonHtml + '</section>' +
      '<section class="info-sec" id="sec-plan"><div class="info-head"><p class="info-kicker">SUGGESTED DAYS</p><h3>建议游玩</h3></div><p>' + esc(d.suggestedDays ? (d.suggestedDays.min + '–' + d.suggestedDays.max + ' 天') : '') + '</p></section>' +
      '<section class="info-sec" id="sec-transport"><div class="info-head"><p class="info-kicker">TRANSPORT</p><h3>交通说明</h3></div><p>' + esc(d.transportNotes || '') + '</p></section>' +
      '<section class="info-sec detail-memo-sec" id="sec-memo" aria-label="我的旅行备忘">' +
      '<div class="info-head"><p class="info-kicker">MY TRIP MEMO</p><h3>我的旅行备忘</h3><span class="memo-status muted" id="detail-memo-status"></span></div>' +
      '<label class="sr-only" for="detail-memo-input">为' + esc(d.name) + '记录个人旅行备忘</label>' +
      '<textarea id="detail-memo-input" class="detail-memo-input" rows="3" maxlength="1000" placeholder="记录你的个人计划，例如：想住的区域、必带装备、预约提醒或同行伙伴想法…（仅保存在本机浏览器，随护照备份导出）">' + esc((CTA.store && CTA.store.getNote) ? CTA.store.getNote(d.id) : '') + '</textarea>' +
      '<div class="same-prov-bar" id="detail-same-prov" hidden></div></section>' +
      '<section id="rec-section" hidden><h3>关联推荐</h3>' +
      '<div class="rec-module" data-rec-nearby hidden><h4>附近值得一起游览</h4><p class="rec-intro">直线距离 300 公里以内，适合顺路一起游览</p><div class="card-grid"></div></div>' +
      '<div class="rec-module" data-rec-similar hidden><h4>相似旅行体验</h4><p class="rec-intro">与这里有相似的主题与旅行体验</p><div class="card-grid"></div></div>' +
      '<div class="rec-module" data-rec-extended hidden><h4>延伸探索</h4><p class="rec-intro">同一地区或同一主题的下一步探索</p><div class="card-grid"></div></div>' +
      '</section>' +
      '<nav class="detail-pager" id="detail-pager" aria-label="图鉴翻页导航" hidden></nav>' +
      '</article>';

    const progressFill = el.querySelector('#detail-read-progress span');
    if (progressFill) {
      const updateProgress = () => {
        const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const pct = Math.min(100, Math.max(0, (window.scrollY / docH) * 100));
        progressFill.style.width = pct.toFixed(1) + '%';
      };
      updateProgress();
      window.addEventListener('scroll', updateProgress, { passive: true });
      window.addEventListener('hashchange', function cleanupProg() {
        window.removeEventListener('scroll', updateProgress);
        window.removeEventListener('hashchange', cleanupProg);
      });
    }
    const memoInput = el.querySelector('#detail-memo-input');
    const memoStatus = el.querySelector('#detail-memo-status');
    if (memoInput && CTA.store && typeof CTA.store.setNote === 'function') {
      if (memoInput.value.trim() && memoStatus) memoStatus.textContent = '已保存在本机';
      let memoTimer = null;
      memoInput.addEventListener('input', () => {
        if (memoStatus) memoStatus.textContent = '保存中…';
        if (memoTimer) clearTimeout(memoTimer);
        memoTimer = setTimeout(() => {
          const ok = CTA.store.setNote(d.id, memoInput.value);
          if (memoStatus) memoStatus.textContent = ok ? (memoInput.value.trim() ? '✓ 已保存在本机' : '已清空') : '本机存储不可用';
        }, 250);
      });
    }
    const shareBtn = el.querySelector('[data-share-dest]');
    if (shareBtn) {
      shareBtn.addEventListener('click', function () {
        const shareUrl = location.href;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(shareUrl).then(
            () => CTA.ui.toast('已复制目的地链接'),
            () => CTA.ui.toast('复制失败，请手动复制地址栏链接')
          );
        } else {
          CTA.ui.toast('当前浏览器不支持一键复制');
        }
      });
    }
    /* B45：零依赖 HTML5 Canvas 目的地旅行明信片导出（1200x800 高清 PNG，使用本地同源实拍主图与真实元数据） */
    const postcardBtn = el.querySelector('[data-export-postcard]');
    if (postcardBtn) {
      postcardBtn.addEventListener('click', function () {
        const c = document.createElement('canvas');
        c.width = 1200; c.height = 800;
        const ctx = c.getContext('2d');
        const isVisNow = CTA.store && typeof CTA.store.isVisited === 'function' ? CTA.store.isVisited(d.id) : false;

        function drawCard(photoImg) {
          ctx.fillStyle = '#F7F3EA';
          ctx.fillRect(0, 0, 1200, 800);
          ctx.strokeStyle = '#DDD5C4';
          ctx.lineWidth = 2;
          ctx.strokeRect(24, 24, 1152, 752);

          /* 左侧 700x712 实拍主图（居中 cover 裁切） */
          const px = 44, py = 44, pw = 700, ph = 712;
          ctx.save();
          ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip();
          ctx.fillStyle = '#E6DFD1';
          ctx.fillRect(px, py, pw, ph);
          if (photoImg && photoImg.naturalWidth && photoImg.naturalHeight) {
            const scale = Math.max(pw / photoImg.naturalWidth, ph / photoImg.naturalHeight);
            const dw = photoImg.naturalWidth * scale;
            const dh = photoImg.naturalHeight * scale;
            ctx.drawImage(photoImg, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
          }
          ctx.restore();

          /* 右侧杂志明信片文案区 */
          const rx = 782, rw = 370;
          ctx.fillStyle = '#9C5622';
          ctx.font = 'bold 14px sans-serif';
          ctx.fillText('CHINA TRAVEL ATLAS · POSTCARD', rx, 86);

          ctx.fillStyle = '#1E2A26';
          ctx.font = 'bold 38px Georgia, serif';
          const titleLines = [];
          let tCur = '';
          for (const ch of String(d.name || '')) {
            if (ctx.measureText(tCur + ch).width > rw && tCur) { titleLines.push(tCur); tCur = ch; }
            else tCur += ch;
          }
          if (tCur) titleLines.push(tCur);
          let ty = 142;
          titleLines.slice(0, 2).forEach(line => { ctx.fillText(line, rx, ty); ty += 48; });

          ctx.fillStyle = '#4B5B54';
          ctx.font = '18px sans-serif';
          const locLine = d.province + (d.city && d.city !== d.province ? ' · ' + d.city : '');
          ctx.fillText(locLine, rx, ty + 6);
          ty += 42;

          ctx.strokeStyle = '#DDD5C4';
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(rx, ty); ctx.lineTo(rx + rw, ty); ctx.stroke();
          ty += 34;

          /* 真实元数据行：坐标、适游季节、建议天数 */
          ctx.font = '15px sans-serif';
          ctx.fillStyle = '#1F5C4D';
          if (d.location && typeof d.location.lat === 'number') {
            ctx.fillText('WGS-84 · ' + d.location.lat.toFixed(2) + '°N, ' + d.location.lng.toFixed(2) + '°E', rx, ty);
            ty += 28;
          }
          if (d.bestSeasons && d.bestSeasons.length) {
            ctx.fillText('适游季节 · ' + d.bestSeasons.map(s => CTA.ui.seasonLabel(s)).join(' / '), rx, ty);
            ty += 28;
          }
          if (d.suggestedDays) {
            ctx.fillText('建议游玩 · ' + d.suggestedDays.min + '–' + d.suggestedDays.max + ' 天', rx, ty);
            ty += 38;
          }

          /* 简介自动换行（最多 6 行） */
          ctx.fillStyle = '#33413B';
          ctx.font = '16px sans-serif';
          const sLines = [];
          let sCur = '';
          for (const ch of String(d.summary || '')) {
            if (ctx.measureText(sCur + ch).width > rw && sCur) { sLines.push(sCur); sCur = ch; }
            else sCur += ch;
          }
          if (sCur) sLines.push(sCur);
          sLines.slice(0, 6).forEach((line, idx) => {
            const text = (idx === 5 && sLines.length > 6) ? line.slice(0, -1) + '…' : line;
            ctx.fillText(text, rx, ty);
            ty += 28;
          });

          /* 右下角邮戳印章 */
          ctx.save();
          ctx.translate(1070, 668);
          ctx.rotate(-0.14);
          ctx.strokeStyle = isVisNow ? '#B8841E' : '#1F5C4D';
          ctx.lineWidth = 2.5;
          ctx.beginPath(); ctx.arc(0, 0, 52, 0, Math.PI * 2); ctx.stroke();
          ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = isVisNow ? '#9A6E12' : '#1F5C4D';
          ctx.font = 'bold 14px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(isVisNow ? '★ 已去过' : '中国图鉴', 0, -4);
          ctx.font = '11px sans-serif';
          ctx.fillText(new Date().toISOString().slice(0, 10), 0, 16);
          ctx.restore();

          ctx.fillStyle = '#6B7A74';
          ctx.font = '13px sans-serif';
          ctx.fillText('中国旅行图鉴 · China Travel Atlas', rx, 746);

          const a = document.createElement('a');
          a.href = c.toDataURL('image/png');
          a.download = 'postcard-' + d.id + '.png';
          document.body.appendChild(a); a.click(); a.remove();
          CTA.ui.toast('已生成「' + d.name + '」旅行明信片 (.png)');
        }

        if (imgs.length && imgs[0].src) {
          const im = new Image();
          im.onload = () => drawCard(im);
          im.onerror = () => drawCard(null);
          im.src = imgs[0].src;
        } else {
          drawCard(null);
        }
      });
    }
    /* 页内导航：按钮 + scrollIntoView + 滚动高亮当前章节。 */
    const detailNav = el.querySelector('.detail-nav');
    const setActiveNav = id => {
      detailNav.querySelectorAll('[data-scroll-to]').forEach(b =>
        b.classList.toggle('active', b.getAttribute('data-scroll-to') === id));
    };
    detailNav.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-scroll-to]');
      if (!btn) return;
      const sid = btn.getAttribute('data-scroll-to');
      setActiveNav(sid);
      const target = el.querySelector('#' + sid);
      if (target) target.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    });
    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(entries => {
        entries.forEach(ent => { if (ent.isIntersecting) setActiveNav(ent.target.id); });
      }, { rootMargin: '-18% 0px -68% 0px', threshold: 0 });
      el.querySelectorAll('.info-sec[id], #rec-section').forEach(sec => obs.observe(sec));
      window.addEventListener('hashchange', function cleanupObs() {
        obs.disconnect();
        window.removeEventListener('hashchange', cleanupObs);
      });
    }
    /* B5 关联推荐：三层（附近 / 相似体验 / 延伸探索），由 recommendations.js 计算；模块为空时隐藏，不凑数。
       当前目的地不推荐自己，三层之间不重复（引擎内去重）。 */
    (async () => {
      try {
        const index = await CTA.dataService.loadIndex();
        /* 详情眉题编号：按完整索引位置计算（与卡片角标一致）；类型标签缺失时不写原始 id */
        const eyebrow = el.querySelector('[data-detail-no]');
        const pos = index.findIndex(e => e.id === d.id);
        if (eyebrow && pos >= 0) {
          const parts = ['No.' + String(pos + 1).padStart(2, '0')];
          const typeLabel = (CTA.typeLabels || {})[d.type];
          if (typeLabel) parts.push(typeLabel);
          parts.push(d.province);
          if (d.city && d.city !== d.province) parts.push(d.city);
          eyebrow.textContent = parts.join(' · ');
        }
        /* B33：同省其他目的地快速跳转芯片条 */
        const sameProvEl = el.querySelector('#detail-same-prov');
        if (sameProvEl) {
          const peers = index.filter(x => x.id !== d.id && x.province === d.province);
          if (peers.length) {
            sameProvEl.innerHTML = '<span class="muted">同省顺游（' + esc(d.province) + '）：</span>' +
              peers.map(p => '<a class="chip link-chip" href="#/dest/' + encodeURIComponent(p.id) + '">' + esc(p.name) + '</a>').join('');
            sameProvEl.hidden = false;
          }
        }
        /* B29：图鉴杂志级「上一站 / 下一站」底部翻页卡片（全站 100 处循环翻阅） */
        const pagerEl = el.querySelector('#detail-pager');
        if (pagerEl && pos >= 0 && index.length > 1) {
          const prevIdx = (pos - 1 + index.length) % index.length;
          const nextIdx = (pos + 1) % index.length;
          const prevD = index[prevIdx], nextD = index[nextIdx];
          pagerEl.innerHTML =
            '<a class="detail-pager-card is-prev" href="#/dest/' + encodeURIComponent(prevD.id) + '">' +
            '<img src="' + esc(prevD.coverThumb || prevD.coverFull || '') + '" alt="" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
            '<div class="detail-pager-txt"><span class="kicker">← 上一站 · No.' + String(prevIdx + 1).padStart(2, '0') + '</span>' +
            '<strong>' + esc(prevD.name) + '</strong><span>' + esc(prevD.province) + (prevD.city && prevD.city !== prevD.province ? ' · ' + esc(prevD.city) : '') + '</span></div></a>' +
            '<a class="detail-pager-card is-next" href="#/dest/' + encodeURIComponent(nextD.id) + '">' +
            '<div class="detail-pager-txt"><span class="kicker">下一站 · No.' + String(nextIdx + 1).padStart(2, '0') + ' →</span>' +
            '<strong>' + esc(nextD.name) + '</strong><span>' + esc(nextD.province) + (nextD.city && nextD.city !== nextD.province ? ' · ' + esc(nextD.city) : '') + '</span></div>' +
            '<img src="' + esc(nextD.coverThumb || nextD.coverFull || '') + '" alt="" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')"></a>';
          pagerEl.hidden = false;
        }
        if (!CTA.recommendations || typeof CTA.recommendations.getRecommendations !== 'function') return;
        const rec = CTA.recommendations.getRecommendations(index, d.id, CTA.plannerGeo, { themes: CTA.themeLabels, types: CTA.typeLabels });
        const noOf = id => index.findIndex(x => x.id === id) + 1;
        const mods = [
          { key: 'nearby', sel: '[data-rec-nearby]' },
          { key: 'similar', sel: '[data-rec-similar]' },
          { key: 'extended', sel: '[data-rec-extended]' },
        ];
        let shown = 0;
        /* C2-B-2：空层不再静默隐藏，显示轻量说明（不凑数、不改算法权重与匹配逻辑）。
         * 空结果≠系统错误：文案只陈述规则与事实（300 公里内无其他已收录目的地；同一地区/同一主题未达分数）。 */
        const EMPTY_NOTE = {
          nearby: '附近 300 公里内暂无其他已收录的目的地，因此没有附近推荐。',
          similar: '暂无与这里体验相似的目的地（共同主题与同类型均未达到推荐分数）。',
          extended: '暂无符合延伸探索规则的结果：没有同一地区或同一主题的目的地达到推荐分数。',
        };
        mods.forEach(m => {
          const items = rec[m.key] || [];
          const box = el.querySelector(m.sel);
          if (!items.length) {
            box.querySelector('.card-grid').innerHTML = '<p class="rec-empty">' + EMPTY_NOTE[m.key] + '</p>';
            box.hidden = false;
            shown++;
            return;
          }
          box.querySelector('.card-grid').innerHTML = items.map(x =>
            CTA.ui.destCard(x.dest, { no: noOf(x.dest.id), note: x.reason })).join('');
          if (m.key === 'nearby' && items.length) {
            const chainIds = [d.id].concat(items.slice(0, 2).map(x => x.dest.id));
            const intro = box.querySelector('.rec-intro');
            if (intro && !box.querySelector('.rec-nearby-cta')) {
              intro.insertAdjacentHTML('beforeend', ' <a class="rec-nearby-cta" href="#/planner?dest=' + chainIds.map(encodeURIComponent).join(',') + '&days=' + Math.max(3, chainIds.length) + '&auto=1">串联周边一起规划 →</a>');
            }
          }
          box.hidden = false;
          shown++;
        });
        if (!shown) return;
        el.querySelector('#rec-section').hidden = false;
        const navRel = el.querySelector('[data-nav-related]');
        if (navRel) navRel.hidden = false;
      } catch (e) { /* 索引不可用时静默降级，不影响详情主体 */ }
    })();

    /* 画廊行为：滚动计数、仅预加载下一张、放大查看 */
    const gallery = el.querySelector('[data-gallery]');
    if (gallery && imgs.length) {
      const track = gallery.querySelector('.gallery-track');
      const countEl = gallery.querySelector('[data-count]');
      const capEl = gallery.querySelector('[data-caption]');
      const infoLink = gallery.querySelector('[data-imginfo]');
      const thumbBtns = gallery.querySelectorAll('[data-thumb]');
      let cur = 0;
      function goTo(i) {
        const t = Math.max(0, Math.min(imgs.length - 1, i));
        promote(t); promote(t + 1);
        track.scrollTo({ left: t * track.clientWidth, behavior: 'smooth' });
      }
      track.addEventListener('keydown', e => {
        if (e.key === 'ArrowRight') { e.preventDefault(); goTo(cur + 1); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(cur - 1); }
      });
      const promoted = new Set([0]);
      /* B7-C：换入全图——仅当 img 带有 data-full-src（即初始为缩略图占位）时才换；换入后删 data 属性，
         * 避免 galleryImgErr 的 clone 重试走旧地址；同时把 loading 改 eager（与既有预加载策略一致）。 */
      function promote(i) {
        if (i < 0 || i >= imgs.length || promoted.has(i)) return;
        promoted.add(i);
        const img = track.children[i] && track.children[i].querySelector('img');
        if (!img) return;
        if (img.hasAttribute('data-full-src')) {
          img.src = img.getAttribute('data-full-src');
          const ss = img.getAttribute('data-full-srcset');
          if (ss) img.setAttribute('srcset', ss);
          img.removeAttribute('data-full-src');
          img.removeAttribute('data-full-srcset');
        }
        img.loading = 'eager';
      }
      function setCur(i) {
        if (i === cur) { promote(cur + 1); return; }
        cur = i;
        countEl.textContent = (cur + 1) + ' / ' + imgs.length;
        if (capEl) capEl.textContent = imgs[cur].alt || d.name;
        if (infoLink) infoLink.href = '#/credits?dest=' + encodeURIComponent(d.id) + '&img=' + cur;
        thumbBtns.forEach((b, j) => b.classList.toggle('active', j === cur));
        promote(cur); promote(cur + 1);
      }
      let ticking = false;
      track.addEventListener('scroll', () => {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(() => {
          ticking = false;
          const i = Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
          if (i !== cur && i >= 0 && i < imgs.length) setCur(i);
        });
      }, { passive: true });
      /* 画廊箭头与缩略图：滚动事件会经 setCur 同步计数、署名与激活态 */
      const prevBtn = gallery.querySelector('[data-prev]');
      const nextBtn = gallery.querySelector('[data-next]');
      if (prevBtn) prevBtn.addEventListener('click', () => goTo(cur - 1));
      if (nextBtn) nextBtn.addEventListener('click', () => goTo(cur + 1));
      thumbBtns.forEach(b => b.addEventListener('click', () => goTo(parseInt(b.getAttribute('data-thumb'), 10))));
      promote(1);
      /* 大图查看层 */
      const lb = document.createElement('div');
      lb.className = 'lightbox'; lb.hidden = true;
      lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', '图片查看器');
      lb.innerHTML = '<button type="button" class="lb-close" aria-label="关闭">✕</button>' +
        '<button type="button" class="lb-prev" aria-label="上一张">‹</button>' +
        '<img class="lb-img" alt="">' +
        '<button type="button" class="lb-next" aria-label="下一张">›</button>' +
        '<p class="lb-caption"><a class="lb-info" data-lbinfo href="#">ⓘ 图片信息</a></p><p class="lb-count"></p>';
      document.body.appendChild(lb);
      const lbImg = lb.querySelector('.lb-img');
      /* C3-5：灯箱大图失败回退——此前 lb-img 无 onerror，破图只显示浏览器碎图图标。
         失败时隐藏破图、显示文字 + 重试（重试复用当前索引，不替原节点，避免后续 showLb 写到已分离节点）。 */
      const lbFallback = document.createElement('div');
      lbFallback.className = 'lb-fallback'; lbFallback.hidden = true;
      const lbFallbackText = document.createElement('p');
      lbFallbackText.textContent = '图片加载失败';
      const lbRetry = document.createElement('button');
      lbRetry.type = 'button'; lbRetry.className = 'lb-retry'; lbRetry.textContent = '重试';
      lbRetry.addEventListener('click', () => {
        lbFallback.hidden = true; lbImg.style.visibility = '';
        lbImg.src = imgs[cur].src;
      });
      lbFallback.appendChild(lbFallbackText); lbFallback.appendChild(lbRetry);
      lb.appendChild(lbFallback);
      lbImg.addEventListener('error', () => { lbImg.style.visibility = 'hidden'; lbFallback.hidden = false; });
      lbImg.addEventListener('load', () => { lbImg.style.visibility = ''; lbFallback.hidden = true; });
      function showLb(i) {
        cur = Math.max(0, Math.min(imgs.length - 1, i));
        promote(cur);
        lbFallback.hidden = true; lbImg.style.visibility = '';
        lbImg.src = imgs[cur].src;
        lbImg.alt = imgs[cur].alt || d.name;
        const lbInfo = lb.querySelector('[data-lbinfo]');
        if (lbInfo) lbInfo.href = '#/credits?dest=' + encodeURIComponent(d.id) + '&img=' + cur;
        lb.querySelector('.lb-count').textContent = (cur + 1) + ' / ' + imgs.length;
        countEl.textContent = (cur + 1) + ' / ' + imgs.length;
        if (capEl) capEl.textContent = imgs[cur].alt || d.name;
        if (infoLink) infoLink.href = '#/credits?dest=' + encodeURIComponent(d.id) + '&img=' + cur;
        thumbBtns.forEach((b, j) => b.classList.toggle('active', j === cur));
        track.scrollTo({ left: cur * track.clientWidth, behavior: 'smooth' });
        promote(cur + 1);
      }
      /* 灯箱焦点管理：打开时保存触发控件并移入焦点；Tab/Shift+Tab 陷阱在灯箱内；
         Escape/遮罩点击关闭；关闭后焦点返回触发控件（不存在则回退到放大按钮）。 */
      let lbOpen = false, lbTrigger = null;
      /* C3-2.5：焦点陷阱纳入「图片信息」链接（按 DOM 顺序排最后：关闭→上一张→下一张→图片信息）；
         此前陷阱只含三个按钮，链接在 Tab 顺序中被跳过（C3-0 实测）。 */
      const lbFocusables = () => [lb.querySelector('.lb-close'), lb.querySelector('.lb-prev'), lb.querySelector('.lb-next'), lb.querySelector('[data-lbinfo]')].filter(Boolean);
      function openLb(trigger) {
        if (lbOpen) return;
        lbOpen = true;
        lbTrigger = (trigger && document.contains(trigger)) ? trigger : gallery.querySelector('[data-zoom]');
        lb.hidden = false; document.body.style.overflow = 'hidden';
        lb.querySelector('.lb-close').focus();
        document.addEventListener('keydown', onKey);
      }
      function closeLb() {
        if (!lbOpen) return;
        lbOpen = false;
        lb.hidden = true; document.body.style.overflow = '';
        document.removeEventListener('keydown', onKey);
        const back = (lbTrigger && document.contains(lbTrigger)) ? lbTrigger : gallery.querySelector('[data-zoom]');
        lbTrigger = null;
        if (back && back.focus) back.focus();
      }
      function onKey(e) {
        if (!lbOpen) return;
        if (e.key === 'Escape') { closeLb(); return; }
        if (e.key === 'ArrowRight') { showLb(cur + 1); return; }
        if (e.key === 'ArrowLeft') { showLb(cur - 1); return; }
        if (e.key === 'Tab') {
          const f = lbFocusables();
          if (!f.length) return;
          const first = f[0], last = f[f.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      }
      lb.querySelector('.lb-close').addEventListener('click', closeLb);
      lb.querySelector('.lb-prev').addEventListener('click', () => showLb(cur - 1));
      lb.querySelector('.lb-next').addEventListener('click', () => showLb(cur + 1));
      lb.addEventListener('click', e => { if (e.target === lb) closeLb(); });
      /* B7-C：灯箱移动端触控滑动——横向滑动 >50px 切上一张/下一张；从按钮或链接上起手不触发（避免与点击冲突）；
         * 纵向滑动不拦截（不影响页面滚动）；合成 TouchEvent 探针见 tests/e2e/b7-accept.mjs。 */
      let lbTouchX = null, lbTouchY = null;
      lb.addEventListener('touchstart', e => {
        if (e.target.closest('button, a')) return;
        const t = e.changedTouches[0];
        lbTouchX = t.clientX; lbTouchY = t.clientY;
      }, { passive: true });
      lb.addEventListener('touchend', e => {
        if (lbTouchX == null) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - lbTouchX, dy = t.clientY - lbTouchY;
        lbTouchX = null; lbTouchY = null;
        if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) showLb(cur + (dx < 0 ? 1 : -1));
      }, { passive: true });
      const zoomBtn = gallery.querySelector('[data-zoom]');
      zoomBtn.addEventListener('click', e => { showLb(cur); openLb(e.currentTarget); });
      track.addEventListener('click', e => { if (e.target.closest('img')) { showLb(cur); openLb(zoomBtn); } });
      /* 路由切换时清理大图层与键盘监听 */
      window.addEventListener('hashchange', function cleanup() {
        closeLb(); lb.remove(); window.removeEventListener('hashchange', cleanup);
      });
    }

    /* 2.2：天气区块已整体移除（功能关闭，对访客无用；天气服务模块保留，待正式接入时再恢复） */
  };
  CTA.pages._weatherText = weatherText;
  /* 纯函数：相关目的地排序（可单测）。entries 为索引条目（含 province/themes/type）。
     计分：同省 +3、每个共同主题 +2、同类型 +1。仅保留 score >= 3 者（第三轮审查结论：
     2 分档多为仅共享 family 的泛匹配，如亚龙湾→漓江/青海湖，相关性不足时宁缺毋滥，
     宁可少于 4 张也不强行填满；30 条实测：仅亚龙湾由 4 张降为 1 张，无零结果目的地）。 */
  CTA.pages._relatedFor = function (entries, currentId, limit) {
    const cur = (entries || []).find(e => e.id === currentId);
    if (!cur) return [];
    const curThemes = new Set(cur.themes || []);
    return (entries || [])
      .filter(e => e.id !== currentId)
      .map((e, i) => {
        const shared = (e.themes || []).filter(t => curThemes.has(t)).length;
        const score = (e.province === cur.province ? 3 : 0) + shared * 2 + (e.type === cur.type ? 1 : 0);
        return { e, i, score };
      })
      .filter(x => x.score >= 3)
      .sort((a, b) => b.score - a.score || a.i - b.i)
      .slice(0, limit || 4)
      .map(x => x.e);
  };
})();
