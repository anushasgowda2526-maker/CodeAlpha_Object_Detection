import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ACTIVE_MODEL = 'gemini-4-hydrogen';
const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_VIDEO_FRAME_BYTES = 8 * 1024 * 1024; // 8 MB per sampled frame
const MAX_VIDEO_FRAMES = 12;

const ALLOWED_CATEGORIES = [
  'Person',
  'Vehicle',
  'Electronics',
  'Furniture',
  'Animal',
  'Food & Beverage',
  'Signage & Text',
  'Apparel',
  'Architecture',
  'Plant & Nature',
  'Tool & Equipment',
  'Other',
];

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw Object.assign(
      new Error(
        'Gemini API key is not configured on the server. Please configure GEMINI_API_KEY in Settings > Secrets.'
      ),
      { statusCode: 503 }
    );
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function stripDataUrlPrefix(base64Input: string): string {
  const trimmed = base64Input.trim();
  const commaIdx = trimmed.indexOf(',');
  if (trimmed.startsWith('data:') && commaIdx !== -1) {
    return trimmed.slice(commaIdx + 1);
  }
  return trimmed;
}

function validateBase64Image(
  rawBase64: unknown,
  mimeType: unknown,
  maxBytes: number
): { cleanBase64: string; mimeType: string } {
  if (typeof mimeType !== 'string' || !ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    throw Object.assign(
      new Error('Unsupported image format. Please provide a JPG, JPEG, PNG, or WEBP image.'),
      { statusCode: 400 }
    );
  }
  if (typeof rawBase64 !== 'string' || !rawBase64.trim()) {
    throw Object.assign(new Error('Image payload is empty or missing.'), { statusCode: 400 });
  }
  const cleanBase64 = stripDataUrlPrefix(rawBase64);
  if (!/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
    throw Object.assign(new Error('Image payload is not valid base64 data.'), { statusCode: 400 });
  }
  const approxBytes = Math.floor((cleanBase64.length * 3) / 4);
  if (approxBytes > maxBytes) {
    throw Object.assign(
      new Error(`Image exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB).`),
      { statusCode: 413 }
    );
  }
  return { cleanBase64, mimeType };
}

interface RawGeminiObject {
  name?: unknown;
  category?: unknown;
  description?: unknown;
  box_2d?: unknown;
  estimatedConfidence?: unknown;
}

interface ValidatedBox {
  ymin: number;
  xmin: number;
  ymax: number;
  xmax: number;
}

function validateBoundingBox(rawBox: unknown): ValidatedBox | null {
  if (!Array.isArray(rawBox) || rawBox.length !== 4) {
    return null;
  }
  const nums = rawBox.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) {
    return null;
  }
  const [rawYmin, rawXmin, rawYmax, rawXmax] = nums;
  const ymin = Math.max(0, Math.min(1000, Math.round(rawYmin)));
  const xmin = Math.max(0, Math.min(1000, Math.round(rawXmin)));
  const ymax = Math.max(0, Math.min(1000, Math.round(rawYmax)));
  const xmax = Math.max(0, Math.min(1000, Math.round(rawXmax)));

  if (ymax - ymin < 5 || xmax - xmin < 5) {
    return null;
  }
  if (ymin >= ymax || xmin >= xmax) {
    return null;
  }
  return { ymin, xmin, ymax, xmax };
}

function normalizeCategory(rawCategory: unknown): string {
  if (typeof rawCategory !== 'string' || !rawCategory.trim()) {
    return 'Other';
  }
  const cleaned = rawCategory.trim();
  const exact = ALLOWED_CATEGORIES.find((c) => c.toLowerCase() === cleaned.toLowerCase());
  return exact ?? cleaned;
}

function normalizeObjects(
  rawObjects: unknown,
  frameMeta?: { frameIndex: number; timestampSeconds: number; timestampFormatted: string }
) {
  if (!Array.isArray(rawObjects)) {
    return [];
  }
  return rawObjects
    .filter((item): item is RawGeminiObject => typeof item === 'object' && item !== null)
    .map((item, idx) => {
      const name =
        typeof item.name === 'string' && item.name.trim()
          ? item.name.trim()
          : `Detected Object ${idx + 1}`;
      const category = normalizeCategory(item.category);
      const description =
        typeof item.description === 'string' && item.description.trim()
          ? item.description.trim()
          : 'Object identified in visual scene.';
      const boundingBox = validateBoundingBox(item.box_2d);
      const rawConf = Number(item.estimatedConfidence);
      const estimatedConfidence =
        Number.isFinite(rawConf) && rawConf >= 1 && rawConf <= 100
          ? Math.round(rawConf)
          : null;

      return {
        id: frameMeta
          ? `f${frameMeta.frameIndex}-obj-${idx + 1}-${Math.random().toString(36).slice(2, 7)}`
          : `img-obj-${idx + 1}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        category,
        description,
        boundingBox,
        hasValidBox: boundingBox !== null,
        estimatedConfidence,
        ...(frameMeta
          ? {
              frameIndex: frameMeta.frameIndex,
              timestampSeconds: frameMeta.timestampSeconds,
              timestampFormatted: frameMeta.timestampFormatted,
            }
          : {}),
      };
    });
}

const DETECTION_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    sceneSummary: {
      type: Type.STRING,
      description: 'A concise 1-2 sentence technical overview of the visual scene.',
    },
    objects: {
      type: Type.ARRAY,
      description: 'List of distinct visible objects detected in the image.',
      items: {
        type: Type.OBJECT,
        properties: {
          name: {
            type: Type.STRING,
            description: 'Specific, clear name of the detected object (e.g. "Sedan Car", "Laptop").',
          },
          category: {
            type: Type.STRING,
            description: `One of: ${ALLOWED_CATEGORIES.join(', ')}.`,
          },
          description: {
            type: Type.STRING,
            description: 'Brief visual description of the object appearance, state, or context.',
          },
          box_2d: {
            type: Type.ARRAY,
            description:
              'Normalized 2D bounding box [ymin, xmin, ymax, xmax] with integers from 0 to 1000. Omit or leave empty if location cannot be bounded clearly.',
            items: { type: Type.INTEGER },
          },
          estimatedConfidence: {
            type: Type.INTEGER,
            description:
              'Optional AI-estimated visual certainty from 1 to 100 based on clarity and occlusion. Use null or omit if uncertain.',
          },
        },
        required: ['name', 'category', 'description'],
      },
    },
  },
  required: ['sceneSummary', 'objects'],
};

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status =
        typeof err === 'object' && err !== null && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      const isTransient = status === 429 || status === 503 || status === 500;
      if (!isTransient || attempt === maxRetries) {
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

function mapGeminiError(err: unknown): { statusCode: number; message: string } {
  const customStatus =
    typeof err === 'object' && err !== null && 'statusCode' in err
      ? Number((err as { statusCode?: unknown }).statusCode)
      : 0;
  if (customStatus >= 400 && customStatus < 600 && err instanceof Error) {
    return { statusCode: customStatus, message: err.message };
  }

  let rawMsg = err instanceof Error ? err.message : String(err);
  let status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : 0;

  if (rawMsg.trim().startsWith('{')) {
    try {
      const parsedErr = JSON.parse(rawMsg) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsedErr?.error?.message) {
        rawMsg = parsedErr.error.message;
      }
      if (!status && parsedErr?.error?.code) {
        status = Number(parsedErr.error.code);
      }
    } catch {
      // Keep original string if not valid JSON
    }
  }

  if (
    status === 403 ||
    rawMsg.includes('PERMISSION_DENIED') ||
    rawMsg.includes('API_KEY_INVALID')
  ) {
    return {
      statusCode: 401,
      message:
        'Gemini API rejected the request credentials. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMsg.includes('RESOURCE_EXHAUSTED')) {
    return {
      statusCode: 429,
      message:
        'Gemini API rate limit or quota exceeded. Please wait a moment and try again, or check billing in Settings > Secrets.',
    };
  }
  if (status === 503 || rawMsg.includes('UNAVAILABLE')) {
    return {
      statusCode: 503,
      message:
        'Gemini Vision service is temporarily busy due to high demand. Please retry in a few seconds.',
    };
  }
  if (status === 404 || rawMsg.includes('NOT_FOUND')) {
    return {
      statusCode: 502,
      message: `Configured model (${ACTIVE_MODEL}) was unavailable on the upstream Gemini API.`,
    };
  }
  return {
    statusCode: 502,
    message: rawMsg || 'Visual analysis failed due to an upstream Gemini API error.',
  };
}

async function analyzeSingleVisual(
  ai: GoogleGenAI,
  cleanBase64: string,
  mimeType: string,
  contextNote: string
): Promise<{ sceneSummary: string; rawObjects: unknown }> {
  const prompt = [
    'Perform precise computer vision object detection on this visual input.',
    contextNote,
    'Identify all clearly visible, meaningful objects (aim for up to 20 most prominent/relevant objects; avoid duplicate boxes for the exact same object instance unless distinct instances exist).',
    'For each object, return:',
    '- name: clear, specific object label',
    `- category: best matching category from [${ALLOWED_CATEGORIES.join(', ')}]`,
    '- description: concise objective description of visual features and position',
    '- box_2d: [ymin, xmin, ymax, xmax] integers scaled 0 to 1000 where (0,0) is top-left and (1000,1000) is bottom-right. Provide accurate tight bounds around visible object extents.',
    '- estimatedConfidence: integer 1-100 reflecting visual clarity (lower if heavily occluded or blurry).',
  ].join('\n');

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: ACTIVE_MODEL,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: cleanBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        systemInstruction:
          'You are an accurate computer vision detection engine. Return strictly valid JSON matching the requested schema. Never invent objects that are not visible in the image.',
        responseMimeType: 'application/json',
        responseSchema: DETECTION_RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty detection response.');
  }

  let parsed: { sceneSummary?: unknown; objects?: unknown };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Gemini returned malformed JSON that could not be parsed.');
  }

  return {
    sceneSummary:
      typeof parsed.sceneSummary === 'string' && parsed.sceneSummary.trim()
        ? parsed.sceneSummary.trim()
        : 'Visual scene analyzed.',
    rawObjects: parsed.objects ?? [],
  };
}

const VIDEO_BATCH_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    frames: {
      type: Type.ARRAY,
      description: 'Detection results corresponding to each provided video frame.',
      items: {
        type: Type.OBJECT,
        properties: {
          frameIndex: {
            type: Type.INTEGER,
            description: 'The exact 0-based frameIndex label provided before each image.',
          },
          sceneSummary: {
            type: Type.STRING,
            description: 'Concise 1-sentence description of what appears in this frame.',
          },
          objects: DETECTION_RESPONSE_SCHEMA.properties.objects,
        },
        required: ['frameIndex', 'sceneSummary', 'objects'],
      },
    },
  },
  required: ['frames'],
};

async function analyzeVideoFrameBatch(
  ai: GoogleGenAI,
  fileName: string,
  batch: Array<{
    frameIndex: number;
    timestampSeconds: number;
    timestampFormatted: string;
    cleanBase64: string;
    mimeType: string;
  }>
) {
  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [
    {
      text: [
        `Perform computer vision object detection independently on each of the following ${batch.length} sampled frames from video "${fileName}".`,
        'Return one entry in "frames" for every provided frameIndex.',
        'For each visible object in a frame (up to 15 prominent objects per frame), provide:',
        '- name: clear specific object label',
        `- category: one of [${ALLOWED_CATEGORIES.join(', ')}]`,
        '- description: concise visual description in this frame',
        '- box_2d: [ymin, xmin, ymax, xmax] integers scaled 0 to 1000',
        '- estimatedConfidence: integer 1-100 reflecting visual clarity.',
      ].join('\n'),
    },
  ];

  for (const frame of batch) {
    parts.push({
      text: `Frame frameIndex=${frame.frameIndex} at timestamp ${frame.timestampFormatted}:`,
    });
    parts.push({
      inlineData: {
        mimeType: frame.mimeType,
        data: frame.cleanBase64,
      },
    });
  }

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: ACTIVE_MODEL,
      contents: { parts },
      config: {
        systemInstruction:
          'You are an accurate computer vision detection engine analyzing sampled video frames. Return strictly valid JSON matching the requested schema. Never invent objects not visible in the corresponding frame.',
        responseMimeType: 'application/json',
        responseSchema: VIDEO_BATCH_RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    })
  );

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty response for video frames.');
  }

  let parsed: {
    frames?: Array<{
      frameIndex?: unknown;
      sceneSummary?: unknown;
      objects?: unknown;
    }>;
  };
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Gemini returned malformed JSON for video frame analysis.');
  }

  const returnedFrames = Array.isArray(parsed.frames) ? parsed.frames : [];

  return batch.map((frame, batchPos) => {
    const matched =
      returnedFrames.find((rf) => Number(rf.frameIndex) === frame.frameIndex) ??
      returnedFrames[batchPos];
    return {
      frameIndex: frame.frameIndex,
      timestampSeconds: frame.timestampSeconds,
      timestampFormatted: frame.timestampFormatted,
      sceneSummary:
        matched && typeof matched.sceneSummary === 'string' && matched.sceneSummary.trim()
          ? matched.sceneSummary.trim()
          : 'Sampled video frame analyzed.',
      objects: normalizeObjects(matched?.objects ?? [], {
        frameIndex: frame.frameIndex,
        timestampSeconds: frame.timestampSeconds,
        timestampFormatted: frame.timestampFormatted,
      }),
    };
  });
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '40mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      apiKeyConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
      model: ACTIVE_MODEL,
    });
  });

  app.post('/api/analyze-image', async (req: Request, res: Response) => {
    const startTime = Date.now();
    try {
      const { imageBase64, mimeType, fileName } = req.body ?? {};
      const validated = validateBase64Image(imageBase64, mimeType, MAX_IMAGE_BYTES);
      const ai = createGeminiClient();

      const contextNote =
        typeof fileName === 'string' && fileName.trim()
          ? `Input image file name: ${fileName.trim()}`
          : 'Input is a static image.';

      const { sceneSummary, rawObjects } = await analyzeSingleVisual(
        ai,
        validated.cleanBase64,
        validated.mimeType,
        contextNote
      );

      const objects = normalizeObjects(rawObjects);

      res.json({
        model: ACTIVE_MODEL,
        analyzedAt: new Date().toISOString(),
        processingTimeMs: Date.now() - startTime,
        sceneSummary,
        objects,
      });
    } catch (err: unknown) {
      const mapped = mapGeminiError(err);
      res.status(mapped.statusCode).json({ error: mapped.message });
    }
  });

  app.post('/api/analyze-video-frames', async (req: Request, res: Response) => {
    const startTime = Date.now();
    try {
      const { fileName, durationSeconds, frames } = req.body ?? {};
      if (!Array.isArray(frames) || frames.length === 0) {
        res.status(400).json({ error: 'At least one extracted video frame is required.' });
        return;
      }
      if (frames.length > MAX_VIDEO_FRAMES) {
        res.status(400).json({
          error: `Maximum ${MAX_VIDEO_FRAMES} sampled frames can be analyzed per video request.`,
        });
        return;
      }

      const validatedFrames = frames.map((frame, index) => {
        const validatedImg = validateBase64Image(
          frame?.imageBase64,
          frame?.mimeType,
          MAX_VIDEO_FRAME_BYTES
        );
        const frameIndex = Number.isFinite(Number(frame?.frameIndex))
          ? Number(frame.frameIndex)
          : index;
        const timestampSeconds = Number.isFinite(Number(frame?.timestampSeconds))
          ? Number(frame.timestampSeconds)
          : 0;
        const timestampFormatted =
          typeof frame?.timestampFormatted === 'string' && frame.timestampFormatted.trim()
            ? frame.timestampFormatted.trim()
            : `${timestampSeconds.toFixed(1)}s`;
        return {
          frameIndex,
          timestampSeconds,
          timestampFormatted,
          ...validatedImg,
        };
      });

      const ai = createGeminiClient();
      const safeFileName =
        typeof fileName === 'string' && fileName.trim() ? fileName.trim() : 'uploaded_video';

      const frameResults: Array<{
        frameIndex: number;
        timestampSeconds: number;
        timestampFormatted: string;
        sceneSummary: string;
        objects: ReturnType<typeof normalizeObjects>;
        error?: string;
      }> = [];

      // Process up to 5 frames per Gemini request sequentially to minimize RPM bursts
      for (let i = 0; i < validatedFrames.length; i += 5) {
        const batch = validatedFrames.slice(i, i + 5);
        const batchOutcomes = await analyzeVideoFrameBatch(ai, safeFileName, batch);
        frameResults.push(...batchOutcomes);
      }

      frameResults.sort((a, b) => a.frameIndex - b.frameIndex);

      const totalInstancesDetected = frameResults.reduce(
        (sum, frame) => sum + frame.objects.length,
        0
      );

      // Group distinct object labels observed across sampled frames
      const labelMap = new Map<
        string,
        {
          label: string;
          category: string;
          appearanceCount: number;
          frameIndices: Set<number>;
          sampleDescription: string;
        }
      >();

      for (const frame of frameResults) {
        for (const obj of frame.objects) {
          const key = obj.name.trim().toLowerCase();
          const existing = labelMap.get(key);
          if (existing) {
            existing.appearanceCount += 1;
            existing.frameIndices.add(frame.frameIndex);
          } else {
            labelMap.set(key, {
              label: obj.name,
              category: obj.category,
              appearanceCount: 1,
              frameIndices: new Set([frame.frameIndex]),
              sampleDescription: obj.description,
            });
          }
        }
      }

      const uniqueObjects = Array.from(labelMap.values())
        .map((entry) => ({
          label: entry.label,
          category: entry.category,
          appearanceCount: entry.appearanceCount,
          frameIndices: Array.from(entry.frameIndices).sort((a, b) => a - b),
          sampleDescription: entry.sampleDescription,
        }))
        .sort((a, b) => b.appearanceCount - a.appearanceCount);

      res.json({
        model: ACTIVE_MODEL,
        analyzedAt: new Date().toISOString(),
        processingTimeMs: Date.now() - startTime,
        durationSeconds: Number.isFinite(Number(durationSeconds)) ? Number(durationSeconds) : 0,
        sampledFrameCount: frameResults.length,
        totalInstancesDetected,
        uniqueObjects,
        frameResults,
      });
    } catch (err: unknown) {
      const mapped = mapGeminiError(err);
      res.status(mapped.statusCode).json({ error: mapped.message });
    }
  });

  // Error handler for JSON body parser errors (413 / 400)
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (
      typeof err === 'object' &&
      err !== null &&
      'type' in err &&
      (err as { type?: string }).type === 'entity.too.large'
    ) {
      res.status(413).json({
        error: 'Request payload too large. Try a smaller image or fewer sampled video frames.',
      });
      return;
    }
    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    next(err);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Vision AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Vision AI server:', err);
  process.exit(1);
});
