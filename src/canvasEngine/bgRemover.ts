export type CutoutMode = 'edge' | 'global';

export interface MagicCutoutOptions {
  mode: CutoutMode;
  tolerance: number; // 5 to 120
  feather: number; // 0 to 40
  seedNorm?: { x: number; y: number } | null; // 0..1 normalized click point
  trimTransparent?: boolean;
  maxDimension?: number;
}

export interface MagicCutoutResult {
  dataUrl: string;
  width: number;
  height: number;
  sampledHex: string;
  removedPercent: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const hex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`.toUpperCase();
}

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  // Perceptually weighted Euclidean distance (0..~441 normalized to ~0..255 scale)
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(0.299 * dr * dr + 0.587 * dg * dg + 0.114 * db * db);
}

export function processMagicBackgroundRemoval(
  img: HTMLImageElement,
  opts: MagicCutoutOptions
): MagicCutoutResult {
  const maxDim = opts.maxDimension ?? 960;
  const natW = img.naturalWidth || 600;
  const natH = img.naturalHeight || 600;
  const scale = Math.min(1, maxDim / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Falha ao criar contexto 2D para recorte.');
  }
  ctx.drawImage(img, 0, 0, w, h);

  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Sample target background RGB
  let tr = 255;
  let tg = 255;
  let tb = 255;

  if (opts.seedNorm) {
    const sx = Math.max(0, Math.min(w - 1, Math.round(opts.seedNorm.x * (w - 1))));
    const sy = Math.max(0, Math.min(h - 1, Math.round(opts.seedNorm.y * (h - 1))));
    // 3x3 average around clicked point for stable sampling
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let cnt = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = Math.max(0, Math.min(w - 1, sx + dx));
        const ny = Math.max(0, Math.min(h - 1, sy + dy));
        const idx = (ny * w + nx) * 4;
        sr += data[idx];
        sg += data[idx + 1];
        sb += data[idx + 2];
        cnt++;
      }
    }
    tr = sr / cnt;
    tg = sg / cnt;
    tb = sb / cnt;
  } else {
    // Auto-sample median/average of the 4 outer corners
    const corners = [
      [2, 2],
      [w - 3, 2],
      [2, h - 3],
      [w - 3, h - 3],
    ];
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (const [cx, cy] of corners) {
      const idx = (Math.max(0, cy) * w + Math.max(0, cx)) * 4;
      sr += data[idx];
      sg += data[idx + 1];
      sb += data[idx + 2];
    }
    tr = sr / 4;
    tg = sg / 4;
    tb = sb / 4;
  }

  const tol = Math.max(4, Math.min(140, opts.tolerance));
  const feather = Math.max(0, Math.min(50, opts.feather));
  const outerTol = tol + feather;

  const totalPixels = w * h;
  let removedCount = 0;

  if (opts.mode === 'global') {
    for (let i = 0; i < totalPixels; i++) {
      const p = i * 4;
      if (data[p + 3] === 0) continue;
      const d = colorDist(data[p], data[p + 1], data[p + 2], tr, tg, tb);
      if (d <= tol) {
        data[p + 3] = 0;
        removedCount++;
      } else if (feather > 0 && d < outerTol) {
        const factor = (d - tol) / feather;
        data[p + 3] = Math.round(data[p + 3] * factor);
      }
    }
  } else {
    // Edge-connected BFS flood fill starting from borders + clicked seed
    const visited = new Uint8Array(totalPixels);
    const mask = new Uint8Array(totalPixels); // 2 = full remove, 1 = soft edge
    const queue = new Int32Array(totalPixels);
    let head = 0;
    let tail = 0;

    const tryEnqueue = (px: number, py: number) => {
      const pos = py * w + px;
      if (visited[pos]) return;
      visited[pos] = 1;
      const idx = pos * 4;
      const d = colorDist(data[idx], data[idx + 1], data[idx + 2], tr, tg, tb);
      if (d <= outerTol) {
        mask[pos] = d <= tol ? 2 : 1;
        queue[tail++] = pos;
      }
    };

    // Seed from perimeter pixels that match background color
    for (let x = 0; x < w; x++) {
      tryEnqueue(x, 0);
      tryEnqueue(x, h - 1);
    }
    for (let y = 1; y < h - 1; y++) {
      tryEnqueue(0, y);
      tryEnqueue(w - 1, y);
    }

    // Also seed directly at clicked point if user tapped an interior background hole
    if (opts.seedNorm) {
      const sx = Math.max(0, Math.min(w - 1, Math.round(opts.seedNorm.x * (w - 1))));
      const sy = Math.max(0, Math.min(h - 1, Math.round(opts.seedNorm.y * (h - 1))));
      tryEnqueue(sx, sy);
    }

    while (head < tail) {
      const pos = queue[head++];
      // Only propagate aggressively through strongly matching pixels (prevents feather bleed)
      if (mask[pos] !== 2) continue;
      const x = pos % w;
      const y = (pos - x) / w;
      if (x > 0) tryEnqueue(x - 1, y);
      if (x < w - 1) tryEnqueue(x + 1, y);
      if (y > 0) tryEnqueue(x, y - 1);
      if (y < h - 1) tryEnqueue(x, y + 1);
    }

    for (let i = 0; i < totalPixels; i++) {
      const m = mask[i];
      if (!m) continue;
      const p = i * 4;
      if (m === 2) {
        data[p + 3] = 0;
        removedCount++;
      } else if (m === 1 && feather > 0) {
        const d = colorDist(data[p], data[p + 1], data[p + 2], tr, tg, tb);
        const factor = Math.max(0, Math.min(1, (d - tol) / feather));
        data[p + 3] = Math.round(data[p + 3] * factor);
      }
    }
  }

  ctx.putImageData(imageData, 0, 0);

  let outCanvas = work;
  if (opts.trimTransparent) {
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX > minX && maxY > minY) {
      const pad = 12;
      const sx = Math.max(0, minX - pad);
      const sy = Math.max(0, minY - pad);
      const tw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
      const th = Math.min(h - sy, maxY - minY + 1 + pad * 2);
      const trimmed = document.createElement('canvas');
      trimmed.width = tw;
      trimmed.height = th;
      const tctx = trimmed.getContext('2d');
      if (tctx) {
        tctx.drawImage(work, sx, sy, tw, th, 0, 0, tw, th);
        outCanvas = trimmed;
      }
    }
  }

  return {
    dataUrl: outCanvas.toDataURL('image/png'),
    width: outCanvas.width,
    height: outCanvas.height,
    sampledHex: rgbToHex(tr, tg, tb),
    removedPercent: Math.round((removedCount / totalPixels) * 100),
  };
}
