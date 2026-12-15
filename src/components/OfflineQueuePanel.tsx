import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Clock,
  RefreshCw,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { ClayButton } from './clay/ClayButton';
import { ClayCard } from './clay/ClayCard';
import { useInvora } from '../lib/store';
import type { SyncQueueItem } from '../lib/offlineDb';

interface OfflineQueuePanelProps {
  /** If true, hides the panel completely when there are no pending items */
  hideWhenEmpty?: boolean;
  /** Compact mode for embedding in TransactionsPage */
  compact?: boolean;
}

interface ParsedTxItem {
  materialId?: string;
  rackId?: string;
  qty?: number;
  uom?: string;
}

interface ParsedPayload {
  notes?: string;
  reason?: string;
  receiverName?: string;
  picName?: string;
  noMesin?: string;
  noSpk?: string;
  departmentName?: string;
  items?: ParsedTxItem[];
}

function formatWibTime(iso?: string | null): string {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const OfflineQueuePanel: React.FC<OfflineQueuePanelProps> = ({
  hideWhenEmpty = false,
  compact = false,
}) => {
  const {
    pendingSyncItems,
    isOnline,
    isSyncing,
    materials,
    racks,
    syncAllQueue,
    syncQueueItemById,
    deleteQueueItem,
    confirmAction,
  } = useInvora();

  const [expanded, setExpanded] = useState(true);
  const [syncingItemId, setSyncingItemId] = useState<number | null>(null);

  const materialMap = useMemo(
    () => new Map(materials.map((m) => [m.id, m])),
    [materials]
  );
  const rackMap = useMemo(
    () => new Map(racks.map((r) => [r.id, r])),
    [racks]
  );

  if (hideWhenEmpty && pendingSyncItems.length === 0) {
    return null;
  }

  const parsePayload = (item: SyncQueueItem): ParsedPayload | null => {
    try {
      return JSON.parse(item.payloadJson) as ParsedPayload;
    } catch {
      return null;
    }
  };

  const handleSyncSingle = async (item: SyncQueueItem) => {
    if (item.id === undefined) return;
    setSyncingItemId(item.id);
    try {
      await syncQueueItemById(item.id);
    } finally {
      setSyncingItemId(null);
    }
  };

  const handleDeleteSingle = async (item: SyncQueueItem) => {
    if (item.id === undefined) return;
    const ok = await confirmAction({
      title: 'Hapus Antrean Lokal?',
      message: `Data "${item.kind}" yang disimpan lokal pada ${formatWibTime(item.createdAt)} akan dihapus permanen dan tidak akan dikirim ke database D1.`,
      confirmLabel: 'Ya, Hapus',
      cancelLabel: 'Batal',
      danger: true,
    });
    if (ok) {
      await deleteQueueItem(item.id);
    }
  };

  return (
    <ClayCard
      className={`border-2 ${
        pendingSyncItems.length > 0
          ? 'border-amber-400/70 bg-amber-50/60 dark:bg-amber-950/20'
          : 'border-emerald-200/70'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl ${
              pendingSyncItems.length > 0
                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {isOnline ? <CloudUpload className="h-5 w-5" /> : <WifiOff className="h-5 w-5" />}
          </div>
          <div>
            <h3 className="text-sm font-bold text-[var(--text-primary)]">
              Antrean Transaksi Lokal ({pendingSyncItems.length})
            </h3>
            <p className="text-xs text-[var(--text-secondary)]">
              {pendingSyncItems.length > 0
                ? isOnline
                  ? 'Tersimpan lokal saat sinyal buruk. Klik "Update Semua ke D1" untuk sinkronisasi manual.'
                  : 'Perangkat sedang offline. Data aman di perangkat dan bisa diupdate saat sinyal normal.'
                : 'Semua transaksi lokal sudah tersinkronisasi ke database D1.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {pendingSyncItems.length > 0 && (
            <ClayButton
              variant="primary"
              size="sm"
              disabled={!isOnline || isSyncing}
              onClick={() => void syncAllQueue()}
              className="flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Menyinkronkan...' : 'Update Semua ke D1'}</span>
            </ClayButton>
          )}
          {pendingSyncItems.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-black/10 bg-white/70 text-[var(--text-secondary)] hover:bg-white dark:border-white/10 dark:bg-white/5"
              aria-label={expanded ? 'Tutup daftar antrean' : 'Buka daftar antrean'}
            >
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {pendingSyncItems.length > 0 && expanded && (
        <div className={`mt-3 space-y-2.5 ${compact ? 'max-h-80 overflow-y-auto pr-1' : ''}`}>
          {pendingSyncItems.map((item) => {
            const payload = parsePayload(item);
            const isItemSyncing = syncingItemId === item.id;
            return (
              <div
                key={item.id ?? item.createdAt}
                className="rounded-xl border border-black/10 bg-white/90 p-3 shadow-sm dark:border-white/10 dark:bg-slate-900/70"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300">
                        {item.kind}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)]">
                        <Clock className="h-3 w-3" />
                        {formatWibTime(item.createdAt)}
                      </span>
                      {(item.retryCount ?? 0) > 0 && (
                        <span className="text-[11px] text-[var(--text-secondary)]">
                          • Percobaan: {item.retryCount}x
                        </span>
                      )}
                    </div>

                    {payload && (
                      <div className="space-y-1 text-xs text-[var(--text-primary)]">
                        {(payload.receiverName || payload.picName || payload.noMesin || payload.noSpk) && (
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[var(--text-secondary)]">
                            {payload.receiverName && <span>Penerima: <strong>{payload.receiverName}</strong></span>}
                            {payload.picName && <span>PIC: <strong>{payload.picName}</strong></span>}
                            {payload.noMesin && <span>Mesin: <strong>{payload.noMesin}</strong></span>}
                            {payload.noSpk && <span>SPK: <strong>{payload.noSpk}</strong></span>}
                          </div>
                        )}

                        {Array.isArray(payload.items) && payload.items.length > 0 && (
                          <ul className="mt-1 space-y-0.5 pl-3 list-disc">
                            {payload.items.map((line, idx) => {
                              const mat = line.materialId ? materialMap.get(line.materialId) : undefined;
                              const rack = line.rackId ? rackMap.get(line.rackId) : undefined;
                              return (
                                <li key={`${line.materialId ?? idx}-${idx}`}>
                                  <span className="font-medium">
                                    {mat ? `${mat.code} — ${mat.name}` : line.materialId || 'Material'}
                                  </span>
                                  {rack ? ` (Rak ${rack.code})` : ''}
                                  {' · '}
                                  <strong>
                                    {line.qty ?? 0} {line.uom || mat?.uom || ''}
                                  </strong>
                                </li>
                              );
                            })}
                          </ul>
                        )}

                        {(payload.notes || payload.reason) && (
                          <p className="text-[var(--text-secondary)]">
                            Catatan: {payload.notes || payload.reason}
                          </p>
                        )}
                      </div>
                    )}

                    {item.lastError && (
                      <div className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-red-500/10 px-2.5 py-1.5 text-xs text-red-700 dark:text-red-300">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{item.lastError}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <ClayButton
                      variant="primary"
                      size="sm"
                      disabled={!isOnline || isSyncing || isItemSyncing}
                      onClick={() => void handleSyncSingle(item)}
                      className="flex items-center gap-1 text-xs"
                    >
                      <CloudUpload className={`h-3.5 w-3.5 ${isItemSyncing ? 'animate-pulse' : ''}`} />
                      <span>{isItemSyncing ? 'Mengirim...' : 'Update ke D1'}</span>
                    </ClayButton>
                    <button
                      type="button"
                      disabled={isSyncing || isItemSyncing}
                      onClick={() => void handleDeleteSingle(item)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 disabled:opacity-50 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400"
                      title="Hapus item antrean lokal"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </ClayCard>
  );
};
