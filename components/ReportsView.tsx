import React, { useMemo, useState } from 'react';
import { FileBarChart2, FileJson, FileSpreadsheet, Printer } from 'lucide-react';
import type { AppSettings, HistoryEntry } from '../types/vision';
import { formatBoundingBox } from '../utils/canvasUtils';
import {
  exportAllAsJson,
  exportEntriesAsCsv,
  exportEntryAsJson,
  flattenEntryObjects,
  formatDateTime,
} from '../utils/exportUtils';

interface ReportsViewProps {
  history: HistoryEntry[];
  settings: AppSettings;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ history, settings }) => {
  const [selectedScope, setSelectedScope] = useState<string>('all');

  const scopedEntries = useMemo(() => {
    if (selectedScope === 'all') return history;
    return history.filter((entry) => entry.id === selectedScope);
  }, [history, selectedScope]);

  const reportSummary = useMemo(() => {
    const categoryCounts = new Map<string, number>();
    const rows: Array<{
      entryId: string;
      fileName: string;
      analysisType: string;
      frameLabel: string;
      name: string;
      category: string;
      position: string;
      confidence: number | null;
    }> = [];

    for (const entry of scopedEntries) {
      const objects = flattenEntryObjects(entry);
      for (const obj of objects) {
        categoryCounts.set(obj.category, (categoryCounts.get(obj.category) ?? 0) + 1);
        rows.push({
          entryId: entry.id,
          fileName: entry.fileName,
          analysisType: entry.analysisType === 'image' ? 'Image' : 'Video',
          frameLabel:
            obj.frameIndex !== undefined
              ? `F${obj.frameIndex + 1} (${obj.timestampFormatted ?? ''})`
              : 'Full Image',
          name: obj.name,
          category: obj.category,
          position: formatBoundingBox(obj.boundingBox, settings.coordinateFormat),
          confidence: obj.estimatedConfidence,
        });
      }
    }

    const categoryBreakdown = Array.from(categoryCounts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);

    return {
      totalScans: scopedEntries.length,
      totalDetections: rows.length,
      categoryBreakdown,
      rows,
    };
  }, [scopedEntries, settings.coordinateFormat]);

  const handleExportJson = () => {
    if (selectedScope === 'all') {
      exportAllAsJson(scopedEntries);
    } else if (scopedEntries[0]) {
      exportEntryAsJson(scopedEntries[0]);
    }
  };

  const handleExportCsv = () => {
    const suffix =
      selectedScope === 'all'
        ? `all-reports-${new Date().toISOString().slice(0, 10)}`
        : scopedEntries[0]?.fileName ?? 'report';
    exportEntriesAsCsv(scopedEntries, suffix);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Detection Reports & Exports
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Generate structured visual detection reports and export raw bounding data in JSON or CSV format.
          </p>
        </div>

        {history.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileJson className="h-4 w-4" />
              Download JSON
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <FileSpreadsheet className="h-4 w-4" />
              Download CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-slate-800"
            >
              <Printer className="h-4 w-4" />
              Print Report
            </button>
          </div>
        )}
      </div>

      {history.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <FileBarChart2 className="h-5 w-5" />
          </div>
          <p className="mt-3 font-display text-base font-semibold text-slate-900">
            No report data available yet
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Complete at least one image or video analysis to generate exportable JSON and CSV detection reports.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="no-print flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
            <label htmlFor="report-scope" className="text-sm font-medium text-slate-700">
              Report Scope
            </label>
            <select
              id="report-scope"
              value={selectedScope}
              onChange={(e) => setSelectedScope(e.target.value)}
              className="w-full max-w-md rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none"
            >
              <option value="all">
                All Recorded Analyses ({history.length} total)
              </option>
              {history.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.fileName} ({entry.analysisType === 'image' ? 'Image' : 'Video'} ·{' '}
                  {entry.totalDetections} detections)
                </option>
              ))}
            </select>
          </div>

          {/* Printable Summary Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Vision AI Structured Detection Report
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Generated {formatDateTime(new Date().toISOString())} · Scope:{' '}
                  {selectedScope === 'all'
                    ? 'All Stored Analyses'
                    : scopedEntries[0]?.fileName ?? ''}
                </p>
              </div>
              <div className="flex items-center gap-6 text-right">
                <div>
                  <div className="text-xs text-slate-500">Analyses</div>
                  <div className="font-display text-xl font-bold tabular-nums text-slate-900">
                    {reportSummary.totalScans}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Total Detections</div>
                  <div className="font-display text-xl font-bold tabular-nums text-slate-900">
                    {reportSummary.totalDetections}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Categories</div>
                  <div className="font-display text-xl font-bold tabular-nums text-slate-900">
                    {reportSummary.categoryBreakdown.length}
                  </div>
                </div>
              </div>
            </div>

            {reportSummary.categoryBreakdown.length > 0 && (
              <div className="mt-5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Category Counts
                </h3>
                <div className="mt-2.5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {reportSummary.categoryBreakdown.map((item) => (
                    <div
                      key={item.category}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                    >
                      <div className="text-xs text-slate-600">{item.category}</div>
                      <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900">
                        {item.count}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-500">
                    <th className="px-3 py-2.5 font-medium">File</th>
                    <th className="px-3 py-2.5 font-medium">Source / Frame</th>
                    <th className="px-3 py-2.5 font-medium">Object Name</th>
                    <th className="px-3 py-2.5 font-medium">Category</th>
                    <th className="px-3 py-2.5 font-medium">Approx. Bounding Box</th>
                    <th className="px-3 py-2.5 text-right font-medium">AI-Est. Certainty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {reportSummary.rows.map((row, idx) => (
                    <tr key={`${row.entryId}-${idx}`} className="hover:bg-slate-50/70">
                      <td className="max-w-[180px] truncate px-3 py-2.5 font-medium text-slate-900">
                        {row.fileName}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono text-slate-600">
                        {row.frameLabel}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{row.name}</td>
                      <td className="px-3 py-2.5 text-slate-600">{row.category}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono tabular-nums text-slate-600">
                        {row.position}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">
                        {row.confidence !== null ? `${row.confidence}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
