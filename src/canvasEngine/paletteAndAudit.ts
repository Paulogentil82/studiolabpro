import { assetStore } from '../storage/indexedDB';
import {
  BrandKit,
  CanvasFormatId,
  getCanvasFormatSpec,
  ProjectCaptionData,
  StickerTextLayer,
  StoryDoc,
} from '../types/studio';

// ==================== COLOR / WCAG CONTRAST UTILITIES ====================
function parseHexRgb(hex: string | undefined): [number, number, number] | null {
  if (!hex || typeof hex !== 'string') return null;
  const clean = hex.trim().replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return null;
    return [r, g, b];
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

function relativeLuminance(rgb: [number, number, number]): number {
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function computeContrastRatio(hexA: string, hexB: string): number {
  const a = parseHexRgb(hexA);
  const b = parseHexRgb(hexB);
  if (!a || !b) return 7;
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

// ==================== SMART PHOTO PALETTE EXTRACTOR ====================
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return [h * 360, s, l];
}

function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11);
}

/**
 * Extracts 5 distinct, harmonious, designer-grade colors from any HTMLImageElement or HTMLCanvasElement.
 * Prioritizes vibrant mid-tones plus balanced dark/light anchors so the resulting Brand Kit is immediately usable.
 */
export function extractSmartPaletteFromSource(
  source: HTMLImageElement | HTMLCanvasElement
): [string, string, string, string, string] {
  const fallback: [string, string, string, string, string] = [
    '#845EF7',
    '#FF6B8B',
    '#0F172A',
    '#FDF6EC',
    '#F59E0B',
  ];

  const off = document.createElement('canvas');
  const size = 72;
  off.width = size;
  off.height = size;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) return fallback;

  try {
    ctx.drawImage(source, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data;

    interface Bucket {
      rSum: number;
      gSum: number;
      bSum: number;
      count: number;
      satSum: number;
      lumSum: number;
    }

    const buckets = new Map<string, Bucket>();
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 180) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Quantize to 24-level steps
      const qr = Math.floor(r / 24);
      const qg = Math.floor(g / 24);
      const qb = Math.floor(b / 24);
      const key = `${qr},${qg},${qb}`;
      const [, sat, lum] = rgbToHsl(r, g, b);
      const existing = buckets.get(key);
      if (existing) {
        existing.rSum += r;
        existing.gSum += g;
        existing.bSum += b;
        existing.count += 1;
        existing.satSum += sat;
        existing.lumSum += lum;
      } else {
        buckets.set(key, {
          rSum: r,
          gSum: g,
          bSum: b,
          count: 1,
          satSum: sat,
          lumSum: lum,
        });
      }
    }

    const candidates = Array.from(buckets.values()).map((b) => {
      const rgb: [number, number, number] = [
        b.rSum / b.count,
        b.gSum / b.count,
        b.bSum / b.count,
      ];
      const avgSat = b.satSum / b.count;
      const avgLum = b.lumSum / b.count;
      // Favor dominant + rich colors without ignoring nice neutrals
      const vibrancyBonus = avgLum > 0.14 && avgLum < 0.88 ? 1 + avgSat * 2.2 : 0.75;
      return {
        rgb,
        hex: rgbToHex(rgb[0], rgb[1], rgb[2]),
        count: b.count,
        score: b.count * vibrancyBonus,
        lum: avgLum,
      };
    });

    candidates.sort((a, b) => b.score - a.score);

    const picked: Array<{ rgb: [number, number, number]; hex: string; lum: number }> = [];
    for (const c of candidates) {
      if (picked.length >= 5) break;
      if (picked.every((p) => colorDistance(p.rgb, c.rgb) >= 34)) {
        picked.push({ rgb: c.rgb, hex: c.hex, lum: c.lum });
      }
    }

    // Relax threshold if fewer than 5 colors found (e.g. minimalist/monochrome photos)
    if (picked.length < 5) {
      for (const c of candidates) {
        if (picked.length >= 5) break;
        if (picked.every((p) => colorDistance(p.rgb, c.rgb) >= 16)) {
          picked.push({ rgb: c.rgb, hex: c.hex, lum: c.lum });
        }
      }
    }

    while (picked.length < 5) {
      const fHex = fallback[picked.length];
      picked.push({ rgb: parseHexRgb(fHex) || [132, 94, 247], hex: fHex, lum: 0.5 });
    }

    return [
      picked[0].hex,
      picked[1].hex,
      picked[2].hex,
      picked[3].hex,
      picked[4].hex,
    ];
  } catch {
    return fallback;
  }
}

export async function extractSmartPaletteFromAssetId(
  assetId: string
): Promise<[string, string, string, string, string] | null> {
  const existing = assetStore.getImage(assetId);
  if (existing && existing.complete && existing.naturalWidth > 0) {
    return extractSmartPaletteFromSource(existing);
  }
  const dataUrl = assetStore.getDataUrl(assetId);
  if (!dataUrl) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(extractSmartPaletteFromSource(img));
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

// ==================== PRE-EXPORT CONTRAST & QUALITY AUDIT ENGINE ====================
export type AuditSeverity = 'pass' | 'warn' | 'fail';

export interface StoryAuditCheck {
  id: string;
  label: string;
  detail: string;
  severity: AuditSeverity;
  fixAction?: 'fix-contrast' | 'fix-safe-zone' | 'show-safe-zone' | 'open-captions';
  fixLabel?: string;
}

export interface StoryAuditReport {
  score: number; // 0 to 100
  checks: StoryAuditCheck[];
  passCount: number;
  warnCount: number;
  failCount: number;
}

function getEffectiveStoryBgHex(story: StoryDoc): string {
  if (story.bgConfig?.color1) return story.bgConfig.color1;
  return story.bg || '#111827';
}

export function runStoryAudit(
  story: StoryDoc,
  canvasFormat: CanvasFormatId,
  brand: BrandKit,
  captionData: ProjectCaptionData
): StoryAuditReport {
  const spec = getCanvasFormatSpec(canvasFormat);
  const checks: StoryAuditCheck[] = [];
  const visibleLayers = story.layers.filter((l) => l.visible);
  const textLayers = visibleLayers.filter(
    (l): l is StickerTextLayer => l.type === 'sticker' && l.text.trim().length > 0
  );
  const hasPhotoBg = visibleLayers.some(
    (l) => (l.type === 'image' || l.type === 'grid') && l.w * (l.scale / 100) >= spec.width * 0.7
  );

  // 1. Contrast check (WCAG AA on text layers)
  const bgHex = getEffectiveStoryBgHex(story);
  const lowContrastTexts: string[] = [];

  for (const t of textLayers) {
    // Pill and Highlight have their own solid backing color (color2)
    const backingHex =
      t.effect === 'pill' || t.effect === 'highlight'
        ? t.color2 || '#FFFFFF'
        : hasPhotoBg
        ? null // photo backing depends on scrims/shadow/outline
        : bgHex;

    if (backingHex) {
      const ratio = computeContrastRatio(t.color || '#FFFFFF', backingHex);
      const minRequired = t.fontSize >= 44 ? 3.0 : 4.5;
      if (ratio < minRequired && t.outlineWidth < 4 && t.shadowPreset === 'none') {
        lowContrastTexts.push(`"${t.text.slice(0, 18)}" (${ratio.toFixed(1)}:1)`);
      }
    } else if (hasPhotoBg) {
      // On top of full-bleed photos, text should have shadow, outline, scrim, pill, highlight, or neon
      const hasLegibilityAid =
        t.shadowPreset !== 'none' ||
        t.outlineWidth >= 3 ||
        (t.neonGlow ?? 0) >= 10 ||
        t.effect === 'neon' ||
        t.effect === 'diecut' ||
        t.effect === 'extrude' ||
        story.filter.scrimTop >= 20 ||
        story.filter.scrimBottom >= 20;
      if (!hasLegibilityAid) {
        lowContrastTexts.push(`"${t.text.slice(0, 18)}" sobre foto`);
      }
    }
  }

  if (textLayers.length === 0) {
    checks.push({
      id: 'contrast',
      label: 'Contraste & Leitura',
      detail: 'Nenhuma camada de texto para validar contraste.',
      severity: 'pass',
    });
  } else if (lowContrastTexts.length === 0) {
    checks.push({
      id: 'contrast',
      label: 'Contraste & Leitura (WCAG)',
      detail: `Todos os ${textLayers.length} textos têm contraste e separação adequados.`,
      severity: 'pass',
    });
  } else {
    checks.push({
      id: 'contrast',
      label: 'Contraste Baixo Detectado',
      detail: `Melhore leitura em: ${lowContrastTexts.slice(0, 2).join(', ')}.`,
      severity: 'warn',
      fixAction: 'fix-contrast',
      fixLabel: 'Corrigir Contraste',
    });
  }

  // 2. Instagram Safe Zone Check
  const outOfSafeZone: string[] = [];
  for (const l of visibleLayers) {
    if (l.type === 'brush') continue;
    // Skip full-bleed background images/grids
    const effW = l.w * ((l.scale ?? 100) / 100);
    const effH = l.h * ((l.scale ?? 100) / 100);
    if ((l.type === 'image' || l.type === 'grid') && effW >= spec.width * 0.85 && effH >= spec.height * 0.75) {
      continue;
    }
    const topEdge = l.y - effH / 2;
    const bottomEdge = l.y + effH / 2;
    if (topEdge < spec.safeTop - 25 || bottomEdge > spec.height - spec.safeBottom + 25) {
      outOfSafeZone.push(l.name);
    }
  }

  if (outOfSafeZone.length === 0) {
    checks.push({
      id: 'safe-zone',
      label: 'Zona Segura do Instagram',
      detail: `Elementos principais respeitam as margens de ${spec.shortLabel}.`,
      severity: 'pass',
    });
  } else {
    checks.push({
      id: 'safe-zone',
      label: 'Fora da Zona Segura',
      detail: `${outOfSafeZone.slice(0, 2).join(', ')} pode ficar sob ícones do IG.`,
      severity: 'warn',
      fixAction: 'fix-safe-zone',
      fixLabel: 'Ajustar Posição',
    });
  }

  // 3. Minimum Typography Legibility Size
  const tinyTexts = textLayers.filter((t) => t.fontSize * ((t.scale ?? 100) / 100) < 24);
  if (tinyTexts.length === 0) {
    checks.push({
      id: 'font-size',
      label: 'Tamanho da Tipografia',
      detail: 'Textos legíveis em telas móveis (≥ 24px em HD).',
      severity: 'pass',
    });
  } else {
    checks.push({
      id: 'font-size',
      label: 'Texto Muito Pequeno',
      detail: `${tinyTexts.length} camada(s) abaixo de 24px podem dificultar leitura no celular.`,
      severity: 'warn',
    });
  }

  // 4. Content & Brand Presence
  const hasLayers = visibleLayers.length > 0;
  if (!hasLayers) {
    checks.push({
      id: 'empty',
      label: 'Canvas Vazio',
      detail: 'Adicione uma foto, modelo ou texto antes de exportar.',
      severity: 'fail',
    });
  } else {
    checks.push({
      id: 'content',
      label: `Resolução HD (${spec.width}×${spec.height})`,
      detail: `${visibleLayers.length} camada(s) visível(is) · @${(brand.handle || 'marca').replace(/^@/, '')}`,
      severity: 'pass',
    });
  }

  // 5. Caption & Hashtags Readiness (Informative bonus)
  const hasCaption = captionData.caption.trim().length > 0 || captionData.hashtags.trim().length > 0;
  checks.push({
    id: 'caption',
    label: 'Legenda & Hashtags',
    detail: hasCaption
      ? 'Legenda pronta no Planejador para copiar ao publicar.'
      : 'Nenhuma legenda salva para este projeto ainda.',
    severity: hasCaption ? 'pass' : 'warn',
    fixAction: hasCaption ? undefined : 'open-captions',
    fixLabel: hasCaption ? undefined : 'Escrever',
  });

  const passCount = checks.filter((c) => c.severity === 'pass').length;
  const warnCount = checks.filter((c) => c.severity === 'warn').length;
  const failCount = checks.filter((c) => c.severity === 'fail').length;
  const score = Math.max(
    0,
    Math.min(100, Math.round(((passCount * 1 + warnCount * 0.45) / Math.max(1, checks.length)) * 100))
  );

  return { score, checks, passCount, warnCount, failCount };
}
