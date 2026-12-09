/* C1-2 主题/季节硬约束 + C1-1 pinned 绕过滤池（真实索引 + 夹具）。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const planner = require('../../assets/js/services/planner-service.js');
const geo = require('../../assets/js/services/planner-geo.js');

/* 真实索引数据（与产品同源）。 */
const index = JSON.parse(readFileSync(new URL('../../data/destinations-index.json', import.meta.url), 'utf8'));
const byId = {};
index.forEach(d => { byId[d.id] = d; });

const CANDS = [
  { id: 'a', name: '安平地', themes: ['nature'], bestSeasons: ['autumn'], suggestedDays: { min: 1, max: 2 }, activities: ['徒步'] },
  { id: 'b', name: '乙地', themes: ['historic'], bestSeasons: ['spring'], suggestedDays: { min: 1, max: 1 }, activities: ['参观'] },
  { id: 'c', name: '丙地', themes: ['nature'], bestSeasons: ['autumn'], suggestedDays: { min: 2, max: 3 }, activities: ['摄影'] },
];

test('C1-2 真实数据：snow 主题零匹配 → NO_MATCH_THEME，不生成默认计划', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'snow' }, geo);
  assert.equal(r.ok, false);
  assert.equal(r.error, 'NO_MATCH_THEME');
  assert.equal(r.theme, 'snow');
  assert.equal(r.themeCount, 0);
  assert.equal(r.itinerary, undefined);
});

test('C1-2 真实数据：mountains+冬季组合无候选 → NO_MATCH_COMBO，附 themeCount', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'mountains', season: 'winter' }, geo);
  assert.equal(r.ok, false);
  assert.equal(r.error, 'NO_MATCH_COMBO');
  assert.equal(r.themeCount, 7);
});

test('C1-2 真实数据：coastal+夏季组合无候选 → NO_MATCH_COMBO', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'coastal', season: 'summer' }, geo);
  assert.equal(r.ok, false);
  assert.equal(r.error, 'NO_MATCH_COMBO');
  assert.equal(r.themeCount, 3);
});

test('C1-2 真实数据：photography+秋季正常生成，全部匹配主题与季节', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'photography', season: 'autumn' }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.totalDays, 3);
  r.itinerary.forEach(d => {
    assert.ok(byId[d.destinationId].themes.includes('photography'), d.destinationName + ' 应匹配 photography');
    assert.ok(byId[d.destinationId].bestSeasons.includes('autumn'), d.destinationName + ' 应匹配 autumn');
  });
});

test('C1-2 真实数据：仅季节（冬季）正常生成，全部匹配冬季', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, season: 'winter' }, geo);
  assert.equal(r.ok, true);
  r.itinerary.forEach(d => {
    assert.ok(byId[d.destinationId].bestSeasons.includes('winter'), d.destinationName + ' 应匹配 winter');
  });
});

test('C1-2 夹具：historic+秋季组合无候选 → NO_MATCH_COMBO', () => {
  const r = planner.planTrip(CANDS, { startDate: '2026-11-01', days: 2, theme: 'historic', season: 'autumn' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'NO_MATCH_COMBO');
  assert.equal(r.themeCount, 1);
});

test('C1-2 夹具：未知主题零匹配 → NO_MATCH_THEME', () => {
  const r = planner.planTrip(CANDS, { startDate: '2026-11-01', days: 2, theme: 'snow' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'NO_MATCH_THEME');
});

test('C1-1 pinned 不参与池筛选：snow 主题 + pinned 西湖 → 正常生成且首日为西湖', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'snow', pinned: ['west-lake-hangzhou'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.itinerary[0].destinationId, 'west-lake-hangzhou');
});

test('C1-1 pinned 不受主题评分替换：coastal 主题 + pinned 西湖 → 首日仍为西湖', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'coastal', pinned: ['west-lake-hangzhou'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.itinerary[0].destinationId, 'west-lake-hangzhou');
  assert.ok(r.itinerary.some(d => d.destinationId === 'west-lake-hangzhou'));
});

test('C1-2 无筛选时行为不变：无偏好 3 天正常生成', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3 }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.totalDays, 3);
  assert.deepEqual(r.itinerary.map(d => d.destinationName), ['杭州西湖', '杭州西湖', '乌镇']);
});

/* C1 修正：pinned 不计入 themeCount/seasonCount（数量按不含 pinned 的候选池统计）。
 * 注意：按保留的规则（pinned 必须保留、不参与池筛选），有 pinned 时 pool 为空不返回
 * NO_MATCH_COMBO，而是只用 pinned 生成；计数排除是代码层不变量（见 unpinned），
 * 此处断言可观测行为：计划只含 pinned，不用不符合筛选的目的地凑数。 */
test('C1 修正：coastal+冬季+pinned 亚龙湾 → 正常生成，计划只含亚龙湾（池为空不凑数）', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'coastal', season: 'winter', pinned: ['yalong-bay'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.totalDays, 3);
  assert.ok(r.itinerary.every(d => d.destinationId === 'yalong-bay'), '池为空时只用 pinned，不凑入其他目的地');
});

test('C1 修正：historic+冬季+pinned 哈尔滨中央大街 → 正常生成，计划只含该目的地', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'historic', season: 'winter', pinned: ['harbin-central-street'] }, geo);
  assert.equal(r.ok, true);
  /* C2-A：哈尔滨中央大街 max=1，池为空时不再并入超 max；计划 1 天 + shortfall 说明。 */
  assert.equal(r.totalDays, 1);
  assert.deepEqual(r.shortfall, { requestedDays: 3, plannedDays: 1 });
  assert.ok(r.itinerary.every(d => d.destinationId === 'harbin-central-street'), '池为空时只用 pinned，不凑入其他目的地');
});

test('C1 修正：coastal+冬季+pinned 鼓浪屿 → 正常生成，首日鼓浪屿，其余为海岛海岸∩冬季', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'coastal', season: 'winter', pinned: ['gulangyu'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.itinerary[0].destinationId, 'gulangyu');
  r.itinerary.filter(d => d.destinationId !== 'gulangyu').forEach(d => {
    const dest = byId[d.destinationId];
    assert.ok(dest.themes.includes('coastal'), d.destinationName + ' 应匹配 coastal');
    assert.ok(dest.bestSeasons.includes('winter'), d.destinationName + ' 应匹配 winter');
  });
});

/* C1 修正 B：仅季节零匹配（真实数据无此场景：四季均有目的地，冬季最少 5 个）。
 * 隔离夹具：三地均仅适游秋季，选冬季 → NO_MATCH_COMBO；选秋季 → 正常生成。 */
test('C1 修正 B（夹具）：仅季节零匹配 → NO_MATCH_COMBO，theme 为空、seasonCount 为 0', () => {
  const r = planner.planTrip(CANDS, { startDate: '2026-11-01', days: 2, season: 'winter' });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'NO_MATCH_COMBO');
  assert.equal(r.theme, '');
  assert.equal(r.themeCount, null);
  assert.equal(r.season, 'winter');
  assert.equal(r.seasonCount, 0);
  assert.equal(r.itinerary, undefined);
});

test('C1 修正 B（夹具对照）：仅季节有匹配 → 正常生成且全匹配该季节', () => {
  const r = planner.planTrip(CANDS, { startDate: '2026-11-01', days: 2, season: 'autumn' });
  assert.equal(r.ok, true);
  const candById = {};
  CANDS.forEach(d => { candById[d.id] = d; });
  r.itinerary.forEach(d => {
    assert.ok(candById[d.destinationId].bestSeasons.includes('autumn'), d.destinationName + ' 应匹配 autumn');
  });
});
