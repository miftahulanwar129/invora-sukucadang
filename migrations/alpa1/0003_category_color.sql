-- INVORA WMS — Tambah kolom warna pada Master Kategori Barang
ALTER TABLE categories ADD COLUMN color TEXT NOT NULL DEFAULT '#0B5E3B';

UPDATE categories SET color = '#2E7D32' WHERE id = 'cat-1' AND color = '#0B5E3B';
UPDATE categories SET color = '#1565C0' WHERE id = 'cat-2' AND color = '#0B5E3B';
UPDATE categories SET color = '#00897B' WHERE id = 'cat-3' AND color = '#0B5E3B';
UPDATE categories SET color = '#D9822B' WHERE id = 'cat-4' AND color = '#0B5E3B';
UPDATE categories SET color = '#8E24AA' WHERE id = 'cat-5' AND color = '#0B5E3B';
