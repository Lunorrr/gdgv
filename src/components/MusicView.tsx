import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Disc3,
  ListMusic,
  Loader2,
  Music2,
  Pause,
  Play,
  Repeat,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ConcaveDomeGrid, type ConcaveDomeItem } from './ConcaveDomeGrid';

export interface MusicCatalogItem {
  id: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  category?: string;
  description: string;
  coverUrl: string;
}

export interface MusicTrackItem {
  index: number;
  title: string;
  length: string;
  audioUrl: string;
}

export interface ResolvedMusicRelease {
  id: string;
  title: string;
  artist: string;
  year: string;
  genre: string;
  coverUrl: string;
  tracks: MusicTrackItem[];
}

const MUSIC_SOURCES = [
  { id: 'popular', label: 'Popular Charts' },
  { id: 'trending', label: 'Full Trending' },
  { id: 'archive', label: 'Archive Albums' },
] as const;

type MusicSourceMode = (typeof MUSIC_SOURCES)[number]['id'];

function toDomeMusicItem(m: MusicCatalogItem): ConcaveDomeItem {
  return {
    id: m.id,
    title: m.title,
    subtitle: m.artist,
    meta: `${m.artist} · ${m.year}`,
    imageUrl: m.coverUrl,
    description: m.description,
  };
}

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function MusicView() {
  const [sourceMode, setSourceMode] = useState<MusicSourceMode>('popular');
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [catalog, setCatalog] = useState<MusicCatalogItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [activeRelease, setActiveRelease] = useState<ResolvedMusicRelease | null>(null);
  const [trackIndex, setTrackIndex] = useState(0);
  const [loadingRelease, setLoadingRelease] = useState(false);
  const [musicError, setMusicError] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [muted, setMuted] = useState(false);
  const [shuffleMode, setShuffleMode] = useState(false);
  const [repeatMode, setRepeatMode] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);
    const params = new URLSearchParams();
    params.set('source', sourceMode);
    if (submittedQuery) params.set('q', submittedQuery);

    fetch(`/api/music/catalog?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; items?: MusicCatalogItem[] } | null) => {
        if (active && data?.ok && Array.isArray(data.items)) {
          setCatalog(data.items);
        }
      })
      .catch(() => {
        // retain prior catalog on transient error
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, [sourceMode, submittedQuery]);

  const currentTrack = activeRelease?.tracks[trackIndex] || null;

  useEffect(() => {
    if (!audioRef.current) return;
    audioRef.current.volume = muted ? 0 : volume;
  }, [volume, muted]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const bars = 28;
    const heights = new Float32Array(bars).fill(0.18);

    const draw = (time: number) => {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const accent =
        getComputedStyle(document.documentElement)
          .getPropertyValue('--lux-accent')
          .trim() || '#ede6da';

      const barGap = 4;
      const barWidth = (w - barGap * (bars - 1)) / bars;

      for (let i = 0; i < bars; i++) {
        const target =
          isPlaying && !reducedMotion
            ? 0.2 +
              0.42 * Math.abs(Math.sin(time * 0.0042 + i * 0.55)) +
              0.35 * Math.abs(Math.cos(time * 0.0068 + i * 0.31))
            : 0.14 + 0.08 * Math.sin(i * 0.45);
        heights[i] += (target - heights[i]) * 0.18;

        const barH = Math.max(4, heights[i] * (h - 4));
        const x = i * (barWidth + barGap);
        const y = h - barH;

        ctx.fillStyle = accent;
        ctx.globalAlpha = isPlaying ? 0.85 : 0.25;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barH, 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (isPlaying && !reducedMotion) {
        rafId = requestAnimationFrame(draw);
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, currentTrack?.audioUrl]);

  const handlePlayRelease = useCallback(async (album: MusicCatalogItem) => {
    setLoadingRelease(true);
    setMusicError(null);
    setIsBuffering(true);

    try {
      const res = await fetch(`/api/music/stream?id=${encodeURIComponent(album.id)}`);
      const data = (await res.json().catch(() => null)) as
        | (ResolvedMusicRelease & { ok?: boolean; error?: string })
        | null;

      if (!res.ok || !data?.ok || !data.tracks?.length) {
        setMusicError(data?.error || 'Unable to load tracks for this release.');
        setIsBuffering(false);
        return;
      }

      setActiveRelease(data);
      setTrackIndex(0);
      setCurrentTime(0);
      setDuration(0);
      setIsPlaying(true);
    } catch {
      setMusicError('Unable to reach audio stream resolver.');
      setIsBuffering(false);
    } finally {
      setLoadingRelease(false);
    }
  }, []);

  const handleStepTrack = useCallback(
    (delta: -1 | 1) => {
      if (!activeRelease || activeRelease.tracks.length === 0) return;
      const total = activeRelease.tracks.length;
      if (total === 1 && catalog.length > 1) {
        // Step through dome catalog cleanly for single-track releases
        const curCatalogIdx = catalog.findIndex((c) => c.id === activeRelease.id);
        const nextIdx =
          shuffleMode
            ? Math.floor(Math.random() * catalog.length)
            : (Math.max(0, curCatalogIdx) + delta + catalog.length) % catalog.length;
        const nextItem = catalog[nextIdx];
        if (nextItem) void handlePlayRelease(nextItem);
        return;
      }

      if (shuffleMode && total > 1) {
        let nextIdx = trackIndex;
        while (nextIdx === trackIndex) {
          nextIdx = Math.floor(Math.random() * total);
        }
        setTrackIndex(nextIdx);
      } else {
        setTrackIndex((prev) => (prev + delta + total) % total);
      }
      setCurrentTime(0);
      setIsPlaying(true);
    },
    [activeRelease, catalog, handlePlayRelease, shuffleMode, trackIndex],
  );

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (isPlaying) {
      void audio.play().catch(() => {
        // autoplay may require gesture
      });
    }
  }, [currentTrack?.audioUrl, isPlaying]);

  const togglePlayPause = () => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    if (audio.paused) {
      void audio.play();
      setIsPlaying(true);
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleSurpriseMusic = () => {
    if (catalog.length === 0) return;
    const pick = catalog[Math.floor(Math.random() * catalog.length)];
    if (pick) void handlePlayRelease(pick);
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(query.trim());
  };

  return (
    <section
      aria-label="Lux Music 3D Discovery"
      className="lux-enter flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col gap-4"
    >
      <audio
        ref={audioRef}
        src={currentTrack?.audioUrl || undefined}
        preload="auto"
        onLoadStart={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onPlaying={() => {
          setIsBuffering(false);
          setIsPlaying(true);
        }}
        onPause={() => setIsPlaying(false)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={() => {
          if (repeatMode && audioRef.current) {
            audioRef.current.currentTime = 0;
            void audioRef.current.play();
          } else {
            handleStepTrack(1);
          }
        }}
      />

      {/* Minimal Floating Music Header + Chart Source Tabs + Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-1">
        <div className="flex items-baseline gap-3">
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F5F3EF]">
            Music Dome
          </h2>
          <span className="text-xs font-mono-tabular text-[#84858D]">
            {catalog.length} {sourceMode === 'popular' ? 'popular chart hits' : sourceMode === 'trending' ? 'full trending tracks' : 'archive releases'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Music catalog sources"
            className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]"
          >
            {MUSIC_SOURCES.map((src) => {
              const active = sourceMode === src.id;
              return (
                <button
                  key={src.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSourceMode(src.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--lux-accent)] text-[var(--lux-accent-fg)] font-semibold'
                      : 'text-[#9E9B94] hover:text-white'
                  }`}
                >
                  {src.label}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleSearch}
            className="lux-search-glow w-full sm:w-[260px] rounded-xl px-3 py-1.5 flex items-center gap-2"
          >
            <Search className="w-3.5 h-3.5 text-[#8E8B84] shrink-0" />
            <label htmlFor="music-search-input" className="sr-only">
              Search songs, artists, or albums
            </label>
            <input
              id="music-search-input"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value.trim() && submittedQuery) {
                  setSubmittedQuery('');
                }
              }}
              placeholder="Search artists, hits, genres..."
              className="w-full bg-transparent text-xs text-[#F5F3EF] placeholder:text-[#787882] focus:outline-none"
            />
            <button
              type="submit"
              className="lux-btn-primary rounded-lg px-2 py-0.5 text-[11px] font-semibold cursor-pointer shrink-0"
            >
              Find
            </button>
          </form>

          <button
            type="button"
            onClick={handleSurpriseMusic}
            disabled={catalog.length === 0 || loadingRelease}
            className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Shuffle Pick</span>
          </button>
        </div>
      </div>

      {musicError && (
        <div role="alert" className="lux-card rounded-xl px-4 py-3 text-xs text-red-400">
          {musicError}
        </div>
      )}

      {/* Active Studio Deck */}
      {activeRelease && currentTrack && (
        <div className="lux-card rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row gap-5 border border-[var(--lux-border-strong)]">
          <div className="flex-1 flex flex-col sm:flex-row gap-4 items-center sm:items-stretch">
            <div className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-2xl overflow-hidden border border-white/[0.14] bg-black shrink-0 shadow-[0_18px_40px_rgba(0,0,0,0.85)]">
              <img
                src={activeRelease.coverUrl}
                alt={activeRelease.title}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-transform duration-500 ${
                  isPlaying ? 'scale-[1.03]' : 'scale-100'
                }`}
              />
              {isBuffering && (
                <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[var(--lux-accent)]" />
                </div>
              )}
            </div>

            <div className="flex-1 w-full flex flex-col justify-between gap-3 min-w-0">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tabular uppercase tracking-[0.12em] text-[var(--lux-accent)]">
                    <Music2 className="w-3 h-3" />
                    <span>
                      Now Playing · {trackIndex + 1} / {activeRelease.tracks.length}
                    </span>
                  </span>
                  <h3 className="text-lg sm:text-xl font-bold text-[#F5F3EF] truncate mt-0.5">
                    {currentTrack.title}
                  </h3>
                  <p className="text-xs text-[#9E9B94] truncate">
                    {activeRelease.artist} — {activeRelease.title}
                  </p>
                </div>

                <canvas
                  ref={canvasRef}
                  width={168}
                  height={40}
                  aria-hidden="true"
                  className="hidden sm:block shrink-0 rounded-lg"
                />
              </div>

              {/* Scrubber Bar */}
              <div className="flex items-center gap-3">
                <span className="font-mono-tabular text-[11px] text-[#9E9B94] w-9 text-right">
                  {formatAudioTime(currentTime)}
                </span>
                <input
                  type="range"
                  aria-label="Seek track position"
                  min={0}
                  max={duration || 100}
                  step={0.5}
                  value={Math.min(currentTime, duration || 100)}
                  onChange={(e) => {
                    const nextSec = Number(e.target.value);
                    setCurrentTime(nextSec);
                    if (audioRef.current) {
                      audioRef.current.currentTime = nextSec;
                    }
                  }}
                  className="lux-slider flex-1"
                />
                <span className="font-mono-tabular text-[11px] text-[#9E9B94] w-9">
                  {formatAudioTime(duration)}
                </span>
              </div>

              {/* Transport Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Toggle shuffle"
                    onClick={() => setShuffleMode((s) => !s)}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                      shuffleMode
                        ? 'border-[var(--lux-accent)] text-[var(--lux-accent)] bg-white/[0.08]'
                        : 'border-white/[0.08] text-[#84858D] hover:text-white'
                    }`}
                  >
                    <Shuffle className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    aria-label="Previous track"
                    onClick={() => handleStepTrack(-1)}
                    className="lux-btn-ghost w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
                  >
                    <SkipBack className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                    onClick={togglePlayPause}
                    className="lux-btn-primary w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    aria-label="Next track"
                    onClick={() => handleStepTrack(1)}
                    className="lux-btn-ghost w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
                  >
                    <SkipForward className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    aria-label="Toggle repeat track"
                    onClick={() => setRepeatMode((r) => !r)}
                    className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                      repeatMode
                        ? 'border-[var(--lux-accent)] text-[var(--lux-accent)] bg-white/[0.08]'
                        : 'border-white/[0.08] text-[#84858D] hover:text-white'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                    onClick={() => setMuted((m) => !m)}
                    className="text-[#9E9B94] hover:text-white cursor-pointer"
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="w-4 h-4" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    aria-label="Audio volume"
                    min={0}
                    max={1}
                    step={0.02}
                    value={muted ? 0 : volume}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setVolume(val);
                      if (val > 0 && muted) setMuted(false);
                    }}
                    className="lux-slider w-24"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Tracklist Queue */}
          <div className="w-full lg:w-[300px] border-t lg:border-t-0 lg:border-l border-white/[0.08] pt-3 lg:pt-0 lg:pl-4 flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-xs text-[#9E9B94]">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#F5F3EF]">
                <ListMusic className="w-3.5 h-3.5 text-[var(--lux-accent)]" />
                <span>Queue</span>
              </span>
              <span className="font-mono-tabular">{activeRelease.tracks.length} tracks</span>
            </div>
            <div className="max-h-[126px] overflow-y-auto pr-1 flex flex-col gap-1">
              {activeRelease.tracks.map((tr, i) => {
                const selected = i === trackIndex;
                return (
                  <button
                    key={`${tr.index}-${tr.title}`}
                    type="button"
                    onClick={() => {
                      setTrackIndex(i);
                      setCurrentTime(0);
                      setIsPlaying(true);
                    }}
                    className={`w-full rounded-xl px-2.5 py-1.5 text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--lux-accent)] text-[var(--lux-accent-fg)] font-semibold'
                        : 'hover:bg-white/[0.06] text-[#D6D2C9]'
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-mono-tabular opacity-70 mr-2">
                        {(i + 1).toString().padStart(2, '0')}
                      </span>
                      {tr.title}
                    </span>
                    {tr.length && (
                      <span className="font-mono-tabular text-[11px] opacity-75 shrink-0">
                        {tr.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3D Inverted Concave Album Cover Dome */}
      {loadingCatalog ? (
        <div className="h-[640px] rounded-3xl border border-white/[0.08] bg-[#040507] flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[var(--lux-accent)]" />
          <span className="text-xs font-mono-tabular text-[#84858D]">
            Loading 3D Music Dome...
          </span>
        </div>
      ) : catalog.length === 0 ? (
        <div className="lux-surface rounded-3xl p-12 text-center flex flex-col items-center gap-3">
          <Disc3 className="w-8 h-8 text-[#787882]" />
          <p className="text-sm text-[#A1A1AA]">
            No songs matched &ldquo;{submittedQuery}&rdquo;.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSubmittedQuery('');
            }}
            className="lux-btn-ghost rounded-xl px-4 py-2 text-xs cursor-pointer"
          >
            Reset Search
          </button>
        </div>
      ) : (
        <ConcaveDomeGrid
          items={catalog.map(toDomeMusicItem)}
          variant="album"
          activeItemId={activeRelease?.id}
          ariaLabel="Interactive 3D Concave Album Art Dome"
          onSelect={(item) => {
            const matched = catalog.find((m) => m.id === item.id);
            if (matched) void handlePlayRelease(matched);
          }}
        />
      )}
    </section>
  );
}
