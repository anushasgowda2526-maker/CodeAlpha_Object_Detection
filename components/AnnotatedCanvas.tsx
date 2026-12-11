import React, { useEffect, useRef, useState } from 'react';
import { Download, Eye, EyeOff } from 'lucide-react';
import type { DetectedObject } from '../types/vision';
import { drawDetectionsOnCanvas } from '../utils/canvasUtils';

interface AnnotatedCanvasProps {
  imageSrc: string;
  altText: string;
  objects: DetectedObject[];
  showBoxes: boolean;
  onToggleBoxes?: () => void;
  showConfidence: boolean;
  strokeWidth: 'thin' | 'medium' | 'thick';
  highlightedObjectId: string | null;
  downloadFileName?: string;
  onDownloadReady?: (downloadFn: () => void) => void;
}

export const AnnotatedCanvas: React.FC<AnnotatedCanvasProps> = ({
  imageSrc,
  altText,
  objects,
  showBoxes,
  onToggleBoxes,
  showConfidence,
  strokeWidth,
  highlightedObjectId,
  downloadFileName = 'annotated-detection.png',
  onDownloadReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    setImageLoaded(false);
    setLoadError(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      setImageLoaded(true);
    };
    img.onerror = () => {
      setLoadError('Unable to render visual asset on canvas.');
    };
    img.src = imageSrc;
  }, [imageSrc]);

  useEffect(() => {
    if (!imageLoaded || !imgRef.current || !canvasRef.current) return;
    drawDetectionsOnCanvas(canvasRef.current, imgRef.current, objects, {
      showBoxes,
      showConfidence,
      strokeWidth,
      highlightedObjectId,
    });
  }, [imageLoaded, objects, showBoxes, showConfidence, strokeWidth, highlightedObjectId]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = downloadFileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  useEffect(() => {
    if (imageLoaded && onDownloadReady) {
      onDownloadReady(handleDownload);
    }
  });

  const validBoxCount = objects.filter((o) => o.hasValidBox && o.boundingBox).length;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="text-xs text-slate-600">
          <span className="font-medium text-slate-900">Canvas Annotation Viewport</span>
          <span className="mx-2 text-slate-300">·</span>
          <span className="tabular-nums">
            {validBoxCount} {validBoxCount === 1 ? 'box' : 'boxes'} localized
          </span>
        </div>
        <div className="flex items-center gap-2">
          {onToggleBoxes && (
            <button
              type="button"
              onClick={onToggleBoxes}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
            >
              {showBoxes ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {showBoxes ? 'Hide Boxes' : 'Show Boxes'}
            </button>
          )}
          <button
            type="button"
            onClick={handleDownload}
            disabled={!imageLoaded}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            Download Annotated
          </button>
        </div>
      </div>

      <div className="relative flex min-h-[280px] items-center justify-center bg-slate-950 p-3">
        {loadError ? (
          <div className="text-center text-sm text-red-400">{loadError}</div>
        ) : (
          <canvas
            ref={canvasRef}
            aria-label={altText}
            className="max-h-[540px] w-auto max-w-full rounded object-contain"
          />
        )}
      </div>

      <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500">
        Bounding boxes reflect AI-estimated spatial coordinates (0–1000 normalized scale) and are approximate rather than guaranteed pixel-perfect measurements.
      </div>
    </div>
  );
};
