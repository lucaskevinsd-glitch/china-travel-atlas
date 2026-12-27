/* 公共 UI：转义、占位、空状态、目的地卡片。所有用户/数据文本进 DOM 前必须过 esc。 */
(function () {
  window.CTA = window.CTA || {};
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  /* 图片焦点：画廊 object-fit: cover 居中裁切时，竖构图等主体偏上/偏下的图片会被切掉关键部位。
     focus 仅接受 top/center/bottom 三档（数据层可选字段，缺省 center）；映射为 object-position 的 Y 值：
     top=10% 时裁切带落在图片上部约 7–34%（桌面 2.08 框）/ 6–48%（手机 1.6 框），可容纳顶部主体；bottom=90% 对称取下部。 */
  function focusPos(focus) {
    if (focus === 'top') return 'center 10%';
    if (focus === 'bottom') return 'center 90%';
    return 'center 50%';
  }
  /* 季节/类型标签：纯 UI 文案映射，与发现页下拉选项逐字一致，不改变数据。 */
  const SEASON_LABELS = { spring: '春季', summer: '夏季', autumn: '秋季', winter: '冬季' };
  function seasonLabel(id) { return SEASON_LABELS[id] || id; }
  /* 许可证官方文本链接：标准 CC  deed 地址（事实性常量，非编造）；Public domain 无 deed 链接。 */
  const LICENSE_URLS = {
    'CC BY 2.0': 'https://creativecommons.org/licenses/by/2.0/',
    'CC BY 3.0': 'https://creativecommons.org/licenses/by/3.0/',
    'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/',
    'CC BY-SA 2.0': 'https://creativecommons.org/licenses/by-sa/2.0/',
    'CC BY-SA 3.0': 'https://creativecommons.org/licenses/by-sa/3.0/',
    'CC BY-SA 3.0 igo': 'https://creativecommons.org/licenses/by-sa/3.0/igo/',
    'CC BY-SA 4.0': 'https://creativecommons.org/licenses/by-sa/4.0/',
    'CC0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  };
  function licenseUrl(name) { return LICENSE_URLS[name] || ''; }
  function cardMeta(d) {
    const parts = [];
    if (d.suggestedDays) parts.push('建议 ' + d.suggestedDays.min + '–' + d.suggestedDays.max + ' 天');
    if (d.bestSeasons && d.bestSeasons.length) parts.push('适游' + d.bestSeasons.map(seasonLabel).join('、'));
    return parts.length ? '<p class="card-meta">' + esc(parts.join(' · ')) + '</p>' : '';
  }
  /* 收藏反馈 Toast：纯 DOM + CSS 过渡，aria-live 供读屏播报；不引入动画库。 */
  let toastTimer = null;
  function toast(msg) {
    let el = document.querySelector('.toast');
    if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }
  function emptyState(title, hint) {
    return '<div class="empty-state"><p class="empty-title">' + esc(title) + '</p>' +
      (hint ? '<p class="empty-hint">' + esc(hint) + '</p>' : '') + '</div>';
  }
  function errorBox(code) {
    return '<div class="error-box" role="alert">' + esc(CTA.errorMessage(code)) + '</div>';
  }
  /* 图片加载失败降级：以占位块替换破图（真实浏览器冒烟发现，2026-10-22）。 */
  function imgErr(img, kind) {
    const div = document.createElement('div');
    div.className = img.className + (kind === 'hero' ? ' hero-placeholder' : ' card-img-placeholder') + ' img-err';
    div.textContent = '图片加载失败';
    img.replaceWith(div);
  }
  function destCard(d, opts) {
    const fav = CTA.store.isFavorite(d.id);
    /* 首屏首张卡片可优先加载（fetchpriority=high 且不懒加载）；其余维持懒加载 */
    const prio = opts && opts.priority;
    const no = opts && opts.no;
    const featured = !!(opts && opts.featured);
    /* B5：推荐理由/距离行（仅推荐卡片传入），置于地区行之后、摘要之前 */
    const note = opts && opts.note;
    const noteHtml = note ? '<p class="rec-note">' + esc(note) + '</p>' : '';
    /* 主推卡用 1600w 原图（不得用 thumb 放大）；普通卡用 thumb */
    const cardSrc = (featured && d.coverFull) ? d.coverFull : d.coverThumb;
    const img = cardSrc
      ? '<img class="card-img" src="' + esc(cardSrc) + '" alt="' + esc(d.name) + '"' + (prio ? ' fetchpriority="high" decoding="async"' : ' decoding="async" loading="lazy"') + ' width="640" height="400" onerror="CTA.imgErr(this,\'card\')">'
      : '<div class="card-img card-img-placeholder" aria-hidden="true">🏞️</div>';
    const visited = !!(CTA.store && typeof CTA.store.isVisited === 'function' && CTA.store.isVisited(d.id));
    /* 角标：编号（中性深绿）、已去过（暖金）与主推标记纵向排列 */
    const badges = (no || featured || visited) ? '<div class="card-badges">' +
      (no ? '<span class="dest-no">No.' + String(no).padStart(2, '0') + '</span>' : '') +
      (visited ? '<span class="visited-tag">✓ 已去过</span>' : '') +
      (featured ? '<span class="featured-tag">本期主推</span>' : '') + '</div>' : '';
    /* 主题标签上限 3 个，超出记 +N（不改变数据，只控制展示） */
    const shownThemes = (d.themes || []).slice(0, 3);
    const extraThemes = (d.themes || []).length - shownThemes.length;
    const themes = shownThemes.map(t => '<span class="chip">' + esc((CTA.themeLabels || {})[t] || t) + '</span>').join('') +
      (extraThemes > 0 ? '<span class="chip chip-more">+' + extraThemes + '</span>' : '');
    /* C2-A：收藏页多选复选框（opts.pick 为真时渲染，置于卡片左上角；仅收藏页使用）。
     * 有复选框时卡片加 pickable 类，编号徽标下移让位，避免遮挡复选框。 */
    /* C3-2.6：复选框加可访问名称（对应具体目的地；label 内无可见文本，须用 aria-label，否则读屏只报“复选框”） */
    const pickHtml = (opts && opts.pick)
      ? '<label class="fav-pick"><input type="checkbox" data-pick="' + esc(d.id) + '" aria-label="选择「' + esc(d.name) + '」加入多选"></label>'
      : '';
    return '<article class="dest-card' + (featured ? ' featured' : '') + (pickHtml ? ' pickable' : '') + '">' + pickHtml + badges +
      '<a class="card-link" href="#/dest/' + encodeURIComponent(d.id) + '">' + img +
      '<div class="card-body"><h3>' + esc(d.name) + '</h3>' +
      '<p class="card-loc">' + esc(d.province) + ' · ' + esc(d.city) + '</p>' + noteHtml +
      '<p class="card-summary">' + esc(d.summary || '') + '</p>' + cardMeta(d) +
      '<div class="chip-row">' + themes + '</div></div></a>' +
      '<button class="fav-btn fav-icon" data-fav="' + esc(d.id) + '" aria-pressed="' + fav + '" aria-label="' + (fav ? '已收藏，点击取消收藏' : '收藏') + '">' + (fav ? '★' : '☆') + '</button>' +
      '<button type="button" class="cmp-toggle" data-compare="' + esc(d.id) + '" aria-pressed="false" aria-label="加入目的地对比">⇄ 对比</button>' +
      '</article>';
  }
  document.addEventListener('click', function (e) {
    const btn = e.target.closest && e.target.closest('[data-fav]');
    if (!btn) return;
    const now = CTA.store.toggleFavorite(btn.getAttribute('data-fav'));
    btn.setAttribute('aria-pressed', now);
    if (btn.classList.contains('fav-icon')) {
      btn.textContent = now ? '★' : '☆';
      btn.setAttribute('aria-label', now ? '已收藏，点击取消收藏' : '收藏');
    } else {
      btn.textContent = now ? '⭐ 已收藏' : '☆ 收藏';
    }
    if (typeof CTA.syncFavBadge === 'function') CTA.syncFavBadge();
    toast(now ? '已收藏' : '已取消收藏');
  });
  /* 画廊图片失败：占位块 + 重试按钮（不让详情页白屏，重试用原地址重新加载） */
  function galleryImgErr(img) {
    const ph = document.createElement('div');
    ph.className = 'slide-img slide-ph';
    const label = document.createElement('span');
    label.textContent = '图片加载失败';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'retry-btn';
    btn.textContent = '重试';
    btn.addEventListener('click', () => {
      const fresh = img.cloneNode();
      fresh.onerror = () => CTA.galleryImgErr(fresh);
      ph.replaceWith(fresh);
    });
    ph.appendChild(label);
    ph.appendChild(btn);
    img.replaceWith(ph);
  }
  CTA.ui = { esc, emptyState, errorBox, destCard, focusPos, seasonLabel, cardMeta, toast, licenseUrl };
  CTA.imgErr = imgErr;
  CTA.galleryImgErr = galleryImgErr;
})();
