import { DualCapturePair, DualMediaAsset, StoredCaptureRecord } from '../types/camera';

const DB_NAME = 'dualframe_camera_db';
const DB_VERSION = 1;
const STORE_NAME = 'dual_captures';

export function formatDualTimestamp(timestamp: number): string {
  const d = new Date(timestamp);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(
    d.getMinutes()
  )}${pad(d.getSeconds())}`;
}

export function buildDualFilename(
  timestamp: number,
  orientation: 'L' | 'P',
  extension: string
): string {
  return `DualFrame_${formatDualTimestamp(timestamp)}_${orientation}.${extension}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('timestamp', 'timestamp', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function hydrateAsset(
  raw?: {
    blob: Blob;
    filename: string;
    width: number;
    height: number;
    sizeBytes: number;
    mimeType: string;
  }
): DualMediaAsset | undefined {
  if (!raw) return undefined;
  return {
    ...raw,
    url: URL.createObjectURL(raw.blob),
  };
}

export async function loadAllCapturePairs(): Promise<DualCapturePair[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => {
      const records = (req.result as StoredCaptureRecord[]).sort((a, b) => b.timestamp - a.timestamp);
      const pairs: DualCapturePair[] = records.map((rec) => ({
        id: rec.id,
        timestamp: rec.timestamp,
        type: rec.type,
        aspectRatio: rec.aspectRatio,
        landscapeAspectRatio: rec.landscapeAspectRatio,
        durationMs: rec.durationMs,
        savedSelection: rec.savedSelection,
        normalizedFrame: rec.normalizedFrame,
        normalizedLandscapeFrame: rec.normalizedLandscapeFrame,
        landscape: hydrateAsset(rec.landscape),
        portrait: hydrateAsset(rec.portrait),
      }));
      resolve(pairs);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function saveCapturePairToDb(pair: DualCapturePair): Promise<void> {
  const db = await openDatabase();
  const record: StoredCaptureRecord = {
    id: pair.id,
    timestamp: pair.timestamp,
    type: pair.type,
    aspectRatio: pair.aspectRatio,
    landscapeAspectRatio: pair.landscapeAspectRatio,
    durationMs: pair.durationMs,
    savedSelection: pair.savedSelection,
    normalizedFrame: pair.normalizedFrame,
    normalizedLandscapeFrame: pair.normalizedLandscapeFrame,
    landscape: pair.landscape
      ? {
          blob: pair.landscape.blob,
          filename: pair.landscape.filename,
          width: pair.landscape.width,
          height: pair.landscape.height,
          sizeBytes: pair.landscape.sizeBytes,
          mimeType: pair.landscape.mimeType,
        }
      : undefined,
    portrait: pair.portrait
      ? {
          blob: pair.portrait.blob,
          filename: pair.portrait.filename,
          width: pair.portrait.width,
          height: pair.portrait.height,
          sizeBytes: pair.portrait.sizeBytes,
          mimeType: pair.portrait.mimeType,
        }
      : undefined,
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(record);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function deleteCapturePairFromDb(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export async function clearAllCapturePairsFromDb(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  });
}

export function triggerDownload(asset: DualMediaAsset): void {
  const link = document.createElement('a');
  link.href = asset.url;
  link.download = asset.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function shareMediaAssets(assets: DualMediaAsset[], title: string): Promise<boolean> {
  if (!navigator.share) return false;
  try {
    const files = assets.map((a) => new File([a.blob], a.filename, { type: a.mimeType }));
    if (navigator.canShare && navigator.canShare({ files })) {
      await navigator.share({
        title,
        text: 'Captured with DualFrame Camera',
        files,
      });
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

// Synthesized tactile camera shutter / timer beep using Web Audio API
let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  try {
    if (!sharedAudioCtx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function playShutterSound(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  // Crisp mechanical double-click transient
  const bufferSize = ctx.sampleRate * 0.045;
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    const env = Math.exp(-i / (ctx.sampleRate * 0.008));
    data[i] = (Math.random() * 2 - 1) * env * 0.35;
  }

  const noise = ctx.createBufferSource();
  noise.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(1900, now);
  filter.Q.setValueAtTime(1.2, now);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.45, now);
  gain.gain.exponentialRampToValueAtTime(0.01, now + 0.045);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  noise.start(now);
}

export function playTimerBeep(finalTick = false): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(finalTick ? 1320 : 880, now);
  gain.gain.setValueAtTime(0.14, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + (finalTick ? 0.14 : 0.08));
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + (finalTick ? 0.15 : 0.09));
}
