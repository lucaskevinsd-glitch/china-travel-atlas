// B7 下午阶段验收（2026-11-20，任务 D/E/F/G）：真实 Chromium + 真实 HTTP。
// 用法：先从仓库根目录启动 python3 -m http.server 8135，再 node tests/e2e/b7-afternoon.mjs
// 覆盖：D 加入规划链路（单/多目的地 pinned、主题·季节冲突提示、无效 ID、超量阻止、返回详情页）、
// E 关联推荐（三层复用、无重复/无自己/无死链、空状态说明、卡片跳转）、
// F 移动端（320/390/768/1440：溢出、标题换行、按钮尺寸、画廊切换、Toast 与底栏不重叠、页内导航落点）、
// G 视觉统一（首页/发现页/详情页背景、按钮、卡片圆角、模块标题字号一致）。
import { createRequire } from 'node:module';
const require = createRequire('/home/hatch/workspace/china-travel-atlas/tests/e2e/package.json');
const { chromium } = require('playwright-core');

const BASE = process.env.CTA_BASE || 'http://127.0.0.1:8135';
const OUT = '/home/hatch/workspace/cta_audit/b7/shots/';
const results = [];
function check(name, ok, extra = '') { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await chromium.launch();

/* ---------- 任务 D：规划链路 ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  // D1：详情页点「加入规划」→ 规划器识别 pinned
  await page.goto(BASE + '/#/dest/forbidden-city', { waitUntil: 'load' });
  await page.waitForSelector('article.detail h1');
  await page.click('.detail-actions .btn');
  await page.waitForSelector('#plan-form');
  check('D1 加入规划进入规划器且 URL 含 dest=forbidden-city', page.url().includes('#/planner?dest=forbidden-city'), page.url());
  const note1 = await page.textContent('#pin-note');
  check('D1 规划器横幅识别故宫为指定目的地', /已指定目的地/.test(note1 || '') && /故宫/.test(note1 || ''), (note1 || '').replace(/\s+/g, ' ').slice(0, 120));
  const pinList1 = await page.textContent('#pin-list');
  check('D1 指定列表含故宫、计数 1 个', /故宫/.test(pinList1 || '') && /已指定 1 个目的地/.test(await page.textContent('#pin-count') || ''), (pinList1 || '').replace(/\s+/g, ' ').slice(0, 80));
  // D1b：生成草案，首日即为故宫
  await page.click('#plan-form button[type="submit"]');
  await page.waitForSelector('#plan-list', { timeout: 8000 });
  const day1 = await page.textContent('#plan-list .plan-day');
  check('D1b 生成草案首日为故宫', /故宫/.test(day1 || ''), (day1 || '').replace(/\s+/g, ' ').slice(0, 80));
  // D6：从规划器 pin 名称链接返回详情页
  await page.click('#pin-note a[href="#/dest/forbidden-city"]');
  await page.waitForSelector('article.detail h1');
  check('D6 规划器指定链接返回故宫详情页', (await page.textContent('article.detail h1')).includes('故宫'));
  await page.screenshot({ path: OUT + 'afternoon-detail-forbidden-city-1440.png', fullPage: true });
  await ctx.close();
}
{
  // D2：多目的地逗号分隔，顺序保留，生成时按序排前两日
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(BASE + '/#/planner?dest=forbidden-city,west-lake-hangzhou', { waitUntil: 'load' });
  await page.waitForSelector('#plan-form');
  const note2 = await page.textContent('#pin-note');
  check('D2 多目的地横幅列出故宫与杭州西湖', /已指定 2 个目的地/.test(note2 || '') && /故宫/.test(note2 || '') && /杭州西湖/.test(note2 || ''), (note2 || '').replace(/\s+/g, ' ').slice(0, 140));
  const order2 = await page.evaluate(() => [...document.querySelectorAll('#pin-list .pin-name')].map(a => a.textContent));
  check('D2 指定顺序与 URL 一致（故宫博物院在前）', order2[0] === '故宫博物院' && order2[1] === '杭州西湖', JSON.stringify(order2));
  await page.click('#plan-form button[type="submit"]');
  await page.waitForSelector('#plan-list', { timeout: 8000 });
  const days2 = await page.evaluate(() => [...document.querySelectorAll('#plan-list .plan-name')].map(a => a.textContent));
  // 按设计：pinned 各占至多 suggestedDays.max 天（故宫 max=1，西湖 max=2），故 3 天行程为 [故宫， 西湖， 西湖]
  check('D2 生成草案前两日按指定顺序，西湖占满建议 2 天', days2[0] === '故宫博物院' && days2[1] === '杭州西湖' && days2[2] === '杭州西湖', JSON.stringify(days2));
  // D8：重复 ID 去重
  await page.goto(BASE + '/#/planner?dest=forbidden-city,forbidden-city', { waitUntil: 'load' });
  await page.waitForSelector('#plan-form');
  const cnt8 = await page.textContent('#pin-count');
  check('D8 重复 ID 去重为 1 个指定', /已指定 1 个目的地/.test(cnt8 || ''), (cnt8 || '').trim());
  await ctx.close();
}
{
  // D3：主题/季节冲突提示（故宫：historic/family；春/秋。选 coastal 主题 + 冬季 → 两项冲突）
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(BASE + '/#/planner?dest=forbidden-city', { waitUntil: 'load' });
  await page.waitForSelector('#plan-form');
  await page.selectOption('#p-theme', 'coastal');
  await page.selectOption('#p-season', 'winter');
  await sleep(300);
  const note3 = await page.textContent('#pin-note');
  check('D3 主题冲突提示（故宫不符合 coastal 主题）', /不符合.*主题/.test(note3 || ''), (note3 || '').replace(/\s+/g, ' ').slice(0, 160));
  check('D3 季节冲突提示（故宫不符合冬季）', /不符合.*冬季/.test(note3 || ''), (note3 || '').replace(/\s+/g, ' ').slice(0, 160));
  check('D3 冲突时仍说明优先安排在首日（不静默取消）', /仍会优先安排在首日/.test(note3 || ''), (note3 || '').replace(/\s+/g, ' ').slice(0, 160));
  // 取消指定后横幅恢复
  await page.click('#pin-note [data-act="clear-pin"]');
  await sleep(300);
  const note3b = await page.textContent('#pin-note');
  check('D3 取消指定后横幅清空', (note3b || '').trim() === '', JSON.stringify((note3b || '').trim()));
  await ctx.close();
}
{
  // D4：无效 ID 不静默回退；D7：指定超量阻止生成
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(BASE + '/#/planner?dest=no-such-dest', { waitUntil: 'load' });
  await page.waitForSelector('#plan-form');
  const note4 = await page.textContent('#pin-note');
  check('D4 无效 ID 显示错误说明（不静默忽略）', /不存在或尚未发布/.test(note4 || '') && /no-such-dest/.test(note4 || ''), (note4 || '').replace(/\s+/g, ' ').slice(0, 140));
  await page.click('#plan-form button[type="submit"]');
  await sleep(500);
  const res4 = await page.textContent('#plan-result');
  check('D4 无效指定时阻止生成默认行程', !/行程草案/.test(res4 || '') && /无法按指定生成行程/.test(res4 || ''), (res4 || '').replace(/\s+/g, ' ').slice(0, 120));
  await page.click('#plan-result [data-act="clear-invalid"]');
  await sleep(300);
  await page.click('#plan-form button[type="submit"]');
  await page.waitForSelector('#plan-list', { timeout: 8000 });
  check('D4 清除无效指定后可正常生成', true);
  // D7：3 个指定、1 天 → 阻止
  await page.goto(BASE + '/#/planner?dest=forbidden-city,yalong-bay,west-lake-hangzhou', { waitUntil: 'load' });
  await page.waitForSelector('#plan-form');
  await page.fill('#p-days', '1');
  await page.click('#plan-form button[type="submit"]');
  await sleep(500);
  const res7 = await page.textContent('#plan-result');
  check('D7 指定 3 个、行程 1 天时阻止生成并提示', /超过所选 1 天行程/.test(res7 || ''), (res7 || '').replace(/\s+/g, ' ').slice(0, 120));
  await ctx.close();
}

/* ---------- 任务 E：关联推荐 ---------- */
for (const d of [
  { id: 'forbidden-city', name: '故宫', expectEmpty: ['extended'] }, // 真实索引 42 条：附近 2、相似 3、延伸 0
  { id: 'yalong-bay', name: '亚龙湾', expectEmpty: ['nearby', 'extended'] }, // 附近 0、相似 2、延伸 0
  { id: 'west-lake-hangzhou', name: '杭州西湖', expectEmpty: [] },
]) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(BASE + '/#/dest/' + d.id, { waitUntil: 'load' });
  await page.waitForSelector('article.detail h1');
  await page.waitForSelector('#rec-section:not([hidden])', { timeout: 10000 });
  await sleep(500);
  const tag = `[E ${d.id}]`;
  const recState = await page.evaluate(() => {
    const mods = [...document.querySelectorAll('#rec-section .rec-module')].map(m => ({
      key: m.getAttribute('data-rec-nearby') !== null ? 'nearby' : m.getAttribute('data-rec-similar') !== null ? 'similar' : 'extended',
      hidden: m.hidden,
      cards: [...m.querySelectorAll('.card-grid .card, .card-grid a')].map(a => a.getAttribute('href') || ''),
      empty: !!m.querySelector('.rec-empty'),
      h4: (m.querySelector('h4') || {}).textContent || '',
      intro: !!m.querySelector('.rec-intro'),
    }));
    return mods;
  });
  check(tag + ' 三层模块均显示（空层以说明呈现，不静默隐藏）', recState.length === 3 && recState.every(m => !m.hidden), JSON.stringify(recState.map(m => m.key + ':' + (m.hidden ? 'hidden' : 'show'))));
  check(tag + ' 每层有清晰标题与说明文字', recState.every(m => m.h4.length > 0 && m.intro), JSON.stringify(recState.map(m => m.h4)));
  for (const key of d.expectEmpty) {
    const m = recState.find(x => x.key === key);
    check(tag + ' ' + key + ' 层为空时给出替代说明（不凑数）', !!(m && m.empty && m.cards.length === 0), JSON.stringify(m));
  }
  const allHrefs = recState.flatMap(m => m.cards);
  const ids = allHrefs.map(h => (h.match(/#\/dest\/(.+)$/) || [])[1]).filter(Boolean);
  check(tag + ' 推荐卡片无重复、无当前目的地', new Set(ids).size === ids.length && !ids.includes(d.id), JSON.stringify(ids));
  check(tag + ' 每层卡片 ≤4 张', recState.every(m => m.cards.length <= 4), JSON.stringify(recState.map(m => m.key + ':' + m.cards.length)));
  check(tag + ' 推荐卡片均有理由说明', await page.evaluate(() => [...document.querySelectorAll('#rec-section .rec-note')].length) === allHrefs.length, 'rec-note=' + await page.evaluate(() => [...document.querySelectorAll('#rec-section .rec-note')].length) + ' cards=' + allHrefs.length);
  // E：点击第一张推荐卡片 → 跳转到对应详情页（须等旧 h1 被新渲染替换，避免 waitForSelector 立即命中旧节点）
  if (ids.length) {
    const firstHref = allHrefs[0];
    const targetId = ids[0];
    const oldH1 = await page.textContent('article.detail h1');
    await page.click('#rec-section .card-grid a');
    await page.waitForFunction((old) => document.querySelector('article.detail h1')?.textContent !== old, oldH1, { timeout: 8000 });
    const h1 = await page.textContent('article.detail h1');
    const targetName = await page.evaluate(async (id) => {
      const idx = await (await fetch('data/destinations-index.json')).json();
      return (idx.find(x => x.id === id) || {}).name || '';
    }, targetId);
    check(tag + ' 点击推荐卡片跳转到对应详情页', page.url().includes('#/dest/' + targetId) && h1.trim() === targetName, 'url=' + page.url() + ' h1=' + h1 + ' expect=' + targetName);
  }
  check(tag + ' 全程无未捕获页面错误', errs.length === 0, errs.join('; ').slice(0, 200));
  await ctx.close();
}

/* ---------- 任务 F：移动端 ---------- */
for (const v of [
  { name: '320', viewport: { width: 320, height: 700 }, mobile: true },
  { name: '390', viewport: { width: 390, height: 844 }, mobile: true },
  { name: '768', viewport: { width: 768, height: 1024 }, mobile: false },
  { name: '1440', viewport: { width: 1440, height: 900 }, mobile: false },
]) {
  const ctx = await browser.newContext({ viewport: v.viewport, deviceScaleFactor: v.mobile ? 2 : 1, isMobile: v.mobile });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(BASE + '/#/dest/forbidden-city', { waitUntil: 'load' });
  await page.waitForSelector('article.detail h1');
  await sleep(2000);
  const tag = `[F ${v.name}]`;
  const m = await page.evaluate(() => {
    const h1 = document.querySelector('article.detail h1').getBoundingClientRect();
    const btn = document.querySelector('.detail-actions .btn').getBoundingClientRect();
    const fav = document.querySelector('.detail-actions [data-fav]').getBoundingClientRect();
    const prev = document.querySelector('.gallery-prev').getBoundingClientRect();
    const next = document.querySelector('.gallery-next').getBoundingClientRect();
    const thumbs = [...document.querySelectorAll('.gallery-thumbs [data-thumb]')].map(b => b.getBoundingClientRect().width);
    const cards = [...document.querySelectorAll('#rec-section .dest-card')].map(c => c.getBoundingClientRect().right);
    const vw = document.documentElement.clientWidth;
    return {
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      h1Right: Math.round(h1.right), vw, btnH: Math.round(btn.height), btnW: Math.round(btn.width),
      favH: Math.round(fav.height), prevW: Math.round(prev.width), prevH: Math.round(prev.height),
      nextW: Math.round(next.width), thumbMinW: Math.round(Math.min(...thumbs)),
      cardMaxRight: Math.round(Math.max(0, ...cards)),
    };
  });
  check(tag + ' 无横向溢出', m.overflow <= 0, 'overflow=' + m.overflow);
  check(tag + ' 标题不超出视口（换行正常）', m.h1Right <= m.vw, 'h1Right=' + m.h1Right + ' vw=' + m.vw);
  check(tag + ' 加入规划按钮高 ≥44px', m.btnH >= 44, 'btnH=' + m.btnH);
  check(tag + ' 收藏按钮高 ≥44px', m.favH >= 44, 'favH=' + m.favH);
  check(tag + ' 画廊切换按钮 ≥44px', m.prevW >= 44 && m.prevH >= 44 && m.nextW >= 44, 'prev=' + m.prevW + 'x' + m.prevH);
  check(tag + ' 关联卡片不超出视口', m.cardMaxRight <= m.vw, 'cardMaxRight=' + m.cardMaxRight + ' vw=' + m.vw);
  if (v.mobile) {
    // Toast 与底栏不重叠
    await page.click('.detail-actions [data-fav]');
    await page.waitForSelector('.toast.show', { timeout: 5000 });
    const ov = await page.evaluate(() => {
      const t = document.querySelector('.toast').getBoundingClientRect();
      const tabs = document.querySelector('.bottom-tabs').getBoundingClientRect();
      return { toastBottom: Math.round(t.bottom), tabsTop: Math.round(tabs.top), overlap: t.bottom > tabs.top };
    });
    check(tag + ' 收藏 Toast 不遮挡底部导航栏', !ov.overlap, JSON.stringify(ov));
    await page.click('.detail-actions [data-fav]'); // 取消收藏，恢复状态
    // 页内导航落点不被吸顶导航遮挡
    await page.click('[data-scroll-to="sec-transport"]');
    await sleep(700);
    const nav = await page.evaluate(() => {
      const sec = document.getElementById('sec-transport').getBoundingClientRect();
      const bar = document.querySelector('.detail-nav').getBoundingClientRect();
      return { secTop: Math.round(sec.top), navBottom: Math.round(bar.bottom) };
    });
    check(tag + ' 页内导航落点不被吸顶导航遮挡', nav.secTop >= nav.navBottom - 2, JSON.stringify(nav));
    // 灯箱按钮尺寸
    await page.click('[data-zoom]');
    await sleep(400);
    const lb = await page.evaluate(() => {
      const c = document.querySelector('.lb-close').getBoundingClientRect();
      const p = document.querySelector('.lb-prev').getBoundingClientRect();
      return { closeW: Math.round(c.width), closeH: Math.round(c.height), prevW: Math.round(p.width) };
    });
    check(tag + ' 灯箱关闭按钮可点击（≥36px）', lb.closeW >= 36 && lb.closeH >= 36, JSON.stringify(lb));
    await page.keyboard.press('Escape');
    await sleep(300);
  }
  check(tag + ' 全程无未捕获页面错误', errs.length === 0, errs.join('; ').slice(0, 200));
  await page.screenshot({ path: OUT + 'afternoon-detail-forbidden-city-' + v.name + '.png', fullPage: false });
  console.log('shot afternoon-detail-forbidden-city-' + v.name);
  await ctx.close();
}

/* ---------- 任务 G：视觉统一 ---------- */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  async function stylesOf(hash, sel) {
    await page.goto(BASE + '/#' + hash, { waitUntil: 'load' });
    await sleep(1500);
    return page.evaluate((s) => {
      const cs = getComputedStyle(document.documentElement);
      const el = s ? document.querySelector(s) : null;
      const ecs = el ? getComputedStyle(el) : null;
      return {
        bodyBg: getComputedStyle(document.body).backgroundColor,
        brand: cs.getPropertyValue('--brand').trim(),
        bg: cs.getPropertyValue('--bg').trim(),
        surface: cs.getPropertyValue('--surface').trim(),
        inkSoft: cs.getPropertyValue('--ink-soft').trim(),
        btnBg: (() => { const b = document.querySelector('.detail-actions .btn'); return b ? getComputedStyle(b).backgroundColor : null; })(),
        selFont: ecs ? ecs.fontSize : null,
        selRadius: ecs ? ecs.borderRadius : null,
        cardCount: document.querySelectorAll(s).length,
      };
    }, sel);
  }
  const home = await stylesOf('/', '.feat-card'); // B1 轮播改版后首页用 .feat-card/.theme-card，不再渲染 .dest-card
  const disc = await stylesOf('/discover', '.dest-card');
  const det = await stylesOf('/dest/forbidden-city', '#rec-section .dest-card');
  check('G 三页 body 背景一致', home.bodyBg === disc.bodyBg && disc.bodyBg === det.bodyBg, [home.bodyBg, disc.bodyBg, det.bodyBg].join(' / '));
  check('G 三页设计变量一致（--brand/--bg/--surface/--ink-soft，无页面级覆盖）', home.brand === disc.brand && disc.brand === det.brand && home.bg === det.bg && home.surface === det.surface && home.inkSoft === det.inkSoft, ['brand=' + home.brand + '/' + det.brand, 'bg=' + home.bg, 'surface=' + home.surface, 'inkSoft=' + home.inkSoft].join(' '));
  check('G 详情主按钮底色即品牌绿 --brand', det.btnBg === 'rgb(31, 92, 77)', 'btnBg=' + det.btnBg + ' brand=' + det.brand);
  check('G 三页卡片均存在且圆角一致（10px）', home.cardCount > 0 && disc.cardCount > 0 && det.cardCount > 0 && home.selRadius === '10px' && disc.selRadius === '10px' && det.selRadius === '10px', ['home=' + home.cardCount + '/' + home.selRadius, 'disc=' + disc.cardCount + '/' + disc.selRadius, 'det=' + det.cardCount + '/' + det.selRadius].join(' '));
  const detH3 = await page.evaluate(() => { const h = document.querySelector('.info-sec h3'); return h ? getComputedStyle(h).fontSize : null; });
  check('G 详情模块标题 30px（B6 模块标题语言）', detH3 === '30px', 'h3=' + detH3);
  await page.goto(BASE + '/#/discover', { waitUntil: 'load' });
  await sleep(1500);
  await page.screenshot({ path: OUT + 'afternoon-discover-1440.png', fullPage: false });
  await page.goto(BASE + '/#/', { waitUntil: 'load' });
  await sleep(1500);
  await page.screenshot({ path: OUT + 'afternoon-home-1440.png', fullPage: false });
  console.log('shot afternoon-discover-1440 / afternoon-home-1440');
  await ctx.close();
}

await browser.close();
const failed = results.filter(r => !r).length;
console.log(`B7-AFTERNOON SUMMARY: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
