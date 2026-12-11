import React, { useEffect, useState } from 'react';
import { CheckCircle2, FileJson, RefreshCw, Server, Trash2 } from 'lucide-react';
import type { AppSettings, HealthStatus, HistoryEntry } from '../types/vision';
import { exportAllAsJson } from '../utils/exportUtils';
import { ConfirmModal } from './ConfirmModal';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  history: HistoryEntry[];
  onClearAllHistory: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  history,
  onClearAllHistory,
}) => {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const checkHealth = async () => {
    setCheckingHealth(true);
    setHealthError(null);
    try {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as HealthStatus;
      setHealth(data);
    } catch {
      setHealthError('Could not reach backend health endpoint.');
    } finally {
      setCheckingHealth(false);
    }
  };

  useEffect(() => {
    void checkHealth();
  }, []);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
          Settings & Preferences
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure HTML Canvas annotation overlays, video frame sampling defaults, and stored detection records.
        </p>
      </div>

      {/* Canvas & Detection Overlay Preferences */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Canvas & Bounding Box Display
        </h2>
        <div className="mt-4 divide-y divide-slate-100">
          <div className="flex items-center justify-between gap-4 py-3.5">
            <div>
              <div className="text-sm font-medium text-slate-900">
                Show bounding boxes by default
              </div>
              <div className="text-xs text-slate-500">
                Automatically render AI-estimated object boxes on the HTML Canvas after analysis
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.showBoundingBoxesByDefault}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  showBoundingBoxesByDefault: e.target.checked,
                })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center justify-between gap-4 py-3.5">
            <div>
              <div className="text-sm font-medium text-slate-900">
                Show AI-estimated certainty on box labels
              </div>
              <div className="text-xs text-slate-500">
                Appends the model&apos;s visual clarity estimate next to object names when available
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.showEstimatedConfidence}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  showEstimatedConfidence: e.target.checked,
                })
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
            <div>
              <div className="text-sm font-medium text-slate-900">
                Bounding box stroke weight
              </div>
              <div className="text-xs text-slate-500">
                Adjust overlay rectangle thickness for high-resolution images
              </div>
            </div>
            <select
              value={settings.boxStrokeWidth}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  boxStrokeWidth: e.target.value as AppSettings['boxStrokeWidth'],
                })
              }
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            >
              <option value="thin">Thin</option>
              <option value="medium">Medium</option>
              <option value="thick">Thick</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 py-3.5">
            <div>
              <div className="text-sm font-medium text-slate-900">
                Coordinate display format
              </div>
              <div className="text-xs text-slate-500">
                Display approximate box bounds on a 0–1000 scale or image percentage
              </div>
            </div>
            <select
              value={settings.coordinateFormat}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  coordinateFormat: e.target.value as AppSettings['coordinateFormat'],
                })
              }
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            >
              <option value="normalized">Normalized [0–1000]</option>
              <option value="percentage">Percentage [0%–100%]</option>
            </select>
          </div>
        </div>
      </section>

      {/* Video Analysis Defaults */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Video Frame Extraction Defaults
        </h2>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-slate-900">
              Default sampled frames per video
            </div>
            <div className="text-xs text-slate-500">
              Evenly spaced keyframes extracted locally before Gemini Vision analysis
            </div>
          </div>
          <select
            value={settings.defaultVideoFrameCount}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                defaultVideoFrameCount: Number(e.target.value) as 3 | 5 | 8 | 10,
              })
            }
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            <option value={3}>3 frames</option>
            <option value={5}>5 frames</option>
            <option value={8}>8 frames</option>
            <option value={10}>10 frames</option>
          </select>
        </div>
      </section>

      {/* Backend Service Status */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Server className="h-4 w-4 text-blue-600" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Server Vision Engine Status
            </h2>
          </div>
          <button
            type="button"
            onClick={checkHealth}
            disabled={checkingHealth}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
            Verify Connection
          </button>
        </div>

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
          {healthError ? (
            <p className="text-red-700">{healthError}</p>
          ) : health ? (
            <div className="space-y-2 text-xs text-slate-700">
              <div className="flex items-center justify-between">
                <span>Backend API Server</span>
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Connected
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Server Gemini API Key</span>
                <span
                  className={`font-medium ${
                    health.apiKeyConfigured ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {health.apiKeyConfigured
                    ? 'Configured on server'
                    : 'Not set (configure GEMINI_API_KEY in Secrets)'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Active Vision Model</span>
                <code className="font-mono text-slate-900">{health.model}</code>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-500">Checking backend status...</p>
          )}
        </div>
      </section>

      {/* Local Data Management */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="font-display text-base font-semibold text-slate-900">
          Stored History Data
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Currently storing <span className="font-mono font-semibold tabular-nums text-slate-700">{history.length}</span> analysis {history.length === 1 ? 'record' : 'records'} locally in your browser.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={history.length === 0}
            onClick={() => exportAllAsJson(history)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileJson className="h-4 w-4" />
            Export All History (JSON)
          </button>

          <button
            type="button"
            disabled={history.length === 0}
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
            Clear All History
          </button>
        </div>
      </section>

      <ConfirmModal
        isOpen={confirmClearOpen}
        title="Clear all stored history?"
        description="This permanently removes all saved image and video analysis entries from local browser storage."
        confirmLabel="Clear All"
        onConfirm={async () => {
          setConfirmClearOpen(false);
          await onClearAllHistory();
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />
    </div>
  );
};
