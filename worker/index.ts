import { Hono } from 'hono';
import { ensureDatabasesReady } from './bootstrap';
import {
  createSessionToken,
  hashPassword,
  isStrongPassword,
  parseCookie,
  sha256Hex,
  verifyPassword,
  verifySessionToken,
  type SessionUser,
} from './crypto';
import {
  buildQueueInsertStmt,
  completeQueueByIds,
  getActiveDbKey,
  getAllGroupReadDbKeys,
  getDbByKey,
  getGroupReadDbKeys,
  logSupervisorAudit,
  type Env,
} from './dbRouter';
import { registerSupervisorRoutes } from './supervisorRoutes';
import {
  DEFAULT_STAFF_PAGES,
  normalizePagePermissions,
  RACK_LEVELS,
  type AppUser,
  type AuditLog,
  type BonanHeader,
  type BonanItem,
  type Category,
  type CreateLabelBatchInput,
  type Department,
  type Material,
  type MaterialLabel,
  type PagePermissions,
  type Plant,
  type Rack,
  type StaffRole,
  type StockRecord,
  type StockTransaction,
  type StorLoc,
  type TxBatchLineInput,
} from '../src/types/invora';

export type { Env };

type MaterialRow = Omit<Material, 'aliases'> & { aliases_json: string };
type UserDbRow = AppUser & {
  password_hash?: string;
  page_permissions_json?: string | null;
  token_version?: number;
  must_change_password?: number;
};
type ActiveSessionUser = SessionUser & {
  page_permissions: PagePermissions;
  token_version: number;
  must_change_password: number;
};

const SESSION_COOKIE_NAME = 'invora_session';

function isLocalDevUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

function buildSessionCookie(token: string, url: string): string {
  const isHttps = url.startsWith('https://');
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800${
    isHttps ? '; Secure' : ''
  }`;
}

function buildClearSessionCookie(url: string): string {
  const isHttps = url.startsWith('https://');
  return `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${isHttps ? '; Secure' : ''}`;
}

function parsePagePermissions(raw: unknown): PagePermissions {
  return normalizePagePermissions(raw, DEFAULT_STAFF_PAGES);
}

const app = new Hono<{ Bindings: Env }>();

const NO_SYNC_BUMP_PATHS = new Set([
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/profile/password',
  '/api/profile/pin',
]);

async function getSyncVersion(db: D1Database): Promise<number> {
  try {
    const row = await db.prepare("SELECT version FROM sync_meta WHERE id = 'global'").first<{ version: number }>();
    return row?.version ?? 1;
  } catch {
    return 1;
  }
}

async function bumpSyncVersion(db: D1Database): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO sync_meta (id, version, updated_at) VALUES ('global', 2, datetime('now'))
         ON CONFLICT(id) DO UPDATE SET version = version + 1, updated_at = datetime('now')`
      )
      .run();
  } catch {
    // Abaikan jika gagal update versi agar mutasi utama tetap berhasil
  }
}

app.use('/api/*', async (c, next) => {
  await ensureDatabasesReady(c.env);
  await next();
  const method = c.req.method.toUpperCase();
  if (
    (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') &&
    c.res.status >= 200 &&
    c.res.status < 300 &&
    !NO_SYNC_BUMP_PATHS.has(c.req.path)
  ) {
    await bumpSyncVersion(c.env.ALPA1);
  }
});

async function getOptionalAuth(c: {
  req: { header: (name: string) => string | undefined; url: string };
  env: Env;
}): Promise<SessionUser | null> {
  const cookieToken = parseCookie(c.req.header('Cookie'), SESSION_COOKIE_NAME);
  const auth = c.req.header('Authorization');
  const bearerToken = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : undefined;
  const token = cookieToken || bearerToken;
  return verifySessionToken(token, c.env.SESSION_SECRET, isLocalDevUrl(c.req.url));
}

async function getActiveSessionUser(c: {
  req: { header: (name: string) => string | undefined; url: string };
  env: Env;
}): Promise<ActiveSessionUser | null> {
  const sess = await getOptionalAuth(c);
  if (!sess) return null;
  const userRow = await c.env.ALPA1.prepare(
    'SELECT nik, name, role, page_permissions_json, token_version, must_change_password, is_active FROM users WHERE nik = ? AND is_active = 1'
  )
    .bind(sess.nik)
    .first<UserDbRow>();
  if (!userRow) return null;
  const dbVer = userRow.token_version ?? 1;
  if ((sess.ver ?? 1) !== dbVer) return null;
  return {
    nik: userRow.nik,
    name: userRow.name,
    role: userRow.role,
    ver: dbVer,
    token_version: dbVer,
    must_change_password: userRow.must_change_password ?? 0,
    page_permissions: parsePagePermissions(userRow.page_permissions_json),
  };
}

function isSupervisorRole(role: StaffRole): boolean {
  return role === 'admin' || role === 'pengawas';
}

function getWibDatePrefix(): string {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const dd = String(wib.getUTCDate()).padStart(2, '0');
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  const yy = String(wib.getUTCFullYear()).slice(-2);
  return `${dd}${mm}${yy}`;
}

async function computeNextBonanNumber(env: Env): Promise<string> {
  const prefix = getWibDatePrefix();
  const handoverDbKeys = await getGroupReadDbKeys(env, 'penyerahan');
  const results = await Promise.all(
    handoverDbKeys.map((key) =>
      getDbByKey(env, key)
        .prepare('SELECT no_bonan FROM bonan_headers WHERE no_bonan LIKE ?')
        .bind(`${prefix}%`)
        .all<{ no_bonan: string }>()
    )
  );

  let maxSeq = 0;
  for (const res of results) {
    for (const r of res.results) {
      const tail = r.no_bonan.slice(prefix.length);
      const seq = Number.parseInt(tail, 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

async function getLookupMaps(alpa1: D1Database) {
  const [racksRes, storlocsRes] = await Promise.all([
    alpa1.prepare('SELECT id, code FROM racks').all<{ id: string; code: string }>(),
    alpa1.prepare('SELECT id, code, name FROM storlocs').all<{ id: string; code: string; name: string }>(),
  ]);
  return {
    rackById: new Map(racksRes.results.map((r) => [r.id, r])),
    storlocById: new Map(storlocsRes.results.map((s) => [s.id, s])),
  };
}

registerSupervisorRoutes(app, { getActiveSessionUser, isSupervisorRole });

app.get('/api/health', (c) => {
  return c.json({ ok: true, mode: 'cloudflare-d1', databases: 10, timestamp: new Date().toISOString() });
});

app.get('/api/snapshot', async (c) => {
  const db = c.env.ALPA1;
  const [session, syncVersion] = await Promise.all([getActiveSessionUser(c), getSyncVersion(db)]);
  const canSeeUsers = session ? isSupervisorRole(session.role) : false;
  const canSeeFullHistory = Boolean(session);
  const scope = !session ? 'guest' : canSeeUsers ? 'supervisor' : 'staff';
  const etag = `"v${syncVersion}-${scope}"`;

  const ifNoneMatch = c.req.header('If-None-Match');
  if (ifNoneMatch) {
    const candidates = ifNoneMatch.split(',').map((s) => s.trim().replace(/^W\//, ''));
    if (candidates.includes(etag)) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Cache-Control': 'no-cache',
        },
      });
    }
  }

  const groupDbKeys = await getAllGroupReadDbKeys(c.env);
  const labelDbKeys = groupDbKeys.label;
  const txDbKeys = groupDbKeys.transaksi;
  const handoverDbKeys = groupDbKeys.penyerahan;

  const [
    plants,
    storlocs,
    categories,
    departments,
    racks,
    materialsRaw,
    stocksRaw,
    users,
    bonanHeadersPerDb,
    bonanItemsPerDb,
    transactionsPerDb,
    labelsPerDb,
    auditLogsPerDb,
  ] = await Promise.all([
    db.prepare('SELECT code, name, color FROM plants WHERE is_active = 1 ORDER BY code').all<Plant>(),
    db.prepare('SELECT id, code, name, color FROM storlocs WHERE is_active = 1 ORDER BY code').all<StorLoc>(),
    db.prepare('SELECT id, name, color FROM categories WHERE is_active = 1 ORDER BY name').all<Category>(),
    db.prepare('SELECT id, name FROM departments WHERE is_active = 1 ORDER BY name').all<Department>(),
    db
      .prepare('SELECT id, code, rack_name, level, storloc_id, pos_x, pos_y, qr_code, is_active FROM racks WHERE is_active = 1 ORDER BY code')
      .all<Rack>(),
    db
      .prepare(
        'SELECT id, code, name, unit, aliases_json, category_id, plant_code, default_storloc_id, min_stock, max_stock, is_active FROM materials WHERE is_active = 1 ORDER BY code'
      )
      .all<MaterialRow>(),
    db.prepare('SELECT id, material_id, storloc_id, rack_id, plant_code, qty, updated_at FROM stocks').all<StockRecord>(),
    canSeeUsers
      ? db.prepare('SELECT nik, name, role, email, page_permissions_json, is_active, created_at FROM users WHERE is_active = 1 ORDER BY nik').all<UserDbRow>()
      : Promise.resolve({ results: [] as UserDbRow[] }),
    canSeeFullHistory
      ? Promise.all(
          handoverDbKeys.map((k) =>
            getDbByKey(c.env, k)
              .prepare('SELECT * FROM bonan_headers ORDER BY created_at DESC LIMIT 100')
              .all<Omit<BonanHeader, 'items'>>()
          )
        )
      : Promise.resolve([]),
    canSeeFullHistory
      ? Promise.all(
          handoverDbKeys.map((k) =>
            getDbByKey(c.env, k).prepare('SELECT * FROM bonan_items ORDER BY created_at DESC LIMIT 400').all<BonanItem>()
          )
        )
      : Promise.resolve([]),
    canSeeFullHistory
      ? Promise.all(
          txDbKeys.map((k) =>
            getDbByKey(c.env, k)
              .prepare('SELECT * FROM stock_transactions ORDER BY created_at DESC, rowid DESC LIMIT 150')
              .all<StockTransaction>()
          )
        )
      : Promise.resolve([]),
    Promise.all(
      labelDbKeys.map((k) =>
        getDbByKey(c.env, k).prepare('SELECT * FROM material_labels ORDER BY printed_at DESC LIMIT 100').all<MaterialLabel>()
      )
    ),
    canSeeFullHistory
      ? Promise.all(
          txDbKeys.map((k) =>
            getDbByKey(c.env, k).prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 120').all<AuditLog>()
          )
        )
      : Promise.resolve([]),
  ]);

  // Gabungkan & deduplikasi hasil baca dari database aktif + sebelumnya
  const headerMap = new Map<string, Omit<BonanHeader, 'items'>>();
  for (const res of bonanHeadersPerDb) {
    for (const h of res.results) {
      if (!headerMap.has(h.no_bonan)) headerMap.set(h.no_bonan, h);
    }
  }
  const mergedBonanHeaders = Array.from(headerMap.values())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 120);

  const itemSeen = new Set<string>();
  const mergedBonanItems: BonanItem[] = [];
  for (const res of bonanItemsPerDb) {
    for (const bi of res.results) {
      if (!itemSeen.has(bi.id)) {
        itemSeen.add(bi.id);
        mergedBonanItems.push(bi);
      }
    }
  }

  const txSeen = new Set<string>();
  const mergedTransactions: StockTransaction[] = [];
  for (const res of transactionsPerDb) {
    for (const t of res.results) {
      if (!txSeen.has(t.id)) {
        txSeen.add(t.id);
        mergedTransactions.push(t);
      }
    }
  }
  mergedTransactions.sort((a, b) => b.created_at.localeCompare(a.created_at));

  const labelSeen = new Set<string>();
  const mergedLabels: MaterialLabel[] = [];
  for (const res of labelsPerDb) {
    for (const l of res.results) {
      if (!labelSeen.has(l.id)) {
        labelSeen.add(l.id);
        mergedLabels.push(l);
      }
    }
  }
  mergedLabels.sort((a, b) => b.printed_at.localeCompare(a.printed_at));

  const auditSeen = new Set<string>();
  const mergedAudits: AuditLog[] = [];
  for (const res of auditLogsPerDb) {
    for (const a of res.results) {
      if (!auditSeen.has(a.id)) {
        auditSeen.add(a.id);
        mergedAudits.push(a);
      }
    }
  }
  mergedAudits.sort((a, b) => b.created_at.localeCompare(a.created_at));

  const materials: Material[] = materialsRaw.results.map((m) => {
    let aliases: string[] = [];
    try {
      aliases = JSON.parse(m.aliases_json || '[]') as string[];
    } catch {
      aliases = [];
    }
    return {
      id: m.id,
      code: m.code,
      name: m.name,
      unit: m.unit,
      aliases,
      category_id: m.category_id,
      plant_code: m.plant_code,
      default_storloc_id: m.default_storloc_id,
      min_stock: m.min_stock ?? null,
      max_stock: m.max_stock ?? null,
      is_active: m.is_active,
    };
  });

  const itemsByBonan = new Map<string, BonanItem[]>();
  for (const bi of mergedBonanItems) {
    const arr = itemsByBonan.get(bi.no_bonan) ?? [];
    arr.push(bi);
    itemsByBonan.set(bi.no_bonan, arr);
  }

  const bonans: BonanHeader[] = mergedBonanHeaders.map((h) => ({
    ...h,
    items: itemsByBonan.get(h.no_bonan) ?? [],
  }));

  const activeMaterialIds = new Set(materials.map((m) => m.id));
  const activeRackIds = new Set(racks.results.map((r) => r.id));
  const activeStorlocIds = new Set(storlocs.results.map((sl) => sl.id));
  const filteredStocks = stocksRaw.results.filter(
    (s) => activeMaterialIds.has(s.material_id) && activeRackIds.has(s.rack_id) && activeStorlocIds.has(s.storloc_id)
  );

  c.header('ETag', etag);
  c.header('Cache-Control', 'no-cache');

  return c.json({
    users: users.results.map(({ page_permissions_json, ...u }) => ({
      ...u,
      page_permissions: parsePagePermissions(page_permissions_json),
    })),
    plants: plants.results,
    storlocs: storlocs.results,
    categories: categories.results,
    departments: departments.results,
    racks: racks.results,
    materials,
    stocks: filteredStocks,
    bonans,
    transactions: mergedTransactions.slice(0, 200).map((t) => ({ ...t, sync_status: 'synced' as const })),
    labels: mergedLabels.slice(0, 150).map((l) => ({ ...l, sync_status: 'synced' as const })),
    auditLogs: mergedAudits.slice(0, 150),
    serverTime: new Date().toISOString(),
  });
});

// Rate-limiting login persisten di D1 (5x gagal -> kunci 5 menit, tahan cold-start)
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_LOCK_MS = 5 * 60 * 1000;

function getLoginAttemptKey(nik: string, ip: string): string {
  return `${nik.toLowerCase()}::${ip}`;
}

async function recordFailedLogin(db: D1Database, rateKey: string, prevAttempts: number, nowMs: number): Promise<void> {
  const nextCount = prevAttempts + 1;
  const lockedUntil = nextCount >= LOGIN_MAX_ATTEMPTS ? nowMs + LOGIN_LOCK_MS : 0;
  await db
    .prepare(
      `INSERT INTO login_attempts (rate_key, attempts, locked_until, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(rate_key) DO UPDATE SET attempts = excluded.attempts, locked_until = excluded.locked_until, updated_at = excluded.updated_at`
    )
    .bind(rateKey, nextCount, lockedUntil, new Date(nowMs).toISOString())
    .run();
}

// Middleware proteksi izin Database untuk semua mutasi /api/db/* (wajib Full Akses)
app.use('/api/db/*', async (c, next) => {
  if (c.req.method !== 'GET' && c.req.method !== 'OPTIONS') {
    const user = await getActiveSessionUser(c);
    if (!user) return c.json({ error: 'Belum masuk.' }, 401);
    if (user.page_permissions.database !== 'full') {
      return c.json({ error: 'Akses Database Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);
    }
  }
  await next();
});

// ================= AUTH & PROFIL =================
app.post('/api/auth/login', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { nik?: string; password?: string };
  const nik = (body.nik ?? '').trim();
  const password = body.password ?? '';

  if (!nik || !password) {
    return c.json({ error: 'NIK dan kata sandi wajib diisi.' }, 400);
  }

  const clientIp = c.req.header('cf-connecting-ip') || c.req.header('x-forwarded-for') || 'local';
  const rateKey = getLoginAttemptKey(nik, clientIp);
  const nowMs = Date.now();
  const attempt = await c.env.ALPA1.prepare('SELECT attempts, locked_until FROM login_attempts WHERE rate_key = ?')
    .bind(rateKey)
    .first<{ attempts: number; locked_until: number }>();

  if (attempt && attempt.locked_until > nowMs) {
    const waitSec = Math.ceil((attempt.locked_until - nowMs) / 1000);
    return c.json({ error: `Terlalu banyak percobaan gagal. Coba lagi dalam ${waitSec} detik.` }, 429);
  }

  const baseAttempts = attempt && attempt.locked_until > 0 && attempt.locked_until <= nowMs ? 0 : (attempt?.attempts ?? 0);

  const user = await c.env.ALPA1.prepare(
    'SELECT nik, name, role, email, password_hash, page_permissions_json, token_version, must_change_password, is_active FROM users WHERE nik = ? AND is_active = 1'
  )
    .bind(nik)
    .first<UserDbRow>();

  if (!user || !user.password_hash) {
    await recordFailedLogin(c.env.ALPA1, rateKey, baseAttempts, nowMs);
    return c.json({ error: 'NIK tidak ditemukan atau akun tidak aktif.' }, 401);
  }

  const verified = await verifyPassword(password, user.password_hash);
  if (!verified.ok) {
    await recordFailedLogin(c.env.ALPA1, rateKey, baseAttempts, nowMs);
    return c.json({ error: 'Kata sandi salah.' }, 401);
  }

  await c.env.ALPA1.prepare('DELETE FROM login_attempts WHERE rate_key = ?').bind(rateKey).run();

  // Upgrade otomatis hash SHA-256 lama ke PBKDF2-SHA256 saat login berhasil
  if (verified.needsRehash) {
    const upgradedHash = await hashPassword(password);
    await c.env.ALPA1.prepare('UPDATE users SET password_hash = ? WHERE nik = ?').bind(upgradedHash, user.nik).run();
  }

  const pagePermissions = parsePagePermissions(user.page_permissions_json);
  const ver = user.token_version ?? 1;
  const sessionUser: SessionUser = { nik: user.nik, name: user.name, role: user.role, ver };
  let token: string;
  try {
    token = await createSessionToken(sessionUser, c.env.SESSION_SECRET, isLocalDevUrl(c.req.url));
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : 'Konfigurasi SESSION_SECRET belum siap.' }, 500);
  }

  c.header('Set-Cookie', buildSessionCookie(token, c.req.url));
  return c.json({
    ok: true,
    token,
    user: {
      nik: user.nik,
      name: user.name,
      role: user.role,
      email: user.email ?? null,
      is_active: 1,
      must_change_password: user.must_change_password ?? 0,
      page_permissions: pagePermissions,
    },
  });
});

app.post('/api/auth/logout', async (c) => {
  c.header('Set-Cookie', buildClearSessionCookie(c.req.url));
  return c.json({ ok: true });
});

function normalizeEmailInput(raw: unknown): string | null {
  const trimmed = String(raw ?? '').trim().toLowerCase();
  if (!trimmed) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return trimmed;
}

function maskEmailAddress(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  const visible = local.length <= 2 ? local.slice(0, 1) : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

function generateSixDigitCode(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1000000).padStart(6, '0');
}

app.post('/api/auth/forgot-password', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { identifier?: string };
  const identifier = (body.identifier ?? '').trim();
  if (!identifier) {
    return c.json({ error: 'Masukkan NIK atau Email terdaftar.' }, 400);
  }

  const user = await c.env.ALPA1.prepare(
    'SELECT nik, name, email FROM users WHERE (nik = ? OR LOWER(email) = ?) AND is_active = 1 LIMIT 1'
  )
    .bind(identifier, identifier.toLowerCase())
    .first<{ nik: string; name: string; email?: string | null }>();

  if (!user) {
    return c.json({ error: 'NIK atau Email tidak ditemukan / akun tidak aktif.' }, 404);
  }
  if (!user.email) {
    return c.json(
      { error: 'Akun ini belum memiliki email pemulihan. Hubungi Admin atau atur email di menu Profil.' },
      400
    );
  }
  if (!c.env.RESEND_API_KEY) {
    return c.json(
      { error: 'Layanan email belum dikonfigurasi di server (RESEND_API_KEY belum diset).' },
      503
    );
  }

  // Cooldown 60 detik per NIK agar tidak spam email
  const recent = await c.env.ALPA1.prepare(
    'SELECT expires_at FROM password_resets WHERE nik = ? AND used_at IS NULL ORDER BY expires_at DESC LIMIT 1'
  )
    .bind(user.nik)
    .first<{ expires_at: number }>();
  const nowMs = Date.now();
  const createdApproxMs = recent ? recent.expires_at - 15 * 60 * 1000 : 0;
  if (createdApproxMs > 0 && nowMs - createdApproxMs < 60_000) {
    const waitSec = Math.ceil((60_000 - (nowMs - createdApproxMs)) / 1000);
    return c.json({ error: `Kode baru saja dikirim. Tunggu ${waitSec} detik sebelum meminta lagi.` }, 429);
  }

  const code = generateSixDigitCode();
  const tokenHash = await sha256Hex(`${user.nik}:${code}`);
  const expiresAt = nowMs + 15 * 60 * 1000;
  const resetId = `rst-${crypto.randomUUID()}`;

  await c.env.ALPA1.prepare(
    'INSERT INTO password_resets (id, nik, token_hash, expires_at) VALUES (?, ?, ?, ?)'
  )
    .bind(resetId, user.nik, tokenHash, expiresAt)
    .run();

  const fromAddress = c.env.EMAIL_FROM || 'INVORA WMS <onboarding@resend.dev>';
  const emailRes = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${c.env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromAddress,
      to: [user.email],
      subject: `Kode Reset Kata Sandi INVORA (${code})`,
      html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:20px;border:1px solid #d1fae5;border-radius:16px;">
        <h2 style="color:#0B5E3B;margin-top:0;">Reset Kata Sandi INVORA WMS</h2>
        <p>Halo <strong>${user.name}</strong> (NIK: ${user.nik}),</p>
        <p>Gunakan kode verifikasi 6 digit berikut untuk mengatur ulang kata sandi Anda:</p>
        <div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#0B5E3B;background:#E8F6F0;padding:14px 20px;border-radius:12px;text-align:center;margin:16px 0;">${code}</div>
        <p style="font-size:13px;color:#4C6B5D;">Kode berlaku selama <strong>15 menit</strong> dan hanya dapat dipakai satu kali. Abaikan email ini jika Anda tidak meminta reset kata sandi.</p>
      </div>`,
    }),
  });

  if (!emailRes.ok) {
    const errText = await emailRes.text().catch(() => '');
    return c.json({ error: `Gagal mengirim email reset (${emailRes.status}): ${errText || 'Periksa konfigurasi Resend.'}` }, 502);
  }

  return c.json({
    ok: true,
    maskedEmail: maskEmailAddress(user.email),
    message: `Kode reset 6 digit telah dikirim ke ${maskEmailAddress(user.email)}.`,
  });
});

app.post('/api/auth/reset-password', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    identifier?: string;
    code?: string;
    newPassword?: string;
  };
  const identifier = (body.identifier ?? '').trim();
  const code = (body.code ?? '').trim();
  const newPassword = body.newPassword ?? '';

  if (!identifier || !code || !newPassword) {
    return c.json({ error: 'NIK/Email, kode verifikasi, dan kata sandi baru wajib diisi.' }, 400);
  }
  if (!isStrongPassword(newPassword)) {
    return c.json({ error: 'Sandi baru minimal 8 karakter serta wajib mengandung kombinasi huruf dan angka.' }, 400);
  }

  const user = await c.env.ALPA1.prepare(
    'SELECT nik, name, token_version FROM users WHERE (nik = ? OR LOWER(email) = ?) AND is_active = 1 LIMIT 1'
  )
    .bind(identifier, identifier.toLowerCase())
    .first<{ nik: string; name: string; token_version?: number }>();

  if (!user) {
    return c.json({ error: 'Akun tidak ditemukan atau tidak aktif.' }, 404);
  }

  const nowMs = Date.now();
  const resetRow = await c.env.ALPA1.prepare(
    'SELECT id, token_hash, expires_at FROM password_resets WHERE nik = ? AND used_at IS NULL AND expires_at > ? ORDER BY expires_at DESC LIMIT 1'
  )
    .bind(user.nik, nowMs)
    .first<{ id: string; token_hash: string; expires_at: number }>();

  if (!resetRow) {
    return c.json({ error: 'Kode reset tidak ditemukan atau sudah kedaluwarsa. Silakan minta kode baru.' }, 400);
  }

  const candidateHash = await sha256Hex(`${user.nik}:${code}`);
  if (candidateHash !== resetRow.token_hash) {
    return c.json({ error: 'Kode verifikasi salah.' }, 400);
  }

  const newPassHash = await hashPassword(newPassword);
  const nextVer = (user.token_version ?? 1) + 1;
  await c.env.ALPA1.batch([
    c.env.ALPA1.prepare('UPDATE password_resets SET used_at = ? WHERE id = ?').bind(nowMs, resetRow.id),
    c.env.ALPA1.prepare(
      'UPDATE users SET password_hash = ?, token_version = ?, must_change_password = 0 WHERE nik = ?'
    ).bind(newPassHash, nextVer, user.nik),
  ]);

  return c.json({ ok: true, message: 'Kata sandi berhasil direset. Silakan masuk dengan kata sandi baru.' });
});

app.get('/api/profile/me', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);

  const [txDbKeys, labelDbKeys] = await Promise.all([
    getGroupReadDbKeys(c.env, 'transaksi'),
    getGroupReadDbKeys(c.env, 'label'),
  ]);

  const [txCounts, lblCounts] = await Promise.all([
    Promise.all(
      txDbKeys.map((k) =>
        getDbByKey(c.env, k)
          .prepare('SELECT COUNT(*) as cnt FROM stock_transactions WHERE operator_nik = ?')
          .bind(user.nik)
          .first<{ cnt: number }>()
      )
    ),
    Promise.all(
      labelDbKeys.map((k) =>
        getDbByKey(c.env, k)
          .prepare('SELECT COUNT(*) as cnt FROM material_labels WHERE operator_nik = ?')
          .bind(user.nik)
          .first<{ cnt: number }>()
      )
    ),
  ]);

  return c.json({
    ok: true,
    user,
    stats: {
      totalTransactions: txCounts.reduce((s, r) => s + (r?.cnt ?? 0), 0),
      totalLabels: lblCounts.reduce((s, r) => s + (r?.cnt ?? 0), 0),
    },
  });
});

app.post('/api/profile/password', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as { oldPassword?: string; newPassword?: string };
  if (!body.oldPassword || !body.newPassword || !isStrongPassword(body.newPassword)) {
    return c.json({ error: 'Sandi baru minimal 8 karakter serta wajib mengandung kombinasi huruf dan angka.' }, 400);
  }

  const row = await c.env.ALPA1.prepare('SELECT password_hash, token_version FROM users WHERE nik = ?')
    .bind(user.nik)
    .first<{ password_hash: string; token_version?: number }>();
  if (!row) return c.json({ error: 'User tidak ditemukan.' }, 404);

  const verified = await verifyPassword(body.oldPassword, row.password_hash);
  if (!verified.ok) {
    return c.json({ error: 'Kata sandi lama tidak sesuai.' }, 403);
  }

  const newHash = await hashPassword(body.newPassword);
  const nextVer = (row.token_version ?? 1) + 1;
  await c.env.ALPA1.prepare(
    'UPDATE users SET password_hash = ?, token_version = ?, must_change_password = 0 WHERE nik = ?'
  )
    .bind(newHash, nextVer, user.nik)
    .run();

  // Terbitkan cookie/token baru untuk sesi aktif ini sementara sesi lama di perangkat lain otomatis hangus
  const freshToken = await createSessionToken(
    { nik: user.nik, name: user.name, role: user.role, ver: nextVer },
    c.env.SESSION_SECRET,
    isLocalDevUrl(c.req.url)
  );
  c.header('Set-Cookie', buildSessionCookie(freshToken, c.req.url));
  return c.json({ ok: true, token: freshToken });
});

app.put('/api/profile/email', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);

  const body = (await c.req.json().catch(() => ({}))) as { email?: string };
  const rawEmail = (body.email ?? '').trim();
  const email = rawEmail ? normalizeEmailInput(rawEmail) : null;
  if (rawEmail && !email) {
    return c.json({ error: 'Format alamat email tidak valid.' }, 400);
  }

  if (email) {
    const dup = await c.env.ALPA1.prepare('SELECT nik FROM users WHERE LOWER(email) = ? AND nik != ? AND is_active = 1')
      .bind(email, user.nik)
      .first();
    if (dup) {
      return c.json({ error: 'Email tersebut sudah dipakai akun lain.' }, 409);
    }
  }

  await c.env.ALPA1.prepare('UPDATE users SET email = ? WHERE nik = ?').bind(email, user.nik).run();
  return c.json({ ok: true, email });
});

// ================= NOMOR BONAN OTOMATIS =================
app.get('/api/bonan/next-number', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Akses ditolak.' }, 401);
  if (user.page_permissions.transactions !== 'full') return c.json({ error: 'Akses Transaksi Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);
  const nextNo = await computeNextBonanNumber(c.env);
  return c.json({ ok: true, noBonan: nextNo });
});

// ================= TRANSAKSI MULTI-ITEM (ALUR ATOMIK a-b-c LINTAS DB) =================
app.post('/api/transactions/in', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Mode Guest tidak dapat melakukan transaksi.' }, 401);
  if (user.page_permissions.transactions !== 'full') return c.json({ error: 'Akses Transaksi Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);

  const body = (await c.req.json().catch(() => ({}))) as {
    clientTxGroupId?: string;
    clientCreatedAt?: string;
    notes?: string;
    items?: TxBatchLineInput[];
  };

  if (!Array.isArray(body.items) || body.items.length === 0) {
    return c.json({ error: 'Minimal 1 item material wajib diisi.' }, 400);
  }

  const db = c.env.ALPA1;
  const [activeTxDbKey, lookups] = await Promise.all([
    getActiveDbKey(c.env, 'transaksi'),
    getLookupMaps(db),
  ]);
  const parsedClientTs = body.clientCreatedAt ? Date.parse(body.clientCreatedAt) : NaN;
  const now = Number.isFinite(parsedClientTs) ? new Date(parsedClientTs).toISOString() : new Date().toISOString();
  const alpa1Stmts: D1PreparedStatement[] = [];
  const queueIds: string[] = [];
  const createdIds: string[] = [];

  const stockDeltaMap = new Map<string, { existingId?: string; currentQty: number }>();

  for (let i = 0; i < body.items.length; i += 1) {
    const line = body.items[i];
    const qty = Number(line.qty);
    if (!line.materialId || !line.rackId || !line.storlocId || !(line.plantCode ?? '').trim() || !Number.isInteger(qty) || qty < 0) {
      return c.json({ error: `Baris #${i + 1}: Barang, Rak, StorLoc, Plant, dan Qty (>= 0) wajib lengkap.` }, 400);
    }

    const mat = await db.prepare('SELECT id, code, name, unit, plant_code FROM materials WHERE id = ? AND is_active = 1').bind(line.materialId).first<MaterialRow>();
    if (!mat) return c.json({ error: `Baris #${i + 1}: Barang tidak ditemukan.` }, 404);

    const plantCode = (line.plantCode || mat.plant_code || '').trim().toUpperCase();
    const key = `${line.materialId}::${line.storlocId}::${line.rackId}::${plantCode}`;
    let tracked = stockDeltaMap.get(key);
    if (!tracked) {
      const existing = await db
        .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
        .bind(line.materialId, line.storlocId, line.rackId, plantCode)
        .first<{ id: string; qty: number }>();
      tracked = { existingId: existing?.id, currentQty: existing?.qty ?? 0 };
      stockDeltaMap.set(key, tracked);
    }

    const before = tracked.currentQty;
    const after = before + qty;
    tracked.currentQty = after;

    const txId = `tx-${crypto.randomUUID()}`;
    const txCode = body.clientTxGroupId ? `${body.clientTxGroupId}-${i}` : `in-${crypto.randomUUID()}`;
    createdIds.push(txId);

    // (a) Ubah saldo di ALPA1
    if (tracked.existingId) {
      alpa1Stmts.push(db.prepare('UPDATE stocks SET qty = qty + ?, updated_at = ? WHERE id = ?').bind(qty, now, tracked.existingId));
    } else {
      const newStkId = `stk-${crypto.randomUUID()}`;
      tracked.existingId = newStkId;
      alpa1Stmts.push(
        db
          .prepare('INSERT INTO stocks (id, material_id, storloc_id, rack_id, plant_code, qty, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(newStkId, line.materialId, line.storlocId, line.rackId, plantCode, qty, now)
      );
    }

    const sl = lookups.storlocById.get(line.storlocId);
    const rk = lookups.rackById.get(line.rackId);

    // (a) Tulis antrean pencatatan dengan kode unik (dalam batch atomik yang sama di ALPA1)
    const qTx = buildQueueInsertStmt(db, {
      txCode,
      targetGroup: 'transaksi',
      targetDb: activeTxDbKey,
      eventType: 'STOCK_TX',
      now,
      payload: {
        id: txId,
        client_tx_id: txCode,
        tx_type: 'IN',
        material_id: line.materialId,
        material_code: mat.code,
        material_name: mat.name,
        material_unit: mat.unit,
        to_storloc_id: line.storlocId,
        to_storloc_code: sl?.code ?? '',
        to_storloc_name: sl?.name ?? '',
        to_rack_id: line.rackId,
        to_rack_code: rk?.code ?? '',
        plant_code: plantCode,
        qty,
        stock_before: before,
        stock_after: after,
        reason: (body.notes ?? '').trim(),
        operator_nik: user.nik,
        operator_name: user.name,
        supervisor_verified: 0,
        created_at: now,
      },
    });
    const qAud = buildQueueInsertStmt(db, {
      txCode: `aud-${txCode}`,
      targetGroup: 'transaksi',
      targetDb: activeTxDbKey,
      eventType: 'AUDIT_LOG',
      now,
      payload: {
        id: `aud-${crypto.randomUUID()}`,
        actor_nik: user.nik,
        actor_name: user.name,
        action: 'TRANSAKSI_IN',
        entity: 'stocks',
        entity_id: txId,
        summary: `Tambah ${qty} ${mat.unit} ${mat.code}${body.notes ? ` (${body.notes.trim()})` : ''}`,
        created_at: now,
      },
    });
    alpa1Stmts.push(qTx.stmt, qAud.stmt);
    queueIds.push(qTx.id, qAud.id);
  }

  // (a) Komit atomik di ALPA1
  await db.batch(alpa1Stmts);
  // (b) Tulis riwayat ke DB transaksi aktif + (c) Tandai antrean selesai
  const queueRes = await completeQueueByIds(c.env, queueIds);
  return c.json({ ok: true, txIds: createdIds, pendingQueue: queueRes.failed }, 201);
});

app.post('/api/transactions/bonan', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Mode Guest tidak dapat membuat Bonan.' }, 401);
  if (user.page_permissions.transactions !== 'full') return c.json({ error: 'Akses Transaksi Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);

  const body = (await c.req.json().catch(() => ({}))) as {
    clientCreatedAt?: string;
    noMesin?: string;
    noSpk?: string;
    departmentId?: string;
    departmentName?: string;
    receiverName?: string;
    picName?: string;
    reason?: string;
    items?: TxBatchLineInput[];
  };

  const receiverName = (body.receiverName ?? '').trim();
  const picName = (body.picName ?? '').trim();
  const noMesin = (body.noMesin ?? '').trim();
  const noSpk = (body.noSpk ?? '').trim();
  const reason = (body.reason ?? '').trim();
  const departmentId = (body.departmentId ?? '').trim() || null;

  if (!noMesin || !departmentId || !receiverName || !picName || !reason) {
    return c.json({ error: 'No Mesin, Departement, Penerima, Penanggung Jawab, dan Alasan Pengambilan wajib diisi (hanya No SPK yang opsional).' }, 400);
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return c.json({ error: 'Minimal 1 material pada Bonan wajib diisi.' }, 400);
  }

  const db = c.env.ALPA1;
  let departmentName = (body.departmentName ?? '').trim();
  if (departmentId) {
    const dep = await db.prepare('SELECT name FROM departments WHERE id = ? AND is_active = 1').bind(departmentId).first<{ name: string }>();
    if (dep) departmentName = dep.name;
  }

  const [noBonan, activeTxDbKey, activeHandoverDbKey, lookups] = await Promise.all([
    computeNextBonanNumber(c.env),
    getActiveDbKey(c.env, 'transaksi'),
    getActiveDbKey(c.env, 'penyerahan'),
    getLookupMaps(db),
  ]);

  const parsedClientTs = body.clientCreatedAt ? Date.parse(body.clientCreatedAt) : NaN;
  const now = Number.isFinite(parsedClientTs) ? new Date(parsedClientTs).toISOString() : new Date().toISOString();
  const alpa1Stmts: D1PreparedStatement[] = [];
  const queueIds: string[] = [];
  const bonanItemsPayload: Record<string, unknown>[] = [];
  const stockCheckMap = new Map<string, { id: string; available: number }>();

  for (let i = 0; i < body.items.length; i += 1) {
    const line = body.items[i];
    const qty = Number(line.qty);
    if (!line.materialId || !line.rackId || !line.storlocId || !(line.plantCode ?? '').trim() || !Number.isInteger(qty) || qty <= 0) {
      return c.json({ error: `Baris #${i + 1}: Rak asal, Barang, StorLoc, Plant, dan Qty (> 0) wajib diisi.` }, 400);
    }

    const mat = await db.prepare('SELECT id, code, name, unit, plant_code FROM materials WHERE id = ? AND is_active = 1').bind(line.materialId).first<MaterialRow>();
    if (!mat) return c.json({ error: `Baris #${i + 1}: Barang tidak ditemukan.` }, 404);

    const plantCode = (line.plantCode || mat.plant_code || '').trim().toUpperCase();
    const key = `${line.materialId}::${line.storlocId}::${line.rackId}::${plantCode}`;
    let tracked = stockCheckMap.get(key);
    if (!tracked) {
      const existing = await db
        .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
        .bind(line.materialId, line.storlocId, line.rackId, plantCode)
        .first<{ id: string; qty: number }>();
      if (!existing) {
        return c.json({ error: `Baris #${i + 1}: Stok ${mat.code} di rak/plant yang dipilih kosong (0).` }, 400);
      }
      tracked = { id: existing.id, available: existing.qty };
      stockCheckMap.set(key, tracked);
    }

    if (tracked.available < qty) {
      return c.json(
        { error: `Baris #${i + 1}: Stok ${mat.code} hanya ${tracked.available} ${mat.unit}. Stok tidak boleh minus.` },
        400
      );
    }

    const before = tracked.available;
    const after = before - qty;
    tracked.available = after;

    const txId = `tx-${crypto.randomUUID()}`;
    const bonanItemId = `bi-${crypto.randomUUID()}`;
    const txCode = `bonan-${noBonan}-${i}-${crypto.randomUUID().slice(0, 6)}`;
    const sl = lookups.storlocById.get(line.storlocId);
    const rk = lookups.rackById.get(line.rackId);

    // (a) Kurangi saldo di ALPA1 (guard qty >= ?)
    alpa1Stmts.push(
      db.prepare('UPDATE stocks SET qty = qty - ?, updated_at = ? WHERE id = ? AND qty >= ?').bind(qty, now, tracked.id, qty)
    );

    bonanItemsPayload.push({
      id: bonanItemId,
      tx_code: `bi-${txCode}`,
      material_id: line.materialId,
      material_code: mat.code,
      material_name: mat.name,
      material_unit: mat.unit,
      rack_id: line.rackId,
      rack_code: rk?.code ?? '',
      storloc_id: line.storlocId,
      storloc_code: sl?.code ?? '',
      storloc_name: sl?.name ?? '',
      plant_code: plantCode,
      qty_out: qty,
      qty_returned: 0,
    });

    const qTx = buildQueueInsertStmt(db, {
      txCode,
      targetGroup: 'transaksi',
      targetDb: activeTxDbKey,
      eventType: 'STOCK_TX',
      now,
      payload: {
        id: txId,
        client_tx_id: txCode,
        tx_type: 'OUT',
        material_id: line.materialId,
        material_code: mat.code,
        material_name: mat.name,
        material_unit: mat.unit,
        from_storloc_id: line.storlocId,
        from_storloc_code: sl?.code ?? '',
        from_storloc_name: sl?.name ?? '',
        from_rack_id: line.rackId,
        from_rack_code: rk?.code ?? '',
        plant_code: plantCode,
        qty,
        stock_before: before,
        stock_after: after,
        reason,
        no_bonan: noBonan,
        no_mesin: noMesin,
        no_spk: noSpk,
        department_name: departmentName,
        receiver_name: receiverName,
        pic_name: picName,
        operator_nik: user.nik,
        operator_name: user.name,
        supervisor_verified: 0,
        created_at: now,
      },
    });
    alpa1Stmts.push(qTx.stmt);
    queueIds.push(qTx.id);
  }

  // Antrean Penyerahan (ALPA8-10) & Audit Trail (ALPA5-7) dalam batch atomik ALPA1
  const qBonan = buildQueueInsertStmt(db, {
    txCode: `hdr-${noBonan}-${crypto.randomUUID().slice(0, 6)}`,
    targetGroup: 'penyerahan',
    targetDb: activeHandoverDbKey,
    eventType: 'BONAN_CREATE',
    now,
    payload: {
      header: {
        no_bonan: noBonan,
        no_mesin: noMesin,
        no_spk: noSpk,
        department_id: departmentId,
        department_name: departmentName,
        receiver_name: receiverName,
        pic_name: picName,
        reason,
        operator_nik: user.nik,
        operator_name: user.name,
        created_at: now,
      },
      items: bonanItemsPayload,
    },
  });

  const qAud = buildQueueInsertStmt(db, {
    txCode: `aud-bonan-${noBonan}-${crypto.randomUUID().slice(0, 6)}`,
    targetGroup: 'transaksi',
    targetDb: activeTxDbKey,
    eventType: 'AUDIT_LOG',
    now,
    payload: {
      id: `aud-${crypto.randomUUID()}`,
      actor_nik: user.nik,
      actor_name: user.name,
      action: 'BONAN_OUT',
      entity: 'bonan_headers',
      entity_id: noBonan,
      summary: `Bonan ${noBonan} (${body.items.length} material) Penerima: ${receiverName}, PJ: ${picName}`,
      created_at: now,
    },
  });

  alpa1Stmts.push(qBonan.stmt, qAud.stmt);
  queueIds.push(qBonan.id, qAud.id);

  await db.batch(alpa1Stmts);
  const queueRes = await completeQueueByIds(c.env, queueIds);
  return c.json({ ok: true, noBonan, pendingQueue: queueRes.failed }, 201);
});

app.put('/api/transactions/bonan/:noBonan', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Mode Guest tidak dapat mengedit Bonan.' }, 401);
  if (user.page_permissions.transactions !== 'full') {
    return c.json({ error: 'Akses Transaksi Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);
  }

  const noBonan = decodeURIComponent(c.req.param('noBonan') ?? '').trim();
  if (!noBonan) return c.json({ error: 'Nomor Bonan wajib diisi.' }, 400);

  const body = (await c.req.json().catch(() => ({}))) as {
    noMesin?: string;
    noSpk?: string;
    departmentId?: string;
    departmentName?: string;
    receiverName?: string;
    picName?: string;
    reason?: string;
    items?: (TxBatchLineInput & { bonanItemId?: string })[];
  };

  const receiverName = (body.receiverName ?? '').trim();
  const picName = (body.picName ?? '').trim();
  const noMesin = (body.noMesin ?? '').trim();
  const noSpk = (body.noSpk ?? '').trim();
  const reason = (body.reason ?? '').trim();
  const departmentId = (body.departmentId ?? '').trim() || null;

  if (!noMesin || !departmentId || !receiverName || !picName || !reason) {
    return c.json({ error: 'No Mesin, Departement, Penerima, Penanggung Jawab, dan Alasan Pengambilan wajib diisi (hanya No SPK yang opsional).' }, 400);
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return c.json({ error: 'Minimal 1 material pada Bonan wajib diisi.' }, 400);
  }

  const db = c.env.ALPA1;
  let departmentName = (body.departmentName ?? '').trim();
  if (departmentId) {
    const dep = await db.prepare('SELECT name FROM departments WHERE id = ? AND is_active = 1').bind(departmentId).first<{ name: string }>();
    if (dep) departmentName = dep.name;
  }

  const [handoverDbKeys, txDbKeys, activeTxDbKey, lookups] = await Promise.all([
    getGroupReadDbKeys(c.env, 'penyerahan'),
    getGroupReadDbKeys(c.env, 'transaksi'),
    getActiveDbKey(c.env, 'transaksi'),
    getLookupMaps(db),
  ]);

  // Temukan header & item Bonan eksisting di DB penyerahan
  const matchedHandoverDbKeys: DbKey[] = [];
  let existingHeader: Omit<BonanHeader, 'items'> | null = null;
  let existingItems: BonanItem[] = [];

  for (const dbKey of handoverDbKeys) {
    const hDb = getDbByKey(c.env, dbKey);
    const hdr = await hDb
      .prepare('SELECT * FROM bonan_headers WHERE no_bonan = ?')
      .bind(noBonan)
      .first<Omit<BonanHeader, 'items'>>();
    if (hdr) {
      matchedHandoverDbKeys.push(dbKey);
      if (!existingHeader) {
        existingHeader = hdr;
        const itemsRes = await hDb
          .prepare('SELECT * FROM bonan_items WHERE no_bonan = ?')
          .bind(noBonan)
          .all<BonanItem>();
        existingItems = itemsRes.results ?? [];
      }
    }
  }

  if (!existingHeader) {
    return c.json({ error: `Bonan ${noBonan} tidak ditemukan.` }, 404);
  }

  const existingById = new Map<string, BonanItem>();
  for (const it of existingItems) existingById.set(it.id, it);

  // Validasi setiap baris baru & siapkan metadata material
  type NormalizedEditLine = {
    bonanItemId: string;
    isExisting: boolean;
    materialId: string;
    material: MaterialRow;
    rackId: string;
    storlocId: string;
    plantCode: string;
    qty: number;
    qtyReturned: number;
    handoverStatus: string;
    handoverDate: string | null;
  };

  const normalizedLines: NormalizedEditLine[] = [];
  const keptExistingIds = new Set<string>();

  for (let i = 0; i < body.items.length; i += 1) {
    const line = body.items[i];
    const qty = Number(line.qty);
    if (!line.materialId || !line.rackId || !line.storlocId || !(line.plantCode ?? '').trim() || !Number.isInteger(qty) || qty <= 0) {
      return c.json({ error: `Baris #${i + 1}: Rak asal, Barang, StorLoc, Plant, dan Qty (> 0) wajib diisi.` }, 400);
    }

    const mat = await db
      .prepare('SELECT id, code, name, unit, plant_code FROM materials WHERE id = ? AND is_active = 1')
      .bind(line.materialId)
      .first<MaterialRow>();
    if (!mat) return c.json({ error: `Baris #${i + 1}: Barang tidak ditemukan.` }, 404);

    const plantCode = (line.plantCode || mat.plant_code || '').trim().toUpperCase();
    const existingItem = line.bonanItemId ? existingById.get(line.bonanItemId) : undefined;

    if (existingItem) {
      keptExistingIds.add(existingItem.id);
      if (existingItem.qty_returned > 0) {
        if (
          existingItem.material_id !== line.materialId ||
          existingItem.rack_id !== line.rackId ||
          existingItem.storloc_id !== line.storlocId ||
          (existingItem.plant_code || '').toUpperCase() !== plantCode
        ) {
          return c.json(
            { error: `Baris #${i + 1} (${mat.code}): Material/rak yang sudah pernah diretur tidak dapat diubah jenis atau lokasinya.` },
            400
          );
        }
        if (qty < existingItem.qty_returned) {
          return c.json(
            { error: `Baris #${i + 1} (${mat.code}): Qty tidak boleh kurang dari jumlah yang sudah diretur (${existingItem.qty_returned}).` },
            400
          );
        }
      }
      normalizedLines.push({
        bonanItemId: existingItem.id,
        isExisting: true,
        materialId: line.materialId,
        material: mat,
        rackId: line.rackId,
        storlocId: line.storlocId,
        plantCode,
        qty,
        qtyReturned: existingItem.qty_returned ?? 0,
        handoverStatus: existingItem.handover_status ?? 'BELUM CLOSE',
        handoverDate: existingItem.handover_date ?? null,
      });
    } else {
      normalizedLines.push({
        bonanItemId: `bi-${crypto.randomUUID()}`,
        isExisting: false,
        materialId: line.materialId,
        material: mat,
        rackId: line.rackId,
        storlocId: line.storlocId,
        plantCode,
        qty,
        qtyReturned: 0,
        handoverStatus: 'BELUM CLOSE',
        handoverDate: null,
      });
    }
  }

  // Pastikan item yang sudah pernah diretur tidak dihapus
  for (const oldItem of existingItems) {
    if ((oldItem.qty_returned ?? 0) > 0 && !keptExistingIds.has(oldItem.id)) {
      return c.json({ error: 'Material yang sudah pernah diretur tidak dapat dihapus dari Bonan.' }, 400);
    }
  }

  // Hitung selisih stok bersih per (material_id, storloc_id, rack_id, plant_code)
  const stockKeyOf = (mId: string, slId: string, rId: string, plant: string) =>
    `${mId}::${slId}::${rId}::${plant.trim().toUpperCase()}`;

  const oldQtyByKey = new Map<string, { materialId: string; storlocId: string; rackId: string; plantCode: string; qty: number }>();
  for (const it of existingItems) {
    const p = (it.plant_code || '').trim().toUpperCase();
    const k = stockKeyOf(it.material_id, it.storloc_id, it.rack_id, p);
    const prev = oldQtyByKey.get(k);
    if (prev) prev.qty += it.qty_out;
    else oldQtyByKey.set(k, { materialId: it.material_id, storlocId: it.storloc_id, rackId: it.rack_id, plantCode: p, qty: it.qty_out });
  }

  const newQtyByKey = new Map<string, { materialId: string; storlocId: string; rackId: string; plantCode: string; qty: number; mat: MaterialRow }>();
  for (const ln of normalizedLines) {
    const k = stockKeyOf(ln.materialId, ln.storlocId, ln.rackId, ln.plantCode);
    const prev = newQtyByKey.get(k);
    if (prev) prev.qty += ln.qty;
    else newQtyByKey.set(k, { materialId: ln.materialId, storlocId: ln.storlocId, rackId: ln.rackId, plantCode: ln.plantCode, qty: ln.qty, mat: ln.material });
  }

  const allKeys = new Set<string>([...oldQtyByKey.keys(), ...newQtyByKey.keys()]);
  const now = new Date().toISOString();
  const alpa1Stmts: D1PreparedStatement[] = [];
  const stockAfterByKey = new Map<string, number>();

  for (const k of allKeys) {
    const oldEntry = oldQtyByKey.get(k);
    const newEntry = newQtyByKey.get(k);
    const ref = newEntry ?? oldEntry!;
    const delta = (newEntry?.qty ?? 0) - (oldEntry?.qty ?? 0);

    const existingStock = await db
      .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
      .bind(ref.materialId, ref.storlocId, ref.rackId, ref.plantCode)
      .first<{ id: string; qty: number }>();

    const currentQty = existingStock?.qty ?? 0;
    if (delta > 0) {
      if (!existingStock || currentQty < delta) {
        const label = newEntry?.mat ? `${newEntry.mat.code} (${newEntry.mat.unit})` : ref.materialId;
        return c.json(
          { error: `Stok ${label} hanya ${currentQty}. Tidak mencukupi untuk penambahan ${delta}.` },
          400
        );
      }
      alpa1Stmts.push(
        db.prepare('UPDATE stocks SET qty = qty - ?, updated_at = ? WHERE id = ? AND qty >= ?').bind(delta, now, existingStock.id, delta)
      );
      stockAfterByKey.set(k, currentQty - delta);
    } else if (delta < 0) {
      const addBack = -delta;
      if (existingStock) {
        alpa1Stmts.push(
          db.prepare('UPDATE stocks SET qty = qty + ?, updated_at = ? WHERE id = ?').bind(addBack, now, existingStock.id)
        );
      } else {
        alpa1Stmts.push(
          db
            .prepare('INSERT INTO stocks (id, material_id, storloc_id, rack_id, plant_code, qty, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
            .bind(`stk-${crypto.randomUUID()}`, ref.materialId, ref.storlocId, ref.rackId, ref.plantCode, addBack, now)
        );
      }
      stockAfterByKey.set(k, currentQty + addBack);
    } else {
      stockAfterByKey.set(k, currentQty);
    }
  }

  const qAud = buildQueueInsertStmt(db, {
    txCode: `aud-bonan-edit-${noBonan}-${crypto.randomUUID().slice(0, 6)}`,
    targetGroup: 'transaksi',
    targetDb: activeTxDbKey,
    eventType: 'AUDIT_LOG',
    now,
    payload: {
      id: `aud-${crypto.randomUUID()}`,
      actor_nik: user.nik,
      actor_name: user.name,
      action: 'BONAN_EDIT',
      entity: 'bonan_headers',
      entity_id: noBonan,
      summary: `Edit Bonan ${noBonan} (${normalizedLines.length} material) Penerima: ${receiverName}, PJ: ${picName}`,
      created_at: now,
    },
  });
  alpa1Stmts.push(qAud.stmt);

  // (1) Terapkan perubahan stok + audit queue secara atomik di ALPA1
  await db.batch(alpa1Stmts);

  // (2) Perbarui bonan_headers & bonan_items di semua DB penyerahan yang menyimpan Bonan ini
  const removedItemIds = existingItems.filter((it) => !keptExistingIds.has(it.id)).map((it) => it.id);
  for (const hDbKey of matchedHandoverDbKeys) {
    const hDb = getDbByKey(c.env, hDbKey);
    const hStmts: D1PreparedStatement[] = [
      hDb
        .prepare(
          `UPDATE bonan_headers
           SET no_mesin = ?, no_spk = ?, department_id = ?, department_name = ?,
               receiver_name = ?, pic_name = ?, reason = ?
           WHERE no_bonan = ?`
        )
        .bind(noMesin, noSpk, departmentId, departmentName, receiverName, picName, reason, noBonan),
    ];

    for (const rmId of removedItemIds) {
      hStmts.push(hDb.prepare('DELETE FROM bonan_items WHERE id = ? AND no_bonan = ?').bind(rmId, noBonan));
    }

    for (let i = 0; i < normalizedLines.length; i += 1) {
      const ln = normalizedLines[i];
      const sl = lookups.storlocById.get(ln.storlocId);
      const rk = lookups.rackById.get(ln.rackId);
      if (ln.isExisting) {
        hStmts.push(
          hDb
            .prepare(
              `UPDATE bonan_items
               SET material_id = ?, material_code = ?, material_name = ?, material_unit = ?,
                   rack_id = ?, rack_code = ?, storloc_id = ?, storloc_code = ?, storloc_name = ?,
                   plant_code = ?, qty_out = ?
               WHERE id = ? AND no_bonan = ?`
            )
            .bind(
              ln.materialId,
              ln.material.code,
              ln.material.name,
              ln.material.unit,
              ln.rackId,
              rk?.code ?? '',
              ln.storlocId,
              sl?.code ?? '',
              sl?.name ?? '',
              ln.plantCode,
              ln.qty,
              ln.bonanItemId,
              noBonan
            )
        );
      } else {
        hStmts.push(
          hDb
            .prepare(
              `INSERT INTO bonan_items (
                id, tx_code, no_bonan, material_id, material_code, material_name, material_unit,
                rack_id, rack_code, storloc_id, storloc_code, storloc_name, plant_code,
                qty_out, qty_returned, handover_status, handover_date, created_at
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              ln.bonanItemId,
              `bi-edit-${noBonan}-${i}-${crypto.randomUUID().slice(0, 6)}`,
              noBonan,
              ln.materialId,
              ln.material.code,
              ln.material.name,
              ln.material.unit,
              ln.rackId,
              rk?.code ?? '',
              ln.storlocId,
              sl?.code ?? '',
              sl?.name ?? '',
              ln.plantCode,
              ln.qty,
              0,
              'BELUM CLOSE',
              null,
              existingHeader.created_at || now
            )
        );
      }
    }

    await hDb.batch(hStmts);
  }

  // (3) Sinkronkan baris OUT di stock_transactions pada DB transaksi tempat Bonan ini tercatat
  const matchedTxDbKeys: DbKey[] = [];
  for (const tDbKey of txDbKeys) {
    const tDb = getDbByKey(c.env, tDbKey);
    const found = await tDb
      .prepare("SELECT id FROM stock_transactions WHERE no_bonan = ? AND tx_type = 'OUT' AND is_undone = 0 LIMIT 1")
      .bind(noBonan)
      .first<{ id: string }>();
    if (found) matchedTxDbKeys.push(tDbKey);
  }
  const targetTxDbKeys: DbKey[] = matchedTxDbKeys.length > 0 ? matchedTxDbKeys : [activeTxDbKey];

  for (const tDbKey of targetTxDbKeys) {
    const tDb = getDbByKey(c.env, tDbKey);
    const tStmts: D1PreparedStatement[] = [
      tDb.prepare("DELETE FROM stock_transactions WHERE no_bonan = ? AND tx_type = 'OUT' AND is_undone = 0").bind(noBonan),
    ];

    for (let i = 0; i < normalizedLines.length; i += 1) {
      const ln = normalizedLines[i];
      const sl = lookups.storlocById.get(ln.storlocId);
      const rk = lookups.rackById.get(ln.rackId);
      const k = stockKeyOf(ln.materialId, ln.storlocId, ln.rackId, ln.plantCode);
      const afterQty = stockAfterByKey.get(k) ?? 0;
      const beforeQty = afterQty + ln.qty;
      const txId = `tx-${crypto.randomUUID()}`;
      const txCode = `bonan-edit-${noBonan}-${i}-${crypto.randomUUID().slice(0, 6)}`;

      tStmts.push(
        tDb
          .prepare(
            `INSERT INTO stock_transactions (
              id, tx_code, client_tx_id, tx_type,
              material_id, material_code, material_name, material_unit,
              from_storloc_id, from_storloc_code, from_storloc_name,
              from_rack_id, from_rack_code,
              to_storloc_id, to_storloc_code, to_storloc_name,
              to_rack_id, to_rack_code,
              plant_code, qty, stock_before, stock_after, reason,
              no_bonan, no_mesin, no_spk, department_name, receiver_name, pic_name,
              operator_nik, operator_name, supervisor_verified, ref_tx_id, is_undone, created_at
            ) VALUES (?, ?, ?, 'OUT', ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, 0, ?)`
          )
          .bind(
            txId,
            txCode,
            txCode,
            ln.materialId,
            ln.material.code,
            ln.material.name,
            ln.material.unit,
            ln.storlocId,
            sl?.code ?? '',
            sl?.name ?? '',
            ln.rackId,
            rk?.code ?? '',
            ln.plantCode,
            ln.qty,
            beforeQty,
            afterQty,
            reason,
            noBonan,
            noMesin,
            noSpk,
            departmentName,
            receiverName,
            picName,
            user.nik,
            user.name,
            existingHeader.created_at || now
          )
      );
    }

    await tDb.batch(tStmts);
  }

  await completeQueueByIds(c.env, [qAud.id]);
  return c.json({ ok: true, noBonan });
});

app.post('/api/transactions/mutation', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Mode Guest tidak dapat melakukan mutasi.' }, 401);
  if (user.page_permissions.transactions !== 'full') return c.json({ error: 'Akses Transaksi Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);

  const body = (await c.req.json().catch(() => ({}))) as {
    materialId?: string;
    fromRackId?: string;
    fromStorlocId?: string;
    toRackId?: string;
    toStorlocId?: string;
    plantCode?: string;
    qty?: number;
    reason?: string;
  };

  const qty = Number(body.qty);
  const reason = (body.reason ?? '').trim();
  if (!body.materialId || !body.fromRackId || !body.fromStorlocId || !body.toRackId || !body.toStorlocId || !(body.plantCode ?? '').trim()) {
    return c.json({ error: 'Barang, StorLoc, Plant, rak asal, dan rak tujuan wajib dipilih.' }, 400);
  }
  if (body.fromRackId === body.toRackId && body.fromStorlocId === body.toStorlocId) {
    return c.json({ error: 'Rak asal dan rak tujuan mutasi tidak boleh sama.' }, 400);
  }
  if (!Number.isInteger(qty) || qty <= 0) {
    return c.json({ error: 'Jumlah mutasi harus lebih dari 0.' }, 400);
  }
  if (!reason) {
    return c.json({ error: 'Alasan mutasi wajib diisi.' }, 400);
  }

  const db = c.env.ALPA1;
  const [mat, activeTxDbKey, lookups] = await Promise.all([
    db.prepare('SELECT id, code, name, unit, plant_code FROM materials WHERE id = ? AND is_active = 1').bind(body.materialId).first<MaterialRow>(),
    getActiveDbKey(c.env, 'transaksi'),
    getLookupMaps(db),
  ]);
  if (!mat) return c.json({ error: 'Barang tidak ditemukan.' }, 404);

  const plantCode = (body.plantCode || mat.plant_code || '').trim().toUpperCase();
  const [fromStk, toStk] = await Promise.all([
    db
      .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
      .bind(body.materialId, body.fromStorlocId, body.fromRackId, plantCode)
      .first<{ id: string; qty: number }>(),
    db
      .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
      .bind(body.materialId, body.toStorlocId, body.toRackId, plantCode)
      .first<{ id: string; qty: number }>(),
  ]);

  if (!fromStk || fromStk.qty < qty) {
    return c.json({ error: `Stok rak asal tidak mencukupi (tersedia ${fromStk?.qty ?? 0} ${mat.unit}).` }, 400);
  }

  const now = new Date().toISOString();
  const txId = `tx-${crypto.randomUUID()}`;
  const txCode = `mut-${crypto.randomUUID()}`;
  const fromSl = lookups.storlocById.get(body.fromStorlocId);
  const toSl = lookups.storlocById.get(body.toStorlocId);
  const fromRk = lookups.rackById.get(body.fromRackId);
  const toRk = lookups.rackById.get(body.toRackId);

  const alpa1Stmts: D1PreparedStatement[] = [
    db.prepare('UPDATE stocks SET qty = qty - ?, updated_at = ? WHERE id = ? AND qty >= ?').bind(qty, now, fromStk.id, qty),
  ];

  if (toStk) {
    alpa1Stmts.push(db.prepare('UPDATE stocks SET qty = qty + ?, updated_at = ? WHERE id = ?').bind(qty, now, toStk.id));
  } else {
    alpa1Stmts.push(
      db
        .prepare('INSERT INTO stocks (id, material_id, storloc_id, rack_id, plant_code, qty, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(`stk-${crypto.randomUUID()}`, body.materialId, body.toStorlocId, body.toRackId, plantCode, qty, now)
    );
  }

  const qTx = buildQueueInsertStmt(db, {
    txCode,
    targetGroup: 'transaksi',
    targetDb: activeTxDbKey,
    eventType: 'STOCK_TX',
    now,
    payload: {
      id: txId,
      client_tx_id: txCode,
      tx_type: 'MUTATION',
      material_id: body.materialId,
      material_code: mat.code,
      material_name: mat.name,
      material_unit: mat.unit,
      from_storloc_id: body.fromStorlocId,
      from_storloc_code: fromSl?.code ?? '',
      from_storloc_name: fromSl?.name ?? '',
      from_rack_id: body.fromRackId,
      from_rack_code: fromRk?.code ?? '',
      to_storloc_id: body.toStorlocId,
      to_storloc_code: toSl?.code ?? '',
      to_storloc_name: toSl?.name ?? '',
      to_rack_id: body.toRackId,
      to_rack_code: toRk?.code ?? '',
      plant_code: plantCode,
      qty,
      stock_before: fromStk.qty,
      stock_after: fromStk.qty - qty,
      reason,
      operator_nik: user.nik,
      operator_name: user.name,
      supervisor_verified: 0,
      created_at: now,
    },
  });

  const qAud = buildQueueInsertStmt(db, {
    txCode: `aud-${txCode}`,
    targetGroup: 'transaksi',
    targetDb: activeTxDbKey,
    eventType: 'AUDIT_LOG',
    now,
    payload: {
      id: `aud-${crypto.randomUUID()}`,
      actor_nik: user.nik,
      actor_name: user.name,
      action: 'TRANSAKSI_MUTATION',
      entity: 'stocks',
      entity_id: txId,
      summary: `Mutasi ${qty} ${mat.unit} ${mat.code} (${reason})`,
      created_at: now,
    },
  });

  alpa1Stmts.push(qTx.stmt, qAud.stmt);
  await db.batch(alpa1Stmts);
  const queueRes = await completeQueueByIds(c.env, [qTx.id, qAud.id]);
  return c.json({ ok: true, txId, pendingQueue: queueRes.failed }, 201);
});

app.post('/api/transactions/return', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Mode Guest tidak dapat melakukan Return.' }, 401);
  if (user.page_permissions.transactions !== 'full') return c.json({ error: 'Akses Transaksi Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);

  const body = (await c.req.json().catch(() => ({}))) as {
    noBonan?: string;
    reason?: string;
    items?: TxBatchLineInput[];
  };

  const noBonan = (body.noBonan ?? '').trim();
  const reason = (body.reason ?? '').trim();
  if (!noBonan) return c.json({ error: 'No Bonan wajib dipilih.' }, 400);
  if (!reason) return c.json({ error: 'Alasan pengembalian wajib diisi.' }, 400);
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return c.json({ error: 'Minimal 1 material yang dikembalikan wajib diisi.' }, 400);
  }

  const db = c.env.ALPA1;
  const [handoverDbKeys, activeTxDbKey, lookups] = await Promise.all([
    getGroupReadDbKeys(c.env, 'penyerahan'),
    getActiveDbKey(c.env, 'transaksi'),
    getLookupMaps(db),
  ]);

  let header: Omit<BonanHeader, 'items'> | null = null;
  let foundHandoverDbKey = handoverDbKeys[0];
  for (const key of handoverDbKeys) {
    const h = await getDbByKey(c.env, key)
      .prepare('SELECT * FROM bonan_headers WHERE no_bonan = ?')
      .bind(noBonan)
      .first<Omit<BonanHeader, 'items'>>();
    if (h) {
      header = h;
      foundHandoverDbKey = key;
      break;
    }
  }
  if (!header) return c.json({ error: 'No Bonan tidak ditemukan.' }, 404);

  const bonanItemsRes = await getDbByKey(c.env, foundHandoverDbKey)
    .prepare('SELECT * FROM bonan_items WHERE no_bonan = ?')
    .bind(noBonan)
    .all<BonanItem>();
  const bonanItemsMap = new Map<string, BonanItem>();
  for (const bi of bonanItemsRes.results) {
    bonanItemsMap.set(`${bi.material_id}::${bi.rack_id}`, bi);
  }

  const now = new Date().toISOString();
  const alpa1Stmts: D1PreparedStatement[] = [];
  const queueIds: string[] = [];
  const bonanUpdates: { bonanItemId: string; qty: number }[] = [];
  const remainingMap = new Map<string, number>();

  for (let i = 0; i < body.items.length; i += 1) {
    const line = body.items[i];
    const qty = Number(line.qty);
    if (!line.materialId || !line.rackId || !Number.isInteger(qty) || qty <= 0) {
      return c.json({ error: `Baris #${i + 1}: Material dan jumlah dikembalikan (> 0) wajib valid.` }, 400);
    }

    const bi = bonanItemsMap.get(`${line.materialId}::${line.rackId}`);
    if (!bi) {
      return c.json({ error: `Baris #${i + 1}: Barang & rak tersebut tidak tercatat pada Bonan ${noBonan}.` }, 400);
    }

    const remKey = bi.id;
    const currentRem = remainingMap.get(remKey) ?? bi.qty_out - bi.qty_returned;
    if (qty > currentRem) {
      return c.json({ error: `Baris #${i + 1}: Qty return (${qty}) melebihi sisa Bonan (${currentRem}).` }, 400);
    }
    remainingMap.set(remKey, currentRem - qty);

    const [stk, mat] = await Promise.all([
      db
        .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
        .bind(bi.material_id, bi.storloc_id, bi.rack_id, bi.plant_code.toUpperCase())
        .first<{ id: string; qty: number }>(),
      db.prepare('SELECT code, name, unit FROM materials WHERE id = ?').bind(bi.material_id).first<{ code: string; name: string; unit: string }>(),
    ]);

    const before = stk?.qty ?? 0;
    const after = before + qty;
    const txId = `tx-${crypto.randomUUID()}`;
    const txCode = `ret-${noBonan}-${i}-${crypto.randomUUID().slice(0, 6)}`;
    const sl = lookups.storlocById.get(bi.storloc_id);
    const rk = lookups.rackById.get(bi.rack_id);

    if (stk) {
      alpa1Stmts.push(db.prepare('UPDATE stocks SET qty = qty + ?, updated_at = ? WHERE id = ?').bind(qty, now, stk.id));
    } else {
      alpa1Stmts.push(
        db
          .prepare('INSERT INTO stocks (id, material_id, storloc_id, rack_id, plant_code, qty, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(`stk-${crypto.randomUUID()}`, bi.material_id, bi.storloc_id, bi.rack_id, bi.plant_code, qty, now)
      );
    }

    bonanUpdates.push({ bonanItemId: bi.id, qty });

    const qTx = buildQueueInsertStmt(db, {
      txCode,
      targetGroup: 'transaksi',
      targetDb: activeTxDbKey,
      eventType: 'STOCK_TX',
      now,
      payload: {
        id: txId,
        client_tx_id: txCode,
        tx_type: 'RETURN',
        material_id: bi.material_id,
        material_code: mat?.code ?? '',
        material_name: mat?.name ?? '',
        material_unit: mat?.unit ?? 'PCS',
        to_storloc_id: bi.storloc_id,
        to_storloc_code: sl?.code ?? '',
        to_storloc_name: sl?.name ?? '',
        to_rack_id: bi.rack_id,
        to_rack_code: rk?.code ?? '',
        plant_code: bi.plant_code,
        qty,
        stock_before: before,
        stock_after: after,
        reason,
        no_bonan: noBonan,
        no_mesin: header.no_mesin,
        no_spk: header.no_spk,
        department_name: header.department_name,
        operator_nik: user.nik,
        operator_name: user.name,
        supervisor_verified: 0,
        created_at: now,
      },
    });
    alpa1Stmts.push(qTx.stmt);
    queueIds.push(qTx.id);
  }

  const qBonanRet = buildQueueInsertStmt(db, {
    txCode: `bret-${noBonan}-${crypto.randomUUID().slice(0, 6)}`,
    targetGroup: 'penyerahan',
    targetDb: foundHandoverDbKey,
    eventType: 'BONAN_RETURN_UPDATE',
    now,
    payload: { updates: bonanUpdates },
  });

  const qAud = buildQueueInsertStmt(db, {
    txCode: `aud-ret-${noBonan}-${crypto.randomUUID().slice(0, 6)}`,
    targetGroup: 'transaksi',
    targetDb: activeTxDbKey,
    eventType: 'AUDIT_LOG',
    now,
    payload: {
      id: `aud-${crypto.randomUUID()}`,
      actor_nik: user.nik,
      actor_name: user.name,
      action: 'RETURN_BONAN',
      entity: 'bonan_headers',
      entity_id: noBonan,
      summary: `Return ${body.items.length} item ke Bonan ${noBonan} (${reason})`,
      created_at: now,
    },
  });

  alpa1Stmts.push(qBonanRet.stmt, qAud.stmt);
  queueIds.push(qBonanRet.id, qAud.id);

  await db.batch(alpa1Stmts);
  const queueRes = await completeQueueByIds(c.env, queueIds);
  return c.json({ ok: true, pendingQueue: queueRes.failed }, 201);
});

app.post('/api/transactions/adjust', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) {
    return c.json({ error: 'Hanya Admin atau Pengawas yang boleh melakukan ADJUST stok.' }, 403);
  }

  const body = (await c.req.json().catch(() => ({}))) as {
    notes?: string;
    items?: TxBatchLineInput[];
  };
  if (!(body.notes ?? '').trim()) {
    return c.json({ error: 'Catatan wajib diisi untuk transaksi ADJUST.' }, 400);
  }
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return c.json({ error: 'Minimal 1 item material wajib diisi.' }, 400);
  }

  const db = c.env.ALPA1;
  const [activeTxDbKey, lookups] = await Promise.all([
    getActiveDbKey(c.env, 'transaksi'),
    getLookupMaps(db),
  ]);
  const now = new Date().toISOString();
  const alpa1Stmts: D1PreparedStatement[] = [];
  const queueIds: string[] = [];

  for (let i = 0; i < body.items.length; i += 1) {
    const line = body.items[i];
    const qty = Number(line.qty);
    if (!line.materialId || !line.rackId || !line.storlocId || !(line.plantCode ?? '').trim() || !Number.isInteger(qty) || qty < 0) {
      return c.json({ error: `Baris #${i + 1}: Barang, Rak target, StorLoc, Plant, dan Qty (>= 0) wajib valid.` }, 400);
    }

    const mat = await db.prepare('SELECT id, code, name, unit, plant_code FROM materials WHERE id = ? AND is_active = 1').bind(line.materialId).first<MaterialRow>();
    if (!mat) return c.json({ error: `Baris #${i + 1}: Barang tidak ditemukan.` }, 404);

    const plantCode = (line.plantCode || mat.plant_code || '').trim().toUpperCase();
    const existing = await db
      .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
      .bind(line.materialId, line.storlocId, line.rackId, plantCode)
      .first<{ id: string; qty: number }>();

    const before = existing?.qty ?? 0;
    const txId = `tx-${crypto.randomUUID()}`;
    const txCode = `adj-${crypto.randomUUID()}`;
    const sl = lookups.storlocById.get(line.storlocId);
    const rk = lookups.rackById.get(line.rackId);

    if (existing) {
      alpa1Stmts.push(db.prepare('UPDATE stocks SET qty = ?, updated_at = ? WHERE id = ?').bind(qty, now, existing.id));
    } else {
      alpa1Stmts.push(
        db
          .prepare('INSERT INTO stocks (id, material_id, storloc_id, rack_id, plant_code, qty, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(`stk-${crypto.randomUUID()}`, line.materialId, line.storlocId, line.rackId, plantCode, qty, now)
      );
    }

    const qTx = buildQueueInsertStmt(db, {
      txCode,
      targetGroup: 'transaksi',
      targetDb: activeTxDbKey,
      eventType: 'STOCK_TX',
      now,
      payload: {
        id: txId,
        client_tx_id: txCode,
        tx_type: 'ADJUST',
        material_id: line.materialId,
        material_code: mat.code,
        material_name: mat.name,
        material_unit: mat.unit,
        to_storloc_id: line.storlocId,
        to_storloc_code: sl?.code ?? '',
        to_storloc_name: sl?.name ?? '',
        to_rack_id: line.rackId,
        to_rack_code: rk?.code ?? '',
        plant_code: plantCode,
        qty,
        stock_before: before,
        stock_after: qty,
        reason: (body.notes ?? '').trim() || 'Penyesuaian stok (ADJUST)',
        operator_nik: user.nik,
        operator_name: user.name,
        supervisor_verified: 1,
        created_at: now,
      },
    });
    const qAud = buildQueueInsertStmt(db, {
      txCode: `aud-${txCode}`,
      targetGroup: 'transaksi',
      targetDb: activeTxDbKey,
      eventType: 'AUDIT_LOG',
      now,
      payload: {
        id: `aud-${crypto.randomUUID()}`,
        actor_nik: user.nik,
        actor_name: user.name,
        action: 'TRANSAKSI_ADJUST',
        entity: 'stocks',
        entity_id: txId,
        summary: `Adjust ${mat.code}: ${before} -> ${qty}`,
        created_at: now,
      },
    });
    alpa1Stmts.push(qTx.stmt, qAud.stmt);
    queueIds.push(qTx.id, qAud.id);
  }

  await db.batch(alpa1Stmts);
  const queueRes = await completeQueueByIds(c.env, queueIds);
  await logSupervisorAudit(c.env, user, 'ADJUST_STOK', activeTxDbKey, 'stocks', 'batch', `Adjust ${body.items.length} baris stok`, false);
  return c.json({ ok: true, pendingQueue: queueRes.failed }, 201);
});

app.put('/api/stocks/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Mode Guest tidak dapat mengedit kartu stok.' }, 401);
  if (user.page_permissions.binloc !== 'full' && user.page_permissions.transactions !== 'full') {
    return c.json({ error: 'Akun Anda tidak memiliki akses penuh untuk mengedit kartu stok.' }, 403);
  }

  const stockId = c.req.param('id');
  const body = (await c.req.json().catch(() => ({}))) as {
    rackId?: string;
    storlocId?: string;
    plantCode?: string;
    qty?: number;
    reason?: string;
  };

  const rackId = (body.rackId ?? '').trim();
  const storlocId = (body.storlocId ?? '').trim();
  const plantCode = (body.plantCode ?? '').trim().toUpperCase();
  const qty = Number(body.qty);
  const reason = (body.reason ?? '').trim();

  if (!rackId || !storlocId || !plantCode) {
    return c.json({ error: 'Rak, StorLoc, dan Plant wajib diisi.' }, 400);
  }
  if (!Number.isInteger(qty) || qty < 0) {
    return c.json({ error: 'Qty harus berupa angka bulat minimal 0.' }, 400);
  }
  if (!reason) {
    return c.json({ error: 'Alasan perubahan kartu stok wajib diisi.' }, 400);
  }

  const db = c.env.ALPA1;
  const [existing, activeTxDbKey, lookups] = await Promise.all([
    db
      .prepare('SELECT id, material_id, storloc_id, rack_id, plant_code, qty FROM stocks WHERE id = ?')
      .bind(stockId)
      .first<StockRecord>(),
    getActiveDbKey(c.env, 'transaksi'),
    getLookupMaps(db),
  ]);
  if (!existing) return c.json({ error: 'Data kartu stok tidak ditemukan.' }, 404);

  const mat = await db
    .prepare('SELECT id, code, name, unit, plant_code FROM materials WHERE id = ? AND is_active = 1')
    .bind(existing.material_id)
    .first<MaterialRow>();
  if (!mat) return c.json({ error: 'Barang tidak ditemukan.' }, 404);

  const toRk = lookups.rackById.get(rackId);
  const toSl = lookups.storlocById.get(storlocId);
  if (!toRk) return c.json({ error: 'Rak tujuan tidak ditemukan atau tidak aktif.' }, 400);
  if (!toSl) return c.json({ error: 'StorLoc tidak ditemukan atau tidak aktif.' }, 400);

  const duplicate = await db
    .prepare(
      'SELECT id FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ? AND id != ?'
    )
    .bind(existing.material_id, storlocId, rackId, plantCode, stockId)
    .first<{ id: string }>();
  if (duplicate) {
    return c.json(
      {
        error:
          'Kombinasi Rak, StorLoc, dan Plant tersebut sudah ada di kartu stok barang ini. Silakan edit baris tersebut langsung atau gunakan Mutasi.',
      },
      409
    );
  }

  const now = new Date().toISOString();
  const txId = `tx-${crypto.randomUUID()}`;
  const txCode = `editstk-${crypto.randomUUID()}`;
  const fromRk = lookups.rackById.get(existing.rack_id);
  const fromSl = lookups.storlocById.get(existing.storloc_id);

  const locChanged =
    existing.rack_id !== rackId ||
    existing.storloc_id !== storlocId ||
    (existing.plant_code || '').toUpperCase() !== plantCode;

  const summaryParts: string[] = [];
  if (locChanged) {
    summaryParts.push(
      `Lokasi ${fromRk?.code ?? existing.rack_id}/${fromSl?.code ?? existing.storloc_id}/${existing.plant_code} -> ${toRk.code}/${toSl.code}/${plantCode}`
    );
  }
  if (existing.qty !== qty) {
    summaryParts.push(`Qty ${existing.qty} -> ${qty}`);
  }
  const changeDesc = summaryParts.length > 0 ? summaryParts.join(', ') : `Qty tetap ${qty}`;

  const alpa1Stmts: D1PreparedStatement[] = [
    db
      .prepare('UPDATE stocks SET rack_id = ?, storloc_id = ?, plant_code = ?, qty = ?, updated_at = ? WHERE id = ?')
      .bind(rackId, storlocId, plantCode, qty, now, stockId),
  ];

  const qTx = buildQueueInsertStmt(db, {
    txCode,
    targetGroup: 'transaksi',
    targetDb: activeTxDbKey,
    eventType: 'STOCK_TX',
    now,
    payload: {
      id: txId,
      client_tx_id: txCode,
      tx_type: 'ADJUST',
      material_id: existing.material_id,
      material_code: mat.code,
      material_name: mat.name,
      material_unit: mat.unit,
      from_storloc_id: existing.storloc_id,
      from_storloc_code: fromSl?.code ?? '',
      from_storloc_name: fromSl?.name ?? '',
      from_rack_id: existing.rack_id,
      from_rack_code: fromRk?.code ?? '',
      to_storloc_id: storlocId,
      to_storloc_code: toSl.code,
      to_storloc_name: toSl.name,
      to_rack_id: rackId,
      to_rack_code: toRk.code,
      plant_code: plantCode,
      qty,
      stock_before: existing.qty,
      stock_after: qty,
      reason: `[Edit Kartu Stok] ${reason}`,
      operator_nik: user.nik,
      operator_name: user.name,
      supervisor_verified: isSupervisorRole(user.role) ? 1 : 0,
      created_at: now,
    },
  });

  const qAud = buildQueueInsertStmt(db, {
    txCode: `aud-${txCode}`,
    targetGroup: 'transaksi',
    targetDb: activeTxDbKey,
    eventType: 'AUDIT_LOG',
    now,
    payload: {
      id: `aud-${crypto.randomUUID()}`,
      actor_nik: user.nik,
      actor_name: user.name,
      action: 'EDIT_KARTU_STOK',
      entity: 'stocks',
      entity_id: stockId,
      summary: `Edit Kartu Stok ${mat.code}: ${changeDesc} (${reason})`,
      created_at: now,
    },
  });

  alpa1Stmts.push(qTx.stmt, qAud.stmt);
  await db.batch(alpa1Stmts);
  const queueRes = await completeQueueByIds(c.env, [qTx.id, qAud.id]);
  return c.json({ ok: true, pendingQueue: queueRes.failed });
});

app.delete('/api/stocks/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Mode Guest tidak dapat menghapus stok jalur.' }, 401);
  if (user.role !== 'admin' && user.role !== 'pengawas') {
    return c.json({ error: 'Hanya Admin atau Pengawas yang dapat menghapus stok jalur.' }, 403);
  }

  const stockId = c.req.param('id');
  const db = c.env.ALPA1;
  const [existing, lookups] = await Promise.all([
    db
      .prepare('SELECT id, material_id, storloc_id, rack_id, plant_code, qty FROM stocks WHERE id = ?')
      .bind(stockId)
      .first<StockRecord>(),
    getLookupMaps(db),
  ]);

  if (!existing) {
    return c.json({ error: 'Data stok jalur pada rak tersebut tidak ditemukan.' }, 404);
  }

  const mat = await db
    .prepare('SELECT id, code, name, unit FROM materials WHERE id = ?')
    .bind(existing.material_id)
    .first<{ id: string; code: string; name: string; unit: string }>();

  const rk = lookups.rackById.get(existing.rack_id);
  const sl = lookups.storlocById.get(existing.storloc_id);

  await db.prepare('DELETE FROM stocks WHERE id = ?').bind(stockId).run();

  await logSupervisorAudit(
    c.env,
    user,
    'HAPUS_STOK_JALUR',
    'ALPA1',
    'stocks',
    stockId,
    `Hapus stok jalur ${mat?.code ?? existing.material_id} di Rak ${rk?.code ?? existing.rack_id} (${sl?.code ?? existing.storloc_id} • ${existing.plant_code}), qty ${existing.qty} ${mat?.unit ?? ''}`,
    false
  );

  return c.json({ ok: true });
});

app.post('/api/transactions/:id/undo', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) {
    return c.json({ error: 'Hanya Admin atau Pengawas yang boleh melakukan Undo transaksi.' }, 403);
  }

  const txId = c.req.param('id');
  const db = c.env.ALPA1;
  const [txDbKeys, activeTxDbKey, handoverDbKeys] = await Promise.all([
    getGroupReadDbKeys(c.env, 'transaksi'),
    getActiveDbKey(c.env, 'transaksi'),
    getGroupReadDbKeys(c.env, 'penyerahan'),
  ]);

  let orig: StockTransaction | null = null;
  let origDbKey = activeTxDbKey;
  for (const key of txDbKeys) {
    const found = await getDbByKey(c.env, key)
      .prepare('SELECT * FROM stock_transactions WHERE id = ?')
      .bind(txId)
      .first<StockTransaction>();
    if (found) {
      orig = found;
      origDbKey = key;
      break;
    }
  }

  if (!orig) return c.json({ error: 'Transaksi tidak ditemukan.' }, 404);
  if (orig.is_undone === 1 || orig.tx_type === 'UNDO') {
    return c.json({ error: 'Transaksi ini sudah dibatalkan sebelumnya.' }, 400);
  }

  const now = new Date().toISOString();
  const undoId = `tx-${crypto.randomUUID()}`;
  const alpa1Stmts: D1PreparedStatement[] = [];
  const queueIds: string[] = [];
  let before = 0;
  let after = 0;

  const origPlant = (orig.plant_code ?? '').trim().toUpperCase();

  if (orig.tx_type === 'IN' || orig.tx_type === 'RETURN') {
    const stk = await db
      .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
      .bind(orig.material_id, orig.to_storloc_id ?? '', orig.to_rack_id ?? '', origPlant)
      .first<{ id: string; qty: number }>();
    before = stk?.qty ?? 0;
    if (!stk || before < orig.qty) {
      return c.json({ error: 'Tidak bisa Undo karena stok di rak tujuan sudah berkurang.' }, 400);
    }
    after = before - orig.qty;
    alpa1Stmts.push(db.prepare('UPDATE stocks SET qty = qty - ?, updated_at = ? WHERE id = ? AND qty >= ?').bind(orig.qty, now, stk.id, orig.qty));
    if (orig.tx_type === 'RETURN' && orig.no_bonan) {
      for (const hKey of handoverDbKeys) {
        await getDbByKey(c.env, hKey)
          .prepare(
            `UPDATE bonan_items
             SET qty_returned = MAX(0, qty_returned - ?)
             WHERE no_bonan = ? AND material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?`
          )
          .bind(orig.qty, orig.no_bonan, orig.material_id, orig.to_storloc_id ?? '', orig.to_rack_id ?? '', origPlant)
          .run();
      }
    }
  } else if (orig.tx_type === 'OUT') {
    const stk = await db
      .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
      .bind(orig.material_id, orig.from_storloc_id ?? '', orig.from_rack_id ?? '', origPlant)
      .first<{ id: string; qty: number }>();
    before = stk?.qty ?? 0;
    after = before + orig.qty;
    if (stk) {
      alpa1Stmts.push(db.prepare('UPDATE stocks SET qty = qty + ?, updated_at = ? WHERE id = ?').bind(orig.qty, now, stk.id));
    } else {
      alpa1Stmts.push(
        db
          .prepare('INSERT INTO stocks (id, material_id, storloc_id, rack_id, plant_code, qty, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
          .bind(`stk-${crypto.randomUUID()}`, orig.material_id, orig.from_storloc_id, orig.from_rack_id, origPlant, orig.qty, now)
      );
    }
  } else if (orig.tx_type === 'MUTATION') {
    const toStk = await db
      .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
      .bind(orig.material_id, orig.to_storloc_id ?? '', orig.to_rack_id ?? '', origPlant)
      .first<{ id: string; qty: number }>();
    if (!toStk || toStk.qty < orig.qty) {
      return c.json({ error: 'Tidak bisa Undo mutasi karena stok rak tujuan sudah terpakai.' }, 400);
    }
    const fromStk = await db
      .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
      .bind(orig.material_id, orig.from_storloc_id ?? '', orig.from_rack_id ?? '', origPlant)
      .first<{ id: string; qty: number }>();
    before = fromStk?.qty ?? 0;
    after = before + orig.qty;
    alpa1Stmts.push(db.prepare('UPDATE stocks SET qty = qty - ?, updated_at = ? WHERE id = ? AND qty >= ?').bind(orig.qty, now, toStk.id, orig.qty));
    if (fromStk) {
      alpa1Stmts.push(db.prepare('UPDATE stocks SET qty = qty + ?, updated_at = ? WHERE id = ?').bind(orig.qty, now, fromStk.id));
    }
  } else if (orig.tx_type === 'ADJUST') {
    const stk = await db
      .prepare('SELECT id, qty FROM stocks WHERE material_id = ? AND storloc_id = ? AND rack_id = ? AND UPPER(plant_code) = ?')
      .bind(orig.material_id, orig.to_storloc_id ?? orig.from_storloc_id ?? '', orig.to_rack_id ?? orig.from_rack_id ?? '', origPlant)
      .first<{ id: string; qty: number }>();
    before = stk?.qty ?? 0;
    after = orig.stock_before;
    if (stk) alpa1Stmts.push(db.prepare('UPDATE stocks SET qty = ?, updated_at = ? WHERE id = ?').bind(after, now, stk.id));
  }

  const qMark = buildQueueInsertStmt(db, {
    txCode: `undomark-${orig.id}`,
    targetGroup: 'transaksi',
    targetDb: origDbKey,
    eventType: 'UNDO_MARK',
    now,
    payload: { origTxId: orig.id },
  });

  const qUndo = buildQueueInsertStmt(db, {
    txCode: `undo-${orig.id}`,
    targetGroup: 'transaksi',
    targetDb: activeTxDbKey,
    eventType: 'STOCK_TX',
    now,
    payload: {
      id: undoId,
      client_tx_id: `undo-${orig.id}`,
      tx_type: 'UNDO',
      material_id: orig.material_id,
      from_storloc_id: orig.to_storloc_id ?? null,
      from_rack_id: orig.to_rack_id ?? null,
      to_storloc_id: orig.from_storloc_id ?? null,
      to_rack_id: orig.from_rack_id ?? null,
      plant_code: orig.plant_code ?? null,
      qty: orig.qty,
      stock_before: before,
      stock_after: after,
      reason: `Undo ${orig.tx_type} oleh ${user.name}`,
      operator_nik: user.nik,
      operator_name: user.name,
      supervisor_verified: 1,
      ref_tx_id: orig.id,
      is_undone: 0,
      created_at: now,
    },
  });

  const qAud = buildQueueInsertStmt(db, {
    txCode: `aud-undo-${orig.id}`,
    targetGroup: 'transaksi',
    targetDb: activeTxDbKey,
    eventType: 'AUDIT_LOG',
    now,
    payload: {
      id: `aud-${crypto.randomUUID()}`,
      actor_nik: user.nik,
      actor_name: user.name,
      action: 'UNDO_TRANSAKSI',
      entity: 'stock_transactions',
      entity_id: orig.id,
      summary: `Undo transaksi ${orig.id}`,
      created_at: now,
    },
  });

  alpa1Stmts.push(qMark.stmt, qUndo.stmt, qAud.stmt);
  queueIds.push(qMark.id, qUndo.id, qAud.id);

  await db.batch(alpa1Stmts);
  const queueRes = await completeQueueByIds(c.env, queueIds);
  await logSupervisorAudit(c.env, user, 'UNDO_TRANSAKSI', activeTxDbKey, 'stock_transactions', orig.id, `Undo transaksi ${orig.id}`, false);
  return c.json({ ok: true, pendingQueue: queueRes.failed });
});

// ================= DATA PENYERAHAN HARIAN (STATUS BONAN OPEN / CLOSED) =================
const VALID_HANDOVER_STATUSES = new Set(['BELUM CLOSE', '1', '2', '3', '4']);

app.put('/api/handover/statuses', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (user.page_permissions.handover !== 'full') {
    return c.json({ error: 'Akses Data Penyerahan Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);
  }

  const body = (await c.req.json().catch(() => ({}))) as {
    handoverDate?: string | null;
    updates?: { id?: string; status?: string; handoverDate?: string | null }[];
  };
  const updates = Array.isArray(body.updates) ? body.updates : [];
  if (updates.length === 0) {
    return c.json({ error: 'Tidak ada perubahan status penyerahan untuk disimpan.' }, 400);
  }

  const defaultDate = (body.handoverDate ?? '').trim() || new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const parsedUpdates: { id: string; status: string; itemDate: string | null }[] = [];
  for (const item of updates) {
    const id = String(item.id ?? '').trim();
    const status = String(item.status ?? '').trim().toUpperCase();
    if (!id || !VALID_HANDOVER_STATUSES.has(status)) {
      return c.json({ error: `Status penyerahan tidak valid untuk item ${id || '-'}.` }, 400);
    }
    const isClosed = status !== 'BELUM CLOSE';
    const itemDate = isClosed ? (String(item.handoverDate ?? '').trim() || defaultDate) : null;
    parsedUpdates.push({ id, status, itemDate });
  }

  const handoverDbKeys = await getGroupReadDbKeys(c.env, 'penyerahan');
  await Promise.all(
    handoverDbKeys.map((key) => {
      const targetDb = getDbByKey(c.env, key);
      return targetDb.batch(
        parsedUpdates.map((u) =>
          targetDb.prepare('UPDATE bonan_items SET handover_status = ?, handover_date = ? WHERE id = ?').bind(u.status, u.itemDate, u.id)
        )
      );
    })
  );

  await logDbAudit(
    c.env,
    user,
    'SIMPAN_DATA_PENYERAHAN',
    'bonan_items',
    String(updates[0]?.id ?? 'batch'),
    `Simpan Data Penyerahan (${defaultDate}) untuk ${updates.length} item Bonan`
  );
  return c.json({ ok: true, updated: updates.length });
});

// ================= LABEL & QR (ALPA2–ALPA4 BERGILIR) =================
app.post('/api/labels/batch', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Mode Guest tidak dapat mencetak label.' }, 401);
  if (user.page_permissions.labels !== 'full') return c.json({ error: 'Akses Label & QR Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);

  const body = (await c.req.json().catch(() => ({}))) as Partial<CreateLabelBatchInput>;
  if (!Array.isArray(body.items) || body.items.length === 0) {
    return c.json({ error: 'Minimal 1 item label wajib diisi.' }, 400);
  }

  const alpa1 = c.env.ALPA1;
  const [activeLabelDbKey, activeTxDbKey] = await Promise.all([
    getActiveDbKey(c.env, 'label'),
    getActiveDbKey(c.env, 'transaksi'),
  ]);
  const labelDb = getDbByKey(c.env, activeLabelDbKey);
  const txDb = getDbByKey(c.env, activeTxDbKey);

  const now = new Date().toISOString();
  const createdLabels: MaterialLabel[] = [];
  const labelStmts: D1PreparedStatement[] = [];
  const auditStmts: D1PreparedStatement[] = [];

  for (const item of body.items) {
    const material = await alpa1
      .prepare('SELECT id, code, name, plant_code, default_storloc_id FROM materials WHERE id = ? AND is_active = 1')
      .bind(item.materialId)
      .first<MaterialRow>();
    if (!material) return c.json({ error: 'Kode barang tidak ditemukan.' }, 400);

    const targetStorlocId = (item.storlocId ?? '').trim() || material.default_storloc_id || 'sl-mek';
    const [storloc, rack] = await Promise.all([
      alpa1.prepare('SELECT id, code, name, color FROM storlocs WHERE id = ?').bind(targetStorlocId).first<StorLoc>(),
      item.rackId ? alpa1.prepare('SELECT id, code FROM racks WHERE id = ?').bind(item.rackId).first<{ id: string; code: string }>() : Promise.resolve(null),
    ]);

    if (!storloc) return c.json({ error: 'StorLoc tidak valid.' }, 400);
    const rawQty = item.qty === undefined || item.qty === null ? 1 : Number(item.qty);
    const qty = Number.isFinite(rawQty) ? Math.floor(rawQty) : -1;
    if (qty < 0) {
      return c.json({ error: 'Qty label tidak valid.' }, 400);
    }
    const requesterName = (item.requesterName ?? '').trim();

    const id = `lbl-${crypto.randomUUID()}`;
    const qrToken = `INVORA:LBL:${crypto.randomUUID().split('-')[0].toUpperCase()}`;
    const labelObj: MaterialLabel = {
      id,
      qr_token: qrToken,
      material_id: material.id,
      material_code: material.code,
      material_name: material.name,
      rack_id: rack?.id ?? null,
      rack_code: rack?.code ?? null,
      storloc_id: storloc.id,
      storloc_code: storloc.code,
      storloc_name: storloc.name,
      plant_code: (item.plantCode ?? '').trim().toUpperCase() || material.plant_code || '',
      qty,
      requester_name: requesterName,
      notes: (item.notes ?? '').trim(),
      operator_nik: user.nik,
      operator_name: user.name,
      printed_at: now,
      sync_status: 'synced',
    };
    createdLabels.push(labelObj);

    labelStmts.push(
      labelDb
        .prepare(
          `INSERT OR IGNORE INTO material_labels (
            id, tx_code, qr_token, material_id, material_code, material_name, rack_id, rack_code,
            storloc_id, storloc_code, storloc_name, plant_code,
            qty, requester_name, notes, operator_nik, operator_name, printed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          labelObj.id,
          `lbl-${labelObj.id}`,
          labelObj.qr_token,
          labelObj.material_id,
          labelObj.material_code,
          labelObj.material_name,
          labelObj.rack_id ?? null,
          labelObj.rack_code ?? null,
          labelObj.storloc_id,
          labelObj.storloc_code,
          labelObj.storloc_name,
          labelObj.plant_code,
          labelObj.qty,
          labelObj.requester_name,
          labelObj.notes,
          labelObj.operator_nik,
          labelObj.operator_name,
          labelObj.printed_at
        )
    );

    auditStmts.push(
      txDb
        .prepare('INSERT OR IGNORE INTO audit_logs (id, tx_code, actor_nik, actor_name, action, entity, entity_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(
          `aud-${crypto.randomUUID()}`,
          `aud-lbl-${labelObj.id}`,
          user.nik,
          user.name,
          'CETAK_LABEL',
          'material_labels',
          labelObj.id,
          `Cetak label ${labelObj.material_code} (${labelObj.qty})${labelObj.requester_name ? ` untuk ${labelObj.requester_name}` : ''}`,
          now
        )
    );
  }

  await Promise.all([labelDb.batch(labelStmts), txDb.batch(auditStmts)]);
  return c.json({ ok: true, labels: createdLabels }, 201);
});

app.delete('/api/labels/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (user.page_permissions.labels !== 'full') return c.json({ error: 'Akses Label & QR Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);
  const id = c.req.param('id');
  const labelDbKeys = await getGroupReadDbKeys(c.env, 'label');

  let found: { id: string; material_code: string } | null = null;
  let foundDbKey = labelDbKeys[0];
  for (const key of labelDbKeys) {
    const row = await getDbByKey(c.env, key)
      .prepare('SELECT id, material_code FROM material_labels WHERE id = ?')
      .bind(id)
      .first<{ id: string; material_code: string }>();
    if (row) {
      found = row;
      foundDbKey = key;
      break;
    }
  }
  if (!found) return c.json({ error: 'Label tidak ditemukan.' }, 404);

  await getDbByKey(c.env, foundDbKey).prepare('DELETE FROM material_labels WHERE id = ?').bind(id).run();
  await logDbAudit(c.env, user, 'HAPUS_LABEL', 'material_labels', id, `Hapus label ${found.material_code}`);
  return c.json({ ok: true });
});

app.post('/api/labels/bulk-delete', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (user.page_permissions.labels !== 'full') return c.json({ error: 'Akses Label & QR Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);
  const body = (await c.req.json().catch(() => ({}))) as { ids?: string[] };
  const ids = Array.isArray(body.ids) ? Array.from(new Set(body.ids.map((x) => String(x).trim()).filter(Boolean))) : [];
  if (ids.length === 0) return c.json({ error: 'Pilih minimal 1 label untuk dihapus.' }, 400);

  const labelDbKeys = await getGroupReadDbKeys(c.env, 'label');
  await Promise.all(
    labelDbKeys.map((key) => {
      const db = getDbByKey(c.env, key);
      return db.batch(ids.map((id) => db.prepare('DELETE FROM material_labels WHERE id = ?').bind(id)));
    })
  );
  await logDbAudit(c.env, user, 'HAPUS_MASSAL_LABEL', 'material_labels', ids[0], `Hapus ${ids.length} label material`);
  return c.json({ ok: true, deletedCount: ids.length });
});

app.get('/api/labels/:qrToken', async (c) => {
  const token = decodeURIComponent(c.req.param('qrToken'));
  const normalized = token.startsWith('INVORA:LBL:') ? token : `INVORA:LBL:${token}`;
  const labelDbKeys = await getGroupReadDbKeys(c.env, 'label');
  for (const key of labelDbKeys) {
    const label = await getDbByKey(c.env, key)
      .prepare('SELECT * FROM material_labels WHERE qr_token = ?')
      .bind(normalized)
      .first<MaterialLabel>();
    if (label) return c.json({ ok: true, label });
  }
  return c.json({ error: 'Label QR Material tidak ditemukan.' }, 404);
});

// ================= HALAMAN DATABASE: 6 MASTER (DI ALPA1) =================
async function logDbAudit(
  env: Env,
  user: SessionUser,
  action: string,
  entity: string,
  entityId: string,
  summary: string
) {
  const activeTxDbKey = await getActiveDbKey(env, 'transaksi');
  await getDbByKey(env, activeTxDbKey)
    .prepare(
      'INSERT OR IGNORE INTO audit_logs (id, tx_code, actor_nik, actor_name, action, entity, entity_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    )
    .bind(
      `aud-${crypto.randomUUID()}`,
      `aud-${crypto.randomUUID()}`,
      user.nik,
      user.name,
      action,
      entity,
      entityId,
      summary,
      new Date().toISOString()
    )
    .run();
}

function parseOptionalStockLimit(val: unknown): number | null {
  if (val === null || val === undefined || String(val).trim() === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return Number.NaN;
  return Math.floor(num);
}

function formatRackCode(rackName: string, level: string): string {
  const num = level.replace(/\D+/g, '');
  return `${rackName.trim()}${num}`;
}

function normalizeHexColor(val: unknown): string {
  const raw = String(val ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw.toUpperCase() : '#2E7D32';
}

// 1. Master Barang
app.post('/api/db/materials', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as Partial<Material>;
  const code = (body.code ?? '').trim().toUpperCase();
  const name = (body.name ?? '').trim();
  const unit = (body.unit ?? 'PCS').trim().toUpperCase();
  if (!code || !name || !unit) return c.json({ error: 'Kode barang, nama barang, dan satuan wajib diisi.' }, 400);

  const minStock = parseOptionalStockLimit(body.min_stock);
  const maxStock = parseOptionalStockLimit(body.max_stock);
  if (Number.isNaN(minStock) || Number.isNaN(maxStock)) {
    return c.json({ error: 'Stok Minimum dan Maksimal harus berupa angka >= 0 atau dikosongkan.' }, 400);
  }
  if (minStock !== null && maxStock !== null && maxStock < minStock) {
    return c.json({ error: 'Stok Maksimal tidak boleh lebih kecil dari Stok Minimum.' }, 400);
  }

  const dup = await c.env.ALPA1.prepare('SELECT id, is_active FROM materials WHERE UPPER(code) = ?')
    .bind(code)
    .first<{ id: string; is_active: number }>();
  if (dup && dup.is_active === 1) {
    return c.json({ error: `Kode barang "${code}" sudah ada dan tidak boleh duplikat.` }, 409);
  }

  const aliases = Array.isArray(body.aliases) ? body.aliases : [];
  const catId = (body.category_id ?? '').trim();
  if (catId === '') {
    await c.env.ALPA1.prepare(
      "INSERT OR IGNORE INTO categories (id, name, color, is_active) VALUES ('', 'Tanpa Kategori', '#4C6B5D', 0)"
    ).run();
  }
  const [fallbackPlant, fallbackStorloc] = await Promise.all([
    c.env.ALPA1.prepare('SELECT code FROM plants WHERE is_active = 1 ORDER BY code LIMIT 1').first<{ code: string }>(),
    c.env.ALPA1.prepare('SELECT id FROM storlocs WHERE is_active = 1 ORDER BY code LIMIT 1').first<{ id: string }>(),
  ]);
  const plantCode = (body.plant_code ?? '').trim().toUpperCase() || fallbackPlant?.code || '';
  const storlocId = (body.default_storloc_id ?? '').trim() || fallbackStorloc?.id || 'sl-mek';

  if (dup) {
    await c.env.ALPA1.prepare(
      'UPDATE materials SET name = ?, unit = ?, aliases_json = ?, category_id = ?, plant_code = ?, default_storloc_id = ?, min_stock = ?, max_stock = ?, is_active = 1 WHERE id = ?'
    )
      .bind(name, unit, JSON.stringify(aliases), catId, plantCode, storlocId, minStock, maxStock, dup.id)
      .run();
    await logDbAudit(c.env, user, 'AKTIFKAN_BARANG', 'materials', dup.id, `Aktifkan kembali barang ${code}`);
    return c.json({
      ok: true,
      material: {
        id: dup.id,
        code,
        name,
        unit,
        aliases,
        category_id: catId,
        plant_code: plantCode,
        default_storloc_id: storlocId,
        min_stock: minStock,
        max_stock: maxStock,
        is_active: 1,
      },
    }, 201);
  }

  const id = `mat-${crypto.randomUUID().slice(0, 8)}`;
  await c.env.ALPA1.prepare(
    'INSERT INTO materials (id, code, name, unit, aliases_json, category_id, plant_code, default_storloc_id, min_stock, max_stock, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
  )
    .bind(id, code, name, unit, JSON.stringify(aliases), catId, plantCode, storlocId, minStock, maxStock)
    .run();
  await logDbAudit(c.env, user, 'TAMBAH_BARANG', 'materials', id, `Tambah barang ${code} — ${name}`);

  return c.json({
    ok: true,
    material: {
      id,
      code,
      name,
      unit,
      aliases,
      category_id: catId,
      plant_code: plantCode,
      default_storloc_id: storlocId,
      min_stock: minStock,
      max_stock: maxStock,
      is_active: 1,
    },
  }, 201);
});

app.put('/api/db/materials/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const id = c.req.param('id');
  const existing = await c.env.ALPA1.prepare('SELECT id FROM materials WHERE id = ? AND is_active = 1').bind(id).first();
  if (!existing) return c.json({ error: 'Barang tidak ditemukan.' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as Partial<Material>;
  const code = (body.code ?? '').trim().toUpperCase();
  const name = (body.name ?? '').trim();
  const unit = (body.unit ?? 'PCS').trim().toUpperCase();
  if (!code || !name || !unit) return c.json({ error: 'Kode barang, nama barang, dan satuan wajib diisi.' }, 400);

  const minStock = parseOptionalStockLimit(body.min_stock);
  const maxStock = parseOptionalStockLimit(body.max_stock);
  if (Number.isNaN(minStock) || Number.isNaN(maxStock)) {
    return c.json({ error: 'Stok Minimum dan Maksimal harus berupa angka >= 0 atau dikosongkan.' }, 400);
  }
  if (minStock !== null && maxStock !== null && maxStock < minStock) {
    return c.json({ error: 'Stok Maksimal tidak boleh lebih kecil dari Stok Minimum.' }, 400);
  }

  const dup = await c.env.ALPA1.prepare('SELECT id FROM materials WHERE UPPER(code) = ? AND id != ? AND is_active = 1')
    .bind(code, id)
    .first();
  if (dup) return c.json({ error: `Kode barang "${code}" sudah dipakai barang lain.` }, 409);

  const aliases = Array.isArray(body.aliases) ? body.aliases : [];
  const catId = (body.category_id ?? '').trim();
  if (catId === '') {
    await c.env.ALPA1.prepare(
      "INSERT OR IGNORE INTO categories (id, name, color, is_active) VALUES ('', 'Tanpa Kategori', '#4C6B5D', 0)"
    ).run();
  }
  const [fallbackPlant, fallbackStorloc] = await Promise.all([
    c.env.ALPA1.prepare('SELECT code FROM plants WHERE is_active = 1 ORDER BY code LIMIT 1').first<{ code: string }>(),
    c.env.ALPA1.prepare('SELECT id FROM storlocs WHERE is_active = 1 ORDER BY code LIMIT 1').first<{ id: string }>(),
  ]);
  const plantCode = (body.plant_code ?? '').trim().toUpperCase() || fallbackPlant?.code || '';
  const storlocId = (body.default_storloc_id ?? '').trim() || fallbackStorloc?.id || 'sl-mek';

  await c.env.ALPA1.prepare(
    'UPDATE materials SET code = ?, name = ?, unit = ?, aliases_json = ?, category_id = ?, plant_code = ?, default_storloc_id = ?, min_stock = ?, max_stock = ? WHERE id = ?'
  )
    .bind(code, name, unit, JSON.stringify(aliases), catId, plantCode, storlocId, minStock, maxStock, id)
    .run();
  await logDbAudit(c.env, user, 'EDIT_BARANG', 'materials', id, `Edit barang ${code} — ${name}`);
  return c.json({ ok: true });
});

app.post('/api/db/materials/import', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { rows?: Partial<Material>[] };
  if (!Array.isArray(body.rows) || body.rows.length === 0) return c.json({ error: 'Data import kosong.' }, 400);

  let inserted = 0;
  let skipped = 0;
  const stmts: D1PreparedStatement[] = [];
  const existingCodes = new Set(
    (await c.env.ALPA1.prepare('SELECT UPPER(code) as code FROM materials').all<{ code: string }>()).results.map((r) => r.code)
  );

  let needsEmptyCategory = false;
  for (const r of body.rows) {
    const code = (r.code ?? '').trim().toUpperCase();
    const name = (r.name ?? '').trim();
    const unit = (r.unit ?? 'PCS').trim().toUpperCase();
    const minStock = parseOptionalStockLimit(r.min_stock);
    const maxStock = parseOptionalStockLimit(r.max_stock);
    if (!code || !name || existingCodes.has(code) || Number.isNaN(minStock) || Number.isNaN(maxStock)) {
      skipped += 1;
      continue;
    }
    const catId = (r.category_id ?? '').trim();
    if (catId === '') needsEmptyCategory = true;
    existingCodes.add(code);
    inserted += 1;
    stmts.push(
      c.env.ALPA1.prepare(
        'INSERT INTO materials (id, code, name, unit, aliases_json, category_id, plant_code, default_storloc_id, min_stock, max_stock, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)'
      ).bind(
        `mat-${crypto.randomUUID().slice(0, 8)}`,
        code,
        name,
        unit,
        JSON.stringify(Array.isArray(r.aliases) ? r.aliases : []),
        catId,
        r.plant_code || '',
        r.default_storloc_id || 'sl-mek',
        minStock,
        maxStock
      )
    );
  }
  if (needsEmptyCategory) {
    await c.env.ALPA1.prepare(
      "INSERT OR IGNORE INTO categories (id, name, color, is_active) VALUES ('', 'Tanpa Kategori', '#4C6B5D', 0)"
    ).run();
  }
  if (stmts.length > 0) await c.env.ALPA1.batch(stmts);
  return c.json({ ok: true, inserted, skipped });
});

app.delete('/api/db/materials/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) return c.json({ error: 'Hanya Admin atau Pengawas yang boleh menghapus barang.' }, 403);
  const id = c.req.param('id');
  await c.env.ALPA1.prepare('UPDATE materials SET is_active = 0 WHERE id = ?').bind(id).run();
  await logDbAudit(c.env, user, 'HAPUS_BARANG', 'materials', id, `Nonaktifkan barang ${id}`);
  return c.json({ ok: true });
});

// 2. Master Rak (Kode otomatis = A1 untuk Rak A + Level 1, 6 level, kode != nama rak)
app.post('/api/db/racks', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { rack_name?: string; level?: string; storloc_id?: string };
  const rackName = (body.rack_name ?? '').trim();
  const level = (body.level ?? '').trim();
  let storlocId = (body.storloc_id ?? '').trim();

  if (!rackName || !level) return c.json({ error: 'Nama Rak dan Level wajib diisi.' }, 400);
  if (!storlocId) {
    const firstSl = await c.env.ALPA1.prepare('SELECT id FROM storlocs WHERE is_active = 1 ORDER BY code LIMIT 1').first<{ id: string }>();
    storlocId = firstSl?.id ?? 'sl-mek';
  }
  if (!RACK_LEVELS.includes(level as (typeof RACK_LEVELS)[number])) {
    return c.json({ error: 'Level rak harus dipilih dari Level 1 sampai Level 6.' }, 400);
  }
  const code = formatRackCode(rackName, level);
  if (code.toLowerCase() === rackName.toLowerCase()) {
    return c.json({ error: 'Kode Rak dan Nama Rak tidak boleh sama.' }, 400);
  }

  const dup = await c.env.ALPA1.prepare('SELECT id, is_active FROM racks WHERE LOWER(code) = ?')
    .bind(code.toLowerCase())
    .first<{ id: string; is_active: number }>();
  if (dup && dup.is_active === 1) return c.json({ error: `Rak "${code}" sudah terdaftar.` }, 409);

  const qrCode = `INVORA:RACK:${code}`;
  if (dup) {
    await c.env.ALPA1.prepare('UPDATE racks SET rack_name = ?, level = ?, storloc_id = ?, qr_code = ?, is_active = 1 WHERE id = ?')
      .bind(rackName, level, storlocId, qrCode, dup.id)
      .run();
    await logDbAudit(c.env, user, 'AKTIFKAN_RAK', 'racks', dup.id, `Aktifkan kembali rak ${code}`);
    return c.json({ ok: true, rack: { id: dup.id, code, rack_name: rackName, level, storloc_id: storlocId, pos_x: 1, pos_y: 1, qr_code: qrCode, is_active: 1 } }, 201);
  }

  const id = `rk-${crypto.randomUUID().slice(0, 8)}`;
  await c.env.ALPA1.prepare(
    'INSERT INTO racks (id, code, rack_name, level, storloc_id, pos_x, pos_y, qr_code, is_active) VALUES (?, ?, ?, ?, ?, 1, 1, ?, 1)'
  )
    .bind(id, code, rackName, level, storlocId, qrCode)
    .run();
  await logDbAudit(c.env, user, 'TAMBAH_RAK', 'racks', id, `Tambah rak ${code}`);

  return c.json({ ok: true, rack: { id, code, rack_name: rackName, level, storloc_id: storlocId, pos_x: 1, pos_y: 1, qr_code: qrCode, is_active: 1 } }, 201);
});

app.put('/api/db/racks/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const id = c.req.param('id');
  const existing = await c.env.ALPA1.prepare('SELECT id, storloc_id FROM racks WHERE id = ? AND is_active = 1')
    .bind(id)
    .first<{ id: string; storloc_id: string }>();
  if (!existing) return c.json({ error: 'Rak tidak ditemukan.' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as { rack_name?: string; level?: string; storloc_id?: string };
  const rackName = (body.rack_name ?? '').trim();
  const level = (body.level ?? '').trim();
  const storlocId = (body.storloc_id ?? '').trim() || existing.storloc_id;

  if (!rackName || !level) return c.json({ error: 'Nama Rak dan Level wajib diisi.' }, 400);
  if (!RACK_LEVELS.includes(level as (typeof RACK_LEVELS)[number])) {
    return c.json({ error: 'Level rak harus dipilih dari Level 1 sampai Level 6.' }, 400);
  }
  const code = formatRackCode(rackName, level);
  const dup = await c.env.ALPA1.prepare('SELECT id FROM racks WHERE LOWER(code) = ? AND id != ? AND is_active = 1')
    .bind(code.toLowerCase(), id)
    .first();
  if (dup) return c.json({ error: `Rak "${code}" sudah terdaftar.` }, 409);

  const qrCode = `INVORA:RACK:${code}`;
  await c.env.ALPA1.prepare('UPDATE racks SET code = ?, rack_name = ?, level = ?, storloc_id = ?, qr_code = ? WHERE id = ?')
    .bind(code, rackName, level, storlocId, qrCode, id)
    .run();
  await logDbAudit(c.env, user, 'EDIT_RAK', 'racks', id, `Edit rak menjadi ${code}`);
  return c.json({ ok: true });
});

app.post('/api/db/racks/import', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { rows?: { rack_name?: string; level?: string; storloc_id?: string }[] };
  if (!Array.isArray(body.rows)) return c.json({ error: 'Data import kosong.' }, 400);

  const existingCodes = new Set(
    (await c.env.ALPA1.prepare('SELECT LOWER(code) as code FROM racks').all<{ code: string }>()).results.map((r) => r.code)
  );
  const stmts: D1PreparedStatement[] = [];
  let inserted = 0;
  let skipped = 0;

  for (const r of body.rows) {
    const rackName = (r.rack_name ?? '').trim();
    const level = (r.level ?? 'Level 1').trim();
    const storlocId = (r.storloc_id ?? 'sl-mek').trim();
    if (!rackName || !RACK_LEVELS.includes(level as (typeof RACK_LEVELS)[number])) {
      skipped += 1;
      continue;
    }
    const code = formatRackCode(rackName, level);
    if (code.toLowerCase() === rackName.toLowerCase() || existingCodes.has(code.toLowerCase())) {
      skipped += 1;
      continue;
    }
    existingCodes.add(code.toLowerCase());
    inserted += 1;
    stmts.push(
      c.env.ALPA1.prepare(
        'INSERT INTO racks (id, code, rack_name, level, storloc_id, pos_x, pos_y, qr_code, is_active) VALUES (?, ?, ?, ?, ?, 1, 1, ?, 1)'
      ).bind(`rk-${crypto.randomUUID().slice(0, 8)}`, code, rackName, level, storlocId, `INVORA:RACK:${code}`)
    );
  }
  if (stmts.length > 0) await c.env.ALPA1.batch(stmts);
  return c.json({ ok: true, inserted, skipped });
});

app.delete('/api/db/racks/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) return c.json({ error: 'Hanya Admin atau Pengawas yang boleh menghapus rak.' }, 403);
  const id = c.req.param('id');
  await c.env.ALPA1.prepare('UPDATE racks SET is_active = 0 WHERE id = ?').bind(id).run();
  await logDbAudit(c.env, user, 'HAPUS_RAK', 'racks', id, `Nonaktifkan rak ${id}`);
  return c.json({ ok: true });
});

// 3. Master Plant (Kode Plant manual = PK unik)
app.post('/api/db/plants', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as Partial<Plant>;
  const code = (body.code ?? '').trim().toUpperCase();
  const name = (body.name ?? '').trim();
  const color = body.color ? normalizeHexColor(body.color) : '#0B5E3B';
  if (!code || !name) return c.json({ error: 'Kode Plant dan Nama Plant wajib diisi.' }, 400);

  const dup = await c.env.ALPA1.prepare('SELECT code, is_active FROM plants WHERE UPPER(code) = ?')
    .bind(code)
    .first<{ code: string; is_active: number }>();
  if (dup && dup.is_active === 1) return c.json({ error: `Kode Plant "${code}" sudah terdaftar (PK unik).` }, 409);

  if (dup) {
    await c.env.ALPA1.prepare('UPDATE plants SET name = ?, color = ?, is_active = 1 WHERE code = ?').bind(name, color, dup.code).run();
    await logDbAudit(c.env, user, 'AKTIFKAN_PLANT', 'plants', dup.code, `Aktifkan kembali Plant ${dup.code}`);
    return c.json({ ok: true, plant: { code: dup.code, name, color } }, 201);
  }

  await c.env.ALPA1.prepare('INSERT INTO plants (code, name, color, is_active) VALUES (?, ?, ?, 1)').bind(code, name, color).run();
  await logDbAudit(c.env, user, 'TAMBAH_PLANT', 'plants', code, `Tambah Plant ${code} — ${name}`);
  return c.json({ ok: true, plant: { code, name, color } }, 201);
});

app.put('/api/db/plants/:code', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (user.page_permissions.database !== 'full') return c.json({ error: 'Akses Database Anda bersifat Read Only atau Tidak Diizinkan.' }, 403);

  const oldCode = decodeURIComponent(c.req.param('code')).trim().toUpperCase();
  const body = (await c.req.json().catch(() => ({}))) as Partial<Plant>;
  const newCode = (body.code ?? oldCode).trim().toUpperCase();
  const name = (body.name ?? '').trim();
  const color = body.color ? normalizeHexColor(body.color) : '#0B5E3B';
  if (!newCode || !name) return c.json({ error: 'Kode Plant dan Nama Plant wajib diisi.' }, 400);

  const existing = await c.env.ALPA1.prepare('SELECT code FROM plants WHERE UPPER(code) = ? AND is_active = 1')
    .bind(oldCode)
    .first<{ code: string }>();
  if (!existing) return c.json({ error: 'Plant tidak ditemukan.' }, 404);

  if (newCode === existing.code.toUpperCase()) {
    await c.env.ALPA1.prepare('UPDATE plants SET name = ?, color = ? WHERE code = ?').bind(name, color, existing.code).run();
    await logDbAudit(c.env, user, 'EDIT_PLANT', 'plants', existing.code, `Edit Plant ${existing.code} — ${name}`);
    return c.json({ ok: true, code: existing.code });
  }

  const dup = await c.env.ALPA1.prepare('SELECT code, is_active FROM plants WHERE UPPER(code) = ?')
    .bind(newCode)
    .first<{ code: string; is_active: number }>();
  if (dup && dup.is_active === 1) {
    return c.json({ error: `Kode Plant "${newCode}" sudah dipakai Plant lain.` }, 409);
  }

  const stmts: D1PreparedStatement[] = [];
  if (dup) {
    stmts.push(
      c.env.ALPA1.prepare('UPDATE plants SET name = ?, color = ?, is_active = 1 WHERE UPPER(code) = ?').bind(name, color, newCode)
    );
  } else {
    stmts.push(
      c.env.ALPA1.prepare('INSERT INTO plants (code, name, color, is_active) VALUES (?, ?, ?, 1)').bind(newCode, name, color)
    );
  }
  stmts.push(
    c.env.ALPA1.prepare('UPDATE materials SET plant_code = ? WHERE UPPER(plant_code) = ?').bind(newCode, existing.code.toUpperCase()),
    c.env.ALPA1.prepare('UPDATE stocks SET plant_code = ? WHERE UPPER(plant_code) = ?').bind(newCode, existing.code.toUpperCase()),
    c.env.ALPA1.prepare('DELETE FROM plants WHERE UPPER(code) = ?').bind(existing.code.toUpperCase())
  );

  await c.env.ALPA1.batch(stmts);
  await logDbAudit(c.env, user, 'EDIT_PLANT', 'plants', newCode, `Edit Kode Plant ${existing.code} -> ${newCode} (${name})`);
  return c.json({ ok: true, code: newCode });
});

app.post('/api/db/plants/import', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { rows?: Partial<Plant>[] };
  if (!Array.isArray(body.rows)) return c.json({ error: 'Data import kosong.' }, 400);
  const existing = new Set((await c.env.ALPA1.prepare('SELECT UPPER(code) as code FROM plants').all<{ code: string }>()).results.map((r) => r.code));
  const stmts: D1PreparedStatement[] = [];
  let inserted = 0;
  let skipped = 0;
  for (const r of body.rows) {
    const code = (r.code ?? '').trim().toUpperCase();
    const name = (r.name ?? '').trim();
    const color = r.color ? normalizeHexColor(r.color) : '#0B5E3B';
    if (!code || !name || existing.has(code)) {
      skipped += 1;
      continue;
    }
    existing.add(code);
    inserted += 1;
    stmts.push(c.env.ALPA1.prepare('INSERT INTO plants (code, name, color, is_active) VALUES (?, ?, ?, 1)').bind(code, name, color));
  }
  if (stmts.length > 0) await c.env.ALPA1.batch(stmts);
  return c.json({ ok: true, inserted, skipped });
});

app.delete('/api/db/plants/:code', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) return c.json({ error: 'Hanya Admin atau Pengawas yang boleh menghapus Plant.' }, 403);
  const code = decodeURIComponent(c.req.param('code')).trim().toUpperCase();
  await c.env.ALPA1.prepare('UPDATE plants SET is_active = 0 WHERE UPPER(code) = ?').bind(code).run();
  await logDbAudit(c.env, user, 'HAPUS_PLANT', 'plants', code, `Nonaktifkan Plant ${code}`);
  return c.json({ ok: true });
});

// 4. Master StorLoc (ID Otomatis, Kode manual unik, Warna, Tanpa Plant)
app.post('/api/db/storlocs', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as Partial<StorLoc>;
  const code = (body.code ?? '').trim().toUpperCase();
  const name = (body.name ?? '').trim();
  const color = normalizeHexColor(body.color);
  if (!code || !name) return c.json({ error: 'Kode StorLoc dan Nama StorLoc wajib diisi.' }, 400);

  const dup = await c.env.ALPA1.prepare('SELECT id, is_active FROM storlocs WHERE UPPER(code) = ?')
    .bind(code)
    .first<{ id: string; is_active: number }>();
  if (dup && dup.is_active === 1) return c.json({ error: `Kode StorLoc "${code}" sudah terdaftar.` }, 409);

  if (dup) {
    await c.env.ALPA1.prepare('UPDATE storlocs SET name = ?, color = ?, is_active = 1 WHERE id = ?')
      .bind(name, color, dup.id)
      .run();
    await logDbAudit(c.env, user, 'AKTIFKAN_STORLOC', 'storlocs', dup.id, `Aktifkan kembali StorLoc ${code}`);
    return c.json({ ok: true, storloc: { id: dup.id, code, name, color } }, 201);
  }

  const id = `sl-${crypto.randomUUID().slice(0, 8)}`;
  await c.env.ALPA1.prepare('INSERT INTO storlocs (id, code, name, color, is_active) VALUES (?, ?, ?, ?, 1)')
    .bind(id, code, name, color)
    .run();
  await logDbAudit(c.env, user, 'TAMBAH_STORLOC', 'storlocs', id, `Tambah StorLoc ${code} — ${name}`);
  return c.json({ ok: true, storloc: { id, code, name, color } }, 201);
});

app.put('/api/db/storlocs/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const id = c.req.param('id');
  const existing = await c.env.ALPA1.prepare('SELECT id FROM storlocs WHERE id = ? AND is_active = 1').bind(id).first();
  if (!existing) return c.json({ error: 'StorLoc tidak ditemukan.' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as Partial<StorLoc>;
  const code = (body.code ?? '').trim().toUpperCase();
  const name = (body.name ?? '').trim();
  const color = normalizeHexColor(body.color);
  if (!code || !name) return c.json({ error: 'Kode StorLoc dan Nama StorLoc wajib diisi.' }, 400);

  const dup = await c.env.ALPA1.prepare('SELECT id FROM storlocs WHERE UPPER(code) = ? AND id != ? AND is_active = 1')
    .bind(code, id)
    .first();
  if (dup) return c.json({ error: `Kode StorLoc "${code}" sudah dipakai.` }, 409);

  await c.env.ALPA1.prepare('UPDATE storlocs SET code = ?, name = ?, color = ? WHERE id = ?')
    .bind(code, name, color, id)
    .run();
  await logDbAudit(c.env, user, 'EDIT_STORLOC', 'storlocs', id, `Edit StorLoc ${code} — ${name}`);
  return c.json({ ok: true });
});

app.post('/api/db/storlocs/import', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { rows?: Partial<StorLoc>[] };
  if (!Array.isArray(body.rows)) return c.json({ error: 'Data import kosong.' }, 400);
  const existing = new Set((await c.env.ALPA1.prepare('SELECT UPPER(code) as code FROM storlocs').all<{ code: string }>()).results.map((r) => r.code));
  const stmts: D1PreparedStatement[] = [];
  let inserted = 0;
  let skipped = 0;
  for (const r of body.rows) {
    const code = (r.code ?? '').trim().toUpperCase();
    const name = (r.name ?? '').trim();
    const color = normalizeHexColor(r.color);
    if (!code || !name || existing.has(code)) {
      skipped += 1;
      continue;
    }
    existing.add(code);
    inserted += 1;
    stmts.push(
      c.env.ALPA1.prepare('INSERT INTO storlocs (id, code, name, color, is_active) VALUES (?, ?, ?, ?, 1)').bind(
        `sl-${crypto.randomUUID().slice(0, 8)}`,
        code,
        name,
        color
      )
    );
  }
  if (stmts.length > 0) await c.env.ALPA1.batch(stmts);
  return c.json({ ok: true, inserted, skipped });
});

app.delete('/api/db/storlocs/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) return c.json({ error: 'Hanya Admin atau Pengawas yang boleh menghapus StorLoc.' }, 403);
  const id = c.req.param('id');
  await c.env.ALPA1.prepare('UPDATE storlocs SET is_active = 0 WHERE id = ?').bind(id).run();
  await logDbAudit(c.env, user, 'HAPUS_STORLOC', 'storlocs', id, `Nonaktifkan StorLoc ${id}`);
  return c.json({ ok: true });
});

// 5. Master Kategori (ID Otomatis)
app.post('/api/db/categories', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { name?: string; color?: string };
  const name = (body.name ?? '').trim();
  const color = body.color ? normalizeHexColor(body.color) : '#0B5E3B';
  if (!name) return c.json({ error: 'Nama kategori wajib diisi.' }, 400);

  const dup = await c.env.ALPA1.prepare('SELECT id, is_active FROM categories WHERE LOWER(name) = ?')
    .bind(name.toLowerCase())
    .first<{ id: string; is_active: number }>();
  if (dup && dup.is_active === 1) return c.json({ error: `Kategori "${name}" sudah ada.` }, 409);

  if (dup) {
    await c.env.ALPA1.prepare('UPDATE categories SET name = ?, color = ?, is_active = 1 WHERE id = ?')
      .bind(name, color, dup.id)
      .run();
    await logDbAudit(c.env, user, 'AKTIFKAN_KATEGORI', 'categories', dup.id, `Aktifkan kembali kategori ${name}`);
    return c.json({ ok: true, category: { id: dup.id, name, color } }, 201);
  }

  const id = `cat-${crypto.randomUUID().slice(0, 8)}`;
  await c.env.ALPA1.prepare('INSERT INTO categories (id, name, color, is_active) VALUES (?, ?, ?, 1)')
    .bind(id, name, color)
    .run();
  await logDbAudit(c.env, user, 'TAMBAH_KATEGORI', 'categories', id, `Tambah kategori ${name}`);
  return c.json({ ok: true, category: { id, name, color } }, 201);
});

app.put('/api/db/categories/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const id = c.req.param('id');
  const existing = await c.env.ALPA1.prepare('SELECT id FROM categories WHERE id = ? AND is_active = 1').bind(id).first();
  if (!existing) return c.json({ error: 'Kategori tidak ditemukan.' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as { name?: string; color?: string };
  const name = (body.name ?? '').trim();
  const color = body.color ? normalizeHexColor(body.color) : '#0B5E3B';
  if (!name) return c.json({ error: 'Nama kategori wajib diisi.' }, 400);

  const dup = await c.env.ALPA1.prepare('SELECT id FROM categories WHERE LOWER(name) = ? AND id != ? AND is_active = 1')
    .bind(name.toLowerCase(), id)
    .first();
  if (dup) return c.json({ error: `Kategori "${name}" sudah ada.` }, 409);

  await c.env.ALPA1.prepare('UPDATE categories SET name = ?, color = ? WHERE id = ?').bind(name, color, id).run();
  await logDbAudit(c.env, user, 'EDIT_KATEGORI', 'categories', id, `Edit kategori menjadi ${name}`);
  return c.json({ ok: true });
});

app.post('/api/db/categories/import', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { rows?: { name?: string; color?: string }[] };
  if (!Array.isArray(body.rows)) return c.json({ error: 'Data import kosong.' }, 400);
  const existing = new Set((await c.env.ALPA1.prepare('SELECT LOWER(name) as name FROM categories').all<{ name: string }>()).results.map((r) => r.name));
  const stmts: D1PreparedStatement[] = [];
  let inserted = 0;
  let skipped = 0;
  for (const r of body.rows) {
    const name = (r.name ?? '').trim();
    const color = r.color ? normalizeHexColor(r.color) : '#0B5E3B';
    if (!name || existing.has(name.toLowerCase())) {
      skipped += 1;
      continue;
    }
    existing.add(name.toLowerCase());
    inserted += 1;
    stmts.push(
      c.env.ALPA1.prepare('INSERT INTO categories (id, name, color, is_active) VALUES (?, ?, ?, 1)').bind(
        `cat-${crypto.randomUUID().slice(0, 8)}`,
        name,
        color
      )
    );
  }
  if (stmts.length > 0) await c.env.ALPA1.batch(stmts);
  return c.json({ ok: true, inserted, skipped });
});

app.delete('/api/db/categories/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) return c.json({ error: 'Hanya Admin atau Pengawas yang boleh menghapus kategori.' }, 403);
  const id = c.req.param('id');
  await c.env.ALPA1.prepare('UPDATE categories SET is_active = 0 WHERE id = ?').bind(id).run();
  await logDbAudit(c.env, user, 'HAPUS_KATEGORI', 'categories', id, `Nonaktifkan kategori ${id}`);
  return c.json({ ok: true });
});

// 6. Database Departement (ID Otomatis, Nama Departement)
app.post('/api/db/departments', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { name?: string };
  const name = (body.name ?? '').trim();
  if (!name) return c.json({ error: 'Nama Departement wajib diisi.' }, 400);

  const dup = await c.env.ALPA1.prepare('SELECT id, is_active FROM departments WHERE LOWER(name) = ?')
    .bind(name.toLowerCase())
    .first<{ id: string; is_active: number }>();
  if (dup && dup.is_active === 1) return c.json({ error: `Departement "${name}" sudah ada.` }, 409);

  if (dup) {
    await c.env.ALPA1.prepare('UPDATE departments SET name = ?, is_active = 1 WHERE id = ?').bind(name, dup.id).run();
    await logDbAudit(c.env, user, 'AKTIFKAN_DEPARTEMENT', 'departments', dup.id, `Aktifkan kembali departement ${name}`);
    return c.json({ ok: true, department: { id: dup.id, name } }, 201);
  }

  const id = `dep-${crypto.randomUUID().slice(0, 8)}`;
  await c.env.ALPA1.prepare('INSERT INTO departments (id, name, is_active) VALUES (?, ?, 1)').bind(id, name).run();
  await logDbAudit(c.env, user, 'TAMBAH_DEPARTEMENT', 'departments', id, `Tambah departement ${name}`);
  return c.json({ ok: true, department: { id, name } }, 201);
});

app.put('/api/db/departments/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const id = c.req.param('id');
  const existing = await c.env.ALPA1.prepare('SELECT id FROM departments WHERE id = ? AND is_active = 1').bind(id).first();
  if (!existing) return c.json({ error: 'Departement tidak ditemukan.' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as { name?: string };
  const name = (body.name ?? '').trim();
  if (!name) return c.json({ error: 'Nama Departement wajib diisi.' }, 400);

  const dup = await c.env.ALPA1.prepare('SELECT id FROM departments WHERE LOWER(name) = ? AND id != ? AND is_active = 1')
    .bind(name.toLowerCase(), id)
    .first();
  if (dup) return c.json({ error: `Departement "${name}" sudah ada.` }, 409);

  await c.env.ALPA1.prepare('UPDATE departments SET name = ? WHERE id = ?').bind(name, id).run();
  await logDbAudit(c.env, user, 'EDIT_DEPARTEMENT', 'departments', id, `Edit departement menjadi ${name}`);
  return c.json({ ok: true });
});

app.post('/api/db/departments/import', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  const body = (await c.req.json().catch(() => ({}))) as { rows?: { name?: string }[] };
  if (!Array.isArray(body.rows)) return c.json({ error: 'Data import kosong.' }, 400);
  const existing = new Set((await c.env.ALPA1.prepare('SELECT LOWER(name) as name FROM departments').all<{ name: string }>()).results.map((r) => r.name));
  const stmts: D1PreparedStatement[] = [];
  let inserted = 0;
  let skipped = 0;
  for (const r of body.rows) {
    const name = (r.name ?? '').trim();
    if (!name || existing.has(name.toLowerCase())) {
      skipped += 1;
      continue;
    }
    existing.add(name.toLowerCase());
    inserted += 1;
    stmts.push(c.env.ALPA1.prepare('INSERT INTO departments (id, name, is_active) VALUES (?, ?, 1)').bind(`dep-${crypto.randomUUID().slice(0, 8)}`, name));
  }
  if (stmts.length > 0) await c.env.ALPA1.batch(stmts);
  return c.json({ ok: true, inserted, skipped });
});

app.delete('/api/db/departments/:id', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) return c.json({ error: 'Hanya Admin atau Pengawas yang boleh menghapus departement.' }, 403);
  const id = c.req.param('id');
  await c.env.ALPA1.prepare('UPDATE departments SET is_active = 0 WHERE id = ?').bind(id).run();
  await logDbAudit(c.env, user, 'HAPUS_DEPARTEMENT', 'departments', id, `Nonaktifkan departement ${id}`);
  return c.json({ ok: true });
});

// 7. Database User (Hanya Admin & Pengawas)
app.get('/api/db/users', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) return c.json({ error: 'Hanya Admin atau Pengawas yang dapat mengakses Database User.' }, 403);
  const rows = await c.env.ALPA1.prepare('SELECT nik, name, role, email, page_permissions_json, is_active, created_at FROM users WHERE is_active = 1 ORDER BY nik').all<UserDbRow>();
  return c.json({
    ok: true,
    users: rows.results.map(({ page_permissions_json, ...u }) => ({
      ...u,
      page_permissions: parsePagePermissions(page_permissions_json),
    })),
  });
});

app.post('/api/db/users', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) return c.json({ error: 'Hanya Admin atau Pengawas yang dapat menambah User.' }, 403);

  const body = (await c.req.json().catch(() => ({}))) as {
    nik?: string;
    name?: string;
    role?: StaffRole;
    email?: string;
    password?: string;
    page_permissions?: Partial<PagePermissions>;
    must_change_password?: boolean;
  };
  const nik = (body.nik ?? '').trim();
  const name = (body.name ?? '').trim();
  const role = body.role ?? 'operator';
  const rawEmail = (body.email ?? '').trim();
  const email = rawEmail ? normalizeEmailInput(rawEmail) : null;
  const password = body.password ?? '';
  const pagePermissions = parsePagePermissions(body.page_permissions);
  const pagePermissionsJson = JSON.stringify(pagePermissions);
  const mustChange = body.must_change_password === false ? 0 : 1;

  if (!nik || !name || !password || !isStrongPassword(password)) {
    return c.json(
      { error: 'NIK, Nama, Role, dan Password (minimal 8 karakter, kombinasi huruf & angka) wajib diisi.' },
      400
    );
  }
  if (rawEmail && !email) {
    return c.json({ error: 'Format email tidak valid.' }, 400);
  }
  if (!['operator', 'admin', 'pengawas'].includes(role)) {
    return c.json({ error: 'Role tidak valid.' }, 400);
  }

  const dup = await c.env.ALPA1.prepare('SELECT nik, is_active FROM users WHERE nik = ?')
    .bind(nik)
    .first<{ nik: string; is_active: number }>();
  if (dup && dup.is_active === 1) return c.json({ error: `NIK "${nik}" sudah terdaftar (PK unik).` }, 409);

  const hash = await hashPassword(password);
  if (dup) {
    await c.env.ALPA1.prepare(
      'UPDATE users SET name = ?, role = ?, email = ?, password_hash = ?, page_permissions_json = ?, token_version = token_version + 1, must_change_password = ?, is_active = 1 WHERE nik = ?'
    )
      .bind(name, role, email, hash, pagePermissionsJson, mustChange, nik)
      .run();
    await logDbAudit(c.env, user, 'AKTIFKAN_USER', 'users', nik, `Aktifkan kembali user ${nik} (${name})`);
    return c.json(
      { ok: true, user: { nik, name, role, email, is_active: 1, must_change_password: mustChange, page_permissions: pagePermissions } },
      201
    );
  }

  await c.env.ALPA1.prepare(
    'INSERT INTO users (nik, name, role, email, password_hash, page_permissions_json, token_version, must_change_password, is_active) VALUES (?, ?, ?, ?, ?, ?, 1, ?, 1)'
  )
    .bind(nik, name, role, email, hash, pagePermissionsJson, mustChange)
    .run();
  await logDbAudit(c.env, user, 'TAMBAH_USER', 'users', nik, `Tambah user ${nik} (${name} — ${role})`);

  return c.json(
    { ok: true, user: { nik, name, role, email, is_active: 1, must_change_password: mustChange, page_permissions: pagePermissions } },
    201
  );
});

app.put('/api/db/users/:nik', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) return c.json({ error: 'Hanya Admin atau Pengawas yang dapat mengedit User.' }, 403);

  const targetNik = decodeURIComponent(c.req.param('nik')).trim();
  const existing = await c.env.ALPA1.prepare('SELECT nik, page_permissions_json, token_version FROM users WHERE nik = ? AND is_active = 1')
    .bind(targetNik)
    .first<{ nik: string; page_permissions_json?: string | null; token_version?: number }>();
  if (!existing) return c.json({ error: 'User tidak ditemukan.' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as {
    name?: string;
    role?: StaffRole;
    email?: string;
    password?: string;
    page_permissions?: Partial<PagePermissions>;
  };
  const name = (body.name ?? '').trim();
  const role = body.role ?? 'operator';
  const rawEmail = (body.email ?? '').trim();
  const email = rawEmail ? normalizeEmailInput(rawEmail) : null;
  const password = (body.password ?? '').trim();
  const pagePermissions = body.page_permissions
    ? parsePagePermissions(body.page_permissions)
    : parsePagePermissions(existing.page_permissions_json);

  if (!name) return c.json({ error: 'Nama Operator / User wajib diisi.' }, 400);
  if (rawEmail && !email) return c.json({ error: 'Format email tidak valid.' }, 400);
  if (!['operator', 'admin', 'pengawas'].includes(role)) return c.json({ error: 'Role tidak valid.' }, 400);
  if (targetNik === user.nik && role === 'operator') {
    return c.json({ error: 'Tidak dapat menurunkan role akun yang sedang Anda gunakan.' }, 400);
  }
  if (targetNik === user.nik && pagePermissions.database !== 'full') {
    return c.json({ error: 'Tidak dapat menonaktifkan atau membatasi akses Full Database pada akun Anda sendiri.' }, 400);
  }
  if (password && !isStrongPassword(password)) {
    return c.json({ error: 'Password baru minimal 8 karakter dan wajib mengandung kombinasi huruf serta angka.' }, 400);
  }

  const pagePermissionsJson = JSON.stringify(pagePermissions);
  const nextVer = (existing.token_version ?? 1) + 1;
  if (password) {
    const hash = await hashPassword(password);
    await c.env.ALPA1.prepare(
      'UPDATE users SET name = ?, role = ?, email = ?, password_hash = ?, page_permissions_json = ?, token_version = ?, must_change_password = ? WHERE nik = ?'
    )
      .bind(name, role, email, hash, pagePermissionsJson, nextVer, targetNik === user.nik ? 0 : 1, targetNik)
      .run();
  } else {
    await c.env.ALPA1.prepare('UPDATE users SET name = ?, role = ?, email = ?, page_permissions_json = ?, token_version = ? WHERE nik = ?')
      .bind(name, role, email, pagePermissionsJson, nextVer, targetNik)
      .run();
  }

  if (targetNik === user.nik) {
    const freshToken = await createSessionToken(
      { nik: user.nik, name, role, ver: nextVer },
      c.env.SESSION_SECRET,
      isLocalDevUrl(c.req.url)
    );
    c.header('Set-Cookie', buildSessionCookie(freshToken, c.req.url));
  }

  await logDbAudit(c.env, user, 'EDIT_USER', 'users', targetNik, `Edit user ${targetNik} (${name} — ${role})`);
  return c.json({ ok: true });
});

app.post('/api/db/users/import', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) return c.json({ error: 'Hanya Admin atau Pengawas yang dapat mengimport User.' }, 403);

  const body = (await c.req.json().catch(() => ({}))) as {
    rows?: { nik?: string; name?: string; role?: string; password?: string }[];
  };
  if (!Array.isArray(body.rows)) return c.json({ error: 'Data import kosong.' }, 400);

  const existing = new Set((await c.env.ALPA1.prepare('SELECT nik FROM users').all<{ nik: string }>()).results.map((r) => r.nik));
  const stmts: D1PreparedStatement[] = [];
  let inserted = 0;
  let skipped = 0;

  for (const r of body.rows) {
    const nik = String(r.nik ?? '').trim();
    const name = String(r.name ?? '').trim();
    const roleRaw = String(r.role ?? 'operator').trim().toLowerCase();
    const role: StaffRole = roleRaw === 'pengawas' ? 'pengawas' : roleRaw === 'admin' ? 'admin' : 'operator';
    const password = String(r.password ?? 'operator123');
    if (!nik || !name || existing.has(nik)) {
      skipped += 1;
      continue;
    }
    existing.add(nik);
    inserted += 1;
    const hash = await hashPassword(password);
    stmts.push(c.env.ALPA1.prepare('INSERT INTO users (nik, name, role, password_hash, is_active) VALUES (?, ?, ?, ?, 1)').bind(nik, name, role, hash));
  }
  if (stmts.length > 0) await c.env.ALPA1.batch(stmts);
  return c.json({ ok: true, inserted, skipped });
});

app.delete('/api/db/users/:nik', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) return c.json({ error: 'Hanya Admin atau Pengawas yang dapat menghapus User.' }, 403);
  const targetNik = decodeURIComponent(c.req.param('nik')).trim();
  if (targetNik === user.nik) return c.json({ error: 'Tidak dapat menghapus akun yang sedang digunakan.' }, 400);
  await c.env.ALPA1.prepare('UPDATE users SET is_active = 0, token_version = token_version + 1 WHERE nik = ?').bind(targetNik).run();
  await logDbAudit(c.env, user, 'HAPUS_USER', 'users', targetNik, `Nonaktifkan user ${targetNik}`);
  return c.json({ ok: true });
});

// 8. Hapus Massal (Tandai Banyak Data) untuk 7 Tabel Database
const BULK_DELETE_TABLE_MAP: Record<string, { table: string; pk: string }> = {
  materials: { table: 'materials', pk: 'id' },
  racks: { table: 'racks', pk: 'id' },
  plants: { table: 'plants', pk: 'code' },
  storlocs: { table: 'storlocs', pk: 'id' },
  categories: { table: 'categories', pk: 'id' },
  departments: { table: 'departments', pk: 'id' },
  users: { table: 'users', pk: 'nik' },
};

app.post('/api/db/:entity/bulk-delete', async (c) => {
  const user = await getActiveSessionUser(c);
  if (!user) return c.json({ error: 'Belum masuk.' }, 401);
  if (!isSupervisorRole(user.role)) {
    return c.json({ error: 'Hanya Admin atau Pengawas yang boleh melakukan hapus massal.' }, 403);
  }

  const entity = c.req.param('entity');
  const meta = BULK_DELETE_TABLE_MAP[entity];
  if (!meta) return c.json({ error: 'Entitas database tidak dikenal.' }, 404);

  const body = (await c.req.json().catch(() => ({}))) as { ids?: string[] };
  if (!Array.isArray(body.ids) || body.ids.length === 0) {
    return c.json({ error: 'Pilih minimal 1 data yang ditandai untuk dihapus.' }, 400);
  }

  const uniqueIds = Array.from(new Set(body.ids.map((id) => String(id).trim()).filter(Boolean)));
  let targetIds = uniqueIds;
  let skippedSelf = false;

  if (entity === 'users') {
    if (uniqueIds.includes(user.nik)) {
      skippedSelf = true;
      targetIds = uniqueIds.filter((id) => id !== user.nik);
    }
    if (targetIds.length === 0) {
      return c.json({ error: 'Tidak dapat menghapus akun yang sedang digunakan.' }, 400);
    }
  }

  const stmts = targetIds.map((id) =>
    c.env.ALPA1.prepare(`UPDATE ${meta.table} SET is_active = 0 WHERE ${meta.pk} = ?`).bind(id)
  );
  await c.env.ALPA1.batch(stmts);
  await logDbAudit(
    c.env,
    user,
    `HAPUS_MASSAL_${entity.toUpperCase()}`,
    meta.table,
    targetIds.join(',').slice(0, 120),
    `Hapus massal ${targetIds.length} data dari ${meta.table}`
  );
  return c.json({ ok: true, deletedCount: targetIds.length, skippedSelf });
});

export default app;
