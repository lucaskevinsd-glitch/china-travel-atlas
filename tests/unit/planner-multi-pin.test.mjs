/* C2-A 多目的地 pinned：顺序、去重、超天数拒绝、短缺、冲突、URL 解析（真实索引 + 夹具）。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const planner = require('../../assets/js/services/planner-service.js');
const geo = require('../../assets/js/services/planner-geo.js');

/* 真实索引数据（与产品同源）。 */
const index = JSON.parse(readFileSync(new URL('../fixtures/index-42-baseline.json', import.meta.url), 'utf8'));
const byId = {};
index.forEach(d => { byId[d.id] = d; });

const CANDS = [
  { id: 'a', name: '安平地', themes: ['nature'], bestSeasons: ['autumn'], suggestedDays: { min: 1, max: 2 }, activities: ['徒步'] },
  { id: 'b', name: '乙地', themes: ['historic'], bestSeasons: ['spring'], suggestedDays: { min: 1, max: 1 }, activities: ['参观'] },
  { id: 'c', name: '丙地', themes: ['nature'], bestSeasons: ['autumn'], suggestedDays: { min: 2, max: 3 }, activities: ['摄影'] },
];
const idsOf = r => r.itinerary.map(d => d.destinationId);

test('C2-A-1 单个 pinned 与 C1 行为一致：西湖 3 天 = 西湖>西湖>乌镇', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, pinned: ['west-lake-hangzhou'] }, geo);
  assert.equal(r.ok, true);
  assert.deepEqual(idsOf(r), ['west-lake-hangzhou', 'west-lake-hangzhou', 'wuzhen']);
});

test('C2-A-2 多个 pinned 按指定顺序排列：故宫>亚龙湾×3>西湖', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 5, pinned: ['forbidden-city', 'yalong-bay', 'west-lake-hangzhou'] });
  assert.equal(r.ok, true);
  assert.deepEqual(idsOf(r), ['forbidden-city', 'yalong-bay', 'yalong-bay', 'yalong-bay', 'west-lake-hangzhou']);
});

test('C2-A-3 pinned 不被地理重排改变顺序：布达拉宫在前、西湖随后（相距约 2500km 仍不调换）', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 4, pinned: ['potala-palace', 'west-lake-hangzhou'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.itinerary[0].destinationId, 'potala-palace');
  assert.equal(r.itinerary[1].destinationId, 'west-lake-hangzhou');
  assert.equal(r.itinerary[2].destinationId, 'west-lake-hangzhou');
});

test('C2-A-4 pinned 不被普通候选挤掉：历史主题 6 天，故宫与沈阳故宫各占首日', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 6, theme: 'historic', pinned: ['forbidden-city', 'shenyang-imperial-palace'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.itinerary[0].destinationId, 'forbidden-city');
  assert.equal(r.itinerary[1].destinationId, 'shenyang-imperial-palace');
  assert.equal(r.totalDays, 6);
});

test('C2-A-5 重复 ID 去重：pinned a,b,a → a 只出现一个连续段', () => {
  const r = planner.planTrip(CANDS, { startDate: '2026-11-02', days: 4, pinned: ['a', 'b', 'a'] });
  assert.equal(r.ok, true);
  assert.deepEqual(idsOf(r), ['a', 'a', 'b', 'c']);
});

test('C2-A-6 无效 ID 拒绝处理：无效+有效 → 只保留有效；全无效 → 按无 pinned 生成默认计划', () => {
  const r1 = planner.planTrip(index, { startDate: '2026-11-02', days: 3, pinned: ['no-such-id', 'west-lake-hangzhou'] });
  assert.equal(r1.ok, true);
  assert.equal(r1.itinerary[0].destinationId, 'west-lake-hangzhou');
  const r2 = planner.planTrip(index, { startDate: '2026-11-02', days: 3, pinned: ['no-such-id'] }, geo);
  assert.equal(r2.ok, true);
  assert.equal(r2.itinerary[0].destinationId, 'west-lake-hangzhou');
  assert.equal(r2.totalDays, 3);
});

test('C2-A-7 pinned 数量超过行程天数时拒绝生成：3 个 pinned / 2 天 → TOO_MANY_PINNED', () => {
  const r = planner.planTrip(CANDS, { startDate: '2026-11-02', days: 2, pinned: ['a', 'b', 'c'] });
  assert.equal(r.ok, false);
  assert.equal(r.error, 'TOO_MANY_PINNED');
  assert.equal(r.pinnedCount, 3);
  assert.equal(r.days, 2);
  const r2 = planner.planTrip(index, { startDate: '2026-11-02', days: 3, pinned: ['forbidden-city', 'yalong-bay', 'west-lake-hangzhou', 'potala-palace'] });
  assert.equal(r2.ok, false);
  assert.equal(r2.error, 'TOO_MANY_PINNED');
  assert.equal(r2.pinnedCount, 4);
});

test('C2-A-8 pinned 与主题冲突：西湖仍保留首日，其余天满足海岛海岸', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'coastal', pinned: ['west-lake-hangzhou'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.itinerary[0].destinationId, 'west-lake-hangzhou');
  assert.equal(r.itinerary[1].destinationId, 'west-lake-hangzhou');
  assert.ok(byId[r.itinerary[2].destinationId].themes.includes('coastal'));
});

test('C2-A-9 pinned 与季节冲突：西湖仍保留首日，其余天满足冬季', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, season: 'winter', pinned: ['west-lake-hangzhou'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.itinerary[0].destinationId, 'west-lake-hangzhou');
  assert.equal(r.itinerary[1].destinationId, 'west-lake-hangzhou');
  assert.ok(byId[r.itinerary[2].destinationId].bestSeasons.includes('winter'));
});

test('C2-A-10 多重冲突：海岛海岸+冬季+西湖 pinned → 西湖×2 后为亚龙湾（唯一交集）', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'coastal', season: 'winter', pinned: ['west-lake-hangzhou'] }, geo);
  assert.equal(r.ok, true);
  assert.deepEqual(idsOf(r), ['west-lake-hangzhou', 'west-lake-hangzhou', 'yalong-bay']);
});

test('C2-A-11 普通候选仍满足主题、季节硬约束：故宫 pinned，摄影+秋季 5 天', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 5, theme: 'photography', season: 'autumn', pinned: ['forbidden-city'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.itinerary[0].destinationId, 'forbidden-city');
  r.itinerary.filter(d => d.destinationId !== 'forbidden-city').forEach(d => {
    assert.ok(byId[d.destinationId].themes.includes('photography'), d.destinationId + ' 须符合摄影主题');
    assert.ok(byId[d.destinationId].bestSeasons.includes('autumn'), d.destinationId + ' 须适合秋季');
  });
});

test('C2-A-12 普通候选为空时不凑数：冰雪主题+布达拉宫 pinned（max 1）→ 仅 1 天 + shortfall', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'snow', pinned: ['potala-palace'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.totalDays, 1);
  assert.equal(r.itinerary[0].destinationId, 'potala-palace');
  assert.deepEqual(r.shortfall, { requestedDays: 3, plannedDays: 1 });
});

test('C2-A-13 旧版单目的地 URL 仍然有效：parsePinnedParam 单 ID', () => {
  assert.deepEqual(planner.parsePinnedParam('west-lake-hangzhou', index), { pinnedIds: ['west-lake-hangzhou'], invalidIds: [] });
  assert.deepEqual(planner.parsePinnedParam('no-such-id', index), { pinnedIds: [], invalidIds: ['no-such-id'] });
});

test('C2-A-14 多目的地 URL 解析：逗号分隔、顺序保留、去重、列出无效 ID', () => {
  assert.deepEqual(
    planner.parsePinnedParam('west-lake-hangzhou,forbidden-city,west-lake-hangzhou,no-such-id,yalong-bay', index),
    { pinnedIds: ['west-lake-hangzhou', 'forbidden-city', 'yalong-bay'], invalidIds: ['no-such-id'] }
  );
});

test('C2-A-14b URL 解析边界：空值、空段、前后空格均处理', () => {
  assert.deepEqual(planner.parsePinnedParam('', index), { pinnedIds: [], invalidIds: [] });
  assert.deepEqual(planner.parsePinnedParam(null, index), { pinnedIds: [], invalidIds: [] });
  assert.deepEqual(planner.parsePinnedParam(' west-lake-hangzhou ,, forbidden-city ,', index),
    { pinnedIds: ['west-lake-hangzhou', 'forbidden-city'], invalidIds: [] });
});

test('C2-A-补充：pinned 占满全部天数时计划只含 pinned，不凑入普通候选', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, pinned: ['forbidden-city', 'yalong-bay', 'west-lake-hangzhou'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.totalDays, 3);
  assert.deepEqual(idsOf(r), ['forbidden-city', 'yalong-bay', 'west-lake-hangzhou']);
});
