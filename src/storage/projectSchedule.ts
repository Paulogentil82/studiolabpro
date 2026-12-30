import {
  BrandKit,
  CanvasFormatId,
  EditorialStatus,
  ProjectAudioConfig,
  ProjectCaptionData,
  ProjectRecord,
  StoryDoc,
} from '../types/studio';
import { StorageWriteResult } from './indexedDB';

export interface SchedulePatch {
  editorialStatus?: EditorialStatus;
  scheduledDate?: string;
  scheduledTime?: string;
}

export interface ActiveEditorLiveOverlay {
  activeProjectId: string;
  stories: StoryDoc[];
  currentStoryId: string;
  brand: BrandKit;
  canvasFormat: CanvasFormatId;
  projectAudio: ProjectAudioConfig | null;
  captionData: ProjectCaptionData;
}

export interface ScheduleUpdateResult {
  ok: boolean;
  error?: string;
  project?: ProjectRecord;
}

function cloneSafe<T>(val: T): T {
  if (typeof structuredClone === 'function') {
    return structuredClone(val);
  }
  return JSON.parse(JSON.stringify(val)) as T;
}

/**
 * Per-project serialized write queue.
 * Ensures overlapping schedule updates and debounced auto-saves for the same project
 * never read stale ProjectRecord snapshots or overwrite each other out of order.
 */
export class ProjectSaveQueue {
  private tails = new Map<string, Promise<unknown>>();

  enqueue<T>(projectId: string, task: () => Promise<T>): Promise<T> {
    const prev = this.tails.get(projectId) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(task);
    const tracked = next.catch(() => undefined);
    this.tails.set(projectId, tracked);
    tracked.finally(() => {
      if (this.tails.get(projectId) === tracked) {
        this.tails.delete(projectId);
      }
    });
    return next;
  }
}

export function mergeLiveEditorIntoProject(
  base: ProjectRecord,
  overlay?: ActiveEditorLiveOverlay | null
): ProjectRecord {
  if (!overlay || overlay.activeProjectId !== base.id) {
    return cloneSafe(base);
  }
  return {
    ...cloneSafe(base),
    canvasFormat: overlay.canvasFormat,
    audio: overlay.projectAudio ? cloneSafe(overlay.projectAudio) : null,
    captionData: cloneSafe(overlay.captionData),
    stories: cloneSafe(overlay.stories),
    currentStoryId: overlay.currentStoryId,
    brand: cloneSafe(overlay.brand),
  };
}

export async function runSerializedScheduleUpdate(
  queue: ProjectSaveQueue,
  projectId: string,
  patch: SchedulePatch,
  deps: {
    getProject: (id: string) => ProjectRecord | undefined;
    getLiveOverlay?: () => ActiveEditorLiveOverlay | null;
    saveProject: (project: ProjectRecord) => Promise<StorageWriteResult>;
    onCommitted: (updated: ProjectRecord) => void;
    now?: () => number;
  }
): Promise<ScheduleUpdateResult> {
  return queue.enqueue(projectId, async () => {
    const target = deps.getProject(projectId);
    if (!target) {
      return { ok: false, error: 'Projeto não encontrado para atualizar planejamento.' };
    }

    const mergedBase = mergeLiveEditorIntoProject(target, deps.getLiveOverlay?.());
    const updated: ProjectRecord = {
      ...mergedBase,
      editorialStatus:
        patch.editorialStatus !== undefined
          ? patch.editorialStatus
          : mergedBase.editorialStatus || 'rascunho',
      scheduledDate:
        patch.scheduledDate !== undefined ? patch.scheduledDate : mergedBase.scheduledDate,
      scheduledTime:
        patch.scheduledTime !== undefined ? patch.scheduledTime : mergedBase.scheduledTime,
      updatedAt: (deps.now ?? Date.now)(),
    };

    const res = await deps.saveProject(updated);
    if (!res.ok) {
      return {
        ok: false,
        error: res.error || 'Falha ao salvar planejamento no armazenamento local.',
      };
    }

    deps.onCommitted(updated);
    return { ok: true, project: updated };
  });
}
