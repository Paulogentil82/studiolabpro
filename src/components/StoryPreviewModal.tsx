import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import { CANVAS_H, CANVAS_W, renderStoryCanvas } from '../canvasEngine/renderer';
import { useStudio } from '../store/useStudioStore';
import { StoryDoc } from '../types/studio';

function getStoryDurationSec(story: StoryDoc): number {
  let maxAnimEnd = 0;
  for (const layer of story.layers) {
    if (
      layer.visible &&
      layer.type === 'sticker' &&
      layer.animation &&
      layer.animation.type !== 'none'
    ) {
      const end = (layer.animation.delay || 0) + (layer.animation.duration || 0.8);
      if (end > maxAnimEnd) maxAnimEnd = end;
    }
  }
  return maxAnimEnd > 0 ? Math.max(4.5, maxAnimEnd + 1.5) : 5.0;
}

export const StoryPreviewModal: React.FC = () => {
  const {
    storyPreviewOpen,
    setStoryPreviewOpen,
    stories,
    currentStoryId,
    selectStory,
    brand,
    assetRevision,
    showToast,
  } = useStudio();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [paused, setPaused] = useState(false);
  const [isHolding, setIsHolding] = useState(false);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [heartBurstKey, setHeartBurstKey] = useState(0);
  const [replyDraft, setReplyDraft] = useState('');
  const [exporting, setExporting] = useState(false);

  const holdTimerRef = useRef<number | null>(null);
  const pointerDownAtRef = useRef<number>(0);
  const heldTriggeredRef = useRef<boolean>(false);

  // Sync active index when modal opens
  useEffect(() => {
    if (!storyPreviewOpen) return;
    const idx = stories.findIndex((s) => s.id === currentStoryId);
    setActiveIdx(idx >= 0 ? idx : 0);
    setElapsedSec(0);
    setPaused(false);
    setIsHolding(false);
    setReplyDraft('');
  }, [storyPreviewOpen, currentStoryId, stories]);

  const safeIdx = Math.min(Math.max(0, activeIdx), Math.max(0, stories.length - 1));
  const activeStory = stories[safeIdx] || stories[0];

  const durationSec = useMemo(
    () => (activeStory ? getStoryDurationSec(activeStory) : 5),
    [activeStory]
  );

  const goToIndex = useCallback(
    (nextIdx: number) => {
      if (stories.length === 0) return;
      const clamped = ((nextIdx % stories.length) + stories.length) % stories.length;
      setActiveIdx(clamped);
      setElapsedSec(0);
    },
    [stories.length]
  );

  const goPrev = useCallback(() => {
    if (elapsedSec > 1.2 && stories.length > 1) {
      setElapsedSec(0);
      return;
    }
    if (safeIdx > 0) {
      goToIndex(safeIdx - 1);
    } else {
      setElapsedSec(0);
    }
  }, [elapsedSec, goToIndex, safeIdx, stories.length]);

  const goNext = useCallback(() => {
    if (stories.length <= 1) {
      setElapsedSec(0);
      return;
    }
    goToIndex(safeIdx + 1);
  }, [goToIndex, safeIdx, stories.length]);

  // Keyboard navigation inside preview
  useEffect(() => {
    if (!storyPreviewOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === ' ') {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setElapsedSec(0);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [storyPreviewOpen, goNext, goPrev]);

  // 60fps playback timer
  const isEffectivePaused = paused || isHolding;
  const elapsedRef = useRef(elapsedSec);
  elapsedRef.current = elapsedSec;

  useEffect(() => {
    if (!storyPreviewOpen || !activeStory || isEffectivePaused) return;
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const next = elapsedRef.current + dt;
      if (next >= durationSec) {
        if (stories.length > 1) {
          setActiveIdx((i) => (i + 1) % stories.length);
        }
        setElapsedSec(0);
        return;
      }
      setElapsedSec(next);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [storyPreviewOpen, activeStory, isEffectivePaused, durationSec, stories.length]);

  // Render active story frame into 1080x1920 preview canvas
  useEffect(() => {
    if (!storyPreviewOpen || !activeStory) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const hasAnimatedText = activeStory.layers.some(
      (l) => l.visible && l.type === 'sticker' && l.animation && l.animation.type !== 'none'
    );
    const hasGrain = Boolean(activeStory.effects.grain && activeStory.effects.grainAmount > 0);

    renderStoryCanvas(ctx, activeStory, {
      isExport: true,
      brand,
      animTimeSec: hasAnimatedText || hasGrain ? elapsedSec : null,
    });
  }, [storyPreviewOpen, activeStory, brand, assetRevision, elapsedSec]);

  // Cleanup hold timer on unmount
  useEffect(() => {
    return () => {
      if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    };
  }, []);

  if (!storyPreviewOpen || !activeStory) return null;

  const progressPct = Math.min(100, Math.max(0, (elapsedSec / durationSec) * 100));
  const isLiked = Boolean(likedIds[activeStory.id]);
  const avatarLetter = (brand.handle.replace(/^@/, '').trim()[0] || 'S').toUpperCase();

  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    pointerDownAtRef.current = performance.now();
    heldTriggeredRef.current = false;
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      heldTriggeredRef.current = true;
      setIsHolding(true);
    }, 180);
  };

  const handleSurfacePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    const wasHold = heldTriggeredRef.current || performance.now() - pointerDownAtRef.current >= 180;
    setIsHolding(false);
    heldTriggeredRef.current = false;

    if (wasHold) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.32) {
      goPrev();
    } else {
      goNext();
    }
  };

  const handleSurfacePointerCancel = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setIsHolding(false);
    heldTriggeredRef.current = false;
  };

  const handleToggleLike = () => {
    const nextLiked = !isLiked;
    setLikedIds((prev) => ({ ...prev, [activeStory.id]: nextLiked }));
    if (nextLiked) {
      setHeartBurstKey((k) => k + 1);
    }
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyDraft.trim()) return;
    showToast(`Prévia IG: resposta "${replyDraft.trim().slice(0, 28)}" simulada`);
    setReplyDraft('');
  };

  const handleExportCurrentPreview = async () => {
    setExporting(true);
    try {
      const off = document.createElement('canvas');
      off.width = CANVAS_W;
      off.height = CANVAS_H;
      const octx = off.getContext('2d');
      if (!octx) return;
      renderStoryCanvas(octx, activeStory, {
        isExport: true,
        brand,
        animTimeSec: null,
      });
      const blob = await new Promise<Blob | null>((res) => off.toBlob(res, 'image/png', 1));
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const slug = activeStory.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'story';
      a.download = `storylab-${slug}-1080x1920.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(`"${activeStory.name}" exportado em HD (1080×1920)`);
    } finally {
      setExporting(false);
    }
  };

  const handleEditThisStory = () => {
    selectStory(activeStory.id);
    setStoryPreviewOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-2 sm:p-4 select-none"
      onClick={() => setStoryPreviewOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Prévia interativa de Stories estilo Instagram"
    >
      <div
        className="relative flex items-center justify-center gap-4 w-full max-w-4xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Desktop Previous Story Button */}
        {stories.length > 1 && (
          <button
            type="button"
            onClick={goPrev}
            title="Story anterior (←)"
            className="hidden sm:flex w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white items-center justify-center transition shrink-0"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {/* Authentic 9:16 Instagram Story Viewport */}
        <div
          className="relative rounded-[28px] overflow-hidden bg-[#090D18] border border-white/15 shadow-[0_24px_80px_rgba(0,0,0,0.85)]"
          style={{
            aspectRatio: '9 / 16',
            height: 'min(90vh, calc(96vw * 16 / 9))',
            maxWidth: '96vw',
          }}
        >
          {/* Real 1080x1920 Canvas Render */}
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className="w-full h-full block object-cover"
          />

          {/* Interactive Tap Left/Right + Hold-to-Pause Surface */}
          <div
            className="absolute inset-x-0 top-20 bottom-20 z-10 cursor-pointer touch-none"
            onPointerDown={handleSurfacePointerDown}
            onPointerUp={handleSurfacePointerUp}
            onPointerCancel={handleSurfacePointerCancel}
            onPointerLeave={handleSurfacePointerCancel}
            title="Toque na esquerda/direita para navegar ou segure para pausar"
          />

          {/* Hold-to-pause subtle badge */}
          {isHolding && (
            <div className="absolute top-24 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white/90">
              Pausado
            </div>
          )}

          {/* Floating Heart Burst on Like */}
          {heartBurstKey > 0 && isLiked && (
            <div
              key={heartBurstKey}
              className="absolute right-8 bottom-24 z-20 pointer-events-none animate-bounce"
            >
              <Heart className="w-9 h-9 text-[#FF6B8B] fill-[#FF6B8B] drop-shadow-[0_4px_16px_rgba(255,107,139,0.7)]" />
            </div>
          )}

          {/* TOP IG CHROME: Progress Bars + Profile Row */}
          <div className="absolute inset-x-0 top-0 z-20 pt-3 px-3 pb-8 bg-gradient-to-b from-black/75 via-black/35 to-transparent">
            {/* Segmented Progress Bars */}
            <div className="flex items-center gap-1 mb-2.5">
              {stories.map((st, idx) => {
                const fill =
                  idx < safeIdx ? 100 : idx === safeIdx ? progressPct : 0;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => goToIndex(idx)}
                    title={`Ir para ${st.name}`}
                    className="flex-1 h-1 rounded-full bg-white/30 overflow-hidden cursor-pointer"
                  >
                    <div
                      className="h-full bg-white rounded-full"
                      style={{ width: `${fill}%` }}
                    />
                  </button>
                );
              })}
            </div>

            {/* Profile & Playback Controls Row */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className="w-8 h-8 rounded-full p-[2px] shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${brand.colors[0] || '#845EF7'}, ${brand.colors[1] || '#FF6B8B'}, #F59E0B)`,
                  }}
                >
                  <div className="w-full h-full rounded-full bg-[#0D1224] flex items-center justify-center text-xs font-extrabold text-white">
                    {avatarLetter}
                  </div>
                </div>
                <div className="min-w-0 leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white truncate max-w-[130px] drop-shadow">
                      {brand.handle || '@seu.usuario'}
                    </span>
                    <span className="text-[11px] text-white/70 shrink-0">agora</span>
                  </div>
                  <div className="text-[10px] text-white/75 truncate tabular-nums">
                    {safeIdx + 1}/{stories.length} • {activeStory.name}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setElapsedSec(0)}
                  title="Reiniciar Story (R)"
                  className="w-7 h-7 rounded-full bg-black/35 hover:bg-black/60 text-white/90 flex items-center justify-center transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  title={paused ? 'Continuar (Espaço)' : 'Pausar (Espaço)'}
                  className="w-7 h-7 rounded-full bg-black/35 hover:bg-black/60 text-white/90 flex items-center justify-center transition"
                >
                  {paused ? <Play className="w-3.5 h-3.5 ml-0.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleEditThisStory}
                  title="Editar este Story no estúdio"
                  className="px-2 h-7 rounded-full bg-black/35 hover:bg-black/60 text-[11px] font-semibold text-white/95 flex items-center gap-1 transition"
                >
                  <Pencil className="w-3 h-3" />
                  <span className="hidden xs:inline">Editar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStoryPreviewOpen(false)}
                  title="Fechar prévia (Esc)"
                  className="w-7 h-7 rounded-full bg-black/35 hover:bg-black/60 text-white flex items-center justify-center transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* BOTTOM IG CHROME: Reply Input + Heart + Export HD */}
          <div className="absolute inset-x-0 bottom-0 z-20 pt-8 pb-3.5 px-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent">
            <div className="flex items-center gap-2">
              <form onSubmit={handleSendReply} className="flex-1 flex items-center relative">
                <input
                  type="text"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  onFocus={() => setPaused(true)}
                  onBlur={() => setPaused(false)}
                  placeholder="Enviar mensagem..."
                  className="w-full h-9 rounded-full bg-black/35 border border-white/35 pl-3.5 pr-9 text-xs text-white placeholder:text-white/75 outline-none focus:border-white/75 backdrop-blur-sm"
                />
                {replyDraft.trim() && (
                  <button
                    type="submit"
                    title="Enviar resposta simulada"
                    className="absolute right-1.5 w-6 h-6 rounded-full accent-grad text-white flex items-center justify-center"
                  >
                    <Send className="w-3 h-3" />
                  </button>
                )}
              </form>

              <button
                type="button"
                onClick={handleToggleLike}
                title={isLiked ? 'Remover curtida' : 'Curtir Story'}
                className="w-9 h-9 rounded-full bg-black/30 hover:bg-black/50 border border-white/20 flex items-center justify-center transition shrink-0"
              >
                <Heart
                  className={`w-4.5 h-4.5 transition-transform ${
                    isLiked
                      ? 'text-[#FF6B8B] fill-[#FF6B8B] scale-110'
                      : 'text-white'
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={handleExportCurrentPreview}
                disabled={exporting}
                title="Baixar este Story em PNG HD (1080×1920)"
                className="h-9 px-3 rounded-full accent-grad hover:opacity-95 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg shadow-[#845EF7]/30 transition shrink-0 disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{exporting ? '...' : 'HD'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Next Story Button */}
        {stories.length > 1 && (
          <button
            type="button"
            onClick={goNext}
            title="Próximo Story (→)"
            className="hidden sm:flex w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white items-center justify-center transition shrink-0"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Subtle Keyboard & Gesture Hint */}
      <div
        className="hidden sm:flex items-center gap-3 mt-3 text-[11px] text-slate-400"
        onClick={(e) => e.stopPropagation()}
      >
        <span>Toque nas bordas para navegar</span>
        <span className="opacity-40">•</span>
        <span>Segure para pausar</span>
        <span className="opacity-40">•</span>
        <span>Espaço: Play/Pause</span>
        <span className="opacity-40">•</span>
        <span>Esc: Sair</span>
      </div>
    </div>
  );
};
