/* C2-A 修正证据专项：生成阻断时 planTrip 调用 0 次（计数器包装验证）；三态刷新前后 URL/错误/指定顺序对照。
 * 独立于 c2a-accept 套件运行，结果不计入套件总数，避免重复计数。 */
import { firefox } from 'playwright-core';
const BASE = 'http://127.0.0.1:8130/';
let pass = 0, fail = 0;
function check(name, ok, detail = '') {
  if (ok) { pass++; console.log('OK ' + name + (detail ? ' — ' + detail : '')); }
  else { fail++; console.log('FAIL ' + name + (detail ? ' — ' + detail : '')); }
}
const browser = await firefox.launch();
async function freshPage(w, h) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  return { ctx, page, errors };
}
const pinNoteText = (page) => page.evaluate(() => document.querySelector('#pin-note')?.textContent || '');
const pinNames = (page) => page.evaluate(() => Array.from(document.querySelectorAll('#pin-list .pin-row a')).map(a => a.textContent.trim()));
const draftOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('cta.store.v1') || '{}').planDraft || null);
const installCounter = (page) => page.evaluate(() => {
  window.__planTripCalls = 0;
  const svc = window.CTA && window.CTA.plannerService;
  const orig = svc.planTrip;
  svc.planTrip = function (...args) { window.__planTripCalls++; return orig.apply(this, args); };
});
const tripCalls = (page) => page.evaluate(() => window.__planTripCalls);

/* —— A：全部无效 —— */
{
  const { ctx, page, errors } = await freshPage(1440, 900);
  await page.goto(BASE + '#/planner?dest=invalid-a,invalid-b', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  const urlBefore = page.url();
  const noteBefore = await pinNoteText(page);
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  const urlAfter = page.url();
  const noteAfter = await pinNoteText(page);
  check('A-刷新前 URL 含两无效 ID', urlBefore.includes('dest=invalid-a,invalid-b'), urlBefore);
  check('A-刷新后 URL 不变', urlAfter === urlBefore, urlAfter);
  check('A-刷新前错误显示两无效 ID', noteBefore.includes('invalid-a') && noteBefore.includes('invalid-b') && noteBefore.includes('不存在或尚未发布'), noteBefore.slice(0, 80));
  check('A-刷新后错误仍显示两无效 ID', noteAfter.includes('invalid-a') && noteAfter.includes('invalid-b') && noteAfter.includes('不存在或尚未发布'), noteAfter.slice(0, 80));
  await installCounter(page);
  const draftBefore = await draftOf(page);
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
  check('A-点击生成后 planTrip 调用 0 次', (await tripCalls(page)) === 0, 'calls=' + await tripCalls(page));
  check('A-点击生成后无行程列表', (await page.locator('#plan-list').count()) === 0, 'plan-list=' + await page.locator('#plan-list').count());
  check('A-点击生成后未写入草案', JSON.stringify(await draftOf(page)) === JSON.stringify(draftBefore), 'draft=' + JSON.stringify(await draftOf(page)));
  await page.click('#plan-result [data-act="clear-invalid"]');
  await page.waitForTimeout(500);
  check('A-清除后 URL 干净', !page.url().includes('dest='), page.url());
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
  check('A-清除后点击生成 planTrip 调用 1 次（对照：计数器有效）', (await tripCalls(page)) === 1, 'calls=' + await tripCalls(page));
  check('A-清除后生成 3 天行程', (await page.locator('#plan-list li').count()) === 3, 'li=' + await page.locator('#plan-list li').count());
  check('A-全程零控制台/页面错误', errors.length === 0, JSON.stringify(errors));
  await ctx.close();
}
/* —— B：部分无效 —— */
{
  const { ctx, page, errors } = await freshPage(1440, 900);
  await page.goto(BASE + '#/planner?dest=west-lake-hangzhou,invalid-a,forbidden-b', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.waitForTimeout(500);
  const urlBefore = page.url();
  const noteBefore = await pinNoteText(page);
  const pinsBefore = await pinNames(page);
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.waitForTimeout(500);
  const urlAfter = page.url();
  const noteAfter = await pinNoteText(page);
  const pinsAfter = await pinNames(page);
  check('B-刷新前 URL 回写为仅有效 ID', urlBefore.includes('dest=west-lake-hangzhou') && !urlBefore.includes('invalid-a') && !urlBefore.includes('forbidden-b'), urlBefore);
  check('B-刷新后 URL 不变', urlAfter === urlBefore, urlAfter);
  check('B-刷新前西湖在列且两无效 ID 有提示', noteBefore.includes('杭州西湖') && noteBefore.includes('invalid-a') && noteBefore.includes('forbidden-b'), noteBefore.slice(0, 100));
  check('B-刷新后西湖仍在指定列表', pinsAfter.join(',') === '杭州西湖' && noteAfter.includes('杭州西湖'), pinsAfter.join(','));
  check('B-刷新前后指定顺序一致', JSON.stringify(pinsBefore) === JSON.stringify(pinsAfter), JSON.stringify(pinsBefore) + ' -> ' + JSON.stringify(pinsAfter));
  await installCounter(page);
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
  check('B-点击生成 planTrip 调用 1 次（仅有效 ID 进入生成器）', (await tripCalls(page)) === 1, 'calls=' + await tripCalls(page));
  const day1 = await page.evaluate(() => document.querySelector('#plan-list li a')?.getAttribute('href') || '');
  check('B-生成首日为西湖', day1.includes('west-lake-hangzhou'), day1);
  check('B-全程零控制台/页面错误', errors.length === 0, JSON.stringify(errors));
  await ctx.close();
}
/* —— C：全部有效 —— */
{
  const { ctx, page, errors } = await freshPage(1440, 900);
  await page.goto(BASE + '#/planner?dest=yalong-bay,forbidden-city,west-lake-hangzhou', { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.waitForTimeout(500);
  const urlBefore = page.url();
  const pinsBefore = await pinNames(page);
  await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForSelector('#plan-form', { timeout: 15000 });
  await page.waitForTimeout(500);
  const urlAfter = page.url();
  const pinsAfter = await pinNames(page);
  check('C-刷新前 URL 为三有效 ID', urlBefore.includes('dest=yalong-bay,forbidden-city,west-lake-hangzhou'), urlBefore);
  check('C-刷新后 URL 不变', urlAfter === urlBefore, urlAfter);
  check('C-刷新前指定顺序为亚龙湾/故宫/西湖', pinsBefore.join(',') === '亚龙湾,故宫博物院,杭州西湖', pinsBefore.join(','));
  check('C-刷新后指定顺序不变', JSON.stringify(pinsBefore) === JSON.stringify(pinsAfter), JSON.stringify(pinsAfter));
  check('C-刷新后无错误提示', !(await pinNoteText(page)).includes('不存在或尚未发布'), (await pinNoteText(page)).slice(0, 60));
  await installCounter(page);
  await page.click('#plan-form button[type="submit"]');
  await page.waitForTimeout(900);
  check('C-点击生成 planTrip 调用 1 次', (await tripCalls(page)) === 1, 'calls=' + await tripCalls(page));
  const days = await page.evaluate(() => Array.from(document.querySelectorAll('#plan-list li a')).map(a => a.getAttribute('href').split('/').pop()));
  check('C-生成首三日为亚龙湾/故宫/西湖', days.slice(0, 3).join(',') === 'yalong-bay,forbidden-city,west-lake-hangzhou', days.join(','));
  check('C-全程零控制台/页面错误', errors.length === 0, JSON.stringify(errors));
  await ctx.close();
}
await browser.close();
console.log(`EVIDENCE SUMMARY: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
