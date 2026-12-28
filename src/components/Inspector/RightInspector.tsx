import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ClipboardCopy,
  Boxes,
  FolderArchive,
  Image as ImageIcon,
  Layers,
  Paintbrush,
  Palette,
  Save,
  Share2,
  Sliders,
  Smile,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useStudio } from '../../store/useStudioStore';
import { InspectorTab } from '../../types/studio';
import { StickerStudio } from '../StickerStudio/StickerStudio';
import {
  FiltrosTab,
  FotosGradesTab,
  MarcaTab,
  ModelosTab,
  PincelTab,
  WidgetsTab,
} from './InspectorTabs';

interface RightInspectorProps {
  onOpenMobileLayers: () => void;
}

const TABS: Array<{ id: InspectorTab; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { id: 'modelos', label: 'Modelos', shortLabel: 'Modelos', icon: <Sparkles className="w-4 h-4" /> },
  { id: 'fotos', label: 'Fotos & Grades', shortLabel: 'Fotos', icon: <ImageIcon className="w-4 h-4" /> },
  { id: 'filtros', label: 'Filtros Pro', shortLabel: 'Filtros', icon: <Sliders className="w-4 h-4" /> },
  { id: 'widgets', label: 'Widgets', shortLabel: 'Widgets', icon: <Boxes className="w-4 h-4" /> },
  { id: 'figurinhas', label: 'Figurinhas', shortLabel: 'Texto/PNG', icon: <Smile className="w-4 h-4" /> },
  { id: 'pincel', label: 'Pincel', shortLabel: 'Pincel', icon: <Paintbrush className="w-4 h-4" /> },
  { id: 'marca', label: 'Marca', shortLabel: 'Marca', icon: <Palette className="w-4 h-4" /> },
];

export const RightInspector: React.FC<RightInspectorProps> = ({ onOpenMobileLayers }) => {
  const {
    activeTab,
    setActiveTab,
    setQuickCreateOpen,
    setTemplateLibraryOpen,
    setExportModalOpen,
    saveNow,
    copyCurrentStoryPng,
    shareCurrentStory,
    exportAllStoriesZip,
  } = useStudio();

  // Mobile bottom sheet state
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  useEffect(() => {
    const onOpenTab = (e: Event) => {
      const tab = (e as CustomEvent<InspectorTab>).detail;
      if (tab && tab !== 'modelos') {
        setActiveTab(tab);
        setMobileSheetOpen(true);
      }
    };
    window.addEventListener('slp:open-inspector-tab', onOpenTab);
    return () => window.removeEventListener('slp:open-inspector-tab', onOpenTab);
  }, [setActiveTab]);

  const renderTabContent = () => {
    switch (activeTab) {
      case 'modelos':
        return <ModelosTab />;
      case 'fotos':
        return <FotosGradesTab />;
      case 'filtros':
        return <FiltrosTab />;
      case 'widgets':
        return <WidgetsTab />;
      case 'figurinhas':
        return <StickerStudio />;
      case 'pincel':
        return <PincelTab />;
      case 'marca':
        return <MarcaTab />;
    }
  };

  return (
    <>
      {/* ==================== DESKTOP RIGHT PANEL ==================== */}
      <aside className="hidden lg:flex w-[420px] xl:w-[450px] studio-panel rounded-2xl flex-col h-full overflow-hidden shrink-0">
        {/* 7 Tabs Navigation */}
        <nav className="flex overflow-x-auto bg-[#090D18] border-b border-white/10 shrink-0">
          {TABS.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3 py-3 text-xs font-bold border-b-2 whitespace-nowrap flex items-center gap-1.5 transition shrink-0 ${
                  active
                    ? 'border-[#845EF7] text-[#845EF7] bg-[#845EF7]/5'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-3.5">{renderTabContent()}</div>

        {/* Bottom Action Footer */}
        <div className="p-3 bg-[#090D18] border-t border-white/10 grid grid-cols-3 gap-2 shrink-0">
          <button
            type="button"
            onClick={saveNow}
            className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 transition whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-emerald-400" />
            Salvar
          </button>
          <button
            type="button"
            onClick={copyCurrentStoryPng}
            className="py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 flex items-center justify-center gap-1.5 transition whitespace-nowrap"
          >
            <ClipboardCopy className="w-3.5 h-3.5 text-[#845EF7]" />
            Copiar PNG
          </button>
          <button
            type="button"
            onClick={shareCurrentStory}
            className="py-2.5 rounded-xl accent-grad hover:opacity-95 text-xs font-bold text-white flex items-center justify-center gap-1.5 shadow transition whitespace-nowrap"
          >
            <Share2 className="w-3.5 h-3.5" />
            Compartilhar
          </button>
        </div>
      </aside>

      {/* ==================== MOBILE THUMB-FRIENDLY SHEET + BOTTOM BAR ==================== */}
      {mobileSheetOpen && (
        <div className="lg:hidden fixed inset-0 z-40 flex flex-col justify-end">
          <div
            onClick={() => setMobileSheetOpen(false)}
            className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
          />
          <div className="relative z-10 studio-panel rounded-t-3xl border-t border-white/15 max-h-[72vh] flex flex-col shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <span className="text-sm font-bold text-white">
                {TABS.find((t) => t.id === activeTab)?.label}
              </span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                className="min-h-[36px] px-3 py-1 rounded-full bg-slate-800 text-xs font-semibold text-slate-200 flex items-center gap-1"
              >
                <ChevronDown className="w-3.5 h-3.5" /> Fechar
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">{renderTabContent()}</div>
            <div className="p-3 bg-[#090D18] border-t border-white/10 grid grid-cols-3 gap-2 shrink-0">
              <button
                type="button"
                onClick={exportAllStoriesZip}
                className="min-h-[42px] py-2.5 rounded-xl bg-slate-800 text-xs font-bold text-slate-200 flex items-center justify-center gap-1"
              >
                <FolderArchive className="w-3.5 h-3.5 text-[#FF6B8B]" /> .ZIP
              </button>
              <button
                type="button"
                onClick={copyCurrentStoryPng}
                className="min-h-[42px] py-2.5 rounded-xl bg-slate-800 text-xs font-bold text-slate-200 flex items-center justify-center gap-1"
              >
                <ClipboardCopy className="w-3.5 h-3.5 text-[#845EF7]" /> Copiar
              </button>
              <button
                type="button"
                onClick={shareCurrentStory}
                className="min-h-[42px] py-2.5 rounded-xl accent-grad text-xs font-bold text-white flex items-center justify-center gap-1"
              >
                <Share2 className="w-3.5 h-3.5" /> Enviar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Fixed Bottom Thumb Navigation Bar */}
      <nav
        aria-label="Navegação do editor no celular"
        className="lg:hidden shrink-0 studio-panel border-t border-white/10 px-1.5 py-1.5 flex items-center gap-1 overflow-x-auto z-30"
      >
        <button
          type="button"
          onClick={() => {
            setMobileSheetOpen(false);
            setQuickCreateOpen(true);
          }}
          className="min-w-[60px] min-h-[44px] px-2 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-purple-200 bg-[#845EF7]/20 border border-[#845EF7]/40 shrink-0"
        >
          <Zap className="w-4 h-4 text-[#A78BFA]" />
          <span className="text-[10px] font-bold whitespace-nowrap">Rápido</span>
        </button>
        <button
          type="button"
          onClick={onOpenMobileLayers}
          className="min-w-[58px] min-h-[44px] px-2 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-slate-300 hover:bg-white/5 shrink-0"
        >
          <Layers className="w-4 h-4 text-[#845EF7]" />
          <span className="text-[10px] font-semibold">Camadas</span>
        </button>
        {TABS.map((t) => {
          const active = activeTab === t.id && mobileSheetOpen;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (t.id === 'modelos') {
                  setMobileSheetOpen(false);
                  setTemplateLibraryOpen(true);
                  return;
                }
                setActiveTab(t.id);
                setMobileSheetOpen(true);
              }}
              className={`min-w-[60px] min-h-[44px] px-2 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 shrink-0 transition ${
                active ? 'bg-[#845EF7]/25 text-white' : 'text-slate-300 hover:bg-white/5'
              }`}
            >
              {t.icon}
              <span className="text-[10px] font-semibold whitespace-nowrap">{t.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            setMobileSheetOpen(false);
            setExportModalOpen(true);
          }}
          className="min-w-[60px] min-h-[44px] px-2 py-1 rounded-xl flex flex-col items-center justify-center gap-0.5 text-emerald-200 bg-emerald-500/15 border border-emerald-400/35 shrink-0"
        >
          <FolderArchive className="w-4 h-4 text-emerald-400" />
          <span className="text-[10px] font-bold whitespace-nowrap">Exportar</span>
        </button>
      </nav>
    </>
  );
};
