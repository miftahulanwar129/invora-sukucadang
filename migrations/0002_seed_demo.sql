-- INVORA WMS — Seed Demo Revisi 3

INSERT OR IGNORE INTO users (nik, name, role, password_hash, is_active) VALUES
  ('100001', 'Admin Gudang', 'admin', '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9', 1),
  ('200001', 'Hendra Wijaya', 'pengawas', 'dc877932c1eab1090656cc35e8402c1abec8e7b09e1d36aae23c23b9fb742e75', 1),
  ('300001', 'Budi Santoso', 'operator', 'ec6e1c25258002eb1c67d15c7f45da7945fa4c58778fd7d88faa5e53e3b4698d', 1),
  ('300002', 'Rina Wijaya', 'operator', 'ec6e1c25258002eb1c67d15c7f45da7945fa4c58778fd7d88faa5e53e3b4698d', 1);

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

INSERT OR IGNORE INTO bonan_headers (no_bonan, no_mesin, no_spk, department_id, department_name, receiver_name, pic_name, reason, operator_nik, operator_name, created_at) VALUES
  ('181026001', 'MC-FILL-01', 'SPK-2610-012', 'dep-2', 'Produksi Line 1', 'Pak Dani', 'Hendra Wijaya', 'Overhaul roller line 1', '300001', 'Budi Santoso', '2026-10-18T03:15:00.000Z'),
  ('141126001', 'MC-PACK-02', 'SPK-2611-045', 'dep-3', 'Produksi Line 2', 'Bu Sari', 'Hendra Wijaya', 'Ganti sensor & belt kemasan', '300002', 'Rina Wijaya', '2026-11-14T05:20:00.000Z'),
  ('021226001', 'MC-CONV-02', 'SPK-2612-088', 'dep-1', 'Maintenance', 'Pak Agus', 'Hendra Wijaya', 'Perbaikan Conveyor Line 2', '300001', 'Budi Santoso', '2026-12-02T03:10:00.000Z'),
  ('031226001', 'MC-SEAL-03', 'SPK-2612-091', 'dep-4', 'Utility', 'Tim Utility Line 3', 'Rudi Hartono', 'Penggantian valve sealer', '300002', 'Rina Wijaya', '2026-12-03T06:30:00.000Z');

INSERT OR IGNORE INTO bonan_items (id, no_bonan, material_id, rack_id, storloc_id, plant_code, qty_out, qty_returned) VALUES
  ('bi-0a', '181026001', 'mat-02', 'rk-3', 'sl-mek', 'P101', 5, 0),
  ('bi-0b', '141126001', 'mat-03', 'rk-4', 'sl-elk', 'P101', 2, 0),
  ('bi-0c', '141126001', 'mat-08', 'rk-6', 'sl-pnu', 'P102', 8, 0),
  ('bi-1', '021226001', 'mat-01', 'rk-1', 'sl-mek', 'P101', 4, 0),
  ('bi-2', '021226001', 'mat-09', 'rk-2', 'sl-mek', 'P101', 6, 2),
  ('bi-3', '031226001', 'mat-06', 'rk-6', 'sl-pnu', 'P102', 3, 0);

INSERT OR IGNORE INTO stock_transactions (
  id, client_tx_id, tx_type, material_id, from_storloc_id, from_rack_id,
  to_storloc_id, to_rack_id, plant_code, qty, stock_before, stock_after,
  reason, no_bonan, no_mesin, no_spk, department_name, receiver_name, pic_name, operator_nik, operator_name, supervisor_verified, created_at
) VALUES
  ('tx-demo-0a', 'seed-tx-0a', 'OUT', 'mat-02', 'sl-mek', 'rk-3', NULL, NULL, 'P101', 5, 15, 10, 'Overhaul roller line 1', '181026001', 'MC-FILL-01', 'SPK-2610-012', 'Produksi Line 1', 'Pak Dani', 'Hendra Wijaya', '300001', 'Budi Santoso', 0, '2026-10-18T03:15:00.000Z'),
  ('tx-demo-0b', 'seed-tx-0b', 'OUT', 'mat-03', 'sl-elk', 'rk-4', NULL, NULL, 'P101', 2, 5, 3, 'Ganti sensor & belt kemasan', '141126001', 'MC-PACK-02', 'SPK-2611-045', 'Produksi Line 2', 'Bu Sari', 'Hendra Wijaya', '300002', 'Rina Wijaya', 0, '2026-11-14T05:20:00.000Z'),
  ('tx-demo-0c', 'seed-tx-0c', 'OUT', 'mat-08', 'sl-pnu', 'rk-6', NULL, NULL, 'P102', 8, 43, 35, 'Ganti sensor & belt kemasan', '141126001', 'MC-PACK-02', 'SPK-2611-045', 'Produksi Line 2', 'Bu Sari', 'Hendra Wijaya', '300002', 'Rina Wijaya', 0, '2026-11-14T05:25:00.000Z'),
  ('tx-demo-1', 'seed-tx-1', 'IN', 'mat-01', NULL, NULL, 'sl-mek', 'rk-1', 'P101', 14, 0, 14, '', NULL, NULL, NULL, NULL, NULL, NULL, '300001', 'Budi Santoso', 0, '2026-12-01T04:30:00.000Z'),
  ('tx-demo-2', 'seed-tx-2', 'OUT', 'mat-01', 'sl-mek', 'rk-1', NULL, NULL, 'P101', 4, 18, 14, 'Perbaikan Conveyor Line 2', '021226001', 'MC-CONV-02', 'SPK-2612-088', 'Maintenance', 'Pak Agus', 'Hendra Wijaya', '300001', 'Budi Santoso', 0, '2026-12-02T03:10:00.000Z'),
  ('tx-demo-3', 'seed-tx-3', 'OUT', 'mat-09', 'sl-mek', 'rk-2', NULL, NULL, 'P101', 6, 16, 10, 'Perbaikan Conveyor Line 2', '021226001', 'MC-CONV-02', 'SPK-2612-088', 'Maintenance', 'Pak Agus', 'Hendra Wijaya', '300001', 'Budi Santoso', 0, '2026-12-02T03:12:00.000Z'),
  ('tx-demo-4', 'seed-tx-4', 'RETURN', 'mat-09', NULL, NULL, 'sl-mek', 'rk-2', 'P101', 2, 10, 12, 'Sisa pemasangan O-Ring Line 2', '021226001', 'MC-CONV-02', 'SPK-2612-088', 'Maintenance', NULL, NULL, '300002', 'Rina Wijaya', 0, '2026-12-03T04:40:00.000Z'),
  ('tx-demo-5', 'seed-tx-5', 'OUT', 'mat-06', 'sl-pnu', 'rk-6', NULL, NULL, 'P102', 3, 7, 4, 'Penggantian valve sealer', '031226001', 'MC-SEAL-03', 'SPK-2612-091', 'Utility', 'Tim Utility Line 3', 'Rudi Hartono', '300002', 'Rina Wijaya', 0, '2026-12-03T06:30:00.000Z');

INSERT OR IGNORE INTO material_labels (
  id, qr_token, material_id, material_code, material_name, rack_id, rack_code,
  storloc_id, storloc_code, storloc_name, plant_code,
  qty, requester_name, notes, operator_nik, operator_name, printed_at
) VALUES
  ('lbl-demo-1', 'INVORA:LBL:LBL-DEMO-001', 'mat-01', 'SP-BRG-6205', 'Ball Bearing SKF 6205-2RS', 'rk-1', 'A1', 'sl-mek', 'SL-MEK', 'Jalur Mekanikal', 'P101', 4, 'Pak Hendra (Maintenance)', 'Untuk mesin Conveyor Line 2', '300001', 'Budi Santoso', '2026-12-02T03:15:00.000Z'),
  ('lbl-demo-2', 'INVORA:LBL:LBL-DEMO-002', 'mat-06', 'SP-VLV-4V210', 'Solenoid Valve Airtac 4V210-08', 'rk-6', 'C2', 'sl-pnu', 'SL-PNU', 'Jalur Pneumatik', 'P102', 2, 'Tim Utility Line 3', 'Cadangan perbaikan valve sealer', '300002', 'Rina Wijaya', '2026-12-03T06:35:00.000Z');

INSERT OR IGNORE INTO audit_logs (id, actor_nik, actor_name, action, entity, entity_id, summary, created_at) VALUES
  ('aud-1', '300001', 'Budi Santoso', 'TRANSAKSI_IN', 'stocks', 'tx-demo-1', 'Goods Receipt 14 PCS SP-BRG-6205 ke Rak A1', '2026-12-01T04:30:00.000Z'),
  ('aud-2', '300001', 'Budi Santoso', 'BONAN_OUT', 'bonan_headers', '021226001', 'Bonan 021226001 (2 item) Mesin MC-CONV-02', '2026-12-02T03:10:00.000Z'),
  ('aud-3', '300002', 'Rina Wijaya', 'RETURN_BONAN', 'bonan_headers', '021226001', 'Return 2 PCS SP-OR-VIT25 dari Bonan 021226001', '2026-12-03T04:40:00.000Z');
