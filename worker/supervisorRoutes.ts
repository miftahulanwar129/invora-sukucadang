import type { Hono } from 'hono';
import { hashPassword, verifyPassword, type SessionUser } from './crypto';
import {
  DB_GROUP_MAP,
  getDbByKey,
  getSupervisorStorageOverview,
  isValidDbKey,
  logSupervisorAudit,
  processPendingQueue,
  resetRotatingDatabase,
  rotateGroupDatabase,
  saveMonthlySummaryToAlpa1,
  type Env,
} from './dbRouter';
import type { DbGroup, StaffRole } from '../src/types/invora';

interface RouteHelpers {
  getActiveSessionUser: (c: {
    req: { header: (name: string) => string | undefined; url: string };
    env: Env;
  }) => Promise<(SessionUser & { role: StaffRole }) | null>;
  isSupervisorRole: (role: StaffRole) => boolean;
}

const EXPORT_TABLES_BY_GROUP: Record<DbGroup | 'inti', Record<string, string>> = {
  inti: {
    materials: 'SELECT id, code, name, unit, aliases_json, category_id, plant_code, default_storloc_id, min_stock, max_stock, is_active, created_at FROM materials ORDER BY code ASC LIMIT ? OFFSET ?',
    racks: 'SELECT id, code, rack_name, level, storloc_id, pos_x, pos_y, qr_code, is_active, created_at FROM racks ORDER BY code ASC LIMIT ? OFFSET ?',
    stocks: 'SELECT id, material_id, storloc_id, rack_id, plant_code, qty, updated_at FROM stocks ORDER BY material_id ASC LIMIT ? OFFSET ?',
    plants: 'SELECT code, name, color, is_active FROM plants ORDER BY code ASC LIMIT ? OFFSET ?',
    storlocs: 'SELECT id, code, name, color, is_active FROM storlocs ORDER BY code ASC LIMIT ? OFFSET ?',
    categories: 'SELECT id, name, is_active FROM categories ORDER BY name ASC LIMIT ? OFFSET ?',
    departments: 'SELECT id, name, is_active, created_at FROM departments ORDER BY name ASC LIMIT ? OFFSET ?',
    reasons: 'SELECT id, tx_type, name, is_active, created_at FROM reasons ORDER BY tx_type ASC, name ASC LIMIT ? OFFSET ?',
    users: 'SELECT nik, name, role, is_active, created_at FROM users ORDER BY nik ASC LIMIT ? OFFSET ?',
    pemakaian_bulanan: 'SELECT * FROM pemakaian_bulanan ORDER BY year_month DESC, material_code ASC LIMIT ? OFFSET ?',
    arsip: 'SELECT * FROM arsip ORDER BY downloaded_at DESC LIMIT ? OFFSET ?',
    audit_supervisor: 'SELECT * FROM audit_supervisor ORDER BY created_at DESC LIMIT ? OFFSET ?',
  },
  label: {
    material_labels: 'SELECT * FROM material_labels ORDER BY printed_at DESC LIMIT ? OFFSET ?',
  },
  transaksi: {
    stock_transactions: 'SELECT * FROM stock_transactions ORDER BY created_at DESC LIMIT ? OFFSET ?',
    audit_logs: 'SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ? OFFSET ?',
  },
  penyerahan: {
    bonan_headers: 'SELECT * FROM bonan_headers ORDER BY created_at DESC LIMIT ? OFFSET ?',
    bonan_items: 'SELECT * FROM bonan_items ORDER BY created_at DESC LIMIT ? OFFSET ?',
  },
};

export async function verifySupervisorPin(
  env: Env,
  nik: string,
  pin: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanPin = (pin ?? '').trim();
  if (!/^\d{4,6}$/.test(cleanPin)) {
    return { ok: false, error: 'PIN Supervisor harus berupa 4–6 digit angka.' };
  }
  const row = await env.ALPA1.prepare('SELECT pin_hash, role FROM users WHERE nik = ? AND is_active = 1')
    .bind(nik)
    .first<{ pin_hash: string | null; role: StaffRole }>();

  if (!row || (row.role !== 'admin' && row.role !== 'pengawas')) {
    return { ok: false, error: 'Akun bukan Admin atau Pengawas.' };
  }
  if (!row.pin_hash) {
    return {
      ok: false,
      error: 'PIN Supervisor belum diatur pada akun Anda. Silakan atur PIN terlebih dahulu di halaman Profil.',
    };
  }

  const verified = await verifyPassword(cleanPin, row.pin_hash);
  if (!verified.ok) {
    return { ok: false, error: 'PIN Supervisor salah.' };
  }

  // Upgrade otomatis legacy SHA-256 ke PBKDF2-SHA256
  if (verified.needsRehash) {
    const upgraded = await hashPassword(cleanPin);
    await env.ALPA1.prepare('UPDATE users SET pin_hash = ? WHERE nik = ?').bind(upgraded, nik).run();
  }

  return { ok: true };
}

export function registerSupervisorRoutes(app: Hono<{ Bindings: Env }>, helpers: RouteHelpers): void {
  // 1. Atur / Ubah PIN Supervisor per akun (Admin / Pengawas)
  app.post('/api/profile/pin', async (c) => {
    const user = await helpers.getActiveSessionUser(c);
    if (!user) return c.json({ error: 'Belum masuk.' }, 401);
    if (!helpers.isSupervisorRole(user.role)) {
      return c.json({ error: 'Hanya Admin atau Pengawas yang memiliki PIN Supervisor.' }, 403);
    }

    const body = (await c.req.json().catch(() => ({}))) as { currentPassword?: string; newPin?: string };
    const currentPassword = body.currentPassword ?? '';
    const newPin = (body.newPin ?? '').trim();

    if (!currentPassword) {
      return c.json({ error: 'Kata sandi akun wajib dimasukkan untuk konfirmasi.' }, 400);
    }
    if (!/^\d{4,6}$/.test(newPin)) {
      return c.json({ error: 'PIN Supervisor harus terdiri dari 4 sampai 6 digit angka.' }, 400);
    }

    const row = await c.env.ALPA1.prepare('SELECT password_hash FROM users WHERE nik = ?')
      .bind(user.nik)
      .first<{ password_hash: string }>();
    if (!row) return c.json({ error: 'User tidak ditemukan.' }, 404);

    const passOk = await verifyPassword(currentPassword, row.password_hash);
    if (!passOk.ok) {
      return c.json({ error: 'Kata sandi akun tidak sesuai.' }, 403);
    }

    const pinHash = await hashPassword(newPin);
    await c.env.ALPA1.prepare('UPDATE users SET pin_hash = ? WHERE nik = ?').bind(pinHash, user.nik).run();

    await logSupervisorAudit(
      c.env,
      user,
      'SET_PIN',
      'ALPA1',
      'users',
      user.nik,
      `Supervisor ${user.name} (${user.nik}) memperbarui PIN Supervisor`,
      true
    );

    return c.json({ ok: true });
  });

  // 2. Panel Supervisor: Ukuran 10 Database (ALPA1..ALPA10), Status 70%/90%, Rotasi, Arsip, & Antrean
  app.get('/api/supervisor/storage', async (c) => {
    const user = await helpers.getActiveSessionUser(c);
    if (!user) return c.json({ error: 'Belum masuk.' }, 401);
    if (!helpers.isSupervisorRole(user.role)) {
      return c.json({ error: 'Hanya Admin atau Pengawas yang dapat mengakses Panel Supervisor.' }, 403);
    }

    const overview = await getSupervisorStorageOverview(c.env);
    return c.json({ ok: true, ...overview });
  });

  // 3. Proses Ulang Antrean Pencatatan (Alur a-b-c jika langkah b sebelumnya gagal)
  app.post('/api/supervisor/queue/retry', async (c) => {
    const user = await helpers.getActiveSessionUser(c);
    if (!user) return c.json({ error: 'Belum masuk.' }, 401);
    if (!helpers.isSupervisorRole(user.role)) {
      return c.json({ error: 'Hanya Admin atau Pengawas yang dapat memproses ulang antrean.' }, 403);
    }

    const result = await processPendingQueue(c.env, 25);
    return c.json({ ok: true, ...result });
  });

  // 4. Rotasi Database Aktif (Melingkar 3 slot: label / transaksi / penyerahan)
  app.post('/api/supervisor/rotate', async (c) => {
    const user = await helpers.getActiveSessionUser(c);
    if (!user) return c.json({ error: 'Belum masuk.' }, 401);
    if (!helpers.isSupervisorRole(user.role)) {
      return c.json({ error: 'Hanya Admin atau Pengawas yang dapat melakukan rotasi database.' }, 403);
    }

    const body = (await c.req.json().catch(() => ({}))) as { group?: DbGroup; pin?: string };
    const group = body.group;
    if (group !== 'label' && group !== 'transaksi' && group !== 'penyerahan') {
      return c.json({ error: 'Kelompok database tidak valid (pilih label, transaksi, atau penyerahan).' }, 400);
    }

    const pinCheck = await verifySupervisorPin(c.env, user.nik, body.pin ?? '');
    if (!pinCheck.ok) {
      return c.json({ error: pinCheck.error }, 403);
    }

    const result = await rotateGroupDatabase(c.env, group, user, true);
    if (!result.ok) {
      return c.json({ error: result.error }, result.status as 409);
    }
    return c.json({ ok: true, rotation: result.rotation });
  });

  // 5. Ekspor Data Per Halaman (Paginated, ringan < 10 ms CPU Worker, disusun jadi Excel/CSV di browser tanpa R2)
  app.get('/api/supervisor/export/:dbKey', async (c) => {
    const user = await helpers.getActiveSessionUser(c);
    if (!user) return c.json({ error: 'Belum masuk.' }, 401);
    if (!helpers.isSupervisorRole(user.role)) {
      return c.json({ error: 'Hanya Admin atau Pengawas yang dapat mengekspor database.' }, 403);
    }

    const rawDbKey = c.req.param('dbKey').toUpperCase();
    if (!isValidDbKey(rawDbKey)) {
      return c.json({ error: 'Nama database tidak valid (ALPA1–ALPA10).' }, 400);
    }

    const group = DB_GROUP_MAP[rawDbKey];
    const allowedTables = EXPORT_TABLES_BY_GROUP[group];
    const requestedTable = (c.req.query('table') ?? Object.keys(allowedTables)[0]).trim();
    const selectSql = allowedTables[requestedTable];
    if (!selectSql) {
      return c.json(
        { error: `Tabel "${requestedTable}" tidak tersedia di ${rawDbKey}. Tersedia: ${Object.keys(allowedTables).join(', ')}` },
        400
      );
    }

    const limit = Math.min(500, Math.max(1, Number.parseInt(c.req.query('limit') ?? '500', 10) || 500));
    const offset = Math.max(0, Number.parseInt(c.req.query('offset') ?? '0', 10) || 0);

    const db = getDbByKey(c.env, rawDbKey);
    const [countRes, dataRes] = await db.batch([
      db.prepare(`SELECT COUNT(*) AS cnt FROM ${requestedTable}`),
      db.prepare(selectSql).bind(limit, offset),
    ]);

    const totalRows = Number((countRes.results[0] as { cnt?: number } | undefined)?.cnt ?? 0);
    const rows = dataRes.results;

    return c.json({
      ok: true,
      dbKey: rawDbKey,
      group,
      table: requestedTable,
      availableTables: Object.keys(allowedTables),
      rows,
      totalRows,
      offset,
      limit,
      hasMore: offset + rows.length < totalRows,
    });
  });

  // 6. Konfirmasi Arsip Setelah Browser Selesai Mengunduh (Membuka kunci Reset & menyimpan pemakaian_bulanan)
  app.post('/api/supervisor/archive/confirm', async (c) => {
    const user = await helpers.getActiveSessionUser(c);
    if (!user) return c.json({ error: 'Belum masuk.' }, 401);
    if (!helpers.isSupervisorRole(user.role)) {
      return c.json({ error: 'Hanya Admin atau Pengawas yang dapat mencatat arsip.' }, 403);
    }

    const body = (await c.req.json().catch(() => ({}))) as {
      targetDb?: string;
      fileName?: string;
      fileFormat?: string;
      rowCount?: number;
      sizeBytes?: number;
      periodStart?: string | null;
      periodEnd?: string | null;
    };

    const rawDb = String(body.targetDb ?? '').toUpperCase();
    if (!isValidDbKey(rawDb)) {
      return c.json({ error: 'Database target tidak valid.' }, 400);
    }

    const group = DB_GROUP_MAP[rawDb];
    const archiveGroup = group === 'inti' ? 'backup_alpa1' : group;
    const fileName = (body.fileName ?? `invora-${rawDb.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.xlsx`).trim();
    const fileFormat = (body.fileFormat ?? 'xlsx').trim().toLowerCase();
    const rowCount = Math.max(0, Math.floor(Number(body.rowCount ?? 0) || 0));
    const sizeBytes = Math.max(0, Math.floor(Number(body.sizeBytes ?? 0) || 0));

    let summarySavedRows = 0;
    if (group === 'transaksi' || group === 'penyerahan') {
      summarySavedRows = await saveMonthlySummaryToAlpa1(c.env, rawDb, group);
    }

    const archiveId = `ars-${crypto.randomUUID().slice(0, 10)}`;
    const now = new Date().toISOString();

    await c.env.ALPA1.prepare(
      `INSERT INTO arsip (
        id, group_name, target_db, file_name, file_format, row_count, size_bytes,
        period_start, period_end, summary_saved, status, downloaded_by_nik, downloaded_by_name, downloaded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DOWNLOADED', ?, ?, ?)`
    )
      .bind(
        archiveId,
        archiveGroup,
        rawDb,
        fileName,
        fileFormat,
        rowCount,
        sizeBytes,
        body.periodStart ?? null,
        body.periodEnd ?? null,
        summarySavedRows > 0 || group === 'transaksi' || group === 'penyerahan' ? 1 : 0,
        user.nik,
        user.name,
        now
      )
      .run();

    await logSupervisorAudit(
      c.env,
      user,
      group === 'inti' ? 'BACKUP_ALPA1' : 'DOWNLOAD_ARCHIVE',
      rawDb,
      'arsip',
      archiveId,
      `Unduh ${group === 'inti' ? 'Backup ALPA1' : `Arsip ${rawDb}`} (${fileName}, ${rowCount} baris${
        summarySavedRows > 0 ? `, ringkasan bulanan: ${summarySavedRows} baris` : ''
      })`,
      false
    );

    return c.json({ ok: true, archiveId, summarySavedRows }, 201);
  });

  // 7. Reset Database Bergilir (Terkunci Arsip untuk Transaksi/Penyerahan + Wajib PIN Supervisor + Carry-Over Bonan)
  app.post('/api/supervisor/reset/:dbKey', async (c) => {
    const user = await helpers.getActiveSessionUser(c);
    if (!user) return c.json({ error: 'Belum masuk.' }, 401);
    if (!helpers.isSupervisorRole(user.role)) {
      return c.json({ error: 'Hanya Admin atau Pengawas yang boleh mereset database.' }, 403);
    }

    const rawDbKey = c.req.param('dbKey').toUpperCase();
    if (!isValidDbKey(rawDbKey)) {
      return c.json({ error: 'Nama database tidak valid.' }, 400);
    }

    const body = (await c.req.json().catch(() => ({}))) as { pin?: string; allowWithoutArchive?: boolean };
    const pinCheck = await verifySupervisorPin(c.env, user.nik, body.pin ?? '');
    if (!pinCheck.ok) {
      return c.json({ error: pinCheck.error }, 403);
    }

    const result = await resetRotatingDatabase(c.env, rawDbKey, user, {
      allowWithoutArchive: Boolean(body.allowWithoutArchive),
    });

    if (!result.ok) {
      return c.json({ error: result.error }, result.status as 403 | 409 | 423);
    }

    return c.json({
      ok: true,
      dbKey: rawDbKey,
      summarySavedRows: result.summarySavedRows,
      carriedHeaders: result.carriedHeaders,
      carriedItems: result.carriedItems,
    });
  });
}
