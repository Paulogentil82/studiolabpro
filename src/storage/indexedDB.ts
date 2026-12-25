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

const DB_NAME = 'StoryLabStudioDB_v3';
const DB_VERSION = 2;

const STORES = {
  workspace: 'workspace',
  assets: 'assets',
  stickers: 'stickers',
  templates: 'templates',
  projects: 'projects',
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

let dbPromise: Promise<IDBDatabase | null> | null = null;

export function openStudioDB(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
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
      req.onsuccess = (event) => resolve((event.target as IDBOpenDBRequest).result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

// ==================== ASSET STORE (NEVER STORES HTMLImageElement IN JSON/IDB) ====================
class StudioAssetStore {
  private dataUrls = new Map<string, string>();
  private images = new Map<string, HTMLImageElement>();
  private loading = new Set<string>();
  private listeners = new Set<() => void>();

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify() {
    this.listeners.forEach((fn) => fn());
  }

  async hydrateAllFromDB(): Promise<void> {
    const db = await openStudioDB();
    if (!db) return;
    const records = await new Promise<AssetRecord[]>((resolve) => {
      try {
        const tx = db.transaction(STORES.assets, 'readonly');
        const req = tx.objectStore(STORES.assets).getAll();
        req.onsuccess = () => resolve((req.result as AssetRecord[]) || []);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
    for (const rec of records) {
      this.dataUrls.set(rec.id, rec.dataUrl);
      this.warmImage(rec.id, rec.dataUrl);
    }
  }

  async registerAsset(
    dataUrl: string,
    name = 'Asset',
    customId?: string,
    persist = true
  ): Promise<string> {
    const id = customId || `asset_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.dataUrls.set(id, dataUrl);
    this.warmImage(id, dataUrl);

    if (persist) {
      const mimeMatch = dataUrl.match(/^data:([^;]+);/);
      const record: AssetRecord = {
        id,
        dataUrl,
        mimeType: mimeMatch ? mimeMatch[1] : 'image/png',
        name,
        createdAt: Date.now(),
      };
      await putRecord(STORES.assets, record);
    }
    return id;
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

  private warmImage(assetId: string, dataUrl: string): HTMLImageElement {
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

  async importAssetsMap(map: Record<string, string>): Promise<void> {
    for (const [id, dataUrl] of Object.entries(map)) {
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:')) {
        await this.registerAsset(dataUrl, 'Backup Asset', id, true);
      }
    }
  }
}

export const assetStore = new StudioAssetStore();

// ==================== GENERIC IDB HELPERS ====================
async function putRecord<T>(storeName: string, value: T): Promise<boolean> {
  const db = await openStudioDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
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
    } catch {
      resolve([]);
    }
  });
}

async function deleteRecord(storeName: string, key: string): Promise<boolean> {
  const db = await openStudioDB();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

// ==================== WORKSPACE / STICKERS / TEMPLATES PERSISTENCE ====================
export async function saveWorkspaceDB(payload: WorkspacePayload): Promise<boolean> {
  const ok = await putRecord(STORES.workspace, payload);
  if (!ok) {
    try {
      localStorage.setItem('sl_v3_workspace', JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }
  return true;
}

export async function loadWorkspaceDB(): Promise<WorkspacePayload | null> {
  const rec = await getRecord<WorkspacePayload>(STORES.workspace, 'main');
  if (rec) return rec;
  try {
    const raw = localStorage.getItem('sl_v3_workspace');
    return raw ? (JSON.parse(raw) as WorkspacePayload) : null;
  } catch {
    return null;
  }
}

export async function saveStickerDB(sticker: SavedSticker): Promise<void> {
  await putRecord(STORES.stickers, sticker);
}

export async function deleteStickerDB(id: string): Promise<void> {
  await deleteRecord(STORES.stickers, id);
}

export async function loadAllStickersDB(): Promise<SavedSticker[]> {
  const items = await getAllRecords<SavedSticker>(STORES.stickers);
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveTemplateDB(tpl: UserTemplate): Promise<void> {
  await putRecord(STORES.templates, tpl);
}

export async function deleteTemplateDB(id: string): Promise<void> {
  await deleteRecord(STORES.templates, id);
}

export async function loadAllTemplatesDB(): Promise<UserTemplate[]> {
  const items = await getAllRecords<UserTemplate>(STORES.templates);
  return items.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveProjectDB(project: ProjectRecord): Promise<boolean> {
  const ok = await putRecord(STORES.projects, project);
  if (ok) return true;
  try {
    const existing = await loadAllProjectsDB();
    const merged = [project, ...existing.filter((p) => p.id !== project.id)];
    localStorage.setItem('sl_v3_projects', JSON.stringify(merged));
    return true;
  } catch {
    return false;
  }
}

export async function deleteProjectDB(id: string): Promise<void> {
  const ok = await deleteRecord(STORES.projects, id);
  if (!ok) {
    try {
      const existing = await loadAllProjectsDB();
      localStorage.setItem('sl_v3_projects', JSON.stringify(existing.filter((p) => p.id !== id)));
    } catch {
      // ignore
    }
  }
}

export async function loadAllProjectsDB(): Promise<ProjectRecord[]> {
  const items = await getAllRecords<ProjectRecord>(STORES.projects);
  if (items.length > 0) {
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  try {
    const raw = localStorage.getItem('sl_v3_projects');
    if (raw) {
      const parsed = JSON.parse(raw) as ProjectRecord[];
      return parsed.sort((a, b) => b.updatedAt - a.updatedAt);
    }
  } catch {
    // ignore
  }
  return [];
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
        // Sun rays
        const rg = c.createRadialGradient(w * 0.25, h * 0.18, 20, w * 0.25, h * 0.18, 620);
        rg.addColorStop(0, 'rgba(255,250,235,0.65)');
        rg.addColorStop(1, 'rgba(255,250,235,0)');
        c.fillStyle = rg;
        c.fillRect(0, 0, w, h);
        // Saucer & Cup top-down editorial composition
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
        // Latte art rosetta highlight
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
        // Glowing sun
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
        // Mountain ridge layers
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
        // Architectural terracotta arch
        c.fillStyle = '#C99672';
        c.beginPath();
        c.arc(w * 0.5, h * 0.42, 260, Math.PI, 0);
        c.lineTo(w * 0.5 + 260, h * 0.88);
        c.lineTo(w * 0.5 - 260, h * 0.88);
        c.closePath();
        c.fill();
        // Inner warm shadow
        c.fillStyle = '#A87352';
        c.beginPath();
        c.arc(w * 0.54, h * 0.45, 220, Math.PI, 0);
        c.lineTo(w * 0.54 + 220, h * 0.88);
        c.lineTo(w * 0.54 - 220, h * 0.88);
        c.closePath();
        c.fill();
        // Sculptural ceramic sphere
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
        // Subtle light ring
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
        // Stylized botanical silhouettes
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
        // Soft sunlit window patch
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
        // Shimmering water highlights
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
