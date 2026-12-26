import QRCode from 'qrcode';
import { PhotoFilmPreset, PhotoGradingConfig } from '../types/studio';

export interface PhotoFilmPresetDef {
  id: PhotoFilmPreset;
  name: string;
  dot: string;
  b: number;
  c: number;
  s: number;
  sepia: number;
  hue: number;
  fade: number;
  tint?: string;
  tintBlend?: GlobalCompositeOperation;
  tintAlpha?: number;
}

export const PHOTO_FILM_PRESETS: PhotoFilmPresetDef[] = [
  { id: 'none', name: 'Natural', dot: '#64748B', b: 100, c: 100, s: 100, sepia: 0, hue: 0, fade: 0 },
  {
    id: 'portra400',
    name: 'Portra 400',
    dot: '#F4A261',
    b: 106,
    c: 104,
    s: 112,
    sepia: 16,
    hue: -4,
    fade: 12,
    tint: '#FDE68A',
    tintBlend: 'soft-light',
    tintAlpha: 0.24,
  },
  {
    id: 'cine-teal',
    name: 'Cine Teal',
    dot: '#14B8A6',
    b: 98,
    c: 120,
    s: 122,
    sepia: 6,
    hue: -12,
    fade: 8,
    tint: '#0D9488',
    tintBlend: 'overlay',
    tintAlpha: 0.24,
  },
  {
    id: 'moody-dark',
    name: 'Moody',
    dot: '#334155',
    b: 88,
    c: 126,
    s: 78,
    sepia: 12,
    hue: -6,
    fade: 16,
    tint: '#0F172A',
    tintBlend: 'multiply',
    tintAlpha: 0.26,
  },
  {
    id: 'editorial-clean',
    name: 'Editorial',
    dot: '#F8FAFC',
    b: 108,
    c: 106,
    s: 94,
    sepia: 6,
    hue: 0,
    fade: 10,
    tint: '#FFFBEB',
    tintBlend: 'soft-light',
    tintAlpha: 0.18,
  },
  {
    id: 'fuji-velvia',
    name: 'Velvia',
    dot: '#34D399',
    b: 103,
    c: 116,
    s: 136,
    sepia: 4,
    hue: 8,
    fade: 0,
    tint: '#6EE7B7',
    tintBlend: 'soft-light',
    tintAlpha: 0.2,
  },
  {
    id: 'golden-hour',
    name: 'Golden',
    dot: '#F59E0B',
    b: 106,
    c: 110,
    s: 128,
    sepia: 28,
    hue: -8,
    fade: 6,
    tint: '#FB923C',
    tintBlend: 'overlay',
    tintAlpha: 0.22,
  },
  {
    id: 'warm-vintage',
    name: 'Anos 90',
    dot: '#D97706',
    b: 102,
    c: 92,
    s: 84,
    sepia: 38,
    hue: -6,
    fade: 24,
    tint: '#F59E0B',
    tintBlend: 'soft-light',
    tintAlpha: 0.22,
  },
  {
    id: 'bw-noir',
    name: 'P&B Noir',
    dot: '#18181B',
    b: 100,
    c: 136,
    s: 0,
    sepia: 0,
    hue: 0,
    fade: 10,
  },
];

export interface DuotonePaletteDef {
  id: string;
  name: string;
  dark: string;
  light: string;
}

export const DUOTONE_PALETTES: DuotonePaletteDef[] = [
  { id: 'sunset', name: 'Pôr do Sol', dark: '#1E1B4B', light: '#FB7185' },
  { id: 'cyber', name: 'Ciber Neon', dark: '#0F172A', light: '#38BDF8' },
  { id: 'cafe', name: 'Café Chic', dark: '#291D16', light: '#F3D5B5' },
  { id: 'emerald', name: 'Esmeralda', dark: '#062C22', light: '#34D399' },
  { id: 'lavender', name: 'Lavanda', dark: '#2E1065', light: '#F472B6' },
  { id: 'gold', name: 'Ouro Noir', dark: '#18181B', light: '#FBBF24' },
];

export function hasActivePhotoGrading(g?: PhotoGradingConfig): boolean {
  if (!g) return false;
  return Boolean(
    (g.filterPreset && g.filterPreset !== 'original' && (g.filterIntensity ?? 100) > 0) ||
      (g.filmPreset && g.filmPreset !== 'none') ||
      (g.brightness !== undefined && g.brightness !== 100) ||
      (g.contrast !== undefined && g.contrast !== 100) ||
      (g.saturation !== undefined && g.saturation !== 100) ||
      (g.temperature !== undefined && g.temperature !== 0) ||
      (g.blur !== undefined && g.blur > 0) ||
      (g.vignette !== undefined && g.vignette > 0) ||
      (g.fade !== undefined && g.fade > 0) ||
      (g.duotoneEnabled && (g.duotoneIntensity ?? 85) > 0)
  );
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = (hex || '#000000').replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [0, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * True pixel luminance Duotone gradient map on an offscreen buffer.
 */
export function applyDuotoneToContext(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  darkHex: string,
  lightHex: string,
  intensityPercent: number
): void {
  const amt = Math.max(0, Math.min(1, intensityPercent / 100));
  if (amt <= 0 || w <= 0 || h <= 0) return;

  const [dr, dg, db] = parseHexRgb(darkHex || '#1E1B4B');
  const [lr, lg, lb] = parseHexRgb(lightHex || '#FB7185');

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const nr = dr + (lr - dr) * lum;
    const ng = dg + (lg - dg) * lum;
    const nb = db + (lb - db) * lum;
    data[i] = Math.round(r + (nr - r) * amt);
    data[i + 1] = Math.round(g + (ng - g) * amt);
    data[i + 2] = Math.round(b + (nb - b) * amt);
  }

  ctx.putImageData(imgData, 0, 0);
}

// ==================== REAL SCANNABLE QR CODE GENERATOR (60FPS CACHE) ====================
const qrCanvasCache = new Map<string, HTMLCanvasElement>();

export function buildQrPayload(kind: 'link' | 'whatsapp' | 'pix' = 'link', rawValue = ''): string {
  const val = (rawValue || '').trim();
  if (!val) {
    if (kind === 'whatsapp') return 'https://wa.me/5511999999999';
    if (kind === 'pix') return 'pix@storylab.studio';
    return 'https://instagram.com';
  }
  if (kind === 'whatsapp') {
    if (/^https?:\/\//i.test(val)) return val;
    const digits = val.replace(/\D/g, '');
    if (!digits) return 'https://wa.me/5511999999999';
    const full = digits.length <= 11 ? `55${digits}` : digits;
    return `https://wa.me/${full}`;
  }
  if (kind === 'link') {
    if (/^https?:\/\//i.test(val)) return val;
    return `https://${val}`;
  }
  return val;
}

export function getStyledQrCanvas(
  payload: string,
  fgColor = '#0F172A',
  bgColor = '#FFFFFF',
  pixelSize = 360
): HTMLCanvasElement | null {
  const safePayload = (payload || 'https://instagram.com').slice(0, 600);
  const key = `${safePayload}__${fgColor}__${bgColor}__${pixelSize}`;
  const cached = qrCanvasCache.get(key);
  if (cached) return cached;

  try {
    const qr = QRCode.create(safePayload, { errorCorrectionLevel: 'M' });
    const count = qr.modules.size;
    const quiet = 2;
    const totalMods = count + quiet * 2;
    const cell = pixelSize / totalMods;

    const canvas = document.createElement('canvas');
    canvas.width = pixelSize;
    canvas.height = pixelSize;
    const g = canvas.getContext('2d');
    if (!g) return null;

    g.fillStyle = bgColor || '#FFFFFF';
    g.fillRect(0, 0, pixelSize, pixelSize);

    g.fillStyle = fgColor || '#0F172A';
    const isFinder = (r: number, c: number) =>
      (r < 7 && c < 7) || (r < 7 && c >= count - 7) || (r >= count - 7 && c < 7);

    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (!qr.modules.get(r, c)) continue;
        const x = (c + quiet) * cell;
        const y = (r + quiet) * cell;
        if (isFinder(r, c)) {
          g.fillRect(x, y, Math.ceil(cell), Math.ceil(cell));
        } else {
          const pad = cell * 0.08;
          const s = Math.max(1, cell - pad * 2);
          const rad = s * 0.28;
          g.beginPath();
          g.moveTo(x + pad + rad, y + pad);
          g.arcTo(x + pad + s, y + pad, x + pad + s, y + pad + s, rad);
          g.arcTo(x + pad + s, y + pad + s, x + pad, y + pad + s, rad);
          g.arcTo(x + pad, y + pad + s, x + pad, y + pad, rad);
          g.arcTo(x + pad, y + pad, x + pad + s, y + pad, rad);
          g.closePath();
          g.fill();
        }
      }
    }

    if (qrCanvasCache.size > 36) qrCanvasCache.clear();
    qrCanvasCache.set(key, canvas);
    return canvas;
  } catch {
    return null;
  }
}

export interface CountdownParts {
  days: string;
  hours: string;
  mins: string;
  secs: string;
  expired: boolean;
}

export function computeCountdownParts(targetDateIso?: string): CountdownParts {
  const fallback = Date.now() + 3 * 86400_000 + 8 * 3600_000 + 42 * 60_000;
  let targetMs = fallback;
  if (targetDateIso) {
    const parsed = new Date(targetDateIso).getTime();
    if (!Number.isNaN(parsed)) targetMs = parsed;
  }
  const diff = Math.max(0, targetMs - Date.now());
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    days: pad(Math.min(99, days)),
    hours: pad(hours),
    mins: pad(mins),
    secs: pad(secs),
    expired: diff <= 0,
  };
}
