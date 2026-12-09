import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ArrowLeft, Check, ChevronDown, ChevronUp, SkipForward, Loader2, Undo2 } from 'lucide-react';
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

function StepPips({ round, totalRounds, done = false }) {
  return (
    <div
      className="flex items-center justify-center gap-1.5"
      role="progressbar"
      aria-valuenow={done ? totalRounds : round}
      aria-valuemin={1}
      aria-valuemax={totalRounds}
      aria-label={`Round ${done ? totalRounds : round} of ${totalRounds}`}
    >
      {Array.from({ length: totalRounds }, (_, i) => {
        const step = i + 1;
        const completed = done || step < round;
        const current = !done && step === round;
        return (
          <span
            key={step}
            className={`h-1.5 rounded-full transition-all duration-300 motion-reduce:transition-none ${
              current
                ? 'w-7 bg-stone-900 dark:bg-stone-100'
                : completed
                  ? 'w-2.5 bg-stone-900/75 dark:bg-stone-100/80'
                  : 'w-2.5 bg-stone-300 dark:bg-stone-700'
            }`}
          />
        );
      })}
    </div>
  );
}

function FilmCard({ film, side, shortcut, disabled, chosen, onChoose }) {
  const [expanded, setExpanded] = useState(false);
  const tags = [...(film.genres || []).slice(0, 2), ...(film.keywords || []).slice(0, 2)].slice(0, 4);
  const providers = [...(film.providers?.flatrate || []), ...(film.providers?.free || [])].slice(0, 2);
  const foreignLang =
    film.language && film.language !== 'en'
      ? LANG_LABELS[film.language.toLowerCase()] || film.language.toUpperCase()
      : null;
  const hasMoreDetails =
    Boolean(film.overview && film.overview !== film.toneHook) || (film.cast?.length ?? 0) > 0;

  return (
    <div
      className={`group relative flex w-full flex-col rounded-2xl border transition-all duration-200 ${
        chosen
          ? 'border-stone-900 bg-stone-100/90 ring-2 ring-stone-900 dark:border-stone-100 dark:bg-stone-800/80 dark:ring-stone-100 scale-[0.99]'
          : 'border-stone-300/90 bg-white/65 hover:border-stone-900 hover:bg-white/90 dark:border-stone-700/90 dark:bg-stone-900/55 dark:hover:border-stone-200 dark:hover:bg-stone-900/85'
      }`}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={onChoose}
        className="flex flex-1 flex-col p-3.5 sm:p-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-stone-500 rounded-2xl disabled:opacity-60 cursor-pointer"
      >
        <div className="flex gap-3.5 sm:flex-col sm:gap-3.5 w-full">
          {/* Poster: the lifted cinema print & only colour on screen */}
          <div className="relative w-28 shrink-0 sm:w-full aspect-[2/3] overflow-hidden rounded-xl bg-stone-200 dark:bg-stone-800 poster-lift">
            {film.posterUrl ? (
              <img
                src={film.posterUrl}
                alt={`${film.title} poster`}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                loading="eager"
              />
            ) : (
              <div className="grid h-full w-full place-items-center p-3 text-center font-serif text-lg text-stone-600 dark:text-stone-400">
                {film.title}
              </div>
            )}

            {/* Subtle bottom poster metadata scrim */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-stone-950/85 via-stone-950/35 to-transparent px-2.5 pb-2 pt-8 flex items-end justify-between gap-2 text-stone-100">
              <span className="font-serif text-xs sm:text-sm tabular-nums drop-shadow-xs">
                {film.year ?? '—'}
                {film.runtime ? ` · ${film.runtime}m` : ''}
              </span>
              {film.voteAverage ? (
                <span className="rounded-md bg-stone-950/75 px-1.5 py-0.5 font-serif text-xs tabular-nums text-stone-100 backdrop-blur-xs">
                  ★ {film.voteAverage.toFixed(1)}
                </span>
              ) : null}
            </div>

            {/* Desktop keyboard shortcut keycap */}
            <span
              aria-hidden="true"
              className="hidden sm:inline-flex absolute right-2.5 top-2.5 items-center justify-center rounded-md bg-stone-950/80 px-2 py-0.5 text-xs font-medium text-stone-50 backdrop-blur-xs dark:bg-stone-100/90 dark:text-stone-900"
            >
              {shortcut}
            </span>

            {/* Chosen confirmation overlay */}
            {chosen && (
              <div className="absolute inset-0 grid place-items-center bg-stone-950/45 backdrop-blur-[1px]">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-stone-50 text-stone-900">
                  <Check size={24} strokeWidth={2.5} aria-hidden="true" />
                </span>
              </div>
            )}
          </div>

          {/* Film editorial copy */}
          <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl leading-snug text-stone-900 dark:text-stone-50 text-balance">
                {film.title}
              </h2>
              <p className={`mt-0.5 text-xs ${mutedText}`}>
                {film.directors?.[0] ? `Dir. ${film.directors[0]}` : 'Feature film'}
                {foreignLang ? ` · ${foreignLang}` : ''}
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
                      className="rounded-full border border-stone-300/90 px-2 py-0.5 text-[11px] text-stone-600 dark:border-stone-700 dark:text-stone-400"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              {providers.length > 0 && (
                <p className={`text-[11px] ${mutedText}`}>
                  On {providers.map((p) => p.name).join(', ')}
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

      {/* Card footer */}
      <div className="flex items-center justify-between border-t border-stone-200/80 px-3.5 py-2.5 text-xs dark:border-stone-800 sm:px-4">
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
          <span className={mutedText}>{side === 'left' ? 'Left choice' : 'Right choice'}</span>
        )}
        <button
          type="button"
          disabled={disabled}
          onClick={onChoose}
          className="rounded-full px-3 py-1 font-medium text-stone-800 group-hover:bg-stone-900 group-hover:text-stone-50 dark:text-stone-200 dark:group-hover:bg-stone-100 dark:group-hover:text-stone-900 transition-colors cursor-pointer disabled:opacity-40"
        >
          Pick this vibe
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
  const [chosenId, setChosenId] = useState(null);

  // Clear selection highlight whenever a new pair arrives.
  const pairKey = filmA && filmB ? `${round}-${filmA.id}-${filmB.id}` : 'empty';
  useEffect(() => {
    setChosenId(null);
  }, [pairKey]);

  const castVote = (payload) => {
    if (busy) return;
    setChosenId(payload.neither ? 'neither' : payload.winnerId);
    onVote(payload);
  };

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
        setChosenId(filmA.id);
        onVote({ winnerId: filmA.id, loserId: filmB.id, neither: false });
      } else if (e.key === 'ArrowRight' || e.key === '2') {
        e.preventDefault();
        setChosenId(filmB.id);
        onVote({ winnerId: filmB.id, loserId: filmA.id, neither: false });
      } else if (e.key === ' ' || e.key === '0') {
        e.preventDefault();
        setChosenId('neither');
        onVote({ winnerId: filmA.id, loserId: filmB.id, neither: true });
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [filmA, filmB, busy, canUndo, waitingForOthers, onVote, onUndo]);

  return (
    <div className="min-h-dvh ambient-bg flex flex-col">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 pt-4 sm:px-6">
        <button type="button" onClick={onLeave} className={`${quietButton} cursor-pointer`}>
          <ArrowLeft size={16} aria-hidden="true" />
          {leaveLabel}
        </button>

        <div className="flex flex-col items-center gap-1.5">
          <StepPips round={round} totalRounds={totalRounds} done={waitingForOthers} />
          <p className={`text-xs ${mutedText}`}>
            {waitingForOthers ? (
              'Waiting for everyone to finish'
            ) : (
              <>
                <span className="font-serif text-sm tabular-nums text-stone-900 dark:text-stone-100">
                  {round} / {totalRounds}
                </span>
                {' · '}
                {calibrationStage === 'fine' ? 'Fine-tuning your top picks' : 'Exploring tonight’s vibe'}
                {poolSize ? ` · ${poolSize.toLocaleString()} films` : ''}
              </>
            )}
          </p>
        </div>

        <ThemeToggle />
      </header>

      {/* Optional multiplayer progress chips */}
      {players && (
        <div className="mx-auto mt-3 flex w-full max-w-4xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="min-w-0 flex-1">
            <PlayerChips players={players} you={you} totalRounds={totalRounds} />
          </div>
          {isHost && onComputeNow && (
            <button
              type="button"
              onClick={onComputeNow}
              className={`${secondaryButton} shrink-0 py-1.5 px-3 text-xs cursor-pointer`}
            >
              Compute now
            </button>
          )}
        </div>
      )}

      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-5 sm:px-6 sm:py-6">
        {waitingForOthers ? (
          <div className="mx-auto max-w-md text-center space-y-4 py-12">
            <Loader2
              size={28}
              className="mx-auto animate-spin text-stone-600 dark:text-stone-400 motion-reduce:animate-none"
              aria-hidden="true"
            />
            <h1 className="font-serif text-3xl text-stone-900 dark:text-stone-50">
              Your taste vector is locked in
            </h1>
            <p className={`text-sm leading-relaxed ${mutedText}`}>
              Once everyone finishes their pairwise picks, we&apos;ll merge the room&apos;s taste vectors using Nash Social Welfare.
            </p>
            {isHost && onComputeNow && (
              <button type="button" onClick={onComputeNow} className={`${secondaryButton} mt-2 cursor-pointer`}>
                Compute consensus now
              </button>
            )}
          </div>
        ) : filmA && filmB ? (
          <div className="space-y-5">
            <div className="text-center">
              <h1 className="font-serif text-2xl sm:text-3xl text-stone-900 dark:text-stone-50">
                Which feels closer to tonight?
              </h1>
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={pairKey}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="relative grid gap-4 sm:grid-cols-2 sm:gap-8 items-stretch"
              >
                <FilmCard
                  film={filmA}
                  side="left"
                  shortcut="←"
                  disabled={busy}
                  chosen={chosenId === filmA.id}
                  onChoose={() => castVote({ winnerId: filmA.id, loserId: filmB.id, neither: false })}
                />

                {/* Editorial VS Medallion */}
                <div
                  aria-hidden="true"
                  className="hidden sm:grid pointer-events-none absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 h-11 w-11 place-items-center rounded-full border border-stone-300 bg-[#FBF9F5] font-serif italic text-base text-stone-700 dark:border-stone-700 dark:bg-[#121110] dark:text-stone-300"
                >
                  vs
                </div>

                <FilmCard
                  film={filmB}
                  side="right"
                  shortcut="→"
                  disabled={busy}
                  chosen={chosenId === filmB.id}
                  onChoose={() => castVote({ winnerId: filmB.id, loserId: filmA.id, neither: false })}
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
                onClick={() => castVote({ winnerId: filmA.id, loserId: filmB.id, neither: true })}
                className={`${quietButton} border border-transparent hover:border-stone-300 dark:hover:border-stone-700 cursor-pointer`}
              >
                {busy && chosenId === 'neither' ? (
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
