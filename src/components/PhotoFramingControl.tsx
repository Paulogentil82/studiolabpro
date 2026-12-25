import React, { useEffect, useRef, useState } from 'react';
import { Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import {
  applyFramingDragDelta,
  computeCoverDrawRect,
  FramingState,
  MAX_CROP_ZOOM,
  MIN_CROP_ZOOM,
  sanitizeCropValues,
} from '../canvasEngine/imageFraming';
import { assetStore } from '../storage/indexedDB';

interface PhotoFramingControlProps {
  assetId: string;
  frameW: number;
  frameH: number;
  cropZoom?: number;
  cropX?: number;
  cropY?: number;
  flipX?: boolean;
  flipY?: boolean;
  radius?: number;
  label?: string;
  onChange: (next: FramingState, commit?: boolean) => void;
  onCommit: () => void;
}

const PREVIEW_MAX_W = 280;
const PREVIEW_MAX_H = 220;

export const PhotoFramingControl: React.FC<PhotoFramingControlProps> = ({
  assetId,
  frameW,
  frameH,
  cropZoom,
  cropX,
  cropY,
  flipX = false,
  flipY = false,
  radius = 16,
  label,
  onChange,
  onCommit,
}) => {
  const safe = sanitizeCropValues(cropZoom, cropX, cropY);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tick, setTick] = useState(0);
  const [dragging, setDragging] = useState(false);

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragStartRef = useRef<{ x: number; y: number; framing: FramingState } | null>(null);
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

  const coverRect = computeCoverDrawRect(safeW, safeH, imgW, imgH, safe.cropZoom, safe.cropX, safe.cropY, {
    flipX,
    flipY,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvasW, canvasH);
    ctx.save();
    ctx.translate(canvasW / 2, canvasH / 2);

    const rect = computeCoverDrawRect(canvasW, canvasH, imgW, imgH, safe.cropZoom, safe.cropX, safe.cropY, {
      flipX,
      flipY,
    });

    if (imgReady && img) {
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
  }, [canvasW, canvasH, img, imgReady, imgW, imgH, safe.cropZoom, safe.cropX, safe.cropY, flipX, flipY, dragging, tick]);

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
      onChange({ ...safe, cropZoom: nextZoom }, false);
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
        flipY
      );
      onChange(next, false);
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
    onChange({ ...safe, cropZoom: nextZoom }, true);
  };

  const stepZoom = (delta: number) => {
    const nextZoom = Number(Math.max(MIN_CROP_ZOOM, Math.min(MAX_CROP_ZOOM, safe.cropZoom + delta)).toFixed(2));
    onChange({ ...safe, cropZoom: nextZoom }, true);
  };

  const handleReset = () => {
    onChange({ cropZoom: 1, cropX: 0, cropY: 0 }, true);
  };

  const isDefault =
    Math.abs(safe.cropZoom - 1) <= 0.005 && Math.abs(safe.cropX) <= 0.005 && Math.abs(safe.cropY) <= 0.005;

  return (
    <div className="space-y-3 text-xs">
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
            onChange={(e) => onChange({ ...safe, cropZoom: Number(e.target.value) }, false)}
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
            onChange={(e) => onChange({ ...safe, cropX: Number(e.target.value) }, false)}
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
            onChange={(e) => onChange({ ...safe, cropY: Number(e.target.value) }, false)}
            onMouseUp={onCommit}
            onTouchEnd={onCommit}
            className="w-full accent-[#845EF7]"
          />
        </div>
      </div>

      {coverRect.maxPanX < 1 && coverRect.maxPanY < 1 && (
        <p className="text-[10.5px] text-slate-400">
          Dica: aumente um pouco o zoom interno para liberar o deslocamento em todas as direções.
        </p>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={handleReset}
          disabled={isDefault}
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
