import React from 'react';
import { AlertTriangle, Download, FileCheck, Layers, X } from 'lucide-react';
import { useStudio } from '../store/useStudioStore';

export const RestoreConfirmModal: React.FC = () => {
  const {
    pendingRestoreBackup,
    confirmRestoreFullBackup,
    cancelRestoreFullBackup,
    pendingIncompleteExport,
    confirmIncompleteExport,
    cancelIncompleteExport,
  } = useStudio();

  return (
    <>
      {pendingRestoreBackup && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
          onClick={cancelRestoreFullBackup}
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar Restauração de Backup"
        >
          <div
            className="w-full max-w-md studio-panel rounded-2xl border border-white/15 shadow-2xl overflow-hidden flex flex-col p-5 space-y-4 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
                  <Layers className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-white truncate">
                    Confirmar Restauração (Modo Mesclar)
                  </h2>
                  <p className="text-[11px] text-slate-400 truncate">
                    {pendingRestoreBackup.fileName}
                  </p>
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
                Arquivo validado. A restauração será feita em{' '}
                <strong className="text-emerald-300">modo mesclar</strong>: seus{' '}
                <strong className="text-white">
                  {pendingRestoreBackup.existingProjectsCount} projeto(s) existentes serão preservados
                </strong>{' '}
                e os itens abaixo serão adicionados à biblioteca.
              </p>

              <div className="p-3.5 rounded-xl bg-[#090D18] border border-white/10 space-y-2 font-mono text-[11px]">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Projetos no arquivo:</span>
                  <span className="font-bold text-white">
                    {pendingRestoreBackup.summary.projectsCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Total de páginas (Stories):</span>
                  <span className="font-bold text-white">
                    {pendingRestoreBackup.summary.storiesCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Figurinhas salvas:</span>
                  <span className="font-bold text-white">
                    {pendingRestoreBackup.summary.stickersCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Templates de usuário:</span>
                  <span className="font-bold text-white">
                    {pendingRestoreBackup.summary.templatesCount}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Mídias incluídas:</span>
                  <span className="font-bold text-white">
                    {pendingRestoreBackup.summary.assetsCount}
                  </span>
                </div>
              </div>

              {pendingRestoreBackup.summary.projectNames.length > 0 && (
                <div className="p-2.5 rounded-xl bg-[#090D18]/70 border border-white/10 space-y-1">
                  <span className="text-[10.5px] font-bold text-slate-400 uppercase tracking-wide">
                    Projetos incluídos:
                  </span>
                  <ul className="text-[11px] text-slate-200 list-disc pl-4 space-y-0.5 max-h-24 overflow-y-auto">
                    {pendingRestoreBackup.summary.projectNames.map((name, i) => (
                      <li key={`${name}-${i}`} className="truncate">
                        {name}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {(pendingRestoreBackup.summary.collisions.projects > 0 ||
                pendingRestoreBackup.summary.collisions.assets > 0 ||
                pendingRestoreBackup.summary.collisions.stickers > 0 ||
                pendingRestoreBackup.summary.collisions.templates > 0) && (
                <p className="text-[11px] text-sky-200 bg-sky-500/10 border border-sky-500/25 p-2.5 rounded-xl leading-snug">
                  IDs repetidos serão remapeados automaticamente para proteger seus itens atuais (
                  {pendingRestoreBackup.summary.collisions.projects} projeto(s),{' '}
                  {pendingRestoreBackup.summary.collisions.assets} mídia(s),{' '}
                  {pendingRestoreBackup.summary.collisions.stickers} figurinha(s),{' '}
                  {pendingRestoreBackup.summary.collisions.templates} template(s)).
                </p>
              )}

              {pendingRestoreBackup.summary.missingAssetIds.length > 0 && (
                <div className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 p-2.5 rounded-xl space-y-1">
                  <div className="font-bold flex items-center gap-1.5 text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Atenção: {pendingRestoreBackup.summary.missingAssetIds.length} mídia(s) referenciada(s) ausente(s)
                    </span>
                  </div>
                  <p className="text-[10.5px] text-amber-200/80 break-all font-mono">
                    {pendingRestoreBackup.summary.missingAssetIds.slice(0, 5).join(', ')}
                    {pendingRestoreBackup.summary.missingAssetIds.length > 5
                      ? ` (+${pendingRestoreBackup.summary.missingAssetIds.length - 5})`
                      : ''}
                  </p>
                </div>
              )}

              <p className="text-[11px] text-emerald-200/90 bg-emerald-500/10 border border-emerald-500/20 p-2.5 rounded-xl leading-snug">
                No IndexedDB, a gravação usa transação atômica com aborto explícito em caso de erro. Se o navegador recorrer ao fallback de localStorage, a reversão é apenas de melhor esforço (sem atomicidade transacional).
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
                <span>Mesclar e Restaurar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingIncompleteExport && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
          onClick={cancelIncompleteExport}
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar Exportação Incompleta"
        >
          <div
            className="w-full max-w-md studio-panel rounded-2xl border border-amber-500/35 shadow-2xl overflow-hidden flex flex-col p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-500/20 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-white truncate">
                    Arquivos de Mídia Ausentes
                  </h2>
                  <p className="text-[11px] text-slate-400 truncate">
                    {pendingIncompleteExport.label}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={cancelIncompleteExport}
                className="w-8 h-8 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-200">
              <p className="leading-relaxed">
                Foram detectados{' '}
                <strong className="text-rose-300">
                  {pendingIncompleteExport.missingAssetIds.length} arquivo(s) de mídia ausente(s)
                </strong>{' '}
                no armazenamento local. Se você continuar, o arquivo exportado ficará incompleto e essas mídias não aparecerão ao restaurar em outro dispositivo.
              </p>

              <div className="p-3 rounded-xl bg-[#090D18] border border-rose-500/25 space-y-1.5 max-h-36 overflow-y-auto">
                <span className="text-[10.5px] font-bold text-rose-300 uppercase tracking-wide block">
                  IDs ausentes:
                </span>
                <ul className="font-mono text-[10.5px] text-slate-300 space-y-0.5 break-all">
                  {pendingIncompleteExport.missingAssetIds.map((id) => (
                    <li key={id}>• {id}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={cancelIncompleteExport}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmIncompleteExport}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white flex items-center gap-1.5 transition"
              >
                <Download className="w-4 h-4" />
                <span>Exportar Mesmo Incompleto</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
