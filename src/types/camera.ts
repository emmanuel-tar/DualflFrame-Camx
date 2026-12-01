export type PortraitAspectRatioPreset = '9:16' | '4:5' | '3:4' | '1:1' | 'FREE';
export type LandscapeAspectRatioPreset = '16:9' | '3:2' | '4:3' | '21:9' | 'FULL' | 'FREE';
export type AspectRatioPreset = PortraitAspectRatioPreset | LandscapeAspectRatioPreset;

export type FrameTarget = 'PORTRAIT' | 'LANDSCAPE';

export type CaptureType = 'PHOTO' | 'VIDEO';

export type ResolutionPreset = '4K' | '1080p' | '720p';

export type FlashMode = 'OFF' | 'AUTO' | 'ON';

export type GridMode = 'NONE' | 'THIRDS' | 'GOLDEN' | 'CROSSHAIR';

export type WhiteBalancePreset = 'AUTO' | 'DAYLIGHT' | 'CLOUDY' | 'TUNGSTEN' | 'FLUORESCENT';

export type SaveBehavior = 'ASK' | 'BOTH' | 'LANDSCAPE_ONLY' | 'PORTRAIT_ONLY';

export type FeedSource = 'CAMERA' | 'STUDIO' | 'CUSTOM';

export type StudioSceneId = 'atrium' | 'street' | 'atelier';

export interface CropFrame {
  left: number;   // 0.0 - 1.0 normalized to sensor width
  top: number;    // 0.0 - 1.0 normalized to sensor height
  width: number;  // 0.0 - 1.0
  height: number; // 0.0 - 1.0
  aspectRatio: AspectRatioPreset;
  isAspectLocked: boolean;
  isPositionLocked: boolean;
}

export type PortraitFrame = CropFrame;

export interface FocusPoint {
  x: number; // 0.0 - 1.0
  y: number; // 0.0 - 1.0
  locked: boolean;
  timestamp: number;
}

export interface CameraSettings {
  resolution: ResolutionPreset;
  videoFps: 30 | 60;
  flashMode: FlashMode;
  gridMode: GridMode;
  showGridInPortrait: boolean;
  showHorizonLevel: boolean;
  timerSeconds: 0 | 3 | 5 | 10;
  zoom: number; // 1.0 - 4.0
  exposureEv: number; // -2.0 - +2.0
  whiteBalance: WhiteBalancePreset;
  saveBehavior: SaveBehavior;
  defaultAspectRatio: PortraitAspectRatioPreset;
  defaultLandscapeAspectRatio: LandscapeAspectRatioPreset;
  maskOpacity: number; // 0.2 - 0.85
  snapToGuides: boolean;
  lockFrameWhileRecording: boolean;
  shutterSound: boolean;
  mirrorFrontCamera: boolean;
  showPortraitMonitor: boolean;
  facingMode: 'environment' | 'user';
}

export interface DualMediaAsset {
  blob: Blob;
  url: string;
  filename: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: string;
}

export interface DualCapturePair {
  id: string;
  timestamp: number;
  type: CaptureType;
  aspectRatio: AspectRatioPreset;
  landscapeAspectRatio?: AspectRatioPreset;
  durationMs?: number;
  landscape?: DualMediaAsset;
  portrait?: DualMediaAsset;
  savedSelection: 'BOTH' | 'LANDSCAPE' | 'PORTRAIT';
  normalizedFrame: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  normalizedLandscapeFrame?: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
}

export interface PendingCaptureReview {
  id: string;
  timestamp: number;
  type: CaptureType;
  aspectRatio: AspectRatioPreset;
  landscapeAspectRatio: AspectRatioPreset;
  durationMs?: number;
  landscape: DualMediaAsset;
  portrait: DualMediaAsset;
  normalizedFrame: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  normalizedLandscapeFrame: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
}

export interface StoredCaptureRecord {
  id: string;
  timestamp: number;
  type: CaptureType;
  aspectRatio: AspectRatioPreset;
  landscapeAspectRatio?: AspectRatioPreset;
  durationMs?: number;
  savedSelection: 'BOTH' | 'LANDSCAPE' | 'PORTRAIT';
  normalizedFrame: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  normalizedLandscapeFrame?: {
    left: number;
    top: number;
    width: number;
    height: number;
  };
  landscape?: {
    blob: Blob;
    filename: string;
    width: number;
    height: number;
    sizeBytes: number;
    mimeType: string;
  };
  portrait?: {
    blob: Blob;
    filename: string;
    width: number;
    height: number;
    sizeBytes: number;
    mimeType: string;
  };
}

export const RESOLUTION_DIMENSIONS: Record<ResolutionPreset, { width: number; height: number; label: string }> = {
  '4K': { width: 3840, height: 2160, label: '4K UHD' },
  '1080p': { width: 1920, height: 1080, label: '1080p FHD' },
  '720p': { width: 1280, height: 720, label: '720p HD' },
};

export const ASPECT_RATIO_NUMERIC: Record<
  Exclude<AspectRatioPreset, 'FREE' | 'FULL'>,
  number
> = {
  '9:16': 9 / 16,
  '4:5': 4 / 5,
  '3:4': 3 / 4,
  '1:1': 1,
  '16:9': 16 / 9,
  '3:2': 3 / 2,
  '4:3': 4 / 3,
  '21:9': 21 / 9,
};

export const DEFAULT_CAMERA_SETTINGS: CameraSettings = {
  resolution: '1080p',
  videoFps: 30,
  flashMode: 'AUTO',
  gridMode: 'THIRDS',
  showGridInPortrait: true,
  showHorizonLevel: true,
  timerSeconds: 0,
  zoom: 1.0,
  exposureEv: 0,
  whiteBalance: 'AUTO',
  saveBehavior: 'ASK',
  defaultAspectRatio: '9:16',
  defaultLandscapeAspectRatio: '16:9',
  maskOpacity: 0.56,
  snapToGuides: true,
  lockFrameWhileRecording: false,
  shutterSound: true,
  mirrorFrontCamera: true,
  showPortraitMonitor: true,
  facingMode: 'environment',
};
