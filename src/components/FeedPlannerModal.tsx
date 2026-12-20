import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Grid3x3,
  Hash,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { renderStoryCanvas } from '../canvasEngine/renderer';
import { assetStore } from '../storage/indexedDB';
import { useStudio } from '../store/useStudioStore';
import { BrandKit, CanvasFormatId, getCanvasFormatSpec, StoryDoc } from '../types/studio';

interface FeedTileItem {
  id: string;
  title: string;
  story: StoryDoc;
  brand: BrandKit;
  format: CanvasFormatId;
  slideCount: number;
  isCurrentProject: boolean;
  projectId: string;
}

const HASHTAG_PACKS: Array<{ label: string; tags: string }> = [
  {
    label: 'Rotina & Lifestyle',
    tags: '#rotinadiaria #lifestylebrasil #bomdia #estilodevida #organizacao #autocuidado #rotinaprodutiva',
  },
  {
    label: 'Negócios & Marca',
    tags: '#empreendedorismo #marcapessoal #marketingdigital #posicionamento #negociosdigitais #estrategia',
  },
  {
    label: 'Design & Conteúdo',
    tags: '#designgrafico #criacaodeconteudo #socialmedia #carrosselinstagram #identidadevisual #estetica',
  },
  {
    label: 'Vendas & Lançamento',
    tags: '#lancamento #novidade #ofertaespecial #oportunidade #bastidores #clientesatisfeito',
  },
];

const CAPTION_CTA_SNIPPETS = [
  'Salve este conteúdo para consultar quando precisar!',
  'Compartilhe com quem precisa ver isso hoje.',
  'Comenta aqui qual ponto fez mais sentido para você:',
];

const FeedGridThumb: React.FC<{
  story: StoryDoc;
  brand: BrandKit;
  format: CanvasFormatId;
  assetRevision: number;
}> = ({ story, brand, format, assetRevision }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const spec = getCanvasFormatSpec(format);
    const scale = 270 / spec.width;
    c.width = 270;
    c.height = Math.round(spec.height * scale);
    ctx.save();
    ctx.scale(scale, scale);
    renderStoryCanvas(ctx, story, {
      isExport: true,
      brand,
      canvasFormat: format,
    });
    ctx.restore();
  }, [story, brand, format, assetRevision]);

  return <canvas ref={ref} className="w-full h-full object-cover block" />;
};

export const FeedPlannerModal: React.FC = () => {
  const {
    feedPlannerOpen,
    setFeedPlannerOpen,
    projects,
    activeProjectId,
    activeProjectName,
    stories,
    brand,
    canvasFormat,
    assetRevision,
    captionData,
    updateCaptionData,
    switchProject,
    createNewProject,
    showToast,
  } = useStudio();

  const [gridAspect, setGridAspect] = useState<'4:5' | '1:1'>('4:5');
  const [tileOrder, setTileOrder] = useState<string[]>([]);
  const [copiedFull, setCopiedFull] = useState(false);

  const baseTiles = useMemo<FeedTileItem[]>(() => {
    const items: FeedTileItem[] = [];

    // 1. Active project live first slide
    if (stories.length > 0) {
      items.push({
        id: `proj_${activeProjectId || 'active'}`,
        title: activeProjectName,
        story: stories[0],
        brand,
        format: canvasFormat,
        slideCount: stories.length,
        isCurrentProject: true,
        projectId: activeProjectId,
      });
    }

    // 2. Other saved projects
    projects.forEach((p) => {
      if (p.id === activeProjectId || !p.stories?.length) return;
      items.push({
        id: `proj_${p.id}`,
        title: p.name,
        story: p.stories[0],
        brand: p.brand || brand,
        format: p.canvasFormat || 'story-9-16',
        slideCount: p.stories.length,
        isCurrentProject: false,
        projectId: p.id,
      });
    });

    // 3. Fill preview grid up to 9 with extra slides from current project if available
    if (items.length < 9 && stories.length > 1) {
      for (let i = 1; i < stories.length && items.length < 9; i++) {
        items.push({
          id: `slide_${stories[i].id}`,
          title: `${activeProjectName} · ${stories[i].name}`,
          story: stories[i],
          brand,
          format: canvasFormat,
          slideCount: 1,
          isCurrentProject: true,
          projectId: activeProjectId,
        });
      }
    }

    return items.slice(0, 9);
  }, [projects, activeProjectId, activeProjectName, stories, brand, canvasFormat]);

  // Keep tileOrder synced with available tiles
  const orderedTiles = useMemo(() => {
    if (tileOrder.length === 0) return baseTiles;
    const byId = new Map(baseTiles.map((t) => [t.id, t]));
    const result: FeedTileItem[] = [];
    tileOrder.forEach((id) => {
      const found = byId.get(id);
      if (found) {
        result.push(found);
        byId.delete(id);
      }
    });
    byId.forEach((t) => result.push(t));
    return result;
  }, [baseTiles, tileOrder]);

  if (!feedPlannerOpen) return null;

  const moveTile = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= orderedTiles.length) return;
    const ids = orderedTiles.map((t) => t.id);
    [ids[idx], ids[target]] = [ids[target], ids[idx]];
    setTileOrder(ids);
  };

  const fullCaptionText = [captionData.caption.trim(), captionData.hashtags.trim()]
    .filter(Boolean)
    .join('\n\n');

  const charCount = fullCaptionText.length;
  const hashtagCount = (captionData.hashtags.match(/#[^\s#]+/g) || []).length;

  const copyText = async (text: string, label: string) => {
    if (!text.trim()) {
      showToast('Escreva uma legenda ou adicione hashtags primeiro.');
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedFull(true);
      showToast(`${label} copiada para a área de transferência!`);
      window.setTimeout(() => setCopiedFull(false), 1800);
    } catch {
      showToast('Não foi possível copiar automaticamente.');
    }
  };

  const logoUrl = brand.logoAssetId ? assetStore.getDataUrl(brand.logoAssetId) : undefined;
  const cleanHandle = (brand.handle || '@seu.usuario').replace(/^@/, '');
  const emptySlotCount = Math.max(0, 9 - orderedTiles.length);

  return (
    <div
      onClick={() => setFeedPlannerOpen(false)}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92vh] studio-panel rounded-2xl border border-white/15 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl accent-grad flex items-center justify-center text-white shrink-0">
              <Grid3x3 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                Planejador de Feed 3×3 & Legendas
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Simule a harmonia visual do seu perfil e salve a legenda + hashtags de cada projeto
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setFeedPlannerOpen(false)}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition shrink-0"
            aria-label="Fechar planejador"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Two-column Body */}
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
          {/* LEFT: Instagram Profile & 3×3 Grid Simulator */}
          <div className="lg:col-span-6 p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Grid3x3 className="w-3.5 h-3.5 text-[#845EF7]" />
                Prévia do Perfil no Instagram
              </span>
              <div className="flex items-center bg-[#090D18] border border-white/10 rounded-lg p-0.5 text-[10.5px]">
                <button
                  type="button"
                  onClick={() => setGridAspect('4:5')}
                  className={`px-2 py-0.5 rounded-md font-bold transition ${
                    gridAspect === '4:5' ? 'bg-[#845EF7] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  4:5 Novo
                </button>
                <button
                  type="button"
                  onClick={() => setGridAspect('1:1')}
                  className={`px-2 py-0.5 rounded-md font-bold transition ${
                    gridAspect === '1:1' ? 'bg-[#845EF7] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  1:1 Quadrado
                </button>
              </div>
            </div>

            {/* Simulated IG Mobile Profile Frame */}
            <div className="rounded-2xl bg-[#070A13] border border-white/10 overflow-hidden shadow-xl max-w-[420px] mx-auto">
              {/* Profile Header */}
              <div className="p-3.5 space-y-2.5 border-b border-white/10">
                <div className="flex items-center gap-3.5">
                  <div className="p-0.5 rounded-full bg-gradient-to-tr from-[#F59E0B] via-[#FF6B8B] to-[#845EF7] shrink-0">
                    <div className="w-14 h-14 rounded-full bg-[#0E1322] border-2 border-[#070A13] flex items-center justify-center overflow-hidden">
                      {logoUrl ? (
                        <img src={logoUrl} alt="Avatar" className="w-full h-full object-contain p-1.5" />
                      ) : (
                        <span className="text-lg font-extrabold text-white">
                          {cleanHandle.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-extrabold text-white truncate">@{cleanHandle}</div>
                    <div className="grid grid-cols-3 gap-2 mt-1.5 text-center">
                      <div>
                        <div className="text-xs font-extrabold text-white font-mono">{projects.length}</div>
                        <div className="text-[9.5px] text-slate-400">projetos</div>
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-white font-mono">{stories.length}</div>
                        <div className="text-[9.5px] text-slate-400">slides</div>
                      </div>
                      <div>
                        <div className="text-xs font-extrabold text-white font-mono">3×3</div>
                        <div className="text-[9.5px] text-slate-400">grade</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Editable Bio Preview */}
                <input
                  type="text"
                  value={captionData.bio || ''}
                  onChange={(e) => updateCaptionData({ bio: e.target.value })}
                  placeholder="Bio do perfil (ex: Conteúdo criativo · Design · Bastidores)"
                  className="w-full bg-[#0E1322]/70 border border-white/10 focus:border-[#845EF7] rounded-lg px-2.5 py-1 text-[11px] text-slate-200 placeholder:text-slate-500 outline-none"
                />
              </div>

              {/* 3x3 Feed Grid */}
              <div className="grid grid-cols-3 gap-0.5 bg-white/10 p-0.5">
                {orderedTiles.map((tile, idx) => (
                  <div
                    key={tile.id}
                    onClick={() => {
                      if (tile.projectId && tile.projectId !== activeProjectId) {
                        switchProject(tile.projectId);
                        setFeedPlannerOpen(false);
                      }
                    }}
                    className={`relative group overflow-hidden bg-[#0E1322] cursor-pointer ${
                      gridAspect === '4:5' ? 'aspect-[4/5]' : 'aspect-square'
                    }`}
                    title={`${tile.title} — clique para abrir projeto`}
                  >
                    <FeedGridThumb
                      story={tile.story}
                      brand={tile.brand}
                      format={tile.format}
                      assetRevision={assetRevision}
                    />

                    {/* Carousel multi-slide badge */}
                    {tile.slideCount > 1 && (
                      <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/65 text-[9px] font-bold text-white flex items-center gap-0.5">
                        <Layers className="w-2.5 h-2.5" />
                        {tile.slideCount}
                      </div>
                    )}

                    {/* Current project indicator */}
                    {idx === 0 && tile.isCurrentProject && (
                      <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#845EF7] text-[8.5px] font-extrabold text-white shadow">
                        ATUAL
                      </div>
                    )}

                    {/* Hover reorder overlay */}
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute inset-x-0 bottom-0 p-1 bg-gradient-to-t from-black/85 via-black/50 to-transparent opacity-0 group-hover:opacity-100 transition flex items-center justify-between gap-1"
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTile(idx, -1)}
                        className="p-1 rounded bg-white/15 hover:bg-[#845EF7] text-white disabled:opacity-30 transition"
                        title="Mover para a esquerda na grade"
                      >
                        <ChevronLeft className="w-3 h-3" />
                      </button>
                      <span className="text-[9px] text-white font-semibold truncate">{tile.title}</span>
                      <button
                        type="button"
                        disabled={idx === orderedTiles.length - 1}
                        onClick={() => moveTile(idx, 1)}
                        className="p-1 rounded bg-white/15 hover:bg-[#845EF7] text-white disabled:opacity-30 transition"
                        title="Mover para a direita na grade"
                      >
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}

                {/* Empty Slots to Complete 3×3 */}
                {Array.from({ length: emptySlotCount }).map((_, idx) => (
                  <button
                    key={`empty_${idx}`}
                    type="button"
                    onClick={async () => {
                      await createNewProject(`Post ${projects.length + 1}`);
                      setFeedPlannerOpen(false);
                    }}
                    className={`bg-[#0B1020] hover:bg-slate-800/80 flex flex-col items-center justify-center gap-1 text-slate-600 hover:text-slate-300 transition ${
                      gridAspect === '4:5' ? 'aspect-[4/5]' : 'aspect-square'
                    }`}
                    title="Criar novo projeto para preencher a grade"
                  >
                    <Plus className="w-4 h-4" />
                    <span className="text-[9px] font-semibold">Novo Post</span>
                  </button>
                ))}
              </div>
            </div>

            <p className="text-[11px] text-slate-400 text-center">
              Passe o mouse nos quadrados para reordenar visualmente ou clique em outro projeto para abri-lo.
            </p>
          </div>

          {/* RIGHT: Saved Caption & Hashtags Block */}
          <div className="lg:col-span-6 p-4 sm:p-5 flex flex-col gap-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-100 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#FF6B8B]" />
                Legenda & Hashtags · <span className="text-purple-300">{activeProjectName}</span>
              </span>
              <span
                className={`text-[10.5px] font-mono tabular-nums font-bold ${
                  charCount > 2200 ? 'text-rose-400' : 'text-slate-400'
                }`}
              >
                {charCount} / 2.200
              </span>
            </div>

            {/* Caption Box */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-slate-300 font-semibold">Legenda do Post / Carrossel</label>
                <span className="text-[10px] text-emerald-400 font-semibold">Salva automaticamente</span>
              </div>
              <textarea
                rows={6}
                value={captionData.caption}
                onChange={(e) => updateCaptionData({ caption: e.target.value })}
                placeholder="Escreva a legenda deste projeto aqui... Ela fica salva offline junto com suas artes!"
                className="w-full bg-[#090D18] border border-white/15 focus:border-[#845EF7] rounded-xl p-3 text-xs text-white leading-relaxed outline-none resize-y"
              />
              {/* Quick CTA Chips */}
              <div className="flex flex-wrap gap-1">
                {CAPTION_CTA_SNIPPETS.map((snippet, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      updateCaptionData({
                        caption: captionData.caption.trim()
                          ? `${captionData.caption.trim()}\n\n${snippet}`
                          : snippet,
                      })
                    }
                    className="px-2 py-1 rounded-lg bg-slate-800/90 hover:bg-[#845EF7]/30 border border-white/10 text-[10px] text-slate-300 hover:text-white flex items-center gap-1 transition"
                  >
                    <Sparkles className="w-2.5 h-2.5 text-[#FF6B8B]" />+ CTA {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            {/* Hashtags Box */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-slate-300 font-semibold flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5 text-[#845EF7]" />
                  Bloco de Hashtags
                </label>
                <span
                  className={`text-[10.5px] font-mono tabular-nums font-semibold ${
                    hashtagCount > 30 ? 'text-rose-400' : 'text-slate-400'
                  }`}
                >
                  {hashtagCount} / 30 tags
                </span>
              </div>
              <textarea
                rows={3}
                value={captionData.hashtags}
                onChange={(e) => updateCaptionData({ hashtags: e.target.value })}
                placeholder="#storylab #instagram #criacaodeconteudo ..."
                className="w-full bg-[#090D18] border border-white/15 focus:border-[#845EF7] rounded-xl p-3 text-xs text-purple-200 leading-relaxed outline-none resize-y"
              />

              {/* Quick Hashtag Packs */}
              <div className="space-y-1">
                <span className="text-[10.5px] text-slate-400 block">Inserir pacote rápido:</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {HASHTAG_PACKS.map((pk) => (
                    <button
                      key={pk.label}
                      type="button"
                      onClick={() =>
                        updateCaptionData({
                          hashtags: captionData.hashtags.trim()
                            ? `${captionData.hashtags.trim()} ${pk.tags}`
                            : pk.tags,
                        })
                      }
                      className="px-2.5 py-1.5 rounded-lg bg-[#0B1020] hover:bg-slate-800 border border-white/10 text-[10.5px] font-semibold text-slate-200 text-left truncate transition"
                    >
                      + {pk.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Copy Action Footer */}
            <div className="mt-auto pt-2 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={() => copyText(fullCaptionText, 'Legenda completa + hashtags')}
                className="w-full py-2.5 px-4 rounded-xl accent-grad hover:opacity-95 text-white font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#845EF7]/25 transition"
              >
                {copiedFull ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedFull ? 'Copiado! Pronto para colar no Instagram' : 'Copiar Legenda + Hashtags'}</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => copyText(captionData.caption, 'Legenda')}
                  className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-semibold transition"
                >
                  Copiar Só Legenda
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateCaptionData({ caption: '', hashtags: '' });
                    showToast('Legenda e hashtags limpas.');
                  }}
                  className="py-2 px-3 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 border border-white/10 text-slate-400 hover:text-rose-200 font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Limpar Bloco
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
