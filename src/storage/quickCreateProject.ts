import {
  BrandKit,
  CanvasFormatId,
  ProjectCaptionData,
  ProjectRecord,
  StoryDoc,
} from '../types/studio';
import { WorkspacePayload } from './indexedDB';

export interface PersistQuickProjectResult {
  ok: boolean;
  error?: string;
  orphanProjectId?: string;
  rollbackFailed?: boolean;
  newProject?: ProjectRecord;
  updatedProjects?: ProjectRecord[];
}

export interface PersistQuickProjectDeps {
  flushPrevious: () => Promise<{
    ok: boolean;
    updatedProjects: ProjectRecord[];
    error?: string;
  }>;
  saveProject: (project: ProjectRecord) => Promise<{ ok: boolean; error?: string }>;
  saveWorkspace: (workspace: WorkspacePayload) => Promise<{ ok: boolean; error?: string }>;
  deleteProject: (projectId: string) => Promise<{ ok: boolean; error?: string } | void>;
  now?: () => number;
}

export async function persistNewQuickProject(
  input: {
    stories: StoryDoc[];
    format: CanvasFormatId;
    formatShortLabel: string;
    brand: BrandKit;
    defaultCaption: ProjectCaptionData;
    reuseProjectId?: string;
  },
  deps: PersistQuickProjectDeps
): Promise<PersistQuickProjectResult> {
  if (!input.stories.length) {
    return { ok: false, error: 'Nenhuma página gerada para criar o projeto.' };
  }

  // 1. Flush & preserve previous active project before switching
  const flushRes = await deps.flushPrevious();
  if (!flushRes.ok) {
    return {
      ok: false,
      error: flushRes.error || 'Falha ao salvar o projeto anterior.',
      ...(input.reuseProjectId ? { orphanProjectId: input.reuseProjectId } : {}),
    };
  }

  const ts = deps.now ? deps.now() : Date.now();
  const firstTitle = input.stories[0]?.name?.trim() || 'Criação Rápida';
  const name = `${firstTitle} (${input.formatShortLabel})`;
  const projectId =
    input.reuseProjectId || `proj_${ts}_${Math.random().toString(36).slice(2, 5)}`;

  const newProj: ProjectRecord = {
    id: projectId,
    name,
    canvasFormat: input.format,
    audio: null,
    captionData: structuredClone(input.defaultCaption),
    stories: structuredClone(input.stories),
    currentStoryId: input.stories[0].id,
    brand: structuredClone(input.brand),
    createdAt: ts,
    updatedAt: ts,
  };

  // 2. Persist new project record (overwrites same ID on retry so it never duplicates)
  const saveRes = await deps.saveProject(newProj);
  if (!saveRes.ok) {
    return {
      ok: false,
      error: saveRes.error || 'Falha ao gravar o novo projeto no armazenamento local.',
      ...(input.reuseProjectId ? { orphanProjectId: input.reuseProjectId } : {}),
    };
  }

  // 3. Persist workspace pointing to new project; attempt rollback if workspace save fails
  const wsRes = await deps.saveWorkspace({
    key: 'main',
    activeProjectId: newProj.id,
    canvasFormat: newProj.canvasFormat,
    audio: null,
    captionData: structuredClone(input.defaultCaption),
    stories: structuredClone(newProj.stories),
    currentStoryId: newProj.currentStoryId,
    brand: structuredClone(newProj.brand),
    updatedAt: ts,
  });

  if (!wsRes.ok) {
    let rollbackOk = true;
    let rollbackError = '';
    try {
      const delRes = await deps.deleteProject(newProj.id);
      if (delRes && typeof delRes === 'object' && 'ok' in delRes && delRes.ok === false) {
        rollbackOk = false;
        rollbackError = delRes.error || 'Falha ao remover rascunho do projeto.';
      }
    } catch (err) {
      rollbackOk = false;
      rollbackError = err instanceof Error ? err.message : 'Erro ao remover rascunho do projeto.';
    }

    const wsDetail = wsRes.error || 'Falha ao atualizar a área de trabalho com o novo projeto.';
    if (!rollbackOk) {
      return {
        ok: false,
        rollbackFailed: true,
        orphanProjectId: newProj.id,
        error: `${wsDetail} Além disso, a reversão falhou (${rollbackError}). Pode ter restado um projeto salvo fora da área de trabalho; ao tentar novamente, ele será reaproveitado sem duplicar.`,
      };
    }

    return {
      ok: false,
      rollbackFailed: false,
      error: wsDetail,
    };
  }

  const dedupedPrevious = flushRes.updatedProjects.filter((p) => p.id !== newProj.id);
  return {
    ok: true,
    newProject: newProj,
    updatedProjects: [newProj, ...dedupedPrevious],
  };
}
