/* 规则行程规划（纯函数，无网络、无 AI）：按主题/季节筛选候选目的地，
 * 按建议天数把总天数分配到各目的地，生成逐日草案。 */
(function () {
  function scoreDestination(d, prefs) {
    let score = 0;
    if (prefs.theme && (d.themes || []).indexOf(prefs.theme) !== -1) score += 10;
    if (prefs.season && (d.bestSeasons || []).indexOf(prefs.season) !== -1) score += 6;
    if (prefs.province && d.province === prefs.province) score += 3;
    return score;
  }

  function addDays(dateStr, n) {
    const d = new Date(dateStr + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  }

  /* planTrip(candidates, input, geoApi?)
   * geoApi（可选，页面传入 CTA.plannerGeo）：提供 orderByGeography 时，在打分排序后按分数分层做地理排序；
   * 不传或无该方法时退回原有分数+名称顺序。input.pinned（可选，目的地 ID 数组）：用户明确指定的目的地，
   * 按给定顺序置于最前且不参与重排、不得被删除；其余候选仍按分数分层地理排序。
   * C1-2 硬约束：用户明确选择的主题/季节是候选池的筛选条件，不是仅加分的偏好。
   * 主题零匹配返回 NO_MATCH_THEME；主题与季节组合无候选返回 NO_MATCH_COMBO，均停止生成不退化。
   * pinned 目的地不参与池筛选（用户明确指定的单个目的地优先于类别筛选），也不计入 themeCount/seasonCount。
   * C2-A：input.pinned 可为多个 ID（按给定顺序）；重复 ID 去重（首次出现为准）；
   * pinned 数量超过行程天数返回 TOO_MANY_PINNED，阻止生成不擅自删减；
   * 剩余天数不再并入 pinned 目的地（不得超过其 suggestedDays.max），
   * 此时计划短于所选天数，返回 shortfall 供页面说明。 */
  function planTrip(candidates, input, geoApi) {
    const days = input && input.days;
    if (!Number.isInteger(days) || days < 1 || days > 30) {
      return { ok: false, error: 'INVALID_INPUT', message: '天数须为 1–30 的整数' };
    }
    if (!input.startDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.startDate) || isNaN(Date.parse(input.startDate + 'T00:00:00Z'))) {
      return { ok: false, error: 'INVALID_INPUT', message: '出发日期格式须为 YYYY-MM-DD' };
    }
    const prefs = { theme: input.theme || '', season: input.season || '', province: input.province || '' };
    const ranked = (candidates || []).slice()
      .map(d => ({ d, s: scoreDestination(d, prefs) }))
      .sort((a, b) => b.s - a.s || a.d.name.localeCompare(b.d.name, 'zh'));
    if (!ranked.length) return { ok: false, error: 'EMPTY_RESULT', message: '暂无已发布的目的地可用于规划' };

    /* B4.1：地理感知排序。先抽出 pinned（用户指定顺序，不得擅自改变）；其余按分数分层地理排序；
     * 无 geoApi 时保持原有顺序。分配逻辑不变，仍按建议天数贪心分配。 */
    let ordered = ranked;
    /* C2-A：重复 ID 去重（保留首次出现顺序）；无效 ID 在抽取时过滤（页面层另行提示）。 */
    const pinnedIds = (input && Array.isArray(input.pinned))
      ? [...new Set(input.pinned.filter(id => typeof id === 'string' && id))]
      : [];
    let pinned = [];
    if (pinnedIds.length) {
      const byId = {};
      ranked.forEach(item => { byId[item.d.id] = item; });
      pinned = pinnedIds.map(id => byId[id]).filter(Boolean);
      ordered = ranked.filter(item => pinnedIds.indexOf(item.d.id) === -1);
    }
    /* C2-A：指定数量超过行程天数时阻止生成，不擅自删掉部分目的地。 */
    if (pinned.length > days) {
      return { ok: false, error: 'TOO_MANY_PINNED', message: '已指定目的地数量超过行程天数', pinnedCount: pinned.length, days };
    }
    /* C1-2：硬约束筛选（只筛非 pinned 候选；pinned 不参与池筛选）。
     * 主题零匹配 → NO_MATCH_THEME；主题与季节组合无候选 → NO_MATCH_COMBO；均停止生成。
     * C1 修正：themeCount/seasonCount 按不含 pinned 的候选池统计，pinned 不计入数量。 */
    const theme = input.theme || '';
    const season = input.season || '';
    const pinnedIdSet = {};
    pinnedIds.forEach(id => { pinnedIdSet[id] = true; });
    const unpinned = (candidates || []).filter(d => !pinnedIdSet[d.id]);
    let themeCount = null;
    let seasonCount = null;
    if (theme) themeCount = unpinned.filter(d => (d.themes || []).indexOf(theme) !== -1).length;
    if (season) seasonCount = unpinned.filter(d => (d.bestSeasons || []).indexOf(season) !== -1).length;
    if (theme && themeCount === 0 && pinned.length === 0) {
      return { ok: false, error: 'NO_MATCH_THEME', message: '所选主题下暂无已发布目的地', theme, season, themeCount: 0, seasonCount };
    }
    let pool = ordered;
    if (theme) pool = pool.filter(item => (item.d.themes || []).indexOf(theme) !== -1);
    if (season) pool = pool.filter(item => (item.d.bestSeasons || []).indexOf(season) !== -1);
    if (pool.length === 0 && pinned.length === 0) {
      return { ok: false, error: 'NO_MATCH_COMBO', message: '所选主题与季节组合下暂无可用目的地', theme, season, themeCount, seasonCount };
    }
    ordered = pool;
    if (geoApi && typeof geoApi.orderByGeography === 'function') {
      ordered = geoApi.orderByGeography(ordered);
    }
    ordered = pinned.concat(ordered);

    // 贪心分配：按排名依次给每个目的地 min(建议天数上限, 剩余天数)，至少 1 天。
    // pinned 必须完整保留：为每个尚未分配的 pinned 目的地预留至少 1 天（pinned 在 ordered 最前，故只影响 pinned 段）。
    // C2-A：剩余天数只并入最后一个非 pinned 目的地；最后一个是 pinned 时不再并入
    // （不得超过其 suggestedDays.max），计划短于所选天数时由 shortfall 说明。
    const chosen = [];
    let remaining = days;
    for (let oi = 0; oi < ordered.length; oi++) {
      if (remaining <= 0) break;
      const item = ordered[oi];
      const pinnedAfter = oi < pinned.length ? pinned.length - 1 - oi : 0;
      const want = Math.max(1, Math.min((item.d.suggestedDays && item.d.suggestedDays.max) || 1, remaining - pinnedAfter));
      chosen.push({ dest: item.d, days: want, pinned: oi < pinned.length });
      remaining -= want;
    }
    if (remaining > 0 && chosen.length && !chosen[chosen.length - 1].pinned) chosen[chosen.length - 1].days += remaining;

    /* C2-B-1：生成阶段路线合理性——长距离转移规避。
     * 若贪心分配出的行程含超过 B4 警告阈值（GEO.adjacent.warn，800km）的相邻转移，
     * 且池中有单个目的地建议停留天数可覆盖全部天数，则改为该目的地单点连续游玩（零转移），
     * 而不是先给用户一条跨区域跳转路线再警告。适用条件：无 pinned（指定顺序优先于地理优化，
     * pinned 之间距离远时由页面说明这是用户指定路线）；有 geoApi 可算距离时才生效（无 geoApi 保持原行为）；
     * 池内无单点可覆盖时保留原行程，由 B4 提示说明原因。阈值复用 B4 现有标准，不新造。
     * 实测依据：海滨 3 天原行程鼓浪屿×2>亚龙湾 1114km（warn），亚龙湾 max=3 可单点住满；
     * 摄影+秋季 3/5 天、历史+春季 4 天、冬季 3 天（665km 为提示级）、自然 3 天等均无警告级转移，不受影响。 */
    let routeNote = null;
    if (!pinned.length && geoApi && typeof geoApi.haversineKm === 'function' && typeof geoApi.coordOf === 'function') {
      const warnKm = (geoApi.GEO && geoApi.GEO.adjacent && geoApi.GEO.adjacent.warn) || 800;
      let maxLeg = 0;
      for (let ci = 0; ci + 1 < chosen.length; ci++) {
        const km = geoApi.haversineKm(geoApi.coordOf(chosen[ci].dest), geoApi.coordOf(chosen[ci + 1].dest));
        if (km != null && km > maxLeg) maxLeg = km;
      }
      if (maxLeg > warnKm) {
        const single = ordered.find(function (item) { return ((item.d.suggestedDays && item.d.suggestedDays.max) || 1) >= days; });
        if (single) {
          routeNote = { kind: 'single-stay', destId: single.d.id, destName: single.d.name, avoidedKm: Math.round(maxLeg) };
          chosen.length = 0;
          chosen.push({ dest: single.d, days: days, pinned: false });
        }
      }
    }

    const itinerary = [];
    let cursor = input.startDate;
    for (const c of chosen) {
      for (let i = 0; i < c.days; i++) {
        itinerary.push({
          date: cursor,
          destinationId: c.dest.id,
          destinationName: c.dest.name,
          activities: (c.dest.activities || []).slice(0, 3),
        });
        cursor = addDays(cursor, 1);
      }
    }
    return {
      ok: true,
      startDate: input.startDate,
      days,
      itinerary,
      totalDays: itinerary.length,
      /* C2-A：计划短于所选天数时说明原因（候选池与已指定目的地的建议天数之和不足）。 */
      shortfall: itinerary.length < days ? { requestedDays: days, plannedDays: itinerary.length } : null,
      /* C2-B-1：单点连住替代说明（未替代时为 null）。 */
      routeNote: routeNote,
    };
  }

  /* C2-A：解析 ?dest= 参数（逗号分隔，顺序保留；重复去重；无效 ID 列出）。
   * 单个 ID 即 C1 旧版 URL，行为一致；空值/非字符串返回空结果。 */
  function parsePinnedParam(destParam, candidates) {
    const pinnedIds = [];
    const invalidIds = [];
    if (typeof destParam !== 'string' || !destParam) return { pinnedIds, invalidIds };
    const seen = new Set();
    destParam.split(',').map(s => s.trim()).filter(Boolean).forEach(id => {
      if (seen.has(id)) return;
      seen.add(id);
      if ((candidates || []).some(d => d.id === id)) pinnedIds.push(id);
      else invalidIds.push(id);
    });
    return { pinnedIds, invalidIds };
  }

  const api = { planTrip, scoreDestination, addDays, parsePinnedParam };
  if (typeof window !== 'undefined') { window.CTA = window.CTA || {}; CTA.plannerService = api; }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
