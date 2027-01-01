/* 首页 B14（高定旅行志首页）：
   全幅沉浸轮播 → 全宽磨砂页内导航 → 快捷探索指令栏（搜索/季节/规划入口）
   → 旅行主题（4 列高画幅摄影网格）→ 当季精选横滑画廊 → 编辑精选 Bento（零重复构图）
   → 经典多日路线卡片（一键导入规划器）→ 今日旅行灵感签明信片 → 最近浏览 → 七大区域可视化省份探索。 */
(function () {
  window.CTA = window.CTA || {};
  CTA.pages = CTA.pages || {};
  const CAROUSEL_IDS = ['huangshan', 'zhangye-danxia', 'hongya-cave', 'gulangyu', 'mogao-caves'];
  const THEME_SHOW = [
    { theme: 'nature', title: '自然山水', sub: '山岳云海，走向旷野', repId: 'huangshan' },
    { theme: 'historic', title: '历史人文', sub: '宫殿石窟，读懂时间', repId: 'forbidden-city' },
    { theme: 'ancient-town', title: '古镇古城', sub: '古城街巷，漫步时光', repId: 'wuzhen' },
    { theme: 'coastal', title: '休闲度假', sub: '海岛海岸，放空度假', repId: 'gulangyu' },
  ];
  /* 编辑精选：精选 4 处高辨识度户外名胜，与上方主题卡零重复 */
  const CURATED_FEAT_IDS = ['li-river', 'potala-palace', 'kanas-lake', 'zhangye-danxia'];
  /* 经典路线模板：均指向正式已发布 ID，一键带入规划器（B46 扩充至 6 条覆盖华东/西南/华北/西北/华南） */
  const HOME_ROUTES = [
    { title: '江南诗画 3 日', tag: '水乡园林', days: 3, coverId: 'west-lake-hangzhou', ids: ['west-lake-hangzhou', 'wuzhen', 'suzhou-humble-garden'], stops: '杭州西湖 → 乌镇 → 拙政园' },
    { title: '川西秘境 5 日', tag: '高原彩林', days: 5, coverId: 'jiuzhaigou', ids: ['jiuzhaigou', 'daocheng-yading'], stops: '九寨沟 → 稻城亚丁' },
    { title: '古都人文 4 日', tag: '千年文脉', days: 4, coverId: 'terracotta-army', ids: ['forbidden-city', 'pingyao-ancient-city', 'terracotta-army'], stops: '故宫 → 平遥古城 → 兵马俑' },
    { title: '丝路河西 5 日', tag: '大漠丹霞', days: 5, coverId: 'zhangye-danxia', ids: ['zhangye-danxia', 'mingsha-crescent-lake', 'mogao-caves'], stops: '张掖丹霞 → 鸣沙山月牙泉 → 莫高窟' },
    { title: '桂北山水 4 日', tag: '喀斯特田园', days: 4, coverId: 'li-river', ids: ['li-river', 'yangshuo-west-street', 'longji-rice-terraces'], stops: '漓江 → 阳朔十里画廊 → 龙脊梯田' },
    { title: '滇西北秘境 5 日', tag: '雪山古城', days: 5, coverId: 'dali-ancient-city', ids: ['dali-ancient-city', 'lijiang-old-town', 'potatso-national-park'], stops: '大理古城 → 丽江古城 → 普达措' },
  ];
  /* 中国七大地理分区（覆盖全部 31 省，替代冗长电话簿列表） */
  const REGIONS = [
    { id: 'east', label: '华东', provs: ['浙江省', '江苏省', '上海市', '安徽省', '福建省', '江西省', '山东省'] },
    { id: 'southwest', label: '西南', provs: ['四川省', '云南省', '贵州省', '重庆市', '西藏自治区'] },
    { id: 'north', label: '华北', provs: ['北京市', '天津市', '河北省', '山西省', '内蒙古自治区'] },
    { id: 'northwest', label: '西北', provs: ['陕西省', '甘肃省', '青海省', '宁夏回族自治区', '新疆维吾尔自治区'] },
    { id: 'south', label: '华南', provs: ['广东省', '广西壮族自治区', '海南省'] },
    { id: 'central', label: '华中', provs: ['河南省', '湖北省', '湖南省'] },
    { id: 'northeast', label: '东北', provs: ['辽宁省', '吉林省', '黑龙江省'] },
  ];

  function trunc(s, n) { s = s || ''; return s.length > n ? s.slice(0, n) + '…' : s; }
  function currentSeasonId() {
    const m = new Date().getMonth() + 1;
    return m >= 3 && m <= 5 ? 'spring' : m >= 6 && m <= 8 ? 'summer' : m >= 9 && m <= 11 ? 'autumn' : 'winter';
  }

  CTA.pages.home = async function (el) {
    document.body.classList.add('home-hero');
    el.innerHTML = '<div id="home-body"><p class="muted">加载中…</p></div>';
    const body = el.querySelector('#home-body');
    try {
      const index = await CTA.dataService.loadIndex();
      const esc = CTA.ui.esc;
      const byId = {};
      const byProv = {};
      index.forEach(d => {
        byId[d.id] = d;
        (byProv[d.province] = byProv[d.province] || []).push(d);
      });

      /* —— 第一屏：全幅沉浸摄影轮播 —— */
      let heroes = [];
      try {
        const raw = await CTA.dataService.loadHeroes();
        heroes = (raw || []).map(h => Object.assign({}, h, { dest: byId[h.destId] })).filter(h => h.dest && h.src);
      } catch (e) { heroes = []; }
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
        const media = s.portraitSrc
          ? '<picture class="car-pic"><source media="(orientation: portrait) and (max-width: 480px)" srcset="' + esc(s.portraitSrc) + '">' + imgTag + '</picture>'
          : imgTag;
        return '<a class="car-slide' + (i === 0 ? ' on' : '') + '" href="#/dest/' + encodeURIComponent(d.id) + '"' +
          ' aria-roledescription="slide"' +
          (i === 0 ? '' : ' aria-hidden="true"') + ' tabindex="' + (i === 0 ? '0' : '-1') + '">' +
          '<span class="sr-only">第' + (i + 1) + '张，共' + slides.length + '张：</span>' +
          media + caption + '</a>';
      }).join('');
      const carDots = slides.map((s, i) =>
        '<button type="button" class="car-dot' + (i === 0 ? ' on' : '') + '" data-dot="' + i + '" aria-label="第' + (i + 1) + '张：' + esc(s.dest.name) + '"></button>').join('');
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
        '<div class="home-h1"><h1>中国旅行图鉴</h1><p>收录中国大陆 ' + index.length + ' 处值得专程前往的目的地，覆盖 ' + Object.keys(byProv).length + ' 个省级地区。</p></div>' +
        '<nav class="hero-top-nav" aria-label="首屏快捷导航">' +
        '<a href="#/discover">发现</a><a href="#/map">地图</a><a href="#/planner">规划</a><a href="#/favorites">收藏</a>' +
        '<button type="button" data-open-qs aria-label="快速搜索目的地 (Ctrl+K)">快搜</button></nav>' +
        preload +
        '<div class="car-track">' + carSlides + '</div>' +
        '<div class="car-ctl"><span class="car-count" aria-hidden="true">1 / ' + slides.length + '</span><button type="button" data-car-pause aria-label="暂停或播放轮播">❚❚</button>' +
        '<button type="button" data-car-prev aria-label="上一张">‹</button>' +
        '<button type="button" data-car-next aria-label="下一张">›</button></div>' +
        '<div class="car-dots" role="group" aria-label="轮播指示">' + carDots + '</div>' +
        '<div class="car-progress" aria-hidden="true"><span class="car-progress-fill"></span></div></section>';

      /* —— 全宽磨砂页内导航 —— */
      html += '<header class="home-nav"><div class="home-nav-inner">' +
        '<div class="home-nav-left"><a class="brand" href="#/">中国旅行图鉴</a><span class="masthead-meta">CHINA TRAVEL ATLAS · ' + index.length + ' PLACES</span></div>' +
        '<nav aria-label="主导航"><a href="#/" class="active">首页</a><a href="#/discover">发现</a><a href="#/map">地图</a><a href="#/planner">规划</a>' +
        '<a href="#/favorites">收藏<span class="nav-fav-badge" hidden aria-hidden="true"></span></a>' +
        '<button type="button" class="nav-search-trigger" data-open-qs aria-label="快速搜索目的地 (Ctrl+K)">快搜 <kbd>Ctrl K</kbd></button>' +
        '<button type="button" class="theme-toggle-btn" data-toggle-theme aria-label="切换深色或浅色模式">☾</button></nav></div></header>';

      /* —— 首页探索指令栏（搜索 + 当季直达 + 行程规划入口） —— */
      const curSeason = currentSeasonId();
      const SEASONS = [
        { id: 'spring', label: '春季' },
        { id: 'summer', label: '夏季' },
        { id: 'autumn', label: '秋季' },
        { id: 'winter', label: '冬季' },
      ];
      html += '<div class="home-sections">' +
        '<section class="cmd-band" aria-label="快速探索入口"><div class="wrap cmd-wrap">' +
        '<form class="home-cmd-form" id="home-search-form">' +
        '<label class="sr-only" for="home-search-input">搜索目的地或省份</label>' +
        '<input type="search" id="home-search-input" placeholder="搜索想去的地方、省份或城市，如 喀纳斯、云南、雾凇…" autocomplete="off">' +
        '<button type="submit">探索目的地</button></form>' +
        '<div class="home-cmd-row">' +
        '<div class="home-cmd-group"><span class="home-cmd-label">按季节</span>' +
        SEASONS.map(s => '<a class="cmd-pill' + (s.id === curSeason ? ' is-now' : '') + '" href="#/discover?season=' + s.id + '">' + s.label + (s.id === curSeason ? ' · 当季' : '') + '</a>').join('') +
        '</div>' +
        '<div class="home-cmd-group"><span class="home-cmd-label">按时长</span>' +
        '<a class="cmd-pill" href="#/discover?days=short">周末 1–2 天</a>' +
        '<a class="cmd-pill" href="#/discover?days=medium">小长假 2–3 天</a>' +
        '<a class="cmd-pill" href="#/discover?days=long">深度 3 天+</a>' +
        '</div>' +
        '<div class="home-cmd-group"><span class="home-cmd-label">快速出发</span>' +
        '<a class="cmd-pill" href="#/map">全国图鉴地图</a>' +
        '<a class="cmd-pill cmd-pill-accent" href="#/planner">定制逐日行程 →</a>' +
        '</div></div></div></section>';

      /* —— 第二屏：旅行主题（4 列高画幅 + 真实数量角标） —— */
      const usedRep = {};
      const themeCards = THEME_SHOW.map((t, k) => {
        let rep = (t.repId && byId[t.repId] && (byId[t.repId].themes || []).indexOf(t.theme) !== -1) ? byId[t.repId] : null;
        if (!rep) rep = index.find(d => (d.themes || []).indexOf(t.theme) !== -1 && !usedRep[d.id]);
        if (!rep) return '';
        usedRep[rep.id] = true;
        const cnt = index.filter(d => (d.themes || []).indexOf(t.theme) !== -1).length;
        return '<a class="theme-card tc' + (k + 1) + '" href="#/discover?theme=' + encodeURIComponent(t.theme) + '">' +
          '<img src="' + esc(rep.coverFull || rep.coverThumb) + '" alt="' + esc(rep.name) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
          '<span class="theme-count">' + cnt + ' 处</span>' +
          '<span class="theme-t"><b>' + esc(t.title) + '</b><span>' + esc(t.sub) + '</span></span></a>';
      }).join('');
      html += '<section class="home-band"><div class="wrap">' +
        '<div class="band-head"><div><p class="kicker">Themes · 旅行主题</p><h2 class="sec-title">先选一种心情，再选目的地</h2></div>' +
        '<a class="band-more" href="#/discover">查看全部 10 大主题 →</a></div>' +
        '<div class="theme-grid">' + themeCards + '</div></div></section>';

      /* —— 第三屏：当季精选横滑画廊（基于当前月份真实筛选） —— */
      const seasonalList = index.filter(d => (d.bestSeasons || []).indexOf(curSeason) !== -1).slice(0, 6);
      if (seasonalList.length) {
        const sLabel = CTA.ui.seasonLabel(curSeason);
        html += '<section class="home-band band-surface" aria-label="当季推荐"><div class="wrap">' +
          '<div class="band-head"><div><p class="kicker">Seasonal · ' + esc(sLabel) + '精选</p><h2 class="sec-title">此时正好，适合出发的地方</h2>' +
          '<p class="sec-sub">根据当前季节（' + esc(sLabel) + '）从真实目的地中甄选</p></div>' +
          '<a class="band-more" href="#/discover?season=' + curSeason + '">全部' + esc(sLabel) + '目的地 →</a></div>' +
          '<div class="home-season-grid">' + seasonalList.map(d => {
            const place = esc(d.province) + (d.city && d.city !== d.province ? ' · ' + esc(d.city) : '');
            const days = d.suggestedDays ? '建议 ' + d.suggestedDays.min + '–' + d.suggestedDays.max + ' 天' : '';
            return '<a class="hseason-card" href="#/dest/' + encodeURIComponent(d.id) + '">' +
              '<div class="hseason-media"><img src="' + esc(d.coverThumb || d.coverFull) + '" alt="' + esc(d.name) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
              (days ? '<span class="hseason-badge">' + esc(days) + '</span>' : '') + '</div>' +
              '<div class="hseason-body"><b>' + esc(d.name) + '</b><span class="hseason-loc">' + place + '</span>' +
              '<p>' + esc(trunc(d.summary, 34)) + '</p></div></a>';
          }).join('') + '</div></div></section>';
      }

      /* —— B26：12 个月旅行日历条（按真实月份→季节映射，实时统计 100 处适游数量，高亮当月） —— */
      const nowMo = new Date().getMonth() + 1;
      const MONTHS = [
        { m: 1, s: 'winter', tag: '冰雪避寒' }, { m: 2, s: 'winter', tag: '年味冬景' },
        { m: 3, s: 'spring', tag: '江南初春' }, { m: 4, s: 'spring', tag: '花海古镇' },
        { m: 5, s: 'spring', tag: '山川新绿' }, { m: 6, s: 'summer', tag: '草原湖泊' },
        { m: 7, s: 'summer', tag: '高原避暑' }, { m: 8, s: 'summer', tag: '碧海山林' },
        { m: 9, s: 'autumn', tag: '初秋层林' }, { m: 10, s: 'autumn', tag: '金秋巅峰' },
        { m: 11, s: 'autumn', tag: '晚秋红叶' }, { m: 12, s: 'winter', tag: '雾凇初雪' },
      ];
      const sCount = { spring: 0, summer: 0, autumn: 0, winter: 0 };
      index.forEach(d => (d.bestSeasons || []).forEach(s => { if (s in sCount) sCount[s]++; }));
      html += '<section class="home-band" aria-label="十二个月旅行日历"><div class="wrap">' +
        '<div class="band-head"><div><p class="kicker">Calendar · 全年旅行日历</p><h2 class="sec-title">十二个月，每个季节都有好去处</h2>' +
        '<p class="sec-sub">全站已收录 ' + index.length + ' 处目的地，点击任意月份按当季适游条件探索</p></div>' +
        '<a class="band-more" href="#/discover">全部 ' + index.length + ' 处 →</a></div>' +
        '<div class="month-strip">' + MONTHS.map(it =>
          '<a class="month-tile' + (it.m === nowMo ? ' is-now' : '') + '" href="#/discover?season=' + it.s + '">' +
          '<span class="month-num">' + String(it.m).padStart(2, '0') + '月</span>' +
          '<b>' + it.tag + '</b>' +
          '<span class="month-cnt">' + sCount[it.s] + ' 处适游</span></a>'
        ).join('') + '</div></div></section>';

      /* —— B43：3 步旅行灵感匹配器（从 150 处正式目的地实时匹配前 3 处并支持一键串联生成行程） —— */
      html += '<section class="home-band band-surface" id="home-matcher" aria-label="旅行灵感匹配器"><div class="wrap">' +
        '<div class="band-head"><div><p class="kicker">Trip Matcher · 灵感匹配器</p><h2 class="sec-title">3 步选出你的下一站</h2>' +
        '<p class="sec-sub">在全站 ' + index.length + ' 处目的地中按风景、时长与季节实时匹配，一键生成逐日路线</p></div></div>' +
        '<div class="matcher-box">' +
        '<div class="matcher-controls">' +
        '<div class="matcher-row"><span class="matcher-lbl">想看风景</span>' +
        '<button type="button" class="cmd-pill is-now" data-m-theme="nature">自然山水</button>' +
        '<button type="button" class="cmd-pill" data-m-theme="historic">历史人文</button>' +
        '<button type="button" class="cmd-pill" data-m-theme="ancient-town">古镇古城</button>' +
        '<button type="button" class="cmd-pill" data-m-theme="coastal">海岛海岸</button>' +
        '<button type="button" class="cmd-pill" data-m-theme="mountains">名山徒步</button></div>' +
        '<div class="matcher-row"><span class="matcher-lbl">游玩时长</span>' +
        '<button type="button" class="cmd-pill is-now" data-m-days="short">周末 1–2 天</button>' +
        '<button type="button" class="cmd-pill" data-m-days="medium">小长假 2–3 天</button>' +
        '<button type="button" class="cmd-pill" data-m-days="long">深度 3 天+</button></div>' +
        '<div class="matcher-row"><span class="matcher-lbl">出发季节</span>' +
        SEASONS.map(s => '<button type="button" class="cmd-pill' + (s.id === curSeason ? ' is-now' : '') + '" data-m-season="' + s.id + '">' + s.label + '</button>').join('') +
        '</div></div>' +
        '<div id="matcher-stage"></div></div></div></section>';

      /* —— 第四屏：编辑精选 Bento（零重复构图，1 巨幅 + 3 精选） —— */
      const feat = CURATED_FEAT_IDS.map(id => byId[id]).filter(Boolean);
      if (feat.length < 4) {
        index.forEach(d => {
          if (feat.length < 4 && !usedRep[d.id] && !feat.some(x => x.id === d.id)) feat.push(d);
        });
      }
      if (feat.length >= 3) {
        const f0 = feat[0];
        const side = feat.slice(1, 4).map((d, k) => {
          const place = esc(d.province) + (d.city && d.city !== d.province ? ' · ' + esc(d.city) : '');
          return '<a class="feat-card" href="#/dest/' + encodeURIComponent(d.id) + '">' +
            '<img src="' + esc(d.coverThumb || d.coverFull) + '" alt="' + esc(d.name) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
            '<span class="feat-card-t"><span class="kicker">No.' + String(k + 2).padStart(2, '0') + '</span><b>' + esc(d.name) + '</b>' +
            '<span class="feat-card-loc">' + place + '</span>' +
            '<span>' + esc(trunc(d.summary, 32)) + '</span></span></a>';
        }).join('');
        html += '<section class="home-band feat-band"><div class="wrap">' +
          '<div class="band-head"><div><p class="kicker">Featured · 编辑精选</p><h2 class="sec-title">值得专程前往的风景</h2></div>' +
          '<a class="band-more" href="#/discover">查看全部 ' + index.length + ' 个目的地 →</a></div>' +
          '<div class="feat"><a class="feat-main" href="#/dest/' + encodeURIComponent(f0.id) + '">' +
          '<img src="' + esc(f0.coverFull || f0.coverThumb) + '" alt="' + esc(f0.name) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
          '<span class="feat-main-t"><span class="kicker">No.01 · 封面推荐</span><b>' + esc(f0.name) + '</b>' +
          '<span>' + esc(f0.province) + (f0.city && f0.city !== f0.province ? ' · ' + esc(f0.city) : '') + ' · ' + esc(trunc(f0.summary, 46)) + '</span></span></a>' +
          '<div class="feat-side">' + side + '</div></div></div></section>';
      }

      /* —— 第五屏：经典多日路线卡片（一键导入规划器） —— */
      const validRoutes = HOME_ROUTES.filter(r => r.ids.every(id => byId[id]));
      if (validRoutes.length) {
        html += '<section class="home-band band-surface" aria-label="经典多日路线"><div class="wrap">' +
          '<div class="band-head"><div><p class="kicker">Itineraries · 经典路线</p><h2 class="sec-title">选一条路线，一键生成逐日行程</h2>' +
          '<p class="sec-sub">点击卡片直接带入旅行规划器，支持自由调整天数与顺序</p></div>' +
          '<a class="band-more" href="#/planner">打开旅行规划器 →</a></div>' +
          '<div class="home-route-grid">' + validRoutes.map(r => {
            const cov = byId[r.coverId] || byId[r.ids[0]];
            return '<a class="hroute-card" href="#/planner?dest=' + r.ids.map(encodeURIComponent).join(',') + '&days=' + r.days + '&auto=1">' +
              '<div class="hroute-media"><img src="' + esc(cov.coverThumb || cov.coverFull) + '" alt="' + esc(r.title) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
              '<span class="hroute-days">' + r.days + ' 日路线 · ' + esc(r.tag) + '</span></div>' +
              '<div class="hroute-body"><b>' + esc(r.title) + '</b><span class="hroute-stops">' + esc(r.stops) + '</span>' +
              '<span class="hroute-go">一键导入规划器 →</span></div></a>';
          }).join('') + '</div></div></section>';
      }

      /* —— 第六屏：今日旅行灵感签互动明信片 —— */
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
          '<p class="lucky-desc">' + esc(trunc(d.summary, 76)) + '</p>' +
          '<div class="lucky-actions">' +
          '<a class="btn" href="#/dest/' + encodeURIComponent(d.id) + '">查看详情</a>' +
          '<a class="btn-ghost" href="#/planner?dest=' + encodeURIComponent(d.id) + '">加入规划</a>' +
          '<button type="button" class="btn-ghost lucky-draw-btn" data-lucky-draw>换一张灵感签</button>' +
          '</div></div></div>';
      }
      html += '<section class="home-band lucky-band" id="home-lucky-widget" aria-label="旅行灵感抽签"><div class="wrap">' +
        '<p class="kicker">Serendipity · 旅行灵感签</p><h2 class="sec-title">不知道下一站去哪？抽一张目的地明信片</h2>' +
        '<div id="lucky-stage">' + renderLuckyCard(index[luckyIdx]) + '</div></div></section>';

      /* —— 最近浏览（有本地浏览记录时显示） —— */
      const recentIds = (CTA.store && typeof CTA.store.getRecent === 'function') ? CTA.store.getRecent() : [];
      const recentList = recentIds.map(id => byId[id]).filter(Boolean);
      if (recentList.length) {
        html += '<section class="home-band recent-band" id="home-recent-band"><div class="wrap"><div class="recent-head"><div><p class="kicker">Recently Viewed · 最近浏览</p><h2 class="sec-title">继续上次的探索</h2></div>' +
          '<button type="button" class="btn-ghost recent-clear-btn" data-clear-recent>清除记录</button></div>' +
          '<div class="disc-hscroll">' + recentList.map(d =>
            '<a class="season-card recent-card" href="#/dest/' + encodeURIComponent(d.id) + '">' +
            '<img src="' + esc(d.coverThumb || d.coverFull) + '" alt="' + esc(d.name) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
            '<span class="season-card-body"><span class="season-card-name">' + esc(d.name) + '</span>' +
            '<span class="season-card-place">' + esc(d.province) + (d.city && d.city !== d.province ? ' · ' + esc(d.city) : '') + '</span></span></a>'
          ).join('') + '</div></div></section>';
      }

      /* —— B30：首页中国旅行护照进度条（实时显示已点亮百景足迹，一键进入探索地图或足迹护照） —— */
      const visIds = (CTA.store && typeof CTA.store.getVisited === 'function') ? CTA.store.getVisited() : [];
      const visDests = index.filter(d => visIds.indexOf(d.id) !== -1);
      const visProvCnt = new Set(visDests.map(d => d.province)).size;
      const totalProvCnt = Object.keys(byProv).length;
      const visPct = index.length ? Math.round((visDests.length / index.length) * 100) : 0;
      html += '<section class="home-band home-passport-band" aria-label="我的中国旅行护照"><div class="wrap">' +
        '<div class="home-passport-card">' +
        '<div class="home-passport-left"><p class="kicker">CHINA TRAVEL PASSPORT · 百景旅行护照</p>' +
        '<h2 class="sec-title">已点亮 ' + visDests.length + ' / ' + index.length + ' 处中国风景</h2>' +
        '<p class="sec-sub">覆盖 ' + visProvCnt + ' / ' + totalProvCnt + ' 个省级地区（' + visPct + '%）· 在地图或详情页点击「标记去过」即可用金色坐标点亮足迹，并支持生成分享海报。</p>' +
        '<div class="passport-track home-passport-track" aria-hidden="true"><span style="width:' + visPct + '%"></span></div></div>' +
        '<div class="home-passport-acts"><a class="btn" href="#/map">点亮我的中国地图 →</a>' +
        '<a class="btn-ghost" href="#/favorites?tab=visited">查看旅行护照与海报</a></div>' +
        '</div></div></section>';

      /* —— 第七屏：交互式中国坐标星图 + 七大地理区域可视化省份探索（学习 Japan.travel 地图联动模式） —— */
      const provToRegion = {};
      REGIONS.forEach(r => { r.provs.forEach(p => { provToRegion[p] = r.id; }); });
      function projectChina(lat, lng) {
        const x = 36 + ((lng - 73) / (135 - 73)) * 528;
        const y = 396 - ((lat - 18) / (54 - 18)) * 356;
        return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
      }
      function renderAtlasMapSvg(activeRegion) {
        const W = 600, H = 430;
        const gridLines = [85, 100, 115, 130].map(lng => {
          const p = projectChina(36, lng);
          return '<line x1="' + p.x + '" y1="24" x2="' + p.x + '" y2="406" stroke="#DDD8CB" stroke-width="0.7" stroke-dasharray="3 4"/>';
        }).join('') + [25, 35, 45].map(lat => {
          const p = projectChina(lat, 100);
          return '<line x1="24" y1="' + p.y + '" x2="576" y2="' + p.y + '" stroke="#DDD8CB" stroke-width="0.7" stroke-dasharray="3 4"/>';
        }).join('');
        const regionCentroids = REGIONS.map(r => {
          const pts = index.filter(d => d.location && r.provs.indexOf(d.province) !== -1);
          if (!pts.length) return '';
          const avgLat = pts.reduce((s, d) => s + d.location.lat, 0) / pts.length;
          const avgLng = pts.reduce((s, d) => s + d.location.lng, 0) / pts.length;
          const c = projectChina(avgLat, avgLng);
          const on = activeRegion === r.id || activeRegion === 'all';
          return '<g class="atlas-reg-chip' + (activeRegion === r.id ? ' active' : '') + '" data-map-region="' + r.id + '" tabindex="0" role="button" aria-label="切换到' + r.label + '（' + pts.length + '处）">' +
            '<circle cx="' + c.x + '" cy="' + c.y + '" r="' + (activeRegion === r.id ? 34 : 24) + '" fill="' + (on ? 'rgba(31,92,77,.12)' : 'rgba(92,107,100,.06)') + '" stroke="' + (activeRegion === r.id ? '#1F5C4D' : 'transparent') + '" stroke-width="1.4" stroke-dasharray="4 3"/>' +
            '<rect x="' + (c.x - 28) + '" y="' + (c.y - 11) + '" width="56" height="22" rx="11" fill="' + (activeRegion === r.id ? '#1F5C4D' : 'rgba(255,255,255,.92)') + '" stroke="' + (activeRegion === r.id ? '#1F5C4D' : '#CFC8B8') + '" stroke-width="1"/>' +
            '<text x="' + c.x + '" y="' + (c.y + 4) + '" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + (activeRegion === r.id ? '#FFFFFF' : '#1E2A26') + '">' + r.label + ' ' + pts.length + '</text></g>';
        }).join('');
        const visSet = new Set(visIds);
        const dots = index.filter(d => d.location).map(d => {
          const p = projectChina(d.location.lat, d.location.lng);
          const reg = provToRegion[d.province] || '';
          const on = activeRegion === 'all' || reg === activeRegion;
          const isVis = visSet.has(d.id);
          const fill = isVis ? '#D4A037' : (on ? '#B25E1F' : '#8FA39A');
          return '<a class="atlas-dot' + (on ? ' is-on' : '') + (isVis ? ' is-visited' : '') + '" href="#/dest/' + encodeURIComponent(d.id) + '" data-dot-name="' + esc(d.name) + '" data-dot-prov="' + esc(d.province) + '">' +
            (isVis ? '<circle cx="' + p.x + '" cy="' + p.y + '" r="9" fill="rgba(212,160,55,.24)"/>' : '') +
            '<circle cx="' + p.x + '" cy="' + p.y + '" r="' + (isVis ? 5.8 : (on ? 5.2 : 3.4)) + '" fill="' + fill + '" stroke="#FFFFFF" stroke-width="' + (on || isVis ? 1.6 : 1) + '"/>' +
            '<title>' + esc(d.name) + '（' + esc(d.province) + (isVis ? ' · 已去过' : '') + '）</title></a>';
        }).join('');
        return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="china-atlas-svg" role="img" aria-label="中国 ' + index.length + ' 处目的地真实经纬度分布图">' +
          gridLines + (CTA.chinaSilhouetteSvg ? CTA.chinaSilhouetteSvg(projectChina) : '') +
          '<text x="564" y="26" text-anchor="end" font-size="11" font-weight="700" fill="var(--muted)">N ↑ · WGS-84 · ' + index.length + ' 处</text>' +
          '<g font-size="10.5" fill="var(--muted)"><circle cx="34" cy="412" r="4" fill="#D4A037"/><text x="43" y="416">已去过 (' + visDests.length + ')</text>' +
          '<circle cx="116" cy="412" r="4" fill="#B25E1F"/><text x="125" y="416">待探索</text></g>' +
          dots + regionCentroids + '</svg>';
      }
      function renderRegionCards(regionId, query) {
        const q = (query || '').trim();
        let provList;
        if (q || regionId === 'all') {
          provList = Object.keys(byProv).sort((a, b) => byProv[b].length - byProv[a].length || a.localeCompare(b, 'zh'));
          if (q) provList = provList.filter(p => p.indexOf(q) !== -1 || byProv[p].some(d => d.name.indexOf(q) !== -1));
        } else {
          const reg = REGIONS.find(r => r.id === regionId) || REGIONS[0];
          provList = reg.provs.filter(p => byProv[p] && byProv[p].length);
        }
        if (!provList.length) return '<p class="muted">没有找到匹配的省份或目的地。</p>';
        return provList.map(p => {
          const items = byProv[p] || [];
          const rep = items[0];
          const names = items.slice(0, 3).map(d => d.name).join(' · ');
          return '<a class="prov-card" href="#/discover?province=' + encodeURIComponent(p) + '">' +
            '<img src="' + esc(rep.coverThumb || rep.coverFull) + '" alt="' + esc(p) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
            '<div class="prov-card-body"><div class="prov-card-top"><b>' + esc(p) + '</b><span>' + items.length + ' 处</span></div>' +
            '<p class="prov-card-names">' + esc(names) + '</p></div></a>';
        }).join('');
      }
      html += '<section class="home-band band-surface region-band" id="home-region-explorer" aria-label="按地域探索中国"><div class="wrap">' +
        '<div class="prov-head"><div><p class="kicker">Atlas · 按地域探索中国</p><h2 class="sec-title">山河七区，覆盖全部 31 省</h2>' +
        '<p class="sec-sub">共 ' + index.length + ' 处正式目的地，点击左侧坐标星图或区域标签即可探索</p></div>' +
        '<label class="prov-search-box"><span class="sr-only">筛选省份</span><input type="search" id="home-prov-filter" placeholder="查找省份或目的地，如 云南、苏州" autocomplete="off"></label></div>' +
        '<div class="region-tabs" role="tablist" aria-label="中国七大地理区域">' +
        REGIONS.map((r, idx) => '<button type="button" role="tab" class="region-tab' + (idx === 0 ? ' active' : '') + '" data-region="' + r.id + '" aria-selected="' + (idx === 0) + '">' + r.label + '</button>').join('') +
        '<button type="button" role="tab" class="region-tab" data-region="all" aria-selected="false">全部 31 省</button></div>' +
        '<div class="atlas-split">' +
        '<div class="atlas-map-panel"><div id="home-atlas-map">' + renderAtlasMapSvg('east') + '</div>' +
        '<p class="atlas-map-tip" id="atlas-map-tip">悬停或点击橙色坐标点直达目的地，点击区域标签切换省份。</p></div>' +
        '<div class="prov-card-grid" id="home-prov-grid">' + renderRegionCards('east', '') + '</div></div></div></section></div>';

      body.innerHTML = html;
      if (typeof CTA.syncFavBadge === 'function') CTA.syncFavBadge();

      /* 首页搜索直达发现页 */
      const searchForm = body.querySelector('#home-search-form');
      if (searchForm) {
        searchForm.addEventListener('submit', function (e) {
          e.preventDefault();
          const kw = (body.querySelector('#home-search-input').value || '').trim();
          location.hash = kw ? '#/discover?keyword=' + encodeURIComponent(kw) : '#/discover';
        });
      }
      /* 首页所有快搜按钮联动全局 Ctrl+K 弹窗 */
      body.querySelectorAll('[data-open-qs]').forEach(btn => {
        btn.addEventListener('click', function () {
          const gBtn = document.getElementById('open-quick-search');
          if (gBtn) gBtn.click();
        });
      });
      /* 最近浏览清除 */
      const clearRecBtn = body.querySelector('[data-clear-recent]');
      if (clearRecBtn) {
        clearRecBtn.addEventListener('click', function () {
          if (CTA.store && typeof CTA.store.clearRecent === 'function') CTA.store.clearRecent();
          const sec = body.querySelector('#home-recent-band');
          if (sec) sec.remove();
          CTA.ui.toast('已清除最近浏览记录');
        });
      }
      /* 旅行灵感签抽签 */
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
      /* 七大地理区域切换 + 坐标星图双向联动 + 实时省份筛选 */
      const provGrid = body.querySelector('#home-prov-grid');
      const provInput = body.querySelector('#home-prov-filter');
      const regionTabs = body.querySelectorAll('.region-tab');
      const atlasMapBox = body.querySelector('#home-atlas-map');
      const atlasTip = body.querySelector('#atlas-map-tip');
      let curRegion = 'east';
      function selectRegion(regId) {
        curRegion = regId;
        regionTabs.forEach(t => {
          const on = t.getAttribute('data-region') === regId;
          t.classList.toggle('active', on);
          t.setAttribute('aria-selected', String(on));
        });
        if (provInput) provInput.value = '';
        if (provGrid) provGrid.innerHTML = renderRegionCards(curRegion, '');
        if (atlasMapBox) atlasMapBox.innerHTML = renderAtlasMapSvg(curRegion);
      }
      regionTabs.forEach(tab => {
        tab.addEventListener('click', () => selectRegion(tab.getAttribute('data-region')));
      });
      if (atlasMapBox) {
        atlasMapBox.addEventListener('click', function (e) {
          const reg = e.target.closest('[data-map-region]');
          if (reg) selectRegion(reg.getAttribute('data-map-region'));
        });
        atlasMapBox.addEventListener('mouseover', function (e) {
          const dot = e.target.closest('[data-dot-name]');
          if (dot && atlasTip) atlasTip.textContent = dot.getAttribute('data-dot-name') + ' · ' + dot.getAttribute('data-dot-prov') + '（点击查看详情）';
        });
      }
      if (provInput && provGrid) {
        provInput.addEventListener('input', function () {
          provGrid.innerHTML = renderRegionCards(curRegion, provInput.value);
        });
      }

      /* B43：灵感匹配器实时计算与交互 */
      const matcherBox = body.querySelector('#home-matcher');
      const matcherStage = body.querySelector('#matcher-stage');
      if (matcherBox && matcherStage) {
        const mState = { theme: 'nature', days: 'short', season: curSeason };
        function matchDays(d, k) {
          if (!d.suggestedDays) return true;
          if (k === 'short') return d.suggestedDays.min <= 1 && d.suggestedDays.max <= 2;
          if (k === 'medium') return d.suggestedDays.max >= 2 && d.suggestedDays.min <= 3;
          return d.suggestedDays.max >= 3;
        }
        function renderMatcher() {
          const hits = index.filter(d =>
            (d.themes || []).indexOf(mState.theme) !== -1 &&
            (d.bestSeasons || []).indexOf(mState.season) !== -1 &&
            matchDays(d, mState.days)
          );
          const picks = (hits.length ? hits : index.filter(d => (d.themes || []).indexOf(mState.theme) !== -1)).slice(0, 3);
          const planIds = picks.map(d => d.id);
          const planDays = mState.days === 'short' ? 2 : (mState.days === 'medium' ? 3 : 4);
          const discUrl = '#/discover?theme=' + encodeURIComponent(mState.theme) + '&season=' + encodeURIComponent(mState.season) + '&days=' + encodeURIComponent(mState.days);
          matcherStage.innerHTML =
            '<div class="matcher-meta"><span>' + (hits.length ? '为你精准匹配到 <b>' + hits.length + '</b> 处目的地（精选前 3 处）' : '该组合较稀缺，为你推荐同主题精选目的地') + '</span>' +
            '<div class="matcher-meta-acts">' +
            (planIds.length ? '<a class="btn" href="#/planner?dest=' + planIds.map(encodeURIComponent).join(',') + '&days=' + planDays + '&auto=1">一键串联这 ' + planIds.length + ' 处生成行程 →</a>' : '') +
            '<a class="btn-ghost" href="' + discUrl + '">查看全部匹配</a></div></div>' +
            '<div class="matcher-grid">' + picks.map(d => {
              const place = esc(d.province) + (d.city && d.city !== d.province ? ' · ' + esc(d.city) : '');
              const days = d.suggestedDays ? '建议 ' + d.suggestedDays.min + '–' + d.suggestedDays.max + ' 天' : '';
              return '<a class="hseason-card" href="#/dest/' + encodeURIComponent(d.id) + '">' +
                '<div class="hseason-media"><img src="' + esc(d.coverThumb || d.coverFull) + '" alt="' + esc(d.name) + '" decoding="async" loading="lazy" onerror="CTA.imgErr(this,\'card\')">' +
                (days ? '<span class="hseason-badge">' + esc(days) + '</span>' : '') + '</div>' +
                '<div class="hseason-body"><b>' + esc(d.name) + '</b><span class="hseason-loc">' + place + '</span>' +
                '<p>' + esc(trunc(d.summary, 36)) + '</p></div></a>';
            }).join('') + '</div>';
        }
        matcherBox.addEventListener('click', e => {
          const b = e.target.closest('button[data-m-theme],button[data-m-days],button[data-m-season]');
          if (!b) return;
          const attr = b.hasAttribute('data-m-theme') ? 'data-m-theme' : (b.hasAttribute('data-m-days') ? 'data-m-days' : 'data-m-season');
          const key = attr.replace('data-m-', '');
          mState[key] = b.getAttribute(attr);
          matcherBox.querySelectorAll('[' + attr + ']').forEach(x => x.classList.toggle('is-now', x === b));
          renderMatcher();
        });
        renderMatcher();
      }

      document.body.classList.remove('home-boot');
      initCarousel(body.querySelector('[data-carousel]'));
    } catch (e) {
      document.body.classList.remove('home-boot');
      body.innerHTML = CTA.ui.errorBox('DATA_LOAD_FAILED');
    }
  };

  function initCarousel(root) {
    if (!root) return;
    const slides = Array.from(root.querySelectorAll('.car-slide'));
    const dots = Array.from(root.querySelectorAll('.car-dot'));
    const prev = root.querySelector('[data-car-prev]');
    const next = root.querySelector('[data-car-next]');
    const pause = root.querySelector('[data-car-pause]');
    if (!slides.length) return;
    let i = 0, timer = null, grace = null, userPaused = false;
    const GRACE_MS = 12000;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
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
      } catch (e) {}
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
      const fill = root.querySelector('.car-progress-fill');
      if (fill && !reduce) {
        fill.classList.remove('running');
        void fill.offsetWidth;
        if (!userPaused) fill.classList.add('running');
      }
      armSlide(i); armSlide(i + 1);
    }
    function updatePauseBtn() {
      if (!pause) return;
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
    window.addEventListener('hashchange', function cleanup() {
      stop(); if (grace) { clearTimeout(grace); grace = null; }
      window.removeEventListener('hashchange', cleanup);
    });
  }
})();
