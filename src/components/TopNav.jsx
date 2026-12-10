import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Moon, Search, Settings, Sun, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '../context/auth';
import { useLanguage } from '../context/language';
import { useTheme } from '../context/theme';

// Bespoke 35mm film-gate aperture monogram (zero generic icon-in-circle).
function CinemaMonogram({ className = '' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-5 w-5 ${className}`}
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="2.5"
        y="4.5"
        width="19"
        height="15"
        rx="1.5"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M6 4.5v15M18 4.5v15"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeOpacity="0.45"
      />
      <path
        d="M2.5 8.5H6M2.5 12H6M2.5 15.5H6M18 8.5h3.5M18 12h3.5M18 15.5h3.5"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeOpacity="0.55"
      />
      <circle cx="12" cy="12" r="2.2" fill="#E59A4D" />
    </svg>
  );
}

// Unified architectural editorial masthead shared by the 3D Poster Vault and Calibration Console.
// Structured 3-column layout with crisp hairline rules and a sliding tungsten underline — zero pill soup.
export default function TopNav({
  surface = 'app', // 'vault' (always dark over 3D canvas) | 'app' (adaptive light/dark)
  activeTab = 'calibrate', // 'vault' | 'calibrate' | 'party' | 'archive'
  catalogCount = null,
  archiveCount = 0,
  soundEnabled = false,
  onToggleSound = null,
  onOpenCmdK = null,
  onOpenSettings = null,
  onSelectTab, // ('vault' | 'calibrate' | 'party' | 'archive' | 'friends') => void
}) {
  const { user, friendsData, setAuthModalOpen } = useAuth();
  const { lang, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const reduced = useReducedMotion();

  const isVault = surface === 'vault';
  const incomingCount = friendsData?.incomingRequests?.length || 0;

  const navItems = [
    { id: 'vault', label: t('nav.vault') },
    { id: 'calibrate', label: t('nav.calibrate') },
    { id: 'friends', label: t('nav.friends'), count: incomingCount > 0 ? incomingCount : null },
    { id: 'archive', label: t('nav.archive'), count: archiveCount > 0 ? archiveCount : null },
  ];

  const headerTone = isVault
    ? 'border-white/10 bg-[#0B0A09]/70 text-stone-100'
    : 'border-[#E5DFD4] bg-[#F6F2EA]/80 text-stone-900 dark:border-[#25221E] dark:bg-[#11100E]/80 dark:text-stone-100';

  const dividerTone = isVault
    ? 'bg-white/12'
    : 'bg-stone-300/80 dark:bg-stone-800';

  const mutedTone = isVault
    ? 'text-stone-400 hover:text-stone-100'
    : 'text-stone-500 hover:text-stone-950 dark:text-stone-400 dark:hover:text-stone-100';

  const activeTextTone = isVault
    ? 'text-stone-50'
    : 'text-stone-950 dark:text-stone-50';

  return (
    <header
      className={`sticky top-0 z-30 w-full border-b backdrop-blur-md transition-colors ${headerTone}`}
    >
      <div className="mx-auto grid h-14 max-w-6xl grid-cols-[1fr_auto] md:grid-cols-[1fr_auto_1fr] items-center px-4 sm:px-6 lg:px-8">
        {/* LEFT: Architectural Cinema Wordmark + Catalog Telemetry */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onSelectTab?.('vault')}
            className="group inline-flex items-center gap-2.5 text-left focus:outline-none focus-visible:underline cursor-pointer"
          >
            <CinemaMonogram
              className={
                isVault
                  ? 'text-stone-200 transition-transform duration-300 group-hover:scale-105'
                  : 'text-stone-800 dark:text-stone-200 transition-transform duration-300 group-hover:scale-105'
              }
            />
            <span className="font-serif text-[19px] tracking-[-0.015em] leading-none">
              Movie Match
            </span>
          </button>

          {catalogCount ? (
            <div className="hidden lg:flex items-center gap-3">
              <span aria-hidden="true" className={`h-3.5 w-px ${dividerTone}`} />
              <span
                className={`font-mono text-[10px] uppercase tracking-[0.18em] tabular-nums ${
                  isVault ? 'text-stone-500' : 'text-stone-500 dark:text-stone-500'
                }`}
              >
                {t('nav.filmsCount', { count: catalogCount.toLocaleString() })}
              </span>
            </div>
          ) : null}
        </div>

        {/* CENTER: Editorial Navigation Links with Sliding Tungsten Hairline (Desktop) */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex h-full items-stretch gap-7"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab?.(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative inline-flex items-center gap-1.5 text-[13px] font-medium tracking-[0.01em] transition-colors cursor-pointer focus:outline-none focus-visible:text-[#E59A4D] ${
                  active ? activeTextTone : mutedTone
                }`}
              >
                <span>{item.label}</span>
                {item.count != null && (
                  <sup className="font-mono text-[9px] text-tungsten tabular-nums">
                    {item.count}
                  </sup>
                )}
                {active && (
                  <motion.span
                    layoutId={isVault ? 'topnav-underline-vault' : 'topnav-underline-app'}
                    transition={
                      reduced
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 420, damping: 34 }
                    }
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#B86426] dark:bg-[#E59A4D]"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* RIGHT: Recessed Utility Controls & Account Trigger (Zero Pill Soup) */}
        <div className="flex items-center justify-end gap-2 sm:gap-3">
          {onOpenCmdK && (
            <button
              type="button"
              onClick={onOpenCmdK}
              aria-label="Search films and commands"
              className={`group inline-flex items-center gap-2 rounded-md border px-2.5 py-1 text-xs transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E59A4D] ${
                isVault
                  ? 'border-white/10 bg-white/[0.04] text-stone-400 hover:border-white/20 hover:text-stone-100'
                  : 'border-[#DFD8CA] bg-black/[0.03] text-stone-500 hover:border-stone-400 hover:text-stone-900 dark:border-white/10 dark:bg-white/[0.03] dark:text-stone-400 dark:hover:border-white/20 dark:hover:text-stone-100'
              }`}
            >
              <Search size={12} aria-hidden="true" className="opacity-75" />
              <span className="hidden sm:inline text-[11px]">{t('nav.search')}</span>
              <kbd className="font-mono text-[10px] opacity-65">⌘K</kbd>
            </button>
          )}

          <span aria-hidden="true" className={`hidden sm:block h-3.5 w-px ${dividerTone}`} />

          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? 'Mute cinema foley sound' : 'Enable cinema foley sound'}
              title={soundEnabled ? 'Cinema foley: On' : 'Cinema foley: Off'}
              className={`relative inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E59A4D] ${mutedTone}`}
            >
              {soundEnabled ? (
                <Volume2 size={15} className="text-tungsten" />
              ) : (
                <VolumeX size={15} />
              )}
              {soundEnabled && (
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[#E59A4D]"
                />
              )}
            </button>
          )}

          {!isVault && (
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to archival paper light theme' : 'Switch to screening room dark theme'}
              title={theme === 'dark' ? 'Lights Up (Light)' : 'House Lights Down (Dark)'}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E59A4D] ${mutedTone}`}
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </button>
          )}

          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label={t('nav.settings')}
              title={`${t('nav.settings')} (${lang.toUpperCase()})`}
              className={`inline-flex h-8 items-center gap-1 rounded-md px-1.5 transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E59A4D] ${mutedTone}`}
            >
              <Settings size={15} />
              <span className="hidden lg:inline font-mono text-[10px] uppercase tracking-[0.1em]">
                {lang}
              </span>
            </button>
          )}

          <span aria-hidden="true" className={`h-3.5 w-px ${dividerTone}`} />

          {/* Account / Friends Trigger — clean flat editorial control */}
          <button
            type="button"
            onClick={() => (user ? onSelectTab?.('friends') : setAuthModalOpen(true))}
            className={`group inline-flex items-center gap-2 rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-[#E59A4D] ${
              user
                ? activeTextTone
                : isVault
                  ? 'text-stone-200 hover:text-[#E59A4D]'
                  : 'text-stone-800 hover:text-[#B86426] dark:text-stone-200 dark:hover:text-[#E59A4D]'
            }`}
          >
            {user ? (
              <>
                <span className="relative flex shrink-0">
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt=""
                      className="h-5 w-5 rounded-full object-cover ring-1 ring-[#E59A4D]/60"
                    />
                  ) : (
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-tungsten-soft border border-tungsten font-serif text-[11px] text-tungsten">
                      {user.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                  {incomingCount > 0 && (
                    <span
                      aria-label={`${incomingCount} incoming friend requests`}
                      className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-[#E59A4D] ring-1 ring-[#11100E]"
                    />
                  )}
                </span>
                <span className="hidden sm:inline font-mono text-[11px] tracking-tight">
                  @{user.handle}
                </span>
              </>
            ) : (
              <>
                <span className="h-1.5 w-1.5 rounded-full bg-[#B86426] dark:bg-[#E59A4D] transition-transform group-hover:scale-125" />
                <span>{t('nav.signIn')}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Compact Sub-Nav Strip (< md) */}
      <nav
        aria-label="Mobile navigation"
        className={`flex md:hidden items-center justify-around border-t px-2 h-10 ${
          isVault ? 'border-white/8' : 'border-[#E5DFD4]/80 dark:border-[#25221E]'
        }`}
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab?.(item.id)}
              className={`relative inline-flex h-full items-center gap-1 px-2 text-xs font-medium transition-colors cursor-pointer ${
                active ? activeTextTone : mutedTone
              }`}
            >
              <span>{item.label}</span>
              {item.count != null && (
                <sup className="font-mono text-[9px] text-tungsten tabular-nums">
                  {item.count}
                </sup>
              )}
              {active && (
                <span className="absolute inset-x-1 bottom-0 h-[2px] bg-[#B86426] dark:bg-[#E59A4D]" />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
