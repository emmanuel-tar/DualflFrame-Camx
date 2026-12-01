import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
  Camera,
  Crosshair,
  Eye,
  EyeOff,
  Lock,
  RefreshCw,
  Unlock,
} from 'lucide-react';
import {
  CameraSettings,
  CropFrame,
  FeedSource,
  FocusPoint,
  FrameTarget,
  StudioSceneId,
} from '../types/camera';
import {
  ResizeHandle,
  SnapGuides,
  moveCropFrame,
  resizeCropFrame,
  scaleCropFrameAroundCenter,
} from '../utils/framing';
import { buildCssFilterString } from '../utils/captureEngine';
import { formatDuration } from '../utils/mediaStorage';

const STUDIO_SCENE_ASSETS: Record<StudioSceneId, { src: string; label: string }> = {
  atrium: {
    src: '/src/assets/images/scene_architectural_atrium_1796161272924.jpg',
    label: 'Architectural Atrium · 28mm',
  },
  street: {
    src: '/src/assets/images/scene_street_golden_hour_1796161273286.jpg',
    label: 'Golden Hour Boulevard · 35mm',
  },
  atelier: {
    src: '/src/assets/images/scene_interior_atelier_1796161274351.jpg',
    label: 'Daylight Design Atelier · 24mm',
  },
};

export interface LiveSourceHandle {
  getSource: () => { element: CanvasImageSource; width: number; height: number } | null;
}

interface ViewfinderStageProps {
  feedSource: FeedSource;
  studioScene: StudioSceneId;
  customMedia: { url: string; kind: 'image' | 'video' } | null;
  cameraStream: MediaStream | null;
  cameraError: string | null;
  isRequestingCamera: boolean;
  onRetryCamera: () => void;
  onSwitchToStudio: () => void;
  settings: CameraSettings;
  landscapeFrame: CropFrame;
  portraitFrame: CropFrame;
  activeTarget: FrameTarget;
  onSelectTarget: (target: FrameTarget) => void;
  onChangeLandscapeFrame: (next: CropFrame) => void;
  onChangePortraitFrame: (next: CropFrame) => void;
  onResetFrame: (target: FrameTarget) => void;
  onToggleLockPosition: (target: FrameTarget) => void;
  focusPoint: FocusPoint | null;
  onSetFocusPoint: (pt: FocusPoint) => void;
  horizonRollDeg: number;
  countdownRemaining: number | null;
  flashPulse: boolean;
  isRecording: boolean;
  isPaused: boolean;
  recordingElapsedMs: number;
  onSensorAspectChange: (aspect: number) => void;
  sourceRef: React.MutableRefObject<LiveSourceHandle | null>;
}

export const ViewfinderStage: React.FC<ViewfinderStageProps> = ({
  feedSource,
  studioScene,
  customMedia,
  cameraStream,
  cameraError,
  isRequestingCamera,
  onRetryCamera,
  onSwitchToStudio,
  settings,
  landscapeFrame,
  portraitFrame,
  activeTarget,
  onSelectTarget,
  onChangeLandscapeFrame,
  onChangePortraitFrame,
  onResetFrame,
  onToggleLockPosition,
  focusPoint,
  onSetFocusPoint,
  horizonRollDeg,
  countdownRemaining,
  flashPulse,
  isRecording,
  isPaused,
  recordingElapsedMs,
  onSensorAspectChange,
  sourceRef,
}) => {
  const maskId = useId();
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const customVideoRef = useRef<HTMLVideoElement>(null);
  const customImageRef = useRef<HTMLImageElement | null>(null);
  const studioCanvasRef = useRef<HTMLCanvasElement>(null);
  const studioImgRef = useRef<HTMLImageElement | null>(null);
  const pipLandCanvasRef = useRef<HTMLCanvasElement>(null);
  const pipPortCanvasRef = useRef<HTMLCanvasElement>(null);

  const [sensorAspect, setSensorAspect] = useState<number>(16 / 9);
  const [snapGuides, setSnapGuides] = useState<SnapGuides>({ vertical: null, horizontal: null });
  const [showPip, setShowPip] = useState<boolean>(settings.showPortraitMonitor);
  const [dragMode, setDragMode] = useState<'NONE' | 'MOVE' | 'RESIZE'>('NONE');

  useEffect(() => {
    setShowPip(settings.showPortraitMonitor);
  }, [settings.showPortraitMonitor]);

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (feedSource === 'CAMERA' && cameraStream) {
      vid.srcObject = cameraStream;
      vid.play().catch(() => {});
    } else {
      vid.srcObject = null;
    }
  }, [feedSource, cameraStream]);

  useEffect(() => {
    if (feedSource !== 'STUDIO') return;
    let cancelled = false;
    const img = new Image();
    img.src = STUDIO_SCENE_ASSETS[studioScene].src;
    img.onload = () => {
      if (!cancelled) {
        studioImgRef.current = img;
        setSensorAspect(16 / 9);
        onSensorAspectChange(16 / 9);
      }
    };
    return () => {
      cancelled = true;
    };
  }, [feedSource, studioScene, onSensorAspectChange]);

  useEffect(() => {
    if (feedSource !== 'CUSTOM' || !customMedia) return;
    if (customMedia.kind === 'image') {
      const img = new Image();
      img.src = customMedia.url;
      img.onload = () => {
        customImageRef.current = img;
        const asp = img.naturalWidth / Math.max(1, img.naturalHeight);
        setSensorAspect(asp);
        onSensorAspectChange(asp);
      };
    }
  }, [feedSource, customMedia, onSensorAspectChange]);

  useEffect(() => {
    if (feedSource !== 'STUDIO') return;
    let rafId = 0;
    const start = performance.now();

    const drawStudio = (now: number) => {
      const canvas = studioCanvasRef.current;
      const img = studioImgRef.current;
      if (canvas && img && img.complete && img.naturalWidth > 0) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const t = (now - start) / 1000;
          const overscan = 1.035;
          const drawW = canvas.width * overscan;
          const drawH = canvas.height * overscan;
          const maxShiftX = (drawW - canvas.width) / 2;
          const maxShiftY = (drawH - canvas.height) / 2;
          const offsetX = -maxShiftX + Math.sin(t * 0.55) * maxShiftX * 0.85;
          const offsetY = -maxShiftY + Math.cos(t * 0.42) * maxShiftY * 0.75;

          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
        }
      }
      rafId = requestAnimationFrame(drawStudio);
    };

    rafId = requestAnimationFrame(drawStudio);
    return () => cancelAnimationFrame(rafId);
  }, [feedSource, studioScene]);

  const getActiveSource = useCallback((): {
    element: CanvasImageSource;
    width: number;
    height: number;
  } | null => {
    if (feedSource === 'CAMERA') {
      const v = videoRef.current;
      if (v && v.videoWidth > 0 && v.videoHeight > 0) {
        return { element: v, width: v.videoWidth, height: v.videoHeight };
      }
      return null;
    }
    if (feedSource === 'CUSTOM' && customMedia) {
      if (customMedia.kind === 'video') {
        const cv = customVideoRef.current;
        if (cv && cv.videoWidth > 0 && cv.videoHeight > 0) {
          return { element: cv, width: cv.videoWidth, height: cv.videoHeight };
        }
      } else {
        const ci = customImageRef.current;
        if (ci && ci.naturalWidth > 0) {
          return { element: ci, width: ci.naturalWidth, height: ci.naturalHeight };
        }
      }
      return null;
    }
    const sc = studioCanvasRef.current;
    if (sc && studioImgRef.current?.complete) {
      return { element: sc, width: sc.width, height: sc.height };
    }
    return null;
  }, [feedSource, customMedia]);

  useEffect(() => {
    sourceRef.current = { getSource: getActiveSource };
  }, [sourceRef, getActiveSource]);

  // Dual Live Monitors (Landscape + Portrait PiP renderers)
  useEffect(() => {
    if (!showPip) return;
    let rafId = 0;

    const drawCropToPip = (
      canvas: HTMLCanvasElement | null,
      cropFrame: CropFrame,
      src: { element: CanvasImageSource; width: number; height: number },
      fixedEdge: { axis: 'width' | 'height'; px: number }
    ) => {
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const cropPxW = cropFrame.width * src.width;
      const cropPxH = cropFrame.height * src.height;
      const cropAspect = cropPxW / Math.max(1, cropPxH);

      const targetW =
        fixedEdge.axis === 'width'
          ? fixedEdge.px
          : Math.max(52, Math.round(fixedEdge.px * cropAspect));
      const targetH =
        fixedEdge.axis === 'height'
          ? fixedEdge.px
          : Math.max(44, Math.round(fixedEdge.px / Math.max(0.2, cropAspect)));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const filter = buildCssFilterString(settings.exposureEv, settings.whiteBalance);
      const mirror =
        feedSource === 'CAMERA' &&
        settings.facingMode === 'user' &&
        settings.mirrorFrontCamera;

      const zoom = Math.max(1, settings.zoom);
      const visW = src.width / zoom;
      const visH = src.height / zoom;
      const visX = (src.width - visW) / 2;
      const visY = (src.height - visH) / 2;

      const effectiveLeft = mirror ? 1 - (cropFrame.left + cropFrame.width) : cropFrame.left;
      const sx = visX + effectiveLeft * visW;
      const sy = visY + cropFrame.top * visH;
      const sw = cropFrame.width * visW;
      const sh = cropFrame.height * visH;

      ctx.save();
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.filter = filter || 'none';
      if (mirror) {
        ctx.translate(targetW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(src.element, sx, sy, sw, sh, 0, 0, targetW, targetH);
      ctx.restore();
    };

    const renderDualPips = () => {
      const src = getActiveSource();
      if (src) {
        drawCropToPip(pipLandCanvasRef.current, landscapeFrame, src, {
          axis: 'width',
          px: 132,
        });
        drawCropToPip(pipPortCanvasRef.current, portraitFrame, src, {
          axis: 'height',
          px: 112,
        });
      }
      rafId = requestAnimationFrame(renderDualPips);
    };

    rafId = requestAnimationFrame(renderDualPips);
    return () => cancelAnimationFrame(rafId);
  }, [
    showPip,
    getActiveSource,
    landscapeFrame,
    portraitFrame,
    settings.exposureEv,
    settings.whiteBalance,
    settings.zoom,
    settings.facingMode,
    settings.mirrorFrontCamera,
    feedSource,
  ]);

  // Unified Drag & Resize State for BOTH Landscape and Portrait Frames
  const interactionRef = useRef<{
    target: FrameTarget;
    type: 'MOVE' | 'RESIZE';
    handle?: ResizeHandle;
    startX: number;
    startY: number;
    startFrame: CropFrame;
  } | null>(null);

  const pinchRef = useRef<{
    target: FrameTarget;
    initialDist: number;
    initialFrame: CropFrame;
  } | null>(null);

  const isFrameInteractionBlocked = isRecording && settings.lockFrameWhileRecording;

  const stopInteraction = useCallback(() => {
    interactionRef.current = null;
    setDragMode('NONE');
    setSnapGuides({ vertical: null, horizontal: null });
  }, []);

  const updateInteractionFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const inter = interactionRef.current;
      const stage = stageRef.current;
      if (!inter || !stage) return;

      const rect = stage.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const dx = (clientX - inter.startX) / rect.width;
      const dy = (clientY - inter.startY) / rect.height;

      const applyNext =
        inter.target === 'LANDSCAPE' ? onChangeLandscapeFrame : onChangePortraitFrame;

      if (inter.type === 'MOVE') {
        const { frame: next, guides } = moveCropFrame(
          inter.startFrame,
          dx,
          dy,
          settings.snapToGuides
        );
        setSnapGuides(guides);
        applyNext(next);
      } else if (inter.type === 'RESIZE' && inter.handle) {
        const next = resizeCropFrame(inter.startFrame, inter.handle, dx, dy, sensorAspect);
        applyNext(next);
      }
    },
    [onChangeLandscapeFrame, onChangePortraitFrame, sensorAspect, settings.snapToGuides]
  );

  useEffect(() => {
    if (dragMode === 'NONE') return;

    const onWindowPointerMove = (e: PointerEvent) => {
      updateInteractionFromClient(e.clientX, e.clientY);
    };
    const onWindowPointerUp = () => {
      stopInteraction();
    };

    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerUp);
    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerUp);
    };
  }, [dragMode, updateInteractionFromClient, stopInteraction]);

  const startMove = (target: FrameTarget, targetFrame: CropFrame) => (e: React.PointerEvent) => {
    if (isFrameInteractionBlocked) return;
    e.stopPropagation();
    e.preventDefault();
    onSelectTarget(target);
    interactionRef.current = {
      target,
      type: 'MOVE',
      startX: e.clientX,
      startY: e.clientY,
      startFrame: targetFrame,
    };
    setDragMode('MOVE');
  };

  const startResize =
    (target: FrameTarget, targetFrame: CropFrame, handle: ResizeHandle) =>
    (e: React.PointerEvent) => {
      if (isFrameInteractionBlocked) return;
      e.stopPropagation();
      e.preventDefault();
      onSelectTarget(target);
      interactionRef.current = {
        target,
        type: 'RESIZE',
        handle,
        startX: e.clientX,
        startY: e.clientY,
        startFrame: targetFrame,
      };
      setDragMode('RESIZE');
    };

  // Multi-touch pinch scales active target frame
  const handleTouchStart = (e: React.TouchEvent) => {
    if (isFrameInteractionBlocked || e.touches.length !== 2) return;
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    pinchRef.current = {
      target: activeTarget,
      initialDist: Math.hypot(dx, dy),
      initialFrame: activeTarget === 'LANDSCAPE' ? landscapeFrame : portraitFrame,
    };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!pinchRef.current || e.touches.length !== 2) return;
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const dist = Math.hypot(dx, dy);
    if (pinchRef.current.initialDist > 10) {
      const scale = dist / pinchRef.current.initialDist;
      const next = scaleCropFrameAroundCenter(pinchRef.current.initialFrame, scale, sensorAspect);
      if (pinchRef.current.target === 'LANDSCAPE') onChangeLandscapeFrame(next);
      else onChangePortraitFrame(next);
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
  };

  const handleStageClick = (e: React.MouseEvent) => {
    if (dragMode !== 'NONE') return;
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    onSetFocusPoint({
      x: Math.max(0.05, Math.min(0.95, x)),
      y: Math.max(0.05, Math.min(0.95, y)),
      locked: e.shiftKey ? true : false,
      timestamp: Date.now(),
    });
  };

  const handleFrameWheel =
    (target: FrameTarget, targetFrame: CropFrame) => (e: React.WheelEvent) => {
      if (isFrameInteractionBlocked) return;
      e.preventDefault();
      e.stopPropagation();
      onSelectTarget(target);
      const factor = e.deltaY < 0 ? 1.04 : 0.96;
      const next = scaleCropFrameAroundCenter(targetFrame, factor, sensorAspect);
      if (target === 'LANDSCAPE') onChangeLandscapeFrame(next);
      else onChangePortraitFrame(next);
    };

  const filterCss = buildCssFilterString(settings.exposureEv, settings.whiteBalance);
  const mirrorPreview =
    feedSource === 'CAMERA' && settings.facingMode === 'user' && settings.mirrorFrontCamera;
  const isLevel = Math.abs(horizonRollDeg) < 1.2;

  return (
    <div className="relative flex-1 min-h-0 flex items-center justify-center p-2 sm:p-4 bg-[#060608] overflow-hidden select-none">
      {/* Full Sensor Stage */}
      <div
        ref={stageRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={handleStageClick}
        style={{ aspectRatio: `${sensorAspect}` }}
        className="relative w-full max-w-6xl max-h-full rounded-xl overflow-hidden bg-zinc-950 border border-white/[0.1] shadow-2xl touch-none"
      >
        {/* Live Camera / Studio Canvas / Custom Media Layer */}
        <div
          className="absolute inset-0 overflow-hidden"
          style={{
            filter: filterCss || 'none',
            transform: `scale(${settings.zoom}) ${mirrorPreview ? 'scaleX(-1)' : ''}`,
            transformOrigin: 'center center',
            transition: 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              if (v.videoWidth > 0 && v.videoHeight > 0) {
                const asp = v.videoWidth / v.videoHeight;
                setSensorAspect(asp);
                onSensorAspectChange(asp);
              }
            }}
            className={`w-full h-full object-cover ${feedSource === 'CAMERA' ? 'block' : 'hidden'}`}
          />

          <canvas
            ref={studioCanvasRef}
            width={1920}
            height={1080}
            className={`w-full h-full object-cover ${feedSource === 'STUDIO' ? 'block' : 'hidden'}`}
          />

          {feedSource === 'CUSTOM' && customMedia?.kind === 'image' && (
            <img
              src={customMedia.url}
              alt="Custom viewfinder input"
              className="w-full h-full object-cover"
            />
          )}

          {feedSource === 'CUSTOM' && customMedia?.kind === 'video' && (
            <video
              ref={customVideoRef}
              src={customMedia.url}
              playsInline
              muted
              autoPlay
              loop
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (v.videoWidth > 0 && v.videoHeight > 0) {
                  const asp = v.videoWidth / v.videoHeight;
                  setSensorAspect(asp);
                  onSensorAspectChange(asp);
                }
              }}
              className="w-full h-full object-cover"
            />
          )}
        </div>

        {/* Camera Permission / Fallback Card */}
        {feedSource === 'CAMERA' && (isRequestingCamera || cameraError) && (
          <div className="absolute inset-0 z-40 bg-zinc-950/90 backdrop-blur-md flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-[#121216] border border-white/10 rounded-2xl p-6 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-amber-400/15 text-amber-400 flex items-center justify-center mx-auto">
                <Camera className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-semibold text-white">
                  {isRequestingCamera ? 'Connecting to Camera Sensor' : 'Camera Access Unavailable'}
                </h2>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  {isRequestingCamera
                    ? 'Accept the browser camera permission prompt to stream live dual-orientation video.'
                    : cameraError}
                </p>
              </div>
              {!isRequestingCamera && (
                <div className="flex items-center justify-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onRetryCamera();
                    }}
                    className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/15 text-white transition-colors inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Retry Camera</span>
                  </button>
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.stopPropagation();
                      onSwitchToStudio();
                    }}
                    className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-zinc-950 transition-colors"
                  >
                    Use Studio Viewfinder
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Dual Cutout Dimming Mask (keeps BOTH Landscape & Portrait crop areas bright) */}
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
          preserveAspectRatio="none"
        >
          <defs>
            <mask id={maskId}>
              <rect x="0" y="0" width="100%" height="100%" fill="white" />
              <rect
                x={`${landscapeFrame.left * 100}%`}
                y={`${landscapeFrame.top * 100}%`}
                width={`${landscapeFrame.width * 100}%`}
                height={`${landscapeFrame.height * 100}%`}
                fill="black"
              />
              <rect
                x={`${portraitFrame.left * 100}%`}
                y={`${portraitFrame.top * 100}%`}
                width={`${portraitFrame.width * 100}%`}
                height={`${portraitFrame.height * 100}%`}
                fill="black"
              />
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill={`rgba(5, 5, 8, ${settings.maskOpacity})`}
            mask={`url(#${maskId})`}
          />
        </svg>

        {/* Full-Sensor Subtle Grid */}
        {settings.gridMode !== 'NONE' && (
          <div className="absolute inset-0 pointer-events-none z-[6]">
            <CompositionGrid mode={settings.gridMode} subtle />
          </div>
        )}

        {/* Magnetic Snap Guide Lines */}
        {snapGuides.vertical !== null && (
          <div
            className="absolute top-0 bottom-0 w-px bg-amber-400/90 pointer-events-none z-20"
            style={{ left: `${snapGuides.vertical * 100}%` }}
          />
        )}
        {snapGuides.horizontal !== null && (
          <div
            className="absolute left-0 right-0 h-px bg-amber-400/90 pointer-events-none z-20"
            style={{ top: `${snapGuides.horizontal * 100}%` }}
          />
        )}

        {/* 1. Movable & Resizable LANDSCAPE Rectangular Frame (Sky Blue) */}
        <div
          onPointerDown={startMove('LANDSCAPE', landscapeFrame)}
          onClick={(e) => {
            e.stopPropagation();
            onSelectTarget('LANDSCAPE');
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (!isFrameInteractionBlocked) onResetFrame('LANDSCAPE');
          }}
          onWheel={handleFrameWheel('LANDSCAPE', landscapeFrame)}
          style={{
            left: `${landscapeFrame.left * 100}%`,
            top: `${landscapeFrame.top * 100}%`,
            width: `${landscapeFrame.width * 100}%`,
            height: `${landscapeFrame.height * 100}%`,
          }}
          className={`absolute touch-none transition-colors ${
            activeTarget === 'LANDSCAPE' ? 'z-20' : 'z-10'
          } ${
            landscapeFrame.isPositionLocked || isFrameInteractionBlocked
              ? 'cursor-default border-2 border-sky-300/65'
              : activeTarget === 'LANDSCAPE'
              ? 'cursor-grab active:cursor-grabbing border-2 border-sky-400'
              : 'cursor-grab active:cursor-grabbing border-2 border-sky-400/75 hover:border-sky-300'
          }`}
        >
          {settings.showGridInPortrait && settings.gridMode !== 'NONE' && activeTarget === 'LANDSCAPE' && (
            <div className="absolute inset-0 pointer-events-none">
              <CompositionGrid mode={settings.gridMode} />
            </div>
          )}

          {/* Landscape Badge & Lock */}
          <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1.5 pointer-events-none z-20">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onSelectTarget('LANDSCAPE');
                if (landscapeFrame.aspectRatio !== 'FREE' && landscapeFrame.aspectRatio !== 'FULL') {
                  onChangeLandscapeFrame({
                    ...landscapeFrame,
                    isAspectLocked: !landscapeFrame.isAspectLocked,
                  });
                }
              }}
              className="pointer-events-auto font-mono-tabular text-[11px] font-medium text-sky-200 bg-black/80 hover:bg-black/95 backdrop-blur-sm px-2 py-1 rounded border border-sky-400/40 transition-colors"
            >
              L · {landscapeFrame.aspectRatio === 'FULL' ? 'Full' : landscapeFrame.aspectRatio === 'FREE' ? 'Free' : landscapeFrame.aspectRatio}
              {!landscapeFrame.isAspectLocked &&
              landscapeFrame.aspectRatio !== 'FREE' &&
              landscapeFrame.aspectRatio !== 'FULL'
                ? ' · Free'
                : ''}
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleLockPosition('LANDSCAPE');
              }}
              aria-label={landscapeFrame.isPositionLocked ? 'Unlock landscape frame' : 'Lock landscape frame'}
              className="pointer-events-auto p-1.5 rounded bg-black/80 hover:bg-black/95 text-zinc-200 hover:text-sky-300 border border-sky-400/30 transition-colors"
            >
              {landscapeFrame.isPositionLocked ? (
                <Lock className="w-3.5 h-3.5 text-sky-400" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {!landscapeFrame.isPositionLocked &&
            !isFrameInteractionBlocked &&
            activeTarget === 'LANDSCAPE' && (
              <>
                <CornerHandle
                  pos="nw"
                  accent="sky"
                  onPointerDown={startResize('LANDSCAPE', landscapeFrame, 'nw')}
                />
                <CornerHandle
                  pos="ne"
                  accent="sky"
                  onPointerDown={startResize('LANDSCAPE', landscapeFrame, 'ne')}
                />
                <CornerHandle
                  pos="sw"
                  accent="sky"
                  onPointerDown={startResize('LANDSCAPE', landscapeFrame, 'sw')}
                />
                <CornerHandle
                  pos="se"
                  accent="sky"
                  onPointerDown={startResize('LANDSCAPE', landscapeFrame, 'se')}
                />
                <EdgeHandle
                  pos="n"
                  accent="sky"
                  onPointerDown={startResize('LANDSCAPE', landscapeFrame, 'n')}
                />
                <EdgeHandle
                  pos="s"
                  accent="sky"
                  onPointerDown={startResize('LANDSCAPE', landscapeFrame, 's')}
                />
                <EdgeHandle
                  pos="w"
                  accent="sky"
                  onPointerDown={startResize('LANDSCAPE', landscapeFrame, 'w')}
                />
                <EdgeHandle
                  pos="e"
                  accent="sky"
                  onPointerDown={startResize('LANDSCAPE', landscapeFrame, 'e')}
                />
              </>
            )}
        </div>

        {/* 2. Movable & Resizable PORTRAIT Frame (Amber) */}
        <div
          onPointerDown={startMove('PORTRAIT', portraitFrame)}
          onClick={(e) => {
            e.stopPropagation();
            onSelectTarget('PORTRAIT');
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (!isFrameInteractionBlocked) onResetFrame('PORTRAIT');
          }}
          onWheel={handleFrameWheel('PORTRAIT', portraitFrame)}
          style={{
            left: `${portraitFrame.left * 100}%`,
            top: `${portraitFrame.top * 100}%`,
            width: `${portraitFrame.width * 100}%`,
            height: `${portraitFrame.height * 100}%`,
          }}
          className={`absolute touch-none transition-colors ${
            activeTarget === 'PORTRAIT' ? 'z-20' : 'z-[15]'
          } ${
            portraitFrame.isPositionLocked || isFrameInteractionBlocked
              ? 'cursor-default border-2 border-amber-200/70'
              : activeTarget === 'PORTRAIT'
              ? 'cursor-grab active:cursor-grabbing border-2 border-amber-400'
              : 'cursor-grab active:cursor-grabbing border-2 border-amber-400/80 hover:border-amber-300'
          }`}
        >
          {settings.showGridInPortrait && settings.gridMode !== 'NONE' && activeTarget === 'PORTRAIT' && (
            <div className="absolute inset-0 pointer-events-none">
              <CompositionGrid mode={settings.gridMode} />
            </div>
          )}

          {/* Portrait Badge & Lock */}
          <div className="absolute top-1.5 left-1.5 right-1.5 flex items-center justify-between gap-1 pointer-events-none z-20">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onSelectTarget('PORTRAIT');
                if (portraitFrame.aspectRatio !== 'FREE') {
                  onChangePortraitFrame({
                    ...portraitFrame,
                    isAspectLocked: !portraitFrame.isAspectLocked,
                  });
                }
              }}
              title="Toggle portrait aspect lock"
              className="pointer-events-auto font-mono-tabular text-[11px] font-medium text-amber-300 bg-black/80 hover:bg-black/95 backdrop-blur-sm px-2 py-1 rounded border border-amber-400/40 transition-colors"
            >
              P · {portraitFrame.aspectRatio === 'FREE' ? 'Free' : portraitFrame.aspectRatio}
              {!portraitFrame.isAspectLocked && portraitFrame.aspectRatio !== 'FREE' ? ' · Free' : ''}
            </button>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onToggleLockPosition('PORTRAIT');
              }}
              aria-label={portraitFrame.isPositionLocked ? 'Unlock portrait frame' : 'Lock portrait frame'}
              className="pointer-events-auto p-1.5 rounded bg-black/80 hover:bg-black/95 text-zinc-200 hover:text-amber-300 border border-amber-400/30 transition-colors"
            >
              {portraitFrame.isPositionLocked ? (
                <Lock className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {!portraitFrame.isPositionLocked &&
            !isFrameInteractionBlocked &&
            activeTarget === 'PORTRAIT' && (
              <>
                <CornerHandle
                  pos="nw"
                  accent="amber"
                  onPointerDown={startResize('PORTRAIT', portraitFrame, 'nw')}
                />
                <CornerHandle
                  pos="ne"
                  accent="amber"
                  onPointerDown={startResize('PORTRAIT', portraitFrame, 'ne')}
                />
                <CornerHandle
                  pos="sw"
                  accent="amber"
                  onPointerDown={startResize('PORTRAIT', portraitFrame, 'sw')}
                />
                <CornerHandle
                  pos="se"
                  accent="amber"
                  onPointerDown={startResize('PORTRAIT', portraitFrame, 'se')}
                />
                <EdgeHandle
                  pos="n"
                  accent="amber"
                  onPointerDown={startResize('PORTRAIT', portraitFrame, 'n')}
                />
                <EdgeHandle
                  pos="s"
                  accent="amber"
                  onPointerDown={startResize('PORTRAIT', portraitFrame, 's')}
                />
                <EdgeHandle
                  pos="w"
                  accent="amber"
                  onPointerDown={startResize('PORTRAIT', portraitFrame, 'w')}
                />
                <EdgeHandle
                  pos="e"
                  accent="amber"
                  onPointerDown={startResize('PORTRAIT', portraitFrame, 'e')}
                />
              </>
            )}
        </div>

        {/* Tap-to-Focus Reticle */}
        {focusPoint && (
          <div
            style={{
              left: `${focusPoint.x * 100}%`,
              top: `${focusPoint.y * 100}%`,
              transform: 'translate(-50%, -50%)',
            }}
            className="absolute z-30 pointer-events-none flex flex-col items-center"
          >
            <div
              className={`w-12 h-12 rounded-lg border-2 flex items-center justify-center transition-transform duration-150 ${
                focusPoint.locked ? 'border-amber-400 scale-95' : 'border-white/90'
              }`}
            >
              <Crosshair
                className={`w-4 h-4 ${focusPoint.locked ? 'text-amber-400' : 'text-white/90'}`}
              />
            </div>
            <span className="mt-1 font-mono-tabular text-[10px] font-semibold px-1.5 py-0.5 rounded bg-black/75 text-amber-300">
              {focusPoint.locked ? 'AE/AF LOCK' : 'AF'}
            </span>
          </div>
        )}

        {/* Horizon Level Indicator */}
        {settings.showHorizonLevel && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 pointer-events-none flex items-center gap-2 bg-black/60 backdrop-blur-sm px-2.5 py-1 rounded-md border border-white/10">
            <div className="relative w-14 h-3 flex items-center justify-center">
              <div className="w-full h-px bg-white/25" />
              <div
                style={{ transform: `rotate(${horizonRollDeg}deg)` }}
                className={`absolute w-9 h-0.5 rounded-full transition-colors ${
                  isLevel ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
              <div className="w-1.5 h-1.5 rounded-full bg-white/90" />
            </div>
            <span className="font-mono-tabular text-[11px] text-zinc-200">
              {horizonRollDeg > 0 ? '+' : ''}
              {horizonRollDeg.toFixed(1)}°
            </span>
          </div>
        )}

        {/* Top-Left Live Source & Recording Indicator */}
        <div className="absolute top-3 left-3 z-30 flex items-center gap-2 pointer-events-none">
          {isRecording ? (
            <div className="flex items-center gap-2 bg-red-600/95 text-white px-2.5 py-1 rounded-md shadow-lg">
              <span
                className={`w-2 h-2 rounded-full bg-white ${isPaused ? 'opacity-40' : 'animate-pulse'}`}
              />
              <span className="font-mono-tabular text-xs font-semibold">
                {isPaused ? 'PAUSED' : 'REC'} {formatDuration(recordingElapsedMs)}
              </span>
            </div>
          ) : (
            <div className="bg-black/65 backdrop-blur-sm text-zinc-200 px-2.5 py-1 rounded-md border border-white/10 font-mono-tabular text-[11px]">
              {feedSource === 'CAMERA'
                ? 'Live Camera Sensor'
                : feedSource === 'CUSTOM'
                ? 'Custom Input'
                : STUDIO_SCENE_ASSETS[studioScene].label}
            </div>
          )}
        </div>

        {/* Dual Live Monitors (Landscape + Portrait PiPs) */}
        <div className="absolute bottom-3 right-3 z-30 flex flex-col items-end gap-1.5">
          {showPip && (
            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTarget('LANDSCAPE');
                }}
                className={`bg-black/85 rounded-lg p-1 shadow-2xl border transition-colors text-left ${
                  activeTarget === 'LANDSCAPE' ? 'border-sky-400' : 'border-white/20 hover:border-sky-400/60'
                }`}
              >
                <div className="flex items-center justify-between px-1 pb-1 text-[10px] font-mono-tabular text-sky-300">
                  <span>L Live</span>
                  <span>{landscapeFrame.aspectRatio === 'FULL' ? 'Full' : landscapeFrame.aspectRatio}</span>
                </div>
                <canvas
                  ref={pipLandCanvasRef}
                  className="block rounded max-w-[132px] h-auto bg-zinc-900"
                />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectTarget('PORTRAIT');
                }}
                className={`bg-black/85 rounded-lg p-1 shadow-2xl border transition-colors text-left ${
                  activeTarget === 'PORTRAIT' ? 'border-amber-400' : 'border-white/20 hover:border-amber-400/60'
                }`}
              >
                <div className="flex items-center justify-between px-1 pb-1 text-[10px] font-mono-tabular text-amber-300">
                  <span>P Live</span>
                  <span>{portraitFrame.aspectRatio}</span>
                </div>
                <canvas
                  ref={pipPortCanvasRef}
                  className="block rounded max-h-[112px] w-auto bg-zinc-900"
                />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setShowPip((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-black/75 hover:bg-black/90 text-zinc-200 border border-white/15 text-[11px] font-medium backdrop-blur-sm transition-colors"
          >
            {showPip ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPip ? 'Hide Monitors' : 'Show Monitors'}</span>
          </button>
        </div>

        {/* Timer Countdown Overlay */}
        {countdownRemaining !== null && countdownRemaining > 0 && (
          <div className="absolute inset-0 z-40 bg-black/40 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
            <div className="font-display text-7xl sm:text-8xl font-bold text-white drop-shadow-2xl font-mono-tabular">
              {countdownRemaining}
            </div>
          </div>
        )}

        {/* Shutter Flash Simulation */}
        {flashPulse && (
          <div className="absolute inset-0 z-40 bg-white/90 pointer-events-none transition-opacity duration-150" />
        )}
      </div>
    </div>
  );
};

const CompositionGrid: React.FC<{ mode: CameraSettings['gridMode']; subtle?: boolean }> = ({
  mode,
  subtle = false,
}) => {
  const lineCls = subtle ? 'bg-white/15' : 'bg-white/35';
  if (mode === 'THIRDS') {
    return (
      <>
        <div className={`absolute top-0 bottom-0 left-1/3 w-px ${lineCls}`} />
        <div className={`absolute top-0 bottom-0 left-2/3 w-px ${lineCls}`} />
        <div className={`absolute left-0 right-0 top-1/3 h-px ${lineCls}`} />
        <div className={`absolute left-0 right-0 top-2/3 h-px ${lineCls}`} />
      </>
    );
  }
  if (mode === 'GOLDEN') {
    return (
      <>
        <div className={`absolute top-0 bottom-0 left-[38.2%] w-px ${lineCls}`} />
        <div className={`absolute top-0 bottom-0 left-[61.8%] w-px ${lineCls}`} />
        <div className={`absolute left-0 right-0 top-[38.2%] h-px ${lineCls}`} />
        <div className={`absolute left-0 right-0 top-[61.8%] h-px ${lineCls}`} />
      </>
    );
  }
  if (mode === 'CROSSHAIR') {
    return (
      <>
        <div className={`absolute top-0 bottom-0 left-1/2 w-px ${lineCls}`} />
        <div className={`absolute left-0 right-0 top-1/2 h-px ${lineCls}`} />
      </>
    );
  }
  return null;
};

const CornerHandle: React.FC<{
  pos: 'nw' | 'ne' | 'sw' | 'se';
  accent: 'amber' | 'sky';
  onPointerDown: (e: React.PointerEvent) => void;
}> = ({ pos, accent, onPointerDown }) => {
  const posCls = {
    nw: '-top-5 -left-5 cursor-nwse-resize',
    ne: '-top-5 -right-5 cursor-nesw-resize',
    sw: '-bottom-5 -left-5 cursor-nesw-resize',
    se: '-bottom-5 -right-5 cursor-nwse-resize',
  }[pos];

  const bracketCls = {
    nw: 'border-t-[3px] border-l-[3px] rounded-tl-sm',
    ne: 'border-t-[3px] border-r-[3px] rounded-tr-sm',
    sw: 'border-b-[3px] border-l-[3px] rounded-bl-sm',
    se: 'border-b-[3px] border-r-[3px] rounded-br-sm',
  }[pos];

  const colorCls = accent === 'sky' ? 'border-sky-300' : 'border-white';

  return (
    <div
      onPointerDown={onPointerDown}
      className={`absolute ${posCls} w-11 h-11 flex items-center justify-center touch-none z-30`}
    >
      <div className={`w-4 h-4 ${colorCls} drop-shadow ${bracketCls}`} />
    </div>
  );
};

const EdgeHandle: React.FC<{
  pos: 'n' | 's' | 'e' | 'w';
  accent: 'amber' | 'sky';
  onPointerDown: (e: React.PointerEvent) => void;
}> = ({ pos, accent, onPointerDown }) => {
  const posCls = {
    n: '-top-5 left-1/2 -translate-x-1/2 w-12 h-11 cursor-ns-resize',
    s: '-bottom-5 left-1/2 -translate-x-1/2 w-12 h-11 cursor-ns-resize',
    w: '-left-5 top-1/2 -translate-y-1/2 w-11 h-12 cursor-ew-resize',
    e: '-right-5 top-1/2 -translate-y-1/2 w-11 h-12 cursor-ew-resize',
  }[pos];

  const barCls = pos === 'n' || pos === 's' ? 'w-7 h-1.5' : 'w-1.5 h-7';
  const colorCls = accent === 'sky' ? 'bg-sky-300' : 'bg-amber-300';

  return (
    <div
      onPointerDown={onPointerDown}
      className={`absolute ${posCls} flex items-center justify-center touch-none z-30`}
    >
      <div className={`${barCls} rounded-full ${colorCls} shadow`} />
    </div>
  );
};
