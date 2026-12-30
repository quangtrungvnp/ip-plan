// ============================================================
// API — Giao tiếp với Google Apps Script
// ============================================================

const API = (() => {

  // Cache layer
  const _cache = {};

  function _cacheKey(action, params) {
    return action + JSON.stringify(params || {});
  }

  function _isCacheValid(key) {
    return _cache[key] && (Date.now() - _cache[key].ts < CONFIG.CACHE_TTL);
  }

  // ── GET request ──────────────────────────────────────────
  async function get(action, params = {}) {
    const key = _cacheKey(action, params);
    if (_isCacheValid(key)) return _cache[key].data;

    const qs = new URLSearchParams({ action, ...params }).toString();
    const url = `${CONFIG.API_URL}?${qs}`;

    const res  = await fetch(url);
    const json = await res.json();
    if (!json.success) throw new Error(json.error || 'API Error');

    _cache[key] = { data: json.data, ts: Date.now() };
    return json.data;
  }

  // ── POST request ─────────────────────────────────────────
  async function post(action, data = {}) {
    const res = await fetch(CONFIG.API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...data }),
    });
    const json = await res.json();
    if (!json.success) throw new Error(json.error || 'API Error');

    // Invalidate related cache
    Object.keys(_cache).forEach(k => {
      if (k.includes('get')) delete _cache[k];
    });

    return json.data;
  }

  // ── Public API ───────────────────────────────────────────

  async function getAllData() {
    return get('getAll');
  }

  async function getCatalogs() {
    return get('getCatalogs');
  }

  async function getIPRange(range) {
    return get('getIPRange', { range });
  }

  async function saveIPRow(rowData) {
    return post('saveIP', { data: rowData });
  }

  async function saveBatch(range, rows) {
    return post('saveBatch', { range, rows });
  }

  async function addCatalogItem(type, item) {
    return post('addCatalog', { type, item });
  }

  async function updateCatalogItem(type, idx, item) {
    return post('updateCatalog', { type, idx, item });
  }

  async function deleteCatalogItem(type, idx) {
    return post('deleteCatalog', { type, idx });
  }

  async function initSheets() {
    return post('initSheets', {});
  }

  async function ping() {
    return get('ping');
  }

  function clearCache() {
    Object.keys(_cache).forEach(k => delete _cache[k]);
  }

  return {
    getAllData, getCatalogs, getIPRange,
    saveIPRow, saveBatch,
    addCatalogItem, updateCatalogItem, deleteCatalogItem,
    initSheets, ping, clearCache,
  };
})();