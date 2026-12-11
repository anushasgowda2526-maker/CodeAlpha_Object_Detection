import { useCallback, useEffect, useState } from 'react';
import { Image as ImageIcon, Menu } from 'lucide-react';
import { DashboardView } from './components/DashboardView';
import { HistoryView } from './components/HistoryView';
import { ImageDetectionView } from './components/ImageDetectionView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { VideoAnalysisView } from './components/VideoAnalysisView';
import type { AppSettings, HistoryEntry, NavSection } from './types/vision';
import {
  clearAllHistory,
  deleteHistoryEntry,
  getAllHistory,
  loadSettings,
  saveHistoryEntry,
  saveSettings,
} from './utils/storage';

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  'image-detection': 'Image Detection',
  'video-analysis': 'Video Analysis',
  history: 'Detection History',
  reports: 'Reports',
  settings: 'Settings',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [selectedHistoryEntry, setSelectedHistoryEntry] = useState<HistoryEntry | null>(null);
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  useEffect(() => {
    let active = true;
    void getAllHistory().then((items) => {
      if (active) {
        setHistory(items);
        setHistoryLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSelectSection = useCallback((section: NavSection) => {
    setActiveSection(section);
    if (section !== 'history') {
      setSelectedHistoryEntry(null);
    }
  }, []);

  const handleAnalysisComplete = useCallback(async (entry: HistoryEntry) => {
    await saveHistoryEntry(entry);
    setHistory((prev) => [entry, ...prev.filter((item) => item.id !== entry.id)]);
  }, []);

  const handleOpenHistoryEntry = useCallback((entry: HistoryEntry) => {
    setSelectedHistoryEntry(entry);
    setActiveSection('history');
  }, []);

  const handleDeleteEntry = useCallback(async (id: string) => {
    await deleteHistoryEntry(id);
    setHistory((prev) => prev.filter((item) => item.id !== id));
    setSelectedHistoryEntry((prev) => (prev?.id === id ? null : prev));
  }, []);

  const handleClearAllHistory = useCallback(async () => {
    await clearAllHistory();
    setHistory([]);
    setSelectedHistoryEntry(null);
  }, []);

  const handleUpdateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <Sidebar
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        historyCount={history.length}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
              <span className="font-display font-semibold text-slate-900 whitespace-nowrap">
                Vision AI
              </span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="truncate font-medium text-slate-600">
                {SECTION_TITLES[activeSection]}
              </span>
            </nav>
          </div>

          <div className="flex shrink-0 items-center">
            {activeSection !== 'image-detection' ? (
              <button
                type="button"
                onClick={() => handleSelectSection('image-detection')}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-700"
              >
                <ImageIcon className="h-3.5 w-3.5" />
                New Image Scan
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSelectSection('reports')}
                className="whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                View Reports
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-[1360px]">
            {!historyLoaded ? (
              <div className="space-y-4">
                <div className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white"
                    />
                  ))}
                </div>
              </div>
            ) : (
              <>
                {activeSection === 'dashboard' && (
                  <DashboardView
                    history={history}
                    onNavigate={handleSelectSection}
                    onOpenHistoryEntry={handleOpenHistoryEntry}
                  />
                )}

                {activeSection === 'image-detection' && (
                  <ImageDetectionView
                    settings={settings}
                    onAnalysisComplete={handleAnalysisComplete}
                  />
                )}

                {activeSection === 'video-analysis' && (
                  <VideoAnalysisView
                    settings={settings}
                    onAnalysisComplete={handleAnalysisComplete}
                  />
                )}

                {activeSection === 'history' && (
                  <HistoryView
                    history={history}
                    selectedEntry={selectedHistoryEntry}
                    onSelectEntry={setSelectedHistoryEntry}
                    onDeleteEntry={handleDeleteEntry}
                    onClearAll={handleClearAllHistory}
                    settings={settings}
                  />
                )}

                {activeSection === 'reports' && (
                  <ReportsView history={history} settings={settings} />
                )}

                {activeSection === 'settings' && (
                  <SettingsView
                    settings={settings}
                    onUpdateSettings={handleUpdateSettings}
                    history={history}
                    onClearAllHistory={handleClearAllHistory}
                  />
                )}
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
