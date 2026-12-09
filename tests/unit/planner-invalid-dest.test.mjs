/* C2-A 修正：全部无效 pinned ID 的阻断——解析层明确无效状态，无效 ID 不进入生成器，清除后恢复普通生成。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const planner = require('../../assets/js/services/planner-service.js');
const geo = require('../../assets/js/services/planner-geo.js');

/* 真实索引数据（与产品同源）。 */
const index = JSON.parse(readFileSync(new URL('../../data/destinations-index.json', import.meta.url), 'utf8'));

test('修正-1 全部 ID 无效时返回明确的无效状态：pinned 为空，invalid 列出全部 ID', () => {
  assert.deepEqual(
    planner.parsePinnedParam('invalid-a,invalid-b', index),
    { pinnedIds: [], invalidIds: ['invalid-a', 'invalid-b'] }
  );
});

test('修正-2 部分 ID 无效时保留有效 ID：西湖保留，两个无效 ID 列出，顺序不变', () => {
  assert.deepEqual(
    planner.parsePinnedParam('west-lake-hangzhou,invalid-a,forbidden-b', index),
    { pinnedIds: ['west-lake-hangzhou'], invalidIds: ['invalid-a', 'forbidden-b'] }
  );
});

test('修正-3 多个有效 ID 的顺序不变', () => {
  assert.deepEqual(
    planner.parsePinnedParam('yalong-bay,forbidden-city,west-lake-hangzhou', index),
    { pinnedIds: ['yalong-bay', 'forbidden-city', 'west-lake-hangzhou'], invalidIds: [] }
  );
});

test('修正-4 空参数不产生无效状态', () => {
  assert.deepEqual(planner.parsePinnedParam('', index), { pinnedIds: [], invalidIds: [] });
  assert.deepEqual(planner.parsePinnedParam(null, index), { pinnedIds: [], invalidIds: [] });
  assert.deepEqual(planner.parsePinnedParam(undefined, index), { pinnedIds: [], invalidIds: [] });
});

test('修正-5 重复 ID 仍然去重（有效与无效各自去重）', () => {
  assert.deepEqual(
    planner.parsePinnedParam('west-lake-hangzhou,west-lake-hangzhou,invalid-a,invalid-a', index),
    { pinnedIds: ['west-lake-hangzhou'], invalidIds: ['invalid-a'] }
  );
});

test('修正-6 无效 ID 不会进入生成器：只把解析出的有效 ID 传给 planTrip，行程中无无效 ID', () => {
  const parsed = planner.parsePinnedParam('invalid-a,west-lake-hangzhou,invalid-b', index);
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, pinned: parsed.pinnedIds }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.itinerary[0].destinationId, 'west-lake-hangzhou');
  assert.ok(r.itinerary.every(d => parsed.invalidIds.indexOf(d.destinationId) === -1), '行程中不得出现无效 ID');
});

test('修正-7 清除无效指定后允许正常生成：解析结果清空（pinned 与 invalid 均为空）时生成默认行程', () => {
  const parsed = planner.parsePinnedParam('invalid-a,invalid-b', index);
  assert.deepEqual(parsed.pinnedIds, []);
  assert.deepEqual(parsed.invalidIds, ['invalid-a', 'invalid-b']);
  /* 清除后状态：pinned=[]、invalid=[]，与无指定时一致。 */
  const cleared = { pinnedIds: [], invalidIds: [] };
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, pinned: cleared.pinnedIds }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.totalDays, 3);
  assert.deepEqual(r.itinerary.map(d => d.destinationId), ['west-lake-hangzhou', 'west-lake-hangzhou', 'wuzhen']);
});
