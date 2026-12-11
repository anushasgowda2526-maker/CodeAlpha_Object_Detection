import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Eye,
  FileJson,
  FileSpreadsheet,
  Film,
  Image as ImageIcon,
  Search,
  Trash2,
} from 'lucide-react';
import type { AppSettings, HistoryEntry } from '../types/vision';
import {
  exportEntriesAsCsv,
  exportEntryAsJson,
  flattenEntryObjects,
  formatBytes,
  formatDateTime,
} from '../utils/exportUtils';
import { AnnotatedCanvas } from './AnnotatedCanvas';
import { ConfirmModal } from './ConfirmModal';
import { DetectionResultsPanel } from './DetectionResultsPanel';

interface HistoryViewProps {
  history: HistoryEntry[];
  selectedEntry: HistoryEntry | null;
  onSelectEntry: (entry: HistoryEntry | null) => void;
  onDeleteEntry: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  settings: AppSettings;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  history,
  selectedEntry,
  onSelectEntry,
  onDeleteEntry,
  onClearAll,
  settings,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'image' | 'video'>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<HistoryEntry | null>(null);

  // Detail view states
  const [showBoxes, setShowBoxes] = useState(settings.showBoundingBoxesByDefault);
  const [highlightedObjectId, setHighlightedObjectId] = useState<string | null>(null);
  const [activeVideoFrameIdx, setActiveVideoFrameIdx] = useState(0);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return history.filter((entry) => {
      if (typeFilter !== 'all' && entry.analysisType !== typeFilter) return false;
      if (!q) return true;
      const objectNames = flattenEntryObjects(entry)
        .map((o) => o.name.toLowerCase())
        .join(' ');
      return (
        entry.fileName.toLowerCase().includes(q) ||
        entry.uniqueCategories.join(' ').toLowerCase().includes(q) ||
        objectNames.includes(q)
      );
    });
  }, [history, searchQuery, typeFilter]);

  if (selectedEntry) {
    const isImage = selectedEntry.analysisType === 'image' && selectedEntry.imageResult;
    const isVideo = selectedEntry.analysisType === 'video' && selectedEntry.videoResult;
    const activeFrameResult = isVideo
      ? selectedEntry.videoResult!.frameResults[activeVideoFrameIdx] ??
        selectedEntry.videoResult!.frameResults[0]
      : null;
    const activeFrameThumb = isVideo
      ? selectedEntry.frameThumbnails?.[activeVideoFrameIdx] ??
        selectedEntry.frameThumbnails?.[0]
      : null;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                onSelectEntry(null);
                setHighlightedObjectId(null);
                setActiveVideoFrameIdx(0);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to History
            </button>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900">
                {selectedEntry.fileName}
              </h1>
              <p className="text-xs text-slate-500">
                {selectedEntry.analysisType === 'image' ? 'Image Detection' : 'Video Frame Analysis'}
                <span className="mx-1.5">·</span>
                <span className="tabular-nums">{formatDateTime(selectedEntry.createdAt)}</span>
                <span className="mx-1.5">·</span>
                <span className="tabular-nums">{formatBytes(selectedEntry.fileSizeBytes)}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportEntryAsJson(selectedEntry)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileJson className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => exportEntriesAsCsv([selectedEntry], selectedEntry.fileName)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {isImage && selectedEntry.imageResult && (
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            <div className="xl:col-span-7">
              {selectedEntry.previewDataUrl ? (
                <AnnotatedCanvas
                  imageSrc={selectedEntry.previewDataUrl}
                  altText={selectedEntry.fileName}
                  objects={selectedEntry.imageResult.objects}
                  showBoxes={showBoxes}
                  onToggleBoxes={() => setShowBoxes((v) => !v)}
                  showConfidence={settings.showEstimatedConfidence}
                  strokeWidth={settings.boxStrokeWidth}
                  highlightedObjectId={highlightedObjectId}
                  downloadFileName={`vision-ai-${selectedEntry.fileName}.png`}
                />
              ) : (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                  Preview image unavailable for this record.
                </div>
              )}
            </div>

            <div className="space-y-4 xl:col-span-5">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Scene Summary
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {selectedEntry.imageResult.sceneSummary}
                </p>
              </div>

              <DetectionResultsPanel
                objects={selectedEntry.imageResult.objects}
                coordinateFormat={settings.coordinateFormat}
                highlightedObjectId={highlightedObjectId}
                onHighlightObject={setHighlightedObjectId}
                sourceLabel={selectedEntry.fileName}
              />
            </div>
          </div>
        )}

        {isVideo && selectedEntry.videoResult && (
          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Sampled Frames ({selectedEntry.videoResult.frameResults.length})
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                {selectedEntry.videoResult.frameResults.map((frame, idx) => {
                  const thumb = selectedEntry.frameThumbnails?.[idx];
                  const isActive = idx === activeVideoFrameIdx;
                  return (
                    <button
                      key={frame.frameIndex}
                      type="button"
                      onClick={() => {
                        setActiveVideoFrameIdx(idx);
                        setHighlightedObjectId(null);
                      }}
                      className={`overflow-hidden rounded-lg border text-left transition-colors ${
                        isActive
                          ? 'border-blue-600 bg-blue-50/40 ring-1 ring-blue-600'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="aspect-video w-full bg-slate-900">
                        {thumb && (
                          <img
                            src={thumb.dataUrl}
                            alt={`Frame ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        )}
                      </div>
                      <div className="px-2.5 py-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">Frame {idx + 1}</span>
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-500">
                            <Clock className="h-3 w-3" />
                            {frame.timestampFormatted}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] tabular-nums text-blue-700">
                          {frame.objects.length} detections
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {activeFrameResult && (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="xl:col-span-6">
                  {activeFrameThumb ? (
                    <AnnotatedCanvas
                      imageSrc={activeFrameThumb.dataUrl}
                      altText={`Frame ${activeFrameResult.frameIndex + 1}`}
                      objects={activeFrameResult.objects}
                      showBoxes={showBoxes}
                      onToggleBoxes={() => setShowBoxes((v) => !v)}
                      showConfidence={settings.showEstimatedConfidence}
                      strokeWidth={settings.boxStrokeWidth}
                      highlightedObjectId={highlightedObjectId}
                      downloadFileName={`vision-ai-frame-${activeFrameResult.frameIndex + 1}.png`}
                    />
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                      Frame preview unavailable.
                    </div>
                  )}
                </div>
                <div className="xl:col-span-6">
                  <DetectionResultsPanel
                    objects={activeFrameResult.objects}
                    coordinateFormat={settings.coordinateFormat}
                    highlightedObjectId={highlightedObjectId}
                    onHighlightObject={setHighlightedObjectId}
                    sourceLabel={`Frame ${activeFrameResult.frameIndex + 1} (${activeFrameResult.timestampFormatted})`}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Detection History
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse past image and video analyses, reopen annotated visualizations, or export and manage records.
          </p>
        </div>

        {history.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-100"
          >
            <Trash2 className="h-4 w-4" />
            Clear All Results
          </button>
        )}
      </div>

      {history.length > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by file name, category, or detected object..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-100 p-1">
            {(['all', 'image', 'video'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  typeFilter === t
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t === 'all' ? 'All Types' : t === 'image' ? 'Images' : 'Videos'}
              </button>
            ))}
          </div>
        </div>
      )}

      {history.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <p className="font-display text-base font-semibold text-slate-900">
            No detection history saved yet
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Completed image and video frame analyses are automatically stored here for quick inspection and export.
          </p>
        </div>
      ) : filteredHistory.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center text-sm text-slate-500">
          No history entries match your current filter.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="px-5 py-3.5">Source File</th>
                  <th className="px-4 py-3.5">Type</th>
                  <th className="px-4 py-3.5">Date & Time</th>
                  <th className="px-4 py-3.5">Categories</th>
                  <th className="px-4 py-3.5 text-right">Detections</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map((entry) => (
                  <tr key={entry.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="px-5 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-14 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-slate-100">
                          {entry.previewDataUrl ? (
                            <img
                              src={entry.previewDataUrl}
                              alt={entry.fileName}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : entry.analysisType === 'image' ? (
                            <ImageIcon className="h-4 w-4 text-slate-400" />
                          ) : (
                            <Film className="h-4 w-4 text-slate-400" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveVideoFrameIdx(0);
                              onSelectEntry(entry);
                            }}
                            className="max-w-[240px] truncate text-left font-medium text-slate-900 hover:text-blue-600"
                          >
                            {entry.fileName}
                          </button>
                          <div className="font-mono text-xs tabular-nums text-slate-500">
                            {formatBytes(entry.fileSizeBytes)}
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-700">
                      {entry.analysisType === 'image' ? 'Image' : 'Video Frames'}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3.5 text-xs tabular-nums text-slate-500">
                      {formatDateTime(entry.createdAt)}
                    </td>

                    <td className="max-w-[220px] truncate px-4 py-3.5 text-xs text-slate-600">
                      {entry.uniqueCategories.length > 0
                        ? entry.uniqueCategories.join(' · ')
                        : 'None'}
                    </td>

                    <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                      {entry.totalDetections}
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveVideoFrameIdx(0);
                            onSelectEntry(entry);
                          }}
                          title="Open analysis results"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => exportEntryAsJson(entry)}
                          title="Export JSON"
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                          aria-label={`Export ${entry.fileName} as JSON`}
                        >
                          <FileJson className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(entry)}
                          title="Delete entry"
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Delete ${entry.fileName}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={confirmClearOpen}
        title="Clear all detection history?"
        description="This will permanently remove all stored image and video analysis records from this browser. Export any JSON or CSV reports you want to keep before confirming."
        confirmLabel="Clear All History"
        onConfirm={async () => {
          setConfirmClearOpen(false);
          await onClearAll();
        }}
        onCancel={() => setConfirmClearOpen(false)}
      />

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete history entry?"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.fileName}" and its ${deleteTarget.totalDetections} recorded detections from history?`
            : ''
        }
        confirmLabel="Delete Entry"
        onConfirm={async () => {
          if (deleteTarget) {
            await onDeleteEntry(deleteTarget.id);
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
