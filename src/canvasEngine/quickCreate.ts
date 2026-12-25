import {
  BrandKit,
  ImageLayer,
  ShapeLayer,
  StickerTextLayer,
  StoryDoc,
  TextEffectStyle,
} from '../types/studio';
import { CANVAS_H, CANVAS_W } from './renderer';
import { createDefaultStory } from './templates';

export type QuickCreateLayoutId =
  | 'foto-titulo'
  | 'treino-dia'
  | 'dica-curta'
  | 'agenda-aberta';

export type QuickCreateTextStyle = 'clean' | 'pill' | 'shadow' | 'outline';

export interface QuickCreateLayoutMeta {
  id: QuickCreateLayoutId;
  title: string;
  description: string;
  defaultHeadline: string;
  defaultSubtext: string;
  defaultAccent: string;
}

export const QUICK_CREATE_LAYOUTS: QuickCreateLayoutMeta[] = [
  {
    id: 'foto-titulo',
    title: 'Foto com título',
    description: 'Foto em destaque com frase principal e legenda curta',
    defaultHeadline: 'Constância vence intensidade',
    defaultSubtext: 'Um passo de cada vez · Edite sua frase',
    defaultAccent: '#845EF7',
  },
  {
    id: 'treino-dia',
    title: 'Treino do dia',
    description: 'Foto do treino com bloco de exercícios editável',
    defaultHeadline: 'TREINO DO DIA',
    defaultSubtext: 'Agachamento 4×10 · Leg press 4×12 · Avanço 3×12',
    defaultAccent: '#F59E0B',
  },
  {
    id: 'dica-curta',
    title: 'Dica curta',
    description: 'Cartão limpo sobre foto para dica rápida e direta',
    defaultHeadline: 'DICA DE EXECUÇÃO',
    defaultSubtext: 'Controle a descida por 2 segundos para melhorar a estabilidade.',
    defaultAccent: '#38BDF8',
  },
  {
    id: 'agenda-aberta',
    title: 'Agenda aberta',
    description: 'Divulgação rápida de horários disponíveis e chamada',
    defaultHeadline: 'AGENDA ABERTA',
    defaultSubtext: 'Manhã: 07h · 09h  |  Noite: 18h · 19h30 — Chame no Direct',
    defaultAccent: '#10B981',
  },
];

export const QUICK_CREATE_FONTS = [
  'Plus Jakarta Sans',
  'Oswald',
  'Playfair Display',
  'Montserrat',
  'Syne',
  'DM Serif Display',
] as const;

export interface QuickCreateConfig {
  layoutId: QuickCreateLayoutId;
  photoAssetId?: string;
  headline: string;
  subtext: string;
  accentColor: string;
  textColor: string;
  fontFamily: string;
  textStyle: QuickCreateTextStyle;
  includeBrandLogo: boolean;
}

function mapQuickTextEffect(style: QuickCreateTextStyle): {
  effect: TextEffectStyle;
  outlineWidth: number;
  shadowPreset: 'none' | 'soft' | 'hard';
  shadowBlur: number;
} {
  if (style === 'pill') {
    return { effect: 'pill', outlineWidth: 0, shadowPreset: 'soft', shadowBlur: 12 };
  }
  if (style === 'outline') {
    return { effect: 'clean', outlineWidth: 8, shadowPreset: 'none', shadowBlur: 0 };
  }
  if (style === 'shadow') {
    return { effect: 'clean', outlineWidth: 0, shadowPreset: 'hard', shadowBlur: 22 };
  }
  return { effect: 'clean', outlineWidth: 0, shadowPreset: 'soft', shadowBlur: 10 };
}

/**
 * Deterministic, 100% manual Story builder for Quick Create mode.
 * Uses only existing StoryDoc layer types (image, shape, sticker) for full
 * compatibility with undo/redo, persistence, and JSON backup/restore.
 */
export function buildQuickCreateStory(
  config: QuickCreateConfig,
  brand: BrandKit,
  storyName?: string
): StoryDoc {
  const layoutMeta =
    QUICK_CREATE_LAYOUTS.find((l) => l.id === config.layoutId) || QUICK_CREATE_LAYOUTS[0];
  const story = createDefaultStory(storyName || `Rápido · ${layoutMeta.title}`);
  const accent = config.accentColor || layoutMeta.defaultAccent;
  const textColor = config.textColor || '#FFFFFF';
  const fontFamily = config.fontFamily || 'Plus Jakarta Sans';
  const headline = config.headline.trim() || layoutMeta.defaultHeadline;
  const subtext = config.subtext.trim();
  const styleProps = mapQuickTextEffect(config.textStyle);

  const makeId = (prefix: string) => `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const makeImg = (partial: Partial<ImageLayer> & { assetId: string; name: string }): ImageLayer => ({
    id: makeId('img'),
    type: 'image',
    x: CANVAS_W / 2,
    y: CANVAS_H / 2,
    w: CANVAS_W,
    h: CANVAS_H,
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

  const makeShape = (partial: Partial<ShapeLayer> & { name: string }): ShapeLayer => ({
    id: makeId('shp'),
    type: 'shape',
    shapeKind: 'rect',
    fillMode: 'solid',
    fillColor: '#0F172A',
    fillColor2: accent,
    strokeColor: accent,
    strokeWidth: 0,
    radius: 30,
    x: CANVAS_W / 2,
    y: CANVAS_H / 2,
    w: 900,
    h: 260,
    scale: 100,
    rotation: 0,
    opacity: 92,
    blend: 'source-over',
    shadowPreset: 'none',
    shadowBlur: 0,
    visible: true,
    locked: false,
    ...partial,
  });

  const makeText = (partial: Partial<StickerTextLayer> & { text: string; name: string }): StickerTextLayer => ({
    id: makeId('stk'),
    type: 'sticker',
    x: CANVAS_W / 2,
    y: 960,
    w: 860,
    h: 160,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: styleProps.shadowPreset,
    shadowBlur: styleProps.shadowBlur,
    visible: true,
    locked: false,
    fontFamily,
    fontSize: 68,
    fontWeight: 700,
    align: 'center',
    letterSpacing: 1,
    lineHeight: 1.18,
    color: textColor,
    color2: accent,
    effect: styleProps.effect,
    curveRadius: 0,
    maxWidth: 840,
    outlineColor: '#090D18',
    outlineWidth: styleProps.outlineWidth,
    ...partial,
  });

  story.bg = '#090D18';

  const layers: StoryDoc['layers'] = [];

  if (config.layoutId === 'foto-titulo') {
    if (config.photoAssetId) {
      layers.push(makeImg({ assetId: config.photoAssetId, name: 'Foto Principal', x: 540, y: 960, w: 1080, h: 1920 }));
    }
    story.filter.scrimBottom = 58;
    story.filter.scrimTop = 24;
    layers.push(
      makeShape({
        name: 'Faixa Destaque',
        shapeKind: 'line',
        x: 540,
        y: 1275,
        w: 180,
        h: 8,
        fillColor: accent,
        opacity: 100,
        radius: 4,
      }),
      makeText({
        name: 'Título Principal',
        text: headline,
        fontSize: 74,
        y: 1410,
        w: 900,
        h: 210,
      })
    );
    if (subtext) {
      layers.push(
        makeText({
          name: 'Subtítulo',
          text: subtext,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 36,
          fontWeight: 600,
          effect: 'clean',
          outlineWidth: 0,
          color: '#E2E8F0',
          y: 1595,
          w: 840,
          h: 110,
        })
      );
    }
  } else if (config.layoutId === 'treino-dia') {
    if (config.photoAssetId) {
      layers.push(
        makeImg({
          assetId: config.photoAssetId,
          name: 'Foto do Treino',
          x: 540,
          y: 680,
          w: 940,
          h: 920,
          shape: 'none',
          radius: 34,
        })
      );
    } else {
      layers.push(
        makeShape({
          name: 'Moldura de Foto',
          x: 540,
          y: 680,
          w: 940,
          h: 920,
          fillColor: '#111827',
          strokeColor: accent,
          strokeWidth: 3,
          radius: 34,
        })
      );
    }
    layers.push(
      makeShape({
        name: 'Bloco Treino',
        x: 540,
        y: 1420,
        w: 940,
        h: 460,
        fillColor: '#0F172A',
        opacity: 96,
        strokeColor: accent,
        strokeWidth: 3,
        radius: 32,
      }),
      makeText({
        name: 'Título do Treino',
        text: headline,
        fontSize: 64,
        align: 'left',
        x: 540,
        y: 1295,
        w: 840,
        h: 100,
      })
    );
    if (subtext) {
      layers.push(
        makeText({
          name: 'Detalhes do Treino',
          text: subtext,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 36,
          fontWeight: 600,
          effect: 'clean',
          outlineWidth: 0,
          color: '#F1F5F9',
          align: 'left',
          lineHeight: 1.45,
          x: 540,
          y: 1465,
          w: 840,
          h: 220,
        })
      );
    }
  } else if (config.layoutId === 'dica-curta') {
    if (config.photoAssetId) {
      layers.push(
        makeImg({
          assetId: config.photoAssetId,
          name: 'Foto de Fundo',
          x: 540,
          y: 960,
          w: 1080,
          h: 1920,
          opacity: 55,
        })
      );
    }
    layers.push(
      makeShape({
        name: 'Cartão Dica',
        x: 540,
        y: 990,
        w: 900,
        h: 640,
        fillColor: '#0B1222',
        opacity: 92,
        strokeColor: accent,
        strokeWidth: 4,
        radius: 36,
      }),
      makeShape({
        name: 'Selo Dica',
        shapeKind: 'pill',
        x: 540,
        y: 745,
        w: 360,
        h: 68,
        fillColor: accent,
        opacity: 100,
        radius: 34,
      }),
      makeText({
        name: 'Tag Dica',
        text: 'DICA RÁPIDA',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 28,
        fontWeight: 800,
        effect: 'clean',
        outlineWidth: 0,
        shadowPreset: 'none',
        shadowBlur: 0,
        color: '#090D18',
        x: 540,
        y: 745,
        w: 320,
        h: 48,
      }),
      makeText({
        name: 'Título da Dica',
        text: headline,
        fontSize: 64,
        x: 540,
        y: 920,
        w: 800,
        h: 180,
      })
    );
    if (subtext) {
      layers.push(
        makeText({
          name: 'Texto da Dica',
          text: subtext,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 36,
          fontWeight: 500,
          effect: 'clean',
          outlineWidth: 0,
          color: '#E2E8F0',
          lineHeight: 1.45,
          x: 540,
          y: 1135,
          w: 780,
          h: 210,
        })
      );
    }
  } else {
    // agenda-aberta
    if (config.photoAssetId) {
      layers.push(
        makeImg({
          assetId: config.photoAssetId,
          name: 'Foto de Fundo',
          x: 540,
          y: 620,
          w: 940,
          h: 760,
          shape: 'none',
          radius: 34,
        })
      );
    }
    layers.push(
      makeShape({
        name: 'Card Agenda',
        x: 540,
        y: 1325,
        w: 940,
        h: 540,
        fillColor: '#0F1B2D',
        opacity: 96,
        strokeColor: accent,
        strokeWidth: 4,
        radius: 34,
      }),
      makeText({
        name: 'Título Agenda',
        text: headline,
        fontSize: 74,
        x: 540,
        y: 1185,
        w: 840,
        h: 120,
      })
    );
    if (subtext) {
      layers.push(
        makeText({
          name: 'Horários Disponíveis',
          text: subtext,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 36,
          fontWeight: 600,
          effect: 'clean',
          outlineWidth: 0,
          color: '#F1F5F9',
          lineHeight: 1.45,
          x: 540,
          y: 1365,
          w: 840,
          h: 180,
        })
      );
    }
    layers.push(
      makeShape({
        name: 'Botão Contato',
        shapeKind: 'pill',
        x: 540,
        y: 1520,
        w: 640,
        h: 92,
        fillColor: accent,
        opacity: 100,
        radius: 46,
      }),
      makeText({
        name: 'Chamada CTA',
        text: 'RESERVE SEU HORÁRIO',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 30,
        fontWeight: 800,
        effect: 'clean',
        outlineWidth: 0,
        shadowPreset: 'none',
        shadowBlur: 0,
        color: '#090D18',
        x: 540,
        y: 1520,
        w: 600,
        h: 54,
      })
    );
  }

  // Optional configured brand logo (never invents an alternative logo)
  if (config.includeBrandLogo && brand.logoAssetId) {
    layers.push(
      makeImg({
        assetId: brand.logoAssetId,
        name: brand.logoName ? `Logo · ${brand.logoName}` : 'Logo da Marca',
        x: 540,
        y: 190,
        w: 260,
        h: 92,
        shape: 'none',
        radius: 0,
      })
    );
  }

  story.layers = layers;
  return story;
}
