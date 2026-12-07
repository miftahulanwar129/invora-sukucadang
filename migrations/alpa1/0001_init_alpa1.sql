-- ============================================================================
-- INVORA WMS — ALPA1 (DATABASE INTI — TIDAK PERNAH DIRESET)
-- PT Dellifood Sentosa Corpindo (Gudang Sparepart)
-- Berisi: Master Data, BIN Loc, Saldo Stok, Pemakaian Bulanan, Favorit,
--         Pengaturan Rotasi, Arsip, Antrean Pencatatan (a-b-c), Audit Supervisor
-- ============================================================================

-- 1. Master Pengguna (Operator, Admin, Pengawas) + PIN Supervisor per akun
CREATE TABLE IF NOT EXISTS users (
  nik TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('operator', 'admin', 'pengawas')),
  email TEXT DEFAULT NULL,
  password_hash TEXT NOT NULL,
  pin_hash TEXT DEFAULT NULL,
  page_permissions_json TEXT DEFAULT NULL,
  token_version INTEGER NOT NULL DEFAULT 1,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 2. Master Plant
CREATE TABLE IF NOT EXISTS plants (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#0B5E3B',
  is_active INTEGER NOT NULL DEFAULT 1
);

-- 3. Master StorLoc / Jalur
CREATE TABLE IF NOT EXISTS storlocs (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#2E7D32',
  is_active INTEGER NOT NULL DEFAULT 1
);

-- 4. Master Kategori Barang
CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#0B5E3B',
  is_active INTEGER NOT NULL DEFAULT 1
);

-- 5. Master Departemen
CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 6. Master Alasan Transaksi
CREATE TABLE IF NOT EXISTS reasons (
  id TEXT PRIMARY KEY,
  tx_type TEXT NOT NULL DEFAULT 'ALL',
  name TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tx_type, name)
);

-- 7. Master Rak / BIN Loc
CREATE TABLE IF NOT EXISTS racks (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  rack_name TEXT NOT NULL,
  level TEXT NOT NULL,
  storloc_id TEXT NOT NULL,
  pos_x INTEGER NOT NULL DEFAULT 0,
  pos_y INTEGER NOT NULL DEFAULT 0,
  qr_code TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (storloc_id) REFERENCES storlocs(id)
);

-- 8. Master Barang (Sparepart)
CREATE TABLE IF NOT EXISTS materials (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  unit TEXT NOT NULL DEFAULT 'PCS',
  aliases_json TEXT NOT NULL DEFAULT '[]',
  category_id TEXT NOT NULL,
  plant_code TEXT NOT NULL,
  default_storloc_id TEXT NOT NULL,
  min_stock INTEGER DEFAULT NULL,
  max_stock INTEGER DEFAULT NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (category_id) REFERENCES categories(id),
  FOREIGN KEY (plant_code) REFERENCES plants(code),
  FOREIGN KEY (default_storloc_id) REFERENCES storlocs(id)
);

-- 9. Saldo Stok (HANYA di ALPA1 agar tidak hilang saat reset DB bergilir; TIDAK BOLEH MINUS)
CREATE TABLE IF NOT EXISTS stocks (
  id TEXT PRIMARY KEY,
  material_id TEXT NOT NULL,
  storloc_id TEXT NOT NULL,
  rack_id TEXT NOT NULL,
  plant_code TEXT NOT NULL DEFAULT 'P101',
  qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (material_id, storloc_id, rack_id, plant_code),
  FOREIGN KEY (material_id) REFERENCES materials(id),
  FOREIGN KEY (storloc_id) REFERENCES storlocs(id),
  FOREIGN KEY (rack_id) REFERENCES racks(id)
);

-- 10. Rate-Limiting Login Persisten
CREATE TABLE IF NOT EXISTS login_attempts (
  rate_key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 11. Ringkasan Pemakaian Bulanan (Disimpan sebelum reset DB Transaksi/Penyerahan)
CREATE TABLE IF NOT EXISTS pemakaian_bulanan (
  id TEXT PRIMARY KEY,
  year_month TEXT NOT NULL,          -- Format: 'YYYY-MM'
  material_id TEXT NOT NULL,
  material_code TEXT NOT NULL,
  material_name TEXT NOT NULL,
  material_unit TEXT NOT NULL DEFAULT 'PCS',
  storloc_code TEXT NOT NULL DEFAULT '',
  plant_code TEXT NOT NULL DEFAULT 'P101',
  qty_in INTEGER NOT NULL DEFAULT 0,
  qty_out INTEGER NOT NULL DEFAULT 0,
  qty_return INTEGER NOT NULL DEFAULT 0,
  qty_mutation INTEGER NOT NULL DEFAULT 0,
  qty_adjust INTEGER NOT NULL DEFAULT 0,
  tx_count INTEGER NOT NULL DEFAULT 0,
  source_db TEXT NOT NULL,           -- Mis. 'ALPA5'
  archived_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (year_month, material_code, storloc_code, plant_code, source_db)
);

-- 12. Favorit Pencarian per User
CREATE TABLE IF NOT EXISTS favorit_pencarian (
  id TEXT PRIMARY KEY,
  user_nik TEXT NOT NULL,
  material_id TEXT NOT NULL,
  material_code TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_nik, material_id)
);

-- 13. Pengaturan Rotasi Database Bergilir (Label, Transaksi, Penyerahan)
CREATE TABLE IF NOT EXISTS pengaturan_rotasi (
  group_name TEXT PRIMARY KEY CHECK (group_name IN ('label', 'transaksi', 'penyerahan')),
  active_db TEXT NOT NULL,
  previous_db TEXT DEFAULT NULL,
  pending_reset_db TEXT DEFAULT NULL,
  cycle_dbs_json TEXT NOT NULL,      -- JSON array 3 slot, mis. ["ALPA5","ALPA6","ALPA7"]
  warn_threshold_pct INTEGER NOT NULL DEFAULT 70,
  full_threshold_pct INTEGER NOT NULL DEFAULT 90,
  max_db_bytes INTEGER NOT NULL DEFAULT 524288000, -- 500 MB
  last_rotated_at TEXT DEFAULT NULL,
  updated_by_nik TEXT DEFAULT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 14. Catatan Arsip & Kunci Reset (Reset transaksi/penyerahan terkunci sampai status = DOWNLOADED)
CREATE TABLE IF NOT EXISTS arsip (
  id TEXT PRIMARY KEY,
  group_name TEXT NOT NULL CHECK (group_name IN ('label', 'transaksi', 'penyerahan', 'backup_alpa1')),
  target_db TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_format TEXT NOT NULL DEFAULT 'xlsx',
  row_count INTEGER NOT NULL DEFAULT 0,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  period_start TEXT DEFAULT NULL,
  period_end TEXT DEFAULT NULL,
  summary_saved INTEGER NOT NULL DEFAULT 0, -- 1 jika pemakaian_bulanan sudah disimpan
  status TEXT NOT NULL DEFAULT 'DOWNLOADED' CHECK (status IN ('DOWNLOADED', 'RESET_DONE')),
  downloaded_by_nik TEXT NOT NULL,
  downloaded_by_name TEXT NOT NULL,
  downloaded_at TEXT NOT NULL DEFAULT (datetime('now')),
  reset_at TEXT DEFAULT NULL,
  reset_by_nik TEXT DEFAULT NULL
);

-- 15. Antrean Pencatatan (Outbox untuk alur atomik a-b-c lintas database)
CREATE TABLE IF NOT EXISTS antrean_pencatatan (
  id TEXT PRIMARY KEY,
  tx_code TEXT NOT NULL UNIQUE,      -- Kode unik idempotensi mencegah duplikasi di DB aktif
  target_group TEXT NOT NULL CHECK (target_group IN ('label', 'transaksi', 'penyerahan')),
  target_db TEXT NOT NULL,
  event_type TEXT NOT NULL,          -- Mis. 'STOCK_TX', 'BONAN_CREATE', 'BONAN_RETURN', 'LABEL_CREATE', 'AUDIT'
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DONE', 'FAILED')),
  retry_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  completed_at TEXT DEFAULT NULL
);

-- 16. Audit Supervisor (Tersimpan permanen di ALPA1, tidak hilang saat reset)
CREATE TABLE IF NOT EXISTS audit_supervisor (
  id TEXT PRIMARY KEY,
  supervisor_nik TEXT NOT NULL,
  supervisor_name TEXT NOT NULL,
  action TEXT NOT NULL,              -- ROTATE_DB, DOWNLOAD_ARCHIVE, RESET_DB, CARRYOVER_BONAN, SET_PIN, ADJUST, UNDO
  target_db TEXT DEFAULT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  pin_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- ================= INDEKS ALPA1 =================
CREATE INDEX IF NOT EXISTS idx_stocks_material ON stocks(material_id);
CREATE INDEX IF NOT EXISTS idx_stocks_rack ON stocks(rack_id);
CREATE INDEX IF NOT EXISTS idx_stocks_storloc_plant ON stocks(storloc_id, plant_code);
CREATE INDEX IF NOT EXISTS idx_materials_code ON materials(code);
CREATE INDEX IF NOT EXISTS idx_racks_storloc ON racks(storloc_id);
CREATE INDEX IF NOT EXISTS idx_pemakaian_ym_mat ON pemakaian_bulanan(year_month, material_code);
CREATE INDEX IF NOT EXISTS idx_favorit_user ON favorit_pencarian(user_nik, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_arsip_db_status ON arsip(target_db, status, downloaded_at DESC);
CREATE INDEX IF NOT EXISTS idx_antrean_status ON antrean_pencatatan(status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_audit_spv_created ON audit_supervisor(created_at DESC);

-- ================= SEED AWAL PENGATURAN ROTASI =================
INSERT OR IGNORE INTO pengaturan_rotasi (group_name, active_db, previous_db, pending_reset_db, cycle_dbs_json, warn_threshold_pct, full_threshold_pct, max_db_bytes)
VALUES
  ('label',      'ALPA2', NULL, NULL, '["ALPA2","ALPA3","ALPA4"]',  70, 90, 524288000),
  ('transaksi',  'ALPA5', NULL, NULL, '["ALPA5","ALPA6","ALPA7"]',  70, 90, 524288000),
  ('penyerahan', 'ALPA8', NULL, NULL, '["ALPA8","ALPA9","ALPA10"]', 70, 90, 524288000);
