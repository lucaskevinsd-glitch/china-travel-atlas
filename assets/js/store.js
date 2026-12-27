/* 本地状态：收藏、规划草稿。localStorage 持久化，带 schema 版本，读取失败一律降级为空状态不抛错。 */
(function () {
  window.CTA = window.CTA || {};
  const KEY = 'cta.store.v1';
  const SCHEMA = 1;
  function emptyState() { return { schema: SCHEMA, favorites: [], planDraft: null, discover: null }; }
  function validDiscover(d) {
    if (!d || typeof d !== 'object') return null;
    const s = v => (typeof v === 'string' ? v : '');
    return { keyword: s(d.keyword), province: s(d.province), theme: s(d.theme), season: s(d.season), scrollY: (typeof d.scrollY === 'number' && d.scrollY > 0) ? d.scrollY : 0 };
  }
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return emptyState();
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.schema !== SCHEMA || !Array.isArray(parsed.favorites)) return emptyState();
      return { schema: SCHEMA, favorites: parsed.favorites.filter(x => typeof x === 'string'), planDraft: parsed.planDraft || null, discover: validDiscover(parsed.discover) };
    } catch (e) { return emptyState(); }
  }
  let state = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); return true; } catch (e) { /* 存储不可用时仅内存保留 */ return false; } }
  CTA.store = {
    getFavorites() { return state.favorites.slice(); },
    isFavorite(id) { return state.favorites.indexOf(id) !== -1; },
    toggleFavorite(id) {
      const i = state.favorites.indexOf(id);
      if (i === -1) state.favorites.push(id); else state.favorites.splice(i, 1);
      save();
      return state.favorites.indexOf(id) !== -1;
    },
    getPlanDraft() { return state.planDraft; },
    setPlanDraft(plan) { state.planDraft = plan; return save(); },
    /* 发现页状态（筛选 + 滚动位置）：局部更新合并保存，供详情返回时恢复；损坏或缺失时返回 null。 */
    getDiscoverState() { return state.discover ? Object.assign({}, state.discover) : null; },
    setDiscoverState(patch) {
      const base = state.discover || { keyword: '', province: '', theme: '', season: '', scrollY: 0 };
      state.discover = validDiscover(Object.assign({}, base, patch || {}));
      save();
    },
    clearDiscoverState() { state.discover = null; save(); },
    /* B12：最近浏览记录（独立键 cta.recent.v1，最多 6 条，不污染 cta.store.v1 结构）。 */
    getRecent() {
      try {
        const raw = localStorage.getItem('cta.recent.v1');
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr.filter(x => typeof x === 'string').slice(0, 6) : [];
      } catch (e) { return []; }
    },
    addRecent(id) {
      if (typeof id !== 'string' || !id) return;
      try {
        const cur = this.getRecent().filter(x => x !== id);
        cur.unshift(id);
        localStorage.setItem('cta.recent.v1', JSON.stringify(cur.slice(0, 6)));
      } catch (e) { /* 存储不可用时静默忽略 */ }
    },
    clearRecent() {
      try { localStorage.removeItem('cta.recent.v1'); } catch (e) {}
    },
    /* B17：多行程方案库（独立键 cta.savedPlans.v1，最多 8 套）与行前清单勾选（cta.packing.v1）。 */
    getSavedPlans() {
      try {
        const raw = localStorage.getItem('cta.savedPlans.v1');
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr.filter(x => x && x.id && x.plan) : [];
      } catch (e) { return []; }
    },
    saveNamedPlan(name, plan) {
      if (!plan || !plan.ok) return false;
      try {
        const list = this.getSavedPlans();
        const item = { id: 'p_' + Date.now().toString(36), name: String(name || '').trim() || ('行程方案 ' + (list.length + 1)), savedAt: new Date().toISOString(), plan };
        list.unshift(item);
        localStorage.setItem('cta.savedPlans.v1', JSON.stringify(list.slice(0, 8)));
        return true;
      } catch (e) { return false; }
    },
    deleteSavedPlan(id) {
      try {
        const next = this.getSavedPlans().filter(x => x.id !== id);
        localStorage.setItem('cta.savedPlans.v1', JSON.stringify(next));
      } catch (e) {}
    },
    getPackingChecked(sig) {
      try {
        const raw = localStorage.getItem('cta.packing.v1');
        const map = raw ? JSON.parse(raw) : {};
        return Array.isArray(map[sig]) ? map[sig] : [];
      } catch (e) { return []; }
    },
    togglePackingItem(sig, item) {
      try {
        const raw = localStorage.getItem('cta.packing.v1');
        const map = raw ? JSON.parse(raw) : {};
        const cur = Array.isArray(map[sig]) ? map[sig] : [];
        const i = cur.indexOf(item);
        if (i === -1) cur.push(item); else cur.splice(i, 1);
        map[sig] = cur;
        localStorage.setItem('cta.packing.v1', JSON.stringify(map));
        return cur;
      } catch (e) { return []; }
    },
    /* B27：旅行护照「已去过」足迹记录（独立键 cta.visited.v1，不污染 cta.store.v1）。 */
    getVisited() {
      try {
        const raw = localStorage.getItem('cta.visited.v1');
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr.filter(x => typeof x === 'string') : [];
      } catch (e) { return []; }
    },
    isVisited(id) { return this.getVisited().indexOf(id) !== -1; },
    toggleVisited(id) {
      if (typeof id !== 'string' || !id) return false;
      const list = this.getVisited();
      const i = list.indexOf(id);
      if (i === -1) list.push(id); else list.splice(i, 1);
      try { localStorage.setItem('cta.visited.v1', JSON.stringify(list)); } catch (e) {}
      return list.indexOf(id) !== -1;
    },
    /* B33：目的地个人旅行备忘录（独立键 cta.notes.v1，随备份导出导入）。 */
    getAllNotes() {
      try {
        const raw = localStorage.getItem('cta.notes.v1');
        const obj = raw ? JSON.parse(raw) : {};
        return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : {};
      } catch (e) { return {}; }
    },
    getNote(id) {
      if (typeof id !== 'string' || !id) return '';
      const v = this.getAllNotes()[id];
      return typeof v === 'string' ? v : '';
    },
    setNote(id, text) {
      if (typeof id !== 'string' || !id) return false;
      const map = this.getAllNotes();
      const val = String(text || '').trim();
      if (val) map[id] = val.slice(0, 1000); else delete map[id];
      try { localStorage.setItem('cta.notes.v1', JSON.stringify(map)); return true; } catch (e) { return false; }
    },
    /* B28：个人旅行数据一键导出/导入备份（收藏、已去过足迹、已保存方案、旅行备忘，合并去重不覆盖有效数据）。 */
    exportUserData() {
      return {
        schema: 'cta.backup.v1',
        exportedAt: new Date().toISOString(),
        favorites: this.getFavorites(),
        visited: this.getVisited(),
        savedPlans: this.getSavedPlans(),
        notes: this.getAllNotes(),
      };
    },
    importUserData(payload) {
      try {
        const obj = typeof payload === 'string' ? JSON.parse(payload) : payload;
        if (!obj || typeof obj !== 'object' || obj.schema !== 'cta.backup.v1') return { ok: false, error: 'INVALID_BACKUP' };
        const favIn = Array.isArray(obj.favorites) ? obj.favorites.filter(x => typeof x === 'string' && x) : [];
        const visIn = Array.isArray(obj.visited) ? obj.visited.filter(x => typeof x === 'string' && x) : [];
        const plansIn = Array.isArray(obj.savedPlans) ? obj.savedPlans.filter(x => x && x.id && x.plan && x.plan.ok) : [];
        const mergedFav = Array.from(new Set(state.favorites.concat(favIn)));
        state.favorites = mergedFav;
        save();
        const mergedVis = Array.from(new Set(this.getVisited().concat(visIn)));
        try { localStorage.setItem('cta.visited.v1', JSON.stringify(mergedVis)); } catch (e) {}
        if (plansIn.length) {
          const curPlans = this.getSavedPlans();
          const byId = new Map(curPlans.map(p => [p.id, p]));
          plansIn.forEach(p => { if (!byId.has(p.id)) byId.set(p.id, p); });
          try { localStorage.setItem('cta.savedPlans.v1', JSON.stringify(Array.from(byId.values()).slice(0, 8))); } catch (e) {}
        }
        if (obj.notes && typeof obj.notes === 'object' && !Array.isArray(obj.notes)) {
          const curNotes = this.getAllNotes();
          Object.keys(obj.notes).forEach(k => {
            if (typeof obj.notes[k] === 'string' && obj.notes[k].trim() && !curNotes[k]) {
              curNotes[k] = obj.notes[k].trim().slice(0, 1000);
            }
          });
          try { localStorage.setItem('cta.notes.v1', JSON.stringify(curNotes)); } catch (e) {}
        }
        return { ok: true, favorites: mergedFav.length, visited: mergedVis.length, savedPlans: this.getSavedPlans().length };
      } catch (e) { return { ok: false, error: 'PARSE_ERROR' }; }
    },
    _resetForTest() { state = emptyState(); save(); },
  };
})();
