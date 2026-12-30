import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookmarkPlus,
  Check,
  Clock,
  Eye,
  FilePlus2,
  Layers,
  LayoutTemplate,
  Search,
  Sparkles,
  Square,
  Star,
  X,
  Zap,
} from 'lucide-react';
import { PersonalTemplatesSection } from './PersonalTemplatesSection';
import { renderStoryCanvas } from '../canvasEngine/renderer';
import { adaptStoryToFormat } from '../canvasEngine/magicResize';
import {
  BUILTIN_TEMPLATES,
  BuiltInTemplateMeta,
  buildTemplateStory,
  createDefaultStory,
  SEQUENCE_PACKS,
  SequencePackMeta,
  storyHasContent,
  TEMPLATE_CATEGORY_ORDER,
  TemplateCategory,
} from '../canvasEngine/templates';
import {
  loadLibraryPreferences,
  recordRecentTemplate,
  toggleFavoriteTemplate,
} from '../storage/libraryPreferences';
import { useStudio } from '../store/useStudioStore';
import {
  BrandKit,
  CanvasFormatId,
  DemoPhotoItem,
  getCanvasFormatSpec,
  LibraryPreferences,
} from '../types/studio';

const normalizeSearch = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const PREVIEW_W = 216;
const MAX_CACHE_ENTRIES = 96;
const thumbnailCache = new Map<string, string>();

// Lightweight render queue to avoid blocking the main thread on mobile when scrolling 40+ templates
const pendingQueue: Array<() => void> = [];
let queueScheduled = false;

function enqueueThumbRender(job: () => void): () => void {
  let cancelled = false;
  const wrapped = () => {
    if (!cancelled) job();
  };
  pendingQueue.push(wrapped);
  if (!queueScheduled) {
    queueScheduled = true;
    const pump = () => {
      const batchSize = 2;
      for (let i = 0; i < batchSize && pendingQueue.length > 0; i++) {
        const next = pendingQueue.shift();
        next?.();
      }
      if (pendingQueue.length > 0) {
        requestAnimationFrame(pump);
      } else {
        queueScheduled = false;
      }
    };
    requestAnimationFrame(pump);
  }
  return () => {
    cancelled = true;
  };
}

function setCachedThumb(key: string, dataUrl: string) {
  if (thumbnailCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = thumbnailCache.keys().next().value;
    if (oldestKey) thumbnailCache.delete(oldestKey);
  }
  thumbnailCache.set(key, dataUrl);
}

function renderTemplateToDataUrl(
  tpl: BuiltInTemplateMeta,
  demos: DemoPhotoItem[],
  brand: BrandKit,
  includeBrandLogo: boolean,
  canvasFormat: CanvasFormatId,
  width = PREVIEW_W
): string | null {
  try {
    const rawStory = buildTemplateStory(tpl.id, createDefaultStory(tpl.title), demos, brand, {
      includeBrandLogo,
    });
    const spec = getCanvasFormatSpec(canvasFormat);
    const story =
      canvasFormat === 'story-9-16'
        ? rawStory
        : adaptStoryToFormat(rawStory, 'story-9-16', canvasFormat);

    const off = document.createElement('canvas');
    off.width = spec.width;
    off.height = spec.height;
    const octx = off.getContext('2d');
    if (!octx) return null;

    renderStoryCanvas(octx, story, {
      isExport: true,
      brand,
      canvasFormat,
    });

    const thumbH = Math.round((width * spec.height) / spec.width);
    const thumb = document.createElement('canvas');
    thumb.width = width;
    thumb.height = thumbH;
    const tctx = thumb.getContext('2d');
    if (!tctx) return null;
    tctx.drawImage(off, 0, 0, width, thumbH);
    return thumb.toDataURL('image/jpeg', 0.84);
  } catch {
    return null;
  }
}

const TemplatePreviewCanvas: React.FC<{
  tpl: BuiltInTemplateMeta;
  demos: DemoPhotoItem[];
  brand: BrandKit;
  includeBrandLogo: boolean;
  assetRevision: number;
  canvasFormat: CanvasFormatId;
  previewWidth?: number;
}> = React.memo(
  ({
    tpl,
    demos,
    brand,
    includeBrandLogo,
    assetRevision,
    canvasFormat,
    previewWidth = PREVIEW_W,
  }) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const cacheKey = `${tpl.id}|${canvasFormat}|${includeBrandLogo ? brand.logoAssetId || 'logo' : 'nologo'}|${brand.handle}|${assetRevision}|${previewWidth}`;
    const [src, setSrc] = useState<string | null>(() => thumbnailCache.get(cacheKey) || null);
    const [visible, setVisible] = useState<boolean>(() => thumbnailCache.has(cacheKey));

    useEffect(() => {
      const cached = thumbnailCache.get(cacheKey);
      if (cached) {
        setSrc(cached);
        setVisible(true);
        return;
      }
      setSrc(null);
      if (typeof IntersectionObserver === 'undefined') {
        setVisible(true);
        return;
      }
      const el = containerRef.current;
      if (!el) return;
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setVisible(true);
            observer.disconnect();
          }
        },
        { rootMargin: '260px' }
      );
      observer.observe(el);
      return () => observer.disconnect();
    }, [cacheKey]);

    useEffect(() => {
      if (!visible) return;
      const cached = thumbnailCache.get(cacheKey);
      if (cached) {
        setSrc(cached);
        return;
      }
      const cancel = enqueueThumbRender(() => {
        const url = renderTemplateToDataUrl(
          tpl,
          demos,
          brand,
          includeBrandLogo,
          canvasFormat,
          previewWidth
        );
        if (url) {
          setCachedThumb(cacheKey, url);
          setSrc(url);
        }
      });
      return cancel;
    }, [visible, cacheKey, tpl, demos, brand, includeBrandLogo, canvasFormat, previewWidth]);

    return (
      <div
        ref={containerRef}
        className="w-full h-full relative"
        style={{
          background: `linear-gradient(155deg, ${tpl.accentFrom}44, ${tpl.accentTo})`,
        }}
      >
        {src ? (
          <img
            src={src}
            alt={`Prévia de ${tpl.title}`}
            className="w-full h-full object-cover block"
            loading="lazy"
            decoding="async"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center">
            <Sparkles className="w-4 h-4 text-white/40 animate-pulse mb-1" />
            <span className="text-[10px] font-semibold text-white/60 line-clamp-2">
              {tpl.title}
            </span>
          </div>
        )}
      </div>
    );
  }
);

TemplatePreviewCanvas.displayName = 'TemplatePreviewCanvas';

type LibraryCollectionFilter = 'Todos' | 'Meus Modelos' | 'Sequências' | 'Favoritos' | 'Recentes' | TemplateCategory;
type FormatFilter = 'all' | 'story-9-16' | 'feed-4-5' | 'post-1-1';

type PendingAction =
  | { kind: 'template'; tpl: BuiltInTemplateMeta }
  | { kind: 'sequence'; pack: SequencePackMeta }
  | { kind: 'blank' };

const FORMAT_FILTERS: Array<{ id: FormatFilter; label: string }> = [
  { id: 'all', label: 'Todos formatos' },
  { id: 'story-9-16', label: 'Story 9:16' },
  { id: 'feed-4-5', label: 'Feed 4:5' },
  { id: 'post-1-1', label: 'Post 1:1' },
];

export const TemplateLibraryModal: React.FC = () => {
  const {
    templateLibraryOpen,
    setTemplateLibraryOpen,
    setSaveTemplateModalOpen,
    setQuickCreateOpen,
    setActiveTab,
    stories,
    currentStory,
    canvasFormat,
    demoPhotos,
    brand,
    assetRevision,
    userTemplates,
    applyBuiltInTemplate,
    applySequencePack,
    createBlankStory,
  } = useStudio();

  const [category, setCategory] = useState<LibraryCollectionFilter>('Todos');
  const [formatFilter, setFormatFilter] = useState<FormatFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [includeBrandLogo, setIncludeBrandLogo] = useState<boolean>(Boolean(brand.logoAssetId));
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [previewTpl, setPreviewTpl] = useState<BuiltInTemplateMeta | null>(null);
  const [prefs, setPrefs] = useState<LibraryPreferences>(() => loadLibraryPreferences());

  useEffect(() => {
    if (templateLibraryOpen) {
      setIncludeBrandLogo(Boolean(brand.logoAssetId));
      setPendingAction(null);
      setPreviewTpl(null);
      setSearchQuery('');
      setPrefs(loadLibraryPreferences());
    }
  }, [templateLibraryOpen, brand.logoAssetId]);

  useEffect(() => {
    if (!templateLibraryOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewTpl) {
          setPreviewTpl(null);
        } else if (pendingAction) {
          setPendingAction(null);
        } else {
          setTemplateLibraryOpen(false);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [templateLibraryOpen, previewTpl, pendingAction, setTemplateLibraryOpen]);

  const favoriteSet = useMemo(() => new Set(prefs.favoriteTemplates), [prefs.favoriteTemplates]);

  const visibleTemplates = useMemo(() => {
    let base: BuiltInTemplateMeta[];
    if (category === 'Todos') {
      base = BUILTIN_TEMPLATES;
    } else if (category === 'Favoritos') {
      base = BUILTIN_TEMPLATES.filter((t) => favoriteSet.has(t.id));
    } else if (category === 'Recentes') {
      const byId = new Map(BUILTIN_TEMPLATES.map((t) => [t.id, t]));
      base = prefs.recentTemplates
        .map((id) => byId.get(id as BuiltInTemplateMeta['id']))
        .filter((t): t is BuiltInTemplateMeta => Boolean(t));
    } else {
      base = BUILTIN_TEMPLATES.filter((t) => t.category === category);
    }

    if (formatFilter !== 'all') {
      base = base.filter((t) => t.format === formatFilter);
    }

    const q = normalizeSearch(searchQuery.trim());
    if (!q) return base;
    return base.filter((t) => {
      const fmtSpec = getCanvasFormatSpec(t.format);
      const haystack = normalizeSearch(
        [
          t.title,
          t.subtitle,
          t.category,
          fmtSpec.label,
          fmtSpec.shortLabel,
          ...(t.keywords || []),
        ].join(' ')
      );
      return haystack.includes(q);
    });
  }, [category, formatFilter, searchQuery, favoriteSet, prefs.recentTemplates]);

  const visibleSequences = useMemo(() => {
    let base = SEQUENCE_PACKS;
    if (formatFilter !== 'all') {
      base = base.filter((p) => {
        if (formatFilter === 'feed-4-5') {
          return p.recommendedFormat === 'feed-4-5' || p.recommendedFormat === 'carousel-4-5';
        }
        return p.recommendedFormat === formatFilter;
      });
    }
    const q = normalizeSearch(searchQuery.trim());
    if (!q) return base;
    return base.filter((p) =>
      normalizeSearch(`${p.title} ${p.subtitle} ${p.slideCount} slides`).includes(q)
    );
  }, [formatFilter, searchQuery]);

  if (!templateLibraryOpen) return null;

  const currentHasContent = stories.length > 1 || storyHasContent(currentStory);
  const formatSpec = getCanvasFormatSpec(canvasFormat);

  const applyAndTrack = (tpl: BuiltInTemplateMeta, mode: 'new-story' | 'replace') => {
    const nextPrefs = recordRecentTemplate(tpl.id);
    setPrefs(nextPrefs);
    applyBuiltInTemplate(tpl.id, { mode, includeBrandLogo });
    setPendingAction(null);
    setPreviewTpl(null);
    setTemplateLibraryOpen(false);
  };

  const handleSelectTemplate = (tpl: BuiltInTemplateMeta) => {
    if (!currentHasContent) {
      applyAndTrack(tpl, 'replace');
      return;
    }
    setPreviewTpl(null);
    setPendingAction({ kind: 'template', tpl });
  };

  const handleSelectSequence = (pack: SequencePackMeta) => {
    if (!currentHasContent) {
      applySequencePack(pack.id, { mode: 'replace', includeBrandLogo });
      setTemplateLibraryOpen(false);
      return;
    }
    setPreviewTpl(null);
    setPendingAction({ kind: 'sequence', pack });
  };

  const handleSelectBlank = () => {
    if (!currentHasContent) {
      createBlankStory('replace');
      setTemplateLibraryOpen(false);
      return;
    }
    setPreviewTpl(null);
    setPendingAction({ kind: 'blank' });
  };

  const confirmPending = (mode: 'new-story' | 'replace') => {
    if (!pendingAction) return;
    if (pendingAction.kind === 'template') {
      applyAndTrack(pendingAction.tpl, mode);
    } else if (pendingAction.kind === 'sequence') {
      applySequencePack(pendingAction.pack.id, {
        mode: mode === 'new-story' ? 'add-pages' : 'replace',
        includeBrandLogo,
      });
      setPendingAction(null);
      setTemplateLibraryOpen(false);
    } else {
      createBlankStory(mode);
      setPendingAction(null);
      setTemplateLibraryOpen(false);
    }
  };

  const handleToggleFavorite = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setPrefs(toggleFavoriteTemplate(id));
  };

  const handleOpenQuickCreate = () => {
    setPendingAction(null);
    setPreviewTpl(null);
    setTemplateLibraryOpen(false);
    setQuickCreateOpen(true);
  };

  const hasBrandLogo = Boolean(brand.logoAssetId);
  const favoritesCount = BUILTIN_TEMPLATES.filter((t) => favoriteSet.has(t.id)).length;
  const recentsCount = prefs.recentTemplates.filter((id) =>
    BUILTIN_TEMPLATES.some((t) => t.id === id)
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Biblioteca Visual de Modelos"
    >
      <div className="studio-panel w-full max-w-6xl h-[92vh] sm:h-[88vh] rounded-2xl border border-white/15 shadow-2xl flex flex-col overflow-hidden relative">
        {/* Header */}
        <div className="px-3.5 sm:px-5 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#090D18] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setTemplateLibraryOpen(false)}
              className="min-h-[40px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 shrink-0 transition"
              title="Voltar ao editor sem perder o projeto atual"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Editor</span>
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-1.5 truncate">
                <LayoutTemplate className="w-4 h-4 text-[#845EF7] shrink-0" />
                <span>Biblioteca de Modelos</span>
                <span className="text-[11px] font-semibold text-slate-400">
                  ({visibleTemplates.length})
                </span>
              </h2>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Formato do projeto: {formatSpec.label} · troque fotos, textos, cores e logo manualmente
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              data-testid="library-header-save-tpl-btn"
              onClick={() => setSaveTemplateModalOpen(true)}
              className="min-h-[40px] px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-xs font-bold text-emerald-100 flex items-center gap-1.5 transition whitespace-nowrap"
              title="Salvar arte ou sequência atual como modelo pessoal reutilizável"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-emerald-300" />
              <span className="hidden sm:inline">Salvar modelo</span>
            </button>
            <button
              type="button"
              onClick={handleOpenQuickCreate}
              className="min-h-[40px] px-3 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white flex items-center gap-1.5 shadow transition whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>Criação Rápida</span>
            </button>
            <button
              type="button"
              onClick={handleSelectBlank}
              className="min-h-[40px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-100 flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 text-slate-300" />
              <span>Tela em branco</span>
            </button>
            <button
              type="button"
              onClick={() => setTemplateLibraryOpen(false)}
              aria-label="Fechar Biblioteca de Modelos"
              className="w-10 h-10 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Category filter bar + Search + Format filter + Brand Logo option */}
        <div className="px-3.5 sm:px-5 py-2.5 border-b border-white/10 bg-[#0B1020] space-y-2 shrink-0">
          {/* Row 1: Collections (Todos, Meus Modelos, Sequências, Favoritos, Recentes, Categories) */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setCategory('Todos')}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition ${
                category === 'Todos'
                  ? 'bg-[#845EF7] text-white shadow'
                  : 'bg-[#090D18] text-slate-300 hover:text-white hover:bg-slate-800 border border-white/10'
              }`}
            >
              Todos ({BUILTIN_TEMPLATES.length})
            </button>
            <button
              type="button"
              data-testid="library-tab-meus-modelos"
              onClick={() => setCategory('Meus Modelos')}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 transition ${
                category === 'Meus Modelos'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'bg-[#090D18] text-emerald-200 hover:text-white hover:bg-slate-800 border border-emerald-400/35'
              }`}
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Meus Modelos ({userTemplates.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setCategory('Sequências')}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 transition ${
                category === 'Sequências'
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'bg-[#090D18] text-emerald-200 hover:text-white hover:bg-slate-800 border border-emerald-400/25'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Sequências ({SEQUENCE_PACKS.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setCategory('Favoritos')}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 transition ${
                category === 'Favoritos'
                  ? 'bg-amber-500 text-slate-950 shadow'
                  : 'bg-[#090D18] text-amber-200 hover:text-white hover:bg-slate-800 border border-amber-400/25'
              }`}
            >
              <Star className={`w-3.5 h-3.5 ${category === 'Favoritos' ? 'fill-slate-950' : 'fill-amber-400 text-amber-400'}`} />
              <span>Favoritos ({favoritesCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setCategory('Recentes')}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1 transition ${
                category === 'Recentes'
                  ? 'bg-sky-500 text-slate-950 shadow'
                  : 'bg-[#090D18] text-sky-200 hover:text-white hover:bg-slate-800 border border-sky-400/25'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Recentes ({recentsCount})</span>
            </button>

            {TEMPLATE_CATEGORY_ORDER.map((cat) => {
              const active = category === cat;
              const count = BUILTIN_TEMPLATES.filter((t) => t.category === cat).length;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition ${
                    active
                      ? 'bg-[#845EF7] text-white shadow'
                      : 'bg-[#090D18] text-slate-300 hover:text-white hover:bg-slate-800 border border-white/10'
                  }`}
                >
                  {cat} ({count})
                </button>
              );
            })}
          </div>

          {/* Row 2: Search + Format pills + Logo toggle (responsive for mobile 390px) */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2 w-full sm:w-auto sm:flex-1 min-w-0">
              <div className="relative flex-1 sm:flex-initial sm:w-64 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar modelo..."
                  aria-label="Buscar modelo"
                  className="w-full min-h-[36px] bg-[#090D18] border border-white/15 rounded-xl pl-8 pr-7 py-1 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#845EF7]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Limpar busca"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="sm:hidden shrink-0">
                {hasBrandLogo ? (
                  <button
                    type="button"
                    onClick={() => setIncludeBrandLogo((v) => !v)}
                    className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border flex items-center gap-1 transition whitespace-nowrap ${
                      includeBrandLogo
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-[#090D18] border-white/10 text-slate-300 hover:text-white'
                    }`}
                  >
                    <Check className={`w-3.5 h-3.5 ${includeBrandLogo ? 'opacity-100' : 'opacity-30'}`} />
                    <span>Logo</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setPendingAction(null);
                      setPreviewTpl(null);
                      setTemplateLibraryOpen(false);
                      setActiveTab('marca');
                      window.dispatchEvent(new CustomEvent('slp:open-inspector-tab', { detail: 'marca' }));
                    }}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-bold text-purple-200 transition whitespace-nowrap"
                    title="Abrir Kit de Marca para enviar seu logo PNG"
                  >
                    Configurar logo
                  </button>
                )}
              </div>
            </div>

            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 w-full sm:w-auto"
              role="group"
              aria-label="Filtrar por formato"
            >
              {FORMAT_FILTERS.map((ff) => {
                const active = formatFilter === ff.id;
                return (
                  <button
                    key={ff.id}
                    type="button"
                    onClick={() => setFormatFilter(ff.id)}
                    className={`min-h-[34px] px-2.5 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 transition border ${
                      active
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-[#090D18] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {ff.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <span className="text-[11px] text-slate-300 hidden xl:inline">
                Formato atual: {formatSpec.shortLabel}
              </span>
              {hasBrandLogo ? (
                <button
                  type="button"
                  onClick={() => setIncludeBrandLogo((v) => !v)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition whitespace-nowrap ${
                    includeBrandLogo
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-[#090D18] border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  <Check className={`w-3.5 h-3.5 ${includeBrandLogo ? 'opacity-100' : 'opacity-30'}`} />
                  <span>Aplicar logo da marca</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setPendingAction(null);
                    setPreviewTpl(null);
                    setTemplateLibraryOpen(false);
                    setActiveTab('marca');
                    window.dispatchEvent(new CustomEvent('slp:open-inspector-tab', { detail: 'marca' }));
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-bold text-purple-200 transition whitespace-nowrap"
                  title="Abrir Kit de Marca para enviar seu logo PNG"
                >
                  Configurar logo
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Safe Confirmation Banner when current page already has content */}
        {pendingAction && (
          <div
            role="alertdialog"
            aria-label="Confirmar aplicação de modelo"
            className="px-4 py-3 bg-amber-500/15 border-b border-amber-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0"
          >
            <div className="text-xs text-amber-100">
              <strong className="font-extrabold block sm:inline">
                {pendingAction.kind === 'sequence'
                  ? 'O projeto atual já possui conteúdo.'
                  : 'A página atual já possui conteúdo.'}
              </strong>{' '}
              <span>
                {pendingAction.kind === 'template'
                  ? `Como deseja aplicar "${pendingAction.tpl.title}"?`
                  : pendingAction.kind === 'sequence'
                  ? `Como deseja aplicar "${pendingAction.pack.title}" (${pendingAction.pack.slideCount} páginas)?`
                  : 'Como deseja abrir uma tela em branco?'}
              </span>
              {pendingAction.kind === 'template' && pendingAction.tpl.format !== canvasFormat && (
                <span className="block text-[11px] text-sky-200 mt-0.5">
                  Formato ideal {getCanvasFormatSpec(pendingAction.tpl.format).shortLabel} — adaptado automaticamente para o formato atual do projeto ({formatSpec.label}).
                </span>
              )}
              {pendingAction.kind === 'sequence' && (
                <span className="block text-[11px] text-sky-200 mt-0.5">
                  Formato recomendado: {getCanvasFormatSpec(pendingAction.pack.recommendedFormat).label}. “Adicionar {pendingAction.pack.slideCount} páginas” preserva suas páginas atuais.
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => confirmPending('new-story')}
                className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-extrabold text-slate-950 flex items-center gap-1.5 transition"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>
                  {pendingAction.kind === 'sequence'
                    ? `Adicionar ${pendingAction.pack.slideCount} páginas`
                    : 'Criar nova página'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => confirmPending('replace')}
                className="min-h-[38px] px-3.5 rounded-xl bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/50 text-xs font-bold text-amber-100 transition"
              >
                {pendingAction.kind === 'sequence' ? 'Substituir projeto' : 'Substituir página atual'}
              </button>
              <button
                type="button"
                onClick={() => setPendingAction(null)}
                className="min-h-[38px] px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        {/* Template / Sequence Grid */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5">
          {category === 'Meus Modelos' ? (
            <PersonalTemplatesSection
              searchQuery={searchQuery}
              formatFilter={formatFilter}
              onResetFilters={() => {
                setSearchQuery('');
                setFormatFilter('all');
              }}
              onCloseLibrary={() => setTemplateLibraryOpen(false)}
            />
          ) : category === 'Sequências' ? (
            visibleSequences.length === 0 ? (
              <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
                <p className="text-sm font-semibold text-slate-300">
                  Nenhuma sequência encontrada nos filtros atuais.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFormatFilter('all');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition"
                >
                  Mostrar todas as sequências
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
                {visibleSequences.map((pack) => {
                  const recSpec = getCanvasFormatSpec(pack.recommendedFormat);
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      data-sequence-id={pack.id}
                      onClick={() => handleSelectSequence(pack)}
                      className="rounded-2xl bg-[#0B1020] hover:bg-slate-800/80 border border-white/10 hover:border-emerald-400/60 p-4 text-left flex items-start gap-3.5 transition group"
                    >
                      <div
                        className="w-16 h-20 rounded-xl border border-white/15 flex flex-col items-center justify-center text-white font-extrabold shrink-0 shadow-lg"
                        style={{
                          background: `linear-gradient(135deg, ${pack.accentFrom}, ${pack.accentTo})`,
                        }}
                      >
                        <span className="text-lg leading-none">{pack.slideCount}×</span>
                        <span className="text-[10px] opacity-90 mt-1">{recSpec.shortLabel}</span>
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                            {pack.isPhPersonal ? 'PH Personal MG' : 'Sequência'}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-slate-300">
                            {pack.slideCount} páginas
                          </span>
                        </div>
                        <div className="text-sm font-extrabold text-white group-hover:text-emerald-200 transition">
                          {pack.title}
                        </div>
                        <p className="text-[11px] text-slate-400 leading-snug">
                          {pack.subtitle}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : visibleTemplates.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm font-semibold text-slate-300">
                {category === 'Favoritos' && !searchQuery
                  ? 'Você ainda não favoritou nenhum modelo. Toque na estrela em qualquer cartão para salvar.'
                  : category === 'Recentes' && !searchQuery
                  ? 'Nenhum modelo usado recentemente ainda.'
                  : `Nenhum modelo encontrado${searchQuery ? ` para "${searchQuery}"` : ''} nos filtros atuais.`}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategory('Todos');
                  setFormatFilter('all');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition"
              >
                Mostrar todos os modelos
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
              {/* Blank canvas card (only on Todos without active search/format restriction) */}
              {category === 'Todos' && !searchQuery && formatFilter === 'all' && (
                <button
                  type="button"
                  onClick={handleSelectBlank}
                  className="group rounded-2xl bg-[#0B1020] hover:bg-slate-800/80 border border-dashed border-white/25 hover:border-[#845EF7] p-2.5 text-left flex flex-col transition"
                >
                  <div
                    style={{ aspectRatio: `${formatSpec.width} / ${formatSpec.height}` }}
                    className="w-full rounded-xl bg-[#070A13] border border-white/10 flex flex-col items-center justify-center gap-2 text-slate-300 group-hover:text-white transition"
                  >
                    <Square className="w-8 h-8 text-slate-500 group-hover:text-[#845EF7] transition" />
                    <span className="text-xs font-bold">Tela em branco</span>
                    <span className="text-[10px] text-slate-400 px-2 text-center">
                      Comece do zero com total liberdade
                    </span>
                  </div>
                  <div className="pt-2.5 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold text-slate-400 truncate">Livre</span>
                      <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-slate-300">
                        {formatSpec.shortLabel}
                      </span>
                    </div>
                    <div className="text-xs font-extrabold text-white truncate mt-0.5">
                      Tela em branco
                    </div>
                  </div>
                </button>
              )}

              {visibleTemplates.map((tpl) => {
                const isFav = favoriteSet.has(tpl.id);
                const nativeFmt = getCanvasFormatSpec(tpl.format);
                const adapted = tpl.format !== canvasFormat;
                return (
                  <div
                    key={tpl.id}
                    data-template-id={tpl.id}
                    onClick={() => handleSelectTemplate(tpl)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectTemplate(tpl);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                    className="group rounded-2xl bg-[#0B1020] hover:bg-slate-800/80 border border-white/10 hover:border-[#845EF7]/70 p-2.5 text-left flex flex-col transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#845EF7]"
                  >
                    <div
                      style={{ aspectRatio: `${formatSpec.width} / ${formatSpec.height}` }}
                      className="w-full rounded-xl overflow-hidden bg-[#070A13] border border-white/10 relative"
                    >
                      <TemplatePreviewCanvas
                        tpl={tpl}
                        demos={demoPhotos}
                        brand={brand}
                        includeBrandLogo={includeBrandLogo}
                        assetRevision={assetRevision}
                        canvasFormat={canvasFormat}
                      />

                      {/* Favorite & Quick Preview overlay buttons */}
                      <div className="absolute top-1.5 right-1.5 flex items-center gap-1 z-10">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPreviewTpl(tpl);
                          }}
                          aria-label={`Pré-visualizar ${tpl.title}`}
                          title="Pré-visualizar antes de aplicar"
                          className="w-8 h-8 rounded-full bg-slate-950/75 hover:bg-slate-900 border border-white/15 text-slate-200 hover:text-white flex items-center justify-center transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleToggleFavorite(e, tpl.id)}
                          aria-label={isFav ? `Remover ${tpl.title} dos favoritos` : `Favoritar ${tpl.title}`}
                          aria-pressed={isFav}
                          title={isFav ? 'Remover dos favoritos' : 'Salvar nos favoritos'}
                          className={`w-8 h-8 rounded-full border flex items-center justify-center transition ${
                            isFav
                              ? 'bg-amber-400/90 border-amber-300 text-slate-950'
                              : 'bg-slate-950/75 hover:bg-slate-900 border-white/15 text-slate-200 hover:text-amber-300'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-slate-950' : ''}`} />
                        </button>
                      </div>

                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent p-2 flex items-end justify-center opacity-0 group-hover:opacity-100 transition pointer-events-none">
                        <span className="px-2.5 py-1 rounded-full bg-[#845EF7] text-white text-[10.5px] font-bold shadow flex items-center gap-1">
                          <Sparkles className="w-3 h-3" /> Usar modelo
                        </span>
                      </div>
                    </div>

                    <div className="pt-2.5 min-w-0 flex-1 flex flex-col">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-bold text-purple-300 truncate">
                          {tpl.category}
                        </span>
                        <span
                          className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-slate-300 shrink-0"
                          title={
                            adapted
                              ? `Formato ideal ${nativeFmt.shortLabel} · prévia adaptada para ${formatSpec.shortLabel}`
                              : `Formato ${nativeFmt.label}`
                          }
                        >
                          {adapted ? `${nativeFmt.shortLabel}→${formatSpec.shortLabel}` : formatSpec.shortLabel}
                        </span>
                      </div>
                      <div className="text-xs font-extrabold text-white truncate mt-0.5">
                        {tpl.title}
                      </div>
                      <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5 line-clamp-2">
                        {tpl.subtitle}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Full Preview Drawer / Overlay before applying */}
        {previewTpl && (
          <div
            className="absolute inset-0 z-20 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
            role="dialog"
            aria-modal="true"
            aria-label={`Prévia de ${previewTpl.title}`}
          >
            <div className="studio-panel w-full max-w-lg max-h-[86vh] rounded-2xl border border-white/15 shadow-2xl flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-white/10 bg-[#090D18] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-purple-300">{previewTpl.category}</div>
                  <h3 className="text-sm font-extrabold text-white truncate">{previewTpl.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewTpl(null)}
                  aria-label="Fechar prévia"
                  className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 flex flex-col items-center gap-3">
                <div
                  style={{ aspectRatio: `${formatSpec.width} / ${formatSpec.height}` }}
                  className="w-full max-w-[270px] rounded-xl overflow-hidden border border-white/15 bg-[#070A13] shadow-xl"
                >
                  <TemplatePreviewCanvas
                    tpl={previewTpl}
                    demos={demoPhotos}
                    brand={brand}
                    includeBrandLogo={includeBrandLogo}
                    assetRevision={assetRevision}
                    canvasFormat={canvasFormat}
                    previewWidth={360}
                  />
                </div>
                <p className="text-xs text-slate-300 text-center leading-relaxed max-w-md">
                  {previewTpl.subtitle}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-400">
                  <span className="px-2 py-0.5 rounded-lg bg-white/5 border border-white/10">
                    Abertura em: <strong className="text-white">{formatSpec.label}</strong>
                  </span>
                  {previewTpl.format !== canvasFormat && (
                    <span className="px-2 py-0.5 rounded-lg bg-sky-500/15 border border-sky-400/30 text-sky-200">
                      Original: {getCanvasFormatSpec(previewTpl.format).shortLabel} (adaptado)
                    </span>
                  )}
                </div>
              </div>
              <div className="p-3 bg-[#090D18] border-t border-white/10 flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewTpl(null)}
                  className="min-h-[40px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectTemplate(previewTpl)}
                  className="min-h-[40px] px-4 rounded-xl accent-grad hover:opacity-95 text-xs font-extrabold text-white flex items-center gap-1.5 shadow"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Usar este modelo
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
