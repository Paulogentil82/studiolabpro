import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Grid3x3,
  Hash,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { renderStoryCanvas } from '../canvasEngine/renderer';
import { assetStore } from '../storage/indexedDB';
import { useStudio } from '../store/useStudioStore';
import {
  BrandKit,
  CanvasFormatId,
  EditorialStatus,
  getCanvasFormatSpec,
  StoryDoc,
} from '../types/studio';

const EDITORIAL_STATUS_META: Array<{
  id: EditorialStatus;
  label: string;
  badgeClass: string;
  dotColor: string;
}> = [
  { id: 'rascunho', label: 'Rascunho', badgeClass: 'bg-slate-700/80 text-slate-200 border-slate-500/40', dotColor: '#94A3B8' },
  { id: 'revisao', label: 'Em revisão', badgeClass: 'bg-purple-500/20 text-purple-200 border-purple-400/40', dotColor: '#A855F7' },
  { id: 'pronto', label: 'Pronto', badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40', dotColor: '#38BDF8' },
  { id: 'publicado', label: 'Publicado', badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40', dotColor: '#34D399' },
  { id: 'ideia', label: 'Ideia', badgeClass: 'bg-slate-700/80 text-slate-200 border-slate-500/40', dotColor: '#94A3B8' },
  { id: 'producao', label: 'Produção', badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-400/40', dotColor: '#F59E0B' },
  { id: 'agendado', label: 'Planejado', badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40', dotColor: '#38BDF8' },
];

const MANUAL_PUBLICATION_STATUSES: Array<{ id: EditorialStatus; label: string }> = [
  { id: 'rascunho', label: 'Rascunho' },
  { id: 'revisao', label: 'Em revisão' },
  { id: 'pronto', label: 'Pronto' },
  { id: 'publicado', label: 'Publicado' },
];

const WEEKDAYS_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS_PT = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

function formatYmd(year: number, monthIdx: number, day: number): string {
  const m = String(monthIdx + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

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
    updateProjectSchedule,
    switchProject,
    createNewProject,
    showToast,
  } = useStudio();

  const [plannerTab, setPlannerTab] = useState<'grid' | 'publish' | 'calendar'>('grid');
  const [gridAspect, setGridAspect] = useState<'4:5' | '1:1'>('4:5');
  const [tileOrder, setTileOrder] = useState<string[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);

  const activeProjectRecord = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );

  // Editorial Calendar state
  const today = useMemo(() => new Date(), []);
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [statusFilter, setStatusFilter] = useState<'all' | EditorialStatus>('all');
  const [selectedDayIso, setSelectedDayIso] = useState<string>(() =>
    formatYmd(today.getFullYear(), today.getMonth(), today.getDate())
  );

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

  const copyText = async (text: string, label: string, key = 'full') => {
    if (!text.trim()) {
      showToast(`Preencha "${label}" antes de copiar.`);
      return;
    }
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedKey(key);
      showToast(`${label} copiada para a área de transferência!`);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      showToast('Não foi possível copiar automaticamente.');
    }
  };

  const handleManualSchedulePatch = async (patch: {
    editorialStatus?: EditorialStatus;
    scheduledDate?: string;
    scheduledTime?: string;
  }) => {
    if (!activeProjectId || savingSchedule) return;
    setSavingSchedule(true);
    setScheduleError(null);
    try {
      const res = await updateProjectSchedule(activeProjectId, patch);
      if (!res.ok) {
        setScheduleError(res.error || 'Não foi possível salvar no armazenamento local.');
      }
    } finally {
      setSavingSchedule(false);
    }
  };

  const logoUrl = brand.logoAssetId ? assetStore.getDataUrl(brand.logoAssetId) : undefined;
  const cleanHandle = (brand.handle || '@seu.usuario').replace(/^@/, '');
  const emptySlotCount = Math.max(0, 9 - orderedTiles.length);

  return (
    <div
      onClick={() => setFeedPlannerOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Organizar Publicação e Feed 3×3"
      data-testid="feed-planner-modal"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-2 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[92dvh] studio-panel rounded-2xl border border-white/15 shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-white/10 flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl accent-grad flex items-center justify-center text-white shrink-0">
              {plannerTab === 'calendar' ? (
                <CalendarDays className="w-4 h-4" />
              ) : plannerTab === 'publish' ? (
                <FileText className="w-4 h-4" />
              ) : (
                <Grid3x3 className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                Organizar Publicação &amp; Feed 3×3
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Legendas, WhatsApp, planejamento manual (offline) e simulação do perfil
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <div className="flex items-center bg-[#090D18] border border-white/10 rounded-xl p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setPlannerTab('grid')}
                data-testid="planner-tab-grid"
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition ${
                  plannerTab === 'grid' ? 'bg-[#845EF7] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Grid3x3 className="w-3.5 h-3.5" />
                Feed 3×3
              </button>
              <button
                type="button"
                onClick={() => setPlannerTab('publish')}
                data-testid="planner-tab-publish"
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition ${
                  plannerTab === 'publish' ? 'bg-[#10B981] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Publicação
              </button>
              <button
                type="button"
                onClick={() => setPlannerTab('calendar')}
                data-testid="planner-tab-calendar"
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-bold flex items-center gap-1.5 transition ${
                  plannerTab === 'calendar' ? 'bg-[#FF6B8B] text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                Calendário
              </button>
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
        </div>

        {plannerTab === 'calendar' ? (
          <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/10 text-xs">
            {/* LEFT: Interactive Monthly Editorial Calendar */}
            <div className="lg:col-span-7 p-4 sm:p-5 space-y-3.5">
              {/* Month Navigation + Status Filter */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (calMonth === 0) {
                        setCalMonth(11);
                        setCalYear((y) => y - 1);
                      } else {
                        setCalMonth((m) => m - 1);
                      }
                    }}
                    className="p-1.5 rounded-lg bg-[#090D18] hover:bg-slate-800 border border-white/10 text-slate-200 transition"
                    title="Mês anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-extrabold text-sm text-white min-w-[140px] text-center">
                    {MONTHS_PT[calMonth]} {calYear}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      if (calMonth === 11) {
                        setCalMonth(0);
                        setCalYear((y) => y + 1);
                      } else {
                        setCalMonth((m) => m + 1);
                      }
                    }}
                    className="p-1.5 rounded-lg bg-[#090D18] hover:bg-slate-800 border border-white/10 text-slate-200 transition"
                    title="Próximo mês"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Status Filter Pills */}
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold transition ${
                      statusFilter === 'all' ? 'bg-[#845EF7] text-white' : 'bg-[#090D18] text-slate-400 hover:text-white'
                    }`}
                  >
                    Todos ({projects.length})
                  </button>
                  {EDITORIAL_STATUS_META.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setStatusFilter(st.id)}
                      className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 transition ${
                        statusFilter === st.id
                          ? 'bg-white/15 text-white ring-1 ring-white/30'
                          : 'bg-[#090D18] text-slate-400 hover:text-white'
                      }`}
                    >
                      <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: st.dotColor }} />
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-400 uppercase">
                {WEEKDAYS_PT.map((wd) => (
                  <div key={wd} className="py-1">
                    {wd}
                  </div>
                ))}
              </div>

              {/* Calendar Month Cells */}
              {(() => {
                const firstDayIdx = new Date(calYear, calMonth, 1).getDay();
                const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
                const todayIso = formatYmd(today.getFullYear(), today.getMonth(), today.getDate());
                const filteredProjects =
                  statusFilter === 'all'
                    ? projects
                    : projects.filter((p) => (p.editorialStatus || 'producao') === statusFilter);
                const cells: Array<number | null> = [
                  ...Array.from({ length: firstDayIdx }, () => null),
                  ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
                ];

                return (
                  <div className="grid grid-cols-7 gap-1">
                    {cells.map((day, idx) => {
                      if (!day) {
                        return <div key={`blank_${idx}`} className="min-h-[72px] rounded-xl bg-[#070A13]/40" />;
                      }
                      const iso = formatYmd(calYear, calMonth, day);
                      const dayPosts = filteredProjects.filter((p) => p.scheduledDate === iso);
                      const isToday = iso === todayIso;
                      const isSelected = iso === selectedDayIso;

                      return (
                        <div
                          key={iso}
                          onClick={() => setSelectedDayIso(iso)}
                          className={`min-h-[76px] p-1.5 rounded-xl border transition cursor-pointer flex flex-col gap-1 ${
                            isSelected
                              ? 'bg-[#845EF7]/15 border-[#845EF7]'
                              : isToday
                              ? 'bg-[#0E1529] border-emerald-400/50'
                              : 'bg-[#090D18] border-white/10 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span
                              className={`text-[10.5px] font-bold font-mono ${
                                isToday ? 'text-emerald-300' : 'text-slate-300'
                              }`}
                            >
                              {day}
                            </span>
                            {isSelected && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateProjectSchedule(activeProjectId, {
                                    scheduledDate: iso,
                                    editorialStatus: 'agendado',
                                  });
                                }}
                                className="p-0.5 rounded bg-[#845EF7] text-white hover:opacity-90"
                                title={`Agendar "${activeProjectName}" em ${day}/${calMonth + 1}`}
                              >
                                <Plus className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                          <div className="space-y-0.5 overflow-hidden">
                            {dayPosts.slice(0, 2).map((p) => {
                              const meta =
                                EDITORIAL_STATUS_META.find((m) => m.id === (p.editorialStatus || 'producao')) ||
                                EDITORIAL_STATUS_META[1];
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    switchProject(p.id);
                                    setFeedPlannerOpen(false);
                                  }}
                                  className="w-full px-1 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[9px] font-semibold text-white truncate flex items-center gap-1 text-left transition"
                                  title={`${p.name} (${meta.label}) — clique para abrir`}
                                >
                                  <span
                                    className="w-1.5 h-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: meta.dotColor }}
                                  />
                                  <span className="truncate">{p.name}</span>
                                </button>
                              );
                            })}
                            {dayPosts.length > 2 && (
                              <span className="block text-[8.5px] text-slate-400 font-semibold pl-1">
                                +{dayPosts.length - 2} mais
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* RIGHT: All Projects Editorial Schedule & Status Control */}
            <div className="lg:col-span-5 p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-100">Campanhas & Status Editorial</span>
                <button
                  type="button"
                  onClick={() =>
                    updateProjectSchedule(activeProjectId, {
                      scheduledDate: selectedDayIso,
                      editorialStatus: 'agendado',
                    })
                  }
                  className="px-2.5 py-1 rounded-lg accent-grad text-white text-[10.5px] font-bold flex items-center gap-1 transition"
                >
                  <CalendarDays className="w-3 h-3" />
                  Agendar Atual ({selectedDayIso.slice(8, 10)}/{selectedDayIso.slice(5, 7)})
                </button>
              </div>

              <div className="space-y-2 max-h-[430px] overflow-y-auto pr-0.5">
                {projects.map((p) => {
                  const status: EditorialStatus = p.editorialStatus || 'producao';
                  const meta =
                    EDITORIAL_STATUS_META.find((m) => m.id === status) || EDITORIAL_STATUS_META[1];
                  const isCurrent = p.id === activeProjectId;
                  return (
                    <div
                      key={p.id}
                      className={`p-2.5 rounded-xl border space-y-2 transition ${
                        isCurrent
                          ? 'bg-[#845EF7]/15 border-[#845EF7]/50'
                          : 'bg-[#090D18] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-white truncate flex items-center gap-1.5">
                            <span className="truncate">{p.name}</span>
                            {isCurrent && (
                              <span className="px-1.5 py-0.5 rounded bg-[#845EF7] text-[8.5px] font-extrabold text-white">
                                ATUAL
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {p.stories.length} slide(s) · {getCanvasFormatSpec(p.canvasFormat).shortLabel}
                          </span>
                        </div>
                        {!isCurrent && (
                          <button
                            type="button"
                            onClick={() => {
                              switchProject(p.id);
                              setFeedPlannerOpen(false);
                            }}
                            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-bold text-slate-200 shrink-0 transition"
                          >
                            Abrir
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          value={status}
                          onChange={(e) =>
                            updateProjectSchedule(p.id, { editorialStatus: e.target.value as EditorialStatus })
                          }
                          className={`rounded-lg px-2 py-1 text-[10.5px] font-bold border outline-none cursor-pointer ${meta.badgeClass}`}
                        >
                          {EDITORIAL_STATUS_META.map((st) => (
                            <option key={st.id} value={st.id} className="bg-[#0B1020] text-white">
                              {st.label}
                            </option>
                          ))}
                        </select>

                        <input
                          type="date"
                          value={p.scheduledDate || ''}
                          onChange={(e) =>
                            updateProjectSchedule(p.id, { scheduledDate: e.target.value })
                          }
                          className="bg-[#0B1020] border border-white/15 rounded-lg px-2 py-1 text-[10.5px] text-slate-200 font-mono outline-none focus:border-[#845EF7]"
                          title="Data planejada de publicação"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
        /* Two-column Body: Feed 3x3 & Captions */
        <div className="flex-1 min-h-0 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-white/10">
          {/* LEFT: Instagram Profile & 3×3 Grid Simulator */}
          <div className={`${plannerTab === 'publish' ? 'hidden lg:block ' : ''}lg:col-span-6 p-4 sm:p-5 space-y-4`}>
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

          {/* RIGHT: Organizar Conteúdo para Publicação */}
          <div
            data-testid="publication-organizer-panel"
            className="lg:col-span-6 p-4 sm:p-5 flex flex-col gap-3.5 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-slate-100 flex items-center gap-1.5 min-w-0 truncate">
                <FileText className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                <span className="truncate">
                  Publicação · <span className="text-purple-300">{activeProjectName}</span>
                </span>
              </span>
              <span
                className={`text-[10.5px] font-mono tabular-nums font-bold shrink-0 ${
                  charCount > 2200 ? 'text-rose-400' : 'text-slate-400'
                }`}
              >
                {charCount} / 2.200
              </span>
            </div>

            {/* Organizational & Local Storage Notice */}
            <div
              data-testid="pub-local-notice"
              className="p-2.5 rounded-xl bg-sky-500/10 border border-sky-400/25 text-[10.5px] text-sky-100/90 leading-relaxed space-y-0.5"
            >
              <div>
                <strong>Apenas organizacional:</strong> o StudioLabPro não agenda nem publica automaticamente no Instagram ou WhatsApp.
              </div>
              <div className="text-slate-300">
                Os textos e datas ficam salvos apenas no armazenamento local deste navegador (não sincronizam automaticamente entre celular e computador).
              </div>
            </div>

            {/* Manual Planning: Status, Date, Time */}
            <div className="p-3 rounded-xl bg-[#090D18]/85 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-slate-200 uppercase tracking-wider">
                  Planejamento manual
                </span>
                {(activeProjectRecord?.scheduledDate || activeProjectRecord?.scheduledTime) && (
                  <button
                    type="button"
                    disabled={savingSchedule}
                    onClick={() => handleManualSchedulePatch({ scheduledDate: '', scheduledTime: '' })}
                    data-testid="pub-clear-schedule"
                    className="text-[10.5px] text-slate-400 hover:text-white underline font-semibold"
                  >
                    Limpar data e hora
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {MANUAL_PUBLICATION_STATUSES.map((st) => {
                  const isActive = (activeProjectRecord?.editorialStatus || 'rascunho') === st.id;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      disabled={savingSchedule || !activeProjectRecord}
                      onClick={() => handleManualSchedulePatch({ editorialStatus: st.id })}
                      data-testid={`pub-status-${st.id}`}
                      className={`min-h-[36px] px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition ${
                        isActive
                          ? 'bg-[#845EF7]/25 border-[#845EF7] text-white'
                          : 'bg-[#0B1020] border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10.5px] text-slate-400 block">Data prevista (opcional)</span>
                  <input
                    type="date"
                    value={activeProjectRecord?.scheduledDate || ''}
                    disabled={savingSchedule || !activeProjectRecord}
                    onChange={(e) => handleManualSchedulePatch({ scheduledDate: e.target.value })}
                    data-testid="pub-date-input"
                    className="w-full min-h-[38px] bg-[#0B1020] border border-white/15 focus:border-[#845EF7] rounded-lg px-2.5 py-1.5 text-xs text-white font-mono outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[10.5px] text-slate-400 block">Horário previsto (opcional)</span>
                  <input
                    type="time"
                    value={activeProjectRecord?.scheduledTime || ''}
                    disabled={savingSchedule || !activeProjectRecord}
                    onChange={(e) => handleManualSchedulePatch({ scheduledTime: e.target.value })}
                    data-testid="pub-time-input"
                    className="w-full min-h-[38px] bg-[#0B1020] border border-white/15 focus:border-[#845EF7] rounded-lg px-2.5 py-1.5 text-xs text-white font-mono outline-none"
                  />
                </label>
              </div>

              {scheduleError && (
                <div
                  role="alert"
                  data-testid="pub-storage-error"
                  className="p-2 rounded-lg bg-rose-500/15 border border-rose-400/40 text-[11px] text-rose-200"
                >
                  {scheduleError}
                </div>
              )}
            </div>

            {/* Instagram Caption */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-slate-200 font-semibold">Legenda do Instagram</label>
                <button
                  type="button"
                  onClick={() => copyText(captionData.caption, 'Legenda do Instagram', 'ig')}
                  data-testid="pub-copy-ig"
                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[10.5px] font-semibold text-slate-200 flex items-center gap-1 transition"
                >
                  {copiedKey === 'ig' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'ig' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
              <textarea
                rows={4}
                value={captionData.caption}
                onChange={(e) => updateCaptionData({ caption: e.target.value })}
                data-testid="pub-ig-caption"
                placeholder="Escreva a legenda do Instagram aqui (quebras de linha, acentos e emojis são preservados)..."
                className="w-full bg-[#090D18] border border-white/15 focus:border-[#845EF7] rounded-xl p-2.5 text-xs text-white leading-relaxed outline-none resize-y"
              />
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

            {/* WhatsApp Community Message */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-slate-200 font-semibold">Mensagem da comunidade do WhatsApp</label>
                <button
                  type="button"
                  onClick={() =>
                    copyText(captionData.whatsappMessage || '', 'Mensagem do WhatsApp', 'wa')
                  }
                  data-testid="pub-copy-wa"
                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[10.5px] font-semibold text-slate-200 flex items-center gap-1 transition"
                >
                  {copiedKey === 'wa' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'wa' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
              <textarea
                rows={3}
                value={captionData.whatsappMessage || ''}
                onChange={(e) => updateCaptionData({ whatsappMessage: e.target.value })}
                data-testid="pub-wa-message"
                placeholder="Escreva a mensagem separada para a comunidade do WhatsApp..."
                className="w-full bg-[#090D18] border border-white/15 focus:border-[#10B981] rounded-xl p-2.5 text-xs text-white leading-relaxed outline-none resize-y"
              />
            </div>

            {/* Hashtags */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-slate-200 font-semibold flex items-center gap-1">
                  <Hash className="w-3.5 h-3.5 text-[#845EF7]" />
                  Hashtags (opcional)
                  <span
                    className={`ml-1 text-[10px] font-mono tabular-nums ${
                      hashtagCount > 30 ? 'text-rose-400' : 'text-slate-400'
                    }`}
                  >
                    ({hashtagCount}/30)
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => copyText(captionData.hashtags, 'Hashtags', 'tags')}
                  data-testid="pub-copy-tags"
                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[10.5px] font-semibold text-slate-200 flex items-center gap-1 transition"
                >
                  {copiedKey === 'tags' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'tags' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
              <textarea
                rows={2}
                value={captionData.hashtags}
                onChange={(e) => updateCaptionData({ hashtags: e.target.value })}
                data-testid="pub-hashtags"
                placeholder="#treino #phpersonal #consultoria ..."
                className="w-full bg-[#090D18] border border-white/15 focus:border-[#845EF7] rounded-xl p-2.5 text-xs text-purple-200 leading-relaxed outline-none resize-y"
              />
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
                    className="px-2 py-1.5 rounded-lg bg-[#0B1020] hover:bg-slate-800 border border-white/10 text-[10px] font-semibold text-slate-300 text-left truncate transition"
                  >
                    + {pk.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Reference Link */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-slate-200 font-semibold">Link da matéria / referência (opcional)</label>
                <button
                  type="button"
                  onClick={() =>
                    copyText(captionData.referenceLink || '', 'Link de referência', 'link')
                  }
                  data-testid="pub-copy-link"
                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[10.5px] font-semibold text-slate-200 flex items-center gap-1 transition"
                >
                  {copiedKey === 'link' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'link' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
              <input
                type="url"
                value={captionData.referenceLink || ''}
                onChange={(e) => updateCaptionData({ referenceLink: e.target.value })}
                data-testid="pub-ref-link"
                placeholder="https://..."
                className="w-full min-h-[38px] bg-[#090D18] border border-white/15 focus:border-[#845EF7] rounded-xl px-3 py-2 text-xs text-sky-200 outline-none"
              />
            </div>

            {/* Personal Notes */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-slate-200 font-semibold">
                  Observações pessoais (opcional · fora do ZIP por padrão)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    copyText(captionData.personalNotes || '', 'Observações pessoais', 'notes')
                  }
                  data-testid="pub-copy-notes"
                  className="min-h-[30px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[10.5px] font-semibold text-slate-200 flex items-center gap-1 transition"
                >
                  {copiedKey === 'notes' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedKey === 'notes' ? 'Copiado!' : 'Copiar'}</span>
                </button>
              </div>
              <textarea
                rows={2}
                value={captionData.personalNotes || ''}
                onChange={(e) => updateCaptionData({ personalNotes: e.target.value })}
                data-testid="pub-personal-notes"
                placeholder="Lembretes internos sobre este post (não entram no pacote ZIP sem sua marcação)..."
                className="w-full bg-[#090D18] border border-white/15 focus:border-amber-400/70 rounded-xl p-2.5 text-xs text-amber-100 leading-relaxed outline-none resize-y"
              />
            </div>

            {/* Copy Action Footer */}
            <div className="mt-auto pt-2 border-t border-white/10 space-y-2">
              <button
                type="button"
                onClick={() => copyText(fullCaptionText, 'Legenda completa + hashtags', 'full')}
                data-testid="pub-copy-full"
                className="w-full min-h-[42px] py-2.5 px-4 rounded-xl accent-grad hover:opacity-95 text-white font-bold flex items-center justify-center gap-2 shadow-lg shadow-[#845EF7]/25 transition"
              >
                {copiedKey === 'full' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>
                  {copiedKey === 'full'
                    ? 'Copiado! Pronto para colar no Instagram'
                    : 'Copiar Legenda + Hashtags (Instagram)'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    copyText(captionData.whatsappMessage || '', 'Mensagem do WhatsApp', 'wa-footer')
                  }
                  className="min-h-[38px] py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-semibold transition"
                >
                  {copiedKey === 'wa-footer' ? 'WhatsApp copiado!' : 'Copiar WhatsApp'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateCaptionData({
                      caption: '',
                      hashtags: '',
                      whatsappMessage: '',
                      referenceLink: '',
                      personalNotes: '',
                    });
                    showToast('Textos de publicação limpos.');
                  }}
                  className="min-h-[38px] py-2 px-3 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 border border-white/10 text-slate-400 hover:text-rose-200 font-semibold flex items-center justify-center gap-1.5 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Limpar Textos
                </button>
              </div>
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
};
