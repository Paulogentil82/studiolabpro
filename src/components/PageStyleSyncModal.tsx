import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Image as ImageIcon,
  Layers,
  Palette,
  Sparkles,
  X,
} from 'lucide-react';
import { useStudio } from '../store/useStudioStore';
import { getCanvasFormatSpec } from '../types/studio';
import { assetStore } from '../storage/indexedDB';
import { renderStoryCanvas } from '../canvasEngine/renderer';
import {
  applyPageStyleSync,
  type ExistingLogoPolicy,
  type LogoAlignmentId,
  type LogoSyncAction,
  previewPageStyleSync,
} from '../canvasEngine/pageStyleSync';

const LOGO_ALIGNMENTS: Array<{ id: LogoAlignmentId; label: string }> = [
  { id: 'top-left', label: 'Topo Esquerda' },
  { id: 'top-center', label: 'Topo Centro' },
  { id: 'top-right', label: 'Topo Direita' },
  { id: 'bottom-left', label: 'Base Esquerda' },
  { id: 'bottom-center', label: 'Base Centro' },
  { id: 'bottom-right', label: 'Base Direita' },
];

export const PageStyleSyncModal: React.FC = () => {
  const {
    stories,
    currentStoryId,
    brand,
    canvasFormat,
    styleSyncModalOpen,
    setStyleSyncModalOpen,
    applyVisualStandardization,
  } = useStudio();

  const [referenceStoryId, setReferenceStoryId] = useState(currentStoryId);
  const [targetStoryIds, setTargetStoryIds] = useState<string[]>([]);
  const [applyColors, setApplyColors] = useState(true);
  const [applyFonts, setApplyFonts] = useState(true);
  const [applyTextStyles, setApplyTextStyles] = useState(true);
  const [applyCardsAndBanners, setApplyCardsAndBanners] = useState(true);
  const [logoAction, setLogoAction] = useState<LogoSyncAction>('none');
  const [logoAlign, setLogoAlign] = useState<LogoAlignmentId>('bottom-center');
  const [logoOffsetX, setLogoOffsetX] = useState(0);
  const [logoOffsetY, setLogoOffsetY] = useState(0);
  const [existingLogoPolicy, setExistingLogoPolicy] = useState<ExistingLogoPolicy>('replace');
  const [confirmedAmbiguousLogoLayerIds, setConfirmedAmbiguousLogoLayerIds] = useState<string[]>([]);
  const [previewStoryId, setPreviewStoryId] = useState<string>('');
  const [applying, setApplying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!styleSyncModalOpen) return;
    const refId = stories.some((s) => s.id === currentStoryId)
      ? currentStoryId
      : stories[0]?.id || '';
    setReferenceStoryId(refId);
    const otherIds = stories.filter((s) => s.id !== refId).map((s) => s.id);
    const initialTargets = otherIds.length > 0 ? otherIds : stories.map((s) => s.id);
    setTargetStoryIds(initialTargets);
    setPreviewStoryId(initialTargets[0] || '');
    setApplyColors(true);
    setApplyFonts(true);
    setApplyTextStyles(true);
    setApplyCardsAndBanners(true);
    setLogoAction('none');
    setLogoAlign('bottom-center');
    setLogoOffsetX(0);
    setLogoOffsetY(0);
    setExistingLogoPolicy('replace');
    setConfirmedAmbiguousLogoLayerIds([]);
    setApplying(false);
    setErrorMsg(null);
  }, [styleSyncModalOpen, currentStoryId, stories.length]);

  const logoImg = brand.logoAssetId ? assetStore.getImage(brand.logoAssetId) : undefined;
  const logoNaturalWidth = logoImg?.naturalWidth || undefined;
  const logoNaturalHeight = logoImg?.naturalHeight || undefined;

  const preview = useMemo(() => {
    return previewPageStyleSync(stories, brand, canvasFormat, {
      referenceStoryId,
      targetStoryIds,
      applyColors,
      applyFonts,
      applyTextStyles,
      applyCardsAndBanners,
      logoAction,
      logoAlign,
      logoOffsetX,
      logoOffsetY,
      existingLogoPolicy,
      confirmedAmbiguousLogoLayerIds,
      logoNaturalWidth,
      logoNaturalHeight,
    });
  }, [
    stories,
    brand,
    canvasFormat,
    referenceStoryId,
    targetStoryIds,
    applyColors,
    applyFonts,
    applyTextStyles,
    applyCardsAndBanners,
    logoAction,
    logoAlign,
    logoOffsetX,
    logoOffsetY,
    existingLogoPolicy,
    confirmedAmbiguousLogoLayerIds,
    logoNaturalWidth,
    logoNaturalHeight,
  ]);

  const activePreviewStoryId = targetStoryIds.includes(previewStoryId)
    ? previewStoryId
    : targetStoryIds[0] || '';

  const visualCompare = useMemo(() => {
    if (!styleSyncModalOpen || !activePreviewStoryId) return null;
    const beforeStory = stories.find((s) => s.id === activePreviewStoryId);
    if (!beforeStory) return null;

    const updatedStories = applyPageStyleSync(stories, brand, canvasFormat, {
      referenceStoryId,
      targetStoryIds: [activePreviewStoryId],
      applyColors,
      applyFonts,
      applyTextStyles,
      applyCardsAndBanners,
      logoAction,
      logoAlign,
      logoOffsetX,
      logoOffsetY,
      existingLogoPolicy,
      confirmedAmbiguousLogoLayerIds,
      logoNaturalWidth,
      logoNaturalHeight,
    });
    const afterStory = updatedStories.find((s) => s.id === activePreviewStoryId);
    if (!afterStory) return null;

    const renderThumb = (story: typeof beforeStory): string | null => {
      try {
        const spec = getCanvasFormatSpec(canvasFormat);
        const off = document.createElement('canvas');
        off.width = spec.width;
        off.height = spec.height;
        const octx = off.getContext('2d');
        if (!octx) return null;
        renderStoryCanvas(octx, story, { isExport: true, brand, canvasFormat });
        const width = 180;
        const thumbH = Math.round((width * spec.height) / spec.width);
        const thumb = document.createElement('canvas');
        thumb.width = width;
        thumb.height = thumbH;
        const tctx = thumb.getContext('2d');
        if (!tctx) return null;
        tctx.drawImage(off, 0, 0, width, thumbH);
        return thumb.toDataURL('image/png');
      } catch {
        return null;
      }
    };

    return {
      storyName: beforeStory.name,
      beforeUrl: renderThumb(beforeStory),
      afterUrl: renderThumb(afterStory),
    };
  }, [
    styleSyncModalOpen,
    activePreviewStoryId,
    stories,
    brand,
    canvasFormat,
    referenceStoryId,
    applyColors,
    applyFonts,
    applyTextStyles,
    applyCardsAndBanners,
    logoAction,
    logoAlign,
    logoOffsetX,
    logoOffsetY,
    existingLogoPolicy,
    confirmedAmbiguousLogoLayerIds,
    logoNaturalWidth,
    logoNaturalHeight,
  ]);

  if (!styleSyncModalOpen) return null;

  const toggleTarget = (id: string) => {
    setTargetStoryIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAmbiguousLogo = (layerId: string) => {
    setConfirmedAmbiguousLogoLayerIds((prev) =>
      prev.includes(layerId) ? prev.filter((id) => id !== layerId) : [...prev, layerId]
    );
  };

  const handleApply = async () => {
    if (applying || !preview.canApply) return;
    setApplying(true);
    setErrorMsg(null);
    try {
      const res = await applyVisualStandardization({
        referenceStoryId,
        targetStoryIds,
        applyColors,
        applyFonts,
        applyTextStyles,
        applyCardsAndBanners,
        logoAction,
        logoAlign,
        logoOffsetX,
        logoOffsetY,
        existingLogoPolicy,
        confirmedAmbiguousLogoLayerIds,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Não foi possível aplicar a padronização visual.');
        return;
      }
      setStyleSyncModalOpen(false);
    } finally {
      setApplying(false);
    }
  };

  const handleOpenBrandKit = () => {
    setStyleSyncModalOpen(false);
    window.dispatchEvent(new CustomEvent('slp:open-inspector-tab', { detail: 'marca' }));
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !applying && setStyleSyncModalOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Padronizar Visual entre Páginas"
      data-testid="page-style-sync-modal"
    >
      <div
        className="w-full sm:max-w-xl studio-panel rounded-t-2xl sm:rounded-2xl border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl accent-grad flex items-center justify-center text-white shrink-0">
              <Palette className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                Padronizar Visual entre Páginas
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Aplique identidade visual e logo preservando textos, fotos e dados individuais
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={applying}
            onClick={() => setStyleSyncModalOpen(false)}
            className="w-9 h-9 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition disabled:opacity-40"
            aria-label="Fechar padronização visual"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 overflow-y-auto space-y-4 flex-1">
          {/* Reference Page */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
              1. Página de referência
            </label>
            <select
              value={referenceStoryId}
              onChange={(e) => setReferenceStoryId(e.target.value)}
              disabled={applying}
              data-testid="style-sync-reference-select"
              className="w-full min-h-[42px] bg-[#0B1020] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
            >
              {stories.map((st, idx) => (
                <option key={st.id} value={st.id}>
                  {idx + 1}. {st.name} {st.id === currentStoryId ? '(Atual)' : ''}
                </option>
              ))}
            </select>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400 pt-0.5">
              <span>
                Kit de Marca: <strong className="text-slate-200">{brand.primaryFont}</strong> /{' '}
                {brand.secondaryFont} • {brand.logoAssetId ? 'Logo configurado' : 'Sem logo'}
              </span>
              {!brand.logoAssetId && (
                <button
                  type="button"
                  onClick={handleOpenBrandKit}
                  className="text-[#A78BFA] hover:underline font-semibold shrink-0"
                >
                  Configurar Kit de Marca
                </button>
              )}
            </div>
          </div>

          {/* Independent Features */}
          <div className="space-y-2">
            <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-300">
              2. O que aplicar (opções independentes)
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                {
                  key: 'colors',
                  label: 'Cores da marca e fundo',
                  desc: 'Fundo, destaques e bordas sem alterar textos ou fotos.',
                  checked: applyColors,
                  set: setApplyColors,
                  testId: 'style-sync-opt-colors',
                },
                {
                  key: 'fonts',
                  label: 'Fontes',
                  desc: 'Tipografia de títulos e textos da referência.',
                  checked: applyFonts,
                  set: setApplyFonts,
                  testId: 'style-sync-opt-fonts',
                },
                {
                  key: 'textStyles',
                  label: 'Estilos de títulos e textos',
                  desc: 'Efeito, contorno, sombra e espaçamento.',
                  checked: applyTextStyles,
                  set: setApplyTextStyles,
                  testId: 'style-sync-opt-textstyles',
                },
                {
                  key: 'cards',
                  label: 'Aparência de cartões e faixas',
                  desc: 'Preenchimento, borda, raio e sombra dos cartões.',
                  checked: applyCardsAndBanners,
                  set: setApplyCardsAndBanners,
                  testId: 'style-sync-opt-cards',
                },
              ].map((opt) => (
                <label
                  key={opt.key}
                  className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition min-h-[44px] ${
                    opt.checked
                      ? 'bg-[#845EF7]/15 border-[#845EF7]/70 text-white'
                      : 'bg-[#0B1020]/70 border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={opt.checked}
                    disabled={applying}
                    onChange={() => opt.set(!opt.checked)}
                    data-testid={opt.testId}
                    className="accent-[#845EF7] w-4 h-4 mt-0.5 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[10.5px] text-slate-400">{opt.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Logo Across Pages */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <ImageIcon className="w-3.5 h-3.5 text-[#845EF7]" />
              3. Logo entre páginas
            </span>

            <div className="grid grid-cols-3 gap-1.5 bg-[#090D18] p-1 rounded-xl border border-white/10">
              {[
                { id: 'none' as const, label: 'Não alterar', testId: 'style-sync-logo-none' },
                { id: 'add-or-update' as const, label: 'Aplicar / alinhar', testId: 'style-sync-logo-apply' },
                { id: 'remove' as const, label: 'Remover logo', testId: 'style-sync-logo-remove' },
              ].map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  disabled={applying}
                  onClick={() => setLogoAction(btn.id)}
                  data-testid={btn.testId}
                  className={`min-h-[36px] px-2 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                    logoAction === btn.id
                      ? 'bg-[#845EF7] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            {logoAction === 'add-or-update' && (
              <div className="p-3 rounded-xl bg-[#090D18]/90 border border-white/10 space-y-2.5">
                {!brand.logoAssetId ? (
                  <div className="flex items-center justify-between gap-2 text-[11px] text-amber-200">
                    <span>Nenhum logo configurado no Kit de Marca.</span>
                    <button
                      type="button"
                      onClick={handleOpenBrandKit}
                      className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 font-semibold text-amber-100 shrink-0"
                    >
                      Abrir Kit de Marca
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-300 block">
                        Alinhamento do logo (preserva proporção)
                      </span>
                      <div className="grid grid-cols-3 gap-1.5">
                        {LOGO_ALIGNMENTS.map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            disabled={applying}
                            onClick={() => {
                              setLogoAlign(a.id);
                              setLogoOffsetX(0);
                              setLogoOffsetY(0);
                            }}
                            data-testid={`style-sync-align-${a.id}`}
                            className={`min-h-[34px] px-2 py-1 rounded-lg border text-[10.5px] font-semibold transition ${
                              logoAlign === a.id
                                ? 'bg-[#845EF7]/25 border-[#845EF7] text-white'
                                : 'bg-[#0B1020] border-white/10 text-slate-400 hover:text-white'
                            }`}
                          >
                            {a.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Fine Position Adjustment */}
                    <div
                      data-testid="style-sync-offset-controls"
                      className="p-2.5 rounded-lg bg-[#0B1020]/70 border border-white/10 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-semibold text-slate-300">
                          Ajuste fino de posição ({logoOffsetX > 0 ? `+${logoOffsetX}` : logoOffsetX}px, {logoOffsetY > 0 ? `+${logoOffsetY}` : logoOffsetY}px)
                        </span>
                        {(logoOffsetX !== 0 || logoOffsetY !== 0) && (
                          <button
                            type="button"
                            disabled={applying}
                            onClick={() => {
                              setLogoOffsetX(0);
                              setLogoOffsetY(0);
                            }}
                            data-testid="style-sync-offset-reset"
                            className="text-[10.5px] text-[#A78BFA] hover:underline font-semibold"
                          >
                            Zerar ajuste
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="space-y-1">
                          <span className="text-[10px] text-slate-400 block">Horizontal (X)</span>
                          <input
                            type="range"
                            min={-260}
                            max={260}
                            step={10}
                            value={logoOffsetX}
                            disabled={applying}
                            onChange={(e) => setLogoOffsetX(Number(e.target.value))}
                            data-testid="style-sync-offset-x"
                            className="w-full accent-[#845EF7]"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="text-[10px] text-slate-400 block">Vertical (Y)</span>
                          <input
                            type="range"
                            min={-360}
                            max={360}
                            step={10}
                            value={logoOffsetY}
                            disabled={applying}
                            onChange={(e) => setLogoOffsetY(Number(e.target.value))}
                            data-testid="style-sync-offset-y"
                            className="w-full accent-[#845EF7]"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Collision Detection Warning & Free-Position Suggestion */}
                    {preview.hasLogoConflict && (
                      <div
                        data-testid="style-sync-logo-conflict-banner"
                        className="p-2.5 rounded-lg bg-rose-500/15 border border-rose-400/40 space-y-2"
                      >
                        <div className="flex items-start gap-1.5 text-[11px] text-rose-200 font-semibold">
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                          <span>
                            Sobreposição detectada: o logo nesta posição cobre elementos existentes.
                          </span>
                        </div>
                        <ul className="space-y-0.5 pl-5 list-disc text-[10.5px] text-rose-100/90">
                          {preview.targets
                            .filter((t) => t.logoConflicts.length > 0 || t.logoOutOfBounds)
                            .map((t) => (
                              <li key={t.storyId}>
                                <strong>{t.storyName}</strong>:{' '}
                                {t.logoOutOfBounds ? 'ultrapassa os limites da arte' : ''}
                                {t.logoOutOfBounds && t.logoConflicts.length > 0 ? '; ' : ''}
                                {t.logoConflicts.length > 0
                                  ? `sobrepõe ${t.logoConflicts.map((c) => `"${c.layerName}"`).join(', ')}`
                                  : ''}
                              </li>
                            ))}
                        </ul>
                        {preview.suggestedFreePlacement ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                            <span className="text-[10.5px] text-emerald-200 font-medium">
                              Posição livre sugerida: <strong>{preview.suggestedFreePlacement.label}</strong>
                            </span>
                            <button
                              type="button"
                              disabled={applying}
                              onClick={() => {
                                const sug = preview.suggestedFreePlacement!;
                                setLogoAlign(sug.align);
                                setLogoOffsetX(sug.offsetX);
                                setLogoOffsetY(sug.offsetY);
                              }}
                              data-testid="style-sync-use-suggested-btn"
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/50 text-[11px] font-semibold text-emerald-100 transition"
                            >
                              Usar posição livre sugerida
                            </button>
                          </div>
                        ) : (
                          <p className="text-[10.5px] text-amber-200">
                            Nenhuma posição automática ficou totalmente livre em todas as páginas selecionadas. Escolha outro alinhamento, ajuste X/Y acima ou aplique por sua conta.
                          </p>
                        )}
                        <p className="text-[10px] text-slate-400">
                          Verificação baseada nas caixas estimadas das camadas (inclui escala e rotação); confira a prévia visual abaixo.
                        </p>
                      </div>
                    )}

                    {preview.pagesWithExistingLogoCount > 0 && (
                      <div
                        data-testid="style-sync-existing-logo-notice"
                        className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-400/30 space-y-1.5"
                      >
                        <div className="text-[11px] text-amber-200 font-semibold">
                          {preview.pagesWithExistingLogoCount} página(s) selecionada(s) já possuem logo:
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={applying}
                            onClick={() => setExistingLogoPolicy('replace')}
                            data-testid="style-sync-existing-logo-replace"
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                              existingLogoPolicy === 'replace'
                                ? 'bg-amber-500/25 border-amber-400 text-white'
                                : 'bg-[#0B1020] border-white/10 text-slate-300'
                            }`}
                          >
                            Atualizar / reposicionar (sem duplicar)
                          </button>
                          <button
                            type="button"
                            disabled={applying}
                            onClick={() => setExistingLogoPolicy('skip')}
                            data-testid="style-sync-existing-logo-skip"
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition ${
                              existingLogoPolicy === 'skip'
                                ? 'bg-amber-500/25 border-amber-400 text-white'
                                : 'bg-[#0B1020] border-white/10 text-slate-300'
                            }`}
                          >
                            Manter logo já existente
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {logoAction === 'remove' && (
              <p className="text-[11px] text-slate-400">
                Remove apenas o logo oficial vinculado ao Kit de Marca (ou camadas confirmadas abaixo). Fotos e imagens não confirmadas são preservadas.
              </p>
            )}

            {logoAction !== 'none' && preview.ambiguousLogos.length > 0 && (
              <div
                data-testid="style-sync-ambiguous-list"
                className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/35 space-y-2"
              >
                <div className="flex items-start gap-1.5 text-[11px] text-amber-200 font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                  <span>
                    Camadas com nome de logo, mas sem vínculo com o Kit de Marca (preservadas por padrão):
                  </span>
                </div>
                <div className="space-y-1.5 max-h-32 overflow-y-auto">
                  {preview.ambiguousLogos.map((item) => {
                    const confirmed = confirmedAmbiguousLogoLayerIds.includes(item.layerId);
                    return (
                      <label
                        key={`${item.storyId}-${item.layerId}`}
                        className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer text-[11px] transition ${
                          confirmed
                            ? 'bg-amber-500/20 border-amber-400 text-white'
                            : 'bg-[#0B1020]/80 border-white/10 text-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={confirmed}
                          disabled={applying}
                          onChange={() => toggleAmbiguousLogo(item.layerId)}
                          data-testid={`style-sync-ambiguous-${item.layerId}`}
                          className="accent-amber-400 w-4 h-4 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="font-semibold text-white">{item.storyName}</span>
                          <span className="text-slate-400"> • </span>
                          <span className="text-amber-200">&ldquo;{item.layerName}&rdquo;</span>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {confirmed ? 'Confirmada como logo' : 'Preservada'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Target Pages */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#845EF7]" />
                4. Páginas de destino ({targetStoryIds.length}/{stories.length})
              </span>
              <div className="flex items-center gap-1 text-[10.5px]">
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => setTargetStoryIds(stories.map((s) => s.id))}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                >
                  Todas
                </button>
                <button
                  type="button"
                  disabled={applying}
                  onClick={() =>
                    setTargetStoryIds(
                      stories.filter((s) => s.id !== referenceStoryId).map((s) => s.id)
                    )
                  }
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold"
                >
                  Outras
                </button>
                <button
                  type="button"
                  disabled={applying}
                  onClick={() => setTargetStoryIds([])}
                  className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold"
                >
                  Limpar
                </button>
              </div>
            </div>

            <div className="space-y-1.5 max-h-40 overflow-y-auto p-2 rounded-xl bg-[#090D18]/80 border border-white/10">
              {stories.map((story, idx) => {
                const checked = targetStoryIds.includes(story.id);
                const previewItem = preview.targets.find((t) => t.storyId === story.id);
                return (
                  <label
                    key={story.id}
                    className={`flex flex-col gap-1 p-2 rounded-lg border cursor-pointer transition ${
                      checked
                        ? 'bg-[#845EF7]/15 border-[#845EF7]/60 text-white'
                        : 'bg-[#0B1020]/60 border-white/10 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={applying}
                          onChange={() => toggleTarget(story.id)}
                          data-testid={`style-sync-target-${idx}`}
                          className="accent-[#845EF7] w-4 h-4 shrink-0"
                        />
                        <span className="text-xs font-semibold truncate">
                          {idx + 1}. {story.name}
                        </span>
                        {story.id === referenceStoryId && (
                          <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9.5px] font-bold text-slate-300 shrink-0">
                            Referência
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 shrink-0">
                        {story.layers.length} camadas
                      </span>
                    </div>
                    {previewItem && previewItem.warnings.length > 0 && (
                      <div className="pl-6 text-[10px] text-amber-300">
                        {previewItem.warnings.join(' ')}
                      </div>
                    )}
                  </label>
                );
              })}
            </div>
          </div>

          {/* Visual Before vs. After Preview */}
          {visualCompare && visualCompare.beforeUrl && visualCompare.afterUrl && (
            <div
              data-testid="style-sync-visual-compare"
              className="p-3 rounded-xl bg-[#090D18]/90 border border-white/10 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  5. Prévia visual (Antes e Depois)
                </span>
                {targetStoryIds.length > 1 ? (
                  <select
                    value={activePreviewStoryId}
                    onChange={(e) => setPreviewStoryId(e.target.value)}
                    disabled={applying}
                    data-testid="style-sync-preview-page-select"
                    className="bg-[#0B1020] border border-white/15 rounded-lg px-2 py-1 text-[11px] text-white outline-none focus:border-[#845EF7] max-w-[200px]"
                  >
                    {stories
                      .filter((s) => targetStoryIds.includes(s.id))
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                ) : (
                  <span className="text-[11px] text-slate-400 truncate max-w-[200px]">
                    {visualCompare.storyName}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3">
                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Antes
                  </span>
                  <div className="rounded-lg overflow-hidden border border-white/15 bg-black/50 shadow-inner">
                    <img
                      src={visualCompare.beforeUrl}
                      alt={`Antes — ${visualCompare.storyName}`}
                      data-testid="style-sync-preview-before"
                      className="block max-h-44 w-auto object-contain"
                    />
                  </div>
                </div>

                <ArrowRight className="w-4 h-4 text-[#A78BFA] shrink-0" />

                <div className="flex flex-col items-center gap-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#A78BFA]">
                    Depois
                  </span>
                  <div className="rounded-lg overflow-hidden border border-[#845EF7]/60 bg-black/50 shadow-md shadow-[#845EF7]/15">
                    <img
                      src={visualCompare.afterUrl}
                      alt={`Depois — ${visualCompare.storyName}`}
                      data-testid="style-sync-preview-after"
                      className="block max-h-44 w-auto object-contain"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Preview Summary & Global Warnings */}
          <div
            data-testid="style-sync-preview-summary"
            className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 space-y-1 text-[11px] text-emerald-200"
          >
            <div className="font-semibold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>
                Prévia: {preview.targets.length} página(s) selecionada(s) • Textos, nomes, datas e fotos individuais serão preservados.
              </span>
            </div>
            {preview.globalWarnings.map((w, i) => (
              <div key={i} className="text-amber-200 flex items-start gap-1.5 pt-0.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>

          {errorMsg && (
            <div
              role="alert"
              data-testid="style-sync-error-banner"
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
            disabled={applying}
            onClick={() => setStyleSyncModalOpen(false)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={applying || !preview.canApply}
            onClick={handleApply}
            data-testid="style-sync-confirm-btn"
            className="min-h-[42px] px-4 py-2 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white flex items-center justify-center gap-1.5 shadow-lg shadow-[#845EF7]/25 transition disabled:opacity-45"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{applying ? 'Aplicando...' : 'Aplicar padronização'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
