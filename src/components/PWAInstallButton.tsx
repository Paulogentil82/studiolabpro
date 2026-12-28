import React, { useState } from 'react';
import { DownloadCloud, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => install()}
        title="Instalar StoryLab Studio como aplicativo PWA no dispositivo"
        className="px-2.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-bold text-emerald-200 flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
      >
        <DownloadCloud className="w-3.5 h-3.5" />
        <span className="hidden xl:inline">Instalar App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          title="Instalar StoryLab na Tela de Início do iPhone / iPad"
          className="px-2.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-bold text-emerald-200 flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Instalar iOS</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="studio-panel w-full max-w-sm rounded-2xl p-5 border border-white/15 shadow-2xl space-y-3.5 text-xs"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="font-extrabold text-sm text-white flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[#845EF7]" />
                  Instalar no iPhone / iPad
                </span>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-slate-300 leading-relaxed">
                Use o <strong className="text-white">StoryLab Studio</strong> em tela cheia com salvamento local e suporte offline após o primeiro carregamento (fontes do Google usam cache ou fontes do sistema quando sem rede):
              </p>
              <ol className="space-y-2 text-slate-200 bg-[#090D18] border border-white/10 rounded-xl p-3">
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#845EF7] text-white font-bold flex items-center justify-center shrink-0 text-[10px]">
                    1
                  </span>
                  <span>
                    Toque no botão <strong className="text-white inline-flex items-center gap-1"><Share className="w-3 h-3" /> Compartilhar</strong> na barra do Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-5 h-5 rounded-full bg-[#845EF7] text-white font-bold flex items-center justify-center shrink-0 text-[10px]">
                    2
                  </span>
                  <span>
                    Role para baixo e toque em <strong className="text-white">Adicionar à Tela de Início</strong>.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-xl accent-grad text-white font-bold"
              >
                Entendi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-20 lg:bottom-4 left-4 right-4 sm:right-auto z-40 pointer-events-none flex items-center gap-2 rounded-full bg-amber-500/90 backdrop-blur-md px-3 py-1.5 text-[11px] font-bold text-slate-950 shadow-xl border border-amber-300/60"
      title="Edição e salvamento locais ativos. Fontes externas do Google usam cache prévio ou fontes do sistema."
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Modo Offline — salvamento local ativo (fontes em cache/sistema)</span>
    </div>
  );
};
