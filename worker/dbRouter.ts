import type {
  ArchiveRecord,
  DbGroup,
  DbKey,
  DbStorageInfo,
  RotationConfig,
  SupervisorAuditLog,
} from '../src/types/invora';
import type { SessionUser } from './crypto';

export interface Env {
  ALPA1: D1Database;
  ALPA2: D1Database;
  ALPA3: D1Database;
  ALPA4: D1Database;
  ALPA5: D1Database;
  ALPA6: D1Database;
  ALPA7: D1Database;
  ALPA8: D1Database;
  ALPA9: D1Database;
  ALPA10: D1Database;
  SESSION_SECRET?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
}

export const ALL_DB_KEYS: DbKey[] = [
  'ALPA1',
  'ALPA2',
  'ALPA3',
  'ALPA4',
  'ALPA5',
  'ALPA6',
  'ALPA7',
  'ALPA8',
  'ALPA9',
  'ALPA10',
];

export const GROUP_CYCLES: Record<DbGroup, [DbKey, DbKey, DbKey]> = {
  label: ['ALPA2', 'ALPA3', 'ALPA4'],
  transaksi: ['ALPA5', 'ALPA6', 'ALPA7'],
  penyerahan: ['ALPA8', 'ALPA9', 'ALPA10'],
};

export const DB_GROUP_MAP: Record<DbKey, DbGroup | 'inti'> = {
  ALPA1: 'inti',
  ALPA2: 'label',
  ALPA3: 'label',
  ALPA4: 'label',
  ALPA5: 'transaksi',
  ALPA6: 'transaksi',
  ALPA7: 'transaksi',
  ALPA8: 'penyerahan',
  ALPA9: 'penyerahan',
  ALPA10: 'penyerahan',
};

export const MAX_D1_BYTES = 500 * 1024 * 1024; // 500 MB (524,288,000 bytes)
export const WARN_THRESHOLD_PCT = 70;
export const FULL_THRESHOLD_PCT = 90;

export function isValidDbKey(val: string): val is DbKey {
  return (ALL_DB_KEYS as string[]).includes(val);
}

export function getDbByKey(env: Env, key: DbKey): D1Database {
  return env[key];
}

export interface QueueRow {
  id: string;
  tx_code: string;
  target_group: DbGroup;
  target_db: DbKey;
  event_type: string;
  payload_json: string;
  status: 'PENDING' | 'DONE' | 'FAILED';
  retry_count: number;
  last_error: string | null;
  created_at: string;
  completed_at: string | null;
}

export async function getRotationConfigs(env: Env): Promise<Record<DbGroup, RotationConfig>> {
  const rows = await env.ALPA1.prepare('SELECT * FROM pengaturan_rotasi').all<RotationConfig>();
  const map: Partial<Record<DbGroup, RotationConfig>> = {};
  for (const r of rows.results) {
    map[r.group_name] = r;
  }
  const fallback = (group: DbGroup): RotationConfig => ({
    group_name: group,
    active_db: GROUP_CYCLES[group][0],
    previous_db: null,
    pending_reset_db: null,
    cycle_dbs_json: JSON.stringify(GROUP_CYCLES[group]),
    warn_threshold_pct: WARN_THRESHOLD_PCT,
    full_threshold_pct: FULL_THRESHOLD_PCT,
    max_db_bytes: MAX_D1_BYTES,
    last_rotated_at: null,
    updated_by_nik: null,
    updated_at: new Date().toISOString(),
  });
  return {
    label: map.label ?? fallback('label'),
    transaksi: map.transaksi ?? fallback('transaksi'),
    penyerahan: map.penyerahan ?? fallback('penyerahan'),
  };
}

export async function getActiveDbKey(env: Env, group: DbGroup): Promise<DbKey> {
  const row = await env.ALPA1.prepare('SELECT active_db FROM pengaturan_rotasi WHERE group_name = ?')
    .bind(group)
    .first<{ active_db: DbKey }>();
  if (row?.active_db && isValidDbKey(row.active_db)) return row.active_db;
  return GROUP_CYCLES[group][0];
}

export async function getGroupReadDbKeys(env: Env, group: DbGroup): Promise<DbKey[]> {
  const row = await env.ALPA1.prepare('SELECT active_db, previous_db FROM pengaturan_rotasi WHERE group_name = ?')
    .bind(group)
    .first<{ active_db: DbKey; previous_db: DbKey | null }>();
  if (!row) return [GROUP_CYCLES[group][0]];
  const keys: DbKey[] = [];
  if (row.active_db && isValidDbKey(row.active_db)) keys.push(row.active_db);
  if (row.previous_db && isValidDbKey(row.previous_db) && !keys.includes(row.previous_db)) {
    keys.push(row.previous_db);
  }
  return keys.length > 0 ? keys : [GROUP_CYCLES[group][0]];
}

export async function getAllGroupReadDbKeys(env: Env): Promise<Record<DbGroup, DbKey[]>> {
  const rows = await env.ALPA1.prepare('SELECT group_name, active_db, previous_db FROM pengaturan_rotasi').all<{
    group_name: DbGroup;
    active_db: DbKey;
    previous_db: DbKey | null;
  }>();
  const byGroup = new Map(rows.results.map((r) => [r.group_name, r]));
  const build = (group: DbGroup): DbKey[] => {
    const row = byGroup.get(group);
    if (!row) return [GROUP_CYCLES[group][0]];
    const keys: DbKey[] = [];
    if (row.active_db && isValidDbKey(row.active_db)) keys.push(row.active_db);
    if (row.previous_db && isValidDbKey(row.previous_db) && !keys.includes(row.previous_db)) {
      keys.push(row.previous_db);
    }
    return keys.length > 0 ? keys : [GROUP_CYCLES[group][0]];
  };
  return {
    label: build('label'),
    transaksi: build('transaksi'),
    penyerahan: build('penyerahan'),
  };
}

export async function logSupervisorAudit(
  env: Env,
  supervisor: Pick<SessionUser, 'nik' | 'name'>,
  action: string,
  targetDb: DbKey | null,
  entity: string,
  entityId: string,
  summary: string,
  pinVerified: boolean
): Promise<void> {
  await env.ALPA1.prepare(
    `INSERT INTO audit_supervisor (
      id, supervisor_nik, supervisor_name, action, target_db, entity, entity_id, summary, pin_verified, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      `spv-${crypto.randomUUID()}`,
      supervisor.nik,
      supervisor.name,
      action,
      targetDb,
      entity,
      entityId,
      summary,
      pinVerified ? 1 : 0,
      new Date().toISOString()
    )
    .run();
}

export async function measureDbSize(
  env: Env,
  dbKey: DbKey,
  roleLabel: 'core' | 'active' | 'previous' | 'pending_reset' | 'standby',
  hasDownloadedArchive: boolean
): Promise<DbStorageInfo> {
  const db = getDbByKey(env, dbKey);
  const group = DB_GROUP_MAP[dbKey];
  let sizeBytes = 0;
  let rowCount = 0;

  try {
    const countSql =
      group === 'inti'
        ? 'SELECT (SELECT COUNT(*) FROM materials) + (SELECT COUNT(*) FROM stocks) AS cnt'
        : group === 'label'
          ? 'SELECT COUNT(*) AS cnt FROM material_labels'
          : group === 'transaksi'
            ? 'SELECT (SELECT COUNT(*) FROM stock_transactions) + (SELECT COUNT(*) FROM audit_logs) AS cnt'
            : 'SELECT (SELECT COUNT(*) FROM bonan_headers) + (SELECT COUNT(*) FROM bonan_items) AS cnt';

    const results = await db.batch([
      db.prepare('PRAGMA page_count'),
      db.prepare('PRAGMA page_size'),
      db.prepare(countSql),
    ]);

    const pageCountRow = results[0]?.results?.[0] as { page_count?: number } | undefined;
    const pageSizeRow = results[1]?.results?.[0] as { page_size?: number } | undefined;
    const cntRow = results[2]?.results?.[0] as { cnt?: number } | undefined;
    const pageCount = Number(pageCountRow?.page_count ?? 0);
    const pageSize = Number(pageSizeRow?.page_size ?? 4096);
    sizeBytes = pageCount * pageSize;
    rowCount = Number(cntRow?.cnt ?? 0);
  } catch {
    sizeBytes = 0;
    rowCount = 0;
  }

  const usagePct = Number(((sizeBytes / MAX_D1_BYTES) * 100).toFixed(2));
  const status: DbStorageInfo['status'] =
    usagePct >= FULL_THRESHOLD_PCT ? 'critical' : usagePct >= WARN_THRESHOLD_PCT ? 'warning' : 'ok';

  return {
    dbKey,
    group,
    role: roleLabel,
    sizeBytes,
    maxBytes: MAX_D1_BYTES,
    usagePct,
    rowCount,
    status,
    archiveReady: hasDownloadedArchive,
  };
}

export async function getSupervisorStorageOverview(env: Env) {
  const [rotations, downloadedArchives, recentArchives, pendingQueueRow, recentAuditSpv, monthlyCountRow] =
    await Promise.all([
      getRotationConfigs(env),
      env.ALPA1.prepare("SELECT target_db FROM arsip WHERE status = 'DOWNLOADED'").all<{ target_db: DbKey }>(),
      env.ALPA1.prepare('SELECT * FROM arsip ORDER BY downloaded_at DESC LIMIT 30').all<ArchiveRecord>(),
      env.ALPA1.prepare("SELECT COUNT(*) AS cnt FROM antrean_pencatatan WHERE status = 'PENDING'").first<{ cnt: number }>(),
      env.ALPA1.prepare('SELECT * FROM audit_supervisor ORDER BY created_at DESC LIMIT 40').all<SupervisorAuditLog>(),
      env.ALPA1.prepare('SELECT COUNT(*) AS cnt FROM pemakaian_bulanan').first<{ cnt: number }>(),
    ]);

  const archiveReadySet = new Set(downloadedArchives.results.map((r) => r.target_db));

  const roleFor = (key: DbKey): DbStorageInfo['role'] => {
    if (key === 'ALPA1') return 'core';
    const grp = DB_GROUP_MAP[key];
    if (grp === 'inti') return 'core';
    const cfg = rotations[grp];
    if (cfg.active_db === key) return 'active';
    if (cfg.pending_reset_db === key) return 'pending_reset';
    if (cfg.previous_db === key) return 'previous';
    return 'standby';
  };

  const databases = await Promise.all(
    ALL_DB_KEYS.map((key) => measureDbSize(env, key, roleFor(key), archiveReadySet.has(key)))
  );

  const totalBytes = databases.reduce((sum, d) => sum + d.sizeBytes, 0);
  const totalMaxBytes = MAX_D1_BYTES * 10;

  return {
    databases,
    rotations: [rotations.label, rotations.transaksi, rotations.penyerahan],
    totalBytes,
    totalMaxBytes,
    totalUsagePct: Number(((totalBytes / totalMaxBytes) * 100).toFixed(2)),
    pendingQueueCount: pendingQueueRow?.cnt ?? 0,
    monthlySummaryCount: monthlyCountRow?.cnt ?? 0,
    archives: recentArchives.results,
    supervisorAudits: recentAuditSpv.results,
  };
}

// ============================================================================
// ALUR TRANSAKSI ATOMIK (a-b-c):
// (a) ALPA1 batch: ubah saldo + tulis antrean_pencatatan (tx_code unik)
// (b) Tulis riwayat ke DB aktif dengan tx_code unik (INSERT OR IGNORE)
// (c) ALPA1: tandai antrean_pencatatan = DONE
// Jika (b) gagal, retry via processPendingQueue() tanpa duplikasi data.
// ============================================================================

export function buildQueueInsertStmt(
  alpa1: D1Database,
  params: {
    txCode: string;
    targetGroup: DbGroup;
    targetDb: DbKey;
    eventType: string;
    payload: unknown;
    now: string;
  }
): { id: string; stmt: D1PreparedStatement } {
  const id = `q-${crypto.randomUUID()}`;
  const stmt = alpa1
    .prepare(
      `INSERT INTO antrean_pencatatan (
        id, tx_code, target_group, target_db, event_type, payload_json, status, retry_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'PENDING', 0, ?)`
    )
    .bind(id, params.txCode, params.targetGroup, params.targetDb, params.eventType, JSON.stringify(params.payload), params.now);
  return { id, stmt };
}

export async function dispatchQueueRowToTarget(env: Env, row: QueueRow): Promise<void> {
  const targetDb = getDbByKey(env, row.target_db);
  const payload = JSON.parse(row.payload_json) as Record<string, unknown>;

  if (row.event_type === 'STOCK_TX') {
    await targetDb
      .prepare(
        `INSERT OR IGNORE INTO stock_transactions (
          id, tx_code, client_tx_id, tx_type,
          material_id, material_code, material_name, material_unit,
          from_storloc_id, from_storloc_code, from_storloc_name, from_rack_id, from_rack_code,
          to_storloc_id, to_storloc_code, to_storloc_name, to_rack_id, to_rack_code,
          plant_code, qty, stock_before, stock_after, reason,
          no_bonan, no_mesin, no_spk, department_name, receiver_name, pic_name,
          operator_nik, operator_name, supervisor_verified, ref_tx_id, is_undone, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        payload.id,
        row.tx_code,
        payload.client_tx_id ?? row.tx_code,
        payload.tx_type,
        payload.material_id,
        payload.material_code ?? '',
        payload.material_name ?? '',
        payload.material_unit ?? 'PCS',
        payload.from_storloc_id ?? null,
        payload.from_storloc_code ?? null,
        payload.from_storloc_name ?? null,
        payload.from_rack_id ?? null,
        payload.from_rack_code ?? null,
        payload.to_storloc_id ?? null,
        payload.to_storloc_code ?? null,
        payload.to_storloc_name ?? null,
        payload.to_rack_id ?? null,
        payload.to_rack_code ?? null,
        payload.plant_code ?? null,
        payload.qty,
        payload.stock_before ?? 0,
        payload.stock_after ?? 0,
        payload.reason ?? '',
        payload.no_bonan ?? null,
        payload.no_mesin ?? null,
        payload.no_spk ?? null,
        payload.department_name ?? null,
        payload.receiver_name ?? null,
        payload.pic_name ?? null,
        payload.operator_nik,
        payload.operator_name,
        payload.supervisor_verified ?? 0,
        payload.ref_tx_id ?? null,
        payload.is_undone ?? 0,
        payload.created_at
      )
      .run();
    return;
  }

  if (row.event_type === 'AUDIT_LOG') {
    await targetDb
      .prepare(
        `INSERT OR IGNORE INTO audit_logs (id, tx_code, actor_nik, actor_name, action, entity, entity_id, summary, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        payload.id,
        row.tx_code,
        payload.actor_nik,
        payload.actor_name,
        payload.action,
        payload.entity,
        payload.entity_id,
        payload.summary,
        payload.created_at
      )
      .run();
    return;
  }

  if (row.event_type === 'BONAN_CREATE') {
    const header = payload.header as Record<string, unknown>;
    const items = (payload.items as Record<string, unknown>[]) ?? [];
    const stmts: D1PreparedStatement[] = [
      targetDb
        .prepare(
          `INSERT OR IGNORE INTO bonan_headers (
            no_bonan, tx_code, no_mesin, no_spk, department_id, department_name,
            receiver_name, pic_name, reason, operator_nik, operator_name, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          header.no_bonan,
          row.tx_code,
          header.no_mesin ?? '',
          header.no_spk ?? '',
          header.department_id ?? null,
          header.department_name ?? '',
          header.receiver_name,
          header.pic_name,
          header.reason ?? '',
          header.operator_nik,
          header.operator_name,
          header.created_at
        ),
    ];
    for (const item of items) {
      stmts.push(
        targetDb
          .prepare(
            `INSERT OR IGNORE INTO bonan_items (
              id, tx_code, no_bonan, material_id, material_code, material_name, material_unit,
              rack_id, rack_code, storloc_id, storloc_code, storloc_name, plant_code,
              qty_out, qty_returned, handover_status, handover_date, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BELUM CLOSE', NULL, ?)`
          )
          .bind(
            item.id,
            item.tx_code,
            header.no_bonan,
            item.material_id,
            item.material_code ?? '',
            item.material_name ?? '',
            item.material_unit ?? 'PCS',
            item.rack_id,
            item.rack_code ?? '',
            item.storloc_id,
            item.storloc_code ?? '',
            item.storloc_name ?? '',
            item.plant_code,
            item.qty_out,
            item.qty_returned ?? 0,
            header.created_at
          )
      );
    }
    await targetDb.batch(stmts);
    return;
  }

  if (row.event_type === 'BONAN_RETURN_UPDATE') {
    const updates = (payload.updates as { bonanItemId: string; qty: number }[]) ?? [];
    if (updates.length > 0) {
      await targetDb.batch(
        updates.map((u) =>
          targetDb.prepare('UPDATE bonan_items SET qty_returned = qty_returned + ? WHERE id = ?').bind(u.qty, u.bonanItemId)
        )
      );
    }
    return;
  }

  if (row.event_type === 'UNDO_MARK') {
    const origId = String(payload.origTxId ?? '');
    if (origId) {
      await targetDb.prepare('UPDATE stock_transactions SET is_undone = 1 WHERE id = ?').bind(origId).run();
    }
    return;
  }

  if (row.event_type === 'LABEL_CREATE') {
    await targetDb
      .prepare(
        `INSERT OR IGNORE INTO material_labels (
          id, tx_code, qr_token, material_id, material_code, material_name,
          rack_id, rack_code, storloc_id, storloc_code, storloc_name, plant_code,
          qty, requester_name, notes, operator_nik, operator_name, printed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        payload.id,
        row.tx_code,
        payload.qr_token,
        payload.material_id,
        payload.material_code,
        payload.material_name,
        payload.rack_id ?? null,
        payload.rack_code ?? null,
        payload.storloc_id,
        payload.storloc_code,
        payload.storloc_name,
        payload.plant_code,
        payload.qty,
        payload.requester_name ?? '',
        payload.notes ?? '',
        payload.operator_nik,
        payload.operator_name,
        payload.printed_at
      )
      .run();
  }
}

export async function completeQueueByIds(env: Env, queueIds: string[]): Promise<{ succeeded: number; failed: number }> {
  if (queueIds.length === 0) return { succeeded: 0, failed: 0 };
  const placeholders = queueIds.map(() => '?').join(',');
  const rows = await env.ALPA1.prepare(
    `SELECT * FROM antrean_pencatatan WHERE id IN (${placeholders}) AND status = 'PENDING' ORDER BY created_at ASC`
  )
    .bind(...queueIds)
    .all<QueueRow>();

  return executeQueueRows(env, rows.results);
}

export async function processPendingQueue(env: Env, limit = 20): Promise<{ succeeded: number; failed: number }> {
  const rows = await env.ALPA1.prepare(
    "SELECT * FROM antrean_pencatatan WHERE status = 'PENDING' ORDER BY created_at ASC LIMIT ?"
  )
    .bind(limit)
    .all<QueueRow>();

  return executeQueueRows(env, rows.results);
}

async function executeQueueRows(env: Env, rows: QueueRow[]): Promise<{ succeeded: number; failed: number }> {
  let succeeded = 0;
  let failed = 0;
  const now = new Date().toISOString();

  for (const row of rows) {
    try {
      await dispatchQueueRowToTarget(env, row);
      await env.ALPA1.prepare("UPDATE antrean_pencatatan SET status = 'DONE', completed_at = ?, last_error = NULL WHERE id = ?")
        .bind(now, row.id)
        .run();
      succeeded += 1;
    } catch (err) {
      failed += 1;
      const msg = err instanceof Error ? err.message : String(err);
      await env.ALPA1.prepare(
        'UPDATE antrean_pencatatan SET retry_count = retry_count + 1, last_error = ? WHERE id = ?'
      )
        .bind(msg.slice(0, 300), row.id)
        .run();
    }
  }
  return { succeeded, failed };
}

// ============================================================================
// ROTASI MELINGKAR 3 DATABASE PER KELOMPOK
// Contoh Transaksi: ALPA5 -> ALPA6 -> ALPA7 (ALPA5 pending reset) -> ALPA5 (setelah ALPA5 direset)
// ============================================================================

export async function rotateGroupDatabase(
  env: Env,
  group: DbGroup,
  supervisor: Pick<SessionUser, 'nik' | 'name'>,
  pinVerified: boolean
): Promise<{ ok: true; rotation: RotationConfig } | { ok: false; status: number; error: string }> {
  const configs = await getRotationConfigs(env);
  const current = configs[group];
  const cycle = GROUP_CYCLES[group];
  const currentIdx = cycle.indexOf(current.active_db);
  const nextDb = cycle[(currentIdx + 1) % cycle.length];

  if (current.pending_reset_db === nextDb) {
    return {
      ok: false,
      status: 409,
      error: `Tidak dapat merotasi ke ${nextDb} karena ${nextDb} masih menunggu arsip & reset. Unduh arsip lalu reset ${nextDb} terlebih dahulu.`,
    };
  }

  // Pastikan database berikutnya tidak penuh >= 90%
  const nextSize = await measureDbSize(env, nextDb, 'standby', false);
  if (nextSize.usagePct >= current.full_threshold_pct) {
    return {
      ok: false,
      status: 409,
      error: `Database target ${nextDb} sudah terisi ${nextSize.usagePct}% (>= ${current.full_threshold_pct}%). Reset ${nextDb} sebelum rotasi.`,
    };
  }

  const nextPreviousDb = current.active_db;
  const nextPendingResetDb =
    current.previous_db && current.previous_db !== nextDb ? current.previous_db : current.pending_reset_db;
  const now = new Date().toISOString();

  await env.ALPA1.prepare(
    `UPDATE pengaturan_rotasi
     SET active_db = ?, previous_db = ?, pending_reset_db = ?, last_rotated_at = ?, updated_by_nik = ?, updated_at = ?
     WHERE group_name = ?`
  )
    .bind(nextDb, nextPreviousDb, nextPendingResetDb, now, supervisor.nik, now, group)
    .run();

  await logSupervisorAudit(
    env,
    supervisor,
    'ROTATE_DB',
    nextDb,
    'pengaturan_rotasi',
    group,
    `Rotasi kelompok ${group.toUpperCase()}: aktif ${current.active_db} -> ${nextDb}${
      nextPendingResetDb ? ` (${nextPendingResetDb} siap diarsipkan & direset)` : ''
    }`,
    pinVerified
  );

  const updated = (await getRotationConfigs(env))[group];
  return { ok: true, rotation: updated };
}

// ============================================================================
// SIMPAN RINGKASAN PEMAKAIAN BULANAN KE ALPA1 SEBELUM RESET
// ============================================================================

export async function saveMonthlySummaryToAlpa1(
  env: Env,
  targetDbKey: DbKey,
  group: DbGroup
): Promise<number> {
  if (group === 'label') return 0;
  const targetDb = getDbByKey(env, targetDbKey);
  const now = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];

  if (group === 'transaksi') {
    const rows = await targetDb
      .prepare(
        `SELECT
          substr(created_at, 1, 7) AS year_month,
          material_id,
          material_code,
          MAX(material_name) AS material_name,
          MAX(material_unit) AS material_unit,
          COALESCE(from_storloc_code, to_storloc_code, '') AS storloc_code,
          COALESCE(plant_code, 'P101') AS plant_code,
          SUM(CASE WHEN tx_type = 'IN' THEN qty ELSE 0 END) AS qty_in,
          SUM(CASE WHEN tx_type = 'OUT' THEN qty ELSE 0 END) AS qty_out,
          SUM(CASE WHEN tx_type = 'RETURN' THEN qty ELSE 0 END) AS qty_return,
          SUM(CASE WHEN tx_type = 'MUTATION' THEN qty ELSE 0 END) AS qty_mutation,
          SUM(CASE WHEN tx_type IN ('ADJUST', 'OPNAME') THEN qty ELSE 0 END) AS qty_adjust,
          COUNT(*) AS tx_count
        FROM stock_transactions
        WHERE is_undone = 0 AND tx_type != 'UNDO'
        GROUP BY year_month, material_id, material_code, storloc_code, plant_code`
      )
      .all<{
        year_month: string;
        material_id: string;
        material_code: string;
        material_name: string;
        material_unit: string;
        storloc_code: string;
        plant_code: string;
        qty_in: number;
        qty_out: number;
        qty_return: number;
        qty_mutation: number;
        qty_adjust: number;
        tx_count: number;
      }>();

    for (const r of rows.results) {
      if (!r.year_month) continue;
      stmts.push(
        env.ALPA1.prepare(
          `INSERT INTO pemakaian_bulanan (
            id, year_month, material_id, material_code, material_name, material_unit,
            storloc_code, plant_code, qty_in, qty_out, qty_return, qty_mutation, qty_adjust,
            tx_count, source_db, archived_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(year_month, material_code, storloc_code, plant_code, source_db)
          DO UPDATE SET
            qty_in = excluded.qty_in,
            qty_out = excluded.qty_out,
            qty_return = excluded.qty_return,
            qty_mutation = excluded.qty_mutation,
            qty_adjust = excluded.qty_adjust,
            tx_count = excluded.tx_count,
            archived_at = excluded.archived_at`
        ).bind(
          `pmk-${crypto.randomUUID().slice(0, 12)}`,
          r.year_month,
          r.material_id,
          r.material_code || r.material_id,
          r.material_name || r.material_code || r.material_id,
          r.material_unit || 'PCS',
          r.storloc_code || '',
          r.plant_code || 'P101',
          r.qty_in ?? 0,
          r.qty_out ?? 0,
          r.qty_return ?? 0,
          r.qty_mutation ?? 0,
          r.qty_adjust ?? 0,
          r.tx_count ?? 0,
          targetDbKey,
          now
        )
      );
    }
  } else if (group === 'penyerahan') {
    const rows = await targetDb
      .prepare(
        `SELECT
          substr(created_at, 1, 7) AS year_month,
          material_id,
          material_code,
          MAX(material_name) AS material_name,
          MAX(material_unit) AS material_unit,
          COALESCE(storloc_code, '') AS storloc_code,
          COALESCE(plant_code, 'P101') AS plant_code,
          SUM(qty_out) AS qty_out,
          SUM(qty_returned) AS qty_return,
          COUNT(*) AS tx_count
        FROM bonan_items
        GROUP BY year_month, material_id, material_code, storloc_code, plant_code`
      )
      .all<{
        year_month: string;
        material_id: string;
        material_code: string;
        material_name: string;
        material_unit: string;
        storloc_code: string;
        plant_code: string;
        qty_out: number;
        qty_return: number;
        tx_count: number;
      }>();

    for (const r of rows.results) {
      if (!r.year_month) continue;
      stmts.push(
        env.ALPA1.prepare(
          `INSERT INTO pemakaian_bulanan (
            id, year_month, material_id, material_code, material_name, material_unit,
            storloc_code, plant_code, qty_in, qty_out, qty_return, qty_mutation, qty_adjust,
            tx_count, source_db, archived_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 0, 0, ?, ?, ?)
          ON CONFLICT(year_month, material_code, storloc_code, plant_code, source_db)
          DO UPDATE SET
            qty_out = excluded.qty_out,
            qty_return = excluded.qty_return,
            tx_count = excluded.tx_count,
            archived_at = excluded.archived_at`
        ).bind(
          `pmk-${crypto.randomUUID().slice(0, 12)}`,
          r.year_month,
          r.material_id,
          r.material_code || r.material_id,
          r.material_name || r.material_code || r.material_id,
          r.material_unit || 'PCS',
          r.storloc_code || '',
          r.plant_code || 'P101',
          r.qty_out ?? 0,
          r.qty_return ?? 0,
          r.tx_count ?? 0,
          targetDbKey,
          now
        )
      );
    }
  }

  // Batch per 50 statement agar ringan di batas CPU Worker
  for (let i = 0; i < stmts.length; i += 50) {
    await env.ALPA1.batch(stmts.slice(i, i + 50));
  }
  return stmts.length;
}

// ============================================================================
// CARRY-OVER OTOMATIS BONAN BELUM CLOSE SEBELUM RESET ALPA8–ALPA10
// ============================================================================

export async function carryOverOpenBonans(
  env: Env,
  fromDbKey: DbKey,
  toDbKey: DbKey
): Promise<{ carriedHeaders: number; carriedItems: number }> {
  if (fromDbKey === toDbKey) return { carriedHeaders: 0, carriedItems: 0 };
  const fromDb = getDbByKey(env, fromDbKey);
  const toDb = getDbByKey(env, toDbKey);

  const openItems = await fromDb
    .prepare("SELECT * FROM bonan_items WHERE handover_status = 'BELUM CLOSE'")
    .all<Record<string, unknown>>();

  if (openItems.results.length === 0) return { carriedHeaders: 0, carriedItems: 0 };

  const bonanNos = Array.from(new Set(openItems.results.map((it) => String(it.no_bonan))));
  const stmts: D1PreparedStatement[] = [];
  let carriedHeaders = 0;

  for (const noBonan of bonanNos) {
    const hdr = await fromDb
      .prepare('SELECT * FROM bonan_headers WHERE no_bonan = ?')
      .bind(noBonan)
      .first<Record<string, unknown>>();
    if (hdr) {
      carriedHeaders += 1;
      stmts.push(
        toDb
          .prepare(
            `INSERT OR IGNORE INTO bonan_headers (
              no_bonan, tx_code, no_mesin, no_spk, department_id, department_name,
              receiver_name, pic_name, reason, operator_nik, operator_name, carried_from_db, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .bind(
            hdr.no_bonan,
            hdr.tx_code ?? `co-hdr-${hdr.no_bonan}`,
            hdr.no_mesin ?? '',
            hdr.no_spk ?? '',
            hdr.department_id ?? null,
            hdr.department_name ?? '',
            hdr.receiver_name,
            hdr.pic_name,
            hdr.reason ?? '',
            hdr.operator_nik,
            hdr.operator_name,
            fromDbKey,
            hdr.created_at
          )
      );
    }
  }

  for (const it of openItems.results) {
    stmts.push(
      toDb
        .prepare(
          `INSERT OR IGNORE INTO bonan_items (
            id, tx_code, no_bonan, material_id, material_code, material_name, material_unit,
            rack_id, rack_code, storloc_id, storloc_code, storloc_name, plant_code,
            qty_out, qty_returned, handover_status, handover_date, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'BELUM CLOSE', NULL, ?)`
        )
        .bind(
          it.id,
          it.tx_code ?? `co-item-${it.id}`,
          it.no_bonan,
          it.material_id,
          it.material_code ?? '',
          it.material_name ?? '',
          it.material_unit ?? 'PCS',
          it.rack_id,
          it.rack_code ?? '',
          it.storloc_id,
          it.storloc_code ?? '',
          it.storloc_name ?? '',
          it.plant_code,
          it.qty_out,
          it.qty_returned ?? 0,
          it.created_at ?? new Date().toISOString()
        )
    );
  }

  for (let i = 0; i < stmts.length; i += 50) {
    await toDb.batch(stmts.slice(i, i + 50));
  }

  return { carriedHeaders, carriedItems: openItems.results.length };
}

// ============================================================================
// RESET DATABASE BERGILIR (TERKUNCI ARSIP + PIN SUPERVISOR + CARRY-OVER)
// ============================================================================

export async function resetRotatingDatabase(
  env: Env,
  targetDbKey: DbKey,
  supervisor: Pick<SessionUser, 'nik' | 'name'>,
  options: { allowWithoutArchive?: boolean }
): Promise<
  | {
      ok: true;
      summarySavedRows: number;
      carriedHeaders: number;
      carriedItems: number;
    }
  | { ok: false; status: number; error: string }
> {
  if (targetDbKey === 'ALPA1') {
    return { ok: false, status: 403, error: 'ALPA1 adalah database inti dan TIDAK PERNAH boleh direset.' };
  }

  const group = DB_GROUP_MAP[targetDbKey];
  if (group === 'inti') {
    return { ok: false, status: 403, error: 'Database inti tidak boleh direset.' };
  }

  const rotations = await getRotationConfigs(env);
  const cfg = rotations[group];

  if (cfg.active_db === targetDbKey) {
    return {
      ok: false,
      status: 409,
      error: `${targetDbKey} masih menjadi database AKTIF untuk kelompok ${group}. Lakukan rotasi database terlebih dahulu sebelum mereset.`,
    };
  }

  // Cek kunci arsip: wajib untuk transaksi & penyerahan; opsional (lebih ringan) untuk label
  const latestArchive = await env.ALPA1.prepare(
    "SELECT * FROM arsip WHERE target_db = ? AND status = 'DOWNLOADED' ORDER BY downloaded_at DESC LIMIT 1"
  )
    .bind(targetDbKey)
    .first<ArchiveRecord>();

  if (group !== 'label' && !latestArchive) {
    return {
      ok: false,
      status: 423,
      error: `Reset ${targetDbKey} TERKUNCI. Anda wajib mengunduh arsip ${targetDbKey} terlebih dahulu sebelum mereset.`,
    };
  }

  if (group === 'label' && !latestArchive && !options.allowWithoutArchive) {
    return {
      ok: false,
      status: 423,
      error: `Arsip label ${targetDbKey} belum diunduh. Unduh arsip dulu atau konfirmasi reset tanpa arsip.`,
    };
  }

  // 1. Pastikan ringkasan pemakaian bulanan sudah tersimpan di ALPA1 sebelum hapus data
  const summarySavedRows =
    group !== 'label' ? await saveMonthlySummaryToAlpa1(env, targetDbKey, group) : 0;

  // 2. Untuk Penyerahan (ALPA8-ALPA10): Carry-over otomatis Bonan yang BELUM CLOSE ke DB aktif
  let carriedHeaders = 0;
  let carriedItems = 0;
  if (group === 'penyerahan') {
    const carried = await carryOverOpenBonans(env, targetDbKey, cfg.active_db);
    carriedHeaders = carried.carriedHeaders;
    carriedItems = carried.carriedItems;
    if (carriedItems > 0) {
      await logSupervisorAudit(
        env,
        supervisor,
        'CARRYOVER_BONAN',
        cfg.active_db,
        'bonan_items',
        targetDbKey,
        `Carry-over ${carriedItems} item (${carriedHeaders} Bonan BELUM CLOSE) dari ${targetDbKey} ke ${cfg.active_db} sebelum reset`,
        true
      );
    }
  }

  // 3. Bersihkan seluruh isi tabel pada targetDbKey
  const targetDb = getDbByKey(env, targetDbKey);
  if (group === 'label') {
    await targetDb.prepare('DELETE FROM material_labels').run();
  } else if (group === 'transaksi') {
    await targetDb.batch([
      targetDb.prepare('DELETE FROM stock_transactions'),
      targetDb.prepare('DELETE FROM audit_logs'),
    ]);
  } else if (group === 'penyerahan') {
    await targetDb.batch([
      targetDb.prepare('DELETE FROM bonan_items'),
      targetDb.prepare('DELETE FROM bonan_headers'),
    ]);
  }

  // 4. Tandai arsip = RESET_DONE dan bersihkan penunjuk pending_reset_db / previous_db jika mengarah ke targetDbKey
  const now = new Date().toISOString();
  const alpa1Stmts: D1PreparedStatement[] = [];

  if (latestArchive) {
    alpa1Stmts.push(
      env.ALPA1.prepare(
        "UPDATE arsip SET status = 'RESET_DONE', summary_saved = 1, reset_at = ?, reset_by_nik = ? WHERE id = ?"
      ).bind(now, supervisor.nik, latestArchive.id)
    );
  } else {
    // Catat di tabel arsip walau label direset tanpa unduhan agar jejak reset lengkap
    alpa1Stmts.push(
      env.ALPA1.prepare(
        `INSERT INTO arsip (
          id, group_name, target_db, file_name, file_format, row_count, size_bytes,
          summary_saved, status, downloaded_by_nik, downloaded_by_name, downloaded_at, reset_at, reset_by_nik
        ) VALUES (?, ?, ?, 'RESET_TANPA_UNDUH', 'none', 0, 0, 0, 'RESET_DONE', ?, ?, ?, ?, ?)`
      ).bind(`ars-${crypto.randomUUID().slice(0, 10)}`, group, targetDbKey, supervisor.nik, supervisor.name, now, now, supervisor.nik)
    );
  }

  const nextPrev = cfg.previous_db === targetDbKey ? null : cfg.previous_db;
  const nextPending = cfg.pending_reset_db === targetDbKey ? null : cfg.pending_reset_db;
  alpa1Stmts.push(
    env.ALPA1.prepare(
      'UPDATE pengaturan_rotasi SET previous_db = ?, pending_reset_db = ?, updated_by_nik = ?, updated_at = ? WHERE group_name = ?'
    ).bind(nextPrev, nextPending, supervisor.nik, now, group)
  );

  await env.ALPA1.batch(alpa1Stmts);

  await logSupervisorAudit(
    env,
    supervisor,
    'RESET_DB',
    targetDbKey,
    'd1_database',
    targetDbKey,
    `Reset ${targetDbKey} (${group.toUpperCase()}) selesai. Ringkasan bulanan: ${summarySavedRows} baris, Carry-over Bonan: ${carriedItems} item.`,
    true
  );

  return { ok: true, summarySavedRows, carriedHeaders, carriedItems };
}
