import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CopyPlus,
  Layers,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudio } from '../store/useStudioStore';
import {
  type CleanableFieldKey,
  inspectReusableProjectFields,
  type ReusePrepMode,
} from '../storage/projectReuse';
import { CANVAS_FORMATS } from '../types/studio';

export const ReuseProjectModal: React.FC = () => {
  const {
    projects,
    activeProjectId,
    stories: activeStories,
    canvasFormat: activeFormat,
    reuseModalProjectId,
    setReuseModalProjectId,
    setProjectsModalOpen,
    reuseProject,
  } = useStudio();

  const sourceProject = useMemo(() => {
    if (!reuseModalProjectId) return null;
    const base = projects.find((p) => p.id === reuseModalProjectId) || null;
    if (!base) return null;
    // When reusing the currently open project, reflect live stories in memory for accurate page list
    if (base.id === activeProjectId) {
      return {
        ...base,
        stories: activeStories,
        canvasFormat: activeFormat,
      };
    }
    return base;
  }, [reuseModalProjectId, projects, activeProjectId, activeStories, activeFormat]);

  const [copyName, setCopyName] = useState('');
  const [pageMode, setPageMode] = useState<'all' | 'select'>('all');
  const [selectedStoryIds, setSelectedStoryIds] = useState<string[]>([]);
  const [prepMode, setPrepMode] = useState<ReusePrepMode>('keep');
  const [cleanFields, setCleanFields] = useState<CleanableFieldKey[]>([]);
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [retryCopyId, setRetryCopyId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!sourceProject) return;
    setCopyName(`${sourceProject.name} (cópia)`);
    setPageMode('all');
    setSelectedStoryIds(sourceProject.stories.map((s) => s.id));
    setPrepMode('keep');
    setCleanFields([]);
    setCreating(false);
    setErrorMsg(null);
    setRetryCopyId(undefined);
  }, [sourceProject?.id]);

  const effectiveSelectedIds = useMemo(() => {
    if (!sourceProject) return [];
    if (pageMode === 'all') return sourceProject.stories.map((s) => s.id);
    return sourceProject.stories
      .filter((s) => selectedStoryIds.includes(s.id))
      .map((s) => s.id);
  }, [sourceProject, pageMode, selectedStoryIds]);

  const inspection = useMemo(() => {
    if (!sourceProject) return null;
    return inspectReusableProjectFields(sourceProject.stories, effectiveSelectedIds);
  }, [sourceProject, effectiveSelectedIds]);

  if (!reuseModalProjectId || !sourceProject || !inspection) return null;

  const formatMeta = CANVAS_FORMATS.find((f) => f.id === (sourceProject.canvasFormat || 'story-9-16'));

  const toggleStory = (storyId: string) => {
    setSelectedStoryIds((prev) =>
      prev.includes(storyId) ? prev.filter((id) => id !== storyId) : [...prev, storyId]
    );
  };

  const toggleCleanField = (key: CleanableFieldKey) => {
    setCleanFields((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleConfirm = async (openAfterCreate: boolean) => {
    if (creating) return;
    if (effectiveSelectedIds.length === 0) {
      setErrorMsg('Selecione pelo menos 1 página para copiar.');
      return;
    }

    setCreating(true);
    setErrorMsg(null);
    try {
      const res = await reuseProject(sourceProject.id, {
        name: copyName.trim() || `${sourceProject.name} (cópia)`,
        selectedStoryIds: effectiveSelectedIds,
        prepMode,
        cleanFields: prepMode === 'clean-selected' ? cleanFields : [],
        openAfterCreate,
        existingCopyId: retryCopyId,
      });

      if (!res.ok) {
        if (res.incompleteCopyId) {
          setRetryCopyId(res.incompleteCopyId);
        }
        setErrorMsg(res.error || 'Não foi possível concluir a cópia.');
        return;
      }

      setReuseModalProjectId(null);
      if (openAfterCreate) {
        setProjectsModalOpen(false);
      }
    } finally {
      setCreating(false);
    }
  };

  const hasAnyCleanable = inspection.cleanableFields.some((f) => f.matchedCount > 0);

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !creating && setReuseModalProjectId(null)}
      role="dialog"
      aria-modal="true"
      aria-label="Reutilizar Arte ou Projeto"
      data-testid="reuse-project-modal"
    >
      <div
        className="w-full sm:max-w-lg studio-panel rounded-t-2xl sm:rounded-2xl border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl accent-grad flex items-center justify-center text-white shrink-0">
              <CopyPlus className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                Reutilizar Arte (Criar Cópia)
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Origem: <span className="text-slate-200 font-semibold">{sourceProject.name}</span> •{' '}
                {formatMeta?.label || 'Story 9:16'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={creating}
            onClick={() => setReuseModalProjectId(null)}
            className="w-9 h-9 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition disabled:opacity-40"
            aria-label="Fechar reutilização"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-200">
            O projeto original <strong>{sourceProject.name}</strong> será preservado sem alterações.
            A nova cópia é independente.
          </div>

          {/* Copy Name */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
              Nome da nova cópia
            </label>
            <input
              type="text"
              value={copyName}
              onChange={(e) => setCopyName(e.target.value)}
              disabled={creating}
              placeholder="Ex.: Ranking Semanal - Nova Semana"
              data-testid="reuse-copy-name-input"
              className="w-full min-h-[42px] bg-[#0B1020] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#845EF7]"
            />
          </div>

          {/* Pages Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#845EF7]" />
                Páginas para copiar ({effectiveSelectedIds.length}/{sourceProject.stories.length})
              </span>
              <div className="flex items-center gap-1 bg-[#090D18] p-1 rounded-lg border border-white/10">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setPageMode('all')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    pageMode === 'all'
                      ? 'bg-[#845EF7] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Projeto inteiro
                </button>
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setPageMode('select')}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition ${
                    pageMode === 'select'
                      ? 'bg-[#845EF7] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Escolher páginas
                </button>
              </div>
            </div>

            {pageMode === 'select' && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto p-2 rounded-xl bg-[#090D18]/80 border border-white/10">
                {sourceProject.stories.map((story, idx) => {
                  const checked = selectedStoryIds.includes(story.id);
                  return (
                    <label
                      key={story.id}
                      className={`flex items-center justify-between gap-2 p-2 rounded-lg border cursor-pointer transition min-h-[40px] ${
                        checked
                          ? 'bg-[#845EF7]/15 border-[#845EF7]/60 text-white'
                          : 'bg-[#0B1020]/60 border-white/10 text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleStory(story.id)}
                          disabled={creating}
                          className="accent-[#845EF7] w-4 h-4 shrink-0"
                        />
                        <span className="text-xs font-semibold truncate">
                          {idx + 1}. {story.name}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0 tabular-nums">
                        {story.layers.length} camadas
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          {/* Prepare for New Week */}
          <div className="space-y-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
              Preparar para nova semana (opcional)
            </span>

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                disabled={creating}
                onClick={() => setPrepMode('keep')}
                data-testid="reuse-prep-keep"
                className={`text-left p-3 rounded-xl border transition min-h-[44px] ${
                  prepMode === 'keep'
                    ? 'bg-[#845EF7]/15 border-[#845EF7] text-white'
                    : 'bg-[#0B1020]/80 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold">Manter todos os dados como estão</span>
                  {prepMode === 'keep' && <Check className="w-4 h-4 text-[#A78BFA] shrink-0" />}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Preserva todos os textos, fotos, enquadramentos, filtros e logo para você editar manualmente.
                </p>
              </button>

              <button
                type="button"
                disabled={creating}
                onClick={() => setPrepMode('clean-selected')}
                data-testid="reuse-prep-clean"
                className={`text-left p-3 rounded-xl border transition min-h-[44px] ${
                  prepMode === 'clean-selected'
                    ? 'bg-[#845EF7]/15 border-[#845EF7] text-white'
                    : 'bg-[#0B1020]/80 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Limpar campos identificados com segurança
                  </span>
                  {prepMode === 'clean-selected' && (
                    <Check className="w-4 h-4 text-[#A78BFA] shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Limpa somente campos estruturados que você escolher abaixo, sem apagar textos personalizados ou fotos.
                </p>
              </button>
            </div>

            {prepMode === 'clean-selected' && (
              <div className="p-3 rounded-xl bg-[#090D18]/90 border border-white/10 space-y-2">
                {!hasAnyCleanable ? (
                  <p className="text-[11px] text-amber-200">
                    Nenhum campo estruturado (período, nomes/valores de ranking ou observações) foi identificado com segurança nestas páginas. Todos os {inspection.preservedTextCount} textos e {inspection.photoCount} elementos de foto serão preservados para edição manual.
                  </p>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      {inspection.cleanableFields.map((field) => {
                        const disabled = field.matchedCount === 0 || creating;
                        const checked = cleanFields.includes(field.key);
                        return (
                          <label
                            key={field.key}
                            className={`flex items-start gap-2.5 p-2 rounded-lg border transition ${
                              disabled
                                ? 'opacity-45 bg-[#0B1020]/40 border-white/5 cursor-not-allowed'
                                : checked
                                  ? 'bg-amber-500/10 border-amber-400/50 cursor-pointer'
                                  : 'bg-[#0B1020]/70 border-white/10 cursor-pointer hover:border-white/25'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={disabled}
                              onChange={() => toggleCleanField(field.key)}
                              data-testid={`reuse-clean-field-${field.key}`}
                              className="accent-amber-400 w-4 h-4 mt-0.5 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-white">
                                  {field.label}
                                </span>
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300 tabular-nums shrink-0">
                                  {field.matchedCount} encontrado(s)
                                </span>
                              </div>
                              <p className="text-[10.5px] text-slate-400 mt-0.5">
                                {field.description}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                    <p className="text-[10.5px] text-slate-400">
                      Preservados automaticamente: fotos/molduras ({inspection.photoCount}), posições do ranking, logo e {inspection.preservedTextCount} texto(s) personalizado(s) sem identificação automática segura.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              data-testid="reuse-error-banner"
              className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="p-4 border-t border-white/10 bg-[#090D18]/90 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={creating}
            onClick={() => setReuseModalProjectId(null)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={creating}
            onClick={() => handleConfirm(false)}
            data-testid="reuse-save-only-btn"
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-semibold text-white transition disabled:opacity-50"
          >
            {creating ? 'Salvando...' : 'Salvar cópia'}
          </button>
          <button
            type="button"
            disabled={creating}
            onClick={() => handleConfirm(true)}
            data-testid="reuse-create-and-open-btn"
            className="min-h-[42px] px-4 py-2 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white shadow-lg shadow-[#845EF7]/25 transition disabled:opacity-50"
          >
            {creating ? 'Criando cópia...' : 'Criar cópia e abrir'}
          </button>
        </div>
      </div>
    </div>
  );
};
