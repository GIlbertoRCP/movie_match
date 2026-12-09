import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, ChevronDown, ChevronUp, SkipForward, Loader2, Undo2 } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import PlayerChips from './game/PlayerChips';
import { quietButton, secondaryButton, mutedText } from './ui';

const LANG_LABELS = {
  fr: 'French',
  ja: 'Japanese',
  ko: 'Korean',
  es: 'Spanish',
  it: 'Italian',
  de: 'German',
  zh: 'Chinese',
  cn: 'Cantonese',
  hi: 'Hindi',
  pt: 'Portuguese',
  sv: 'Swedish',
  da: 'Danish',
  ru: 'Russian',
  pl: 'Polish',
  fa: 'Persian',
};

function FilmCard({ film, side, shortcut, disabled, onChoose }) {
  const [expanded, setExpanded] = useState(false);
  const tags = [...(film.genres || []).slice(0, 2), ...(film.keywords || []).slice(0, 2)].slice(0, 4);
  const providers = [...(film.providers?.flatrate || []), ...(film.providers?.free || [])].slice(0, 2);
  const foreignLang =
    film.language && film.language !== 'en'
      ? LANG_LABELS[film.language.toLowerCase()] || film.language.toUpperCase()
      : null;
  const hasMoreDetails = Boolean(film.overview && film.overview !== film.toneHook) || (film.cast?.length ?? 0) > 0;

  return (
    <div className="group relative flex w-full flex-col rounded-2xl border border-stone-300 bg-white/55 transition-colors hover:border-stone-900 hover:bg-stone-100/70 dark:border-stone-700 dark:bg-stone-900/45 dark:hover:border-stone-100 dark:hover:bg-stone-800/60">
      <button
        type="button"
        disabled={disabled}
        onClick={onChoose}
        className="flex flex-1 flex-col p-3.5 sm:p-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 rounded-2xl disabled:opacity-50 cursor-pointer"
      >
        <div className="flex gap-3.5 sm:flex-col sm:gap-3 w-full">
          {/* Poster: the single elevated object & only colour on screen */}
          <div className="relative w-24 shrink-0 sm:w-full aspect-[2/3] overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 shadow-[0_18px_40px_-18px_rgba(28,25,23,0.45)]">
            {film.posterUrl ? (
              <img
                src={film.posterUrl}
                alt={`${film.title} poster`}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                loading="eager"
              />
            ) : (
              <div className="grid h-full w-full place-items-center p-3 text-center font-serif text-lg text-stone-600 dark:text-stone-400">
                {film.title}
              </div>
            )}
            <span
              aria-hidden="true"
              className="hidden sm:inline-flex absolute right-2.5 top-2.5 items-center justify-center rounded-md bg-stone-900/85 px-2 py-0.5 text-xs font-medium text-stone-50 backdrop-blur-xs dark:bg-stone-100/90 dark:text-stone-900"
            >
              {shortcut}
            </span>
          </div>

          {/* Film metadata */}
          <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl leading-snug text-stone-900 dark:text-stone-50 text-balance">
                {film.title}
              </h2>
              <p className={`mt-0.5 text-xs sm:text-sm tabular-nums ${mutedText}`}>
                <span className="font-serif text-sm sm:text-base">{film.year ?? '—'}</span>
                {film.runtime ? (
                  <>
                    {' · '}
                    <span className="font-serif text-sm sm:text-base">{film.runtime}m</span>
                  </>
                ) : null}
                {film.voteAverage ? (
                  <>
                    {' · '}
                    <span className="font-serif text-sm sm:text-base">{film.voteAverage.toFixed(1)}</span>
                  </>
                ) : null}
                {foreignLang ? ` · ${foreignLang}` : ''}
                {film.directors?.[0] ? ` · ${film.directors[0]}` : ''}
              </p>
              {film.toneHook && (
                <p className="mt-2 line-clamp-3 text-xs sm:text-sm leading-relaxed text-stone-700 dark:text-stone-300">
                  {film.toneHook}
                </p>
              )}
            </div>

            <div className="space-y-1.5 pt-1">
              {tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-stone-300 px-2 py-0.5 text-[11px] text-stone-600 dark:border-stone-700 dark:text-stone-400"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {providers.length > 0 && (
                <p className={`text-[11px] ${mutedText}`}>
                  Streaming on {providers.map((p) => p.name).join(', ')}
                </p>
              )}
            </div>
          </div>
        </div>
      </button>

      {/* Expandable synopsis + cast peek (does not trigger vote) */}
      {expanded && (
        <div className="border-t border-stone-200 px-3.5 py-3 text-xs space-y-1.5 dark:border-stone-800 sm:px-4">
          {film.overview && (
            <p className="leading-relaxed text-stone-700 dark:text-stone-300">{film.overview}</p>
          )}
          {film.cast?.length > 0 && (
            <p className={mutedText}>
              <span className="font-medium text-stone-800 dark:text-stone-200">Cast:</span>{' '}
              {film.cast.join(', ')}
            </p>
          )}
        </div>
      )}

      {/* Card footer: Synopsis peek toggle + inverted-ink choose cue */}
      <div className="flex items-center justify-between border-t border-stone-200 px-3.5 py-2 text-xs dark:border-stone-800 sm:px-4">
        {hasMoreDetails ? (
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            aria-expanded={expanded}
            className={`inline-flex items-center gap-1 py-0.5 ${mutedText} hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer focus:outline-none focus-visible:underline`}
          >
            {expanded ? <ChevronUp size={13} aria-hidden="true" /> : <ChevronDown size={13} aria-hidden="true" />}
            {expanded ? 'Hide details' : 'Synopsis & cast'}
          </button>
        ) : (
          <span className={mutedText}>{side === 'left' ? 'Left pick' : 'Right pick'}</span>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={onChoose}
          className="rounded-full px-2.5 py-0.5 font-medium text-stone-800 group-hover:bg-stone-900 group-hover:text-stone-50 dark:text-stone-200 dark:group-hover:bg-stone-100 dark:group-hover:text-stone-900 transition-colors cursor-pointer disabled:opacity-40"
        >
          This vibe
        </button>
      </div>
    </div>
  );
}

export default function PairwiseRound({
  round,
  totalRounds,
  calibrationStage, // 'coarse' | 'fine'
  poolSize,
  pair, // [filmA, filmB] | null
  busy = false,
  canUndo = false,
  onVote, // ({ winnerId, loserId, neither }) => void
  onUndo = null,
  onLeave,
  leaveLabel = 'Back',
  // Optional multiplayer header extras
  players = null,
  you = null,
  isHost = false,
  onComputeNow = null,
  waitingForOthers = false,
}) {
  const [filmA, filmB] = pair || [];

  // Keyboard shortcuts: ArrowLeft/1 -> Left, ArrowRight/2 -> Right, Space/0 -> Neither, Backspace/Z -> Undo.
  useEffect(() => {
    if (busy) return undefined;
    function onKeyDown(e) {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.metaKey || e.ctrlKey || e.altKey) {
        return;
      }
      if ((e.key === 'Backspace' || e.key === 'z' || e.key === 'Z') && canUndo && onUndo) {
        e.preventDefault();
        onUndo();
        return;
      }
      if (!filmA || !filmB || waitingForOthers) return;
      if (e.key === 'ArrowLeft' || e.key === '1') {
        e.preventDefault();
        onVote({ winnerId: filmA.id, loserId: filmB.id, neither: false });
      } else if (e.key === 'ArrowRight' || e.key === '2') {
        e.preventDefault();
        onVote({ winnerId: filmB.id, loserId: filmA.id, neither: false });
      } else if (e.key === ' ' || e.key === '0') {
        e.preventDefault();
        onVote({ winnerId: filmA.id, loserId: filmB.id, neither: true });
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filmA, filmB, busy, canUndo, waitingForOthers, onVote, onUndo]);

  const progressPct = Math.min(100, Math.round(((round - 1) / Math.max(1, totalRounds)) * 100));

  return (
    <div className="min-h-dvh ambient-bg flex flex-col">
      <header className="mx-auto flex w-full max-w-3xl items-center justify-between px-4 pt-4 sm:px-6">
        <button type="button" onClick={onLeave} className={quietButton}>
          <ArrowLeft size={16} aria-hidden="true" />
          {leaveLabel}
        </button>

        <div className="text-center">
          <p className="font-serif text-lg tabular-nums text-stone-900 dark:text-stone-50">
            {waitingForOthers ? 'Calibration complete' : `Round ${round} of ${totalRounds}`}
          </p>
          <p className={`text-xs ${mutedText}`}>
            {waitingForOthers
              ? 'Waiting for everyone to finish'
              : calibrationStage === 'fine'
                ? 'Fine-tuning your top picks'
                : 'Exploring tonight’s vibe'}
            {poolSize ? ` · ${poolSize.toLocaleString()} films` : ''}
          </p>
        </div>

        <ThemeToggle />
      </header>

      {/* Hairline progress bar */}
      <div className="mx-auto mt-3 w-full max-w-3xl px-4 sm:px-6">
        <div className="h-0.5 w-full overflow-hidden rounded-full bg-stone-200 dark:bg-stone-800">
          <div
            className="h-full bg-stone-900 transition-[width] duration-300 motion-reduce:transition-none dark:bg-stone-100"
            style={{ width: `${waitingForOthers ? 100 : progressPct}%` }}
          />
        </div>
      </div>

      {/* Optional multiplayer progress chips */}
      {players && (
        <div className="mx-auto mt-3 flex w-full max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <PlayerChips players={players} you={you} totalRounds={totalRounds} />
          </div>
          {isHost && onComputeNow && (
            <button
              type="button"
              onClick={onComputeNow}
              className={`${secondaryButton} shrink-0 py-1.5 px-3 text-xs`}
            >
              Compute now
            </button>
          )}
        </div>
      )}

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-6 sm:px-6">
        {waitingForOthers ? (
          <div className="mx-auto max-w-sm text-center space-y-4 py-12">
            <Loader2
              size={28}
              className="mx-auto animate-spin text-stone-600 dark:text-stone-400 motion-reduce:animate-none"
              aria-hidden="true"
            />
            <h1 className="font-serif text-3xl text-stone-900 dark:text-stone-50">
              Your taste vector is locked in
            </h1>
            <p className={`text-sm ${mutedText}`}>
              Once everyone wraps up their pairwise picks, we&apos;ll compute the fairest group match using Nash Social Welfare.
            </p>
            {isHost && onComputeNow && (
              <button type="button" onClick={onComputeNow} className={`${secondaryButton} mt-2`}>
                Compute consensus now
              </button>
            )}
          </div>
        ) : filmA && filmB ? (
          <div className="space-y-5">
            <h1 className="text-center font-serif text-2xl sm:text-3xl text-stone-900 dark:text-stone-50">
              Which feels closer to tonight?
            </h1>

            <AnimatePresence mode="wait">
              <motion.div
                key={`${round}-${filmA.id}-${filmB.id}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.18 }}
                className="grid gap-3.5 sm:grid-cols-2 sm:gap-5"
              >
                <FilmCard
                  film={filmA}
                  side="left"
                  shortcut="←"
                  disabled={busy}
                  onChoose={() => onVote({ winnerId: filmA.id, loserId: filmB.id, neither: false })}
                />
                <FilmCard
                  film={filmB}
                  side="right"
                  shortcut="→"
                  disabled={busy}
                  onChoose={() => onVote({ winnerId: filmB.id, loserId: filmA.id, neither: false })}
                />
              </motion.div>
            </AnimatePresence>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {canUndo && onUndo && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={onUndo}
                  className={`${quietButton} border border-transparent hover:border-stone-300 dark:hover:border-stone-700 cursor-pointer`}
                >
                  <Undo2 size={15} aria-hidden="true" />
                  Undo last
                  <span className="hidden sm:inline text-xs opacity-70 ml-1">(Z)</span>
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => onVote({ winnerId: filmA.id, loserId: filmB.id, neither: true })}
                className={`${quietButton} border border-transparent hover:border-stone-300 dark:hover:border-stone-700 cursor-pointer`}
              >
                {busy ? (
                  <Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
                ) : (
                  <SkipForward size={15} aria-hidden="true" />
                )}
                Neither — skip both
                <span className="hidden sm:inline text-xs opacity-70 ml-1">(Space)</span>
              </button>
            </div>
          </div>
        ) : null}
      </main>

      <footer className="px-4 pb-5 text-center text-xs text-stone-600 dark:text-stone-400">
        Movie data and posters from TMDB.
      </footer>
    </div>
  );
}
