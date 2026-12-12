import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ExternalLink,
  EyeOff,
  Film,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Server,
  Shuffle,
  Star,
  Tv,
  X,
} from 'lucide-react';
import {
  VIDEO_EMBED_SERVERS,
  buildServerTargetUrl,
  type VideoServerSource,
} from '../utils/mediaServers';
import { launchInAboutBlank } from '../utils/proxyEngine';
import { ConcaveDomeGrid, type ConcaveDomeItem } from './ConcaveDomeGrid';
import { ServerDropdown } from './ServerDropdown';

export interface DiscoverMovieItem {
  id: string;
  imdbId: string;
  tmdbId: string;
  title: string;
  year: string;
  rating: string;
  runtime: string;
  genres: string[];
  genre: string;
  description: string;
  posterUrl: string;
  backdropUrl: string;
  trailerYtId: string;
  archiveId?: string;
  source: 'cinemeta' | 'archive';
}

interface ResolvedStream {
  id: string;
  title: string;
  year: string;
  runtime: string;
  rating?: string;
  imdbId?: string;
  tmdbId?: string;
  description: string;
  videoUrl: string;
  embedUrl: string;
  posterUrl: string;
  source: 'cinemeta' | 'archive';
}

interface MoviesViewProps {
  onOpenExternalUrl: (url: string, title: string) => void;
}

const DISCOVER_CATEGORIES = [
  { id: 'popular', label: 'Popular' },
  { id: 'action', label: 'Action' },
  { id: 'sci-fi', label: 'Sci-Fi' },
  { id: 'horror', label: 'Horror' },
  { id: 'animation', label: 'Animation' },
  { id: 'comedy', label: 'Comedy' },
  { id: 'archive', label: 'Direct Archive' },
];

function toDomePosterItem(m: DiscoverMovieItem): ConcaveDomeItem {
  return {
    id: m.id,
    title: m.title,
    subtitle: m.genre,
    meta: `${m.year}${m.runtime ? ` · ${m.runtime}` : ''}`,
    rating: m.rating,
    imageUrl: m.posterUrl,
    description: m.description,
  };
}

export function MoviesView({ onOpenExternalUrl }: MoviesViewProps) {
  const [category, setCategory] = useState('popular');
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [movies, setMovies] = useState<DiscoverMovieItem[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [detailMovie, setDetailMovie] = useState<DiscoverMovieItem | null>(null);
  const [showTrailer, setShowTrailer] = useState(false);

  const [selectedStream, setSelectedStream] = useState<ResolvedStream | null>(null);
  const [loadingStream, setLoadingStream] = useState(false);
  const [videoBuffering, setVideoBuffering] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);

  const [selectedServerId, setSelectedServerId] = useState<string>('cinemaos');
  const [customMediaId, setCustomMediaId] = useState<string>('');
  const [mediaType, setMediaType] = useState<'movie' | 'tv'>('movie');
  const [season, setSeason] = useState(1);
  const [episode, setEpisode] = useState(1);
  const [proxyServerEmbed, setProxyServerEmbed] = useState(false);

  const theaterRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingCatalog(true);
    const params = new URLSearchParams();
    params.set('category', category);
    if (submittedQuery) params.set('q', submittedQuery);

    fetch(`/api/movies/discover?${params.toString()}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; items?: DiscoverMovieItem[] } | null) => {
        if (active && data?.ok && Array.isArray(data.items)) {
          setMovies(data.items);
        }
      })
      .catch(() => {
        // retain current movies on transient error
      })
      .finally(() => {
        if (active) setLoadingCatalog(false);
      });

    return () => {
      active = false;
    };
  }, [category, submittedQuery]);

  // Escape closes detail modal cleanly
  useEffect(() => {
    if (!detailMovie) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDetailMovie(null);
        setShowTrailer(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [detailMovie]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedQuery(query.trim());
  };

  const handleWatchMovie = async (movie: DiscoverMovieItem) => {
    setDetailMovie(null);
    setShowTrailer(false);
    setStreamError(null);

    if (movie.source === 'archive' || movie.archiveId) {
      const archiveKey = movie.archiveId || movie.id;
      setLoadingStream(true);
      setVideoBuffering(true);
      try {
        const res = await fetch(`/api/movies/stream?id=${encodeURIComponent(archiveKey)}`);
        const data = (await res.json().catch(() => null)) as
          | (ResolvedStream & { ok?: boolean; error?: string })
          | null;

        if (!res.ok || !data?.ok) {
          setStreamError(data?.error || 'Unable to load archive film stream.');
          setVideoBuffering(false);
          return;
        }

        setSelectedStream({ ...data, source: 'archive' });
        setCustomMediaId(data.imdbId || movie.imdbId || '');
        setMediaType('movie');
        setSelectedServerId(data.videoUrl ? 'direct' : 'archive');
      } catch {
        setStreamError('Unable to reach cinema stream resolver.');
        setVideoBuffering(false);
      } finally {
        setLoadingStream(false);
      }
      return;
    }

    const bestId = movie.tmdbId || movie.imdbId || '';
    setSelectedStream({
      id: movie.id,
      title: movie.title,
      year: movie.year,
      runtime: movie.runtime,
      rating: movie.rating,
      imdbId: movie.imdbId,
      tmdbId: movie.tmdbId,
      description: movie.description,
      videoUrl: '',
      embedUrl: '',
      posterUrl: movie.posterUrl,
      source: 'cinemeta',
    });
    setCustomMediaId(bestId);
    setMediaType('movie');
    setSelectedServerId((prev) =>
      prev === 'direct' || prev === 'archive' ? 'cinemaos' : prev || 'cinemaos',
    );
    setVideoBuffering(false);
  };

  const handleOpenExternalServerTheater = (serverId = 'cinemaos') => {
    setDetailMovie(null);
    setSelectedStream({
      id: 'external-theater',
      title: 'External Server Theater',
      year: 'Live',
      runtime: '16 Servers',
      description:
        'Switch across 16 mirror servers and enter any TMDB or IMDb ID to play movies or TV episodes.',
      videoUrl: '',
      embedUrl: '',
      posterUrl: '',
      source: 'cinemeta',
    });
    setCustomMediaId((prev) => prev || '550');
    setSelectedServerId(serverId);
    setVideoBuffering(false);
  };

  const handleSelectServer = (server: VideoServerSource) => {
    setSelectedServerId(server.id);
    setVideoBuffering(server.kind === 'direct');
  };

  const handleCycleNextServer = () => {
    const playable = VIDEO_EMBED_SERVERS.filter((s) =>
      selectedStream?.videoUrl ? true : s.kind === 'external',
    );
    const list = playable.length > 0 ? playable : VIDEO_EMBED_SERVERS;
    const idx = list.findIndex((s) => s.id === selectedServerId);
    const next = list[(idx + 1) % list.length];
    if (next) handleSelectServer(next);
  };

  const resolvedExternalTarget = useMemo(
    () =>
      buildServerTargetUrl({
        serverId: selectedServerId,
        externalId: customMediaId,
        mediaType,
        season,
        episode,
        proxyThroughLuxGateway: proxyServerEmbed,
      }),
    [selectedServerId, customMediaId, mediaType, season, episode, proxyServerEmbed],
  );

  const handleSurpriseMovie = () => {
    if (movies.length === 0) return;
    const pick = movies[Math.floor(Math.random() * movies.length)];
    if (pick) {
      setShowTrailer(false);
      setDetailMovie(pick);
    }
  };

  const isFramedHost =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window !== window.top;
      } catch {
        return true;
      }
    })();

  return (
    <section
      aria-label="Lux Cinema 3D Discovery"
      className="lux-enter flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-4 flex flex-col gap-4"
    >
      {selectedStream ? (
        <div ref={theaterRef} className="flex flex-col gap-3.5 max-w-[1320px] w-full mx-auto">
          {/* Theater Top Control Deck */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => {
                setSelectedStream(null);
                setStreamError(null);
                setVideoBuffering(false);
              }}
              className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to 3D Dome</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <ServerDropdown
                selectedServerId={selectedServerId}
                hasDirectMp4={Boolean(selectedStream.videoUrl)}
                onSelectServer={handleSelectServer}
              />

              <button
                type="button"
                onClick={handleCycleNextServer}
                title="Switch to next server mirror"
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Next Server</span>
              </button>

              {resolvedExternalTarget.rawUrl && (
                <>
                  <a
                    href={resolvedExternalTarget.rawUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lux-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Unsandboxed Tab</span>
                  </a>

                  <button
                    type="button"
                    onClick={() =>
                      launchInAboutBlank(
                        resolvedExternalTarget.rawUrl!,
                        `${selectedStream.title} · Drive`,
                      )
                    }
                    className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium cursor-pointer"
                  >
                    <EyeOff className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">about:blank</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* External Server TMDB / IMDb Bar */}
          {resolvedExternalTarget.server.kind === 'external' && (
            <div className="lux-surface rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D6D2C9]">
                  <Server className="w-3.5 h-3.5 text-[var(--lux-accent)]" />
                  <span>{resolvedExternalTarget.server.label}</span>
                </span>

                <div className="flex items-center rounded-lg border border-white/[0.1] bg-black/40 overflow-hidden text-xs">
                  <button
                    type="button"
                    onClick={() => setMediaType('movie')}
                    className={`px-2.5 py-1 cursor-pointer transition-colors ${
                      mediaType === 'movie'
                        ? 'bg-[var(--lux-accent)] text-[var(--lux-accent-fg)] font-semibold'
                        : 'text-[#84858D] hover:text-white'
                    }`}
                  >
                    Movie
                  </button>
                  <button
                    type="button"
                    onClick={() => setMediaType('tv')}
                    className={`px-2.5 py-1 cursor-pointer transition-colors ${
                      mediaType === 'tv'
                        ? 'bg-[var(--lux-accent)] text-[var(--lux-accent-fg)] font-semibold'
                        : 'text-[#84858D] hover:text-white'
                    }`}
                  >
                    TV
                  </button>
                </div>

                <label className="flex items-center gap-1.5 text-xs text-[#84858D]">
                  <span>TMDB / IMDb ID</span>
                  <input
                    type="text"
                    value={customMediaId}
                    onChange={(e) => setCustomMediaId(e.target.value)}
                    placeholder="550 or tt0137523"
                    className="w-36 rounded-lg border border-white/[0.12] bg-black/50 px-2.5 py-1 text-xs font-mono-tabular text-[#F5F3EF] focus:outline-none focus:border-[var(--lux-accent)]"
                  />
                </label>

                {selectedStream.tmdbId && selectedStream.imdbId && (
                  <div className="flex items-center gap-1.5 text-[11px] font-mono-tabular">
                    <button
                      type="button"
                      onClick={() => setCustomMediaId(selectedStream.tmdbId!)}
                      className={`rounded-md px-2 py-0.5 cursor-pointer border ${
                        customMediaId === selectedStream.tmdbId
                          ? 'border-[var(--lux-accent)] text-[var(--lux-accent)]'
                          : 'border-white/10 text-[#84858D] hover:text-white'
                      }`}
                    >
                      TMDB {selectedStream.tmdbId}
                    </button>
                    <button
                      type="button"
                      onClick={() => setCustomMediaId(selectedStream.imdbId!)}
                      className={`rounded-md px-2 py-0.5 cursor-pointer border ${
                        customMediaId === selectedStream.imdbId
                          ? 'border-[var(--lux-accent)] text-[var(--lux-accent)]'
                          : 'border-white/10 text-[#84858D] hover:text-white'
                      }`}
                    >
                      {selectedStream.imdbId}
                    </button>
                  </div>
                )}

                {mediaType === 'tv' && (
                  <div className="flex items-center gap-1.5 text-xs text-[#84858D]">
                    <span>S</span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={season}
                      onChange={(e) => setSeason(Math.max(1, Number(e.target.value) || 1))}
                      className="w-14 rounded-lg border border-white/[0.12] bg-black/50 px-2 py-1 text-xs font-mono-tabular text-white"
                    />
                    <span>E</span>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={episode}
                      onChange={(e) => setEpisode(Math.max(1, Number(e.target.value) || 1))}
                      className="w-14 rounded-lg border border-white/[0.12] bg-black/50 px-2 py-1 text-xs font-mono-tabular text-white"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setProxyServerEmbed((v) => !v)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
                    proxyServerEmbed
                      ? 'border-[var(--lux-accent)]/60 bg-white/[0.08] text-[#F5F3EF]'
                      : 'border-white/[0.1] bg-white/[0.03] text-[#84858D] hover:text-white'
                  }`}
                >
                  {proxyServerEmbed ? 'Lux Gateway Tunnel: ON' : 'Direct Embed'}
                </button>
                {resolvedExternalTarget.rawUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      onOpenExternalUrl(
                        resolvedExternalTarget.rawUrl!,
                        `${selectedStream.title} · ${resolvedExternalTarget.server.label}`,
                      )
                    }
                    className="lux-btn-ghost rounded-lg px-2.5 py-1 text-[11px] font-medium cursor-pointer"
                  >
                    Open in Lux Browser
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Theater Video Frame (Never Sandboxed by Lux) */}
          <div className="relative lux-card rounded-2xl overflow-hidden bg-black aspect-video w-full">
            {selectedServerId === 'direct' && selectedStream.videoUrl ? (
              <>
                {videoBuffering && (
                  <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-black/45 backdrop-blur-[2px]">
                    <Loader2 className="w-7 h-7 animate-spin text-[var(--lux-accent)]" />
                    <span className="text-xs font-mono-tabular text-[#D6D2C9]">
                      Streaming MP4 via Lux Range Relay...
                    </span>
                  </div>
                )}
                <video
                  key={selectedStream.videoUrl}
                  src={selectedStream.videoUrl}
                  poster={selectedStream.posterUrl}
                  controls
                  autoPlay
                  playsInline
                  preload="auto"
                  onLoadStart={() => setVideoBuffering(true)}
                  onCanPlay={() => setVideoBuffering(false)}
                  onPlaying={() => setVideoBuffering(false)}
                  onWaiting={() => setVideoBuffering(true)}
                  onError={() => {
                    setVideoBuffering(false);
                    setSelectedServerId('archive');
                  }}
                  className="w-full h-full bg-black"
                />
              </>
            ) : selectedServerId === 'archive' && selectedStream.embedUrl ? (
              <iframe
                key={selectedStream.embedUrl}
                src={selectedStream.embedUrl}
                title={selectedStream.title}
                allow="autoplay; fullscreen; picture-in-picture"
                allowFullScreen
                className="w-full h-full border-0 block"
              />
            ) : resolvedExternalTarget.frameUrl ? (
              <iframe
                key={`${selectedServerId}:${resolvedExternalTarget.frameUrl}`}
                src={resolvedExternalTarget.frameUrl}
                title={`${selectedStream.title} (${resolvedExternalTarget.server.label})`}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media; accelerometer; gyroscope"
                allowFullScreen
                referrerPolicy="no-referrer"
                className="w-full h-full border-0 block"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-6 text-center">
                <Film className="w-8 h-8 text-white/30" />
                <p className="text-sm text-[#D6D2C9]">
                  Enter a TMDB or IMDb ID above to play on {resolvedExternalTarget.server.label}.
                </p>
              </div>
            )}
          </div>

          {isFramedHost && resolvedExternalTarget.server.kind === 'external' && (
            <div className="lux-surface rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#9E9B94]">
              <span>
                Some embed hosts reject nested preview iframes. If a player shows a sandbox warning here, try another mirror via <strong className="text-[#F5F3EF]">Next Server</strong> or click <strong className="text-[#F5F3EF]">Open Unsandboxed Tab</strong>.
              </span>
              {resolvedExternalTarget.rawUrl && (
                <a
                  href={resolvedExternalTarget.rawUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[var(--lux-accent)] font-medium hover:underline whitespace-nowrap shrink-0"
                >
                  Launch Full Player Tab →
                </a>
              )}
            </div>
          )}

          {/* Movie Info Footer */}
          <div className="lux-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-col gap-1.5 max-w-3xl">
              <div className="flex flex-wrap items-baseline gap-2 text-xs font-mono-tabular text-[#9E9B94]">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F5F3EF] mr-1">
                  {selectedStream.title}
                </h2>
                {selectedStream.rating && selectedStream.rating !== 'Open' && (
                  <span>★ {selectedStream.rating}</span>
                )}
                {selectedStream.year && <span>· {selectedStream.year}</span>}
                {selectedStream.runtime && <span>· {selectedStream.runtime}</span>}
              </div>
              {selectedStream.description && (
                <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                  {selectedStream.description}
                </p>
              )}
            </div>

            {(selectedStream.tmdbId || selectedStream.imdbId) && (
              <span className="font-mono-tabular text-xs text-[#84858D]">
                {[
                  selectedStream.tmdbId ? `TMDB ${selectedStream.tmdbId}` : '',
                  selectedStream.imdbId || '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Minimal Floating Header + Search + Category Switcher */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 px-1">
            <div className="flex items-baseline gap-3">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#F5F3EF]">
                Cinema Dome
              </h2>
              <span className="text-xs font-mono-tabular text-[#84858D]">
                {movies.length} {submittedQuery ? 'matches' : 'popular films'} · 3D concave grid
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="tablist"
                aria-label="Movie categories"
                className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]"
              >
                {DISCOVER_CATEGORIES.map((cat) => {
                  const active = category === cat.id && !submittedQuery;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setSubmittedQuery('');
                        setQuery('');
                        setCategory(cat.id);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--lux-accent)] text-[var(--lux-accent-fg)] font-semibold'
                          : 'text-[#9E9B94] hover:text-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={handleSearch}
                className="lux-search-glow w-full sm:w-[250px] rounded-xl px-3 py-1.5 flex items-center gap-2"
              >
                <Search className="w-3.5 h-3.5 text-[#8E8B84] shrink-0" />
                <label htmlFor="movies-search-input" className="sr-only">
                  Search movies
                </label>
                <input
                  id="movies-search-input"
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (!e.target.value.trim() && submittedQuery) {
                      setSubmittedQuery('');
                    }
                  }}
                  placeholder="Search movies..."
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
                onClick={handleSurpriseMovie}
                disabled={movies.length === 0}
                aria-label="Pick a random movie"
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Random</span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenExternalServerTheater('cinemaos')}
                className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                <Server className="w-3.5 h-3.5 text-[var(--lux-accent)]" />
                <span className="hidden sm:inline">Servers (16)</span>
              </button>
            </div>
          </div>

          {streamError && (
            <div role="alert" className="lux-card rounded-xl px-4 py-3 text-xs text-red-400">
              {streamError}
            </div>
          )}

          {/* True Inverted 3D Concave Dome Wall of Movie Posters */}
          {loadingCatalog ? (
            <div className="h-[640px] rounded-3xl border border-white/[0.08] bg-[#040507] flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[var(--lux-accent)]" />
              <span className="text-xs font-mono-tabular text-[#84858D]">
                Loading 3D Cinema Dome...
              </span>
            </div>
          ) : movies.length === 0 ? (
            <div className="lux-surface rounded-3xl p-12 text-center flex flex-col items-center gap-3">
              <Film className="w-8 h-8 text-[#787882]" />
              <p className="text-sm text-[#A1A1AA]">
                No movies matched &ldquo;{submittedQuery}&rdquo;.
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
              items={movies.map(toDomePosterItem)}
              variant="poster"
              activeItemId={detailMovie?.id}
              ariaLabel="Interactive 3D Concave Movie Poster Dome"
              onSelect={(item) => {
                const matched = movies.find((m) => m.id === item.id);
                if (matched) {
                  setShowTrailer(false);
                  setDetailMovie(matched);
                }
              }}
            />
          )}
        </>
      )}

      {/* Sleek Movie Detail Overlay Modal */}
      {detailMovie && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="movie-detail-title"
          onClick={() => {
            setDetailMovie(null);
            setShowTrailer(false);
          }}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="lux-card w-full max-w-[760px] rounded-3xl overflow-hidden border border-white/[0.14] bg-[#090A0F] shadow-[0_36px_110px_rgba(0,0,0,0.98)]"
          >
            {/* Backdrop / Trailer Header */}
            <div className="relative h-[220px] sm:h-[280px] w-full bg-black overflow-hidden">
              {showTrailer && detailMovie.trailerYtId ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(detailMovie.trailerYtId)}?autoplay=1&rel=0`}
                  title={`${detailMovie.title} Trailer`}
                  allow="autoplay; fullscreen; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : (
                <>
                  <img
                    src={detailMovie.backdropUrl || detailMovie.posterUrl}
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover opacity-65"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-[#090A0F] via-[#090A0F]/40 to-transparent"
                  />
                </>
              )}

              <button
                type="button"
                aria-label="Close movie details"
                onClick={() => {
                  setDetailMovie(null);
                  setShowTrailer(false);
                }}
                className="absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-black/70 border border-white/15 text-white flex items-center justify-center hover:bg-black cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Movie Copy + Actions */}
            <div className="p-6 sm:p-7 flex flex-col sm:flex-row gap-6 items-start">
              <img
                src={detailMovie.posterUrl}
                alt={detailMovie.title}
                referrerPolicy="no-referrer"
                className="hidden sm:block w-[124px] aspect-[2/3] rounded-xl object-cover border border-white/15 -mt-20 relative z-10 shadow-2xl shrink-0"
              />

              <div className="flex-1 flex flex-col gap-3 min-w-0">
                <h3
                  id="movie-detail-title"
                  className="text-2xl sm:text-3xl font-bold tracking-tight text-[#F5F3EF]"
                >
                  {detailMovie.title}
                </h3>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
                  {detailMovie.rating && detailMovie.rating !== 'Open' && (
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-[var(--lux-accent)] font-semibold">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span>{detailMovie.rating}</span>
                    </span>
                  )}
                  {detailMovie.rating && detailMovie.rating !== 'Open' && (
                    <span aria-hidden="true">·</span>
                  )}
                  <span className="font-mono-tabular">{detailMovie.year}</span>
                  {detailMovie.runtime && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{detailMovie.runtime}</span>
                    </>
                  )}
                  {detailMovie.genre && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{detailMovie.genre}</span>
                    </>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-[#C7C4BC] leading-relaxed">
                  {detailMovie.description}
                </p>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    disabled={loadingStream}
                    onClick={() => void handleWatchMovie(detailMovie)}
                    className="lux-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>{loadingStream ? 'Loading...' : 'Watch Movie'}</span>
                  </button>

                  {detailMovie.trailerYtId && (
                    <button
                      type="button"
                      onClick={() => setShowTrailer((v) => !v)}
                      className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-medium cursor-pointer"
                    >
                      <Tv className="w-3.5 h-3.5" />
                      <span>{showTrailer ? 'Hide Trailer' : 'Watch Trailer'}</span>
                    </button>
                  )}

                  {(detailMovie.tmdbId || detailMovie.imdbId) && (
                    <a
                      href={`https://cinemaos.in/player/${encodeURIComponent(
                        detailMovie.tmdbId || detailMovie.imdbId,
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lux-btn-ghost inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-medium"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Unsandboxed Tab</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
