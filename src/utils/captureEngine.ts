import {
  CameraSettings,
  CropFrame,
  DualMediaAsset,
  RESOLUTION_DIMENSIONS,
  WhiteBalancePreset,
} from '../types/camera';
import { computeCropPixels } from './framing';
import { buildDualFilename } from './mediaStorage';

export function buildCssFilterString(exposureEv: number, whiteBalance: WhiteBalancePreset): string {
  const brightness = Math.pow(2, exposureEv * 0.25);
  const contrast = 1 + Math.max(0, exposureEv) * 0.03;

  let wbFilter = '';
  switch (whiteBalance) {
    case 'DAYLIGHT':
      wbFilter = 'saturate(1.06)';
      break;
    case 'CLOUDY':
      wbFilter = 'sepia(0.12) saturate(1.08)';
      break;
    case 'TUNGSTEN':
      wbFilter = 'hue-rotate(-14deg) saturate(0.95)';
      break;
    case 'FLUORESCENT':
      wbFilter = 'hue-rotate(8deg) saturate(0.96)';
      break;
    case 'AUTO':
    default:
      wbFilter = '';
      break;
  }

  return `brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)}) ${wbFilter}`.trim();
}

export function drawProcessedSourceToCanvas(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  destW: number,
  destH: number,
  options: {
    zoom: number;
    filter: string;
    mirror: boolean;
  }
): void {
  ctx.save();
  ctx.clearRect(0, 0, destW, destH);
  ctx.filter = options.filter || 'none';

  const zoom = Math.max(1, options.zoom);
  const cropW = srcW / zoom;
  const cropH = srcH / zoom;
  const cropX = (srcW - cropW) / 2;
  const cropY = (srcH - cropH) / 2;

  if (options.mirror) {
    ctx.translate(destW, 0);
    ctx.scale(-1, 1);
  }

  ctx.drawImage(source, cropX, cropY, cropW, cropH, 0, 0, destW, destH);
  ctx.restore();
}

function canvasToBlob(canvas: HTMLCanvasElement, mimeType: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode image blob'));
      },
      mimeType,
      quality
    );
  });
}

export async function captureDualPhotos(params: {
  source: CanvasImageSource;
  sourceWidth: number;
  sourceHeight: number;
  landscapeFrame: CropFrame;
  portraitFrame: CropFrame;
  settings: CameraSettings;
  isFrontCamera: boolean;
  timestamp: number;
}): Promise<{ landscape: DualMediaAsset; portrait: DualMediaAsset }> {
  const {
    source,
    sourceWidth,
    sourceHeight,
    landscapeFrame,
    portraitFrame,
    settings,
    isFrontCamera,
    timestamp,
  } = params;

  const targetRes = RESOLUTION_DIMENSIONS[settings.resolution];
  const srcAspect = sourceWidth / sourceHeight;
  let sensorW = targetRes.width;
  let sensorH = Math.round(sensorW / srcAspect);
  if (sensorH % 2 !== 0) sensorH += 1;

  // 1. Render Full Processed Sensor Frame
  const sensorCanvas = document.createElement('canvas');
  sensorCanvas.width = sensorW;
  sensorCanvas.height = sensorH;
  const sensorCtx = sensorCanvas.getContext('2d');
  if (!sensorCtx) throw new Error('Could not acquire 2D context for sensor capture');

  const filter = buildCssFilterString(settings.exposureEv, settings.whiteBalance);
  const mirror = isFrontCamera && settings.mirrorFrontCamera;

  drawProcessedSourceToCanvas(sensorCtx, source, sourceWidth, sourceHeight, sensorW, sensorH, {
    zoom: settings.zoom,
    filter,
    mirror,
  });

  // 2. Crop Landscape Frame Independently
  const landCrop = computeCropPixels(landscapeFrame, sensorW, sensorH);
  const landCanvas = document.createElement('canvas');
  landCanvas.width = landCrop.sw;
  landCanvas.height = landCrop.sh;
  const landCtx = landCanvas.getContext('2d');
  if (!landCtx) throw new Error('Could not acquire 2D context for landscape capture');
  landCtx.drawImage(
    sensorCanvas,
    landCrop.sx,
    landCrop.sy,
    landCrop.sw,
    landCrop.sh,
    0,
    0,
    landCrop.sw,
    landCrop.sh
  );

  // 3. Crop Portrait Frame Independently
  const portCrop = computeCropPixels(portraitFrame, sensorW, sensorH);
  const portCanvas = document.createElement('canvas');
  portCanvas.width = portCrop.sw;
  portCanvas.height = portCrop.sh;
  const portCtx = portCanvas.getContext('2d');
  if (!portCtx) throw new Error('Could not acquire 2D context for portrait capture');
  portCtx.drawImage(
    sensorCanvas,
    portCrop.sx,
    portCrop.sy,
    portCrop.sw,
    portCrop.sh,
    0,
    0,
    portCrop.sw,
    portCrop.sh
  );

  const [landBlob, portBlob] = await Promise.all([
    canvasToBlob(landCanvas, 'image/jpeg', 0.94),
    canvasToBlob(portCanvas, 'image/jpeg', 0.94),
  ]);

  const landFilename = buildDualFilename(timestamp, 'L', 'jpg');
  const portFilename = buildDualFilename(timestamp, 'P', 'jpg');

  return {
    landscape: {
      blob: landBlob,
      url: URL.createObjectURL(landBlob),
      filename: landFilename,
      width: landCrop.sw,
      height: landCrop.sh,
      sizeBytes: landBlob.size,
      mimeType: 'image/jpeg',
    },
    portrait: {
      blob: portBlob,
      url: URL.createObjectURL(portBlob),
      filename: portFilename,
      width: portCrop.sw,
      height: portCrop.sh,
      sizeBytes: portBlob.size,
      mimeType: 'image/jpeg',
    },
  };
}

export function pickSupportedVideoMimeType(): { mimeType: string; ext: string } {
  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

export interface DualVideoRecorderSession {
  pause: () => void;
  resume: () => void;
  stop: () => Promise<{
    landscape: DualMediaAsset;
    portrait: DualMediaAsset;
    durationMs: number;
  }>;
  updateDynamicState: (next: {
    landscapeFrame: CropFrame;
    portraitFrame: CropFrame;
    settings: CameraSettings;
  }) => void;
}

export function startDualVideoRecording(params: {
  getSource: () => { element: CanvasImageSource; width: number; height: number } | null;
  initialLandscapeFrame: CropFrame;
  initialPortraitFrame: CropFrame;
  initialSettings: CameraSettings;
  isFrontCamera: boolean;
  audioStream: MediaStream | null;
}): DualVideoRecorderSession {
  const {
    getSource,
    initialLandscapeFrame,
    initialPortraitFrame,
    initialSettings,
    isFrontCamera,
    audioStream,
  } = params;

  let currentLandFrame = initialLandscapeFrame;
  let currentPortFrame = initialPortraitFrame;
  let currentSettings = initialSettings;

  const firstSrc = getSource();
  const srcW = firstSrc?.width || 1920;
  const srcH = firstSrc?.height || 1080;
  const srcAspect = srcW / srcH;

  const targetWidth = currentSettings.resolution === '720p' ? 1280 : 1920;
  let sensorW = targetWidth;
  let sensorH = Math.round(sensorW / srcAspect);
  if (sensorH % 2 !== 0) sensorH += 1;

  const initialLandCrop = computeCropPixels(currentLandFrame, sensorW, sensorH);
  const initialPortCrop = computeCropPixels(currentPortFrame, sensorW, sensorH);

  const sensorCanvas = document.createElement('canvas');
  sensorCanvas.width = sensorW;
  sensorCanvas.height = sensorH;
  const sensorCtx = sensorCanvas.getContext('2d')!;

  const landCanvas = document.createElement('canvas');
  landCanvas.width = initialLandCrop.sw;
  landCanvas.height = initialLandCrop.sh;
  const landCtx = landCanvas.getContext('2d')!;

  const portCanvas = document.createElement('canvas');
  portCanvas.width = initialPortCrop.sw;
  portCanvas.height = initialPortCrop.sh;
  const portCtx = portCanvas.getContext('2d')!;

  const fps = currentSettings.videoFps;
  const { mimeType, ext } = pickSupportedVideoMimeType();

  const landStream = landCanvas.captureStream(fps);
  const portStream = portCanvas.captureStream(fps);

  if (audioStream) {
    audioStream.getAudioTracks().forEach((track) => {
      landStream.addTrack(track.clone());
      portStream.addTrack(track.clone());
    });
  }

  const landChunks: BlobPart[] = [];
  const portChunks: BlobPart[] = [];

  const bitrate = currentSettings.resolution === '720p' ? 4_000_000 : 8_000_000;
  const landRecorder = new MediaRecorder(landStream, { mimeType, videoBitsPerSecond: bitrate });
  const portRecorder = new MediaRecorder(portStream, {
    mimeType,
    videoBitsPerSecond: Math.round(bitrate * 0.7),
  });

  landRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) landChunks.push(e.data);
  };
  portRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) portChunks.push(e.data);
  };

  let rafId = 0;
  let isPaused = false;
  let stopped = false;
  const startTime = performance.now();
  let pausedAccumMs = 0;
  let pauseStartedAt = 0;

  const renderFrame = () => {
    if (stopped) return;
    if (!isPaused) {
      const src = getSource();
      if (src) {
        const filter = buildCssFilterString(currentSettings.exposureEv, currentSettings.whiteBalance);
        const mirror = isFrontCamera && currentSettings.mirrorFrontCamera;
        drawProcessedSourceToCanvas(sensorCtx, src.element, src.width, src.height, sensorW, sensorH, {
          zoom: currentSettings.zoom,
          filter,
          mirror,
        });

        // Crop landscape region independently
        const lCrop = computeCropPixels(currentLandFrame, sensorW, sensorH);
        landCtx.clearRect(0, 0, landCanvas.width, landCanvas.height);
        landCtx.drawImage(
          sensorCanvas,
          lCrop.sx,
          lCrop.sy,
          lCrop.sw,
          lCrop.sh,
          0,
          0,
          landCanvas.width,
          landCanvas.height
        );

        // Crop portrait region independently
        const pCrop = computeCropPixels(currentPortFrame, sensorW, sensorH);
        portCtx.clearRect(0, 0, portCanvas.width, portCanvas.height);
        portCtx.drawImage(
          sensorCanvas,
          pCrop.sx,
          pCrop.sy,
          pCrop.sw,
          pCrop.sh,
          0,
          0,
          portCanvas.width,
          portCanvas.height
        );
      }
    }
    rafId = requestAnimationFrame(renderFrame);
  };

  renderFrame();
  landRecorder.start(250);
  portRecorder.start(250);

  return {
    updateDynamicState(next) {
      currentLandFrame = next.landscapeFrame;
      currentPortFrame = next.portraitFrame;
      currentSettings = next.settings;
    },
    pause() {
      if (isPaused || stopped) return;
      isPaused = true;
      pauseStartedAt = performance.now();
      if (landRecorder.state === 'recording') landRecorder.pause();
      if (portRecorder.state === 'recording') portRecorder.pause();
    },
    resume() {
      if (!isPaused || stopped) return;
      isPaused = false;
      pausedAccumMs += performance.now() - pauseStartedAt;
      if (landRecorder.state === 'paused') landRecorder.resume();
      if (portRecorder.state === 'paused') portRecorder.resume();
    },
    stop() {
      return new Promise((resolve) => {
        stopped = true;
        cancelAnimationFrame(rafId);

        const activePauseExtra = isPaused ? performance.now() - pauseStartedAt : 0;
        const durationMs = Math.max(500, performance.now() - startTime - pausedAccumMs - activePauseExtra);

        let landDone = false;
        let portDone = false;

        const maybeFinish = () => {
          if (!landDone || !portDone) return;
          landStream.getTracks().forEach((t) => t.stop());
          portStream.getTracks().forEach((t) => t.stop());

          const ts = Date.now();
          const landBlob = new Blob(landChunks, { type: mimeType });
          const portBlob = new Blob(portChunks, { type: mimeType });

          resolve({
            durationMs,
            landscape: {
              blob: landBlob,
              url: URL.createObjectURL(landBlob),
              filename: buildDualFilename(ts, 'L', ext),
              width: landCanvas.width,
              height: landCanvas.height,
              sizeBytes: landBlob.size,
              mimeType,
            },
            portrait: {
              blob: portBlob,
              url: URL.createObjectURL(portBlob),
              filename: buildDualFilename(ts, 'P', ext),
              width: portCanvas.width,
              height: portCanvas.height,
              sizeBytes: portBlob.size,
              mimeType,
            },
          });
        };

        landRecorder.onstop = () => {
          landDone = true;
          maybeFinish();
        };
        portRecorder.onstop = () => {
          portDone = true;
          maybeFinish();
        };

        if (landRecorder.state !== 'inactive') landRecorder.stop();
        else {
          landDone = true;
          maybeFinish();
        }
        if (portRecorder.state !== 'inactive') portRecorder.stop();
        else {
          portDone = true;
          maybeFinish();
        }
      });
    },
  };
}
