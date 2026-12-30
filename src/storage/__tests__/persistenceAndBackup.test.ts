import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  assetStore,
  commitAtomicBackupRestoreDB,
  deleteProjectDB,
  deleteReusedProjectCopyIfUnchangedDB,
  deleteStickerDB,
  deleteTemplateDB,
  loadAllProjectsDB,
  loadAllStickersDB,
  loadAllTemplatesDB,
  loadWorkspaceDB,
  LS_KEYS,
  resetStudioDBConnectionForTests,
  saveProjectDB,
  saveReusedProjectCopyDB,
  saveStickerDB,
  saveTemplateDB,
  saveWorkspaceDB,
  StoragePersistenceError,
  STORES,
  WorkspacePayload,
} from '../indexedDB';
import {
  buildActiveProjectSnapshot,
  buildFullBackupExportPayload,
  buildSingleProjectExportPayload,
  collectAssetIdsFromProjects,
  collectAssetIdsFromStories,
  planMergedRestore,
  validateBackupJson,
} from '../backupManager';
import {
  buildReusedProjectRecord,
  inspectReusableProjectFields,
  persistReusedProject,
} from '../projectReuse';
import {
  applyPageStyleSync,
  computeLogoPlacement,
  detectLogoPlacementConflicts,
  isAmbiguousLogoLayer,
  isStrictLogoLayer,
  previewPageStyleSync,
} from '../../canvasEngine/pageStyleSync';
import {
  applyFramingDragDelta,
  computeCoverDrawRect,
  computePhotoDrawRect,
  sanitizeCropValues,
  sanitizeFitMode,
  sanitizeLetterboxColor,
  sanitizeLetterboxMode,
} from '../../canvasEngine/imageFraming';
import { FILTER_PRESETS } from '../../canvasEngine/renderer';
import {
  loadLibraryPreferences,
  mergeLibraryPreferences,
  recordRecentTemplate,
  saveLibraryPreferences,
  toggleFavoriteTemplate,
} from '../libraryPreferences';
import { persistNewQuickProject } from '../quickCreateProject';
import {
  buildOrganizedExportFileName,
  buildOrganizedZipBlob,
  buildPublicationNotesText,
  resolveSelectedStoriesForExport,
  sanitizeExportFilename,
  shareImageFileSafely,
} from '../exportManager';
import {
  ProjectSaveQueue,
  runSerializedScheduleUpdate,
  SaveStatusTracker,
} from '../projectSchedule';
import {
  buildPersonalTemplateRecord,
  cloneTemplateStoriesForProject,
  getTemplateFormat,
  getTemplatePageCount,
  inspectPersonalTemplateFields,
  inspectTemplateMediaInfo,
} from '../personalTemplates';
import JSZip from 'jszip';
import { adaptStoryToFormat } from '../../canvasEngine/magicResize';
import {
  BrandKit,
  ProjectRecord,
  SavedSticker,
  StoryDoc,
  UserTemplate,
} from '../../types/studio';
import {
  BUILTIN_TEMPLATES,
  buildSequencePack,
  buildTemplateStory,
  createDefaultStory,
  SEQUENCE_PACKS,
  storyHasContent,
  TEMPLATE_CATEGORY_ORDER,
} from '../../canvasEngine/templates';
import {
  buildQuickCreateStories,
  buildQuickCreateStory,
  QUICK_CREATE_LAYOUTS,
} from '../../canvasEngine/quickCreate';
import fs from 'node:fs';
import path from 'node:path';

// ==================== TRANSACTIONAL IN-MEMORY INDEXEDDB MOCK ====================
interface MockIDBConfig {
  failOpen?: boolean;
  failNextPutError?: Error | null;
  quotaLimitBytes?: number | null;
  /** Optional hook to delay a readwrite transaction commit (or inject an error after delay). */
  onReadWriteCommit?: (storeNames: string[], staged: Map<string, Map<string, unknown>>) => Promise<void> | void;
  /** Optional hook to delay IDB open() resolution (simulates out-of-order transaction creation). */
  onOpenDelay?: () => Promise<void> | void;
}

class TransactionalMockIDB {
  public stores = new Map<string, Map<string, unknown>>();
  public config: MockIDBConfig = {};
  private keyPaths = new Map<string, string>();

  createFactory(): IDBFactory {
    const self = this;

    const factory = {
      open(_name: string, _version?: number) {
        const req: Record<string, unknown> = {
          result: null,
          error: null,
          onupgradeneeded: null,
          onsuccess: null,
          onerror: null,
          onblocked: null,
        };

        queueMicrotask(async () => {
          if (self.config.onOpenDelay) {
            await self.config.onOpenDelay();
          }
          if (self.config.failOpen) {
            req.error = new Error('IndexedDB open blocked');
            if (typeof req.onerror === 'function') {
              (req.onerror as (ev: unknown) => void)({ target: req });
            }
            return;
          }

          const db = self.createDatabaseHandle();
          req.result = db;
          if (typeof req.onupgradeneeded === 'function') {
            (req.onupgradeneeded as (ev: unknown) => void)({ target: req });
          }
          if (typeof req.onsuccess === 'function') {
            (req.onsuccess as (ev: unknown) => void)({ target: req });
          }
        });

        return req as unknown as IDBOpenDBRequest;
      },
    };

    return factory as unknown as IDBFactory;
  }

  private getCurrentBytes(extraMap?: Map<string, Map<string, unknown>>): number {
    let total = 0;
    const source = extraMap || this.stores;
    for (const [, map] of source) {
      for (const [, val] of map) {
        total += JSON.stringify(val).length;
      }
    }
    return total;
  }

  private createDatabaseHandle(): IDBDatabase {
    const self = this;

    const objectStoreNames = {
      contains: (name: string) => self.stores.has(name),
    };

    return {
      objectStoreNames,
      onclose: null,
      createObjectStore(name: string, opts?: { keyPath?: string }) {
        if (!self.stores.has(name)) {
          self.stores.set(name, new Map());
        }
        if (opts?.keyPath) {
          self.keyPaths.set(name, opts.keyPath);
        }
        return {};
      },
      transaction(storeNames: string | string[], mode: IDBTransactionMode = 'readonly') {
        const names = Array.isArray(storeNames) ? storeNames : [storeNames];
        // Stage isolated copies of all stores in this transaction for real atomic rollback
        const staged = new Map<string, Map<string, unknown>>();
        for (const [storeName, storeMap] of self.stores.entries()) {
          staged.set(storeName, new Map(storeMap));
        }

        let aborted = false;
        let completed = false;
        let txError: unknown = null;

        const tx: Record<string, unknown> = {
          mode,
          error: null,
          oncomplete: null,
          onerror: null,
          onabort: null,
          abort() {
            if (aborted || completed) return;
            aborted = true;
            // Discard staged mutations — committed self.stores remains untouched!
            queueMicrotask(() => {
              tx.error = txError || Object.assign(new Error('Transaction aborted'), { name: 'AbortError' });
              if (typeof tx.onabort === 'function') {
                (tx.onabort as (ev: unknown) => void)({ target: tx });
              }
            });
          },
          objectStore(storeName: string) {
            if (!names.includes(storeName)) {
              throw new Error(`Store ${storeName} not in transaction scope`);
            }
            const storeMap = staged.get(storeName)!;
            const keyPath = self.keyPaths.get(storeName) || 'id';

            return {
              put(value: Record<string, unknown>) {
                const req: Record<string, unknown> = {
                  result: undefined,
                  error: null,
                  onsuccess: null,
                  onerror: null,
                };
                if (aborted) return req;

                const injected = self.config.failNextPutError;
                if (injected) {
                  self.config.failNextPutError = null;
                  txError = injected;
                  req.error = injected;
                  tx.error = injected;
                  aborted = true;
                  queueMicrotask(() => {
                    if (typeof req.onerror === 'function') {
                      (req.onerror as (ev: unknown) => void)({ target: req });
                    }
                    if (typeof tx.onabort === 'function') {
                      (tx.onabort as (ev: unknown) => void)({ target: tx });
                    }
                  });
                  return req;
                }

                const key = String(value[keyPath]);
                const clonedVal = JSON.parse(JSON.stringify(value));
                storeMap.set(key, clonedVal);

                if (
                  self.config.quotaLimitBytes !== null &&
                  self.config.quotaLimitBytes !== undefined &&
                  self.getCurrentBytes(staged) > self.config.quotaLimitBytes
                ) {
                  const qErr = Object.assign(new Error('QuotaExceededError: storage limit reached'), {
                    name: 'QuotaExceededError',
                  });
                  txError = qErr;
                  req.error = qErr;
                  tx.error = qErr;
                  aborted = true;
                  queueMicrotask(() => {
                    if (typeof req.onerror === 'function') {
                      (req.onerror as (ev: unknown) => void)({ target: req });
                    }
                    if (typeof tx.onabort === 'function') {
                      (tx.onabort as (ev: unknown) => void)({ target: tx });
                    }
                  });
                  return req;
                }

                queueMicrotask(() => {
                  if (aborted) return;
                  req.result = key;
                  if (typeof req.onsuccess === 'function') {
                    (req.onsuccess as (ev: unknown) => void)({ target: req });
                  }
                });
                return req;
              },
              get(key: string) {
                const req: Record<string, unknown> = {
                  result: undefined,
                  error: null,
                  onsuccess: null,
                  onerror: null,
                };
                queueMicrotask(() => {
                  if (aborted) return;
                  const found = storeMap.get(key);
                  req.result = found ? JSON.parse(JSON.stringify(found)) : undefined;
                  if (typeof req.onsuccess === 'function') {
                    (req.onsuccess as (ev: unknown) => void)({ target: req });
                  }
                });
                return req;
              },
              getAll() {
                const req: Record<string, unknown> = {
                  result: [],
                  error: null,
                  onsuccess: null,
                  onerror: null,
                };
                queueMicrotask(() => {
                  if (aborted) return;
                  req.result = Array.from(storeMap.values()).map((v) => JSON.parse(JSON.stringify(v)));
                  if (typeof req.onsuccess === 'function') {
                    (req.onsuccess as (ev: unknown) => void)({ target: req });
                  }
                });
                return req;
              },
              delete(key: string) {
                const req: Record<string, unknown> = {
                  result: undefined,
                  error: null,
                  onsuccess: null,
                  onerror: null,
                };
                if (!aborted) storeMap.delete(key);
                queueMicrotask(() => {
                  if (aborted) return;
                  if (typeof req.onsuccess === 'function') {
                    (req.onsuccess as (ev: unknown) => void)({ target: req });
                  }
                });
                return req;
              },
            };
          },
        };

        // Commit at end of macrotask turn if not aborted
        setTimeout(async () => {
          if (aborted || completed) return;
          if (mode === 'readwrite' && self.config.onReadWriteCommit) {
            try {
              await self.config.onReadWriteCommit(names, staged);
            } catch (hookErr) {
              if (aborted || completed) return;
              aborted = true;
              txError = hookErr;
              tx.error = hookErr;
              if (typeof tx.onabort === 'function') {
                (tx.onabort as (ev: unknown) => void)({ target: tx });
              }
              return;
            }
          }
          if (aborted || completed) return;
          completed = true;
          if (mode === 'readwrite') {
            for (const name of names) {
              const updated = staged.get(name);
              if (updated) self.stores.set(name, updated);
            }
          }
          if (typeof tx.oncomplete === 'function') {
            (tx.oncomplete as (ev: unknown) => void)({ target: tx });
          }
        }, 0);

        return tx;
      },
    } as unknown as IDBDatabase;
  }
}

class MockLocalStorage implements Storage {
  private map = new Map<string, string>();
  public failSetItemError: Error | null = null;
  public quotaLimitBytes: number | null = null;

  get length(): number {
    return this.map.size;
  }

  clear(): void {
    this.map.clear();
  }

  getItem(key: string): string | null {
    return this.map.has(key) ? this.map.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.map.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.failSetItemError) {
      throw this.failSetItemError;
    }
    if (this.quotaLimitBytes !== null) {
      let total = value.length;
      for (const [k, v] of this.map.entries()) {
        if (k !== key) total += v.length;
      }
      if (total > this.quotaLimitBytes) {
        throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
      }
    }
    this.map.set(key, String(value));
  }
}

// ==================== FIXTURE BUILDERS ====================
function makeBrand(logoAssetId?: string): BrandKit {
  return {
    handle: '@studiolab.test',
    colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
    primaryFont: 'Playfair Display',
    secondaryFont: 'Montserrat',
    logoAssetId,
  };
}

function makeStory(id: string, name: string, assetId: string, extraText = 'Headline'): StoryDoc {
  return {
    id,
    name,
    bg: '#090D18',
    layers: [
      {
        id: `img_${id}`,
        name: 'Foto Principal',
        type: 'image',
        assetId,
        shape: 'none',
        radius: 0,
        x: 540,
        y: 960,
        w: 900,
        h: 1200,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
      },
      {
        id: `txt_${id}`,
        name: 'Texto',
        type: 'sticker',
        text: extraText,
        fontFamily: 'Montserrat',
        fontSize: 64,
        fontWeight: 700,
        align: 'center',
        letterSpacing: 0,
        lineHeight: 1.2,
        color: '#FFFFFF',
        color2: '#845EF7',
        effect: 'clean',
        curveRadius: 0,
        maxWidth: 800,
        outlineColor: '#000000',
        outlineWidth: 0,
        x: 540,
        y: 400,
        w: 700,
        h: 120,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
      },
    ],
    filter: {
      preset: 'none',
      intensity: 100,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      temperature: 0,
      vignette: 0,
      scrimTop: 0,
      scrimBottom: 0,
    },
    gobo: { type: 'none', opacity: 0, blur: 0, rotation: 0 },
    effects: {
      grain: false,
      grainAmount: 0,
      lightLeak: false,
      lightLeakAmount: 0,
      softBloom: false,
      softBloomAmount: 0,
    },
  };
}

function makeProject(
  id: string,
  name: string,
  assetId: string,
  opts?: { text?: string; logoAssetId?: string; audioAssetId?: string }
): ProjectRecord {
  const story = makeStory(`story_${id}`, `Story ${name}`, assetId, opts?.text || `Texto ${name}`);
  return {
    id,
    name,
    canvasFormat: 'story-9-16',
    audio: opts?.audioAssetId
      ? {
          assetId: opts.audioAssetId,
          name: 'Trilha Teste',
          durationSec: 12,
          startSec: 0,
          volume: 80,
          fadeOutSec: 1,
          enabled: true,
        }
      : null,
    captionData: { caption: `Legenda ${name}`, hashtags: '#teste', bio: '' },
    stories: [story],
    currentStoryId: story.id,
    brand: makeBrand(opts?.logoAssetId),
    createdAt: 1700000000000,
    updatedAt: 1700000000000,
  };
}

// ==================== TEST SUITE ====================
describe('StudioLabPro — Persistência, Backup Consistente, Restauração Atômica e Importação', () => {
  let mockIDB: TransactionalMockIDB;
  let mockLS: MockLocalStorage;
  const origIDB = (globalThis as { indexedDB?: unknown }).indexedDB;
  const origLS = (globalThis as { localStorage?: unknown }).localStorage;

  beforeEach(() => {
    mockIDB = new TransactionalMockIDB();
    mockLS = new MockLocalStorage();
    Object.defineProperty(globalThis, 'indexedDB', {
      value: mockIDB.createFactory(),
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: mockLS,
      configurable: true,
      writable: true,
    });
    resetStudioDBConnectionForTests();
    assetStore.clearMemoryCacheForTests();
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'indexedDB', {
      value: origIDB,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: origLS,
      configurable: true,
      writable: true,
    });
    resetStudioDBConnectionForTests();
    assetStore.clearMemoryCacheForTests();
  });

  // ------------------------------------------------------------------
  // PRIORIDADE 1 — SALVAMENTO (IndexedDB, localStorage, Quota, Assets, Switch Abort)
  // ------------------------------------------------------------------
  it('P1.1 — Propaga falhas reais de IndexedDB, localStorage e cota (nunca retorna sucesso falso)', async () => {
    const proj = makeProject('p1', 'Campanha 1', 'asset_1');
    const ws: WorkspacePayload = {
      key: 'main',
      activeProjectId: proj.id,
      stories: proj.stories,
      currentStoryId: proj.currentStoryId,
      brand: proj.brand,
      updatedAt: Date.now(),
    };

    // Caso A: IndexedDB falha por cota, localStorage também falha por cota
    mockIDB.config.quotaLimitBytes = 20;
    mockLS.quotaLimitBytes = 20;

    const projRes = await saveProjectDB(proj);
    assert.equal(projRes.ok, false);
    assert.equal(projRes.quotaExceeded, true);
    assert.match(projRes.error || '', /cota|esgotado/i);

    const wsRes = await saveWorkspaceDB(ws);
    assert.equal(wsRes.ok, false);
    assert.equal(wsRes.quotaExceeded, true);

    // Caso B: IndexedDB bloqueado (failOpen), localStorage falha com SecurityError
    resetStudioDBConnectionForTests();
    mockIDB.config.failOpen = true;
    mockIDB.config.quotaLimitBytes = null;
    mockLS.quotaLimitBytes = null;
    mockLS.failSetItemError = new Error('SecurityError: storage disabled');

    const projRes2 = await saveProjectDB(proj);
    assert.equal(projRes2.ok, false);
    assert.equal(projRes2.quotaExceeded, false);

    // Caso C: IndexedDB bloqueado, mas localStorage funciona como fallback
    mockLS.failSetItemError = null;
    const projRes3 = await saveProjectDB(proj);
    assert.equal(projRes3.ok, true);
    assert.equal(projRes3.storage, 'localstorage');
    const loaded = await loadAllProjectsDB();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].id, 'p1');
  });

  it('P1.2 — Propaga falha ao salvar mídia (asset) em cota excedida e notifica assinantes de erro', async () => {
    mockIDB.config.quotaLimitBytes = 10;
    let notifiedError: StoragePersistenceError | null = null;
    const unsub = assetStore.subscribePersistenceErrors((err) => {
      notifiedError = err;
    });

    await assert.rejects(
      () => assetStore.registerAsset('data:image/png;base64,AAAAAAAAAAAAAAAAAAAA', 'Foto Grande', 'asset_fail', true),
      (err: unknown) => {
        assert.ok(err instanceof StoragePersistenceError);
        assert.equal(err.quotaExceeded, true);
        return true;
      }
    );

    assert.ok(notifiedError !== null);
    assert.equal((notifiedError as StoragePersistenceError).quotaExceeded, true);
    // Asset não deve ser mantido no cache em memória como se tivesse sido salvo
    assert.equal(assetStore.getDataUrl('asset_fail'), undefined);
    unsub();
  });

  it('P1.3 — Ao trocar de projeto com falha de gravação, aborta a troca, preserva alterações em memória e marca erro', async () => {
    const p1 = makeProject('p1', 'Projeto Atual', 'a1', { text: 'Original' });
    const p2 = makeProject('p2', 'Outro Projeto', 'a2', { text: 'P2' });
    assert.equal((await saveProjectDB(p1)).ok, true);
    assert.equal((await saveProjectDB(p2)).ok, true);

    // Usuário edita Projeto 1 em memória
    const editedStories = JSON.parse(JSON.stringify(p1.stories)) as StoryDoc[];
    (editedStories[0].layers[1] as { text: string }).text = 'Edição Não Salva Crucial';

    // Simula falha total de armazenamento no momento da troca
    mockIDB.config.quotaLimitBytes = 10;
    mockLS.quotaLimitBytes = 10;

    // Simula o fluxo exato de switchProject:
    let activeProjectId = p1.id;
    let currentStories = editedStories;
    let saveStatus: 'idle' | 'saving' | 'saved' | 'error' = 'idle';

    saveStatus = 'saving';
    const snap = buildActiveProjectSnapshot({
      activeProjectId,
      projects: [p1, p2],
      stories: currentStories,
      currentStoryId: currentStories[0].id,
      brand: p1.brand,
      canvasFormat: 'story-9-16',
      projectAudio: null,
      captionData: p1.captionData!,
    });
    const wsRes = await saveWorkspaceDB(snap.workspace);
    const projRes = snap.updatedProject ? await saveProjectDB(snap.updatedProject) : { ok: true };

    if (!wsRes.ok || !projRes.ok) {
      saveStatus = 'error';
      // Aborta troca!
    } else {
      activeProjectId = p2.id;
      currentStories = p2.stories;
      saveStatus = 'saved';
    }

    assert.equal(saveStatus, 'error');
    assert.equal(activeProjectId, 'p1');
    assert.equal((currentStories[0].layers[1] as { text: string }).text, 'Edição Não Salva Crucial');
  });

  it('P1.4 — IndexedDB com dados antigos + gravação mais recente no localStorage: recupera a versão mais nova e reconcilia o IndexedDB', async () => {
    const oldProj = makeProject('p_sync', 'Versão Antiga IDB', 'a_sync', { text: 'Texto Antigo IDB' });
    const oldWs: WorkspacePayload = {
      key: 'main',
      activeProjectId: oldProj.id,
      stories: oldProj.stories,
      currentStoryId: oldProj.currentStoryId,
      brand: oldProj.brand,
      updatedAt: 1700000000000,
    };

    // 1. Grava versão antiga no IndexedDB
    const idbProjRes = await saveProjectDB(oldProj);
    const idbWsRes = await saveWorkspaceDB(oldWs);
    assert.equal(idbProjRes.ok, true);
    assert.equal(idbProjRes.storage, 'indexeddb');
    assert.equal(idbWsRes.ok, true);
    assert.equal(idbWsRes.storage, 'indexeddb');

    // 2. IndexedDB fica indisponível; usuário grava versão mais recente via fallback de localStorage
    resetStudioDBConnectionForTests();
    mockIDB.config.failOpen = true;

    const newerProj = makeProject('p_sync', 'Versão Nova Fallback LS', 'a_sync', { text: 'Texto Novo LS' });
    const newerWs: WorkspacePayload = {
      key: 'main',
      activeProjectId: newerProj.id,
      stories: newerProj.stories,
      currentStoryId: newerProj.currentStoryId,
      brand: newerProj.brand,
      updatedAt: 1700000050000,
    };

    const lsProjRes = await saveProjectDB(newerProj);
    const lsWsRes = await saveWorkspaceDB(newerWs);
    assert.equal(lsProjRes.ok, true);
    assert.equal(lsProjRes.storage, 'localstorage');
    assert.equal(lsProjRes.fallbackUsed, true);
    assert.ok((lsProjRes.revision || 0) > (idbProjRes.revision || 0));
    assert.equal(lsWsRes.ok, true);
    assert.equal(lsWsRes.storage, 'localstorage');
    assert.equal(lsWsRes.fallbackUsed, true);

    // 3. IndexedDB volta a funcionar (simulando reabertura do navegador) — ainda contém os dados antigos!
    resetStudioDBConnectionForTests();
    mockIDB.config.failOpen = false;

    const loadedWs = await loadWorkspaceDB();
    const loadedProjs = await loadAllProjectsDB();

    // Deve retornar os dados MAIS RECENTES do localStorage (nunca ocultados pelo IDB antigo)
    assert.ok(loadedWs);
    assert.equal((loadedWs!.stories[0].layers[1] as { text: string }).text, 'Texto Novo LS');
    assert.equal(loadedProjs.length, 1);
    assert.equal(loadedProjs[0].name, 'Versão Nova Fallback LS');
    assert.equal((loadedProjs[0].stories[0].layers[1] as { text: string }).text, 'Texto Novo LS');

    // 4. Prova de reconciliação: limpa localStorage e verifica que o IndexedDB já foi atualizado com a versão mais nova
    mockLS.clear();
    const wsAfterReconcile = await loadWorkspaceDB();
    const projsAfterReconcile = await loadAllProjectsDB();
    assert.ok(wsAfterReconcile);
    assert.equal((wsAfterReconcile!.stories[0].layers[1] as { text: string }).text, 'Texto Novo LS');
    assert.equal(projsAfterReconcile.length, 1);
    assert.equal(projsAfterReconcile[0].name, 'Versão Nova Fallback LS');
  });

  it('P1.5 — Exclusão no fallback via tombstone impede ressurreição de projeto antigo no IndexedDB', async () => {
    const p1 = makeProject('p_keep', 'Projeto Mantido', 'a1');
    const p2 = makeProject('p_del', 'Projeto Excluído', 'a2');
    assert.equal((await saveProjectDB(p1)).ok, true);
    assert.equal((await saveProjectDB(p2)).ok, true);

    // IndexedDB fica indisponível durante a exclusão de p_del
    resetStudioDBConnectionForTests();
    mockIDB.config.failOpen = true;
    const delRes = await deleteProjectDB('p_del');
    assert.equal(delRes.ok, true);
    assert.equal(delRes.storage, 'localstorage');
    assert.equal(delRes.fallbackUsed, true);

    // IndexedDB volta — p_del ainda estava lá, mas tombstone deve impedir ressurreição e limpar IDB
    resetStudioDBConnectionForTests();
    mockIDB.config.failOpen = false;
    const loaded = await loadAllProjectsDB();
    assert.deepEqual(loaded.map((p) => p.id), ['p_keep']);

    // Após reconciliação, mesmo limpando localStorage, p_del não volta
    mockLS.clear();
    const reloaded = await loadAllProjectsDB();
    assert.deepEqual(reloaded.map((p) => p.id), ['p_keep']);
  });

  // ------------------------------------------------------------------
  // PRIORIDADE 2 — BACKUP CONSISTENTE (edição imediata + assets ausentes)
  // ------------------------------------------------------------------
  it('P2.1 — Editar e exportar imediatamente antes do autosave inclui a alteração mais recente e restaura com fidelidade', async () => {
    const imgUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const assetId = await assetStore.registerAsset(imgUrl, 'Foto P1', 'asset_immediate');
    const p1 = makeProject('p_immediate', 'Campanha Relâmpago', assetId, { text: 'Texto Antigo' });
    assert.equal((await saveProjectDB(p1)).ok, true);

    // Simula edição imediata em memória SEM aguardar timer de autosave e SEM atualizar projects[] ainda
    const editedStories = JSON.parse(JSON.stringify(p1.stories)) as StoryDoc[];
    (editedStories[0].layers[1] as { text: string }).text = 'Texto Editado Imediatamente';

    // buildActiveProjectSnapshot retorna diretamente o snapshot atualizado sem depender de stateRef após setProjects
    const snap = buildActiveProjectSnapshot({
      activeProjectId: p1.id,
      projects: [p1], // lista ainda com texto antigo!
      stories: editedStories,
      currentStoryId: editedStories[0].id,
      brand: p1.brand,
      canvasFormat: 'story-9-16',
      projectAudio: null,
      captionData: p1.captionData!,
    });

    assert.ok(snap.updatedProject);
    assert.equal((await saveProjectDB(snap.updatedProject!)).ok, true);
    const ids = collectAssetIdsFromStories(snap.updatedProject!.stories, [], [], snap.updatedProject!.brand, snap.updatedProject!.audio);
    const { assets, missing } = await assetStore.resolveAssetsForExport(ids);
    assert.equal(missing.length, 0);
    assert.equal(assets[assetId], imgUrl);

    const exportedJson = JSON.stringify(buildSingleProjectExportPayload(snap.updatedProject!, assets, missing));

    // Valida e confirma que o texto recém-editado está no arquivo exportado
    const validation = validateBackupJson(exportedJson, { expectedKind: 'single-project' });
    assert.equal(validation.valid, true);
    assert.equal(
      (validation.normalized!.projects[0].stories[0].layers[1] as { text: string }).text,
      'Texto Editado Imediatamente'
    );
  });

  it('P2.2 — Detecta assets ausentes na exportação (e recupera assets presentes apenas no IndexedDB)', async () => {
    const imgInDB = 'data:image/png;base64,SU1HX0lOX0RC';
    await assetStore.registerAsset(imgInDB, 'No DB', 'asset_only_in_db', true);
    // Limpa cache em memória para testar busca lazy no IndexedDB
    assetStore.clearMemoryCacheForTests();

    const { assets, missing } = await assetStore.resolveAssetsForExport([
      'asset_only_in_db',
      'asset_inexistente_123',
    ]);

    assert.equal(assets['asset_only_in_db'], imgInDB);
    assert.deepEqual(missing, ['asset_inexistente_123']);
  });

  // ------------------------------------------------------------------
  // PRIORIDADE 3 — RESTAURAÇÃO SEGURA (2+ projetos, validação, colisões, rollback atômico)
  // ------------------------------------------------------------------
  it('P3.1 — Rejeita arquivos JSON inválidos, esquema corrompido ou assets malformados antes de gravar', () => {
    // 1. JSON quebrado
    const r1 = validateBackupJson('{ quebrado');
    assert.equal(r1.valid, false);
    assert.ok(r1.errors.length > 0);

    // 2. Sem projetos
    const r2 = validateBackupJson(JSON.stringify({ type: 'full-backup', version: '3.3', projects: [] }));
    assert.equal(r2.valid, false);

    // 3. Camada com tipo desconhecido
    const badProj = makeProject('p_bad', 'Bad', 'a1');
    (badProj.stories[0].layers[0] as unknown as { type: string }).type = 'invalid-layer-type';
    const r3 = validateBackupJson(JSON.stringify({ type: 'single-project', version: '3.3', project: badProj, assets: {} }));
    assert.equal(r3.valid, false);
    assert.match(r3.errors.join(' '), /tipo de camada desconhecido/i);

    // 4. Asset corrompido (não é data: URL)
    const okProj = makeProject('p_ok', 'Ok', 'a1');
    const r4 = validateBackupJson(
      JSON.stringify({ type: 'single-project', version: '3.3', project: okProj, assets: { a1: 'http://evil.invalid/x.png' } })
    );
    assert.equal(r4.valid, false);
    assert.match(r4.errors.join(' '), /data URL/i);

    // 5. Asset referenciado ausente gera aviso + lista exata de missingAssetIds
    const r5 = validateBackupJson(
      JSON.stringify({ type: 'single-project', version: '3.3', project: okProj, assets: {} })
    );
    assert.equal(r5.valid, true);
    assert.deepEqual(r5.missingAssetIds, ['a1']);
    assert.ok(r5.warnings.length > 0);
  });

  it('P3.2 — Restaura 2 projetos com imagens distintas preservando biblioteca existente e remapeando colisões de projetos, imagens, áudio, figurinhas e templates', async () => {
    // Ambiente existente no dispositivo:
    const existingImg = 'data:image/png;base64,RVhJU1RJTkdfSU1HX0JZVEU=';
    const existingAudio = 'data:audio/mp3;base64,RVhJU1RJTkdfQVVESU8=';
    await assetStore.registerAsset(existingImg, 'Foto Existente', 'shared_asset_id');
    await assetStore.registerAsset(existingAudio, 'Áudio Existente', 'shared_audio_id');

    const existingProj = makeProject('proj_same_id', 'Projeto Existente', 'shared_asset_id', {
      text: 'Texto Existente Intacto',
      audioAssetId: 'shared_audio_id',
    });
    const existingSticker: SavedSticker = {
      id: 'stk_same_id',
      name: 'Sticker Existente',
      assetId: 'shared_asset_id',
      category: 'PNGs',
      favorite: true,
      createdAt: 1700000000000,
      width: 200,
      height: 200,
    };
    const existingTemplate: UserTemplate = {
      id: 'tpl_same_id',
      name: 'Template Existente',
      createdAt: 1700000000000,
      thumbnailAssetId: 'shared_asset_id',
      storySnapshot: existingProj.stories[0],
    };

    assert.equal((await saveProjectDB(existingProj)).ok, true);
    assert.equal((await saveStickerDB(existingSticker)).ok, true);
    assert.equal((await saveTemplateDB(existingTemplate)).ok, true);

    // Backup com 2 projetos, imagens distintas, e colisões propositais de IDs (com bytes DIFERENTES!)
    const backupImg1 = 'data:image/png;base64,QkFDS1VQX0lNR18xX0RJRkZFUkVOVA==';
    const backupImg2 = 'data:image/png;base64,QkFDS1VQX0lNR18yX1VOSVFVRQ==';
    const backupAudio = 'data:audio/mp3;base64,QkFDS1VQX0FVRElPX0RJRkZFUkVOVA==';

    const backupProj1 = makeProject('proj_same_id', 'Campanha Backup 1', 'shared_asset_id', {
      text: 'Texto Backup 1',
      audioAssetId: 'shared_audio_id',
    });
    const backupProj2 = makeProject('proj_backup_2', 'Campanha Backup 2', 'asset_b2', {
      text: 'Texto Backup 2',
    });
    const backupSticker: SavedSticker = {
      id: 'stk_same_id',
      name: 'Sticker Backup',
      assetId: 'shared_asset_id',
      category: 'Frases',
      favorite: false,
      createdAt: 1700000001000,
      width: 300,
      height: 150,
    };
    const backupTemplate: UserTemplate = {
      id: 'tpl_same_id',
      name: 'Template Backup',
      createdAt: 1700000001000,
      thumbnailAssetId: 'shared_asset_id',
      storySnapshot: backupProj1.stories[0],
    };

    const backupPayload = buildFullBackupExportPayload(
      [backupProj1, backupProj2],
      [backupSticker],
      [backupTemplate],
      backupProj1.brand,
      {
        shared_asset_id: backupImg1,
        shared_audio_id: backupAudio,
        asset_b2: backupImg2,
      }
    );

    const knownAssets = await assetStore.getAllKnownAssetsMap();
    const validation = validateBackupJson(JSON.stringify(backupPayload), {
      expectedKind: 'full-backup',
      knownLocalAssetIds: new Set(knownAssets.keys()),
    });
    assert.equal(validation.valid, true);
    assert.equal(validation.missingAssetIds.length, 0);

    const plan = planMergedRestore(validation.normalized!, {
      projects: [existingProj],
      stickers: [existingSticker],
      templates: [existingTemplate],
      knownAssets,
    });

    // Colisões devem ter sido detectadas e remapeadas
    assert.equal(plan.collisions.projects, 1);
    assert.equal(plan.collisions.assets, 2); // shared_asset_id + shared_audio_id
    assert.equal(plan.collisions.stickers, 1);
    assert.equal(plan.collisions.templates, 1);

    // Commita atomicamente
    const commitRes = await commitAtomicBackupRestoreDB(plan.batch);
    assert.equal(commitRes.ok, true);

    // Verifica que TODOS os 3 projetos existem no IndexedDB (1 existente + 2 restaurados)
    const dbProjects = await loadAllProjectsDB();
    assert.equal(dbProjects.length, 3);

    const persistedExisting = dbProjects.find((p) => p.id === 'proj_same_id');
    const persistedRestored1 = dbProjects.find((p) => p.name === 'Campanha Backup 1 (Restaurado)');
    const persistedRestored2 = dbProjects.find((p) => p.id === 'proj_backup_2');
    assert.ok(persistedExisting, 'Projeto existente deve permanecer intacto');
    assert.ok(persistedRestored1, 'Projeto 1 do backup deve ser restaurado com novo ID');
    assert.ok(persistedRestored2, 'Projeto 2 do backup deve ser restaurado');

    // Verifica integridade das imagens (sem sobrescrever imagem existente!)
    const existingImgLayer = persistedExisting!.stories[0].layers[0] as { assetId: string };
    const restored1ImgLayer = persistedRestored1!.stories[0].layers[0] as { assetId: string };
    const restored2ImgLayer = persistedRestored2!.stories[0].layers[0] as { assetId: string };

    assert.equal(existingImgLayer.assetId, 'shared_asset_id');
    assert.notEqual(restored1ImgLayer.assetId, 'shared_asset_id');
    assert.equal(restored2ImgLayer.assetId, 'asset_b2');

    assert.equal(await assetStore.getDataUrlOrLoad(existingImgLayer.assetId), existingImg);
    assert.equal(await assetStore.getDataUrlOrLoad(restored1ImgLayer.assetId), backupImg1);
    assert.equal(await assetStore.getDataUrlOrLoad(restored2ImgLayer.assetId), backupImg2);

    // Verifica áudio remapeado sem sobrescrever áudio existente
    assert.equal(persistedExisting!.audio!.assetId, 'shared_audio_id');
    assert.notEqual(persistedRestored1!.audio!.assetId, 'shared_audio_id');
    assert.equal(await assetStore.getDataUrlOrLoad(persistedExisting!.audio!.assetId), existingAudio);
    assert.equal(await assetStore.getDataUrlOrLoad(persistedRestored1!.audio!.assetId), backupAudio);

    // Verifica stickers e templates preservados + referências reescritas
    const dbStickers = await loadAllStickersDB();
    assert.equal(dbStickers.length, 2);
    const restoredSticker = dbStickers.find((s) => s.name === 'Sticker Backup');
    assert.ok(restoredSticker);
    assert.equal(restoredSticker!.assetId, restored1ImgLayer.assetId);

    const dbTemplates = await loadAllTemplatesDB();
    assert.equal(dbTemplates.length, 2);
    const restoredTpl = dbTemplates.find((t) => t.name === 'Template Backup');
    assert.ok(restoredTpl);
    assert.equal(restoredTpl!.thumbnailAssetId, restored1ImgLayer.assetId);
    assert.equal(
      (restoredTpl!.storySnapshot.layers[0] as { assetId: string }).assetId,
      restored1ImgLayer.assetId
    );
  });

  it('P3.3 — Rollback atômico no IndexedDB: falha após gravar 1º de 2 projetos reverte TUDO e preserva dados existentes', async () => {
    // Seed inicial no IndexedDB
    const origImg = 'data:image/png;base64,T1JJR0lOQUxfSU1H';
    await assetStore.registerAsset(origImg, 'Orig', 'asset_orig');
    const origProj = makeProject('proj_orig', 'Projeto Original Seguro', 'asset_orig');
    assert.equal((await saveProjectDB(origProj)).ok, true);

    // Backup com 2 projetos + 2 imagens
    const bImg1 = 'data:image/png;base64,QklNRzE=';
    const bImg2 = 'data:image/png;base64,QklNRzI=';
    const bProj1 = makeProject('proj_b1', 'Backup Proj 1', 'asset_b1');
    const bProj2 = makeProject('proj_b2', 'Backup Proj 2', 'asset_b2');

    const payload = buildFullBackupExportPayload([bProj1, bProj2], [], [], bProj1.brand, {
      asset_b1: bImg1,
      asset_b2: bImg2,
    });
    const knownAssets = await assetStore.getAllKnownAssetsMap();
    const validation = validateBackupJson(JSON.stringify(payload), {
      expectedKind: 'full-backup',
      knownLocalAssetIds: new Set(knownAssets.keys()),
    });
    const plan = planMergedRestore(validation.normalized!, {
      projects: [origProj],
      stickers: [],
      templates: [],
      knownAssets,
    });

    // Injeta QuotaExceededError no 2º projeto (index === 1), DEPOIS de todos os assets e do 1º projeto já terem sido colocados na transação!
    const commitRes = await commitAtomicBackupRestoreDB(plan.batch, {
      onBeforeRecordWrite: (storeName, index) => {
        if (storeName === STORES.projects && index === 1) {
          throw Object.assign(new Error('QuotaExceededError simulated mid-restore'), {
            name: 'QuotaExceededError',
          });
        }
      },
    });

    assert.equal(commitRes.ok, false);
    assert.equal(commitRes.quotaExceeded, true);
    assert.equal(commitRes.rolledBack, true, 'Rollback deve ser explicitamente confirmado por tx.onabort');
    assert.equal(commitRes.atomicRollback, true, 'IndexedDB deve confirmar rollback atômico');

    // Aguarda macrotasks pendentes para provar que a transação abortada NÃO faz auto-commit tardio
    await new Promise((resolve) => setTimeout(resolve, 35));

    // Prova real de rollback: verifica TODOS os 5 stores do IndexedDB
    const dbProjects = await loadAllProjectsDB();
    assert.equal(dbProjects.length, 1, 'Projeto 1 do backup NÃO pode ter ficado parcialmente gravado');
    assert.equal(dbProjects[0].id, 'proj_orig');
    assert.equal((await loadAllStickersDB()).length, 0);
    assert.equal((await loadAllTemplatesDB()).length, 0);
    assert.equal(await loadWorkspaceDB(), null);

    // Assets do backup também NÃO podem ter sido confirmados no DB nem no cache em memória
    assert.equal(assetStore.getDataUrl('asset_b1'), undefined);
    assert.equal(assetStore.getDataUrl('asset_b2'), undefined);
    assert.equal(await assetStore.getDataUrlOrLoad('asset_b1'), undefined);
    assert.equal(await assetStore.getDataUrlOrLoad('asset_orig'), origImg);
  });

  it('P3.4 — Rollback no fallback de localStorage quando IndexedDB está indisponível e ocorre falha no meio da restauração', async () => {
    resetStudioDBConnectionForTests();
    mockIDB.config.failOpen = true;

    const origProj = makeProject('proj_ls_orig', 'Projeto LS Original', 'demo_1');
    assert.equal((await saveProjectDB(origProj)).ok, true);

    const bProj1 = makeProject('proj_ls_1', 'LS Backup 1', 'demo_1');
    const bProj2 = makeProject('proj_ls_2', 'LS Backup 2', 'demo_1');

    const res = await commitAtomicBackupRestoreDB(
      {
        assets: [],
        projects: [bProj1, bProj2],
        stickers: [],
        templates: [],
      },
      {
        onBeforeRecordWrite: (storeName, index) => {
          if (storeName === STORES.projects && index === 1) {
            throw Object.assign(new Error('QuotaExceededError'), { name: 'QuotaExceededError' });
          }
        },
      }
    );

    assert.equal(res.ok, false);
    assert.equal(res.quotaExceeded, true);
    assert.equal(res.rolledBack, true);
    assert.equal(res.atomicRollback, false, 'Fallback localStorage é best-effort, nunca atômico');

    const loaded = await loadAllProjectsDB();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].id, 'proj_ls_orig');
    assert.ok(mockLS.getItem(LS_KEYS.projects)?.includes('proj_ls_orig'));
  });

  // ------------------------------------------------------------------
  // PRIORIDADE 4 — IMPORTAÇÃO INDIVIDUAL SEM RACE CONDITION
  // ------------------------------------------------------------------
  it('P4.1 — Importar projeto individual valida, preserva projetos existentes, grava atomicamente e retorna projeto pronto para abertura imediata', async () => {
    const imgExisting = 'data:image/png;base64,RVhJU1Q=';
    const imgImported = 'data:image/png;base64,SU1QT1JURUQ=';
    await assetStore.registerAsset(imgExisting, 'Exist', 'a_exist');

    const existingProj = makeProject('p_open', 'Projeto Aberto', 'a_exist');
    assert.equal((await saveProjectDB(existingProj)).ok, true);

    const importedSource = makeProject('p_imported', 'Campanha Recebida', 'a_imp', {
      text: 'Slide Importado!',
    });
    const fileJson = JSON.stringify(
      buildSingleProjectExportPayload(importedSource, { a_imp: imgImported })
    );

    const knownAssets = await assetStore.getAllKnownAssetsMap();
    const validation = validateBackupJson(fileJson, {
      expectedKind: 'single-project',
      knownLocalAssetIds: new Set(knownAssets.keys()),
    });
    assert.equal(validation.valid, true);

    const plan = planMergedRestore(
      validation.normalized!,
      {
        projects: [existingProj],
        stickers: [],
        templates: [],
        knownAssets,
      },
      { collisionSuffix: 'Importado' }
    );

    const commitRes = await commitAtomicBackupRestoreDB(plan.batch);
    assert.equal(commitRes.ok, true);

    // O projeto importado é entregue diretamente em plan.firstRestoredProject (sem buscar em stateRef defasado)
    assert.equal(plan.firstRestoredProject.id, 'p_imported');
    assert.equal(plan.firstRestoredProject.name, 'Campanha Recebida');
    assert.equal(plan.mergedProjects.length, 2);

    // Workspace salvo já aponta para o projeto importado como ativo
    const ws = await loadWorkspaceDB();
    assert.ok(ws);
    assert.equal(ws!.activeProjectId, 'p_imported');
    assert.equal(await assetStore.getDataUrlOrLoad('a_imp'), imgImported);

    // deleteProjectDB também retorna ok: true
    const delRes = await deleteProjectDB('p_imported');
    assert.equal(delRes.ok, true);
    const remaining = await loadAllProjectsDB();
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, 'p_open');
  });

  it('P4.2 — Coleta todos os tipos de asset referenciados (image, before-after, grid, widget, brand logo, audio, stickers, templates)', () => {
    const p = makeProject('p_full', 'Completo', 'img_main', {
      logoAssetId: 'logo_brand',
      audioAssetId: 'audio_track',
    });
    p.stories[0].layers.push(
      {
        id: 'ba1',
        name: 'BA',
        type: 'before-after',
        beforeAssetId: 'img_before',
        afterAssetId: 'img_after',
        splitPercent: 50,
        orientation: 'vertical',
        beforeLabel: 'Antes',
        afterLabel: 'Depois',
        radius: 0,
        dividerColor: '#fff',
        x: 0,
        y: 0,
        w: 500,
        h: 500,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
      },
      {
        id: 'g1',
        name: 'Grid',
        type: 'grid',
        gridPreset: '2-split-v',
        gap: 8,
        radius: 0,
        cells: [
          { id: 'c1', assetId: 'img_grid_1', zoom: 1, offsetX: 0, offsetY: 0 },
          { id: 'c2', assetId: 'img_grid_2', zoom: 1, offsetX: 0, offsetY: 0 },
        ],
        x: 0,
        y: 0,
        w: 500,
        h: 500,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
      },
      {
        id: 'w1',
        name: 'Widget',
        type: 'widget',
        widgetType: 'testimonial',
        theme: 'dark',
        color: '#845EF7',
        title: 'Ótimo',
        options: [],
        coverAssetId: 'img_cover',
        avatarAssetId: 'img_avatar',
        x: 0,
        y: 0,
        w: 500,
        h: 300,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
      }
    );

    const ids = collectAssetIdsFromProjects([p]);
    assert.deepEqual(
      ids.sort(),
      [
        'audio_track',
        'img_after',
        'img_avatar',
        'img_before',
        'img_cover',
        'img_grid_1',
        'img_grid_2',
        'img_main',
        'logo_brand',
      ].sort()
    );
  });

  // ------------------------------------------------------------------
  // PRIORIDADE 5 — CONCORRÊNCIA ENTRE INDEXEDDB E FALLBACK LOCALSTORAGE
  // ------------------------------------------------------------------
  it('P5.1 — Gravação A lenta no IndexedDB termina depois de gravação B mais recente no fallback localStorage: versão B não é apagada e sobrevive à reabertura', async () => {
    const v1 = makeProject('p_race', 'Versão 1 Base', 'a_race', { text: 'Texto V1' });
    const wsV1: WorkspacePayload = {
      key: 'main',
      activeProjectId: v1.id,
      stories: v1.stories,
      currentStoryId: v1.currentStoryId,
      brand: v1.brand,
      updatedAt: 1700000000000,
    };
    assert.equal((await saveProjectDB(v1)).ok, true);
    assert.equal((await saveWorkspaceDB(wsV1)).ok, true);

    const vA = makeProject('p_race', 'Versão A Lenta', 'a_race', { text: 'Texto A Lento' });
    const wsA: WorkspacePayload = {
      key: 'main',
      activeProjectId: vA.id,
      stories: vA.stories,
      currentStoryId: vA.currentStoryId,
      brand: vA.brand,
      updatedAt: 1700000010000,
    };

    const vB = makeProject('p_race', 'Versão B Mais Recente', 'a_race', { text: 'Texto B Mais Recente' });
    const wsB: WorkspacePayload = {
      key: 'main',
      activeProjectId: vB.id,
      stories: vB.stories,
      currentStoryId: vB.currentStoryId,
      brand: vB.brand,
      updatedAt: 1700000020000,
    };

    // Controla o término das transações A (projeto e workspace)
    let releaseProjA!: () => void;
    let releaseWsA!: () => void;
    let projAStarted!: () => void;
    let wsAStarted!: () => void;
    const projAStartedP = new Promise<void>((r) => { projAStarted = r; });
    const wsAStartedP = new Promise<void>((r) => { wsAStarted = r; });
    const projAGate = new Promise<void>((r) => { releaseProjA = r; });
    const wsAGate = new Promise<void>((r) => { releaseWsA = r; });

    let hookCount = 0;
    mockIDB.config.onReadWriteCommit = async (storeNames) => {
      hookCount++;
      if (hookCount === 1 && storeNames.includes(STORES.projects)) {
        projAStarted();
        await projAGate;
      } else if (hookCount === 2 && storeNames.includes(STORES.workspace)) {
        wsAStarted();
        await wsAGate;
      }
    };

    // 1. Inicia gravação A (lenta no IndexedDB)
    const writeProjA = saveProjectDB(vA);
    const writeWsA = saveWorkspaceDB(wsA);
    await Promise.all([projAStartedP, wsAStartedP]);

    // 2. Enquanto A ainda está em voo, gravação B mais recente falha no IndexedDB e grava no localStorage
    mockIDB.config.failNextPutError = Object.assign(new Error('Transient IDB error on B project'), {
      name: 'UnknownError',
    });
    const resProjB = await saveProjectDB(vB);
    assert.equal(resProjB.ok, true);
    assert.equal(resProjB.storage, 'localstorage');
    assert.equal(resProjB.fallbackUsed, true);

    mockIDB.config.failNextPutError = Object.assign(new Error('Transient IDB error on B workspace'), {
      name: 'UnknownError',
    });
    const resWsB = await saveWorkspaceDB(wsB);
    assert.equal(resWsB.ok, true);
    assert.equal(resWsB.storage, 'localstorage');
    assert.equal(resWsB.fallbackUsed, true);

    // 3. Agora gravação A (mais antiga) finalmente conclui no IndexedDB
    mockIDB.config.onReadWriteCommit = undefined;
    releaseProjA();
    releaseWsA();
    const [resProjA, resWsA] = await Promise.all([writeProjA, writeWsA]);
    assert.equal(resProjA.ok, true);
    assert.equal(resProjA.storage, 'indexeddb');
    assert.equal(resWsA.ok, true);
    assert.equal(resWsA.storage, 'indexeddb');
    assert.ok((resProjB.revision || 0) > (resProjA.revision || 0));
    assert.ok((resWsB.revision || 0) > (resWsA.revision || 0));

    // 4. Simula fechar e reabrir o aplicativo (IndexedDB saudável novamente)
    resetStudioDBConnectionForTests();
    const loadedProjects = await loadAllProjectsDB();
    const loadedWs = await loadWorkspaceDB();

    assert.equal(loadedProjects.length, 1);
    assert.equal(loadedProjects[0].name, 'Versão B Mais Recente', 'Gravação A antiga não pode apagar versão B do localStorage');
    assert.equal((loadedProjects[0].stories[0].layers[1] as { text: string }).text, 'Texto B Mais Recente');
    assert.ok(loadedWs);
    assert.equal((loadedWs!.stories[0].layers[1] as { text: string }).text, 'Texto B Mais Recente');
  });

  it('P5.2 — Gravação A lenta no IndexedDB termina depois de exclusão mais recente no fallback: tombstone não é limpo e projeto não ressuscita', async () => {
    const p1 = makeProject('p_del_race', 'Projeto Base', 'a1');
    assert.equal((await saveProjectDB(p1)).ok, true);

    let releaseWriteA!: () => void;
    let writeAStarted!: () => void;
    const writeAStartedP = new Promise<void>((r) => { writeAStarted = r; });
    const writeAGate = new Promise<void>((r) => { releaseWriteA = r; });

    mockIDB.config.onReadWriteCommit = async () => {
      mockIDB.config.onReadWriteCommit = undefined;
      writeAStarted();
      await writeAGate;
    };

    const pUpdatedA = makeProject('p_del_race', 'Edição A Antes de Excluir', 'a1');
    const writeA = saveProjectDB(pUpdatedA);
    await writeAStartedP;

    // Enquanto A está em voo no IDB, o usuário exclui o projeto e o IDB está indisponível -> tombstone no localStorage
    resetStudioDBConnectionForTests();
    mockIDB.config.failOpen = true;
    const delRes = await deleteProjectDB('p_del_race');
    assert.equal(delRes.ok, true);
    assert.equal(delRes.storage, 'localstorage');
    assert.equal(delRes.fallbackUsed, true);

    // Gravação A antiga conclui no IDB
    releaseWriteA();
    const resA = await writeA;
    assert.equal(resA.ok, true);
    assert.ok((delRes.revision || 0) > (resA.revision || 0));

    // Reabre aplicativo com IDB funcionando: projeto excluído NÃO pode ressuscitar
    resetStudioDBConnectionForTests();
    mockIDB.config.failOpen = false;
    const loaded = await loadAllProjectsDB();
    assert.deepEqual(loaded.map((p) => p.id), []);
  });

  it('P5.3 — Gravação A lenta falha no IndexedDB depois de gravação B já estar no localStorage: fallback de A não sobrescreve versão B', async () => {
    const vA = makeProject('p_ls_race', 'Versão A Atrasada', 'a1', { text: 'Texto A' });
    const vB = makeProject('p_ls_race', 'Versão B Recente', 'a1', { text: 'Texto B' });

    let rejectWriteA!: (err: Error) => void;
    let writeAStarted!: () => void;
    const writeAStartedP = new Promise<void>((r) => { writeAStarted = r; });
    const writeAGate = new Promise<void>((_resolve, reject) => { rejectWriteA = reject; });

    mockIDB.config.onReadWriteCommit = async () => {
      mockIDB.config.onReadWriteCommit = undefined;
      writeAStarted();
      await writeAGate;
    };

    // Inicia A (vai falhar depois)
    const writeA = saveProjectDB(vA);
    await writeAStartedP;

    // B falha imediatamente no IDB e grava no localStorage
    mockIDB.config.failNextPutError = Object.assign(new Error('IDB fail on B'), { name: 'UnknownError' });
    const resB = await saveProjectDB(vB);
    assert.equal(resB.ok, true);
    assert.equal(resB.storage, 'localstorage');

    // Agora A falha no IDB e entra no caminho de fallback localStorage
    rejectWriteA(Object.assign(new Error('IDB delayed abort on A'), { name: 'AbortError' }));
    await writeA;

    // Reabre e verifica que B foi preservada
    resetStudioDBConnectionForTests();
    const loaded = await loadAllProjectsDB();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].name, 'Versão B Recente');
    assert.equal((loaded[0].stories[0].layers[1] as { text: string }).text, 'Texto B');
  });

  it('P5.4 — Nova gravação no fallback durante reconciliação de loadAllProjectsDB não é apagada pelo cleanup da reconciliação', async () => {
    // 1. Grava versão A apenas no fallback localStorage
    mockIDB.config.failOpen = true;
    const vA = makeProject('p_rec_race', 'Versão A Reconciliando', 'a1', { text: 'Texto A' });
    const resA = await saveProjectDB(vA);
    assert.equal(resA.ok, true);
    assert.equal(resA.storage, 'localstorage');

    // 2. IDB volta a funcionar, mas reconciliação de A demora para concluir
    resetStudioDBConnectionForTests();
    mockIDB.config.failOpen = false;

    let releaseReconcile!: () => void;
    let reconcileStarted!: () => void;
    const reconcileStartedP = new Promise<void>((r) => { reconcileStarted = r; });
    const reconcileGate = new Promise<void>((r) => { releaseReconcile = r; });

    mockIDB.config.onReadWriteCommit = async () => {
      mockIDB.config.onReadWriteCommit = undefined;
      reconcileStarted();
      await reconcileGate;
    };

    const loadPromise = loadAllProjectsDB();
    await reconcileStartedP;

    // 3. Enquanto a reconciliação de A está em voo no IDB, gravação B mais recente falha no IDB e vai para localStorage
    const vB = makeProject('p_rec_race', 'Versão B Durante Reconciliação', 'a1', { text: 'Texto B' });
    mockIDB.config.failNextPutError = Object.assign(new Error('IDB fail during reconcile'), { name: 'UnknownError' });
    const resB = await saveProjectDB(vB);
    assert.equal(resB.ok, true);
    assert.equal(resB.storage, 'localstorage');

    // 4. Reconciliação termina
    releaseReconcile();
    await loadPromise;

    // 5. Próxima leitura (reabertura) deve recuperar B, e não perder B na limpeza de A
    resetStudioDBConnectionForTests();
    const reloaded = await loadAllProjectsDB();
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0].name, 'Versão B Durante Reconciliação');
    assert.equal((reloaded[0].stories[0].layers[1] as { text: string }).text, 'Texto B');
  });

  it('P5.5 — Gravação A mais antiga que inicia transação no IndexedDB depois de gravação B mais recente não sobrescreve versão B', async () => {
    const vA = makeProject('p_idb_order', 'Versão A Antiga', 'a1', { text: 'Texto A' });
    const vB = makeProject('p_idb_order', 'Versão B Recente', 'a1', { text: 'Texto B' });

    let releaseAOpen!: () => void;
    let aOpenStarted!: () => void;
    const aOpenStartedP = new Promise<void>((r) => { aOpenStarted = r; });
    const aOpenGate = new Promise<void>((r) => { releaseAOpen = r; });

    // 1. Inicia A (recebe revA), mas openStudioDB() de A demora para resolver
    mockIDB.config.onOpenDelay = async () => {
      mockIDB.config.onOpenDelay = undefined;
      aOpenStarted();
      await aOpenGate;
    };
    const writeA = saveProjectDB(vA);
    await aOpenStartedP;

    // 2. Simula nova conexão / operação B (revB > revA) que abre e conclui no IndexedDB antes de A
    resetStudioDBConnectionForTests();
    const resB = await saveProjectDB(vB);
    assert.equal(resB.ok, true);
    assert.equal(resB.storage, 'indexeddb');

    // 3. Agora a conexão atrasada de A resolve e executa sua transação no IndexedDB depois de B
    releaseAOpen();
    const resA = await writeA;
    assert.equal(resA.ok, true);
    assert.ok((resB.revision || 0) > (resA.revision || 0));

    // Reabertura deve manter B, nunca regredir para A
    resetStudioDBConnectionForTests();
    const loaded = await loadAllProjectsDB();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].name, 'Versão B Recente');
    assert.equal((loaded[0].stories[0].layers[1] as { text: string }).text, 'Texto B');
  });

  it('P5.6a — Gravação A atrasada antes da transação IndexedDB não ressuscita projeto excluído com sucesso por exclusão B mais recente no IndexedDB', async () => {
    const baseProj = makeProject('p_idb_del_race', 'Projeto Base', 'a1', { text: 'Base' });
    assert.equal((await saveProjectDB(baseProj)).ok, true);

    let releaseAOpen!: () => void;
    let aOpenStarted!: () => void;
    const aOpenStartedP = new Promise<void>((r) => { aOpenStarted = r; });
    const aOpenGate = new Promise<void>((r) => { releaseAOpen = r; });

    // 1. Gravação A recebe revisão antiga (revA) e fica atrasada antes de iniciar sua transação no IndexedDB
    resetStudioDBConnectionForTests();
    mockIDB.config.onOpenDelay = async () => {
      mockIDB.config.onOpenDelay = undefined;
      aOpenStarted();
      await aOpenGate;
    };
    const staleWriteA = saveProjectDB(
      makeProject('p_idb_del_race', 'Edição A Antiga', 'a1', { text: 'Ressuscitado A' })
    );
    await aOpenStartedP;

    // 2. Exclusão B (revB > revA) é concluída COM SUCESSO no IndexedDB
    resetStudioDBConnectionForTests();
    const delResB = await deleteProjectDB('p_idb_del_race');
    assert.equal(delResB.ok, true);
    assert.equal(delResB.storage, 'indexeddb');

    // 3. Gravação antiga A inicia sua transação no IndexedDB depois da exclusão B
    releaseAOpen();
    const resA = await staleWriteA;
    assert.equal(resA.ok, true);
    assert.ok((delResB.revision || 0) > (resA.revision || 0));

    // 4. Projeto excluído NÃO pode ter sido ressuscitado no IndexedDB nem na reabertura
    assert.equal(
      mockIDB.stores.get(STORES.projects)?.has('p_idb_del_race'),
      false,
      'Gravação antiga A não pode regravar projeto excluído no IndexedDB'
    );
    resetStudioDBConnectionForTests();
    const loaded = await loadAllProjectsDB();
    assert.deepEqual(loaded.map((p) => p.id), []);

    // 5. Uma gravação C MAIS RECENTE (revC > revB) com o mesmo ID deve continuar sendo permitida
    const newerWriteC = await saveProjectDB(
      makeProject('p_idb_del_race', 'Recriado C Mais Novo', 'a1', { text: 'Novo C' })
    );
    assert.equal(newerWriteC.ok, true);
    assert.ok((newerWriteC.revision || 0) > (delResB.revision || 0));
    const afterRecreate = await loadAllProjectsDB();
    assert.equal(afterRecreate.length, 1);
    assert.equal(afterRecreate[0].name, 'Recriado C Mais Novo');
  });

  it('P5.6b — Gravação A atrasada antes da transação IndexedDB não ressuscita figurinha nem template excluídos com sucesso no IndexedDB', async () => {
    const baseStory = makeStory('s_tpl_race', 'Slide Base', 'a1', 'Base');
    const baseSticker: SavedSticker = {
      id: 'stk_idb_del_race',
      name: 'Sticker Base',
      assetId: 'a1',
      category: 'PNGs',
      favorite: false,
      createdAt: 1700000000000,
      width: 200,
      height: 200,
    };
    const baseTemplate: UserTemplate = {
      id: 'tpl_idb_del_race',
      name: 'Template Base',
      createdAt: 1700000000000,
      thumbnailAssetId: 'a1',
      storySnapshot: baseStory,
    };

    assert.equal((await saveStickerDB(baseSticker)).ok, true);
    assert.equal((await saveTemplateDB(baseTemplate)).ok, true);

    let releaseOpen!: () => void;
    let openStarted!: () => void;
    const openStartedP = new Promise<void>((r) => { openStarted = r; });
    const openGate = new Promise<void>((r) => { releaseOpen = r; });

    // 1. Gravações A (figurinha e template) recebem revisões antigas e atrasam antes da transação IDB
    resetStudioDBConnectionForTests();
    mockIDB.config.onOpenDelay = async () => {
      mockIDB.config.onOpenDelay = undefined;
      openStarted();
      await openGate;
    };
    const staleStickerA = saveStickerDB({ ...baseSticker, name: 'Sticker A Antigo' });
    const staleTemplateA = saveTemplateDB({ ...baseTemplate, name: 'Template A Antigo' });
    await openStartedP;

    // 2. Exclusões B (mais recentes) concluem COM SUCESSO no IndexedDB
    resetStudioDBConnectionForTests();
    const delStkB = await deleteStickerDB('stk_idb_del_race');
    const delTplB = await deleteTemplateDB('tpl_idb_del_race');
    assert.equal(delStkB.ok, true);
    assert.equal(delStkB.storage, 'indexeddb');
    assert.equal(delTplB.ok, true);
    assert.equal(delTplB.storage, 'indexeddb');

    // 3. Gravações antigas A iniciam depois
    releaseOpen();
    const [resStkA, resTplA] = await Promise.all([staleStickerA, staleTemplateA]);
    assert.equal(resStkA.ok, true);
    assert.equal(resTplA.ok, true);
    assert.ok((delStkB.revision || 0) > (resStkA.revision || 0));
    assert.ok((delTplB.revision || 0) > (resTplA.revision || 0));

    // 4. Nem figurinha nem template podem ter sido ressuscitados no IndexedDB ou na reabertura
    assert.equal(mockIDB.stores.get(STORES.stickers)?.has('stk_idb_del_race'), false);
    assert.equal(mockIDB.stores.get(STORES.templates)?.has('tpl_idb_del_race'), false);
    resetStudioDBConnectionForTests();
    assert.deepEqual((await loadAllStickersDB()).map((s) => s.id), []);
    assert.deepEqual((await loadAllTemplatesDB()).map((t) => t.id), []);
  });

  // ------------------------------------------------------------------
  // PRIORIDADE 6 — MODELOS, PH PERSONAL, CRIAÇÃO RÁPIDA E AUSÊNCIA DE IA
  // ------------------------------------------------------------------
  it('P6.1 — Biblioteca possui as categorias organizadas, modelos PH Personal editáveis (com e sem logo, ranking com empates) e 100% compatíveis com validação de backup', () => {
    for (const requiredCat of [
      'Minimalista',
      'Treino e academia',
      'Conteúdo educativo',
      'Agenda e divulgação',
      'Antes e depois',
      'Colagens',
      'PH Personal',
      'Evolução e depoimentos',
      'Rankings',
      'Rotina e motivação',
    ] as const) {
      assert.ok(TEMPLATE_CATEGORY_ORDER.includes(requiredCat), `Categoria ausente: ${requiredCat}`);
    }

    const phTemplates = BUILTIN_TEMPLATES.filter((t) => t.category === 'PH Personal');
    assert.ok(phTemplates.length >= 6);

    const demos = [
      { assetId: 'demo_1', name: 'Demo 1', dataUrl: 'data:image/png;base64,QQ==' },
      { assetId: 'demo_2', name: 'Demo 2', dataUrl: 'data:image/png;base64,Qg==' },
    ];
    const brandNoLogo = makeBrand(undefined);
    const brandWithLogo = makeBrand('asset_brand_logo');

    for (const tpl of BUILTIN_TEMPLATES) {
      const storyNoLogo = buildTemplateStory(tpl.id, createDefaultStory(tpl.title), demos, brandNoLogo, {
        includeBrandLogo: false,
      });
      assert.ok(storyNoLogo.layers.length > 0, `Modelo ${tpl.id} deve gerar camadas editáveis`);

      // Valida compatibilidade direta com o esquema de backup/restauração
      const proj: ProjectRecord = {
        id: `proj_${tpl.id}`,
        name: tpl.title,
        canvasFormat: tpl.format,
        audio: null,
        captionData: { caption: '', hashtags: '', bio: '' },
        stories: [storyNoLogo],
        currentStoryId: storyNoLogo.id,
        brand: brandNoLogo,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      };
      const val = validateBackupJson(JSON.stringify(buildSingleProjectExportPayload(proj, {})), {
        expectedKind: 'single-project',
      });
      assert.equal(val.valid, true, `Modelo ${tpl.id} deve gerar projeto válido para backup`);
    }

    // PH Personal sem logo -> espaço claramente indicado ("SEU LOGO AQUI")
    const phAgendaNoLogo = buildTemplateStory('ph-agenda-aberta', createDefaultStory('Agenda'), demos, brandNoLogo, {
      includeBrandLogo: false,
    });
    assert.ok(
      phAgendaNoLogo.layers.some((l) => l.type === 'sticker' && l.text === 'SEU LOGO AQUI'),
      'Modelo PH sem logo deve indicar espaço editável para o logo do usuário'
    );

    // PH Personal com logo configurado -> aplica o logo real do kit de marca
    const phAgendaWithLogo = buildTemplateStory('ph-agenda-aberta', createDefaultStory('Agenda'), demos, brandWithLogo, {
      includeBrandLogo: true,
    });
    assert.ok(
      phAgendaWithLogo.layers.some((l) => l.type === 'image' && l.assetId === 'asset_brand_logo'),
      'Modelo PH com logo configurado deve aplicar o assetId do logo da marca'
    );

    // PH Ranking Semanal: textos editáveis e suporte a múltiplos nomes na mesma posição
    const phRanking = buildTemplateStory('ph-ranking-semanal', createDefaultStory('Ranking'), demos, brandNoLogo);
    const rankingTexts = phRanking.layers
      .filter((l) => l.type === 'sticker')
      .map((l) => (l as { text: string }).text);
    assert.ok(rankingTexts.some((t) => t.includes('/')), 'Ranking semanal deve demonstrar empate com mais de um nome na mesma posição');

    // PH Antes e Depois usa camada before-after real
    const phBeforeAfter = buildTemplateStory('ph-antes-depois', createDefaultStory('AD'), demos, brandNoLogo);
    assert.ok(phBeforeAfter.layers.some((l) => l.type === 'before-after'));
  });

  it('P6.2 — Modo de Criação Rápida gera os 6 layouts determinísticos, aplica foto/texto/estilo/logo e valida no backup', () => {
    assert.equal(QUICK_CREATE_LAYOUTS.length, 6);
    const brandWithLogo = makeBrand('logo_ph_123');

    for (const layout of QUICK_CREATE_LAYOUTS) {
      const story = buildQuickCreateStory(
        {
          layoutId: layout.id,
          photoAssetId: 'photo_user_01',
          afterPhotoAssetId: 'photo_user_02',
          headline: `Título ${layout.title}`,
          subtext: `Detalhe ${layout.id}`,
          accentColor: '#10B981',
          textColor: '#FFFFFF',
          fontFamily: 'Oswald',
          textStyle: 'shadow',
          includeBrandLogo: true,
        },
        brandWithLogo
      );

      if (layout.id === 'antes-depois') {
        assert.ok(
          story.layers.some(
            (l) => l.type === 'before-after' && l.beforeAssetId === 'photo_user_01' && l.afterAssetId === 'photo_user_02'
          )
        );
      } else if (layout.id !== 'ranking-semanal') {
        assert.ok(story.layers.some((l) => l.type === 'image' && l.assetId === 'photo_user_01'));
      }
      assert.ok(story.layers.some((l) => l.type === 'image' && l.assetId === 'logo_ph_123'));
      assert.ok(
        story.layers.some((l) => l.type === 'sticker' && l.text === `Título ${layout.title}`)
      );

      const proj: ProjectRecord = {
        id: `proj_quick_${layout.id}`,
        name: layout.title,
        canvasFormat: 'story-9-16',
        audio: null,
        captionData: { caption: '', hashtags: '', bio: '' },
        stories: [story],
        currentStoryId: story.id,
        brand: brandWithLogo,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      };
      const ids = collectAssetIdsFromProjects([proj]);
      if (layout.id !== 'ranking-semanal') {
        assert.ok(ids.includes('photo_user_01'));
      }
      assert.ok(ids.includes('logo_ph_123'));

      const val = validateBackupJson(
        JSON.stringify(
          buildSingleProjectExportPayload(proj, {
            photo_user_01: 'data:image/png;base64,QQ==',
            photo_user_02: 'data:image/png;base64,Qw==',
            logo_ph_123: 'data:image/png;base64,Qg==',
          })
        ),
        { expectedKind: 'single-project' }
      );
      assert.equal(val.valid, true);
      assert.equal(val.missingAssetIds.length, 0);
    }
  });

  it('P6.3 — Aplicativo não introduziu dependências de geração por IA no package.json', () => {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const allDeps = [
      ...Object.keys(pkg.dependencies || {}),
      ...Object.keys(pkg.devDependencies || {}),
    ];
    const forbidden = allDeps.filter((dep) =>
      /genai|gemini|openai|anthropic|huggingface|replicate|stability|langchain/i.test(dep)
    );
    assert.deepEqual(forbidden, [], 'Nenhuma dependência de geração por IA pode estar presente');
  });

  it('P16.2 — Persistência, duplicação e backup/restauração de legendas (IG/WhatsApp), planejamento manual e compatibilidade com backups antigos', async () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#10B981', '#F59E0B', '#F8FAFC', '#0F172A'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
    };
    const s1 = createDefaultStory('Capa');
    const orig: ProjectRecord = {
      id: 'proj_pub_orig',
      name: 'Post Treino Sexta',
      canvasFormat: 'feed-4-5',
      brand,
      stories: [s1],
      currentStoryId: s1.id,
      editorialStatus: 'pronto',
      scheduledDate: '2026-12-31',
      scheduledTime: '09:15',
      captionData: {
        caption: 'Legenda IG\nCom quebra 💪',
        whatsappMessage: 'Aviso comunidade WhatsApp 🚀',
        hashtags: '#phpersonal',
        referenceLink: 'https://exemplo.com/materia',
        personalNotes: 'Nota privada',
      },
      createdAt: 1000,
      updatedAt: 2000,
    };

    const saveRes = await saveProjectDB(orig);
    assert.equal(saveRes.ok, true);
    const loaded = await loadAllProjectsDB();
    const reopened = loaded.find((p) => p.id === orig.id)!;
    assert.equal(reopened.editorialStatus, 'pronto');
    assert.equal(reopened.scheduledDate, '2026-12-31');
    assert.equal(reopened.scheduledTime, '09:15');
    assert.equal(reopened.captionData?.whatsappMessage, 'Aviso comunidade WhatsApp 🚀');
    assert.equal(reopened.captionData?.referenceLink, 'https://exemplo.com/materia');
    assert.equal(reopened.captionData?.personalNotes, 'Nota privada');

    const copy = buildReusedProjectRecord(reopened, {
      name: 'Post Treino Sexta (Cópia)',
      selectedStoryIds: [s1.id],
      prepMode: 'keep',
      cleanFields: [],
    });
    assert.equal(copy.editorialStatus, 'pronto');
    assert.equal(copy.scheduledTime, '09:15');
    assert.equal(copy.captionData?.whatsappMessage, 'Aviso comunidade WhatsApp 🚀');

    const payload = buildFullBackupExportPayload([reopened], [], [], brand, {});
    const val = validateBackupJson(JSON.stringify(payload), { expectedKind: 'full-backup' });
    assert.equal(val.valid, true);
    assert.equal(val.normalized?.projects[0].scheduledTime, '09:15');
    assert.equal(val.normalized?.projects[0].captionData?.whatsappMessage, 'Aviso comunidade WhatsApp 🚀');
    assert.equal(val.normalized?.projects[0].captionData?.personalNotes, 'Nota privada');

    const legacyProj: ProjectRecord = {
      id: 'proj_legacy_pub',
      name: 'Legado Sem WhatsApp',
      canvasFormat: 'story-9-16',
      brand,
      stories: [s1],
      currentStoryId: s1.id,
      captionData: { caption: 'Legenda antiga', hashtags: '#antigo' },
      createdAt: 500,
      updatedAt: 500,
    };
    const legacyPayload = buildFullBackupExportPayload([legacyProj], [], [], brand, {});
    const legacyVal = validateBackupJson(JSON.stringify(legacyPayload), { expectedKind: 'full-backup' });
    assert.equal(legacyVal.valid, true);
    assert.equal(legacyVal.normalized?.projects[0].captionData?.caption, 'Legenda antiga');
  });

  it('P16.3 — Concorrência em updateProjectSchedule + autosave: chamadas simultâneas com latências invertidas, edição de legenda/arte em voo e falha parcial preservam todos os campos', async () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#10B981', '#F59E0B', '#F8FAFC', '#0F172A'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
    };
    const s1 = createDefaultStory('Capa Original');
    const otherProj: ProjectRecord = {
      id: 'proj_other_p163',
      name: 'Outro Projeto Intacto',
      canvasFormat: 'story-9-16',
      brand,
      stories: [createDefaultStory('Outro')],
      currentStoryId: 's_other',
      createdAt: 100,
      updatedAt: 100,
    };
    await saveProjectDB(otherProj);

    let memProjects: ProjectRecord[] = [
      otherProj,
      {
        id: 'proj_race_p163',
        name: 'Projeto Concorrência',
        canvasFormat: 'feed-4-5',
        brand,
        stories: [s1],
        currentStoryId: s1.id,
        editorialStatus: 'rascunho',
        captionData: { caption: 'Inicial', hashtags: '' },
        createdAt: 200,
        updatedAt: 200,
      },
    ];
    await saveProjectDB(memProjects[1]);

    // Simula edição de legenda e arte ainda em memória antes do autosave terminar
    let liveCaption = { caption: 'Legenda editada em voo 💪', whatsappMessage: 'WhatsApp em voo 🔥', hashtags: '#ph' };
    let liveStories = [{ ...s1, name: 'Capa Editada em Voo' }];

    const queue = new ProjectSaveQueue();
    const delays = [35, 10, 5]; // latências invertidas se não estivessem serializadas
    let callIdx = 0;

    const saveWithVariableDelay = async (proj: ProjectRecord) => {
      const ms = delays[callIdx++] ?? 5;
      await new Promise((r) => setTimeout(r, ms));
      return saveProjectDB(proj);
    };

    const deps = {
      getProject: (id: string) => memProjects.find((p) => p.id === id),
      getLiveOverlay: () => ({
        activeProjectId: 'proj_race_p163',
        stories: liveStories,
        currentStoryId: s1.id,
        brand,
        canvasFormat: 'feed-4-5' as const,
        projectAudio: null,
        captionData: liveCaption,
      }),
      saveProject: saveWithVariableDelay,
      onCommitted: (updated: ProjectRecord) => {
        memProjects = memProjects.map((p) => (p.id === updated.id ? updated : p));
      },
    };

    // 1. Dispara 3 atualizações no mesmo tick (data, horário, estado)
    const [rDate, rTime, rStatus] = await Promise.all([
      runSerializedScheduleUpdate(queue, 'proj_race_p163', { scheduledDate: '2026-12-31' }, deps),
      runSerializedScheduleUpdate(queue, 'proj_race_p163', { scheduledTime: '08:45' }, deps),
      runSerializedScheduleUpdate(queue, 'proj_race_p163', { editorialStatus: 'pronto' }, deps),
    ]);

    assert.equal(rDate.ok, true);
    assert.equal(rTime.ok, true);
    assert.equal(rStatus.ok, true);

    const allStored = await loadAllProjectsDB();
    const persisted = allStored.find((p) => p.id === 'proj_race_p163')!;
    assert.equal(persisted.scheduledDate, '2026-12-31');
    assert.equal(persisted.scheduledTime, '08:45');
    assert.equal(persisted.editorialStatus, 'pronto');
    assert.equal(persisted.captionData?.caption, 'Legenda editada em voo 💪');
    assert.equal(persisted.captionData?.whatsappMessage, 'WhatsApp em voo 🔥');
    assert.equal(persisted.stories[0].name, 'Capa Editada em Voo');

    // 2. Autosave enfileirado após updateProjectSchedule lê o estado já atualizado e não sobrescreve data/horário/status
    await queue.enqueue('proj_race_p163', async () => {
      const latest = memProjects.find((p) => p.id === 'proj_race_p163')!;
      assert.equal(latest.scheduledDate, '2026-12-31');
      assert.equal(latest.scheduledTime, '08:45');
      assert.equal(latest.editorialStatus, 'pronto');
      const res = await saveProjectDB({ ...latest, updatedAt: Date.now() });
      assert.equal(res.ok, true);
    });

    // 3. Falha intermediária na gravação não corrompe estado anterior nem trava a fila
    const failRes = await runSerializedScheduleUpdate(
      queue,
      'proj_race_p163',
      { editorialStatus: 'publicado' },
      {
        ...deps,
        saveProject: async () => ({ ok: false, error: 'Erro simulado de gravação' }),
      }
    );
    assert.equal(failRes.ok, false);
    assert.match(failRes.error || '', /Erro simulado/);
    assert.equal(
      memProjects.find((p) => p.id === 'proj_race_p163')!.editorialStatus,
      'pronto',
      'Estado não deve mudar para Publicado após falha de gravação'
    );

    // Nova tentativa após falha continua funcionando normalmente e outro projeto segue intacto
    const recoverRes = await runSerializedScheduleUpdate(
      queue,
      'proj_race_p163',
      { scheduledTime: '10:00' },
      deps
    );
    assert.equal(recoverRes.ok, true);
    const finalAll = await loadAllProjectsDB();
    const finalRace = finalAll.find((p) => p.id === 'proj_race_p163')!;
    const finalOther = finalAll.find((p) => p.id === 'proj_other_p163')!;
    assert.equal(finalRace.scheduledDate, '2026-12-31');
    assert.equal(finalRace.scheduledTime, '10:00');
    assert.equal(finalRace.editorialStatus, 'pronto');
    assert.equal(finalOther.name, 'Outro Projeto Intacto');
  });

  it('P16.4 — SaveStatusTracker e alternância A↔B: indicador "salvo" aguarda todas as gravações pendentes, falha em A não é ocultada por sucesso em B e projetos não misturam dados', async () => {
    const tracker = new SaveStatusTracker();
    const opA = tracker.beginOp('projA');
    const opB = tracker.beginOp('projB');
    assert.equal(opB.snapshot.status, 'saving');
    assert.equal(opB.snapshot.pendingCount, 2);

    // B termina antes de A -> ainda deve continuar 'saving' porque A está pendente
    const afterB = tracker.finishOp(opB.opId, 'projB', { ok: true });
    assert.equal(afterB.status, 'saving', 'Indicador não pode mostrar "salvo" enquanto A ainda está gravando');
    assert.equal(afterB.pendingCount, 1);

    // A falha -> status vira 'error' com mensagem de A
    const afterAFail = tracker.finishOp(opA.opId, 'projA', { ok: false, error: 'Falha ao gravar Projeto A' });
    assert.equal(afterAFail.status, 'error');
    assert.match(afterAFail.errorMessage || '', /Falha ao gravar Projeto A/);

    // Nova gravação bem-sucedida em B NÃO pode ocultar a falha pendente de A
    const opB2 = tracker.beginOp('projB');
    const afterB2 = tracker.finishOp(opB2.opId, 'projB', { ok: true });
    assert.equal(afterB2.status, 'error', 'Sucesso em B não deve ocultar erro não resolvido em A');
    assert.match(afterB2.errorMessage || '', /Falha ao gravar Projeto A/);

    // Somente quando A é gravado com sucesso o indicador volta para 'saved'
    const opA2 = tracker.beginOp('projA');
    const afterASuccess = tracker.finishOp(opA2.opId, 'projA', { ok: true });
    assert.equal(afterASuccess.status, 'saved');
    assert.equal(afterASuccess.errorMessage, null);

    // Alternância A <-> B com latências invertidas sem misturar dados
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#10B981', '#F59E0B', '#F8FAFC', '#0F172A'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
    };
    const projA: ProjectRecord = {
      id: 'proj_A_mix',
      name: 'Projeto A',
      canvasFormat: 'story-9-16',
      brand,
      stories: [createDefaultStory('Arte A')],
      currentStoryId: 'sA',
      captionData: { caption: 'Legenda exclusiva A', whatsappMessage: 'WA A', hashtags: '#a' },
      editorialStatus: 'rascunho',
      createdAt: 100,
      updatedAt: 100,
    };
    projA.currentStoryId = projA.stories[0].id;

    const projB: ProjectRecord = {
      id: 'proj_B_mix',
      name: 'Projeto B',
      canvasFormat: 'feed-4-5',
      brand,
      stories: [createDefaultStory('Arte B')],
      currentStoryId: 'sB',
      captionData: { caption: 'Legenda exclusiva B', whatsappMessage: 'WA B', hashtags: '#b' },
      editorialStatus: 'rascunho',
      createdAt: 200,
      updatedAt: 200,
    };
    projB.currentStoryId = projB.stories[0].id;

    await saveProjectDB(projA);
    await saveProjectDB(projB);
    let memList = [projA, projB];

    const queue = new ProjectSaveQueue();
    const saveWithProjectLatency = async (p: ProjectRecord) => {
      await new Promise((r) => setTimeout(r, p.id === 'proj_A_mix' ? 40 : 5));
      return saveProjectDB(p);
    };

    const makeDeps = (id: string) => ({
      getProject: (pid: string) => memList.find((x) => x.id === pid),
      saveProject: saveWithProjectLatency,
      onCommitted: (updated: ProjectRecord) => {
        memList = memList.map((x) => (x.id === updated.id ? updated : x));
      },
    });

    await Promise.all([
      runSerializedScheduleUpdate(queue, 'proj_A_mix', { scheduledDate: '2026-12-30', scheduledTime: '07:00', editorialStatus: 'pronto' }, makeDeps('proj_A_mix')),
      runSerializedScheduleUpdate(queue, 'proj_B_mix', { scheduledDate: '2026-12-31', scheduledTime: '18:30', editorialStatus: 'revisao' }, makeDeps('proj_B_mix')),
    ]);

    const stored = await loadAllProjectsDB();
    const outA = stored.find((x) => x.id === 'proj_A_mix')!;
    const outB = stored.find((x) => x.id === 'proj_B_mix')!;

    assert.equal(outA.stories[0].name, 'Arte A');
    assert.equal(outA.captionData?.caption, 'Legenda exclusiva A');
    assert.equal(outA.scheduledDate, '2026-12-30');
    assert.equal(outA.scheduledTime, '07:00');
    assert.equal(outA.editorialStatus, 'pronto');

    assert.equal(outB.stories[0].name, 'Arte B');
    assert.equal(outB.captionData?.caption, 'Legenda exclusiva B');
    assert.equal(outB.scheduledDate, '2026-12-31');
    assert.equal(outB.scheduledTime, '18:30');
    assert.equal(outB.editorialStatus, 'revisao');
  });
});


describe('P6.4 — proteção de páginas personalizadas', () => {
  it('distingue página padrão de fundo, filtros, efeitos e opções modificados', () => {
    const blank = createDefaultStory('Uma página');
    assert.equal(storyHasContent(blank), false);
    assert.equal(storyHasContent({ ...blank, id: 'outra', name: 'Renomeada' }), false);
    assert.equal(storyHasContent({ ...blank, bg: '#123456' }), true);
    assert.equal(storyHasContent({ ...blank, filter: { ...blank.filter, brightness: 95 } }), true);
    assert.equal(storyHasContent({ ...blank, effects: { ...blank.effects, grain: true } }), true);
    assert.equal(storyHasContent({ ...blank, durationSec: 8 }), true);
    const withLayers = buildQuickCreateStory({ layoutId: 'foto-titulo', headline: 'Teste', subtext: '', accentColor: '#000000', textColor: '#ffffff', fontFamily: 'Arial', textStyle: 'clean', includeBrandLogo: false }, { colors: ['#000000', '#ffffff', '#888888', '#555555', '#222222'], primaryFont: 'Arial', secondaryFont: 'Arial', handle: '@teste' });
    assert.equal(storyHasContent(withLayers), true);
  });

  it('P6.5 — modelos de agenda e Criação Rápida não inventam horários nem vagas fictícias', () => {
    const brand = {
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'] as [string, string, string, string, string],
      primaryFont: 'Playfair Display',
      secondaryFont: 'Montserrat',
      handle: '@phpersonalmg',
    };
    const demos = [{ assetId: 'demo_1', name: 'Demo', dataUrl: 'data:image/png;base64,QQ==' }];

    for (const tplId of ['ph-agenda-aberta', 'agenda-semana'] as const) {
      const story = buildTemplateStory(tplId, createDefaultStory('Agenda'), demos, brand);
      const allTexts: string[] = [];
      for (const l of story.layers) {
        if (l.type === 'sticker') allTexts.push(l.text);
        if (l.type === 'widget') {
          if (l.title) allTexts.push(l.title);
          if (l.subtitle) allTexts.push(l.subtitle);
          if (l.checklistItems) allTexts.push(...l.checklistItems.map((i) => i.text));
        }
      }
      const joined = allTexts.join(' | ');
      assert.doesNotMatch(joined, /\b\d{1,2}h\d{0,2}\b/i, `${tplId} não deve conter horários fictícios`);
      assert.doesNotMatch(joined, /última vaga/i, `${tplId} não deve inventar escassez de vagas`);
      assert.match(joined, /informe/i, `${tplId} deve exibir instrução claramente editável`);
    }

    const qcAgenda = QUICK_CREATE_LAYOUTS.find((l) => l.id === 'agenda-aberta');
    assert.ok(qcAgenda);
    assert.doesNotMatch(qcAgenda!.defaultSubtext, /\b\d{1,2}h\d{0,2}\b/i);
    assert.match(qcAgenda!.defaultSubtext, /informe os horários disponíveis/i);
  });

  it('P6.6 — PH Ranking Semanal e PH Antes e Depois não inventam nomes de alunos nem resultados fictícios', () => {
    const brand = {
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'] as [string, string, string, string, string],
      primaryFont: 'Playfair Display',
      secondaryFont: 'Montserrat',
      handle: '@phpersonalmg',
    };
    const demos = [
      { assetId: 'demo_1', name: 'Demo 1', dataUrl: 'data:image/png;base64,QQ==' },
      { assetId: 'demo_2', name: 'Demo 2', dataUrl: 'data:image/png;base64,Qg==' },
      { assetId: 'demo_3', name: 'Demo 3', dataUrl: 'data:image/png;base64,Qw==' },
    ];

    const ranking = buildTemplateStory('ph-ranking-semanal', createDefaultStory('Ranking'), demos, brand);
    const rankingTexts = ranking.layers
      .filter((l) => l.type === 'sticker')
      .map((l) => l.text)
      .join(' | ');
    assert.doesNotMatch(rankingTexts, /\b\d+\s*treinos?\b/i, 'Ranking não deve inventar contagem de treinos');
    assert.doesNotMatch(rankingTexts, /\b(Ana|Lucas|Rafael|Carla|Bruno|Mariana)\b/i, 'Ranking não deve inventar nomes de alunos');
    assert.ok(rankingTexts.includes('/'), 'Ranking deve continuar ilustrando suporte a empates');
    assert.match(rankingTexts, /informe/i);

    const ba = buildTemplateStory('ph-antes-depois', createDefaultStory('Antes e Depois'), demos, brand);
    const baTexts = ba.layers
      .filter((l) => l.type === 'sticker')
      .map((l) => l.text)
      .join(' | ');
    assert.doesNotMatch(baTexts, /\b\d+\s*semanas?\b/i, 'Antes & Depois não deve inventar período de resultado');
    assert.match(baTexts, /informe o período/i);
  });

  it('P6.7 — Criação Rápida suporta Antes & Depois (2 fotos) e Ranking Semanal manual com empates compatíveis com backup', () => {
    const brand = {
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'] as [string, string, string, string, string],
      primaryFont: 'Playfair Display',
      secondaryFont: 'Montserrat',
      handle: '@phpersonalmg',
    };

    const baStory = buildQuickCreateStory(
      {
        layoutId: 'antes-depois',
        photoAssetId: 'img_antes_1',
        afterPhotoAssetId: 'img_depois_2',
        headline: 'EVOLUÇÃO',
        subtext: 'Período informado pelo usuário',
        accentColor: '#14B8A6',
        textColor: '#FFFFFF',
        fontFamily: 'Oswald',
        textStyle: 'clean',
        includeBrandLogo: false,
      },
      brand
    );
    const baLayer = baStory.layers.find((l) => l.type === 'before-after');
    assert.ok(baLayer && baLayer.type === 'before-after');
    assert.equal(baLayer.beforeAssetId, 'img_antes_1');
    assert.equal(baLayer.afterAssetId, 'img_depois_2');

    const rankStory = buildQuickCreateStory(
      {
        layoutId: 'ranking-semanal',
        headline: 'RANKING SEMANAL',
        subtext: 'Semana informada',
        rankingRows: [
          { position: '1º', names: 'Aluno A / Aluno B', value: '5 presenças' },
          { position: '2º', names: 'Aluno C', value: '4 presenças' },
        ],
        accentColor: '#F97316',
        textColor: '#FFFFFF',
        fontFamily: 'Oswald',
        textStyle: 'clean',
        includeBrandLogo: false,
      },
      brand
    );
    const rankTexts = rankStory.layers
      .filter((l) => l.type === 'sticker')
      .map((l) => l.text)
      .join(' | ');
    assert.ok(rankTexts.includes('Aluno A / Aluno B'));
    assert.ok(rankTexts.includes('5 presenças'));

    const project: ProjectRecord = {
      id: 'proj_qc_new',
      name: 'Teste Rápido Novo',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      canvasFormat: 'story-9-16',
      stories: [baStory, rankStory],
      currentStoryId: baStory.id,
      brand,
    };
    const payload = buildSingleProjectExportPayload(project, {
      img_antes_1: 'data:image/png;base64,QQ==',
      img_depois_2: 'data:image/png;base64,Qg==',
    });
    const validation = validateBackupJson(JSON.stringify(payload), { expectedKind: 'single-project' });
    assert.equal(validation.valid, true, `Backup de novos layouts deve ser válido: ${validation.errors.join('; ')}`);
  });

  it('P7.1 — Enquadramento seguro: padrões para projetos antigos, limites fora da faixa, proporções extremas e arraste', () => {
    // 1. Valores ausentes ou inválidos (NaN/Infinity/fora dos limites)
    assert.deepEqual(sanitizeCropValues(undefined, undefined, undefined), { cropZoom: 1, cropX: 0, cropY: 0 });
    assert.deepEqual(sanitizeCropValues(Number.NaN, Number.POSITIVE_INFINITY, -99), {
      cropZoom: 1,
      cropX: 0,
      cropY: -1,
    });
    assert.deepEqual(sanitizeCropValues(10, 5, -5), { cropZoom: 3, cropX: 1, cropY: -1 });
    assert.deepEqual(sanitizeCropValues(0.2, 0.4, -0.4), { cropZoom: 1, cropX: 0.4, cropY: -0.4 });

    // 2. Proporções extremas (panorama 4000x200 e faixa vertical 200x4000) nunca deixam espaço vazio
    for (const [imgW, imgH] of [
      [4000, 200],
      [200, 4000],
      [1000, 1000],
    ]) {
      for (const [z, x, y] of [
        [1, -1, -1],
        [1, 1, 1],
        [2.5, -1, 1],
        [3, 1, -1],
      ]) {
        const rect = computeCoverDrawRect(900, 900, imgW, imgH, z, x, y);
        assert.ok(rect.drawX <= -450 + 0.01, 'Borda esquerda deve cobrir a moldura');
        assert.ok(rect.drawX + rect.drawW >= 450 - 0.01, 'Borda direita deve cobrir a moldura');
        assert.ok(rect.drawY <= -450 + 0.01, 'Borda superior deve cobrir a moldura');
        assert.ok(rect.drawY + rect.drawH >= 450 - 0.01, 'Borda inferior deve cobrir a moldura');
      }
    }

    // 3. Arraste em imagem com mesma proporção e zoom=1 não gera NaN
    const noPan = applyFramingDragDelta(500, 500, 500, 500, { cropZoom: 1, cropX: 0, cropY: 0 }, 80, -40);
    assert.deepEqual(noPan, { cropZoom: 1, cropX: 0, cropY: 0 });

    // 4. Arraste com zoom=2 desloca cropX/cropY proporcionalmente e respeita limites
    const panned = applyFramingDragDelta(400, 400, 400, 400, { cropZoom: 2, cropX: 0, cropY: 0 }, 100, -50);
    assert.equal(panned.cropZoom, 2);
    assert.equal(panned.cropX, 0.5);
    assert.equal(panned.cropY, -0.25);
  });

  it('P7.2 — Projetos antigos sem campos de enquadramento e backup/restauração preservam enquadramento de Foto e Antes & Depois', () => {
    const brand = {
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'] as [string, string, string, string, string],
      primaryFont: 'Playfair Display',
      secondaryFont: 'Montserrat',
      handle: '@phpersonalmg',
    };

    // Projeto legado sem cropZoom/cropX/cropY e sem beforeCrop*/afterCrop*
    const legacyStory = createDefaultStory('Legado');
    legacyStory.layers = [
      {
        id: 'img_legacy',
        type: 'image',
        name: 'Foto Antiga',
        assetId: 'a_legacy',
        x: 540,
        y: 960,
        w: 800,
        h: 800,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        shape: 'none',
        radius: 0,
      },
      {
        id: 'ba_legacy',
        type: 'before-after',
        name: 'BA Antigo',
        beforeAssetId: 'a_legacy',
        afterAssetId: 'a_legacy_2',
        splitPercent: 50,
        orientation: 'vertical',
        beforeLabel: 'ANTES',
        afterLabel: 'DEPOIS',
        radius: 24,
        dividerColor: '#FFFFFF',
        x: 540,
        y: 960,
        w: 800,
        h: 900,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
      },
    ];
    const legacyProj: ProjectRecord = {
      id: 'proj_legacy_framing',
      name: 'Legado',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      canvasFormat: 'story-9-16',
      stories: [legacyStory],
      currentStoryId: legacyStory.id,
      brand,
    };
    const legacyPayload = buildSingleProjectExportPayload(legacyProj, {
      a_legacy: 'data:image/png;base64,QQ==',
      a_legacy_2: 'data:image/png;base64,Qg==',
    });
    const legacyVal = validateBackupJson(JSON.stringify(legacyPayload), { expectedKind: 'single-project' });
    assert.equal(legacyVal.valid, true);
    const restoredLegacyImg = legacyVal.normalized!.projects[0].stories[0].layers[0];
    assert.equal('cropZoom' in restoredLegacyImg, false, 'Projeto legado não deve ser mutado silenciosamente');

    // Projeto novo com enquadramento fino em Foto e independente em Antes & Depois
    const framedStory = createDefaultStory('Enquadrado');
    framedStory.layers = [
      {
        ...legacyStory.layers[0],
        id: 'img_framed',
        type: 'image',
        cropZoom: 1.8,
        cropX: -0.45,
        cropY: 0.35,
      } as any,
      {
        ...legacyStory.layers[1],
        id: 'ba_framed',
        type: 'before-after',
        beforeCropZoom: 1.6,
        beforeCropX: -0.5,
        beforeCropY: 0.2,
        afterCropZoom: 2.1,
        afterCropX: 0.4,
        afterCropY: -0.3,
      } as any,
    ];
    const framedProj: ProjectRecord = {
      ...legacyProj,
      id: 'proj_framed',
      name: 'Enquadrado',
      stories: [framedStory],
      currentStoryId: framedStory.id,
    };
    const framedPayload = buildSingleProjectExportPayload(framedProj, {
      a_legacy: 'data:image/png;base64,QQ==',
      a_legacy_2: 'data:image/png;base64,Qg==',
    });
    const framedVal = validateBackupJson(JSON.stringify(framedPayload), { expectedKind: 'single-project' });
    assert.equal(framedVal.valid, true);
    const rImg = framedVal.normalized!.projects[0].stories[0].layers[0] as any;
    const rBa = framedVal.normalized!.projects[0].stories[0].layers[1] as any;
    assert.equal(rImg.cropZoom, 1.8);
    assert.equal(rImg.cropX, -0.45);
    assert.equal(rImg.cropY, 0.35);
    assert.equal(rBa.beforeCropZoom, 1.6);
    assert.equal(rBa.beforeCropX, -0.5);
    assert.equal(rBa.afterCropZoom, 2.1);
    assert.equal(rBa.afterCropX, 0.4);
    assert.equal(rBa.afterCropY, -0.3);
  });

  it('P7.3 — GridLayer: edição de célula isolada, backup e restauração preservam enquadramento por célula sem afetar as demais', () => {
    const brand = {
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'] as [string, string, string, string, string],
      primaryFont: 'Playfair Display',
      secondaryFont: 'Montserrat',
      handle: '@phpersonalmg',
    };
    const demos = [
      { assetId: 'demo_g1', name: 'G1', dataUrl: 'data:image/png;base64,QQ==' },
      { assetId: 'demo_g2', name: 'G2', dataUrl: 'data:image/png;base64,Qg==' },
      { assetId: 'demo_g3', name: 'G3', dataUrl: 'data:image/png;base64,Qw==' },
      { assetId: 'demo_g4', name: 'G4', dataUrl: 'data:image/png;base64,RA==' },
    ];

    const gridStory = buildTemplateStory('mural-4', createDefaultStory('Mural'), demos, brand);
    const gridLayer = gridStory.layers.find((l) => l.type === 'grid');
    assert.ok(gridLayer && gridLayer.type === 'grid');
    assert.equal(gridLayer.cells.length, 4);

    // Edita apenas a célula 2 (índice 1)
    gridLayer.cells = gridLayer.cells.map((c, idx) =>
      idx === 1 ? { ...c, zoom: 1.9, offsetX: -0.65, offsetY: 0.4 } : c
    );

    const proj: ProjectRecord = {
      id: 'proj_grid_framing',
      name: 'Mural Enquadrado',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      canvasFormat: 'story-9-16',
      stories: [gridStory],
      currentStoryId: gridStory.id,
      brand,
    };

    const payload = buildSingleProjectExportPayload(proj, {
      demo_g1: 'data:image/png;base64,QQ==',
      demo_g2: 'data:image/png;base64,Qg==',
      demo_g3: 'data:image/png;base64,Qw==',
      demo_g4: 'data:image/png;base64,RA==',
    });
    const val = validateBackupJson(JSON.stringify(payload), { expectedKind: 'single-project' });
    assert.equal(val.valid, true, `Backup de GridLayer deve ser válido: ${val.errors.join('; ')}`);

    const restoredGrid = val.normalized!.projects[0].stories[0].layers.find((l) => l.type === 'grid');
    assert.ok(restoredGrid && restoredGrid.type === 'grid');
    assert.equal(restoredGrid.cells[1].zoom, 1.9);
    assert.equal(restoredGrid.cells[1].offsetX, -0.65);
    assert.equal(restoredGrid.cells[1].offsetY, 0.4);
    assert.equal(restoredGrid.cells[0].zoom, 1);
    assert.equal(restoredGrid.cells[2].zoom, 1);
    assert.equal(restoredGrid.cells[3].zoom, 1);
  });

  it('P7.4 — Compatibilidade visual com projetos anteriores (b845924): Foto, Antes & Depois e Grades (2/3/4 células) preservam exatamente o retângulo de desenho', () => {
    const photoSizes: Array<[number, number, string]> = [
      [1600, 900, 'horizontal'],
      [900, 1600, 'vertical'],
      [1000, 1000, 'quadrada'],
    ];

    // 1. Foto individual em moldura (sem e com zoom/deslocamento/flip já registrados)
    const imageCases = [
      { w: 940, h: 860, cropZoom: undefined, cropX: undefined, cropY: undefined, flipX: false, flipY: false },
      { w: 940, h: 860, cropZoom: 1.75, cropX: -0.4, cropY: 0.6, flipX: false, flipY: false },
      { w: 800, h: 1200, cropZoom: 2.2, cropX: 0.5, cropY: -0.35, flipX: true, flipY: false },
      { w: 900, h: 900, cropZoom: 1.4, cropX: -0.8, cropY: -0.2, flipX: false, flipY: true },
    ];
    for (const [imgW, imgH, tag] of photoSizes) {
      for (const c of imageCases) {
        // Fórmula exata do commit b845924 em drawImageLayer
        const baseScale = Math.max(c.w / imgW, c.h / imgH);
        const cz = Math.max(1, Math.min(3, c.cropZoom ?? 1));
        const dw = imgW * baseScale * cz;
        const dh = imgH * baseScale * cz;
        const maxPanX = Math.max(0, (dw - c.w) / 2);
        const maxPanY = Math.max(0, (dh - c.h) / 2);
        const panX = Math.max(-1, Math.min(1, c.cropX ?? 0)) * maxPanX;
        const panY = Math.max(-1, Math.min(1, c.cropY ?? 0)) * maxPanY;
        const legacyX = -dw / 2 + (c.flipX ? -panX : panX);
        const legacyY = -dh / 2 + (c.flipY ? -panY : panY);

        const next = computeCoverDrawRect(c.w, c.h, imgW, imgH, c.cropZoom, c.cropX, c.cropY, {
          flipX: c.flipX,
          flipY: c.flipY,
        });
        assert.ok(Math.abs(next.drawX - legacyX) < 1e-6, `Image ${tag} drawX divergiu`);
        assert.ok(Math.abs(next.drawY - legacyY) < 1e-6, `Image ${tag} drawY divergiu`);
        assert.ok(Math.abs(next.drawW - dw) < 1e-6, `Image ${tag} drawW divergiu`);
        assert.ok(Math.abs(next.drawH - dh) < 1e-6, `Image ${tag} drawH divergiu`);
      }
    }

    // 2. Comparativo Antes & Depois legado (sem campos beforeCrop*/afterCrop*)
    for (const [imgW, imgH, tag] of photoSizes) {
      const w = 920;
      const h = 1020;
      const sc = Math.max(w / imgW, h / imgH);
      const dw = imgW * sc;
      const dh = imgH * sc;
      const next = computeCoverDrawRect(w, h, imgW, imgH, undefined, undefined, undefined);
      assert.ok(Math.abs(next.drawX - -dw / 2) < 1e-6, `BeforeAfter ${tag} drawX divergiu`);
      assert.ok(Math.abs(next.drawY - -dh / 2) < 1e-6, `BeforeAfter ${tag} drawY divergiu`);
      assert.ok(Math.abs(next.drawW - dw) < 1e-6, `BeforeAfter ${tag} drawW divergiu`);
      assert.ok(Math.abs(next.drawH - dh) < 1e-6, `BeforeAfter ${tag} drawH divergiu`);
    }

    // 3. Grades e colagens (2, 3 e 4 células) com células legadas (zoom=1 e zoom/offset pré-existentes)
    const gridCellRectsSample = [
      { label: '2-split-v', rw: 448, rh: 1200 },
      { label: '3-editorial-top', rw: 920, rh: 588 },
      { label: '3-editorial-bottom', rw: 448, rh: 588 },
      { label: '4-quad', rw: 448, rh: 588 },
    ];
    const gridCellStates = [
      { zoom: 1, offsetX: 0, offsetY: 0 },
      { zoom: 1.65, offsetX: -0.5, offsetY: 0.35 },
      { zoom: 2.4, offsetX: 0.85, offsetY: -0.75 },
    ];
    for (const [imgW, imgH, tag] of photoSizes) {
      for (const rect of gridCellRectsSample) {
        for (const cell of gridCellStates) {
          const baseScale = Math.max(rect.rw / imgW, rect.rh / imgH);
          const dw = imgW * baseScale * cell.zoom;
          const dh = imgH * baseScale * cell.zoom;
          const maxPanX = Math.max(0, (dw - rect.rw) / 2);
          const maxPanY = Math.max(0, (dh - rect.rh) / 2);
          const legacyDrawX = -dw / 2 + cell.offsetX * maxPanX;
          const legacyDrawY = -dh / 2 + cell.offsetY * maxPanY;

          const next = computeCoverDrawRect(rect.rw, rect.rh, imgW, imgH, cell.zoom, cell.offsetX, cell.offsetY);
          assert.ok(Math.abs(next.drawX - legacyDrawX) < 1e-6, `Grid ${rect.label} ${tag} drawX divergiu`);
          assert.ok(Math.abs(next.drawY - legacyDrawY) < 1e-6, `Grid ${rect.label} ${tag} drawY divergiu`);
          assert.ok(Math.abs(next.drawW - dw) < 1e-6, `Grid ${rect.label} ${tag} drawW divergiu`);
          assert.ok(Math.abs(next.drawH - dh) < 1e-6, `Grid ${rect.label} ${tag} drawH divergiu`);
        }
      }
    }
  });

  it('P8.1 — Foto inteira (contain) preserva bordas e proporção sem distorcer (horizontal em 9:16 e vertical em 1:1)', () => {
    // 1. Sanitização segura para valores ausentes/inválidos
    assert.equal(sanitizeFitMode(undefined), 'cover');
    assert.equal(sanitizeFitMode('invalid' as any), 'cover');
    assert.equal(sanitizeFitMode('contain'), 'contain');
    assert.equal(sanitizeLetterboxMode(undefined), 'blur');
    assert.equal(sanitizeLetterboxMode('solid'), 'solid');
    assert.equal(sanitizeLetterboxColor(''), '#0F172A');
    assert.equal(sanitizeLetterboxColor('#123456'), '#123456');

    // 2. Foto horizontal (1600×900) em Story vertical (1080×1920)
    const horizInStory = computePhotoDrawRect(1080, 1920, 1600, 900, 1, 0, 0, { fitMode: 'contain' });
    assert.equal(horizInStory.fitMode, 'contain');
    assert.equal(horizInStory.hasFreeSpace, true);
    assert.ok(Math.abs(horizInStory.drawW - 1080) < 0.01, 'Foto horizontal inteira deve ocupar toda a largura sem cortar bordas');
    assert.ok(Math.abs(horizInStory.drawH - 607.5) < 0.01, 'Proporção 16:9 deve ser mantida intacta');

    // 3. Foto vertical (900×1600) em post quadrado (1080×1080)
    const vertInSquare = computePhotoDrawRect(1080, 1080, 900, 1600, 1, 0, 0, { fitMode: 'contain' });
    assert.equal(vertInSquare.hasFreeSpace, true);
    assert.ok(Math.abs(vertInSquare.drawH - 1080) < 0.01, 'Foto vertical inteira deve ocupar toda a altura sem cortar bordas');
    assert.ok(Math.abs(vertInSquare.drawW - 607.5) < 0.01, 'Proporção 9:16 deve ser mantida intacta');

    // 4. Proporções extremas em contain sempre cabem dentro da moldura no zoom=1
    const pano = computePhotoDrawRect(1080, 1920, 4000, 200, 1, 0, 0, { fitMode: 'contain' });
    assert.ok(pano.drawW <= 1080.01 && pano.drawH <= 1920.01);
    assert.equal(pano.hasFreeSpace, true);
  });

  it('P8.2 — Backup/restauração preservam fitMode e fundo (Foto, Antes & Depois, Grade e Criação Rápida) sem alterar projetos legados', () => {
    const brand = {
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'] as [string, string, string, string, string],
      primaryFont: 'Playfair Display',
      secondaryFont: 'Montserrat',
      handle: '@phpersonalmg',
    };

    const qcStory = buildQuickCreateStory(
      {
        layoutId: 'foto-titulo',
        photoAssetId: 'photo_horiz',
        photoFitMode: 'contain',
        photoLetterboxMode: 'solid',
        photoLetterboxColor: '#1E293B',
        headline: 'FOTO INTEIRA',
        subtext: 'Sem cortes laterais',
        accentColor: '#10B981',
        textColor: '#FFFFFF',
        fontFamily: 'Oswald',
        textStyle: 'clean',
        includeBrandLogo: false,
      },
      brand
    );

    const imgLayer = qcStory.layers.find((l) => l.type === 'image');
    assert.ok(imgLayer && imgLayer.type === 'image');
    assert.equal(imgLayer.fitMode, 'contain');
    assert.equal(imgLayer.letterboxMode, 'solid');
    assert.equal(imgLayer.letterboxColor, '#1E293B');

    const proj: ProjectRecord = {
      id: 'proj_fit_mode',
      name: 'Foto Inteira Teste',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      canvasFormat: 'story-9-16',
      stories: [qcStory],
      currentStoryId: qcStory.id,
      brand,
    };

    const payload = buildSingleProjectExportPayload(proj, {
      photo_horiz: 'data:image/png;base64,QQ==',
    });
    const val = validateBackupJson(JSON.stringify(payload), { expectedKind: 'single-project' });
    assert.equal(val.valid, true, `Backup com fitMode/letterbox deve ser válido: ${val.errors.join('; ')}`);
    const restoredImg = val.normalized!.projects[0].stories[0].layers.find((l) => l.type === 'image');
    assert.ok(restoredImg && restoredImg.type === 'image');
    assert.equal(restoredImg.fitMode, 'contain');
    assert.equal(restoredImg.letterboxMode, 'solid');
    assert.equal(restoredImg.letterboxColor, '#1E293B');
  });

  it('P9.1 — 20 novos modelos originais PH Personal (total 41): formatos 9:16/4:5/1:1, textos sem dados fictícios, empates manuais e compatíveis com backup', () => {
    const newTemplates = BUILTIN_TEMPLATES.filter((t) => t.id.startsWith('ph2-'));
    assert.equal(newTemplates.length, 20, 'Deve conter exatamente 20 novos modelos ph2-*');
    assert.equal(BUILTIN_TEMPLATES.length, 41, 'Total de modelos embutidos deve ser 41 (21 + 20)');

    const formats = new Set(newTemplates.map((t) => t.format));
    assert.ok(formats.has('story-9-16'), 'Deve incluir Story 9:16');
    assert.ok(formats.has('feed-4-5'), 'Deve incluir Feed 4:5');
    assert.ok(formats.has('post-1-1'), 'Deve incluir Post 1:1');

    const demos = [
      { assetId: 'demo_1', name: 'Demo 1', dataUrl: 'data:image/png;base64,QQ==' },
      { assetId: 'demo_2', name: 'Demo 2', dataUrl: 'data:image/png;base64,Qg==' },
      { assetId: 'demo_3', name: 'Demo 3', dataUrl: 'data:image/png;base64,Qw==' },
      { assetId: 'demo_4', name: 'Demo 4', dataUrl: 'data:image/png;base64,RA==' },
    ];
    const brandNoLogo: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
      primaryFont: 'Playfair Display',
      secondaryFont: 'Montserrat',
    };
    const brandWithLogo: BrandKit = { ...brandNoLogo, logoAssetId: 'logo_ph_real', logoName: 'PH.png' };

    for (const tpl of newTemplates) {
      const sNoLogo = buildTemplateStory(tpl.id, createDefaultStory(tpl.title), demos, brandNoLogo, {
        includeBrandLogo: false,
      });
      const sWithLogo = buildTemplateStory(tpl.id, createDefaultStory(tpl.title), demos, brandWithLogo, {
        includeBrandLogo: true,
      });

      assert.ok(sNoLogo.layers.length >= 4, `Modelo ${tpl.id} deve ter camadas editáveis`);
      // Sem logo configurado -> espaço editável indicado
      const texts = sNoLogo.layers
        .filter((l) => l.type === 'sticker')
        .map((l) => (l as any).text as string)
        .join('\n');
      assert.ok(texts.includes('SEU LOGO AQUI'), `Modelo ${tpl.id} sem logo deve indicar SEU LOGO AQUI`);
      // Não deve inventar horários fictícios
      assert.ok(!/\b(07h00|08h00|18h00|19h00)\b/i.test(texts), `Modelo ${tpl.id} não deve inventar horários`);

      // Com logo configurado -> aplica asset real do logo
      assert.ok(
        sWithLogo.layers.some((l) => l.type === 'image' && l.assetId === 'logo_ph_real'),
        `Modelo ${tpl.id} com logo deve incluir logo_ph_real`
      );

      // Nenhum asset externo http(s)
      for (const l of sNoLogo.layers) {
        if (l.type === 'image') {
          assert.ok(!/^https?:\/\//i.test(l.assetId), `Modelo ${tpl.id} não pode depender de URL externa`);
        }
      }
    }

    // Antes e depois feed possui camada before-after com 2 fotos independentes
    const baFeed = buildTemplateStory('ph2-antes-depois-feed', createDefaultStory('BA'), demos, brandNoLogo);
    const baLayer = baFeed.layers.find((l) => l.type === 'before-after');
    assert.ok(baLayer && baLayer.type === 'before-after' && baLayer.beforeAssetId !== baLayer.afterAssetId);
  });

  it('P9.2 — 12 filtros de academia (categoria Academia) possuem finalidade descrita e parâmetros naturais', () => {
    const gymFilters = FILTER_PRESETS.filter((f) => f.category === 'Academia');
    assert.equal(gymFilters.length, 12, 'Deve existir exatamente 12 presets na categoria Academia');
    for (const f of gymFilters) {
      assert.ok(f.description && f.description.length > 12, `Filtro ${f.id} deve ter descrição de finalidade`);
      assert.ok(f.b >= 90 && f.b <= 115, `Brilho natural fora da faixa em ${f.id}`);
      assert.ok(f.c >= 95 && f.c <= 130, `Contraste natural fora da faixa em ${f.id}`);
    }
    assert.ok(gymFilters.some((f) => f.id === 'gym-natural'));
    assert.ok(gymFilters.some((f) => f.id === 'gym-luz-roxa'));
    assert.ok(gymFilters.some((f) => f.id === 'gym-pb' && f.s === 0));
    assert.ok(gymFilters.some((f) => f.id === 'gym-antes-depois'));
  });

  it('P9.3 — Favoritos/recentes da biblioteca e Estilos Favoritos da Marca persistem e restauram no backup sem quebrar backups antigos', () => {
    const prevStorage = (globalThis as any).localStorage;
    const mem = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: (k: string) => (mem.has(k) ? mem.get(k)! : null),
      setItem: (k: string, v: string) => mem.set(k, String(v)),
      removeItem: (k: string) => mem.delete(k),
      clear: () => mem.clear(),
    };
    try {
      // 1. Preferências da biblioteca (favoritos + recentes + deduplicação)
      saveLibraryPreferences({ favoriteTemplates: [], recentTemplates: [] });
      const afterFav1 = toggleFavoriteTemplate('ph2-treino-dia-card');
      assert.deepEqual(afterFav1.favoriteTemplates, ['ph2-treino-dia-card']);
      const afterRec1 = recordRecentTemplate('ph2-podio-empate');
      const afterRec2 = recordRecentTemplate('ph2-treino-dia-card');
      assert.deepEqual(afterRec2.recentTemplates, ['ph2-treino-dia-card', 'ph2-podio-empate']);
      assert.deepEqual(loadLibraryPreferences().favoriteTemplates, ['ph2-treino-dia-card']);
      assert.deepEqual(afterRec1.recentTemplates, ['ph2-podio-empate']);

      // 2. Backup completo inclui libraryPreferences e brand.savedStyles
      const brandWithStyles: BrandKit = {
        handle: '@phpersonalmg',
        colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
        primaryFont: 'Oswald',
        secondaryFont: 'Plus Jakarta Sans',
        savedStyles: [
          {
            id: 'bstyle_1',
            name: 'Título PH Destaque',
            kind: 'text',
            createdAt: 1700000000000,
            style: {
              sourceType: 'sticker',
              opacity: 100,
              blend: 'source-over',
              shadowPreset: 'dir-right',
              shadowBlur: 20,
              shadowColor: '#090D18',
              fontFamily: 'Oswald',
              fontSize: 72,
              color: '#FFFFFF',
              outlineColor: '#090D18',
              outlineWidth: 6,
            },
          },
        ],
      };
      const story = createDefaultStory('Teste');
      const proj: ProjectRecord = {
        id: 'proj_upgrade_ph',
        name: 'Projeto Upgrade PH',
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        canvasFormat: 'story-9-16',
        stories: [story],
        currentStoryId: story.id,
        brand: brandWithStyles,
      };

      const fullPayload = buildFullBackupExportPayload(
        [proj],
        [],
        [],
        brandWithStyles,
        {},
        [],
        loadLibraryPreferences()
      );
      const val = validateBackupJson(JSON.stringify(fullPayload), { expectedKind: 'full-backup' });
      assert.equal(val.valid, true, `Backup completo deve ser válido: ${val.errors.join('; ')}`);
      assert.deepEqual(val.normalized!.libraryPreferences?.favoriteTemplates, ['ph2-treino-dia-card']);
      assert.deepEqual(val.normalized!.libraryPreferences?.recentTemplates, [
        'ph2-treino-dia-card',
        'ph2-podio-empate',
      ]);
      assert.equal(val.normalized!.projects[0].brand.savedStyles?.[0]?.name, 'Título PH Destaque');
      assert.equal(val.normalized!.projects[0].brand.savedStyles?.[0]?.style.shadowPreset, 'dir-right');

      // Merge sem duplicação
      const merged = mergeLibraryPreferences({
        favoriteTemplates: ['ph2-treino-dia-card', 'ph2-mito-verdade'],
        recentTemplates: ['ph2-resumo-pesquisa'],
      });
      assert.deepEqual(merged.favoriteTemplates, ['ph2-treino-dia-card', 'ph2-mito-verdade']);

      // Backup legado sem libraryPreferences nem savedStyles continua 100% válido
      const legacyPayload = buildFullBackupExportPayload(
        [{ ...proj, brand: { ...brandWithStyles, savedStyles: undefined } }],
        [],
        [],
        { ...brandWithStyles, savedStyles: undefined },
        {}
      );
      const legacyVal = validateBackupJson(JSON.stringify(legacyPayload), { expectedKind: 'full-backup' });
      assert.equal(legacyVal.valid, true);
      assert.equal(legacyVal.normalized!.libraryPreferences, undefined);
    } finally {
      if (prevStorage === undefined) {
        delete (globalThis as any).localStorage;
      } else {
        (globalThis as any).localStorage = prevStorage;
      }
    }
  });

  it('P9.4 — Adaptação de formatos (9:16 → 4:5 e 1:1): cartões, fotos circulares, textos e logo permanecem proporcionais e dentro dos limites do canvas', async () => {
    const { adaptStoryToFormat } = await import('../../canvasEngine/magicResize');
    const demos = [
      { assetId: 'demo_1', name: 'D1', dataUrl: 'data:image/png;base64,QQ==' },
      { assetId: 'demo_2', name: 'D2', dataUrl: 'data:image/png;base64,Qg==' },
      { assetId: 'demo_3', name: 'D3', dataUrl: 'data:image/png;base64,Qw==' },
      { assetId: 'demo_4', name: 'D4', dataUrl: 'data:image/png;base64,RA==' },
    ];
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
      logoAssetId: 'logo_ph',
      logoName: 'PH.png',
    };

    const templateIds = [
      'ph2-podio-empate',
      'ph2-capa-carrossel',
      'ph2-exercicio-destaque',
      'ph2-apresentacao-consultoria',
      'ph2-treino-dia-card',
    ] as const;

    for (const tplId of templateIds) {
      const base916 = buildTemplateStory(tplId, createDefaultStory(tplId), demos, brand, {
        includeBrandLogo: true,
      });

      for (const targetFmt of ['feed-4-5', 'post-1-1'] as const) {
        const adapted = adaptStoryToFormat(base916, 'story-9-16', targetFmt);
        const targetH = targetFmt === 'feed-4-5' ? 1350 : 1080;

        assert.equal(adapted.layers.length, base916.layers.length);
        for (const layer of adapted.layers) {
          if (layer.type === 'brush') continue;
          const effH = layer.h * ((layer.scale ?? 100) / 100);
          assert.ok(
            layer.y >= 0 && layer.y <= targetH,
            `Camada ${layer.name} em ${tplId} (${targetFmt}) ficou fora do limite vertical: y=${layer.y}`
          );
          if (layer.type === 'image' && layer.shape === 'circle') {
            assert.equal(layer.w, layer.h, `Foto circular deve manter proporção 1:1 em ${tplId} (${targetFmt})`);
          }
          if (layer.type === 'shape' && layer.shapeKind !== 'line') {
            assert.ok(
              effH <= targetH * 0.86,
              `Cartão ${layer.name} em ${tplId} (${targetFmt}) excedeu altura segura: ${effH} > ${targetH * 0.86}`
            );
          }
        }
      }
    }
  });

  it('P10.1 — Sequências PH Personal (5 novas): quantidade de slides, logo opcional, empates manuais, zero dados inventados e backup/adaptação', async () => {
    const { adaptStoryToFormat } = await import('../../canvasEngine/magicResize');
    const demos = [
      { assetId: 'demo_1', name: 'D1', dataUrl: 'data:image/png;base64,QQ==' },
      { assetId: 'demo_2', name: 'D2', dataUrl: 'data:image/png;base64,Qg==' },
      { assetId: 'demo_3', name: 'D3', dataUrl: 'data:image/png;base64,Qw==' },
      { assetId: 'demo_4', name: 'D4', dataUrl: 'data:image/png;base64,RA==' },
    ];
    const brandWithLogo: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
      logoAssetId: 'logo_ph_oficial',
      logoName: 'PH.png',
    };
    const brandWithoutLogo: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
    };

    const phPackIds = [
      'ph-seq-exercicio',
      'ph-seq-educativo',
      'ph-seq-evolucao',
      'ph-seq-consultoria',
      'ph-seq-ranking',
    ] as const;

    for (const packId of phPackIds) {
      const meta = SEQUENCE_PACKS.find((p) => p.id === packId);
      assert.ok(meta, `Meta de ${packId} deve existir em SEQUENCE_PACKS`);
      assert.equal(meta.isPhPersonal, true);

      const { stories: slidesNoLogo } = buildSequencePack(packId, demos, brandWithoutLogo, { includeBrandLogo: false });
      assert.equal(slidesNoLogo.length, meta.slideCount, `${packId} deve gerar ${meta.slideCount} slides`);

      const allTextNoLogo = slidesNoLogo
        .flatMap((s) => s.layers)
        .filter((l) => l.type === 'sticker')
        .map((l) => l.text)
        .join(' | ');
      assert.ok(allTextNoLogo.includes('SEU LOGO AQUI'), `${packId} sem logo deve exibir espaço "SEU LOGO AQUI"`);
      assert.ok(!/08:00|14:00|18:30|3 vagas|5 vagas|João|Maria/i.test(allTextNoLogo), `${packId} não pode conter horários, vagas ou nomes fictícios`);

      const { stories: slidesWithLogo } = buildSequencePack(packId, demos, brandWithLogo, { includeBrandLogo: true });
      const hasBrandLogoLayer = slidesWithLogo.some((s) =>
        s.layers.some((l) => l.type === 'image' && l.assetId === 'logo_ph_oficial')
      );
      assert.equal(hasBrandLogoLayer, true, `${packId} com logo autorizado deve aplicar logo_ph_oficial`);

      // Ranking deve suportar empates manuais e Antes e Depois deve ter fotos independentes
      if (packId === 'ph-seq-ranking') {
        assert.ok(allTextNoLogo.includes('empate'), 'Ranking semanal deve deixar explícito o suporte a empate manual');
      }
      if (packId === 'ph-seq-evolucao') {
        const hasBA = slidesWithLogo.some((s) => s.layers.some((l) => l.type === 'before-after'));
        assert.equal(hasBA, true, 'Sequência de evolução deve conter camada Antes e Depois independente');
      }

      // Adaptação entre formatos (9:16 ↔ 4:5 ↔ 1:1)
      const targetFmt = meta.recommendedFormat === 'story-9-16' ? 'post-1-1' : 'story-9-16';
      for (const slide of slidesWithLogo) {
        const adapted = adaptStoryToFormat(slide, meta.recommendedFormat, targetFmt);
        assert.equal(adapted.layers.length, slide.layers.length);
      }

      // Backup e validação preservam todos os slides
      const proj: ProjectRecord = {
        id: `proj_${packId}`,
        name: meta.title,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
        canvasFormat: meta.recommendedFormat,
        stories: slidesWithLogo,
        currentStoryId: slidesWithLogo[0].id,
        brand: brandWithLogo,
      };
      const payload = buildSingleProjectExportPayload(proj, {});
      const val = validateBackupJson(JSON.stringify(payload), { expectedKind: 'single-project' });
      assert.equal(val.valid, true, `Backup da sequência ${packId} deve ser válido: ${val.errors.join('; ')}`);
      assert.equal(val.normalized!.projects[0].stories.length, meta.slideCount);
    }
  });

  it('P10.2 — Acabamentos Rápidos (sombra, contorno de leitura, faixa/transparência e filtro Academia) sobrevivem a backup e restauração', () => {
    const story = createDefaultStory('Acabamentos');
    story.filter = {
      ...story.filter,
      preset: 'gym-natural',
      intensity: 75,
    };
    story.layers.push({
      id: 'txt_quick_finish',
      type: 'sticker',
      name: 'Texto Destaque',
      x: 120,
      y: 300,
      w: 800,
      h: 140,
      scale: 100,
      rotation: 0,
      opacity: 88,
      blend: 'source-over',
      shadowPreset: 'dir-right',
      shadowBlur: 24,
      visible: true,
      locked: false,
      text: 'TREINO CONCLUÍDO',
      fontFamily: 'Oswald',
      fontSize: 64,
      fontWeight: 800,
      align: 'center',
      letterSpacing: 1,
      lineHeight: 1.1,
      color: '#FFFFFF',
      color2: '#845EF7',
      effect: 'pill',
      curveRadius: 0,
      maxWidth: 800,
      outlineColor: '#090D18',
      outlineWidth: 7,
    });

    const proj: ProjectRecord = {
      id: 'proj_quick_finish',
      name: 'Acabamentos Rápidos',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      canvasFormat: 'story-9-16',
      stories: [story],
      currentStoryId: story.id,
      brand: {
        handle: '@phpersonalmg',
        colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
        primaryFont: 'Oswald',
        secondaryFont: 'Plus Jakarta Sans',
      },
    };

    const payload = buildSingleProjectExportPayload(proj, {});
    const val = validateBackupJson(JSON.stringify(payload), { expectedKind: 'single-project' });
    assert.equal(val.valid, true);
    const restored = val.normalized!.projects[0].stories[0];
    assert.equal(restored.filter.preset, 'gym-natural');
    assert.equal(restored.filter.intensity, 75);
    const restoredTxt = restored.layers.find((l) => l.id === 'txt_quick_finish');
    assert.ok(restoredTxt && restoredTxt.type === 'sticker');
    assert.equal(restoredTxt.shadowPreset, 'dir-right');
    assert.equal(restoredTxt.shadowBlur, 24);
    assert.equal(restoredTxt.outlineWidth, 7);
    assert.equal(restoredTxt.outlineColor, '#090D18');
    assert.equal(restoredTxt.effect, 'pill');
    assert.equal(restoredTxt.opacity, 88);
  });

  it('P10.3 — Filtro independente por foto (grading.filterPreset) não altera outras fotos nem story.filter e preserva projetos antigos', () => {
    const story = createDefaultStory('Duas Fotos');
    story.filter = { ...story.filter, preset: 'gym-natural', intensity: 80 };
    story.layers.push(
      {
        id: 'img_a',
        type: 'image',
        name: 'Foto A',
        assetId: 'asset_a',
        x: 300,
        y: 600,
        w: 400,
        h: 400,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        shape: 'none',
        radius: 0,
        grading: { filterPreset: 'gym-pb', filterIntensity: 90 },
      },
      {
        id: 'img_b',
        type: 'image',
        name: 'Foto B (legada sem filterPreset)',
        assetId: 'asset_b',
        x: 780,
        y: 600,
        w: 400,
        h: 400,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        shape: 'none',
        radius: 0,
      }
    );

    const proj: ProjectRecord = {
      id: 'proj_two_photos',
      name: 'Duas Fotos Filtro Independente',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      canvasFormat: 'story-9-16',
      stories: [story],
      currentStoryId: story.id,
      brand: {
        handle: '@phpersonalmg',
        colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
        primaryFont: 'Oswald',
        secondaryFont: 'Plus Jakarta Sans',
      },
    };

    const payload = buildSingleProjectExportPayload(proj, {});
    const val = validateBackupJson(JSON.stringify(payload), { expectedKind: 'single-project' });
    assert.equal(val.valid, true);
    const restored = val.normalized!.projects[0].stories[0];
    assert.equal(restored.filter.preset, 'gym-natural');
    assert.equal(restored.filter.intensity, 80);

    const imgA = restored.layers.find((l) => l.id === 'img_a');
    const imgB = restored.layers.find((l) => l.id === 'img_b');
    assert.ok(imgA && imgA.type === 'image');
    assert.ok(imgB && imgB.type === 'image');
    assert.equal(imgA.grading?.filterPreset, 'gym-pb');
    assert.equal(imgA.grading?.filterIntensity, 90);
    assert.equal(imgB.grading, undefined, 'Foto legada sem grading não deve sofrer migração silenciosa');
  });

  it('P11.1 — Criador de Rankings PH Personal: 4 categorias, Pódio/Lista, 9:16 e 4:5, empates manuais, omissão de vazios, lista longa multi-página e logo opcional', () => {
    const brandWithLogo: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
      logoAssetId: 'logo_ph_oficial',
      logoName: 'PH.png',
    };
    const brandNoLogo: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
    };

    // 1. Dois empatados em 1º + posição seguinte manual ("2º", sem impor "3º"), nomes compridos e múltiplos nomes
    const tieBundle = buildQuickCreateStories(
      {
        layoutId: 'ranking-semanal',
        rankingCategory: 'frequencia',
        rankingStyle: 'podio',
        rankingFormat: 'story-9-16',
        headline: 'RANKING DE FREQUÊNCIA',
        subtext: 'Semana 52',
        rankingNotes: 'Critério: presenças confirmadas',
        rankingRows: [
          { position: '1º', names: 'Mariana Oliveira Santos da Silva Pereira', value: '6 treinos' },
          { position: '1º', names: 'Ana Paula / Carla Mendes', value: '6 treinos' },
          { position: '2º', names: 'Beatriz Souza', value: '5 treinos' },
        ],
        accentColor: '#F59E0B',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: true,
      },
      brandWithLogo
    );
    assert.equal(tieBundle.format, 'story-9-16');
    assert.equal(tieBundle.stories.length, 1);
    const p1Layers = tieBundle.stories[0].layers;
    const posTexts = p1Layers.filter((l) => l.type === 'sticker' && l.name.startsWith('Posição')).map((l) => (l as any).text);
    assert.deepEqual(posTexts.sort(), ['1º', '1º', '2º'], 'Deve preservar dois 1º e posição seguinte manual 2º');
    assert.ok(p1Layers.some((l) => l.type === 'image' && l.assetId === 'logo_ph_oficial'), 'Deve usar logo verdadeiro do Kit de Marca');

    // 2. Campos opcionais vazios devem ser omitidos da arte e opção "Sem logo" deve omitir SEU LOGO AQUI
    const emptyFieldsBundle = buildQuickCreateStories(
      {
        layoutId: 'ranking-semanal',
        rankingCategory: 'tonelagem-m',
        rankingStyle: 'lista',
        rankingFormat: 'feed-4-5',
        headline: '',
        subtext: '',
        rankingNotes: '',
        rankingRows: [
          { position: '1º', names: 'Lucas Ferreira', value: '' },
        ],
        accentColor: '#38BDF8',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: false,
        includeBrandLogoPlaceholder: false,
      },
      brandNoLogo
    );
    assert.equal(emptyFieldsBundle.format, 'feed-4-5');
    const emptyLayerNames = emptyFieldsBundle.stories[0].layers.map((l) => l.name);
    assert.equal(emptyLayerNames.includes('Título Ranking'), false);
    assert.equal(emptyLayerNames.includes('Período do Ranking'), false);
    assert.equal(emptyLayerNames.includes('Observações'), false);
    assert.equal(emptyLayerNames.includes('Valor 1'), false);
    assert.equal(emptyLayerNames.includes('Espaço Logo'), false);

    // 3. Lista longa em Pódio + 4:5 (3 no pódio + 4 na lista pág 2 + 1 na lista pág 3 = 3 páginas) e validação de backup
    const longRows = Array.from({ length: 8 }, (_, i) => ({
      position: `${i + 1}º`,
      names: `Participante ${i + 1}`,
      value: `${10000 + i * 250} kg`,
    }));
    const longBundle = buildQuickCreateStories(
      {
        layoutId: 'ranking-semanal',
        rankingCategory: 'tonelagem-f',
        rankingStyle: 'podio',
        rankingFormat: 'feed-4-5',
        headline: 'TONELAGEM FEMININA',
        subtext: 'Período Teste',
        rankingNotes: 'Notas finais',
        rankingRows: longRows,
        accentColor: '#EC4899',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: false,
        includeBrandLogoPlaceholder: true,
      },
      brandNoLogo
    );
    assert.ok(longBundle.stories.length >= 2, `8 participantes em Pódio 4:5 devem paginar em >=2 páginas (atual=${longBundle.stories.length})`);
    const allLongNames = longBundle.stories.flatMap((s) =>
      s.layers.filter((l) => l.type === 'sticker' && l.name.startsWith('Nomes')).map((l) => (l as any).text)
    );
    assert.equal(allLongNames.length, 8, 'Todas as 8 linhas devem aparecer exatamente uma vez entre as páginas');
    const proj: ProjectRecord = {
      id: 'proj_ranking_multi',
      name: 'Ranking Tonelagem Feminina',
      createdAt: 1700000000000,
      updatedAt: 1700000000000,
      canvasFormat: longBundle.format,
      stories: longBundle.stories,
      currentStoryId: longBundle.stories[0].id,
      brand: brandNoLogo,
    };
    const payload = buildSingleProjectExportPayload(proj, {});
    const val = validateBackupJson(JSON.stringify(payload), { expectedKind: 'single-project' });
    assert.equal(val.valid, true, `Backup multi-página deve ser válido: ${val.errors.join('; ')}`);
    assert.equal(val.normalized!.projects[0].stories.length, longBundle.stories.length);
  });

  it('P11.2 — Empates no Pódio (mesma altura/cor, valores distintos, muitos empatados em múltiplas páginas e legibilidade >=28px)', () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
    };

    // Dois empatados em 1º com valores diferentes + 2º manual
    const tieDiffValues = buildQuickCreateStories(
      {
        layoutId: 'ranking-semanal',
        rankingCategory: 'frequencia',
        rankingStyle: 'podio',
        rankingFormat: 'story-9-16',
        headline: 'RANKING DE FREQUÊNCIA',
        subtext: 'Semana 52',
        rankingRows: [
          { position: '1º', names: 'Mariana Oliveira Santos da Silva Pereira', value: '6 treinos (manhã)' },
          { position: '1º', names: 'Ana Paula / Carla Mendes', value: '6 treinos (noite)' },
          { position: '2º', names: 'Beatriz Souza', value: '5 treinos' },
        ],
        accentColor: '#F59E0B',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: false,
      },
      brand
    );
    const layers = tieDiffValues.stories[0].layers;
    const card1 = layers.find((l) => l.name === 'Linha Ranking 1');
    const card2 = layers.find((l) => l.name === 'Linha Ranking 2');
    const card3 = layers.find((l) => l.name === 'Linha Ranking 3');
    assert.ok(card1?.type === 'shape' && card2?.type === 'shape' && card3?.type === 'shape');
    assert.equal(card1.strokeColor, '#FACC15');
    assert.equal(card2.strokeColor, '#FACC15', 'Segundo 1º empatado deve ter a mesma cor Ouro');
    assert.equal(card1.h, card2.h, 'Empatados com mesmo tamanho de linha devem ter a mesma altura');
    assert.equal(card3.strokeColor, '#94A3B8', '2º manual deve receber cor Prata');

    // Legibilidade: nomes >= 28px e valores >= 24px
    const nameLayers = layers.filter((l) => l.type === 'sticker' && l.name.startsWith('Nomes'));
    const valLayers = layers.filter((l) => l.type === 'sticker' && l.name.startsWith('Valor'));
    assert.ok(nameLayers.every((l) => l.type === 'sticker' && l.fontSize >= 28));
    assert.ok(valLayers.every((l) => l.type === 'sticker' && l.fontSize >= 24));

    // Muitos empatados em 1º (7 alunos empatados) -> paginação sem omitir ninguém, todos Ouro, Continuação clara
    const manyTies = buildQuickCreateStories(
      {
        layoutId: 'ranking-semanal',
        rankingCategory: 'frequencia',
        rankingStyle: 'podio',
        rankingFormat: 'feed-4-5',
        headline: 'EMPATE NO TOPO',
        subtext: 'Semana 52',
        rankingRows: Array.from({ length: 7 }, (_, i) => ({
          position: '1º',
          names: `Atleta Empatado ${i + 1}`,
          value: `${5 + (i % 2)} treinos`,
        })),
        accentColor: '#F59E0B',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: false,
      },
      brand
    );
    assert.ok(manyTies.stories.length >= 2, '7 empatados em Feed 4:5 devem paginar');
    const allRenderedNames = manyTies.stories.flatMap((s) =>
      s.layers.filter((l) => l.type === 'sticker' && l.name.startsWith('Nomes')).map((l) => (l as any).text)
    );
    assert.equal(allRenderedNames.length, 7, 'Todos os 7 empatados devem aparecer exatamente uma vez');
    const page2Cont = manyTies.stories[1].layers.find((l) => l.name === 'Indicador de Página');
    assert.ok(page2Cont?.type === 'sticker' && page2Cont.text.includes('Continuação'));
    const allCards = manyTies.stories.flatMap((s) => s.layers.filter((l) => l.type === 'shape'));
    assert.ok(allCards.every((c) => c.type === 'shape' && c.strokeColor === '#FACC15'), 'Todos os 7 empatados em 1º devem manter destaque Ouro');
  });

  it('P11.3 — Igualdade de altura entre nome curto e longo (mesmo em páginas distintas), 2º antes de 1º após reordenação e posição vazia/personalizada neutra', () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
    };

    // 1. Dois 1º (nome curto vs nome longo) em páginas diferentes -> mesma altura final e mesma cor Ouro
    const crossPageTies = buildQuickCreateStories(
      {
        layoutId: 'ranking-semanal',
        rankingCategory: 'frequencia',
        rankingStyle: 'podio',
        rankingFormat: 'feed-4-5',
        headline: 'EMPATES EM PÁGINAS DISTINTAS',
        subtext: 'Semana 52',
        rankingRows: [
          { position: '1º', names: 'Ana', value: '6 treinos' },
          { position: '1º', names: 'Bia', value: '6 treinos' },
          { position: '1º', names: 'Carla', value: '6 treinos' },
          { position: '1º', names: 'Dani', value: '6 treinos' },
          { position: '1º', names: 'Mariana Oliveira Santos da Silva Pereira da Costa', value: '6 treinos' },
        ],
        accentColor: '#F59E0B',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: false,
      },
      brand
    );
    assert.ok(crossPageTies.stories.length >= 2, 'Com cartão expandido pelo nome longo, deve paginar em >= 2 páginas');
    const allCrossCards = crossPageTies.stories.flatMap((s) => s.layers.filter((l) => l.type === 'shape'));
    assert.equal(allCrossCards.length, 5);
    const firstCardH = allCrossCards[0].h;
    assert.ok(
      allCrossCards.every((c) => c.h === firstCardH && c.type === 'shape' && c.strokeColor === '#FACC15'),
      'Todos os 1º (nome curto na Pág 1 e nome longo na Pág 2) devem ter altura e cor Ouro idênticas'
    );

    // 2. 2º aparecendo antes de 1º após reordenação manual + posição vazia e personalizada neutra
    const reorderedAndCustom = buildQuickCreateStories(
      {
        layoutId: 'ranking-semanal',
        rankingCategory: 'personalizado',
        rankingStyle: 'podio',
        rankingFormat: 'story-9-16',
        headline: 'ORDEM MANUAL',
        subtext: '',
        rankingRows: [
          { position: '2º', names: 'Aluno Segundo', value: '5 treinos' },
          { position: '1º', names: 'Aluno Primeiro', value: '6 treinos' },
          { position: '', names: 'Sem Posição', value: '4 treinos' },
          { position: 'Destaque', names: 'Menção Honrosa', value: 'Constância' },
        ],
        accentColor: '#845EF7',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: false,
      },
      brand
    );
    assert.equal(reorderedAndCustom.stories.length, 1);
    const layers = reorderedAndCustom.stories[0].layers;
    const cardSecond = layers.find((l) => l.name === 'Linha Ranking 1');
    const cardFirst = layers.find((l) => l.name === 'Linha Ranking 2');
    const cardEmpty = layers.find((l) => l.name === 'Linha Ranking 3');
    const cardCustom = layers.find((l) => l.name === 'Linha Ranking 4');
    assert.ok(
      cardSecond?.type === 'shape' &&
        cardFirst?.type === 'shape' &&
        cardEmpty?.type === 'shape' &&
        cardCustom?.type === 'shape'
    );
    // Ordem preservada: 2º acima de 1º
    assert.ok(cardSecond.y < cardFirst.y, 'Ordem manual (2º antes de 1º) deve ser preservada');
    // Cores respeitam a posição informada: 2º = Prata, 1º = Ouro, vazia/personalizada = neutra
    assert.equal(cardSecond.strokeColor, '#94A3B8', '2º antes de 1º deve manter cor Prata');
    assert.equal(cardFirst.strokeColor, '#FACC15', '1º após 2º deve manter cor Ouro');
    assert.equal(cardEmpty.strokeColor, 'rgba(255,255,255,0.22)', 'Posição vazia deve ser neutra');
    assert.equal(cardCustom.strokeColor, 'rgba(255,255,255,0.22)', 'Posição personalizada deve ser neutra');
  });

  it('P11.4 — Empates separados (1º, 2º, 3º, 1°), equivalentes 1º/1° sem alterar texto e consistência entre páginas em 9:16 e 4:5', () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
    };

    for (const fmt of ['story-9-16', 'feed-4-5'] as const) {
      // 1º (curto) na Pág 1, depois 2º, 3º, 4º, 5º e 1° (longo) na Pág 2
      const bundle = buildQuickCreateStories(
        {
          layoutId: 'ranking-semanal',
          rankingCategory: 'frequencia',
          rankingStyle: 'podio',
          rankingFormat: fmt,
          headline: 'EMPATES SEPARADOS',
          subtext: 'Semana 52',
          rankingRows: [
            { position: '1º', names: 'Ana', value: '6 treinos' },
            { position: '2º', names: 'Bruno', value: '5 treinos' },
            { position: '3º', names: 'Carla', value: '4 treinos' },
            { position: '4º', names: 'Diego', value: '3 treinos' },
            { position: '5º', names: 'Eduarda', value: '2 treinos' },
            { position: '1°', names: 'Mariana Oliveira Santos da Silva Pereira da Costa', value: '6 treinos (noite)' },
          ],
          accentColor: '#F59E0B',
          textColor: '#FFFFFF',
          fontFamily: 'Plus Jakarta Sans',
          textStyle: 'clean',
          includeBrandLogo: false,
        },
        brand
      );

      // Não deve usar pódio de 3 colunas na Pág 1 (todas as linhas devem usar cartões horizontais "Linha Ranking N")
      const allShapes = bundle.stories.flatMap((s) => s.layers.filter((l) => l.type === 'shape'));
      assert.equal(allShapes.some((s) => s.name.startsWith('Pódio Bloco')), false, `(${fmt}) 1º repetido na lista não deve usar pódio 3 colunas assimétrico`);

      const cardFirst = allShapes.find((s) => s.name === 'Linha Ranking 1');
      const cardTiedSeparated = allShapes.find((s) => s.name === 'Linha Ranking 6');
      assert.ok(cardFirst?.type === 'shape' && cardTiedSeparated?.type === 'shape');
      assert.equal(cardFirst.strokeColor, '#FACC15');
      assert.equal(cardTiedSeparated.strokeColor, '#FACC15', `(${fmt}) 1° separado deve receber o mesmo destaque Ouro que 1º`);
      assert.equal(cardFirst.h, cardTiedSeparated.h, `(${fmt}) 1º curto e 1° longo em páginas distintas devem ter a mesma altura`);

      // Textos digitados ("1º" e "1°") devem permanecer intactos
      const posLayers = bundle.stories.flatMap((s) =>
        s.layers.filter((l) => l.type === 'sticker' && l.name.startsWith('Posição'))
      );
      assert.equal((posLayers.find((l) => l.name === 'Posição 1') as any)?.text, '1º');
      assert.equal((posLayers.find((l) => l.name === 'Posição 6') as any)?.text, '1°');
    }
  });

  it('P12.1 — Criador de Comparativos de Evolução: 4 composições em 9:16 e 4:5, enquadramento/filtro independentes, omissão de vazios e zero dados inventados', () => {
    const brandWithLogo = makeBrand('logo_ph_evolucao');
    const brandNoLogo = makeBrand(undefined);
    const compositions = ['divisoria', 'lado-a-lado', 'empilhado', 'capa-carrossel'] as const;
    const formats = ['story-9-16', 'feed-4-5'] as const;

    for (const fmt of formats) {
      const specH = fmt === 'feed-4-5' ? 1350 : 1920;
      for (const comp of compositions) {
        const bundle = buildQuickCreateStories(
          {
            layoutId: 'antes-depois',
            photoAssetId: 'img_antes_real',
            afterPhotoAssetId: 'img_depois_real',
            beforeAfterComposition: comp,
            beforeAfterFormat: fmt,
            beforeLabel: 'INÍCIO',
            afterLabel: 'ATUAL',
            beforeAfterPeriod: 'Ciclo informado',
            beforeAfterSplitPercent: 38,
            beforeAfterOrientation: 'horizontal',
            beforeFraming: {
              fitMode: 'contain',
              letterboxMode: 'solid',
              letterboxColor: '#111827',
              cropZoom: 1.4,
              cropX: -18,
              cropY: 12,
              filterPreset: 'gym-natural',
              filterIntensity: 65,
            },
            afterFraming: {
              fitMode: 'cover',
              cropZoom: 1.15,
              cropX: 10,
              cropY: -8,
              filterPreset: 'original',
              filterIntensity: 80,
            },
            headline: 'EVOLUÇÃO',
            subtext: 'Registro manual de acompanhamento.',
            accentColor: '#14B8A6',
            textColor: '#FFFFFF',
            fontFamily: 'Plus Jakarta Sans',
            textStyle: 'clean',
            includeBrandLogo: true,
          },
          brandWithLogo
        );

        assert.equal(bundle.format, fmt);
        assert.equal(bundle.stories.length, 1);
        const story = bundle.stories[0];

        // Logo do Kit de Marca presente
        assert.ok(story.layers.some((l) => l.type === 'image' && l.assetId === 'logo_ph_evolucao'));

        // Todas as camadas cabem dentro do formato escolhido
        for (const layer of story.layers) {
          assert.ok(layer.y + layer.h / 2 <= specH + 5, `Camada ${layer.name} ultrapassou altura de ${fmt}`);
        }

        if (comp === 'divisoria') {
          const ba = story.layers.find((l) => l.type === 'before-after');
          assert.ok(ba && ba.type === 'before-after');
          assert.equal(ba.splitPercent, 38);
          assert.equal(ba.orientation, 'horizontal');
          assert.equal(ba.beforeFitMode, 'contain');
          assert.equal(ba.afterFitMode, 'cover');
          assert.equal(ba.beforeGrading?.filterPreset, 'gym-natural');
          assert.equal(ba.afterGrading, undefined, 'Foto Depois sem filtro não deve receber grading');
        } else {
          const imgAntes = story.layers.find((l) => l.type === 'image' && l.name === 'Foto Antes');
          const imgDepois = story.layers.find((l) => l.type === 'image' && l.name === 'Foto Depois');
          assert.ok(imgAntes && imgAntes.type === 'image');
          assert.ok(imgDepois && imgDepois.type === 'image');
          assert.equal(imgAntes.fitMode, 'contain');
          assert.equal(imgAntes.cropZoom, 1.4);
          assert.equal(imgAntes.grading?.filterPreset, 'gym-natural');
          assert.equal(imgDepois.fitMode, 'cover');
          assert.equal(imgDepois.cropZoom, 1.15);
          assert.equal(imgDepois.grading, undefined);
        }
      }
    }

    // Campos opcionais vazios devem ser omitidos e sem logo/placeholder quando desativados
    const emptyBundle = buildQuickCreateStories(
      {
        layoutId: 'antes-depois',
        photoAssetId: 'img_a',
        afterPhotoAssetId: '',
        beforeAfterComposition: 'lado-a-lado',
        beforeAfterFormat: 'story-9-16',
        beforeLabel: '',
        afterLabel: '',
        beforeAfterPeriod: '',
        headline: '',
        subtext: '',
        accentColor: '#14B8A6',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: false,
        includeBrandLogoPlaceholder: false,
      },
      brandNoLogo
    );
    const emptyLayers = emptyBundle.stories[0].layers;
    assert.equal(emptyLayers.some((l) => l.name === 'Título Antes & Depois'), false);
    assert.equal(emptyLayers.some((l) => l.name === 'Período da Evolução'), false);
    assert.equal(emptyLayers.some((l) => l.name === 'Card Observação'), false);
    assert.equal(emptyLayers.some((l) => l.name === 'Observação do Período'), false);
    assert.equal(emptyLayers.some((l) => l.name.startsWith('Rótulo ')), false);
    assert.equal(emptyLayers.some((l) => l.name === 'Texto Espaço do Logo'), false);
    // Foto Depois ausente gera aviso claro na arte sem inventar foto externa
    assert.ok(
      emptyLayers.some((l) => l.type === 'sticker' && l.text.includes('SELECIONE FOTO DEPOIS'))
    );
  });

  it('P12.2 — Comparativo Antes & Depois com beforeGrading/afterGrading e legado sem grading preservam integridade no backup e restauração', () => {
    const assetA = {
      id: 'ba_asset_a',
      name: 'antes.png',
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      width: 100,
      height: 100,
      createdAt: Date.now(),
    };
    const assetB = {
      id: 'ba_asset_b',
      name: 'depois.png',
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      width: 100,
      height: 100,
      createdAt: Date.now(),
    };

    const modernStory = buildQuickCreateStory(
      {
        layoutId: 'antes-depois',
        photoAssetId: assetA.id,
        afterPhotoAssetId: assetB.id,
        beforeAfterComposition: 'divisoria',
        beforeFraming: { fitMode: 'contain', filterPreset: 'gym-pele', filterIntensity: 70 },
        afterFraming: { fitMode: 'cover', filterPreset: 'original' },
        headline: 'COMPARATIVO',
        subtext: 'Observação salva',
        accentColor: '#14B8A6',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: false,
      },
      makeBrand(undefined)
    );
    const legacyStory = createDefaultStory('Legado BA');
    legacyStory.layers = [
      {
        id: 'ba_legacy_1',
        type: 'before-after',
        name: 'Comparativo Legado',
        beforeAssetId: assetA.id,
        afterAssetId: assetB.id,
        splitPercent: 50,
        orientation: 'vertical',
        beforeLabel: 'ANTES',
        afterLabel: 'DEPOIS',
        radius: 28,
        dividerColor: '#14B8A6',
        x: 540,
        y: 960,
        w: 900,
        h: 900,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'soft',
        shadowBlur: 18,
        visible: true,
        locked: false,
      },
    ];

    const project = {
      id: 'proj_evolucao_1',
      name: 'Projeto Evolução',
      stories: [modernStory, legacyStory],
      currentStoryId: modernStory.id,
      canvasFormat: 'story-9-16' as const,
      audio: null,
      captionData: { caption: '', hashtags: '' },
      brand: makeBrand(undefined),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    const payload = buildSingleProjectExportPayload(project, {
      [assetA.id]: assetA.dataUrl,
      [assetB.id]: assetB.dataUrl,
    });
    const validated = validateBackupJson(JSON.stringify(payload), { expectedKind: 'single-project' });
    assert.equal(validated.valid, true, validated.errors.join('; '));
    assert.ok(validated.normalized);

    const plan = planMergedRestore(validated.normalized, {
      projects: [],
      stickers: [],
      templates: [],
      knownAssets: new Map(),
    });
    assert.equal(plan.restoredProjects.length, 1);

    const restored = plan.restoredProjects[0];
    const restoredBa = restored.stories[0].layers.find((l) => l.type === 'before-after');
    assert.ok(restoredBa && restoredBa.type === 'before-after');
    assert.equal(restoredBa.beforeGrading?.filterPreset, 'gym-pele');
    assert.equal(restoredBa.beforeGrading?.filterIntensity, 70);
    assert.equal(restoredBa.afterGrading, undefined);

    const restoredLegacyBa = restored.stories[1].layers.find((l) => l.type === 'before-after');
    assert.ok(restoredLegacyBa && restoredLegacyBa.type === 'before-after');
    assert.equal(restoredLegacyBa.beforeGrading, undefined);
    assert.equal(restoredLegacyBa.afterGrading, undefined);
  });

  it('P12.3 — persistNewQuickProject: trata falhas simuladas em cada etapa (projeto anterior, novo projeto e workspace com rollback) e permite nova tentativa com sucesso', async () => {
    const story = createDefaultStory('Novo Comparativo');
    const prevProject: ProjectRecord = {
      id: 'proj_anterior_916',
      name: 'Projeto Anterior',
      canvasFormat: 'story-9-16',
      audio: null,
      captionData: { caption: '', hashtags: '' },
      stories: [createDefaultStory('Página Anterior')],
      currentStoryId: 'prev_story',
      brand: makeBrand(undefined),
      createdAt: 1000,
      updatedAt: 1000,
    };

    const input = {
      stories: [story],
      format: 'feed-4-5' as const,
      formatShortLabel: '4:5',
      brand: makeBrand(undefined),
      defaultCaption: { caption: '', hashtags: '' },
    };

    // 1. Falha ao salvar projeto anterior -> aborta sem chamar saveProject/saveWorkspace
    let savedProjCalls = 0;
    let savedWsCalls = 0;
    const failFlush = await persistNewQuickProject(input, {
      flushPrevious: async () => ({ ok: false, updatedProjects: [prevProject], error: 'Cota excedida no projeto anterior' }),
      saveProject: async () => { savedProjCalls++; return { ok: true }; },
      saveWorkspace: async () => { savedWsCalls++; return { ok: true }; },
      deleteProject: async () => {},
    });
    assert.equal(failFlush.ok, false);
    assert.match(failFlush.error || '', /Cota excedida/);
    assert.equal(savedProjCalls, 0);
    assert.equal(savedWsCalls, 0);

    // 2. Falha ao gravar novo projeto -> aborta sem chamar saveWorkspace
    savedWsCalls = 0;
    const failSaveProj = await persistNewQuickProject(input, {
      flushPrevious: async () => ({ ok: true, updatedProjects: [prevProject] }),
      saveProject: async () => ({ ok: false, error: 'Falha ao gravar novo projeto' }),
      saveWorkspace: async () => { savedWsCalls++; return { ok: true }; },
      deleteProject: async () => {},
    });
    assert.equal(failSaveProj.ok, false);
    assert.match(failSaveProj.error || '', /Falha ao gravar novo projeto/);
    assert.equal(savedWsCalls, 0);

    // 3. Falha ao gravar workspace -> executa rollback apagando projeto órfão criado
    const deletedIds: string[] = [];
    const savedIds: string[] = [];
    const failWs = await persistNewQuickProject(input, {
      flushPrevious: async () => ({ ok: true, updatedProjects: [prevProject] }),
      saveProject: async (p) => { savedIds.push(p.id); return { ok: true }; },
      saveWorkspace: async () => ({ ok: false, error: 'Falha ao gravar workspace' }),
      deleteProject: async (id) => { deletedIds.push(id); },
      now: () => 2000,
    });
    assert.equal(failWs.ok, false);
    assert.match(failWs.error || '', /Falha ao gravar workspace/);
    assert.equal(savedIds.length, 1);
    assert.deepEqual(deletedIds, savedIds, 'Projeto órfão deve ser removido em rollback quando saveWorkspace falhar');

    // 4. Nova tentativa após falha -> sucesso completo preservando projeto anterior
    const retryOk = await persistNewQuickProject(input, {
      flushPrevious: async () => ({ ok: true, updatedProjects: [prevProject] }),
      saveProject: async () => ({ ok: true }),
      saveWorkspace: async () => ({ ok: true }),
      deleteProject: async () => {},
      now: () => 3000,
    });
    assert.equal(retryOk.ok, true);
    assert.ok(retryOk.newProject);
    assert.equal(retryOk.newProject.canvasFormat, 'feed-4-5');
    assert.equal(retryOk.updatedProjects?.length, 2);
    assert.ok(retryOk.updatedProjects?.some((p) => p.id === prevProject.id && p.canvasFormat === 'story-9-16'));
  });

  it('P12.4 — Falha dupla (saveWorkspace falha e deleteProject falha/retorna erro): informa projeto incompleto e reaproveita ID no retry sem duplicar', async () => {
    const story = createDefaultStory('Comparativo Falha Dupla');
    const prevProject: ProjectRecord = {
      id: 'proj_anterior_dupla',
      name: 'Projeto Anterior',
      canvasFormat: 'story-9-16',
      audio: null,
      captionData: { caption: '', hashtags: '' },
      stories: [createDefaultStory('Página 1')],
      currentStoryId: 'p1',
      brand: makeBrand(undefined),
      createdAt: 1000,
      updatedAt: 1000,
    };
    const input = {
      stories: [story],
      format: 'feed-4-5' as const,
      formatShortLabel: '4:5',
      brand: makeBrand(undefined),
      defaultCaption: { caption: '', hashtags: '' },
    };

    // Caso A: saveWorkspace falha e deleteProject retorna { ok: false }
    const savedProjectsMap = new Map<string, ProjectRecord>([[prevProject.id, prevProject]]);
    const doubleFailReturn = await persistNewQuickProject(input, {
      flushPrevious: async () => ({ ok: true, updatedProjects: Array.from(savedProjectsMap.values()) }),
      saveProject: async (p) => { savedProjectsMap.set(p.id, p); return { ok: true }; },
      saveWorkspace: async () => ({ ok: false, error: 'Erro ao gravar workspace' }),
      deleteProject: async () => ({ ok: false, error: 'Erro ao apagar rascunho' }),
      now: () => 5000,
    });
    assert.equal(doubleFailReturn.ok, false);
    assert.equal(doubleFailReturn.rollbackFailed, true);
    assert.ok(doubleFailReturn.orphanProjectId);
    assert.match(doubleFailReturn.error || '', /reversão falhou/i);
    assert.match(doubleFailReturn.error || '', /sem duplicar/i);
    assert.equal(savedProjectsMap.size, 2);

    // Caso B: saveWorkspace falha e deleteProject lança exceção
    const doubleFailThrow = await persistNewQuickProject(input, {
      flushPrevious: async () => ({ ok: true, updatedProjects: [prevProject] }),
      saveProject: async () => ({ ok: true }),
      saveWorkspace: async () => ({ ok: false, error: 'Erro workspace' }),
      deleteProject: async () => { throw new Error('Exceção no deleteProject'); },
      now: () => 6000,
    });
    assert.equal(doubleFailThrow.ok, false);
    assert.equal(doubleFailThrow.rollbackFailed, true);
    assert.ok(doubleFailThrow.orphanProjectId);
    assert.match(doubleFailThrow.error || '', /Exceção no deleteProject/);

    // Retry usando reuseProjectId reaproveita exatamente o mesmo ID e não duplica
    const retryAfterDoubleFail = await persistNewQuickProject(
      { ...input, reuseProjectId: doubleFailReturn.orphanProjectId },
      {
        flushPrevious: async () => ({ ok: true, updatedProjects: Array.from(savedProjectsMap.values()) }),
        saveProject: async (p) => { savedProjectsMap.set(p.id, p); return { ok: true }; },
        saveWorkspace: async () => ({ ok: true }),
        deleteProject: async () => ({ ok: true }),
        now: () => 7000,
      }
    );
    assert.equal(retryAfterDoubleFail.ok, true);
    assert.equal(retryAfterDoubleFail.newProject?.id, doubleFailReturn.orphanProjectId);
    assert.equal(savedProjectsMap.size, 2, 'Retry após falha dupla não deve criar projeto duplicado');
    assert.equal(retryAfterDoubleFail.updatedProjects?.length, 2, 'Lista final de projetos não deve conter duplicata do ID reaproveitado');
  });

  it('P13.1 — Exportação Organizada: nomes seguros com acentos, seleção parcial em ordem e ZIP numerado real', async () => {
    assert.equal(sanitizeExportFilename('Evolução PH · Treino & Ação!!'), 'evolucao-ph-treino-acao');
    assert.equal(sanitizeExportFilename('   '), 'arte-ph');

    assert.equal(buildOrganizedExportFileName(0, 'Avaliação Física #1', 1), 'avaliacao-fisica-1.png');
    assert.equal(
      buildOrganizedExportFileName(0, 'Avaliação Física #1', 3),
      '01_avaliacao-fisica-1.png'
    );
    assert.equal(
      buildOrganizedExportFileName(1, 'Avaliação Física #1', 3),
      '02_avaliacao-fisica-1.png'
    );

    const s1 = createDefaultStory('Capa');
    const s2 = createDefaultStory('Meio');
    const s3 = createDefaultStory('Fim');
    const all = [s1, s2, s3];

    assert.deepEqual(
      resolveSelectedStoriesForExport(all, 'current', s2.id, []).map((s) => s.id),
      [s2.id]
    );
    // Seleção passada fora de ordem [s3, s1] deve preservar a ordem original do projeto [s1, s3] e excluir s2
    assert.deepEqual(
      resolveSelectedStoriesForExport(all, 'selected', s1.id, [s3.id, s1.id]).map((s) => s.id),
      [s1.id, s3.id]
    );
    assert.deepEqual(
      resolveSelectedStoriesForExport(all, 'all', s1.id, []).map((s) => s.id),
      [s1.id, s2.id, s3.id]
    );

    // ZIP com entradas numeradas e verificação real de conteúdo
    const emptyZip = await buildOrganizedZipBlob([]);
    assert.equal(emptyZip.ok, false);

    const zipRes = await buildOrganizedZipBlob([
      {
        fileName: buildOrganizedExportFileName(0, 'Carrossel Evolução', 2),
        blob: new Blob(['png-1'], { type: 'image/png' }),
      },
      {
        fileName: buildOrganizedExportFileName(1, 'Carrossel Evolução', 2),
        blob: new Blob(['png-2'], { type: 'image/png' }),
      },
    ]);
    assert.equal(zipRes.ok, true);
    assert.ok(zipRes.blob);

    const loaded = await JSZip.loadAsync(await zipRes.blob.arrayBuffer());
    const names = Object.keys(loaded.files).sort();
    assert.deepEqual(names, ['01_carrossel-evolucao.png', '02_carrossel-evolucao.png']);
  });

  it('P13.2 — Compartilhamento nativo seguro: trata ausência de suporte, cancelamento (AbortError) e sucesso sem falso positivo', async () => {
    const prevNav = globalThis.navigator;
    const file = new File([new Uint8Array([1, 2, 3])], 'teste.png', { type: 'image/png' });

    try {
      // Sem navigator.share -> unsupported
      Object.defineProperty(globalThis, 'navigator', {
        value: {},
        configurable: true,
      });
      const unsup = await shareImageFileSafely(file, 'Teste');
      assert.equal(unsup.status, 'unsupported');

      // Usuário cancela (AbortError) -> cancelled
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          canShare: () => true,
          share: async () => {
            const err = new Error('User cancelled');
            err.name = 'AbortError';
            throw err;
          },
        },
        configurable: true,
      });
      const cancelled = await shareImageFileSafely(file, 'Teste');
      assert.equal(cancelled.status, 'cancelled');

      // Sucesso -> shared
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          canShare: () => true,
          share: async () => {},
        },
        configurable: true,
      });
      const ok = await shareImageFileSafely(file, 'Teste');
      assert.equal(ok.status, 'shared');
    } finally {
      Object.defineProperty(globalThis, 'navigator', {
        value: prevNav,
        configurable: true,
      });
    }
  });

  it('P13.3 — Adaptação 9:16 ↔ 4:5 preserva leitura sem sobreposição entre título curto/longo, subtítulo/período e cartões; rejeição assíncrona no share não gera falso sucesso', async () => {
    const brand = makeBrand(undefined);
    for (const title of ['RANKING DE FREQUÊNCIA', 'RANKING DE FREQUÊNCIA DA SEMANA ESPECIAL PH PERSONAL']) {
      for (const [fromFmt, toFmt] of [
        ['story-9-16', 'feed-4-5'],
        ['feed-4-5', 'story-9-16'],
      ] as const) {
        const bundle = buildQuickCreateStories(
          {
            layoutId: 'ranking-semanal',
            rankingFormat: fromFmt,
            rankingStyle: 'lista',
            headline: title,
            subtext: 'Informe a semana ou período',
            accentColor: '#845EF7',
            textColor: '#FFFFFF',
            fontFamily: 'Plus Jakarta Sans',
            textStyle: 'clean',
            includeBrandLogo: false,
            includeBrandLogoPlaceholder: true,
          },
          brand
        );

        const adapted = adaptStoryToFormat(bundle.stories[0], fromFmt, toFmt);
        const titleLayer = adapted.layers.find((l) => l.name === 'Título Ranking');
        const periodLayer = adapted.layers.find((l) => l.name === 'Período do Ranking');
        const firstCard = adapted.layers.find((l) => l.name === 'Linha Ranking 1');

        assert.ok(titleLayer && titleLayer.type === 'sticker');
        assert.ok(periodLayer && periodLayer.type === 'sticker');
        assert.ok(firstCard && firstCard.type === 'shape');

        const titleHalfH = (titleLayer.h * (titleLayer.scale ?? 100)) / 200;
        const periodHalfH = (periodLayer.h * (periodLayer.scale ?? 100)) / 200;
        assert.ok(
          periodLayer.y - periodHalfH >= titleLayer.y + titleHalfH - 4,
          `(${fromFmt}→${toFmt}, "${title}") Subtítulo não deve sobrepor Título`
        );
        assert.ok(
          firstCard.y - firstCard.h / 2 >= periodLayer.y + periodHalfH,
          `(${fromFmt}→${toFmt}, "${title}") Primeiro cartão não deve sobrepor Subtítulo`
        );
      }
    }

    // Rejeição assíncrona do navegador (ex: NotAllowedError após await toBlob) deve retornar error e nunca shared
    const prevNav = globalThis.navigator;
    try {
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          canShare: () => true,
          share: async () => {
            const err = new Error('NotAllowedError: user activation expired');
            err.name = 'NotAllowedError';
            throw err;
          },
        },
        configurable: true,
      });
      const file = new File([new Uint8Array([1, 2, 3])], 'arte.png', { type: 'image/png' });
      const rejected = await shareImageFileSafely(file, 'Arte');
      assert.equal(rejected.status, 'error');
      assert.match(rejected.error, /NotAllowedError/);
    } finally {
      Object.defineProperty(globalThis, 'navigator', {
        value: prevNav,
        configurable: true,
      });
    }
  });

  it('P13.4 — Regressão direcionada adaptStoryToFormat (9:16 → 4:5 e 1:1): colunas independentes, sobreposições intencionais, Antes/Depois, Ranking e Carrossel sem mutar original', () => {
    const brand = makeBrand(undefined);

    // 1. Texto e foto em colunas diferentes + textos intencionalmente sobrepostos
    const multiCol = createDefaultStory('MultiColuna');
    const origSnapshot = JSON.stringify(multiCol);
    multiCol.layers.push(
      {
        id: 'txt_left_1',
        type: 'sticker',
        name: 'Título Coluna Esquerda',
        text: 'TREINO A\nSUPERIORES',
        x: 280,
        y: 300,
        w: 420,
        h: 140,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 54,
        fontWeight: 800,
        align: 'center',
        letterSpacing: 0,
        lineHeight: 1.18,
        color: '#FFFFFF',
        color2: '#845EF7',
        effect: 'clean',
        curveRadius: 0,
        maxWidth: 400,
        outlineColor: '#000',
        outlineWidth: 0,
      },
      {
        id: 'txt_left_2',
        type: 'sticker',
        name: 'Subtítulo Coluna Esquerda',
        text: '4 séries controladas',
        x: 280,
        y: 430,
        w: 420,
        h: 50,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 28,
        fontWeight: 600,
        align: 'center',
        letterSpacing: 0,
        lineHeight: 1.2,
        color: '#A78BFA',
        color2: '#845EF7',
        effect: 'clean',
        curveRadius: 0,
        maxWidth: 400,
        outlineColor: '#000',
        outlineWidth: 0,
      },
      {
        id: 'img_right_col',
        type: 'image',
        name: 'Foto Coluna Direita',
        assetId: 'demo_col_right',
        x: 790,
        y: 800,
        w: 380,
        h: 500,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        shape: 'none',
        radius: 20,
      },
      {
        id: 'txt_intent_overlap',
        type: 'sticker',
        name: 'Selo Intencionalmente Sobreposto',
        text: 'DESTAQUE',
        x: 790,
        y: 780,
        w: 220,
        h: 48,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        fontFamily: 'Montserrat',
        fontSize: 24,
        fontWeight: 800,
        align: 'center',
        letterSpacing: 0,
        lineHeight: 1.1,
        color: '#FFFFFF',
        color2: '#F59E0B',
        effect: 'pill',
        curveRadius: 0,
        maxWidth: 200,
        outlineColor: '#000',
        outlineWidth: 0,
      }
    );

    const beforeMutCheck = JSON.stringify(multiCol);
    for (const toFmt of ['feed-4-5', 'post-1-1'] as const) {
      const targetSpecH = toFmt === 'feed-4-5' ? 1350 : 1080;
      const adapted = adaptStoryToFormat(multiCol, 'story-9-16', toFmt);
      const rightImg = adapted.layers.find((l) => l.id === 'img_right_col');
      const overlapBadge = adapted.layers.find((l) => l.id === 'txt_intent_overlap');
      assert.ok(rightImg && overlapBadge);
      // Foto da coluna direita mantém mapeamento proporcional sem ser empurrada por texto da coluna esquerda
      assert.equal(rightImg.y, Math.round(800 * (targetSpecH / 1920)));
      // Selo sobreposto permanece dentro dos limites do canvas
      assert.ok(overlapBadge.y + overlapBadge.h / 2 <= targetSpecH);
    }
    assert.equal(JSON.stringify(multiCol), beforeMutCheck, 'Projeto original não deve ser mutado');
    assert.notEqual(origSnapshot, beforeMutCheck);

    // 2. Comparativo Antes e Depois (9:16 -> 4:5 e 1:1)
    const baStory = buildQuickCreateStories(
      {
        layoutId: 'antes-depois',
        photoAssetId: 'img_a',
        afterPhotoAssetId: 'img_b',
        beforeAfterComposition: 'lado-a-lado',
        beforeAfterFormat: 'story-9-16',
        headline: 'EVOLUÇÃO',
        subtext: 'Registro manual',
        accentColor: '#14B8A6',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: false,
      },
      brand
    ).stories[0];

    for (const toFmt of ['feed-4-5', 'post-1-1'] as const) {
      const targetH = toFmt === 'feed-4-5' ? 1350 : 1080;
      const adaptedBa = adaptStoryToFormat(baStory, 'story-9-16', toFmt);
      const fAntes = adaptedBa.layers.find((l) => l.name === 'Foto Antes');
      const fDepois = adaptedBa.layers.find((l) => l.name === 'Foto Depois');
      assert.ok(fAntes && fDepois);
      assert.equal(fAntes.y, fDepois.y, `(${toFmt}) Fotos lado a lado devem permanecer alinhadas`);
      assert.ok(fAntes.y + (fAntes.h * (fAntes.scale ?? 100)) / 200 <= targetH);
    }

    // 3. Sequência Carrossel PH (5 slides, 9:16 -> 4:5 e 1:1)
    const seq = buildSequencePack(
      'ph-seq-consultoria',
      [
        { assetId: 'demo_1', name: 'D1', dataUrl: 'data:image/png;base64,QQ==' },
        { assetId: 'demo_2', name: 'D2', dataUrl: 'data:image/png;base64,Qg==' },
      ],
      brand
    );
    assert.equal(seq.stories.length, 5);
    for (const toFmt of ['feed-4-5', 'post-1-1'] as const) {
      const targetH = toFmt === 'feed-4-5' ? 1350 : 1080;
      for (const slide of seq.stories) {
        const adaptedSlide = adaptStoryToFormat(slide, seq.format, toFmt);
        for (const l of adaptedSlide.layers) {
          assert.ok(
            l.y + ((l.h || 0) * ((l.scale ?? 100) / 100)) / 2 <= targetH + 4,
            `(${toFmt}) Camada ${l.name} no carrossel não deve ser cortada fora do canvas`
          );
        }
      }
    }
  });

  it('P14.1 — Reutilizar projeto: cópia completa ou de páginas escolhidas em ordem, independência total, preservação de foto/enquadramento/filtro/logo e retry sem duplicar', () => {
    const baseImgStory = buildTemplateStory(
      'ph-treino-dia',
      createDefaultStory('Capa'),
      [{ assetId: 'asset_treino_1', name: 'Treino', dataUrl: 'data:image/png;base64,QQ==' }],
      {
        handle: '@phpersonalmg',
        colors: ['#845EF7', '#10B981', '#F59E0B', '#FFFFFF', '#0F172A'],
        primaryFont: 'Oswald',
        secondaryFont: 'Plus Jakarta Sans',
        logoAssetId: 'logo_ph_oficial',
        logoName: 'LogoPH.png',
      },
      { includeBrandLogo: true }
    );
    baseImgStory.id = 'st_1';
    const imgIdx = baseImgStory.layers.findIndex((l) => l.type === 'image');
    assert.ok(imgIdx >= 0);
    const imgLayer = baseImgStory.layers[imgIdx];
    if (imgLayer.type === 'image') {
      imgLayer.assetId = 'asset_treino_1';
      imgLayer.cropX = 0.25;
      imgLayer.cropY = -0.15;
      imgLayer.cropZoom = 1.4;
      imgLayer.grading = {
        brightness: 10,
        contrast: 12,
        saturation: 5,
        filterPreset: 'treino-premium',
        filterIntensity: 80,
      };
    }

    const st2 = createDefaultStory('Ranking');
    st2.id = 'st_2';
    const st3 = createDefaultStory('Encerramento');
    st3.id = 'st_3';

    const original: ProjectRecord = {
      id: 'proj_orig_ph',
      name: 'Semana 10 - PH',
      canvasFormat: 'feed-4-5',
      createdAt: 1000,
      updatedAt: 2000,
      brand: {
        handle: '@phpersonalmg',
        colors: ['#845EF7', '#10B981', '#F59E0B', '#FFFFFF', '#0F172A'],
        primaryFont: 'Oswald',
        secondaryFont: 'Plus Jakarta Sans',
        logoAssetId: 'logo_ph_oficial',
        logoName: 'LogoPH.png',
      },
      stories: [baseImgStory, st2, st3],
      currentStoryId: 'st_1',
    };

    // 1. Cópia de páginas selecionadas (st_1 e st_3) mantendo ordem
    const partialCopy = buildReusedProjectRecord(
      original,
      {
        name: 'Semana 11 - Parcial',
        selectedStoryIds: ['st_3', 'st_1'], // ordem no original é st_1 depois st_3
        prepMode: 'keep',
        cleanFields: [],
      },
      5000
    );

    assert.notEqual(partialCopy.id, original.id);
    assert.equal(partialCopy.name, 'Semana 11 - Parcial');
    assert.equal(partialCopy.canvasFormat, 'feed-4-5');
    assert.equal(partialCopy.brand?.logoAssetId, 'logo_ph_oficial');
    assert.equal(partialCopy.stories.length, 2);
    assert.equal(partialCopy.stories[0].name, 'Capa');
    assert.equal(partialCopy.stories[1].name, 'Encerramento');
    assert.notEqual(partialCopy.stories[0].id, 'st_1');

    // Preserva foto, enquadramento e filtro individual
    const copiedImg = partialCopy.stories[0].layers[imgIdx];
    assert.equal(copiedImg.type, 'image');
    if (copiedImg.type === 'image') {
      assert.equal(copiedImg.assetId, 'asset_treino_1');
      assert.equal(copiedImg.cropX, 0.25);
      assert.equal(copiedImg.cropY, -0.15);
      assert.equal(copiedImg.cropZoom, 1.4);
      assert.equal(copiedImg.grading?.filterPreset, 'treino-premium');
    }

    // 2. Independência: editar e excluir na cópia não altera o original
    const origCount = original.stories[0].layers.length;
    partialCopy.stories[0].layers.pop();
    assert.equal(original.stories[0].layers.length, origCount);

    // 3. Retry com existingCopyId reaproveita o mesmo ID sem duplicar
    const retryCopy = buildReusedProjectRecord(
      original,
      {
        name: 'Semana 11 - Parcial',
        selectedStoryIds: ['st_1', 'st_3'],
        prepMode: 'keep',
        cleanFields: [],
        existingCopyId: partialCopy.id,
      },
      6000
    );
    assert.equal(retryCopy.id, partialCopy.id);
  });

  it('P14.2 — Preparar nova semana: identifica e limpa apenas campos seguros escolhidos, preservando textos personalizados, posições e backup/restauração', () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#10B981', '#F59E0B', '#FFFFFF', '#0F172A'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
    };
    const rankingStories = buildQuickCreateStories(
      {
        layoutId: 'ranking-semanal',
        rankingFormat: 'story-9-16',
        rankingStyle: 'podio',
        headline: 'Ranking de Frequência',
        subtext: '10 a 16 de Março',
        rankingNotes: 'Critério semanal de frequência',
        accentColor: '#845EF7',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: false,
        rankingRows: [
          { position: '1º', names: 'Aluno Exemplo', value: '6 treinos' },
          { position: '2º', names: 'Outro Aluno', value: '5 treinos' },
        ],
      },
      brand
    ).stories;
    const story = rankingStories[0];

    const inspection = inspectReusableProjectFields([story]);
    assert.equal(inspection.cleanableFields.find((f) => f.key === 'period')?.matchedCount, 1);
    assert.equal(inspection.cleanableFields.find((f) => f.key === 'ranking_entries')?.matchedCount, 4);
    assert.equal(inspection.cleanableFields.find((f) => f.key === 'observations')?.matchedCount, 1);
    assert.ok(inspection.preservedTextCount >= 3, 'Título, Posições e Perfil não devem ser limpos');

    const proj: ProjectRecord = {
      id: 'proj_w1',
      name: 'Ranking Semana 1',
      canvasFormat: 'story-9-16',
      brand,
      stories: [story],
      currentStoryId: story.id,
      createdAt: 1000,
      updatedAt: 1000,
    };

    // Limpa apenas period e ranking_entries; mantém observations e título/posições
    const cleanedCopy = buildReusedProjectRecord(proj, {
      name: 'Ranking Semana 2',
      selectedStoryIds: [story.id],
      prepMode: 'clean-selected',
      cleanFields: ['period', 'ranking_entries'],
    });

    const getLayerText = (s: StoryDoc, name: string) =>
      (s.layers.find((l) => l.name === name) as { text?: string } | undefined)?.text;

    assert.equal(getLayerText(cleanedCopy.stories[0], 'Período do Ranking'), 'Informe o período');
    assert.equal(getLayerText(cleanedCopy.stories[0], 'Posição 1'), '1º');
    assert.equal(getLayerText(cleanedCopy.stories[0], 'Nomes 1'), 'Informe o nome');
    assert.equal(getLayerText(cleanedCopy.stories[0], 'Valor 1'), 'Informe o valor');
    assert.equal(getLayerText(cleanedCopy.stories[0], 'Observações'), 'Critério semanal de frequência');
    assert.equal(getLayerText(cleanedCopy.stories[0], 'Título Ranking'), 'Ranking de Frequência');

    // Original intacto
    assert.equal(getLayerText(proj.stories[0], 'Período do Ranking'), '10 a 16 de Março');
    assert.equal(getLayerText(proj.stories[0], 'Nomes 1'), 'Aluno Exemplo');

    // Compatibilidade com backup e restauração
    const payload = buildFullBackupExportPayload([proj, cleanedCopy], [], [], proj.brand, {});
    const validation = validateBackupJson(JSON.stringify(payload), { expectedKind: 'full-backup' });
    assert.equal(validation.valid, true);
    assert.equal(validation.normalized?.projects.length, 2);
  });

  it('P14.3 — persistReusedProject: falhas em flush/saveCopy/saveWorkspace (+ reversão), retry sem duplicar ou sobrescrever e desmarcação individual de camada personalizada', async () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#10B981', '#F59E0B', '#FFFFFF', '#0F172A'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
    };
    const rankingStories = buildQuickCreateStories(
      {
        layoutId: 'ranking-semanal',
        rankingFormat: 'story-9-16',
        rankingStyle: 'podio',
        headline: 'Ranking de Frequência',
        subtext: '10 a 16 de Março',
        rankingNotes: 'Texto personalizado em camada Observações',
        accentColor: '#845EF7',
        textColor: '#FFFFFF',
        fontFamily: 'Plus Jakarta Sans',
        textStyle: 'clean',
        includeBrandLogo: false,
        rankingRows: [{ position: '1º', names: 'Aluno Exemplo', value: '6 treinos' }],
      },
      brand
    ).stories;

    const srcProj: ProjectRecord = {
      id: 'proj_src_p143',
      name: 'Origem PH',
      canvasFormat: 'story-9-16',
      brand,
      stories: rankingStories,
      currentStoryId: rankingStories[0].id,
      createdAt: 1000,
      updatedAt: 1000,
    };

    const defaultCaption = {
      caption: '',
      hashtags: '',
    };

    // A) Prévia e desmarcação individual: camada com nome "Observações" mas conteúdo personalizado é desmarcada
    const inspection = inspectReusableProjectFields(srcProj.stories);
    const obsMatch = inspection.matchedItems.find((m) => m.key === 'observations');
    const periodMatch = inspection.matchedItems.find((m) => m.key === 'period');
    assert.ok(obsMatch && periodMatch);

    const selectiveClean = buildReusedProjectRecord(srcProj, {
      name: 'Cópia Seletiva',
      selectedStoryIds: [rankingStories[0].id],
      prepMode: 'clean-selected',
      cleanFields: ['period', 'observations'],
      selectedCleanLayerIds: [periodMatch.layerId], // desmarcou obsMatch individualmente!
    });
    const getTxt = (s: StoryDoc, name: string) =>
      (s.layers.find((l) => l.name === name) as { text?: string } | undefined)?.text;
    assert.equal(getTxt(selectiveClean.stories[0], 'Período do Ranking'), 'Informe o período');
    assert.equal(
      getTxt(selectiveClean.stories[0], 'Observações'),
      'Texto personalizado em camada Observações'
    );
    assert.equal(getTxt(srcProj.stories[0], 'Período do Ranking'), '10 a 16 de Março');

    // B) Falha ao salvar projeto atual (flushPrevious) -> aborta antes de salvar cópia ou workspace
    let savedCopyCalled = false;
    let savedWsCalled = false;
    const failFlush = await persistReusedProject(
      srcProj.id,
      {
        name: 'Cópia Abortada',
        selectedStoryIds: [rankingStories[0].id],
        prepMode: 'keep',
        cleanFields: [],
        defaultCaption,
        defaultBrand: brand,
      },
      {
        flushPrevious: async () => ({ ok: false, updatedProjects: [srcProj], error: 'Disco cheio ao salvar atual' }),
        saveProjectCopy: async () => { savedCopyCalled = true; return { ok: true }; },
        saveWorkspace: async () => { savedWsCalled = true; return { ok: true }; },
        deleteProjectCopyIfUnchanged: async () => ({ ok: true }),
      }
    );
    assert.equal(failFlush.ok, false);
    assert.equal(failFlush.stage, 'flush-original');
    assert.equal(savedCopyCalled, false);
    assert.equal(savedWsCalled, false);

    // C) Falha ao salvar a cópia (saveProjectCopy) -> não chama saveWorkspace
    const failCopy = await persistReusedProject(
      srcProj.id,
      {
        name: 'Cópia Falha Gravação',
        selectedStoryIds: [rankingStories[0].id],
        prepMode: 'keep',
        cleanFields: [],
        defaultCaption,
        defaultBrand: brand,
      },
      {
        flushPrevious: async () => ({ ok: true, updatedProjects: [srcProj] }),
        saveProjectCopy: async () => ({ ok: false, error: 'Erro ao gravar cópia' }),
        saveWorkspace: async () => { savedWsCalled = true; return { ok: true }; },
        deleteProjectCopyIfUnchanged: async () => ({ ok: true }),
      }
    );
    assert.equal(failCopy.ok, false);
    assert.equal(failCopy.stage, 'save-copy');
    assert.equal(savedWsCalled, false);

    // D) Falha ao salvar workspace + reversão bem-sucedida
    let deletedId = '';
    const failWsRollbackOk = await persistReusedProject(
      srcProj.id,
      {
        name: 'Cópia Rollback OK',
        selectedStoryIds: [rankingStories[0].id],
        prepMode: 'keep',
        cleanFields: [],
        defaultCaption,
        defaultBrand: brand,
      },
      {
        flushPrevious: async () => ({ ok: true, updatedProjects: [srcProj] }),
        saveProjectCopy: async () => ({ ok: true }),
        saveWorkspace: async () => ({ ok: false, error: 'Falha no workspace' }),
        deleteProjectCopyIfUnchanged: async (id) => { deletedId = id; return { ok: true }; },
      }
    );
    assert.equal(failWsRollbackOk.ok, false);
    assert.equal(failWsRollbackOk.stage, 'save-workspace');
    assert.equal(failWsRollbackOk.copyPersisted, false);
    assert.equal(failWsRollbackOk.rollbackFailed, false);
    assert.ok(deletedId.startsWith('proj_'));
    assert.equal(failWsRollbackOk.updatedProjects?.length, 1);

    // E) Falha dupla (saveWorkspace falha e deleteProject falha) + Retry reaproveitando savedCopyId e attemptToken sem duplicar nem sobrescrever origem
    const storedProjects = new Map<string, ProjectRecord>([[srcProj.id, srcProj]]);
    const failWsDouble = await persistReusedProject(
      srcProj.id,
      {
        name: 'Cópia Falha Dupla',
        selectedStoryIds: [rankingStories[0].id],
        prepMode: 'keep',
        cleanFields: [],
        defaultCaption,
        defaultBrand: brand,
      },
      {
        flushPrevious: async () => ({ ok: true, updatedProjects: Array.from(storedProjects.values()) }),
        saveProjectCopy: async (p) => { storedProjects.set(p.id, p); return { ok: true }; },
        saveWorkspace: async () => ({ ok: false, error: 'Falha no workspace' }),
        deleteProjectCopyIfUnchanged: async () => ({ ok: false, error: 'Erro ao reverter' }),
      }
    );
    assert.equal(failWsDouble.ok, false);
    assert.equal(failWsDouble.stage, 'save-workspace');
    assert.equal(failWsDouble.copyPersisted, true);
    assert.equal(failWsDouble.rollbackFailed, true);
    assert.ok(failWsDouble.savedCopyId);
    assert.ok(failWsDouble.attemptToken);
    assert.match(failWsDouble.error || '', /preservada na biblioteca/);
    assert.match(failWsDouble.error || '', /reversão não pôde ser comprovada/i);
    assert.equal(storedProjects.size, 2);

    // Retry com savedCopyId e attemptToken -> reaproveita o mesmo ID sem duplicar e sem sobrescrever srcProj
    const retryOk = await persistReusedProject(
      srcProj.id,
      {
        name: 'Cópia Falha Dupla',
        selectedStoryIds: [rankingStories[0].id],
        prepMode: 'keep',
        cleanFields: [],
        existingCopyId: failWsDouble.savedCopyId,
        attemptToken: failWsDouble.attemptToken,
        defaultCaption,
        defaultBrand: brand,
      },
      {
        flushPrevious: async () => ({ ok: true, updatedProjects: Array.from(storedProjects.values()) }),
        saveProjectCopy: async (p, opts) => {
          const existing = storedProjects.get(p.id);
          if (!existing || existing.reuseAttemptToken !== opts.expectedAttemptToken) {
            return { ok: false, collision: true, invalidReuseTarget: true, error: 'Conflito' };
          }
          storedProjects.set(p.id, p);
          return { ok: true };
        },
        saveWorkspace: async () => ({ ok: true }),
        deleteProjectCopyIfUnchanged: async () => ({ ok: true }),
      }
    );
    assert.equal(retryOk.ok, true);
    assert.equal(retryOk.project?.id, failWsDouble.savedCopyId);
    assert.equal(storedProjects.size, 2, 'Retry não deve duplicar projetos');
    assert.equal(storedProjects.get(srcProj.id)?.name, 'Origem PH', 'Projeto de origem não deve ser sobrescrito');
  });

  it('P14.4 — saveReusedProjectCopyDB e persistReusedProject: bloqueiam ID da origem, ID de outro projeto, ID ausente, token ausente e concorrência entre abas sem sobrescrever projetos', async () => {
    const prevLS = (globalThis as { localStorage?: Storage }).localStorage;
    const lsStore = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => (lsStore.has(k) ? lsStore.get(k)! : null),
        setItem: (k: string, v: string) => { lsStore.set(k, String(v)); },
        removeItem: (k: string) => { lsStore.delete(k); },
        clear: () => { lsStore.clear(); },
        key: (i: number) => Array.from(lsStore.keys())[i] ?? null,
        get length() { return lsStore.size; },
      },
      configurable: true,
    });
    try {
      const brand: BrandKit = {
        handle: '@phpersonalmg',
        colors: ['#845EF7', '#10B981', '#F59E0B', '#FFFFFF', '#0F172A'],
        primaryFont: 'Oswald',
        secondaryFont: 'Plus Jakarta Sans',
      };
      const st = createDefaultStory('Capa');
      const srcProj: ProjectRecord = {
        id: 'proj_p144_src',
        name: 'Origem P14.4',
        canvasFormat: 'story-9-16',
        brand,
        stories: [st],
        currentStoryId: st.id,
        createdAt: 1000,
        updatedAt: 1000,
      };
      const otherProj: ProjectRecord = {
        ...srcProj,
        id: 'proj_p144_other',
        name: 'Outro Projeto Existente',
      };
      await saveProjectDB(srcProj);
      await saveProjectDB(otherProj);

      const defaultCaption = { caption: '', hashtags: '' };

      // 1. ID da origem -> bloqueado
      const sameAsSource = await persistReusedProject(
        srcProj.id,
        {
          name: 'Tentativa Inválida Origem',
          selectedStoryIds: [st.id],
          prepMode: 'keep',
          cleanFields: [],
          existingCopyId: srcProj.id,
          attemptToken: 'reuse_tok_1',
          defaultCaption,
          defaultBrand: brand,
        },
        {
          flushPrevious: async () => ({ ok: true, updatedProjects: [srcProj, otherProj] }),
          saveProjectCopy: saveReusedProjectCopyDB,
          saveWorkspace: async () => ({ ok: true }),
          deleteProjectCopyIfUnchanged: deleteProjectDB,
        }
      );
      assert.equal(sameAsSource.ok, false);
      assert.equal(sameAsSource.invalidReuseTarget, true);

      // 2. ID de outro projeto -> bloqueado no armazenamento (token não bate)
      const sameAsOther = await persistReusedProject(
        srcProj.id,
        {
          name: 'Tentativa Inválida Outro',
          selectedStoryIds: [st.id],
          prepMode: 'keep',
          cleanFields: [],
          existingCopyId: otherProj.id,
          attemptToken: 'reuse_tok_other',
          defaultCaption,
          defaultBrand: brand,
        },
        {
          flushPrevious: async () => ({ ok: true, updatedProjects: [srcProj, otherProj] }),
          saveProjectCopy: saveReusedProjectCopyDB,
          saveWorkspace: async () => ({ ok: true }),
          deleteProjectCopyIfUnchanged: deleteProjectDB,
        }
      );
      assert.equal(sameAsOther.ok, false);
      assert.equal(sameAsOther.invalidReuseTarget, true);

      // 3. ID ausente no armazenamento -> bloqueado
      const missingIdRes = await persistReusedProject(
        srcProj.id,
        {
          name: 'Tentativa ID Ausente',
          selectedStoryIds: [st.id],
          prepMode: 'keep',
          cleanFields: [],
          existingCopyId: 'proj_inexistente_144',
          attemptToken: 'reuse_tok_missing',
          defaultCaption,
          defaultBrand: brand,
        },
        {
          flushPrevious: async () => ({ ok: true, updatedProjects: [srcProj, otherProj] }),
          saveProjectCopy: saveReusedProjectCopyDB,
          saveWorkspace: async () => ({ ok: true }),
          deleteProjectCopyIfUnchanged: deleteProjectDB,
        }
      );
      assert.equal(missingIdRes.ok, false);
      assert.equal(missingIdRes.invalidReuseTarget, true);

      // 4. Token ausente no retry -> bloqueado
      const missingTokenRes = await persistReusedProject(
        srcProj.id,
        {
          name: 'Tentativa Token Ausente',
          selectedStoryIds: [st.id],
          prepMode: 'keep',
          cleanFields: [],
          existingCopyId: 'proj_algum_id',
          defaultCaption,
          defaultBrand: brand,
        },
        {
          flushPrevious: async () => ({ ok: true, updatedProjects: [srcProj, otherProj] }),
          saveProjectCopy: saveReusedProjectCopyDB,
          saveWorkspace: async () => ({ ok: true }),
          deleteProjectCopyIfUnchanged: deleteProjectDB,
        }
      );
      assert.equal(missingTokenRes.ok, false);
      assert.equal(missingTokenRes.invalidReuseTarget, true);

      // 5. Falha no workspace -> cópia incompleta válida salva -> concorrência entre abas altera registro no armazenamento -> retry é bloqueado sem sobrescrever!
      const failWs = await persistReusedProject(
        srcProj.id,
        {
          name: 'Cópia Concorrente',
          selectedStoryIds: [st.id],
          prepMode: 'keep',
          cleanFields: [],
          defaultCaption,
          defaultBrand: brand,
        },
        {
          flushPrevious: async () => ({ ok: true, updatedProjects: [srcProj, otherProj] }),
          saveProjectCopy: saveReusedProjectCopyDB,
          saveWorkspace: async () => ({ ok: false, error: 'Falha no workspace' }),
          deleteProjectCopyIfUnchanged: async () => ({ ok: false, error: 'Falha na reversão' }),
        }
      );
      assert.equal(failWs.ok, false, failWs.error);
      assert.equal(failWs.copyPersisted, true);
      assert.ok(failWs.savedCopyId && failWs.attemptToken);

      // Outra aba assume/altera o registro com outro token entre a falha e o retry
      await saveProjectDB({
        ...srcProj,
        id: failWs.savedCopyId!,
        name: 'Editado por Outra Aba',
        reuseAttemptToken: 'reuse_outra_aba_token',
        updatedAt: Date.now() + 50,
      });

      const retryAfterTabConflict = await persistReusedProject(
        srcProj.id,
        {
          name: 'Cópia Concorrente',
          selectedStoryIds: [st.id],
          prepMode: 'keep',
          cleanFields: [],
          existingCopyId: failWs.savedCopyId,
          attemptToken: failWs.attemptToken,
          defaultCaption,
          defaultBrand: brand,
        },
        {
          flushPrevious: async () => ({ ok: true, updatedProjects: [srcProj, otherProj] }),
          saveProjectCopy: saveReusedProjectCopyDB,
          saveWorkspace: async () => ({ ok: true }),
          deleteProjectCopyIfUnchanged: deleteProjectDB,
        }
      );
      assert.equal(retryAfterTabConflict.ok, false);
      assert.equal(retryAfterTabConflict.invalidReuseTarget, true);

      // Confirma que nenhum projeto existente (origem, outro projeto, nem o da outra aba) foi sobrescrito ou removido
      const allStored = await loadAllProjectsDB();
      assert.equal(allStored.find((p) => p.id === srcProj.id)?.name, 'Origem P14.4');
      assert.equal(allStored.find((p) => p.id === otherProj.id)?.name, 'Outro Projeto Existente');
      assert.equal(allStored.find((p) => p.id === failWs.savedCopyId)?.name, 'Editado por Outra Aba');
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { value: prevLS, configurable: true });
    }
  });

  it('P14.5 — Reversão segura: comportamento conservador no fallback localStorage, bloqueio se outra aba alterar antes da reversão e reversão limpa sem concorrência', async () => {
    const prevLS = (globalThis as { localStorage?: Storage }).localStorage;
    const lsStore = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => (lsStore.has(k) ? lsStore.get(k)! : null),
        setItem: (k: string, v: string) => { lsStore.set(k, String(v)); },
        removeItem: (k: string) => { lsStore.delete(k); },
        clear: () => { lsStore.clear(); },
        key: (i: number) => Array.from(lsStore.keys())[i] ?? null,
        get length() { return lsStore.size; },
      },
      configurable: true,
    });
    try {
      const brand: BrandKit = {
        handle: '@phpersonalmg',
        colors: ['#845EF7', '#10B981', '#F59E0B', '#FFFFFF', '#0F172A'],
        primaryFont: 'Oswald',
        secondaryFont: 'Plus Jakarta Sans',
      };
      const st = createDefaultStory('Capa');
      const srcProj: ProjectRecord = {
        id: 'proj_p145_src',
        name: 'Origem P14.5',
        canvasFormat: 'story-9-16',
        brand,
        stories: [st],
        currentStoryId: st.id,
        createdAt: 1000,
        updatedAt: 1000,
      };
      await saveProjectDB(srcProj);
      const defaultCaption = { caption: '', hashtags: '' };

      // 1. No fallback localStorage, saveWorkspace falha -> reversão é conservadora (não apaga sem atomicidade) e preserva cópia para retry
      const lsFailWs = await persistReusedProject(
        srcProj.id,
        {
          name: 'Cópia LS Conservadora',
          selectedStoryIds: [st.id],
          prepMode: 'keep',
          cleanFields: [],
          defaultCaption,
          defaultBrand: brand,
        },
        {
          flushPrevious: async () => ({ ok: true, updatedProjects: [srcProj] }),
          saveProjectCopy: saveReusedProjectCopyDB,
          saveWorkspace: async () => ({ ok: false, error: 'Falha no workspace LS' }),
          deleteProjectCopyIfUnchanged: deleteReusedProjectCopyIfUnchangedDB,
        }
      );
      assert.equal(lsFailWs.ok, false);
      assert.equal(lsFailWs.copyPersisted, true);
      assert.equal(lsFailWs.rollbackFailed, true);
      assert.ok(lsFailWs.savedCopyId && lsFailWs.attemptToken);
      assert.match(lsFailWs.error || '', /localStorage não garante reversão atômica/i);

      const storedAfterLs = await loadAllProjectsDB();
      assert.ok(storedAfterLs.some((p) => p.id === lsFailWs.savedCopyId), 'Cópia no fallback localStorage deve ser preservada');

      // Tentativa posterior no fallback reaproveita a mesma cópia sem duplicar
      const lsRetry = await persistReusedProject(
        srcProj.id,
        {
          name: 'Cópia LS Conservadora',
          selectedStoryIds: [st.id],
          prepMode: 'keep',
          cleanFields: [],
          existingCopyId: lsFailWs.savedCopyId,
          attemptToken: lsFailWs.attemptToken,
          defaultCaption,
          defaultBrand: brand,
        },
        {
          flushPrevious: async () => ({ ok: true, updatedProjects: storedAfterLs }),
          saveProjectCopy: saveReusedProjectCopyDB,
          saveWorkspace: async () => ({ ok: true }),
          deleteProjectCopyIfUnchanged: deleteReusedProjectCopyIfUnchangedDB,
        }
      );
      assert.equal(lsRetry.ok, true);
      assert.equal(lsRetry.project?.id, lsFailWs.savedCopyId);

      // 2. Simula alteração concorrente entre saveProjectCopy e deleteProjectCopyIfUnchanged -> reversão bloqueada (collision: true), alteração preservada e invalidReuseTarget: true
      const mapStore = new Map<string, ProjectRecord>([[srcProj.id, srcProj]]);
      const concurrentRollback = await persistReusedProject(
        srcProj.id,
        {
          name: 'Cópia Alterada Antes Rollback',
          selectedStoryIds: [st.id],
          prepMode: 'keep',
          cleanFields: [],
          defaultCaption,
          defaultBrand: brand,
        },
        {
          flushPrevious: async () => ({ ok: true, updatedProjects: Array.from(mapStore.values()) }),
          saveProjectCopy: async (p) => {
            mapStore.set(p.id, { ...p, _storageRev: 10 } as ProjectRecord);
            return { ok: true, storage: 'indexeddb', revision: 10 };
          },
          saveWorkspace: async () => ({ ok: false, error: 'Falha no workspace' }),
          deleteProjectCopyIfUnchanged: async (id, opts) => {
            // Outra aba alterou para revisão 11 / outro nome
            const cur = mapStore.get(id) as (ProjectRecord & { _storageRev?: number }) | undefined;
            if (cur) {
              cur.name = 'Editada Concorrentemente';
              cur._storageRev = (opts.expectedRevision || 10) + 1;
            }
            return {
              ok: false,
              collision: true,
              error: 'Reversão bloqueada: cópia alterada por outra aba.',
            };
          },
        }
      );
      assert.equal(concurrentRollback.ok, false);
      assert.equal(concurrentRollback.copyPersisted, true);
      assert.equal(concurrentRollback.rollbackFailed, true);
      assert.equal(concurrentRollback.invalidReuseTarget, true);
      assert.match(concurrentRollback.error || '', /alterada em outra aba/i);
      const preserved = Array.from(mapStore.values()).find((p) => p.id !== srcProj.id);
      assert.equal(preserved?.name, 'Editada Concorrentemente');
    } finally {
      Object.defineProperty(globalThis, 'localStorage', { value: prevLS, configurable: true });
    }
  });

  it('P15.1 — Padronizar Visual entre Páginas: opções independentes (cores, fontes, estilos, cartões), preservação de textos/fotos, páginas não selecionadas intactas e Story 9:16 / Feed 4:5', () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#10B981', '#F59E0B', '#F8FAFC', '#0F172A'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
      logoAssetId: 'logo_ph_oficial',
      logoName: 'PH.png',
    };

    const demos = [{ assetId: 'foto_treino_real', name: 'Treino', dataUrl: 'data:image/png;base64,QQ==' }];

    // Página 1 (Referência): fundo personalizado, fonte Oswald/Plus Jakarta, cartão arredondado
    const refStory = buildTemplateStory('ph-treino-dia', createDefaultStory('Referência'), demos, brand, {
      includeBrandLogo: false,
    });
    refStory.id = 'st_ref';
    refStory.bg = '#111827';
    let stickerOrder = 0;
    refStory.layers.forEach((l) => {
      if (l.type === 'sticker' && l.name !== 'Indicação de Logo') {
        l.fontFamily = stickerOrder === 0 ? 'Oswald' : 'Plus Jakarta Sans';
        stickerOrder++;
      }
    });
    const refShape = refStory.layers.find((l) => l.type === 'shape' && l.fillColor !== 'transparent');
    if (refShape && refShape.type === 'shape') {
      refShape.fillColor = '#845EF7';
      refShape.radius = 28;
      refShape.strokeColor = '#F59E0B';
      refShape.strokeWidth = 3;
    }

    // Página 2 (Destino selecionado): texto específico, foto não-logo e cartão antigo
    const targetStory = buildTemplateStory('ph-dica-exercicio', createDefaultStory('Destino'), demos, brand, {
      includeBrandLogo: false,
    });
    targetStory.id = 'st_target';
    targetStory.bg = '#334155';
    const targetTextLayer = targetStory.layers.find(
      (l) => l.type === 'sticker' && l.name !== 'Indicação de Logo'
    ) as { text: string; fontFamily: string } | undefined;
    if (targetTextLayer) {
      targetTextLayer.text = 'Execução individual preservada';
      targetTextLayer.fontFamily = 'Inter';
    }
    const targetImgLayer = targetStory.layers.find((l) => l.type === 'image');
    assert.ok(targetImgLayer && targetImgLayer.type === 'image');
    targetImgLayer.assetId = 'foto_aluno_especifica';
    targetImgLayer.name = 'Foto Principal';

    // Página 3 (Não selecionada): deve permanecer 100% intacta
    const untouchedStory = createDefaultStory('Não Selecionada');
    untouchedStory.id = 'st_untouched';
    untouchedStory.bg = '#1E293B';

    for (const fmt of ['story-9-16', 'feed-4-5'] as const) {
      const updated = applyPageStyleSync([refStory, targetStory, untouchedStory], brand, fmt, {
        referenceStoryId: 'st_ref',
        targetStoryIds: ['st_target'],
        applyColors: true,
        applyFonts: true,
        applyTextStyles: true,
        applyCardsAndBanners: true,
        logoAction: 'none',
        logoAlign: 'bottom-center',
        existingLogoPolicy: 'replace',
      });

      const outTarget = updated.find((s) => s.id === 'st_target')!;
      const outUntouched = updated.find((s) => s.id === 'st_untouched')!;

      // Cores e cartões aplicados na página de destino
      assert.equal(outTarget.bg, '#111827');
      const outShape = outTarget.layers.find((l) => l.type === 'shape' && l.fillColor !== 'transparent');
      if (outShape && outShape.type === 'shape') {
        assert.equal(outShape.fillColor, '#845EF7');
        assert.equal(outShape.radius, 28);
        assert.equal(outShape.strokeColor, '#F59E0B');
      }

      // Textos, fotos e fontes aplicados sem apagar conteúdo
      const outText = outTarget.layers.find(
        (l) => l.type === 'sticker' && l.name !== 'Indicação de Logo'
      ) as { text: string; fontFamily: string } | undefined;
      assert.equal(outText?.text, 'Execução individual preservada');
      assert.notEqual(outText?.fontFamily, 'Inter');

      const outImg = outTarget.layers.find((l) => l.type === 'image' && l.name === 'Foto Principal');
      assert.ok(outImg && outImg.type === 'image');
      assert.equal(outImg.assetId, 'foto_aluno_especifica');

      // Página não selecionada intacta
      assert.equal(outUntouched.bg, '#1E293B');
    }
  });

  it('P15.2 — Logo entre páginas: detecção estrita (nunca remove foto), centralização, proporção, política sem duplicar, prévia de avisos e backup', () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#10B981', '#F59E0B', '#F8FAFC', '#0F172A'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
      logoAssetId: 'logo_ph_oficial',
      logoName: 'LogoPH.png',
    };

    const ref = createDefaultStory('Referência');
    ref.id = 'st_logo_ref';

    const pageWithLogoAndPhoto = buildTemplateStory(
      'ph-treino-dia',
      createDefaultStory('Com Logo e Foto'),
      [{ assetId: 'foto_treino_1', name: 'Treino', dataUrl: 'data:image/png;base64,QQ==' }],
      brand,
      { includeBrandLogo: true }
    );
    pageWithLogoAndPhoto.id = 'st_has_logo';

    const pageWithoutLogo = createDefaultStory('Sem Logo');
    pageWithoutLogo.id = 'st_no_logo';

    // 1. Prévia identifica página com logo existente e avisos sem marca
    const preview = previewPageStyleSync(
      [ref, pageWithLogoAndPhoto, pageWithoutLogo],
      brand,
      'story-9-16',
      {
        referenceStoryId: ref.id,
        targetStoryIds: [pageWithLogoAndPhoto.id, pageWithoutLogo.id],
        applyColors: false,
        applyFonts: false,
        applyTextStyles: false,
        applyCardsAndBanners: false,
        logoAction: 'add-or-update',
        logoAlign: 'bottom-center',
        existingLogoPolicy: 'replace',
      }
    );
    assert.equal(preview.canApply, true);
    assert.equal(preview.pagesWithExistingLogoCount, 1);

    // 2. Centralização e proporção do logo (ex: logo 400x200 -> aspect 2:1)
    const placement = computeLogoPlacement('feed-4-5', 400, 200, 'bottom-center');
    assert.equal(placement.x, 540, 'Logo centralizado horizontalmente em 1080px');
    assert.equal(Math.round((placement.w / placement.h) * 10), 20, 'Proporção 2:1 preservada');

    // 3. Política 'replace' atualiza/reposiciona sem duplicar e preserva fotos não-logo
    const synced = applyPageStyleSync(
      [ref, pageWithLogoAndPhoto, pageWithoutLogo],
      brand,
      'feed-4-5',
      {
        referenceStoryId: ref.id,
        targetStoryIds: [pageWithLogoAndPhoto.id, pageWithoutLogo.id],
        applyColors: false,
        applyFonts: false,
        applyTextStyles: false,
        applyCardsAndBanners: false,
        logoAction: 'add-or-update',
        logoAlign: 'bottom-center',
        existingLogoPolicy: 'replace',
        logoNaturalWidth: 400,
        logoNaturalHeight: 200,
      }
    );

    const outHasLogo = synced.find((s) => s.id === pageWithLogoAndPhoto.id)!;
    const logosAfter = outHasLogo.layers.filter((l) => isStrictLogoLayer(l, brand));
    assert.equal(logosAfter.length, 1, 'Não deve duplicar logo existente');
    assert.equal(logosAfter[0].x, 540);
    assert.ok(
      outHasLogo.layers.some((l) => l.type === 'image' && !isStrictLogoLayer(l, brand)),
      'Foto não-logo deve permanecer intacta'
    );

    const outNoLogo = synced.find((s) => s.id === pageWithoutLogo.id)!;
    assert.equal(outNoLogo.layers.filter((l) => isStrictLogoLayer(l, brand)).length, 1);

    // 4. Remover logo remove apenas o logo, mantendo todas as outras fotos
    const removed = applyPageStyleSync(synced, brand, 'feed-4-5', {
      referenceStoryId: ref.id,
      targetStoryIds: [pageWithLogoAndPhoto.id],
      applyColors: false,
      applyFonts: false,
      applyTextStyles: false,
      applyCardsAndBanners: false,
      logoAction: 'remove',
      logoAlign: 'bottom-center',
      existingLogoPolicy: 'replace',
    });
    const afterRemove = removed.find((s) => s.id === pageWithLogoAndPhoto.id)!;
    assert.equal(afterRemove.layers.filter((l) => isStrictLogoLayer(l, brand)).length, 0);
    assert.ok(
      afterRemove.layers.some((l) => l.type === 'image' && !isStrictLogoLayer(l, brand)),
      'Remoção de logo nunca pode apagar fotos comuns'
    );

    // 5. Compatibilidade com backup e restauração
    const proj: ProjectRecord = {
      id: 'proj_p152',
      name: 'Carrossel Padronizado',
      canvasFormat: 'feed-4-5',
      brand,
      stories: synced,
      currentStoryId: synced[0].id,
      createdAt: 1000,
      updatedAt: 1000,
    };
    const payload = buildFullBackupExportPayload([proj], [], [], brand, {});
    const val = validateBackupJson(JSON.stringify(payload), { expectedKind: 'full-backup' });
    assert.equal(val.valid, true);
  });

  it('P15.3 — Proteção de fotos: nome "Logo" isolado não autoriza remoção/substituição; só assetId do Kit de Marca ou confirmação explícita', () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#10B981', '#F59E0B', '#F8FAFC', '#0F172A'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
      logoAssetId: 'logo_ph_oficial',
      logoName: 'LogoPH.png',
    };
    const ref = createDefaultStory('Referência Oficial');
    ref.id = 'ref_p153';

    const photoNamedLogo: StoryDoc['layers'][number] = {
      id: 'photo_named_logo',
      type: 'image',
      name: 'Logo',
      assetId: 'foto_treino_123',
      x: 540,
      y: 650,
      w: 780,
      h: 520,
      opacity: 1,
      shape: 'none',
      radius: 0,
      scale: 1,
      blend: 'source-over',
      borderWidth: 0,
      borderColor: '#FFFFFF',
      shadowPreset: 'none',
      shadowBlur: 0,
      visible: true,
      locked: false,
      rotation: 0,
    };
    const oldAmbiguousLogo: StoryDoc['layers'][number] = {
      id: 'old_ambiguous_logo',
      type: 'image',
      name: 'Logo - Versão Antiga',
      assetId: 'logo_antigo_999',
      x: 200,
      y: 1200,
      w: 220,
      h: 90,
      opacity: 1,
      shape: 'none',
      radius: 0,
      scale: 1,
      blend: 'source-over',
      borderWidth: 0,
      borderColor: '#FFFFFF',
      shadowPreset: 'none',
      shadowBlur: 0,
      visible: true,
      locked: false,
      rotation: 0,
    };
    const officialLogo: StoryDoc['layers'][number] = {
      id: 'official_brand_logo',
      type: 'image',
      name: 'Identidade PH',
      assetId: 'logo_ph_oficial',
      x: 200,
      y: 160,
      w: 200,
      h: 100,
      opacity: 1,
      shape: 'none',
      radius: 0,
      scale: 1,
      blend: 'source-over',
      borderWidth: 0,
      borderColor: '#FFFFFF',
      shadowPreset: 'none',
      shadowBlur: 0,
      visible: true,
      locked: false,
      rotation: 0,
    };
    const regularPhoto: StoryDoc['layers'][number] = {
      id: 'regular_photo_layer',
      type: 'image',
      name: 'Foto Aluno',
      assetId: 'foto_aluno_456',
      x: 540,
      y: 1000,
      w: 600,
      h: 400,
      opacity: 1,
      shape: 'none',
      radius: 0,
      scale: 1,
      blend: 'source-over',
      borderWidth: 0,
      borderColor: '#FFFFFF',
      shadowPreset: 'none',
      shadowBlur: 0,
      visible: true,
      locked: false,
      rotation: 0,
    };

    assert.equal(isStrictLogoLayer(photoNamedLogo, brand), false);
    assert.equal(isAmbiguousLogoLayer(photoNamedLogo, brand), true);
    assert.equal(isStrictLogoLayer(oldAmbiguousLogo, brand), false);
    assert.equal(isAmbiguousLogoLayer(oldAmbiguousLogo, brand), true);
    assert.equal(isStrictLogoLayer(officialLogo, brand), true);
    assert.equal(isAmbiguousLogoLayer(officialLogo, brand), false);
    assert.equal(isStrictLogoLayer(regularPhoto, brand), false);
    assert.equal(isAmbiguousLogoLayer(regularPhoto, brand), false);

    const multiImagePage = createDefaultStory('Página Multi-Imagem');
    multiImagePage.id = 'target_multi_p153';
    multiImagePage.layers = [photoNamedLogo, oldAmbiguousLogo, officialLogo, regularPhoto];

    const preview = previewPageStyleSync([ref, multiImagePage], brand, 'story-9-16', {
      referenceStoryId: ref.id,
      targetStoryIds: [multiImagePage.id],
      applyColors: false,
      applyFonts: false,
      applyTextStyles: false,
      applyCardsAndBanners: false,
      logoAction: 'remove',
      logoAlign: 'bottom-center',
      existingLogoPolicy: 'replace',
    });

    assert.equal(preview.ambiguousLogos.length, 2);
    assert.ok(
      preview.ambiguousLogos.some((a) => a.layerId === photoNamedLogo.id),
      'Foto renomeada como "Logo" deve ser listada como ambígua'
    );
    assert.ok(
      preview.ambiguousLogos.some((a) => a.layerId === oldAmbiguousLogo.id),
      'Logo antigo sem vínculo com Kit de Marca deve ser listado como ambíguo'
    );

    // 1. Sem confirmação, remover logo remove APENAS o logo oficial do Kit de Marca
    const afterSafeRemove = applyPageStyleSync([ref, multiImagePage], brand, 'story-9-16', {
      referenceStoryId: ref.id,
      targetStoryIds: [multiImagePage.id],
      applyColors: false,
      applyFonts: false,
      applyTextStyles: false,
      applyCardsAndBanners: false,
      logoAction: 'remove',
      logoAlign: 'bottom-center',
      existingLogoPolicy: 'replace',
    });
    const safeRemovedTarget = afterSafeRemove.find((s) => s.id === multiImagePage.id)!;
    assert.equal(
      safeRemovedTarget.layers.some((l) => l.id === officialLogo.id),
      false,
      'Logo oficial do Kit de Marca deve ser removido'
    );
    assert.equal(
      safeRemovedTarget.layers.some((l) => l.id === photoNamedLogo.id),
      true,
      'Foto renomeada como "Logo" deve ser preservada por padrão'
    );
    assert.equal(
      safeRemovedTarget.layers.some((l) => l.id === oldAmbiguousLogo.id),
      true,
      'Logo ambíguo não confirmado deve ser preservado por padrão'
    );
    assert.equal(
      safeRemovedTarget.layers.some((l) => l.id === regularPhoto.id),
      true,
      'Foto comum deve ser preservada'
    );

    // 2. Sem confirmação, add-or-update (replace) atualiza apenas o logo oficial e preserva fotos
    const afterSafeReplace = applyPageStyleSync([ref, multiImagePage], brand, 'story-9-16', {
      referenceStoryId: ref.id,
      targetStoryIds: [multiImagePage.id],
      applyColors: false,
      applyFonts: false,
      applyTextStyles: false,
      applyCardsAndBanners: false,
      logoAction: 'add-or-update',
      logoAlign: 'top-center',
      existingLogoPolicy: 'replace',
      logoNaturalWidth: 400,
      logoNaturalHeight: 200,
    });
    const safeReplacedTarget = afterSafeReplace.find((s) => s.id === multiImagePage.id)!;
    const updatedOfficial = safeReplacedTarget.layers.find((l) => l.id === officialLogo.id);
    assert.ok(updatedOfficial && updatedOfficial.x === 540);
    assert.equal(
      safeReplacedTarget.layers.some((l) => l.id === photoNamedLogo.id),
      true,
      'add-or-update nunca deve remover foto renomeada como "Logo"'
    );

    // 3. Confirmação explícita apenas de oldAmbiguousLogo remove somente ele e preserva photoNamedLogo
    const afterExplicitConfirm = applyPageStyleSync([ref, multiImagePage], brand, 'story-9-16', {
      referenceStoryId: ref.id,
      targetStoryIds: [multiImagePage.id],
      applyColors: false,
      applyFonts: false,
      applyTextStyles: false,
      applyCardsAndBanners: false,
      logoAction: 'remove',
      logoAlign: 'bottom-center',
      existingLogoPolicy: 'replace',
      confirmedAmbiguousLogoLayerIds: [oldAmbiguousLogo.id],
    });
    const confirmedTarget = afterExplicitConfirm.find((s) => s.id === multiImagePage.id)!;
    assert.equal(
      confirmedTarget.layers.some((l) => l.id === oldAmbiguousLogo.id),
      false,
      'Camada ambígua explicitamente confirmada deve ser removida'
    );
    assert.equal(
      confirmedTarget.layers.some((l) => l.id === officialLogo.id),
      false
    );
    assert.equal(
      confirmedTarget.layers.some((l) => l.id === photoNamedLogo.id),
      true,
      'Foto renomeada como "Logo" não confirmada deve continuar preservada'
    );
    assert.equal(confirmedTarget.layers.some((l) => l.id === regularPhoto.id), true);
  });

  it('P15.4 — Detecção de colisão do logo: texto no rodapé, foto próxima à borda (com escala/rotação), limites do canvas, sugestão livre e caso sem saída automática', () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      colors: ['#845EF7', '#10B981', '#F59E0B', '#F8FAFC', '#0F172A'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
      logoAssetId: 'logo_ph_oficial',
      logoName: 'LogoPH.png',
    };

    const ref = createDefaultStory('Referência');
    ref.id = 'ref_p154';

    // 1. Story 9:16 com texto no rodapé na mesma faixa de base-centro
    const footerPage = createDefaultStory('Com Texto no Rodapé');
    footerPage.id = 'target_footer_p154';
    const bottomCenterPlacement = computeLogoPlacement('story-9-16', 320, 160, 'bottom-center');
    footerPage.layers = [
      {
        id: 'footer_cta_text',
        type: 'sticker',
        name: 'Deslize para entender',
        text: 'Deslize para entender como funciona →',
        x: 540,
        y: bottomCenterPlacement.y,
        w: 820,
        h: 64,
        scale: 100,
        rotation: 0,
        opacity: 1,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 30,
        fontWeight: 600,
        align: 'center',
        letterSpacing: 0,
        lineHeight: 1.24,
        color: '#FFFFFF',
        color2: '#845EF7',
        effect: 'clean',
        curveRadius: 0,
        maxWidth: 820,
        outlineColor: '#000000',
        outlineWidth: 0,
      },
    ];

    const previewConflict = previewPageStyleSync([ref, footerPage], brand, 'story-9-16', {
      referenceStoryId: ref.id,
      targetStoryIds: [footerPage.id],
      applyColors: false,
      applyFonts: false,
      applyTextStyles: false,
      applyCardsAndBanners: false,
      logoAction: 'add-or-update',
      logoAlign: 'bottom-center',
      existingLogoPolicy: 'replace',
      logoNaturalWidth: 320,
      logoNaturalHeight: 160,
    });

    assert.equal(previewConflict.hasLogoConflict, true);
    assert.equal(previewConflict.targets[0].logoConflicts.length, 1);
    assert.equal(previewConflict.targets[0].logoConflicts[0].layerId, 'footer_cta_text');
    assert.ok(previewConflict.suggestedFreePlacement, 'Deve sugerir uma posição livre quando houver canto disponível');

    // Aplicando a sugestão livre não gera colisão e preserva o texto original intacto
    const sug = previewConflict.suggestedFreePlacement!;
    const previewResolved = previewPageStyleSync([ref, footerPage], brand, 'story-9-16', {
      referenceStoryId: ref.id,
      targetStoryIds: [footerPage.id],
      applyColors: false,
      applyFonts: false,
      applyTextStyles: false,
      applyCardsAndBanners: false,
      logoAction: 'add-or-update',
      logoAlign: sug.align,
      logoOffsetX: sug.offsetX,
      logoOffsetY: sug.offsetY,
      existingLogoPolicy: 'replace',
      logoNaturalWidth: 320,
      logoNaturalHeight: 160,
    });
    assert.equal(previewResolved.hasLogoConflict, false);

    const applied = applyPageStyleSync([ref, footerPage], brand, 'story-9-16', {
      referenceStoryId: ref.id,
      targetStoryIds: [footerPage.id],
      applyColors: false,
      applyFonts: false,
      applyTextStyles: false,
      applyCardsAndBanners: false,
      logoAction: 'add-or-update',
      logoAlign: sug.align,
      logoOffsetX: sug.offsetX,
      logoOffsetY: sug.offsetY,
      existingLogoPolicy: 'replace',
      logoNaturalWidth: 320,
      logoNaturalHeight: 160,
    });
    const outFooter = applied.find((s) => s.id === footerPage.id)!;
    const preservedText = outFooter.layers.find((l) => l.id === 'footer_cta_text');
    assert.ok(preservedText && preservedText.y === bottomCenterPlacement.y, 'Texto do rodapé não deve ser movido nem apagado');

    // 2. Feed 4:5 com foto próxima à borda superior direita com escala 120% e rotação 35°
    const edgePhotoPage = createDefaultStory('Foto Próxima à Borda');
    edgePhotoPage.id = 'target_edge_45';
    const topRight45 = computeLogoPlacement('feed-4-5', 320, 160, 'top-right');
    edgePhotoPage.layers = [
      {
        id: 'edge_photo_rotated',
        type: 'image',
        name: 'Logo', // também testa preservação de foto com nome ambíguo
        assetId: 'foto_treino_borda',
        x: topRight45.x - 40,
        y: topRight45.y + 30,
        w: 260,
        h: 220,
        scale: 120,
        rotation: 35,
        opacity: 1,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        shape: 'none',
        radius: 0,
        borderWidth: 0,
        borderColor: '#FFFFFF',
      },
    ];

    const previewEdge45 = previewPageStyleSync([ref, edgePhotoPage], brand, 'feed-4-5', {
      referenceStoryId: ref.id,
      targetStoryIds: [edgePhotoPage.id],
      applyColors: false,
      applyFonts: false,
      applyTextStyles: false,
      applyCardsAndBanners: false,
      logoAction: 'add-or-update',
      logoAlign: 'top-right',
      existingLogoPolicy: 'replace',
      logoNaturalWidth: 320,
      logoNaturalHeight: 160,
    });
    assert.equal(previewEdge45.hasLogoConflict, true);
    assert.equal(previewEdge45.targets[0].logoConflicts[0].layerId, 'edge_photo_rotated');
    assert.equal(previewEdge45.ambiguousLogos.length, 1);

    // Offset que extrapola os limites do canvas deve sinalizar logoOutOfBounds
    const outOfBoundsPlacement = computeLogoPlacement('feed-4-5', 320, 160, 'top-right', 300, -250);
    const boundsAnalysis = detectLogoPlacementConflicts(edgePhotoPage, brand, 'feed-4-5', outOfBoundsPlacement);
    assert.equal(boundsAnalysis.outOfBounds, true);
    assert.equal(boundsAnalysis.hasConflict, true);

    // 3. Caso sem posição livre (elementos cobrindo toda a largura no topo e na base)
    const crowdedPage = createDefaultStory('Página Cheia');
    crowdedPage.id = 'target_crowded_p154';
    crowdedPage.layers = [
      {
        id: 'full_top_banner',
        type: 'shape',
        name: 'Faixa Superior',
        x: 540,
        y: 260,
        w: 980,
        h: 480,
        scale: 100,
        rotation: 0,
        opacity: 1,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        shapeKind: 'rect',
        fillMode: 'solid',
        fillColor: '#1E293B',
        fillColor2: '#1E293B',
        strokeColor: '#FFFFFF',
        strokeWidth: 0,
        radius: 16,
      },
      {
        id: 'full_bottom_banner',
        type: 'shape',
        name: 'Faixa Inferior',
        x: 540,
        y: 1660,
        w: 980,
        h: 520,
        scale: 100,
        rotation: 0,
        opacity: 1,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        shapeKind: 'rect',
        fillMode: 'solid',
        fillColor: '#1E293B',
        fillColor2: '#1E293B',
        strokeColor: '#FFFFFF',
        strokeWidth: 0,
        radius: 16,
      },
    ];
    const previewCrowded = previewPageStyleSync([ref, crowdedPage], brand, 'story-9-16', {
      referenceStoryId: ref.id,
      targetStoryIds: [crowdedPage.id],
      applyColors: false,
      applyFonts: false,
      applyTextStyles: false,
      applyCardsAndBanners: false,
      logoAction: 'add-or-update',
      logoAlign: 'bottom-center',
      existingLogoPolicy: 'replace',
      logoNaturalWidth: 320,
      logoNaturalHeight: 160,
    });
    assert.equal(previewCrowded.hasLogoConflict, true);
    assert.equal(previewCrowded.suggestedFreePlacement, null);
    assert.equal(previewCrowded.canApply, true, 'Decisão final continua com o usuário');
  });

  it('P16.1 — Organizar Conteúdo para Publicação: texto .txt no ZIP preserva acentos, emojis, quebras de linha, ordem das páginas, omite vazios e exclui observações pessoais por padrão', async () => {
    const s1 = createDefaultStory('01 · Capa Treino');
    const s2 = createDefaultStory('02 · Execução & Dicas');

    // 1. Tudo vazio -> não gera arquivo de texto
    const emptyTxt = buildPublicationNotesText({
      projectName: 'Treino Vazio',
      canvasFormatLabel: 'Feed 4:5 (1080×1350)',
      stories: [s1, s2],
      captionData: { caption: '', hashtags: '', bio: '', whatsappMessage: '', referenceLink: '', personalNotes: '' },
    });
    assert.equal(emptyTxt, null, 'Campos vazios não devem gerar arquivo de texto');

    // 2. Com observações pessoais preenchidas mas includePersonalNotes=false -> omite observações pessoais
    const fullCaption = {
      caption: 'Treino de força 💪\n\nLinha 2 com acentuação: ação, coração & café!',
      whatsappMessage: 'Fala pessoal da comunidade! 🔥\nConfira o treino completo.',
      hashtags: '#phpersonal #musculacao',
      referenceLink: '', // vazio: deve ser omitido
      personalNotes: 'Lembrete interno: confirmar foto com aluno antes de postar.',
    };
    const withoutNotes = buildPublicationNotesText({
      projectName: 'Campanha Semana 12',
      canvasFormatLabel: 'Feed 4:5 (1080×1350)',
      stories: [s1, s2],
      captionData: fullCaption,
      editorialStatus: 'pronto',
      scheduledDate: '2026-12-31',
      scheduledTime: '08:30',
      includePersonalNotes: false,
    });
    assert.ok(withoutNotes);
    assert.ok(withoutNotes.includes('01. 01 · Capa Treino'));
    assert.ok(withoutNotes.includes('02. 02 · Execução & Dicas'));
    assert.ok(withoutNotes.indexOf('01. 01 · Capa Treino') < withoutNotes.indexOf('02. 02 · Execução & Dicas'));
    assert.ok(withoutNotes.includes('Treino de força 💪\n\nLinha 2 com acentuação: ação, coração & café!'));
    assert.ok(withoutNotes.includes('Fala pessoal da comunidade! 🔥\nConfira o treino completo.'));
    assert.ok(withoutNotes.includes('Estado: Pronto'));
    assert.ok(withoutNotes.includes('Data prevista: 2026-12-31'));
    assert.ok(withoutNotes.includes('Horário previsto: 08:30'));
    assert.equal(withoutNotes.includes('LINK DA MATÉRIA'), false, 'Link vazio deve ser omitido');
    assert.equal(withoutNotes.includes('OBSERVAÇÕES PESSOAIS'), false, 'Observações pessoais não devem entrar sem escolha explícita');

    // 3. Com includePersonalNotes=true -> inclui observações pessoais e empacota no ZIP junto aos PNGs
    const withNotes = buildPublicationNotesText({
      projectName: 'Campanha Semana 12',
      canvasFormatLabel: 'Feed 4:5 (1080×1350)',
      stories: [s1, s2],
      captionData: fullCaption,
      editorialStatus: 'revisao',
      includePersonalNotes: true,
    });
    assert.ok(withNotes && withNotes.includes('Lembrete interno: confirmar foto com aluno antes de postar.'));

    const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], { type: 'image/png' });
    const zipRes = await buildOrganizedZipBlob([
      { fileName: '00_legendas-e-publicacao.txt', blob: withoutNotes },
      { fileName: '01_campanha-semana-12.png', blob: pngBlob },
      { fileName: '02_campanha-semana-12.png', blob: pngBlob },
    ]);
    assert.equal(zipRes.ok, true);
    const loaded = await JSZip.loadAsync(await zipRes.blob!.arrayBuffer());
    assert.deepEqual(Object.keys(loaded.files).sort(), [
      '00_legendas-e-publicacao.txt',
      '01_campanha-semana-12.png',
      '02_campanha-semana-12.png',
    ]);
    const extractedTxt = await loaded.file('00_legendas-e-publicacao.txt')!.async('string');
    assert.equal(extractedTxt, withoutNotes);
  });

  it('P17.1 — Modelos Pessoais Reutilizáveis: sequência multi-página com foto/logo, limpeza opcional, adaptação de formato, independência e backup/restauração compatível com legado', async () => {
    const brand: BrandKit = {
      handle: '@phpersonalmg',
      logoAssetId: 'ast_brand_logo_p17',
      colors: ['#845EF7', '#10B981', '#F59E0B', '#FFFFFF', '#0F172A'],
      primaryFont: 'Oswald',
      secondaryFont: 'Plus Jakarta Sans',
    };

    const s1 = createDefaultStory('Capa Modelo');
    s1.layers.push(
      {
        id: 'lay_photo_1',
        type: 'image',
        name: 'Foto Treino',
        assetId: 'ast_photo_p17_1',
        x: 540,
        y: 960,
        w: 800,
        h: 900,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        shape: 'none',
        radius: 24,
      },
      {
        id: 'lay_logo_1',
        type: 'image',
        name: 'Logo PH',
        assetId: 'ast_brand_logo_p17',
        x: 540,
        y: 1750,
        w: 220,
        h: 110,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        shape: 'none',
        radius: 0,
      },
      {
        id: 'lay_period_1',
        type: 'sticker',
        name: 'Período do Ranking',
        text: 'Semana 10/12 a 16/12',
        x: 540,
        y: 260,
        w: 700,
        h: 90,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        fontFamily: 'Oswald',
        fontSize: 44,
        fontWeight: 700,
        align: 'center',
        letterSpacing: 0,
        lineHeight: 1.2,
        color: '#FFFFFF',
        color2: '#000000',
        effect: 'clean',
        curveRadius: 0,
        maxWidth: 700,
        outlineColor: '#000000',
        outlineWidth: 0,
      },
      {
        id: 'lay_title_fixed',
        type: 'sticker',
        name: 'Título Fixo',
        text: 'DESTAQUES PH PERSONAL',
        x: 540,
        y: 160,
        w: 800,
        h: 100,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        fontFamily: 'Oswald',
        fontSize: 54,
        fontWeight: 800,
        align: 'center',
        letterSpacing: 0,
        lineHeight: 1.2,
        color: '#FFFFFF',
        color2: '#000000',
        effect: 'clean',
        curveRadius: 0,
        maxWidth: 800,
        outlineColor: '#000000',
        outlineWidth: 0,
      }
    );

    const s2 = createDefaultStory('Slide 2 Ranking');
    s2.layers.push({
      id: 'lay_rank_name_1',
      type: 'sticker',
      name: 'Nomes 1',
      text: 'Aluno Exemplo',
      x: 540,
      y: 600,
      w: 700,
      h: 90,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: 'none',
      shadowBlur: 0,
      visible: true,
      locked: false,
      fontFamily: 'Oswald',
      fontSize: 42,
      fontWeight: 700,
      align: 'center',
      letterSpacing: 0,
      lineHeight: 1.2,
      color: '#FFFFFF',
      color2: '#000000',
      effect: 'clean',
      curveRadius: 0,
      maxWidth: 700,
      outlineColor: '#000000',
      outlineWidth: 0,
    });

    const mediaInfo = inspectTemplateMediaInfo([s1, s2], brand.logoAssetId);
    assert.equal(mediaInfo.pageCount, 2);
    assert.equal(mediaInfo.photoCount, 1);
    assert.equal(mediaInfo.includesPhotos, true);
    assert.equal(mediaInfo.includesBrandLogo, true);
    assert.equal(mediaInfo.textCount, 3);

    const tpl = buildPersonalTemplateRecord({
      id: 'tpl_p17_multi',
      name: 'Sequência Semanal PH',
      category: 'Rankings',
      description: 'Modelo reutilizável de 2 páginas',
      canvasFormat: 'story-9-16',
      stories: [s1, s2],
      thumbnailAssetId: 'ast_thumb_p17',
      brandLogoAssetId: brand.logoAssetId,
      now: 1735580000000,
    });

    assert.equal(getTemplatePageCount(tpl), 2);
    assert.equal(getTemplateFormat(tpl), 'story-9-16');
    assert.equal(tpl.includesPhotos, true);
    assert.equal(tpl.includesBrandLogo, true);

    const inspection = inspectPersonalTemplateFields(tpl);
    assert.equal(inspection.matchedItems.length, 2, 'Deve detectar Período do Ranking e Nomes 1');

    // Clonar adaptando para Feed 4:5 e limpando apenas lay_period_1 (desmarcando lay_rank_name_1)
    const clonedStories = cloneTemplateStoriesForProject(tpl, 'feed-4-5', {
      prepMode: 'clean-selected',
      cleanFields: ['period', 'ranking_entries'],
      selectedCleanLayerIds: ['lay_period_1'],
    });
    assert.equal(clonedStories.length, 2);
    assert.notEqual(clonedStories[0].id, s1.id);
    assert.notEqual(clonedStories[1].id, s2.id);

    const clonedPeriod = clonedStories[0].layers.find((l) => l.name === 'Período do Ranking');
    const clonedFixed = clonedStories[0].layers.find((l) => l.name === 'Título Fixo');
    const clonedRankName = clonedStories[1].layers.find((l) => l.name === 'Nomes 1');
    assert.equal(clonedPeriod?.type === 'sticker' ? clonedPeriod.text : '', 'Informe o período');
    assert.equal(clonedFixed?.type === 'sticker' ? clonedFixed.text : '', 'DESTAQUES PH PERSONAL');
    assert.equal(clonedRankName?.type === 'sticker' ? clonedRankName.text : '', 'Aluno Exemplo');

    // Modelo original permanece intocado
    assert.equal(
      (tpl.storySnapshot.layers.find((l) => l.name === 'Período do Ranking') as { text?: string })?.text,
      'Semana 10/12 a 16/12'
    );

    // Backup completo inclui todos os assets da sequência (thumbnail + foto + logo) e restaura remapeando colisões
    const baseProj: ProjectRecord = {
      id: 'proj_p17_base',
      name: 'Projeto Base',
      canvasFormat: 'story-9-16',
      brand,
      stories: [createDefaultStory('Página Base')],
      currentStoryId: 'base',
      createdAt: 1000,
      updatedAt: 1000,
    };
    const assetsMap: Record<string, string> = {
      ast_thumb_p17: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      ast_photo_p17_1: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      ast_brand_logo_p17: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
    };
    const neededIds = collectAssetIdsFromProjects([baseProj], [], [tpl], brand);
    assert.ok(neededIds.includes('ast_thumb_p17'));
    assert.ok(neededIds.includes('ast_photo_p17_1'));
    assert.ok(neededIds.includes('ast_brand_logo_p17'));

    const backupPayload = buildFullBackupExportPayload([baseProj], [], [tpl], brand, assetsMap);
    const jsonStr = JSON.stringify(backupPayload);
    const validated = validateBackupJson(jsonStr);
    assert.deepEqual(validated.errors, []);
    assert.equal(validated.valid, true);
    assert.equal(validated.normalized?.userTemplates.length, 1);
    assert.equal(validated.normalized?.userTemplates[0].storiesSnapshot?.length, 2);

    const plan = planMergedRestore(validated.normalized!, {
      projects: [],
      stickers: [],
      templates: [tpl],
      knownAssets: new Map([
        ['ast_photo_p17_1', 'data:image/png;base64,DIFFERENT_EXISTING_BYTES'],
      ]),
    });
    assert.equal(plan.collisions.templates, 1);
    assert.equal(plan.batch.templates[0].storiesSnapshot?.length, 2);
    const remappedPhotoLayer = plan.batch.templates[0].storiesSnapshot![0].layers.find(
      (l) => l.name === 'Foto Treino'
    );
    assert.ok(
      remappedPhotoLayer?.type === 'image' && remappedPhotoLayer.assetId !== 'ast_photo_p17_1',
      'Referência de foto em storiesSnapshot deve ser remapeada em colisão de asset'
    );

    // Compatibilidade com modelo legado (sem storiesSnapshot, category, description, canvasFormat)
    const legacyTpl: UserTemplate = {
      id: 'tpl_legacy_only',
      name: 'Legado Simples',
      createdAt: 500,
      thumbnailAssetId: 'ast_thumb_p17',
      storySnapshot: createDefaultStory('Legado'),
    };
    assert.equal(getTemplatePageCount(legacyTpl), 1);
    assert.equal(getTemplateFormat(legacyTpl), 'story-9-16');
    const legacyBackup = buildFullBackupExportPayload([baseProj], [], [legacyTpl], brand, {
      ast_thumb_p17: assetsMap.ast_thumb_p17,
    });
    assert.equal(validateBackupJson(JSON.stringify(legacyBackup)).valid, true);
  });
});





