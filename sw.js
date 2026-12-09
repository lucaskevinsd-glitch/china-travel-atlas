/* China Travel Atlas — Service Worker（C3-3 重写）
 * 缓存分类（命名区分版本与资源类型）：
 *   APP  = 'cta-v1-<AV>-app'   版本化：index.html + 核心 CSS/JS + 基础数据 JSON，安装时预缓存
 *   DATA = 'cta-v1-<AV>-data'  版本化：目的地分片 JSON，运行时缓存（仅成功响应）
 *   IMG  = 'cta-v1-img'        不绑定应用版本（图片 URL 无 ?v=、内容稳定，随应用升级保留），运行时缓存，FIFO 上限 80 条
 *   DIAG = 'cta-v1-diag'       不绑定应用版本：安装失败的结构化诊断记录（上限 5 条），跨版本保留
 * 升级流程：install 逐项预缓存（核心失败则安装失败、清理未完成的新缓存、不动旧缓存）
 *   → 不立即 skipWaiting，新 SW 进入 waiting；页面提示用户确认后发 SKIP_WAITING 消息
 *   → activate 清理旧版本缓存 + clients.claim → 页面 controllerchange 后按确认状态决定是否刷新。
 * 改任何静态资源必须同步递增 AV（与 index.html、config.js 的 assetV 一致）。
 * 旧版缓存名 'cta-v1-<ver>'（无后缀）仍会被 activate 按 'cta-v1-' 前缀清理，升级迁移无残留。 */
const AV = '20261209k';
const APP_CACHE = 'cta-v1-' + AV + '-app';
const DATA_CACHE = 'cta-v1-' + AV + '-data';
const IMG_CACHE = 'cta-v1-img';
const MAX_IMG_ENTRIES = 80;
/* 核心资源（安装必需；任一失败则整个安装失败，新版本不激活，旧版本继续运行） */
const CORE = [
  './index.html', /* C3-3 P1-1：外壳进预缓存；Hash 路由不产生导航请求，不能再靠导航时写入 */
  './assets/css/main.css?v=' + AV,
  './assets/js/config.js?v=' + AV, './assets/js/errors.js?v=' + AV, './assets/js/store.js?v=' + AV,
  './assets/js/ui.js?v=' + AV, './assets/js/data-service.js?v=' + AV,
  './assets/js/services/weather-service.js?v=' + AV, './assets/js/services/planner-service.js?v=' + AV,
  './assets/js/services/planner-edit.js?v=' + AV, './assets/js/services/planner-geo.js?v=' + AV, './assets/js/services/recommendations.js?v=' + AV,
  './assets/js/pages-home.js?v=' + AV, './assets/js/pages-discover.js?v=' + AV, './assets/js/pages-map.js?v=' + AV,
  './assets/js/pages-detail.js?v=' + AV, './assets/js/pages-planner.js?v=' + AV,
  './assets/js/pages-credits.js?v=' + AV, './assets/js/pages-favorites.js?v=' + AV, './assets/js/router.js?v=' + AV, './assets/js/app.js?v=' + AV,
  './data/provinces.json?v=' + AV, './data/themes.json?v=' + AV,
  './data/destinations-index.json?v=' + AV, './data/meta.json?v=' + AV,
  './data/heroes.json?v=' + AV, './data/news.json?v=' + AV,
];
/* 可选资源（失败只记录警告，不阻断安装；运行时经 fetch 回退补写） */
const OPTIONAL = [
  './manifest.json', /* PWA 安装提示用；缺失不影响应用运行 */
];

async function precache(cache, urls) {
  const failed = [];
  for (const url of urls) {
    try {
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (!res.ok) throw new Error('HTTP ' + res.status);
      await cache.put(url, res);
    } catch (e) {
      failed.push(url + ' (' + (e && e.message ? e.message : String(e)) + ')');
    }
  }
  return failed;
}

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    const failedCore = await precache(cache, CORE);
    const failedOpt = await precache(cache, OPTIONAL);
    if (failedOpt.length) console.warn('[CTA SW] optional precache failed (install continues):', failedOpt);
    if (failedCore.length) {
      /* 核心不完整：安装失败。先写一条结构化诊断记录（供开发者在 Cache Storage 中查看，
       * 不向用户展示），再清理本次未完成的新缓存（旧缓存从未被触碰），抛错使 worker 进入
       * redundant，旧 SW 继续控制；失败原因同时打到控制台。 */
      console.error('[CTA SW] install failed, core precache failed:', failedCore);
      await caches.open('cta-v1-diag').then(async diag => {
        await diag.put('install-failure-' + AV, new Response(JSON.stringify({ version: AV, failed: failedCore, at: new Date().toISOString() }), { headers: { 'Content-Type': 'application/json' } }));
        const keys = await diag.keys();
        if (keys.length > 5) await Promise.all(keys.slice(0, keys.length - 5).map(k => diag.delete(k)));
      }).catch(() => {});
      await caches.delete(APP_CACHE).catch(() => {});
      throw new Error('SW install: core precache failed: ' + failedCore.join('; '));
    }
    /* 不调用 skipWaiting：新版本进入 waiting，等页面通知用户确认后再激活。 */
  })());
});

self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    /* 只在新版本成功安装并激活后清理旧缓存；安装失败不会走到这里，旧版本不受影响。
     * 按 'cta-v1-' 前缀清理（含旧版无后缀名 'cta-v1-<ver>'），保留当前三类缓存。 */
    const keep = [APP_CACHE, DATA_CACHE, IMG_CACHE, 'cta-v1-diag']; /* 诊断记录跨版本保留（上限 5 条），不随升级清理 */
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.indexOf('cta-v1-') === 0 && keep.indexOf(k) === -1).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  if (keys.length > maxEntries) {
    await Promise.all(keys.slice(0, keys.length - maxEntries).map(k => cache.delete(k)));
  }
}

/* 缓存优先 + 网络回退；仅成功响应（res.ok）写入缓存，失败/404 绝不入缓存。
 * maxEntries 非空时按 FIFO 淘汰最旧条目。缓存与网络都失败时抛错，由调用方按页面逻辑展示明确提示。 */
/* 版本纯净：版本化缓存（APP/DATA）只写入本版本的 ?v= 资源，绝不混入其他版本的文件。
 * 旧 SW 服务新版页面时，网络回退会取回新版内容——可以返回给页面，但不得写入旧版缓存，
 * 否则离线重载会拿到混合版本。图片 URL 无版本、内容稳定，可直接写入 IMG 缓存。 */
function shouldCache(urlString, cacheName) {
  if (cacheName === IMG_CACHE) return true;
  return new URL(urlString).searchParams.get('v') === AV;
}

async function cacheFirst(request, cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && shouldCache(request.url, cacheName)) {
    await cache.put(request, res.clone());
    if (maxEntries) await trimCache(cache, maxEntries);
  }
  return res;
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        /* 注意：此处不把网络返回的 index.html 再写入缓存——index.html 已在安装时预缓存，
         * 网络返回的可能是新版本的 index.html（部署后、旧 SW 仍控制时），写入会污染本版本缓存。 */
        return await fetch(e.request);
      } catch (err) {
        /* 离线：只在当前版本 APP 缓存内取外壳（不跨缓存搜索，避免读到其他版本的外壳）。
         * 安装成功后 index.html 必在预缓存内，503 分支正常情况下不可达，仅作最后兜底。 */
        const cache = await caches.open(APP_CACHE);
        const cached = await cache.match('./index.html');
        if (cached) return cached;
        return new Response('China Travel Atlas 离线：请检查网络连接后重试', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }
  /* 目的地分片 JSON：运行时缓存（已访问过的详情页离线可用；未访问过的离线时由页面展示明确提示） */
  if (url.pathname.indexOf('/data/destinations/') === 0 && url.pathname.slice(-5) === '.json') {
    e.respondWith(cacheFirst(e.request, DATA_CACHE, 0));
    return;
  }
  /* 图片：运行时缓存（只缓存成功响应；FIFO 上限防无限增长） */
  if (e.request.destination === 'image' || url.pathname.indexOf('/assets/img/') === 0) {
    e.respondWith(cacheFirst(e.request, IMG_CACHE, MAX_IMG_ENTRIES));
    return;
  }
  /* 其余同源 GET（核心 CSS/JS/基础 JSON 等）：APP 缓存优先，网络回退并补写（仅成功响应） */
  e.respondWith(cacheFirst(e.request, APP_CACHE, 0));
});
