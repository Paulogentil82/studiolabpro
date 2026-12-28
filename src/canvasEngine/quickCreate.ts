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

  const perListPage = isFeed ? 4 : 5;
  type PageChunk = { kind: 'podio' | 'lista'; items: QuickCreateRankingRow[]; startIndex: number };
  const chunks: PageChunk[] = [];

  if (style === 'podio') {
    chunks.push({ kind: 'podio', items: effectiveRows.slice(0, 3), startIndex: 0 });
    for (let i = 3; i < effectiveRows.length; i += perListPage) {
      chunks.push({ kind: 'lista', items: effectiveRows.slice(i, i + perListPage), startIndex: i });
    }
  } else {
    for (let i = 0; i < effectiveRows.length; i += perListPage) {
      chunks.push({ kind: 'lista', items: effectiveRows.slice(i, i + perListPage), startIndex: i });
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
    const hasLogoSlot = (config.includeBrandLogo && Boolean(brand.logoAssetId)) || config.includeBrandLogoPlaceholder !== false;
    const titleY = isFeed ? (hasLogoSlot ? 215 : 145) : (hasLogoSlot ? 315 : 230);
    if (titleText) {
      const titleFontSize = titleText.length > 26 ? 56 : isFeed ? 66 : 74;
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
      const periodY = titleText ? titleY + (isFeed ? 82 : 95) : titleY;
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
          text: `Pág. ${pageIdx + 1} de ${chunks.length}`,
          fontFamily: 'JetBrains Mono',
          fontSize: 22,
          fontWeight: 700,
          effect: 'clean',
          outlineWidth: 0,
          color: '#94A3B8',
          align: 'right',
          x: 865,
          y: isFeed ? 92 : 165,
          w: 220,
          h: 40,
        })
      );
    }

    const contentTopY = periodText
      ? titleY + (titleText ? (isFeed ? 155 : 185) : 75)
      : titleText
      ? titleY + (isFeed ? 105 : 125)
      : isFeed
      ? 230
      : 320;

    if (chunk.kind === 'podio') {
      // Visual 3-column podium: 2nd (left), 1st (center elevated), 3rd (right)
      const podiumOrder = [
        { idx: 1, colX: 205, boxH: isFeed ? 390 : 530, baseOffset: isFeed ? 70 : 100, border: '#94A3B8', posColor: '#CBD5E1', bg: '#151E2E' },
        { idx: 0, colX: 540, boxH: isFeed ? 470 : 650, baseOffset: 0, border: '#FACC15', posColor: '#FACC15', bg: '#1F2937' },
        { idx: 2, colX: 875, boxH: isFeed ? 360 : 490, baseOffset: isFeed ? 90 : 125, border: accent, posColor: accent, bg: '#151E2E' },
      ];
      const podiumTopBase = contentTopY + (isFeed ? 20 : 60);

      podiumOrder.forEach((slot) => {
        const row = chunk.items[slot.idx];
        if (!row) return;
        const boxCenterY = podiumTopBase + slot.baseOffset + slot.boxH / 2;
        const pos = row.position.trim();
        const names = row.names.trim();
        const val = row.value.trim();

        layers.push(
          makeShape({
            name: `Pódio Bloco ${slot.idx + 1}`,
            x: slot.colX,
            y: boxCenterY,
            w: 306,
            h: slot.boxH,
            fillColor: slot.bg,
            strokeColor: slot.border,
            strokeWidth: slot.idx === 0 ? 5 : 3,
            radius: 26,
          })
        );

        if (pos) {
          layers.push(
            makeText({
              name: `Posição ${slot.idx + 1}`,
              text: pos,
              fontFamily: 'Oswald',
              fontSize: slot.idx === 0 ? 64 : 52,
              fontWeight: 700,
              effect: 'clean',
              outlineWidth: 0,
              color: slot.posColor,
              x: slot.colX,
              y: boxCenterY - slot.boxH / 2 + 64,
              w: 270,
              h: 76,
            })
          );
        }

        if (names) {
          const nameFont = names.length > 36 ? 24 : names.length > 22 ? 28 : 32;
          layers.push(
            makeText({
              name: `Nomes ${slot.idx + 1}`,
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
              w: 274,
              maxWidth: 262,
              h: slot.boxH - 175,
            })
          );
        }

        if (val) {
          layers.push(
            makeText({
              name: `Valor ${slot.idx + 1}`,
              text: val,
              fontFamily: 'JetBrains Mono',
              fontSize: val.length > 16 ? 22 : 26,
              fontWeight: 700,
              effect: 'clean',
              outlineWidth: 0,
              color: slot.idx === 0 ? '#FDE047' : '#CBD5E1',
              x: slot.colX,
              y: boxCenterY + slot.boxH / 2 - 54,
              w: 274,
              maxWidth: 264,
              h: 58,
            })
          );
        }
      });
    } else {
      // Lista layout (fits 5 in 9:16, 4 in 4:5 cleanly without clipping)
      const count = chunk.items.length;
      const availBottom = H - (isFeed ? (notesText ? 165 : 110) : (notesText ? 255 : 190));
      const availH = Math.max(420, availBottom - contentTopY);
      const rowStep = Math.min(isFeed ? 195 : 225, Math.floor(availH / Math.max(1, count)));
      const rowH = Math.max(122, rowStep - 26);
      const strokePalette = ['#FACC15', '#94A3B8', accent, 'rgba(255,255,255,0.22)'];

      chunk.items.forEach((row, localIdx) => {
        const globalIdx = chunk.startIndex + localIdx;
        const y = contentTopY + rowH / 2 + localIdx * rowStep;
        const stroke = strokePalette[Math.min(globalIdx, strokePalette.length - 1)];
        const posColor = globalIdx === 0 ? '#FACC15' : globalIdx === 1 ? '#CBD5E1' : accent;
        const pos = row.position.trim();
        const names = row.names.trim();
        const val = row.value.trim();

        layers.push(
          makeShape({
            name: `Linha Ranking ${globalIdx + 1}`,
            x: 540,
            y,
            w: 916,
            h: rowH,
            fillColor: globalIdx === 0 ? '#1F2937' : '#151E2E',
            strokeColor: stroke,
            strokeWidth: globalIdx === 0 ? 4 : 2,
            opacity: 96,
            radius: 24,
          })
        );

        if (pos) {
          layers.push(
            makeText({
              name: `Posição ${globalIdx + 1}`,
              text: pos,
              fontFamily: 'Oswald',
              fontSize: pos.length > 5 ? 36 : count <= 4 ? 54 : 46,
              fontWeight: 700,
              effect: 'clean',
              outlineWidth: 0,
              color: posColor,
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
          const nameFont = names.length > 34 ? 26 : names.length > 22 ? 30 : count <= 4 ? 36 : 32;
          layers.push(
            makeText({
              name: `Nomes ${globalIdx + 1}`,
              text: names,
              fontFamily: 'Plus Jakarta Sans',
              fontSize: nameFont,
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
              h: rowH - 18,
            })
          );
        }

        if (val) {
          layers.push(
            makeText({
              name: `Valor ${globalIdx + 1}`,
              text: val,
              fontFamily: 'JetBrains Mono',
              fontSize: val.length > 14 ? 24 : count <= 4 ? 28 : 25,
              fontWeight: 600,
              effect: 'clean',
              outlineWidth: 0,
              color: globalIdx === 0 ? '#FDE047' : '#CBD5E1',
              align: 'right',
              x: 848,
              y,
              w: 245,
              maxWidth: 240,
              h: 60,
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
          fontSize: 24,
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
