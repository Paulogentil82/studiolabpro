import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error('GEMINI_API_KEY não configurada no servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function sanitizeSvg(rawSvg: string, width: number, height: number): string {
  const match = rawSvg.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) {
    throw new Error('A IA não retornou uma ilustração SVG válida.');
  }
  let svg = match[0];
  // Remove dangerous elements & event handlers strictly
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/<image[^>]*>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:href|xlink:href)\s*=\s*(?:"(?:javascript:|https?:|data:)[^"]*"|'(?:javascript:|https?:|data:)[^']*')/gi, '');

  // Ensure xmlns and crisp viewBox on root <svg>
  if (!/xmlns\s*=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  if (!/viewBox\s*=/i.test(svg)) {
    svg = svg.replace(/<svg/i, `<svg viewBox="0 0 ${width} ${height}"`);
  }
  return svg;
}

function formatAiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY')) {
    return {
      status: 503,
      message: 'Chave GEMINI_API_KEY não encontrada no servidor. Configure em Settings > Secrets.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'Limite temporário de requisições da IA atingido. Tente novamente em alguns instantes.',
    };
  }
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Chave de API inválida ou sem permissão. Verifique em Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: `Erro ao gerar conteúdo com IA: ${msg.slice(0, 180)}`,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiReady: Boolean(process.env.GEMINI_API_KEY?.trim()) });
  });

  // 1. Generate complete Carousel / Stories Sequence + Caption & Hashtags
  app.post('/api/ai/carousel', async (req, res) => {
    try {
      const topic = String(req.body?.topic || '').trim().slice(0, 320);
      const tone = String(req.body?.tone || 'editorial moderno').trim().slice(0, 80);
      const slideCount = Math.max(3, Math.min(7, Number(req.body?.slideCount) || 5));
      const format = String(req.body?.format || 'carousel-4-5');
      const brandHandle = String(req.body?.brandHandle || '@seu.usuario').slice(0, 40);

      if (!topic) {
        return res.status(400).json({ error: 'Informe um tema para gerar a sequência.' });
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction:
          'Você é um diretor de arte e estrategista de conteúdo especialista em Instagram no Brasil (pt-BR). ' +
          'Crie sequências de alta retenção com títulos curtos e impactantes, subtítulos diretos e paletas harmoniosas de alto contraste. ' +
          'Responda estritamente no formato JSON pedido, sempre em Português do Brasil.',
        input:
          `Crie uma sequência de ${slideCount} slides para formato "${format}" sobre o tema: "${topic}". ` +
          `Tom de voz: ${tone}. Perfil: ${brandHandle}. ` +
          'Slide 1 deve ser uma capa magnética com gancho forte. Slides intermediários entregam valor objetivo (1 ideia por slide). ' +
          'O último slide deve trazer um CTA claro (salvar, compartilhar ou comentar). ' +
          'Escolha uma paleta harmônica (bg1, bg2 escuros ou claros consistentes, textColor com alto contraste WCAG e accentColor vibrante) e escreva também uma legenda pronta + hashtags.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              projectTitle: { type: 'string' },
              bg1: { type: 'string', description: 'Hex color e.g. #0F172A' },
              bg2: { type: 'string', description: 'Hex color e.g. #1E1B4B' },
              accentColor: { type: 'string', description: 'Hex accent color e.g. #F59E0B' },
              textColor: { type: 'string', description: 'High-contrast text hex e.g. #FFFFFF' },
              slides: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    badge: { type: 'string', description: 'Short uppercase kicker max 22 chars' },
                    headline: { type: 'string', description: 'Bold concise headline max 52 chars' },
                    body: { type: 'string', description: 'Short punchy body max 130 chars' },
                    cta: { type: 'string', description: 'Optional footer/CTA hint max 38 chars' },
                  },
                  required: ['name', 'badge', 'headline', 'body'],
                },
              },
              caption: { type: 'string', description: 'Ready-to-post Instagram caption in pt-BR with line breaks' },
              hashtags: { type: 'string', description: 'Space-separated relevant hashtags' },
            },
            required: ['projectTitle', 'bg1', 'bg2', 'accentColor', 'textColor', 'slides', 'caption', 'hashtags'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: 'A IA retornou uma resposta vazia. Tente novamente.' });
      }
      const parsed = JSON.parse(raw);
      return res.json(parsed);
    } catch (err) {
      const { status, message } = formatAiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // 2. Generate Instagram Caption + Hook + Hashtags from existing slides or topic
  app.post('/api/ai/caption', async (req, res) => {
    try {
      const topic = String(req.body?.topic || '').trim().slice(0, 320);
      const slideTexts: string[] = Array.isArray(req.body?.slideTexts)
        ? req.body.slideTexts.map((s: unknown) => String(s).slice(0, 220)).slice(0, 12)
        : [];
      const tone = String(req.body?.tone || 'envolvente e autêntico').trim().slice(0, 80);

      if (!topic && slideTexts.length === 0) {
        return res.status(400).json({ error: 'Adicione textos nos slides ou digite um tema para gerar a legenda.' });
      }

      const ai = getAiClient();
      const contextText = slideTexts.length
        ? `Textos presentes nos slides:\n${slideTexts.map((t, i) => `- Slide ${i + 1}: ${t}`).join('\n')}`
        : `Tema: ${topic}`;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction:
          'Você é um copywriter especialista em Instagram (pt-BR). Escreva legendas naturais, escaneáveis com quebras de linha, gancho inicial forte e CTA envolvente.',
        input:
          `Escreva uma legenda pronta para Instagram com tom "${tone}" baseada neste conteúdo:\n${contextText}\n` +
          (topic && slideTexts.length ? `Foco adicional: ${topic}\n` : '') +
          'Inclua 8 a 12 hashtags estratégicas sem exageros.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              caption: { type: 'string' },
              hashtags: { type: 'string' },
            },
            required: ['caption', 'hashtags'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: 'A IA retornou uma resposta vazia.' });
      }
      return res.json(JSON.parse(raw));
    } catch (err) {
      const { status, message } = formatAiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // 3. Generate Bespoke Editorial Vector Art / Artistic Background (SVG via gemini-helium)
  app.post('/api/ai/artwork', async (req, res) => {
    try {
      const prompt = String(req.body?.prompt || '').trim().slice(0, 320);
      const style = String(req.body?.style || 'Editorial Abstrato').trim().slice(0, 60);
      const width = Math.max(540, Math.min(1080, Number(req.body?.width) || 1080));
      const height = Math.max(540, Math.min(1920, Number(req.body?.height) || 1920));
      const palette: string[] = Array.isArray(req.body?.palette)
        ? req.body.palette.map((c: unknown) => String(c).slice(0, 16)).slice(0, 5)
        : [];

      if (!prompt) {
        return res.status(400).json({ error: 'Descreva o fundo ou ilustração que deseja criar.' });
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        generation_config: { thinking_level: 'low' },
        system_instruction:
          'You are an award-winning editorial graphic designer and vector illustrator. ' +
          'Generate ONLY a single, rich, gallery-grade inline <svg> artwork with layered gradients (<linearGradient>, <radialGradient>), ' +
          'soft atmospheric blur filters (<feGaussianBlur>), organic curves (<path>), geometric accents, and clean depth. ' +
          'NEVER include <script>, <image>, <foreignObject>, external URLs, or text overlays unless explicitly requested. ' +
          'Make the artwork fill the entire viewBox edge-to-edge with zero empty white margins.',
        input:
          `Create a high-craft editorial SVG artwork with exact attribute viewBox="0 0 ${width} ${height}" width="${width}" height="${height}". ` +
          `Subject / Mood: "${prompt}". Visual Style: "${style}". ` +
          (palette.length ? `Incorporate harmony inspired by palette: ${palette.join(', ')}. ` : '') +
          'Use rich multi-stop gradients, organic light forms, subtle geometric framing, and balanced negative space suitable for Instagram Stories/Posts. ' +
          'Return JSON with "title" (pt-BR short title) and "svg" (complete <svg>...</svg> string).',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              svg: { type: 'string' },
            },
            required: ['title', 'svg'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: 'A IA não conseguiu gerar a arte.' });
      }
      const parsed = JSON.parse(raw) as { title?: string; svg?: string };
      const cleanSvg = sanitizeSvg(String(parsed.svg || ''), width, height);
      return res.json({
        title: String(parsed.title || 'Arte IA').slice(0, 60),
        svg: cleanSvg,
        width,
        height,
      });
    } catch (err) {
      const { status, message } = formatAiError(err);
      return res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StoryLab Studio server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
