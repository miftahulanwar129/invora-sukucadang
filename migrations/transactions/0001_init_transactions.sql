-- ============================================================================
-- INVORA WMS — ALPA5, ALPA6, ALPA7 (DATABASE BERGILIR: TRANSAKSI & AUDIT TRAIL)
-- Tanpa FOREIGN KEY lintas database — setiap baris menyimpan salinan data penting
-- ============================================================================

CREATE TABLE IF NOT EXISTS stock_transactions (
  id TEXT PRIMARY KEY,
  tx_code TEXT UNIQUE,               -- Kode unik idempotensi dari antrean_pencatatan
  client_tx_id TEXT UNIQUE,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('IN', 'OUT', 'MUTATION', 'RETURN', 'ADJUST', 'OPNAME', 'UNDO')),
  material_id TEXT NOT NULL,
  material_code TEXT NOT NULL DEFAULT '',
  material_name TEXT NOT NULL DEFAULT '',
  material_unit TEXT NOT NULL DEFAULT 'PCS',
  from_storloc_id TEXT,
  from_storloc_code TEXT,
  from_storloc_name TEXT,
  from_rack_id TEXT,
  from_rack_code TEXT,
  to_storloc_id TEXT,
  to_storloc_code TEXT,
  to_storloc_name TEXT,
  to_rack_id TEXT,
  to_rack_code TEXT,
  plant_code TEXT,
  qty INTEGER NOT NULL CHECK (qty >= 0),
  stock_before INTEGER NOT NULL DEFAULT 0,
  stock_after INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT '',
  no_bonan TEXT,
  no_mesin TEXT,
  no_spk TEXT,
  department_name TEXT,
  receiver_name TEXT,
  pic_name TEXT,
  operator_nik TEXT NOT NULL,
  operator_name TEXT NOT NULL,
  supervisor_verified INTEGER NOT NULL DEFAULT 0,
  ref_tx_id TEXT,
  is_undone INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  tx_code TEXT UNIQUE,
  actor_nik TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indeks wajib: waktu, kode barang, jenis transaksi
CREATE INDEX IF NOT EXISTS idx_tx_created ON stock_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_material_code ON stock_transactions(material_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_type_created ON stock_transactions(tx_type, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tx_no_bonan ON stock_transactions(no_bonan);
CREATE INDEX IF NOT EXISTS idx_tx_operator ON stock_transactions(operator_nik, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
