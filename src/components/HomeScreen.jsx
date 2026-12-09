import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Bookmark,
  CalendarClock,
  Command,
  Compass,
  Film,
  Loader2,
  Sparkles,
  Trophy,
  UserCircle2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import ContextBar from './ContextBar';
import ScreeningRoom from './ScreeningRoom';
import { useGame, roomCodeFromUrl } from '../game/useGame';
import { useAuth } from '../context/auth';
import { errorMessage } from '../game/errors';
import { inputClass, primaryButton, secondaryButton, quietButton, tungstenButton, mutedText } from './ui';

const NAME_MAX = 20;
const CODE_LENGTH = 4;

const normalizeCode = (value) =>
  value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);

// Pure, unobstructed repertory cinema poster fan — crossfades smoothly when mood changes.
function CinemaShowcase({ films = [], moodKey = 'open' }) {
  const featured = films.filter((f) => f.posterUrl).slice(0, 5);
  const [hovered, setHovered] = useState(null);
  const reduced = useReducedMotion();
  if (featured.length < 3) return null;

  const [p0, p1, p2, p3, p4] = featured;
  const activeCaption = hovered || p0;

  return (
    <div className="select-none">
      {/* Desktop sculptural 5-poster cinema collage */}
      <div className="hidden lg:flex flex-col items-center">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${moodKey}-${p0?.id}`}
            initial={reduced ? false : { opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, scale: 0.97 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="relative flex items-center justify-center h-[300px] w-full"
          >
            {p3 && (
              <figure
                onMouseEnter={() => setHovered(p3)}
                onMouseLeave={() => setHovered(null)}
                className="absolute left-4 top-10 w-28 aspect-[2/3] -rotate-12 overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift opacity-80 transition-all duration-300 hover:-translate-y-2 hover:opacity-100 hover:z-20 motion-reduce:transition-none"
              >
                <img src={p3.posterUrl} alt={p3.title} className="h-full w-full object-cover" loading="lazy" />
              </figure>
            )}
            {p4 && (
              <figure
                onMouseEnter={() => setHovered(p4)}
                onMouseLeave={() => setHovered(null)}
                className="absolute right-4 top-10 w-28 aspect-[2/3] rotate-12 overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift opacity-80 transition-all duration-300 hover:-translate-y-2 hover:opacity-100 hover:z-20 motion-reduce:transition-none"
              >
                <img src={p4.posterUrl} alt={p4.title} className="h-full w-full object-cover" loading="lazy" />
              </figure>
            )}
            {p1 && (
              <figure
                onMouseEnter={() => setHovered(p1)}
                onMouseLeave={() => setHovered(null)}
                className="absolute left-14 top-5 w-36 aspect-[2/3] -rotate-6 overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift transition-all duration-300 hover:-translate-y-2 hover:z-20 motion-reduce:transition-none"
              >
                <img src={p1.posterUrl} alt={p1.title} className="h-full w-full object-cover" loading="lazy" />
              </figure>
            )}
            {p2 && (
              <figure
                onMouseEnter={() => setHovered(p2)}
                onMouseLeave={() => setHovered(null)}
                className="absolute right-14 top-5 w-36 aspect-[2/3] rotate-6 overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift transition-all duration-300 hover:-translate-y-2 hover:z-20 motion-reduce:transition-none"
              >
                <img src={p2.posterUrl} alt={p2.title} className="h-full w-full object-cover" loading="lazy" />
              </figure>
            )}
            {p0 && (
              <figure
                onMouseEnter={() => setHovered(p0)}
                onMouseLeave={() => setHovered(null)}
                className="relative z-10 w-44 aspect-[2/3] overflow-hidden rounded-2xl bg-stone-200 dark:bg-stone-800 poster-lift ring-1 ring-stone-900/10 dark:ring-stone-100/15 transition-transform duration-300 hover:-translate-y-2 motion-reduce:transition-none"
              >
                <img src={p0.posterUrl} alt={p0.title} className="h-full w-full object-cover" loading="eager" />
              </figure>
            )}
          </motion.div>
        </AnimatePresence>
        {activeCaption && (
          <p className={`mt-2 text-xs ${mutedText}`}>
            <span className="font-serif italic text-sm text-stone-800 dark:text-stone-200">
              {activeCaption.title}
            </span>
            {activeCaption.year ? (
              <span className="font-serif tabular-nums"> · {activeCaption.year}</span>
            ) : null}
            {activeCaption.genres?.[0] ? ` · ${activeCaption.genres[0]}` : ''}
          </p>
        )}
      </div>

      {/* Mobile / tablet horizontal cinema filmstrip */}
      <div className="lg:hidden mask-fade-x -mx-4 px-4 overflow-x-auto [scrollbar-width:none]" aria-hidden="true">
        <div className="flex justify-center gap-3 py-2 min-w-max">
          {featured.map((film, i) => (
            <figure
              key={film.id}
              className={`w-20 sm:w-24 aspect-[2/3] shrink-0 overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift ${
                i === 2 ? 'scale-105 ring-1 ring-stone-900/15 dark:ring-stone-100/20' : 'opacity-90'
              }`}
            >
              <img src={film.posterUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function HomeScreen({
  meta,
  showcaseFilms = [],
  filters,
  onChangeFilters,
  watchlistInfo,
  onWatchlistChange,
  livePoolSize = null,
  region = 'US',
  onChangeRegion = null,
  format = 'quick',
  onChangeFormat = null,
  seedMovie = null,
  onSelectSeedMovie = null,
  initialMultiOpen = false,
  initialRoomDrawerOpen = false,
  initialDrawerTab = null,
  onOpenStage = null,
  onOpenCmdK = null,
  soundEnabled = false,
  onToggleSound = null,
  onStartSolo,
  onStartBracket,
  onCreateAsyncParty = null,
  onStartSavedList,
  onStartSavedBracket,
  onInviteFriendToNewRoom = null,
  onQuickOverlapResults = null,
  soloStarting,
  soloError,
  savedMovies = [],
  onRemoveSaved,
  diary = [],
  useDiaryPrior = true,
  onToggleDiaryPrior,
  onRateDiaryEntry,
  onRemoveDiaryEntry,
  onAddDiaryMovie,
  programmes = [],
  onClearProgrammes,
  onExportBackup,
  onImportBackup,
  seenCount = 0,
  onClearSeen,
}) {
  const { createRoom, joinRoom, notice, savedName, connected } = useGame();
  const { user, friendsData, setAuthModalOpen } = useAuth();
  const initialCode = roomCodeFromUrl();
  const [multiOpen, setMultiOpen] = useState(Boolean(initialCode) || initialMultiOpen);
  const [roomDrawerOpen, setRoomDrawerOpen] = useState(initialRoomDrawerOpen);
  const [drawerTab, setDrawerTab] = useState(initialDrawerTab);
  const [name, setName] = useState(user?.name || savedName);
  const [partyTitle, setPartyTitle] = useState('');
  const [code, setCode] = useState(initialCode);
  const [pending, setPending] = useState(null); // 'create' | 'join' | 'async'
  const [roomError, setRoomError] = useState(null);

  const trimmedName = name.trim();
  const nameValid = trimmedName.length > 0;
  const codeValid = code.length === CODE_LENGTH;
  const statusMsg = soloError ?? roomError ?? notice;
  const minPoolRequired = format === 'bracket' ? 4 : 2;
  const poolTooSmall = typeof livePoolSize === 'number' && livePoolSize < minPoolRequired;
  const archiveCount = savedMovies.length + diary.length + programmes.length;

  async function runRoomAction(kind, action) {
    setPending(kind);
    setRoomError(null);
    const reply = await action();
    setPending(null);
    if (!reply.ok) setRoomError(reply.error);
  }

  const handleCreate = (event) => {
    event.preventDefault();
    if (!nameValid || pending) return;
    runRoomAction('create', () => createRoom(trimmedName, filters));
  };

  const handleJoin = (event) => {
    event.preventDefault();
    if (!nameValid || !codeValid || pending) return;
    runRoomAction('join', () => joinRoom(code, trimmedName));
  };

  const handleCreateAsync = async (event) => {
    event.preventDefault();
    if (!onCreateAsyncParty || pending) return;
    setPending('async');
    setRoomError(null);
    try {
      await onCreateAsyncParty({
        hostName: trimmedName || 'Host',
        title: partyTitle.trim() || `${trimmedName || 'Friday'}'s Movie Night`,
      });
    } catch (err) {
      setRoomError(err.message || 'bad_request');
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="min-h-dvh ambient-bg flex flex-col">
      {/* Editorial Top Bar */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 pt-5 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-900">
            <Film size={15} aria-hidden="true" />
          </span>
          <span className="font-serif text-xl tracking-tight text-stone-900 dark:text-stone-50">
            Movie Match
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onOpenStage && (
            <button
              type="button"
              onClick={onOpenStage}
              className={`${quietButton} cursor-pointer`}
              title="Open Curved 3D IMAX Poster Vault"
            >
              <Compass size={15} className="text-tungsten" aria-hidden="true" />
              <span className="hidden md:inline">3D Vault</span>
            </button>
          )}
          {onOpenCmdK && (
            <button
              type="button"
              onClick={onOpenCmdK}
              className={`${quietButton} cursor-pointer`}
              title="Command Palette (⌘K)"
            >
              <Command size={14} aria-hidden="true" />
              <span className="hidden sm:inline font-mono text-xs">⌘K</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setMultiOpen((o) => !o)}
            aria-expanded={multiOpen}
            className={`${quietButton} cursor-pointer ${
              multiOpen ? 'bg-stone-900 text-stone-50 hover:bg-stone-800 hover:text-stone-50 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200 dark:hover:text-stone-900' : ''
            }`}
          >
            <Users size={15} aria-hidden="true" />
            <span>Watch Party</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawerTab(null);
              setRoomDrawerOpen(true);
            }}
            className={`${quietButton} cursor-pointer`}
          >
            <Bookmark size={15} aria-hidden="true" />
            <span className="hidden sm:inline">Screening Room</span>
            {archiveCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-tungsten-soft border border-tungsten px-1 font-serif text-[10px] tabular-nums text-tungsten">
                {archiveCount}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              if (user) {
                setDrawerTab('friends');
                setRoomDrawerOpen(true);
              } else {
                setAuthModalOpen(true);
              }
            }}
            className={`${quietButton} cursor-pointer`}
          >
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt="" className="h-4.5 w-4.5 rounded-full object-cover" />
            ) : (
              <UserCircle2 size={15} className={user ? 'text-tungsten' : ''} aria-hidden="true" />
            )}
            <span className="hidden sm:inline">{user ? `@${user.handle}` : 'Sign in'}</span>
            {friendsData?.incomingRequests?.length > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-tungsten px-1 text-[10px] font-bold text-stone-50 dark:text-[#141210]">
                {friendsData.incomingRequests.length}
              </span>
            )}
          </button>
          {onToggleSound && (
            <button
              type="button"
              onClick={onToggleSound}
              aria-label={soundEnabled ? 'Mute cinema foley sound' : 'Enable cinema foley sound'}
              className={`${quietButton} px-2 cursor-pointer`}
            >
              {soundEnabled ? <Volume2 size={15} className="text-tungsten" /> : <VolumeX size={15} />}
            </button>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 pb-12 pt-6 sm:px-6 sm:pt-8 space-y-7">

        {/* Optional Multiplayer Room Panel */}
        {multiOpen && (
          <section
            aria-labelledby="multiplayer-heading"
            className="programme-card rounded-2xl p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 mb-5">
              <div>
                <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${mutedText}`}>
                  Multiplayer Consensus Room
                </p>
                <h2 id="multiplayer-heading" className="mt-0.5 font-serif text-2xl sm:text-3xl text-stone-900 dark:text-stone-50">
                  Calibrate together, skip the polarizing picks
                </h2>
                <p className={`mt-1 text-sm ${mutedText}`}>
                  Everyone answers {filters.totalRounds || 6} pairs independently on their phone; we merge vectors with Nash Social Welfare.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMultiOpen(false)}
                className={`${quietButton} cursor-pointer`}
                aria-label="Close multiplayer options"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid gap-5 md:grid-cols-2 md:items-end">
              <form onSubmit={handleCreate} className="space-y-2.5">
                <label
                  htmlFor="player-name"
                  className="block text-xs font-medium uppercase tracking-[0.08em] text-stone-600 dark:text-stone-400"
                >
                  Your name
                </label>
                <div className="flex gap-2">
                  <input
                    id="player-name"
                    type="text"
                    autoComplete="nickname"
                    maxLength={NAME_MAX}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="e.g. Sam"
                    className={inputClass}
                  />
                  <button
                    type="submit"
                    disabled={!nameValid || Boolean(pending)}
                    className={`${primaryButton} shrink-0 cursor-pointer`}
                  >
                    {pending === 'create' ? (
                      <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    ) : (
                      <Users size={16} aria-hidden="true" />
                    )}
                    {pending === 'create' ? 'Creating…' : 'Create room'}
                  </button>
                </div>
              </form>

              <form onSubmit={handleJoin} className="space-y-2.5">
                <label
                  htmlFor="room-code"
                  className="block text-xs font-medium uppercase tracking-[0.08em] text-stone-600 dark:text-stone-400"
                >
                  Or join with a 4-letter code
                </label>
                <div className="flex gap-2">
                  <input
                    id="room-code"
                    type="text"
                    inputMode="text"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    value={code}
                    onChange={(event) => setCode(normalizeCode(event.target.value))}
                    placeholder="CODE"
                    className={`${inputClass} min-w-0 text-center font-mono tracking-[0.4em] uppercase`}
                  />
                  <button
                    type="submit"
                    disabled={!nameValid || !codeValid || Boolean(pending)}
                    className={`${secondaryButton} shrink-0 cursor-pointer`}
                  >
                    {pending === 'join' ? 'Joining…' : 'Join'}
                    {pending !== 'join' && <ArrowRight size={16} aria-hidden="true" />}
                  </button>
                </div>
              </form>
            </div>

            {!connected && (
              <p className={`mt-3 text-xs ${mutedText}`}>Connecting to live room server…</p>
            )}

            {/* Async 48h "Send a Link, Watch Friday" Watch Party Creator */}
            {onCreateAsyncParty && (
              <form
                onSubmit={handleCreateAsync}
                className="ticket-tear mt-5 pt-4 flex flex-col gap-2.5 sm:flex-row sm:items-end justify-between"
              >
                <div className="flex-1 space-y-1">
                  <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-tungsten">
                    <CalendarClock size={12} aria-hidden="true" />
                    Or send an Async 48h Watch Party Link
                  </p>
                  <p className={`text-xs ${mutedText}`}>
                    Friends calibrate whenever they have 30 seconds before movie time — no live lobby needed.
                  </p>
                  <input
                    type="text"
                    value={partyTitle}
                    maxLength={48}
                    onChange={(e) => setPartyTitle(e.target.value)}
                    placeholder="Optional title (e.g. Friday Night Sci-Fi)"
                    className={`${inputClass} mt-1.5 py-2 text-sm`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={Boolean(pending)}
                  className={`${tungstenButton} shrink-0 py-2.5 px-4 text-xs cursor-pointer`}
                >
                  {pending === 'async' ? (
                    <Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <CalendarClock size={14} aria-hidden="true" />
                  )}
                  Create 48h Async Link
                </button>
              </form>
            )}
          </section>
        )}

        {/* Editorial Split Hero: Masthead + Pure Poster Collage */}
        <section className="grid items-center gap-6 lg:grid-cols-[1.12fr_0.88fr] lg:gap-10">
          <div className="order-2 lg:order-1 space-y-4 text-center lg:text-left">
            <p className={`text-[11px] font-semibold uppercase tracking-[0.16em] ${mutedText}`}>
              Tonight&apos;s Screening Programme
              {meta?.catalogCount ? ` · ${meta.catalogCount.toLocaleString()} Films` : ''}
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-[3.6rem] leading-[1.06] tracking-[-0.02em] text-stone-900 dark:text-stone-50 text-balance">
              Find tonight&apos;s <span className="italic">film</span> in thirty seconds.
            </h1>
            <p className={`max-w-lg mx-auto lg:mx-0 text-base leading-relaxed ${mutedText}`}>
              Skip endless scrolling. Make{' '}
              <span className="font-serif text-lg tabular-nums text-stone-900 dark:text-stone-100">
                {filters.totalRounds || 6}
              </span>{' '}
              fast pairwise choices to calibrate your taste and converge on 3 watchable picks—solo or with friends.
            </p>
          </div>

          <div className="order-1 lg:order-2">
            <CinemaShowcase films={showcaseFilms} moodKey={filters.moodPreset || 'open'} />
          </div>
        </section>

        {/* ONE Unified Calibration Console (Mood + Format + Seed + Filters + CTA) */}
        <section
          aria-label="Calibration console"
          className="programme-card film-gate rounded-2xl p-5 sm:p-6"
        >
          <ContextBar
            meta={meta}
            filters={filters}
            onChangeFilters={onChangeFilters}
            watchlistInfo={watchlistInfo}
            onWatchlistChange={onWatchlistChange}
            poolSize={livePoolSize}
            region={region}
            onChangeRegion={onChangeRegion}
            format={format}
            onChangeFormat={onChangeFormat}
            seedMovie={seedMovie}
            onSelectSeedMovie={onSelectSeedMovie}
            primaryAction={
              <button
                type="button"
                disabled={soloStarting || poolTooSmall}
                onClick={format === 'bracket' ? onStartBracket : onStartSolo}
                className={`${format === 'bracket' ? tungstenButton : primaryButton} px-5 py-2.5 text-sm cursor-pointer`}
              >
                {soloStarting ? (
                  <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : format === 'bracket' ? (
                  <Trophy size={16} aria-hidden="true" />
                ) : (
                  <Sparkles size={16} aria-hidden="true" />
                )}
                <span>
                  {soloStarting
                    ? format === 'bracket'
                      ? 'Seeding bracket…'
                      : 'Picking opening pair…'
                    : poolTooSmall
                      ? 'Relax a filter'
                      : format === 'bracket'
                        ? 'Launch 8-film Showdown'
                        : format === 'deep'
                          ? 'Start 10-round Deep Dive'
                          : 'Start calibration'}
                </span>
                {!soloStarting && !poolTooSmall && <ArrowRight size={15} aria-hidden="true" />}
              </button>
            }
          />
        </section>

        {/* Status / Error Line */}
        {statusMsg && (
          <p role="status" className="text-center text-sm text-stone-700 dark:text-stone-300">
            {errorMessage(statusMsg)}
          </p>
        )}

        {/* Editorial 3-Step Programme Rhythm */}
        <section
          aria-label="How Movie Match works"
          className="grid gap-6 border-t border-[#E5DFD4] pt-7 sm:grid-cols-3 dark:border-[#2A2622]"
        >
          <div>
            <p className="font-serif text-lg tabular-nums text-tungsten">01</p>
            <h2 className="mt-1 font-serif text-xl text-stone-900 dark:text-stone-50">
              Quick, Deep Dive, or Showdown
            </h2>
            <p className={`mt-1 text-xs leading-relaxed ${mutedText}`}>
              Calibrate in 6 or 10 active-learning rounds, seed from a film you love, or run an 8-film elimination bracket.
            </p>
          </div>
          <div>
            <p className="font-serif text-lg tabular-nums text-tungsten">02</p>
            <h2 className="mt-1 font-serif text-xl text-stone-900 dark:text-stone-50">
              Steer &amp; double-feature live
            </h2>
            <p className={`mt-1 text-xs leading-relaxed ${mutedText}`}>
              Watch your 6-axis Taste Fingerprint morph, nudge picks Darker or Faster on the fly, or pair a complementary nightcap.
            </p>
          </div>
          <div>
            <p className="font-serif text-lg tabular-nums text-tungsten">03</p>
            <h2 className="mt-1 font-serif text-xl text-stone-900 dark:text-stone-50">
              Playable &amp; fair for groups
            </h2>
            <p className={`mt-1 text-xs leading-relaxed ${mutedText}`}>
              Filter by streaming subscriptions or Letterboxd CSV—and let rooms converge with Nash Social Welfare.
            </p>
          </div>
        </section>
      </main>

      <footer className="px-4 pb-6 text-center text-xs text-stone-600 dark:text-stone-400">
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>

      <AnimatePresence>
        {roomDrawerOpen && (
          <ScreeningRoom
            initialTab={drawerTab}
            savedMovies={savedMovies}
            diary={diary}
            seenCount={seenCount}
            programmes={programmes}
            useDiaryPrior={useDiaryPrior}
            onToggleDiaryPrior={onToggleDiaryPrior}
            onRemoveSaved={onRemoveSaved}
            onRateDiaryEntry={onRateDiaryEntry}
            onRemoveDiaryEntry={onRemoveDiaryEntry}
            onAddDiaryMovie={onAddDiaryMovie}
            onClearSeen={onClearSeen}
            onClearProgrammes={onClearProgrammes}
            onStartSavedList={onStartSavedList}
            onStartSavedBracket={onStartSavedBracket}
            onInviteFriendToNewRoom={onInviteFriendToNewRoom}
            onQuickOverlapResults={onQuickOverlapResults}
            onExportBackup={onExportBackup}
            onImportBackup={onImportBackup}
            busy={soloStarting}
            onClose={() => setRoomDrawerOpen(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
