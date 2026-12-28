import { assetStore } from '../storage/indexedDB';
import {
  computeCoverDrawRect,
  computePhotoDrawRect,
  sanitizeFitMode,
  sanitizeLetterboxColor,
  sanitizeLetterboxMode,
} from './imageFraming';
import {
  applyDuotoneToContext,
  buildQrPayload,
  computeCountdownParts,
  getStyledQrCanvas,
  hasActivePhotoGrading,
  PHOTO_FILM_PRESETS,
} from './qrAndGrading';
import {
  BackgroundPattern,
  BeforeAfterLayer,
  BrandKit,
  BrushLayer,
  CanvasFormatId,
  getCanvasFormatSpec,
  GrainStyle,
  GridLayer,
  GridPreset,
  ImageLayer,
  LayerAnimationConfig,
  LightLeakStyle,
  PhotoGradingConfig,
  ShadowPreset,
  ShapeLayer,
  SnapGuides,
  StickerTextLayer,
  StoryDoc,
  StoryFrameType,
  StoryTransitionType,
  StudioLayer,
  WidgetLayer,
} from '../types/studio';

export const CANVAS_W = 1080;
export const CANVAS_H = 1920;

export type FilterCategory = 'Academia' | 'Quentes' | 'Filme' | 'Aesthetic' | 'Editorial' | 'P&B';

export interface FilterPresetDef {
  id: string;
  name: string;
  category: FilterCategory;
  description?: string;
  dot: string;
  b: number;
  c: number;
  s: number;
  sepia: number;
  hue: number;
  vig: number;
  tint?: string;
  tintBlend?: GlobalCompositeOperation;
  tintAlpha?: number;
}

export const FILTER_PRESETS: FilterPresetDef[] = [
  { id: 'original', name: 'Original', category: 'Editorial', description: 'Sem filtro aplicado (foto original).', dot: '#64748b', b: 100, c: 100, s: 100, sepia: 0, hue: 0, vig: 0 },
  // ==================== 12 FILTROS PARA FOTOS DE ACADEMIA (PH PERSONAL) ====================
  {
    id: 'gym-natural',
    name: 'Academia Natural',
    category: 'Academia',
    description: 'Equilíbrio limpo para luz artificial de academia sem exagerar cores.',
    dot: '#22C55E',
    b: 104,
    c: 107,
    s: 104,
    sepia: 3,
    hue: 0,
    vig: 8,
    tint: '#F8FAFC',
    tintBlend: 'soft-light',
    tintAlpha: 0.12,
  },
  {
    id: 'gym-premium',
    name: 'Treino Premium',
    category: 'Academia',
    description: 'Contraste refinado com sombras controladas para destaque profissional.',
    dot: '#6366F1',
    b: 99,
    c: 116,
    s: 102,
    sepia: 4,
    hue: -2,
    vig: 18,
    tint: '#1E1B4B',
    tintBlend: 'soft-light',
    tintAlpha: 0.18,
  },
  {
    id: 'gym-luz-roxa',
    name: 'Luz Roxa',
    category: 'Academia',
    description: 'Toque violáceo discreto alinhado à identidade visual da PH Personal.',
    dot: '#845EF7',
    b: 101,
    c: 112,
    s: 106,
    sepia: 2,
    hue: -5,
    vig: 16,
    tint: '#845EF7',
    tintBlend: 'soft-light',
    tintAlpha: 0.22,
  },
  {
    id: 'gym-pele-natural',
    name: 'Pele Natural',
    category: 'Academia',
    description: 'Preserva tons de pele saudáveis suavizando luzes esverdeadas ou frias.',
    dot: '#F4A261',
    b: 104,
    c: 103,
    s: 102,
    sepia: 8,
    hue: -2,
    vig: 6,
    tint: '#FDE68A',
    tintBlend: 'soft-light',
    tintAlpha: 0.14,
  },
  {
    id: 'gym-pb',
    name: 'Preto e Branco',
    category: 'Academia',
    description: 'P&B limpo de treino com contraste equilibrado para força e foco.',
    dot: '#3F3F46',
    b: 102,
    c: 122,
    s: 0,
    sepia: 0,
    hue: 0,
    vig: 18,
    tint: '#E4E4E7',
    tintBlend: 'soft-light',
    tintAlpha: 0.1,
  },
  {
    id: 'gym-antes-depois',
    name: 'Antes e Depois',
    category: 'Academia',
    description: 'Tratamento neutro e fiel para manter coerência visual em comparativos.',
    dot: '#14B8A6',
    b: 103,
    c: 105,
    s: 98,
    sepia: 0,
    hue: 0,
    vig: 4,
    tint: '#F1F5F9',
    tintBlend: 'soft-light',
    tintAlpha: 0.08,
  },
  {
    id: 'gym-luz-academia',
    name: 'Luz de Academia',
    category: 'Academia',
    description: 'Compensa iluminação mista de teto e melhora a clareza em ambientes fechados.',
    dot: '#38BDF8',
    b: 106,
    c: 108,
    s: 103,
    sepia: 5,
    hue: 2,
    vig: 10,
    tint: '#E0F2FE',
    tintBlend: 'soft-light',
    tintAlpha: 0.14,
  },
  {
    id: 'gym-contraste-suave',
    name: 'Contraste Suave',
    category: 'Academia',
    description: 'Destaca contornos de forma leve sem estourar altas luzes nem escurecer sombras.',
    dot: '#94A3B8',
    b: 103,
    c: 109,
    s: 96,
    sepia: 4,
    hue: 0,
    vig: 10,
    tint: '#CBD5E1',
    tintBlend: 'soft-light',
    tintAlpha: 0.12,
  },
  {
    id: 'gym-editorial-fitness',
    name: 'Editorial Fitness',
    category: 'Academia',
    description: 'Visual de revista esportiva com cor limpa, definição e acabamento sóbrio.',
    dot: '#F8FAFC',
    b: 102,
    c: 115,
    s: 94,
    sepia: 3,
    hue: -1,
    vig: 14,
    tint: '#F8FAFC',
    tintBlend: 'soft-light',
    tintAlpha: 0.14,
  },
  {
    id: 'gym-energia-quente',
    name: 'Energia Quente',
    category: 'Academia',
    description: 'Calor moderado e vibração natural para registros de treinos intensos.',
    dot: '#F97316',
    b: 104,
    c: 110,
    s: 114,
    sepia: 12,
    hue: -4,
    vig: 12,
    tint: '#FB923C',
    tintBlend: 'soft-light',
    tintAlpha: 0.16,
  },
  {
    id: 'gym-tom-frio',
    name: 'Tom Frio',
    category: 'Academia',
    description: 'Atmosfera moderna e azulada suave para fotos noturnas ou luz branca.',
    dot: '#0EA5E9',
    b: 101,
    c: 111,
    s: 92,
    sepia: 0,
    hue: -6,
    vig: 14,
    tint: '#38BDF8',
    tintBlend: 'soft-light',
    tintAlpha: 0.16,
  },
  {
    id: 'gym-foto-limpa',
    name: 'Foto Limpa',
    category: 'Academia',
    description: 'Ajuste mínimo de brilho e clareza preservando máxima fidelidade da foto.',
    dot: '#10B981',
    b: 105,
    c: 104,
    s: 101,
    sepia: 0,
    hue: 0,
    vig: 0,
  },
  { id: 'cafe-latte', name: 'Café Latte', category: 'Aesthetic', dot: '#c89f7c', b: 105, c: 96, s: 88, sepia: 28, hue: -4, vig: 14, tint: '#d6b28f', tintBlend: 'soft-light', tintAlpha: 0.28 },
  { id: 'clean-girl', name: 'Clean Girl', category: 'Aesthetic', dot: '#f5efe6', b: 110, c: 98, s: 94, sepia: 6, hue: 0, vig: 4, tint: '#fffbeb', tintBlend: 'soft-light', tintAlpha: 0.2 },
  { id: 'creamy', name: 'Creamy', category: 'Aesthetic', dot: '#e7d5c0', b: 108, c: 92, s: 94, sepia: 20, hue: 0, vig: 10, tint: '#fef3c7', tintBlend: 'soft-light', tintAlpha: 0.25 },
  { id: 'matte-editorial', name: 'Matte Fade', category: 'Aesthetic', dot: '#cbd5e1', b: 107, c: 86, s: 86, sepia: 12, hue: -2, vig: 10, tint: '#e2e8f0', tintBlend: 'screen', tintAlpha: 0.14 },
  { id: 'paris', name: 'Paris Chic', category: 'Aesthetic', dot: '#e2d9f3', b: 107, c: 102, s: 90, sepia: 8, hue: -6, vig: 10, tint: '#f3e8ff', tintBlend: 'soft-light', tintAlpha: 0.22 },
  { id: 'matcha', name: 'Matcha Clean', category: 'Aesthetic', dot: '#a3b18a', b: 106, c: 96, s: 92, sepia: 10, hue: 14, vig: 8, tint: '#d8f3dc', tintBlend: 'soft-light', tintAlpha: 0.2 },
  { id: 'soft', name: 'Soft Glow', category: 'Aesthetic', dot: '#f5d0fe', b: 112, c: 90, s: 96, sepia: 8, hue: 0, vig: 4, tint: '#fbcfe8', tintBlend: 'screen', tintAlpha: 0.14 },
  { id: 'pastel', name: 'Pastel Rosé', category: 'Aesthetic', dot: '#fda4af', b: 110, c: 92, s: 104, sepia: 10, hue: -8, vig: 6, tint: '#fda4af', tintBlend: 'screen', tintAlpha: 0.16 },
  { id: 'golden', name: 'Golden Hour', category: 'Quentes', dot: '#fbbf24', b: 108, c: 112, s: 132, sepia: 32, hue: -5, vig: 18, tint: '#f59e0b', tintBlend: 'overlay', tintAlpha: 0.2 },
  { id: 'sunset-glow', name: 'Pôr do Sol', category: 'Quentes', dot: '#f43f5e', b: 105, c: 114, s: 134, sepia: 22, hue: -12, vig: 22, tint: '#fb7185', tintBlend: 'overlay', tintAlpha: 0.24 },
  { id: 'warm', name: 'Warm Sun', category: 'Quentes', dot: '#f97316', b: 106, c: 106, s: 124, sepia: 24, hue: -2, vig: 12, tint: '#fb923c', tintBlend: 'soft-light', tintAlpha: 0.24 },
  { id: 'rio-verao', name: 'Rio Verão', category: 'Quentes', dot: '#fb7185', b: 109, c: 114, s: 138, sepia: 14, hue: -6, vig: 10, tint: '#fb923c', tintBlend: 'soft-light', tintAlpha: 0.22 },
  { id: 'terracota', name: 'Terracota', category: 'Quentes', dot: '#c26d4a', b: 102, c: 108, s: 96, sepia: 34, hue: -10, vig: 20, tint: '#ea580c', tintBlend: 'multiply', tintAlpha: 0.14 },
  { id: 'portra', name: 'Kodak Portra', category: 'Filme', dot: '#f4a261', b: 106, c: 104, s: 114, sepia: 16, hue: -3, vig: 12, tint: '#fed7aa', tintBlend: 'multiply', tintAlpha: 0.14 },
  { id: 'kodak-gold', name: 'Kodak Gold 200', category: 'Filme', dot: '#eab308', b: 107, c: 110, s: 126, sepia: 26, hue: -6, vig: 16, tint: '#facc15', tintBlend: 'soft-light', tintAlpha: 0.24 },
  { id: 'fuji-pro', name: 'Fuji 400H', category: 'Filme', dot: '#6ee7b7', b: 107, c: 98, s: 106, sepia: 6, hue: 10, vig: 10, tint: '#99f6e4', tintBlend: 'soft-light', tintAlpha: 0.22 },
  { id: 'polaroid-600', name: 'Polaroid 600', category: 'Filme', dot: '#38bdf8', b: 105, c: 94, s: 90, sepia: 18, hue: 8, vig: 20, tint: '#bae6fd', tintBlend: 'soft-light', tintAlpha: 0.24 },
  { id: 'cinestill', name: 'CineStill 800T', category: 'Filme', dot: '#22d3ee', b: 96, c: 118, s: 116, sepia: 4, hue: -14, vig: 30, tint: '#0891b2', tintBlend: 'overlay', tintAlpha: 0.24 },
  { id: 'vintage', name: 'Vintage', category: 'Filme', dot: '#d97706', b: 104, c: 94, s: 82, sepia: 36, hue: -5, vig: 24, tint: '#f59e0b', tintBlend: 'soft-light', tintAlpha: 0.2 },
  { id: 'sepia-90s', name: 'Anos 90', category: 'Filme', dot: '#a16207', b: 102, c: 90, s: 78, sepia: 44, hue: -8, vig: 28, tint: '#fde68a', tintBlend: 'multiply', tintAlpha: 0.16 },
  { id: 'studio-clean', name: 'Studio Pro', category: 'Editorial', dot: '#f8fafc', b: 105, c: 112, s: 104, sepia: 0, hue: 0, vig: 6, tint: '#ffffff', tintBlend: 'soft-light', tintAlpha: 0.12 },
  { id: 'teal-orange', name: 'Teal & Orange', category: 'Editorial', dot: '#14b8a6', b: 100, c: 120, s: 128, sepia: 10, hue: -10, vig: 28, tint: '#0d9488', tintBlend: 'overlay', tintAlpha: 0.22 },
  { id: 'emerald-luxe', name: 'Esmeralda Luxe', category: 'Editorial', dot: '#10b981', b: 96, c: 118, s: 94, sepia: 8, hue: 14, vig: 30, tint: '#065f46', tintBlend: 'soft-light', tintAlpha: 0.3 },
  { id: 'cinema', name: 'Cinema', category: 'Editorial', dot: '#0ea5e9', b: 96, c: 122, s: 110, sepia: 8, hue: 6, vig: 35, tint: '#0c4a6e', tintBlend: 'overlay', tintAlpha: 0.22 },
  { id: 'moody', name: 'Moody Dark', category: 'Editorial', dot: '#334155', b: 86, c: 128, s: 76, sepia: 12, hue: -6, vig: 44, tint: '#0f172a', tintBlend: 'multiply', tintAlpha: 0.25 },
  { id: 'nordic', name: 'Nordic', category: 'Editorial', dot: '#93c5fd', b: 104, c: 108, s: 70, sepia: 0, hue: -12, vig: 16, tint: '#60a5fa', tintBlend: 'soft-light', tintAlpha: 0.22 },
  { id: 'velvet', name: 'Velvet Rose', category: 'Editorial', dot: '#be185d', b: 96, c: 114, s: 94, sepia: 10, hue: -16, vig: 28, tint: '#9d174d', tintBlend: 'soft-light', tintAlpha: 0.28 },
  { id: 'cyber', name: 'Cyber', category: 'Editorial', dot: '#ec4899', b: 98, c: 124, s: 148, sepia: 0, hue: 18, vig: 26, tint: '#a855f7', tintBlend: 'overlay', tintAlpha: 0.22 },
  { id: 'noir', name: 'Classic P&B', category: 'P&B', dot: '#27272a', b: 100, c: 132, s: 0, sepia: 0, hue: 0, vig: 32 },
  { id: 'ilford-hp5', name: 'Ilford HP5+', category: 'P&B', dot: '#52525b', b: 103, c: 124, s: 0, sepia: 4, hue: 0, vig: 24, tint: '#a1a1aa', tintBlend: 'soft-light', tintAlpha: 0.16 },
  { id: 'editorial-pb', name: 'Editorial P&B', category: 'P&B', dot: '#94a3b8', b: 108, c: 108, s: 0, sepia: 6, hue: 0, vig: 16, tint: '#e2e8f0', tintBlend: 'soft-light', tintAlpha: 0.14 },
];

// ==================== PRE-GENERATED 256×256 FILM GRAIN TILES (60FPS CACHE) ====================
const cachedGrainTiles: Partial<Record<GrainStyle, HTMLCanvasElement>> = {};

function getGrainTile(style: GrainStyle = 'mono'): HTMLCanvasElement {
  const existing = cachedGrainTiles[style];
  if (existing) return existing;

  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const g = tile.getContext('2d');
  if (g) {
    const imgData = g.createImageData(256, 256);
    const d = imgData.data;
    // Deterministic seeded PRNG so grain texture feels organic & consistent across reloads
    let seed = style === 'mono' ? 1337 : style === 'color' ? 7919 : 4201;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < d.length; i += 4) {
      if (style === 'color') {
        const base = 128 + (rand() - 0.5) * 180;
        d[i] = Math.max(0, Math.min(255, Math.round(base + (rand() - 0.5) * 95)));
        d[i + 1] = Math.max(0, Math.min(255, Math.round(base + (rand() - 0.5) * 75)));
        d[i + 2] = Math.max(0, Math.min(255, Math.round(base + (rand() - 0.5) * 95)));
        d[i + 3] = 255;
      } else if (style === 'soft') {
        // Gaussian-like centered fine film emulsion
        const n = (rand() + rand() + rand()) / 3;
        const v = Math.round(70 + n * 120);
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      } else {
        // Classic 35mm monochrome contrasty grain
        const n = (rand() + rand()) * 0.5;
        const v = Math.max(0, Math.min(255, Math.round(n * 255)));
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
    }
    g.putImageData(imgData, 0, 0);
  }
  cachedGrainTiles[style] = tile;
  return tile;
}

// ==================== PRE-GENERATED 512×512 ANALOG FILM DUST TILE (60FPS CACHE) ====================
let cachedDustTile: HTMLCanvasElement | null = null;
function getFilmDustTile(): HTMLCanvasElement {
  if (cachedDustTile) return cachedDustTile;
  const tile = document.createElement('canvas');
  tile.width = 512;
  tile.height = 512;
  const g = tile.getContext('2d');
  if (g) {
    let seed = 90210;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    g.clearRect(0, 0, 512, 512);
    // Subtle analog dust specks
    for (let i = 0; i < 68; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const r = 0.7 + rand() * 1.9;
      g.fillStyle = `rgba(255, 250, 240, ${(0.22 + rand() * 0.55).toFixed(2)})`;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    // Fine hair / micro-scratches
    g.strokeStyle = 'rgba(255, 248, 235, 0.36)';
    for (let i = 0; i < 9; i++) {
      const x = rand() * 512;
      const y = rand() * 512;
      const len = 10 + rand() * 28;
      const ang = rand() * Math.PI * 2;
      g.lineWidth = 0.7 + rand() * 0.7;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(
        x + Math.cos(ang + 0.5) * (len * 0.5),
        y + Math.sin(ang + 0.5) * (len * 0.5),
        x + Math.cos(ang) * len,
        y + Math.sin(ang) * len
      );
      g.stroke();
    }
  }
  cachedDustTile = tile;
  return tile;
}

// ==================== PRE-GENERATED 60FPS BACKGROUND PATTERN / TEXTURE CACHE ====================
const bgPatternCache = new Map<string, HTMLCanvasElement>();

function getBackgroundPatternTile(pattern: Exclude<BackgroundPattern, 'none'>, color: string): HTMLCanvasElement {
  const key = `${pattern}_${color}`;
  const existing = bgPatternCache.get(key);
  if (existing) return existing;

  const tile = document.createElement('canvas');
  const size = pattern === 'paper' ? 256 : 120;
  tile.width = size;
  tile.height = size;
  const g = tile.getContext('2d');

  if (g) {
    g.clearRect(0, 0, size, size);
    if (pattern === 'grid') {
      g.strokeStyle = color;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(0, 0.5);
      g.lineTo(size, 0.5);
      g.moveTo(0.5, 0);
      g.lineTo(0.5, size);
      g.stroke();
    } else if (pattern === 'dots') {
      g.fillStyle = color;
      g.beginPath();
      g.arc(size * 0.25, size * 0.25, 6, 0, Math.PI * 2);
      g.arc(size * 0.75, size * 0.75, 6, 0, Math.PI * 2);
      g.fill();
    } else if (pattern === 'stripes') {
      g.strokeStyle = color;
      g.lineWidth = 14;
      g.beginPath();
      g.moveTo(-size, size);
      g.lineTo(size, -size);
      g.moveTo(0, size * 2);
      g.lineTo(size * 2, 0);
      g.moveTo(0, size);
      g.lineTo(size, 0);
      g.stroke();
    } else if (pattern === 'checker') {
      g.fillStyle = color;
      const half = size / 2;
      g.fillRect(0, 0, half, half);
      g.fillRect(half, half, half, half);
    } else if (pattern === 'paper') {
      // Organic fine linen / cotton paper fibers
      let seed = 55109;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      g.fillStyle = color;
      for (let i = 0; i < 650; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const w = 1 + rand() * 3.5;
        const h = 0.8 + rand() * 1.4;
        g.globalAlpha = 0.14 + rand() * 0.35;
        g.fillRect(x, y, w, h);
      }
      g.strokeStyle = color;
      g.lineWidth = 0.8;
      for (let i = 0; i < 36; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const len = 8 + rand() * 22;
        const a = rand() * Math.PI * 2;
        g.globalAlpha = 0.16 + rand() * 0.22;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
        g.stroke();
      }
    } else if (pattern === 'mesh') {
      g.strokeStyle = color;
      g.lineWidth = 1.25;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(size, size);
      g.moveTo(size, 0);
      g.lineTo(0, size);
      g.stroke();
      g.fillStyle = color;
      g.beginPath();
      g.arc(size / 2, size / 2, 2.5, 0, Math.PI * 2);
      g.fill();
    } else if (pattern === 'noise-fine') {
      let seed = 82411;
      const rand = () => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      g.fillStyle = color;
      for (let i = 0; i < 420; i++) {
        const x = rand() * size;
        const y = rand() * size;
        g.globalAlpha = 0.12 + rand() * 0.28;
        g.fillRect(x, y, 1.5, 1.5);
      }
      g.globalAlpha = 1;
    }
  }

  if (bgPatternCache.size > 24) {
    bgPatternCache.clear();
  }
  bgPatternCache.set(key, tile);
  return tile;
}

function drawStoryBackground(ctx: CanvasRenderingContext2D, story: StoryDoc): void {
  const cw = ctx.canvas.width || CANVAS_W;
  const ch = ctx.canvas.height || CANVAS_H;
  const cfg = story.bgConfig;
  const c1 = cfg?.color1 || story.bg || '#0E1322';
  const c2 = cfg?.color2 || '#845EF7';
  const mode = cfg?.mode || 'solid';

  ctx.save();
  ctx.filter = 'none';
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  if (mode === 'gradient') {
    const rad = (((cfg?.angle ?? 135) - 90) * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const halfDiag = Math.hypot(cw, ch) / 2;
    const cx = cw / 2;
    const cy = ch / 2;
    const grad = ctx.createLinearGradient(
      cx - dx * halfDiag,
      cy - dy * halfDiag,
      cx + dx * halfDiag,
      cy + dy * halfDiag
    );
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);
  } else if (mode === 'radial') {
    const rad = ((cfg?.angle ?? 0) * Math.PI) / 180;
    const cx = cw / 2 + Math.cos(rad) * (cw * 0.2);
    const cy = ch * 0.36 + Math.sin(rad) * (ch * 0.14);
    const grad = ctx.createRadialGradient(cx, cy, 80, cw / 2, ch / 2, Math.max(cw, ch) * 0.85);
    grad.addColorStop(0, c2);
    grad.addColorStop(1, c1);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);
  } else {
    ctx.fillStyle = c1;
    ctx.fillRect(0, 0, cw, ch);
  }

  // Optional procedural pattern/texture overlay
  if (cfg && cfg.pattern && cfg.pattern !== 'none' && cfg.patternOpacity > 0) {
    const patColor = cfg.patternColor || '#FFFFFF';
    const tile = getBackgroundPatternTile(cfg.pattern, patColor);
    const pat = ctx.createPattern(tile, 'repeat');
    if (pat) {
      const sc = Math.max(0.4, Math.min(2.5, (cfg.patternScale || 100) / 100));
      if (typeof DOMMatrix !== 'undefined' && typeof pat.setTransform === 'function') {
        pat.setTransform(new DOMMatrix().scale(sc, sc));
      }
      ctx.globalAlpha = Math.max(0.02, Math.min(1, cfg.patternOpacity / 100));
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, cw, ch);
    }
  }
  ctx.restore();
}

// Reusable offscreen buffer for real 0-100% filter intensity compositing
let filterScratchA: HTMLCanvasElement | null = null;
let filterScratchB: HTMLCanvasElement | null = null;

function ensureScratchCanvases(w: number, h: number): [HTMLCanvasElement, HTMLCanvasElement] {
  const tw = Math.max(1, Math.min(2048, Math.ceil(w)));
  const th = Math.max(1, Math.min(2048, Math.ceil(h)));
  if (!filterScratchA) filterScratchA = document.createElement('canvas');
  if (!filterScratchB) filterScratchB = document.createElement('canvas');
  if (filterScratchA.width !== tw || filterScratchA.height !== th) {
    filterScratchA.width = tw;
    filterScratchA.height = th;
  }
  if (filterScratchB.width !== tw || filterScratchB.height !== th) {
    filterScratchB.width = tw;
    filterScratchB.height = th;
  }
  return [filterScratchA, filterScratchB];
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export interface GridCellRect {
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function getGridCellRects(preset: GridPreset, totalW: number, totalH: number, gap: number): GridCellRect[] {
  const halfW = (totalW - gap) / 2;
  const halfH = (totalH - gap) / 2;
  const x0 = -totalW / 2;
  const y0 = -totalH / 2;

  if (preset === '2-split-v') {
    return [
      { index: 0, x: x0, y: y0, w: totalW, h: halfH },
      { index: 1, x: x0, y: y0 + halfH + gap, w: totalW, h: halfH },
    ];
  }
  if (preset === '2-split-h') {
    return [
      { index: 0, x: x0, y: y0, w: halfW, h: totalH },
      { index: 1, x: x0 + halfW + gap, y: y0, w: halfW, h: totalH },
    ];
  }
  if (preset === '3-editorial') {
    const topH = (totalH - gap) * 0.56;
    const botH = totalH - gap - topH;
    return [
      { index: 0, x: x0, y: y0, w: totalW, h: topH },
      { index: 1, x: x0, y: y0 + topH + gap, w: halfW, h: botH },
      { index: 2, x: x0 + halfW + gap, y: y0 + topH + gap, w: halfW, h: botH },
    ];
  }
  // 4-quad
  return [
    { index: 0, x: x0, y: y0, w: halfW, h: halfH },
    { index: 1, x: x0 + halfW + gap, y: y0, w: halfW, h: halfH },
    { index: 2, x: x0, y: y0 + halfH + gap, w: halfW, h: halfH },
    { index: 3, x: x0 + halfW + gap, y: y0 + halfH + gap, w: halfW, h: halfH },
  ];
}

function applyShadowPreset(ctx: CanvasRenderingContext2D, layer: StudioLayer): void {
  const preset: ShadowPreset = layer.shadowPreset || 'none';
  if (preset === 'none' && (!layer.shadowBlur || layer.shadowBlur <= 0)) return;

  if (preset === 'soft') {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = Math.max(18, layer.shadowBlur);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 10;
  } else if (preset === 'strong') {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = Math.max(24, layer.shadowBlur);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 14;
  } else if (preset === 'float') {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = Math.max(46, layer.shadowBlur);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 28;
  } else if (preset === 'neon') {
    ctx.shadowColor = layer.shadowColor || '#845EF7';
    ctx.shadowBlur = Math.max(36, layer.shadowBlur);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  } else if (preset === 'hard') {
    ctx.shadowColor = layer.shadowColor || 'rgba(15, 23, 42, 0.92)';
    ctx.shadowBlur = 0;
    const dist = Math.max(8, Math.round((layer.shadowBlur || 20) * 0.48));
    ctx.shadowOffsetX = dist;
    ctx.shadowOffsetY = dist;
  } else if (preset === 'bottom') {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = Math.max(16, Math.round((layer.shadowBlur || 20) * 0.9));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.max(16, Math.round((layer.shadowBlur || 24) * 0.85));
  } else if (preset === 'warm') {
    ctx.shadowColor = 'rgba(74, 36, 18, 0.52)';
    ctx.shadowBlur = Math.max(28, layer.shadowBlur);
    ctx.shadowOffsetX = 6;
    ctx.shadowOffsetY = 16;
  } else if (preset === 'glow') {
    ctx.shadowColor = layer.shadowColor || 'rgba(255, 255, 255, 0.72)';
    ctx.shadowBlur = Math.max(32, layer.shadowBlur * 1.2);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  } else if (preset === 'dir-right') {
    ctx.shadowColor = layer.shadowColor || 'rgba(0, 0, 0, 0.62)';
    const dist = Math.max(10, Math.round((layer.shadowBlur || 24) * 0.65));
    ctx.shadowBlur = Math.max(14, layer.shadowBlur || 22);
    ctx.shadowOffsetX = dist;
    ctx.shadowOffsetY = Math.round(dist * 0.65);
  } else if (preset === 'dir-left') {
    ctx.shadowColor = layer.shadowColor || 'rgba(0, 0, 0, 0.62)';
    const dist = Math.max(10, Math.round((layer.shadowBlur || 24) * 0.65));
    ctx.shadowBlur = Math.max(14, layer.shadowBlur || 22);
    ctx.shadowOffsetX = -dist;
    ctx.shadowOffsetY = Math.round(dist * 0.65);
  } else if (preset === 'dir-top') {
    ctx.shadowColor = layer.shadowColor || 'rgba(0, 0, 0, 0.56)';
    const dist = Math.max(8, Math.round((layer.shadowBlur || 22) * 0.55));
    ctx.shadowBlur = Math.max(16, layer.shadowBlur || 22);
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = -dist;
  } else if (preset === 'rim-light') {
    ctx.shadowColor = layer.shadowColor || 'rgba(255, 255, 255, 0.55)';
    ctx.shadowBlur = Math.max(14, Math.round((layer.shadowBlur || 18) * 0.85));
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  } else if (layer.shadowBlur > 0) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = layer.shadowBlur * 1.4;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(layer.shadowBlur * 0.35);
  }
}

// Composite an image with real 0-100% preset intensity + fine adjustments + per-photo Color Grading & Duotone
function drawFilteredImageIntoRect(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  story: StoryDoc,
  bypassFilters = false,
  photoGrading?: PhotoGradingConfig
): void {
  if (bypassFilters) {
    ctx.drawImage(img, dx, dy, dw, dh);
    return;
  }

  const f = story.filter;
  const tintShift = f.tintShift ?? 0;
  const fade = f.fade ?? 0;
  const clarity = f.clarity ?? 0;
  const splitTone = f.splitTone ?? 0;
  const hasStoryDuotone = Boolean(f.duotoneEnabled && (f.duotoneIntensity ?? 85) > 0);
  const hasPhotoGrade = hasActivePhotoGrading(photoGrading);

  const preset = FILTER_PRESETS.find((p) => p.id === f.preset) || FILTER_PRESETS[0];
  const hasPreset = preset.id !== 'original' && f.intensity > 0;
  const hasFine =
    f.brightness !== 100 ||
    f.contrast !== 100 ||
    f.saturation !== 100 ||
    f.temperature !== 0 ||
    tintShift !== 0 ||
    fade > 0 ||
    clarity > 0 ||
    splitTone !== 0 ||
    hasStoryDuotone;

  if (!hasPreset && !hasFine && !hasPhotoGrade) {
    ctx.drawImage(img, dx, dy, dw, dh);
    return;
  }

  const [bufBase, bufFiltered] = ensureScratchCanvases(dw, dh);
  const bCtx = bufBase.getContext('2d');
  const fCtx = bufFiltered.getContext('2d');
  if (!bCtx || !fCtx) {
    ctx.drawImage(img, dx, dy, dw, dh);
    return;
  }

  const bw = bufBase.width;
  const bh = bufBase.height;

  // Combine story fine adjustments with individual photo grading
  const pg = photoGrading || {};
  const photoFilm = PHOTO_FILM_PRESETS.find((p) => p.id === (pg.filmPreset || 'none')) || PHOTO_FILM_PRESETS[0];
  const hasPhotoFilm = photoFilm.id !== 'none';

  const photoB = pg.brightness ?? 100;
  const photoC = pg.contrast ?? 100;
  const photoS = pg.saturation ?? 100;
  const photoBlur = Math.max(0, Math.min(28, pg.blur ?? 0));

  const combinedBrightness = Math.round((f.brightness * photoB * photoFilm.b) / 10000);
  const combinedContrast = Math.round(((f.contrast + clarity * 0.28) * photoC * photoFilm.c) / 10000);
  const combinedSat = Math.round(((f.saturation + clarity * 0.1) * photoS * photoFilm.s) / 10000);

  const filterTokens: string[] = [
    `brightness(${combinedBrightness}%)`,
    `contrast(${combinedContrast}%)`,
    `saturate(${combinedSat}%)`,
  ];
  if (hasPhotoFilm && photoFilm.sepia > 0) filterTokens.push(`sepia(${photoFilm.sepia}%)`);
  if (hasPhotoFilm && photoFilm.hue !== 0) filterTokens.push(`hue-rotate(${photoFilm.hue}deg)`);
  if (photoBlur > 0) filterTokens.push(`blur(${(photoBlur * (bw / Math.max(360, dw))).toFixed(1)}px)`);

  // 1. Base image with combined fine & per-photo grading
  bCtx.save();
  bCtx.clearRect(0, 0, bw, bh);
  bCtx.filter = filterTokens.join(' ');
  bCtx.drawImage(img, 0, 0, bw, bh);
  bCtx.filter = 'none';

  // Per-photo film color cast
  if (hasPhotoFilm && photoFilm.tint && photoFilm.tintAlpha) {
    bCtx.globalCompositeOperation = photoFilm.tintBlend || 'soft-light';
    bCtx.globalAlpha = photoFilm.tintAlpha;
    bCtx.fillStyle = photoFilm.tint;
    bCtx.fillRect(0, 0, bw, bh);
  }

  // Combined Temperature shift (story + per-photo)
  const totalTemp = Math.max(-100, Math.min(100, f.temperature + (pg.temperature ?? 0)));
  if (totalTemp !== 0) {
    bCtx.globalCompositeOperation = 'soft-light';
    bCtx.globalAlpha = Math.min(0.7, Math.abs(totalTemp) / 105);
    bCtx.fillStyle = totalTemp > 0 ? '#ff9f43' : '#38bdf8';
    bCtx.fillRect(0, 0, bw, bh);
  }

  // Tint shift (Green <-> Magenta balance)
  if (tintShift !== 0) {
    bCtx.globalCompositeOperation = 'soft-light';
    bCtx.globalAlpha = Math.min(0.55, Math.abs(tintShift) / 125);
    bCtx.fillStyle = tintShift > 0 ? '#e879f9' : '#34d399';
    bCtx.fillRect(0, 0, bw, bh);
  }

  // Split-Tone grading
  if (splitTone !== 0) {
    bCtx.globalCompositeOperation = 'overlay';
    bCtx.globalAlpha = Math.min(0.42, Math.abs(splitTone) / 160);
    const sg = bCtx.createLinearGradient(0, 0, 0, bh);
    if (splitTone > 0) {
      sg.addColorStop(0, '#fbbf24');
      sg.addColorStop(1, '#f43f5e');
    } else {
      sg.addColorStop(0, '#38bdf8');
      sg.addColorStop(1, '#6366f1');
    }
    bCtx.fillStyle = sg;
    bCtx.fillRect(0, 0, bw, bh);
  }

  bCtx.restore();

  // 2. Story Preset layer blended with REAL globalAlpha (0%..100%)
  if (hasPreset) {
    fCtx.save();
    fCtx.clearRect(0, 0, bw, bh);
    fCtx.filter = `brightness(${preset.b}%) contrast(${preset.c}%) saturate(${preset.s}%) sepia(${preset.sepia}%) hue-rotate(${preset.hue}deg)`;
    fCtx.drawImage(bufBase, 0, 0, bw, bh);
    fCtx.filter = 'none';
    if (preset.tint && preset.tintAlpha) {
      fCtx.globalCompositeOperation = preset.tintBlend || 'soft-light';
      fCtx.globalAlpha = preset.tintAlpha;
      fCtx.fillStyle = preset.tint;
      fCtx.fillRect(0, 0, bw, bh);
    }
    fCtx.restore();

    bCtx.save();
    bCtx.globalAlpha = Math.max(0, Math.min(1, f.intensity / 100));
    bCtx.drawImage(bufFiltered, 0, 0, bw, bh);
    bCtx.restore();
  }

  // 2b. Per-photo independent Filter Preset (only affects this ImageLayer, not story.filter or other layers)
  const layerPreset = pg.filterPreset
    ? FILTER_PRESETS.find((p) => p.id === pg.filterPreset)
    : undefined;
  const layerPresetIntensity = pg.filterIntensity ?? 100;
  if (layerPreset && layerPreset.id !== 'original' && layerPresetIntensity > 0) {
    fCtx.save();
    fCtx.clearRect(0, 0, bw, bh);
    fCtx.filter = `brightness(${layerPreset.b}%) contrast(${layerPreset.c}%) saturate(${layerPreset.s}%) sepia(${layerPreset.sepia}%) hue-rotate(${layerPreset.hue}deg)`;
    fCtx.drawImage(bufBase, 0, 0, bw, bh);
    fCtx.filter = 'none';
    if (layerPreset.tint && layerPreset.tintAlpha) {
      fCtx.globalCompositeOperation = layerPreset.tintBlend || 'soft-light';
      fCtx.globalAlpha = layerPreset.tintAlpha;
      fCtx.fillStyle = layerPreset.tint;
      fCtx.fillRect(0, 0, bw, bh);
    }
    fCtx.restore();

    bCtx.save();
    bCtx.globalAlpha = Math.max(0, Math.min(1, layerPresetIntensity / 100));
    bCtx.drawImage(bufFiltered, 0, 0, bw, bh);
    bCtx.restore();
  }

  // 3. Matte Fade (lifted blacks film look: story + per-photo + film preset)
  const totalFade = Math.min(100, fade + (pg.fade ?? 0) + (hasPhotoFilm ? photoFilm.fade : 0));
  if (totalFade > 0) {
    bCtx.save();
    bCtx.globalCompositeOperation = 'lighten';
    const lift = Math.round((totalFade / 100) * 62);
    bCtx.fillStyle = `rgb(${lift + 6}, ${lift + 4}, ${lift + 10})`;
    bCtx.fillRect(0, 0, bw, bh);
    bCtx.restore();
  }

  // 4. Artistic Duotone (per-photo takes priority; otherwise global story Duotone)
  if (pg.duotoneEnabled && (pg.duotoneIntensity ?? 85) > 0) {
    applyDuotoneToContext(
      bCtx,
      bw,
      bh,
      pg.duotoneDark || '#1E1B4B',
      pg.duotoneLight || '#FB7185',
      pg.duotoneIntensity ?? 85
    );
  } else if (hasStoryDuotone) {
    applyDuotoneToContext(
      bCtx,
      bw,
      bh,
      f.duotoneDark || '#1E1B4B',
      f.duotoneLight || '#FB7185',
      f.duotoneIntensity ?? 85
    );
  }

  // 5. Per-photo localized vignette
  if ((pg.vignette ?? 0) > 0) {
    bCtx.save();
    const pv = Math.min(100, pg.vignette ?? 0);
    const vg = bCtx.createRadialGradient(bw / 2, bh / 2, Math.min(bw, bh) * 0.25, bw / 2, bh / 2, Math.max(bw, bh) * 0.7);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(0,0,0,${(pv / 100) * 0.78})`);
    bCtx.fillStyle = vg;
    bCtx.fillRect(0, 0, bw, bh);
    bCtx.restore();
  }

  ctx.drawImage(bufBase, dx, dy, dw, dh);
}

function traceImageShapePath(ctx: CanvasRenderingContext2D, layer: ImageLayer): void {
  const w = layer.w;
  const h = layer.h;
  if (layer.shape === 'circle') {
    ctx.beginPath();
    ctx.arc(0, 0, Math.min(w, h) / 2, 0, Math.PI * 2);
  } else if (layer.shape === 'arch') {
    const r = w / 2;
    ctx.beginPath();
    ctx.moveTo(-w / 2, h / 2);
    ctx.lineTo(-w / 2, -h / 2 + r);
    ctx.arc(0, -h / 2 + r, r, Math.PI, 0);
    ctx.lineTo(w / 2, h / 2);
    ctx.closePath();
  } else if (layer.shape === 'star') {
    const rOut = Math.min(w, h) / 2;
    const rIn = rOut * 0.45;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? rOut : rIn;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
  } else if (layer.shape === 'heart') {
    const s = Math.min(w, h) / 2;
    ctx.beginPath();
    ctx.moveTo(0, s * 0.88);
    ctx.bezierCurveTo(-s * 1.28, s * 0.1, -s * 0.92, -s * 0.96, 0, -s * 0.34);
    ctx.bezierCurveTo(s * 0.92, -s * 0.96, s * 1.28, s * 0.1, 0, s * 0.88);
    ctx.closePath();
  } else if (layer.shape === 'torn') {
    ctx.beginPath();
    const steps = 18;
    ctx.moveTo(-w / 2, -h / 2);
    for (let i = 0; i <= steps; i++) {
      const jitter = ((i * 7) % 3) * 7;
      ctx.lineTo(-w / 2 + (w / steps) * i, -h / 2 + jitter);
    }
    ctx.lineTo(w / 2, h / 2);
    for (let i = steps; i >= 0; i--) {
      const jitter = ((i * 5) % 3) * 8;
      ctx.lineTo(-w / 2 + (w / steps) * i, h / 2 - jitter);
    }
    ctx.closePath();
  } else if (layer.shape === 'wave') {
    ctx.beginPath();
    const waveAmp = 26;
    ctx.moveTo(-w / 2, -h / 2 + waveAmp);
    for (let x = -w / 2; x <= w / 2; x += 20) {
      const t = (x + w / 2) / w;
      ctx.lineTo(x, -h / 2 + waveAmp + Math.sin(t * Math.PI * 4) * waveAmp);
    }
    ctx.lineTo(w / 2, h / 2 - waveAmp);
    for (let x = w / 2; x >= -w / 2; x -= 20) {
      const t = (x + w / 2) / w;
      ctx.lineTo(x, h / 2 - waveAmp + Math.sin(t * Math.PI * 4) * waveAmp);
    }
    ctx.closePath();
  } else if (layer.shape === 'blob') {
    // Fluid asymmetric editorial organic blob
    const rx = w / 2;
    const ry = h / 2;
    ctx.beginPath();
    ctx.moveTo(0, -ry * 0.94);
    ctx.bezierCurveTo(rx * 0.68, -ry * 1.04, rx * 1.06, -ry * 0.48, rx * 0.92, ry * 0.08);
    ctx.bezierCurveTo(rx * 0.8, ry * 0.62, rx * 0.56, ry * 1.02, -rx * 0.06, ry * 0.95);
    ctx.bezierCurveTo(-rx * 0.68, ry * 0.88, -rx * 1.05, ry * 0.44, -rx * 0.94, -ry * 0.14);
    ctx.bezierCurveTo(-rx * 0.84, -ry * 0.68, -rx * 0.54, -ry * 0.86, 0, -ry * 0.94);
    ctx.closePath();
  } else if (layer.shape === 'organic-leaf') {
    // Editorial diagonal leaf / petal curve
    const rx = w / 2;
    const ry = h / 2;
    const rBig = Math.min(rx, ry) * 0.96;
    const rSmall = Math.min(rx, ry) * 0.18;
    ctx.beginPath();
    ctx.moveTo(-rx + rSmall, -ry);
    ctx.lineTo(rx - rBig, -ry);
    ctx.quadraticCurveTo(rx, -ry, rx, -ry + rBig);
    ctx.lineTo(rx, ry - rSmall);
    ctx.quadraticCurveTo(rx, ry, rx - rSmall, ry);
    ctx.lineTo(-rx + rBig, ry);
    ctx.quadraticCurveTo(-rx, ry, -rx, ry - rBig);
    ctx.lineTo(-rx, -ry + rSmall);
    ctx.quadraticCurveTo(-rx, -ry, -rx + rSmall, -ry);
    ctx.closePath();
  } else if (layer.shape === 'scallop') {
    // 12-petal scalloped editorial seal
    const petals = 12;
    const rBase = Math.min(w, h) * 0.42;
    const rBump = Math.min(w, h) * 0.075;
    ctx.beginPath();
    const steps = 144;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const r = rBase + Math.abs(Math.sin((a * petals) / 2)) * rBump;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (layer.shape === 'phone-frame') {
    // Inner rounded smartphone screen clip
    const bezel = Math.max(14, Math.round(Math.min(w, h) * 0.036));
    const innerR = Math.max(24, Math.round(Math.min(w, h) * 0.095));
    roundRectPath(ctx, -w / 2 + bezel, -h / 2 + bezel, w - bezel * 2, h - bezel * 2, innerR);
  } else if (layer.radius > 0 && layer.shape !== 'polaroid') {
    roundRectPath(ctx, -w / 2, -h / 2, w, h, layer.radius);
  } else {
    ctx.beginPath();
    ctx.rect(-w / 2, -h / 2, w, h);
  }
}

function drawImageLayer(
  ctx: CanvasRenderingContext2D,
  layer: ImageLayer,
  story: StoryDoc,
  bypassFilters = false,
  animTimeSec?: number | null,
  storyDurationSec = 5
): void {
  const img = assetStore.getImage(layer.assetId);
  const w = layer.w;
  const h = layer.h;
  const borderW = Math.max(0, layer.borderWidth || 0);
  const borderColor = layer.borderColor || '#FFFFFF';

  ctx.save();
  if (layer.shape === 'polaroid') {
    ctx.fillStyle = '#FFFFFF';
    roundRectPath(ctx, -w / 2 - 24, -h / 2 - 24, w + 48, h + 132, 10);
    ctx.fill();
    if (borderW > 0) {
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = borderW;
      ctx.stroke();
    }
    ctx.fillStyle = '#334155';
    ctx.font = '700 40px "Caveat", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(layer.caption || layer.name || 'Momento especial', 0, h / 2 + 56, w);
  } else if (layer.shape === 'phone-frame') {
    // Outer smartphone titanium chassis & side buttons
    const outerR = Math.max(34, Math.round(Math.min(w, h) * 0.125));
    ctx.save();
    // Side hardware buttons
    ctx.fillStyle = '#334155';
    roundRectPath(ctx, -w / 2 - 6, -h * 0.24, 6, h * 0.08, 3);
    ctx.fill();
    roundRectPath(ctx, -w / 2 - 6, -h * 0.12, 6, h * 0.11, 3);
    ctx.fill();
    roundRectPath(ctx, w / 2, -h * 0.16, 6, h * 0.13, 3);
    ctx.fill();

    // Metallic bezel gradient
    const chassisGrad = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    chassisGrad.addColorStop(0, '#334155');
    chassisGrad.addColorStop(0.5, '#0F172A');
    chassisGrad.addColorStop(1, '#1E293B');
    ctx.fillStyle = chassisGrad;
    roundRectPath(ctx, -w / 2, -h / 2, w, h, outerR);
    ctx.fill();

    // Subtle metallic rim highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  traceImageShapePath(ctx, layer);
  ctx.clip();

  if (img && img.complete && img.naturalWidth > 0) {
    let kbZoomMult = 1;
    let kbOffsetX = 0;
    let kbOffsetY = 0;

    // Smooth Ken Burns animated camera motion during playback & video export
    if (layer.kenBurns && layer.kenBurns !== 'none' && animTimeSec != null) {
      const p = Math.max(0, Math.min(1, animTimeSec / Math.max(2, storyDurationSec)));
      const smooth = 0.5 - 0.5 * Math.cos(p * Math.PI);
      if (layer.kenBurns === 'zoom-in') {
        kbZoomMult = 1 + smooth * 0.18;
      } else if (layer.kenBurns === 'zoom-out') {
        kbZoomMult = 1.18 - smooth * 0.18;
      } else if (layer.kenBurns === 'pan-left') {
        kbZoomMult = 1.16;
        kbOffsetX = 0.65 - smooth * 1.3;
      } else if (layer.kenBurns === 'pan-right') {
        kbZoomMult = 1.16;
        kbOffsetX = -0.65 + smooth * 1.3;
      } else if (layer.kenBurns === 'zoom-pan') {
        kbZoomMult = 1.04 + smooth * 0.16;
        kbOffsetX = -0.35 + smooth * 0.7;
        kbOffsetY = 0.25 - smooth * 0.5;
      }
    }

    const fitMode = sanitizeFitMode(layer.fitMode);
    const rect = computePhotoDrawRect(
      w,
      h,
      img.naturalWidth,
      img.naturalHeight,
      layer.cropZoom,
      layer.cropX,
      layer.cropY,
      {
        fitMode,
        flipX: Boolean(layer.flipX),
        flipY: Boolean(layer.flipY),
        extraZoomMultiplier: kbZoomMult,
        extraOffsetX: kbOffsetX,
        extraOffsetY: kbOffsetY,
      }
    );

    if (fitMode === 'contain' && rect.hasFreeSpace) {
      const lbMode = sanitizeLetterboxMode(layer.letterboxMode);
      if (lbMode === 'solid') {
        ctx.fillStyle = sanitizeLetterboxColor(layer.letterboxColor);
        ctx.fillRect(-w / 2, -h / 2, w, h);
      } else {
        const bgRect = computeCoverDrawRect(w, h, img.naturalWidth, img.naturalHeight, 1, 0, 0, {
          flipX: Boolean(layer.flipX),
          flipY: Boolean(layer.flipY),
          extraZoomMultiplier: 1.12,
        });
        ctx.save();
        if (layer.flipX || layer.flipY) {
          ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
        }
        ctx.filter = 'blur(26px) brightness(0.72)';
        ctx.drawImage(img, bgRect.drawX, bgRect.drawY, bgRect.drawW, bgRect.drawH);
        ctx.filter = 'none';
        ctx.restore();
        ctx.fillStyle = 'rgba(9, 13, 24, 0.22)';
        ctx.fillRect(-w / 2, -h / 2, w, h);
      }
    }

    ctx.save();
    if (layer.flipX || layer.flipY) {
      ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
    }
    drawFilteredImageIntoRect(
      ctx,
      img,
      rect.drawX,
      rect.drawY,
      rect.drawW,
      rect.drawH,
      story,
      bypassFilters,
      layer.grading
    );
    ctx.restore();
  } else {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(-w / 2, -h / 2, w, h);
  }

  // Phone-frame inner screen UI overlays (Dynamic Island + Home Indicator + Glass Glint)
  if (layer.shape === 'phone-frame') {
    const bezel = Math.max(14, Math.round(Math.min(w, h) * 0.036));
    const islandW = Math.max(76, Math.round(w * 0.28));
    const islandH = Math.max(22, Math.round(h * 0.026));
    const islandY = -h / 2 + bezel + Math.max(14, Math.round(h * 0.018));

    // Subtle glass sheen diagonal
    const sheen = ctx.createLinearGradient(-w / 2, -h / 2, w * 0.35, h * 0.2);
    sheen.addColorStop(0, 'rgba(255,255,255,0.12)');
    sheen.addColorStop(0.45, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(-w / 2, -h / 2, w, h);

    // Dynamic Island pill
    ctx.fillStyle = '#05070E';
    roundRectPath(ctx, -islandW / 2, islandY, islandW, islandH, islandH / 2);
    ctx.fill();
    // Front camera glint
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.arc(islandW * 0.28, islandY + islandH / 2, islandH * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // Bottom home indicator
    const barW = Math.max(86, Math.round(w * 0.34));
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    roundRectPath(ctx, -barW / 2, h / 2 - bezel - 18, barW, 6, 3);
    ctx.fill();
  }

  ctx.restore();

  if (borderW > 0 && layer.shape !== 'polaroid' && layer.shape !== 'phone-frame') {
    ctx.save();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    traceImageShapePath(ctx, layer);
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = borderW;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawBeforeAfterLayer(
  ctx: CanvasRenderingContext2D,
  layer: BeforeAfterLayer,
  story: StoryDoc,
  bypassFilters = false,
  animTimeSec?: number | null,
  storyDurationSec = 5
): void {
  const w = layer.w;
  const h = layer.h;
  const radius = Math.max(0, layer.radius ?? 28);
  const dividerColor = layer.dividerColor || '#FFFFFF';
  const orientation = layer.orientation || 'vertical';

  let split = Math.max(10, Math.min(90, layer.splitPercent ?? 50));
  if (layer.animateSweep && animTimeSec != null) {
    const p = Math.max(0, Math.min(1, animTimeSec / Math.max(2.5, storyDurationSec)));
    // Smooth editorial reveal sweep: 20% -> 82% -> layer.splitPercent
    split = 50 + Math.sin(p * Math.PI * 2 - Math.PI / 2) * 32;
  }

  const beforeImg = layer.beforeAssetId ? assetStore.getImage(layer.beforeAssetId) : null;
  const afterImg = layer.afterAssetId ? assetStore.getImage(layer.afterAssetId) : null;

  const drawCover = (
    img: HTMLImageElement | null,
    cropZoom: number | undefined,
    cropX: number | undefined,
    cropY: number | undefined,
    fitModeRaw: BeforeAfterLayer['beforeFitMode'],
    letterboxModeRaw: BeforeAfterLayer['beforeLetterboxMode'],
    letterboxColorRaw: BeforeAfterLayer['beforeLetterboxColor'],
    photoGrading: BeforeAfterLayer['beforeGrading'],
    fallbackBg: string,
    fallbackText: string
  ) => {
    if (img && img.complete && img.naturalWidth > 0) {
      const fitMode = sanitizeFitMode(fitModeRaw);
      const rect = computePhotoDrawRect(w, h, img.naturalWidth, img.naturalHeight, cropZoom, cropX, cropY, {
        fitMode,
      });
      if (fitMode === 'contain' && rect.hasFreeSpace) {
        if (sanitizeLetterboxMode(letterboxModeRaw) === 'solid') {
          ctx.fillStyle = sanitizeLetterboxColor(letterboxColorRaw);
          ctx.fillRect(-w / 2, -h / 2, w, h);
        } else {
          const bgRect = computeCoverDrawRect(w, h, img.naturalWidth, img.naturalHeight, 1, 0, 0, {
            extraZoomMultiplier: 1.12,
          });
          ctx.save();
          ctx.filter = 'blur(26px) brightness(0.72)';
          ctx.drawImage(img, bgRect.drawX, bgRect.drawY, bgRect.drawW, bgRect.drawH);
          ctx.filter = 'none';
          ctx.restore();
          ctx.fillStyle = 'rgba(9, 13, 24, 0.22)';
          ctx.fillRect(-w / 2, -h / 2, w, h);
        }
      }
      drawFilteredImageIntoRect(
        ctx,
        img,
        rect.drawX,
        rect.drawY,
        rect.drawW,
        rect.drawH,
        story,
        bypassFilters,
        photoGrading
      );
    } else {
      ctx.fillStyle = fallbackBg;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.font = '700 30px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(fallbackText, 0, 0);
    }
  };

  ctx.save();
  roundRectPath(ctx, -w / 2, -h / 2, w, h, radius);
  ctx.clip();

  // Base full frame = AFTER photo
  drawCover(
    afterImg,
    layer.afterCropZoom,
    layer.afterCropX,
    layer.afterCropY,
    layer.afterFitMode,
    layer.afterLetterboxMode,
    layer.afterLetterboxColor,
    layer.afterGrading,
    '#1E293B',
    'FOTO DEPOIS'
  );

  // Clipped half = BEFORE photo
  ctx.save();
  ctx.beginPath();
  if (orientation === 'vertical') {
    const splitX = -w / 2 + (w * split) / 100;
    ctx.rect(-w / 2, -h / 2, splitX - -w / 2, h);
  } else {
    const splitY = -h / 2 + (h * split) / 100;
    ctx.rect(-w / 2, -h / 2, w, splitY - -h / 2);
  }
  ctx.clip();
  drawCover(
    beforeImg,
    layer.beforeCropZoom,
    layer.beforeCropX,
    layer.beforeCropY,
    layer.beforeFitMode,
    layer.beforeLetterboxMode,
    layer.beforeLetterboxColor,
    layer.beforeGrading,
    '#0F172A',
    'FOTO ANTES'
  );
  ctx.restore();

  // Divider line + circular handle knob
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.45)';
  ctx.shadowBlur = 16;
  ctx.strokeStyle = dividerColor;
  ctx.lineWidth = 6;

  if (orientation === 'vertical') {
    const splitX = -w / 2 + (w * split) / 100;
    ctx.beginPath();
    ctx.moveTo(splitX, -h / 2);
    ctx.lineTo(splitX, h / 2);
    ctx.stroke();

    ctx.fillStyle = dividerColor;
    ctx.beginPath();
    ctx.arc(splitX, 0, 32, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 28px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('‹ ›', splitX, 1);
  } else {
    const splitY = -h / 2 + (h * split) / 100;
    ctx.beginPath();
    ctx.moveTo(-w / 2, splitY);
    ctx.lineTo(w / 2, splitY);
    ctx.stroke();

    ctx.fillStyle = dividerColor;
    ctx.beginPath();
    ctx.arc(0, splitY, 32, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowColor = 'transparent';
    ctx.fillStyle = '#0F172A';
    ctx.font = '900 26px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('↕', 0, splitY + 1);
  }
  ctx.restore();

  // Corner Pill Labels ("ANTES" / "DEPOIS")
  const drawPill = (label: string, px: number, py: number, alignRight: boolean) => {
    const text = (label || '').trim().toUpperCase();
    if (!text) return;
    ctx.save();
    ctx.font = '800 22px "Montserrat", sans-serif';
    const tw = ctx.measureText(text).width;
    const pw = tw + 34;
    const ph = 42;
    const rx = alignRight ? px - pw : px;
    ctx.fillStyle = 'rgba(7, 10, 19, 0.72)';
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, rx, py, pw, ph, 999);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, rx + pw / 2, py + ph / 2 + 1);
    ctx.restore();
  };

  if (orientation === 'vertical') {
    drawPill(layer.beforeLabel || 'ANTES', -w / 2 + 24, -h / 2 + 24, false);
    drawPill(layer.afterLabel || 'DEPOIS', w / 2 - 24, -h / 2 + 24, true);
  } else {
    drawPill(layer.beforeLabel || 'ANTES', -w / 2 + 24, -h / 2 + 24, false);
    drawPill(layer.afterLabel || 'DEPOIS', -w / 2 + 24, h / 2 - 66, false);
  }

  ctx.restore();

  // Outer sleek rim border
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, -w / 2, -h / 2, w, h, radius);
  ctx.stroke();
  ctx.restore();
}

function drawGridLayer(
  ctx: CanvasRenderingContext2D,
  layer: GridLayer,
  story: StoryDoc,
  activeGridCellIdx: number | null,
  isSelected: boolean,
  isExport: boolean,
  bypassFilters = false
): void {
  const rects = getGridCellRects(layer.gridPreset, layer.w, layer.h, layer.gap);

  rects.forEach((rect) => {
    const cell = layer.cells[rect.index];
    ctx.save();
    roundRectPath(ctx, rect.x, rect.y, rect.w, rect.h, layer.radius);
    ctx.clip();

    const img = cell ? assetStore.getImage(cell.assetId) : null;
    if (img && img.complete && img.naturalWidth > 0) {
      const fitMode = sanitizeFitMode(cell?.fitMode);
      const cover = computePhotoDrawRect(
        rect.w,
        rect.h,
        img.naturalWidth,
        img.naturalHeight,
        cell?.zoom,
        cell?.offsetX,
        cell?.offsetY,
        { fitMode }
      );
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      if (fitMode === 'contain' && cover.hasFreeSpace) {
        if (sanitizeLetterboxMode(cell?.letterboxMode) === 'solid') {
          ctx.fillStyle = sanitizeLetterboxColor(cell?.letterboxColor);
          ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        } else {
          const bgRect = computeCoverDrawRect(rect.w, rect.h, img.naturalWidth, img.naturalHeight, 1, 0, 0, {
            extraZoomMultiplier: 1.12,
          });
          ctx.save();
          ctx.filter = 'blur(22px) brightness(0.72)';
          ctx.drawImage(img, cx + bgRect.drawX, cy + bgRect.drawY, bgRect.drawW, bgRect.drawH);
          ctx.filter = 'none';
          ctx.restore();
          ctx.fillStyle = 'rgba(9, 13, 24, 0.22)';
          ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        }
      }
      drawFilteredImageIntoRect(
        ctx,
        img,
        cx + cover.drawX,
        cy + cover.drawY,
        cover.drawW,
        cover.drawH,
        story,
        bypassFilters
      );
    } else {
      ctx.fillStyle = '#1A233D';
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Foto ${rect.index + 1}`, rect.x + rect.w / 2, rect.y + rect.h / 2);
    }
    ctx.restore();

    if (!isExport && isSelected && activeGridCellIdx === rect.index) {
      ctx.save();
      ctx.strokeStyle = '#FF6B8B';
      ctx.lineWidth = 6;
      roundRectPath(ctx, rect.x + 3, rect.y + 3, rect.w - 6, rect.h - 6, Math.max(0, layer.radius - 2));
      ctx.stroke();
      ctx.restore();
    }
  });
}

function drawWidgetLayer(ctx: CanvasRenderingContext2D, layer: WidgetLayer, brand: BrandKit): void {
  const w = layer.w;
  const h = layer.h;
  const theme = layer.theme || 'glass';

  let bg = 'rgba(255,255,255,0.16)';
  let border = 'rgba(255,255,255,0.28)';
  let txt = '#FFFFFF';
  let muted = 'rgba(255,255,255,0.74)';
  let slotBg = 'rgba(255,255,255,0.14)';
  let accent = layer.color || brand.colors[0] || '#845EF7';

  if (theme === 'light') {
    bg = 'rgba(255,255,255,0.95)';
    border = 'rgba(15,23,42,0.1)';
    txt = '#0F172A';
    muted = '#475569';
    slotBg = '#E2E8F0';
  } else if (theme === 'dark') {
    bg = 'rgba(13,19,35,0.94)';
    border = 'rgba(255,255,255,0.14)';
    txt = '#F8FAFC';
    muted = '#94A3B8';
    slotBg = 'rgba(255,255,255,0.08)';
  } else if (theme === 'brand') {
    bg = brand.colors[0] || '#845EF7';
    border = 'rgba(255,255,255,0.3)';
    txt = '#FFFFFF';
    muted = 'rgba(255,255,255,0.82)';
    slotBg = 'rgba(0,0,0,0.22)';
    accent = brand.colors[1] || '#FF6B8B';
  }

  ctx.fillStyle = bg;
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  roundRectPath(ctx, -w / 2, -h / 2, w, h, 34);
  ctx.fill();
  ctx.stroke();

  ctx.textBaseline = 'middle';

  if (layer.widgetType === 'enquete') {
    ctx.fillStyle = txt;
    ctx.font = '700 32px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(layer.title || 'Qual a sua escolha?', 0, -h / 2 + 54, w - 54);
    const votes = layer.pollVotes || [68, 32];
    const opts = (layer.options?.length ? layer.options : ['Com certeza', 'Talvez depois']).slice(0, 2);

    opts.forEach((opt, i) => {
      const y = -h / 2 + 102 + i * 78;
      const pct = votes[i] ?? 50;
      const barW = w - 60;
      ctx.fillStyle = slotBg;
      roundRectPath(ctx, -w / 2 + 30, y, barW, 60, 18);
      ctx.fill();

      ctx.save();
      roundRectPath(ctx, -w / 2 + 30, y, barW, 60, 18);
      ctx.clip();
      ctx.fillStyle = i === 0 ? accent : 'rgba(255,107,139,0.55)';
      ctx.fillRect(-w / 2 + 30, y, (barW * Math.max(8, pct)) / 100, 60);
      ctx.restore();

      ctx.fillStyle = i === 0 ? '#FFFFFF' : txt;
      ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(opt, -w / 2 + 52, y + 31, barW - 104);

      ctx.textAlign = 'right';
      ctx.fillText(`${pct}%`, w / 2 - 48, y + 31);
    });
  } else if (layer.widgetType === 'checklist') {
    const items = layer.checklistItems?.length
      ? layer.checklistItems
      : (layer.options || ['Café da manhã', 'Treino concluído', 'Planejar metas']).map((t, idx) => ({
          text: t,
          checked: idx < 2,
        }));
    const doneCount = items.filter((it) => it.checked).length;
    const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;

    ctx.fillStyle = theme === 'brand' ? '#FFFFFF' : accent;
    ctx.font = '800 24px "Montserrat", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(layer.title || 'CHECKLIST DIÁRIO', -w / 2 + 36, -h / 2 + 44, w - 140);

    ctx.fillStyle = muted;
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${pct}%`, w / 2 - 36, -h / 2 + 44);

    items.slice(0, 4).forEach((item, i) => {
      const y = -h / 2 + 102 + i * 54;
      ctx.fillStyle = item.checked ? accent : slotBg;
      ctx.beginPath();
      ctx.arc(-w / 2 + 50, y, 15, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = item.checked ? '#FFFFFF' : muted;
      ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(item.checked ? '✓' : '·', -w / 2 + 50, y + 1);

      ctx.fillStyle = item.checked ? txt : muted;
      ctx.font = `${item.checked ? '600' : '500'} 24px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(item.text, -w / 2 + 80, y + 1, w - 116);
    });

    const barY = h / 2 - 42;
    const barW = w - 72;
    ctx.fillStyle = slotBg;
    roundRectPath(ctx, -w / 2 + 36, barY, barW, 14, 7);
    ctx.fill();
    if (pct > 0) {
      ctx.fillStyle = accent;
      roundRectPath(ctx, -w / 2 + 36, barY, Math.max(16, (barW * pct) / 100), 14, 7);
      ctx.fill();
    }
  } else if (layer.widgetType === 'music') {
    const coverX = -w / 2 + 28;
    const coverY = -h / 2 + 28;
    const coverSize = h - 56;
    ctx.save();
    roundRectPath(ctx, coverX, coverY, coverSize, coverSize, 22);
    ctx.clip();
    const coverImg = layer.coverAssetId ? assetStore.getImage(layer.coverAssetId) : null;
    if (coverImg && coverImg.complete && coverImg.naturalWidth > 0) {
      const sc = Math.max(coverSize / coverImg.naturalWidth, coverSize / coverImg.naturalHeight);
      const dw = coverImg.naturalWidth * sc;
      const dh = coverImg.naturalHeight * sc;
      ctx.drawImage(coverImg, coverX + coverSize / 2 - dw / 2, coverY + coverSize / 2 - dh / 2, dw, dh);
    } else {
      const mg = ctx.createLinearGradient(coverX, coverY, coverX + coverSize, coverY + coverSize);
      mg.addColorStop(0, accent);
      mg.addColorStop(1, brand.colors[1] || '#FF6B8B');
      ctx.fillStyle = mg;
      ctx.fillRect(coverX, coverY, coverSize, coverSize);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 48px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('♫', coverX + coverSize / 2, coverY + coverSize / 2 + 2);
    }
    ctx.restore();

    const textX = coverX + coverSize + 24;
    const availW = w - coverSize - 80;
    ctx.fillStyle = txt;
    ctx.font = '700 28px "Montserrat", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(layer.title || 'Midnight Lo-Fi', textX, -h / 2 + 54, availW);

    ctx.fillStyle = muted;
    ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(layer.subtitle || layer.options?.[0] || 'Studio Beats • Chill', textX, -h / 2 + 90, availW);

    // Waveform bars
    const bars = Math.max(12, Math.floor(availW / 14));
    for (let i = 0; i < bars; i++) {
      const bh = 12 + Math.abs(Math.sin(i * 0.65 + 0.4)) * 30;
      ctx.fillStyle = i < bars * 0.62 ? accent : slotBg;
      roundRectPath(ctx, textX + i * 14, h / 2 - 44 - bh / 2, 7, bh, 4);
      ctx.fill();
    }
  } else if (layer.widgetType === 'pergunta') {
    ctx.fillStyle = txt;
    ctx.font = '700 30px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(layer.title || 'Faça uma pergunta', 0, -28, w - 56);

    ctx.fillStyle = slotBg;
    roundRectPath(ctx, -w / 2 + 30, 12, w - 60, 62, 18);
    ctx.fill();

    ctx.fillStyle = muted;
    ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(layer.subtitle || layer.options?.[0] || 'Escreva sua mensagem aqui...', 0, 44, w - 90);
  } else if (layer.widgetType === 'clock') {
    ctx.fillStyle = txt;
    ctx.font = '800 66px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(layer.title || '08:30', 0, -18, w - 48);

    ctx.fillStyle = theme === 'brand' ? '#FFFFFF' : accent;
    ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(layer.subtitle || layer.options?.[0] || '24°C · São Paulo · Ensolarado', 0, 44, w - 48);
  } else if (layer.widgetType === 'notification') {
    // Estilo Notificação iOS / Lembrete de tela bloqueada
    const badge = layer.badgeText || 'LEMBRETE';
    const iconBox = 72;
    const ix = -w / 2 + 28;
    const iy = -iconBox / 2;
    ctx.fillStyle = accent;
    roundRectPath(ctx, ix, iy, iconBox, iconBox, 18);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('✦', ix + iconBox / 2, iy + iconBox / 2 + 2);

    const tx = ix + iconBox + 22;
    const maxW = w - iconBox - 80;
    ctx.fillStyle = theme === 'brand' ? '#FFFFFF' : accent;
    ctx.font = '800 18px "Montserrat", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(badge.toUpperCase(), tx, -h / 2 + 40, maxW - 80);

    ctx.fillStyle = muted;
    ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(layer.options?.[0] || 'agora', w / 2 - 32, -h / 2 + 40);

    ctx.fillStyle = txt;
    ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(layer.title || 'Não esqueça hoje:', tx, -h / 2 + 78, maxW);

    ctx.fillStyle = muted;
    ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      layer.subtitle || 'Você está evoluindo mais do que imagina.',
      tx,
      -h / 2 + 114,
      maxW
    );
  } else if (layer.widgetType === 'rating') {
    // Avaliação 5 Estrelas
    const rating = Math.max(1, Math.min(5, layer.ratingValue ?? 5));
    ctx.fillStyle = theme === 'brand' ? '#FFFFFF' : accent;
    ctx.font = '800 19px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((layer.badgeText || 'MINHA NOTA').toUpperCase(), 0, -h / 2 + 40, w - 56);

    ctx.fillStyle = txt;
    ctx.font = '700 32px "Playfair Display", serif';
    ctx.fillText(layer.title || 'Café Especial da Semana', 0, -h / 2 + 86, w - 56);

    // 5 stars row
    const starGap = 54;
    const startX = -starGap * 2;
    ctx.font = '700 44px "Plus Jakarta Sans", sans-serif';
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i < rating ? '#FBBF24' : slotBg;
      ctx.fillText('★', startX + i * starGap, 10);
    }

    ctx.fillStyle = muted;
    ctx.font = '500 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(layer.subtitle || `${rating}.0 / 5.0 · Vale muito a pena!`, 0, h / 2 - 42, w - 56);
  } else if (layer.widgetType === 'calendar') {
    // Calendário Editorial (Mês + Dia + Evento)
    const headerH = 62;
    ctx.save();
    roundRectPath(ctx, -w / 2, -h / 2, w, h, 34);
    ctx.clip();
    ctx.fillStyle = accent;
    ctx.fillRect(-w / 2, -h / 2, w, headerH);
    ctx.restore();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 22px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((layer.badgeText || 'DEZEMBRO').toUpperCase(), 0, -h / 2 + headerH / 2 + 1);

    ctx.fillStyle = txt;
    ctx.font = '800 84px "Montserrat", sans-serif';
    ctx.fillText(layer.title || '20', 0, 6);

    ctx.fillStyle = muted;
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(layer.subtitle || 'Lançamento Especial', 0, h / 2 - 38, w - 48);
  } else if (layer.widgetType === 'linkcta') {
    // Botão Link / CTA Estilizado (estilo sticker de link do Instagram)
    const iconR = 32;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(-w / 2 + 54, 0, iconR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 30px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('↗', -w / 2 + 54, 2);

    ctx.fillStyle = txt;
    ctx.font = '800 30px "Montserrat", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText((layer.title || 'CONFIRA NO LINK').toUpperCase(), -w / 2 + 104, -10, w - 134);

    ctx.fillStyle = muted;
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText(layer.subtitle || 'toque aqui para acessar', -w / 2 + 104, 24, w - 134);
  } else if (layer.widgetType === 'countdown') {
    // Bloco de Contagem Regressiva para Lançamentos e Eventos
    const parts = computeCountdownParts(layer.targetDateIso);
    ctx.fillStyle = theme === 'brand' ? '#FFFFFF' : accent;
    ctx.font = '800 20px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((layer.badgeText || 'LANÇAMENTO EM BREVE').toUpperCase(), 0, -h / 2 + 40, w - 56);

    ctx.fillStyle = txt;
    ctx.font = '800 32px "Montserrat", sans-serif';
    ctx.fillText(layer.title || 'Nova Coleção Exclusiva', 0, -h / 2 + 82, w - 56);

    const units: Array<{ val: string; label: string }> = [
      { val: parts.days, label: 'DIAS' },
      { val: parts.hours, label: 'HRS' },
      { val: parts.mins, label: 'MIN' },
      { val: parts.secs, label: 'SEG' },
    ];
    const gap = 16;
    const boxW = Math.floor((w - 72 - gap * 3) / 4);
    const boxH = 98;
    const startX = -w / 2 + 36;
    const boxY = -h / 2 + 114;

    units.forEach((u, idx) => {
      const bx = startX + idx * (boxW + gap);
      ctx.fillStyle = slotBg;
      roundRectPath(ctx, bx, boxY, boxW, boxH, 20);
      ctx.fill();

      // Subtle top accent hairline
      ctx.fillStyle = accent;
      roundRectPath(ctx, bx + boxW * 0.25, boxY + 8, boxW * 0.5, 4, 2);
      ctx.fill();

      ctx.fillStyle = txt;
      ctx.font = '800 42px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(u.val, bx + boxW / 2, boxY + 48);

      ctx.fillStyle = muted;
      ctx.font = '700 15px "Montserrat", sans-serif';
      ctx.fillText(u.label, bx + boxW / 2, boxY + 80);
    });

    ctx.fillStyle = muted;
    ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      parts.expired ? '🚀 Já disponível agora!' : layer.subtitle || 'Ative o lembrete para não perder',
      0,
      h / 2 - 34,
      w - 56
    );
  } else if (layer.widgetType === 'testimonial') {
    // Card de Depoimento / Prova Social com Avatar e Estrelas
    const rating = Math.max(1, Math.min(5, layer.ratingValue ?? 5));
    const padX = 36;
    const avatarSize = 74;
    const avX = -w / 2 + padX;
    const avY = -h / 2 + 34;

    // Avatar circle
    ctx.save();
    ctx.beginPath();
    ctx.arc(avX + avatarSize / 2, avY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
    ctx.clip();
    const avImg = layer.avatarAssetId ? assetStore.getImage(layer.avatarAssetId) : null;
    if (avImg && avImg.complete && avImg.naturalWidth > 0) {
      const sc = Math.max(avatarSize / avImg.naturalWidth, avatarSize / avImg.naturalHeight);
      const dw = avImg.naturalWidth * sc;
      const dh = avImg.naturalHeight * sc;
      ctx.drawImage(avImg, avX + avatarSize / 2 - dw / 2, avY + avatarSize / 2 - dh / 2, dw, dh);
    } else {
      const ag = ctx.createLinearGradient(avX, avY, avX + avatarSize, avY + avatarSize);
      ag.addColorStop(0, accent);
      ag.addColorStop(1, brand.colors[1] || '#FF6B8B');
      ctx.fillStyle = ag;
      ctx.fillRect(avX, avY, avatarSize, avatarSize);
      const initials = (layer.authorName || 'CL')
        .split(' ')
        .map((p) => p[0] || '')
        .join('')
        .toUpperCase()
        .slice(0, 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 28px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(initials || 'CL', avX + avatarSize / 2, avY + avatarSize / 2 + 2);
    }
    ctx.restore();

    // Author Name + Role
    const metaX = avX + avatarSize + 20;
    ctx.fillStyle = txt;
    ctx.font = '700 26px "Montserrat", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(layer.authorName || 'Mariana Costa', metaX, avY + 24, w - avatarSize - 170);

    ctx.fillStyle = muted;
    ctx.font = '500 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(layer.authorRole || '@marianacosta · Cliente', metaX, avY + 54, w - avatarSize - 170);

    // Stars top right
    ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FBBF24';
    ctx.fillText('★'.repeat(rating) + '☆'.repeat(5 - rating), w / 2 - padX, avY + 26);

    // Subtle divider
    ctx.fillStyle = border;
    ctx.fillRect(-w / 2 + padX, avY + avatarSize + 18, w - padX * 2, 2);

    // Quote text
    const quoteText = `“${(layer.subtitle || layer.title || 'Superou todas as minhas expectativas! Atendimento impecável e resultado incrível logo na primeira semana.').replace(/^[“"]|[”"]$/g, '')}”`;
    ctx.fillStyle = txt;
    ctx.font = 'italic 600 26px "Playfair Display", serif';
    ctx.textAlign = 'left';
    const lines = wrapLines(ctx, quoteText, w - padX * 2, 0);
    lines.slice(0, 4).forEach((ln, idx) => {
      ctx.fillText(ln, -w / 2 + padX, avY + avatarSize + 52 + idx * 36);
    });

    // Verified badge footer
    if (layer.badgeText) {
      ctx.fillStyle = theme === 'brand' ? '#FFFFFF' : accent;
      ctx.font = '800 17px "Montserrat", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`✓ ${layer.badgeText.toUpperCase()}`, -w / 2 + padX, h / 2 - 30, w - padX * 2);
    }
  } else if (layer.widgetType === 'qrcode') {
    // Gerador Real de QR Code Estilizado (WhatsApp, Pix ou Link)
    const qrKind = layer.qrKind || 'link';
    const payload = buildQrPayload(qrKind, layer.qrValue || '');
    const qrFg = layer.qrFgColor || '#0F172A';
    const qrBg = layer.qrBgColor || '#FFFFFF';
    const qrCanvas = getStyledQrCanvas(payload, qrFg, qrBg, 360);

    const kindLabel =
      layer.badgeText ||
      (qrKind === 'whatsapp' ? 'WHATSAPP DIRETO' : qrKind === 'pix' ? 'PAGUE COM PIX' : 'APONTE A CÂMERA');

    ctx.fillStyle = theme === 'brand' ? '#FFFFFF' : accent;
    ctx.font = '800 19px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(kindLabel.toUpperCase(), 0, -h / 2 + 40, w - 56);

    const qrBoxSize = Math.min(w - 96, h - 186);
    const qrX = -qrBoxSize / 2;
    const qrY = -h / 2 + 66;

    // Clean framed QR container
    ctx.save();
    ctx.fillStyle = qrBg;
    roundRectPath(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 24);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,23,42,0.12)';
    ctx.lineWidth = 3;
    ctx.stroke();

    if (qrCanvas) {
      const innerPad = 12;
      ctx.drawImage(qrCanvas, qrX + innerPad, qrY + innerPad, qrBoxSize - innerPad * 2, qrBoxSize - innerPad * 2);
    }
    ctx.restore();

    ctx.fillStyle = txt;
    ctx.font = '800 28px "Montserrat", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(layer.title || 'Fale no WhatsApp', 0, qrY + qrBoxSize + 36, w - 52);

    ctx.fillStyle = muted;
    ctx.font = '500 20px "JetBrains Mono", monospace';
    ctx.fillText(layer.subtitle || (layer.qrValue || 'Escaneie para acessar').slice(0, 36), 0, qrY + qrBoxSize + 72, w - 52);
  } else {
    // glasscard (Card Glassmorphism)
    const badge = layer.badgeText || 'DESTAQUE DO DIA';
    ctx.fillStyle = theme === 'brand' ? '#FFFFFF' : accent;
    ctx.font = '800 20px "Montserrat", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(badge.toUpperCase(), -w / 2 + 38, -h / 2 + 44, w - 76);

    ctx.fillStyle = txt;
    ctx.font = '700 34px "Playfair Display", serif';
    ctx.fillText(layer.title || 'Pequenos passos diários', -w / 2 + 38, -h / 2 + 94, w - 76);

    // Subtle divider
    ctx.fillStyle = border;
    ctx.fillRect(-w / 2 + 38, -h / 2 + 126, w - 76, 2);

    // Wrapped body lines
    const bodyText = layer.subtitle || layer.options?.join(' ') || 'Consistência constrói resultados extraordinários ao longo do tempo.';
    ctx.fillStyle = muted;
    ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    const lines = wrapLines(ctx, bodyText, w - 76, 0);
    lines.slice(0, 4).forEach((ln, idx) => {
      ctx.fillText(ln, -w / 2 + 38, -h / 2 + 162 + idx * 34);
    });
  }
}

// ==================== ADVANCED MULTILINE TEXT & STICKERS ====================
function measureTextSpaced(ctx: CanvasRenderingContext2D, text: string, letterSpacing: number): number {
  if (!text) return 0;
  if (!letterSpacing) return ctx.measureText(text).width;
  const chars = Array.from(text);
  let total = 0;
  for (let i = 0; i < chars.length; i++) {
    total += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) total += letterSpacing;
  }
  return total;
}

function drawTextSpaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  align: CanvasTextAlign,
  letterSpacing: number,
  mode: 'fill' | 'stroke'
): void {
  if (!letterSpacing) {
    ctx.textAlign = align;
    if (mode === 'stroke') ctx.strokeText(text, x, y);
    else ctx.fillText(text, x, y);
    return;
  }
  const chars = Array.from(text);
  const totalW = measureTextSpaced(ctx, text, letterSpacing);
  let curX = align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x;
  ctx.textAlign = 'left';
  for (const ch of chars) {
    if (mode === 'stroke') ctx.strokeText(ch, curX, y);
    else ctx.fillText(ch, curX, y);
    curX += ctx.measureText(ch).width + letterSpacing;
  }
}

export function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacing: number
): string[] {
  const paragraphs = (text || '').split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (measureTextSpaced(ctx, test, letterSpacing) <= maxWidth || !current) {
        current = test;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [''];
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutQuint(t: number): number {
  return 1 - Math.pow(1 - t, 5);
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function easeOutBounce(t: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) {
    const u = t - 1.5 / d1;
    return n1 * u * u + 0.75;
  }
  if (t < 2.5 / d1) {
    const u = t - 2.25 / d1;
    return n1 * u * u + 0.9375;
  }
  const u = t - 2.625 / d1;
  return n1 * u * u + 0.984375;
}

function drawStickerTextLayer(
  ctx: CanvasRenderingContext2D,
  layer: StickerTextLayer,
  animTimeSec?: number | null
): void {
  const text = layer.text || 'TEXTO';
  const fontSize = layer.fontSize || 64;
  const fontWeight = layer.fontWeight || 700;
  const fontStyle = layer.italic ? 'italic ' : '';
  const fontFamily = layer.fontFamily || 'Playfair Display';
  ctx.font = `${fontStyle}${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
  ctx.textBaseline = 'middle';

  const spacing = layer.letterSpacing || 0;
  const lineHeightPx = fontSize * (layer.lineHeight || 1.24);
  const maxWidth = layer.maxWidth || Math.max(300, layer.w - 40);

  // Evaluate Reels/Stories Animation state when animTimeSec is active
  const anim = layer.animation;
  const isAnimating = animTimeSec !== null && animTimeSec !== undefined && anim && anim.type !== 'none';
  let typewriterChars: number | null = null;
  let showCaret = false;
  let wavePhase = 0;
  let isWave = false;

  ctx.save();
  if (isAnimating && anim) {
    const delay = Math.max(0, anim.delay || 0);
    const duration = Math.max(0.25, anim.duration || 1.1);
    const elapsed = animTimeSec - delay;

    if (elapsed < 0) {
      ctx.restore();
      return;
    }

    const p = Math.max(0, Math.min(1, elapsed / duration));

    if (anim.type === 'fade') {
      const e = easeOutCubic(p);
      ctx.globalAlpha *= e;
      ctx.translate(0, (1 - e) * 20);
    } else if (anim.type === 'pop') {
      const alphaP = Math.min(1, p / 0.28);
      const sc = Math.max(0.01, easeOutBack(p));
      ctx.globalAlpha *= alphaP;
      ctx.scale(sc, sc);
    } else if (anim.type === 'slide-up') {
      const e = easeOutQuint(p);
      ctx.globalAlpha *= Math.min(1, p / 0.45);
      ctx.translate(0, (1 - e) * 120);
    } else if (anim.type === 'slide-left') {
      const e = easeOutQuint(p);
      ctx.globalAlpha *= Math.min(1, p / 0.4);
      ctx.translate((1 - e) * 160, 0);
    } else if (anim.type === 'zoom-in') {
      const e = easeOutCubic(p);
      const sc = 0.72 + e * 0.28;
      ctx.globalAlpha *= Math.min(1, p / 0.35);
      ctx.scale(sc, sc);
    } else if (anim.type === 'bounce') {
      const e = easeOutBounce(p);
      ctx.globalAlpha *= Math.min(1, p / 0.25);
      ctx.translate(0, (1 - e) * -150);
    } else if (anim.type === 'typewriter') {
      const totalChars = Array.from(text.replace(/\n/g, '')).length;
      const revealed = Math.floor(p * totalChars);
      typewriterChars = revealed;
      // Blinking Instagram caret while typing and 0.65s after finishing
      const blinkOn = Math.floor(elapsed * 3.5) % 2 === 0;
      showCaret = (p < 1 || elapsed < duration + 0.65) && blinkOn;
    } else if (anim.type === 'wave') {
      const intro = easeOutCubic(Math.min(1, p / 0.6));
      ctx.globalAlpha *= intro;
      isWave = true;
      wavePhase = elapsed * 5.2;
    }
  }

  const effectiveCurveStrength =
    typeof layer.curveStrength === 'number'
      ? layer.curveStrength
      : layer.effect === 'curved'
      ? 55
      : 0;
  const hasGradientFill = Boolean(layer.textGradient) || layer.effect === 'gradient';
  const effectiveNeonGlow =
    typeof layer.neonGlow === 'number'
      ? layer.neonGlow
      : layer.effect === 'neon'
      ? 34
      : 0;
  const effectiveNeonColor = layer.neonColor || layer.color || '#FF6B8B';

  const lerpHexColor = (hexA: string, hexB: string, t: number): string => {
    const parse = (h: string): [number, number, number] => {
      const c = (h || '#FFFFFF').replace('#', '');
      if (c.length !== 6) return [255, 255, 255];
      return [parseInt(c.slice(0, 2), 16) || 0, parseInt(c.slice(2, 4), 16) || 0, parseInt(c.slice(4, 6), 16) || 0];
    };
    const a = parse(hexA);
    const b = parse(hexB);
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const g = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    return `rgb(${r}, ${g}, ${bl})`;
  };

  if (Math.abs(effectiveCurveStrength) >= 4) {
    const flat = text.replace(/\n/g, ' ');
    const allChars = Array.from(flat);
    const visibleCount = typewriterChars !== null ? Math.min(allChars.length, typewriterChars) : allChars.length;
    const sign = effectiveCurveStrength >= 0 ? 1 : -1;
    const strengthNorm = Math.min(1, Math.abs(effectiveCurveStrength) / 100);
    // Higher strength => tighter curve radius
    const baseRadius = layer.curveRadius || 260;
    const radius = Math.max(120, Math.round(baseRadius * (1.48 - strengthNorm * 0.85)));
    const totalAngle = Math.min(
      Math.PI * 1.65,
      Math.max(0.28, allChars.length * (fontSize * 0.0022 + spacing * 0.002) * (0.55 + strengthNorm * 0.85))
    );
    let curAngle = -totalAngle / 2;
    const step = allChars.length > 1 ? totalAngle / (allChars.length - 1) : 0;

    ctx.textAlign = 'center';
    // Center the arch visually around local origin (0,0)
    const sagitta = radius * (1 - Math.cos(totalAngle / 2));
    ctx.translate(0, sign * (radius - sagitta * 0.55));

    allChars.forEach((ch, idx) => {
      if (idx < visibleCount) {
        const charProgress = allChars.length > 1 ? idx / (allChars.length - 1) : 0.5;
        const charFill = hasGradientFill
          ? lerpHexColor(layer.color || '#845EF7', layer.color2 || '#FF6B8B', charProgress)
          : layer.color || '#FFFFFF';

        ctx.save();
        ctx.rotate(sign * curAngle);
        const waveOffset = isWave ? Math.sin(wavePhase - idx * 0.55) * 14 : 0;
        ctx.translate(0, -sign * radius + waveOffset);

        if (effectiveNeonGlow > 0) {
          ctx.save();
          ctx.shadowColor = effectiveNeonColor;
          ctx.shadowBlur = effectiveNeonGlow * 1.35;
          ctx.strokeStyle = effectiveNeonColor;
          ctx.lineWidth = Math.max(3, Math.round(effectiveNeonGlow * 0.14));
          ctx.lineJoin = 'round';
          ctx.strokeText(ch, 0, 0);
          ctx.shadowBlur = effectiveNeonGlow * 0.6;
          ctx.fillStyle = hasGradientFill ? charFill : layer.effect === 'neon' ? '#FFFFFF' : charFill;
          ctx.fillText(ch, 0, 0);
          ctx.restore();
        } else {
          if (layer.outlineWidth > 0) {
            ctx.strokeStyle = layer.outlineColor || '#FFFFFF';
            ctx.lineWidth = layer.outlineWidth;
            ctx.lineJoin = 'round';
            ctx.strokeText(ch, 0, 0);
          }
          ctx.fillStyle = charFill;
          ctx.fillText(ch, 0, 0);
        }
        ctx.restore();
      }
      curAngle += step;
    });
    ctx.restore();
    return;
  }

  const fullLines = wrapLines(ctx, text, maxWidth, spacing);
  // Slice lines progressively for typewriter without changing line wrap geometry
  let lines = fullLines;
  let caretLineIdx = -1;
  if (typewriterChars !== null) {
    let rem = typewriterChars;
    lines = fullLines.map((ln, idx) => {
      const chars = Array.from(ln);
      if (rem <= 0) return '';
      if (rem >= chars.length) {
        rem -= chars.length;
        if (rem === 0) caretLineIdx = idx;
        return ln;
      }
      caretLineIdx = idx;
      const slice = chars.slice(0, rem).join('');
      rem = 0;
      return slice;
    });
    if (caretLineIdx === -1) caretLineIdx = 0;
  }

  const totalHeight = fullLines.length * lineHeightPx;
  const startY = -totalHeight / 2 + lineHeightPx / 2;
  const align = layer.align || 'center';
  const anchorX = align === 'left' ? -maxWidth / 2 : align === 'right' ? maxWidth / 2 : 0;

  // Prepare fill style (solid or 2-color angled gradient)
  let fillStyle: string | CanvasGradient = layer.color || '#FFFFFF';
  if (hasGradientFill) {
    const ang = ((layer.textGradientAngle ?? 45) * Math.PI) / 180;
    const rx = Math.max(120, maxWidth / 2);
    const ry = Math.max(60, totalHeight / 2);
    const dx = Math.cos(ang) * rx;
    const dy = Math.sin(ang) * ry;
    const grad = ctx.createLinearGradient(-dx, -dy, dx, dy);
    grad.addColorStop(0, layer.color || '#845EF7');
    grad.addColorStop(1, layer.color2 || '#FF6B8B');
    fillStyle = grad;
  }

  // Pill badge enclosure
  if (layer.effect === 'pill') {
    const activeLines = lines.some((l) => l.length > 0) ? lines : fullLines;
    const maxLineW = Math.max(...activeLines.map((ln) => measureTextSpaced(ctx, ln, spacing)), 80);
    const padX = 46;
    const padY = 26;
    ctx.fillStyle = layer.color2 || '#FFFFFF';
    roundRectPath(ctx, -maxLineW / 2 - padX, -totalHeight / 2 - padY, maxLineW + padX * 2, totalHeight + padY * 2, 999);
    ctx.fill();
  }

  // Per-line Instagram rounded highlighter background
  if (layer.effect === 'highlight') {
    ctx.save();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = layer.color2 || '#845EF7';
    lines.forEach((ln, idx) => {
      if (!ln.trim()) return;
      const lw = measureTextSpaced(ctx, ln, spacing);
      const waveY = isWave ? Math.sin(wavePhase - idx * 0.9) * 10 : 0;
      const y = startY + idx * lineHeightPx + waveY;
      const padX = 24;
      const padY = Math.round(fontSize * 0.18);
      const bx = align === 'left' ? anchorX - padX : align === 'right' ? anchorX - lw - padX : -lw / 2 - padX;
      roundRectPath(ctx, bx, y - fontSize / 2 - padY, lw + padX * 2, fontSize + padY * 2, 18);
      ctx.fill();
    });
    ctx.restore();
  }

  // Render each line according to effect + composable gradient & neon glow
  lines.forEach((ln, idx) => {
    const waveY = isWave ? Math.sin(wavePhase - idx * 0.9) * 10 : 0;
    const y = startY + idx * lineHeightPx + waveY;

    if (ln.length > 0) {
      if (layer.effect === 'extrude') {
        ctx.save();
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = layer.color2 || '#1E1B4B';
        for (let d = 10; d >= 1; d--) {
          drawTextSpaced(ctx, ln, anchorX + d * 1.6, y + d * 1.6, align, spacing, 'fill');
        }
        ctx.restore();
      }

      if (layer.effect === 'diecut') {
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.strokeStyle = layer.outlineColor || '#FFFFFF';
        ctx.lineWidth = Math.max(18, layer.outlineWidth || 22);
        drawTextSpaced(ctx, ln, anchorX, y, align, spacing, 'stroke');
        ctx.restore();
      } else if (layer.outlineWidth > 0) {
        ctx.save();
        ctx.lineJoin = 'round';
        ctx.strokeStyle = layer.outlineColor || '#0F172A';
        ctx.lineWidth = layer.outlineWidth;
        drawTextSpaced(ctx, ln, anchorX, y, align, spacing, 'stroke');
        ctx.restore();
      }

      if (effectiveNeonGlow > 0) {
        ctx.save();
        ctx.shadowColor = effectiveNeonColor;
        ctx.shadowBlur = effectiveNeonGlow * 1.35;
        ctx.strokeStyle = effectiveNeonColor;
        ctx.lineWidth = Math.max(3, Math.round(effectiveNeonGlow * 0.14));
        ctx.lineJoin = 'round';
        drawTextSpaced(ctx, ln, anchorX, y, align, spacing, 'stroke');
        ctx.shadowBlur = effectiveNeonGlow * 0.55;
        ctx.fillStyle = hasGradientFill ? fillStyle : layer.effect === 'neon' ? '#FFFFFF' : fillStyle;
        drawTextSpaced(ctx, ln, anchorX, y, align, spacing, 'fill');
        ctx.restore();
      } else {
        ctx.fillStyle = layer.effect === 'pill' && !hasGradientFill ? (layer.color || '#0F172A') : fillStyle;
        drawTextSpaced(ctx, ln, anchorX, y, align, spacing, 'fill');
      }
    }

    // Blinking typewriter caret
    if (showCaret && idx === caretLineIdx) {
      const lw = measureTextSpaced(ctx, ln, spacing);
      const caretX =
        align === 'left'
          ? anchorX + lw + 6
          : align === 'right'
          ? anchorX + 6
          : lw / 2 + 6;
      ctx.save();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = layer.effect === 'pill' ? (layer.color || '#0F172A') : (layer.color || '#FFFFFF');
      roundRectPath(ctx, caretX, y - fontSize * 0.44, Math.max(4, Math.round(fontSize * 0.08)), fontSize * 0.88, 3);
      ctx.fill();
      ctx.restore();
    }
  });

  ctx.restore();
}

// ==================== BRUSHES ====================
function drawSparkleStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.28;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

export function drawBrushLayer(ctx: CanvasRenderingContext2D, layer: BrushLayer): void {
  if (layer.mode === 'brush-text' && layer.glyphs?.length) {
    ctx.save();
    ctx.font = `700 ${layer.size}px "Montserrat", sans-serif`;
    ctx.fillStyle = layer.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (layer.style === 'neon') {
      ctx.shadowColor = layer.color;
      ctx.shadowBlur = 26;
    } else {
      ctx.shadowColor = 'rgba(0,0,0,0.55)';
      ctx.shadowBlur = 10;
    }
    for (const g of layer.glyphs) {
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(g.a);
      ctx.fillText(g.ch, 0, 0);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  if (!layer.points || layer.points.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (layer.style === 'sparkles') {
    ctx.fillStyle = layer.color;
    ctx.shadowColor = layer.color;
    ctx.shadowBlur = 18;
    for (let i = 0; i < layer.points.length; i += 4) {
      const p = layer.points[i];
      const r = layer.size * (0.28 + ((i * 7) % 5) * 0.09);
      drawSparkleStar(ctx, p.x, p.y, r);
    }
    ctx.restore();
    return;
  }

  ctx.strokeStyle = layer.color;
  ctx.lineWidth = layer.size * 0.45;
  if (layer.style === 'neon') {
    ctx.shadowColor = layer.color;
    ctx.shadowBlur = 36;
  } else if (layer.style === 'marker') {
    ctx.lineCap = 'butt';
    ctx.globalAlpha = 0.44;
    ctx.lineWidth = layer.size * 0.96;
  } else if (layer.style === 'dashed') {
    ctx.setLineDash([Math.max(16, layer.size * 0.85), Math.max(14, layer.size * 0.72)]);
  } else if (layer.style === 'dotted') {
    ctx.lineCap = 'round';
    ctx.setLineDash([1, Math.max(18, layer.size * 0.88)]);
  }

  ctx.beginPath();
  ctx.moveTo(layer.points[0].x, layer.points[0].y);
  for (let i = 1; i < layer.points.length - 1; i++) {
    const midX = (layer.points[i].x + layer.points[i + 1].x) / 2;
    const midY = (layer.points[i].y + layer.points[i + 1].y) / 2;
    ctx.quadraticCurveTo(layer.points[i].x, layer.points[i].y, midX, midY);
  }
  const last = layer.points[layer.points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();

  if (layer.style === 'neon') {
    // Second intense inner glow + crisp hot white filament
    ctx.shadowBlur = 16;
    ctx.lineWidth = Math.max(6, layer.size * 0.3);
    ctx.stroke();
    ctx.shadowBlur = 8;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(3, layer.size * 0.14);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

// ==================== GOBO SHADOWS ====================
function hexToRgba(hex: string | undefined, alpha: number): string {
  const raw = (hex || '#000000').replace('#', '');
  if (raw.length !== 6) return `rgba(0, 0, 0, ${alpha})`;
  const r = parseInt(raw.slice(0, 2), 16);
  const g = parseInt(raw.slice(2, 4), 16);
  const b = parseInt(raw.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return `rgba(0, 0, 0, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function drawGoboOverlay(ctx: CanvasRenderingContext2D, story: StoryDoc): void {
  const { type, opacity, blur, rotation, color } = story.gobo;
  if (type === 'none' || opacity <= 0) return;

  const goboScale = Math.max(0.4, Math.min(2.2, (story.gobo.scale ?? 100) / 100));
  const offsetX = story.gobo.offsetX ?? 0;
  const offsetY = story.gobo.offsetY ?? 0;
  const blend = story.gobo.blend || 'multiply';

  ctx.save();
  ctx.globalAlpha = Math.min(1, opacity / 100);
  ctx.globalCompositeOperation = blend;
  if (blur > 0) ctx.filter = `blur(${blur}px)`;

  const cw = ctx.canvas.width || CANVAS_W;
  const ch = ctx.canvas.height || CANVAS_H;

  if (type === 'spotlight') {
    const cx = cw / 2 + offsetX + Math.sin((rotation * Math.PI) / 180) * 180;
    const cy = ch * 0.44 + offsetY + Math.cos((rotation * Math.PI) / 180) * 120;
    const rInner = Math.max(60, 120 * goboScale);
    const rOuter = Math.max(320, 780 * goboScale);
    const g = ctx.createRadialGradient(cx, cy, rInner, cx, cy, rOuter);
    g.addColorStop(0, hexToRgba(color, 0));
    g.addColorStop(0.62, hexToRgba(color, 0.46));
    g.addColorStop(1, hexToRgba(color, 0.9));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
  } else {
    ctx.translate(cw / 2 + offsetX, ch / 2 + offsetY);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(goboScale, goboScale);
    ctx.fillStyle = hexToRgba(color, 0.78);

    if (type === 'persiana') {
      for (let y = -1800; y < 1800; y += 165) {
        ctx.fillRect(-1800, y, 3600, 74);
      }
    } else if (type === 'veneziana') {
      // Fine architectural slatted louvers
      for (let y = -1800; y < 1800; y += 72) {
        ctx.fillRect(-1800, y, 3600, 30);
      }
    } else if (type === 'folhas') {
      for (let i = 0; i < 10; i++) {
        ctx.save();
        ctx.translate(-420 + i * 110, -760 + (i % 4) * 440);
        ctx.rotate(-0.45 + i * 0.14);
        ctx.beginPath();
        ctx.ellipse(0, 0, 340, 72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else if (type === 'eucalipto') {
      // Delicate botanical eucalyptus stems & rounded paired leaves
      const stems = [
        { x: -380, y: -760, rot: 0.42, len: 1350 },
        { x: 240, y: -840, rot: 1.05, len: 1200 },
        { x: -520, y: 120, rot: -0.25, len: 1180 },
      ];
      ctx.strokeStyle = hexToRgba(color, 0.72);
      stems.forEach((st) => {
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(st.rot);
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(90, st.len * 0.5, -20, st.len);
        ctx.stroke();
        for (let i = 1; i <= 11; i++) {
          const t = i / 12;
          const cy = t * st.len;
          const cx = Math.sin(t * Math.PI) * 45;
          const sz = 52 + (1 - Math.abs(t - 0.5)) * 36;
          // Left leaf
          ctx.save();
          ctx.translate(cx - 58, cy);
          ctx.rotate(-0.65);
          ctx.beginPath();
          ctx.ellipse(0, 0, sz, sz * 0.62, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          // Right leaf
          ctx.save();
          ctx.translate(cx + 58, cy + 28);
          ctx.rotate(0.65);
          ctx.beginPath();
          ctx.ellipse(0, 0, sz * 0.94, sz * 0.58, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
      });
    } else if (type === 'palmeira') {
      // Sweeping tropical palm frond shadows from upper corner
      ctx.save();
      ctx.translate(-480, -820);
      ctx.lineWidth = 28;
      ctx.strokeStyle = hexToRgba(color, 0.78);
      ctx.beginPath();
      ctx.moveTo(-120, -120);
      ctx.quadraticCurveTo(380, 320, 1080, 960);
      ctx.stroke();

      for (let i = 0; i < 14; i++) {
        const t = i / 13;
        const sx = -40 + t * 980;
        const sy = -40 + t * 880;
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(-0.25 + t * 0.35);
        ctx.beginPath();
        ctx.ellipse(240, -10, 260, 26, 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(1.15 - t * 0.25);
        ctx.beginPath();
        ctx.ellipse(220, 12, 240, 24, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    } else if (type === 'monstera') {
      // Sculptural tropical Monstera leaf shadows
      const positions = [
        { x: -340, y: -560, s: 1.15, r: 0.45 },
        { x: 390, y: -180, s: 1.0, r: -2.45 },
        { x: -280, y: 580, s: 1.25, r: 0.85 },
      ];
      positions.forEach((p) => {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.scale(p.s, p.s);
        for (let k = -3; k <= 3; k++) {
          ctx.save();
          ctx.rotate(k * 0.32);
          ctx.beginPath();
          ctx.ellipse(0, -180, 52, 220, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.beginPath();
        ctx.ellipse(0, 60, 130, 140, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    } else if (type === 'janela') {
      ctx.fillRect(-1500, -1600, 3000, 760);
      ctx.fillRect(-1500, 840, 3000, 760);
      ctx.fillRect(-1500, -1600, 980, 3200);
      ctx.fillRect(520, -1600, 980, 3200);
      ctx.fillRect(-32, -1600, 64, 3200);
      ctx.fillRect(-1500, -32, 3000, 64);
    } else if (type === 'arco') {
      // Mediterranean arched window light opening surrounded by soft shadow
      ctx.beginPath();
      ctx.rect(-1800, -1800, 3600, 3600);
      const aw = 680;
      const ah = 1220;
      const ar = aw / 2;
      ctx.moveTo(-aw / 2, ah / 2);
      ctx.lineTo(-aw / 2, -ah / 2 + ar);
      ctx.arc(0, -ah / 2 + ar, ar, Math.PI, 0, false);
      ctx.lineTo(aw / 2, ah / 2);
      ctx.closePath();
      ctx.fill('evenodd');
    } else if (type === 'grades') {
      // Industrial loft mullion grid
      ctx.fillRect(-1800, -1800, 3600, 820);
      ctx.fillRect(-1800, 980, 3600, 820);
      ctx.fillRect(-1800, -1800, 1280, 3600);
      ctx.fillRect(520, -1800, 1280, 3600);
      for (const vx of [-210, 180]) {
        ctx.fillRect(vx - 18, -1400, 36, 2800);
      }
      for (const hy of [-560, -120, 320, 740]) {
        ctx.fillRect(-1400, hy - 18, 2800, 36);
      }
    } else if (type === 'diagonal') {
      // Dramatic architectural sunbeam slicing diagonally across room
      ctx.beginPath();
      ctx.moveTo(-1800, -1800);
      ctx.lineTo(1800, -1800);
      ctx.lineTo(1800, -420);
      ctx.lineTo(-1800, 180);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(-1800, 760);
      ctx.lineTo(1800, 160);
      ctx.lineTo(1800, 1800);
      ctx.lineTo(-1800, 1800);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'prisma') {
      // Architectural glass-block / geometric prism shadow facets
      ctx.beginPath();
      ctx.rect(-1800, -1800, 3600, 3600);
      // Cutout diamond + geometric facets letting light through
      const diamonds = [
        { x: 0, y: -420, rx: 310, ry: 220 },
        { x: -180, y: 120, rx: 280, ry: 240 },
        { x: 240, y: 340, rx: 250, ry: 210 },
      ];
      diamonds.forEach((d) => {
        ctx.moveTo(d.x, d.y - d.ry);
        ctx.lineTo(d.x + d.rx, d.y);
        ctx.lineTo(d.x, d.y + d.ry);
        ctx.lineTo(d.x - d.rx, d.y);
        ctx.closePath();
      });
      ctx.fill('evenodd');
    } else if (type === 'cortina') {
      // Soft sheer curtain vertical shadow folds
      for (let x = -1600; x <= 1600; x += 220) {
        const g = ctx.createLinearGradient(x, 0, x + 220, 0);
        g.addColorStop(0, hexToRgba(color, 0.85));
        g.addColorStop(0.38, hexToRgba(color, 0.12));
        g.addColorStop(0.65, hexToRgba(color, 0.72));
        g.addColorStop(1, hexToRgba(color, 0.05));
        ctx.fillStyle = g;
        ctx.fillRect(x, -1800, 220, 3600);
      }
    }
  }
  ctx.restore();
}

// ==================== STORY FRAMES / MOLDURAS STORYLABS ====================
function drawStoryFrameOverlay(
  ctx: CanvasRenderingContext2D,
  frame: StoryFrameType,
  handle: string
): void {
  const cw = ctx.canvas.width || CANVAS_W;
  const ch = ctx.canvas.height || CANVAS_H;
  ctx.save();
  if (frame === 'viewfinder') {
    const pad = 64;
    const len = 76;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    // 4 L-brackets
    ctx.moveTo(pad, pad + len); ctx.lineTo(pad, pad); ctx.lineTo(pad + len, pad);
    ctx.moveTo(cw - pad - len, pad); ctx.lineTo(cw - pad, pad); ctx.lineTo(cw - pad, pad + len);
    ctx.moveTo(cw - pad, ch - pad - len); ctx.lineTo(cw - pad, ch - pad); ctx.lineTo(cw - pad - len, ch - pad);
    ctx.moveTo(pad + len, ch - pad); ctx.lineTo(pad, ch - pad); ctx.lineTo(pad, ch - pad - len);
    ctx.stroke();

    // REC dot & label
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.arc(116, 118, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '700 28px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('REC  00:14:28', 142, 119);

    ctx.textAlign = 'right';
    ctx.fillText('HD 60FPS · RAW', cw - 96, 119);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '600 24px "JetBrains Mono", monospace';
    ctx.fillText(`ISO 400   ·   F/1.8   ·   ${handle || '@STORYLAB'}`, cw / 2, ch - 108);
  } else if (frame === 'film35mm') {
    ctx.fillStyle = '#0A0A0C';
    ctx.fillRect(0, 0, 76, ch);
    ctx.fillRect(cw - 76, 0, 76, ch);
    ctx.fillRect(0, 0, cw, 44);
    ctx.fillRect(0, ch - 44, cw, 44);

    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    for (let y = 76; y < ch - 76; y += 92) {
      roundRectPath(ctx, 22, y, 32, 48, 8);
      ctx.fill();
      roundRectPath(ctx, cw - 54, y, 32, 48, 8);
      ctx.fill();
    }

    ctx.fillStyle = '#F59E0B';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('KODAK PORTRA 400  ·  35MM', 96, 23);
    ctx.textAlign = 'right';
    ctx.fillText('FRAME 24A', cw - 96, ch - 22);
  } else if (frame === 'editorial') {
    ctx.strokeStyle = 'rgba(255,255,255,0.68)';
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, cw - 96, ch - 96);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(64, 64, cw - 128, ch - 128);

    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '600 22px "Montserrat", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('EDIÇÃO ESPECIAL', 86, 102);
    ctx.textAlign = 'right';
    ctx.fillText((handle || '@STORYLAB').toUpperCase(), cw - 86, ch - 96);
  } else if (frame === 'polaroid-frame') {
    const bottomH = ch >= 1600 ? 250 : 185;
    ctx.fillStyle = '#FAF8F5';
    ctx.fillRect(0, 0, cw, 80);
    ctx.fillRect(0, 0, 64, ch);
    ctx.fillRect(cw - 64, 0, 64, ch);
    ctx.fillRect(0, ch - bottomH, cw, bottomH);

    ctx.fillStyle = '#334155';
    ctx.font = '700 54px "Caveat", cursive';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${handle || '@storylab'} · memórias`, cw / 2, ch - bottomH / 2);
  }
  ctx.restore();
}

// ==================== INSTAGRAM SAFE ZONE & SELECTION HANDLES ====================
function drawInstagramSafeZone(
  ctx: CanvasRenderingContext2D,
  handle: string,
  canvasFormat?: CanvasFormatId
): void {
  const cw = ctx.canvas.width || CANVAS_W;
  const ch = ctx.canvas.height || CANVAS_H;
  const spec = getCanvasFormatSpec(canvasFormat);
  const isStory = spec.id === 'story-9-16';

  ctx.save();
  ctx.fillStyle = 'rgba(255, 107, 139, 0.14)';
  ctx.fillRect(0, 0, cw, spec.safeTop);
  ctx.fillRect(0, ch - spec.safeBottom, cw, spec.safeBottom);

  ctx.strokeStyle = 'rgba(255, 107, 139, 0.75)';
  ctx.lineWidth = 3;
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(
    spec.safeSide,
    spec.safeTop,
    cw - spec.safeSide * 2,
    ch - spec.safeTop - spec.safeBottom
  );
  ctx.setLineDash([]);

  if (isStory) {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    for (let i = 0; i < 3; i++) {
      roundRectPath(ctx, 36 + i * 340, 48, 326, 7, 4);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    roundRectPath(ctx, 36, 48, 220, 7, 4);
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.arc(84, 128, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(handle || '@seu.usuario', 138, 124);
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('2h', 138 + ctx.measureText(handle || '@seu.usuario').width + 26, 124);

    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    roundRectPath(ctx, 48, ch - 178, 740, 96, 48);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '500 28px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Enviar mensagem...', 92, ch - 129);

    ctx.font = '600 44px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('♡', 862, ch - 128);
    ctx.fillText('➤', 968, ch - 128);
  } else if (spec.isCarousel) {
    // Carousel slide edge indicator & pagination dots hint
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    for (let i = 0; i < 4; i++) {
      ctx.globalAlpha = i === 0 ? 0.95 : 0.35;
      ctx.beginPath();
      ctx.arc(cw / 2 - 36 + i * 24, ch - 42, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  ctx.fillStyle = 'rgba(255, 107, 139, 0.92)';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(
    `ZONA SEGURA ${spec.shortLabel.toUpperCase()} (NÃO EXPORTADA)`,
    cw - spec.safeSide - 8,
    spec.safeTop + 34
  );
  ctx.restore();
}

function drawSelectionHandles(ctx: CanvasRenderingContext2D, layer: StudioLayer): void {
  const sc = (layer.scale ?? 100) / 100;
  const hw = (layer.w * sc) / 2;
  const hh = (layer.h * sc) / 2;

  ctx.save();
  ctx.translate(layer.x, layer.y);
  ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);

  // Bounding box
  ctx.strokeStyle = '#845EF7';
  ctx.lineWidth = 4;
  ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);

  // Top rotation stem + handle
  ctx.beginPath();
  ctx.moveTo(0, -hh);
  ctx.lineTo(0, -hh - 54);
  ctx.stroke();

  ctx.fillStyle = '#845EF7';
  ctx.beginPath();
  ctx.arc(0, -hh - 62, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('↻', 0, -hh - 61);

  // 4 corner resize handles
  const corners: Array<[number, number]> = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  corners.forEach(([cx, cy]) => {
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#845EF7';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });

  ctx.restore();
}

// ==================== VECTOR SHAPE LAYER RENDERER ====================
function drawShapeLayer(ctx: CanvasRenderingContext2D, layer: ShapeLayer): void {
  const hw = layer.w / 2;
  const hh = layer.h / 2;
  const fillMode = layer.fillMode || 'solid';
  const strokeW = Math.max(0, layer.strokeWidth ?? 0);

  const getFillStyle = (): string | CanvasGradient => {
    if (fillMode === 'gradient') {
      const grad = ctx.createLinearGradient(-hw, -hh, hw, hh);
      grad.addColorStop(0, layer.fillColor || '#845EF7');
      grad.addColorStop(1, layer.fillColor2 || '#FF6B8B');
      return grad;
    }
    return layer.fillColor || '#845EF7';
  };

  ctx.save();
  if (layer.dashed) {
    ctx.setLineDash([Math.max(10, strokeW * 2.4), Math.max(8, strokeW * 1.6)]);
  }

  if (layer.shapeKind === 'line') {
    const lineW = Math.max(4, strokeW || 6);
    ctx.strokeStyle = fillMode === 'outline' ? layer.strokeColor || '#FFFFFF' : getFillStyle();
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-hw, 0);
    ctx.lineTo(hw, 0);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (layer.shapeKind === 'arrow') {
    const lineW = Math.max(6, strokeW || 10);
    const headLen = Math.min(layer.w * 0.34, Math.max(28, lineW * 3.6));
    const headSpread = Math.min(layer.h * 0.44, headLen * 0.72);
    ctx.strokeStyle = fillMode === 'outline' ? layer.strokeColor || '#FFFFFF' : getFillStyle();
    ctx.lineWidth = lineW;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-hw + lineW, 0);
    ctx.lineTo(hw - lineW, 0);
    ctx.moveTo(hw - lineW - headLen, -headSpread);
    ctx.lineTo(hw - lineW, 0);
    ctx.lineTo(hw - lineW - headLen, headSpread);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Closed path shapes
  ctx.beginPath();
  if (layer.shapeKind === 'circle') {
    ctx.ellipse(0, 0, Math.max(4, hw), Math.max(4, hh), 0, 0, Math.PI * 2);
  } else if (layer.shapeKind === 'star') {
    const spikes = 10;
    const outerR = Math.min(hw, hh);
    const innerR = outerR * 0.62;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  } else if (layer.shapeKind === 'pill' || layer.shapeKind === 'swipe-tag' || layer.shapeKind === 'badge') {
    const r = layer.shapeKind === 'badge' ? Math.min(hw, hh, layer.radius ?? 22) : Math.min(hw, hh);
    roundRectPath(ctx, -hw, -hh, layer.w, layer.h, r);
  } else {
    // rect
    const r = Math.min(hw, hh, Math.max(0, layer.radius ?? 24));
    roundRectPath(ctx, -hw, -hh, layer.w, layer.h, r);
  }

  if (fillMode !== 'outline') {
    ctx.fillStyle = getFillStyle();
    ctx.fill();
  }

  if (strokeW > 0 || fillMode === 'outline') {
    ctx.lineWidth = Math.max(fillMode === 'outline' ? 4 : 0, strokeW);
    ctx.strokeStyle = layer.strokeColor || '#FFFFFF';
    ctx.stroke();
  }

  ctx.setLineDash([]);

  // Optional label text inside pill / badge / swipe-tag / star / rect
  const label = (layer.labelText || '').trim();
  if (label) {
    const textCol = layer.labelColor || '#FFFFFF';
    const fontSize = Math.max(18, Math.min(46, Math.round(layer.h * 0.42)));
    ctx.fillStyle = textCol;
    ctx.font = `800 ${fontSize}px "Montserrat", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (layer.shapeKind === 'swipe-tag') {
      ctx.fillText(label, -18, 1);
      // Integrated crisp arrow on the right
      const ax = hw - 38;
      ctx.strokeStyle = textCol;
      ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.14));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(ax - 18, 0);
      ctx.lineTo(ax + 8, 0);
      ctx.moveTo(ax - 2, -10);
      ctx.lineTo(ax + 8, 0);
      ctx.lineTo(ax - 2, 10);
      ctx.stroke();
    } else {
      ctx.fillText(label, 0, 1);
    }
  }

  ctx.restore();
}

function drawSecondarySelectionBox(ctx: CanvasRenderingContext2D, layer: StudioLayer): void {
  const sc = (layer.scale ?? 100) / 100;
  const hw = (layer.w * sc) / 2;
  const hh = (layer.h * sc) / 2;

  ctx.save();
  ctx.translate(layer.x, layer.y);
  ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);
  ctx.strokeStyle = layer.groupId ? '#10B981' : '#FF6B8B';
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 8]);
  ctx.strokeRect(-hw - 6, -hh - 6, hw * 2 + 12, hh * 2 + 12);
  ctx.restore();
}

// ==================== MAIN RENDER ENTRYPOINT ====================
export interface RenderOptions {
  isExport?: boolean;
  selectedLayerId?: string | null;
  selectedLayerIds?: string[];
  activeGridCellIdx?: number | null;
  showSafeZone?: boolean;
  guides?: SnapGuides;
  activeBrushLayer?: BrushLayer | null;
  brand: BrandKit;
  animTimeSec?: number | null;
  bypassFilters?: boolean;
  canvasFormat?: CanvasFormatId;
}

export function renderStoryCanvas(
  ctx: CanvasRenderingContext2D,
  story: StoryDoc,
  opts: RenderOptions
): void {
  const cw = ctx.canvas.width || CANVAS_W;
  const ch = ctx.canvas.height || CANVAS_H;
  const spec = getCanvasFormatSpec(opts.canvasFormat);
  const isExport = Boolean(opts.isExport);
  const bypassFilters = !isExport && Boolean(opts.bypassFilters);

  const storyDuration = computeStoryDurationSec(story);

  // 0. Story Background (Solid / Linear Gradient / Radial Glow + Editable Patterns)
  drawStoryBackground(ctx, story);

  // 1. Layers
  for (const layer of story.layers) {
    if (!layer.visible) continue;
    ctx.save();
    ctx.globalAlpha = (layer.opacity ?? 100) / 100;
    ctx.globalCompositeOperation = layer.blend || 'source-over';
    applyShadowPreset(ctx, layer);

    const hasUniversalAnim =
      layer.type !== 'sticker' &&
      opts.animTimeSec != null &&
      layer.animation &&
      layer.animation.type !== 'none';

    if (layer.type === 'brush') {
      if (hasUniversalAnim && layer.animation) {
        if (!applyUniversalLayerAnimation(ctx, layer.animation, opts.animTimeSec!, true)) {
          ctx.restore();
          continue;
        }
      }
      drawBrushLayer(ctx, layer);
    } else {
      ctx.translate(layer.x, layer.y);
      ctx.rotate(((layer.rotation || 0) * Math.PI) / 180);
      const sc = (layer.scale ?? 100) / 100;
      ctx.scale(sc, sc);

      if (hasUniversalAnim && layer.animation) {
        if (!applyUniversalLayerAnimation(ctx, layer.animation, opts.animTimeSec!, false)) {
          ctx.restore();
          continue;
        }
      }

      if (layer.type === 'image') {
        drawImageLayer(ctx, layer, story, bypassFilters, opts.animTimeSec, storyDuration);
      } else if (layer.type === 'before-after') {
        drawBeforeAfterLayer(ctx, layer, story, bypassFilters, opts.animTimeSec, storyDuration);
      } else if (layer.type === 'grid') {
        drawGridLayer(
          ctx,
          layer,
          story,
          opts.activeGridCellIdx ?? null,
          opts.selectedLayerId === layer.id,
          isExport,
          bypassFilters
        );
      } else if (layer.type === 'widget') {
        drawWidgetLayer(ctx, layer, opts.brand);
      } else if (layer.type === 'sticker') {
        drawStickerTextLayer(ctx, layer, opts.animTimeSec);
      } else if (layer.type === 'shape') {
        drawShapeLayer(ctx, layer);
      }
    }
    ctx.restore();
  }

  if (!bypassFilters) {
    // 2. Reading Scrims (Top & Bottom Gradients)
    if (story.filter.scrimTop > 0) {
      ctx.save();
      const tg = ctx.createLinearGradient(0, 0, 0, ch * 0.36);
      tg.addColorStop(0, `rgba(0,0,0,${(story.filter.scrimTop / 100) * 0.82})`);
      tg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = tg;
      ctx.fillRect(0, 0, cw, ch * 0.36);
      ctx.restore();
    }
    if (story.filter.scrimBottom > 0) {
      ctx.save();
      const bg = ctx.createLinearGradient(0, ch * 0.64, 0, ch);
      bg.addColorStop(0, 'rgba(0,0,0,0)');
      bg.addColorStop(1, `rgba(0,0,0,${(story.filter.scrimBottom / 100) * 0.85})`);
      ctx.fillStyle = bg;
      ctx.fillRect(0, ch * 0.64, cw, ch * 0.36);
      ctx.restore();
    }

    // 3. Vignette (preset + manual)
    const preset = FILTER_PRESETS.find((x) => x.id === story.filter.preset) || FILTER_PRESETS[0];
    const totalVig = Math.min(100, story.filter.vignette + Math.round(preset.vig * (story.filter.intensity / 100)));
    if (totalVig > 0) {
      ctx.save();
      const vg = ctx.createRadialGradient(
        cw / 2,
        ch / 2,
        cw * 0.28,
        cw / 2,
        ch / 2,
        Math.max(cw, ch) * 0.68
      );
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, `rgba(0,0,0,${(totalVig / 100) * 0.82})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, cw, ch);
      ctx.restore();
    }

    // 4. Gobo Shadows
    drawGoboOverlay(ctx, story);

    // 5. Analog Effects (60fps cached Film Grain + Film Dust + Light Leaks + Soft Bloom)
    if (story.effects.softBloom && story.effects.softBloomAmount > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = (story.effects.softBloomAmount / 100) * 0.38;
      const bloom = ctx.createRadialGradient(cw * 0.5, ch * 0.42, 40, cw * 0.5, ch * 0.42, 840);
      bloom.addColorStop(0, 'rgba(255,244,230,0.88)');
      bloom.addColorStop(0.55, 'rgba(244,180,210,0.35)');
      bloom.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, cw, ch);
      ctx.restore();
    }

    if (story.effects.lightLeak && story.effects.lightLeakAmount > 0) {
      const leakStyle: LightLeakStyle = story.effects.lightLeakStyle || 'warm';
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = story.effects.lightLeakAmount / 100;

      if (leakStyle === 'prism') {
        const lg = ctx.createLinearGradient(0, 0, cw, ch * 0.65);
        lg.addColorStop(0, 'rgba(56, 189, 248, 0.52)');
        lg.addColorStop(0.35, 'rgba(168, 85, 247, 0.42)');
        lg.addColorStop(0.68, 'rgba(244, 63, 94, 0.32)');
        lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, cw, ch);
      } else if (leakStyle === 'rose') {
        const lg = ctx.createRadialGradient(cw * 0.14, ch * 0.18, 20, cw * 0.2, ch * 0.24, 880);
        lg.addColorStop(0, 'rgba(255, 107, 139, 0.68)');
        lg.addColorStop(0.5, 'rgba(192, 132, 252, 0.32)');
        lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, cw, ch);
        const lg2 = ctx.createRadialGradient(cw * 0.9, ch * 0.85, 20, cw * 0.84, ch * 0.82, 620);
        lg2.addColorStop(0, 'rgba(251, 113, 133, 0.45)');
        lg2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg2;
        ctx.fillRect(0, 0, cw, ch);
      } else if (leakStyle === 'vintage') {
        const lg = ctx.createLinearGradient(0, 0, cw * 0.45, 0);
        lg.addColorStop(0, 'rgba(234, 88, 12, 0.65)');
        lg.addColorStop(0.42, 'rgba(245, 158, 11, 0.35)');
        lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, cw, ch);
      } else {
        const lg = ctx.createRadialGradient(cw * 0.88, ch * 0.14, 30, cw * 0.82, ch * 0.2, 900);
        lg.addColorStop(0, 'rgba(255, 130, 75, 0.65)');
        lg.addColorStop(0.45, 'rgba(236, 72, 153, 0.32)');
        lg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(0, 0, cw, ch);
        const lg2 = ctx.createRadialGradient(cw * 0.08, ch * 0.88, 20, cw * 0.12, ch * 0.84, 640);
        lg2.addColorStop(0, 'rgba(251, 191, 36, 0.45)');
        lg2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lg2;
        ctx.fillRect(0, 0, cw, ch);
      }
      ctx.restore();
    }

    if (story.effects.grain && story.effects.grainAmount > 0) {
      const grainType: GrainStyle = story.effects.grainType || 'mono';
      const grainSize = Math.max(0.8, Math.min(3.0, story.effects.grainSize ?? 1.25));
      ctx.save();
      ctx.globalCompositeOperation = grainType === 'soft' ? 'soft-light' : 'overlay';
      ctx.globalAlpha = (story.effects.grainAmount / 100) * (grainType === 'soft' ? 0.5 : 0.38);
      const pat = ctx.createPattern(getGrainTile(grainType), 'repeat');
      if (pat) {
        if (typeof DOMMatrix !== 'undefined' && typeof pat.setTransform === 'function') {
          const frameStep = opts.animTimeSec != null ? Math.floor(opts.animTimeSec * 18) : 0;
          const ox = frameStep ? (frameStep * 97) % 256 : 0;
          const oy = frameStep ? (frameStep * 151) % 256 : 0;
          pat.setTransform(new DOMMatrix().translate(ox, oy).scale(grainSize, grainSize));
        }
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, cw, ch);
      }
      ctx.restore();
    }

    if (story.effects.filmDust && (story.effects.filmDustAmount ?? 50) > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = ((story.effects.filmDustAmount ?? 50) / 100) * 0.65;
      const dustPat = ctx.createPattern(getFilmDustTile(), 'repeat');
      if (dustPat) {
        ctx.fillStyle = dustPat;
        ctx.fillRect(0, 0, cw, ch);
      }
      ctx.restore();
    }

    // 5.5 Story Frame Overlay (Molduras StoryLabs)
    if (story.frame && story.frame !== 'none') {
      drawStoryFrameOverlay(ctx, story.frame, opts.brand.handle);
    }
  }

  // 5.8 Dynamic Synced Reels Captions Overlay (Live in Editor, IG Preview & HD Video Export)
  if (story.reelsCaptions?.enabled && story.reelsCaptions.cues.length > 0) {
    drawReelsCaptionsOverlay(ctx, story, opts.animTimeSec ?? null, cw, ch);
  }

  // 6. Active Brush stroke during drag
  if (!isExport && opts.activeBrushLayer) {
    drawBrushLayer(ctx, opts.activeBrushLayer);
  }

  // 7. Editor-only Overlays (Safe Zone, Snap Guides, Handles)
  if (!isExport) {
    if (opts.showSafeZone) {
      drawInstagramSafeZone(ctx, opts.brand.handle, opts.canvasFormat);
    }

    if (opts.guides) {
      const g = opts.guides;
      ctx.save();
      ctx.strokeStyle = '#845EF7';
      ctx.lineWidth = 3;
      ctx.setLineDash([14, 10]);
      if (g.vCenter) {
        ctx.beginPath();
        ctx.moveTo(cw / 2, 0);
        ctx.lineTo(cw / 2, ch);
        ctx.stroke();
      }
      if (g.hCenter) {
        ctx.beginPath();
        ctx.moveTo(0, ch / 2);
        ctx.lineTo(cw, ch / 2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#FF6B8B';
      if (g.safeLeft) {
        ctx.beginPath();
        ctx.moveTo(spec.safeSide, 0);
        ctx.lineTo(spec.safeSide, ch);
        ctx.stroke();
      }
      if (g.safeRight) {
        ctx.beginPath();
        ctx.moveTo(cw - spec.safeSide, 0);
        ctx.lineTo(cw - spec.safeSide, ch);
        ctx.stroke();
      }
      if (g.safeTop) {
        ctx.beginPath();
        ctx.moveTo(0, spec.safeTop);
        ctx.lineTo(cw, spec.safeTop);
        ctx.stroke();
      }
      if (g.safeBottom) {
        ctx.beginPath();
        ctx.moveTo(0, ch - spec.safeBottom);
        ctx.lineTo(cw, ch - spec.safeBottom);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Secondary selection / Group member outlines
    if (opts.selectedLayerIds && opts.selectedLayerIds.length > 0) {
      for (const sid of opts.selectedLayerIds) {
        if (sid === opts.selectedLayerId) continue;
        const peer = story.layers.find((l) => l.id === sid && l.visible);
        if (peer && peer.type !== 'brush') {
          drawSecondarySelectionBox(ctx, peer);
        }
      }
    }

    if (opts.selectedLayerId) {
      const sel = story.layers.find((l) => l.id === opts.selectedLayerId && l.visible);
      if (sel && sel.type !== 'brush') {
        drawSelectionHandles(ctx, sel);
      }
    }
  }
}

// ==================== ISOLATED LAYER AUTO-TRIM PNG EXPORTER ====================
export function trimTransparentCanvas(source: HTMLCanvasElement, padding = 16): HTMLCanvasElement {
  const sCtx = source.getContext('2d');
  if (!sCtx) return source;
  const { width, height } = source;
  const data = sCtx.getImageData(0, 0, width, height).data;

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha > 4) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) return source;

  const cropX = Math.max(0, minX - padding);
  const cropY = Math.max(0, minY - padding);
  const cropW = Math.min(width - cropX, maxX - minX + 1 + padding * 2);
  const cropH = Math.min(height - cropY, maxY - minY + 1 + padding * 2);

  const out = document.createElement('canvas');
  out.width = Math.max(1, cropW);
  out.height = Math.max(1, cropH);
  const oCtx = out.getContext('2d');
  if (oCtx) {
    oCtx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
  }
  return out;
}

export function renderIsolatedLayerCanvas(
  layer: StudioLayer,
  story: StoryDoc,
  brand: BrandKit,
  canvasFormat?: CanvasFormatId
): HTMLCanvasElement {
  const spec = getCanvasFormatSpec(canvasFormat);
  const off = document.createElement('canvas');
  off.width = spec.width;
  off.height = spec.height;
  const oCtx = off.getContext('2d');
  if (!oCtx) return off;

  oCtx.save();
  oCtx.globalAlpha = (layer.opacity ?? 100) / 100;
  applyShadowPreset(oCtx, layer);

  if (layer.type === 'brush') {
    drawBrushLayer(oCtx, layer);
  } else {
    oCtx.translate(layer.x, layer.y);
    oCtx.rotate(((layer.rotation || 0) * Math.PI) / 180);
    const sc = (layer.scale ?? 100) / 100;
    oCtx.scale(sc, sc);
    if (layer.type === 'image') drawImageLayer(oCtx, layer, story);
    else if (layer.type === 'before-after') drawBeforeAfterLayer(oCtx, layer, story);
    else if (layer.type === 'grid') drawGridLayer(oCtx, layer, story, null, false, true);
    else if (layer.type === 'widget') drawWidgetLayer(oCtx, layer, brand);
    else if (layer.type === 'sticker') drawStickerTextLayer(oCtx, layer);
    else if (layer.type === 'shape') drawShapeLayer(oCtx, layer);
  }
  oCtx.restore();

  return trimTransparentCanvas(off, 24);
}

// ==================== EYEDROPPER PIXEL SAMPLER ====================
export function sampleStoryPixelHex(
  story: StoryDoc,
  brand: BrandKit,
  canvasX: number,
  canvasY: number,
  canvasFormat?: CanvasFormatId
): string {
  const spec = getCanvasFormatSpec(canvasFormat);
  const off = document.createElement('canvas');
  off.width = spec.width;
  off.height = spec.height;
  const oCtx = off.getContext('2d');
  if (!oCtx) return '#FFFFFF';
  renderStoryCanvas(oCtx, story, { isExport: true, brand, canvasFormat });
  const px = Math.max(0, Math.min(spec.width - 1, Math.round(canvasX)));
  const py = Math.max(0, Math.min(spec.height - 1, Math.round(canvasY)));
  const d = oCtx.getImageData(px, py, 1, 1).data;
  const toHex = (v: number) => v.toString(16).padStart(2, '0');
  return `#${toHex(d[0])}${toHex(d[1])}${toHex(d[2])}`.toUpperCase();
}

// ==================== UNIVERSAL LAYER ANIMATIONS & STORY TRANSITIONS ====================
function applyUniversalLayerAnimation(
  ctx: CanvasRenderingContext2D,
  anim: LayerAnimationConfig,
  animTimeSec: number,
  isBrush: boolean
): boolean {
  const delay = Math.max(0, anim.delay || 0);
  const duration = Math.max(0.25, anim.duration || 1.0);
  const elapsed = animTimeSec - delay;
  if (elapsed < 0) return false;

  const p = Math.max(0, Math.min(1, elapsed / duration));
  const t = anim.type;

  if (t === 'fade') {
    const e = easeOutCubic(p);
    ctx.globalAlpha *= e;
    if (!isBrush) ctx.translate(0, (1 - e) * 24);
  } else if (t === 'pop') {
    const alphaP = Math.min(1, p / 0.28);
    const sc = Math.max(0.01, easeOutBack(p));
    ctx.globalAlpha *= alphaP;
    if (!isBrush) ctx.scale(sc, sc);
  } else if (t === 'slide-up') {
    const e = easeOutQuint(p);
    ctx.globalAlpha *= Math.min(1, p / 0.45);
    ctx.translate(0, (1 - e) * 160);
  } else if (t === 'slide-left') {
    const e = easeOutQuint(p);
    ctx.globalAlpha *= Math.min(1, p / 0.4);
    ctx.translate((1 - e) * 180, 0);
  } else if (t === 'zoom-in') {
    const e = easeOutCubic(p);
    const sc = 0.72 + e * 0.28;
    ctx.globalAlpha *= Math.min(1, p / 0.35);
    if (!isBrush) ctx.scale(sc, sc);
  } else if (t === 'bounce') {
    const e = easeOutBounce(p);
    ctx.globalAlpha *= Math.min(1, p / 0.25);
    ctx.translate(0, (1 - e) * -170);
  } else {
    const e = easeOutCubic(p);
    ctx.globalAlpha *= e;
  }

  return true;
}

function drawReelsCaptionsOverlay(
  ctx: CanvasRenderingContext2D,
  story: StoryDoc,
  animTimeSec: number | null,
  cw: number,
  ch: number
): void {
  const cfg = story.reelsCaptions;
  if (!cfg || !cfg.enabled || !cfg.cues.length) return;

  // When playing or scrubbing, select the active cue at animTimeSec; when static in editor, preview first cue
  const isLiveTime = animTimeSec != null;
  const activeCue = isLiveTime
    ? cfg.cues.find((c) => animTimeSec >= c.startSec && animTimeSec <= c.endSec)
    : cfg.cues[0];
  if (!activeCue || !activeCue.text.trim()) return;

  const words = activeCue.text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return;

  const span = Math.max(0.25, activeCue.endSec - activeCue.startSec);
  const progress = isLiveTime
    ? Math.max(0, Math.min(0.999, (animTimeSec - activeCue.startSec) / span))
    : 0.35;
  const activeWordIdx = Math.floor(progress * words.length);

  const fontSize = Math.max(32, Math.min(84, cfg.fontSize || 54));
  const yCenter = Math.round((Math.max(15, Math.min(88, cfg.yPercent || 74)) / 100) * ch);
  const accent = cfg.accentColor || '#FACC15';
  const maxLineW = cw * 0.84;

  ctx.save();
  ctx.font = `900 ${fontSize}px "Montserrat", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  // Wrap words into clean balanced lines
  interface WordItem {
    text: string;
    idx: number;
    w: number;
  }
  const spaceW = ctx.measureText(' ').width * 1.1;
  const wordItems: WordItem[] = words.map((w, idx) => ({
    text: cfg.style === 'editorial-pill' ? w : w.toUpperCase(),
    idx,
    w: ctx.measureText(cfg.style === 'editorial-pill' ? w : w.toUpperCase()).width,
  }));

  const lines: WordItem[][] = [];
  let curLine: WordItem[] = [];
  let curW = 0;
  for (const item of wordItems) {
    const addW = curLine.length > 0 ? spaceW + item.w : item.w;
    if (curLine.length > 0 && curW + addW > maxLineW) {
      lines.push(curLine);
      curLine = [item];
      curW = item.w;
    } else {
      curLine.push(item);
      curW += addW;
    }
  }
  if (curLine.length > 0) lines.push(curLine);

  const lineH = Math.round(fontSize * 1.32);
  const totalH = lines.length * lineH;
  const lineWidths = lines.map(
    (ln) => ln.reduce((acc, it) => acc + it.w, 0) + Math.max(0, ln.length - 1) * spaceW
  );
  const widestLine = Math.max(...lineWidths, 120);

  // Container backing for box-bold and editorial-pill
  if (cfg.style === 'box-bold') {
    ctx.fillStyle = 'rgba(7, 10, 20, 0.78)';
    roundRectPath(ctx, cw / 2 - widestLine / 2 - 38, yCenter - totalH / 2 - 22, widestLine + 76, totalH + 44, 26);
    ctx.fill();
  } else if (cfg.style === 'editorial-pill') {
    ctx.fillStyle = 'rgba(250, 246, 238, 0.92)';
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 8;
    roundRectPath(ctx, cw / 2 - widestLine / 2 - 42, yCenter - totalH / 2 - 22, widestLine + 84, totalH + 44, 999);
    ctx.fill();
    ctx.shadowColor = 'transparent';
  }

  lines.forEach((ln, lineIdx) => {
    const lw = lineWidths[lineIdx];
    let x = cw / 2 - lw / 2;
    const y = yCenter - totalH / 2 + lineIdx * lineH + lineH / 2;

    ln.forEach((item) => {
      const isSpoken = item.idx === activeWordIdx;

      if (cfg.style === 'karaoke-pop') {
        ctx.save();
        ctx.translate(x + item.w / 2, y);
        if (isSpoken) ctx.scale(1.12, 1.12);
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(8, Math.round(fontSize * 0.2));
        ctx.strokeStyle = '#070A13';
        ctx.shadowColor = 'rgba(0,0,0,0.65)';
        ctx.shadowBlur = 14;
        ctx.strokeText(item.text, -item.w / 2, 0);
        ctx.fillStyle = isSpoken ? accent : '#FFFFFF';
        ctx.fillText(item.text, -item.w / 2, 0);
        ctx.restore();
      } else if (cfg.style === 'box-bold') {
        if (isSpoken) {
          ctx.save();
          ctx.fillStyle = accent;
          roundRectPath(ctx, x - 12, y - fontSize * 0.56, item.w + 24, fontSize * 1.12, 14);
          ctx.fill();
          ctx.restore();
        }
        ctx.fillStyle = isSpoken ? '#070A13' : '#FFFFFF';
        ctx.fillText(item.text, x, y);
      } else if (cfg.style === 'neon-reels') {
        ctx.save();
        ctx.shadowColor = isSpoken ? accent : 'rgba(0,0,0,0.75)';
        ctx.shadowBlur = isSpoken ? 32 : 12;
        if (isSpoken) {
          ctx.strokeStyle = accent;
          ctx.lineWidth = 4;
          ctx.strokeText(item.text, x, y);
        }
        ctx.fillStyle = isSpoken ? '#FFFFFF' : 'rgba(255,255,255,0.78)';
        ctx.fillText(item.text, x, y);
        ctx.restore();
      } else {
        // editorial-pill
        ctx.fillStyle = isSpoken ? accent : '#0F172A';
        ctx.fillText(item.text, x, y);
      }

      x += item.w + spaceW;
    });
  });

  ctx.restore();
}

export function computeStoryDurationSec(story: StoryDoc): number {
  if (typeof story.durationSec === 'number' && story.durationSec >= 2.0) {
    return Math.min(15, story.durationSec);
  }
  let maxAnimEnd = 0;
  for (const layer of story.layers) {
    if (layer.visible && layer.animation && layer.animation.type !== 'none') {
      const end = (layer.animation.delay || 0) + (layer.animation.duration || 1.0);
      if (end > maxAnimEnd) maxAnimEnd = end;
    }
  }
  if (story.reelsCaptions?.enabled && story.reelsCaptions.cues.length > 0) {
    for (const cue of story.reelsCaptions.cues) {
      if (cue.endSec > maxAnimEnd) maxAnimEnd = cue.endSec;
    }
  }
  return maxAnimEnd > 0 ? Math.max(4.5, maxAnimEnd + 0.8) : 5.0;
}

let cachedTransA: HTMLCanvasElement | null = null;
let cachedTransB: HTMLCanvasElement | null = null;

function getTransitionBuffers(cw: number, ch: number): [HTMLCanvasElement, HTMLCanvasElement] {
  if (!cachedTransA) cachedTransA = document.createElement('canvas');
  if (!cachedTransB) cachedTransB = document.createElement('canvas');
  if (cachedTransA.width !== cw || cachedTransA.height !== ch) {
    cachedTransA.width = cw;
    cachedTransA.height = ch;
  }
  if (cachedTransB.width !== cw || cachedTransB.height !== ch) {
    cachedTransB.width = cw;
    cachedTransB.height = ch;
  }
  return [cachedTransA, cachedTransB];
}

export function renderStoryTransitionFrame(
  ctx: CanvasRenderingContext2D,
  fromStory: StoryDoc,
  toStory: StoryDoc,
  transition: StoryTransitionType,
  progress01: number,
  brand: BrandKit,
  fromTimeSec: number | null,
  toTimeSec: number | null,
  canvasFormat?: CanvasFormatId
): void {
  const cw = ctx.canvas.width || CANVAS_W;
  const ch = ctx.canvas.height || CANVAS_H;
  const p = Math.max(0, Math.min(1, progress01));
  if (transition === 'none' || p >= 0.999) {
    renderStoryCanvas(ctx, toStory, { isExport: true, brand, animTimeSec: toTimeSec, canvasFormat });
    return;
  }
  if (p <= 0.001) {
    renderStoryCanvas(ctx, fromStory, { isExport: true, brand, animTimeSec: fromTimeSec, canvasFormat });
    return;
  }

  const [bufA, bufB] = getTransitionBuffers(cw, ch);
  const ctxA = bufA.getContext('2d');
  const ctxB = bufB.getContext('2d');
  if (!ctxA || !ctxB) {
    renderStoryCanvas(ctx, toStory, { isExport: true, brand, animTimeSec: toTimeSec, canvasFormat });
    return;
  }

  renderStoryCanvas(ctxA, fromStory, { isExport: true, brand, animTimeSec: fromTimeSec, canvasFormat });
  renderStoryCanvas(ctxB, toStory, { isExport: true, brand, animTimeSec: toTimeSec, canvasFormat });

  const e = easeOutCubic(p);

  ctx.save();
  ctx.clearRect(0, 0, cw, ch);

  if (transition === 'fade') {
    ctx.drawImage(bufA, 0, 0);
    ctx.globalAlpha = e;
    ctx.drawImage(bufB, 0, 0);
  } else if (transition === 'slide-left') {
    const offset = Math.round(e * cw);
    ctx.drawImage(bufA, -offset * 0.45, 0);
    ctx.fillStyle = `rgba(0,0,0,${e * 0.35})`;
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(bufB, cw - offset, 0);
  } else if (transition === 'zoom') {
    const scaleOut = 1 + e * 0.14;
    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.scale(scaleOut, scaleOut);
    ctx.globalAlpha = 1 - e;
    ctx.drawImage(bufA, -cw / 2, -ch / 2);
    ctx.restore();

    const scaleIn = 0.9 + e * 0.1;
    ctx.save();
    ctx.translate(cw / 2, ch / 2);
    ctx.scale(scaleIn, scaleIn);
    ctx.globalAlpha = e;
    ctx.drawImage(bufB, -cw / 2, -ch / 2);
    ctx.restore();
  } else if (transition === 'wipe-up') {
    ctx.drawImage(bufA, 0, 0);
    const revealY = Math.round(ch * (1 - e));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, revealY, cw, ch - revealY);
    ctx.clip();
    ctx.drawImage(bufB, 0, 0);
    ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fillRect(0, revealY - 2, cw, 4);
  }

  ctx.restore();
}

