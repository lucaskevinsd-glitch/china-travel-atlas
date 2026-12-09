#!/usr/bin/env node
/* 隔离测试站点夹具构建器（C3-3；零依赖）。
 * 从工作树或指定 git 提交复制站点文件，生成可独立启动的静态站点副本，
 * 供 Service Worker 离线/升级测试使用（A/B 双版本、故障注入）。
 * 用法: node tools/build-fixture.mjs --out <dir> [--ref <git-ref>] [--version <ver>]
 *        [--omit <path>]... [--force]
 *   --out     目标目录（必填）
 *   --ref     从该 git 引用取文件（默认工作树）；如 9530f69（线上 20261105f 基线）
 *   --version 改写三处版本号为 <ver>（config.js assetV、sw.js VERSION/AV、index.html ?v=），
 *             改写后自检：旧版残留 0、新版三处均存在
 *   --omit    从副本中删除指定文件（可重复；故障注入用，如 assets/js/services/planner-edit.js）
 *   --force   目标目录已存在时先删除再重建
 * 退出码: 0 成功；1 失败（参数错误、git 失败、自检失败）。
 * 注意：只复制站点运行所需文件（index.html、sw.js、manifest.json、assets/、data/），
 * 不复制 tests/、docs/、tools/ 与 .git；不修改工作树。
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE_PATHS = ['index.html', 'sw.js', 'manifest.json', 'assets', 'data'];

function fail(msg) { console.error('build-fixture: ' + msg); process.exit(1); }

const args = process.argv.slice(2);
let out = null, ref = null, version = null, force = false;
const omits = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--out') out = args[++i];
  else if (a === '--ref') ref = args[++i];
  else if (a === '--version') version = args[++i];
  else if (a === '--omit') omits.push(args[++i]);
  else if (a === '--force') force = true;
  else fail('未知参数: ' + a + '（用法见文件头注释）');
}
if (!out) fail('缺少 --out <dir>');
if (existsSync(out)) {
  if (!force) fail('目标目录已存在: ' + out + '（加 --force 覆盖）');
  rmSync(out, { recursive: true, force: true });
}
mkdirSync(out, { recursive: true });

if (ref) {
  try {
    execSync(`git archive ${ref} ${SITE_PATHS.join(' ')} | tar -x -C ${out}`, { cwd: root, stdio: ['ignore', 'ignore', 'pipe'] });
  } catch (e) {
    fail('git archive 失败（ref=' + ref + '）：' + (e.stderr ? String(e.stderr).trim() : e.message));
  }
} else {
  for (const p of SITE_PATHS) {
    const src = join(root, p);
    if (!existsSync(src)) fail('工作树缺文件: ' + p);
    cpSync(src, join(out, p), { recursive: true });
  }
}

for (const p of omits) {
  const target = join(out, p);
  if (!existsSync(target)) fail('--omit 文件不存在: ' + p);
  rmSync(target, { recursive: true, force: true });
}

let oldVer = null;
if (version) {
  const cfgPath = join(out, 'assets/js/config.js');
  const cfg = readFileSync(cfgPath, 'utf8');
  const m = cfg.match(/assetV:\s*'([^']+)'/);
  if (!m) fail('无法从副本 config.js 读取 assetV');
  oldVer = m[1];
  if (oldVer === version) fail('--version 与当前版本相同: ' + version);
  const files = ['assets/js/config.js', 'sw.js', 'index.html'];
  for (const f of files) {
    const p = join(out, f);
    const text = readFileSync(p, 'utf8');
    if (!text.includes(oldVer)) fail('改写前自检失败：' + f + ' 不含旧版本 ' + oldVer);
    writeFileSync(p, text.split(oldVer).join(version));
  }
  for (const f of files) {
    const text = readFileSync(join(out, f), 'utf8');
    /* 先去掉新版本再查旧版：新版本可能以旧版为前缀（如 20261116c-u 含 20261116c），直接查会误报 */
    if (text.split(version).join('').includes(oldVer)) fail('改写后自检失败：' + f + ' 仍含旧版本 ' + oldVer);
    if (!text.includes(version)) fail('改写后自检失败：' + f + ' 不含新版本 ' + version);
  }
}

function countFiles(dir) {
  let n = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    n += e.isDirectory() ? countFiles(join(dir, e.name)) : 1;
  }
  return n;
}
const totalBytes = (function sum(dir) {
  let s = 0;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    s += e.isDirectory() ? sum(join(dir, e.name)) : statSync(join(dir, e.name)).size;
  }
  return s;
})(out);
console.log('fixture built: ' + out);
console.log('  source: ' + (ref ? 'git ' + ref : 'working tree'));
console.log('  files: ' + countFiles(out) + ', bytes: ' + totalBytes);
if (version) console.log('  version: ' + oldVer + ' -> ' + version + '（三处一致，旧版残留 0）');
if (omits.length) console.log('  omitted: ' + omits.join(', '));
