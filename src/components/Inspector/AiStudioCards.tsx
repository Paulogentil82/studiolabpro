import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Loader2, Palette, Sparkles, Wand2 } from 'lucide-react';
import { generateAiArtwork, generateAiCarousel } from '../../canvasEngine/aiClient';
import { useStudio } from '../../store/useStudioStore';

const CAROUSEL_TONES = [
  'Editorial sofisticado',
  'Direto e persuasivo',
  'Educativo passo a passo',
  'Storytelling envolvente',
];

const ARTWORK_STYLES = [
  'Editorial Abstrato',
  'Aurora Mesh Luminosa',
  'Botânico Minimalista',
  'Geométrico Bauhaus',
  'Pop Ilustrado Vibrante',
];

export const AiCarouselGeneratorCard: React.FC = () => {
  const { canvasFormat, brand, applyAiGeneratedCarousel, showToast } = useStudio();
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState('');
  const [tone, setTone] = useState(CAROUSEL_TONES[0]);
  const [slideCount, setSlideCount] = useState(5);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!topic.trim() || loading) return;
    setLoading(true);
    setError(null);
    try {
      const data = await generateAiCarousel({
        topic: topic.trim(),
        tone,
        slideCount,
        format: canvasFormat,
        brandHandle: brand.handle || '@seu.usuario',
      });
      applyAiGeneratedCarousel(data);
      setTopic('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao gerar sequência com IA.';
      setError(msg);
      showToast(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-3 rounded-xl bg-gradient-to-br from-[#845EF7]/15 via-slate-900/75 to-sky-500/10 border border-[#845EF7]/30 space-y-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left"
      >
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[#845EF7]/25 border border-[#845EF7]/40 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5 text-[#C4B5FD]" />
          </div>
          <div>
            <div className="text-xs font-bold text-white leading-tight">Criar Sequência com IA</div>
            <div className="text-[10px] text-slate-400">Carrossel ou Stories completos + legenda</div>
          </div>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {open && (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <textarea
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            rows={2}
            placeholder="Ex: 5 erros que impedem seu perfil de vender nos Stories..."
            className="w-full px-2.5 py-2 rounded-lg bg-slate-950/75 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#845EF7]"
          />

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 font-semibold">Tom de Voz</span>
              <select
                value={tone}
                onChange={(e) => setTone(e.target.value)}
                className="w-full px-2 py-1.5 rounded-lg bg-slate-900 border border-white/10 text-[11px] text-slate-100"
              >
                {CAROUSEL_TONES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-slate-400 font-semibold">Slides ({slideCount})</span>
              <div className="flex items-center gap-1">
                {[3, 4, 5, 6, 7].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSlideCount(n)}
                    className={`flex-1 py-1.5 rounded-lg text-[11px] font-bold transition ${
                      slideCount === n
                        ? 'bg-[#845EF7] text-white'
                        : 'bg-slate-900 text-slate-400 hover:text-white'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </label>
          </div>

          {error && (
            <div className="px-2.5 py-2 rounded-lg bg-rose-500/15 border border-rose-400/35 text-[11px] text-rose-200">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading || !topic.trim()}
            className="w-full py-2 rounded-xl bg-gradient-to-r from-[#845EF7] to-[#FF6B8B] hover:brightness-110 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-lg shadow-[#845EF7]/20"
          >
            {loading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Criando {slideCount} slides com IA...
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                Gerar Sequência + Legenda
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
};

export const AiArtworkGeneratorCard: React.FC = () => {
  const { canvasFormatSpec, brand, insertAiArtwork, showToast } = useStudio();
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [style, setStyle] = useState(ARTWORK_STYLES[0]);
  const [useBrandPalette, setUseBrandPalette] = useState(true);
  const [loadingMode, setLoadingMode] = useState<'background' | 'layer' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async (mode: 'background' | 'layer') => {
    if (!prompt.trim() || loadingMode) return;
    setLoadingMode(mode);
    setError(null);
    try {
      const art = await generateAiArtwork({
        prompt: prompt.trim(),
        style,
        width: canvasFormatSpec.width,
        height: canvasFormatSpec.height,
        palette: useBrandPalette ? [...brand.colors] : undefined,
      });
      await insertAiArtwork(art.title, art.svg, art.width, art.height, mode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao gerar arte com IA.';
      setError(msg);
      showToast(msg);
    } finally {
      setLoadingMode(null);
    }
  };

  return (
    <div className="p-3 rounded-xl bg-gradient-to-br from-sky-500/12 via-slate-900/75 to-purple-500/12 border border-sky-400/25 space-y-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 text-left"
      >
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-sky-500/20 border border-sky-400/35 flex items-center justify-center shrink-0">
            <Palette className="w-3.5 h-3.5 text-sky-300" />
          </div>
          <div>
            <div className="text-xs font-bold text-white leading-tight">Fundo & Ilustração com IA</div>
            <div className="text-[10px] text-slate-400">Arte vetorial HD sob medida no canvas</div>
          </div>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
        )}
      </button>

      {open && (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={2}
            placeholder="Ex: Ondas douradas sutis ao entardecer com arcos minimalistas..."
            className="w-full px-2.5 py-2 rounded-lg bg-slate-950/75 border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
          />

          <div className="flex flex-wrap gap-1">
            {ARTWORK_STYLES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStyle(st)}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition border ${
                  style === st
                    ? 'bg-sky-500/25 border-sky-400/60 text-white'
                    : 'bg-slate-900/70 border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={useBrandPalette}
              onChange={(e) => setUseBrandPalette(e.target.checked)}
              className="accent-sky-400 rounded"
            />
            <span>Harmonizar com as cores do meu Kit de Marca</span>
          </label>

          {error && (
            <div className="px-2.5 py-2 rounded-lg bg-rose-500/15 border border-rose-400/35 text-[11px] text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handleGenerate('background')}
              disabled={Boolean(loadingMode) || !prompt.trim()}
              className="py-2 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 text-[11px] font-bold flex items-center justify-center gap-1 transition"
            >
              {loadingMode === 'background' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              Aplicar Fundo
            </button>
            <button
              type="button"
              onClick={() => handleGenerate('layer')}
              disabled={Boolean(loadingMode) || !prompt.trim()}
              className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-[11px] font-bold flex items-center justify-center gap-1 border border-white/10 transition"
            >
              {loadingMode === 'layer' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5 text-sky-300" />
              )}
              Inserir Arte
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
