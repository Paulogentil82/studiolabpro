import { CanvasFormatId } from '../types/studio';

export interface AiGeneratedSlide {
  name: string;
  badge: string;
  headline: string;
  body: string;
  cta?: string;
}

export interface AiCarouselResponse {
  projectTitle: string;
  bg1: string;
  bg2: string;
  accentColor: string;
  textColor: string;
  slides: AiGeneratedSlide[];
  caption: string;
  hashtags: string;
}

export interface AiCaptionResponse {
  caption: string;
  hashtags: string;
}

export interface AiArtworkResponse {
  title: string;
  svg: string;
  width: number;
  height: number;
}

async function postJson<T>(url: string, body: Record<string, unknown>): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data?.error === 'string' ? data.error : `Erro HTTP ${res.status}`);
  }
  return data as T;
}

export async function generateAiCarousel(params: {
  topic: string;
  tone: string;
  slideCount: number;
  format: CanvasFormatId;
  brandHandle: string;
}): Promise<AiCarouselResponse> {
  return postJson<AiCarouselResponse>('/api/ai/carousel', params);
}

export async function generateAiCaption(params: {
  topic?: string;
  slideTexts?: string[];
  tone?: string;
}): Promise<AiCaptionResponse> {
  return postJson<AiCaptionResponse>('/api/ai/caption', params);
}

export async function generateAiArtwork(params: {
  prompt: string;
  style: string;
  width: number;
  height: number;
  palette?: string[];
}): Promise<AiArtworkResponse> {
  return postJson<AiArtworkResponse>('/api/ai/artwork', params);
}

export async function rasterizeSvgToPngDataUrl(
  svgMarkup: string,
  width: number,
  height: number
): Promise<string> {
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Falha ao renderizar ilustração vetorial.'));
      el.src = blobUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexto 2D indisponível.');
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}
