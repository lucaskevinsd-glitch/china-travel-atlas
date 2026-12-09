/* 首页 B1（沉浸式摄影首页）：
   第一屏全屏摄影轮播（目的地信息层 + CTA）→ 粘性页内导航 → 旅行主题（不对称摄影网格）
   → 精选目的地（1 大 + 2 卡）→ 按省份探索（索引列表，真实数量）→ 页脚。
   搜索功能保留在发现页（关键词框），首页不再重复。 */
(function () {
  window.CTA = window.CTA || {};
  CTA.pages = CTA.pages || {};
  /* 首屏轮播：data/heroes.json（B1 摄影选片），按 destId 从索引取名称/省份；heroes.json 缺失时回退旧 CAROUSEL_IDS */
  const CAROUSEL_IDS = ['huangshan', 'zhangye-danxia', 'hongya-cave', 'gulangyu', 'mogao-caves'];
  /* 主题展示：显示名 + 对应的真实数据主题 id；repId 为人工指定的代表目的地（封面经目视核实与主题匹配），
     未指定时自动取该主题首条且未被前面卡片用过的目的地，避免两卡同图。
     B2 修正：ancient-town 的旧标签“城市漫游”错误（古镇≠城市），改为“古镇古城”；historic 代表由宏村（祠堂内景）
     改为故宫（宫殿，历史人文最强代表），ancient-town 代表由宏村改为乌镇（水乡外景）。 */
  const THEME_SHOW = [
    { theme: 'nature', title: '自然山水', sub: '山岳云海，走向旷野' },
    { theme: 'historic', title: '历史人文', sub: '宫殿石窟，读懂时间', repId: 'forbidden-city' },
    { theme: 'ancient-town', title: '古镇古城', sub: '古城街巷，漫步时光', repId: 'wuzhen' },
    { theme: 'coastal', title: '休闲度假', sub: '海岛海岸，放空度假' },
  ];

  /* B6-A：摘要截断补省略号（超长才截，不改变数据） */
  function trunc(s, n) { s = s || ''; return s.length > n ? s.slice(0, n) + '…' : s; }

  CTA.pages.home = async function (el) {
    document.body.classList.add('home-hero');
    el.innerHTML = '<div id="home-body"><p class="muted">加载中…</p></div>';
    const body = el.querySelector('#home-body');
    try {
      const index = await CTA.dataService.loadIndex();
      const esc = CTA.ui.esc;
      const byId = {};
      index.forEach(d => { byId[d.id] = d; });

      /* —— 第一屏：沉浸式摄影轮播（含目的地信息层 + CTA） —— */
      let heroes = [];
      try {
        const raw = await CTA.dataService.loadHeroes();
        heroes = (raw || []).map(h => Object.assign({}, h, { dest: byId[h.destId] })).filter(h => h.dest && h.src);
      } catch (e) { heroes = []; }
      /* 回退：heroes.json 不可用时用旧封面图（无信息层） */
      let slides;
      if (heroes.length) {
        slides = heroes.slice(0, 5);
      } else {
        slides = CAROUSEL_IDS.map(id => byId[id]).filter(Boolean).slice(0, 5).map(d => ({
          destId: d.id, dest: d, src: d.coverFull || d.coverThumb,
          srcset: (d.coverThumb || '') + ' 640w, ' + (d.coverFull || d.coverThumb || '') + ' 1600w',
          alt: '', tagline: '', position: '50% 50%', credit: '', license: '', sourceUrl: ''
        }));
      }
      const carSlides = slides.map((s, i) => {
        const d = s.dest;
        const place = esc(d.province) + (d.city && d.city !== d.province ? ' · ' + esc(d.city) : '');
        const caption = s.tagline
          ? '<span class="car-caption"><span class="car-kicker">' + place + '</span>' +
            '<span class="car-title">' + esc(d.name) + '</span>' +
            '<span class="car-sub">' + esc(s.tagline) + '</span>' +
            '<span class="car-cta">探索目的地<i>→</i></span></span>'
          : '';
        /* C3-4/C3-5：按需装载——第 1 张 eager、第 2 张保留真实 src（浏览器按 srcset 自选档位）；
           第 3 张起初始只带 data-src（1px 透明占位），不参与首屏下载，切换时由 armSlide 装载。
           不再用 new Image() 以 .src 预加载第 2 张：旧写法在移动端会先下 2400w、再下 1200w，
           同一图双份下载（C3-0 P1-6，实测移动端多耗 453KB）。 */
        const imgTag = i < 2
          ? '<img class="car-img" src="' + esc(s.src) + '"' +
            (s.srcset ? ' srcset="' + esc(s.srcset) + '" sizes="100vw"' : '') +
            ' alt="' + esc(s.alt || d.name) + '"' +
            (s.position && s.position !== '50% 50%' ? ' style="object-position:' + esc(s.position) + '"' : '') +
            (i === 0 ? ' fetchpriority="high" decoding="async"' : ' decoding="async" loading="lazy"') +
            ' onerror="CTA.imgErr(this,\'hero\')">'
          : '<img class="car-img" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"' +
            ' data-src="' + esc(s.src) + '"' +
            (s.srcset ? ' data-srcset="' + esc(s.srcset) + '" data-sizes="100vw"' : '') +
            ' alt="' + esc(s.alt || d.name) + '"' +
            (s.position && s.position !== '50% 50%' ? ' style="object-position:' + esc(s.position) + '"' : '') +
            ' decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'hero\')">';
        /* C3-1.1：有竖屏变体的幻灯片用 <picture> 在窄竖屏切换（media 与预加载保持一致），其余原样 */
        const media = s.portraitSrc
          ? '<picture class="car-pic"><source media="(orientation: portrait) and (max-width: 480px)" srcset="' + esc(s.portraitSrc) + '">' + imgTag + '</picture>'
          : imgTag;
        /* C3-2.7：可访问名称改由内容推导（须包含全部可见文本，WCAG 2.5.3），不再用 aria-label 覆盖；
           位置信息放 sr-only 文本（不属可见文本，可附加）；CTA 的 aria-hidden 已去掉，见上。 */
        return '<a class="car-slide' + (i === 0 ? ' on' : '') + '" href="#/dest/' + encodeURIComponent(d.id) + '"' +
          ' aria-roledescription="slide"' +
          (i === 0 ? '' : ' aria-hidden="true"') + ' tabindex="' + (i === 0 ? '0' : '-1') + '">' +
          '<span class="sr-only">第' + (i + 1) + '张，共' + slides.length + '张：</span>' +
          media + caption + '</a>';
      }).join('');
      const carDots = slides.map((s, i) =>
        '<button type="button" class="car-dot' + (i === 0 ? ' on' : '') + '" data-dot="' + i + '" aria-label="第' + (i + 1) + '张：' + esc(s.dest.name) + '"></button>').join('');
      /* 首张预加载：有竖屏变体时按 media 分流，避免窄竖屏同时预加载横屏版 */
      let preload = '';
      if (slides.length) {
        const s0 = slides[0];
        preload = '<link rel="preload" as="image" href="' + esc(s0.src) + '"' +
          (s0.srcset ? ' imagesrcset="' + esc(s0.srcset) + '" imagesizes="100vw"' : '') +
          (s0.portraitSrc ? ' media="(orientation: landscape), (min-width: 481px)"' : '') + '>';
        if (s0.portraitSrc) {
          preload += '<link rel="preload" as="image" media="(orientation: portrait) and (max-width: 480px)" href="' + esc(s0.portraitSrc) + '">';
        }
      }
      let html = '<section class="car" data-carousel aria-roledescription="carousel" aria-label="中国风景轮播">' +
        /* C2-B-4：首页唯一 H1 与产品定位。置于轮播顶部（图片上方天空区域），不遮挡底部标题、圆点与控制按钮；
         * pointer-events:none，不拦截轮播幻灯片的点击。文案只陈述当前实际能力，不夸大。 */
        '<div class="home-h1"><h1>中国旅行图鉴</h1><p>发现中国值得探索的目的地，获取旅行灵感，比较目的地，规划自己的旅行路线。</p></div>' +
        preload +
        '<div class="car-track">' + carSlides + '</div>' +
        '<div class="car-ctl"><span class="car-count" aria-hidden="true">1 / ' + slides.length + '</span><button type="button" data-car-pause aria-label="暂停或播放轮播">❚❚</button>' +
        '<button type="button" data-car-prev aria-label="上一张">‹</button>' +
        '<button type="button" data-car-next aria-label="下一张">›</button></div>' +
        '<div class="car-dots" role="group" aria-label="轮播指示">' + carDots + '</div>' +
        '<div class="car-progress" aria-hidden="true"><span class="car-progress-fill"></span></div></section>';

      /* —— 粘性页内导航（首屏之后出现） —— */
      html += '<header class="home-nav"><a class="brand" href="#/">中国旅行图鉴</a>' +
        '<nav aria-label="主导航"><a href="#/">首页</a><a href="#/discover">发现</a><a href="#/planner">规划</a><a href="#/favorites">收藏<span class="nav-fav-badge" hidden aria-hidden="true"></span></a></nav></header>';

      /* —— 第二屏：旅行主题（repId 指定代表；否则取该主题首条未被占用的目的地，杜绝两卡同图） —— */
      const usedRep = {};
      const themeCards = THEME_SHOW.map((t, k) => {
        let rep = (t.repId && byId[t.repId] && (byId[t.repId].themes || []).indexOf(t.theme) !== -1) ? byId[t.repId] : null;
        if (!rep) rep = index.find(d => (d.themes || []).indexOf(t.theme) !== -1 && !usedRep[d.id]);
        if (!rep) return '';
        usedRep[rep.id] = true;
        return '<a class="theme-card tc' + (k + 1) + '" href="#/discover?theme=' + encodeURIComponent(t.theme) + '">' +
          '<img src="' + esc(rep.coverThumb || rep.coverFull) + '" alt="' + esc(rep.name) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
          '<span class="theme-t"><b>' + esc(t.title) + '</b><span>' + esc(t.sub) + '</span></span></a>';
      }).join('');
      /* C3-2.4：此处原为嵌套 <main>（#app 本身已是 main），改为普通 div，消除嵌套 landmark；无 CSS 依赖 main 标签，视觉不变 */
      html += '<div class="home-sections"><div class="wrap"><p class="kicker">Themes · 旅行主题</p><h2 class="sec-title">先选一种心情，再选目的地</h2>' +
        '<div class="theme-grid">' + themeCards + '</div></div>';

      /* —— B13：今日旅行灵感签互动小组件（从全部 65 处真实目的地中随机抽取明信片） —— */
      const luckyIdx = Math.floor(Math.random() * index.length);
      function renderLuckyCard(d) {
        if (!d) return '';
        const place = esc(d.province) + (d.city && d.city !== d.province ? ' · ' + esc(d.city) : '');
        const seasons = (d.bestSeasons || []).map(s => CTA.ui.seasonLabel(s)).join(' / ');
        const days = d.suggestedDays ? d.suggestedDays.min + '–' + d.suggestedDays.max + ' 天' : '';
        return '<div class="lucky-card">' +
          '<a class="lucky-media" href="#/dest/' + encodeURIComponent(d.id) + '">' +
          '<img src="' + esc(d.coverFull || d.coverThumb) + '" alt="' + esc(d.name) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')"></a>' +
          '<div class="lucky-body">' +
          '<p class="lucky-meta">' + place + (days ? ' · 建议 ' + esc(days) : '') + (seasons ? ' · 适游' + esc(seasons) : '') + '</p>' +
          '<h3><a href="#/dest/' + encodeURIComponent(d.id) + '">' + esc(d.name) + '</a></h3>' +
          '<p class="lucky-desc">' + esc(trunc(d.summary, 72)) + '</p>' +
          '<div class="lucky-actions">' +
          '<a class="btn" href="#/dest/' + encodeURIComponent(d.id) + '">查看详情</a>' +
          '<a class="btn-ghost" href="#/planner?dest=' + encodeURIComponent(d.id) + '">加入规划</a>' +
          '<button type="button" class="btn-ghost lucky-draw-btn" data-lucky-draw>换一张灵感签</button>' +
          '</div></div></div>';
      }
      html += '<section class="lucky-band" id="home-lucky-widget" aria-label="旅行灵感抽签"><div class="wrap">' +
        '<p class="kicker">Serendipity · 旅行灵感签</p><h2 class="sec-title">不知道下一站去哪？抽一张目的地明信片</h2>' +
        '<div id="lucky-stage">' + renderLuckyCard(index[luckyIdx]) + '</div></div></section>';

      /* —— 第三屏：精选目的地（索引前 3 条，1 大 + 2 卡；No. 眉题保留编辑式层级） —— */
      const feat = index.slice(0, 3);
      if (feat.length) {
        const f0 = feat[0];
        const side = feat.slice(1).map((d, k) =>
          '<a class="feat-card" href="#/dest/' + encodeURIComponent(d.id) + '">' +
          '<img src="' + esc(d.coverThumb || d.coverFull) + '" alt="" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
          '<span class="feat-card-t"><span class="kicker">No.' + String(k + 2).padStart(2, '0') + '</span><b>' + esc(d.name) + '</b>' +
          '<span>' + esc(d.province) + ' · ' + esc(trunc(d.summary, 28)) + '</span></span></a>').join('');
        html += '<section class="feat-band"><div class="wrap"><p class="kicker">Featured · 本期精选</p><h2 class="sec-title">值得专程前往</h2>' +
          '<div class="feat"><a class="feat-main" href="#/dest/' + encodeURIComponent(f0.id) + '">' +
          '<img src="' + esc(f0.coverFull || f0.coverThumb) + '" alt="" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
          '<span class="feat-main-t"><span class="kicker">No.01</span><b>' + esc(f0.name) + '</b>' +
          '<span>' + esc(f0.province) + ' · ' + esc(f0.city) + ' · ' + esc(trunc(f0.summary, 40)) + '</span></span></a>' +
          '<div class="feat-side">' + side + '</div></div>' +
          '<p class="sec-more-row"><a href="#/discover">查看全部 ' + index.length + ' 个目的地 →</a></p></div></section>';
      }

      /* —— B12：最近浏览（本地有记录时展示，方便回看研究过的目的地） —— */
      const recentIds = (CTA.store && typeof CTA.store.getRecent === 'function') ? CTA.store.getRecent() : [];
      const recentList = recentIds.map(id => byId[id]).filter(Boolean);
      if (recentList.length) {
        html += '<section class="recent-band" id="home-recent-band"><div class="wrap"><div class="recent-head"><div><p class="kicker">Recently Viewed · 最近浏览</p><h2 class="sec-title">继续上次的探索</h2></div>' +
          '<button type="button" class="btn-ghost recent-clear-btn" data-clear-recent>清除记录</button></div>' +
          '<div class="disc-hscroll">' + recentList.map(d =>
            '<a class="season-card recent-card" href="#/dest/' + encodeURIComponent(d.id) + '">' +
            '<img src="' + esc(d.coverThumb || d.coverFull) + '" alt="' + esc(d.name) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
            '<span class="season-card-body"><span class="season-card-name">' + esc(d.name) + '</span>' +
            '<span class="season-card-place">' + esc(d.province) + (d.city && d.city !== d.province ? ' · ' + esc(d.city) : '') + '</span></span></a>'
          ).join('') + '</div></div></section>';
      }

      /* —— 第四屏：按省份探索（B 的索引列表；数量来自真实索引实时计算） —— */
      const counts = {};
      index.forEach(d => { counts[d.province] = (counts[d.province] || 0) + 1; });
      const provRows = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b, 'zh'))
        .map(p => '<a href="#/discover?province=' + encodeURIComponent(p) + '"><b>' + esc(p) + '</b><span>' + counts[p] + ' 个目的地</span></a>').join('');
      html += '<div class="wrap"><div class="prov-head"><div><p class="kicker">Provinces · 省份索引</p><h2 class="sec-title">按省份探索</h2>' +
        '<p class="sec-sub">' + Object.keys(counts).length + ' 个省级地区 · 共 ' + index.length + ' 处目的地，数量来自真实数据</p></div>' +
        '<label class="prov-search-box"><span class="sr-only">筛选省份</span><input type="search" id="home-prov-filter" placeholder="快速查找省份，如 四川、浙江" autocomplete="off"></label></div>' +
        '<div class="index-list" id="home-prov-list">' + provRows + '</div></div></div>';

      body.innerHTML = html;
      if (typeof CTA.syncFavBadge === 'function') CTA.syncFavBadge();
      const clearRecBtn = body.querySelector('[data-clear-recent]');
      if (clearRecBtn) {
        clearRecBtn.addEventListener('click', function () {
          if (CTA.store && typeof CTA.store.clearRecent === 'function') CTA.store.clearRecent();
          const sec = body.querySelector('#home-recent-band');
          if (sec) sec.remove();
          CTA.ui.toast('已清除最近浏览记录');
        });
      }
      const luckyStage = body.querySelector('#lucky-stage');
      if (luckyStage && index.length > 1) {
        let curLucky = luckyIdx;
        luckyStage.addEventListener('click', function (e) {
          if (!e.target.closest('[data-lucky-draw]')) return;
          let next = curLucky;
          while (next === curLucky) next = Math.floor(Math.random() * index.length);
          curLucky = next;
          luckyStage.classList.add('is-swapping');
          setTimeout(function () {
            luckyStage.innerHTML = renderLuckyCard(index[curLucky]);
            luckyStage.classList.remove('is-swapping');
          }, 120);
        });
      }
      const provInput = body.querySelector('#home-prov-filter');
      const provList = body.querySelector('#home-prov-list');
      if (provInput && provList) {
        provInput.addEventListener('input', function () {
          const q = provInput.value.trim();
          provList.querySelectorAll('a').forEach(a => {
            const name = (a.querySelector('b') ? a.querySelector('b').textContent : a.textContent) || '';
            a.hidden = !!(q && name.indexOf(q) === -1);
          });
        });
      }
      /* C3-4：挂载完成，撤掉启动加载态的首屏预留（深色底 + min-height），后续由轮播本身撑满首屏 */
      document.body.classList.remove('home-boot');
      initCarousel(body.querySelector('[data-carousel]'));
    } catch (e) {
      document.body.classList.remove('home-boot');
      body.innerHTML = CTA.ui.errorBox('DATA_LOAD_FAILED');
    }
  };

  /* 轮播行为：切换/圆点/暂停/触摸滑动/键盘（按钮原生可达）/减动效/页面隐藏暂停/交互后宽限重启 */
  function initCarousel(root) {
    if (!root) return;
    const slides = Array.from(root.querySelectorAll('.car-slide'));
    const dots = Array.from(root.querySelectorAll('.car-dot'));
    const prev = root.querySelector('[data-car-prev]');
    const next = root.querySelector('[data-car-next]');
    const pause = root.querySelector('[data-car-pause]');
    if (!slides.length) return;
    let i = 0, timer = null, grace = null, userPaused = false;
    const GRACE_MS = 12000; /* 手动交互后 12 秒再恢复自动切换，避免立即抢走用户正在看的图 */
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    /* C3-4/C3-5：按需装载延迟图——把 data-src/srcset 还原为真实 src/srcset（浏览器自选档位，
       含 <picture> 竖屏变体也由浏览器自行选择），已装载的直接返回；装载失败不阻塞切换。 */
    function armSlide(n) {
      const slide = slides[n];
      if (!slide) return;
      try {
        const img = slide.querySelector('img');
        if (!img || !img.getAttribute('data-src')) return;
        img.src = img.getAttribute('data-src');
        const ss = img.getAttribute('data-srcset');
        if (ss) { img.setAttribute('srcset', ss); img.setAttribute('sizes', img.getAttribute('data-sizes') || '100vw'); }
        img.removeAttribute('data-src'); img.removeAttribute('data-srcset'); img.removeAttribute('data-sizes');
      } catch (e) { /* 装载失败不阻塞 */ }
    }
    function go(n) {
      i = (n + slides.length) % slides.length;
      const count = root.querySelector('.car-count');
      if (count) count.textContent = (i + 1) + ' / ' + slides.length;
      slides.forEach((s, k) => {
        s.classList.toggle('on', k === i);
        s.setAttribute('aria-hidden', k === i ? 'false' : 'true');
        s.tabIndex = k === i ? 0 : -1;
      });
      dots.forEach((d2, k) => d2.classList.toggle('on', k === i));
      /* B13：重启动画进度条 */
      const fill = root.querySelector('.car-progress-fill');
      if (fill && !reduce) {
        fill.classList.remove('running');
        void fill.offsetWidth;
        if (!userPaused) fill.classList.add('running');
      }
      /* 切到某张即装载该张与下一张：自动播放 6 秒间隔内完成加载，圆点跳转也不闪白 */
      armSlide(i); armSlide(i + 1);
    }
    function updatePauseBtn() {
      if (!pause) return;
      /* 按钮只反映显式暂停状态；hover/focus/隐藏导致的临时停止不改变按钮 */
      if (userPaused) { pause.textContent = '\u25B6'; pause.setAttribute('aria-label', '\u64AD\u653E\u8F6E\u64AD'); }
      else { pause.textContent = '\u275A\u275A'; pause.setAttribute('aria-label', '\u6682\u505C\u8F6E\u64AD'); }
    }
    function play() {
      if (reduce || userPaused || timer || document.hidden) return;
      timer = setInterval(() => go(i + 1), 6000);
    }
    function stop() {
      if (timer) { clearInterval(timer); timer = null; }
    }
    function scheduleResume() {
      if (grace) { clearTimeout(grace); grace = null; }
      grace = setTimeout(() => { grace = null; if (!userPaused) play(); }, GRACE_MS);
    }
    function interact(n) { stop(); go(n); scheduleResume(); }
    if (prev) prev.addEventListener('click', () => interact(i - 1));
    if (next) next.addEventListener('click', () => interact(i + 1));
    dots.forEach((d2, k) => d2.addEventListener('click', () => interact(k)));
    if (pause) pause.addEventListener('click', () => {
      if (userPaused) { userPaused = false; updatePauseBtn(); play(); }
      else {
        stop(); if (grace) { clearTimeout(grace); grace = null; }
        userPaused = true; updatePauseBtn();
      }
    });
    root.addEventListener('mouseenter', stop);
    root.addEventListener('mouseleave', () => { if (!userPaused) play(); });
    root.addEventListener('focusin', stop);
    root.addEventListener('focusout', () => { if (!userPaused) play(); });
    root.addEventListener('keydown', e => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); interact(i - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); interact(i + 1); }
    });
    let x0 = null;
    root.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; stop(); if (grace) { clearTimeout(grace); grace = null; } }, { passive: true });
    root.addEventListener('touchend', e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) { go(i + (dx < 0 ? 1 : -1)); }
      x0 = null;
      scheduleResume();
    }, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { stop(); if (grace) { clearTimeout(grace); grace = null; } }
      else if (!userPaused) play();
    });
    go(0); updatePauseBtn(); play();
    /* 页面卸载时清理定时器（路由切换为整页重渲染，hashchange 时停） */
    window.addEventListener('hashchange', function cleanup() {
      stop(); if (grace) { clearTimeout(grace); grace = null; }
      window.removeEventListener('hashchange', cleanup);
    });
  }
})();
