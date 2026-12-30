import {
  AssetRecord,
  BrandKit,
  CanvasFormatId,
  DemoPhotoItem,
  EditorialStatus,
  ProjectAudioConfig,
  ProjectCaptionData,
  ProjectRecord,
  SavedSticker,
  StoryDoc,
  UserTemplate,
} from '../types/studio';

export const DB_NAME = 'StoryLabStudioDB_v3';
export const DB_VERSION = 2;

export const STORES = {
  workspace: 'workspace',
  assets: 'assets',
  stickers: 'stickers',
  templates: 'templates',
  projects: 'projects',
} as const;

export const LS_KEYS = {
  workspace: 'sl_v3_workspace',
  projects: 'sl_v3_projects',
  stickers: 'sl_v3_stickers',
  templates: 'sl_v3_templates',
  revision: 'sl_v3_rev',
  tombstones: 'sl_v3_tombstones',
} as const;

/**
 * Storage consistency & reconciliation contract:
 * - Primary source of truth: IndexedDB (`StoryLabStudioDB_v3`).
 * - Fallback store (when IndexedDB fails): `localStorage` (`sl_v3_*`), only for JSON metadata
 *   (workspace, projects, stickers, templates) — binary assets never silently degrade to localStorage.
 * - Versioning: every write stamps a strictly monotonic `_storageRev` integer (persisted in
 *   `sl_v3_rev` and tracked in memory). Legacy records without `_storageRev` are compared via
 *   `(updatedAt ?? createdAt ?? 0) * 1000`.
 * - Read & Reconciliation: `loadWorkspaceDB`, `loadAllProjectsDB`, `loadAllStickersDB`, and
 *   `loadAllTemplatesDB` ALWAYS read BOTH IndexedDB and `localStorage` (plus deletion tombstones),
 *   pick the highest `_storageRev` per key/id, and reconcile newer `localStorage` entries back into
 *   IndexedDB once IndexedDB is reachable again.
 * - Write guarantee: `save*DB` only returns `{ ok: true }` after IndexedDB commits OR after
 *   `localStorage` write + immediate readback verification confirms the exact `_storageRev` is readable.
 */
export interface VersionedStorageMeta {
  _storageRev?: number;
}

export interface WorkspacePayload extends VersionedStorageMeta {
  key: 'main';
  activeProjectId?: string;
  canvasFormat?: CanvasFormatId;
  audio?: ProjectAudioConfig | null;
  captionData?: ProjectCaptionData;
  editorialStatus?: EditorialStatus;
  scheduledDate?: string;
  scheduledTime?: string;
  stories: StoryDoc[];
  currentStoryId: string;
  brand: BrandKit;
  updatedAt: number;
}

type VersionedProjectRecord = ProjectRecord & VersionedStorageMeta;
type VersionedSavedSticker = SavedSticker & VersionedStorageMeta;
type VersionedUserTemplate = UserTemplate & VersionedStorageMeta;

interface TombstoneStoreMap {
  projects?: Record<string, number>;
  stickers?: Record<string, number>;
  templates?: Record<string, number>;
}

export interface StorageWriteResult {
  ok: boolean;
  storage?: 'indexeddb' | 'localstorage';
  error?: string;
  quotaExceeded?: boolean;
  revision?: number;
  fallbackUsed?: boolean;
  /** True only when rollback was confirmed (IndexedDB tx.onabort or before tx opened). */
  rolledBack?: boolean;
  /** True when atomic IndexedDB transaction guaranteed rollback; false for best-effort localStorage. */
  atomicRollback?: boolean;
  /** True when write was aborted to prevent overwriting an existing/conflicting record. */
  collision?: boolean;
  /** True when a retried copy ID could not be proved to belong to the current reuse attempt. */
  invalidReuseTarget?: boolean;
}

export interface AtomicRestoreBatch {
  assets: AssetRecord[];
  projects: ProjectRecord[];
  stickers: SavedSticker[];
  templates: UserTemplate[];
  workspace?: WorkspacePayload;
}

export interface AtomicRestoreOptions {
  /** Optional test/diagnostic hook executed right before each record put inside the transaction. */
  onBeforeRecordWrite?: (storeName: string, index: number, record: unknown) => void;
}

export class StoragePersistenceError extends Error {
  public readonly quotaExceeded: boolean;
  public readonly assetId?: string;

  constructor(message: string, opts?: { quotaExceeded?: boolean; assetId?: string }) {
    super(message);
    this.name = 'StoragePersistenceError';
    this.quotaExceeded = Boolean(opts?.quotaExceeded);
    this.assetId = opts?.assetId;
  }
}

export function classifyStorageError(
  err: unknown,
  fallbackMessage = 'Falha ao gravar no armazenamento local.'
): {
  error: string;
  quotaExceeded: boolean;
} {
  if (!err) return { error: fallbackMessage, quotaExceeded: false };
  const name =
    typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name || '') : '';
  const msg =
    typeof err === 'string'
      ? err
      : typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : '';
  const lower = `${name} ${msg}`.toLowerCase();
  const quotaExceeded =
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    lower.includes('quota') ||
    lower.includes('storage full') ||
    lower.includes('disk full') ||
    lower.includes('no space');

  if (quotaExceeded) {
    return {
      error: 'Espaço de armazenamento esgotado (cota excedida). Libere espaço ou exporte um backup.',
      quotaExceeded: true,
    };
  }
  return {
    error: msg ? `${fallbackMessage} (${msg})` : fallbackMessage,
    quotaExceeded: false,
  };
}

function getIndexedDBGlobal(): IDBFactory | null {
  if (typeof globalThis !== 'undefined' && 'indexedDB' in globalThis && globalThis.indexedDB) {
    return globalThis.indexedDB;
  }
  if (typeof window !== 'undefined' && window.indexedDB) {
    return window.indexedDB;
  }
  return null;
}

function getLocalStorageGlobal(): Storage | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

// ==================== MONOTONIC REVISION HELPERS ====================
let lastMemRevision = 0;

export function nextStorageRevision(): number {
  let storedRev = 0;
  const ls = getLocalStorageGlobal();
  if (ls) {
    try {
      const raw = ls.getItem(LS_KEYS.revision);
      const parsed = raw ? Number(raw) : 0;
      if (Number.isFinite(parsed) && parsed > 0) storedRev = parsed;
    } catch {
      // ignore
    }
  }
  const nowBase = Date.now() * 1000;
  const next = Math.max(nowBase, lastMemRevision + 1, storedRev + 1);
  lastMemRevision = next;
  if (ls) {
    try {
      ls.setItem(LS_KEYS.revision, String(next));
    } catch {
      // best-effort revision persistence
    }
  }
  return next;
}

export function getRecordVersion(rec?: { _storageRev?: number; updatedAt?: number; createdAt?: number } | null): number {
  if (!rec) return -1;
  if (typeof rec._storageRev === 'number' && Number.isFinite(rec._storageRev)) {
    return rec._storageRev;
  }
  const ts =
    typeof rec.updatedAt === 'number'
      ? rec.updatedAt
      : typeof rec.createdAt === 'number'
      ? rec.createdAt
      : 0;
  return ts * 1000;
}

function readTombstones(): TombstoneStoreMap {
  return readLocalStorageJson<TombstoneStoreMap>(LS_KEYS.tombstones) || {};
}

function writeTombstones(map: TombstoneStoreMap): StorageWriteResult {
  const ls = getLocalStorageGlobal();
  if (!ls) return { ok: false, error: 'localStorage indisponível.' };
  const hasAny =
    Object.keys(map.projects || {}).length > 0 ||
    Object.keys(map.stickers || {}).length > 0 ||
    Object.keys(map.templates || {}).length > 0;
  if (!hasAny) {
    try {
      ls.removeItem(LS_KEYS.tombstones);
      return { ok: true, storage: 'localstorage' };
    } catch (err) {
      return { ok: false, ...classifyStorageError(err, 'Falha ao limpar tombstones.') };
    }
  }
  return writeLocalStorageJson(LS_KEYS.tombstones, map);
}

const memTombstones: Record<keyof TombstoneStoreMap, Map<string, number>> = {
  projects: new Map(),
  stickers: new Map(),
  templates: new Map(),
};

function getLatestTombstoneRev(bucket: keyof TombstoneStoreMap, id: string): number {
  const memRev = memTombstones[bucket].get(id);
  const lsRev = readTombstones()[bucket]?.[id];
  const m = typeof memRev === 'number' && Number.isFinite(memRev) ? memRev : -1;
  const l = typeof lsRev === 'number' && Number.isFinite(lsRev) ? lsRev : -1;
  return Math.max(m, l);
}

function recordTombstone(bucket: keyof TombstoneStoreMap, id: string, rev: number): StorageWriteResult {
  const prevMem = memTombstones[bucket].get(id);
  const effectiveMem = typeof prevMem === 'number' && prevMem > rev ? prevMem : rev;
  memTombstones[bucket].set(id, effectiveMem);

  const tombstones = readTombstones();
  const prevLs = tombstones[bucket]?.[id];
  const effectiveRev = typeof prevLs === 'number' && prevLs > effectiveMem ? prevLs : effectiveMem;
  tombstones[bucket] = { ...(tombstones[bucket] || {}), [id]: effectiveRev };
  return writeTombstones(tombstones);
}

function clearDurableTombstoneOnlyIfNotNewer(bucket: keyof TombstoneStoreMap, id: string, maxRev: number): void {
  const map = readTombstones();
  const bucketMap = map[bucket];
  if (bucketMap && Object.prototype.hasOwnProperty.call(bucketMap, id)) {
    const existingRev = bucketMap[id];
    if (typeof existingRev === 'number' && existingRev > maxRev) {
      return;
    }
    delete bucketMap[id];
    writeTombstones(map);
  }
}

function clearTombstoneIfNotNewer(bucket: keyof TombstoneStoreMap, id: string, maxRev: number): void {
  const memRev = memTombstones[bucket].get(id);
  if (typeof memRev === 'number' && memRev <= maxRev) {
    memTombstones[bucket].delete(id);
  }
  clearDurableTombstoneOnlyIfNotNewer(bucket, id, maxRev);
}

function removeFromLocalStorageListIfNotNewer<
  T extends { id: string; updatedAt?: number; createdAt?: number } & VersionedStorageMeta
>(lsKey: string, id: string, maxRev: number): void {
  const ls = getLocalStorageGlobal();
  if (!ls) return;
  const list = readLocalStorageJson<T[]>(lsKey);
  if (!list || list.length === 0) return;
  let changed = false;
  const filtered = list.filter((item) => {
    if (item.id !== id) return true;
    if (getRecordVersion(item) > maxRev) {
      return true;
    }
    changed = true;
    return false;
  });
  if (!changed) return;
  try {
    if (filtered.length === 0) {
      ls.removeItem(lsKey);
    } else {
      ls.setItem(lsKey, JSON.stringify(filtered));
    }
  } catch {
    // best-effort cleanup
  }
}

function removeLocalStorageKeyIfNotNewer(lsKey: string, maxRev: number): void {
  const ls = getLocalStorageGlobal();
  if (!ls) return;
  const current = readLocalStorageJson<VersionedStorageMeta & { updatedAt?: number; createdAt?: number }>(lsKey);
  if (current && getRecordVersion(current) > maxRev) {
    return;
  }
  try {
    ls.removeItem(lsKey);
  } catch {
    // best-effort cleanup
  }
}

function removeLocalStorageKeyBestEffort(lsKey: string): void {
  const ls = getLocalStorageGlobal();
  if (!ls) return;
  try {
    ls.removeItem(lsKey);
  } catch {
    // best-effort cleanup
  }
}

// ==================== DATABASE CONNECTION ====================
let dbPromise: Promise<IDBDatabase | null> | null = null;

export function resetStudioDBConnectionForTests(): void {
  dbPromise = null;
  lastMemRevision = 0;
  memTombstones.projects.clear();
  memTombstones.stickers.clear();
  memTombstones.templates.clear();
}

export function openStudioDB(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  const idb = getIndexedDBGlobal();
  if (!idb) {
    return Promise.resolve(null);
  }
  dbPromise = new Promise((resolve) => {
    try {
      const req = idb.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORES.workspace)) {
          db.createObjectStore(STORES.workspace, { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains(STORES.assets)) {
          db.createObjectStore(STORES.assets, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.stickers)) {
          db.createObjectStore(STORES.stickers, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.templates)) {
          db.createObjectStore(STORES.templates, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORES.projects)) {
          db.createObjectStore(STORES.projects, { keyPath: 'id' });
        }
      };
      req.onsuccess = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        db.onclose = () => {
          dbPromise = null;
        };
        resolve(db);
      };
      req.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
      req.onblocked = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });
  return dbPromise;
}

// ==================== GENERIC IDB HELPERS ====================
async function putRecord<T>(storeName: string, value: T): Promise<StorageWriteResult> {
  const db = await openStudioDB();
  if (!db) {
    return { ok: false, error: 'IndexedDB indisponível neste navegador.' };
  }
  return new Promise((resolve) => {
    let settled = false;
    let tx: IDBTransaction | null = null;
    let capturedError: unknown = null;
    const finish = (res: StorageWriteResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    try {
      tx = db.transaction(storeName, 'readwrite');
      tx.oncomplete = () => finish({ ok: true, storage: 'indexeddb' });
      tx.onerror = () => {
        if (!capturedError) capturedError = tx?.error;
        const info = classifyStorageError(capturedError, `Falha na transação de ${storeName}.`);
        finish({ ok: false, ...info });
      };
      tx.onabort = () => {
        const info = classifyStorageError(
          capturedError || tx?.error,
          `Transação abortada em ${storeName}.`
        );
        finish({ ok: false, ...info, rolledBack: true, atomicRollback: true });
      };
      const req = tx.objectStore(storeName).put(value);
      req.onerror = () => {
        if (!capturedError) capturedError = req.error || tx?.error;
      };
    } catch (err) {
      capturedError = err;
      if (tx) {
        try {
          tx.abort();
          return;
        } catch {
          // fall through
        }
      }
      const info = classifyStorageError(err, `Erro ao iniciar gravação em ${storeName}.`);
      finish({ ok: false, ...info });
    }
  });
}

async function getRecord<T>(storeName: string, key: string): Promise<T | null> {
  const db = await openStudioDB();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve((req.result as T) || null);
      req.onerror = () => resolve(null);
      tx.onerror = () => resolve(null);
      tx.onabort = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function getAllRecords<T>(storeName: string): Promise<T[]> {
  const db = await openStudioDB();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => resolve([]);
      tx.onerror = () => resolve([]);
      tx.onabort = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function deleteRecord(storeName: string, key: string): Promise<StorageWriteResult> {
  const db = await openStudioDB();
  if (!db) {
    return { ok: false, error: 'IndexedDB indisponível neste navegador.' };
  }
  return new Promise((resolve) => {
    let settled = false;
    let tx: IDBTransaction | null = null;
    let capturedError: unknown = null;
    const finish = (res: StorageWriteResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    try {
      tx = db.transaction(storeName, 'readwrite');
      tx.oncomplete = () => finish({ ok: true, storage: 'indexeddb' });
      tx.onerror = () => {
        const info = classifyStorageError(
          capturedError || tx?.error,
          `Falha na transação de exclusão em ${storeName}.`
        );
        finish({ ok: false, ...info });
      };
      tx.onabort = () => {
        const info = classifyStorageError(
          capturedError || tx?.error,
          `Transação de exclusão abortada em ${storeName}.`
        );
        finish({ ok: false, ...info, rolledBack: true, atomicRollback: true });
      };
      const req = tx.objectStore(storeName).delete(key);
      req.onerror = () => {
        if (!capturedError) capturedError = req.error || tx?.error;
      };
    } catch (err) {
      capturedError = err;
      if (tx) {
        try {
          tx.abort();
          return;
        } catch {
          // fall through
        }
      }
      const info = classifyStorageError(err, `Erro ao excluir registro em ${storeName}.`);
      finish({ ok: false, ...info });
    }
  });
}

async function putVersionedRecord<
  T extends { updatedAt?: number; createdAt?: number } & VersionedStorageMeta
>(
  storeName: string,
  key: string,
  value: T,
  tombstoneBucket?: keyof TombstoneStoreMap
): Promise<StorageWriteResult> {
  const db = await openStudioDB();
  if (!db) {
    return { ok: false, error: 'IndexedDB indisponível neste navegador.' };
  }
  const incomingVer = getRecordVersion(value);
  if (tombstoneBucket && getLatestTombstoneRev(tombstoneBucket, key) > incomingVer) {
    // A newer deletion already occurred; do not resurrect the deleted record.
    return { ok: true, storage: 'indexeddb' };
  }
  return new Promise((resolve) => {
    let settled = false;
    let tx: IDBTransaction | null = null;
    let capturedError: unknown = null;
    const finish = (res: StorageWriteResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    try {
      tx = db.transaction(storeName, 'readwrite');
      tx.oncomplete = () => finish({ ok: true, storage: 'indexeddb' });
      tx.onerror = () => {
        if (!capturedError) capturedError = tx?.error;
        const info = classifyStorageError(capturedError, `Falha na transação de ${storeName}.`);
        finish({ ok: false, ...info });
      };
      tx.onabort = () => {
        const info = classifyStorageError(
          capturedError || tx?.error,
          `Transação abortada em ${storeName}.`
        );
        finish({ ok: false, ...info, rolledBack: true, atomicRollback: true });
      };
      const store = tx.objectStore(storeName);
      const getReq = store.get(key);
      getReq.onsuccess = () => {
        const existing = getReq.result as
          | ({ updatedAt?: number; createdAt?: number } & VersionedStorageMeta)
          | undefined;
        if (existing && getRecordVersion(existing) > incomingVer) {
          // A newer revision is already committed in IndexedDB; do not regress it.
          return;
        }
        if (tombstoneBucket && getLatestTombstoneRev(tombstoneBucket, key) > incomingVer) {
          // A newer deletion occurred before this write ran; do not resurrect the record.
          return;
        }
        try {
          const putReq = store.put(value);
          putReq.onerror = () => {
            if (!capturedError) capturedError = putReq.error || tx?.error;
          };
        } catch (err) {
          capturedError = err;
          if (tx) {
            try {
              tx.abort();
            } catch {
              const info = classifyStorageError(err, `Erro ao gravar registro em ${storeName}.`);
              finish({ ok: false, ...info });
            }
          }
        }
      };
      getReq.onerror = () => {
        if (!capturedError) capturedError = getReq.error || tx?.error;
      };
    } catch (err) {
      capturedError = err;
      if (tx) {
        try {
          tx.abort();
          return;
        } catch {
          // fall through
        }
      }
      const info = classifyStorageError(err, `Erro ao iniciar gravação em ${storeName}.`);
      finish({ ok: false, ...info });
    }
  });
}

async function deleteVersionedRecord(
  storeName: string,
  key: string,
  deleteRev: number
): Promise<StorageWriteResult> {
  const db = await openStudioDB();
  if (!db) {
    return { ok: false, error: 'IndexedDB indisponível neste navegador.' };
  }
  return new Promise((resolve) => {
    let settled = false;
    let tx: IDBTransaction | null = null;
    let capturedError: unknown = null;
    const finish = (res: StorageWriteResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    try {
      tx = db.transaction(storeName, 'readwrite');
      tx.oncomplete = () => finish({ ok: true, storage: 'indexeddb' });
      tx.onerror = () => {
        const info = classifyStorageError(
          capturedError || tx?.error,
          `Falha na transação de exclusão em ${storeName}.`
        );
        finish({ ok: false, ...info });
      };
      tx.onabort = () => {
        const info = classifyStorageError(
          capturedError || tx?.error,
          `Transação de exclusão abortada em ${storeName}.`
        );
        finish({ ok: false, ...info, rolledBack: true, atomicRollback: true });
      };
      const store = tx.objectStore(storeName);
      const getReq = store.get(key);
      getReq.onsuccess = () => {
        const existing = getReq.result as
          | ({ updatedAt?: number; createdAt?: number } & VersionedStorageMeta)
          | undefined;
        if (existing && getRecordVersion(existing) > deleteRev) {
          // A newer revision already exists in IndexedDB; do not delete it with an older delete.
          return;
        }
        try {
          const delReq = store.delete(key);
          delReq.onerror = () => {
            if (!capturedError) capturedError = delReq.error || tx?.error;
          };
        } catch (err) {
          capturedError = err;
          if (tx) {
            try {
              tx.abort();
            } catch {
              const info = classifyStorageError(err, `Erro ao excluir registro em ${storeName}.`);
              finish({ ok: false, ...info });
            }
          }
        }
      };
      getReq.onerror = () => {
        if (!capturedError) capturedError = getReq.error || tx?.error;
      };
    } catch (err) {
      capturedError = err;
      if (tx) {
        try {
          tx.abort();
          return;
        } catch {
          // fall through
        }
      }
      const info = classifyStorageError(err, `Erro ao excluir registro em ${storeName}.`);
      finish({ ok: false, ...info });
    }
  });
}

// ==================== ASSET STORE (NEVER STORES HTMLImageElement IN JSON/IDB) ====================
class StudioAssetStore {
  private dataUrls = new Map<string, string>();
  private images = new Map<string, HTMLImageElement>();
  private loading = new Set<string>();
  private listeners = new Set<() => void>();
  private errorListeners = new Set<(err: StoragePersistenceError) => void>();

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  subscribePersistenceErrors(fn: (err: StoragePersistenceError) => void): () => void {
    this.errorListeners.add(fn);
    return () => this.errorListeners.delete(fn);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  private notifyError(err: StoragePersistenceError) {
    this.errorListeners.forEach((fn) => fn(err));
  }

  clearMemoryCacheForTests(): void {
    this.dataUrls.clear();
    this.images.clear();
    this.loading.clear();
  }

  async hydrateAllFromDB(): Promise<void> {
    const records = await getAllRecords<AssetRecord>(STORES.assets);
    for (const rec of records) {
      this.dataUrls.set(rec.id, rec.dataUrl);
      this.warmImage(rec.id, rec.dataUrl);
    }
  }

  cacheAssetInMemory(id: string, dataUrl: string): void {
    this.dataUrls.set(id, dataUrl);
    this.warmImage(id, dataUrl);
    this.notify();
  }

  async registerAssetWithResult(
    dataUrl: string,
    name = 'Asset',
    customId?: string,
    persist = true
  ): Promise<{ assetId: string; persisted: boolean; error?: string; quotaExceeded?: boolean }> {
    const id = customId || `asset_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    if (persist) {
      const mimeMatch = dataUrl.match(/^data:([^;]+);/);
      const record: AssetRecord = {
        id,
        dataUrl,
        mimeType: mimeMatch ? mimeMatch[1] : 'image/png',
        name,
        createdAt: Date.now(),
      };
      const res = await putRecord(STORES.assets, record);
      if (!res.ok) {
        const err = new StoragePersistenceError(
          res.error || `Falha ao salvar mídia "${name}" no IndexedDB.`,
          { quotaExceeded: res.quotaExceeded, assetId: id }
        );
        this.notifyError(err);
        return {
          assetId: id,
          persisted: false,
          error: err.message,
          quotaExceeded: res.quotaExceeded,
        };
      }
    }

    this.dataUrls.set(id, dataUrl);
    this.warmImage(id, dataUrl);
    return { assetId: id, persisted: true };
  }

  async registerAsset(
    dataUrl: string,
    name = 'Asset',
    customId?: string,
    persist = true
  ): Promise<string> {
    const res = await this.registerAssetWithResult(dataUrl, name, customId, persist);
    if (!res.persisted) {
      throw new StoragePersistenceError(res.error || 'Falha ao salvar mídia no dispositivo.', {
        quotaExceeded: res.quotaExceeded,
        assetId: res.assetId,
      });
    }
    return res.assetId;
  }

  async registerFile(file: File): Promise<string> {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Falha ao ler arquivo de imagem.'));
      reader.readAsDataURL(file);
    });
    return this.registerAsset(dataUrl, file.name || 'Foto');
  }

  getDataUrl(assetId?: string): string | undefined {
    if (!assetId) return undefined;
    return this.dataUrls.get(assetId);
  }

  async getDataUrlOrLoad(assetId?: string): Promise<string | undefined> {
    if (!assetId) return undefined;
    const mem = this.dataUrls.get(assetId);
    if (mem) return mem;
    const rec = await getRecord<AssetRecord>(STORES.assets, assetId);
    if (rec?.dataUrl) {
      this.dataUrls.set(assetId, rec.dataUrl);
      this.warmImage(assetId, rec.dataUrl);
      return rec.dataUrl;
    }
    return undefined;
  }

  getImage(assetId?: string): HTMLImageElement | null {
    if (!assetId) return null;
    const cached = this.images.get(assetId);
    if (cached) return cached;

    const dataUrl = this.dataUrls.get(assetId);
    if (dataUrl) {
      return this.warmImage(assetId, dataUrl);
    }

    if (!this.loading.has(assetId)) {
      this.loading.add(assetId);
      getRecord<AssetRecord>(STORES.assets, assetId).then((rec) => {
        this.loading.delete(assetId);
        if (rec?.dataUrl) {
          this.dataUrls.set(assetId, rec.dataUrl);
          this.warmImage(assetId, rec.dataUrl);
        }
      });
    }
    return null;
  }

  private warmImage(assetId: string, dataUrl: string): HTMLImageElement | null {
    if (typeof Image === 'undefined') return null;
    const existing = this.images.get(assetId);
    if (existing) return existing;
    const img = new Image();
    img.onload = () => this.notify();
    img.src = dataUrl;
    this.images.set(assetId, img);
    return img;
  }

  exportAssetsMap(assetIds: string[]): Record<string, string> {
    const out: Record<string, string> = {};
    for (const id of assetIds) {
      const url = this.dataUrls.get(id);
      if (url) out[id] = url;
    }
    return out;
  }

  async resolveAssetsForExport(assetIds: string[]): Promise<{
    assets: Record<string, string>;
    missing: string[];
  }> {
    const unique = Array.from(new Set(assetIds.filter(Boolean)));
    const assets: Record<string, string> = {};
    const missing: string[] = [];

    for (const id of unique) {
      const url = await this.getDataUrlOrLoad(id);
      if (url) {
        assets[id] = url;
      } else {
        missing.push(id);
      }
    }
    return { assets, missing };
  }

  async getAllKnownAssetsMap(): Promise<Map<string, string>> {
    const map = new Map<string, string>(this.dataUrls);
    const dbRecords = await getAllRecords<AssetRecord>(STORES.assets);
    for (const rec of dbRecords) {
      if (!map.has(rec.id)) {
        map.set(rec.id, rec.dataUrl);
      }
    }
    return map;
  }

  async importAssetsMap(map: Record<string, string>): Promise<StorageWriteResult> {
    for (const [id, dataUrl] of Object.entries(map)) {
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
        const res = await this.registerAssetWithResult(dataUrl, 'Backup Asset', id, true);
        if (!res.persisted) {
          return {
            ok: false,
            error: res.error || `Falha ao salvar asset ${id}.`,
            quotaExceeded: res.quotaExceeded,
          };
        }
      }
    }
    return { ok: true, storage: 'indexeddb' };
  }
}

export const assetStore = new StudioAssetStore();

// ==================== LOCALSTORAGE FALLBACK HELPERS ====================
function writeLocalStorageJson(key: string, value: unknown): StorageWriteResult {
  const ls = getLocalStorageGlobal();
  if (!ls) {
    return { ok: false, error: 'Armazenamento local indisponível.' };
  }
  try {
    ls.setItem(key, JSON.stringify(value));
    return { ok: true, storage: 'localstorage', fallbackUsed: true };
  } catch (err) {
    const info = classifyStorageError(err, 'Falha ao gravar no localStorage.');
    return { ok: false, ...info };
  }
}

function readLocalStorageJson<T>(key: string): T | null {
  const ls = getLocalStorageGlobal();
  if (!ls) return null;
  try {
    const raw = ls.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

// ==================== VERSIONED WORKSPACE / COLLECTION RECONCILIATION ====================
export async function saveWorkspaceDB(payload: WorkspacePayload): Promise<StorageWriteResult> {
  const rev = nextStorageRevision();
  const stamped: WorkspacePayload = {
    ...payload,
    updatedAt: payload.updatedAt || Date.now(),
    _storageRev: rev,
  };

  const idbRes = await putVersionedRecord(STORES.workspace, 'main', stamped);
  if (idbRes.ok) {
    // IndexedDB accepted this revision; prune localStorage only if it does not hold a newer revision
    removeLocalStorageKeyIfNotNewer(LS_KEYS.workspace, rev);
    return { ok: true, storage: 'indexeddb', revision: rev };
  }

  // Fallback to localStorage: never overwrite a newer revision already stored in localStorage
  const existingLs = readLocalStorageJson<WorkspacePayload>(LS_KEYS.workspace);
  const existingLsVer = getRecordVersion(existingLs);
  if (existingLs && existingLsVer > rev) {
    return { ok: true, storage: 'localstorage', revision: existingLsVer, fallbackUsed: true };
  }

  const lsRes = writeLocalStorageJson(LS_KEYS.workspace, stamped);
  if (lsRes.ok) {
    const verified = readLocalStorageJson<WorkspacePayload>(LS_KEYS.workspace);
    if (verified && getRecordVersion(verified) >= rev) {
      return { ok: true, storage: 'localstorage', revision: rev, fallbackUsed: true };
    }
    return {
      ok: false,
      error: 'A gravação no fallback localStorage não pôde ser confirmada na leitura de verificação.',
    };
  }

  return {
    ok: false,
    quotaExceeded: Boolean(idbRes.quotaExceeded || lsRes.quotaExceeded),
    error:
      idbRes.quotaExceeded || lsRes.quotaExceeded
        ? 'Espaço de armazenamento esgotado (cota excedida) ao salvar workspace.'
        : idbRes.error || lsRes.error || 'Falha ao salvar workspace.',
  };
}

export async function loadWorkspaceDB(): Promise<WorkspacePayload | null> {
  const [idbRec, lsRec] = await Promise.all([
    getRecord<WorkspacePayload>(STORES.workspace, 'main'),
    Promise.resolve(readLocalStorageJson<WorkspacePayload>(LS_KEYS.workspace)),
  ]);

  if (!idbRec && !lsRec) return null;

  const idbVer = getRecordVersion(idbRec);
  const lsVer = getRecordVersion(lsRec);

  if (lsRec && lsVer > idbVer) {
    // localStorage has a newer fallback write — reconcile back into IndexedDB if now available
    const reconcileRes = await putVersionedRecord(STORES.workspace, 'main', lsRec);
    if (reconcileRes.ok) {
      removeLocalStorageKeyIfNotNewer(LS_KEYS.workspace, lsVer);
    }
    return lsRec;
  }

  if (idbRec && lsRec && idbVer >= lsVer) {
    // IndexedDB is equal or newer — clean up stale fallback copy without removing any newer concurrent write
    removeLocalStorageKeyIfNotNewer(LS_KEYS.workspace, idbVer);
  }

  return idbRec || lsRec;
}

async function saveCollectionRecordDB<T extends { id: string; updatedAt?: number; createdAt?: number } & VersionedStorageMeta>(
  storeName: typeof STORES.projects | typeof STORES.stickers | typeof STORES.templates,
  lsKey: string,
  tombstoneBucket: keyof TombstoneStoreMap,
  record: T,
  label: string
): Promise<StorageWriteResult> {
  const rev = nextStorageRevision();
  const stamped: T = { ...record, _storageRev: rev };

  const idbRes = await putVersionedRecord(storeName, stamped.id, stamped, tombstoneBucket);
  if (idbRes.ok) {
    removeFromLocalStorageListIfNotNewer<T>(lsKey, stamped.id, rev);
    clearTombstoneIfNotNewer(tombstoneBucket, stamped.id, rev);
    return { ok: true, storage: 'indexeddb', revision: rev };
  }

  // Fallback to localStorage: never resurrect an item deleted by a newer tombstone
  const existingTombRev = getLatestTombstoneRev(tombstoneBucket, stamped.id);
  if (existingTombRev > rev) {
    return { ok: true, storage: 'localstorage', revision: existingTombRev, fallbackUsed: true };
  }

  // Never overwrite a newer fallback revision already stored in localStorage
  const existingLs = readLocalStorageJson<T[]>(lsKey) || [];
  const existingItem = existingLs.find((item) => item.id === stamped.id);
  const existingItemVer = getRecordVersion(existingItem);
  if (existingItem && existingItemVer > rev) {
    return { ok: true, storage: 'localstorage', revision: existingItemVer, fallbackUsed: true };
  }

  const mergedLs = [stamped, ...existingLs.filter((item) => item.id !== stamped.id)];
  const lsRes = writeLocalStorageJson(lsKey, mergedLs);
  if (lsRes.ok) {
    clearTombstoneIfNotNewer(tombstoneBucket, stamped.id, rev);
    const verifiedList = readLocalStorageJson<T[]>(lsKey) || [];
    const verified = verifiedList.find((item) => item.id === stamped.id);
    if (verified && getRecordVersion(verified) >= rev) {
      return { ok: true, storage: 'localstorage', revision: rev, fallbackUsed: true };
    }
    return {
      ok: false,
      error: `A gravação de ${label} no fallback localStorage não pôde ser confirmada na verificação.`,
    };
  }

  return {
    ok: false,
    quotaExceeded: Boolean(idbRes.quotaExceeded || lsRes.quotaExceeded),
    error:
      idbRes.quotaExceeded || lsRes.quotaExceeded
        ? `Espaço de armazenamento esgotado (cota excedida) ao salvar ${label}.`
        : idbRes.error || lsRes.error || `Falha ao salvar ${label}.`,
  };
}

async function deleteCollectionRecordDB<
  T extends { id: string; updatedAt?: number; createdAt?: number } & VersionedStorageMeta
>(
  storeName: typeof STORES.projects | typeof STORES.stickers | typeof STORES.templates,
  lsKey: string,
  tombstoneBucket: keyof TombstoneStoreMap,
  id: string
): Promise<StorageWriteResult> {
  const rev = nextStorageRevision();
  const idbRes = await deleteVersionedRecord(storeName, id, rev);
  if (idbRes.ok) {
    removeFromLocalStorageListIfNotNewer<T>(lsKey, id, rev);
    // Preserve a versioned deletion tombstone (in-memory + durable best-effort) so delayed older writes cannot resurrect it
    recordTombstone(tombstoneBucket, id, rev);
    return { ok: true, storage: 'indexeddb', revision: rev };
  }

  // Fallback deletion: never delete a newer fallback save or downgrade a newer tombstone
  const existingLs = readLocalStorageJson<T[]>(lsKey) || [];
  const existingItem = existingLs.find((item) => item.id === id);
  const existingItemVer = getRecordVersion(existingItem);
  if (existingItem && existingItemVer > rev) {
    return { ok: true, storage: 'localstorage', revision: existingItemVer, fallbackUsed: true };
  }

  const nextLs = existingLs.filter((item) => item.id !== id || getRecordVersion(item) > rev);
  const lsWriteRes =
    nextLs.length === 0
      ? (removeLocalStorageKeyBestEffort(lsKey), { ok: true as const, storage: 'localstorage' as const })
      : writeLocalStorageJson(lsKey, nextLs);

  const tombRes = recordTombstone(tombstoneBucket, id, rev);

  if (lsWriteRes.ok && tombRes.ok) {
    const checkTomb = readTombstones()[tombstoneBucket]?.[id];
    if (typeof checkTomb === 'number' && checkTomb >= rev) {
      return { ok: true, storage: 'localstorage', revision: checkTomb, fallbackUsed: true };
    }
  }

  return {
    ok: false,
    quotaExceeded: Boolean(idbRes.quotaExceeded || tombRes.quotaExceeded),
    error: idbRes.error || tombRes.error || 'Falha ao excluir registro do armazenamento local.',
  };
}

async function loadReconciledCollectionDB<
  T extends { id: string; updatedAt?: number; createdAt?: number } & VersionedStorageMeta
>(
  storeName: typeof STORES.projects | typeof STORES.stickers | typeof STORES.templates,
  lsKey: string,
  tombstoneBucket: keyof TombstoneStoreMap,
  sortFn: (a: T, b: T) => number
): Promise<T[]> {
  const [idbItems, lsItems] = await Promise.all([
    getAllRecords<T>(storeName),
    Promise.resolve(readLocalStorageJson<T[]>(lsKey) || []),
  ]);
  const tombstones = readTombstones();
  const bucketTombstones = tombstones[tombstoneBucket] || {};

  const merged = new Map<string, T>();
  const idbVersions = new Map<string, number>();

  for (const item of idbItems) {
    merged.set(item.id, item);
    idbVersions.set(item.id, getRecordVersion(item));
  }

  const lsWinners: T[] = [];
  const staleLsEntries: Array<{ id: string; maxRev: number }> = [];

  for (const lsItem of lsItems) {
    const lsVer = getRecordVersion(lsItem);
    const idbVer = idbVersions.has(lsItem.id) ? idbVersions.get(lsItem.id)! : -1;
    if (lsVer > idbVer) {
      merged.set(lsItem.id, lsItem);
      lsWinners.push(lsItem);
    } else {
      staleLsEntries.push({ id: lsItem.id, maxRev: idbVer });
    }
  }

  // Apply deletion tombstones that are newer than the latest surviving record
  const pendingDeletes: Array<{ id: string; rev: number }> = [];
  for (const [delId, delRev] of Object.entries(bucketTombstones)) {
    const current = merged.get(delId);
    if (!current || delRev >= getRecordVersion(current)) {
      merged.delete(delId);
      pendingDeletes.push({ id: delId, rev: delRev });
    }
  }

  // Reconcile localStorage winners back into IndexedDB (when IndexedDB is reachable)
  // Always clean up per-ID with revision guard so concurrent newer fallback writes are never lost
  for (const stale of staleLsEntries) {
    removeFromLocalStorageListIfNotNewer<T>(lsKey, stale.id, stale.maxRev);
  }
  for (const winner of lsWinners) {
    const winnerVer = getRecordVersion(winner);
    // Only reconcile if not deleted by a newer tombstone
    if (!merged.has(winner.id)) {
      removeFromLocalStorageListIfNotNewer<T>(lsKey, winner.id, winnerVer);
      continue;
    }
    const res = await putVersionedRecord(storeName, winner.id, winner, tombstoneBucket);
    if (res.ok) {
      removeFromLocalStorageListIfNotNewer<T>(lsKey, winner.id, winnerVer);
    }
  }

  // Reconcile pending tombstones into IndexedDB
  for (const del of pendingDeletes) {
    const res = await deleteVersionedRecord(storeName, del.id, del.rev);
    if (res.ok) {
      // Clear durable tombstone from localStorage after IDB confirms deletion; keep in-memory guard for current session
      clearDurableTombstoneOnlyIfNotNewer(tombstoneBucket, del.id, del.rev);
    }
  }

  return Array.from(merged.values()).sort(sortFn);
}

export async function saveStickerDB(sticker: SavedSticker): Promise<StorageWriteResult> {
  return saveCollectionRecordDB<VersionedSavedSticker>(
    STORES.stickers,
    LS_KEYS.stickers,
    'stickers',
    sticker,
    'figurinha'
  );
}

export async function deleteStickerDB(id: string): Promise<StorageWriteResult> {
  return deleteCollectionRecordDB<VersionedSavedSticker>(STORES.stickers, LS_KEYS.stickers, 'stickers', id);
}

export async function loadAllStickersDB(): Promise<SavedSticker[]> {
  return loadReconciledCollectionDB<VersionedSavedSticker>(
    STORES.stickers,
    LS_KEYS.stickers,
    'stickers',
    (a, b) => b.createdAt - a.createdAt
  );
}

export async function saveTemplateDB(tpl: UserTemplate): Promise<StorageWriteResult> {
  return saveCollectionRecordDB<VersionedUserTemplate>(
    STORES.templates,
    LS_KEYS.templates,
    'templates',
    tpl,
    'template'
  );
}

export async function deleteTemplateDB(id: string): Promise<StorageWriteResult> {
  return deleteCollectionRecordDB<VersionedUserTemplate>(STORES.templates, LS_KEYS.templates, 'templates', id);
}

export async function loadAllTemplatesDB(): Promise<UserTemplate[]> {
  return loadReconciledCollectionDB<VersionedUserTemplate>(
    STORES.templates,
    LS_KEYS.templates,
    'templates',
    (a, b) => b.createdAt - a.createdAt
  );
}

export async function saveProjectDB(project: ProjectRecord): Promise<StorageWriteResult> {
  return saveCollectionRecordDB<VersionedProjectRecord>(
    STORES.projects,
    LS_KEYS.projects,
    'projects',
    project,
    'projeto'
  );
}

/**
 * Persists a reused project copy atomically, verifying inside the same IndexedDB
 * readwrite transaction (and localStorage fallback) that it never overwrites
 * the source project, another unrelated project, or a record altered by another tab.
 */
export async function saveReusedProjectCopyDB(
  project: ProjectRecord,
  opts: {
    sourceProjectId: string;
    expectedAttemptToken: string;
    isRetry: boolean;
  }
): Promise<StorageWriteResult> {
  const token = (opts.expectedAttemptToken || '').trim();
  if (!token || !project.id || project.id === opts.sourceProjectId) {
    return {
      ok: false,
      collision: true,
      invalidReuseTarget: true,
      error:
        'Não foi possível comprovar a identidade da cópia (ID inválido ou igual ao projeto de origem). Todos os projetos existentes foram preservados.',
    };
  }

  const rev = nextStorageRevision();
  const stamped: VersionedProjectRecord = {
    ...project,
    reuseAttemptToken: token,
    _storageRev: rev,
  };

  const existingLs = readLocalStorageJson<VersionedProjectRecord[]>(LS_KEYS.projects) || [];
  const lsItem = existingLs.find((item) => item.id === stamped.id);
  const tombRev = getLatestTombstoneRev('projects', stamped.id);

  // If localStorage already holds a record for this ID with a different token, refuse immediately
  if (lsItem && lsItem.reuseAttemptToken !== token) {
    return {
      ok: false,
      collision: true,
      invalidReuseTarget: true,
      error:
        'Conflito no armazenamento: este ID pertence a outro projeto ou foi alterado em outra aba. Todos os projetos existentes foram preservados.',
    };
  }

  const db = await openStudioDB();
  if (db) {
    const idbRes = await new Promise<StorageWriteResult>((resolve) => {
      let settled = false;
      let capturedError: unknown = null;
      let collisionError: string | null = null;
      const finish = (res: StorageWriteResult) => {
        if (settled) return;
        settled = true;
        resolve(res);
      };
      try {
        const tx = db.transaction(STORES.projects, 'readwrite');
        tx.oncomplete = () => finish({ ok: true, storage: 'indexeddb', revision: rev });
        tx.onerror = () => {
          if (collisionError) {
            finish({ ok: false, collision: true, invalidReuseTarget: true, error: collisionError });
            return;
          }
          if (!capturedError) capturedError = tx.error;
          const info = classifyStorageError(capturedError, 'Falha na transação de cópia do projeto.');
          finish({ ok: false, ...info });
        };
        tx.onabort = () => {
          if (collisionError) {
            finish({
              ok: false,
              collision: true,
              invalidReuseTarget: true,
              rolledBack: true,
              atomicRollback: true,
              error: collisionError,
            });
            return;
          }
          const info = classifyStorageError(
            capturedError || tx.error,
            'Transação abortada ao salvar cópia do projeto.'
          );
          finish({ ok: false, ...info, rolledBack: true, atomicRollback: true });
        };

        const store = tx.objectStore(STORES.projects);
        const getReq = store.get(stamped.id);
        getReq.onsuccess = () => {
          const existing = getReq.result as VersionedProjectRecord | undefined;
          if (opts.isRetry) {
            const hasValidLs = Boolean(lsItem && lsItem.reuseAttemptToken === token && getRecordVersion(lsItem) > tombRev);
            if (!existing && !hasValidLs) {
              collisionError =
                'Não foi possível comprovar que a cópia incompleta ainda existe no armazenamento (ID ausente ou removido em outra aba). Todos os projetos existentes foram preservados.';
              try { tx.abort(); } catch {}
              return;
            }
            if (existing && existing.reuseAttemptToken !== token) {
              collisionError =
                'Conflito no armazenamento: o ID reutilizado pertence a outro projeto ou foi alterado em outra aba. Todos os projetos existentes foram preservados.';
              try { tx.abort(); } catch {}
              return;
            }
          } else if (existing || lsItem) {
            collisionError =
              'Conflito de ID no armazenamento ao criar a cópia. Nenhum projeto existente foi sobrescrito.';
            try { tx.abort(); } catch {}
            return;
          }

          try {
            store.put(stamped);
          } catch (putErr) {
            capturedError = putErr;
            try { tx.abort(); } catch {}
          }
        };
        getReq.onerror = () => {
          capturedError = getReq.error;
          try { tx.abort(); } catch {}
        };
      } catch (err) {
        const info = classifyStorageError(err, 'Falha ao iniciar transação de cópia.');
        finish({ ok: false, ...info });
      }
    });

    if (idbRes.collision) {
      return idbRes;
    }
    if (idbRes.ok) {
      removeFromLocalStorageListIfNotNewer<VersionedProjectRecord>(LS_KEYS.projects, stamped.id, rev);
      clearTombstoneIfNotNewer('projects', stamped.id, rev);
      return idbRes;
    }
  }

  // Fallback localStorage (with same strict ownership check)
  if (opts.isRetry) {
    if (!lsItem || lsItem.reuseAttemptToken !== token) {
      return {
        ok: false,
        collision: true,
        invalidReuseTarget: true,
        error:
          'Não foi possível comprovar a cópia incompleta no armazenamento local. Todos os projetos existentes foram preservados.',
      };
    }
  } else if (lsItem) {
    return {
      ok: false,
      collision: true,
      invalidReuseTarget: true,
      error: 'Conflito de ID no armazenamento local ao criar a cópia.',
    };
  }

  const mergedLs = [stamped, ...existingLs.filter((item) => item.id !== stamped.id)];
  const lsRes = writeLocalStorageJson(LS_KEYS.projects, mergedLs);
  if (lsRes.ok) {
    clearTombstoneIfNotNewer('projects', stamped.id, rev);
    return { ok: true, storage: 'localstorage', revision: rev, fallbackUsed: true };
  }

  return {
    ok: false,
    quotaExceeded: Boolean(lsRes.quotaExceeded),
    error: lsRes.error || 'Falha ao salvar a cópia no armazenamento local.',
  };
}

/**
 * Atomically deletes a reused project copy ONLY if it still exists in IndexedDB
 * with the exact attempt token and revision written by this operation.
 * In localStorage fallback (which lacks cross-tab atomic transactions), adopts a
 * conservative approach and refuses to delete to avoid erasing concurrent edits.
 */
export async function deleteReusedProjectCopyIfUnchangedDB(
  projectId: string,
  opts: {
    expectedAttemptToken: string;
    expectedRevision?: number;
    expectedStorage?: 'indexeddb' | 'localstorage';
  }
): Promise<StorageWriteResult> {
  const token = (opts.expectedAttemptToken || '').trim();
  if (!projectId || !token || typeof opts.expectedRevision !== 'number') {
    return {
      ok: false,
      atomicRollback: false,
      error: 'Não foi possível comprovar a versão da cópia para reversão segura.',
    };
  }

  if (opts.expectedStorage === 'localstorage') {
    return {
      ok: false,
      atomicRollback: false,
      error:
        'O fallback localStorage não garante reversão atômica entre abas; a cópia foi preservada por segurança.',
    };
  }

  const existingLs = readLocalStorageJson<VersionedProjectRecord[]>(LS_KEYS.projects) || [];
  const lsItem = existingLs.find((item) => item.id === projectId);
  if (lsItem && getRecordVersion(lsItem) > opts.expectedRevision) {
    return {
      ok: false,
      collision: true,
      atomicRollback: false,
      rolledBack: false,
      error:
        'Reversão bloqueada: uma versão mais recente desta cópia foi gravada no armazenamento local por outra aba.',
    };
  }

  const db = await openStudioDB();
  if (!db) {
    return {
      ok: false,
      atomicRollback: false,
      error:
        'IndexedDB indisponível para comprovar reversão atômica; a cópia foi preservada por segurança.',
    };
  }

  return new Promise<StorageWriteResult>((resolve) => {
    let settled = false;
    let capturedError: unknown = null;
    let collisionError: string | null = null;
    let delRev = 0;
    const finish = (res: StorageWriteResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    try {
      const tx = db.transaction(STORES.projects, 'readwrite');
      tx.oncomplete = () => {
        if (delRev > 0) {
          removeFromLocalStorageListIfNotNewer<VersionedProjectRecord>(LS_KEYS.projects, projectId, delRev);
          recordTombstone('projects', projectId, delRev);
        }
        finish({ ok: true, storage: 'indexeddb', rolledBack: true, atomicRollback: true, revision: delRev });
      };
      tx.onerror = () => {
        if (collisionError) {
          finish({ ok: false, collision: true, atomicRollback: true, rolledBack: false, error: collisionError });
          return;
        }
        if (!capturedError) capturedError = tx.error;
        const info = classifyStorageError(capturedError, 'Falha na transação de reversão da cópia.');
        finish({ ok: false, atomicRollback: false, rolledBack: false, ...info });
      };
      tx.onabort = () => {
        if (collisionError) {
          finish({ ok: false, collision: true, atomicRollback: true, rolledBack: false, error: collisionError });
          return;
        }
        const info = classifyStorageError(
          capturedError || tx.error,
          'Transação de reversão abortada.'
        );
        finish({ ok: false, atomicRollback: false, rolledBack: false, ...info });
      };

      const store = tx.objectStore(STORES.projects);
      const getReq = store.get(projectId);
      getReq.onsuccess = () => {
        const existing = getReq.result as VersionedProjectRecord | undefined;
        if (!existing) {
          // Already absent in IndexedDB; nothing to delete
          return;
        }
        if (
          existing.reuseAttemptToken !== token ||
          getRecordVersion(existing) !== opts.expectedRevision
        ) {
          collisionError =
            'Reversão bloqueada: a cópia foi alterada por outra aba após a gravação e foi preservada.';
          try { tx.abort(); } catch {}
          return;
        }

        delRev = nextStorageRevision();
        try {
          store.delete(projectId);
        } catch (delErr) {
          capturedError = delErr;
          try { tx.abort(); } catch {}
        }
      };
      getReq.onerror = () => {
        capturedError = getReq.error;
        try { tx.abort(); } catch {}
      };
    } catch (err) {
      const info = classifyStorageError(err, 'Falha ao iniciar transação de reversão.');
      finish({ ok: false, atomicRollback: false, rolledBack: false, ...info });
    }
  });
}

export async function deleteProjectDB(id: string): Promise<StorageWriteResult> {
  return deleteCollectionRecordDB<VersionedProjectRecord>(STORES.projects, LS_KEYS.projects, 'projects', id);
}

export async function loadAllProjectsDB(): Promise<ProjectRecord[]> {
  return loadReconciledCollectionDB<VersionedProjectRecord>(
    STORES.projects,
    LS_KEYS.projects,
    'projects',
    (a, b) => b.updatedAt - a.updatedAt
  );
}

// ==================== ATOMIC MULTI-STORE RESTORE TRANSACTION ====================
/**
 * Persists assets, projects, stickers, templates, and optional workspace atomically
 * in a single IndexedDB readwrite transaction across all 5 stores.
 *
 * Synchronous exceptions after queuing operations explicitly abort the open transaction
 * and AWAIT the definitive `tx.onabort` / `tx.oncomplete` outcome before resolving.
 * Never claims rollback succeeded unless `tx.onabort` confirms it (or tx never opened).
 *
 * When IndexedDB is unavailable and fallback uses localStorage, rollback is explicitly
 * marked as best-effort (`atomicRollback: false`) because localStorage has no transactions.
 */
export async function commitAtomicBackupRestoreDB(
  batch: AtomicRestoreBatch,
  options?: AtomicRestoreOptions
): Promise<StorageWriteResult> {
  const rev = nextStorageRevision();
  const db = await openStudioDB();

  if (!db) {
    if (batch.assets.length > 0) {
      return {
        ok: false,
        rolledBack: true,
        atomicRollback: true,
        error: 'IndexedDB indisponível: não é possível gravar as mídias do backup com segurança.',
      };
    }
    const ls = getLocalStorageGlobal();
    if (!ls) {
      return {
        ok: false,
        rolledBack: true,
        atomicRollback: true,
        error: 'Nenhum armazenamento local disponível para restaurar o backup.',
      };
    }
    const prevProjects = ls.getItem(LS_KEYS.projects);
    const prevStickers = ls.getItem(LS_KEYS.stickers);
    const prevTemplates = ls.getItem(LS_KEYS.templates);
    const prevWorkspace = ls.getItem(LS_KEYS.workspace);

    try {
      const existingProjects = prevProjects ? (JSON.parse(prevProjects) as VersionedProjectRecord[]) : [];
      const existingStickers = prevStickers ? (JSON.parse(prevStickers) as VersionedSavedSticker[]) : [];
      const existingTemplates = prevTemplates ? (JSON.parse(prevTemplates) as VersionedUserTemplate[]) : [];

      const projMap = new Map(existingProjects.map((p) => [p.id, p]));
      batch.projects.forEach((p, idx) => {
        options?.onBeforeRecordWrite?.(STORES.projects, idx, p);
        projMap.set(p.id, { ...p, _storageRev: rev });
      });
      ls.setItem(LS_KEYS.projects, JSON.stringify(Array.from(projMap.values())));

      const stkMap = new Map(existingStickers.map((s) => [s.id, s]));
      batch.stickers.forEach((s, idx) => {
        options?.onBeforeRecordWrite?.(STORES.stickers, idx, s);
        stkMap.set(s.id, { ...s, _storageRev: rev });
      });
      ls.setItem(LS_KEYS.stickers, JSON.stringify(Array.from(stkMap.values())));

      const tplMap = new Map(existingTemplates.map((t) => [t.id, t]));
      batch.templates.forEach((t, idx) => {
        options?.onBeforeRecordWrite?.(STORES.templates, idx, t);
        tplMap.set(t.id, { ...t, _storageRev: rev });
      });
      ls.setItem(LS_KEYS.templates, JSON.stringify(Array.from(tplMap.values())));

      if (batch.workspace) {
        const wsStamped: WorkspacePayload = { ...batch.workspace, _storageRev: rev };
        options?.onBeforeRecordWrite?.(STORES.workspace, 0, wsStamped);
        ls.setItem(LS_KEYS.workspace, JSON.stringify(wsStamped));
      }

      return { ok: true, storage: 'localstorage', revision: rev, fallbackUsed: true };
    } catch (err) {
      let bestEffortRestored = true;
      try {
        if (prevProjects === null) ls.removeItem(LS_KEYS.projects);
        else ls.setItem(LS_KEYS.projects, prevProjects);
        if (prevStickers === null) ls.removeItem(LS_KEYS.stickers);
        else ls.setItem(LS_KEYS.stickers, prevStickers);
        if (prevTemplates === null) ls.removeItem(LS_KEYS.templates);
        else ls.setItem(LS_KEYS.templates, prevTemplates);
        if (prevWorkspace === null) ls.removeItem(LS_KEYS.workspace);
        else ls.setItem(LS_KEYS.workspace, prevWorkspace);
      } catch {
        bestEffortRestored = false;
      }
      const info = classifyStorageError(
        err,
        bestEffortRestored
          ? 'Falha ao gravar backup no localStorage. Foi executada reversão de melhor esforço (localStorage não garante rollback atômico).'
          : 'Falha ao gravar backup no localStorage e a reversão de melhor esforço também falhou.'
      );
      return {
        ok: false,
        ...info,
        rolledBack: bestEffortRestored,
        atomicRollback: false,
        fallbackUsed: true,
      };
    }
  }

  const storeNames = [
    STORES.assets,
    STORES.projects,
    STORES.stickers,
    STORES.templates,
    STORES.workspace,
  ];

  return new Promise((resolve) => {
    let settled = false;
    let tx: IDBTransaction | null = null;
    let capturedError: unknown = null;
    let abortRequested = false;

    const finish = (res: StorageWriteResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    try {
      tx = db.transaction(storeNames, 'readwrite');

      tx.oncomplete = () => {
        if (abortRequested || capturedError) {
          // Transaction committed despite an error/abort request — NEVER claim rollback succeeded!
          const info = classifyStorageError(
            capturedError,
            'Erro durante a restauração; a transação foi confirmada antes do aborto e pode conter dados parciais.'
          );
          finish({
            ok: false,
            ...info,
            rolledBack: false,
            atomicRollback: false,
          });
          return;
        }

        // Hydrate committed assets into in-memory cache ONLY after tx.oncomplete
        for (const rec of batch.assets) {
          assetStore.cacheAssetInMemory(rec.id, rec.dataUrl);
        }
        // Clean up any older localStorage fallback copies superseded by this authoritative IDB commit
        if (batch.workspace) removeLocalStorageKeyIfNotNewer(LS_KEYS.workspace, rev);
        for (const p of batch.projects) {
          removeFromLocalStorageListIfNotNewer<VersionedProjectRecord>(LS_KEYS.projects, p.id, rev);
          clearTombstoneIfNotNewer('projects', p.id, rev);
        }
        for (const s of batch.stickers) {
          removeFromLocalStorageListIfNotNewer<VersionedSavedSticker>(LS_KEYS.stickers, s.id, rev);
          clearTombstoneIfNotNewer('stickers', s.id, rev);
        }
        for (const t of batch.templates) {
          removeFromLocalStorageListIfNotNewer<VersionedUserTemplate>(LS_KEYS.templates, t.id, rev);
          clearTombstoneIfNotNewer('templates', t.id, rev);
        }

        finish({
          ok: true,
          storage: 'indexeddb',
          revision: rev,
          rolledBack: false,
          atomicRollback: true,
        });
      };

      tx.onerror = () => {
        if (!capturedError && tx?.error) capturedError = tx.error;
        // Wait for tx.onabort to confirm rollback; explicitly request abort if not already requested
        if (!abortRequested && tx) {
          abortRequested = true;
          try {
            tx.abort();
          } catch {
            // Transaction may already be aborting; wait for onabort/oncomplete
          }
        }
      };

      tx.onabort = () => {
        // IndexedDB definitively aborted and rolled back all queued operations across all 5 stores
        const info = classifyStorageError(
          capturedError || tx?.error,
          'Restauração abortada e revertida atomicamente no IndexedDB.'
        );
        finish({
          ok: false,
          ...info,
          rolledBack: true,
          atomicRollback: true,
        });
      };

      const assetsStore = tx.objectStore(STORES.assets);
      const projectsStore = tx.objectStore(STORES.projects);
      const stickersStore = tx.objectStore(STORES.stickers);
      const templatesStore = tx.objectStore(STORES.templates);
      const workspaceStore = tx.objectStore(STORES.workspace);

      const safePut = (store: IDBObjectStore, storeName: string, idx: number, value: unknown) => {
        options?.onBeforeRecordWrite?.(storeName, idx, value);
        const req = store.put(value);
        req.onerror = () => {
          if (!capturedError) capturedError = req.error || tx?.error;
          if (!abortRequested && tx) {
            abortRequested = true;
            try {
              tx.abort();
            } catch {
              // already aborting
            }
          }
        };
      };

      const stampedProjects: VersionedProjectRecord[] = batch.projects.map((p) => ({
        ...p,
        _storageRev: rev,
      }));
      const stampedStickers: VersionedSavedSticker[] = batch.stickers.map((s) => ({
        ...s,
        _storageRev: rev,
      }));
      const stampedTemplates: VersionedUserTemplate[] = batch.templates.map((t) => ({
        ...t,
        _storageRev: rev,
      }));
      const stampedWorkspace: WorkspacePayload | undefined = batch.workspace
        ? { ...batch.workspace, _storageRev: rev }
        : undefined;

      batch.assets.forEach((rec, idx) => safePut(assetsStore, STORES.assets, idx, rec));
      stampedProjects.forEach((proj, idx) => safePut(projectsStore, STORES.projects, idx, proj));
      stampedStickers.forEach((stk, idx) => safePut(stickersStore, STORES.stickers, idx, stk));
      stampedTemplates.forEach((tpl, idx) => safePut(templatesStore, STORES.templates, idx, tpl));
      if (stampedWorkspace) {
        safePut(workspaceStore, STORES.workspace, 0, stampedWorkspace);
      }
    } catch (err) {
      capturedError = err;
      if (tx) {
        // CRITICAL: explicitly abort the open transaction and AWAIT tx.onabort / tx.oncomplete!
        abortRequested = true;
        try {
          tx.abort();
          return;
        } catch (abortErr) {
          // tx.abort() threw (e.g. transaction already finished). Give already-queued onabort/oncomplete
          // a chance to fire; if neither fires, report honestly WITHOUT claiming rollback succeeded.
          setTimeout(() => {
            if (!settled) {
              const info = classifyStorageError(
                capturedError || abortErr,
                'Erro durante a restauração; não foi possível confirmar a reversão da transação.'
              );
              finish({
                ok: false,
                ...info,
                rolledBack: false,
                atomicRollback: false,
              });
            }
          }, 50);
          return;
        }
      }

      // Transaction was never opened -> nothing was queued.
      const info = classifyStorageError(
        err,
        'Falha ao iniciar transação de restauração no IndexedDB (nenhuma operação foi enfileirada).'
      );
      finish({
        ok: false,
        ...info,
        rolledBack: true,
        atomicRollback: true,
      });
    }
  });
}

// ==================== PROCEDURAL LOCAL DEMO PHOTOS (ZERO CORS) ====================
export async function initLocalDemoPhotos(): Promise<DemoPhotoItem[]> {
  const specs: Array<{ id: string; name: string; draw: (c: CanvasRenderingContext2D, w: number, h: number) => void }> = [
    {
      id: 'demo_cafe_manha',
      name: 'Café Manhã',
      draw: (c, w, h) => {
        const g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#FAF0E2');
        g.addColorStop(0.5, '#D7A97C');
        g.addColorStop(1, '#5A3820');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        const rg = c.createRadialGradient(w * 0.25, h * 0.18, 20, w * 0.25, h * 0.18, 620);
        rg.addColorStop(0, 'rgba(255,250,235,0.65)');
        rg.addColorStop(1, 'rgba(255,250,235,0)');
        c.fillStyle = rg;
        c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(42,24,14,0.25)';
        c.beginPath();
        c.arc(w * 0.54, h * 0.48, 250, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#F7EFE4';
        c.beginPath();
        c.arc(w * 0.5, h * 0.46, 235, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#E6D6C3';
        c.beginPath();
        c.arc(w * 0.5, h * 0.46, 178, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#3C2214';
        c.beginPath();
        c.arc(w * 0.5, h * 0.46, 146, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = 'rgba(246,232,213,0.9)';
        c.beginPath();
        c.ellipse(w * 0.5, h * 0.45, 58, 34, -0.35, 0, Math.PI * 2);
        c.fill();
        c.beginPath();
        c.arc(w * 0.47, h * 0.42, 22, 0, Math.PI * 2);
        c.fill();
      },
    },
    {
      id: 'demo_golden_hour',
      name: 'Golden Hour',
      draw: (c, w, h) => {
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#1B1642');
        g.addColorStop(0.36, '#9D174D');
        g.addColorStop(0.68, '#EA580C');
        g.addColorStop(0.92, '#FACC15');
        g.addColorStop(1, '#FEF08A');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        const sg = c.createRadialGradient(w * 0.5, h * 0.54, 40, w * 0.5, h * 0.54, 420);
        sg.addColorStop(0, 'rgba(255,250,210,0.95)');
        sg.addColorStop(0.35, 'rgba(253,186,116,0.45)');
        sg.addColorStop(1, 'rgba(253,186,116,0)');
        c.fillStyle = sg;
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#FFF9DB';
        c.beginPath();
        c.arc(w * 0.5, h * 0.54, 132, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#3B1538';
        c.beginPath();
        c.moveTo(0, h * 0.72);
        c.lineTo(w * 0.28, h * 0.62);
        c.lineTo(w * 0.64, h * 0.71);
        c.lineTo(w, h * 0.63);
        c.lineTo(w, h);
        c.lineTo(0, h);
        c.closePath();
        c.fill();
        c.fillStyle = '#180A26';
        c.beginPath();
        c.moveTo(0, h * 0.8);
        c.lineTo(w * 0.38, h * 0.72);
        c.lineTo(w * 0.74, h * 0.81);
        c.lineTo(w, h * 0.75);
        c.lineTo(w, h);
        c.lineTo(0, h);
        c.closePath();
        c.fill();
      },
    },
    {
      id: 'demo_editorial_arch',
      name: 'Editorial',
      draw: (c, w, h) => {
        const g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#F7F1E8');
        g.addColorStop(1, '#DFCBB7');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        c.fillStyle = '#C99672';
        c.beginPath();
        c.arc(w * 0.5, h * 0.42, 260, Math.PI, 0);
        c.lineTo(w * 0.5 + 260, h * 0.88);
        c.lineTo(w * 0.5 - 260, h * 0.88);
        c.closePath();
        c.fill();
        c.fillStyle = '#A87352';
        c.beginPath();
        c.arc(w * 0.54, h * 0.45, 220, Math.PI, 0);
        c.lineTo(w * 0.54 + 220, h * 0.88);
        c.lineTo(w * 0.54 - 220, h * 0.88);
        c.closePath();
        c.fill();
        const sg = c.createRadialGradient(w * 0.44, h * 0.64, 15, w * 0.5, h * 0.68, 130);
        sg.addColorStop(0, '#FAF5EE');
        sg.addColorStop(1, '#B39880');
        c.fillStyle = sg;
        c.beginPath();
        c.arc(w * 0.5, h * 0.68, 118, 0, Math.PI * 2);
        c.fill();
      },
    },
    {
      id: 'demo_dark_studio',
      name: 'Neon Studio',
      draw: (c, w, h) => {
        const g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#070A16');
        g.addColorStop(0.5, '#17143A');
        g.addColorStop(1, '#360B3F');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        const orbs: Array<[string, number, number, number]> = [
          ['rgba(132, 94, 247, 0.72)', 220, 340, 340],
          ['rgba(255, 107, 139, 0.65)', 720, 760, 360],
          ['rgba(56, 189, 248, 0.45)', 290, 1120, 310],
        ];
        orbs.forEach(([col, x, y, r]) => {
          const rg = c.createRadialGradient(x, y, 10, x, y, r);
          rg.addColorStop(0, col);
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          c.fillStyle = rg;
          c.fillRect(0, 0, w, h);
        });
        c.strokeStyle = 'rgba(255,255,255,0.16)';
        c.lineWidth = 4;
        c.beginPath();
        c.arc(w * 0.5, h * 0.48, 220, 0, Math.PI * 2);
        c.stroke();
      },
    },
    {
      id: 'demo_botanico',
      name: 'Botânico',
      draw: (c, w, h) => {
        const g = c.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#E9F2EA');
        g.addColorStop(0.55, '#B6CEB9');
        g.addColorStop(1, '#3D5E46');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(30, 58, 40, 0.42)';
        for (let i = 0; i < 6; i++) {
          c.save();
          c.translate(w * 0.2 + i * 115, h * 0.35 + (i % 2) * 260);
          c.rotate(-0.55 + i * 0.2);
          c.beginPath();
          c.ellipse(0, 0, 210, 68, 0, 0, Math.PI * 2);
          c.fill();
          c.restore();
        }
        c.fillStyle = 'rgba(255, 252, 238, 0.32)';
        c.fillRect(w * 0.14, h * 0.14, w * 0.72, h * 0.32);
      },
    },
    {
      id: 'demo_mar_dourado',
      name: 'Brisa Mar',
      draw: (c, w, h) => {
        const g = c.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#C7E8F3');
        g.addColorStop(0.42, '#78B9CE');
        g.addColorStop(0.66, '#2D6B84');
        g.addColorStop(0.75, '#EBD6B9');
        g.addColorStop(1, '#CFA97E');
        c.fillStyle = g;
        c.fillRect(0, 0, w, h);
        c.fillStyle = 'rgba(255,255,255,0.28)';
        for (let i = 0; i < 16; i++) {
          c.fillRect(w * 0.12 + (i % 3) * 140, h * 0.46 + i * 18, 220 - i * 6, 4);
        }
      },
    },
  ];

  const items: DemoPhotoItem[] = [];
  for (const sp of specs) {
    const existing = assetStore.getDataUrl(sp.id);
    if (existing) {
      items.push({ assetId: sp.id, name: sp.name, dataUrl: existing });
      continue;
    }
    const off = document.createElement('canvas');
    off.width = 900;
    off.height = 1400;
    const octx = off.getContext('2d');
    if (octx) sp.draw(octx, 900, 1400);
    const dataUrl = off.toDataURL('image/jpeg', 0.9);
    await assetStore.registerAsset(dataUrl, sp.name, sp.id, false);
    items.push({ assetId: sp.id, name: sp.name, dataUrl });
  }
  return items;
}
