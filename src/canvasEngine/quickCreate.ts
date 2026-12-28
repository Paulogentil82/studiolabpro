import {
  BeforeAfterLayer,
  BrandKit,
  CanvasFormatId,
  getCanvasFormatSpec,
  ImageLayer,
  PhotoFitMode,
  PhotoLetterboxMode,
  ShapeLayer,
  StickerTextLayer,
  StoryDoc,
  StudioLayer,
  TextEffectStyle,
} from '../types/studio';
import { CANVAS_H, CANVAS_W } from './renderer';
import { createDefaultStory } from './templates';

export type QuickCreateLayoutId =
  | 'foto-titulo'
  | 'treino-dia'
  | 'dica-curta'
  | 'agenda-aberta'
  | 'antes-depois'
  | 'ranking-semanal';

export type QuickCreateTextStyle = 'clean' | 'pill' | 'shadow' | 'outline';

export type QuickCreateRankingCategory =
  | 'frequencia'
  | 'tonelagem-m'
  | 'tonelagem-f'
  | 'personalizado';

export type QuickCreateRankingVisualStyle = 'lista' | 'podio';
export type QuickCreateRankingFormat = 'story-9-16' | 'feed-4-5';

export interface QuickCreateRankingRow {
  position: string;
  names: string;
  value: string;
}

export interface QuickRankingCategoryMeta {
  id: QuickCreateRankingCategory;
  label: string;
  defaultTitle: string;
  unitPlaceholder: string;
  defaultAccent: string;
}

export const QUICK_RANKING_CATEGORIES: QuickRankingCategoryMeta[] = [
  {
    id: 'frequencia',
    label: 'Frequência',
    defaultTitle: 'RANKING DE FREQUÊNCIA',
    unitPlaceholder: 'Ex.: 5 treinos ou 92%',
    defaultAccent: '#F59E0B',
  },
  {
    id: 'tonelagem-m',
    label: 'Tonelagem Masc.',
    defaultTitle: 'TONELAGEM MASCULINA',
    unitPlaceholder: 'Ex.: 14.500 kg',
    defaultAccent: '#38BDF8',
  },
  {
    id: 'tonelagem-f',
    label: 'Tonelagem Fem.',
    defaultTitle: 'TONELAGEM FEMININA',
    unitPlaceholder: 'Ex.: 11.200 kg',
    defaultAccent: '#EC4899',
  },
  {
    id: 'personalizado',
    label: 'Personalizado',
    defaultTitle: 'RANKING SEMANAL',
    unitPlaceholder: 'Ex.: treinos, % ou kg',
    defaultAccent: '#845EF7',
  },
];

export const DEFAULT_QUICK_RANKING_ROWS: QuickCreateRankingRow[] = [
  { position: '1º', names: 'Nome 1 / Nome 2', value: 'Informe valor' },
  { position: '2º', names: 'Informe o nome', value: 'Informe valor' },
  { position: '3º', names: 'Nome 3 / Nome 4', value: 'Informe valor' },
];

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
    defaultSubtext: 'Informe os horários disponíveis e como entrar em contato',
    defaultAccent: '#10B981',
  },
  {
    id: 'antes-depois',
    title: 'Antes & Depois',
    description: 'Comparativo manual com 2 fotos e observação editável',
    defaultHeadline: 'EVOLUÇÃO REAL',
    defaultSubtext: 'Informe o período e observações',
    defaultAccent: '#14B8A6',
  },
  {
    id: 'ranking-semanal',
    title: 'Ranking semanal',
    description: 'Ranking 100% manual com posições, empates e valores',
    defaultHeadline: 'RANKING SEMANAL',
    defaultSubtext: 'Informe a semana ou período',
    defaultAccent: '#F97316',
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
  afterPhotoAssetId?: string;
  photoFitMode?: PhotoFitMode;
  photoLetterboxMode?: PhotoLetterboxMode;
  photoLetterboxColor?: string;
  rankingRows?: QuickCreateRankingRow[];
  rankingCategory?: QuickCreateRankingCategory;
  rankingStyle?: QuickCreateRankingVisualStyle;
  rankingFormat?: QuickCreateRankingFormat;
  rankingNotes?: string;
  headline: string;
  subtext: string;
  accentColor: string;
  textColor: string;
  fontFamily: string;
  textStyle: QuickCreateTextStyle;
  includeBrandLogo: boolean;
  includeBrandLogoPlaceholder?: boolean;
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
 * Uses only existing StoryDoc layer types (image, shape, sticker, before-after) for full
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
    ...(config.photoFitMode === 'contain'
      ? {
          fitMode: 'contain' as const,
          letterboxMode: config.photoLetterboxMode || 'blur',
          letterboxColor: config.photoLetterboxColor || '#0F172A',
        }
      : {}),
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
    story.filter.scrimBottom = 76;
    story.filter.scrimTop = 26;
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
        shadowPreset: styleProps.shadowPreset === 'soft' ? 'strong' : styleProps.shadowPreset,
        shadowBlur: Math.max(22, styleProps.shadowBlur),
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
  } else if (config.layoutId === 'agenda-aberta') {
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
  } else if (config.layoutId === 'antes-depois') {
    const beforeId = config.photoAssetId || 'demo_cafe_manha';
    const afterId = config.afterPhotoAssetId || config.photoAssetId || 'demo_editorial_bistro';
    const baLayer: BeforeAfterLayer = {
      id: makeId('ba'),
      type: 'before-after',
      name: 'Comparativo Antes & Depois',
      beforeAssetId: beforeId,
      afterAssetId: afterId,
      splitPercent: 50,
      orientation: 'vertical',
      beforeLabel: 'ANTES',
      afterLabel: 'DEPOIS',
      radius: 32,
      dividerColor: accent,
      x: 540,
      y: 940,
      w: 920,
      h: 980,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: 'soft',
      shadowBlur: 22,
      visible: true,
      locked: false,
      ...(config.photoFitMode === 'contain'
        ? {
            beforeFitMode: 'contain' as const,
            beforeLetterboxMode: config.photoLetterboxMode || 'blur',
            beforeLetterboxColor: config.photoLetterboxColor || '#0F172A',
            afterFitMode: 'contain' as const,
            afterLetterboxMode: config.photoLetterboxMode || 'blur',
            afterLetterboxColor: config.photoLetterboxColor || '#0F172A',
          }
        : {}),
    };
    layers.push(
      makeText({
        name: 'Título Antes & Depois',
        text: headline,
        fontSize: 74,
        y: 345,
        w: 900,
        h: 110,
      }),
      baLayer,
      makeShape({
        name: 'Card Observação',
        x: 540,
        y: 1585,
        w: 920,
        h: 170,
        fillColor: '#0F1C2E',
        strokeColor: accent,
        strokeWidth: 3,
        opacity: 96,
        radius: 26,
      })
    );
    if (subtext) {
      layers.push(
        makeText({
          name: 'Observação do Período',
          text: subtext,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 32,
          fontWeight: 600,
          effect: 'clean',
          outlineWidth: 0,
          color: '#E2E8F0',
          lineHeight: 1.38,
          x: 540,
          y: 1585,
          w: 840,
          h: 115,
        })
      );
    }
    if (brand.handle) {
      layers.push(
        makeText({
          name: 'Perfil',
          text: brand.handle,
          fontFamily: 'JetBrains Mono',
          fontSize: 28,
          effect: 'clean',
          outlineWidth: 0,
          color: accent,
          x: 540,
          y: 1745,
          w: 720,
          h: 56,
        })
      );
    }
  } else if (config.layoutId === 'ranking-semanal') {
    return buildQuickCreateRankingStories(config, brand).stories[0];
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
        fitMode: 'cover',
        letterboxMode: undefined,
        letterboxColor: undefined,
      })
    );
  }

  story.layers = layers;
  return story;
}

function buildQuickCreateRankingStories(
  config: QuickCreateConfig,
  brand: BrandKit
): { format: CanvasFormatId; stories: StoryDoc[] } {
  const format: CanvasFormatId = config.rankingFormat || 'story-9-16';
  const spec = getCanvasFormatSpec(format);
  const H = spec.height;
  const isFeed = format === 'feed-4-5';
  const style: QuickCreateRankingVisualStyle = config.rankingStyle || 'lista';
  const accent = config.accentColor || '#F97316';
  const textColor = config.textColor || '#FFFFFF';
  const fontFamily = config.fontFamily || 'Plus Jakarta Sans';
  const fx = mapQuickTextEffect(config.textStyle || 'clean');

  const rawRows =
    config.rankingRows && config.rankingRows.length > 0
      ? config.rankingRows
      : DEFAULT_QUICK_RANKING_ROWS;
  const rows = rawRows.filter(
    (r) => r.position.trim() || r.names.trim() || r.value.trim()
  );
  const effectiveRows = rows.length > 0 ? rows : DEFAULT_QUICK_RANKING_ROWS;

  const titleText = config.headline.trim();
  const periodText = config.subtext.trim();
  const notesText = (config.rankingNotes || '').trim();

  // Parse explicit numeric rank for visual highlight without ever reordering or recalculating.
  // Empty or custom text positions receive neutral highlight (tierIdx = null).
  const getVisualTierForPosition = (posRaw: string): number | null => {
    const trimmed = posRaw.trim();
    if (!trimmed) return null;
    const match = trimmed.match(/^(\d+)(?:[º°ª.]|\s|$)/i);
    if (!match) return null;
    const num = Number(match[1]);
    if (!Number.isFinite(num) || num < 1) return null;
    return num - 1;
  };

  type RankedItem = {
    row: QuickCreateRankingRow;
    origIdx: number;
    posKey: string;
    tierIdx: number | null;
    nameFont: number;
    cardH: number;
  };

  const getTierColors = (tierIdx: number | null) => {
    if (tierIdx === 0) {
      return {
        border: '#FACC15',
        posColor: '#FACC15',
        valColor: '#FDE047',
        bg: '#1F2937',
        strokeWidth: 4,
      };
    }
    if (tierIdx === 1) {
      return {
        border: '#94A3B8',
        posColor: '#CBD5E1',
        valColor: '#E2E8F0',
        bg: '#151E2E',
        strokeWidth: 3,
      };
    }
    if (tierIdx === 2) {
      return {
        border: accent,
        posColor: accent,
        valColor: '#E2E8F0',
        bg: '#151E2E',
        strokeWidth: 2,
      };
    }
    // Neutral highlight for 4º+, empty, or custom-text positions
    return {
      border: 'rgba(255,255,255,0.22)',
      posColor: '#CBD5E1',
      valColor: '#CBD5E1',
      bg: '#151E2E',
      strokeWidth: 2,
    };
  };

  const initialItems: RankedItem[] = effectiveRows.map((row, origIdx) => {
    const posTrimmed = row.position.trim();
    const tierIdx = getVisualTierForPosition(posTrimmed);
    // Normalize equivalent ordinal forms (e.g. "1º" and "1°") for visual grouping without modifying user text
    const posKey = tierIdx !== null ? `__rank_${tierIdx + 1}` : posTrimmed.toLowerCase();

    const names = row.names.trim();
    const hasPos = Boolean(posTrimmed);
    const hasVal = Boolean(row.value.trim());
    const charsPerLine = hasPos ? (hasVal ? 22 : 32) : (hasVal ? 30 : 40);
    const explicitLines = names ? names.split('\n') : [''];
    const wrappedLines = explicitLines.reduce(
      (sum, part) => sum + Math.max(1, Math.ceil(part.trim().length / charsPerLine)),
      0
    );
    // Keep names comfortably readable (>= 28px); expand card height for long/multi-line names
    const nameFont =
      names.length > 36 || wrappedLines >= 3
        ? 28
        : names.length > 22 || wrappedLines === 2
        ? 32
        : isFeed
        ? 34
        : 38;
    const baseH =
      tierIdx === 0 && style === 'podio' ? (isFeed ? 156 : 196) : isFeed ? 138 : 168;
    const extraH = Math.max(0, wrappedLines - 1) * 34;
    const cardH = baseH + extraH;

    return { row, origIdx, posKey, tierIdx, nameFont, cardH };
  });

  // Equalize card height and count occurrences across ALL rows sharing the same position (even across pages)
  const maxHeightByPosKey = new Map<string, number>();
  const posCountByKey = new Map<string, number>();
  for (const item of initialItems) {
    if (!item.posKey) continue;
    posCountByKey.set(item.posKey, (posCountByKey.get(item.posKey) ?? 0) + 1);
    const prev = maxHeightByPosKey.get(item.posKey) ?? 0;
    if (item.cardH > prev) maxHeightByPosKey.set(item.posKey, item.cardH);
  }
  const rankedItems: RankedItem[] = initialItems.map((item) => ({
    ...item,
    cardH: item.posKey ? (maxHeightByPosKey.get(item.posKey) ?? item.cardH) : item.cardH,
  }));

  // Classic 3-column podium only when top 3 are ordered 1º, 2º, 3º with NO ties anywhere in the full list
  const top3 = rankedItems.slice(0, 3);
  const top3PosKeys = top3.map((item) => item.posKey || `__row_${item.origIdx}`);
  const hasTop3Ties =
    new Set(top3PosKeys).size < top3.length ||
    top3.some((item) => Boolean(item.posKey) && (posCountByKey.get(item.posKey) ?? 0) > 1);
  const isNaturalTop3Order = top3.every((item, idx) => item.tierIdx === idx);
  const hasLongTop3Name = top3.some((item) => item.row.names.trim().length > 28);
  const useClassic3ColPodium =
    style === 'podio' &&
    top3.length >= 2 &&
    !hasTop3Ties &&
    isNaturalTop3Order &&
    !hasLongTop3Name;

  const hasLogoSlot =
    (config.includeBrandLogo && Boolean(brand.logoAssetId)) ||
    config.includeBrandLogoPlaceholder !== false;
  const titleY = isFeed ? (hasLogoSlot ? 210 : 145) : (hasLogoSlot ? 310 : 230);
  const contentTopY = periodText
    ? titleY + (titleText ? (isFeed ? 150 : 185) : 75)
    : titleText
    ? titleY + (isFeed ? 105 : 125)
    : isFeed
    ? 220
    : 310;
  const availBottom = H - (isFeed ? (notesText ? 165 : 108) : (notesText ? 255 : 188));
  const availH = Math.max(380, availBottom - contentTopY);
  const cardGap = isFeed ? 20 : 26;

  type PageChunk = { kind: 'podio-3col' | 'cards'; items: RankedItem[] };
  const chunks: PageChunk[] = [];

  if (useClassic3ColPodium) {
    chunks.push({ kind: 'podio-3col', items: rankedItems.slice(0, 3) });
    const rest = rankedItems.slice(3);
    let current: RankedItem[] = [];
    let usedH = 0;
    for (const item of rest) {
      const needed = item.cardH + (current.length > 0 ? cardGap : 0);
      if (current.length > 0 && usedH + needed > availH) {
        chunks.push({ kind: 'cards', items: current });
        current = [item];
        usedH = item.cardH;
      } else {
        current.push(item);
        usedH += needed;
      }
    }
    if (current.length > 0) {
      chunks.push({ kind: 'cards', items: current });
    }
  } else {
    let current: RankedItem[] = [];
    let usedH = 0;
    for (const item of rankedItems) {
      const needed = item.cardH + (current.length > 0 ? cardGap : 0);
      if (current.length > 0 && usedH + needed > availH) {
        chunks.push({ kind: 'cards', items: current });
        current = [item];
        usedH = item.cardH;
      } else {
        current.push(item);
        usedH += needed;
      }
    }
    if (current.length > 0) {
      chunks.push({ kind: 'cards', items: current });
    }
  }

  const stories = chunks.map((chunk, pageIdx) => {
    const uid = () => `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const makeId = (p: string) => `${p}_${uid()}`;
    const pageLabel =
      chunks.length > 1 ? `Ranking · Pág ${pageIdx + 1}/${chunks.length}` : 'Ranking PH';
    const story = createDefaultStory(pageLabel);
    story.bg = '#090D18';

    const layers: StudioLayer[] = [];
    const makeShape = (partial: Partial<ShapeLayer> & { name: string }): ShapeLayer => ({
      id: makeId('shp'),
      type: 'shape',
      shapeKind: 'rect',
      fillMode: 'solid',
      fillColor: '#0F172A',
      fillColor2: accent,
      strokeColor: accent,
      strokeWidth: 0,
      radius: 26,
      x: 540,
      y: H / 2,
      w: 900,
      h: 200,
      scale: 100,
      rotation: 0,
      opacity: 96,
      blend: 'source-over',
      shadowPreset: 'none',
      shadowBlur: 0,
      visible: true,
      locked: false,
      ...partial,
    });

    const makeText = (partial: Partial<StickerTextLayer> & { text: string; name: string }): StickerTextLayer => ({
      id: makeId('txt'),
      type: 'sticker',
      fontFamily,
      fontSize: 48,
      fontWeight: 700,
      align: 'center',
      letterSpacing: 0,
      lineHeight: 1.18,
      color: textColor,
      color2: accent,
      effect: fx.effect,
      curveRadius: 0,
      maxWidth: 880,
      outlineColor: '#090D18',
      outlineWidth: fx.outlineWidth,
      x: 540,
      y: H / 2,
      w: 880,
      h: 120,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: fx.shadowPreset,
      shadowBlur: fx.shadowBlur,
      visible: true,
      locked: false,
      ...partial,
    });

    // Logo (configured Brand Kit, editable placeholder, or omitted)
    const logoY = isFeed ? 112 : 175;
    if (config.includeBrandLogo && brand.logoAssetId) {
      layers.push({
        id: makeId('img'),
        type: 'image',
        assetId: brand.logoAssetId,
        name: brand.logoName ? `Logo · ${brand.logoName}` : 'Logo da Marca',
        x: 540,
        y: logoY,
        w: 240,
        h: 84,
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
        fitMode: 'contain',
      });
    } else if (config.includeBrandLogoPlaceholder !== false) {
      layers.push(
        makeText({
          name: 'Espaço Logo',
          text: 'SEU LOGO AQUI',
          fontFamily: 'JetBrains Mono',
          fontSize: 22,
          fontWeight: 700,
          effect: 'pill',
          color: '#CBD5E1',
          color2: '#1E293B',
          outlineWidth: 0,
          shadowPreset: 'none',
          shadowBlur: 0,
          x: 540,
          y: logoY,
          w: 280,
          h: 52,
        })
      );
    }

    // Header (Title + Period, omitted cleanly if blank)
    if (titleText) {
      const titleFontSize = titleText.length > 26 ? 54 : isFeed ? 64 : 72;
      layers.push(
        makeText({
          name: 'Título Ranking',
          text: titleText,
          fontSize: titleFontSize,
          y: titleY,
          w: 920,
          h: 105,
        })
      );
    }
    if (periodText) {
      const periodY = titleText ? titleY + (isFeed ? 80 : 92) : titleY;
      layers.push(
        makeText({
          name: 'Período do Ranking',
          text: periodText,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: isFeed ? 26 : 30,
          fontWeight: 700,
          effect: 'clean',
          outlineWidth: 0,
          color: accent,
          y: periodY,
          w: 880,
          h: 54,
        })
      );
    }

    if (chunks.length > 1) {
      layers.push(
        makeText({
          name: 'Indicador de Página',
          text: pageIdx === 0 ? `Pág. 1 de ${chunks.length}` : `Continuação · Pág. ${pageIdx + 1}/${chunks.length}`,
          fontFamily: 'JetBrains Mono',
          fontSize: 22,
          fontWeight: 700,
          effect: 'clean',
          outlineWidth: 0,
          color: '#CBD5E1',
          align: 'right',
          x: 805,
          y: isFeed ? 88 : 162,
          w: 360,
          maxWidth: 360,
          h: 42,
        })
      );
    }

    if (chunk.kind === 'podio-3col') {
      // Classic 3-column podium (used only when top 3 have distinct positions and concise names)
      const podiumOrder = [
        { idx: 1, colX: 196, boxH: isFeed ? 400 : 540, baseOffset: isFeed ? 68 : 96 },
        { idx: 0, colX: 540, boxH: isFeed ? 480 : 655, baseOffset: 0 },
        { idx: 2, colX: 884, boxH: isFeed ? 370 : 500, baseOffset: isFeed ? 88 : 120 },
      ];
      const podiumTopBase = contentTopY + (isFeed ? 16 : 52);

      podiumOrder.forEach((slot) => {
        const item = chunk.items[slot.idx];
        if (!item) return;
        const colors = getTierColors(item.tierIdx);
        const boxCenterY = podiumTopBase + slot.baseOffset + slot.boxH / 2;
        const pos = item.row.position.trim();
        const names = item.row.names.trim();
        const val = item.row.value.trim();

        layers.push(
          makeShape({
            name: `Pódio Bloco ${item.origIdx + 1}`,
            x: slot.colX,
            y: boxCenterY,
            w: 316,
            h: slot.boxH,
            fillColor: colors.bg,
            strokeColor: colors.border,
            strokeWidth: colors.strokeWidth,
            radius: 26,
          })
        );

        if (pos) {
          layers.push(
            makeText({
              name: `Posição ${item.origIdx + 1}`,
              text: pos,
              fontFamily: 'Oswald',
              fontSize: item.tierIdx === 0 ? 64 : 52,
              fontWeight: 700,
              effect: 'clean',
              outlineWidth: 0,
              color: colors.posColor,
              x: slot.colX,
              y: boxCenterY - slot.boxH / 2 + 64,
              w: 280,
              h: 76,
            })
          );
        }

        if (names) {
          const nameFont = names.length > 20 ? 28 : 34;
          layers.push(
            makeText({
              name: `Nomes ${item.origIdx + 1}`,
              text: names,
              fontFamily: 'Plus Jakarta Sans',
              fontSize: nameFont,
              fontWeight: 700,
              effect: 'clean',
              outlineWidth: 0,
              color: textColor,
              lineHeight: 1.2,
              x: slot.colX,
              y: boxCenterY + (val ? -8 : 20),
              w: 286,
              maxWidth: 274,
              h: slot.boxH - 175,
            })
          );
        }

        if (val) {
          layers.push(
            makeText({
              name: `Valor ${item.origIdx + 1}`,
              text: val,
              fontFamily: 'JetBrains Mono',
              fontSize: val.length > 15 ? 24 : 28,
              fontWeight: 700,
              effect: 'clean',
              outlineWidth: 0,
              color: colors.valColor,
              x: slot.colX,
              y: boxCenterY + slot.boxH / 2 - 54,
              w: 286,
              maxWidth: 274,
              h: 58,
            })
          );
        }
      });
    } else {
      // Equal-height tiered cards (ensures tied positions share identical height, width and color)
      let curY = contentTopY;
      chunk.items.forEach((item) => {
        const colors = getTierColors(item.tierIdx);
        const y = curY + item.cardH / 2;
        curY += item.cardH + cardGap;

        const pos = item.row.position.trim();
        const names = item.row.names.trim();
        const val = item.row.value.trim();

        layers.push(
          makeShape({
            name: `Linha Ranking ${item.origIdx + 1}`,
            x: 540,
            y,
            w: 916,
            h: item.cardH,
            fillColor: colors.bg,
            strokeColor: colors.border,
            strokeWidth: colors.strokeWidth,
            opacity: 96,
            radius: 24,
          })
        );

        if (pos) {
          layers.push(
            makeText({
              name: `Posição ${item.origIdx + 1}`,
              text: pos,
              fontFamily: 'Oswald',
              fontSize: pos.length > 5 ? 38 : item.tierIdx === 0 ? 56 : 48,
              fontWeight: 700,
              effect: 'clean',
              outlineWidth: 0,
              color: colors.posColor,
              align: 'left',
              x: 185,
              y,
              w: 155,
              maxWidth: 155,
              h: 76,
            })
          );
        }

        if (names) {
          const hasPos = Boolean(pos);
          const hasVal = Boolean(val);
          const nameX = hasPos ? (hasVal ? 510 : 610) : (hasVal ? 395 : 540);
          const nameW = hasPos ? (hasVal ? 450 : 670) : (hasVal ? 630 : 840);
          layers.push(
            makeText({
              name: `Nomes ${item.origIdx + 1}`,
              text: names,
              fontFamily: 'Plus Jakarta Sans',
              fontSize: item.nameFont,
              fontWeight: 700,
              effect: 'clean',
              outlineWidth: 0,
              color: textColor,
              align: hasPos ? 'left' : 'center',
              lineHeight: 1.18,
              x: nameX,
              y,
              w: nameW,
              maxWidth: nameW - 12,
              h: item.cardH - 18,
            })
          );
        }

        if (val) {
          layers.push(
            makeText({
              name: `Valor ${item.origIdx + 1}`,
              text: val,
              fontFamily: 'JetBrains Mono',
              fontSize: val.length > 14 ? 25 : 29,
              fontWeight: 700,
              effect: 'clean',
              outlineWidth: 0,
              color: colors.valColor,
              align: 'right',
              x: 848,
              y,
              w: 245,
              maxWidth: 240,
              h: 64,
            })
          );
        }
      });
    }

    // Optional footer notes (only on last page when non-empty)
    if (notesText && pageIdx === chunks.length - 1) {
      layers.push(
        makeText({
          name: 'Observações',
          text: notesText,
          fontFamily: 'Plus Jakarta Sans',
          fontSize: 25,
          fontWeight: 500,
          effect: 'clean',
          outlineWidth: 0,
          color: '#CBD5E1',
          x: 540,
          y: isFeed ? H - 108 : H - 195,
          w: 880,
          maxWidth: 860,
          h: 66,
        })
      );
    }

    if (brand.handle) {
      layers.push(
        makeText({
          name: 'Perfil',
          text: brand.handle,
          fontFamily: 'JetBrains Mono',
          fontSize: 26,
          effect: 'clean',
          outlineWidth: 0,
          color: '#94A3B8',
          x: 540,
          y: isFeed ? H - 56 : H - 125,
          w: 720,
          h: 48,
        })
      );
    }

    story.layers = layers;
    return story;
  });

  return { format, stories };
}

export function buildQuickCreateStories(
  config: QuickCreateConfig,
  brand: BrandKit
): { format: CanvasFormatId; stories: StoryDoc[] } {
  if (config.layoutId === 'ranking-semanal') {
    return buildQuickCreateRankingStories(config, brand);
  }
  return {
    format: 'story-9-16',
    stories: [buildQuickCreateStory(config, brand)],
  };
}
