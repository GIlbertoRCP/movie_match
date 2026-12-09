import React, { useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  Copy,
  EyeOff,
  Loader2,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import ContextBar from './ContextBar';
import { useGame, roomCodeFromUrl } from '../game/GameContext';
import { errorMessage } from '../game/errors';
import { inputClass, primaryButton, secondaryButton, quietButton, mutedText } from './ui';

const NAME_MAX = 20;
const CODE_LENGTH = 4;

const normalizeCode = (value) =>
  value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, CODE_LENGTH);

export default function HomeScreen({
  meta,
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
      <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 pt-4 sm:px-6">
        <div className="flex flex-wrap items-center gap-1.5">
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
              {seenCount} seen · Reset
            </button>
          )}
        </div>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex justify-center px-4 pb-12 pt-6 sm:pt-10">
        <div className="w-full max-w-2xl space-y-8">
          {/* Programme Masthead */}
          <div className="text-center max-w-lg mx-auto">
            <h1 className="font-serif text-5xl sm:text-6xl text-stone-900 dark:text-stone-50">
              Movie Match
            </h1>
            <p className={`mt-3 text-base ${mutedText}`}>
              Calibrate tonight&apos;s mood in{' '}
              <span className="font-serif text-lg tabular-nums text-stone-900 dark:text-stone-100">
                {filters.totalRounds || 6}
              </span>{' '}
              fast pairwise choices. Converge on 3 watchable picks in 30 seconds.
            </p>
          </div>

          {/* Saved List Drawer (if toggled) */}
          {savedOpen && savedMovies.length > 0 && (
            <section
              aria-label="Saved movies"
              className="rounded-2xl border border-stone-300 bg-white/60 p-4 dark:border-stone-700 dark:bg-stone-900/50"
            >
              <div className="flex items-center justify-between border-b border-stone-200 pb-2.5 dark:border-stone-800">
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
                    className={quietButton}
                    aria-label="Close saved list"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              <ul className="divide-y divide-stone-200 dark:divide-stone-800">
                {savedMovies.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-stone-900 dark:text-stone-100">
                        {m.title}
                      </p>
                      <p className={`text-xs ${mutedText}`}>
                        {m.year ?? '—'}
                        {m.runtime ? ` · ${m.runtime}m` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveSaved(m.id)}
                      className={quietButton}
                      aria-label={`Remove ${m.title}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Zero-Friction Solo Context Bar */}
          <section
            aria-label="Calibration filters"
            className="rounded-2xl border border-stone-200 bg-white/40 p-4 sm:p-5 dark:border-stone-800 dark:bg-stone-900/30"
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
            />

            {/* Primary One-Click Solo CTA */}
            <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <button
                type="button"
                disabled={soloStarting || (typeof livePoolSize === 'number' && livePoolSize < 2)}
                onClick={onStartSolo}
                className={`${primaryButton} flex-1 py-3.5 text-base cursor-pointer`}
              >
                {soloStarting ? (
                  <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <Sparkles size={18} aria-hidden="true" />
                )}
                {soloStarting
                  ? 'Picking your opening pair…'
                  : typeof livePoolSize === 'number' && livePoolSize < 2
                    ? 'Relax a filter to start'
                    : 'Start solo calibration'}
              </button>

              <button
                type="button"
                onClick={() => setMultiOpen((o) => !o)}
                aria-expanded={multiOpen}
                className={`${secondaryButton} py-3.5 cursor-pointer`}
              >
                <Users size={18} aria-hidden="true" />
                Watch with someone
              </button>
            </div>
          </section>

          {/* Optional Multiplayer Room Panel */}
          {multiOpen && (
            <section
              aria-labelledby="multiplayer-heading"
              className="mx-auto w-full max-w-md rounded-2xl border border-stone-300 bg-white/55 p-5 dark:border-stone-700 dark:bg-stone-900/45"
            >
              <div className="flex items-start justify-between gap-2 mb-4">
                <div>
                  <h2 id="multiplayer-heading" className="font-serif text-2xl text-stone-900 dark:text-stone-50">
                    Group consensus room
                  </h2>
                  <p className={`mt-1 text-xs ${mutedText}`}>
                    Everyone calibrates independently on their phone; we merge vectors with Nash Social Welfare.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMultiOpen(false)}
                  className={quietButton}
                  aria-label="Close multiplayer options"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleCreate} className="space-y-3">
                <label
                  htmlFor="player-name"
                  className="block text-sm font-medium text-stone-700 dark:text-stone-300"
                >
                  Your name
                </label>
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
                  className={`${primaryButton} w-full cursor-pointer`}
                >
                  {pending === 'create' ? (
                    <Loader2 size={18} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <Users size={18} aria-hidden="true" />
                  )}
                  {pending === 'create' ? 'Creating room…' : 'Create shared room'}
                </button>
              </form>

              <div
                className="my-5 flex items-center gap-3 text-xs text-stone-500"
                aria-hidden="true"
              >
                <span className="h-px flex-1 bg-stone-300 dark:bg-stone-700" />
                or join with code
                <span className="h-px flex-1 bg-stone-300 dark:bg-stone-700" />
              </div>

              <form onSubmit={handleJoin} className="flex gap-2">
                <label htmlFor="room-code" className="sr-only">
                  Room code
                </label>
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
                  {pending !== 'join' && <ArrowRight size={18} aria-hidden="true" />}
                </button>
              </form>

              {!connected && (
                <p className={`mt-3 text-center text-xs ${mutedText}`}>
                  Connecting to live room server…
                </p>
              )}
            </section>
          )}

          {/* Status / Error Line */}
          {statusMsg && (
            <p role="status" className="text-center text-sm text-stone-700 dark:text-stone-300">
              {errorMessage(statusMsg)}
            </p>
          )}
        </div>
      </main>

      <footer className="px-4 pb-6 text-center text-xs text-stone-600 dark:text-stone-400">
        {meta?.catalogCount ? (
          <span className="tabular-nums">{meta.catalogCount.toLocaleString()} films indexed · </span>
        ) : null}
        This product uses the TMDB API but is not endorsed or certified by TMDB.
      </footer>
    </div>
  );
}
