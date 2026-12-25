import React, { useEffect, useRef, useState } from 'react';
import { Expand, Maximize2, Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import {
  applyFramingDragDelta,
  computeCoverDrawRect,
  computePhotoDrawRect,
  FramingState,
  MAX_CROP_ZOOM,
  MIN_CROP_ZOOM,
  sanitizeCropValues,
  sanitizeFitMode,
  sanitizeLetterboxColor,
  sanitizeLetterboxMode,
} from '../canvasEngine/imageFraming';
import { assetStore } from '../storage/indexedDB';
import { PhotoFitMode, PhotoLetterboxMode } from '../types/studio';

interface PhotoFramingControlProps {
  assetId: string;
  frameW: number;
  frameH: number;
  cropZoom?: number;
  cropX?: number;
  cropY?: number;
  fitMode?: PhotoFitMode;
  letterboxMode?: PhotoLetterboxMode;
  letterboxColor?: string;
  brandColors?: string[];
  flipX?: boolean;
  flipY?: boolean;
  radius?: number;
  label?: string;
  onChange: (next: FramingState, commit?: boolean) => void;
  onCommit: () => void;
}

const PREVIEW_MAX_W = 280;
const PREVIEW_MAX_H = 220;
const BASE_BACKDROP_SWATCHES = ['#090D18', '#0F172A', '#1E293B', '#FFFFFF', '#F8FAFC'];

export const PhotoFramingControl: React.FC<PhotoFramingControlProps> = ({
  assetId,
  frameW,
  frameH,
  cropZoom,
  cropX,
  cropY,
  fitMode: fitModeProp,
  letterboxMode: letterboxModeProp,
  letterboxColor: letterboxColorProp,
  brandColors = [],
  flipX = false,
  flipY = false,
  radius = 16,
  label,
  onChange,
  onCommit,
}) => {
  const safe = sanitizeCropValues(cropZoom, cropX, cropY);
  const fitMode = sanitizeFitMode(fitModeProp);
  const letterboxMode = sanitizeLetterboxMode(letterboxModeProp);
  const letterboxColor = sanitizeLetterboxColor(letterboxColorProp);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tick, setTick] = useState(0);
  const [dragging, setDragging] = useState(false);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; framing: { cropZoom: number; cropX: number; cropY: number } } | null>(null);
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);

  const safeW = Math.max(1, frameW);
  const safeH = Math.max(1, frameH);
  const previewScale = Math.min(PREVIEW_MAX_W / safeW, PREVIEW_MAX_H / safeH);
  const canvasW = Math.max(110, Math.round(safeW * previewScale));
  const canvasH = Math.max(110, Math.round(safeH * previewScale));

  useEffect(() => {
    const unsub = assetStore.subscribe(() => setTick((t) => t + 1));
    return unsub;
  }, []);

  const img = assetId ? assetStore.getImage(assetId) : null;
  const imgReady = Boolean(img && img.complete && img.naturalWidth > 0);
  const imgW = imgReady && img ? img.naturalWidth : safeW;
  const imgH = imgReady && img ? img.naturalHeight : safeH;

  const photoRect = computePhotoDrawRect(safeW, safeH, imgW, imgH, safe.cropZoom, safe.cropX, safe.cropY, {
    fitMode,
    flipX,
    flipY,
  });

  const emitChange = (partial: Partial<FramingState>, commit = false) => {
    onChange(
      {
        cropZoom: partial.cropZoom ?? safe.cropZoom,
        cropX: partial.cropX ?? safe.cropX,
        cropY: partial.cropY ?? safe.cropY,
        fitMode: partial.fitMode ?? fitMode,
        letterboxMode: partial.letterboxMode ?? letterboxMode,
        letterboxColor: partial.letterboxColor ?? letterboxColor,
      },
      commit
    );
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvasW, canvasH);
    ctx.save();
    ctx.translate(canvasW / 2, canvasH / 2);

    const rect = computePhotoDrawRect(canvasW, canvasH, imgW, imgH, safe.cropZoom, safe.cropX, safe.cropY, {
      fitMode,
      flipX,
      flipY,
    });

    if (imgReady && img) {
      if (fitMode === 'contain' && rect.hasFreeSpace) {
        if (letterboxMode === 'solid') {
          ctx.fillStyle = letterboxColor;
          ctx.fillRect(-canvasW / 2, -canvasH / 2, canvasW, canvasH);
        } else {
          const bgRect = computeCoverDrawRect(canvasW, canvasH, imgW, imgH, 1, 0, 0, {
            flipX,
            flipY,
            extraZoomMultiplier: 1.12,
          });
          ctx.save();
          if (flipX || flipY) {
            ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
          }
          ctx.filter = 'blur(12px) brightness(0.72)';
          ctx.drawImage(img, bgRect.drawX, bgRect.drawY, bgRect.drawW, bgRect.drawH);
          ctx.filter = 'none';
          ctx.restore();
          ctx.fillStyle = 'rgba(9, 13, 24, 0.22)';
          ctx.fillRect(-canvasW / 2, -canvasH / 2, canvasW, canvasH);
        }
      }

      ctx.save();
      if (flipX || flipY) {
        ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      }
      ctx.drawImage(img, rect.drawX, rect.drawY, rect.drawW, rect.drawH);
      ctx.restore();
    } else {
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-canvasW / 2, -canvasH / 2, canvasW, canvasH);
      ctx.fillStyle = 'rgba(226,232,240,0.72)';
      ctx.font = '600 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Foto indisponível', 0, 0);
    }

    // Subtle 3x3 rule-of-thirds framing guide
    ctx.strokeStyle = dragging ? 'rgba(132,94,247,0.75)' : 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-canvasW / 6, -canvasH / 2);
    ctx.lineTo(-canvasW / 6, canvasH / 2);
    ctx.moveTo(canvasW / 6, -canvasH / 2);
    ctx.lineTo(canvasW / 6, canvasH / 2);
    ctx.moveTo(-canvasW / 2, -canvasH / 6);
    ctx.lineTo(canvasW / 2, -canvasH / 6);
    ctx.moveTo(-canvasW / 2, canvasH / 6);
    ctx.lineTo(canvasW / 2, canvasH / 6);
    ctx.stroke();

    ctx.restore();
  }, [
    canvasW,
    canvasH,
    img,
    imgReady,
    imgW,
    imgH,
    safe.cropZoom,
    safe.cropX,
    safe.cropY,
    fitMode,
    letterboxMode,
    letterboxColor,
    flipX,
    flipY,
    dragging,
    tick,
  ]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
      pinchStartRef.current = { dist, zoom: safe.cropZoom };
      dragStartRef.current = null;
      setDragging(true);
    } else if (pointersRef.current.size === 1) {
      dragStartRef.current = { x: e.clientX, y: e.clientY, framing: safe };
      pinchStartRef.current = null;
      setDragging(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
      const nextZoom = Number(
        Math.max(
          MIN_CROP_ZOOM,
          Math.min(MAX_CROP_ZOOM, pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist))
        ).toFixed(2)
      );
      emitChange({ cropZoom: nextZoom }, false);
      return;
    }

    if (dragStartRef.current && pointersRef.current.size === 1) {
      const dxPreview = e.clientX - dragStartRef.current.x;
      const dyPreview = e.clientY - dragStartRef.current.y;
      const dxFrame = dxPreview / Math.max(0.05, previewScale);
      const dyFrame = dyPreview / Math.max(0.05, previewScale);
      const next = applyFramingDragDelta(
        safeW,
        safeH,
        imgW,
        imgH,
        dragStartRef.current.framing,
        dxFrame,
        dyFrame,
        flipX,
        flipY,
        fitMode
      );
      emitChange(next, false);
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size === 0) {
      if (dragStartRef.current || pinchStartRef.current) {
        onCommit();
      }
      dragStartRef.current = null;
      pinchStartRef.current = null;
      setDragging(false);
    } else if (pointersRef.current.size === 1) {
      pinchStartRef.current = null;
      const remaining = Array.from(pointersRef.current.values())[0];
      dragStartRef.current = { x: remaining.x, y: remaining.y, framing: safe };
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    const nextZoom = Number(Math.max(MIN_CROP_ZOOM, Math.min(MAX_CROP_ZOOM, safe.cropZoom + delta)).toFixed(2));
    emitChange({ cropZoom: nextZoom }, true);
  };

  const stepZoom = (delta: number) => {
    const nextZoom = Number(Math.max(MIN_CROP_ZOOM, Math.min(MAX_CROP_ZOOM, safe.cropZoom + delta)).toFixed(2));
    emitChange({ cropZoom: nextZoom }, true);
  };

  const handleReset = () => {
    emitChange({ cropZoom: 1, cropX: 0, cropY: 0 }, true);
  };

  const isDefaultCrop =
    Math.abs(safe.cropZoom - 1) <= 0.005 && Math.abs(safe.cropX) <= 0.005 && Math.abs(safe.cropY) <= 0.005;

  const swatches = Array.from(new Set([...BASE_BACKDROP_SWATCHES, ...brandColors])).slice(0, 8);

  return (
    <div className="space-y-3 text-xs">
      {/* Fit Mode Selector: Preencher vs Foto inteira */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-2 gap-1.5" role="group" aria-label="Modo de ajuste da foto">
          <button
            type="button"
            onClick={() => emitChange({ fitMode: 'cover', cropZoom: 1, cropX: 0, cropY: 0 }, true)}
            aria-pressed={fitMode === 'cover'}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
              fitMode === 'cover'
                ? 'bg-[#845EF7] border-[#845EF7] text-white shadow'
                : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Maximize2 className="w-3.5 h-3.5 shrink-0" />
            <span>Preencher</span>
          </button>
          <button
            type="button"
            onClick={() => emitChange({ fitMode: 'contain', cropZoom: 1, cropX: 0, cropY: 0 }, true)}
            aria-pressed={fitMode === 'contain'}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition ${
              fitMode === 'contain'
                ? 'bg-[#845EF7] border-[#845EF7] text-white shadow'
                : 'bg-[#090D18] border-white/10 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Expand className="w-3.5 h-3.5 shrink-0" />
            <span>Foto inteira</span>
          </button>
        </div>
        <p className="text-[10.5px] text-slate-400 leading-snug">
          {fitMode === 'contain'
            ? 'Foto inteira: mostra a imagem completa sem cortar bordas. Áreas livres ao redor usam o fundo escolhido.'
            : 'Preencher: ocupa toda a moldura com recorte ajustável.'}
        </p>
      </div>

      {/* Backdrop options when Foto inteira is active */}
      {fitMode === 'contain' && (
        <div className="p-2.5 rounded-xl bg-[#090D18] border border-white/10 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-200">Fundo das áreas livres</span>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => emitChange({ letterboxMode: 'blur' }, true)}
                aria-pressed={letterboxMode === 'blur'}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  letterboxMode === 'blur'
                    ? 'bg-[#845EF7] text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Desfocado
              </button>
              <button
                type="button"
                onClick={() => emitChange({ letterboxMode: 'solid' }, true)}
                aria-pressed={letterboxMode === 'solid'}
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
                  letterboxMode === 'solid'
                    ? 'bg-[#845EF7] text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                Cor sólida
              </button>
            </div>
          </div>

          {letterboxMode === 'solid' && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {swatches.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => emitChange({ letterboxColor: hex }, true)}
                  aria-label={`Cor de fundo ${hex}`}
                  className={`w-7 h-7 rounded-full border-2 transition ${
                    letterboxColor.toLowerCase() === hex.toLowerCase()
                      ? 'border-[#845EF7] scale-110'
                      : 'border-white/25'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                value={letterboxColor.startsWith('#') ? letterboxColor : '#0F172A'}
                aria-label="Escolher cor do fundo da foto inteira"
                onChange={(e) => emitChange({ letterboxColor: e.target.value }, false)}
                onBlur={onCommit}
                className="w-7 h-7 rounded-lg bg-transparent border border-white/25 cursor-pointer"
              />
            </div>
          )}
        </div>
      )}

      {/* Interactive Live Preview Pad */}
      <div className="flex flex-col items-center gap-1.5">
        {label && <span className="text-[11px] font-bold text-slate-300">{label}</span>}
        <div
          className="relative overflow-hidden border-2 border-[#845EF7]/60 bg-[#070A13] shadow-xl select-none"
          style={{
            width: canvasW,
            height: canvasH,
            borderRadius: Math.min(20, Math.round(radius * previewScale)),
          }}
        >
          <canvas
            ref={canvasRef}
            width={canvasW}
            height={canvasH}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            onWheel={handleWheel}
            style={{ touchAction: 'none' }}
            aria-label="Prévia interativa de enquadramento da foto"
            className={`block ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
          />
        </div>
        <span className="text-[10.5px] text-slate-400 flex items-center gap-1 text-center">
          <Move className="w-3 h-3 text-[#845EF7] shrink-0" />
          <span>Arraste a imagem na prévia ou use os controles abaixo (pinça/scroll para zoom)</span>
        </span>
      </div>

      {/* Zoom interno */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <span className="text-slate-300 font-semibold">Zoom interno</span>
          <span className="font-mono text-slate-200">{Math.round(safe.cropZoom * 100)}%</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => stepZoom(-0.15)}
            disabled={safe.cropZoom <= MIN_CROP_ZOOM}
            aria-label="Diminuir zoom interno"
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <input
            type="range"
            min={MIN_CROP_ZOOM}
            max={MAX_CROP_ZOOM}
            step={0.02}
            value={safe.cropZoom}
            aria-label="Zoom interno da foto"
            onChange={(e) => emitChange({ cropZoom: Number(e.target.value) }, false)}
            onMouseUp={onCommit}
            onTouchEnd={onCommit}
            className="flex-1 accent-[#845EF7]"
          />
          <button
            type="button"
            onClick={() => stepZoom(0.15)}
            disabled={safe.cropZoom >= MAX_CROP_ZOOM}
            aria-label="Aumentar zoom interno"
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white flex items-center justify-center shrink-0 transition"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Horizontal / Vertical Pan Sliders */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-slate-300 font-semibold">Horizontal</span>
            <span className="font-mono text-slate-400">{Math.round(safe.cropX * 100)}%</span>
          </div>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.02}
            value={safe.cropX}
            aria-label="Posição horizontal da foto"
            onChange={(e) => emitChange({ cropX: Number(e.target.value) }, false)}
            onMouseUp={onCommit}
            onTouchEnd={onCommit}
            className="w-full accent-[#845EF7]"
          />
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-slate-300 font-semibold">Vertical</span>
            <span className="font-mono text-slate-400">{Math.round(safe.cropY * 100)}%</span>
          </div>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.02}
            value={safe.cropY}
            aria-label="Posição vertical da foto"
            onChange={(e) => emitChange({ cropY: Number(e.target.value) }, false)}
            onMouseUp={onCommit}
            onTouchEnd={onCommit}
            className="w-full accent-[#845EF7]"
          />
        </div>
      </div>

      {photoRect.maxPanX < 1 && photoRect.maxPanY < 1 && (
        <p className="text-[10.5px] text-slate-400">
          Dica: aumente um pouco o zoom interno para liberar o deslocamento em todas as direções.
        </p>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={handleReset}
          disabled={isDefaultCrop}
          aria-label="Centralizar e restaurar enquadramento"
          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-semibold text-slate-100 flex items-center gap-1.5 transition"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#845EF7]" />
          <span>Centralizar / Restaurar</span>
        </button>
        <span className="text-[10px] text-slate-400 text-right">
          Ao trocar a foto, a moldura é mantida e o enquadramento reinicia centralizado.
        </span>
      </div>
    </div>
  );
};
