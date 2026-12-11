import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Clock,
  FileJson,
  FileSpreadsheet,
  Film,
  Info,
  Loader2,
  RotateCcw,
  ScanSearch,
  UploadCloud,
} from 'lucide-react';
import type { AppSettings, HistoryEntry, VideoAnalysisResult } from '../types/vision';
import {
  extractFramesFromVideoFile,
  formatTimestamp,
  getCategoryColor,
} from '../utils/canvasUtils';
import { exportEntriesAsCsv, exportEntryAsJson, formatBytes } from '../utils/exportUtils';
import { AnnotatedCanvas } from './AnnotatedCanvas';
import { DetectionResultsPanel } from './DetectionResultsPanel';

interface VideoAnalysisViewProps {
  settings: AppSettings;
  onAnalysisComplete: (entry: HistoryEntry) => Promise<void>;
}

const ACCEPTED_VIDEO_TYPES = new Set([
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'video/x-m4v',
]);
const ACCEPTED_VIDEO_EXT = /\.(mp4|mov|webm)$/i;
const MAX_VIDEO_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

type VideoResultsTab = 'selected-frame' | 'all-instances' | 'distinct-labels';

export const VideoAnalysisView: React.FC<VideoAnalysisViewProps> = ({
  settings,
  onAnalysisComplete,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [frameCount, setFrameCount] = useState<3 | 5 | 8 | 10>(settings.defaultVideoFrameCount);
  const [isDragging, setIsDragging] = useState(false);

  const [stage, setStage] = useState<'idle' | 'extracting' | 'analyzing'>('idle');
  const [extractProgress, setExtractProgress] = useState<{ current: number; total: number }>({
    current: 0,
    total: 0,
  });
  const [error, setError] = useState<string | null>(null);

  const [thumbnails, setThumbnails] = useState<
    Array<{
      frameIndex: number;
      timestampSeconds: number;
      timestampFormatted: string;
      dataUrl: string;
    }>
  >([]);
  const [result, setResult] = useState<VideoAnalysisResult | null>(null);
  const [savedEntry, setSavedEntry] = useState<HistoryEntry | null>(null);
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);
  const [resultsTab, setResultsTab] = useState<VideoResultsTab>('selected-frame');
  const [showBoxes, setShowBoxes] = useState(settings.showBoundingBoxesByDefault);
  const [highlightedObjectId, setHighlightedObjectId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  const handleSelectFile = useCallback(
    (file: File) => {
      setError(null);
      setResult(null);
      setSavedEntry(null);
      setThumbnails([]);
      setActiveFrameIdx(0);
      setHighlightedObjectId(null);

      const typeOk =
        ACCEPTED_VIDEO_TYPES.has(file.type.toLowerCase()) || ACCEPTED_VIDEO_EXT.test(file.name);
      if (!typeOk) {
        setError('Unsupported video format. Please upload an MP4, MOV, or WEBM video file.');
        return;
      }
      if (file.size > MAX_VIDEO_SIZE_BYTES) {
        setError(
          `Video file is too large (${formatBytes(file.size)}). Maximum allowed size is 100 MB.`
        );
        return;
      }

      if (videoUrl) URL.revokeObjectURL(videoUrl);
      const nextUrl = URL.createObjectURL(file);
      setVideoFile(file);
      setVideoUrl(nextUrl);
    },
    [videoUrl]
  );

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleSelectFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleSelectFile(file);
    e.target.value = '';
  };

  const handleAnalyzeVideo = async () => {
    if (!videoFile) return;
    setError(null);
    setResult(null);
    setSavedEntry(null);
    setHighlightedObjectId(null);

    try {
      setStage('extracting');
      setExtractProgress({ current: 0, total: frameCount });

      const extracted = await extractFramesFromVideoFile(
        videoFile,
        frameCount,
        (current, total) => setExtractProgress({ current, total })
      );

      setThumbnails(extracted.thumbnails);
      setStage('analyzing');

      const response = await fetch('/api/analyze-video-frames', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: videoFile.name,
          durationSeconds: extracted.durationSeconds,
          frames: extracted.frames,
        }),
      });

      const payload = (await response.json()) as VideoAnalysisResult & { error?: string };
      if (!response.ok) {
        throw new Error(payload.error || `Video analysis failed (HTTP ${response.status}).`);
      }

      setResult(payload);
      setActiveFrameIdx(0);
      setResultsTab('selected-frame');
      setShowBoxes(settings.showBoundingBoxesByDefault);

      const allObjects = payload.frameResults.flatMap((f) => f.objects);
      const uniqueCategories = Array.from(new Set(allObjects.map((o) => o.category))).sort();

      const entry: HistoryEntry = {
        id: `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        analysisType: 'video',
        fileName: videoFile.name,
        fileSizeBytes: videoFile.size,
        mimeType: videoFile.type || 'video/mp4',
        createdAt: payload.analyzedAt,
        totalDetections: payload.totalInstancesDetected,
        uniqueCategories,
        previewDataUrl: extracted.thumbnails[0]?.dataUrl,
        frameThumbnails: extracted.thumbnails,
        videoResult: payload,
      };

      setSavedEntry(entry);
      await onAnalysisComplete(entry);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'An unexpected error occurred while processing the video.'
      );
    } finally {
      setStage('idle');
    }
  };

  const handleReset = () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoFile(null);
    setVideoUrl(null);
    setThumbnails([]);
    setResult(null);
    setSavedEntry(null);
    setError(null);
    setStage('idle');
    setHighlightedObjectId(null);
  };

  const activeFrameResult = result?.frameResults[activeFrameIdx] ?? null;
  const activeFrameThumbnail = thumbnails[activeFrameIdx] ?? null;

  const allFrameInstances = useMemo(() => {
    if (!result) return [];
    return result.frameResults.flatMap((f) => f.objects);
  }, [result]);

  const isProcessing = stage !== 'idle';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Video Frame Analysis
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Upload an MP4, MOV, or WEBM video to extract sampled frames with timestamps and detect objects across the timeline.
          </p>
        </div>

        {videoFile && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5">
              <span className="text-xs font-medium text-slate-600">Sample Frames:</span>
              <select
                value={frameCount}
                onChange={(e) => setFrameCount(Number(e.target.value) as 3 | 5 | 8 | 10)}
                disabled={isProcessing}
                aria-label="Number of frames to sample"
                className="bg-transparent font-mono text-xs font-semibold text-slate-900 focus:outline-none"
              >
                <option value={3}>3 frames</option>
                <option value={5}>5 frames</option>
                <option value={8}>8 frames</option>
                <option value={10}>10 frames</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleReset}
              disabled={isProcessing}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              Reset Video
            </button>

            <button
              type="button"
              onClick={handleAnalyzeVideo}
              disabled={isProcessing}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {stage === 'extracting'
                    ? `Extracting (${extractProgress.current}/${extractProgress.total})...`
                    : 'Analyzing Frames...'}
                </>
              ) : (
                <>
                  <ScanSearch className="h-4 w-4" />
                  {result ? 'Re-Sample & Analyze' : 'Extract & Analyze Frames'}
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
            <p className="font-medium text-red-900">Unable to process video</p>
            <p className="mt-0.5 text-red-700">{error}</p>
          </div>
        </div>
      )}

      {!videoFile ? (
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
            Drag and drop a video file here, or browse
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Supports MP4, MOV, and WEBM up to 100 MB · Keyframes are extracted locally in your browser
          </p>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              fileInputRef.current?.click();
            }}
            className="mt-5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800"
          >
            Select Video File
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top Video Preview + Scope Disclosure */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
              <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 text-xs text-slate-600">
                <span className="flex items-center gap-2 font-medium text-slate-900">
                  <Film className="h-4 w-4 text-blue-600" />
                  {videoFile.name}
                </span>
                <span className="font-mono tabular-nums text-slate-500">
                  {formatBytes(videoFile.size)}
                </span>
              </div>
              <div className="bg-slate-950 p-2">
                {videoUrl && (
                  <video
                    src={videoUrl}
                    controls
                    className="max-h-[360px] w-full rounded object-contain"
                  />
                )}
              </div>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Sampled-Frame Inspection Methodology
                </h2>
                <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-600">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                  <p>
                    Vision AI extracts evenly spaced keyframes from your video and evaluates each frame independently with Gemini Vision. Repeated detections across frames represent object instances at specific timestamps rather than continuous pixel-level tracking IDs.
                  </p>
                </div>
              </div>

              {result ? (
                <div className="space-y-4 border-t border-slate-100 pt-4">
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-2">
                    <div>
                      <div className="text-xs text-slate-500">Total Frame Instances</div>
                      <div className="mt-0.5 font-display text-2xl font-bold tabular-nums text-slate-900">
                        {result.totalInstancesDetected}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Distinct Labels</div>
                      <div className="mt-0.5 font-display text-2xl font-bold tabular-nums text-slate-900">
                        {result.uniqueObjects.length}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Frames Analyzed</div>
                      <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900">
                        {result.sampledFrameCount}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500">Video Duration</div>
                      <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-900">
                        {formatTimestamp(result.durationSeconds)}
                      </div>
                    </div>
                  </div>

                  {savedEntry && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => exportEntryAsJson(savedEntry)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <FileJson className="h-3.5 w-3.5" />
                        Export JSON
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          exportEntriesAsCsv([savedEntry], `video-${savedEntry.fileName}`)
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        <FileSpreadsheet className="h-3.5 w-3.5" />
                        Export CSV
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="border-t border-slate-100 pt-4 text-xs text-slate-500">
                  {isProcessing ? (
                    <div className="flex items-center gap-2.5 text-blue-700">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>
                        {stage === 'extracting'
                          ? `Capturing keyframe ${extractProgress.current} of ${extractProgress.total} on HTML Canvas...`
                          : 'Sending extracted frames to Gemini Vision for object detection...'}
                      </span>
                    </div>
                  ) : (
                    'Select your desired frame count above and click Extract & Analyze Frames to begin.'
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Timeline & Frame-by-Frame Results */}
          {result && (
            <div className="space-y-6">
              {/* Frame Timeline Strip */}
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-slate-900">
                      Analyzed Frame Timeline
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Select a sampled frame to inspect its bounding boxes and timestamped object detections
                    </p>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {result.frameResults.length} frames · {(result.processingTimeMs / 1000).toFixed(2)}s
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                  {result.frameResults.map((frame, idx) => {
                    const thumb = thumbnails[idx];
                    const isSelected = idx === activeFrameIdx;
                    return (
                      <button
                        key={frame.frameIndex}
                        type="button"
                        onClick={() => {
                          setActiveFrameIdx(idx);
                          setHighlightedObjectId(null);
                        }}
                        className={`overflow-hidden rounded-lg border text-left transition-colors ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="relative aspect-video w-full bg-slate-900">
                          {thumb ? (
                            <img
                              src={thumb.dataUrl}
                              alt={`Frame ${idx + 1} at ${frame.timestampFormatted}`}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="px-2.5 py-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-900">
                              Frame {idx + 1}
                            </span>
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-500">
                              <Clock className="h-3 w-3" />
                              {frame.timestampFormatted}
                            </span>
                          </div>
                          <div className="mt-1 font-mono text-[11px] tabular-nums text-blue-700">
                            {frame.error
                              ? 'Frame error'
                              : `${frame.objects.length} ${
                                  frame.objects.length === 1 ? 'object' : 'objects'
                                }`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Active Frame Canvas + Tabbed Results */}
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
                <div className="space-y-4 xl:col-span-6">
                  {activeFrameResult && activeFrameThumbnail && (
                    <>
                      <AnnotatedCanvas
                        imageSrc={activeFrameThumbnail.dataUrl}
                        altText={`Annotated frame ${activeFrameResult.frameIndex + 1} at ${activeFrameResult.timestampFormatted}`}
                        objects={activeFrameResult.objects}
                        showBoxes={showBoxes}
                        onToggleBoxes={() => setShowBoxes((v) => !v)}
                        showConfidence={settings.showEstimatedConfidence}
                        strokeWidth={settings.boxStrokeWidth}
                        highlightedObjectId={highlightedObjectId}
                        downloadFileName={`vision-ai-frame-${activeFrameResult.frameIndex + 1}.png`}
                      />
                      <div className="rounded-xl border border-slate-200 bg-white p-4">
                        <div className="text-xs font-medium text-slate-500">
                          Frame {activeFrameResult.frameIndex + 1} Summary ·{' '}
                          <span className="font-mono tabular-nums">
                            {activeFrameResult.timestampFormatted}
                          </span>
                        </div>
                        <p className="mt-1 text-sm text-slate-700">
                          {activeFrameResult.sceneSummary}
                        </p>
                      </div>
                    </>
                  )}
                </div>

                <div className="space-y-4 xl:col-span-6">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setResultsTab('selected-frame')}
                      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        resultsTab === 'selected-frame'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Frame {activeFrameIdx + 1} Objects (
                      {activeFrameResult?.objects.length ?? 0})
                    </button>
                    <button
                      type="button"
                      onClick={() => setResultsTab('all-instances')}
                      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        resultsTab === 'all-instances'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      All Frame Instances ({result.totalInstancesDetected})
                    </button>
                    <button
                      type="button"
                      onClick={() => setResultsTab('distinct-labels')}
                      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        resultsTab === 'distinct-labels'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Distinct Labels ({result.uniqueObjects.length})
                    </button>
                  </div>

                  {resultsTab === 'selected-frame' && activeFrameResult && (
                    <DetectionResultsPanel
                      objects={activeFrameResult.objects}
                      coordinateFormat={settings.coordinateFormat}
                      highlightedObjectId={highlightedObjectId}
                      onHighlightObject={setHighlightedObjectId}
                      sourceLabel={`Frame ${activeFrameResult.frameIndex + 1} (${activeFrameResult.timestampFormatted})`}
                      emptyMessage="No objects detected in this frame."
                    />
                  )}

                  {resultsTab === 'all-instances' && (
                    <DetectionResultsPanel
                      objects={allFrameInstances}
                      coordinateFormat={settings.coordinateFormat}
                      highlightedObjectId={highlightedObjectId}
                      onHighlightObject={(id) => {
                        setHighlightedObjectId(id);
                        if (id) {
                          const target = allFrameInstances.find((o) => o.id === id);
                          if (target && target.frameIndex !== undefined) {
                            setActiveFrameIdx(target.frameIndex);
                          }
                        }
                      }}
                      showFrameColumn
                      emptyMessage="No object instances detected across sampled frames."
                    />
                  )}

                  {resultsTab === 'distinct-labels' && (
                    <div className="rounded-xl border border-slate-200 bg-white">
                      <div className="border-b border-slate-200 px-5 py-4">
                        <h3 className="text-base font-semibold text-slate-900">
                          Distinct Object Labels Across Sampled Frames
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Grouped by object name · Repeated appearances across separate frames are counted as instances, not continuous object IDs
                        </p>
                      </div>
                      {result.uniqueObjects.length === 0 ? (
                        <div className="px-5 py-10 text-center text-sm text-slate-500">
                          No distinct object labels found.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100">
                          {result.uniqueObjects.map((item) => (
                            <div key={item.label} className="px-5 py-3.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className="inline-block h-2.5 w-2.5 rounded-sm"
                                    style={{ backgroundColor: getCategoryColor(item.category) }}
                                    aria-hidden="true"
                                  />
                                  <span className="text-sm font-semibold text-slate-900">
                                    {item.label}
                                  </span>
                                  <span className="text-xs text-slate-400">·</span>
                                  <span className="text-xs font-medium text-slate-600">
                                    {item.category}
                                  </span>
                                </div>
                                <span className="font-mono text-xs tabular-nums text-blue-700">
                                  Seen in {item.frameIndices.length} of {result.sampledFrameCount}{' '}
                                  frames ({item.appearanceCount} instances)
                                </span>
                              </div>
                              <p className="mt-1 pl-5 text-xs text-slate-600">
                                {item.sampleDescription}
                              </p>
                              <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-5 text-xs text-slate-500">
                                <span>Frames:</span>
                                {item.frameIndices.map((fIdx) => (
                                  <button
                                    key={fIdx}
                                    type="button"
                                    onClick={() => {
                                      setActiveFrameIdx(fIdx);
                                      setResultsTab('selected-frame');
                                    }}
                                    className="font-mono text-xs tabular-nums text-blue-600 underline-offset-2 hover:underline"
                                  >
                                    #{fIdx + 1} (
                                    {result.frameResults[fIdx]?.timestampFormatted ?? ''})
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
