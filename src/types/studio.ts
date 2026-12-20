export type ToolMode = 'select' | 'eyedropper' | 'brush-draw' | 'brush-text';

export type BlendMode = 'source-over' | 'multiply' | 'screen' | 'overlay' | 'soft-light';

export type ShadowPreset =
  | 'none'
  | 'soft'
  | 'strong'
  | 'float'
  | 'neon'
  | 'hard'
  | 'bottom'
  | 'warm'
  | 'glow';

export type ImageShape =
  | 'none'
  | 'circle'
  | 'arch'
  | 'polaroid'
  | 'star'
  | 'heart'
  | 'wave'
  | 'torn';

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
  | 'linkcta';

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
  | 'bounce'
  | 'wave';

export interface TextAnimationConfig {
  type: TextAnimationType;
  duration: number; // seconds (0.4 - 3.0)
  delay: number; // seconds (0 - 3.0)
}

export type BrushStyle = 'solid' | 'neon' | 'marker' | 'sparkles';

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
  | 'diagonal';

export type GridPreset = '2-split-v' | '2-split-h' | '3-editorial' | '4-quad';

export interface BaseLayer {
  id: string;
  name: string;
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
}

export interface ImageLayer extends BaseLayer {
  type: 'image';
  assetId: string;
  shape: ImageShape;
  radius: number;
  caption?: string;
}

export interface GridCell {
  id: string;
  assetId: string;
  zoom: number; // 1 to 3
  offsetX: number; // -1 to 1
  offsetY: number; // -1 to 1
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

export type StudioLayer =
  | ImageLayer
  | GridLayer
  | WidgetLayer
  | StickerTextLayer
  | BrushLayer;

export interface StoryFilterConfig {
  preset: string;
  intensity: number; // 0 to 100
  brightness: number; // 50 to 150
  contrast: number; // 50 to 150
  saturation: number; // 0 to 200
  temperature: number; // -100 to 100
  vignette: number; // 0 to 100
  scrimTop: number; // 0 to 100
  scrimBottom: number; // 0 to 100
}

export interface StoryGoboConfig {
  type: GoboType;
  opacity: number; // 0 to 100
  blur: number; // 0 to 50
  rotation: number; // -180 to 180
  color?: string;
}

export interface StoryEffectsConfig {
  grain: boolean;
  grainAmount: number; // 0 to 100
  lightLeak: boolean;
  lightLeakAmount: number; // 0 to 100
  softBloom: boolean;
  softBloomAmount: number; // 0 to 100
}

export interface StoryDoc {
  id: string;
  name: string;
  bg: string;
  frame?: StoryFrameType;
  layers: StudioLayer[];
  filter: StoryFilterConfig;
  gobo: StoryGoboConfig;
  effects: StoryEffectsConfig;
}

export interface BrandKit {
  handle: string;
  colors: [string, string, string, string, string];
  primaryFont: string;
  secondaryFont: string;
}

export interface BrushConfig {
  text: string;
  separator: string;
  size: number;
  style: BrushStyle;
  color: string;
}

export type StickerCategory = 'Frases' | 'Rotina' | 'Negócios' | 'Lote' | 'PNGs';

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

export interface UserTemplate {
  id: string;
  name: string;
  createdAt: number;
  thumbnailAssetId: string;
  storySnapshot: StoryDoc;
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
