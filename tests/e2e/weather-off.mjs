/*
 * 天气关闭降级测试：CTA.config.features.weatherEnabled 已为 false，
 * 断言详情页主体完整渲染、天气区块不存在（功能已整体移除，C3-0 确认）、
 * 收藏与规划入口可用、无页面错误。
 * 运行：以仓库根目录启动 http.server 8126（真实仓库即可，配置本身已关天气；
 * 旧夹具 /tmp/cta-wxoff-site 已丢失，见 C3-0 P2-17）。Firefox 真实 HTTP 运行。
 * 注意：目的地 seasonNotes/transportNotes 中“天气”二字属正当旅行提示（如“以出行前预报为准”），
 * 不是天气功能承诺；本测试只断言天气功能 DOM 与“不可用”文案不存在，不做全文“天气”排除。
 */
import { firefox } from 'playwright-core';
const BASE = 'http://127.0.0.1:8126';
const results = [];
function check(name, ok, extra = '') { results.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); }
const browser = await firefox.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
await page.goto(BASE + '/#/dest/zhangjiajie-national-forest-park');
await page.waitForSelector('article.detail h1');
await page.waitForTimeout(400);
const t = await page.textContent('article.detail');
check('天气关闭时详情标题与简介完整', t.includes('张家界国家森林公园') && t.includes('石英砂岩峰柱'));
const weatherDom = await page.locator('.weather-box, .weather-off, [data-weather], #weather-box').count();
check('天气区块不存在（功能已整体移除）', weatherDom === 0, 'weather DOM count=' + weatherDom);
check('详情页无“天气不可用”类文案', !t.includes('天气暂不可用') && !t.includes('天气不可用') && !t.includes('天气数据'));
check('天气关闭时收藏按钮可用', (await page.locator('.detail-actions .fav-btn').count()) === 1);
await page.click('.detail-actions .fav-btn');
check('天气关闭时收藏操作生效', (await page.textContent('.detail-actions .fav-btn')).includes('已收藏'));
check('天气关闭时规划入口存在', (await page.locator('a[href*="#/planner"]').count()) >= 1);
check('全程无未捕获页面错误', errs.length === 0, errs.join(';').slice(0, 200));
console.log('WEATHER-OFF SUMMARY: ' + results.filter(Boolean).length + '/' + results.length + ' passed');
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
