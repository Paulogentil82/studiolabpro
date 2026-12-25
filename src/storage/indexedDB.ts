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
} as const;

export interface WorkspacePayload {
  key: 'main';
  activeProjectId?: string;
  canvasFormat?: CanvasFormatId;
  audio?: ProjectAudioConfig | null;
  captionData?: ProjectCaptionData;
  editorialStatus?: EditorialStatus;
  scheduledDate?: string;
  stories: StoryDoc[];
  currentStoryId: string;
  brand: BrandKit;
  updatedAt: number;
}

export interface StorageWriteResult {
  ok: boolean;
  storage?: 'indexeddb' | 'localstorage';
  error?: string;
  quotaExceeded?: boolean;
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

export function classifyStorageError(err: unknown, fallbackMessage = 'Falha ao gravar no armazenamento local.'): {
  error: string;
  quotaExceeded: boolean;
} {
  if (!err) return { error: fallbackMessage, quotaExceeded: false };
  const name = typeof err === 'object' && 'name' in err ? String((err as { name?: unknown }).name || '') : '';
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

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function resetStudioDBConnectionForTests(): void {
  dbPromise = null;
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
    const finish = (res: StorageWriteResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).put(value);
      req.onerror = () => {
        const info = classifyStorageError(req.error || tx.error, `Falha ao gravar em ${storeName}.`);
        finish({ ok: false, ...info });
      };
      tx.oncomplete = () => finish({ ok: true, storage: 'indexeddb' });
      tx.onerror = () => {
        const info = classifyStorageError(tx.error || req.error, `Falha na transação de ${storeName}.`);
        finish({ ok: false, ...info });
      };
      tx.onabort = () => {
        const info = classifyStorageError(tx.error || req.error, `Transação abortada em ${storeName}.`);
        finish({ ok: false, ...info });
      };
    } catch (err) {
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
    const finish = (res: StorageWriteResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    try {
      const tx = db.transaction(storeName, 'readwrite');
      const req = tx.objectStore(storeName).delete(key);
      req.onerror = () => {
        const info = classifyStorageError(req.error || tx.error, `Falha ao excluir de ${storeName}.`);
        finish({ ok: false, ...info });
      };
      tx.oncomplete = () => finish({ ok: true, storage: 'indexeddb' });
      tx.onerror = () => {
        const info = classifyStorageError(tx.error || req.error, `Falha na transação de exclusão em ${storeName}.`);
        finish({ ok: false, ...info });
      };
      tx.onabort = () => {
        const info = classifyStorageError(tx.error || req.error, `Transação de exclusão abortada em ${storeName}.`);
        finish({ ok: false, ...info });
      };
    } catch (err) {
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

    // Attempt lazy fetch from IDB if not yet hydrated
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
    return { ok: true, storage: 'localstorage' };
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

// ==================== WORKSPACE / STICKERS / TEMPLATES / PROJECTS PERSISTENCE ====================
export async function saveWorkspaceDB(payload: WorkspacePayload): Promise<StorageWriteResult> {
  const idbRes = await putRecord(STORES.workspace, payload);
  if (idbRes.ok) return idbRes;
  const lsRes = writeLocalStorageJson(LS_KEYS.workspace, payload);
  if (lsRes.ok) return lsRes;
  return {
    ok: false,
    quotaExceeded: Boolean(idbRes.quotaExceeded || lsRes.quotaExceeded),
    error: idbRes.quotaExceeded || lsRes.quotaExceeded
      ? 'Espaço de armazenamento esgotado (cota excedida) ao salvar workspace.'
      : idbRes.error || lsRes.error || 'Falha ao salvar workspace.',
  };
}

export async function loadWorkspaceDB(): Promise<WorkspacePayload | null> {
  const rec = await getRecord<WorkspacePayload>(STORES.workspace, 'main');
  if (rec) return rec;
  return readLocalStorageJson<WorkspacePayload>(LS_KEYS.workspace);
}

export async function saveStickerDB(sticker: SavedSticker): Promise<StorageWriteResult> {
  const idbRes = await putRecord(STORES.stickers, sticker);
  if (idbRes.ok) return idbRes;
  const existing = readLocalStorageJson<SavedSticker[]>(LS_KEYS.stickers) || [];
  const merged = [sticker, ...existing.filter((s) => s.id !== sticker.id)];
  const lsRes = writeLocalStorageJson(LS_KEYS.stickers, merged);
  if (lsRes.ok) return lsRes;
  return {
    ok: false,
    quotaExceeded: Boolean(idbRes.quotaExceeded || lsRes.quotaExceeded),
    error: idbRes.error || lsRes.error || 'Falha ao salvar figurinha.',
  };
}

export async function deleteStickerDB(id: string): Promise<StorageWriteResult> {
  const idbRes = await deleteRecord(STORES.stickers, id);
  if (idbRes.ok) return idbRes;
  const existing = readLocalStorageJson<SavedSticker[]>(LS_KEYS.stickers) || [];
  return writeLocalStorageJson(
    LS_KEYS.stickers,
    existing.filter((s) => s.id !== id)
  );
}

export async function loadAllStickersDB(): Promise<SavedSticker[]> {
  const items = await getAllRecords<SavedSticker>(STORES.stickers);
  if (items.length > 0) {
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }
  const lsItems = readLocalStorageJson<SavedSticker[]>(LS_KEYS.stickers);
  return lsItems ? lsItems.sort((a, b) => b.createdAt - a.createdAt) : [];
}

export async function saveTemplateDB(tpl: UserTemplate): Promise<StorageWriteResult> {
  const idbRes = await putRecord(STORES.templates, tpl);
  if (idbRes.ok) return idbRes;
  const existing = readLocalStorageJson<UserTemplate[]>(LS_KEYS.templates) || [];
  const merged = [tpl, ...existing.filter((t) => t.id !== tpl.id)];
  const lsRes = writeLocalStorageJson(LS_KEYS.templates, merged);
  if (lsRes.ok) return lsRes;
  return {
    ok: false,
    quotaExceeded: Boolean(idbRes.quotaExceeded || lsRes.quotaExceeded),
    error: idbRes.error || lsRes.error || 'Falha ao salvar template.',
  };
}

export async function deleteTemplateDB(id: string): Promise<StorageWriteResult> {
  const idbRes = await deleteRecord(STORES.templates, id);
  if (idbRes.ok) return idbRes;
  const existing = readLocalStorageJson<UserTemplate[]>(LS_KEYS.templates) || [];
  return writeLocalStorageJson(
    LS_KEYS.templates,
    existing.filter((t) => t.id !== id)
  );
}

export async function loadAllTemplatesDB(): Promise<UserTemplate[]> {
  const items = await getAllRecords<UserTemplate>(STORES.templates);
  if (items.length > 0) {
    return items.sort((a, b) => b.createdAt - a.createdAt);
  }
  const lsItems = readLocalStorageJson<UserTemplate[]>(LS_KEYS.templates);
  return lsItems ? lsItems.sort((a, b) => b.createdAt - a.createdAt) : [];
}

export async function saveProjectDB(project: ProjectRecord): Promise<StorageWriteResult> {
  const idbRes = await putRecord(STORES.projects, project);
  if (idbRes.ok) return idbRes;
  const existing = readLocalStorageJson<ProjectRecord[]>(LS_KEYS.projects) || [];
  const merged = [project, ...existing.filter((p) => p.id !== project.id)];
  const lsRes = writeLocalStorageJson(LS_KEYS.projects, merged);
  if (lsRes.ok) return lsRes;
  return {
    ok: false,
    quotaExceeded: Boolean(idbRes.quotaExceeded || lsRes.quotaExceeded),
    error: idbRes.quotaExceeded || lsRes.quotaExceeded
      ? 'Espaço de armazenamento esgotado (cota excedida) ao salvar projeto.'
      : idbRes.error || lsRes.error || 'Falha ao salvar projeto.',
  };
}

export async function deleteProjectDB(id: string): Promise<StorageWriteResult> {
  const idbRes = await deleteRecord(STORES.projects, id);
  if (idbRes.ok) return idbRes;
  const existing = readLocalStorageJson<ProjectRecord[]>(LS_KEYS.projects) || [];
  return writeLocalStorageJson(
    LS_KEYS.projects,
    existing.filter((p) => p.id !== id)
  );
}

export async function loadAllProjectsDB(): Promise<ProjectRecord[]> {
  const items = await getAllRecords<ProjectRecord>(STORES.projects);
  if (items.length > 0) {
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  const lsItems = readLocalStorageJson<ProjectRecord[]>(LS_KEYS.projects);
  return lsItems ? lsItems.sort((a, b) => b.updatedAt - a.updatedAt) : [];
}

// ==================== ATOMIC MULTI-STORE RESTORE TRANSACTION ====================
/**
 * Persists assets, projects, stickers, templates, and optional workspace atomically
 * in a single IndexedDB readwrite transaction across all 5 stores.
 * If ANY write fails (error, quota exceeded, or abort), IndexedDB rolls back the
 * entire transaction so zero partial records are committed.
 */
export async function commitAtomicBackupRestoreDB(
  batch: AtomicRestoreBatch,
  options?: AtomicRestoreOptions
): Promise<StorageWriteResult> {
  const db = await openStudioDB();
  if (!db) {
    // If IndexedDB is unavailable and the backup includes binary assets, do not drop them silently
    if (batch.assets.length > 0) {
      return {
        ok: false,
        error: 'IndexedDB indisponível: não é possível gravar as mídias do backup com segurança.',
      };
    }
    const ls = getLocalStorageGlobal();
    if (!ls) {
      return { ok: false, error: 'Nenhum armazenamento local disponível para restaurar o backup.' };
    }
    const prevProjects = ls.getItem(LS_KEYS.projects);
    const prevStickers = ls.getItem(LS_KEYS.stickers);
    const prevTemplates = ls.getItem(LS_KEYS.templates);
    const prevWorkspace = ls.getItem(LS_KEYS.workspace);

    try {
      const existingProjects = prevProjects ? (JSON.parse(prevProjects) as ProjectRecord[]) : [];
      const existingStickers = prevStickers ? (JSON.parse(prevStickers) as SavedSticker[]) : [];
      const existingTemplates = prevTemplates ? (JSON.parse(prevTemplates) as UserTemplate[]) : [];

      const projMap = new Map(existingProjects.map((p) => [p.id, p]));
      batch.projects.forEach((p, idx) => {
        options?.onBeforeRecordWrite?.(STORES.projects, idx, p);
        projMap.set(p.id, p);
      });
      ls.setItem(LS_KEYS.projects, JSON.stringify(Array.from(projMap.values())));

      const stkMap = new Map(existingStickers.map((s) => [s.id, s]));
      batch.stickers.forEach((s, idx) => {
        options?.onBeforeRecordWrite?.(STORES.stickers, idx, s);
        stkMap.set(s.id, s);
      });
      ls.setItem(LS_KEYS.stickers, JSON.stringify(Array.from(stkMap.values())));

      const tplMap = new Map(existingTemplates.map((t) => [t.id, t]));
      batch.templates.forEach((t, idx) => {
        options?.onBeforeRecordWrite?.(STORES.templates, idx, t);
        tplMap.set(t.id, t);
      });
      ls.setItem(LS_KEYS.templates, JSON.stringify(Array.from(tplMap.values())));

      if (batch.workspace) {
        options?.onBeforeRecordWrite?.(STORES.workspace, 0, batch.workspace);
        ls.setItem(LS_KEYS.workspace, JSON.stringify(batch.workspace));
      }

      return { ok: true, storage: 'localstorage' };
    } catch (err) {
      // Roll back localStorage to pre-restore snapshot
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
        // Best-effort rollback
      }
      const info = classifyStorageError(err, 'Falha ao gravar backup no armazenamento local.');
      return { ok: false, ...info };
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
    let capturedError: unknown = null;
    const finish = (res: StorageWriteResult) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };

    try {
      const tx = db.transaction(storeNames, 'readwrite');
      const assetsStore = tx.objectStore(STORES.assets);
      const projectsStore = tx.objectStore(STORES.projects);
      const stickersStore = tx.objectStore(STORES.stickers);
      const templatesStore = tx.objectStore(STORES.templates);
      const workspaceStore = tx.objectStore(STORES.workspace);

      tx.oncomplete = () => {
        // Hydrate committed assets into in-memory cache only AFTER transaction commits
        for (const rec of batch.assets) {
          assetStore.cacheAssetInMemory(rec.id, rec.dataUrl);
        }
        finish({ ok: true, storage: 'indexeddb' });
      };

      tx.onerror = () => {
        const info = classifyStorageError(
          capturedError || tx.error,
          'Falha na transação de restauração. Alterações revertidas.'
        );
        finish({ ok: false, ...info });
      };

      tx.onabort = () => {
        const info = classifyStorageError(
          capturedError || tx.error,
          'Restauração abortada e revertida atomicamente.'
        );
        finish({ ok: false, ...info });
      };

      const safePut = (store: IDBObjectStore, storeName: string, idx: number, value: unknown) => {
        options?.onBeforeRecordWrite?.(storeName, idx, value);
        const req = store.put(value);
        req.onerror = () => {
          if (!capturedError) capturedError = req.error || tx.error;
          try {
            tx.abort();
          } catch {
            // already aborting
          }
        };
      };

      batch.assets.forEach((rec, idx) => safePut(assetsStore, STORES.assets, idx, rec));
      batch.projects.forEach((proj, idx) => safePut(projectsStore, STORES.projects, idx, proj));
      batch.stickers.forEach((stk, idx) => safePut(stickersStore, STORES.stickers, idx, stk));
      batch.templates.forEach((tpl, idx) => safePut(templatesStore, STORES.templates, idx, tpl));
      if (batch.workspace) {
        safePut(workspaceStore, STORES.workspace, 0, batch.workspace);
      }
    } catch (err) {
      capturedError = err;
      const info = classifyStorageError(
        err,
        'Falha durante a gravação do backup. Nenhuma alteração foi confirmada.'
      );
      finish({ ok: false, ...info });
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
