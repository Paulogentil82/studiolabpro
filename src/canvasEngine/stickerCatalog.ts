import { trimTransparentCanvas } from './renderer';

export type CatalogEditoria =
  | 'Todos'
  | 'Formas Geométricas'
  | 'Badges Instagram'
  | 'Rotina & Dias'
  | 'Vendas & CTA'
  | 'Setas & Doodles'
  | 'Lifestyle'
  | 'Treino & Café'
  | 'Selos & Fitas';

export interface CatalogStickerDef {
  id: string;
  name: string;
  editoria: Exclude<CatalogEditoria, 'Todos'>;
  draw: (ctx: CanvasRenderingContext2D, color: string, accent: string) => void;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawStar4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const rad = i % 2 === 0 ? r : r * 0.24;
    const a = (i * Math.PI) / 4;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    else ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

function drawTextSticker(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  color: string,
  sub?: string,
  accent?: string
) {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.fillText(text, 300, sub ? 275 : 300);
  if (sub) {
    ctx.fillStyle = accent || color;
    ctx.font = '700 28px "Montserrat", sans-serif';
    ctx.fillText(sub, 300, 345);
  }
}

function drawPillSticker(
  ctx: CanvasRenderingContext2D,
  text: string,
  bgColor: string,
  textColor: string,
  outline = false
) {
  ctx.font = '800 42px "Montserrat", sans-serif';
  const tw = ctx.measureText(text).width;
  const w = tw + 96;
  const h = 104;
  drawRoundedRect(ctx, 300 - w / 2, 300 - h / 2, w, h, 52);
  if (outline) {
    ctx.lineWidth = 6;
    ctx.strokeStyle = bgColor;
    ctx.stroke();
    ctx.fillStyle = bgColor;
  } else {
    ctx.fillStyle = bgColor;
    ctx.fill();
    ctx.fillStyle = textColor;
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 300, 302);
}

function drawRegularPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  sides: number,
  radius: number,
  rotation = -Math.PI / 2
) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rotation + (i * Math.PI * 2) / sides;
    const x = cx + Math.cos(a) * radius;
    const y = cy + Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawStarburst(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  points: number,
  outerR: number,
  innerR: number
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / points - Math.PI / 2;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export const CATALOG_EDITORIAS: CatalogEditoria[] = [
  'Todos',
  'Formas Geométricas',
  'Badges Instagram',
  'Rotina & Dias',
  'Vendas & CTA',
  'Setas & Doodles',
  'Lifestyle',
  'Treino & Café',
  'Selos & Fitas',
];

export const STORYLABS_STICKER_CATALOG: CatalogStickerDef[] = [
  // ==================== ROTINA & DIAS ====================
  {
    id: 'cat_bom_dia',
    name: 'Bom dia editorial',
    editoria: 'Rotina & Dias',
    draw: (ctx, color, accent) => {
      drawTextSticker(ctx, 'bom dia', 'italic 700 108px "Playfair Display", serif', color, 'NOVA MANHÃ', accent);
    },
  },
  {
    id: 'cat_segunda',
    name: 'Segunda-feira',
    editoria: 'Rotina & Dias',
    draw: (ctx, color, accent) => {
      drawTextSticker(ctx, 'SEGUNDA', '800 84px "Syne", sans-serif', color, 'RECOMEÇO · FOCO', accent);
    },
  },
  {
    id: 'cat_sextou',
    name: 'Sextou',
    editoria: 'Rotina & Dias',
    draw: (ctx, color, accent) => {
      ctx.fillStyle = accent;
      drawStar4(ctx, 128, 250, 26);
      drawStar4(ctx, 472, 345, 22);
      drawTextSticker(ctx, 'sextou!', '700 124px "Caveat", cursive', color);
    },
  },
  {
    id: 'cat_domingou',
    name: 'Domingo leve',
    editoria: 'Rotina & Dias',
    draw: (ctx, color, accent) => {
      drawTextSticker(ctx, 'Domingo', 'italic 700 98px "DM Serif Display", serif', color, 'MODO DESCANSO', accent);
    },
  },
  {
    id: 'cat_rotina',
    name: 'Minha Rotina',
    editoria: 'Rotina & Dias',
    draw: (ctx, color, accent) => {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, 84, 232, 432, 136, 68);
      ctx.stroke();
      drawTextSticker(ctx, 'MINHA ROTINA', '700 44px "Montserrat", sans-serif', color);
    },
  },
  {
    id: 'cat_off_hoje',
    name: 'Modo Foco',
    editoria: 'Rotina & Dias',
    draw: (ctx, color, accent) => drawPillSticker(ctx, 'MODO FOCO', accent, color === '#FFFFFF' ? '#FFFFFF' : '#0F172A'),
  },

  // ==================== VENDAS & CTA ====================
  {
    id: 'cat_link_bio',
    name: 'Link na Bio',
    editoria: 'Vendas & CTA',
    draw: (ctx, color, accent) => {
      drawPillSticker(ctx, 'LINK NA BIO ↗', accent, '#FFFFFF');
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, 108, 236, 384, 128, 64);
      ctx.stroke();
    },
  },
  {
    id: 'cat_novidade',
    name: 'Novidade no Ar',
    editoria: 'Vendas & CTA',
    draw: (ctx, color, accent) => {
      ctx.fillStyle = accent;
      drawStar4(ctx, 300, 204, 24);
      drawTextSticker(ctx, 'NOVIDADE', '800 76px "Syne", sans-serif', color, 'ACABOU DE CHEGAR', accent);
    },
  },
  {
    id: 'cat_reposicao',
    name: 'Reposição',
    editoria: 'Vendas & CTA',
    draw: (ctx, color, accent) => drawPillSticker(ctx, 'REPOSIÇÃO DISPONÍVEL', color, accent, true),
  },
  {
    id: 'cat_ultimas',
    name: 'Últimas Unidades',
    editoria: 'Vendas & CTA',
    draw: (ctx, color, accent) => {
      drawRoundedRect(ctx, 74, 244, 452, 112, 24);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 36px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('ÚLTIMAS UNIDADES', 300, 301);
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, 64, 234, 472, 132, 30);
      ctx.stroke();
    },
  },
  {
    id: 'cat_confira',
    name: 'Toque Aqui',
    editoria: 'Vendas & CTA',
    draw: (ctx, color, accent) => {
      drawPillSticker(ctx, 'TOQUE PARA VER', color, '#0F172A');
      ctx.fillStyle = accent;
      drawStar4(ctx, 515, 248, 22);
    },
  },
  {
    id: 'cat_bastidores',
    name: 'Bastidores',
    editoria: 'Vendas & CTA',
    draw: (ctx, color, accent) => {
      drawTextSticker(ctx, 'bastidores', 'italic 700 96px "Playfair Display", serif', color, 'POR TRÁS DAS CÂMERAS', accent);
    },
  },

  // ==================== SETAS & DOODLES ====================
  {
    id: 'cat_seta_curva',
    name: 'Seta Curva',
    editoria: 'Setas & Doodles',
    draw: (ctx, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(140, 210);
      ctx.bezierCurveTo(260, 150, 420, 230, 410, 390);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(355, 345);
      ctx.lineTo(410, 396);
      ctx.lineTo(458, 338);
      ctx.stroke();
    },
  },
  {
    id: 'cat_seta_loop',
    name: 'Seta Loop',
    editoria: 'Setas & Doodles',
    draw: (ctx, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 13;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(120, 360);
      ctx.bezierCurveTo(220, 380, 340, 290, 290, 220);
      ctx.bezierCurveTo(240, 160, 180, 250, 270, 300);
      ctx.bezierCurveTo(350, 340, 430, 310, 470, 240);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(416, 242);
      ctx.lineTo(474, 236);
      ctx.lineTo(476, 294);
      ctx.stroke();
    },
  },
  {
    id: 'cat_brilhos',
    name: 'Trio de Brilhos',
    editoria: 'Setas & Doodles',
    draw: (ctx, color, accent) => {
      ctx.fillStyle = color;
      drawStar4(ctx, 290, 290, 96);
      ctx.fillStyle = accent;
      drawStar4(ctx, 410, 200, 48);
      ctx.fillStyle = color;
      drawStar4(ctx, 188, 386, 38);
    },
  },
  {
    id: 'cat_sublinhado',
    name: 'Traço Sublinhado',
    editoria: 'Setas & Doodles',
    draw: (ctx, color, accent) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 16;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(90, 300);
      ctx.quadraticCurveTo(300, 250, 510, 292);
      ctx.stroke();
      ctx.strokeStyle = accent;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(140, 336);
      ctx.quadraticCurveTo(310, 304, 472, 332);
      ctx.stroke();
    },
  },
  {
    id: 'cat_coracao_doodle',
    name: 'Coração Traço',
    editoria: 'Setas & Doodles',
    draw: (ctx, color, accent) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(300, 420);
      ctx.bezierCurveTo(120, 310, 145, 165, 245, 185);
      ctx.bezierCurveTo(278, 192, 296, 224, 300, 240);
      ctx.bezierCurveTo(304, 224, 322, 192, 355, 185);
      ctx.bezierCurveTo(455, 165, 480, 310, 300, 420);
      ctx.stroke();
      ctx.fillStyle = accent;
      drawStar4(ctx, 444, 182, 26);
    },
  },
  {
    id: 'cat_circulo_doodle',
    name: 'Círculo Destaque',
    editoria: 'Setas & Doodles',
    draw: (ctx, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(300, 300, 210, 96, -0.06, 0.2, Math.PI * 2.08);
      ctx.stroke();
    },
  },

  // ==================== LIFESTYLE ====================
  {
    id: 'cat_look',
    name: 'Look do Dia',
    editoria: 'Lifestyle',
    draw: (ctx, color, accent) => {
      drawTextSticker(ctx, 'LOOK DO DIA', '700 66px "Playfair Display", serif', color, 'DETALHES QUE AMAMOS', accent);
    },
  },
  {
    id: 'cat_detalhes',
    name: 'Detalhes',
    editoria: 'Lifestyle',
    draw: (ctx, color, accent) => {
      drawTextSticker(ctx, 'detalhes', '700 120px "Caveat", cursive', color, '• ESSÊNCIA •', accent);
    },
  },
  {
    id: 'cat_skincare',
    name: 'Self Care',
    editoria: 'Lifestyle',
    draw: (ctx, color, accent) => {
      drawTextSticker(ctx, 'SELF CARE', '600 72px "Cormorant Garamond", serif', color, 'MOMENTO DE CUIDADO', accent);
    },
  },
  {
    id: 'cat_gratidao',
    name: 'Gratidão',
    editoria: 'Lifestyle',
    draw: (ctx, color, accent) => {
      drawTextSticker(ctx, 'gratidão', 'italic 700 106px "Playfair Display", serif', color);
      ctx.fillStyle = accent;
      drawStar4(ctx, 484, 244, 24);
    },
  },
  {
    id: 'cat_memorias',
    name: 'Memórias',
    editoria: 'Lifestyle',
    draw: (ctx, color, accent) => {
      drawTextSticker(ctx, 'memórias', '700 110px "Caveat", cursive', color, 'PARA RECORDAR', accent);
    },
  },
  {
    id: 'cat_vibe',
    name: 'Vibe de Hoje',
    editoria: 'Lifestyle',
    draw: (ctx, color, accent) => drawPillSticker(ctx, 'VIBE DE HOJE ✦', color, accent, true),
  },

  // ==================== TREINO & CAFÉ ====================
  {
    id: 'cat_cafe',
    name: 'Hora do Café',
    editoria: 'Treino & Café',
    draw: (ctx, color, accent) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      // Steam lines
      ctx.beginPath();
      ctx.moveTo(265, 195);
      ctx.quadraticCurveTo(255, 165, 270, 145);
      ctx.moveTo(315, 195);
      ctx.quadraticCurveTo(305, 165, 320, 145);
      ctx.stroke();
      // Cup
      drawRoundedRect(ctx, 215, 215, 150, 115, 24);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(365, 268, 32, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.font = '800 34px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('COFFEE TIME', 300, 384);
    },
  },
  {
    id: 'cat_treino_pago',
    name: 'Treino Pago',
    editoria: 'Treino & Café',
    draw: (ctx, color, accent) => {
      drawPillSticker(ctx, 'TREINO PAGO ✓', accent, '#FFFFFF');
      ctx.fillStyle = color;
      drawStar4(ctx, 98, 250, 20);
    },
  },
  {
    id: 'cat_feito',
    name: '100% Feito',
    editoria: 'Treino & Café',
    draw: (ctx, color, accent) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(300, 300, 128, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = accent;
      ctx.font = '800 56px "Syne", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('100%', 300, 282);
      ctx.fillStyle = color;
      ctx.font = '700 28px "Montserrat", sans-serif';
      ctx.fillText('CONCLUÍDO', 300, 342);
    },
  },
  {
    id: 'cat_meta',
    name: 'Foco na Meta',
    editoria: 'Treino & Café',
    draw: (ctx, color, accent) => {
      drawTextSticker(ctx, 'SEM DESCULPAS', '700 66px "Oswald", sans-serif', color, 'DISCIPLINA DIÁRIA', accent);
    },
  },

  // ==================== SELOS & FITAS ====================
  {
    id: 'cat_washi_tape',
    name: 'Fita Washi Tape',
    editoria: 'Selos & Fitas',
    draw: (ctx, color) => {
      ctx.save();
      ctx.translate(300, 300);
      ctx.rotate(-0.14);
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-180, -48);
      ctx.lineTo(180, -48);
      ctx.lineTo(166, -24);
      ctx.lineTo(182, 0);
      ctx.lineTo(168, 24);
      ctx.lineTo(180, 48);
      ctx.lineTo(-180, 48);
      ctx.lineTo(-168, 24);
      ctx.lineTo(-182, 0);
      ctx.lineTo(-166, -24);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    },
  },
  {
    id: 'cat_selo_circular',
    name: 'Selo Original',
    editoria: 'Selos & Fitas',
    draw: (ctx, color, accent) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(300, 300, 142, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([12, 10]);
      ctx.strokeStyle = accent;
      ctx.beginPath();
      ctx.arc(300, 300, 120, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.font = '800 32px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('STORY', 300, 282);
      ctx.fillStyle = accent;
      ctx.font = '700 26px "Playfair Display", serif';
      ctx.fillText('original', 300, 322);
    },
  },
  {
    id: 'cat_rec',
    name: 'Selo REC Câmera',
    editoria: 'Selos & Fitas',
    draw: (ctx, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      drawRoundedRect(ctx, 165, 250, 270, 100, 24);
      ctx.stroke();
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(220, 300, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.font = '800 44px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('REC', 256, 302);
    },
  },
  {
    id: 'cat_moldura_cantos',
    name: 'Cantos Visor',
    editoria: 'Selos & Fitas',
    draw: (ctx, color) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 10;
      ctx.lineCap = 'square';
      const pad = 110;
      const len = 64;
      // TL
      ctx.beginPath();
      ctx.moveTo(pad, pad + len);
      ctx.lineTo(pad, pad);
      ctx.lineTo(pad + len, pad);
      // TR
      ctx.moveTo(600 - pad - len, pad);
      ctx.lineTo(600 - pad, pad);
      ctx.lineTo(600 - pad, pad + len);
      // BR
      ctx.moveTo(600 - pad, 600 - pad - len);
      ctx.lineTo(600 - pad, 600 - pad);
      ctx.lineTo(600 - pad - len, 600 - pad);
      // BL
      ctx.moveTo(pad + len, 600 - pad);
      ctx.lineTo(pad, 600 - pad);
      ctx.lineTo(pad, 600 - pad - len);
      ctx.stroke();
    },
  },

  // ==================== FORMAS GEOMÉTRICAS ====================
  {
    id: 'geo_arco_editorial',
    name: 'Arco Editorial',
    editoria: 'Formas Geométricas',
    draw: (ctx, color, accent) => {
      // Filled arch backdrop + inner offset stroke
      const w = 260;
      const h = 340;
      const x = 300 - w / 2;
      const y = 300 - h / 2;
      const r = w / 2;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + r);
      ctx.arc(300, y + r, r, Math.PI, 0);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 8;
      ctx.beginPath();
      const pad = 18;
      ctx.moveTo(x + pad, y + h - pad);
      ctx.lineTo(x + pad, y + r + 4);
      ctx.arc(300, y + r + 4, r - pad, Math.PI, 0);
      ctx.lineTo(x + w - pad, y + h - pad);
      ctx.closePath();
      ctx.stroke();
    },
  },
  {
    id: 'geo_anel_duplo',
    name: 'Anel Duplo',
    editoria: 'Formas Geométricas',
    draw: (ctx, color, accent) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(300, 300, 152, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.arc(300, 300, 122, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = accent;
      drawStar4(ctx, 412, 188, 28);
    },
  },
  {
    id: 'geo_hexagono',
    name: 'Hexágono Pro',
    editoria: 'Formas Geométricas',
    draw: (ctx, color, accent) => {
      ctx.fillStyle = accent;
      ctx.globalAlpha = 0.22;
      drawRegularPolygon(ctx, 300, 300, 6, 154, -Math.PI / 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.strokeStyle = color;
      ctx.lineWidth = 10;
      ctx.lineJoin = 'round';
      drawRegularPolygon(ctx, 300, 300, 6, 154, -Math.PI / 2);
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 5;
      drawRegularPolygon(ctx, 300, 300, 6, 124, -Math.PI / 2);
      ctx.stroke();
    },
  },
  {
    id: 'geo_estrela_12',
    name: 'Selo Estrela 12',
    editoria: 'Formas Geométricas',
    draw: (ctx, color, accent) => {
      ctx.fillStyle = accent;
      drawStarburst(ctx, 300, 300, 12, 162, 126);
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 6;
      drawStarburst(ctx, 300, 300, 12, 140, 108);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(300, 300, 18, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    id: 'geo_grade_pontos',
    name: 'Grade de Pontos',
    editoria: 'Formas Geométricas',
    draw: (ctx, color, accent) => {
      const cols = 5;
      const rows = 5;
      const gap = 58;
      const startX = 300 - ((cols - 1) * gap) / 2;
      const startY = 300 - ((rows - 1) * gap) / 2;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const isDiag = r === c || r + c === cols - 1;
          ctx.fillStyle = isDiag ? accent : color;
          ctx.beginPath();
          ctx.arc(startX + c * gap, startY + r * gap, isDiag ? 14 : 10, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
  },
  {
    id: 'geo_moldura_offset',
    name: 'Moldura Offset',
    editoria: 'Formas Geométricas',
    draw: (ctx, color, accent) => {
      ctx.fillStyle = accent;
      drawRoundedRect(ctx, 168, 178, 290, 270, 28);
      ctx.fill();

      ctx.fillStyle = color;
      drawRoundedRect(ctx, 142, 152, 290, 270, 28);
      ctx.fill();

      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 6;
      drawRoundedRect(ctx, 142, 152, 290, 270, 28);
      ctx.stroke();
    },
  },
  {
    id: 'geo_bauhaus',
    name: 'Meia-Lua Bauhaus',
    editoria: 'Formas Geométricas',
    draw: (ctx, color, accent) => {
      // Top semicircle
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(300, 282, 140, Math.PI, 0);
      ctx.closePath();
      ctx.fill();

      // Bottom inverted semicircle
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(300, 318, 140, 0, Math.PI);
      ctx.closePath();
      ctx.fill();

      // Divider pill dot
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(465, 300, 20, 0, Math.PI * 2);
      ctx.fill();
    },
  },
  {
    id: 'geo_losango',
    name: 'Losango Duplo',
    editoria: 'Formas Geométricas',
    draw: (ctx, color, accent) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(300, 126);
      ctx.lineTo(446, 300);
      ctx.lineTo(300, 474);
      ctx.lineTo(154, 300);
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(300, 190);
      ctx.lineTo(392, 300);
      ctx.lineTo(300, 410);
      ctx.lineTo(208, 300);
      ctx.closePath();
      ctx.fill();
    },
  },
  {
    id: 'geo_blob_organico',
    name: 'Forma Orgânica',
    editoria: 'Formas Geométricas',
    draw: (ctx, color, accent) => {
      const drawBlob = (ox: number, oy: number) => {
        ctx.beginPath();
        ctx.moveTo(300 + ox, 152 + oy);
        ctx.bezierCurveTo(422 + ox, 138 + oy, 466 + ox, 240 + oy, 434 + ox, 336 + oy);
        ctx.bezierCurveTo(404 + ox, 430 + oy, 294 + ox, 466 + oy, 204 + ox, 416 + oy);
        ctx.bezierCurveTo(126 + ox, 372 + oy, 134 + ox, 250 + oy, 198 + ox, 188 + oy);
        ctx.bezierCurveTo(234 + ox, 154 + oy, 266 + ox, 156 + oy, 300 + ox, 152 + oy);
        ctx.closePath();
      };
      ctx.fillStyle = accent;
      drawBlob(12, 14);
      ctx.fill();

      ctx.strokeStyle = color;
      ctx.lineWidth = 10;
      drawBlob(-10, -10);
      ctx.stroke();
    },
  },
  {
    id: 'geo_capsula_grad',
    name: 'Cápsula Degradê',
    editoria: 'Formas Geométricas',
    draw: (ctx, color, accent) => {
      const grad = ctx.createLinearGradient(110, 230, 490, 370);
      grad.addColorStop(0, accent);
      grad.addColorStop(1, color);
      drawRoundedRect(ctx, 110, 236, 380, 128, 64);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = '#FFFFFF';
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, 124, 250, 352, 100, 50);
      ctx.stroke();
      ctx.globalAlpha = 1;
    },
  },

  // ==================== BADGES INSTAGRAM ====================
  {
    id: 'ig_verificado',
    name: 'Selo Verificado',
    editoria: 'Badges Instagram',
    draw: (ctx, _color, accent) => {
      // Classic verified scalloped badge (uses IG blue if default violet, else accent)
      const badgeColor = accent.toLowerCase() === '#845ef7' ? '#0095F6' : accent;
      ctx.fillStyle = badgeColor;
      drawStarburst(ctx, 300, 300, 10, 146, 122);
      ctx.fill();

      // Crisp white checkmark
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 22;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(238, 304);
      ctx.lineTo(282, 346);
      ctx.lineTo(366, 256);
      ctx.stroke();
    },
  },
  {
    id: 'ig_ao_vivo',
    name: 'Badge AO VIVO',
    editoria: 'Badges Instagram',
    draw: (ctx) => {
      const grad = ctx.createLinearGradient(130, 235, 470, 365);
      grad.addColorStop(0, '#D92D7A');
      grad.addColorStop(0.55, '#E1306C');
      grad.addColorStop(1, '#F77737');
      drawRoundedRect(ctx, 130, 240, 340, 120, 28);
      ctx.fillStyle = grad;
      ctx.fill();

      // Signal dot + ring
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(196, 300, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(196, 300, 26, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 46px "Montserrat", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('AO VIVO', 240, 302);
    },
  },
  {
    id: 'ig_melhores_amigos',
    name: 'Melhores Amigos',
    editoria: 'Badges Instagram',
    draw: (ctx) => {
      drawRoundedRect(ctx, 74, 244, 452, 112, 56);
      ctx.fillStyle = '#1ED760';
      ctx.fill();

      // White 5-point star inside left circle
      ctx.fillStyle = '#FFFFFF';
      const cx = 132;
      const cy = 300;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 28 : 13;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 32px "Montserrat", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('MELHORES AMIGOS', 176, 302);
    },
  },
  {
    id: 'ig_novo_post',
    name: 'NEW POST IG',
    editoria: 'Badges Instagram',
    draw: (ctx) => {
      // Classic IG story ring gradient border on white card
      const grad = ctx.createLinearGradient(96, 226, 504, 374);
      grad.addColorStop(0, '#FEDA75');
      grad.addColorStop(0.35, '#FA7E1E');
      grad.addColorStop(0.7, '#D62976');
      grad.addColorStop(1, '#962FBF');

      drawRoundedRect(ctx, 96, 232, 408, 136, 34);
      ctx.fillStyle = grad;
      ctx.fill();

      drawRoundedRect(ctx, 108, 244, 384, 112, 26);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      ctx.fillStyle = grad;
      ctx.font = '800 48px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('NEW POST', 300, 302);
    },
  },
  {
    id: 'ig_localizacao',
    name: 'Pin Localização',
    editoria: 'Badges Instagram',
    draw: (ctx, _color, accent) => {
      drawRoundedRect(ctx, 84, 242, 432, 116, 26);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      // Map Pin icon
      const px = 142;
      const py = 294;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(px, py - 8, 22, Math.PI, 0);
      ctx.lineTo(px, py + 32);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(px, py - 8, 8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.font = '800 36px "Montserrat", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('LOCALIZAÇÃO', 184, 302);
    },
  },
  {
    id: 'ig_mencao',
    name: 'Menção @IG',
    editoria: 'Badges Instagram',
    draw: (ctx) => {
      drawRoundedRect(ctx, 90, 242, 420, 116, 26);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      const grad = ctx.createLinearGradient(120, 250, 480, 350);
      grad.addColorStop(0, '#F58529');
      grad.addColorStop(0.5, '#DD2A7B');
      grad.addColorStop(1, '#8134AF');
      ctx.fillStyle = grad;
      ctx.font = '800 44px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('@SEU.PERFIL', 300, 302);
    },
  },
  {
    id: 'ig_hashtag',
    name: 'Hashtag #IG',
    editoria: 'Badges Instagram',
    draw: (ctx, _color, accent) => {
      drawRoundedRect(ctx, 108, 242, 384, 116, 26);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.font = '800 46px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('#NOVIDADE', 300, 302);
    },
  },
  {
    id: 'ig_link_sticker',
    name: 'Sticker Link IG',
    editoria: 'Badges Instagram',
    draw: (ctx, _color, accent) => {
      const linkBlue = accent.toLowerCase() === '#845ef7' ? '#0095F6' : accent;
      drawRoundedRect(ctx, 74, 242, 452, 116, 28);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      // Chain link icon
      ctx.save();
      ctx.translate(134, 300);
      ctx.rotate(-Math.PI / 4);
      ctx.strokeStyle = linkBlue;
      ctx.lineWidth = 8;
      drawRoundedRect(ctx, -28, -12, 32, 24, 12);
      ctx.stroke();
      drawRoundedRect(ctx, -4, -12, 32, 24, 12);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = linkBlue;
      ctx.font = '800 35px "Montserrat", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('ACESSE O LINK', 184, 302);
    },
  },
  {
    id: 'ig_enquete_mini',
    name: 'Badge SIM / NÃO',
    editoria: 'Badges Instagram',
    draw: (ctx, _color, accent) => {
      // Split white pill with divider
      drawRoundedRect(ctx, 96, 238, 408, 124, 30);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      // Right side subtle tint
      ctx.save();
      drawRoundedRect(ctx, 96, 238, 408, 124, 30);
      ctx.clip();
      ctx.fillStyle = '#F1F5F9';
      ctx.fillRect(300, 238, 204, 124);
      ctx.restore();

      // Center divider
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(298, 250, 4, 100);

      ctx.font = '800 44px "Montserrat", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#10B981';
      ctx.fillText('SIM', 198, 302);
      ctx.fillStyle = accent;
      ctx.fillText('NÃO', 402, 302);
    },
  },
  {
    id: 'ig_audio_original',
    name: 'Áudio Reels',
    editoria: 'Badges Instagram',
    draw: (ctx, color, accent) => {
      drawRoundedRect(ctx, 76, 248, 448, 104, 52);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.86)';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Equalizer bars
      const bars = [20, 38, 26, 44, 18];
      ctx.fillStyle = accent;
      bars.forEach((bh, i) => {
        drawRoundedRect(ctx, 118 + i * 13, 300 - bh / 2, 7, bh, 4);
        ctx.fill();
      });

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 30px "Montserrat", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('ÁUDIO ORIGINAL', 202, 302);
    },
  },
];

export function renderCatalogSticker(
  def: CatalogStickerDef,
  color: string,
  accent: string
): { canvas: HTMLCanvasElement; dataUrl: string; width: number; height: number } {
  const off = document.createElement('canvas');
  off.width = 600;
  off.height = 600;
  const ctx = off.getContext('2d');
  if (ctx) {
    ctx.save();
    def.draw(ctx, color, accent);
    ctx.restore();
  }
  const trimmed = trimTransparentCanvas(off, 18);
  return {
    canvas: trimmed,
    dataUrl: trimmed.toDataURL('image/png'),
    width: trimmed.width,
    height: trimmed.height,
  };
}

// ==================== CURATED COLOR PALETTES (STORYLABS STYLE) ====================
export interface CuratedPalette {
  id: string;
  name: string;
  colors: [string, string, string, string, string];
}

export const CURATED_PALETTES: CuratedPalette[] = [
  { id: 'studio', name: 'Studio Violet', colors: ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'] },
  { id: 'clean', name: 'Clean Linho', colors: ['#C8A887', '#E5D3C0', '#FAF5EE', '#5C4738', '#261C15'] },
  { id: 'cafe', name: 'Café Editorial', colors: ['#8C5A3C', '#D4A373', '#F5EBE0', '#3E2723', '#1C1410'] },
  { id: 'sunset', name: 'Golden Sunset', colors: ['#EA580C', '#EC4899', '#FACC15', '#FFF7ED', '#1E1B4B'] },
  { id: 'botanico', name: 'Botânico Zen', colors: ['#4A7C59', '#A3B18A', '#F1F5EE', '#2F4838', '#142219'] },
  { id: 'rose', name: 'Rosé Chic', colors: ['#E11D48', '#FDA4AF', '#FFF1F2', '#881337', '#1F1219'] },
  { id: 'noir', name: 'Luxo Noir', colors: ['#D4AF37', '#F5F5F4', '#A8A29E', '#292524', '#0C0A09'] },
  { id: 'ocean', name: 'Brisa Oceano', colors: ['#0284C7', '#38BDF8', '#E0F2FE', '#0F4C81', '#082F49'] },
];

// ==================== DOMINANT PALETTE EXTRACTOR FROM CANVAS ====================
export function extractDominantPalette(sourceCanvas: HTMLCanvasElement): [string, string, string, string, string] {
  const small = document.createElement('canvas');
  small.width = 48;
  small.height = 84;
  const sCtx = small.getContext('2d');
  if (!sCtx) return ['#845EF7', '#FF6B8B', '#F59E0B', '#FDF6EC', '#1E293B'];

  sCtx.drawImage(sourceCanvas, 0, 0, small.width, small.height);
  const data = sCtx.getImageData(0, 0, small.width, small.height).data;

  // Quantize into 24-step buckets and count frequencies
  const buckets = new Map<string, { r: number; g: number; b: number; count: number }>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 180) continue;
    const r = Math.round(data[i] / 24) * 24;
    const g = Math.round(data[i + 1] / 24) * 24;
    const b = Math.round(data[i + 2] / 24) * 24;
    const key = `${r},${g},${b}`;
    const cur = buckets.get(key);
    if (cur) {
      cur.r += data[i];
      cur.g += data[i + 1];
      cur.b += data[i + 2];
      cur.count += 1;
    } else {
      buckets.set(key, { r: data[i], g: data[i + 1], b: data[i + 2], count: 1 });
    }
  }

  const sorted = Array.from(buckets.values())
    .map((b) => ({
      r: Math.round(b.r / b.count),
      g: Math.round(b.g / b.count),
      b: Math.round(b.b / b.count),
      count: b.count,
    }))
    .sort((a, b) => b.count - a.count);

  const picked: Array<{ r: number; g: number; b: number }> = [];
  for (const cand of sorted) {
    const distinct = picked.every(
      (p) => Math.hypot(p.r - cand.r, p.g - cand.g, p.b - cand.b) > 52
    );
    if (distinct) picked.push(cand);
    if (picked.length === 5) break;
  }

  // Pad if image had fewer than 5 distinct colors
  const fallbacks = [
    { r: 132, g: 94, b: 247 },
    { r: 255, g: 107, b: 139 },
    { r: 245, g: 158, b: 11 },
    { r: 253, g: 246, b: 236 },
    { r: 30, g: 41, b: 59 },
  ];
  while (picked.length < 5) {
    picked.push(fallbacks[picked.length]);
  }

  const toHex = (c: { r: number; g: number; b: number }) =>
    `#${c.r.toString(16).padStart(2, '0')}${c.g.toString(16).padStart(2, '0')}${c.b
      .toString(16)
      .padStart(2, '0')}`.toUpperCase();

  return [toHex(picked[0]), toHex(picked[1]), toHex(picked[2]), toHex(picked[3]), toHex(picked[4])];
}
