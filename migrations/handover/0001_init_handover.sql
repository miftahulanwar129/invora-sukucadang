-- ============================================================================
-- INVORA WMS — ALPA8, ALPA9, ALPA10 (DATABASE BERGILIR: DATA PENYERAHAN / BONAN)
-- Tanpa FOREIGN KEY lintas database — setiap baris menyimpan salinan data penting
-- Mendukung carry-over otomatis item BELUM CLOSE ke DB penyerahan aktif sebelum reset
-- ============================================================================

CREATE TABLE IF NOT EXISTS bonan_headers (
  no_bonan TEXT PRIMARY KEY,
  tx_code TEXT UNIQUE,
  no_mesin TEXT NOT NULL DEFAULT '',
  no_spk TEXT NOT NULL DEFAULT '',
  department_id TEXT,
  department_name TEXT NOT NULL DEFAULT '',
  receiver_name TEXT NOT NULL,
  pic_name TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  operator_nik TEXT NOT NULL,
  operator_name TEXT NOT NULL,
  carried_from_db TEXT DEFAULT NULL, -- Diisi mis. 'ALPA8' jika hasil carry-over saat reset
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bonan_items (
  id TEXT PRIMARY KEY,
  tx_code TEXT UNIQUE,
  no_bonan TEXT NOT NULL,
  material_id TEXT NOT NULL,
  material_code TEXT NOT NULL DEFAULT '',
  material_name TEXT NOT NULL DEFAULT '',
  material_unit TEXT NOT NULL DEFAULT 'PCS',
  rack_id TEXT NOT NULL,
  rack_code TEXT NOT NULL DEFAULT '',
  storloc_id TEXT NOT NULL,
  storloc_code TEXT NOT NULL DEFAULT '',
  storloc_name TEXT NOT NULL DEFAULT '',
  plant_code TEXT NOT NULL,
  qty_out INTEGER NOT NULL CHECK (qty_out > 0),
  qty_returned INTEGER NOT NULL DEFAULT 0 CHECK (qty_returned >= 0),
  handover_status TEXT NOT NULL DEFAULT 'BELUM CLOSE',
  handover_date TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bonan_created ON bonan_headers(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bonan_items_no ON bonan_items(no_bonan);
CREATE INDEX IF NOT EXISTS idx_bonan_items_status ON bonan_items(handover_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bonan_items_mat ON bonan_items(material_code, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bonan_items_handover_date ON bonan_items(handover_date DESC);
