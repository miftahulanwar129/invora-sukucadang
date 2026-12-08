-- INVORA WMS — Tabel versi sinkronisasi global untuk ETag / 304 pada /api/snapshot
CREATE TABLE IF NOT EXISTS sync_meta (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO sync_meta (id, version) VALUES ('global', 1);
