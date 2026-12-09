/* C2-A 多目的地指定与收藏联动验收：收藏多选 → 跳转规划器 → 选择器增删排序 → 冲突/超量/重排抑制 + 1440/390 */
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
const pinNoteText = async (page) => page.evaluate(() => document.querySelector('#pin-note')?.textContent || '');
const pinNames = async (page) => page.evaluate(() => [...document.querySelectorAll('.pin-row .pin-name')].map(el => el.textContent.trim()));
const pinCountText = async (page) => page.evaluate(() => document.querySelector('#pin-count')?.textContent || '');
const pickedNames = async (page) => page.evaluate(() => [...document.querySelectorAll('#fav-picked-list li')].map(el => el.textContent.replace(/[↑↓✕]/g, '').trim()));
const clearState = async (page) => {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await page.evaluate(() => {
    localStorage.clear();
    if (window.CTA && CTA.store && CTA.store._resetForTest) CTA.store._resetForTest();
  });
};
const FAV_IDS = ['west-lake-hangzhou', 'forbidden-city', 'yalong-bay', 'wuzhen', 'potala-palace'];
async function seedFavorites(page) {
  await page.goto(BASE, { waitUntil: 'domcontentloaded' }).catch(() => {});
  await page.evaluate((ids) => {
    localStorage.setItem('cta.store.v1', JSON.stringify({ schema: 1, favorites: ids, planDraft: null, discover: null }));
  }, FAV_IDS);
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
}
async function genPlan(page, { theme = '', season = '', days = '3' } = {}) {
  await page.fill('#p-days', days);
  if (theme) await page.selectOption('#p-theme', theme);
  if (season) await page.selectOption('#p-season', season);
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
}
async function dayMatches(page, theme = '', season = '', idx = 0) {
  return page.evaluate(async ({ theme, season, idx }) => {
    const list = await (await fetch('/data/destinations-index.json')).json();
    const byId = {};
    list.forEach(d => { byId[d.id] = d; });
    const ids = [...document.querySelectorAll('#plan-list li .plan-name')].map(el => (el.getAttribute('href') || '').replace('#/dest/', ''));
    const d = byId[ids[idx]];
    if (!d) return false;
    if (theme && !(d.themes || []).includes(theme)) return false;
    if (season && !(d.bestSeasons || []).includes(season)) return false;
    return true;
  }, { theme, season, idx });
}
const overflowPx = async (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

const browser = await firefox.launch();
let page;

/* ============ 1440 桌面 ============ */
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('[1440] ' + m.text().slice(0, 120)); });
  page.on('pageerror', e => errors.push('[1440] PAGEERROR: ' + String(e).slice(0, 120)));
  const tag = '[1440]';

  // —— F1：收藏页多选入口
  await clearState(page);
  await seedFavorites(page);
  await page.goto(BASE + '#/favorites', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('.dest-card', { timeout: 15000 });
  check(tag + ' F1 收藏页显示规划栏与 5 张卡片复选框', (await page.locator('[data-pick]').count()) === 5 && (await page.locator('#fav-plan-bar').count()) === 1, 'cards=' + (await page.locator('.dest-card').count()));
  check(tag + ' F1 初始未选择，规划按钮禁用', !(await page.isEnabled('[data-act="plan-selected"]')) && (await page.textContent('#fav-picked-count')).includes('未选择'), await page.textContent('#fav-picked-count'));

  // —— F2：勾选两个
  await page.check('[data-pick="west-lake-hangzhou"]');
  await page.check('[data-pick="forbidden-city"]');
  await page.waitForTimeout(300);
  check(tag + ' F2 勾选两个后计数与顺序正确', (await pickedNames(page)).join(',') === '1. 杭州西湖,2. 故宫博物院' && (await page.textContent('#fav-picked-count')).includes('已选 2 个'), (await pickedNames(page)).join(','));
  check(tag + ' F2 勾选后规划按钮可用', await page.isEnabled('[data-act="plan-selected"]'));

  // —— F3：取消选择
  await page.uncheck('[data-pick="forbidden-city"]');
  await page.waitForTimeout(300);
  check(tag + ' F3 取消勾选后只剩西湖', (await pickedNames(page)).join(',') === '1. 杭州西湖' && (await page.textContent('#fav-picked-count')).includes('已选 1 个'), (await pickedNames(page)).join(','));

  // —— F4：全选与取消全选
  await page.click('[data-act="select-all"]');
  await page.waitForTimeout(300);
  check(tag + ' F4 全选当前收藏 5 个', (await pickedNames(page)).length === 5 && (await page.locator('[data-pick]:checked').count()) === 5, (await pickedNames(page)).join(','));
  await page.click('[data-act="deselect-all"]');
  await page.waitForTimeout(300);
  check(tag + ' F4 取消全选后 0 个，按钮禁用', (await pickedNames(page)).length === 0 && !(await page.isEnabled('[data-act="plan-selected"]')));

  // —— F5：调整选择顺序
  await page.check('[data-pick="west-lake-hangzhou"]');
  await page.check('[data-pick="forbidden-city"]');
  await page.check('[data-pick="yalong-bay"]');
  await page.waitForTimeout(300);
  await page.click('#fav-picked-list li:nth-child(3) [data-act="pick-up"]');
  await page.waitForTimeout(300);
  check(tag + ' F5 选择顺序上移：西湖>亚龙湾>故宫', (await pickedNames(page)).join(',') === '1. 杭州西湖,2. 亚龙湾,3. 故宫博物院', (await pickedNames(page)).join(','));
  await page.screenshot({ path: SHOTS + 'c2a-favorites-1440.png' });

  // —— F6：跳转规划器，多个 pinned 正确传递
  await page.click('[data-act="plan-selected"]');
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.waitForTimeout(500);
  check(tag + ' F6 跳转后 URL 带多目的地（逗号分隔，顺序保留）', page.url().includes('#/planner?dest=west-lake-hangzhou,yalong-bay,forbidden-city'), page.url());
  const pinT6 = await pinNoteText(page);
  check(tag + ' F6 横幅列出 3 个已指定目的地', pinT6.includes('已指定 3 个目的地') && pinT6.includes('杭州西湖') && pinT6.includes('亚龙湾') && pinT6.includes('故宫博物院'), pinT6.slice(0, 120));
  check(tag + ' F6 选择器列表顺序一致', (await pinNames(page)).join(',') === '杭州西湖,亚龙湾,故宫博物院', (await pinNames(page)).join(','));
  check(tag + ' F6 计数行显示 3 个与最少 3 天', (await pinCountText(page)).includes('已指定 3 个目的地') && (await pinCountText(page)).includes('最少需要 3 天'), await pinCountText(page));
  await page.screenshot({ path: SHOTS + 'c2a-planner-pins-1440.png' });

  // —— F7：生成计划，pinned 占满 3 天
  await genPlan(page, { days: '3' });
  check(tag + ' F7 生成计划按指定顺序：西湖>亚龙湾>故宫', (await dayIds(page)).join(',') === 'west-lake-hangzhou,yalong-bay,forbidden-city', (await dayIds(page)).join(','));

  // —— F8：刷新后恢复
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.waitForTimeout(500);
  check(tag + ' F8 刷新后横幅与顺序恢复', (await pinNames(page)).join(',') === '杭州西湖,亚龙湾,故宫博物院' && page.url().includes('dest=west-lake-hangzhou,yalong-bay,forbidden-city'), page.url());
  check(tag + ' F8 刷新后草案恢复（仍为西湖>亚龙湾>故宫）', (await dayIds(page)).join(',') === 'west-lake-hangzhou,yalong-bay,forbidden-city', (await dayIds(page)).join(','));

  // —— F9：选择器移除指定目的地
  await page.click('.pin-row:nth-child(2) [data-act="pin-remove"]');
  await page.waitForTimeout(500);
  check(tag + ' F9 移除亚龙湾后剩 2 个，URL 同步更新', (await pinNames(page)).join(',') === '杭州西湖,故宫博物院' && page.url().includes('dest=west-lake-hangzhou,forbidden-city') && !page.url().includes('yalong-bay'), page.url());
  await genPlan(page, { days: '3' });
  check(tag + ' F9 移除后重新生成：西湖>西湖>故宫', (await dayIds(page)).join(',') === 'west-lake-hangzhou,west-lake-hangzhou,forbidden-city', (await dayIds(page)).join(','));

  // —— F10：选择器搜索新增
  await page.fill('#pin-search', '乌镇');
  await page.waitForTimeout(400);
  await page.click('[data-act="pin-add"][data-id="wuzhen"]');
  await page.waitForTimeout(500);
  check(tag + ' F10 搜索“乌镇”添加后 3 个，URL 含乌镇', (await pinNames(page)).join(',') === '杭州西湖,故宫博物院,乌镇' && page.url().includes('wuzhen'), page.url());
  check(tag + ' F10 已指定的搜索结果按钮变为“已指定”不可点', await page.isDisabled('[data-act="pin-add"][data-id="wuzhen"]'));

  // —— F11：选择器调整顺序
  await page.click('.pin-row:nth-child(3) [data-act="pin-up"]');
  await page.waitForTimeout(500);
  check(tag + ' F11 上移乌镇后顺序：西湖>乌镇>故宫', (await pinNames(page)).join(',') === '杭州西湖,乌镇,故宫博物院' && page.url().includes('dest=west-lake-hangzhou,wuzhen,forbidden-city'), page.url());

  // —— F12：取消全部指定
  await page.click('.pin-picker [data-act="clear-pins"]');
  await page.waitForTimeout(500);
  check(tag + ' F12 全部取消后横幅消失、URL 无 dest=', !(await pinNoteText(page)).includes('已指定') && !page.url().includes('dest='), page.url());
  await genPlan(page, { days: '3' });
  check(tag + ' F12 取消后恢复普通规划（3 天，无 pinned 横幅）', (await dayIds(page)).length === 3 && !(await pinNoteText(page)).includes('已指定'), (await dayIds(page)).join(','));

  // —— F13：主题冲突提示（多 pinned）
  await page.goto(BASE + '#/planner?dest=west-lake-hangzhou,forbidden-city', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.selectOption('#p-theme', 'coastal');
  await page.waitForTimeout(400);
  const pinT13 = await pinNoteText(page);
  check(tag + ' F13 主题冲突横幅逐项说明（西湖与故宫均不符合海岛海岸）', pinT13.includes('杭州西湖不符合「海岛海岸」主题') && pinT13.includes('故宫博物院不符合「海岛海岸」主题') && pinT13.includes('其余目的地按「海岛海岸」主题筛选'), pinT13.slice(0, 160));
  await page.screenshot({ path: SHOTS + 'c2a-conflict-1440.png' });
  await genPlan(page, { days: '4' });
  check(tag + ' F13 冲突时 pinned 仍在前，其余天满足海岛海岸', (await dayIds(page)).slice(0, 2).join(',') === 'west-lake-hangzhou,west-lake-hangzhou' && await dayMatches(page, 'coastal', '', 3), (await dayIds(page)).join(','));

  // —— F14：季节冲突提示
  await page.selectOption('#p-theme', '');
  await page.selectOption('#p-season', 'winter');
  await page.waitForTimeout(400);
  const pinT14 = await pinNoteText(page);
  check(tag + ' F14 季节冲突横幅逐项说明（均不符合冬季）', pinT14.includes('杭州西湖不符合「冬季」') && pinT14.includes('故宫博物院不符合「冬季」'), pinT14.slice(0, 160));
  await genPlan(page, { days: '4' });
  check(tag + ' F14 冲突时 pinned 仍在前，其余天满足冬季', (await dayIds(page)).slice(0, 2).join(',') === 'west-lake-hangzhou,west-lake-hangzhou' && await dayMatches(page, '', 'winter', 3), (await dayIds(page)).join(','));

  // —— F15：指定数量超过行程天数
  await page.fill('#p-days', '1');
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
  const tooManyText = await page.evaluate(() => document.querySelector('#plan-result')?.textContent || '');
  check(tag + ' F15 超天数时阻止生成并提示减少指定', tooManyText.includes('已指定目的地数量超过行程天数') && (await page.locator('#plan-list').count()) === 0, tooManyText.slice(0, 100));
  await page.click('[data-relax="clear-pins"]');
  await page.waitForTimeout(900);
  check(tag + ' F15 点“取消全部指定并重新生成”后生成 1 天计划', (await page.locator('#plan-list li').count()) === 1 && !(await pinNoteText(page)).includes('已指定'), (await dayIds(page)).join(','));

  // —— F16：重排建议抑制（亚龙湾+故宫+西湖 5 天本可省 791km，但指定顺序固定）
  await page.goto(BASE + '#/planner?dest=yalong-bay,forbidden-city,west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await genPlan(page, { days: '5' });
  check(tag + ' F16 多 pinned 计划顺序不变：亚龙湾×3>故宫>西湖', (await dayIds(page)).join(',') === 'yalong-bay,yalong-bay,yalong-bay,forbidden-city,west-lake-hangzhou', (await dayIds(page)).join(','));
  check(tag + ' F16 不出现整体重排建议，显示顺序固定说明', (await page.locator('.geo-reorder').count()) === 0 && (await page.evaluate(() => document.querySelector('#plan-result')?.textContent || '')).includes('已指定目的地顺序固定'), 'geo-reorder=' + (await page.locator('.geo-reorder').count()));

  // —— F17：收藏数据未被意外修改
  const favAfter = await page.evaluate(() => JSON.parse(localStorage.getItem('cta.store.v1') || '{}').favorites || []);
  check(tag + ' F17 收藏数据未被修改（仍为原始 5 个）', JSON.stringify(favAfter) === JSON.stringify(FAV_IDS), JSON.stringify(favAfter));

  // —— G1：全部无效 ID 显示完整错误，刷新后错误状态恢复
  await clearState(page);
  await page.goto(BASE + '#/planner?dest=invalid-a,invalid-b', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  const g1Text = await pinNoteText(page);
  check(tag + ' G1 全部无效 ID 显示 INVALID_DEST 与全部 ID', g1Text.includes('不存在或尚未发布') && g1Text.includes('invalid-a') && g1Text.includes('invalid-b'), g1Text.slice(0, 120));
  check(tag + ' G1 加载后 URL 仍保留无效 ID（不被回写丢掉）', page.url().includes('dest=invalid-a,invalid-b'), page.url());
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  const g1Text2 = await pinNoteText(page);
  check(tag + ' G1 刷新后错误状态恢复（仍显示两无效 ID）', g1Text2.includes('不存在或尚未发布') && g1Text2.includes('invalid-a') && g1Text2.includes('invalid-b') && page.url().includes('dest=invalid-a,invalid-b'), page.url());

  // —— G2：点击生成，确认不会生成默认计划
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
  const g2Text = await page.evaluate(() => document.querySelector('#plan-result')?.textContent || '');
  check(tag + ' G2 全部无效时点击生成不产生默认计划', (await page.locator('#plan-list').count()) === 0 && g2Text.includes('不存在或尚未发布') && g2Text.includes('清除无效指定'), g2Text.slice(0, 100));

  // —— G3：清除无效指定
  await page.click('#plan-result [data-act="clear-invalid"]');
  await page.waitForTimeout(500);
  check(tag + ' G3 清除后 URL 不再有无效 ID，错误消失', !page.url().includes('dest=') && !(await pinNoteText(page)).includes('不存在或尚未发布'), page.url());

  // —— G4：普通规划恢复
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
  check(tag + ' G4 清除后生成恢复普通规划（3 天）', (await page.locator('#plan-list li').count()) === 3, (await dayIds(page)).join(','));

  // —— G5：部分无效——有效保留，无效明确提示
  await page.goto(BASE + '#/planner?dest=west-lake-hangzhou,invalid-a,forbidden-b', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.waitForTimeout(500);
  const g5Text = await pinNoteText(page);
  check(tag + ' G5 部分无效：西湖保留，无效 ID 明确提示', g5Text.includes('杭州西湖') && g5Text.includes('invalid-a') && g5Text.includes('forbidden-b'), g5Text.slice(0, 140));
  check(tag + ' G5 部分无效：URL 回写不保留无效 ID', page.url().includes('dest=west-lake-hangzhou') && !page.url().includes('invalid-a') && !page.url().includes('forbidden-b'), page.url());

  // —— G6：刷新后有效指定仍然存在
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.waitForTimeout(500);
  check(tag + ' G6 刷新后有效指定仍然存在（西湖）', (await pinNames(page)).join(',') === '杭州西湖' && page.url().includes('dest=west-lake-hangzhou'), page.url());

  // —— G7：重新生成后有效目的地仍然排在指定位置
  await genPlan(page, { days: '3' });
  check(tag + ' G7 重新生成后首日仍为西湖', (await dayIds(page))[0] === 'west-lake-hangzhou', (await dayIds(page)).join(','));
  await page.screenshot({ path: SHOTS + 'c2a-invalid-1440.png' });

  // —— 溢出
  const ow = await overflowPx(page);
  check(tag + ' 1440 无横向溢出', ow === 0, ow + 'px');
  await ctx.close();
}

/* ============ 390 移动 ============ */
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true, hasTouch: true, isMobile: true });
  page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('[390] ' + m.text().slice(0, 120)); });
  page.on('pageerror', e => errors.push('[390] PAGEERROR: ' + String(e).slice(0, 120)));
  const tag = '[390]';

  await clearState(page);
  await seedFavorites(page);
  await page.goto(BASE + '#/favorites', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('.dest-card', { timeout: 15000 });
  await page.check('[data-pick="west-lake-hangzhou"]');
  await page.check('[data-pick="forbidden-city"]');
  await page.waitForTimeout(300);
  check(tag + ' M1 移动端收藏多选 2 个', (await pickedNames(page)).length === 2, (await pickedNames(page)).join(','));
  await page.screenshot({ path: SHOTS + 'c2a-favorites-390.png' });
  const ow1 = await overflowPx(page);
  check(tag + ' M1 移动端收藏页无溢出', ow1 === 0, ow1 + 'px');

  await page.click('[data-act="plan-selected"]');
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.waitForTimeout(500);
  check(tag + ' M2 移动端跳转后横幅与选择器可见', (await pinNoteText(page)).includes('已指定 2 个目的地') && (await page.locator('.pin-picker').count()) === 1, (await pinNoteText(page)).slice(0, 80));
  const ow2 = await overflowPx(page);
  check(tag + ' M2 移动端规划器无溢出', ow2 === 0, ow2 + 'px');

  // 移动端：搜索新增 + 移除 + 上移 + 生成
  await page.fill('#pin-search', '乌镇');
  await page.waitForTimeout(400);
  await page.click('[data-act="pin-add"][data-id="wuzhen"]');
  await page.waitForTimeout(400);
  await page.click('.pin-row:nth-child(3) [data-act="pin-up"]');
  await page.waitForTimeout(400);
  check(tag + ' M3 移动端搜索新增并上移：西湖>乌镇>故宫', (await pinNames(page)).join(',') === '杭州西湖,乌镇,故宫博物院', (await pinNames(page)).join(','));
  await page.click('.pin-row:nth-child(2) [data-act="pin-remove"]');
  await page.waitForTimeout(400);
  check(tag + ' M3 移动端移除乌镇后剩 2 个', (await pinNames(page)).join(',') === '杭州西湖,故宫博物院', (await pinNames(page)).join(','));
  await genPlan(page, { days: '3' });
  check(tag + ' M3 移动端生成：西湖>西湖>故宫', (await dayIds(page)).join(',') === 'west-lake-hangzhou,west-lake-hangzhou,forbidden-city', (await dayIds(page)).join(','));
  await page.screenshot({ path: SHOTS + 'c2a-planner-pins-390.png' });
  const ow3 = await overflowPx(page);
  check(tag + ' M3 移动端生成后无溢出', ow3 === 0, ow3 + 'px');

  // —— N1：移动端全部无效
  await clearState(page);
  await page.goto(BASE + '#/planner?dest=invalid-a,invalid-b', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  const n1Text = await pinNoteText(page);
  check(tag + ' N1 移动端全部无效显示完整错误', n1Text.includes('不存在或尚未发布') && n1Text.includes('invalid-a') && n1Text.includes('invalid-b'), n1Text.slice(0, 100));
  const owN1 = await overflowPx(page);
  check(tag + ' N1 移动端错误页无溢出', owN1 === 0, owN1 + 'px');
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
  check(tag + ' N2 移动端点击生成不产生默认计划', (await page.locator('#plan-list').count()) === 0, (await page.evaluate(() => document.querySelector('#plan-result')?.textContent || '')).slice(0, 80));
  await page.click('#plan-result [data-act="clear-invalid"]');
  await page.waitForTimeout(500);
  check(tag + ' N3 移动端清除后 URL 干净', !page.url().includes('dest='), page.url());
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
  check(tag + ' N3 移动端清除后生成恢复（3 天）', (await page.locator('#plan-list li').count()) === 3, (await dayIds(page)).join(','));
  await page.screenshot({ path: SHOTS + 'c2a-invalid-390.png' });

  // —— N4：移动端部分无效 + 刷新
  await page.goto(BASE + '#/planner?dest=west-lake-hangzhou,invalid-a', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.waitForTimeout(500);
  const n4Text = await pinNoteText(page);
  check(tag + ' N4 移动端部分无效：西湖保留、无效提示', n4Text.includes('杭州西湖') && n4Text.includes('invalid-a'), n4Text.slice(0, 120));
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.waitForTimeout(500);
  check(tag + ' N4 移动端刷新后有效指定仍在', (await pinNames(page)).join(',') === '杭州西湖', page.url());
  const owN4 = await overflowPx(page);
  check(tag + ' N4 移动端部分无效页无溢出', owN4 === 0, owN4 + 'px');
  await ctx.close();
}

check('全程零控制台/页面错误', errors.length === 0, errors.join(' | ').slice(0, 300));
console.log('\nC2-A验收: ' + results.filter(Boolean).length + '/' + results.length + ' 通过');
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
