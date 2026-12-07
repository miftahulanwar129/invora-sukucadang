-- INVORA WMS — Tambah kolom email pada users & tabel password_resets
ALTER TABLE users ADD COLUMN email TEXT DEFAULT NULL;

CREATE TABLE IF NOT EXISTS password_resets (
  id TEXT PRIMARY KEY,
  nik TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (nik) REFERENCES users(nik)
);

CREATE INDEX IF NOT EXISTS idx_password_resets_nik ON password_resets(nik, expires_at DESC);
