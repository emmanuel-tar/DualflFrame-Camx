import React, { useRef } from 'react';
import { Camera, Film, FolderUp, SlidersHorizontal } from 'lucide-react';
import { FeedSource, StudioSceneId } from '../types/camera';

interface TopControlBarProps {
  activeTab: 'CAMERA' | 'GALLERY';
  onTabChange: (tab: 'CAMERA' | 'GALLERY') => void;
  galleryCount: number;
  onOpenSettings: () => void;
  feedSource: FeedSource;
  onSelectFeedSource: (source: FeedSource) => void;
  studioScene: StudioSceneId;
  onSelectStudioScene: (scene: StudioSceneId) => void;
  onUploadCustomMedia: (file: File) => void;
  isRecording: boolean;
}

export const TopControlBar: React.FC<TopControlBarProps> = ({
  activeTab,
  onTabChange,
  galleryCount,
  onOpenSettings,
  feedSource,
  onSelectFeedSource,
  studioScene,
  onSelectStudioScene,
  onUploadCustomMedia,
  isRecording,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <header className="w-full bg-[#0B0B0E]/95 backdrop-blur-md border-b border-white/[0.08] px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8 shrink-0 z-30">
      {/* Zone 1: Single-line Brand Wordmark */}
      <button
        type="button"
        onClick={() => onTabChange('CAMERA')}
        className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-md px-1"
      >
        DualFrame
      </button>

      {/* Zone 2: Clean Single-Line Navigation Links */}
      <nav className="flex items-center gap-4 sm:gap-7 text-sm font-medium">
        <button
          type="button"
          onClick={() => onTabChange('CAMERA')}
          className={`py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
            activeTab === 'CAMERA'
              ? 'text-white border-amber-400'
              : 'text-zinc-400 border-transparent hover:text-zinc-100'
          }`}
        >
          Viewfinder
        </button>
        <button
          type="button"
          onClick={() => onTabChange('GALLERY')}
          className={`py-1.5 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
            activeTab === 'GALLERY'
              ? 'text-white border-amber-400'
              : 'text-zinc-400 border-transparent hover:text-zinc-100'
          }`}
        >
          Gallery{galleryCount > 0 ? ` (${galleryCount})` : ''}
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          disabled={isRecording}
          className="py-1.5 whitespace-nowrap shrink-0 text-zinc-400 hover:text-zinc-100 transition-colors border-b-2 border-transparent disabled:opacity-40 flex items-center gap-1.5"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Settings</span>
        </button>
      </nav>

      {/* Zone 3: Primary Source Control */}
      <div className="flex items-center gap-2 shrink-0">
        {feedSource === 'STUDIO' && (
          <select
            aria-label="Studio sample scene"
            value={studioScene}
            disabled={isRecording}
            onChange={(e) => onSelectStudioScene(e.target.value as StudioSceneId)}
            className="hidden md:block bg-[#16161B] text-zinc-200 text-xs font-medium border border-white/10 rounded-lg px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-amber-400 disabled:opacity-40"
          >
            <option value="atrium">Scene: Museum Atrium</option>
            <option value="street">Scene: Golden Hour Street</option>
            <option value="atelier">Scene: Design Atelier</option>
          </select>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUploadCustomMedia(file);
            e.target.value = '';
          }}
        />

        <button
          type="button"
          disabled={isRecording}
          onClick={() => fileInputRef.current?.click()}
          title="Load custom photo or video into viewfinder"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.11] text-zinc-200 border border-white/[0.08] transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
        >
          <FolderUp className="w-3.5 h-3.5" />
          <span>Import Media</span>
        </button>

        <button
          type="button"
          disabled={isRecording}
          onClick={() => onSelectFeedSource(feedSource === 'CAMERA' ? 'STUDIO' : 'CAMERA')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-zinc-950 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
        >
          {feedSource === 'CAMERA' ? (
            <>
              <Film className="w-3.5 h-3.5" />
              <span>Studio Feed</span>
            </>
          ) : (
            <>
              <Camera className="w-3.5 h-3.5" />
              <span>Use Camera</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
};
