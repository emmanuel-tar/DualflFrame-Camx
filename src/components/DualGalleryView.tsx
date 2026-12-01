import React, { useMemo, useRef, useState } from 'react';
import {
  Camera,
  Download,
  Film,
  Pause,
  Play,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { DualCapturePair } from '../types/camera';
import {
  formatBytes,
  formatDuration,
  shareMediaAssets,
  triggerDownload,
} from '../utils/mediaStorage';

interface DualGalleryViewProps {
  pairs: DualCapturePair[];
  onDeletePair: (id: string) => void;
  onReturnToCamera: () => void;
}

export const DualGalleryView: React.FC<DualGalleryViewProps> = ({
  pairs,
  onDeletePair,
  onReturnToCamera,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'PHOTO' | 'VIDEO'>('ALL');
  const [selectedPair, setSelectedPair] = useState<DualCapturePair | null>(null);
  const [isPlayingSync, setIsPlayingSync] = useState(true);
  const landVidRef = useRef<HTMLVideoElement>(null);
  const portVidRef = useRef<HTMLVideoElement>(null);

  const filtered = useMemo(() => {
    if (filter === 'ALL') return pairs;
    return pairs.filter((p) => p.type === filter);
  }, [pairs, filter]);

  const toggleSyncPlay = () => {
    const lv = landVidRef.current;
    const pv = portVidRef.current;
    if (!lv || !pv) return;
    if (isPlayingSync) {
      lv.pause();
      pv.pause();
      setIsPlayingSync(false);
    } else {
      pv.currentTime = lv.currentTime;
      lv.play().catch(() => {});
      pv.play().catch(() => {});
      setIsPlayingSync(true);
    }
  };

  const handleDownloadBoth = (pair: DualCapturePair) => {
    if (pair.landscape) triggerDownload(pair.landscape);
    if (pair.portrait) triggerDownload(pair.portrait);
  };

  const handleSharePair = async (pair: DualCapturePair) => {
    const assets = [pair.landscape, pair.portrait].filter(Boolean) as NonNullable<
      DualCapturePair['landscape']
    >[];
    if (assets.length === 0) return;
    const ok = await shareMediaAssets(assets, 'DualFrame Capture');
    if (!ok) {
      assets.forEach(triggerDownload);
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-[#070709] px-4 sm:px-6 py-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header & Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-white tracking-tight">
              Dual Captures
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              {pairs.length} {pairs.length === 1 ? 'session' : 'sessions'} saved locally on device
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center p-1 rounded-lg bg-[#121216] border border-white/[0.08]">
              {(['ALL', 'PHOTO', 'VIDEO'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                    filter === tab
                      ? 'bg-amber-400 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab === 'ALL' ? 'All' : tab === 'PHOTO' ? 'Photos' : 'Videos'}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onReturnToCamera}
              className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-white/[0.08] hover:bg-white/[0.14] text-white inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Back to Camera</span>
            </button>
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="py-20 text-center space-y-4 border border-dashed border-white/[0.1] rounded-2xl bg-[#0C0C10]">
            <div className="w-12 h-12 rounded-xl bg-white/[0.05] text-zinc-400 flex items-center justify-center mx-auto">
              <Film className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-semibold text-white">
                No dual captures yet
              </h2>
              <p className="text-sm text-zinc-400 max-w-md mx-auto">
                Position your portrait crop inside the viewfinder and press the shutter to save both
                landscape and portrait assets together.
              </p>
            </div>
            <button
              type="button"
              onClick={onReturnToCamera}
              className="px-4 py-2.5 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-zinc-950 transition-colors"
            >
              Open Viewfinder
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filtered.map((pair) => {
              const titleName =
                pair.landscape?.filename || pair.portrait?.filename || `DualFrame_${pair.id}`;
              const totalSize =
                (pair.landscape?.sizeBytes || 0) + (pair.portrait?.sizeBytes || 0);
              const dateLabel = new Date(pair.timestamp).toLocaleString([], {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <article
                  key={pair.id}
                  className="bg-[#111116] border border-white/[0.08] rounded-xl overflow-hidden flex flex-col hover:border-white/20 transition-colors"
                >
                  {/* Side-by-side miniature preview */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlayingSync(true);
                      setSelectedPair(pair);
                    }}
                    className="grid grid-cols-12 gap-2 p-3 bg-[#09090C] text-left group cursor-pointer"
                  >
                    <div className="col-span-8 aspect-video rounded-lg overflow-hidden bg-zinc-950 border border-white/[0.06] flex items-center justify-center">
                      {pair.landscape ? (
                        pair.type === 'PHOTO' ? (
                          <img
                            src={pair.landscape.url}
                            alt="Landscape capture"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                          />
                        ) : (
                          <video
                            src={pair.landscape.url}
                            muted
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        )
                      ) : (
                        <span className="text-[11px] text-zinc-500">Landscape omitted</span>
                      )}
                    </div>

                    <div className="col-span-4 aspect-[9/16] max-h-[126px] mx-auto w-full rounded-lg overflow-hidden bg-zinc-950 border border-amber-400/25 flex items-center justify-center">
                      {pair.portrait ? (
                        pair.type === 'PHOTO' ? (
                          <img
                            src={pair.portrait.url}
                            alt="Portrait capture"
                            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                          />
                        ) : (
                          <video
                            src={pair.portrait.url}
                            muted
                            playsInline
                            className="w-full h-full object-cover"
                          />
                        )
                      ) : (
                        <span className="text-[11px] text-zinc-500">Portrait omitted</span>
                      )}
                    </div>
                  </button>

                  {/* Card Content & Clean Unboxed Metadata */}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-white truncate">{titleName}</h3>
                      <p className="text-xs text-zinc-400 font-mono-tabular mt-1">
                        {pair.type === 'PHOTO' ? 'Photo' : `Video ${formatDuration(pair.durationMs || 0)}`}
                        {' · '}
                        {pair.aspectRatio}
                        {' · '}
                        {formatBytes(totalSize)}
                      </p>
                      <p className="text-xs text-zinc-500 mt-0.5">{dateLabel}</p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] gap-2">
                      <div className="flex items-center gap-1.5">
                        {pair.landscape && (
                          <button
                            type="button"
                            onClick={() => triggerDownload(pair.landscape!)}
                            className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 transition-colors"
                          >
                            Save L
                          </button>
                        )}
                        {pair.portrait && (
                          <button
                            type="button"
                            onClick={() => triggerDownload(pair.portrait!)}
                            className="px-2.5 py-1.5 rounded-md text-xs font-medium bg-amber-400/15 hover:bg-amber-400/25 text-amber-300 transition-colors"
                          >
                            Save P
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleSharePair(pair)}
                          aria-label="Share pair"
                          className="p-2 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.08] transition-colors"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePair(pair.id)}
                          aria-label="Delete pair"
                          className="p-2 rounded-md text-zinc-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Lightbox Dual Inspector Modal */}
      {selectedPair && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-6xl max-h-[92vh] bg-[#101014] border border-white/[0.1] rounded-2xl flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-display text-lg font-semibold text-white truncate">
                  {selectedPair.landscape?.filename || selectedPair.portrait?.filename}
                </h2>
                <p className="text-xs text-zinc-400 font-mono-tabular mt-0.5">
                  {selectedPair.type === 'PHOTO' ? 'Dual Photo' : 'Dual Video'} · Aspect{' '}
                  {selectedPair.aspectRatio}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {selectedPair.type === 'VIDEO' &&
                  selectedPair.landscape &&
                  selectedPair.portrait && (
                    <button
                      type="button"
                      onClick={toggleSyncPlay}
                      className="px-3 py-2 rounded-lg text-xs font-medium bg-white/[0.07] hover:bg-white/[0.12] text-zinc-100 inline-flex items-center gap-1.5"
                    >
                      {isPlayingSync ? (
                        <Pause className="w-3.5 h-3.5" />
                      ) : (
                        <Play className="w-3.5 h-3.5" />
                      )}
                      <span>{isPlayingSync ? 'Pause Sync' : 'Play Sync'}</span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setSelectedPair(null)}
                  className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/[0.08]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
              {selectedPair.landscape && (
                <div
                  className={`${
                    selectedPair.portrait ? 'lg:col-span-8' : 'lg:col-span-12'
                  } flex flex-col bg-[#08080B] border border-white/[0.08] rounded-xl overflow-hidden`}
                >
                  <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between text-xs">
                    <span className="font-semibold text-zinc-100">Landscape (L)</span>
                    <span className="font-mono-tabular text-zinc-400">
                      {selectedPair.landscape.width}×{selectedPair.landscape.height} ·{' '}
                      {formatBytes(selectedPair.landscape.sizeBytes)}
                    </span>
                  </div>
                  <div className="flex-1 flex items-center justify-center p-3">
                    {selectedPair.type === 'PHOTO' ? (
                      <img
                        src={selectedPair.landscape.url}
                        alt="Landscape detail"
                        className="max-h-[54vh] w-auto object-contain rounded"
                      />
                    ) : (
                      <video
                        ref={landVidRef}
                        src={selectedPair.landscape.url}
                        autoPlay
                        loop
                        controls
                        playsInline
                        className="max-h-[54vh] w-auto rounded"
                      />
                    )}
                  </div>
                </div>
              )}

              {selectedPair.portrait && (
                <div
                  className={`${
                    selectedPair.landscape ? 'lg:col-span-4' : 'lg:col-span-12'
                  } flex flex-col bg-[#08080B] border border-amber-400/25 rounded-xl overflow-hidden`}
                >
                  <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between text-xs">
                    <span className="font-semibold text-amber-300">Portrait (P)</span>
                    <span className="font-mono-tabular text-zinc-400">
                      {selectedPair.portrait.width}×{selectedPair.portrait.height} ·{' '}
                      {formatBytes(selectedPair.portrait.sizeBytes)}
                    </span>
                  </div>
                  <div className="flex-1 flex items-center justify-center p-3">
                    {selectedPair.type === 'PHOTO' ? (
                      <img
                        src={selectedPair.portrait.url}
                        alt="Portrait detail"
                        className="max-h-[54vh] w-auto object-contain rounded"
                      />
                    ) : (
                      <video
                        ref={portVidRef}
                        src={selectedPair.portrait.url}
                        autoPlay
                        loop
                        muted
                        controls
                        playsInline
                        className="max-h-[54vh] w-auto rounded"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-white/[0.08] bg-[#0D0D11] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  const id = selectedPair.id;
                  setSelectedPair(null);
                  onDeletePair(id);
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-red-400 hover:bg-red-500/10 inline-flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Capture</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSharePair(selectedPair)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 inline-flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadBoth(selectedPair)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-zinc-950 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download All</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
