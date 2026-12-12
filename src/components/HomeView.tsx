import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Clapperboard,
  Command,
  Cpu,
  Dices,
  Film,
  Gamepad2,
  Globe,
  Headphones,
  Monitor,
  Music2,
  Play,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { CatalogGame } from '../utils/gamesCatalog';
import type { AppItem, PortalTab, QuickTile } from '../utils/portalLogic';
import {
  buildHeroTypewriterPhrases,
  stepTypewriter,
  type TypewriterStepState,
} from '../utils/typewriter';
import { InteractiveBackdrop } from './InteractiveBackdrop';

interface HomeViewProps {
  tiles: QuickTile[];
  gamesCount: number;
  games?: CatalogGame[];
  apps?: AppItem[];
  hasGta3?: boolean;
  onSubmitSearch: (rawInput: string) => void;
  onLaunchTile: (tile: QuickTile) => void;
  onRemoveTile?: (tileId: string) => void;
  onOpenNewTileModal: () => void;
  onOpenWinVm: () => void;
  onPlayGta3: () => void;
  onPlayGame?: (game: CatalogGame) => void;
  onOpenApp?: (app: AppItem) => void;
  onOpenGames: () => void;
  onOpenRandomGame: () => void;
  onNavigateTab: (tab: PortalTab) => void;
  onOpenCommandPalette: () => void;
  onOpenTools?: () => void;
}

function TileGlyph({ kind, label }: { kind: QuickTile['kind']; label: string }) {
  switch (kind) {
    case 'google':
      return <span className="text-[13px] font-semibold tracking-tight">G</span>;
    case 'movies':
      return <Clapperboard className="w-3.5 h-3.5" />;
    case 'winvm':
      return <Monitor className="w-3.5 h-3.5" />;
    case 'discord':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M19.27 5.33C17.94 4.71 16.5 4.26 15 4a.09.09 0 0 0-.07.03c-.18.33-.39.76-.53 1.09a16.09 16.09 0 0 0-4.8 0c-.14-.34-.35-.76-.54-1.09-.01-.02-.04-.03-.07-.03-1.5.26-2.93.71-4.27 1.33-.01 0-.02.01-.03.02-2.72 4.07-3.47 8.03-3.1 11.95 0 .02.01.04.03.05 1.8 1.32 3.53 2.12 5.24 2.65.03.01.06 0 .07-.02.4-.55.76-1.13 1.07-1.74.02-.04 0-.08-.04-.09-.57-.22-1.11-.48-1.64-.78-.04-.02-.04-.08-.01-.11.11-.08.22-.17.33-.25.02-.02.05-.02.07-.01 3.44 1.57 7.15 1.57 10.55 0 .02-.01.05-.01.07.01.11.09.22.17.33.26.04.03.04.09-.01.11-.52.31-1.07.56-1.64.78-.04.01-.05.06-.04.09.32.61.68 1.19 1.07 1.74.03.02.06.03.09.02 1.72-.53 3.45-1.33 5.25-2.65.02-.01.03-.03.03-.05.44-4.53-.73-8.46-3.1-11.95-.01-.01-.02-.02-.04-.02zM8.52 14.91c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.84 2.12-1.89 2.12zm6.97 0c-1.03 0-1.89-.95-1.89-2.12s.84-2.12 1.89-2.12c1.06 0 1.9.96 1.89 2.12 0 1.17-.83 2.12-1.89 2.12z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg width="13.5" height="13.5" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-2.88 2.5 2.89 2.89 0 0 1-2.89-2.89 2.89 2.89 0 0 1 2.89-2.89c.28 0 .54.04.79.1v-3.5a6.37 6.37 0 0 0-.79-.05A6.34 6.34 0 0 0 3.15 15.2a6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.73a8.19 8.19 0 0 0 4.76 1.52V6.8a4.84 4.84 0 0 1-1-.11z" />
        </svg>
      );
    case 'github':
      return (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2C6.48 2 2 6.58 2 12.26c0 4.53 2.87 8.37 6.84 9.73.5.09.68-.22.68-.49 0-.24-.01-.88-.01-1.73-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.35 1.12 2.92.85.09-.66.35-1.12.63-1.38-2.22-.26-4.55-1.14-4.55-5.08 0-1.12.39-2.04 1.03-2.76-.1-.26-.45-1.31.1-2.73 0 0 .84-.28 2.75 1.05A9.38 9.38 0 0 1 12 6.84c.85 0 1.71.12 2.51.34 1.91-1.33 2.75-1.05 2.75-1.05.55 1.42.2 2.47.1 2.73.64.72 1.03 1.64 1.03 2.76 0 3.95-2.34 4.82-4.57 5.07.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.81 0 .27.18.59.69.49A10.26 10.26 0 0 0 22 12.26C22 6.58 17.52 2 12 2z" />
        </svg>
      );
    default:
      return (
        <span className="text-[11px] font-semibold tracking-tight">
          {label.slice(0, 2).toUpperCase()}
        </span>
      );
  }
}

export function HomeView({
  tiles,
  gamesCount,
  games = [],
  apps = [],
  hasGta3 = true,
  onSubmitSearch,
  onLaunchTile,
  onRemoveTile,
  onOpenNewTileModal,
  onOpenWinVm,
  onPlayGta3,
  onPlayGame,
  onOpenApp,
  onOpenGames,
  onOpenRandomGame,
  onNavigateTab,
  onOpenCommandPalette,
  onOpenTools,
}: HomeViewProps) {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [dropdownDismissed, setDropdownDismissed] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const phrases = useMemo(() => buildHeroTypewriterPhrases(gamesCount), [gamesCount]);
  const [twState, setTwState] = useState<TypewriterStepState>({
    phraseIndex: 0,
    charIndex: 0,
    phase: 'typing',
  });

  useEffect(() => {
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion || query.length > 0 || focused) return;

    const { nextState, delayMs } = stepTypewriter(twState, phrases);
    const timer = window.setTimeout(() => {
      setTwState(nextState);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [twState, phrases, query, focused]);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (
        ev.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        ev.preventDefault();
        inputRef.current?.focus();
      } else if (ev.key === 'Escape' && focused) {
        setDropdownDismissed(true);
        inputRef.current?.blur();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focused]);

  useEffect(() => {
    const handleOutside = (ev: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(ev.target as Node)) {
        setDropdownDismissed(true);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) {
      return { matchedGames: [] as CatalogGame[], matchedApps: [] as AppItem[] };
    }
    const matchedGames: CatalogGame[] = [];
    for (let i = 0; i < games.length; i++) {
      const g = games[i];
      if (g.title.toLowerCase().includes(q)) {
        matchedGames.push(g);
        if (matchedGames.length >= 5) break;
      }
    }
    const matchedApps = apps
      .filter(
        (a) =>
          a.title.toLowerCase().includes(q) ||
          a.subtitle.toLowerCase().includes(q),
      )
      .slice(0, 2);

    return { matchedGames, matchedApps };
  }, [query, games, apps]);

  const showDropdown =
    focused &&
    !dropdownDismissed &&
    query.trim().length >= 2 &&
    (suggestions.matchedGames.length > 0 || suggestions.matchedApps.length > 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === 'lux://admin') {
      setQuery('');
    }
    setDropdownDismissed(true);
    onSubmitSearch(trimmed);
  };

  const activePhrase = phrases[twState.phraseIndex % phrases.length] || '';
  const typedPreview = activePhrase.slice(0, twState.charIndex);

  return (
    <section
      aria-label="Lux Unblocker Home"
      className="relative flex-1 lux-enter flex flex-col items-center justify-center px-5 py-6 overflow-hidden"
    >
      <InteractiveBackdrop />

      <div className="relative z-10 w-full max-w-[700px] flex flex-col items-center">
        <p className="text-[11.5px] font-medium tracking-[0.12em] uppercase text-[#8E8B84] mb-3 select-none text-center">
          Public Beta · Free &amp; Unblocked Everywhere
        </p>

        <h1 className="lux-hero-title text-center text-[clamp(3.2rem,7.6vw,5.4rem)] leading-[0.94] font-bold tracking-[-0.048em] text-balance mb-4 select-none">
          Lux Unblocker
        </h1>

        <p className="text-center text-sm sm:text-[15.5px] text-[#9E9B94] max-w-[560px] mb-8 select-none leading-[1.6]">
          Stealth proxy gateway, Windows x86 VM &amp; .exe runner,{' '}
          <span className="tabular-nums text-[#F0ECE3] font-medium">
            {gamesCount.toLocaleString()}+
          </span>{' '}
          browser games, 3D cinema, music, live DMs, and Lux AI.
        </p>

        {/* Sculpted Double-Bevel Command Bar + Instant Game/App Autocomplete */}
        <div ref={searchBoxRef} className="relative w-full max-w-[590px] mb-5">
          <form
            onSubmit={handleSubmit}
            className="lux-search-glow w-full rounded-2xl pl-4 pr-2.5 py-2.5 flex items-center gap-3"
          >
            <Search className="w-4 h-4 text-[#8E8B84] shrink-0" />

            <label htmlFor="hero-search-input" className="sr-only">
              Search {gamesCount.toLocaleString()}+ games, apps, or any website URL
            </label>

            <div className="relative flex-1 min-w-0 flex items-center">
              {!query && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center text-sm text-[#7B7872] truncate"
                >
                  <span className="truncate">
                    {focused ? 'Enter any URL, search query, or game title...' : typedPreview}
                  </span>
                  {!focused && (
                    <span className="inline-block w-[1.5px] h-4 ml-0.5 bg-[var(--lux-accent)] opacity-75 shrink-0" />
                  )}
                </div>
              )}

              <input
                ref={inputRef}
                id="hero-search-input"
                type="text"
                autoComplete="off"
                value={query}
                onFocus={() => {
                  setFocused(true);
                  setDropdownDismissed(false);
                }}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDropdownDismissed(false);
                }}
                placeholder=""
                className="relative z-10 w-full bg-transparent text-sm text-[#F5F3EF] focus:outline-none py-0.5"
              />
            </div>

            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-[#8E8B84] hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCommandPalette}
              title="Command Palette (Ctrl/Cmd + K)"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-mono-tabular text-[#8E8B84] hover:text-[#F5F3EF] border border-white/[0.08] rounded-lg select-none cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Command className="w-2.5 h-2.5" />
              <span>K</span>
            </button>

            <button
              type="submit"
              aria-label="Submit search or URL"
              className="lux-btn-primary w-9 h-9 rounded-xl flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-white/50"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {showDropdown && (
            <div
              role="listbox"
              aria-label="Instant launch suggestions"
              className="lux-command-dropdown absolute left-0 right-0 top-[calc(100%+8px)] z-40 rounded-2xl p-2 flex flex-col gap-0.5 max-h-[320px] overflow-y-auto"
            >
              {suggestions.matchedGames.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setDropdownDismissed(true);
                    setQuery('');
                    if (onPlayGame) onPlayGame(g);
                    else onOpenGames();
                  }}
                  className="w-full rounded-xl px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-white/[0.07] transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Gamepad2 className="w-4 h-4 text-[var(--lux-accent)] shrink-0" />
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-[#F5F3EF] truncate">
                        {g.title}
                      </span>
                      <span className="block text-[11px] text-[#84858D] truncate">
                        {g.category}
                        {g.author ? ` · ${g.author}` : ''}
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A1A1AA] group-hover:text-white shrink-0">
                    <Play className="w-3 h-3 fill-current" />
                    <span>Play</span>
                  </span>
                </button>
              ))}

              {suggestions.matchedApps.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setDropdownDismissed(true);
                    setQuery('');
                    if (onOpenApp) onOpenApp(app);
                    else onSubmitSearch(app.url);
                  }}
                  className="w-full rounded-xl px-3 py-2 flex items-center justify-between gap-3 text-left hover:bg-white/[0.07] transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Globe className="w-4 h-4 text-[#A1A1AA] shrink-0" />
                    <div className="min-w-0">
                      <span className="block text-xs font-medium text-[#F5F3EF] truncate">
                        {app.title}
                      </span>
                      <span className="block text-[11px] text-[#84858D] truncate">
                        {app.subtitle}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-[10.5px] text-[#84858D] shrink-0">
                    App
                  </span>
                </button>
              ))}

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setDropdownDismissed(true);
                  onSubmitSearch(query.trim());
                }}
                className="w-full rounded-xl px-3 py-2 mt-0.5 border-t border-white/[0.06] flex items-center justify-between gap-3 text-left hover:bg-white/[0.07] transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Search className="w-3.5 h-3.5 text-[#84858D] shrink-0" />
                  <span className="text-xs text-[#D6D2C9] truncate">
                    Search web or open <strong className="text-white">&ldquo;{query.trim()}&rdquo;</strong>
                  </span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-[#84858D] shrink-0" />
              </button>
            </div>
          )}
        </div>

        {/* Compact Machined Shortcut Dock */}
        <div
          className="w-full max-w-[468px] rounded-xl border border-white/[0.09] bg-[var(--lux-surface)]/92 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.065),0_18px_40px_-24px_rgba(0,0,0,0.9)] overflow-hidden grid grid-cols-3 sm:grid-cols-6 divide-x divide-y sm:divide-y-0 divide-white/[0.06] mb-6"
        >
          {tiles.map((tile) => (
            <div key={tile.id} className="relative group">
              <button
                type="button"
                onClick={() => onLaunchTile(tile)}
                className="w-full h-full flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 hover:bg-[var(--lux-surface-hover)] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-white/40"
              >
                <span className="text-[#9E9B94] group-hover:text-[var(--lux-accent)] transition-colors duration-150">
                  <TileGlyph kind={tile.kind} label={tile.label} />
                </span>
                <span className="text-[10.5px] font-medium text-[#7C7972] group-hover:text-[#F5F3EF] transition-colors max-w-[68px] truncate whitespace-nowrap">
                  {tile.label}
                </span>
              </button>
              {tile.kind === 'custom' && onRemoveTile && (
                <button
                  type="button"
                  aria-label={`Remove shortcut ${tile.label}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveTile(tile.id);
                  }}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 absolute top-1 right-1 w-4 h-4 rounded flex items-center justify-center bg-black/75 text-[#A1A1AA] hover:text-white transition-opacity cursor-pointer"
                >
                  <X className="w-2.5 h-2.5" />
                </button>
              )}
            </div>
          ))}

          <button
            type="button"
            onClick={onOpenNewTileModal}
            className="group flex flex-col items-center justify-center gap-1 py-2.5 px-1.5 hover:bg-[var(--lux-surface-hover)] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-white/40"
          >
            <Plus className="w-3.5 h-3.5 text-[#7C7972] group-hover:text-[var(--lux-accent)] transition-colors duration-150" />
            <span className="text-[10.5px] font-medium text-[#7C7972] group-hover:text-[#F5F3EF] transition-colors whitespace-nowrap">
              Add
            </span>
          </button>
        </div>

        {/* Clean Unboxed Studio Quick Actions */}
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2.5 text-xs text-[#8E8B84] sm:w-max sm:max-w-[92vw]">
          <button
            type="button"
            onClick={onOpenWinVm}
            className="inline-flex items-center gap-1.5 hover:text-[var(--lux-accent)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Windows VM &amp; .EXE</span>
          </button>

          {hasGta3 && (
            <button
              type="button"
              onClick={onPlayGta3}
              className="inline-flex items-center gap-1.5 hover:text-[var(--lux-accent)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              <span>Play GTA 3</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenGames}
            className="inline-flex items-center gap-1.5 hover:text-[var(--lux-accent)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="font-mono-tabular text-[#E5E1D8]">
              {gamesCount.toLocaleString()}
            </span>
            <span>Games &amp; Ports</span>
          </button>

          <button
            type="button"
            onClick={onOpenRandomGame}
            className="inline-flex items-center gap-1.5 hover:text-[var(--lux-accent)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Dices className="w-3.5 h-3.5" />
            <span>Random Game</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('movies')}
            className="inline-flex items-center gap-1.5 hover:text-[var(--lux-accent)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Film className="w-3.5 h-3.5" />
            <span>Free Cinema</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('music')}
            className="inline-flex items-center gap-1.5 hover:text-[var(--lux-accent)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Music2 className="w-3.5 h-3.5" />
            <span>Music Studio</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('ai')}
            className="inline-flex items-center gap-1.5 hover:text-[var(--lux-accent)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Lux AI</span>
          </button>

          {onOpenTools && (
            <button
              type="button"
              onClick={onOpenTools}
              className="inline-flex items-center gap-1.5 hover:text-[var(--lux-accent)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Focus Tools</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
