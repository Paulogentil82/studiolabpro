import React from 'react';
import { Eye, RotateCcw, Sliders, Sparkles } from 'lucide-react';
import {
  DUOTONE_PALETTES,
  hasActivePhotoGrading,
  PHOTO_FILM_PRESETS,
} from '../../canvasEngine/qrAndGrading';
import { useStudio } from '../../store/useStudioStore';
import { ImageLayer, PhotoGradingConfig } from '../../types/studio';

interface PhotoGradingCardProps {
  layer: ImageLayer;
}

export const PhotoGradingCard: React.FC<PhotoGradingCardProps> = ({ layer }) => {
  const { updateLayer, commitHistory, setBypassFilters, showToast } = useStudio();
  const g: PhotoGradingConfig = layer.grading || {};
  const active = hasActivePhotoGrading(g);

  const patchGrading = (patch: Partial<PhotoGradingConfig>, commit = false) => {
    updateLayer(
      layer.id,
      (l) => {
        if (l.type !== 'image') return l;
        return {
          ...l,
          grading: {
            ...(l.grading || {}),
            ...patch,
          },
        };
      },
      commit
    );
  };

  const resetGrading = () => {
    updateLayer(
      layer.id,
      (l) => (l.type === 'image' ? { ...l, grading: undefined } : l),
      true
    );
    showToast('Color grading da foto restaurado.');
  };

  return (
    <div className="p-3 rounded-xl bg-gradient-to-br from-amber-500/10 via-slate-900/75 to-fuchsia-500/10 border border-amber-400/25 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-200 uppercase tracking-wider">
          <Sliders className="w-3.5 h-3.5 text-amber-300" />
          <span>Color Grading da Foto</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onPointerDown={() => setBypassFilters(true)}
            onPointerUp={() => setBypassFilters(false)}
            onPointerLeave={() => setBypassFilters(false)}
            onPointerCancel={() => setBypassFilters(false)}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] font-semibold text-slate-200 flex items-center gap-1 transition select-none"
            title="Segure para comparar com a foto original"
          >
            <Eye className="w-3 h-3 text-sky-300" />
            Comparar
          </button>
          {active && (
            <button
              type="button"
              onClick={resetGrading}
              className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
              title="Resetar grading desta foto"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Analog Film Presets */}
      <div className="space-y-1.5">
        <span className="text-[10px] font-semibold text-slate-400">Presets de Filme Analógico</span>
        <div className="grid grid-cols-3 gap-1.5">
          {PHOTO_FILM_PRESETS.map((preset) => {
            const isSelected = (g.filmPreset || 'none') === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => patchGrading({ filmPreset: preset.id }, true)}
                className={`px-2 py-1.5 rounded-lg text-[10px] font-semibold flex items-center gap-1.5 transition border ${
                  isSelected
                    ? 'bg-amber-500/25 border-amber-400/60 text-white'
                    : 'bg-slate-900/70 border-white/10 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/25"
                  style={{ backgroundColor: preset.dot }}
                />
                <span className="truncate">{preset.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Per-Photo Fine Adjustments */}
      <div className="space-y-2 pt-1 border-t border-white/10">
        {(
          [
            { key: 'brightness', label: 'Luz / Brilho', min: 50, max: 150, def: 100, unit: '%' },
            { key: 'contrast', label: 'Contraste', min: 50, max: 150, def: 100, unit: '%' },
            { key: 'saturation', label: 'Saturação', min: 0, max: 200, def: 100, unit: '%' },
            { key: 'temperature', label: 'Temperatura', min: -100, max: 100, def: 0, unit: '' },
            { key: 'blur', label: 'Desfoque (Blur)', min: 0, max: 24, def: 0, unit: 'px' },
            { key: 'fade', label: 'Matte Fade', min: 0, max: 100, def: 0, unit: '%' },
            { key: 'vignette', label: 'Vinheta na Foto', min: 0, max: 100, def: 0, unit: '%' },
          ] as const
        ).map((ctrl) => {
          const val = (g[ctrl.key] as number | undefined) ?? ctrl.def;
          return (
            <label key={ctrl.key} className="block space-y-0.5">
              <div className="flex justify-between text-[10px]">
                <span className="text-slate-300">{ctrl.label}</span>
                <span className="font-mono text-slate-400">
                  {ctrl.key === 'temperature' && val > 0 ? `+${val}` : val}
                  {ctrl.unit}
                </span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                value={val}
                onChange={(e) => patchGrading({ [ctrl.key]: Number(e.target.value) })}
                onMouseUp={commitHistory}
                onTouchEnd={commitHistory}
                className="w-full accent-amber-400"
              />
            </label>
          );
        })}
      </div>

      {/* Artistic Duotone Section */}
      <div className="space-y-2 pt-2 border-t border-white/10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[10px] font-bold text-fuchsia-200 uppercase tracking-wider">
            <Sparkles className="w-3 h-3 text-fuchsia-300" />
            <span>Duotone Artístico</span>
          </div>
          <button
            type="button"
            onClick={() =>
              patchGrading(
                {
                  duotoneEnabled: !g.duotoneEnabled,
                  duotoneDark: g.duotoneDark || '#1E1B4B',
                  duotoneLight: g.duotoneLight || '#FB7185',
                  duotoneIntensity: g.duotoneIntensity ?? 85,
                },
                true
              )
            }
            className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold transition ${
              g.duotoneEnabled
                ? 'bg-fuchsia-500 text-white'
                : 'bg-slate-800 text-slate-400 hover:text-white'
            }`}
          >
            {g.duotoneEnabled ? 'Ativo' : 'Ativar'}
          </button>
        </div>

        {g.duotoneEnabled && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-1.5">
              {DUOTONE_PALETTES.map((pal) => {
                const selected =
                  (g.duotoneDark || '').toLowerCase() === pal.dark.toLowerCase() &&
                  (g.duotoneLight || '').toLowerCase() === pal.light.toLowerCase();
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() =>
                      patchGrading(
                        { duotoneEnabled: true, duotoneDark: pal.dark, duotoneLight: pal.light },
                        true
                      )
                    }
                    className={`p-1.5 rounded-lg border text-[10px] font-semibold text-left transition ${
                      selected
                        ? 'border-fuchsia-400 bg-fuchsia-500/20 text-white'
                        : 'border-white/10 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <div
                      className="w-full h-2.5 rounded mb-1"
                      style={{
                        background: `linear-gradient(90deg, ${pal.dark}, ${pal.light})`,
                      }}
                    />
                    <span className="block truncate">{pal.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-slate-900/80 border border-white/10 text-[10px] text-slate-300">
                <span>Sombras</span>
                <input
                  type="color"
                  value={g.duotoneDark || '#1E1B4B'}
                  onChange={(e) => patchGrading({ duotoneDark: e.target.value })}
                  onBlur={commitHistory}
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                />
              </label>
              <label className="flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg bg-slate-900/80 border border-white/10 text-[10px] text-slate-300">
                <span>Luzes</span>
                <input
                  type="color"
                  value={g.duotoneLight || '#FB7185'}
                  onChange={(e) => patchGrading({ duotoneLight: e.target.value })}
                  onBlur={commitHistory}
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0"
                />
              </label>
            </div>

            <label className="block space-y-0.5">
              <div className="flex justify-between text-[10px]">
                <span className="text-slate-300">Intensidade Duotone</span>
                <span className="font-mono text-slate-400">{g.duotoneIntensity ?? 85}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={g.duotoneIntensity ?? 85}
                onChange={(e) => patchGrading({ duotoneIntensity: Number(e.target.value) })}
                onMouseUp={commitHistory}
                onTouchEnd={commitHistory}
                className="w-full accent-fuchsia-400"
              />
            </label>
          </div>
        )}
      </div>
    </div>
  );
};
