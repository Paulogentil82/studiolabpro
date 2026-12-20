import React from 'react';
import { useStudio } from '../../store/useStudioStore';

interface BrandSwatchesProps {
  onPick: (hex: string) => void;
  activeColor?: string;
}

export const BrandSwatches: React.FC<BrandSwatchesProps> = ({ onPick, activeColor }) => {
  const { brand } = useStudio();
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      <span className="text-[10.5px] font-semibold text-slate-400 mr-0.5">Kit Marca:</span>
      {brand.colors.map((hex, i) => {
        const active = activeColor?.toLowerCase() === hex.toLowerCase();
        return (
          <button
            key={`${hex}_${i}`}
            type="button"
            onClick={() => onPick(hex)}
            title={`Aplicar cor da marca ${hex}`}
            className={`w-5 h-5 rounded-full border transition hover:scale-110 ${
              active ? 'border-white ring-2 ring-[#845EF7]' : 'border-white/30'
            }`}
            style={{ backgroundColor: hex }}
          />
        );
      })}
    </div>
  );
};
