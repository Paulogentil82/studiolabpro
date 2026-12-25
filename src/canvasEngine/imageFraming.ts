import { PhotoFitMode, PhotoLetterboxMode } from '../types/studio';

export const MIN_CROP_ZOOM = 1;
export const MAX_CROP_ZOOM = 3;
export const DEFAULT_LETTERBOX_COLOR = '#0F172A';

export interface FramingState {
  cropZoom: number;
  cropX: number;
  cropY: number;
  fitMode?: PhotoFitMode;
  letterboxMode?: PhotoLetterboxMode;
  letterboxColor?: string;
}

export interface CoverDrawRect {
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
  maxPanX: number;
  maxPanY: number;
  cropZoom: number;
  cropX: number;
  cropY: number;
  fitMode: PhotoFitMode;
  hasFreeSpace: boolean;
}

export function sanitizeFitMode(mode?: PhotoFitMode | string | null): PhotoFitMode {
  return mode === 'contain' ? 'contain' : 'cover';
}

export function sanitizeLetterboxMode(mode?: PhotoLetterboxMode | string | null): PhotoLetterboxMode {
  return mode === 'solid' ? 'solid' : 'blur';
}

export function sanitizeLetterboxColor(color?: string | null): string {
  if (typeof color === 'string' && color.trim().length > 0) return color.trim();
  return DEFAULT_LETTERBOX_COLOR;
}

/**
 * Safely normalizes framing values, guarding against undefined, NaN, Infinity,
 * and out-of-range values from legacy or corrupted projects.
 */
export function sanitizeCropValues(
  cropZoom?: number | null,
  cropX?: number | null,
  cropY?: number | null
): { cropZoom: number; cropX: number; cropY: number } {
  const rawZoom = typeof cropZoom === 'number' && Number.isFinite(cropZoom) ? cropZoom : MIN_CROP_ZOOM;
  const rawX = typeof cropX === 'number' && Number.isFinite(cropX) ? cropX : 0;
  const rawY = typeof cropY === 'number' && Number.isFinite(cropY) ? cropY : 0;

  return {
    cropZoom: Math.max(MIN_CROP_ZOOM, Math.min(MAX_CROP_ZOOM, rawZoom)),
    cropX: Math.max(-1, Math.min(1, rawX)),
    cropY: Math.max(-1, Math.min(1, rawY)),
  };
}

/**
 * Computes the draw rectangle centered at (0, 0) for a frame of size (frameW x frameH)
 * and natural image size (imgW x imgH), supporting both:
 * - 'cover' (Preencher): fills 100% of the frame with zero empty gaps.
 * - 'contain' (Foto inteira): shows the full photo without cropping borders at zoom=1,
 *   preserving original aspect ratio and reporting hasFreeSpace when letterbox area exists.
 */
export function computePhotoDrawRect(
  frameW: number,
  frameH: number,
  imgW: number,
  imgH: number,
  cropZoom?: number | null,
  cropX?: number | null,
  cropY?: number | null,
  options?: {
    fitMode?: PhotoFitMode | null;
    flipX?: boolean;
    flipY?: boolean;
    extraZoomMultiplier?: number;
    extraOffsetX?: number;
    extraOffsetY?: number;
  }
): CoverDrawRect {
  const safeFrameW = Math.max(1, Number.isFinite(frameW) ? frameW : 1);
  const safeFrameH = Math.max(1, Number.isFinite(frameH) ? frameH : 1);
  const safeImgW = Math.max(1, Number.isFinite(imgW) ? imgW : 1);
  const safeImgH = Math.max(1, Number.isFinite(imgH) ? imgH : 1);

  const fitMode = sanitizeFitMode(options?.fitMode);
  const sanitized = sanitizeCropValues(cropZoom, cropX, cropY);
  const zoomMult =
    typeof options?.extraZoomMultiplier === 'number' && Number.isFinite(options.extraZoomMultiplier)
      ? Math.max(1, options.extraZoomMultiplier)
      : 1;
  const effectiveZoom = sanitized.cropZoom * zoomMult;
  const extraX =
    typeof options?.extraOffsetX === 'number' && Number.isFinite(options.extraOffsetX)
      ? options.extraOffsetX
      : 0;
  const extraY =
    typeof options?.extraOffsetY === 'number' && Number.isFinite(options.extraOffsetY)
      ? options.extraOffsetY
      : 0;

  const baseScale =
    fitMode === 'contain'
      ? Math.min(safeFrameW / safeImgW, safeFrameH / safeImgH)
      : Math.max(safeFrameW / safeImgW, safeFrameH / safeImgH);

  const drawW = safeImgW * baseScale * effectiveZoom;
  const drawH = safeImgH * baseScale * effectiveZoom;

  const maxPanX =
    fitMode === 'contain'
      ? Math.abs(drawW - safeFrameW) / 2
      : Math.max(0, (drawW - safeFrameW) / 2);
  const maxPanY =
    fitMode === 'contain'
      ? Math.abs(drawH - safeFrameH) / 2
      : Math.max(0, (drawH - safeFrameH) / 2);

  const clampedX = Math.max(-1, Math.min(1, sanitized.cropX + extraX));
  const clampedY = Math.max(-1, Math.min(1, sanitized.cropY + extraY));
  const panX = clampedX * maxPanX;
  const panY = clampedY * maxPanY;

  const drawX = -drawW / 2 + (options?.flipX ? -panX : panX);
  const drawY = -drawH / 2 + (options?.flipY ? -panY : panY);
  const hasFreeSpace = drawW < safeFrameW - 0.5 || drawH < safeFrameH - 0.5;

  return {
    drawX,
    drawY,
    drawW,
    drawH,
    maxPanX,
    maxPanY,
    cropZoom: sanitized.cropZoom,
    cropX: clampedX,
    cropY: clampedY,
    fitMode,
    hasFreeSpace,
  };
}

/**
 * Backwards-compatible helper for cover mode draw rectangle.
 */
export function computeCoverDrawRect(
  frameW: number,
  frameH: number,
  imgW: number,
  imgH: number,
  cropZoom?: number | null,
  cropX?: number | null,
  cropY?: number | null,
  options?: {
    flipX?: boolean;
    flipY?: boolean;
    extraZoomMultiplier?: number;
    extraOffsetX?: number;
    extraOffsetY?: number;
  }
): CoverDrawRect {
  return computePhotoDrawRect(frameW, frameH, imgW, imgH, cropZoom, cropX, cropY, {
    ...options,
    fitMode: 'cover',
  });
}

/**
 * Applies a pointer drag delta (expressed in frame pixel units) to the current
 * normalized framing coordinates, returning safely clamped cropX/cropY.
 */
export function applyFramingDragDelta(
  frameW: number,
  frameH: number,
  imgW: number,
  imgH: number,
  current: { cropZoom: number; cropX: number; cropY: number },
  dxFramePx: number,
  dyFramePx: number,
  flipX = false,
  flipY = false,
  fitMode: PhotoFitMode = 'cover'
): { cropZoom: number; cropX: number; cropY: number } {
  const rect = computePhotoDrawRect(frameW, frameH, imgW, imgH, current.cropZoom, current.cropX, current.cropY, {
    fitMode,
  });
  const signedDx = flipX ? -dxFramePx : dxFramePx;
  const signedDy = flipY ? -dyFramePx : dyFramePx;
  const nextX = rect.maxPanX > 0.5 ? rect.cropX + signedDx / rect.maxPanX : 0;
  const nextY = rect.maxPanY > 0.5 ? rect.cropY + signedDy / rect.maxPanY : 0;
  return sanitizeCropValues(rect.cropZoom, Number(nextX.toFixed(4)), Number(nextY.toFixed(4)));
}

export function hasCustomFraming(
  cropZoom?: number | null,
  cropX?: number | null,
  cropY?: number | null
): boolean {
  const s = sanitizeCropValues(cropZoom, cropX, cropY);
  return Math.abs(s.cropZoom - 1) > 0.005 || Math.abs(s.cropX) > 0.005 || Math.abs(s.cropY) > 0.005;
}
