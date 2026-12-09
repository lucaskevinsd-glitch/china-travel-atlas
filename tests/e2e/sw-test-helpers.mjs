/* SW 测试共享工具（C3-3；不是测试套件，不单独运行）。
 * 提供：可切换根目录的静态服务器（Cache-Control: no-store，确保离线行为只来自
 * Service Worker Cache Storage 而非浏览器 HTTP 缓存）与缓存/SW 状态检查函数。
 * 用法：import { createStaticServer, cacheState, swState } from './sw-test-helpers.mjs';
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8',
};

export function createStaticServer(port) {
  let root = null;
  const server = http.createServer((req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
      const file = path.join(root, rel);
      if (!file.startsWith(path.resolve(root))) { res.writeHead(403); res.end(); return; }
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not found'); return; }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'text/plain' }); res.end('server error');
    }
  });
  return {
    url: 'http://127.0.0.1:' + port,
    setRoot(dir) { root = path.resolve(dir); },
    start() { return new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); }); },
    stop() { return new Promise(resolve => server.close(resolve)); },
  };
}

/* 返回 { keys, entries: {cacheName: [url, ...]} }；entries 的 URL 为完整绝对地址 */
export async function cacheState(page) {
  return page.evaluate(async () => {
    const keys = await caches.keys();
    const entries = {};
    for (const k of keys) {
      const c = await caches.open(k);
      entries[k] = (await c.keys()).map(r => r.url);
    }
    return { keys, entries };
  });
}

/* 返回 { hasController, active: state|null, waiting: state|null, installing: state|null } */
export async function swState(page) {
  return page.evaluate(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return { hasController: !!navigator.serviceWorker.controller, active: null, waiting: null, installing: null };
    return {
      hasController: !!navigator.serviceWorker.controller,
      active: reg.active ? reg.active.state : null,
      waiting: reg.waiting ? reg.waiting.state : null,
      installing: reg.installing ? reg.installing.state : null,
    };
  });
}

/* 等待 SW 处于激活且页面受控（controller 非空）；超时返回 false */
export async function waitForControlled(page, timeoutMs = 15000) {
  try {
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: timeoutMs });
    return true;
  } catch { return false; }
}

/* 等待指定缓存键出现；超时返回 false */
export async function waitForCacheKey(page, key, timeoutMs = 15000) {
  try {
    await page.waitForFunction(async (k) => (await caches.keys()).includes(k), key, { timeout: timeoutMs });
    return true;
  } catch { return false; }
}
