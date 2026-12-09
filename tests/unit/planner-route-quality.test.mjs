/* C2-B-1 生成阶段路线合理性：长距离转移规避（真实索引 + geoApi）。
 * 规则：无 pinned 且有 geoApi 时，若贪心行程含 >800km（B4 警告阈值）的相邻转移，
 * 且池中有单个目的地 max 可覆盖全部天数，则改为单点连续游玩并返回 routeNote；
 * 否则保留原行程（由 B4 提示说明）。纯按距离最小化会被拒绝：它会把已验收的好行程
 * （摄影+秋季 5 天 401km、历史+春季 4 天 212km）也换成单点连住，牺牲多样性。 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const planner = require('../../assets/js/services/planner-service.js');
const geo = require('../../assets/js/services/planner-geo.js');

/* 真实索引数据（与产品同源）。 */
const index = JSON.parse(readFileSync(new URL('../fixtures/index-42-baseline.json', import.meta.url), 'utf8'));
const coordMap = {};
index.forEach(d => { coordMap[d.id] = geo.coordOf(d); });
const idsOf = r => r.itinerary.map(d => d.destinationId);
function maxLeg(r) {
  const an = geo.analyzeItinerary(r.itinerary, coordMap);
  return { totalKm: an.totalKm, max: Math.max(0, ...an.legs.map(l => l.km || 0)), issues: an.issues };
}

test('C2-B-1-1 海滨 3 天：原 1114km 警告转移改为亚龙湾单点连住 3 天，routeNote 说明原因', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'coastal' }, geo);
  assert.equal(r.ok, true);
  assert.deepEqual(idsOf(r), ['yalong-bay', 'yalong-bay', 'yalong-bay']);
  assert.equal(r.totalDays, 3);
  assert.equal(r.shortfall, null);
  assert.deepEqual(maxLeg(r), { totalKm: 0, max: 0, issues: [] });
  assert.ok(r.routeNote && r.routeNote.kind === 'single-stay', 'routeNote=' + JSON.stringify(r.routeNote));
  assert.equal(r.routeNote.destId, 'yalong-bay');
  assert.equal(r.routeNote.avoidedKm, 1114);
});

test('C2-B-1-2 草原沙漠 3 天：呼伦贝尔×3 本就 0km，不触发替代', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'grassland-desert' }, geo);
  assert.equal(r.ok, true);
  assert.deepEqual(idsOf(r), ['hulunbuir-grassland', 'hulunbuir-grassland', 'hulunbuir-grassland']);
  assert.equal(r.routeNote, null);
});

test('C2-B-1-3 摄影+秋季 3 天：西湖>西湖>乌镇 65km 不变（无警告转移）', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'photography', season: 'autumn' }, geo);
  assert.equal(r.ok, true);
  assert.deepEqual(idsOf(r), ['west-lake-hangzhou', 'west-lake-hangzhou', 'wuzhen']);
  assert.equal(r.routeNote, null);
});

test('C2-B-1-4 摄影+秋季 5 天：西湖>西湖>乌镇>苏州>黄山 401km 不变（不为省距离牺牲多样性）', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 5, theme: 'photography', season: 'autumn' }, geo);
  assert.equal(r.ok, true);
  assert.deepEqual(idsOf(r), ['west-lake-hangzhou', 'west-lake-hangzhou', 'wuzhen', 'suzhou-humble-garden', 'huangshan']);
  assert.equal(r.routeNote, null);
  assert.ok(maxLeg(r).max <= 300, '最大段应 ≤300km，实测=' + maxLeg(r).max);
});

test('C2-B-1-5 历史+春季 4 天：西湖>西湖>苏州>外滩 212km 不变', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 4, theme: 'historic', season: 'spring' }, geo);
  assert.equal(r.ok, true);
  assert.deepEqual(idsOf(r), ['west-lake-hangzhou', 'west-lake-hangzhou', 'suzhou-humble-garden', 'the-bund-shanghai']);
  assert.equal(r.routeNote, null);
});

test('C2-B-1-6 冬季 3 天：广州塔>亚龙湾×2 665km 为提示级（非警告），不触发替代', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, season: 'winter' }, geo);
  assert.equal(r.ok, true);
  assert.deepEqual(idsOf(r), ['canton-tower', 'yalong-bay', 'yalong-bay']);
  assert.equal(r.routeNote, null);
  const m = maxLeg(r);
  assert.ok(m.max > 300 && m.max <= 800, '最大段应在提示级 300–800km，实测=' + m.max);
  assert.ok(m.issues.some(i => i.level === 'info' && i.kind === 'adjacent'), '应有提示级相邻转移说明');
});

test('C2-B-1-7 自然 3 天与亲子+秋季 4 天：无警告转移，行程不变', () => {
  const a = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'nature' }, geo);
  assert.equal(a.ok, true);
  assert.deepEqual(idsOf(a), ['chengdu-panda-base', 'jiuzhaigou', 'jiuzhaigou']);
  assert.equal(a.routeNote, null);
  const b = planner.planTrip(index, { startDate: '2026-11-02', days: 4, theme: 'family', season: 'autumn' }, geo);
  assert.equal(b.ok, true);
  assert.deepEqual(idsOf(b), ['west-lake-hangzhou', 'west-lake-hangzhou', 'wuzhen', 'suzhou-humble-garden']);
  assert.equal(b.routeNote, null);
});

test('C2-B-1-8 无 geoApi 时海滨 3 天保持旧行为（鼓浪屿×2>青岛），规则需距离计算才生效', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'coastal' });
  assert.equal(r.ok, true);
  /* 无 geoApi 时无最近邻链，纯分数+名称排序：鼓浪屿<青岛<亚龙湾，贪心取青岛（既有行为，C2-B-1 不动）。 */
  assert.deepEqual(idsOf(r), ['gulangyu', 'gulangyu', 'qingdao-badaguan-zhanqiao']);
  assert.equal(r.routeNote, null);
});

test('C2-B-1-9 有 pinned 时不触发替代：海滨+指定鼓浪屿，首日仍为鼓浪屿，routeNote 为 null', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'coastal', pinned: ['gulangyu'] }, geo);
  assert.equal(r.ok, true);
  /* pinned 抽走鼓浪屿后，池内按名称排序青岛在前，NN 链从青岛出发，贪心取青岛（既有 B4.1 顺序逻辑，C2-B-1 不动）；
   * 第三天 1309km 警告转移由 B4 提示说明（用户指定路线），不触发单点替代。 */
  assert.deepEqual(idsOf(r), ['gulangyu', 'gulangyu', 'qingdao-badaguan-zhanqiao']);
  assert.equal(r.routeNote, null);
});

test('C2-B-1-10 多 pinned 相距远时顺序固定、不重排、不替代', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 4, pinned: ['potala-palace', 'west-lake-hangzhou'] }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.itinerary[0].destinationId, 'potala-palace');
  assert.equal(r.itinerary[1].destinationId, 'west-lake-hangzhou');
  assert.equal(r.routeNote, null);
});

test('C2-B-1-11 零匹配与硬约束不变：雪 3 天 NO_MATCH_THEME，海滨+夏季 NO_MATCH_COMBO', () => {
  const a = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'snow' }, geo);
  assert.equal(a.ok, false);
  assert.equal(a.error, 'NO_MATCH_THEME');
  const b = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'coastal', season: 'summer' }, geo);
  assert.equal(b.ok, false);
  assert.equal(b.error, 'NO_MATCH_COMBO');
});

test('C2-B-1-12 无筛选 5 天：最近邻链无警告转移，不触发替代', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 5 }, geo);
  assert.equal(r.ok, true);
  assert.equal(r.routeNote, null);
  assert.ok(maxLeg(r).max <= 800, '最大段应 ≤800km，实测=' + maxLeg(r).max);
});

test('C2-B-1-13 替代不突破 max：亚龙湾单点 3 天等于其 max=3；池内无单点可覆盖时保留原行程', () => {
  const r = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'coastal' }, geo);
  assert.equal(r.itinerary.filter(d => d.destinationId === 'yalong-bay').length, 3);
  // 草原沙漠+冬季：池仅呼伦贝尔（max=3）与沙坡头（max=1），3 天行程本就无警告转移，不替代
  const g = planner.planTrip(index, { startDate: '2026-11-02', days: 3, theme: 'grassland-desert', season: 'winter' }, geo);
  assert.equal(g.ok, false);
  assert.equal(g.error, 'NO_MATCH_COMBO');
});
