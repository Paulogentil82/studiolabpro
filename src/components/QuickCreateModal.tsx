import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ImagePlus,
  Palette,
  Plus,
  Trash2,
  Trophy,
  Type,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  buildQuickCreateStories,
  DEFAULT_QUICK_RANKING_ROWS,
  QUICK_CREATE_FONTS,
  QUICK_CREATE_LAYOUTS,
  QUICK_RANKING_CATEGORIES,
  QuickCreateBeforeAfterComposition,
  QuickCreateBeforeAfterPhotoConfig,
  QuickCreateConfig,
  QuickCreateLayoutId,
  QuickCreateRankingCategory,
  QuickCreateRankingFormat,
  QuickCreateRankingRow,
  QuickCreateRankingVisualStyle,
  QuickCreateTextStyle,
} from '../canvasEngine/quickCreate';
import { FILTER_PRESETS, renderStoryCanvas } from '../canvasEngine/renderer';
import { adaptStoryToFormat } from '../canvasEngine/magicResize';
import { storyHasContent } from '../canvasEngine/templates';
import { getCanvasFormatSpec } from '../types/studio';
import { assetStore } from '../storage/indexedDB';
import { useStudio } from '../store/useStudioStore';

const PREVIEW_W = 270;

const ACCENT_PRESETS = ['#845EF7', '#10B981', '#F59E0B', '#38BDF8', '#F97316', '#EC4899'];
const TEXT_COLOR_PRESETS = ['#FFFFFF', '#F8FAFC', '#FACC15', '#E2E8F0'];
const TEXT_STYLE_OPTIONS: Array<{ id: QuickCreateTextStyle; label: string }> = [
  { id: 'clean', label: 'Limpo' },
  { id: 'pill', label: 'Faixa' },
  { id: 'shadow', label: 'Sombra' },
  { id: 'outline', label: 'Contorno' },
];

export const QuickCreateModal: React.FC = () => {
  const {
    quickCreateOpen,
    setQuickCreateOpen,
    setActiveTab,
    stories,
    currentStory,
    canvasFormat,
    demoPhotos,
    brand,
    applyQuickCreateStories,
    reportStorageError,
  } = useStudio();

  const [layoutId, setLayoutId] = useState<QuickCreateLayoutId>('foto-titulo');
  const [photoAssetId, setPhotoAssetId] = useState<string | undefined>(undefined);
  const [photoLabel, setPhotoLabel] = useState<string>('');
  const [afterPhotoAssetId, setAfterPhotoAssetId] = useState<string | undefined>(undefined);
  const [afterPhotoLabel, setAfterPhotoLabel] = useState<string>('');
  const [photoFitMode, setPhotoFitMode] = useState<'cover' | 'contain'>('cover');
  const [photoLetterboxMode, setPhotoLetterboxMode] = useState<'blur' | 'solid'>('blur');
  const [photoLetterboxColor, setPhotoLetterboxColor] = useState<string>('#0F172A');
  const DEFAULT_PHOTO_FRAMING: QuickCreateBeforeAfterPhotoConfig = {
    fitMode: 'cover',
    letterboxMode: 'blur',
    letterboxColor: '#0F172A',
    cropZoom: 1,
    cropX: 0,
    cropY: 0,
    filterPreset: 'original',
    filterIntensity: 80,
  };

  const [beforeAfterComposition, setBeforeAfterComposition] =
    useState<QuickCreateBeforeAfterComposition>('divisoria');
  const [beforeAfterFormat, setBeforeAfterFormat] =
    useState<QuickCreateRankingFormat>('story-9-16');
  const [beforeLabel, setBeforeLabel] = useState<string>('ANTES');
  const [afterLabel, setAfterLabel] = useState<string>('DEPOIS');
  const [beforeAfterPeriod, setBeforeAfterPeriod] = useState<string>('');
  const [beforeAfterSplitPercent, setBeforeAfterSplitPercent] = useState<number>(50);
  const [beforeAfterOrientation, setBeforeAfterOrientation] =
    useState<'vertical' | 'horizontal'>('vertical');
  const [beforeFraming, setBeforeFraming] =
    useState<QuickCreateBeforeAfterPhotoConfig>(DEFAULT_PHOTO_FRAMING);
  const [afterFraming, setAfterFraming] =
    useState<QuickCreateBeforeAfterPhotoConfig>(DEFAULT_PHOTO_FRAMING);
  const [activePhotoEditorSide, setActivePhotoEditorSide] =
    useState<'before' | 'after'>('before');
  const [rankingRows, setRankingRows] = useState<QuickCreateRankingRow[]>(() =>
    DEFAULT_QUICK_RANKING_ROWS.map((r) => ({ ...r }))
  );
  const [rankingCategory, setRankingCategory] = useState<QuickCreateRankingCategory>('frequencia');
  const [rankingStyle, setRankingStyle] = useState<QuickCreateRankingVisualStyle>('lista');
  const [rankingFormat, setRankingFormat] = useState<QuickCreateRankingFormat>('story-9-16');
  const [rankingNotes, setRankingNotes] = useState<string>('');
  const [includeBrandLogoPlaceholder, setIncludeBrandLogoPlaceholder] = useState<boolean>(true);
  const [previewPageIdx, setPreviewPageIdx] = useState<number>(0);
  const [confirmReplaceOpen, setConfirmReplaceOpen] = useState<boolean>(false);
  const [confirmFormatConflictOpen, setConfirmFormatConflictOpen] = useState<boolean>(false);
  const [headline, setHeadline] = useState<string>(QUICK_CREATE_LAYOUTS[0].defaultHeadline);
  const [subtext, setSubtext] = useState<string>(QUICK_CREATE_LAYOUTS[0].defaultSubtext);
  const [accentColor, setAccentColor] = useState<string>(QUICK_CREATE_LAYOUTS[0].defaultAccent);
  const [textColor, setTextColor] = useState<string>('#FFFFFF');
  const [fontFamily, setFontFamily] = useState<string>('Plus Jakarta Sans');
  const [textStyle, setTextStyle] = useState<QuickCreateTextStyle>('clean');
  const [includeBrandLogo, setIncludeBrandLogo] = useState<boolean>(Boolean(brand.logoAssetId));
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [previewTick, setPreviewTick] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadGeneration = useRef(0);
  const uploadInProgress = useRef(false);
  const applyingRef = useRef(false);
  const pendingOrphanProjectIdRef = useRef<string | undefined>(undefined);
  const pendingInitialLayout = useRef<QuickCreateLayoutId | null>(null);

  useEffect(() => {
    const onOpenLayout = (e: Event) => {
      const detail = (e as CustomEvent<{ layout?: QuickCreateLayoutId }>).detail;
      if (detail?.layout) {
        pendingInitialLayout.current = detail.layout;
        setQuickCreateOpen(true);
      }
    };
    window.addEventListener('slp:open-quick-create', onOpenLayout);
    return () => window.removeEventListener('slp:open-quick-create', onOpenLayout);
  }, [setQuickCreateOpen]);

  useEffect(() => {
    if (quickCreateOpen) {
      const targetLayout = pendingInitialLayout.current || QUICK_CREATE_LAYOUTS[0].id;
      pendingInitialLayout.current = null;
      const meta = QUICK_CREATE_LAYOUTS.find((l) => l.id === targetLayout) || QUICK_CREATE_LAYOUTS[0];
      setLayoutId(meta.id);
      setPhotoAssetId(demoPhotos[0]?.assetId);
      setPhotoLabel(demoPhotos[0]?.name ? `Foto demo · ${demoPhotos[0].name}` : '');
      setAfterPhotoAssetId(demoPhotos[2]?.assetId || demoPhotos[1]?.assetId || demoPhotos[0]?.assetId);
      setAfterPhotoLabel(
        demoPhotos[2]?.name
          ? `Foto demo · ${demoPhotos[2].name}`
          : demoPhotos[1]?.name
          ? `Foto demo · ${demoPhotos[1].name}`
          : ''
      );
      setPhotoFitMode('cover');
      setPhotoLetterboxMode('blur');
      setPhotoLetterboxColor('#0F172A');
      setBeforeAfterComposition('divisoria');
      setBeforeAfterFormat(canvasFormat === 'feed-4-5' ? 'feed-4-5' : 'story-9-16');
      setBeforeLabel('ANTES');
      setAfterLabel('DEPOIS');
      setBeforeAfterPeriod('');
      setBeforeAfterSplitPercent(50);
      setBeforeAfterOrientation('vertical');
      setBeforeFraming({
        fitMode: 'cover',
        letterboxMode: 'blur',
        letterboxColor: '#0F172A',
        cropZoom: 1,
        cropX: 0,
        cropY: 0,
        filterPreset: 'original',
        filterIntensity: 80,
      });
      setAfterFraming({
        fitMode: 'cover',
        letterboxMode: 'blur',
        letterboxColor: '#0F172A',
        cropZoom: 1,
        cropX: 0,
        cropY: 0,
        filterPreset: 'original',
        filterIntensity: 80,
      });
      setActivePhotoEditorSide('before');
      setRankingRows(DEFAULT_QUICK_RANKING_ROWS.map((r) => ({ ...r })));
      setRankingCategory('frequencia');
      setRankingStyle('lista');
      setRankingFormat(canvasFormat === 'feed-4-5' ? 'feed-4-5' : 'story-9-16');
      setRankingNotes('');
      setIncludeBrandLogoPlaceholder(true);
      setPreviewPageIdx(0);
      setConfirmReplaceOpen(false);
      setConfirmFormatConflictOpen(false);
      setIsApplying(false);
      setApplyError(null);
      applyingRef.current = false;
      pendingOrphanProjectIdRef.current = undefined;
      setHeadline(
        meta.id === 'ranking-semanal'
          ? QUICK_RANKING_CATEGORIES[0].defaultTitle
          : meta.defaultHeadline
      );
      setSubtext(meta.id === 'antes-depois' ? '' : meta.defaultSubtext);
      setAccentColor(brand.colors[0] || meta.defaultAccent);
      setTextColor('#FFFFFF');
      setFontFamily('Plus Jakarta Sans');
      setTextStyle('clean');
      setIncludeBrandLogo(Boolean(brand.logoAssetId));
    }
  }, [quickCreateOpen, demoPhotos, brand.colors, brand.logoAssetId, canvasFormat]);

  const config: QuickCreateConfig = useMemo(
    () => ({
      layoutId,
      photoAssetId,
      afterPhotoAssetId,
      photoFitMode,
      photoLetterboxMode,
      photoLetterboxColor,
      beforeAfterComposition,
      beforeAfterFormat,
      beforeLabel,
      afterLabel,
      beforeAfterPeriod,
      beforeAfterSplitPercent,
      beforeAfterOrientation,
      beforeFraming,
      afterFraming,
      rankingRows,
      rankingCategory,
      rankingStyle,
      rankingFormat,
      rankingNotes,
      headline,
      subtext,
      accentColor,
      textColor,
      fontFamily,
      textStyle,
      includeBrandLogo,
      includeBrandLogoPlaceholder,
    }),
    [
      layoutId,
      photoAssetId,
      afterPhotoAssetId,
      photoFitMode,
      photoLetterboxMode,
      photoLetterboxColor,
      beforeAfterComposition,
      beforeAfterFormat,
      beforeLabel,
      afterLabel,
      beforeAfterPeriod,
      beforeAfterSplitPercent,
      beforeAfterOrientation,
      beforeFraming,
      afterFraming,
      rankingRows,
      rankingCategory,
      rankingStyle,
      rankingFormat,
      rankingNotes,
      headline,
      subtext,
      accentColor,
      textColor,
      fontFamily,
      textStyle,
      includeBrandLogo,
      includeBrandLogoPlaceholder,
    ]
  );

  const previewBundle = useMemo(() => buildQuickCreateStories(config, brand), [config, brand]);
  const previewStories = previewBundle.stories;
  const activeFormat =
    layoutId === 'ranking-semanal'
      ? rankingFormat
      : layoutId === 'antes-depois'
      ? beforeAfterFormat
      : canvasFormat;
  const formatSpec = getCanvasFormatSpec(activeFormat);
  const safePreviewIdx = Math.max(0, Math.min(previewStories.length - 1, previewPageIdx));
  const previewStory = previewStories[safePreviewIdx] || previewStories[0];
  const projectHasContent = stories.length > 1 || storyHasContent(currentStory);

  useEffect(() => {
    if (previewPageIdx >= previewStories.length) {
      setPreviewPageIdx(Math.max(0, previewStories.length - 1));
    }
  }, [previewStories.length, previewPageIdx]);

  useEffect(() => {
    if (!quickCreateOpen) return;
    const unsub = assetStore.subscribe(() => setPreviewTick((v) => v + 1));
    return unsub;
  }, [quickCreateOpen]);

  useEffect(() => {
    if (!quickCreateOpen || !previewStory) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const off = document.createElement('canvas');
    off.width = formatSpec.width;
    off.height = formatSpec.height;
    const octx = off.getContext('2d');
    if (!octx) return;

    const adaptedPreview =
      layoutId === 'ranking-semanal' || layoutId === 'antes-depois'
        ? previewStory
        : canvasFormat === 'story-9-16'
        ? previewStory
        : adaptStoryToFormat(previewStory, 'story-9-16', canvasFormat);
    renderStoryCanvas(octx, adaptedPreview, {
      isExport: true,
      brand,
      canvasFormat: activeFormat,
    });

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }, [quickCreateOpen, previewStory, brand, previewTick, canvasFormat, formatSpec, layoutId, activeFormat]);

  if (!quickCreateOpen) return null;

  const handleLayoutChange = (nextId: QuickCreateLayoutId) => {
    const prevMeta = QUICK_CREATE_LAYOUTS.find((l) => l.id === layoutId);
    const nextMeta = QUICK_CREATE_LAYOUTS.find((l) => l.id === nextId);
    setLayoutId(nextId);
    setConfirmReplaceOpen(false);
    setConfirmFormatConflictOpen(false);
    if (nextMeta) {
      if (!headline.trim() || (prevMeta && headline === prevMeta.defaultHeadline)) {
        setHeadline(
          nextId === 'ranking-semanal'
            ? QUICK_RANKING_CATEGORIES.find((c) => c.id === rankingCategory)?.defaultTitle || nextMeta.defaultHeadline
            : nextMeta.defaultHeadline
        );
      }
      if (!subtext.trim() || (prevMeta && subtext === prevMeta.defaultSubtext)) {
        setSubtext(nextId === 'antes-depois' ? '' : nextMeta.defaultSubtext);
      }
      setAccentColor(nextMeta.defaultAccent);
    }
  };

  const handleRankingCategoryChange = (catId: QuickCreateRankingCategory) => {
    const prevCat = QUICK_RANKING_CATEGORIES.find((c) => c.id === rankingCategory);
    const nextCat = QUICK_RANKING_CATEGORIES.find((c) => c.id === catId);
    setRankingCategory(catId);
    if (nextCat) {
      if (
        !headline.trim() ||
        headline === 'RANKING SEMANAL' ||
        (prevCat && headline === prevCat.defaultTitle)
      ) {
        setHeadline(nextCat.defaultTitle);
      }
      setAccentColor(nextCat.defaultAccent);
    }
  };

  const moveRankingRow = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= rankingRows.length) return;
    setRankingRows((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const handlePhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    slot: 'main' | 'after' = 'main'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploadInProgress.current) return;
    uploadInProgress.current = true;
    const generation = ++uploadGeneration.current;
    setUploadingPhoto(true);
    try {
      const assetId = await assetStore.registerFile(file);
      if (generation !== uploadGeneration.current) return;
      if (slot === 'after') {
        setAfterPhotoAssetId(assetId);
        setAfterPhotoLabel(file.name);
      } else {
        setPhotoAssetId(assetId);
        setPhotoLabel(file.name);
      }
      setPreviewTick((v) => v + 1);
    } catch (err) {
      if (generation === uploadGeneration.current) reportStorageError(err);
    } finally {
      if (generation === uploadGeneration.current) {
        uploadInProgress.current = false;
        setUploadingPhoto(false);
      }
    }
  };

  const handleOpenBrandKit = () => {
    handleCancel();
    setActiveTab('marca');
    window.dispatchEvent(new CustomEvent('slp:open-inspector-tab', { detail: 'marca' }));
  };

  const handleCancel = () => {
    // Ignore any upload still completing after cancellation.
    uploadGeneration.current++;
    uploadInProgress.current = false;
    setUploadingPhoto(false);
    setConfirmReplaceOpen(false);
    setQuickCreateOpen(false);
  };

  const projectFormatSpec = getCanvasFormatSpec(canvasFormat);
  const hasFormatConflict = projectHasContent && activeFormat !== canvasFormat;

  const handleOpenInEditor = async (forcedMode?: 'replace' | 'new-story' | 'new-project') => {
    if (uploadInProgress.current || applyingRef.current) return;
    applyingRef.current = true;
    setIsApplying(true);
    setApplyError(null);
    try {
      const mode = forcedMode || (projectHasContent ? 'new-story' : 'replace');
      const bundle = buildQuickCreateStories(config, brand);
      const res = await applyQuickCreateStories(bundle.stories, bundle.format, mode, {
        reuseProjectId: pendingOrphanProjectIdRef.current,
      });
      if (!res?.ok) {
        if (res?.orphanProjectId) {
          pendingOrphanProjectIdRef.current = res.orphanProjectId;
        }
        setApplyError(
          res?.error ||
            'Não foi possível salvar a alteração. Seus textos, fotos e ajustes foram mantidos; tente novamente.'
        );
        return;
      }
      pendingOrphanProjectIdRef.current = undefined;
      setConfirmReplaceOpen(false);
      setConfirmFormatConflictOpen(false);
      setQuickCreateOpen(false);
    } catch (err) {
      setApplyError(
        err instanceof Error
          ? err.message
          : 'Erro inesperado ao salvar projeto. Seus ajustes foram mantidos; tente novamente.'
      );
    } finally {
      applyingRef.current = false;
      setIsApplying(false);
    }
  };

  const paletteSwatches = Array.from(new Set([...(brand.colors || []), ...ACCENT_PRESETS])).slice(0, 8);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Modo de Criação Rápida de Story"
    >
      <div className="studio-panel w-full max-w-4xl max-h-[94vh] rounded-2xl border border-white/15 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 bg-[#090D18] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[40px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1 shrink-0 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-1.5 truncate">
                <Zap className="w-4 h-4 text-[#845EF7] shrink-0" />
                <span>Criação Rápida de Story</span>
              </h2>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Escolha foto, layout, frase, estilo e abra pronto no editor completo (100% manual)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Fechar Criação Rápida"
            className="w-10 h-10 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Live Preview + Manual Controls */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Live Preview */}
          <div className="md:col-span-5 flex flex-col items-center justify-start gap-2">
            {previewStories.length > 1 && (
              <div className="flex flex-wrap items-center justify-center gap-1">
                {previewStories.map((st, idx) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setPreviewPageIdx(idx)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                      safePreviewIdx === idx
                        ? 'bg-[#845EF7] text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Pág {idx + 1}
                  </button>
                ))}
              </div>
            )}
            <div style={{ aspectRatio: `${formatSpec.width} / ${formatSpec.height}` }} className="w-[180px] sm:w-[220px] md:w-[250px] rounded-2xl overflow-hidden border border-white/15 bg-[#070A13] shadow-2xl">
              <canvas
                ref={canvasRef}
                width={PREVIEW_W}
                height={Math.round(PREVIEW_W * formatSpec.height / formatSpec.width)}
                className="w-full h-full object-cover block"
              />
            </div>
            <span className="text-[11px] text-slate-400 text-center">
              Prévia · {formatSpec.label} ({formatSpec.width}×{formatSpec.height})
              {previewStories.length > 1 ? ` · ${previewStories.length} páginas` : ''}
            </span>
          </div>

          {/* Controls */}
          <div className="md:col-span-7 space-y-4 text-xs">
            {/* 1. Foto (oculta no Ranking Semanal que é puramente textual) */}
            {layoutId !== 'ranking-semanal' && (
              <section className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <ImagePlus className="w-3.5 h-3.5 text-[#845EF7]" />
                    {layoutId === 'antes-depois' ? '1. Fotos Antes e Depois' : '1. Foto do dispositivo'}
                  </span>
                  {photoLabel && layoutId !== 'antes-depois' && (
                    <span className="text-[10.5px] text-slate-400 truncate max-w-[170px]">
                      {photoLabel}
                    </span>
                  )}
                </div>
                {layoutId === 'antes-depois' ? (
                  <div className="space-y-3" data-testid="before-after-photos-panel">
                    {/* Clear status indicator for missing/incomplete photos */}
                    {(!photoAssetId || !afterPhotoAssetId) ? (
                      <div className="px-2.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[11px] font-semibold text-amber-200">
                        {!photoAssetId && !afterPhotoAssetId
                          ? 'Faltam Foto Antes e Foto Depois — selecione as duas imagens abaixo.'
                          : !photoAssetId
                          ? 'Falta Foto Antes — selecione a imagem inicial.'
                          : 'Falta Foto Depois — selecione a imagem atual.'}
                      </div>
                    ) : (
                      <div className="px-2.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-[10.5px] font-medium text-emerald-200">
                        2 fotos selecionadas · Processamento 100% local neste aparelho.
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="min-h-[42px] px-3 py-2 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer transition">
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{uploadingPhoto ? 'Carregando...' : `Foto Antes${photoLabel ? ` (${photoLabel})` : ''}`}</span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingPhoto}
                            onChange={(e) => handlePhotoUpload(e, 'main')}
                            className="hidden"
                            aria-label="Escolher foto Antes"
                          />
                        </label>
                        {photoAssetId && (
                          <button
                            type="button"
                            onClick={() => {
                              setPhotoAssetId(undefined);
                              setPhotoLabel('');
                            }}
                            className="w-full min-h-[32px] px-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-[10.5px] font-semibold text-slate-300 transition"
                          >
                            Remover Foto Antes
                          </button>
                        )}
                      </div>
                      <div className="space-y-1">
                        <label className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer transition">
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{uploadingPhoto ? 'Carregando...' : `Foto Depois${afterPhotoLabel ? ` (${afterPhotoLabel})` : ''}`}</span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingPhoto}
                            onChange={(e) => handlePhotoUpload(e, 'after')}
                            className="hidden"
                            aria-label="Escolher foto Depois"
                          />
                        </label>
                        {afterPhotoAssetId && (
                          <button
                            type="button"
                            onClick={() => {
                              setAfterPhotoAssetId(undefined);
                              setAfterPhotoLabel('');
                            }}
                            className="w-full min-h-[32px] px-2 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-[10.5px] font-semibold text-slate-300 transition"
                          >
                            Remover Foto Depois
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Independent framing & optional filter selector */}
                    <div className="pt-2 border-t border-white/10 space-y-2.5">
                      <div className="grid grid-cols-2 gap-1.5" role="tablist" aria-label="Selecionar foto para ajustar">
                        <button
                          type="button"
                          role="tab"
                          aria-selected={activePhotoEditorSide === 'before'}
                          onClick={() => setActivePhotoEditorSide('before')}
                          className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold border transition ${
                            activePhotoEditorSide === 'before'
                              ? 'bg-[#845EF7] border-[#845EF7] text-white'
                              : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          Ajustar Foto Antes
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={activePhotoEditorSide === 'after'}
                          onClick={() => setActivePhotoEditorSide('after')}
                          className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-bold border transition ${
                            activePhotoEditorSide === 'after'
                              ? 'bg-emerald-600 border-emerald-500 text-white'
                              : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          Ajustar Foto Depois
                        </button>
                      </div>

                      {(() => {
                        const isBefore = activePhotoEditorSide === 'before';
                        const activeFraming = isBefore ? beforeFraming : afterFraming;
                        const updateFraming = (patch: Partial<QuickCreateBeforeAfterPhotoConfig>) => {
                          if (isBefore) {
                            setBeforeFraming((prev) => ({ ...prev, ...patch }));
                          } else {
                            setAfterFraming((prev) => ({ ...prev, ...patch }));
                          }
                        };
                        const sideLabel = isBefore ? 'Foto Antes' : 'Foto Depois';
                        return (
                          <div className="p-2.5 rounded-xl bg-[#090D18] border border-white/10 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-bold text-slate-200">
                                Editando apenas: <span className={isBefore ? 'text-purple-300' : 'text-emerald-300'}>{sideLabel}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateFraming({
                                    cropZoom: 1,
                                    cropX: 0,
                                    cropY: 0,
                                  })
                                }
                                className="min-h-[28px] px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-300 transition"
                              >
                                Restaurar enquadramento
                              </button>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={`Modo de ajuste ${sideLabel}`}>
                              <button
                                type="button"
                                onClick={() => updateFraming({ fitMode: 'cover' })}
                                aria-pressed={(activeFraming.fitMode || 'cover') === 'cover'}
                                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                  (activeFraming.fitMode || 'cover') === 'cover'
                                    ? 'bg-[#845EF7] text-white'
                                    : 'bg-[#0B1020] border border-white/10 text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                Preencher
                              </button>
                              <button
                                type="button"
                                onClick={() => updateFraming({ fitMode: 'contain' })}
                                aria-pressed={activeFraming.fitMode === 'contain'}
                                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                  activeFraming.fitMode === 'contain'
                                    ? 'bg-[#845EF7] text-white'
                                    : 'bg-[#0B1020] border border-white/10 text-slate-300 hover:bg-slate-800'
                                }`}
                              >
                                Foto inteira
                              </button>
                            </div>

                            {activeFraming.fitMode === 'contain' && (
                              <div className="space-y-1.5">
                                <p className="text-[10px] text-slate-400">
                                  Mostra a foto completa sem cortar bordas; escolha o fundo para áreas livres:
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => updateFraming({ letterboxMode: 'blur' })}
                                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                      (activeFraming.letterboxMode || 'blur') === 'blur'
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                    }`}
                                  >
                                    Fundo desfocado
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => updateFraming({ letterboxMode: 'solid' })}
                                    className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                                      activeFraming.letterboxMode === 'solid'
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                    }`}
                                  >
                                    Cor sólida
                                  </button>
                                  {activeFraming.letterboxMode === 'solid' && (
                                    <input
                                      type="color"
                                      value={activeFraming.letterboxColor || '#0F172A'}
                                      aria-label={`Cor de fundo ${sideLabel}`}
                                      onChange={(e) => updateFraming({ letterboxColor: e.target.value })}
                                      className="w-8 h-8 rounded-lg bg-transparent border border-white/25 cursor-pointer"
                                    />
                                  )}
                                </div>
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <div>
                                <div className="flex justify-between text-[10px] text-slate-400">
                                  <span>Zoom</span>
                                  <span>{Math.round((activeFraming.cropZoom ?? 1) * 100)}%</span>
                                </div>
                                <input
                                  type="range"
                                  min={1}
                                  max={3}
                                  step={0.05}
                                  aria-label={`Zoom ${sideLabel}`}
                                  value={activeFraming.cropZoom ?? 1}
                                  onChange={(e) => updateFraming({ cropZoom: Number(e.target.value) })}
                                  className="w-full accent-[#845EF7]"
                                />
                              </div>
                              <div>
                                <div className="flex justify-between text-[10px] text-slate-400">
                                  <span>Posição H</span>
                                  <span>{activeFraming.cropX ?? 0}%</span>
                                </div>
                                <input
                                  type="range"
                                  min={-100}
                                  max={100}
                                  step={2}
                                  aria-label={`Posição horizontal ${sideLabel}`}
                                  value={activeFraming.cropX ?? 0}
                                  onChange={(e) => updateFraming({ cropX: Number(e.target.value) })}
                                  className="w-full accent-[#845EF7]"
                                />
                              </div>
                              <div>
                                <div className="flex justify-between text-[10px] text-slate-400">
                                  <span>Posição V</span>
                                  <span>{activeFraming.cropY ?? 0}%</span>
                                </div>
                                <input
                                  type="range"
                                  min={-100}
                                  max={100}
                                  step={2}
                                  aria-label={`Posição vertical ${sideLabel}`}
                                  value={activeFraming.cropY ?? 0}
                                  onChange={(e) => updateFraming({ cropY: Number(e.target.value) })}
                                  className="w-full accent-[#845EF7]"
                                />
                              </div>
                            </div>

                            {/* Optional reversible filter for this specific photo */}
                            <div className="pt-1.5 border-t border-white/10 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <label className="text-[10.5px] font-semibold text-slate-300">
                                  Filtro opcional ({sideLabel})
                                </label>
                                {activeFraming.filterPreset && activeFraming.filterPreset !== 'original' && (
                                  <button
                                    type="button"
                                    onClick={() => updateFraming({ filterPreset: 'original', filterIntensity: 80 })}
                                    className="text-[10px] text-rose-300 hover:text-rose-200 font-semibold"
                                  >
                                    Remover filtro
                                  </button>
                                )}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                                <select
                                  value={activeFraming.filterPreset || 'original'}
                                  aria-label={`Filtro opcional ${sideLabel}`}
                                  onChange={(e) => updateFraming({ filterPreset: e.target.value })}
                                  className="w-full min-h-[36px] bg-[#0B1020] border border-white/15 rounded-lg px-2 text-xs text-white outline-none focus:border-[#845EF7]"
                                >
                                  <option value="original">Sem filtro (Original)</option>
                                  {FILTER_PRESETS.filter((p) => p.id !== 'original').map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name}
                                    </option>
                                  ))}
                                </select>
                                {activeFraming.filterPreset && activeFraming.filterPreset !== 'original' && (
                                  <div>
                                    <div className="flex justify-between text-[10px] text-slate-400">
                                      <span>Intensidade</span>
                                      <span>{activeFraming.filterIntensity ?? 80}%</span>
                                    </div>
                                    <input
                                      type="range"
                                      min={0}
                                      max={100}
                                      step={5}
                                      aria-label={`Intensidade do filtro ${sideLabel}`}
                                      value={activeFraming.filterIntensity ?? 80}
                                      onChange={(e) => updateFraming({ filterIntensity: Number(e.target.value) })}
                                      className="w-full accent-[#845EF7]"
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="min-h-[42px] px-3.5 py-2 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer transition">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingPhoto ? 'Carregando...' : 'Escolher foto'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={uploadingPhoto}
                          onChange={(e) => handlePhotoUpload(e, 'main')}
                          className="hidden"
                          aria-label="Escolher foto do dispositivo"
                        />
                      </label>
                      {photoAssetId && (
                        <button
                          type="button"
                          onClick={() => {
                            setPhotoAssetId(undefined);
                            setPhotoLabel('Sem foto (apenas fundo)');
                          }}
                          className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
                        >
                          Remover foto
                        </button>
                      )}
                    </div>
                    {demoPhotos.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
                        {demoPhotos.slice(0, 4).map((d) => (
                          <button
                            key={d.assetId}
                            type="button"
                            onClick={() => {
                              setPhotoAssetId(d.assetId);
                              setPhotoLabel(`Demo · ${d.name}`);
                            }}
                            className={`w-10 h-14 rounded-lg overflow-hidden border shrink-0 transition ${
                              photoAssetId === d.assetId
                                ? 'border-[#845EF7] ring-2 ring-[#845EF7]/50'
                                : 'border-white/15 opacity-75 hover:opacity-100'
                            }`}
                            title={`Usar foto demo: ${d.name}`}
                          >
                            <img src={d.dataUrl} alt={d.name} className="w-full h-full object-cover" />
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}

                {photoAssetId && layoutId !== 'antes-depois' && (
                  <div className="pt-2 border-t border-white/10 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-300">Ajuste da foto</span>
                      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Ajuste da foto na Criação Rápida">
                        <button
                          type="button"
                          onClick={() => setPhotoFitMode('cover')}
                          aria-pressed={photoFitMode === 'cover'}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                            photoFitMode === 'cover'
                              ? 'bg-[#845EF7] text-white'
                              : 'bg-[#090D18] border border-white/10 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          Preencher
                        </button>
                        <button
                          type="button"
                          onClick={() => setPhotoFitMode('contain')}
                          aria-pressed={photoFitMode === 'contain'}
                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                            photoFitMode === 'contain'
                              ? 'bg-[#845EF7] text-white'
                              : 'bg-[#090D18] border border-white/10 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          Foto inteira
                        </button>
                      </div>
                    </div>

                    {photoFitMode === 'contain' && (
                      <div className="space-y-1.5">
                        <p className="text-[10px] text-slate-400">
                          Mostra a foto completa sem cortar bordas; escolha o fundo para áreas livres:
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPhotoLetterboxMode('blur')}
                            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                              photoLetterboxMode === 'blur'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            Fundo desfocado
                          </button>
                          <button
                            type="button"
                            onClick={() => setPhotoLetterboxMode('solid')}
                            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                              photoLetterboxMode === 'solid'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            Cor sólida
                          </button>
                          {photoLetterboxMode === 'solid' && (
                            <input
                              type="color"
                              value={photoLetterboxColor}
                              aria-label="Cor de fundo na Criação Rápida"
                              onChange={(e) => setPhotoLetterboxColor(e.target.value)}
                              className="w-8 h-8 rounded-lg bg-transparent border border-white/25 cursor-pointer"
                            />
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* 2. Layout rápido */}
            <section className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2">
              <span className="font-bold text-white block">2. Layout rápido</span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {QUICK_CREATE_LAYOUTS.map((layout) => {
                  const active = layoutId === layout.id;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      onClick={() => handleLayoutChange(layout.id)}
                      className={`min-h-[48px] p-2.5 rounded-xl border text-left transition ${
                        active
                          ? 'bg-[#845EF7]/20 border-[#845EF7] text-white'
                          : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <div className="font-bold text-xs">{layout.title}</div>
                      <div className="text-[10px] text-slate-400 leading-snug mt-0.5">
                        {layout.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Frase / Texto (+ Linhas do Ranking quando selecionado) */}
            <section className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5 text-[#845EF7]" />
                3. Frase principal e complemento
              </span>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Digite o título ou frase principal..."
                aria-label="Frase principal do Story"
                className="w-full min-h-[42px] bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
              />
              <textarea
                rows={2}
                value={subtext}
                onChange={(e) => setSubtext(e.target.value)}
                placeholder="Complemento opcional (horários, exercícios ou detalhe)..."
                aria-label="Complemento do Story"
                className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7] resize-none"
              />

              {layoutId === 'antes-depois' && (
                <div className="pt-2 border-t border-white/10 space-y-3" data-testid="before-after-creator-panel">
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-200 block">
                      Composição do comparativo
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(
                        [
                          { id: 'divisoria', label: 'Divisória' },
                          { id: 'lado-a-lado', label: 'Lado a lado' },
                          { id: 'empilhado', label: 'Acima / Abaixo' },
                          { id: 'capa-carrossel', label: 'Capa Carrossel' },
                        ] as const
                      ).map((comp) => (
                        <button
                          key={comp.id}
                          type="button"
                          onClick={() => setBeforeAfterComposition(comp.id)}
                          aria-pressed={beforeAfterComposition === comp.id}
                          className={`min-h-[36px] px-2 py-1.5 rounded-lg border text-[11px] font-bold transition ${
                            beforeAfterComposition === comp.id
                              ? 'bg-[#845EF7]/25 border-[#845EF7] text-white'
                              : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {comp.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="text-[10.5px] text-slate-400 block">Formato de saída</span>
                      <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Formato do comparativo">
                        <button
                          type="button"
                          onClick={() => setBeforeAfterFormat('story-9-16')}
                          aria-pressed={beforeAfterFormat === 'story-9-16'}
                          className={`min-h-[36px] rounded-lg border text-[11px] font-bold transition ${
                            beforeAfterFormat === 'story-9-16'
                              ? 'bg-[#845EF7] border-[#845EF7] text-white'
                              : 'bg-[#090D18] border-white/10 text-slate-300'
                          }`}
                        >
                          Story 9:16
                        </button>
                        <button
                          type="button"
                          onClick={() => setBeforeAfterFormat('feed-4-5')}
                          aria-pressed={beforeAfterFormat === 'feed-4-5'}
                          className={`min-h-[36px] rounded-lg border text-[11px] font-bold transition ${
                            beforeAfterFormat === 'feed-4-5'
                              ? 'bg-[#845EF7] border-[#845EF7] text-white'
                              : 'bg-[#090D18] border-white/10 text-slate-300'
                          }`}
                        >
                          Feed 4:5
                        </button>
                      </div>
                    </div>

                    {beforeAfterComposition === 'divisoria' && (
                      <div className="space-y-1">
                        <span className="text-[10.5px] text-slate-400 block">Orientação da divisória</span>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setBeforeAfterOrientation('vertical')}
                            aria-pressed={beforeAfterOrientation === 'vertical'}
                            className={`min-h-[36px] rounded-lg border text-[11px] font-bold transition ${
                              beforeAfterOrientation === 'vertical'
                                ? 'bg-emerald-600 border-emerald-500 text-white'
                                : 'bg-[#090D18] border-white/10 text-slate-300'
                            }`}
                          >
                            Vertical
                          </button>
                          <button
                            type="button"
                            onClick={() => setBeforeAfterOrientation('horizontal')}
                            aria-pressed={beforeAfterOrientation === 'horizontal'}
                            className={`min-h-[36px] rounded-lg border text-[11px] font-bold transition ${
                              beforeAfterOrientation === 'horizontal'
                                ? 'bg-emerald-600 border-emerald-500 text-white'
                                : 'bg-[#090D18] border-white/10 text-slate-300'
                            }`}
                          >
                            Horizontal
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {beforeAfterComposition === 'divisoria' && (
                    <div>
                      <div className="flex justify-between text-[10.5px] text-slate-400">
                        <span>Posição da divisória</span>
                        <span>{beforeAfterSplitPercent}%</span>
                      </div>
                      <input
                        type="range"
                        min={10}
                        max={90}
                        step={1}
                        aria-label="Posição da divisória"
                        value={beforeAfterSplitPercent}
                        onChange={(e) => setBeforeAfterSplitPercent(Number(e.target.value))}
                        className="w-full accent-[#845EF7]"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Rótulo Antes (opcional)</label>
                      <input
                        type="text"
                        value={beforeLabel}
                        onChange={(e) => setBeforeLabel(e.target.value)}
                        placeholder="Ex.: ANTES"
                        aria-label="Rótulo da foto Antes"
                        className="w-full min-h-[36px] bg-[#090D18] border border-white/15 rounded-lg px-2.5 text-xs text-white outline-none focus:border-[#845EF7]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Rótulo Depois (opcional)</label>
                      <input
                        type="text"
                        value={afterLabel}
                        onChange={(e) => setAfterLabel(e.target.value)}
                        placeholder="Ex.: DEPOIS"
                        aria-label="Rótulo da foto Depois"
                        className="w-full min-h-[36px] bg-[#090D18] border border-white/15 rounded-lg px-2.5 text-xs text-white outline-none focus:border-[#845EF7]"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400 block mb-0.5">Período (opcional)</label>
                      <input
                        type="text"
                        value={beforeAfterPeriod}
                        onChange={(e) => setBeforeAfterPeriod(e.target.value)}
                        placeholder="Informe se desejar"
                        aria-label="Período do comparativo"
                        className="w-full min-h-[36px] bg-[#090D18] border border-white/15 rounded-lg px-2.5 text-xs text-white outline-none focus:border-[#845EF7]"
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-400">
                    Campos vazios são omitidos da arte. Nenhum dado é inventado ou alterado automaticamente.
                  </p>
                </div>
              )}

              {layoutId === 'ranking-semanal' && (
                <div className="pt-2 border-t border-white/10 space-y-3" data-testid="ranking-creator-panel">
                  {/* Tipo de ranking (4 opções manuais) */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
                      <Trophy className="w-3.5 h-3.5 text-amber-400" />
                      Tipo de Ranking (100% manual)
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {QUICK_RANKING_CATEGORIES.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleRankingCategoryChange(cat.id)}
                          className={`min-h-[36px] px-2 py-1.5 rounded-lg border text-[11px] font-bold transition ${
                            rankingCategory === cat.id
                              ? 'bg-[#845EF7]/25 border-[#845EF7] text-white'
                              : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Formato (9:16 vs 4:5) e Estilo Visual (Lista vs Pódio) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-400 block">Formato de saída</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'story-9-16', label: 'Story 9:16' },
                            { id: 'feed-4-5', label: 'Feed 4:5' },
                          ] as const
                        ).map((fmt) => (
                          <button
                            key={fmt.id}
                            type="button"
                            onClick={() => setRankingFormat(fmt.id)}
                            className={`min-h-[36px] rounded-lg text-[11px] font-bold transition border ${
                              rankingFormat === fmt.id
                                ? 'bg-[#845EF7] border-[#845EF7] text-white'
                                : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {fmt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[11px] text-slate-400 block">Modelo visual</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { id: 'lista', label: 'Lista' },
                            { id: 'podio', label: 'Pódio' },
                          ] as const
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setRankingStyle(st.id)}
                            className={`min-h-[36px] rounded-lg text-[11px] font-bold transition border ${
                              rankingStyle === st.id
                                ? 'bg-[#845EF7] border-[#845EF7] text-white'
                                : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Observações opcionais */}
                  <div>
                    <input
                      type="text"
                      value={rankingNotes}
                      onChange={(e) => setRankingNotes(e.target.value)}
                      placeholder="Observações opcionais (deixe vazio para omitir da arte)"
                      aria-label="Observações do Ranking"
                      className="w-full min-h-[38px] bg-[#090D18] border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white outline-none focus:border-[#845EF7]"
                    />
                  </div>

                  {/* Linhas do Ranking */}
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] font-bold text-slate-200">
                      Participantes ({rankingRows.length}) · empates e posições manuais
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setRankingRows((prev) => [
                          ...prev,
                          {
                            position: `${prev.length + 1}º`,
                            names: '',
                            value: '',
                          },
                        ])
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-white flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3 h-3" /> Linha
                    </button>
                  </div>
                  <p className="text-[10.5px] text-slate-400 leading-snug">
                    Digite livremente posições (ex.: 1º em duas linhas ou “Ana / Carla” na mesma), valores com unidade ({QUICK_RANKING_CATEGORIES.find((c) => c.id === rankingCategory)?.unitPlaceholder}) e deixe qualquer campo vazio para omiti-lo.
                  </p>
                  {previewStories.length > 1 && (
                    <div className="p-2 rounded-lg bg-sky-500/15 border border-sky-400/30 text-[11px] text-sky-200">
                      Lista longa distribuída automaticamente em <strong>{previewStories.length} páginas</strong> para não cortar nomes ou valores.
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {rankingRows.map((row, idx) => (
                      <div key={idx} className="grid grid-cols-12 gap-1 items-center">
                        <input
                          type="text"
                          value={row.position}
                          aria-label={`Posição linha ${idx + 1}`}
                          onChange={(e) =>
                            setRankingRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, position: e.target.value } : r))
                            )
                          }
                          className="col-span-2 min-h-[36px] bg-[#090D18] border border-white/15 rounded-lg px-1.5 text-xs text-white font-bold text-center outline-none focus:border-[#845EF7]"
                          placeholder="1º"
                        />
                        <input
                          type="text"
                          value={row.names}
                          aria-label={`Nomes linha ${idx + 1}`}
                          onChange={(e) =>
                            setRankingRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, names: e.target.value } : r))
                            )
                          }
                          className="col-span-5 min-h-[36px] bg-[#090D18] border border-white/15 rounded-lg px-2 text-xs text-white outline-none focus:border-[#845EF7]"
                          placeholder="Nome(s)"
                        />
                        <input
                          type="text"
                          value={row.value}
                          aria-label={`Valor linha ${idx + 1}`}
                          onChange={(e) =>
                            setRankingRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r))
                            )
                          }
                          className="col-span-3 min-h-[36px] bg-[#090D18] border border-white/15 rounded-lg px-2 text-xs text-white outline-none focus:border-[#845EF7]"
                          placeholder="Valor"
                        />
                        <div className="col-span-2 flex items-center justify-end gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            aria-label={`Subir linha ${idx + 1}`}
                            onClick={() => moveRankingRow(idx, -1)}
                            className="w-7 h-9 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 flex items-center justify-center disabled:opacity-30"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === rankingRows.length - 1}
                            aria-label={`Descer linha ${idx + 1}`}
                            onClick={() => moveRankingRow(idx, 1)}
                            className="w-7 h-9 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 flex items-center justify-center disabled:opacity-30"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={rankingRows.length <= 1}
                            aria-label={`Remover linha ${idx + 1}`}
                            onClick={() => setRankingRows((prev) => prev.filter((_, i) => i !== idx))}
                            className="w-7 h-9 rounded-lg bg-slate-800/80 hover:bg-rose-500/25 text-slate-400 hover:text-rose-300 flex items-center justify-center disabled:opacity-30"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* 4. Cores, Estilo de Texto e Logo */}
            <section className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-3">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[#845EF7]" />
                4. Cores, estilo de texto e logo
              </span>

              <div className="space-y-1.5">
                <span className="text-[11px] text-slate-400 block">Cor de destaque</span>
                <div className="flex flex-wrap items-center gap-2">
                  {paletteSwatches.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAccentColor(hex)}
                      aria-label={`Cor de destaque ${hex}`}
                      className={`w-8 h-8 rounded-full border-2 transition ${
                        accentColor.toLowerCase() === hex.toLowerCase()
                          ? 'border-white scale-110'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Fonte</label>
                  <select
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value)}
                    aria-label="Fonte do texto"
                    className="w-full min-h-[40px] bg-[#090D18] border border-white/15 rounded-xl px-2.5 text-xs text-white outline-none focus:border-[#845EF7]"
                  >
                    {QUICK_CREATE_FONTS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="text-[11px] text-slate-400 block mb-1">Cor do texto</span>
                  <div className="flex items-center gap-2">
                    {TEXT_COLOR_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setTextColor(hex)}
                        aria-label={`Cor do texto ${hex}`}
                        className={`w-8 h-8 rounded-lg border-2 transition ${
                          textColor.toLowerCase() === hex.toLowerCase()
                            ? 'border-[#845EF7] scale-105'
                            : 'border-white/20'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-slate-400 block">Estilo do texto</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {TEXT_STYLE_OPTIONS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setTextStyle(st.id)}
                      className={`min-h-[38px] rounded-xl text-xs font-bold border transition ${
                        textStyle === st.id
                          ? 'bg-[#845EF7] border-[#845EF7] text-white'
                          : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-1 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                {brand.logoAssetId ? (
                  <button
                    type="button"
                    onClick={() => setIncludeBrandLogo((v) => !v)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition ${
                      includeBrandLogo
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-[#090D18] border-white/10 text-slate-300'
                    }`}
                  >
                    <Check className={`w-3.5 h-3.5 ${includeBrandLogo ? 'opacity-100' : 'opacity-30'}`} />
                    <span>Inserir logo configurado ({brand.logoName || 'Marca'})</span>
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                    {layoutId === 'ranking-semanal' || layoutId === 'antes-depois' ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIncludeBrandLogoPlaceholder(true)}
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border transition ${
                            includeBrandLogoPlaceholder
                              ? 'bg-[#845EF7]/25 border-[#845EF7] text-white'
                              : 'bg-[#090D18] border-white/10 text-slate-300'
                          }`}
                        >
                          Espaço "SEU LOGO AQUI"
                        </button>
                        <button
                          type="button"
                          onClick={() => setIncludeBrandLogoPlaceholder(false)}
                          className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-semibold border transition ${
                            !includeBrandLogoPlaceholder
                              ? 'bg-[#845EF7]/25 border-[#845EF7] text-white'
                              : 'bg-[#090D18] border-white/10 text-slate-300'
                          }`}
                        >
                          Sem logo
                        </button>
                      </div>
                    ) : (
                      <span className="text-[11px] text-slate-400">
                        Logo não configurado no Kit de Marca.
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleOpenBrandKit}
                      className="min-h-[36px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-bold text-purple-200 transition"
                    >
                      Configurar logo na aba Marca
                    </button>
                  </div>
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-white/10 bg-[#090D18] shrink-0 space-y-2">
          {applyError && (
            <div
              role="alert"
              data-testid="quick-create-error"
              className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/45 text-xs text-rose-100 flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                <strong>Erro ao salvar:</strong> {applyError} Seus textos, fotos e ajustes foram mantidos; tente novamente.
              </span>
              <button
                type="button"
                onClick={() => setApplyError(null)}
                className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 text-[11px] font-semibold text-rose-100"
              >
                Dispensar
              </button>
            </div>
          )}
          {confirmReplaceOpen && projectHasContent ? (
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs">
              <span className="text-amber-100 font-semibold">
                {activeFormat !== canvasFormat
                  ? `Substituir todas as ${stories.length} página(s) do projeto atual e alterar o formato de ${projectFormatSpec.label} para ${formatSpec.label}?`
                  : `Substituir todas as ${stories.length} página(s) atuais do projeto por ${previewStories.length === 1 ? 'esta página' : `estas ${previewStories.length} páginas`}?`}
              </span>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => setConfirmReplaceOpen(false)}
                  className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 disabled:opacity-50"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => handleOpenInEditor('replace')}
                  className="min-h-[38px] px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold disabled:opacity-50 disabled:cursor-wait"
                >
                  {isApplying ? 'Salvando...' : 'Confirmar substituição'}
                </button>
              </div>
            </div>
          ) : confirmFormatConflictOpen && hasFormatConflict ? (
            <div
              className="p-2.5 rounded-xl bg-sky-500/15 border border-sky-400/40 text-xs space-y-2"
              data-testid="quick-create-format-conflict"
            >
              <p className="text-sky-100 font-semibold">
                Formato diferente: o projeto atual está em <strong>{projectFormatSpec.label}</strong>, mas esta arte foi criada em <strong>{formatSpec.label}</strong>. Como deseja continuar?
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => handleOpenInEditor('new-story')}
                  className="min-h-[38px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-white transition disabled:opacity-50"
                >
                  Adicionar ao projeto atual (adaptar para {projectFormatSpec.label})
                </button>
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => handleOpenInEditor('new-project')}
                  className="min-h-[38px] px-3.5 rounded-lg accent-grad hover:opacity-95 text-xs font-extrabold text-white shadow-lg shadow-[#845EF7]/25 transition disabled:opacity-50 disabled:cursor-wait"
                >
                  {isApplying ? 'Salvando...' : `Criar novo projeto em ${formatSpec.label}`}
                </button>
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={() => setConfirmFormatConflictOpen(false)}
                  className="min-h-[38px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-slate-300 ml-auto transition disabled:opacity-50"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-1.5">
              {hasFormatConflict && (
                <p className="text-[11px] text-sky-300 font-medium">
                  Projeto atual em {projectFormatSpec.label} · Arte selecionada em {formatSpec.label} (ao abrir, você escolherá entre adaptar ou criar novo projeto).
                </p>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={isApplying}
                  onClick={handleCancel}
                  className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition disabled:opacity-50"
                >
                  Cancelar
                </button>
                <div className="flex items-center gap-2 ml-auto">
                  {projectHasContent && (
                    <button
                      type="button"
                      disabled={isApplying}
                      onClick={() => {
                        setConfirmFormatConflictOpen(false);
                        setConfirmReplaceOpen(true);
                      }}
                      className="min-h-[44px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-slate-200 transition disabled:opacity-50"
                    >
                      Substituir atual
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (hasFormatConflict) {
                        setConfirmReplaceOpen(false);
                        setConfirmFormatConflictOpen(true);
                      } else {
                        handleOpenInEditor(projectHasContent ? 'new-story' : 'replace');
                      }
                    }}
                    disabled={uploadingPhoto || isApplying}
                    className="min-h-[44px] px-5 rounded-xl accent-grad hover:opacity-95 text-xs font-extrabold text-white shadow-lg shadow-[#845EF7]/25 transition disabled:opacity-50 disabled:cursor-wait"
                  >
                    {uploadingPhoto
                      ? 'Carregando foto...'
                      : isApplying
                      ? 'Salvando...'
                      : 'Abrir no Editor Completo'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
