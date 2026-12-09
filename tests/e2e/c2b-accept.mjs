/* C2-B 全站体验与规划质量验收：H1/定位、推荐空状态、知道了持久化、路线合理性、单日编辑 + 1440/390 */
import { firefox } from 'playwright-core';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:8130/';
const SHOTS = '/home/hatch/workspace/cta_audit/shots/';
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const errors = [];
function check(name, ok, extra = '') { results.push(ok); console.log((ok ? 'OK ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); }

const browser = await firefox.launch();
async function newPage(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  return page;
}
const clearState = async (page) => {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await page.evaluate(() => {
    localStorage.clear();
    if (window.CTA && CTA.store && CTA.store._resetForTest) CTA.store._resetForTest();
  });
};
const dayIds = async (page) => page.evaluate(() => [...document.querySelectorAll('#plan-list li .plan-name')].map(el => (el.getAttribute('href') || '').replace('#/dest/', '')));
const dayNames = async (page) => page.evaluate(() => [...document.querySelectorAll('#plan-list li .plan-name')].map(el => el.textContent.trim()));
const planText = async (page) => page.evaluate(() => document.querySelector('#plan-result')?.textContent || '');
const hintCount = async (page) => page.locator('.geo-hint').count();
const overflowPx = async (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function genPlan(page, { theme = '', season = '', days = '3' } = {}) {
  await page.goto(BASE + '#/planner', { waitUntil: 'networkidle', timeout: 30000 });
  /* 同 hash 跳转不重建文档，表单与 pinned 状态会残留：强制刷新并显式复位两个下拉框，避免上一轮的主题/季节污染本轮。 */
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.fill('#p-date', '2026-11-16');
  await page.fill('#p-days', days);
  await page.selectOption('#p-theme', theme);
  await page.selectOption('#p-season', season);
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
}
async function recState(page, id) {
  await page.goto(BASE + '#/dest/' + id, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('article.detail h1', { timeout: 15000 });
  await page.waitForTimeout(600);
  return await page.evaluate(() => {
    const sec = document.querySelector('#rec-section');
    if (!sec || sec.hidden) return { shown: false };
    const mods = {};
    for (const [key, sel] of [['nearby', '[data-rec-nearby]'], ['similar', '[data-rec-similar]'], ['extended', '[data-rec-extended]']]) {
      const box = sec.querySelector(sel);
      if (!box || box.hidden) { mods[key] = { shown: false, cards: [], empty: '' }; continue; }
      mods[key] = {
        shown: true,
        cards: [...box.querySelectorAll('.dest-card')].map(c => c.querySelector('.card-link')?.getAttribute('href') || ''),
        empty: box.querySelector('.rec-empty')?.textContent?.trim() || '',
      };
    }
    return { shown: true, mods };
  });
}

/* ============ 1440 H1 与定位 ============ */
{
  const page = await newPage(1440, 900);
  await clearState(page);
  await page.goto(BASE + '#/', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('[data-carousel]', { timeout: 15000 });
  const h1s = await page.locator('h1').allTextContents();
  check('H1-1 首页有且仅有一个 H1', h1s.length === 1, 'h1=' + JSON.stringify(h1s));
  check('H1-2 H1 为中国旅行图鉴', h1s[0] === '中国旅行图鉴', h1s[0] || '');
  check('H1-3 定位文案可见', (await page.textContent('#app')).includes('发现中国值得探索的目的地，获取旅行灵感，比较目的地，规划自己的旅行路线。'));
  const boxes = await page.evaluate(() => {
    const r = el => { const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
    const h1 = document.querySelector('.home-h1');
    const cap = document.querySelector('.car-caption');
    const ctl = document.querySelector('.car-ctl');
    return { h1: r(h1), cap: cap ? r(cap) : null, ctl: ctl ? r(ctl) : null, h1Visible: getComputedStyle(h1).display !== 'none' && r(h1).height > 0 };
  });
  check('H1-4 H1 真实可见（非隐藏占位）', boxes.h1Visible, JSON.stringify(boxes.h1));
  check('H1-5 H1 不遮挡轮播标题与控制按钮', boxes.h1.bottom < boxes.cap.top && boxes.h1.bottom < boxes.ctl.top, JSON.stringify(boxes));
  /* C3-2.7：幻灯片已去掉覆盖性 aria-label（名称改由内容推导），改用 href 判断是否切到下一张 */
  const before = await page.evaluate(() => document.querySelector('.car-slide.on')?.getAttribute('href') || '');
  await page.click('[data-car-next]');
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => document.querySelector('.car-slide.on')?.getAttribute('href') || '');
  check('H1-6 轮播下一张仍可点击切换', before !== after, before + ' -> ' + after);
  await page.screenshot({ path: SHOTS + 'c2b-home-h1-1440.png' });
  check('H1-7 1440 无横向溢出', (await overflowPx(page)) === 0, 'overflow=' + await overflowPx(page));
  await page.context().close();
}

/* ============ 1440 推荐空状态 ============ */
{
  const page = await newPage(1440, 900);
  await clearState(page);
  let st = await recState(page, 'west-lake-hangzhou');
  check('R1 西湖 M1 有结果且首张为乌镇、无空说明', st.mods.nearby.cards.length > 0 && st.mods.nearby.cards[0].includes('wuzhen') && !st.mods.nearby.empty, JSON.stringify(st.mods.nearby));
  st = await recState(page, 'yalong-bay');
  check('R2 亚龙湾 M1 显示空层说明且 0 卡', st.mods.nearby.shown && st.mods.nearby.cards.length === 0 && st.mods.nearby.empty.includes('300 公里内'), st.mods.nearby.empty);
  check('R3 亚龙湾 M2 仍有 2 张（鼓浪屿/青岛），空说明未改真实推荐', st.mods.similar.cards.length === 2 && st.mods.similar.cards[0].includes('gulangyu'), st.mods.similar.cards.join(','));
  st = await recState(page, 'forbidden-city');
  check('R4 故宫 M3 显示空层说明且 0 卡', st.mods.extended.shown && st.mods.extended.cards.length === 0 && st.mods.extended.empty.includes('延伸探索'), st.mods.extended.empty);
  st = await recState(page, 'potala-palace');
  check('R5 布达拉宫 M1 与 M3 同时为空说明、M2 有结果（多层同时为空）', st.mods.nearby.empty.includes('300 公里内') && st.mods.extended.empty.includes('延伸探索') && st.mods.similar.cards.length > 0, 'M1=' + st.mods.nearby.empty + ' M3=' + st.mods.extended.empty + ' M2=' + st.mods.similar.cards.length);
  st = await recState(page, 'west-lake-hangzhou');
  const allHrefs = [...st.mods.nearby.cards, ...st.mods.similar.cards, ...st.mods.extended.cards];
  check('R6 西湖页三层无重复、不含自身', new Set(allHrefs).size === allHrefs.length && !allHrefs.some(h => h.includes('west-lake-hangzhou')), allHrefs.join(','));
  await page.screenshot({ path: SHOTS + 'c2b-rec-empty-1440.png' });
  await page.context().close();
}

/* ============ 1440 知道了持久化 ============ */
{
  const page = await newPage(1440, 900);
  await clearState(page);
  await genPlan(page, { season: 'winter', days: '3' });
  check('D1 冬季 3 天生成行程且有地理提示', (await dayIds(page)).length === 3 && (await hintCount(page)) >= 1, 'days=' + (await dayIds(page)).join(',') + ' hints=' + await hintCount(page));
  const beforeNames = await dayNames(page);
  await page.locator('[data-act="dismiss-geo"]').first().click();
  await page.waitForTimeout(500);
  check('D2 点知道了后提示消失、行程不变', (await hintCount(page)) === 0 && JSON.stringify(await dayNames(page)) === JSON.stringify(beforeNames), 'hints=' + await hintCount(page));
  const stored = await page.evaluate(() => localStorage.getItem('cta.geoDismissed.v1') || '');
  check('D3 关闭记录写入版本化键 cta.geoDismissed.v1', stored.length > 2 && stored.includes('canton-tower'), stored);
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(600);
  check('D4 刷新后提示仍消失（持久化）', (await hintCount(page)) === 0, 'hints=' + await hintCount(page));
  await page.goto(BASE + '#/discover', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(400);
  await page.goto(BASE + '#/planner', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(600);
  check('D5 跳转他页再返回，提示仍消失', (await hintCount(page)) === 0, 'hints=' + await hintCount(page));
  /* 不同路线不受旧关闭影响：指定鼓浪屿的海滨行程应有新警告提示 */
  await page.goto(BASE + '#/planner?dest=gulangyu', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.fill('#p-date', '2026-11-16');
  await page.fill('#p-days', '3');
  await page.selectOption('#p-theme', 'coastal');
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
  check('D6 不同路线的新提示不受旧关闭影响', (await hintCount(page)) >= 1, 'hints=' + await hintCount(page));
  /* 清除关闭记录后，冬季提示可重新出现 */
  await page.evaluate(() => localStorage.removeItem('cta.geoDismissed.v1'));
  await genPlan(page, { season: 'winter', days: '3' });
  check('D7 清除关闭记录后冬季提示重新出现', (await hintCount(page)) >= 1, 'hints=' + await hintCount(page));
  await page.context().close();
}

/* ============ 1440 路线合理性 ============ */
{
  const page = await newPage(1440, 900);
  await clearState(page);
  await genPlan(page, { theme: 'coastal', days: '3' });
  check('G1 海滨 3 天改为亚龙湾单点连住', JSON.stringify(await dayIds(page)) === JSON.stringify(['yalong-bay', 'yalong-bay', 'yalong-bay']), (await dayIds(page)).join(','));
  check('G2 海滨行程有单点连住说明、无警告提示', (await planText(page)).includes('连续游玩') && (await planText(page)).includes('避免中途长距离转移') && (await hintCount(page)) === 0, (await planText(page)).slice(0, 120));
  await page.screenshot({ path: SHOTS + 'c2b-coastal-single-1440.png' });
  await genPlan(page, { season: 'winter', days: '3' });
  check('G3 冬季 3 天不变（广州塔>亚龙湾×2，提示级转移保留）', JSON.stringify(await dayIds(page)) === JSON.stringify(['canton-tower', 'yalong-bay', 'yalong-bay']), (await dayIds(page)).join(','));
  check('G4 冬季行程有提示级地理说明', (await hintCount(page)) >= 1 && (await page.locator('.geo-hint').first().textContent()).includes('公里'), 'hints=' + await hintCount(page));
  await genPlan(page, { theme: 'photography', season: 'autumn', days: '3' });
  check('G5 摄影+秋季 3 天不变（西湖>西湖>乌镇）', JSON.stringify(await dayIds(page)) === JSON.stringify(['west-lake-hangzhou', 'west-lake-hangzhou', 'wuzhen']), (await dayIds(page)).join(','));
  await genPlan(page, { theme: 'grassland-desert', days: '3' });
  check('G6 草原沙漠 3 天不变（呼伦贝尔×3）', JSON.stringify(await dayIds(page)) === JSON.stringify(['hulunbuir-grassland', 'hulunbuir-grassland', 'hulunbuir-grassland']), (await dayIds(page)).join(','));
  /* pinned 路线：指定鼓浪屿，首日仍为鼓浪屿，不触发单点替代 */
  await page.goto(BASE + '#/planner?dest=gulangyu', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.fill('#p-date', '2026-11-16');
  await page.fill('#p-days', '3');
  await page.selectOption('#p-theme', 'coastal');
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
  check('G7 指定鼓浪屿时首日仍为鼓浪屿、无单点替代说明', (await dayIds(page))[0] === 'gulangyu' && !(await planText(page)).includes('连续游玩'), (await dayIds(page)).join(','));
  check('G8 1440 无横向溢出', (await overflowPx(page)) === 0, 'overflow=' + await overflowPx(page));
  await page.context().close();
}

/* ============ 1440 单日编辑 ============ */
{
  const page = await newPage(1440, 900);
  await clearState(page);
  await genPlan(page, { theme: 'photography', season: 'autumn', days: '5' });
  check('E1 摄影+秋季 5 天生成', JSON.stringify(await dayIds(page)) === JSON.stringify(['west-lake-hangzhou', 'west-lake-hangzhou', 'wuzhen', 'suzhou-humble-garden', 'huangshan']), (await dayIds(page)).join(','));
  await page.locator('[data-act="up"][data-i="2"]').click();
  await page.waitForTimeout(500);
  check('E2 第 3 天上移后顺序改变且保存', JSON.stringify(await dayIds(page)) === JSON.stringify(['west-lake-hangzhou', 'wuzhen', 'west-lake-hangzhou', 'suzhou-humble-garden', 'huangshan']), (await dayIds(page)).join(','));
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(600);
  check('E3 编辑后刷新恢复上移结果', JSON.stringify(await dayIds(page)) === JSON.stringify(['west-lake-hangzhou', 'wuzhen', 'west-lake-hangzhou', 'suzhou-humble-garden', 'huangshan']), (await dayIds(page)).join(','));
  await page.context().close();
}

/* ============ 390 移动端 ============ */
{
  const page = await newPage(390, 844);
  await clearState(page);
  await page.goto(BASE + '#/', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('[data-carousel]', { timeout: 15000 });
  const h1s = await page.locator('h1').allTextContents();
  check('M1 390 首页有且仅有一个 H1', h1s.length === 1, 'h1=' + JSON.stringify(h1s));
  const boxes = await page.evaluate(() => {
    const r = el => { const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
    return { h1: r(document.querySelector('.home-h1')), cap: r(document.querySelector('.car-caption')), ctl: r(document.querySelector('.car-ctl')) };
  });
  check('M2 390 H1 不遮挡轮播标题与控制按钮', boxes.h1.bottom < boxes.cap.top && boxes.h1.bottom < boxes.ctl.top, JSON.stringify(boxes));
  await page.screenshot({ path: SHOTS + 'c2b-home-h1-390.png' });
  let st = await recState(page, 'yalong-bay');
  check('M3 390 亚龙湾 M1 空层说明显示', st.mods.nearby.shown && st.mods.nearby.cards.length === 0 && st.mods.nearby.empty.includes('300 公里内'), st.mods.nearby.empty);
  await genPlan(page, { theme: 'coastal', days: '3' });
  check('M4 390 海滨 3 天亚龙湾单点连住', JSON.stringify(await dayIds(page)) === JSON.stringify(['yalong-bay', 'yalong-bay', 'yalong-bay']), (await dayIds(page)).join(','));
  await genPlan(page, { season: 'winter', days: '3' });
  await page.locator('[data-act="dismiss-geo"]').first().click();
  await page.waitForTimeout(500);
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(600);
  check('M5 390 知道了刷新后仍消失', (await hintCount(page)) === 0, 'hints=' + await hintCount(page));
  check('M6 390 无横向溢出', (await overflowPx(page)) === 0, 'overflow=' + await overflowPx(page));
  await page.context().close();
}

check('全程零控制台/页面错误', errors.length === 0, errors.join('; ').slice(0, 400));
await browser.close();
const failed = results.filter(r => !r).length;
console.log(`C2B SUMMARY: ${results.length - failed}/${results.length} passed (firefox)`);
process.exit(failed ? 1 : 0);
