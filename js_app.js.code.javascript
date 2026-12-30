// ============================================================
// APP — Logic chính: navigation, state, render
// ============================================================

// ── State ────────────────────────────────────────────────────
const STATE = {
  catalog:      { unit: [], nat: [], status: [] },
  ipData:       {},        // { range: { octet: rowObj } }
  dirtyRows:    {},        // { range: Set<octet> }
  currentRange: null,
  currentFilter:'all',
  currentSearch:'',
  autosaveTimer: null,
  selectedColors: { unit: CONFIG.COLORS[0], nat: CONFIG.COLORS[0], status: CONFIG.COLORS[0] },
  modalColor: CONFIG.COLORS[0],
};

// ── Helpers ──────────────────────────────────────────────────
function isReserved(nat) { return nat === 'Reserved'; }
function isFree(nat)     { return !nat || nat === '' || nat === 'Chưa sử dụng'; }
function rowClass(nat)   {
  if (isReserved(nat)) return 'row-reserved';
  if (!isFree(nat))    return 'row-used';
  return '';
}

function getStoreRow(range, octet) {
  if (!STATE.ipData[range]) STATE.ipData[range] = {};
  if (!STATE.ipData[range][octet]) {
    const meta = CONFIG.IP_RANGES.find(r => r.range === range) || {};
    STATE.ipData[range][octet] = {
      range, octet: String(octet),
      ip: `${range}.${octet}`,
      local: '', loc: meta.defaultLoc || '',
      unit: '', nat: '', service: '',
      status: 'Chưa sử dụng', note: '',
    };
  }
  return STATE.ipData[range][octet];
}

function markDirty(range, octet) {
  if (!STATE.dirtyRows[range]) STATE.dirtyRows[range] = new Set();
  STATE.dirtyRows[range].add(String(octet));
  document.querySelector('.unsaved-badge')?.classList.add('show');
  scheduleAutosave(range);
}

function clearDirty(range) {
  if (STATE.dirtyRows[range]) STATE.dirtyRows[range].clear();
  if (!Object.values(STATE.dirtyRows).some(s => s.size > 0)) {
    document.querySelector('.unsaved-badge')?.classList.remove('show');
  }
}

// ── Auto-save ────────────────────────────────────────────────
function scheduleAutosave(range) {
  clearTimeout(STATE.autosaveTimer);
  STATE.autosaveTimer = setTimeout(() => saveRange(range, true), CONFIG.AUTOSAVE_DELAY);
}

// ── Load dữ liệu từ Sheets ───────────────────────────────────
async function loadAllData() {
  showLoading('Đang tải dữ liệu từ Google Sheets...');
  setSyncStatus('loading', '⏳ Đang tải...');
  try {
    const data = await API.getAllData();

    // Catalog
    STATE.catalog.unit   = data.unit   || [];
    STATE.catalog.nat    = data.nat    || [];
    STATE.catalog.status = data.status || [];

    // IP Data — chuyển array → object { range: { octet: row } }
    STATE.ipData = {};
    (data.ip || []).forEach(row => {
      const r = row.range, o = row.octet;
      if (!r || o === undefined) return;
      if (!STATE.ipData[r]) STATE.ipData[r] = {};
      STATE.ipData[r][o] = row;
    });

    setSyncStatus('ok', '✅ Đã đồng bộ ' + new Date().toLocaleTimeString('vi-VN'));
    updateDashStats();
    hideLoading();
    showToast('✅ Tải dữ liệu thành công!', 'success');
  } catch (err) {
    setSyncStatus('error', '❌ Lỗi kết nối');
    hideLoading();
    showToast('❌ Lỗi: ' + err.message, 'error');
    console.error(err);
  }
}

async function reloadRange(range) {
  showLoading('Đang tải dải ' + range + '...');
  try {
    API.clearCache();
    const rows = await API.getIPRange(range);
    if (!STATE.ipData[range]) STATE.ipData[range] = {};
    rows.forEach(row => {
      STATE.ipData[range][row.octet] = row;
    });
    renderTable(range, STATE.currentFilter, STATE.currentSearch);
    hideLoading();
    showToast('🔄 Đã tải lại ' + range + '.x', 'info');
  } catch (err) {
    hideLoading();
    showToast('❌ ' + err.message, 'error');
  }
}

// ── Save ─────────────────────────────────────────────────────
async function saveRange(range, isAuto = false) {
  const dirty = STATE.dirtyRows[range];
  if (!dirty || dirty.size === 0) return;

  const rows = Array.from(dirty).map(octet => getStoreRow(range, octet));
  if (!isAuto) showLoading('Đang lưu ' + rows.length + ' dòng...');

  try {
    await API.saveBatch(range, rows);
    clearDirty(range);
    if (!isAuto) {
      hideLoading();
      showToast(`✅ Đã lưu ${rows.length} IP lên Google Sheets`, 'success');
    }
    setSyncStatus('ok', '✅ Đã lưu ' + new Date().toLocaleTimeString('vi-VN'));
  } catch (err) {
    hideLoading();
    showToast('❌ Lỗi lưu: ' + err.message, 'error');
    setSyncStatus('error', '❌ Lỗi lưu');
  }
}

// ── Cell change ──────────────────────────────────────────────
function onCellChange(range, octet, field, value) {
  getStoreRow(range, octet)[field] = value;
  markDirty(range, octet);
  // Update row highlight
  const row = document.getElementById(`row-${range.replace(/\./g,'-')}-${octet}`);
  if (row) row.classList.add('row-dirty');
}

// ── Build selects ────────────────────────────────────────────
function buildLocSelect(val, range, octet) {
  const opts = `<option value="">— Chọn —</option>` +
    CONFIG.LOCATIONS.map(loc =>
      `<option value="${loc}"${loc===val?' selected':''}>${loc}</option>`
    ).join('');
  return `<select class="cell-select" onchange="onCellChange('${range}',${octet},'loc',this.value)">${opts}</select>`;
}

function buildCatalogSelect(type, val, range, octet, field) {
  const opts = `<option value="">— Chọn —</option>` +
    STATE.catalog[type].map(item =>
      `<option value="${item.name}"${item.name===val?' selected':''}>${item.name}</option>`
    ).join('');
  return `<select class="cell-select" onchange="onCellChange('${range}',${octet},'${field}',this.value)">${opts}</select>`;
}

// ── Render bảng IP ───────────────────────────────────────────
function renderTable(range, filter, search) {
  const tbody = document.getElementById('ip-range-body');
  if (!tbody) return;
  let rows = '';
  let usedCount = 0, freeCount = 0;

  for (let i = 0; i < 256; i++) {
    const d  = getStoreRow(range, i);
    const ip = `${range}.${i}`;
    const isUsed = !isFree(d.nat);
    const isRes  = isReserved(d.nat);
    if (isUsed && !isRes) usedCount++;
    if (!isUsed) freeCount++;

    if (filter === 'used'     && (!isUsed || isRes)) continue;
    if (filter === 'free'     && isUsed)             continue;
    if (filter === 'reserved' && !isRes)             continue;
    if (search) {
      const kw  = search.toLowerCase();
      const hay = [ip, d.local, d.loc, d.nat, d.service, d.unit, d.status, d.note].join(' ').toLowerCase();
      if (!hay.includes(kw)) continue;
    }

    const isDirty = STATE.dirtyRows[range]?.has(String(i));
    const rowId   = `row-${range.replace(/\./g,'-')}-${i}`;

    rows += `<tr class="${rowClass(d.nat)}${isDirty?' row-dirty':''}" id="${rowId}">
      <td class="ip-num">${i}</td>
      <td class="ip-addr">${ip}</td>
      <td>${buildLocSelect(d.loc||'', range, i)}</td>
      <td><input class="cell-input local" value="${d.local||''}" placeholder="10.x.x.x"
          oninput="onCellChange('${range}',${i},'local',this.value)"></td>
      <td>${buildCatalogSelect('unit',   d.unit||'',   range, i, 'unit')}</td>
      <td>${buildCatalogSelect('nat',    d.nat||'',    range, i, 'nat')}</td>
      <td><input class="cell-input" value="${d.service||''}" placeholder="Tên dịch vụ..."
          oninput="onCellChange('${range}',${i},'service',this.value)"></td>
      <td>${buildCatalogSelect('status', d.status||'', range, i, 'status')}</td>
      <td><input class="cell-input" value="${d.note||''}" placeholder="Ghi chú..."
          oninput="onCellChange('${range}',${i},'note',this.value)"></td>
    </tr>`;
  }

  tbody.innerHTML = rows ||
    '<tr><td colspan="9" style="text-align:center;padding:20px;color:#aaa;">Không có dữ liệu</td></tr>';

  document.getElementById('range-badge-used').textContent = usedCount + ' đã dùng';
  document.getElementById('range-badge-free').textContent = freeCount + ' trống';

  const key = range.replace(/\./g,'-');
  const sumEl  = document.getElementById('sum-'  + key);
  const freeEl = document.getElementById('free-' + key);
  if (sumEl)  sumEl.textContent = usedCount;
  if (freeEl) freeEl.innerHTML  = `<span style="color:#27ae60;font-weight:700">${freeCount}</span>`;
  updateDashStats();
}

// ── Dashboard stats ──────────────────────────────────────────
function updateDashStats() {
  let totalUsed = 0, totalReserved = 0;
  CONFIG.IP_RANGES.forEach(({ range }) => {
    for (let i = 0; i < 256; i++) {
      const nat = STATE.ipData[range]?.[i]?.nat || '';
      if (isReserved(nat)) totalReserved++;
      else if (!isFree(nat)) totalUsed++;
    }
  });
  const u = document.getElementById('dash-used');
  const r = document.getElementById('dash-reserved');
  if (u) u.textContent = totalUsed;
  if (r) r.textContent = totalReserved;
}

// ── Navigation ───────────────────────────────────────────────
function showRange(range, el) {
  STATE.currentRange  = range;
  STATE.currentFilter = 'all';
  STATE.currentSearch = '';
  const fs = document.querySelector('.filter-search');
  if (fs) fs.value = '';

  const color = CONFIG.RANGE_COLORS[range] || 'linear-gradient(135deg,#1a5fa8,#2471a3)';
  document.getElementById('range-loc-header').style.background = color;
  document.getElementById('range-loc-header').innerHTML = `
    <div class="loc-icon">🌐</div>
    <div>
      <h2>${range}.x /24</h2>
      <p>Toàn bộ 256 địa chỉ IP</p>
    </div>
    <div class="loc-meta">
      <div class="loc-range">${range}.0/24</div>
      <div class="loc-count">256 địa chỉ</div>
    </div>`;

  document.getElementById('range-title').textContent = `📋 ${range}.x /24`;
  document.querySelectorAll('.filter-btn').forEach((b,i) => b.classList.toggle('active', i===0));

  renderTable(range, 'all', '');

  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-range').classList.add('active');
  document.getElementById('page-title').textContent = range + '.x /24';
  document.getElementById('breadcrumb').innerHTML =
    `IP Public › <span>${range}.0/24</span>`;

  document.querySelectorAll('.nav-item, .nav-sub-item').forEach(n => n.classList.remove('active'));
  if (el) el.classList.add('active');
}

function showPage(id, el, title, section) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById('page-' + id)?.classList.add('active');
  document.getElementById('page-title').textContent = title;
  document.getElementById('breadcrumb').innerHTML = section
    ? `${section} › <span>${title}</span>`
    : `<span>${title}</span>`;
  document.querySelectorAll('.nav-item, .nav-sub-item').forEach(n => n.classList.remove('active'));
  if (el) el.classList.add('active');
  if (id === 'dashboard') updateDashStats();
  if (id === 'catalog')   CATALOG_UI.renderAll();
}

// ── Filter ───────────────────────────────────────────────────
function filterTable(f, btn) {
  STATE.currentFilter = f;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderTable(STATE.currentRange, STATE.currentFilter, STATE.currentSearch);
}

function filterSearch(val) {
  STATE.currentSearch = val;
  renderTable(STATE.currentRange, STATE.currentFilter, STATE.currentSearch);
}

// ── Export CSV ───────────────────────────────────────────────
function exportCSV() {
  if (!STATE.currentRange) return;
  const range = STATE.currentRange;
  let csv = 'STT,IP Public,Vị trí,IP Local,Đơn vị quản lý,Loại NAT,Dịch vụ,Trạng thái,Ghi chú\n';
  for (let i = 0; i < 256; i++) {
    const d = getStoreRow(range, i);
    csv += `${i},"${range}.${i}","${d.loc||''}","${d.local||''}","${d.unit||''}","${d.nat||''}","${d.service||''}","${d.status||''}","${d.note||''}"\n`;
  }
  const blob = new Blob(['\uFEFF'+csv], {type:'text/csv;charset=utf-8;'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `IP_Planning_${range.replace(/\./g,'_')}_${new Date().toISOString().slice(0,10)}.csv`;
  a.click();
  showToast('📥 Đã xuất CSV: ' + range + '.x', 'info');
}

// ── UI Helpers ───────────────────────────────────────────────
function setSyncStatus(type, text) {
  const el = document.getElementById('sync-status');
  if (!el) return;
  el.className = 'sync-status sync-' + type;
  el.textContent = text;
}

function showLoading(text = 'Đang xử lý...') {
  const el = document.getElementById('loading-overlay');
  if (el) { el.classList.add('show'); el.querySelector('.loading-text').textContent = text; }
}

function hideLoading() {
  document.getElementById('loading-overlay')?.classList.remove('show');
}

function showToast(msg, type = 'success') {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.className = `toast ${type} show`;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 3000);
}

// ── Init ─────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Build sidebar IP list
  const navContainer = document.getElementById('nav-ip-list');
  CONFIG.IP_RANGES.forEach(({ range }) => {
    const el = document.createElement('div');
    el.className = 'nav-sub-item';
    el.innerHTML = `<span class="ip-pill">${range}.x /24</span><span class="ip-cnt">256</span>`;
    el.onclick = () => showRange(range, el);
    navContainer.appendChild(el);
  });

  // Load data
  loadAllData();
});