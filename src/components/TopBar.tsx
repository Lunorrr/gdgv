import { useRef } from 'react';
import type { PortalTab } from '../utils/portalLogic';
import { LuxLogoMark } from './LuxLogo';

interface TopBarProps {
  activeTab: PortalTab;
  appsEnabled: boolean;
  gamesEnabled: boolean;
  chatEnabled: boolean;
  settingsEnabled: boolean;
  onSelectTab: (tab: PortalTab) => void;
  onTriggerHiddenAdmin: () => void;
}

export function TopBar({
  activeTab,
  appsEnabled,
  gamesEnabled,
  chatEnabled,
  settingsEnabled,
  onSelectTab,
  onTriggerHiddenAdmin,
}: TopBarProps) {
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);

  const handleBrandSecretTap = () => {
    tapCountRef.current += 1;
    if (tapTimerRef.current) {
      window.clearTimeout(tapTimerRef.current);
    }
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      onTriggerHiddenAdmin();
      return;
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 2000);
    onSelectTab('home');
  };

  const navItems: Array<{
    id: 'apps' | 'games' | 'movies' | 'music' | 'ai' | 'chat';
    label: string;
    visible: boolean;
  }> = [
    { id: 'apps', label: 'Apps', visible: appsEnabled },
    { id: 'games', label: 'Games', visible: gamesEnabled },
    { id: 'movies', label: 'Movies', visible: true },
    { id: 'music', label: 'Music', visible: true },
    { id: 'ai', label: 'AI', visible: true },
    { id: 'chat', label: 'Chat', visible: chatEnabled },
  ];

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-2 sm:gap-8 px-3 sm:px-8 h-14 lux-header-glass">
      {/* Zone 1: Single-Line Wordmark */}
      <button
        type="button"
        onClick={handleBrandSecretTap}
        aria-label="Lux Unblocker Home"
        className="flex items-center gap-1.5 sm:gap-2.5 text-left transition-opacity duration-150 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40 rounded-md cursor-pointer shrink-0 whitespace-nowrap"
      >
        <LuxLogoMark size={18} className="shrink-0" />
        <span className="font-[family-name:var(--font-display)] text-[14px] sm:text-[15px] font-semibold tracking-tight text-[#F5F3EF] whitespace-nowrap">
          <span className="sm:hidden">Lux</span>
          <span className="hidden sm:inline">Lux Unblocker</span>
        </span>
      </button>

      {/* Zone 2: Clean Single-Line Text Navigation */}
      <nav
        aria-label="Primary Navigation"
        className="flex items-center gap-2.5 sm:gap-7 overflow-x-auto no-scrollbar"
      >
        {navItems
          .filter((item) => item.visible)
          .map(({ id, label }) => {
            const isActive =
              activeTab === id || (id === 'games' && activeTab === 'player');
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1 text-[12px] sm:text-[13px] font-medium whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40 ${
                  isActive
                    ? 'text-[#F5F3EF]'
                    : 'text-[#84858D] hover:text-[#F5F3EF]'
                }`}
              >
                <span>{label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: 'var(--lux-accent)' }}
                    className="absolute left-0 right-0 -bottom-[2px] h-[1.5px]"
                  />
                )}
              </button>
            );
          })}
      </nav>

      {/* Zone 3: Single Clean Utility Action */}
      <div className="shrink-0">
        {settingsEnabled ? (
          <button
            type="button"
            onClick={() => onSelectTab('settings')}
            aria-current={activeTab === 'settings' ? 'page' : undefined}
            className={`rounded-lg px-2.5 sm:px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/40 ${
              activeTab === 'settings'
                ? 'lux-btn-primary font-semibold'
                : 'lux-btn-ghost'
            }`}
          >
            Settings
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="lux-btn-ghost rounded-lg px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          >
            Home
          </button>
        )}
      </div>
    </header>
  );
}
