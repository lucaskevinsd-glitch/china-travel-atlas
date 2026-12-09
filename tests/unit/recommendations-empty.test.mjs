/* C2-B-2：42 个正式目的地推荐空层全查——空层说明的数据依据（算法与权重未改，空层分布应与 B5 基线一致）。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const geo = require('../../assets/js/services/planner-geo.js');
const rec = require('../../assets/js/services/recommendations.js');

/* 真实索引数据（与产品同源）与真实标签。 */
const index = JSON.parse(readFileSync(new URL('../../data/destinations-index.json', import.meta.url), 'utf8'));
const themesDoc = JSON.parse(readFileSync(new URL('../../data/themes.json', import.meta.url), 'utf8'));
const labels = { themes: {}, types: {} };
themesDoc.themes.forEach(t => { labels.themes[t.id] = t.label; });
themesDoc.types.forEach(t => { labels.types[t.id] = t.label; });

const all = index.map(d => ({ id: d.id, name: d.name, r: rec.getRecommendations(index, d.id, geo, labels) }));

test('C2-B-2-1 全部正式目的地均可算推荐（三层均有结果数组）', () => {
  assert.ok(all.length >= 42, '正式目的地应至少 42 条，当前 ' + all.length);
  all.forEach(x => {
    assert.ok(Array.isArray(x.r.nearby) && Array.isArray(x.r.similar) && Array.isArray(x.r.extended), x.id);
  });
});

test('C2-B-2-2 每个 M1 为空者最近邻确实 >300km（规则未放宽）', () => {
  const empty = all.filter(x => x.r.nearby.length === 0);
  empty.forEach(x => {
    const cur = index.find(d => d.id === x.id);
    const cc = geo.coordOf(cur);
    const nearest = index.filter(d => d.id !== x.id)
      .map(d => geo.haversineKm(cc, geo.coordOf(d))).filter(k => k != null).sort((a, b) => a - b)[0];
    assert.ok(nearest > 300, x.id + ' 最近邻 ' + nearest + 'km 应 >300km');
  });
});

test('C2-B-2-3 M2 为空 0 条（相似体验层总有结果）', () => {
  const empty = all.filter(x => x.r.similar.length === 0);
  assert.equal(empty.length, 0, 'M2 为空名单：' + empty.map(x => x.id).join(','));
});

test('C2-B-2-4 M3 为空比例受控且不越界', () => {
  const empty = all.filter(x => x.r.extended.length === 0);
  assert.ok(empty.length <= Math.ceil(all.length * 0.25), 'M3 为空数量异常：' + empty.length + '/' + all.length);
});

test('C2-B-2-5 无目的地三层全空（至少 M2 有结果，推荐区总有内容）', () => {
  const allEmpty = all.filter(x => x.r.nearby.length === 0 && x.r.similar.length === 0 && x.r.extended.length === 0);
  assert.equal(allEmpty.length, 0);
});

test('C2-B-2-6 空层不改变真实推荐：三层之间无重复、不含自身', () => {
  all.forEach(x => {
    const hrefs = [...x.r.nearby, ...x.r.similar, ...x.r.extended].map(y => y.dest.id);
    assert.ok(!hrefs.includes(x.id), x.id + ' 不推荐自己');
    assert.equal(new Set(hrefs).size, hrefs.length, x.id + ' 三层无重复：' + hrefs.join(','));
  });
});

test('C2-B-2-7 M1 有结果者全部 ≤300km 且按距离升序、至多 4 张', () => {
  all.forEach(x => {
    assert.ok(x.r.nearby.length <= 4, x.id);
    assert.ok(x.r.nearby.every(y => y.km <= 300), x.id);
    const kms = x.r.nearby.map(y => y.km);
    assert.deepEqual(kms, [...kms].sort((a, b) => a - b), x.id + ' 按距离升序');
  });
});
