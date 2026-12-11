import type { DetectedObject, HistoryEntry } from '../types/vision';

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function flattenEntryObjects(entry: HistoryEntry): DetectedObject[] {
  if (entry.analysisType === 'image' && entry.imageResult) {
    return entry.imageResult.objects;
  }
  if (entry.analysisType === 'video' && entry.videoResult) {
    return entry.videoResult.frameResults.flatMap((frame) => frame.objects);
  }
  return [];
}

function sanitizeHistoryForExport(entry: HistoryEntry) {
  const { previewDataUrl: _p, frameThumbnails: _f, ...rest } = entry;
  return rest;
}

export function exportEntryAsJson(entry: HistoryEntry): void {
  const payload = sanitizeHistoryForExport(entry);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const safeName = entry.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  triggerDownload(blob, `vision-ai-report-${safeName}.json`);
}

export function exportAllAsJson(entries: HistoryEntry[]): void {
  const payload = {
    exportedAt: new Date().toISOString(),
    totalAnalyses: entries.length,
    analyses: entries.map(sanitizeHistoryForExport),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `vision-ai-all-reports-${new Date().toISOString().slice(0, 10)}.json`);
}

export function exportEntriesAsCsv(entries: HistoryEntry[], fileNameSuffix: string): void {
  const headers = [
    'Analysis ID',
    'File Name',
    'Analysis Type',
    'Analyzed At',
    'Frame Index',
    'Timestamp',
    'Object Name',
    'Category',
    'Description',
    'Box YMin (0-1000)',
    'Box XMin (0-1000)',
    'Box YMax (0-1000)',
    'Box XMax (0-1000)',
    'AI Estimated Confidence (%)',
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const entry of entries) {
    const objects = flattenEntryObjects(entry);
    if (objects.length === 0) {
      rows.push(
        [
          entry.id,
          entry.fileName,
          entry.analysisType,
          entry.createdAt,
          '',
          '',
          'No objects detected',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
      continue;
    }

    for (const obj of objects) {
      rows.push(
        [
          entry.id,
          entry.fileName,
          entry.analysisType,
          entry.createdAt,
          obj.frameIndex !== undefined ? obj.frameIndex + 1 : '',
          obj.timestampFormatted ?? '',
          obj.name,
          obj.category,
          obj.description,
          obj.boundingBox ? obj.boundingBox.ymin : '',
          obj.boundingBox ? obj.boundingBox.xmin : '',
          obj.boundingBox ? obj.boundingBox.ymax : '',
          obj.boundingBox ? obj.boundingBox.xmax : '',
          obj.estimatedConfidence ?? '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `vision-ai-${fileNameSuffix}.csv`);
}
