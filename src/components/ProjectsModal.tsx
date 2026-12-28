import React, { useState } from 'react';
import {
  Check,
  Copy,
  CopyPlus,
  FileDown,
  FileUp,
  FolderKanban,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useStudio } from '../store/useStudioStore';

function formatRelativeDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return 'Agora';
  }
}

export const ProjectsModal: React.FC = () => {
  const {
    projects,
    activeProjectId,
    projectsModalOpen,
    setProjectsModalOpen,
    setReuseModalProjectId,
    createNewProject,
    switchProject,
    duplicateProject,
    renameProject,
    deleteProject,
    exportCurrentProjectJson,
    importProjectJson,
    exportFullBackupJson,
    importFullBackupJson,
  } = useStudio();

  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [creating, setCreating] = useState(false);

  if (!projectsModalOpen) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      await createNewProject(newName);
      setNewName('');
    } finally {
      setCreating(false);
    }
  };

  const commitRename = async () => {
    if (editingId && draftName.trim()) {
      await renameProject(editingId, draftName);
    }
    setEditingId(null);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await importFullBackupJson(file);
    e.target.value = '';
  };

  const handleImportProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ok = await importProjectJson(file);
    e.target.value = '';
    if (ok) setProjectsModalOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      onClick={() => setProjectsModalOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Biblioteca de Projetos e Backup"
    >
      <div
        className="w-full max-w-xl studio-panel rounded-2xl border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl accent-grad flex items-center justify-center text-white shrink-0">
              <FolderKanban className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                Meus Projetos & Campanhas
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Gerencie projetos, exporte campanhas e faça backup local em JSON
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setProjectsModalOpen(false)}
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Create New Project + Backup Actions */}
        <div className="p-4 border-b border-white/10 space-y-3 bg-[#090D18]/60">
          <form onSubmit={handleCreate} className="flex items-center gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nome da nova campanha ou cliente..."
              className="flex-1 bg-[#0B1020] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-[#845EF7]"
            />
            <button
              type="submit"
              disabled={creating}
              className="px-3.5 py-2 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg shadow-[#845EF7]/25 transition shrink-0 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Novo Projeto</span>
            </button>
          </form>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={exportCurrentProjectJson}
              className="py-2 px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-100 flex items-center justify-center gap-1.5 transition"
              title="Exportar apenas o projeto atualmente aberto com seus assets"
            >
              <FileDown className="w-3.5 h-3.5 text-[#845EF7]" />
              <span>Exportar Projeto Atual</span>
            </button>

            <label className="py-2 px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer transition"
              title="Importar um arquivo .json de projeto individual"
            >
              <FileUp className="w-3.5 h-3.5 text-[#FF6B8B]" />
              <span>Importar Projeto</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportProjectFile}
                className="hidden"
              />
            </label>

            <button
              type="button"
              onClick={exportFullBackupJson}
              className="py-2 px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-100 flex items-center justify-center gap-1.5 transition"
              title="Exportar backup completo contendo todos os projetos, figurinhas e assets"
            >
              <FileDown className="w-3.5 h-3.5 text-emerald-400" />
              <span>Backup Geral (.json)</span>
            </button>

            <label className="py-2 px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer transition"
              title="Restaurar backup geral com prévia e confirmação"
            >
              <FileUp className="w-3.5 h-3.5 text-amber-400" />
              <span>Restaurar Backup Geral</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportBackup}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {/* Projects List */}
        <div className="p-4 overflow-y-auto space-y-2 flex-1">
          {projects.map((proj) => {
            const isActive = proj.id === activeProjectId;
            const isEditing = editingId === proj.id;
            return (
              <div
                key={proj.id}
                onClick={async () => {
                  if (!isEditing && !isActive) {
                    const ok = await switchProject(proj.id);
                    if (ok) setProjectsModalOpen(false);
                  }
                }}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition ${
                  isActive
                    ? 'bg-[#845EF7]/15 border-[#845EF7] cursor-default'
                    : 'bg-[#0B1020]/80 border-white/10 hover:border-white/25 hover:bg-slate-800/70 cursor-pointer'
                }`}
              >
                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitRename();
                      }}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1.5"
                    >
                      <input
                        autoFocus
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={commitRename}
                        className="flex-1 bg-black/50 border border-[#845EF7] rounded-lg px-2 py-1 text-xs text-white outline-none"
                      />
                      <button
                        type="submit"
                        className="p-1 rounded-lg bg-[#845EF7] text-white"
                        title="Salvar nome"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white truncate">
                          {proj.name}
                        </span>
                        {isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-[#845EF7] text-[9.5px] font-bold text-white uppercase tracking-wide shrink-0">
                            Ativo
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
                        <span className="tabular-nums">
                          {proj.stories.length}{' '}
                          {proj.stories.length === 1 ? 'Story' : 'Stories'}
                        </span>
                        <span className="opacity-40">•</span>
                        <span>{proj.brand?.handle || '@seu.usuario'}</span>
                        <span className="opacity-40">•</span>
                        <span>{formatRelativeDate(proj.updatedAt)}</span>
                      </div>
                    </>
                  )}
                </div>

                {/* Actions */}
                <div
                  className="flex items-center gap-1 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  {!isActive && (
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await switchProject(proj.id);
                        if (ok) setProjectsModalOpen(false);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#845EF7]/25 hover:bg-[#845EF7] text-[11px] font-bold text-white transition"
                    >
                      Abrir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditingId(proj.id);
                      setDraftName(proj.name);
                    }}
                    title="Renomear projeto"
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setReuseModalProjectId(proj.id)}
                    title="Reutilizar arte (criar cópia completa ou de páginas selecionadas)"
                    data-testid={`reuse-project-btn-${proj.id}`}
                    className="px-2 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/30 text-[11px] font-bold text-emerald-200 flex items-center gap-1 transition"
                  >
                    <CopyPlus className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Reutilizar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateProject(proj.id)}
                    title="Duplicar projeto"
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {projects.length > 1 && (
                    <button
                      type="button"
                      onClick={() => deleteProject(proj.id)}
                      title="Excluir projeto"
                      className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
