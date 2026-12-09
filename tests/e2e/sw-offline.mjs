/*
 * Service Worker 离线专项（C3-3 重写；Chromium，真实 SW + 真实离线切换）。
 * 夹具：默认用 tools/build-fixture.mjs 现场构建到临时目录（每次运行重建，不依赖 /tmp 旧内容）；
 * 可用 CTA_FIXTURE 指定已有夹具目录。服务器为内置静态服务器（Cache-Control: no-store，
 * 确保离线行为只来自 SW Cache Storage 而非浏览器 HTTP 缓存）。
 * 覆盖：A 首次安装与离线重载；B 已访问详情页离线访问 + 未访问详情页明确提示；
 * C 图片运行时缓存、404 不入缓存、FIFO 淘汰上限；D 浏览器关闭重开后离线访问。
 * 端口：8127（不与回归服务器 8130/8124/8125/8126 冲突）。截图：CTA_SHOTS_DIR 指定时保存。
 */
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStaticServer, cacheState, waitForControlled } from './sw-test-helpers.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = Number(process.env.CTA_PORT || 8127);
const SHOTS = process.env.CTA_SHOTS_DIR || '';
const results = [];
function check(name, ok, extra = '') { results.push(!!ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); }
async function shot(page, name) { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name) }); }

let fixture = process.env.CTA_FIXTURE || '';
let tmpDir = '';
if (!fixture) {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cta-sw-offline-'));
  fixture = path.join(tmpDir, 'site');
  execSync(`node "${path.join(ROOT, 'tools/build-fixture.mjs')}" --out "${fixture}" --force`, { cwd: ROOT, stdio: 'inherit' });
}
const VER = (fs.readFileSync(path.join(fixture, 'assets/js/config.js'), 'utf8').match(/assetV:\s*'([^']+)'/) || [])[1];
if (!VER) throw new Error('无法从夹具 config.js 读取 assetV');
const APP_CACHE = 'cta-v1-' + VER + '-app';
const DATA_CACHE = 'cta-v1-' + VER + '-data';
const IMG_CACHE = 'cta-v1-img';
const BASE = 'http://127.0.0.1:' + PORT;

const server = createStaticServer(PORT);
server.setRoot(fixture);
await server.start();
const browser = await chromium.launch();
const errs = [];
const consoleErrs = [];
let page, ctx;
try {
  ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  page = await ctx.newPage();
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') consoleErrs.push(m.text()); });

  // A 首次安装与离线重载
  await page.goto(BASE + '/#/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.home-h1 h1', { timeout: 15000 });
  const controlled = await waitForControlled(page, 15000);
  check('A1 首次安装后 SW 激活且页面受控', controlled);
  /* 首访时图片在 SW 接管前已直接走网络加载，未进 SW 缓存（SW 生命周期固有特性，非缺陷）；
   * 在线重载一次使图片经受控 SW 加载入缓存，再断网（真实用户浏览路径；外壳本身不依赖此次重载） */
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => { const img = document.querySelector('.car-slide img'); return img && img.naturalWidth > 0; }, null, { timeout: 15000 });
  const st1 = await cacheState(page);
  check('A2 APP 缓存键存在', st1.keys.includes(APP_CACHE), st1.keys.join(','));
  const appEntries = st1.entries[APP_CACHE] || [];
  check('A3 APP 预缓存 27 项（含 index.html）', appEntries.length === 27 && appEntries.some(u => u.endsWith('/index.html')), 'n=' + appEntries.length);
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.home-h1 h1', { timeout: 15000 });
  const offlineHome = await page.textContent('#app');
  check('A4 离线重载首页渲染真实内容（非 503 文本）', offlineHome.includes('中国旅行图鉴') && !offlineHome.includes('离线：请检查网络'), offlineHome.slice(0, 30));
  check('A5 离线提示可见', await page.evaluate(() => !document.getElementById('offline-tip').hidden));
  await shot(page, 'c33-offline-home-390.png');
  await ctx.setOffline(false);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.home-h1 h1', { timeout: 15000 });
  check('A6 恢复网络后首页正常、离线提示隐藏', await page.evaluate(() => document.getElementById('offline-tip').hidden));

  // B 详情页分片离线（A/B 在 first-batch，C 在 batch2-drafts）
  await page.goto(BASE + '/#/dest/zhangjiajie-national-forest-park', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('article.detail h1', { timeout: 15000 });
  check('B1 在线打开详情 A（张家界）', (await page.textContent('article.detail h1')).includes('张家界'));
  await page.goto(BASE + '/#/dest/west-lake-hangzhou', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('article.detail h1', { timeout: 15000 });
  check('B2 在线打开详情 B（西湖）', (await page.textContent('article.detail h1')).includes('西湖'));
  const st2 = await cacheState(page);
  const dataEntries = st2.entries[DATA_CACHE] || [];
  check('B3 访问后 first-batch 分片已入 DATA 缓存', dataEntries.some(u => u.includes('/data/destinations/first-batch.json')), dataEntries.map(u => u.split('/').pop()).join(','));
  await ctx.setOffline(true);
  await page.goto(BASE + '/#/dest/zhangjiajie-national-forest-park', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('article.detail h1', { timeout: 15000 });
  check('B4 离线重开详情 A 仍渲染', (await page.textContent('article.detail h1')).includes('张家界'));
  await page.goto(BASE + '/#/dest/west-lake-hangzhou', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('article.detail h1', { timeout: 15000 });
  check('B5 离线重开详情 B 仍渲染', (await page.textContent('article.detail h1')).includes('西湖'));
  await shot(page, 'c33-offline-detail-390.png');
  await page.goto(BASE + '/#/dest/wuzhen', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#app h1', { timeout: 15000 });
  const cH1 = await page.textContent('#app h1');
  const cBody = await page.textContent('#app');
  check('B6 离线未访问详情 C 明确提示“暂时无法加载”（非“未找到”）', cH1 === '暂时无法加载' && cBody.includes('离线状态'), 'h1=' + cH1);
  check('B7 离线未访问详情 C 无伪造内容（无画廊/无目的地正文）', !(await page.locator('.gallery').count()) && !cBody.includes('乌镇'), 'gallery=' + await page.locator('.gallery').count());
  await shot(page, 'c33-offline-detail-unvisited-390.png');
  await ctx.setOffline(false);
  /* 注意：页面已在 #/dest/wuzhen，同 hash 的 goto 不触发重渲染，须 reload */
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('article.detail h1', { timeout: 15000 });
  check('B8 恢复网络后详情 C 正常打开', (await page.textContent('article.detail h1')).includes('乌镇'));
  const st3 = await cacheState(page);
  check('B9 访问后 batch2-drafts 分片已入 DATA 缓存', (st3.entries[DATA_CACHE] || []).some(u => u.includes('/data/destinations/batch2-drafts.json')));

  // C 图片运行时缓存
  await page.goto(BASE + '/#/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.car-slide img', { timeout: 15000 });
  await page.waitForTimeout(800);
  const st4 = await cacheState(page);
  const imgEntries = st4.entries[IMG_CACHE] || [];
  check('C1 首页图片已入 IMG 缓存', imgEntries.length >= 1, 'n=' + imgEntries.length);
  const heroUrl = imgEntries.find(u => u.includes('/assets/img/hero/')) || imgEntries[0];
  await ctx.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForSelector('.car-slide img', { timeout: 15000 });
  const heroW = await page.evaluate(() => { const img = document.querySelector('.car-slide.on img, .car-slide img'); return img ? img.naturalWidth : -1; });
  check('C2 离线重载首页轮播图正常显示（naturalWidth>0）', heroW > 0, 'naturalWidth=' + heroW);
  await ctx.setOffline(false);
  const notFoundCached = await page.evaluate(async () => {
    const res = await fetch('/assets/img/hero/does-not-exist-cta.webp');
    if (res.ok) return 'unexpected-200';
    const c = await caches.open('cta-v1-img');
    return !!(await c.match('/assets/img/hero/does-not-exist-cta.webp'));
  });
  check('C3 404 图片不写入 IMG 缓存', notFoundCached === false, String(notFoundCached));
  // FIFO 淘汰：拉取 90 张不同真实图片，缓存须封顶 80 条且最旧条目被淘汰
  const imgUrls = await page.evaluate(async () => {
    const idx = await (await fetch('data/destinations-index.json?v=' + window.CTA.config.assetV)).json();
    const urls = [];
    for (const d of idx) { if (d.coverThumb) urls.push(d.coverThumb); if (d.coverFull) urls.push(d.coverFull); }
    const heroes = await (await fetch('data/heroes.json?v=' + window.CTA.config.assetV)).json();
    for (const h of heroes) { if (h.src) urls.push(h.src); }
    return [...new Set(urls)].slice(0, 90);
  });
  check('C4 淘汰测试用图片 URL 充足（≥85 张）', imgUrls.length >= 85, 'n=' + imgUrls.length);
  await page.evaluate(async (urls) => {
    for (const u of urls) { try { const r = await fetch(u); await r.arrayBuffer(); } catch (e) { /* 单张失败不中断 */ } }
  }, imgUrls);
  const st5 = await cacheState(page);
  const imgAfter = st5.entries[IMG_CACHE] || [];
  check('C5 IMG 缓存封顶 80 条（FIFO 淘汰生效）', imgAfter.length === 80, 'n=' + imgAfter.length);
  check('C6 最旧条目已被淘汰（早先缓存的轮播图不在缓存内）', heroUrl ? !imgAfter.includes(heroUrl) : false, heroUrl ? heroUrl.split('/').pop() : 'no-hero');
  check('C7 最后拉取的图片在缓存内', imgAfter.includes(new URL(imgUrls[imgUrls.length - 1], BASE).href));

  /* “Failed to load resource”是浏览器对离线请求/404 探针的网络层通知，本套件主动制造这两类情形，预期出现；其余控制台错误不允许 */
  const realConsoleErrs = consoleErrs.filter(t => !t.includes('Failed to load resource'));
  console.log('INFO 网络类控制台通知（预期，离线请求/404 探针/favicon）：' + (consoleErrs.length - realConsoleErrs.length) + ' 条');
  check('全程无未捕获页面错误', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('全程无非网络类控制台错误', realConsoleErrs.length === 0, realConsoleErrs.slice(0, 3).join(' | '));
} finally {
  if (page) await page.close().catch(() => {});
  if (ctx) await ctx.close().catch(() => {});
  await browser.close().catch(() => {});
}

// D 浏览器关闭重开后离线访问（持久化 profile）
{
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cta-sw-profile-'));
  const errs2 = [];
  let ctx2 = await chromium.launchPersistentContext(profileDir, { viewport: { width: 390, height: 844 } });
  let p2 = await ctx2.newPage();
  p2.on('pageerror', e => errs2.push(String(e)));
  await p2.goto(BASE + '/#/', { waitUntil: 'domcontentloaded' });
  await p2.waitForSelector('.home-h1 h1', { timeout: 15000 });
  const ok1 = await waitForControlled(p2, 15000);
  check('D1 持久化上下文首次安装受控', ok1);
  await ctx2.close();
  ctx2 = await chromium.launchPersistentContext(profileDir, { viewport: { width: 390, height: 844 } });
  p2 = await ctx2.newPage();
  p2.on('pageerror', e => errs2.push(String(e)));
  await ctx2.setOffline(true);
  await p2.goto(BASE + '/#/', { waitUntil: 'domcontentloaded' });
  await p2.waitForSelector('.home-h1 h1', { timeout: 15000 });
  const t = await p2.textContent('#app');
  check('D2 关闭重开后离线打开首页仍渲染', t.includes('中国旅行图鉴') && !t.includes('离线：请检查网络'));
  check('D3 持久化场景无页面错误', errs2.length === 0, errs2.slice(0, 2).join(' | '));
  await ctx2.close();
  fs.rmSync(profileDir, { recursive: true, force: true });
}

await server.stop();
if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('SW-OFFLINE SUMMARY: ' + results.filter(Boolean).length + '/' + results.length + ' passed (chromium)');
process.exit(results.every(Boolean) ? 0 : 1);
