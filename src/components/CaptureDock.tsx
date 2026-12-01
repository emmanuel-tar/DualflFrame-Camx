import React, { useState } from 'react';
import {
  Camera,
  Flashlight,
  Grid3X3,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Sun,
  SwitchCamera,
  Timer,
  Unlock,
  Video,
  ZoomIn,
} from 'lucide-react';
import {
  AspectRatioPreset,
  CameraSettings,
  CaptureType,
  CropFrame,
  DualCapturePair,
  FlashMode,
  FrameTarget,
  GridMode,
  LandscapeAspectRatioPreset,
  PortraitAspectRatioPreset,
  ResolutionPreset,
  WhiteBalancePreset,
} from '../types/camera';
import { clamp, scaleCropFrameAroundCenter } from '../utils/framing';

interface CaptureDockProps {
  captureMode: CaptureType;
  onChangeCaptureMode: (mode: CaptureType) => void;
  settings: CameraSettings;
  onUpdateSettings: (patch: Partial<CameraSettings>) => void;
  landscapeFrame: CropFrame;
  portraitFrame: CropFrame;
  activeTarget: FrameTarget;
  onSelectTarget: (target: FrameTarget) => void;
  sensorAspect: number;
  onChangeActiveFrame: (next: CropFrame) => void;
  onSwitchAspectRatio: (ratio: AspectRatioPreset) => void;
  onToggleLockPosition: (target: FrameTarget) => void;
  onResetFrame: (target: FrameTarget) => void;
  onShutterPress: () => void;
  isRecording: boolean;
  isPaused: boolean;
  onTogglePauseRecording: () => void;
  onStopRecording: () => void;
  isCapturing: boolean;
  latestPair: DualCapturePair | null;
  onOpenGallery: () => void;
  onSwitchCameraFacing: () => void;
  canSwitchFacing: boolean;
}

const PORTRAIT_ASPECT_OPTIONS: { value: PortraitAspectRatioPreset; label: string }[] = [
  { value: '9:16', label: '9:16' },
  { value: '4:5', label: '4:5' },
  { value: '3:4', label: '3:4' },
  { value: '1:1', label: '1:1' },
  { value: 'FREE', label: 'Free' },
];

const LANDSCAPE_ASPECT_OPTIONS: { value: LandscapeAspectRatioPreset; label: string }[] = [
  { value: '16:9', label: '16:9' },
  { value: '3:2', label: '3:2' },
  { value: '4:3', label: '4:3' },
  { value: '21:9', label: '21:9' },
  { value: 'FULL', label: 'Full' },
  { value: 'FREE', label: 'Free' },
];

export const CaptureDock: React.FC<CaptureDockProps> = ({
  captureMode,
  onChangeCaptureMode,
  settings,
  onUpdateSettings,
  landscapeFrame,
  portraitFrame,
  activeTarget,
  onSelectTarget,
  sensorAspect,
  onChangeActiveFrame,
  onSwitchAspectRatio,
  onToggleLockPosition,
  onResetFrame,
  onShutterPress,
  isRecording,
  isPaused,
  onTogglePauseRecording,
  onStopRecording,
  isCapturing,
  latestPair,
  onOpenGallery,
  onSwitchCameraFacing,
  canSwitchFacing,
}) => {
  const [activeProDrawer, setActiveProDrawer] = useState<'NONE' | 'EV_WB' | 'ZOOM' | 'FRAME'>('NONE');

  const activeFrame = activeTarget === 'LANDSCAPE' ? landscapeFrame : portraitFrame;
  const aspectOptions =
    activeTarget === 'LANDSCAPE' ? LANDSCAPE_ASPECT_OPTIONS : PORTRAIT_ASPECT_OPTIONS;

  const cycleFlash = () => {
    const order: FlashMode[] = ['AUTO', 'ON', 'OFF'];
    const next = order[(order.indexOf(settings.flashMode) + 1) % order.length];
    onUpdateSettings({ flashMode: next });
  };

  const cycleTimer = () => {
    const order: (0 | 3 | 5 | 10)[] = [0, 3, 5, 10];
    const next = order[(order.indexOf(settings.timerSeconds) + 1) % order.length];
    onUpdateSettings({ timerSeconds: next });
  };

  const cycleGrid = () => {
    const order: GridMode[] = ['THIRDS', 'GOLDEN', 'CROSSHAIR', 'NONE'];
    const next = order[(order.indexOf(settings.gridMode) + 1) % order.length];
    onUpdateSettings({ gridMode: next });
  };

  const cycleResolution = () => {
    const order: ResolutionPreset[] = ['4K', '1080p', '720p'];
    const next = order[(order.indexOf(settings.resolution) + 1) % order.length];
    onUpdateSettings({ resolution: next });
  };

  return (
    <footer className="w-full bg-[#0B0B0E] border-t border-white/[0.08] shrink-0 z-20">
      {/* Expandable Pro Exposure / White Balance / Zoom / Frame Tray */}
      {activeProDrawer !== 'NONE' && (
        <div className="border-b border-white/[0.08] bg-[#111116] px-4 sm:px-6 py-3">
          {activeProDrawer === 'EV_WB' && (
            <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-[220px] flex-1">
                <span className="text-xs font-medium text-zinc-400 whitespace-nowrap">
                  Exposure (EV)
                </span>
                <input
                  type="range"
                  min={-2}
                  max={2}
                  step={0.2}
                  value={settings.exposureEv}
                  onChange={(e) => onUpdateSettings({ exposureEv: parseFloat(e.target.value) })}
                  className="camera-slider flex-1"
                />
                <span className="font-mono-tabular text-xs text-amber-300 w-12 text-right">
                  {settings.exposureEv > 0 ? '+' : ''}
                  {settings.exposureEv.toFixed(1)}
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ exposureEv: 0 })}
                  className="text-[11px] text-zinc-400 hover:text-white px-2 py-1 rounded bg-white/5"
                >
                  Reset
                </button>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto">
                <span className="text-xs font-medium text-zinc-400 whitespace-nowrap mr-1">
                  White Balance
                </span>
                {(['AUTO', 'DAYLIGHT', 'CLOUDY', 'TUNGSTEN', 'FLUORESCENT'] as WhiteBalancePreset[]).map(
                  (wb) => (
                    <button
                      key={wb}
                      type="button"
                      onClick={() => onUpdateSettings({ whiteBalance: wb })}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                        settings.whiteBalance === wb
                          ? 'bg-amber-400 text-zinc-950'
                          : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                      }`}
                    >
                      {wb === 'AUTO'
                        ? 'Auto'
                        : wb === 'DAYLIGHT'
                        ? '5500K Day'
                        : wb === 'CLOUDY'
                        ? '6500K Cloud'
                        : wb === 'TUNGSTEN'
                        ? '3200K Warm'
                        : '4200K Fluor'}
                    </button>
                  )
                )}
              </div>
            </div>
          )}

          {activeProDrawer === 'ZOOM' && (
            <div className="max-w-4xl mx-auto flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 flex-1 min-w-[220px]">
                <span className="text-xs font-medium text-zinc-400 whitespace-nowrap">
                  Digital Zoom
                </span>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.1}
                  value={settings.zoom}
                  onChange={(e) => onUpdateSettings({ zoom: parseFloat(e.target.value) })}
                  className="camera-slider flex-1"
                />
                <span className="font-mono-tabular text-xs text-amber-300 w-10 text-right">
                  {settings.zoom.toFixed(1)}×
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                {[1, 1.5, 2, 3, 4].map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => onUpdateSettings({ zoom: z })}
                    className={`px-2.5 py-1 rounded-md font-mono-tabular text-xs font-medium transition-colors ${
                      Math.abs(settings.zoom - z) < 0.08
                        ? 'bg-amber-400 text-zinc-950'
                        : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
                    }`}
                  >
                    {z}×
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeProDrawer === 'FRAME' && (
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-4">
              {/* Target Frame Selector */}
              <div className="flex items-center p-1 rounded-lg bg-white/[0.06] border border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => onSelectTarget('PORTRAIT')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTarget === 'PORTRAIT'
                      ? 'bg-amber-400 text-zinc-950'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  Portrait (P)
                </button>
                <button
                  type="button"
                  onClick={() => onSelectTarget('LANDSCAPE')}
                  className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeTarget === 'LANDSCAPE'
                      ? 'bg-sky-400 text-zinc-950'
                      : 'text-zinc-300 hover:text-white'
                  }`}
                >
                  Landscape (L)
                </button>
              </div>

              <div className="flex items-center gap-3 min-w-[160px] flex-1">
                <span className="text-xs font-medium text-zinc-400 whitespace-nowrap">
                  Size
                </span>
                <input
                  type="range"
                  min={0.22}
                  max={0.98}
                  step={0.01}
                  disabled={activeFrame.isPositionLocked || (isRecording && settings.lockFrameWhileRecording)}
                  value={activeFrame.height}
                  onChange={(e) => {
                    const targetH = parseFloat(e.target.value);
                    const factor = targetH / Math.max(0.05, activeFrame.height);
                    onChangeActiveFrame(
                      scaleCropFrameAroundCenter(activeFrame, factor, sensorAspect)
                    );
                  }}
                  className="camera-slider flex-1"
                />
                <span className="font-mono-tabular text-xs text-zinc-200 w-10 text-right">
                  {Math.round(activeFrame.height * 100)}%
                </span>
              </div>

              <div className="flex items-center gap-3 min-w-[140px] flex-1">
                <span className="text-xs font-medium text-zinc-400 whitespace-nowrap">
                  Pos X
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.005, 1 - activeFrame.width)}
                  step={0.005}
                  disabled={
                    activeFrame.width >= 0.999 ||
                    activeFrame.isPositionLocked ||
                    (isRecording && settings.lockFrameWhileRecording)
                  }
                  value={activeFrame.left}
                  onChange={(e) =>
                    onChangeActiveFrame({
                      ...activeFrame,
                      left: clamp(parseFloat(e.target.value), 0, 1 - activeFrame.width),
                    })
                  }
                  className="camera-slider flex-1"
                />
              </div>

              <div className="flex items-center gap-3 min-w-[140px] flex-1">
                <span className="text-xs font-medium text-zinc-400 whitespace-nowrap">
                  Pos Y
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0.005, 1 - activeFrame.height)}
                  step={0.005}
                  disabled={
                    activeFrame.height >= 0.999 ||
                    activeFrame.isPositionLocked ||
                    (isRecording && settings.lockFrameWhileRecording)
                  }
                  value={activeFrame.top}
                  onChange={(e) =>
                    onChangeActiveFrame({
                      ...activeFrame,
                      top: clamp(parseFloat(e.target.value), 0, 1 - activeFrame.height),
                    })
                  }
                  className="camera-slider flex-1"
                />
              </div>

              <button
                type="button"
                disabled={
                  activeFrame.aspectRatio === 'FREE' ||
                  activeFrame.aspectRatio === 'FULL' ||
                  activeFrame.isPositionLocked
                }
                onClick={() =>
                  onChangeActiveFrame({
                    ...activeFrame,
                    isAspectLocked: !activeFrame.isAspectLocked,
                  })
                }
                className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                  activeFrame.isAspectLocked
                    ? 'bg-amber-400 text-zinc-950 font-semibold'
                    : 'bg-white/[0.08] text-zinc-200'
                } disabled:opacity-40`}
              >
                {activeFrame.isAspectLocked ? 'Aspect Locked' : 'Free Resize'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Pro Controls Strip */}
      <div className="border-b border-white/[0.06] px-3 sm:px-6 py-2 flex items-center justify-between gap-3 overflow-x-auto">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <ProControlBtn
            onClick={cycleFlash}
            disabled={isRecording}
            active={settings.flashMode !== 'OFF'}
            icon={<Flashlight className="w-3.5 h-3.5" />}
            label={`Flash: ${settings.flashMode}`}
          />
          <ProControlBtn
            onClick={cycleTimer}
            disabled={isRecording || captureMode === 'VIDEO'}
            active={settings.timerSeconds > 0}
            icon={<Timer className="w-3.5 h-3.5" />}
            label={settings.timerSeconds === 0 ? 'Timer Off' : `${settings.timerSeconds}s`}
          />
          <ProControlBtn
            onClick={cycleGrid}
            active={settings.gridMode !== 'NONE'}
            icon={<Grid3X3 className="w-3.5 h-3.5" />}
            label={`Grid: ${
              settings.gridMode === 'THIRDS'
                ? '3rds'
                : settings.gridMode === 'GOLDEN'
                ? 'Golden'
                : settings.gridMode === 'CROSSHAIR'
                ? 'Cross'
                : 'Off'
            }`}
          />
          <ProControlBtn
            onClick={cycleResolution}
            disabled={isRecording}
            active
            label={`${settings.resolution} · ${settings.videoFps}fps`}
          />
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <ProControlBtn
            onClick={() => setActiveProDrawer((d) => (d === 'FRAME' ? 'NONE' : 'FRAME'))}
            active={activeProDrawer === 'FRAME'}
            icon={<Maximize2 className="w-3.5 h-3.5" />}
            label={`Adjust ${activeTarget === 'LANDSCAPE' ? 'L' : 'P'}`}
          />
          <ProControlBtn
            onClick={() => setActiveProDrawer((d) => (d === 'EV_WB' ? 'NONE' : 'EV_WB'))}
            active={
              activeProDrawer === 'EV_WB' ||
              settings.exposureEv !== 0 ||
              settings.whiteBalance !== 'AUTO'
            }
            icon={<Sun className="w-3.5 h-3.5" />}
            label={`EV ${settings.exposureEv >= 0 ? '+' : ''}${settings.exposureEv.toFixed(1)}`}
          />
          <ProControlBtn
            onClick={() => setActiveProDrawer((d) => (d === 'ZOOM' ? 'NONE' : 'ZOOM'))}
            active={activeProDrawer === 'ZOOM' || settings.zoom > 1.05}
            icon={<ZoomIn className="w-3.5 h-3.5" />}
            label={`${settings.zoom.toFixed(1)}×`}
          />
          {canSwitchFacing && (
            <ProControlBtn
              onClick={onSwitchCameraFacing}
              disabled={isRecording}
              icon={<SwitchCamera className="w-3.5 h-3.5" />}
              label={settings.facingMode === 'environment' ? 'Rear' : 'Front'}
            />
          )}
        </div>
      </div>

      {/* Main Thumb-Zone Capture Deck */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-4">
        {/* Left: Recent Dual Pair Thumbnail + Active Frame Lock/Reset */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenGallery}
            disabled={isRecording}
            aria-label="Open dual gallery"
            className="relative w-12 h-12 rounded-xl overflow-hidden bg-zinc-900 border border-white/15 hover:border-amber-400 transition-colors flex items-center justify-center shrink-0 disabled:opacity-40"
          >
            {latestPair?.landscape && latestPair.type === 'PHOTO' ? (
              <img
                src={latestPair.landscape.url}
                alt="Latest dual capture"
                className="w-full h-full object-cover"
              />
            ) : latestPair?.portrait && latestPair.type === 'PHOTO' ? (
              <img
                src={latestPair.portrait.url}
                alt="Latest portrait capture"
                className="w-full h-full object-cover"
              />
            ) : (
              <ImageIcon className="w-5 h-5 text-zinc-400" />
            )}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleLockPosition(activeTarget)}
              disabled={isRecording && settings.lockFrameWhileRecording}
              title={`Lock or unlock ${activeTarget.toLowerCase()} frame`}
              className={`min-h-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap ${
                activeFrame.isPositionLocked
                  ? 'bg-amber-400/15 text-amber-300 border-amber-400/40'
                  : 'bg-white/[0.05] text-zinc-300 border-white/[0.08] hover:bg-white/[0.1]'
              }`}
            >
              {activeFrame.isPositionLocked ? (
                <Lock className="w-3.5 h-3.5" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {activeFrame.isPositionLocked
                  ? `Locked ${activeTarget === 'LANDSCAPE' ? 'L' : 'P'}`
                  : `Lock ${activeTarget === 'LANDSCAPE' ? 'L' : 'P'}`}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onResetFrame(activeTarget)}
              disabled={activeFrame.isPositionLocked || (isRecording && settings.lockFrameWhileRecording)}
              title="Center and reset active frame"
              className="min-h-[40px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.08] transition-colors whitespace-nowrap disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Center</span>
            </button>
          </div>
        </div>

        {/* Center: Primary Dual Shutter / Record Controls */}
        <div className="flex items-center gap-4">
          <div className="flex items-center p-1 rounded-xl bg-white/[0.06] border border-white/[0.08]">
            <button
              type="button"
              disabled={isRecording}
              onClick={() => onChangeCaptureMode('PHOTO')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                captureMode === 'PHOTO'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              } disabled:opacity-40`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Photo</span>
            </button>
            <button
              type="button"
              disabled={isRecording}
              onClick={() => onChangeCaptureMode('VIDEO')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                captureMode === 'VIDEO'
                  ? 'bg-red-500 text-white'
                  : 'text-zinc-400 hover:text-white'
              } disabled:opacity-40`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Video</span>
            </button>
          </div>

          {!isRecording ? (
            <button
              type="button"
              onClick={onShutterPress}
              disabled={isCapturing}
              aria-label={captureMode === 'PHOTO' ? 'Capture dual photo' : 'Start dual video recording'}
              className="w-16 h-16 rounded-full p-1 border-[3px] border-white/90 hover:border-amber-300 active:scale-95 transition-all flex items-center justify-center shrink-0 disabled:opacity-50"
            >
              <span
                className={`block transition-all ${
                  captureMode === 'PHOTO'
                    ? 'w-12 h-12 rounded-full bg-white'
                    : 'w-11 h-11 rounded-full bg-red-500'
                }`}
              />
            </button>
          ) : (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onTogglePauseRecording}
                aria-label={isPaused ? 'Resume recording' : 'Pause recording'}
                className="w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 flex items-center justify-center text-white transition-colors"
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onStopRecording}
                aria-label="Stop dual video recording"
                className="w-16 h-16 rounded-full p-1 border-[3px] border-red-400 active:scale-95 transition-all flex items-center justify-center shrink-0"
              >
                <Square className="w-6 h-6 fill-red-500 text-red-500" />
              </button>
            </div>
          )}
        </div>

        {/* Right: Active Sensor Target Switcher (P / L) + Aspect Presets */}
        <div className="flex items-center gap-2 overflow-x-auto">
          <div className="flex items-center p-1 rounded-xl bg-white/[0.06] border border-white/[0.08] shrink-0">
            <button
              type="button"
              onClick={() => onSelectTarget('PORTRAIT')}
              className={`min-h-[34px] px-2.5 rounded-lg font-mono-tabular text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTarget === 'PORTRAIT'
                  ? 'bg-amber-400 text-zinc-950'
                  : 'text-amber-300/80 hover:text-amber-200'
              }`}
            >
              P Frame
            </button>
            <button
              type="button"
              onClick={() => onSelectTarget('LANDSCAPE')}
              className={`min-h-[34px] px-2.5 rounded-lg font-mono-tabular text-xs font-semibold transition-colors whitespace-nowrap ${
                activeTarget === 'LANDSCAPE'
                  ? 'bg-sky-400 text-zinc-950'
                  : 'text-sky-300/80 hover:text-sky-200'
              }`}
            >
              L Frame
            </button>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.06] border border-white/[0.08] overflow-x-auto">
            {aspectOptions.map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={isRecording && settings.lockFrameWhileRecording}
                onClick={() => onSwitchAspectRatio(opt.value)}
                className={`min-h-[34px] px-2.5 rounded-lg font-mono-tabular text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeFrame.aspectRatio === opt.value
                    ? activeTarget === 'LANDSCAPE'
                      ? 'bg-sky-400 text-zinc-950 font-semibold'
                      : 'bg-amber-400 text-zinc-950 font-semibold'
                    : 'text-zinc-300 hover:text-white hover:bg-white/[0.06]'
                } disabled:opacity-40`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
};

const ProControlBtn: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  icon?: React.ReactNode;
  label: string;
}> = ({ onClick, disabled, active, icon, label }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 ${
      active
        ? 'bg-white/[0.1] text-zinc-100 border-white/15'
        : 'bg-transparent text-zinc-400 border-transparent hover:bg-white/[0.06] hover:text-zinc-200'
    }`}
  >
    {icon}
    <span className="font-mono-tabular">{label}</span>
  </button>
);
