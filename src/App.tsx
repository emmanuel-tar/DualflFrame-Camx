import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AspectRatioPreset,
  CameraSettings,
  CaptureType,
  CropFrame,
  DEFAULT_CAMERA_SETTINGS,
  DualCapturePair,
  FeedSource,
  FocusPoint,
  FrameTarget,
  PendingCaptureReview,
  StudioSceneId,
} from './types/camera';
import {
  createCenteredFrame,
  createDefaultLandscapeFrame,
  switchFrameAspectRatio,
} from './utils/framing';
import {
  clearAllCapturePairsFromDb,
  deleteCapturePairFromDb,
  loadAllCapturePairs,
  playShutterSound,
  playTimerBeep,
  saveCapturePairToDb,
  triggerDownload,
} from './utils/mediaStorage';
import {
  DualVideoRecorderSession,
  captureDualPhotos,
  startDualVideoRecording,
} from './utils/captureEngine';
import { TopControlBar } from './components/TopControlBar';
import { LiveSourceHandle, ViewfinderStage } from './components/ViewfinderStage';
import { CaptureDock } from './components/CaptureDock';
import { PostCaptureModal } from './components/PostCaptureModal';
import { DualGalleryView } from './components/DualGalleryView';
import { SettingsDrawer } from './components/SettingsDrawer';

const SETTINGS_STORAGE_KEY = 'dualframe_camera_settings_v1';

function loadSavedSettings(): CameraSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_CAMERA_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_CAMERA_SETTINGS;
}

export default function App() {
  const [settings, setSettings] = useState<CameraSettings>(loadSavedSettings);
  const [activeTab, setActiveTab] = useState<'CAMERA' | 'GALLERY'>('CAMERA');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [captureMode, setCaptureMode] = useState<CaptureType>('PHOTO');
  const [feedSource, setFeedSource] = useState<FeedSource>('CAMERA');
  const [studioScene, setStudioScene] = useState<StudioSceneId>('atrium');
  const [availableCameras, setAvailableCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | null>(null);
  const [customMedia, setCustomMedia] = useState<{ url: string; kind: 'image' | 'video' } | null>(
    null
  );

  const [sensorAspect, setSensorAspect] = useState<number>(16 / 9);
  const [activeTarget, setActiveTarget] = useState<FrameTarget>('PORTRAIT');
  const [portraitFrame, setPortraitFrame] = useState<CropFrame>(() =>
    createCenteredFrame(loadSavedSettings().defaultAspectRatio, 16 / 9)
  );
  const [landscapeFrame, setLandscapeFrame] = useState<CropFrame>(() =>
    createDefaultLandscapeFrame(loadSavedSettings().defaultLandscapeAspectRatio, 16 / 9)
  );

  const [focusPoint, setFocusPoint] = useState<FocusPoint | null>(null);
  const [horizonRollDeg, setHorizonRollDeg] = useState<number>(0);

  // Camera hardware stream state
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isRequestingCamera, setIsRequestingCamera] = useState(false);

  // Capture / Recording state
  const [countdownRemaining, setCountdownRemaining] = useState<number | null>(null);
  const [flashPulse, setFlashPulse] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordingElapsedMs, setRecordingElapsedMs] = useState(0);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Gallery & Post-Capture Review
  const [galleryPairs, setGalleryPairs] = useState<DualCapturePair[]>([]);
  const [pendingReview, setPendingReview] = useState<PendingCaptureReview | null>(null);

  const liveSourceRef = useRef<LiveSourceHandle | null>(null);
  const recorderRef = useRef<DualVideoRecorderSession | null>(null);
  const recTimerIntervalRef = useRef<number | null>(null);
  const recActiveStartedRef = useRef<number>(0);
  const recAccumulatedMsRef = useRef<number>(0);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  useEffect(() => {
    loadAllCapturePairs()
      .then(setGalleryPairs)
      .catch(() => {});
  }, []);

  const updateSettings = useCallback((patch: Partial<CameraSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onOrient = (e: DeviceOrientationEvent) => {
      if (typeof e.gamma === 'number' && typeof e.beta === 'number') {
        const isLandscape = window.innerWidth > window.innerHeight;
        const roll = isLandscape ? e.beta : e.gamma;
        setHorizonRollDeg(Math.max(-45, Math.min(45, roll)));
      }
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, []);

  const startCameraStream = useCallback(
    async (
      facing: 'environment' | 'user',
      res: CameraSettings['resolution'],
      explicitDeviceId?: string | null
    ) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Browser camera access is unavailable in this context. Use Studio Feed instead.'
        );
        return;
      }

      setIsRequestingCamera(true);
      setCameraError(null);

      setCameraStream((prev) => {
        prev?.getTracks().forEach((t) => t.stop());
        return null;
      });

      const widthIdeal = res === '4K' ? 3840 : res === '1080p' ? 1920 : 1280;
      const heightIdeal = res === '4K' ? 2160 : res === '1080p' ? 1080 : 720;

      const videoBase: MediaTrackConstraints = explicitDeviceId
        ? {
            deviceId: { exact: explicitDeviceId },
            width: { ideal: widthIdeal },
            height: { ideal: heightIdeal },
          }
        : {
            facingMode: { ideal: facing },
            width: { ideal: widthIdeal },
            height: { ideal: heightIdeal },
          };

      const attempts: MediaStreamConstraints[] = [
        { video: videoBase, audio: captureMode === 'VIDEO' },
        { video: videoBase, audio: false },
        {
          video: explicitDeviceId
            ? { deviceId: { exact: explicitDeviceId } }
            : { facingMode: { ideal: facing } },
          audio: false,
        },
        { video: true, audio: false },
      ];

      let acquired: MediaStream | null = null;
      let lastError: unknown = null;

      for (const constraints of attempts) {
        try {
          acquired = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastError = err;
          if (err instanceof Error && err.name === 'NotAllowedError') {
            break;
          }
        }
      }

      if (acquired) {
        setCameraStream(acquired);
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          setAvailableCameras(devices.filter((d) => d.kind === 'videoinput'));
        } catch {
          // Ignore device enumeration errors
        }
      } else {
        const message =
          lastError instanceof Error && lastError.name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access or switch to Studio Viewfinder.'
            : 'Could not open device/emulator camera. Verify camera permissions or switch to Studio Viewfinder.';
        setCameraError(message);
      }

      setIsRequestingCamera(false);
    },
    [captureMode]
  );

  useEffect(() => {
    if (feedSource === 'CAMERA') {
      startCameraStream(settings.facingMode, settings.resolution, selectedDeviceId);
    } else {
      setCameraStream((prev) => {
        prev?.getTracks().forEach((t) => t.stop());
        return null;
      });
      setCameraError(null);
    }
  }, [feedSource, settings.facingMode, settings.resolution, selectedDeviceId, startCameraStream]);

  useEffect(() => {
    if (!cameraStream) return;
    const videoTrack = cameraStream.getVideoTracks()[0];
    if (!videoTrack) return;
    const caps = videoTrack.getCapabilities?.() as MediaTrackCapabilities & { torch?: boolean };
    if (caps?.torch) {
      videoTrack
        .applyConstraints({
          advanced: [{ torch: settings.flashMode === 'ON' } as MediaTrackConstraintSet],
        })
        .catch(() => {});
    }
  }, [cameraStream, settings.flashMode]);

  useEffect(() => {
    recorderRef.current?.updateDynamicState({
      landscapeFrame,
      portraitFrame,
      settings,
    });
  }, [landscapeFrame, portraitFrame, settings]);

  const commitCapturePair = useCallback(
    async (
      review: PendingCaptureReview,
      selection: 'BOTH' | 'LANDSCAPE' | 'PORTRAIT',
      alsoDownload: boolean
    ) => {
      const pair: DualCapturePair = {
        id: review.id,
        timestamp: review.timestamp,
        type: review.type,
        aspectRatio: review.aspectRatio,
        landscapeAspectRatio: review.landscapeAspectRatio,
        durationMs: review.durationMs,
        normalizedFrame: review.normalizedFrame,
        normalizedLandscapeFrame: review.normalizedLandscapeFrame,
        savedSelection: selection,
        landscape: selection !== 'PORTRAIT' ? review.landscape : undefined,
        portrait: selection !== 'LANDSCAPE' ? review.portrait : undefined,
      };

      setGalleryPairs((prev) => [pair, ...prev]);
      await saveCapturePairToDb(pair).catch(() => {});

      if (alsoDownload) {
        if (pair.landscape) triggerDownload(pair.landscape);
        if (pair.portrait) triggerDownload(pair.portrait);
      }

      const label =
        selection === 'BOTH'
          ? 'Saved Landscape + Portrait pair'
          : selection === 'LANDSCAPE'
          ? 'Saved Landscape only'
          : 'Saved Portrait only';
      showToast(label);
    },
    [showToast]
  );

  const handleCaptureResult = useCallback(
    async (review: PendingCaptureReview) => {
      if (settings.saveBehavior === 'ASK') {
        setPendingReview(review);
      } else if (settings.saveBehavior === 'BOTH') {
        await commitCapturePair(review, 'BOTH', false);
      } else if (settings.saveBehavior === 'LANDSCAPE_ONLY') {
        await commitCapturePair(review, 'LANDSCAPE', false);
      } else {
        await commitCapturePair(review, 'PORTRAIT', false);
      }
    },
    [settings.saveBehavior, commitCapturePair]
  );

  const executeDualPhotoCapture = useCallback(async () => {
    const src = liveSourceRef.current?.getSource();
    if (!src) {
      showToast('No live viewfinder frame available yet');
      return;
    }

    setIsCapturing(true);
    try {
      if (settings.shutterSound) playShutterSound();
      if (
        settings.flashMode === 'ON' ||
        (settings.flashMode === 'AUTO' && settings.exposureEv < -0.6)
      ) {
        setFlashPulse(true);
        window.setTimeout(() => setFlashPulse(false), 160);
      }

      const ts = Date.now();
      const { landscape, portrait } = await captureDualPhotos({
        source: src.element,
        sourceWidth: src.width,
        sourceHeight: src.height,
        landscapeFrame,
        portraitFrame,
        settings,
        isFrontCamera: feedSource === 'CAMERA' && settings.facingMode === 'user',
        timestamp: ts,
      });

      const review: PendingCaptureReview = {
        id: `${ts}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: ts,
        type: 'PHOTO',
        aspectRatio: portraitFrame.aspectRatio,
        landscapeAspectRatio: landscapeFrame.aspectRatio,
        landscape,
        portrait,
        normalizedFrame: {
          left: portraitFrame.left,
          top: portraitFrame.top,
          width: portraitFrame.width,
          height: portraitFrame.height,
        },
        normalizedLandscapeFrame: {
          left: landscapeFrame.left,
          top: landscapeFrame.top,
          width: landscapeFrame.width,
          height: landscapeFrame.height,
        },
      };

      await handleCaptureResult(review);
    } catch {
      showToast('Failed to capture dual photo');
    } finally {
      setIsCapturing(false);
    }
  }, [landscapeFrame, portraitFrame, settings, feedSource, handleCaptureResult, showToast]);

  const startRecording = useCallback(() => {
    const srcGetter = () => liveSourceRef.current?.getSource() ?? null;
    if (!srcGetter()) {
      showToast('Viewfinder stream not ready');
      return;
    }

    try {
      const session = startDualVideoRecording({
        getSource: srcGetter,
        initialLandscapeFrame: landscapeFrame,
        initialPortraitFrame: portraitFrame,
        initialSettings: settings,
        isFrontCamera: feedSource === 'CAMERA' && settings.facingMode === 'user',
        audioStream: feedSource === 'CAMERA' ? cameraStream : null,
      });

      recorderRef.current = session;
      setIsRecording(true);
      setIsPaused(false);
      recAccumulatedMsRef.current = 0;
      recActiveStartedRef.current = performance.now();
      setRecordingElapsedMs(0);

      if (settings.shutterSound) playTimerBeep(true);

      recTimerIntervalRef.current = window.setInterval(() => {
        setRecordingElapsedMs(
          recAccumulatedMsRef.current + (performance.now() - recActiveStartedRef.current)
        );
      }, 200);
    } catch {
      showToast('Dual video recording is not supported in this browser');
    }
  }, [landscapeFrame, portraitFrame, settings, feedSource, cameraStream, showToast]);

  const stopRecording = useCallback(async () => {
    const session = recorderRef.current;
    if (!session) return;

    if (recTimerIntervalRef.current !== null) {
      clearInterval(recTimerIntervalRef.current);
      recTimerIntervalRef.current = null;
    }

    setIsRecording(false);
    setIsPaused(false);
    recorderRef.current = null;

    if (settings.shutterSound) playShutterSound();

    const result = await session.stop();
    const ts = Date.now();
    const review: PendingCaptureReview = {
      id: `${ts}_${Math.random().toString(36).slice(2, 7)}`,
      timestamp: ts,
      type: 'VIDEO',
      aspectRatio: portraitFrame.aspectRatio,
      landscapeAspectRatio: landscapeFrame.aspectRatio,
      durationMs: result.durationMs,
      landscape: result.landscape,
      portrait: result.portrait,
      normalizedFrame: {
        left: portraitFrame.left,
        top: portraitFrame.top,
        width: portraitFrame.width,
        height: portraitFrame.height,
      },
      normalizedLandscapeFrame: {
        left: landscapeFrame.left,
        top: landscapeFrame.top,
        width: landscapeFrame.width,
        height: landscapeFrame.height,
      },
    };

    await handleCaptureResult(review);
  }, [landscapeFrame, portraitFrame, settings.shutterSound, handleCaptureResult]);

  const togglePauseRecording = useCallback(() => {
    const session = recorderRef.current;
    if (!session) return;
    if (isPaused) {
      session.resume();
      recActiveStartedRef.current = performance.now();
      recTimerIntervalRef.current = window.setInterval(() => {
        setRecordingElapsedMs(
          recAccumulatedMsRef.current + (performance.now() - recActiveStartedRef.current)
        );
      }, 200);
      setIsPaused(false);
    } else {
      session.pause();
      recAccumulatedMsRef.current += performance.now() - recActiveStartedRef.current;
      if (recTimerIntervalRef.current !== null) {
        clearInterval(recTimerIntervalRef.current);
        recTimerIntervalRef.current = null;
      }
      setIsPaused(true);
    }
  }, [isPaused]);

  const handleShutterPress = useCallback(() => {
    if (isCapturing || countdownRemaining !== null) return;

    if (captureMode === 'VIDEO') {
      if (!isRecording) startRecording();
      return;
    }

    if (settings.timerSeconds === 0) {
      executeDualPhotoCapture();
      return;
    }

    let remaining = settings.timerSeconds;
    setCountdownRemaining(remaining);
    if (settings.shutterSound) playTimerBeep(false);

    const interval = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(interval);
        setCountdownRemaining(null);
        executeDualPhotoCapture();
      } else {
        setCountdownRemaining(remaining);
        if (settings.shutterSound) playTimerBeep(remaining === 1);
      }
    }, 1000);
  }, [
    isCapturing,
    countdownRemaining,
    captureMode,
    isRecording,
    settings.timerSeconds,
    settings.shutterSound,
    startRecording,
    executeDualPhotoCapture,
  ]);

  const handleResetTargetFrame = useCallback(
    (target: FrameTarget) => {
      if (target === 'LANDSCAPE') {
        setLandscapeFrame((prev) =>
          createDefaultLandscapeFrame(prev.aspectRatio, sensorAspect)
        );
      } else {
        setPortraitFrame((prev) => createCenteredFrame(prev.aspectRatio, sensorAspect));
      }
    },
    [sensorAspect]
  );

  const handleToggleLockTarget = useCallback((target: FrameTarget) => {
    if (target === 'LANDSCAPE') {
      setLandscapeFrame((prev) => ({ ...prev, isPositionLocked: !prev.isPositionLocked }));
    } else {
      setPortraitFrame((prev) => ({ ...prev, isPositionLocked: !prev.isPositionLocked }));
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (activeTab !== 'CAMERA' || isSettingsOpen || pendingReview) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (isRecording) stopRecording();
        else handleShutterPress();
      } else if (e.key.toLowerCase() === 'r') {
        handleResetTargetFrame(activeTarget);
      } else if (e.key.toLowerCase() === 'l') {
        handleToggleLockTarget(activeTarget);
      } else if (e.key.toLowerCase() === 'tab') {
        e.preventDefault();
        setActiveTarget((t) => (t === 'PORTRAIT' ? 'LANDSCAPE' : 'PORTRAIT'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    isSettingsOpen,
    pendingReview,
    isRecording,
    stopRecording,
    handleShutterPress,
    activeTarget,
    handleResetTargetFrame,
    handleToggleLockTarget,
  ]);

  const handleUploadCustomMedia = (file: File) => {
    const url = URL.createObjectURL(file);
    const kind = file.type.startsWith('video') ? 'video' : 'image';
    setCustomMedia((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return { url, kind };
    });
    setFeedSource('CUSTOM');
    setActiveTab('CAMERA');
  };

  const handleDeletePair = async (id: string) => {
    setGalleryPairs((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target?.landscape) URL.revokeObjectURL(target.landscape.url);
      if (target?.portrait) URL.revokeObjectURL(target.portrait.url);
      return prev.filter((p) => p.id !== id);
    });
    await deleteCapturePairFromDb(id).catch(() => {});
  };

  const handleClearGallery = async () => {
    galleryPairs.forEach((p) => {
      if (p.landscape) URL.revokeObjectURL(p.landscape.url);
      if (p.portrait) URL.revokeObjectURL(p.portrait.url);
    });
    setGalleryPairs([]);
    await clearAllCapturePairsFromDb().catch(() => {});
    showToast('Cleared all saved dual captures');
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#070709] text-zinc-100">
      <TopControlBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        galleryCount={galleryPairs.length}
        onOpenSettings={() => setIsSettingsOpen(true)}
        feedSource={feedSource}
        onSelectFeedSource={(src) => {
          setFeedSource(src);
          setActiveTab('CAMERA');
        }}
        studioScene={studioScene}
        onSelectStudioScene={setStudioScene}
        onUploadCustomMedia={handleUploadCustomMedia}
        isRecording={isRecording}
      />

      {activeTab === 'CAMERA' ? (
        <main className="flex-1 min-h-0 flex flex-col">
          <ViewfinderStage
            feedSource={feedSource}
            studioScene={studioScene}
            customMedia={customMedia}
            cameraStream={cameraStream}
            cameraError={cameraError}
            isRequestingCamera={isRequestingCamera}
            onRetryCamera={() =>
              startCameraStream(settings.facingMode, settings.resolution, selectedDeviceId)
            }
            onSwitchToStudio={() => setFeedSource('STUDIO')}
            settings={settings}
            landscapeFrame={landscapeFrame}
            portraitFrame={portraitFrame}
            activeTarget={activeTarget}
            onSelectTarget={setActiveTarget}
            onChangeLandscapeFrame={setLandscapeFrame}
            onChangePortraitFrame={setPortraitFrame}
            onResetFrame={handleResetTargetFrame}
            onToggleLockPosition={handleToggleLockTarget}
            focusPoint={focusPoint}
            onSetFocusPoint={(pt) => {
              setFocusPoint(pt);
              window.setTimeout(() => {
                setFocusPoint((cur) =>
                  cur && cur.timestamp === pt.timestamp && !cur.locked ? null : cur
                );
              }, 2600);
            }}
            horizonRollDeg={horizonRollDeg}
            countdownRemaining={countdownRemaining}
            flashPulse={flashPulse}
            isRecording={isRecording}
            isPaused={isPaused}
            recordingElapsedMs={recordingElapsedMs}
            onSensorAspectChange={(asp) => {
              setSensorAspect(asp);
              setPortraitFrame((prev) => switchFrameAspectRatio(prev, prev.aspectRatio, asp));
              setLandscapeFrame((prev) => switchFrameAspectRatio(prev, prev.aspectRatio, asp));
            }}
            sourceRef={liveSourceRef}
          />

          <CaptureDock
            captureMode={captureMode}
            onChangeCaptureMode={setCaptureMode}
            settings={settings}
            onUpdateSettings={updateSettings}
            landscapeFrame={landscapeFrame}
            portraitFrame={portraitFrame}
            activeTarget={activeTarget}
            onSelectTarget={setActiveTarget}
            sensorAspect={sensorAspect}
            onChangeActiveFrame={(next) => {
              if (activeTarget === 'LANDSCAPE') setLandscapeFrame(next);
              else setPortraitFrame(next);
            }}
            onSwitchAspectRatio={(ratio: AspectRatioPreset) => {
              if (activeTarget === 'LANDSCAPE') {
                setLandscapeFrame((prev) => switchFrameAspectRatio(prev, ratio, sensorAspect));
              } else {
                setPortraitFrame((prev) => switchFrameAspectRatio(prev, ratio, sensorAspect));
              }
            }}
            onToggleLockPosition={handleToggleLockTarget}
            onResetFrame={handleResetTargetFrame}
            onShutterPress={handleShutterPress}
            isRecording={isRecording}
            isPaused={isPaused}
            onTogglePauseRecording={togglePauseRecording}
            onStopRecording={stopRecording}
            isCapturing={isCapturing}
            latestPair={galleryPairs[0] || null}
            onOpenGallery={() => setActiveTab('GALLERY')}
            canSwitchFacing={feedSource === 'CAMERA'}
            onSwitchCameraFacing={() => {
              const nextFacing = settings.facingMode === 'environment' ? 'user' : 'environment';
              if (availableCameras.length > 1) {
                const currentTrackId = cameraStream?.getVideoTracks()[0]?.getSettings()?.deviceId;
                const currentIdx = availableCameras.findIndex((c) => c.deviceId === currentTrackId);
                const nextCam = availableCameras[(currentIdx + 1) % availableCameras.length];
                setSelectedDeviceId(nextCam?.deviceId ?? null);
              } else {
                setSelectedDeviceId(null);
              }
              updateSettings({ facingMode: nextFacing });
            }}
          />
        </main>
      ) : (
        <DualGalleryView
          pairs={galleryPairs}
          onDeletePair={handleDeletePair}
          onReturnToCamera={() => setActiveTab('CAMERA')}
        />
      )}

      {pendingReview && (
        <PostCaptureModal
          review={pendingReview}
          onSaveSelection={async (sel, alsoDownload) => {
            const target = pendingReview;
            setPendingReview(null);
            await commitCapturePair(target, sel, alsoDownload);
          }}
          onDiscard={() => {
            URL.revokeObjectURL(pendingReview.landscape.url);
            URL.revokeObjectURL(pendingReview.portrait.url);
            setPendingReview(null);
          }}
        />
      )}

      <SettingsDrawer
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={(patch) => {
          updateSettings(patch);
          if (patch.defaultAspectRatio) {
            setPortraitFrame((prev) =>
              switchFrameAspectRatio(prev, patch.defaultAspectRatio!, sensorAspect)
            );
          }
          if (patch.defaultLandscapeAspectRatio) {
            setLandscapeFrame((prev) =>
              switchFrameAspectRatio(prev, patch.defaultLandscapeAspectRatio!, sensorAspect)
            );
          }
        }}
        onClearGallery={handleClearGallery}
        galleryCount={galleryPairs.length}
      />

      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#18181F] border border-amber-400/30 text-xs font-medium text-amber-200 shadow-xl pointer-events-none">
          {toastMessage}
        </div>
      )}
    </div>
  );
}
