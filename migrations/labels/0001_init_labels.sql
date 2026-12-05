-- ============================================================================
-- INVORA WMS — ALPA2, ALPA3, ALPA4 (DATABASE BERGILIR: PEMBUATAN LABEL)
-- Tanpa FOREIGN KEY lintas database — setiap baris menyimpan salinan data penting
-- ============================================================================

CREATE TABLE IF NOT EXISTS material_labels (
  id TEXT PRIMARY KEY,
  tx_code TEXT UNIQUE,               -- Kode unik idempotensi dari antrean_pencatatan
  qr_token TEXT NOT NULL UNIQUE,
  material_id TEXT NOT NULL,
  material_code TEXT NOT NULL,
  material_name TEXT NOT NULL,
  rack_id TEXT,
  rack_code TEXT,
  storloc_id TEXT NOT NULL,
  storloc_code TEXT NOT NULL,
  storloc_name TEXT NOT NULL,
  plant_code TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty >= 0),
  requester_name TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  operator_nik TEXT NOT NULL,
  operator_name TEXT NOT NULL,
  printed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_labels_printed ON material_labels(printed_at DESC);
CREATE INDEX IF NOT EXISTS idx_labels_material_code ON material_labels(material_code, printed_at DESC);
CREATE INDEX IF NOT EXISTS idx_labels_qr ON material_labels(qr_token);
CREATE INDEX IF NOT EXISTS idx_labels_operator ON material_labels(operator_nik, printed_at DESC);
