import JSZip from 'jszip';
import { EditorialStatus, ProjectCaptionData, StoryDoc } from '../types/studio';

export type OrganizedExportSelectionMode = 'current' | 'selected' | 'all';

const STATUS_LABEL_MAP: Record<EditorialStatus, string> = {
  rascunho: 'Rascunho',
  ideia: 'Ideia',
  producao: 'Em produção',
  revisao: 'Em revisão',
  pronto: 'Pronto',
  agendado: 'Planejado',
  publicado: 'Publicado',
};

export interface PublicationNotesInput {
  projectName: string;
  canvasFormatLabel: string;
  stories: StoryDoc[];
  captionData?: ProjectCaptionData;
  editorialStatus?: EditorialStatus;
  scheduledDate?: string;
  scheduledTime?: string;
  includePersonalNotes?: boolean;
}

export function buildPublicationNotesText(input: PublicationNotesInput): string | null {
  const cap = input.captionData;
  const igCaption = cap?.caption ?? '';
  const whatsappMsg = cap?.whatsappMessage ?? '';
  const hashtags = cap?.hashtags ?? '';
  const refLink = cap?.referenceLink ?? '';
  const personalNotes = cap?.personalNotes ?? '';

  const hasIg = igCaption.trim().length > 0;
  const hasWa = whatsappMsg.trim().length > 0;
  const hasTags = hashtags.trim().length > 0;
  const hasLink = refLink.trim().length > 0;
  const hasNotes = Boolean(input.includePersonalNotes && personalNotes.trim().length > 0);
  const hasDate = Boolean(input.scheduledDate && input.scheduledDate.trim().length > 0);
  const hasTime = Boolean(input.scheduledTime && input.scheduledTime.trim().length > 0);
  const hasStatus = Boolean(input.editorialStatus);

  if (!hasIg && !hasWa && !hasTags && !hasLink && !hasNotes && !hasDate && !hasTime && !hasStatus) {
    return null;
  }

  const lines: string[] = [];
  lines.push(`PROJETO: ${input.projectName}`);
  lines.push(`FORMATO: ${input.canvasFormatLabel}`);
  if (input.stories.length > 0) {
    lines.push('PÁGINAS EXPORTADAS (NA ORDEM):');
    input.stories.forEach((st, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      lines.push(`  ${num}. ${st.name}`);
    });
  }

  if (hasStatus || hasDate || hasTime) {
    lines.push('');
    lines.push('--- PLANEJAMENTO MANUAL ---');
    if (input.editorialStatus) {
      lines.push(`Estado: ${STATUS_LABEL_MAP[input.editorialStatus] || input.editorialStatus}`);
    }
    if (hasDate) {
      lines.push(`Data prevista: ${input.scheduledDate!.trim()}`);
    }
    if (hasTime) {
      lines.push(`Horário previsto: ${input.scheduledTime!.trim()}`);
    }
  }

  if (hasIg) {
    lines.push('');
    lines.push('--- LEGENDA DO INSTAGRAM ---');
    lines.push(igCaption);
  }

  if (hasWa) {
    lines.push('');
    lines.push('--- MENSAGEM DA COMUNIDADE DO WHATSAPP ---');
    lines.push(whatsappMsg);
  }

  if (hasTags) {
    lines.push('');
    lines.push('--- HASHTAGS ---');
    lines.push(hashtags);
  }

  if (hasLink) {
    lines.push('');
    lines.push('--- LINK DA MATÉRIA / REFERÊNCIA ---');
    lines.push(refLink.trim());
  }

  if (hasNotes) {
    lines.push('');
    lines.push('--- OBSERVAÇÕES PESSOAIS ---');
    lines.push(personalNotes);
  }

  return `${lines.join('\n')}\n`;
}

export function sanitizeExportFilename(raw: string, fallback = 'arte-ph'): string {
  const normalized = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return normalized || fallback;
}

export function buildOrganizedExportFileName(
  indexZeroBased: number,
  projectName: string,
  totalCount: number,
  options?: { alwaysPrefixNumber?: boolean }
): string {
  const slug = sanitizeExportFilename(projectName, 'projeto-ph');
  if (totalCount > 1 || options?.alwaysPrefixNumber) {
    const prefix = String(Math.max(1, indexZeroBased + 1)).padStart(2, '0');
    return `${prefix}_${slug}.png`;
  }
  return `${slug}.png`;
}

export function resolveSelectedStoriesForExport(
  stories: StoryDoc[],
  mode: OrganizedExportSelectionMode,
  currentStoryId: string,
  selectedStoryIds: string[]
): StoryDoc[] {
  if (!stories.length) return [];
  if (mode === 'all') return [...stories];
  if (mode === 'current') {
    const cur = stories.find((s) => s.id === currentStoryId);
    return cur ? [cur] : [stories[0]];
  }
  const selectedSet = new Set(selectedStoryIds);
  // Preserve exact project/carousel order
  return stories.filter((s) => selectedSet.has(s.id));
}

export async function buildOrganizedZipBlob(
  entries: Array<{ fileName: string; blob: Blob | string }>
): Promise<{ ok: boolean; blob?: Blob; error?: string }> {
  if (!entries.length) {
    return { ok: false, error: 'Nenhuma página selecionada para gerar o ZIP.' };
  }
  try {
    const zip = new JSZip();
    for (const entry of entries) {
      zip.file(entry.fileName, entry.blob);
    }
    const blob = await zip.generateAsync({ type: 'blob' });
    if (!blob || blob.size === 0) {
      return { ok: false, error: 'O arquivo ZIP gerado ficou vazio.' };
    }
    return { ok: true, blob };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Falha ao compactar as imagens em ZIP.',
    };
  }
}

export type NativeShareOutcome =
  | { status: 'shared' }
  | { status: 'cancelled' }
  | { status: 'unsupported' }
  | { status: 'error'; error: string };

export async function shareImageFileSafely(
  file: File,
  title: string
): Promise<NativeShareOutcome> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function'
  ) {
    return { status: 'unsupported' };
  }
  try {
    if (!navigator.canShare({ files: [file] })) {
      return { status: 'unsupported' };
    }
    await navigator.share({ files: [file], title });
    return { status: 'shared' };
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    return {
      status: 'error',
      error: err instanceof Error ? err.message : 'Não foi possível compartilhar a imagem.',
    };
  }
}
