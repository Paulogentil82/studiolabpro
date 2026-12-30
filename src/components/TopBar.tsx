import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  CopyPlus,
  Download,
  FolderArchive,
  FolderKanban,
  GalleryHorizontalEnd,
  Grid3x3,
  Layers,
  LayoutGrid,
  LayoutTemplate,
  Palette,
  Pencil,
  Plus,
  Redo2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  SplitSquareHorizontal,
  Trophy,
  Undo2,
  X,
  Zap,
} from 'lucide-react';
import { runStoryAudit } from '../canvasEngine/paletteAndAudit';
import { useStudio } from '../store/useStudioStore';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  onOpenMobileLayers: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({ onOpenMobileLayers }) => {
  const {
    stories,
    currentStory,
    currentStoryId,
    selectStory,
    addStory,
    duplicateStory,
    renameStory,
    deleteStory,
    canUndo,
    canRedo,
    undo,
    redo,
    exportStoryHD,
    exportAllStoriesZip,
    exportCarouselStripPng,
    exportMultiFormatZip,
    canvasFormat,
    canvasFormatSpec,
    brand,
    captionData,
    autoFixStoryAudit,
    setStoryPreviewOpen,
    setFeedPlannerOpen,
    activeProjectId,
    activeProjectName,
    setProjectsModalOpen,
    setReuseModalProjectId,
    setStyleSyncModalOpen,
    setTemplateLibraryOpen,
    setQuickCreateOpen,
    setExportModalOpen,
    saveStatus,
    saveErrorMessage,
  } = useStudio();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [exportingZip, setExportingZip] = useState(false);
  const [packMenuOpen, setPackMenuOpen] = useState(false);
  const packMenuRef = useRef<HTMLDivElement | null>(null);

  const auditReport = useMemo(
    () => runStoryAudit(currentStory, canvasFormat, brand, captionData),
    [currentStory, canvasFormat, brand, captionData]
  );

  useEffect(() => {
    if (!packMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (packMenuRef.current && !packMenuRef.current.contains(e.target as Node)) {
        setPackMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [packMenuOpen]);

  const startRename = (id: string, currentName: string) => {
    setEditingId(id);
    setDraftName(currentName);
  };

  const commitRename = () => {
    if (editingId && draftName.trim()) {
      renameStory(editingId, draftName);
    }
    setEditingId(null);
  };

  const handleZip = async () => {
    setPackMenuOpen(false);
    setExportingZip(true);
    try {
      await exportAllStoriesZip();
    } finally {
      setExportingZip(false);
    }
  };

  const handleMultiFormatZip = async () => {
    setPackMenuOpen(false);
    setExportingZip(true);
    try {
      await exportMultiFormatZip();
    } finally {
      setExportingZip(false);
    }
  };

  const handleCarouselStrip = () => {
    setPackMenuOpen(false);
    exportCarouselStripPng();
  };

  return (
    <header className="studio-panel z-40 shrink-0 px-2.5 sm:px-4 h-14 flex items-center justify-between gap-2 sm:gap-3 border-b border-white/10">
      {/* Zone 1: Brand + Mobile Layers + Templates/Quick Create */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileLayers}
          className="xl:hidden w-9 h-9 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-white/10 flex items-center justify-center text-slate-200 transition shrink-0"
          title="Abrir Camadas"
          aria-label="Abrir Camadas"
        >
          <Layers className="w-4 h-4" />
        </button>
        <div className="w-8 h-8 rounded-xl accent-grad flex items-center justify-center text-white shadow-lg shadow-[#845EF7]/25 shrink-0 hidden sm:flex">
          <Sparkles className="w-4 h-4" />
        </div>
        <span className="text-sm sm:text-base font-extrabold tracking-tight text-white whitespace-nowrap hidden md:inline">
          StoryLab Studio
        </span>
        <button
          type="button"
          onClick={() => setProjectsModalOpen(true)}
          title="Abrir Biblioteca de Projetos e Backups"
          className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-[#090D18] hover:bg-slate-800 border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5 transition max-w-[115px] sm:max-w-[160px]"
        >
          <FolderKanban className="w-3.5 h-3.5 text-[#845EF7] shrink-0" />
          <span className="truncate">{activeProjectName}</span>
        </button>
        <button
          type="button"
          onClick={() => activeProjectId && setReuseModalProjectId(activeProjectId)}
          title="Reutilizar arte atual (criar cópia independente)"
          data-testid="topbar-reuse-project-btn"
          className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/35 text-xs font-bold text-emerald-200 flex items-center gap-1 transition whitespace-nowrap shrink-0"
        >
          <CopyPlus className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden sm:inline">Reutilizar</span>
        </button>
        <button
          type="button"
          onClick={() => setStyleSyncModalOpen(true)}
          title="Padronizar visual e logo entre páginas"
          data-testid="topbar-style-sync-btn"
          className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/30 border border-purple-400/35 text-xs font-bold text-purple-200 flex items-center gap-1 transition whitespace-nowrap shrink-0"
        >
          <Palette className="w-3.5 h-3.5 text-purple-400" />
          <span className="hidden md:inline">Padronizar</span>
        </button>
        <button
          type="button"
          onClick={() => setTemplateLibraryOpen(true)}
          title="Abrir Biblioteca Visual de Modelos"
          className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-100 flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
        >
          <LayoutTemplate className="w-3.5 h-3.5 text-[#845EF7]" />
          <span className="hidden sm:inline">Modelos</span>
        </button>
        <button
          type="button"
          onClick={() => setQuickCreateOpen(true)}
          title="Criar Story no Modo Rápido"
          className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-[#845EF7]/20 hover:bg-[#845EF7]/35 border border-[#845EF7]/45 text-xs font-bold text-purple-100 flex items-center gap-1 transition whitespace-nowrap shrink-0"
        >
          <Zap className="w-3.5 h-3.5 text-[#A78BFA]" />
          <span className="hidden sm:inline">Criar Rápido</span>
        </button>
        <button
          type="button"
          onClick={() =>
            window.dispatchEvent(
              new CustomEvent('slp:open-quick-create', { detail: { layout: 'ranking-semanal' } })
            )
          }
          title="Abrir Criador de Rankings PH Personal"
          className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/40 text-xs font-bold text-amber-200 flex items-center gap-1 transition whitespace-nowrap shrink-0"
        >
          <Trophy className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden md:inline">Ranking</span>
        </button>
        <button
          type="button"
          onClick={() =>
            window.dispatchEvent(
              new CustomEvent('slp:open-quick-create', { detail: { layout: 'antes-depois' } })
            )
          }
          title="Abrir Criador de Comparativos de Evolução"
          className="px-2 sm:px-2.5 py-1.5 rounded-xl bg-teal-500/15 hover:bg-teal-500/30 border border-teal-400/40 text-xs font-bold text-teal-200 flex items-center gap-1 transition whitespace-nowrap shrink-0"
        >
          <SplitSquareHorizontal className="w-3.5 h-3.5 text-teal-400" />
          <span className="hidden md:inline">Evolução</span>
        </button>
        {saveStatus === 'saving' && (
          <span
            className="text-[10px] text-purple-300 flex items-center gap-1 animate-pulse shrink-0"
            title="Salvando alterações no dispositivo..."
          >
            <span className="w-1.5 h-1.5 rounded-full bg-purple-400"></span>
            <span className="hidden sm:inline">Salvando</span>
          </span>
        )}
        {saveStatus === 'saved' && (
          <span
            className="text-[10px] text-emerald-300 flex items-center gap-1 shrink-0"
            title="Alterações confirmadas no armazenamento local"
          >
            <Check className="w-3 h-3 text-emerald-400" />
            <span className="hidden sm:inline">Salvo</span>
          </span>
        )}
        {saveStatus === 'error' && (
          <span
            className="text-[10px] text-rose-300 flex items-center gap-1 shrink-0 font-semibold"
            title={saveErrorMessage || 'Erro ao salvar no armazenamento local'}
          >
            <AlertTriangle className="w-3 h-3 text-rose-400" />
            <span>Erro ao salvar</span>
          </span>
        )}
      </div>

      {/* Zone 2: Multi-Story Sequencer */}
      <div className="flex-1 min-w-0 flex justify-center">
        <div className="flex items-center bg-[#090D18] border border-white/10 rounded-xl p-1 gap-1 max-w-full overflow-x-auto">
          {stories.map((story) => {
            const active = story.id === currentStoryId;
            const isEditing = editingId === story.id;
            return (
              <div
                key={story.id}
                onClick={() => !isEditing && selectStory(story.id)}
                onDoubleClick={() => startRename(story.id, story.name)}
                className={`group flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer shrink-0 transition whitespace-nowrap ${
                  active
                    ? 'accent-grad text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                {isEditing ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename();
                    }}
                    className="flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      autoFocus
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={commitRename}
                      className="w-24 bg-black/40 text-white text-xs px-1.5 py-0.5 rounded outline-none border border-white/30"
                    />
                    <button type="submit" className="text-white hover:opacity-80" title="Confirmar nome">
                      <Check className="w-3 h-3" />
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="max-w-[110px] truncate">{story.name}</span>
                    {active && (
                      <div className="flex items-center gap-0.5 ml-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startRename(story.id, story.name);
                          }}
                          className="p-0.5 rounded hover:bg-black/20 text-white/90"
                          title="Renomear Story"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            duplicateStory(story.id);
                          }}
                          className="p-0.5 rounded hover:bg-black/20 text-white/90"
                          title="Duplicar Story"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                    {stories.length > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteStory(story.id);
                        }}
                        className="p-0.5 rounded hover:bg-black/25 opacity-75 hover:opacity-100"
                        title="Excluir Story"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={addStory}
            className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1 shrink-0 transition whitespace-nowrap"
            title="Adicionar novo Story à sequência"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Story</span>
          </button>
        </div>
      </div>

      {/* Zone 3: Undo/Redo & Export */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center bg-[#090D18] border border-white/10 rounded-xl p-0.5">
          <button
            type="button"
            onClick={undo}
            disabled={!canUndo}
            title="Desfazer (Ctrl+Z)"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={redo}
            disabled={!canRedo}
            title="Refazer (Ctrl+Y)"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-300 hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setFeedPlannerOpen(true)}
          data-testid="topbar-planner-btn"
          title="Organizar Publicação (Legendas, WhatsApp, Planejamento Manual) e Feed 3×3"
          className="px-2.5 sm:px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-100 flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
        >
          <Grid3x3 className="w-3.5 h-3.5 text-emerald-400" />
          <span className="hidden lg:inline">Publicar</span>
        </button>

        <button
          type="button"
          onClick={() => setStoryPreviewOpen(true)}
          title="Prévia em tela cheia estilo Instagram Stories (P)"
          className="px-2.5 sm:px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-100 flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#845EF7]" />
          <span className="hidden xl:inline">Prévia IG</span>
        </button>

        <PWAInstallButton />

        <div className="relative hidden md:block" ref={packMenuRef}>
          <button
            type="button"
            onClick={() => setPackMenuOpen((v) => !v)}
            disabled={exportingZip}
            title="Checklist de contraste, revisão pré-exportação e pacotes de exportação"
            className="flex px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-200 items-center gap-1.5 transition whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <ShieldCheck
              className={`w-3.5 h-3.5 ${
                auditReport.score >= 85
                  ? 'text-emerald-400'
                  : auditReport.score >= 60
                  ? 'text-amber-400'
                  : 'text-rose-400'
              }`}
            />
            <span>{exportingZip ? 'Gerando .zip...' : `Revisar & Lote (${stories.length})`}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          {packMenuOpen && (
            <div className="absolute right-0 mt-1.5 w-80 studio-panel rounded-2xl p-2.5 border border-white/15 shadow-2xl z-50 space-y-2.5 text-xs">
              {/* Automatic Contrast & Pre-Export Quality Checklist */}
              <div className="p-2.5 rounded-xl bg-[#090D18] border border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                    Checklist Pré-Exportação
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold font-mono ${
                      auditReport.score >= 85
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : auditReport.score >= 60
                        ? 'bg-amber-500/20 text-amber-200'
                        : 'bg-rose-500/20 text-rose-200'
                    }`}
                  >
                    {auditReport.score}% OK
                  </span>
                </div>

                <div className="space-y-1.5">
                  {auditReport.checks.map((ck) => (
                    <div
                      key={ck.id}
                      className="flex items-start justify-between gap-2 text-[10.5px] leading-snug"
                    >
                      <div className="flex items-start gap-1.5 min-w-0">
                        {ck.severity === 'pass' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <AlertTriangle
                            className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                              ck.severity === 'fail' ? 'text-rose-400' : 'text-amber-400'
                            }`}
                          />
                        )}
                        <div className="min-w-0">
                          <span className="block font-bold text-slate-100">{ck.label}</span>
                          <span className="block text-[9.5px] text-slate-400">{ck.detail}</span>
                        </div>
                      </div>
                      {ck.fixAction && ck.fixLabel && (
                        <button
                          type="button"
                          onClick={() => {
                            if (ck.fixAction === 'open-captions') {
                              setPackMenuOpen(false);
                              setFeedPlannerOpen(true);
                            } else if (ck.fixAction === 'fix-contrast' || ck.fixAction === 'fix-safe-zone') {
                              autoFixStoryAudit(ck.fixAction);
                            }
                          }}
                          className="px-2 py-0.5 rounded-md bg-[#845EF7]/25 hover:bg-[#845EF7]/45 border border-[#845EF7]/40 text-[9.5px] font-bold text-purple-100 shrink-0 transition"
                        >
                          {ck.fixLabel}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1 border-t border-white/10 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPackMenuOpen(false);
                    setExportModalOpen(true);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl bg-[#845EF7]/15 hover:bg-[#845EF7]/25 border border-[#845EF7]/30 text-left flex items-start gap-2 transition mb-1"
                >
                  <FolderArchive className="w-4 h-4 text-[#A78BFA] shrink-0 mt-0.5" />
                  <div>
                    <span className="block font-bold text-white">
                      Exportação Organizada
                    </span>
                    <span className="block text-[10px] text-slate-300">
                      Selecionar páginas, prévia, ZIP numerado e compartilhar
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleZip}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 text-left flex items-start gap-2 transition"
                >
                  <FolderArchive className="w-4 h-4 text-[#FF6B8B] shrink-0 mt-0.5" />
                  <div>
                    <span className="block font-bold text-white">
                      Lote Atual .zip ({canvasFormatSpec.shortLabel})
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      Todos os {stories.length} slides em {canvasFormatSpec.width}×{canvasFormatSpec.height}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleMultiFormatZip}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 text-left flex items-start gap-2 transition"
                >
                  <LayoutGrid className="w-4 h-4 text-[#845EF7] shrink-0 mt-0.5" />
                  <div>
                    <span className="block font-bold text-white">Pack Multi-Formato .zip</span>
                    <span className="block text-[10px] text-slate-400">
                      Stories 9:16 + Feed 4:5 adaptados automaticamente
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleCarouselStrip}
                  className="w-full px-2.5 py-2 rounded-xl hover:bg-white/10 text-left flex items-start gap-2 transition"
                >
                  <GalleryHorizontalEnd className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="block font-bold text-white">Carrossel Contínuo (PNG)</span>
                    <span className="block text-[10px] text-slate-400">
                      Faixa panorâmica única ({canvasFormatSpec.width * stories.length}×{canvasFormatSpec.height}px)
                    </span>
                  </div>
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={exportStoryHD}
          title={`Exportar arte atual em PNG HD (${canvasFormatSpec.width}×${canvasFormatSpec.height})`}
          className="px-3.5 py-2 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white shadow-lg shadow-[#845EF7]/25 flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Exportar HD</span>
          <span className="sm:hidden">HD</span>
        </button>
      </div>
    </header>
  );
};
