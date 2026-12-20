import React from 'react';
import { Check, Plus, Trash2, X } from 'lucide-react';
import { useStudio } from '../store/useStudioStore';
import { WidgetTheme } from '../types/studio';

export const QuickEditModal: React.FC = () => {
  const {
    currentStory,
    quickEditLayerId,
    setQuickEditLayerId,
    updateLayer,
    commitHistory,
    brand,
  } = useStudio();

  if (!quickEditLayerId) return null;
  const layer = currentStory?.layers.find((l) => l.id === quickEditLayerId);
  if (!layer) return null;

  const close = () => {
    commitHistory();
    setQuickEditLayerId(null);
  };

  return (
    <div
      onClick={close}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md studio-panel rounded-2xl p-4 space-y-3.5 shadow-2xl border border-white/15"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
          <h3 className="text-sm font-bold text-white">Edição Rápida · {layer.name}</h3>
          <button
            type="button"
            onClick={close}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Polaroid Caption */}
        {layer.type === 'image' && layer.shape === 'polaroid' && (
          <div className="space-y-2 text-xs">
            <label className="text-slate-300 font-semibold block">Legenda da Polaroid</label>
            <input
              autoFocus
              type="text"
              value={layer.caption || ''}
              onChange={(e) =>
                updateLayer(layer.id, (l) => (l.type === 'image' ? { ...l, caption: e.target.value } : l))
              }
              placeholder="Escreva uma legenda..."
              className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#845EF7]"
            />
          </div>
        )}

        {/* Vector Shape */}
        {layer.type === 'shape' && (
          <div className="space-y-3 text-xs">
            {layer.shapeKind !== 'line' && layer.shapeKind !== 'arrow' && (
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Texto da Forma</label>
                <input
                  autoFocus
                  type="text"
                  value={layer.labelText || ''}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'shape' ? { ...l, labelText: e.target.value } : l))
                  }
                  placeholder="Ex: DICA 01, ARRASTE..."
                  className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#845EF7]"
                />
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-semibold">Cor Principal</span>
              <div className="flex items-center gap-1.5">
                {brand.colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateLayer(layer.id, (l) => (l.type === 'shape' ? { ...l, fillColor: c } : l))}
                    className="w-6 h-6 rounded-full border border-white/30 hover:scale-110 transition"
                    style={{ backgroundColor: c }}
                  />
                ))}
                <input
                  type="color"
                  value={layer.fillColor.startsWith('#') ? layer.fillColor : '#845EF7'}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'shape' ? { ...l, fillColor: e.target.value } : l))
                  }
                  className="w-7 h-7 rounded-lg bg-transparent border border-white/20 cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        {/* Text / Sticker */}
        {layer.type === 'sticker' && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="text-slate-300 font-semibold block mb-1">Texto (use Enter para multilinha)</label>
              <textarea
                autoFocus
                rows={3}
                value={layer.text}
                onChange={(e) =>
                  updateLayer(layer.id, (l) =>
                    l.type === 'sticker' ? { ...l, text: e.target.value, name: e.target.value.slice(0, 22) || 'Texto' } : l
                  )
                }
                className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#845EF7]"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300 font-semibold">Cor Principal</span>
              <div className="flex items-center gap-1.5">
                {brand.colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => updateLayer(layer.id, (l) => (l.type === 'sticker' ? { ...l, color: c } : l))}
                    className="w-6 h-6 rounded-full border border-white/30 hover:scale-110 transition"
                    style={{ backgroundColor: c }}
                  />
                ))}
                <input
                  type="color"
                  value={layer.color}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'sticker' ? { ...l, color: e.target.value } : l))
                  }
                  className="w-7 h-7 rounded-lg bg-transparent border border-white/20 cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        {/* Widget */}
        {layer.type === 'widget' && (
          <div className="space-y-3 text-xs max-h-[60vh] overflow-y-auto pr-1">
            {(layer.widgetType === 'glasscard' ||
              layer.widgetType === 'notification' ||
              layer.widgetType === 'rating' ||
              layer.widgetType === 'calendar') && (
              <div>
                <label className="text-slate-300 font-semibold block mb-1">
                  {layer.widgetType === 'calendar' ? 'Mês' : 'Selo / Etiqueta Superior'}
                </label>
                <input
                  type="text"
                  value={layer.badgeText || ''}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'widget' ? { ...l, badgeText: e.target.value } : l))
                  }
                  className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
                />
              </div>
            )}

            <div>
              <label className="text-slate-300 font-semibold block mb-1">
                {layer.widgetType === 'calendar' ? 'Dia' : 'Título / Pergunta'}
              </label>
              <input
                autoFocus
                type="text"
                value={layer.title}
                onChange={(e) =>
                  updateLayer(layer.id, (l) => (l.type === 'widget' ? { ...l, title: e.target.value } : l))
                }
                className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-sm text-white outline-none focus:border-[#845EF7]"
              />
            </div>

            {layer.widgetType === 'rating' && (
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Nota (1 a 5 estrelas)</label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        updateLayer(layer.id, (l) =>
                          l.type === 'widget'
                            ? { ...l, ratingValue: st, subtitle: `${st}.0 / 5.0 · ${st >= 4 ? 'Super aprovado!' : 'Nota sincera'}` }
                            : l
                        )
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                        st <= (layer.ratingValue ?? 5)
                          ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                          : 'bg-[#090D18] border-white/10 text-slate-400'
                      }`}
                    >
                      {st}★
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(layer.widgetType === 'music' ||
              layer.widgetType === 'pergunta' ||
              layer.widgetType === 'clock' ||
              layer.widgetType === 'glasscard' ||
              layer.widgetType === 'notification' ||
              layer.widgetType === 'rating' ||
              layer.widgetType === 'calendar' ||
              layer.widgetType === 'linkcta') && (
              <div>
                <label className="text-slate-300 font-semibold block mb-1">Subtítulo / Texto</label>
                <textarea
                  rows={layer.widgetType === 'glasscard' ? 3 : 2}
                  value={layer.subtitle || ''}
                  onChange={(e) =>
                    updateLayer(layer.id, (l) => (l.type === 'widget' ? { ...l, subtitle: e.target.value } : l))
                  }
                  className="w-full bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
                />
              </div>
            )}

            {layer.widgetType === 'enquete' && (
              <div className="space-y-2">
                <label className="text-slate-300 font-semibold block">Opções da Enquete</label>
                {[0, 1].map((idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={layer.options[idx] || ''}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateLayer(layer.id, (l) => {
                          if (l.type !== 'widget') return l;
                          const opts = [...(l.options || ['', ''])];
                          opts[idx] = val;
                          return { ...l, options: opts };
                        });
                      }}
                      className="flex-1 bg-[#090D18] border border-white/15 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#845EF7]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={(layer.pollVotes || [70, 30])[idx]}
                      onChange={(e) => {
                        const v = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        updateLayer(layer.id, (l) => {
                          if (l.type !== 'widget') return l;
                          const votes: [number, number] = idx === 0 ? [v, 100 - v] : [100 - v, v];
                          return { ...l, pollVotes: votes };
                        });
                      }}
                      className="w-16 bg-[#090D18] border border-white/15 rounded-xl px-2 py-2 text-xs font-mono tabular-nums text-white text-center"
                    />
                  </div>
                ))}
              </div>
            )}

            {layer.widgetType === 'checklist' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-slate-300 font-semibold">Itens (marque para calcular %)</label>
                  <button
                    type="button"
                    onClick={() =>
                      updateLayer(layer.id, (l) => {
                        if (l.type !== 'widget') return l;
                        const items = [...(l.checklistItems || [])];
                        if (items.length < 4) items.push({ text: 'Nova tarefa', checked: false });
                        return { ...l, checklistItems: items };
                      })
                    }
                    className="text-[11px] font-semibold text-[#845EF7] flex items-center gap-0.5 hover:underline"
                  >
                    <Plus className="w-3 h-3" /> Item
                  </button>
                </div>
                {(layer.checklistItems || []).map((item, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateLayer(layer.id, (l) => {
                          if (l.type !== 'widget') return l;
                          const next = [...(l.checklistItems || [])];
                          next[idx] = { ...next[idx], checked: !next[idx].checked };
                          return { ...l, checklistItems: next };
                        })
                      }
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border ${
                        item.checked
                          ? 'bg-[#845EF7] border-[#845EF7] text-white'
                          : 'bg-[#090D18] border-white/20 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateLayer(layer.id, (l) => {
                          if (l.type !== 'widget') return l;
                          const next = [...(l.checklistItems || [])];
                          next[idx] = { ...next[idx], text: val };
                          return { ...l, checklistItems: next };
                        });
                      }}
                      className="flex-1 bg-[#090D18] border border-white/15 rounded-xl px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#845EF7]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateLayer(layer.id, (l) => {
                          if (l.type !== 'widget') return l;
                          const next = (l.checklistItems || []).filter((_, i) => i !== idx);
                          return { ...l, checklistItems: next };
                        })
                      }
                      className="p-1 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div>
              <label className="text-slate-300 font-semibold block mb-1.5">Tema Visual</label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['glass', 'light', 'dark', 'brand'] as WidgetTheme[]).map((th) => (
                  <button
                    key={th}
                    type="button"
                    onClick={() => updateLayer(layer.id, (l) => (l.type === 'widget' ? { ...l, theme: th } : l))}
                    className={`py-1.5 rounded-lg text-[11px] font-semibold transition ${
                      layer.theme === th ? 'bg-[#845EF7] text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {th === 'glass' ? 'Glass' : th === 'light' ? 'Claro' : th === 'dark' ? 'Escuro' : 'Marca'}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={close}
          className="w-full py-2.5 rounded-xl accent-grad text-white text-xs font-bold shadow-lg"
        >
          Concluir Edição
        </button>
      </div>
    </div>
  );
};
