import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import {
  CameraSettings,
  LandscapeAspectRatioPreset,
  PortraitAspectRatioPreset,
  ResolutionPreset,
  SaveBehavior,
} from '../types/camera';
import { formatBytes } from '../utils/mediaStorage';

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  settings: CameraSettings;
  onUpdateSettings: (patch: Partial<CameraSettings>) => void;
  onClearGallery: () => void;
  galleryCount: number;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onClearGallery,
  galleryCount,
}) => {
  const [storageInfo, setStorageInfo] = useState<{ usage: number; quota: number } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!isOpen) {
      setConfirmClear(false);
      return;
    }
    if (navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          setStorageInfo({
            usage: est.usage || 0,
            quota: est.quota || 0,
          });
        })
        .catch(() => {});
    }
  }, [isOpen, galleryCount]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-md h-full bg-[#101014] border-l border-white/[0.1] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Camera Settings</h2>
            <p className="text-xs text-zinc-400">Dual-output framing, quality, and storage</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Settings List */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Output & Quality */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-zinc-400 tracking-wide">
              Output & Quality
            </h3>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-zinc-200">
                Save Behavior After Capture
              </label>
              <select
                value={settings.saveBehavior}
                onChange={(e) =>
                  onUpdateSettings({ saveBehavior: e.target.value as SaveBehavior })
                }
                className="w-full bg-[#18181E] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
              >
                <option value="ASK">Ask every time (Dual Review)</option>
                <option value="BOTH">Always save both (L + P)</option>
                <option value="LANDSCAPE_ONLY">Landscape only</option>
                <option value="PORTRAIT_ONLY">Portrait only</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="block text-sm font-medium text-zinc-200">
                  Resolution
                </label>
                <select
                  value={settings.resolution}
                  onChange={(e) =>
                    onUpdateSettings({ resolution: e.target.value as ResolutionPreset })
                  }
                  className="w-full bg-[#18181E] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  <option value="4K">4K UHD (3840×2160)</option>
                  <option value="1080p">1080p FHD</option>
                  <option value="720p">720p HD</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-zinc-200">
                  Video Frame Rate
                </label>
                <select
                  value={settings.videoFps}
                  onChange={(e) =>
                    onUpdateSettings({ videoFps: Number(e.target.value) as 30 | 60 })
                  }
                  className="w-full bg-[#18181E] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  <option value={30}>30 fps (Balanced)</option>
                  <option value={60}>60 fps (Smooth)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <label className="block text-sm font-medium text-zinc-200">
                  Default Portrait Ratio
                </label>
                <select
                  value={settings.defaultAspectRatio}
                  onChange={(e) =>
                    onUpdateSettings({
                      defaultAspectRatio: e.target.value as PortraitAspectRatioPreset,
                    })
                  }
                  className="w-full bg-[#18181E] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  <option value="9:16">9:16 (Vertical)</option>
                  <option value="4:5">4:5 (Editorial)</option>
                  <option value="3:4">3:4 (Classic)</option>
                  <option value="1:1">1:1 (Square)</option>
                  <option value="FREE">Freeform</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-zinc-200">
                  Default Landscape Ratio
                </label>
                <select
                  value={settings.defaultLandscapeAspectRatio}
                  onChange={(e) =>
                    onUpdateSettings({
                      defaultLandscapeAspectRatio: e.target.value as LandscapeAspectRatioPreset,
                    })
                  }
                  className="w-full bg-[#18181E] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-sky-400"
                >
                  <option value="16:9">16:9 (Widescreen)</option>
                  <option value="3:2">3:2 (35mm Full)</option>
                  <option value="4:3">4:3 (Medium)</option>
                  <option value="21:9">21:9 (Cinema)</option>
                  <option value="FULL">Full Sensor</option>
                  <option value="FREE">Freeform</option>
                </select>
              </div>
            </div>
          </section>

          <hr className="border-white/[0.08]" />

          {/* Framing & Viewfinder */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-zinc-400 tracking-wide">
              Viewfinder & Framing
            </h3>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-zinc-200">Outside Mask Dimming</span>
                <span className="font-mono-tabular text-xs text-amber-300">
                  {Math.round(settings.maskOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={0.85}
                step={0.05}
                value={settings.maskOpacity}
                onChange={(e) =>
                  onUpdateSettings({ maskOpacity: parseFloat(e.target.value) })
                }
                className="camera-slider w-full"
              />
            </div>

            <ToggleRow
              label="Snap portrait frame to center & thirds"
              checked={settings.snapToGuides}
              onChange={(v) => onUpdateSettings({ snapToGuides: v })}
            />
            <ToggleRow
              label="Show composition grid inside portrait frame"
              checked={settings.showGridInPortrait}
              onChange={(v) => onUpdateSettings({ showGridInPortrait: v })}
            />
            <ToggleRow
              label="Show live Portrait Monitor PiP"
              checked={settings.showPortraitMonitor}
              onChange={(v) => onUpdateSettings({ showPortraitMonitor: v })}
            />
            <ToggleRow
              label="Show horizon level indicator"
              checked={settings.showHorizonLevel}
              onChange={(v) => onUpdateSettings({ showHorizonLevel: v })}
            />
            <ToggleRow
              label="Lock portrait framing during video recording"
              checked={settings.lockFrameWhileRecording}
              onChange={(v) => onUpdateSettings({ lockFrameWhileRecording: v })}
            />
          </section>

          <hr className="border-white/[0.08]" />

          {/* Camera & Audio */}
          <section className="space-y-4">
            <h3 className="text-xs font-semibold text-zinc-400 tracking-wide">
              Hardware & Feedback
            </h3>

            <ToggleRow
              label="Mirror front-facing camera output"
              checked={settings.mirrorFrontCamera}
              onChange={(v) => onUpdateSettings({ mirrorFrontCamera: v })}
            />
            <ToggleRow
              label="Shutter & countdown audio cues"
              checked={settings.shutterSound}
              onChange={(v) => onUpdateSettings({ shutterSound: v })}
            />
          </section>

          <hr className="border-white/[0.08]" />

          {/* Local Storage */}
          <section className="space-y-3 pb-4">
            <h3 className="text-xs font-semibold text-zinc-400 tracking-wide">
              Device Storage
            </h3>
            {storageInfo && (
              <p className="text-xs text-zinc-400 font-mono-tabular">
                Using {formatBytes(storageInfo.usage)} of {formatBytes(storageInfo.quota)} browser
                storage ({galleryCount} saved pairs)
              </p>
            )}

            {!confirmClear ? (
              <button
                type="button"
                disabled={galleryCount === 0}
                onClick={() => setConfirmClear(true)}
                className="w-full px-4 py-2.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-red-500/15 hover:text-red-300 text-zinc-300 border border-white/[0.08] inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear All Saved Dual Captures</span>
              </button>
            ) : (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 space-y-2.5">
                <p className="text-xs text-red-200">
                  Remove all {galleryCount} dual capture pairs from local storage?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClearGallery();
                      setConfirmClear(false);
                    }}
                    className="flex-1 py-2 rounded-lg text-xs font-semibold bg-red-500 hover:bg-red-400 text-white"
                  >
                    Confirm Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="flex-1 py-2 rounded-lg text-xs font-medium bg-white/10 text-zinc-200"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

const ToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="w-full flex items-center justify-between gap-4 py-1 text-left group"
  >
    <span className="text-sm text-zinc-200 group-hover:text-white transition-colors">{label}</span>
    <span
      className={`w-10 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
        checked ? 'bg-amber-400' : 'bg-white/15'
      }`}
    >
      <span
        className={`block w-5 h-5 rounded-full bg-zinc-950 transition-transform duration-150 ${
          checked ? 'translate-x-4' : 'translate-x-0'
        }`}
      />
    </span>
  </button>
);
