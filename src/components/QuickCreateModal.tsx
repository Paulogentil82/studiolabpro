import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ImagePlus,
  Palette,
  Type,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  buildQuickCreateStory,
  QUICK_CREATE_FONTS,
  QUICK_CREATE_LAYOUTS,
  QuickCreateConfig,
  QuickCreateLayoutId,
  QuickCreateTextStyle,
} from '../canvasEngine/quickCreate';
import { renderStoryCanvas } from '../canvasEngine/renderer';
import { adaptStoryToFormat } from '../canvasEngine/magicResize';
import { storyHasContent } from '../canvasEngine/templates';
import { getCanvasFormatSpec } from '../types/studio';
import { assetStore } from '../storage/indexedDB';
import { useStudio } from '../store/useStudioStore';

const PREVIEW_W = 270;

const ACCENT_PRESETS = ['#845EF7', '#10B981', '#F59E0B', '#38BDF8', '#F97316', '#EC4899'];
const TEXT_COLOR_PRESETS = ['#FFFFFF', '#F8FAFC', '#FACC15', '#E2E8F0'];
const TEXT_STYLE_OPTIONS: Array<{ id: QuickCreateTextStyle; label: string }> = [
  { id: 'clean', label: 'Limpo' },
  { id: 'pill', label: 'Faixa' },
  { id: 'shadow', label: 'Sombra' },
  { id: 'outline', label: 'Contorno' },
];

export const QuickCreateModal: React.FC = () => {
  const {
    quickCreateOpen,
    setQuickCreateOpen,
    currentStory,
    canvasFormat,
    demoPhotos,
    brand,
    applyQuickCreateStory,
    reportStorageError,
  } = useStudio();

  const [layoutId, setLayoutId] = useState<QuickCreateLayoutId>('foto-titulo');
  const [photoAssetId, setPhotoAssetId] = useState<string | undefined>(undefined);
  const [photoLabel, setPhotoLabel] = useState<string>('');
  const [headline, setHeadline] = useState<string>(QUICK_CREATE_LAYOUTS[0].defaultHeadline);
  const [subtext, setSubtext] = useState<string>(QUICK_CREATE_LAYOUTS[0].defaultSubtext);
  const [accentColor, setAccentColor] = useState<string>(QUICK_CREATE_LAYOUTS[0].defaultAccent);
  const [textColor, setTextColor] = useState<string>('#FFFFFF');
  const [fontFamily, setFontFamily] = useState<string>('Plus Jakarta Sans');
  const [textStyle, setTextStyle] = useState<QuickCreateTextStyle>('clean');
  const [includeBrandLogo, setIncludeBrandLogo] = useState<boolean>(Boolean(brand.logoAssetId));
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [previewTick, setPreviewTick] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const uploadGeneration = useRef(0);
  const uploadInProgress = useRef(false);
  const formatSpec = getCanvasFormatSpec(canvasFormat);

  useEffect(() => {
    if (quickCreateOpen) {
      const first = QUICK_CREATE_LAYOUTS[0];
      setLayoutId(first.id);
      setPhotoAssetId(demoPhotos[0]?.assetId);
      setPhotoLabel(demoPhotos[0]?.name ? `Foto demo · ${demoPhotos[0].name}` : '');
      setHeadline(first.defaultHeadline);
      setSubtext(first.defaultSubtext);
      setAccentColor(brand.colors[0] || first.defaultAccent);
      setTextColor('#FFFFFF');
      setFontFamily('Plus Jakarta Sans');
      setTextStyle('clean');
      setIncludeBrandLogo(Boolean(brand.logoAssetId));
    }
  }, [quickCreateOpen, demoPhotos, brand.colors, brand.logoAssetId]);

  const config: QuickCreateConfig = useMemo(
    () => ({
      layoutId,
      photoAssetId,
      headline,
      subtext,
      accentColor,
      textColor,
      fontFamily,
      textStyle,
      includeBrandLogo,
    }),
    [layoutId, photoAssetId, headline, subtext, accentColor, textColor, fontFamily, textStyle, includeBrandLogo]
  );

  const previewStory = useMemo(() => buildQuickCreateStory(config, brand), [config, brand]);

  useEffect(() => {
    if (!quickCreateOpen) return;
    const unsub = assetStore.subscribe(() => setPreviewTick((v) => v + 1));
    return unsub;
  }, [quickCreateOpen]);

  useEffect(() => {
    if (!quickCreateOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const off = document.createElement('canvas');
    off.width = formatSpec.width;
    off.height = formatSpec.height;
    const octx = off.getContext('2d');
    if (!octx) return;

    const adaptedPreview = canvasFormat === 'story-9-16' ? previewStory : adaptStoryToFormat(previewStory, 'story-9-16', canvasFormat);
    renderStoryCanvas(octx, adaptedPreview, {
      isExport: true,
      brand,
      canvasFormat,
    });

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }, [quickCreateOpen, previewStory, brand, previewTick, canvasFormat, formatSpec]);

  if (!quickCreateOpen) return null;

  const handleLayoutChange = (nextId: QuickCreateLayoutId) => {
    const prevMeta = QUICK_CREATE_LAYOUTS.find((l) => l.id === layoutId);
    const nextMeta = QUICK_CREATE_LAYOUTS.find((l) => l.id === nextId);
    setLayoutId(nextId);
    if (nextMeta) {
      if (!headline.trim() || (prevMeta && headline === prevMeta.defaultHeadline)) {
        setHeadline(nextMeta.defaultHeadline);
      }
      if (!subtext.trim() || (prevMeta && subtext === prevMeta.defaultSubtext)) {
        setSubtext(nextMeta.defaultSubtext);
      }
      setAccentColor(nextMeta.defaultAccent);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || uploadInProgress.current) return;
    uploadInProgress.current = true;
    const generation = ++uploadGeneration.current;
    setUploadingPhoto(true);
    try {
      const assetId = await assetStore.registerFile(file);
      if (generation !== uploadGeneration.current) return;
      setPhotoAssetId(assetId);
      setPhotoLabel(file.name);
      setPreviewTick((v) => v + 1);
    } catch (err) {
      if (generation === uploadGeneration.current) reportStorageError(err);
    } finally {
      if (generation === uploadGeneration.current) {
        uploadInProgress.current = false;
        setUploadingPhoto(false);
      }
    }
  };

  const handleCancel = () => {
    // Ignore any upload still completing after cancellation.
    uploadGeneration.current++;
    uploadInProgress.current = false;
    setUploadingPhoto(false);
    setQuickCreateOpen(false);
  };

  const handleOpenInEditor = () => {
    if (uploadInProgress.current) return;
    const mode = storyHasContent(currentStory) ? 'new-story' : 'replace';
    const finalStory = buildQuickCreateStory(config, brand);
    applyQuickCreateStory(finalStory, mode);
    setQuickCreateOpen(false);
  };

  const paletteSwatches = Array.from(new Set([...(brand.colors || []), ...ACCENT_PRESETS])).slice(0, 8);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Modo de Criação Rápida de Story"
    >
      <div className="studio-panel w-full max-w-4xl max-h-[94vh] rounded-2xl border border-white/15 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 bg-[#090D18] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[40px] px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1 shrink-0 transition"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar</span>
            </button>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-1.5 truncate">
                <Zap className="w-4 h-4 text-[#845EF7] shrink-0" />
                <span>Criação Rápida de Story</span>
              </h2>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Escolha foto, layout, frase, estilo e abra pronto no editor completo (100% manual)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Fechar Criação Rápida"
            className="w-10 h-10 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Live Preview + Manual Controls */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Live Preview */}
          <div className="md:col-span-5 flex flex-col items-center justify-start gap-2">
            <div style={{ aspectRatio: `${formatSpec.width} / ${formatSpec.height}` }} className="w-[180px] sm:w-[220px] md:w-[250px] rounded-2xl overflow-hidden border border-white/15 bg-[#070A13] shadow-2xl">
              <canvas
                ref={canvasRef}
                width={PREVIEW_W}
                height={Math.round(PREVIEW_W * formatSpec.height / formatSpec.width)}
                className="w-full h-full object-cover block"
              />
            </div>
            <span className="text-[11px] text-slate-400 text-center">
              Prévia no formato do projeto · {formatSpec.label} ({formatSpec.width}×{formatSpec.height})
            </span>
          </div>

          {/* Controls */}
          <div className="md:col-span-7 space-y-4 text-xs">
            {/* 1. Foto */}
            <section className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white flex items-center gap-1.5">
                  <ImagePlus className="w-3.5 h-3.5 text-[#845EF7]" />
                  1. Foto do dispositivo
                </span>
                {photoLabel && (
                  <span className="text-[10.5px] text-slate-400 truncate max-w-[170px]">
                    {photoLabel}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="min-h-[42px] px-3.5 py-2 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer transition">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingPhoto ? 'Carregando...' : 'Escolher foto'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingPhoto}
                    onChange={handlePhotoUpload}
                    className="hidden"
                    aria-label="Escolher foto do dispositivo"
                  />
                </label>
                {photoAssetId && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoAssetId(undefined);
                      setPhotoLabel('Sem foto (apenas fundo)');
                    }}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
                  >
                    Remover foto
                  </button>
                )}
              </div>
              {demoPhotos.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
                  {demoPhotos.slice(0, 4).map((d) => (
                    <button
                      key={d.assetId}
                      type="button"
                      onClick={() => {
                        setPhotoAssetId(d.assetId);
                        setPhotoLabel(`Demo · ${d.name}`);
                      }}
                      className={`w-10 h-14 rounded-lg overflow-hidden border shrink-0 transition ${
                        photoAssetId === d.assetId
                          ? 'border-[#845EF7] ring-2 ring-[#845EF7]/50'
                          : 'border-white/15 opacity-75 hover:opacity-100'
                      }`}
                      title={`Usar foto demo: ${d.name}`}
                    >
                      <img src={d.dataUrl} alt={d.name} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* 2. Layout rápido */}
            <section className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2">
              <span className="font-bold text-white block">2. Layout rápido</span>
              <div className="grid grid-cols-2 gap-2">
                {QUICK_CREATE_LAYOUTS.map((layout) => {
                  const active = layoutId === layout.id;
                  return (
                    <button
                      key={layout.id}
                      type="button"
                      onClick={() => handleLayoutChange(layout.id)}
                      className={`min-h-[48px] p-2.5 rounded-xl border text-left transition ${
                        active
                          ? 'bg-[#845EF7]/20 border-[#845EF7] text-white'
                          : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      <div className="font-bold text-xs">{layout.title}</div>
                      <div className="text-[10px] text-slate-400 leading-snug mt-0.5">
                        {layout.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 3. Frase / Texto */}
            <section className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Type className="w-3.5 h-3.5 text-[#845EF7]" />
                3. Frase principal e complemento
              </span>
              <input
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="Digite o título ou frase principal..."
                aria-label="Frase principal do Story"
                className="w-full min-h-[42px] bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
              />
              <textarea
                rows={2}
                value={subtext}
                onChange={(e) => setSubtext(e.target.value)}
                placeholder="Complemento opcional (horários, exercícios ou detalhe)..."
                aria-label="Complemento do Story"
                className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7] resize-none"
              />
            </section>

            {/* 4. Cores, Estilo de Texto e Logo */}
            <section className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-3">
              <span className="font-bold text-white flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-[#845EF7]" />
                4. Cores, estilo de texto e logo
              </span>

              <div className="space-y-1.5">
                <span className="text-[11px] text-slate-400 block">Cor de destaque</span>
                <div className="flex flex-wrap items-center gap-2">
                  {paletteSwatches.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setAccentColor(hex)}
                      aria-label={`Cor de destaque ${hex}`}
                      className={`w-8 h-8 rounded-full border-2 transition ${
                        accentColor.toLowerCase() === hex.toLowerCase()
                          ? 'border-white scale-110'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] text-slate-400 block mb-1">Fonte</label>
                  <select
                    value={fontFamily}
                    onChange={(e) => setFontFamily(e.target.value)}
                    aria-label="Fonte do texto"
                    className="w-full min-h-[40px] bg-[#090D18] border border-white/15 rounded-xl px-2.5 text-xs text-white outline-none focus:border-[#845EF7]"
                  >
                    {QUICK_CREATE_FONTS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="text-[11px] text-slate-400 block mb-1">Cor do texto</span>
                  <div className="flex items-center gap-2">
                    {TEXT_COLOR_PRESETS.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setTextColor(hex)}
                        aria-label={`Cor do texto ${hex}`}
                        className={`w-8 h-8 rounded-lg border-2 transition ${
                          textColor.toLowerCase() === hex.toLowerCase()
                            ? 'border-[#845EF7] scale-105'
                            : 'border-white/20'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-slate-400 block">Estilo do texto</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {TEXT_STYLE_OPTIONS.map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setTextStyle(st.id)}
                      className={`min-h-[38px] rounded-xl text-xs font-bold border transition ${
                        textStyle === st.id
                          ? 'bg-[#845EF7] border-[#845EF7] text-white'
                          : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-2">
                {brand.logoAssetId ? (
                  <button
                    type="button"
                    onClick={() => setIncludeBrandLogo((v) => !v)}
                    className={`min-h-[40px] px-3 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition ${
                      includeBrandLogo
                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                        : 'bg-[#090D18] border-white/10 text-slate-300'
                    }`}
                  >
                    <Check className={`w-3.5 h-3.5 ${includeBrandLogo ? 'opacity-100' : 'opacity-30'}`} />
                    <span>Inserir logo configurado ({brand.logoName || 'Marca'})</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400">
                    Logo não configurado no Kit de Marca — você pode adicionar depois na aba Marca.
                  </span>
                )}
              </div>
            </section>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-white/10 bg-[#090D18] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCancel}
            className="min-h-[44px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleOpenInEditor}
            disabled={uploadingPhoto}
            className="min-h-[44px] px-5 rounded-xl accent-grad hover:opacity-95 text-xs font-extrabold text-white shadow-lg shadow-[#845EF7]/25 transition disabled:opacity-50 disabled:cursor-wait"
          >
            {uploadingPhoto ? 'Carregando foto...' : 'Abrir no Editor Completo'}
          </button>
        </div>
      </div>
    </div>
  );
};
