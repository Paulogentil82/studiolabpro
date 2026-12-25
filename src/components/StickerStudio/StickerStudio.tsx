import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BookmarkPlus,
  ClipboardCopy,
  Download,
  Film,
  ImagePlus,
  Layers,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  Star,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import { renderIsolatedLayerCanvas } from '../../canvasEngine/renderer';
import {
  CATALOG_EDITORIAS,
  CatalogEditoria,
  CatalogStickerDef,
  renderCatalogSticker,
  STORYLABS_STICKER_CATALOG,
} from '../../canvasEngine/stickerCatalog';
import { PngCustomizerOptions, renderCustomizedPng } from '../../canvasEngine/templates';
import { assetStore } from '../../storage/indexedDB';
import { useStudio } from '../../store/useStudioStore';
import {
  StickerCategory,
  StickerTextLayer,
  TextAlignMode,
  TextAnimationConfig,
  TextAnimationType,
  TextEffectStyle,
} from '../../types/studio';
import { BrandSwatches } from '../Inspector/BrandSwatches';

type StickerSubTab = 'catalogo' | 'texto' | 'png' | 'lote' | 'biblioteca';
type PreviewBg = 'checker' | 'black' | 'white';

const FONTS = [
  'Playfair Display',
  'Montserrat',
  'Syne',
  'DM Serif Display',
  'Caveat',
  'Cormorant Garamond',
  'Oswald',
  'Plus Jakarta Sans',
];

const TEXT_EFFECTS: Array<{ id: TextEffectStyle; label: string }> = [
  { id: 'clean', label: 'Limpo' },
  { id: 'highlight', label: 'Marca-Texto' },
  { id: 'curved', label: 'Curvo' },
  { id: 'gradient', label: 'Degradê' },
  { id: 'diecut', label: 'Die-Cut' },
  { id: 'neon', label: 'Neon' },
  { id: 'extrude', label: '3D' },
  { id: 'pill', label: 'Badge' },
];

const TEXT_ANIMATIONS: Array<{ id: TextAnimationType; label: string }> = [
  { id: 'none', label: 'Sem' },
  { id: 'fade', label: 'Fade' },
  { id: 'typewriter', label: 'Máquina' },
  { id: 'pop', label: 'Pop' },
  { id: 'slide-up', label: 'Subir' },
  { id: 'bounce', label: 'Quicar' },
  { id: 'wave', label: 'Onda' },
];

const CATEGORIES: Array<'Todos' | 'Favoritas' | StickerCategory> = [
  'Todos',
  'Favoritas',
  'Geométricas',
  'Badges IG',
  'Frases',
  'Rotina',
  'Negócios',
  'Lote',
  'PNGs',
];

function mapEditoriaToLibraryCategory(ed: CatalogStickerDef['editoria']): StickerCategory {
  if (ed === 'Formas Geométricas') return 'Geométricas';
  if (ed === 'Badges Instagram') return 'Badges IG';
  if (ed === 'Vendas & CTA') return 'Negócios';
  if (ed === 'Rotina & Dias' || ed === 'Treino & Café') return 'Rotina';
  return 'Frases';
}

export const StickerStudio: React.FC = () => {
  const {
    currentStory,
    selectedLayer,
    brand,
    stickers,
    addStickerTextLayer,
    addImageLayer,
    updateLayer,
    commitHistory,
    savePngToLibrary,
    toggleStickerFavorite,
    deleteSavedSticker,
    generateBatchStickers,
    showToast,
    isPlayingAnim,
    isExportingVideo,
    playAnimations,
    stopAnimations,
    exportStoryVideo,
  } = useStudio();

  const [subTab, setSubTab] = useState<StickerSubTab>('catalogo');

  // --- Catálogo "Toque, Copie e Cole" (estilo StoryLabs) ---
  const [catEditoria, setCatEditoria] = useState<CatalogEditoria>('Todos');
  const [catSearch, setCatSearch] = useState('');
  const [catColor, setCatColor] = useState('#FFFFFF');
  const [catAccent, setCatAccent] = useState<string>(brand.colors[0] || '#845EF7');
  const [catPreviewBg, setCatPreviewBg] = useState<PreviewBg>('checker');

  const filteredCatalog = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    return STORYLABS_STICKER_CATALOG.filter((item) => {
      if (catEditoria !== 'Todos' && item.editoria !== catEditoria) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.editoria.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [catEditoria, catSearch]);

  const catalogPreviews = useMemo(() => {
    return filteredCatalog.map((def) => ({
      def,
      rendered: renderCatalogSticker(def, catColor, catAccent),
    }));
  }, [filteredCatalog, catColor, catAccent]);

  const handleCopyCatalogSticker = async (def: CatalogStickerDef, dataUrl: string) => {
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast(`"${def.name}" copiada! Cole direto no Story do Instagram.`);
        return;
      }
      throw new Error();
    } catch {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `figurinha-${def.id}.png`;
      a.click();
      showToast(`"${def.name}" baixada em PNG transparente!`);
    }
  };

  const handleInsertCatalogSticker = async (
    def: CatalogStickerDef,
    rendered: { dataUrl: string; width: number; height: number }
  ) => {
    try {
      const assetId = await assetStore.registerAsset(rendered.dataUrl, def.name);
      const maxDim = 480;
      const sc = Math.min(maxDim / rendered.width, maxDim / rendered.height);
      addImageLayer(assetId, def.name, {
        w: Math.max(120, Math.round(rendered.width * sc)),
        h: Math.max(80, Math.round(rendered.height * sc)),
      });
      showToast(`"${def.name}" inserida no Story!`);
    } catch {
      // Storage persistence error already reported
    }
  };

  const handleSaveCatalogToLibrary = async (
    def: CatalogStickerDef,
    rendered: { dataUrl: string; width: number; height: number }
  ) => {
    try {
      const targetCat = mapEditoriaToLibraryCategory(def.editoria);
      await savePngToLibrary(rendered.dataUrl, def.name, targetCat, rendered.width, rendered.height);
      showToast(`"${def.name}" salva em ${targetCat} na Biblioteca!`);
    } catch {
      // Storage persistence error already reported
    }
  };

  // --- Advanced Text Creator state (syncs with selected StickerTextLayer if selected) ---
  const editingTextLayer = selectedLayer?.type === 'sticker' ? selectedLayer : null;
  const [draftText, setDraftText] = useState('Nova história\ncom estilo');
  const [draftFont, setDraftFont] = useState(brand.primaryFont || 'Playfair Display');
  const [draftSize, setDraftSize] = useState(64);
  const [draftAlign, setDraftAlign] = useState<TextAlignMode>('center');
  const [draftSpacing, setDraftSpacing] = useState(1);
  const [draftLineHeight, setDraftLineHeight] = useState(1.24);
  const [draftEffect, setDraftEffect] = useState<TextEffectStyle>('highlight');
  const [draftColor, setDraftColor] = useState('#FFFFFF');
  const [draftColor2, setDraftColor2] = useState<string>(brand.colors[0] || '#845EF7');
  const [draftCurveRadius, setDraftCurveRadius] = useState(250);
  const [draftCurveStrength, setDraftCurveStrength] = useState(0);
  const [draftTextGradient, setDraftTextGradient] = useState(false);
  const [draftNeonGlow, setDraftNeonGlow] = useState(0);
  const [draftNeonColor, setDraftNeonColor] = useState<string>(brand.colors[1] || '#FF6B8B');
  const [draftOutlineColor, setDraftOutlineColor] = useState('#FFFFFF');
  const [draftOutlineWidth, setDraftOutlineWidth] = useState(0);
  const [draftAnim, setDraftAnim] = useState<TextAnimationConfig>({
    type: 'none',
    duration: 1.2,
    delay: 0,
  });

  // Active values (either live selected layer or draft)
  const textVal = editingTextLayer ? editingTextLayer.text : draftText;
  const fontVal = editingTextLayer ? editingTextLayer.fontFamily : draftFont;
  const sizeVal = editingTextLayer ? editingTextLayer.fontSize : draftSize;
  const alignVal = editingTextLayer ? editingTextLayer.align : draftAlign;
  const spacingVal = editingTextLayer ? editingTextLayer.letterSpacing : draftSpacing;
  const lineHVal = editingTextLayer ? editingTextLayer.lineHeight : draftLineHeight;
  const effectVal = editingTextLayer ? editingTextLayer.effect : draftEffect;
  const colorVal = editingTextLayer ? editingTextLayer.color : draftColor;
  const color2Val = editingTextLayer ? editingTextLayer.color2 : draftColor2;
  const curveVal = editingTextLayer ? editingTextLayer.curveRadius : draftCurveRadius;
  const curveStrengthVal = editingTextLayer
    ? editingTextLayer.curveStrength ?? (editingTextLayer.effect === 'curved' ? 55 : 0)
    : draftCurveStrength;
  const textGradVal = editingTextLayer
    ? Boolean(editingTextLayer.textGradient) || editingTextLayer.effect === 'gradient'
    : draftTextGradient;
  const neonGlowVal = editingTextLayer
    ? editingTextLayer.neonGlow ?? (editingTextLayer.effect === 'neon' ? 34 : 0)
    : draftNeonGlow;
  const neonColVal = editingTextLayer
    ? editingTextLayer.neonColor || editingTextLayer.color || '#FF6B8B'
    : draftNeonColor;
  const outlineColVal = editingTextLayer ? editingTextLayer.outlineColor : draftOutlineColor;
  const outlineWVal = editingTextLayer ? editingTextLayer.outlineWidth : draftOutlineWidth;
  const animVal: TextAnimationConfig = editingTextLayer
    ? editingTextLayer.animation || { type: 'none', duration: 1.2, delay: 0 }
    : draftAnim;

  const patchText = (patch: Partial<StickerTextLayer>, commit = false) => {
    if (editingTextLayer) {
      updateLayer(
        editingTextLayer.id,
        (l) => (l.type === 'sticker' ? { ...l, ...patch, name: (patch.text ?? l.text).slice(0, 22) || 'Texto' } : l),
        commit
      );
    } else {
      if (patch.text !== undefined) setDraftText(patch.text);
      if (patch.fontFamily !== undefined) setDraftFont(patch.fontFamily);
      if (patch.fontSize !== undefined) setDraftSize(patch.fontSize);
      if (patch.align !== undefined) setDraftAlign(patch.align);
      if (patch.letterSpacing !== undefined) setDraftSpacing(patch.letterSpacing);
      if (patch.lineHeight !== undefined) setDraftLineHeight(patch.lineHeight);
      if (patch.effect !== undefined) setDraftEffect(patch.effect);
      if (patch.color !== undefined) setDraftColor(patch.color);
      if (patch.color2 !== undefined) setDraftColor2(patch.color2);
      if (patch.curveRadius !== undefined) setDraftCurveRadius(patch.curveRadius);
      if (patch.curveStrength !== undefined) setDraftCurveStrength(patch.curveStrength);
      if (patch.textGradient !== undefined) setDraftTextGradient(patch.textGradient);
      if (patch.neonGlow !== undefined) setDraftNeonGlow(patch.neonGlow);
      if (patch.neonColor !== undefined) setDraftNeonColor(patch.neonColor);
      if (patch.outlineColor !== undefined) setDraftOutlineColor(patch.outlineColor);
      if (patch.outlineWidth !== undefined) setDraftOutlineWidth(patch.outlineWidth);
      if (patch.animation !== undefined) setDraftAnim(patch.animation);
    }
  };

  const patchAnim = (patch: Partial<TextAnimationConfig>, commit = false, autoPreview = false) => {
    const next: TextAnimationConfig = {
      type: animVal.type,
      duration: animVal.duration,
      delay: animVal.delay,
      ...patch,
    };
    patchText({ animation: next }, commit);
    if (autoPreview && editingTextLayer && next.type !== 'none') {
      window.setTimeout(() => playAnimations(), 30);
    }
  };

  const handleAddTextToStory = () => {
    const clean = draftText.trim();
    if (!clean) {
      showToast('Digite algum texto primeiro.');
      return;
    }
    addStickerTextLayer({
      text: clean,
      fontFamily: draftFont,
      fontSize: draftSize,
      align: draftAlign,
      letterSpacing: draftSpacing,
      lineHeight: draftLineHeight,
      effect: draftEffect,
      color: draftColor,
      color2: draftColor2,
      curveRadius: draftCurveRadius,
      curveStrength: draftCurveStrength,
      textGradient: draftTextGradient,
      neonGlow: draftNeonGlow,
      neonColor: draftNeonColor,
      outlineColor: draftOutlineColor,
      outlineWidth: draftEffect === 'diecut' ? Math.max(18, draftOutlineWidth) : draftOutlineWidth,
      animation: draftAnim.type !== 'none' ? { ...draftAnim } : undefined,
    });
    if (draftAnim.type !== 'none') {
      window.setTimeout(() => playAnimations(), 40);
    }
    showToast('Texto adicionado ao Story!');
  };

  const handleSaveCurrentTextAsPng = async () => {
    const target: StickerTextLayer = editingTextLayer || {
      id: 'tmp_save',
      type: 'sticker',
      name: draftText.slice(0, 22),
      x: 540,
      y: 960,
      w: 820,
      h: 280,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: 'soft',
      shadowBlur: 14,
      visible: true,
      locked: false,
      text: draftText.trim() || 'FIGURINHA',
      fontFamily: draftFont,
      fontSize: draftSize,
      fontWeight: 700,
      align: draftAlign,
      letterSpacing: draftSpacing,
      lineHeight: draftLineHeight,
      color: draftColor,
      color2: draftColor2,
      effect: draftEffect,
      curveRadius: draftCurveRadius,
      curveStrength: draftCurveStrength,
      textGradient: draftTextGradient,
      neonGlow: draftNeonGlow,
      neonColor: draftNeonColor,
      maxWidth: 760,
      outlineColor: draftOutlineColor,
      outlineWidth: draftEffect === 'diecut' ? Math.max(18, draftOutlineWidth) : draftOutlineWidth,
    };
    const trimmed = renderIsolatedLayerCanvas(target, currentStory, brand);
    await savePngToLibrary(
      trimmed.toDataURL('image/png'),
      target.text.replace(/\n/g, ' ').slice(0, 24),
      'Frases',
      trimmed.width,
      trimmed.height
    );
    showToast('Figurinha PNG transparente salva na Biblioteca!');
  };

  // --- PNG Customizer State ---
  const [pngSourceImg, setPngSourceImg] = useState<HTMLImageElement | null>(null);
  const [pngName, setPngName] = useState('PNG Personalizado');
  const [pngOpts, setPngOpts] = useState<PngCustomizerOptions>({
    enableTint: false,
    tintColor: brand.colors[0] || '#845EF7',
    outlineWidth: 0,
    outlineColor: '#FFFFFF',
    shadowBlur: 0,
    blur: 0,
    opacity: 100,
  });
  const pngPreviewRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cvs = pngPreviewRef.current;
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, cvs.width, cvs.height);
    if (!pngSourceImg) return;
    const processed = renderCustomizedPng(pngSourceImg, pngOpts, 320);
    const sc = Math.min((cvs.width - 16) / processed.width, (cvs.height - 16) / processed.height);
    const dw = processed.width * sc;
    const dh = processed.height * sc;
    ctx.drawImage(processed, (cvs.width - dw) / 2, (cvs.height - dh) / 2, dw, dh);
  }, [pngSourceImg, pngOpts]);

  const handleUploadPng = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        setPngSourceImg(img);
        setPngName(file.name.replace(/\.[^.]+$/, '').slice(0, 22));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleInsertCustomPng = async (alsoSaveToLib: boolean) => {
    if (!pngSourceImg) return;
    const processed = renderCustomizedPng(pngSourceImg, pngOpts, 640);
    const dataUrl = processed.toDataURL('image/png');
    try {
      if (alsoSaveToLib) {
        await savePngToLibrary(dataUrl, pngName, 'PNGs', processed.width, processed.height);
        showToast('PNG salvo na Biblioteca!');
      } else {
        const assetId = await assetStore.registerAsset(dataUrl, pngName);
        const maxDim = 480;
        const sc = Math.min(maxDim / processed.width, maxDim / processed.height);
        addImageLayer(assetId, pngName, {
          w: Math.round(processed.width * sc),
          h: Math.round(processed.height * sc),
        });
        showToast('PNG personalizado inserido no Story!');
      }
    } catch {
      // Storage persistence error already reported
    }
  };

  // --- Batch Generator State ---
  const [batchInput, setBatchInput] = useState(
    'BOM DIA\nMETA DO DIA\nBASTIDORES\nNOVIDADE NO AR\nLINK NA BIO'
  );
  const [batchEffect, setBatchEffect] = useState<TextEffectStyle>('diecut');
  const [batchBusy, setBatchBusy] = useState(false);

  const handleGenerateBatch = async () => {
    const lines = batchInput.split('\n').filter((l) => l.trim().length > 0);
    if (lines.length === 0) {
      showToast('Cole pelo menos uma frase por linha.');
      return;
    }
    setBatchBusy(true);
    try {
      await generateBatchStickers(lines, batchEffect);
      setSubTab('biblioteca');
    } finally {
      setBatchBusy(false);
    }
  };

  // --- Library State ---
  const [libCategory, setLibCategory] = useState<'Todos' | 'Favoritas' | StickerCategory>('Todos');
  const [libSearch, setLibSearch] = useState('');
  const [previewBg, setPreviewBg] = useState<PreviewBg>('checker');

  const filteredStickers = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return stickers.filter((s) => {
      if (libCategory === 'Favoritas' && !s.favorite) return false;
      if (libCategory !== 'Todos' && libCategory !== 'Favoritas' && s.category !== libCategory) return false;
      if (q && !s.name.toLowerCase().includes(q) && !s.category.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [stickers, libCategory, libSearch]);

  const copyLibrarySticker = async (assetId: string, name: string) => {
    const dataUrl = assetStore.getDataUrl(assetId);
    if (!dataUrl) return;
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast(`"${name}" copiada! Cole por cima do vídeo no Instagram.`);
        return;
      }
      throw new Error();
    } catch {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${name.replace(/\s+/g, '_')}.png`;
      a.click();
      showToast('PNG transparente baixado!');
    }
  };

  const handleCopyCurrentTextPngNow = async () => {
    const target: StickerTextLayer = editingTextLayer || {
      id: 'tmp_copy',
      type: 'sticker',
      name: draftText.slice(0, 22),
      x: 540,
      y: 960,
      w: 820,
      h: 280,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: 'soft',
      shadowBlur: 14,
      visible: true,
      locked: false,
      text: draftText.trim() || 'FIGURINHA',
      fontFamily: draftFont,
      fontSize: draftSize,
      fontWeight: 700,
      align: draftAlign,
      letterSpacing: draftSpacing,
      lineHeight: draftLineHeight,
      color: draftColor,
      color2: draftColor2,
      effect: draftEffect,
      curveRadius: draftCurveRadius,
      maxWidth: 760,
      outlineColor: draftOutlineColor,
      outlineWidth: draftEffect === 'diecut' ? Math.max(18, draftOutlineWidth) : draftOutlineWidth,
    };
    const trimmed = renderIsolatedLayerCanvas(target, currentStory, brand);
    const blob = await new Promise<Blob | null>((res) => trimmed.toBlob(res, 'image/png', 1.0));
    if (!blob) return;
    try {
      if (navigator.clipboard && 'ClipboardItem' in window) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast('Texto copiado como PNG transparente! Cole direto no Instagram.');
        return;
      }
      throw new Error();
    } catch {
      const a = document.createElement('a');
      a.href = trimmed.toDataURL('image/png');
      a.download = `texto-${Date.now()}.png`;
      a.click();
      showToast('Texto baixado em PNG transparente!');
    }
  };

  return (
    <div className="space-y-3.5">
      {/* Sub-navigation Segmented Control */}
      <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#090D18] border border-white/10">
        {(
          [
            { id: 'catalogo', label: 'Catálogo', icon: <Sparkles className="w-3 h-3" /> },
            { id: 'texto', label: 'Texto', icon: <Type className="w-3 h-3" /> },
            { id: 'png', label: 'PNG', icon: <ImagePlus className="w-3 h-3" /> },
            { id: 'lote', label: 'Lote', icon: <Layers className="w-3 h-3" /> },
            { id: 'biblioteca', label: `Bib(${stickers.length})`, icon: <BookmarkPlus className="w-3 h-3" /> },
          ] as Array<{ id: StickerSubTab; label: string; icon: React.ReactNode }>
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1 transition whitespace-nowrap ${
              subTab === tab.id ? 'bg-[#845EF7] text-white shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            {tab.icon}
            <span className="truncate">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ================= SUB-TAB 0: CATÁLOGO TOQUE, COPIE E COLE ================= */}
      {subTab === 'catalogo' && (
        <div className="space-y-3 text-xs">
          <div className="p-2.5 rounded-xl bg-[#090D18] border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-white">Toque, Copie e Cole (PNG)</span>
              <div className="flex items-center bg-[#131A2E] border border-white/10 rounded-lg p-0.5">
                {(
                  [
                    { id: 'checker', label: 'Quad.' },
                    { id: 'black', label: 'Preto' },
                    { id: 'white', label: 'Branco' },
                  ] as Array<{ id: PreviewBg; label: string }>
                ).map((bg) => (
                  <button
                    key={bg.id}
                    type="button"
                    onClick={() => setCatPreviewBg(bg.id)}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold transition ${
                      catPreviewBg === bg.id ? 'bg-[#845EF7] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {bg.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Global Recolor Bar */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] text-slate-400">Cor:</span>
                {['#FFFFFF', '#0F172A', '#FDF6EC', ...brand.colors.slice(0, 3)].map((hex, i) => (
                  <button
                    key={`${hex}_${i}`}
                    type="button"
                    onClick={() => setCatColor(hex)}
                    className={`w-5 h-5 rounded-full border transition hover:scale-110 ${
                      catColor.toLowerCase() === hex.toLowerCase()
                        ? 'border-white ring-2 ring-[#845EF7]'
                        : 'border-white/30'
                    }`}
                    style={{ backgroundColor: hex }}
                    title={`Recolorir figurinhas para ${hex}`}
                  />
                ))}
                <input
                  type="color"
                  value={catColor}
                  onChange={(e) => setCatColor(e.target.value)}
                  className="w-5 h-5 bg-transparent cursor-pointer"
                  title="Cor principal personalizada"
                />
              </div>
              <div className="flex items-center gap-1">
                <span className="text-[10.5px] text-slate-400">Destaque:</span>
                <input
                  type="color"
                  value={catAccent}
                  onChange={(e) => setCatAccent(e.target.value)}
                  className="w-5 h-5 bg-transparent cursor-pointer"
                  title="Cor de destaque"
                />
              </div>
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={catSearch}
                onChange={(e) => setCatSearch(e.target.value)}
                placeholder="Buscar figurinha (arco, verificado, ao vivo, link...)"
                className="w-full bg-[#131A2E] border border-white/10 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-white outline-none focus:border-[#845EF7]"
              />
            </div>
          </div>

          {/* Editorias Filter */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {CATALOG_EDITORIAS.map((ed) => (
              <button
                key={ed}
                type="button"
                onClick={() => setCatEditoria(ed)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition ${
                  catEditoria === ed
                    ? 'bg-[#845EF7] text-white'
                    : 'bg-slate-800/75 text-slate-400 hover:text-white'
                }`}
              >
                {ed}
              </button>
            ))}
          </div>

          {/* Catalog Grid */}
          <div className="grid grid-cols-2 gap-2">
            {catalogPreviews.map(({ def, rendered }) => {
              const bgClass =
                catPreviewBg === 'white'
                  ? 'bg-white'
                  : catPreviewBg === 'black'
                  ? 'bg-black'
                  : 'checker-bg';
              return (
                <div
                  key={def.id}
                  className="rounded-xl bg-[#0B1020] border border-white/10 overflow-hidden flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => handleCopyCatalogSticker(def, rendered.dataUrl)}
                    className={`h-24 p-2.5 flex items-center justify-center relative group ${bgClass}`}
                    title="Toque para copiar PNG transparente"
                  >
                    <img
                      src={rendered.dataUrl}
                      alt={def.name}
                      className="max-w-full max-h-full object-contain transition-transform group-hover:scale-105"
                    />
                  </button>
                  <div className="p-1.5 border-t border-white/5 flex items-center justify-between gap-1">
                    <span className="text-[10.5px] font-medium text-slate-200 truncate pl-1">
                      {def.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyCatalogSticker(def, rendered.dataUrl)}
                        className="px-2 py-1 rounded-md bg-[#845EF7]/20 hover:bg-[#845EF7] text-purple-200 hover:text-white text-[10px] font-bold flex items-center gap-0.5 transition"
                        title="Copiar PNG Transparente para colar no Instagram"
                      >
                        <ClipboardCopy className="w-3 h-3" />
                        Copiar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveCatalogToLibrary(def, rendered)}
                        className="p-1 rounded-md bg-slate-800 hover:bg-[#845EF7]/30 text-slate-300 hover:text-purple-200 transition"
                        title="Salvar na Biblioteca Local"
                      >
                        <BookmarkPlus className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInsertCatalogSticker(def, rendered)}
                        className="px-1.5 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold transition"
                        title="Inserir no Canvas"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 1: TEXTO AVANÇADO ================= */}
      {subTab === 'texto' && (
        <div className="space-y-3 text-xs">
          {editingTextLayer && (
            <div className="px-2.5 py-1.5 rounded-lg bg-[#845EF7]/15 border border-[#845EF7]/35 text-[11px] text-purple-200 flex items-center justify-between">
              <span>Editando camada selecionada no canvas</span>
              <span className="font-bold">Ao vivo</span>
            </div>
          )}

          <div>
            <label className="text-slate-400 block mb-1">Texto (quebra de linha automática ou Enter)</label>
            <textarea
              rows={2}
              value={textVal}
              onChange={(e) => patchText({ text: e.target.value })}
              onBlur={commitHistory}
              placeholder="Digite sua frase..."
              className="w-full bg-[#090D18] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-slate-400 block mb-1">Fonte</label>
              <select
                value={fontVal}
                onChange={(e) => patchText({ fontFamily: e.target.value }, true)}
                className="w-full bg-[#090D18] border border-white/10 rounded-lg px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-[#845EF7]"
              >
                {FONTS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-slate-400 block mb-1">Alinhamento</label>
              <div className="grid grid-cols-3 gap-1 bg-[#090D18] border border-white/10 rounded-lg p-0.5">
                {(
                  [
                    { id: 'left', icon: <AlignLeft className="w-3.5 h-3.5" /> },
                    { id: 'center', icon: <AlignCenter className="w-3.5 h-3.5" /> },
                    { id: 'right', icon: <AlignRight className="w-3.5 h-3.5" /> },
                  ] as Array<{ id: TextAlignMode; icon: React.ReactNode }>
                ).map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={() => patchText({ align: al.id }, true)}
                    className={`py-1.5 rounded-md flex items-center justify-center transition ${
                      alignVal === al.id ? 'bg-[#845EF7] text-white' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {al.icon}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Style Effects */}
          <div>
            <label className="text-slate-400 block mb-1.5">Estilo & Efeito Especial</label>
            <div className="grid grid-cols-4 gap-1.5">
              {TEXT_EFFECTS.map((ef) => (
                <button
                  key={ef.id}
                  type="button"
                  onClick={() =>
                    patchText(
                      {
                        effect: ef.id,
                        outlineWidth: ef.id === 'diecut' ? Math.max(20, outlineWVal) : outlineWVal,
                      },
                      true
                    )
                  }
                  className={`py-1.5 px-1 rounded-lg text-[11px] font-semibold transition ${
                    effectVal === ef.id
                      ? 'bg-[#845EF7] text-white shadow'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {ef.label}
                </button>
              ))}
            </div>
          </div>

          {/* Typography Sliders */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Tamanho</span>
                <span className="font-mono tabular-nums text-white">{sizeVal}px</span>
              </div>
              <input
                type="range"
                min={24}
                max={140}
                value={sizeVal}
                onChange={(e) => patchText({ fontSize: Number(e.target.value) })}
                onMouseUp={commitHistory}
                className="studio-slider"
              />
            </div>
            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Espaçamento</span>
                <span className="font-mono tabular-nums text-white">{spacingVal}px</span>
              </div>
              <input
                type="range"
                min={-4}
                max={24}
                value={spacingVal}
                onChange={(e) => patchText({ letterSpacing: Number(e.target.value) })}
                onMouseUp={commitHistory}
                className="studio-slider"
              />
            </div>
          </div>

          {/* Composable Arch/Curve + Gradient + Neon Glow Studio Card */}
          <div className="p-2.5 rounded-xl bg-[#090D18] border border-[#845EF7]/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-purple-200 text-[11px]">Arco, Degradê & Brilho Neon (Combináveis)</span>
              {(Math.abs(curveStrengthVal) > 0 || textGradVal || neonGlowVal > 0) && (
                <button
                  type="button"
                  onClick={() => patchText({ curveStrength: 0, textGradient: false, neonGlow: 0 }, true)}
                  className="text-[10px] text-slate-400 hover:text-white"
                >
                  Zerar
                </button>
              )}
            </div>

            <div>
              <div className="flex justify-between text-slate-400 mb-0.5 text-[10.5px]">
                <span>Curvatura (Arco Cima / Baixo)</span>
                <span className="font-mono tabular-nums text-white">
                  {curveStrengthVal > 0 ? '+' : ''}
                  {curveStrengthVal}°
                </span>
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                step={2}
                value={curveStrengthVal}
                onChange={(e) => patchText({ curveStrength: Number(e.target.value) })}
                onMouseUp={commitHistory}
                className="studio-slider"
              />
            </div>

            {Math.abs(curveStrengthVal) >= 4 && (
              <div>
                <div className="flex justify-between text-slate-400 mb-0.5 text-[10.5px]">
                  <span>Raio do Arco</span>
                  <span className="font-mono tabular-nums text-white">{curveVal}px</span>
                </div>
                <input
                  type="range"
                  min={120}
                  max={480}
                  value={curveVal}
                  onChange={(e) => patchText({ curveRadius: Number(e.target.value) })}
                  onMouseUp={commitHistory}
                  className="studio-slider"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-0.5">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer bg-slate-800/80 rounded-lg px-2 py-1.5">
                <input
                  type="checkbox"
                  checked={textGradVal}
                  onChange={(e) => patchText({ textGradient: e.target.checked }, true)}
                  className="accent-[#845EF7]"
                />
                Degradê Texto
              </label>
              <div className="flex items-center justify-between bg-slate-800/80 rounded-lg px-2 py-1">
                <span className="text-[10.5px] font-semibold text-slate-300">Cor Neon</span>
                <input
                  type="color"
                  value={neonColVal.startsWith('#') ? neonColVal : '#FF6B8B'}
                  onChange={(e) =>
                    patchText({ neonColor: e.target.value, neonGlow: Math.max(18, neonGlowVal) })
                  }
                  onBlur={commitHistory}
                  className="w-5 h-5 bg-transparent cursor-pointer"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-slate-400 mb-0.5 text-[10.5px]">
                <span>Intensidade do Brilho Neon</span>
                <span className="font-mono tabular-nums text-white">{neonGlowVal}</span>
              </div>
              <input
                type="range"
                min={0}
                max={60}
                step={2}
                value={neonGlowVal}
                onChange={(e) => patchText({ neonGlow: Number(e.target.value) })}
                onMouseUp={commitHistory}
                className="studio-slider"
              />
            </div>
          </div>

          {Math.abs(curveStrengthVal) < 4 && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Altura da Linha</span>
                  <span className="font-mono tabular-nums text-white">{lineHVal.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={0.95}
                  max={1.8}
                  step={0.05}
                  value={lineHVal}
                  onChange={(e) => patchText({ lineHeight: Number(e.target.value) })}
                  onMouseUp={commitHistory}
                  className="studio-slider"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Contorno</span>
                  <span className="font-mono tabular-nums text-white">{outlineWVal}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={34}
                  value={outlineWVal}
                  onChange={(e) => patchText({ outlineWidth: Number(e.target.value) })}
                  onMouseUp={commitHistory}
                  className="studio-slider"
                />
              </div>
            </div>
          )}

          {/* Colors */}
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-3 gap-2">
              <label className="flex items-center justify-between bg-[#090D18] border border-white/10 rounded-lg px-2 py-1.5">
                <span className="text-[11px] text-slate-300">Cor 1</span>
                <input
                  type="color"
                  value={colorVal}
                  onChange={(e) => patchText({ color: e.target.value }, true)}
                  className="w-6 h-6 bg-transparent cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between bg-[#090D18] border border-white/10 rounded-lg px-2 py-1.5">
                <span className="text-[11px] text-slate-300">Fundo/2</span>
                <input
                  type="color"
                  value={color2Val}
                  onChange={(e) => patchText({ color2: e.target.value }, true)}
                  className="w-6 h-6 bg-transparent cursor-pointer"
                />
              </label>
              <label className="flex items-center justify-between bg-[#090D18] border border-white/10 rounded-lg px-2 py-1.5">
                <span className="text-[11px] text-slate-300">Borda</span>
                <input
                  type="color"
                  value={outlineColVal}
                  onChange={(e) => patchText({ outlineColor: e.target.value }, true)}
                  className="w-6 h-6 bg-transparent cursor-pointer"
                />
              </label>
            </div>
            <BrandSwatches
              activeColor={colorVal}
              onPick={(hex) => patchText({ color: hex }, true)}
            />
          </div>

          {/* Reels / Stories Text Animation Controls */}
          <div className="border-t border-white/10 pt-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-200">Animação Reels / Stories</span>
              {animVal.type !== 'none' && (
                <button
                  type="button"
                  onClick={() => (isPlayingAnim ? stopAnimations() : playAnimations())}
                  className="text-[11px] font-semibold text-[#845EF7] hover:text-purple-300 flex items-center gap-1"
                >
                  {isPlayingAnim ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                  {isPlayingAnim ? 'Parar' : 'Testar'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1">
              {TEXT_ANIMATIONS.map((an) => (
                <button
                  key={an.id}
                  type="button"
                  onClick={() => patchAnim({ type: an.id }, true, true)}
                  className={`py-1.5 px-1 rounded-lg text-[10.5px] font-semibold transition truncate ${
                    animVal.type === an.id
                      ? 'bg-[#845EF7] text-white shadow'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {an.label}
                </button>
              ))}
            </div>

            {animVal.type !== 'none' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Duração</span>
                      <span className="font-mono tabular-nums text-white">{animVal.duration.toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0.4}
                      max={3.0}
                      step={0.1}
                      value={animVal.duration}
                      onChange={(e) => patchAnim({ duration: Number(e.target.value) })}
                      onMouseUp={commitHistory}
                      className="studio-slider"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Atraso (Delay)</span>
                      <span className="font-mono tabular-nums text-white">{animVal.delay.toFixed(1)}s</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={3.0}
                      step={0.1}
                      value={animVal.delay}
                      onChange={(e) => patchAnim({ delay: Number(e.target.value) })}
                      onMouseUp={commitHistory}
                      className="studio-slider"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => (isPlayingAnim ? stopAnimations() : playAnimations())}
                    className="py-1.5 px-2.5 rounded-lg bg-[#845EF7]/20 hover:bg-[#845EF7]/35 border border-[#845EF7]/40 text-purple-100 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition"
                  >
                    {isPlayingAnim ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                    {isPlayingAnim ? 'Parar Prévia' : 'Testar no Canvas'}
                  </button>
                  <button
                    type="button"
                    disabled={isExportingVideo}
                    onClick={() => exportStoryVideo('current')}
                    className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-100 font-semibold text-[11px] flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                  >
                    <Film className="w-3 h-3 text-[#FF6B8B]" />
                    {isExportingVideo ? 'Gravando...' : 'Exportar Vídeo'}
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={handleAddTextToStory}
              className="py-2.5 px-3 rounded-xl accent-grad text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-lg shadow-[#845EF7]/20"
            >
              <Plus className="w-3.5 h-3.5" />
              Inserir no Story
            </button>
            <button
              type="button"
              onClick={handleCopyCurrentTextPngNow}
              className="py-2.5 px-3 rounded-xl bg-[#845EF7]/20 hover:bg-[#845EF7]/35 border border-[#845EF7]/45 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition"
            >
              <ClipboardCopy className="w-3.5 h-3.5 text-[#FF6B8B]" />
              Copiar PNG Agora
            </button>
          </div>
          <button
            type="button"
            onClick={handleSaveCurrentTextAsPng}
            className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition"
          >
            <BookmarkPlus className="w-3.5 h-3.5 text-[#845EF7]" />
            Salvar Figurinha na Biblioteca Local
          </button>
        </div>
      )}

      {/* ================= SUB-TAB 2: PERSONALIZADOR PNG ================= */}
      {subTab === 'png' && (
        <div className="space-y-3 text-xs">
          <div className="flex items-center gap-3">
            <div className="w-28 h-28 rounded-xl checker-bg border border-white/15 overflow-hidden shrink-0 flex items-center justify-center">
              <canvas ref={pngPreviewRef} width={224} height={224} className="w-full h-full object-contain" />
            </div>
            <div className="flex-1 space-y-2">
              <label className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 font-semibold text-center flex items-center justify-center gap-1.5 cursor-pointer transition">
                <Upload className="w-3.5 h-3.5 text-[#845EF7]" />
                Importar PNG / SVG
                <input type="file" accept="image/png,image/svg+xml,image/webp,image/*" onChange={handleUploadPng} className="hidden" />
              </label>
              <button
                type="button"
                disabled={!pngSourceImg}
                onClick={() => handleInsertCustomPng(false)}
                className="w-full py-2 px-3 rounded-xl accent-grad text-white font-bold disabled:opacity-35 transition"
              >
                Inserir no Story
              </button>
              <button
                type="button"
                disabled={!pngSourceImg}
                onClick={() => handleInsertCustomPng(true)}
                className="w-full py-1.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 font-semibold disabled:opacity-35 transition"
              >
                Salvar na Biblioteca
              </button>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-medium">Recolorir Silhueta (Tint)</span>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={pngOpts.tintColor}
                  onChange={(e) => setPngOpts((p) => ({ ...p, tintColor: e.target.value, enableTint: true }))}
                  className="w-6 h-6 bg-transparent cursor-pointer"
                />
                <input
                  type="checkbox"
                  checked={pngOpts.enableTint}
                  onChange={(e) => setPngOpts((p) => ({ ...p, enableTint: e.target.checked }))}
                  className="w-4 h-4 accent-[#845EF7]"
                />
              </div>
            </div>
            <BrandSwatches
              activeColor={pngOpts.enableTint ? pngOpts.tintColor : undefined}
              onPick={(hex) => setPngOpts((p) => ({ ...p, tintColor: hex, enableTint: true }))}
            />

            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Contorno Radial (Adesivo)</span>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={pngOpts.outlineColor}
                    onChange={(e) => setPngOpts((p) => ({ ...p, outlineColor: e.target.value }))}
                    className="w-4 h-4 bg-transparent cursor-pointer"
                  />
                  <span className="font-mono tabular-nums text-white">{pngOpts.outlineWidth}px</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                value={pngOpts.outlineWidth}
                onChange={(e) => setPngOpts((p) => ({ ...p, outlineWidth: Number(e.target.value) }))}
                className="studio-slider"
              />
            </div>

            <div>
              <div className="flex justify-between text-slate-400 mb-1">
                <span>Sombra Projetada</span>
                <span className="font-mono tabular-nums text-white">{pngOpts.shadowBlur}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={32}
                value={pngOpts.shadowBlur}
                onChange={(e) => setPngOpts((p) => ({ ...p, shadowBlur: Number(e.target.value) }))}
                className="studio-slider"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Desfoque</span>
                  <span className="font-mono tabular-nums text-white">{pngOpts.blur}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={14}
                  value={pngOpts.blur}
                  onChange={(e) => setPngOpts((p) => ({ ...p, blur: Number(e.target.value) }))}
                  className="studio-slider"
                />
              </div>
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Opacidade</span>
                  <span className="font-mono tabular-nums text-white">{pngOpts.opacity}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={pngOpts.opacity}
                  onChange={(e) => setPngOpts((p) => ({ ...p, opacity: Number(e.target.value) }))}
                  className="studio-slider"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 3: GERADOR EM LOTE ================= */}
      {subTab === 'lote' && (
        <div className="space-y-3 text-xs">
          <p className="text-slate-400 leading-relaxed">
            Cole várias frases (uma por linha). O estúdio gera automaticamente figurinhas PNG transparentes recortadas usando a fonte e as 5 cores do seu Kit de Marca.
          </p>
          <textarea
            rows={5}
            value={batchInput}
            onChange={(e) => setBatchInput(e.target.value)}
            className="w-full bg-[#090D18] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7] font-medium leading-relaxed"
            placeholder={'BOM DIA\nROTINA\nNOVIDADE'}
          />
          <div>
            <label className="text-slate-400 block mb-1.5">Estilo do Pacote</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['diecut', 'highlight', 'pill', 'neon', 'gradient', 'extrude'] as TextEffectStyle[]).map((ef) => (
                <button
                  key={ef}
                  type="button"
                  onClick={() => setBatchEffect(ef)}
                  className={`py-1.5 rounded-lg text-[11px] font-semibold transition ${
                    batchEffect === ef ? 'bg-[#845EF7] text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {TEXT_EFFECTS.find((x) => x.id === ef)?.label}
                </button>
              ))}
            </div>
          </div>
          <button
            type="button"
            disabled={batchBusy}
            onClick={handleGenerateBatch}
            className="w-full py-2.5 rounded-xl accent-grad text-white font-bold text-xs shadow-lg shadow-[#845EF7]/20 disabled:opacity-50"
          >
            {batchBusy ? 'Gerando pacote PNG...' : 'Gerar & Salvar Pacote na Biblioteca'}
          </button>
        </div>
      )}

      {/* ================= SUB-TAB 4: BIBLIOTECA LOCAL ================= */}
      {subTab === 'biblioteca' && (
        <div className="space-y-3 text-xs">
          {/* Search & Preview BG Switch */}
          <div className="flex items-center gap-2">
            <div className="flex-1 relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={libSearch}
                onChange={(e) => setLibSearch(e.target.value)}
                placeholder="Buscar figurinha..."
                className="w-full bg-[#090D18] border border-white/10 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-white outline-none focus:border-[#845EF7]"
              />
            </div>
            <div className="flex items-center bg-[#090D18] border border-white/10 rounded-lg p-0.5 shrink-0">
              {(
                [
                  { id: 'checker', label: 'Quad.' },
                  { id: 'black', label: 'Preto' },
                  { id: 'white', label: 'Branco' },
                ] as Array<{ id: PreviewBg; label: string }>
              ).map((bg) => (
                <button
                  key={bg.id}
                  type="button"
                  onClick={() => setPreviewBg(bg.id)}
                  className={`px-2 py-1 rounded text-[10px] font-semibold transition ${
                    previewBg === bg.id ? 'bg-[#845EF7] text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {bg.label}
                </button>
              ))}
            </div>
          </div>

          {/* Categories */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setLibCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition ${
                  libCategory === cat
                    ? 'bg-[#845EF7] text-white'
                    : 'bg-slate-800/70 text-slate-400 hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Stickers Grid */}
          {filteredStickers.length === 0 ? (
            <div className="py-8 text-center text-slate-400 bg-[#090D18]/60 rounded-xl border border-white/5">
              Nenhuma figurinha encontrada nesta categoria.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {filteredStickers.map((st) => {
                const url = assetStore.getDataUrl(st.assetId);
                const bgClass =
                  previewBg === 'white'
                    ? 'bg-white'
                    : previewBg === 'black'
                    ? 'bg-black'
                    : 'checker-bg';
                return (
                  <div
                    key={st.id}
                    className="rounded-xl bg-[#0B1020] border border-white/10 overflow-hidden flex flex-col"
                  >
                    <div
                      onClick={() => {
                        const maxDim = 480;
                        const sc = Math.min(maxDim / (st.width || 400), maxDim / (st.height || 200));
                        addImageLayer(st.assetId, st.name, {
                          w: Math.max(120, Math.round((st.width || 400) * sc)),
                          h: Math.max(80, Math.round((st.height || 200) * sc)),
                        });
                        showToast(`"${st.name}" inserida no Story!`);
                      }}
                      className={`h-24 p-2 flex items-center justify-center cursor-pointer relative group ${bgClass}`}
                      title="Clique para inserir no Story"
                    >
                      {url ? (
                        <img
                          src={url}
                          alt={st.name}
                          className="max-w-full max-h-full object-contain transition-transform group-hover:scale-105"
                        />
                      ) : (
                        <span className="text-[10px] text-slate-500">Carregando...</span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleStickerFavorite(st.id);
                        }}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/50 flex items-center justify-center"
                        title="Favoritar"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            st.favorite ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                          }`}
                        />
                      </button>
                    </div>
                    <div className="px-2 py-1.5 flex items-center justify-between gap-1 border-t border-white/5">
                      <span className="text-[10.5px] font-medium text-slate-200 truncate">{st.name}</span>
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyLibrarySticker(st.assetId, st.name)}
                          className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-white"
                          title="Copiar PNG Transparente"
                        >
                          <ClipboardCopy className="w-3 h-3" />
                        </button>
                        <a
                          href={url || '#'}
                          download={`${st.name.replace(/\s+/g, '_')}.png`}
                          className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-white"
                          title="Baixar PNG"
                        >
                          <Download className="w-3 h-3" />
                        </a>
                        <button
                          type="button"
                          onClick={() => deleteSavedSticker(st.id)}
                          className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                          title="Excluir"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
