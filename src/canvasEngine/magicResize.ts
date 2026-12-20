import {
  CanvasFormatId,
  getCanvasFormatSpec,
  StoryDoc,
  StudioLayer,
} from '../types/studio';

function deepClone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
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

  const oldSafeH = oldH - fromSpec.safeTop - fromSpec.safeBottom;
  const newSafeH = newH - toSpec.safeTop - toSpec.safeBottom;
  const heightRatio = newH / oldH;
  const dxCenter = (newW - oldW) / 2;
  const dyCenter = (newH - oldH) / 2;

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

    // Foreground layers: map vertical coordinate smoothly from old safe zone to new safe zone
    const normX = l.x / oldW;
    const normSafeY = (l.y - fromSpec.safeTop) / Math.max(1, oldSafeH);
    const mappedX = Math.round(normX * newW);
    let mappedY = Math.round(toSpec.safeTop + normSafeY * newSafeH);

    // Gently reduce scale if shrinking vertically and layer would crowd the shorter frame
    let nextScale = l.scale ?? 100;
    if (heightRatio < 0.95) {
      const maxAllowedH = newH * 0.82;
      if (effH > maxAllowedH) {
        nextScale = Math.max(35, Math.round(nextScale * (maxAllowedH / effH)));
      } else if (l.type === 'widget' || l.type === 'sticker') {
        const gentleFactor = Math.max(0.84, Math.sqrt(heightRatio));
        nextScale = Math.max(40, Math.round(nextScale * gentleFactor));
      }
    }

    const finalHalfH = (l.h * (nextScale / 100)) / 2;
    mappedY = Math.max(
      Math.round(Math.min(toSpec.safeTop + 20, finalHalfH + 24)),
      Math.min(Math.round(newH - Math.min(toSpec.safeBottom + 20, finalHalfH + 24)), mappedY)
    );

    return {
      ...l,
      x: mappedX,
      y: mappedY,
      scale: nextScale,
    };
  });

  return {
    ...deepClone(story),
    layers: adaptedLayers,
  };
}
