import {
  CanvasFormatId,
  getCanvasFormatSpec,
  StoryDoc,
  StudioLayer,
} from '../types/studio';

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function estimateStickerVisualHalfH(layer: Extract<StudioLayer, { type: 'sticker' }>): number {
  const scale = (layer.scale ?? 100) / 100;
  const fontSize = (layer.fontSize || 48) * scale;
  const maxW = Math.max(120, (layer.maxWidth || layer.w || 800) * scale);
  const lines = (layer.text || '').split('\n');
  let totalLines = 0;
  for (const line of lines) {
    const charsPerLine = Math.max(6, Math.floor(maxW / (fontSize * 0.6)));
    totalLines += Math.max(1, Math.ceil(Math.max(1, line.length) / charsPerLine));
  }
  const visualH = totalLines * fontSize * (layer.lineHeight || 1.18);
  return Math.max((layer.h * scale) / 2, visualH / 2);
}

/**
 * Smart Magic Resize: adapts a StoryDoc from one aspect ratio to another
 * while keeping full-bleed background photos covering the canvas and foreground
 * layers centered & safely proportioned inside the new frame.
 */
export function adaptStoryToFormat(
  story: StoryDoc,
  fromFormat: CanvasFormatId,
  toFormat: CanvasFormatId
): StoryDoc {
  const fromSpec = getCanvasFormatSpec(fromFormat);
  const toSpec = getCanvasFormatSpec(toFormat);

  if (fromSpec.width === toSpec.width && fromSpec.height === toSpec.height) {
    return deepClone(story);
  }

  const oldW = fromSpec.width;
  const oldH = fromSpec.height;
  const newW = toSpec.width;
  const newH = toSpec.height;

  const heightRatio = newH / oldH;
  const dxCenter = (newW - oldW) / 2;

  const adaptedLayers: StudioLayer[] = story.layers.map((raw) => {
    const l = deepClone(raw);

    if (l.type === 'brush') {
      return {
        ...l,
        w: newW,
        h: newH,
        points: l.points.map((pt) => ({
          x: Math.round(pt.x + dxCenter),
          y: Math.round(pt.y * heightRatio),
        })),
        glyphs: l.glyphs.map((g) => ({
          ...g,
          x: Math.round(g.x + dxCenter),
          y: Math.round(g.y * heightRatio),
        })),
      };
    }

    const sc = (l.scale ?? 100) / 100;
    const effW = l.w * sc;
    const effH = l.h * sc;

    // Detect full-bleed background photo or full-canvas grid
    const isFullBleed =
      (l.type === 'image' || l.type === 'grid') &&
      effW >= oldW * 0.88 &&
      effH >= oldH * 0.8;

    if (isFullBleed) {
      if (l.type === 'image') {
        return {
          ...l,
          x: Math.round(newW / 2),
          y: Math.round(newH / 2),
          w: newW,
          h: newH,
          scale: 100,
        };
      }
      return {
        ...l,
        x: Math.round(newW / 2),
        y: Math.round(newH / 2),
        w: Math.round(newW - toSpec.safeSide * 1.4),
        h: Math.round(newH - toSpec.safeTop - toSpec.safeBottom),
        scale: 100,
      };
    }

    // Foreground layers: map vertical coordinate proportionally to preserve relative spacing
    // between top logo slot, header, cards/photos, and bottom handle
    const normX = l.x / oldW;
    const mappedX = Math.round(normX * newW);
    let mappedY = Math.round(l.y * heightRatio);

    let nextW = l.w;
    let nextH = l.h;
    let nextScale = l.scale ?? 100;

    if (heightRatio < 0.95) {
      const vScale = Math.max(0.55, Math.min(1, heightRatio));
      if (l.type === 'shape') {
        // Keep thin divider lines crisp, scale cards/pills/podium steps vertically
        if (l.shapeKind !== 'line') {
          nextH = Math.max(44, Math.round(l.h * vScale));
        }
      } else if (l.type === 'before-after') {
        nextH = Math.max(220, Math.round(l.h * vScale));
      } else if (l.type === 'image') {
        if (l.shape === 'circle') {
          const circleScale = Math.max(0.62, Math.sqrt(heightRatio));
          nextW = Math.max(80, Math.round(l.w * circleScale));
          nextH = Math.max(80, Math.round(l.h * circleScale));
        } else {
          nextH = Math.max(64, Math.round(l.h * vScale));
        }
      } else if (l.type === 'widget' || l.type === 'sticker') {
        const textFactor = Math.max(0.72, Math.sqrt(heightRatio));
        nextScale = Math.max(40, Math.round(nextScale * textFactor));
      }

      const maxAllowedH = newH * 0.84;
      const newEffH = nextH * (nextScale / 100);
      if (newEffH > maxAllowedH) {
        nextScale = Math.max(35, Math.round(nextScale * (maxAllowedH / newEffH)));
      }
    }

    const finalHalfH = (nextH * (nextScale / 100)) / 2;
    const padY = Math.max(16, Math.round(24 * heightRatio));
    mappedY = Math.max(
      Math.round(finalHalfH + padY),
      Math.min(Math.round(newH - finalHalfH - padY), mappedY)
    );

    return {
      ...l,
      x: mappedX,
      y: mappedY,
      w: nextW,
      h: nextH,
      scale: nextScale,
    };
  });

  // Prevent stacked foreground text layers from overlapping when compressing vertically
  if (heightRatio < 0.95) {
    const stickerIndices = adaptedLayers
      .map((l, idx) => ({ l, orig: story.layers[idx], idx }))
      .filter(
        (item): item is {
          l: Extract<StudioLayer, { type: 'sticker' }>;
          orig: Extract<StudioLayer, { type: 'sticker' }>;
          idx: number;
        } => item.l.type === 'sticker' && item.orig?.type === 'sticker'
      )
      .sort((a, b) => a.orig.y - b.orig.y);

    for (let i = 1; i < stickerIndices.length; i++) {
      const curr = stickerIndices[i];
      let prev: (typeof stickerIndices)[number] | null = null;
      for (let k = i - 1; k >= 0; k--) {
        const candidate = stickerIndices[k];
        const sameColumn =
          Math.abs(curr.l.x - candidate.l.x) <
          Math.max(candidate.l.w, curr.l.w) * 0.55;
        if (sameColumn) {
          prev = candidate;
          break;
        }
      }
      if (!prev) continue;

      const origPrevHalf = estimateStickerVisualHalfH(prev.orig);
      const origCurrHalf = estimateStickerVisualHalfH(curr.orig);
      const separatedInSource =
        curr.orig.y - origCurrHalf >= prev.orig.y + origPrevHalf - 8;
      if (!separatedInSource) continue;

      const prevHalf = estimateStickerVisualHalfH(prev.l);
      const currHalf = estimateStickerVisualHalfH(curr.l);
      const minGap = 12;
      const minAllowedY = Math.round(prev.l.y + prevHalf + minGap + currHalf);
      if (curr.l.y < minAllowedY) {
        const maxAllowedY = Math.round(newH - currHalf - 16);
        const nextY = Math.min(maxAllowedY, minAllowedY);
        const dy = nextY - curr.l.y;
        curr.l.y = nextY;
        if (dy > 0) {
          const origCurrBottom = curr.orig.y + origCurrHalf;
          for (let j = 0; j < adaptedLayers.length; j++) {
            if (j === curr.idx) continue;
            const origOther = story.layers[j];
            const adaptedOther = adaptedLayers[j];
            if (!origOther || adaptedOther.type === 'brush') continue;
            const otherFullBleed =
              (adaptedOther.type === 'image' || adaptedOther.type === 'grid') &&
              adaptedOther.w >= newW * 0.88 &&
              adaptedOther.h >= newH * 0.8;
            if (otherFullBleed) continue;
            const horizOverlap =
              curr.l.w >= newW * 0.65 ||
              Math.abs(adaptedOther.x - curr.l.x) <
                (adaptedOther.w + curr.l.w) * 0.5;
            if (!horizOverlap) continue;
            if (origOther.y > origCurrBottom - 6 && origOther.y < oldH * 0.86) {
              const otherHalf = ((adaptedOther.h || 0) * ((adaptedOther.scale ?? 100) / 100)) / 2;
              adaptedOther.y = Math.min(
                Math.round(newH - otherHalf - 16),
                adaptedOther.y + dy
              );
            }
          }
        }
      }
    }
  }

  return {
    ...deepClone(story),
    layers: adaptedLayers,
  };
}
