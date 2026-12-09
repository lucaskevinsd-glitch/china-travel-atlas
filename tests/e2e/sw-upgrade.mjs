/*
 * Service Worker 升级专项（C3-3；Chromium，真实 SW + 同端口双版本夹具）。
 * 夹具：默认用 tools/build-fixture.mjs 现场构建到临时目录（site-a 当前版本、site-b 当前版本+'-u'、
 * site-b-broken 缺 planner-edit.js、site-old git 9530f69 的 20261105f）；可用 CTA_FIXTURE_DIR
 * 指定已有夹具目录（须含上述四个子目录）。服务器为内置静态服务器（Cache-Control: no-store），
 * 同端口切换根目录模拟部署升级（同源才能模拟 SW 升级）。
 * 覆盖：D 正常升级（横幅确认→激活→旧缓存清理）；E 安装失败时旧版本仍可用 + 修复后可重试；
 * F 多客户端（确认页刷新、其他页只提示不强制刷新）；G 旧客户端 20261105f → 当前版本升级。
 * 端口：8128。截图：CTA_SHOTS_DIR 指定时保存。
 */
import { chromium } from 'playwright-core';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStaticServer, cacheState, swState, waitForControlled } from './sw-test-helpers.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = Number(process.env.CTA_PORT || 8128);
const SHOTS = process.env.CTA_SHOTS_DIR || '';
const results = [];
function check(name, ok, extra = '') { results.push(!!ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : '')); }
async function shot(page, name) { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name) }); }

let fxDir = process.env.CTA_FIXTURE_DIR || '';
let tmpDir = '';
if (!fxDir) {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cta-sw-upgrade-'));
  fxDir = tmpDir;
  const B = p => `node "${path.join(ROOT, 'tools/build-fixture.mjs')}"`;
  execSync(`${B()} --out "${path.join(fxDir, 'site-a')}" --force`, { cwd: ROOT, stdio: 'inherit' });
  const verA = (fs.readFileSync(path.join(fxDir, 'site-a/assets/js/config.js'), 'utf8').match(/assetV:\s*'([^']+)'/) || [])[1];
  execSync(`${B()} --out "${path.join(fxDir, 'site-b')}" --version ${verA}-u --force`, { cwd: ROOT, stdio: 'inherit' });
  execSync(`${B()} --out "${path.join(fxDir, 'site-b-broken')}" --version ${verA}-u --omit assets/js/services/planner-edit.js --force`, { cwd: ROOT, stdio: 'inherit' });
  execSync(`${B()} --out "${path.join(fxDir, 'site-old')}" --ref 9530f69 --force`, { cwd: ROOT, stdio: 'inherit' });
}
const SITE_A = path.join(fxDir, 'site-a');
const SITE_B = path.join(fxDir, 'site-b');
const SITE_BROKEN = path.join(fxDir, 'site-b-broken');
const SITE_OLD = path.join(fxDir, 'site-old');
for (const d of [SITE_A, SITE_B, SITE_BROKEN, SITE_OLD]) if (!fs.existsSync(d)) throw new Error('夹具缺失: ' + d);
const VER = (fs.readFileSync(path.join(SITE_A, 'assets/js/config.js'), 'utf8').match(/assetV:\s*'([^']+)'/) || [])[1];
const VER_U = VER + '-u';
const APP_A = 'cta-v1-' + VER + '-app';
const APP_B = 'cta-v1-' + VER_U + '-app';
const BASE = 'http://127.0.0.1:' + PORT;

const server = createStaticServer(PORT);
await server.start();
const browser = await chromium.launch();
const errs = [];
const consoleErrs = [];
function watch(page) {
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') consoleErrs.push(m.text()); });
}
async function assetV(page) { return page.evaluate(() => window.CTA && CTA.config.assetV); }
async function waitForWaiting(page, timeoutMs = 20000) {
  try {
    await page.waitForFunction(() => navigator.serviceWorker.getRegistration().then(r => !!(r && r.waiting)), null, { timeout: timeoutMs });
    return true;
  } catch { return false; }
}
/* 等待更新横幅可见（waiting 出现与横幅渲染之间有事件循环竞态，不能立即断言） */
async function waitForBanner(page, timeoutMs = 10000) {
  try {
    await page.waitForSelector('#update-banner:not([hidden])', { timeout: timeoutMs });
    return true;
  } catch { return false; }
}
/* 等待页面 assetV 变为指定版本；确认刷新会导航，evaluate 可能在导航中抛错，须重试而非单次断言 */
async function waitForAssetV(page, v, timeoutMs = 20000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try {
      if ((await assetV(page)) === v) return true;
    } catch { /* 导航中，继续等 */ }
    await page.waitForTimeout(300);
  }
  return false;
}

try {
  // ===== D 正常升级 + F 多客户端 =====
  {
    server.setRoot(SITE_A);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p1 = await ctx.newPage(); watch(p1);
    await p1.goto(BASE + '/#/', { waitUntil: 'domcontentloaded' });
    await p1.waitForSelector('.home-h1 h1', { timeout: 15000 });
    check('D1 A 版安装受控', await waitForControlled(p1, 15000));
    check('D2 A 版 assetV 正确', (await assetV(p1)) === VER, await assetV(p1));
    const p2 = await ctx.newPage(); watch(p2);
    await p2.goto(BASE + '/#/discover', { waitUntil: 'domcontentloaded' });
    await p2.waitForSelector('#discover-form', { timeout: 15000 });
    await p2.evaluate(() => { window.__noReload = 1; });
    check('F1 第二标签页打开发现页（A 版）', (await assetV(p2)) === VER);

    server.setRoot(SITE_B);
    await p1.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
    await p1.reload({ waitUntil: 'domcontentloaded' });
    await p1.waitForSelector('.home-h1 h1', { timeout: 15000 });
    const waiting = await waitForWaiting(p1);
    check('D3 部署 B 后新 SW 进入 waiting', waiting);
    const st = await cacheState(p1);
    check('D4 新缓存已安装', st.keys.includes(APP_B), st.keys.join(','));
    check('D5 激活前旧缓存仍在（旧版本保护）', st.keys.includes(APP_A), st.keys.join(','));
    check('D6 更新横幅显示', await waitForBanner(p1));
    await shot(p1, 'c33-update-banner-1440.png');
    await p1.setViewportSize({ width: 390, height: 844 });
    await shot(p1, 'c33-update-banner-390.png');
    await p1.setViewportSize({ width: 1440, height: 900 });
    const bannerText = await p1.textContent('#update-text');
    check('D7 横幅文案为“新版本已准备好”', bannerText.includes('新版本已准备好'), bannerText);

    await p1.click('#update-now');
    check('D8 确认后页面刷新到 B 版', await waitForAssetV(p1, VER_U));
    await p1.waitForSelector('.home-h1 h1', { timeout: 15000 });
    const st2 = await cacheState(p1);
    check('D9 激活后旧缓存已清理', !st2.keys.includes(APP_A) && !st2.keys.includes('cta-v1-' + VER + '-data'), st2.keys.join(','));
    check('D10 激活后新缓存生效', st2.keys.includes(APP_B));
    check('D11 升级后横幅隐藏', await p1.evaluate(() => document.getElementById('update-banner').hidden));

    check('F2 其他标签页未被强制刷新（标记仍在）', (await p2.evaluate(() => window.__noReload)) === 1);
    check('F3 其他标签页仍跑旧版 JS', (await assetV(p2)) === VER, await assetV(p2));
    const p2Banner = await p2.evaluate(() => !document.getElementById('update-banner').hidden);
    const p2Text = await p2.textContent('#update-text').catch(() => '');
    check('F4 其他标签页显示“已生效”横幅而非自动刷新', p2Banner && p2Text.includes('新版本已生效'), p2Text);
    await p2.click('#update-now');
    check('F5 其他标签页确认刷新后切到 B 版', await waitForAssetV(p2, VER_U));
    await p2.waitForSelector('#discover-form', { timeout: 15000 });
    await ctx.close();
  }

  // ===== E 安装失败：旧版本仍可用 + 修复后可重试 =====
  {
    server.setRoot(SITE_A);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const warnings = [];
    const p = await ctx.newPage(); watch(p);
    p.on('console', m => { if (m.type() === 'warning') warnings.push(m.text()); });
    await p.goto(BASE + '/#/', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.home-h1 h1', { timeout: 15000 });
    check('E1 A 版安装受控', await waitForControlled(p, 15000));

    server.setRoot(SITE_BROKEN);
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.home-h1 h1', { timeout: 15000 });
    // 等待安装尝试结束：installing 与 waiting 均为空（worker 变 redundant）
    let settled = false;
    for (let i = 0; i < 30; i++) {
      const s = await swState(p);
      if (!s.installing && !s.waiting) { settled = true; break; }
      await p.waitForTimeout(500);
    }
    check('E2 破损 B 版安装尝试结束且无 waiting worker', settled);
    const st = await cacheState(p);
    check('E3 失败后新缓存不存在（未完成安装不留残留）', !st.keys.includes(APP_B), st.keys.join(','));
    check('E4 失败后旧缓存仍在', st.keys.includes(APP_A), st.keys.join(','));
    const appAEntries = st.entries[APP_A] || [];
    check('E4b 旧缓存未被新版文件污染（无 ?v=新版 条目）', !appAEntries.some(u => u.includes('?v=' + VER_U)), 'n=' + appAEntries.length);
    check('E5 失败后页面仍可工作（首页渲染）', (await p.textContent('#app')).includes('中国旅行图鉴'));
    const diag = await p.evaluate(async (v) => {
      const diagCache = await caches.open('cta-v1-diag');
      const res = await diagCache.match('install-failure-' + v);
      return res ? await res.json() : null;
    }, VER_U);
    check('E6 安装失败有结构化诊断记录（指明缺失文件）', !!diag && JSON.stringify(diag.failed).includes('planner-edit.js'), diag ? JSON.stringify(diag.failed).slice(0, 100) : 'no-record');
    console.log('INFO 页面侧安装失败警告数=' + warnings.filter(w => w.includes('安装失败')).length + '（页面存活时才可观测，非必现）');
    check('E7 失败后无更新横幅（不提示不存在的版本）', await p.evaluate(() => document.getElementById('update-banner').hidden));
    await ctx.setOffline(true);
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.home-h1 h1', { timeout: 15000 });
    check('E8 失败后离线重载仍可用旧版外壳', (await assetV(p)) === VER && (await p.textContent('#app')).includes('中国旅行图鉴'), await assetV(p));
    await ctx.setOffline(false);

    server.setRoot(SITE_B);
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.home-h1 h1', { timeout: 15000 });
    check('E9 修复部署后可再次尝试升级（进入 waiting）', await waitForWaiting(p));
    check('E10 重试后横幅显示', await waitForBanner(p));
    await p.click('#update-now');
    check('E11 重试升级成功', await waitForAssetV(p, VER_U));
    await ctx.close();
  }

  // ===== G 旧客户端 20261105f → 当前版本 =====
  {
    server.setRoot(SITE_OLD);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const p = await ctx.newPage(); watch(p);
    await p.goto(BASE + '/#/', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.car-slide', { timeout: 15000 });
    check('G1 旧版 20261105f 安装受控', await waitForControlled(p, 15000));
    check('G2 旧版 assetV 为 20261105f', (await assetV(p)) === '20261105f', await assetV(p));
    const stOld = await cacheState(p);
    check('G3 旧版缓存键为旧式名 cta-v1-20261105f', stOld.keys.includes('cta-v1-20261105f'), stOld.keys.join(','));
    check('G4 旧版页面无更新横幅元素（旧 app.js 无此功能）', (await p.evaluate(() => !!document.getElementById('update-banner'))) === false);

    server.setRoot(SITE_A);
    await p.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.home-h1 h1', { timeout: 15000 });
    check('G5 部署新版后新 SW 进入 waiting', await waitForWaiting(p));
    const stMid = await cacheState(p);
    check('G6 升级等待中旧缓存仍在', stMid.keys.includes('cta-v1-20261105f'), stMid.keys.join(','));
    check('G7 升级等待中新缓存已安装', stMid.keys.includes(APP_A), stMid.keys.join(','));
    // 新页面（新版文件、旧 SW 控制）应显示横幅；点击确认完成升级
    check('G8 新版页面显示更新横幅', await waitForBanner(p));
    await p.click('#update-now');
    check('G9 确认后切到当前版本', await waitForAssetV(p, VER));
    await p.waitForSelector('.home-h1 h1', { timeout: 15000 });
    const stNew = await cacheState(p);
    check('G10 激活后旧式缓存键已清理', !stNew.keys.includes('cta-v1-20261105f'), stNew.keys.join(','));
    check('G11 激活后新缓存生效', stNew.keys.includes(APP_A));
    // 功能抽查：发现筛选、详情、规划生成
    await p.goto(BASE + '/#/discover?theme=nature', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('.dest-card', { timeout: 15000 });
    check('G12 升级后发现页筛选正常', (await p.locator('.dest-card').count()) > 0);
    await p.goto(BASE + '/#/dest/west-lake-hangzhou', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('article.detail h1', { timeout: 15000 });
    check('G13 升级后详情页正常', (await p.textContent('article.detail h1')).includes('西湖'));
    await ctx.close();
  }

  /* “Failed to load resource”是浏览器对破损夹具缺失文件/favicon 的网络层通知，属本套件预期情形；其余控制台错误不允许 */
  const realConsoleErrs = consoleErrs.filter(t => !t.includes('Failed to load resource'));
  console.log('INFO 网络类控制台通知（预期，破损夹具缺失文件/favicon）：' + (consoleErrs.length - realConsoleErrs.length) + ' 条');
  check('全程无未捕获页面错误', errs.length === 0, errs.slice(0, 3).join(' | '));
  check('全程无非网络类控制台错误', realConsoleErrs.length === 0, realConsoleErrs.slice(0, 3).join(' | '));
} finally {
  await browser.close().catch(() => {});
  await server.stop();
  if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
}
console.log('SW-UPGRADE SUMMARY: ' + results.filter(Boolean).length + '/' + results.length + ' passed (chromium)');
process.exit(results.every(Boolean) ? 0 : 1);
