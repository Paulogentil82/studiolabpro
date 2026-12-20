import React, { useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  ArrowDown,
  ArrowUp,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  Film,
  GripVertical,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Lock,
  Paintbrush,
  PaintBucket,
  Pencil,
  Play,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Type,
  Unlock,
  X,
} from 'lucide-react';
import { useStudio } from '../../store/useStudioStore';
import { BlendMode, ShadowPreset, StudioLayer, TextAnimationType } from '../../types/studio';

interface LayersSidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const SHADOW_PRESETS: Array<{ id: ShadowPreset; label: string }> = [
  { id: 'none', label: 'Sem' },
  { id: 'soft', label: 'Suave' },
  { id: 'strong', label: 'Forte' },
  { id: 'float', label: 'Flutuante' },
  { id: 'bottom', label: 'Contato' },
  { id: 'warm', label: 'Quente' },
  { id: 'hard', label: 'Hard Pop' },
  { id: 'neon', label: 'Neon' },
  { id: 'glow', label: 'Brilho' },
];

const UNIVERSAL_ANIM_PRESETS: Array<{ id: TextAnimationType; label: string; textOnly?: boolean }> = [
  { id: 'none', label: 'Sem' },
  { id: 'fade', label: 'Fade' },
  { id: 'pop', label: 'Pop' },
  { id: 'slide-up', label: 'Subir' },
  { id: 'slide-left', label: 'Deslizar' },
  { id: 'zoom-in', label: 'Zoom' },
  { id: 'bounce', label: 'Quicar' },
  { id: 'typewriter', label: 'Máquina', textOnly: true },
  { id: 'wave', label: 'Onda', textOnly: true },
];

export const LayersSidebar: React.FC<LayersSidebarProps> = ({ mobileOpen, onCloseMobile }) => {
  const {
    currentStory,
    brand,
    selectedLayerId,
    selectedLayer,
    selectLayer,
    updateLayer,
    deleteLayer,
    duplicateLayer,
    moveLayerIndex,
    reorderLayer,
    commitHistory,
    setQuickEditLayerId,
    exportIsolatedLayerPng,
    stories,
    isPlayingAnim,
    isExportingVideo,
    videoExportProgress,
    videoExportLabel,
    playAnimations,
    stopAnimations,
    exportStoryVideo,
    canvasFormatSpec,
    copiedLayerStyle,
    copyLayerStyle,
    pasteLayerStyle,
  } = useStudio();

  const [dragLayerId, setDragLayerId] = useState<string | null>(null);

  const reversedLayers = [...(currentStory?.layers || [])].reverse();

  const getLayerIcon = (layer: StudioLayer) => {
    switch (layer.type) {
      case 'image':
        return <ImageIcon className="w-3.5 h-3.5 text-[#845EF7] shrink-0" />;
      case 'grid':
        return <LayoutGrid className="w-3.5 h-3.5 text-[#FF6B8B] shrink-0" />;
      case 'widget':
        return <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
      case 'sticker':
        return <Type className="w-3.5 h-3.5 text-sky-400 shrink-0" />;
      case 'brush':
        return <Paintbrush className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    }
  };

  return (
    <>
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 xl:hidden"
        />
      )}

      <aside
        className={`fixed xl:static inset-y-0 left-0 z-50 xl:z-auto w-72 xl:w-[276px] studio-panel xl:rounded-2xl p-3.5 flex flex-col gap-3.5 transform transition-transform duration-200 xl:h-full overflow-y-auto shrink-0 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full xl:translate-x-0'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-100">
            <Layers className="w-4 h-4 text-[#845EF7]" />
            <span>Camadas</span>
            <span className="text-slate-400 font-mono tabular-nums">
              ({currentStory?.layers.length || 0})
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            className="xl:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
            aria-label="Fechar painel de camadas"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Layers Stack (Drag-and-drop enabled) */}
        <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-0.5">
          {reversedLayers.length === 0 ? (
            <div className="py-6 px-3 rounded-xl bg-[#090D18]/70 border border-white/5 text-center text-xs text-slate-400">
              Nenhuma camada ainda. Adicione fotos, textos, widgets ou escolha um modelo.
            </div>
          ) : (
            reversedLayers.map((layer) => {
              const isSelected = layer.id === selectedLayerId;
              return (
                <div
                  key={layer.id}
                  draggable
                  onDragStart={() => setDragLayerId(layer.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragLayerId && dragLayerId !== layer.id) {
                      reorderLayer(dragLayerId, layer.id);
                    }
                    setDragLayerId(null);
                  }}
                  onClick={() => selectLayer(layer.id)}
                  className={`px-2 py-2 rounded-xl border text-xs flex items-center justify-between gap-1.5 cursor-pointer transition ${
                    isSelected
                      ? 'bg-[#845EF7]/20 border-[#845EF7] text-white'
                      : 'bg-[#0B1020]/80 border-white/5 text-slate-300 hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GripVertical className="w-3.5 h-3.5 text-slate-500 cursor-grab shrink-0" />
                    {getLayerIcon(layer)}
                    <span className={`truncate font-medium ${!layer.visible ? 'opacity-45 line-through' : ''}`}>
                      {layer.name}
                    </span>
                    {layer.animation && layer.animation.type !== 'none' && (
                      <Play className="w-3 h-3 text-[#FF6B8B] fill-current shrink-0" />
                    )}
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(layer.id, (l) => ({ ...l, visible: !l.visible }), true);
                      }}
                      className={`p-1 rounded hover:bg-white/10 ${layer.visible ? 'text-slate-300' : 'text-slate-600'}`}
                      title={layer.visible ? 'Ocultar camada' : 'Mostrar camada'}
                    >
                      {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(layer.id, (l) => ({ ...l, locked: !l.locked }), true);
                      }}
                      className={`p-1 rounded hover:bg-white/10 ${layer.locked ? 'text-amber-400' : 'text-slate-400'}`}
                      title={layer.locked ? 'Destravar camada' : 'Travar camada'}
                    >
                      {layer.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteLayer(layer.id);
                      }}
                      className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300"
                      title="Excluir camada"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Selected Layer Properties */}
        {!selectedLayer ? (
          <div className="text-center py-6 px-3 rounded-xl bg-[#090D18]/60 border border-white/5 text-xs text-slate-400 leading-relaxed">
            Toque em qualquer elemento no canvas ou na lista acima para ajustar opacidade, rotação, blend mode e sombra.
          </div>
        ) : (
          <div className="flex flex-col gap-3 border-t border-white/10 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#845EF7]" />
                Propriedades
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => moveLayerIndex(selectedLayer.id, 'up')}
                  title="Trazer para frente"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => moveLayerIndex(selectedLayer.id, 'down')}
                  title="Enviar para trás"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => duplicateLayer(selectedLayer.id)}
                  title="Duplicar camada"
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => deleteLayer(selectedLayer.id)}
                  title="Excluir camada"
                  className="p-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick Content Edit Button for Text / Widget / Polaroid */}
            {(selectedLayer.type === 'sticker' ||
              selectedLayer.type === 'widget' ||
              (selectedLayer.type === 'image' && selectedLayer.shape === 'polaroid')) && (
              <button
                type="button"
                onClick={() => setQuickEditLayerId(selectedLayer.id)}
                className="w-full py-2 px-3 rounded-xl bg-[#845EF7]/20 hover:bg-[#845EF7]/30 border border-[#845EF7]/40 text-xs font-semibold text-white flex items-center justify-center gap-1.5 transition"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar Conteúdo da Camada
              </button>
            )}

            {/* Copy / Paste Layer Style */}
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => copyLayerStyle(selectedLayer.id)}
                className="py-1.5 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition"
                title="Copiar cores, sombra, fonte, opacidade e animação"
              >
                <PaintBucket className="w-3 h-3 text-amber-300" />
                Copiar Estilo
              </button>
              <button
                type="button"
                disabled={!copiedLayerStyle}
                onClick={() => pasteLayerStyle(selectedLayer.id)}
                className={`py-1.5 px-2 rounded-xl border text-[11px] font-semibold flex items-center justify-center gap-1.5 transition ${
                  copiedLayerStyle
                    ? 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/40 text-amber-100'
                    : 'bg-slate-900/60 border-white/5 text-slate-500 cursor-not-allowed'
                }`}
                title="Colar estilo copiado nesta camada"
              >
                <ClipboardPaste className="w-3 h-3" />
                Colar Estilo
              </button>
            </div>

            {/* Universal Motion / Reels Entrance Animation Panel (Works for ALL layers) */}
            <div className="p-2.5 rounded-xl bg-[#090D18] border border-white/10 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-200 flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-[#FF6B8B]" />
                  Animação de Entrada
                </span>
                {selectedLayer.animation && selectedLayer.animation.type !== 'none' && (
                  <button
                    type="button"
                    onClick={() => (isPlayingAnim ? stopAnimations() : playAnimations())}
                    className="text-[11px] font-semibold text-[#845EF7] hover:text-purple-300 flex items-center gap-1"
                  >
                    {isPlayingAnim ? (
                      <Square className="w-2.5 h-2.5 fill-current" />
                    ) : (
                      <Play className="w-2.5 h-2.5 fill-current" />
                    )}
                    {isPlayingAnim ? 'Parar' : 'Testar'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1">
                {UNIVERSAL_ANIM_PRESETS.filter(
                  (an) => !an.textOnly || selectedLayer.type === 'sticker'
                ).map((an) => {
                  const active = (selectedLayer.animation?.type || 'none') === an.id;
                  return (
                    <button
                      key={an.id}
                      type="button"
                      onClick={() => {
                        updateLayer(
                          selectedLayer.id,
                          (l) => ({
                            ...l,
                            animation: {
                              type: an.id,
                              duration: l.animation?.duration ?? 1.0,
                              delay: l.animation?.delay ?? 0,
                            },
                          }),
                          true
                        );
                        if (an.id !== 'none') {
                          window.setTimeout(() => playAnimations(), 30);
                        }
                      }}
                      className={`py-1 rounded-lg text-[10px] font-semibold transition truncate ${
                        active ? 'bg-[#845EF7] text-white' : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {an.label}
                    </button>
                  );
                })}
              </div>

              {selectedLayer.animation && selectedLayer.animation.type !== 'none' && (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="flex justify-between text-slate-400 mb-0.5 text-[10.5px]">
                        <span>Duração</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {(selectedLayer.animation.duration ?? 1.0).toFixed(1)}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.4}
                        max={3.0}
                        step={0.1}
                        value={selectedLayer.animation.duration ?? 1.0}
                        onChange={(e) => {
                          const d = Number(e.target.value);
                          updateLayer(selectedLayer.id, (l) => ({
                            ...l,
                            animation: {
                              type: l.animation?.type || 'fade',
                              delay: l.animation?.delay || 0,
                              duration: d,
                            },
                          }));
                        }}
                        onMouseUp={commitHistory}
                        onTouchEnd={commitHistory}
                        className="studio-slider"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-400 mb-0.5 text-[10.5px]">
                        <span>Atraso</span>
                        <span className="font-mono tabular-nums text-slate-200">
                          {(selectedLayer.animation.delay ?? 0).toFixed(1)}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={3.5}
                        step={0.1}
                        value={selectedLayer.animation.delay ?? 0}
                        onChange={(e) => {
                          const dl = Number(e.target.value);
                          updateLayer(selectedLayer.id, (l) => ({
                            ...l,
                            animation: {
                              type: l.animation?.type || 'fade',
                              duration: l.animation?.duration ?? 1.0,
                              delay: dl,
                            },
                          }));
                        }}
                        onMouseUp={commitHistory}
                        onTouchEnd={commitHistory}
                        className="studio-slider"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5">
                    <button
                      type="button"
                      disabled={isExportingVideo}
                      onClick={() => exportStoryVideo('current')}
                      className="w-full py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-slate-100 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                    >
                      <Film className="w-3.5 h-3.5 text-[#FF6B8B]" />
                      {isExportingVideo
                        ? `${videoExportLabel || 'Gravando...'} (${videoExportProgress}%)`
                        : 'Exportar Vídeo do Story'}
                    </button>
                    {stories.length > 1 && (
                      <button
                        type="button"
                        disabled={isExportingVideo}
                        onClick={() => exportStoryVideo('all')}
                        className="w-full py-1.5 px-2.5 rounded-lg bg-[#845EF7]/20 hover:bg-[#845EF7]/30 border border-[#845EF7]/40 text-[11px] font-semibold text-purple-100 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                      >
                        <Film className="w-3.5 h-3.5 text-[#845EF7]" />
                        Exportar Sequência ({stories.length} Stories)
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Sliders */}
            <div className="space-y-2.5 text-xs">
              <div>
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>Opacidade</span>
                  <span className="font-mono tabular-nums text-slate-200">{selectedLayer.opacity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={selectedLayer.opacity}
                  onChange={(e) =>
                    updateLayer(selectedLayer.id, (l) => ({ ...l, opacity: Number(e.target.value) }))
                  }
                  onMouseUp={commitHistory}
                  onTouchEnd={commitHistory}
                  className="studio-slider"
                />
              </div>

              {selectedLayer.type !== 'brush' && (
                <>
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Escala</span>
                      <span className="font-mono tabular-nums text-slate-200">{selectedLayer.scale}%</span>
                    </div>
                    <input
                      type="range"
                      min={20}
                      max={250}
                      value={selectedLayer.scale}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, (l) => ({ ...l, scale: Number(e.target.value) }))
                      }
                      onMouseUp={commitHistory}
                      onTouchEnd={commitHistory}
                      className="studio-slider"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>Rotação</span>
                      <span className="font-mono tabular-nums text-slate-200">{selectedLayer.rotation}°</span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={selectedLayer.rotation}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, (l) => ({ ...l, rotation: Number(e.target.value) }))
                      }
                      onMouseUp={commitHistory}
                      onTouchEnd={commitHistory}
                      className="studio-slider"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="text-slate-400 block mb-1">Blend Mode</label>
                <select
                  value={selectedLayer.blend}
                  onChange={(e) =>
                    updateLayer(selectedLayer.id, (l) => ({ ...l, blend: e.target.value as BlendMode }), true)
                  }
                  className="w-full bg-[#090D18] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-[#845EF7]"
                >
                  <option value="source-over">Normal</option>
                  <option value="multiply">Multiplicar (Multiply)</option>
                  <option value="screen">Tela (Screen)</option>
                  <option value="overlay">Sobrepor (Overlay)</option>
                  <option value="soft-light">Luz Suave (Soft-Light)</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 block mb-1.5">Preset de Sombra ({SHADOW_PRESETS.length - 1})</label>
                <div className="grid grid-cols-3 gap-1">
                  {SHADOW_PRESETS.map((sp) => (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() =>
                        updateLayer(
                          selectedLayer.id,
                          (l) => ({
                            ...l,
                            shadowPreset: sp.id,
                            shadowBlur: sp.id === 'none' ? 0 : Math.max(18, l.shadowBlur),
                          }),
                          true
                        )
                      }
                      className={`py-1.5 rounded-lg text-[10.5px] font-semibold transition ${
                        selectedLayer.shadowPreset === sp.id
                          ? 'bg-[#845EF7] text-white'
                          : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {sp.label}
                    </button>
                  ))}
                </div>
              </div>

              {selectedLayer.shadowPreset !== 'none' && (
                <div className="space-y-2">
                  <div>
                    <div className="flex justify-between text-slate-400 mb-1">
                      <span>{selectedLayer.shadowPreset === 'hard' ? 'Distância da Sombra' : 'Intensidade da Sombra'}</span>
                      <span className="font-mono tabular-nums text-slate-200">{selectedLayer.shadowBlur}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={60}
                      value={selectedLayer.shadowBlur}
                      onChange={(e) =>
                        updateLayer(selectedLayer.id, (l) => ({ ...l, shadowBlur: Number(e.target.value) }))
                      }
                      onMouseUp={commitHistory}
                      onTouchEnd={commitHistory}
                      className="studio-slider"
                    />
                  </div>

                  {(selectedLayer.shadowPreset === 'neon' ||
                    selectedLayer.shadowPreset === 'hard' ||
                    selectedLayer.shadowPreset === 'glow') && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Cor da Sombra</span>
                      <div className="flex items-center gap-1">
                        {['#0F172A', '#FFFFFF', brand.colors[0], brand.colors[1], brand.colors[2]].map((col, idx) => (
                          <button
                            key={`${col}-${idx}`}
                            type="button"
                            onClick={() =>
                              updateLayer(selectedLayer.id, (l) => ({ ...l, shadowColor: col }), true)
                            }
                            className={`w-5 h-5 rounded-md border transition ${
                              selectedLayer.shadowColor === col
                                ? 'border-[#845EF7] scale-110'
                                : 'border-white/25 hover:scale-105'
                            }`}
                            style={{ backgroundColor: col }}
                            title={col}
                          />
                        ))}
                        <input
                          type="color"
                          value={selectedLayer.shadowColor?.startsWith('#') ? selectedLayer.shadowColor : '#845EF7'}
                          onChange={(e) =>
                            updateLayer(selectedLayer.id, (l) => ({ ...l, shadowColor: e.target.value }))
                          }
                          onBlur={commitHistory}
                          className="w-6 h-6 rounded-md bg-transparent border border-white/20 cursor-pointer"
                          title="Cor personalizada"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Alignment */}
            {selectedLayer.type !== 'brush' && (
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(selectedLayer.id, (l) => ({ ...l, x: canvasFormatSpec.width / 2 }), true)
                  }
                  className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1 transition"
                  title={`Centralizar Horizontal (${canvasFormatSpec.width / 2}px)`}
                >
                  <AlignCenterHorizontal className="w-3.5 h-3.5" /> H
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(selectedLayer.id, (l) => ({ ...l, y: canvasFormatSpec.height / 2 }), true)
                  }
                  className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1 transition"
                  title={`Centralizar Vertical (${canvasFormatSpec.height / 2}px)`}
                >
                  <AlignCenterVertical className="w-3.5 h-3.5" /> V
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateLayer(
                      selectedLayer.id,
                      (l) => ({ ...l, x: canvasFormatSpec.width / 2, y: canvasFormatSpec.height / 2 }),
                      true
                    )
                  }
                  className="py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 flex items-center justify-center gap-1 transition"
                  title="Centralizar no Canvas"
                >
                  <Crosshair className="w-3.5 h-3.5" /> Centro
                </button>
              </div>
            )}

            {/* Isolated Layer Transparent PNG Export */}
            <div className="border-t border-white/10 pt-2.5 space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-400 block">
                Camada Isolada (PNG Transparente)
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => exportIsolatedLayerPng(selectedLayer.id, 'copy')}
                  className="py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-slate-100 flex items-center justify-center gap-1.5 transition"
                >
                  <ClipboardCopy className="w-3.5 h-3.5 text-[#845EF7]" />
                  Copiar PNG
                </button>
                <button
                  type="button"
                  onClick={() => exportIsolatedLayerPng(selectedLayer.id, 'download')}
                  className="py-2 px-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-[11px] font-semibold text-slate-100 flex items-center justify-center gap-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5 text-[#FF6B8B]" />
                  Baixar PNG
                </button>
              </div>
            </div>
          </div>
        )}
      </aside>
    </>
  );
};
