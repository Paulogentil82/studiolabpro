import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  computeStoryDurationSec,
  renderIsolatedLayerCanvas,
  renderStoryCanvas,
} from '../canvasEngine/renderer';
import { adaptStoryToFormat } from '../canvasEngine/magicResize';
import { applyPageStyleSync, type PageStyleSyncOptions } from '../canvasEngine/pageStyleSync';
import { probeAudioFileDuration, startAudioPreview, stopAudioPreview } from '../canvasEngine/audioEngine';
import { exportStoriesToVideo } from '../canvasEngine/videoExporter';
import {
  BuiltInTemplateId,
  buildSequencePack,
  buildTemplateStory,
  BUILTIN_TEMPLATES,
  createDefaultStory,
  renderTextStickerToPng,
  SequencePackId,
} from '../canvasEngine/templates';
import {
  extractSmartPaletteFromAssetId,
  extractSmartPaletteFromSource,
} from '../canvasEngine/paletteAndAudit';
import {
  renderCatalogSticker,
  STORYLABS_STICKER_CATALOG,
} from '../canvasEngine/stickerCatalog';
import {
  assetStore,
  commitAtomicBackupRestoreDB,
  deleteProjectDB,
  deleteReusedProjectCopyIfUnchangedDB,
  deleteStickerDB,
  deleteTemplateDB,
  initLocalDemoPhotos,
  loadAllProjectsDB,
  loadAllStickersDB,
  loadAllTemplatesDB,
  loadWorkspaceDB,
  saveProjectDB,
  saveReusedProjectCopyDB,
  saveStickerDB,
  saveTemplateDB,
  saveWorkspaceDB,
  StoragePersistenceError,
} from '../storage/indexedDB';
import { persistNewQuickProject } from '../storage/quickCreateProject';
import {
  type CleanableFieldKey,
  persistReusedProject,
  type PersistReuseProjectResult,
  type ReusePrepMode,
  type ReuseProjectOptions,
} from '../storage/projectReuse';
import {
  buildPersonalTemplateRecord,
  cloneTemplateStoriesForProject,
  getTemplateFormat,
} from '../storage/personalTemplates';
import { shareImageFileSafely } from '../storage/exportManager';
import {
  BackupSummary,
  buildActiveProjectSnapshot,
  buildFullBackupExportPayload,
  buildSingleProjectExportPayload,
  collectAssetIdsFromProjects,
  collectAssetIdsFromStories,
  NormalizedBackupData,
  planMergedRestore,
  validateBackupJson,
} from '../storage/backupManager';
import {
  loadLibraryPreferences,
  mergeLibraryPreferences,
} from '../storage/libraryPreferences';
import {
  ProjectSaveQueue,
  runSerializedScheduleUpdate,
  SaveStatusTracker,
} from '../storage/projectSchedule';

import {
  BeforeAfterLayer,
  BrandKit,
  BrushConfig,
  CanvasFormatId,
  CanvasFormatSpec,
  CopiedLayerStyle,
  CopiedStoryStyle,
  DemoPhotoItem,
  EditorialStatus,
  getCanvasFormatSpec,
  GridLayer,
  GridPreset,
  ImageLayer,
  InspectorTab,
  ProjectAudioConfig,
  ProjectCaptionData,
  ProjectRecord,
  ReelsCaptionsConfig,
  SavedBrandStyle,
  SavedBrandStyleKind,
  SavedSticker,
  ShapeLayer,
  StickerCategory,
  StickerTextLayer,
  StoryDoc,
  StudioLayer,
  TextEffectStyle,
  ToolMode,
  UserTemplate,
  VectorShapeKind,
  WidgetLayer,
  WidgetType,
} from '../types/studio';

const DEFAULT_CAPTION: ProjectCaptionData = {
  caption: '',
  hashtags: '',
  bio: '',
  whatsappMessage: '',
  referenceLink: '',
  personalNotes: '',
};

const DEFAULT_BRAND: BrandKit = {
  handle: '@seu.usuario',
  colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
  primaryFont: 'Playfair Display',
  secondaryFont: 'Montserrat',
};

const DEFAULT_BRUSH: BrushConfig = {
  text: 'rotina de hoje',
  separator: ' • ',
  size: 38,
  style: 'neon',
  color: '#FF6B8B',
};

interface HistorySnapshot {
  stories: StoryDoc[];
  currentStoryId: string;
  selectedLayerId: string | null;
}

export type LayerAlignMode =
  | 'left'
  | 'center-h'
  | 'right'
  | 'top'
  | 'center-v'
  | 'bottom'
  | 'center-both'
  | 'reset-rotation';

interface StudioContextValue {
  ready: boolean;
  assetRevision: number;
  stories: StoryDoc[];
  currentStory: StoryDoc;
  currentStoryId: string;
  selectedLayerId: string | null;
  selectedLayerIds: string[];
  selectedLayer: StudioLayer | null;
  activeGridCellIdx: number | null;
  setActiveGridCellIdx: (idx: number | null) => void;
  toolMode: ToolMode;
  setToolMode: (m: ToolMode) => void;
  showSafeZone: boolean;
  setShowSafeZone: (v: boolean) => void;
  bypassFilters: boolean;
  setBypassFilters: (v: boolean) => void;
  storyPreviewOpen: boolean;
  setStoryPreviewOpen: (v: boolean) => void;
  panoramaMode: boolean;
  setPanoramaMode: (v: boolean) => void;
  feedPlannerOpen: boolean;
  setFeedPlannerOpen: (v: boolean) => void;
  captionData: ProjectCaptionData;
  updateCaptionData: (patch: Partial<ProjectCaptionData>) => void;
  zoom: number;
  setZoom: (z: number) => void;
  activeTab: InspectorTab;
  setActiveTab: (t: InspectorTab) => void;
  brand: BrandKit;
  updateBrand: (patch: Partial<BrandKit>) => void;
  brush: BrushConfig;
  updateBrush: (patch: Partial<BrushConfig>) => void;
  demoPhotos: DemoPhotoItem[];
  stickers: SavedSticker[];
  userTemplates: UserTemplate[];
  quickEditLayerId: string | null;
  setQuickEditLayerId: (id: string | null) => void;
  lastSampledColor: string | null;
  applySampledColor: (hex: string) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;

  // Reels / Stories Motion & Video Export
  isPlayingAnim: boolean;
  animPlayNonce: number;
  animTotalDuration: number;
  hasAnimatedText: boolean;
  timelineOpen: boolean;
  setTimelineOpen: (v: boolean) => void;
  scrubTimeSec: number | null;
  setScrubTimeSec: (t: number | null) => void;
  isExportingVideo: boolean;
  videoExportProgress: number;
  videoExportLabel: string;
  playAnimations: () => void;
  stopAnimations: () => void;
  exportStoryVideo: (scope?: 'current' | 'all') => Promise<void>;

  // Multi-Format Canvas & Audio Soundtrack
  canvasFormat: CanvasFormatId;
  canvasFormatSpec: CanvasFormatSpec;
  changeCanvasFormat: (nextFormat: CanvasFormatId) => void;
  projectAudio: ProjectAudioConfig | null;
  uploadProjectAudio: (file: File) => Promise<void>;
  updateProjectAudio: (patch: Partial<ProjectAudioConfig>) => void;
  removeProjectAudio: () => void;

  // Brand Kit Pro (Logo PNG + 1-Click Harmonize) & Style Copy/Paste
  uploadBrandLogo: (file: File) => Promise<void>;
  removeBrandLogo: () => void;
  insertBrandWatermark: () => void;
  applyBrandKitToCurrentStory: () => void;
  saveSelectedLayerStyleToBrand: (name: string, kind?: SavedBrandStyleKind) => void;
  applySavedBrandStyle: (styleId: string) => void;
  deleteSavedBrandStyle: (styleId: string) => void;
  copiedLayerStyle: CopiedLayerStyle | null;
  copiedStoryStyle: CopiedStoryStyle | null;
  copyLayerStyle: (layerId: string) => void;
  pasteLayerStyle: (layerId: string) => void;
  copyStoryStyle: () => void;
  pasteStoryStyle: () => void;
  applyStoryStyleToAll: () => void;
  styleSyncModalOpen: boolean;
  setStyleSyncModalOpen: (v: boolean) => void;
  applyVisualStandardization: (
    options: PageStyleSyncOptions
  ) => Promise<{ ok: boolean; updatedCount: number; error?: string }>;

  // Multi-Project Library & Magic Cutout Modal
  projects: ProjectRecord[];
  activeProjectId: string;
  activeProjectName: string;
  projectsModalOpen: boolean;
  setProjectsModalOpen: (v: boolean) => void;
  reuseModalProjectId: string | null;
  setReuseModalProjectId: (id: string | null) => void;
  createNewProject: (name?: string) => Promise<void>;
  switchProject: (projectId: string, projectOverride?: ProjectRecord) => Promise<boolean>;
  duplicateProject: (projectId: string) => Promise<void>;
  reuseProject: (
    sourceProjectId: string,
    options: ReuseProjectOptions & { openAfterCreate?: boolean }
  ) => Promise<PersistReuseProjectResult>;
  renameProject: (projectId: string, name: string) => Promise<void>;
  deleteProject: (projectId: string) => Promise<void>;
  magicCutoutLayerId: string | null;
  setMagicCutoutLayerId: (id: string | null) => void;
  applyCutoutToLayer: (
    layerId: string,
    pngDataUrl: string,
    width: number,
    height: number,
    saveToStickers: boolean
  ) => Promise<void>;

  // History
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;
  commitHistory: () => void;

  // Multi-story sequencer
  selectStory: (id: string) => void;
  addStory: () => void;
  duplicateStory: (id: string) => void;
  renameStory: (id: string, name: string) => void;
  deleteStory: (id: string) => void;
  updateCurrentStory: (updater: (story: StoryDoc) => StoryDoc, commit?: boolean) => void;

  // Layers & Grouping
  selectLayer: (id: string | null, opts?: { additive?: boolean }) => void;
  groupSelectedLayers: () => void;
  ungroupSelectedLayers: () => void;
  moveLayersPositions: (updates: Array<{ id: string; x: number; y: number }>, commit?: boolean) => void;
  updateLayer: (id: string, updater: (layer: StudioLayer) => StudioLayer, commit?: boolean) => void;
  addImageLayer: (assetId: string, name?: string, opts?: Partial<ImageLayer>) => void;
  addBeforeAfterLayer: (opts?: Partial<BeforeAfterLayer>) => void;
  addGridLayer: (preset: GridPreset) => void;
  addWidgetLayer: (widgetType: WidgetType, opts?: Partial<WidgetLayer>) => void;
  addShapeLayer: (shapeKind: VectorShapeKind, opts?: Partial<ShapeLayer>) => void;
  addStickerTextLayer: (opts: Partial<StickerTextLayer> & { text: string }) => void;
  addBrushLayer: (layer: StudioLayer) => void;
  deleteLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  cloneLayerForAltDrag: (id: string) => StudioLayer | null;
  alignLayer: (id: string, align: LayerAlignMode) => void;
  moveLayerIndex: (id: string, direction: 'up' | 'down') => void;
  reorderLayer: (fromId: string, toId: string) => void;
  clearBrushLayers: () => void;

  // Templates, Visual Library & Quick Create
  templateLibraryOpen: boolean;
  setTemplateLibraryOpen: (open: boolean) => void;
  saveTemplateModalOpen: boolean;
  setSaveTemplateModalOpen: (open: boolean) => void;
  quickCreateOpen: boolean;
  setQuickCreateOpen: (open: boolean) => void;
  exportModalOpen: boolean;
  setExportModalOpen: (open: boolean) => void;
  applyBuiltInTemplate: (
    id: BuiltInTemplateId,
    opts?: { mode?: 'replace' | 'new-story'; includeBrandLogo?: boolean }
  ) => void;
  createBlankStory: (mode?: 'replace' | 'new-story') => void;
  applyQuickCreateStory: (story: StoryDoc, mode?: 'replace' | 'new-story') => void;
  applyQuickCreateStories: (
    rawStories: StoryDoc[],
    sourceFormat?: CanvasFormatId,
    mode?: 'replace' | 'new-story' | 'new-project',
    options?: { reuseProjectId?: string }
  ) => Promise<{ ok: boolean; error?: string; orphanProjectId?: string; rollbackFailed?: boolean }>;
  replaceImageLayerPhoto: (layerId: string, file: File) => Promise<boolean>;
  applySequencePack: (
    packId: SequencePackId,
    opts?: { mode?: 'replace' | 'add-pages'; includeBrandLogo?: boolean }
  ) => void;
  applyCarouselAutoBadges: (mode: 'both' | 'numbers' | 'arrows' | 'clear') => void;
  saveCurrentAsTemplate: (
    name: string,
    options?: { scope?: 'current' | 'all'; category?: string; description?: string }
  ) => Promise<{ ok: boolean; error?: string; template?: UserTemplate }>;
  renameUserTemplate: (
    id: string,
    name: string,
    updates?: { category?: string; description?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  applyUserTemplate: (
    tpl: UserTemplate,
    options?: {
      mode?: 'replace' | 'add-pages' | 'new-project';
      targetFormat?: CanvasFormatId;
      prepMode?: ReusePrepMode;
      cleanFields?: CleanableFieldKey[];
      selectedCleanLayerIds?: string[];
      reuseProjectId?: string;
    }
  ) => Promise<{ ok: boolean; error?: string; orphanProjectId?: string; rollbackFailed?: boolean }>;
  deleteUserTemplate: (id: string) => Promise<{ ok: boolean; error?: string }>;

  // Sticker library
  savePngToLibrary: (dataUrl: string, name: string, category: StickerCategory, width: number, height: number) => Promise<SavedSticker>;
  toggleStickerFavorite: (id: string) => Promise<void>;
  deleteSavedSticker: (id: string) => Promise<void>;
  generateBatchStickers: (lines: string[], effect: TextEffectStyle) => Promise<number>;

  // Persistence & Export
  saveNow: () => Promise<void>;
  exportStoryHD: () => void;
  exportAllStoriesZip: () => Promise<void>;
  exportCarouselStripPng: () => void;
  exportMultiFormatZip: () => Promise<void>;
  renderStoryToOffscreenCanvas: (story: StoryDoc, formatOverride?: CanvasFormatId) => HTMLCanvasElement;
  triggerBlobDownload: (blob: Blob, fileName: string) => void;
  shareCurrentStory: () => Promise<void>;
  copyCurrentStoryPng: () => Promise<void>;
  exportIsolatedLayerPng: (layerId: string, mode: 'copy' | 'download') => Promise<void>;
  exportCurrentProjectJson: () => Promise<void>;
  importProjectJson: (file: File) => Promise<boolean>;
  exportFullBackupJson: () => Promise<void>;
  importFullBackupJson: (file: File) => Promise<void>;
  pendingRestoreBackup: {
    normalized: NormalizedBackupData;
    fileName: string;
    summary: BackupSummary;
    existingProjectsCount: number;
  } | null;
  confirmRestoreFullBackup: () => Promise<void>;
  cancelRestoreFullBackup: () => void;
  pendingIncompleteExport: {
    kind: 'single-project' | 'full-backup';
    fileName: string;
    label: string;
    payload: Record<string, unknown>;
    missingAssetIds: string[];
  } | null;
  confirmIncompleteExport: () => void;
  cancelIncompleteExport: () => void;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  saveErrorMessage: string | null;
  reportStorageError: (err: unknown) => void;
  extractPaletteFromCurrentStory: () => void;
  extractedPhotoPalette: [string, string, string, string, string] | null;
  extractPaletteFromAsset: (assetId: string, applyDirectly?: boolean) => Promise<void>;
  updateReelsCaptions: (patch: Partial<ReelsCaptionsConfig>, commit?: boolean) => void;
  updateProjectSchedule: (
    projectId: string,
    patch: { editorialStatus?: EditorialStatus; scheduledDate?: string; scheduledTime?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  autoFixStoryAudit: (action: 'fix-contrast' | 'fix-safe-zone') => void;
}

const StudioContext = createContext<StudioContextValue | null>(null);

function clone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export const StudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [ready, setReady] = useState(false);
  const [assetRevision, setAssetRevision] = useState(0);
  const [stories, setStories] = useState<StoryDoc[]>([createDefaultStory('Story 1')]);
  const [currentStoryId, setCurrentStoryId] = useState<string>('');
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(null);
  const [selectedLayerIds, setSelectedLayerIds] = useState<string[]>([]);
  const [activeGridCellIdx, setActiveGridCellIdx] = useState<number | null>(null);
  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [showSafeZone, setShowSafeZone] = useState(false);
  const [bypassFilters, setBypassFilters] = useState(false);
  const [storyPreviewOpen, setStoryPreviewOpen] = useState(false);
  const [panoramaMode, setPanoramaMode] = useState(false);
  const [feedPlannerOpen, setFeedPlannerOpen] = useState(false);
  const [captionData, setCaptionData] = useState<ProjectCaptionData>(DEFAULT_CAPTION);
  const [zoom, setZoom] = useState(1);
  const [activeTab, setActiveTab] = useState<InspectorTab>('modelos');
  const [brand, setBrand] = useState<BrandKit>(DEFAULT_BRAND);
  const [brush, setBrush] = useState<BrushConfig>(DEFAULT_BRUSH);
  const [demoPhotos, setDemoPhotos] = useState<DemoPhotoItem[]>([]);
  const [stickers, setStickers] = useState<SavedSticker[]>([]);
  const [userTemplates, setUserTemplates] = useState<UserTemplate[]>([]);
  const [quickEditLayerId, setQuickEditLayerId] = useState<string | null>(null);
  const [lastSampledColor, setLastSampledColor] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isPlayingAnim, setIsPlayingAnim] = useState(false);
  const [animPlayNonce, setAnimPlayNonce] = useState(0);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [scrubTimeSec, setScrubTimeSec] = useState<number | null>(null);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [videoExportProgress, setVideoExportProgress] = useState(0);
  const [videoExportLabel, setVideoExportLabel] = useState('');
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [activeProjectId, setActiveProjectId] = useState<string>('');
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);
  const [reuseModalProjectId, setReuseModalProjectId] = useState<string | null>(null);
  const [styleSyncModalOpen, setStyleSyncModalOpen] = useState(false);
  const reuseInFlightRef = useRef(false);
  const [magicCutoutLayerId, setMagicCutoutLayerId] = useState<string | null>(null);
  const [canvasFormat, setCanvasFormat] = useState<CanvasFormatId>('story-9-16');
  const [projectAudio, setProjectAudio] = useState<ProjectAudioConfig | null>(null);
  const [copiedLayerStyle, setCopiedLayerStyle] = useState<CopiedLayerStyle | null>(null);
  const [copiedStoryStyle, setCopiedStoryStyle] = useState<CopiedStoryStyle | null>(null);
  const [extractedPhotoPalette, setExtractedPhotoPalette] = useState<
    [string, string, string, string, string] | null
  >(null);
  const [pendingRestoreBackup, setPendingRestoreBackup] = useState<{
    normalized: NormalizedBackupData;
    fileName: string;
    summary: BackupSummary;
    existingProjectsCount: number;
  } | null>(null);
  const [pendingIncompleteExport, setPendingIncompleteExport] = useState<{
    kind: 'single-project' | 'full-backup';
    fileName: string;
    label: string;
    payload: Record<string, unknown>;
    missingAssetIds: string[];
  } | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveErrorMessage, setSaveErrorMessage] = useState<string | null>(null);
  const [templateLibraryOpen, setTemplateLibraryOpen] = useState(false);
  const [saveTemplateModalOpen, setSaveTemplateModalOpen] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  const canvasFormatSpec = useMemo(() => getCanvasFormatSpec(canvasFormat), [canvasFormat]);

  const setSelectionIds = useCallback((ids: string[]) => {
    const unique = Array.from(new Set(ids));
    setSelectedLayerIds(unique);
    setSelectedLayerId(unique[0] || null);
  }, []);

  const historyRef = useRef<string[]>([]);
  const historyIdxRef = useRef<number>(-1);
  const [historyMeta, setHistoryMeta] = useState({ idx: -1, len: 0 });
  const toastTimerRef = useRef<number | null>(null);
  const autoSaveTimerRef = useRef<number | null>(null);
  const saveSeqRef = useRef<number>(0);
  const projectSaveQueueRef = useRef<ProjectSaveQueue>(new ProjectSaveQueue());
  const saveTrackerRef = useRef<SaveStatusTracker>(new SaveStatusTracker());

  const beginTrackedSave = useCallback((scopeKey: string) => {
    const { opId, snapshot } = saveTrackerRef.current.beginOp(scopeKey);
    setSaveStatus(snapshot.status);
    setSaveErrorMessage(snapshot.errorMessage);
    return opId;
  }, []);

  const finishTrackedSave = useCallback(
    (opId: number, scopeKey: string, res: { ok: boolean; error?: string }) => {
      const snapshot = saveTrackerRef.current.finishOp(opId, scopeKey, res);
      setSaveStatus(snapshot.status);
      setSaveErrorMessage(snapshot.errorMessage);
      return snapshot;
    },
    []
  );

  const stateRef = useRef({
    stories,
    currentStoryId,
    selectedLayerId,
    selectedLayerIds,
    brand,
    canvasFormat,
    projectAudio,
    captionData,
    storyPreviewOpen,
    projectsModalOpen,
    feedPlannerOpen,
    magicCutoutLayerId,
    activeProjectId,
    projects,
    stickers,
    userTemplates,
  });
  stateRef.current = {
    stories,
    currentStoryId,
    selectedLayerId,
    selectedLayerIds,
    brand,
    canvasFormat,
    projectAudio,
    captionData,
    storyPreviewOpen,
    projectsModalOpen,
    feedPlannerOpen,
    magicCutoutLayerId,
    activeProjectId,
    projects,
    stickers,
    userTemplates,
  };

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMessage(null), 3200);
  }, []);

  const reportStorageError = useCallback(
    (err: unknown) => {
      const msg =
        err instanceof StoragePersistenceError
          ? err.message
          : err instanceof Error
          ? err.message
          : typeof err === 'string'
          ? err
          : 'Falha ao salvar dados no dispositivo.';
      setSaveStatus('error');
      setSaveErrorMessage(msg);
      showToast(`Erro ao salvar: ${msg}`);
    },
    [showToast]
  );

  const pushSnapshot = useCallback((st: StoryDoc[], curId: string, selId: string | null) => {
    const snap = JSON.stringify({ stories: st, currentStoryId: curId, selectedLayerId: selId } satisfies HistorySnapshot);
    if (historyRef.current[historyIdxRef.current] === snap) return;
    if (historyIdxRef.current < historyRef.current.length - 1) {
      historyRef.current = historyRef.current.slice(0, historyIdxRef.current + 1);
    }
    historyRef.current.push(snap);
    if (historyRef.current.length > 40) {
      historyRef.current.shift();
    }
    historyIdxRef.current = historyRef.current.length - 1;
    setHistoryMeta({ idx: historyIdxRef.current, len: historyRef.current.length });
  }, []);

  const commitHistory = useCallback(() => {
    const s = stateRef.current;
    pushSnapshot(s.stories, s.currentStoryId, s.selectedLayerId);
  }, [pushSnapshot]);

  // Listen for async image hydration & persistence errors from AssetStore
  useEffect(() => {
    const unsubImg = assetStore.subscribe(() => setAssetRevision((v) => v + 1));
    const unsubErr = assetStore.subscribePersistenceErrors((err) => {
      reportStorageError(err);
    });
    return () => {
      unsubImg();
      unsubErr();
    };
  }, [reportStorageError]);

  // Boot: Hydrate IndexedDB + Local Demo Photos + Seed Starter Stickers
  useEffect(() => {
    let alive = true;
    (async () => {
      await assetStore.hydrateAllFromDB();
      const demos = await initLocalDemoPhotos();
      if (!alive) return;
      setDemoPhotos(demos);

      const [savedWs, savedStickers, savedTpls, savedProjects] = await Promise.all([
        loadWorkspaceDB(),
        loadAllStickersDB(),
        loadAllTemplatesDB(),
        loadAllProjectsDB(),
      ]);

      if (!alive) return;

      let initBrand = DEFAULT_BRAND;
      let initStories: StoryDoc[];
      let initCurrentId: string;
      let initFormat: CanvasFormatId = 'story-9-16';
      let initAudio: ProjectAudioConfig | null = null;
      let initCaption: ProjectCaptionData = { ...DEFAULT_CAPTION };
      let initProjects: ProjectRecord[] = [...savedProjects];
      let initProjectId = '';

      if (savedWs && Array.isArray(savedWs.stories) && savedWs.stories.length > 0) {
        initBrand = { ...DEFAULT_BRAND, ...(savedWs.brand || {}) };
        initStories = savedWs.stories;
        initCurrentId = savedWs.stories.some((s) => s.id === savedWs.currentStoryId)
          ? savedWs.currentStoryId
          : savedWs.stories[0].id;
        initFormat = savedWs.canvasFormat || 'story-9-16';
        initAudio = savedWs.audio || null;
        if (savedWs.captionData) initCaption = { ...DEFAULT_CAPTION, ...savedWs.captionData };
      } else {
        const base = createDefaultStory('Story 1 · Rotina');
        const built = buildTemplateStory('rotina', base, demos, initBrand);
        initStories = [built];
        initCurrentId = built.id;
      }

      if (initProjects.length === 0) {
        const now = Date.now();
        const firstProj: ProjectRecord = {
          id: `proj_${now}`,
          name: 'Campanha Principal',
          canvasFormat: initFormat,
          audio: initAudio ? clone(initAudio) : null,
          captionData: clone(initCaption),
          stories: clone(initStories),
          currentStoryId: initCurrentId,
          brand: clone(initBrand),
          createdAt: now,
          updatedAt: now,
        };
        const saveFirstRes = await saveProjectDB(firstProj);
        if (!saveFirstRes.ok) {
          reportStorageError(saveFirstRes.error);
        }
        initProjects = [firstProj];
        initProjectId = firstProj.id;
      } else {
        const matched = initProjects.find((p) => p.id === savedWs?.activeProjectId) || initProjects[0];
        initProjectId = matched.id;
        if (matched.canvasFormat && !savedWs?.canvasFormat) initFormat = matched.canvasFormat;
        if (matched.audio && !savedWs?.audio) initAudio = matched.audio;
        if (matched.captionData && !savedWs?.captionData) initCaption = { ...DEFAULT_CAPTION, ...matched.captionData };
        // Keep active workspace synced with active project
        if (!savedWs?.stories?.length && matched.stories?.length) {
          initStories = matched.stories;
          initCurrentId = matched.stories.some((s) => s.id === matched.currentStoryId)
            ? matched.currentStoryId
            : matched.stories[0].id;
          initBrand = { ...DEFAULT_BRAND, ...(matched.brand || {}) };
          initFormat = matched.canvasFormat || 'story-9-16';
          initAudio = matched.audio || null;
          initCaption = { ...DEFAULT_CAPTION, ...(matched.captionData || {}) };
        }
      }

      // Seed starter stickers if library is empty
      let finalStickers = [...savedStickers];
      if (finalStickers.length === 0) {
        const seeds: Array<{ text: string; effect: TextEffectStyle; cat: StickerCategory; ci: number }> = [
          { text: 'BOM DIA', effect: 'diecut', cat: 'Rotina', ci: 0 },
          { text: 'FOCO NO PROCESSO', effect: 'highlight', cat: 'Rotina', ci: 1 },
          { text: 'NOVIDADE NO AR', effect: 'pill', cat: 'Negócios', ci: 0 },
          { text: '100% FEITO', effect: 'neon', cat: 'Frases', ci: 2 },
        ];
        try {
          for (const seed of seeds) {
            const rendered = renderTextStickerToPng(seed.text, seed.effect, initBrand, seed.ci);
            const assetId = await assetStore.registerAsset(rendered.dataUrl, seed.text);
            const rec: SavedSticker = {
              id: `stk_lib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              name: seed.text,
              assetId,
              category: seed.cat,
              favorite: seed.ci === 0,
              createdAt: Date.now(),
              width: rendered.width,
              height: rendered.height,
            };
            const stRes = await saveStickerDB(rec);
            if (!stRes.ok) throw new Error(stRes.error);
            finalStickers.push(rec);
          }
        } catch (err) {
          reportStorageError(err);
        }
      }

      // Seed ready-made Geométricas & Badges IG packs once into the local IndexedDB library
      const seededGeoIgKey = 'storylab_seeded_geo_ig_v1';
      let alreadySeededGeoIg = false;
      try {
        alreadySeededGeoIg = window.localStorage.getItem(seededGeoIgKey) === '1';
      } catch {
        alreadySeededGeoIg = false;
      }
      const hasGeoOrIg = finalStickers.some((s) => s.category === 'Geométricas' || s.category === 'Badges IG');
      if (!alreadySeededGeoIg && !hasGeoOrIg) {
        const packIds: Array<{ id: string; cat: StickerCategory; fav?: boolean }> = [
          { id: 'geo_arco_editorial', cat: 'Geométricas', fav: true },
          { id: 'geo_anel_duplo', cat: 'Geométricas' },
          { id: 'geo_hexagono', cat: 'Geométricas' },
          { id: 'geo_estrela_12', cat: 'Geométricas' },
          { id: 'geo_bauhaus', cat: 'Geométricas' },
          { id: 'ig_verificado', cat: 'Badges IG', fav: true },
          { id: 'ig_ao_vivo', cat: 'Badges IG', fav: true },
          { id: 'ig_melhores_amigos', cat: 'Badges IG' },
          { id: 'ig_novo_post', cat: 'Badges IG' },
          { id: 'ig_link_sticker', cat: 'Badges IG' },
          { id: 'ig_audio_original', cat: 'Badges IG' },
        ];
        const accentColor = initBrand.colors[0] || '#845EF7';
        try {
          for (const item of packIds) {
            const def = STORYLABS_STICKER_CATALOG.find((d) => d.id === item.id);
            if (!def) continue;
            const rendered = renderCatalogSticker(def, '#FFFFFF', accentColor);
            const assetId = await assetStore.registerAsset(rendered.dataUrl, def.name);
            const rec: SavedSticker = {
              id: `stk_pack_${def.id}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              name: def.name,
              assetId,
              category: item.cat,
              favorite: Boolean(item.fav),
              createdAt: Date.now(),
              width: rendered.width,
              height: rendered.height,
            };
            const stRes = await saveStickerDB(rec);
            if (!stRes.ok) throw new Error(stRes.error);
            finalStickers.push(rec);
          }
          try {
            window.localStorage.setItem(seededGeoIgKey, '1');
          } catch {
            // ignore flag write failure
          }
        } catch (err) {
          reportStorageError(err);
        }
      }

      if (!alive) return;
      setProjects(initProjects);
      setActiveProjectId(initProjectId);
      setCanvasFormat(initFormat);
      setProjectAudio(initAudio);
      setCaptionData(initCaption);
      setBrand(initBrand);
      setStories(initStories);
      setCurrentStoryId(initCurrentId);
      setStickers(finalStickers);
      setUserTemplates(savedTpls);
      pushSnapshot(initStories, initCurrentId, null);

      if (document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {
          // ignore
        }
      }
      setReady(true);
      setAssetRevision((v) => v + 1);
    })();
    return () => {
      alive = false;
    };
  }, [pushSnapshot]);

  // Debounced auto-save to IndexedDB (Workspace + Active Project) with real error propagation
  useEffect(() => {
    if (!ready) return;
    if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = window.setTimeout(() => {
      const seq = ++saveSeqRef.current;
      const capturedActiveId = stateRef.current.activeProjectId;
      const capturedStories = clone(stateRef.current.stories);
      const capturedCurrentStoryId = stateRef.current.currentStoryId;
      const capturedBrand = clone(stateRef.current.brand);
      const capturedFormat = stateRef.current.canvasFormat;
      const capturedAudio = stateRef.current.projectAudio
        ? clone(stateRef.current.projectAudio)
        : null;
      const capturedCaption = clone(stateRef.current.captionData);

      const targetProjectId = capturedActiveId || '__workspace__';
      const opId = beginTrackedSave(targetProjectId);

      projectSaveQueueRef.current
        .enqueue(targetProjectId, async () => {
          if (seq !== saveSeqRef.current && capturedActiveId === stateRef.current.activeProjectId) {
            finishTrackedSave(opId, targetProjectId, { ok: true });
            return;
          }
          try {
            const snap = buildActiveProjectSnapshot({
              activeProjectId: capturedActiveId,
              projects: stateRef.current.projects,
              stories: capturedStories,
              currentStoryId: capturedCurrentStoryId,
              brand: capturedBrand,
              canvasFormat: capturedFormat,
              projectAudio: capturedAudio,
              captionData: capturedCaption,
            });

            const isStillActive = capturedActiveId === stateRef.current.activeProjectId;
            const wsRes = isStillActive
              ? await saveWorkspaceDB(snap.workspace)
              : { ok: true as const };
            const projRes = snap.updatedProject
              ? await saveProjectDB(snap.updatedProject)
              : { ok: true as const };

            const ok = wsRes.ok && projRes.ok;
            const errMsg =
              (!projRes.ok && 'error' in projRes && projRes.error) ||
              (!wsRes.ok && 'error' in wsRes && wsRes.error) ||
              undefined;

            if (ok && snap.updatedProject) {
              const savedProj = snap.updatedProject;
              const nextList = stateRef.current.projects.map((p) =>
                p.id === savedProj.id ? savedProj : p
              );
              stateRef.current.projects = nextList;
              setProjects((prev) => prev.map((p) => (p.id === savedProj.id ? savedProj : p)));
            }

            finishTrackedSave(opId, targetProjectId, { ok, error: errMsg });
            if (!ok) {
              showToast(
                `Erro no salvamento automático: ${errMsg || 'Falha ao salvar alterações no armazenamento local.'}`
              );
            }
          } catch (err) {
            const msg =
              err instanceof Error ? err.message : 'Falha ao salvar alterações no armazenamento local.';
            finishTrackedSave(opId, targetProjectId, { ok: false, error: msg });
            reportStorageError(err);
          }
        })
        .catch((err) => {
          const msg =
            err instanceof Error ? err.message : 'Falha ao salvar alterações no armazenamento local.';
          finishTrackedSave(opId, targetProjectId, { ok: false, error: msg });
          reportStorageError(err);
        });
    }, 650);
    return () => {
      if (autoSaveTimerRef.current) window.clearTimeout(autoSaveTimerRef.current);
    };
  }, [ready, stories, currentStoryId, brand, activeProjectId, canvasFormat, projectAudio, captionData, beginTrackedSave, finishTrackedSave, reportStorageError, showToast]);

  const currentStory = useMemo(
    () => stories.find((s) => s.id === currentStoryId) || stories[0],
    [stories, currentStoryId]
  );

  const selectedLayer = useMemo(
    () => currentStory?.layers.find((l) => l.id === selectedLayerId) || null,
    [currentStory, selectedLayerId]
  );

  const { hasAnimatedText, animTotalDuration } = useMemo(() => {
    let found = Boolean(currentStory?.reelsCaptions?.enabled && currentStory.reelsCaptions.cues.length > 0);
    if (!found) {
      for (const l of currentStory?.layers || []) {
        if (!l.visible) continue;
        if (l.animation && l.animation.type !== 'none') {
          found = true;
          break;
        }
        if (l.type === 'image' && l.kenBurns && l.kenBurns !== 'none') {
          found = true;
          break;
        }
        if (l.type === 'before-after' && l.animateSweep) {
          found = true;
          break;
        }
      }
    }
    return {
      hasAnimatedText: found,
      animTotalDuration: currentStory ? computeStoryDurationSec(currentStory) : 5.0,
    };
  }, [currentStory]);

  const playAnimations = useCallback(() => {
    setScrubTimeSec(null);
    setIsPlayingAnim(true);
    setAnimPlayNonce((n) => n + 1);
    const audio = stateRef.current.projectAudio;
    const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
    const dur = cur ? computeStoryDurationSec(cur) : 5.0;
    if (audio && audio.enabled) {
      startAudioPreview(audio, 0, dur);
    }
  }, []);

  const stopAnimations = useCallback(() => {
    setIsPlayingAnim(false);
    setScrubTimeSec(null);
    stopAudioPreview();
  }, []);

  useEffect(() => {
    if (!isPlayingAnim) stopAudioPreview();
  }, [isPlayingAnim]);

  useEffect(() => {
    return () => stopAudioPreview();
  }, []);

  const undo = useCallback(() => {
    if (historyIdxRef.current <= 0) return;
    historyIdxRef.current -= 1;
    const parsed = JSON.parse(historyRef.current[historyIdxRef.current]) as HistorySnapshot;
    setStories(parsed.stories);
    setCurrentStoryId(parsed.currentStoryId);
    setSelectionIds(parsed.selectedLayerId ? [parsed.selectedLayerId] : []);
    setHistoryMeta({ idx: historyIdxRef.current, len: historyRef.current.length });
    showToast('Ação desfeita');
  }, [setSelectionIds, showToast]);

  const redo = useCallback(() => {
    if (historyIdxRef.current >= historyRef.current.length - 1) return;
    historyIdxRef.current += 1;
    const parsed = JSON.parse(historyRef.current[historyIdxRef.current]) as HistorySnapshot;
    setStories(parsed.stories);
    setCurrentStoryId(parsed.currentStoryId);
    setSelectionIds(parsed.selectedLayerId ? [parsed.selectedLayerId] : []);
    setHistoryMeta({ idx: historyIdxRef.current, len: historyRef.current.length });
    showToast('Ação refeita');
  }, [setSelectionIds, showToast]);

  const groupSelectedLayers = useCallback(() => {
    const ids = stateRef.current.selectedLayerIds;
    if (ids.length < 2) {
      showToast('Segure Shift e clique em 2 ou mais camadas para agrupar.');
      return;
    }
    const gid = `grp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    const idSet = new Set(ids);
    setStories((prev) => {
      const next = prev.map((st) =>
        st.id === stateRef.current.currentStoryId
          ? {
              ...st,
              layers: st.layers.map((l) => (idSet.has(l.id) ? ({ ...l, groupId: gid } as StudioLayer) : l)),
            }
          : st
      );
      pushSnapshot(next, stateRef.current.currentStoryId, ids[0]);
      return next;
    });
    showToast(`${ids.length} camadas agrupadas (Ctrl+G)!`);
  }, [pushSnapshot, showToast]);

  const ungroupSelectedLayers = useCallback(() => {
    const ids = stateRef.current.selectedLayerIds;
    const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
    if (!cur || ids.length === 0) return;
    const targetGroups = new Set<string>();
    cur.layers.forEach((l) => {
      if (ids.includes(l.id) && l.groupId) targetGroups.add(l.groupId);
    });
    if (targetGroups.size === 0) {
      showToast('As camadas selecionadas não estão agrupadas.');
      return;
    }
    setStories((prev) => {
      const next = prev.map((st) =>
        st.id === stateRef.current.currentStoryId
          ? {
              ...st,
              layers: st.layers.map((l) =>
                l.groupId && targetGroups.has(l.groupId) ? ({ ...l, groupId: undefined } as StudioLayer) : l
              ),
            }
          : st
      );
      pushSnapshot(next, stateRef.current.currentStoryId, ids[0]);
      return next;
    });
    setSelectionIds(ids[0] ? [ids[0]] : []);
    showToast('Grupo desfeito (Ctrl+Shift+G)');
  }, [pushSnapshot, setSelectionIds, showToast]);

  // Global keyboard shortcuts (Undo/Redo, Group/Ungroup, Duplicate, Delete, Arrow Nudge, Layer Order, Lock, Safe Zone, Preview)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) {
        return;
      }

      const key = e.key;
      const lower = key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      if (key === 'Escape') {
        if (stateRef.current.magicCutoutLayerId) {
          setMagicCutoutLayerId(null);
          return;
        }
        if (stateRef.current.feedPlannerOpen) {
          setFeedPlannerOpen(false);
          return;
        }
        if (stateRef.current.projectsModalOpen) {
          setProjectsModalOpen(false);
          return;
        }
        if (stateRef.current.storyPreviewOpen) {
          setStoryPreviewOpen(false);
          return;
        }
        setSelectionIds([]);
        setActiveGridCellIdx(null);
        setToolMode('select');
        return;
      }

      // Pause editor shortcuts while modals are open
      if (
        stateRef.current.storyPreviewOpen ||
        stateRef.current.projectsModalOpen ||
        stateRef.current.feedPlannerOpen ||
        stateRef.current.magicCutoutLayerId
      ) {
        return;
      }

      if (mod && lower === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && lower === 'y') {
        e.preventDefault();
        redo();
        return;
      }

      if (mod && lower === 'g') {
        e.preventDefault();
        if (e.shiftKey) ungroupSelectedLayers();
        else groupSelectedLayers();
        return;
      }

      const selId = stateRef.current.selectedLayerId;
      const selIds = stateRef.current.selectedLayerIds;
      const curStory = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      const selLayer = curStory?.layers.find((l) => l.id === selId) || null;

      if (mod && lower === 'd' && selLayer) {
        e.preventDefault();
        const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
        const copy = {
          ...clone(selLayer),
          id: `dup_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          groupId: undefined,
          name: `${selLayer.name} (cópia)`,
          x: Math.min(spec.width - 60, selLayer.x + 36),
          y: Math.min(spec.height - 60, selLayer.y + 36),
        };
        setStories((prev) => {
          const next = prev.map((st) =>
            st.id === stateRef.current.currentStoryId ? { ...st, layers: [...st.layers, copy] } : st
          );
          pushSnapshot(next, stateRef.current.currentStoryId, copy.id);
          return next;
        });
        setSelectionIds([copy.id]);
        showToast('Camada duplicada (Ctrl+D)');
        return;
      }

      if ((key === 'Delete' || key === 'Backspace') && selIds.length > 0 && curStory) {
        e.preventDefault();
        const delSet = new Set(
          curStory.layers.filter((l) => selIds.includes(l.id) && !l.locked).map((l) => l.id)
        );
        if (delSet.size === 0) {
          showToast('Camada travada. Destrave (L) para excluir.');
          return;
        }
        setStories((prev) => {
          const next = prev.map((st) =>
            st.id === stateRef.current.currentStoryId
              ? { ...st, layers: st.layers.filter((l) => !delSet.has(l.id)) }
              : st
          );
          pushSnapshot(next, stateRef.current.currentStoryId, null);
          return next;
        });
        setSelectionIds([]);
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key) && selIds.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 24 : 4;
        const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
        const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
        const idSet = new Set(selIds);
        setStories((prev) => {
          const next = prev.map((st) =>
            st.id === stateRef.current.currentStoryId
              ? {
                  ...st,
                  layers: st.layers.map((l) =>
                    idSet.has(l.id) && !l.locked && l.type !== 'brush'
                      ? ({ ...l, x: l.x + dx, y: l.y + dy } as StudioLayer)
                      : l
                  ),
                }
              : st
          );
          pushSnapshot(next, stateRef.current.currentStoryId, selId);
          return next;
        });
        return;
      }

      if ((key === '[' || key === ']') && selLayer) {
        e.preventDefault();
        const dir = key === ']' ? 1 : -1;
        setStories((prev) => {
          const next = prev.map((st) => {
            if (st.id !== stateRef.current.currentStoryId) return st;
            const arr = [...st.layers];
            const idx = arr.findIndex((l) => l.id === selLayer.id);
            const targetIdx = idx + dir;
            if (idx === -1 || targetIdx < 0 || targetIdx >= arr.length) return st;
            [arr[idx], arr[targetIdx]] = [arr[targetIdx], arr[idx]];
            return { ...st, layers: arr };
          });
          pushSnapshot(next, stateRef.current.currentStoryId, selLayer.id);
          return next;
        });
        return;
      }

      if (!mod && lower === 'l' && selLayer) {
        e.preventDefault();
        const nextLocked = !selLayer.locked;
        setStories((prev) => {
          const next = prev.map((st) =>
            st.id === stateRef.current.currentStoryId
              ? {
                  ...st,
                  layers: st.layers.map((l) => (l.id === selLayer.id ? { ...l, locked: nextLocked } : l)),
                }
              : st
          );
          pushSnapshot(next, stateRef.current.currentStoryId, selLayer.id);
          return next;
        });
        showToast(nextLocked ? 'Camada travada (L)' : 'Camada destravada (L)');
        return;
      }

      if (!mod && lower === 'g') {
        e.preventDefault();
        setShowSafeZone((v) => !v);
        return;
      }

      if (!mod && lower === 'p') {
        e.preventDefault();
        setStoryPreviewOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo, groupSelectedLayers, ungroupSelectedLayers, setSelectionIds, pushSnapshot, showToast]);

  const updateCurrentStory = useCallback(
    (updater: (story: StoryDoc) => StoryDoc, commit = false) => {
      setStories((prev) => {
        const next = prev.map((st) => (st.id === stateRef.current.currentStoryId ? updater(st) : st));
        if (commit) pushSnapshot(next, stateRef.current.currentStoryId, stateRef.current.selectedLayerId);
        return next;
      });
    },
    [pushSnapshot]
  );

  const selectStory = useCallback((id: string) => {
    setCurrentStoryId(id);
    setSelectionIds([]);
    setActiveGridCellIdx(null);
    setIsPlayingAnim(false);
  }, [setSelectionIds]);

  const addStory = useCallback(() => {
    const fresh = createDefaultStory(`Story ${stateRef.current.stories.length + 1}`);
    const next = [...stateRef.current.stories, fresh];
    setStories(next);
    setCurrentStoryId(fresh.id);
    setSelectionIds([]);
    pushSnapshot(next, fresh.id, null);
    showToast(`${fresh.name} criado`);
  }, [pushSnapshot, setSelectionIds, showToast]);

  const duplicateStory = useCallback(
    (id: string) => {
      const src = stateRef.current.stories.find((s) => s.id === id);
      if (!src) return;
      const copy: StoryDoc = {
        ...clone(src),
        id: `story_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${src.name} (cópia)`,
      };
      const idx = stateRef.current.stories.findIndex((s) => s.id === id);
      const next = [...stateRef.current.stories];
      next.splice(idx + 1, 0, copy);
      setStories(next);
      setCurrentStoryId(copy.id);
      setSelectionIds([]);
      pushSnapshot(next, copy.id, null);
      showToast('Story duplicado');
    },
    [pushSnapshot, setSelectionIds, showToast]
  );

  const renameStory = useCallback(
    (id: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      setStories((prev) => {
        const next = prev.map((s) => (s.id === id ? { ...s, name: trimmed } : s));
        pushSnapshot(next, stateRef.current.currentStoryId, stateRef.current.selectedLayerId);
        return next;
      });
    },
    [pushSnapshot]
  );

  const deleteStory = useCallback(
    (id: string) => {
      if (stateRef.current.stories.length <= 1) {
        showToast('Mantenha pelo menos 1 Story na sequência.');
        return;
      }
      const next = stateRef.current.stories.filter((s) => s.id !== id);
      const nextId = stateRef.current.currentStoryId === id ? next[0].id : stateRef.current.currentStoryId;
      setStories(next);
      setCurrentStoryId(nextId);
      setSelectionIds([]);
      pushSnapshot(next, nextId, null);
      showToast('Story removido');
    },
    [pushSnapshot, setSelectionIds, showToast]
  );

  const selectLayer = useCallback(
    (id: string | null, opts?: { additive?: boolean }) => {
      if (!id) {
        setSelectionIds([]);
        setActiveGridCellIdx(null);
        return;
      }
      const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      const clicked = cur?.layers.find((l) => l.id === id);
      const groupPeers =
        clicked?.groupId && cur
          ? cur.layers.filter((l) => l.groupId === clicked.groupId && l.id !== id).map((l) => l.id)
          : [];
      const clickedBundle = [id, ...groupPeers];

      if (opts?.additive) {
        const currentIds = stateRef.current.selectedLayerIds;
        const alreadyIn = currentIds.includes(id);
        if (alreadyIn) {
          const remaining = currentIds.filter((x) => !clickedBundle.includes(x));
          setSelectionIds(remaining);
        } else {
          setSelectionIds([id, ...currentIds, ...groupPeers]);
        }
      } else {
        setSelectionIds(clickedBundle);
      }
    },
    [setSelectionIds]
  );

  const moveLayersPositions = useCallback(
    (updates: Array<{ id: string; x: number; y: number }>, commit = false) => {
      const map = new Map(updates.map((u) => [u.id, u]));
      setStories((prev) => {
        const next = prev.map((st) =>
          st.id === stateRef.current.currentStoryId
            ? {
                ...st,
                layers: st.layers.map((l) => {
                  const u = map.get(l.id);
                  return u ? ({ ...l, x: u.x, y: u.y } as StudioLayer) : l;
                }),
              }
            : st
        );
        if (commit) pushSnapshot(next, stateRef.current.currentStoryId, stateRef.current.selectedLayerId);
        return next;
      });
    },
    [pushSnapshot]
  );

  const updateLayer = useCallback(
    (id: string, updater: (layer: StudioLayer) => StudioLayer, commit = false) => {
      setStories((prev) => {
        const next = prev.map((st) =>
          st.id === stateRef.current.currentStoryId
            ? { ...st, layers: st.layers.map((l) => (l.id === id ? updater(l) : l)) }
            : st
        );
        if (commit) pushSnapshot(next, stateRef.current.currentStoryId, stateRef.current.selectedLayerId);
        return next;
      });
    },
    [pushSnapshot]
  );

  const addImageLayer = useCallback(
    (assetId: string, name = 'Foto', opts: Partial<ImageLayer> = {}) => {
      const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
      const layer: ImageLayer = {
        id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'image',
        name,
        assetId,
        x: spec.width / 2,
        y: spec.height / 2,
        w: 840,
        h: Math.min(1120, Math.round(spec.height * 0.72)),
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
        ...opts,
      };
      setStories((prev) => {
        const next = prev.map((st) =>
          st.id === stateRef.current.currentStoryId ? { ...st, layers: [...st.layers, layer] } : st
        );
        pushSnapshot(next, stateRef.current.currentStoryId, layer.id);
        return next;
      });
      setSelectionIds([layer.id]);
    },
    [pushSnapshot, setSelectionIds]
  );

  const addBeforeAfterLayer = useCallback(
    (opts: Partial<BeforeAfterLayer> = {}) => {
      const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
      const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      const existingImg = cur?.layers.find((l) => l.type === 'image') as ImageLayer | undefined;
      const firstPhoto = opts.beforeAssetId || existingImg?.assetId || demoPhotos[0]?.assetId || 'demo_cafe_manha';
      const secondPhoto =
        opts.afterAssetId ||
        demoPhotos.find((d) => d.assetId !== firstPhoto)?.assetId ||
        demoPhotos[1]?.assetId ||
        firstPhoto;

      const boxW = Math.round(spec.width * 0.84);
      const boxH = Math.round(spec.height * 0.52);
      const layer: BeforeAfterLayer = {
        id: `ba_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'before-after',
        name: 'Antes & Depois',
        x: spec.width / 2,
        y: spec.height / 2,
        w: boxW,
        h: boxH,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'float',
        shadowBlur: 28,
        visible: true,
        locked: false,
        beforeAssetId: firstPhoto,
        afterAssetId: secondPhoto,
        splitPercent: 50,
        orientation: 'vertical',
        beforeLabel: 'ANTES',
        afterLabel: 'DEPOIS',
        radius: 30,
        dividerColor: '#FFFFFF',
        animateSweep: true,
        ...opts,
      };
      setStories((prev) => {
        const next = prev.map((st) =>
          st.id === stateRef.current.currentStoryId ? { ...st, layers: [...st.layers, layer] } : st
        );
        pushSnapshot(next, stateRef.current.currentStoryId, layer.id);
        return next;
      });
      setSelectionIds([layer.id]);
      showToast('Moldura Antes & Depois adicionada — ajuste a linha divisória no painel!');
    },
    [demoPhotos, pushSnapshot, setSelectionIds, showToast]
  );

  const addGridLayer = useCallback(
    (preset: GridPreset) => {
      const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
      const count = preset === '4-quad' ? 4 : preset === '3-editorial' ? 3 : 2;
      const cells = Array.from({ length: count }, (_, idx) => ({
        id: `cell_${idx}_${Date.now()}`,
        assetId: demoPhotos[idx % Math.max(1, demoPhotos.length)]?.assetId || 'demo_cafe_manha',
        zoom: 1,
        offsetX: 0,
        offsetY: 0,
      }));
      const layer: GridLayer = {
        id: `grid_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'grid',
        name: `Grade ${count} Fotos`,
        x: spec.width / 2,
        y: spec.height / 2,
        w: Math.round(spec.width * 0.91),
        h: Math.round(spec.height * 0.88),
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'none',
        shadowBlur: 0,
        visible: true,
        locked: false,
        gridPreset: preset,
        gap: 22,
        radius: 28,
        cells,
      };
      setStories((prev) => {
        const next = prev.map((st) =>
          st.id === stateRef.current.currentStoryId ? { ...st, layers: [...st.layers, layer] } : st
        );
        pushSnapshot(next, stateRef.current.currentStoryId, layer.id);
        return next;
      });
      setSelectionIds([layer.id]);
      setActiveGridCellIdx(0);
      showToast(`Grade de ${count} fotos adicionada — clique nas células para editar`);
    },
    [demoPhotos, pushSnapshot, setSelectionIds, showToast]
  );

  const addWidgetLayer = useCallback(
    (widgetType: WidgetType, opts: Partial<WidgetLayer> = {}) => {
      const defaults: Record<WidgetType, Partial<WidgetLayer>> = {
        enquete: {
          name: 'Enquete',
          w: 620,
          h: 280,
          title: 'Qual a meta principal hoje?',
          options: ['Foco total no projeto', 'Dia leve e criativo'],
          pollVotes: [72, 28],
        },
        checklist: {
          name: 'Checklist Diário',
          w: 620,
          h: 340,
          title: 'CHECKLIST DIÁRIO',
          checklistItems: [
            { text: 'Café e metas · 08h00', checked: true },
            { text: 'Treino concluído · 09h15', checked: true },
            { text: 'Postar sequência · 11h00', checked: false },
          ],
        },
        music: {
          name: 'Music Player',
          w: 620,
          h: 172,
          title: 'Golden Sunset',
          subtitle: 'Lo-Fi Studio · 03:18',
          coverAssetId: demoPhotos[1]?.assetId,
        },
        pergunta: {
          name: 'Caixa de Pergunta',
          w: 600,
          h: 190,
          title: 'Faça uma pergunta',
          subtitle: 'Me conta o que você quer ver aqui...',
        },
        clock: {
          name: 'Clima & Hora',
          w: 480,
          h: 170,
          title: '08:45',
          subtitle: '25°C · Ensolarado · Bom dia',
        },
        glasscard: {
          name: 'Card Glassmorphism',
          w: 720,
          h: 340,
          badgeText: 'NOTA EDITORIAL',
          title: 'Menos ruído, mais intenção',
          subtitle: 'Use contraste limpo, respiro visual e uma narrativa direta para prender atenção até o último Story.',
        },
        notification: {
          name: 'Notificação Lembrete',
          w: 680,
          h: 162,
          badgeText: 'LEMBRETE DIÁRIO',
          title: 'Pausa para lembrar:',
          subtitle: 'Consistência vale mais que perfeição.',
          options: ['agora'],
        },
        rating: {
          name: 'Avaliação 5 Estrelas',
          w: 580,
          h: 248,
          badgeText: 'MINHA AVALIAÇÃO',
          title: 'Favorito da Semana',
          subtitle: '5.0 / 5.0 · Super aprovado!',
          ratingValue: 5,
        },
        calendar: {
          name: 'Calendário Editorial',
          w: 390,
          h: 250,
          badgeText: 'DEZEMBRO',
          title: '20',
          subtitle: 'Novo Capítulo · 19h',
        },
        linkcta: {
          name: 'Botão Link / CTA',
          w: 580,
          h: 118,
          title: 'CONFIRA NO SITE',
          subtitle: 'toque aqui para acessar',
        },
        countdown: {
          name: 'Contagem Regressiva',
          w: 660,
          h: 290,
          badgeText: 'LANÇAMENTO EM BREVE',
          title: 'Nova Coleção Exclusiva',
          subtitle: 'Ative o lembrete para não perder',
          targetDateIso: new Date(Date.now() + 3 * 86400_000 + 6 * 3600_000).toISOString().slice(0, 16),
        },
        testimonial: {
          name: 'Card Depoimento',
          w: 700,
          h: 350,
          badgeText: 'CLIENTE VERIFICADO',
          title: 'Depoimento',
          authorName: 'Mariana Costa',
          authorRole: '@marianacosta · Cliente',
          subtitle:
            'Superou todas as minhas expectativas! Atendimento impecável e resultado incrível logo na primeira semana.',
          ratingValue: 5,
        },
        qrcode: {
          name: 'QR Code Real',
          w: 470,
          h: 530,
          badgeText: 'WHATSAPP DIRETO',
          title: 'Fale no WhatsApp',
          subtitle: 'Aponte a câmera do celular',
          qrKind: 'whatsapp',
          qrValue: '11999999999',
          qrFgColor: '#0F172A',
          qrBgColor: '#FFFFFF',
        },
      };

      const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
      const d = defaults[widgetType];
      const layer: WidgetLayer = {
        id: `wdg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'widget',
        widgetType,
        name: d.name || 'Widget',
        x: spec.width / 2,
        y: Math.round(spec.height * 0.56),
        w: d.w || 600,
        h: d.h || 260,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'float',
        shadowBlur: 24,
        visible: true,
        locked: false,
        theme: widgetType === 'qrcode' ? 'light' : 'glass',
        color: stateRef.current.brand.colors[0],
        title: d.title || 'Widget',
        subtitle: d.subtitle,
        options: d.options ? [...d.options] : [],
        pollVotes: d.pollVotes ? [...d.pollVotes] : undefined,
        checklistItems: d.checklistItems ? clone(d.checklistItems) : undefined,
        coverAssetId: d.coverAssetId,
        badgeText: d.badgeText,
        ratingValue: d.ratingValue,
        targetDateIso: d.targetDateIso,
        avatarAssetId: d.avatarAssetId,
        authorName: d.authorName,
        authorRole: d.authorRole,
        qrKind: d.qrKind,
        qrValue: d.qrValue,
        qrFgColor: d.qrFgColor,
        qrBgColor: d.qrBgColor,
        ...opts,
      };
      setStories((prev) => {
        const next = prev.map((st) =>
          st.id === stateRef.current.currentStoryId ? { ...st, layers: [...st.layers, layer] } : st
        );
        pushSnapshot(next, stateRef.current.currentStoryId, layer.id);
        return next;
      });
      setSelectionIds([layer.id]);
      showToast(`${layer.name} adicionado`);
    },
    [demoPhotos, pushSnapshot, setSelectionIds, showToast]
  );

  const addShapeLayer = useCallback(
    (shapeKind: VectorShapeKind, opts: Partial<ShapeLayer> = {}) => {
      const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
      const br = stateRef.current.brand;
      const primary = br.colors[0] || '#845EF7';
      const secondary = br.colors[1] || '#FF6B8B';
      const accent = br.colors[2] || '#F59E0B';

      const presets: Record<VectorShapeKind, Partial<ShapeLayer>> = {
        rect: {
          name: 'Caixa Vetorial',
          w: 480,
          h: 220,
          fillMode: 'solid',
          fillColor: primary,
          fillColor2: secondary,
          strokeColor: '#FFFFFF',
          strokeWidth: 0,
          radius: 32,
        },
        circle: {
          name: 'Círculo Vetorial',
          w: 280,
          h: 280,
          fillMode: 'gradient',
          fillColor: primary,
          fillColor2: secondary,
          strokeColor: '#FFFFFF',
          strokeWidth: 0,
          radius: 140,
        },
        pill: {
          name: 'Etiqueta Pílula',
          w: 360,
          h: 84,
          fillMode: 'gradient',
          fillColor: primary,
          fillColor2: secondary,
          strokeColor: '#FFFFFF',
          strokeWidth: 0,
          radius: 42,
          labelText: 'DESTAQUE',
          labelColor: '#FFFFFF',
        },
        line: {
          name: 'Divisor Editorial',
          w: 620,
          h: 36,
          fillMode: 'solid',
          fillColor: accent,
          fillColor2: secondary,
          strokeColor: '#FFFFFF',
          strokeWidth: 6,
          dashed: false,
          radius: 0,
        },
        arrow: {
          name: 'Seta Vetorial →',
          w: 320,
          h: 88,
          fillMode: 'solid',
          fillColor: '#FFFFFF',
          fillColor2: primary,
          strokeColor: '#FFFFFF',
          strokeWidth: 10,
          radius: 0,
        },
        star: {
          name: 'Selo Estrela ★',
          w: 240,
          h: 240,
          fillMode: 'gradient',
          fillColor: accent,
          fillColor2: secondary,
          strokeColor: '#FFFFFF',
          strokeWidth: 4,
          radius: 0,
          labelText: 'NOVO',
          labelColor: '#FFFFFF',
        },
        badge: {
          name: 'Badge Contorno',
          w: 320,
          h: 86,
          fillMode: 'outline',
          fillColor: primary,
          fillColor2: secondary,
          strokeColor: '#FFFFFF',
          strokeWidth: 4,
          radius: 43,
          labelText: 'DICA PRO',
          labelColor: '#FFFFFF',
        },
        'swipe-tag': {
          name: 'Selo Arraste →',
          w: 270,
          h: 66,
          fillMode: 'gradient',
          fillColor: primary,
          fillColor2: secondary,
          strokeColor: '#FFFFFF',
          strokeWidth: 0,
          radius: 33,
          labelText: 'ARRASTE',
          labelColor: '#FFFFFF',
        },
      };

      const d = presets[shapeKind];
      const layer: ShapeLayer = {
        id: `shp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'shape',
        shapeKind,
        name: d.name || 'Forma',
        x: spec.width / 2,
        y: spec.height / 2,
        w: d.w || 360,
        h: d.h || 140,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: 'soft',
        shadowBlur: 18,
        visible: true,
        locked: false,
        fillMode: d.fillMode || 'solid',
        fillColor: d.fillColor || primary,
        fillColor2: d.fillColor2 || secondary,
        strokeColor: d.strokeColor || '#FFFFFF',
        strokeWidth: d.strokeWidth ?? 0,
        dashed: d.dashed ?? false,
        radius: d.radius ?? 24,
        labelText: d.labelText,
        labelColor: d.labelColor,
        ...opts,
      };
      setStories((prev) => {
        const next = prev.map((st) =>
          st.id === stateRef.current.currentStoryId ? { ...st, layers: [...st.layers, layer] } : st
        );
        pushSnapshot(next, stateRef.current.currentStoryId, layer.id);
        return next;
      });
      setSelectionIds([layer.id]);
      showToast(`${layer.name} adicionada ao canvas!`);
    },
    [pushSnapshot, setSelectionIds, showToast]
  );

  const addStickerTextLayer = useCallback(
    (opts: Partial<StickerTextLayer> & { text: string }) => {
      const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
      const effect = opts.effect || 'clean';
      const layer: StickerTextLayer = {
        id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        type: 'sticker',
        name: opts.text.slice(0, 22) || 'Texto',
        x: spec.width / 2,
        y: Math.round(spec.height * 0.28),
        w: effect === 'curved' ? 620 : 760,
        h: effect === 'curved' ? 620 : 180,
        scale: 100,
        rotation: 0,
        opacity: 100,
        blend: 'source-over',
        shadowPreset: effect === 'neon' ? 'neon' : 'soft',
        shadowBlur: 14,
        shadowColor: opts.color || stateRef.current.brand.colors[0],
        visible: true,
        locked: false,
        fontFamily: stateRef.current.brand.primaryFont || 'Playfair Display',
        fontSize: 64,
        fontWeight: 700,
        align: 'center',
        letterSpacing: 1,
        lineHeight: 1.24,
        color: '#FFFFFF',
        color2: stateRef.current.brand.colors[0],
        effect,
        curveRadius: 250,
        maxWidth: 740,
        outlineColor: '#FFFFFF',
        outlineWidth: effect === 'diecut' ? 22 : 0,
        ...opts,
      };
      setStories((prev) => {
        const next = prev.map((st) =>
          st.id === stateRef.current.currentStoryId ? { ...st, layers: [...st.layers, layer] } : st
        );
        pushSnapshot(next, stateRef.current.currentStoryId, layer.id);
        return next;
      });
      setSelectionIds([layer.id]);
    },
    [pushSnapshot, setSelectionIds]
  );

  const addBrushLayer = useCallback(
    (layer: StudioLayer) => {
      setStories((prev) => {
        const next = prev.map((st) =>
          st.id === stateRef.current.currentStoryId ? { ...st, layers: [...st.layers, layer] } : st
        );
        pushSnapshot(next, stateRef.current.currentStoryId, stateRef.current.selectedLayerId);
        return next;
      });
    },
    [pushSnapshot]
  );

  const deleteLayer = useCallback(
    (id: string) => {
      setStories((prev) => {
        const next = prev.map((st) =>
          st.id === stateRef.current.currentStoryId
            ? { ...st, layers: st.layers.filter((l) => l.id !== id) }
            : st
        );
        const nextSel = stateRef.current.selectedLayerId === id ? null : stateRef.current.selectedLayerId;
        pushSnapshot(next, stateRef.current.currentStoryId, nextSel);
        return next;
      });
      if (stateRef.current.selectedLayerIds.includes(id)) {
        setSelectionIds(stateRef.current.selectedLayerIds.filter((x) => x !== id));
      }
    },
    [pushSnapshot, setSelectionIds]
  );

  const duplicateLayer = useCallback(
    (id: string) => {
      const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      const src = cur?.layers.find((l) => l.id === id);
      if (!src) return;
      const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
      const copy = {
        ...clone(src),
        id: `dup_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        groupId: undefined,
        name: `${src.name} (cópia)`,
        x: Math.min(spec.width - 60, src.x + 36),
        y: Math.min(spec.height - 60, src.y + 36),
      };
      setStories((prev) => {
        const next = prev.map((st) =>
          st.id === stateRef.current.currentStoryId ? { ...st, layers: [...st.layers, copy] } : st
        );
        pushSnapshot(next, stateRef.current.currentStoryId, copy.id);
        return next;
      });
      setSelectionIds([copy.id]);
      showToast('Camada duplicada');
    },
    [pushSnapshot, setSelectionIds, showToast]
  );

  const cloneLayerForAltDrag = useCallback((id: string): StudioLayer | null => {
    const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
    const src = cur?.layers.find((l) => l.id === id);
    if (!src || src.locked) return null;
    const copy: StudioLayer = {
      ...clone(src),
      id: `altdup_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      groupId: undefined,
      name: `${src.name} (cópia)`,
    };
    setStories((prev) =>
      prev.map((st) =>
        st.id === stateRef.current.currentStoryId ? { ...st, layers: [...st.layers, copy] } : st
      )
    );
    setSelectionIds([copy.id]);
    return copy;
  }, [setSelectionIds]);

  const alignLayer = useCallback(
    (id: string, align: LayerAlignMode) => {
      const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      const layer = cur?.layers.find((l) => l.id === id);
      if (!layer || layer.type === 'brush') return;
      if (layer.locked) {
        showToast('Camada travada. Destrave para alinhar.');
        return;
      }
      const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
      const sc = (layer.scale ?? 100) / 100;
      const hw = (layer.w * sc) / 2;
      const hh = (layer.h * sc) / 2;
      let nextX = layer.x;
      let nextY = layer.y;
      let resetRot = false;

      if (align === 'left') nextX = Math.round(spec.safeSide + hw);
      else if (align === 'center-h') nextX = spec.width / 2;
      else if (align === 'right') nextX = Math.round(spec.width - spec.safeSide - hw);
      else if (align === 'top') nextY = Math.round(spec.safeTop + hh);
      else if (align === 'center-v') nextY = spec.height / 2;
      else if (align === 'bottom') nextY = Math.round(spec.height - spec.safeBottom - hh);
      else if (align === 'center-both') {
        nextX = spec.width / 2;
        nextY = spec.height / 2;
      } else if (align === 'reset-rotation') {
        resetRot = true;
      }

      const dx = nextX - layer.x;
      const dy = nextY - layer.y;
      const selIds = stateRef.current.selectedLayerIds;
      const targetSet = new Set(selIds.includes(id) ? selIds : [id]);

      setStories((prev) => {
        const next: StoryDoc[] = prev.map((st) =>
          st.id === stateRef.current.currentStoryId
            ? {
                ...st,
                layers: st.layers.map((l) => {
                  if (!targetSet.has(l.id) || l.locked || l.type === 'brush') return l;
                  if (resetRot) return { ...l, rotation: 0 } as StudioLayer;
                  return { ...l, x: l.x + dx, y: l.y + dy } as StudioLayer;
                }),
              }
            : st
        );
        pushSnapshot(next, stateRef.current.currentStoryId, id);
        return next;
      });
    },
    [pushSnapshot, showToast]
  );

  const moveLayerIndex = useCallback(
    (id: string, direction: 'up' | 'down') => {
      setStories((prev) => {
        const next = prev.map((st) => {
          if (st.id !== stateRef.current.currentStoryId) return st;
          const arr = [...st.layers];
          const idx = arr.findIndex((l) => l.id === id);
          if (idx === -1) return st;
          const target = direction === 'up' ? idx + 1 : idx - 1;
          if (target < 0 || target >= arr.length) return st;
          [arr[idx], arr[target]] = [arr[target], arr[idx]];
          return { ...st, layers: arr };
        });
        pushSnapshot(next, stateRef.current.currentStoryId, stateRef.current.selectedLayerId);
        return next;
      });
    },
    [pushSnapshot]
  );

  const reorderLayer = useCallback(
    (fromId: string, toId: string) => {
      if (fromId === toId) return;
      setStories((prev) => {
        const next = prev.map((st) => {
          if (st.id !== stateRef.current.currentStoryId) return st;
          const arr = [...st.layers];
          const fromIdx = arr.findIndex((l) => l.id === fromId);
          const toIdx = arr.findIndex((l) => l.id === toId);
          if (fromIdx === -1 || toIdx === -1) return st;
          const [moved] = arr.splice(fromIdx, 1);
          arr.splice(toIdx, 0, moved);
          return { ...st, layers: arr };
        });
        pushSnapshot(next, stateRef.current.currentStoryId, stateRef.current.selectedLayerId);
        return next;
      });
    },
    [pushSnapshot]
  );

  const clearBrushLayers = useCallback(() => {
    updateCurrentStory((s) => ({ ...s, layers: s.layers.filter((l) => l.type !== 'brush') }), true);
    showToast('Traços do pincel removidos');
  }, [updateCurrentStory, showToast]);

  const applyBuiltInTemplate = useCallback(
    (tplId: BuiltInTemplateId, opts?: { mode?: 'replace' | 'new-story'; includeBrandLogo?: boolean }) => {
      const mode = opts?.mode || 'replace';
      const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      if (!cur) return;

      const base =
        mode === 'new-story'
          ? createDefaultStory(`Modelo ${stateRef.current.stories.length + 1}`)
          : cur;
      const rawBuilt = buildTemplateStory(tplId, base, demoPhotos, stateRef.current.brand, {
        includeBrandLogo: opts?.includeBrandLogo,
      });
      const fmt = stateRef.current.canvasFormat;
      const built = fmt !== 'story-9-16' ? adaptStoryToFormat(rawBuilt, 'story-9-16', fmt) : rawBuilt;
      const tplMeta = BUILTIN_TEMPLATES.find((t) => t.id === tplId);
      const adaptedSuffix =
        tplMeta && tplMeta.format !== fmt
          ? ` (adaptado de ${getCanvasFormatSpec(tplMeta.format).shortLabel} para ${getCanvasFormatSpec(fmt).shortLabel})`
          : '';

      if (mode === 'new-story') {
        setStories((prev) => {
          const next = [...prev, built];
          pushSnapshot(next, built.id, null);
          return next;
        });
        setCurrentStoryId(built.id);
        setSelectionIds([]);
        setActiveGridCellIdx(null);
        showToast(`Nova página criada com o modelo${adaptedSuffix} — todos os elementos são editáveis`);
        return;
      }

      setStories((prev) => {
        const next = prev.map((s) => (s.id === cur.id ? built : s));
        pushSnapshot(next, cur.id, null);
        return next;
      });
      setSelectionIds([]);
      setActiveGridCellIdx(null);
      showToast(`Modelo aplicado${adaptedSuffix} — todos os elementos são editáveis`);
    },
    [demoPhotos, pushSnapshot, setSelectionIds, showToast]
  );

  const createBlankStory = useCallback(
    (mode: 'replace' | 'new-story' = 'new-story') => {
      const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      const blank = createDefaultStory(
        mode === 'new-story' ? `Story ${stateRef.current.stories.length + 1}` : cur?.name || 'Story 1'
      );
      if (mode === 'replace' && cur) {
        blank.id = cur.id;
        setStories((prev) => {
          const next = prev.map((s) => (s.id === cur.id ? blank : s));
          pushSnapshot(next, cur.id, null);
          return next;
        });
      } else {
        setStories((prev) => {
          const next = [...prev, blank];
          pushSnapshot(next, blank.id, null);
          return next;
        });
        setCurrentStoryId(blank.id);
      }
      setSelectionIds([]);
      setActiveGridCellIdx(null);
      showToast(mode === 'new-story' ? 'Nova tela em branco criada!' : 'Página limpa para começar do zero!');
    },
    [pushSnapshot, setSelectionIds, showToast]
  );

  const applyQuickCreateStory = useCallback(
    (rawStory: StoryDoc, mode: 'replace' | 'new-story' = 'new-story') => {
      const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      const fmt = stateRef.current.canvasFormat;
      const adapted = fmt !== 'story-9-16' ? adaptStoryToFormat(rawStory, 'story-9-16', fmt) : rawStory;

      if (mode === 'replace' && cur) {
        const replaced: StoryDoc = { ...adapted, id: cur.id };
        setStories((prev) => {
          const next = prev.map((s) => (s.id === cur.id ? replaced : s));
          pushSnapshot(next, cur.id, null);
          return next;
        });
        setSelectionIds([]);
        setActiveGridCellIdx(null);
        showToast('Story criado no modo rápido aberto no editor completo!');
        return;
      }

      setStories((prev) => {
        const next = [...prev, adapted];
        pushSnapshot(next, adapted.id, null);
        return next;
      });
      setCurrentStoryId(adapted.id);
      setSelectionIds([]);
      setActiveGridCellIdx(null);
      showToast('Story criado no modo rápido aberto no editor completo!');
    },
    [pushSnapshot, setSelectionIds, showToast]
  );



  const replaceImageLayerPhoto = useCallback(
    async (layerId: string, file: File): Promise<boolean> => {
      try {
        const curStory = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
        const existing = curStory?.layers.find((l) => l.id === layerId);
        const hadCustomFraming =
          existing?.type === 'image' &&
          (Math.abs((existing.cropZoom ?? 1) - 1) > 0.005 ||
            Math.abs(existing.cropX ?? 0) > 0.005 ||
            Math.abs(existing.cropY ?? 0) > 0.005);

        const assetId = await assetStore.registerFile(file);
        updateLayer(
          layerId,
          (l) =>
            l.type === 'image'
              ? { ...l, assetId, cropZoom: 1, cropX: 0, cropY: 0 }
              : l,
          true
        );
        setAssetRevision((v) => v + 1);
        showToast(
          hadCustomFraming
            ? 'Foto trocada preservando moldura · enquadramento centralizado para a nova imagem.'
            : 'Foto da moldura substituída preservando posição e tamanho!'
        );
        return true;
      } catch (err) {
        reportStorageError(err);
        return false;
      }
    },
    [updateLayer, showToast, reportStorageError]
  );

  const applySequencePack = useCallback(
    (
      packId: SequencePackId,
      opts?: { mode?: 'replace' | 'add-pages'; includeBrandLogo?: boolean }
    ) => {
      const mode = opts?.mode || 'replace';
      const built = buildSequencePack(packId, demoPhotos, stateRef.current.brand, {
        includeBrandLogo: opts?.includeBrandLogo,
      });
      if (!built.stories.length) return;

      if (mode === 'add-pages') {
        const curFmt = stateRef.current.canvasFormat;
        const adaptedStories = built.stories.map((st) =>
          curFmt === built.format ? st : adaptStoryToFormat(st, built.format, curFmt)
        );
        const firstNewId = adaptedStories[0].id;
        setStories((prev) => {
          const next = [...prev, ...adaptedStories];
          pushSnapshot(next, firstNewId, null);
          return next;
        });
        setCurrentStoryId(firstNewId);
        setSelectionIds([]);
        setActiveGridCellIdx(null);
        const spec = getCanvasFormatSpec(curFmt);
        showToast(
          `${adaptedStories.length} páginas adicionadas ao projeto (${spec.shortLabel}) — páginas anteriores preservadas!`
        );
        return;
      }

      setCanvasFormat(built.format);
      setStories(built.stories);
      setCurrentStoryId(built.stories[0].id);
      setSelectionIds([]);
      setActiveGridCellIdx(null);
      pushSnapshot(built.stories, built.stories[0].id, null);
      const spec = getCanvasFormatSpec(built.format);
      showToast(`Sequência aplicada (${built.stories.length} slides · ${spec.shortLabel})!`);
    },
    [demoPhotos, pushSnapshot, setSelectionIds, showToast]
  );

  const applyCarouselAutoBadges = useCallback(
    (mode: 'both' | 'numbers' | 'arrows' | 'clear') => {
      const list = stateRef.current.stories;
      if (!list.length) return;
      const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
      const br = stateRef.current.brand;
      const primary = br.colors[0] || '#845EF7';
      const secondary = br.colors[1] || '#FF6B8B';
      const total = list.length;

      setStories((prev) => {
        const next: StoryDoc[] = prev.map((st, idx) => {
          const cleaned = st.layers.filter(
            (l) => !(l.type === 'shape' && (l.autoRole === 'slide-number' || l.autoRole === 'swipe-arrow'))
          );
          if (mode === 'clear') {
            return { ...st, layers: cleaned };
          }
          const added: ShapeLayer[] = [];
          const numStr = `${String(idx + 1).padStart(2, '0')}/${String(total).padStart(2, '0')}`;
          if (mode === 'both' || mode === 'numbers') {
            added.push({
              id: `auto_num_${st.id}_${Date.now()}`,
              type: 'shape',
              shapeKind: 'badge',
              autoRole: 'slide-number',
              name: `Slide ${numStr}`,
              x: Math.round(spec.width - spec.safeSide - 84),
              y: Math.round(spec.safeTop + 42),
              w: 152,
              h: 58,
              scale: 100,
              rotation: 0,
              opacity: 94,
              blend: 'source-over',
              shadowPreset: 'soft',
              shadowBlur: 12,
              visible: true,
              locked: false,
              fillMode: 'solid',
              fillColor: 'rgba(15,23,42,0.72)',
              fillColor2: primary,
              strokeColor: 'rgba(255,255,255,0.45)',
              strokeWidth: 2,
              radius: 29,
              labelText: numStr,
              labelColor: '#FFFFFF',
            });
          }
          if ((mode === 'both' || mode === 'arrows') && idx < total - 1) {
            added.push({
              id: `auto_swipe_${st.id}_${Date.now()}`,
              type: 'shape',
              shapeKind: 'swipe-tag',
              autoRole: 'swipe-arrow',
              name: 'Arraste pro lado →',
              x: Math.round(spec.width - spec.safeSide - 128),
              y: Math.round(spec.height - spec.safeBottom - 44),
              w: 244,
              h: 58,
              scale: 100,
              rotation: 0,
              opacity: 96,
              blend: 'source-over',
              shadowPreset: 'float',
              shadowBlur: 16,
              visible: true,
              locked: false,
              fillMode: 'gradient',
              fillColor: primary,
              fillColor2: secondary,
              strokeColor: '#FFFFFF',
              strokeWidth: 0,
              radius: 29,
              labelText: 'ARRASTE',
              labelColor: '#FFFFFF',
            });
          }
          return { ...st, layers: [...cleaned, ...added] };
        });
        pushSnapshot(next, stateRef.current.currentStoryId, stateRef.current.selectedLayerId);
        return next;
      });

      if (mode === 'clear') showToast('Numeração e setas automáticas removidas.');
      else if (mode === 'numbers') showToast(`Numeração automática (01/${String(total).padStart(2, '0')}) aplicada!`);
      else if (mode === 'arrows') showToast('Setas "ARRASTE →" aplicadas nos slides!');
      else showToast(`Numeração 01/${String(total).padStart(2, '0')} + setas "ARRASTE →" aplicadas em todos os slides!`);
    },
    [pushSnapshot, showToast]
  );

  const saveCurrentAsTemplate = useCallback(
    async (
      name: string,
      options?: { scope?: 'current' | 'all'; category?: string; description?: string }
    ): Promise<{ ok: boolean; error?: string; template?: UserTemplate }> => {
      const allStories = stateRef.current.stories;
      const cur = allStories.find((s) => s.id === stateRef.current.currentStoryId);
      const scope = options?.scope === 'all' && allStories.length > 1 ? 'all' : 'current';
      const targetStories = scope === 'all' ? allStories : cur ? [cur] : [];
      if (!targetStories.length) {
        return { ok: false, error: 'Nenhuma página disponível para salvar como modelo.' };
      }

      const coverStory = targetStories[0];
      const fmt = stateRef.current.canvasFormat;
      const spec = getCanvasFormatSpec(fmt);
      const off = document.createElement('canvas');
      off.width = spec.width;
      off.height = spec.height;
      const oCtx = off.getContext('2d');
      if (oCtx) {
        renderStoryCanvas(oCtx, coverStory, {
          isExport: true,
          brand: stateRef.current.brand,
          canvasFormat: fmt,
        });
      }
      const thumbW = 270;
      const thumbH = Math.round((spec.height / spec.width) * thumbW);
      const thumb = document.createElement('canvas');
      thumb.width = thumbW;
      thumb.height = thumbH;
      const tCtx = thumb.getContext('2d');
      if (tCtx) tCtx.drawImage(off, 0, 0, thumbW, thumbH);
      const thumbUrl = thumb.toDataURL('image/jpeg', 0.84);

      const resolvedName = name.trim() || `Meu Modelo ${stateRef.current.userTemplates.length + 1}`;
      setSaveStatus('saving');
      try {
        const thumbnailAssetId = await assetStore.registerAsset(thumbUrl, `Thumb ${resolvedName}`);
        const tpl = buildPersonalTemplateRecord({
          name: resolvedName,
          category: options?.category,
          description: options?.description,
          canvasFormat: fmt,
          stories: targetStories,
          thumbnailAssetId,
          brandLogoAssetId: stateRef.current.brand.logoAssetId,
        });

        const res = await saveTemplateDB(tpl);
        if (!res.ok) {
          const msg = res.error || 'Erro ao salvar modelo pessoal no armazenamento local.';
          reportStorageError(msg);
          return { ok: false, error: msg };
        }
        setUserTemplates((prev) => [tpl, ...prev]);
        setSaveStatus('saved');
        setSaveErrorMessage(null);
        showToast(
          targetStories.length > 1
            ? `"${tpl.name}" (${targetStories.length} páginas) salvo em Meus Modelos!`
            : `"${tpl.name}" salvo em Meus Modelos!`
        );
        return { ok: true, template: tpl };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao salvar modelo pessoal.';
        reportStorageError(err);
        return { ok: false, error: msg };
      }
    },
    [showToast, reportStorageError]
  );

  const renameUserTemplate = useCallback(
    async (
      id: string,
      name: string,
      updates?: { category?: string; description?: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      const existing = stateRef.current.userTemplates.find((t) => t.id === id);
      if (!existing) {
        return { ok: false, error: 'Modelo pessoal não encontrado.' };
      }
      const trimmedName = name.trim();
      if (!trimmedName) {
        return { ok: false, error: 'Informe um nome válido para o modelo.' };
      }

      const nextTpl: UserTemplate = {
        ...existing,
        name: trimmedName,
        ...(updates?.category !== undefined ? { category: updates.category } : {}),
        ...(updates?.description !== undefined
          ? { description: updates.description.trim() || undefined }
          : {}),
      };

      setSaveStatus('saving');
      try {
        const res = await saveTemplateDB(nextTpl);
        if (!res.ok) {
          const msg = res.error || 'Erro ao renomear modelo pessoal.';
          reportStorageError(msg);
          return { ok: false, error: msg };
        }
        setUserTemplates((prev) => prev.map((t) => (t.id === id ? nextTpl : t)));
        setSaveStatus('saved');
        setSaveErrorMessage(null);
        showToast(`Modelo renomeado para "${trimmedName}"`);
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao renomear modelo.';
        reportStorageError(err);
        return { ok: false, error: msg };
      }
    },
    [showToast, reportStorageError]
  );

  const applyUserTemplate = useCallback(
    async (
      tpl: UserTemplate,
      options?: {
        mode?: 'replace' | 'add-pages' | 'new-project';
        targetFormat?: CanvasFormatId;
        prepMode?: ReusePrepMode;
        cleanFields?: CleanableFieldKey[];
        selectedCleanLayerIds?: string[];
        reuseProjectId?: string;
      }
    ): Promise<{ ok: boolean; error?: string; orphanProjectId?: string; rollbackFailed?: boolean }> => {
      const mode = options?.mode || 'replace';
      const tplFmt = getTemplateFormat(tpl);
      const curFmt = stateRef.current.canvasFormat;

      if (mode === 'new-project') {
        const targetFmt = options?.targetFormat || tplFmt;
        const clonedStories = cloneTemplateStoriesForProject(tpl, targetFmt, {
          prepMode: options?.prepMode,
          cleanFields: options?.cleanFields,
          selectedCleanLayerIds: options?.selectedCleanLayerIds,
        });
        const spec = getCanvasFormatSpec(targetFmt);
        setSaveStatus('saving');
        try {
          const res = await persistNewQuickProject(
            {
              stories: clonedStories,
              format: targetFmt,
              formatShortLabel: spec.shortLabel,
              brand: stateRef.current.brand,
              defaultCaption: DEFAULT_CAPTION,
              reuseProjectId: options?.reuseProjectId,
            },
            {
              flushPrevious: flushActiveProjectSnapshot,
              saveProject: saveProjectDB,
              saveWorkspace: saveWorkspaceDB,
              deleteProject: deleteProjectDB,
            }
          );

          if (!res.ok || !res.newProject || !res.updatedProjects) {
            const msg = res.error || 'Falha ao salvar o novo projeto no armazenamento local.';
            setSaveStatus('error');
            setSaveErrorMessage(msg);
            showToast(`Não foi possível criar projeto: ${msg}`);
            return {
              ok: false,
              error: msg,
              orphanProjectId: res.orphanProjectId,
              rollbackFailed: res.rollbackFailed,
            };
          }

          stateRef.current.projects = res.updatedProjects;
          setProjects(res.updatedProjects);
          activateProjectRecord(res.newProject);
          pushSnapshot(res.newProject.stories, res.newProject.currentStoryId, null);
          setSaveStatus('saved');
          setSaveErrorMessage(null);
          showToast(`Novo projeto criado a partir de "${tpl.name}" (${spec.label})!`);
          return { ok: true };
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Erro ao criar novo projeto.';
          setSaveStatus('error');
          setSaveErrorMessage(msg);
          return { ok: false, error: msg };
        }
      }

      if (mode === 'add-pages') {
        const clonedStories = cloneTemplateStoriesForProject(tpl, curFmt, {
          prepMode: options?.prepMode,
          cleanFields: options?.cleanFields,
          selectedCleanLayerIds: options?.selectedCleanLayerIds,
        });
        const firstNewId = clonedStories[0].id;
        setStories((prev) => {
          const next = [...prev, ...clonedStories];
          pushSnapshot(next, firstNewId, null);
          return next;
        });
        setCurrentStoryId(firstNewId);
        setSelectionIds([]);
        setActiveGridCellIdx(null);
        const spec = getCanvasFormatSpec(curFmt);
        showToast(
          `${clonedStories.length} ${clonedStories.length === 1 ? 'página adicionada' : 'páginas adicionadas'} de "${tpl.name}" (${spec.shortLabel})!`
        );
        return { ok: true };
      }

      // mode === 'replace'
      const clonedStories = cloneTemplateStoriesForProject(tpl, curFmt, {
        prepMode: options?.prepMode,
        cleanFields: options?.cleanFields,
        selectedCleanLayerIds: options?.selectedCleanLayerIds,
      });

      if (clonedStories.length === 1) {
        const curId = stateRef.current.currentStoryId;
        const cur = stateRef.current.stories.find((s) => s.id === curId);
        const applied: StoryDoc = {
          ...clonedStories[0],
          id: curId,
          name: cur?.name || tpl.name,
        };
        setStories((prev) => {
          const next = prev.map((s) => (s.id === curId ? applied : s));
          pushSnapshot(next, curId, null);
          return next;
        });
      } else {
        setStories(clonedStories);
        setCurrentStoryId(clonedStories[0].id);
        pushSnapshot(clonedStories, clonedStories[0].id, null);
      }
      setSelectionIds([]);
      setActiveGridCellIdx(null);
      showToast(`Modelo "${tpl.name}" aplicado!`);
      return { ok: true };
    },
    [pushSnapshot, setSelectionIds, showToast]
  );

  const deleteUserTemplate = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      try {
        const res = await deleteTemplateDB(id);
        if (!res.ok) {
          const msg = res.error || 'Erro ao excluir modelo pessoal.';
          reportStorageError(msg);
          return { ok: false, error: msg };
        }
        setUserTemplates((prev) => prev.filter((t) => t.id !== id));
        showToast('Modelo pessoal excluído');
        return { ok: true };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao excluir modelo pessoal.';
        reportStorageError(err);
        return { ok: false, error: msg };
      }
    },
    [showToast, reportStorageError]
  );

  const savePngToLibrary = useCallback(
    async (dataUrl: string, name: string, category: StickerCategory, width: number, height: number) => {
      setSaveStatus('saving');
      const assetId = await assetStore.registerAsset(dataUrl, name);
      const item: SavedSticker = {
        id: `stk_lib_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        assetId,
        category,
        favorite: false,
        createdAt: Date.now(),
        width,
        height,
      };
      const res = await saveStickerDB(item);
      if (!res.ok) {
        const err = new StoragePersistenceError(res.error || 'Falha ao salvar figurinha.');
        reportStorageError(err);
        throw err;
      }
      setStickers((prev) => [item, ...prev]);
      setSaveStatus('saved');
      setSaveErrorMessage(null);
      return item;
    },
    [reportStorageError]
  );

  const toggleStickerFavorite = useCallback(
    async (id: string) => {
      const target = stateRef.current.stickers.find((s) => s.id === id);
      if (!target) return;
      const updated = { ...target, favorite: !target.favorite };
      const res = await saveStickerDB(updated);
      if (!res.ok) {
        reportStorageError(res.error);
        return;
      }
      setStickers((prev) => prev.map((s) => (s.id === id ? updated : s)));
    },
    [reportStorageError]
  );

  const deleteSavedSticker = useCallback(
    async (id: string) => {
      const res = await deleteStickerDB(id);
      if (!res.ok) {
        reportStorageError(res.error);
        return;
      }
      setStickers((prev) => prev.filter((s) => s.id !== id));
      showToast('Figurinha removida da biblioteca');
    },
    [showToast, reportStorageError]
  );

  const generateBatchStickers = useCallback(
    async (lines: string[], effect: TextEffectStyle) => {
      const clean = lines.map((l) => l.trim()).filter(Boolean);
      let count = 0;
      for (let i = 0; i < clean.length; i++) {
        const phrase = clean[i];
        const rendered = renderTextStickerToPng(phrase, effect, stateRef.current.brand, i);
        await savePngToLibrary(rendered.dataUrl, phrase.slice(0, 26), 'Lote', rendered.width, rendered.height);
        count++;
      }
      if (count > 0) showToast(`${count} figurinhas geradas e salvas na Biblioteca!`);
      return count;
    },
    [savePngToLibrary, showToast]
  );

  const updateBrand = useCallback((patch: Partial<BrandKit>) => {
    setBrand((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateBrush = useCallback((patch: Partial<BrushConfig>) => {
    setBrush((prev) => ({ ...prev, ...patch }));
  }, []);

  const updateCaptionData = useCallback((patch: Partial<ProjectCaptionData>) => {
    setCaptionData((prev) => ({ ...prev, ...patch }));
  }, []);

  const applySampledColor = useCallback(
    (hex: string) => {
      setLastSampledColor(hex);
      const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      const sel = cur?.layers.find((l) => l.id === stateRef.current.selectedLayerId);
      if (sel && (sel.type === 'sticker' || sel.type === 'widget')) {
        updateLayer(sel.id, (l) => ({ ...l, color: hex } as StudioLayer), true);
        showToast(`Cor ${hex} aplicada à camada "${sel.name}"`);
      } else if (sel && sel.type === 'shape') {
        updateLayer(sel.id, (l) => (l.type === 'shape' ? { ...l, fillColor: hex } : l), true);
        showToast(`Cor ${hex} aplicada à forma "${sel.name}"`);
      } else {
        setBrush((prev) => ({ ...prev, color: hex }));
        showToast(`Cor ${hex} capturada (aplicada ao Pincel)`);
      }
      setToolMode('select');
    },
    [updateLayer, showToast]
  );



  const renderCleanOffscreen = useCallback(
    (story: StoryDoc, formatOverride?: CanvasFormatId): HTMLCanvasElement => {
      const fmt = formatOverride || stateRef.current.canvasFormat;
      const spec = getCanvasFormatSpec(fmt);
      const off = document.createElement('canvas');
      off.width = spec.width;
      off.height = spec.height;
      const oCtx = off.getContext('2d');
      if (oCtx) {
        renderStoryCanvas(oCtx, story, { isExport: true, brand: stateRef.current.brand, canvasFormat: fmt });
      }
      return off;
    },
    []
  );

  const triggerBlobDownload = useCallback((blob: Blob, fileName: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 10000);
  }, []);

  const triggerCanvasPngDownload = useCallback(
    async (canvas: HTMLCanvasElement, fileName: string): Promise<boolean> => {
      const triggerAnchor = (href: string, revokeAfter = false) => {
        const a = document.createElement('a');
        a.href = href;
        a.download = fileName;
        a.rel = 'noopener';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        window.setTimeout(() => {
          a.remove();
          if (revokeAfter) URL.revokeObjectURL(href);
        }, 10000);
      };

      try {
        const blob = await new Promise<Blob | null>((resolve) => {
          if (typeof canvas.toBlob === 'function') {
            canvas.toBlob((b) => resolve(b), 'image/png', 1.0);
          } else {
            resolve(null);
          }
        });
        if (blob) {
          const url = URL.createObjectURL(blob);
          triggerAnchor(url, true);
          return true;
        }
        const dataUrl = canvas.toDataURL('image/png', 1.0);
        if (dataUrl && dataUrl.startsWith('data:image/png')) {
          triggerAnchor(dataUrl, false);
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
    []
  );

  const exportStoryHD = useCallback(() => {
    const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
    if (!cur) return;
    const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
    const off = renderCleanOffscreen(cur);
    const fileName = `${cur.name.replace(/[^a-zA-Z0-9_-]/g, '_')}-${spec.width}x${spec.height}.png`;
    void triggerCanvasPngDownload(off, fileName).then((ok) => {
      if (ok) {
        showToast('Download solicitado');
      } else {
        showToast('Falha ao gerar o arquivo PNG HD. Tente novamente.');
      }
    });
  }, [renderCleanOffscreen, triggerCanvasPngDownload, showToast]);

  const exportAllStoriesZip = useCallback(async () => {
    const zip = new JSZip();
    const list = stateRef.current.stories;
    const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
    for (let i = 0; i < list.length; i++) {
      const st = list[i];
      const off = renderCleanOffscreen(st);
      const blob = await new Promise<Blob | null>((res) => off.toBlob(res, 'image/png', 1.0));
      if (blob) {
        const safeName = st.name.replace(/[^a-zA-Z0-9_-]/g, '_');
        zip.file(`${String(i + 1).padStart(2, '0')}_${safeName}_${spec.width}x${spec.height}.png`, blob);
      }
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `storylab-${spec.id}-${list.length}-slides.zip`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 10000);
    showToast(`Pacote .zip com ${list.length} artes (${spec.shortLabel}) baixado!`);
  }, [renderCleanOffscreen, showToast]);

  const exportCarouselStripPng = useCallback(() => {
    const list = stateRef.current.stories;
    if (!list.length) return;
    const fmt = stateRef.current.canvasFormat;
    const spec = getCanvasFormatSpec(fmt);
    const strip = document.createElement('canvas');
    strip.width = spec.width * list.length;
    strip.height = spec.height;
    const sCtx = strip.getContext('2d');
    if (!sCtx) return;

    list.forEach((st, i) => {
      const slideCanvas = renderCleanOffscreen(st, fmt);
      sCtx.drawImage(slideCanvas, i * spec.width, 0);
    });

    const fileName = `storylab-carrossel-continuo-${list.length}-slides-${strip.width}x${strip.height}.png`;
    void triggerCanvasPngDownload(strip, fileName).then((ok) => {
      if (ok) {
        showToast('Download solicitado');
      } else {
        showToast('Falha ao gerar o PNG do carrossel contínuo.');
      }
    });
  }, [renderCleanOffscreen, triggerCanvasPngDownload, showToast]);

  const exportMultiFormatZip = useCallback(async () => {
    const list = stateRef.current.stories;
    const curFmt = stateRef.current.canvasFormat;
    if (!list.length) return;
    const zip = new JSZip();
    const storiesFolder = zip.folder('01_Stories_9x16');
    const feedFolder = zip.folder('02_Feed_4x5');

    for (let i = 0; i < list.length; i++) {
      const base = list[i];
      const safeName = base.name.replace(/[^a-zA-Z0-9_-]/g, '_');
      const idx = String(i + 1).padStart(2, '0');

      const story916 = curFmt === 'story-9-16' ? base : adaptStoryToFormat(base, curFmt, 'story-9-16');
      const off916 = renderCleanOffscreen(story916, 'story-9-16');
      const blob916 = await new Promise<Blob | null>((res) => off916.toBlob(res, 'image/png', 1.0));
      if (blob916 && storiesFolder) storiesFolder.file(`${idx}_${safeName}_1080x1920.png`, blob916);

      const feed45 = curFmt === 'feed-4-5' || curFmt === 'carousel-4-5'
        ? base
        : adaptStoryToFormat(base, curFmt, 'feed-4-5');
      const off45 = renderCleanOffscreen(feed45, 'feed-4-5');
      const blob45 = await new Promise<Blob | null>((res) => off45.toBlob(res, 'image/png', 1.0));
      if (blob45 && feedFolder) feedFolder.file(`${idx}_${safeName}_1080x1350.png`, blob45);
    }

    const zipBlob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(zipBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `storylab-pack-multiformato-${list.length}-slides.zip`;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 10000);
    showToast(`Pack Multi-Formato (Stories 9:16 + Feed 4:5 · ${list.length * 2} arquivos) — Download solicitado`);
  }, [renderCleanOffscreen, showToast]);

  const copyCurrentStoryPng = useCallback(async () => {
    const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
    if (!cur) return;
    const off = renderCleanOffscreen(cur);
    const blob = await new Promise<Blob | null>((res) => off.toBlob(res, 'image/png', 1.0));
    if (!blob) return;
    try {
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Story copiado como PNG! Cole direto no Instagram.');
        return;
      }
      throw new Error('no-clipboard');
    } catch {
      exportStoryHD();
      showToast('Área de transferência indisponível — PNG baixado.');
    }
  }, [renderCleanOffscreen, exportStoryHD, showToast]);

  const shareCurrentStory = useCallback(async () => {
    const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
    if (!cur) return;
    const off = renderCleanOffscreen(cur);
    const blob = await new Promise<Blob | null>((res) => off.toBlob(res, 'image/png', 1.0));
    if (!blob) {
      showToast('Falha ao gerar imagem para compartilhamento.');
      return;
    }
    const file = new File([blob], `${cur.name.replace(/\s+/g, '_')}.png`, { type: 'image/png' });
    const outcome = await shareImageFileSafely(file, 'StoryLab Studio Pro');
    if (outcome.status === 'shared') {
      showToast('Story compartilhado!');
      return;
    }
    if (outcome.status === 'cancelled') {
      showToast('Compartilhamento cancelado.');
      return;
    }
    exportStoryHD();
  }, [renderCleanOffscreen, exportStoryHD, showToast]);

  const exportIsolatedLayerPng = useCallback(
    async (layerId: string, mode: 'copy' | 'download') => {
      const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      const layer = cur?.layers.find((l) => l.id === layerId);
      if (!cur || !layer) {
        showToast('Selecione uma camada primeiro.');
        return;
      }
      const trimmed = renderIsolatedLayerCanvas(layer, cur, stateRef.current.brand);
      const blob = await new Promise<Blob | null>((res) => trimmed.toBlob(res, 'image/png', 1.0));
      if (!blob) return;

      if (mode === 'copy') {
        try {
          if (navigator.clipboard && 'ClipboardItem' in window) {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            showToast(`Camada "${layer.name}" copiada (PNG transparente recortado)!`);
            return;
          }
          throw new Error('no-clipboard');
        } catch {
          // fallback to download
        }
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `figurinha-${layer.name.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      window.setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(url);
      }, 10000);
      showToast(`Download solicitado — PNG "${layer.name}" (${trimmed.width}×${trimmed.height}px)`);
    },
    [showToast]
  );



  const extractPaletteFromCurrentStory = useCallback(() => {
    const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
    if (!cur) return;
    const off = renderCleanOffscreen(cur);
    const extracted = extractSmartPaletteFromSource(off);
    setExtractedPhotoPalette(extracted);
    setBrand((prev) => ({ ...prev, colors: extracted }));
    showToast('5 cores harmônicas extraídas da arte para o Kit de Marca!');
  }, [renderCleanOffscreen, showToast]);

  const extractPaletteFromAsset = useCallback(
    async (assetId: string, applyDirectly = false) => {
      const palette = await extractSmartPaletteFromAssetId(assetId);
      if (!palette) {
        showToast('Não foi possível ler as cores desta foto.');
        return;
      }
      setExtractedPhotoPalette(palette);
      if (applyDirectly) {
        setBrand((prev) => ({ ...prev, colors: palette }));
        showToast('Paleta extraída da foto e aplicada ao Kit de Marca!');
      } else {
        showToast('Paleta de 5 cores extraída da foto!');
      }
    },
    [showToast]
  );

  const updateReelsCaptions = useCallback(
    (patch: Partial<ReelsCaptionsConfig>, commit = false) => {
      updateCurrentStory((s) => {
        const current: ReelsCaptionsConfig = s.reelsCaptions || {
          enabled: true,
          style: 'karaoke-pop',
          yPercent: 74,
          fontSize: 54,
          accentColor: '#FACC15',
          cues: [
            { id: `cue_${Date.now()}_1`, startSec: 0, endSec: 2.2, text: 'Transforme seus Stories em segundos' },
            { id: `cue_${Date.now()}_2`, startSec: 2.2, endSec: 4.5, text: 'Com legendas sincronizadas no ritmo' },
          ],
        };
        return {
          ...s,
          reelsCaptions: {
            ...current,
            ...patch,
          },
        };
      }, commit);
    },
    [updateCurrentStory]
  );

  const updateProjectSchedule = useCallback(
    async (
      projectId: string,
      patch: { editorialStatus?: EditorialStatus; scheduledDate?: string; scheduledTime?: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      const opId = beginTrackedSave(projectId);
      const res = await runSerializedScheduleUpdate(
        projectSaveQueueRef.current,
        projectId,
        patch,
        {
          getProject: (id) => stateRef.current.projects.find((p) => p.id === id),
          getLiveOverlay: () => ({
            activeProjectId: stateRef.current.activeProjectId,
            stories: stateRef.current.stories,
            currentStoryId: stateRef.current.currentStoryId,
            brand: stateRef.current.brand,
            canvasFormat: stateRef.current.canvasFormat,
            projectAudio: stateRef.current.projectAudio,
            captionData: stateRef.current.captionData,
          }),
          saveProject: saveProjectDB,
          onCommitted: (updated) => {
            const nextList = stateRef.current.projects.map((p) =>
              p.id === projectId ? updated : p
            );
            stateRef.current.projects = nextList;
            setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
          },
        }
      );

      if (!res.ok || !res.project) {
        const errMsg = res.error || 'Falha ao salvar planejamento no armazenamento local.';
        finishTrackedSave(opId, projectId, { ok: false, error: errMsg });
        showToast(`Erro ao salvar planejamento: ${errMsg}`);
        return {
          ok: false,
          error: errMsg,
        };
      }

      const updated = res.project;
      finishTrackedSave(opId, projectId, { ok: true });
      if (patch.scheduledDate === '' && patch.scheduledTime === '') {
        showToast(`Data e horário removidos de "${updated.name}".`);
      } else if (patch.scheduledDate === '') {
        showToast(`Data removida de "${updated.name}".`);
      } else if (patch.scheduledDate) {
        showToast(`Data salva em "${updated.name}" (planejamento manual).`);
      } else if (patch.scheduledTime !== undefined) {
        showToast(`Horário salvo em "${updated.name}" (planejamento manual).`);
      } else if (patch.editorialStatus) {
        showToast(`Estado manual de "${updated.name}" atualizado!`);
      }
      return { ok: true };
    },
    [beginTrackedSave, finishTrackedSave, showToast]
  );

  const autoFixStoryAudit = useCallback(
    (action: 'fix-contrast' | 'fix-safe-zone') => {
      const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
      if (action === 'fix-contrast') {
        updateCurrentStory((s) => ({
          ...s,
          filter: {
            ...s.filter,
            scrimBottom: Math.max(s.filter.scrimBottom, 34),
            scrimTop: Math.max(s.filter.scrimTop, 22),
          },
          layers: s.layers.map((l) => {
            if (l.type !== 'sticker' || !l.visible) return l;
            if (l.shadowPreset === 'none' && l.outlineWidth < 3 && l.effect !== 'pill' && l.effect !== 'highlight') {
              return {
                ...l,
                shadowPreset: 'strong',
                shadowBlur: Math.max(18, l.shadowBlur),
              };
            }
            return l;
          }),
        }), true);
        showToast('Contraste reforçado com sombra e gradiente de leitura!');
      } else if (action === 'fix-safe-zone') {
        updateCurrentStory((s) => ({
          ...s,
          layers: s.layers.map((l) => {
            if (!l.visible || l.type === 'brush') return l;
            const effW = l.w * ((l.scale ?? 100) / 100);
            const effH = l.h * ((l.scale ?? 100) / 100);
            if ((l.type === 'image' || l.type === 'grid') && effW >= spec.width * 0.85 && effH >= spec.height * 0.75) {
              return l;
            }
            const minY = spec.safeTop + effH / 2 + 12;
            const maxY = spec.height - spec.safeBottom - effH / 2 - 12;
            const clampedY = minY <= maxY ? Math.max(minY, Math.min(maxY, l.y)) : spec.height / 2;
            return { ...l, y: Math.round(clampedY) };
          }),
        }), true);
        setShowSafeZone(true);
        showToast('Camadas ajustadas para dentro da Zona Segura do Instagram!');
      }
    },
    [updateCurrentStory, showToast]
  );

  const exportStoryVideo = useCallback(
    async (scope: 'current' | 'all' = 'current') => {
      const curList =
        scope === 'all'
          ? stateRef.current.stories
          : stateRef.current.stories.filter((s) => s.id === stateRef.current.currentStoryId);
      if (!curList.length) return;
      if (typeof MediaRecorder === 'undefined') {
        showToast('Seu navegador não suporta gravação de vídeo client-side.');
        return;
      }

      const fmt = stateRef.current.canvasFormat;
      const spec = getCanvasFormatSpec(fmt);
      const audio = stateRef.current.projectAudio;

      setIsExportingVideo(true);
      setIsPlayingAnim(false);
      stopAudioPreview();
      setScrubTimeSec(null);
      setVideoExportProgress(2);
      setVideoExportLabel(
        scope === 'all' && curList.length > 1
          ? `Preparando sequência (${curList.length} slides · ${spec.shortLabel})...`
          : `Preparando vídeo HD ${spec.width}×${spec.height}...`
      );

      try {
        const result = await exportStoriesToVideo({
          stories: curList,
          brand: stateRef.current.brand,
          canvasFormat: fmt,
          audio: audio && audio.enabled ? audio : null,
          fps: 30,
          transitionSec: 0.55,
          onProgress: (pct, label) => {
            setVideoExportProgress(pct);
            setVideoExportLabel(label);
          },
        });

        const url = URL.createObjectURL(result.blob);
        const a = document.createElement('a');
        a.href = url;
        const baseName =
          scope === 'all' && curList.length > 1
            ? `storylab-sequencia-${curList.length}-${spec.id}`
            : curList[0].name.replace(/[^a-zA-Z0-9_-]/g, '_');
        a.download = `${baseName}-animado.${result.ext}`;
        a.rel = 'noopener';
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        window.setTimeout(() => {
          a.remove();
          URL.revokeObjectURL(url);
        }, 10000);
        const audioTag = audio && audio.enabled ? ' com áudio' : '';
        showToast(
          scope === 'all' && curList.length > 1
            ? `Download solicitado — sequência (${curList.length} slides${audioTag}) em .${result.ext}`
            : `Download solicitado — vídeo ${spec.width}×${spec.height}${audioTag} em .${result.ext}`
        );
      } catch {
        showToast('Não foi possível exportar o vídeo neste navegador.');
      } finally {
        setIsExportingVideo(false);
        setVideoExportProgress(0);
        setVideoExportLabel('');
      }
    },
    [showToast]
  );

  // ==================== MULTI-FORMAT MAGIC RESIZE ====================
  const changeCanvasFormat = useCallback(
    (nextFormat: CanvasFormatId) => {
      const prevFormat = stateRef.current.canvasFormat;
      if (prevFormat === nextFormat) return;
      const nextSpec = getCanvasFormatSpec(nextFormat);
      const adapted = stateRef.current.stories.map((st) => adaptStoryToFormat(st, prevFormat, nextFormat));
      setCanvasFormat(nextFormat);
      setStories(adapted);
      pushSnapshot(adapted, stateRef.current.currentStoryId, stateRef.current.selectedLayerId);
      showToast(`Formato alterado para ${nextSpec.label} — camadas adaptadas!`);
    },
    [pushSnapshot, showToast]
  );

  // ==================== PROJECT AUDIO SOUNDTRACK ====================
  const uploadProjectAudio = useCallback(
    async (file: File) => {
      setSaveStatus('saving');
      try {
        const durationSec = await probeAudioFileDuration(file);
        const assetId = await assetStore.registerFile(file);
        const cfg: ProjectAudioConfig = {
          assetId,
          name: file.name.replace(/\.[^.]+$/, '').slice(0, 34) || 'Trilha Local',
          durationSec: Number(durationSec.toFixed(2)),
          startSec: 0,
          volume: 85,
          fadeOutSec: 1.2,
          enabled: true,
        };
        setProjectAudio(cfg);
        showToast(`Áudio "${cfg.name}" carregado (${Math.round(cfg.durationSec)}s)!`);
      } catch (err) {
        if (err instanceof StoragePersistenceError) {
          reportStorageError(err);
        } else {
          setSaveStatus('error');
          showToast('Não foi possível ler o arquivo de áudio (use MP3, WAV ou M4A).');
        }
      }
    },
    [showToast, reportStorageError]
  );

  const updateProjectAudio = useCallback((patch: Partial<ProjectAudioConfig>) => {
    setProjectAudio((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);

  const removeProjectAudio = useCallback(() => {
    stopAudioPreview();
    setProjectAudio(null);
    showToast('Trilha sonora removida do projeto.');
  }, [showToast]);

  // ==================== BRAND KIT PRO (LOGO + 1-CLICK HARMONIZE) ====================
  const uploadBrandLogo = useCallback(
    async (file: File) => {
      setSaveStatus('saving');
      try {
        const assetId = await assetStore.registerFile(file);
        const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 26) || 'Logo Marca';
        setBrand((prev) => ({ ...prev, logoAssetId: assetId, logoName: cleanName }));
        setAssetRevision((v) => v + 1);
        showToast(`Logo "${cleanName}" salva no Kit de Marca!`);
      } catch (err) {
        if (err instanceof StoragePersistenceError) {
          reportStorageError(err);
        } else {
          setSaveStatus('error');
          showToast('Não foi possível carregar o arquivo da logo.');
        }
      }
    },
    [showToast, reportStorageError]
  );

  const removeBrandLogo = useCallback(() => {
    setBrand((prev) => ({ ...prev, logoAssetId: undefined, logoName: undefined }));
    showToast('Logo removida do Kit de Marca.');
  }, [showToast]);

  const insertBrandWatermark = useCallback(() => {
    const br = stateRef.current.brand;
    if (!br.logoAssetId) {
      showToast('Envie sua logo PNG no Kit de Marca primeiro.');
      return;
    }
    const spec = getCanvasFormatSpec(stateRef.current.canvasFormat);
    const img = assetStore.getImage(br.logoAssetId);
    const natW = img?.naturalWidth || 320;
    const natH = img?.naturalHeight || 160;
    const aspect = natW / Math.max(1, natH);
    const targetW = aspect >= 1 ? 220 : Math.round(160 * aspect);
    const targetH = Math.round(targetW / Math.max(0.25, aspect));

    addImageLayer(br.logoAssetId, br.logoName ? `Logo · ${br.logoName}` : 'Marca d’Água', {
      x: Math.round(spec.width - spec.safeSide - targetW / 2 - 12),
      y: Math.round(spec.height - spec.safeBottom - targetH / 2 - 12),
      w: targetW,
      h: targetH,
      opacity: 85,
      shape: 'none',
      radius: 0,
      shadowPreset: 'soft',
      shadowBlur: 10,
    });
    showToast('Logo inserida como marca d’água na Zona Segura!');
  }, [addImageLayer, showToast]);

  const applyBrandKitToCurrentStory = useCallback(() => {
    const br = stateRef.current.brand;
    const curId = stateRef.current.currentStoryId;
    const [primary, secondary, accent, light, dark] = br.colors;

    setStories((prev) => {
      const next = prev.map((st) => {
        if (st.id !== curId) return st;
        let textCount = 0;
        const updatedLayers: StudioLayer[] = st.layers.map((l) => {
          if (l.type === 'sticker') {
            const isHeadline = textCount === 0 || l.fontSize >= 56;
            textCount++;
            return {
              ...l,
              fontFamily: isHeadline ? br.primaryFont : br.secondaryFont,
              color: l.effect === 'highlight' || l.effect === 'pill' ? '#FFFFFF' : isHeadline ? light || '#FFFFFF' : '#FFFFFF',
              color2: isHeadline ? primary : secondary,
              shadowColor: primary,
            };
          }
          if (l.type === 'widget') {
            return {
              ...l,
              color: primary,
            };
          }
          if (l.type === 'shape') {
            return {
              ...l,
              fillColor: primary,
              fillColor2: secondary,
            };
          }
          if (l.type === 'image' && (l.borderWidth ?? 0) > 0) {
            return {
              ...l,
              borderColor: light || '#FFFFFF',
            };
          }
          return l;
        });

        const nextBgConfig = st.bgConfig
          ? {
              ...st.bgConfig,
              color1: dark || '#0F172A',
              color2: primary || '#845EF7',
              patternColor: accent || '#F59E0B',
            }
          : {
              mode: 'gradient' as const,
              color1: dark || '#0F172A',
              color2: primary || '#845EF7',
              angle: 145,
              pattern: 'none' as const,
              patternColor: light || '#FFFFFF',
              patternOpacity: 16,
              patternScale: 100,
            };

        return {
          ...st,
          bg: dark || st.bg,
          bgConfig: nextBgConfig,
          layers: updatedLayers,
        };
      });
      pushSnapshot(next, curId, stateRef.current.selectedLayerId);
      return next;
    });
    showToast('Kit de Marca aplicado ao Story atual (fontes, cores e fundo)!');
  }, [pushSnapshot, showToast]);

  // ==================== COPY & PASTE STYLES (LAYERS & STORIES) ====================
  const copyLayerStyle = useCallback(
    (layerId: string) => {
      const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      const layer = cur?.layers.find((l) => l.id === layerId);
      if (!layer) return;
      const style: CopiedLayerStyle = {
        sourceType: layer.type,
        opacity: layer.opacity,
        blend: layer.blend,
        shadowPreset: layer.shadowPreset,
        shadowBlur: layer.shadowBlur,
        shadowColor: layer.shadowColor,
        animation: layer.animation ? clone(layer.animation) : undefined,
      };
      if (layer.type === 'sticker') {
        style.fontFamily = layer.fontFamily;
        style.fontSize = layer.fontSize;
        style.fontWeight = layer.fontWeight;
        style.italic = layer.italic;
        style.align = layer.align;
        style.letterSpacing = layer.letterSpacing;
        style.lineHeight = layer.lineHeight;
        style.color = layer.color;
        style.color2 = layer.color2;
        style.effect = layer.effect;
        style.curveStrength = layer.curveStrength;
        style.textGradient = layer.textGradient;
        style.neonGlow = layer.neonGlow;
        style.neonColor = layer.neonColor;
        style.outlineColor = layer.outlineColor;
        style.outlineWidth = layer.outlineWidth;
      } else if (layer.type === 'widget') {
        style.widgetTheme = layer.theme;
        style.widgetColor = layer.color;
      } else if (layer.type === 'image') {
        style.imageShape = layer.shape;
        style.imageRadius = layer.radius;
        style.borderWidth = layer.borderWidth;
        style.borderColor = layer.borderColor;
        style.kenBurns = layer.kenBurns;
        style.photoGrading = layer.grading ? clone(layer.grading) : undefined;
      } else if (layer.type === 'shape') {
        style.shapeFillMode = layer.fillMode;
        style.shapeFillColor = layer.fillColor;
        style.shapeFillColor2 = layer.fillColor2;
        style.shapeStrokeColor = layer.strokeColor;
        style.shapeStrokeWidth = layer.strokeWidth;
        style.shapeRadius = layer.radius;
      }
      setCopiedLayerStyle(style);
      showToast(`Estilo de "${layer.name}" copiado!`);
    },
    [showToast]
  );

  const pasteLayerStyle = useCallback(
    (layerId: string) => {
      if (!copiedLayerStyle) {
        showToast('Copie o estilo de uma camada primeiro.');
        return;
      }
      updateLayer(
        layerId,
        (l) => {
          const common = {
            opacity: copiedLayerStyle.opacity,
            blend: copiedLayerStyle.blend,
            shadowPreset: copiedLayerStyle.shadowPreset,
            shadowBlur: copiedLayerStyle.shadowBlur,
            shadowColor: copiedLayerStyle.shadowColor,
            animation: copiedLayerStyle.animation ? clone(copiedLayerStyle.animation) : l.animation,
          };
          if (l.type === 'sticker' && copiedLayerStyle.sourceType === 'sticker') {
            return {
              ...l,
              ...common,
              fontFamily: copiedLayerStyle.fontFamily ?? l.fontFamily,
              fontSize: copiedLayerStyle.fontSize ?? l.fontSize,
              fontWeight: copiedLayerStyle.fontWeight ?? l.fontWeight,
              italic: copiedLayerStyle.italic ?? l.italic,
              align: copiedLayerStyle.align ?? l.align,
              letterSpacing: copiedLayerStyle.letterSpacing ?? l.letterSpacing,
              lineHeight: copiedLayerStyle.lineHeight ?? l.lineHeight,
              color: copiedLayerStyle.color ?? l.color,
              color2: copiedLayerStyle.color2 ?? l.color2,
              effect: copiedLayerStyle.effect ?? l.effect,
              curveStrength: copiedLayerStyle.curveStrength ?? l.curveStrength,
              textGradient: copiedLayerStyle.textGradient ?? l.textGradient,
              neonGlow: copiedLayerStyle.neonGlow ?? l.neonGlow,
              neonColor: copiedLayerStyle.neonColor ?? l.neonColor,
              outlineColor: copiedLayerStyle.outlineColor ?? l.outlineColor,
              outlineWidth: copiedLayerStyle.outlineWidth ?? l.outlineWidth,
            };
          }
          if (l.type === 'widget' && copiedLayerStyle.sourceType === 'widget') {
            return {
              ...l,
              ...common,
              theme: copiedLayerStyle.widgetTheme ?? l.theme,
              color: copiedLayerStyle.widgetColor ?? l.color,
            };
          }
          if (l.type === 'image' && copiedLayerStyle.sourceType === 'image') {
            return {
              ...l,
              ...common,
              shape: copiedLayerStyle.imageShape ?? l.shape,
              radius: copiedLayerStyle.imageRadius ?? l.radius,
              borderWidth: copiedLayerStyle.borderWidth ?? l.borderWidth,
              borderColor: copiedLayerStyle.borderColor ?? l.borderColor,
              kenBurns: copiedLayerStyle.kenBurns ?? l.kenBurns,
              grading: copiedLayerStyle.photoGrading ? clone(copiedLayerStyle.photoGrading) : l.grading,
            };
          }
          if (l.type === 'shape' && copiedLayerStyle.sourceType === 'shape') {
            return {
              ...l,
              ...common,
              fillMode: copiedLayerStyle.shapeFillMode ?? l.fillMode,
              fillColor: copiedLayerStyle.shapeFillColor ?? l.fillColor,
              fillColor2: copiedLayerStyle.shapeFillColor2 ?? l.fillColor2,
              strokeColor: copiedLayerStyle.shapeStrokeColor ?? l.strokeColor,
              strokeWidth: copiedLayerStyle.shapeStrokeWidth ?? l.strokeWidth,
              radius: copiedLayerStyle.shapeRadius ?? l.radius,
            };
          }
          return { ...l, ...common } as StudioLayer;
        },
        true
      );
      showToast('Estilo colado na camada selecionada!');
    },
    [copiedLayerStyle, updateLayer, showToast]
  );

  const saveSelectedLayerStyleToBrand = useCallback(
    (rawName: string, explicitKind?: SavedBrandStyleKind) => {
      const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
      const layer = cur?.layers.find((l) => l.id === selectedLayerId);
      if (!layer) {
        showToast('Selecione uma camada no canvas para salvar o estilo.');
        return;
      }
      const style: CopiedLayerStyle = {
        sourceType: layer.type,
        opacity: layer.opacity,
        blend: layer.blend,
        shadowPreset: layer.shadowPreset,
        shadowBlur: layer.shadowBlur,
        shadowColor: layer.shadowColor,
        animation: layer.animation ? clone(layer.animation) : undefined,
      };
      if (layer.type === 'sticker') {
        style.fontFamily = layer.fontFamily;
        style.fontSize = layer.fontSize;
        style.fontWeight = layer.fontWeight;
        style.italic = layer.italic;
        style.align = layer.align;
        style.letterSpacing = layer.letterSpacing;
        style.lineHeight = layer.lineHeight;
        style.color = layer.color;
        style.color2 = layer.color2;
        style.effect = layer.effect;
        style.curveStrength = layer.curveStrength;
        style.textGradient = layer.textGradient;
        style.neonGlow = layer.neonGlow;
        style.neonColor = layer.neonColor;
        style.outlineColor = layer.outlineColor;
        style.outlineWidth = layer.outlineWidth;
      } else if (layer.type === 'widget') {
        style.widgetTheme = layer.theme;
        style.widgetColor = layer.color;
      } else if (layer.type === 'image') {
        style.imageShape = layer.shape;
        style.imageRadius = layer.radius;
        style.borderWidth = layer.borderWidth;
        style.borderColor = layer.borderColor;
        style.kenBurns = layer.kenBurns;
        style.photoGrading = layer.grading ? clone(layer.grading) : undefined;
      } else if (layer.type === 'shape') {
        style.shapeFillMode = layer.fillMode;
        style.shapeFillColor = layer.fillColor;
        style.shapeFillColor2 = layer.fillColor2;
        style.shapeStrokeColor = layer.strokeColor;
        style.shapeStrokeWidth = layer.strokeWidth;
        style.shapeRadius = layer.radius;
      }

      const inferredKind: SavedBrandStyleKind =
        explicitKind ||
        (layer.type === 'sticker'
          ? 'text'
          : layer.type === 'image'
          ? 'frame'
          : layer.type === 'shape' || layer.type === 'widget'
          ? 'card'
          : 'shadow');

      const name = (rawName || '').trim() || `Estilo ${layer.name}`;
      const entry: SavedBrandStyle = {
        id: `bstyle_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name,
        kind: inferredKind,
        style,
        createdAt: Date.now(),
      };
      const existing = stateRef.current.brand.savedStyles || [];
      updateBrand({ savedStyles: [entry, ...existing].slice(0, 24) });
      showToast(`Estilo "${name}" salvo no Kit de Marca!`);
    },
    [selectedLayerId, updateBrand, showToast]
  );

  const applySavedBrandStyle = useCallback(
    (styleId: string) => {
      const entry = (stateRef.current.brand.savedStyles || []).find((s) => s.id === styleId);
      if (!entry) return;
      if (!selectedLayerId) {
        showToast('Selecione uma camada no canvas para aplicar o estilo.');
        return;
      }
      const st = entry.style;
      updateLayer(
        selectedLayerId,
        (l) => {
          if (entry.kind === 'shadow') {
            return {
              ...l,
              shadowPreset: st.shadowPreset,
              shadowBlur: st.shadowBlur,
              shadowColor: st.shadowColor,
            };
          }
          const common = {
            opacity: st.opacity,
            blend: st.blend,
            shadowPreset: st.shadowPreset,
            shadowBlur: st.shadowBlur,
            shadowColor: st.shadowColor,
          };
          if (l.type === 'sticker' && st.sourceType === 'sticker') {
            return {
              ...l,
              ...common,
              fontFamily: st.fontFamily ?? l.fontFamily,
              fontSize: st.fontSize ?? l.fontSize,
              fontWeight: st.fontWeight ?? l.fontWeight,
              italic: st.italic ?? l.italic,
              align: st.align ?? l.align,
              letterSpacing: st.letterSpacing ?? l.letterSpacing,
              lineHeight: st.lineHeight ?? l.lineHeight,
              color: st.color ?? l.color,
              color2: st.color2 ?? l.color2,
              effect: st.effect ?? l.effect,
              curveStrength: st.curveStrength ?? l.curveStrength,
              textGradient: st.textGradient ?? l.textGradient,
              neonGlow: st.neonGlow ?? l.neonGlow,
              neonColor: st.neonColor ?? l.neonColor,
              outlineColor: st.outlineColor ?? l.outlineColor,
              outlineWidth: st.outlineWidth ?? l.outlineWidth,
            };
          }
          if (l.type === 'image' && st.sourceType === 'image') {
            return {
              ...l,
              ...common,
              shape: st.imageShape ?? l.shape,
              radius: st.imageRadius ?? l.radius,
              borderWidth: st.borderWidth ?? l.borderWidth,
              borderColor: st.borderColor ?? l.borderColor,
              kenBurns: st.kenBurns ?? l.kenBurns,
              grading: st.photoGrading ? clone(st.photoGrading) : l.grading,
            };
          }
          if (l.type === 'shape' && st.sourceType === 'shape') {
            return {
              ...l,
              ...common,
              fillMode: st.shapeFillMode ?? l.fillMode,
              fillColor: st.shapeFillColor ?? l.fillColor,
              fillColor2: st.shapeFillColor2 ?? l.fillColor2,
              strokeColor: st.shapeStrokeColor ?? l.strokeColor,
              strokeWidth: st.shapeStrokeWidth ?? l.strokeWidth,
              radius: st.shapeRadius ?? l.radius,
            };
          }
          if (l.type === 'widget' && st.sourceType === 'widget') {
            return {
              ...l,
              ...common,
              theme: st.widgetTheme ?? l.theme,
              color: st.widgetColor ?? l.color,
            };
          }
          return { ...l, ...common } as StudioLayer;
        },
        true
      );
      showToast(`Estilo "${entry.name}" aplicado!`);
    },
    [selectedLayerId, updateLayer, showToast]
  );

  const deleteSavedBrandStyle = useCallback(
    (styleId: string) => {
      const existing = stateRef.current.brand.savedStyles || [];
      updateBrand({ savedStyles: existing.filter((s) => s.id !== styleId) });
      showToast('Estilo removido do Kit de Marca.');
    },
    [updateBrand, showToast]
  );

  const copyStoryStyle = useCallback(() => {
    const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
    if (!cur) return;
    setCopiedStoryStyle({
      bg: cur.bg,
      bgConfig: cur.bgConfig ? clone(cur.bgConfig) : undefined,
      frame: cur.frame,
      transition: cur.transition,
      filter: clone(cur.filter),
      gobo: clone(cur.gobo),
      effects: clone(cur.effects),
    });
    showToast(`Look do "${cur.name}" copiado (filtros, gobo, fundo e efeitos)!`);
  }, [showToast]);

  const pasteStoryStyle = useCallback(() => {
    if (!copiedStoryStyle) {
      showToast('Copie o look de um Story primeiro.');
      return;
    }
    updateCurrentStory(
      (s) => ({
        ...s,
        bg: copiedStoryStyle.bg,
        bgConfig: copiedStoryStyle.bgConfig ? clone(copiedStoryStyle.bgConfig) : undefined,
        frame: copiedStoryStyle.frame,
        transition: copiedStoryStyle.transition,
        filter: clone(copiedStoryStyle.filter),
        gobo: clone(copiedStoryStyle.gobo),
        effects: clone(copiedStoryStyle.effects),
      }),
      true
    );
    showToast('Look colado no Story atual!');
  }, [copiedStoryStyle, updateCurrentStory, showToast]);

  const applyStoryStyleToAll = useCallback(() => {
    const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
    if (!cur) return;
    setStories((prev) => {
      const next = prev.map((st) =>
        st.id === cur.id
          ? st
          : {
              ...st,
              bg: cur.bg,
              bgConfig: cur.bgConfig ? clone(cur.bgConfig) : undefined,
              frame: cur.frame,
              transition: cur.transition,
              filter: clone(cur.filter),
              gobo: clone(cur.gobo),
              effects: clone(cur.effects),
            }
      );
      pushSnapshot(next, cur.id, stateRef.current.selectedLayerId);
      return next;
    });
    showToast(`Look do "${cur.name}" aplicado em todos os ${stateRef.current.stories.length} slides!`);
  }, [pushSnapshot, showToast]);

  // ==================== MULTI-PROJECT LIBRARY ACTIONS ====================
  const activeProjectName = useMemo(() => {
    const found = projects.find((p) => p.id === activeProjectId);
    return found?.name || 'Campanha Principal';
  }, [projects, activeProjectId]);

  const flushActiveProjectSnapshot = useCallback(async () => {
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const seq = ++saveSeqRef.current;
    const capturedActiveId = stateRef.current.activeProjectId;
    const capturedStories = clone(stateRef.current.stories);
    const capturedCurrentStoryId = stateRef.current.currentStoryId;
    const capturedBrand = clone(stateRef.current.brand);
    const capturedFormat = stateRef.current.canvasFormat;
    const capturedAudio = stateRef.current.projectAudio
      ? clone(stateRef.current.projectAudio)
      : null;
    const capturedCaption = clone(stateRef.current.captionData);
    const targetProjectId = capturedActiveId || '__workspace__';
    const opId = beginTrackedSave(targetProjectId);

    return projectSaveQueueRef.current.enqueue(targetProjectId, async () => {
      try {
        const snap = buildActiveProjectSnapshot({
          activeProjectId: capturedActiveId,
          projects: stateRef.current.projects,
          stories: capturedStories,
          currentStoryId: capturedCurrentStoryId,
          brand: capturedBrand,
          canvasFormat: capturedFormat,
          projectAudio: capturedAudio,
          captionData: capturedCaption,
        });

        const wsRes = await saveWorkspaceDB(snap.workspace);
        const projRes = snap.updatedProject
          ? await saveProjectDB(snap.updatedProject)
          : { ok: true as const, storage: 'indexeddb' as const };

        const ok = wsRes.ok && projRes.ok;
        const error =
          (!projRes.ok && 'error' in projRes && projRes.error) ||
          (!wsRes.ok && wsRes.error) ||
          undefined;
        const quotaExceeded = Boolean(
          (!projRes.ok && 'quotaExceeded' in projRes && projRes.quotaExceeded) ||
            (!wsRes.ok && wsRes.quotaExceeded)
        );

        let finalProjects = snap.updatedProjects;
        if (ok && snap.updatedProject) {
          const savedProj = snap.updatedProject;
          finalProjects = stateRef.current.projects.map((p) =>
            p.id === savedProj.id ? savedProj : p
          );
          stateRef.current.projects = finalProjects;
          setProjects((prev) => prev.map((p) => (p.id === savedProj.id ? savedProj : p)));
        }

        finishTrackedSave(opId, targetProjectId, { ok, error });
        return {
          ok,
          seq,
          error,
          quotaExceeded,
          updatedProject: snap.updatedProject,
          updatedProjects: finalProjects,
          workspace: snap.workspace,
        };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Falha ao salvar alterações no armazenamento local.';
        finishTrackedSave(opId, targetProjectId, { ok: false, error: msg });
        throw err;
      }
    });
  }, [beginTrackedSave, finishTrackedSave]);

  const applyVisualStandardization = useCallback(
    async (
      options: PageStyleSyncOptions
    ): Promise<{ ok: boolean; updatedCount: number; error?: string }> => {
      const prevStories = clone(stateRef.current.stories);
      const br = stateRef.current.brand;
      const fmt = stateRef.current.canvasFormat;
      const logoImg = br.logoAssetId ? assetStore.getImage(br.logoAssetId) : undefined;
      const nextStories = applyPageStyleSync(prevStories, br, fmt, {
        ...options,
        logoNaturalWidth: options.logoNaturalWidth ?? logoImg?.naturalWidth,
        logoNaturalHeight: options.logoNaturalHeight ?? logoImg?.naturalHeight,
      });

      setSaveStatus('saving');
      setSaveErrorMessage(null);
      stateRef.current.stories = nextStories;
      const flushRes = await flushActiveProjectSnapshot();
      if (!flushRes.ok) {
        // Revert in-memory stories to preserve original project on storage failure
        stateRef.current.stories = prevStories;
        setStories(prevStories);
        const msg = flushRes.error || 'Falha ao salvar a padronização visual.';
        reportStorageError(msg);
        showToast(`Padronização cancelada: ${msg}`);
        return { ok: false, updatedCount: 0, error: msg };
      }

      setStories(nextStories);
      pushSnapshot(nextStories, stateRef.current.currentStoryId, stateRef.current.selectedLayerId);
      setSaveStatus('saved');
      setSaveErrorMessage(null);
      const count = options.targetStoryIds.length;
      showToast(`Identidade visual aplicada em ${count} ${count === 1 ? 'página' : 'páginas'}!`);
      return { ok: true, updatedCount: count };
    },
    [flushActiveProjectSnapshot, pushSnapshot, reportStorageError, showToast]
  );

  const activateProjectRecord = useCallback(
    (target: ProjectRecord) => {
      stopAudioPreview();
      const restoredStories = target.stories?.length
        ? clone(target.stories)
        : [createDefaultStory('Story 1')];
      const restoredCurrentId = restoredStories.some((s) => s.id === target.currentStoryId)
        ? target.currentStoryId
        : restoredStories[0].id;
      const restoredBrand = { ...DEFAULT_BRAND, ...(target.brand || {}) };
      const restoredFormat = target.canvasFormat || 'story-9-16';
      const restoredAudio = target.audio ? clone(target.audio) : null;
      const restoredCaption = { ...DEFAULT_CAPTION, ...(target.captionData || {}) };

      stateRef.current.activeProjectId = target.id;
      stateRef.current.canvasFormat = restoredFormat;
      stateRef.current.projectAudio = restoredAudio;
      stateRef.current.captionData = restoredCaption;
      stateRef.current.stories = restoredStories;
      stateRef.current.currentStoryId = restoredCurrentId;
      stateRef.current.brand = restoredBrand;

      setActiveProjectId(target.id);
      setCanvasFormat(restoredFormat);
      setProjectAudio(restoredAudio);
      setCaptionData(restoredCaption);
      setStories(restoredStories);
      setCurrentStoryId(restoredCurrentId);
      setBrand(restoredBrand);
      setSelectionIds([]);
      setActiveGridCellIdx(null);
      setIsPlayingAnim(false);
      setScrubTimeSec(null);
      historyRef.current = [];
      historyIdxRef.current = -1;
      pushSnapshot(restoredStories, restoredCurrentId, null);
      setAssetRevision((v) => v + 1);
    },
    [pushSnapshot, setSelectionIds]
  );

  const triggerJsonDownload = useCallback((payload: unknown, fileName: string) => {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    window.setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 10000);
  }, []);

  const saveNow = useCallback(async () => {
    setSaveStatus('saving');
    setSaveErrorMessage(null);
    try {
      const res = await flushActiveProjectSnapshot();
      if (res.ok) {
        setSaveErrorMessage(null);
        setSaveStatus('saved');
        showToast('Projeto salvo com sucesso no dispositivo');
      } else {
        const msg = res.error || 'Falha ao gravar dados no armazenamento local.';
        setSaveStatus('error');
        setSaveErrorMessage(msg);
        showToast(`Erro ao salvar: ${msg}`);
      }
    } catch (err) {
      reportStorageError(err);
    }
  }, [flushActiveProjectSnapshot, showToast, reportStorageError]);

  const createNewProject = useCallback(
    async (customName?: string) => {
      setSaveStatus('saving');
      const flushRes = await flushActiveProjectSnapshot();
      if (!flushRes.ok) {
        const msg = flushRes.error || 'Falha ao salvar projeto atual.';
        setSaveStatus('error');
        setSaveErrorMessage(msg);
        showToast(`Não foi possível criar novo projeto: ${msg}`);
        return;
      }

      const now = Date.now();
      const name = (customName || '').trim() || `Projeto ${flushRes.updatedProjects.length + 1}`;
      const freshStory = createDefaultStory('Story 1');
      const built =
        demoPhotos.length > 0
          ? buildTemplateStory('rotina', freshStory, demoPhotos, stateRef.current.brand)
          : freshStory;
      const newProj: ProjectRecord = {
        id: `proj_${now}_${Math.random().toString(36).slice(2, 5)}`,
        name,
        canvasFormat: 'story-9-16',
        audio: null,
        captionData: { ...DEFAULT_CAPTION },
        stories: [built],
        currentStoryId: built.id,
        brand: clone(stateRef.current.brand),
        createdAt: now,
        updatedAt: now,
      };
      const saveRes = await saveProjectDB(newProj);
      if (!saveRes.ok) {
        reportStorageError(saveRes.error);
        return;
      }
      const nextProjects = [newProj, ...flushRes.updatedProjects];
      stateRef.current.projects = nextProjects;
      setProjects(nextProjects);
      activateProjectRecord(newProj);
      const wsRes = await saveWorkspaceDB({
        key: 'main',
        activeProjectId: newProj.id,
        canvasFormat: newProj.canvasFormat,
        audio: null,
        captionData: { ...DEFAULT_CAPTION },
        stories: clone(newProj.stories),
        currentStoryId: newProj.currentStoryId,
        brand: clone(newProj.brand),
        updatedAt: now,
      });
      if (wsRes.ok) {
        setSaveStatus('saved');
        setSaveErrorMessage(null);
      } else {
        reportStorageError(wsRes.error);
      }
      showToast(`Projeto "${name}" criado!`);
    },
    [demoPhotos, flushActiveProjectSnapshot, activateProjectRecord, showToast, reportStorageError]
  );

  const applyingQuickCreateRef = useRef(false);

  const applyQuickCreateStories = useCallback(
    async (
      rawStories: StoryDoc[],
      sourceFormat: CanvasFormatId = 'story-9-16',
      mode: 'replace' | 'new-story' | 'new-project' = 'new-story',
      options?: { reuseProjectId?: string }
    ): Promise<{ ok: boolean; error?: string; orphanProjectId?: string; rollbackFailed?: boolean }> => {
      if (!rawStories.length) {
        return { ok: false, error: 'Nenhuma página foi gerada para abrir.' };
      }
      if (applyingQuickCreateRef.current) {
        return { ok: false, error: 'Operação já em andamento. Aguarde...' };
      }
      const fmt = stateRef.current.canvasFormat;

      if (mode === 'new-project') {
        applyingQuickCreateRef.current = true;
        setSaveStatus('saving');
        try {
          const spec = getCanvasFormatSpec(sourceFormat);
          const res = await persistNewQuickProject(
            {
              stories: rawStories,
              format: sourceFormat,
              formatShortLabel: spec.shortLabel,
              brand: stateRef.current.brand,
              defaultCaption: DEFAULT_CAPTION,
              reuseProjectId: options?.reuseProjectId,
            },
            {
              flushPrevious: flushActiveProjectSnapshot,
              saveProject: saveProjectDB,
              saveWorkspace: saveWorkspaceDB,
              deleteProject: deleteProjectDB,
            }
          );

          if (!res.ok || !res.newProject || !res.updatedProjects) {
            const msg = res.error || 'Falha ao salvar o novo projeto no armazenamento local.';
            setSaveStatus('error');
            setSaveErrorMessage(msg);
            showToast(`Não foi possível criar novo projeto: ${msg}`);
            return {
              ok: false,
              error: msg,
              orphanProjectId: res.orphanProjectId,
              rollbackFailed: res.rollbackFailed,
            };
          }

          stateRef.current.projects = res.updatedProjects;
          setProjects(res.updatedProjects);
          activateProjectRecord(res.newProject);
          pushSnapshot(res.newProject.stories, res.newProject.currentStoryId, null);
          setSaveStatus('saved');
          setSaveErrorMessage(null);
          showToast(`Novo projeto criado em ${spec.label}!`);
          return { ok: true };
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Erro ao criar novo projeto.';
          setSaveStatus('error');
          setSaveErrorMessage(msg);
          showToast(`Não foi possível criar novo projeto: ${msg}`);
          return { ok: false, error: msg };
        } finally {
          applyingQuickCreateRef.current = false;
        }
      }

      if (mode === 'replace') {
        setCanvasFormat(sourceFormat);
        setStories(rawStories);
        setCurrentStoryId(rawStories[0].id);
        setSelectionIds([]);
        setActiveGridCellIdx(null);
        pushSnapshot(rawStories, rawStories[0].id, null);
        showToast(
          rawStories.length > 1
            ? `${rawStories.length} páginas criadas no editor completo!`
            : 'Arte criada no editor completo!'
        );
        return { ok: true };
      }

      const adapted = rawStories.map((st) =>
        fmt !== sourceFormat ? adaptStoryToFormat(st, sourceFormat, fmt) : st
      );
      setStories((prev) => {
        const next = [...prev, ...adapted];
        pushSnapshot(next, adapted[0].id, null);
        return next;
      });
      setCurrentStoryId(adapted[0].id);
      setSelectionIds([]);
      setActiveGridCellIdx(null);
      showToast(
        adapted.length > 1
          ? `${adapted.length} páginas adicionadas ao projeto!`
          : 'Página adicionada ao projeto!'
      );
      return { ok: true };
    },
    [
      activateProjectRecord,
      flushActiveProjectSnapshot,
      pushSnapshot,
      setSelectionIds,
      showToast,
    ]
  );

  const switchProject = useCallback(
    async (projectId: string, projectOverride?: ProjectRecord): Promise<boolean> => {
      const target = projectOverride || stateRef.current.projects.find((p) => p.id === projectId);
      if (!target) return false;
      if (!projectOverride && projectId === stateRef.current.activeProjectId) return true;

      const flushRes = await flushActiveProjectSnapshot();
      if (!flushRes.ok) {
        // ABORT project switch on persistence failure — keep current edits safe in memory!
        const msg = flushRes.error || 'Falha ao gravar alterações do projeto atual.';
        showToast(`Troca cancelada: ${msg} Suas alterações permanecem abertas.`);
        return false;
      }

      const freshTarget =
        projectOverride || flushRes.updatedProjects.find((p) => p.id === projectId) || target;
      activateProjectRecord(freshTarget);

      const wsOpId = beginTrackedSave(freshTarget.id);
      const wsRes = await projectSaveQueueRef.current.enqueue(freshTarget.id, () =>
        saveWorkspaceDB({
          key: 'main',
          activeProjectId: freshTarget.id,
          canvasFormat: freshTarget.canvasFormat || 'story-9-16',
          audio: freshTarget.audio ? clone(freshTarget.audio) : null,
          captionData: { ...DEFAULT_CAPTION, ...(freshTarget.captionData || {}) },
          stories: clone(freshTarget.stories),
          currentStoryId: freshTarget.currentStoryId || freshTarget.stories[0]?.id,
          brand: { ...DEFAULT_BRAND, ...(freshTarget.brand || {}) },
          updatedAt: Date.now(),
        })
      );

      finishTrackedSave(wsOpId, freshTarget.id, { ok: wsRes.ok, error: wsRes.error });
      if (!wsRes.ok) {
        showToast(`Aviso ao atualizar área de trabalho: ${wsRes.error || 'erro de armazenamento'}`);
        return true;
      }

      showToast(`Projeto "${freshTarget.name}" aberto com sucesso!`);
      return true;
    },
    [flushActiveProjectSnapshot, activateProjectRecord, beginTrackedSave, finishTrackedSave, showToast]
  );

  const duplicateProject = useCallback(
    async (projectId: string) => {
      setSaveStatus('saving');
      const flushRes = await flushActiveProjectSnapshot();
      if (!flushRes.ok) {
        reportStorageError(flushRes.error);
        return;
      }
      const source = flushRes.updatedProjects.find((p) => p.id === projectId);
      if (!source) return;
      const now = Date.now();
      const copy: ProjectRecord = {
        ...clone(source),
        id: `proj_${now}_${Math.random().toString(36).slice(2, 5)}`,
        name: `${source.name} (cópia)`,
        createdAt: now,
        updatedAt: now,
      };
      const saveRes = await saveProjectDB(copy);
      if (!saveRes.ok) {
        reportStorageError(saveRes.error);
        return;
      }
      const next = [copy, ...flushRes.updatedProjects];
      stateRef.current.projects = next;
      setProjects(next);
      setSaveStatus('saved');
      setSaveErrorMessage(null);
      showToast(`Projeto "${copy.name}" duplicado!`);
    },
    [flushActiveProjectSnapshot, showToast, reportStorageError]
  );

  const reuseProject = useCallback(
    async (
      sourceProjectId: string,
      options: ReuseProjectOptions & { openAfterCreate?: boolean }
    ): Promise<PersistReuseProjectResult> => {
      if (reuseInFlightRef.current) {
        return { ok: false, error: 'Já existe uma cópia sendo criada. Aguarde.' };
      }
      reuseInFlightRef.current = true;
      try {
        setSaveStatus('saving');
        setSaveErrorMessage(null);

        const res = await persistReusedProject(
          sourceProjectId,
          {
            ...options,
            defaultCaption: DEFAULT_CAPTION,
            defaultBrand: DEFAULT_BRAND,
          },
          {
            flushPrevious: flushActiveProjectSnapshot,
            saveProjectCopy: saveReusedProjectCopyDB,
            saveWorkspace: saveWorkspaceDB,
            deleteProjectCopyIfUnchanged: deleteReusedProjectCopyIfUnchangedDB,
          }
        );

        if (res.updatedProjects) {
          stateRef.current.projects = res.updatedProjects;
          setProjects(res.updatedProjects);
        }

        if (!res.ok) {
          const msg = res.error || 'Não foi possível concluir a cópia.';
          reportStorageError(msg);
          if (res.stage === 'flush-original') {
            showToast(`Cópia cancelada: ${msg} Suas alterações permanecem abertas.`);
          } else {
            showToast(msg);
          }
          return res;
        }

        if (res.project && options.openAfterCreate !== false) {
          activateProjectRecord(res.project);
          showToast(`Cópia "${res.project.name}" aberta no editor!`);
        } else if (res.project) {
          showToast(`Cópia "${res.project.name}" salva na biblioteca!`);
        }

        setSaveStatus('saved');
        setSaveErrorMessage(null);
        return res;
      } finally {
        reuseInFlightRef.current = false;
      }
    },
    [flushActiveProjectSnapshot, activateProjectRecord, showToast, reportStorageError]
  );

  const renameProject = useCallback(
    async (projectId: string, name: string) => {
      const clean = name.trim();
      if (!clean) return;
      const target = stateRef.current.projects.find((p) => p.id === projectId);
      if (!target) return;
      setSaveStatus('saving');
      const updated: ProjectRecord = { ...target, name: clean, updatedAt: Date.now() };
      const saveRes = await saveProjectDB(updated);
      if (!saveRes.ok) {
        reportStorageError(saveRes.error);
        return;
      }
      const next = stateRef.current.projects.map((p) => (p.id === projectId ? updated : p));
      stateRef.current.projects = next;
      setProjects(next);
      setSaveStatus('saved');
      setSaveErrorMessage(null);
      showToast(`Projeto renomeado para "${clean}"`);
    },
    [showToast, reportStorageError]
  );

  const deleteProject = useCallback(
    async (projectId: string) => {
      const list = stateRef.current.projects;
      if (list.length <= 1) {
        showToast('Mantenha pelo menos 1 projeto ativo.');
        return;
      }
      setSaveStatus('saving');
      const delRes = await deleteProjectDB(projectId);
      if (!delRes.ok) {
        reportStorageError(delRes.error);
        return;
      }
      const remaining = list.filter((p) => p.id !== projectId);
      stateRef.current.projects = remaining;
      setProjects(remaining);
      if (projectId === stateRef.current.activeProjectId && remaining[0]) {
        const next = remaining[0];
        activateProjectRecord(next);
        const wsRes = await saveWorkspaceDB({
          key: 'main',
          activeProjectId: next.id,
          canvasFormat: next.canvasFormat || 'story-9-16',
          audio: next.audio ? clone(next.audio) : null,
          captionData: { ...DEFAULT_CAPTION, ...(next.captionData || {}) },
          stories: clone(next.stories),
          currentStoryId: next.currentStoryId || next.stories[0]?.id,
          brand: { ...DEFAULT_BRAND, ...(next.brand || {}) },
          updatedAt: Date.now(),
        });
        if (!wsRes.ok) {
          reportStorageError(wsRes.error);
          return;
        }
      }
      setSaveStatus('saved');
      setSaveErrorMessage(null);
      showToast('Projeto excluído.');
    },
    [activateProjectRecord, showToast, reportStorageError]
  );

  const exportCurrentProjectJson = useCallback(async () => {
    setSaveStatus('saving');
    const flushRes = await flushActiveProjectSnapshot();
    const curProj: ProjectRecord = flushRes.updatedProject || {
      id: stateRef.current.activeProjectId || 'proj_current',
      name: activeProjectName || 'Projeto Atual',
      canvasFormat: stateRef.current.canvasFormat,
      audio: stateRef.current.projectAudio ? clone(stateRef.current.projectAudio) : null,
      captionData: clone(stateRef.current.captionData),
      stories: clone(stateRef.current.stories),
      currentStoryId: stateRef.current.currentStoryId,
      brand: clone(stateRef.current.brand),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    if (flushRes.ok) {
      setSaveStatus('saved');
      setSaveErrorMessage(null);
    } else {
      setSaveStatus('error');
      setSaveErrorMessage(flushRes.error || 'Falha ao salvar localmente antes de exportar.');
    }

    const ids = collectAssetIdsFromStories(curProj.stories, [], [], curProj.brand, curProj.audio);
    const { assets, missing } = await assetStore.resolveAssetsForExport(ids);
    const payload = buildSingleProjectExportPayload(curProj, assets, missing);
    const fileName = `projeto-${curProj.name.toLowerCase().replace(/[^a-z0-9_-]/g, '_')}-${Date.now()}.json`;

    if (missing.length > 0) {
      setPendingIncompleteExport({
        kind: 'single-project',
        fileName,
        label: curProj.name,
        payload,
        missingAssetIds: missing,
      });
      return;
    }

    triggerJsonDownload(payload, fileName);
    if (flushRes.ok) {
      showToast(`Projeto "${curProj.name}" exportado com todos os arquivos!`);
    } else {
      showToast(`Projeto "${curProj.name}" exportado (atenção: falha ao salvar localmente).`);
    }
  }, [activeProjectName, flushActiveProjectSnapshot, triggerJsonDownload, showToast]);

  const importProjectJson = useCallback(
    async (file: File): Promise<boolean> => {
      try {
        const text = await file.text();
        const knownAssets = await assetStore.getAllKnownAssetsMap();
        const validation = validateBackupJson(text, {
          expectedKind: 'single-project',
          knownLocalAssetIds: new Set(knownAssets.keys()),
        });
        if (!validation.valid || !validation.normalized) {
          showToast(`Projeto inválido: ${validation.errors[0] || 'estrutura corrompida.'}`);
          return false;
        }

        setSaveStatus('saving');
        setSaveErrorMessage(null);

        // Save current active project first so existing edits are preserved
        const flushRes = await flushActiveProjectSnapshot();
        if (!flushRes.ok) {
          const msg = flushRes.error || 'Falha ao salvar o projeto atual antes da importação.';
          setSaveStatus('error');
          setSaveErrorMessage(msg);
          showToast(`Importação cancelada: ${msg}`);
          return false;
        }

        const plan = planMergedRestore(
          validation.normalized,
          {
            projects: flushRes.updatedProjects,
            stickers: stateRef.current.stickers,
            templates: stateRef.current.userTemplates,
            knownAssets,
          },
          { collisionSuffix: 'Importado' }
        );

        const commitRes = await commitAtomicBackupRestoreDB(plan.batch);
        if (!commitRes.ok) {
          reportStorageError(commitRes.error);
          return false;
        }

        stateRef.current.projects = plan.mergedProjects;
        setProjects(plan.mergedProjects);
        if (plan.batch.stickers.length > 0) {
          stateRef.current.stickers = plan.mergedStickers;
          setStickers(plan.mergedStickers);
        }
        if (plan.batch.templates.length > 0) {
          stateRef.current.userTemplates = plan.mergedTemplates;
          setUserTemplates(plan.mergedTemplates);
        }

        // Open the newly imported project directly without relying on stale stateRef
        activateProjectRecord(plan.firstRestoredProject);
        setSaveStatus('saved');
        setSaveErrorMessage(null);

        if (validation.missingAssetIds.length > 0) {
          showToast(
            `Projeto "${plan.firstRestoredProject.name}" importado e aberto, mas ${validation.missingAssetIds.length} mídia(s) não estavam no arquivo.`
          );
        } else {
          showToast(`Projeto "${plan.firstRestoredProject.name}" importado e aberto!`);
        }
        return true;
      } catch (err) {
        reportStorageError(err instanceof Error ? err.message : 'Falha ao ler o arquivo JSON do projeto.');
        return false;
      }
    },
    [flushActiveProjectSnapshot, activateProjectRecord, showToast, reportStorageError]
  );

  const exportFullBackupJson = useCallback(async () => {
    setSaveStatus('saving');
    const flushRes = await flushActiveProjectSnapshot();
    const consistentProjects = flushRes.updatedProjects;
    const currentStickers = stateRef.current.stickers;
    const currentTemplates = stateRef.current.userTemplates;
    const currentBrand = stateRef.current.brand;

    if (flushRes.ok) {
      setSaveStatus('saved');
      setSaveErrorMessage(null);
    } else {
      setSaveStatus('error');
      setSaveErrorMessage(flushRes.error || 'Falha ao salvar localmente antes do backup.');
    }

    const allAssetIds = collectAssetIdsFromProjects(
      consistentProjects,
      currentStickers,
      currentTemplates,
      currentBrand
    );
    const { assets, missing } = await assetStore.resolveAssetsForExport(allAssetIds);
    const payload = buildFullBackupExportPayload(
      consistentProjects,
      currentStickers,
      currentTemplates,
      currentBrand,
      assets,
      missing,
      loadLibraryPreferences()
    );
    const fileName = `storylab-full-backup-${Date.now()}.json`;

    if (missing.length > 0) {
      setPendingIncompleteExport({
        kind: 'full-backup',
        fileName,
        label: `Backup Geral (${consistentProjects.length} projeto(s))`,
        payload,
        missingAssetIds: missing,
      });
      return;
    }

    triggerJsonDownload(payload, fileName);
    if (flushRes.ok) {
      showToast(`Backup geral exportado (${consistentProjects.length} projeto(s) e ${Object.keys(assets).length} mídia(s))!`);
    } else {
      showToast('Backup geral exportado (atenção: falha ao salvar localmente).');
    }
  }, [flushActiveProjectSnapshot, triggerJsonDownload, showToast]);

  const confirmIncompleteExport = useCallback(() => {
    if (!pendingIncompleteExport) return;
    triggerJsonDownload(pendingIncompleteExport.payload, pendingIncompleteExport.fileName);
    showToast(
      `${pendingIncompleteExport.label} exportado INCOMPLETO (${pendingIncompleteExport.missingAssetIds.length} mídia(s) ausente(s)).`
    );
    setPendingIncompleteExport(null);
  }, [pendingIncompleteExport, triggerJsonDownload, showToast]);

  const cancelIncompleteExport = useCallback(() => {
    setPendingIncompleteExport(null);
    showToast('Exportação cancelada.');
  }, [showToast]);

  const importFullBackupJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const knownAssets = await assetStore.getAllKnownAssetsMap();
        const validation = validateBackupJson(text, {
          expectedKind: 'any',
          knownLocalAssetIds: new Set(knownAssets.keys()),
        });
        if (!validation.valid || !validation.normalized) {
          showToast(`Backup inválido: ${validation.errors[0] || 'estrutura corrompida.'}`);
          return;
        }

        const normalized = validation.normalized;
        const previewPlan = planMergedRestore(normalized, {
          projects: stateRef.current.projects,
          stickers: stateRef.current.stickers,
          templates: stateRef.current.userTemplates,
          knownAssets,
        });

        let totalStories = 0;
        normalized.projects.forEach((p) => {
          totalStories += p.stories.length;
        });

        setPendingRestoreBackup({
          normalized,
          fileName: file.name,
          existingProjectsCount: stateRef.current.projects.length,
          summary: {
            kind: normalized.kind,
            projectsCount: normalized.projects.length,
            storiesCount: totalStories,
            stickersCount: normalized.stickers.length,
            templatesCount: normalized.userTemplates.length,
            assetsCount: Object.keys(normalized.assets).length,
            missingAssetIds: validation.missingAssetIds,
            collisions: previewPlan.collisions,
            projectNames: normalized.projects.map((p) => p.name),
          },
        });
      } catch {
        showToast('Não foi possível ler o arquivo JSON de backup.');
      }
    },
    [showToast]
  );

  const confirmRestoreFullBackup = useCallback(async () => {
    if (!pendingRestoreBackup) return;
    setSaveStatus('saving');
    setSaveErrorMessage(null);
    try {
      // Flush active edits first so existing project is preserved accurately before merge
      const flushRes = await flushActiveProjectSnapshot();
      if (!flushRes.ok) {
        const msg = flushRes.error || 'Falha ao salvar o projeto ativo antes de restaurar.';
        setSaveStatus('error');
        setSaveErrorMessage(msg);
        showToast(`Restauração cancelada: ${msg}`);
        setPendingRestoreBackup(null);
        return;
      }

      const knownAssets = await assetStore.getAllKnownAssetsMap();
      const plan = planMergedRestore(pendingRestoreBackup.normalized, {
        projects: flushRes.updatedProjects,
        stickers: stateRef.current.stickers,
        templates: stateRef.current.userTemplates,
        knownAssets,
      });

      const commitRes = await commitAtomicBackupRestoreDB(plan.batch);
      if (!commitRes.ok) {
        const msg = commitRes.error || 'Falha ao gravar backup.';
        setSaveStatus('error');
        setSaveErrorMessage(msg);
        if (commitRes.rolledBack && commitRes.atomicRollback) {
          showToast(`Erro ao restaurar backup: ${msg} Reversão atômica confirmada.`);
        } else if (commitRes.rolledBack) {
          showToast(
            `Erro ao restaurar backup: ${msg} Reversão de melhor esforço aplicada no localStorage (sem garantia atômica).`
          );
        } else {
          showToast(
            `Erro ao restaurar backup: ${msg} Atenção: não foi possível confirmar reversão completa; revise seus projetos.`
          );
        }
        setPendingRestoreBackup(null);
        return;
      }

      // Commit succeeded atomically — update UI state preserving all existing records + restored ones
      stateRef.current.projects = plan.mergedProjects;
      stateRef.current.stickers = plan.mergedStickers;
      stateRef.current.userTemplates = plan.mergedTemplates;

      setProjects(plan.mergedProjects);
      setStickers(plan.mergedStickers);
      setUserTemplates(plan.mergedTemplates);
      activateProjectRecord(plan.firstRestoredProject);

      if (pendingRestoreBackup.normalized.libraryPreferences) {
        mergeLibraryPreferences(pendingRestoreBackup.normalized.libraryPreferences, false);
      }

      setPendingRestoreBackup(null);
      setSaveStatus('saved');
      setSaveErrorMessage(null);

      const missingCount = pendingRestoreBackup.summary.missingAssetIds.length;
      if (missingCount > 0) {
        showToast(
          `Backup mesclado (${plan.restoredProjects.length} projeto(s) adicionado(s)), mas ${missingCount} mídia(s) não estavam no arquivo.`
        );
      } else {
        showToast(
          `Backup restaurado em modo mesclar: ${plan.restoredProjects.length} projeto(s) adicionado(s) e biblioteca existente preservada!`
        );
      }
    } catch (err) {
      reportStorageError(err);
      setPendingRestoreBackup(null);
    }
  }, [pendingRestoreBackup, flushActiveProjectSnapshot, activateProjectRecord, showToast, reportStorageError]);

  const cancelRestoreFullBackup = useCallback(() => {
    setPendingRestoreBackup(null);
  }, []);

  // ==================== MAGIC BACKGROUND REMOVER APPLY ====================
  const applyCutoutToLayer = useCallback(
    async (
      layerId: string,
      pngDataUrl: string,
      width: number,
      height: number,
      saveToStickers: boolean
    ) => {
      setSaveStatus('saving');
      try {
        const cur = stateRef.current.stories.find((s) => s.id === stateRef.current.currentStoryId);
        const layer = cur?.layers.find((l) => l.id === layerId);
        const label = layer ? `${layer.name} (Recorte)` : 'Recorte PNG';
        const newAssetId = await assetStore.registerAsset(pngDataUrl, label);

        if (layer && layer.type === 'image') {
          const aspect = width > 0 && height > 0 ? width / height : 1;
          const targetW = Math.min(780, Math.max(240, layer.w));
          const targetH = Math.round(targetW / Math.max(0.25, aspect));
          setStories((prev) => {
            const next: StoryDoc[] = prev.map((st) =>
              st.id === stateRef.current.currentStoryId
                ? {
                    ...st,
                    layers: st.layers.map((l) =>
                      l.id === layerId && l.type === 'image'
                        ? {
                            ...l,
                            assetId: newAssetId,
                            shape: 'none',
                            radius: 0,
                            borderWidth: 0,
                            cropZoom: 1,
                            cropX: 0,
                            cropY: 0,
                            w: targetW,
                            h: Math.min(1100, targetH),
                            name: label,
                          }
                        : l
                    ),
                  }
                : st
            );
            pushSnapshot(next, stateRef.current.currentStoryId, layerId);
            return next;
          });
        }

        if (saveToStickers) {
          const rec: SavedSticker = {
            id: `stk_cut_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            name: label,
            assetId: newAssetId,
            category: 'PNGs',
            favorite: false,
            createdAt: Date.now(),
            width,
            height,
          };
          const stRes = await saveStickerDB(rec);
          if (!stRes.ok) {
            reportStorageError(stRes.error);
          } else {
            setStickers((prev) => [rec, ...prev]);
          }
        }

        setAssetRevision((v) => v + 1);
        setMagicCutoutLayerId(null);
        showToast(
          saveToStickers
            ? 'Fundo removido e salvo na sua Biblioteca de Figurinhas PNG!'
            : 'Fundo removido com sucesso!'
        );
      } catch (err) {
        reportStorageError(err);
      }
    },
    [pushSnapshot, showToast, reportStorageError]
  );



  const value: StudioContextValue = {
    ready,
    assetRevision,
    stories,
    currentStory,
    currentStoryId,
    selectedLayerId,
    selectedLayerIds,
    selectedLayer,
    activeGridCellIdx,
    setActiveGridCellIdx,
    toolMode,
    setToolMode,
    showSafeZone,
    setShowSafeZone,
    bypassFilters,
    setBypassFilters,
    storyPreviewOpen,
    setStoryPreviewOpen,
    panoramaMode,
    setPanoramaMode,
    feedPlannerOpen,
    setFeedPlannerOpen,
    captionData,
    updateCaptionData,
    zoom,
    setZoom,
    activeTab,
    setActiveTab,
    brand,
    updateBrand,
    brush,
    updateBrush,
    demoPhotos,
    stickers,
    userTemplates,
    quickEditLayerId,
    setQuickEditLayerId,
    lastSampledColor,
    applySampledColor,
    toastMessage,
    showToast,
    isPlayingAnim,
    animPlayNonce,
    animTotalDuration,
    hasAnimatedText,
    timelineOpen,
    setTimelineOpen,
    scrubTimeSec,
    setScrubTimeSec,
    isExportingVideo,
    videoExportProgress,
    videoExportLabel,
    playAnimations,
    stopAnimations,
    exportStoryVideo,
    canvasFormat,
    canvasFormatSpec,
    changeCanvasFormat,
    projectAudio,
    uploadProjectAudio,
    updateProjectAudio,
    removeProjectAudio,
    uploadBrandLogo,
    removeBrandLogo,
    insertBrandWatermark,
    applyBrandKitToCurrentStory,
    saveSelectedLayerStyleToBrand,
    applySavedBrandStyle,
    deleteSavedBrandStyle,
    copiedLayerStyle,
    copiedStoryStyle,
    copyLayerStyle,
    pasteLayerStyle,
    copyStoryStyle,
    pasteStoryStyle,
    applyStoryStyleToAll,
    styleSyncModalOpen,
    setStyleSyncModalOpen,
    applyVisualStandardization,
    projects,
    activeProjectId,
    activeProjectName,
    projectsModalOpen,
    setProjectsModalOpen,
    reuseModalProjectId,
    setReuseModalProjectId,
    createNewProject,
    switchProject,
    duplicateProject,
    reuseProject,
    renameProject,
    deleteProject,
    magicCutoutLayerId,
    setMagicCutoutLayerId,
    applyCutoutToLayer,
    canUndo: historyMeta.idx > 0,
    canRedo: historyMeta.idx < historyMeta.len - 1,
    undo,
    redo,
    commitHistory,
    selectStory,
    addStory,
    duplicateStory,
    renameStory,
    deleteStory,
    updateCurrentStory,
    selectLayer,
    groupSelectedLayers,
    ungroupSelectedLayers,
    moveLayersPositions,
    updateLayer,
    addImageLayer,
    addBeforeAfterLayer,
    addGridLayer,
    addWidgetLayer,
    addShapeLayer,
    addStickerTextLayer,
    addBrushLayer,
    deleteLayer,
    duplicateLayer,
    cloneLayerForAltDrag,
    alignLayer,
    moveLayerIndex,
    reorderLayer,
    clearBrushLayers,
    templateLibraryOpen,
    setTemplateLibraryOpen,
    saveTemplateModalOpen,
    setSaveTemplateModalOpen,
    quickCreateOpen,
    setQuickCreateOpen,
    exportModalOpen,
    setExportModalOpen,
    applyBuiltInTemplate,
    createBlankStory,
    applyQuickCreateStory,
    applyQuickCreateStories,
    replaceImageLayerPhoto,
    applySequencePack,
    applyCarouselAutoBadges,
    saveCurrentAsTemplate,
    renameUserTemplate,
    applyUserTemplate,
    deleteUserTemplate,
    savePngToLibrary,
    toggleStickerFavorite,
    deleteSavedSticker,
    generateBatchStickers,
    saveNow,
    exportStoryHD,
    exportAllStoriesZip,
    exportCarouselStripPng,
    exportMultiFormatZip,
    renderStoryToOffscreenCanvas: renderCleanOffscreen,
    triggerBlobDownload,
    shareCurrentStory,
    copyCurrentStoryPng,
    exportIsolatedLayerPng,
    exportCurrentProjectJson,
    importProjectJson,
    exportFullBackupJson,
    importFullBackupJson,
    pendingRestoreBackup,
    confirmRestoreFullBackup,
    cancelRestoreFullBackup,
    pendingIncompleteExport,
    confirmIncompleteExport,
    cancelIncompleteExport,
    saveStatus,
    saveErrorMessage,
    reportStorageError,
    extractPaletteFromCurrentStory,
    extractedPhotoPalette,
    extractPaletteFromAsset,
    updateReelsCaptions,
    updateProjectSchedule,
    autoFixStoryAudit,
  };

  return <StudioContext.Provider value={value}>{children}</StudioContext.Provider>;
};

export function useStudio(): StudioContextValue {
  const ctx = useContext(StudioContext);
  if (!ctx) throw new Error('useStudio deve ser usado dentro de StudioProvider');
  return ctx;
}
