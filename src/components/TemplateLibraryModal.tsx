import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  FilePlus2,
  LayoutTemplate,
  Search,
  Sparkles,
  Square,
  X,
  Zap,
} from 'lucide-react';
import { renderStoryCanvas } from '../canvasEngine/renderer';
import { adaptStoryToFormat } from '../canvasEngine/magicResize';
import {
  BUILTIN_TEMPLATES,
  BuiltInTemplateId,
  BuiltInTemplateMeta,
  buildTemplateStory,
  createDefaultStory,
  storyHasContent,
  TEMPLATE_CATEGORY_ORDER,
  TemplateCategory,
} from '../canvasEngine/templates';
import { useStudio } from '../store/useStudioStore';
import { BrandKit, CanvasFormatId, DemoPhotoItem, getCanvasFormatSpec } from '../types/studio';

const normalizeSearch = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const PREVIEW_W = 216;

const TemplatePreviewCanvas: React.FC<{
  tpl: BuiltInTemplateMeta;
  demos: DemoPhotoItem[];
  brand: BrandKit;
  includeBrandLogo: boolean;
  assetRevision: number;
  canvasFormat: CanvasFormatId;
}> = React.memo(({ tpl, demos, brand, includeBrandLogo, assetRevision, canvasFormat }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rawStory = buildTemplateStory(tpl.id, createDefaultStory(tpl.title), demos, brand, {
      includeBrandLogo,
    });

    const spec = getCanvasFormatSpec(canvasFormat);
    const story = canvasFormat === 'story-9-16' ? rawStory : adaptStoryToFormat(rawStory, 'story-9-16', canvasFormat);
    const off = document.createElement('canvas');
    off.width = spec.width;
    off.height = spec.height;
    const octx = off.getContext('2d');
    if (!octx) return;

    renderStoryCanvas(octx, story, {
      isExport: true,
      brand,
      canvasFormat,
    });

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }, [tpl.id, tpl.title, demos, brand, includeBrandLogo, assetRevision, canvasFormat]);

  return (
    <canvas
      ref={canvasRef}
      width={PREVIEW_W}
      height={Math.round(PREVIEW_W * getCanvasFormatSpec(canvasFormat).height / getCanvasFormatSpec(canvasFormat).width)}
      className="w-full h-full object-cover block"
    />
  );
});

TemplatePreviewCanvas.displayName = 'TemplatePreviewCanvas';

type PendingAction =
  | { kind: 'template'; tpl: BuiltInTemplateMeta }
  | { kind: 'blank' };

export const TemplateLibraryModal: React.FC = () => {
  const {
    templateLibraryOpen,
    setTemplateLibraryOpen,
    setQuickCreateOpen,
    setActiveTab,
    currentStory,
    canvasFormat,
    demoPhotos,
    brand,
    assetRevision,
    applyBuiltInTemplate,
    createBlankStory,
  } = useStudio();

  const [category, setCategory] = useState<'Todos' | TemplateCategory>('Todos');
  const [searchQuery, setSearchQuery] = useState('');
  const [includeBrandLogo, setIncludeBrandLogo] = useState<boolean>(Boolean(brand.logoAssetId));
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  useEffect(() => {
    if (templateLibraryOpen) {
      setIncludeBrandLogo(Boolean(brand.logoAssetId));
      setPendingAction(null);
      setSearchQuery('');
    }
  }, [templateLibraryOpen, brand.logoAssetId]);

  const visibleTemplates = useMemo(() => {
    const byCat =
      category === 'Todos'
        ? BUILTIN_TEMPLATES
        : BUILTIN_TEMPLATES.filter((t) => t.category === category);
    const q = normalizeSearch(searchQuery.trim());
    if (!q) return byCat;
    return byCat.filter(
      (t) =>
        normalizeSearch(t.title).includes(q) ||
        normalizeSearch(t.subtitle).includes(q) ||
        normalizeSearch(t.category).includes(q)
    );
  }, [category, searchQuery]);

  if (!templateLibraryOpen) return null;

  const currentHasContent = storyHasContent(currentStory);
  const formatSpec = getCanvasFormatSpec(canvasFormat);

  const handleSelectTemplate = (tpl: BuiltInTemplateMeta) => {
    if (!currentHasContent) {
      applyBuiltInTemplate(tpl.id, { mode: 'replace', includeBrandLogo });
      setTemplateLibraryOpen(false);
      return;
    }
    setPendingAction({ kind: 'template', tpl });
  };

  const handleSelectBlank = () => {
    if (!currentHasContent) {
      createBlankStory('replace');
      setTemplateLibraryOpen(false);
      return;
    }
    setPendingAction({ kind: 'blank' });
  };

  const confirmPending = (mode: 'new-story' | 'replace') => {
    if (!pendingAction) return;
    if (pendingAction.kind === 'template') {
      applyBuiltInTemplate(pendingAction.tpl.id, { mode, includeBrandLogo });
    } else {
      createBlankStory(mode);
    }
    setPendingAction(null);
    setTemplateLibraryOpen(false);
  };

  const handleOpenQuickCreate = () => {
    setPendingAction(null);
    setTemplateLibraryOpen(false);
    setQuickCreateOpen(true);
  };

  const hasBrandLogo = Boolean(brand.logoAssetId);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Biblioteca Visual de Modelos"
    >
      <div className="studio-panel w-full max-w-6xl h-[92vh] sm:h-[88vh] rounded-2xl border border-white/15 shadow-2xl flex flex-col overflow-hidden">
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
                Prévias reais editáveis · troque fotos, textos, cores, fontes e logo manualmente
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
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

        {/* Category filter bar + Brand Logo option */}
        <div className="px-3.5 sm:px-5 py-2.5 border-b border-white/10 bg-[#0B1020] flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(['Todos', ...TEMPLATE_CATEGORY_ORDER] as Array<'Todos' | TemplateCategory>).map(
              (cat) => {
                const active = category === cat;
                const count =
                  cat === 'Todos'
                    ? BUILTIN_TEMPLATES.length
                    : BUILTIN_TEMPLATES.filter((t) => t.category === cat).length;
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
              }
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="relative flex-1 sm:flex-initial sm:w-48 min-w-[150px]">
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
            <span className="text-[11px] text-slate-300 hidden md:inline">Formato do projeto: {formatSpec.label}</span>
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

        {/* Safe Confirmation Banner when current page already has content */}
        {pendingAction && (
          <div
            role="alertdialog"
            aria-label="Confirmar aplicação de modelo"
            className="px-4 py-3 bg-amber-500/15 border-b border-amber-400/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0"
          >
            <div className="text-xs text-amber-100">
              <strong className="font-extrabold block sm:inline">
                A página atual já possui conteúdo.
              </strong>{' '}
              <span>
                {pendingAction.kind === 'template'
                  ? `Como deseja aplicar "${pendingAction.tpl.title}"?`
                  : 'Como deseja abrir uma tela em branco?'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => confirmPending('new-story')}
                className="min-h-[38px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-extrabold text-slate-950 flex items-center gap-1.5 transition"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                <span>Criar nova página</span>
              </button>
              <button
                type="button"
                onClick={() => confirmPending('replace')}
                className="min-h-[38px] px-3.5 rounded-xl bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/50 text-xs font-bold text-amber-100 transition"
              >
                Substituir página atual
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

        {/* Template Grid */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5">
          {visibleTemplates.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
              <p className="text-sm font-semibold text-slate-300">
                Nenhum modelo encontrado para "{searchQuery}".
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCategory('Todos');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition"
              >
                Mostrar todos os modelos
              </button>
            </div>
          ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
            {/* Blank canvas card */}
            <button
              type="button"
              onClick={handleSelectBlank}
              className="group rounded-2xl bg-[#0B1020] hover:bg-slate-800/80 border border-dashed border-white/25 hover:border-[#845EF7] p-2.5 text-left flex flex-col transition"
            >
              <div style={{ aspectRatio: `${formatSpec.width} / ${formatSpec.height}` }} className="w-full rounded-xl bg-[#070A13] border border-white/10 flex flex-col items-center justify-center gap-2 text-slate-300 group-hover:text-white transition">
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

            {visibleTemplates.map((tpl) => {
              const fmtSpec = formatSpec;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  data-template-id={tpl.id}
                  onClick={() => handleSelectTemplate(tpl)}
                  className="group rounded-2xl bg-[#0B1020] hover:bg-slate-800/80 border border-white/10 hover:border-[#845EF7]/70 p-2.5 text-left flex flex-col transition"
                >
                  <div style={{ aspectRatio: `${formatSpec.width} / ${formatSpec.height}` }} className="w-full rounded-xl overflow-hidden bg-[#070A13] border border-white/10 relative">
                    <TemplatePreviewCanvas
                      tpl={tpl}
                      demos={demoPhotos}
                      brand={brand}
                      includeBrandLogo={includeBrandLogo}
                      assetRevision={assetRevision}
                      canvasFormat={canvasFormat}
                    />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition flex items-end justify-center p-2 opacity-0 group-hover:opacity-100">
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
                      <span className="text-[9.5px] font-mono px-1.5 py-0.5 rounded bg-white/5 text-slate-300 shrink-0">
                        {fmtSpec.shortLabel}
                      </span>
                    </div>
                    <div className="text-xs font-extrabold text-white truncate mt-0.5">
                      {tpl.title}
                    </div>
                    <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5 line-clamp-2">
                      {tpl.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          )}
        </div>
      </div>
    </div>
  );
};
