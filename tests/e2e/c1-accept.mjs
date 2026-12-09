/* C1 规划链路完整性验收：加入规划 ?dest= / 零匹配主题 / 移除无效字段 + 1440/390 浏览器验收
 * C1 修正：D 组 pinned 与主题/季节冲突提示；E 组仅季节零匹配（隔离夹具，路由拦截索引） */
import { firefox } from 'playwright-core';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:8130/';
const SHOTS = '/home/hatch/workspace/cta_audit/shots/';
fs.mkdirSync(SHOTS, { recursive: true });
const results = [];
const errors = [];
function check(name, ok, extra = '') { results.push(ok); console.log((ok ? 'OK ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); }

const dayNames = async (page) => page.evaluate(() => [...document.querySelectorAll('#plan-list li .plan-name')].map(el => el.textContent.trim()));
const dayIds = async (page) => page.evaluate(() => [...document.querySelectorAll('#plan-list li .plan-name')].map(el => (el.getAttribute('href') || '').replace('#/dest/', '')));
const clearState = async (page) => {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => {});
  /* 只清 localStorage 不够：store 在内存里还留着草案（hash 跳转不重载文档），须一并重置内存状态。 */
  await page.evaluate(() => {
    localStorage.clear();
    if (window.CTA && CTA.store && CTA.store._resetForTest) CTA.store._resetForTest();
  });
};
async function genPlan(page, { theme = '', season = '', days = '3' } = {}) {
  await page.fill('#p-days', days);
  if (theme) await page.selectOption('#p-theme', theme);
  if (season) await page.selectOption('#p-season', season);
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
}
async function daysMatchTheme(page, theme, season = '') {
  return page.evaluate(async ({ theme, season }) => {
    const idx = await (await fetch('/data/destinations-index.json')).json();
    const byId = {};
    idx.forEach(d => { byId[d.id] = d; });
    const ids = [...document.querySelectorAll('#plan-list li .plan-name')].map(el => (el.getAttribute('href') || '').replace('#/dest/', ''));
    if (!ids.length) return false;
    return ids.every(id => {
      const d = byId[id];
      if (!d) return false;
      if (theme && !(d.themes || []).includes(theme)) return false;
      if (season && !(d.bestSeasons || []).includes(season)) return false;
      return true;
    });
  }, { theme, season });
}
/* C1 修正 D：除 pinned 天外，其余天必须满足主题/季节约束（pinned 不计入匹配检查）。 */
async function daysMatchThemeExcept(page, theme, season = '', pinnedId = '') {
  return page.evaluate(async ({ theme, season, pinnedId }) => {
    const idx = await (await fetch('/data/destinations-index.json')).json();
    const byId = {};
    idx.forEach(d => { byId[d.id] = d; });
    const ids = [...document.querySelectorAll('#plan-list li .plan-name')].map(el => (el.getAttribute('href') || '').replace('#/dest/', ''));
    const rest = ids.filter(id => id !== pinnedId);
    if (!rest.length) return false;
    return rest.every(id => {
      const d = byId[id];
      if (!d) return false;
      if (theme && !(d.themes || []).includes(theme)) return false;
      if (season && !(d.bestSeasons || []).includes(season)) return false;
      return true;
    });
  }, { theme, season, pinnedId });
}
const pinNoteText = async (page) => page.evaluate(() => document.querySelector('#pin-note')?.textContent || '');

const browser = await firefox.launch();
let page;

/* ============ 1440 桌面 ============ */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('[1440] ' + m.text().slice(0, 120)); });
  page.on('pageerror', e => errors.push('[1440] PAGEERROR: ' + String(e).slice(0, 120)));
  const tag = '[1440]';

  // —— A1：西湖详情页 → 加入规划 → pin 横幅
  await clearState(page);
  await page.goto(BASE + '#/dest/west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('article.detail h1', { timeout: 15000 });
  await page.click('a.btn[href*="planner"]');
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  check(tag + ' A1 加入规划带 ?dest= 参数', page.url().includes('#/planner?dest=west-lake-hangzhou'), page.url());
  const pinText = await page.evaluate(() => document.querySelector('#pin-note')?.textContent || '');
  check(tag + ' A1 规划器显示「已指定目的地：杭州西湖」', pinText.includes('已指定目的地') && pinText.includes('杭州西湖'), pinText.slice(0, 80));
  await page.screenshot({ path: SHOTS + 'c1-planner-pin-1440.png' });

  // —— A2：生成 3 天，首日为西湖
  await genPlan(page, { days: '3' });
  let names = await dayNames(page);
  check(tag + ' A2 生成首日为西湖', names[0] === '杭州西湖', names.join('>'));
  check(tag + ' A2 生成 3 天', names.length === 3, names.join('>'));

  // —— A3：指定目的地不被主题评分替换（coastal 主题不含西湖）
  await genPlan(page, { theme: 'coastal', days: '3' });
  names = await dayNames(page);
  check(tag + ' A3 coastal 主题下首日仍为西湖', names[0] === '杭州西湖', names.join('>'));

  // —— A4：不重复凑数（西湖 max 2 天，3 天计划中恰好 2 天）
  const xiCount = names.filter(n => n === '杭州西湖').length;
  check(tag + ' A4 西湖不重复凑数（3 天中恰 2 天）', xiCount === 2, names.join('>') + ' 西湖×' + xiCount);

  // —— A5：刷新后 pin 状态仍正确
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  const pinText2 = await page.evaluate(() => document.querySelector('#pin-note')?.textContent || '');
  names = await dayNames(page);
  check(tag + ' A5 刷新后 pin 横幅仍在', pinText2.includes('已指定目的地') && pinText2.includes('杭州西湖'));
  check(tag + ' A5 刷新后草案首日仍为西湖', names[0] === '杭州西湖', names.join('>'));

  // —— A6：取消指定
  await page.click('[data-act="clear-pin"]');
  await page.waitForTimeout(800);
  check(tag + ' A6 取消指定后 URL 无 ?dest=', !page.url().includes('dest='), page.url());
  const pinText3 = await page.evaluate(() => document.querySelector('#pin-note')?.textContent || '');
  check(tag + ' A6 取消指定后横幅消失', !pinText3.includes('已指定目的地'));

  // —— A7：无效 ID 明确提示
  await clearState(page);
  await page.goto(BASE + '#/planner?dest=no-such-dest', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  const errText = await page.evaluate(() => document.querySelector('#pin-note')?.textContent || '');
  check(tag + ' A7 无效 ID 显示明确错误', errText.includes('不存在或尚未发布') && errText.includes('no-such-dest'), errText.slice(0, 100));

  // —— A8：非西湖目的地通用性（布达拉宫）
  await clearState(page);
  await page.goto(BASE + '#/dest/potala-palace', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('article.detail h1', { timeout: 15000 });
  await page.click('a.btn[href*="planner"]');
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await genPlan(page, { days: '2' });
  names = await dayNames(page);
  check(tag + ' A8 布达拉宫首日', names[0] === '布达拉宫', names.join('>'));

  // —— D1：主题冲突（海岛海岸 + 西湖 pinned）：横幅说明冲突，首日仍为西湖，其余天满足主题
  await clearState(page);
  await page.goto(BASE + '#/planner?dest=west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.selectOption('#p-theme', 'coastal');
  await page.waitForTimeout(300);
  let pinT = await pinNoteText(page);
  check(tag + ' D1 主题冲突横幅说明', pinT.includes('不符合') && pinT.includes('海岛海岸') && pinT.includes('仍会优先安排在首日') && pinT.includes('其余目的地按「海岛海岸」主题筛选'), pinT.slice(0, 140));
  await page.screenshot({ path: SHOTS + 'c1-pin-conflict-1440.png' });
  await genPlan(page, { theme: 'coastal', days: '3' });
  names = await dayNames(page);
  check(tag + ' D1 主题冲突下首日仍为西湖', names[0] === '杭州西湖', names.join('>'));
  check(tag + ' D1 其余天满足海岛海岸', await daysMatchThemeExcept(page, 'coastal', '', 'west-lake-hangzhou'), names.join('>'));
  pinT = await pinNoteText(page);
  check(tag + ' D1 生成后冲突说明仍在', pinT.includes('不符合') && pinT.includes('海岛海岸'));

  // —— D2：季节冲突（冬季 + 西湖 pinned）
  await clearState(page);
  await page.goto(BASE + '#/planner?dest=west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.selectOption('#p-season', 'winter');
  await page.waitForTimeout(300);
  pinT = await pinNoteText(page);
  check(tag + ' D2 季节冲突横幅说明', pinT.includes('不符合') && pinT.includes('冬季') && pinT.includes('仍会优先安排在首日') && pinT.includes('其余目的地按「冬季」筛选'), pinT.slice(0, 140));
  await genPlan(page, { season: 'winter', days: '3' });
  names = await dayNames(page);
  check(tag + ' D2 季节冲突下首日仍为西湖', names[0] === '杭州西湖', names.join('>'));
  check(tag + ' D2 其余天满足冬季', await daysMatchThemeExcept(page, '', 'winter', 'west-lake-hangzhou'), names.join('>'));

  // —— D3：主题与季节均冲突（海岛海岸+冬季 + 西湖 pinned）
  await clearState(page);
  await page.goto(BASE + '#/planner?dest=west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.selectOption('#p-theme', 'coastal');
  await page.selectOption('#p-season', 'winter');
  await page.waitForTimeout(300);
  pinT = await pinNoteText(page);
  check(tag + ' D3 双冲突横幅两项都说明', pinT.includes('不符合') && pinT.includes('海岛海岸') && pinT.includes('冬季') && pinT.includes('仍会优先安排在首日'), pinT.slice(0, 160));
  await genPlan(page, { theme: 'coastal', season: 'winter', days: '3' });
  names = await dayNames(page);
  check(tag + ' D3 双冲突下首日西湖、其余为亚龙湾', names[0] === '杭州西湖' && names[2] === '亚龙湾', names.join('>'));

  // —— D4：符合主题与季节的 pinned 不显示冲突警告
  await clearState(page);
  await page.goto(BASE + '#/planner?dest=west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.selectOption('#p-theme', 'historic');
  await page.waitForTimeout(300);
  pinT = await pinNoteText(page);
  check(tag + ' D4 符合时无冲突警告', pinT.includes('已指定目的地') && !pinT.includes('不符合') && pinT.includes('再次生成时将作为行程首日'), pinT.slice(0, 100));
  await genPlan(page, { theme: 'historic', days: '3' });
  names = await dayNames(page);
  check(tag + ' D4 符合时首日西湖', names[0] === '杭州西湖', names.join('>'));

  // —— D5：取消 pinned 后冲突说明消失，筛选规则恢复
  await clearState(page);
  await page.goto(BASE + '#/planner?dest=west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.selectOption('#p-theme', 'coastal');
  await page.waitForTimeout(300);
  pinT = await pinNoteText(page);
  check(tag + ' D5 取消前冲突说明存在', pinT.includes('不符合'));
  await page.click('[data-act="clear-pin"]');
  await page.waitForTimeout(800);
  pinT = await pinNoteText(page);
  check(tag + ' D5 取消后冲突说明消失', !pinT.includes('已指定目的地') && !pinT.includes('不符合'));
  await genPlan(page, { theme: 'coastal', days: '3' });
  names = await dayNames(page);
  check(tag + ' D5 取消后全天满足海岛海岸且无西湖', names.length === 3 && !names.includes('杭州西湖') && await daysMatchTheme(page, 'coastal'), names.join('>'));

  // —— B1：snow 零匹配停止生成
  await clearState(page);
  await page.goto(BASE + '#/planner', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await genPlan(page, { theme: 'snow', days: '3' });
  const snowRes = await page.evaluate(() => document.querySelector('#plan-result')?.textContent || '');
  const hasList = await page.evaluate(() => !!document.querySelector('#plan-list'));
  check(tag + ' B1 snow 零匹配显示明确提示', snowRes.includes('没有符合所选主题的目的地') && snowRes.includes('冰雪'), snowRes.slice(0, 120));
  check(tag + ' B1 snow 不生成默认计划', !hasList && !snowRes.includes('行程草案'), 'hasList=' + hasList);
  await page.screenshot({ path: SHOTS + 'c1-nomatch-1440.png' });

  // —— B2：snow 放宽须用户确认（点按钮后才生成）
  await page.click('[data-relax="relax-theme"]');
  await page.waitForTimeout(900);
  names = await dayNames(page);
  check(tag + ' B2 点放宽后生成默认计划', names.length === 3 && names[0] === '杭州西湖', names.join('>'));

  // —— B3：组合无候选（山岳+冬季）+ 放宽
  await clearState(page);
  await page.goto(BASE + '#/planner', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await genPlan(page, { theme: 'mountains', season: 'winter', days: '3' });
  const comboRes = await page.evaluate(() => document.querySelector('#plan-result')?.textContent || '');
  check(tag + ' B3 山岳+冬季说明具体原因', comboRes.includes('共 7 个目的地') && comboRes.includes('冬季') && comboRes.includes('没有适合'), comboRes.slice(0, 120));
  await page.click('[data-relax="relax-season"]');
  await page.waitForTimeout(900);
  names = await dayNames(page);
  check(tag + ' B3 放宽季节后生成山岳计划', names.length === 3 && await daysMatchTheme(page, 'mountains'), names.join('>'));

  // —— B4：正常主题生成（摄影+秋季、历史、自然）
  await clearState(page);
  await page.goto(BASE + '#/planner', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await genPlan(page, { theme: 'photography', season: 'autumn', days: '3' });
  names = await dayNames(page);
  check(tag + ' B4 摄影+秋季正常生成且全匹配', names.length === 3 && await daysMatchTheme(page, 'photography', 'autumn'), names.join('>'));
  await genPlan(page, { theme: 'historic', days: '3' });
  names = await dayNames(page);
  check(tag + ' B4 历史主题正常生成且全匹配', names.length === 3 && await daysMatchTheme(page, 'historic'), names.join('>'));

  // —— C1：无效字段已移除，有效字段保留
  const fields = await page.evaluate(() => ({
    from: !!document.querySelector('#p-from'),
    people: !!document.querySelector('#p-people'),
    budget: !!document.querySelector('#p-budget'),
    date: !!document.querySelector('#p-date'),
    days: !!document.querySelector('#p-days'),
    theme: !!document.querySelector('#p-theme'),
    season: !!document.querySelector('#p-season'),
  }));
  check(tag + ' C1 出发地/人数/预算已从界面移除', !fields.from && !fields.people && !fields.budget, JSON.stringify(fields));
  check(tag + ' C1 出发日期/天数/主题/季节保留', fields.date && fields.days && fields.theme && fields.season, JSON.stringify(fields));

  // —— C2：旧草案（含已移除字段）仍可正常读取
  await page.evaluate(() => {
    const it = [['jiuzhaigou', '九寨沟'], ['the-bund-shanghai', '外滩'], ['chengdu-panda-base', '成都大熊猫繁育研究基地']].map(([id, name], i) => ({ date: '2026-11-0' + (i + 1), destinationId: id, destinationName: name, activities: [] }));
    const draft = { savedAt: '2026-11-06T00:00:00.000Z', from: '上海', plan: { ok: true, startDate: '2026-11-01', days: 3, people: 2, budgetTier: 'standard', itinerary: it, totalDays: 3 } };
    localStorage.setItem('cta.store.v1', JSON.stringify({ schema: 1, favorites: [], planDraft: draft, discover: null }));
  });
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-list', { timeout: 15000 });
  names = await dayNames(page);
  check(tag + ' C2 旧草案正常读取（3 天）', names.length === 3 && names[0] === '九寨沟', names.join('>'));

  // —— C3：新草案不再依赖已移除字段
  await clearState(page);
  await page.goto(BASE + '#/planner', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await genPlan(page, { days: '3' });
  const draftShape = await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('cta.store.v1') || '{}');
    const d = s.planDraft || {};
    return { hasFrom: 'from' in d, hasPeople: 'people' in (d.plan || {}), hasBudget: 'budgetTier' in (d.plan || {}) };
  });
  check(tag + ' C3 新草案无 from/people/budgetTier', !draftShape.hasFrom && !draftShape.hasPeople && !draftShape.hasBudget, JSON.stringify(draftShape));

  // —— 溢出
  const ow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(tag + ' 溢出 0px', ow === 0, ow + 'px');
  await ctx.close();
}

/* ============ 390 移动 ============ */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true });
  page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('[390] ' + m.text().slice(0, 120)); });
  page.on('pageerror', e => errors.push('[390] PAGEERROR: ' + String(e).slice(0, 120)));
  const tag = '[390]';

  // 首页 → 详情 → 加入规划 → 生成
  await clearState(page);
  await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1000);
  await page.goto(BASE + '#/dest/west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('article.detail h1', { timeout: 15000 });
  await page.click('a.btn[href*="planner"]');
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await genPlan(page, { days: '3' });
  let names = await dayNames(page);
  check(tag + ' 移动加入规划生成首日西湖', names[0] === '杭州西湖', names.join('>'));
  const ow1 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(tag + ' 移动规划器无溢出', ow1 === 0, ow1 + 'px');
  await page.screenshot({ path: SHOTS + 'c1-planner-390.png' });

  // 零匹配提示（移动）
  await clearState(page);
  await page.goto(BASE + '#/planner', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await genPlan(page, { theme: 'snow', days: '3' });
  const snowRes = await page.evaluate(() => document.querySelector('#plan-result')?.textContent || '');
  check(tag + ' 移动 snow 零匹配提示', snowRes.includes('没有符合所选主题的目的地'));
  const ow2 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(tag + ' 移动零匹配页无溢出', ow2 === 0, ow2 + 'px');
  await page.screenshot({ path: SHOTS + 'c1-nomatch-390.png' });

  // 正常主题生成（移动）
  await clearState(page);
  await page.goto(BASE + '#/planner', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await genPlan(page, { theme: 'nature', season: 'autumn', days: '3' });
  names = await dayNames(page);
  check(tag + ' 移动自然+秋季正常生成', names.length === 3 && await daysMatchTheme(page, 'nature', 'autumn'), names.join('>'));

  // 刷新后 pin 状态（移动）
  await clearState(page);
  await page.goto(BASE + '#/planner?dest=west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await genPlan(page, { days: '3' });
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  const pinText = await page.evaluate(() => document.querySelector('#pin-note')?.textContent || '');
  names = await dayNames(page);
  check(tag + ' 移动刷新后 pin 仍在且首日西湖', pinText.includes('已指定目的地') && names[0] === '杭州西湖', names.join('>'));

  // 冲突横幅（移动）：主题冲突说明正常显示，无溢出
  await clearState(page);
  await page.goto(BASE + '#/planner?dest=west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.selectOption('#p-theme', 'coastal');
  await page.waitForTimeout(300);
  const pinTextM = await pinNoteText(page);
  check(tag + ' 移动主题冲突横幅说明', pinTextM.includes('不符合') && pinTextM.includes('海岛海岸') && pinTextM.includes('仍会优先安排在首日'), pinTextM.slice(0, 120));
  await page.screenshot({ path: SHOTS + 'c1-pin-conflict-390.png' });
  const ow3 = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check(tag + ' 移动冲突横幅无溢出', ow3 === 0, ow3 + 'px');
  await ctx.close();
}

/* ============ E：仅季节零匹配（隔离夹具） ============ */
/* 真实数据无仅季节零匹配场景（冬季最少 5 个目的地）。夹具只在测试浏览器内生效：
 * 从真实索引取 3 条，bestSeasons 强制改为仅夏季，通过路由拦截提供给页面；正式数据文件不动。 */
{
  const fixture = JSON.parse(fs.readFileSync(new URL('../../data/destinations-index.json', import.meta.url), 'utf8'))
    .filter(d => ['west-lake-hangzhou', 'potala-palace', 'forbidden-city'].includes(d.id))
    .map(d => ({ ...d, bestSeasons: ['summer'] }));
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  await ctx.route('**/data/destinations-index.json*', route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fixture) }));
  page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('[E] ' + m.text().slice(0, 120)); });
  page.on('pageerror', e => errors.push('[E] PAGEERROR: ' + String(e).slice(0, 120)));
  const tag = '[E]';

  await clearState(page);
  await page.goto(BASE + '#/planner', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await genPlan(page, { season: 'winter', days: '3' });
  const res = await page.evaluate(() => document.querySelector('#plan-result')?.textContent || '');
  const hasList = await page.evaluate(() => !!document.querySelector('#plan-list'));
  check(tag + ' E1 仅季节零匹配停止生成并说明原因', !hasList && res.includes('季节「冬季」下暂无已发布目的地'), res.slice(0, 120));
  const relaxText = await page.evaluate(() => document.querySelector('[data-relax="relax-season"]')?.textContent || '');
  check(tag + ' E1 放宽按钮文案正确', relaxText.includes('清除季节，查看全部目的地'), relaxText);
  await page.screenshot({ path: SHOTS + 'c1-season-only-1440.png' });
  await page.click('[data-relax="relax-season"]');
  await page.waitForTimeout(900);
  const names = await dayNames(page);
  check(tag + ' E2 点放宽后清除季节并重新生成', names.length === 3 && names.every(n => ['杭州西湖', '布达拉宫', '故宫博物院'].includes(n)), names.join('>'));
  await ctx.close();
}

check('全程零控制台/页面错误', errors.length === 0, errors.slice(0, 3).join(' || '));
await browser.close();
const pass = results.filter(Boolean).length;
console.log('\nC1验收: ' + pass + '/' + results.length + ' 通过');
process.exit(results.every(Boolean) ? 0 : 1);
