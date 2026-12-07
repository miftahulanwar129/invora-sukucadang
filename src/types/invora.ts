export type StaffRole = 'operator' | 'admin' | 'pengawas';
export type UserRole = 'guest' | StaffRole;

export type PageKey = 'home' | 'binloc' | 'transactions' | 'handover' | 'labels' | 'database' | 'profile' | 'more';
export type PageAccessLevel = 'none' | 'read' | 'full';
export type PagePermissions = Record<PageKey, PageAccessLevel>;

export type HandoverStatus = 'BELUM CLOSE' | '1' | '2' | '3' | '4';
export const HANDOVER_STATUS_OPTIONS: HandoverStatus[] = ['BELUM CLOSE', '1', '2', '3', '4'];

export const PAGE_ACCESS_LABELS: Record<PageAccessLevel, string> = {
  none: 'Tidak Diizinkan',
  read: 'Read Only',
  full: 'Full Akses',
};

export const PAGE_PERMISSION_LABELS: { key: PageKey; label: string }[] = [
  { key: 'home', label: 'Beranda' },
  { key: 'binloc', label: 'BIN Loc' },
  { key: 'transactions', label: 'Transaksi' },
  { key: 'handover', label: 'Data Penyerahan' },
  { key: 'labels', label: 'Label & QR' },
  { key: 'database', label: 'Database' },
  { key: 'profile', label: 'Profil Saya' },
  { key: 'more', label: 'Lainnya' },
];

export const DEFAULT_GUEST_PAGES: PagePermissions = {
  home: 'read',
  binloc: 'read',
  transactions: 'none',
  handover: 'none',
  labels: 'none',
  database: 'none',
  profile: 'full',
  more: 'read',
};

export const DEFAULT_STAFF_PAGES: PagePermissions = {
  home: 'full',
  binloc: 'full',
  transactions: 'full',
  handover: 'full',
  labels: 'full',
  database: 'full',
  profile: 'full',
  more: 'full',
};

export function normalizePageAccessLevel(val: unknown, fallback: PageAccessLevel = 'full'): PageAccessLevel {
  if (val === 'none' || val === 'read' || val === 'full') return val;
  if (val === false) return 'none';
  if (val === true) return 'full';
  return fallback;
}

export function normalizePagePermissions(
  raw: unknown,
  baseDefaults: PagePermissions = DEFAULT_STAFF_PAGES
): PagePermissions {
  const base: PagePermissions = { ...baseDefaults };
  if (!raw) return base;
  let obj: Record<string, unknown> | null = null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') obj = parsed as Record<string, unknown>;
    } catch {
      return base;
    }
  } else if (typeof raw === 'object') {
    obj = raw as Record<string, unknown>;
  }
  if (!obj) return base;
  const keys: PageKey[] = ['home', 'binloc', 'transactions', 'handover', 'labels', 'database', 'profile', 'more'];
  for (const k of keys) {
    if (k in obj) {
      base[k] = normalizePageAccessLevel(obj[k], base[k]);
    }
  }
  return base;
}

export function canViewPage(access: PagePermissions, key: PageKey): boolean {
  return access[key] !== 'none';
}

export function canEditPage(access: PagePermissions, key: PageKey): boolean {
  return access[key] === 'full';
}

export type TxType = 'IN' | 'OUT' | 'MUTATION' | 'RETURN' | 'ADJUST' | 'UNDO';

export interface AppUser {
  nik: string;
  name: string;
  role: StaffRole;
  email?: string | null;
  is_active: number;
  page_permissions?: PagePermissions;
  must_change_password?: number;
  created_at?: string;
}

export interface Plant {
  code: string; // Primary Key manual (tidak boleh duplikat)
  name: string;
  color: string; // Kode warna hex (mis. #0B5E3B)
}

export interface StorLoc {
  id: string; // ID Otomatis
  code: string; // Kode manual unik
  name: string;
  color: string; // Kode warna hex (mis. #2E7D32)
}

export interface Category {
  id: string; // ID Otomatis
  name: string;
  color: string; // Kode warna hex (mis. #0B5E3B)
}

export interface Department {
  id: string; // ID Otomatis
  name: string;
}

export const RACK_LEVELS = [
  'Level 1',
  'Level 2',
  'Level 3',
  'Level 4',
  'Level 5',
  'Level 6',
] as const;

export interface Rack {
  id: string;
  code: string; // Otomatis: `${rack_name}${levelNum}` (mis. A1 = Rak A, Level 1)
  rack_name: string;
  level: string;
  storloc_id: string;
  pos_x: number;
  pos_y: number;
  qr_code: string;
  is_active: number;
}

export interface Material {
  id: string;
  code: string; // Unik
  name: string;
  unit: string;
  aliases: string[];
  category_id: string;
  plant_code: string;
  default_storloc_id: string;
  min_stock: number | null; // Kondisional (opsional)
  max_stock: number | null; // Kondisional (opsional)
  is_active: number;
}

export interface StockRecord {
  id: string;
  material_id: string;
  storloc_id: string;
  rack_id: string;
  plant_code: string;
  qty: number;
  updated_at?: string;
}

export interface BonanItem {
  id: string;
  no_bonan: string;
  material_id: string;
  rack_id: string;
  storloc_id: string;
  plant_code: string;
  qty_out: number;
  qty_returned: number;
  handover_status?: HandoverStatus;
  handover_date?: string | null;
}

export interface BonanHeader {
  no_bonan: string;
  no_mesin: string;
  no_spk: string;
  department_id?: string | null;
  department_name: string;
  receiver_name: string;
  pic_name: string;
  reason: string;
  operator_nik: string;
  operator_name: string;
  created_at: string;
  items: BonanItem[];
}

export interface StockTransaction {
  id: string;
  client_tx_id?: string | null;
  tx_type: TxType;
  material_id: string;
  from_storloc_id?: string | null;
  from_rack_id?: string | null;
  to_storloc_id?: string | null;
  to_rack_id?: string | null;
  plant_code?: string | null;
  qty: number;
  stock_before: number;
  stock_after: number;
  reason: string;
  no_bonan?: string | null;
  no_mesin?: string | null;
  no_spk?: string | null;
  department_name?: string | null;
  receiver_name?: string | null;
  pic_name?: string | null;
  operator_nik: string;
  operator_name: string;
  supervisor_verified: number;
  ref_tx_id?: string | null;
  is_undone?: number;
  created_at: string;
  sync_status?: 'synced' | 'pending';
}

export interface MaterialLabel {
  id: string;
  qr_token: string;
  material_id: string;
  material_code: string;
  material_name: string;
  rack_id?: string | null;
  rack_code?: string | null;
  storloc_id: string;
  storloc_code: string;
  storloc_name: string;
  plant_code: string;
  qty: number;
  requester_name: string;
  notes: string;
  operator_nik: string;
  operator_name: string;
  printed_at: string;
  sync_status?: 'synced' | 'pending';
}

export interface AuditLog {
  id: string;
  actor_nik: string;
  actor_name: string;
  action: string;
  entity: string;
  entity_id: string;
  summary: string;
  created_at: string;
}

export interface SnapshotPayload {
  users: AppUser[];
  plants: Plant[];
  storlocs: StorLoc[];
  categories: Category[];
  departments: Department[];
  racks: Rack[];
  materials: Material[];
  stocks: StockRecord[];
  bonans: BonanHeader[];
  transactions: StockTransaction[];
  labels: MaterialLabel[];
  auditLogs: AuditLog[];
  serverTime?: string;
}

export interface TxBatchLineInput {
  materialId: string;
  rackId: string;
  storlocId: string;
  plantCode: string;
  qty: number;
}

export interface CreateLabelItemInput {
  materialId: string;
  rackId?: string;
  storlocId?: string;
  plantCode?: string;
  qty?: number;
  requesterName?: string;
  notes?: string;
}

export interface CreateLabelBatchInput {
  items: CreateLabelItemInput[];
}

export type StockHealthStatus = 'aman' | 'menipis' | 'habis' | 'overstock';

export type DbKey =
  | 'ALPA1'
  | 'ALPA2'
  | 'ALPA3'
  | 'ALPA4'
  | 'ALPA5'
  | 'ALPA6'
  | 'ALPA7'
  | 'ALPA8'
  | 'ALPA9'
  | 'ALPA10';

export type DbGroup = 'label' | 'transaksi' | 'penyerahan';

export interface RotationConfig {
  group_name: DbGroup;
  active_db: DbKey;
  previous_db: DbKey | null;
  pending_reset_db: DbKey | null;
  cycle_dbs_json: string;
  warn_threshold_pct: number;
  full_threshold_pct: number;
  max_db_bytes: number;
  last_rotated_at: string | null;
  updated_by_nik: string | null;
  updated_at: string;
}

export interface DbStorageInfo {
  dbKey: DbKey;
  group: DbGroup | 'inti';
  role: 'core' | 'active' | 'previous' | 'pending_reset' | 'standby';
  sizeBytes: number;
  maxBytes: number;
  usagePct: number;
  rowCount: number;
  status: 'ok' | 'warning' | 'critical';
  archiveReady: boolean;
}

export interface ArchiveRecord {
  id: string;
  group_name: DbGroup | 'backup_alpa1';
  target_db: DbKey;
  file_name: string;
  file_format: string;
  row_count: number;
  size_bytes: number;
  period_start: string | null;
  period_end: string | null;
  summary_saved: number;
  status: 'DOWNLOADED' | 'RESET_DONE';
  downloaded_by_nik: string;
  downloaded_by_name: string;
  downloaded_at: string;
  reset_at: string | null;
  reset_by_nik: string | null;
}

export interface SupervisorAuditLog {
  id: string;
  supervisor_nik: string;
  supervisor_name: string;
  action: string;
  target_db: DbKey | null;
  entity: string;
  entity_id: string;
  summary: string;
  pin_verified: number;
  created_at: string;
}

export interface SupervisorStoragePayload {
  databases: DbStorageInfo[];
  rotations: RotationConfig[];
  totalBytes: number;
  totalMaxBytes: number;
  totalUsagePct: number;
  pendingQueueCount: number;
  monthlySummaryCount: number;
  archives: ArchiveRecord[];
  supervisorAudits: SupervisorAuditLog[];
}
