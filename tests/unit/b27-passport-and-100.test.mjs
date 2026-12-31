import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..', '..');

function loadStore(storageImpl) {
  const ctx = { window: {}, localStorage: storageImpl };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/js/store.js'), 'utf8'), ctx);
  return ctx.CTA.store;
}

test('B26/B27/B42 正式索引不变量：>= 150 处正式目的地、覆盖全部 31 省且每省 >= 2、坐标与本地图齐全', () => {
  const idx = JSON.parse(fs.readFileSync(path.join(root, 'data/destinations-index.json'), 'utf8'));
  assert.ok(idx.length >= 150, '期望 >= 150 处，实际 ' + idx.length);
  const byProv = new Map();
  for (const d of idx) {
    assert.ok(d.id && d.name && d.province, '缺少基础字段: ' + d.id);
    assert.equal(typeof d.location?.lat, 'number', '缺少 lat: ' + d.id);
    assert.equal(typeof d.location?.lng, 'number', '缺少 lng: ' + d.id);
    assert.ok(d.coverFull && fs.existsSync(path.join(root, d.coverFull)), '缺少全图: ' + d.coverFull);
    assert.ok(d.coverThumb && fs.existsSync(path.join(root, d.coverThumb)), '缺少缩略图: ' + d.coverThumb);
    byProv.set(d.province, (byProv.get(d.province) || 0) + 1);
  }
  assert.equal(byProv.size, 31, '应覆盖 31 个省级地区');
  for (const [prov, cnt] of byProv) {
    assert.ok(cnt >= 2, prov + ' 少于 2 处: ' + cnt);
  }
});

test('B27 旅行护照已去过 API：切换持久化、不污染收藏、存储异常时安全降级', () => {
  const mem = new Map();
  const mockLs = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k),
  };
  const store = loadStore(mockLs);
  assert.deepEqual(Array.from(store.getVisited()), []);
  assert.equal(store.isVisited('huangshan'), false);
  assert.equal(store.toggleVisited('huangshan'), true);
  assert.equal(store.isVisited('huangshan'), true);
  assert.deepEqual(Array.from(store.getFavorites()), []);
  assert.equal(store.toggleVisited('huangshan'), false);
  assert.deepEqual(Array.from(store.getVisited()), []);

  const brokenStore = loadStore({
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
  });
  assert.deepEqual(Array.from(brokenStore.getVisited()), []);
  assert.equal(brokenStore.toggleVisited('huangshan'), true);
});

test('B28 个人旅行数据导出/导入备份：合并去重且拦截非法格式', () => {
  const mem = new Map();
  const mockLs = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k),
  };
  const store = loadStore(mockLs);
  store.toggleFavorite('west-lake-hangzhou');
  store.toggleVisited('huangshan');
  const exported = store.exportUserData();
  assert.equal(exported.schema, 'cta.backup.v1');
  assert.deepEqual(Array.from(exported.favorites), ['west-lake-hangzhou']);
  assert.deepEqual(Array.from(exported.visited), ['huangshan']);

  const resMerge = store.importUserData(JSON.stringify({
    schema: 'cta.backup.v1',
    favorites: ['west-lake-hangzhou', 'jiuzhaigou'],
    visited: ['temple-of-heaven'],
    savedPlans: [],
  }));
  assert.equal(resMerge.ok, true);
  assert.equal(resMerge.favorites, 2);
  assert.equal(resMerge.visited, 2);
  assert.equal(store.importUserData('not-json').ok, false);
  assert.equal(store.importUserData({ schema: 'wrong' }).ok, false);
});

test('B33 目的地个人旅行备忘录：读写、清空及随备份合并导入', () => {
  const mem = new Map();
  const mockLs = {
    getItem: k => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k),
  };
  const store = loadStore(mockLs);
  assert.equal(store.getNote('huangshan'), '');
  assert.equal(store.setNote('huangshan', '早起看光明顶日出'), true);
  assert.equal(store.getNote('huangshan'), '早起看光明顶日出');
  const exp = store.exportUserData();
  assert.equal(exp.notes.huangshan, '早起看光明顶日出');
  store.importUserData({ schema: 'cta.backup.v1', favorites: [], visited: [], savedPlans: [], notes: { huangshan: '不覆盖已有', jiuzhaigou: '秋季看彩林' } });
  assert.equal(store.getNote('huangshan'), '早起看光明顶日出');
  assert.equal(store.getNote('jiuzhaigou'), '秋季看彩林');
  store.setNote('huangshan', '   ');
  assert.equal(store.getNote('huangshan'), '');
});

test('B44 指定目的地直线距离顺路排序：首站固定、最近邻重排减少折返、缺坐标项保留在末尾', () => {
  const ctx = { window: {} };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'assets/js/services/planner-geo.js'), 'utf8'), ctx);
  const geo = ctx.CTA.plannerGeo;
  const coords = {
    beijing: { lat: 39.9, lng: 116.4 },
    sanya: { lat: 18.25, lng: 109.5 },
    tianjin: { lat: 39.13, lng: 117.2 },
    guilin: { lat: 25.27, lng: 110.29 },
  };
  const r = geo.optimizePinOrder(['beijing', 'sanya', 'tianjin', 'guilin'], coords);
  assert.equal(r.changed, true);
  assert.deepEqual(Array.from(r.order), ['beijing', 'tianjin', 'guilin', 'sanya']);
  assert.ok(r.savedKm > 1000, '期望减少 > 1000km 折返，实际 ' + r.savedKm);

  const rMissing = geo.optimizePinOrder(['beijing', 'unknown-id', 'sanya', 'tianjin'], coords);
  assert.deepEqual(Array.from(rMissing.order), ['beijing', 'tianjin', 'sanya', 'unknown-id']);

  const rShort = geo.optimizePinOrder(['beijing', 'sanya'], coords);
  assert.equal(rShort.changed, false);
  assert.deepEqual(Array.from(rShort.order), ['beijing', 'sanya']);
});
