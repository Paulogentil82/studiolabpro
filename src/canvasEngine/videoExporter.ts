import {
  CANVAS_H,
  CANVAS_W,
  computeStoryDurationSec,
  renderStoryCanvas,
  renderStoryTransitionFrame,
} from './renderer';
import { BrandKit, StoryDoc } from '../types/studio';

export interface VideoExportOptions {
  stories: StoryDoc[];
  brand: BrandKit;
  fps?: number;
  transitionSec?: number;
  onProgress?: (pct: number, label: string) => void;
  signal?: AbortSignal;
}

export interface VideoExportResult {
  blob: Blob;
  ext: 'mp4' | 'webm';
  mimeType: string;
}

function pickSupportedVideoFormat(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = [
    { mime: 'video/mp4;codecs=avc1.42E01E', ext: 'mp4' },
    { mime: 'video/mp4', ext: 'mp4' },
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm;codecs=vp8', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mime)) {
      return { mimeType: c.mime, ext: c.ext };
    }
  }
  return { mimeType: '', ext: 'webm' };
}

export async function exportStoriesToVideo({
  stories,
  brand,
  fps = 30,
  transitionSec = 0.55,
  onProgress,
  signal,
}: VideoExportOptions): Promise<VideoExportResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Este navegador não suporta gravação de vídeo client-side.');
  }
  if (!stories.length) {
    throw new Error('Nenhum Story disponível para exportar.');
  }

  const off = document.createElement('canvas');
  off.width = CANVAS_W;
  off.height = CANVAS_H;
  const ctx = off.getContext('2d');
  if (!ctx) {
    throw new Error('Falha ao inicializar contexto de vídeo 2D.');
  }

  // Build timeline segments for all stories + transitions
  interface TimelineSegment {
    kind: 'story' | 'transition';
    storyIdx: number;
    nextIdx?: number;
    startSec: number;
    durationSec: number;
  }

  const segments: TimelineSegment[] = [];
  let cursor = 0;

  stories.forEach((st, idx) => {
    const dur = computeStoryDurationSec(st);
    const hasNext = idx < stories.length - 1;
    const nextTransition = hasNext ? stories[idx + 1].transition || 'fade' : 'none';
    const transDur = hasNext && nextTransition !== 'none' ? Math.min(transitionSec, dur * 0.35) : 0;

    segments.push({
      kind: 'story',
      storyIdx: idx,
      startSec: cursor,
      durationSec: Math.max(0.5, dur - transDur),
    });
    cursor += Math.max(0.5, dur - transDur);

    if (transDur > 0 && hasNext) {
      segments.push({
        kind: 'transition',
        storyIdx: idx,
        nextIdx: idx + 1,
        startSec: cursor,
        durationSec: transDur,
      });
      cursor += transDur;
    }
  });

  const totalSec = Math.max(1, cursor);
  const { mimeType, ext } = pickSupportedVideoFormat();

  const stream = off.captureStream(fps);
  const recorder = new MediaRecorder(
    stream,
    mimeType ? { mimeType, videoBitsPerSecond: 7_500_000 } : undefined
  );
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    };
  });

  // Render first frame before starting recorder so frame 0 is clean
  renderStoryCanvas(ctx, stories[0], {
    isExport: true,
    brand,
    animTimeSec: 0,
  });

  recorder.start(250);
  onProgress?.(1, stories.length > 1 ? `Gravando Story 1/${stories.length}...` : 'Gravando Story HD...');

  const totalMs = Math.round(totalSec * 1000);
  let aborted = false;

  await new Promise<void>((resolve, reject) => {
    const startPerf = performance.now();

    const step = (now: number) => {
      if (signal?.aborted) {
        aborted = true;
        resolve();
        return;
      }

      const elapsedMs = now - startPerf;
      const t = Math.min(totalSec, elapsedMs / 1000);

      // Find active segment
      let seg = segments[segments.length - 1];
      for (const s of segments) {
        if (t >= s.startSec && t <= s.startSec + s.durationSec) {
          seg = s;
          break;
        }
      }

      const localT = Math.max(0, t - seg.startSec);

      try {
        if (seg.kind === 'story') {
          const st = stories[seg.storyIdx];
          renderStoryCanvas(ctx, st, {
            isExport: true,
            brand,
            animTimeSec: localT,
          });
          onProgress?.(
            Math.min(99, Math.round((t / totalSec) * 100)),
            stories.length > 1
              ? `Gravando ${st.name} (${seg.storyIdx + 1}/${stories.length})...`
              : `Gravando ${st.name}...`
          );
        } else if (seg.nextIdx !== undefined) {
          const fromStory = stories[seg.storyIdx];
          const toStory = stories[seg.nextIdx];
          const p = Math.max(0, Math.min(1, localT / Math.max(0.05, seg.durationSec)));
          const fromEndTime = computeStoryDurationSec(fromStory) - seg.durationSec + localT;
          renderStoryTransitionFrame(
            ctx,
            fromStory,
            toStory,
            toStory.transition || 'fade',
            p,
            brand,
            fromEndTime,
            localT
          );
          onProgress?.(
            Math.min(99, Math.round((t / totalSec) * 100)),
            `Transição ${seg.storyIdx + 1} → ${seg.nextIdx + 1}...`
          );
        }
      } catch (err) {
        reject(err);
        return;
      }

      if (elapsedMs < totalMs) {
        requestAnimationFrame(step);
      } else {
        resolve();
      }
    };

    requestAnimationFrame(step);
  });

  if (recorder.state !== 'inactive') {
    recorder.stop();
  }
  const blob = await donePromise;
  stream.getTracks().forEach((tr) => tr.stop());

  if (aborted) {
    throw new DOMException('Exportação cancelada', 'AbortError');
  }

  onProgress?.(100, 'Vídeo finalizado!');
  return { blob, ext, mimeType: mimeType || 'video/webm' };
}
