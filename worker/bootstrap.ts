import { DEMO_SNAPSHOT } from '../src/data/demoSeed';
import type { Env } from './dbRouter';

const DEMO_PASS_HASHES: Record<string, string> = {
  '100001': '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',
  '200001': 'dc877932c1eab1090656cc35e8402c1abec8e7b09e1d36aae23c23b9fb742e75',
  '300001': 'ec6e1c25258002eb1c67d15c7f45da7945fa4c58778fd7d88faa5e53e3b4698d',
  '300002': 'ec6e1c25258002eb1c67d15c7f45da7945fa4c58778fd7d88faa5e53e3b4698d',
};

// Demo PIN '1234' (SHA-256 legacy, otomatis di-upgrade ke PBKDF2 saat dipakai)
const DEMO_SUPERVISOR_PIN_HASH = '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4';

const ALPA1_DDL = [
  `CREATE TABLE IF NOT EXISTS users (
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
  )`,
  `CREATE TABLE IF NOT EXISTS plants (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#0B5E3B',
    is_active INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS storlocs (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    color TEXT NOT NULL DEFAULT '#2E7D32',
    is_active INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    color TEXT NOT NULL DEFAULT '#0B5E3B',
    is_active INTEGER NOT NULL DEFAULT 1
  )`,
  `CREATE TABLE IF NOT EXISTS departments (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS reasons (
    id TEXT PRIMARY KEY,
    tx_type TEXT NOT NULL DEFAULT 'ALL',
    name TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (tx_type, name)
  )`,
  `CREATE TABLE IF NOT EXISTS racks (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    rack_name TEXT NOT NULL,
    level TEXT NOT NULL,
    storloc_id TEXT NOT NULL,
    pos_x INTEGER NOT NULL DEFAULT 0,
    pos_y INTEGER NOT NULL DEFAULT 0,
    qr_code TEXT NOT NULL UNIQUE,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS materials (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT 'PCS',
    aliases_json TEXT NOT NULL DEFAULT '[]',
    category_id TEXT NOT NULL DEFAULT '',
    plant_code TEXT NOT NULL,
    default_storloc_id TEXT NOT NULL,
    min_stock INTEGER DEFAULT NULL,
    max_stock INTEGER DEFAULT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS stocks (
    id TEXT PRIMARY KEY,
    material_id TEXT NOT NULL,
    storloc_id TEXT NOT NULL,
    rack_id TEXT NOT NULL,
    plant_code TEXT NOT NULL DEFAULT 'P101',
    qty INTEGER NOT NULL DEFAULT 0 CHECK (qty >= 0),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (material_id, storloc_id, rack_id, plant_code)
  )`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
    rate_key TEXT PRIMARY KEY,
    attempts INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS pemakaian_bulanan (
    id TEXT PRIMARY KEY,
    year_month TEXT NOT NULL,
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
    source_db TEXT NOT NULL,
    archived_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (year_month, material_code, storloc_code, plant_code, source_db)
  )`,
  `CREATE TABLE IF NOT EXISTS favorit_pencarian (
    id TEXT PRIMARY KEY,
    user_nik TEXT NOT NULL,
    material_id TEXT NOT NULL,
    material_code TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_nik, material_id)
  )`,
  `CREATE TABLE IF NOT EXISTS pengaturan_rotasi (
    group_name TEXT PRIMARY KEY CHECK (group_name IN ('label', 'transaksi', 'penyerahan')),
    active_db TEXT NOT NULL,
    previous_db TEXT DEFAULT NULL,
    pending_reset_db TEXT DEFAULT NULL,
    cycle_dbs_json TEXT NOT NULL,
    warn_threshold_pct INTEGER NOT NULL DEFAULT 70,
    full_threshold_pct INTEGER NOT NULL DEFAULT 90,
    max_db_bytes INTEGER NOT NULL DEFAULT 524288000,
    last_rotated_at TEXT DEFAULT NULL,
    updated_by_nik TEXT DEFAULT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS arsip (
    id TEXT PRIMARY KEY,
    group_name TEXT NOT NULL CHECK (group_name IN ('label', 'transaksi', 'penyerahan', 'backup_alpa1')),
    target_db TEXT NOT NULL,
    file_name TEXT NOT NULL,
    file_format TEXT NOT NULL DEFAULT 'xlsx',
    row_count INTEGER NOT NULL DEFAULT 0,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    period_start TEXT DEFAULT NULL,
    period_end TEXT DEFAULT NULL,
    summary_saved INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'DOWNLOADED' CHECK (status IN ('DOWNLOADED', 'RESET_DONE')),
    downloaded_by_nik TEXT NOT NULL,
    downloaded_by_name TEXT NOT NULL,
    downloaded_at TEXT NOT NULL DEFAULT (datetime('now')),
    reset_at TEXT DEFAULT NULL,
    reset_by_nik TEXT DEFAULT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS antrean_pencatatan (
    id TEXT PRIMARY KEY,
    tx_code TEXT NOT NULL UNIQUE,
    target_group TEXT NOT NULL CHECK (target_group IN ('label', 'transaksi', 'penyerahan')),
    target_db TEXT NOT NULL,
    event_type TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DONE', 'FAILED')),
    retry_count INTEGER NOT NULL DEFAULT 0,
    last_error TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    completed_at TEXT DEFAULT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS audit_supervisor (
    id TEXT PRIMARY KEY,
    supervisor_nik TEXT NOT NULL,
    supervisor_name TEXT NOT NULL,
    action TEXT NOT NULL,
    target_db TEXT DEFAULT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    summary TEXT NOT NULL,
    pin_verified INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    nik TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    used_at INTEGER DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (nik) REFERENCES users(nik)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_password_resets_nik ON password_resets(nik, expires_at DESC)`,
  `CREATE TABLE IF NOT EXISTS sync_meta (
    id TEXT PRIMARY KEY,
    version INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
];

const LABEL_DDL = [
  `CREATE TABLE IF NOT EXISTS material_labels (
    id TEXT PRIMARY KEY,
    tx_code TEXT UNIQUE,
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
  )`,
  'CREATE INDEX IF NOT EXISTS idx_labels_printed ON material_labels(printed_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_labels_material_code ON material_labels(material_code, printed_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_labels_qr ON material_labels(qr_token)',
];

const TX_DDL = [
  `CREATE TABLE IF NOT EXISTS stock_transactions (
    id TEXT PRIMARY KEY,
    tx_code TEXT UNIQUE,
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
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    tx_code TEXT UNIQUE,
    actor_nik TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    action TEXT NOT NULL,
    entity TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    summary TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  'CREATE INDEX IF NOT EXISTS idx_tx_created ON stock_transactions(created_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_tx_material_code ON stock_transactions(material_code, created_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_tx_type_created ON stock_transactions(tx_type, created_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC)',
];

const HANDOVER_DDL = [
  `CREATE TABLE IF NOT EXISTS bonan_headers (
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
    carried_from_db TEXT DEFAULT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS bonan_items (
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
  )`,
  'CREATE INDEX IF NOT EXISTS idx_bonan_created ON bonan_headers(created_at DESC)',
  'CREATE INDEX IF NOT EXISTS idx_bonan_items_no ON bonan_items(no_bonan)',
  'CREATE INDEX IF NOT EXISTS idx_bonan_items_status ON bonan_items(handover_status, created_at DESC)',
];

let isolateBootstrapped = false;

export async function ensureDatabasesReady(env: Env): Promise<void> {
  if (isolateBootstrapped) return;

  try {
    const check = await env.ALPA1.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pengaturan_rotasi'"
    ).first<{ name: string }>();

    if (check?.name === 'pengaturan_rotasi') {
      const catCols = await env.ALPA1.prepare('PRAGMA table_info(categories)').all<{ name: string }>();
      if (!catCols.results.some((col) => col.name === 'color')) {
        await env.ALPA1.prepare("ALTER TABLE categories ADD COLUMN color TEXT NOT NULL DEFAULT '#0B5E3B'").run();
        await Promise.all(
          DEMO_SNAPSHOT.categories.map((c) =>
            env.ALPA1.prepare("UPDATE categories SET color = ? WHERE id = ? AND color = '#0B5E3B'").bind(c.color, c.id).run()
          )
        );
      }
      const userCols = await env.ALPA1.prepare('PRAGMA table_info(users)').all<{ name: string }>();
      if (!userCols.results.some((col) => col.name === 'email')) {
        await env.ALPA1.prepare('ALTER TABLE users ADD COLUMN email TEXT DEFAULT NULL').run();
      }
      await env.ALPA1.batch([
        env.ALPA1.prepare(
          `CREATE TABLE IF NOT EXISTS password_resets (
            id TEXT PRIMARY KEY,
            nik TEXT NOT NULL,
            token_hash TEXT NOT NULL,
            expires_at INTEGER NOT NULL,
            used_at INTEGER DEFAULT NULL,
            created_at TEXT NOT NULL DEFAULT (datetime('now')),
            FOREIGN KEY (nik) REFERENCES users(nik)
          )`
        ),
        env.ALPA1.prepare('CREATE INDEX IF NOT EXISTS idx_password_resets_nik ON password_resets(nik, expires_at DESC)'),
        env.ALPA1.prepare(
          `CREATE TABLE IF NOT EXISTS sync_meta (
            id TEXT PRIMARY KEY,
            version INTEGER NOT NULL DEFAULT 1,
            updated_at TEXT NOT NULL DEFAULT (datetime('now'))
          )`
        ),
        env.ALPA1.prepare("INSERT OR IGNORE INTO sync_meta (id, version) VALUES ('global', 1)"),
      ]);
      isolateBootstrapped = true;
      return;
    }
  } catch {
    // Lanjutkan inisialisasi skema lokal / awal
  }

  // Inisialisasi skema di semua 10 database secara paralel
  await Promise.all([
    env.ALPA1.batch(ALPA1_DDL.map((sql) => env.ALPA1.prepare(sql))),
    env.ALPA2.batch(LABEL_DDL.map((sql) => env.ALPA2.prepare(sql))),
    env.ALPA3.batch(LABEL_DDL.map((sql) => env.ALPA3.prepare(sql))),
    env.ALPA4.batch(LABEL_DDL.map((sql) => env.ALPA4.prepare(sql))),
    env.ALPA5.batch(TX_DDL.map((sql) => env.ALPA5.prepare(sql))),
    env.ALPA6.batch(TX_DDL.map((sql) => env.ALPA6.prepare(sql))),
    env.ALPA7.batch(TX_DDL.map((sql) => env.ALPA7.prepare(sql))),
    env.ALPA8.batch(HANDOVER_DDL.map((sql) => env.ALPA8.prepare(sql))),
    env.ALPA9.batch(HANDOVER_DDL.map((sql) => env.ALPA9.prepare(sql))),
    env.ALPA10.batch(HANDOVER_DDL.map((sql) => env.ALPA10.prepare(sql))),
  ]);

  // Seed pengaturan_rotasi + data master demo di ALPA1
  const alpa1Stmts: D1PreparedStatement[] = [
    env.ALPA1.prepare(
      `INSERT OR IGNORE INTO pengaturan_rotasi (group_name, active_db, previous_db, pending_reset_db, cycle_dbs_json, warn_threshold_pct, full_threshold_pct, max_db_bytes)
       VALUES
         ('label', 'ALPA2', NULL, NULL, '["ALPA2","ALPA3","ALPA4"]', 70, 90, 524288000),
         ('transaksi', 'ALPA5', NULL, NULL, '["ALPA5","ALPA6","ALPA7"]', 70, 90, 524288000),
         ('penyerahan', 'ALPA8', NULL, NULL, '["ALPA8","ALPA9","ALPA10"]', 70, 90, 524288000)`
    ),
    env.ALPA1.prepare("INSERT OR IGNORE INTO sync_meta (id, version) VALUES ('global', 1)"),
  ];

  for (const u of DEMO_SNAPSHOT.users) {
    const pinHash = u.role === 'admin' || u.role === 'pengawas' ? DEMO_SUPERVISOR_PIN_HASH : null;
    alpa1Stmts.push(
      env.ALPA1.prepare(
        'INSERT OR IGNORE INTO users (nik, name, role, password_hash, pin_hash, is_active) VALUES (?, ?, ?, ?, ?, ?)'
      ).bind(u.nik, u.name, u.role, DEMO_PASS_HASHES[u.nik] ?? DEMO_PASS_HASHES['300001'], pinHash, u.is_active)
    );
  }
  for (const p of DEMO_SNAPSHOT.plants) {
    alpa1Stmts.push(
      env.ALPA1.prepare('INSERT OR IGNORE INTO plants (code, name, color, is_active) VALUES (?, ?, ?, 1)').bind(
        p.code,
        p.name,
        p.color || '#0B5E3B'
      )
    );
  }
  for (const s of DEMO_SNAPSHOT.storlocs) {
    alpa1Stmts.push(
      env.ALPA1.prepare('INSERT OR IGNORE INTO storlocs (id, code, name, color, is_active) VALUES (?, ?, ?, ?, 1)').bind(
        s.id,
        s.code,
        s.name,
        s.color
      )
    );
  }
  for (const c of DEMO_SNAPSHOT.categories) {
    alpa1Stmts.push(
      env.ALPA1.prepare('INSERT OR IGNORE INTO categories (id, name, color, is_active) VALUES (?, ?, ?, 1)').bind(
        c.id,
        c.name,
        c.color || '#0B5E3B'
      )
    );
  }
  for (const d of DEMO_SNAPSHOT.departments) {
    alpa1Stmts.push(
      env.ALPA1.prepare('INSERT OR IGNORE INTO departments (id, name, is_active) VALUES (?, ?, 1)').bind(d.id, d.name)
    );
  }
  for (const r of DEMO_SNAPSHOT.racks) {
    alpa1Stmts.push(
      env.ALPA1.prepare(
        'INSERT OR IGNORE INTO racks (id, code, rack_name, level, storloc_id, pos_x, pos_y, qr_code, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(r.id, r.code, r.rack_name, r.level, r.storloc_id, r.pos_x, r.pos_y, r.qr_code, r.is_active)
    );
  }
  for (const m of DEMO_SNAPSHOT.materials) {
    alpa1Stmts.push(
      env.ALPA1.prepare(
        'INSERT OR IGNORE INTO materials (id, code, name, unit, aliases_json, category_id, plant_code, default_storloc_id, min_stock, max_stock, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(
        m.id,
        m.code,
        m.name,
        m.unit,
        JSON.stringify(m.aliases),
        m.category_id,
        m.plant_code,
        m.default_storloc_id,
        m.min_stock,
        m.max_stock,
        m.is_active
      )
    );
  }
  for (const st of DEMO_SNAPSHOT.stocks) {
    alpa1Stmts.push(
      env.ALPA1.prepare(
        'INSERT OR IGNORE INTO stocks (id, material_id, storloc_id, rack_id, plant_code, qty) VALUES (?, ?, ?, ?, ?, ?)'
      ).bind(st.id, st.material_id, st.storloc_id, st.rack_id, st.plant_code, st.qty)
    );
  }

  await env.ALPA1.batch(alpa1Stmts);

  // Seed data demo awal ke ALPA2 (label), ALPA5 (transaksi), ALPA8 (penyerahan)
  const matMap = new Map(DEMO_SNAPSHOT.materials.map((m) => [m.id, m]));
  const rackMap = new Map(DEMO_SNAPSHOT.racks.map((r) => [r.id, r]));
  const slMap = new Map(DEMO_SNAPSHOT.storlocs.map((s) => [s.id, s]));

  const labelStmts = DEMO_SNAPSHOT.labels.map((lbl) =>
    env.ALPA2.prepare(
      `INSERT OR IGNORE INTO material_labels (
        id, tx_code, qr_token, material_id, material_code, material_name, rack_id, rack_code,
        storloc_id, storloc_code, storloc_name, plant_code,
        qty, requester_name, notes, operator_nik, operator_name, printed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      lbl.id,
      `seed-${lbl.id}`,
      lbl.qr_token,
      lbl.material_id,
      lbl.material_code,
      lbl.material_name,
      lbl.rack_id ?? null,
      lbl.rack_code ?? null,
      lbl.storloc_id,
      lbl.storloc_code,
      lbl.storloc_name,
      lbl.plant_code,
      lbl.qty,
      lbl.requester_name,
      lbl.notes,
      lbl.operator_nik,
      lbl.operator_name,
      lbl.printed_at
    )
  );

  const txStmts: D1PreparedStatement[] = [
    ...DEMO_SNAPSHOT.transactions.map((tx) => {
      const m = matMap.get(tx.material_id);
      const fromSl = tx.from_storloc_id ? slMap.get(tx.from_storloc_id) : undefined;
      const toSl = tx.to_storloc_id ? slMap.get(tx.to_storloc_id) : undefined;
      const fromRk = tx.from_rack_id ? rackMap.get(tx.from_rack_id) : undefined;
      const toRk = tx.to_rack_id ? rackMap.get(tx.to_rack_id) : undefined;
      return env.ALPA5.prepare(
        `INSERT OR IGNORE INTO stock_transactions (
          id, tx_code, client_tx_id, tx_type, material_id, material_code, material_name, material_unit,
          from_storloc_id, from_storloc_code, from_storloc_name, from_rack_id, from_rack_code,
          to_storloc_id, to_storloc_code, to_storloc_name, to_rack_id, to_rack_code,
          plant_code, qty, stock_before, stock_after,
          reason, no_bonan, no_mesin, no_spk, department_name, receiver_name, pic_name,
          operator_nik, operator_name, supervisor_verified, is_undone, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        tx.id,
        `seed-${tx.id}`,
        tx.client_tx_id ?? `seed-${tx.id}`,
        tx.tx_type,
        tx.material_id,
        m?.code ?? '',
        m?.name ?? '',
        m?.unit ?? 'PCS',
        tx.from_storloc_id ?? null,
        fromSl?.code ?? null,
        fromSl?.name ?? null,
        tx.from_rack_id ?? null,
        fromRk?.code ?? null,
        tx.to_storloc_id ?? null,
        toSl?.code ?? null,
        toSl?.name ?? null,
        tx.to_rack_id ?? null,
        toRk?.code ?? null,
        tx.plant_code ?? null,
        tx.qty,
        tx.stock_before,
        tx.stock_after,
        tx.reason,
        tx.no_bonan ?? null,
        tx.no_mesin ?? null,
        tx.no_spk ?? null,
        tx.department_name ?? null,
        tx.receiver_name ?? null,
        tx.pic_name ?? null,
        tx.operator_nik,
        tx.operator_name,
        tx.supervisor_verified,
        tx.is_undone ?? 0,
        tx.created_at
      );
    }),
    ...DEMO_SNAPSHOT.auditLogs.map((aud) =>
      env.ALPA5.prepare(
        'INSERT OR IGNORE INTO audit_logs (id, tx_code, actor_nik, actor_name, action, entity, entity_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
      ).bind(aud.id, `seed-${aud.id}`, aud.actor_nik, aud.actor_name, aud.action, aud.entity, aud.entity_id, aud.summary, aud.created_at)
    ),
  ];

  const handoverStmts: D1PreparedStatement[] = [];
  for (const b of DEMO_SNAPSHOT.bonans) {
    handoverStmts.push(
      env.ALPA8.prepare(
        `INSERT OR IGNORE INTO bonan_headers (
          no_bonan, tx_code, no_mesin, no_spk, department_id, department_name,
          receiver_name, pic_name, reason, operator_nik, operator_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        b.no_bonan,
        `seed-bonan-${b.no_bonan}`,
        b.no_mesin,
        b.no_spk,
        b.department_id ?? null,
        b.department_name,
        b.receiver_name,
        b.pic_name,
        b.reason,
        b.operator_nik,
        b.operator_name,
        b.created_at
      )
    );
    for (const bi of b.items) {
      const m = matMap.get(bi.material_id);
      const rk = rackMap.get(bi.rack_id);
      const sl = slMap.get(bi.storloc_id);
      handoverStmts.push(
        env.ALPA8.prepare(
          `INSERT OR IGNORE INTO bonan_items (
            id, tx_code, no_bonan, material_id, material_code, material_name, material_unit,
            rack_id, rack_code, storloc_id, storloc_code, storloc_name, plant_code,
            qty_out, qty_returned, handover_status, handover_date, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BELUM CLOSE', NULL, ?)`
        ).bind(
          bi.id,
          `seed-bi-${bi.id}`,
          bi.no_bonan,
          bi.material_id,
          m?.code ?? '',
          m?.name ?? '',
          m?.unit ?? 'PCS',
          bi.rack_id,
          rk?.code ?? '',
          bi.storloc_id,
          sl?.code ?? '',
          sl?.name ?? '',
          bi.plant_code,
          bi.qty_out,
          bi.qty_returned,
          b.created_at
        )
      );
    }
  }

  await Promise.all([
    labelStmts.length > 0 ? env.ALPA2.batch(labelStmts) : Promise.resolve(),
    txStmts.length > 0 ? env.ALPA5.batch(txStmts) : Promise.resolve(),
    handoverStmts.length > 0 ? env.ALPA8.batch(handoverStmts) : Promise.resolve(),
  ]);

  isolateBootstrapped = true;
}
