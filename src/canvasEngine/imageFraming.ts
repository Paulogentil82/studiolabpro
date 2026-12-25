export const MIN_CROP_ZOOM = 1;
export const MAX_CROP_ZOOM = 3;

export interface FramingState {
  cropZoom: number;
  cropX: number;
  cropY: number;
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
}

/**
 * Safely normalizes framing values, guarding against undefined, NaN, Infinity,
 * and out-of-range values from legacy or corrupted projects.
 */
export function sanitizeCropValues(
  cropZoom?: number | null,
  cropX?: number | null,
  cropY?: number | null
): FramingState {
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
 * Computes the cover draw rectangle centered at (0, 0) for a frame of size
 * (frameW x frameH) and natural image size (imgW x imgH).
 * Guarantees the image always covers 100% of the frame with zero empty gaps.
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
  const safeFrameW = Math.max(1, Number.isFinite(frameW) ? frameW : 1);
  const safeFrameH = Math.max(1, Number.isFinite(frameH) ? frameH : 1);
  const safeImgW = Math.max(1, Number.isFinite(imgW) ? imgW : 1);
  const safeImgH = Math.max(1, Number.isFinite(imgH) ? imgH : 1);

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

  const baseScale = Math.max(safeFrameW / safeImgW, safeFrameH / safeImgH);
  const drawW = safeImgW * baseScale * effectiveZoom;
  const drawH = safeImgH * baseScale * effectiveZoom;
  const maxPanX = Math.max(0, (drawW - safeFrameW) / 2);
  const maxPanY = Math.max(0, (drawH - safeFrameH) / 2);

  const clampedX = Math.max(-1, Math.min(1, sanitized.cropX + extraX));
  const clampedY = Math.max(-1, Math.min(1, sanitized.cropY + extraY));
  const panX = clampedX * maxPanX;
  const panY = clampedY * maxPanY;

  const drawX = -drawW / 2 + (options?.flipX ? -panX : panX);
  const drawY = -drawH / 2 + (options?.flipY ? -panY : panY);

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
  };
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
  current: FramingState,
  dxFramePx: number,
  dyFramePx: number,
  flipX = false,
  flipY = false
): FramingState {
  const rect = computeCoverDrawRect(frameW, frameH, imgW, imgH, current.cropZoom, current.cropX, current.cropY);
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
