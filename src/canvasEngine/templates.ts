import {
  BeforeAfterLayer,
  BrandKit,
  CanvasFormatId,
  DemoPhotoItem,
  GridLayer,
  ImageLayer,
  ShapeLayer,
  StickerTextLayer,
  StoryDoc,
  StudioLayer,
  TextEffectStyle,
  WidgetLayer,
} from '../types/studio';
import { CANVAS_H, CANVAS_W, renderIsolatedLayerCanvas, trimTransparentCanvas } from './renderer';
import { adaptStoryToFormat } from './magicResize';

export function createDefaultStory(name = 'Story 1'): StoryDoc {
  return {
    id: `story_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    bg: '#0E1322',
    layers: [],
    filter: {
      preset: 'original',
      intensity: 100,
      brightness: 100,
      contrast: 100,
      saturation: 100,
      temperature: 0,
      vignette: 0,
      scrimTop: 0,
      scrimBottom: 0,
    },
    gobo: {
      type: 'none',
      opacity: 45,
      blur: 18,
      rotation: -14,
    },
    effects: {
      grain: false,
      grainAmount: 50,
      lightLeak: false,
      lightLeakAmount: 65,
      softBloom: false,
      softBloomAmount: 50,
    },
  };
}

// Treat every non-default page setting as content, even when it has no layers.
export function storyHasContent(story: StoryDoc | null | undefined): boolean {
  if (!story) return false;
  const { id: _id, name: _name, ...actual } = story;
  const { id: _defaultId, name: _defaultName, ...defaults } = createDefaultStory();
  const same = (a: unknown, b: unknown): boolean => {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Array.isArray(a) || Array.isArray(b)) {
      return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => same(v, b[i]));
    }
    const x = a as Record<string, unknown>;
    const y = b as Record<string, unknown>;
    const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
    return [...keys].every((key) => same(x[key], y[key]));
  };
  return !same(actual, defaults);
}

export type TemplateCategory =
  | 'PH Personal'
  | 'Treino e academia'
  | 'Conteúdo educativo'
  | 'Agenda e divulgação'
  | 'Evolução e depoimentos'
  | 'Rankings'
  | 'Rotina e motivação'
  | 'Antes e depois'
  | 'Colagens'
  | 'Minimalista';

export const TEMPLATE_CATEGORY_ORDER: TemplateCategory[] = [
  'PH Personal',
  'Treino e academia',
  'Conteúdo educativo',
  'Agenda e divulgação',
  'Evolução e depoimentos',
  'Rankings',
  'Rotina e motivação',
  'Antes e depois',
  'Colagens',
  'Minimalista',
];

export type BuiltInTemplateId =
  | 'rotina'
  | 'antes-depois'
  | 'look'
  | 'polaroid'
  | 'informativo'
  | 'lancamento'
  | 'review'
  | 'bom-dia-lembrete'
  | 'caixinha'
  | 'agenda-semana'
  | 'viagem-35mm'
  | 'depoimento'
  | 'mural-4'
  | 'treino-cafe'
  | 'treino-foco'
  | 'ph-agenda-aberta'
  | 'ph-treino-dia'
  | 'ph-dica-exercicio'
  | 'ph-capa-educativa'
  | 'ph-antes-depois'
  | 'ph-ranking-semanal'
  | 'ph2-treino-dia-card'
  | 'ph2-exercicio-destaque'
  | 'ph2-dica-execucao'
  | 'ph2-capa-carrossel'
  | 'ph2-mito-verdade'
  | 'ph2-tres-dicas'
  | 'ph2-resumo-pesquisa'
  | 'ph2-agenda-aberta-feed'
  | 'ph2-apresentacao-consultoria'
  | 'ph2-faq-duvidas'
  | 'ph2-antes-depois-feed'
  | 'ph2-depoimento-aluno'
  | 'ph2-ranking-frequencia'
  | 'ph2-ranking-tonelagem'
  | 'ph2-podio-empate'
  | 'ph2-frase-sobre-foto'
  | 'ph2-bastidores-treino'
  | 'ph2-treino-concluido'
  | 'ph2-avaliacao-fisica'
  | 'ph2-plano-semanal';

export interface BuiltInTemplateMeta {
  id: BuiltInTemplateId;
  title: string;
  subtitle: string;
  category: TemplateCategory;
  format: CanvasFormatId;
  accentFrom: string;
  accentTo: string;
  hasLogoSlot?: boolean;
  keywords?: string[];
}

export const BUILTIN_TEMPLATES: BuiltInTemplateMeta[] = [
  // ==================== 20 NOVOS MODELOS ORIGINAIS PH PERSONAL MG ====================
  {
    id: 'ph2-treino-dia-card',
    title: 'Treino do Dia · Blocos',
    subtitle: 'Foto do treino com 3 blocos de exercícios e observações 100% editáveis',
    category: 'Treino e academia',
    format: 'story-9-16',
    accentFrom: '#845EF7',
    accentTo: '#0B1020',
    hasLogoSlot: true,
    keywords: ['treino', 'musculacao', 'series', 'exercicios', 'academia', 'story'],
  },
  {
    id: 'ph2-exercicio-destaque',
    title: 'Exercício em Destaque',
    subtitle: 'Foto inteira do movimento com músculo-alvo e orientações de postura',
    category: 'Treino e academia',
    format: 'feed-4-5',
    accentFrom: '#22C55E',
    accentTo: '#091510',
    hasLogoSlot: true,
    keywords: ['exercicio', 'tecnica', 'postura', 'foto inteira', 'feed', 'musculacao'],
  },
  {
    id: 'ph2-dica-execucao',
    title: 'Dica de Execução',
    subtitle: 'Comparativo visual “Evite × Ajuste” com foto editável e espaço de logo',
    category: 'Treino e academia',
    format: 'story-9-16',
    accentFrom: '#38BDF8',
    accentTo: '#0B1324',
    hasLogoSlot: true,
    keywords: ['execucao', 'dica', 'biomecanica', 'ajuste', 'treino'],
  },
  {
    id: 'ph2-capa-carrossel',
    title: 'Capa de Carrossel Educativo',
    subtitle: 'Capa de alto impacto para carrosséis técnicos com chamada “Arraste →”',
    category: 'Conteúdo educativo',
    format: 'feed-4-5',
    accentFrom: '#6366F1',
    accentTo: '#090D18',
    hasLogoSlot: true,
    keywords: ['capa', 'carrossel', 'educativo', 'conteudo', 'feed'],
  },
  {
    id: 'ph2-mito-verdade',
    title: 'Mito ou Verdade',
    subtitle: 'Formato quadrado didático para desmistificar dúvidas comuns de treino',
    category: 'Conteúdo educativo',
    format: 'post-1-1',
    accentFrom: '#F43F5E',
    accentTo: '#111827',
    hasLogoSlot: true,
    keywords: ['mito', 'verdade', 'educativo', 'duvida', 'quadrado'],
  },
  {
    id: 'ph2-tres-dicas',
    title: 'Três Dicas Práticas',
    subtitle: 'Lista numerada 01 · 02 · 03 com hierarquia clara e área de logo',
    category: 'Conteúdo educativo',
    format: 'feed-4-5',
    accentFrom: '#A855F7',
    accentTo: '#0F172A',
    hasLogoSlot: true,
    keywords: ['tres dicas', '3 dicas', 'lista', 'educativo', 'feed'],
  },
  {
    id: 'ph2-resumo-pesquisa',
    title: 'Resumo de Pesquisa',
    subtitle: 'Estrutura científica editável: tema, achado principal e aplicação prática',
    category: 'Conteúdo educativo',
    format: 'feed-4-5',
    accentFrom: '#0EA5E9',
    accentTo: '#0A1220',
    hasLogoSlot: true,
    keywords: ['pesquisa', 'artigo', 'ciencia', 'estudo', 'evidencia'],
  },
  {
    id: 'ph2-agenda-aberta-feed',
    title: 'Agenda Aberta · Feed',
    subtitle: 'Card organizado para informar horários disponíveis e modalidade',
    category: 'Agenda e divulgação',
    format: 'feed-4-5',
    accentFrom: '#10B981',
    accentTo: '#07141A',
    hasLogoSlot: true,
    keywords: ['agenda', 'horarios', 'vagas', 'divulgacao', 'consultoria', 'feed'],
  },
  {
    id: 'ph2-apresentacao-consultoria',
    title: 'Apresentação da Consultoria',
    subtitle: 'Foto do profissional, 3 pilares do acompanhamento e chamada de contato',
    category: 'PH Personal',
    format: 'story-9-16',
    accentFrom: '#845EF7',
    accentTo: '#120E24',
    hasLogoSlot: true,
    keywords: ['consultoria', 'apresentacao', 'personal', 'ph personal', 'acompanhamento'],
  },
  {
    id: 'ph2-faq-duvidas',
    title: 'Perguntas Frequentes (FAQ)',
    subtitle: 'Três blocos de pergunta e resposta editáveis para tirar dúvidas de alunos',
    category: 'Agenda e divulgação',
    format: 'feed-4-5',
    accentFrom: '#F59E0B',
    accentTo: '#111827',
    hasLogoSlot: true,
    keywords: ['faq', 'perguntas', 'duvidas', 'consultoria', 'divulgacao'],
  },
  {
    id: 'ph2-antes-depois-feed',
    title: 'Antes e Depois · Feed',
    subtitle: 'Comparativo 4:5 com troca independente das duas fotos e nota do período',
    category: 'Evolução e depoimentos',
    format: 'feed-4-5',
    accentFrom: '#14B8A6',
    accentTo: '#09151B',
    hasLogoSlot: true,
    keywords: ['antes e depois', 'evolucao', 'comparativo', 'resultado', 'feed'],
  },
  {
    id: 'ph2-depoimento-aluno',
    title: 'Depoimento Editável',
    subtitle: 'Cartão de relato com aspas editoriais, nome editável e espaço de logo',
    category: 'Evolução e depoimentos',
    format: 'post-1-1',
    accentFrom: '#EC4899',
    accentTo: '#140F1E',
    hasLogoSlot: true,
    keywords: ['depoimento', 'feedback', 'relato', 'aluno', 'evolucao', 'quadrado'],
  },
  {
    id: 'ph2-ranking-frequencia',
    title: 'Ranking de Frequência',
    subtitle: 'Top semanal de presenças 100% manual — aceita empates na mesma linha',
    category: 'Rankings',
    format: 'story-9-16',
    accentFrom: '#F59E0B',
    accentTo: '#111827',
    hasLogoSlot: true,
    keywords: ['ranking', 'frequencia', 'presenca', 'empate', 'semanal', 'manual'],
  },
  {
    id: 'ph2-ranking-tonelagem',
    title: 'Ranking de Tonelagem',
    subtitle: 'Classificação manual de volume de carga com campos claros e empates',
    category: 'Rankings',
    format: 'story-9-16',
    accentFrom: '#EF4444',
    accentTo: '#140E16',
    hasLogoSlot: true,
    keywords: ['ranking', 'tonelagem', 'carga', 'volume', 'empate', 'manual'],
  },
  {
    id: 'ph2-podio-empate',
    title: 'Pódio (Aceita Empates)',
    subtitle: 'Pódio visual 1º · 2º · 3º quadrado com múltiplos nomes por degrau',
    category: 'Rankings',
    format: 'post-1-1',
    accentFrom: '#EAB308',
    accentTo: '#111827',
    hasLogoSlot: true,
    keywords: ['podio', 'ranking', 'empate', 'top 3', 'quadrado'],
  },
  {
    id: 'ph2-frase-sobre-foto',
    title: 'Frase sobre Foto',
    subtitle: 'Foto de treino com degradê de leitura e frase marcante editável',
    category: 'Rotina e motivação',
    format: 'story-9-16',
    accentFrom: '#8B5CF6',
    accentTo: '#090D18',
    hasLogoSlot: true,
    keywords: ['frase', 'motivacao', 'foto', 'disciplina', 'rotina'],
  },
  {
    id: 'ph2-bastidores-treino',
    title: 'Bastidores da Consultoria',
    subtitle: 'Foto inteira horizontal/vertical com legenda de rotina e selo de data',
    category: 'Rotina e motivação',
    format: 'story-9-16',
    accentFrom: '#06B6D4',
    accentTo: '#0B1220',
    hasLogoSlot: true,
    keywords: ['bastidores', 'rotina', 'dia a dia', 'foto inteira', 'story'],
  },
  {
    id: 'ph2-treino-concluido',
    title: 'Treino Concluído',
    subtitle: 'Registro pós-treino com foto, checklist rápido e campo de data/foco',
    category: 'Rotina e motivação',
    format: 'story-9-16',
    accentFrom: '#10B981',
    accentTo: '#081715',
    hasLogoSlot: true,
    keywords: ['treino concluido', 'check', 'pos treino', 'rotina', 'motivacao'],
  },
  {
    id: 'ph2-avaliacao-fisica',
    title: 'Avaliação & Metas',
    subtitle: 'Card quadrado PH Personal para divulgar avaliação física e objetivos',
    category: 'PH Personal',
    format: 'post-1-1',
    accentFrom: '#6366F1',
    accentTo: '#0E1326',
    hasLogoSlot: true,
    keywords: ['avaliacao', 'metas', 'planejamento', 'ph personal', 'quadrado'],
  },
  {
    id: 'ph2-plano-semanal',
    title: 'Planejamento Semanal',
    subtitle: 'Grade editável de segunda a sábado para organizar a rotina de treinos',
    category: 'PH Personal',
    format: 'feed-4-5',
    accentFrom: '#845EF7',
    accentTo: '#0B1020',
    hasLogoSlot: true,
    keywords: ['plano semanal', 'semana', 'rotina', 'ph personal', 'feed'],
  },
  // PH Personal (6 modelos originais solicitados)
  {
    id: 'ph-agenda-aberta',
    title: 'PH · Agenda Aberta',
    subtitle: 'Horários disponíveis editáveis, dias da semana, CTA e espaço de logo',
    category: 'PH Personal',
    format: 'story-9-16',
    accentFrom: '#10B981',
    accentTo: '#0B132B',
    hasLogoSlot: true,
  },
  {
    id: 'ph-treino-dia',
    title: 'PH · Treino do Dia',
    subtitle: 'Foto em moldura, blocos de exercícios editáveis e área de logo',
    category: 'PH Personal',
    format: 'story-9-16',
    accentFrom: '#F59E0B',
    accentTo: '#111827',
    hasLogoSlot: true,
  },
  {
    id: 'ph-dica-exercicio',
    title: 'PH · Dica de Exercício',
    subtitle: 'Foto de execução, título e 3 pontos de atenção editáveis',
    category: 'PH Personal',
    format: 'story-9-16',
    accentFrom: '#3B82F6',
    accentTo: '#0F172A',
    hasLogoSlot: true,
  },
  {
    id: 'ph-capa-educativa',
    title: 'PH · Capa Educativa',
    subtitle: 'Capa de conteúdo educativo limpa, alto contraste e espaço de logo',
    category: 'PH Personal',
    format: 'story-9-16',
    accentFrom: '#6366F1',
    accentTo: '#090D18',
    hasLogoSlot: true,
  },
  {
    id: 'ph-antes-depois',
    title: 'PH · Antes e Depois',
    subtitle: 'Comparativo editável com duas fotos, observação e espaço de logo',
    category: 'PH Personal',
    format: 'story-9-16',
    accentFrom: '#14B8A6',
    accentTo: '#0F172A',
    hasLogoSlot: true,
  },
  {
    id: 'ph-ranking-semanal',
    title: 'PH · Ranking Semanal',
    subtitle: 'Posições, nomes (aceita empates) e valores 100% editáveis manualmente',
    category: 'PH Personal',
    format: 'story-9-16',
    accentFrom: '#F97316',
    accentTo: '#111827',
    hasLogoSlot: true,
  },
  // Minimalista
  {
    id: 'look',
    title: 'Look do Dia',
    subtitle: 'Editorial vertical limpo, enquete votável e assinatura @',
    category: 'Minimalista',
    format: 'story-9-16',
    accentFrom: '#C99672',
    accentTo: '#3C2A21',
  },
  {
    id: 'rotina',
    title: 'Rotina Diária',
    subtitle: 'Foto em arco, checklist interativo e player musical',
    category: 'Minimalista',
    format: 'story-9-16',
    accentFrom: '#D7A97C',
    accentTo: '#5A3820',
  },
  {
    id: 'bom-dia-lembrete',
    title: 'Bom Dia Lembrete',
    subtitle: 'Sombra palmeira, notificação estilo iOS e relógio',
    category: 'Minimalista',
    format: 'story-9-16',
    accentFrom: '#EA580C',
    accentTo: '#FACC15',
  },
  // Treino e academia
  {
    id: 'treino-foco',
    title: 'Treino Foco Total',
    subtitle: 'Foto em destaque, bloco de séries editável e chamada curta',
    category: 'Treino e academia',
    format: 'story-9-16',
    accentFrom: '#22C55E',
    accentTo: '#0F172A',
  },
  {
    id: 'treino-cafe',
    title: 'Treino & Café',
    subtitle: 'Moldura REC, grade dupla, checklist e enquete',
    category: 'Treino e academia',
    format: 'story-9-16',
    accentFrom: '#059669',
    accentTo: '#1E293B',
  },
  // Conteúdo educativo
  {
    id: 'informativo',
    title: 'Card Informativo',
    subtitle: 'Fundo escuro com sombra Gobo, relógio e cartão explicativo',
    category: 'Conteúdo educativo',
    format: 'story-9-16',
    accentFrom: '#4C1D95',
    accentTo: '#0F172A',
  },
  {
    id: 'caixinha',
    title: 'Caixinha Aberta',
    subtitle: 'Sombra monstera, foto em arco e caixa de pergunta',
    category: 'Conteúdo educativo',
    format: 'story-9-16',
    accentFrom: '#3D5E46',
    accentTo: '#A3B18A',
  },
  // Agenda e divulgação
  {
    id: 'agenda-semana',
    title: 'Agenda & Evento',
    subtitle: 'Sombra arco solar, calendário, pauta e botão CTA',
    category: 'Agenda e divulgação',
    format: 'story-9-16',
    accentFrom: '#B45309',
    accentTo: '#3C2A21',
  },
  {
    id: 'lancamento',
    title: 'Lançamento & Oferta',
    subtitle: 'Calendário em destaque, título degradê e botão CTA',
    category: 'Agenda e divulgação',
    format: 'story-9-16',
    accentFrom: '#845EF7',
    accentTo: '#360B3F',
  },
  {
    id: 'depoimento',
    title: 'Prova Social 5★',
    subtitle: 'Raio solar diagonal, estrelas, depoimento e link',
    category: 'Agenda e divulgação',
    format: 'story-9-16',
    accentFrom: '#F59E0B',
    accentTo: '#1E1B4B',
  },
  // Antes e depois
  {
    id: 'antes-depois',
    title: 'Antes & Depois',
    subtitle: 'Grade dupla editável com selos de contraste',
    category: 'Antes e depois',
    format: 'story-9-16',
    accentFrom: '#845EF7',
    accentTo: '#FF6B8B',
  },
  // Colagens
  {
    id: 'mural-4',
    title: 'Mural 2×2 Semana',
    subtitle: 'Grade interativa de 4 fotos, filtro Terracota e música',
    category: 'Colagens',
    format: 'story-9-16',
    accentFrom: '#C26D4A',
    accentTo: '#2A1D17',
  },
  {
    id: 'polaroid',
    title: 'Polaroid Vintage',
    subtitle: 'Duas polaroids inclinadas com legendas e grão 35mm',
    category: 'Colagens',
    format: 'story-9-16',
    accentFrom: '#EA580C',
    accentTo: '#1B1642',
  },
  {
    id: 'viagem-35mm',
    title: 'Diário 35mm',
    subtitle: 'Moldura Kodak 35mm, filtro Fuji 400H, grão e clima',
    category: 'Colagens',
    format: 'story-9-16',
    accentFrom: '#2D6B84',
    accentTo: '#EBD6B9',
  },
  {
    id: 'review',
    title: 'Review Café Latte',
    subtitle: 'Polaroid inclinada, filtro Café Latte e nota 5★',
    category: 'Colagens',
    format: 'story-9-16',
    accentFrom: '#C89F7C',
    accentTo: '#4A2C1D',
  },
];

export interface BuildTemplateOptions {
  includeBrandLogo?: boolean;
}

export function buildTemplateStory(
  tplId: BuiltInTemplateId,
  baseStory: StoryDoc,
  demos: DemoPhotoItem[],
  brand: BrandKit,
  options?: BuildTemplateOptions
): StoryDoc {
  const next: StoryDoc = {
    ...createDefaultStory(baseStory.name),
    id: baseStory.id,
  };

  const p0 = demos[0]?.assetId || 'demo_cafe_manha';
  const p1 = demos[1]?.assetId || 'demo_golden_hour';
  const p2 = demos[2]?.assetId || 'demo_editorial_arch';
  const p3 = demos[3]?.assetId || 'demo_dark_studio';
  const p4 = demos[4]?.assetId || 'demo_botanico';
  const p5 = demos[5]?.assetId || 'demo_mar_dourado';

  const makeImg = (partial: Partial<ImageLayer> & { assetId: string; name: string }): ImageLayer => ({
    id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'image',
    x: CANVAS_W / 2,
    y: CANVAS_H / 2,
    w: 880,
    h: 1200,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: 'none',
    shadowBlur: 0,
    visible: true,
    locked: false,
    shape: 'none',
    radius: 0,
    ...partial,
  });

  const makeText = (partial: Partial<StickerTextLayer> & { text: string }): StickerTextLayer => ({
    id: `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'sticker',
    name: partial.text.slice(0, 20),
    x: CANVAS_W / 2,
    y: 360,
    w: 760,
    h: 150,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: 'soft',
    shadowBlur: 14,
    visible: true,
    locked: false,
    fontFamily: brand.primaryFont || 'Playfair Display',
    fontSize: 72,
    fontWeight: 700,
    align: 'center',
    letterSpacing: 2,
    lineHeight: 1.2,
    color: '#FFFFFF',
    color2: brand.colors[0] || '#845EF7',
    effect: 'clean',
    curveRadius: 250,
    maxWidth: 740,
    outlineColor: '#FFFFFF',
    outlineWidth: 0,
    ...partial,
  });

  const makeWidget = (partial: Partial<WidgetLayer> & { widgetType: WidgetLayer['widgetType']; name: string }): WidgetLayer => ({
    id: `wdg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'widget',
    x: CANVAS_W / 2,
    y: 1280,
    w: 620,
    h: 280,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: 'float',
    shadowBlur: 24,
    visible: true,
    locked: false,
    theme: 'glass',
    color: brand.colors[0] || '#845EF7',
    title: 'Widget',
    options: [],
    ...partial,
  });

  if (tplId === 'rotina') {
    next.bg = '#F5ECE1';
    next.layers = [
      makeImg({ assetId: p0, name: 'Café Manhã', x: 540, y: 780, w: 800, h: 1080, shape: 'arch', shadowPreset: 'soft', shadowBlur: 20 }),
      makeText({ text: 'BOM DIA', fontFamily: 'Playfair Display', fontSize: 78, color: '#3E2723', y: 200, letterSpacing: 8, shadowPreset: 'none', shadowBlur: 0 }),
      makeWidget({ widgetType: 'music', name: 'Music Player', x: 430, y: 1120, w: 600, h: 168, theme: 'light', title: 'Morning Espresso', subtitle: 'Acoustic Lo-Fi · 02:41', coverAssetId: p0 }),
      makeWidget({
        widgetType: 'checklist',
        name: 'Checklist Diário',
        x: 610,
        y: 1480,
        w: 620,
        h: 320,
        theme: 'light',
        title: 'ROTINA DE HOJE',
        checklistItems: [
          { text: 'Café e planejamento · 07h30', checked: true },
          { text: 'Treino concluído · 08h30', checked: true },
          { text: 'Gravar conteúdo · 10h00', checked: false },
        ],
      }),
    ];
  } else if (tplId === 'antes-depois') {
    next.bg = '#0A0E1B';
    const grid: GridLayer = {
      id: `grid_${Date.now()}`,
      type: 'grid',
      name: 'Grade Antes & Depois',
      x: CANVAS_W / 2,
      y: CANVAS_H / 2,
      w: 980,
      h: 1740,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: 'none',
      shadowBlur: 0,
      visible: true,
      locked: false,
      gridPreset: '2-split-v',
      gap: 24,
      radius: 30,
      cells: [
        { id: 'c0', assetId: p4, zoom: 1, offsetX: 0, offsetY: 0 },
        { id: 'c1', assetId: p1, zoom: 1, offsetX: 0, offsetY: 0 },
      ],
    };
    next.layers = [
      grid,
      makeText({ text: 'ANTES', effect: 'pill', fontFamily: 'Montserrat', fontSize: 38, color: '#FFFFFF', color2: '#FF6B8B', x: 240, y: 185, w: 280, h: 96 }),
      makeText({ text: 'DEPOIS', effect: 'pill', fontFamily: 'Montserrat', fontSize: 38, color: '#FFFFFF', color2: '#845EF7', x: 240, y: 1065, w: 290, h: 96 }),
    ];
  } else if (tplId === 'look') {
    next.bg = '#1C1917';
    next.filter.scrimTop = 30;
    next.filter.scrimBottom = 40;
    next.layers = [
      makeImg({ assetId: p2, name: 'Look Principal', x: 540, y: 960, w: 1080, h: 1920 }),
      makeText({ text: 'LOOK DO DIA', fontFamily: 'Playfair Display', fontSize: 74, letterSpacing: 10, color: '#FAF5EE', y: 270 }),
      makeWidget({
        widgetType: 'enquete',
        name: 'Enquete Look',
        x: 540,
        y: 1410,
        w: 640,
        h: 280,
        theme: 'glass',
        color: '#F59E0B',
        title: 'Aprovado o look de hoje?',
        options: ['Amei demais!', 'Trocaria um detalhe'],
        pollVotes: [82, 18],
      }),
      makeText({ text: brand.handle || '@seu.usuario', effect: 'pill', fontFamily: 'Montserrat', fontSize: 32, color: '#0F172A', color2: '#FDF6EC', x: 540, y: 1690, w: 420, h: 86 }),
    ];
  } else if (tplId === 'polaroid') {
    next.bg = '#141928';
    next.filter.preset = 'vintage';
    next.filter.intensity = 65;
    next.effects.grain = true;
    next.effects.grainAmount = 55;
    next.effects.lightLeak = true;
    next.effects.lightLeakAmount = 45;
    next.layers = [
      makeImg({ assetId: p0, name: 'Polaroid 1', caption: 'manhã tranquila', x: 420, y: 650, w: 560, h: 590, shape: 'polaroid', rotation: -6, shadowPreset: 'float', shadowBlur: 32 }),
      makeImg({ assetId: p1, name: 'Polaroid 2', caption: 'pôr do sol dourado', x: 650, y: 1270, w: 560, h: 590, shape: 'polaroid', rotation: 6, shadowPreset: 'float', shadowBlur: 32 }),
      makeText({ text: 'memórias da semana', fontFamily: 'Caveat', fontSize: 88, color: '#FDE68A', y: 210, w: 780, h: 120 }),
    ];
  } else if (tplId === 'lancamento') {
    next.bg = '#070A16';
    next.frame = 'editorial';
    next.filter.preset = 'cinema';
    next.filter.intensity = 70;
    next.filter.scrimBottom = 45;
    next.layers = [
      makeImg({ assetId: p3, name: 'Fundo Neon', x: 540, y: 960, w: 1080, h: 1920 }),
      makeWidget({
        widgetType: 'calendar',
        name: 'Data do Lançamento',
        x: 540,
        y: 440,
        w: 390,
        h: 248,
        theme: 'dark',
        color: brand.colors[0] || '#845EF7',
        badgeText: 'LANÇAMENTO',
        title: '20',
        subtitle: 'Às 19h · Vagas Limitadas',
      }),
      makeText({
        text: 'NOVA COLEÇÃO\nNO AR',
        effect: 'gradient',
        fontFamily: 'Syne',
        fontSize: 82,
        fontWeight: 800,
        color: '#FFFFFF',
        color2: brand.colors[1] || '#FF6B8B',
        x: 540,
        y: 940,
        w: 840,
        h: 240,
        shadowPreset: 'neon',
        shadowColor: brand.colors[0] || '#845EF7',
      }),
      makeText({
        text: 'Condição especial apenas nas primeiras 24 horas',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 34,
        fontWeight: 500,
        color: '#E2E8F0',
        x: 540,
        y: 1170,
        w: 760,
        h: 110,
      }),
      makeWidget({
        widgetType: 'linkcta',
        name: 'Botão CTA',
        x: 540,
        y: 1470,
        w: 620,
        h: 124,
        theme: 'light',
        color: brand.colors[0] || '#845EF7',
        title: 'GARANTIR ACESSO',
        subtitle: 'toque no link para conferir',
      }),
    ];
  } else if (tplId === 'review') {
    next.bg = '#EFE6DA';
    next.filter.preset = 'cafe-latte';
    next.filter.intensity = 80;
    next.gobo = { type: 'janela', opacity: 32, blur: 24, rotation: -12, color: '#3B2314' };
    next.layers = [
      makeImg({
        assetId: p0,
        name: 'Foto Review',
        caption: 'aprovadíssimo!',
        x: 540,
        y: 720,
        w: 640,
        h: 690,
        shape: 'polaroid',
        rotation: -3,
        shadowPreset: 'warm',
        shadowBlur: 30,
      }),
      makeText({
        text: 'achado da semana',
        fontFamily: 'Caveat',
        fontSize: 92,
        color: '#4A2C1D',
        x: 540,
        y: 200,
        w: 820,
        h: 120,
        shadowPreset: 'none',
        shadowBlur: 0,
      }),
      makeWidget({
        widgetType: 'rating',
        name: 'Avaliação 5 Estrelas',
        x: 540,
        y: 1420,
        w: 620,
        h: 256,
        theme: 'light',
        color: '#B45309',
        badgeText: 'MINHA NOTA REAL',
        title: 'Café Especial Artesanal',
        subtitle: '5.0 / 5.0 · Textura cremosa e aroma incrível!',
        ratingValue: 5,
      }),
    ];
  } else if (tplId === 'bom-dia-lembrete') {
    next.bg = '#1B1642';
    next.filter.preset = 'clean-girl';
    next.filter.intensity = 65;
    next.filter.scrimTop = 22;
    next.filter.scrimBottom = 30;
    next.gobo = { type: 'palmeira', opacity: 42, blur: 16, rotation: 8, color: '#1E1B4B' };
    next.layers = [
      makeImg({ assetId: p1, name: 'Amanhecer', x: 540, y: 960, w: 1080, h: 1920 }),
      makeWidget({
        widgetType: 'clock',
        name: 'Hora da Manhã',
        x: 540,
        y: 420,
        w: 500,
        h: 176,
        theme: 'glass',
        color: '#FBBF24',
        title: '07:30',
        subtitle: 'Sexta-feira · 24°C · Novo Começo',
      }),
      makeWidget({
        widgetType: 'notification',
        name: 'Lembrete iOS',
        x: 540,
        y: 1260,
        w: 720,
        h: 172,
        theme: 'glass',
        color: brand.colors[1] || '#FF6B8B',
        badgeText: 'LEMBRETE DO DIA',
        title: 'Respire fundo e comece leve:',
        subtitle: 'Um passo feito hoje vale mais que mil planos perfeitos.',
        options: ['agora'],
      }),
      makeText({
        text: brand.handle || '@seu.usuario',
        fontFamily: 'Montserrat',
        fontSize: 28,
        letterSpacing: 6,
        color: '#FEF3C7',
        x: 540,
        y: 1620,
        w: 520,
        h: 72,
      }),
    ];
  } else if (tplId === 'caixinha') {
    next.bg = '#E9F2EA';
    next.filter.preset = 'matcha';
    next.filter.intensity = 70;
    next.gobo = { type: 'monstera', opacity: 38, blur: 20, rotation: 0, color: '#1B3A24' };
    next.layers = [
      makeImg({
        assetId: p4,
        name: 'Foto Botânica',
        x: 540,
        y: 720,
        w: 760,
        h: 980,
        shape: 'arch',
        shadowPreset: 'warm',
        shadowBlur: 26,
      }),
      makeText({
        text: 'ME PERGUNTE ALGO',
        effect: 'highlight',
        fontFamily: 'Montserrat',
        fontSize: 42,
        fontWeight: 800,
        color: '#FFFFFF',
        color2: '#2D5A3D',
        x: 540,
        y: 230,
        w: 760,
        h: 110,
      }),
      makeWidget({
        widgetType: 'pergunta',
        name: 'Caixa de Pergunta',
        x: 540,
        y: 1360,
        w: 660,
        h: 210,
        theme: 'light',
        color: '#2D5A3D',
        title: 'Vamos conversar hoje?',
        subtitle: 'Mande sua dúvida sobre rotina, criação ou bastidores...',
      }),
    ];
  } else if (tplId === 'agenda-semana') {
    next.bg = '#F5EDE3';
    next.filter.preset = 'terracota';
    next.filter.intensity = 55;
    next.gobo = { type: 'arco', opacity: 44, blur: 22, rotation: 0, color: '#3C2314' };
    next.layers = [
      makeImg({ assetId: p2, name: 'Fundo Editorial', x: 540, y: 960, w: 1080, h: 1920 }),
      makeWidget({
        widgetType: 'calendar',
        name: 'Data Evento',
        x: 310,
        y: 440,
        w: 360,
        h: 240,
        theme: 'light',
        color: '#B45309',
        badgeText: 'AGENDA',
        title: 'DD',
        subtitle: 'Informe a data',
      }),
      makeText({
        text: 'AGENDA\nDA SEMANA',
        fontFamily: 'Playfair Display',
        fontSize: 66,
        align: 'left',
        color: '#FFFFFF',
        x: 740,
        y: 440,
        w: 440,
        h: 210,
        maxWidth: 420,
      }),
      makeWidget({
        widgetType: 'checklist',
        name: 'Horários',
        x: 540,
        y: 1060,
        w: 700,
        h: 340,
        theme: 'light',
        color: '#B45309',
        title: 'HORÁRIOS DISPONÍVEIS',
        checklistItems: [
          { text: 'Informe o 1º dia e horário disponível', checked: false },
          { text: 'Informe o 2º dia e horário disponível', checked: false },
          { text: 'Informe o 3º dia e horário disponível', checked: false },
        ],
      }),
      makeWidget({
        widgetType: 'linkcta',
        name: 'Agendar',
        x: 540,
        y: 1470,
        w: 620,
        h: 120,
        theme: 'dark',
        color: '#D97706',
        title: 'RESERVAR HORÁRIO',
        subtitle: 'clique aqui ou chame no direct',
      }),
    ];
  } else if (tplId === 'viagem-35mm') {
    next.bg = '#0A0A0C';
    next.frame = 'film35mm';
    next.filter.preset = 'fuji-pro';
    next.filter.intensity = 85;
    next.filter.scrimBottom = 35;
    next.effects.grain = true;
    next.effects.grainAmount = 60;
    next.effects.lightLeak = true;
    next.effects.lightLeakAmount = 48;
    next.layers = [
      makeImg({ assetId: p5, name: 'Brisa Mar', x: 540, y: 960, w: 1080, h: 1920 }),
      makeText({
        text: 'POSTAIS DE VERÃO',
        fontFamily: 'Playfair Display',
        italic: true,
        fontSize: 72,
        letterSpacing: 4,
        color: '#FFFFFF',
        x: 540,
        y: 340,
        w: 820,
        h: 140,
      }),
      makeWidget({
        widgetType: 'clock',
        name: 'Local & Clima',
        x: 540,
        y: 1490,
        w: 560,
        h: 170,
        theme: 'glass',
        color: '#38BDF8',
        title: '16:40',
        subtitle: '29°C · Litoral · Brisa do Mar',
      }),
    ];
  } else if (tplId === 'depoimento') {
    next.bg = '#0C1120';
    next.filter.preset = 'moody';
    next.filter.intensity = 70;
    next.gobo = { type: 'diagonal', opacity: 46, blur: 20, rotation: -6, color: '#020617' };
    next.layers = [
      makeImg({ assetId: p3, name: 'Fundo Dark', x: 540, y: 960, w: 1080, h: 1920 }),
      makeText({
        text: 'RESULTADO REAL',
        effect: 'pill',
        fontFamily: 'Montserrat',
        fontSize: 30,
        color: '#0F172A',
        color2: '#FBBF24',
        x: 540,
        y: 300,
        w: 440,
        h: 82,
      }),
      makeWidget({
        widgetType: 'rating',
        name: 'Nota Cliente',
        x: 540,
        y: 620,
        w: 620,
        h: 244,
        theme: 'glass',
        color: '#FBBF24',
        badgeText: 'CLIENTE VERIFICADA',
        title: 'Experiência impecável',
        subtitle: '5.0 / 5.0 · Superou todas as expectativas!',
        ratingValue: 5,
      }),
      makeWidget({
        widgetType: 'glasscard',
        name: 'Depoimento',
        x: 540,
        y: 1040,
        w: 740,
        h: 340,
        theme: 'dark',
        color: brand.colors[0] || '#845EF7',
        badgeText: 'O QUE ESTÃO DIZENDO',
        title: '“Transformou meus Stories”',
        subtitle: 'Em menos de uma semana minhas respostas no direct triplicaram. O visual ficou profissional em minutos!',
      }),
      makeWidget({
        widgetType: 'linkcta',
        name: 'CTA Prova Social',
        x: 540,
        y: 1470,
        w: 600,
        h: 120,
        theme: 'brand',
        color: brand.colors[0] || '#845EF7',
        title: 'QUERO CONHECER',
        subtitle: 'toque aqui e veja os detalhes',
      }),
    ];
  } else if (tplId === 'mural-4') {
    next.bg = '#1A1412';
    next.filter.preset = 'terracota';
    next.filter.intensity = 65;
    next.effects.grain = true;
    next.effects.grainAmount = 35;
    const grid4: GridLayer = {
      id: `grid4_${Date.now()}`,
      type: 'grid',
      name: 'Grade 4 Fotos',
      x: CANVAS_W / 2,
      y: 860,
      w: 960,
      h: 1220,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: 'soft',
      shadowBlur: 20,
      visible: true,
      locked: false,
      gridPreset: '4-quad',
      gap: 20,
      radius: 26,
      cells: [
        { id: 'm0', assetId: p0, zoom: 1, offsetX: 0, offsetY: 0 },
        { id: 'm1', assetId: p1, zoom: 1, offsetX: 0, offsetY: 0 },
        { id: 'm2', assetId: p4, zoom: 1, offsetX: 0, offsetY: 0 },
        { id: 'm3', assetId: p5, zoom: 1, offsetX: 0, offsetY: 0 },
      ],
    };
    next.layers = [
      grid4,
      makeText({
        text: 'DUMP DA SEMANA',
        effect: 'diecut',
        fontFamily: 'Syne',
        fontSize: 56,
        fontWeight: 800,
        color: '#2A1D17',
        outlineColor: '#FDF6EC',
        outlineWidth: 24,
        x: 540,
        y: 860,
        w: 760,
        h: 130,
        shadowPreset: 'hard',
        shadowBlur: 20,
        shadowColor: 'rgba(0,0,0,0.55)',
      }),
      makeWidget({
        widgetType: 'music',
        name: 'Trilha da Semana',
        x: 540,
        y: 1620,
        w: 680,
        h: 168,
        theme: 'dark',
        color: '#EA580C',
        title: 'Sunday Mood',
        subtitle: 'Indie Chill · Playlist da Semana',
        coverAssetId: p1,
      }),
    ];
  } else if (tplId === 'treino-cafe') {
    next.bg = '#0B131E';
    next.frame = 'viewfinder';
    next.filter.preset = 'rio-verao';
    next.filter.intensity = 50;
    const grid2: GridLayer = {
      id: `grid2_${Date.now()}`,
      type: 'grid',
      name: 'Grade Treino & Café',
      x: CANVAS_W / 2,
      y: CANVAS_H / 2,
      w: 940,
      h: 1620,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: 'none',
      shadowBlur: 0,
      visible: true,
      locked: false,
      gridPreset: '2-split-v',
      gap: 20,
      radius: 26,
      cells: [
        { id: 'tc0', assetId: p4, zoom: 1, offsetX: 0, offsetY: 0 },
        { id: 'tc1', assetId: p0, zoom: 1, offsetX: 0, offsetY: 0 },
      ],
    };
    next.layers = [
      grid2,
      makeText({
        text: 'TREINO + CAFÉ',
        effect: 'highlight',
        fontFamily: 'Montserrat',
        fontSize: 44,
        fontWeight: 800,
        color: '#FFFFFF',
        color2: '#10B981',
        x: 540,
        y: 310,
        w: 640,
        h: 104,
      }),
      makeWidget({
        widgetType: 'checklist',
        name: 'Check Manhã',
        x: 540,
        y: 960,
        w: 640,
        h: 310,
        theme: 'glass',
        color: '#10B981',
        title: 'MISSÃO MATINAL',
        checklistItems: [
          { text: '500ml de água ao acordar', checked: true },
          { text: '45 min de treino concluído', checked: true },
          { text: 'Café reforçado pós-treino', checked: true },
        ],
      }),
      makeWidget({
        widgetType: 'enquete',
        name: 'Enquete Treino',
        x: 540,
        y: 1470,
        w: 640,
        h: 260,
        theme: 'dark',
        color: '#10B981',
        title: 'Já se movimentou hoje?',
        options: ['Tá pago!', 'Vou já já'],
        pollVotes: [74, 26],
      }),
    ];
  } else if (tplId === 'informativo') {
    // informativo
    next.bg = '#090D18';
    next.gobo = { type: 'persiana', opacity: 52, blur: 18, rotation: -16 };
    next.layers = [
      makeImg({ assetId: p3, name: 'Fundo Studio', x: 540, y: 960, w: 1080, h: 1920 }),
      makeWidget({ widgetType: 'clock', name: 'Relógio & Clima', x: 540, y: 370, w: 500, h: 170, theme: 'glass', color: brand.colors[1] || '#FF6B8B', title: '09:15', subtitle: '23°C · Terça-feira · Modo Foco' }),
      makeWidget({
        widgetType: 'glasscard',
        name: 'Card Informativo',
        x: 540,
        y: 970,
        w: 760,
        h: 360,
        theme: 'glass',
        color: brand.colors[0] || '#845EF7',
        badgeText: 'DICA DE PRODUTIVIDADE',
        title: 'Crie uma sequência clara',
        subtitle: 'Stories com início, meio e chamada para ação geram até 3x mais respostas diretas na sua caixa de entrada.',
      }),
      makeText({ text: 'SALVE PARA LEMBRAR', effect: 'highlight', fontFamily: 'Syne', fontSize: 44, color: '#FFFFFF', color2: brand.colors[0] || '#845EF7', x: 540, y: 1470, w: 740, h: 110 }),
    ];
  }

  const makeShape = (partial: Partial<ShapeLayer> & { name: string }): ShapeLayer => ({
    id: `shp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'shape',
    shapeKind: 'rect',
    fillMode: 'solid',
    fillColor: '#111827',
    fillColor2: '#1F2937',
    strokeColor: 'rgba(255,255,255,0.2)',
    strokeWidth: 0,
    radius: 24,
    x: CANVAS_W / 2,
    y: CANVAS_H / 2,
    w: 880,
    h: 220,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: 'none',
    shadowBlur: 0,
    visible: true,
    locked: false,
    ...partial,
  });

  const makeLogoSlotLayers = (x: number, y: number, w = 240, h = 96, darkBg = true): Array<ImageLayer | ShapeLayer | StickerTextLayer> => {
    if (options?.includeBrandLogo && brand.logoAssetId) {
      return [
        makeImg({
          assetId: brand.logoAssetId,
          name: brand.logoName ? `Logo · ${brand.logoName}` : 'Logo da Marca',
          x,
          y,
          w,
          h,
          shape: 'none',
          radius: 0,
        }),
      ];
    }
    return [
      makeShape({
        name: 'Espaço do Logo (editável)',
        shapeKind: 'pill',
        fillMode: 'outline',
        fillColor: 'transparent',
        strokeColor: darkBg ? 'rgba(255,255,255,0.38)' : 'rgba(15,23,42,0.35)',
        strokeWidth: 3,
        x,
        y,
        w,
        h,
      }),
      makeText({
        text: 'SEU LOGO AQUI',
        name: 'Indicação de Logo',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 22,
        fontWeight: 700,
        letterSpacing: 3,
        effect: 'clean',
        color: darkBg ? 'rgba(255,255,255,0.72)' : 'rgba(15,23,42,0.65)',
        shadowPreset: 'none',
        shadowBlur: 0,
        x,
        y,
        w: w - 20,
        h: 48,
      }),
    ];
  };

  if (tplId === 'treino-foco') {
    next.bg = '#090D18';
    next.filter.preset = 'studio-clean';
    next.filter.scrimBottom = 55;
    next.layers = [
      makeImg({ assetId: p3, name: 'Foto do Treino', x: 540, y: 740, w: 940, h: 1060, shape: 'none', radius: 36 }),
      makeShape({ name: 'Painel Inferiores', x: 540, y: 1470, w: 940, h: 420, fillColor: '#111827', opacity: 94, radius: 34, strokeColor: '#22C55E', strokeWidth: 3 }),
      makeText({ text: 'TREINO FOCO TOTAL', fontFamily: 'Oswald', fontSize: 66, fontWeight: 700, effect: 'clean', color: '#22C55E', align: 'left', x: 540, y: 1340, w: 840, h: 90 }),
      makeText({ text: '• Agachamento livre — 4×10\n• Leg press 45° — 4×12\n• Avanço alternado — 3×12', fontFamily: 'Plus Jakarta Sans', fontSize: 38, fontWeight: 600, effect: 'clean', color: '#F8FAFC', align: 'left', lineHeight: 1.45, x: 540, y: 1510, w: 840, h: 210 }),
      makeText({ text: brand.handle || '@seu.usuario', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#94A3B8', x: 540, y: 1765, w: 720, h: 60 }),
    ];
  } else if (tplId === 'ph-agenda-aberta') {
    next.bg = '#07111F';
    next.layers = [
      ...makeLogoSlotLayers(540, 210, 290, 88, true),
      makeText({ text: 'AGENDA ABERTA', fontFamily: 'Oswald', fontSize: 92, fontWeight: 700, effect: 'clean', color: '#FFFFFF', letterSpacing: 4, x: 540, y: 390, w: 920, h: 120 }),
      makeText({ text: 'TREINAMENTO PERSONALIZADO · HORÁRIOS DISPONÍVEIS', fontFamily: 'Plus Jakarta Sans', fontSize: 28, fontWeight: 700, effect: 'clean', color: '#10B981', letterSpacing: 2, x: 540, y: 490, w: 900, h: 64 }),
      makeShape({ name: 'Card Manhã', x: 540, y: 740, w: 880, h: 220, fillColor: '#0F1C30', radius: 28, strokeColor: '#10B981', strokeWidth: 3 }),
      makeText({ text: 'MANHÃ', fontFamily: 'Oswald', fontSize: 42, fontWeight: 700, effect: 'clean', color: '#10B981', align: 'left', x: 540, y: 690, w: 780, h: 60 }),
      makeText({ text: 'Informe os dias e horários disponíveis', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 600, effect: 'clean', color: '#F8FAFC', align: 'left', x: 540, y: 770, w: 780, h: 80 }),
      makeShape({ name: 'Card Tarde e Noite', x: 540, y: 1010, w: 880, h: 220, fillColor: '#0F1C30', radius: 28, strokeColor: 'rgba(255,255,255,0.22)', strokeWidth: 2 }),
      makeText({ text: 'TARDE & NOITE', fontFamily: 'Oswald', fontSize: 42, fontWeight: 700, effect: 'clean', color: '#FACC15', align: 'left', x: 540, y: 960, w: 780, h: 60 }),
      makeText({ text: 'Informe os horários disponíveis', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 600, effect: 'clean', color: '#F8FAFC', align: 'left', x: 540, y: 1040, w: 780, h: 80 }),
      makeShape({ name: 'Card Observação', x: 540, y: 1265, w: 880, h: 170, fillColor: '#13233A', radius: 24, strokeColor: 'rgba(16,185,129,0.4)', strokeWidth: 2 }),
      makeText({ text: 'Informe modalidade, local ou observações (editável)', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, effect: 'clean', color: '#E2E8F0', x: 540, y: 1265, w: 800, h: 90 }),
      makeShape({ name: 'Botão CTA', shapeKind: 'pill', x: 540, y: 1530, w: 760, h: 112, fillColor: '#10B981', radius: 56 }),
      makeText({ text: 'CHAME NO DIRECT OU WHATSAPP', fontFamily: 'Plus Jakarta Sans', fontSize: 34, fontWeight: 800, effect: 'clean', color: '#062016', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 1530, w: 720, h: 68 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#94A3B8', x: 540, y: 1730, w: 700, h: 60 }),
    ];
  } else if (tplId === 'ph-treino-dia') {
    next.bg = '#0B0F1A';
    next.filter.preset = 'studio-clean';
    next.layers = [
      makeImg({ assetId: p3, name: 'Foto Principal do Treino', x: 540, y: 690, w: 940, h: 860, shape: 'none', radius: 34 }),
      ...makeLogoSlotLayers(540, 190, 270, 82, true),
      makeShape({ name: 'Faixa Foco', shapeKind: 'pill', x: 540, y: 1140, w: 520, h: 74, fillColor: '#F59E0B', radius: 40 }),
      makeText({ text: 'TREINO DO DIA · SUPERIORES', fontFamily: 'Oswald', fontSize: 36, fontWeight: 700, effect: 'clean', color: '#0B0F1A', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 1140, w: 490, h: 54 }),
      makeShape({ name: 'Bloco Exercícios', x: 540, y: 1455, w: 940, h: 450, fillColor: '#111827', radius: 32, strokeColor: 'rgba(245,158,11,0.45)', strokeWidth: 3 }),
      makeText({
        text: '1. Supino inclinado — 4×10\n2. Remada curvada — 4×12\n3. Desenvolvimento — 3×12\n4. Tríceps corda + Rosca — 3×15',
        name: 'Lista de Exercícios',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 38,
        fontWeight: 600,
        effect: 'clean',
        color: '#F8FAFC',
        align: 'left',
        lineHeight: 1.5,
        x: 540,
        y: 1455,
        w: 840,
        h: 340,
      }),
      makeText({ text: 'Descanso: 60s a 90s · Ajuste a carga com segurança', fontFamily: 'Plus Jakarta Sans', fontSize: 26, fontWeight: 500, effect: 'clean', color: '#94A3B8', x: 540, y: 1755, w: 880, h: 58 }),
    ];
  } else if (tplId === 'ph-dica-exercicio') {
    next.bg = '#0A1020';
    next.layers = [
      ...makeLogoSlotLayers(540, 185, 270, 82, true),
      makeText({ text: 'DICA DE EXERCÍCIO', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 800, letterSpacing: 4, effect: 'clean', color: '#38BDF8', x: 540, y: 310, w: 800, h: 56 }),
      makeText({ text: 'EXECUÇÃO MAIS SEGURA NO AGACHAMENTO', fontFamily: 'Oswald', fontSize: 64, fontWeight: 700, effect: 'clean', color: '#FFFFFF', lineHeight: 1.12, x: 540, y: 430, w: 900, h: 170 }),
      makeImg({ assetId: p2, name: 'Foto do Exercício', x: 540, y: 880, w: 880, h: 640, shape: 'none', radius: 32 }),
      makeShape({ name: 'Card Pontos-Chave', x: 540, y: 1465, w: 880, h: 420, fillColor: '#0F172A', radius: 30, strokeColor: '#38BDF8', strokeWidth: 3 }),
      makeText({
        text: '✓  Pés firmes no chão e joelhos alinhados\n✓  Tronco estável durante toda a descida\n✓  Controle o ritmo antes de aumentar carga',
        name: 'Pontos de Atenção',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 35,
        fontWeight: 600,
        effect: 'clean',
        color: '#F1F5F9',
        align: 'left',
        lineHeight: 1.55,
        x: 540,
        y: 1465,
        w: 790,
        h: 320,
      }),
      makeText({ text: 'Salve para revisar antes do próximo treino', fontFamily: 'Plus Jakarta Sans', fontSize: 27, fontWeight: 600, effect: 'clean', color: '#7DD3FC', x: 540, y: 1755, w: 840, h: 56 }),
    ];
  } else if (tplId === 'ph-capa-educativa') {
    next.bg = '#070B16';
    next.layers = [
      makeImg({ assetId: p3, name: 'Foto de Fundo (editável)', x: 540, y: 960, w: 1080, h: 1920, opacity: 38 }),
      makeShape({ name: 'Moldura Editorial', fillMode: 'outline', fillColor: 'transparent', strokeColor: 'rgba(255,255,255,0.22)', strokeWidth: 3, radius: 36, x: 540, y: 960, w: 940, h: 1640 }),
      ...makeLogoSlotLayers(540, 260, 280, 86, true),
      makeShape({ name: 'Tag Tema', shapeKind: 'pill', x: 540, y: 660, w: 460, h: 72, fillColor: '#6366F1', radius: 36 }),
      makeText({ text: 'CONTEÚDO EDUCATIVO', fontFamily: 'Plus Jakarta Sans', fontSize: 28, fontWeight: 800, letterSpacing: 3, effect: 'clean', color: '#FFFFFF', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 660, w: 430, h: 50 }),
      makeText({ text: '3 ERROS QUE TRAVAM SUA EVOLUÇÃO NA MUSCULAÇÃO', fontFamily: 'Oswald', fontSize: 82, fontWeight: 700, effect: 'clean', color: '#FFFFFF', lineHeight: 1.12, x: 540, y: 980, w: 840, h: 380 }),
      makeShape({ name: 'Linha Divisória', shapeKind: 'line', x: 540, y: 1265, w: 280, h: 8, fillColor: '#6366F1', radius: 4 }),
      makeText({ text: 'Ajustes práticos de técnica, constância e descanso para treinar melhor toda semana.', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 500, effect: 'clean', color: '#CBD5E1', lineHeight: 1.4, x: 540, y: 1400, w: 780, h: 180 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 30, fontWeight: 600, effect: 'clean', color: '#A5B4FC', x: 540, y: 1675, w: 680, h: 60 }),
    ];
  } else if (tplId === 'ph-antes-depois') {
    next.bg = '#08101C';
    const baLayer: BeforeAfterLayer = {
      id: `ba_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'before-after',
      name: 'Comparativo Antes & Depois',
      beforeAssetId: p0,
      afterAssetId: p2,
      splitPercent: 50,
      orientation: 'vertical',
      beforeLabel: 'ANTES',
      afterLabel: 'DEPOIS',
      radius: 32,
      dividerColor: '#14B8A6',
      x: 540,
      y: 940,
      w: 920,
      h: 1020,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: 'soft',
      shadowBlur: 24,
      visible: true,
      locked: false,
    };
    next.layers = [
      ...makeLogoSlotLayers(540, 185, 270, 82, true),
      makeText({ text: 'EVOLUÇÃO REAL', fontFamily: 'Oswald', fontSize: 80, fontWeight: 700, effect: 'clean', color: '#FFFFFF', letterSpacing: 3, x: 540, y: 330, w: 880, h: 104 }),
      baLayer,
      makeShape({ name: 'Card Observação', x: 540, y: 1585, w: 920, h: 180, fillColor: '#0F1C2E', radius: 26, strokeColor: '#14B8A6', strokeWidth: 3 }),
      makeText({ text: 'Informe o período e observações · Troque as fotos antes e depois', fontFamily: 'Plus Jakarta Sans', fontSize: 31, fontWeight: 600, effect: 'clean', color: '#E2E8F0', lineHeight: 1.38, x: 540, y: 1585, w: 840, h: 120 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#5EEAD4', x: 540, y: 1755, w: 720, h: 56 }),
    ];
  } else if (tplId === 'ph-ranking-semanal') {
    next.bg = '#0B0F1A';
    next.layers = [
      ...makeLogoSlotLayers(540, 185, 270, 82, true),
      makeText({ text: 'RANKING SEMANAL', fontFamily: 'Oswald', fontSize: 84, fontWeight: 700, effect: 'clean', color: '#FFFFFF', letterSpacing: 3, x: 540, y: 335, w: 920, h: 110 }),
      makeText({ text: 'INFORME A SEMANA · EDIÇÃO 100% MANUAL', fontFamily: 'Plus Jakarta Sans', fontSize: 28, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#F97316', x: 540, y: 430, w: 880, h: 56 }),
      // 1º lugar (aceita mais de um nome na mesma posição)
      makeShape({ name: 'Linha 1º Lugar', x: 540, y: 640, w: 900, h: 190, fillColor: '#1F2937', radius: 26, strokeColor: '#FACC15', strokeWidth: 4 }),
      makeText({ text: '1º', name: 'Posição 1', fontFamily: 'Oswald', fontSize: 64, fontWeight: 700, effect: 'clean', color: '#FACC15', align: 'left', x: 185, y: 640, w: 120, h: 86 }),
      makeText({ text: 'Nome 1 / Nome 2', name: 'Nomes 1º Lugar', fontFamily: 'Plus Jakarta Sans', fontSize: 40, fontWeight: 700, effect: 'clean', color: '#FFFFFF', align: 'left', x: 500, y: 640, w: 460, h: 72 }),
      makeText({ text: 'Informe valor', name: 'Valor 1º Lugar', fontFamily: 'JetBrains Mono', fontSize: 30, fontWeight: 600, effect: 'clean', color: '#FDE047', align: 'right', x: 845, y: 640, w: 230, h: 64 }),
      // 2º lugar
      makeShape({ name: 'Linha 2º Lugar', x: 540, y: 870, w: 900, h: 180, fillColor: '#151E2E', radius: 26, strokeColor: '#94A3B8', strokeWidth: 3 }),
      makeText({ text: '2º', name: 'Posição 2', fontFamily: 'Oswald', fontSize: 60, fontWeight: 700, effect: 'clean', color: '#CBD5E1', align: 'left', x: 185, y: 870, w: 120, h: 82 }),
      makeText({ text: 'Informe o nome', name: 'Nomes 2º Lugar', fontFamily: 'Plus Jakarta Sans', fontSize: 38, fontWeight: 700, effect: 'clean', color: '#F8FAFC', align: 'left', x: 500, y: 870, w: 460, h: 70 }),
      makeText({ text: 'Informe valor', name: 'Valor 2º Lugar', fontFamily: 'JetBrains Mono', fontSize: 30, fontWeight: 600, effect: 'clean', color: '#CBD5E1', align: 'right', x: 845, y: 870, w: 230, h: 64 }),
      // 3º lugar (também exemplifica empate com mais de um nome)
      makeShape({ name: 'Linha 3º Lugar', x: 540, y: 1090, w: 900, h: 180, fillColor: '#151E2E', radius: 26, strokeColor: '#F97316', strokeWidth: 3 }),
      makeText({ text: '3º', name: 'Posição 3', fontFamily: 'Oswald', fontSize: 60, fontWeight: 700, effect: 'clean', color: '#FB923C', align: 'left', x: 185, y: 1090, w: 120, h: 82 }),
      makeText({ text: 'Nome 3 / Nome 4', name: 'Nomes 3º Lugar', fontFamily: 'Plus Jakarta Sans', fontSize: 38, fontWeight: 700, effect: 'clean', color: '#F8FAFC', align: 'left', x: 500, y: 1090, w: 460, h: 70 }),
      makeText({ text: 'Informe valor', name: 'Valor 3º Lugar', fontFamily: 'JetBrains Mono', fontSize: 30, fontWeight: 600, effect: 'clean', color: '#FDBA74', align: 'right', x: 845, y: 1090, w: 230, h: 64 }),
      // 4º lugar opcional
      makeShape({ name: 'Linha 4º Lugar', x: 540, y: 1310, w: 900, h: 165, fillColor: '#111827', radius: 24, strokeColor: 'rgba(255,255,255,0.16)', strokeWidth: 2 }),
      makeText({ text: '4º', name: 'Posição 4', fontFamily: 'Oswald', fontSize: 52, fontWeight: 700, effect: 'clean', color: '#94A3B8', align: 'left', x: 185, y: 1310, w: 120, h: 76 }),
      makeText({ text: 'Informe o nome (opcional)', name: 'Nomes 4º Lugar', fontFamily: 'Plus Jakarta Sans', fontSize: 34, fontWeight: 600, effect: 'clean', color: '#E2E8F0', align: 'left', x: 500, y: 1310, w: 460, h: 68 }),
      makeText({ text: 'Informe valor', name: 'Valor 4º Lugar', fontFamily: 'JetBrains Mono', fontSize: 28, fontWeight: 600, effect: 'clean', color: '#94A3B8', align: 'right', x: 845, y: 1310, w: 230, h: 60 }),
      makeText({ text: 'Edite posições, nomes (inclusive empates) e valores manualmente', fontFamily: 'Plus Jakarta Sans', fontSize: 26, fontWeight: 500, effect: 'clean', color: '#94A3B8', x: 540, y: 1565, w: 880, h: 64 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#FDBA74', x: 540, y: 1715, w: 720, h: 56 }),
    ];
  } else if (tplId === 'ph2-treino-dia-card') {
    next.bg = '#090D18';
    next.bgConfig = { mode: 'gradient', color1: '#14102B', color2: '#070A13', angle: 160, pattern: 'grid', patternColor: '#845EF7', patternOpacity: 10, patternScale: 110 };
    next.filter.preset = 'gym-premium';
    next.layers = [
      ...makeLogoSlotLayers(540, 175, 260, 80, true),
      makeImg({ assetId: p3, name: 'Foto do Treino', x: 540, y: 585, w: 920, h: 640, shape: 'none', radius: 34, fitMode: 'cover', borderWidth: 3, borderColor: 'rgba(132,94,247,0.55)', shadowPreset: 'float', shadowBlur: 32 }),
      makeShape({ name: 'Badge Treino', shapeKind: 'pill', x: 540, y: 925, w: 640, h: 74, fillColor: '#845EF7', radius: 38 }),
      makeText({ text: 'TREINO DO DIA · INFORME O GRUPO', fontFamily: 'Oswald', fontSize: 34, fontWeight: 700, effect: 'clean', color: '#FFFFFF', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 925, w: 590, maxWidth: 590, h: 50 }),
      makeShape({ name: 'Bloco A', x: 540, y: 1110, w: 900, h: 175, fillColor: '#111827', radius: 26, strokeColor: 'rgba(132,94,247,0.4)', strokeWidth: 2 }),
      makeText({ text: 'BLOCO 1 · AQUECIMENTO / ATIVAÇÃO\nInforme os exercícios e séries', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'left', lineHeight: 1.4, effect: 'clean', color: '#F8FAFC', x: 540, y: 1110, w: 820, maxWidth: 820, h: 120 }),
      makeShape({ name: 'Bloco B', x: 540, y: 1320, w: 900, h: 175, fillColor: '#111827', radius: 26, strokeColor: 'rgba(56,189,248,0.35)', strokeWidth: 2 }),
      makeText({ text: 'BLOCO 2 · PARTE PRINCIPAL\nInforme os exercícios, séries e descanso', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'left', lineHeight: 1.4, effect: 'clean', color: '#F8FAFC', x: 540, y: 1320, w: 820, maxWidth: 820, h: 120 }),
      makeShape({ name: 'Bloco C', x: 540, y: 1530, w: 900, h: 160, fillColor: '#0F172A', radius: 26, strokeColor: 'rgba(255,255,255,0.16)', strokeWidth: 2 }),
      makeText({ text: 'OBSERVAÇÕES DO DIA\nInforme ritmo, carga ou foco técnico', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 500, align: 'left', lineHeight: 1.4, effect: 'clean', color: '#CBD5E1', x: 540, y: 1530, w: 820, maxWidth: 820, h: 110 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#C4B5FD', x: 540, y: 1730, w: 720, maxWidth: 720, h: 56 }),
    ];
  } else if (tplId === 'ph2-exercicio-destaque') {
    next.bg = '#071310';
    next.bgConfig = { mode: 'gradient', color1: '#0A1F18', color2: '#070B12', angle: 180, pattern: 'dots', patternColor: '#22C55E', patternOpacity: 10, patternScale: 100 };
    next.filter.preset = 'gym-natural';
    next.layers = [
      ...makeLogoSlotLayers(540, 165, 260, 80, true),
      makeText({ text: 'EXERCÍCIO EM DESTAQUE', fontFamily: 'Plus Jakarta Sans', fontSize: 28, fontWeight: 800, letterSpacing: 4, effect: 'clean', color: '#4ADE80', x: 540, y: 270, w: 860, maxWidth: 860, h: 50 }),
      makeText({ text: 'INFORME O NOME DO EXERCÍCIO', fontFamily: 'Oswald', fontSize: 64, fontWeight: 700, effect: 'clean', color: '#FFFFFF', lineHeight: 1.12, x: 540, y: 390, w: 900, maxWidth: 900, h: 145 }),
      makeImg({ assetId: p2, name: 'Foto do Movimento (Foto inteira)', x: 540, y: 865, w: 920, h: 680, shape: 'none', radius: 30, fitMode: 'contain', letterboxMode: 'blur', borderWidth: 3, borderColor: 'rgba(74,222,128,0.45)', shadowPreset: 'soft', shadowBlur: 24 }),
      makeShape({ name: 'Card Técnico', x: 540, y: 1465, w: 920, h: 370, fillColor: '#0D1B18', radius: 28, strokeColor: '#22C55E', strokeWidth: 3 }),
      makeText({ text: 'FOCO MUSCULAR: Informe o grupamento\nPOSTURA: Informe o alinhamento principal\nCONTROLE: Informe cadência ou amplitude', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'left', lineHeight: 1.55, effect: 'clean', color: '#ECFDF5', x: 540, y: 1465, w: 830, maxWidth: 830, h: 280 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#86EFAC', x: 540, y: 1745, w: 720, maxWidth: 720, h: 56 }),
    ];
  } else if (tplId === 'ph2-dica-execucao') {
    next.bg = '#08101E';
    next.bgConfig = { mode: 'gradient', color1: '#0D1B33', color2: '#070B14', angle: 165, pattern: 'none', patternOpacity: 12, patternScale: 100 };
    next.layers = [
      ...makeLogoSlotLayers(540, 170, 260, 80, true),
      makeText({ text: 'DICA DE EXECUÇÃO', fontFamily: 'Oswald', fontSize: 78, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#FFFFFF', x: 540, y: 315, w: 920, maxWidth: 920, h: 100 }),
      makeImg({ assetId: p3, name: 'Foto da Execução', x: 540, y: 740, w: 900, h: 640, shape: 'none', radius: 30, fitMode: 'cover', shadowPreset: 'soft', shadowBlur: 24 }),
      makeShape({ name: 'Card Evite', x: 305, y: 1365, w: 430, h: 430, fillColor: '#1E1118', radius: 28, strokeColor: '#F43F5E', strokeWidth: 3 }),
      makeText({ text: 'EVITE', fontFamily: 'Oswald', fontSize: 44, fontWeight: 700, effect: 'clean', color: '#FB7185', x: 305, y: 1215, w: 360, maxWidth: 360, h: 60 }),
      makeText({ text: 'Descreva o erro mais comum neste movimento', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 600, lineHeight: 1.4, effect: 'clean', color: '#FFE4E6', x: 305, y: 1395, w: 350, maxWidth: 350, h: 240 }),
      makeShape({ name: 'Card Ajuste', x: 775, y: 1365, w: 430, h: 430, fillColor: '#0D1F1B', radius: 28, strokeColor: '#10B981', strokeWidth: 3 }),
      makeText({ text: 'AJUSTE', fontFamily: 'Oswald', fontSize: 44, fontWeight: 700, effect: 'clean', color: '#34D399', x: 775, y: 1215, w: 360, maxWidth: 360, h: 60 }),
      makeText({ text: 'Descreva o ajuste técnico recomendado', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 600, lineHeight: 1.4, effect: 'clean', color: '#D1FAE5', x: 775, y: 1395, w: 350, maxWidth: 350, h: 240 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#7DD3FC', x: 540, y: 1720, w: 720, maxWidth: 720, h: 56 }),
    ];
  } else if (tplId === 'ph2-capa-carrossel') {
    next.bg = '#070B16';
    next.bgConfig = { mode: 'gradient', color1: '#1E1B4B', color2: '#070A13', angle: 145, pattern: 'grid', patternColor: '#818CF8', patternOpacity: 12, patternScale: 100 };
    next.layers = [
      makeImg({ assetId: p3, name: 'Foto de Fundo (opcional)', x: 540, y: 960, w: 1080, h: 1920, opacity: 30, fitMode: 'cover' }),
      makeShape({ name: 'Moldura Capa', fillMode: 'outline', fillColor: 'transparent', strokeColor: 'rgba(165,180,252,0.35)', strokeWidth: 3, radius: 34, x: 540, y: 960, w: 940, h: 1620 }),
      ...makeLogoSlotLayers(540, 255, 270, 84, true),
      makeShape({ name: 'Selo Carrossel', shapeKind: 'pill', x: 540, y: 540, w: 460, h: 72, fillColor: '#6366F1', radius: 36 }),
      makeText({ text: 'GUIA PRÁTICO · CARROSSEL', fontFamily: 'Plus Jakarta Sans', fontSize: 27, fontWeight: 800, letterSpacing: 3, effect: 'clean', color: '#FFFFFF', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 540, w: 430, h: 48 }),
      makeText({ text: 'TÍTULO PRINCIPAL DO SEU CONTEÚDO EDUCATIVO', fontFamily: 'Oswald', fontSize: 88, fontWeight: 700, lineHeight: 1.08, effect: 'clean', color: '#FFFFFF', x: 540, y: 900, w: 860, h: 420 }),
      makeText({ text: 'Subtítulo curto explicando o que o aluno vai aprender nos próximos slides.', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 500, lineHeight: 1.4, effect: 'clean', color: '#CBD5E1', x: 540, y: 1280, w: 800, h: 180 }),
      makeShape({ name: 'Botão Arraste', shapeKind: 'pill', x: 540, y: 1525, w: 420, h: 86, fillColor: '#FFFFFF', radius: 44 }),
      makeText({ text: 'ARRASTE PARA O LADO →', fontFamily: 'Plus Jakarta Sans', fontSize: 28, fontWeight: 800, effect: 'clean', color: '#0F172A', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 1525, w: 390, h: 52 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#A5B4FC', x: 540, y: 1690, w: 680, h: 56 }),
    ];
  } else if (tplId === 'ph2-mito-verdade') {
    next.bg = '#0D0E18';
    next.bgConfig = { mode: 'gradient', color1: '#1F1124', color2: '#0B0F1A', angle: 135, pattern: 'dots', patternColor: '#F43F5E', patternOpacity: 10, patternScale: 100 };
    next.layers = [
      ...makeLogoSlotLayers(540, 210, 260, 80, true),
      makeShape({ name: 'Selo Mito', shapeKind: 'pill', x: 350, y: 410, w: 310, h: 78, fillColor: '#F43F5E', radius: 40 }),
      makeText({ text: 'MITO', fontFamily: 'Oswald', fontSize: 42, fontWeight: 700, effect: 'clean', color: '#FFFFFF', shadowPreset: 'none', shadowBlur: 0, x: 350, y: 410, w: 260, h: 56 }),
      makeShape({ name: 'Selo Verdade', shapeKind: 'pill', x: 730, y: 410, w: 310, h: 78, fillColor: '#10B981', radius: 40 }),
      makeText({ text: 'VERDADE', fontFamily: 'Oswald', fontSize: 42, fontWeight: 700, effect: 'clean', color: '#052E16', shadowPreset: 'none', shadowBlur: 0, x: 730, y: 410, w: 260, h: 56 }),
      makeShape({ name: 'Card Afirmação', x: 540, y: 810, w: 900, h: 470, fillColor: '#131A2E', radius: 34, strokeColor: 'rgba(255,255,255,0.18)', strokeWidth: 3, shadowPreset: 'float', shadowBlur: 32 }),
      makeText({ text: '“Escreva aqui a afirmação ou dúvida comum sobre treino ou saúde.”', fontFamily: 'Plus Jakarta Sans', fontSize: 48, fontWeight: 800, lineHeight: 1.3, effect: 'clean', color: '#FFFFFF', x: 540, y: 810, w: 800, h: 320 }),
      makeShape({ name: 'Card Explicação', x: 540, y: 1340, w: 900, h: 360, fillColor: '#111827', radius: 30, strokeColor: '#F43F5E', strokeWidth: 3 }),
      makeText({ text: 'RESPOSTA: Informe se é Mito ou Verdade e explique o porquê de forma clara e direta.', fontFamily: 'Plus Jakarta Sans', fontSize: 34, fontWeight: 600, align: 'left', lineHeight: 1.45, effect: 'clean', color: '#E2E8F0', x: 540, y: 1340, w: 810, h: 260 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#FDA4AF', x: 540, y: 1690, w: 720, h: 56 }),
    ];
  } else if (tplId === 'ph2-tres-dicas') {
    next.bg = '#0B0F1A';
    next.bgConfig = { mode: 'gradient', color1: '#1D1238', color2: '#080C17', angle: 170, pattern: 'none', patternOpacity: 10, patternScale: 100 };
    next.layers = [
      ...makeLogoSlotLayers(540, 185, 260, 80, true),
      makeText({ text: '3 DICAS PRÁTICAS', fontFamily: 'Oswald', fontSize: 82, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#FFFFFF', x: 540, y: 335, w: 920, h: 105 }),
      makeText({ text: 'INFORME O TEMA PRINCIPAL', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 700, letterSpacing: 3, effect: 'clean', color: '#C084FC', x: 540, y: 430, w: 860, h: 56 }),
      makeShape({ name: 'Card Dica 1', x: 540, y: 690, w: 900, h: 250, fillColor: '#131A2E', radius: 28, strokeColor: '#A855F7', strokeWidth: 3 }),
      makeText({ text: '01', fontFamily: 'Oswald', fontSize: 72, fontWeight: 700, align: 'left', effect: 'clean', color: '#C084FC', x: 185, y: 690, w: 120, h: 90 }),
      makeText({ text: 'DICA 1 · Informe o título\nExplique o primeiro ponto prático.', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.4, effect: 'clean', color: '#F8FAFC', x: 585, y: 690, w: 660, h: 170 }),
      makeShape({ name: 'Card Dica 2', x: 540, y: 1000, w: 900, h: 250, fillColor: '#131A2E', radius: 28, strokeColor: 'rgba(168,85,247,0.45)', strokeWidth: 2 }),
      makeText({ text: '02', fontFamily: 'Oswald', fontSize: 72, fontWeight: 700, align: 'left', effect: 'clean', color: '#C084FC', x: 185, y: 1000, w: 120, h: 90 }),
      makeText({ text: 'DICA 2 · Informe o título\nExplique o segundo ponto prático.', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.4, effect: 'clean', color: '#F8FAFC', x: 585, y: 1000, w: 660, h: 170 }),
      makeShape({ name: 'Card Dica 3', x: 540, y: 1310, w: 900, h: 250, fillColor: '#131A2E', radius: 28, strokeColor: 'rgba(168,85,247,0.45)', strokeWidth: 2 }),
      makeText({ text: '03', fontFamily: 'Oswald', fontSize: 72, fontWeight: 700, align: 'left', effect: 'clean', color: '#C084FC', x: 185, y: 1310, w: 120, h: 90 }),
      makeText({ text: 'DICA 3 · Informe o título\nExplique o terceiro ponto prático.', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.4, effect: 'clean', color: '#F8FAFC', x: 585, y: 1310, w: 660, h: 170 }),
      makeText({ text: 'Salve para consultar depois · ' + (brand.handle || '@phpersonalmg'), fontFamily: 'JetBrains Mono', fontSize: 26, effect: 'clean', color: '#CBD5E1', x: 540, y: 1650, w: 860, h: 56 }),
    ];
  } else if (tplId === 'ph2-resumo-pesquisa') {
    next.bg = '#070F1C';
    next.bgConfig = { mode: 'gradient', color1: '#0C1E35', color2: '#060A12', angle: 180, pattern: 'grid', patternColor: '#38BDF8', patternOpacity: 10, patternScale: 120 };
    next.layers = [
      ...makeLogoSlotLayers(540, 185, 260, 80, true),
      makeShape({ name: 'Tag Ciência', shapeKind: 'pill', x: 540, y: 315, w: 460, h: 66, fillColor: '#0EA5E9', radius: 34 }),
      makeText({ text: 'CIÊNCIA NA PRÁTICA', fontFamily: 'Plus Jakarta Sans', fontSize: 27, fontWeight: 800, letterSpacing: 3, effect: 'clean', color: '#04121F', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 315, w: 420, h: 46 }),
      makeText({ text: 'RESUMO DE PESQUISA', fontFamily: 'Oswald', fontSize: 74, fontWeight: 700, effect: 'clean', color: '#FFFFFF', x: 540, y: 445, w: 920, h: 96 }),
      makeShape({ name: 'Card Tema', x: 540, y: 730, w: 900, h: 280, fillColor: '#0E1A2B', radius: 28, strokeColor: 'rgba(56,189,248,0.4)', strokeWidth: 2 }),
      makeText({ text: 'O QUE FOI INVESTIGADO\nInforme o tema, autor ou ano do estudo analisado.', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.45, effect: 'clean', color: '#F1F5F9', x: 540, y: 730, w: 820, h: 200 }),
      makeShape({ name: 'Card Achado', x: 540, y: 1070, w: 900, h: 280, fillColor: '#0E1A2B', radius: 28, strokeColor: 'rgba(56,189,248,0.4)', strokeWidth: 2 }),
      makeText({ text: 'PRINCIPAIS ACHADOS\nInforme o resultado observado sem exageros.', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.45, effect: 'clean', color: '#F1F5F9', x: 540, y: 1070, w: 820, h: 200 }),
      makeShape({ name: 'Card Aplicação', x: 540, y: 1410, w: 900, h: 280, fillColor: '#0A2233', radius: 28, strokeColor: '#38BDF8', strokeWidth: 3 }),
      makeText({ text: 'COMO APLICAR NO TREINO\nInforme a recomendação prática para o dia a dia.', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 700, align: 'left', lineHeight: 1.45, effect: 'clean', color: '#E0F2FE', x: 540, y: 1410, w: 820, h: 200 }),
      makeText({ text: 'Referência: Informe a fonte · ' + (brand.handle || '@phpersonalmg'), fontFamily: 'JetBrains Mono', fontSize: 24, effect: 'clean', color: '#7DD3FC', x: 540, y: 1690, w: 880, h: 54 }),
    ];
  } else if (tplId === 'ph2-agenda-aberta-feed') {
    next.bg = '#071419';
    next.bgConfig = { mode: 'gradient', color1: '#0A2629', color2: '#060C12', angle: 160, pattern: 'dots', patternColor: '#10B981', patternOpacity: 10, patternScale: 100 };
    next.layers = [
      ...makeLogoSlotLayers(540, 200, 270, 82, true),
      makeText({ text: 'AGENDA ABERTA', fontFamily: 'Oswald', fontSize: 88, fontWeight: 700, letterSpacing: 3, effect: 'clean', color: '#FFFFFF', x: 540, y: 365, w: 900, h: 110 }),
      makeText({ text: 'CONSULTORIA & ACOMPANHAMENTO · INFORME O MÊS', fontFamily: 'Plus Jakarta Sans', fontSize: 27, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#34D399', x: 540, y: 460, w: 900, h: 56 }),
      makeShape({ name: 'Card Presencial', x: 540, y: 740, w: 880, h: 270, fillColor: '#0D2126', radius: 30, strokeColor: '#10B981', strokeWidth: 3 }),
      makeText({ text: 'ATENDIMENTO PRESENCIAL\nInforme os horários disponíveis e região.', fontFamily: 'Plus Jakarta Sans', fontSize: 35, fontWeight: 600, align: 'left', lineHeight: 1.45, effect: 'clean', color: '#ECFDF5', x: 540, y: 740, w: 790, h: 185 }),
      makeShape({ name: 'Card Online', x: 540, y: 1070, w: 880, h: 270, fillColor: '#0D2126', radius: 30, strokeColor: 'rgba(255,255,255,0.2)', strokeWidth: 2 }),
      makeText({ text: 'CONSULTORIA ONLINE\nInforme como funciona o início e acompanhamento.', fontFamily: 'Plus Jakarta Sans', fontSize: 35, fontWeight: 600, align: 'left', lineHeight: 1.45, effect: 'clean', color: '#F1F5F9', x: 540, y: 1070, w: 790, h: 185 }),
      makeShape({ name: 'Botão Contato', shapeKind: 'pill', x: 540, y: 1445, w: 760, h: 112, fillColor: '#10B981', radius: 56 }),
      makeText({ text: 'ENVIE MENSAGEM PARA CONSULTAR DISPONIBILIDADE', fontFamily: 'Plus Jakarta Sans', fontSize: 27, fontWeight: 800, effect: 'clean', color: '#052E16', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 1445, w: 720, h: 64 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#6EE7B7', x: 540, y: 1680, w: 720, h: 56 }),
    ];
  } else if (tplId === 'ph2-apresentacao-consultoria') {
    next.bg = '#0B091A';
    next.bgConfig = { mode: 'gradient', color1: '#1E1142', color2: '#080B14', angle: 165, pattern: 'mesh', patternColor: '#845EF7', patternOpacity: 14, patternScale: 100 };
    next.filter.preset = 'gym-luz-roxa';
    next.layers = [
      ...makeLogoSlotLayers(540, 175, 270, 82, true),
      makeImg({ assetId: p1, name: 'Foto do Profissional', x: 540, y: 565, w: 540, h: 540, shape: 'circle', radius: 270, fitMode: 'cover', borderWidth: 6, borderColor: '#845EF7', shadowPreset: 'glow', shadowBlur: 32, shadowColor: '#845EF7' }),
      makeText({ text: 'CONSULTORIA PH PERSONAL', fontFamily: 'Oswald', fontSize: 70, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#FFFFFF', x: 540, y: 940, w: 920, h: 96 }),
      makeText({ text: 'INFORME SUA ESPECIALIDADE E CREF (OPCIONAL)', fontFamily: 'Plus Jakarta Sans', fontSize: 27, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#C4B5FD', x: 540, y: 1030, w: 880, h: 54 }),
      makeShape({ name: 'Card Pilares', x: 540, y: 1320, w: 900, h: 390, fillColor: '#12172B', radius: 30, strokeColor: 'rgba(132,94,247,0.55)', strokeWidth: 3 }),
      makeText({ text: '• Treino planejado conforme sua rotina\n• Acompanhamento técnico de execução\n• Ajustes periódicos conforme sua evolução', fontFamily: 'Plus Jakarta Sans', fontSize: 34, fontWeight: 600, align: 'left', lineHeight: 1.55, effect: 'clean', color: '#F8FAFC', x: 540, y: 1320, w: 810, h: 290 }),
      makeShape({ name: 'CTA Consultoria', shapeKind: 'pill', x: 540, y: 1615, w: 720, h: 98, fillColor: '#845EF7', radius: 50 }),
      makeText({ text: 'SAIBA COMO FUNCIONA NO DIRECT', fontFamily: 'Plus Jakarta Sans', fontSize: 31, fontWeight: 800, effect: 'clean', color: '#FFFFFF', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 1615, w: 680, h: 56 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#DDD6FE', x: 540, y: 1755, w: 700, h: 52 }),
    ];
  } else if (tplId === 'ph2-faq-duvidas') {
    next.bg = '#0B0F1A';
    next.bgConfig = { mode: 'gradient', color1: '#1C1917', color2: '#090D18', angle: 170, pattern: 'none', patternOpacity: 10, patternScale: 100 };
    next.layers = [
      ...makeLogoSlotLayers(540, 180, 260, 80, true),
      makeText({ text: 'PERGUNTAS FREQUENTES', fontFamily: 'Oswald', fontSize: 76, fontWeight: 700, effect: 'clean', color: '#FFFFFF', x: 540, y: 325, w: 920, h: 100 }),
      makeText({ text: 'TIRE SUAS DÚVIDAS SOBRE A CONSULTORIA', fontFamily: 'Plus Jakarta Sans', fontSize: 27, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#FBBF24', x: 540, y: 415, w: 880, h: 52 }),
      makeShape({ name: 'FAQ 1', x: 540, y: 675, w: 900, h: 270, fillColor: '#141B2D', radius: 26, strokeColor: '#F59E0B', strokeWidth: 3 }),
      makeText({ text: 'P: Informe a primeira dúvida comum?\nR: Escreva aqui uma resposta direta e objetiva.', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'left', lineHeight: 1.45, effect: 'clean', color: '#F8FAFC', x: 540, y: 675, w: 820, h: 195 }),
      makeShape({ name: 'FAQ 2', x: 540, y: 1005, w: 900, h: 270, fillColor: '#141B2D', radius: 26, strokeColor: 'rgba(245,158,11,0.4)', strokeWidth: 2 }),
      makeText({ text: 'P: Informe a segunda dúvida comum?\nR: Escreva aqui uma resposta direta e objetiva.', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'left', lineHeight: 1.45, effect: 'clean', color: '#F8FAFC', x: 540, y: 1005, w: 820, h: 195 }),
      makeShape({ name: 'FAQ 3', x: 540, y: 1335, w: 900, h: 270, fillColor: '#141B2D', radius: 26, strokeColor: 'rgba(245,158,11,0.4)', strokeWidth: 2 }),
      makeText({ text: 'P: Informe a terceira dúvida comum?\nR: Escreva aqui uma resposta direta e objetiva.', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'left', lineHeight: 1.45, effect: 'clean', color: '#F8FAFC', x: 540, y: 1335, w: 820, h: 195 }),
      makeText({ text: 'Ficou com outra dúvida? Envie mensagem · ' + (brand.handle || '@phpersonalmg'), fontFamily: 'JetBrains Mono', fontSize: 24, effect: 'clean', color: '#FDE68A', x: 540, y: 1665, w: 880, h: 56 }),
    ];
  } else if (tplId === 'ph2-antes-depois-feed') {
    next.bg = '#071318';
    next.filter.preset = 'gym-antes-depois';
    const baFeed: BeforeAfterLayer = {
      id: `ba_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      type: 'before-after',
      name: 'Comparativo Antes & Depois',
      beforeAssetId: p0,
      afterAssetId: p2,
      splitPercent: 50,
      orientation: 'vertical',
      beforeLabel: 'ANTES',
      afterLabel: 'DEPOIS',
      radius: 30,
      dividerColor: '#14B8A6',
      x: 540,
      y: 920,
      w: 920,
      h: 960,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: 'soft',
      shadowBlur: 24,
      visible: true,
      locked: false,
    };
    next.layers = [
      ...makeLogoSlotLayers(540, 175, 260, 80, true),
      makeText({ text: 'EVOLUÇÃO & CONSTÂNCIA', fontFamily: 'Oswald', fontSize: 74, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#FFFFFF', x: 540, y: 315, w: 920, h: 96 }),
      baFeed,
      makeShape({ name: 'Card Contexto', x: 540, y: 1555, w: 920, h: 190, fillColor: '#0E1F28', radius: 26, strokeColor: '#14B8A6', strokeWidth: 3 }),
      makeText({ text: 'Informe o período e contexto · Troque as fotos Antes e Depois individualmente', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 600, lineHeight: 1.4, effect: 'clean', color: '#CCFBF1', x: 540, y: 1555, w: 840, h: 120 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 27, effect: 'clean', color: '#5EEAD4', x: 540, y: 1740, w: 720, h: 52 }),
    ];
  } else if (tplId === 'ph2-depoimento-aluno') {
    next.bg = '#0E0A1A';
    next.bgConfig = { mode: 'gradient', color1: '#2A1138', color2: '#090D18', angle: 145, pattern: 'noise-fine', patternColor: '#EC4899', patternOpacity: 12, patternScale: 100 };
    next.layers = [
      ...makeLogoSlotLayers(540, 200, 260, 80, true),
      makeText({ text: 'RELATO DE QUEM TREINA', fontFamily: 'Plus Jakarta Sans', fontSize: 28, fontWeight: 800, letterSpacing: 4, effect: 'clean', color: '#F472B6', x: 540, y: 345, w: 860, h: 54 }),
      makeShape({ name: 'Card Depoimento', x: 540, y: 940, w: 900, h: 860, fillColor: '#151226', radius: 36, strokeColor: 'rgba(236,72,153,0.45)', strokeWidth: 3, shadowPreset: 'float', shadowBlur: 34 }),
      makeText({ text: '“', fontFamily: 'Playfair Display', fontSize: 160, fontWeight: 700, effect: 'clean', color: '#EC4899', x: 205, y: 615, w: 160, h: 140 }),
      makeText({ text: 'Insira aqui o relato real autorizado pelo aluno sobre a rotina, evolução ou atendimento.', fontFamily: 'Plus Jakarta Sans', fontSize: 44, fontWeight: 600, align: 'left', lineHeight: 1.42, effect: 'clean', color: '#FFFFFF', x: 540, y: 930, w: 780, h: 420 }),
      makeShape({ name: 'Linha Assinatura', shapeKind: 'line', x: 280, y: 1215, w: 240, h: 6, fillColor: '#EC4899', radius: 3 }),
      makeText({ text: 'Informe o nome (ou iniciais) · Modalidade', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 700, align: 'left', effect: 'clean', color: '#FBCFE8', x: 540, y: 1280, w: 780, h: 64 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#CBD5E1', x: 540, y: 1620, w: 720, h: 56 }),
    ];
  } else if (tplId === 'ph2-ranking-frequencia') {
    next.bg = '#0B0F1A';
    next.bgConfig = { mode: 'gradient', color1: '#1E1B12', color2: '#090D18', angle: 170, pattern: 'grid', patternColor: '#F59E0B', patternOpacity: 10, patternScale: 100 };
    next.layers = [
      ...makeLogoSlotLayers(540, 175, 260, 80, true),
      makeText({ text: 'RANKING DE FREQUÊNCIA', fontFamily: 'Oswald', fontSize: 80, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#FFFFFF', x: 540, y: 315, w: 940, h: 100 }),
      makeText({ text: 'INFORME A SEMANA OU MÊS · EDIÇÃO MANUAL', fontFamily: 'Plus Jakarta Sans', fontSize: 27, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#FBBF24', x: 540, y: 410, w: 900, h: 52 }),
      makeShape({ name: 'Frequência 1º', x: 540, y: 620, w: 900, h: 185, fillColor: '#1E2433', radius: 26, strokeColor: '#FACC15', strokeWidth: 4 }),
      makeText({ text: '1º', fontFamily: 'Oswald', fontSize: 64, fontWeight: 700, align: 'left', effect: 'clean', color: '#FACC15', x: 180, y: 620, w: 120, h: 86 }),
      makeText({ text: 'Informe o nome / Empate', fontFamily: 'Plus Jakarta Sans', fontSize: 38, fontWeight: 700, align: 'left', effect: 'clean', color: '#FFFFFF', x: 495, y: 620, w: 460, h: 70 }),
      makeText({ text: 'Informe treinos', fontFamily: 'JetBrains Mono', fontSize: 28, fontWeight: 600, align: 'right', effect: 'clean', color: '#FDE047', x: 845, y: 620, w: 235, h: 60 }),
      makeShape({ name: 'Frequência 2º', x: 540, y: 845, w: 900, h: 180, fillColor: '#141B2B', radius: 26, strokeColor: '#94A3B8', strokeWidth: 3 }),
      makeText({ text: '2º', fontFamily: 'Oswald', fontSize: 60, fontWeight: 700, align: 'left', effect: 'clean', color: '#CBD5E1', x: 180, y: 845, w: 120, h: 82 }),
      makeText({ text: 'Informe o nome', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 700, align: 'left', effect: 'clean', color: '#F8FAFC', x: 495, y: 845, w: 460, h: 68 }),
      makeText({ text: 'Informe treinos', fontFamily: 'JetBrains Mono', fontSize: 28, fontWeight: 600, align: 'right', effect: 'clean', color: '#CBD5E1', x: 845, y: 845, w: 235, h: 60 }),
      makeShape({ name: 'Frequência 3º', x: 540, y: 1065, w: 900, h: 180, fillColor: '#141B2B', radius: 26, strokeColor: '#F97316', strokeWidth: 3 }),
      makeText({ text: '3º', fontFamily: 'Oswald', fontSize: 60, fontWeight: 700, align: 'left', effect: 'clean', color: '#FB923C', x: 180, y: 1065, w: 120, h: 82 }),
      makeText({ text: 'Informe o nome / Empate', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 700, align: 'left', effect: 'clean', color: '#F8FAFC', x: 495, y: 1065, w: 460, h: 68 }),
      makeText({ text: 'Informe treinos', fontFamily: 'JetBrains Mono', fontSize: 28, fontWeight: 600, align: 'right', effect: 'clean', color: '#FDBA74', x: 845, y: 1065, w: 235, h: 60 }),
      makeShape({ name: 'Frequência 4º', x: 540, y: 1285, w: 900, h: 165, fillColor: '#111827', radius: 24, strokeColor: 'rgba(255,255,255,0.16)', strokeWidth: 2 }),
      makeText({ text: '4º', fontFamily: 'Oswald', fontSize: 52, fontWeight: 700, align: 'left', effect: 'clean', color: '#94A3B8', x: 180, y: 1285, w: 120, h: 74 }),
      makeText({ text: 'Informe o nome (opcional)', fontFamily: 'Plus Jakarta Sans', fontSize: 34, fontWeight: 600, align: 'left', effect: 'clean', color: '#E2E8F0', x: 495, y: 1285, w: 460, h: 64 }),
      makeText({ text: 'Informe treinos', fontFamily: 'JetBrains Mono', fontSize: 27, fontWeight: 600, align: 'right', effect: 'clean', color: '#94A3B8', x: 845, y: 1285, w: 235, h: 58 }),
      makeText({ text: 'Preencha manualmente · Aceita vários nomes na mesma posição', fontFamily: 'Plus Jakarta Sans', fontSize: 26, fontWeight: 500, effect: 'clean', color: '#94A3B8', x: 540, y: 1545, w: 880, h: 60 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#FDE68A', x: 540, y: 1715, w: 720, h: 56 }),
    ];
  } else if (tplId === 'ph2-ranking-tonelagem') {
    next.bg = '#110B14';
    next.bgConfig = { mode: 'gradient', color1: '#291018', color2: '#090D18', angle: 165, pattern: 'stripes', patternColor: '#EF4444', patternOpacity: 8, patternScale: 100 };
    next.layers = [
      ...makeLogoSlotLayers(540, 175, 260, 80, true),
      makeText({ text: 'RANKING DE TONELAGEM', fontFamily: 'Oswald', fontSize: 78, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#FFFFFF', x: 540, y: 315, w: 940, h: 100 }),
      makeText({ text: 'INFORME A SEMANA · VOLUME TOTAL (MANUAL)', fontFamily: 'Plus Jakarta Sans', fontSize: 27, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#F87171', x: 540, y: 410, w: 900, h: 52 }),
      makeShape({ name: 'Tonelagem 1º', x: 540, y: 635, w: 900, h: 195, fillColor: '#21131B', radius: 26, strokeColor: '#EF4444', strokeWidth: 4 }),
      makeText({ text: '1º', fontFamily: 'Oswald', fontSize: 66, fontWeight: 700, align: 'left', effect: 'clean', color: '#FCA5A5', x: 180, y: 635, w: 120, h: 86 }),
      makeText({ text: 'Informe o nome / Empate', fontFamily: 'Plus Jakarta Sans', fontSize: 38, fontWeight: 700, align: 'left', effect: 'clean', color: '#FFFFFF', x: 495, y: 635, w: 460, h: 70 }),
      makeText({ text: 'Informe kg', fontFamily: 'JetBrains Mono', fontSize: 30, fontWeight: 700, align: 'right', effect: 'clean', color: '#FCA5A5', x: 845, y: 635, w: 235, h: 64 }),
      makeShape({ name: 'Tonelagem 2º', x: 540, y: 870, w: 900, h: 185, fillColor: '#161422', radius: 26, strokeColor: 'rgba(248,113,113,0.45)', strokeWidth: 3 }),
      makeText({ text: '2º', fontFamily: 'Oswald', fontSize: 60, fontWeight: 700, align: 'left', effect: 'clean', color: '#E2E8F0', x: 180, y: 870, w: 120, h: 82 }),
      makeText({ text: 'Informe o nome', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 700, align: 'left', effect: 'clean', color: '#F8FAFC', x: 495, y: 870, w: 460, h: 68 }),
      makeText({ text: 'Informe kg', fontFamily: 'JetBrains Mono', fontSize: 29, fontWeight: 600, align: 'right', effect: 'clean', color: '#CBD5E1', x: 845, y: 870, w: 235, h: 60 }),
      makeShape({ name: 'Tonelagem 3º', x: 540, y: 1095, w: 900, h: 185, fillColor: '#161422', radius: 26, strokeColor: 'rgba(255,255,255,0.18)', strokeWidth: 2 }),
      makeText({ text: '3º', fontFamily: 'Oswald', fontSize: 60, fontWeight: 700, align: 'left', effect: 'clean', color: '#CBD5E1', x: 180, y: 1095, w: 120, h: 82 }),
      makeText({ text: 'Informe o nome / Empate', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 700, align: 'left', effect: 'clean', color: '#F8FAFC', x: 495, y: 1095, w: 460, h: 68 }),
      makeText({ text: 'Informe kg', fontFamily: 'JetBrains Mono', fontSize: 29, fontWeight: 600, align: 'right', effect: 'clean', color: '#CBD5E1', x: 845, y: 1095, w: 235, h: 60 }),
      makeShape({ name: 'Nota Tonelagem', x: 540, y: 1380, w: 900, h: 170, fillColor: '#121826', radius: 24, strokeColor: 'rgba(255,255,255,0.12)', strokeWidth: 2 }),
      makeText({ text: 'Informe o critério ou observação da semana (editável)', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 500, effect: 'clean', color: '#CBD5E1', x: 540, y: 1380, w: 820, h: 96 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#FCA5A5', x: 540, y: 1715, w: 720, h: 56 }),
    ];
  } else if (tplId === 'ph2-podio-empate') {
    next.bg = '#0B0F1A';
    next.bgConfig = { mode: 'gradient', color1: '#1E1A12', color2: '#080B14', angle: 165, pattern: 'dots', patternColor: '#EAB308', patternOpacity: 10, patternScale: 100 };
    next.layers = [
      ...makeLogoSlotLayers(540, 185, 260, 80, true),
      makeText({ text: 'PÓDIO DA SEMANA', fontFamily: 'Oswald', fontSize: 82, fontWeight: 700, letterSpacing: 3, effect: 'clean', color: '#FFFFFF', x: 540, y: 335, w: 920, h: 104 }),
      makeText({ text: 'INFORME A SEMANA · ACEITA EMPATES', fontFamily: 'Plus Jakarta Sans', fontSize: 28, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#FACC15', x: 540, y: 430, w: 880, h: 54 }),
      // 2º degrau (esquerda)
      makeShape({ name: 'Degrau 2º Lugar', x: 220, y: 1120, w: 280, h: 520, fillColor: '#1E293B', radius: 26, strokeColor: '#94A3B8', strokeWidth: 3 }),
      makeText({ text: '2º', fontFamily: 'Oswald', fontSize: 72, fontWeight: 700, effect: 'clean', color: '#CBD5E1', x: 220, y: 950, w: 220, maxWidth: 220, h: 90 }),
      makeText({ text: 'Informe nome(s)\nInforme valor', fontFamily: 'Plus Jakarta Sans', fontSize: 26, fontWeight: 700, lineHeight: 1.45, effect: 'clean', color: '#F8FAFC', x: 220, y: 1185, w: 240, maxWidth: 240, h: 210 }),
      // 1º degrau (centro - mais alto)
      makeShape({ name: 'Degrau 1º Lugar', x: 540, y: 1020, w: 310, h: 720, fillColor: '#241F12', radius: 28, strokeColor: '#FACC15', strokeWidth: 4, shadowPreset: 'glow', shadowBlur: 28, shadowColor: '#EAB308' }),
      makeText({ text: '1º', fontFamily: 'Oswald', fontSize: 88, fontWeight: 700, effect: 'clean', color: '#FACC15', x: 540, y: 760, w: 240, maxWidth: 240, h: 110 }),
      makeText({ text: 'Nome 1 / Nome 2\n(empate editável)\nInforme valor', fontFamily: 'Plus Jakarta Sans', fontSize: 28, fontWeight: 700, lineHeight: 1.45, effect: 'clean', color: '#FFFFFF', x: 540, y: 1085, w: 270, maxWidth: 270, h: 290 }),
      // 3º degrau (direita)
      makeShape({ name: 'Degrau 3º Lugar', x: 860, y: 1180, w: 280, h: 400, fillColor: '#1E1920', radius: 26, strokeColor: '#F97316', strokeWidth: 3 }),
      makeText({ text: '3º', fontFamily: 'Oswald', fontSize: 68, fontWeight: 700, effect: 'clean', color: '#FB923C', x: 860, y: 1055, w: 220, maxWidth: 220, h: 86 }),
      makeText({ text: 'Informe nome(s)\nInforme valor', fontFamily: 'Plus Jakarta Sans', fontSize: 26, fontWeight: 700, lineHeight: 1.45, effect: 'clean', color: '#F8FAFC', x: 860, y: 1235, w: 240, maxWidth: 240, h: 190 }),
      makeText({ text: 'Todos os campos são 100% editáveis · ' + (brand.handle || '@phpersonalmg'), fontFamily: 'JetBrains Mono', fontSize: 24, effect: 'clean', color: '#FDE68A', x: 540, y: 1650, w: 880, h: 54 }),
    ];
  } else if (tplId === 'ph2-frase-sobre-foto') {
    next.bg = '#090D18';
    next.filter.preset = 'gym-editorial-fitness';
    next.filter.scrimBottom = 72;
    next.filter.scrimTop = 28;
    next.layers = [
      makeImg({ assetId: p3, name: 'Foto Principal', x: 540, y: 960, w: 1080, h: 1920, fitMode: 'cover' }),
      ...makeLogoSlotLayers(540, 210, 260, 80, true),
      makeShape({ name: 'Detalhe Linha', shapeKind: 'line', x: 540, y: 1175, w: 180, h: 8, fillColor: '#845EF7', radius: 4 }),
      makeText({ text: '“Escreva aqui sua frase de constância, disciplina ou orientação do dia.”', fontFamily: 'Playfair Display', fontSize: 64, fontWeight: 700, italic: true, lineHeight: 1.25, effect: 'clean', color: '#FFFFFF', shadowPreset: 'strong', shadowBlur: 28, x: 540, y: 1385, w: 900, h: 320 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 30, fontWeight: 600, effect: 'clean', color: '#E2E8F0', x: 540, y: 1690, w: 720, h: 56 }),
    ];
  } else if (tplId === 'ph2-bastidores-treino') {
    next.bg = '#08101C';
    next.bgConfig = { mode: 'gradient', color1: '#0D2234', color2: '#070B13', angle: 165, pattern: 'none', patternOpacity: 10, patternScale: 100 };
    next.filter.preset = 'gym-luz-academia';
    next.layers = [
      ...makeLogoSlotLayers(540, 175, 260, 80, true),
      makeShape({ name: 'Tag Bastidores', shapeKind: 'pill', x: 540, y: 315, w: 460, h: 68, fillColor: '#06B6D4', radius: 34 }),
      makeText({ text: 'BASTIDORES · INFORME A DATA', fontFamily: 'JetBrains Mono', fontSize: 26, fontWeight: 700, effect: 'clean', color: '#041C24', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 315, w: 430, h: 48 }),
      makeImg({ assetId: p0, name: 'Foto dos Bastidores (Foto inteira)', x: 540, y: 890, w: 940, h: 880, shape: 'none', radius: 32, fitMode: 'contain', letterboxMode: 'blur', borderWidth: 3, borderColor: 'rgba(6,182,212,0.45)', shadowPreset: 'float', shadowBlur: 28 }),
      makeShape({ name: 'Card Legenda', x: 540, y: 1525, w: 920, h: 260, fillColor: '#0E1929', radius: 28, strokeColor: 'rgba(6,182,212,0.4)', strokeWidth: 2 }),
      makeText({ text: 'ROTINA DA CONSULTORIA\nEscreva um comentário curto sobre este momento do treino ou atendimento.', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.45, effect: 'clean', color: '#F1F5F9', x: 540, y: 1525, w: 830, h: 190 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#67E8F9', x: 540, y: 1740, w: 720, h: 52 }),
    ];
  } else if (tplId === 'ph2-treino-concluido') {
    next.bg = '#071512';
    next.filter.preset = 'gym-foto-limpa';
    next.filter.scrimBottom = 60;
    next.layers = [
      makeImg({ assetId: p2, name: 'Foto Pós-Treino', x: 540, y: 760, w: 960, h: 1120, shape: 'none', radius: 36, fitMode: 'cover', borderWidth: 4, borderColor: '#10B981', shadowPreset: 'soft', shadowBlur: 28 }),
      ...makeLogoSlotLayers(540, 175, 260, 80, true),
      makeShape({ name: 'Selo Concluído', shapeKind: 'pill', x: 540, y: 1320, w: 560, h: 84, fillColor: '#10B981', radius: 42 }),
      makeText({ text: '✓ TREINO CONCLUÍDO', fontFamily: 'Oswald', fontSize: 44, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#052E16', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 1320, w: 520, h: 58 }),
      makeShape({ name: 'Card Resumo', x: 540, y: 1555, w: 920, h: 270, fillColor: '#0D1E1B', radius: 28, strokeColor: 'rgba(16,185,129,0.45)', strokeWidth: 2 }),
      makeText({ text: 'FOCO: Informe o grupo muscular\nDATA: Informe o dia\nSTATUS: Mais um passo na constância', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.5, effect: 'clean', color: '#ECFDF5', x: 540, y: 1555, w: 830, h: 200 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#6EE7B7', x: 540, y: 1755, w: 720, h: 52 }),
    ];
  } else if (tplId === 'ph2-avaliacao-fisica') {
    next.bg = '#0B1022';
    next.bgConfig = { mode: 'gradient', color1: '#171C3B', color2: '#080C17', angle: 150, pattern: 'grid', patternColor: '#6366F1', patternOpacity: 10, patternScale: 100 };
    next.layers = [
      ...makeLogoSlotLayers(540, 200, 260, 80, true),
      makeText({ text: 'AVALIAÇÃO & METAS', fontFamily: 'Oswald', fontSize: 82, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#FFFFFF', x: 540, y: 365, w: 920, h: 104 }),
      makeText({ text: 'PLANEJAMENTO INDIVIDUALIZADO', fontFamily: 'Plus Jakarta Sans', fontSize: 28, fontWeight: 700, letterSpacing: 3, effect: 'clean', color: '#A5B4FC', x: 540, y: 460, w: 860, h: 54 }),
      makeShape({ name: 'Card Etapas', x: 540, y: 970, w: 900, h: 740, fillColor: '#12182E', radius: 34, strokeColor: '#6366F1', strokeWidth: 3, shadowPreset: 'soft', shadowBlur: 24 }),
      makeText({ text: '1. ANAMNESE & ROTINA\nEntendimento de histórico, objetivos e disponibilidade.\n\n2. AVALIAÇÃO INICIAL\nRegistro de referências para acompanhar sua evolução.\n\n3. PLANO SOB MEDIDA\nTreino estruturado e reavaliações periódicas.', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.42, effect: 'clean', color: '#F1F5F9', x: 540, y: 970, w: 810, h: 610 }),
      makeShape({ name: 'Botão Agendar', shapeKind: 'pill', x: 540, y: 1500, w: 700, h: 102, fillColor: '#6366F1', radius: 52 }),
      makeText({ text: 'AGENDE SUA AVALIAÇÃO NO DIRECT', fontFamily: 'Plus Jakarta Sans', fontSize: 31, fontWeight: 800, effect: 'clean', color: '#FFFFFF', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 1500, w: 660, h: 58 }),
      makeText({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, effect: 'clean', color: '#C7D2FE', x: 540, y: 1690, w: 720, h: 54 }),
    ];
  } else if (tplId === 'ph2-plano-semanal') {
    next.bg = '#0A0D1A';
    next.bgConfig = { mode: 'gradient', color1: '#171130', color2: '#070A13', angle: 170, pattern: 'dots', patternColor: '#845EF7', patternOpacity: 10, patternScale: 100 };
    next.layers = [
      ...makeLogoSlotLayers(540, 175, 260, 80, true),
      makeText({ text: 'PLANEJAMENTO SEMANAL', fontFamily: 'Oswald', fontSize: 78, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#FFFFFF', x: 540, y: 315, w: 920, h: 100 }),
      makeText({ text: 'INFORME A SEMANA · ORGANIZE SEUS TREINOS', fontFamily: 'Plus Jakarta Sans', fontSize: 27, fontWeight: 700, letterSpacing: 2, effect: 'clean', color: '#C4B5FD', x: 540, y: 405, w: 880, h: 52 }),
      makeShape({ name: 'Segunda', x: 305, y: 650, w: 430, h: 250, fillColor: '#131A2E', radius: 24, strokeColor: '#845EF7', strokeWidth: 2 }),
      makeText({ text: 'SEGUNDA\nInforme o treino', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 700, lineHeight: 1.45, effect: 'clean', color: '#F8FAFC', x: 305, y: 650, w: 370, h: 150 }),
      makeShape({ name: 'Terça', x: 775, y: 650, w: 430, h: 250, fillColor: '#131A2E', radius: 24, strokeColor: 'rgba(132,94,247,0.45)', strokeWidth: 2 }),
      makeText({ text: 'TERÇA\nInforme o treino', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 700, lineHeight: 1.45, effect: 'clean', color: '#F8FAFC', x: 775, y: 650, w: 370, h: 150 }),
      makeShape({ name: 'Quarta', x: 305, y: 945, w: 430, h: 250, fillColor: '#131A2E', radius: 24, strokeColor: 'rgba(132,94,247,0.45)', strokeWidth: 2 }),
      makeText({ text: 'QUARTA\nInforme o treino', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 700, lineHeight: 1.45, effect: 'clean', color: '#F8FAFC', x: 305, y: 945, w: 370, h: 150 }),
      makeShape({ name: 'Quinta', x: 775, y: 945, w: 430, h: 250, fillColor: '#131A2E', radius: 24, strokeColor: 'rgba(132,94,247,0.45)', strokeWidth: 2 }),
      makeText({ text: 'QUINTA\nInforme o treino', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 700, lineHeight: 1.45, effect: 'clean', color: '#F8FAFC', x: 775, y: 945, w: 370, h: 150 }),
      makeShape({ name: 'Sexta', x: 305, y: 1240, w: 430, h: 250, fillColor: '#131A2E', radius: 24, strokeColor: 'rgba(132,94,247,0.45)', strokeWidth: 2 }),
      makeText({ text: 'SEXTA\nInforme o treino', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 700, lineHeight: 1.45, effect: 'clean', color: '#F8FAFC', x: 305, y: 1240, w: 370, h: 150 }),
      makeShape({ name: 'Sábado', x: 775, y: 1240, w: 430, h: 250, fillColor: '#131A2E', radius: 24, strokeColor: '#10B981', strokeWidth: 2 }),
      makeText({ text: 'SÁBADO\nInforme treino ou descanso', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 700, lineHeight: 1.45, effect: 'clean', color: '#D1FAE5', x: 775, y: 1240, w: 370, h: 150 }),
      makeText({ text: 'Constância vence improvisação · ' + (brand.handle || '@phpersonalmg'), fontFamily: 'JetBrains Mono', fontSize: 26, effect: 'clean', color: '#C4B5FD', x: 540, y: 1620, w: 880, h: 56 }),
    ];
  } else if (options?.includeBrandLogo && brand.logoAssetId) {
    // Optional brand logo applied manually to non-PH templates
    next.layers.push(
      makeImg({
        assetId: brand.logoAssetId,
        name: brand.logoName ? `Logo · ${brand.logoName}` : 'Logo da Marca',
        x: 540,
        y: 1780,
        w: 220,
        h: 84,
        shape: 'none',
        radius: 0,
      })
    );
  }

  return next;
}

// ==================== PNG CUSTOMIZER ENGINE ====================
export interface PngCustomizerOptions {
  enableTint: boolean;
  tintColor: string;
  outlineWidth: number;
  outlineColor: string;
  shadowBlur: number;
  blur: number;
  opacity: number;
}

export function renderCustomizedPng(
  sourceImg: HTMLImageElement,
  opts: PngCustomizerOptions,
  size = 512
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = size;
  out.height = size;
  const ctx = out.getContext('2d');
  if (!ctx) return out;

  const pad = Math.max(48, opts.outlineWidth * 2 + opts.shadowBlur + 24);
  const avail = size - pad * 2;
  const sc = Math.min(avail / sourceImg.naturalWidth, avail / sourceImg.naturalHeight);
  const dw = sourceImg.naturalWidth * sc;
  const dh = sourceImg.naturalHeight * sc;
  const dx = (size - dw) / 2;
  const dy = (size - dh) / 2;

  // Base (possibly tinted)
  const base = document.createElement('canvas');
  base.width = size;
  base.height = size;
  const bCtx = base.getContext('2d');
  if (bCtx) {
    bCtx.drawImage(sourceImg, dx, dy, dw, dh);
    if (opts.enableTint) {
      bCtx.globalCompositeOperation = 'source-in';
      bCtx.fillStyle = opts.tintColor;
      bCtx.fillRect(0, 0, size, size);
    }
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0.05, Math.min(1, opts.opacity / 100));
  if (opts.blur > 0) ctx.filter = `blur(${opts.blur}px)`;
  if (opts.shadowBlur > 0) {
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = opts.shadowBlur * 1.3;
    ctx.shadowOffsetY = Math.round(opts.shadowBlur * 0.35);
  }

  // Radial silhouette outline
  if (opts.outlineWidth > 0) {
    const sil = document.createElement('canvas');
    sil.width = size;
    sil.height = size;
    const sCtx = sil.getContext('2d');
    if (sCtx) {
      sCtx.drawImage(sourceImg, dx, dy, dw, dh);
      sCtx.globalCompositeOperation = 'source-in';
      sCtx.fillStyle = opts.outlineColor || '#FFFFFF';
      sCtx.fillRect(0, 0, size, size);
      const steps = 24;
      for (let i = 0; i < steps; i++) {
        const angle = (i * Math.PI * 2) / steps;
        ctx.drawImage(sil, Math.cos(angle) * opts.outlineWidth, Math.sin(angle) * opts.outlineWidth);
      }
    }
  }

  ctx.drawImage(base, 0, 0);
  ctx.restore();

  return trimTransparentCanvas(out, 16);
}

// ==================== BATCH TEXT STICKER RENDERER ====================
export function renderTextStickerToPng(
  text: string,
  effect: TextEffectStyle,
  brand: BrandKit,
  colorIndex = 0
): { dataUrl: string; width: number; height: number } {
  const color1 = brand.colors[colorIndex % brand.colors.length] || '#845EF7';
  const color2 = brand.colors[(colorIndex + 1) % brand.colors.length] || '#FF6B8B';
  const layer: StickerTextLayer = {
    id: 'tmp_batch',
    type: 'sticker',
    name: text,
    x: CANVAS_W / 2,
    y: CANVAS_H / 2,
    w: 840,
    h: 260,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: effect === 'neon' ? 'neon' : 'soft',
    shadowBlur: 18,
    shadowColor: color1,
    visible: true,
    locked: false,
    text,
    fontFamily: brand.primaryFont || 'Montserrat',
    fontSize: 64,
    fontWeight: 800,
    align: 'center',
    letterSpacing: 1,
    lineHeight: 1.24,
    color: effect === 'highlight' || effect === 'pill' ? '#FFFFFF' : color1,
    color2: effect === 'highlight' || effect === 'pill' ? color1 : color2,
    effect,
    curveRadius: 260,
    maxWidth: 780,
    outlineColor: '#FFFFFF',
    outlineWidth: effect === 'diecut' ? 22 : 0,
  };
  const emptyStory = createDefaultStory('tmp');
  const trimmed = renderIsolatedLayerCanvas(layer, emptyStory, brand);
  return {
    dataUrl: trimmed.toDataURL('image/png'),
    width: trimmed.width,
    height: trimmed.height,
  };
}

// ==================== MULTI-SLIDE SEQUENCE PACKS (4–5 SLIDES) ====================
export type SequencePackId =
  | 'ph-seq-exercicio'
  | 'ph-seq-educativo'
  | 'ph-seq-evolucao'
  | 'ph-seq-consultoria'
  | 'ph-seq-ranking'
  | 'carrossel-educativo'
  | 'lancamento-5'
  | 'bastidores-4'
  | 'estudo-caso-4';

export interface SequencePackMeta {
  id: SequencePackId;
  title: string;
  subtitle: string;
  slideCount: number;
  recommendedFormat: CanvasFormatId;
  accentFrom: string;
  accentTo: string;
  isPhPersonal?: boolean;
}

export const SEQUENCE_PACKS: SequencePackMeta[] = [
  {
    id: 'ph-seq-exercicio',
    title: 'PH · Exercício em Destaque',
    subtitle: '5 slides: Capa, apresentação, execução, pontos de atenção e encerramento',
    slideCount: 5,
    recommendedFormat: 'carousel-4-5',
    accentFrom: '#22C55E',
    accentTo: '#091510',
    isPhPersonal: true,
  },
  {
    id: 'ph-seq-educativo',
    title: 'PH · Conteúdo Educativo',
    subtitle: '5 slides: Capa, explicação dividida em 3 slides e conclusão prática',
    slideCount: 5,
    recommendedFormat: 'carousel-4-5',
    accentFrom: '#6366F1',
    accentTo: '#090D18',
    isPhPersonal: true,
  },
  {
    id: 'ph-seq-evolucao',
    title: 'PH · Evolução / Antes e Depois',
    subtitle: '4 slides: Capa, comparativo com fotos independentes, contexto e encerramento',
    slideCount: 4,
    recommendedFormat: 'carousel-4-5',
    accentFrom: '#14B8A6',
    accentTo: '#09151B',
    isPhPersonal: true,
  },
  {
    id: 'ph-seq-consultoria',
    title: 'PH · Guia da Consultoria',
    subtitle: '5 slides: Apresentação, como funciona, acompanhamento, dúvidas e contato',
    slideCount: 5,
    recommendedFormat: 'story-9-16',
    accentFrom: '#845EF7',
    accentTo: '#120E24',
    isPhPersonal: true,
  },
  {
    id: 'ph-seq-ranking',
    title: 'PH · Ranking Semanal',
    subtitle: '4 slides: Capa, frequência, tonelagem e encerramento (100% manual com empates)',
    slideCount: 4,
    recommendedFormat: 'story-9-16',
    accentFrom: '#F59E0B',
    accentTo: '#111827',
    isPhPersonal: true,
  },
  {
    id: 'carrossel-educativo',
    title: 'Carrossel Educativo',
    subtitle: '5 slides: Capa magnética, 3 passos com formas e CTA final',
    slideCount: 5,
    recommendedFormat: 'carousel-4-5',
    accentFrom: '#845EF7',
    accentTo: '#FF6B8B',
  },
  {
    id: 'lancamento-5',
    title: 'Lançamento & Oferta',
    subtitle: '5 slides: Teaser, dor, revelação, prova social 5★ e link',
    slideCount: 5,
    recommendedFormat: 'story-9-16',
    accentFrom: '#6D28D9',
    accentTo: '#EC4899',
  },
  {
    id: 'bastidores-4',
    title: 'Rotina & Bastidores',
    subtitle: '4 slides: Bom dia, bastidores, checklist e caixinha aberta',
    slideCount: 4,
    recommendedFormat: 'story-9-16',
    accentFrom: '#D97706',
    accentTo: '#5A3820',
  },
  {
    id: 'estudo-caso-4',
    title: 'Estudo de Caso / Antes & Depois',
    subtitle: '4 slides: Gancho, comparativo, depoimento e convite CTA',
    slideCount: 4,
    recommendedFormat: 'carousel-4-5',
    accentFrom: '#059669',
    accentTo: '#1E293B',
  },
];

export function buildSequencePack(
  packId: SequencePackId,
  demos: DemoPhotoItem[],
  brand: BrandKit,
  options?: { includeBrandLogo?: boolean }
): { format: CanvasFormatId; stories: StoryDoc[] } {
  const uid = () => `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const primary = brand.colors[0] || '#845EF7';
  const secondary = brand.colors[1] || '#FF6B8B';
  const accent = brand.colors[2] || '#F59E0B';
  const light = brand.colors[3] || '#FDF6EC';
  const dark = brand.colors[4] || '#0F172A';
  const p0 = demos[0]?.assetId || 'demo_cafe_manha';
  const p1 = demos[1]?.assetId || 'demo_golden_hour';
  const p2 = demos[2]?.assetId || 'demo_nordic';
  const p3 = demos[3]?.assetId || 'demo_dark_studio';
  const shouldIncludeLogo = options?.includeBrandLogo ?? Boolean(brand.logoAssetId);

  const makeImg = (partial: Partial<ImageLayer> & { assetId: string; name: string }): ImageLayer => ({
    id: `img_${uid()}`,
    type: 'image',
    x: 540,
    y: 675,
    w: 880,
    h: 620,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: 'soft',
    shadowBlur: 22,
    visible: true,
    locked: false,
    shape: 'none',
    radius: 28,
    fitMode: 'cover',
    ...partial,
  });

  const makeShape = (partial: Partial<ShapeLayer> & { shapeKind: ShapeLayer['shapeKind']; name: string }): ShapeLayer => ({
    id: `shp_${uid()}`,
    type: 'shape',
    x: 540,
    y: 675,
    w: 360,
    h: 120,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: 'soft',
    shadowBlur: 18,
    visible: true,
    locked: false,
    fillMode: 'solid',
    fillColor: primary,
    fillColor2: secondary,
    strokeColor: '#FFFFFF',
    strokeWidth: 0,
    radius: 26,
    ...partial,
  });

  const makeTxt = (partial: Partial<StickerTextLayer> & { text: string }): StickerTextLayer => ({
    id: `stk_${uid()}`,
    type: 'sticker',
    name: partial.text.slice(0, 22),
    x: 540,
    y: 600,
    w: 840,
    h: 180,
    scale: 100,
    rotation: 0,
    opacity: 100,
    blend: 'source-over',
    shadowPreset: 'soft',
    shadowBlur: 14,
    visible: true,
    locked: false,
    fontFamily: brand.primaryFont || 'Playfair Display',
    fontSize: 66,
    fontWeight: 700,
    align: 'left',
    letterSpacing: 1,
    lineHeight: 1.22,
    color: '#FFFFFF',
    color2: primary,
    effect: 'clean',
    curveRadius: 250,
    maxWidth: partial.maxWidth ?? (typeof partial.w === 'number' && partial.w < 820 ? partial.w : 820),
    outlineColor: '#FFFFFF',
    outlineWidth: 0,
    ...partial,
  });

  const makeSeqLogoLayers = (x: number, y: number, w = 240, h = 76): StudioLayer[] => {
    if (shouldIncludeLogo && brand.logoAssetId) {
      return [
        makeImg({
          assetId: brand.logoAssetId,
          name: brand.logoName ? `Logo · ${brand.logoName}` : 'Logo da Marca',
          x,
          y,
          w,
          h,
          shape: 'none',
          radius: 0,
          fitMode: 'contain',
          shadowPreset: 'none',
          shadowBlur: 0,
        }),
      ];
    }
    return [
      makeShape({
        shapeKind: 'pill',
        name: 'Espaço do Logo (editável)',
        fillMode: 'outline',
        fillColor: 'transparent',
        strokeColor: 'rgba(255,255,255,0.36)',
        strokeWidth: 2,
        shadowPreset: 'none',
        shadowBlur: 0,
        x,
        y,
        w,
        h,
      }),
      makeTxt({
        text: 'SEU LOGO AQUI',
        name: 'Indicação de Logo',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 20,
        fontWeight: 700,
        align: 'center',
        letterSpacing: 3,
        color: 'rgba(255,255,255,0.72)',
        shadowPreset: 'none',
        shadowBlur: 0,
        x,
        y,
        w: w - 20,
        maxWidth: w - 20,
        h: 44,
      }),
    ];
  };

  if (packId === 'ph-seq-exercicio') {
    const stories: StoryDoc[] = [
      // Slide 1: Capa
      (() => {
        const s = createDefaultStory('01 · Capa Exercício');
        s.bg = '#071310';
        s.transition = 'slide-left';
        s.bgConfig = { mode: 'gradient', color1: '#0A2218', color2: '#070B12', angle: 165, pattern: 'grid', patternColor: '#22C55E', patternOpacity: 10, patternScale: 100 };
        s.layers = [
          ...makeSeqLogoLayers(540, 145),
          makeShape({ shapeKind: 'pill', name: 'Tag Série', x: 540, y: 270, w: 460, h: 64, fillColor: '#22C55E', radius: 32 }),
          makeTxt({ text: 'EXERCÍCIO EM DESTAQUE', fontFamily: 'Plus Jakarta Sans', fontSize: 26, fontWeight: 800, align: 'center', letterSpacing: 3, color: '#052E16', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 270, w: 420, h: 46 }),
          makeTxt({ text: 'INFORME O NOME\nDO EXERCÍCIO', fontFamily: 'Oswald', fontSize: 82, align: 'center', lineHeight: 1.1, x: 540, y: 475, w: 900, maxWidth: 900, h: 220 }),
          makeImg({ assetId: p3, name: 'Foto Principal do Movimento', x: 540, y: 860, w: 900, h: 480, fitMode: 'contain', letterboxMode: 'blur', borderWidth: 3, borderColor: 'rgba(34,197,94,0.45)' }),
          makeTxt({ text: 'Arraste para ver execução e ajustes →', fontFamily: 'Plus Jakarta Sans', fontSize: 28, align: 'center', color: '#86EFAC', x: 540, y: 1200, w: 840, h: 52 }),
        ];
        return s;
      })(),
      // Slide 2: Apresentação do movimento
      (() => {
        const s = createDefaultStory('02 · Apresentação');
        s.bg = '#071310';
        s.transition = 'slide-left';
        s.layers = [
          ...makeSeqLogoLayers(540, 120),
          makeTxt({ text: 'PARA QUE SERVE', fontFamily: 'Oswald', fontSize: 64, align: 'center', color: '#4ADE80', x: 540, y: 235, w: 860, h: 84 }),
          makeImg({ assetId: p2, name: 'Foto do Movimento (Foto inteira)', x: 540, y: 585, w: 900, h: 500, fitMode: 'contain', letterboxMode: 'blur', borderWidth: 2, borderColor: 'rgba(255,255,255,0.2)' }),
          makeShape({ shapeKind: 'rect', name: 'Card Objetivo', x: 540, y: 1030, w: 900, h: 290, fillColor: '#0D1D18', strokeColor: '#22C55E', strokeWidth: 2, radius: 28 }),
          makeTxt({ text: 'GRUPAMENTO PRINCIPAL: Informe os músculos\nOBJETIVO: Descreva o papel no treino\nNÍVEL / ADAPTAÇÃO: Informe se aplicável', fontFamily: 'Plus Jakarta Sans', fontSize: 31, fontWeight: 600, align: 'left', lineHeight: 1.5, color: '#ECFDF5', x: 540, y: 1030, w: 820, maxWidth: 820, h: 220 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 24, align: 'center', color: '#86EFAC', x: 540, y: 1245, w: 720, h: 48 }),
        ];
        return s;
      })(),
      // Slide 3: Execução
      (() => {
        const s = createDefaultStory('03 · Execução');
        s.bg = '#071310';
        s.transition = 'slide-left';
        s.layers = [
          ...makeSeqLogoLayers(540, 120),
          makeTxt({ text: 'EXECUÇÃO PASSO A PASSO', fontFamily: 'Oswald', fontSize: 62, align: 'center', color: '#FFFFFF', x: 540, y: 235, w: 900, h: 84 }),
          makeShape({ shapeKind: 'rect', name: 'Passo 1', x: 540, y: 450, w: 900, h: 210, fillColor: '#0E1F1A', strokeColor: 'rgba(34,197,94,0.45)', strokeWidth: 2, radius: 24 }),
          makeTxt({ text: '01 · POSIÇÃO INICIAL\nInforme apoio dos pés, pegada e alinhamento.', fontFamily: 'Plus Jakarta Sans', fontSize: 31, fontWeight: 600, align: 'left', lineHeight: 1.4, x: 540, y: 450, w: 820, maxWidth: 820, h: 145 }),
          makeShape({ shapeKind: 'rect', name: 'Passo 2', x: 540, y: 710, w: 900, h: 210, fillColor: '#0E1F1A', strokeColor: 'rgba(34,197,94,0.45)', strokeWidth: 2, radius: 24 }),
          makeTxt({ text: '02 · FASE DE MOVIMENTO\nInforme direção, controle e respiração.', fontFamily: 'Plus Jakarta Sans', fontSize: 31, fontWeight: 600, align: 'left', lineHeight: 1.4, x: 540, y: 710, w: 820, maxWidth: 820, h: 145 }),
          makeShape({ shapeKind: 'rect', name: 'Passo 3', x: 540, y: 970, w: 900, h: 210, fillColor: '#0E1F1A', strokeColor: '#22C55E', strokeWidth: 2, radius: 24 }),
          makeTxt({ text: '03 · RETORNO CONTROLADO\nInforme cadência e amplitude segura.', fontFamily: 'Plus Jakarta Sans', fontSize: 31, fontWeight: 600, align: 'left', lineHeight: 1.4, x: 540, y: 970, w: 820, maxWidth: 820, h: 145 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 24, align: 'center', color: '#86EFAC', x: 540, y: 1245, w: 720, h: 48 }),
        ];
        return s;
      })(),
      // Slide 4: Pontos de atenção
      (() => {
        const s = createDefaultStory('04 · Pontos de Atenção');
        s.bg = '#071310';
        s.transition = 'slide-left';
        s.layers = [
          ...makeSeqLogoLayers(540, 120),
          makeTxt({ text: 'PONTOS DE ATENÇÃO', fontFamily: 'Oswald', fontSize: 64, align: 'center', color: '#FFFFFF', x: 540, y: 235, w: 900, h: 84 }),
          makeShape({ shapeKind: 'rect', name: 'Card Evite', x: 540, y: 500, w: 900, h: 310, fillColor: '#201118', strokeColor: '#F43F5E', strokeWidth: 3, radius: 26 }),
          makeTxt({ text: 'EVITE', fontFamily: 'Oswald', fontSize: 42, align: 'left', color: '#FB7185', x: 540, y: 400, w: 820, maxWidth: 820, h: 56 }),
          makeTxt({ text: 'Informe os erros mais comuns que reduzem eficiência ou aumentam desconforto.', fontFamily: 'Plus Jakarta Sans', fontSize: 31, fontWeight: 600, align: 'left', lineHeight: 1.4, color: '#FFE4E6', x: 540, y: 530, w: 820, maxWidth: 820, h: 170 }),
          makeShape({ shapeKind: 'rect', name: 'Card Ajuste', x: 540, y: 885, w: 900, h: 310, fillColor: '#0D211B', strokeColor: '#10B981', strokeWidth: 3, radius: 26 }),
          makeTxt({ text: 'AJUSTE RECOMENDADO', fontFamily: 'Oswald', fontSize: 42, align: 'left', color: '#34D399', x: 540, y: 785, w: 820, maxWidth: 820, h: 56 }),
          makeTxt({ text: 'Informe o ajuste técnico simples para melhorar estabilidade e controle.', fontFamily: 'Plus Jakarta Sans', fontSize: 31, fontWeight: 600, align: 'left', lineHeight: 1.4, color: '#D1FAE5', x: 540, y: 915, w: 820, maxWidth: 820, h: 170 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 24, align: 'center', color: '#86EFAC', x: 540, y: 1245, w: 720, h: 48 }),
        ];
        return s;
      })(),
      // Slide 5: Encerramento
      (() => {
        const s = createDefaultStory('05 · Encerramento');
        s.bg = '#071310';
        s.transition = 'slide-left';
        s.layers = [
          ...makeSeqLogoLayers(540, 175),
          makeTxt({ text: 'SALVE PARA O\nPRÓXIMO TREINO', fontFamily: 'Oswald', fontSize: 78, align: 'center', lineHeight: 1.12, color: '#FFFFFF', x: 540, y: 465, w: 880, maxWidth: 880, h: 220 }),
          makeTxt({ text: 'Quer ajuste personalizado na execução e na divisão do seu treino? Envie uma mensagem.', fontFamily: 'Plus Jakarta Sans', fontSize: 34, fontWeight: 500, align: 'center', lineHeight: 1.4, color: '#CBD5E1', x: 540, y: 745, w: 820, maxWidth: 820, h: 170 }),
          makeShape({ shapeKind: 'pill', name: 'Botão CTA', x: 540, y: 1005, w: 680, h: 96, fillColor: '#22C55E', radius: 48 }),
          makeTxt({ text: 'SALVAR · ENVIAR MENSAGEM', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 800, align: 'center', color: '#052E16', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 1005, w: 620, h: 52 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, align: 'center', color: '#86EFAC', x: 540, y: 1210, w: 720, h: 52 }),
        ];
        return s;
      })(),
    ];
    return { format: 'carousel-4-5', stories };
  }

  if (packId === 'ph-seq-educativo') {
    const slides = [
      { name: '01 · Capa Educativa', tag: 'GUIA PRÁTICO', title: 'TÍTULO DO SEU\nCARROSSEL\nEDUCATIVO', body: 'Subtítulo curto explicando o tema principal desta sequência.' },
      { name: '02 · Parte 01', tag: 'PONTO 01', title: 'INFORME O\nPRIMEIRO PONTO', body: 'Explique o primeiro conceito de forma direta, sem jargões desnecessários.' },
      { name: '03 · Parte 02', tag: 'PONTO 02', title: 'INFORME O\nSEGUNDO PONTO', body: 'Apresente um exemplo prático de como aplicar no dia a dia da academia.' },
      { name: '04 · Parte 03', tag: 'PONTO 03', title: 'INFORME O\nTERCEIRO PONTO', body: 'Destaque um erro comum a evitar ou um detalhe de progressão.' },
      { name: '05 · Conclusão', tag: 'RESUMO & CTA', title: 'COLOQUE EM\nPRÁTICA HOJE', body: 'Salve este conteúdo para consultar depois e chame no direct se tiver dúvidas.' },
    ];
    const stories = slides.map((sl, idx) => {
      const s = createDefaultStory(sl.name);
      s.bg = '#070B16';
      s.transition = 'slide-left';
      s.bgConfig = { mode: 'gradient', color1: '#1E1B4B', color2: '#070A13', angle: 145, pattern: 'grid', patternColor: '#818CF8', patternOpacity: 10, patternScale: 100 };
      s.layers = [
        ...makeSeqLogoLayers(540, 130),
        makeShape({ shapeKind: 'pill', name: 'Selo Slide', x: 540, y: 270, w: 380, h: 62, fillColor: '#6366F1', radius: 32 }),
        makeTxt({ text: `${sl.tag} · 0${idx + 1}/05`, fontFamily: 'Plus Jakarta Sans', fontSize: 24, fontWeight: 800, align: 'center', letterSpacing: 2, color: '#FFFFFF', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 270, w: 350, h: 44 }),
        makeTxt({ text: sl.title, fontFamily: 'Oswald', fontSize: idx === 0 ? 82 : 72, align: 'center', lineHeight: 1.1, color: '#FFFFFF', x: 540, y: 545, w: 880, maxWidth: 880, h: 310 }),
        makeShape({ shapeKind: 'line', name: 'Divisor', x: 540, y: 765, w: 220, h: 8, fillColor: '#818CF8', shadowPreset: 'none', shadowBlur: 0, radius: 4 }),
        makeTxt({ text: sl.body, fontFamily: 'Plus Jakarta Sans', fontSize: 35, fontWeight: 500, align: 'center', lineHeight: 1.45, color: '#CBD5E1', x: 540, y: 955, w: 820, maxWidth: 820, h: 240 }),
        makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 26, align: 'center', color: '#A5B4FC', x: 540, y: 1225, w: 720, h: 48 }),
      ];
      return s;
    });
    return { format: 'carousel-4-5', stories };
  }

  if (packId === 'ph-seq-evolucao') {
    const baLayer: BeforeAfterLayer = {
      id: `ba_${uid()}`,
      type: 'before-after',
      name: 'Comparativo Antes & Depois',
      beforeAssetId: p0,
      afterAssetId: p2,
      splitPercent: 50,
      orientation: 'vertical',
      beforeLabel: 'ANTES',
      afterLabel: 'DEPOIS',
      radius: 28,
      dividerColor: '#14B8A6',
      x: 540,
      y: 660,
      w: 900,
      h: 760,
      scale: 100,
      rotation: 0,
      opacity: 100,
      blend: 'source-over',
      shadowPreset: 'soft',
      shadowBlur: 22,
      visible: true,
      locked: false,
    };
    const stories: StoryDoc[] = [
      (() => {
        const s = createDefaultStory('01 · Capa Evolução');
        s.bg = '#071318';
        s.transition = 'slide-left';
        s.layers = [
          ...makeSeqLogoLayers(540, 145),
          makeShape({ shapeKind: 'pill', name: 'Tag Evolução', x: 540, y: 295, w: 460, h: 64, fillColor: '#14B8A6', radius: 32 }),
          makeTxt({ text: 'EVOLUÇÃO & CONSTÂNCIA', fontFamily: 'Plus Jakarta Sans', fontSize: 25, fontWeight: 800, align: 'center', letterSpacing: 2, color: '#042F2E', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 295, w: 420, h: 44 }),
          makeTxt({ text: 'INFORME O TÍTULO\nDA EVOLUÇÃO', fontFamily: 'Oswald', fontSize: 82, align: 'center', lineHeight: 1.1, color: '#FFFFFF', x: 540, y: 550, w: 880, maxWidth: 880, h: 250 }),
          makeTxt({ text: 'Arraste para conferir o comparativo (2 fotos independentes) e o contexto completo.', fontFamily: 'Plus Jakarta Sans', fontSize: 34, fontWeight: 500, align: 'center', lineHeight: 1.45, color: '#CCFBF1', x: 540, y: 860, w: 820, maxWidth: 820, h: 170 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 26, align: 'center', color: '#5EEAD4', x: 540, y: 1215, w: 720, h: 50 }),
        ];
        return s;
      })(),
      (() => {
        const s = createDefaultStory('02 · Comparativo');
        s.bg = '#071318';
        s.transition = 'slide-left';
        s.filter.preset = 'gym-antes-depois';
        s.layers = [
          ...makeSeqLogoLayers(540, 105),
          makeTxt({ text: 'ANTES × DEPOIS', fontFamily: 'Oswald', fontSize: 56, align: 'center', color: '#FFFFFF', x: 540, y: 215, w: 860, h: 72 }),
          baLayer,
          makeTxt({ text: 'Toque para trocar Foto Antes e Foto Depois individualmente', fontFamily: 'Plus Jakarta Sans', fontSize: 26, align: 'center', color: '#99F6E4', x: 540, y: 1130, w: 860, h: 52 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 24, align: 'center', color: '#5EEAD4', x: 540, y: 1245, w: 720, h: 48 }),
        ];
        return s;
      })(),
      (() => {
        const s = createDefaultStory('03 · Contexto');
        s.bg = '#071318';
        s.transition = 'slide-left';
        s.layers = [
          ...makeSeqLogoLayers(540, 120),
          makeTxt({ text: 'CONTEXTO DO PROCESSO', fontFamily: 'Oswald', fontSize: 64, align: 'center', color: '#FFFFFF', x: 540, y: 245, w: 880, h: 84 }),
          makeShape({ shapeKind: 'rect', name: 'Card Período', x: 540, y: 505, w: 900, h: 250, fillColor: '#0D2126', strokeColor: '#14B8A6', strokeWidth: 2, radius: 26 }),
          makeTxt({ text: 'PERÍODO & FREQUÊNCIA\nInforme o período real e a rotina semanal seguida.', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'left', lineHeight: 1.45, color: '#ECFDF5', x: 540, y: 505, w: 820, maxWidth: 820, h: 170 }),
          makeShape({ shapeKind: 'rect', name: 'Card Foco', x: 540, y: 830, w: 900, h: 280, fillColor: '#0D2126', strokeColor: 'rgba(20,184,166,0.45)', strokeWidth: 2, radius: 26 }),
          makeTxt({ text: 'PRINCIPAIS AJUSTES\nInforme o que foi priorizado no treino, técnica e constância.', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'left', lineHeight: 1.45, color: '#CCFBF1', x: 540, y: 830, w: 820, maxWidth: 820, h: 190 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 24, align: 'center', color: '#5EEAD4', x: 540, y: 1235, w: 720, h: 48 }),
        ];
        return s;
      })(),
      (() => {
        const s = createDefaultStory('04 · Encerramento');
        s.bg = '#071318';
        s.transition = 'slide-left';
        s.layers = [
          ...makeSeqLogoLayers(540, 175),
          makeTxt({ text: 'CADA PROCESSO É ÚNICO', fontFamily: 'Oswald', fontSize: 74, align: 'center', color: '#FFFFFF', x: 540, y: 455, w: 880, maxWidth: 880, h: 110 }),
          makeTxt({ text: 'Quer iniciar seu planejamento com acompanhamento técnico e realista? Chame no direct.', fontFamily: 'Plus Jakarta Sans', fontSize: 34, fontWeight: 500, align: 'center', lineHeight: 1.45, color: '#CCFBF1', x: 540, y: 690, w: 820, maxWidth: 820, h: 180 }),
          makeShape({ shapeKind: 'pill', name: 'CTA Evolução', x: 540, y: 975, w: 660, h: 96, fillColor: '#14B8A6', radius: 48 }),
          makeTxt({ text: 'FALAR COM A CONSULTORIA', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 800, align: 'center', color: '#042F2E', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 975, w: 620, h: 52 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, align: 'center', color: '#5EEAD4', x: 540, y: 1210, w: 720, h: 52 }),
        ];
        return s;
      })(),
    ];
    return { format: 'carousel-4-5', stories };
  }

  if (packId === 'ph-seq-consultoria') {
    const stories: StoryDoc[] = [
      // 1. Apresentação
      (() => {
        const s = createDefaultStory('01 · Apresentação');
        s.bg = '#0B091A';
        s.transition = 'fade';
        s.bgConfig = { mode: 'gradient', color1: '#1E1142', color2: '#080B14', angle: 165, pattern: 'mesh', patternColor: '#845EF7', patternOpacity: 12, patternScale: 100 };
        s.layers = [
          ...makeSeqLogoLayers(540, 180, 260, 82),
          makeImg({ assetId: p1, name: 'Foto do Profissional', x: 540, y: 580, w: 520, h: 520, shape: 'circle', radius: 260, borderWidth: 6, borderColor: '#845EF7', shadowPreset: 'glow', shadowBlur: 28, shadowColor: '#845EF7' }),
          makeTxt({ text: 'CONSULTORIA PH PERSONAL', fontFamily: 'Oswald', fontSize: 72, align: 'center', color: '#FFFFFF', x: 540, y: 980, w: 920, maxWidth: 920, h: 100 }),
          makeTxt({ text: 'Informe sua formação, especialidade ou cidade', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'center', color: '#C4B5FD', x: 540, y: 1125, w: 860, maxWidth: 860, h: 90 }),
          makeTxt({ text: 'Deslize para entender como funciona →', fontFamily: 'Plus Jakarta Sans', fontSize: 30, align: 'center', color: '#E2E8F0', x: 540, y: 1520, w: 840, h: 60 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, align: 'center', color: '#DDD6FE', x: 540, y: 1715, w: 720, h: 52 }),
        ];
        return s;
      })(),
      // 2. Como funciona
      (() => {
        const s = createDefaultStory('02 · Como Funciona');
        s.bg = '#0B091A';
        s.transition = 'slide-left';
        s.layers = [
          ...makeSeqLogoLayers(540, 180, 260, 82),
          makeTxt({ text: 'COMO FUNCIONA', fontFamily: 'Oswald', fontSize: 80, align: 'center', color: '#FFFFFF', x: 540, y: 345, w: 900, h: 100 }),
          makeShape({ shapeKind: 'rect', name: 'Etapa 1', x: 540, y: 630, w: 900, h: 250, fillColor: '#131A2E', strokeColor: '#845EF7', strokeWidth: 2, radius: 28 }),
          makeTxt({ text: '1. ANAMNESE & OBJETIVOS\nInforme como o aluno envia rotina, histórico e metas.', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.45, x: 540, y: 630, w: 820, maxWidth: 820, h: 170 }),
          makeShape({ shapeKind: 'rect', name: 'Etapa 2', x: 540, y: 945, w: 900, h: 250, fillColor: '#131A2E', strokeColor: 'rgba(132,94,247,0.45)', strokeWidth: 2, radius: 28 }),
          makeTxt({ text: '2. PRESCRIÇÃO INDIVIDUAL\nInforme a plataforma ou formato de entrega do treino.', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.45, x: 540, y: 945, w: 820, maxWidth: 820, h: 170 }),
          makeShape({ shapeKind: 'rect', name: 'Etapa 3', x: 540, y: 1260, w: 900, h: 250, fillColor: '#131A2E', strokeColor: 'rgba(132,94,247,0.45)', strokeWidth: 2, radius: 28 }),
          makeTxt({ text: '3. AJUSTES & REVISÕES\nInforme a periodicidade das trocas e revisões.', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.45, x: 540, y: 1260, w: 820, maxWidth: 820, h: 170 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, align: 'center', color: '#C4B5FD', x: 540, y: 1715, w: 720, h: 52 }),
        ];
        return s;
      })(),
      // 3. Acompanhamento
      (() => {
        const s = createDefaultStory('03 · Acompanhamento');
        s.bg = '#0B091A';
        s.transition = 'slide-left';
        s.layers = [
          ...makeSeqLogoLayers(540, 180, 260, 82),
          makeTxt({ text: 'ACOMPANHAMENTO', fontFamily: 'Oswald', fontSize: 78, align: 'center', color: '#FFFFFF', x: 540, y: 345, w: 920, h: 100 }),
          makeImg({ assetId: p3, name: 'Foto de Acompanhamento', x: 540, y: 740, w: 900, h: 560, fitMode: 'cover' }),
          makeShape({ shapeKind: 'rect', name: 'Card Suporte', x: 540, y: 1300, w: 900, h: 420, fillColor: '#131A2E', strokeColor: '#845EF7', strokeWidth: 3, radius: 30 }),
          makeTxt({ text: '✓ Análise de vídeos de execução (quando aplicável)\n✓ Ajustes conforme sua rotina semanal\n✓ Canal direto para dúvidas técnicas', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', lineHeight: 1.55, x: 540, y: 1300, w: 820, maxWidth: 820, h: 310 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, align: 'center', color: '#C4B5FD', x: 540, y: 1715, w: 720, h: 52 }),
        ];
        return s;
      })(),
      // 4. Dúvidas
      (() => {
        const s = createDefaultStory('04 · Dúvidas');
        s.bg = '#0B091A';
        s.transition = 'slide-left';
        s.layers = [
          ...makeSeqLogoLayers(540, 180, 260, 82),
          makeTxt({ text: 'DÚVIDAS FREQUENTES', fontFamily: 'Oswald', fontSize: 78, align: 'center', color: '#FFFFFF', x: 540, y: 345, w: 920, h: 100 }),
          makeShape({ shapeKind: 'rect', name: 'Dúvida 1', x: 540, y: 660, w: 900, h: 270, fillColor: '#131A2E', strokeColor: 'rgba(132,94,247,0.45)', strokeWidth: 2, radius: 26 }),
          makeTxt({ text: 'P: Serve para quem está começando?\nR: Informe aqui como adapta para cada nível.', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'left', lineHeight: 1.45, x: 540, y: 660, w: 820, maxWidth: 820, h: 190 }),
          makeShape({ shapeKind: 'rect', name: 'Dúvida 2', x: 540, y: 990, w: 900, h: 270, fillColor: '#131A2E', strokeColor: 'rgba(132,94,247,0.45)', strokeWidth: 2, radius: 26 }),
          makeTxt({ text: 'P: Como funcionam os horários/vagas?\nR: Informe a disponibilidade atual ou modalidade.', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'left', lineHeight: 1.45, x: 540, y: 990, w: 820, maxWidth: 820, h: 190 }),
          makeShape({ shapeKind: 'rect', name: 'Dúvida 3', x: 540, y: 1320, w: 900, h: 270, fillColor: '#131A2E', strokeColor: 'rgba(132,94,247,0.45)', strokeWidth: 2, radius: 26 }),
          makeTxt({ text: 'P: Treino em casa ou academia?\nR: Informe os ambientes e equipamentos atendidos.', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 600, align: 'left', lineHeight: 1.45, x: 540, y: 1320, w: 820, maxWidth: 820, h: 190 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, align: 'center', color: '#C4B5FD', x: 540, y: 1715, w: 720, h: 52 }),
        ];
        return s;
      })(),
      // 5. Contato
      (() => {
        const s = createDefaultStory('05 · Contato');
        s.bg = '#0B091A';
        s.transition = 'fade';
        s.layers = [
          ...makeSeqLogoLayers(540, 210, 280, 86),
          makeTxt({ text: 'VAMOS COMEÇAR?', fontFamily: 'Oswald', fontSize: 88, align: 'center', color: '#FFFFFF', x: 540, y: 560, w: 900, h: 120 }),
          makeTxt({ text: 'Informe aqui os canais de atendimento, horários disponíveis e como enviar mensagem.', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 500, align: 'center', lineHeight: 1.45, color: '#CBD5E1', x: 540, y: 810, w: 840, maxWidth: 840, h: 200 }),
          makeShape({ shapeKind: 'pill', name: 'CTA Contato', x: 540, y: 1185, w: 760, h: 112, fillColor: '#845EF7', radius: 56 }),
          makeTxt({ text: 'CHAME NO DIRECT OU WHATSAPP', fontFamily: 'Plus Jakarta Sans', fontSize: 32, fontWeight: 800, align: 'center', color: '#FFFFFF', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 1185, w: 700, h: 58 }),
          makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 30, align: 'center', color: '#DDD6FE', x: 540, y: 1680, w: 720, h: 56 }),
        ];
        return s;
      })(),
    ];
    return { format: 'story-9-16', stories };
  }

  if (packId === 'ph-seq-ranking') {
    const makeRankingSlide = (title: string, subtitle: string, unitPlaceholder: string, accentHex: string, slideName: string): StoryDoc => {
      const s = createDefaultStory(slideName);
      s.bg = '#0B0F1A';
      s.transition = 'slide-left';
      s.layers = [
        ...makeSeqLogoLayers(540, 175, 260, 80),
        makeTxt({ text: title, fontFamily: 'Oswald', fontSize: 78, align: 'center', color: '#FFFFFF', x: 540, y: 315, w: 940, maxWidth: 940, h: 100 }),
        makeTxt({ text: subtitle, fontFamily: 'Plus Jakarta Sans', fontSize: 27, fontWeight: 700, align: 'center', letterSpacing: 2, color: accentHex, x: 540, y: 410, w: 900, maxWidth: 900, h: 52 }),
        makeShape({ shapeKind: 'rect', name: 'Posição 1', x: 540, y: 635, w: 900, h: 190, fillColor: '#1E2433', strokeColor: '#FACC15', strokeWidth: 4, radius: 26 }),
        makeTxt({ text: '1º', fontFamily: 'Oswald', fontSize: 64, align: 'left', color: '#FACC15', x: 180, y: 635, w: 120, h: 86 }),
        makeTxt({ text: 'Nome 1 / Nome 2 (empate)', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 700, align: 'left', color: '#FFFFFF', x: 495, y: 635, w: 470, maxWidth: 470, h: 72 }),
        makeTxt({ text: unitPlaceholder, fontFamily: 'JetBrains Mono', fontSize: 27, fontWeight: 600, align: 'right', color: '#FDE047', x: 845, y: 635, w: 235, h: 60 }),
        makeShape({ shapeKind: 'rect', name: 'Posição 2', x: 540, y: 865, w: 900, h: 180, fillColor: '#141B2B', strokeColor: '#94A3B8', strokeWidth: 3, radius: 26 }),
        makeTxt({ text: '2º', fontFamily: 'Oswald', fontSize: 60, align: 'left', color: '#CBD5E1', x: 180, y: 865, w: 120, h: 82 }),
        makeTxt({ text: 'Informe o nome', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 700, align: 'left', color: '#F8FAFC', x: 495, y: 865, w: 470, maxWidth: 470, h: 70 }),
        makeTxt({ text: unitPlaceholder, fontFamily: 'JetBrains Mono', fontSize: 27, fontWeight: 600, align: 'right', color: '#CBD5E1', x: 845, y: 865, w: 235, h: 60 }),
        makeShape({ shapeKind: 'rect', name: 'Posição 3', x: 540, y: 1085, w: 900, h: 180, fillColor: '#141B2B', strokeColor: accentHex, strokeWidth: 3, radius: 26 }),
        makeTxt({ text: '3º', fontFamily: 'Oswald', fontSize: 60, align: 'left', color: accentHex, x: 180, y: 1085, w: 120, h: 82 }),
        makeTxt({ text: 'Nome 3 / Nome 4 (empate)', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 700, align: 'left', color: '#F8FAFC', x: 495, y: 1085, w: 470, maxWidth: 470, h: 70 }),
        makeTxt({ text: unitPlaceholder, fontFamily: 'JetBrains Mono', fontSize: 27, fontWeight: 600, align: 'right', color: accentHex, x: 845, y: 1085, w: 235, h: 60 }),
        makeShape({ shapeKind: 'rect', name: 'Posição 4', x: 540, y: 1305, w: 900, h: 165, fillColor: '#111827', strokeColor: 'rgba(255,255,255,0.16)', strokeWidth: 2, radius: 24 }),
        makeTxt({ text: '4º', fontFamily: 'Oswald', fontSize: 52, align: 'left', color: '#94A3B8', x: 180, y: 1305, w: 120, h: 74 }),
        makeTxt({ text: 'Informe o nome (opcional)', fontFamily: 'Plus Jakarta Sans', fontSize: 33, fontWeight: 600, align: 'left', color: '#E2E8F0', x: 495, y: 1305, w: 470, maxWidth: 470, h: 64 }),
        makeTxt({ text: unitPlaceholder, fontFamily: 'JetBrains Mono', fontSize: 26, fontWeight: 600, align: 'right', color: '#94A3B8', x: 845, y: 1305, w: 235, h: 58 }),
        makeTxt({ text: 'Posições, nomes (inclusive empates) e valores 100% manuais', fontFamily: 'Plus Jakarta Sans', fontSize: 25, align: 'center', color: '#94A3B8', x: 540, y: 1555, w: 880, h: 56 }),
        makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, align: 'center', color: '#FDE68A', x: 540, y: 1715, w: 720, h: 52 }),
      ];
      return s;
    };

    const capa = (() => {
      const s = createDefaultStory('01 · Capa Ranking');
      s.bg = '#0B0F1A';
      s.transition = 'fade';
      s.bgConfig = { mode: 'gradient', color1: '#231A0E', color2: '#080B14', angle: 160, pattern: 'grid', patternColor: '#F59E0B', patternOpacity: 10, patternScale: 100 };
      s.layers = [
        ...makeSeqLogoLayers(540, 200, 280, 86),
        makeShape({ shapeKind: 'pill', name: 'Selo Semana', x: 540, y: 420, w: 500, h: 72, fillColor: '#F59E0B', radius: 36 }),
        makeTxt({ text: 'INFORME A SEMANA / PERÍODO', fontFamily: 'Plus Jakarta Sans', fontSize: 26, fontWeight: 800, align: 'center', letterSpacing: 2, color: '#111827', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 420, w: 460, h: 48 }),
        makeTxt({ text: 'RANKING SEMANAL\nPH PERSONAL', fontFamily: 'Oswald', fontSize: 94, align: 'center', lineHeight: 1.08, color: '#FFFFFF', x: 540, y: 740, w: 920, maxWidth: 920, h: 280 }),
        makeTxt({ text: 'Confira a seguir os destaques manuais de frequência e tonelagem.', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 500, align: 'center', lineHeight: 1.45, color: '#E2E8F0', x: 540, y: 1120, w: 840, maxWidth: 840, h: 170 }),
        makeTxt({ text: 'Arraste para ver as tabelas →', fontFamily: 'Plus Jakarta Sans', fontSize: 30, align: 'center', color: '#FACC15', x: 540, y: 1470, w: 840, h: 56 }),
        makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, align: 'center', color: '#FDE68A', x: 540, y: 1715, w: 720, h: 52 }),
      ];
      return s;
    })();

    const freq = makeRankingSlide('RANKING DE FREQUÊNCIA', 'INFORME A SEMANA · EDIÇÃO MANUAL', 'Informe treinos', '#F59E0B', '02 · Frequência');
    const ton = makeRankingSlide('RANKING DE TONELAGEM', 'INFORME A SEMANA · VOLUME MANUAL', 'Informe kg', '#EF4444', '03 · Tonelagem');

    const fechamento = (() => {
      const s = createDefaultStory('04 · Encerramento');
      s.bg = '#0B0F1A';
      s.transition = 'fade';
      s.layers = [
        ...makeSeqLogoLayers(540, 200, 280, 86),
        makeTxt({ text: 'CONSTÂNCIA CONSTRÓI\nRESULTADO', fontFamily: 'Oswald', fontSize: 82, align: 'center', lineHeight: 1.12, color: '#FFFFFF', x: 540, y: 575, w: 900, maxWidth: 900, h: 240 }),
        makeTxt({ text: 'Escreva aqui sua mensagem de parabenização aos alunos da semana.', fontFamily: 'Plus Jakarta Sans', fontSize: 36, fontWeight: 500, align: 'center', lineHeight: 1.45, color: '#CBD5E1', x: 540, y: 895, w: 840, maxWidth: 840, h: 190 }),
        makeShape({ shapeKind: 'pill', name: 'CTA Ranking', x: 540, y: 1230, w: 660, h: 98, fillColor: '#F59E0B', radius: 50 }),
        makeTxt({ text: 'INFORME O PRÓXIMO DESAFIO', fontFamily: 'Plus Jakarta Sans', fontSize: 30, fontWeight: 800, align: 'center', color: '#111827', shadowPreset: 'none', shadowBlur: 0, x: 540, y: 1230, w: 620, h: 52 }),
        makeTxt({ text: brand.handle || '@phpersonalmg', fontFamily: 'JetBrains Mono', fontSize: 28, align: 'center', color: '#FDE68A', x: 540, y: 1715, w: 720, h: 52 }),
      ];
      return s;
    })();

    return { format: 'story-9-16', stories: [capa, freq, ton, fechamento] };
  }

  if (packId === 'carrossel-educativo') {
    const slideConfigs = [
      {
        name: '01 · Capa',
        badge: 'GUIA PRÁTICO',
        title: '3 Passos Para\nStories Que\nConectam',
        body: 'Um método direto para aumentar respostas e salvamentos ainda esta semana.',
        photo: p3,
      },
      {
        name: '02 · Passo 01',
        badge: 'PASSO 01',
        title: 'Comece Com Um\nGancho Visual',
        body: 'Nos primeiros 2 segundos, contraste limpo e título legível seguram a atenção.',
        photo: p0,
      },
      {
        name: '03 · Passo 02',
        badge: 'PASSO 02',
        title: 'Use Ritmo &\nRespiro Visual',
        body: 'Alterne fotos, caixas de destaque e divisores sem poluir a Zona Segura.',
        photo: p1,
      },
      {
        name: '04 · Passo 03',
        badge: 'PASSO 03',
        title: 'Convide Para\nInteragir',
        body: 'Enquetes, checklists e perguntas transformam visualizações em conversas reais.',
        photo: p3,
      },
      {
        name: '05 · CTA Final',
        badge: 'SALVE AGORA',
        title: 'Gostou Desse\nConteúdo?',
        body: `Salve este carrossel para consultar depois e siga ${brand.handle || '@seu.usuario'}.`,
        photo: p0,
      },
    ];

    const stories: StoryDoc[] = slideConfigs.map((cfg, i) => {
      const s = createDefaultStory(cfg.name);
      s.bg = dark;
      s.transition = 'slide-left';
      s.bgConfig = {
        mode: 'gradient',
        color1: dark,
        color2: i % 2 === 0 ? primary : secondary,
        angle: 140,
        pattern: 'grid',
        patternColor: '#FFFFFF',
        patternOpacity: 10,
        patternScale: 100,
      };
      const isLast = i === slideConfigs.length - 1;
      const layers: StoryDoc['layers'] = [
        // Decorative accent circle crossing edges for continuous panorama feel
        makeShape({
          shapeKind: 'circle',
          name: 'Orbe Contínuo',
          x: i % 2 === 0 ? 1020 : 60,
          y: i % 2 === 0 ? 320 : 1040,
          w: 360,
          h: 360,
          fillMode: 'gradient',
          fillColor: primary,
          fillColor2: secondary,
          opacity: 32,
          shadowPreset: 'none',
          shadowBlur: 0,
        }),
        makeShape({
          shapeKind: 'pill',
          name: 'Numeração Slide',
          autoRole: 'slide-number',
          x: 165,
          y: 120,
          w: 160,
          h: 58,
          fillMode: 'solid',
          fillColor: 'rgba(15,23,42,0.72)',
          strokeColor: 'rgba(255,255,255,0.28)',
          strokeWidth: 2,
          labelText: `${String(i + 1).padStart(2, '0')}/${String(slideConfigs.length).padStart(2, '0')}`,
          labelColor: '#FFFFFF',
        }),
        makeShape({
          shapeKind: 'badge',
          name: 'Tag Tema',
          x: 245,
          y: 320,
          w: 320,
          h: 64,
          fillMode: 'gradient',
          fillColor: primary,
          fillColor2: secondary,
          radius: 18,
          labelText: cfg.badge,
          labelColor: '#FFFFFF',
        }),
        makeTxt({
          text: cfg.title,
          fontFamily: brand.primaryFont || 'Playfair Display',
          fontSize: i === 0 ? 86 : 74,
          align: 'left',
          x: 525,
          y: 585,
          w: 880,
          h: 310,
          maxWidth: 860,
          color: light,
          animation: { type: 'slide-up', duration: 0.7, delay: 0.1 },
        }),
        makeShape({
          shapeKind: 'line',
          name: 'Divisor Editorial',
          x: 235,
          y: 785,
          w: 300,
          h: 16,
          fillMode: 'gradient',
          fillColor: accent,
          fillColor2: secondary,
          strokeWidth: 8,
          shadowPreset: 'none',
          shadowBlur: 0,
        }),
        makeTxt({
          text: cfg.body,
          fontFamily: brand.secondaryFont || 'Montserrat',
          fontSize: 38,
          fontWeight: 500,
          align: 'left',
          x: 525,
          y: 930,
          w: 880,
          h: 180,
          maxWidth: 860,
          color: '#E2E8F0',
          animation: { type: 'fade', duration: 0.8, delay: 0.25 },
        }),
        makeTxt({
          text: brand.handle || '@seu.usuario',
          fontFamily: brand.secondaryFont || 'Montserrat',
          fontSize: 28,
          fontWeight: 700,
          align: 'left',
          x: 260,
          y: 1220,
          w: 360,
          h: 64,
          color: '#CBD5E1',
          shadowPreset: 'none',
          shadowBlur: 0,
        }),
      ];

      if (!isLast) {
        layers.push(
          makeShape({
            shapeKind: 'swipe-tag',
            name: 'Seta Arraste',
            autoRole: 'swipe-arrow',
            x: 840,
            y: 1220,
            w: 270,
            h: 68,
            fillMode: 'gradient',
            fillColor: primary,
            fillColor2: secondary,
            labelText: 'ARRASTE',
            labelColor: '#FFFFFF',
          })
        );
      } else {
        layers.push(
          makeShape({
            shapeKind: 'pill',
            name: 'Botão Salvar',
            x: 830,
            y: 1220,
            w: 290,
            h: 68,
            fillMode: 'solid',
            fillColor: accent,
            labelText: 'SALVAR POST',
            labelColor: '#0F172A',
          })
        );
      }

      s.layers = layers;
      return s;
    });

    return { format: 'carousel-4-5', stories };
  }

  if (packId === 'lancamento-5') {
    const plan: Array<{ name: string; tpl: BuiltInTemplateId }> = [
      { name: '01 · Aviso', tpl: 'bom-dia-lembrete' },
      { name: '02 · Contexto', tpl: 'informativo' },
      { name: '03 · Revelação', tpl: 'lancamento' },
      { name: '04 · Prova Social', tpl: 'depoimento' },
      { name: '05 · Agenda & Link', tpl: 'agenda-semana' },
    ];
    const stories = plan.map((item) => {
      const base = createDefaultStory(item.name);
      const built = buildTemplateStory(item.tpl, base, demos, brand);
      built.transition = 'fade';
      return built;
    });
    return { format: 'story-9-16', stories };
  }

  if (packId === 'bastidores-4') {
    const plan: Array<{ name: string; tpl: BuiltInTemplateId }> = [
      { name: '01 · Bom Dia', tpl: 'rotina' },
      { name: '02 · Treino & Café', tpl: 'treino-cafe' },
      { name: '03 · Look & Enquete', tpl: 'look' },
      { name: '04 · Caixinha', tpl: 'caixinha' },
    ];
    const stories = plan.map((item) => {
      const base = createDefaultStory(item.name);
      const built = buildTemplateStory(item.tpl, base, demos, brand);
      built.transition = 'slide-left';
      return built;
    });
    return { format: 'story-9-16', stories };
  }

  // estudo-caso-4 (4:5 Carousel adapted cleanly!)
  const plan: Array<{ name: string; tpl: BuiltInTemplateId }> = [
    { name: '01 · Capa', tpl: 'informativo' },
    { name: '02 · Antes & Depois', tpl: 'antes-depois' },
    { name: '03 · Depoimento', tpl: 'depoimento' },
    { name: '04 · Convite CTA', tpl: 'lancamento' },
  ];
  const stories = plan.map((item) => {
    const base = createDefaultStory(item.name);
    const built916 = buildTemplateStory(item.tpl, base, demos, brand);
    const adapted = adaptStoryToFormat(built916, 'story-9-16', 'carousel-4-5');
    adapted.transition = 'slide-left';
    return adapted;
  });
  return { format: 'carousel-4-5', stories };
}

