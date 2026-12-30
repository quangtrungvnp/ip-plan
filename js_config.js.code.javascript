// ============================================================
// CONFIG — Cấu hình kết nối
// Chỉnh sửa file này khi thay đổi Google Apps Script URL
// ============================================================

const CONFIG = {
  // ⚠️ THAY THẾ bằng URL sau khi Deploy Google Apps Script
  // Vào script.google.com → Deploy → Manage deployments → Copy URL
  API_URL: 'https://script.google.com/macros/s/AKfycbxfA0dOscIqhPhjFPdDDxH5Wk_QT5f2v3ySamCZ9_napueJ1_YmP-rcJAGRWTWK8egs1g/exec',

  // Tên ứng dụng
  APP_NAME: 'IP Planning Portal',
  APP_SUB:  'VNPT Media Network',

  // Các dải IP quản lý — thêm/bớt tại đây
  IP_RANGES: [
    { range: '113.191.41', defaultLoc: '57A Huỳnh Thúc Kháng' },
    { range: '123.29.67',  defaultLoc: '97 Nguyễn Chí Thanh'  },
    { range: '14.225.101', defaultLoc: 'IDC Hòa Lạc'          },
    { range: '123.31.36',  defaultLoc: 'IDC Nam Thăng Long'    },
    { range: '123.31.37',  defaultLoc: 'IDC Nam Thăng Long'    },
    { range: '14.225.61',  defaultLoc: 'IDC Nam Thăng Long'    },
  ],

  // Danh sách vị trí cố định
  LOCATIONS: [
    '57A Huỳnh Thúc Kháng',
    '97 Nguyễn Chí Thanh',
    'IDC Hòa Lạc',
    'IDC Nam Thăng Long',
  ],

  // Màu header cho từng dải
  RANGE_COLORS: {
    '113.191.41': 'linear-gradient(135deg,#1a5fa8,#2471a3)',
    '123.29.67':  'linear-gradient(135deg,#1a7a4a,#27ae60)',
    '14.225.101': 'linear-gradient(135deg,#7d3c98,#9b59b6)',
    '123.31.36':  'linear-gradient(135deg,#c0392b,#e74c3c)',
    '123.31.37':  'linear-gradient(135deg,#c0392b,#e74c3c)',
    '14.225.61':  'linear-gradient(135deg,#c0392b,#e74c3c)',
  },

  // Cache timeout (ms) — dữ liệu được cache bao lâu trước khi reload
  CACHE_TTL: 5 * 60 * 1000, // 5 phút

  // Auto-save sau bao lâu không thao tác (ms)
  AUTOSAVE_DELAY: 3000, // 3 giây

  // Màu palette cho catalog
  COLORS: [
    '#1a5fa8','#27ae60','#e67e22','#e74c3c',
    '#9b59b6','#16a085','#2c3e50','#f39c12',
    '#c0392b','#7f8c8d'
  ],
};