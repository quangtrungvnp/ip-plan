// ============================================================
// GOOGLE APPS SCRIPT — IP Planning API
// Dán toàn bộ code này vào: script.google.com
// Tạo mới project → Deploy → Web App → Anyone can access
// ============================================================

const SHEET_ID = SpreadsheetApp.getActiveSpreadsheet().getId();

// Tên các tab trong Google Sheets
const TABS = {
  ip:     'IP_Data',
  unit:   'Catalog_Unit',
  nat:    'Catalog_NAT',
  status: 'Catalog_Status',
  log:    'Change_Log'
};

// ============================================================
// CORS HEADER — cho phép web app gọi API
// ============================================================
function setCORSHeaders(output) {
  return output
    .setMimeType(ContentService.MimeType.JSON)
    .setHeader('Access-Control-Allow-Origin', '*')
    .setHeader('Access-Control-Allow-Methods', 'GET, POST')
    .setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

// ============================================================
// GET — Đọc dữ liệu
// ============================================================
function doGet(e) {
  try {
    const action = e.parameter.action || 'getAll';
    const sheet  = e.parameter.sheet  || TABS.ip;
    let result;

    switch (action) {
      case 'getAll':       result = getAllData();         break;
      case 'getSheet':     result = getSheetData(sheet); break;
      case 'getCatalogs':  result = getCatalogs();       break;
      case 'getIPRange':   result = getIPRange(e.parameter.range); break;
      case 'ping':         result = { status: 'ok', time: new Date().toISOString() }; break;
      default:             result = { error: 'Unknown action' };
    }

    return setCORSHeaders(
      ContentService.createTextOutput(JSON.stringify({ success: true, data: result }))
    );
  } catch (err) {
    return setCORSHeaders(
      ContentService.createTextOutput(JSON.stringify({ success: false, error: err.message }))
    );
  }
}

// ============================================================
// POST — Ghi dữ liệu
// ============================================================
function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents);
    const action  = payload.action;
    let result;

    switch (action) {
      case 'saveIP':          result = saveIPRow(payload.data);           break;
      case 'saveBatch':       result = saveBatch(payload.range, payload.rows); break;
      case 'addCatalog':      result = addCatalogItem(payload.type, payload.item); break;
      case 'updateCatalog':   result = updateCatalogItem(payload.type, payload.idx, payload.item); break;
      case 'deleteCatalog':   result = deleteCatalogItem(payload.type, payload.idx); break;
      case 'initSheets':      result = initSheets();                      break;
      default:                result = { error: 'Unknown action' };
    }

    return setCORSHeaders(
      ContentService.createTextOutput(JSON.stringify({ success: true, data: result }))
    );
  } catch (err) {
    return setCORSHeaders(
      ContentService.createTextOutput(JSON.stringify({ success: false, error: err.message }))
    );
  }
}

// ============================================================
// ĐỌC DỮ LIỆU
// ============================================================

function getAllData() {
  return {
    ip:      getSheetData(TABS.ip),
    unit:    getSheetData(TABS.unit),
    nat:     getSheetData(TABS.nat),
    status:  getSheetData(TABS.status),
  };
}

function getCatalogs() {
  return {
    unit:   getSheetData(TABS.unit),
    nat:    getSheetData(TABS.nat),
    status: getSheetData(TABS.status),
  };
}

function getSheetData(sheetName) {
  const ss    = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(sheetName);
  if (!sheet) return [];

  const rows = sheet.getDataRange().getValues();
  if (rows.length < 2) return [];

  const headers = rows[0].map(h => String(h).trim());
  return rows.slice(1)
    .filter(row => row.some(cell => cell !== ''))
    .map(row => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i] !== undefined ? String(row[i]) : ''; });
      return obj;
    });
}

function getIPRange(range) {
  if (!range) return [];
  const ss    = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(TABS.ip);
  if (!sheet) return [];

  const rows    = sheet.getDataRange().getValues();
  const headers = rows[0].map(h => String(h).trim());
  const rangeIdx = headers.indexOf('range');

  return rows.slice(1)
    .filter(row => String(row[rangeIdx]) === range)
    .map(row => {
      const obj = {};
      headers.forEach((h, i) => { obj[h] = row[i] !== undefined ? String(row[i]) : ''; });
      return obj;
    });
}

// ============================================================
// GHI DỮ LIỆU IP
// ============================================================

function saveIPRow(data) {
  // data = { range, octet, local, loc, unit, nat, service, status, note }
  const ss    = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(TABS.ip);
  const rows  = sheet.getDataRange().getValues();
  const headers = rows[0].map(h => String(h).trim());

  const rangeIdx  = headers.indexOf('range');
  const octetIdx  = headers.indexOf('octet');

  // Tìm row hiện có
  let targetRow = -1;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][rangeIdx]) === data.range &&
        String(rows[i][octetIdx]) === String(data.octet)) {
      targetRow = i + 1; // 1-indexed
      break;
    }
  }

  const rowData = headers.map(h => data[h] !== undefined ? data[h] : '');

  if (targetRow > 0) {
    sheet.getRange(targetRow, 1, 1, rowData.length).setValues([rowData]);
  } else {
    sheet.appendRow(rowData);
  }

  writeLog('UPDATE', data.range + '.' + data.octet, data);
  return { saved: true, row: targetRow };
}

function saveBatch(range, rows) {
  // rows = array of IP data objects
  rows.forEach(row => saveIPRow({ ...row, range }));
  writeLog('BATCH_SAVE', range, { count: rows.length });
  return { saved: rows.length };
}

// ============================================================
// QUẢN LÝ CATALOG
// ============================================================

function addCatalogItem(type, item) {
  const sheetName = TABS[type];
  if (!sheetName) throw new Error('Invalid catalog type: ' + type);

  const ss    = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(sheetName);
  const rows  = sheet.getDataRange().getValues();
  const headers = rows[0];

  const rowData = headers.map(h => item[h] !== undefined ? item[h] : '');
  sheet.appendRow(rowData);
  writeLog('ADD_CATALOG', type, item);
  return { added: true };
}

function updateCatalogItem(type, idx, item) {
  const sheetName = TABS[type];
  if (!sheetName) throw new Error('Invalid catalog type: ' + type);

  const ss    = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(sheetName);
  const rows  = sheet.getDataRange().getValues();
  const headers = rows[0];

  const rowNum  = idx + 2; // header=1, data starts at 2
  const rowData = headers.map(h => item[h] !== undefined ? item[h] : '');
  sheet.getRange(rowNum, 1, 1, rowData.length).setValues([rowData]);
  writeLog('UPDATE_CATALOG', type + '[' + idx + ']', item);
  return { updated: true };
}

function deleteCatalogItem(type, idx) {
  const sheetName = TABS[type];
  if (!sheetName) throw new Error('Invalid catalog type: ' + type);

  const ss    = SpreadsheetApp.openById(SHEET_ID);
  const sheet = ss.getSheetByName(sheetName);
  sheet.deleteRow(idx + 2);
  writeLog('DELETE_CATALOG', type + '[' + idx + ']', {});
  return { deleted: true };
}

// ============================================================
// KHỞI TẠO SHEETS (chạy 1 lần đầu)
// ============================================================

function initSheets() {
  const ss = SpreadsheetApp.openById(SHEET_ID);

  // IP_Data
  createOrClearSheet(ss, TABS.ip, [
    'range','octet','ip','local','loc','unit','nat','service','status','note','updated_by','updated_at'
  ]);

  // Catalog_Unit
  createOrClearSheet(ss, TABS.unit, ['name','desc','color']);
  const unitSheet = ss.getSheetByName(TABS.unit);
  const defaultUnits = [
    ['VNPT VAS','Dịch vụ giá trị gia tăng','#1a5fa8'],
    ['TSC','Trung tâm dịch vụ kỹ thuật','#27ae60'],
    ['FINTECH','Tài chính công nghệ','#e67e22'],
    ['GDS','Giải pháp dữ liệu toàn cầu','#9b59b6'],
    ['VNPT Media','Truyền thông & Nội dung số','#c0392b'],
    ['VNPT IT','Công nghệ thông tin VNPT','#16a085'],
    ['Phòng Hạ tầng','Quản lý hạ tầng mạng','#2c3e50'],
    ['Phòng An ninh','An ninh thông tin','#e74c3c'],
  ];
  unitSheet.getRange(2, 1, defaultUnits.length, 3).setValues(defaultUnits);

  // Catalog_NAT
  createOrClearSheet(ss, TABS.nat, ['name','desc','color']);
  const natSheet = ss.getSheetByName(TABS.nat);
  const defaultNAT = [
    ['Static NAT','Ánh xạ 1-1 IP Public ↔ IP Local','#1a5fa8'],
    ['Source NAT','Nhiều IP nội bộ → 1 IP Public','#e67e22'],
    ['Destination NAT','Chuyển hướng traffic inbound','#9b59b6'],
    ['PAT/Overload','Port Address Translation','#f39c12'],
    ['VPN NAT','NAT qua tunnel VPN','#16a085'],
    ['Management','IP quản trị hệ thống','#7f8c8d'],
    ['Voice/SIP','NAT cho dịch vụ thoại SIP','#9b59b6'],
    ['Sandbox','Môi trường kiểm thử','#7f8c8d'],
    ['Reserved','Dự phòng – không cấp phát','#e74c3c'],
  ];
  natSheet.getRange(2, 1, defaultNAT.length, 3).setValues(defaultNAT);

  // Catalog_Status
  createOrClearSheet(ss, TABS.status, ['name','desc','color']);
  const statusSheet = ss.getSheetByName(TABS.status);
  const defaultStatus = [
    ['Đang sử dụng','IP đã được cấp và hoạt động','#27ae60'],
    ['Chưa sử dụng','IP còn trống chưa cấp phát','#bdc3c7'],
    ['Dự phòng','Reserved – giữ chỗ chưa dùng','#e67e22'],
    ['Tạm ngưng','Đang tạm dừng dịch vụ','#f39c12'],
    ['Hủy bỏ','IP đã thu hồi','#e74c3c'],
    ['Kiểm thử','Đang trong giai đoạn test','#3498db'],
  ];
  statusSheet.getRange(2, 1, defaultStatus.length, 3).setValues(defaultStatus);

  // Change_Log
  createOrClearSheet(ss, TABS.log, ['timestamp','action','target','detail','user']);

  return { initialized: true };
}

function createOrClearSheet(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  } else {
    sheet.clearContents();
  }
  sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
  sheet.getRange(1, 1, 1, headers.length)
    .setBackground('#1a5fa8')
    .setFontColor('#ffffff')
    .setFontWeight('bold');
  return sheet;
}

// ============================================================
// CHANGE LOG
// ============================================================

function writeLog(action, target, detail) {
  try {
    const ss    = SpreadsheetApp.openById(SHEET_ID);
    const sheet = ss.getSheetByName(TABS.log);
    if (!sheet) return;
    sheet.appendRow([
      new Date().toISOString(),
      action,
      target,
      JSON.stringify(detail),
      Session.getActiveUser().getEmail() || 'anonymous'
    ]);
  } catch(e) { /* ignore log errors */ }
}