import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Image as ImageIcon,
  Layers,
  ShieldCheck,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { useStudio } from '../store/useStudioStore';
import {
  inspectTemplateMediaInfo,
  PERSONAL_TEMPLATE_CATEGORIES,
} from '../storage/personalTemplates';
import { getCanvasFormatSpec } from '../types/studio';

export const SavePersonalTemplateModal: React.FC = () => {
  const {
    saveTemplateModalOpen,
    setSaveTemplateModalOpen,
    stories,
    currentStory,
    canvasFormat,
    brand,
    userTemplates,
    saveCurrentAsTemplate,
  } = useStudio();

  const [scope, setScope] = useState<'current' | 'all'>('current');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>('PH Personal');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!saveTemplateModalOpen) return;
    setScope(stories.length > 1 ? 'all' : 'current');
    setName(
      stories.length > 1
        ? `Sequência PH ${userTemplates.length + 1}`
        : currentStory?.name
        ? `${currentStory.name} (Modelo)`
        : `Meu Modelo ${userTemplates.length + 1}`
    );
    setCategory('PH Personal');
    setDescription('');
    setSaving(false);
    setErrorMsg(null);
  }, [saveTemplateModalOpen]);

  const targetStories = useMemo(() => {
    if (scope === 'all' && stories.length > 1) return stories;
    return currentStory ? [currentStory] : [];
  }, [scope, stories, currentStory]);

  const mediaInfo = useMemo(
    () => inspectTemplateMediaInfo(targetStories, brand.logoAssetId),
    [targetStories, brand.logoAssetId]
  );

  if (!saveTemplateModalOpen) return null;

  const fmtSpec = getCanvasFormatSpec(canvasFormat);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await saveCurrentAsTemplate(name, {
        scope,
        category,
        description,
      });
      if (!res.ok) {
        setErrorMsg(res.error || 'Não foi possível salvar o modelo pessoal.');
        return;
      }
      setSaveTemplateModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Salvar como Modelo Pessoal"
    >
      <form
        onSubmit={handleSubmit}
        className="studio-panel w-full max-w-lg max-h-[92vh] rounded-2xl border border-emerald-400/35 shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-white/10 bg-[#090D18] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-1.5">
              <BookmarkPlus className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Salvar como Modelo Pessoal</span>
            </h2>
            <p className="text-[11px] text-slate-400">
              Reutilize sua arte ou sequência nas próximas semanas · {fmtSpec.label}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setSaveTemplateModalOpen(false)}
            aria-label="Fechar janela de salvar modelo"
            className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
          {/* Escopo: Página atual ou Sequência completa */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-slate-300 uppercase tracking-wider">
              O que salvar
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="save-tpl-scope-current"
                onClick={() => setScope('current')}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition flex items-center gap-2 ${
                  scope === 'current'
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-white'
                    : 'bg-[#090D18] border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    scope === 'current'
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                      : 'border-white/25'
                  }`}
                >
                  {scope === 'current' && <Check className="w-2.5 h-2.5" />}
                </div>
                <div className="min-w-0">
                  <div className="font-bold truncate">Página atual</div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {currentStory?.name || 'Story atual'} (1 página)
                  </div>
                </div>
              </button>

              <button
                type="button"
                data-testid="save-tpl-scope-all"
                disabled={stories.length <= 1}
                onClick={() => setScope('all')}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition flex items-center gap-2 disabled:opacity-45 ${
                  scope === 'all' && stories.length > 1
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-white'
                    : 'bg-[#090D18] border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div
                  className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                    scope === 'all' && stories.length > 1
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                      : 'border-white/25'
                  }`}
                >
                  {scope === 'all' && stories.length > 1 && <Check className="w-2.5 h-2.5" />}
                </div>
                <div className="min-w-0">
                  <div className="font-bold flex items-center gap-1 truncate">
                    <Layers className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                    <span>Sequência completa</span>
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {stories.length > 1
                      ? `${stories.length} páginas na ordem atual`
                      : 'Disponível com 2+ páginas'}
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Nome */}
          <div className="space-y-1">
            <label htmlFor="personal-tpl-name" className="text-[11px] font-bold text-slate-300 block">
              Nome do modelo *
            </label>
            <input
              id="personal-tpl-name"
              data-testid="save-tpl-name-input"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Ranking Semanal PH, Treino em Destaque..."
              className="w-full min-h-[42px] bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400"
            />
          </div>

          {/* Categoria */}
          <div className="space-y-1.5">
            <span className="text-[11px] font-bold text-slate-300 block">Categoria</span>
            <div className="flex flex-wrap gap-1.5">
              {PERSONAL_TEMPLATE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                    category === cat
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-100'
                      : 'bg-[#090D18] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Descrição opcional */}
          <div className="space-y-1">
            <label htmlFor="personal-tpl-desc" className="text-[11px] font-bold text-slate-300 block">
              Descrição opcional
            </label>
            <textarea
              id="personal-tpl-desc"
              data-testid="save-tpl-desc-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex.: Uso para divulgar agenda ou resumo da semana..."
              className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-emerald-400 resize-none"
            />
          </div>

          {/* Resumo transparente do que será incluído */}
          <div className="p-3 rounded-xl bg-[#090D18] border border-white/10 space-y-2">
            <div className="font-bold text-slate-200 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>O que será incluído neste modelo</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
              <div className="px-2.5 py-1.5 rounded-lg bg-white/5 flex items-center gap-1.5 text-slate-200">
                <ImageIcon className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>
                  {mediaInfo.includesPhotos
                    ? `${mediaInfo.photoCount} foto(s) incluída(s)`
                    : 'Sem fotos incluídas'}
                </span>
              </div>
              <div className="px-2.5 py-1.5 rounded-lg bg-white/5 flex items-center gap-1.5 text-slate-200">
                <Type className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                <span>
                  {mediaInfo.textCount > 0
                    ? `${mediaInfo.textCount} texto(s) editável(is)`
                    : 'Sem textos'}
                </span>
              </div>
              <div className="px-2.5 py-1.5 rounded-lg bg-white/5 flex items-center gap-1.5 text-slate-200">
                <Check
                  className={`w-3.5 h-3.5 shrink-0 ${
                    mediaInfo.includesBrandLogo ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                />
                <span>
                  {mediaInfo.includesBrandLogo
                    ? 'Logo da Marca incluído'
                    : 'Sem logo da Marca'}
                </span>
              </div>
            </div>
            <p className="text-[10.5px] text-amber-200/90 flex items-start gap-1.5 pt-1 leading-relaxed">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                Armazenado apenas localmente neste navegador (offline, sem envio externo). Não salve
                fotos ou dados pessoais de alunos como modelo reutilizável.
              </span>
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-xs flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
        </div>

        <div className="p-3 bg-[#090D18] border-t border-white/10 flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={saving}
            onClick={() => setSaveTemplateModalOpen(false)}
            className="min-h-[42px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || !name.trim()}
            data-testid="save-tpl-confirm-btn"
            className="min-h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-xs font-extrabold text-slate-950 flex items-center gap-1.5 disabled:opacity-50 shadow transition"
          >
            <BookmarkPlus className="w-4 h-4" />
            <span>{saving ? 'Salvando...' : 'Salvar modelo'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
