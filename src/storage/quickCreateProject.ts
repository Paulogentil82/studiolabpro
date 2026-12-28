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
    };
  }

  const ts = deps.now ? deps.now() : Date.now();
  const firstTitle = input.stories[0]?.name?.trim() || 'Criação Rápida';
  const name = `${firstTitle} (${input.formatShortLabel})`;

  const newProj: ProjectRecord = {
    id: `proj_${ts}_${Math.random().toString(36).slice(2, 5)}`,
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

  // 2. Persist new project record
  const saveRes = await deps.saveProject(newProj);
  if (!saveRes.ok) {
    return {
      ok: false,
      error: saveRes.error || 'Falha ao gravar o novo projeto no armazenamento local.',
    };
  }

  // 3. Persist workspace pointing to new project; roll back orphan project if workspace save fails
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
    try {
      await deps.deleteProject(newProj.id);
    } catch {
      // Best-effort rollback of orphan project
    }
    return {
      ok: false,
      error: wsRes.error || 'Falha ao atualizar a área de trabalho com o novo projeto.',
    };
  }

  return {
    ok: true,
    newProject: newProj,
    updatedProjects: [newProj, ...flushRes.updatedProjects],
  };
}
