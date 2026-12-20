import {
  BrandKit,
  DemoPhotoItem,
  GridLayer,
  ImageLayer,
  StickerTextLayer,
  StoryDoc,
  TextEffectStyle,
  WidgetLayer,
} from '../types/studio';
import { CANVAS_H, CANVAS_W, renderIsolatedLayerCanvas, trimTransparentCanvas } from './renderer';

export function createDefaultStory(name = 'Story 1'): StoryDoc {
  return {
    id: `story_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    bg: '#0E1322',
    layers: [],
    filter: {
      preset: 'original',
      intensity: 100,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      temperature: 0,
      vignette: 0,
      scrimTop: 0,
      scrimBottom: 0,
    },
    gobo: {
      type: 'none',
      opacity: 45,
      blur: 18,
      rotation: -14,
    },
    effects: {
      grain: false,
      grainAmount: 50,
      lightLeak: false,
      lightLeakAmount: 65,
      softBloom: false,
      softBloomAmount: 50,
    },
  };
}

export type BuiltInTemplateId = 'rotina' | 'antes-depois' | 'look' | 'polaroid' | 'informativo';

export interface BuiltInTemplateMeta {
  id: BuiltInTemplateId;
  title: string;
  subtitle: string;
  accentFrom: string;
  accentTo: string;
}

export const BUILTIN_TEMPLATES: BuiltInTemplateMeta[] = [
  {
    id: 'rotina',
    title: 'Rotina Diária',
    subtitle: 'Foto em arco, checklist interativo e player musical',
    accentFrom: '#D7A97C',
    accentTo: '#5A3820',
  },
  {
    id: 'antes-depois',
    title: 'Antes & Depois',
    subtitle: 'Grade dupla editável com selos de contraste',
    accentFrom: '#845EF7',
    accentTo: '#FF6B8B',
  },
  {
    id: 'look',
    title: 'Look do Dia',
    subtitle: 'Editorial vertical, enquete votável e assinatura @',
    accentFrom: '#C99672',
    accentTo: '#3C2A21',
  },
  {
    id: 'polaroid',
    title: 'Polaroid Vintage',
    subtitle: 'Duas polaroids inclinadas com legendas e grão 35mm',
    accentFrom: '#EA580C',
    accentTo: '#1B1642',
  },
  {
    id: 'informativo',
    title: 'Card Informativo',
    subtitle: 'Fundo escuro com sombra Gobo, relógio e Glassmorphism',
    accentFrom: '#4C1D95',
    accentTo: '#0F172A',
  },
];

export function buildTemplateStory(
  tplId: BuiltInTemplateId,
  baseStory: StoryDoc,
  demos: DemoPhotoItem[],
  brand: BrandKit
): StoryDoc {
  const next: StoryDoc = {
    ...createDefaultStory(baseStory.name),
    id: baseStory.id,
  };

  const p0 = demos[0]?.assetId || 'demo_cafe_manha';
  const p1 = demos[1]?.assetId || 'demo_golden_hour';
  const p2 = demos[2]?.assetId || 'demo_editorial_arch';
  const p3 = demos[3]?.assetId || 'demo_dark_studio';
  const p4 = demos[4]?.assetId || 'demo_botanico';

  const makeImg = (partial: Partial<ImageLayer> & { assetId: string; name: string }): ImageLayer => ({
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'image',
    x: CANVAS_W / 2,
    y: CANVAS_H / 2,
    w: 880,
    h: 1200,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: 'none',
    shadowBlur: 0,
    visible: true,
    locked: false,
    shape: 'none',
    radius: 0,
    ...partial,
  });

  const makeText = (partial: Partial<StickerTextLayer> & { text: string }): StickerTextLayer => ({
    id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'sticker',
    name: partial.text.slice(0, 20),
    x: CANVAS_W / 2,
    y: 360,
    w: 760,
    h: 150,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: 'soft',
    shadowBlur: 14,
    visible: true,
    locked: false,
    fontFamily: brand.primaryFont || 'Playfair Display',
    fontSize: 72,
    fontWeight: 700,
    align: 'center',
    letterSpacing: 2,
    lineHeight: 1.2,
    color: '#FFFFFF',
    color2: brand.colors[0] || '#845EF7',
    effect: 'clean',
    curveRadius: 250,
    maxWidth: 740,
    outlineColor: '#FFFFFF',
    outlineWidth: 0,
    ...partial,
  });

  const makeWidget = (partial: Partial<WidgetLayer> & { widgetType: WidgetLayer['widgetType']; name: string }): WidgetLayer => ({
    id: `wdg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'widget',
    x: CANVAS_W / 2,
    y: 1280,
    w: 620,
    h: 280,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: 'float',
    shadowBlur: 24,
    visible: true,
    locked: false,
    theme: 'glass',
    color: brand.colors[0] || '#845EF7',
    title: 'Widget',
    options: [],
    ...partial,
  });

  if (tplId === 'rotina') {
    next.bg = '#F5ECE1';
    next.layers = [
      makeImg({ assetId: p0, name: 'Café Manhã', x: 540, y: 780, w: 800, h: 1080, shape: 'arch', shadowPreset: 'soft', shadowBlur: 20 }),
      makeText({ text: 'BOM DIA', fontFamily: 'Playfair Display', fontSize: 78, color: '#3E2723', y: 200, letterSpacing: 8, shadowPreset: 'none', shadowBlur: 0 }),
      makeWidget({ widgetType: 'music', name: 'Music Player', x: 430, y: 1120, w: 600, h: 168, theme: 'light', title: 'Morning Espresso', subtitle: 'Acoustic Lo-Fi · 02:41', coverAssetId: p0 }),
      makeWidget({
        widgetType: 'checklist',
        name: 'Checklist Diário',
        x: 610,
        y: 1480,
        w: 620,
        h: 320,
        theme: 'light',
        title: 'ROTINA DE HOJE',
        checklistItems: [
          { text: 'Café e planejamento · 07h30', checked: true },
          { text: 'Treino concluído · 08h30', checked: true },
          { text: 'Gravar conteúdo · 10h00', checked: false },
        ],
      }),
    ];
  } else if (tplId === 'antes-depois') {
    next.bg = '#0A0E1B';
    const grid: GridLayer = {
      id: `grid_${Date.now()}`,
      type: 'grid',
      name: 'Grade Antes & Depois',
      x: CANVAS_W / 2,
      y: CANVAS_H / 2,
      w: 980,
      h: 1740,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: 'none',
      shadowBlur: 0,
      visible: true,
      locked: false,
      gridPreset: '2-split-v',
      gap: 24,
      radius: 30,
      cells: [
        { id: 'c0', assetId: p4, zoom: 1, offsetX: 0, offsetY: 0 },
        { id: 'c1', assetId: p1, zoom: 1, offsetX: 0, offsetY: 0 },
      ],
    };
    next.layers = [
      grid,
      makeText({ text: 'ANTES', effect: 'pill', fontFamily: 'Montserrat', fontSize: 38, color: '#FFFFFF', color2: '#FF6B8B', x: 240, y: 185, w: 280, h: 96 }),
      makeText({ text: 'DEPOIS', effect: 'pill', fontFamily: 'Montserrat', fontSize: 38, color: '#FFFFFF', color2: '#845EF7', x: 240, y: 1065, w: 290, h: 96 }),
    ];
  } else if (tplId === 'look') {
    next.bg = '#1C1917';
    next.filter.scrimTop = 30;
    next.filter.scrimBottom = 40;
    next.layers = [
      makeImg({ assetId: p2, name: 'Look Principal', x: 540, y: 960, w: 1080, h: 1920 }),
      makeText({ text: 'LOOK DO DIA', fontFamily: 'Playfair Display', fontSize: 74, letterSpacing: 10, color: '#FAF5EE', y: 270 }),
      makeWidget({
        widgetType: 'enquete',
        name: 'Enquete Look',
        x: 540,
        y: 1410,
        w: 640,
        h: 280,
        theme: 'glass',
        color: '#F59E0B',
        title: 'Aprovado o look de hoje?',
        options: ['Amei demais!', 'Trocaria um detalhe'],
        pollVotes: [82, 18],
      }),
      makeText({ text: brand.handle || '@seu.usuario', effect: 'pill', fontFamily: 'Montserrat', fontSize: 32, color: '#0F172A', color2: '#FDF6EC', x: 540, y: 1690, w: 420, h: 86 }),
    ];
  } else if (tplId === 'polaroid') {
    next.bg = '#141928';
    next.filter.preset = 'vintage';
    next.filter.intensity = 65;
    next.effects.grain = true;
    next.effects.grainAmount = 55;
    next.effects.lightLeak = true;
    next.effects.lightLeakAmount = 45;
    next.layers = [
      makeImg({ assetId: p0, name: 'Polaroid 1', caption: 'manhã tranquila', x: 420, y: 650, w: 560, h: 590, shape: 'polaroid', rotation: -6, shadowPreset: 'float', shadowBlur: 32 }),
      makeImg({ assetId: p1, name: 'Polaroid 2', caption: 'pôr do sol dourado', x: 650, y: 1270, w: 560, h: 590, shape: 'polaroid', rotation: 6, shadowPreset: 'float', shadowBlur: 32 }),
      makeText({ text: 'memórias da semana', fontFamily: 'Caveat', fontSize: 88, color: '#FDE68A', y: 210, w: 780, h: 120 }),
    ];
  } else {
    // informativo
    next.bg = '#090D18';
    next.gobo = { type: 'persiana', opacity: 52, blur: 18, rotation: -16 };
    next.layers = [
      makeImg({ assetId: p3, name: 'Fundo Studio', x: 540, y: 960, w: 1080, h: 1920 }),
      makeWidget({ widgetType: 'clock', name: 'Relógio & Clima', x: 540, y: 370, w: 500, h: 170, theme: 'glass', color: brand.colors[1] || '#FF6B8B', title: '09:15', subtitle: '23°C · Terça-feira · Modo Foco' }),
      makeWidget({
        widgetType: 'glasscard',
        name: 'Card Informativo',
        x: 540,
        y: 970,
        w: 760,
        h: 360,
        theme: 'glass',
        color: brand.colors[0] || '#845EF7',
        badgeText: 'DICA DE PRODUTIVIDADE',
        title: 'Crie uma sequência clara',
        subtitle: 'Stories com início, meio e chamada para ação geram até 3x mais respostas diretas na sua caixa de entrada.',
      }),
      makeText({ text: 'SALVE PARA LEMBRAR', effect: 'highlight', fontFamily: 'Syne', fontSize: 44, color: '#FFFFFF', color2: brand.colors[0] || '#845EF7', x: 540, y: 1470, w: 740, h: 110 }),
    ];
  }

  return next;
}

// ==================== PNG CUSTOMIZER ENGINE ====================
export interface PngCustomizerOptions {
  enableTint: boolean;
  tintColor: string;
  outlineWidth: number;
  outlineColor: string;
  shadowBlur: number;
  blur: number;
  opacity: number;
}

export function renderCustomizedPng(
  sourceImg: HTMLImageElement,
  opts: PngCustomizerOptions,
  size = 512
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  const pad = Math.max(48, opts.outlineWidth * 2 + opts.shadowBlur + 24);
  const avail = size - pad * 2;
  const sc = Math.min(avail / sourceImg.naturalWidth, avail / sourceImg.naturalHeight);
  const dw = sourceImg.naturalWidth * sc;
  const dh = sourceImg.naturalHeight * sc;
  const dx = (size - dw) / 2;
  const dy = (size - dh) / 2;

  // Base (possibly tinted)
  const base = document.createElement('canvas');
  base.width = size;
  base.height = size;
  const bCtx = base.getContext('2d');
  if (bCtx) {
    bCtx.drawImage(sourceImg, dx, dy, dw, dh);
    if (opts.enableTint) {
      bCtx.globalCompositeOperation = 'source-in';
      bCtx.fillStyle = opts.tintColor;
      bCtx.fillRect(0, 0, size, size);
    }
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opts.opacity / 100));
  if (opts.blur > 0) ctx.filter = `blur(${opts.blur}px)`;
  if (opts.shadowBlur > 0) {
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = opts.shadowBlur * 1.3;
    ctx.shadowOffsetY = Math.round(opts.shadowBlur * 0.35);
  }

  // Radial silhouette outline
  if (opts.outlineWidth > 0) {
    const sil = document.createElement('canvas');
    sil.width = size;
    sil.height = size;
    const sCtx = sil.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(sourceImg, dx, dy, dw, dh);
      sCtx.globalCompositeOperation = 'source-in';
      sCtx.fillStyle = opts.outlineColor || '#FFFFFF';
      sCtx.fillRect(0, 0, size, size);
      const steps = 24;
      for (let i = 0; i < steps; i++) {
        const angle = (i * Math.PI * 2) / steps;
        ctx.drawImage(sil, Math.cos(angle) * opts.outlineWidth, Math.sin(angle) * opts.outlineWidth);
      }
    }
  }

  ctx.drawImage(base, 0, 0);
  ctx.restore();

  return trimTransparentCanvas(out, 16);
}

// ==================== BATCH TEXT STICKER RENDERER ====================
export function renderTextStickerToPng(
  text: string,
  effect: TextEffectStyle,
  brand: BrandKit,
  colorIndex = 0
): { dataUrl: string; width: number; height: number } {
  const color1 = brand.colors[colorIndex % brand.colors.length] || '#845EF7';
  const color2 = brand.colors[(colorIndex + 1) % brand.colors.length] || '#FF6B8B';
  const layer: StickerTextLayer = {
    id: 'tmp_batch',
    type: 'sticker',
    name: text,
    x: CANVAS_W / 2,
    y: CANVAS_H / 2,
    w: 840,
    h: 260,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: effect === 'neon' ? 'neon' : 'soft',
    shadowBlur: 18,
    shadowColor: color1,
    visible: true,
    locked: false,
    text,
    fontFamily: brand.primaryFont || 'Montserrat',
    fontSize: 64,
    fontWeight: 800,
    align: 'center',
    letterSpacing: 1,
    lineHeight: 1.24,
    color: effect === 'highlight' || effect === 'pill' ? '#FFFFFF' : color1,
    color2: effect === 'highlight' || effect === 'pill' ? color1 : color2,
    effect,
    curveRadius: 260,
    maxWidth: 780,
    outlineColor: '#FFFFFF',
    outlineWidth: effect === 'diecut' ? 22 : 0,
  };
  const emptyStory = createDefaultStory('tmp');
  const trimmed = renderIsolatedLayerCanvas(layer, emptyStory, brand);
  return {
    dataUrl: trimmed.toDataURL('image/png'),
    width: trimmed.width,
    height: trimmed.height,
  };
}
