import { prepareMuxedAudioForExport } from './audioEngine';
import {
  computeStoryDurationSec,
  renderStoryCanvas,
  renderStoryTransitionFrame,
} from './renderer';
import {
  BrandKit,
  CanvasFormatId,
  getCanvasFormatSpec,
  ProjectAudioConfig,
  StoryDoc,
} from '../types/studio';

export interface VideoExportOptions {
  stories: StoryDoc[];
  brand: BrandKit;
  canvasFormat?: CanvasFormatId;
  audio?: ProjectAudioConfig | null;
  fps?: number;
  transitionSec?: number;
  onProgress?: (pct: number, label: string) => void;
  signal?: AbortSignal;
}

export interface VideoExportResult {
  blob: Blob;
  ext: 'mp4' | 'webm';
  mimeType: string;
  hasAudio: boolean;
}

function pickSupportedVideoFormat(withAudio: boolean): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mime: string; ext: 'mp4' | 'webm' }> = withAudio
    ? [
        { mime: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
        { mime: 'video/mp4', ext: 'mp4' },
        { mime: 'video/webm;codecs=vp9,opus', ext: 'webm' },
        { mime: 'video/webm;codecs=vp8,opus', ext: 'webm' },
        { mime: 'video/webm', ext: 'webm' },
      ]
    : [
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
  canvasFormat = 'story-9-16',
  audio,
  fps = 30,
  transitionSec = 0.55,
  onProgress,
  signal,
}: VideoExportOptions): Promise<VideoExportResult> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Este navegador não suporta gravação de vídeo client-side.');
  }
  if (!stories.length) {
    throw new Error('Nenhum slide disponível para exportar.');
  }

  const spec = getCanvasFormatSpec(canvasFormat);
  const off = document.createElement('canvas');
  off.width = spec.width;
  off.height = spec.height;
  const ctx = off.getContext('2d');
  if (!ctx) {
    throw new Error('Falha ao inicializar contexto de vídeo 2D.');
  }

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

  // Prepare optional muxed soundtrack with trim & fade-out
  const muxedAudio = await prepareMuxedAudioForExport(audio, totalSec);
  const hasAudio = Boolean(muxedAudio && muxedAudio.tracks.length > 0);
  const { mimeType, ext } = pickSupportedVideoFormat(hasAudio);

  const canvasStream = off.captureStream(fps);
  const combinedTracks: MediaStreamTrack[] = [
    ...canvasStream.getVideoTracks(),
    ...(muxedAudio ? muxedAudio.tracks : []),
  ];
  const combinedStream = new MediaStream(combinedTracks);

  const recorder = new MediaRecorder(
    combinedStream,
    mimeType
      ? {
          mimeType,
          videoBitsPerSecond: 7_500_000,
          ...(hasAudio ? { audioBitsPerSecond: 192_000 } : {}),
        }
      : undefined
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

  renderStoryCanvas(ctx, stories[0], {
    isExport: true,
    brand,
    animTimeSec: 0,
    canvasFormat,
  });

  recorder.start(250);
  muxedAudio?.start();
  onProgress?.(
    1,
    stories.length > 1
      ? `Gravando ${spec.shortLabel} (1/${stories.length})${hasAudio ? ' + Áudio' : ''}...`
      : `Gravando ${spec.shortLabel}${hasAudio ? ' + Áudio' : ''}...`
  );

  const totalMs = Math.round(totalSec * 1000);
  let aborted = false;

  try {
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
              canvasFormat,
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
              localT,
              canvasFormat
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
  } finally {
    if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    muxedAudio?.cleanup();
  }

  const blob = await donePromise;
  canvasStream.getTracks().forEach((tr) => tr.stop());

  if (aborted) {
    throw new DOMException('Exportação cancelada', 'AbortError');
  }

  onProgress?.(100, 'Vídeo finalizado!');
  return { blob, ext, mimeType: mimeType || 'video/webm', hasAudio };
}
