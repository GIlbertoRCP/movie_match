import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  EyeOff,
  Film,
  Loader2,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import ContextBar from './ContextBar';
import { useGame, roomCodeFromUrl } from '../game/useGame';
import { errorMessage } from '../game/errors';
import { inputClass, primaryButton, secondaryButton, quietButton, mutedText } from './ui';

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
  initialMultiOpen = false,
  onStartSolo,
  onStartSavedList,
  soloStarting,
  soloError,
  savedMovies = [],
  onRemoveSaved,
  seenCount = 0,
  onClearSeen,
}) {
  const { createRoom, joinRoom, notice, savedName, connected } = useGame();
  const initialCode = roomCodeFromUrl();
  const [multiOpen, setMultiOpen] = useState(Boolean(initialCode) || initialMultiOpen);
  const [savedOpen, setSavedOpen] = useState(false);
  const [copiedSaved, setCopiedSaved] = useState(false);
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(initialCode);
  const [pending, setPending] = useState(null); // 'create' | 'join'
  const [roomError, setRoomError] = useState(null);

  async function handleCopySaved() {
    const text = savedMovies
      .map((m) => (m.year ? `${m.title} (${m.year})` : m.title))
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSaved(true);
      setTimeout(() => setCopiedSaved(false), 1800);
    } catch {
      // ignore
    }
  }

  const trimmedName = name.trim();
  const nameValid = trimmedName.length > 0;
  const codeValid = code.length === CODE_LENGTH;
  const statusMsg = soloError ?? roomError ?? notice;
  const poolTooSmall = typeof livePoolSize === 'number' && livePoolSize < 2;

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
          <button
            type="button"
            onClick={() => setMultiOpen((o) => !o)}
            aria-expanded={multiOpen}
            className={`${quietButton} cursor-pointer ${
              multiOpen ? 'bg-stone-900 text-stone-50 hover:bg-stone-800 hover:text-stone-50 dark:bg-stone-100 dark:text-stone-900 dark:hover:bg-stone-200 dark:hover:text-stone-900' : ''
            }`}
          >
            <Users size={15} aria-hidden="true" />
            <span>Watch with someone</span>
          </button>
          {savedMovies.length > 0 && (
            <button
              type="button"
              onClick={() => setSavedOpen((o) => !o)}
              className={`${quietButton} cursor-pointer`}
              aria-expanded={savedOpen}
            >
              <Bookmark size={15} aria-hidden="true" />
              Saved ({savedMovies.length})
            </button>
          )}
          {seenCount > 0 && onClearSeen && (
            <button
              type="button"
              onClick={onClearSeen}
              className={`${quietButton} cursor-pointer`}
              title="Reset your marked-seen films so they can appear again"
            >
              <EyeOff size={15} aria-hidden="true" />
              <span className="hidden sm:inline">{seenCount} seen · Reset</span>
              <span className="sm:hidden">{seenCount}</span>
            </button>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-4 pb-12 pt-6 sm:px-6 sm:pt-8 space-y-7">
        {/* Saved List Drawer (if toggled) */}
        {savedOpen && savedMovies.length > 0 && (
          <section aria-label="Saved movies" className="programme-card rounded-2xl p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE4D9] pb-3 dark:border-[#2A2622]">
              <h2 className="font-serif text-xl text-stone-900 dark:text-stone-50">
                Saved to watch
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopySaved}
                  className={`${quietButton} text-xs cursor-pointer`}
                >
                  {copiedSaved ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  {copiedSaved ? 'Copied' : 'Copy list'}
                </button>
                {savedMovies.length >= 2 && onStartSavedList && (
                  <button
                    type="button"
                    disabled={soloStarting}
                    onClick={() => {
                      setSavedOpen(false);
                      onStartSavedList(savedMovies.map((m) => m.id));
                    }}
                    className={`${secondaryButton} py-1.5 px-3 text-xs cursor-pointer`}
                  >
                    Calibrate saved list
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSavedOpen(false)}
                  className={`${quietButton} cursor-pointer`}
                  aria-label="Close saved list"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <ul className="divide-y divide-[#EAE4D9] dark:divide-[#2A2622]">
              {savedMovies.map((m) => (
                <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="flex items-center gap-3 min-w-0">
                    {m.posterUrl && (
                      <img
                        src={m.posterUrl}
                        alt=""
                        className="h-10 w-7 shrink-0 rounded object-cover bg-stone-200 dark:bg-stone-800"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-medium text-stone-900 dark:text-stone-100">
                        {m.title}
                      </p>
                      <p className={`text-xs tabular-nums ${mutedText}`}>
                        {m.year ?? '—'}
                        {m.runtime ? ` · ${m.runtime}m` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onRemoveSaved(m.id)}
                    className={`${quietButton} cursor-pointer`}
                    aria-label={`Remove ${m.title}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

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

        {/* ONE Unified Calibration Console (Mood + Inline Filters + Pool Count + Primary CTA) */}
        <section
          aria-label="Calibration console"
          className="programme-card rounded-2xl p-5 sm:p-6"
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
            primaryAction={
              <button
                type="button"
                disabled={soloStarting || poolTooSmall}
                onClick={onStartSolo}
                className={`${primaryButton} px-5 py-2.5 text-sm cursor-pointer`}
              >
                {soloStarting ? (
                  <Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <Sparkles size={16} aria-hidden="true" />
                )}
                <span>
                  {soloStarting
                    ? 'Picking opening pair…'
                    : poolTooSmall
                      ? 'Relax a filter'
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
            <p className={`font-serif text-lg tabular-nums ${mutedText}`}>01</p>
            <h2 className="mt-1 font-serif text-xl text-stone-900 dark:text-stone-50">
              Six fast choices
            </h2>
            <p className={`mt-1 text-xs leading-relaxed ${mutedText}`}>
              Coarse-to-fine active learning slices 384-dim film embeddings—no swiping through 40 cards.
            </p>
          </div>
          <div>
            <p className={`font-serif text-lg tabular-nums ${mutedText}`}>02</p>
            <h2 className="mt-1 font-serif text-xl text-stone-900 dark:text-stone-50">
              Playable right now
            </h2>
            <p className={`mt-1 text-xs leading-relaxed ${mutedText}`}>
              Filter by streaming subscriptions, runtime, decades, or drop in your Letterboxd watchlist.csv.
            </p>
          </div>
          <div>
            <p className={`font-serif text-lg tabular-nums ${mutedText}`}>03</p>
            <h2 className="mt-1 font-serif text-xl text-stone-900 dark:text-stone-50">
              Explainable &amp; fair
            </h2>
            <p className={`mt-1 text-xs leading-relaxed ${mutedText}`}>
              See which choices drove each pick—and let groups converge with Nash Social Welfare.
            </p>
          </div>
        </section>
      </main>

      <footer className="px-4 pb-6 text-center text-xs text-stone-600 dark:text-stone-400">
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </div>
  );
}
