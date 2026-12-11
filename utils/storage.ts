import type { AppSettings, HistoryEntry } from '../types/vision';

const DB_NAME = 'vision_ai_storage';
const DB_VERSION = 1;
const STORE_NAME = 'history';
const SETTINGS_KEY = 'vision_ai_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  showBoundingBoxesByDefault: true,
  showEstimatedConfidence: true,
  boxStrokeWidth: 'medium',
  coordinateFormat: 'normalized',
  defaultVideoFrameCount: 5,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      showBoundingBoxesByDefault:
        typeof parsed.showBoundingBoxesByDefault === 'boolean'
          ? parsed.showBoundingBoxesByDefault
          : DEFAULT_SETTINGS.showBoundingBoxesByDefault,
      showEstimatedConfidence:
        typeof parsed.showEstimatedConfidence === 'boolean'
          ? parsed.showEstimatedConfidence
          : DEFAULT_SETTINGS.showEstimatedConfidence,
      boxStrokeWidth:
        parsed.boxStrokeWidth === 'thin' ||
        parsed.boxStrokeWidth === 'medium' ||
        parsed.boxStrokeWidth === 'thick'
          ? parsed.boxStrokeWidth
          : DEFAULT_SETTINGS.boxStrokeWidth,
      coordinateFormat:
        parsed.coordinateFormat === 'normalized' || parsed.coordinateFormat === 'percentage'
          ? parsed.coordinateFormat
          : DEFAULT_SETTINGS.coordinateFormat,
      defaultVideoFrameCount:
        parsed.defaultVideoFrameCount === 3 ||
        parsed.defaultVideoFrameCount === 5 ||
        parsed.defaultVideoFrameCount === 8 ||
        parsed.defaultVideoFrameCount === 10
          ? parsed.defaultVideoFrameCount
          : DEFAULT_SETTINGS.defaultVideoFrameCount,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors for settings
  }
}

function openHistoryDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open database'));
  });
}

export async function getAllHistory(): Promise<HistoryEntry[]> {
  try {
    const db = await openHistoryDb();
    return await new Promise<HistoryEntry[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = (req.result as HistoryEntry[]) ?? [];
        items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveHistoryEntry(entry: HistoryEntry): Promise<void> {
  const db = await openHistoryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(entry);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteHistoryEntry(id: string): Promise<void> {
  const db = await openHistoryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function clearAllHistory(): Promise<void> {
  const db = await openHistoryDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}
