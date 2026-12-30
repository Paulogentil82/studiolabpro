import { adaptStoryToFormat } from '../canvasEngine/magicResize';
import type {
  CanvasFormatId,
  PersonalTemplateCategory,
  StickerTextLayer,
  StoryDoc,
  UserTemplate,
} from '../types/studio';
import {
  classifySafeCleanableField,
  type CleanableFieldKey,
  inspectReusableProjectFields,
  type ProjectReuseInspection,
  type ReusePrepMode,
} from './projectReuse';

export const PERSONAL_TEMPLATE_CATEGORIES: PersonalTemplateCategory[] = [
  'PH Personal',
  'Treinos',
  'Rankings',
  'Antes e Depois',
  'Educativo',
  'Agenda',
  'Geral',
];

function cloneDeep<T>(val: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(val);
  }
  return JSON.parse(JSON.stringify(val)) as T;
}

export function getTemplateStories(tpl: UserTemplate): StoryDoc[] {
  if (Array.isArray(tpl.storiesSnapshot) && tpl.storiesSnapshot.length > 0) {
    return tpl.storiesSnapshot;
  }
  return [tpl.storySnapshot];
}

export function getTemplatePageCount(tpl: UserTemplate): number {
  return getTemplateStories(tpl).length;
}

export function getTemplateFormat(tpl: UserTemplate): CanvasFormatId {
  return tpl.canvasFormat || 'story-9-16';
}

export interface TemplateMediaInspection {
  pageCount: number;
  photoCount: number;
  textCount: number;
  includesPhotos: boolean;
  includesBrandLogo: boolean;
}

export function inspectTemplateMediaInfo(
  stories: StoryDoc[],
  brandLogoAssetId?: string
): TemplateMediaInspection {
  let photoCount = 0;
  let textCount = 0;
  let includesBrandLogo = false;

  for (const story of stories) {
    for (const layer of story.layers || []) {
      if (layer.type === 'image') {
        if (brandLogoAssetId && layer.assetId === brandLogoAssetId) {
          includesBrandLogo = true;
        } else if (layer.assetId) {
          photoCount += 1;
        }
      } else if (layer.type === 'before-after') {
        if (layer.beforeAssetId || layer.afterAssetId) {
          photoCount += (layer.beforeAssetId ? 1 : 0) + (layer.afterAssetId ? 1 : 0);
        }
      } else if (layer.type === 'grid') {
        const filledCells = (layer.cells || []).filter((c) => Boolean(c.assetId)).length;
        photoCount += filledCells;
      } else if (layer.type === 'sticker') {
        textCount += 1;
      }
    }
  }

  return {
    pageCount: stories.length,
    photoCount,
    textCount,
    includesPhotos: photoCount > 0,
    includesBrandLogo,
  };
}

export function inspectPersonalTemplateFields(tpl: UserTemplate): ProjectReuseInspection {
  return inspectReusableProjectFields(getTemplateStories(tpl));
}

export interface BuildPersonalTemplateInput {
  id?: string;
  name: string;
  category?: string;
  description?: string;
  canvasFormat: CanvasFormatId;
  stories: StoryDoc[];
  thumbnailAssetId: string;
  brandLogoAssetId?: string;
  now?: number;
}

export function buildPersonalTemplateRecord(input: BuildPersonalTemplateInput): UserTemplate {
  const now = input.now ?? Date.now();
  const clonedStories = cloneDeep(input.stories);
  const media = inspectTemplateMediaInfo(clonedStories, input.brandLogoAssetId);
  const trimmedName = input.name.trim() || 'Meu Modelo';
  const trimmedCategory = (input.category || 'PH Personal').trim() || 'PH Personal';
  const trimmedDesc = (input.description || '').trim();

  return {
    id: input.id || `tpl_${now}_${Math.random().toString(36).slice(2, 6)}`,
    name: trimmedName,
    createdAt: now,
    thumbnailAssetId: input.thumbnailAssetId,
    storySnapshot: clonedStories[0],
    storiesSnapshot: clonedStories,
    canvasFormat: input.canvasFormat,
    category: trimmedCategory,
    ...(trimmedDesc ? { description: trimmedDesc } : {}),
    includesPhotos: media.includesPhotos,
    includesBrandLogo: media.includesBrandLogo,
  };
}

export interface CloneTemplateStoriesOptions {
  prepMode?: ReusePrepMode;
  cleanFields?: CleanableFieldKey[];
  selectedCleanLayerIds?: string[];
}

export function cloneTemplateStoriesForProject(
  tpl: UserTemplate,
  targetFormat: CanvasFormatId,
  options?: CloneTemplateStoriesOptions,
  now: number = Date.now()
): StoryDoc[] {
  const sourceFormat = getTemplateFormat(tpl);
  const rawStories = getTemplateStories(tpl);
  const cleanSet = new Set(
    options?.prepMode === 'clean-selected' ? options.cleanFields || [] : []
  );
  const hasExplicitLayerSelection =
    options?.prepMode === 'clean-selected' && Array.isArray(options.selectedCleanLayerIds);
  const selectedLayerSet = new Set(options?.selectedCleanLayerIds || []);

  return rawStories.map((rawStory, sIdx) => {
    const cloned = cloneDeep(rawStory);
    cloned.id = `story_${now}_${sIdx}_${Math.random().toString(36).slice(2, 6)}`;
    cloned.layers = (cloned.layers || []).map((layer, lIdx) => {
      const originalLayerId = layer.id;
      const clonedLayer = cloneDeep(layer);
      clonedLayer.id = `layer_${now}_${sIdx}_${lIdx}_${Math.random().toString(36).slice(2, 6)}`;
      if (clonedLayer.type === 'sticker' && options?.prepMode === 'clean-selected') {
        const match = classifySafeCleanableField(clonedLayer);
        if (match && cleanSet.has(match.key)) {
          if (!hasExplicitLayerSelection || selectedLayerSet.has(originalLayerId)) {
            (clonedLayer as StickerTextLayer).text = match.replacementText;
          }
        }
      }
      return clonedLayer;
    });

    if (sourceFormat !== targetFormat) {
      return adaptStoryToFormat(cloned, sourceFormat, targetFormat);
    }
    return cloned;
  });
}
