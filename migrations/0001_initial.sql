-- INVORA WMS — Skema Revisi 3 (Departement, StorLoc Warna, Rak A1, Min/Max Kondisional, Bonan ddmmyynobon)

CREATE TABLE IF NOT EXISTS users (
  nik TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('operator', 'admin', 'pengawas')),
  password_hash TEXT NOT NULL,
  page_permissions_json TEXT DEFAULT NULL,
  token_version INTEGER NOT NULL DEFAULT 1,
  must_change_password INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plants (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#0B5E3B',
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS storlocs (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '#2E7D32',
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  color TEXT NOT NULL DEFAULT '#0B5E3B',
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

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

CREATE TABLE IF NOT EXISTS bonan_headers (
  no_bonan TEXT PRIMARY KEY,
  no_mesin TEXT NOT NULL DEFAULT '',
  no_spk TEXT NOT NULL DEFAULT '',
  department_id TEXT,
  department_name TEXT NOT NULL DEFAULT '',
  receiver_name TEXT NOT NULL,
  pic_name TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  operator_nik TEXT NOT NULL,
  operator_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bonan_items (
  id TEXT PRIMARY KEY,
  no_bonan TEXT NOT NULL,
  material_id TEXT NOT NULL,
  rack_id TEXT NOT NULL,
  storloc_id TEXT NOT NULL,
  plant_code TEXT NOT NULL,
  qty_out INTEGER NOT NULL CHECK (qty_out > 0),
  qty_returned INTEGER NOT NULL DEFAULT 0 CHECK (qty_returned >= 0),
  handover_status TEXT NOT NULL DEFAULT 'BELUM CLOSE',
  handover_date TEXT DEFAULT NULL,
  FOREIGN KEY (no_bonan) REFERENCES bonan_headers(no_bonan),
  FOREIGN KEY (material_id) REFERENCES materials(id)
);

CREATE TABLE IF NOT EXISTS stock_transactions (
  id TEXT PRIMARY KEY,
  client_tx_id TEXT UNIQUE,
  tx_type TEXT NOT NULL CHECK (tx_type IN ('IN', 'OUT', 'MUTATION', 'RETURN', 'ADJUST', 'UNDO')),
  material_id TEXT NOT NULL,
  from_storloc_id TEXT,
  from_rack_id TEXT,
  to_storloc_id TEXT,
  to_rack_id TEXT,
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
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (material_id) REFERENCES materials(id)
);

CREATE TABLE IF NOT EXISTS material_labels (
  id TEXT PRIMARY KEY,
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
  qty INTEGER NOT NULL CHECK (qty > 0),
  requester_name TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  operator_nik TEXT NOT NULL,
  operator_name TEXT NOT NULL,
  printed_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (material_id) REFERENCES materials(id)
);

CREATE TABLE IF NOT EXISTS login_attempts (
  rate_key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_nik TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  action TEXT NOT NULL,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_stocks_material ON stocks(material_id);
CREATE INDEX IF NOT EXISTS idx_stocks_rack ON stocks(rack_id);
CREATE INDEX IF NOT EXISTS idx_tx_created ON stock_transactions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bonan_created ON bonan_headers(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bonan_items_no ON bonan_items(no_bonan);
CREATE INDEX IF NOT EXISTS idx_labels_qr ON material_labels(qr_token);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
