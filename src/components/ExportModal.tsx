import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Download,
  FolderArchive,
  Share2,
  Square,
  X,
} from 'lucide-react';
import { adaptStoryToFormat } from '../canvasEngine/magicResize';
import {
  buildOrganizedExportFileName,
  buildOrganizedZipBlob,
  buildPublicationNotesText,
  OrganizedExportSelectionMode,
  resolveSelectedStoriesForExport,
  sanitizeExportFilename,
  shareImageFileSafely,
} from '../storage/exportManager';
import { useStudio } from '../store/useStudioStore';
import { CanvasFormatId, getCanvasFormatSpec, StoryDoc } from '../types/studio';

const EXPORT_FORMAT_OPTIONS: CanvasFormatId[] = ['story-9-16', 'feed-4-5', 'post-1-1'];

const StoryThumb: React.FC<{
  story: StoryDoc;
  targetFormat: CanvasFormatId;
  sourceFormat: CanvasFormatId;
  renderStoryToOffscreenCanvas: (story: StoryDoc, fmt?: CanvasFormatId) => HTMLCanvasElement;
}> = ({ story, targetFormat, sourceFormat, renderStoryToOffscreenCanvas }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spec = getCanvasFormatSpec(targetFormat);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prepared =
      targetFormat === sourceFormat
        ? story
        : adaptStoryToFormat(story, sourceFormat, targetFormat);
    const off = renderStoryToOffscreenCanvas(prepared, targetFormat);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }, [story, targetFormat, sourceFormat, renderStoryToOffscreenCanvas]);

  const w = 72;
  const h = Math.round((w * spec.height) / spec.width);

  return (
    <canvas
      ref={canvasRef}
      width={w * 2}
      height={h * 2}
      style={{ width: w, height: h }}
      className="rounded-lg border border-white/15 bg-[#090D18] shrink-0"
    />
  );
};

export const ExportModal: React.FC = () => {
  const {
    exportModalOpen,
    setExportModalOpen,
    stories,
    currentStoryId,
    canvasFormat,
    projects,
    activeProjectId,
    captionData,
    renderStoryToOffscreenCanvas,
    triggerBlobDownload,
    showToast,
  } = useStudio();

  const [selectionMode, setSelectionMode] = useState<OrganizedExportSelectionMode>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [outputFormat, setOutputFormat] = useState<CanvasFormatId>(canvasFormat);
  const [includePublicationNotes, setIncludePublicationNotes] = useState(false);
  const [includePersonalNotes, setIncludePersonalNotes] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [shareFallbackVisible, setShareFallbackVisible] = useState(false);
  const exportingRef = useRef(false);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId]
  );
  const projectName = activeProject?.name || 'studiolab-ph';

  const hasNonPersonalPublicationText = useMemo(() => {
    return Boolean(
      captionData.caption.trim() ||
        (captionData.whatsappMessage || '').trim() ||
        captionData.hashtags.trim() ||
        (captionData.referenceLink || '').trim() ||
        activeProject?.scheduledDate ||
        activeProject?.scheduledTime ||
        activeProject?.editorialStatus
    );
  }, [captionData, activeProject]);

  const hasPersonalNotes = Boolean((captionData.personalNotes || '').trim());

  useEffect(() => {
    if (exportModalOpen) {
      setSelectionMode(stories.length > 1 ? 'all' : 'current');
      setSelectedIds(stories.map((s) => s.id));
      setOutputFormat(canvasFormat);
      setIncludePublicationNotes(hasNonPersonalPublicationText);
      setIncludePersonalNotes(false);
      setIsExporting(false);
      setErrorMsg(null);
      setStatusMsg(null);
      setShareFallbackVisible(false);
      exportingRef.current = false;
    }
  }, [exportModalOpen, stories, canvasFormat, hasNonPersonalPublicationText]);

  const selectedStories = useMemo(
    () => resolveSelectedStoriesForExport(stories, selectionMode, currentStoryId, selectedIds),
    [stories, selectionMode, currentStoryId, selectedIds]
  );

  if (!exportModalOpen) return null;

  const sourceSpec = getCanvasFormatSpec(canvasFormat);
  const outputSpec = getCanvasFormatSpec(outputFormat);
  const needsAdaptation = outputFormat !== canvasFormat;

  const toggleStorySelection = (id: string) => {
    setSelectionMode('selected');
    setErrorMsg(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const renderStoryBlob = async (story: StoryDoc): Promise<Blob | null> => {
    const prepared = needsAdaptation
      ? adaptStoryToFormat(story, canvasFormat, outputFormat)
      : story;
    const off = renderStoryToOffscreenCanvas(prepared, outputFormat);
    return new Promise<Blob | null>((resolve) => {
      try {
        if (typeof off.toBlob !== 'function') {
          resolve(null);
          return;
        }
        off.toBlob((blob) => resolve(blob), 'image/png', 1.0);
      } catch {
        resolve(null);
      }
    });
  };

  const handleDownloadSinglePng = async () => {
    if (exportingRef.current) return;
    const target = selectedStories[0];
    if (!target) {
      setErrorMsg('Selecione pelo menos 1 página para exportar.');
      return;
    }
    exportingRef.current = true;
    setIsExporting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const blob = await renderStoryBlob(target);
      if (!blob || blob.size === 0) {
        setErrorMsg('Falha ao gerar a imagem PNG. Tente novamente.');
        return;
      }
      const fileName = buildOrganizedExportFileName(0, projectName, 1);
      triggerBlobDownload(blob, fileName);
      setStatusMsg(`Download solicitado: ${fileName} (${outputSpec.width}×${outputSpec.height}).`);
      showToast('Download solicitado');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro inesperado ao exportar PNG.');
    } finally {
      exportingRef.current = false;
      setIsExporting(false);
    }
  };

  const handleDownloadZip = async () => {
    if (exportingRef.current) return;
    if (!selectedStories.length) {
      setErrorMsg('Selecione pelo menos 1 página para exportar.');
      return;
    }
    exportingRef.current = true;
    setIsExporting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const entries: Array<{ fileName: string; blob: Blob | string }> = [];
      for (let i = 0; i < selectedStories.length; i++) {
        const st = selectedStories[i];
        const blob = await renderStoryBlob(st);
        if (!blob || blob.size === 0) {
          setErrorMsg(
            `Falha ao gerar a imagem da página ${i + 1} (${st.name}). Nenhum arquivo incompleto foi baixado.`
          );
          return;
        }
        entries.push({
          fileName: buildOrganizedExportFileName(i, projectName, selectedStories.length, {
            alwaysPrefixNumber: true,
          }),
          blob,
        });
      }

      let includedNotesFile = false;
      if (includePublicationNotes) {
        const notesTxt = buildPublicationNotesText({
          projectName,
          canvasFormatLabel: `${outputSpec.label} (${outputSpec.width}×${outputSpec.height})`,
          stories: selectedStories,
          captionData,
          editorialStatus: activeProject?.editorialStatus,
          scheduledDate: activeProject?.scheduledDate,
          scheduledTime: activeProject?.scheduledTime,
          includePersonalNotes,
        });
        if (notesTxt) {
          entries.unshift({
            fileName: '00_legendas-e-publicacao.txt',
            blob: notesTxt,
          });
          includedNotesFile = true;
        }
      }

      const zipRes = await buildOrganizedZipBlob(entries);
      if (!zipRes.ok || !zipRes.blob) {
        setErrorMsg(zipRes.error || 'Falha ao gerar o pacote ZIP.');
        return;
      }

      const zipSlug = sanitizeExportFilename(projectName, 'projeto-ph');
      const zipName = `${zipSlug}-${outputSpec.id}-${selectedStories.length}-paginas.zip`;
      triggerBlobDownload(zipRes.blob, zipName);
      setStatusMsg(
        `ZIP gerado com ${selectedStories.length} página(s)${includedNotesFile ? ' + arquivo de legendas (.txt)' : ''} em ${outputSpec.width}×${outputSpec.height}: ${zipName}`
      );
      showToast(`ZIP com ${selectedStories.length} páginas — Download solicitado`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro inesperado ao gerar o pacote ZIP.');
    } finally {
      exportingRef.current = false;
      setIsExporting(false);
    }
  };

  const handleShareSingleImage = async () => {
    if (exportingRef.current) return;
    const target = selectedStories[0];
    if (!target) {
      setErrorMsg('Selecione 1 página para compartilhar.');
      return;
    }
    exportingRef.current = true;
    setIsExporting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setShareFallbackVisible(false);
    try {
      const blob = await renderStoryBlob(target);
      if (!blob || blob.size === 0) {
        setErrorMsg('Falha ao preparar a imagem para compartilhamento.');
        return;
      }
      const fileName = buildOrganizedExportFileName(0, projectName, 1);
      const file = new File([blob], fileName, { type: 'image/png' });
      const outcome = await shareImageFileSafely(file, projectName);

      if (outcome.status === 'shared') {
        setStatusMsg('Imagem enviada para o compartilhamento do dispositivo.');
        showToast('Imagem compartilhada!');
      } else if (outcome.status === 'cancelled') {
        setStatusMsg('Compartilhamento cancelado. Você pode baixar o PNG pelo botão abaixo.');
        setShareFallbackVisible(true);
      } else if (outcome.status === 'unsupported') {
        setStatusMsg(
          'Compartilhamento nativo de arquivos não é suportado neste navegador. Use Baixar PNG abaixo.'
        );
        setShareFallbackVisible(true);
      } else {
        setErrorMsg(outcome.error);
        setShareFallbackVisible(true);
      }
    } finally {
      exportingRef.current = false;
      setIsExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Exportação Organizada"
    >
      <div className="studio-panel w-full max-w-3xl max-h-[94vh] rounded-2xl border border-white/15 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 bg-[#090D18] flex items-center justify-between gap-2 shrink-0">
          <div>
            <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
              <FolderArchive className="w-4 h-4 text-[#845EF7]" />
              <span>Exportação Organizada</span>
            </h2>
            <p className="text-[11px] text-slate-400">
              Processamento 100% local · Sem alterar o projeto original
            </p>
          </div>
          <button
            type="button"
            onClick={() => setExportModalOpen(false)}
            aria-label="Fechar Exportação Organizada"
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-4">
          {/* 1. Escolher páginas */}
          <section className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">1. Páginas para exportar</span>
              <span className="text-[11px] text-slate-400">
                {selectedStories.length} de {stories.length} selecionada(s)
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Modo de seleção de páginas">
              {(
                [
                  { id: 'current', label: 'Página atual' },
                  { id: 'selected', label: 'Selecionadas' },
                  { id: 'all', label: 'Todas' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setSelectionMode(opt.id);
                    setErrorMsg(null);
                    if (opt.id === 'all') {
                      setSelectedIds(stories.map((s) => s.id));
                    }
                  }}
                  aria-pressed={selectionMode === opt.id}
                  className={`min-h-[40px] px-2.5 rounded-xl border text-xs font-bold transition ${
                    selectionMode === opt.id
                      ? 'bg-[#845EF7] border-[#845EF7] text-white'
                      : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Interactive page checklist */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Ordem preservada conforme o projeto:</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectionMode('selected');
                      setSelectedIds(stories.map((s) => s.id));
                      setErrorMsg(null);
                    }}
                    className="text-purple-300 hover:text-purple-200 font-semibold"
                  >
                    Marcar todas
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectionMode('selected');
                      setSelectedIds([]);
                      setErrorMsg(null);
                    }}
                    className="text-slate-400 hover:text-slate-200 font-semibold"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                {stories.map((st, idx) => {
                  const isChecked = selectedStories.some((s) => s.id === st.id);
                  const isCurrent = st.id === currentStoryId;
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleStorySelection(st.id)}
                      aria-pressed={isChecked}
                      className={`p-2 rounded-xl border text-left flex items-center gap-2.5 transition ${
                        isChecked
                          ? 'bg-[#845EF7]/15 border-[#845EF7]/60 text-white'
                          : 'bg-[#090D18] border-white/10 text-slate-400 hover:bg-slate-800/70'
                      }`}
                    >
                      {isChecked ? (
                        <CheckSquare className="w-4 h-4 text-[#A78BFA] shrink-0" />
                      ) : (
                        <Square className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate">
                          {String(idx + 1).padStart(2, '0')} · {st.name}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {isCurrent ? 'Página atual no editor' : `Slide ${idx + 1}`}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* 2. Formato e resolução */}
          <section className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">2. Formato e resolução</span>
              <span className="text-[11px] font-semibold text-emerald-300">
                {outputSpec.label} · {outputSpec.width}×{outputSpec.height}px
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Formato de exportação">
              {EXPORT_FORMAT_OPTIONS.map((fmtId) => {
                const spec = getCanvasFormatSpec(fmtId);
                const active = outputFormat === fmtId;
                return (
                  <button
                    key={fmtId}
                    type="button"
                    onClick={() => setOutputFormat(fmtId)}
                    aria-pressed={active}
                    className={`min-h-[42px] px-2 py-1.5 rounded-xl border text-center transition ${
                      active
                        ? 'bg-[#845EF7] border-[#845EF7] text-white'
                        : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-xs font-bold">{spec.shortLabel}</div>
                    <div className="text-[10px] opacity-80">
                      {spec.width}×{spec.height}
                    </div>
                  </button>
                );
              })}
            </div>

            {needsAdaptation && (
              <div
                data-testid="export-format-adapt-warning"
                className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-[11px] text-amber-100 flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  O projeto está em <strong>{sourceSpec.label}</strong>, mas você escolheu exportar em{' '}
                  <strong>{outputSpec.label}</strong> ({outputSpec.width}×{outputSpec.height}). Confira a prévia
                  adaptada abaixo; o projeto original não será modificado.
                </span>
              </div>
            )}
          </section>

          {/* 3. Prévia das páginas selecionadas e nomes finais */}
          <section className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-white">3. Prévia e nomes dos arquivos</span>
              <span className="text-[11px] text-slate-400">
                {selectedStories.length === 1
                  ? '1 arquivo PNG'
                  : selectedStories.length > 1
                  ? `ZIP com ${selectedStories.length} arquivos numerados`
                  : 'Nenhuma página selecionada'}
              </span>
            </div>

            {selectedStories.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#090D18] border border-white/10 text-center text-xs text-slate-400">
                Selecione ao menos uma página acima para visualizar e exportar.
              </div>
            ) : (
              <div className="flex items-start gap-3 overflow-x-auto pb-1">
                {selectedStories.map((st, idx) => {
                  const fileName = buildOrganizedExportFileName(
                    idx,
                    projectName,
                    selectedStories.length,
                    { alwaysPrefixNumber: selectedStories.length > 1 }
                  );
                  return (
                    <div
                      key={st.id}
                      className="p-2 rounded-xl bg-[#090D18] border border-white/10 flex flex-col items-center gap-1.5 shrink-0 max-w-[130px]"
                    >
                      <StoryThumb
                        story={st}
                        targetFormat={outputFormat}
                        sourceFormat={canvasFormat}
                        renderStoryToOffscreenCanvas={renderStoryToOffscreenCanvas}
                      />
                      <span
                        className="text-[10px] font-mono text-slate-200 truncate w-full text-center"
                        title={fileName}
                      >
                        {fileName}
                      </span>
                      <span className="text-[9.5px] text-slate-400">
                        {outputSpec.width}×{outputSpec.height}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Optional Publication Text File in ZIP */}
          <section
            data-testid="export-publication-notes-box"
            className="p-3 rounded-xl bg-[#090D18]/90 border border-white/10 space-y-2"
          >
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={includePublicationNotes}
                disabled={isExporting}
                onChange={(e) => setIncludePublicationNotes(e.target.checked)}
                data-testid="export-include-notes-checkbox"
                className="accent-[#845EF7] w-4 h-4 mt-0.5 shrink-0"
              />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white">
                  Incluir arquivo de texto com legendas e informações no ZIP (.txt)
                </div>
                <div className="text-[10.5px] text-slate-400">
                  {hasNonPersonalPublicationText
                    ? 'Inclui legenda do Instagram, WhatsApp, hashtags, link e planejamento preenchidos (omite campos vazios).'
                    : 'Nenhum texto de publicação preenchido ainda. Campos vazios não são incluídos.'}
                </div>
              </div>
            </label>

            {includePublicationNotes && hasPersonalNotes && (
              <label className="flex items-start gap-2.5 pl-6 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includePersonalNotes}
                  disabled={isExporting}
                  onChange={(e) => setIncludePersonalNotes(e.target.checked)}
                  data-testid="export-include-personal-notes-checkbox"
                  className="accent-amber-400 w-4 h-4 mt-0.5 shrink-0"
                />
                <div className="text-[11px] text-amber-200">
                  Incluir também minhas <strong>observações pessoais</strong> no arquivo .txt
                </div>
              </label>
            )}
          </section>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-white/10 bg-[#090D18] shrink-0 space-y-2">
          {errorMsg && (
            <div
              role="alert"
              data-testid="export-modal-error"
              className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/45 text-xs text-rose-100 flex flex-wrap items-center justify-between gap-2"
            >
              <span>
                <strong>Erro na exportação:</strong> {errorMsg}
              </span>
              {shareFallbackVisible && selectedStories.length === 1 && (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleDownloadSinglePng}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white"
                >
                  Baixar PNG agora
                </button>
              )}
            </div>
          )}

          {statusMsg && (
            <div
              role="status"
              data-testid="export-modal-status"
              className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-xs text-emerald-100 flex flex-wrap items-center justify-between gap-2"
            >
              <span className="flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{statusMsg}</span>
              </span>
              {shareFallbackVisible && selectedStories.length === 1 && (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleDownloadSinglePng}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-[11px] font-bold text-white"
                >
                  Baixar PNG agora
                </button>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] text-slate-300 font-semibold">
              {selectedStories.length} página(s) · {outputSpec.shortLabel} ({outputSpec.width}×{outputSpec.height})
            </div>

            <div className="flex flex-wrap items-center gap-2 ml-auto">
              <button
                type="button"
                disabled={isExporting}
                onClick={() => setExportModalOpen(false)}
                className="min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition disabled:opacity-50"
              >
                Fechar
              </button>

              {selectedStories.length === 1 && (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleShareSingleImage}
                  className="min-h-[42px] px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 transition disabled:opacity-50"
                >
                  <Share2 className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>Compartilhar</span>
                </button>
              )}

              {selectedStories.length <= 1 ? (
                <button
                  type="button"
                  disabled={isExporting || selectedStories.length === 0}
                  onClick={handleDownloadSinglePng}
                  className="min-h-[42px] px-4 rounded-xl accent-grad hover:opacity-95 text-xs font-extrabold text-white shadow-lg shadow-[#845EF7]/25 flex items-center gap-1.5 transition disabled:opacity-50 disabled:cursor-wait"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isExporting ? 'Gerando...' : 'Baixar PNG'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={handleDownloadZip}
                  className="min-h-[42px] px-4 rounded-xl accent-grad hover:opacity-95 text-xs font-extrabold text-white shadow-lg shadow-[#845EF7]/25 flex items-center gap-1.5 transition disabled:opacity-50 disabled:cursor-wait"
                >
                  <FolderArchive className="w-3.5 h-3.5" />
                  <span>{isExporting ? 'Compactando...' : `Baixar ZIP (${selectedStories.length})`}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
