import React from 'react';
import { AlertTriangle, FileCheck, X } from 'lucide-react';
import { useStudio } from '../store/useStudioStore';

export const RestoreConfirmModal: React.FC = () => {
  const { pendingRestoreBackup, confirmRestoreFullBackup, cancelRestoreFullBackup } = useStudio();

  if (!pendingRestoreBackup) return null;

  const { fileName, summary } = pendingRestoreBackup;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      onClick={cancelRestoreFullBackup}
      role="dialog"
      aria-modal="true"
      aria-label="Confirmar Restauração de Backup"
    >
      <div
        className="w-full max-w-md studio-panel rounded-2xl border border-white/15 shadow-2xl overflow-hidden flex flex-col p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                Confirmar Restauração de Dados
              </h2>
              <p className="text-[11px] text-slate-400 truncate">{fileName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={cancelRestoreFullBackup}
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs text-slate-200">
          <p className="leading-relaxed">
            O arquivo selecionado foi validado com sucesso. Abaixo está o resumo do conteúdo que será restaurado para o seu StudioLabPro:
          </p>

          <div className="p-3.5 rounded-xl bg-[#090D18] border border-white/10 space-y-2 font-mono text-[11px]">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Projetos / Campanhas:</span>
              <span className="font-bold text-white">{summary.projectsCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Total de Stories:</span>
              <span className="font-bold text-white">{summary.storiesCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Figurinhas Salvas:</span>
              <span className="font-bold text-white">{summary.stickersCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Templates de Usuário:</span>
              <span className="font-bold text-white">{summary.templatesCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Assets e Imagens:</span>
              <span className="font-bold text-white">{summary.assetsCount}</span>
            </div>
          </div>

          <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 p-2.5 rounded-xl leading-snug">
            Atenção: A restauração atualizará sua biblioteca de projetos e mídias locais.
          </p>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={cancelRestoreFullBackup}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmRestoreFullBackup}
            className="px-4 py-2 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white shadow-lg shadow-[#845EF7]/25 flex items-center gap-1.5 transition"
          >
            <FileCheck className="w-4 h-4" />
            <span>Confirmar e Restaurar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
