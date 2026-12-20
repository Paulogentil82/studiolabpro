import { assetStore } from '../storage/indexedDB';
import { ProjectAudioConfig } from '../types/studio';

const decodedBufferCache = new Map<string, AudioBuffer>();

let sharedAudioCtx: AudioContext | null = null;
function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

async function dataUrlToArrayBuffer(dataUrl: string): Promise<ArrayBuffer> {
  const res = await fetch(dataUrl);
  return res.arrayBuffer();
}

export async function decodeProjectAudio(assetId: string): Promise<AudioBuffer | null> {
  if (!assetId) return null;
  const cached = decodedBufferCache.get(assetId);
  if (cached) return cached;

  const dataUrl = assetStore.getDataUrl(assetId);
  if (!dataUrl) return null;

  const ctx = getAudioContext();
  if (!ctx) return null;

  try {
    const arr = await dataUrlToArrayBuffer(dataUrl);
    const decoded = await ctx.decodeAudioData(arr.slice(0));
    decodedBufferCache.set(assetId, decoded);
    return decoded;
  } catch {
    return null;
  }
}

export async function probeAudioFileDuration(file: File): Promise<number> {
  const ctx = getAudioContext();
  if (!ctx) return 30;
  try {
    const arr = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arr.slice(0));
    return Math.max(1, Number(decoded.duration.toFixed(2)));
  } catch {
    return 30;
  }
}

// ==================== LIVE PREVIEW AUDIO PLAYBACK ====================
let activePreviewSource: AudioBufferSourceNode | null = null;
let activePreviewGain: GainNode | null = null;

export function stopAudioPreview(): void {
  if (activePreviewSource) {
    try {
      activePreviewSource.stop();
      activePreviewSource.disconnect();
    } catch {
      // ignore already stopped
    }
    activePreviewSource = null;
  }
  if (activePreviewGain) {
    try {
      activePreviewGain.disconnect();
    } catch {
      // ignore
    }
    activePreviewGain = null;
  }
}

export async function startAudioPreview(
  audio: ProjectAudioConfig | null | undefined,
  timelineOffsetSec = 0,
  maxPlaySec?: number
): Promise<boolean> {
  stopAudioPreview();
  if (!audio || !audio.enabled || !audio.assetId) return false;

  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }

  const buffer = await decodeProjectAudio(audio.assetId);
  if (!buffer) return false;

  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const gain = ctx.createGain();
  const baseVol = Math.max(0, Math.min(1, (audio.volume ?? 80) / 100));
  const now = ctx.currentTime;
  gain.gain.setValueAtTime(baseVol, now);

  if (maxPlaySec && maxPlaySec > 0.3 && (audio.fadeOutSec ?? 0) > 0.05) {
    const fadeDur = Math.min(audio.fadeOutSec, maxPlaySec * 0.5);
    const fadeStart = now + Math.max(0, maxPlaySec - fadeDur);
    gain.gain.setValueAtTime(baseVol, fadeStart);
    gain.gain.linearRampToValueAtTime(0.001, now + maxPlaySec);
  }

  source.connect(gain);
  gain.connect(ctx.destination);

  const safeStart = Math.max(0, (audio.startSec || 0) + timelineOffsetSec) % Math.max(0.1, buffer.duration);
  source.start(now, safeStart, maxPlaySec);

  activePreviewSource = source;
  activePreviewGain = gain;
  return true;
}

// ==================== VIDEO EXPORT AUDIO MUXER ====================
export interface MuxedAudioHandle {
  tracks: MediaStreamTrack[];
  start: () => void;
  cleanup: () => void;
}

export async function prepareMuxedAudioForExport(
  audio: ProjectAudioConfig | null | undefined,
  totalVideoSec: number
): Promise<MuxedAudioHandle | null> {
  if (!audio || !audio.enabled || !audio.assetId) return null;

  const buffer = await decodeProjectAudio(audio.assetId);
  if (!buffer) return null;

  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;

  const exportCtx = new Ctor();
  if (exportCtx.state === 'suspended') {
    try {
      await exportCtx.resume();
    } catch {
      // ignore
    }
  }

  const dest = exportCtx.createMediaStreamDestination();
  const source = exportCtx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;

  const gain = exportCtx.createGain();
  const baseVol = Math.max(0, Math.min(1, (audio.volume ?? 80) / 100));
  source.connect(gain);
  gain.connect(dest);

  const safeStart = Math.max(0, audio.startSec || 0) % Math.max(0.1, buffer.duration);

  return {
    tracks: dest.stream.getAudioTracks(),
    start: () => {
      const now = exportCtx.currentTime;
      gain.gain.setValueAtTime(baseVol, now);
      if ((audio.fadeOutSec ?? 0) > 0.05 && totalVideoSec > 0.4) {
        const fadeDur = Math.min(audio.fadeOutSec, totalVideoSec * 0.45);
        const fadeStart = now + Math.max(0, totalVideoSec - fadeDur);
        gain.gain.setValueAtTime(baseVol, fadeStart);
        gain.gain.linearRampToValueAtTime(0.001, now + totalVideoSec);
      }
      source.start(now, safeStart, totalVideoSec + 0.15);
    },
    cleanup: () => {
      try {
        source.stop();
      } catch {
        // ignore
      }
      try {
        dest.stream.getTracks().forEach((t) => t.stop());
      } catch {
        // ignore
      }
      exportCtx.close().catch(() => {});
    },
  };
}
