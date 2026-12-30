import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Eye,
  FilePlus2,
  FolderPlus,
  Layers,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { storyHasContent } from '../canvasEngine/templates';
import { assetStore } from '../storage/indexedDB';
import {
  getTemplateFormat,
  getTemplatePageCount,
  inspectPersonalTemplateFields,
  PERSONAL_TEMPLATE_CATEGORIES,
} from '../storage/personalTemplates';
import type { CleanableFieldKey, ReusePrepMode } from '../storage/projectReuse';
import { useStudio } from '../store/useStudioStore';
import { CanvasFormatId, getCanvasFormatSpec, UserTemplate } from '../types/studio';

const normalizeSearch = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export interface PersonalTemplatesSectionProps {
  searchQuery: string;
  formatFilter: 'all' | 'story-9-16' | 'feed-4-5' | 'post-1-1';
  onResetFilters: () => void;
  onCloseLibrary: () => void;
}

export const PersonalTemplatesSection: React.FC<PersonalTemplatesSectionProps> = ({
  searchQuery,
  formatFilter,
  onResetFilters,
  onCloseLibrary,
}) => {
  const {
    userTemplates,
    stories,
    currentStory,
    canvasFormat,
    setSaveTemplateModalOpen,
    renameUserTemplate,
    deleteUserTemplate,
    applyUserTemplate,
  } = useStudio();

  const [previewTpl, setPreviewTpl] = useState<UserTemplate | null>(null);
  const [renameTarget, setRenameTarget] = useState<UserTemplate | null>(null);
  const [renameName, setRenameName] = useState('');
  const [renameCategory, setRenameCategory] = useState('PH Personal');
  const [renameDesc, setRenameDesc] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);
  const [renameError, setRenameError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<UserTemplate | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [reuseTarget, setReuseTarget] = useState<UserTemplate | null>(null);
  const [prepMode, setPrepMode] = useState<ReusePrepMode>('keep');
  const [cleanFields, setCleanFields] = useState<CleanableFieldKey[]>([]);
  const [excludedLayerIds, setExcludedLayerIds] = useState<string[]>([]);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [retryProjectId, setRetryProjectId] = useState<string | undefined>(undefined);

  const currentHasContent = stories.length > 1 || storyHasContent(currentStory);
  const curFormatSpec = getCanvasFormatSpec(canvasFormat);

  const visiblePersonalTemplates = useMemo(() => {
    let base = userTemplates;
    if (formatFilter !== 'all') {
      const targetFmt: CanvasFormatId =
        formatFilter === 'post-1-1' ? 'post-1-1' : formatFilter;
      base = base.filter((t) => getTemplateFormat(t) === targetFmt);
    }
    const q = normalizeSearch(searchQuery.trim());
    if (!q) return base;
    return base.filter((t) => {
      const fmtSpec = getCanvasFormatSpec(getTemplateFormat(t));
      const haystack = normalizeSearch(
        [
          t.name,
          t.category || '',
          t.description || '',
          fmtSpec.label,
          fmtSpec.shortLabel,
          `${getTemplatePageCount(t)} paginas`,
        ].join(' ')
      );
      return haystack.includes(q);
    });
  }, [userTemplates, formatFilter, searchQuery]);

  const inspection = useMemo(() => {
    if (!reuseTarget) return null;
    return inspectPersonalTemplateFields(reuseTarget);
  }, [reuseTarget]);

  const previewCleanItems = useMemo(() => {
    if (!inspection || prepMode !== 'clean-selected' || cleanFields.length === 0) return [];
    const catSet = new Set(cleanFields);
    return inspection.matchedItems.filter((item) => catSet.has(item.key));
  }, [inspection, prepMode, cleanFields]);

  const selectedCleanLayerIds = useMemo(() => {
    const excluded = new Set(excludedLayerIds);
    return previewCleanItems
      .filter((item) => !excluded.has(item.layerId))
      .map((item) => item.layerId);
  }, [previewCleanItems, excludedLayerIds]);

  const openReuseDialog = (tpl: UserTemplate) => {
    setPreviewTpl(null);
    setReuseTarget(tpl);
    setPrepMode('keep');
    setCleanFields([]);
    setExcludedLayerIds([]);
    setConfirmReplace(false);
    setApplying(false);
    setApplyError(null);
    setRetryProjectId(undefined);
  };

  const openRenameDialog = (tpl: UserTemplate) => {
    setRenameTarget(tpl);
    setRenameName(tpl.name);
    setRenameCategory(tpl.category || 'PH Personal');
    setRenameDesc(tpl.description || '');
    setRenameSaving(false);
    setRenameError(null);
  };

  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || renameSaving) return;
    setRenameSaving(true);
    setRenameError(null);
    try {
      const res = await renameUserTemplate(renameTarget.id, renameName, {
        category: renameCategory,
        description: renameDesc,
      });
      if (!res.ok) {
        setRenameError(res.error || 'Não foi possível renomear o modelo.');
        return;
      }
      setRenameTarget(null);
    } finally {
      setRenameSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await deleteUserTemplate(deleteTarget.id);
      if (!res.ok) {
        setDeleteError(res.error || 'Não foi possível excluir o modelo.');
        return;
      }
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const toggleCleanField = (key: CleanableFieldKey) => {
    if (!inspection) return;
    setCleanFields((prev) => {
      if (prev.includes(key)) {
        return prev.filter((k) => k !== key);
      }
      const catLayerIds = new Set(
        inspection.matchedItems.filter((m) => m.key === key).map((m) => m.layerId)
      );
      setExcludedLayerIds((ex) => ex.filter((id) => !catLayerIds.has(id)));
      return [...prev, key];
    });
  };

  const togglePreviewItem = (layerId: string) => {
    setExcludedLayerIds((prev) =>
      prev.includes(layerId) ? prev.filter((id) => id !== layerId) : [...prev, layerId]
    );
  };

  const handleApplyReuse = async (mode: 'new-project' | 'add-pages' | 'replace') => {
    if (!reuseTarget || applying) return;
    if (mode === 'replace' && currentHasContent && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    setApplying(true);
    setApplyError(null);
    try {
      const res = await applyUserTemplate(reuseTarget, {
        mode,
        targetFormat: mode === 'new-project' ? getTemplateFormat(reuseTarget) : canvasFormat,
        prepMode,
        cleanFields: prepMode === 'clean-selected' ? cleanFields : [],
        selectedCleanLayerIds: prepMode === 'clean-selected' ? selectedCleanLayerIds : undefined,
        reuseProjectId: mode === 'new-project' ? retryProjectId : undefined,
      });
      if (!res.ok) {
        if (res.orphanProjectId) {
          setRetryProjectId(res.orphanProjectId);
        }
        setApplyError(res.error || 'Não foi possível aplicar o modelo pessoal.');
        return;
      }
      setReuseTarget(null);
      onCloseLibrary();
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top action banner for Meus Modelos */}
      <div className="p-3 sm:p-4 rounded-2xl bg-[#090D18] border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="min-w-0">
          <h3 className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-1.5">
            <BookmarkPlus className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Modelos Pessoais Reutilizáveis ({visiblePersonalTemplates.length})</span>
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Salve sua página ou sequência completa e crie novas cópias editáveis offline sem alterar o modelo salvo.
          </p>
        </div>
        <button
          type="button"
          data-testid="library-save-personal-tpl-btn"
          onClick={() => setSaveTemplateModalOpen(true)}
          className="min-h-[40px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-extrabold text-slate-950 flex items-center justify-center gap-1.5 shrink-0 shadow transition"
        >
          <BookmarkPlus className="w-4 h-4" />
          <span>Salvar atual como modelo</span>
        </button>
      </div>

      {userTemplates.length === 0 ? (
        <div className="py-12 px-4 flex flex-col items-center justify-center gap-3 text-center rounded-2xl border border-dashed border-white/15 bg-[#090D18]/60">
          <BookmarkPlus className="w-8 h-8 text-emerald-400/80" />
          <p className="text-sm font-semibold text-slate-200">
            Você ainda não salvou nenhum modelo pessoal.
          </p>
          <p className="text-xs text-slate-400 max-w-md">
            Crie uma arte ou sequência no editor e toque em “Salvar atual como modelo” para reutilizá-la nas próximas semanas.
          </p>
        </div>
      ) : visiblePersonalTemplates.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center gap-3 text-center">
          <p className="text-sm font-semibold text-slate-300">
            Nenhum modelo pessoal encontrado{searchQuery ? ` para "${searchQuery}"` : ''} nos filtros atuais.
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="min-h-[40px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white transition"
          >
            Limpar filtros
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          {visiblePersonalTemplates.map((tpl) => {
            const thumb = assetStore.getDataUrl(tpl.thumbnailAssetId);
            const tplFmt = getTemplateFormat(tpl);
            const tplSpec = getCanvasFormatSpec(tplFmt);
            const pageCount = getTemplatePageCount(tpl);
            const formatDiffers = tplFmt !== canvasFormat;

            return (
              <div
                key={tpl.id}
                data-testid={`personal-tpl-card-${tpl.id}`}
                className="group rounded-2xl bg-[#0B1020] hover:bg-slate-800/80 border border-emerald-500/20 hover:border-emerald-400/60 p-2.5 flex flex-col transition"
              >
                <button
                  type="button"
                  onClick={() => openReuseDialog(tpl)}
                  className="w-full rounded-xl overflow-hidden bg-[#070A13] border border-white/10 relative text-left"
                  style={{ aspectRatio: `${tplSpec.width} / ${tplSpec.height}` }}
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={tpl.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-slate-500">
                      Prévia indisponível
                    </div>
                  )}
                  <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
                    <span className="px-1.5 py-0.5 rounded bg-slate-950/85 border border-white/15 text-[9.5px] font-bold text-emerald-200 flex items-center gap-1">
                      <Layers className="w-2.5 h-2.5" />
                      {pageCount} {pageCount === 1 ? 'pág' : 'págs'}
                    </span>
                  </div>
                </button>

                <div className="pt-2.5 min-w-0 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-bold text-emerald-300 truncate">
                      {tpl.category || 'PH Personal'}
                    </span>
                    <span
                      className={`text-[9.5px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                        formatDiffers
                          ? 'bg-sky-500/15 text-sky-200 border border-sky-400/30'
                          : 'bg-white/5 text-slate-300'
                      }`}
                    >
                      {tplSpec.shortLabel}
                    </span>
                  </div>
                  <div className="text-xs font-extrabold text-white truncate mt-0.5">
                    {tpl.name}
                  </div>
                  {tpl.description && (
                    <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5 line-clamp-2">
                      {tpl.description}
                    </div>
                  )}
                </div>

                <div className="pt-2 mt-2 border-t border-white/10 flex items-center gap-1">
                  <button
                    type="button"
                    data-testid={`use-personal-tpl-${tpl.id}`}
                    onClick={() => openReuseDialog(tpl)}
                    className="flex-1 min-h-[34px] px-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/40 text-[11px] font-bold text-emerald-100 flex items-center justify-center gap-1 transition"
                  >
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>Usar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTpl(tpl)}
                    aria-label={`Pré-visualizar ${tpl.name}`}
                    title="Pré-visualizar"
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid={`rename-personal-tpl-${tpl.id}`}
                    onClick={() => openRenameDialog(tpl)}
                    aria-label={`Renomear ${tpl.name}`}
                    title="Renomear"
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    data-testid={`delete-personal-tpl-${tpl.id}`}
                    onClick={() => {
                      setDeleteTarget(tpl);
                      setDeleteError(null);
                    }}
                    aria-label={`Excluir ${tpl.name}`}
                    title="Excluir modelo"
                    className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-rose-500/25 text-slate-300 hover:text-rose-200 flex items-center justify-center shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Preview Dialog */}
      {previewTpl && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label={`Prévia de ${previewTpl.name}`}
        >
          <div className="studio-panel w-full max-w-md max-h-[88vh] rounded-2xl border border-white/15 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10 bg-[#090D18] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-emerald-300">
                  {previewTpl.category || 'PH Personal'}
                </div>
                <h3 className="text-sm font-extrabold text-white truncate">{previewTpl.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTpl(null)}
                aria-label="Fechar prévia do modelo pessoal"
                className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 flex flex-col items-center gap-3 text-xs">
              {assetStore.getDataUrl(previewTpl.thumbnailAssetId) && (
                <img
                  src={assetStore.getDataUrl(previewTpl.thumbnailAssetId)!}
                  alt={previewTpl.name}
                  className="w-full max-w-[240px] rounded-xl border border-white/15 shadow-xl"
                />
              )}
              {previewTpl.description && (
                <p className="text-slate-300 text-center leading-relaxed">{previewTpl.description}</p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-300">
                <span className="px-2 py-0.5 rounded-lg bg-white/5 border border-white/10">
                  Formato: <strong>{getCanvasFormatSpec(getTemplateFormat(previewTpl)).label}</strong>
                </span>
                <span className="px-2 py-0.5 rounded-lg bg-white/5 border border-white/10">
                  Páginas: <strong>{getTemplatePageCount(previewTpl)}</strong>
                </span>
              </div>
            </div>
            <div className="p-3 bg-[#090D18] border-t border-white/10 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewTpl(null)}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={() => openReuseDialog(previewTpl)}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-extrabold text-slate-950 flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Usar este modelo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Dialog */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Renomear modelo pessoal"
        >
          <form
            onSubmit={handleConfirmRename}
            className="studio-panel w-full max-w-md rounded-2xl border border-white/15 shadow-2xl flex flex-col overflow-hidden text-xs"
          >
            <div className="px-4 py-3 border-b border-white/10 bg-[#090D18] flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-white">Editar Modelo Pessoal</h3>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3">
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300 block">Nome</label>
                <input
                  type="text"
                  required
                  data-testid="rename-tpl-input"
                  value={renameName}
                  onChange={(e) => setRenameName(e.target.value)}
                  className="w-full min-h-[40px] bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300 block">Categoria</label>
                <select
                  value={renameCategory}
                  onChange={(e) => setRenameCategory(e.target.value)}
                  className="w-full min-h-[40px] bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
                >
                  {PERSONAL_TEMPLATE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-300 block">Descrição</label>
                <textarea
                  rows={2}
                  value={renameDesc}
                  onChange={(e) => setRenameDesc(e.target.value)}
                  className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400 resize-none"
                />
              </div>
              {renameError && (
                <div role="alert" className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200">
                  {renameError}
                </div>
              )}
            </div>
            <div className="p-3 bg-[#090D18] border-t border-white/10 flex justify-end gap-2">
              <button
                type="button"
                disabled={renameSaving}
                onClick={() => setRenameTarget(null)}
                className="min-h-[38px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 font-semibold text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={renameSaving || !renameName.trim()}
                data-testid="rename-tpl-confirm-btn"
                className="min-h-[38px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 font-extrabold text-slate-950 disabled:opacity-50"
              >
                {renameSaving ? 'Salvando...' : 'Salvar alteração'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          role="alertdialog"
          aria-modal="true"
          aria-label="Confirmar exclusão de modelo pessoal"
        >
          <div className="studio-panel w-full max-w-sm rounded-2xl border border-rose-400/40 shadow-2xl p-4 space-y-3 text-xs">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-sm font-extrabold text-white">Excluir modelo pessoal?</h3>
                <p className="text-slate-300 leading-relaxed">
                  O modelo <strong>“{deleteTarget.name}”</strong> será removido da sua biblioteca local. Projetos já criados a partir dele não serão afetados.
                </p>
              </div>
            </div>
            {deleteError && (
              <div role="alert" className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200">
                {deleteError}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[38px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 font-semibold text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                data-testid="confirm-delete-personal-tpl-btn"
                onClick={handleConfirmDelete}
                className="min-h-[38px] px-4 rounded-xl bg-rose-500 hover:bg-rose-400 font-extrabold text-white disabled:opacity-50"
              >
                {deleting ? 'Excluindo...' : 'Excluir modelo'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reuse Personal Template Dialog */}
      {reuseTarget && inspection && (
        <div
          className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Reutilizar modelo ${reuseTarget.name}`}
        >
          <div className="studio-panel w-full max-w-lg max-h-[92vh] rounded-2xl border border-emerald-400/40 shadow-2xl flex flex-col overflow-hidden text-xs">
            <div className="px-4 py-3 border-b border-white/10 bg-[#090D18] flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-extrabold text-white truncate">
                  Reutilizar: {reuseTarget.name}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Cria uma cópia editável sem alterar o modelo salvo ·{' '}
                  {getTemplatePageCount(reuseTarget)}{' '}
                  {getTemplatePageCount(reuseTarget) === 1 ? 'página' : 'páginas'}
                </p>
              </div>
              <button
                type="button"
                disabled={applying}
                onClick={() => setReuseTarget(null)}
                aria-label="Fechar opções de reutilização"
                className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Aviso de diferença de formato */}
              {getTemplateFormat(reuseTarget) !== canvasFormat && (
                <div
                  data-testid="personal-tpl-format-diff-warning"
                  className="p-3 rounded-xl bg-sky-500/15 border border-sky-400/40 text-sky-100 space-y-1"
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-sky-300 shrink-0" />
                    <span>Formato diferente do projeto atual</span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-sky-100/90">
                    Este modelo foi salvo em{' '}
                    <strong>{getCanvasFormatSpec(getTemplateFormat(reuseTarget)).label}</strong> e o projeto atual está em{' '}
                    <strong>{curFormatSpec.label}</strong>. Ao adicionar ao projeto atual, as páginas serão adaptadas para{' '}
                    {curFormatSpec.shortLabel}; ao criar um novo projeto, o formato original{' '}
                    {getCanvasFormatSpec(getTemplateFormat(reuseTarget)).shortLabel} será mantido.
                  </p>
                </div>
              )}

              {/* Limpeza opcional de campos preenchíveis */}
              <div className="p-3 rounded-xl bg-[#090D18] border border-white/10 space-y-2.5">
                <div className="font-bold text-white">Preparação dos textos da cópia</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPrepMode('keep')}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-left transition ${
                      prepMode === 'keep'
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-white font-bold'
                        : 'bg-[#0B1020] border-white/10 text-slate-300'
                    }`}
                  >
                    Manter todos os textos
                  </button>
                  <button
                    type="button"
                    data-testid="personal-tpl-clean-mode-btn"
                    onClick={() => {
                      setPrepMode('clean-selected');
                      if (cleanFields.length === 0) {
                        const available = inspection.cleanableFields
                          .filter((f) => f.matchedCount > 0)
                          .map((f) => f.key);
                        setCleanFields(available);
                      }
                    }}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-left transition ${
                      prepMode === 'clean-selected'
                        ? 'bg-emerald-500/20 border-emerald-400/60 text-white font-bold'
                        : 'bg-[#0B1020] border-white/10 text-slate-300'
                    }`}
                  >
                    Limpar campos preenchíveis ({inspection.matchedItems.length})
                  </button>
                </div>

                {prepMode === 'clean-selected' && (
                  <div className="space-y-2 pt-1">
                    {inspection.matchedItems.length === 0 ? (
                      <p className="text-[11px] text-slate-400">
                        Nenhuma camada com nome padrão preenchível (Período, Nomes/Valores de Ranking ou Observações) foi detectada. Todos os textos serão preservados.
                      </p>
                    ) : (
                      <>
                        <div className="flex flex-wrap gap-1.5">
                          {inspection.cleanableFields
                            .filter((f) => f.matchedCount > 0)
                            .map((field) => {
                              const active = cleanFields.includes(field.key);
                              return (
                                <button
                                  key={field.key}
                                  type="button"
                                  onClick={() => toggleCleanField(field.key)}
                                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 ${
                                    active
                                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-100'
                                      : 'bg-[#0B1020] border-white/10 text-slate-400'
                                  }`}
                                >
                                  <Check className={`w-3 h-3 ${active ? 'opacity-100' : 'opacity-25'}`} />
                                  <span>
                                    {field.label} ({field.matchedCount})
                                  </span>
                                </button>
                              );
                            })}
                        </div>
                        {previewCleanItems.length > 0 && (
                          <div className="max-h-36 overflow-y-auto space-y-1.5 rounded-lg bg-[#070A13] p-2 border border-white/10">
                            <div className="text-[10px] font-bold text-slate-400 uppercase">
                              Prévia dos textos que serão substituídos:
                            </div>
                            {previewCleanItems.map((item) => {
                              const checked = !excludedLayerIds.includes(item.layerId);
                              return (
                                <label
                                  key={item.layerId}
                                  className="flex items-start gap-2 text-[11px] text-slate-200 cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => togglePreviewItem(item.layerId)}
                                    className="mt-0.5 accent-emerald-500"
                                  />
                                  <span className="min-w-0 flex-1">
                                    <strong className="text-slate-300">{item.layerName}:</strong>{' '}
                                    <span className="line-through text-slate-500">{item.currentText}</span>{' '}
                                    → <span className="text-emerald-300">{item.replacementText}</span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Confirmação explícita de substituição */}
              {confirmReplace && currentHasContent && (
                <div
                  role="alertdialog"
                  className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/50 text-amber-100 space-y-2"
                >
                  <div className="font-extrabold">Confirmar substituição?</div>
                  <p className="text-[11px] leading-relaxed">
                    {getTemplatePageCount(reuseTarget) > 1
                      ? `Todas as ${stories.length} páginas do projeto atual serão substituídas pelas ${getTemplatePageCount(reuseTarget)} páginas deste modelo.`
                      : 'O conteúdo da página atual será substituído por este modelo (você ainda poderá usar Desfazer no editor).'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={applying}
                      data-testid="confirm-replace-personal-tpl-btn"
                      onClick={() => handleApplyReuse('replace')}
                      className="min-h-[36px] px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold"
                    >
                      Sim, substituir agora
                    </button>
                    <button
                      type="button"
                      disabled={applying}
                      onClick={() => setConfirmReplace(false)}
                      className="min-h-[36px] px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                    >
                      Voltar
                    </button>
                  </div>
                </div>
              )}

              {applyError && (
                <div
                  role="alert"
                  data-testid="personal-tpl-apply-error"
                  className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{applyError}</span>
                </div>
              )}
            </div>

            <div className="p-3 bg-[#090D18] border-t border-white/10 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                disabled={applying}
                data-testid="reuse-tpl-new-project-btn"
                onClick={() => handleApplyReuse('new-project')}
                className="min-h-[42px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold flex items-center justify-center gap-1.5 shadow transition disabled:opacity-50"
              >
                <FolderPlus className="w-4 h-4" />
                <span>Criar novo projeto ({getCanvasFormatSpec(getTemplateFormat(reuseTarget)).shortLabel})</span>
              </button>
              <button
                type="button"
                disabled={applying}
                data-testid="reuse-tpl-add-pages-btn"
                onClick={() => handleApplyReuse('add-pages')}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#845EF7] hover:bg-[#7048E8] text-white font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
              >
                <FilePlus2 className="w-4 h-4" />
                <span>Adicionar ao projeto atual ({curFormatSpec.shortLabel})</span>
              </button>
              <button
                type="button"
                disabled={applying}
                data-testid="reuse-tpl-replace-btn"
                onClick={() => handleApplyReuse('replace')}
                className="min-h-[42px] px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/45 text-amber-100 font-bold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
              >
                <span>Substituir atual</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
