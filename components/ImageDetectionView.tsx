import React, { useCallback, useRef, useState } from 'react';
import {
  AlertCircle,
  FileJson,
  FileSpreadsheet,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  ScanSearch,
  UploadCloud,
} from 'lucide-react';
import type { AppSettings, HistoryEntry, ImageAnalysisResult } from '../types/vision';
import { createThumbnailDataUrl, fileToDataUrl } from '../utils/canvasUtils';
import { exportEntriesAsCsv, exportEntryAsJson, formatBytes } from '../utils/exportUtils';
import { AnnotatedCanvas } from './AnnotatedCanvas';
import { DetectionResultsPanel } from './DetectionResultsPanel';

interface ImageDetectionViewProps {
  settings: AppSettings;
  onAnalysisComplete: (entry: HistoryEntry) => Promise<void>;
}

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SIZE_BYTES = 15 * 1024 * 1024;

const SAMPLE_IMAGES = [
  {
    label: 'Urban Street Scene',
    fileName: 'sample_street_scene.jpg',
    url: '/src/assets/images/sample_street_scene_1796999724547.jpg',
  },
  {
    label: 'Developer Workspace',
    fileName: 'sample_desk_workspace.jpg',
    url: '/src/assets/images/sample_desk_workspace_1796999725106.jpg',
  },
];

export const ImageDetectionView: React.FC<ImageDetectionViewProps> = ({
  settings,
  onAnalysisComplete,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFile, setSelectedFile] = useState<{
    name: string;
    size: number;
    mimeType: string;
    dataUrl: string;
  } | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImageAnalysisResult | null>(null);
  const [savedEntry, setSavedEntry] = useState<HistoryEntry | null>(null);
  const [showBoxes, setShowBoxes] = useState(settings.showBoundingBoxesByDefault);
  const [highlightedObjectId, setHighlightedObjectId] = useState<string | null>(null);

  const processFile = useCallback(async (file: File) => {
    setError(null);
    setResult(null);
    setSavedEntry(null);
    setHighlightedObjectId(null);

    const mime = file.type.toLowerCase();
    if (!ACCEPTED_TYPES.has(mime)) {
      setError('Unsupported file format. Please upload a JPG, JPEG, PNG, or WEBP image.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setError(`Image file is too large (${formatBytes(file.size)}). Maximum allowed size is 15 MB.`);
      return;
    }

    try {
      const dataUrl = await fileToDataUrl(file);
      setSelectedFile({
        name: file.name,
        size: file.size,
        mimeType: mime,
        dataUrl,
      });
    } catch {
      setError('Failed to read the selected image file.');
    }
  }, []);

  const handleLoadSample = async (sample: (typeof SAMPLE_IMAGES)[number]) => {
    setError(null);
    setResult(null);
    setSavedEntry(null);
    setHighlightedObjectId(null);
    try {
      const res = await fetch(sample.url);
      if (!res.ok) throw new Error('Unable to load sample image.');
      const blob = await res.blob();
      const dataUrl = await fileToDataUrl(blob);
      setSelectedFile({
        name: sample.fileName,
        size: blob.size,
        mimeType: blob.type || 'image/jpeg',
        dataUrl,
      });
    } catch {
      setError('Could not load the sample image. Please upload a local image instead.');
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processFile(file);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await processFile(file);
    }
    e.target.value = '';
  };

  const handleAnalyze = async () => {
    if (!selectedFile) return;
    setIsAnalyzing(true);
    setError(null);
    setHighlightedObjectId(null);

    try {
      const base64 = selectedFile.dataUrl.split(',')[1] ?? '';
      const response = await fetch('/api/analyze-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: selectedFile.mimeType,
          fileName: selectedFile.name,
        }),
      });

      const payload = (await response.json()) as ImageAnalysisResult & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || `Analysis request failed (HTTP ${response.status}).`);
      }

      setResult(payload);
      setShowBoxes(settings.showBoundingBoxesByDefault);

      const previewThumb = await createThumbnailDataUrl(selectedFile.dataUrl, 960, 0.85);
      const uniqueCategories = Array.from(
        new Set(payload.objects.map((o) => o.category))
      ).sort();

      const entry: HistoryEntry = {
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        analysisType: 'image',
        fileName: selectedFile.name,
        fileSizeBytes: selectedFile.size,
        mimeType: selectedFile.mimeType,
        createdAt: payload.analyzedAt,
        totalDetections: payload.objects.length,
        uniqueCategories,
        previewDataUrl: previewThumb,
        imageResult: payload,
      };

      setSavedEntry(entry);
      await onAnalysisComplete(entry);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'An unexpected network error occurred while analyzing the image.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setResult(null);
    setSavedEntry(null);
    setError(null);
    setHighlightedObjectId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Image Object Detection
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload a JPG, PNG, or WEBP image to detect objects, inspect AI-estimated bounding boxes on HTML Canvas, and export annotated results.
          </p>
        </div>

        {selectedFile && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleReset}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              Reset & Upload Another
            </button>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={isAnalyzing}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Analyzing Image...
                </>
              ) : (
                <>
                  <ScanSearch className="h-4 w-4" />
                  {result ? 'Re-Analyze Image' : 'Run Object Detection'}
                </>
              )}
            </button>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          <div>
            <p className="font-medium text-red-900">Unable to process image</p>
            <p className="mt-0.5 text-red-700">{error}</p>
          </div>
        </div>
      )}

      {!selectedFile ? (
        <div className="space-y-5">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-16 text-center transition-colors ${
              isDragging
                ? 'border-blue-500 bg-blue-50/70'
                : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-slate-50/60'
            }`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <UploadCloud className="h-6 w-6" />
            </div>
            <h2 className="mt-4 font-display text-base font-semibold text-slate-900">
              Drag and drop an image here, or browse files
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Supports JPG, JPEG, PNG, and WEBP up to 15 MB
            </p>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
            >
              Select Image File
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Quick Demo Test Images
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Load a sample photograph to test live Gemini Vision object detection immediately.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {SAMPLE_IMAGES.map((sample) => (
                <button
                  key={sample.fileName}
                  type="button"
                  onClick={() => handleLoadSample(sample)}
                  className="group flex items-center gap-4 rounded-lg border border-slate-200 bg-slate-50/60 p-3 text-left transition-colors hover:border-blue-300 hover:bg-blue-50/40"
                >
                  <img
                    src={sample.url}
                    alt={sample.label}
                    referrerPolicy="no-referrer"
                    className="h-16 w-24 shrink-0 rounded-md object-cover"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 group-hover:text-blue-700">
                      {sample.label}
                    </div>
                    <div className="mt-0.5 truncate font-mono text-xs text-slate-500">
                      {sample.fileName}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Image / Canvas Viewport */}
          <div className="space-y-4 xl:col-span-7">
            {result ? (
              <AnnotatedCanvas
                imageSrc={selectedFile.dataUrl}
                altText={`Annotated detection canvas for ${selectedFile.name}`}
                objects={result.objects}
                showBoxes={showBoxes}
                onToggleBoxes={() => setShowBoxes((v) => !v)}
                showConfidence={settings.showEstimatedConfidence}
                strokeWidth={settings.boxStrokeWidth}
                highlightedObjectId={highlightedObjectId}
                downloadFileName={`vision-ai-${selectedFile.name.replace(/\.[^.]+$/, '')}.png`}
              />
            ) : (
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 text-xs text-slate-600">
                  <span className="font-medium text-slate-900">{selectedFile.name}</span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {formatBytes(selectedFile.size)}
                  </span>
                </div>
                <div className="relative flex min-h-[300px] items-center justify-center bg-slate-950 p-3">
                  <img
                    src={selectedFile.dataUrl}
                    alt={selectedFile.name}
                    referrerPolicy="no-referrer"
                    className="max-h-[520px] w-auto max-w-full rounded object-contain"
                  />
                  {isAnalyzing && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/70 text-white backdrop-blur-[2px]">
                      <Loader2 className="h-8 w-8 animate-spin text-blue-400" />
                      <p className="mt-3 text-sm font-medium">
                        Analyzing image with Gemini Vision...
                      </p>
                      <p className="mt-1 text-xs text-slate-300">
                        Identifying objects, categories, and estimated bounding coordinates
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Right: Summary & Results Panel */}
          <div className="space-y-4 xl:col-span-5">
            {!result ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <ImageIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Ready for Visual Analysis
                    </h2>
                    <p className="text-xs text-slate-500">
                      {selectedFile.name} · {formatBytes(selectedFile.size)}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-slate-600">
                  Click <strong className="font-semibold text-slate-900">Run Object Detection</strong> above to send this image to the Gemini Vision backend. Detected objects will be listed here and plotted onto the HTML Canvas.
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Analysis Summary
                    </h2>
                    {savedEntry && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => exportEntryAsJson(savedEntry)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <FileJson className="h-3.5 w-3.5" />
                          JSON
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            exportEntriesAsCsv([savedEntry], `image-${savedEntry.fileName}`)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" />
                          CSV
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    {result.sceneSummary}
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
                    <div>
                      <div className="text-xs text-slate-500">Objects Found</div>
                      <div className="mt-0.5 font-display text-xl font-bold tabular-nums text-slate-900">
                        {result.objects.length}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Categories</div>
                      <div className="mt-0.5 font-display text-xl font-bold tabular-nums text-slate-900">
                        {new Set(result.objects.map((o) => o.category)).size}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Latency</div>
                      <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900">
                        {(result.processingTimeMs / 1000).toFixed(2)}s
                      </div>
                    </div>
                  </div>
                </div>

                <DetectionResultsPanel
                  objects={result.objects}
                  coordinateFormat={settings.coordinateFormat}
                  highlightedObjectId={highlightedObjectId}
                  onHighlightObject={setHighlightedObjectId}
                  sourceLabel={selectedFile.name}
                />
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
