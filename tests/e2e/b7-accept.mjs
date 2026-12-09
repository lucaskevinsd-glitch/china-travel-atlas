// B7 详情页体验升级验收（2026-11-20 上午，任务 A/B/C）：真实 Chromium + 真实 HTTP。
// 用法：先从仓库根目录启动 python3 -m http.server 8135，再 node tests/e2e/b7-accept.mjs
// 覆盖：首屏重组顺序与操作入口、信息分节与 seasonNotes 条件渲染、画廊按需加载全图（修 C3-4/C3-5 遗留约 380KB）、
// 灯箱键盘与触控滑动、收藏复用、加入规划链路、两视口无横向溢出与零页面错误；并产出 after-* 修改后截图（与 before-* 同视口、同方法）。
import { createRequire } from 'node:module';
const require = createRequire('/home/hatch/workspace/china-travel-atlas/tests/e2e/package.json');
const { chromium } = require('playwright-core');

const BASE = process.env.CTA_BASE || 'http://127.0.0.1:8135';
const OUT = '/home/hatch/workspace/cta_audit/b7/shots/';
const DESTS = [
  { id: 'forbidden-city', name: '故宫', seasonNotes: false },
  { id: 'yalong-bay', name: '亚龙湾', seasonNotes: false },
  { id: 'west-lake-hangzhou', name: '杭州西湖', seasonNotes: true },
];
const VIEWPORTS = [
  { name: '1440', viewport: { width: 1440, height: 900 }, mobile: false },
  { name: '390', viewport: { width: 390, height: 844 }, mobile: true },
];
const results = [];
function check(name, ok, extra = '') { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); }

const browser = await chromium.launch();
for (const d of DESTS) {
  for (const v of VIEWPORTS) {
    const tag = `[${d.id} ${v.name}]`;
    const ctx = await browser.newContext({ viewport: v.viewport, deviceScaleFactor: v.mobile ? 2 : 1, isMobile: v.mobile });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.goto(BASE + '/#/dest/' + d.id, { waitUntil: 'load', timeout: 30000 });
    await page.waitForSelector('article.detail h1', { timeout: 15000 });
    await page.waitForTimeout(2500);
    check(tag + ' 标题正确', (await page.textContent('article.detail h1')).includes(d.name));
    // A：首屏顺序——画廊 → 眉题/标题 → 导语 → 操作入口 → 主题标签 → 规格条
    const order = await page.evaluate(() => {
      const a = document.querySelector('.gallery');
      const h = document.querySelector('article.detail h1');
      const act = document.querySelector('.detail-actions');
      const chips = document.querySelector('.detail-head .chip-row');
      const facts = document.querySelector('.fact-strip');
      if (!a || !h || !act || !chips || !facts) return 'missing';
      const pos = el => el.getBoundingClientRect().top + window.scrollY;
      return [pos(a) < pos(h), pos(h) < pos(act), pos(act) < pos(chips), pos(chips) < pos(facts)].join(',');
    });
    check(tag + ' 首屏顺序：画廊<标题<操作<标签<规格条', order === 'true,true,true,true', order);
    const actions = await page.evaluate(() => {
      const btns = [...document.querySelectorAll('.detail-actions .btn')].map(b => b.getAttribute('href') || '');
      const fav = document.querySelector('.detail-actions [data-fav]');
      return { planner: btns[0] || '', fav: !!fav, favFirst: document.querySelector('.detail-actions').firstElementChild.classList.contains('btn') };
    });
    check(tag + ' 加入规划为主按钮且在收藏之前', actions.planner === '#/planner?dest=' + d.id && actions.fav && actions.favFirst, JSON.stringify(actions));
    // B：信息分节与条件渲染
    const secs = await page.evaluate(() => ['sec-highlights', 'sec-activities', 'sec-season', 'sec-plan', 'sec-transport'].map(id => !!document.getElementById(id)).join(','));
    check(tag + ' 五节齐全（特色/活动/季节/游玩/交通）', secs === 'true,true,true,true,true', secs);
    const seasonNote = await page.locator('#sec-season .info-note').count();
    check(tag + ' 季节说明仅有数据时渲染', seasonNote === (d.seasonNotes ? 1 : 0), 'info-note=' + seasonNote);
    const seasonChips = await page.locator('#sec-season .chip').count();
    check(tag + ' 最佳季节芯片来自 bestSeasons', seasonChips >= 2, 'chips=' + seasonChips);
    const planText = await page.textContent('#sec-plan');
    check(tag + ' 建议游玩仅天数、无季节说明串位', planText.includes('天') && !planText.includes('春季') && !planText.includes('秋季'), (planText || '').trim().slice(0, 40));
    const facts = await page.textContent('.fact-strip');
    check(tag + ' 规格条保留适游季节与建议游玩', /适游季节/.test(facts || '') && /建议游玩/.test(facts || ''), (facts || '').replace(/\s+/g, ' ').slice(0, 60));
    // C：画廊按需加载——初始第 3 张仍为缩略图、全图未请求；点下一张后换入全图
    const gal0 = await page.evaluate(() => {
      const imgs = [...document.querySelectorAll('.slide-img')];
      const fullReq = performance.getEntriesByType('resource').filter(e => e.name.includes('/full/' + document.querySelector('.slide-img').src.split('/').pop().split('-')[0])).map(e => e.name.split('/').pop());
      const third = imgs[2];
      return { n: imgs.length, thirdSrc: third ? third.getAttribute('src') : '', thirdHasFull: third ? third.hasAttribute('data-full-src') : false, fullReq: fullReq.join(',') };
    });
    check(tag + ' 初始第 3 张为缩略图占位、全图未加载', gal0.n === 3 && gal0.thirdSrc.includes('/thumb/') && gal0.thirdHasFull && !gal0.fullReq.includes('-3.webp'), JSON.stringify(gal0));
    await page.click('.gallery-next');
    await page.waitForTimeout(900);
    const gal1 = await page.evaluate(() => {
      const imgs = [...document.querySelectorAll('.slide-img')];
      return { count: (document.querySelector('[data-count]') || {}).textContent, thirdSrc: imgs[2].getAttribute('src') || '', thirdHasSrcset: imgs[2].hasAttribute('srcset') };
    });
    check(tag + ' 下一张后计数 2 / 3 且第 3 张已换入全图', gal1.count.trim() === '2 / 3' && gal1.thirdSrc.includes('/full/') && gal1.thirdHasSrcset, JSON.stringify(gal1));
    // 灯箱：放大 → 键盘下一张 → 触控左滑 → Esc 关闭
    await page.click('[data-zoom]');
    await page.waitForTimeout(400);
    const lb1 = await page.evaluate(() => { const lb = document.querySelector('.lightbox'); return { open: !lb.hidden, count: (lb.querySelector('.lb-count') || {}).textContent }; });
    check(tag + ' 灯箱打开、计数 2 / 3（跟随当前张）', lb1.open && lb1.count.trim() === '2 / 3', JSON.stringify(lb1));
    await page.keyboard.press('ArrowRight');
    await page.waitForTimeout(400);
    check(tag + ' 灯箱方向键下一张 3 / 3', (await page.textContent('.lb-count')).trim() === '3 / 3');
    // 灯箱触控滑动：此时在最后一张（3 / 3），右滑（dx>0）回上一张；左滑为下一张（首张左滑已在画廊箭头覆盖）。
    await page.evaluate(() => {
      const lb = document.querySelector('.lightbox');
      const e1 = new Event('touchstart', { bubbles: true, cancelable: true });
      e1.changedTouches = [{ clientX: 100, clientY: 400 }];
      lb.dispatchEvent(e1);
      const e2 = new Event('touchend', { bubbles: true, cancelable: true });
      e2.changedTouches = [{ clientX: 300, clientY: 400 }];
      lb.dispatchEvent(e2);
    });
    await page.waitForTimeout(400);
    check(tag + ' 灯箱右滑回上一张 2 / 3', (await page.textContent('.lb-count')).trim() === '2 / 3');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    check(tag + ' 灯箱 Esc 关闭', await page.evaluate(() => document.querySelector('.lightbox').hidden));
    // 收藏复用 + 加入规划链路 + 页内导航
    await page.click('.detail-actions [data-fav]');
    await page.waitForSelector('.toast.show', { timeout: 5000 });
    check(tag + ' 收藏 Toast 出现', /已收藏/.test((await page.textContent('.toast')) || ''));
    await page.click('.detail-actions [data-fav]');
    await page.waitForFunction(() => document.querySelector('.toast.show')?.textContent?.includes('已取消收藏'), { timeout: 5000 });
    check(tag + ' 取消收藏 Toast 正确', true);
    const hashBefore = await page.evaluate(() => location.hash);
    await page.click('[data-scroll-to="sec-season"]');
    await page.waitForTimeout(600);
    const navOk = await page.evaluate(() => ({ hash: location.hash, y: window.scrollY }));
    check(tag + ' 页内导航滚动且 hash 不变', navOk.hash === hashBefore && navOk.y > 100, JSON.stringify(navOk));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(tag + ' 无横向溢出', overflow <= 0, 'overflow=' + overflow);
    check(tag + ' 全程无未捕获页面错误', errs.length === 0, errs.join('; ').slice(0, 200));
    await page.click('.detail-actions .btn');
    await page.waitForSelector('#plan-form', { timeout: 8000 });
    check(tag + ' 加入规划进入规划器', (await page.evaluate(() => location.hash)).startsWith('#/planner?dest=' + d.id));
    // 修改后截图（与 before-* 同视口、同方法：load 后 2500ms、全页）
    await page.goto(BASE + '/#/dest/' + d.id, { waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: OUT + 'after-detail-' + d.id + '-' + v.name + '.png', fullPage: true });
    console.log('shot after-detail-' + d.id + '-' + v.name);
    await ctx.close();
  }
}
await browser.close();
const failed = results.filter(r => !r).length;
console.log(`B7 SUMMARY: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
