import React, { useMemo } from 'react';
import {
  ArrowRight,
  Film,
  Image as ImageIcon,
  Layers,
  ScanSearch,
} from 'lucide-react';
import type { HistoryEntry, NavSection } from '../types/vision';
import { getCategoryColor } from '../utils/canvasUtils';
import { flattenEntryObjects, formatDateTime } from '../utils/exportUtils';

interface DashboardViewProps {
  history: HistoryEntry[];
  onNavigate: (section: NavSection) => void;
  onOpenHistoryEntry: (entry: HistoryEntry) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  history,
  onNavigate,
  onOpenHistoryEntry,
}) => {
  const stats = useMemo(() => {
    let totalImages = 0;
    let totalVideos = 0;
    let totalObjects = 0;
    const categoryCounts = new Map<string, number>();

    for (const entry of history) {
      if (entry.analysisType === 'image') totalImages += 1;
      if (entry.analysisType === 'video') totalVideos += 1;

      const objects = flattenEntryObjects(entry);
      totalObjects += objects.length;

      for (const obj of objects) {
        categoryCounts.set(obj.category, (categoryCounts.get(obj.category) ?? 0) + 1);
      }
    }

    const categoryBreakdown = Array.from(categoryCounts.entries())
      .map(([category, count]) => ({
        category,
        count,
        share: totalObjects > 0 ? Math.round((count / totalObjects) * 100) : 0,
        color: getCategoryColor(category),
      }))
      .sort((a, b) => b.count - a.count);

    return {
      totalImages,
      totalVideos,
      totalObjects,
      uniqueCategories: categoryCounts.size,
      categoryBreakdown,
    };
  }, [history]);

  const recentEntries = history.slice(0, 6);
  const maxCategoryCount = stats.categoryBreakdown[0]?.count ?? 1;

  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 md:flex-row md:items-center">
        <div className="max-w-2xl">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Vision AI Visual Intelligence Workspace
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Intelligent Object Detection and Visual Analysis. Upload images or extract video frames to identify objects, inspect estimated bounding boxes, and export structured reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('image-detection')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-700"
          >
            <ImageIcon className="h-4 w-4" />
            Analyze Image
          </button>
          <button
            type="button"
            onClick={() => onNavigate('video-analysis')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Film className="h-4 w-4" />
            Analyze Video
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Images Analyzed</span>
            <ImageIcon className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold tabular-nums text-slate-900">
            {stats.totalImages}
          </div>
          <p className="mt-1 text-xs text-slate-500">Static visual scans completed</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Objects Identified</span>
            <ScanSearch className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold tabular-nums text-slate-900">
            {stats.totalObjects}
          </div>
          <p className="mt-1 text-xs text-slate-500">Across images and video frames</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Videos Processed</span>
            <Film className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold tabular-nums text-slate-900">
            {stats.totalVideos}
          </div>
          <p className="mt-1 text-xs text-slate-500">Multi-frame video extractions</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Object Categories Observed</span>
            <Layers className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-3 font-display text-3xl font-bold tabular-nums text-slate-900">
            {stats.uniqueCategories}
          </div>
          <p className="mt-1 text-xs text-slate-500">Distinct semantic classifications</p>
        </div>
      </div>

      {/* Main Analytics + Recent Activity Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Category Distribution Chart */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Object Category Distribution
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Computed from all recorded detections
              </p>
            </div>
            {stats.totalObjects > 0 && (
              <span className="font-mono text-xs tabular-nums text-slate-500">
                n = {stats.totalObjects}
              </span>
            )}
          </div>

          {stats.categoryBreakdown.length === 0 ? (
            <div className="mt-6 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-5 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">No detection data yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Run an image or video analysis to populate real category distribution analytics.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('image-detection')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                Start Image Detection
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-3.5">
              {stats.categoryBreakdown.slice(0, 8).map((item) => {
                const widthPct = Math.max(4, Math.round((item.count / maxCategoryCount) * 100));
                return (
                  <div key={item.category}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{item.category}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {item.count} ({item.share}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-sm bg-slate-100">
                      <div
                        className="h-full rounded-sm transition-all duration-300"
                        style={{ width: `${widthPct}%`, backgroundColor: item.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Detection Activity */}
        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900">
                Recent Detection Activity
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Click any completed scan to review bounding boxes and objects
              </p>
            </div>
            {history.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-blue-600 hover:text-blue-700"
              >
                View All History
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {recentEntries.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-700">No recent scans recorded</p>
              <p className="mt-1 text-xs text-slate-500">
                Completed image and video frame analyses will appear here with timestamps and object counts.
              </p>
              <div className="mt-4 flex justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('image-detection')}
                  className="rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  Open Image Detection
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('video-analysis')}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Open Video Analysis
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                    <th className="px-6 py-3">File Name</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Analyzed</th>
                    <th className="px-6 py-3 text-right">Detections</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentEntries.map((entry) => (
                    <tr
                      key={entry.id}
                      onClick={() => onOpenHistoryEntry(entry)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="max-w-[220px] truncate px-6 py-3 font-medium text-slate-900">
                        {entry.fileName}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {entry.analysisType === 'image' ? 'Image' : 'Video Frames'}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-slate-500">
                        {formatDateTime(entry.createdAt)}
                      </td>
                      <td className="px-6 py-3 text-right font-mono text-xs font-semibold tabular-nums text-slate-900">
                        {entry.totalDetections}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
