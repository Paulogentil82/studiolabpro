import type { ProjectRecord, StickerTextLayer, StoryDoc } from '../types/studio';

type StoryLayer = StoryDoc['layers'][number];

export type ReusePrepMode = 'keep' | 'clean-selected';

export type CleanableFieldKey = 'period' | 'ranking_entries' | 'observations';

export interface CleanableFieldSummary {
  key: CleanableFieldKey;
  label: string;
  description: string;
  matchedCount: number;
}

export interface ProjectReuseInspection {
  totalStories: number;
  cleanableFields: CleanableFieldSummary[];
  preservedTextCount: number;
  photoCount: number;
}

export interface ReuseProjectOptions {
  name: string;
  selectedStoryIds: string[];
  prepMode: ReusePrepMode;
  cleanFields: CleanableFieldKey[];
  existingCopyId?: string;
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
      description: 'Substitui campos identificados (ex.: Período do Ranking, Período da Evolução, Horários Disponíveis) por indicação editável.',
      matchedCount: counts.period,
    },
    {
      key: 'ranking_entries',
      label: 'Nomes e valores do ranking',
      description: 'Substitui Nomes e Valores (ex.: Nomes 1, Valor 1) por texto editável, mantendo as posições (1º, 2º, 3º) intactas.',
      matchedCount: counts.ranking_entries,
    },
    {
      key: 'observations',
      label: 'Observações e detalhes',
      description: 'Substitui camadas identificadas como Observações, Detalhes do Treino ou Texto da Dica por indicação editável.',
      matchedCount: counts.observations,
    },
  ];

  return {
    totalStories: targetStories.length,
    cleanableFields,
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

  const nextStories: StoryDoc[] = baseStories.map((story, sIdx) => {
    const newStoryId = `story_${now}_${sIdx}_${Math.random().toString(36).slice(2, 6)}`;
    const nextLayers: StoryLayer[] = (story.layers || []).map((layer, lIdx) => {
      const clonedLayer = cloneDeep(layer);
      clonedLayer.id = `layer_${now}_${sIdx}_${lIdx}_${Math.random().toString(36).slice(2, 6)}`;

      if (cleanSet.size > 0 && clonedLayer.type === 'sticker') {
        const match = classifySafeCleanableField(clonedLayer);
        if (match && cleanSet.has(match.key)) {
          (clonedLayer as StickerTextLayer).text = match.replacementText;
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
    createdAt: now,
    updatedAt: now,
  };
}
