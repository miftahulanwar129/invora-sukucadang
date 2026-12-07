-- INVORA WMS — Seed Demo ALPA1 (Master Data, Saldo Stok, & PIN Demo Supervisor: 1234)
-- SHA-256('1234') = 03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4 (auto-upgrade ke PBKDF2 saat dipakai)

INSERT OR IGNORE INTO users (nik, name, role, password_hash, pin_hash, is_active) VALUES
  ('100001', 'Admin Gudang', 'admin', '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9', '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4', 1),
  ('200001', 'Hendra Wijaya', 'pengawas', 'dc877932c1eab1090656cc35e8402c1abec8e7b09e1d36aae23c23b9fb742e75', '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4', 1),
  ('300001', 'Budi Santoso', 'operator', 'ec6e1c25258002eb1c67d15c7f45da7945fa4c58778fd7d88faa5e53e3b4698d', NULL, 1),
  ('300002', 'Rina Wijaya', 'operator', 'ec6e1c25258002eb1c67d15c7f45da7945fa4c58778fd7d88faa5e53e3b4698d', NULL, 1);

INSERT OR IGNORE INTO plants (code, name, color, is_active) VALUES
  ('P101', 'Plant Cikarang 1', '#0B5E3B', 1),
  ('P102', 'Plant Cikarang 2', '#D9822B', 1);

INSERT OR IGNORE INTO storlocs (id, code, name, color, is_active) VALUES
  ('sl-elk', 'SL-ELK', 'Jalur Elektrikal', '#1565C0', 1),
  ('sl-mek', 'SL-MEK', 'Jalur Mekanikal', '#2E7D32', 1),
  ('sl-pnu', 'SL-PNU', 'Jalur Pneumatik', '#00796B', 1),
  ('sl-con', 'SL-CON', 'Jalur Consumable', '#D9822B', 1);

INSERT OR IGNORE INTO categories (id, name, color, is_active) VALUES
  ('cat-1', 'Bearing & Belt', '#2E7D32', 1),
  ('cat-2', 'Sensor & Elektrikal', '#1565C0', 1),
  ('cat-3', 'Pneumatik & Valve', '#00897B', 1),
  ('cat-4', 'Seal & Hidrolik', '#D9822B', 1),
  ('cat-5', 'Consumable & Pelumas', '#8E24AA', 1);

INSERT OR IGNORE INTO departments (id, name, is_active) VALUES
  ('dep-1', 'Maintenance', 1),
  ('dep-2', 'Produksi Line 1', 1),
  ('dep-3', 'Produksi Line 2', 1),
  ('dep-4', 'Utility', 1),
  ('dep-5', 'QC & QA', 1);

INSERT OR IGNORE INTO reasons (id, tx_type, name, is_active) VALUES
  ('rsn-1', 'IN', 'Kedatangan PO Supplier', 1),
  ('rsn-2', 'OUT', 'Perbaikan Mesin (Breakdown)', 1),
  ('rsn-3', 'OUT', 'Preventive Maintenance (PM)', 1),
  ('rsn-4', 'MUTATION', 'Penataan Ulang Rak', 1),
  ('rsn-5', 'RETURN', 'Sisa Pakai Lapangan', 1),
  ('rsn-6', 'ADJUST', 'Hasil Stock Opname', 1);

INSERT OR IGNORE INTO racks (id, code, rack_name, level, storloc_id, pos_x, pos_y, qr_code) VALUES
  ('rk-1', 'A1', 'A', 'Level 1', 'sl-mek', 1, 1, 'INVORA:RACK:A1'),
  ('rk-2', 'A2', 'A', 'Level 2', 'sl-mek', 1, 2, 'INVORA:RACK:A2'),
  ('rk-3', 'B1', 'B', 'Level 1', 'sl-mek', 2, 1, 'INVORA:RACK:B1'),
  ('rk-4', 'B2', 'B', 'Level 2', 'sl-elk', 1, 1, 'INVORA:RACK:B2'),
  ('rk-5', 'C1', 'C', 'Level 1', 'sl-elk', 2, 2, 'INVORA:RACK:C1'),
  ('rk-6', 'C2', 'C', 'Level 2', 'sl-pnu', 1, 1, 'INVORA:RACK:C2'),
  ('rk-7', 'D1', 'D', 'Level 1', 'sl-pnu', 1, 2, 'INVORA:RACK:D1'),
  ('rk-8', 'D2', 'D', 'Level 2', 'sl-con', 1, 1, 'INVORA:RACK:D2');

INSERT OR IGNORE INTO materials (id, code, name, unit, aliases_json, category_id, plant_code, default_storloc_id, min_stock, max_stock) VALUES
  ('mat-01', 'SP-BRG-6205', 'Ball Bearing SKF 6205-2RS', 'PCS', '["laher 6205","klaher","bearing skf","6205 2rs"]', 'cat-1', 'P101', 'sl-mek', 8, 40),
  ('mat-02', 'SP-BLT-B42', 'V-Belt Mitsuboshi B-42', 'PCS', '["vanbelt b42","fanbelt","sabuk mesin","belt b42"]', 'cat-1', 'P101', 'sl-mek', 6, 30),
  ('mat-03', 'SP-SNS-E3Z', 'Photoelectric Sensor Omron E3Z-D61', 'PCS', '["sensor omron","fotosel","e3z","sensor optik"]', 'cat-2', 'P101', 'sl-elk', 4, 15),
  ('mat-04', 'SP-RLY-MY4', 'Relay Omron MY4N-GS 24VDC', 'PCS', '["relay 24v","rele my4","kontaktor kecil"]', 'cat-2', 'P101', 'sl-elk', NULL, NULL),
  ('mat-05', 'SP-MCB-16A', 'MCB Schneider C60N 16A 1P', 'PCS', '["sekring 16a","breaker","mcb schneider"]', 'cat-2', 'P101', 'sl-elk', 6, NULL),
  ('mat-06', 'SP-VLV-4V210', 'Solenoid Valve Airtac 4V210-08', 'PCS', '["selenoid valve","katup angin","airtac 4v210"]', 'cat-3', 'P102', 'sl-pnu', 5, 20),
  ('mat-07', 'SP-CYL-SC40', 'Pneumatic Cylinder SC40x100', 'UNIT', '["silinder angin","piston sc40","aktuator"]', 'cat-3', 'P102', 'sl-pnu', 2, 10),
  ('mat-08', 'SP-FIT-PU8', 'Quick Fitting Elbow PU 8mm', 'PCS', '["nepel angin","sambungan selang 8mm","fitting L"]', 'cat-3', 'P102', 'sl-pnu', 20, 100),
  ('mat-09', 'SP-OR-VIT25', 'O-Ring Viton Food Grade 25mm', 'PCS', '["sil viton","karet seal","oring 25"]', 'cat-4', 'P101', 'sl-mek', 15, 60),
  ('mat-10', 'SP-OIL-FG32', 'Pelumas Food Grade H1 ISO VG 32 (5L)', 'JRG', '["oli food grade","pelumas mesin","grease cair"]', 'cat-5', 'P102', 'sl-con', 4, 12),
  ('mat-11', 'SP-CHM-CLN5', 'Contact Cleaner Industri 500ml', 'KLG', '["pembersih panel","spray kontak","cleaner"]', 'cat-5', 'P102', 'sl-con', 6, 24),
  ('mat-12', 'SP-GR-FG2', 'Grease Food Grade Cartridge 400g', 'TUBE', '["gemuk food grade","stempet","grease h1"]', 'cat-5', 'P102', 'sl-con', NULL, 25);

INSERT OR IGNORE INTO stocks (id, material_id, storloc_id, rack_id, plant_code, qty) VALUES
  ('stk-01', 'mat-01', 'sl-mek', 'rk-1', 'P101', 14),
  ('stk-02', 'mat-01', 'sl-mek', 'rk-2', 'P101', 6),
  ('stk-03', 'mat-02', 'sl-mek', 'rk-3', 'P101', 10),
  ('stk-04', 'mat-03', 'sl-elk', 'rk-4', 'P101', 3),
  ('stk-05', 'mat-04', 'sl-elk', 'rk-4', 'P101', 18),
  ('stk-06', 'mat-04', 'sl-elk', 'rk-5', 'P101', 7),
  ('stk-07', 'mat-05', 'sl-elk', 'rk-5', 'P101', 9),
  ('stk-08', 'mat-06', 'sl-pnu', 'rk-6', 'P102', 4),
  ('stk-09', 'mat-07', 'sl-pnu', 'rk-7', 'P102', 3),
  ('stk-10', 'mat-08', 'sl-pnu', 'rk-6', 'P102', 35),
  ('stk-11', 'mat-09', 'sl-mek', 'rk-2', 'P101', 12),
  ('stk-12', 'mat-10', 'sl-con', 'rk-8', 'P102', 6),
  ('stk-13', 'mat-11', 'sl-con', 'rk-8', 'P102', 0),
  ('stk-14', 'mat-12', 'sl-con', 'rk-8', 'P102', 9);
