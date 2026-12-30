import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookmarkPlus,
  Calendar,
  Camera,
  Check,
  Circle,
  ClipboardCopy,
  ClipboardPaste,
  Clock,
  Columns2,
  CopyCheck,
  Eraser,
  Eye,
  FileDown,
  FileUp,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  Hash,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Link2,
  ListChecks,
  MessageSquareQuote,
  Minus,
  Music,
  Palette,
  Plus,
  QrCode,
  RotateCcw,
  Shapes,
  Sliders,
  Sparkles,
  SplitSquareHorizontal,
  Square as SquareIcon,
  SquareStack,
  Stamp,
  Star,
  Sun,
  Tag,
  Timer,
  Trash2,
  Upload,
  Vote,
  Wand2,
} from 'lucide-react';
import { DUOTONE_PALETTES } from '../../canvasEngine/qrAndGrading';
import { FILTER_PRESETS, FilterCategory } from '../../canvasEngine/renderer';
import { CURATED_PALETTES } from '../../canvasEngine/stickerCatalog';
import {
  BUILTIN_TEMPLATES,
  SEQUENCE_PACKS,
  SequencePackMeta,
  storyHasContent,
  TEMPLATE_CATEGORY_ORDER,
  TemplateCategory,
} from '../../canvasEngine/templates';
import { assetStore } from '../../storage/indexedDB';
import { useStudio } from '../../store/useStudioStore';
import {
  BackgroundMode,
  BackgroundPattern,
  BrushStyle,
  GoboBlendMode,
  GoboType,
  GrainStyle,
  GridPreset,
  ImageShape,
  KenBurnsPreset,
  LightLeakStyle,
  StoryBackgroundConfig,
  StoryFrameType,
  VectorShapeKind,
  WidgetTheme,
  WidgetType,
} from '../../types/studio';
import { BrandSwatches } from './BrandSwatches';
import { PhotoGradingCard } from './PhotoGradingCard';

// ==================== TAB 1: MODELOS & MEUS TEMPLATES ====================
const TEMPLATE_CATEGORIES: Array<'Todos' | TemplateCategory> = [
  'Todos',
  ...TEMPLATE_CATEGORY_ORDER,
];

export const ModelosTab: React.FC = () => {
  const {
    stories,
    currentStory,
    applyBuiltInTemplate,
    setTemplateLibraryOpen,
    setSaveTemplateModalOpen,
    setQuickCreateOpen,
    applySequencePack,
    applyCarouselAutoBadges,
    panoramaMode,
    setPanoramaMode,
    userTemplates,
    saveCurrentAsTemplate,
    applyUserTemplate,
    deleteUserTemplate,
  } = useStudio();

  const [tplName, setTplName] = useState('');
  const [tplCategory, setTplCategory] = useState<'Todos' | TemplateCategory>('Todos');
  const [pendingSeq, setPendingSeq] = useState<SequencePackMeta | null>(null);
  const [saving, setSaving] = useState(false);

  const projectHasContent = stories.length > 1 || storyHasContent(currentStory);

  const visibleTemplates =
    tplCategory === 'Todos'
      ? BUILTIN_TEMPLATES
      : BUILTIN_TEMPLATES.filter((t) => t.category === tplCategory);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await saveCurrentAsTemplate(tplName || `Meu Template ${userTemplates.length + 1}`);
      setTplName('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Atalhos para Biblioteca Visual de Modelos e Modo de Criação Rápida */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setTemplateLibraryOpen(true)}
          className="py-2.5 px-3 rounded-xl bg-[#845EF7]/20 hover:bg-[#845EF7]/30 border border-[#845EF7]/45 text-xs font-bold text-white flex items-center justify-center gap-1.5 transition"
        >
          <LayoutGrid className="w-3.5 h-3.5 text-[#A78BFA]" />
          <span>Biblioteca Visual</span>
        </button>
        <button
          type="button"
          onClick={() => setQuickCreateOpen(true)}
          className="py-2.5 px-3 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white flex items-center justify-center gap-1.5 shadow transition"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Criação Rápida</span>
        </button>
      </div>
      {/* Salvar Story atual como Template Reutilizável (Topo para acesso imediato) */}
      <div className="p-3 rounded-xl bg-[#090D18] border border-emerald-500/30 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-white flex items-center gap-1.5">
            <BookmarkPlus className="w-3.5 h-3.5 text-emerald-400" />
            Meus Modelos ({userTemplates.length})
          </span>
          <button
            type="button"
            data-testid="inspector-open-save-template-btn"
            onClick={() => setSaveTemplateModalOpen(true)}
            className="text-[10px] px-2 py-0.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-emerald-200 font-bold transition"
          >
            Salvar com opções
          </button>
        </div>
        <form onSubmit={handleSave} className="flex gap-1.5">
          <input
            type="text"
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            placeholder="Salvar Story atual como..."
            className="flex-1 bg-[#0B1020] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-emerald-400"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/40 border border-emerald-400/45 text-emerald-100 font-bold flex items-center gap-1 shrink-0 disabled:opacity-50 transition"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Salvar
          </button>
        </form>
        {userTemplates.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {userTemplates.map((tpl) => {
              const thumb = assetStore.getDataUrl(tpl.thumbnailAssetId);
              return (
                <div
                  key={`top_${tpl.id}`}
                  className="w-20 shrink-0 rounded-lg bg-[#0B1020] border border-white/10 overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => applyUserTemplate(tpl)}
                    className="h-24 w-full bg-[#070A13] overflow-hidden relative group"
                    title={`Aplicar "${tpl.name}"`}
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={tpl.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[9px] text-slate-500">
                        Modelo
                      </div>
                    )}
                  </button>
                  <div className="px-1.5 py-1 flex items-center justify-between gap-0.5">
                    <span className="text-[9.5px] font-semibold text-slate-200 truncate">{tpl.name}</span>
                    <button
                      type="button"
                      onClick={() => deleteUserTemplate(tpl.id)}
                      className="p-0.5 rounded hover:bg-rose-500/20 text-slate-500 hover:text-rose-300 shrink-0"
                      title="Excluir template"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>



      {/* Multi-Slide Sequence Packs (4–5 Slides) */}
      <div className="space-y-2.5 p-3 rounded-xl bg-[#090D18] border border-[#845EF7]/30">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-white flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-[#845EF7]" />
            Sequências Completas (4–5 Slides)
          </h2>
          <span className="text-[10px] text-purple-300 font-semibold">Carrossel & Stories</span>
        </div>

        {pendingSeq && (
          <div
            role="alertdialog"
            aria-label="Confirmar aplicação de sequência"
            className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 space-y-2 text-[11px] text-amber-100"
          >
            <div>
              <strong>{pendingSeq.title} ({pendingSeq.slideCount} páginas)</strong>
              <span className="block text-amber-200/90 mt-0.5">
                O projeto atual possui conteúdo. Como deseja aplicar esta sequência?
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  applySequencePack(pendingSeq.id, { mode: 'add-pages' });
                  setPendingSeq(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold transition"
              >
                Adicionar {pendingSeq.slideCount} páginas
              </button>
              <button
                type="button"
                onClick={() => {
                  applySequencePack(pendingSeq.id, { mode: 'replace' });
                  setPendingSeq(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/50 text-amber-100 font-bold transition"
              >
                Substituir projeto
              </button>
              <button
                type="button"
                onClick={() => setPendingSeq(null)}
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold transition"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2">
          {SEQUENCE_PACKS.map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => {
                if (!projectHasContent) {
                  applySequencePack(pack.id, { mode: 'replace' });
                } else {
                  setPendingSeq(pack);
                }
              }}
              className="p-2.5 rounded-xl bg-[#0B1020] hover:bg-slate-800/90 border border-white/10 text-left flex items-center gap-2.5 transition group"
            >
              <div
                className="w-11 h-12 rounded-lg border border-white/15 flex flex-col items-center justify-center text-white font-extrabold shrink-0 shadow"
                style={{
                  background: `linear-gradient(135deg, ${pack.accentFrom}, ${pack.accentTo})`,
                }}
              >
                <span className="text-sm leading-none">{pack.slideCount}x</span>
                <span className="text-[8.5px] opacity-90 mt-0.5">
                  {pack.recommendedFormat === 'carousel-4-5' ? '4:5' : '9:16'}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-bold text-white truncate group-hover:text-purple-200 transition">
                  {pack.title}
                </div>
                <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5">{pack.subtitle}</div>
              </div>
            </button>
          ))}
        </div>

        {/* Auto Slide Numbering & Swipe Arrows + Panorama Quick Bar */}
        <div className="pt-2 border-t border-white/10 space-y-1.5">
          <span className="text-[10.5px] font-bold text-slate-300 block">
            Ferramentas de Carrossel ({stories.length} slides)
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => applyCarouselAutoBadges('both')}
              className="py-1.5 px-2 rounded-lg bg-[#845EF7]/25 hover:bg-[#845EF7]/40 border border-[#845EF7]/45 text-[10.5px] font-bold text-purple-100 flex items-center justify-center gap-1 transition"
              title="Aplica numeração 01/N no topo e selo ARRASTE → em todos os slides"
            >
              <Hash className="w-3 h-3" /> 01/{String(stories.length).padStart(2, '0')} + Arraste →
            </button>
            <button
              type="button"
              onClick={() => setPanoramaMode(!panoramaMode)}
              className={`py-1.5 px-2 rounded-lg border text-[10.5px] font-bold flex items-center justify-center gap-1 transition ${
                panoramaMode
                  ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                  : 'bg-slate-800 hover:bg-slate-700 border-white/10 text-slate-200'
              }`}
              title="Visualizar todos os slides lado a lado"
            >
              <Columns2 className="w-3 h-3 text-emerald-400" />
              {panoramaMode ? 'Voltar ao Editor' : 'Modo Panorama'}
            </button>
            <button
              type="button"
              onClick={() => applyCarouselAutoBadges('numbers')}
              className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10.5px] font-semibold text-slate-200 transition"
            >
              Só Numeração 01/N
            </button>
            <button
              type="button"
              onClick={() => applyCarouselAutoBadges('clear')}
              className="py-1.5 px-2 rounded-lg bg-slate-800/70 hover:bg-rose-500/20 text-[10.5px] font-semibold text-slate-400 hover:text-rose-200 transition"
            >
              Limpar Selos Auto
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2.5 border-t border-white/10 pt-3">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-200">
            Modelos Individuais ({visibleTemplates.length})
          </h2>
          <span className="text-[11px] text-slate-400">1-clique · editáveis</span>
        </div>

        {/* Category Filter Bar */}
        <div className="flex flex-wrap gap-1">
          {TEMPLATE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setTplCategory(cat)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition whitespace-nowrap ${
                tplCategory === cat
                  ? 'bg-[#845EF7] text-white'
                  : 'bg-[#0B1020] text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {visibleTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() =>
                applyBuiltInTemplate(tpl.id, {
                  mode: (currentStory?.layers?.length || 0) > 0 ? 'new-story' : 'replace',
                })
              }
              className="p-2.5 rounded-xl bg-[#0B1020] hover:bg-slate-800/80 border border-white/10 text-left transition flex flex-col"
            >
              <div
                className="w-full h-20 mb-2 rounded-lg border border-white/10 flex flex-col items-center justify-center px-2 text-center text-white/95 font-bold text-[11px] shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${tpl.accentFrom}, ${tpl.accentTo})`,
                }}
              >
                <span className="truncate w-full">{tpl.title}</span>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-slate-400">{tpl.category}</div>
                <div className="font-bold text-white truncate mt-0.5">{tpl.title}</div>
                <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5">{tpl.subtitle}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Salvar como Meu Template */}
      <form onSubmit={handleSave} className="border-t border-white/10 pt-3.5 space-y-2">
        <span className="font-bold text-slate-200 block">Salvar Story atual em &ldquo;Meus Templates&rdquo;</span>
        <div className="flex gap-2">
          <input
            type="text"
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            placeholder="Nome do template..."
            className="flex-1 bg-[#090D18] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
          />
          <button
            type="submit"
            disabled={saving}
            className="px-3 py-2 rounded-xl accent-grad text-white font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            Salvar
          </button>
        </div>
      </form>

      {/* Meus Templates (IndexedDB) */}
      <div className="border-t border-white/10 pt-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="font-bold text-slate-200">Meus Templates ({userTemplates.length})</span>
          <span className="text-[10.5px] text-slate-400">Salvos offline</span>
        </div>
        {userTemplates.length === 0 ? (
          <div className="py-5 px-3 rounded-xl bg-[#090D18]/60 border border-white/5 text-center text-slate-400">
            Monte um Story e clique em Salvar acima para reutilizar seu layout sempre que quiser.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {userTemplates.map((tpl) => {
              const thumb = assetStore.getDataUrl(tpl.thumbnailAssetId);
              return (
                <div
                  key={tpl.id}
                  className="rounded-xl bg-[#0B1020] border border-white/10 overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => applyUserTemplate(tpl)}
                    className="h-32 w-full bg-[#070A13] overflow-hidden relative group"
                  >
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={tpl.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-500">Sem prévia</div>
                    )}
                  </button>
                  <div className="px-2 py-1.5 flex items-center justify-between gap-1">
                    <span className="text-[11px] font-semibold text-slate-200 truncate">{tpl.name}</span>
                    <button
                      type="button"
                      onClick={() => deleteUserTemplate(tpl.id)}
                      className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                      title="Excluir template"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// ==================== TAB 2: FOTOS, FORMAS & GRADES INTERATIVAS ====================
const SHAPES: Array<{ id: ImageShape; label: string }> = [
  { id: 'none', label: 'Padrão' },
  { id: 'phone-frame', label: 'Celular' },
  { id: 'blob', label: 'Orgânica' },
  { id: 'organic-leaf', label: 'Folha' },
  { id: 'scallop', label: 'Selo Flor' },
  { id: 'circle', label: 'Círculo' },
  { id: 'arch', label: 'Arco' },
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'star', label: 'Estrela' },
  { id: 'heart', label: 'Coração' },
  { id: 'wave', label: 'Onda' },
  { id: 'torn', label: 'Rasgada' },
];

const BG_GRADIENT_PRESETS: Array<{ name: string; c1: string; c2: string; angle: number; mode: BackgroundMode }> = [
  { name: 'Studio', c1: '#1E1B4B', c2: '#845EF7', angle: 140, mode: 'gradient' },
  { name: 'Sunset', c1: '#FB7185', c2: '#F59E0B', angle: 135, mode: 'gradient' },
  { name: 'Linho', c1: '#FAF5EE', c2: '#E5D3C0', angle: 160, mode: 'gradient' },
  { name: 'Noite', c1: '#070A13', c2: '#1E293B', angle: 180, mode: 'radial' },
  { name: 'Rosé', c1: '#4C1D95', c2: '#FF6B8B', angle: 130, mode: 'radial' },
  { name: 'Botânico', c1: '#142219', c2: '#4A7C59', angle: 145, mode: 'gradient' },
];

const BG_PATTERNS: Array<{ id: BackgroundPattern; label: string }> = [
  { id: 'none', label: 'Sem' },
  { id: 'grid', label: 'Grade' },
  { id: 'dots', label: 'Poá' },
  { id: 'stripes', label: 'Listras' },
  { id: 'checker', label: 'Xadrez' },
  { id: 'paper', label: 'Papel' },
  { id: 'mesh', label: 'Malha' },
  { id: 'noise-fine', label: 'Textura Fina' },
];

export const FotosGradesTab: React.FC = () => {
  const {
    currentStory,
    demoPhotos,
    selectedLayer,
    activeGridCellIdx,
    setActiveGridCellIdx,
    addImageLayer,
    addBeforeAfterLayer,
    addGridLayer,
    updateLayer,
    updateCurrentStory,
    setMagicCutoutLayerId,
    extractedPhotoPalette,
    extractPaletteFromAsset,
    updateBrand,
    playAnimations,
    commitHistory,
    showToast,
  } = useStudio();

  const bgCfg: StoryBackgroundConfig = {
    mode: currentStory.bgConfig?.mode || 'solid',
    color1: currentStory.bgConfig?.color1 || currentStory.bg || '#0E1322',
    color2: currentStory.bgConfig?.color2 || '#845EF7',
    angle: currentStory.bgConfig?.angle ?? 135,
    pattern: currentStory.bgConfig?.pattern || 'none',
    patternColor: currentStory.bgConfig?.patternColor || '#FFFFFF',
    patternOpacity: currentStory.bgConfig?.patternOpacity ?? 18,
    patternScale: currentStory.bgConfig?.patternScale ?? 100,
  };

  const setBgConfig = (patch: Partial<StoryBackgroundConfig>, commit = false) => {
    const next: StoryBackgroundConfig = { ...bgCfg, ...patch };
    updateCurrentStory((s) => ({ ...s, bg: next.color1, bgConfig: next }), commit);
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const assetId = await assetStore.registerFile(file);
      addImageLayer(assetId, file.name.replace(/\.[^.]+$/, '').slice(0, 20));
      extractPaletteFromAsset(assetId, false);
      showToast('Foto adicionada ao Story e paleta extraída!');
    } catch {
      // Storage persistence error already reported by assetStore listener
    } finally {
      e.target.value = '';
    }
  };

  const handleReplaceGridCellPhoto = async (e: React.ChangeEvent<HTMLInputElement>, cellIdx: number) => {
    const file = e.target.files?.[0];
    if (!file || !selectedLayer || selectedLayer.type !== 'grid') return;
    try {
      const assetId = await assetStore.registerFile(file);
      updateLayer(
        selectedLayer.id,
        (l) => {
          if (l.type !== 'grid') return l;
          const cells = l.cells.map((c, idx) =>
            idx === cellIdx ? { ...c, assetId, zoom: 1, offsetX: 0, offsetY: 0 } : c
          );
          return { ...l, cells };
        },
        true
      );
      showToast(`Foto da célula ${cellIdx + 1} atualizada!`);
    } catch {
      // Error already surfaced to saveStatus & toast
    } finally {
      e.target.value = '';
    }
  };

  const activeGrid = selectedLayer?.type === 'grid' ? selectedLayer : null;
  const activeCellIdx = activeGrid ? activeGridCellIdx ?? 0 : 0;
  const activeCell = activeGrid ? activeGrid.cells[activeCellIdx] : null;

  return (
    <div className="space-y-4 text-xs">
      {/* Upload Gallery + Direct Mobile Camera */}
      <div className="grid grid-cols-2 gap-2">
        <label className="p-3 rounded-xl accent-grad text-white font-bold flex flex-col items-center justify-center gap-1.5 cursor-pointer shadow-lg shadow-[#845EF7]/20 hover:opacity-95 transition">
          <Upload className="w-4 h-4" />
          <span>Galeria / Foto</span>
          <input type="file" accept="image/*" onChange={handleUploadPhoto} className="hidden" />
        </label>

        <label className="p-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 font-bold text-slate-100 flex flex-col items-center justify-center gap-1.5 cursor-pointer transition">
          <Camera className="w-4 h-4 text-[#FF6B8B]" />
          <span>Usar Câmera</span>
          <input type="file" accept="image/*" capture="environment" onChange={handleUploadPhoto} className="hidden" />
        </label>
      </div>



      {/* Moldura Comparativa Antes & Depois */}
      <div className="p-3 rounded-xl bg-[#090D18] border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-slate-100 flex items-center gap-1.5">
            <SplitSquareHorizontal className="w-3.5 h-3.5 text-[#FF6B8B]" />
            Comparativo Antes & Depois
          </span>
          <button
            type="button"
            onClick={() => addBeforeAfterLayer()}
            className="px-2.5 py-1 rounded-lg bg-[#845EF7] hover:bg-[#7048E8] text-white text-[10.5px] font-bold transition"
          >
            + Inserir
          </button>
        </div>

        {selectedLayer?.type === 'before-after' && (
          <div className="space-y-2.5 pt-2 border-t border-white/10">
            <div className="grid grid-cols-2 gap-1.5">
              <label className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[10.5px] font-semibold text-slate-200 flex items-center justify-center gap-1 cursor-pointer transition">
                <Upload className="w-3 h-3 text-sky-400" />
                Foto Antes
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const assetId = await assetStore.registerFile(file);
                      updateLayer(
                        selectedLayer.id,
                        (l) =>
                          l.type === 'before-after'
                            ? { ...l, beforeAssetId: assetId, beforeCropZoom: 1, beforeCropX: 0, beforeCropY: 0 }
                            : l,
                        true
                      );
                      showToast('Foto "Antes" atualizada · enquadramento centralizado!');
                    } catch {
                      // Error already surfaced to saveStatus & toast
                    } finally {
                      e.target.value = '';
                    }
                  }}
                />
              </label>
              <label className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[10.5px] font-semibold text-slate-200 flex items-center justify-center gap-1 cursor-pointer transition">
                <Upload className="w-3 h-3 text-emerald-400" />
                Foto Depois
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const assetId = await assetStore.registerFile(file);
                      updateLayer(
                        selectedLayer.id,
                        (l) =>
                          l.type === 'before-after'
                            ? { ...l, afterAssetId: assetId, afterCropZoom: 1, afterCropX: 0, afterCropY: 0 }
                            : l,
                        true
                      );
                      showToast('Foto "Depois" atualizada · enquadramento centralizado!');
                    } catch {
                      // Error already surfaced to saveStatus & toast
                    } finally {
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>

            <div>
              <div className="flex justify-between text-[10.5px] text-slate-400 mb-0.5">
                <span>Linha Divisória</span>
                <span className="font-mono text-white">{Math.round(selectedLayer.splitPercent)}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={90}
                value={selectedLayer.splitPercent}
                onChange={(e) =>
                  updateLayer(selectedLayer.id, (l) =>
                    l.type === 'before-after' ? { ...l, splitPercent: Number(e.target.value) } : l
                  )
                }
                onMouseUp={commitHistory}
                onTouchEnd={commitHistory}
                className="studio-slider"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {(['vertical', 'horizontal'] as const).map((orient) => (
                <button
                  key={orient}
                  type="button"
                  onClick={() =>
                    updateLayer(
                      selectedLayer.id,
                      (l) => (l.type === 'before-after' ? { ...l, orientation: orient } : l),
                      true
                    )
                  }
                  className={`py-1.5 rounded-lg text-[10.5px] font-semibold transition ${
                    selectedLayer.orientation === orient
                      ? 'bg-[#845EF7] text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {orient === 'vertical' ? 'Lado a Lado' : 'Topo / Base'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                value={selectedLayer.beforeLabel}
                onChange={(e) =>
                  updateLayer(selectedLayer.id, (l) =>
                    l.type === 'before-after' ? { ...l, beforeLabel: e.target.value } : l
                  )
                }
                onBlur={commitHistory}
                placeholder="ANTES"
                className="bg-[#131A2E] border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white outline-none"
              />
              <input
                type="text"
                value={selectedLayer.afterLabel}
                onChange={(e) =>
                  updateLayer(selectedLayer.id, (l) =>
                    l.type === 'before-after' ? { ...l, afterLabel: e.target.value } : l
                  )
                }
                onBlur={commitHistory}
                placeholder="DEPOIS"
                className="bg-[#131A2E] border border-white/10 rounded-lg px-2 py-1 text-[11px] text-white outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <label className="flex items-center gap-1.5 text-[10.5px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(selectedLayer.animateSweep)}
                  onChange={(e) =>
                    updateLayer(
                      selectedLayer.id,
                      (l) => (l.type === 'before-after' ? { ...l, animateSweep: e.target.checked } : l),
                      true
                    )
                  }
                  className="accent-[#845EF7]"
                />
                <span>Animar deslize no Vídeo</span>
              </label>
              <label className="flex items-center gap-1 text-[10px] text-slate-400">
                <span>Linha</span>
                <input
                  type="color"
                  value={selectedLayer.dividerColor || '#FFFFFF'}
                  onChange={(e) =>
                    updateLayer(selectedLayer.id, (l) =>
                      l.type === 'before-after' ? { ...l, dividerColor: e.target.value } : l
                    )
                  }
                  onBlur={commitHistory}
                  className="w-5 h-5 bg-transparent cursor-pointer"
                />
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Local Demo Photos (Zero CORS) */}
      <div>
        <span className="font-bold text-slate-300 block mb-2">Fotos Demo Locais (clique para inserir)</span>
        <div className="grid grid-cols-3 gap-2">
          {demoPhotos.map((p) => (
            <button
              key={p.assetId}
              type="button"
              onClick={() => {
                if (activeGrid && activeCell) {
                  updateLayer(
                    activeGrid.id,
                    (l) => {
                      if (l.type !== 'grid') return l;
                      const cells = l.cells.map((c, idx) =>
                        idx === activeCellIdx ? { ...c, assetId: p.assetId, zoom: 1, offsetX: 0, offsetY: 0 } : c
                      );
                      return { ...l, cells };
                    },
                    true
                  );
                  showToast(`"${p.name}" aplicada à célula ${activeCellIdx + 1}`);
                } else {
                  addImageLayer(p.assetId, p.name);
                  showToast(`Foto "${p.name}" inserida!`);
                }
              }}
              className="aspect-[9/12] rounded-xl overflow-hidden border border-white/15 hover:border-[#845EF7] relative group transition"
            >
              <img src={p.dataUrl} alt={p.name} className="w-full h-full object-cover" />
              <span className="absolute inset-x-0 bottom-0 bg-black/65 py-1 text-[10px] font-semibold text-white">
                {p.name}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Shape Masking */}
      <div className="border-t border-white/10 pt-3.5 space-y-2">
        <span className="font-bold text-slate-200 block">Recorte em Formas (Shape Masking)</span>
        <div className="grid grid-cols-4 gap-1.5">
          {SHAPES.map((sh) => {
            const isActive = selectedLayer?.type === 'image' && selectedLayer.shape === sh.id;
            return (
              <button
                key={sh.id}
                type="button"
                onClick={() => {
                  if (!selectedLayer || selectedLayer.type !== 'image') {
                    showToast('Selecione uma camada de foto no canvas primeiro.');
                    return;
                  }
                  updateLayer(
                    selectedLayer.id,
                    (l) => (l.type === 'image' ? { ...l, shape: sh.id } : l),
                    true
                  );
                  showToast(`Recorte "${sh.label}" aplicado!`);
                }}
                className={`py-2 rounded-lg text-[11px] font-semibold transition ${
                  isActive
                    ? 'bg-[#845EF7] text-white shadow'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {sh.label}
              </button>
            );
          })}
        </div>

        {/* Polaroid Caption Editor */}
        {selectedLayer?.type === 'image' && selectedLayer.shape === 'polaroid' && (
          <div className="pt-1">
            <label className="text-slate-400 block mb-1">Legenda da Polaroid</label>
            <input
              type="text"
              value={selectedLayer.caption || ''}
              onChange={(e) =>
                updateLayer(selectedLayer.id, (l) =>
                  l.type === 'image' ? { ...l, caption: e.target.value } : l
                )
              }
              onBlur={commitHistory}
              placeholder="Digite a legenda..."
              className="w-full bg-[#090D18] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
            />
          </div>
        )}

        {/* Selected Photo: Per-Photo Color Grading, Film Presets & Duotone */}
        {selectedLayer?.type === 'image' && <PhotoGradingCard layer={selectedLayer} />}

        {/* Selected Photo: Magic Cutout, Flip, Framing & Border */}
        {selectedLayer?.type === 'image' && (
          <div className="mt-2.5 p-3 rounded-xl bg-[#090D18] border border-white/10 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-200">Enquadramento, Borda & Recorte</span>
              <button
                type="button"
                onClick={() =>
                  updateLayer(
                    selectedLayer.id,
                    (l) =>
                      l.type === 'image'
                        ? { ...l, flipX: false, flipY: false, cropZoom: 1, cropX: 0, cropY: 0, borderWidth: 0 }
                        : l,
                    true
                  )
                }
                className="text-[10.5px] font-semibold text-slate-400 hover:text-white flex items-center gap-1"
                title="Resetar enquadramento e borda"
              >
                <RotateCcw className="w-3 h-3" /> Resetar
              </button>
            </div>

            {/* Magic Background Remover + Auto Palette Extractor */}
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => setMagicCutoutLayerId(selectedLayer.id)}
                className="w-full py-2 px-3 rounded-xl bg-[#845EF7]/20 hover:bg-[#845EF7]/35 border border-[#845EF7]/45 text-xs font-bold text-purple-100 flex items-center justify-center gap-1.5 transition"
              >
                <Wand2 className="w-3.5 h-3.5 text-[#FF6B8B]" />
                Remover Fundo Mágico (Criar Figurinha PNG)
              </button>
              <button
                type="button"
                onClick={() => extractPaletteFromAsset(selectedLayer.assetId, false)}
                className="w-full py-1.5 px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition"
              >
                <Palette className="w-3.5 h-3.5 text-amber-300" />
                Extrair Paleta de Cores desta Foto
              </button>
            </div>

            {extractedPhotoPalette && (
              <div className="p-2 rounded-lg bg-[#0B1020] border border-amber-400/30 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-amber-200">Paleta Extraída da Foto</span>
                  <button
                    type="button"
                    onClick={() => {
                      updateBrand({ colors: [...extractedPhotoPalette] as [string, string, string, string, string] });
                      showToast('Paleta aplicada ao Kit de Marca!');
                    }}
                    className="px-2 py-0.5 rounded bg-amber-500/25 hover:bg-amber-500/40 text-amber-100 text-[10px] font-bold transition"
                  >
                    Aplicar na Marca
                  </button>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {extractedPhotoPalette.map((hex, i) => (
                    <button
                      key={`${hex}_${i}`}
                      type="button"
                      onClick={() => setBgConfig({ color1: hex }, true)}
                      title={`Usar ${hex} como cor de fundo`}
                      className="h-6 rounded border border-white/20 hover:scale-105 transition"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Ken Burns Animated Zoom / Pan for Video */}
            <div className="space-y-1.5 border-t border-white/10 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
                  <Film className="w-3 h-3 text-[#FF6B8B]" />
                  Ken Burns (Zoom Animado no Vídeo)
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'none', label: 'Sem' },
                    { id: 'zoom-in', label: 'Zoom In' },
                    { id: 'zoom-out', label: 'Zoom Out' },
                    { id: 'pan-left', label: 'Pan Esq.' },
                    { id: 'pan-right', label: 'Pan Dir.' },
                    { id: 'zoom-pan', label: 'Cinema' },
                  ] as Array<{ id: KenBurnsPreset; label: string }>
                ).map((kb) => {
                  const active = (selectedLayer.kenBurns || 'none') === kb.id;
                  return (
                    <button
                      key={kb.id}
                      type="button"
                      onClick={() => {
                        updateLayer(
                          selectedLayer.id,
                          (l) => (l.type === 'image' ? { ...l, kenBurns: kb.id } : l),
                          true
                        );
                        if (kb.id !== 'none') {
                          window.setTimeout(() => playAnimations(), 30);
                        }
                      }}
                      className={`py-1 rounded-lg text-[10px] font-semibold transition ${
                        active ? 'bg-[#845EF7] text-white' : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {kb.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Flip H / V */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() =>
                  updateLayer(
                    selectedLayer.id,
                    (l) => (l.type === 'image' ? { ...l, flipX: !l.flipX } : l),
                    true
                  )
                }
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
                  selectedLayer.flipX
                    ? 'bg-[#845EF7] text-white'
                    : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                Espelhar H
              </button>
              <button
                type="button"
                onClick={() =>
                  updateLayer(
                    selectedLayer.id,
                    (l) => (l.type === 'image' ? { ...l, flipY: !l.flipY } : l),
                    true
                  )
                }
                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
                  selectedLayer.flipY
                    ? 'bg-[#845EF7] text-white'
                    : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                Espelhar V
              </button>
            </div>

            {/* Crop Zoom & Pan */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-200">Enquadramento na Moldura</span>
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(
                      selectedLayer.id,
                      (l) => (l.type === 'image' ? { ...l, cropZoom: 1, cropX: 0, cropY: 0 } : l),
                      true
                    )
                  }
                  className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10.5px] font-semibold text-slate-200 transition"
                >
                  Centralizar
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(
                      selectedLayer.id,
                      (l) => (l.type === 'image' ? { ...l, fitMode: 'cover', cropZoom: 1, cropX: 0, cropY: 0 } : l),
                      true
                    )
                  }
                  className={`py-1.5 rounded-lg text-[11px] font-bold transition ${
                    (selectedLayer.fitMode || 'cover') === 'cover'
                      ? 'bg-[#845EF7] text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Preencher
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(
                      selectedLayer.id,
                      (l) =>
                        l.type === 'image'
                          ? {
                              ...l,
                              fitMode: 'contain',
                              letterboxMode: l.letterboxMode || 'blur',
                              cropZoom: 1,
                              cropX: 0,
                              cropY: 0,
                            }
                          : l,
                      true
                    )
                  }
                  className={`py-1.5 rounded-lg text-[11px] font-bold transition ${
                    selectedLayer.fitMode === 'contain'
                      ? 'bg-[#845EF7] text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Foto inteira
                </button>
              </div>
              {selectedLayer.fitMode === 'contain' && (
                <div className="flex items-center justify-between gap-1.5 pt-0.5">
                  <div className="grid grid-cols-2 gap-1 flex-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateLayer(
                          selectedLayer.id,
                          (l) => (l.type === 'image' ? { ...l, letterboxMode: 'blur' } : l),
                          true
                        )
                      }
                      className={`py-1 rounded-lg text-[10.5px] font-semibold transition ${
                        (selectedLayer.letterboxMode || 'blur') === 'blur'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Desfocado
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateLayer(
                          selectedLayer.id,
                          (l) => (l.type === 'image' ? { ...l, letterboxMode: 'solid' } : l),
                          true
                        )
                      }
                      className={`py-1 rounded-lg text-[10.5px] font-semibold transition ${
                        selectedLayer.letterboxMode === 'solid'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Cor sólida
                    </button>
                  </div>
                  {selectedLayer.letterboxMode === 'solid' && (
                    <input
                      type="color"
                      value={selectedLayer.letterboxColor || '#0F172A'}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, (l) =>
                          l.type === 'image' ? { ...l, letterboxColor: e.target.value } : l
                        )
                      }
                      onBlur={commitHistory}
                      className="w-7 h-7 rounded bg-transparent border border-white/20 cursor-pointer shrink-0"
                    />
                  )}
                </div>
              )}
              <div>
                <div className="flex justify-between text-slate-400 mb-0.5 text-[11px]">
                  <span>Zoom na Moldura</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {Math.round((selectedLayer.cropZoom ?? 1) * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={selectedLayer.cropZoom ?? 1}
                  onChange={(e) =>
                    updateLayer(selectedLayer.id, (l) =>
                      l.type === 'image' ? { ...l, cropZoom: Number(e.target.value) } : l
                    )
                  }
                  onMouseUp={commitHistory}
                  onTouchEnd={commitHistory}
                  className="studio-slider"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="flex justify-between text-slate-400 mb-0.5 text-[10.5px]">
                    <span>Deslocar X</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {Math.round((selectedLayer.cropX ?? 0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={selectedLayer.cropX ?? 0}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, (l) =>
                        l.type === 'image' ? { ...l, cropX: Number(e.target.value) } : l
                      )
                    }
                    onMouseUp={commitHistory}
                    onTouchEnd={commitHistory}
                    className="studio-slider"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-400 mb-0.5 text-[10.5px]">
                    <span>Deslocar Y</span>
                    <span className="font-mono tabular-nums text-slate-200">
                      {Math.round((selectedLayer.cropY ?? 0) * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={selectedLayer.cropY ?? 0}
                    onChange={(e) =>
                      updateLayer(selectedLayer.id, (l) =>
                        l.type === 'image' ? { ...l, cropY: Number(e.target.value) } : l
                      )
                    }
                    onMouseUp={commitHistory}
                    onTouchEnd={commitHistory}
                    className="studio-slider"
                  />
                </div>
              </div>
            </div>

            {/* Border Thickness & Color */}
            <div className="space-y-2 border-t border-white/10 pt-2.5">
              <div>
                <div className="flex justify-between text-slate-400 mb-0.5 text-[11px]">
                  <span>Borda da Foto</span>
                  <span className="font-mono tabular-nums text-slate-200">
                    {selectedLayer.borderWidth ?? 0}px
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={28}
                  step={1}
                  value={selectedLayer.borderWidth ?? 0}
                  onChange={(e) =>
                    updateLayer(selectedLayer.id, (l) =>
                      l.type === 'image'
                        ? {
                            ...l,
                            borderWidth: Number(e.target.value),
                            borderColor: l.borderColor || '#FFFFFF',
                          }
                        : l
                    )
                  }
                  onMouseUp={commitHistory}
                  onTouchEnd={commitHistory}
                  className="studio-slider"
                />
              </div>

              {(selectedLayer.borderWidth ?? 0) > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400">Cor da Borda</span>
                    <input
                      type="color"
                      value={selectedLayer.borderColor || '#FFFFFF'}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, (l) =>
                          l.type === 'image' ? { ...l, borderColor: e.target.value } : l
                        )
                      }
                      onBlur={commitHistory}
                      className="w-7 h-7 rounded-lg bg-transparent border border-white/20 cursor-pointer"
                    />
                  </div>
                  <BrandSwatches
                    activeColor={selectedLayer.borderColor || '#FFFFFF'}
                    onPick={(hex) =>
                      updateLayer(
                        selectedLayer.id,
                        (l) => (l.type === 'image' ? { ...l, borderColor: hex } : l),
                        true
                      )
                    }
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Interactive Photo Grids */}
      <div className="border-t border-white/10 pt-3.5 space-y-2.5">
        <span className="font-bold text-slate-200 block">Grades Interativas (2, 3 e 4 Fotos)</span>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: '2-split-v', label: '2 Fotos Empilhadas' },
              { id: '2-split-h', label: '2 Fotos Lado a Lado' },
              { id: '3-editorial', label: '3 Fotos Editorial' },
              { id: '4-quad', label: '4 Fotos 2×2' },
            ] as Array<{ id: GridPreset; label: string }>
          ).map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => addGridLayer(g.id)}
              className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-white/10 font-semibold text-slate-100 flex items-center gap-2 transition"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#845EF7] shrink-0" />
              <span className="truncate">{g.label}</span>
            </button>
          ))}
        </div>

        {/* Active Grid Inspector */}
        {activeGrid && activeCell && (
          <div className="p-3 rounded-xl bg-[#090D18] border border-[#FF6B8B]/40 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-white">Editar Grade Selecionada</span>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-mono text-[#FF6B8B]">Célula {activeCellIdx + 1}</span>
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(
                      activeGrid.id,
                      (l) =>
                        l.type === 'grid'
                          ? {
                              ...l,
                              cells: l.cells.map((c, idx) =>
                                idx === activeCellIdx ? { ...c, zoom: 1, offsetX: 0, offsetY: 0 } : c
                              ),
                            }
                          : l,
                      true
                    )
                  }
                  className="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10.5px] font-semibold text-slate-200 transition"
                >
                  Centralizar
                </button>
              </div>
            </div>

            {/* Cell selector buttons */}
            <div className="grid grid-cols-4 gap-1.5">
              {activeGrid.cells.map((c, idx) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveGridCellIdx(idx)}
                  className={`py-1.5 rounded-lg text-[11px] font-bold transition ${
                    activeCellIdx === idx
                      ? 'bg-[#FF6B8B] text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  Foto {idx + 1}
                </button>
              ))}
            </div>

            <label className="w-full py-2 px-3 rounded-xl bg-[#845EF7] hover:bg-[#7048E8] text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer transition">
              <Upload className="w-3.5 h-3.5" />
              Trocar Foto da Célula {activeCellIdx + 1}
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleReplaceGridCellPhoto(e, activeCellIdx)}
                className="hidden"
              />
            </label>

            {/* Cell Zoom & Pan */}
            <div className="space-y-2">
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Zoom na Célula {activeCellIdx + 1}</span>
                  <span className="font-mono tabular-nums text-white">{Math.round(activeCell.zoom * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.05}
                  value={activeCell.zoom}
                  onChange={(e) => {
                    const z = Number(e.target.value);
                    updateLayer(activeGrid.id, (l) => {
                      if (l.type !== 'grid') return l;
                      return {
                        ...l,
                        cells: l.cells.map((c, idx) => (idx === activeCellIdx ? { ...c, zoom: z } : c)),
                      };
                    });
                  }}
                  onMouseUp={commitHistory}
                  onTouchEnd={commitHistory}
                  className="studio-slider"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>Mover X</span>
                    <span className="font-mono tabular-nums text-white">{Math.round(activeCell.offsetX * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={activeCell.offsetX}
                    onChange={(e) => {
                      const ox = Number(e.target.value);
                      updateLayer(activeGrid.id, (l) => {
                        if (l.type !== 'grid') return l;
                        return {
                          ...l,
                          cells: l.cells.map((c, idx) => (idx === activeCellIdx ? { ...c, offsetX: ox } : c)),
                        };
                      });
                    }}
                    onMouseUp={commitHistory}
                    className="studio-slider"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>Mover Y</span>
                    <span className="font-mono tabular-nums text-white">{Math.round(activeCell.offsetY * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={-1}
                    max={1}
                    step={0.05}
                    value={activeCell.offsetY}
                    onChange={(e) => {
                      const oy = Number(e.target.value);
                      updateLayer(activeGrid.id, (l) => {
                        if (l.type !== 'grid') return l;
                        return {
                          ...l,
                          cells: l.cells.map((c, idx) => (idx === activeCellIdx ? { ...c, offsetY: oy } : c)),
                        };
                      });
                    }}
                    onMouseUp={commitHistory}
                    className="studio-slider"
                  />
                </div>
              </div>

              {/* Gap & Border Radius */}
              <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-white/10">
                <div>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>Espaçamento</span>
                    <span className="font-mono tabular-nums text-white">{activeGrid.gap}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={activeGrid.gap}
                    onChange={(e) =>
                      updateLayer(activeGrid.id, (l) => (l.type === 'grid' ? { ...l, gap: Number(e.target.value) } : l))
                    }
                    onMouseUp={commitHistory}
                    className="studio-slider"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>Bordas</span>
                    <span className="font-mono tabular-nums text-white">{activeGrid.radius}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={80}
                    value={activeGrid.radius}
                    onChange={(e) =>
                      updateLayer(activeGrid.id, (l) =>
                        l.type === 'grid' ? { ...l, radius: Number(e.target.value) } : l
                      )
                    }
                    onMouseUp={commitHistory}
                    className="studio-slider"
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Editable Story Background: Solid / Gradient / Radial + Procedural Patterns & Paper Texture */}
      <div className="border-t border-white/10 pt-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-slate-200">Fundo do Story (Gradientes & Padrões)</span>
          <span className="text-[10px] text-slate-400">1080×1920</span>
        </div>

        {/* Mode Switch */}
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0B1020] border border-white/10">
          {(
            [
              { id: 'solid', label: 'Sólido' },
              { id: 'gradient', label: 'Gradiente' },
              { id: 'radial', label: 'Radial' },
            ] as Array<{ id: BackgroundMode; label: string }>
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setBgConfig({ mode: m.id }, true)}
              className={`py-1.5 rounded-lg text-[10.5px] font-bold transition ${
                bgCfg.mode === m.id ? 'bg-[#845EF7] text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Curated Gradient Swatches */}
        <div className="grid grid-cols-6 gap-1.5">
          {BG_GRADIENT_PRESETS.map((gp) => (
            <button
              key={gp.name}
              type="button"
              title={`Aplicar fundo ${gp.name}`}
              onClick={() =>
                setBgConfig({ mode: gp.mode, color1: gp.c1, color2: gp.c2, angle: gp.angle }, true)
              }
              className="h-8 rounded-lg border border-white/20 hover:scale-105 transition relative overflow-hidden"
              style={{
                background:
                  gp.mode === 'radial'
                    ? `radial-gradient(circle at 50% 35%, ${gp.c2}, ${gp.c1})`
                    : `linear-gradient(${gp.angle}deg, ${gp.c1}, ${gp.c2})`,
              }}
            />
          ))}
        </div>

        {/* Color Pickers + Swap */}
        <div className="flex items-center gap-2">
          <label className="flex-1 flex items-center justify-between bg-[#0B1020] border border-white/10 rounded-lg px-2 py-1.5">
            <span className="text-[11px] text-slate-300">Cor 1</span>
            <input
              type="color"
              value={bgCfg.color1}
              onChange={(e) => setBgConfig({ color1: e.target.value })}
              onBlur={commitHistory}
              className="w-6 h-6 bg-transparent cursor-pointer"
            />
          </label>
          {bgCfg.mode !== 'solid' && (
            <>
              <label className="flex-1 flex items-center justify-between bg-[#0B1020] border border-white/10 rounded-lg px-2 py-1.5">
                <span className="text-[11px] text-slate-300">Cor 2</span>
                <input
                  type="color"
                  value={bgCfg.color2}
                  onChange={(e) => setBgConfig({ color2: e.target.value })}
                  onBlur={commitHistory}
                  className="w-6 h-6 bg-transparent cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={() => setBgConfig({ color1: bgCfg.color2, color2: bgCfg.color1 }, true)}
                title="Inverter cores do gradiente"
                className="px-2 py-2 rounded-lg bg-[#0B1020] border border-white/10 text-slate-300 hover:text-white text-[10.5px] font-bold"
              >
                ⇄
              </button>
            </>
          )}
        </div>

        <BrandSwatches
          activeColor={bgCfg.color1}
          onPick={(hex) => setBgConfig({ color1: hex }, true)}
        />

        {bgCfg.mode !== 'solid' && (
          <div>
            <div className="flex justify-between text-slate-400 mb-1">
              <span>{bgCfg.mode === 'radial' ? 'Posição do Foco' : 'Ângulo do Gradiente'}</span>
              <span className="font-mono tabular-nums text-white">{bgCfg.angle}°</span>
            </div>
            <input
              type="range"
              min={0}
              max={360}
              value={bgCfg.angle}
              onChange={(e) => setBgConfig({ angle: Number(e.target.value) })}
              onMouseUp={commitHistory}
              onTouchEnd={commitHistory}
              className="studio-slider"
            />
          </div>
        )}

        {/* Pattern / Texture Selector */}
        <div className="space-y-2 pt-1">
          <span className="text-slate-300 font-semibold block">Textura / Padrão de Fundo</span>
          <div className="grid grid-cols-3 gap-1">
            {BG_PATTERNS.map((pt) => (
              <button
                key={pt.id}
                type="button"
                onClick={() => setBgConfig({ pattern: pt.id }, true)}
                className={`py-1.5 rounded-lg text-[10.5px] font-semibold transition ${
                  bgCfg.pattern === pt.id
                    ? 'bg-[#845EF7] text-white'
                    : 'bg-[#0B1020] border border-white/10 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {pt.label}
              </button>
            ))}
          </div>

          {bgCfg.pattern !== 'none' && (
            <div className="space-y-2 p-2.5 rounded-xl bg-[#0B1020] border border-white/10">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Cor do Padrão</span>
                <div className="flex items-center gap-1.5">
                  {['#FFFFFF', '#0F172A', '#F59E0B', '#845EF7'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBgConfig({ patternColor: c }, true)}
                      className={`w-4 h-4 rounded-full border ${
                        (bgCfg.patternColor || '#FFFFFF').toLowerCase() === c.toLowerCase()
                          ? 'border-[#845EF7] ring-1 ring-[#845EF7]'
                          : 'border-white/30'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <input
                    type="color"
                    value={bgCfg.patternColor || '#FFFFFF'}
                    onChange={(e) => setBgConfig({ patternColor: e.target.value })}
                    onBlur={commitHistory}
                    className="w-5 h-5 bg-transparent cursor-pointer"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>Opacidade</span>
                    <span className="font-mono tabular-nums text-white">{bgCfg.patternOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={bgCfg.patternOpacity}
                    onChange={(e) => setBgConfig({ patternOpacity: Number(e.target.value) })}
                    onMouseUp={commitHistory}
                    onTouchEnd={commitHistory}
                    className="studio-slider"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>Escala</span>
                    <span className="font-mono tabular-nums text-white">{bgCfg.patternScale}%</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={200}
                    value={bgCfg.patternScale}
                    onChange={(e) => setBgConfig({ patternScale: Number(e.target.value) })}
                    onMouseUp={commitHistory}
                    onTouchEnd={commitHistory}
                    className="studio-slider"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ==================== TAB 3: FILTROS PRO, GOBOS & GRANULADO 60FPS ====================
const FILTER_CATEGORIES: Array<'Todos' | FilterCategory> = [
  'Todos',
  'Academia',
  'Aesthetic',
  'Quentes',
  'Filme',
  'Editorial',
  'P&B',
];

const GOBO_OPTIONS: Array<{ id: GoboType; label: string }> = [
  { id: 'none', label: 'Sem' },
  { id: 'persiana', label: 'Persiana' },
  { id: 'veneziana', label: 'Veneziana' },
  { id: 'palmeira', label: 'Palmeira' },
  { id: 'folhas', label: 'Folhas' },
  { id: 'monstera', label: 'Monstera' },
  { id: 'eucalipto', label: 'Eucalipto' },
  { id: 'janela', label: 'Janela' },
  { id: 'arco', label: 'Arco Solar' },
  { id: 'grades', label: 'Grade Loft' },
  { id: 'diagonal', label: 'Raio Solar' },
  { id: 'prisma', label: 'Prisma' },
  { id: 'cortina', label: 'Cortina' },
  { id: 'spotlight', label: 'Spotlight' },
];

const GOBO_TONES: Array<{ color: string; label: string }> = [
  { color: '#000000', label: 'Preto' },
  { color: '#3B2314', label: 'Café' },
  { color: '#0F172A', label: 'Noite' },
  { color: '#4A1D1F', label: 'Vinho' },
  { color: '#1B3A24', label: 'Botânico' },
];

const GOBO_BLENDS: Array<{ id: GoboBlendMode; label: string }> = [
  { id: 'multiply', label: 'Multiply' },
  { id: 'source-over', label: 'Normal' },
  { id: 'soft-light', label: 'Soft Light' },
  { id: 'overlay', label: 'Overlay' },
];

const GRAIN_STYLES: Array<{ id: GrainStyle; label: string }> = [
  { id: 'mono', label: 'Mono 35mm' },
  { id: 'color', label: 'Colorido' },
  { id: 'soft', label: 'Fino Suave' },
];

const LIGHT_LEAK_STYLES: Array<{ id: LightLeakStyle; label: string; dot: string }> = [
  { id: 'warm', label: 'Quente', dot: '#FB923C' },
  { id: 'prism', label: 'Prisma', dot: '#38BDF8' },
  { id: 'rose', label: 'Rosé', dot: '#FF6B8B' },
  { id: 'vintage', label: 'Vintage', dot: '#EA580C' },
];

type FiltrosSubTab = 'presets' | 'ajustes' | 'gobo' | 'filme';

export const FiltrosTab: React.FC = () => {
  const {
    stories,
    currentStory,
    updateCurrentStory,
    commitHistory,
    showToast,
    bypassFilters,
    setBypassFilters,
    copiedStoryStyle,
    copyStoryStyle,
    pasteStoryStyle,
    applyStoryStyleToAll,
  } = useStudio();
  const [subTab, setSubTab] = useState<FiltrosSubTab>('presets');
  const [filterCat, setFilterCat] = useState<'Todos' | FilterCategory>('Todos');

  const f = currentStory.filter;
  const gobo = currentStory.gobo;
  const fx = currentStory.effects;

  // Ensure bypass preview never stays stuck if user switches tabs or unmounts
  useEffect(() => {
    return () => setBypassFilters(false);
  }, [setBypassFilters]);

  const visiblePresets =
    filterCat === 'Todos'
      ? FILTER_PRESETS
      : FILTER_PRESETS.filter((p) => p.id === 'original' || p.category === filterCat);

  const hasFineMods =
    f.brightness !== 100 ||
    f.contrast !== 100 ||
    f.saturation !== 100 ||
    f.temperature !== 0 ||
    (f.tintShift ?? 0) !== 0 ||
    (f.fade ?? 0) > 0 ||
    (f.clarity ?? 0) > 0 ||
    (f.splitTone ?? 0) !== 0 ||
    f.vignette > 0 ||
    f.scrimTop > 0 ||
    f.scrimBottom > 0;

  const hasGoboActive = gobo.type !== 'none' && gobo.opacity > 0;
  const hasFilmActive =
    (fx.grain && fx.grainAmount > 0) ||
    (fx.lightLeak && fx.lightLeakAmount > 0) ||
    (fx.softBloom && fx.softBloomAmount > 0) ||
    (Boolean(fx.filmDust) && (fx.filmDustAmount ?? 50) > 0) ||
    Boolean(currentStory.frame && currentStory.frame !== 'none');

  const setFilter = (patch: Partial<typeof f>, commit = false) => {
    updateCurrentStory((s) => ({ ...s, filter: { ...s.filter, ...patch } }), commit);
  };

  const setGobo = (patch: Partial<typeof gobo>, commit = false) => {
    updateCurrentStory((s) => ({ ...s, gobo: { ...s.gobo, ...patch } }), commit);
  };

  const setFx = (patch: Partial<typeof fx>, commit = false) => {
    updateCurrentStory((s) => ({ ...s, effects: { ...s.effects, ...patch } }), commit);
  };

  const resetFineOnly = () => {
    setFilter(
      {
        brightness: 100,
        contrast: 100,
        saturation: 100,
        temperature: 0,
        tintShift: 0,
        fade: 0,
        clarity: 0,
        splitTone: 0,
        vignette: 0,
        scrimTop: 0,
        scrimBottom: 0,
      },
      true
    );
    showToast('Ajustes finos zerados');
  };

  const resetAll = () => {
    updateCurrentStory(
      (s) => ({
        ...s,
        frame: 'none',
        filter: {
          preset: 'original',
          intensity: 100,
          brightness: 100,
          contrast: 100,
          saturation: 100,
          temperature: 0,
          tintShift: 0,
          fade: 0,
          clarity: 0,
          splitTone: 0,
          vignette: 0,
          scrimTop: 0,
          scrimBottom: 0,
        },
        gobo: {
          type: 'none',
          opacity: 45,
          blur: 18,
          rotation: -14,
          color: '#000000',
          scale: 100,
          offsetX: 0,
          offsetY: 0,
          blend: 'multiply',
        },
        effects: {
          grain: false,
          grainAmount: 45,
          grainSize: 1.25,
          grainType: 'mono',
          lightLeak: false,
          lightLeakAmount: 65,
          lightLeakStyle: 'warm',
          softBloom: false,
          softBloomAmount: 50,
          filmDust: false,
          filmDustAmount: 45,
        },
      }),
      true
    );
    showToast('Filtros, sombras e efeitos resetados');
  };

  const applyQuickRecipe = (recipe: 'analog35' | 'sunsetGobo' | 'cleanEditorial' | 'cinemaNight') => {
    if (recipe === 'analog35') {
      updateCurrentStory(
        (s) => ({
          ...s,
          filter: { ...s.filter, preset: 'kodak-gold', intensity: 88, fade: 22, temperature: 12, vignette: 18 },
          gobo: { ...s.gobo, type: 'persiana', opacity: 32, blur: 22, rotation: -18, scale: 105, blend: 'multiply', color: '#3B2314' },
          effects: { ...s.effects, grain: true, grainAmount: 55, grainSize: 1.4, grainType: 'color', filmDust: true, filmDustAmount: 38, lightLeak: true, lightLeakAmount: 42, lightLeakStyle: 'warm' },
        }),
        true
      );
      showToast('Look "Analógico 35mm" aplicado!');
    } else if (recipe === 'sunsetGobo') {
      updateCurrentStory(
        (s) => ({
          ...s,
          filter: { ...s.filter, preset: 'golden', intensity: 82, temperature: 24, fade: 10, splitTone: 25 },
          gobo: { ...s.gobo, type: 'palmeira', opacity: 44, blur: 18, rotation: -12, scale: 112, blend: 'multiply', color: '#3B2314' },
          effects: { ...s.effects, grain: true, grainAmount: 28, grainSize: 1.1, grainType: 'soft', softBloom: true, softBloomAmount: 38, lightLeak: false },
        }),
        true
      );
      showToast('Look "Luz de Tarde" aplicado!');
    } else if (recipe === 'cleanEditorial') {
      updateCurrentStory(
        (s) => ({
          ...s,
          filter: { ...s.filter, preset: 'studio-clean', intensity: 90, clarity: 24, fade: 8, temperature: 4, vignette: 8 },
          gobo: { ...s.gobo, type: 'arco', opacity: 26, blur: 26, rotation: 0, scale: 108, blend: 'soft-light', color: '#0F172A' },
          effects: { ...s.effects, grain: true, grainAmount: 20, grainSize: 1.0, grainType: 'soft', softBloom: false, lightLeak: false, filmDust: false },
        }),
        true
      );
      showToast('Look "Editorial Clean" aplicado!');
    } else {
      updateCurrentStory(
        (s) => ({
          ...s,
          filter: { ...s.filter, preset: 'cinestill', intensity: 92, clarity: 28, splitTone: -26, vignette: 32, fade: 14 },
          gobo: { ...s.gobo, type: 'veneziana', opacity: 40, blur: 14, rotation: -24, scale: 100, blend: 'multiply', color: '#0F172A' },
          effects: { ...s.effects, grain: true, grainAmount: 50, grainSize: 1.35, grainType: 'mono', lightLeak: true, lightLeakAmount: 36, lightLeakStyle: 'prism', softBloom: true, softBloomAmount: 28 },
        }),
        true
      );
      showToast('Look "Noite Cinema" aplicado!');
    }
  };

  return (
    <div className="space-y-3.5 text-xs">
      {/* Header + Before/After Hold Comparison + Reset */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-slate-200">{FILTER_PRESETS.length} Filtros Pro</span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => setBypassFilters(true)}
            onPointerUp={() => setBypassFilters(false)}
            onPointerLeave={() => setBypassFilters(false)}
            onPointerCancel={() => setBypassFilters(false)}
            title="Segure para comparar com o original sem filtros"
            className={`px-2 py-1 rounded-lg border text-[10.5px] font-semibold flex items-center gap-1 select-none transition ${
              bypassFilters
                ? 'bg-[#845EF7] border-[#845EF7] text-white'
                : 'bg-[#0B1020] border-white/10 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Eye className="w-3 h-3" />
            {bypassFilters ? 'Original' : 'Segurar: Antes'}
          </button>
          <button
            type="button"
            onClick={resetAll}
            className="text-[11px] font-semibold text-[#FF6B8B] hover:underline flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" /> Resetar
          </button>
        </div>
      </div>

      {/* Copy / Paste Story Look (Filters, Gobo, Effects, Background) */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={copyStoryStyle}
          className="py-1.5 px-2 rounded-xl bg-[#0B1020] hover:bg-slate-800 border border-white/10 text-[10.5px] font-semibold text-slate-200 flex items-center justify-center gap-1 transition"
          title="Copiar filtros, sombras gobo, efeitos e fundo deste Story"
        >
          <ClipboardCopy className="w-3 h-3 text-[#845EF7]" />
          Copiar Look
        </button>
        <button
          type="button"
          disabled={!copiedStoryStyle}
          onClick={pasteStoryStyle}
          className={`py-1.5 px-2 rounded-xl border text-[10.5px] font-semibold flex items-center justify-center gap-1 transition ${
            copiedStoryStyle
              ? 'bg-[#845EF7]/20 hover:bg-[#845EF7]/35 border-[#845EF7]/45 text-purple-100'
              : 'bg-[#090D18] border-white/5 text-slate-500 cursor-not-allowed'
          }`}
          title="Colar look copiado neste Story"
        >
          <ClipboardPaste className="w-3 h-3" />
          Colar Look
        </button>
        <button
          type="button"
          disabled={stories.length < 2}
          onClick={applyStoryStyleToAll}
          className={`py-1.5 px-2 rounded-xl border text-[10.5px] font-semibold flex items-center justify-center gap-1 transition ${
            stories.length >= 2
              ? 'bg-[#FF6B8B]/15 hover:bg-[#FF6B8B]/30 border-[#FF6B8B]/35 text-pink-100'
              : 'bg-[#090D18] border-white/5 text-slate-500 cursor-not-allowed'
          }`}
          title="Aplicar filtros, gobo e fundo deste Story em todos os slides"
        >
          <CopyCheck className="w-3 h-3" />
          Em Todos
        </button>
      </div>

      {/* Segmented Sub-Tabs for Clean Pro Workflow */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[#0B1020] border border-white/10">
        {(
          [
            { id: 'presets', label: 'Presets', icon: <Wand2 className="w-3 h-3" />, activeDot: f.preset !== 'original' },
            { id: 'ajustes', label: 'Cor', icon: <Sliders className="w-3 h-3" />, activeDot: hasFineMods },
            { id: 'gobo', label: 'Gobo', icon: <Sun className="w-3 h-3" />, activeDot: hasGoboActive },
            { id: 'filme', label: 'Filme', icon: <Film className="w-3 h-3" />, activeDot: hasFilmActive },
          ] as Array<{ id: FiltrosSubTab; label: string; icon: React.ReactNode; activeDot: boolean }>
        ).map((tab) => {
          const isCurrent = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`relative py-1.5 px-1.5 rounded-lg text-[10.5px] font-bold flex items-center justify-center gap-1 transition whitespace-nowrap ${
                isCurrent ? 'bg-[#845EF7] text-white shadow' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.activeDot && !isCurrent && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B8B] shrink-0" />
              )}
            </button>
          );
        })}
      </div>

      {/* ==================== SUB-TAB 1: PRESETS PRO (32) ==================== */}
      {subTab === 'presets' && (
        <div className="space-y-3.5">
          {/* Real 0-100% Preset Intensity */}
          <div>
            <div className="flex justify-between text-slate-400 mb-1">
              <span>Intensidade Real do Preset</span>
              <span className="font-mono tabular-nums text-white">{f.intensity}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={f.intensity}
              onChange={(e) => setFilter({ intensity: Number(e.target.value) })}
              onMouseUp={commitHistory}
              onTouchEnd={commitHistory}
              className="studio-slider"
            />
          </div>

          {/* Filter Category Tabs */}
          <div className="flex flex-wrap gap-1">
            {FILTER_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCat(cat)}
                className={`px-2 py-1 rounded-lg text-[10.5px] font-semibold transition whitespace-nowrap ${
                  filterCat === cat
                    ? 'bg-[#845EF7] text-white'
                    : 'bg-[#0B1020] text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Presets Grid */}
          <div className="grid grid-cols-2 gap-1.5">
            {visiblePresets.map((p) => {
              const active = f.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setFilter({ preset: p.id }, true)}
                  className={`p-2 rounded-xl border text-left flex items-center gap-2 font-semibold transition ${
                    active
                      ? 'bg-[#845EF7]/25 border-[#845EF7] text-white'
                      : 'bg-[#0B1020] border-white/10 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-md shrink-0 border border-white/20"
                    style={{ backgroundColor: p.dot }}
                  />
                  <span className="truncate">{p.name}</span>
                </button>
              );
            })}
          </div>

          {(() => {
            const activeDef = FILTER_PRESETS.find((p) => p.id === f.preset);
            if (!activeDef || activeDef.id === 'original') return null;
            return (
              <div className="p-2.5 rounded-xl bg-[#090D18] border border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block text-[11px] font-bold text-white truncate">
                    {activeDef.name} · {f.intensity}%
                  </span>
                  {activeDef.description && (
                    <span className="block text-[10.5px] text-slate-400 leading-snug mt-0.5">
                      {activeDef.description}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setFilter({ preset: 'original', intensity: 100 }, true)}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 shrink-0 transition"
                >
                  Remover
                </button>
              </div>
            );
          })()}

          {/* One-Click Pro Recipes (Preset + Gobo + Grain Combo) */}
          <div className="border-t border-white/10 pt-3 space-y-2">
            <span className="font-bold text-slate-200 block">Combos Pro (Filtro + Gobo + Filme)</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => applyQuickRecipe('analog35')}
                className="p-2 rounded-xl bg-[#0B1020] border border-white/10 hover:border-amber-400/50 text-left transition"
              >
                <span className="block font-bold text-amber-300 text-[11px]">Analógico 35mm</span>
                <span className="block text-[10px] text-slate-400 truncate">Kodak Gold · Persiana · Grão</span>
              </button>
              <button
                type="button"
                onClick={() => applyQuickRecipe('sunsetGobo')}
                className="p-2 rounded-xl bg-[#0B1020] border border-white/10 hover:border-orange-400/50 text-left transition"
              >
                <span className="block font-bold text-orange-300 text-[11px]">Luz de Tarde</span>
                <span className="block text-[10px] text-slate-400 truncate">Golden · Palmeira · Bloom</span>
              </button>
              <button
                type="button"
                onClick={() => applyQuickRecipe('cleanEditorial')}
                className="p-2 rounded-xl bg-[#0B1020] border border-white/10 hover:border-slate-300/50 text-left transition"
              >
                <span className="block font-bold text-slate-100 text-[11px]">Editorial Clean</span>
                <span className="block text-[10px] text-slate-400 truncate">Studio Pro · Arco · Fino</span>
              </button>
              <button
                type="button"
                onClick={() => applyQuickRecipe('cinemaNight')}
                className="p-2 rounded-xl bg-[#0B1020] border border-white/10 hover:border-cyan-400/50 text-left transition"
              >
                <span className="block font-bold text-cyan-300 text-[11px]">Noite Cinema</span>
                <span className="block text-[10px] text-slate-400 truncate">CineStill · Veneziana · Prisma</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB 2: AJUSTES FINOS PRO & SCRIMS ==================== */}
      {subTab === 'ajustes' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-200">Color Grading & Leitura</span>
            {hasFineMods && (
              <button
                type="button"
                onClick={resetFineOnly}
                className="text-[10.5px] font-semibold text-slate-400 hover:text-white"
              >
                Zerar cor
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {(
              [
                { key: 'brightness', label: 'Brilho', min: 50, max: 150, def: 100, suf: '%' },
                { key: 'contrast', label: 'Contraste', min: 50, max: 150, def: 100, suf: '%' },
                { key: 'saturation', label: 'Saturação', min: 0, max: 200, def: 100, suf: '%' },
                { key: 'clarity', label: 'Claridade (Presença)', min: 0, max: 100, def: 0, suf: '%' },
                { key: 'temperature', label: 'Temperatura (Frio / Quente)', min: -100, max: 100, def: 0, suf: '' },
                { key: 'tintShift', label: 'Matiz (Verde / Magenta)', min: -100, max: 100, def: 0, suf: '' },
                { key: 'fade', label: 'Matte Fade (Pretos Lavados)', min: 0, max: 100, def: 0, suf: '%' },
                { key: 'splitTone', label: 'Split-Tone (Ciano / Âmbar)', min: -100, max: 100, def: 0, suf: '' },
              ] as const
            ).map((sl) => {
              const val = f[sl.key] ?? sl.def;
              return (
                <div key={sl.key}>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>{sl.label}</span>
                    <button
                      type="button"
                      title="Clique para resetar este controle"
                      onClick={() => setFilter({ [sl.key]: sl.def }, true)}
                      className={`font-mono tabular-nums transition ${
                        val !== sl.def ? 'text-[#A78BFA] hover:text-white' : 'text-slate-400'
                      }`}
                    >
                      {val > 0 && sl.min < 0 ? `+${val}` : val}
                      {sl.suf}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={sl.min}
                    max={sl.max}
                    value={val}
                    onChange={(e) => setFilter({ [sl.key]: Number(e.target.value) })}
                    onMouseUp={commitHistory}
                    onTouchEnd={commitHistory}
                    className="studio-slider"
                  />
                </div>
              );
            })}
          </div>

          <div className="border-t border-white/10 pt-3 space-y-2.5">
            <span className="font-bold text-slate-200 block">Vinheta & Scrims de Leitura</span>
            {(
              [
                { key: 'vignette', label: 'Vinheta Cinematográfica', min: 0, max: 100, def: 0, suf: '%' },
                { key: 'scrimTop', label: 'Scrim Superior (Texto Topo)', min: 0, max: 100, def: 0, suf: '%' },
                { key: 'scrimBottom', label: 'Scrim Inferior (Texto Base)', min: 0, max: 100, def: 0, suf: '%' },
              ] as const
            ).map((sl) => {
              const val = f[sl.key] ?? sl.def;
              return (
                <div key={sl.key}>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>{sl.label}</span>
                    <span className="font-mono tabular-nums text-white">
                      {val}
                      {sl.suf}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={sl.min}
                    max={sl.max}
                    value={val}
                    onChange={(e) => setFilter({ [sl.key]: Number(e.target.value) })}
                    onMouseUp={commitHistory}
                    onTouchEnd={commitHistory}
                    className="studio-slider"
                  />
                </div>
              );
            })}
          </div>

          {/* Global Artistic Duotone Filter */}
          <div className="border-t border-white/10 pt-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-fuchsia-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-fuchsia-300" />
                Duotone Artístico (Story)
              </span>
              <button
                type="button"
                onClick={() =>
                  setFilter(
                    {
                      duotoneEnabled: !f.duotoneEnabled,
                      duotoneDark: f.duotoneDark || '#1E1B4B',
                      duotoneLight: f.duotoneLight || '#FB7185',
                      duotoneIntensity: f.duotoneIntensity ?? 85,
                    },
                    true
                  )
                }
                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold transition ${
                  f.duotoneEnabled ? 'bg-fuchsia-500 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {f.duotoneEnabled ? 'Ativo' : 'Ativar'}
              </button>
            </div>

            {f.duotoneEnabled && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {DUOTONE_PALETTES.map((pal) => (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() =>
                        setFilter(
                          { duotoneEnabled: true, duotoneDark: pal.dark, duotoneLight: pal.light },
                          true
                        )
                      }
                      className="p-1.5 rounded-lg bg-[#0B1020] border border-white/10 hover:border-fuchsia-400/60 text-left transition"
                    >
                      <div
                        className="w-full h-2.5 rounded mb-1"
                        style={{ background: `linear-gradient(90deg, ${pal.dark}, ${pal.light})` }}
                      />
                      <span className="text-[10px] font-semibold text-slate-200 block truncate">{pal.name}</span>
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-between px-2 py-1 rounded-lg bg-[#0B1020] border border-white/10 text-[10.5px] text-slate-300">
                    <span>Sombras</span>
                    <input
                      type="color"
                      value={f.duotoneDark || '#1E1B4B'}
                      onChange={(e) => setFilter({ duotoneDark: e.target.value })}
                      onBlur={commitHistory}
                      className="w-5 h-5 bg-transparent cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between px-2 py-1 rounded-lg bg-[#0B1020] border border-white/10 text-[10.5px] text-slate-300">
                    <span>Luzes</span>
                    <input
                      type="color"
                      value={f.duotoneLight || '#FB7185'}
                      onChange={(e) => setFilter({ duotoneLight: e.target.value })}
                      onBlur={commitHistory}
                      className="w-5 h-5 bg-transparent cursor-pointer"
                    />
                  </label>
                </div>
                <div>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>Intensidade Duotone</span>
                    <span className="font-mono tabular-nums text-white">{f.duotoneIntensity ?? 85}%</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={f.duotoneIntensity ?? 85}
                    onChange={(e) => setFilter({ duotoneIntensity: Number(e.target.value) })}
                    onMouseUp={commitHistory}
                    onTouchEnd={commitHistory}
                    className="studio-slider"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== SUB-TAB 3: SOMBRAS GOBO EM TEMPO REAL ==================== */}
      {subTab === 'gobo' && (
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-200">Sombras Gobo (Luz Natural)</span>
            <span className="text-[10.5px] font-mono tabular-nums text-slate-400">{GOBO_OPTIONS.length - 1} padrões</span>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {GOBO_OPTIONS.map((gb) => (
              <button
                key={gb.id}
                type="button"
                onClick={() => setGobo({ type: gb.id }, true)}
                className={`py-1.5 px-2 rounded-lg text-[10.5px] font-semibold transition truncate ${
                  gobo.type === gb.id ? 'bg-[#845EF7] text-white' : 'bg-[#0B1020] border border-white/10 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {gb.label}
              </button>
            ))}
          </div>

          {gobo.type === 'none' ? (
            <div className="p-3 rounded-xl bg-[#0B1020] border border-white/10 text-slate-400 text-[11px] leading-relaxed">
              Escolha um padrão de sombra acima (como <span className="text-slate-200 font-semibold">Persiana</span>, <span className="text-slate-200 font-semibold">Eucalipto</span> ou <span className="text-slate-200 font-semibold">Prisma</span>) para ajustar opacidade, blur, ângulo, escala, posição e mesclagem em tempo real.
            </div>
          ) : (
            <div className="space-y-3 pt-1 border-t border-white/10">
              {/* Shadow Tone Swatches + Custom Color */}
              <div className="flex items-center justify-between gap-2 pt-2">
                <span className="text-slate-400">Tom da Sombra</span>
                <div className="flex items-center gap-1.5">
                  {GOBO_TONES.map((t) => {
                    const active = (gobo.color || '#000000').toLowerCase() === t.color.toLowerCase();
                    return (
                      <button
                        key={t.color}
                        type="button"
                        title={t.label}
                        onClick={() => setGobo({ color: t.color }, true)}
                        className={`w-5 h-5 rounded-md border transition ${
                          active ? 'border-[#845EF7] scale-110 ring-1 ring-[#845EF7]' : 'border-white/25 hover:scale-105'
                        }`}
                        style={{ backgroundColor: t.color }}
                      />
                    );
                  })}
                  <input
                    type="color"
                    value={gobo.color || '#000000'}
                    onChange={(e) => setGobo({ color: e.target.value })}
                    onBlur={commitHistory}
                    title="Cor personalizada da sombra"
                    className="w-6 h-6 rounded-md bg-transparent border border-white/20 cursor-pointer"
                  />
                </div>
              </div>

              {/* Gobo Blend Mode */}
              <div>
                <span className="text-slate-400 block mb-1.5">Modo de Mesclagem</span>
                <div className="grid grid-cols-4 gap-1">
                  {GOBO_BLENDS.map((bm) => {
                    const active = (gobo.blend || 'multiply') === bm.id;
                    return (
                      <button
                        key={bm.id}
                        type="button"
                        onClick={() => setGobo({ blend: bm.id }, true)}
                        className={`py-1.5 rounded-lg text-[10px] font-semibold transition ${
                          active ? 'bg-[#845EF7] text-white' : 'bg-[#0B1020] text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        {bm.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Opacity / Blur / Angle */}
              <div className="space-y-2.5">
                <div>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>Intensidade / Opacidade</span>
                    <span className="font-mono tabular-nums text-white">{gobo.opacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={gobo.opacity}
                    onChange={(e) => setGobo({ opacity: Number(e.target.value) })}
                    onMouseUp={commitHistory}
                    onTouchEnd={commitHistory}
                    className="studio-slider"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-slate-400 mb-1">
                    <span>Suavidade (Blur)</span>
                    <span className="font-mono tabular-nums text-white">{gobo.blur}px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    value={gobo.blur}
                    onChange={(e) => setGobo({ blur: Number(e.target.value) })}
                    onMouseUp={commitHistory}
                    onTouchEnd={commitHistory}
                    className="studio-slider"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Ângulo</span>
                      <span className="font-mono tabular-nums text-white">{gobo.rotation}°</span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={gobo.rotation}
                      onChange={(e) => setGobo({ rotation: Number(e.target.value) })}
                      onMouseUp={commitHistory}
                      onTouchEnd={commitHistory}
                      className="studio-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Escala</span>
                      <span className="font-mono tabular-nums text-white">{gobo.scale ?? 100}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={180}
                      value={gobo.scale ?? 100}
                      onChange={(e) => setGobo({ scale: Number(e.target.value) })}
                      onMouseUp={commitHistory}
                      onTouchEnd={commitHistory}
                      className="studio-slider"
                    />
                  </div>
                </div>

                {/* X / Y Positioning */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Posição X</span>
                      <span className="font-mono tabular-nums text-white">{gobo.offsetX ?? 0}px</span>
                    </div>
                    <input
                      type="range"
                      min={-400}
                      max={400}
                      value={gobo.offsetX ?? 0}
                      onChange={(e) => setGobo({ offsetX: Number(e.target.value) })}
                      onMouseUp={commitHistory}
                      onTouchEnd={commitHistory}
                      className="studio-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Posição Y</span>
                      <span className="font-mono tabular-nums text-white">{gobo.offsetY ?? 0}px</span>
                    </div>
                    <input
                      type="range"
                      min={-400}
                      max={400}
                      value={gobo.offsetY ?? 0}
                      onChange={(e) => setGobo({ offsetY: Number(e.target.value) })}
                      onMouseUp={commitHistory}
                      onTouchEnd={commitHistory}
                      className="studio-slider"
                    />
                  </div>
                </div>

                {((gobo.offsetX ?? 0) !== 0 || (gobo.offsetY ?? 0) !== 0 || (gobo.scale ?? 100) !== 100) && (
                  <button
                    type="button"
                    onClick={() => setGobo({ offsetX: 0, offsetY: 0, scale: 100 }, true)}
                    className="w-full py-1.5 rounded-lg bg-[#0B1020] border border-white/10 text-slate-300 hover:text-white text-[10.5px] font-semibold"
                  >
                    Centralizar Posição e Escala
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== SUB-TAB 4: GRANULADO DE FILME (60FPS), LUZES & MOLDURAS ==================== */}
      {subTab === 'filme' && (
        <div className="space-y-3.5">
          {/* Real-Time Film Grain Card */}
          <div className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5 text-[#845EF7]" />
                <span className="font-bold text-slate-100">Granulado de Filme (60fps)</span>
              </div>
              <button
                type="button"
                onClick={() => setFx({ grain: !fx.grain, grainAmount: fx.grain ? fx.grainAmount : Math.max(35, fx.grainAmount) }, true)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${
                  fx.grain ? 'bg-[#845EF7] text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {fx.grain ? 'Ativo' : 'Desativado'}
              </button>
            </div>

            {/* Grain Emulsion Type */}
            <div className="grid grid-cols-3 gap-1">
              {GRAIN_STYLES.map((gs) => {
                const active = (fx.grainType || 'mono') === gs.id;
                return (
                  <button
                    key={gs.id}
                    type="button"
                    onClick={() => setFx({ grain: true, grainType: gs.id, grainAmount: fx.grainAmount || 45 }, true)}
                    className={`py-1.5 rounded-lg text-[10px] font-semibold transition ${
                      active && fx.grain
                        ? 'bg-[#845EF7] text-white'
                        : active
                          ? 'bg-slate-800 border border-[#845EF7]/50 text-slate-200'
                          : 'bg-[#131A2E] text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {gs.label}
                  </button>
                );
              })}
            </div>

            {/* Real-Time Grain Intensity (auto-activates on drag) */}
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Intensidade do Grão</span>
                <span className="font-mono tabular-nums text-white">{fx.grain ? fx.grainAmount : 0}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={fx.grain ? fx.grainAmount : 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFx({ grain: val > 0, grainAmount: val });
                }}
                onMouseUp={commitHistory}
                onTouchEnd={commitHistory}
                className="studio-slider"
              />
            </div>

            {/* Real-Time Grain Size */}
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Tamanho do Grão</span>
                <span className="font-mono tabular-nums text-white">{(fx.grainSize ?? 1.25).toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={80}
                max={300}
                step={5}
                value={Math.round((fx.grainSize ?? 1.25) * 100)}
                onChange={(e) => {
                  const sz = Number(e.target.value) / 100;
                  setFx({ grain: true, grainAmount: fx.grain ? fx.grainAmount : 45, grainSize: sz });
                }}
                onMouseUp={commitHistory}
                onTouchEnd={commitHistory}
                className="studio-slider"
              />
            </div>
          </div>

          {/* Light Leak Studio */}
          <div className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="font-bold text-slate-100">Light Leak (Vazamento)</span>
              </div>
              <button
                type="button"
                onClick={() => setFx({ lightLeak: !fx.lightLeak, lightLeakAmount: fx.lightLeak ? fx.lightLeakAmount : Math.max(45, fx.lightLeakAmount) }, true)}
                className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${
                  fx.lightLeak ? 'bg-[#845EF7] text-white' : 'bg-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {fx.lightLeak ? 'Ativo' : 'Desativado'}
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {LIGHT_LEAK_STYLES.map((ls) => {
                const active = (fx.lightLeakStyle || 'warm') === ls.id;
                return (
                  <button
                    key={ls.id}
                    type="button"
                    onClick={() => setFx({ lightLeak: true, lightLeakStyle: ls.id, lightLeakAmount: fx.lightLeakAmount || 60 }, true)}
                    className={`py-1.5 px-1 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 transition ${
                      active && fx.lightLeak
                        ? 'bg-[#845EF7] text-white'
                        : 'bg-[#131A2E] text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: ls.dot }} />
                    <span className="truncate">{ls.label}</span>
                  </button>
                );
              })}
            </div>

            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Intensidade Light Leak</span>
                <span className="font-mono tabular-nums text-white">{fx.lightLeak ? fx.lightLeakAmount : 0}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={fx.lightLeak ? fx.lightLeakAmount : 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFx({ lightLeak: val > 0, lightLeakAmount: val });
                }}
                onMouseUp={commitHistory}
                onTouchEnd={commitHistory}
                className="studio-slider"
              />
            </div>
          </div>

          {/* Soft Bloom + Analog Film Dust */}
          <div className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2.5">
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span className="flex items-center gap-1 text-slate-200 font-semibold">
                  <Sparkles className="w-3 h-3 text-[#FF6B8B]" /> Soft Bloom (Halo Suave)
                </span>
                <span className="font-mono tabular-nums text-white">{fx.softBloom ? fx.softBloomAmount : 0}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={fx.softBloom ? fx.softBloomAmount : 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFx({ softBloom: val > 0, softBloomAmount: val });
                }}
                onMouseUp={commitHistory}
                onTouchEnd={commitHistory}
                className="studio-slider"
              />
            </div>

            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span className="flex items-center gap-1 text-slate-200 font-semibold">
                  <Sparkles className="w-3 h-3 text-amber-300" /> Poeira Analógica (Dust)
                </span>
                <span className="font-mono tabular-nums text-white">{fx.filmDust ? (fx.filmDustAmount ?? 45) : 0}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={fx.filmDust ? (fx.filmDustAmount ?? 45) : 0}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setFx({ filmDust: val > 0, filmDustAmount: val });
                }}
                onMouseUp={commitHistory}
                onTouchEnd={commitHistory}
                className="studio-slider"
              />
            </div>
          </div>

          {/* Molduras de Story (Story Frames) */}
          <div className="border-t border-white/10 pt-3 space-y-2">
            <span className="font-bold text-slate-200 block">Molduras de Story (1-Clique)</span>
            <div className="grid grid-cols-5 gap-1">
              {(
                [
                  { id: 'none', label: 'Sem' },
                  { id: 'viewfinder', label: 'REC' },
                  { id: 'film35mm', label: '35mm' },
                  { id: 'editorial', label: 'Editorial' },
                  { id: 'polaroid-frame', label: 'Polaroid' },
                ] as Array<{ id: StoryFrameType; label: string }>
              ).map((fr) => {
                const active = (currentStory.frame || 'none') === fr.id;
                return (
                  <button
                    key={fr.id}
                    type="button"
                    onClick={() => updateCurrentStory((s) => ({ ...s, frame: fr.id }), true)}
                    className={`py-1.5 rounded-lg text-[10.5px] font-semibold transition ${
                      active ? 'bg-[#845EF7] text-white' : 'bg-[#0B1020] border border-white/10 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {fr.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ==================== TAB 4: WIDGETS INTERATIVOS EDITÁVEIS ====================
const WIDGET_CATALOG: Array<{ type: WidgetType; title: string; desc: string; icon: React.ReactNode }> = [
  { type: 'qrcode', title: 'QR Code Real Estilizado', desc: 'WhatsApp, Pix ou Link escaneável ao vivo', icon: <QrCode className="w-4 h-4 text-emerald-400" /> },
  { type: 'countdown', title: 'Contagem Regressiva', desc: 'Timer de lançamento com dias, horas e min', icon: <Timer className="w-4 h-4 text-amber-400" /> },
  { type: 'testimonial', title: 'Depoimento & Prova Social', desc: 'Avaliação com foto do cliente e estrelas', icon: <MessageSquareQuote className="w-4 h-4 text-fuchsia-400" /> },
  { type: 'notification', title: 'Notificação Lembrete', desc: 'Estilo tela bloqueada iOS para ganchos', icon: <Bell className="w-4 h-4 text-[#FF6B8B]" /> },
  { type: 'rating', title: 'Avaliação 5 Estrelas', desc: 'Review com estrelas clicáveis (1 a 5)', icon: <Star className="w-4 h-4 text-amber-400" /> },
  { type: 'calendar', title: 'Calendário Editorial', desc: 'Mês, dia em destaque e compromisso', icon: <Calendar className="w-4 h-4 text-[#845EF7]" /> },
  { type: 'linkcta', title: 'Botão Link / CTA', desc: 'Chamada estilizada para link no Story', icon: <Link2 className="w-4 h-4 text-sky-400" /> },
  { type: 'enquete', title: 'Enquete Interativa', desc: 'Pergunta + 2 opções com barras %', icon: <Vote className="w-4 h-4 text-[#845EF7]" /> },
  { type: 'checklist', title: 'Checklist Diário', desc: 'Itens marcáveis + progresso % automático', icon: <ListChecks className="w-4 h-4 text-emerald-400" /> },
  { type: 'music', title: 'Music Player', desc: 'Título, artista, waveform e capa editável', icon: <Music className="w-4 h-4 text-[#FF6B8B]" /> },
  { type: 'pergunta', title: 'Caixa de Pergunta', desc: 'Card interativo de perguntas', icon: <HelpCircle className="w-4 h-4 text-rose-400" /> },
  { type: 'clock', title: 'Clima & Hora', desc: 'Horário em destaque, data e temperatura', icon: <Clock className="w-4 h-4 text-amber-400" /> },
  { type: 'glasscard', title: 'Card Glassmorphism', desc: 'Cartão translúcido editorial com selo', icon: <SquareStack className="w-4 h-4 text-sky-400" /> },
];

const VECTOR_SHAPES_CATALOG: Array<{
  kind: VectorShapeKind;
  label: string;
  icon: React.ReactNode;
}> = [
  { kind: 'rect', label: 'Caixa', icon: <SquareIcon className="w-4 h-4 text-[#845EF7]" /> },
  { kind: 'circle', label: 'Círculo', icon: <Circle className="w-4 h-4 text-[#FF6B8B]" /> },
  { kind: 'pill', label: 'Pílula', icon: <Tag className="w-4 h-4 text-sky-400" /> },
  { kind: 'line', label: 'Divisor', icon: <Minus className="w-4 h-4 text-amber-400" /> },
  { kind: 'arrow', label: 'Seta →', icon: <ArrowRight className="w-4 h-4 text-emerald-400" /> },
  { kind: 'star', label: 'Estrela ★', icon: <Star className="w-4 h-4 text-amber-300" /> },
  { kind: 'badge', label: 'Badge', icon: <Shapes className="w-4 h-4 text-purple-300" /> },
  { kind: 'swipe-tag', label: 'Arraste →', icon: <ArrowRight className="w-4 h-4 text-[#FF6B8B]" /> },
];

export const WidgetsTab: React.FC = () => {
  const { selectedLayer, addWidgetLayer, addShapeLayer, updateLayer, commitHistory, showToast } = useStudio();
  const activeWidget = selectedLayer?.type === 'widget' ? selectedLayer : null;

  const handleMusicCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeWidget) return;
    try {
      const assetId = await assetStore.registerFile(file);
      updateLayer(activeWidget.id, (l) => (l.type === 'widget' ? { ...l, coverAssetId: assetId } : l), true);
      showToast('Capa do Music Player atualizada!');
    } catch {
      // Error already surfaced
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Editable Vector Shapes Section */}
      <div className="p-3 rounded-xl bg-[#090D18] border border-emerald-400/25 space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white flex items-center gap-1.5">
            <Shapes className="w-3.5 h-3.5 text-emerald-400" />
            Formas Vetoriais Editáveis
          </span>
          <span className="text-[10px] text-slate-400">cor · borda · texto</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {VECTOR_SHAPES_CATALOG.map((sh) => (
            <button
              key={sh.kind}
              type="button"
              onClick={() => addShapeLayer(sh.kind)}
              className="py-2 px-1 rounded-xl bg-[#0B1020] hover:bg-slate-800 border border-white/10 hover:border-emerald-400/50 flex flex-col items-center justify-center gap-1 transition"
            >
              {sh.icon}
              <span className="text-[10px] font-semibold text-slate-200 truncate w-full text-center">
                {sh.label}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Live Widget Editor when a Widget layer is selected */}
      {activeWidget && (
        <div className="p-3 rounded-xl bg-[#090D18] border border-[#845EF7]/45 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-white">Editando: {activeWidget.name}</span>
            <span className="text-[10.5px] text-purple-300">Ao vivo</span>
          </div>

          {(activeWidget.widgetType === 'glasscard' ||
            activeWidget.widgetType === 'notification' ||
            activeWidget.widgetType === 'rating' ||
            activeWidget.widgetType === 'calendar' ||
            activeWidget.widgetType === 'countdown' ||
            activeWidget.widgetType === 'testimonial' ||
            activeWidget.widgetType === 'qrcode') && (
            <div>
              <label className="text-slate-400 block mb-1">
                {activeWidget.widgetType === 'calendar'
                  ? 'Mês'
                  : activeWidget.widgetType === 'testimonial'
                  ? 'Selo de Verificação'
                  : 'Etiqueta Superior'}
              </label>
              <input
                type="text"
                value={activeWidget.badgeText || ''}
                onChange={(e) =>
                  updateLayer(activeWidget.id, (l) => (l.type === 'widget' ? { ...l, badgeText: e.target.value } : l))
                }
                onBlur={commitHistory}
                className="w-full bg-[#131A2E] border border-white/10 rounded-lg px-2.5 py-1.5 text-white outline-none focus:border-[#845EF7]"
              />
            </div>
          )}

          {activeWidget.widgetType !== 'testimonial' && (
            <div>
              <label className="text-slate-400 block mb-1">
                {activeWidget.widgetType === 'calendar' ? 'Dia' : 'Título / Pergunta / Hora'}
              </label>
              <input
                type="text"
                value={activeWidget.title}
                onChange={(e) =>
                  updateLayer(activeWidget.id, (l) => (l.type === 'widget' ? { ...l, title: e.target.value } : l))
                }
                onBlur={commitHistory}
                className="w-full bg-[#131A2E] border border-white/10 rounded-lg px-2.5 py-1.5 text-white outline-none focus:border-[#845EF7]"
              />
            </div>
          )}

          {/* Countdown Target Date/Time Picker */}
          {activeWidget.widgetType === 'countdown' && (
            <div>
              <label className="text-slate-400 block mb-1">Data e Hora do Lançamento</label>
              <input
                type="datetime-local"
                value={(activeWidget.targetDateIso || '').slice(0, 16)}
                onChange={(e) =>
                  updateLayer(
                    activeWidget.id,
                    (l) => (l.type === 'widget' ? { ...l, targetDateIso: e.target.value } : l),
                    true
                  )
                }
                className="w-full bg-[#131A2E] border border-white/10 rounded-lg px-2.5 py-1.5 text-white outline-none focus:border-[#845EF7]"
              />
            </div>
          )}

          {/* Real QR Code Editor (WhatsApp, Pix, Link) */}
          {activeWidget.widgetType === 'qrcode' && (
            <div className="space-y-2.5 p-2.5 rounded-xl bg-[#0B1020] border border-emerald-400/25">
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'whatsapp', label: 'WhatsApp', badge: 'WHATSAPP DIRETO', title: 'Fale no WhatsApp' },
                    { id: 'pix', label: 'Pix', badge: 'PAGUE COM PIX', title: 'Chave Pix' },
                    { id: 'link', label: 'Link / Site', badge: 'APONTE A CÂMERA', title: 'Acesse o Link' },
                  ] as const
                ).map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() =>
                      updateLayer(
                        activeWidget.id,
                        (l) =>
                          l.type === 'widget'
                            ? { ...l, qrKind: k.id, badgeText: k.badge, title: k.title }
                            : l,
                        true
                      )
                    }
                    className={`py-1.5 rounded-lg text-[10.5px] font-bold transition ${
                      (activeWidget.qrKind || 'link') === k.id
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
              <div>
                <label className="text-slate-400 block mb-1 text-[10.5px]">
                  {activeWidget.qrKind === 'whatsapp'
                    ? 'Número WhatsApp (com DDD)'
                    : activeWidget.qrKind === 'pix'
                    ? 'Chave Pix ou Código Copia e Cola'
                    : 'URL do Site / Instagram'}
                </label>
                <input
                  type="text"
                  value={activeWidget.qrValue || ''}
                  onChange={(e) =>
                    updateLayer(activeWidget.id, (l) => (l.type === 'widget' ? { ...l, qrValue: e.target.value } : l))
                  }
                  onBlur={commitHistory}
                  placeholder={
                    activeWidget.qrKind === 'whatsapp'
                      ? '11999998888'
                      : activeWidget.qrKind === 'pix'
                      ? 'sua@chavepix.com'
                      : 'seusite.com.br'
                  }
                  className="w-full bg-[#131A2E] border border-white/10 rounded-lg px-2.5 py-1.5 text-white outline-none focus:border-emerald-400"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <label className="flex items-center justify-between px-2 py-1 rounded-lg bg-[#131A2E] border border-white/10 text-[10px] text-slate-300">
                  <span>Cor QR</span>
                  <input
                    type="color"
                    value={activeWidget.qrFgColor || '#0F172A'}
                    onChange={(e) =>
                      updateLayer(activeWidget.id, (l) =>
                        l.type === 'widget' ? { ...l, qrFgColor: e.target.value } : l
                      )
                    }
                    onBlur={commitHistory}
                    className="w-5 h-5 bg-transparent cursor-pointer"
                  />
                </label>
                <label className="flex items-center justify-between px-2 py-1 rounded-lg bg-[#131A2E] border border-white/10 text-[10px] text-slate-300">
                  <span>Fundo QR</span>
                  <input
                    type="color"
                    value={activeWidget.qrBgColor || '#FFFFFF'}
                    onChange={(e) =>
                      updateLayer(activeWidget.id, (l) =>
                        l.type === 'widget' ? { ...l, qrBgColor: e.target.value } : l
                      )
                    }
                    onBlur={commitHistory}
                    className="w-5 h-5 bg-transparent cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}

          {/* Testimonial Author & Avatar */}
          {activeWidget.widgetType === 'testimonial' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="text-slate-400 block mb-1 text-[10.5px]">Nome do Cliente</label>
                  <input
                    type="text"
                    value={activeWidget.authorName || ''}
                    onChange={(e) =>
                      updateLayer(activeWidget.id, (l) =>
                        l.type === 'widget' ? { ...l, authorName: e.target.value } : l
                      )
                    }
                    onBlur={commitHistory}
                    className="w-full bg-[#131A2E] border border-white/10 rounded-lg px-2 py-1.5 text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-slate-400 block mb-1 text-[10.5px]">@Arroba / Cargo</label>
                  <input
                    type="text"
                    value={activeWidget.authorRole || ''}
                    onChange={(e) =>
                      updateLayer(activeWidget.id, (l) =>
                        l.type === 'widget' ? { ...l, authorRole: e.target.value } : l
                      )
                    }
                    onBlur={commitHistory}
                    className="w-full bg-[#131A2E] border border-white/10 rounded-lg px-2 py-1.5 text-white outline-none"
                  />
                </div>
              </div>
              <label className="w-full py-1.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition">
                <Upload className="w-3.5 h-3.5 text-fuchsia-400" />
                Foto / Avatar do Cliente
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const assetId = await assetStore.registerFile(file);
                      updateLayer(
                        activeWidget.id,
                        (l) => (l.type === 'widget' ? { ...l, avatarAssetId: assetId } : l),
                        true
                      );
                      showToast('Foto do depoimento atualizada!');
                    } catch {
                      // Error already surfaced
                    } finally {
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>
          )}

          {(activeWidget.widgetType === 'rating' || activeWidget.widgetType === 'testimonial') && (
            <div>
              <label className="text-slate-400 block mb-1">Nota em Estrelas</label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() =>
                      updateLayer(
                        activeWidget.id,
                        (l) =>
                          l.type === 'widget'
                            ? {
                                ...l,
                                ratingValue: st,
                                ...(l.widgetType === 'rating'
                                  ? { subtitle: `${st}.0 / 5.0 · ${st >= 4 ? 'Super aprovado!' : 'Nota sincera'}` }
                                  : {}),
                              }
                            : l,
                        true
                      )
                    }
                    className={`w-8 h-8 rounded-lg flex items-center justify-center border transition ${
                      st <= (activeWidget.ratingValue ?? 5)
                        ? 'bg-amber-500/20 border-amber-400 text-amber-400'
                        : 'bg-[#131A2E] border-white/10 text-slate-500'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${st <= (activeWidget.ratingValue ?? 5) ? 'fill-amber-400' : ''}`} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {(activeWidget.widgetType === 'music' ||
            activeWidget.widgetType === 'pergunta' ||
            activeWidget.widgetType === 'clock' ||
            activeWidget.widgetType === 'glasscard' ||
            activeWidget.widgetType === 'notification' ||
            activeWidget.widgetType === 'rating' ||
            activeWidget.widgetType === 'calendar' ||
            activeWidget.widgetType === 'linkcta' ||
            activeWidget.widgetType === 'countdown' ||
            activeWidget.widgetType === 'testimonial' ||
            activeWidget.widgetType === 'qrcode') && (
            <div>
              <label className="text-slate-400 block mb-1">
                {activeWidget.widgetType === 'music'
                  ? 'Artista / Álbum'
                  : activeWidget.widgetType === 'testimonial'
                  ? 'Texto do Depoimento'
                  : 'Subtítulo / Texto'}
              </label>
              <textarea
                rows={activeWidget.widgetType === 'glasscard' || activeWidget.widgetType === 'testimonial' ? 3 : 2}
                value={activeWidget.subtitle || ''}
                onChange={(e) =>
                  updateLayer(activeWidget.id, (l) => (l.type === 'widget' ? { ...l, subtitle: e.target.value } : l))
                }
                onBlur={commitHistory}
                className="w-full bg-[#131A2E] border border-white/10 rounded-lg px-2.5 py-1.5 text-white outline-none focus:border-[#845EF7]"
              />
            </div>
          )}

          {activeWidget.widgetType === 'music' && (
            <label className="w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition">
              <Upload className="w-3.5 h-3.5 text-[#FF6B8B]" />
              Trocar Capa do Álbum
              <input type="file" accept="image/*" onChange={handleMusicCoverUpload} className="hidden" />
            </label>
          )}

          {activeWidget.widgetType === 'enquete' && (
            <div className="space-y-2">
              <label className="text-slate-400 block">Opções & Percentual</label>
              {[0, 1].map((idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={activeWidget.options[idx] || ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateLayer(activeWidget.id, (l) => {
                        if (l.type !== 'widget') return l;
                        const opts = [...(l.options || ['', ''])];
                        opts[idx] = val;
                        return { ...l, options: opts };
                      });
                    }}
                    onBlur={commitHistory}
                    className="flex-1 bg-[#131A2E] border border-white/10 rounded-lg px-2.5 py-1.5 text-white outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={(activeWidget.pollVotes || [70, 30])[idx]}
                    onChange={(e) => {
                      const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                      updateLayer(activeWidget.id, (l) => {
                        if (l.type !== 'widget') return l;
                        return { ...l, pollVotes: idx === 0 ? [v, 100 - v] : [100 - v, v] };
                      });
                    }}
                    className="w-14 bg-[#131A2E] border border-white/10 rounded-lg py-1.5 text-center font-mono tabular-nums text-white"
                  />
                </div>
              ))}
            </div>
          )}

          {activeWidget.widgetType === 'checklist' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Itens (barra % automática)</span>
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(
                      activeWidget.id,
                      (l) => {
                        if (l.type !== 'widget') return l;
                        const items = [...(l.checklistItems || [])];
                        if (items.length < 4) items.push({ text: 'Nova tarefa', checked: false });
                        return { ...l, checklistItems: items };
                      },
                      true
                    )
                  }
                  className="text-[11px] font-semibold text-[#845EF7] flex items-center gap-0.5 hover:underline"
                >
                  <Plus className="w-3 h-3" /> Item
                </button>
              </div>
              {(activeWidget.checklistItems || []).map((item, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateLayer(
                        activeWidget.id,
                        (l) => {
                          if (l.type !== 'widget') return l;
                          const next = [...(l.checklistItems || [])];
                          next[idx] = { ...next[idx], checked: !next[idx].checked };
                          return { ...l, checklistItems: next };
                        },
                        true
                      )
                    }
                    className={`w-6 h-6 rounded-md flex items-center justify-center border shrink-0 transition ${
                      item.checked
                        ? 'bg-[#845EF7] border-[#845EF7] text-white'
                        : 'bg-[#131A2E] border-white/20 text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="text"
                    value={item.text}
                    onChange={(e) => {
                      const val = e.target.value;
                      updateLayer(activeWidget.id, (l) => {
                        if (l.type !== 'widget') return l;
                        const next = [...(l.checklistItems || [])];
                        next[idx] = { ...next[idx], text: val };
                        return { ...l, checklistItems: next };
                      });
                    }}
                    onBlur={commitHistory}
                    className="flex-1 bg-[#131A2E] border border-white/10 rounded-lg px-2 py-1 text-white outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateLayer(
                        activeWidget.id,
                        (l) => {
                          if (l.type !== 'widget') return l;
                          return { ...l, checklistItems: (l.checklistItems || []).filter((_, i) => i !== idx) };
                        },
                        true
                      )
                    }
                    className="p-1 text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Theme Switcher: Glass, Claro, Escuro, Marca */}
          <div>
            <label className="text-slate-400 block mb-1.5">Tema Visual do Widget</label>
            <div className="grid grid-cols-4 gap-1">
              {(['glass', 'light', 'dark', 'brand'] as WidgetTheme[]).map((th) => (
                <button
                  key={th}
                  type="button"
                  onClick={() => updateLayer(activeWidget.id, (l) => (l.type === 'widget' ? { ...l, theme: th } : l), true)}
                  className={`py-1.5 rounded-lg text-[11px] font-semibold transition ${
                    activeWidget.theme === th ? 'bg-[#845EF7] text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {th === 'glass' ? 'Glass' : th === 'light' ? 'Claro' : th === 'dark' ? 'Escuro' : 'Marca'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Cor de Destaque</span>
              <input
                type="color"
                value={activeWidget.color}
                onChange={(e) =>
                  updateLayer(activeWidget.id, (l) => (l.type === 'widget' ? { ...l, color: e.target.value } : l), true)
                }
                className="w-6 h-6 bg-transparent cursor-pointer"
              />
            </div>
            <BrandSwatches
              activeColor={activeWidget.color}
              onPick={(hex) =>
                updateLayer(activeWidget.id, (l) => (l.type === 'widget' ? { ...l, color: hex } : l), true)
              }
            />
          </div>
        </div>
      )}

      {/* Widget Catalog */}
      <div className="space-y-2">
        <span className="font-bold text-slate-200 block">Adicionar Widget ao Story</span>
        {WIDGET_CATALOG.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => addWidgetLayer(item.type)}
            className="w-full p-2.5 rounded-xl bg-[#0B1020] hover:bg-slate-800/90 border border-white/10 flex items-center justify-between gap-3 transition text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-800/90 flex items-center justify-center shrink-0">
                {item.icon}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-white truncate">{item.title}</div>
                <div className="text-[10.5px] text-slate-400 truncate">{item.desc}</div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-[#845EF7] text-white text-[11px] font-bold shrink-0">
              + Add
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};

// ==================== TAB 6: PINCEL LIVRE & TEXTO CURVO ====================
export const PincelTab: React.FC = () => {
  const { toolMode, setToolMode, brush, updateBrush, clearBrushLayers } = useStudio();

  return (
    <div className="space-y-4 text-xs">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setToolMode('brush-draw')}
          className={`py-2.5 rounded-xl font-bold transition ${
            toolMode === 'brush-draw' ? 'accent-grad text-white shadow' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
          }`}
        >
          Pincel Traço
        </button>
        <button
          type="button"
          onClick={() => setToolMode('brush-text')}
          className={`py-2.5 rounded-xl font-bold transition ${
            toolMode === 'brush-text' ? 'accent-grad text-white shadow' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
          }`}
        >
          Pincel Texto Curvo
        </button>
      </div>

      <p className="text-[11px] text-slate-400 bg-[#090D18] border border-white/5 rounded-xl p-2.5 leading-relaxed">
        {toolMode === 'brush-text'
          ? 'Arraste o dedo ou mouse diretamente sobre o Story para desenhar sua frase acompanhando a curva exata.'
          : 'Arraste sobre o canvas para desenhar livremente. Volte ao modo Selecionar quando terminar.'}
      </p>

      <div className="grid grid-cols-3 gap-2">
        <div className="col-span-2">
          <label className="text-slate-400 block mb-1">Frase do Pincel Curvo</label>
          <input
            type="text"
            value={brush.text}
            onChange={(e) => updateBrush({ text: e.target.value })}
            className="w-full bg-[#090D18] border border-white/10 rounded-lg px-2.5 py-2 text-white outline-none focus:border-[#845EF7]"
          />
        </div>
        <div>
          <label className="text-slate-400 block mb-1">Separador</label>
          <input
            type="text"
            value={brush.separator}
            onChange={(e) => updateBrush({ separator: e.target.value })}
            className="w-full bg-[#090D18] border border-white/10 rounded-lg px-2.5 py-2 text-white text-center outline-none focus:border-[#845EF7]"
          />
        </div>
      </div>

      <div>
        <div className="flex justify-between text-slate-400 mb-1">
          <span>Espessura / Tamanho da Fonte</span>
          <span className="font-mono tabular-nums text-white">{brush.size}px</span>
        </div>
        <input
          type="range"
          min={14}
          max={88}
          value={brush.size}
          onChange={(e) => updateBrush({ size: Number(e.target.value) })}
          className="studio-slider"
        />
      </div>

      <div>
        <label className="text-slate-400 block mb-1.5">Estilo do Traço</label>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'solid', label: 'Sólido' },
              { id: 'neon', label: 'Neon' },
              { id: 'marker', label: 'Marca-Texto' },
              { id: 'dashed', label: 'Tracejado' },
              { id: 'dotted', label: 'Pontilhado' },
              { id: 'sparkles', label: 'Brilhos' },
            ] as Array<{ id: BrushStyle; label: string }>
          ).map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => updateBrush({ style: st.id })}
              className={`py-2 rounded-lg text-[11px] font-semibold transition ${
                brush.style === st.id ? 'bg-[#845EF7] text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Cor do Pincel</span>
          <input
            type="color"
            value={brush.color}
            onChange={(e) => updateBrush({ color: e.target.value })}
            className="w-7 h-7 bg-transparent cursor-pointer"
          />
        </div>
        <BrandSwatches activeColor={brush.color} onPick={(hex) => updateBrush({ color: hex })} />
      </div>

      <button
        type="button"
        onClick={clearBrushLayers}
        className="w-full py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 font-bold text-rose-300 flex items-center justify-center gap-1.5 transition"
      >
        <Eraser className="w-3.5 h-3.5" />
        Limpar Traços deste Story
      </button>
    </div>
  );
};

// ==================== TAB 7: KIT DE MARCA & BACKUP ====================
const BRAND_FONTS = [
  'Playfair Display',
  'Montserrat',
  'Syne',
  'DM Serif Display',
  'Cormorant Garamond',
  'Oswald',
  'Caveat',
];

export const MarcaTab: React.FC = () => {
  const {
    brand,
    updateBrand,
    currentStory,
    selectedLayer,
    canvasFormatSpec,
    updateCurrentStory,
    addStickerTextLayer,
    uploadBrandLogo,
    removeBrandLogo,
    insertBrandWatermark,
    applyBrandKitToCurrentStory,
    setStyleSyncModalOpen,
    saveSelectedLayerStyleToBrand,
    applySavedBrandStyle,
    deleteSavedBrandStyle,
    exportFullBackupJson,
    importFullBackupJson,
    extractPaletteFromCurrentStory,
    showToast,
  } = useStudio();

  const [styleName, setStyleName] = useState('');
  const [styleKind, setStyleKind] = useState<'text' | 'card' | 'frame' | 'shadow'>('text');

  useEffect(() => {
    if (!selectedLayer) return;
    if (selectedLayer.type === 'sticker') setStyleKind('text');
    else if (selectedLayer.type === 'image') setStyleKind('frame');
    else if (selectedLayer.type === 'shape' || selectedLayer.type === 'widget') setStyleKind('card');
    else setStyleKind('shadow');
  }, [selectedLayer?.id, selectedLayer?.type]);

  const logoPreviewUrl = brand.logoAssetId ? assetStore.getDataUrl(brand.logoAssetId) : undefined;

  const handleStamp = () => {
    const safeY = Math.min(
      canvasFormatSpec.height - 64,
      Math.max(120, canvasFormatSpec.height - Math.round(canvasFormatSpec.safeBottom * 0.72))
    );
    addStickerTextLayer({
      text: brand.handle || '@seu.usuario',
      fontFamily: brand.secondaryFont || 'Montserrat',
      fontSize: 34,
      effect: 'pill',
      color: '#0F172A',
      color2: brand.colors[3] || '#FDF6EC',
      y: safeY,
      w: 440,
      h: 90,
    });
    showToast('Assinatura @ carimbada!');
  };

  const handleColorChange = (idx: number, hex: string) => {
    const next = [...brand.colors] as [string, string, string, string, string];
    next[idx] = hex;
    updateBrand({ colors: next });
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="p-3.5 rounded-xl bg-[#0B1020] border border-white/10 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-white">
            <Palette className="w-4 h-4 text-[#845EF7]" />
            <span>Kit de Marca Oficial</span>
          </div>
          <button
            type="button"
            onClick={extractPaletteFromCurrentStory}
            className="px-2.5 py-1 rounded-lg bg-[#845EF7]/20 hover:bg-[#845EF7]/35 border border-[#845EF7]/40 text-[11px] font-semibold text-purple-200 flex items-center gap-1 transition"
            title="Extrair automaticamente 5 cores harmoniosas da foto/Story atual"
          >
            <Wand2 className="w-3 h-3" />
            Extrair da Foto
          </button>
        </div>

        {/* 1-Click Apply Brand Kit to Entire Current Story */}
        <button
          type="button"
          onClick={applyBrandKitToCurrentStory}
          className="w-full py-2.5 px-3 rounded-xl accent-grad text-white font-bold flex items-center justify-center gap-2 shadow-lg hover:brightness-110 transition"
          title="Harmoniza fundo, fontes, cores de texto e widgets do slide atual com seu Kit de Marca"
        >
          <Sparkles className="w-4 h-4" />
          Aplicar Kit de Marca no Story (1 Clique)
        </button>

        <button
          type="button"
          onClick={() => setStyleSyncModalOpen(true)}
          data-testid="brandkit-style-sync-btn"
          className="w-full py-2 px-3 rounded-xl bg-purple-500/15 hover:bg-purple-500/30 border border-purple-400/35 text-xs font-bold text-purple-100 flex items-center justify-center gap-2 transition"
          title="Padronizar cores, fontes, estilos, cartões e logo entre páginas selecionadas"
        >
          <Palette className="w-3.5 h-3.5 text-purple-300" />
          Padronizar Visual entre Páginas
        </button>

        {/* Brand Logo PNG Upload & 1-Click Watermark */}
        <div className="p-2.5 rounded-xl bg-[#090D18] border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-200 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-[#FF6B8B]" />
              Logo PNG & Marca d’Água
            </span>
            {brand.logoAssetId && (
              <button
                type="button"
                onClick={removeBrandLogo}
                className="text-[10.5px] text-slate-400 hover:text-rose-300 flex items-center gap-1"
                title="Remover logo salva"
              >
                <Trash2 className="w-3 h-3" /> Remover
              </button>
            )}
          </div>

          {!logoPreviewUrl ? (
            <label className="w-full py-3 px-3 rounded-xl border border-dashed border-white/20 hover:border-[#845EF7] bg-[#131A2E]/60 hover:bg-[#131A2E] text-slate-200 font-semibold flex items-center justify-center gap-2 cursor-pointer transition">
              <Upload className="w-4 h-4 text-[#845EF7]" />
              <span>Enviar Logo PNG (fundo transparente)</span>
              <input
                type="file"
                accept="image/png,image/webp,image/svg+xml,image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) uploadBrandLogo(f);
                  e.target.value = '';
                }}
              />
            </label>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#131A2E] border border-white/10">
                <div
                  className="w-12 h-12 rounded-lg border border-white/15 flex items-center justify-center p-1 shrink-0 overflow-hidden"
                  style={{
                    backgroundImage:
                      'repeating-conic-gradient(#1e293b 0% 25%, #0f172a 0% 50%)',
                    backgroundSize: '12px 12px',
                  }}
                >
                  <img
                    src={logoPreviewUrl}
                    alt={brand.logoName || 'Logo'}
                    className="max-w-full max-h-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="block font-bold text-white truncate">
                    {brand.logoName || 'Logo Oficial'}
                  </span>
                  <span className="block text-[10px] text-slate-400">
                    Pronta para marca d’água na Zona Segura
                  </span>
                </div>
                <label className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10.5px] font-semibold text-slate-200 cursor-pointer shrink-0">
                  Trocar
                  <input
                    type="file"
                    accept="image/png,image/webp,image/svg+xml,image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadBrandLogo(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={insertBrandWatermark}
                className="w-full py-2 px-3 rounded-xl bg-[#845EF7]/25 hover:bg-[#845EF7]/40 border border-[#845EF7]/45 text-purple-100 font-bold flex items-center justify-center gap-1.5 transition"
              >
                <Stamp className="w-3.5 h-3.5" />
                Inserir como Marca d’Água
              </button>
            </div>
          )}
        </div>

        <div>
          <label className="text-slate-400 block mb-1">Seu @ / Assinatura</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={brand.handle}
              onChange={(e) => updateBrand({ handle: e.target.value })}
              className="flex-1 bg-[#131A2E] border border-white/10 rounded-lg px-3 py-2 text-white outline-none focus:border-[#845EF7]"
            />
            <button
              type="button"
              onClick={handleStamp}
              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-white font-bold flex items-center gap-1.5 shrink-0 transition"
            >
              <Stamp className="w-3.5 h-3.5 text-[#FF6B8B]" />
              Carimbar @
            </button>
          </div>
        </div>

        <div>
          <label className="text-slate-400 block mb-1.5">5 Cores Oficiais (atalho em todo o estúdio)</label>
          <div className="grid grid-cols-5 gap-2">
            {brand.colors.map((hex, i) => (
              <div key={i} className="space-y-1 text-center">
                <input
                  type="color"
                  value={hex}
                  onChange={(e) => handleColorChange(i, e.target.value)}
                  className="w-full h-9 rounded-lg border border-white/20 bg-transparent cursor-pointer"
                />
                <span className="block text-[9.5px] font-mono text-slate-400">{hex.toUpperCase()}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Paletas Prontas Curadas (estilo StoryLabs) */}
        <div className="border-t border-white/10 pt-3 space-y-2">
          <span className="text-slate-300 font-semibold block">Paletas Prontas (1-Clique)</span>
          <div className="grid grid-cols-2 gap-1.5">
            {CURATED_PALETTES.map((pal) => (
              <button
                key={pal.id}
                type="button"
                onClick={() => {
                  updateBrand({ colors: [...pal.colors] as [string, string, string, string, string] });
                  showToast(`Paleta "${pal.name}" aplicada ao Kit de Marca!`);
                }}
                className="p-2 rounded-xl bg-[#131A2E] hover:bg-slate-800 border border-white/10 text-left space-y-1.5 transition"
              >
                <span className="block text-[10.5px] font-semibold text-slate-200 truncate">{pal.name}</span>
                <div className="flex items-center gap-1">
                  {pal.colors.map((c, idx) => (
                    <span
                      key={idx}
                      className="flex-1 h-3.5 rounded-sm border border-white/10"
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-slate-400 block mb-1">Fonte Principal</label>
            <select
              value={brand.primaryFont}
              onChange={(e) => updateBrand({ primaryFont: e.target.value })}
              className="w-full bg-[#131A2E] border border-white/10 rounded-lg px-2 py-2 text-slate-100 outline-none"
            >
              {BRAND_FONTS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-slate-400 block mb-1">Fonte Secundária</label>
            <select
              value={brand.secondaryFont}
              onChange={(e) => updateBrand({ secondaryFont: e.target.value })}
              className="w-full bg-[#131A2E] border border-white/10 rounded-lg px-2 py-2 text-slate-100 outline-none"
            >
              {BRAND_FONTS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Story Background Color */}
        <div className="border-t border-white/10 pt-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-300 font-medium">Cor de Fundo deste Story</span>
            <input
              type="color"
              value={currentStory.bg}
              onChange={(e) => updateCurrentStory((s) => ({ ...s, bg: e.target.value }), true)}
              className="w-7 h-7 bg-transparent cursor-pointer"
            />
          </div>
          <BrandSwatches
            activeColor={currentStory.bg}
            onPick={(hex) => updateCurrentStory((s) => ({ ...s, bg: hex }), true)}
          />
        </div>
      </div>

      {/* Saved Favorite Styles (Text, Card, Frame, Shadow) */}
      <div className="p-3.5 rounded-xl bg-[#0B1020] border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-white flex items-center gap-1.5">
            <Star className="w-3.5 h-3.5 text-amber-400" />
            Estilos Favoritos da Marca ({(brand.savedStyles || []).length})
          </span>
          <span className="text-[10px] text-slate-400">Texto · Cartão · Moldura · Sombra</span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveSelectedLayerStyleToBrand(styleName, styleKind);
            setStyleName('');
          }}
          className="space-y-1.5"
        >
          <div className="flex gap-1.5">
            <input
              type="text"
              value={styleName}
              onChange={(e) => setStyleName(e.target.value)}
              placeholder={
                selectedLayer
                  ? `Nome do estilo (${selectedLayer.name})...`
                  : 'Selecione uma camada no canvas...'
              }
              aria-label="Nome do estilo favorito"
              className="flex-1 bg-[#131A2E] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#845EF7]"
            />
            <button
              type="submit"
              disabled={!selectedLayer}
              className="px-2.5 py-1.5 rounded-lg bg-[#845EF7]/25 hover:bg-[#845EF7]/40 disabled:opacity-40 border border-[#845EF7]/45 text-purple-100 font-bold shrink-0 transition"
            >
              Salvar
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {(
              [
                { id: 'text', label: 'Texto' },
                { id: 'card', label: 'Cartão' },
                { id: 'frame', label: 'Moldura' },
                { id: 'shadow', label: 'Sombra' },
              ] as const
            ).map((k) => (
              <button
                key={k.id}
                type="button"
                onClick={() => setStyleKind(k.id)}
                className={`py-1 rounded-lg text-[10px] font-bold transition ${
                  styleKind === k.id
                    ? 'bg-[#845EF7] text-white'
                    : 'bg-[#090D18] text-slate-400 hover:text-white border border-white/10'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>
        </form>

        {(brand.savedStyles || []).length > 0 ? (
          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
            {(brand.savedStyles || []).map((st) => (
              <div
                key={st.id}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#090D18] border border-white/10"
              >
                <button
                  type="button"
                  onClick={() => applySavedBrandStyle(st.id)}
                  className="flex-1 text-left min-w-0 group"
                  title="Aplicar estilo na camada selecionada"
                >
                  <span className="block text-[11px] font-bold text-slate-100 group-hover:text-purple-200 truncate">
                    {st.name}
                  </span>
                  <span className="block text-[9.5px] text-slate-400 uppercase tracking-wide">
                    {st.kind === 'text'
                      ? 'Texto'
                      : st.kind === 'card'
                      ? 'Cartão'
                      : st.kind === 'frame'
                      ? 'Moldura'
                      : 'Sombra'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteSavedBrandStyle(st.id)}
                  aria-label={`Excluir estilo ${st.name}`}
                  className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[10.5px] text-slate-400 leading-snug">
            Selecione qualquer texto, cartão ou foto no editor e salve seu estilo para reaplicar em 1 clique.
          </p>
        )}
      </div>

      {/* Full Backup Export / Import */}
      <div className="p-3.5 rounded-xl bg-[#0B1020] border border-white/10 space-y-2.5">
        <span className="font-bold text-white block">Backup Completo do Estúdio (.json)</span>
        <p className="text-[11px] text-slate-400 leading-relaxed">
          Exporta todos os projetos da biblioteca, fotos importadas, áudios, Figurinhas, Meus Templates e Kit de Marca em um único arquivo JSON local.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={exportFullBackupJson}
            className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 font-semibold text-slate-100 flex items-center justify-center gap-1.5 transition"
          >
            <FileDown className="w-3.5 h-3.5 text-[#845EF7]" />
            Exportar .json
          </button>
          <label className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 font-semibold text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer transition">
            <FileUp className="w-3.5 h-3.5 text-[#FF6B8B]" />
            Importar .json
            <input
              type="file"
              accept="application/json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) importFullBackupJson(file);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>
        </div>
      </div>
    </div>
  );
};
