import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Crosshair,
  Eye,
  RotateCcw,
  Scissors,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  CutoutMode,
  MagicCutoutResult,
  processMagicBackgroundRemoval,
} from '../canvasEngine/bgRemover';
import { assetStore } from '../storage/indexedDB';
import { useStudio } from '../store/useStudioStore';
import { ImageLayer } from '../types/studio';

export const MagicCutoutModal: React.FC = () => {
  const {
    magicCutoutLayerId,
    setMagicCutoutLayerId,
    currentStory,
    applyCutoutToLayer,
  } = useStudio();

  const targetLayer = useMemo(() => {
    if (!magicCutoutLayerId || !currentStory) return null;
    const found = currentStory.layers.find((l) => l.id === magicCutoutLayerId);
    return found && found.type === 'image' ? (found as ImageLayer) : null;
  }, [magicCutoutLayerId, currentStory]);

  const [mode, setMode] = useState<CutoutMode>('edge');
  const [tolerance, setTolerance] = useState(34);
  const [feather, setFeather] = useState(12);
  const [trimTransparent, setTrimTransparent] = useState(true);
  const [seedNorm, setSeedNorm] = useState<{ x: number; y: number } | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [result, setResult] = useState<MagicCutoutResult | null>(null);
  const [saving, setSaving] = useState(false);

  // Reset controls whenever modal opens for a layer
  useEffect(() => {
    if (!targetLayer) return;
    setMode('edge');
    setTolerance(34);
    setFeather(12);
    setTrimTransparent(true);
    setSeedNorm(null);
    setShowOriginal(false);
  }, [targetLayer?.id]);

  // Run client-side background removal whenever controls change
  useEffect(() => {
    if (!targetLayer) {
      setResult(null);
      return;
    }
    const img = assetStore.getImage(targetLayer.assetId);
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const timer = window.setTimeout(() => {
      try {
        const res = processMagicBackgroundRemoval(img, {
          mode,
          tolerance,
          feather,
          seedNorm,
          trimTransparent: false, // keep alignment during interactive preview
          maxDimension: 720,
        });
        setResult(res);
      } catch {
        setResult(null);
      }
    }, 40);

    return () => window.clearTimeout(timer);
  }, [targetLayer, mode, tolerance, feather, seedNorm]);

  if (!targetLayer) return null;

  const originalUrl = assetStore.getDataUrl(targetLayer.assetId);

  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setSeedNorm({ x: nx, y: ny });
    setShowOriginal(false);
  };

  const handleApply = async (saveToStickers: boolean) => {
    const img = assetStore.getImage(targetLayer.assetId);
    if (!img || !img.complete || img.naturalWidth === 0) return;
    setSaving(true);
    try {
      const finalCut = processMagicBackgroundRemoval(img, {
        mode,
        tolerance,
        feather,
        seedNorm,
        trimTransparent,
        maxDimension: 1080,
      });
      await applyCutoutToLayer(
        targetLayer.id,
        finalCut.dataUrl,
        finalCut.width,
        finalCut.height,
        saveToStickers
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      onClick={() => setMagicCutoutLayerId(null)}
      role="dialog"
      aria-modal="true"
      aria-label="Removedor de Fundo Mágico"
    >
      <div
        className="w-full max-w-2xl studio-panel rounded-2xl border border-white/15 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl accent-grad flex items-center justify-center text-white shrink-0">
              <Wand2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">
                Removedor de Fundo Mágico
              </h2>
              <p className="text-[11px] text-slate-400 truncate">
                Toque no fundo da imagem para escolher a cor a remover
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMagicCutoutLayerId(null)}
            className="w-8 h-8 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center transition"
            aria-label="Fechar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 grid grid-cols-1 md:grid-cols-[1.25fr_1fr] gap-4 overflow-y-auto">
          {/* Interactive Checkerboard Preview */}
          <div className="flex flex-col gap-2">
            <div
              onClick={handleImageClick}
              className="relative rounded-xl border border-white/15 overflow-hidden cursor-crosshair flex items-center justify-center min-h-[260px] max-h-[420px] select-none"
              style={{
                backgroundImage:
                  'linear-gradient(45deg, #161d31 25%, transparent 25%), linear-gradient(-45deg, #161d31 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #161d31 75%), linear-gradient(-45deg, transparent 75%, #161d31 75%)',
                backgroundSize: '18px 18px',
                backgroundPosition: '0 0, 0 9px, 9px -9px, -9px 0',
                backgroundColor: '#0c1120',
              }}
              title="Clique na cor de fundo que deseja remover"
            >
              {(showOriginal ? originalUrl : result?.dataUrl || originalUrl) && (
                <img
                  src={showOriginal ? originalUrl : result?.dataUrl || originalUrl}
                  alt={targetLayer.name}
                  className="max-h-[400px] max-w-full object-contain pointer-events-none"
                />
              )}

              {/* Sampled seed marker */}
              {seedNorm && (
                <div
                  className="absolute w-5 h-5 -ml-2.5 -mt-2.5 rounded-full border-2 border-white shadow-[0_0_0_2px_rgba(132,94,247,0.9)] pointer-events-none flex items-center justify-center"
                  style={{
                    left: `${seedNorm.x * 100}%`,
                    top: `${seedNorm.y * 100}%`,
                  }}
                >
                  <div className="w-1.5 h-1.5 rounded-full bg-[#FF6B8B]" />
                </div>
              )}

              {/* Original / Result Pill */}
              <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur text-[10px] font-bold text-white border border-white/10">
                {showOriginal ? 'Original' : `Recortado (${result?.removedPercent ?? 0}% removido)`}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <div className="flex items-center gap-1.5">
                <span
                  className="w-4 h-4 rounded border border-white/25 inline-block shrink-0"
                  style={{ backgroundColor: result?.sampledHex || '#FFFFFF' }}
                />
                <span>
                  Cor alvo: <strong className="text-slate-200 font-mono">{result?.sampledHex || 'Auto'}</strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowOriginal((v) => !v)}
                  className={`px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 transition ${
                    showOriginal
                      ? 'bg-[#845EF7] border-[#845EF7] text-white'
                      : 'bg-slate-800/80 border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  {showOriginal ? 'Ver Recorte' : 'Antes/Depois'}
                </button>
                {seedNorm && (
                  <button
                    type="button"
                    onClick={() => setSeedNorm(null)}
                    className="px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-slate-300 flex items-center gap-1"
                    title="Voltar para detecção automática de bordas"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Auto
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Controls Panel */}
          <div className="flex flex-col justify-between gap-4">
            <div className="space-y-3.5 text-xs">
              {/* Mode */}
              <div>
                <span className="text-slate-400 font-semibold block mb-1.5">Modo de Recorte</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setMode('edge')}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold transition flex items-center justify-center gap-1.5 ${
                      mode === 'edge'
                        ? 'bg-[#845EF7] border-[#845EF7] text-white'
                        : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    Bordas (Seguro)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('global')}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-semibold transition flex items-center justify-center gap-1.5 ${
                      mode === 'global'
                        ? 'bg-[#845EF7] border-[#845EF7] text-white'
                        : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                    Cor Global
                  </button>
                </div>
                <p className="text-[10.5px] text-slate-500 mt-1 leading-snug">
                  {mode === 'edge'
                    ? 'Remove apenas o fundo conectado às bordas e ao ponto clicado, preservando detalhes internos.'
                    : 'Remove todos os pixels da imagem parecidos com a cor alvo (ideal para logos e fundo chapado).'}
                </p>
              </div>

              {/* Tolerance */}
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Tolerância de Cor</span>
                  <span className="font-mono tabular-nums text-slate-200">{tolerance}</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={120}
                  value={tolerance}
                  onChange={(e) => setTolerance(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>

              {/* Feathering */}
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Suavização das Bordas</span>
                  <span className="font-mono tabular-nums text-slate-200">{feather}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={feather}
                  onChange={(e) => setFeather(Number(e.target.value))}
                  className="studio-slider"
                />
              </div>

              {/* Auto Trim Checkbox */}
              <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#090D18] border border-white/10 cursor-pointer">
                <span className="text-slate-300 font-medium">Ajustar margens transparentes</span>
                <input
                  type="checkbox"
                  checked={trimTransparent}
                  onChange={(e) => setTrimTransparent(e.target.checked)}
                  className="accent-[#845EF7] w-4 h-4"
                />
              </label>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-2 border-t border-white/10">
              <button
                type="button"
                disabled={saving}
                onClick={() => handleApply(true)}
                className="w-full py-2.5 px-3 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white shadow-lg shadow-[#845EF7]/25 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {saving ? 'Processando PNG...' : 'Aplicar e Salvar como Figurinha PNG'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleApply(false)}
                className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-slate-100 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Aplicar apenas nesta camada
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
