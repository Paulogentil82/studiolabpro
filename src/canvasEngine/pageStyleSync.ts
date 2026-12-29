import {
  BrandKit,
  CanvasFormatId,
  getCanvasFormatSpec,
  ImageLayer,
  ShapeLayer,
  StickerTextLayer,
  StoryDoc,
  StudioLayer,
} from '../types/studio';

export type LogoAlignmentId =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export type LogoSyncAction = 'none' | 'add-or-update' | 'remove';
export type ExistingLogoPolicy = 'replace' | 'skip';

export interface PageStyleSyncOptions {
  referenceStoryId: string;
  targetStoryIds: string[];
  applyColors: boolean;
  applyFonts: boolean;
  applyTextStyles: boolean;
  applyCardsAndBanners: boolean;
  logoAction: LogoSyncAction;
  logoAlign: LogoAlignmentId;
  existingLogoPolicy: ExistingLogoPolicy;
  /** IDs of ambiguous logo-named image layers explicitly confirmed by the user to be treated as logos. */
  confirmedAmbiguousLogoLayerIds?: string[];
  logoNaturalWidth?: number;
  logoNaturalHeight?: number;
}

export interface AmbiguousLogoItem {
  storyId: string;
  storyName: string;
  layerId: string;
  layerName: string;
  assetId: string;
}

export interface PageSyncPreviewItem {
  storyId: string;
  storyName: string;
  isReference: boolean;
  hasExistingLogo: boolean;
  existingLogoCount: number;
  ambiguousLogoCount: number;
  textLayerCount: number;
  shapeLayerCount: number;
  nonLogoImageCount: number;
  warnings: string[];
}

export interface PageStyleSyncPreview {
  targets: PageSyncPreviewItem[];
  pagesWithExistingLogoCount: number;
  ambiguousLogos: AmbiguousLogoItem[];
  globalWarnings: string[];
  canApply: boolean;
}

function cloneDeep<T>(val: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(val);
  }
  return JSON.parse(JSON.stringify(val)) as T;
}

function normalizeName(name: string | undefined): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function hasLogoLikeName(name: string | undefined): boolean {
  const norm = normalizeName(name);
  return (
    norm === 'logo' ||
    norm === 'logo da marca' ||
    norm === 'logo oficial' ||
    norm === 'marca dagua' ||
    norm === "marca d'agua" ||
    norm === 'marca d’agua' ||
    norm.startsWith('logo ·') ||
    norm.startsWith('logo -') ||
    norm.startsWith('logo:')
  );
}

/**
 * Strict logo detection: ONLY matches an image whose assetId matches the Brand Kit logoAssetId.
 * Layer names alone never authorize removing or replacing an image.
 */
export function isStrictLogoLayer(layer: StudioLayer, brand: BrandKit): boolean {
  if (layer.type !== 'image') return false;
  return Boolean(brand.logoAssetId && layer.assetId === brand.logoAssetId);
}

/**
 * Ambiguous logo detection: image with a logo-like layer name whose assetId does NOT match
 * the current Brand Kit logoAssetId (e.g., old logo or a regular photo renamed to "Logo").
 * Preserved by default unless explicitly confirmed by the user.
 */
export function isAmbiguousLogoLayer(layer: StudioLayer, brand: BrandKit): boolean {
  if (layer.type !== 'image') return false;
  if (isStrictLogoLayer(layer, brand)) return false;
  return hasLogoLikeName(layer.name);
}

function isConfirmedTargetLogoLayer(
  layer: StudioLayer,
  brand: BrandKit,
  confirmedAmbiguousIds?: string[]
): boolean {
  if (isStrictLogoLayer(layer, brand)) return true;
  if (
    confirmedAmbiguousIds &&
    confirmedAmbiguousIds.length > 0 &&
    isAmbiguousLogoLayer(layer, brand) &&
    confirmedAmbiguousIds.includes(layer.id)
  ) {
    return true;
  }
  return false;
}

export function isLogoPlaceholderLayer(layer: StudioLayer): boolean {
  if (layer.type !== 'shape' && layer.type !== 'sticker') return false;
  const norm = normalizeName(layer.name);
  return (
    norm === 'espaco logo' ||
    norm === 'espaco do logo' ||
    norm === 'espaco do logo (editavel)' ||
    norm === 'indicacao de logo' ||
    norm === 'texto espaco do logo'
  );
}

export function computeLogoPlacement(
  format: CanvasFormatId,
  naturalWidth = 320,
  naturalHeight = 160,
  align: LogoAlignmentId = 'bottom-right'
): { x: number; y: number; w: number; h: number } {
  const spec = getCanvasFormatSpec(format);
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const aspect = safeW / safeH;
  const targetW = aspect >= 1 ? 220 : Math.max(72, Math.round(160 * aspect));
  const targetH = Math.max(40, Math.round(targetW / Math.max(0.25, aspect)));

  let x = Math.round(spec.width / 2);
  if (align.endsWith('left')) {
    x = Math.round(spec.safeSide + targetW / 2 + 12);
  } else if (align.endsWith('right')) {
    x = Math.round(spec.width - spec.safeSide - targetW / 2 - 12);
  }

  let y = Math.round(spec.height - spec.safeBottom - targetH / 2 - 12);
  if (align.startsWith('top')) {
    y = Math.round(spec.safeTop + targetH / 2 + 12);
  }

  return { x, y, w: targetW, h: targetH };
}

interface ExtractedReferenceStyle {
  bg: string;
  bgConfig?: StoryDoc['bgConfig'];
  titleFont: string;
  bodyFont: string;
  titleStyle?: Partial<StickerTextLayer>;
  bodyStyle?: Partial<StickerTextLayer>;
  cardStyle?: Partial<ShapeLayer>;
  accentColor: string;
  secondaryColor: string;
  lightColor: string;
  darkColor: string;
}

function extractReferenceStyle(ref: StoryDoc, brand: BrandKit): ExtractedReferenceStyle {
  const [primary, secondary, accent, light, dark] = brand.colors;
  const textLayers = ref.layers.filter((l): l is StickerTextLayer => l.type === 'sticker' && !isLogoPlaceholderLayer(l));
  const sortedBySize = [...textLayers].sort((a, b) => (b.fontSize || 0) - (a.fontSize || 0));
  const titleLayer = sortedBySize[0];
  const bodyLayer = sortedBySize[1] || sortedBySize[0];

  const shapeLayers = ref.layers.filter((l): l is ShapeLayer => l.type === 'shape' && !isLogoPlaceholderLayer(l));
  const refShape =
    shapeLayers.find((s) => s.fillColor && s.fillColor !== 'transparent') || shapeLayers[0];

  return {
    bg: ref.bg || dark || '#0F172A',
    bgConfig: ref.bgConfig ? cloneDeep(ref.bgConfig) : undefined,
    titleFont: titleLayer?.fontFamily || brand.primaryFont,
    bodyFont: bodyLayer?.fontFamily || brand.secondaryFont,
    titleStyle: titleLayer
      ? {
          effect: titleLayer.effect,
          color: titleLayer.color,
          color2: titleLayer.color2,
          outlineWidth: titleLayer.outlineWidth,
          outlineColor: titleLayer.outlineColor,
          shadowBlur: titleLayer.shadowBlur,
          shadowColor: titleLayer.shadowColor,
          fontWeight: titleLayer.fontWeight,
          letterSpacing: titleLayer.letterSpacing,
          lineHeight: titleLayer.lineHeight,
        }
      : undefined,
    bodyStyle: bodyLayer
      ? {
          effect: bodyLayer.effect,
          color: bodyLayer.color,
          color2: bodyLayer.color2,
          outlineWidth: bodyLayer.outlineWidth,
          outlineColor: bodyLayer.outlineColor,
          shadowBlur: bodyLayer.shadowBlur,
          shadowColor: bodyLayer.shadowColor,
          fontWeight: bodyLayer.fontWeight,
          letterSpacing: bodyLayer.letterSpacing,
          lineHeight: bodyLayer.lineHeight,
        }
      : undefined,
    cardStyle: refShape
      ? {
          fillColor: refShape.fillColor,
          fillColor2: refShape.fillColor2,
          strokeColor: refShape.strokeColor,
          strokeWidth: refShape.strokeWidth,
          radius: refShape.radius,
          opacity: refShape.opacity,
          shadowPreset: refShape.shadowPreset,
          shadowBlur: refShape.shadowBlur,
          shadowColor: refShape.shadowColor,
        }
      : undefined,
    accentColor: primary || '#845EF7',
    secondaryColor: secondary || accent || '#10B981',
    lightColor: light || '#FFFFFF',
    darkColor: dark || '#0F172A',
  };
}

export function previewPageStyleSync(
  stories: StoryDoc[],
  brand: BrandKit,
  _format: CanvasFormatId,
  options: PageStyleSyncOptions
): PageStyleSyncPreview {
  const refStory = stories.find((s) => s.id === options.referenceStoryId);
  const targetSet = new Set(options.targetStoryIds);
  const globalWarnings: string[] = [];

  if (!refStory) {
    globalWarnings.push('Selecione uma página de referência válida.');
  }

  const hasAnyFeature =
    options.applyColors ||
    options.applyFonts ||
    options.applyTextStyles ||
    options.applyCardsAndBanners ||
    options.logoAction !== 'none';

  if (!hasAnyFeature) {
    globalWarnings.push('Selecione pelo menos uma característica visual ou ação de logo para aplicar.');
  }

  if (options.logoAction === 'add-or-update' && !brand.logoAssetId) {
    globalWarnings.push(
      'Nenhum logo está configurado no Kit de Marca. Configure um logo no Kit de Marca ou escolha "Não alterar logo".'
    );
  }

  if (refStory && options.applyCardsAndBanners) {
    const refHasShapes = refStory.layers.some((l) => l.type === 'shape' && !isLogoPlaceholderLayer(l));
    if (!refHasShapes) {
      globalWarnings.push(
        'A página de referência não possui cartões ou faixas; serão usadas as cores da marca nos cartões das páginas de destino.'
      );
    }
  }

  const targets: PageSyncPreviewItem[] = [];
  const ambiguousLogos: AmbiguousLogoItem[] = [];
  let pagesWithExistingLogoCount = 0;

  for (const story of stories) {
    if (!targetSet.has(story.id)) continue;
    const strictLogos = story.layers.filter((l) => isStrictLogoLayer(l, brand));
    const ambiguous = story.layers.filter(
      (l): l is ImageLayer => isAmbiguousLogoLayer(l, brand)
    );
    const confirmedLogos = story.layers.filter((l) =>
      isConfirmedTargetLogoLayer(l, brand, options.confirmedAmbiguousLogoLayerIds)
    );

    for (const amb of ambiguous) {
      ambiguousLogos.push({
        storyId: story.id,
        storyName: story.name,
        layerId: amb.id,
        layerName: amb.name,
        assetId: amb.assetId,
      });
    }

    const hasExistingLogo = confirmedLogos.length > 0;
    if (hasExistingLogo) pagesWithExistingLogoCount += 1;

    const textLayerCount = story.layers.filter((l) => l.type === 'sticker' && !isLogoPlaceholderLayer(l)).length;
    const shapeLayerCount = story.layers.filter((l) => l.type === 'shape' && !isLogoPlaceholderLayer(l)).length;
    const nonLogoImageCount = story.layers.filter(
      (l) => l.type === 'image' && !isConfirmedTargetLogoLayer(l, brand, options.confirmedAmbiguousLogoLayerIds)
    ).length;

    const warnings: string[] = [];
    if (options.applyCardsAndBanners && shapeLayerCount === 0) {
      warnings.push('Sem cartões ou faixas editáveis nesta página.');
    }
    if (story.layers.some((l) => l.type === 'grid' || l.type === 'before-after')) {
      warnings.push('Grades e comparativos Antes/Depois mantêm suas fotos e estrutura intactas.');
    }
    if (ambiguous.length > 0 && options.logoAction !== 'none') {
      warnings.push(
        `${ambiguous.length} imagem(ns) com nome de logo mas asset diferente do Kit de Marca — preservada(s) por padrão.`
      );
    }
    if (strictLogos.length > 0 && options.logoAction === 'add-or-update') {
      warnings.push(
        options.existingLogoPolicy === 'skip'
          ? 'Já possui logo — será mantido como está.'
          : 'Já possui logo — será atualizado/reposicionado sem duplicar.'
      );
    }

    targets.push({
      storyId: story.id,
      storyName: story.name,
      isReference: story.id === options.referenceStoryId,
      hasExistingLogo,
      existingLogoCount: confirmedLogos.length,
      ambiguousLogoCount: ambiguous.length,
      textLayerCount,
      shapeLayerCount,
      nonLogoImageCount,
      warnings,
    });
  }

  const canApply =
    Boolean(refStory) &&
    targets.length > 0 &&
    hasAnyFeature &&
    !(options.logoAction === 'add-or-update' && !brand.logoAssetId);

  return {
    targets,
    pagesWithExistingLogoCount,
    ambiguousLogos,
    globalWarnings,
    canApply,
  };
}

export function applyPageStyleSync(
  stories: StoryDoc[],
  brand: BrandKit,
  format: CanvasFormatId,
  options: PageStyleSyncOptions
): StoryDoc[] {
  const refStory = stories.find((s) => s.id === options.referenceStoryId);
  if (!refStory) return stories;

  const targetSet = new Set(options.targetStoryIds);
  if (targetSet.size === 0) return stories;

  const refStyle = extractReferenceStyle(refStory, brand);
  const logoPlacement = computeLogoPlacement(
    format,
    options.logoNaturalWidth,
    options.logoNaturalHeight,
    options.logoAlign
  );

  return stories.map((story) => {
    if (!targetSet.has(story.id)) return story;

    const cloned = cloneDeep(story);

    // 1. Background colors (only when applyColors is true)
    if (options.applyColors) {
      cloned.bg = refStyle.bg;
      if (refStyle.bgConfig) {
        cloned.bgConfig = cloneDeep(refStyle.bgConfig);
      }
    }

    // Identify largest sticker on this page to distinguish headline vs body
    const stickers = cloned.layers.filter(
      (l): l is StickerTextLayer => l.type === 'sticker' && !isLogoPlaceholderLayer(l)
    );
    const maxFontSize = stickers.reduce((m, s) => Math.max(m, s.fontSize || 0), 0);
    let headlineAssigned = false;

    // 2. Style layers safely without ever changing text content, names, dates, photos, or positions
    let nextLayers: StudioLayer[] = cloned.layers.map((layer) => {
      if (layer.type === 'sticker' && !isLogoPlaceholderLayer(layer)) {
        const isHeadline =
          !headlineAssigned && ((layer.fontSize || 0) >= maxFontSize || (layer.fontSize || 0) >= 56);
        if (isHeadline) headlineAssigned = true;

        const next: StickerTextLayer = { ...layer };
        const styleSrc = isHeadline ? refStyle.titleStyle : refStyle.bodyStyle;

        if (options.applyFonts) {
          next.fontFamily = isHeadline ? refStyle.titleFont : refStyle.bodyFont;
        }
        if (options.applyColors) {
          if (styleSrc?.color) next.color = styleSrc.color;
          if (styleSrc?.color2) next.color2 = styleSrc.color2;
          else next.color2 = isHeadline ? refStyle.accentColor : refStyle.secondaryColor;
          next.shadowColor = styleSrc?.shadowColor || refStyle.accentColor;
        }
        if (options.applyTextStyles && styleSrc) {
          next.effect = styleSrc.effect ?? next.effect;
          next.outlineWidth = styleSrc.outlineWidth ?? next.outlineWidth;
          next.outlineColor = styleSrc.outlineColor ?? next.outlineColor;
          next.shadowBlur = styleSrc.shadowBlur ?? next.shadowBlur;
          next.fontWeight = styleSrc.fontWeight ?? next.fontWeight;
          next.letterSpacing = styleSrc.letterSpacing ?? next.letterSpacing;
          next.lineHeight = styleSrc.lineHeight ?? next.lineHeight;
        }
        return next;
      }

      if (layer.type === 'shape' && !isLogoPlaceholderLayer(layer)) {
        const next: ShapeLayer = { ...layer };
        const isTransparentFrame = next.fillColor === 'transparent';
        if (options.applyCardsAndBanners) {
          if (refStyle.cardStyle) {
            if (!isTransparentFrame) {
              next.fillColor = refStyle.cardStyle.fillColor ?? next.fillColor;
              next.fillColor2 = refStyle.cardStyle.fillColor2 ?? next.fillColor2;
            }
            next.strokeColor = refStyle.cardStyle.strokeColor ?? next.strokeColor;
            next.strokeWidth = refStyle.cardStyle.strokeWidth ?? next.strokeWidth;
            next.radius = refStyle.cardStyle.radius ?? next.radius;
            next.opacity = refStyle.cardStyle.opacity ?? next.opacity;
            next.shadowPreset = refStyle.cardStyle.shadowPreset ?? next.shadowPreset;
            next.shadowBlur = refStyle.cardStyle.shadowBlur ?? next.shadowBlur;
            next.shadowColor = refStyle.cardStyle.shadowColor ?? next.shadowColor;
          } else if (options.applyColors && !isTransparentFrame) {
            next.fillColor = refStyle.accentColor;
            next.fillColor2 = refStyle.secondaryColor;
          }
        } else if (options.applyColors && !isTransparentFrame) {
          next.fillColor = refStyle.accentColor;
          next.fillColor2 = refStyle.secondaryColor;
        }
        return next;
      }

      if (layer.type === 'widget' && options.applyColors) {
        return { ...layer, color: refStyle.accentColor };
      }

      if (
        layer.type === 'image' &&
        !isConfirmedTargetLogoLayer(layer, brand, options.confirmedAmbiguousLogoLayerIds) &&
        options.applyColors &&
        (layer.borderWidth ?? 0) > 0
      ) {
        return { ...layer, borderColor: refStyle.lightColor };
      }

      return layer;
    });

    // 3. Logo handling across selected pages (NEVER removes or replaces unconfirmed images!)
    if (options.logoAction === 'remove') {
      nextLayers = nextLayers.filter(
        (l) => !isConfirmedTargetLogoLayer(l, brand, options.confirmedAmbiguousLogoLayerIds)
      );
    } else if (options.logoAction === 'add-or-update' && brand.logoAssetId) {
      const existingLogos = nextLayers.filter((l) =>
        isConfirmedTargetLogoLayer(l, brand, options.confirmedAmbiguousLogoLayerIds)
      );
      if (existingLogos.length > 0 && options.existingLogoPolicy === 'skip') {
        // Keep existing logo untouched
      } else {
        // Remove any logo placeholders and duplicate confirmed logos, keeping at most 1 updated logo layer
        const firstLogoId = existingLogos[0]?.id;
        nextLayers = nextLayers.filter(
          (l) =>
            !isLogoPlaceholderLayer(l) &&
            (!isConfirmedTargetLogoLayer(l, brand, options.confirmedAmbiguousLogoLayerIds) ||
              l.id === firstLogoId)
        );

        if (firstLogoId) {
          nextLayers = nextLayers.map((l) =>
            l.id === firstLogoId && l.type === 'image'
              ? {
                  ...l,
                  assetId: brand.logoAssetId!,
                  name: brand.logoName ? `Logo · ${brand.logoName}` : l.name,
                  x: logoPlacement.x,
                  y: logoPlacement.y,
                  w: logoPlacement.w,
                  h: logoPlacement.h,
                  fitMode: 'contain',
                  scale: 100,
                  rotation: 0,
                }
              : l
          );
        } else {
          const newLogoLayer: ImageLayer = {
            id: `logo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: 'image',
            name: brand.logoName ? `Logo · ${brand.logoName}` : 'Logo da Marca',
            assetId: brand.logoAssetId,
            x: logoPlacement.x,
            y: logoPlacement.y,
            w: logoPlacement.w,
            h: logoPlacement.h,
            scale: 100,
            rotation: 0,
            opacity: 92,
            blend: 'source-over',
            shadowPreset: 'soft',
            shadowBlur: 10,
            visible: true,
            locked: false,
            shape: 'none',
            radius: 0,
            fitMode: 'contain',
          };
          nextLayers.push(newLogoLayer);
        }
      }
    }

    cloned.layers = nextLayers;
    return cloned;
  });
}
