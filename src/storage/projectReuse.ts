import type { BrandKit, ProjectCaptionData, ProjectRecord, StickerTextLayer, StoryDoc } from '../types/studio';
import type { WorkspacePayload } from './indexedDB';

type StoryLayer = StoryDoc['layers'][number];

export type ReusePrepMode = 'keep' | 'clean-selected';

export type CleanableFieldKey = 'period' | 'ranking_entries' | 'observations';

export interface CleanableFieldSummary {
  key: CleanableFieldKey;
  label: string;
  description: string;
  matchedCount: number;
}

export interface CleanableFieldMatch {
  layerId: string;
  storyId: string;
  storyName: string;
  key: CleanableFieldKey;
  layerName: string;
  currentText: string;
  replacementText: string;
}

export interface ProjectReuseInspection {
  totalStories: number;
  cleanableFields: CleanableFieldSummary[];
  matchedItems: CleanableFieldMatch[];
  preservedTextCount: number;
  photoCount: number;
}

export interface ReuseProjectOptions {
  name: string;
  selectedStoryIds: string[];
  prepMode: ReusePrepMode;
  cleanFields: CleanableFieldKey[];
  /** When provided, only these specific original layer IDs are replaced (allows individual unchecking). */
  selectedCleanLayerIds?: string[];
  existingCopyId?: string;
  attemptToken?: string;
}

export interface PersistReuseProjectResult {
  ok: boolean;
  project?: ProjectRecord;
  updatedProjects?: ProjectRecord[];
  error?: string;
  stage?: 'flush-original' | 'save-copy' | 'save-workspace';
  copyPersisted?: boolean;
  rollbackFailed?: boolean;
  savedCopyId?: string;
  attemptToken?: string;
  invalidReuseTarget?: boolean;
}

export interface PersistReuseProjectDeps {
  flushPrevious: () => Promise<{
    ok: boolean;
    updatedProjects: ProjectRecord[];
    error?: string;
  }>;
  saveProjectCopy: (
    project: ProjectRecord,
    opts: { sourceProjectId: string; expectedAttemptToken: string; isRetry: boolean }
  ) => Promise<{
    ok: boolean;
    error?: string;
    collision?: boolean;
    invalidReuseTarget?: boolean;
    revision?: number;
    storage?: 'indexeddb' | 'localstorage';
  }>;
  saveWorkspace: (workspace: WorkspacePayload) => Promise<{ ok: boolean; error?: string }>;
  deleteProjectCopyIfUnchanged: (
    projectId: string,
    opts: {
      expectedAttemptToken: string;
      expectedRevision?: number;
      expectedStorage?: 'indexeddb' | 'localstorage';
    }
  ) => Promise<{ ok: boolean; error?: string; collision?: boolean } | void>;
  now?: () => number;
}

function cloneDeep<T>(val: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(val);
  }
  return JSON.parse(JSON.stringify(val)) as T;
}

function normalizeLayerName(name: string | undefined): string {
  return (name || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function classifySafeCleanableField(
  layer: StoryLayer
): { key: CleanableFieldKey; replacementText: string } | null {
  if (layer.type !== 'sticker') return null;
  const norm = normalizeLayerName(layer.name);
  if (!norm) return null;

  // 1. Período / datas / horários de agenda
  if (norm === 'horarios disponiveis' || norm === 'horario disponivel') {
    return { key: 'period', replacementText: 'Informe os horários disponíveis' };
  }
  if (
    norm === 'periodo' ||
    norm === 'periodo do ranking' ||
    norm === 'periodo da evolucao' ||
    norm === 'observacao do periodo' ||
    norm === 'semana' ||
    norm === 'data'
  ) {
    return { key: 'period', replacementText: 'Informe o período' };
  }

  // 2. Entradas de ranking (Nomes N e Valor N — preserva Posição N para manter estrutura)
  if (/^nomes?\s+\d+$/.test(norm)) {
    return { key: 'ranking_entries', replacementText: 'Informe o nome' };
  }
  if (/^valor(es)?\s+\d+$/.test(norm)) {
    return { key: 'ranking_entries', replacementText: 'Informe o valor' };
  }

  // 3. Observações / detalhes explícitos
  if (
    norm === 'observacoes' ||
    norm === 'observacao' ||
    norm === 'detalhes do treino' ||
    norm === 'texto da dica'
  ) {
    return { key: 'observations', replacementText: 'Informe a observação' };
  }

  return null;
}

export function inspectReusableProjectFields(
  stories: StoryDoc[],
  selectedStoryIds?: string[]
): ProjectReuseInspection {
  const filterSet =
    selectedStoryIds && selectedStoryIds.length > 0 ? new Set(selectedStoryIds) : null;
  const targetStories = filterSet ? stories.filter((s) => filterSet.has(s.id)) : stories;

  const counts: Record<CleanableFieldKey, number> = {
    period: 0,
    ranking_entries: 0,
    observations: 0,
  };
  const matchedItems: CleanableFieldMatch[] = [];
  let preservedTextCount = 0;
  let photoCount = 0;

  for (const story of targetStories) {
    for (const layer of story.layers || []) {
      if (layer.type === 'image' || layer.type === 'before-after' || layer.type === 'grid') {
        photoCount += 1;
        continue;
      }
      if (layer.type === 'sticker') {
        const match = classifySafeCleanableField(layer);
        if (match) {
          counts[match.key] += 1;
          matchedItems.push({
            layerId: layer.id,
            storyId: story.id,
            storyName: story.name,
            key: match.key,
            layerName: layer.name,
            currentText: (layer as StickerTextLayer).text || '',
            replacementText: match.replacementText,
          });
        } else {
          preservedTextCount += 1;
        }
      }
    }
  }

  const cleanableFields: CleanableFieldSummary[] = [
    {
      key: 'period',
      label: 'Período, semana ou horários',
      description: 'Camadas com nome de período/semana/horários (ex.: Período do Ranking, Horários Disponíveis).',
      matchedCount: counts.period,
    },
    {
      key: 'ranking_entries',
      label: 'Nomes e valores do ranking',
      description: 'Camadas nomeadas como Nomes N e Valor N (posições 1º, 2º, 3º são preservadas).',
      matchedCount: counts.ranking_entries,
    },
    {
      key: 'observations',
      label: 'Observações e detalhes',
      description: 'Camadas nomeadas como Observações, Detalhes do Treino ou Texto da Dica.',
      matchedCount: counts.observations,
    },
  ];

  return {
    totalStories: targetStories.length,
    cleanableFields,
    matchedItems,
    preservedTextCount,
    photoCount,
  };
}

export function buildReusedProjectRecord(
  source: ProjectRecord,
  options: ReuseProjectOptions,
  now: number = Date.now()
): ProjectRecord {
  const cloned = cloneDeep(source);
  const selectedSet = new Set(options.selectedStoryIds);
  const selectedStories =
    options.selectedStoryIds.length > 0
      ? cloned.stories.filter((s) => selectedSet.has(s.id))
      : cloned.stories;

  const baseStories = selectedStories.length > 0 ? selectedStories : cloned.stories;
  const cleanSet = new Set(options.prepMode === 'clean-selected' ? options.cleanFields : []);
  const hasExplicitLayerSelection =
    options.prepMode === 'clean-selected' && Array.isArray(options.selectedCleanLayerIds);
  const selectedLayerSet = new Set(options.selectedCleanLayerIds || []);

  const nextStories: StoryDoc[] = baseStories.map((story, sIdx) => {
    const newStoryId = `story_${now}_${sIdx}_${Math.random().toString(36).slice(2, 6)}`;
    const nextLayers: StoryLayer[] = (story.layers || []).map((layer, lIdx) => {
      const originalLayerId = layer.id;
      const clonedLayer = cloneDeep(layer);
      clonedLayer.id = `layer_${now}_${sIdx}_${lIdx}_${Math.random().toString(36).slice(2, 6)}`;

      if (clonedLayer.type === 'sticker' && options.prepMode === 'clean-selected') {
        const match = classifySafeCleanableField(clonedLayer);
        if (match && cleanSet.has(match.key)) {
          if (!hasExplicitLayerSelection || selectedLayerSet.has(originalLayerId)) {
            (clonedLayer as StickerTextLayer).text = match.replacementText;
          }
        }
      }

      return clonedLayer;
    });

    return {
      ...story,
      id: newStoryId,
      layers: nextLayers,
    };
  });

  const cleanName = options.name.trim() || `${source.name} (cópia)`;
  const projectId =
    options.existingCopyId || `proj_${now}_${Math.random().toString(36).slice(2, 6)}`;

  return {
    ...cloned,
    id: projectId,
    name: cleanName,
    stories: nextStories,
    currentStoryId: nextStories[0]?.id || cloned.currentStoryId,
    ...(options.attemptToken ? { reuseAttemptToken: options.attemptToken } : {}),
    createdAt: now,
    updatedAt: now,
  };
}

function generateReuseAttemptToken(now: number): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `reuse_${globalThis.crypto.randomUUID()}`;
  }
  return `reuse_${now}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function persistReusedProject(
  sourceProjectId: string,
  options: ReuseProjectOptions & {
    openAfterCreate?: boolean;
    defaultCaption: ProjectCaptionData;
    defaultBrand: BrandKit;
  },
  deps: PersistReuseProjectDeps
): Promise<PersistReuseProjectResult> {
  const isRetry = Boolean(options.existingCopyId);
  if (isRetry) {
    if (!options.attemptToken || !options.attemptToken.trim()) {
      return {
        ok: false,
        stage: 'save-copy',
        invalidReuseTarget: true,
        copyPersisted: false,
        error:
          'Não foi possível comprovar que o ID reutilizado pertence a esta operação (token da tentativa ausente). Todos os projetos existentes foram preservados.',
      };
    }
    if (options.existingCopyId === sourceProjectId) {
      return {
        ok: false,
        stage: 'save-copy',
        invalidReuseTarget: true,
        copyPersisted: false,
        error:
          'Operação bloqueada: o ID reutilizado coincide com o projeto de origem. Todos os projetos existentes foram preservados.',
      };
    }
  }

  // 1. Flush active project first so no pending edit is lost
  const flushRes = await deps.flushPrevious();
  if (!flushRes.ok) {
    return {
      ok: false,
      stage: 'flush-original',
      error: flushRes.error || 'Falha ao salvar alterações do projeto atual.',
      ...(isRetry
        ? {
            savedCopyId: options.existingCopyId,
            attemptToken: options.attemptToken,
            copyPersisted: true,
          }
        : {}),
    };
  }

  const source = flushRes.updatedProjects.find((p) => p.id === sourceProjectId);
  if (!source) {
    return {
      ok: false,
      stage: 'flush-original',
      error: 'Projeto de origem não encontrado.',
    };
  }

  const ts = deps.now ? deps.now() : Date.now();
  const attemptToken = (isRetry ? options.attemptToken! : generateReuseAttemptToken(ts)).trim();

  const copy = buildReusedProjectRecord(
    source,
    {
      ...options,
      existingCopyId: isRetry ? options.existingCopyId : undefined,
      attemptToken,
    },
    ts
  );

  // 2. Persist copy atomically in storage, verifying ownership inside the storage transaction
  const saveRes = await deps.saveProjectCopy(copy, {
    sourceProjectId,
    expectedAttemptToken: attemptToken,
    isRetry,
  });
  if (!saveRes.ok) {
    if (saveRes.invalidReuseTarget || saveRes.collision) {
      return {
        ok: false,
        stage: 'save-copy',
        invalidReuseTarget: true,
        copyPersisted: false,
        error:
          saveRes.error ||
          'Conflito no armazenamento ao validar a cópia. Todos os projetos existentes foram preservados.',
      };
    }
    return {
      ok: false,
      stage: 'save-copy',
      error: saveRes.error || 'Falha ao gravar a cópia no armazenamento local.',
      ...(isRetry
        ? {
            savedCopyId: options.existingCopyId,
            attemptToken,
            copyPersisted: true,
          }
        : {}),
    };
  }

  const buildNextList = (includeCopy: boolean): ProjectRecord[] => {
    const exists = flushRes.updatedProjects.some((p) => p.id === copy.id);
    if (!includeCopy) {
      return flushRes.updatedProjects.filter((p) => p.id !== copy.id);
    }
    return exists
      ? flushRes.updatedProjects.map((p) => (p.id === copy.id ? copy : p))
      : [copy, ...flushRes.updatedProjects];
  };

  if (options.openAfterCreate === false) {
    return {
      ok: true,
      project: copy,
      updatedProjects: buildNextList(true),
      copyPersisted: true,
      savedCopyId: copy.id,
      attemptToken,
    };
  }

  // 3. Persist workspace BEFORE activating copy in UI state
  const wsRes = await deps.saveWorkspace({
    key: 'main',
    activeProjectId: copy.id,
    canvasFormat: copy.canvasFormat || 'story-9-16',
    audio: copy.audio ? cloneDeep(copy.audio) : null,
    captionData: { ...options.defaultCaption, ...(copy.captionData || {}) },
    stories: cloneDeep(copy.stories),
    currentStoryId: copy.currentStoryId || copy.stories[0]?.id,
    brand: { ...options.defaultBrand, ...(copy.brand || {}) },
    updatedAt: ts,
  });

  if (!wsRes.ok) {
    let rollbackOk = true;
    let rollbackCollision = false;
    let rollbackError = '';
    try {
      const delRes = await deps.deleteProjectCopyIfUnchanged(copy.id, {
        expectedAttemptToken: attemptToken,
        expectedRevision: saveRes.revision,
        expectedStorage: saveRes.storage,
      });
      if (delRes && typeof delRes === 'object' && 'ok' in delRes && delRes.ok === false) {
        rollbackOk = false;
        rollbackCollision = Boolean(delRes.collision);
        rollbackError = delRes.error || 'Falha ao remover a cópia temporária.';
      }
    } catch (err) {
      rollbackOk = false;
      rollbackError = err instanceof Error ? err.message : 'Erro ao remover a cópia temporária.';
    }

    const wsDetail =
      wsRes.error || 'Falha ao atualizar a área de trabalho para abrir a cópia.';
    if (!rollbackOk) {
      if (rollbackCollision) {
        return {
          ok: false,
          stage: 'save-workspace',
          copyPersisted: true,
          rollbackFailed: true,
          invalidReuseTarget: true,
          error: `${wsDetail} Além disso, a reversão foi bloqueada porque a cópia foi alterada em outra aba (${rollbackError}). A alteração concorrente foi preservada e o projeto anterior continua ativo.`,
        };
      }
      return {
        ok: false,
        stage: 'save-workspace',
        copyPersisted: true,
        rollbackFailed: true,
        savedCopyId: copy.id,
        attemptToken,
        updatedProjects: buildNextList(true),
        error: `${wsDetail} A reversão não pôde ser comprovada com segurança (${rollbackError}); a cópia "${copy.name}" foi preservada na biblioteca e o projeto anterior continua ativo.`,
      };
    }

    return {
      ok: false,
      stage: 'save-workspace',
      copyPersisted: false,
      rollbackFailed: false,
      updatedProjects: buildNextList(false),
      error: `${wsDetail} A cópia temporária foi revertida com segurança e o projeto anterior continua ativo.`,
    };
  }

  return {
    ok: true,
    project: copy,
    updatedProjects: buildNextList(true),
    copyPersisted: true,
    savedCopyId: copy.id,
    attemptToken,
  };
}
