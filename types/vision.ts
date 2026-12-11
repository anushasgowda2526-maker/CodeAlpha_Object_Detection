export type NavSection =
  | 'dashboard'
  | 'image-detection'
  | 'video-analysis'
  | 'history'
  | 'reports'
  | 'settings';

export type BoundingBox = {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
};

export interface DetectedObject {
  id: string;
  name: string;
  category: string;
  description: string;
  boundingBox: BoundingBox | null;
  hasValidBox: boolean;
  estimatedConfidence: number | null;
  frameIndex?: number;
  timestampSeconds?: number;
  timestampFormatted?: string;
}

export interface ImageAnalysisResult {
  model: string;
  analyzedAt: string;
  processingTimeMs: number;
  sceneSummary: string;
  objects: DetectedObject[];
}

export interface VideoFrameInput {
  frameIndex: number;
  timestampSeconds: number;
  timestampFormatted: string;
  imageBase64: string;
  mimeType: string;
}

export interface VideoFrameAnalysis {
  frameIndex: number;
  timestampSeconds: number;
  timestampFormatted: string;
  sceneSummary: string;
  objects: DetectedObject[];
  error?: string;
}

export interface UniqueObjectSummary {
  label: string;
  category: string;
  appearanceCount: number;
  frameIndices: number[];
  sampleDescription: string;
}

export interface VideoAnalysisResult {
  model: string;
  analyzedAt: string;
  processingTimeMs: number;
  durationSeconds: number;
  sampledFrameCount: number;
  totalInstancesDetected: number;
  uniqueObjects: UniqueObjectSummary[];
  frameResults: VideoFrameAnalysis[];
}

export interface HistoryEntry {
  id: string;
  analysisType: 'image' | 'video';
  fileName: string;
  fileSizeBytes: number;
  mimeType: string;
  createdAt: string;
  totalDetections: number;
  uniqueCategories: string[];
  /** Compressed preview image (for image analysis) */
  previewDataUrl?: string;
  /** Extracted video frame thumbnails matched by frameIndex */
  frameThumbnails?: Array<{
    frameIndex: number;
    timestampSeconds: number;
    timestampFormatted: string;
    dataUrl: string;
  }>;
  imageResult?: ImageAnalysisResult;
  videoResult?: VideoAnalysisResult;
}

export interface AppSettings {
  showBoundingBoxesByDefault: boolean;
  showEstimatedConfidence: boolean;
  boxStrokeWidth: 'thin' | 'medium' | 'thick';
  coordinateFormat: 'normalized' | 'percentage';
  defaultVideoFrameCount: 3 | 5 | 8 | 10;
}

export interface HealthStatus {
  status: 'ok';
  apiKeyConfigured: boolean;
  model: string;
}
