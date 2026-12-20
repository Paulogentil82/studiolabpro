import {
  BrandKit,
  CanvasFormatId,
  DemoPhotoItem,
  GridLayer,
  ImageLayer,
  ShapeLayer,
  StickerTextLayer,
  StoryDoc,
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

export type TemplateCategory = 'Rotina' | 'Vendas' | 'Editorial' | 'Engajamento' | 'Viagem';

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
  | 'treino-cafe';

export interface BuiltInTemplateMeta {
  id: BuiltInTemplateId;
  title: string;
  subtitle: string;
  category: TemplateCategory;
  accentFrom: string;
  accentTo: string;
}

export const BUILTIN_TEMPLATES: BuiltInTemplateMeta[] = [
  {
    id: 'rotina',
    title: 'Rotina Diária',
    subtitle: 'Foto em arco, checklist interativo e player musical',
    category: 'Rotina',
    accentFrom: '#D7A97C',
    accentTo: '#5A3820',
  },
  {
    id: 'bom-dia-lembrete',
    title: 'Bom Dia Lembrete',
    subtitle: 'Sombra palmeira, notificação estilo iOS e relógio',
    category: 'Rotina',
    accentFrom: '#EA580C',
    accentTo: '#FACC15',
  },
  {
    id: 'treino-cafe',
    title: 'Treino & Café',
    subtitle: 'Moldura REC, grade dupla, checklist e enquete',
    category: 'Rotina',
    accentFrom: '#059669',
    accentTo: '#1E293B',
  },
  {
    id: 'lancamento',
    title: 'Lançamento & Oferta',
    subtitle: 'Calendário em destaque, título degradê e botão CTA',
    category: 'Vendas',
    accentFrom: '#845EF7',
    accentTo: '#360B3F',
  },
  {
    id: 'depoimento',
    title: 'Prova Social 5★',
    subtitle: 'Raio solar diagonal, estrelas, depoimento e link',
    category: 'Vendas',
    accentFrom: '#F59E0B',
    accentTo: '#1E1B4B',
  },
  {
    id: 'agenda-semana',
    title: 'Agenda & Evento',
    subtitle: 'Sombra arco solar, calendário, pauta e botão CTA',
    category: 'Vendas',
    accentFrom: '#B45309',
    accentTo: '#3C2A21',
  },
  {
    id: 'look',
    title: 'Look do Dia',
    subtitle: 'Editorial vertical, enquete votável e assinatura @',
    category: 'Editorial',
    accentFrom: '#C99672',
    accentTo: '#3C2A21',
  },
  {
    id: 'review',
    title: 'Review Café Latte',
    subtitle: 'Polaroid inclinada, filtro Café Latte e nota 5★',
    category: 'Editorial',
    accentFrom: '#C89F7C',
    accentTo: '#4A2C1D',
  },
  {
    id: 'informativo',
    title: 'Card Informativo',
    subtitle: 'Fundo escuro com sombra Gobo, relógio e Glassmorphism',
    category: 'Editorial',
    accentFrom: '#4C1D95',
    accentTo: '#0F172A',
  },
  {
    id: 'antes-depois',
    title: 'Antes & Depois',
    subtitle: 'Grade dupla editável com selos de contraste',
    category: 'Engajamento',
    accentFrom: '#845EF7',
    accentTo: '#FF6B8B',
  },
  {
    id: 'caixinha',
    title: 'Caixinha Aberta',
    subtitle: 'Sombra monstera, foto em arco e caixa de pergunta',
    category: 'Engajamento',
    accentFrom: '#3D5E46',
    accentTo: '#A3B18A',
  },
  {
    id: 'viagem-35mm',
    title: 'Diário 35mm',
    subtitle: 'Moldura Kodak 35mm, filtro Fuji 400H, grão e clima',
    category: 'Viagem',
    accentFrom: '#2D6B84',
    accentTo: '#EBD6B9',
  },
  {
    id: 'polaroid',
    title: 'Polaroid Vintage',
    subtitle: 'Duas polaroids inclinadas com legendas e grão 35mm',
    category: 'Viagem',
    accentFrom: '#EA580C',
    accentTo: '#1B1642',
  },
  {
    id: 'mural-4',
    title: 'Mural 2×2 Semana',
    subtitle: 'Grade interativa de 4 fotos, filtro Terracota e música',
    category: 'Viagem',
    accentFrom: '#C26D4A',
    accentTo: '#2A1D17',
  },
];

export function buildTemplateStory(
  tplId: BuiltInTemplateId,
  baseStory: StoryDoc,
  demos: DemoPhotoItem[],
  brand: BrandKit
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
        title: '24',
        subtitle: 'Horários Abertos',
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
          { text: 'Terça-feira · 10h00 e 15h00', checked: true },
          { text: 'Quinta-feira · 14h30 (Última vaga)', checked: true },
          { text: 'Sexta-feira · 09h00 e 16h30', checked: false },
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
  } else {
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
}

export const SEQUENCE_PACKS: SequencePackMeta[] = [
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
  brand: BrandKit
): { format: CanvasFormatId; stories: StoryDoc[] } {
  const uid = () => `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const primary = brand.colors[0] || '#845EF7';
  const secondary = brand.colors[1] || '#FF6B8B';
  const accent = brand.colors[2] || '#F59E0B';
  const light = brand.colors[3] || '#FDF6EC';
  const dark = brand.colors[4] || '#0F172A';
  const p0 = demos[0]?.assetId || 'demo_cafe_manha';
  const p1 = demos[1]?.assetId || 'demo_golden_hour';
  const p3 = demos[3]?.assetId || 'demo_dark_studio';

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
    maxWidth: 820,
    outlineColor: '#FFFFFF',
    outlineWidth: 0,
    ...partial,
  });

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

