import Dexie, { type Table } from 'dexie';
import type {
  AppUser,
  AuditLog,
  BonanHeader,
  Category,
  Department,
  Material,
  MaterialLabel,
  Plant,
  Rack,
  StockRecord,
  StockTransaction,
  StorLoc,
} from '../types/invora';

export interface KvEntry {
  key: string;
  value: string;
}

export interface SyncQueueItem {
  id?: number;
  kind: string;
  endpoint: string;
  method: 'POST';
  payloadJson: string;
  createdAt: string;
  lastError?: string | null;
  lastAttemptAt?: string | null;
  retryCount?: number;
}

export interface RecentSearchItem {
  id: string;
  query: string;
  materialId?: string;
  searchedAt: string;
}

export interface FavoriteItem {
  materialId: string;
  addedAt: string;
}

class InvoraOfflineDB extends Dexie {
  kv!: Table<KvEntry, string>;
  users!: Table<AppUser, string>;
  plants!: Table<Plant, string>;
  storlocs!: Table<StorLoc, string>;
  categories!: Table<Category, string>;
  departments!: Table<Department, string>;
  racks!: Table<Rack, string>;
  materials!: Table<Material, string>;
  stocks!: Table<StockRecord, string>;
  bonans!: Table<BonanHeader, string>;
  transactions!: Table<StockTransaction, string>;
  labels!: Table<MaterialLabel, string>;
  auditLogs!: Table<AuditLog, string>;
  syncQueue!: Table<SyncQueueItem, number>;
  recentSearches!: Table<RecentSearchItem, string>;
  favorites!: Table<FavoriteItem, string>;

  constructor() {
    super('invora_offline_v3');
    this.version(1).stores({
      kv: 'key',
      users: 'nik, name, role',
      plants: 'code',
      storlocs: 'id, code',
      categories: 'id, name',
      departments: 'id, name',
      racks: 'id, code, storloc_id, qr_code',
      materials: 'id, code, category_id, plant_code, default_storloc_id',
      stocks: 'id, material_id, storloc_id, rack_id, [material_id+storloc_id+rack_id]',
      bonans: 'no_bonan, created_at',
      transactions: 'id, client_tx_id, material_id, no_bonan, created_at',
      labels: 'id, qr_token, material_id, printed_at',
      auditLogs: 'id, created_at',
      syncQueue: '++id, kind, createdAt',
      recentSearches: 'id, searchedAt',
      favorites: 'materialId, addedAt',
    });
  }
}

export const offlineDb = new InvoraOfflineDB();
