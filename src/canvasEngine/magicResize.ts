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

  return {
    ...deepClone(story),
    layers: adaptedLayers,
  };
}
