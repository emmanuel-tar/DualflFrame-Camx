import React, { useRef, useState } from 'react';
import {
  Check,
  Download,
  Pause,
  Play,
  RotateCcw,
  Share2,
  X,
} from 'lucide-react';
import { PendingCaptureReview } from '../types/camera';
import { formatBytes, formatDuration, shareMediaAssets, triggerDownload } from '../utils/mediaStorage';

interface PostCaptureModalProps {
  review: PendingCaptureReview;
  onSaveSelection: (selection: 'BOTH' | 'LANDSCAPE' | 'PORTRAIT', alsoDownload: boolean) => void;
  onDiscard: () => void;
}

export const PostCaptureModal: React.FC<PostCaptureModalProps> = ({
  review,
  onSaveSelection,
  onDiscard,
}) => {
  const landVideoRef = useRef<HTMLVideoElement>(null);
  const portVideoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [shareNote, setShareNote] = useState<string | null>(null);

  const toggleSyncPlay = () => {
    const lv = landVideoRef.current;
    const pv = portVideoRef.current;
    if (!lv || !pv) return;
    if (isPlaying) {
      lv.pause();
      pv.pause();
      setIsPlaying(false);
    } else {
      pv.currentTime = lv.currentTime;
      lv.play().catch(() => {});
      pv.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  const handleShareBoth = async () => {
    const ok = await shareMediaAssets(
      [review.landscape, review.portrait],
      'DualFrame Capture'
    );
    if (!ok) {
      triggerDownload(review.landscape);
      triggerDownload(review.portrait);
      setShareNote('Files downloaded to your device.');
      setTimeout(() => setShareNote(null), 2500);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-6xl max-h-[94vh] bg-[#101014] border border-white/[0.1] rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-white">
              Dual Capture Review
            </h2>
            <p className="text-xs text-zinc-400 font-mono-tabular mt-0.5 truncate">
              {review.type === 'PHOTO' ? 'Photo Pair' : 'Video Pair'} · Aspect {review.aspectRatio}
              {review.durationMs ? ` · ${formatDuration(review.durationMs)}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {review.type === 'VIDEO' && (
              <button
                type="button"
                onClick={toggleSyncPlay}
                className="px-3 py-2 rounded-lg text-xs font-medium bg-white/[0.07] hover:bg-white/[0.12] text-zinc-100 inline-flex items-center gap-1.5 transition-colors"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause Sync' : 'Play Sync'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onDiscard}
              aria-label="Discard and retake"
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Side-by-Side Comparison Area */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Landscape Preview */}
          <div className="lg:col-span-8 flex flex-col bg-[#08080B] border border-white/[0.08] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-zinc-100">Landscape (L)</span>
              <span className="font-mono-tabular text-zinc-400 truncate">
                {review.landscape.filename} · {review.landscape.width}×{review.landscape.height} ·{' '}
                {formatBytes(review.landscape.sizeBytes)}
              </span>
            </div>
            <div className="flex-1 min-h-[220px] flex items-center justify-center p-3 bg-black/40">
              {review.type === 'PHOTO' ? (
                <img
                  src={review.landscape.url}
                  alt="Captured landscape frame"
                  className="max-h-[52vh] w-auto object-contain rounded"
                />
              ) : (
                <video
                  ref={landVideoRef}
                  src={review.landscape.url}
                  autoPlay
                  loop
                  playsInline
                  controls
                  className="max-h-[52vh] w-auto rounded"
                />
              )}
            </div>
          </div>

          {/* Portrait Preview */}
          <div className="lg:col-span-4 flex flex-col bg-[#08080B] border border-amber-400/25 rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between gap-3 text-xs">
              <span className="font-semibold text-amber-300">Portrait (P)</span>
              <span className="font-mono-tabular text-zinc-400 truncate">
                {review.portrait.width}×{review.portrait.height} ·{' '}
                {formatBytes(review.portrait.sizeBytes)}
              </span>
            </div>
            <div className="flex-1 min-h-[220px] flex items-center justify-center p-3 bg-black/40">
              {review.type === 'PHOTO' ? (
                <img
                  src={review.portrait.url}
                  alt="Captured portrait crop"
                  className="max-h-[52vh] w-auto object-contain rounded"
                />
              ) : (
                <video
                  ref={portVideoRef}
                  src={review.portrait.url}
                  autoPlay
                  loop
                  muted
                  playsInline
                  controls
                  className="max-h-[52vh] w-auto rounded"
                />
              )}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-white/[0.08] bg-[#0D0D11] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDiscard}
              className="px-3.5 py-2.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.11] text-zinc-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retake</span>
            </button>
            <button
              type="button"
              onClick={handleShareBoth}
              className="px-3.5 py-2.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.11] text-zinc-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
            {shareNote && <span className="text-xs text-amber-300">{shareNote}</span>}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onSaveSelection('LANDSCAPE', false)}
              className="px-3.5 py-2.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.11] text-zinc-200 transition-colors whitespace-nowrap"
            >
              Save Landscape Only
            </button>
            <button
              type="button"
              onClick={() => onSaveSelection('PORTRAIT', false)}
              className="px-3.5 py-2.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.11] text-zinc-200 transition-colors whitespace-nowrap"
            >
              Save Portrait Only
            </button>
            <button
              type="button"
              onClick={() => onSaveSelection('BOTH', true)}
              className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-white/[0.12] hover:bg-white/[0.18] text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Save & Download Both</span>
            </button>
            <button
              type="button"
              onClick={() => onSaveSelection('BOTH', false)}
              className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-zinc-950 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save Both</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
