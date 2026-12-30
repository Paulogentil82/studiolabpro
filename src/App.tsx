import React, { useState } from 'react';
import { CanvasStage } from './components/CanvasStage/CanvasStage';
import { ExportModal } from './components/ExportModal';
import { FeedPlannerModal } from './components/FeedPlannerModal';
import { RightInspector } from './components/Inspector/RightInspector';
import { MagicCutoutModal } from './components/MagicCutoutModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { PageStyleSyncModal } from './components/PageStyleSyncModal';
import { ProjectsModal } from './components/ProjectsModal';
import { QuickCreateModal } from './components/QuickCreateModal';
import { QuickEditModal } from './components/QuickEditModal';
import { RestoreConfirmModal } from './components/RestoreConfirmModal';
import { ReuseProjectModal } from './components/ReuseProjectModal';
import { SavePersonalTemplateModal } from './components/SavePersonalTemplateModal';
import { StoryPreviewModal } from './components/StoryPreviewModal';
import { TemplateLibraryModal } from './components/TemplateLibraryModal';
import { LayersSidebar } from './components/Sidebar/LayersSidebar';
import { TopBar } from './components/TopBar';
import { StudioProvider, useStudio } from './store/useStudioStore';

const StudioWorkspace: React.FC = () => {
  const { ready, toastMessage } = useStudio();
  const [mobileLayersOpen, setMobileLayersOpen] = useState(false);

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-[#070A13] text-[#F1F5F9]">
      <TopBar onOpenMobileLayers={() => setMobileLayersOpen(true)} />

      <main className="flex-1 min-h-0 flex flex-col lg:flex-row max-w-[1920px] w-full mx-auto p-2 sm:p-3 gap-3 overflow-hidden relative">
        {!ready ? (
          <div className="flex-1 flex items-center justify-center">
            <div className="studio-panel px-6 py-4 rounded-2xl text-sm font-semibold text-slate-200">
              Carregando StoryLab Studio Pro...
            </div>
          </div>
        ) : (
          <>
            <LayersSidebar
              mobileOpen={mobileLayersOpen}
              onCloseMobile={() => setMobileLayersOpen(false)}
            />
            <CanvasStage />
            <RightInspector onOpenMobileLayers={() => setMobileLayersOpen(true)} />
          </>
        )}
      </main>

      <QuickEditModal />
      <TemplateLibraryModal />
      <SavePersonalTemplateModal />
      <QuickCreateModal />
      <ExportModal />
      <StoryPreviewModal />
      <ProjectsModal />
      <ReuseProjectModal />
      <PageStyleSyncModal />
      <RestoreConfirmModal />
      <FeedPlannerModal />
      <MagicCutoutModal />
      <OfflineIndicator />

      {/* Non-blocking Toast */}
      <div
        className={`fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 pointer-events-none transition-all duration-200 ${
          toastMessage ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
        }`}
      >
        <div className="studio-panel px-4 py-2.5 rounded-full text-xs font-semibold text-white shadow-2xl border border-white/15 whitespace-nowrap">
          {toastMessage}
        </div>
      </div>
    </div>
  );
};

export default function App() {
  return (
    <StudioProvider>
      <StudioWorkspace />
    </StudioProvider>
  );
}
