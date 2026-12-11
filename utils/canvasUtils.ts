import type { BoundingBox, DetectedObject, VideoFrameInput } from '../types/vision';

const CATEGORY_COLORS: Record<string, string> = {
  Person: '#2563EB',
  Vehicle: '#0EA5E9',
  Electronics: '#4F46E5',
  Furniture: '#0D9488',
  Animal: '#D97706',
  'Food & Beverage': '#EA580C',
  'Signage & Text': '#7C3AED',
  Apparel: '#DB2777',
  Architecture: '#475569',
  'Plant & Nature': '#16A34A',
  'Tool & Equipment': '#0284C7',
  Other: '#1D4ED8',
};

export function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] ?? '#2563EB';
}

export function formatBoundingBox(
  box: BoundingBox | null,
  format: 'normalized' | 'percentage'
): string {
  if (!box) return 'Not localized';
  if (format === 'percentage') {
    const top = Math.round(box.ymin / 10);
    const left = Math.round(box.xmin / 10);
    const bottom = Math.round(box.ymax / 10);
    const right = Math.round(box.xmax / 10);
    return `Y ${top}%–${bottom}%, X ${left}%–${right}%`;
  }
  return `[${box.ymin}, ${box.xmin}, ${box.ymax}, ${box.xmax}]`;
}

export function formatTimestamp(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const minStr = String(mins).padStart(2, '0');
  const secStr = secs.toFixed(1).padStart(4, '0');
  return `${minStr}:${secStr}`;
}

export interface DrawCanvasOptions {
  showBoxes: boolean;
  showConfidence: boolean;
  strokeWidth: 'thin' | 'medium' | 'thick';
  highlightedObjectId?: string | null;
}

export function drawDetectionsOnCanvas(
  canvas: HTMLCanvasElement,
  img: HTMLImageElement,
  objects: DetectedObject[],
  options: DrawCanvasOptions
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;
  if (!naturalWidth || !naturalHeight) return;

  canvas.width = naturalWidth;
  canvas.height = naturalHeight;

  ctx.clearRect(0, 0, naturalWidth, naturalHeight);
  ctx.drawImage(img, 0, 0, naturalWidth, naturalHeight);

  if (!options.showBoxes) return;

  const baseScale = Math.max(1, Math.min(naturalWidth, naturalHeight) / 600);
  const strokeMultiplier =
    options.strokeWidth === 'thin' ? 1.8 : options.strokeWidth === 'thick' ? 3.8 : 2.6;
  const lineWidth = Math.max(2, Math.round(baseScale * strokeMultiplier));
  const fontSize = Math.max(13, Math.round(baseScale * 14));

  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", "DM Sans", sans-serif`;
  ctx.textBaseline = 'top';

  // Draw non-highlighted boxes first, then highlighted box on top
  const sorted = [...objects].sort((a, b) => {
    const aActive = a.id === options.highlightedObjectId ? 1 : 0;
    const bActive = b.id === options.highlightedObjectId ? 1 : 0;
    return aActive - bActive;
  });

  for (const obj of sorted) {
    if (!obj.hasValidBox || !obj.boundingBox) continue;

    const { ymin, xmin, ymax, xmax } = obj.boundingBox;
    const x = (xmin / 1000) * naturalWidth;
    const y = (ymin / 1000) * naturalHeight;
    const w = ((xmax - xmin) / 1000) * naturalWidth;
    const h = ((ymax - ymin) / 1000) * naturalHeight;

    const isHighlighted = options.highlightedObjectId === obj.id;
    const hasHighlight = Boolean(options.highlightedObjectId);
    const color = getCategoryColor(obj.category);

    ctx.save();
    ctx.globalAlpha = hasHighlight && !isHighlighted ? 0.35 : 1;

    // Subtle fill when highlighted
    if (isHighlighted) {
      ctx.fillStyle = `${color}28`;
      ctx.fillRect(x, y, w, h);
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = isHighlighted ? lineWidth * 1.5 : lineWidth;
    ctx.strokeRect(x, y, w, h);

    // Label pill
    const confSuffix =
      options.showConfidence && obj.estimatedConfidence !== null
        ? ` (${obj.estimatedConfidence}%)`
        : '';
    const label = `${obj.name}${confSuffix}`;
    const padX = Math.round(fontSize * 0.5);
    const padY = Math.round(fontSize * 0.28);
    const textMetrics = ctx.measureText(label);
    const labelW = Math.min(naturalWidth - 4, textMetrics.width + padX * 2);
    const labelH = fontSize + padY * 2;

    const labelX = Math.max(0, Math.min(x, naturalWidth - labelW));
    const labelY = y - labelH >= 0 ? y - labelH : Math.min(y + 2, naturalHeight - labelH);

    ctx.fillStyle = color;
    ctx.fillRect(labelX, labelY, labelW, labelH);

    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(label, labelX + padX, labelY + padY, labelW - padX * 2);
    ctx.restore();
  }
}

export async function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

export async function createThumbnailDataUrl(
  sourceDataUrl: string,
  maxDimension = 720,
  quality = 0.8
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
      const targetW = Math.max(1, Math.round(img.width * ratio));
      const targetH = Math.max(1, Math.round(img.height * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(sourceDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => reject(new Error('Unable to decode image for preview.'));
    img.src = sourceDataUrl;
  });
}

export async function extractFramesFromVideoFile(
  videoFile: File,
  frameCount: number,
  onProgress?: (current: number, total: number) => void
): Promise<{
  durationSeconds: number;
  frames: VideoFrameInput[];
  thumbnails: Array<{
    frameIndex: number;
    timestampSeconds: number;
    timestampFormatted: string;
    dataUrl: string;
  }>;
}> {
  const objectUrl = URL.createObjectURL(videoFile);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = objectUrl;

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Timed out while loading video metadata.'));
      }, 15000);
      video.onloadedmetadata = () => {
        clearTimeout(timeout);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timeout);
        reject(new Error('Unable to decode this video format in the browser.'));
      };
    });

    const duration = video.duration;
    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error('Video duration could not be determined.');
    }

    const safeCount = Math.max(1, Math.min(12, frameCount));
    const startSec = duration > 1 ? Math.min(0.4, duration * 0.05) : 0;
    const endSec = duration > 1 ? Math.max(startSec + 0.1, duration * 0.95) : duration * 0.8;

    const timestamps: number[] = [];
    if (safeCount === 1) {
      timestamps.push(duration * 0.5);
    } else {
      const span = endSec - startSec;
      for (let i = 0; i < safeCount; i++) {
        timestamps.push(startSec + (span * i) / (safeCount - 1));
      }
    }

    const maxWidth = 960;
    const scale = Math.min(1, maxWidth / (video.videoWidth || 960));
    const canvasWidth = Math.max(1, Math.round((video.videoWidth || 640) * scale));
    const canvasHeight = Math.max(1, Math.round((video.videoHeight || 360) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable for frame extraction.');
    }

    const frames: VideoFrameInput[] = [];
    const thumbnails: Array<{
      frameIndex: number;
      timestampSeconds: number;
      timestampFormatted: string;
      dataUrl: string;
    }> = [];

    for (let i = 0; i < timestamps.length; i++) {
      const targetTime = timestamps[i];
      await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error(`Timed out seeking to ${formatTimestamp(targetTime)}.`));
        }, 10000);

        const handleSeeked = () => {
          clearTimeout(timeout);
          video.removeEventListener('seeked', handleSeeked);
          resolve();
        };
        video.addEventListener('seeked', handleSeeked);
        video.currentTime = targetTime;
      });

      ctx.drawImage(video, 0, 0, canvasWidth, canvasHeight);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const base64 = dataUrl.split(',')[1] ?? '';
      const formatted = formatTimestamp(targetTime);

      frames.push({
        frameIndex: i,
        timestampSeconds: Number(targetTime.toFixed(2)),
        timestampFormatted: formatted,
        imageBase64: base64,
        mimeType: 'image/jpeg',
      });

      thumbnails.push({
        frameIndex: i,
        timestampSeconds: Number(targetTime.toFixed(2)),
        timestampFormatted: formatted,
        dataUrl,
      });

      onProgress?.(i + 1, timestamps.length);
    }

    return {
      durationSeconds: Number(duration.toFixed(2)),
      frames,
      thumbnails,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
