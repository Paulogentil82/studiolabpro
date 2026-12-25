import React, { useState } from 'react';
import { AlignCenter, AlignLeft, AlignRight, Check, Plus, Trash2, Upload, X } from 'lucide-react';
import { hasCustomFraming } from '../canvasEngine/imageFraming';
import { getGridCellRects } from '../canvasEngine/renderer';
import { assetStore } from '../storage/indexedDB';
import { useStudio } from '../store/useStudioStore';
import { WidgetTheme } from '../types/studio';
import { PhotoFramingControl } from './PhotoFramingControl';

export const QuickEditModal: React.FC = () => {
  const {
    currentStory,
    quickEditLayerId,
    setQuickEditLayerId,
    activeGridCellIdx,
    setActiveGridCellIdx,
    updateLayer,
    replaceImageLayerPhoto,
    commitHistory,
    reportStorageError,
    showToast,
    brand,
  } = useStudio();

  const [uploadingSlot, setUploadingSlot] = useState<'before' | 'after' | 'image' | 'grid' | null>(null);
  const [baFramingTab, setBaFramingTab] = useState<'before' | 'after'>('before');

  if (!quickEditLayerId) return null;
  const layer = currentStory?.layers.find((l) => l.id === quickEditLayerId);
  if (!layer) return null;

  const close = () => {
    commitHistory();
    setQuickEditLayerId(null);
  };

  const handleBeforeAfterUpload = async (slot: 'before' | 'after', file: File) => {
    setUploadingSlot(slot);
    try {
      const hadCustom =
        layer.type === 'before-after' &&
        (slot === 'before'
          ? hasCustomFraming(layer.beforeCropZoom, layer.beforeCropX, layer.beforeCropY)
          : hasCustomFraming(layer.afterCropZoom, layer.afterCropX, layer.afterCropY));
      const assetId = await assetStore.registerFile(file);
      updateLayer(
        layer.id,
        (l) =>
          l.type === 'before-after'
            ? slot === 'before'
              ? { ...l, beforeAssetId: assetId, beforeCropZoom: 1, beforeCropX: 0, beforeCropY: 0 }
              : { ...l, afterAssetId: assetId, afterCropZoom: 1, afterCropX: 0, afterCropY: 0 }
            : l,
        true
      );
      setBaFramingTab(slot);
      const slotName = slot === 'before' ? 'Antes' : 'Depois';
      showToast(
        hadCustom
          ? `Foto "${slotName}" trocada · enquadramento centralizado com segurança.`
          : `Foto "${slotName}" atualizada!`
      );
    } catch (err) {
      reportStorageError(err);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleGridCellUpload = async (cellIdx: number, file: File) => {
    setUploadingSlot('grid');
    try {
      const prevCell = layer.type === 'grid' ? layer.cells[cellIdx] : null;
      const hadCustom = Boolean(
        prevCell && hasCustomFraming(prevCell.zoom, prevCell.offsetX, prevCell.offsetY)
      );
      const assetId = await assetStore.registerFile(file);
      updateLayer(
        layer.id,
        (l) =>
          l.type === 'grid'
            ? {
                ...l,
                cells: l.cells.map((c, idx) =>
                  idx === cellIdx ? { ...c, assetId, zoom: 1, offsetX: 0, offsetY: 0 } : c
                ),
              }
            : l,
        true
      );
      showToast(
        hadCustom
          ? `Foto da célula ${cellIdx + 1} trocada · enquadramento centralizado para a nova imagem.`
          : `Foto da célula ${cellIdx + 1} atualizada preservando a grade!`
      );
    } catch (err) {
      reportStorageError(err);
    } finally {
      setUploadingSlot(null);
    }
  };

  return (
    <div
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-label="Edição Rápida"
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md studio-panel rounded-2xl p-4 space-y-3.5 shadow-2xl border border-white/15 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <h3 className="text-sm font-bold text-white truncate pr-2">
            {layer.type === 'image'
              ? `Enquadramento · ${layer.name}`
              : layer.type === 'grid'
              ? `Células da Grade · ${layer.name}`
              : `Edição Rápida · ${layer.name}`}
          </h3>
          <button
            type="button"
            onClick={close}
            aria-label="Fechar Edição Rápida"
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Grid / Collage Individual Cell Editor */}
        {layer.type === 'grid' && (() => {
          const rects = getGridCellRects(layer.gridPreset, layer.w, layer.h, layer.gap);
          const safeCellIdx = Math.max(0, Math.min(layer.cells.length - 1, activeGridCellIdx ?? 0));
          const activeCell = layer.cells[safeCellIdx];
          const activeRect = rects[safeCellIdx] || { w: layer.w, h: layer.h };
          if (!activeCell) return null;

          return (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {layer.cells.map((cell, idx) => (
                  <button
                    key={cell.id}
                    type="button"
                    onClick={() => setActiveGridCellIdx(idx)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                      safeCellIdx === idx
                        ? 'bg-[#845EF7] text-white shadow'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Célula {idx + 1}
                  </button>
                ))}
              </div>

              <PhotoFramingControl
                assetId={activeCell.assetId}
                frameW={activeRect.w}
                frameH={activeRect.h}
                cropZoom={activeCell.zoom}
                cropX={activeCell.offsetX}
                cropY={activeCell.offsetY}
                fitMode={activeCell.fitMode}
                letterboxMode={activeCell.letterboxMode}
                letterboxColor={activeCell.letterboxColor}
                brandColors={brand.colors}
                radius={layer.radius}
                label={`Célula ${safeCellIdx + 1} de ${layer.cells.length}`}
                onChange={(next, commit) =>
                  updateLayer(
                    layer.id,
                    (l) =>
                      l.type === 'grid'
                        ? {
                            ...l,
                            cells: l.cells.map((c, idx) =>
                              idx === safeCellIdx
                                ? {
                                    ...c,
                                    zoom: next.cropZoom,
                                    offsetX: next.cropX,
                                    offsetY: next.cropY,
                                    fitMode: next.fitMode,
                                    letterboxMode: next.letterboxMode,
                                    letterboxColor: next.letterboxColor,
                                  }
                                : c
                            ),
                          }
                        : l,
                    Boolean(commit)
                  )
                }
                onCommit={commitHistory}
              />

              <label className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition">
                <Upload className="w-3.5 h-3.5 text-[#845EF7]" />
                <span>
                  {uploadingSlot === 'grid'
                    ? 'Trocando foto...'
                    : `Trocar foto da célula ${safeCellIdx + 1}`}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingSlot !== null}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void handleGridCellUpload(safeCellIdx, f);
                  }}
                />
              </label>
            </div>
          );
        })()}

        {/* Before & After Comparison */}
        {layer.type === 'before-after' && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="min-h-[42px] px-3 py-2 rounded-xl bg-[#845EF7]/20 hover:bg-[#845EF7]/35 border border-[#845EF7]/45 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition">
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>{uploadingSlot === 'before' ? 'Enviando...' : 'Trocar Foto Antes'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingSlot !== null}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void handleBeforeAfterUpload('before', f);
                  }}
                />
              </label>
              <label className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition">
                <Upload className="w-3.5 h-3.5 shrink-0" />
                <span>{uploadingSlot === 'after' ? 'Enviando...' : 'Trocar Foto Depois'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={uploadingSlot !== null}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f) void handleBeforeAfterUpload('after', f);
                  }}
                />
              </label>
            </div>

            {/* Independent Before / After Framing */}
            <div className="p-3 rounded-xl bg-[#0B1020] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">Ajustar enquadramento</span>
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => setBaFramingTab('before')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                      baFramingTab === 'before'
                        ? 'bg-[#845EF7] text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Foto Antes
                  </button>
                  <button
                    type="button"
                    onClick={() => setBaFramingTab('after')}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                      baFramingTab === 'after'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    Foto Depois
                  </button>
                </div>
              </div>

              {baFramingTab === 'before' ? (
                <PhotoFramingControl
                  assetId={layer.beforeAssetId}
                  frameW={layer.w}
                  frameH={layer.h}
                  cropZoom={layer.beforeCropZoom}
                  cropX={layer.beforeCropX}
                  cropY={layer.beforeCropY}
                  fitMode={layer.beforeFitMode}
                  letterboxMode={layer.beforeLetterboxMode}
                  letterboxColor={layer.beforeLetterboxColor}
                  brandColors={brand.colors}
                  radius={layer.radius}
                  onChange={(next, commit) =>
                    updateLayer(
                      layer.id,
                      (l) =>
                        l.type === 'before-after'
                          ? {
                              ...l,
                              beforeCropZoom: next.cropZoom,
                              beforeCropX: next.cropX,
                              beforeCropY: next.cropY,
                              beforeFitMode: next.fitMode,
                              beforeLetterboxMode: next.letterboxMode,
                              beforeLetterboxColor: next.letterboxColor,
                            }
                          : l,
                      Boolean(commit)
                    )
                  }
                  onCommit={commitHistory}
                />
              ) : (
                <PhotoFramingControl
                  assetId={layer.afterAssetId}
                  frameW={layer.w}
                  frameH={layer.h}
                  cropZoom={layer.afterCropZoom}
                  cropX={layer.afterCropX}
                  cropY={layer.afterCropY}
                  fitMode={layer.afterFitMode}
                  letterboxMode={layer.afterLetterboxMode}
                  letterboxColor={layer.afterLetterboxColor}
                  brandColors={brand.colors}
                  radius={layer.radius}
                  onChange={(next, commit) =>
                    updateLayer(
                      layer.id,
                      (l) =>
                        l.type === 'before-after'
                          ? {
                              ...l,
                              afterCropZoom: next.cropZoom,
                              afterCropX: next.cropX,
                              afterCropY: next.cropY,
                              afterFitMode: next.fitMode,
                              afterLetterboxMode: next.letterboxMode,
                              afterLetterboxColor: next.letterboxColor,
                            }
                          : l,
                      Boolean(commit)
                    )
                  }
                  onCommit={commitHistory}
                />
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Rótulo Antes</label>
                <input
                  type="text"
                  value={layer.beforeLabel}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'before-after' ? { ...l, beforeLabel: e.target.value } : l))
                  }
                  placeholder="ANTES"
                  className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
                />
              </div>
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Rótulo Depois</label>
                <input
                  type="text"
                  value={layer.afterLabel}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'before-after' ? { ...l, afterLabel: e.target.value } : l))
                  }
                  placeholder="DEPOIS"
                  className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-300 font-semibold">Orientação</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['vertical', 'horizontal'] as const).map((ori) => (
                  <button
                    key={ori}
                    type="button"
                    onClick={() =>
                      updateLayer(layer.id, (l) => (l.type === 'before-after' ? { ...l, orientation: ori } : l), true)
                    }
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition ${
                      layer.orientation === ori
                        ? 'bg-[#845EF7] text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {ori === 'vertical' ? 'Lado a lado' : 'Cima / Baixo'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-slate-300 font-semibold">Divisória</span>
                <span className="font-mono text-slate-400">{layer.splitPercent}%</span>
              </div>
              <input
                type="range"
                min={15}
                max={85}
                value={layer.splitPercent}
                onChange={(e) =>
                  updateLayer(layer.id, (l) =>
                    l.type === 'before-after' ? { ...l, splitPercent: Number(e.target.value) } : l
                  )
                }
                className="w-full accent-[#845EF7]"
              />
            </div>
          </div>
        )}

        {/* Image Layer Framing (+ Polaroid Caption when applicable) */}
        {layer.type === 'image' && (
          <div className="space-y-3 text-xs">
            <PhotoFramingControl
              assetId={layer.assetId}
              frameW={layer.w}
              frameH={layer.h}
              cropZoom={layer.cropZoom}
              cropX={layer.cropX}
              cropY={layer.cropY}
              fitMode={layer.fitMode}
              letterboxMode={layer.letterboxMode}
              letterboxColor={layer.letterboxColor}
              brandColors={brand.colors}
              flipX={layer.flipX}
              flipY={layer.flipY}
              radius={layer.radius}
              onChange={(next, commit) =>
                updateLayer(
                  layer.id,
                  (l) =>
                    l.type === 'image'
                      ? {
                          ...l,
                          cropZoom: next.cropZoom,
                          cropX: next.cropX,
                          cropY: next.cropY,
                          fitMode: next.fitMode,
                          letterboxMode: next.letterboxMode,
                          letterboxColor: next.letterboxColor,
                        }
                      : l,
                  Boolean(commit)
                )
              }
              onCommit={commitHistory}
            />

            <label className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition">
              <Upload className="w-3.5 h-3.5 text-[#845EF7]" />
              <span>{uploadingSlot === 'image' ? 'Trocando foto...' : 'Trocar foto desta moldura'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploadingSlot !== null}
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  setUploadingSlot('image');
                  try {
                    await replaceImageLayerPhoto(layer.id, f);
                  } finally {
                    setUploadingSlot(null);
                  }
                }}
              />
            </label>

            {layer.shape === 'polaroid' && (
              <div className="space-y-1.5 pt-2 border-t border-white/10">
                <label className="text-slate-300 font-semibold block">Legenda da Polaroid</label>
                <input
                  type="text"
                  value={layer.caption || ''}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'image' ? { ...l, caption: e.target.value } : l))
                  }
                  placeholder="Escreva uma legenda..."
                  className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#845EF7]"
                />
              </div>
            )}
          </div>
        )}

        {/* Vector Shape */}
        {layer.type === 'shape' && (
          <div className="space-y-3 text-xs">
            {layer.shapeKind !== 'line' && layer.shapeKind !== 'arrow' && (
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Texto da Forma</label>
                <input
                  autoFocus
                  type="text"
                  value={layer.labelText || ''}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'shape' ? { ...l, labelText: e.target.value } : l))
                  }
                  placeholder="Ex: DICA 01, ARRASTE..."
                  className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#845EF7]"
                />
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-semibold">Cor Principal</span>
              <div className="flex items-center gap-1.5">
                {brand.colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateLayer(layer.id, (l) => (l.type === 'shape' ? { ...l, fillColor: c } : l))}
                    className="w-6 h-6 rounded-full border border-white/30 hover:scale-110 transition"
                    style={{ backgroundColor: c }}
                  />
                ))}
                <input
                  type="color"
                  value={layer.fillColor.startsWith('#') ? layer.fillColor : '#845EF7'}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'shape' ? { ...l, fillColor: e.target.value } : l))
                  }
                  className="w-7 h-7 rounded-lg bg-transparent border border-white/20 cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        {/* Text / Sticker */}
        {layer.type === 'sticker' && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="text-slate-300 font-semibold block mb-1">Texto (use Enter para multilinha)</label>
              <textarea
                autoFocus
                rows={3}
                value={layer.text}
                onChange={(e) =>
                  updateLayer(layer.id, (l) =>
                    l.type === 'sticker' ? { ...l, text: e.target.value, name: e.target.value.slice(0, 22) || 'Texto' } : l
                  )
                }
                className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#845EF7]"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-300 font-semibold">Tamanho ({layer.fontSize}px)</span>
              <div className="flex items-center gap-1.5 flex-1 max-w-[220px]">
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(layer.id, (l) =>
                      l.type === 'sticker' ? { ...l, fontSize: Math.max(16, l.fontSize - 4) } : l
                    )
                  }
                  className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold shrink-0"
                  aria-label="Diminuir tamanho da fonte"
                >
                  −
                </button>
                <input
                  type="range"
                  min={16}
                  max={140}
                  value={layer.fontSize}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) =>
                      l.type === 'sticker' ? { ...l, fontSize: Number(e.target.value) } : l
                    )
                  }
                  className="flex-1 accent-[#845EF7]"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(layer.id, (l) =>
                      l.type === 'sticker' ? { ...l, fontSize: Math.min(140, l.fontSize + 4) } : l
                    )
                  }
                  className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold shrink-0"
                  aria-label="Aumentar tamanho da fonte"
                >
                  +
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-300 font-semibold">Alinhamento</span>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'left', label: 'Esquerda', icon: <AlignLeft className="w-3.5 h-3.5" /> },
                    { id: 'center', label: 'Centro', icon: <AlignCenter className="w-3.5 h-3.5" /> },
                    { id: 'right', label: 'Direita', icon: <AlignRight className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    title={al.label}
                    aria-label={`Alinhar ${al.label}`}
                    onClick={() =>
                      updateLayer(layer.id, (l) => (l.type === 'sticker' ? { ...l, align: al.id } : l))
                    }
                    className={`px-2.5 py-1.5 rounded-lg flex items-center justify-center transition ${
                      layer.align === al.id
                        ? 'bg-[#845EF7] text-white'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {al.icon}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-semibold">Cor Principal</span>
              <div className="flex items-center gap-1.5">
                {brand.colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateLayer(layer.id, (l) => (l.type === 'sticker' ? { ...l, color: c } : l))}
                    className="w-6 h-6 rounded-full border border-white/30 hover:scale-110 transition"
                    style={{ backgroundColor: c }}
                  />
                ))}
                <input
                  type="color"
                  value={layer.color}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'sticker' ? { ...l, color: e.target.value } : l))
                  }
                  className="w-7 h-7 rounded-lg bg-transparent border border-white/20 cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        {/* Widget */}
        {layer.type === 'widget' && (
          <div className="space-y-3 text-xs max-h-[60vh] overflow-y-auto pr-1">
            {(layer.widgetType === 'glasscard' ||
              layer.widgetType === 'notification' ||
              layer.widgetType === 'rating' ||
              layer.widgetType === 'calendar') && (
              <div>
                <label className="text-slate-300 font-semibold block mb-1">
                  {layer.widgetType === 'calendar' ? 'Mês' : 'Selo / Etiqueta Superior'}
                </label>
                <input
                  type="text"
                  value={layer.badgeText || ''}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'widget' ? { ...l, badgeText: e.target.value } : l))
                  }
                  className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
                />
              </div>
            )}

            <div>
              <label className="text-slate-300 font-semibold block mb-1">
                {layer.widgetType === 'calendar' ? 'Dia' : 'Título / Pergunta'}
              </label>
              <input
                autoFocus
                type="text"
                value={layer.title}
                onChange={(e) =>
                  updateLayer(layer.id, (l) => (l.type === 'widget' ? { ...l, title: e.target.value } : l))
                }
                className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#845EF7]"
              />
            </div>

            {layer.widgetType === 'rating' && (
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Nota (1 a 5 estrelas)</label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        updateLayer(layer.id, (l) =>
                          l.type === 'widget'
                            ? { ...l, ratingValue: st, subtitle: `${st}.0 / 5.0 · ${st >= 4 ? 'Super aprovado!' : 'Nota sincera'}` }
                            : l
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                        st <= (layer.ratingValue ?? 5)
                          ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                          : 'bg-[#090D18] border-white/10 text-slate-400'
                      }`}
                    >
                      {st}★
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(layer.widgetType === 'music' ||
              layer.widgetType === 'pergunta' ||
              layer.widgetType === 'clock' ||
              layer.widgetType === 'glasscard' ||
              layer.widgetType === 'notification' ||
              layer.widgetType === 'rating' ||
              layer.widgetType === 'calendar' ||
              layer.widgetType === 'linkcta') && (
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Subtítulo / Texto</label>
                <textarea
                  rows={layer.widgetType === 'glasscard' ? 3 : 2}
                  value={layer.subtitle || ''}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'widget' ? { ...l, subtitle: e.target.value } : l))
                  }
                  className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
                />
              </div>
            )}

            {layer.widgetType === 'enquete' && (
              <div className="space-y-2">
                <label className="text-slate-300 font-semibold block">Opções da Enquete</label>
                {[0, 1].map((idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={layer.options[idx] || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateLayer(layer.id, (l) => {
                          if (l.type !== 'widget') return l;
                          const opts = [...(l.options || ['', ''])];
                          opts[idx] = val;
                          return { ...l, options: opts };
                        });
                      }}
                      className="flex-1 bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={(layer.pollVotes || [70, 30])[idx]}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        updateLayer(layer.id, (l) => {
                          if (l.type !== 'widget') return l;
                          const votes: [number, number] = idx === 0 ? [v, 100 - v] : [100 - v, v];
                          return { ...l, pollVotes: votes };
                        });
                      }}
                      className="w-16 bg-[#090D18] border border-white/15 rounded-xl px-2 py-2 text-xs font-mono tabular-nums text-white text-center"
                    />
                  </div>
                ))}
              </div>
            )}

            {layer.widgetType === 'checklist' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-slate-300 font-semibold">Itens (marque para calcular %)</label>
                  <button
                    type="button"
                    onClick={() =>
                      updateLayer(layer.id, (l) => {
                        if (l.type !== 'widget') return l;
                        const items = [...(l.checklistItems || [])];
                        if (items.length < 4) items.push({ text: 'Nova tarefa', checked: false });
                        return { ...l, checklistItems: items };
                      })
                    }
                    className="text-[11px] font-semibold text-[#845EF7] flex items-center gap-0.5 hover:underline"
                  >
                    <Plus className="w-3 h-3" /> Item
                  </button>
                </div>
                {(layer.checklistItems || []).map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateLayer(layer.id, (l) => {
                          if (l.type !== 'widget') return l;
                          const next = [...(l.checklistItems || [])];
                          next[idx] = { ...next[idx], checked: !next[idx].checked };
                          return { ...l, checklistItems: next };
                        })
                      }
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border ${
                        item.checked
                          ? 'bg-[#845EF7] border-[#845EF7] text-white'
                          : 'bg-[#090D18] border-white/20 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateLayer(layer.id, (l) => {
                          if (l.type !== 'widget') return l;
                          const next = [...(l.checklistItems || [])];
                          next[idx] = { ...next[idx], text: val };
                          return { ...l, checklistItems: next };
                        });
                      }}
                      className="flex-1 bg-[#090D18] border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#845EF7]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateLayer(layer.id, (l) => {
                          if (l.type !== 'widget') return l;
                          const next = (l.checklistItems || []).filter((_, i) => i !== idx);
                          return { ...l, checklistItems: next };
                        })
                      }
                      className="p-1 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="text-slate-300 font-semibold block mb-1.5">Tema Visual</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['glass', 'light', 'dark', 'brand'] as WidgetTheme[]).map((th) => (
                  <button
                    key={th}
                    type="button"
                    onClick={() => updateLayer(layer.id, (l) => (l.type === 'widget' ? { ...l, theme: th } : l))}
                    className={`py-1.5 rounded-lg text-[11px] font-semibold transition ${
                      layer.theme === th ? 'bg-[#845EF7] text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {th === 'glass' ? 'Glass' : th === 'light' ? 'Claro' : th === 'dark' ? 'Escuro' : 'Marca'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={close}
          className="w-full py-2.5 rounded-xl accent-grad text-white text-xs font-bold shadow-lg"
        >
          Concluir Edição
        </button>
      </div>
    </div>
  );
};
