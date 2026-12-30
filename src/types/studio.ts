export type ToolMode = 'select' | 'eyedropper' | 'brush-draw' | 'brush-text';

export type CanvasFormatId = 'story-9-16' | 'feed-4-5' | 'post-1-1' | 'carousel-4-5';

export interface CanvasFormatSpec {
  id: CanvasFormatId;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  safeTop: number;
  safeBottom: number;
  safeSide: number;
  isCarousel?: boolean;
}

export const CANVAS_FORMATS: CanvasFormatSpec[] = [
  {
    id: 'story-9-16',
    label: 'Story / Reels (9:16)',
    shortLabel: '9:16',
    width: 1080,
    height: 1920,
    safeTop: 250,
    safeBottom: 300,
    safeSide: 90,
  },
  {
    id: 'feed-4-5',
    label: 'Feed Retrato (4:5)',
    shortLabel: '4:5',
    width: 1080,
    height: 1350,
    safeTop: 80,
    safeBottom: 80,
    safeSide: 72,
  },
  {
    id: 'post-1-1',
    label: 'Post Quadrado (1:1)',
    shortLabel: '1:1',
    width: 1080,
    height: 1080,
    safeTop: 72,
    safeBottom: 72,
    safeSide: 72,
  },
  {
    id: 'carousel-4-5',
    label: 'Carrossel Contínuo (4:5)',
    shortLabel: 'Carrossel',
    width: 1080,
    height: 1350,
    safeTop: 80,
    safeBottom: 100,
    safeSide: 64,
    isCarousel: true,
  },
];

export function getCanvasFormatSpec(id?: CanvasFormatId): CanvasFormatSpec {
  return CANVAS_FORMATS.find((f) => f.id === id) || CANVAS_FORMATS[0];
}

export interface ProjectAudioConfig {
  assetId: string;
  name: string;
  durationSec: number;
  startSec: number;
  volume: number; // 0 to 100
  fadeOutSec: number; // 0 to 3.0
  enabled: boolean;
}

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'soft-light'
  | 'darken'
  | 'lighten'
  | 'difference';

export type ShadowPreset =
  | 'none'
  | 'soft'
  | 'strong'
  | 'float'
  | 'neon'
  | 'hard'
  | 'bottom'
  | 'warm'
  | 'glow'
  | 'dir-right'
  | 'dir-left'
  | 'dir-top'
  | 'rim-light';

export type ImageShape =
  | 'none'
  | 'circle'
  | 'arch'
  | 'polaroid'
  | 'star'
  | 'heart'
  | 'wave'
  | 'torn'
  | 'blob'
  | 'organic-leaf'
  | 'scallop'
  | 'phone-frame';

export type KenBurnsPreset =
  | 'none'
  | 'zoom-in'
  | 'zoom-out'
  | 'pan-left'
  | 'pan-right'
  | 'zoom-pan';

export type PhotoFilmPreset =
  | 'none'
  | 'portra400'
  | 'cine-teal'
  | 'moody-dark'
  | 'editorial-clean'
  | 'fuji-velvia'
  | 'bw-noir'
  | 'golden-hour'
  | 'warm-vintage';

export interface PhotoGradingConfig {
  filterPreset?: string; // Per-photo preset ID (from FILTER_PRESETS), independent of story.filter
  filterIntensity?: number; // 0 to 100
  filmPreset?: PhotoFilmPreset;
  brightness?: number; // 50 to 150
  contrast?: number; // 50 to 150
  saturation?: number; // 0 to 200
  temperature?: number; // -100 to 100
  blur?: number; // 0 to 24 px
  vignette?: number; // 0 to 100
  fade?: number; // 0 to 100
  duotoneEnabled?: boolean;
  duotoneDark?: string;
  duotoneLight?: string;
  duotoneIntensity?: number; // 0 to 100
}

export type WidgetType =
  | 'enquete'
  | 'checklist'
  | 'music'
  | 'pergunta'
  | 'clock'
  | 'glasscard'
  | 'notification'
  | 'rating'
  | 'calendar'
  | 'linkcta'
  | 'countdown'
  | 'testimonial'
  | 'qrcode';

export type StoryFrameType = 'none' | 'viewfinder' | 'film35mm' | 'editorial' | 'polaroid-frame';

export type WidgetTheme = 'glass' | 'light' | 'dark' | 'brand';

export type TextAlignMode = 'left' | 'center' | 'right';

export type TextEffectStyle =
  | 'clean'
  | 'highlight'
  | 'curved'
  | 'gradient'
  | 'diecut'
  | 'neon'
  | 'extrude'
  | 'pill';

export type TextAnimationType =
  | 'none'
  | 'fade'
  | 'typewriter'
  | 'pop'
  | 'slide-up'
  | 'slide-left'
  | 'zoom-in'
  | 'bounce'
  | 'wave';

export interface TextAnimationConfig {
  type: TextAnimationType;
  duration: number; // seconds (0.4 - 3.0)
  delay: number; // seconds (0 - 3.0)
}

export type LayerAnimationType = TextAnimationType;
export type LayerAnimationConfig = TextAnimationConfig;

export type StoryTransitionType = 'none' | 'fade' | 'slide-left' | 'zoom' | 'wipe-up';

export type BrushStyle = 'solid' | 'neon' | 'marker' | 'dashed' | 'dotted' | 'sparkles';

export type GoboType =
  | 'none'
  | 'persiana'
  | 'folhas'
  | 'janela'
  | 'spotlight'
  | 'palmeira'
  | 'arco'
  | 'veneziana'
  | 'grades'
  | 'monstera'
  | 'diagonal'
  | 'eucalipto'
  | 'prisma'
  | 'cortina';

export type GoboBlendMode = 'source-over' | 'multiply' | 'soft-light' | 'overlay';

export type GrainStyle = 'mono' | 'color' | 'soft';

export type LightLeakStyle = 'warm' | 'prism' | 'rose' | 'vintage';

export type GridPreset = '2-split-v' | '2-split-h' | '3-editorial' | '4-quad';

export type VectorShapeKind =
  | 'rect'
  | 'circle'
  | 'pill'
  | 'line'
  | 'arrow'
  | 'star'
  | 'badge'
  | 'swipe-tag';

export type ShapeFillMode = 'solid' | 'gradient' | 'outline';

export interface BaseLayer {
  id: string;
  name: string;
  groupId?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  scale: number;
  rotation: number;
  opacity: number;
  blend: BlendMode;
  shadowPreset: ShadowPreset;
  shadowBlur: number;
  shadowColor?: string;
  visible: boolean;
  locked: boolean;
  animation?: LayerAnimationConfig;
}

export type PhotoFitMode = 'cover' | 'contain';
export type PhotoLetterboxMode = 'blur' | 'solid';

export interface ImageLayer extends BaseLayer {
  type: 'image';
  assetId: string;
  shape: ImageShape;
  radius: number;
  caption?: string;
  flipX?: boolean;
  flipY?: boolean;
  fitMode?: PhotoFitMode; // default 'cover' (Preencher) | 'contain' (Foto inteira)
  letterboxMode?: PhotoLetterboxMode; // default 'blur' | 'solid'
  letterboxColor?: string; // solid backdrop color in contain mode
  cropZoom?: number; // 1.0 to 3.0
  cropX?: number; // -1 to 1
  cropY?: number; // -1 to 1
  borderWidth?: number; // 0 to 28
  borderColor?: string;
  kenBurns?: KenBurnsPreset;
  grading?: PhotoGradingConfig;
}

export interface BeforeAfterLayer extends BaseLayer {
  type: 'before-after';
  beforeAssetId: string;
  afterAssetId: string;
  splitPercent: number; // 10 to 90
  orientation: 'vertical' | 'horizontal';
  beforeLabel: string;
  afterLabel: string;
  radius: number;
  dividerColor: string;
  animateSweep?: boolean;
  beforeFitMode?: PhotoFitMode;
  beforeLetterboxMode?: PhotoLetterboxMode;
  beforeLetterboxColor?: string;
  beforeCropZoom?: number; // 1.0 to 3.0
  beforeCropX?: number; // -1 to 1
  beforeCropY?: number; // -1 to 1
  afterFitMode?: PhotoFitMode;
  afterLetterboxMode?: PhotoLetterboxMode;
  afterLetterboxColor?: string;
  afterCropZoom?: number; // 1.0 to 3.0
  afterCropX?: number; // -1 to 1
  afterCropY?: number; // -1 to 1
  beforeGrading?: PhotoGradingConfig;
  afterGrading?: PhotoGradingConfig;
}

export interface GridCell {
  id: string;
  assetId: string;
  zoom: number; // 1 to 3
  offsetX: number; // -1 to 1
  offsetY: number; // -1 to 1
  fitMode?: PhotoFitMode;
  letterboxMode?: PhotoLetterboxMode;
  letterboxColor?: string;
}

export interface GridLayer extends BaseLayer {
  type: 'grid';
  gridPreset: GridPreset;
  gap: number;
  radius: number;
  cells: GridCell[];
}

export interface ChecklistItem {
  text: string;
  checked: boolean;
}

export interface WidgetLayer extends BaseLayer {
  type: 'widget';
  widgetType: WidgetType;
  theme: WidgetTheme;
  color: string;
  title: string;
  subtitle?: string;
  options: string[];
  pollVotes?: [number, number];
  checklistItems?: ChecklistItem[];
  coverAssetId?: string;
  badgeText?: string;
  ratingValue?: number;
  // Countdown widget
  targetDateIso?: string;
  // Testimonial widget
  avatarAssetId?: string;
  authorName?: string;
  authorRole?: string;
  // Real QR Code widget
  qrKind?: 'link' | 'whatsapp' | 'pix';
  qrValue?: string;
  qrFgColor?: string;
  qrBgColor?: string;
}

export interface StickerTextLayer extends BaseLayer {
  type: 'sticker';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  italic?: boolean;
  align: TextAlignMode;
  letterSpacing: number;
  lineHeight: number;
  color: string;
  color2: string; // For gradient or highlight bg
  effect: TextEffectStyle;
  curveRadius: number; // For curved text
  curveStrength?: number; // -100 (downward smile) to +100 (upward arch), 0 = straight
  textGradient?: boolean; // Composable gradient fill on any text (straight or curved)
  textGradientAngle?: number; // 0 to 360 degrees
  neonGlow?: number; // 0 to 60 composable luminous halo
  neonColor?: string; // Custom neon glow tint
  maxWidth: number;
  outlineColor: string;
  outlineWidth: number;
  animation?: TextAnimationConfig;
}

export interface BrushPoint {
  x: number;
  y: number;
}

export interface BrushGlyph {
  ch: string;
  x: number;
  y: number;
  a: number;
}

export interface BrushLayer extends BaseLayer {
  type: 'brush';
  mode: 'brush-draw' | 'brush-text';
  style: BrushStyle;
  color: string;
  size: number;
  points: BrushPoint[];
  glyphs: BrushGlyph[];
}

export interface ShapeLayer extends BaseLayer {
  type: 'shape';
  shapeKind: VectorShapeKind;
  fillMode: ShapeFillMode;
  fillColor: string;
  fillColor2?: string;
  strokeColor: string;
  strokeWidth: number;
  radius: number;
  dashed?: boolean;
  labelText?: string;
  labelColor?: string;
  autoRole?: 'slide-number' | 'swipe-arrow';
}

export type StudioLayer =
  | ImageLayer
  | BeforeAfterLayer
  | GridLayer
  | WidgetLayer
  | StickerTextLayer
  | BrushLayer
  | ShapeLayer;

export interface StoryFilterConfig {
  preset: string;
  intensity: number; // 0 to 100
  brightness: number; // 50 to 150
  contrast: number; // 50 to 150
  saturation: number; // 0 to 200
  temperature: number; // -100 to 100
  tintShift?: number; // -100 (green) to 100 (magenta)
  fade?: number; // 0 to 100 (matte lifted blacks)
  clarity?: number; // 0 to 100 (micro-contrast boost)
  splitTone?: number; // -100 (cool teal shadows) to 100 (warm amber tone)
  vignette: number; // 0 to 100
  scrimTop: number; // 0 to 100
  scrimBottom: number; // 0 to 100
  duotoneEnabled?: boolean;
  duotoneDark?: string;
  duotoneLight?: string;
  duotoneIntensity?: number;
}

export interface StoryGoboConfig {
  type: GoboType;
  opacity: number; // 0 to 100
  blur: number; // 0 to 50
  rotation: number; // -180 to 180
  color?: string;
  scale?: number; // 50 to 180 (%)
  offsetX?: number; // -400 to 400 (px)
  offsetY?: number; // -400 to 400 (px)
  blend?: GoboBlendMode;
}

export interface StoryEffectsConfig {
  grain: boolean;
  grainAmount: number; // 0 to 100
  grainSize?: number; // 1.0 to 3.0
  grainType?: GrainStyle;
  lightLeak: boolean;
  lightLeakAmount: number; // 0 to 100
  lightLeakStyle?: LightLeakStyle;
  softBloom: boolean;
  softBloomAmount: number; // 0 to 100
  filmDust?: boolean;
  filmDustAmount?: number; // 0 to 100
}

export type BackgroundMode = 'solid' | 'gradient' | 'radial';

export type BackgroundPattern =
  | 'none'
  | 'grid'
  | 'dots'
  | 'stripes'
  | 'checker'
  | 'paper'
  | 'mesh'
  | 'noise-fine';

export interface StoryBackgroundConfig {
  mode: BackgroundMode;
  color1: string;
  color2: string;
  angle: number; // 0 to 360
  pattern: BackgroundPattern;
  patternColor?: string;
  patternOpacity: number; // 5 to 100
  patternScale: number; // 50 to 200
}

export type ReelsCaptionStyle = 'karaoke-pop' | 'box-bold' | 'neon-reels' | 'editorial-pill';

export interface ReelsCaptionCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface ReelsCaptionsConfig {
  enabled: boolean;
  style: ReelsCaptionStyle;
  yPercent: number; // 18 to 88
  fontSize: number; // 34 to 82
  accentColor: string;
  cues: ReelsCaptionCue[];
}

export interface StoryDoc {
  id: string;
  name: string;
  bg: string;
  bgConfig?: StoryBackgroundConfig;
  frame?: StoryFrameType;
  transition?: StoryTransitionType;
  durationSec?: number; // optional custom playback duration (2.5 - 12s)
  reelsCaptions?: ReelsCaptionsConfig;
  layers: StudioLayer[];
  filter: StoryFilterConfig;
  gobo: StoryGoboConfig;
  effects: StoryEffectsConfig;
}

export type EditorialStatus =
  | 'rascunho'
  | 'ideia'
  | 'producao'
  | 'revisao'
  | 'pronto'
  | 'agendado'
  | 'publicado';

export interface ProjectCaptionData {
  caption: string;
  hashtags: string;
  bio?: string;
  whatsappMessage?: string;
  referenceLink?: string;
  personalNotes?: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  canvasFormat?: CanvasFormatId;
  audio?: ProjectAudioConfig | null;
  captionData?: ProjectCaptionData;
  editorialStatus?: EditorialStatus;
  scheduledDate?: string; // YYYY-MM-DD
  scheduledTime?: string; // HH:mm
  stories: StoryDoc[];
  currentStoryId: string;
  brand: BrandKit;
  thumbnailDataUrl?: string;
  reuseAttemptToken?: string;
  createdAt: number;
  updatedAt: number;
}

export type SavedBrandStyleKind = 'text' | 'card' | 'frame' | 'shadow';

export interface SavedBrandStyle {
  id: string;
  name: string;
  kind: SavedBrandStyleKind;
  style: CopiedLayerStyle;
  createdAt: number;
}

export interface LibraryPreferences {
  favoriteTemplates: string[];
  recentTemplates: string[];
}

export interface BrandKit {
  handle: string;
  colors: [string, string, string, string, string];
  primaryFont: string;
  secondaryFont: string;
  logoAssetId?: string;
  logoName?: string;
  savedStyles?: SavedBrandStyle[];
}

export interface CopiedLayerStyle {
  sourceType: StudioLayer['type'];
  opacity: number;
  blend: BlendMode;
  shadowPreset: ShadowPreset;
  shadowBlur: number;
  shadowColor?: string;
  animation?: LayerAnimationConfig;
  // Text-specific
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  italic?: boolean;
  align?: TextAlignMode;
  letterSpacing?: number;
  lineHeight?: number;
  color?: string;
  color2?: string;
  effect?: TextEffectStyle;
  curveStrength?: number;
  textGradient?: boolean;
  neonGlow?: number;
  neonColor?: string;
  outlineColor?: string;
  outlineWidth?: number;
  // Widget-specific
  widgetTheme?: WidgetTheme;
  widgetColor?: string;
  // Image-specific
  imageShape?: ImageShape;
  imageRadius?: number;
  borderWidth?: number;
  borderColor?: string;
  kenBurns?: KenBurnsPreset;
  photoGrading?: PhotoGradingConfig;
  // Shape-specific
  shapeFillMode?: ShapeFillMode;
  shapeFillColor?: string;
  shapeFillColor2?: string;
  shapeStrokeColor?: string;
  shapeStrokeWidth?: number;
  shapeRadius?: number;
}

export interface CopiedStoryStyle {
  bg: string;
  bgConfig?: StoryBackgroundConfig;
  frame?: StoryFrameType;
  transition?: StoryTransitionType;
  filter: StoryFilterConfig;
  gobo: StoryGoboConfig;
  effects: StoryEffectsConfig;
}

export interface BrushConfig {
  text: string;
  separator: string;
  size: number;
  style: BrushStyle;
  color: string;
}

export type StickerCategory =
  | 'Frases'
  | 'Rotina'
  | 'Negócios'
  | 'Geométricas'
  | 'Badges IG'
  | 'Lote'
  | 'PNGs';

export interface SavedSticker {
  id: string;
  name: string;
  assetId: string;
  category: StickerCategory;
  favorite: boolean;
  createdAt: number;
  width: number;
  height: number;
}

export type PersonalTemplateCategory =
  | 'PH Personal'
  | 'Treinos'
  | 'Rankings'
  | 'Antes e Depois'
  | 'Educativo'
  | 'Agenda'
  | 'Geral';

export interface UserTemplate {
  id: string;
  name: string;
  createdAt: number;
  thumbnailAssetId: string;
  storySnapshot: StoryDoc;
  category?: PersonalTemplateCategory | string;
  description?: string;
  canvasFormat?: CanvasFormatId;
  storiesSnapshot?: StoryDoc[];
  includesPhotos?: boolean;
  includesBrandLogo?: boolean;
}

export interface AssetRecord {
  id: string;
  dataUrl: string;
  mimeType: string;
  name: string;
  createdAt: number;
}

export interface DemoPhotoItem {
  assetId: string;
  name: string;
  dataUrl: string;
}

export type InspectorTab =
  | 'modelos'
  | 'fotos'
  | 'filtros'
  | 'widgets'
  | 'figurinhas'
  | 'pincel'
  | 'marca';

export interface SnapGuides {
  vCenter: boolean;
  hCenter: boolean;
  safeLeft: boolean;
  safeRight: boolean;
  safeTop: boolean;
  safeBottom: boolean;
  label: string;
}
