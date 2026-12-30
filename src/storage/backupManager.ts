import {
  AssetRecord,
  BrandKit,
  CanvasFormatId,
  LibraryPreferences,
  ProjectAudioConfig,
  ProjectCaptionData,
  ProjectRecord,
  SavedSticker,
  StoryDoc,
  StudioLayer,
  UserTemplate,
} from '../types/studio';
import { AtomicRestoreBatch, WorkspacePayload } from './indexedDB';
import { sanitizeTemplateIdList } from './libraryPreferences';

const VALID_LAYER_TYPES = new Set<StudioLayer['type']>([
  'image',
  'before-after',
  'grid',
  'widget',
  'sticker',
  'brush',
  'shape',
]);

export const BACKUP_FORMAT_VERSION = '3.3';

export interface ActiveEditorSnapshotInput {
  activeProjectId: string;
  projects: ProjectRecord[];
  stories: StoryDoc[];
  currentStoryId: string;
  brand: BrandKit;
  canvasFormat: CanvasFormatId;
  projectAudio: ProjectAudioConfig | null;
  captionData: ProjectCaptionData;
  now?: number;
}

export interface NormalizedBackupData {
  kind: 'single-project' | 'full-backup';
  version: string;
  exportedAt?: string;
  projects: ProjectRecord[];
  stickers: SavedSticker[];
  userTemplates: UserTemplate[];
  assets: Record<string, string>;
  libraryPreferences?: LibraryPreferences;
}

export interface BackupSummary {
  kind: 'single-project' | 'full-backup';
  projectsCount: number;
  storiesCount: number;
  stickersCount: number;
  templatesCount: number;
  assetsCount: number;
  missingAssetIds: string[];
  collisions: {
    projects: number;
    assets: number;
    stickers: number;
    templates: number;
  };
  projectNames: string[];
}

export interface BackupValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  normalized?: NormalizedBackupData;
  missingAssetIds: string[];
}

export interface MergeRestorePlan {
  batch: AtomicRestoreBatch;
  mergedProjects: ProjectRecord[];
  mergedStickers: SavedSticker[];
  mergedTemplates: UserTemplate[];
  restoredProjects: ProjectRecord[];
  firstRestoredProject: ProjectRecord;
  collisions: {
    projects: number;
    assets: number;
    stickers: number;
    templates: number;
  };
}

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isNonEmptyString(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

export function buildActiveProjectSnapshot(input: ActiveEditorSnapshotInput): {
  updatedProject: ProjectRecord | null;
  updatedProjects: ProjectRecord[];
  workspace: WorkspacePayload;
} {
  const now = input.now ?? Date.now();
  const workspace: WorkspacePayload = {
    key: 'main',
    activeProjectId: input.activeProjectId,
    canvasFormat: input.canvasFormat,
    audio: input.projectAudio ? deepClone(input.projectAudio) : null,
    captionData: deepClone(input.captionData),
    stories: deepClone(input.stories),
    currentStoryId: input.currentStoryId,
    brand: deepClone(input.brand),
    updatedAt: now,
  };

  if (!input.activeProjectId) {
    return {
      updatedProject: null,
      updatedProjects: deepClone(input.projects),
      workspace,
    };
  }

  const existing = input.projects.find((p) => p.id === input.activeProjectId);
  if (!existing) {
    return {
      updatedProject: null,
      updatedProjects: deepClone(input.projects),
      workspace,
    };
  }

  const updatedProject: ProjectRecord = {
    ...deepClone(existing),
    canvasFormat: input.canvasFormat,
    audio: input.projectAudio ? deepClone(input.projectAudio) : null,
    captionData: deepClone(input.captionData),
    stories: deepClone(input.stories),
    currentStoryId: input.currentStoryId,
    brand: deepClone(input.brand),
    updatedAt: now,
  };

  const updatedProjects = input.projects.map((p) =>
    p.id === input.activeProjectId ? updatedProject : p
  );

  return { updatedProject, updatedProjects, workspace };
}

export function collectAssetIdsFromStories(
  stories: StoryDoc[],
  stickers: SavedSticker[] = [],
  templates: UserTemplate[] = [],
  brand?: BrandKit,
  audio?: ProjectAudioConfig | null
): string[] {
  const ids = new Set<string>();
  const scanStory = (s: StoryDoc) => {
    if (!s || !Array.isArray(s.layers)) return;
    for (const l of s.layers) {
      if (!l) continue;
      if (l.type === 'image' && isNonEmptyString(l.assetId)) ids.add(l.assetId);
      if (l.type === 'before-after') {
        if (isNonEmptyString(l.beforeAssetId)) ids.add(l.beforeAssetId);
        if (isNonEmptyString(l.afterAssetId)) ids.add(l.afterAssetId);
      }
      if (l.type === 'grid' && Array.isArray(l.cells)) {
        for (const c of l.cells) {
          if (c && isNonEmptyString(c.assetId)) ids.add(c.assetId);
        }
      }
      if (l.type === 'widget') {
        if (isNonEmptyString(l.coverAssetId)) ids.add(l.coverAssetId);
        if (isNonEmptyString(l.avatarAssetId)) ids.add(l.avatarAssetId);
      }
    }
  };

  stories.forEach(scanStory);
  stickers.forEach((st) => {
    if (st && isNonEmptyString(st.assetId)) ids.add(st.assetId);
  });
  templates.forEach((t) => {
    if (!t) return;
    if (isNonEmptyString(t.thumbnailAssetId)) ids.add(t.thumbnailAssetId);
    if (t.storySnapshot) scanStory(t.storySnapshot);
    if (Array.isArray(t.storiesSnapshot)) {
      t.storiesSnapshot.forEach((st) => scanStory(st));
    }
  });
  if (brand && isNonEmptyString(brand.logoAssetId)) ids.add(brand.logoAssetId);
  if (audio && isNonEmptyString(audio.assetId)) ids.add(audio.assetId);
  return Array.from(ids);
}

export function collectAssetIdsFromProjects(
  projects: ProjectRecord[],
  stickers: SavedSticker[] = [],
  templates: UserTemplate[] = [],
  fallbackBrand?: BrandKit
): string[] {
  const ids = new Set<string>();
  for (const p of projects) {
    const pIds = collectAssetIdsFromStories(p.stories, [], [], p.brand, p.audio);
    pIds.forEach((id) => ids.add(id));
  }
  const extraIds = collectAssetIdsFromStories([], stickers, templates, fallbackBrand, null);
  extraIds.forEach((id) => ids.add(id));
  return Array.from(ids);
}

export function rewriteAssetIdsInStory(story: StoryDoc, map: Map<string, string>): StoryDoc {
  const remap = (id?: string) => (id && map.has(id) ? map.get(id)! : id);
  return {
    ...story,
    layers: story.layers.map((layer) => {
      if (layer.type === 'image') {
        return { ...layer, assetId: remap(layer.assetId) || layer.assetId };
      }
      if (layer.type === 'before-after') {
        return {
          ...layer,
          beforeAssetId: remap(layer.beforeAssetId) || layer.beforeAssetId,
          afterAssetId: remap(layer.afterAssetId) || layer.afterAssetId,
        };
      }
      if (layer.type === 'grid') {
        return {
          ...layer,
          cells: layer.cells.map((cell) => ({
            ...cell,
            assetId: remap(cell.assetId) || cell.assetId,
          })),
        };
      }
      if (layer.type === 'widget') {
        return {
          ...layer,
          coverAssetId: remap(layer.coverAssetId),
          avatarAssetId: remap(layer.avatarAssetId),
        };
      }
      return layer;
    }),
  };
}

export function rewriteAssetIdsInProject(project: ProjectRecord, map: Map<string, string>): ProjectRecord {
  const remap = (id?: string) => (id && map.has(id) ? map.get(id)! : id);
  const cloned = deepClone(project);
  return {
    ...cloned,
    stories: cloned.stories.map((st) => rewriteAssetIdsInStory(st, map)),
    brand: cloned.brand
      ? {
          ...cloned.brand,
          logoAssetId: remap(cloned.brand.logoAssetId),
        }
      : cloned.brand,
    audio: cloned.audio
      ? {
          ...cloned.audio,
          assetId: remap(cloned.audio.assetId) || cloned.audio.assetId,
        }
      : cloned.audio,
  };
}

function validateStory(story: unknown, path: string, errors: string[]): story is StoryDoc {
  if (!isPlainObject(story)) {
    errors.push(`${path}: formato de página inválido.`);
    return false;
  }
  if (!isNonEmptyString(story.id)) {
    errors.push(`${path}: campo "id" ausente ou inválido.`);
    return false;
  }
  if (typeof story.name !== 'string') {
    errors.push(`${path}: campo "name" inválido.`);
    return false;
  }
  if (!Array.isArray(story.layers)) {
    errors.push(`${path}: campo "layers" deve ser uma lista.`);
    return false;
  }
  for (let i = 0; i < story.layers.length; i++) {
    const layer = story.layers[i];
    if (!isPlainObject(layer)) {
      errors.push(`${path}.layers[${i}]: camada inválida.`);
      return false;
    }
    if (!isNonEmptyString(layer.id)) {
      errors.push(`${path}.layers[${i}]: camada sem "id" válido.`);
      return false;
    }
    if (typeof layer.type !== 'string' || !VALID_LAYER_TYPES.has(layer.type as StudioLayer['type'])) {
      errors.push(`${path}.layers[${i}]: tipo de camada desconhecido ("${String(layer.type)}").`);
      return false;
    }
  }
  return true;
}

function validateProject(project: unknown, path: string, errors: string[]): project is ProjectRecord {
  if (!isPlainObject(project)) {
    errors.push(`${path}: estrutura de projeto inválida.`);
    return false;
  }
  if (!isNonEmptyString(project.id)) {
    errors.push(`${path}: projeto sem "id" válido.`);
    return false;
  }
  if (!isNonEmptyString(project.name)) {
    errors.push(`${path}: projeto sem "name" válido.`);
    return false;
  }
  if (!Array.isArray(project.stories) || project.stories.length === 0) {
    errors.push(`${path}: projeto deve conter ao menos 1 página em "stories".`);
    return false;
  }
  let ok = true;
  for (let i = 0; i < project.stories.length; i++) {
    if (!validateStory(project.stories[i], `${path}.stories[${i}]`, errors)) {
      ok = false;
    }
  }
  return ok;
}

export function validateBackupJson(
  rawText: string,
  options?: {
    expectedKind?: 'single-project' | 'full-backup' | 'any';
    knownLocalAssetIds?: Set<string>;
  }
): BackupValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const expectedKind = options?.expectedKind ?? 'any';

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      valid: false,
      errors: ['Arquivo JSON inválido ou corrompido (erro de sintaxe).'],
      warnings: [],
      missingAssetIds: [],
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      valid: false,
      errors: ['O arquivo JSON não contém um objeto de backup válido.'],
      warnings: [],
      missingAssetIds: [],
    };
  }

  // Version check
  const rawVersion = parsed.version;
  let version = 'legacy';
  if (rawVersion !== undefined) {
    if (typeof rawVersion !== 'string' && typeof rawVersion !== 'number') {
      errors.push('Campo "version" inválido.');
    } else {
      version = String(rawVersion).trim();
      const major = Number(version.split('.')[0]);
      if (!Number.isFinite(major) || major <= 0 || major > 4) {
        errors.push(`Versão de backup não suportada: "${version}".`);
      }
    }
  }

  // Detect type
  const rawType = parsed.type;
  let kind: 'single-project' | 'full-backup';
  if (rawType === 'full-backup') {
    kind = 'full-backup';
  } else if (rawType === 'single-project') {
    kind = 'single-project';
  } else if (rawType !== undefined) {
    return {
      valid: false,
      errors: [`Tipo de arquivo não reconhecido: "${String(rawType)}".`],
      warnings: [],
      missingAssetIds: [],
    };
  } else if (Array.isArray(parsed.projects)) {
    kind = 'full-backup';
  } else if (isPlainObject(parsed.project) || Array.isArray(parsed.stories)) {
    kind = 'single-project';
  } else {
    return {
      valid: false,
      errors: ['Estrutura não reconhecida: nenhum projeto ou lista de projetos encontrada.'],
      warnings: [],
      missingAssetIds: [],
    };
  }

  if (expectedKind === 'single-project' && kind === 'full-backup') {
    return {
      valid: false,
      errors: ['Este arquivo é um Backup Geral com múltiplos projetos. Use "Restaurar Backup Geral".'],
      warnings: [],
      missingAssetIds: [],
    };
  }

  // Extract projects array
  let rawProjects: unknown[] = [];
  if (kind === 'full-backup') {
    if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) {
      errors.push('Backup geral deve conter um array "projects" não vazio.');
    } else {
      rawProjects = parsed.projects;
    }
  } else {
    if (isPlainObject(parsed.project)) {
      rawProjects = [parsed.project];
    } else if (Array.isArray(parsed.stories)) {
      // Legacy format where stories are at top level
      const legacyStories = parsed.stories;
      const firstStoryId =
        isPlainObject(legacyStories[0]) && isNonEmptyString(legacyStories[0].id)
          ? legacyStories[0].id
          : 'story_1';
      rawProjects = [
        {
          id: isNonEmptyString(parsed.id) ? parsed.id : `proj_legacy_${Date.now()}`,
          name: isNonEmptyString(parsed.name) ? parsed.name : 'Projeto Importado',
          canvasFormat: parsed.canvasFormat || 'story-9-16',
          audio: parsed.audio || null,
          captionData: parsed.captionData || { caption: '', hashtags: '', bio: '' },
          stories: legacyStories,
          currentStoryId: isNonEmptyString(parsed.currentStoryId) ? parsed.currentStoryId : firstStoryId,
          brand: parsed.brand || {
            handle: '@seu.usuario',
            colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'],
            primaryFont: 'Playfair Display',
            secondaryFont: 'Montserrat',
          },
          createdAt: typeof parsed.createdAt === 'number' ? parsed.createdAt : Date.now(),
          updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
        },
      ];
    } else {
      errors.push('Arquivo de projeto não contém o objeto "project" nem "stories".');
    }
  }

  // Validate each project
  const validProjects: ProjectRecord[] = [];
  for (let i = 0; i < rawProjects.length; i++) {
    if (validateProject(rawProjects[i], `projects[${i}]`, errors)) {
      const p = deepClone(rawProjects[i] as ProjectRecord);
      if (!p.stories.some((s) => s.id === p.currentStoryId)) {
        p.currentStoryId = p.stories[0].id;
      }
      validProjects.push(p);
    }
  }

  // Validate stickers
  const validStickers: SavedSticker[] = [];
  if (parsed.stickers !== undefined) {
    if (!Array.isArray(parsed.stickers)) {
      errors.push('Campo "stickers" deve ser uma lista.');
    } else {
      for (let i = 0; i < parsed.stickers.length; i++) {
        const st = parsed.stickers[i];
        if (!isPlainObject(st) || !isNonEmptyString(st.id) || !isNonEmptyString(st.name) || !isNonEmptyString(st.assetId)) {
          errors.push(`stickers[${i}]: figurinha com campos obrigatórios inválidos.`);
        } else {
          validStickers.push(deepClone(st as unknown as SavedSticker));
        }
      }
    }
  }

  // Validate userTemplates
  const validTemplates: UserTemplate[] = [];
  if (parsed.userTemplates !== undefined) {
    if (!Array.isArray(parsed.userTemplates)) {
      errors.push('Campo "userTemplates" deve ser uma lista.');
    } else {
      for (let i = 0; i < parsed.userTemplates.length; i++) {
        const tp = parsed.userTemplates[i];
        const snapshotValid =
          isPlainObject(tp) &&
          isNonEmptyString(tp.id) &&
          isNonEmptyString(tp.name) &&
          isNonEmptyString(tp.thumbnailAssetId) &&
          validateStory(tp.storySnapshot, `userTemplates[${i}].storySnapshot`, errors);
        let multiValid = true;
        if (snapshotValid && tp.storiesSnapshot !== undefined) {
          if (!Array.isArray(tp.storiesSnapshot) || tp.storiesSnapshot.length === 0) {
            errors.push(`userTemplates[${i}].storiesSnapshot deve ser uma lista não vazia.`);
            multiValid = false;
          } else {
            for (let sIdx = 0; sIdx < tp.storiesSnapshot.length; sIdx++) {
              if (!validateStory(tp.storiesSnapshot[sIdx], `userTemplates[${i}].storiesSnapshot[${sIdx}]`, errors)) {
                multiValid = false;
              }
            }
          }
        }
        if (!snapshotValid || !multiValid) {
          errors.push(`userTemplates[${i}]: template de usuário inválido.`);
        } else {
          validTemplates.push(deepClone(tp as unknown as UserTemplate));
        }
      }
    }
  }

  // Validate assets map
  const validAssets: Record<string, string> = {};
  if (parsed.assets !== undefined) {
    if (!isPlainObject(parsed.assets)) {
      errors.push('Campo "assets" deve ser um mapa chave-valor.');
    } else {
      for (const [assetId, dataUrl] of Object.entries(parsed.assets)) {
        if (!isNonEmptyString(assetId)) {
          errors.push('Asset com identificador vazio encontrado no backup.');
          continue;
        }
        if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
          errors.push(`Asset "${assetId}" possui conteúdo inválido (esperado data URL).`);
          continue;
        }
        validAssets[assetId] = dataUrl;
      }
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      warnings,
      missingAssetIds: [],
    };
  }

  // Cross-check referenced assets
  const referencedIds = collectAssetIdsFromProjects(validProjects, validStickers, validTemplates);
  const missingAssetIds: string[] = [];
  for (const id of referencedIds) {
    const inBackup = Object.prototype.hasOwnProperty.call(validAssets, id);
    const inLocal = options?.knownLocalAssetIds?.has(id) ?? false;
    if (!inBackup && !inLocal) {
      missingAssetIds.push(id);
    }
  }

  if (missingAssetIds.length > 0) {
    warnings.push(
      `${missingAssetIds.length} arquivo(s) de mídia referenciado(s) não estão incluídos no backup nem no dispositivo.`
    );
  }

  let libraryPreferences: LibraryPreferences | undefined;
  if (isPlainObject(parsed.libraryPreferences)) {
    const rawPrefs = parsed.libraryPreferences as Record<string, unknown>;
    const favoriteTemplates = sanitizeTemplateIdList(rawPrefs.favoriteTemplates, 100);
    const recentTemplates = sanitizeTemplateIdList(rawPrefs.recentTemplates, 16);
    if (favoriteTemplates.length > 0 || recentTemplates.length > 0) {
      libraryPreferences = { favoriteTemplates, recentTemplates };
    }
  }

  return {
    valid: true,
    errors: [],
    warnings,
    missingAssetIds,
    normalized: {
      kind,
      version,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : undefined,
      projects: validProjects,
      stickers: validStickers,
      userTemplates: validTemplates,
      assets: validAssets,
      libraryPreferences,
    },
  };
}

export function planMergedRestore(
  normalized: NormalizedBackupData,
  existing: {
    projects: ProjectRecord[];
    stickers: SavedSticker[];
    templates: UserTemplate[];
    knownAssets: Map<string, string>;
  },
  options?: {
    collisionSuffix?: string;
    now?: number;
  }
): MergeRestorePlan {
  const now = options?.now ?? Date.now();
  const suffix = options?.collisionSuffix ?? 'Restaurado';
  let seq = 0;
  const nextUniqueId = (prefix: string, used: Set<string>): string => {
    let candidate = `${prefix}_${now}_${++seq}_${Math.random().toString(36).slice(2, 6)}`;
    while (used.has(candidate)) {
      candidate = `${prefix}_${now}_${++seq}_${Math.random().toString(36).slice(2, 6)}`;
    }
    used.add(candidate);
    return candidate;
  };

  // 1. Resolve asset ID collisions
  const usedAssetIds = new Set<string>(existing.knownAssets.keys());
  const assetIdMap = new Map<string, string>();
  const assetRecordsToWrite: AssetRecord[] = [];
  let remappedAssets = 0;

  for (const [origId, dataUrl] of Object.entries(normalized.assets)) {
    const existingData = existing.knownAssets.get(origId);
    let finalId = origId;

    if (existingData !== undefined) {
      if (existingData === dataUrl) {
        // Identical asset already exists; reuse safely without overwriting anything different
        finalId = origId;
        // Still ensure persisted if it was only in memory (unless it's a procedural demo photo)
        if (!origId.startsWith('demo_')) {
          const mimeMatch = dataUrl.match(/^data:([^;]+);/);
          assetRecordsToWrite.push({
            id: finalId,
            dataUrl,
            mimeType: mimeMatch ? mimeMatch[1] : 'image/png',
            name: 'Backup Asset',
            createdAt: now,
          });
        }
        continue;
      } else {
        // Collision with different bytes -> allocate a new unique ID so existing asset is preserved
        finalId = nextUniqueId('asset_rest', usedAssetIds);
        assetIdMap.set(origId, finalId);
        remappedAssets++;
      }
    } else {
      usedAssetIds.add(origId);
    }

    const mimeMatch = dataUrl.match(/^data:([^;]+);/);
    assetRecordsToWrite.push({
      id: finalId,
      dataUrl,
      mimeType: mimeMatch ? mimeMatch[1] : 'image/png',
      name: 'Backup Asset',
      createdAt: now,
    });
  }

  // 2. Resolve project ID collisions & rewrite all internal asset references
  const usedProjectIds = new Set<string>(existing.projects.map((p) => p.id));
  const restoredProjects: ProjectRecord[] = [];
  let remappedProjects = 0;

  for (const rawProj of normalized.projects) {
    const rewritten = rewriteAssetIdsInProject(rawProj, assetIdMap);
    let finalId = rewritten.id;
    let finalName = rewritten.name;

    if (usedProjectIds.has(finalId)) {
      finalId = nextUniqueId('proj_rest', usedProjectIds);
      finalName = `${rewritten.name} (${suffix})`;
      remappedProjects++;
    } else {
      usedProjectIds.add(finalId);
    }

    restoredProjects.push({
      ...rewritten,
      id: finalId,
      name: finalName,
      updatedAt: now,
    });
  }

  // 3. Resolve sticker ID collisions & rewrite asset references
  const usedStickerIds = new Set<string>(existing.stickers.map((s) => s.id));
  const restoredStickers: SavedSticker[] = [];
  let remappedStickers = 0;

  for (const rawStk of normalized.stickers) {
    const cloned = deepClone(rawStk);
    const mappedAssetId = assetIdMap.get(cloned.assetId) || cloned.assetId;
    let finalId = cloned.id;
    if (usedStickerIds.has(finalId)) {
      finalId = nextUniqueId('stk_rest', usedStickerIds);
      remappedStickers++;
    } else {
      usedStickerIds.add(finalId);
    }
    restoredStickers.push({
      ...cloned,
      id: finalId,
      assetId: mappedAssetId,
    });
  }

  // 4. Resolve template ID collisions & rewrite thumbnail + storySnapshot asset references
  const usedTemplateIds = new Set<string>(existing.templates.map((t) => t.id));
  const restoredTemplates: UserTemplate[] = [];
  let remappedTemplates = 0;

  for (const rawTpl of normalized.userTemplates) {
    const cloned = deepClone(rawTpl);
    const mappedThumbId = assetIdMap.get(cloned.thumbnailAssetId) || cloned.thumbnailAssetId;
    const mappedStory = rewriteAssetIdsInStory(cloned.storySnapshot, assetIdMap);
    const mappedStoriesSnapshot = Array.isArray(cloned.storiesSnapshot)
      ? cloned.storiesSnapshot.map((st) => rewriteAssetIdsInStory(st, assetIdMap))
      : undefined;
    let finalId = cloned.id;
    if (usedTemplateIds.has(finalId)) {
      finalId = nextUniqueId('tpl_rest', usedTemplateIds);
      remappedTemplates++;
    } else {
      usedTemplateIds.add(finalId);
    }
    restoredTemplates.push({
      ...cloned,
      id: finalId,
      thumbnailAssetId: mappedThumbId,
      storySnapshot: mappedStory,
      ...(mappedStoriesSnapshot ? { storiesSnapshot: mappedStoriesSnapshot } : {}),
    });
  }

  const firstRestoredProject = restoredProjects[0];

  // Merge: preserve ALL existing projects, stickers, and templates alongside the restored ones
  const mergedProjects = [...restoredProjects, ...existing.projects];
  const mergedStickers = [...restoredStickers, ...existing.stickers];
  const mergedTemplates = [...restoredTemplates, ...existing.templates];

  const workspace: WorkspacePayload = {
    key: 'main',
    activeProjectId: firstRestoredProject.id,
    canvasFormat: firstRestoredProject.canvasFormat || 'story-9-16',
    audio: firstRestoredProject.audio ? deepClone(firstRestoredProject.audio) : null,
    captionData: firstRestoredProject.captionData
      ? deepClone(firstRestoredProject.captionData)
      : { caption: '', hashtags: '', bio: '' },
    stories: deepClone(firstRestoredProject.stories),
    currentStoryId: firstRestoredProject.currentStoryId || firstRestoredProject.stories[0].id,
    brand: deepClone(firstRestoredProject.brand),
    updatedAt: now,
  };

  return {
    batch: {
      assets: assetRecordsToWrite,
      projects: restoredProjects,
      stickers: restoredStickers,
      templates: restoredTemplates,
      workspace,
    },
    mergedProjects,
    mergedStickers,
    mergedTemplates,
    restoredProjects,
    firstRestoredProject,
    collisions: {
      projects: remappedProjects,
      assets: remappedAssets,
      stickers: remappedStickers,
      templates: remappedTemplates,
    },
  };
}

export function buildSingleProjectExportPayload(
  project: ProjectRecord,
  assets: Record<string, string>,
  missingAssetIds: string[] = []
) {
  return {
    type: 'single-project' as const,
    version: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    incomplete: missingAssetIds.length > 0 ? true : undefined,
    missingAssetIds: missingAssetIds.length > 0 ? missingAssetIds : undefined,
    project: deepClone(project),
    assets,
  };
}

export function buildFullBackupExportPayload(
  projects: ProjectRecord[],
  stickers: SavedSticker[],
  userTemplates: UserTemplate[],
  brand: BrandKit,
  assets: Record<string, string>,
  missingAssetIds: string[] = [],
  libraryPreferences?: LibraryPreferences
) {
  return {
    type: 'full-backup' as const,
    version: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    incomplete: missingAssetIds.length > 0 ? true : undefined,
    missingAssetIds: missingAssetIds.length > 0 ? missingAssetIds : undefined,
    projects: deepClone(projects),
    stickers: deepClone(stickers),
    userTemplates: deepClone(userTemplates),
    brand: deepClone(brand),
    assets,
    libraryPreferences:
      libraryPreferences &&
      (libraryPreferences.favoriteTemplates.length > 0 || libraryPreferences.recentTemplates.length > 0)
        ? deepClone(libraryPreferences)
        : undefined,
  };
}
