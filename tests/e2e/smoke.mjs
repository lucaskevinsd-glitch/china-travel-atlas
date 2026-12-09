/*
 * 冒烟测试（Chromium 真实浏览器 + 真实 HTTP）：直接访问 python http.server 的 http://127.0.0.1:8124，
 * 服务须从仓库根目录启动（python3 -m http.server 8124），测试真实仓库内容，不用夹具。
 * C2-B-5 重写：旧版针对 /tmp/cta-e2e-site 夹具快照（已不存在），且等待首页 .topbar 可见——
 * 沉浸式首页按设计隐藏顶栏（body.home-hero .topbar{display:none}，main.css:354），旧断言失效。
 * 浏览器配置修复：旧版默认 /opt/meta-chromium/chrome 在本沙箱无法启动——二进制直接运行即报
 * "Hatch WebGL domain policy is required for browser startup"（chrome_main_delegate.cc:1283），
 * 三组启动参数（默认、--disable-features=LocalNetworkAccessChecks、--disable-features=BlockInsecurePrivateNetworkRequests）
 * 均在 launch 阶段失败，与导航无关。本版默认用 Playwright 自带 Chromium（chromium-1248），实测可启动并加载本站；
 * CTA_CHROME 可覆盖浏览器路径；若启动仍失败，脚本打印环境受阻证据并以 exit 2 退出（与断言失败的 exit 1 区分），
 * 不把环境问题冒充为产品问题，等价 Firefox 验收见 smoke-http.mjs。
 * 旧版夹具专属断言已删除：天气降级（天气已按配置关闭，weatherEnabled:false）、破图降级（夹具删图验证，不属产品行为）。
 * 环境变量：SMOKE_BASE（默认 http://127.0.0.1:8124）、CTA_CHROME（覆盖 Chromium 路径）。
 */
import { chromium } from 'playwright-core';

const BASE = process.env.SMOKE_BASE || 'http://127.0.0.1:8124';
const results = [];
function check(name, ok, extra = '') {
  results.push(ok);
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''));
}

let browser;
try {
  const launchOpts = { args: ['--no-sandbox', '--no-proxy-server'] };
  if (process.env.CTA_CHROME) launchOpts.executablePath = process.env.CTA_CHROME;
  browser = await chromium.launch(launchOpts);
} catch (e) {
  console.log('SMOKE ENV BLOCKED: Chromium 无法启动（环境受阻，非产品问题）。' + String(e).split('\n')[0].slice(0, 200));
  console.log('证据：/opt/meta-chromium/chrome 直接运行报 "Hatch WebGL domain policy is required for browser startup"；'
    + 'Playwright 自带 Chromium（chromium-1248）为默认路径，等价 Firefox 验收见 smoke-http.mjs。');
  process.exit(2);
}
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: true });
const page = await ctx.newPage();
const pageErrors = [];
page.on('pageerror', e => pageErrors.push(String(e)));

/* —— 首页：唯一 H1、定位文案、轮播、顶栏按设计隐藏 —— */
await page.goto(BASE + '/#/', { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForSelector('[data-carousel]', { timeout: 15000 });
const h1s = await page.locator('h1').allTextContents();
check('首页有且仅有一个 H1', h1s.length === 1, 'h1=' + JSON.stringify(h1s));
check('H1 为中国旅行图鉴', h1s[0] === '中国旅行图鉴', h1s[0] || '');
const homeText = await page.textContent('#app');
check('首页有产品定位文案', homeText.includes('发现中国值得探索的目的地'), homeText.slice(0, 80));
check('首页轮播有 5 张幻灯片', (await page.locator('.car-slide').count()) === 5, 'slides=' + await page.locator('.car-slide').count());
check('首页轮播有控制按钮与指示圆点', (await page.locator('.car-ctl button').count()) >= 3 && (await page.locator('.car-dot').count()) === 5, '');
check('首页顶栏按设计隐藏（沉浸式首页）', await page.evaluate(() => getComputedStyle(document.querySelector('.topbar')).display === 'none'), '');
check('首页精选目的地渲染', (await page.locator('.feat-main, .feat-card').count()) >= 3, 'feat=' + await page.locator('.feat-main, .feat-card').count());

/* —— 发现页：列表与筛选 —— */
await page.goto(BASE + '/#/discover', { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForSelector('#discover-results .dest-card', { timeout: 15000 });
check('发现页渲染全部 42 个目的地', (await page.textContent('#discover-results')).includes('共 42 个目的地'), (await page.textContent('#discover-results')).slice(0, 40));
await page.fill('#f-keyword', '不存在的地名xyz');
await page.click('#discover-form button[type="submit"]');
await page.waitForTimeout(200);
check('关键词无匹配显示空状态', (await page.textContent('#discover-results')).includes('没有符合条件的目的地'));
await page.fill('#f-keyword', '张家界');
await page.click('#discover-form button[type="submit"]');
await page.waitForTimeout(200);
check('关键词命中恢复 1 条', (await page.textContent('#discover-results')).includes('共 1 个目的地'));
await page.fill('#f-keyword', '');
await page.selectOption('#f-province', '四川省');
await page.click('#discover-form button[type="submit"]');
await page.waitForTimeout(200);
check('省份筛选四川省有结果且含九寨沟', (await page.textContent('#discover-results')).includes('九寨沟'), (await page.textContent('#discover-results')).slice(0, 60));

/* —— 详情页：标题与三层推荐（含空状态说明） —— */
await page.goto(BASE + '/#/dest/west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForSelector('article.detail h1', { timeout: 15000 });
check('详情页标题正确', (await page.textContent('article.detail h1')).includes('杭州西湖'));
await page.waitForSelector('#rec-section:not([hidden])', { timeout: 8000 });
check('详情页推荐区显示', (await page.locator('#rec-section .rec-module').count()) === 3, 'modules=' + await page.locator('#rec-section .rec-module').count());
await page.goto(BASE + '/#/dest/yalong-bay', { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForSelector('article.detail h1', { timeout: 15000 });
await page.waitForTimeout(500);
check('亚龙湾 M1 空层显示说明而非隐藏', (await page.locator('[data-rec-nearby] .rec-empty').count()) === 1 && (await page.locator('[data-rec-nearby] .dest-card').count()) === 0, await page.locator('[data-rec-nearby] .rec-empty').textContent().catch(() => ''));

/* —— 收藏页与版权页 —— */
await page.goto(BASE + '/#/favorites', { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForSelector('#fav-body', { timeout: 15000 });
check('收藏页可访问', (await page.textContent('#app')).includes('我的收藏'));
await page.goto(BASE + '/#/credits', { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForTimeout(400);
check('版权页可访问且非未找到页', !(await page.textContent('#app')).includes('页面未找到') && (await page.textContent('#app')).length > 50, '');

/* —— 规划器：生成 3 天草案 —— */
await page.goto(BASE + '/#/planner', { waitUntil: 'networkidle', timeout: 30000 });
await page.waitForSelector('#plan-form', { timeout: 15000 });
const start = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
await page.fill('#p-date', start);
await page.fill('#p-days', '3');
await page.selectOption('#p-theme', 'nature');
await page.click('#plan-form button[type="submit"]');
await page.waitForTimeout(500);
const planText = await page.textContent('#plan-result');
check('规划生成 3 天草案', planText.includes('行程草案（3 天'), planText.slice(0, 60));

/* —— 静态资源均 200 —— */
const resOk = await page.evaluate(async () => {
  const urls = ['assets/js/config.js', 'assets/css/main.css', 'sw.js', 'data/destinations-index.json', 'data/themes.json'];
  const out = [];
  for (const u of urls) {
    try { const r = await fetch(u); out.push(u + ':' + r.status); } catch (e) { out.push(u + ':ERR'); }
  }
  return out;
});
check('核心静态资源均可访问', resOk.every(s => s.endsWith(':200')), resOk.join(', '));

/* —— 移动端 375px 无横向溢出 —— */
const mob = await browser.newContext({ viewport: { width: 375, height: 700 }, ignoreHTTPSErrors: true });
const mp = await mob.newPage();
mp.on('pageerror', e => pageErrors.push('mobile: ' + String(e)));
for (const hash of ['#/', '#/discover', '#/dest/west-lake-hangzhou', '#/planner', '#/favorites']) {
  await mp.goto(BASE + '/' + hash, { waitUntil: 'networkidle', timeout: 30000 });
  await mp.waitForTimeout(400);
  const sw = await mp.evaluate(() => document.documentElement.scrollWidth);
  check('移动端 375px 无横向溢出 ' + hash, sw <= 376, 'scrollWidth=' + sw);
}

check('全程无未捕获页面错误', pageErrors.length === 0, pageErrors.join('; ').slice(0, 300));
await browser.close();
const failed = results.filter(r => !r).length;
console.log(`SMOKE SUMMARY: ${results.length - failed}/${results.length} passed (chromium)`);
process.exit(failed ? 1 : 0);
